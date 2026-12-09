/**
 * Zerlegt den Kartenstapel in Stapel zum Anreichern und prüft fertige Stapel.
 *
 *   tsx tools/words/batches.ts make [--size 210]     schreibt content/words/in/batch-NN.json
 *   tsx tools/words/batches.ts merge <NN>            fügt content/words/parts/batch-NN-*.json zusammen
 *   tsx tools/words/batches.ts check <NN|all>        prüft content/words/batch-NN.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Lexicon, normalizeFrench, type LexiqueData } from '../../src/core/lexicon/lexicon';
import { WordBatchSchema, type WordSource } from '../../src/content/schema';
import { applyPatches, loadPack, type Pack } from '../lib/pack';
import { exampleIssues, loadConj, type ConjVerbs } from '../lib/examples';

const ROOT = join(__dirname, '..', '..');
const LEX = join(ROOT, 'content', 'lexicon');
const WORDS = join(ROOT, 'content', 'words');
const IN = join(WORDS, 'in');

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const pad = (n: number) => String(n).padStart(2, '0');

type BatchInput = { id: string; lemma: string; pos: string; level: string; g?: string; pl?: true; ipa?: string };

function load() {
  const lexique = readJson<LexiqueData>(join(LEX, 'lexique.json'));
  const flelex = readJson<{ levels: Record<string, [string, number[]]> }>(join(LEX, 'flelex.json'));
  const deck = readJson<{ order: string[] }>(join(LEX, 'deck.json')).order;
  return { lexicon: new Lexicon(lexique), flelex, deck };
}

function make(size: number) {
  const { lexicon, flelex, deck } = load();
  mkdirSync(IN, { recursive: true });
  const batches = Math.ceil(deck.length / size);
  for (let b = 0; b < batches; b++) {
    const items: BatchInput[] = deck.slice(b * size, (b + 1) * size).map((id) => {
      const lem = lexicon.get(id);
      const [lemma, pos] = id.split('__');
      return { id, lemma, pos, level: flelex.levels[id]?.[0] ?? 'A1', g: lem?.g, pl: lem?.pl, ipa: lem?.ipa };
    });
    writeFileSync(join(IN, `batch-${pad(b + 1)}.json`), JSON.stringify(items, null, 1));
  }
  // Wortschatz für Beispielsätze: alle Grundformen des Stapels in Lernreihenfolge (order.json, nicht deck.json)
  const order = readJson<{ order: string[] }>(join(LEX, 'order.json')).order;
  writeFileSync(join(IN, 'deck-lemmas.txt'), order.map((id) => id.split('__')[0]).join('\n'));
  console.log(`${batches} Stapel mit je ${size} Wörtern in ${IN}`);
}

const ARTICLE_RE = /^(le |la |les |l')/;

export function checkBatch(n: string): string[] {
  const { lexicon } = load();
  // Platz und Wortschatz der Beispielsätze: die echte Lernreihenfolge des Pakets (content/lexicon/order.json)
  const pack = loadPack();
  const conj = loadConj();
  const problems: string[] = [];
  const inFile = join(IN, `batch-${n}.json`);
  const outFile = join(WORDS, `batch-${n}.json`);
  if (!existsSync(outFile)) return [`${outFile} fehlt`];
  const input = readJson<BatchInput[]>(inFile);
  let parsedJson: unknown;
  try {
    parsedJson = readJson<unknown>(outFile);
  } catch (err) {
    return [`Kein gültiges JSON: ${(err as Error).message}`];
  }
  const parsed = WordBatchSchema.safeParse(parsedJson);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 40)) {
      const idx = typeof issue.path[0] === 'number' ? issue.path[0] : -1;
      const id = idx >= 0 && Array.isArray(parsedJson) ? (parsedJson[idx] as { id?: string })?.id : '';
      problems.push(`Schema [${id ?? idx}] ${issue.path.slice(1).join('.')}: ${issue.message}`);
    }
    return problems;
  }
  // Korrekturen aus content/words/patches gelten auch hier, wie im Paket
  const patched = new Map(parsed.data.map((w) => [w.id, w]));
  applyPatches(patched);
  const words = [...patched.values()];
  const byId = patched;
  if (words.length !== input.length) problems.push(`Anzahl: ${words.length} statt ${input.length}`);
  const seen = new Set<string>();
  for (const w of words) {
    if (seen.has(w.id)) problems.push(`${w.id}: doppelt`);
    seen.add(w.id);
  }
  for (const item of input) {
    const w = byId.get(item.id);
    if (!w) {
      problems.push(`${item.id}: fehlt`);
      continue;
    }
    if (w.skip) continue;
    problems.push(...checkWord(w, item, lexicon, pack, conj));
  }
  for (const w of words) if (!input.some((i) => i.id === w.id)) problems.push(`${w.id}: gehört nicht in diesen Stapel`);
  return problems;
}

function checkWord(w: WordSource, item: BatchInput, lexicon: Lexicon, pack: Pack, conj: ConjVerbs): string[] {
  const out: string[] = [];
  const fr = normalizeFrench(w.fr).replace(/œ/g, 'oe');
  const bare = fr.replace(ARTICLE_RE, '').replace(/^(se |s')/, '');
  if (item.pos === 'n') {
    if (w.bare) {
      if (ARTICLE_RE.test(fr)) out.push(`${w.id}: bare=true, aber mit Artikel („${w.fr}“)`);
    } else if (!ARTICLE_RE.test(fr)) {
      out.push(`${w.id}: Nomen braucht den bestimmten Artikel (le/la/l'/les), ist „${w.fr}“ (Grußformeln, Anreden, Monate, Wochentage: bare=true)`);
    }
    if (!w.g) out.push(`${w.id}: Geschlecht (g) fehlt`);
    if (w.g === 'm' && fr.startsWith('la ')) out.push(`${w.id}: g=m, aber Artikel „la“`);
    if (w.g === 'f' && fr.startsWith('le ')) out.push(`${w.id}: g=f, aber Artikel „le“`);
    if (item.g && w.g && item.g !== 'mf' && w.g !== 'mf' && item.g !== w.g) {
      out.push(`Hinweis ${w.id}: Geschlecht ${w.g}, Lexique sagt ${item.g} – bitte noch einmal prüfen`);
    }
    if (!w.bare && !/^(der|die|das) /.test(w.de[0]) && !/^[A-ZÄÖÜ]/.test(w.de[0])) out.push(`${w.id}: deutsches Nomen „${w.de[0]}“ ohne Artikel`);
  } else if (ARTICLE_RE.test(fr) && item.pos !== 'pro' && item.pos !== 'adv') {
    out.push(`${w.id}: kein Nomen, aber mit Artikel („${w.fr}“)`);
  }
  // Die Anzeige muss zur Grundform passen
  const bareIds = lexicon.lemmaIdsOf(bare);
  if (bare !== item.lemma.toLowerCase() && !bareIds.includes(w.id) && !fr.includes(item.lemma.toLowerCase())) {
    out.push(`${w.id}: „${w.fr}“ passt nicht zur Grundform „${item.lemma}“`);
  }
  // Beispielsatz: Regeln je Platz in der Lernreihenfolge (tools/lib/examples.ts). Verstöße der ersten
  // 300 Karten sind Probleme, spätere nur Hinweise.
  const deckWord = pack.byId.get(w.id);
  if (!deckWord) {
    out.push(`Hinweis ${w.id}: steht nicht im Paket (übersprungen oder hinter Platz ${pack.words.length}), Beispielsatz ungeprüft`);
    return out;
  }
  for (const issue of exampleIssues(pack, { ...deckWord, ...w, rank: deckWord.rank }, conj)) {
    out.push(issue.level === 'report' ? `Hinweis ${issue.text}` : issue.text);
  }
  return out;
}

function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'make') {
    const i = process.argv.indexOf('--size');
    make(i >= 0 ? Number(process.argv[i + 1]) : 210);
    return;
  }
  if (cmd === 'merge') {
    // Teil-Dateien content/words/parts/batch-NN-*.json in Reihenfolge zu batch-NN.json zusammenfügen
    const n = pad(Number(arg));
    const dir = join(WORDS, 'parts');
    const files = readdirSync(dir)
      .filter((f) => f.startsWith(`batch-${n}-`) && f.endsWith('.json'))
      .sort();
    const all = files.flatMap((f) => readJson<unknown[]>(join(dir, f)));
    writeFileSync(join(WORDS, `batch-${n}.json`), JSON.stringify(all, null, 1));
    console.log(`batch-${n}.json: ${all.length} Einträge aus ${files.length} Teilen`);
    return;
  }
  if (cmd === 'check') {
    const all = readdirSync(IN)
      .filter((f) => /^batch-\d+\.json$/.test(f))
      .map((f) => f.slice(6, 8));
    const targets = arg === 'all' || !arg ? all : [pad(Number(arg))];
    let total = 0;
    for (const n of targets) {
      const all = checkBatch(n);
      // Hinweise sind Bitten um einen zweiten Blick und lassen den Stapel nicht durchfallen
      const problems = all.filter((p) => !p.startsWith('Hinweis'));
      const hints = all.filter((p) => p.startsWith('Hinweis'));
      total += problems.length;
      console.log(problems.length ? `Stapel ${n}: ${problems.length} Probleme\n  ${problems.join('\n  ')}` : `Stapel ${n}: in Ordnung`);
      if (hints.length) console.log(`  ${hints.join('\n  ')}`);
    }
    process.exit(total ? 1 : 0);
  }
  console.log('Aufruf: tsx tools/words/batches.ts make|check <NN|all>');
}

if (require.main === module) main();
