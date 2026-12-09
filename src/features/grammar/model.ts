/**
 * Hilfen der Lektionen, die nur Daten umformen: Übungsrunde mit Drill, Auswertung einer Eingabe,
 * Satzkarte aus einem Bilanz-Fehler, Stand der sechs Schritte.
 */
import { CONJ, RULE_BY_ID, UNITS, UNIT_BY_ID, WORD_BY_ID, type PackedRule } from '@/src/content/pack';
import type { PackedExercise, PackedUnit } from '@/src/content/types';
import { buildPuzzle, checkAnswer, checkExercise, errorTokens, parseGaps, solutionGerman, solutionText, solved, wrongIndex, type Check } from '@/src/core/grammar/check';
import { PRONOUNS, drillItems, type DrillItem } from '@/src/core/grammar/conjugate';
import { ROUND_SIZE, STEPS, isUnitDone, nextStep, pickPractice, type Step } from '@/src/core/grammar/unlock';
import type { Tense } from '@/src/content/schema';
import type { ExerciseResult, SentenceCard, UnitProgress } from '@/src/core/types';

export type RoundItem =
  | { key: string; kind: 'exercise'; unitId: string; ex: PackedExercise; context: 'practice' | 'mix' | 'bilanz' }
  | { key: string; kind: 'drill'; unitId: string; drill: DrillItem; context: 'practice' };

/** So viele Drill-Aufgaben kommen in eine Übungsrunde, wenn die Einheit Verben zum Drillen hat. */
const DRILLS_PER_ROUND = 3;

/** Stabile Zahl aus einem Text (für das Mischen je Übung). */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Verben der Einheit, die sich drillen lassen: das Verb ist bekannt (oder steht nicht im Stapel). */
export function drillVerbs(unit: PackedUnit, known: ReadonlySet<string>) {
  return unit.drills.filter((d) => {
    const id = `${d.verb}__v`;
    return !!CONJ.verbs[d.verb] && (!WORD_BY_ID.has(id) || known.has(id));
  });
}

/**
 * Übungsrunde: Übungen aus pickPractice (nur bekannte Wörter, alte Themen eingemischt), dazu
 * bis zu drei Konjugations-Aufgaben, über die Runde verteilt.
 */
export function practiceRound(unit: PackedUnit, known: ReadonlySet<string>, results: readonly ExerciseResult[], progress: ReadonlyMap<string, UnitProgress>, seed: number): RoundItem[] {
  const doneUnits = UNITS.filter((u) => u.id !== unit.id && isUnitDone(progress.get(u.id)));
  const verbs = drillVerbs(unit, known);
  const drills = verbs.length > 0 ? drillItems(CONJ, verbs, DRILLS_PER_ROUND, seed) : [];
  const picked = pickPractice(unit, known, results, doneUnits, seed, ROUND_SIZE - drills.length);
  const out: RoundItem[] = picked.map((p) => ({ key: `${p.unitId}/${p.ex.id}`, kind: 'exercise', unitId: p.unitId, ex: p.ex, context: p.context }));
  drills.forEach((drill, i) => {
    const item: RoundItem = { key: `drill/${drill.verb}/${drill.tense}/${drill.pronoun}`, kind: 'drill', unitId: unit.id, drill, context: 'practice' };
    out.splice(Math.min(out.length, 1 + i * 3), 0, item);
  });
  return out;
}

/** Verben mit h aspiré: davor wird „je“ nicht verkürzt. */
const ASPIRE = new Set(['haïr', 'hurler', 'heurter', 'hausser', 'hanter', 'harceler', 'hâter']);
const VOWEL_START = /^[aeiouyàâäéèêëîïôöùûüœ]/i;

/**
 * Form mit Pronomen: „j'habite“ (h muet wird verkürzt), aber „je hais“; Imperativ „va !“,
 * subjonctif mit „que“. (withPronoun aus conjugate.ts verkürzt vor „ha…“ nie.)
 */
