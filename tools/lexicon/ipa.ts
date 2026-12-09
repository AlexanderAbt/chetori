/** Lexique-Lautcode → IPA. Tabelle nach der Lexique-Dokumentation („codes phonétiques“). */
const MAP: Record<string, string> = {
  a: 'a', i: 'i', y: 'y', u: 'u', o: 'o', O: 'ɔ', e: 'e', E: 'ɛ', '°': 'ə', '2': 'ø', '9': 'œ',
  '5': 'ɛ̃', '1': 'œ̃', '@': 'ɑ̃', '§': 'ɔ̃', '3': 'ə',
  j: 'j', '8': 'ɥ', w: 'w',
  p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'ɡ', f: 'f', v: 'v', s: 's', z: 'z',
  S: 'ʃ', Z: 'ʒ', m: 'm', n: 'n', N: 'ɲ', G: 'ŋ', l: 'l', R: 'ʁ', x: 'x',
};

export function lexiqueToIpa(phon: string): string {
  let out = '';
  for (const ch of phon) out += MAP[ch] ?? ch;
  return out;
}
