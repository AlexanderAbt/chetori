/**
 * Textvergleich für getippte Antworten: Schreibweise vereinheitlichen, Akzentfehler und
 * einzelne Tippfehler erkennen, falsche Stellen markieren.
 */
import { normalizeFrench, stripAccents } from './lexicon/lexicon';

export { normalizeFrench, stripAccents };

/** Antwort vereinheitlichen: Apostrophe, Leerraum, Groß/Klein, Satzzeichen am Ende. */
export function normalizeAnswer(text: string): string {
  return normalizeFrench(text)
    .replace(/\s*([?!:;.,…])/g, '$1')
    .replace(/[?!.…]+$/g, '')
    .replace(/[«»"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Damerau-Levenshtein-Abstand (Vertauschen zweier Nachbarbuchstaben zählt als ein Fehler). */
export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  const rows = x.length + 1;
  const cols = y.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => {
    const row = new Array<number>(cols).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[x.length][y.length];
}

export type Closeness = 'exact' | 'accent' | 'typo' | 'wrong';

/** Wie nah liegt die Eingabe an der Lösung? Beide Seiten müssen schon vereinheitlicht sein. */
export function closeness(input: string, expected: string, allowTypo = true): Closeness {
  if (input === expected) return 'exact';
  const a = stripAccents(input);
  const b = stripAccents(expected);
  if (a === b) return 'accent';
  // ein Tippfehler zählt nur bei Wörtern ab vier Buchstaben, sonst entsteht leicht ein anderes Wort
  if (allowTypo && [...b].length >= 4 && editDistance(a, b) <= 1) return 'typo';
  return 'wrong';
}

export type DiffPart = { text: string; ok: boolean };

/** Zerlegt die Lösung in Stücke und markiert, was in der Eingabe fehlt oder falsch ist. */
export function diffExpected(input: string, expected: string): DiffPart[] {
  const a = [...input.toLowerCase()];
  const shown = [...expected];
  const b = [...expected.toLowerCase()];
  // längste gemeinsame Teilfolge
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ok = new Array<boolean>(b.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ok[j] = true;
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  const parts: DiffPart[] = [];
  for (let k = 0; k < shown.length; k++) {
    const last = parts[parts.length - 1];
    if (last && last.ok === ok[k]) last.text += shown[k];
    else parts.push({ text: shown[k], ok: ok[k] });
  }
  return parts;
}
