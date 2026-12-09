/**
 * Gemeinsame Grundlage der Inhalts-Werkzeuge: Lexikon, fertige Wortliste mit Plätzen,
 * Wortschatz-Prüfung für Sätze.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Lexicon, normalizeFrench, type LexiqueData, type Token } from '../../src/core/lexicon/lexicon';
import { STRUCTURE_DE, STRUCTURE_FORMS } from '../../src/core/lexicon/structure';
import { GAP_RE, type Exercise, type Level, type WordSource } from '../../src/content/schema';
import type { Piece } from '../../src/content/types';

export const ROOT = join(__dirname, '..', '..');
export const CONTENT = join(ROOT, 'content');
/** Obergrenze des Stapels. Gebraucht werden alle fertigen Wörter (rund 2.090). */
export const DECK_SIZE = 2100;

export const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

export type DeckWord = WordSource & { lemma: string; pos: string; level: Level; rank: number; ipa?: string };

export type Pack = {
  lexicon: Lexicon;
  /** fertige Wortliste in Lernreihenfolge */
  words: DeckWord[];
  byId: Map<string, DeckWord>;
  flelex: Record<string, [Level, number[]]>;
};

let cached: Pack | undefined;

/** Korrektur an einem Wort-Stapel: { id, set?: {Feld: Wert}, unset?: [Feld], reason? } */
export type WordPatch = { id: string; set?: Record<string, unknown>; unset?: string[]; reason?: string };

export const PATCH_DIR = join(CONTENT, 'words', 'patches');

/**
 * Korrektur-Dateien in der Reihenfolge, in der sie gelten: nach Namen ohne „.json“ sortiert,
 * damit „review-01“ vor „review-01-b“ kommt. Spätere Dateien überschreiben frühere.
 */
