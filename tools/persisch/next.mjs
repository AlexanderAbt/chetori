// Zeigt die nächsten n Sammel-Aufnahmen, die noch nicht im Protokoll stehen
import { readFileSync } from 'node:fs';
const n = Number(process.argv[2] || 10);
const led = readFileSync(new URL('./raw/ledger.txt', import.meta.url), 'utf8');
const started = new Set(led.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(' ')[0]));
const b = JSON.parse(readFileSync(new URL('./batches.json', import.meta.url), 'utf8')).filter((x) => !started.has(x.id));
console.log(`noch ${b.length} Aufnahmen offen, ${b.reduce((a, x) => a + x.chars, 0)} Zeichen`);
for (const x of b.slice(0, n)) console.log(`${x.id} ${x.voice}\n${x.prompt}`);
