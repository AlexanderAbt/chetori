import { dateOfDay } from '@/src/core/time';
import type { Card, Direction, Rating, Review, SentenceCard, Word } from '@/src/core/types';
import type { Outcome } from '@/src/core/vocab/machine';
import type { WordStatus } from '@/src/core/vocab/stats';

/** Abstand bis zur nächsten Abfrage, kurz für die Bewertungsknöpfe. */
export function formatInterval(days: number): string {
  if (days <= 0) return 'gleich';
  if (days === 1) return '1 Tag';
  if (days < 30) return `${days} Tage`;
  if (days < 365) return `${Math.round(days / 30)} Mon.`;
  return `${(days / 365).toFixed(1).replace('.', ',')} J.`;
}

/** Wann eine Karte nach einer Bewertung wiederkommt, kurz für den Text unter dem Knopf. */
export function outcomeLabel(outcome: Outcome): string {
  if ('minutes' in outcome) return outcome.minutes < 1 ? 'gleich' : `${outcome.minutes} Min.`;
  const d = outcome.days;
  if (d >= 14 && d < 30 && d % 7 === 0) return `${d / 7} Wochen`;
  return formatInterval(Math.max(1, d));
}

export const germanOf = (word: Word): string => word.de.join(', ');

export const GENDER_LABEL: Record<string, string> = { m: 'männlich', f: 'weiblich', mf: 'männlich und weiblich' };

export const POS_LABEL: Record<string, string> = {
  n: 'Nomen',
  v: 'Verb',
  adj: 'Adjektiv',
  adv: 'Adverb',
  prep: 'Präposition',
  conj: 'Konjunktion',
  pro: 'Pronomen',
  det: 'Begleiter',
  int: 'Ausruf',
  num: 'Zahlwort',
  x: 'Eigenes Wort',
};

export const STATUS_LABEL: Record<WordStatus, string> = { neu: 'neu', lernend: 'lernend', sicher: 'sicher' };
export const STATUS_TONE: Record<WordStatus, 'muted' | 'warn' | 'success'> = { neu: 'muted', lernend: 'warn', sicher: 'success' };

export function minutesLabel(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} Min.`;
  return m % 60 === 0 ? `${m / 60} Std.` : `${Math.floor(m / 60)} Std. ${m % 60} Min.`;
}

/** Lernzeit kurz für eine Kachel: „44 Min.“ oder ab einer Stunde „3,7 Std.“. */
export function hoursLabel(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} Min.` : `${(m / 60).toFixed(1).replace('.', ',').replace(/,0$/, '')} Std.`;
}

export const wordsLabel = (n: number): string => (n === 1 ? '1 Wort' : `${n} Wörter`);

export const cardsLabel = (n: number): string => (n === 1 ? '1 Karte' : `${n} Karten`);

/** Geschätzte Dauer einer Sitzung in Minuten: Karteikarte 8 s, Eintippen 12 s, neues Wort zwei Ansichten. */
export function sessionMinutes(open: { flash: number; typed: number; fresh: number }): number {
  return Math.max(1, Math.round((open.flash * 8 + open.typed * 12 + open.fresh * 20) / 60));
}

export const percentLabel = (rate: number): string => `${Math.round(rate * 100)} %`;

/** Die beiden Stapel eines Worts. */
export const DIRECTION_LABEL: Record<Direction, string> = { 'fr-de': 'Karteikarte', 'de-fr': 'Eintippen' };

export const MODE_LABEL: Record<Review['mode'], string> = { learn: 'Lernschritt', test: 'erstes Eintippen', review: 'Wiederholung', known: 'Kenn ich schon', cram: 'Extra-Üben' };

export const RATING_TONE: Record<Rating, 'danger' | 'warn' | 'success' | 'info'> = { 1: 'danger', 2: 'warn', 3: 'success', 4: 'info' };

export const SOURCE_LABEL: Record<SentenceCard['source'], string> = { bilanz: 'Bilanz-Test', exercise: 'Übung', writing: 'Schreiben', conversation: 'Gespräch' };

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

/** „Mo., 3. Dez.“ */
export function dayLabel(day: number): string {
  return dateOfDay(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Stufe einer Karte in Worten. */
export function stageLabel(card: Card | undefined): string {
  if (!card) return 'noch nicht gelernt';
  const typed = card.direction === 'de-fr';
  if (card.stage === 2) return typed ? (card.step === 0 ? 'beginnt, wenn die Karteikarte gelernt ist' : 'wird noch einmal getippt') : 'Lernschritte';
  if (card.stage === 3) return 'erstes Eintippen';
  return 'Langzeitphase';
}

/** Fälligkeit als ganzer Satzteil: „heute“, „morgen“, „in 5 Tagen“, „in 3 Monaten“. */
export function dueLabel(dueDay: number, today: number): string {
  const d = dueDay - today;
  if (d <= 0) return 'heute';
  if (d === 1) return 'morgen';
  if (d === 2) return 'übermorgen';
  if (d < 30) return `in ${d} Tagen`;
  if (d < 365) {
    const m = Math.round(d / 30);
    return m === 1 ? 'in einem Monat' : `in ${m} Monaten`;
  }
  return `in ${(d / 365).toFixed(1).replace('.', ',')} Jahren`;
}

/** Wann die Karte wieder drankommt, in Worten. */
export function cardDueLabel(card: Card, today: number): string {
  if (card.stage === 2) return card.step === 0 ? 'am Tag nach der Karteikarte' : 'in der nächsten Sitzung';
  const due = Math.max(card.dueDay, card.buriedUntil ?? 0);
  return due - today > 2 && due - today < 30 ? `${dueLabel(due, today)} (${dayLabel(due)})` : dueLabel(due, today);
}
