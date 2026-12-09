/**
 * Typisierter Zugriff auf den Lernstand eines Profils. Schreibt gesammelt: Änderungen landen
 * sofort im Arbeitsspeicher (src/state) und kurz darauf in einem Rutsch im Gerätespeicher.
 */
import type {
  Card,
  Conversation,
  DayLog,
  ExerciseResult,
  Review,
  SentenceCard,
  Settings,
  TextProgress,
  UnitProgress,
  Word,
  WordList,
  Writing,
} from '../core/types';
import type { Level } from '../content/schema';
import type { Driver, Row } from './driver';

/** Ergebnis einer Probeprüfung. */
export type ExamResult = {
  id: string;
  level: Level;
  at: number;
  day: number;
  /** Punkte je Teil (je 25 möglich): Hören, Lesen, Schreiben, Sprechen */
  parts: { listening: number; reading: number; writing: number | null; speaking: number | null };
  total: number;
  passed: boolean;
  /** wer Schreiben und Sprechen bewertet hat: das Sprachmodell oder man selbst */
  graded?: { writing: 'ai' | 'self'; speaking: 'ai' | 'self' };
};

/** Ergebnis einer Laut-Sitzung oder einer anderen kleinen Übung, die nur „gemacht am“ festhält. */
export type Activity = {
  id: string;
  kind: 'sound' | 'dictation' | 'shadowing' | 'minidialog' | 'monolog' | 'pronounce' | 'mediation';
  refId: string;
  day: number;
  at: number;
  correct?: number;
  total?: number;
};

/** Einzelwert je Profil (Einstellungen, Stand des Abgleichs, eigene FSRS-Parameter). */
export type KeyValue = { id: string; value: unknown };

export type Docs = {
  cards: Card;
  reviews: Review;
  sentences: SentenceCard;
  lists: WordList;
  results: ExerciseResult;
  units: UnitProgress;
  texts: TextProgress;
  conversations: Conversation;
  writings: Writing;
  days: DayLog;
  words: Word;
  exams: ExamResult;
  activities: Activity;
  kv: KeyValue;
};

export type Collection = keyof Docs;
export const COLLECTIONS: Collection[] = [
  'cards',
  'reviews',
  'sentences',
  'lists',
  'results',
  'units',
  'texts',
  'conversations',
  'writings',
  'days',
  'words',
  'exams',
  'activities',
  'kv',
];

export type Snapshot = { [C in Collection]: Docs[C][] };

export function emptySnapshot(): Snapshot {
  return Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot;
}

export function snapshotOf(rows: readonly Row[]): Snapshot {
  const snap = emptySnapshot();
  for (const r of rows) {
    if (r.deleted || !(r.coll in snap)) continue;
    (snap[r.coll as Collection] as unknown[]).push(r.data);
  }
  return snap;
}

export class Repo {
  private queue = new Map<string, Row>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  /** wird nach jedem Schreiben gerufen (der Abgleich hängt sich hier ein) */
  onWrite: (() => void) | null = null;

  constructor(
    readonly driver: Driver,
    readonly profile: string,
  ) {}

  async load(): Promise<Snapshot> {
    await this.flush();
    return snapshotOf(await this.driver.load(this.profile));
  }

  put<C extends Collection>(coll: C, docs: readonly Docs[C][]): void {
    const updated = Date.now();
    for (const doc of docs) this.enqueue({ profile: this.profile, coll, id: doc.id, data: doc, updated, dirty: 1, deleted: 0 });
  }

  remove(coll: Collection, id: string): void {
    this.enqueue({ profile: this.profile, coll, id, data: { id }, updated: Date.now(), dirty: 1, deleted: 1 });
  }

  /**
   * Zeilen vom Server übernehmen (ohne sie wieder als geändert zu markieren). Nur neuere Stände
   * werden geschrieben; liefert, wie viele es waren.
   */
  async applyRemote(rows: readonly Pick<Row, 'coll' | 'id' | 'data' | 'updated' | 'deleted'>[]): Promise<number> {
    await this.flush();
    return this.driver.merge(rows.map((r) => ({ ...r, profile: this.profile, dirty: 0 as const })));
  }

  /** Zahl der Schreibvorgänge: Wer den Stand neu lädt, erkennt daran Änderungen währenddessen. */
  writes = 0;

  private enqueue(row: Row): void {
    this.writes++;
    this.queue.set(`${row.coll}\u0000${row.id}`, row);
    if (!this.timer) this.timer = setTimeout(() => void this.flush(), 250);
  }

  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.queue.size === 0) return this.writing;
    const rows = [...this.queue.values()];
    this.queue.clear();
    this.writing = this.writing
      .then(() => this.driver.put(rows))
      .then(() => this.onWrite?.())
      .catch((err) => console.error('Speichern fehlgeschlagen', err));
    return this.writing;
  }
}

export const DEVICE_PROFILE = '_';

export function settingsOf(snapshot: Snapshot, defaults: Settings): Settings {
  const doc = snapshot.kv.find((k) => k.id === 'settings');
  return { ...defaults, ...((doc?.value as Partial<Settings> | undefined) ?? {}) };
}