export function patchFiles(): string[] {
  if (!existsSync(PATCH_DIR)) return [];
  const stem = (f: string) => f.replace(/\.json$/, '');
  return readdirSync(PATCH_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort((a, b) => (stem(a) < stem(b) ? -1 : stem(a) > stem(b) ? 1 : 0))
    .map((f) => join(PATCH_DIR, f));
}

/**
 * Wendet alle Korrektur-Dateien auf die Wörter an (in der Reihenfolge von `patchFiles`).
 * Ältere Korrekturen stehen schon in den Stapeln (tools/words/patch.ts), dort ändert das nichts;
 * neue Korrekturen gelten so, ohne die Stapel anzufassen. Gibt unbekannte IDs zurück.
 */
export function applyPatches(source: Map<string, WordSource>): string[] {
  const unknown: string[] = [];
  for (const file of patchFiles()) {
    for (const p of readJson<WordPatch[]>(file)) {
      const w = source.get(p.id) as Record<string, unknown> | undefined;
      if (!w) {
        unknown.push(p.id);
        continue;
      }
      const next: Record<string, unknown> = { ...w, ...(p.set ?? {}) };
      for (const k of p.unset ?? []) delete next[k];
      source.set(p.id, next as WordSource);
    }
  }
  return unknown;
}

/** Lädt Lexikon und Wortliste in Lernreihenfolge (mit allen Korrekturen). Übersprungene Einträge fallen weg. */
export function loadPack(): Pack {
  if (cached) return cached;
  const lexique = readJson<LexiqueData>(join(CONTENT, 'lexicon', 'lexique.json'));
  const flelex = readJson<{ levels: Record<string, [Level, number[]]> }>(join(CONTENT, 'lexicon', 'flelex.json')).levels;
  const deck = readJson<{ order: string[] }>(join(CONTENT, 'lexicon', 'order.json')).order;
  const lexicon = new Lexicon(lexique);
  const source = new Map<string, WordSource>();
  const dir = join(CONTENT, 'words');
  for (const file of readdirSync(dir).filter((f) => /^batch-\d+\.json$/.test(f))) {
    for (const w of readJson<WordSource[]>(join(dir, file))) source.set(w.id, w);
  }
  applyPatches(source);
  const words: DeckWord[] = [];
  for (const id of deck) {
    const w = source.get(id);
    if (!w || w.skip) continue;
    if (words.length >= DECK_SIZE) break;
    const [lemma, pos] = id.split('__');
    words.push({ ...w, lemma, pos, level: flelex[id]?.[0] ?? 'A1', rank: words.length, ipa: lexicon.get(id)?.ipa });
  }
  // Anzeigeformen, weibliche Formen und Varianten, die Lexique nicht kennt, nachtragen
  for (const w of words) {
    for (const form of [w.fr, w.fem, ...(w.alt ?? [])]) {
      if (!form) continue;
      const bare = bareForm(form);
      if (!bare.includes(' ') && !lexicon.lemmaIdsOf(bare).includes(w.id)) lexicon.addForm(bare, w.id);
    }
  }
  // Formen, die Lexique als eigene Grundform führt, die aber zu einem Wort des Stapels gehören
  const byLemma = new Map(words.map((w) => [w.lemma, w.id]));
  for (const [form, lemma] of [['quelques', 'quelque'], ['quelques-uns', 'quelqu\'un'], ['toutes', 'tout'], ['tous', 'tout'], ['nouvel', 'nouveau'], ['bel', 'beau'], ['vieil', 'vieux'], ['vingts', 'vingt'], ['cents', 'cent']]) {
    const id = byLemma.get(lemma);
    if (id) lexicon.addForm(form, id);
  }
  cached = { lexicon, words, byId: new Map(words.map((w) => [w.id, w])), flelex };
  return cached;
}

/** „la maison“ → „maison“, „s'asseoir“ → „asseoir“ */
export function bareForm(fr: string): string {
  return normalizeFrench(fr)
    .replace(/^(le |la |les |l')/, '')
    .replace(/^(se |s')/, '');
}

export type VocabIssue = { word: string; reason: 'unbekannt' | 'zu spät'; rank?: number };

/**
 * Prüft, ob ein Satz mit dem erlaubten Wortschatz auskommt. Frei sind Strukturwörter,
 * Eigennamen und Zahlen. Bei mehrdeutigen Formen reicht es, wenn eine Lesart erlaubt ist.
 */
export function vocabIssues(pack: Pack, text: string, rankLimit: number, extra: ReadonlySet<string> = new Set()): VocabIssue[] {
  const out: VocabIssue[] = [];
  for (const t of pack.lexicon.words(text)) {
    if (t.structure) continue;
    const ranks = deckRanks(pack, t, extra);
    if (ranks.length === 0) out.push({ word: t.text, reason: 'unbekannt' });
    else if (Math.min(...ranks) >= rankLimit) out.push({ word: t.text, reason: 'zu spät', rank: Math.min(...ranks) });
  }
  return out;
}

function deckRanks(pack: Pack, t: Token, extra: ReadonlySet<string>): number[] {
  const ranks: number[] = [];
  for (const id of t.lemmaIds) {
    if (extra.has(id)) ranks.push(-1);
    const w = pack.byId.get(id);
    if (w) ranks.push(w.rank);
  }
  return ranks;
}

/** Wörter des Stapels, die ein Satz braucht (je Wortform die früheste Lesart). */
export function requiredWords(pack: Pack, text: string): string[] {
  const ids = new Set<string>();
  for (const t of pack.lexicon.words(text)) {
    if (t.structure) continue;
    let best: DeckWord | undefined;
    for (const id of t.lemmaIds) {
      const w = pack.byId.get(id);
      if (w && (!best || w.rank < best.rank)) best = w;
    }
    if (best) ids.add(best.id);
  }
  return [...ids];
}

/**
 * Zerlegt eine Zeile in antippbare Stücke (Format `PackedLine.tok`). Ein Stück ist entweder reiner
 * Text (Satzzeichen, Leerraum, Eigennamen) oder [Wort, Wort-ID] bzw. [Wort, '', Bedeutung] für
 * Strukturwörter und Wörter außerhalb des Stapels.
 * `prefer`: Wort-ID, die bei mehrdeutigen Formen gewinnt (Beispielsatz einer Karte: „suis“ in
 * „Je suis Paul.“ zeigt auf suivre, wenn die Karte suivre ist, sonst auf être).
 */
export function pieces(pack: Pack, fr: string, gloss: Record<string, string> = {}, prefer?: string): Piece[] {
  const norm = (s: string) => s.toLowerCase().replace(/[’ʼ`]/g, "'");
  const glossary = new Map(Object.entries(gloss).map(([k, v]) => [norm(k), v]));
  const out: Piece[] = [];
  const push = (text: string) => {
    const last = out[out.length - 1];
    if (typeof last === 'string') out[out.length - 1] = last + text;
    else out.push(text);
  };
  for (const t of pack.lexicon.tokenize(fr)) {
    // großgeschriebenes Kartenwort mitten im Satz („Dieu“, „l'État“) gilt sonst als Eigenname
    const preferred = prefer && t.kind === 'proper' && pack.lexicon.lemmaIdsOf(t.text.toLowerCase()).includes(prefer);
    if (t.kind !== 'word' && !preferred) {
      push(t.text);
      continue;
    }
    if (prefer && (preferred || t.lemmaIds.includes(prefer)) && pack.byId.has(prefer)) {
      out.push([t.text, prefer]);
      continue;
    }
    const lower = norm(t.text);
    const structure = STRUCTURE_FORMS[lower];
    if (structure) {
      out.push([t.text, '', STRUCTURE_DE[structure] ?? '']);
      continue;
    }
    let best: DeckWord | undefined;
    for (const id of t.lemmaIds) {
      const w = pack.byId.get(id);
      if (w && (!best || w.rank < best.rank)) best = w;
    }
    if (best) {
      out.push([t.text, best.id]);
      continue;
    }
    const lemmas = t.lemmaIds.map((id) => norm(id.split('__')[0]));
    const de = glossary.get(lower) ?? lemmas.map((l) => glossary.get(l)).find((x) => x !== undefined);
    if (de) out.push([t.text, '', de]);
    else push(t.text);
  }
  return out;
}

/** Lücken durch die erste Lösung ersetzen: „Je {suis|…} là.“ → „Je suis là.“ */
export function fillGaps(text: string): string {
  return text.replace(GAP_RE, (_, inner: string) => inner.split('|')[0]);
}

/** Der französische Text einer Übung, wie er richtig gelöst aussieht. */
export function exerciseText(ex: Exercise): string[] {
  switch (ex.type) {
    case 'cloze':
    case 'bank':
      return [fillGaps(ex.fr)];
    case 'transform':
      return [ex.from, ...ex.answers];
    case 'build':
      return [ex.answer, ...(ex.alt ?? [])];
    case 'translate':
      return ex.answers;
    case 'recognize':
      return [ex.fr];
    case 'dialog':
      return ex.lines.map((l) => fillGaps(l.fr));
    case 'error':
      return [ex.fr.replace(ex.wrong, ex.fix)];
  }
}

export function listFiles(dir: string, pattern: RegExp): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => pattern.test(f))
    .sort()
    .map((f) => join(dir, f));
}
