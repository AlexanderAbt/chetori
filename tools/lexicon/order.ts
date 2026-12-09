/**
 * Lernreihenfolge der Wörter: erst nach Niveau (FLELex), innerhalb des Niveaus nach einer
 * Mischung aus Film-Häufigkeit (Lexique) und Lehrbuch-Häufigkeit (FLELex). Reine Film-Häufigkeit
 * schiebt Lehrbuch-Grundwörter („habiter“, „étudiant“) weit nach hinten und Film-Wörter
 * („mourir“, „dieu“) nach vorn; die Einheiten und Texte sind aber lehrbuchnah.
 *
 *   tsx tools/lexicon/order.ts      schreibt content/lexicon/order.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LEX = join(__dirname, '..', '..', 'content', 'lexicon');
const read = <T>(f: string): T => JSON.parse(readFileSync(join(LEX, f), 'utf8')) as T;

const deck = read<{ order: string[] }>('deck.json').order;
const flelex = read<{ levels: Record<string, [string, number[]]> }>('flelex.json').levels;
const lexique = read<{ lemmas: { id: string; ff: number }[] }>('lexique.json');
const film = new Map(lexique.lemmas.map((l) => [l.id, l.ff]));

// Lehrbuch-Häufigkeit über alle Lesarten der Grundform, frühe Niveaus zählen stärker
const textbook = new Map<string, number>();
for (const [id, [, f]] of Object.entries(flelex)) {
  const lemma = id.split('__')[0];
  textbook.set(lemma, (textbook.get(lemma) ?? 0) + f[0] * 4 + f[1] * 3 + f[2] * 2 + f[3]);
}

// Zahlen, Wochentage und Monate fehlen in FLELex oder stehen dort zu weit hinten: fester Platz im A1-Teil
const FIXED: [number, string[]][] = [
  [140, ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']],
  [320, ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']],
  [380, ['onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'vingt', 'trente', 'cent']],
  [520, ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']],
];
const fixed = new Map<string, number>();
for (const [place, lemmas] of FIXED) lemmas.forEach((l, i) => fixed.set(l, place + i / 100));

// Alltagswörter, die FLELex zu spät einstuft
const LEVEL: Record<string, string> = { valise__n: 'A1' };
const levelOf = (id: string) => LEVEL[id] ?? flelex[id]?.[0] ?? 'A1';

const order: string[] = [];
for (const level of ['A1', 'A2', 'B1', 'B2']) {
  const ids = deck.filter((id) => levelOf(id) === level);
  const byFilm = [...ids].sort((a, b) => (film.get(b) ?? 0) - (film.get(a) ?? 0));
  const byText = [...ids].sort((a, b) => (textbook.get(b.split('__')[0]) ?? 0) - (textbook.get(a.split('__')[0]) ?? 0));
  const filmRank = new Map(byFilm.map((id, i) => [id, i]));
  const textRank = new Map(byText.map((id, i) => [id, i]));
  const score = (id: string): number => {
    const [lemma, pos] = id.split('__');
    const place = fixed.get(lemma);
    if (level === 'A1' && place !== undefined && (pos === 'num' || pos === 'n')) return place * 2;
    return filmRank.get(id)! + textRank.get(id)!;
  };
  ids.sort((a, b) => score(a) - score(b));
  order.push(...ids);
}
writeFileSync(join(LEX, 'order.json'), JSON.stringify({ note: 'Lernreihenfolge: Niveau, dann Mischung aus Film- und Lehrbuch-Häufigkeit', order }));
console.log(`${order.length} Wörter, die ersten 40: ${order.slice(0, 40).map((id) => id.split('__')[0]).join(' ')}`);
