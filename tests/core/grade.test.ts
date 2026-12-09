import { describe, expect, it } from 'vitest';
import { createSynonymIndex, gradeTyped, gradeWord, hintMask } from '@/src/core/vocab/grade';
import { diffExpected, editDistance, normalizeAnswer } from '@/src/core/text';
import type { Word } from '@/src/core/types';

const word = (over: Partial<Word> & { id: string; fr: string; de: string[] }): Word => ({
  lemma: over.id.split('__')[0],
  pos: over.id.split('__')[1],
  ex: { fr: '', de: '' },
  theme: 'Grundwörter',
  level: 'A1',
  rank: 0,
  ...over,
});

const maison = word({ id: 'maison__n', fr: 'la maison', g: 'f', de: ['das Haus'] });
const ami = word({ id: 'ami__n', fr: "l'ami", g: 'm', fem: "l'amie", de: ['der Freund'] });
const copain = word({ id: 'copain__n', fr: 'le copain', g: 'm', de: ['der Freund', 'der Kumpel'] });
const etre = word({ id: 'être__v', fr: 'être', de: ['sein'] });
const poisson = word({ id: 'poisson__n', fr: 'le poisson', g: 'm', de: ['der Fisch'] });
const poison = word({ id: 'poison__n', fr: 'le poison', g: 'm', de: ['das Gift'] });
const eleve = word({ id: 'élève__n', fr: "l'élève", g: 'mf', de: ['der Schüler'] });
const gens = word({ id: 'gens__n', fr: 'les gens', g: 'm', de: ['die Leute'] });
const index = createSynonymIndex([maison, ami, copain, etre, poisson, poison, eleve, gens]);

describe('Eintipp-Prüfung nach der Tabelle im Konzept', () => {
  it('exakt richtig → Gut', () => {
    const v = gradeTyped('la maison', maison, { ms: 9000 });
    expect(v.kind).toBe('correct');
    expect(v.rating).toBe(3);
  });

  it('sehr schnelle Antwort → Einfach', () => {
    expect(gradeTyped('la maison', maison, { ms: 2500 }).rating).toBe(4);
    expect(gradeTyped('la maison', maison, { ms: 4300 }).rating).toBe(3);
  });

  it('Groß/Klein, Leerraum und typografischer Apostroph spielen keine Rolle', () => {
    expect(gradeTyped('  La  Maison ', maison).kind).toBe('correct');
    expect(gradeTyped('l’ami', ami).kind).toBe('correct');
  });

  it('ein Tippfehler → Schwer, Stelle markiert', () => {
    const v = gradeTyped('la maisno', maison);
    expect(v.kind).toBe('typo');
    expect(v.rating).toBe(2);
    expect(v.diff.some((p) => !p.ok)).toBe(true);
    expect(v.diff.map((p) => p.text).join('')).toBe('la maison');
  });

  it('fehlender Akzent → Schwer, im strengen Modus Nochmal', () => {
    expect(gradeTyped('etre', etre).kind).toBe('accent');
    expect(gradeTyped('etre', etre).rating).toBe(2);
    expect(gradeTyped('etre', etre, { strictAccents: true }).rating).toBe(1);
  });

  it('falscher Artikel → Nochmal mit Begründung', () => {
    const v = gradeTyped('le maison', maison);
    expect(v.kind).toBe('article-wrong');
    expect(v.rating).toBe(1);
    expect(v.message).toBe('Das Geschlecht gehört zum Wort.');
    expect(gradeTyped('une maison', maison).kind).toBe('correct');
    expect(gradeTyped('un maison', maison).kind).toBe('article-wrong');
  });

  it('Artikel fehlt → Hinweis „mit Artikel“, noch keine Bewertung', () => {
    const v = gradeTyped('maison', maison);
    expect(v.kind).toBe('article-missing');
    expect(v.rating).toBeNull();
    expect(gradeTyped('ami', ami).kind).toBe('article-missing');
  });

  it('elidierter Artikel: Geschlecht kommt aus den Wortdaten', () => {
    expect(gradeTyped("l'ami", ami).kind).toBe('correct');
    expect(gradeTyped('la ami', ami).kind).toBe('article-wrong');
    expect(gradeTyped('le ami', ami).kind).toBe('typo');
    expect(gradeTyped("l'amie", ami).kind).toBe('correct');
    expect(gradeTyped('une élève', eleve).kind).toBe('typo');
  });

  it('Wörter nur im Plural verlangen den Plural-Artikel', () => {
    expect(gradeTyped('les gens', gens).kind).toBe('correct');
    expect(gradeTyped('le gens', gens).kind).toBe('article-wrong');
  });

  it('anderes, passendes Wort → „Auch richtig, gesucht war …“ ohne Bewertung', () => {
    const v = gradeWord('le copain', ami, index);
    expect(v.kind).toBe('synonym');
    expect(v.rating).toBeNull();
    expect(v.message).toContain("l'ami");
    expect(gradeWord('copain', ami, index).kind).toBe('synonym');
  });

  it('falsch → Nochmal', () => {
    const v = gradeWord('la voiture', maison, index);
    expect(v.kind).toBe('wrong');
    expect(v.rating).toBe(1);
    expect(gradeTyped('', maison).kind).toBe('wrong');
  });

  it('ein anderes echtes Wort ist kein Tippfehler', () => {
    expect(gradeWord('le poison', poisson, index).kind).toBe('wrong');
    expect(gradeWord('le poissonn', poisson, index).kind).toBe('typo');
  });

  it('kurze Wörter haben keine Tippfehler-Toleranz', () => {
    const et = word({ id: 'et__conj', fr: 'sur', de: ['auf'] });
    expect(gradeTyped('sud', et).kind).toBe('wrong');
  });

  it('Hinweis-Knopf benutzt → höchstens Schwer', () => {
    expect(gradeTyped('la maison', maison, { hintUsed: true, ms: 1000 }).rating).toBe(2);
    expect(gradeTyped('le maison', maison, { hintUsed: true }).rating).toBe(1);
  });

  it('Hinweis zeigt Artikel, ersten und letzten Buchstaben', () => {
    expect(hintMask('la maison')).toBe('la m _ _ _ _ n');
    expect(hintMask("l'ami")).toBe("l'a _ i");
    expect(hintMask('être')).toBe('ê _ _ e');
  });
});

describe('Textvergleich', () => {
  it('Abstand zählt Vertauschen als einen Fehler', () => {
    expect(editDistance('maison', 'maisno')).toBe(1);
    expect(editDistance('maison', 'masion')).toBe(1);
    expect(editDistance('maison', 'mason')).toBe(1);
    expect(editDistance('maison', 'voiture')).toBeGreaterThan(3);
  });

  it('Satzzeichen am Ende und Leerzeichen davor sind egal', () => {
    expect(normalizeAnswer('Tu es là ?')).toBe(normalizeAnswer('tu es là?'));
    expect(normalizeAnswer('Je suis ici.')).toBe('je suis ici');
  });

  it('markiert die falschen Stellen der Lösung', () => {
    const parts = diffExpected('la maisn', 'la maison');
    expect(parts.filter((p) => !p.ok).map((p) => p.text)).toEqual(['o']);
  });
});
