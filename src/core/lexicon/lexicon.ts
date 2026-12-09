import { STRUCTURE_FORMS, isStructureLemma } from './structure';

/** Eintrag einer Grundform, wie ihn der Import aus Lexique schreibt. */
export type LemmaEntry = {
  id: string;
  /** Grundform */
  l: string;
  /** Wortart: n, v, adj, adv, prep, conj, pro, det, int, num */
  p: string;
  /** Geschlecht bei Nomen */
  g?: string;
  /** nur im Plural gebräuchlich */
  pl?: true;
  ipa?: string;
  /** Häufigkeit pro Million in Film-Untertiteln */
  ff: number;
};

export type LexiqueData = {
  lemmas: LemmaEntry[];
  forms: Record<string, number[]>;
};

export type Token = {
  /** Text wie im Original */
  text: string;
  /** word = Wort, proper = Eigenname, number = Zahl, other = Satzzeichen und Leerraum */
  kind: 'word' | 'proper' | 'number' | 'other';
  /** Kandidaten für die Grundform (IDs), leer bei unbekannten Wörtern */
  lemmaIds: string[];
  /** Strukturwort (Artikel, Pronomen …): zählt immer als bekannt */
  structure: boolean;
};

const ELISIONS = ['jusqu', 'lorsqu', 'puisqu', 'quoiqu', 'presqu', 'quelqu', 'qu', 'l', 'd', 'j', 'm', 't', 's', 'n', 'c'];
/**
 * Vornamen und Städte, die es klein geschrieben auch als Wort gibt (Marie / marie, Pierre / pierre).
 * Großgeschrieben gelten sie immer als Eigenname, auch am Satzanfang.
 */
