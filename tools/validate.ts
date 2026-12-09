/**
 * Prüft das Inhaltspaket: Schema, Wortschatz (Abdeckung über die Grundform), Verweise.
 * Nur was hier ohne Befund durchläuft, kommt in die App.
 *
 *   tsx tools/validate.ts                 prüft alles unter content/
 *   tsx tools/validate.ts <datei> [...]   prüft einzelne Dateien
 *
 * Zeilen mit „Hinweis“ sind Bitten um einen zweiten Blick und lassen die Prüfung nicht durchfallen.
 */
import { basename, join } from 'node:path';
import type { ZodType } from 'zod';
import {
  ExamSchema,
  GAP_RE,
  RuleCardSchema,
  SoundsSchema,
  SpeakWriteSchema,
  TextSchema,
  UnitSchema,
  type Exercise,
  type TextItem,
  type Unit,
} from '../src/content/schema';
import { CONTENT, exerciseText, fillGaps, listFiles, loadPack, readJson, vocabIssues, type Pack } from './lib/pack';
import { EXAMPLE_STRICT_UNTIL, checkExamples, countByRule } from './lib/examples';
import { z } from 'zod';

type Result = { file: string; problems: string[]; hints: string[] };

function parse<T>(schema: ZodType<T>, file: string, out: string[]): T | undefined {
  let raw: unknown;
  try {
    raw = readJson<unknown>(file);
  } catch (err) {
    out.push(`Kein gültiges JSON: ${(err as Error).message}`);
    return undefined;
  }
  const res = schema.safeParse(raw);
  if (!res.success) {
    for (const issue of res.error.issues.slice(0, 40)) out.push(`Schema ${issue.path.join('.')}: ${issue.message}`);
    return undefined;
  }
  return res.data;
}

const sentences = (s: string) => s.split(/(?<=[.!?…])\s+/).filter((x) => x.trim().length > 0).length;
const norm = (s: string) => s.normalize('NFC').replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

function vocab(pack: Pack, where: string, text: string, limit: number, extra: Set<string>, out: string[]) {
  const issues = vocabIssues(pack, text, limit, extra);
  if (issues.length) {
    out.push(`${where}: Wortschatz – ${issues.map((i) => `${i.word} (${i.reason}${i.rank !== undefined ? `, Platz ${i.rank}` : ''})`).join(', ')} in „${text}“`);
  }
}

function checkExercise(pack: Pack, unit: Unit, ex: Exercise, where: string, extra: Set<string>, out: string[], hints: string[]) {
  const at = `${where} ${ex.id} (${ex.type})`;
  for (const text of exerciseText(ex)) vocab(pack, at, text, unit.rankLimit, extra, out);
  if (sentences(ex.hint) > 2) out.push(`${at}: hint hat mehr als zwei Sätze`);
  if (sentences(ex.explain) > 2) out.push(`${at}: explain hat mehr als zwei Sätze`);
  const gaps = (s: string) => [...s.matchAll(GAP_RE)].map((m) => m[1].split('|').map((x) => x.trim()));
  switch (ex.type) {
    case 'cloze':
      for (const g of gaps(ex.fr)) if (g.some((x) => !x)) out.push(`${at}: leere Lösung in einer Lücke`);
      if (gaps(ex.fr).length > 3) out.push(`${at}: mehr als drei Lücken`);
      break;
    case 'bank': {
      const g = gaps(ex.fr);
      if (g.length !== 1) out.push(`${at}: Wortbank braucht genau eine Lücke`);
      else if (ex.options.some((o) => g[0].map(norm).includes(norm(o)))) out.push(`${at}: options enthält die richtige Lösung (dort stehen nur die falschen Formen)`);
      if (new Set(ex.options.map(norm)).size !== ex.options.length) out.push(`${at}: options doppelt`);
      break;
    }
    case 'transform':
      if (ex.answers.some((a) => norm(a) === norm(ex.from))) out.push(`${at}: Lösung ist gleich dem Ausgangssatz`);
      break;
    case 'build': {
      const tiles = ex.answer.split(/\s+/);
      if (tiles.length < 3) out.push(`${at}: Satz zu kurz zum Bauen (mindestens 3 Kacheln)`);
      if (tiles.length > 12) out.push(`${at}: Satz zu lang zum Bauen (höchstens 12 Kacheln)`);
      for (const alt of ex.alt ?? []) {
        if ([...alt.split(/\s+/)].sort().join(' ') !== [...tiles].sort().join(' ')) out.push(`${at}: alt „${alt}“ benutzt andere Kacheln als answer`);
      }
      break;
    }
    case 'recognize':
      if (ex.correct >= ex.options.length) out.push(`${at}: correct zeigt auf keine Antwort`);
      if (new Set(ex.options.map(norm)).size !== ex.options.length) out.push(`${at}: options doppelt`);
      break;
    case 'dialog': {
      const n = ex.lines.reduce((sum, l) => sum + gaps(l.fr).length, 0);
      if (n === 0) out.push(`${at}: keine Zeile mit Lücke`);
      if (n > 3) out.push(`${at}: mehr als drei Lücken`);
      break;
    }
    case 'error': {
      const tokens = ex.fr.split(/[\s,.!?;:]+/).filter(Boolean);
      const count = tokens.filter((t) => norm(t) === norm(ex.wrong)).length;
      if (count !== 1) out.push(`${at}: wrong „${ex.wrong}“ muss genau einmal als eigenes Wort im Satz stehen (steht ${count}-mal)`);
      if (norm(ex.wrong) === norm(ex.fix)) out.push(`${at}: fix ist gleich wrong`);
      if (unit.level === 'A1') out.push(`${at}: „Fehler finden“ gibt es erst ab A2`);
      break;
    }
    case 'translate':
      break;
  }
  if (ex.type !== 'dialog' && 'de' in ex && /[{}]/.test(ex.de)) hints.push(`Hinweis ${at}: geschweifte Klammern in der Übersetzung`);
}

