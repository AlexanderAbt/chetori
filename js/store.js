// Lokaler Fortschritt (localStorage) + Zusammenführen zweier Stände (Mac ↔ iPhone)
import { dayKey } from './util.js';

const KEY = 'goftogu.progress.v1';
const blank = () => ({ v: 1, lessons: {}, cards: {}, days: {}, flagged: {}, u: 0 });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) return { ...blank(), ...s };
  } catch { /* leer oder blockiert */ }
  return blank();
}

export let state = load();
const listeners = new Set();
let syncHook = null;

export const onChange = (fn) => listeners.add(fn);
export const setSyncHook = (fn) => { syncHook = fn; };

export function save({ sync = true } = {}) {
  state.u = Date.now();
  persist();
  if (sync && syncHook) syncHook();
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* voll / privat */ }
  listeners.forEach((f) => f());
}

export function replace(next) {
  state = { ...blank(), ...next };
  persist();
}

export function reset() {
  state = blank();
  state.u = Date.now();
  // Reset soll auch auf dem anderen Gerät ankommen → Markierung
  state.resetAt = state.u;
  persist();
  if (syncHook) syncHook();
}

const newer = (a, b) => (!a ? b : !b ? a : (b.u || b.at || 0) > (a.u || a.at || 0) ? b : a);

// Führt zwei Stände zusammen: pro Eintrag gewinnt der neuere, Tages-XP = Maximum.
export function merge(a, b) {
  a = { ...blank(), ...a };
  b = { ...blank(), ...b };
  // Ein Reset auf einem Gerät verwirft alles, was älter ist
  const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
  const out = blank();
  if (resetAt) out.resetAt = resetAt;
  const fresh = (x) => x && (x.u || x.at || 0) >= resetAt;
  for (const f of ['lessons', 'cards', 'flagged']) {
    const keys = new Set([...Object.keys(a[f]), ...Object.keys(b[f])]);
    for (const k of keys) {
      const v = newer(a[f][k], b[f][k]);
      if (fresh(v)) out[f][k] = v;
    }
  }
  const resetDay = resetAt ? dayKey(new Date(resetAt)) : '';
  for (const k of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    if (k < resetDay) continue;
    out.days[k] = Math.max(a.days[k] || 0, b.days[k] || 0);
  }
  out.u = Math.max(a.u || 0, b.u || 0);
  return out;
}

export function addXp(n) {
  const d = dayKey();
  state.days[d] = (state.days[d] || 0) + n;
}

export function streak() {
  const d = new Date();
  if (!state.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (state.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const todayXp = () => state.days[dayKey()] || 0;
export const totalXp = () => Object.values(state.days).reduce((a, b) => a + b, 0);

export function dueCards(now = Date.now()) {
  return Object.entries(state.cards).filter(([, c]) => c.due <= now).sort((x, y) => x[1].due - y[1].due);
}

// Einstellungen bleiben pro Gerät (nicht synchronisiert)
const SKEY = 'goftogu.settings.v1';
const defaults = { autoplay: true, speakPause: true, rate: 1, reviewLimit: 20, autoDownload: true };
export function settings() {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...defaults }; }
}
export function setSettings(patch) {
  const s = { ...settings(), ...patch };
  try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* egal */ }
  return s;
}
