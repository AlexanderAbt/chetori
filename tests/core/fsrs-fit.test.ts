import { describe, expect, it } from 'vitest';
import { FSRS5_WEIGHTS, createScheduler } from '@/src/core/fsrs';
import { evaluate, fitWeights, historiesOf, type History } from '@/src/core/fsrs-fit';
import type { Rating, Review } from '@/src/core/types';
import { answer, markKnown, cardId, startWord } from '@/src/core/vocab/machine';
import type { Card } from '@/src/core/types';

/** Zufall mit festem Startwert, damit die Tests immer gleich laufen. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Ein Lernender, dessen Gedächtnis den übergebenen Parametern folgt: erzeugt Verläufe wie die App. */
function simulate(weights: number[], cards: number, reviewsPerCard: number, seed: number): History[] {
  const truth = createScheduler({ weights });
  const plan = createScheduler();
  const random = rng(seed);
  const out: History[] = [];
  for (let c = 0; c < cards; c++) {
    const first: Rating = random() < 0.15 ? 2 : random() < 0.2 ? 4 : 3;
    let real = truth.first(0, first);
    let planned = plan.first(0, first);
    let day = 0;
    const h: History = { ratings: [first], gaps: [0] };
    for (let i = 0; i < reviewsPerCard; i++) {
      const gap = planned.scheduledDays;
      day += gap;
      const knew = random() < truth.retrievability(real, day);
      const rating: Rating = knew ? (random() < 0.1 ? 2 : random() < 0.12 ? 4 : 3) : 1;
      h.ratings.push(rating);
      h.gaps.push(gap);
      real = truth.next(real, day, rating);
      planned = plan.next(planned, day, rating);
    }
    out.push(h);
  }
  return out;
}

