/**
 * Beispielsätze der Vokabelkarten: Prüfregeln und was die Karte zum Satz braucht
 * (antippbare Stücke, Stelle des Worts, Erklärung der Form).
 *
 * Regeln je Platz in der Lernreihenfolge (Platz = `rank` im Paket, Reihenfolge aus content/lexicon/order.json):
 *   Platz 0–20     Einstieg: außer dem Wort selbst nur Wörter der ersten 60 Plätze und freie Wörter, 2 bis 5 Wörter
 *   Platz 21–299   streng: außer dem Wort selbst nur frühere Wörter und freie Wörter, 3 bis 7 Wörter
 *   ab Platz 300   Bericht: dieselben Wortschatz-Regeln, 3 bis 14 Wörter; Verstöße werden nur gezählt
 * Frei sind Strukturwörter (src/core/lexicon/structure.ts), Eigennamen und Zahlen.
 * In den ersten beiden Stufen zusätzlich: einfacher Hauptsatz im Präsens, keine Verneinung, kein
 * „est-ce que“, keine Objektpronomen, keine Nebensätze mit qui/que/dont – außer das Wort selbst
 * verlangt es (jamais, ni, reflexive Verben).
 */
import { join } from 'node:path';
import type { Token } from '../../src/core/lexicon/lexicon';
import type { Piece } from '../../src/content/types';
import { CONTENT, pieces, readJson, type DeckWord, type Pack } from './pack';

/** Plätze 0 bis START_UNTIL - 1: Einstieg mit eigenem Wortschatz */
export const EXAMPLE_START_UNTIL = 21;
/** Wortschatz des Einstiegs: die ersten so vielen Plätze */
export const EXAMPLE_START_POOL = 60;
/** Plätze 0 bis STRICT_UNTIL - 1 werden streng geprüft, alle weiteren nur gezählt */
export const EXAMPLE_STRICT_UNTIL = 300;

export type ExampleLevel = 'start' | 'strict' | 'report';
export type ExampleRule = { level: ExampleLevel; /** erlaubt sind Wörter mit Platz < pool */ pool: number; min: number; max: number };

export function exampleRule(rank: number): ExampleRule {
  if (rank < EXAMPLE_START_UNTIL) return { level: 'start', pool: EXAMPLE_START_POOL, min: 2, max: 5 };
  if (rank < EXAMPLE_STRICT_UNTIL) return { level: 'strict', pool: rank, min: 3, max: 7 };
  return { level: 'report', pool: rank, min: 3, max: 14 };
}

/* ------------------------------------------------------------------ Konjugationstabellen */

export type ConjTable = {
  P?: (string | null)[];
  I?: (string | null)[];
  F?: (string | null)[];
  C?: (string | null)[];
  S?: (string | null)[];
  J?: (string | null)[];
  Y?: (string | null)[];
  G?: string | null;
  K?: (string | null)[];
  aux: string;
  refl?: boolean;
};
export type ConjVerbs = Record<string, ConjTable>;

let conjCache: ConjVerbs | undefined;
/** Konjugationstabellen der Quelle (content/lexicon/conjugations.json). */
export function loadConj(): ConjVerbs {
  return (conjCache ??= readJson<{ verbs: ConjVerbs }>(join(CONTENT, 'lexicon', 'conjugations.json')).verbs);
}

const FINITE = ['P', 'I', 'F', 'C', 'J', 'S'] as const;
type Finite = (typeof FINITE)[number];
type Slot = { t: Finite | 'Y'; p: number } | { t: 'K'; i: number } | { t: 'G' };

