/**
 * Der Persisch-Kurs (Inhalte aus `content/persisch/`) mit den Nachschlage-Hilfen der Oberfläche.
 */
import { lessons, sounds, units, type Lesson, type Unit } from '../../content/persisch/course';
import { cardIndex, lessonItems, type Item } from './steps';

export { lessons as LESSONS, sounds as SOUNDS, units as UNITS };
export type { Lesson, Unit };

/** Alle Karten (Wörter und Sätze) nach Schlüssel. */
export const CARDS: Map<string, Item> = cardIndex(lessons);

export const lessonById = (id: string | undefined): Lesson | undefined => lessons.find((l) => l.id === id);
export const unitOf = (l: Lesson): Unit | undefined => units.find((u) => u.id === l.unit);
/** Nummer der Lektion im ganzen Kurs (ab 1). */
export const lessonNo = (l: Lesson): number => lessons.indexOf(l) + 1;

const LEVEL_TITLE: Record<string, string> = { A1: 'Niveau A1 · Grundlagen', A2: 'Niveau A2 · Alltag sicher meistern' };
export const levelTitle = (level: string): string => LEVEL_TITLE[level] ?? `Niveau ${level}`;

/** Ein Wort aus dem Kurs nach seiner Umschrift (für die Beispiele der Aussprache-Seite). */
export function findWord(t: string): Item | null {
  for (const l of lessons) {
    const it = lessonItems(l).words.find((w) => w.t === t);
    if (it) return it;
  }
  return null;
}
