/**
 * Abgleich mit dem eigenen Server. Die App arbeitet immer auf dem Gerätespeicher; ist ein Server
 * verbunden, werden Änderungen im Hintergrund hin- und hergetragen (je Dokument gewinnt der
 * spätere Stand). Ohne Verbindung läuft alles weiter und wird später nachgeholt.
 *
 * Dazu die Partner-Übersicht: mit Server die des anderen Kontos, ohne Server die der anderen
 * Profile auf diesem Gerät.
 */
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { COVERAGE_BASE, UNITS, WORDS } from '../content/pack';
import { summaryOf } from '../core/motivation/summary';
import type { PartnerSummary, Profile } from '../core/types';
import { snapshotOf } from '../data/repo';
import type { Health, SyncResponse } from '../shared/api';
import { getDeviceValue, getDriver, getRepo, onPersist, reload, setDeviceValue, today, updateProfile, useApp } from '../state/store';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

type SyncState = {
  status: SyncStatus;
  /** Zeitpunkt des letzten gelungenen Abgleichs */
  lastAt: number | null;
  error: string | null;
  /** Übersicht der anderen: Serie und Fortschritt, keine Fehler */
  partners: PartnerSummary[];
  /** Zustand des Servers beim letzten Abgleich (ob dort ein Sprachmodell läuft) */
  health: Health | null;
};

export const useSync = create<SyncState>(() => ({ status: 'off', lastAt: null, error: null, partners: [], health: null }));

const BATCH = 500;

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(remote: NonNullable<Profile['remote']>, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${remote.url}${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers: { Authorization: `Bearer ${remote.token}`, ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) throw new HttpError(res.status);
  return (await res.json()) as T;
}

/** Die eigene Übersicht, wie der Partner sie sieht. */
export function ownSummary(): PartnerSummary | null {
  const s = useApp.getState();
  if (!s.profile) return null;
  return summaryOf({
    userId: s.profile.remote?.user ?? s.profile.id,
    name: s.profile.name,
    today: today(),
    now: Date.now(),
    cards: s.cards,
    dayLogs: s.dayLogs,
    unitProgress: s.units,
    exams: s.exams.filter((e) => e.passed).map((e) => e.level),
    words: WORDS,
    units: UNITS,
    coverageBase: COVERAGE_BASE,
  });
}

/** Ohne Server: die anderen Profile auf diesem Gerät als Partner zeigen. */
async function localPartners(profile: Profile): Promise<PartnerSummary[]> {
  const driver = getDriver();
  if (!driver) return [];
  const others = useApp.getState().profiles.filter((p) => p.id !== profile.id);
  const result: PartnerSummary[] = [];
  for (const other of others) {
    const snapshot = snapshotOf(await driver.load(other.id));
    result.push(
      summaryOf({
        userId: other.id,
        name: other.name,
        today: today(),
        now: Date.now(),
        cards: new Map(snapshot.cards.map((c) => [c.id, c])),
        dayLogs: snapshot.days,
        unitProgress: new Map(snapshot.units.map((u) => [u.unitId, u])),
        exams: snapshot.exams.filter((e) => e.passed).map((e) => e.level),
        words: WORDS,
        units: UNITS,
        coverageBase: COVERAGE_BASE,
      }),
    );
  }
  return result;
}

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Gleicht jetzt ab. Liefert true, wenn es geklappt hat (oder kein Server verbunden ist). */
export async function syncNow(): Promise<boolean> {
  const profile = useApp.getState().profile;
  const repo = getRepo();
  const driver = getDriver();
  if (!profile || !repo || !driver) return true;
  const remote = profile.remote;
  if (!remote) {
    const partners = await localPartners(profile);
    if (useApp.getState().profile?.id === profile.id) useSync.setState({ status: 'off', error: null, partners, health: null });
    return true;
  }
  if (running) {
    again = true;
    return true;
  }
  running = true;
  useSync.setState({ status: 'syncing', error: null });
  try {
    await repo.flush();
    let since = getDeviceValue<{ since: number }>(`sync:${profile.id}`)?.since ?? 0;
    let applied = 0;
    for (let round = 0; round < 400; round++) {
      const dirty = await driver.dirty(profile.id, BATCH);
      const res = await request<SyncResponse>(remote, '/api/sync', {
        body: { since, rows: dirty.map((r) => ({ coll: r.coll, id: r.id, data: r.data, updated: r.updated, deleted: r.deleted })) },
      });
      await driver.clean(dirty);
      applied += await repo.applyRemote(res.rows);
      since = res.seq;
      setDeviceValue(`sync:${profile.id}`, { since, at: Date.now() });
      if (!res.more && dirty.length < BATCH) break;
    }
    const same = () => useApp.getState().profile?.id === profile.id;
    if (applied > 0 && same()) await reload();
    // Partner-Übersicht: eigene hochladen, die der anderen holen
    if (same()) {
      const own = ownSummary();
      if (own) await request(remote, '/api/summary', { method: 'PUT', body: own });
      const { partners } = await request<{ partners: PartnerSummary[] }>(remote, '/api/partners');
      const health = await request<Health>(remote, '/api/health').catch(() => null);
      setDeviceValue(`partners:${profile.id}`, partners);
      if (same()) useSync.setState({ status: 'idle', lastAt: Date.now(), error: null, partners, health });
    }
    return true;
  } catch (err) {
    const denied = err instanceof HttpError && err.status === 401;
    const server = err instanceof HttpError;
    useSync.setState({
      status: server ? 'error' : 'offline',
      error: denied ? 'Der Server kennt diesen Schlüssel nicht (mehr). Verbinde das Profil neu.' : server ? `Der Server meldet einen Fehler (${err.status}).` : 'Der Server ist gerade nicht erreichbar. Deine Änderungen werden später übertragen.',
    });
    return false;
  } finally {
    running = false;
    if (again) {
      again = false;
      schedule(1000);
    }
  }
}

function schedule(ms: number): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, ms);
}