describe('Verlauf nachbauen', () => {
  const ctxAt = (day: number) => ({ day, now: day * 86_400_000 + 50_000_000, scheduler: createScheduler() });

  it('liefert dieselben Stände wie die Lernlogik', () => {
    // Ein Wort durch die App schicken: als Karteikarte lernen, am Folgetag eintippen, dann
    // Langzeit-Abfragen in beiden Stapeln mit einem Rückfall der Karteikarte
    const cards = new Map<string, Card>();
    const reviews: Review[] = [];
    const log = (result: { cards: Card[]; review: Review }) => {
      for (const c of result.cards) cards.set(c.id, c);
      reviews.push({ ...result.review, at: result.review.at + reviews.length });
    };
    const rate = (id: string, rating: Rating, day: number) => {
      const card = cards.get(id)!;
      const sibling = [...cards.values()].find((c) => c.itemId === card.itemId && c.id !== card.id);
      log(answer(card, sibling, rating, ctxAt(day), { ms: 1000 }));
    };
    const fr = cardId('w1', 'fr-de');
    const de = cardId('w1', 'de-fr');
    log(startWord('w1', 3, ctxAt(10), { ms: 1000 }));
    // Lernschritte zählen nicht, erst das Ende der Lernphase startet die Karteikarte mit „Gut“
    rate(fr, 3, 10);
    expect(cards.get(fr)!.stage).toBe(4);
    expect(cards.get(de)!.stage).toBe(3);
    rate(de, 3, 11); // erstes Eintippen: Die Eintipp-Karte startet für sich
    rate(fr, 3, 13);
    rate(de, 2, 14);
    rate(fr, 1, 30); // vergessen: zurück in die Lernschritte
    for (let i = 0; i < 4 && cards.get(fr)!.stage === 2; i++) rate(fr, 3, 30);
    rate(fr, 3, 31);
    rate(de, 4, 40);

    const histories = historiesOf(reviews);
    expect(histories).toHaveLength(2);
    const byLength = [...histories].sort((a, b) => a.ratings.length - b.ratings.length);
    expect(byLength[0]).toEqual({ ratings: [3, 2, 4], gaps: [0, 3, 26] });
    expect(byLength[1]).toEqual({ ratings: [3, 3, 1, 3], gaps: [0, 3, 17, 1] });

    // Der nachgebaute Stand stimmt mit dem der Karte überein
    const scheduler = createScheduler();
    const replay = (h: History, startDay: number) => {
      let state = scheduler.first(startDay, h.ratings[0]);
      let day = startDay;
      for (let i = 1; i < h.ratings.length; i++) {
        day += h.gaps[i];
        state = scheduler.next(state, day, h.ratings[i]);
      }
      return state;
    };
    expect(replay(byLength[0], 11).stability).toBeCloseTo(cards.get(de)!.fsrs!.stability, 6);
    expect(replay(byLength[1], 10).stability).toBeCloseTo(cards.get(fr)!.fsrs!.stability, 6);
  });

  it('Verläufe der ersten Fassung: Der bestandene Test startet beide Richtungen', () => {
    const base = { itemId: 'w9', ms: 800 };
    const reviews: Review[] = [
      { ...base, id: 'r0', cardId: 'w9|fr-de', at: 0, day: 5, rating: 3, stage: 2, mode: 'learn' },
      { ...base, id: 'r1', cardId: 'w9|de-fr', at: 1, day: 6, rating: 3, stage: 3, mode: 'test' },
      { ...base, id: 'r2', cardId: 'w9|fr-de', at: 2, day: 9, rating: 3, stage: 4, mode: 'review' },
      { ...base, id: 'r3', cardId: 'w9|de-fr', at: 3, day: 10, rating: 2, stage: 4, mode: 'review' },
    ];
    expect(historiesOf(reviews)).toEqual([
      { ratings: [3, 2], gaps: [0, 4] },
      { ratings: [3, 3], gaps: [0, 3] },
    ]);
  });

  it('„Kenn ich schon“ startet beide Richtungen mit „Einfach“', () => {
    const known = markKnown('w2', ctxAt(5));
    const base = { itemId: 'w2', ms: 800, stage: 4 as const };
    const reviews: Review[] = [
      { ...base, id: 'r1', cardId: known[0].id, at: 1, day: 5, rating: 4, mode: 'known' },
      { ...base, id: 'r2', cardId: known[1].id, at: 2, day: 21, rating: 3, mode: 'review' },
      { ...base, id: 'r3', cardId: known[0].id, at: 3, day: 22, rating: 3, mode: 'review' },
      { ...base, id: 'r4', cardId: known[0].id, at: 4, day: 22, rating: 3, mode: 'cram' },
    ];
    expect(historiesOf(reviews)).toEqual([
      { ratings: [4, 3], gaps: [0, 17] },
      { ratings: [4, 3], gaps: [0, 16] },
    ]);
  });

  it('ein nicht bestandener erster Test startet nichts', () => {
    const reviews: Review[] = [
      { id: 'r1', cardId: 'w3|de-fr', itemId: 'w3', at: 1, day: 5, rating: 1, ms: 1, stage: 3, mode: 'test' },
      { id: 'r2', cardId: 'w3|de-fr', itemId: 'w3', at: 2, day: 5, rating: 3, ms: 1, stage: 2, mode: 'learn' },
    ];
    expect(historiesOf(reviews)).toEqual([]);
  });
});

describe('Vorhersage bewerten', () => {
  it('rechnet wie der Planer', () => {
    const scheduler = createScheduler();
    const state = scheduler.first(0, 3);
    const h: History = { ratings: [3, 3, 1], gaps: [0, 3, 10] };
    const after = scheduler.next(state, 3, 3);
    const r1 = scheduler.retrievability(state, 3);
    const r2 = scheduler.retrievability(after, 13);
    const result = evaluate(FSRS5_WEIGHTS, [h]);
    expect(result.count).toBe(2);
    expect(result.predicted).toBeCloseTo((r1 + r2) / 2, 5);
    expect(result.actual).toBe(0.5);
    expect(result.loss).toBeCloseTo(-(Math.log(r1) + Math.log(1 - r2)) / 2, 5);
  });

  it('Abfragen am selben Tag zählen nicht', () => {
    expect(evaluate(FSRS5_WEIGHTS, [{ ratings: [3, 3], gaps: [0, 0] }]).count).toBe(0);
  });
});

