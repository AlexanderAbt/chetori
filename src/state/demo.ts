/**
 * Demo-Lernstand: spielt mit der echten Lernlogik eine Anzahl Lerntage durch. Damit lassen sich
 * spätere Stufen ausprobieren (Langzeitphase, freigeschaltete Themen, Texte), ohne wochenlang
 * zu lernen. Erreichbar über das Entwickler-Menü.
 */
import { UNITS, WORDS } from '../content/pack';
import { createScheduler } from '../core/fsrs';
import { bilanzResult } from '../core/grammar/unlock';
import { emptyDayLog, updateDayLog } from '../core/motivation/goal';
import { DAY_MS, HOUR_MS } from '../core/time';
import type { Card, DayLog, ExerciseResult, Rating, Review, UnitProgress } from '../core/types';
import { answer, startWord, type Ctx } from '../core/vocab/machine';
import { dueToday, newWordsOn, pickNewWords, scheduledCount, siblingOf } from '../core/vocab/queue';
import { createSession, interleave, nextItem, requeue, type SessionItem } from '../core/vocab/session';
import { knownWordIds } from '../core/vocab/stats';
import { emptySnapshot, type Snapshot } from '../data/repo';

export type DemoOptions = {
  /** so viele Lerntage liegen zurück */
  days: number;
  /** heutiger Lerntag */
  today: number;
  newPerDay: number;
  deviceId: string;
  /** Anteil „Nochmal“ */
  lapseRate?: number;
  /** jeder wievielte Tag ausfällt (0 = keiner) */
  skipEvery?: number;
};

export function demoSnapshot(options: DemoOptions): Snapshot {
  const scheduler = createScheduler();
  const cards = new Map<string, Card>();
  const reviews: Review[] = [];
  const days: DayLog[] = [];
  const units: UnitProgress[] = [];
  const results: ExerciseResult[] = [];
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
  const lapse = options.lapseRate ?? 0.1;
  let unitIndex = 0;

  for (let day = options.today - options.days; day < options.today; day++) {
    if (options.skipEvery && (day - options.today) % options.skipEvery === 0) continue;
    let at = day * DAY_MS + 18 * HOUR_MS;
    const ctx = (): Ctx => ({ now: (at += 9000), day, scheduler });
    const due = dueToday(cards, day);
    const fresh = pickNewWords(WORDS, cards, Math.max(0, options.newPerDay - newWordsOn(cards, day)));
    // wie in der App: erst Eintippen, dann Karteikarten mit den neuen Wörtern dazwischen
    const item = (c: Card): SessionItem => ({ kind: 'card', cardId: c.id });
    const main: SessionItem[] = [...due.typeDue.map(item), ...interleave(due.flashDue.map(item), fresh.map((wordId) => ({ kind: 'new', wordId })))];
    let session = createSession(main, [...due.typeLearning, ...due.flashLearning].map((c) => c.id), at);
    let count = 0;
    let dueDone = 0;
    for (let guard = 0; guard < 20000; guard++) {
      const step = nextItem(session, at);
      if (!step.item) break;
      session = step.session;
      const r = random();
      const rating: Rating = r < lapse ? 1 : r < lapse + 0.08 ? 2 : r > 0.93 ? 4 : 3;
      const meta = { ms: 2500 + Math.floor(random() * 4000) };
      if (step.item.kind === 'new') {
        // ein neues Wort ist selten schon bekannt, sonst wird es als Karteikarte bewertet
        const started = startWord(step.item.wordId, random() < 0.04 ? 'known' : rating === 1 ? 3 : rating, ctx(), meta);
        for (const c of started.cards) cards.set(c.id, c);
        reviews.push(started.review);
        session = requeue(session, started.requeue, at);
        count++;
        continue;
      }
      const card = cards.get(step.item.cardId);
      if (!card) continue;
      const result = answer(card, siblingOf(card, cards), rating, ctx(), meta);
      for (const c of result.cards) cards.set(c.id, c);
      reviews.push(result.review);
      session = requeue(session, result.requeue, at);
      count++;
      if (card.stage >= 3) dueDone++;
    }
    const start = day * DAY_MS + 18 * HOUR_MS;
    const log = updateDayLog(
      { ...emptyDayLog(day, start), id: `d${day}-${options.deviceId}`, dueAtStart: scheduledCount(due) },
      { add: { vocab: count * 8, grammar: 240, listen: day % 2 === 0 ? 180 : 0 }, reviews: count, newWords: fresh.length, dueDone },
      at,
    );
    days.push({ ...log, goalMet: true });

    // Grammatik: etwa alle fünf Lerntage eine Einheit, sobald ihre Wörter bekannt sind
    const unit = UNITS[unitIndex];
    if (unit && days.length % 5 === 0) {
      const known = knownWordIds(cards);
      if (unit.req.filter((id) => !known.has(id)).length <= unit.req.length * 0.1) {
        const score = 0.8 + random() * 0.2;
        units.push({
          id: unit.id,
          unitId: unit.id,
          dialogDay: day - 3,
          discoverDay: day - 3,
          ruleDay: day - 2,
          practiceRounds: 2,
          practiceBest: 0.9,
          applyDay: day - 1,
          bilanz: { day, ...bilanzResult(Math.round(score * 10), 10) },
          updatedAt: at,
        });
        unit.exercises.slice(0, 16).forEach((ex, i) =>
          results.push({ id: `e-${unit.id}-${i}`, exerciseId: ex.id, unitId: unit.id, topicId: unit.id, at: at + i, day, correct: random() > 0.2, context: 'practice' }),
        );
        unitIndex++;
      }
    }
  }
  return { ...emptySnapshot(), cards: [...cards.values()], reviews, days, units, results };
}
