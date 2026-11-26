// Synchronisation über eine Datei in einem privaten GitHub-Repo (Contents-API).
// Der Token liegt NUR im localStorage des jeweiligen Geräts – nie im Code.
import * as store from './store.js';
import { canonical } from './util.js';

const CKEY = 'goftogu.sync.v1';
const API = 'https://api.github.com';
const FILE = 'progress.json';

export function getCfg() {
  try { return { repo: 'goftogu-fortschritt', owner: '', token: '', ...JSON.parse(localStorage.getItem(CKEY) || '{}') }; } catch { return { repo: 'goftogu-fortschritt', owner: '', token: '' }; }
}
export function setCfg(patch) {
  const c = { ...getCfg(), ...patch };
  try { localStorage.setItem(CKEY, JSON.stringify(c)); } catch { /* egal */ }
  return c;
}
export const isConfigured = () => { const c = getCfg(); return !!(c.token && c.owner && c.repo); };

export let status = { state: 'off', msg: 'Nicht eingerichtet', at: 0 };
const listeners = new Set();
export const onStatus = (fn) => listeners.add(fn);
function setStatus(state, msg) {
  status = { state, msg, at: state === 'ok' ? Date.now() : status.at };
  listeners.forEach((f) => f(status));
}

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

const b64encode = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

function explain(res, what) {
  if (res.status === 401) return 'Token ungültig oder abgelaufen.';
  if (res.status === 403) return 'Keine Berechtigung – braucht der Token „Contents: Read and write“?';
  if (res.status === 404) return `${what} nicht gefunden – Repo-Name prüfen und ob der Token Zugriff darauf hat.`;
  return `${what}: GitHub antwortet ${res.status}.`;
}

// Verbindung testen; ermittelt den Besitzer, falls leer.
export async function connect({ token, repo, owner }) {
  setStatus('syncing', 'Verbinde …');
  let r = await fetch(`${API}/user`, { headers: headers(token), cache: 'no-store' });
  if (!r.ok) { setStatus('error', explain(r, 'Konto')); throw new Error(status.msg); }
  const user = await r.json();
  owner = owner || user.login;
  r = await fetch(`${API}/repos/${owner}/${repo}`, { headers: headers(token), cache: 'no-store' });
  if (!r.ok) { setStatus('error', explain(r, `Repo ${owner}/${repo}`)); throw new Error(status.msg); }
  const info = await r.json();
  if (!info.private) {
    setStatus('error', `Das Repo ${owner}/${repo} ist öffentlich. Bitte ein privates Repo verwenden.`);
    throw new Error(status.msg);
  }
  setCfg({ token, repo, owner });
  return syncNow();
}

let running = null;
let again = false;

export async function syncNow() {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await syncOnce(); } while (again);
    } finally { running = null; }
  })();
  return running;
}

async function syncOnce(retry = true) {
  const { token, owner, repo } = getCfg();
  if (!token || !owner) { setStatus('off', 'Nicht eingerichtet'); return; }
  if (!navigator.onLine) { setStatus('offline', 'Offline – synchronisiert später'); return; }
  setStatus('syncing', 'Synchronisiere …');
  const url = `${API}/repos/${owner}/${repo}/contents/${FILE}`;
  try {
    let remote = null;
    let sha;
    const r = await fetch(url, { headers: headers(token), cache: 'no-store' });
    if (r.ok) {
      const j = await r.json();
      sha = j.sha;
      remote = JSON.parse(b64decode(j.content));
    } else if (r.status !== 404) {
      setStatus('error', explain(r, 'Fortschrittsdatei'));
      return;
    }
    const merged = remote ? store.merge(store.state, remote) : store.merge(store.state, {});
    if (canonical(merged) !== canonical(store.state)) store.replace(merged);
    if (!remote || canonical(merged) !== canonical(store.merge(remote, {}))) {
      const body = {
        message: `Fortschritt (${deviceName()})`,
        content: b64encode(JSON.stringify(merged, null, 1)),
        ...(sha ? { sha } : {}),
      };
      const p = await fetch(url, { method: 'PUT', headers: { ...headers(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if ((p.status === 409 || p.status === 422) && retry) return syncOnce(false); // jemand war schneller
      if (!p.ok) { setStatus('error', explain(p, 'Speichern')); return; }
    }
    setStatus('ok', 'Synchronisiert');
  } catch (e) {
    setStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? `Fehler: ${e.message}` : 'Offline – synchronisiert später');
  }
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Gerät';
}

let timer = null;
export function schedule(delay = 2500) {
  if (!isConfigured()) return;
  clearTimeout(timer);
  timer = setTimeout(syncNow, delay);
}

export function forget() {
  setCfg({ token: '' });
  setStatus('off', 'Nicht eingerichtet');
}