describe('Anpassung', () => {
  it('lernt, dass jemand langsamer vergisst als der Durchschnitt', async () => {
    // wahres Gedächtnis: Start-Stabilitäten dreimal so hoch, kräftigeres Wachstum
    const truth = [...FSRS5_WEIGHTS];
    truth[1] *= 3;
    truth[2] *= 3;
    truth[3] *= 2;
    truth[8] *= 1.25;
    const histories = simulate(truth, 500, 6, 7);
    const fit = await fitWeights(histories);
    expect(fit.before.count).toBe(3000);
    expect(fit.before.actual).toBeGreaterThan(fit.before.predicted + 0.02);
    expect(fit.better).toBe(true);
    expect(fit.after.loss).toBeLessThan(fit.before.loss);
    expect(Math.abs(fit.after.predicted - fit.after.actual)).toBeLessThan(0.015);
    // Richtung stimmt: „Gut“ beim ersten Mal ergibt jetzt einen längeren Abstand
    expect(fit.weights[2]).toBeGreaterThan(FSRS5_WEIGHTS[2] * 1.5);
    expect(createScheduler({ weights: fit.weights }).first(0, 3).scheduledDays).toBeGreaterThan(createScheduler().first(0, 3).scheduledDays);
    // nicht schlechter als die wahren Parameter es wären (bis auf Rauschen)
    expect(fit.after.loss).toBeLessThan(evaluate(truth, histories).loss + 0.01);
    // Ordnung der Start-Stabilitäten bleibt erhalten
    expect(fit.weights[0]).toBeLessThanOrEqual(fit.weights[1]);
    expect(fit.weights[1]).toBeLessThanOrEqual(fit.weights[2]);
    expect(fit.weights[2]).toBeLessThanOrEqual(fit.weights[3]);
  });

  it('lernt, dass jemand schneller vergisst', async () => {
    const truth = [...FSRS5_WEIGHTS];
    truth[1] *= 0.5;
    truth[2] *= 0.5;
    truth[3] *= 0.5;
    truth[8] *= 0.8;
    const fit = await fitWeights(simulate(truth, 500, 6, 11));
    expect(fit.before.actual).toBeLessThan(fit.before.predicted - 0.02);
    expect(fit.better).toBe(true);
    expect(fit.weights[2]).toBeLessThan(FSRS5_WEIGHTS[2]);
    expect(Math.abs(fit.after.predicted - fit.after.actual)).toBeLessThan(0.02);
  });

  it('bleibt bei den Standardwerten, wenn sie passen oder Daten fehlen', async () => {
    const typical = await fitWeights(simulate([...FSRS5_WEIGHTS], 300, 5, 3));
    for (const i of [1, 2, 3, 8, 11]) expect(typical.weights[i] / FSRS5_WEIGHTS[i]).toBeGreaterThan(0.6);
    for (const i of [1, 2, 3, 8, 11]) expect(typical.weights[i] / FSRS5_WEIGHTS[i]).toBeLessThan(1.6);
    const few = await fitWeights(simulate([...FSRS5_WEIGHTS], 4, 2, 5));
    for (let i = 0; i < FSRS5_WEIGHTS.length; i++) expect(few.weights[i] / FSRS5_WEIGHTS[i]).toBeGreaterThan(0.7);
    const none = await fitWeights([]);
    expect(none).toMatchObject({ better: false, weights: FSRS5_WEIGHTS });
  });

  it('meldet den Fortschritt', async () => {
    const seen: number[] = [];
    await fitWeights(simulate([...FSRS5_WEIGHTS], 30, 3, 1), { rounds: 1, tick: (p) => void seen.push(p) });
    expect(seen).toHaveLength(11);
    expect(seen[seen.length - 1]).toBe(1);
  });
});