export function drillFull(d: { verb: string; tense: Tense; pronoun: number }, form: string): string {
  if (d.tense === 'imperatif') return `${form} !`;
  const label = PRONOUNS[d.pronoun]?.label ?? '';
  const elide = label === 'je' && (VOWEL_START.test(form) || (/^h/i.test(form) && !ASPIRE.has(d.verb)));
  const subject = elide ? `j'${form}` : `${label} ${form}`;
  if (d.tense !== 'subjonctif') return subject;
  return VOWEL_START.test(subject) ? `qu'${subject}` : `que ${subject}`;
}

export function bilanzRound(unit: PackedUnit): RoundItem[] {
  return unit.bilanz.map((ex) => ({ key: `${unit.id}/${ex.id}`, kind: 'exercise', unitId: unit.id, ex, context: 'bilanz' }));
}

/** Die Einheit, in der eine Konjugation zuerst gedrillt wird: Dort steht die passende Regel. */
export function drillHome(item: RoundItem): string {
  if (item.kind !== 'drill') return item.unitId;
  const { verb, tense } = item.drill;
  return UNITS.find((u) => u.drills.some((d) => d.verb === verb && d.tense === tense))?.id ?? item.unitId;
}

/** Regel-Karte zu einer Einheit (aus dem Nachschlagewerk, sonst die der Einheit). */
export function ruleOf(unitId: string): PackedRule | undefined {
  const unit = UNIT_BY_ID.get(unitId);
  if (!unit) return undefined;
  return RULE_BY_ID.get(unit.rule.id) ?? { ...unit.rule, unitId: unit.id };
}

// ---------- Eingabe und Auswertung ----------

/** Alles, was man bei einer Übung eingeben kann; je nach Typ wird ein Teil davon gebraucht. */
export type Input = {
  /** Lückentext und Dialog: je Lücke ein Text */
  gaps: string[];
  /** Wortbank und Form erkennen: gewählte Antwort */
  choice: number | null;
  /** Umformen, Übersetzen, Drill, Korrektur bei „Fehler finden“ */
  text: string;
  /** Satz bauen: Reihenfolge der gewählten Kacheln */
  tiles: number[];
  /** Fehler finden: angetipptes Wort */
  token: number | null;
};

/** Was zu einer Übung vorab feststeht: gemischte Wortbank, Kacheln, Wörter zum Antippen. */
export type Prepared = {
  gaps: string[][];
  bank: string[];
  tiles: string[];
  end: string;
  tokens: string[];
};

export function gapSource(ex: PackedExercise): string {
  if (ex.type === 'dialog') return ex.lines.map((l) => l.fr).join('\n');
  if (ex.type === 'cloze' || ex.type === 'bank') return ex.fr;
  return '';
}

function shuffle<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let state = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function prepare(item: RoundItem): Prepared {
  const empty: Prepared = { gaps: [], bank: [], tiles: [], end: '', tokens: [] };
  if (item.kind === 'drill') return empty;
  const { ex } = item;
  const seed = hash(item.key);
  const gaps = parseGaps(gapSource(ex))
    .filter((p): p is { gap: string[] } => 'gap' in p)
    .map((p) => p.gap);
  if (ex.type === 'bank') return { ...empty, gaps, bank: shuffle([gaps[0]?.[0] ?? '', ...ex.options], seed) };
  if (ex.type === 'build') return { ...empty, ...buildPuzzle(ex.answer, ex.extra, seed) };
  if (ex.type === 'error') return { ...empty, tokens: errorTokens(ex.fr) };
  return { ...empty, gaps };
}

export function emptyInput(prepared: Prepared): Input {
  return { gaps: prepared.gaps.map(() => ''), choice: null, text: '', tiles: [], token: null };
}

