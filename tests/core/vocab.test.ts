import { describe, expect, it } from 'vitest';
import { createScheduler } from '@/src/core/fsrs';
import { answer, canMarkKnown, createSentenceCard, introduceWord, isReversed, knownOutcome, markKnown, migrateCards, outcomes, startWord, type Ctx } from '@/src/core/vocab/machine';
import { dueCount, dueToday, flashCount, newWordsOn, pickNewWords, siblingOf, typeCount } from '@/src/core/vocab/queue';
import { append, createSession, interleave, nextItem, remaining, requeue, type Session, type SessionItem } from '@/src/core/vocab/session';
import { accuracy, countWords, dueByDay, isKnown, knownWordIds, loadForecast, troubleItems, wordStatus } from '@/src/core/vocab/stats';
import type { Card, Rating, Review, Word } from '@/src/core/types';

const scheduler = createScheduler();
const DAY0 = 20000;
const ctx = (day = DAY0, now = day * 86_400_000): Ctx => ({ day, now, scheduler });

class Deck {
  cards = new Map<string, Card>();
  reviews: Review[] = [];
  put(cards: readonly Card[]) {
    for (const c of cards) this.cards.set(c.id, c);
  }
  get(id: string): Card {
    const c = this.cards.get(id);
    if (!c) throw new Error(`Karte ${id} fehlt`);
    return c;
  }
  /** erster Kontakt mit einem neuen Wort */
  start(wordId: string, rating: Rating | 'known', day = DAY0) {
    const res = startWord(wordId, rating, ctx(day), { ms: 3000 });
    this.put(res.cards);
    this.reviews.push(res.review);
    return res;
  }
  answer(id: string, rating: Rating, day = DAY0) {
    const card = this.get(id);
    const res = answer(card, siblingOf(card, this.cards), rating, ctx(day), { ms: 3000 });
    this.put(res.cards);
    this.reviews.push(res.review);
    return res;
  }
}

const cardIdOf = (wordId: string): string => `${wordId}|fr-de`;
const FLASH = 'chien__n|fr-de';
const TYPED = 'chien__n|de-fr';

/** Wort am Tag `day` gelernt: Karteikarte in der Langzeitphase, erstes Eintippen am Folgetag. */
function learned(wordId: string, day = DAY0): Deck {
  const d = new Deck();
  d.start(wordId, 3, day);
  d.answer(cardIdOf(wordId), 3, day);
  return d;
}

