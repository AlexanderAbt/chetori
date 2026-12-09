#!/usr/bin/env node
// Zerschneidet eine Sammel-Aufnahme an den Pausen in Einzelaufnahmen und trägt sie in audio/index.json ein.
//   npx tsx tools/persisch/split-batch.mjs <batch-id> <datei.mp3> [--dry]
// Sicherheitsprüfung: Anzahl der Stücke muss stimmen und ihre Länge zur Textlänge passen –
// sonst wird nichts eingetragen.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeAudioMap } from './audio-map.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [id, src, flag] = process.argv.slice(2);
const DRY = flag === '--dry';
const batch = JSON.parse(readFileSync(join(ROOT, 'tools/persisch/batches.json'), 'utf8')).find((b) => b.id === id);
if (!batch) { console.error(`Batch ${id} nicht gefunden`); process.exit(2); }
const cfg = JSON.parse(readFileSync(join(ROOT, 'tools/persisch/voices.json'), 'utf8'));
const N = batch.items.length;

// PCM laden (mono, 16 kHz) und Lautstärke in 10-ms-Fenstern messen
const SR = 16000;
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
const WIN = SR / 100;
const rms = [];
for (let i = 0; i + WIN <= samples.length; i += WIN) {
  let s = 0;
  for (let j = i; j < i + WIN; j++) s += samples[j] * samples[j];
  rms.push(Math.sqrt(s / WIN));
}
const peak = Math.max(...rms);
const thr = Math.max(peak * 0.04, 80); // ~ -28 dB unter Spitze
const loud = rms.map((v) => v > thr);

// Stille-Abschnitte finden (≥ 120 ms), Ränder ausgenommen
const gaps = [];
let i = 0;
const first = loud.indexOf(true);
const last = loud.lastIndexOf(true);
for (i = first; i <= last; i++) {
  if (!loud[i]) {
    let j = i;
    while (j <= last && !loud[j]) j++;
    if (j - i >= 12) gaps.push({ start: i, end: j, len: j - i });
    i = j;
  }
}
// Schnittstellen per dynamischer Optimierung wählen: Jedes Stück soll so lang sein,
// wie es seine Textlänge erwarten lässt; lange Pausen werden als Grenze bevorzugt.
const letters = (s) => s.replace(/[\s.,!?؟،…\u200c]/g, '').length;
const inner = (s) => (s.trim().replace(/[.!?؟…]+$/, '').match(/[.!?؟،,]/g) || []).length;
const PAUSE = 30; // erwartete Pause je innerem Satzzeichen (in 10-ms-Einheiten)
const speech = (last + 1 - first) - 0; // grob: Gesamtlänge
const L = batch.items.map((x) => letters(x.fa));
const P = batch.items.map((x) => inner(x.fa));
const sepTotal = gaps.length ? 0 : 0;
// Rate aus Gesamtdauer abzüglich typischer Trennpausen schätzen
const G = gaps.length;
let segs = [];
let cuts = [];
if (N === 1) {
  segs = [{ a: first, b: last + 1 }];
} else if (G >= N - 1) {
  const sortedG = [...gaps].sort((a, b) => b.len - a.len);
  const sepGuess = sortedG.slice(0, N - 1).reduce((a, g) => a + g.len, 0);
  const BASE = 22; // fester Anteil pro Eintrag (~220 ms: Ein-/Ausklingen)
  const rate = (speech - sepGuess - P.reduce((a, b) => a + b, 0) * PAUSE - N * BASE) / L.reduce((a, b) => a + b, 0);
  const expect = L.map((l, k) => BASE + l * rate + P[k] * PAUSE);
  const maxGap = sortedG[0].len;
  // dp[k][j]: beste Kosten, wenn Eintrag k nach Lücke j endet (j = Index in gaps)
  const startOf = (j) => (j < 0 ? first : gaps[j].end);
  const cost = (k, a, b) => { const r = Math.log(Math.max(1, b - a) / expect[k]); return r * r; };
  const INF = 1e18;
  const dp = Array.from({ length: N }, () => new Array(G + 1).fill(INF));
  const back = Array.from({ length: N }, () => new Array(G + 1).fill(-2));
  // Eintrag 0 endet an Lücke j
  for (let j = 0; j < G; j++) { dp[0][j] = cost(0, first, gaps[j].start) - 0.8 * (gaps[j].len / maxGap); back[0][j] = -1; }
  for (let k = 1; k < N - 1; k++) {
    for (let j = k; j < G; j++) {
      for (let i = k - 1; i < j; i++) {
        if (dp[k - 1][i] >= INF) continue;
        const c = dp[k - 1][i] + cost(k, gaps[i].end, gaps[j].start) - 0.8 * (gaps[j].len / maxGap);
        if (c < dp[k][j]) { dp[k][j] = c; back[k][j] = i; }
      }
    }
  }
  // letzter Eintrag läuft bis zum Ende
  let best = INF; let bj = -1;
  for (let i = N - 2; i < G; i++) {
    if (dp[N - 2][i] >= INF) continue;
    const c = dp[N - 2][i] + cost(N - 1, gaps[i].end, last + 1);
    if (c < best) { best = c; bj = i; }
  }
  const chosen = [];
  for (let k = N - 2, j = bj; k >= 0; j = back[k][j], k--) chosen.unshift(j);
  cuts = chosen.map((j) => gaps[j]);
  const bounds = [first, ...cuts.flatMap((g) => [g.start, g.end]), last + 1];
  for (let k = 0; k < bounds.length; k += 2) segs.push({ a: bounds[k], b: bounds[k + 1] });
  var expectArr = expect;
}

