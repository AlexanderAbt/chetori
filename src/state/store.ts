/**
 * Der gemeinsame Lernstand. Jeder Bereich der App liest ihn hier und meldet Ergebnisse über die
 * Funktionen in diesem Modul zurück. Im Arbeitsspeicher liegt der Stand des aktiven Profils,
 * jede Änderung wird zugleich in den Gerätespeicher geschrieben.
 */
import { create } from 'zustand';
import { WORDS, WORD_BY_ID } from '../content/pack';
import { createScheduler, type Scheduler } from '../core/fsrs';
import { combineDayLogs, emptyDayLog, updateDayLog, type Area } from '../core/motivation/goal';
import { dayOf, newId } from '../core/time';
import {
  DEFAULT_SETTINGS,
  type Card,
  type Conversation,
  type DayLog,
  type ExerciseResult,
  type Profile,
  type Rating,
  type Review,
  type SentenceCard,
  type Settings,
  type TextProgress,
  type UnitProgress,
  type Word,
  type WordList,
  type Writing,
} from '../core/types';
import { answer, canMarkKnown, cardId, createSentenceCard, introduceWord, markKnown, migrateCards, reviewOf, startWord, type Ctx, type Requeue } from '../core/vocab/machine';
import { dueToday, scheduledCount, siblingOf } from '../core/vocab/queue';
import type { Driver } from '../data/driver';
import { openDriver } from '../data/platform';
import { DEVICE_PROFILE, Repo, emptySnapshot, settingsOf, snapshotOf, type Activity, type ExamResult, type Snapshot } from '../data/repo';

export type Data = {
  cards: Map<string, Card>;
  reviews: Review[];
  sentences: Map<string, SentenceCard>;
  lists: WordList[];
  results: ExerciseResult[];
  units: Map<string, UnitProgress>;
  texts: Map<string, TextProgress>;
  conversations: Conversation[];
  writings: Writing[];
  /** Tagesprotokolle aller Geräte */
  dayLogs: DayLog[];
  /** je Tag zusammengezählt */
  days: Map<number, DayLog>;
  customWords: Map<string, Word>;
  exams: ExamResult[];
  activities: Activity[];
  settings: Settings;
  /** vorgemerkte Wörter: kommen als nächste neue Wörter dran (aus einer Einheit, einem Text, einer Liste) */
  priority: string[];
  /** eigene FSRS-Parameter aus der Anpassung an die eigenen Daten, sonst null (Standardwerte) */
  fsrsWeights: number[] | null;
};

export type AppState = Data & {
  status: 'loading' | 'ready';
  profiles: Profile[];
  profile: Profile | null;
  deviceId: string;
  /** Verschiebung der Uhr in Millisekunden (Entwickler-Menü: „einen Tag weiter“) */
  clockOffset: number;
};

function dataOf(snapshot: Snapshot): Data {
  const days = new Map<number, DayLog>();
  const byDay = new Map<number, DayLog[]>();
  for (const l of snapshot.days) byDay.set(l.day, [...(byDay.get(l.day) ?? []), l]);
  for (const [day, logs] of byDay) days.set(day, combineDayLogs(logs)!);
  const priority = snapshot.kv.find((k) => k.id === 'priority')?.value;
  const weights = snapshot.kv.find((k) => k.id === 'fsrs')?.value;
  return {
    cards: new Map(snapshot.cards.map((c) => [c.id, c])),
    reviews: [...snapshot.reviews].sort((a, b) => a.at - b.at),
    sentences: new Map(snapshot.sentences.map((s) => [s.id, s])),
    lists: [...snapshot.lists].sort((a, b) => a.createdAt - b.createdAt),
    results: [...snapshot.results].sort((a, b) => a.at - b.at),
    units: new Map(snapshot.units.map((u) => [u.unitId, u])),
    texts: new Map(snapshot.texts.map((t) => [t.textId, t])),
    conversations: [...snapshot.conversations].sort((a, b) => a.startedAt - b.startedAt),
    writings: [...snapshot.writings].sort((a, b) => a.at - b.at),
    dayLogs: snapshot.days,
    days,
    customWords: new Map(snapshot.words.map((w) => [w.id, w])),
    exams: [...snapshot.exams].sort((a, b) => a.at - b.at),
    activities: [...snapshot.activities].sort((a, b) => a.at - b.at),
    settings: settingsOf(snapshot, DEFAULT_SETTINGS),
    priority: Array.isArray(priority) ? (priority as string[]) : [],
    fsrsWeights: Array.isArray(weights) && weights.length >= 19 && weights.every((w) => typeof w === 'number' && Number.isFinite(w)) ? (weights as number[]) : null,
  };
}