describe('Weg eines neuen Worts', () => {
  it('erster Kontakt ist schon eine bewertete Karteikarte, die Eintipp-Karte wartet', () => {
    const d = new Deck();
    const res = d.start('chien__n', 3);
    expect(d.get(FLASH)).toMatchObject({ stage: 2, step: 2, learned: false, introDay: DAY0, fsrs: null });
    expect(d.get(TYPED)).toMatchObject({ stage: 2, step: 0, learned: false, introDay: DAY0, fsrs: null });
    expect(res.requeue).toEqual([{ cardId: FLASH, minutes: 10 }]);
    expect(res.review).toMatchObject({ cardId: FLASH, mode: 'learn', rating: 3 });
    expect(res.review.fsrs).toBeUndefined();
    // nur die Karteikarte ist offen, das Eintippen zählt heute nicht
    const due = dueToday(d.cards, DAY0);
    expect(due.flashLearning.map((c) => c.id)).toEqual([FLASH]);
    expect(typeCount(due)).toBe(0);
  });

  it('Lernschritte wie bei Anki: mit „Gut“ nach 10 Minuten Deutsch → Französisch im Kopf, dann gelernt', () => {
    const d = new Deck();
    d.start('chien__n', 3);
    expect(isReversed(d.get(FLASH))).toBe(true);
    const second = d.answer(FLASH, 3);
    expect(second.requeue).toEqual([]);
    // die Karteikarte läuft ab jetzt über FSRS, das Eintippen beginnt morgen
    expect(second.review.fsrs).toBe(3);
    expect(d.get(FLASH)).toMatchObject({ stage: 4, step: 0, learned: true, dueDay: DAY0 + 3 });
    expect(d.get(FLASH).fsrs).not.toBeNull();
    expect(isReversed(d.get(FLASH))).toBe(false);
    expect(d.get(TYPED)).toMatchObject({ stage: 3, learned: true, dueDay: DAY0 + 1, fsrs: null });
    expect(dueCount(dueToday(d.cards, DAY0))).toBe(0);
    expect(isKnown('chien__n', d.cards)).toBe(true);
  });

  it('Nochmal: in 1 Minute von vorn. Schwer: derselbe Schritt in 6 oder 10 Minuten. Einfach: sofort gelernt', () => {
    const d = new Deck();
    expect(d.start('chien__n', 1).requeue).toEqual([{ cardId: FLASH, minutes: 1 }]);
    expect(d.get(FLASH).step).toBe(1);
    expect(d.answer(FLASH, 2).requeue).toEqual([{ cardId: FLASH, minutes: 6 }]);
    expect(d.get(FLASH).step).toBe(1);
    d.answer(FLASH, 3);
    expect(d.answer(FLASH, 2).requeue).toEqual([{ cardId: FLASH, minutes: 10 }]);
    expect(d.get(FLASH).step).toBe(2);
    expect(d.answer(FLASH, 1).requeue).toEqual([{ cardId: FLASH, minutes: 1 }]);
    expect(d.get(FLASH).step).toBe(1);
    expect(d.get(FLASH).fails).toBe(0);
    const easy = d.answer(FLASH, 4);
    expect(easy.requeue).toEqual([]);
    // „Einfach“ beginnt die Langzeitphase mit dem langen Abstand von FSRS
    expect(easy.review.fsrs).toBe(4);
    expect(d.get(FLASH)).toMatchObject({ stage: 4, dueDay: DAY0 + 16 });
    expect(d.get(TYPED)).toMatchObject({ stage: 3, dueDay: DAY0 + 1 });
  });

  it('erstes Eintippen am Folgetag: richtig → eigener Zeitplan, die Karteikarte bleibt unberührt', () => {
    const d = learned('chien__n');
    expect(dueToday(d.cards, DAY0).typeDue).toHaveLength(0);
    expect(dueToday(d.cards, DAY0 + 1).typeDue.map((c) => c.id)).toEqual([TYPED]);
    const flash = d.get(FLASH);
    const res = d.answer(TYPED, 3, DAY0 + 1);
    expect(res.review).toMatchObject({ mode: 'test', fsrs: 3 });
    expect(d.get(TYPED)).toMatchObject({ stage: 4, dueDay: DAY0 + 4 });
    expect(d.get(FLASH)).toEqual(flash);
  });

  it('erstes Eintippen falsch: in der Sitzung nach 1 und 10 Minuten noch einmal tippen, morgen wieder', () => {
    const d = learned('chien__n');
    const flash = d.get(FLASH);
    const res = d.answer(TYPED, 1, DAY0 + 1);
    expect(res.requeue).toEqual([{ cardId: TYPED, minutes: 1 }]);
    expect(res.review.fsrs).toBeUndefined();
    expect(d.get(TYPED)).toMatchObject({ stage: 2, step: 1, fails: 1, fsrs: null });
    expect(dueToday(d.cards, DAY0 + 1).typeLearning.map((c) => c.id)).toEqual([TYPED]);
    expect(d.answer(TYPED, 3, DAY0 + 1).requeue).toEqual([{ cardId: TYPED, minutes: 10 }]);
    expect(d.answer(TYPED, 3, DAY0 + 1).requeue).toEqual([]);
    expect(d.get(TYPED)).toMatchObject({ stage: 3, dueDay: DAY0 + 2, fsrs: null });
    // die Karteikarte hat davon nichts gemerkt
    expect(d.get(FLASH)).toEqual(flash);
    expect(isKnown('chien__n', d.cards)).toBe(true);
  });

  it('Langzeitphase: Karteikarte vergessen → Lernschritte, FSRS verbucht den Rückfall, das Eintippen bleibt', () => {
    const d = learned('chien__n');
    d.answer(TYPED, 3, DAY0 + 1);
    const typed = d.get(TYPED);
    const res = d.answer(FLASH, 1, DAY0 + 3);
    expect(res.requeue).toEqual([{ cardId: FLASH, minutes: 1 }]);
    expect(res.review).toMatchObject({ mode: 'review', fsrs: 1 });
    expect(d.get(FLASH)).toMatchObject({ stage: 2, step: 1, fails: 1 });
    expect(d.get(FLASH).fsrs?.lapses).toBe(1);
    expect(isKnown('chien__n', d.cards)).toBe(false);
    d.answer(FLASH, 3, DAY0 + 3);
    const back = d.answer(FLASH, 3, DAY0 + 3);
    expect(back.review.fsrs).toBeUndefined();
    expect(d.get(FLASH)).toMatchObject({ stage: 4, dueDay: DAY0 + 4 });
    expect(d.get(TYPED)).toEqual(typed);
    expect(isKnown('chien__n', d.cards)).toBe(true);
  });

  it('Langzeitphase: falsch getippt → noch zweimal tippen, dann zurück in den Zeitplan', () => {
    const d = learned('chien__n');
    d.answer(TYPED, 3, DAY0 + 1);
    expect(d.answer(TYPED, 1, DAY0 + 4).requeue).toEqual([{ cardId: TYPED, minutes: 1 }]);
    d.answer(TYPED, 3, DAY0 + 4);
    d.answer(TYPED, 3, DAY0 + 4);
    expect(d.get(TYPED)).toMatchObject({ stage: 4, dueDay: DAY0 + 5, fails: 1 });
  });

  it('„Kenn ich schon“: ohne Prüfung bekannt, beide Stapel melden sich in etwa zwei Wochen an verschiedenen Tagen', () => {
    const d = new Deck();
    const res = d.start('chien__n', 'known');
    expect(res.review).toMatchObject({ mode: 'known', rating: 4, cardId: FLASH });
    expect(res.requeue).toEqual([]);
    expect(d.get(FLASH)).toMatchObject({ stage: 4, dueDay: DAY0 + 16, introDay: DAY0 });
    expect(d.get(TYPED)).toMatchObject({ stage: 4, dueDay: DAY0 + 14, introDay: DAY0 });
    expect(isKnown('chien__n', d.cards)).toBe(true);
    expect(knownOutcome(ctx())).toEqual({ days: 14 });
    // zählt zum Tageswert der neuen Wörter
    expect(newWordsOn(d.cards, DAY0)).toBe(1);
  });

  it('„Kenn ich schon“ geht auch, solange ein begonnenes Wort seine ersten Lernschritte nicht geschafft hat', () => {
    const d = new Deck();
    d.start('chien__n', 3, DAY0);
    expect(canMarkKnown(d.get(FLASH))).toBe(true);
    expect(canMarkKnown(d.get(TYPED))).toBe(false);
    // am nächsten Tag: Die Karten behalten ihren Anlagetag
    const [flash, typed] = markKnown('chien__n', ctx(DAY0 + 1), { flash: d.get(FLASH), typed: d.get(TYPED) });
    expect(flash).toMatchObject({ id: FLASH, stage: 4, step: 0, learned: true, introDay: DAY0, dueDay: DAY0 + 1 + 16 });
    expect(typed).toMatchObject({ id: TYPED, stage: 4, learned: true, introDay: DAY0, dueDay: DAY0 + 1 + 14 });
    expect(canMarkKnown(flash)).toBe(false);
    // nach einem Rückfall aus der Langzeitphase gibt es „Kenn ich schon“ nicht mehr
    const l = learned('chat__n');
    l.answer('chat__n|fr-de', 1, DAY0 + 3);
    expect(canMarkKnown(l.get('chat__n|fr-de'))).toBe(false);
  });

  it('Satzkarte: eine Karte, erstes Eintippen am Folgetag', () => {
    const card = createSentenceCard('s1', ctx());
    expect(card).toMatchObject({ id: 's1|de-fr', kind: 'sentence', stage: 3, dueDay: DAY0 + 1 });
    const d = new Deck();
    d.put([card]);
    expect(dueToday(d.cards, DAY0 + 1).typeDue).toHaveLength(1);
    d.answer(card.id, 3, DAY0 + 1);
    expect(d.get(card.id).stage).toBe(4);
  });

  it('unter den Knöpfen steht, wann die Karte wiederkommt: erst Minuten, dann Tage', () => {
    // neues Wort
    expect(outcomes(null, ctx())).toEqual({ 1: { minutes: 1 }, 2: { minutes: 6 }, 3: { minutes: 10 }, 4: { days: 16 } });
    const d = new Deck();
    d.start('chien__n', 3);
    // zweiter Lernschritt: Gut und Einfach beenden das Lernen
    expect(outcomes(d.get(FLASH), ctx())).toEqual({ 1: { minutes: 1 }, 2: { minutes: 10 }, 3: { days: 3 }, 4: { days: 16 } });
    d.answer(FLASH, 3);
    // erstes Eintippen: Abstände aus FSRS
    expect(outcomes(d.get(TYPED), ctx(DAY0 + 1))).toEqual({ 1: { minutes: 1 }, 2: { days: 2 }, 3: { days: 3 }, 4: { days: 16 } });
    // falsch getippt: Nach den Lernschritten steht das erste Eintippen am nächsten Tag wieder an
    d.answer(TYPED, 1, DAY0 + 1);
    expect(outcomes(d.get(TYPED), ctx(DAY0 + 1))).toEqual({ 1: { minutes: 1 }, 2: { minutes: 6 }, 3: { minutes: 10 }, 4: { days: 1 } });
    const flash = outcomes(d.get(FLASH), ctx(DAY0 + 3));
    expect(flash[1]).toEqual({ minutes: 1 });
    expect((flash[3] as { days: number }).days).toBeGreaterThan(3);
  });

  it('ohne Bewertung vorgemerkt (aus einem Text gespeichert): Die Karteikarte steht am ersten Lernschritt', () => {
    const [flash, typed] = introduceWord('chien__n', ctx());
    expect(flash).toMatchObject({ id: FLASH, stage: 2, step: 1, introDay: DAY0 });
    expect(typed).toMatchObject({ id: TYPED, stage: 2, step: 0 });
    const d = new Deck();
    d.put([flash, typed]);
    expect(flashCount(dueToday(d.cards, DAY0))).toBe(1);
  });

  it('Lernstände der ersten Fassung werden auf getrennte Stapel umgestellt', () => {
    const base = { kind: 'word' as const, learned: false, fsrs: null, fails: 0, createdAt: 0, updatedAt: 0, dueDay: DAY0, lastDay: DAY0 - 1 };
    const cards = new Map<string, Card>(
      (
        [
          // gelernt, wartete auf den gemeinsamen Test am Folgetag
          { ...base, id: 'a|fr-de', itemId: 'a', direction: 'fr-de', stage: 3, step: 2, learned: true },
          { ...base, id: 'a|de-fr', itemId: 'a', direction: 'de-fr', stage: 3, step: 2, learned: true },
          // mitten in den alten Lernschritten: beide Richtungen als Karteikarte
          { ...base, id: 'b|fr-de', itemId: 'b', direction: 'fr-de', stage: 2, step: 2 },
          { ...base, id: 'b|de-fr', itemId: 'b', direction: 'de-fr', stage: 2, step: 1 },
          // Französisch → Deutsch geschafft, die andere Richtung noch offen
          { ...base, id: 'c|fr-de', itemId: 'c', direction: 'fr-de', stage: 2, step: 2, learned: true },
          { ...base, id: 'c|de-fr', itemId: 'c', direction: 'de-fr', stage: 2, step: 2 },
        ] as Card[]
      ).map((c) => [c.id, c]),
    );
    const changed = new Map(migrateCards(cards, ctx()).map((c) => [c.id, c]));
    expect(changed.get('a|fr-de')).toMatchObject({ stage: 4, dueDay: DAY0 - 1 + 3 });
    expect(changed.get('a|fr-de')?.fsrs).not.toBeNull();
    expect(changed.has('a|de-fr')).toBe(false);
    expect(changed.has('b|fr-de')).toBe(false);
    expect(changed.get('b|de-fr')).toMatchObject({ stage: 2, step: 0 });
    expect(changed.get('c|fr-de')).toMatchObject({ stage: 4 });
    expect(changed.get('c|de-fr')).toMatchObject({ stage: 3, step: 0, dueDay: DAY0 });
    // ein zweiter Lauf ändert nichts mehr
    for (const c of changed.values()) cards.set(c.id, c);
    expect(migrateCards(cards, ctx())).toEqual([]);
  });
});