/** Vergleichsschlüssel: klein, gerades Apostroph, Ligaturen ausgeschrieben. */
export const key = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’ʼ`]/g, "'")
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae');

function verbSlots(table: ConjTable | undefined, surface: string): Slot[] {
  if (!table) return [];
  const exact = slotsOf(table, key(surface));
  if (exact.length) return exact;
  // -ayer: LEFFF führt nur „paye“, „essaye“; „paie“, „essaie“ sind ebenso richtig
  const variant = key(surface).replace(/ai(e|es|ent|erai|eras|era|erons|erez|eront|erais|erait|erions|eriez|eraient)$/, 'ay$1');
  return variant !== key(surface) ? slotsOf(table, variant) : [];
}

function slotsOf(table: ConjTable, s: string): Slot[] {
  const out: Slot[] = [];
  for (const t of [...FINITE, 'Y'] as const) (table[t] ?? []).forEach((f, p) => f && key(f) === s && out.push({ t, p }));
  (table.K ?? []).forEach((f, i) => f && key(f) === s && out.push({ t: 'K', i }));
  if (table.G && key(table.G) === s) out.push({ t: 'G' });
  return out;
}

/* ------------------------------------------------------------------ Satz-Hilfen */

const SUBJECT: Record<string, number> = { je: 0, "j'": 0, tu: 1, il: 2, elle: 2, on: 2, nous: 3, vous: 4, ils: 5, elles: 5 };
/** Wörter, die zwischen Subjekt und Verb stehen können */
const CLITIC = new Set(['ne', "n'", 'me', "m'", 'te', "t'", 'se', "s'", 'le', 'la', 'les', "l'", 'lui', 'leur', 'y', 'en']);
const THIRD = new Set(['ça', 'cela', 'ceci', 'ce', "c'"]);

/** Alle Token des Satzes (auch Leerraum und Satzzeichen) mit ihrer Stelle `i`. */
type Tok = Token & { i: number };

function sentenceTokens(pack: Pack, fr: string): Tok[] {
  return pack.lexicon.tokenize(fr).map((t, i) => ({ ...t, i }));
}

/** Ist das Token ein Vorkommen des Kartenworts? Eigennamen zählen, wenn ihre Kleinschreibung das Wort ist. */
export function isHeadword(pack: Pack, w: DeckWord, t: Token): boolean {
  if (t.kind === 'word') return t.lemmaIds.includes(w.id);
  if (t.kind === 'proper') return pack.lexicon.lemmaIdsOf(t.text.toLowerCase()).includes(w.id);
  return false;
}

/**
 * Person aus dem Subjektpronomen (`pronoun`) oder aus einem Nomen/Eigennamen davor (dann 3. Person,
 * wenn die Form das zulässt); undefined, wenn offen.
 */
function subjectPerson(all: Tok[], at: number, persons: number[]): { p: number; pronoun: boolean } | undefined {
  // Inversion: „vas-tu“, „va-t-il“
  if (all[at + 1]?.text === '-' && all[at + 2]?.kind === 'word') {
    const p = SUBJECT[key(all[at + 2].text)];
    if (p !== undefined) return { p, pronoun: true };
  }
  const words = all.slice(0, at).filter((t) => t.kind !== 'other' && t.kind !== 'number');
  for (let j = words.length - 1; j >= 0; j--) {
    const k = key(words[j].text);
    if (k === 'nous' || k === 'vous') {
      // Objekt, wenn davor schon ein Subjekt steht („je vous parle“)
      const before = words.slice(0, j).reverse().find((t) => !['ne', "n'"].includes(key(t.text)));
      if (before && SUBJECT[key(before.text)] !== undefined) continue;
      return { p: SUBJECT[k], pronoun: true };
    }
    if (SUBJECT[k] !== undefined) return { p: SUBJECT[k], pronoun: true };
    if (CLITIC.has(k)) continue;
    // Demonstrativ, Eigenname oder Nomen als Subjekt: 3. Person, wenn die Form das zulässt
    const noun =
      THIRD.has(k) || words[j].kind === 'proper' || words[j].lemmaIds.some((id) => id.endsWith('__n') || (id.endsWith('__pro') && !words[j].structure));
    if (!noun) return undefined;
    const third = persons.filter((p) => p === 2 || p === 5);
    return third.length === 1 ? { p: third[0], pronoun: false } : undefined;
  }
  return undefined;
}

const PERSON_DE = ['ich-Form', 'du-Form', 'er/sie-Form', 'wir-Form', 'ihr-Form', 'sie-Form (Mehrzahl)'];
const TENSE_DE: Record<Finite | 'Y', string> = {
  P: '',
  I: ' im Imparfait',
  F: ' im Futur',
  C: ' im Conditionnel',
  J: ' im Passé simple',
  S: ' im Subjonctif',
  Y: ' im Imperativ',
};
const K_DE = ['', ', Mehrzahl', ', weiblich', ', weiblich Mehrzahl'];

const ARTICLE = /^(le |la |les |l')/i;
const REFLEXIVE = /^(se |s')/i;
/** Kartenform ohne Artikel, Groß-/Kleinschreibung wie auf der Karte */
const cardBare = (fr: string) => fr.replace(ARTICLE, '');
/** Männliche Formen vor Vokal */
const BEFORE_VOWEL: Record<string, string> = { bel: 'beau', nouvel: 'nouveau', vieil: 'vieux', fol: 'fou', mol: 'mou' };
const PLURAL_SPECIAL: Record<string, string> = { oeil: 'yeux', tout: 'tous', ciel: 'cieux', monsieur: 'messieurs', madame: 'mesdames', mademoiselle: 'mesdemoiselles' };

function plurals(base: string): string[] {
  const out = [base + 's', base + 'x'];
  if (base.endsWith('al')) out.push(base.slice(0, -2) + 'aux');
  if (base.endsWith('ail')) out.push(base.slice(0, -3) + 'aux');
  if (PLURAL_SPECIAL[base]) out.push(PLURAL_SPECIAL[base]);
  return out;
}

/** Ist die Form im Satz eine der Formen auf der Karte (Anzeige, weibliche Form, Varianten)? */
function isCardForm(w: DeckWord, surface: string): boolean {
  const s = key(surface);
  const forms = [w.fr, ...(w.alt ?? [])].map((f) => key(cardBare(f).replace(REFLEXIVE, '')));
  // Karte aus mehreren Wörtern („parce que“): jedes ihrer Wörter ist Kartenform
  return forms.includes(s) || forms.some((f) => f.includes(' ') && f.split(/[\s']+/).includes(s));
}

/**
 * Kurze deutsche Erklärung, wenn die Form im Satz nicht die Form auf der Karte ist:
 * „ai · ich-Form von avoir“, „allé · Partizip von aller“, „chevaux · Mehrzahl von cheval“.
 */
export function explainForm(pack: Pack, w: DeckWord, all: Tok[], at: number, conj: ConjVerbs): string | undefined {
  const tok = all[at];
  const surface = tok.kind === 'proper' ? tok.text : tok.text.toLowerCase();
  if (isCardForm(w, surface)) return undefined;
  const s = key(surface);
  const card = w.pos === 'n' ? cardBare(w.fr) : w.fr;
  const fem = w.fem ? key(cardBare(w.fem)) : undefined;
  if (fem && s === fem) return `${surface} · weibliche Form von ${card}`;
  const base = key(cardBare(w.fr).replace(REFLEXIVE, ''));
  if (w.pos === 'v') {
    const slots = verbSlots(conj[w.lemma], surface);
    if (slots.length) return explainVerb(all, at, surface, w.fr, slots);
  }
  if (BEFORE_VOWEL[s] === base) return `${surface} · Form vor Vokal von ${card}`;
  if (plurals(base).includes(s)) return `${surface} · Mehrzahl von ${card}`;
  const femGuess = fem ?? base + 'e';
  if (s === femGuess) return `${surface} · weibliche Form von ${card}`;
  if (s === femGuess + 's') return `${surface} · weibliche Mehrzahl von ${card}`;
  return `${surface} · Form von ${card}`;
}

function explainVerb(all: Tok[], at: number, surface: string, card: string, slots: Slot[]): string {
  const k = slots.filter((x): x is { t: 'K'; i: number } => x.t === 'K');
  const finite = slots.filter((x): x is { t: Finite | 'Y'; p: number } => x.t !== 'K' && x.t !== 'G');
  // Partizip: nur als Partizip bekannt oder nach einer Form von avoir/être („il a fait“)
  if (k.length && (finite.length === 0 || auxBefore(all, at))) return `${surface} · Partizip von ${card}${K_DE[k[0].i]}`;
  if (!finite.length) return slots.some((x) => x.t === 'G') ? `${surface} · Partizip Präsens von ${card}` : `${surface} · Form von ${card}`;
  // Imperativ: am Anfang des Satzes oder nach Komma, davor höchstens ne und Pronomen („Attention, ne t'approche pas !“)
  let atStart = true;
  for (let j = at - 1; j >= 0; j--) {
    const t = all[j];
    if (t.kind === 'other') {
      if (/[,;:.!?…«»]/.test(t.text)) break;
      continue;
    }
    if (t.kind === 'word' && CLITIC.has(key(t.text))) continue;
    atStart = false;
    break;
  }
  const imperative = finite.filter((x) => x.t === 'Y');
  const inverted = all[at + 1]?.text === '-' && SUBJECT[key(all[at + 2]?.text ?? '')] !== undefined;
  if (imperative.length && atStart && !inverted) {
    return imperative.length === 1 ? `${surface} · ${PERSON_DE[imperative[0].p]} im Imperativ von ${card}` : `${surface} · Imperativ von ${card}`;
  }
  const tense = FINITE.find((t) => finite.some((x) => x.t === t)) ?? 'Y';
  const persons = [...new Set(finite.filter((x) => x.t === tense).map((x) => x.p))];
  // Ein Subjektpronomen entscheidet, auch gegen die Tabelle: LEFFF führt für „je“ etwa „puis“, nicht „peux“
  const subject = subjectPerson(all, at, persons);
  const person = subject?.pronoun ? subject.p : persons.length === 1 ? persons[0] : subject?.p;
  if (person !== undefined) return `${surface} · ${PERSON_DE[person]}${TENSE_DE[tense]} von ${card}`;
  return `${surface} · Form${TENSE_DE[tense]} von ${card}`;
}

/** Steht vor dem Wort (höchstens drei Wörter davor) eine Form von avoir oder être? */
function auxBefore(all: Tok[], at: number): boolean {
  const before = all.slice(0, at).filter((t) => t.kind === 'word').slice(-3);
  return before.some((t) => t.lemmaIds.includes('avoir__v') || t.lemmaIds.includes('être__v'));
}

/* ------------------------------------------------------------------ Daten für die Karte */

export type ExampleExtras = { tok: Piece[]; at: number[]; form?: string };

/** Antippbare Stücke des Beispielsatzes, Stellen des Kartenworts und Erklärung der Form. */
export function exampleExtras(pack: Pack, w: DeckWord, conj: ConjVerbs): ExampleExtras {
  const tok = pieces(pack, w.ex.fr, {}, w.id);
  const at: number[] = [];
  tok.forEach((p, i) => typeof p !== 'string' && p[1] === w.id && at.push(i));
  const all = sentenceTokens(pack, w.ex.fr);
  const first = all.find((t) => isHeadword(pack, w, t));
  const form = first ? explainForm(pack, w, all, first.i, conj) : undefined;
  return form ? { tok, at, form } : { tok, at };
}

/* ------------------------------------------------------------------ Prüfung */

export type ExampleIssue = { id: string; rank: number; level: ExampleLevel; rule: string; text: string };

/** Wörter im Sinne der Längenregel: durch Leerraum getrennt, „J'ai“ und „peut-être“ zählen als eins. */
export const wordCount = (fr: string) => fr.split(/\s+/).filter((x) => /[\p{L}\d]/u.test(x)).length;

/** Wörter, die selbst eine Verneinung verlangen */
const NEGATION_WORDS = new Set(['jamais__adv', 'ni__conj', 'rien__pro', 'personne__pro', 'aucun__det', 'aucun__pro', 'nul__adj', 'guère__adv', 'plus__adv']);
const OBJECT_PRONOUNS = new Set(['me', "m'", 'te', "t'", 'se', "s'", 'le', 'la', 'les', "l'", 'lui', 'leur']);
const REFLEXIVE_PRONOUNS = new Set(['me', "m'", 'te', "t'", 'se', "s'", 'nous', 'vous']);

/** Prüft den Beispielsatz eines Worts nach den Regeln seines Platzes. */
export function exampleIssues(pack: Pack, w: DeckWord, conj: ConjVerbs): ExampleIssue[] {
  const rule = exampleRule(w.rank);
  const out: ExampleIssue[] = [];
  const add = (r: string, text: string) => out.push({ id: w.id, rank: w.rank, level: rule.level, rule: r, text: `${w.id} (Platz ${w.rank}): ${text} („${w.ex.fr}“)` });
  const { fr, de } = w.ex;
  const all = sentenceTokens(pack, fr);
  const heads = all.filter((t) => isHeadword(pack, w, t));
  if (!heads.length) add('Wort fehlt', 'Beispielsatz enthält das Wort nicht');

  // Wortschatz
  const unknown: string[] = [];
  const later: string[] = [];
  for (const t of all) {
    if (t.kind !== 'word' || t.structure || heads.includes(t)) continue;
    const ranks = t.lemmaIds.map((id) => pack.byId.get(id)?.rank).filter((r): r is number => r !== undefined);
    if (!ranks.length) unknown.push(t.text);
    else if (Math.min(...ranks) >= rule.pool) later.push(`${t.text} (Platz ${Math.min(...ranks)})`);
  }
  if (unknown.length) add('Wort außerhalb des Stapels', `Wörter außerhalb des Stapels: ${unknown.join(', ')}`);
  if (later.length) {
    const limit = rule.level === 'start' ? `nach Platz ${rule.pool - 1}` : 'später als das Wort selbst';
    add('späteres Wort', `Wörter ${limit}: ${later.join(', ')}`);
  }
  const n = wordCount(fr);
  if (n < rule.min || n > rule.max) add('Länge', `${n} Wörter (${rule.min} bis ${rule.max} erlaubt)`);
  if (rule.level === 'report') return out;

  // Grammatik und Schreibweise der ersten 300 Karten
  const words = all.filter((t) => t.kind === 'word');
  const keys = words.map((t) => key(t.text));
  if (/est-ce qu/i.test(fr)) add('Grammatik', '„est-ce que“');
  if (keys.some((k) => k === 'ne' || k === "n'") && !NEGATION_WORDS.has(w.id)) add('Grammatik', 'Verneinung');
  if (keys.some((k) => ['qui', 'que', "qu'", 'dont', 'lequel', 'laquelle'].includes(k))) add('Grammatik', 'Nebensatz oder Frage mit qui/que/dont');
  const refl = w.pos === 'v' && REFLEXIVE.test(w.fr);
  words.forEach((t, j) => {
    const k = keys[j];
    if (SUBJECT[k] === undefined) return;
    // Subjekt + (ne) + Objektpronomen: „je te crois“, „il la voit“
    let m = j + 1;
    if (keys[m] === 'ne' || keys[m] === "n'") m++;
    const next = keys[m];
    if (next === undefined || !OBJECT_PRONOUNS.has(next)) return;
    if (refl && REFLEXIVE_PRONOUNS.has(next)) return;
    add('Grammatik', `Objektpronomen „${words[m].text}“`);
  });
  // Präsens: das Verb der Karte im Präsens (oder Infinitiv), keine anderen Zeiten im Satz
  for (const t of words) {
    const verbIds = t.lemmaIds.filter((id) => id.endsWith('__v') && pack.byId.has(id));
    if (!verbIds.length || (t.structure && !heads.includes(t))) continue;
    const slots = verbIds.flatMap((id) => verbSlots(conj[id.split('__')[0]], t.text));
    const isInfinitive = verbIds.some((id) => key(id.split('__')[0]) === key(t.text));
    const other = t.lemmaIds.some((id) => !id.endsWith('__v') && pack.byId.has(id));
    if (heads.includes(t) && w.pos === 'v') {
      // „désolé“ steht als Partizip auf der Karte: die Kartenform ist immer erlaubt
      if (!isInfinitive && !isCardForm(w, t.text) && !slots.some((x) => x.t === 'P')) add('Grammatik', `„${t.text}“ ist nicht Präsens`);
      continue;
    }
    if (isInfinitive || other || !slots.length || slots.some((x) => x.t === 'P' || x.t === 'K' || x.t === 'G')) continue;
    add('Grammatik', `„${t.text}“ ist nicht Präsens`);
  }
  for (const t of words) {
    // passé composé: Partizip direkt nach einer Form von avoir/être
    if ((heads.includes(t) && w.pos !== 'v') || t.structure) continue;
    const verbIds = t.lemmaIds.filter((id) => id.endsWith('__v') && pack.byId.has(id));
    const slots = verbIds.flatMap((id) => verbSlots(conj[id.split('__')[0]], t.text));
    const other = t.lemmaIds.some((id) => !id.endsWith('__v') && pack.byId.has(id));
    if (!slots.length || other || slots.some((x) => x.t !== 'K')) continue;
    if (auxBefore(all, t.i)) add('Grammatik', `passé composé („${t.text}“)`);
  }
  // Schreibweise wie im übrigen Inhalt: Leerzeichen vor ? ! ; :, gerades Apostroph, Satzzeichen am Ende
  if (/\S[?!;:]/.test(fr)) add('Schreibweise', 'vor ? ! ; : gehört ein Leerzeichen');
  if (/[’ʼ`]/.test(fr)) add('Schreibweise', 'gerades Apostroph verwenden');
  if (!/[.?!…]$/.test(fr) || !/[.?!…]$/.test(de)) add('Schreibweise', 'Satzzeichen am Ende fehlt');
  if (/\s[?!;:.,]/.test(de)) add('Schreibweise', 'deutsches Satzzeichen mit Leerzeichen davor');
  if (/\s{2,}/.test(fr) || /\s{2,}/.test(de)) add('Schreibweise', 'doppelter Leerraum');
  if (!/^[\p{Lu}¿¡«"0-9]/u.test(fr) || !/^[\p{Lu}0-9„"]/u.test(de)) add('Schreibweise', 'Satz beginnt nicht mit Großbuchstaben');
  return out;
}

