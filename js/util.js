export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const PUNCT = /[.,!?;:،؛؟"„“”()…–]/g;
export const norm = (s) => String(s).toLowerCase().replace(PUNCT, ' ').replace(/\s+/g, ' ').trim();
export const tokens = (s) => String(s).replace(PUNCT, ' ').split(/\s+/).filter(Boolean);

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// n Elemente aus pool, deren Text (key(x)) sich von allen exclude-Texten und untereinander unterscheidet
export function pickDistinct(pool, n, exclude = [], key = (x) => x) {
  const seen = new Set(exclude.map((x) => norm(typeof x === "string" ? x : key(x))));
  const out = [];
  for (const x of shuffle(pool)) {
    const k = norm(key(x));
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(x);
    if (out.length >= n) break;
  }
  return out;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Kanonisches JSON (sortierte Schlüssel) für Vergleiche
export function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined)
      .map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}