describe('Geschwisterregel', () => {
  it('Karteikarte und Eintippen desselben Worts kommen nie am selben Tag', () => {
    const d = learned('chien__n');
    d.answer(TYPED, 3, DAY0 + 1);
    // Tag 4: Die Karteikarte ist seit gestern fällig, das Eintippen heute. Eine kommt, die andere wartet.
    const due = dueToday(d.cards, DAY0 + 4);
    expect(due.flashDue.map((c) => c.id)).toEqual([FLASH]);
    expect(due.typeDue).toHaveLength(0);
    expect(due.deferred.map((c) => c.id)).toEqual([TYPED]);
    d.answer(FLASH, 3, DAY0 + 4);
    // am selben Tag bleibt das Eintippen zurückgestellt
    expect(dueCount(dueToday(d.cards, DAY0 + 4))).toBe(0);
    // am nächsten Tag ist es dran
    expect(dueToday(d.cards, DAY0 + 5).typeDue.map((c) => c.id)).toEqual([TYPED]);
  });

  it('wer die Karteikarte gerade neu lernt, tippt das Wort an diesem Tag nicht', () => {
    const d = learned('chien__n');
    d.answer(TYPED, 3, DAY0 + 1);
    d.answer(FLASH, 1, DAY0 + 4);
    const due = dueToday(d.cards, DAY0 + 4);
    expect(due.flashLearning.map((c) => c.id)).toEqual([FLASH]);
    expect(due.typeDue).toHaveLength(0);
  });

  it('über viele Wochen nie beide Karten eines Worts am selben Tag', () => {
    const d = new Deck();
    const ids = ['a__n', 'b__n', 'c__n', 'd__n', 'e__n'];
    for (const id of ids) d.start(id, 'known');
    for (let day = DAY0 + 1; day < DAY0 + 200; day++) {
      const due = dueToday(d.cards, day);
      const open = [...due.typeDue, ...due.flashDue];
      const items = open.map((c) => c.itemId);
      expect(new Set(items).size).toBe(items.length);
      for (const c of open) d.answer(c.id, 3, day);
      const seenToday = d.reviews.filter((r) => r.day === day).map((r) => r.itemId);
      expect(new Set(seenToday).size).toBe(seenToday.length);
    }
  });
});

