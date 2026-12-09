// Kursstruktur: Einheiten + Lektionen (Inhalte liegen in content/lessons/uXX.js)
import u01 from './lessons/u01.js';
import u02 from './lessons/u02.js';
import u03 from './lessons/u03.js';
import u04 from './lessons/u04.js';
import u05 from './lessons/u05.js';
import u06 from './lessons/u06.js';
import u07 from './lessons/u07.js';
import u08 from './lessons/u08.js';
import u09 from './lessons/u09.js';
import u10 from './lessons/u10.js';

export const units = [
  { id: 'u01', level: 'A1', title: 'Erste Schritte' },
  { id: 'u02', level: 'A1', title: 'Ich und mein Alltag' },
  { id: 'u03', level: 'A1', title: 'Essen und Trinken' },
  { id: 'u04', level: 'A1', title: 'In der Stadt' },
  { id: 'u05', level: 'A1', title: 'Gestern, heute, morgen' },
  { id: 'u06', level: 'A2', title: 'Freunde und Beziehungen' },
  { id: 'u07', level: 'A2', title: 'Erzählen und Erinnern' },
  { id: 'u08', level: 'A2', title: 'Meinungen, Wünsche, Pläne' },
  { id: 'u09', level: 'A2', title: 'Erledigungen und Gesundheit' },
  { id: 'u10', level: 'A2', title: 'Mitten im Leben' },
];

export const lessons = [...u01, ...u02, ...u03, ...u04, ...u05, ...u06, ...u07, ...u08, ...u09, ...u10];

// Ausspracheführer: Beispiele verweisen auf Wörter aus dem Kurs (für Audio).
export const sounds = [
  { sym: 'â', de: 'Langes, dunkles a – fast wie „o“ in „Sonne“, aber mit offenem Mund.', ex: ['âb', 'salâm'] },
  { sym: 'a', de: 'Kurzes, helles a – zwischen „a“ in „Katze“ und „ä“.', ex: ['bad nistam', 'haft'] },
  { sym: 'e', de: 'Kurzes e wie in „Bett“.', ex: ['merci', 'se'] },
  { sym: 'o', de: 'Kurzes o wie in „Sonne“.', ex: ['do', 'to'] },
  { sym: 'i', de: 'Langes i wie in „Liebe“.', ex: ['chi', 'injâ'] },
  { sym: 'u', de: 'Langes u wie in „gut“.', ex: ['dur', 'nun'] },
  { sym: 'ey', de: 'Wie „ej“ in „hey“.', ex: ['kheyli', 'sobh bekheyr'] },
  { sym: 'kh', de: 'Rauer Laut hinten im Hals wie „ch“ in „Bach“.', ex: ['khubam', 'khodâfez'] },
  { sym: 'gh', de: 'Tiefes, weiches Gurgel-r – ähnlich dem deutschen Zäpfchen-r.', ex: ['ghahve', 'ghâbel nadâre'] },
  { sym: 'r', de: 'Gerolltes Zungen-r, wie im Italienischen.', ex: ['barâdar', 'merci'] },
  { sym: 'sh', de: 'Wie „sch“ in „Schule“.', ex: ['shab bekheyr', 'shish'] },
  { sym: 'ch', de: 'Wie „tsch“ in „Tschüss“.', ex: ['chây', 'chetori?'] },
  { sym: 'j', de: 'Wie „dsch“ in „Dschungel“ (englisches j).', ex: ['nush-e jân', 'injâ'] },
  { sym: 'y', de: 'Wie deutsches „j“ in „ja“.', ex: ['yavâsh', 'ye kam'] },
  { sym: 'z', de: 'Stimmhaftes s wie in „Sonne“.', ex: ['âzâd', 'emruz'] },
  { sym: 's', de: 'Stimmloses s wie in „Wasser“.', ex: ['salâm', 'se'] },
  { sym: 'v', de: 'Wie deutsches „w“.', ex: ['vaght', 'vâysin'] },
  { sym: 'h', de: 'Immer hörbar, auch am Wortende.', ex: ['hesâb', 'noh'] },
  { sym: '’', de: 'Kurzer Stopp in der Stimme, wie zwischen „be“ und „enden“ in „beenden“.', ex: ['sâ’at', 'ta’ârof'] },
];