/** Genug eingegeben, um zu prüfen? */
export function canSubmit(item: RoundItem, input: Input): boolean {
  if (item.kind === 'drill') return input.text.trim() !== '';
  switch (item.ex.type) {
    case 'cloze':
    case 'dialog':
      return input.gaps.some((g) => g.trim() !== '');
    case 'bank':
    case 'recognize':
      return input.choice !== null;
    case 'transform':
    case 'translate':
      return input.text.trim() !== '';
    case 'build':
      return input.tiles.length > 0;
    case 'error':
      return input.token !== null && input.text.trim() !== '';
  }
}

export type Outcome = {
  correct: boolean;
  kind: 'correct' | 'accent' | 'wrong';
  /** richtige Lösung, ganzer Satz (zum Anzeigen und Anhören) */
  solution: string;
  /** deutsche Bedeutung der Lösung */
  german: string;
  /** die Eingabe als Text (für Ergebnis und Anzeige) */
  given: string;
  check: Check;
  /** je Lücke das Ergebnis */
  gapChecks: Check[];
  /** Fehler finden: das richtige Wort angetippt? */
  tokenOk?: boolean;
  /** Übersetzung, die die hinterlegten Lösungen nicht kennen: KI fragen oder selbst bewerten */
  uncertain?: boolean;
  /** selbst als richtig gewertet */
  self?: boolean;
  /** Begründung der KI */
  why?: string;
};

export function evaluate(item: RoundItem, input: Input, prepared: Prepared): Outcome {
  if (item.kind === 'drill') {
    const { drill } = item;
    // mit oder ohne Pronomen eingetippt: beides zählt
    const candidates = [...new Set([...drill.answers, ...drill.answers.map((a) => drillFull(drill, a))])];
    const check = checkAnswer(input.text, candidates);
    const form = (check.correct && drill.answers.find((a) => check.expected === a || check.expected === drillFull(drill, a))) || drill.answers[0];
    return { correct: check.correct, kind: check.kind, solution: drillFull(drill, form), german: '', given: input.text.trim(), check, gapChecks: [] };
  }
  const { ex } = item;
  const base = { solution: solutionText(ex), german: solutionGerman(ex), gapChecks: [] as Check[] };
  switch (ex.type) {
    case 'cloze':
    case 'dialog':
    case 'bank': {
      const given = ex.type === 'bank' ? [prepared.bank[input.choice ?? -1] ?? ''] : input.gaps;
      const check = checkExercise(ex, given);
      const gapChecks = prepared.gaps.map((answers, i) => checkAnswer(given[i] ?? '', answers));
      return { ...base, correct: check.correct, kind: check.kind, given: given.map((g) => g.trim()).join(' · '), check, gapChecks };
    }
    case 'transform':
    case 'translate': {
      const check = checkExercise(ex, input.text);
      // bei einer Eingabe die nächstgelegene gültige Lösung (dazu passt die Markierung), sonst die erste
      const solution = check.correct || input.text.trim() ? check.expected : ex.answers[0];
      return { ...base, solution, correct: check.correct, kind: check.kind, given: input.text.trim(), check, uncertain: ex.type === 'translate' && !check.correct && input.text.trim() !== '' };
    }
    case 'build': {
      const chosen = input.tiles.map((i) => prepared.tiles[i]);
      const check = checkExercise(ex, chosen);
      const given = `${chosen.join(' ')}${prepared.end}`;
      return { ...base, solution: check.correct ? check.expected : ex.answer, correct: check.correct, kind: check.kind, given, check };
    }
    case 'recognize': {
      const check = checkExercise(ex, input.choice ?? -1);
      return { ...base, correct: check.correct, kind: check.kind, given: input.choice !== null ? ex.options[input.choice] : '', check };
    }
    case 'error': {
      const tokenOk = input.token === wrongIndex(ex);
      const fix = checkExercise(ex, input.text);
      const correct = tokenOk && fix.correct;
      const tapped = input.token !== null ? prepared.tokens[input.token] : '';
      const check: Check = { ...fix, correct, kind: correct ? fix.kind : 'wrong' };
      return { ...base, solution: fix.expected, correct, kind: check.kind, given: tapped ? `${tapped} → ${input.text.trim()}` : '', check, tokenOk };
    }
  }
}