describe('Sitzung', () => {
  const card = (id: string): SessionItem => ({ kind: 'card', cardId: id });

  const MIN = 60_000;
  const idOf = (item: SessionItem | null): string | null => (item && item.kind === 'card' ? item.cardId : null);

  it('eine Karte in den Lernschritten kommt wieder, sobald ihre Minuten um sind', () => {
    let s: Session = createSession(Array.from({ length: 12 }, (_, i) => card(`f${i}`)));
    let now = 0;
    const first = nextItem(s, now);
    expect(idOf(first.item)).toBe('f0');
    s = requeue(first.session, [{ cardId: 'x', minutes: 1 }], now);
    const order: string[] = [];
    // jede Karte dauert 20 Sekunden: nach drei weiteren ist die Minute um
    for (let i = 0; i < 5; i++) {
      now += 20_000;
      const step = nextItem(s, now);
      s = step.session;
      order.push(idOf(step.item) ?? '');
    }
    expect(order).toEqual(['f1', 'f2', 'x', 'f3', 'f4']);
  });

  it('10 Minuten sind 10 Minuten, egal wie viele Karten dazwischen liegen', () => {
    let s: Session = createSession(Array.from({ length: 200 }, (_, i) => card(`f${i}`)));
    s = requeue(s, [{ cardId: 'x', minutes: 10 }], 0);
    let now = 0;
    let seen = 0;
    for (;;) {
      now += 5_000;
      const step = nextItem(s, now);
      s = step.session;
      if (idOf(step.item) === 'x') break;
      seen++;
    }
    expect(now).toBe(10 * MIN);
    expect(seen).toBe(119);
  });

  it('ohne andere Karten kommt die Karte früher, aber nie zweimal direkt hintereinander, wenn es Auswahl gibt', () => {
    let s: Session = createSession([]);
    s = requeue(
      s,
      [
        { cardId: 'a', minutes: 1 },
        { cardId: 'b', minutes: 10 },
      ],
      0,
    );
    const one = nextItem(s, 1000);
    expect(one.item).toEqual(card('a'));
    s = requeue(one.session, [{ cardId: 'a', minutes: 1 }], 1000);
    const two = nextItem(s, 2000);
    expect(two.item).toEqual(card('b'));
    expect(remaining(two.session)).toBe(1);
    expect(nextItem(nextItem(two.session, 3000).session, 4000).item).toBeNull();
  });

  it('Karten, die schon in den Lernschritten stecken, sind zu Beginn sofort dran', () => {
    let s: Session = createSession([card('f0'), card('f1')], ['l0', 'l1'], 5 * MIN);
    const order: string[] = [];
    for (let i = 0; i < 4; i++) {
      const step = nextItem(s, 5 * MIN);
      s = step.session;
      order.push(idOf(step.item) ?? '');
    }
    expect(order).toEqual(['l0', 'l1', 'f0', 'f1']);
  });

  it('neue Wörter werden zwischen die Wiederholungen gemischt', () => {
    const fresh = (id: string): SessionItem => ({ kind: 'new', wordId: id });
    const mixed = interleave([card('a'), card('b'), card('c'), card('d'), card('e'), card('f'), card('g')], [fresh('n1'), fresh('n2'), fresh('n3'), fresh('n4')]);
    expect(mixed.map((i) => (i.kind === 'new' ? i.wordId : i.cardId))).toEqual(['a', 'b', 'c', 'n1', 'd', 'e', 'f', 'n2', 'g', 'n3', 'n4']);
    expect(interleave([], [fresh('n1')])).toEqual([fresh('n1')]);
  });

  it('offene Lernschritte stehen nach dem Neustart wieder vorn', () => {
    let s = createSession([card('f0')], ['x', 'y']);
    const order: string[] = [];
    for (;;) {
      const step = nextItem(s, 0);
      if (!step.item) break;
      s = step.session;
      order.push((step.item as { cardId: string }).cardId);
    }
    expect(order).toEqual(['x', 'y', 'f0']);
    expect(remaining(append(s, [card('z')]))).toBe(1);
  });
});

