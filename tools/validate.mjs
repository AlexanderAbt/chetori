#!/usr/bin/env node
// Prüft die Kursinhalte und baut testweise jede Lektion.  node tools/validate.mjs
import { lessons, units, sounds } from '../content/course.js';
import { lessonItems, buildSteps, audioItems } from '../js/steps.js';
import { norm, tokens } from '../js/util.js';

let errors = 0;
const err = (m) => { errors++; console.error('✗', m); };
const keys = new Set();
const ids = new Set();

for (const l of lessons) {
  if (ids.has(l.id)) err(`doppelte Lektion ${l.id}`);
  ids.add(l.id);
  if (!units.find((u) => u.id === l.unit)) err(`${l.id}: unbekannte Unit ${l.unit}`);
  const { words, sentences, lines } = lessonItems(l);
  for (const it of [...words, ...sentences, ...lines]) {
    if (!it.t || !it.fa || !it.de) err(`${it.key}: t/fa/de fehlt`);
    if (/[؀-ۿ]/.test(it.t)) err(`${it.key}: persische Schrift in der Umschrift`);
    if (it.fa && !/[؀-ۿ]/.test(it.fa)) err(`${it.key}: fa ist keine persische Schrift`);
  }
  for (const it of [...words, ...sentences]) {
    if (keys.has(it.key)) err(`doppelter Schlüssel ${it.key}`);
    keys.add(it.key);
  }
  for (const s of sentences) {
    if (s.gap && !tokens(s.t).some((x) => norm(x) === norm(s.gap))) err(`${s.key}: Lücke „${s.gap}“ kommt im Satz nicht vor`);
  }
  if (!lines.some((x) => x.mine)) err(`${l.id}: Dialog ohne Lerner-Zeilen`);
  for (const tip of l.tips || []) {
    if (tip.after !== 'words' && !(tip.after >= 1 && tip.after <= sentences.length)) err(`${l.id}: Tipp „${tip.title}“ hängt an ungültiger Stelle ${tip.after}`);
  }
  for (let run = 0; run < 30; run++) {
    const steps = buildSteps(l, lessons, () => run % 2 === 0);
    for (const s of steps) {
      if (s.options) {
        const n = new Set(s.options.map((o) => norm(typeof o === 'string' ? o : (s.type === 'quiz-meaning' ? o.de : o.t))));
        if (n.size !== s.options.length) err(`${l.id}/${s.type}: doppelte Antwortoptionen`);
        if (s.options.length < 3 && s.type !== 'cloze') err(`${l.id}/${s.type}: zu wenig Optionen`);
      }
      if (s.type === 'cloze' && s.gapIndex < 0) err(`${l.id}: Lücke nicht gefunden`);
    }
  }
}

const allWords = new Set(lessons.flatMap((l) => l.words.map((w) => w.t)));
for (const s of sounds) for (const e of s.ex) if (!allWords.has(e)) err(`Aussprache „${s.sym}“: Beispiel „${e}“ ist kein Kurswort`);

const items = audioItems(lessons);
const chars = items.reduce((a, x) => a + x.fa.length, 0);
console.log(`${lessons.length} Lektionen · ${keys.size} Karten · ${items.length} Audio-Einträge · ${chars} Zeichen für TTS`);
for (const l of lessons) {
  const li = items.filter((x) => x.lessonId === l.id);
  console.log(`  ${l.id} ${l.title.padEnd(26)} ${String(li.length).padStart(3)} Audios  ${String(li.reduce((a, x) => a + x.fa.length, 0)).padStart(4)} Zeichen`);
}
if (errors) { console.error(`\n${errors} Fehler`); process.exit(1); }
console.log('\n✓ Alles in Ordnung');