export type ExampleCheck = {
  /** Verstöße der Plätze 0–299: lassen die Prüfung durchfallen */
  strict: ExampleIssue[];
  /** Verstöße ab Platz 300: werden nur gezählt */
  report: ExampleIssue[];
  /** Zahl der Wörter ab Platz 300 mit mindestens einem Verstoß */
  reportWords: number;
  /** Zahl der geprüften Wörter ab Platz 300 */
  reportTotal: number;
};

/** Prüft alle Beispielsätze des Stapels, dazu: kein Satz für zwei Wörter. */
export function checkExamples(pack: Pack, conj: ConjVerbs = loadConj()): ExampleCheck {
  const issues = pack.words.flatMap((w) => exampleIssues(pack, w, conj));
  const seen = new Map<string, DeckWord>();
  for (const w of pack.words) {
    const k = key(w.ex.fr).replace(/\s+/g, ' ').trim();
    const other = seen.get(k);
    if (other) {
      const level = exampleRule(Math.min(w.rank, other.rank)).level;
      issues.push({ id: w.id, rank: w.rank, level, rule: 'doppelt', text: `${w.id} (Platz ${w.rank}): derselbe Satz wie bei ${other.id} („${w.ex.fr}“)` });
    } else seen.set(k, w);
  }
  const report = issues.filter((i) => i.level === 'report');
  return {
    strict: issues.filter((i) => i.level !== 'report'),
    report,
    reportWords: new Set(report.map((i) => i.id)).size,
    reportTotal: pack.words.filter((w) => exampleRule(w.rank).level === 'report').length,
  };
}

/** Zählung der Bericht-Verstöße je Regel, für die Ausgabe. */
export function countByRule(issues: ExampleIssue[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of issues) out[i.rule] = (out[i.rule] ?? 0) + 1;
  return out;
}
