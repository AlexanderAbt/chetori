/**
 * Prüfung der Grammatik-Übungen. Anders als bei Vokabeln gibt es hier keine Tippfehler-Toleranz:
 * Ein Buchstabe ist oft genau die Grammatik („allé“ / „allée“). Nur ein falscher oder fehlender
 * Akzent wird als „fast richtig“ gewertet.
 */
import { GAP_RE, type Exercise } from '../../content/schema';
import { closeness, diffExpected, editDistance, normalizeAnswer, stripAccents, type DiffPart } from '../text';

export type Check = {
  correct: boolean;
  /** correct, accent (zählt als richtig, mit Hinweis) oder wrong */
  kind: 'correct' | 'accent' | 'wrong';
  /** die Lösung zur Anzeige */
  expected: string;
  diff: DiffPart[];
};

export type GapPart = { text: string } | { gap: string[] };

/** „Je {suis|…} là.“ → Textstücke und Lücken mit ihren gültigen Lösungen. */
export function parseGaps(fr: string): GapPart[] {
  const parts: GapPart[] = [];
  let last = 0;
  for (const m of fr.matchAll(GAP_RE)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: fr.slice(last, at) });
    parts.push({ gap: m[1].split('|').map((s) => s.trim()) });
    last = at + m[0].length;
  }
  if (last < fr.length) parts.push({ text: fr.slice(last) });
  return parts;
}

/** Satz mit eingesetzten Lösungen. */
export function solved(fr: string): string {
  return fr.replace(GAP_RE, (_, inner: string) => inner.split('|')[0].trim());
}

/** Vergleicht eine Eingabe mit allen gültigen Lösungen. */
export function checkAnswer(input: string, answers: readonly string[]): Check {
  const given = normalizeAnswer(input);
  let best = { answer: answers[0], distance: Number.POSITIVE_INFINITY };
  for (const answer of answers) {
    const want = normalizeAnswer(answer);
    const level = closeness(given, want, false);
    if (level === 'exact') return { correct: true, kind: 'correct', expected: answer, diff: [{ text: answer, ok: true }] };
    if (level === 'accent') return { correct: true, kind: 'accent', expected: answer, diff: diffExpected(given, answer) };
    const distance = editDistance(stripAccents(given), stripAccents(want));
    if (distance < best.distance) best = { answer, distance };
  }
  return { correct: false, kind: 'wrong', expected: best.answer, diff: diffExpected(given, best.answer) };
}

