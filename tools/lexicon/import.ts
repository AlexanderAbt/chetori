/**
 * Baut aus Lexique 3.83 und FLELex die Lexikon-Dateien des Inhaltspakets.
 *
 *   content/lexicon/flelex.json        Niveau + Häufigkeit je Niveau (FLELex, CC BY-NC-SA 4.0)
 *   content/lexicon/lexique.json       Grundformen, Formen-Tabelle, Geschlecht, Lautschrift (Lexique, CC BY-SA 4.0)
 *   content/lexicon/conjugations.json  Konjugationstabellen der Verben im Kartenstapel
 *   content/lexicon/deck.json          Reihenfolge der Karten: FLELex-Niveau, dann Untertitel-Häufigkeit
 *
 * Aufruf: npm run content:import [-- --deck 2100]
 * Der Stapel ist etwas größer als 2.000, weil beim Anreichern einzelne Einträge als ungeeignet wegfallen.
 * Die Rohdaten liegen in data/raw/ (nicht eingecheckt) und werden bei Bedarf geladen.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { STRUCTURE_FORMS, STRUCTURE_LEMMAS } from '../../src/core/lexicon/structure';
import { lexiqueToIpa } from './ipa';

const ROOT = join(__dirname, '..', '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'content', 'lexicon');

const SOURCES = {
  lexique: {
    file: join(RAW, 'lexique', 'Lexique383.tsv'),
    url: 'https://www.lexique.org/databases/Lexique383/Lexique383.tsv',
  },
  flelex: {
    file: join(RAW, 'flelex', 'FleLex_TT_Beacco.tsv'),
    url: 'https://cental.uclouvain.be/cefrlex/static/resources/fr/FleLex_TT_Beacco.tsv',
  },
};

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
type Level = (typeof LEVELS)[number];

/** FLELex-Wortart (TreeTagger) → kurze Wortart der App. */
const TAG_TO_POS: Record<string, string> = {
  NOM: 'n',
  VER: 'v',
  ADJ: 'adj',
  ADV: 'adv',
  PRO: 'pro',
  PRP: 'prep',
  KON: 'conj',
  INT: 'int',
  'DET:ART': 'det',
  'DET:POS': 'det',
  'PRP:det': 'det',
};

/** Lexique-Wortart → kurze Wortart der App. */
function cgramToPos(cgram: string): string {
  if (cgram === 'NOM') return 'n';
  if (cgram === 'VER' || cgram === 'AUX') return 'v';
  if (cgram === 'ADJ:num') return 'num';
  if (cgram === 'ADJ') return 'adj';
  if (cgram === 'ADV') return 'adv';
  if (cgram === 'PRE') return 'prep';
  if (cgram === 'CON') return 'conj';
  if (cgram === 'ONO') return 'int';
  if (cgram.startsWith('ART') || cgram === 'ADJ:pos' || cgram === 'ADJ:dem') return 'det';
  if (cgram.startsWith('PRO') || cgram === 'ADJ:ind' || cgram === 'ADJ:int') return 'pro';
  return 'x';
}

/** Welche Lexique-Wortarten zu einer App-Wortart passen (für den Abgleich mit FLELex). */
const POS_COMPAT: Record<string, string[]> = {
  n: ['n'],
  v: ['v'],
  adj: ['adj', 'num', 'pro', 'det'],
  adv: ['adv'],
  pro: ['pro', 'det', 'adj'],
  prep: ['prep', 'adv'],
  conj: ['conj', 'adv', 'prep'],
  int: ['int', 'adv', 'n'],
  det: ['det', 'pro'],
  num: ['num'],
};

