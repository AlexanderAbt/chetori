/**
 * Wortschatz-Helfer für alle, die Inhalte schreiben.
 *
 *   tsx tools/vocab.ts list --limit 450 [--from 350]      erlaubte Wörter mit Platz und Bedeutung
 *   tsx tools/vocab.ts find mot [mot …]                   Platz und ID einzelner Wörter (auch gebeugte Formen)
 *   tsx tools/vocab.ts check --limit 450 [--new id,id] "Phrase." ["Phrase." …]
 *                                                         prüft Sätze gegen den erlaubten Wortschatz
 */
import { loadPack, vocabIssues } from './lib/pack';

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};

const pack = loadPack();

if (cmd === 'list') {
  const limit = Number(opt('limit') ?? pack.words.length);
  const from = Number(opt('from') ?? 0);
  const rows = pack.words.slice(from, limit).map((w) => `${w.rank}\t${w.id}\t${w.fr}\t${w.de[0]}`);
  console.log(rows.join('\n'));
} else if (cmd === 'find') {
  for (const raw of args) {
    const ids = pack.lexicon.lemmaIdsOf(raw);
    const hits = ids.map((id) => pack.byId.get(id)).filter((w) => w !== undefined);
    const structure = pack.lexicon.words(raw).every((t) => t.structure);
    if (hits.length) console.log(hits.map((w) => `${raw}: Platz ${w.rank}, ${w.id}, ${w.fr} = ${w.de[0]}`).join('\n'));
    else if (structure) console.log(`${raw}: Strukturwort, immer erlaubt`);
    else console.log(`${raw}: nicht im Stapel${ids.length ? ` (Lexique: ${ids.join(', ')})` : ''}`);
  }
} else if (cmd === 'check') {
  const limit = Number(opt('limit') ?? pack.words.length);
  const extra = new Set((opt('new') ?? '').split(',').filter(Boolean));
  let bad = 0;
  for (const sentence of args) {
    const issues = vocabIssues(pack, sentence, limit, extra);
    if (issues.length) {
      bad++;
      console.log(`✗ ${sentence}\n    ${issues.map((i) => `${i.word} (${i.reason}${i.rank !== undefined ? `, Platz ${i.rank}` : ''})`).join(', ')}`);
    } else console.log(`✓ ${sentence}`);
  }
  process.exit(bad ? 1 : 0);
} else {
  console.log('Befehle: list, find, check (siehe Kopf der Datei)');
}
