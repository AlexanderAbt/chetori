/**
 * Baut das Inhaltspaket der App aus den geprüften Quellen unter content/.
 *
 *   tsx tools/build-content.ts            schreibt content/pack/*.json
 *
 * Dabei wird ausgerechnet, was die App nicht selbst rechnen soll:
 * - Wortliste mit Niveau, Lautschrift, Platz und Anteil an Lehrbuch-Texten (für „Du verstehst … %“)
 * - je Übung und Text die Wörter des Stapels, die man dafür kennen muss
 * - Texte in antippbare Stücke zerlegt, jedes mit Grundform und Bedeutung
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRUCTURE_FORMS, isStructureLemma } from '../src/core/lexicon/structure';
import type { Exam, Level, RuleCard, SoundSession, SpeakWrite, TextItem, Unit } from '../src/content/schema';
import { CONTENT, exerciseText, listFiles, loadPack, pieces, readJson, requiredWords, type DeckWord, type Pack } from './lib/pack';
import { exampleExtras, type ConjTable } from './lib/examples';
import { WORDS_DIR, validateAll } from './validate';

const OUT = join(CONTENT, 'pack');
const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2'];

function write(name: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  const json = JSON.stringify(data);
  writeFileSync(join(OUT, name), json);
  console.log(`${name}: ${(json.length / 1024).toFixed(0)} KB`);
}

/** Anteil jedes Worts an Lehrbuch-Texten je Niveau, in Millionsteln. */
function coverageShares(pack: Pack) {
  const totals = [0, 0, 0, 0];
  const structure = [0, 0, 0, 0];
  const byLemma = new Map<string, DeckWord[]>();
  for (const w of pack.words) byLemma.set(w.lemma, [...(byLemma.get(w.lemma) ?? []), w]);
  const share = new Map<string, number[]>();
  for (const [id, [, freq]] of Object.entries(pack.flelex)) {
    const [lemma, pos] = id.split('__');
    freq.forEach((f, i) => (totals[i] += f));
    if (isStructureLemma(lemma) || STRUCTURE_FORMS[lemma]) {
      freq.forEach((f, i) => (structure[i] += f));
      continue;
    }
    const candidates = byLemma.get(lemma);
    if (!candidates) continue;
    const target = candidates.find((w) => w.pos === pos) ?? candidates[0];
    const sum = share.get(target.id) ?? [0, 0, 0, 0];
    freq.forEach((f, i) => (sum[i] += f));
    share.set(target.id, sum);
  }
  const scale = (values: number[]) => values.map((v, i) => Math.round((v / totals[i]) * 1_000_000));
  return { base: scale(structure), of: (id: string) => scale(share.get(id) ?? [0, 0, 0, 0]) };
}

