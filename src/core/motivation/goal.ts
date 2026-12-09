/**
 * Tagesziel, Serie und Wochenziel.
 *
 * - Tagesziel mit Mindestversion: Minimum sind die fälligen Karten oder 5 Minuten.
 * - Serie mit Puffer: zählt Tage mit erfülltem Minimum. Zwei Puffertage pro Woche; ein verpasster
 *   Tag friert die Serie ein, statt sie zu löschen.
 */
import { weekStartOf } from '../time';
import type { DayLog } from '../types';

export const GOAL_SECONDS = 300;
export const BUFFER_DAYS_PER_WEEK = 2;

export type Area = keyof DayLog['seconds'];

export function emptyDayLog(day: number, now: number): DayLog {
  return {
    id: `day-${day}`,
    day,
    seconds: { vocab: 0, grammar: 0, listen: 0, speak: 0, write: 0 },
    reviews: 0,
    newWords: 0,
    dueAtStart: 0,
    dueDone: 0,
    goalMet: false,
    updatedAt: now,
  };
}

/**
 * Jedes Gerät führt sein eigenes Tagesprotokoll (so überschreibt beim Abgleich keins das andere).
 * Für Ring, Serie und Wochenziel werden die Protokolle eines Tages zusammengezählt.
 */
export function combineDayLogs(logs: readonly DayLog[]): DayLog | undefined {
  if (logs.length === 0) return undefined;
  if (logs.length === 1) return logs[0];
  const sum = emptyDayLog(logs[0].day, 0);
  for (const l of logs) {
    for (const area of Object.keys(sum.seconds) as Area[]) sum.seconds[area] += l.seconds[area];
    sum.reviews += l.reviews;
    sum.newWords += l.newWords;
    sum.dueDone += l.dueDone;
    sum.dueAtStart = Math.max(sum.dueAtStart, l.dueAtStart);
    sum.goalMet = sum.goalMet || l.goalMet;
    sum.updatedAt = Math.max(sum.updatedAt, l.updatedAt);
  }
  return { ...sum, goalMet: sum.goalMet || goalProgress(sum).met };
}

export function totalSeconds(log: DayLog | undefined): number {
  if (!log) return 0;
  const s = log.seconds;
  return s.vocab + s.grammar + s.listen + s.speak + s.write;
}

/** Füllstand des Rings (0 bis 1) und ob das Minimum erreicht ist. */
export function goalProgress(log: DayLog | undefined): { fraction: number; met: boolean; byCards: number; byTime: number } {
  if (!log) return { fraction: 0, met: false, byCards: 0, byTime: 0 };
  const byTime = Math.min(1, totalSeconds(log) / GOAL_SECONDS);
  const byCards = log.dueAtStart > 0 ? Math.min(1, log.dueDone / log.dueAtStart) : 0;
  const fraction = Math.max(byTime, byCards);
  return { fraction, met: fraction >= 1, byCards, byTime };
}

/** Tagesprotokoll fortschreiben. Ist das Minimum einmal erreicht, bleibt der Tag erfüllt. */
export function updateDayLog(log: DayLog, change: Partial<Omit<DayLog, 'seconds' | 'id' | 'day'>> & { add?: Partial<DayLog['seconds']> }, now: number): DayLog {
  const { add, ...rest } = change;
  const seconds = { ...log.seconds };
  if (add) for (const [area, value] of Object.entries(add) as [Area, number][]) seconds[area] += value;
  const next: DayLog = { ...log, ...rest, seconds, updatedAt: now };
  return { ...next, goalMet: log.goalMet || goalProgress(next).met };
}

export type Streak = {
  /** Tage mit erfülltem Minimum in der laufenden Serie */
  count: number;
  /** heute schon erfüllt */
  today: boolean;
  /** gestern verpasst, aber vom Puffer gehalten */
  frozen: boolean;
  /** verbleibende Puffertage in dieser Woche */
  buffersLeft: number;
};

/**
 * Serie berechnen. Verpasste Tage verbrauchen den Puffer der jeweiligen Kalenderwoche
 * (Montag bis Sonntag). Der dritte verpasste Tag einer Woche beendet die Serie.
 */
export function streak(logs: readonly DayLog[], today: number): Streak {
  const met = new Set(logs.filter((l) => l.goalMet).map((l) => l.day));
  const first = logs.reduce((min, l) => Math.min(min, l.day), today);
  const missed = new Map<number, number>();
  let count = met.has(today) ? 1 : 0;
  let frozen = false;
  for (let day = today - 1; day >= first; day--) {
    if (met.has(day)) {
      count += 1;
      continue;
    }
    const week = weekStartOf(day);
    const used = (missed.get(week) ?? 0) + 1;
    missed.set(week, used);
    if (used > BUFFER_DAYS_PER_WEEK) break;
    if (day === today - 1) frozen = true;
  }
  if (count === 0) frozen = false;
  const usedThisWeek = missed.get(weekStartOf(today)) ?? 0;
  return { count, today: met.has(today), frozen: frozen && count > 0, buffersLeft: Math.max(0, BUFFER_DAYS_PER_WEEK - usedThisWeek) };
}

/** Aktive Sekunden einer Woche (Montag bis Sonntag), gesamt und je Bereich. */
export function weekSeconds(logs: readonly DayLog[], today: number): { total: number; speak: number } {
  const start = weekStartOf(today);
  let total = 0;
  let speak = 0;
  for (const l of logs) {
    if (l.day < start || l.day > start + 6) continue;
    total += totalSeconds(l);
    speak += l.seconds.speak;
  }
  return { total, speak };
}
