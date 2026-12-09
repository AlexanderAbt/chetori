/**
 * Weg eines Worts. Jedes Wort hat zwei Karten, die getrennt geplant werden:
 *
 *   Karteikarte (fr-de)  französisches Wort sehen, umdrehen, selbst bewerten
 *   Eintippen   (de-fr)  deutsche Bedeutung sehen, französisches Wort tippen
 *
 * Stufen einer Karte:
 *   2 Lernschritte in der Sitzung, gezählt in Minuten wie bei Anki (1 Minute, 10 Minuten)
 *   3 erstes Eintippen am Folgetag (nur Eintipp- und Satzkarten)
 *   4 Langzeitphase mit FSRS
 *
 * Ein neues Wort beginnt als Karteikarte: Französisch → Deutsch, mit „Gut“ nach 10 Minuten noch
 * einmal, diesmal Deutsch → Französisch im Kopf. Danach plant FSRS die Karteikarte, und am
 * Folgetag wird das Wort zum ersten Mal getippt. Wer falsch tippt, tippt in derselben Sitzung
 * nach 1 Minute und nach 10 Minuten noch einmal. Die Karteikarte bleibt davon unberührt.
 *
 * Alle Funktionen sind rein: Sie bekommen Karten und liefern geänderte Kopien plus den Eintrag
 * fürs Protokoll.
 */
import type { Scheduler } from '../fsrs';
import { newId } from '../time';
import type { Card, Direction, Rating, Review } from '../types';

export const cardId = (itemId: string, direction: Direction): string => `${itemId}|${direction}`;

export type Ctx = { now: number; day: number; scheduler: Scheduler };
export type Meta = { ms: number; input?: string };

/** Karte soll in der Sitzung nach so vielen Minuten wiederkommen. */
export type Requeue = { cardId: string; minutes: number };

export type AnswerResult = {
  /** geänderte Karten (die beantwortete und gegebenenfalls die andere Karte des Worts) */
  cards: Card[];
  review: Review;
  requeue: Requeue[];
};

/** Was eine Bewertung auslöst: Die Karte kommt nach so vielen Minuten oder Tagen wieder. */
export type Outcome = { minutes: number } | { days: number };

/** Karteikarte (umdrehen, selbst bewerten)? Sonst ist es eine Eintipp-Karte oder Satzkarte. */
export const isFlash = (card: Pick<Card, 'kind' | 'direction'>): boolean => card.kind === 'word' && card.direction === 'fr-de';

/** Zweiter Lernschritt einer Karteikarte: Deutsch steht vorn, die Antwort wird im Kopf gegeben. */
export const isReversed = (card: Card): boolean => isFlash(card) && card.stage === 2 && card.step === 2;

/**
 * Die Lernschritte in Minuten, wie in Anki voreingestellt. „Nochmal“ führt zum ersten Schritt
 * (1 Minute), „Gut“ zum zweiten (10 Minuten) und von dort in die Langzeitphase.
 */
export const STEP_MINUTES = { again: 1, hard: 6, good: 10 } as const;
const LAST_STEP = 2;

/** „Schwer“: Derselbe Schritt kommt noch einmal, im ersten nach 6, im zweiten nach 10 Minuten. */
const hardMinutes = (step: number): number => (step <= 1 ? STEP_MINUTES.hard : STEP_MINUTES.good);

