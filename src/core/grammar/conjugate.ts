/**
 * Konjugations-Drill: Formen aus den Konjugationstabellen (LEFFF), zusammengesetzte Zeiten
 * werden hier gebildet.
 */
import type { Tense } from '../../content/schema';

export type VerbTable = {
  /** Präsens, imparfait, futur, conditionnel, subjonctif, passé simple: je sechs Personen */
  P: (string | null)[];
  I: (string | null)[];
  F: (string | null)[];
  C: (string | null)[];
  S: (string | null)[];
  J: (string | null)[];
  /** Imperativ: nur tu, nous, vous */
  Y: (string | null)[];
  G: string | null;
  /** Partizip: männlich Einzahl, männlich Mehrzahl, weiblich Einzahl, weiblich Mehrzahl */
  K: (string | null)[];
  aux: 'avoir' | 'être';
};
export type ConjData = { persons: string[]; verbs: Record<string, VerbTable> };

export const TENSE_LABEL: Record<Tense, string> = {
  present: 'Präsens',
  'passe-compose': 'passé composé',
  imparfait: 'imparfait',
  'futur-proche': 'futur proche',
  'passe-recent': 'passé récent',
  imperatif: 'Imperativ',
  futur: 'futur simple',
  conditionnel: 'conditionnel',
  subjonctif: 'subjonctif',
};

/** Pronomen zur Anzeige. Bei der dritten Person wechseln männlich und weiblich. */
export const PRONOUNS: { label: string; person: number; feminine: boolean; plural: boolean }[] = [
  { label: 'je', person: 0, feminine: false, plural: false },
  { label: 'tu', person: 1, feminine: false, plural: false },
  { label: 'il', person: 2, feminine: false, plural: false },
  { label: 'elle', person: 2, feminine: true, plural: false },
  { label: 'on', person: 2, feminine: false, plural: false },
  { label: 'nous', person: 3, feminine: false, plural: true },
  { label: 'vous', person: 4, feminine: false, plural: true },
  { label: 'ils', person: 5, feminine: false, plural: true },
  { label: 'elles', person: 5, feminine: true, plural: true },
];

const VOWEL = /^[aeiouyàâäéèêëîïôöùûüœh]/i;
/** Verben mit h aspiré, vor denen nicht verkürzt wird. */
const ASPIRE = new Set(['haïr', 'hurler', 'heurter', 'hausser', 'hanter', 'harceler', 'hâter']);

const uniq = (list: (string | null | undefined)[]) => [...new Set(list.filter((x): x is string => !!x))];

/**
 * Gültige Formen für Verb, Zeit und Pronomen (ohne Pronomen). Mehrere Einträge, wenn die
 * Angleichung offen ist („nous sommes allés“ / „allées“). Leer, wenn es die Form nicht gibt.
 */
export function conjugate(data: ConjData, verb: string, tense: Tense, pronounIndex: number): string[] {
  const table = data.verbs[verb];
  const p = PRONOUNS[pronounIndex];
  if (!table || !p) return [];
  const simple = (key: 'P' | 'I' | 'F' | 'C' | 'S') => uniq([table[key][p.person]]);
  switch (tense) {
    case 'present':
      return simple('P');
    case 'imparfait':
      return simple('I');
    case 'futur':
      return simple('F');
    case 'conditionnel':
      return simple('C');
    case 'subjonctif':
      return simple('S');
    case 'imperatif':
      return p.label === 'tu' || p.label === 'nous' || p.label === 'vous' ? uniq([table.Y[p.person]]) : [];
    case 'futur-proche': {
      const aller = data.verbs['aller']?.P[p.person];
      return aller ? [`${aller} ${verb}`] : [];
    }
    case 'passe-recent': {
      const venir = data.verbs['venir']?.P[p.person];
      if (!venir) return [];
      return [VOWEL.test(verb) && !ASPIRE.has(verb) ? `${venir} d'${verb}` : `${venir} de ${verb}`];
    }
    case 'passe-compose': {
      const aux = data.verbs[table.aux]?.P[p.person];
      const [ms, mp, fs, fp] = table.K;
      if (!aux || !ms) return [];
      if (table.aux === 'avoir') return [`${aux} ${ms}`];
      // mit être richtet sich das Partizip nach dem Subjekt
      let forms: (string | null)[];
      if (p.label === 'elle') forms = [fs];
      else if (p.label === 'elles') forms = [fp];
      else if (p.label === 'il') forms = [ms];
      else if (p.label === 'ils') forms = [mp];
      else if (p.label === 'on') forms = [ms, mp, fs, fp];
      else if (p.label === 'nous') forms = [mp, fp];
      else if (p.label === 'vous') forms = [mp, fp, ms, fs];
      else forms = [ms, fs];
      return uniq(forms).map((k) => `${aux} ${k}`);
    }
  }
}

/**
 * Verben mit h aspiré: kein Apostroph („je hais“, „je heurte“). Alle anderen Verben auf h
 * werden wie Vokale behandelt („j'habite“, „j'hésite“).
 */
const H_ASPIRE = /^(ha[iï]|hach|hal[eè]t|hant|harc[eè]l|hasard|hât|hauss|henn|hériss|heurt|hiss|hoch|honn|hoquet|hurl)/i;

/** „je“ + „ai“ → „j'ai“; im subjonctif mit „que“. */
export function withPronoun(pronounIndex: number, form: string, tense: Tense): string {
  const p = PRONOUNS[pronounIndex];
  if (tense === 'imperatif') return `${form} !`;
  const elide = p.label === 'je' && VOWEL.test(form) && !H_ASPIRE.test(form);
  const subject = elide ? `j'${form}` : `${p.label} ${form}`;
  if (tense !== 'subjonctif') return subject;
  return /^[aeiou]/i.test(subject) ? `qu'${subject}` : `que ${subject}`;
}

export type DrillItem = { verb: string; tense: Tense; pronoun: number; label: string; answers: string[]; full: string };

/** Erzeugt Drill-Aufgaben aus den Paaren einer Einheit, stabil gemischt. */
export function drillItems(data: ConjData, drills: readonly { verb: string; tense: Tense }[], count: number, seed = 1): DrillItem[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const all: DrillItem[] = [];
  for (const d of drills) {
    PRONOUNS.forEach((p, index) => {
      // „on“ nur gelegentlich, es hat dieselbe Form wie „il“
      if (p.label === 'on' && random() > 0.3) return;
      const answers = conjugate(data, d.verb, d.tense, index);
      if (answers.length === 0) return;
      all.push({ verb: d.verb, tense: d.tense, pronoun: index, label: p.label, answers, full: withPronoun(index, answers[0], d.tense) });
    });
  }
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, count);
}
