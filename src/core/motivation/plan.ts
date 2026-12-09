/**
 * Tagesvorschlag für „Heute“. Feste Anteile für Vokabeln, Grammatik oder Hören gibt es nicht:
 * Der Vorschlag ergibt sich aus dem, was gerade möglich ist, in dieser Reihenfolge:
 *
 *   1. fällige Wiederholungen
 *   2. neue Wörter bis zum eingestellten Tageswert
 *   3. der nächste Schritt der aktuellen Einheit
 *   4. ein Text oder Dialog, sofern einer die Abdeckungsregel erfüllt
 *   5. ein Gespräch oder eine Schreibaufgabe, sobald freigeschaltet
 *
 * Es ist ein Vorschlag, keine Pflicht.
 */
import type { Level } from '../../content/schema';
import type { PackedText, PackedUnit } from '../../content/types';
import { currentUnit, nextStep, wordsToLearn, type Step } from '../grammar/unlock';
import type { TextProgress, UnitProgress } from '../types';
import { pickText } from './progress';

export type SpeakKind = 'pronounce' | 'minidialog' | 'roleplay' | 'monolog' | 'writing';

/** Aufgabe aus „Sprechen & Schreiben“, die für den Vorschlag in Frage kommt. */
export type SpeakTask = { kind: Exclude<SpeakKind, 'pronounce'>; id: string; level: Level };

export type Suggestion =
  | { kind: 'reviews'; count: number; done: boolean }
  | { kind: 'new'; count: number; done: boolean }
  | { kind: 'unit'; unitId: string; step: Step; /** Wörter, die für die Übungen noch fehlen */ missing: string[]; done: boolean }
  | { kind: 'text'; textId: string; repeat: boolean; done: boolean }
  | { kind: 'speak'; type: SpeakKind; id?: string; done: boolean };

export type PlanInput = {
  day: number;
  /** jetzt fällige Karten (Lernphase, Tests, Wiederholungen) */
  due: number;
  /** heute schon abgefragte Karten */
  reviewsToday: number;
  /** neue Wörter, die heute noch bis zum Tageswert fehlen (höchstens so viele, wie es noch gibt) */
  newLeft: number;
  /** heute schon eingeführte Wörter */
  newToday: number;
  known: ReadonlySet<string>;
  units: readonly PackedUnit[];
  unitProgress: ReadonlyMap<string, UnitProgress>;
  /** heute schon an einer Einheit gearbeitet */
  grammarToday: boolean;
  texts: readonly PackedText[];
  textProgress: ReadonlyMap<string, TextProgress>;
  speakTasks: readonly SpeakTask[];
  /** schon gemachte Aufgaben aus „Sprechen & Schreiben“ */
  speakDone: ReadonlySet<string>;
  unlocked: Record<Level, boolean>;
  /** heute schon gesprochen oder geschrieben */
  speakToday: boolean;
};

/** Ab so vielen bekannten Wörtern schlägt „Heute“ das Nachsprechen vor … */
export const PRONOUNCE_FROM = 30;
/** … und ab so vielen die ersten Mini-Dialoge und Schreibaufgaben. */
export const SPEAK_FROM = 150;

/**
 * Aufgabe zum Sprechen oder Schreiben: an geraden Tagen Sprechen, an ungeraden Schreiben, jeweils
 * die erste noch nicht gemachte Aufgabe eines freigeschalteten Niveaus. Ist in der gewünschten
 * Art nichts mehr offen, kommt die andere dran.
 */
export function pickSpeak(input: Pick<PlanInput, 'day' | 'known' | 'speakTasks' | 'speakDone' | 'unlocked'>): { type: SpeakKind; id?: string } | undefined {
  if (input.known.size < PRONOUNCE_FROM) return undefined;
  if (input.known.size < SPEAK_FROM) return { type: 'pronounce' };
  const open = input.speakTasks.filter((t) => input.unlocked[t.level] && !input.speakDone.has(t.id));
  const writing = open.filter((t) => t.kind === 'writing');
  const speaking = open.filter((t) => t.kind !== 'writing');
  const order = input.day % 2 === 0 ? [speaking, writing] : [writing, speaking];
  const task = order[0][0] ?? order[1][0];
  return task ? { type: task.kind, id: task.id } : { type: 'pronounce' };
}

export function todayPlan(input: PlanInput): Suggestion[] {
  const plan: Suggestion[] = [];

  if (input.due > 0) plan.push({ kind: 'reviews', count: input.due, done: false });
  else if (input.reviewsToday > 0) plan.push({ kind: 'reviews', count: 0, done: true });

  if (input.newLeft > 0) plan.push({ kind: 'new', count: input.newLeft, done: false });
  else if (input.newToday > 0) plan.push({ kind: 'new', count: 0, done: true });

  const unit = currentUnit(input.units, input.unitProgress);
  if (unit) {
    const step = nextStep(input.unitProgress.get(unit.id));
    plan.push({ kind: 'unit', unitId: unit.id, step, missing: wordsToLearn(unit, input.known), done: input.grammarToday });
  }

  const readToday = [...input.textProgress.values()].find((p) => p.days.includes(input.day));
  const text = pickText(input.texts, input.known, input.textProgress, input.day);
  if (readToday) plan.push({ kind: 'text', textId: readToday.textId, repeat: readToday.days.length > 1, done: true });
  else if (text) plan.push({ kind: 'text', textId: text.text.id, repeat: text.repeat, done: false });

  const speak = pickSpeak(input);
  if (speak) plan.push({ kind: 'speak', ...speak, done: input.speakToday });

  return plan;
}

/** Der Schritt, der als Nächstes dran ist: der erste offene Vorschlag. */
export function nextSuggestion(plan: readonly Suggestion[]): Suggestion | undefined {
  return plan.find((s) => !s.done);
}