describe('Neue Wörter und Statistik', () => {
  const words = Array.from({ length: 30 }, (_, i) => ({ id: `w${i}__n`, rank: i }) as Word);

  it('neue Wörter: vorgemerkte zuerst, dann der Stapel in Lernreihenfolge', () => {
    const d = new Deck();
    d.start('w0__n', 3);
    expect(pickNewWords(words, d.cards, 4, ['w9__n', 'w0__n', 'gibtsnicht'])).toEqual(['w9__n', 'w1__n', 'w2__n', 'w3__n']);
    expect(newWordsOn(d.cards, DAY0)).toBe(1);
    d.put(markKnown('w5__n', ctx()));
    // „Kenn ich schon“ zählt zu den neuen Wörtern des Tages
    expect(newWordsOn(d.cards, DAY0)).toBe(2);
  });

  it('Status: neu, lernend, sicher', () => {
    const d = learned('w1__n');
    expect(wordStatus('w0__n', d.cards)).toBe('neu');
    expect(wordStatus('w1__n', d.cards)).toBe('lernend');
    for (let day = DAY0 + 1; day < DAY0 + 200 && wordStatus('w1__n', d.cards) !== 'sicher'; day++) {
      const due = dueToday(d.cards, day);
      for (const c of [...due.typeDue, ...due.flashDue]) d.answer(c.id, 3, day);
    }
    expect(wordStatus('w1__n', d.cards)).toBe('sicher');
    expect(countWords(['w0__n', 'w1__n'], d.cards)).toEqual({ neu: 1, lernend: 0, sicher: 1, bekannt: 1 });
    expect([...knownWordIds(d.cards)]).toEqual(['w1__n']);
  });

  it('fällige Karten nach Tagen, Trefferquote, Sorgenkinder', () => {
    const d = learned('w1__n');
    // morgen das erste Eintippen, in drei Tagen die Karteikarte
    expect(dueByDay(d.cards, DAY0, 4)).toEqual([0, 1, 0, 1]);
    d.answer('w1__n|de-fr', 1, DAY0 + 1);
    expect(accuracy(d.reviews, DAY0)).toEqual({ total: 1, correct: 0, rate: 0 });
    expect(troubleItems(d.cards)).toEqual([]);
    const card = d.get('w1__n|de-fr');
    d.put([{ ...card, fails: 3 }]);
    expect(troubleItems(d.cards)).toEqual([{ itemId: 'w1__n', fails: 3 }]);
  });

  it('Vorschau der Wiederholungslast: morgen das Eintippen der heutigen Wörter, jede Karte zählt einmal', () => {
    const empty = new Map<string, Card>();
    const ten = loadForecast(empty, DAY0, 10, scheduler, 30);
    const twenty = loadForecast(empty, DAY0, 20, scheduler, 30);
    expect(ten[0]).toBe(0);
    expect(ten[1]).toBe(10);
    // Tag 3: Eintippen der Wörter von gestern (10, dazu 1 vergessenes von vorgestern) und die Karteikarten von Tag 0 (10)
    expect(ten[3]).toBe(21);
    expect(twenty[29]).toBeGreaterThan(ten[29]);
    expect(twenty[29]).toBeGreaterThan(60);
    expect(twenty[29]).toBeLessThan(200);
    // heute schon alles gelernt: Die neuen Wörter von heute zählen nicht noch einmal
    expect(loadForecast(empty, DAY0, 10, scheduler, 30, 0)[1]).toBe(0);
    // ein einzelnes gelerntes Wort: zwei Karten, jede einmal
    const one = loadForecast(learned('w1__n').cards, DAY0, 0, scheduler, 6, 0);
    expect(one).toEqual([0, 1, 0, 1, 1, 0]);
  });
});

