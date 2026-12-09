#!/usr/bin/env node
// Prüft die Kursinhalte und baut testweise jede Lektion.  npx tsx tools/persisch/validate.mjs
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const fileArg = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : null;
const course = await import('../../content/persisch/course.js').catch((e) => (fileArg ? { units: [], sounds: [], lessons: [] } : Promise.reject(e)));
const { units, sounds } = course;
const lessons = fileArg ? (await import(pathToFileURL(resolve(fileArg)).href)).default : course.lessons;
import { lessonItems, buildSteps, audioItems } from '../../src/persisch/steps.ts';
import { norm, tokens } from '../../src/persisch/util.ts';

let errors = 0;
const err = (m) => { errors++; console.error('✗', m); };
const keys = new Set();
const ids = new Set();

for (const l of lessons) {
  if (ids.has(l.id)) err(`doppelte Lektion ${l.id}`);
  ids.add(l.id);
  if (!fileArg && !units.find((u) => u.id === l.unit)) err(`${l.id}: unbekannte Unit ${l.unit}`);
  if (!/^l\d{2,3}$/.test(l.id)) err(`${l.id}: Lektions-ID muss l13 … l100 heißen`);
  if (!l.title || !l.subtitle || !l.intro) err(`${l.id}: title/subtitle/intro fehlt`);
  if (l.words.length < 4) err(`${l.id}: zu wenige Wörter (${l.words.length})`);
  if (l.sentences.length < 4) err(`${l.id}: zu wenige Sätze (${l.sentences.length})`);
  if (l.dialog.lines.length < 5) err(`${l.id}: Dialog zu kurz`);
  if (l.dialog.lines.filter((x) => x.s === l.dialog.learner).length < 2) err(`${l.id}: Lerner hat < 2 Dialogzeilen`);
  for (const x of l.dialog.lines) if (!l.dialog.voices[x.s] || !l.dialog.names[x.s]) err(`${l.id}: Sprecher ${x.s} ohne Stimme/Namen`);
  for (const s of l.sentences) if (!s.gap) err(`${l.id}: Satz ohne gap: ${s.t}`);
  for (const it of [...l.words, ...l.sentences, ...l.dialog.lines]) {
    if (/\d/.test(it.fa || '')) err(`${l.id}: Ziffern in fa (ausschreiben): ${it.t}`);
    if (/[\u0660-\u0669\u06F0-\u06F9]/.test(it.fa || '')) err(`${l.id}: persische Ziffern in fa: ${it.t}`);
    if (/[A-Za-z]/.test(it.fa || '')) err(`${l.id}: lateinische Buchstaben in fa: ${it.t}`);
    if (/'/.test(it.t)) err(`${l.id}: gerader Apostroph in t (bitte ’ verwenden): ${it.t}`);
  }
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
if (!fileArg) for (const s of sounds) for (const e of s.ex) if (!allWords.has(e)) err(`Aussprache „${s.sym}“: Beispiel „${e}“ ist kein Kurswort`);

const items = audioItems(lessons);
const chars = items.reduce((a, x) => a + x.fa.length, 0);
console.log(`${lessons.length} Lektionen · ${keys.size} Karten · ${items.length} Audio-Einträge · ${chars} Zeichen für TTS`);
for (const l of lessons) {
  const li = items.filter((x) => x.lessonId === l.id);
  console.log(`  ${l.id} ${l.title.padEnd(26)} ${String(li.length).padStart(3)} Audios  ${String(li.reduce((a, x) => a + x.fa.length, 0)).padStart(4)} Zeichen`);
}
if (errors) { console.error(`\n${errors} Fehler`); process.exit(1); }
console.log('\n✓ Alles in Ordnung');
