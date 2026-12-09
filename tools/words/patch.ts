/**
 * Wendet Korrekturen auf die Wort-Stapel an.
 *
 *   tsx tools/words/patch.ts <datei.json> [...]
 *
 * Eine Korrektur-Datei ist eine Liste von { id, set?: {Feld: Wert}, unset?: [Feld], reason? }.
 * Nach dem Anwenden läuft der Prüfer über alle Stapel.
 *
 * Für den Bau nicht nötig: tools/lib/pack.ts wendet beim Laden alle Dateien aus content/words/patches
 * an (nach Namen sortiert, spätere gewinnen). Dieses Werkzeug schreibt sie nur fest in die Stapel.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const WORDS = join(__dirname, '..', '..', 'content', 'words');
type Patch = { id: string; set?: Record<string, unknown>; unset?: string[]; reason?: string };

const files = process.argv.slice(2);
const patches = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Patch[]);
const byId = new Map<string, Patch[]>();
for (const p of patches) byId.set(p.id, [...(byId.get(p.id) ?? []), p]);

let applied = 0;
for (const file of readdirSync(WORDS).filter((f) => /^batch-\d+\.json$/.test(f))) {
  const path = join(WORDS, file);
  const words = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>[];
  let changed = false;
  for (const w of words) {
    for (const p of byId.get(w.id as string) ?? []) {
      for (const [k, v] of Object.entries(p.set ?? {})) w[k] = v;
      for (const k of p.unset ?? []) delete w[k];
      changed = true;
      applied++;
      byId.delete(w.id as string);
    }
  }
  if (changed) writeFileSync(path, JSON.stringify(words, null, 1));
}
console.log(`${applied} Korrekturen angewendet`);
if (byId.size) console.log(`Unbekannte IDs: ${[...byId.keys()].join(', ')}`);
