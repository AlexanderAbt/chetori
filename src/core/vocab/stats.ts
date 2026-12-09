/**
 * Auswertung des Wortschatzes: Status je Wort, „bekannt“ für die Freischaltregeln,
 * fällige Karten, Trefferquote, Sorgenkinder und die Vorschau der Wiederholungslast.
 */
import type { Scheduler } from '../fsrs';
import type { Card, Review } from '../types';

/** neu = noch nie gesehen, lernend = in Arbeit, sicher = Abstand von mindestens drei Wochen */
export type WordStatus = 'neu' | 'lernend' | 'sicher';

/** Ab dieser Stabilität (Tage) gilt ein Wort als sicher. */
export const SECURE_DAYS = 21;

export function cardsOf(itemId: string, cards: ReadonlyMap<string, Card>): Card[] {
  const out: Card[] = [];
  const a = cards.get(`${itemId}|fr-de`);
  const b = cards.get(`${itemId}|de-fr`);
  if (a) out.push(a);
  if (b) out.push(b);
  return out;
}

export function wordStatus(itemId: string, cards: ReadonlyMap<string, Card>): WordStatus {
  const own = cardsOf(itemId, cards);
  if (own.length === 0) return 'neu';
  const secure = own.every((c) => c.stage === 4 && c.fsrs !== null && c.fsrs.stability >= SECURE_DAYS);
  return secure ? 'sicher' : 'lernend';
}

/**
 * Bekannt heißt: nach dem Lernen mindestens einmal richtig abgerufen und zuletzt nicht vergessen.
 * In der App: Die Karteikarte hat ihre Lernschritte geschafft und steht nicht gerade wieder darin.
 * Ob das Wort auch schon richtig getippt wurde, spielt fürs Verstehen keine Rolle.
 */
export function isKnown(itemId: string, cards: ReadonlyMap<string, Card>): boolean {
  const flash = cards.get(`${itemId}|fr-de`);
  return flash !== undefined && flash.stage >= 3;
}

export function knownWordIds(cards: ReadonlyMap<string, Card>): Set<string> {
  const candidates = new Set<string>();
  for (const c of cards.values()) if (c.kind === 'word') candidates.add(c.itemId);
  const out = new Set<string>();
  for (const id of candidates) if (isKnown(id, cards)) out.add(id);
  return out;
}

export type Counts = { neu: number; lernend: number; sicher: number; bekannt: number };

export function countWords(wordIds: readonly string[], cards: ReadonlyMap<string, Card>): Counts {
  const counts: Counts = { neu: 0, lernend: 0, sicher: 0, bekannt: 0 };
  for (const id of wordIds) {
    counts[wordStatus(id, cards)]++;
    if (isKnown(id, cards)) counts.bekannt++;
  }
  return counts;
}

/** Fällige Karten heute und an den folgenden Tagen (Index 0 = heute, Überfälliges zählt zu heute). */
export function dueByDay(cards: ReadonlyMap<string, Card>, day: number, days = 7): number[] {
  const out = new Array<number>(days).fill(0);
  for (const c of cards.values()) {
    if (c.stage < 3) continue;
    const offset = Math.max(0, c.dueDay - day);
    if (offset < days) out[offset]++;
  }
  return out;
}

/** Trefferquote der echten Abfragen (Test und Langzeitphase) seit einem Tag. */
export function accuracy(reviews: readonly Review[], sinceDay: number): { total: number; correct: number; rate: number } {
  let total = 0;
  let correct = 0;
  for (const r of reviews) {
    if (r.day < sinceDay || (r.mode !== 'test' && r.mode !== 'review')) continue;
    total++;
    if (r.rating > 1) correct++;
  }
  return { total, correct, rate: total ? correct / total : 0 };
}

/** Sorgenkinder: Wörter, die oft vergessen wurden, die schlimmsten zuerst. */
export const TROUBLE_FAILS = 3;

export function troubleItems(cards: ReadonlyMap<string, Card>): { itemId: string; fails: number }[] {
  const fails = new Map<string, number>();
  for (const c of cards.values()) if (c.fails > 0) fails.set(c.itemId, (fails.get(c.itemId) ?? 0) + c.fails);
  return [...fails.entries()]
    .filter(([, n]) => n >= TROUBLE_FAILS)
    .map(([itemId, n]) => ({ itemId, fails: n }))
    .sort((a, b) => b.fails - a.fails || a.itemId.localeCompare(b.itemId));
}

/**
 * Vorschau der Wiederholungslast: Wie viele Abfragen pro Tag entstehen in den nächsten Tagen,
 * wenn täglich `newPerDay` neue Wörter dazukommen? Gerechnet wird mit dem üblichen Verlauf
 * („Gut“ zum Fälligkeitstag) und 10 % vergessenen Karten, die am Folgetag noch einmal kommen.
 * Jede Karte zählt einmal je Abfrage: Karteikarte und Eintippen sind zwei Karten.
 */
export function loadForecast(cards: ReadonlyMap<string, Card>, day: number, newPerDay: number, scheduler: Scheduler, days = 30, newToday = newPerDay): number[] {
  const load = new Array<number>(days).fill(0);
  const LAPSE = 0.1;
  const add = (offset: number, amount: number) => {
    if (offset >= 0 && offset < days) load[offset] += amount;
    if (offset + 1 >= 0 && offset + 1 < days) load[offset + 1] += amount * LAPSE;
  };
  // typische Abstände nach der ersten Bewertung „Gut“, aus dem Planer selbst: Tage seit dem Start
  const chain: number[] = [];
  let state = scheduler.first(0, 3);
  let at = state.scheduledDays;
  while (at < days + 1 && chain.length < 12) {
    chain.push(at);
    state = scheduler.next(state, at, 3);
    at += state.scheduledDays;
  }
  /** Eine Karte, deren FSRS-Stand am Tag `start` mit „Gut“ beginnt. */
  const fresh = (start: number, amount: number) => {
    for (const gap of chain) add(start + gap, amount);
  };
  for (const c of cards.values()) {
    if (c.stage === 2) {
      // Karteikarte in den Lernschritten: heute gelernt. Eintipp-Karte: morgen zum ersten Mal.
      if (c.kind === 'word' && c.direction === 'fr-de') fresh(0, 1);
      else {
        add(1, 1);
        fresh(1, 1);
      }
      continue;
    }
    const first = Math.max(0, c.dueDay - day);
    add(first, 1);
    if (!c.fsrs) {
      fresh(first, 1);
      continue;
    }
    let s = scheduler.next(c.fsrs, c.fsrs.lastDay + c.fsrs.scheduledDays, 3);
    let offset = first + s.scheduledDays;
    let guard = 0;
    while (offset < days && guard++ < 12) {
      add(offset, 1);
      s = scheduler.next(s, s.lastDay + s.scheduledDays, 3);
      offset += s.scheduledDays;
    }
  }
  // neue Wörter (heute nur die, die noch offen sind): Die Karteikarte ist am selben Tag gelernt,
  // das Eintippen folgt am nächsten
  for (let start = 0; start < days; start++) {
    const n = start === 0 ? newToday : newPerDay;
    fresh(start, n);
    add(start + 1, n);
    fresh(start + 1, n);
  }
  return load.map((n) => Math.round(n));
}