function blank(itemId: string, kind: Card['kind'], direction: Direction, ctx: Ctx): Card {
  return {
    id: cardId(itemId, direction),
    itemId,
    kind,
    direction,
    stage: 2,
    step: 0,
    learned: false,
    dueDay: ctx.day,
    fsrs: null,
    fails: 0,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
}

/**
 * Ein Wort kommt in die Lernphase: Die Karteikarte steht am ersten Lernschritt, die
 * Eintipp-Karte wartet, bis die Karteikarte gelernt ist.
 */
export function introduceWord(wordId: string, ctx: Ctx): [Card, Card] {
  return [
    { ...blank(wordId, 'word', 'fr-de', ctx), step: 1, introDay: ctx.day },
    { ...blank(wordId, 'word', 'de-fr', ctx), step: 0, introDay: ctx.day },
  ];
}

/** So viele Tage früher als die Karteikarte meldet sich nach „Kenn ich schon“ das Eintippen. */
const KNOWN_OFFSET = 2;

/**
 * „Kenn ich schon“: Das Wort gilt ohne Prüfung als bekannt. Beide Karten gehen mit der
 * Bewertung „Einfach“ in die Langzeitphase und melden sich in etwa zwei Wochen, an
 * verschiedenen Tagen. Gibt es die Karten schon (das Wort steckt noch in den Lernschritten),
 * bleiben ihr Anlagetag und ihre Fehlerzahl erhalten.
 */
export function markKnown(wordId: string, ctx: Ctx, existing?: { flash?: Card; typed?: Card }): [Card, Card] {
  const fsrs = ctx.scheduler.first(ctx.day, 4);
  const base = { stage: 4 as const, step: 0 as const, learned: true, fsrs, lastRating: 4 as const, lastDay: ctx.day, updatedAt: ctx.now, buriedUntil: undefined };
  const flash = existing?.flash ?? { ...blank(wordId, 'word', 'fr-de', ctx), introDay: ctx.day };
  const typed = existing?.typed ?? { ...blank(wordId, 'word', 'de-fr', ctx), introDay: ctx.day };
  return [
    { ...flash, ...base, dueDay: ctx.day + fsrs.scheduledDays },
    { ...typed, ...base, dueDay: ctx.day + Math.max(1, fsrs.scheduledDays - KNOWN_OFFSET) },
  ];
}

/**
 * Lässt sich „Kenn ich schon“ noch wählen? Ja, solange die Karteikarte ihre ersten Lernschritte
 * nicht geschafft hat (auch wenn das Wort an einem früheren Tag begonnen wurde).
 */
export const canMarkKnown = (card: Card): boolean => isFlash(card) && card.stage === 2 && card.fsrs === null;

/** Satzkarte aus einem Fehler: eine Karte, erstes Eintippen am Folgetag. */
export function createSentenceCard(sentenceId: string, ctx: Ctx): Card {
  return { ...blank(sentenceId, 'sentence', 'de-fr', ctx), stage: 3, learned: true, dueDay: ctx.day + 1 };
}

export function reviewOf(card: Card, rating: Rating, mode: Review['mode'], ctx: Ctx, meta: Meta): Review {
  return { id: newId('r'), cardId: card.id, itemId: card.itemId, at: ctx.now, day: ctx.day, rating, ms: meta.ms, input: meta.input, stage: card.stage, mode };
}

const touch = (card: Card, rating: Rating, ctx: Ctx): Card => ({ ...card, lastRating: rating, lastDay: ctx.day, updatedAt: ctx.now, buriedUntil: undefined });

/**
 * Erster Kontakt mit einem neuen Wort. Es erscheint sofort als Karteikarte und wird bewertet,
 * bevor es Karten gibt: Erst die Bewertung legt sie an.
 */
export function startWord(wordId: string, rating: Rating | 'known', ctx: Ctx, meta: Meta = { ms: 0 }): AnswerResult {
  if (rating === 'known') {
    const cards = markKnown(wordId, ctx);
    return { cards, review: reviewOf(cards[0], 4, 'known', ctx, meta), requeue: [] };
  }
  const [flash, typed] = introduceWord(wordId, ctx);
  const result = answerLearning(flash, typed, rating, ctx, meta);
  const changed = new Map(result.cards.map((c) => [c.id, c]));
  return { ...result, cards: [changed.get(flash.id) ?? flash, changed.get(typed.id) ?? typed] };
}

/**
 * Verarbeitet eine Antwort. `sibling` ist die andere Karte des Worts (bei Satzkarten keine).
 * Bewertung 1 = Nochmal, 2 = Schwer, 3 = Gut, 4 = Einfach.
 */
export function answer(card: Card, sibling: Card | undefined, rating: Rating, ctx: Ctx, meta: Meta = { ms: 0 }): AnswerResult {
  if (card.stage === 2) return answerLearning(card, sibling, rating, ctx, meta);
  if (card.stage === 3 && !isFlash(card)) return answerFirstTyping(card, rating, ctx, meta);
  return answerLongTerm(card, rating, ctx, meta);
}

/**
 * Stufe 2: Lernschritte in der Sitzung.
 *   Nochmal  zurück zum ersten Schritt, in 1 Minute
 *   Schwer   derselbe Schritt noch einmal, in 6 Minuten (im zweiten Schritt in 10)
 *   Gut      zweiter Schritt in 10 Minuten, danach ist die Karte gelernt
 *   Einfach  sofort gelernt
 */
function answerLearning(card: Card, sibling: Card | undefined, rating: Rating, ctx: Ctx, meta: Meta): AnswerResult {
  const review = reviewOf(card, rating, 'learn', ctx, meta);
  const me = touch(card, rating, ctx);
  const step = Math.min(LAST_STEP, Math.max(1, card.step)) as 1 | 2;
  if (rating === 1) return { cards: [{ ...me, step: 1 }], review, requeue: [{ cardId: me.id, minutes: STEP_MINUTES.again }] };
  if (rating === 2) return { cards: [{ ...me, step }], review, requeue: [{ cardId: me.id, minutes: hardMinutes(step) }] };
  if (rating === 3 && step < LAST_STEP) return { cards: [{ ...me, step: 2 }], review, requeue: [{ cardId: me.id, minutes: STEP_MINUTES.good }] };
  return graduate(me, sibling, review, ctx, rating);
}

/** Tag, an dem eine Karte nach neu gelernten Schritten wieder in der Langzeitphase fällig ist. */
const dueAfterRelearn = (card: Card, ctx: Ctx): number => Math.max(ctx.day + 1, card.fsrs ? card.fsrs.lastDay + card.fsrs.scheduledDays : ctx.day + 1);

/** Die Lernschritte sind geschafft. */
function graduate(me: Card, sibling: Card | undefined, review: Review, ctx: Ctx, rating: 3 | 4): AnswerResult {
  const done = { ...me, step: 0 as const, learned: true };
  if (!isFlash(me)) {
    // Eintipp-Karte: ohne FSRS-Stand steht das erste Eintippen noch aus, sonst zurück in die Langzeitphase
    if (me.fsrs === null) return { cards: [{ ...done, stage: 3, dueDay: ctx.day + 1 }], review, requeue: [] };
    return { cards: [{ ...done, stage: 4, dueDay: dueAfterRelearn(me, ctx) }], review, requeue: [] };
  }
  // Karteikarte nach einem Rückfall: FSRS hat den Rückfall schon verbucht
  if (me.fsrs !== null) return { cards: [{ ...done, stage: 4, dueDay: dueAfterRelearn(me, ctx) }], review, requeue: [] };
  // Karteikarte zum ersten Mal gelernt: FSRS beginnt mit „Gut“ oder „Einfach“, das Eintippen folgt am nächsten Tag
  const fsrs = ctx.scheduler.first(ctx.day, rating);
  const cards: Card[] = [{ ...done, stage: 4, fsrs, dueDay: ctx.day + fsrs.scheduledDays }];
  if (sibling && sibling.stage === 2 && sibling.step === 0 && sibling.fsrs === null) {
    cards.push({ ...sibling, stage: 3, learned: true, dueDay: ctx.day + 1, updatedAt: ctx.now });
  }
  return { cards, review: { ...review, fsrs: rating }, requeue: [] };
}

/** Rückfall: zurück in die Lernschritte dieser Sitzung. */
function backToLearning(me: Card, fsrs: Card['fsrs'], ctx: Ctx): Card {
  return { ...me, stage: 2, step: 1, learned: false, fsrs, fails: me.fails + 1, dueDay: ctx.day };
}

/** Stufe 3: erstes Eintippen. Richtig → Langzeitphase, falsch → in dieser Sitzung noch einmal tippen. */
function answerFirstTyping(card: Card, rating: Rating, ctx: Ctx, meta: Meta): AnswerResult {
  const review = reviewOf(card, rating, 'test', ctx, meta);
  const me = touch(card, rating, ctx);
  if (rating === 1) {
    const fsrs = card.fsrs ? ctx.scheduler.next(card.fsrs, ctx.day, 1) : null;
    return { cards: [backToLearning(me, fsrs, ctx)], review: fsrs ? { ...review, fsrs: 1 } : review, requeue: [{ cardId: me.id, minutes: STEP_MINUTES.again }] };
  }
  const fsrs = card.fsrs ? ctx.scheduler.next(card.fsrs, ctx.day, rating) : ctx.scheduler.first(ctx.day, rating);
  return { cards: [{ ...me, stage: 4, fsrs, dueDay: ctx.day + fsrs.scheduledDays }], review: { ...review, fsrs: rating }, requeue: [] };
}

/** Stufe 4: Langzeitphase. FSRS legt den Abstand fest, „Nochmal“ führt zurück in die Lernschritte. */
function answerLongTerm(card: Card, rating: Rating, ctx: Ctx, meta: Meta): AnswerResult {
  const review = { ...reviewOf(card, rating, 'review', ctx, meta), fsrs: rating };
  const fsrs = card.fsrs ? ctx.scheduler.next(card.fsrs, ctx.day, rating) : ctx.scheduler.first(ctx.day, rating);
  const me = touch(card, rating, ctx);
  if (rating === 1) return { cards: [backToLearning(me, fsrs, ctx)], review, requeue: [{ cardId: me.id, minutes: STEP_MINUTES.again }] };
  return { cards: [{ ...me, stage: 4, fsrs, dueDay: ctx.day + fsrs.scheduledDays }], review, requeue: [] };
}

/**
 * Was die vier Bewertungen auslösen (für die Texte unter den Knöpfen). Ohne Karte: ein neues
 * Wort beim ersten Kontakt.
 */
export function outcomes(card: Card | null, ctx: Ctx): Record<Rating, Outcome> {
  const again: Outcome = { minutes: STEP_MINUTES.again };
  if (!card || card.stage === 2) {
    const step = card ? Math.min(LAST_STEP, Math.max(1, card.step)) : 1;
    // gelernt: Die Karteikarte beginnt ihre Langzeitphase, das Eintippen kommt am nächsten Tag
    const done = (rating: 3 | 4): Outcome => {
      if (card?.fsrs) return { days: dueAfterRelearn(card, ctx) - ctx.day };
      if (card && !isFlash(card)) return { days: 1 };
      return { days: ctx.scheduler.first(ctx.day, rating).scheduledDays };
    };
    return { 1: again, 2: { minutes: hardMinutes(step) }, 3: step < LAST_STEP ? { minutes: STEP_MINUTES.good } : done(3), 4: done(4) };
  }
  const p = ctx.scheduler.preview(card.fsrs, ctx.day);
  return { 1: again, 2: { days: p[2] }, 3: { days: p[3] }, 4: { days: p[4] } };
}

/** „Kenn ich schon“: Nach so vielen Tagen meldet sich das Wort zum ersten Mal wieder. */
export function knownOutcome(ctx: Ctx): Outcome {
  return { days: Math.max(1, ctx.scheduler.first(ctx.day, 4).scheduledDays - KNOWN_OFFSET) };
}

/**
 * Lernstände aus der ersten Fassung (beide Richtungen als Karteikarte, ein gemeinsamer Test) auf
 * die getrennten Stapel umstellen. Liefert nur die geänderten Karten.
 */
export function migrateCards(cards: ReadonlyMap<string, Card>, ctx: Ctx): Card[] {
  const changed = new Map<string, Card>();
  const current = (id: string) => changed.get(id) ?? cards.get(id);
  for (const card of cards.values()) {
    if (!isFlash(card)) continue;
    const last = card.lastDay ?? ctx.day;
    if (card.stage === 3 || (card.stage === 2 && card.learned)) {
      // gelernt, wartete auf den gemeinsamen Test: Die Karteikarte läuft jetzt für sich
      const fsrs = card.fsrs ?? ctx.scheduler.first(last, 3);
      const dueDay = card.fsrs && card.stage === 3 ? card.dueDay : fsrs.lastDay + fsrs.scheduledDays;
      changed.set(card.id, { ...card, stage: 4, step: 0, learned: true, fsrs, dueDay, updatedAt: ctx.now });
    }
  }
  for (const card of cards.values()) {
    if (card.kind !== 'word' || card.direction !== 'de-fr' || card.stage !== 2 || card.fsrs !== null) continue;
    const flash = current(cardId(card.itemId, 'fr-de'));
    if (flash && flash.stage === 4) {
      // die Karteikarte ist gelernt: als Nächstes kommt das erste Eintippen
      changed.set(card.id, { ...card, stage: 3, step: 0, learned: true, dueDay: Math.max(ctx.day, (card.lastDay ?? ctx.day - 1) + 1), updatedAt: ctx.now });
    } else if (card.step !== 0 || card.learned) {
      // die Karteikarte ist noch in den Lernschritten: Das Eintippen wartet
      changed.set(card.id, { ...card, step: 0, learned: false, updatedAt: ctx.now });
    }
  }
  return [...changed.values()];
}
