/**
 * Satzkarte aus einem Fehler: Welcher Teil der Verbesserung ist neu? Dieser Teil wird auf der
 * Karte eingetippt, der Rest des Satzes steht als Lückentext daneben.
 */
const EDGE_PUNCT = /^[\s,.;:!?…«»"“”()]+|[\s,.;:!?…«»"“”()]+$/g;
const tokenKey = (token: string) => token.toLowerCase().replace(/’/g, "'").replace(EDGE_PUNCT, '');

/**
 * Liefert den geänderten Teil der Verbesserung `fix` gegenüber dem Original `quote`, Wort für
 * Wort verglichen (Groß/Klein und Satzzeichen am Rand zählen nicht). Kein Ergebnis, wenn sich
 * nichts geändert hat, nur etwas gestrichen wurde, mehr als `maxWords` Wörter neu sind oder die
 * Lücke im Satz nicht eindeutig wäre. Die Lücke ist immer ein Teilstück von `fix` mit
 * vereinheitlichten Leerzeichen.
 */
export function clozeOf(quote: string, fix: string, maxWords = 5): string | undefined {
  const fixed = fix.trim().replace(/\s+/g, ' ');
  const a = quote.trim().split(/\s+/).filter(Boolean);
  const b = fixed ? fixed.split(' ') : [];
  if (b.length === 0) return undefined;
  let p = 0;
  while (p < a.length && p < b.length && tokenKey(a[p]) === tokenKey(b[p])) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && tokenKey(a[a.length - 1 - s]) === tokenKey(b[b.length - 1 - s])) s++;
  const middle = b.slice(p, b.length - s);
  if (middle.length === 0 || middle.length > maxWords) return undefined;
  const raw = middle.join(' ');
  const cloze = raw.replace(EDGE_PUNCT, '');
  if (!cloze) return undefined;
  const start = (p > 0 ? b.slice(0, p).join(' ').length + 1 : 0) + raw.indexOf(cloze);
  // Die Karte setzt die Lücke an die erste Fundstelle: Sie muss die richtige sein.
  return fixed.indexOf(cloze) === start ? cloze : undefined;
}
