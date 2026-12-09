#!/usr/bin/env node
// Erzeugt die Aufnahmen mit ElevenLabs v3 – in Etappen, passend zum Free-Plan.
//
//   npx tsx tools/persisch/generate-audio.mjs --dry-run           zeigt, was fehlt und was es kostet
//   npx tsx tools/persisch/generate-audio.mjs         erzeugt so viel wie das Restguthaben erlaubt
//   npx tsx tools/persisch/generate-audio.mjs --lessons 1-3       nur bestimmte Lektionen
//   npx tsx tools/persisch/generate-audio.mjs --budget 1500       höchstens so viele Credits verbrauchen
//   npx tsx tools/persisch/generate-audio.mjs --redo flagged      in der App als fehlerhaft markierte neu erzeugen
//   npx tsx tools/persisch/generate-audio.mjs --redo l03          eine Lektion komplett neu erzeugen
//   npx tsx tools/persisch/generate-audio.mjs --test    eine Probeaufnahme je Stimme (tools/persisch/probe-*.mp3)
//   npx tsx tools/persisch/generate-audio.mjs --push              danach committen und zu GitHub pushen
//
// (mit `npx tsx`, weil die Übungslogik als TypeScript in src/persisch/ steht; kurz: npm run audio:fa -- …)
//
// API-Schlüssel: Umgebungsvariable ELEVENLABS_API_KEY oder macOS-Schlüsselbund
//   security add-generic-password -a "$USER" -s elevenlabs-api -w
// (fragt den Schlüssel verdeckt ab – er landet nie in einer Datei des Projekts)

import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lessons } from '../../content/persisch/course.js';
import { audioItems } from '../../src/persisch/steps.ts';
import { writeAudioMap } from './audio-map.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIO_DIR = join(ROOT, 'audio');
const INDEX = join(AUDIO_DIR, 'index.json');
const CONFIG = JSON.parse(readFileSync(join(ROOT, 'tools', 'persisch', 'voices.json'), 'utf8'));
const API = 'https://api.elevenlabs.io/v1';
const RESERVE = 50; // Credits, die übrig bleiben sollen

// ── Argumente
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : null; };
const DRY = !!opt('--dry-run');
const PUSH = !!opt('--push');
const TEST = !!opt('--test');
const PRUNE = !!opt('--prune');
const budgetArg = opt('--budget') ? Number(opt('--budget')) : Infinity;
const redo = opt('--redo');
const lessonFilter = parseLessons(opt('--lessons'));

function parseLessons(v) {
  if (!v || v === true) return null;
  const set = new Set();
  for (const part of String(v).split(',')) {
    const [a, b] = part.split('-').map((x) => parseInt(x.replace(/\D/g, ''), 10));
    for (let n = a; n <= (b || a); n++) set.add(`l${String(n).padStart(2, '0')}`);
  }
  return set;
}