describe('Simulation: ein Lernender über Wochen', () => {
  function simulate(wordCount: number, days: number, newPerDay: number) {
    const d = new Deck();
    const words = Array.from({ length: wordCount }, (_, i) => ({ id: `w${i}__n`, rank: i }) as Word);
    let rng = 42;
    const random = () => ((rng = (rng * 1103515245 + 12345) & 0x7fffffff), rng / 0x7fffffff);
    let maxPerDay = 0;
    for (let day = DAY0; day < DAY0 + days; day++) {
      const due = dueToday(d.cards, day);
      const fresh = pickNewWords(words, d.cards, Math.max(0, newPerDay - newWordsOn(d.cards, day)));
      const item = (c: Card): SessionItem => ({ kind: 'card', cardId: c.id });
      const main: SessionItem[] = [...due.typeDue.map(item), ...interleave(due.flashDue.map(item), fresh.map((wordId) => ({ kind: 'new', wordId })))];
      // jede Karte dauert acht Sekunden
      let clock = day * 86_400_000;
      let s = createSession(main, [...due.typeLearning, ...due.flashLearning].map((c) => c.id), clock);
      let shown = 0;
      for (let guard = 0; guard < 20000; guard++) {
        const step = nextItem(s, clock);
        if (!step.item) break;
        s = step.session;
        shown++;
        clock += 8000;
        const rating: Rating = random() < 0.12 ? 1 : 3;
        const res = step.item.kind === 'new' ? d.start(step.item.wordId, rating, day) : d.answer(step.item.cardId, rating, day);
        s = requeue(s, res.requeue, clock);
      }
      maxPerDay = Math.max(maxPerDay, shown);
      // am Ende des Tages ist keine Karte mehr mitten in den Lernschritten
      const after = dueToday(d.cards, day);
      expect(after.flashLearning.length + after.typeLearning.length).toBe(0);
    }
    return { d, words, maxPerDay };
  }

  it('200 Wörter: alle werden gelernt, die Karten bleiben konsistent', () => {
    const { d, words } = simulate(200, 40, 20);
    const counts = countWords(words.map((w) => w.id), d.cards);
    expect(counts.neu).toBe(0);
    expect(counts.bekannt).toBe(200);
    expect(d.cards.size).toBe(400);
    for (const c of d.cards.values()) {
      if (c.stage === 4) expect(c.fsrs).not.toBeNull();
      expect(c.stage).toBeGreaterThan(2);
      expect(c.dueDay).toBeGreaterThanOrEqual(DAY0);
    }
  });

  it('2.000 Wörter über 120 Tage: Tageslast bleibt im Rahmen', () => {
    const { d, words, maxPerDay } = simulate(2000, 120, 20);
    const counts = countWords(words.map((w) => w.id), d.cards);
    expect(counts.neu).toBe(0);
    expect(counts.bekannt).toBe(2000);
    expect(counts.sicher).toBeGreaterThan(800);
    expect(maxPerDay).toBeLessThan(600);
  });
});