function checkUnit(file: string, pack: Pack, conj: Record<string, unknown>): Result {
  const problems: string[] = [];
  const hints: string[] = [];
  const unit = parse(UnitSchema, file, problems);
  if (!unit) return { file, problems, hints };
  if (basename(file, '.json') !== unit.id) problems.push(`Dateiname passt nicht zur id ${unit.id}`);
  if (!unit.id.startsWith(unit.level.toLowerCase())) problems.push('id passt nicht zum Niveau');
  if (!unit.rule.id.startsWith(unit.level.toLowerCase())) problems.push('rule.id passt nicht zum Niveau');
  const extra = new Set(unit.newWords);
  for (const id of unit.newWords) {
    const w = pack.byId.get(id);
    if (!w) {
      problems.push(`newWords: ${id} steht nicht im Stapel (IDs mit „tsx tools/vocab.ts find <wort>“ nachschlagen)`);
      continue;
    }
    if (w.rank < unit.rankLimit - 100 && unit.order > 1) hints.push(`Hinweis newWords: ${id} (Platz ${w.rank}) ist kein neues Wort mehr, lieber ein späteres wählen`);
    const used = unit.dialog.lines.some((l) => pack.lexicon.words(l.fr).some((t) => t.lemmaIds.includes(id)));
    if (!used) problems.push(`newWords: ${id} kommt im Einstiegsdialog nicht vor`);
  }
  unit.dialog.lines.forEach((l, i) => vocab(pack, `dialog Zeile ${i + 1}`, l.fr, unit.rankLimit, extra, problems));
  unit.discover.examples.forEach((e, i) => {
    vocab(pack, `discover Beispiel ${i + 1}`, e.fr, unit.rankLimit, extra, problems);
    for (const m of e.mark) if (!norm(e.fr).includes(norm(m))) problems.push(`discover Beispiel ${i + 1}: mark „${m}“ steht nicht im Satz`);
  });
  unit.rule.examples.forEach((e, i) => vocab(pack, `rule Beispiel ${i + 1}`, e.fr, unit.rankLimit, extra, problems));
  if (sentences(unit.rule.summary) > 2) problems.push('rule.summary hat mehr als zwei Sätze');
  for (const d of unit.drills) if (!conj[d.verb]) problems.push(`drills: für „${d.verb}“ gibt es keine Konjugationstabelle`);
  const ids = new Set<string>();
  for (const ex of [...unit.exercises, ...unit.bilanz]) {
    if (ids.has(ex.id)) problems.push(`Übungs-id ${ex.id} doppelt`);
    ids.add(ex.id);
  }
  for (const ex of unit.exercises) checkExercise(pack, unit, ex, 'exercises', extra, problems, hints);
  for (const ex of unit.bilanz) checkExercise(pack, unit, ex, 'bilanz', extra, problems, hints);
  const types = new Set(unit.exercises.map((e) => e.type));
  const need = unit.level === 'A1' ? 6 : 7;
  if (types.size < need) problems.push(`exercises: nur ${types.size} verschiedene Übungstypen (${[...types].join(', ')}), nötig sind ${need}`);
  const banks = unit.exercises.filter((e) => e.type === 'bank').length;
  if (banks < 2 || banks > 4) problems.push(`exercises: ${banks} Wortbank-Übungen (2 bis 4 erlaubt, nur für den ersten Kontakt)`);
  if (unit.bilanz.some((e) => e.type === 'bank')) problems.push('bilanz: keine Wortbank-Übungen im Test');
  const counts = new Map<string, number>();
  for (const e of unit.exercises) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  for (const [type, n] of counts) if (n > 9) problems.push(`exercises: ${n}-mal ${type}, bitte stärker mischen (höchstens 9 je Typ)`);
  // Sätze sollen sich nicht wiederholen
  const seen = new Map<string, string>();
  for (const ex of [...unit.exercises, ...unit.bilanz]) {
    const key = norm(exerciseText(ex)[0]);
    const other = seen.get(key);
    if (other) problems.push(`${ex.id}: derselbe Satz wie in ${other} („${exerciseText(ex)[0]}“)`);
    seen.set(key, ex.id);
  }
  for (const issue of vocabIssues(pack, unit.apply.sample, unit.rankLimit + 200, extra)) {
    hints.push(`Hinweis apply.sample: ${issue.word} (${issue.reason})`);
  }
  return { file, problems, hints };
}

