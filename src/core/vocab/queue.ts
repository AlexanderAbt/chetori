/**
 * Was heute dran ist, getrennt nach den beiden Stapeln: Karteikarten und Eintippen.
 */
import type { Card, Word } from '../types';
import { isFlash } from './machine';

export type Due = {
  /** Karteikarten in den Lernschritten (auch nach dem Schließen der App) */
  flashLearning: Card[];
  /** Karteikarten, die heute fällig sind */
  flashDue: Card[];
  /** Eintipp-Karten, die in der Sitzung noch einmal getippt werden */
  typeLearning: Card[];
  /** Eintipp-Karten, die heute fällig sind (erstes Eintippen und Langzeitphase) */
  typeDue: Card[];
  /** wegen der Geschwisterregel auf morgen verschoben */
  deferred: Card[];
};

/** Karten je Stapel, die heute noch offen sind. */
export const flashCount = (due: Due): number => due.flashLearning.length + due.flashDue.length;
export const typeCount = (due: Due): number => due.typeLearning.length + due.typeDue.length;
export const dueCount = (due: Due): number => flashCount(due) + typeCount(due);
/** Karten, die nach Zeitplan fällig sind (ohne Lernschritte). Grundlage für das Tagesziel. */
export const scheduledCount = (due: Due): number => due.flashDue.length + due.typeDue.length;

/** Kleine, stabile Streuung, damit die Reihenfolge nicht jeden Tag gleich ist. */
function scatter(id: string, day: number): number {
  let h = 2166136261 ^ day;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** Die andere Karte desselben Worts (Satzkarten haben keine). */
export function siblingOf(card: Card, cards: ReadonlyMap<string, Card>): Card | undefined {
  if (card.kind !== 'word') return undefined;
  return cards.get(`${card.itemId}|${card.direction === 'fr-de' ? 'de-fr' : 'fr-de'}`);
}

/** Karte ist gerade in den Lernschritten einer Sitzung (eine wartende Eintipp-Karte zählt nicht). */
const inSteps = (card: Card): boolean => card.stage === 2 && card.step > 0 && !card.learned;

export function dueToday(cards: ReadonlyMap<string, Card>, day: number): Due {
  const flashLearning: Card[] = [];
  const typeLearning: Card[] = [];
  const candidates: Card[] = [];
  const deferred: Card[] = [];
  for (const card of cards.values()) {
    if (card.stage === 2) {
      if (inSteps(card)) (isFlash(card) ? flashLearning : typeLearning).push(card);
      continue;
    }
    if (card.dueDay > day || (card.buriedUntil !== undefined && card.buriedUntil > day)) continue;
    candidates.push(card);
  }
  // Geschwisterregel: Karteikarte und Eintippen desselben Worts nie am selben Tag
  const byItem = new Map<string, Card[]>();
  for (const card of candidates) {
    const list = byItem.get(card.itemId);
    if (list) list.push(card);
    else byItem.set(card.itemId, [card]);
  }
  const flashDue: Card[] = [];
  const typeDue: Card[] = [];
  for (const group of byItem.values()) {
    group.sort((a, b) => a.stage - b.stage || a.dueDay - b.dueDay || (a.direction === 'de-fr' ? -1 : 1));
    const [first, ...rest] = group;
    const sibling = siblingOf(first, cards);
    const siblingBusy = sibling !== undefined && (sibling.lastDay === day || inSteps(sibling));
    if (siblingBusy) {
      deferred.push(...group);
      continue;
    }
    (isFlash(first) ? flashDue : typeDue).push(first);
    deferred.push(...rest);
  }
  const order = (a: Card, b: Card) => a.dueDay - b.dueDay || scatter(a.id, day) - scatter(b.id, day);
  const steps = (a: Card, b: Card) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id);
  return { flashLearning: flashLearning.sort(steps), flashDue: flashDue.sort(order), typeLearning: typeLearning.sort(steps), typeDue: typeDue.sort(order), deferred };
}

/** Zahl der Wörter, die heute in die Lernphase gekommen sind (zählt gegen „neue Wörter pro Tag“). */
export function newWordsOn(cards: ReadonlyMap<string, Card>, day: number): number {
  let n = 0;
  for (const card of cards.values()) if (card.kind === 'word' && card.direction === 'fr-de' && card.introDay === day) n++;
  return n;
}

/**
 * Die nächsten neuen Wörter: zuerst vorgemerkte (aus einer Einheit, einem Text, einer eigenen Liste),
 * dann der Stapel in Lernreihenfolge.
 */
export function pickNewWords(words: readonly Word[], cards: ReadonlyMap<string, Card>, count: number, priority: readonly string[] = []): string[] {
  const out: string[] = [];
  const has = (id: string) => cards.has(`${id}|fr-de`) || cards.has(`${id}|de-fr`);
  const known = new Set(words.map((w) => w.id));
  for (const id of priority) {
    if (out.length >= count) return out;
    if (known.has(id) && !has(id) && !out.includes(id)) out.push(id);
  }
  for (const w of words) {
    if (out.length >= count) break;
    if (!has(w.id) && !out.includes(w.id)) out.push(w.id);
  }
  return out;
}
