import { describe, expect, it } from 'vitest';
import type { PackedText } from '@/src/content/types';
import { emptyDayLog, goalProgress, streak, updateDayLog, weekSeconds } from '@/src/core/motivation/goal';
import { estimatedLevel, levelCoverage, pickText, unlockedLevels } from '@/src/core/motivation/progress';
import { checkDictation, checkSpoken, textCoverage } from '@/src/core/reading';
import { dayOf } from '@/src/core/time';
import type { DayLog, TextProgress, Word } from '@/src/core/types';

const MONDAY = dayOf(new Date(2026, 11, 7, 12).getTime());

describe('Abdeckungsregel', () => {
  const text = { need: { a: 40, b: 30, c: 20, d: 6, e: 2 }, total: 100, outside: 2 };

  it('ab 95 % wird ein Text angeboten, 98 % sind ideal', () => {
    expect(textCoverage(text, new Set(['a', 'b', 'c', 'd', 'e'])).status).toBe('ideal');
    expect(textCoverage(text, new Set(['a', 'b', 'c', 'd'])).share).toBeCloseTo(0.96);
    expect(textCoverage(text, new Set(['a', 'b', 'c', 'd'])).status).toBe('ok');
    expect(textCoverage(text, new Set(['a', 'b', 'c'])).status).toBe('gesperrt');
  });

  it('nennt die Wörter, die bis zur Freigabe noch fehlen, die häufigsten zuerst', () => {
    const cov = textCoverage(text, new Set(['a', 'b']));
    expect(cov.share).toBeCloseTo(0.7);
    expect(cov.missing).toEqual(['c', 'd', 'e']);
    expect(cov.toUnlock).toEqual(['c', 'd']);
  });
});

describe('Diktat', () => {
  it('gleicht Wort für Wort ab, Satzzeichen und Groß/Klein zählen nicht', () => {
    const r = checkDictation('je suis a paris', 'Je suis à Paris.');
    expect(r.words.map((w) => w.ok)).toEqual([true, true, false, true]);
    expect(r).toMatchObject({ correct: 3, total: 4 });
  });

  it('fehlende und zusätzliche Wörter verschieben den Abgleich nicht', () => {
    const r = checkDictation('Tu très fatigué aujourd’hui ?', "Tu es très fatigué aujourd'hui ?");
    expect(r.words.filter((w) => !w.ok).map((w) => w.text)).toEqual(['es']);
    expect(checkDictation('Tu es vraiment très fatigué', 'Tu es très fatigué').correct).toBe(4);
  });
});

describe('Aussprache gegen Soll-Satz', () => {
  it('nimmt die beste Lesart der Spracherkennung, Akzente und Satzzeichen zählen nicht', () => {
    const r = checkSpoken(['je voudrais un cafe', "je voudrais un café s'il vous plaît"], "Je voudrais un café, s'il vous plaît.");
    expect(r).toMatchObject({ correct: 7, total: 7, understood: true });
    const half = checkSpoken(['je vais un café'], "Je voudrais un café, s'il vous plaît.");
    expect(half.understood).toBe(false);
    expect(half.words.filter((w) => !w.ok).map((w) => w.text)).toEqual(['voudrais', "s'il", 'vous', 'plaît.']);
    expect(checkSpoken([], 'Bonjour').ratio).toBe(0);
  });
});

function log(day: number, seconds: number, met?: boolean): DayLog {
  const l = updateDayLog(emptyDayLog(day, 0), { add: { vocab: seconds } }, 0);
  return met === undefined ? l : { ...l, goalMet: met };
}

describe('Tagesziel', () => {
  it('Minimum sind die fälligen Karten oder 5 Minuten', () => {
    expect(goalProgress(log(1, 150))).toMatchObject({ fraction: 0.5, met: false });
    expect(goalProgress(log(1, 300)).met).toBe(true);
    const cards = updateDayLog(emptyDayLog(1, 0), { dueAtStart: 10, dueDone: 10 }, 0);
    expect(goalProgress(cards).met).toBe(true);
    expect(cards.goalMet).toBe(true);
    const half = updateDayLog(emptyDayLog(1, 0), { dueAtStart: 10, dueDone: 5, add: { vocab: 60 } }, 0);
    expect(goalProgress(half).fraction).toBe(0.5);
    // ohne fällige Karten zählt nur die Zeit
    expect(goalProgress(updateDayLog(emptyDayLog(1, 0), { dueAtStart: 0, dueDone: 0 }, 0)).met).toBe(false);
  });

  it('ein einmal erfüllter Tag bleibt erfüllt', () => {
    const met = updateDayLog(emptyDayLog(1, 0), { add: { vocab: 300 } }, 0);
    expect(updateDayLog(met, { dueAtStart: 50, dueDone: 0 }, 0).goalMet).toBe(true);
  });
});