function main() {
  const pack = loadPack();
  const results = validateAll();
  const broken = new Set(results.filter((r) => r.problems.length).map((r) => r.file));
  for (const file of broken) {
    // Wörter werden immer gebaut; Verstöße der Beispielsätze zeigt `npm run content:validate` im Einzelnen
    if (file === WORDS_DIR) console.log(`Beispielsätze: ${results.find((r) => r.file === file)!.problems.length} Verstöße der ersten 300 Karten (npm run content:validate)`);
    else console.log(`ausgelassen (Prüfung nicht bestanden): ${file.replace(`${CONTENT}/`, '')}`);
  }
  const ok = (file: string) => !broken.has(file);

  const conj = readJson<{ persons: string[]; verbs: Record<string, ConjTable> }>(join(CONTENT, 'lexicon', 'conjugations.json'));

  // Wörter, Beispielsatz mit antippbaren Stücken (tok), Stelle des Worts (at) und Erklärung der Form (form)
  const cov = coverageShares(pack);
  const words = pack.words.map((w) => {
    const { skip: _skip, ...rest } = w;
    return { ...rest, ex: { ...w.ex, ...exampleExtras(pack, w, conj.verbs) }, cov: cov.of(w.id) };
  });
  write('words.json', { coverageBase: cov.base, words });

  // Konjugationen der Verben, die im Stapel oder in Drills vorkommen. Reflexive Verben („se marier“)
  // erkennt man an der Karte; LEFFF führt sie ohne Pronomen und mit avoir, sie bilden das passé composé mit être.
  const reflexive = new Set(pack.words.filter((w) => w.pos === 'v' && /^(se |s')/i.test(w.fr)).map((w) => w.lemma));
  const verbs: Record<string, ConjTable & { refl: boolean }> = {};
  const addVerb = (lemma: string) => {
    const table = conj.verbs[lemma];
    if (!table) return;
    verbs[lemma] = reflexive.has(lemma) ? { ...table, aux: 'être', refl: true } : { ...table, refl: false };
  };
  for (const w of pack.words) if (w.pos === 'v') addVerb(w.lemma);
  const missingRefl = [...reflexive].filter((l) => !conj.verbs[l]);
  if (missingRefl.length) console.log(`reflexive Verben ohne Konjugationstabelle: ${missingRefl.join(', ')}`);

  // Einheiten
  const units = listFiles(join(CONTENT, 'grammar', 'units'), /\.json$/)
    .filter(ok)
    .map((f) => readJson<Unit>(f))
    .sort((a, b) => a.order - b.order);
  const packedUnits = units.map((u) => {
    const withReq = <T extends Unit['exercises'][number]>(ex: T) => ({ ...ex, req: requiredWords(pack, exerciseText(ex).join(' ')) });
    const exercises = u.exercises.map(withReq);
    const bilanz = u.bilanz.map(withReq);
    const dialogReq = requiredWords(pack, u.dialog.lines.map((l) => l.fr).join(' '));
    const all = new Set<string>([...dialogReq, ...exercises.flatMap((e) => e.req), ...bilanz.flatMap((e) => e.req)]);
    for (const d of u.drills) if (!verbs[d.verb]) addVerb(d.verb);
    return {
      ...u,
      dialog: { ...u.dialog, lines: u.dialog.lines.map((l) => ({ ...l, tok: pieces(pack, l.fr) })) },
      exercises,
      bilanz,
      /** alle Wörter des Stapels, die die Einheit braucht, häufigste zuerst */
      req: [...all].sort((a, b) => pack.byId.get(a)!.rank - pack.byId.get(b)!.rank),
    };
  });
  write('units.json', packedUnits);
  write('conj.json', { persons: conj.persons, verbs });

  // Nachschlagewerk: Regel-Karten aller Einheiten plus B1 und B2
  const rules: (RuleCard & { unitId?: string })[] = units.map((u) => ({ ...u.rule, unitId: u.id }));
  for (const f of listFiles(join(CONTENT, 'grammar'), /^reference-.*\.json$/).filter(ok)) rules.push(...readJson<RuleCard[]>(f));
  write('rules.json', rules);

  // Texte
  const texts = listFiles(join(CONTENT, 'texts'), /\.json$/)
    .filter(ok)
    .map((f) => readJson<TextItem>(f))
    .sort((a, b) => a.rankLimit - b.rankLimit || a.id.localeCompare(b.id))
    .map((t) => {
      const lines = t.lines.map((l) => ({ ...l, tok: pieces(pack, l.fr, t.gloss) }));
      // Zahl der Wörter je Stapel-Wort, für die Abdeckungsregel
      const need: Record<string, number> = {};
      let total = 0;
      let outside = 0;
      for (const l of lines) {
        for (const p of l.tok) {
          if (typeof p === 'string') continue;
          total++;
          if (p[1]) need[p[1]] = (need[p[1]] ?? 0) + 1;
          else if (!STRUCTURE_FORMS[p[0].toLowerCase().replace(/[’ʼ`]/g, "'")]) outside++;
        }
      }
      const { gloss: _gloss, ...rest } = t;
      return { ...rest, lines, need, total, outside };
    });
  write('texts.json', texts);

  const single = <T>(file: string, fallback: T): T => (existsSync(file) && ok(file) ? readJson<T>(file) : fallback);
  write('sounds.json', single<{ sessions: SoundSession[]; cards: unknown[] }>(join(CONTENT, 'sounds.json'), { sessions: [], cards: [] }));
  write(
    'speakwrite.json',
    single<SpeakWrite>(join(CONTENT, 'speakwrite.json'), { miniDialogs: [], roleplays: [], monologs: [], writing: [], mediation: [], debates: [], links: [] }),
  );
  write(
    'exams.json',
    listFiles(join(CONTENT, 'exams'), /\.json$/)
      .filter(ok)
      .map((f) => readJson<Exam>(f))
      .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)),
  );
  console.log(`Wörter ${words.length}, Einheiten ${packedUnits.length}, Regel-Karten ${rules.length}, Texte ${texts.length}`);
  console.log(`Abdeckung allein durch Strukturwörter: ${cov.base.map((v, i) => `${LEVELS[i]} ${(v / 10000).toFixed(1)} %`).join(', ')}`);
  const all = [0, 1, 2, 3].map((i) => cov.base[i] + words.reduce((n, w) => n + w.cov[i], 0));
  console.log(`Abdeckung mit allen ${words.length} Wörtern: ${all.map((v, i) => `${LEVELS[i]} ${(v / 10000).toFixed(1)} %`).join(', ')}`);
}

main();
