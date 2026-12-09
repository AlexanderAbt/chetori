/**
 * Wortsuche über Französisch und Deutsch. Groß/Klein, Akzente und Artikel spielen keine Rolle;
 * genaue Treffer und Wortanfänge stehen vorn, danach die Lernreihenfolge.
 */
import { useMemo } from 'react';
import { WORDS } from '@/src/content/pack';
import { stripAccents } from '@/src/core/text';
import type { Word } from '@/src/core/types';
import { useApp } from '@/src/state/store';

export type IndexedWord = {
  word: Word;
  /** alle Formen ohne Artikel, vereinheitlicht */
  keys: string[];
  /** alles in einem Text, für „enthält“ */
  all: string;
};

const FR_ARTICLE = /^(le |la |les |l'|un |une |des |se |s')/;
const DE_ARTICLE = /^(der |die |das |den |ein |eine |einen |sich )/;

export function normalizeQuery(text: string): string {
  return stripAccents(text.toLowerCase())
    .replace(/[’ʼ`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function indexWord(word: Word): IndexedWord {
  const fr = [word.fr, word.lemma, word.fem, ...(word.alt ?? [])].filter((s): s is string => !!s).map(normalizeQuery);
  const de = word.de.map(normalizeQuery);
  const keys = [...fr, ...fr.map((s) => s.replace(FR_ARTICLE, '')), ...de, ...de.map((s) => s.replace(DE_ARTICLE, ''))];
  return { word, keys: [...new Set(keys)], all: [...fr, ...de].join(' | ') };
}

/** 0 genau, 1 Wortanfang, 2 enthalten, -1 kein Treffer */
export function matchScore(entry: IndexedWord, query: string): number {
  if (!query) return 2;
  let best = -1;
  for (const k of entry.keys) {
    if (k === query) return 0;
    if (k.startsWith(query)) best = 1;
  }
  if (best === 1) return 1;
  return entry.all.includes(query) ? 2 : -1;
}

/** Treffer sortiert: genaue zuerst, dann Wortanfang, dann enthalten, innerhalb nach Häufigkeit. */
export function searchWords(index: readonly IndexedWord[], rawQuery: string, filter?: (word: Word) => boolean): Word[] {
  const query = normalizeQuery(rawQuery);
  const hits: { word: Word; score: number }[] = [];
  for (const entry of index) {
    if (filter && !filter(entry.word)) continue;
    const score = matchScore(entry, query);
    if (score >= 0) hits.push({ word: entry.word, score });
  }
  if (query) hits.sort((a, b) => a.score - b.score || a.word.rank - b.word.rank);
  return hits.map((h) => h.word);
}

const PACK_INDEX = WORDS.map(indexWord);

/** Alle Wörter: der Stapel und die eigenen, mit Suchindex. */
export function useWordIndex(): { words: Word[]; index: IndexedWord[] } {
  const custom = useApp((s) => s.customWords);
  return useMemo(() => {
    const own = [...custom.values()].sort((a, b) => a.rank - b.rank);
    return { words: [...WORDS, ...own], index: [...PACK_INDEX, ...own.map(indexWord)] };
  }, [custom]);
}