const PUNCT_ONLY = /^[?!:;.,…»«"“”]+$/;

/** Wörter eines Satzes; ein frei stehendes Satzzeichen („ ?“, „ :“) hängt am Wort davor. */
function words(sentence: string): string[] {
  const out: string[] = [];
  for (const token of sentence.split(/\s+/).filter(Boolean)) {
    if (PUNCT_ONLY.test(token) && out.length > 0) out[out.length - 1] += ` ${token}`;
    else out.push(token);
  }
  return out;
}

/** Kacheln für „Satz bauen“: Wörter der Lösung plus Ablenker, stabil gemischt. */
export function buildTiles(answer: string, extra: readonly string[] = [], seed = 1): string[] {
  const own = words(answer);
  const tiles = [...own, ...extra];
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  // nie schon in der richtigen Reihenfolge anzeigen
  if (tiles.length > 2 && tiles.slice(0, own.length).join(' ') === own.join(' ')) tiles.push(tiles.shift() as string);
  return tiles;
}

/**
 * „Satz bauen“ für die Oberfläche: Das Satzzeichen am Ende ist keine Kachel, es steht fest hinter
 * der letzten Kachel. So passt auch eine andere gültige Wortfolge mit einem anderen letzten Wort.
 */
export function buildPuzzle(answer: string, extra: readonly string[] = [], seed = 1): { tiles: string[]; end: string } {
  const m = answer.trim().match(/^([\s\S]*?)(\s*[.?!…]+)$/);
  const body = m ? m[1] : answer.trim();
  return { tiles: buildTiles(body, extra, seed), end: m ? m[2] : '' };
}

/** Wortfolge ohne Satzzeichen und Groß/Klein: Bei „Satz bauen“ zählt nur die Reihenfolge der Kacheln. */
const order = (text: string) =>
  normalizeAnswer(text)
    .replace(/[?!:;.,…«»"“”()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function checkBuild(chosen: readonly string[], answer: string, alt: readonly string[] = []): Check {
  const given = chosen.join(' ');
  const hit = [answer, ...alt].find((a) => order(a) === order(given));
  if (hit) return { correct: true, kind: 'correct', expected: hit, diff: [{ text: hit, ok: true }] };
  // Kacheln haben feste Akzente: Eine Ablenker-Kachel wie „a“ statt „à“ ist falsch, nicht „fast richtig“
  return { correct: false, kind: 'wrong', expected: answer, diff: diffExpected(normalizeAnswer(given), answer) };
}

/** Wörter eines Satzes zum Antippen („Fehler finden“), Satzzeichen bleiben am Wort. */
export function errorTokens(fr: string): string[] {
  return fr.split(/\s+/).filter(Boolean);
}

const bare = (token: string) => normalizeAnswer(token.replace(/[,;:«»"()]/g, ''));

/** Index des falschen Worts in errorTokens(). */
export function wrongIndex(ex: Extract<Exercise, { type: 'error' }>): number {
  return errorTokens(ex.fr).findIndex((t) => bare(t) === bare(ex.wrong));
}

/** Übung richtig gelöst? `input` ist je nach Typ ein Text, eine Liste von Lücken oder ein Index. */
export function checkExercise(ex: Exercise, input: string | readonly string[] | number): Check {
  switch (ex.type) {
    case 'cloze':
    case 'bank':
    case 'dialog': {
      const source = ex.type === 'dialog' ? ex.lines.map((l) => l.fr).join('\n') : ex.fr;
      const gaps = parseGaps(source).filter((p): p is { gap: string[] } => 'gap' in p);
      const given = typeof input === 'string' ? [input] : typeof input === 'number' ? [] : input;
      const checks = gaps.map((g, i) => checkAnswer(given[i] ?? '', g.gap));
      const wrong = checks.find((c) => !c.correct);
      const kind = wrong ? 'wrong' : checks.some((c) => c.kind === 'accent') ? 'accent' : 'correct';
      const expected = solved(source);
      return { correct: !wrong, kind, expected, diff: wrong ? wrong.diff : [{ text: expected, ok: true }] };
    }
    case 'transform':
    case 'translate':
      return checkAnswer(String(input), ex.answers);
    case 'build':
      return checkBuild(typeof input === 'string' ? input.split(/\s+/) : typeof input === 'number' ? [] : input, ex.answer, ex.alt);
    case 'recognize': {
      const correct = input === ex.correct;
      const expected = ex.options[ex.correct];
      return { correct, kind: correct ? 'correct' : 'wrong', expected, diff: [{ text: expected, ok: correct }] };
    }
    case 'error': {
      // Eingabe: die Korrektur als Text; das Antippen prüft die Oberfläche mit wrongIndex()
      const check = checkAnswer(String(input), [ex.fix]);
      return { ...check, expected: ex.fr.replace(ex.wrong, ex.fix) };
    }
  }
}

/** Der richtig gelöste französische Satz einer Übung (für Satzkarten und die Auflösung). */
export function solutionText(ex: Exercise): string {
  switch (ex.type) {
    case 'cloze':
    case 'bank':
      return solved(ex.fr);
    case 'dialog':
      return ex.lines.map((l) => solved(l.fr)).join(' ');
    case 'transform':
    case 'translate':
      return ex.answers[0];
    case 'build':
      return ex.answer;
    case 'recognize':
      return ex.fr;
    case 'error':
      return ex.fr.replace(ex.wrong, ex.fix);
  }
}

/** Deutsche Übersetzung der Lösung. */
export function solutionGerman(ex: Exercise): string {
  return ex.type === 'dialog' ? ex.lines.map((l) => l.de).join(' ') : ex.de;
}