function checkText(file: string, pack: Pack): Result {
  const problems: string[] = [];
  const hints: string[] = [];
  const text = parse(TextSchema, file, problems);
  if (!text) return { file, problems, hints };
  if (basename(file, '.json') !== text.id) problems.push(`Dateiname passt nicht zur id ${text.id}`);
  coverage(pack, text, problems);
  if (text.questions[0].kind !== 'global') problems.push('questions: die erste Frage muss grob sein (kind „global“)');
  if (text.questions.filter((q) => q.kind === 'detail').length < 2) problems.push('questions: mindestens zwei Detailfragen');
  const wordCount = text.lines.reduce((n, l) => n + pack.lexicon.words(l.fr).length, 0);
  if (text.long && wordCount < 250) problems.push(`long: nur ${wordCount} Wörter, eine Geschichte fürs freie Lesen braucht mindestens 250`);
  if (!text.long && (wordCount < 40 || wordCount > 260)) problems.push(`Länge: ${wordCount} Wörter (40 bis 260 erlaubt)`);
  if (text.kind === 'dialog' && text.lines.some((l) => !l.who)) problems.push('dialog: jede Zeile braucht who');
  return { file, problems, hints };
}

/** Abdeckungsregel: mindestens 95 % der Wörter innerhalb des Wortschatzes, der Rest steht in gloss. */
function coverage(pack: Pack, text: TextItem, out: string[]) {
  let total = 0;
  let outside = 0;
  const missing = new Set<string>();
  const gloss = new Set(Object.keys(text.gloss ?? {}).map(norm));
  for (const line of text.lines) {
    for (const t of pack.lexicon.words(line.fr)) {
      total++;
      if (t.structure) continue;
      const ranks = t.lemmaIds.map((id) => pack.byId.get(id)?.rank).filter((r): r is number => r !== undefined);
      if (ranks.length && Math.min(...ranks) < text.rankLimit) continue;
      outside++;
      const lemmas = t.lemmaIds.map((id) => norm(id.split('__')[0]));
      if (!gloss.has(norm(t.text)) && !lemmas.some((l) => gloss.has(l))) missing.add(t.text);
    }
  }
  const share = total ? 1 - outside / total : 0;
  if (share < 0.95) out.push(`Abdeckung ${(share * 100).toFixed(1)} % (mindestens 95 %): ${outside} von ${total} Wörtern liegen außerhalb der ersten ${text.rankLimit} Wörter`);
  if (missing.size) out.push(`gloss fehlt für: ${[...missing].join(', ')}`);
}

function checkSimple<T>(file: string, schema: ZodType<T>, extra?: (data: T, out: string[]) => void): Result {
  const problems: string[] = [];
  const data = parse(schema, file, problems);
  if (data && extra) extra(data, problems);
  return { file, problems, hints: [] };
}

export const WORDS_DIR = join(CONTENT, 'words');

/**
 * Beispielsätze der Karten (Regeln in tools/lib/examples.ts): Verstöße der ersten 300 Karten lassen
 * die Prüfung durchfallen, ab Platz 300 werden sie nur gezählt (eine Hinweis-Zeile).
 */
function checkWords(pack: Pack): Result {
  const res = checkExamples(pack);
  const counts = Object.entries(countByRule(res.report))
    .map(([rule, n]) => `${rule} ${n}`)
    .join(', ');
  const hint = `Hinweis Beispielsätze ab Platz ${EXAMPLE_STRICT_UNTIL}: ${res.reportWords} von ${res.reportTotal} Sätzen verstoßen gegen die Regeln${counts ? ` (${counts})` : ''}`;
  return { file: WORDS_DIR, problems: res.strict.map((i) => i.text), hints: [hint] };
}