let started = false;

/** Einmal beim Start der App: Abgleich nach Änderungen, regelmäßig und wenn die App nach vorn kommt. */
export function startSync(): void {
  if (started) return;
  started = true;
  onPersist(() => {
    if (useApp.getState().profile?.remote) schedule(4000);
  });
  setInterval(() => {
    if (AppState.currentState === 'active' && useApp.getState().profile?.remote) schedule(0);
  }, 90_000);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') schedule(500);
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', () => schedule(500));
  let last: string | undefined;
  const onProfile = () => {
    const profile = useApp.getState().profile;
    const key = profile ? `${profile.id}|${profile.remote?.url ?? ''}|${profile.remote?.token ?? ''}` : undefined;
    if (key === last) return;
    last = key;
    const at = profile ? getDeviceValue<{ at: number }>(`sync:${profile.id}`)?.at : undefined;
    useSync.setState({
      status: profile?.remote ? 'idle' : 'off',
      lastAt: at ?? null,
      error: null,
      partners: profile?.remote ? (getDeviceValue<PartnerSummary[]>(`partners:${profile.id}`) ?? []) : [],
      health: null,
    });
    if (profile) schedule(300);
  };
  useApp.subscribe(onProfile);
  onProfile();
}

// ---------- Verbinden ----------

/** Verbindungscode („polly1.…“) in Adresse und Schlüssel zerlegen. */
export function parseConnectCode(text: string): { url: string; token: string } | null {
  const match = /polly1\.([A-Za-z0-9_-]+)/.exec(text.trim());
  if (!match) return null;
  try {
    const base64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { u?: string; t?: string };
    return json.u && json.t ? { url: json.u, token: json.t } : null;
  } catch {
    return null;
  }
}

export function normalizeUrl(input: string): string {
  const text = input.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(text) ? text : `http://${text}`;
}

/**
 * Verbindet das aktive Profil mit einem Konto auf dem Server. `address` ist die Adresse des
 * Servers oder ein Verbindungscode (dann ist kein Schlüssel nötig).
 */
export async function connect(address: string, token = ''): Promise<{ ok: true; user: string } | { ok: false; error: string }> {
  const profile = useApp.getState().profile;
  const driver = getDriver();
  if (!profile || !driver) return { ok: false, error: 'Kein Profil geöffnet.' };
  // Test-Stände aus dem Entwickler-Menü sollen nie auf dem Server und den anderen Geräten landen
  if (useApp.getState().clockOffset !== 0) return { ok: false, error: 'Das Datum ist im Entwickler-Menü verschoben. Setz es dort zurück, bevor du verbindest.' };
  if (getDeviceValue<boolean>(`demo:${profile.id}`)) return { ok: false, error: 'Dieses Profil enthält einen Demo-Lernstand. Leere ihn im Entwickler-Menü oder verbinde ein anderes Profil.' };
  const code = parseConnectCode(address) ?? parseConnectCode(token);
  const remote = { url: normalizeUrl(code?.url ?? address), token: (code?.token ?? token).trim(), user: '' };
  if (!remote.url || remote.url === 'http://' || !remote.token) return { ok: false, error: 'Bitte Adresse und Schlüssel eingeben oder den Verbindungscode einfügen.' };
  let health: Health;
  try {
    health = await request<Health>(remote, '/api/health');
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) return { ok: false, error: 'Der Server kennt diesen Schlüssel nicht.' };
    if (err instanceof HttpError) return { ok: false, error: `Der Server meldet einen Fehler (${err.status}).` };
    return { ok: false, error: 'Unter dieser Adresse ist kein Polly-Server erreichbar.' };
  }
  if (health.name !== 'polly') return { ok: false, error: 'Unter dieser Adresse läuft kein Polly-Server.' };
  // alles Bisherige soll zum Server: als „noch zu übertragen“ markieren und von vorn abgleichen
  await getRepo()?.flush();
  await driver.touch(profile.id);
  setDeviceValue(`sync:${profile.id}`, { since: 0, at: 0 });
  updateProfile(profile.id, { remote: { ...remote, user: health.user ?? profile.name } });
  await syncNow();
  return { ok: true, user: health.user ?? profile.name };
}

/** Trennt das Profil vom Server. Der Lernstand bleibt auf dem Gerät und auf dem Server. */
export function disconnect(): void {
  const profile = useApp.getState().profile;
  if (!profile) return;
  updateProfile(profile.id, { remote: undefined });
  setDeviceValue(`sync:${profile.id}`, { since: 0, at: 0 });
  setDeviceValue(`partners:${profile.id}`, []);
}
