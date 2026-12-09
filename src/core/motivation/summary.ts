/**
 * Was der Partner sehen darf: Serie und Fortschritt in echten Größen, keine Fehler und keine
 * einzelnen Karten. Dieselbe Rechnung dient der eigenen Fortschritts-Seite.
 */
import type { PackedUnit } from '../../content/types';
import { isUnitDone } from '../grammar/unlock';
import type { Card, DayLog, PartnerSummary, UnitProgress, Word } from '../types';
import type { Level } from '../../content/schema';
import { countWords, knownWordIds } from '../vocab/stats';
import { combineDayLogs, streak, weekSeconds } from './goal';
import { estimatedLevel, levelCoverage } from './progress';

export type SummaryInput = {
  userId: string;
  name: string;
  today: number;
  now: number;
  cards: ReadonlyMap<string, Card>;
  /** Tagesprotokolle aller Geräte */
  dayLogs: readonly DayLog[];
  unitProgress: ReadonlyMap<string, UnitProgress>;
  /** Niveaus bestandener Probeprüfungen */
  exams: readonly Level[];
  words: readonly Word[];
  units: readonly PackedUnit[];
  coverageBase: readonly number[];
};

/** Tagesprotokolle mehrerer Geräte zu einem Protokoll je Tag zusammenlegen. */
export function mergeDays(logs: readonly DayLog[]): DayLog[] {
  const byDay = new Map<number, DayLog[]>();
  for (const l of logs) {
    const list = byDay.get(l.day);
    if (list) list.push(l);
    else byDay.set(l.day, [l]);
  }
  return [...byDay.values()].map((list) => combineDayLogs(list)!);
}

export function summaryOf(input: SummaryInput): PartnerSummary {
  const known = knownWordIds(input.cards);
  const counts = countWords(
    input.words.map((w) => w.id),
    input.cards,
  );
  const days = mergeDays(input.dayLogs);
  const s = streak(days, input.today);
  const week = weekSeconds(days, input.today);
  const unitCount = (level: 'A1' | 'A2') => {
    const all = input.units.filter((u) => u.level === level);
    return { done: all.filter((u) => isUnitDone(input.unitProgress.get(u.id))).length, total: all.length };
  };
  const level = estimatedLevel({ known: known.size, units: { A1: unitCount('A1'), A2: unitCount('A2') }, exams: input.exams });
  return {
    userId: input.userId,
    name: input.name,
    streak: s.count,
    knownWords: known.size,
    secureWords: counts.sicher,
    topicsDone: input.units.filter((u) => isUnitDone(input.unitProgress.get(u.id))).length,
    level: level.label,
    coverage: levelCoverage(input.words, known, input.coverageBase),
    weekSeconds: week.total,
    weekSpeakSeconds: week.speak,
    todayGoalMet: s.today,
    updatedAt: input.now,
  };
}

/** Gemeinsames Wochenziel: beide zusammen gegen das Ziel in Minuten. */
export function weeklyGoal(own: number, partner: number, goalMinutes: number): { seconds: number; fraction: number; met: boolean } {
  const seconds = own + partner;
  const fraction = goalMinutes > 0 ? Math.min(1, seconds / (goalMinutes * 60)) : 0;
  return { seconds, fraction, met: fraction >= 1 };
}