export function validateAll(files?: string[]): Result[] {
  const pack = loadPack();
  const conj = readJson<{ verbs: Record<string, unknown> }>(join(CONTENT, 'lexicon', 'conjugations.json')).verbs;
  if (files?.length) {
    // Wort-Stapel und Korrekturen prüfen immer den ganzen Stapel (die Regeln hängen am Platz)
    const words = files.filter((f) => f.startsWith(WORDS_DIR) || /content\/words(\/|$)/.test(f));
    const rest = files.filter((f) => !words.includes(f));
    return [...(words.length ? [checkWords(pack)] : []), ...(rest.length ? validateFiles(pack, conj, rest) : [])];
  }
  return [checkWords(pack), ...validateFiles(pack, conj)];
}

function validateFiles(pack: Pack, conj: Record<string, unknown>, files?: string[]): Result[] {
  const targets =
    files && files.length
      ? files
      : [
          ...listFiles(join(CONTENT, 'grammar', 'units'), /\.json$/),
          ...listFiles(join(CONTENT, 'grammar'), /^reference-.*\.json$/),
          ...listFiles(join(CONTENT, 'texts'), /\.json$/),
          ...listFiles(CONTENT, /^(sounds|speakwrite)\.json$/),
          ...listFiles(join(CONTENT, 'exams'), /\.json$/),
        ];
  return targets.map((file) => {
    const name = basename(file);
    if (/^(a1|a2)-\d\d\.json$/.test(name)) return checkUnit(file, pack, conj);
    if (/^t-/.test(name)) return checkText(file, pack);
    if (/^reference-/.test(name)) {
      return checkSimple(file, z.array(RuleCardSchema).min(8), (cards, out) => {
        const ids = new Set<string>();
        for (const c of cards) {
          if (ids.has(c.id)) out.push(`${c.id} doppelt`);
          ids.add(c.id);
          if (!c.id.startsWith(c.level.toLowerCase())) out.push(`${c.id}: id passt nicht zum Niveau`);
          if (sentences(c.summary) > 2) out.push(`${c.id}: summary hat mehr als zwei Sätze`);
        }
      });
    }
    if (name === 'sounds.json') {
      return checkSimple(file, SoundsSchema, (s, out) => {
        for (const session of s.sessions) {
          for (const p of session.pairs) {
            if (norm(p.a.fr) === norm(p.b.fr)) out.push(`${session.id}: Paar mit zwei gleichen Wörtern (${p.a.fr})`);
            if (p.a.ipa === p.b.ipa) out.push(`${session.id}: ${p.a.fr} / ${p.b.fr} klingen laut Lautschrift gleich`);
          }
        }
      });
    }
    if (name === 'speakwrite.json') {
      return checkSimple(file, SpeakWriteSchema, (s, out) => {
        for (const r of s.roleplays) if (r.taskKeys.length !== r.tasks.length) out.push(`${r.id}: taskKeys braucht je Aufgabe eine Liste`);
        for (const d of s.miniDialogs) {
          if (d.lines[0].who !== 'A') out.push(`${d.id}: A (die KI) beginnt`);
          if (!d.lines.some((l) => l.who === 'B')) out.push(`${d.id}: B fehlt`);
        }
        for (const w of s.writing) {
          const words = w.sample.split(/\s+/).length;
          if (words < w.minWords) out.push(`${w.id}: Beispieltext hat ${words} Wörter, verlangt sind ${w.minWords}`);
        }
        const ids = [...s.miniDialogs, ...s.roleplays, ...s.monologs, ...s.writing, ...s.mediation, ...s.debates, ...s.links].map((x) => x.id);
        if (new Set(ids).size !== ids.length) out.push('doppelte ids');
      });
    }
    if (/^exam-/.test(name)) return checkSimple(file, ExamSchema);
    return { file, problems: [`unbekannte Datei, kein Prüfer für ${name}`], hints: [] };
  });
}

if (require.main === module) {
  const results = validateAll(process.argv.slice(2));
  let bad = 0;
  for (const r of results) {
    const name = r.file.replace(`${CONTENT}/`, '');
    if (r.problems.length) {
      bad++;
      console.log(`✗ ${name}: ${r.problems.length} Probleme\n    ${r.problems.join('\n    ')}`);
    } else console.log(`✓ ${name}: in Ordnung`);
    if (r.hints.length) console.log(`    ${r.hints.join('\n    ')}`);
  }
  if (!results.length) console.log('Keine Inhaltsdateien gefunden.');
  process.exit(bad ? 1 : 0);
}

export { fillGaps };