/** Lernstand übernehmen und den Planer auf dessen Parameter stellen. */
function loaded(snapshot: Snapshot): Data {
  const data = dataOf(snapshot);
  scheduler = createScheduler(data.fsrsWeights ? { weights: data.fsrsWeights } : {});
  return data;
}

export const useApp = create<AppState>(() => ({
  status: 'loading',
  profiles: [],
  profile: null,
  deviceId: '',
  clockOffset: 0,
  ...dataOf(emptySnapshot()),
}));

const get = useApp.getState;
const set = useApp.setState;

let driver: Driver | null = null;
let device: Repo | null = null;
let repo: Repo | null = null;
let scheduler: Scheduler = createScheduler();
const listeners = new Set<() => void>();

/** Der Abgleich hängt sich hier ein: wird nach jedem Schreiben in den Gerätespeicher gerufen. */
export function onPersist(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getRepo = () => repo;
export const getDriver = () => driver;
export const getScheduler = () => scheduler;

// ---------- Uhr ----------

export const now = () => Date.now() + get().clockOffset;
export const today = () => dayOf(now());
const ctx = (): Ctx => ({ now: now(), day: today(), scheduler });

export function setClockOffset(ms: number): void {
  set({ clockOffset: ms });
  device?.put('kv', [{ id: 'clock', value: ms }]);
  void device?.flush();
}

// ---------- Start und Profile ----------

/** Für Tests: Speicher von außen vorgeben. */
export async function init(custom?: Driver): Promise<void> {
  driver = custom ?? (await openDriver());
  device = new Repo(driver, DEVICE_PROFILE);
  const snap = snapshotOf(await driver.load(DEVICE_PROFILE));
  const kv = new Map(snap.kv.map((k) => [k.id, k.value]));
  deviceValues.clear();
  for (const [key, value] of kv) deviceValues.set(key, value);
  let deviceId = kv.get('device') as string | undefined;
  if (!deviceId) {
    deviceId = newId('g');
    device.put('kv', [{ id: 'device', value: deviceId }]);
  }
  const profiles = (kv.get('profiles') as Profile[] | undefined) ?? [];
  const active = kv.get('active') as string | undefined;
  set({ profiles, deviceId, clockOffset: (kv.get('clock') as number | undefined) ?? 0 });
  const profile = profiles.find((p) => p.id === active);
  if (profile) await openProfile(profile);
  set({ status: 'ready' });
}

async function openProfile(profile: Profile): Promise<void> {
  await repo?.flush();
  repo = new Repo(driver!, profile.id);
  repo.onWrite = () => listeners.forEach((l) => l());
  const snapshot = await repo.load();
  set({ profile, ...loaded(snapshot) });
  upgradeCards(snapshot);
}

function saveProfiles(profiles: Profile[]): void {
  set({ profiles });
  device?.put('kv', [{ id: 'profiles', value: profiles }]);
}

export async function createProfile(name: string): Promise<Profile> {
  const t = Date.now();
  const profile: Profile = { id: newId('p'), name: name.trim(), createdAt: t, updatedAt: t };
  saveProfiles([...get().profiles, profile]);
  await selectProfile(profile.id);
  return profile;
}

export async function selectProfile(id: string | null): Promise<void> {
  const profile = get().profiles.find((p) => p.id === id) ?? null;
  device?.put('kv', [{ id: 'active', value: profile?.id ?? null }]);
  if (profile) await openProfile(profile);
  else {
    await repo?.flush();
    repo = null;
    set({ profile: null, ...loaded(emptySnapshot()) });
  }
}

export function updateProfile(id: string, patch: Partial<Pick<Profile, 'name' | 'remote'>>): void {
  const profiles = get().profiles.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
  saveProfiles(profiles);
  if (get().profile?.id === id) set({ profile: profiles.find((p) => p.id === id) ?? null });
}

export async function deleteProfile(id: string): Promise<void> {
  if (get().profile?.id === id) await selectProfile(null);
  await driver?.wipe(id);
  saveProfiles(get().profiles.filter((p) => p.id !== id));
}

/** Nach einem Abgleich: den Stand des aktiven Profils neu aus dem Gerätespeicher lesen. */
export async function reload(): Promise<void> {
  const profile = get().profile;
  const current = repo;
  if (!profile || !current) return;
  // Wird während des Ladens etwas geschrieben, wäre der geladene Stand schon veraltet: noch einmal.
  for (let attempt = 0; attempt < 5; attempt++) {
    const writes = current.writes;
    const snapshot = await current.load();
    if (repo !== current) return;
    if (current.writes === writes) {
      set({ ...loaded(snapshot) });
      return;
    }
  }
}

// ---------- Werte des Geräts (nicht des Profils): Stand des Abgleichs, gemerkte Partner-Daten ----------

const deviceValues = new Map<string, unknown>();

export function getDeviceValue<T>(key: string): T | undefined {
  return deviceValues.get(key) as T | undefined;
}

export function setDeviceValue(key: string, value: unknown): void {
  deviceValues.set(key, value);
  device?.put('kv', [{ id: key, value }]);
}

export const flush = async () => {
  await device?.flush();
  await repo?.flush();
};

// ---------- Sichern und Wiederherstellen ----------

export async function exportData(): Promise<string> {
  const profile = get().profile;
  if (!profile || !repo) throw new Error('Kein Profil geöffnet');
  return JSON.stringify({ app: 'polly', version: 1, exportedAt: Date.now(), name: profile.name, data: await repo.load() });
}

/** Ersetzt den Lernstand des aktiven Profils durch eine Sicherung. */
export async function importData(json: string): Promise<void> {
  const profile = get().profile;
  if (!profile || !repo || !driver) throw new Error('Kein Profil geöffnet');
  const parsed = JSON.parse(json) as { app?: string; data?: Partial<Snapshot> };
  if (parsed.app !== 'polly' || !parsed.data) throw new Error('Das ist keine Polly-Sicherung');
  await repo.flush();
  await driver.wipe(profile.id);
  const snapshot = { ...emptySnapshot(), ...parsed.data } as Snapshot;
  for (const coll of Object.keys(snapshot) as (keyof Snapshot)[]) repo.put(coll, snapshot[coll] as never[]);
  await repo.flush();
  set({ ...loaded(snapshot) });
}

/** Stand des Karten-Modells: 2 = Karteikarte und Eintippen werden getrennt geplant. */
const CARD_MODEL = 2;

/** Lernstände aus der ersten Fassung einmalig auf die getrennten Stapel umstellen. */
function upgradeCards(snapshot: Snapshot): void {
  if (snapshot.kv.find((k) => k.id === 'cardModel')?.value === CARD_MODEL) return;
  const changed = migrateCards(get().cards, ctx());
  if (changed.length > 0) set({ cards: writeCards(changed) });
  repo?.put('kv', [{ id: 'cardModel', value: CARD_MODEL }]);
}

// ---------- Tagesprotokoll ----------

function ownDayLog(day: number): DayLog {
  const s = get();
  const id = `d${day}-${s.deviceId}`;
  const existing = s.dayLogs.find((l) => l.id === id);
  if (existing) return existing;
  return { ...emptyDayLog(day, now()), id, dueAtStart: scheduledCount(dueToday(s.cards, day)) };
}

function logDay(change: Parameters<typeof updateDayLog>[1]): void {
  const day = today();
  const next = updateDayLog(ownDayLog(day), change, now());
  const s = get();
  const dayLogs = [...s.dayLogs.filter((l) => l.id !== next.id), next];
  const days = new Map(s.days);
  days.set(day, combineDayLogs(dayLogs.filter((l) => l.day === day))!);
  set({ dayLogs, days });
  repo?.put('days', [next]);
}

/** Aktive Lernzeit gutschreiben. */
export function addTime(area: Area, seconds: number): void {
  if (seconds <= 0 || !get().profile) return;
  logDay({ add: { [area]: seconds } });
}

/** Legt das Protokoll des Tages an, damit „fällig am Tagesanfang“ festgehalten ist. */
export function touchDay(): void {
  if (!get().profile) return;
  const day = today();
  if (!get().dayLogs.some((l) => l.id === `d${day}-${get().deviceId}`)) logDay({});
}

// ---------- Vokabeln ----------

export function wordOf(id: string): Word | undefined {
  return WORD_BY_ID.get(id) ?? get().customWords.get(id);
}

function writeCards(changed: readonly Card[]): Map<string, Card> {
  const cards = new Map(get().cards);
  for (const c of changed) cards.set(c.id, c);
  repo?.put('cards', changed);
  return cards;
}

/**
 * Wörter kommen ohne Bewertung in die Lernphase (z. B. „Als Karte speichern“ in einem Text):
 * Die Karteikarte steht am ersten Lernschritt und kommt in der nächsten Sitzung.
 */
export function introduce(wordIds: readonly string[]): void {
  const c = ctx();
  const fresh: Card[] = [];
  let count = 0;
  for (const id of wordIds) {
    if (get().cards.has(cardId(id, 'fr-de')) || get().cards.has(cardId(id, 'de-fr'))) continue;
    fresh.push(...introduceWord(id, c));
    count++;
  }
  if (fresh.length === 0) return;
  set({ cards: writeCards(fresh) });
  logDay({ newWords: ownDayLog(c.day).newWords + count });
  unprioritize(wordIds);
}

/**
 * Erster Kontakt mit einem neuen Wort: Die Bewertung der Karteikarte legt die Karten an.
 * `known` = „Kenn ich schon“ (ohne Prüfung bekannt). Liefert, was in der Sitzung wiederkommt.
 */
export function startNewWord(wordId: string, rating: Rating | 'known', meta: { ms: number; input?: string } = { ms: 0 }): Requeue[] {
  const s = get();
  if (s.cards.has(cardId(wordId, 'fr-de')) || s.cards.has(cardId(wordId, 'de-fr'))) return [];
  const c = ctx();
  const result = startWord(wordId, rating, c, meta);
  set({ cards: writeCards(result.cards), reviews: [...s.reviews, result.review] });
  repo?.put('reviews', [result.review]);
  const log = ownDayLog(c.day);
  logDay({ reviews: log.reviews + 1, newWords: log.newWords + 1 });
  unprioritize([wordId]);
  return result.requeue;
}

/**
 * „Kenn ich schon“ für ein Wort, das schon Karten hat, aber noch in den ersten Lernschritten
 * steckt: Beide Karten gehen ohne Prüfung in die Langzeitphase.
 */
export function knowCard(wordId: string, meta: { ms: number; input?: string } = { ms: 0 }): void {
  const s = get();
  const flash = s.cards.get(cardId(wordId, 'fr-de'));
  if (!flash || !canMarkKnown(flash)) return;
  const c = ctx();
  const cards = markKnown(wordId, c, { flash, typed: s.cards.get(cardId(wordId, 'de-fr')) });
  const review = reviewOf(flash, 4, 'known', c, meta);
  set({ cards: writeCards(cards), reviews: [...s.reviews, review] });
  repo?.put('reviews', [review]);
  logDay({ reviews: ownDayLog(c.day).reviews + 1 });
}

/** Im Schnelldurchlauf richtig getippt: Das Wort gilt als bekannt. */
export function knowWord(wordId: string, meta: { ms: number; input?: string }): void {
  startNewWord(wordId, 'known', meta);
}

/** Karte bewerten. Liefert, welche Karten in der Sitzung wiederkommen sollen. */
export function answerCard(id: string, rating: Rating, meta: { ms: number; input?: string } = { ms: 0 }): Requeue[] {
  const s = get();
  const card = s.cards.get(id);
  if (!card) return [];
  const c = ctx();
  const result = answer(card, siblingOf(card, s.cards), rating, c, meta);
  set({ cards: writeCards(result.cards), reviews: [...s.reviews, result.review] });
  repo?.put('reviews', [result.review]);
  const log = ownDayLog(c.day);
  logDay({ reviews: log.reviews + 1, dueDone: log.dueDone + (card.stage >= 3 ? 1 : 0) });
  return result.requeue;
}

/** Extra-Üben (Sorgenkinder, eigene Liste): wird mitgeschrieben, ändert aber den Zeitplan nicht. */
export function recordCram(id: string, rating: Rating, meta: { ms: number; input?: string } = { ms: 0 }): void {
  const card = get().cards.get(id);
  if (!card) return;
  const review = reviewOf(card, rating, 'cram', ctx(), meta);
  set({ reviews: [...get().reviews, review] });
  repo?.put('reviews', [review]);
}

/** Wörter vormerken: Sie kommen als nächste neue Wörter dran. */
export function prioritize(wordIds: readonly string[]): void {
  const s = get();
  const fresh = wordIds.filter((id) => !s.cards.has(cardId(id, 'fr-de')) && !s.priority.includes(id));
  if (fresh.length === 0) return;
  const priority = [...fresh, ...s.priority];
  set({ priority });
  repo?.put('kv', [{ id: 'priority', value: priority }]);
}

function unprioritize(wordIds: readonly string[]): void {
  const s = get();
  if (!wordIds.some((id) => s.priority.includes(id))) return;
  const priority = s.priority.filter((id) => !wordIds.includes(id));
  set({ priority });
  repo?.put('kv', [{ id: 'priority', value: priority }]);
}

/** Eigenes Wort anlegen (aus einem Text, einem Gespräch oder von Hand) und in die Lernphase geben. */
export function addCustomWord(input: { fr: string; de: string; ex?: { fr: string; de: string } }): Word {
  const fr = input.fr.trim();
  const existing = [...get().customWords.values()].find((w) => w.fr.toLowerCase() === fr.toLowerCase());
  if (existing) return existing;
  const word: Word = {
    id: newId('w'),
    lemma: fr.replace(/^(le |la |les |l'|un |une )/i, ''),
    pos: 'x',
    fr,
    de: [input.de.trim()],
    ex: input.ex ?? { fr: '', de: '' },
    theme: 'Grundwörter',
    level: 'A1',
    rank: WORDS.length + get().customWords.size,
    custom: true,
  };
  const customWords = new Map(get().customWords);
  customWords.set(word.id, word);
  set({ customWords });
  repo?.put('words', [word]);
  introduce([word.id]);
  return word;
}

/** Fehler als Satzkarte in den Vokabeltrainer geben. Derselbe Satz wird nicht doppelt angelegt. */
export function addSentence(input: Omit<SentenceCard, 'id' | 'createdAt'>): SentenceCard {
  const s = get();
  const existing = [...s.sentences.values()].find((x) => x.fr === input.fr && x.cloze === input.cloze);
  if (existing) return existing;
  const c = ctx();
  const sentence: SentenceCard = { ...input, id: newId('s'), createdAt: c.now };
  const sentences = new Map(s.sentences);
  sentences.set(sentence.id, sentence);
  const card = createSentenceCard(sentence.id, c);
  set({ sentences, cards: writeCards([card]) });
  repo?.put('sentences', [sentence]);
  return sentence;
}

export function removeSentence(id: string): void {
  const s = get();
  const sentences = new Map(s.sentences);
  sentences.delete(id);
  const cards = new Map(s.cards);
  cards.delete(cardId(id, 'de-fr'));
  set({ sentences, cards });
  repo?.remove('sentences', id);
  repo?.remove('cards', cardId(id, 'de-fr'));
}

// ---------- Eigene Listen ----------

export function saveList(list: Pick<WordList, 'name' | 'wordIds'> & { id?: string }): WordList {
  const s = get();
  const t = now();
  const old = s.lists.find((l) => l.id === list.id);
  const next: WordList = { id: old?.id ?? newId('l'), name: list.name.trim(), wordIds: list.wordIds, createdAt: old?.createdAt ?? t, updatedAt: t };
  set({ lists: old ? s.lists.map((l) => (l.id === next.id ? next : l)) : [...s.lists, next] });
  repo?.put('lists', [next]);
  return next;
}

export function deleteList(id: string): void {
  set({ lists: get().lists.filter((l) => l.id !== id) });
  repo?.remove('lists', id);
}

// ---------- Grammatik ----------

export function saveResults(results: readonly Omit<ExerciseResult, 'id' | 'at' | 'day'>[]): void {
  if (results.length === 0) return;
  const c = ctx();
  const docs = results.map((r, i): ExerciseResult => ({ ...r, id: newId('e'), at: c.now + i, day: c.day }));
  set({ results: [...get().results, ...docs] });
  repo?.put('results', docs);
}

export function updateUnit(unitId: string, patch: Partial<Omit<UnitProgress, 'id' | 'unitId'>>): UnitProgress {
  const s = get();
  const old = s.units.get(unitId) ?? { id: unitId, unitId, practiceRounds: 0, practiceBest: 0, updatedAt: 0 };
  const next: UnitProgress = { ...old, ...patch, updatedAt: now() };
  const units = new Map(s.units);
  units.set(unitId, next);
  set({ units });
  repo?.put('units', [next]);
  return next;
}

// ---------- Hören & Lesen, Sprechen & Schreiben ----------

/** Text heute gehört oder gelesen (für „wiederholtes Hören“). */
export function markText(textId: string, patch: Partial<Pick<TextProgress, 'questionsCorrect' | 'questionsTotal'>> = {}): void {
  const s = get();
  const day = today();
  const old = s.texts.get(textId) ?? { id: textId, textId, days: [], updatedAt: 0 };
  const next: TextProgress = { ...old, ...patch, days: old.days.includes(day) ? old.days : [...old.days, day], updatedAt: now() };
  const texts = new Map(s.texts);
  texts.set(textId, next);
  set({ texts });
  repo?.put('texts', [next]);
}

export function logActivity(input: Omit<Activity, 'id' | 'at' | 'day'>): void {
  const c = ctx();
  const doc: Activity = { ...input, id: newId('a'), at: c.now, day: c.day };
  set({ activities: [...get().activities, doc] });
  repo?.put('activities', [doc]);
}

export function saveConversation(conversation: Conversation): void {
  set({ conversations: [...get().conversations.filter((c) => c.id !== conversation.id), conversation] });
  repo?.put('conversations', [conversation]);
}

export function saveWriting(writing: Writing): void {
  set({ writings: [...get().writings.filter((w) => w.id !== writing.id), writing] });
  repo?.put('writings', [writing]);
}

export function saveExam(exam: Omit<ExamResult, 'id' | 'at' | 'day'>): ExamResult {
  const c = ctx();
  const doc: ExamResult = { ...exam, id: newId('x'), at: c.now, day: c.day };
  set({ exams: [...get().exams, doc] });
  repo?.put('exams', [doc]);
  return doc;
}

// ---------- Einstellungen ----------

export function updateSettings(patch: Partial<Settings>): void {
  const settings = { ...get().settings, ...patch };
  set({ settings });
  repo?.put('kv', [{ id: 'settings', value: settings }]);
}

/** Eigene FSRS-Parameter übernehmen (aus der Anpassung an die eigenen Daten). */
export function setFsrsWeights(weights: number[] | null): void {
  scheduler = createScheduler(weights ? { weights } : {});
  set({ fsrsWeights: weights });
  if (weights) repo?.put('kv', [{ id: 'fsrs', value: weights }]);
  else repo?.remove('kv', 'fsrs');
}

/** Lernstand des aktiven Profils ersetzen (Demo-Stand, Zurücksetzen). */
export async function replaceData(snapshot: Snapshot): Promise<void> {
  const profile = get().profile;
  if (!profile || !repo || !driver) return;
  await repo.flush();
  await driver.wipe(profile.id);
  for (const coll of Object.keys(snapshot) as (keyof Snapshot)[]) repo.put(coll, snapshot[coll] as never[]);
  await repo.flush();
  set({ ...loaded(snapshot) });
}
