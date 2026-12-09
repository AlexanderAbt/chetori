/**
 * Lernstand des Persisch-Kurses als reine Daten: Aufbau, Zusammenführen zweier Stände und
 * Auswertungen. Ohne Oberfläche und ohne Speicher (testbar).
 */
import type { SrsCard } from './srs';
import { dayKey } from './util';

export type LessonDone = { done: boolean; at: number; u: number; best: number; runs: number };
export type Flag = { on: boolean; file: string; t: string; u: number };

export type Progress = {
  v: 1;
  lessons: Record<string, LessonDone>;
  cards: Record<string, SrsCard>;
  /** Lernminuten je Tag („2026-12-09“) */
  days: Record<string, number>;
  /** Aufnahmen, die beim nächsten Audio-Lauf neu entstehen sollen; Schlüssel „Stimme|Schrift“ */
  flagged: Record<string, Flag>;
  /** letzte Änderung */
  u: number;
  /** Zurückgesetzt: Was älter ist, gilt auf allen Geräten als gelöscht */
  resetAt?: number;
};

export const blank = (): Progress => ({ v: 1, lessons: {}, cards: {}, days: {}, flagged: {}, u: 0 });

// ---------- Zusammenführen zweier Stände (Mac ↔ iPhone) ----------

type Stamped = { u?: number; at?: number };
const stamp = (x: Stamped | undefined) => (x ? (x.u ?? x.at ?? 0) : 0);
const newer = <T extends Stamped>(a: T | undefined, b: T | undefined): T | undefined => (!a ? b : !b ? a : stamp(b) > stamp(a) ? b : a);

/** Führt zwei Stände zusammen: je Eintrag gewinnt der neuere, Lernminuten je Tag = Maximum. */
export function merge(x: Partial<Progress>, y: Partial<Progress>): Progress {
  const a = { ...blank(), ...x };
  const b = { ...blank(), ...y };
  // ein Zurücksetzen auf einem Gerät verwirft alles, was älter ist
  const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
  const out = blank();
  if (resetAt) out.resetAt = resetAt;
  const fresh = (v: Stamped | undefined) => !!v && stamp(v) >= resetAt;
  for (const f of ['lessons', 'cards', 'flagged'] as const) {
    const target = out[f] as Record<string, Stamped>;
    const left = a[f] as Record<string, Stamped>;
    const right = b[f] as Record<string, Stamped>;
    for (const k of new Set([...Object.keys(left), ...Object.keys(right)])) {
      const v = newer(left[k], right[k]);
      if (fresh(v)) target[k] = v!;
    }
  }
  const resetDay = resetAt ? dayKey(new Date(resetAt)) : '';
  for (const k of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    if (k < resetDay) continue;
    out.days[k] = Math.max(a.days[k] || 0, b.days[k] || 0);
  }
  out.u = Math.max(a.u || 0, b.u || 0);
  return out;
}

// ---------- Auswertungen ----------

export const isDone = (p: Progress, lessonId: string): boolean => !!p.lessons[lessonId]?.done;

export function dueCards(p: Progress, now = Date.now()): [string, SrsCard][] {
  return Object.entries(p.cards)
    .filter(([, c]) => c.due <= now)
    .sort((x, y) => x[1].due - y[1].due);
}

/** Tage in Folge mit Lernzeit (heute zählt, sobald gelernt wurde). */
export function streak(p: Progress): number {
  const d = new Date();
  if (!p.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (p.days[dayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

