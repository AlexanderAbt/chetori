/**
 * Abgleich des Persisch-Lernstands über eine Datei in einem privaten GitHub-Repo (Contents-API),
 * wie in Chetori: dieselbe Datei `progress.json`, derselbe Zusammenführ-Algorithmus. Der
 * Zugangsschlüssel liegt nur im Speicher des jeweiligen Geräts (je Profil), nie im Code.
 */
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { getDeviceValue, setDeviceValue } from '@/src/state/store';
import { merge, onProfileLoaded, replace, setSyncHook, usePersian } from './store';
import { canonical } from './util';

const API = 'https://api.github.com';
const FILE = 'progress.json';
export const DEFAULT_REPO = 'chetori-fortschritt';

export type SyncConfig = { owner: string; repo: string; token: string };
export type SyncState = 'off' | 'syncing' | 'ok' | 'offline' | 'error';

export const useFaSync = create<{ state: SyncState; msg: string; at: number }>(() => ({ state: 'off', msg: 'Nicht eingerichtet', at: 0 }));

const cfgKey = () => `fa:sync:${usePersian.getState().profileId ?? '-'}`;

export function getCfg(): SyncConfig {
  return { repo: DEFAULT_REPO, owner: '', token: '', ...(getDeviceValue<Partial<SyncConfig>>(cfgKey()) ?? {}) };
}
function setCfg(patch: Partial<SyncConfig>): SyncConfig {
  const c = { ...getCfg(), ...patch };
  setDeviceValue(cfgKey(), c);
  return c;
}
export const isConfigured = (): boolean => {
  const c = getCfg();
  return !!(c.token && c.owner && c.repo);
};

function setStatus(state: SyncState, msg: string): void {
  useFaSync.setState((s) => ({ state, msg, at: state === 'ok' ? Date.now() : s.at }));
}

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

// ---------- UTF-8 und Base64 ohne Browser-Hilfen (auf dem iPhone gibt es TextDecoder nicht überall) ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function utf8(str: string): number[] {
  const out: number[] = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return out;
}

function fromUtf8(bytes: number[]): string {
  let s = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b < 0xe0) cp = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b < 0xf0) cp = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    s += String.fromCodePoint(cp);
  }
  return s;
}

export function b64encode(str: string): string {
  const b = utf8(str);
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return out;
}

export function b64decode(b64: string): string {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2] ?? 'A') & 63) << 6) | (B64.indexOf(clean[i + 3] ?? 'A') & 63);
    bytes.push((n >> 16) & 255);
    if (i + 2 < clean.length) bytes.push((n >> 8) & 255);
    if (i + 3 < clean.length) bytes.push(n & 255);
  }
  return fromUtf8(bytes);
}

function explain(res: Response, what: string): string {
  if (res.status === 401) return 'Token ungültig oder abgelaufen.';
  if (res.status === 403) return 'Keine Berechtigung – braucht der Token „Contents: Read and write“?';
  if (res.status === 404) return `${what} nicht gefunden – Repo-Name prüfen und ob der Token Zugriff darauf hat.`;
  return `${what}: GitHub antwortet ${res.status}.`;
}

/** Verbindung testen; ermittelt den Besitzer, falls leer. */
export async function connect({ token, repo, owner }: SyncConfig): Promise<void> {
  setStatus('syncing', 'Verbinde …');
  let r: Response;
  try {
    r = await fetch(`${API}/user`, { headers: headers(token), cache: 'no-store' });
  } catch {
    setStatus('offline', 'Keine Verbindung zu GitHub.');
    throw new Error('Keine Verbindung zu GitHub.');
  }
  if (!r.ok) {
    const msg = explain(r, 'Konto');
    setStatus('error', msg);
    throw new Error(msg);
  }
  const user = (await r.json()) as { login: string };
  owner = owner || user.login;
  r = await fetch(`${API}/repos/${owner}/${repo}`, { headers: headers(token), cache: 'no-store' });
  if (!r.ok) {
    const msg = explain(r, `Repo ${owner}/${repo}`);
    setStatus('error', msg);
    throw new Error(msg);
  }
  const info = (await r.json()) as { private: boolean };
  if (!info.private) {
    const msg = `Das Repo ${owner}/${repo} ist öffentlich. Bitte ein privates Repo verwenden.`;
    setStatus('error', msg);
    throw new Error(msg);
  }
  setCfg({ token, repo, owner });
  return syncNow();
}

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce(retry = true): Promise<void> {
  const { token, owner, repo } = getCfg();
  if (!token || !owner) {
    setStatus('off', 'Nicht eingerichtet');
    return;
  }
  const profileId = usePersian.getState().profileId;
  setStatus('syncing', 'Synchronisiere …');
  const url = `${API}/repos/${owner}/${repo}/contents/${FILE}`;
  try {
    let remote = null;
    let sha: string | undefined;
    const r = await fetch(url, { headers: headers(token), cache: 'no-store' });
    if (r.ok) {
      const j = (await r.json()) as { sha: string; content: string };
      sha = j.sha;
      remote = JSON.parse(b64decode(j.content));
    } else if (r.status !== 404) {
      setStatus('error', explain(r, 'Fortschrittsdatei'));
      return;
    }
    // inzwischen ein anderes Profil geöffnet: dessen Stand nicht vermischen
    if (usePersian.getState().profileId !== profileId) return;
    const local = usePersian.getState().progress;
    const merged = merge(local, remote ?? {});
    if (canonical(merged) !== canonical(local)) replace(merged);
    if (!remote || canonical(merged) !== canonical(merge(remote, {}))) {
      const body = { message: `Fortschritt (${deviceName()})`, content: b64encode(JSON.stringify(merged, null, 1)), ...(sha ? { sha } : {}) };
      const p = await fetch(url, { method: 'PUT', headers: { ...headers(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if ((p.status === 409 || p.status === 422) && retry) return syncOnce(false); // ein anderes Gerät war schneller
      if (!p.ok) {
        setStatus('error', explain(p, 'Speichern'));
        return;
      }
    }
    setStatus('ok', 'Synchronisiert');
  } catch {
    setStatus('offline', 'Offline – synchronisiert später');
  }
}

function deviceName(): string {
  if (Platform.OS === 'ios') return Platform.isPad ? 'iPad' : 'iPhone';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Gerät';
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function schedule(delay = 2500): void {
  if (!isConfigured()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export function forget(): void {
  setCfg({ token: '' });
  setStatus('off', 'Nicht eingerichtet');
}

let started = false;
/** Einmal beim Start: nach Änderungen, beim Öffnen eines Profils und wenn die App nach vorn kommt abgleichen. */
export function startFaSync(): void {
  if (started) return;
  started = true;
  setSyncHook(() => schedule());
  onProfileLoaded(() => {
    setStatus('off', 'Nicht eingerichtet');
    if (isConfigured()) void syncNow();
  });
  AppState.addEventListener('change', (s) => {
    if (s === 'active' && isConfigured()) void syncNow();
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('online', () => isConfigured() && void syncNow());
  if (usePersian.getState().profileId && isConfigured()) void syncNow();
}

