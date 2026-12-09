/**
 * Lernstand des Persisch-Kurses: erledigte Lektionen, Karten der Wiederholung, Lernminuten je Tag
 * und als fehlerhaft gemerkte Aufnahmen. Er gehört zum Profil und liegt im Gerätespeicher
 * (`fa:progress:<Profil>`); zwischen Geräten gleicht ihn der GitHub-Abgleich (`sync.ts`) ab.
 * Die Einstellungen (Vorsprechen, Tempo …) gelten je Gerät.
 */
import { create } from 'zustand';
import { getDeviceValue, setDeviceValue, useApp } from '@/src/state/store';
import { blank, type Progress } from './progress';
import { grade, newCard, type Grade } from './srs';
import { dayKey } from './util';

export * from './progress';

export type FaSettings = {
  /** neue Wörter und Sätze automatisch vorsprechen */
  autoplay: boolean;
  /** nach dem Vorsprechen eine Pause zum Nachsprechen */
  speakPause: boolean;
  /** Sprechtempo der Aufnahmen */
  rate: number;
  /** Karten je Wiederholungsrunde */
  reviewLimit: number;
};

export const DEFAULT_FA_SETTINGS: FaSettings = { autoplay: true, speakPause: true, rate: 1, reviewLimit: 20 };


type State = { profileId: string | null; progress: Progress; settings: FaSettings };

export const usePersian = create<State>(() => ({ profileId: null, progress: blank(), settings: DEFAULT_FA_SETTINGS }));

const get = usePersian.getState;
const set = usePersian.setState;

const progressKey = (profileId: string) => `fa:progress:${profileId}`;

/** Lernstand des Profils aus dem Gerätespeicher lesen. */
function load(profileId: string | null): void {
  const stored = profileId ? getDeviceValue<Progress>(progressKey(profileId)) : undefined;
  const progress = stored && stored.v === 1 ? { ...blank(), ...stored } : blank();
  const settings = { ...DEFAULT_FA_SETTINGS, ...(getDeviceValue<Partial<FaSettings>>('fa:settings') ?? {}) };
  set({ profileId, progress, settings });
  profileListeners.forEach((l) => l());
}

const profileListeners = new Set<() => void>();
/** Der Abgleich meldet sich hier an: Er startet neu, wenn ein anderes Profil geöffnet wird. */
export function onProfileLoaded(listener: () => void): () => void {
  profileListeners.add(listener);
  return () => profileListeners.delete(listener);
}

// Profil gewechselt oder App fertig geladen: den passenden Lernstand holen
useApp.subscribe((s) => {
  const id = s.status === 'ready' ? (s.profile?.id ?? null) : null;
  if (id !== get().profileId) load(id);
});

let syncHook: (() => void) | null = null;
/** Der Abgleich hängt sich hier ein: wird nach jeder Änderung des Lernstands gerufen. */
export const setSyncHook = (fn: (() => void) | null): void => {
  syncHook = fn;
};

function persist(progress: Progress): void {
  const id = get().profileId;
  set({ progress });
  if (id) setDeviceValue(progressKey(id), progress);
}

/** Änderung übernehmen und speichern; `sync: false` während einer Wiederholung (abgeglichen wird am Ende). */
export function commit(next: Progress, { sync = true }: { sync?: boolean } = {}): void {
  persist({ ...next, u: Date.now() });
  if (sync) syncHook?.();
}

/** Stand vom anderen Gerät übernehmen (ohne neuen Zeitstempel). */
export function replace(next: Progress): void {
  persist({ ...blank(), ...next });
}

export function reset(): void {
  const t = Date.now();
  // das Zurücksetzen soll auch auf den anderen Geräten ankommen: Markierung
  persist({ ...blank(), u: t, resetAt: t });
  syncHook?.();
}

export function setFaSettings(patch: Partial<FaSettings>): void {
  const settings = { ...get().settings, ...patch };
  set({ settings });
  setDeviceValue('fa:settings', settings);
}

// ---------- Änderungen ----------

const withMinutes = (p: Progress, minutes: number): Progress => {
  const d = dayKey();
  return { ...p, days: { ...p.days, [d]: (p.days[d] || 0) + minutes } };
};

/**
 * Lektion abgeschlossen: neue Karten anlegen (Wackelkandidaten sofort fällig), Ergebnis und
 * Lernzeit festhalten. Liefert, wie viele Karten neu sind.
 */
export function completeLesson(lessonId: string, keys: readonly string[], weak: ReadonlySet<string>, pct: number, minutes: number): number {
  const p = get().progress;
  const now = Date.now();
  const cards = { ...p.cards };
  let added = 0;
  for (const k of keys) {
    const c = cards[k];
    if (!c) {
      cards[k] = newCard(now, weak.has(k));
      added++;
    } else if (weak.has(k) && c.due > now) cards[k] = { ...c, due: now, u: now };
  }
  const prev = p.lessons[lessonId];
  const lessons = { ...p.lessons, [lessonId]: { done: true, at: now, u: now, best: Math.max(pct, prev?.best || 0), runs: (prev?.runs || 0) + 1 } };
  commit(withMinutes({ ...p, cards, lessons }, minutes));
  return added;
}

/** Karte bewerten (Wiederholung). Gespeichert wird sofort, abgeglichen erst am Ende der Runde. */
export function gradeCard(key: string, g: Grade): void {
  const p = get().progress;
  const cards = { ...p.cards, [key]: grade(p.cards[key] || newCard(), g) };
  commit({ ...p, cards }, { sync: false });
}

/** Lernzeit gutschreiben und abgleichen (Ende einer Wiederholung). */
export function addActivity(minutes: number): void {
  commit(withMinutes(get().progress, minutes));
}

/** Am Ende einer Runde ohne Lernzeit: nur abgleichen. */
export function syncSoon(): void {
  syncHook?.();
}

export function flagRecording(voice: string, fa: string, file: string, t: string): void {
  const p = get().progress;
  commit({ ...p, flagged: { ...p.flagged, [`${voice}|${fa}`]: { on: true, file, t, u: Date.now() } } });
}

export function clearFlags(): void {
  const p = get().progress;
  const t = Date.now();
  const flagged = Object.fromEntries(Object.entries(p.flagged).map(([k, f]) => [k, f.on ? { ...f, on: false, u: t } : f]));
  commit({ ...p, flagged });
}

/** Markierungen, deren Aufnahme inzwischen neu erzeugt wurde, sind erledigt. */
export function clearResolvedFlags(currentFile: (fa: string, voice: string) => string | null): void {
  const p = get().progress;
  let changed = false;
  const flagged = { ...p.flagged };
  for (const [k, f] of Object.entries(p.flagged)) {
    if (!f.on) continue;
    const i = k.indexOf('|');
    const now = currentFile(k.slice(i + 1), k.slice(0, i));
    if (now && now !== f.file) {
      flagged[k] = { ...f, on: false, u: Date.now() };
      changed = true;
    }
  }
  if (changed) commit({ ...p, flagged });
}
