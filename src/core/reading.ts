/**
 * Hören & Lesen: Abdeckungsregel und Diktat-Abgleich.
 *
 * Für jeden Text rechnet die App den Anteil bekannter Wörter aus, gezählt über die Grundform.
 * Angeboten wird ein Text ab 95 % Abdeckung, ideal sind 98 %.
 */
import { normalizeAnswer, stripAccents } from './text';

export const COVERAGE_MIN = 0.95;
export const COVERAGE_IDEAL = 0.98;

export type CoverageInput = { need: Record<string, number>; total: number; outside: number };

export type Coverage = {
  /** Anteil bekannter Wörter (0 bis 1) */
  share: number;
  status: 'ideal' | 'ok' | 'gesperrt';
  /** unbekannte Wörter des Stapels, die häufigsten im Text zuerst */
  missing: string[];
  /** so viele Wörter muss man noch lernen, bis der Text frei ist */
  toUnlock: string[];
};

export function textCoverage(text: CoverageInput, known: ReadonlySet<string>): Coverage {
  const unknown = Object.entries(text.need)
    .filter(([id]) => !known.has(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let unknownTokens = text.outside + unknown.reduce((n, [, count]) => n + count, 0);
  const share = text.total ? 1 - unknownTokens / text.total : 0;
  const toUnlock: string[] = [];
  for (const [id, count] of unknown) {
    if (text.total && 1 - unknownTokens / text.total >= COVERAGE_MIN) break;
    toUnlock.push(id);
    unknownTokens -= count;
  }
  const status = share >= COVERAGE_IDEAL ? 'ideal' : share >= COVERAGE_MIN ? 'ok' : 'gesperrt';
  return { share, status, missing: unknown.map(([id]) => id), toUnlock };
}

export type DictationWord = { text: string; ok: boolean };

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);
const key = (word: string, strict: boolean) => {
  const n = normalizeAnswer(word).replace(/[,;:!?.…«»"()]/g, '');
  return strict ? n : stripAccents(n);
};

/**
 * Diktat: Abgleich Wort für Wort. Liefert die Wörter des Solltexts, jedes als richtig oder falsch
 * markiert. Fehlende Akzente zählen als Fehler, Groß/Klein und Satzzeichen nicht.
 */
export function checkDictation(input: string, expected: string, strict = true): { words: DictationWord[]; correct: number; total: number } {
  const want = wordsOf(expected);
  const given = wordsOf(input).map((w) => key(w, strict));
  const target = want.map((w) => key(w, strict));
  const lcs: number[][] = Array.from({ length: given.length + 1 }, () => new Array<number>(target.length + 1).fill(0));
  for (let i = given.length - 1; i >= 0; i--) {
    for (let j = target.length - 1; j >= 0; j--) {
      lcs[i][j] = given[i] === target[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ok = new Array<boolean>(target.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < given.length && j < target.length) {
    if (given[i] === target[j]) {
      ok[j] = true;
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  // reine Satzzeichen zählen nicht mit
  const words = want.map((text, index) => ({ text, ok: ok[index] || target[index] === '' }));
  const counted = words.filter((_, index) => target[index] !== '');
  return { words, correct: counted.filter((w) => w.ok).length, total: counted.length };
}

/**
 * Gesprochenes gegen den Soll-Satz: Die Spracherkennung liefert mehrere Lesarten, die beste zählt.
 * Akzente, Bindestriche und Satzzeichen spielen keine Rolle. „verstanden“ heißt: mindestens 80 %
 * der Wörter erkannt.
 */
export function checkSpoken(heard: readonly string[], expected: string): { words: DictationWord[]; correct: number; total: number; ratio: number; understood: boolean; heard: string } {
  const clean = (text: string) => text.replace(/[-’']/g, (ch) => (ch === '-' ? ' ' : "'"));
  let best = { ...checkDictation('', clean(expected), false), heard: heard[0] ?? '' };
  for (const text of heard) {
    const r = checkDictation(clean(text), clean(expected), false);
    if (r.correct > best.correct) best = { ...r, heard: text };
  }
  const ratio = best.total ? best.correct / best.total : 0;
  return { ...best, ratio, understood: ratio >= 0.8 };
}