const NAMES = new Set(
  'marie pierre rose tom jean claire marc louis jules luc max martin noël margot clément aurore florence laurent vincent simon rémi rené bruno dominique madeleine paris nice lille tours'.split(' '),
);
const WORD_RE = /[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*'?|\d+(?:[.,]\d+)?/gu;

/**
 * Lexikon: Formen-Tabelle und Grundformen. Zerlegt Text in Wörter und findet die Grundform
 * („mangeons“ → „manger“). Reines TypeScript, läuft in der App, in den Tests und in den Werkzeugen.
 */
export class Lexicon {
  readonly lemmas: LemmaEntry[];
  private readonly forms: Record<string, number[]>;
  private readonly byId = new Map<string, LemmaEntry>();

  constructor(data: LexiqueData) {
    this.lemmas = data.lemmas;
    this.forms = data.forms;
    for (const lem of data.lemmas) this.byId.set(lem.id, lem);
  }

  get(id: string): LemmaEntry | undefined {
    return this.byId.get(id);
  }

  /** Zusätzliche Form eintragen, z. B. „après-midi“ für ein Wort, das Lexique nicht führt. */
  addForm(form: string, id: string): void {
    let index = this.lemmas.findIndex((l) => l.id === id);
    if (index < 0) {
      const [l, p] = id.split('__');
      this.lemmas.push({ id, l, p, ff: 0 });
      index = this.lemmas.length - 1;
      this.byId.set(id, this.lemmas[index]);
    }
    const key = lookupKey(form);
    const list = this.forms[key];
    if (!list) this.forms[key] = [index];
    else if (!list.includes(index)) list.push(index);
  }

  has(form: string): boolean {
    return this.forms[lookupKey(form)] !== undefined;
  }

  /** Grundform-Kandidaten einer Wortform. */
  lemmaIdsOf(form: string): string[] {
    const idx = this.forms[lookupKey(form)];
    return idx ? idx.map((i) => this.lemmas[i].id) : [];
  }

  /** Zerlegt Text in Token. Satzzeichen und Leerraum bleiben als „other“ erhalten, damit sich der Text wieder zusammensetzen lässt. */
  tokenize(text: string): Token[] {
    const src = text.replace(/[’ʼ`]/g, "'");
    const out: Token[] = [];
    let last = 0;
    let sentenceStart = true;
    for (const match of src.matchAll(WORD_RE)) {
      const start = match.index ?? 0;
      if (start > last) {
        const gap = src.slice(last, start);
        out.push({ text: gap, kind: 'other', lemmaIds: [], structure: false });
        if (/[.!?…:«»"\n]/.test(gap)) sentenceStart = true;
      }
      for (const piece of this.splitWord(match[0])) {
        out.push(this.classify(piece, sentenceStart));
        sentenceStart = false;
      }
      last = start + match[0].length;
    }
    if (last < src.length) out.push({ text: src.slice(last), kind: 'other', lemmaIds: [], structure: false });
    return out;
  }

  /** Nur die Wörter (ohne Satzzeichen, Zahlen und Eigennamen). */
  words(text: string): Token[] {
    return this.tokenize(text).filter((t) => t.kind === 'word');
  }

  /** „L'ami“ → „L'“, „ami“; „as-tu“ → „as“, „-“, „tu“; „aujourd'hui“ bleibt ganz. */
  private splitWord(raw: string): string[] {
    if (/^\d/.test(raw)) return [raw];
    if (this.has(raw)) return [raw];
    // Elision am Wortanfang
    const apo = raw.indexOf("'");
    if (apo > 0) {
      const head = raw.slice(0, apo).toLowerCase();
      if (ELISIONS.includes(head)) {
        const rest = raw.slice(apo + 1);
        const first = raw.slice(0, apo + 1);
        return rest.length ? [first, ...this.splitWord(rest)] : [first];
      }
    }
    // Bindestriche: Inversion (as-tu, va-t-il, dis-moi) oder unbekannte Zusammensetzung
    if (raw.includes('-')) {
      const parts = raw.split('-').filter((p) => p.length > 0 && p.toLowerCase() !== 't');
      const pieces: string[] = [];
      parts.forEach((part, i) => {
        if (i > 0) pieces.push('-');
        pieces.push(...this.splitWord(part));
      });
      return pieces;
    }
    return [raw];
  }

  private classify(piece: string, sentenceStart: boolean): Token {
    if (piece === '-') return { text: piece, kind: 'other', lemmaIds: [], structure: false };
    if (/^\d/.test(piece)) return { text: piece, kind: 'number', lemmaIds: [], structure: false };
    const lower = lookupKey(piece);
    const structureLemma = STRUCTURE_FORMS[lower];
    // „jusqu'“, „lorsqu'“, „quelqu'“: verkürzte Form der Grundform auf -e
    const lemmaIds = this.lemmaIdsOf(lower.endsWith("'") && !structureLemma ? `${lower.slice(0, -1)}e` : lower);
    const capital = piece[0] !== piece[0].toLowerCase();
    if (lemmaIds.length === 0 && !structureLemma) {
      // unbekannt: großgeschrieben gilt als Eigenname (Marie, Paris), sonst als unbekanntes Wort
      return { text: piece, kind: capital ? 'proper' : 'word', lemmaIds: [], structure: false };
    }
    if (capital && NAMES.has(lower)) return { text: piece, kind: 'proper', lemmaIds: [], structure: false };
    if (capital && !sentenceStart && !structureLemma && lower.length > 1) {
      // mitten im Satz großgeschrieben: Eigenname, auch wenn es das Wort klein gibt (Pierre / pierre)
      return { text: piece, kind: 'proper', lemmaIds: [], structure: false };
    }
    const structure =
      structureLemma !== undefined || (lemmaIds.length > 0 && lemmaIds.every((id) => isStructureLemma(id.split('__')[0])));
    return { text: piece, kind: 'word', lemmaIds, structure };
  }
}

/** Lexique schreibt Ligaturen aus („oeuf“ statt „œuf“); für die Suche gleichsetzen. */
function lookupKey(form: string): string {
  return form.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae');
}

/** Schreibweise für Vergleiche vereinheitlichen: Apostrophe, Leerraum, Groß/Klein, Unicode-Form. */
export function normalizeFrench(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[’ʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s*'\s*/g, "'")
    .trim()
    .toLowerCase();
}

/** Akzente und Ligaturen entfernen (é → e, œ → oe), für den Vergleich „nur Akzent falsch“. */
export function stripAccents(text: string): string {
  return text
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'Oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .normalize('NFC');
}
