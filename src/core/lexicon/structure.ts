/**
 * Strukturwörter: Artikel, Personal- und Demonstrativpronomen, Possessivbegleiter,
 * Relativpronomen und die Grundbausteine de, à, en, y, ne, pas, et, ou.
 *
 * Sie werden in den Grammatik-Einheiten gelehrt, bekommen keine Vokabelkarten und
 * zählen bei der Abdeckung immer als bekannt. Ohne diese Regel würde kein Text je
 * die 95 % erreichen, solange niemand „le“ als Karte gelernt hat.
 */
export const STRUCTURE_LEMMAS: string[] = [
  // Artikel und Verschmelzungen
  'le', 'un', 'du', 'au', 'des',
  // Grundbausteine
  'de', 'à', 'en', 'y', 'ne', 'pas', 'et', 'ou',
  // Personalpronomen
  'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  'me', 'te', 'se', 'lui', 'leur', 'moi', 'toi', 'eux', 'soi',
  // Demonstrativa
  'ce', 'ça', 'cela', 'ceci', 'celui',
  // Possessivbegleiter
  'mon', 'ton', 'son', 'notre', 'votre',
  // Relativ- und Fragepronomen mit vielen Funktionen
  'qui', 'que', 'dont', 'lequel',
  // Ausrufe ohne eigene Bedeutung: keine Karten, zählen als bekannt
  'ah', 'oh', 'eh', 'euh', 'hein', 'bah', 'ben', 'hum', 'ouf', 'aïe', 'hé', 'chut', 'ok',
  // Anhängsel in celui-ci, ce livre-ci
  'ci',
];

/** Formen, die auf ein Strukturwort zurückgehen (inklusive elidierter Formen). */
export const STRUCTURE_FORMS: Record<string, string> = {
  le: 'le', la: 'le', les: 'le', "l'": 'le',
  un: 'un', une: 'un', des: 'des', du: 'du', au: 'au', aux: 'au',
  de: 'de', "d'": 'de', à: 'à', en: 'en', y: 'y',
  ne: 'ne', "n'": 'ne', pas: 'pas', et: 'et', ou: 'ou',
  je: 'je', "j'": 'je', tu: 'tu', il: 'il', elle: 'elle', on: 'on', nous: 'nous', vous: 'vous',
  ils: 'ils', elles: 'elles',
  me: 'me', "m'": 'me', te: 'te', "t'": 'te', se: 'se', "s'": 'se',
  lui: 'lui', leur: 'leur', leurs: 'leur', moi: 'moi', toi: 'toi', eux: 'eux', soi: 'soi',
  ce: 'ce', "c'": 'ce', cet: 'ce', cette: 'ce', ces: 'ce', ça: 'ça', cela: 'cela', ceci: 'ceci',
  celui: 'celui', celle: 'celui', ceux: 'celui', celles: 'celui',
  mon: 'mon', ma: 'mon', mes: 'mon', ton: 'ton', ta: 'ton', tes: 'ton',
  son: 'son', sa: 'son', ses: 'son', notre: 'notre', nos: 'notre', votre: 'votre', vos: 'votre',
  qui: 'qui', que: 'que', "qu'": 'que', dont: 'dont',
  lequel: 'lequel', laquelle: 'lequel', lesquels: 'lequel', lesquelles: 'lequel',
  ah: 'ah', oh: 'oh', eh: 'eh', euh: 'euh', hein: 'hein', bah: 'bah', ben: 'ben', hum: 'hum', ouf: 'ouf',
  aïe: 'aïe', hé: 'hé', chut: 'chut', ok: 'ok', ci: 'ci',
};

const STRUCTURE_SET = new Set(STRUCTURE_LEMMAS);

export function isStructureLemma(lemma: string): boolean {
  return STRUCTURE_SET.has(lemma);
}

/** Kurze deutsche Bedeutung der Strukturwörter, für das Antippen im Text. */
export const STRUCTURE_DE: Record<string, string> = {
  ah: 'ah, ach',
  oh: 'oh',
  eh: 'he, na',
  euh: 'äh',
  hein: 'was?, oder?',
  bah: 'na ja, ach',
  ben: 'na ja, tja',
  hum: 'hm',
  ouf: 'uff, puh',
  aïe: 'au, aua',
  hé: 'he, hey',
  chut: 'pst, still',
  ok: 'okay',
  ci: 'hier (dieser hier)',
  le: 'der, die, das',
  un: 'ein, eine',
  des: 'unbestimmter Artikel im Plural',
  du: 'de + le: vom, des',
  au: 'à + le: zum, im, am',
  de: 'von, aus',
  à: 'in, nach, zu, um',
  en: 'in; davon',
  y: 'dort, dorthin',
  ne: 'nicht (erster Teil der Verneinung)',
  pas: 'nicht',
  et: 'und',
  ou: 'oder',
  je: 'ich',
  tu: 'du',
  il: 'er, es',
  elle: 'sie',
  on: 'man, wir',
  nous: 'wir, uns',
  vous: 'ihr, Sie, euch',
  ils: 'sie (Mehrzahl, männlich oder gemischt)',
  elles: 'sie (Mehrzahl, weiblich)',
  me: 'mich, mir',
  te: 'dich, dir',
  se: 'sich',
  lui: 'ihm, ihr; er (betont)',
  leur: 'ihnen; ihr, ihre',
  moi: 'ich, mich (betont)',
  toi: 'du, dich (betont)',
  eux: 'sie (betont, Mehrzahl)',
  soi: 'sich',
  ce: 'dieser, diese, dieses; das',
  ça: 'das',
  cela: 'das',
  ceci: 'dies',
  celui: 'der, derjenige',
  mon: 'mein, meine',
  ton: 'dein, deine',
  son: 'sein, ihr',
  notre: 'unser, unsere',
  votre: 'euer, Ihr',
  qui: 'wer; der, die, das (Relativpronomen)',
  que: 'was; den, die, das; dass',
  dont: 'dessen, deren, von dem',
  lequel: 'welcher',
};