/** Ergebnis für den Lernstand (Fehlerquote je Thema, Auswahl der nächsten Runde). */
export function resultOf(item: RoundItem, outcome: Outcome): Omit<ExerciseResult, 'id' | 'at' | 'day'> {
  const exerciseId = item.kind === 'drill' ? `drill-${item.drill.verb}-${item.drill.tense}-${item.drill.pronoun}` : item.ex.id;
  const errorKind = outcome.self ? 'self' : outcome.why && outcome.correct ? 'ai' : item.kind === 'exercise' && item.ex.type === 'build' && !outcome.correct ? 'order' : outcome.kind;
  return { exerciseId, unitId: item.unitId, topicId: item.unitId, correct: outcome.correct, errorKind, given: outcome.given || undefined, context: item.context };
}

// ---------- Satzkarte aus einem Bilanz-Fehler ----------

/** Lücke als einzutippender Teil, nur wenn sie genau einmal im Satz steht (sonst Karteikarte). */
function clozeIn(fr: string, part: string | undefined): string | undefined {
  if (!part) return undefined;
  return fr.split(part).length === 2 ? part : undefined;
}

export function sentenceFromError(ex: PackedExercise, unitId: string, outcome: Outcome): Omit<SentenceCard, 'id' | 'createdAt'> {
  const card = { note: ex.explain, source: 'bilanz' as const, topicId: unitId };
  const firstWrong = Math.max(0, outcome.gapChecks.findIndex((c) => !c.correct));
  switch (ex.type) {
    case 'cloze':
    case 'bank': {
      const fr = solved(ex.fr);
      const gaps = parseGaps(ex.fr).filter((p): p is { gap: string[] } => 'gap' in p);
      return { ...card, fr, de: ex.de, cloze: clozeIn(fr, gaps[firstWrong]?.gap[0]) };
    }
    case 'dialog': {
      // die Zeile mit der ersten falschen Lücke
      let index = 0;
      for (const line of ex.lines) {
        const gaps = parseGaps(line.fr).filter((p): p is { gap: string[] } => 'gap' in p);
        if (firstWrong < index + gaps.length) {
          const fr = solved(line.fr);
          return { ...card, fr, de: line.de, cloze: clozeIn(fr, gaps[firstWrong - index]?.gap[0]) };
        }
        index += gaps.length;
      }
      return { ...card, fr: solutionText(ex), de: solutionGerman(ex) };
    }
    case 'error': {
      const fr = outcome.solution;
      return { ...card, fr, de: ex.de, cloze: clozeIn(fr, ex.fix) };
    }
    default:
      return { ...card, fr: solutionText(ex), de: solutionGerman(ex) };
  }
}

// ---------- Stand der Schritte ----------

export function stepDone(p: UnitProgress | undefined, step: Step): boolean {
  if (!p) return false;
  switch (step) {
    case 'dialog':
      return p.dialogDay !== undefined;
    case 'discover':
      return p.discoverDay !== undefined;
    case 'rule':
      return p.ruleDay !== undefined;
    case 'practice':
      return p.practiceRounds > 0;
    case 'apply':
      return p.applyDay !== undefined;
    case 'bilanz':
      return p.bilanz?.passed === true;
    case 'done':
      return isUnitDone(p);
  }
}

/** Ein Schritt lässt sich öffnen, wenn er erledigt ist oder als Nächstes dran ist. */
export function canOpen(p: UnitProgress | undefined, step: Step): boolean {
  if (isUnitDone(p) || stepDone(p, step)) return true;
  const next = nextStep(p);
  return STEPS.indexOf(step) <= STEPS.indexOf(next);
}

/** Pfad zu einem Schritt. */
export const stepPath = (unitId: string, step: Step, extra = '') => `/schritt?id=${unitId}&step=${step}${extra}`;

export const percent = (value: number) => `${Math.round(value * 100)} %`;

/** Wörter eines frei geschriebenen Texts (Satzzeichen zählen nicht). */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}
