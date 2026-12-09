#!/usr/bin/env node
// Plant Sammel-Aufnahmen: pro Lektion und Stimme ein Text mit allen fehlenden Einträgen,
// getrennt durch deutliche Pausen. Die Aufnahme wird danach mit split-batch.mjs zerschnitten.
//   npx tsx tools/persisch/batches.mjs [--lessons 1-50] [--budget 30000]  → schreibt tools/persisch/batches.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lessons } from '../../content/persisch/course.js';
import { audioItems } from '../../src/persisch/steps.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const idx = existsSync(join(ROOT, 'audio/index.json')) ? JSON.parse(readFileSync(join(ROOT, 'audio/index.json'), 'utf8')) : { items: {} };
const args = process.argv.slice(2);
const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const budget = Number(arg('--budget') || Infinity);
const MAX_ITEMS = Number(arg('--max') || 12);
export const SEP = ' … … ';

let range = null;
if (arg('--lessons')) {
  const [a, b] = arg('--lessons').split('-').map(Number);
  range = new Set(Array.from({ length: (b || a) - a + 1 }, (_, i) => `l${String(a + i).padStart(2, '0')}`));
}

const missing = audioItems(lessons).filter((x) => (!range || range.has(x.lessonId)) && !idx.items[`${x.voice}|${x.fa}`]);
const end = (s) => (/[.!?؟…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const batches = [];
let total = 0;
for (const l of lessons) {
  for (const voice of ['f', 'm']) {
    const items = missing.filter((x) => x.lessonId === l.id && x.voice === voice);
    for (let i = 0; i < items.length; i += MAX_ITEMS) {
      const chunk = items.slice(i, i + MAX_ITEMS);
      const prompt = chunk.map((x) => end(x.fa)).join(SEP);
      if (total + prompt.length > budget) { finish(); process.exit(0); }
      total += prompt.length;
      batches.push({ id: `${l.id}-${voice}-${i / MAX_ITEMS + 1}`, lessonId: l.id, voice, chars: prompt.length, items: chunk.map((x) => ({ fa: x.fa, t: x.t })), prompt });
    }
  }
}
finish();

function finish() {
  writeFileSync(join(ROOT, 'tools/persisch/batches.json'), JSON.stringify(batches, null, 1));
  console.log(`${batches.length} Sammel-Aufnahmen, ${batches.reduce((a, b) => a + b.items.length, 0)} Einträge, ${total} Zeichen`);
}
