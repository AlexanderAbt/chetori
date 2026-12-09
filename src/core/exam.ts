/**
 * Probeprüfung im Aufbau des DELF: Hören, Lesen, Schreiben, Sprechen, je 25 Punkte.
 * Bestanden mit mindestens 50 von 100 Punkten und mindestens 5 Punkten in jedem Teil.
 * Gezählt wird wie im DELF in halben Punkten.
 */
import type { Exam, Level } from '../content/schema';
import { unlockedLevels, type LevelInput } from './motivation/progress';

export type ExamPart = 'listening' | 'reading' | 'writing' | 'speaking';
export const EXAM_PARTS: readonly ExamPart[] = ['listening', 'reading', 'writing', 'speaking'];

export const PART_MAX = 25;
export const PASS_TOTAL = 50;
export const PART_MIN = 5;

/** auf halbe Punkte runden */
export const half = (n: number) => Math.round(n * 2) / 2;

/** Hören und Lesen: Anteil richtiger Antworten auf 25 Punkte. */
export function choicePoints(correct: number, total: number): number {
  if (total <= 0) return 0;
  return half((Math.max(0, Math.min(correct, total)) / total) * PART_MAX);
}

/** Richtige Antworten über alle Aufnahmen oder Texte eines Teils (null = keine Antwort). */
export function countCorrect(sections: readonly { questions: readonly { correct: number }[] }[], answers: readonly (readonly (number | null)[])[]): { correct: number; total: number } {
  let correct = 0;
  let total = 0;
  sections.forEach((s, i) =>
    s.questions.forEach((q, j) => {
      total++;
      if (answers[i]?.[j] === q.correct) correct++;
    }),
  );
  return { correct, total };
}

/** Selbsteinschätzung je Kriterium. */
export type CriterionRating = 'yes' | 'partly' | 'no';
const RATING_VALUE: Record<CriterionRating, number> = { yes: 1, partly: 0.5, no: 0 };

/** Punkte einer Aufgabe aus der Selbsteinschätzung: erfüllt zählt voll, teilweise halb. Ohne Einschätzung zählt ein Kriterium nicht. */
export function criteriaPoints(ratings: readonly (CriterionRating | null | undefined)[]): number {
  if (ratings.length === 0) return 0;
  const sum = ratings.reduce((s, r) => s + (r ? RATING_VALUE[r] : 0), 0);
  return half((sum / ratings.length) * PART_MAX);
}

/** Ein Teil mit mehreren Aufgaben (je 0 bis 25): Mittel der Aufgaben. */
export function partPoints(tasks: readonly number[]): number {
  if (tasks.length === 0) return 0;
  return half(tasks.reduce((s, p) => s + Math.max(0, Math.min(PART_MAX, p)), 0) / tasks.length);
}

export type PartScores = Record<ExamPart, number>;

/** DELF-Regel: mindestens 50 von 100 und in jedem Teil mindestens 5 von 25. */
export function examOutcome(parts: PartScores): { total: number; passed: boolean; weak: ExamPart[] } {
  const total = half(EXAM_PARTS.reduce((s, p) => s + parts[p], 0));
  const weak = EXAM_PARTS.filter((p) => parts[p] < PART_MIN);
  return { total, passed: total >= PASS_TOTAL && weak.length === 0, weak };
}

/** Wörter eines geschriebenen Texts (wie im DELF: „l'ami“ und „c'est“ zählen als ein Wort). */
export function wordCount(text: string): number {
  return text.split(/[\s ]+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/**
 * Vorbereitungszeit einer Sprechaufgabe in Sekunden: steht sie in der Aufgabe, gilt sie; das
 * Gespräch zum Einstieg und Aufgaben „ohne Vorbereitung“ haben keine, sonst zwei Minuten.
 */
export function prepSeconds(task: string): number {
  const minutes = /(\d+)\s*Minuten?\s+Vorbereitung/i.exec(task);
  if (minutes) return Number(minutes[1]) * 60;
  if (/ohne Vorbereitung/i.test(task) || /^Gespräch/.test(task.trim())) return 0;
  return 120;
}

/**
 * Ungefähre Dauer in Minuten (auf 5 gerundet): jede Aufnahme zweimal hören, Texte in
 * Lerntempo lesen, Schreiben nach Mindestlänge, Sprechen mit Vorbereitung.
 */
export function estimateMinutes(exam: Exam): number {
  let seconds = 0;
  for (const rec of exam.listening) {
    const chars = rec.lines.reduce((s, l) => s + l.fr.length, 0);
    seconds += 30 + (chars / 13) * 2 + rec.questions.length * 20;
  }
  for (const r of exam.reading) seconds += r.text.length / 4 + r.questions.length * 45;
  for (const w of exam.writing) seconds += (5 + w.minWords * 0.2) * 60;
  for (const s of exam.speaking) seconds += s.seconds + prepSeconds(s.task);
  return Math.max(5, Math.round(seconds / 300) * 5);
}

/** Bekannte Wörter, ab denen das nächste Niveau freigeschaltet ist (wie in unlockedLevels). */
const WORDS_BEFORE: Partial<Record<Level, number>> = { A1: 600, A2: 1500, B1: 1900 };

export type Readiness = { ready: boolean; hint: string | null };

/**
 * Ist eine Probeprüfung jetzt sinnvoll? Bereit ist sie, wenn das Niveau mit Wörtern oder
 * Themen erarbeitet ist, also das nächste Niveau offen wäre. Starten lässt sie sich immer.
 */
export function examReadiness(level: Level, input: LevelInput): Readiness {
  const open = unlockedLevels(input);
  const words = (n: number) => `etwa ${n} bekannte Wörter (jetzt ${input.known})`;
  const topics = (l: 'A1' | 'A2') => `die ${l}-Themen (${input.units[l].done} von ${input.units[l].total} erledigt)`;
  switch (level) {
    case 'A1':
      return open.A2 ? { ready: true, hint: null } : { ready: false, hint: `Sinnvoll vorher: ${topics('A1')} oder ${words(WORDS_BEFORE.A1!)}.` };
    case 'A2':
      if (open.B1) return { ready: true, hint: null };
      return { ready: false, hint: open.A2 ? `Sinnvoll vorher: ${topics('A2')} oder ${words(WORDS_BEFORE.A2!)}.` : 'Sinnvoll vorher: erst A1, dann die A2-Themen.' };
    case 'B1':
      if (open.B2) return { ready: true, hint: null };
      return { ready: false, hint: open.B1 ? `Sinnvoll vorher: ${words(WORDS_BEFORE.B1!)}.` : 'Sinnvoll vorher: erst A2 abschließen.' };
    case 'B2':
      return input.exams.includes('B1') ? { ready: true, hint: null } : { ready: false, hint: 'Sinnvoll vorher: die Probeprüfung B1.' };
  }
}
