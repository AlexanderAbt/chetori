/**
 * Freischaltregeln und Übungsauswahl.
 *
 * - Eine Übung verwendet nur bekannte Wörter.
 * - Jedes Thema hat Voraussetzungen: Themen davor und eine Liste nötiger Wörter.
 * - Fehlen Wörter: „Für dieses Thema fehlen dir noch 12 Wörter (ca. 5 Minuten)“.
 * - Wird der Wortvorrat zu klein, wiederholen sich die Sätze: erst neue Wörter lernen.
 * - Alte Themen werden in neue Übungen gemischt.
 * - Jedes Thema hat eine Fehlerquote. Steigt sie, wird das Thema erneut eingeplant.
 * - Wer ein Thema schon kann, macht direkt den Bilanz-Test und überspringt es bei Erfolg.
 */
import type { PackedExercise, PackedUnit } from '../../content/types';
import type { ExerciseResult, UnitProgress } from '../types';

/** Lernzeit je fehlendem Wort (12 Wörter ≈ 5 Minuten, wie im Konzept). */
export const SECONDS_PER_WORD = 25;
/** So viele Übungen müssen mindestens frei sein, sonst wiederholen sich die Sätze. */
export const MIN_POOL = 8;
/** Bilanz-Test bestanden ab 80 %. */
export const PASS_SCORE = 0.8;
/** Übungen je Runde. */
export const ROUND_SIZE = 10;

export type Step = 'dialog' | 'discover' | 'rule' | 'practice' | 'apply' | 'bilanz' | 'done';
export const STEP_LABEL: Record<Step, string> = {
  dialog: 'Einstiegsdialog',
  discover: 'Entdecken',
  rule: 'Regel-Karte',
  practice: 'Üben',
  apply: 'Anwenden',
  bilanz: 'Bilanz',
  done: 'Fertig',
};
export const STEPS: Step[] = ['dialog', 'discover', 'rule', 'practice', 'apply', 'bilanz'];

export function isUnitDone(p: UnitProgress | undefined): boolean {
  return !!p && (p.skipped === true || p.bilanz?.passed === true);
}

/** Der nächste offene Schritt einer Einheit. */
export function nextStep(p: UnitProgress | undefined): Step {
  if (isUnitDone(p)) return 'done';
  if (!p || p.dialogDay === undefined) return 'dialog';
  if (p.discoverDay === undefined) return 'discover';
  if (p.ruleDay === undefined) return 'rule';
  if (p.practiceRounds < 1) return 'practice';
  if (p.applyDay === undefined) return 'apply';
  return 'bilanz';
}

export type UnitStatus = 'gesperrt' | 'offen' | 'läuft' | 'fertig';

export type UnitGate = {
  status: UnitStatus;
  /** Einheiten, die vorher erledigt sein müssen */
  missingUnits: string[];
  /** Wörter, die für die Übungen noch fehlen, häufigste zuerst */
  missingWords: string[];
  /** geschätzte Lernzeit für die fehlenden Wörter in Minuten */
  minutes: number;
  /** Übungen, deren Wörter alle bekannt sind */
  available: PackedExercise[];
  /** der Wortvorrat ist zu klein: Sätze würden sich wiederholen */
  poolTooSmall: boolean;
};

export function minutesFor(words: number): number {
  return words === 0 ? 0 : Math.max(1, Math.round((words * SECONDS_PER_WORD) / 60));
}

export function availableExercises(exercises: readonly PackedExercise[], known: ReadonlySet<string>): PackedExercise[] {
  return exercises.filter((ex) => ex.req.every((id) => known.has(id)));
}

export function unitGate(unit: PackedUnit, progress: ReadonlyMap<string, UnitProgress>, known: ReadonlySet<string>): UnitGate {
  const own = progress.get(unit.id);
  const missingUnits = unit.requires.filter((id) => !isUnitDone(progress.get(id)));
  const missingWords = unit.req.filter((id) => !known.has(id));
  const available = availableExercises(unit.exercises, known);
  let status: UnitStatus = 'offen';
  if (isUnitDone(own)) status = 'fertig';
  else if (missingUnits.length > 0) status = 'gesperrt';
  else if (own && own.dialogDay !== undefined) status = 'läuft';
  return { status, missingUnits, missingWords, minutes: minutesFor(missingWords.length), available, poolTooSmall: available.length < MIN_POOL };
}

/** Die Einheit, an der gerade gearbeitet wird: die erste offene in der Reihenfolge des Fahrplans. */
export function currentUnit(units: readonly PackedUnit[], progress: ReadonlyMap<string, UnitProgress>): PackedUnit | undefined {
  return units.find((u) => !isUnitDone(progress.get(u.id)) && u.requires.every((id) => isUnitDone(progress.get(id))));
}

/**
 * Wörter, die am meisten bringen: Zu jeder gesperrten Übung fehlen Wörter; zuerst kommen die,
 * die die meisten Übungen freischalten.
 */