async function ensure(file: string, url: string) {
  if (existsSync(file)) return;
  mkdirSync(dirname(file), { recursive: true });
  process.stdout.write(`Lade ${url} …\n`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download fehlgeschlagen: ${url} (${res.status})`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

function readTsv(file: string): string[][] {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .map((line) => line.split('\t'));
}

const round = (n: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

type LexRow = {
  ortho: string;
  phon: string;
  lemme: string;
  cgram: string;
  pos: string;
  genre: string;
  nombre: string;
  freqLemFilms: number;
  freqLemBooks: number;
  freqFilms: number;
  infover: string;
  islem: boolean;
};

type LemmaEntry = {
  id: string;
  l: string;
  p: string;
  /** Geschlecht bei Nomen: m, f oder mf */
  g?: string;
  /** nur Plural */
  pl?: true;
  ipa?: string;
  /** Häufigkeit pro Million in Film-Untertiteln (Lexique freqlemfilms2) */
  ff: number;
};

async function main() {
  const deckSize = Number(argValue('--deck') ?? 2100);
  await ensure(SOURCES.lexique.file, SOURCES.lexique.url);
  await ensure(SOURCES.flelex.file, SOURCES.flelex.url);

  // ---------- Lexique einlesen ----------
  const lexRaw = readTsv(SOURCES.lexique.file);
  const head = lexRaw[0];
  const col = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`Spalte ${name} fehlt in Lexique`);
    return i;
  };
  const C = {
    ortho: col('ortho'),
    phon: col('phon'),
    lemme: col('lemme'),
    cgram: col('cgram'),
    genre: col('genre'),
    nombre: col('nombre'),
    freqlemfilms2: col('freqlemfilms2'),
    freqlemlivres: col('freqlemlivres'),
    freqfilms2: col('freqfilms2'),
    infover: col('infover'),
    islem: col('islem'),
  };
  const lexRows: LexRow[] = lexRaw.slice(1).map((r) => ({
    ortho: r[C.ortho].normalize('NFC'),
    phon: r[C.phon],
    lemme: r[C.lemme].normalize('NFC'),
    cgram: r[C.cgram],
    pos: cgramToPos(r[C.cgram]),
    genre: r[C.genre],
    nombre: r[C.nombre],
    freqLemFilms: Number(r[C.freqlemfilms2]) || 0,
    freqLemBooks: Number(r[C.freqlemlivres]) || 0,
    freqFilms: Number(r[C.freqfilms2]) || 0,
    infover: r[C.infover],
    islem: r[C.islem] === '1',
  }));

  /** lemme → pos → Zeilen */
  const byLemma = new Map<string, Map<string, LexRow[]>>();
  for (const row of lexRows) {
    let m = byLemma.get(row.lemme);
    if (!m) byLemma.set(row.lemme, (m = new Map()));
    let list = m.get(row.pos);
    if (!list) m.set(row.pos, (list = []));
    list.push(row);
  }

  // ---------- FLELex einlesen ----------
  const fleRaw = readTsv(SOURCES.flelex.file);
  const fh = fleRaw[0];
  const fi = (name: string) => {
    const i = fh.indexOf(name);
    if (i < 0) throw new Error(`Spalte ${name} fehlt in FLELex`);
    return i;
  };
  const F = {
    word: fi('word'),
    tag: fi('tag'),
    level: fi('level'),
    freqs: LEVELS.map((l) => fi(`freq_${l}`)),
  };

  type FleEntry = { id: string; lemma: string; pos: string; level: Level; freqs: number[] };
  const fle = new Map<string, FleEntry>();
  let skippedOdd = 0;
  for (const r of fleRaw.slice(1)) {
    // „VRAI“ und „FAUX“ stehen in FLELex groß (aus Aufgabenstellungen), gemeint sind die normalen Wörter
    const word = r[F.word].normalize('NFC').toLowerCase();
    const pos = TAG_TO_POS[r[F.tag]];
    const level = r[F.level] as Level;
    if (!pos || !LEVELS.includes(level)) continue;
    // Tagger-Artefakte: Großschreibung, Ziffern, Klitika wie „-ci“
    if (/[0-9]/.test(word) || word.startsWith('-') || word.length === 0) {
      skippedOdd++;
      continue;
    }
    const id = `${word}__${pos}`;
    const freqs = F.freqs.map((i) => Number(r[i]) || 0);
    const existing = fle.get(id);
    if (existing) {
      // DET:ART und DET:POS fallen auf dieselbe Wortart; das frühere Niveau gewinnt
      if (LEVELS.indexOf(level) < LEVELS.indexOf(existing.level)) existing.level = level;
      existing.freqs = existing.freqs.map((v, i) => v + freqs[i]);
      continue;
    }
    fle.set(id, { id, lemma: word, pos, level, freqs });
  }

  // ---------- Zahlwörter ergänzen (in FLELex nicht als eigene Wortart geführt) ----------
  const NUMERALS_A1 = [
    'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
    'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'vingt', 'trente', 'quarante',
    'cinquante', 'soixante', 'cent', 'mille',
  ];
  for (const lemma of NUMERALS_A1) {
    if (lemma === 'un') continue; // als Artikel Strukturwort
    const id = `${lemma}__num`;
    if (!fle.has(id)) fle.set(id, { id, lemma, pos: 'num', level: 'A1', freqs: [0, 0, 0, 0, 0, 0] });
  }

  // ---------- Grundwörter, die FLELex nicht (oder falsch) führt ----------
  // Der Tagger von FLELex kennt für manche Formen zwei Grundformen (fils: fil/fils, mois: moi/mois,
  // fois: foi/fois, cours: cour/cours) und lässt sie weg; „parents“ zählt er fast nie zu „parent“.
  // Ohne diese Liste fehlten dem Stapel Alltagswörter. Sie kommen ans Ende von deck.json (so bleiben
  // die fertigen Wort-Stapel gültig); ihren Platz beim Lernen bestimmt tools/lexicon/order.ts.
  const EXTRA: [string, string, Level][] = [
    ['fois', 'n', 'A1'], ['mois', 'n', 'A1'], ['fils', 'n', 'A1'], ['parent', 'n', 'A1'], ['cours', 'n', 'A1'],
    ['gare', 'n', 'A1'], ['deuxième', 'adj', 'A1'], ['seconde', 'n', 'A1'], ['stylo', 'n', 'A1'],
    ['manteau', 'n', 'A2'], ['lunette', 'n', 'A2'], ['troisième', 'adj', 'A2'], ['truc', 'n', 'A2'],
  ];
  const forced: string[] = [];
  for (const [lemma, pos, level] of EXTRA) {
    const id = `${lemma}__${pos}`;
    const ff = strictFreq(lemma, pos);
    if (ff === 0) throw new Error(`Zusatzwort ${id} steht nicht in Lexique`);
    const existing = fle.get(id);
    // fehlt die Lehrbuch-Häufigkeit (oder ist sie durch den Tagger viel zu klein), dient die Film-Häufigkeit als Ersatz
    if (!existing) fle.set(id, { id, lemma, pos, level, freqs: new Array<number>(6).fill(round(ff)) });
    else {
      existing.level = level;
      if (existing.freqs[0] + existing.freqs[1] + existing.freqs[2] + existing.freqs[3] < ff) existing.freqs = new Array<number>(6).fill(round(ff));
    }
    forced.push(id);
  }

  // ---------- FLELex mit Lexique verbinden ----------
  const lemmas: LemmaEntry[] = [];
  const lemmaIndex = new Map<string, number>();
  const notInLexique: string[] = [];

  function pickRows(lemma: string, pos: string): LexRow[] | undefined {
    const m = byLemma.get(lemma);
    if (!m) return undefined;
    for (const p of POS_COMPAT[pos] ?? [pos]) {
      const rows = m.get(p);
      if (rows) return rows;
    }
    // Der Tagger von FLELex ordnet manche Wörter anders ein als Lexique (donc, voilà, zéro):
    // dann die häufigste Lesart nehmen.
    return [...m.values()].sort((a, b) => b[0].freqLemFilms - a[0].freqLemFilms)[0];
  }

  /** Untertitel-Häufigkeit genau dieser Wortart (0, wenn Lexique sie so nicht kennt). */
  function strictFreq(lemma: string, pos: string): number {
    const rows = byLemma.get(lemma)?.get(pos);
    return rows ? rows[0].freqLemFilms : 0;
  }

  for (const entry of fle.values()) {
    const rows = pickRows(entry.lemma, entry.pos);
    const item: LemmaEntry = { id: entry.id, l: entry.lemma, p: entry.pos, ff: 0 };
    if (rows) {
      const lemRow = rows.find((r) => r.islem && r.ortho === entry.lemma) ?? rows.find((r) => r.islem) ?? rows[0];
      item.ff = round(lemRow.freqLemFilms);
      item.ipa = lexiqueToIpa(lemRow.phon);
      if (entry.pos === 'n') {
        const genders = new Set(rows.filter((r) => r.ortho === entry.lemma).map((r) => r.genre).filter(Boolean));
        if (genders.has('m') && genders.has('f')) item.g = 'mf';
        else if (genders.size === 1) item.g = [...genders][0];
        else if (lemRow.genre) item.g = lemRow.genre;
        if (lemRow.ortho === entry.lemma && lemRow.nombre === 'p') item.pl = true;
      }
    } else {
      notInLexique.push(entry.id);
    }
    lemmaIndex.set(entry.id, lemmas.length);
    lemmas.push(item);
  }

  // Strukturwörter, die FLELex nicht (oder unter anderer Wortart) führt, als eigene Einträge
  for (const lemma of STRUCTURE_LEMMAS) {
    const hasAny = [...lemmaIndex.keys()].some((id) => id.startsWith(`${lemma}__`));
    if (hasAny) continue;
    const id = `${lemma}__det`;
    lemmaIndex.set(id, lemmas.length);
    lemmas.push({ id, l: lemma, p: 'det', ff: 0 });
  }

  // ---------- Formen-Tabelle ----------
  /** Form → Indizes der Grundformen */
  const forms = new Map<string, Set<number>>();
  const addForm = (form: string, idx: number) => {
    const key = form.toLowerCase();
    let set = forms.get(key);
    if (!set) forms.set(key, (set = new Set()));
    set.add(idx);
  };
  /** lemme|pos → Lemma-Indizes (über kompatible Wortarten) */
  const idsForLexique = (lemme: string, pos: string): number[] => {
    const out: number[] = [];
    for (const [appPos, compat] of Object.entries(POS_COMPAT)) {
      if (!compat.includes(pos)) continue;
      const idx = lemmaIndex.get(`${lemme}__${appPos}`);
      if (idx !== undefined) out.push(idx);
    }
    return out;
  };
  for (const row of lexRows) {
    if (row.ortho.includes(' ')) continue;
    for (const idx of idsForLexique(row.lemme, row.pos)) addForm(row.ortho, idx);
  }
  // jede Grundform ist auch eine Form
  lemmas.forEach((lem, idx) => addForm(lem.l, idx));
  // Strukturformen (elidierte Formen wie l', j', qu' stehen nicht in Lexique)
  for (const [form, lemma] of Object.entries(STRUCTURE_FORMS)) {
    const idx = [...lemmaIndex.entries()].find(([id]) => id.startsWith(`${lemma}__`))?.[1];
    if (idx !== undefined) addForm(form, idx);
  }

  // ---------- Kartenstapel: Niveau, dann Untertitel-Häufigkeit ----------
  const structure = new Set([...STRUCTURE_LEMMAS, ...Object.keys(STRUCTURE_FORMS)]);
  const CLOSED = new Set(['adv', 'prep', 'conj', 'pro', 'det', 'int', 'num']);
  const NOISE = new Set(['ah', 'oh', 'eh', 'euh', 'hein', 'ben', 'bah', 'hum', 'ouf', 'aïe', 'hé', 'ha', 'hop', 'chut']);
  const lvl = (e: FleEntry) => LEVELS.indexOf(e.level);
  const fleFreq = (e: FleEntry) => e.freqs[0] + e.freqs[1] + e.freqs[2] + e.freqs[3];

  // Je Grundform entscheiden, welche Lesarten eigene Karten werden.
  const groups = new Map<string, FleEntry[]>();
  for (const e of fle.values()) {
    if (structure.has(e.lemma) || NOISE.has(e.lemma)) continue;
    // Fehlt ein Wort in Lexique, ist es meist ein Tagger-Fehler. Ausnahme: zusammengesetzte Alltagswörter (après-midi, d'accord).
    if (notInLexique.includes(e.id) && !(/['-]/.test(e.lemma) && lvl(e) <= 1)) continue;
    let g = groups.get(e.lemma);
    if (!g) groups.set(e.lemma, (g = []));
    g.push(e);
  }
  const chosen: { e: FleEntry; ff: number }[] = [];
  for (const [lemma, group] of groups) {
    const withFreq = group.map((e) => ({ e, sf: strictFreq(lemma, e.pos) }));
    const maxF = Math.max(...withFreq.map((x) => x.sf));
    let keep = withFreq;
    if (group.length > 1) {
      // Lesarten, die Lexique so nicht kennt oder die viel seltener sind, fallen weg (ami als Adjektiv, être als Nomen)
      keep = withFreq.filter((x) => x.sf > 0 && x.sf >= 0.25 * maxF);
      if (keep.length === 0) keep = [withFreq.sort((a, b) => lvl(a.e) - lvl(b.e) || fleFreq(b.e) - fleFreq(a.e))[0]];
      // Funktionswörter: eine Karte je Grundform (après als Präposition, Adverb und Konjunktion)
      const closed = keep.filter((x) => CLOSED.has(x.e.pos));
      if (closed.length > 1) {
        const best = closed.sort((a, b) => lvl(a.e) - lvl(b.e) || b.sf - a.sf || fleFreq(b.e) - fleFreq(a.e))[0];
        keep = keep.filter((x) => !CLOSED.has(x.e.pos) || x === best);
      }
      // Zahlwort oder Ausruf vorhanden: das gleichlautende Nomen ist dieselbe Vokabel (quatre, bonsoir, pardon)
      if (keep.some((x) => x.e.pos === 'num' || x.e.pos === 'int')) {
        const others = keep.filter((x) => x.e.pos !== 'n');
        if (others.length) keep = others;
      }
    }
    for (const x of keep) {
      const any = lemmas[lemmaIndex.get(x.e.id)!].ff;
      chosen.push({ e: x.e, ff: x.sf || any });
    }
  }
  chosen.sort((a, b) => lvl(a.e) - lvl(b.e) || b.ff - a.ff || a.e.id.localeCompare(b.e.id));
  const deck = [
    ...chosen
      .filter((x) => !forced.includes(x.e.id))
      .slice(0, deckSize)
      .map((x) => x.e.id),
    ...forced,
  ];

  // ---------- Konjugationen der Verben im Stapel ----------
  // Quelle ist LEFFF (über das Paket french-verbs-lefff). Die Formangaben in Lexique sind
  // dafür zu fehlerhaft (dort steht etwa „sommes“ als Subjonctif); Lexique dient nur als Gegenprobe.
  const lefff: Record<string, Record<string, (string | null)[]>> = JSON.parse(
    readFileSync(join(ROOT, 'node_modules', 'french-verbs-lefff', 'dist', 'conjugations.json'), 'utf8'),
  );
  const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'];
  const TENSES = ['P', 'I', 'F', 'C', 'S', 'J'] as const;
  const ETRE_VERBS = new Set([
    'aller', 'venir', 'arriver', 'partir', 'entrer', 'sortir', 'monter', 'descendre', 'naître', 'mourir',
    'rester', 'tomber', 'retourner', 'devenir', 'revenir', 'rentrer', 'passer', 'parvenir', 'intervenir', 'décéder',
  ]);
  const verbs = new Set(deck.filter((id) => id.endsWith('__v')).map((id) => id.split('__')[0]));
  for (const v of ['être', 'avoir', 'aller', 'faire', 'pouvoir', 'vouloir', 'devoir', 'savoir']) verbs.add(v);
  type ConjTable = Record<string, (string | null)[] | string>;
  const conjugations: Record<string, ConjTable> = {};
  const noTable: string[] = [];
  const notAttested: string[] = [];
  const clean = (cells: (string | null)[] | undefined) => (cells ?? []).map((c) => (c && c !== 'NA' ? c : null));
  for (const verb of verbs) {
    const src = lefff[verb];
    if (!src) {
      noTable.push(verb);
      continue;
    }
    const table: ConjTable = {};
    for (const t of TENSES) {
      const cells = clean(src[t]);
      if (cells.some(Boolean)) table[t] = cells;
    }
    const imp = clean(src.Y);
    if (imp.some(Boolean)) table.Y = imp;
    if (src.G?.[0]) table.G = src.G[0];
    if (src.K?.[0]) table.K = clean(src.K);
    table.aux = ETRE_VERBS.has(verb) ? 'être' : 'avoir';
    conjugations[verb] = table;
    // Gegenprobe: Präsens und Imparfait sollten in Lexique als Form dieses Verbs vorkommen
    const known = new Set((byLemma.get(verb)?.get('v') ?? []).map((r) => r.ortho));
    for (const t of ['P', 'I'] as const) {
      for (const cell of clean(src[t])) if (cell && !known.has(cell)) notAttested.push(`${verb}:${cell}`);
    }
  }

  // ---------- Schreiben ----------
  mkdirSync(OUT, { recursive: true });
  const fleOut: Record<string, [Level, number[]]> = {};
  for (const e of fle.values()) fleOut[e.id] = [e.level, e.freqs.slice(0, 4).map((v) => round(v, 1))];
  writeFileSync(
    join(OUT, 'flelex.json'),
    JSON.stringify({
      source: 'FLELex (TreeTagger, Beacco-Niveaus), CENTAL UCLouvain, CC BY-NC-SA 4.0',
      note: 'Je Grundform: [Niveau, Häufigkeit pro Million in Lehrwerken A1, A2, B1, B2]',
      levels: fleOut,
    }),
  );

  // Formen nur für Grundformen bis B2 ausliefern, C1/C2 bleiben für die Abdeckungsrechnung in flelex.json
  const keep = new Set<number>();
  lemmas.forEach((lem, idx) => {
    const lvl = fle.get(lem.id)?.level;
    if (!lvl || LEVELS.indexOf(lvl) <= 3) keep.add(idx);
  });
  const remap = new Map<number, number>();
  const lemOut: LemmaEntry[] = [];
  lemmas.forEach((lem, idx) => {
    if (!keep.has(idx)) return;
    remap.set(idx, lemOut.length);
    lemOut.push(lem);
  });
  const formsOut: Record<string, number[]> = {};
  for (const [form, set] of forms) {
    const ids = [...set].filter((i) => keep.has(i)).map((i) => remap.get(i)!);
    if (ids.length) formsOut[form] = ids;
  }
  writeFileSync(
    join(OUT, 'lexique.json'),
    JSON.stringify({
      source: 'Lexique 3.83, lexique.org, CC BY-SA 4.0',
      lemmas: lemOut,
      forms: formsOut,
    }),
  );
  writeFileSync(
    join(OUT, 'conjugations.json'),
    JSON.stringify({
      source: 'LEFFF (Lexique des Formes Fléchies du Français, B. Sagot), LGPL-LR, über french-verbs-lefff',
      note: 'P Präsens, I Imparfait, F Futur, C Conditionnel, S Subjonctif, J Passé simple, Y Imperativ, G Partizip Präsens, K Partizip Perfekt (m, m pl, f, f pl)',
      persons: PERSONS,
      verbs: conjugations,
    }),
  );
  writeFileSync(join(OUT, 'deck.json'), JSON.stringify({ order: deck }, null, 0));

  // ---------- Bericht ----------
  const levelOf = (id: string) => fle.get(id)!.level;
  const perLevel: Record<string, number> = {};
  for (const id of deck) perLevel[levelOf(id)] = (perLevel[levelOf(id)] ?? 0) + 1;

  console.log(`FLELex-Einträge: ${fle.size} (übersprungen: ${skippedOdd})`);
  console.log(`Nicht in Lexique: ${notInLexique.length} → z. B. ${notInLexique.slice(0, 25).join(', ')}`);
  console.log(`Grundformen ausgeliefert: ${lemOut.length}, Formen: ${Object.keys(formsOut).length}`);
  console.log(`Kartenstapel: ${deck.length} →`, perLevel);
  console.log(`Verben mit Tabelle: ${Object.keys(conjugations).length}, ohne Tabelle: ${noTable.join(', ') || '–'}`);
  console.log(`Formen, die Lexique für das Verb nicht kennt: ${notAttested.length} → ${notAttested.slice(0, 20).join(', ')}`);
  const dupes = new Map<string, string[]>();
  for (const id of deck) dupes.set(id.split('__')[0], [...(dupes.get(id.split('__')[0]) ?? []), id]);
  console.log(`Grundformen mit mehreren Karten: ${[...dupes.values()].filter((a) => a.length > 1).map((a) => a.join('+')).join(' ')}`);
  console.log(`Erste 60: ${deck.slice(0, 60).map((id) => id.replace('__', '/')).join(' ')}`);
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