describe('Serie mit Puffer', () => {
  it('zählt Tage mit erfülltem Minimum', () => {
    const logs = [0, 1, 2, 3].map((i) => log(MONDAY + i, 300));
    expect(streak(logs, MONDAY + 3)).toMatchObject({ count: 4, today: true, frozen: false, buffersLeft: 2 });
  });

  it('heute noch nicht gelernt: die Serie steht, ist aber nicht gebrochen', () => {
    const logs = [0, 1, 2].map((i) => log(MONDAY + i, 300));
    expect(streak(logs, MONDAY + 3)).toMatchObject({ count: 3, today: false, frozen: false });
  });

  it('ein verpasster Tag friert die Serie ein, statt sie zu löschen', () => {
    const logs = [log(MONDAY, 300), log(MONDAY + 1, 300), log(MONDAY + 3, 300)];
    expect(streak(logs, MONDAY + 3)).toMatchObject({ count: 3, buffersLeft: 1 });
    expect(streak(logs.slice(0, 2), MONDAY + 3)).toMatchObject({ count: 2, frozen: true, today: false });
  });

  it('zwei Puffertage pro Woche, der dritte verpasste Tag beendet die Serie', () => {
    const logs = [log(MONDAY, 300), log(MONDAY + 1, 300), log(MONDAY + 4, 300)];
    expect(streak(logs, MONDAY + 4).count).toBe(3);
    const broken = [log(MONDAY, 300), log(MONDAY + 1, 300), log(MONDAY + 5, 300)];
    expect(streak(broken, MONDAY + 5).count).toBe(1);
  });

  it('der Puffer gilt je Kalenderwoche', () => {
    // Sa und So verpasst (alte Woche), Mo und Di verpasst (neue Woche): vier Tage Pause, Serie hält
    const logs = [log(MONDAY + 3, 300), log(MONDAY + 4, 300), log(MONDAY + 9, 300)];
    expect(streak(logs, MONDAY + 9).count).toBe(3);
  });

  it('Wochensumme für das gemeinsame Wochenziel', () => {
    const logs = [log(MONDAY - 1, 500), log(MONDAY, 300), log(MONDAY + 6, 200), log(MONDAY + 7, 900)];
    expect(weekSeconds(logs, MONDAY + 2).total).toBe(500);
  });
});

describe('Fortschritt', () => {
  const words = Array.from({ length: 300 }, (_, i) => ({ id: `w${i}`, cov: [1000, 800, 600, 500] }) as unknown as Word);
  const base = [500000, 500000, 490000, 490000];

  it('Textabdeckung je Niveau wächst mit den bekannten Wörtern', () => {
    expect(levelCoverage(words, new Set(), base)[0].percent).toBe(0);
    const some = levelCoverage(words, new Set(words.slice(0, 150).map((w) => w.id)), base);
    expect(some[0]).toEqual({ level: 'A1', percent: 65 });
    expect(some[1].percent).toBe(62);
    const few = levelCoverage(words, new Set(words.slice(0, 15).map((w) => w.id)), base);
    expect(few[0].percent).toBe(7);
  });

  it('Niveaus schalten über Wörter, Themen oder Prüfungen frei', () => {
    const units = { A1: { done: 0, total: 10 }, A2: { done: 0, total: 12 } };
    expect(unlockedLevels({ known: 0, units, exams: [] })).toEqual({ A1: true, A2: false, B1: false, B2: false });
    expect(unlockedLevels({ known: 700, units, exams: [] }).A2).toBe(true);
    expect(unlockedLevels({ known: 100, units: { ...units, A1: { done: 10, total: 10 } }, exams: [] }).A2).toBe(true);
    expect(unlockedLevels({ known: 100, units, exams: ['A1', 'A2'] }).B1).toBe(true);
    // eine bestandene Prüfung öffnet auch alles darunter
    expect(unlockedLevels({ known: 100, units, exams: ['A2'] })).toEqual({ A1: true, A2: true, B1: true, B2: false });
    expect(unlockedLevels({ known: 100, units, exams: ['B1'] })).toEqual({ A1: true, A2: true, B1: true, B2: true });
    expect(estimatedLevel({ known: 20, units, exams: [] }).label).toBe('Einstieg');
    expect(estimatedLevel({ known: 400, units, exams: [] }).label).toBe('A1 in Arbeit');
    expect(estimatedLevel({ known: 400, units, exams: ['A1'] }).label).toBe('A1 geschafft');
  });

  it('Tagesvorschlag Text: wiederholtes Hören an 2 bis 3 Tagen, sonst der nächste passende Text', () => {
    const t = (id: string, need: Record<string, number>): PackedText => ({ id, level: 'A1', kind: 'story', title: id, titleDe: id, rankLimit: 100, lines: [], questions: [], need, total: 100, outside: 0 });
    const texts = [t('t1', { a: 10 }), t('t2', { b: 50 }), t('t3', { a: 3 })];
    const known = new Set(['a']);
    expect(pickText(texts, known, new Map(), 10)?.text.id).toBe('t1');
    const heard = new Map<string, TextProgress>([['t1', { id: 't1', textId: 't1', days: [9], updatedAt: 0 }]]);
    expect(pickText(texts, known, heard, 10)).toMatchObject({ text: { id: 't1' }, repeat: true });
    // am selben Tag nicht noch einmal, sondern der nächste Text
    expect(pickText(texts, known, heard, 9)?.text.id).toBe('t3');
    const three = new Map<string, TextProgress>([['t1', { id: 't1', textId: 't1', days: [7, 8, 9], updatedAt: 0 }]]);
    expect(pickText(texts, known, three, 10)?.text.id).toBe('t3');
    expect(pickText([texts[1]], known, new Map(), 10)).toBeUndefined();
  });
});