export function wordsToLearn(unit: PackedUnit, known: ReadonlySet<string>): string[] {
  const score = new Map<string, number>();
  for (const ex of [...unit.exercises, ...unit.bilanz]) {
    const missing = ex.req.filter((id) => !known.has(id));
    for (const id of missing) score.set(id, (score.get(id) ?? 0) + 1 / missing.length);
  }
  for (const id of unit.req) if (!known.has(id) && !score.has(id)) score.set(id, 0);
  return [...score.entries()].sort((a, b) => b[1] - a[1] || unit.req.indexOf(a[0]) - unit.req.indexOf(b[0])).map(([id]) => id);
}

/** Fehlerquote eines Themas über die letzten Ergebnisse. */
export function errorRate(unitId: string, results: readonly ExerciseResult[], last = 20): { n: number; rate: number } {
  const own = results.filter((r) => r.topicId === unitId).slice(-last);
  if (own.length === 0) return { n: 0, rate: 0 };
  return { n: own.length, rate: own.filter((r) => !r.correct).length / own.length };
}

/** Ab dieser Fehlerquote (bei mindestens sechs Ergebnissen) wird ein erledigtes Thema neu eingeplant. */
export const REVISIT_RATE = 0.3;

export function unitsToRevisit(units: readonly PackedUnit[], progress: ReadonlyMap<string, UnitProgress>, results: readonly ExerciseResult[]): string[] {
  return units
    .filter((u) => isUnitDone(progress.get(u.id)))
    .map((u) => ({ id: u.id, ...errorRate(u.id, results, 10) }))
    .filter((x) => x.n >= 6 && x.rate > REVISIT_RATE)
    .sort((a, b) => b.rate - a.rate)
    .map((x) => x.id);
}

export type PracticeItem = { unitId: string; ex: PackedExercise; context: 'practice' | 'mix' };

function seeded(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Stellt eine Übungsrunde zusammen: zuerst Neues, dann zuletzt Falsches, dann am längsten nicht
 * Gesehenes. Wortbank-Übungen kommen nur beim ersten Kontakt. Dazu bis zu zwei Übungen aus
 * erledigten Themen, bevorzugt aus denen mit der höchsten Fehlerquote.
 */
export function pickPractice(
  unit: PackedUnit,
  known: ReadonlySet<string>,
  results: readonly ExerciseResult[],
  doneUnits: readonly PackedUnit[],
  seed = 1,
  size = ROUND_SIZE,
): PracticeItem[] {
  const random = seeded(seed);
  const last = new Map<string, ExerciseResult>();
  for (const r of results) last.set(`${r.unitId}/${r.exerciseId}`, r);
  const state = (unitId: string, ex: PackedExercise) => last.get(`${unitId}/${ex.id}`);

  const available = availableExercises(unit.exercises, known).filter((ex) => ex.type !== 'bank' || !state(unit.id, ex));
  const fresh = available.filter((ex) => !state(unit.id, ex));
  const wrong = available.filter((ex) => state(unit.id, ex)?.correct === false).sort((a, b) => state(unit.id, a)!.at - state(unit.id, b)!.at);
  const right = available.filter((ex) => state(unit.id, ex)?.correct === true).sort((a, b) => state(unit.id, a)!.at - state(unit.id, b)!.at);

  const mixCount = doneUnits.length > 0 ? Math.min(2, Math.max(0, size - 2)) : 0;
  const own = [...fresh, ...wrong, ...right].slice(0, size - mixCount).map((ex): PracticeItem => ({ unitId: unit.id, ex, context: 'practice' }));

  // alte Themen einmischen: reihum aus den erledigten Themen, die mit der höchsten Fehlerquote zuerst
  const mix: PracticeItem[] = [];
  const ranked = [...doneUnits]
    .map((old) => ({ old, rate: errorRate(old.id, results).rate, tie: random() }))
    .sort((a, b) => b.rate - a.rate || a.tie - b.tie)
    .map(({ old }) => {
      const pool = availableExercises(old.exercises, known).filter((ex) => ex.type !== 'bank');
      const failed = pool.filter((ex) => state(old.id, ex)?.correct === false);
      return { old, failed, rest: pool.filter((ex) => !failed.includes(ex)) };
    });
  for (let round = 0; mix.length < mixCount && round < mixCount; round++) {
    for (const { old, failed, rest } of ranked) {
      if (mix.length >= mixCount) break;
      // zuletzt falsch Gelöstes zuerst, sonst eine zufällige Übung des Themas
      const from = failed.length > 0 ? failed : rest;
      if (from.length === 0) continue;
      const [ex] = from.splice(Math.floor(random() * from.length), 1);
      mix.push({ unitId: old.id, ex, context: 'mix' });
    }
  }
  // die eingemischten Übungen verteilen sich über die zweite Hälfte der Runde
  const out = [...own];
  mix.forEach((item, i) => out.splice(Math.min(out.length, Math.ceil(own.length / 2) + i * 2 + 1), 0, item));
  return out;
}

export function bilanzResult(correct: number, total: number): { score: number; passed: boolean } {
  const score = total ? correct / total : 0;
  return { score, passed: score >= PASS_SCORE };
}
