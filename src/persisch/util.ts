/**
 * Kleine Helfer des Persisch-Kurses: Text vergleichen, mischen, Datum, kanonisches JSON.
 * Ohne Oberfläche, wird auch von den Werkzeugen in `tools/persisch/` benutzt.
 */

const PUNCT = /[.,!?;:،؛؟"„“”()…–]/g;

/** Für Vergleiche: klein, ohne Satzzeichen, einfache Leerzeichen. */
export const norm = (s: string): string => String(s).toLowerCase().replace(PUNCT, ' ').replace(/\s+/g, ' ').trim();

/** Wörter eines Satzes ohne Satzzeichen. */
export const tokens = (s: string): string[] => String(s).replace(PUNCT, ' ').split(/\s+/).filter(Boolean);

export function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** n Elemente aus `pool`, deren Text (`key(x)`) sich von allen `exclude`-Texten und untereinander unterscheidet. */
export function pickDistinct<T>(pool: readonly T[], n: number, exclude: readonly (T | string)[] = [], key: (x: T) => string = (x) => String(x)): T[] {
  const seen = new Set(exclude.map((x) => norm(typeof x === 'string' ? x : key(x))));
  const out: T[] = [];
  for (const x of shuffle(pool)) {
    const k = norm(key(x));
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(x);
    if (out.length >= n) break;
  }
  return out;
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Kalendertag als „2026-12-09“ (Ortszeit). */
export function dayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Kanonisches JSON (sortierte Schlüssel) für Vergleiche. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return (
      '{' +
      Object.keys(o)
        .sort()
        .filter((k) => o[k] !== undefined)
        .map((k) => JSON.stringify(k) + ':' + canonical(o[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(v);
}
