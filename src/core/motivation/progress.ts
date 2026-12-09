/**
 * Fortschritt in echten Größen: Textabdeckung je Niveau, freigeschaltete Niveaus, geschätztes
 * Niveau. Dazu die Auswahl des Tagesvorschlags.
 */
import { LEVELS, type Level } from '../../content/schema';
import type { PackedText } from '../../content/types';
import { textCoverage } from '../reading';
import type { TextProgress, Word } from '../types';

/**
 * „Du verstehst 87 % eines typischen A2-Textes“: Anteil der bekannten Wörter an Lehrbuch-Texten
 * des Niveaus (FLELex). Strukturwörter (Artikel, Pronomen …) machen rund die Hälfte jedes Textes
 * aus; sie zählen erst voll mit, wenn die ersten 150 Wörter bekannt sind, sonst stünde ein
 * Anfänger ohne ein einziges Wort schon bei 50 %.
 */
export function levelCoverage(words: readonly Word[], known: ReadonlySet<string>, base: readonly number[]): { level: Level; percent: number }[] {
  const sums = [0, 0, 0, 0];
  let count = 0;
  for (const w of words) {
    if (!known.has(w.id) || !w.cov) continue;
    count++;
    for (let i = 0; i < 4; i++) sums[i] += w.cov[i];
  }
  const structure = Math.min(1, count / 150);
  // Ein höheres Niveau versteht niemand besser als das darunter: Ausreißer der Zähldaten kappen
  let cap = 100;
  return LEVELS.map((level, i) => {
    cap = Math.min(cap, Math.round((sums[i] + base[i] * structure) / 10000));
    return { level, percent: cap };
  });
}

export type LevelInput = {
  known: number;
  /** erledigte Einheiten je Niveau und wie viele es gibt */
  units: Record<'A1' | 'A2', { done: number; total: number }>;
  /** bestandene Probeprüfungen */
  exams: readonly Level[];
};

/** Welche Niveaus mit ihren Übungen freigeschaltet sind. A1 ist immer offen. */
export function unlockedLevels(input: LevelInput): Record<Level, boolean> {
  const a1Done = input.units.A1.total > 0 && input.units.A1.done >= input.units.A1.total;
  const a2Done = input.units.A2.total > 0 && input.units.A2.done >= input.units.A2.total;
  const A2 = input.known >= 600 || a1Done || input.exams.includes('A1');
  const B1 = input.known >= 1500 || a2Done || input.exams.includes('A2');
  const B2 = input.known >= 1900 || input.exams.includes('B1');
  // Wer ein höheres Niveau erreicht hat, hat die darunter auch offen
  return { A1: true, A2: A2 || B1 || B2, B1: B1 || B2, B2 };
}

/** Geschätztes Niveau aus Wortschatz, Einheiten und Prüfungen. */
export function estimatedLevel(input: LevelInput): { label: string; detail: string } {
  const passed = [...LEVELS].reverse().find((l) => input.exams.includes(l));
  if (passed) {
    const next = LEVELS[LEVELS.indexOf(passed) + 1];
    return { label: `${passed} geschafft`, detail: next ? `Auf dem Weg zu ${next}` : 'Das Ziel ist erreicht' };
  }
  const unlocked = unlockedLevels(input);
  if (unlocked.B1) return { label: 'A2', detail: 'Bereit für die Probeprüfung A2' };
  if (unlocked.A2) return { label: 'A1', detail: 'Bereit für die Probeprüfung A1' };
  if (input.known >= 150) return { label: 'A1 in Arbeit', detail: `${input.known} Wörter, ${input.units.A1.done} von ${input.units.A1.total} Themen` };
  return { label: 'Einstieg', detail: 'Die ersten Wörter' };
}

/**
 * Text für den Tagesvorschlag: zuerst ein Text, der gestern oder vorgestern gehört wurde und noch
 * nicht dreimal dran war (wiederholtes Hören an 2 bis 3 Tagen), sonst der nächste neue Text,
 * der die Abdeckungsregel erfüllt.
 */
export function pickText(
  texts: readonly PackedText[],
  known: ReadonlySet<string>,
  progress: ReadonlyMap<string, TextProgress>,
  day: number,
): { text: PackedText; repeat: boolean } | undefined {
  for (const text of texts) {
    const p = progress.get(text.id);
    if (!p || p.days.length === 0 || p.days.length >= 3) continue;
    const last = p.days[p.days.length - 1];
    if (last < day && day - last <= 3) return { text, repeat: true };
  }
  const open = texts.filter((t) => !progress.get(t.id)?.days.length && !t.long);
  const ideal = open.find((t) => textCoverage(t, known).status === 'ideal');
  const ok = ideal ?? open.find((t) => textCoverage(t, known).status === 'ok');
  return ok ? { text: ok, repeat: false } : undefined;
}
