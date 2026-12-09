import type { Exam } from '@/src/content/schema';
import type { ExamPart } from '@/src/core/exam';
import { dateOfDay } from '@/src/core/time';
import type { IconName } from '@/src/ui';

export const PART_LABEL: Record<ExamPart, string> = { listening: 'Hören', reading: 'Lesen', writing: 'Schreiben', speaking: 'Sprechen' };
export const PART_ICON: Record<ExamPart, IconName> = { listening: 'headphones', reading: 'book', writing: 'pen', speaking: 'mic' };

/** Punkte mit Komma: „12,5“ */
export const points = (n: number) => String(n).replace('.', ',');

export const dayLabel = (day: number) => dateOfDay(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

/** Sekunden als „1:05“ */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** „2 Min.“, „30 Sek.“ */
export function duration(seconds: number): string {
  return seconds >= 60 && seconds % 60 === 0 ? `${seconds / 60} Min.` : seconds >= 60 ? `${clock(seconds)} Min.` : `${seconds} Sek.`;
}

/** Was in den vier Teilen steckt, je eine kurze Zeile. */
export function partSummary(exam: Exam): Record<ExamPart, string> {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const min = [...new Set(exam.writing.map((w) => w.minWords))];
  const words = min.length === 1 ? `${exam.writing.length > 1 ? 'je ' : ''}mindestens ${min[0]}` : `mindestens ${min.join(' und ')}`;
  return {
    listening: `${n(exam.listening.length, 'Aufnahme', 'Aufnahmen')}, je höchstens zweimal`,
    reading: `${n(exam.reading.length, 'Text', 'Texte')} mit Fragen`,
    writing: `${n(exam.writing.length, 'Aufgabe', 'Aufgaben')}, ${words} Wörter`,
    speaking: `${n(exam.speaking.length, 'Aufgabe', 'Aufgaben')} mit Sprechzeit`,
  };
}

/** Kurz für die Übersicht: „4 Aufnahmen · 4 Lesetexte · 2 Schreibaufgaben · 3 Sprechaufgaben“ */
export function contentLine(exam: Exam): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [
    n(exam.listening.length, 'Aufnahme', 'Aufnahmen'),
    n(exam.reading.length, 'Lesetext', 'Lesetexte'),
    n(exam.writing.length, 'Schreibaufgabe', 'Schreibaufgaben'),
    n(exam.speaking.length, 'Sprechaufgabe', 'Sprechaufgaben'),
  ].join(' · ');
}

export const levelId = (exam: Pick<Exam, 'level'>) => exam.level.toLowerCase();