const weakest = cuts.length ? Math.min(...cuts.map((g) => g.len)) : 0;
const report = { id, items: N, gapsFound: gaps.length, weakestCut: weakest * 10, durations: segs.map((s) => (s.b - s.a) * 10) };
const ratios = segs.map((s, k) => (expectArr ? (s.b - s.a) / expectArr[k] : 1));
const odd = ratios.map((r, k) => (r > 1.9 || r < (L[k] <= 3 ? 0.38 : 0.5) ? k : -1)).filter((k) => k >= 0);
const ok = segs.length === N && (N === 1 || (cuts.length === N - 1 && weakest >= 20)) && odd.length === 0;
report.ratios = ratios.map((r) => Math.round(r * 100) / 100);
report.ok = ok;
report.odd = odd.map((k) => batch.items[k].t);
console.log(JSON.stringify(report));
if (!ok || DRY) process.exit(ok ? 0 : 1);

// Schneiden (mit 60 ms Vorlauf / 120 ms Nachlauf), als MP3 speichern, Index aktualisieren
const idxPath = join(ROOT, 'audio/index.json');
const idx = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : { items: {}, revs: {} };
idx.revs ||= {};
mkdirSync(join(ROOT, 'audio'), { recursive: true });
const voiceId = cfg.voices[batch.voice].id;
segs.forEach((s, k) => {
  const it = batch.items[k];
  const key = `${batch.voice}|${it.fa}`;
  const rev = idx.revs[key] || 0;
  const h = createHash('sha1').update(`${voiceId}|${cfg.model}|${it.fa}|${rev}`).digest('hex').slice(0, 12);
  const file = `${batch.voice}-${h}.mp3`;
  const from = Math.max(0, s.a * 10 - 60) / 1000;
  const to = Math.min(rms.length * 10, s.b * 10 + 120) / 1000;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ss', String(from), '-to', String(to),
    '-af', `afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, to - from - 0.05).toFixed(3)}:d=0.05,aresample=44100,asetnsamples=n=1152:p=1`, '-ac', '1', '-ar', '44100', '-b:a', '64k', join(ROOT, 'audio', file)]);
  idx.items[key] = file;
});
const sorted = Object.fromEntries(Object.entries(idx.items).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(idxPath, JSON.stringify({ model: cfg.model, updated: new Date().toISOString(), items: sorted, revs: idx.revs }, null, 1) + '\n');
writeAudioMap();
console.log(`✓ ${N} Aufnahmen gespeichert`);
