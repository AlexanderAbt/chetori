// Audio-Wiedergabe der vorab generierten ElevenLabs-Dateien
const AUDIO_CACHE = 'chetori-audio';
let index = { items: {} };
let byFa = new Map();

function setIndex(j) {
  index = j && j.items ? j : { items: {} };
  byFa = new Map();
  for (const [k, file] of Object.entries(index.items)) {
    const fa = k.slice(k.indexOf('|') + 1);
    if (!byFa.has(fa)) byFa.set(fa, file);
  }
}

export async function loadIndex() {
  try {
    const r = await fetch('audio/index.json', { cache: 'no-cache' });
    if (r.ok) { setIndex(await r.json()); return; }
  } catch { /* offline */ }
  try {
    const c = await caches.match('audio/index.json', { ignoreSearch: true });
    if (c) setIndex(await c.json());
  } catch { /* nichts */ }
}

export function file(fa, voice) {
  return index.items[`${voice}|${fa}`] || byFa.get(fa) || null;
}
export const has = (fa, voice) => !!file(fa, voice);
export const stats = () => ({ files: new Set(Object.values(index.items)).size });
export const allFiles = () => [...new Set(Object.values(index.items))];

const el = new Audio();
el.preload = 'auto';
let pending = null;

export function stop() {
  el.pause();
  if (pending) { const p = pending; pending = null; p({ ok: false, interrupted: true }); }
}

// Spielt eine Aufnahme; Promise löst nach dem Ende auf ({ok, duration})
export function play(fa, voice, { rate = 1 } = {}) {
  const f = file(fa, voice);
  stop();
  if (!f) return Promise.resolve({ ok: false, missing: true });
  return new Promise((resolve) => {
    pending = resolve;
    const done = (ok) => {
      if (pending !== resolve) return;
      pending = null;
      resolve({ ok, duration: el.duration || 0 });
    };
    el.onended = () => done(true);
    el.onerror = () => done(false);
    el.src = `audio/${f}`;
    el.defaultPlaybackRate = rate;
    el.playbackRate = rate;
    el.preservesPitch = true;
    el.webkitPreservesPitch = true;
    const p = el.play();
    if (p) p.catch(() => done(false));
  });
}

// Lädt alle Audiodateien in den Offline-Speicher
export async function cacheAll(onProgress = () => {}) {
  if (!('caches' in window)) return { done: 0, total: 0 };
  const cache = await caches.open(AUDIO_CACHE);
  const files = allFiles();
  const missing = [];
  for (const f of files) if (!(await cache.match(`audio/${f}`, { ignoreSearch: true }))) missing.push(f);
  let done = files.length - missing.length;
  onProgress(done, files.length);
  let i = 0;
  const worker = async () => {
    while (i < missing.length) {
      const f = missing[i++];
      try {
        const r = await fetch(`audio/${f}`);
        if (r.ok) await cache.put(`audio/${f}`, r);
      } catch { /* später nochmal */ }
      onProgress(++done, files.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { done, total: files.length };
}

export async function cachedCount() {
  if (!('caches' in window)) return 0;
  const cache = await caches.open(AUDIO_CACHE);
  const keys = await cache.keys();
  const want = new Set(allFiles().map((f) => `audio/${f}`));
  return keys.filter((k) => want.has(new URL(k.url).pathname.split('/').slice(-2).join('/'))).length;
}