// ── Helfer
function apiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  try {
    return execFileSync('security', ['find-generic-password', '-s', 'elevenlabs-api', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    console.error('Kein ElevenLabs-Schlüssel gefunden. Einmalig im Schlüsselbund speichern:\n  security add-generic-password -a "$USER" -s elevenlabs-api -w');
    process.exit(1);
  }
}

const loadIndex = () => (existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : { model: CONFIG.model, items: {}, revs: {} });
function saveIndex(idx) {
  const sorted = Object.fromEntries(Object.entries(idx.items).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(INDEX, JSON.stringify({ model: CONFIG.model, updated: new Date().toISOString(), items: sorted, revs: idx.revs || {} }, null, 1) + '\n');
}

function fileName(voiceKey, fa, rev = 0) {
  const v = CONFIG.voices[voiceKey];
  const h = createHash('sha1').update(`${v.id}|${CONFIG.model}|${fa}|${rev}`).digest('hex').slice(0, 12);
  return `${voiceKey}-${h}.mp3`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function credits(key) {
  const r = await fetch(`${API}/user/subscription`, { headers: { 'xi-api-key': key } });
  if (!r.ok) return null;
  const j = await r.json();
  return { used: j.character_count, limit: j.character_limit, tier: j.tier, reset: j.next_character_count_reset_unix };
}

async function tts(key, voiceKey, text) {
  const v = CONFIG.voices[voiceKey];
  if (!v?.id || v.id.startsWith('HIER')) throw new Error(`Stimme „${voiceKey}“ hat noch keine voice_id in tools/persisch/voices.json`);
  const body = { text, model_id: CONFIG.model, voice_settings: { stability: CONFIG.stability ?? 0.5 } };
  if (CONFIG.language_code) body.language_code = CONFIG.language_code;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(`${API}/text-to-speech/${v.id}?output_format=${CONFIG.format || 'mp3_44100_64'}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify(body),
    });
    if (r.ok) {
      const cost = Number(r.headers.get('character-cost') || r.headers.get('x-character-count') || text.length);
      return { buf: Buffer.from(await r.arrayBuffer()), cost };
    }
    const txt = await r.text();
    let detail = txt;
    try { const j = JSON.parse(txt); detail = j.detail?.message || j.detail?.status || JSON.stringify(j.detail || j); } catch { /* Text */ }
    if (r.status === 429 || r.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    if (r.status === 400 && body.language_code && /language/i.test(detail)) { delete body.language_code; continue; }
    const e = new Error(`${r.status}: ${detail}`);
    e.status = r.status;
    e.quota = /quota|credits|limit/i.test(detail);
    throw e;
  }
  throw new Error('ElevenLabs antwortet nicht (zu viele Versuche)');
}

function flaggedKeys() {
  // Markierungen aus dem privaten Fortschritts-Repo (gh CLI muss angemeldet sein)
  const repo = CONFIG.progressRepo;
  try {
    const owner = execFileSync('gh', ['api', 'user', '-q', '.login'], { encoding: 'utf8' }).trim();
    const out = execFileSync('gh', ['api', `repos/${owner}/${repo}/contents/progress.json`, '-q', '.content'], { encoding: 'utf8' });
    const p = JSON.parse(Buffer.from(out.replace(/\s/g, ''), 'base64').toString('utf8'));
    return Object.entries(p.flagged || {}).filter(([, f]) => f.on).map(([k]) => k);
  } catch (e) {
    console.error(`Markierungen konnten nicht geladen werden (gh angemeldet? Repo ${repo} vorhanden?): ${e.message}`);
    process.exit(1);
  }
}

// ── Hauptprogramm
const idx = loadIndex();
idx.revs ||= {};
const all = audioItems(lessons);

if (TEST) {
  const key = apiKey();
  const sample = 'سلام! من دارم فارسی یاد می‌گیرم. ببخشید، مترو کجاست؟';
  for (const vk of Object.keys(CONFIG.voices)) {
    const { buf, cost } = await tts(key, vk, sample);
    const out = join(ROOT, 'tools', 'persisch', `probe-${vk}.mp3`);
    writeFileSync(out, buf);
    console.log(`✓ ${vk} (${CONFIG.voices[vk].name}) → ${out}  [${cost} Credits]`);
  }
  console.log('Anhören mit:  afplay tools/persisch/probe-f.mp3');
  process.exit(0);
}

if (redo) {
  const targets = redo === 'flagged' ? new Set(flaggedKeys())
    : new Set(all.filter((x) => x.lessonId === parseLessonId(redo)).map((x) => `${x.voice}|${x.fa}`));
  if (!targets.size) { console.log('Nichts zum Neu-Erzeugen.'); process.exit(0); }
  for (const k of targets) {
    if (idx.items[k]) { idx.revs[k] = (idx.revs[k] || 0) + 1; delete idx.items[k]; }
  }
  console.log(`${targets.size} Aufnahmen werden neu erzeugt.`);
}
function parseLessonId(v) { return `l${String(parseInt(String(v).replace(/\D/g, ''), 10)).padStart(2, '0')}`; }

const missing = all.filter((x) => {
  if (lessonFilter && !lessonFilter.has(x.lessonId)) return false;
  const f = idx.items[`${x.voice}|${x.fa}`];
  return !f || !existsSync(join(AUDIO_DIR, f));
});
const need = missing.reduce((a, x) => a + x.fa.length, 0);
console.log(`Fehlend: ${missing.length} Aufnahmen, ca. ${need} Credits (v3: etwa 1 Credit pro Zeichen).`);

if (DRY) {
  const per = {};
  for (const x of missing) { per[x.lessonId] ||= { n: 0, c: 0 }; per[x.lessonId].n++; per[x.lessonId].c += x.fa.length; }
  for (const [l, v] of Object.entries(per)) console.log(`  ${l}: ${v.n} Aufnahmen, ${v.c} Credits`);
  process.exit(0);
}
if (!missing.length) { console.log('✓ Alles vorhanden.'); finish(0); }

const key = apiKey();
const cr = await credits(key);
let budget = budgetArg;
if (cr) {
  const left = cr.limit - cr.used;
  console.log(`ElevenLabs (${cr.tier}): ${left} von ${cr.limit} Credits übrig${cr.reset ? `, Reset am ${new Date(cr.reset * 1000).toLocaleDateString('de-DE')}` : ''}.`);
  budget = Math.min(budget, left - RESERVE);
} else {
  console.log('Guthaben nicht abrufbar (Schlüssel ohne „User: Read“?) – nutze nur --budget.');
  if (!Number.isFinite(budget)) budget = 1000;
}
if (budget <= 0) { console.log('Kein Guthaben mehr in diesem Monat. Nächste Etappe nach dem Reset.'); process.exit(0); }

mkdirSync(AUDIO_DIR, { recursive: true });
let spent = 0;
let made = 0;
for (const x of missing) {
  const est = x.fa.length;
  if (spent + est > budget) { console.log(`\nBudget erreicht (${spent} Credits). Rest folgt in der nächsten Etappe.`); break; }
  const k = `${x.voice}|${x.fa}`;
  const f = fileName(x.voice, x.fa, idx.revs[k] || 0);
  try {
    const { buf, cost } = await tts(key, x.voice, x.fa);
    writeFileSync(join(AUDIO_DIR, f), buf);
    idx.items[k] = f;
    saveIndex(idx); // nach jeder Datei speichern – Abbrüche verlieren nichts
    spent += cost;
    made++;
    console.log(`✓ ${x.lessonId} ${x.voice} ${x.t.padEnd(40)} ${String(cost).padStart(3)} Cr.`);
  } catch (e) {
    console.error(`✗ ${x.lessonId} ${x.t}: ${e.message}`);
    if (e.quota || e.status === 401 || e.status === 402 || e.status === 403) {
      if (/library|free/i.test(e.message)) console.error('  → Free-Accounts können Stimmen aus der Voice Library nicht per API nutzen. Nimm eine selbst designte Stimme (siehe README).');
      break;
    }
  }
}
console.log(`\n${made} Aufnahmen erzeugt, ${spent} Credits verbraucht. Noch fehlend: ${missing.length - made}.`);
finish(made);

function finish(madeCount) {
  if (PRUNE) {
    const used = new Set(Object.values(loadIndex().items));
    for (const f of readdirSync(AUDIO_DIR)) if (f.endsWith('.mp3') && !used.has(f)) { unlinkSync(join(AUDIO_DIR, f)); console.log(`entfernt: ${f}`); }
  }
  // neue Dateien in die App bündeln
  if (madeCount || PRUNE) console.log(`src/persisch/audioFiles.ts: ${writeAudioMap()} Aufnahmen`);
  if (PUSH && madeCount) {
    const git = (...a) => execFileSync('git', a, { cwd: ROOT, stdio: 'inherit' });
    git('add', 'audio', 'src/persisch/audioFiles.ts');
    git('commit', '-m', `Audio: ${madeCount} neue Aufnahmen`);
    git('push');
    console.log('✓ Gepusht. In die iPhone-App kommen die Aufnahmen mit dem nächsten Bauen, in die Web-App mit „npm run build:web“.');
  } else if (madeCount) {
    console.log('Veröffentlichen:  git add audio src/persisch/audioFiles.ts && git commit -m "Audio" && git push   (oder nächstes Mal mit --push)');
  }
  process.exit(0);
}
