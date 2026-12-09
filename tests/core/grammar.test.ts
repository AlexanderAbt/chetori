import { describe, expect, it } from 'vitest';
import type { PackedExercise, PackedUnit } from '@/src/content/types';
import { buildPuzzle, buildTiles, checkAnswer, checkBuild, checkExercise, parseGaps, solutionText, solved, wrongIndex } from '@/src/core/grammar/check';
import { conjugate, drillItems, withPronoun, type ConjData } from '@/src/core/grammar/conjugate';
import {
  availableExercises,
  bilanzResult,
  currentUnit,
  errorRate,
  minutesFor,
  nextStep,
  pickPractice,
  unitGate,
  unitsToRevisit,
  wordsToLearn,
} from '@/src/core/grammar/unlock';
import type { ExerciseResult, UnitProgress } from '@/src/core/types';
import conjJson from '@/content/pack/conj.json';

const conj = conjJson as unknown as ConjData;
const base = { hint: 'h', explain: 'e' };

describe('Übungen prüfen', () => {
  it('zerlegt Lücken und setzt Lösungen ein', () => {
    expect(parseGaps('Je {suis|…} là.')).toEqual([{ text: 'Je ' }, { gap: ['suis', '…'] }, { text: ' là.' }]);
    expect(solved("Il {n'est} pas {là|ici}.")).toBe("Il n'est pas là.");
  });

  it('Lückentext: richtig, Akzentfehler zählt mit Hinweis, sonst falsch', () => {
    const ex: PackedExercise = { ...base, id: 'c1', type: 'cloze', fr: 'Vous {êtes} là ?', de: 'Seid ihr da?', req: [] };
    expect(checkExercise(ex, 'êtes')).toMatchObject({ correct: true, kind: 'correct' });
    expect(checkExercise(ex, 'Etes')).toMatchObject({ correct: true, kind: 'accent' });
    expect(checkExercise(ex, 'est')).toMatchObject({ correct: false, kind: 'wrong', expected: 'Vous êtes là ?' });
  });

  it('keine Tippfehler-Toleranz: ein Buchstabe ist oft die Grammatik', () => {
    expect(checkAnswer('allé', ['allée']).correct).toBe(false);
    expect(checkAnswer('Nous sommes allés', ['Nous sommes allés.']).correct).toBe(true);
    expect(checkAnswer('tu es la ?', ['Tu es là ?']).kind).toBe('accent');
  });

  it('mehrere Lücken und Dialog', () => {
    const ex: PackedExercise = {
      ...base,
      id: 'd1',
      type: 'dialog',
      lines: [
        { who: 'A', fr: 'Tu {es} de Paris ?', de: '' },
        { who: 'B', fr: 'Non, je {suis} de Lyon.', de: '' },
      ],
      req: [],
    };
    expect(checkExercise(ex, ['es', 'suis']).correct).toBe(true);
    expect(checkExercise(ex, ['es', 'es']).correct).toBe(false);
    expect(solutionText(ex)).toBe('Tu es de Paris ? Non, je suis de Lyon.');
  });

  it('Satz bauen: Kacheln sind gemischt, Reihenfolge wird geprüft', () => {
    const ex: PackedExercise = { ...base, id: 's1', type: 'build', de: '', answer: 'Je ne suis pas seul.', extra: ['es'], req: [] };
    const tiles = buildTiles(ex.answer, ex.extra, 7);
    expect([...tiles].sort()).toEqual(['Je', 'es', 'ne', 'pas', 'seul.', 'suis'].sort());
    expect(tiles.slice(0, 5).join(' ')).not.toBe(ex.answer);
    expect(checkExercise(ex, ['Je', 'ne', 'suis', 'pas', 'seul.']).correct).toBe(true);
    expect(checkExercise(ex, ['Je', 'suis', 'ne', 'pas', 'seul.']).correct).toBe(false);
  });

  it('Form erkennen und Fehler finden', () => {
    const rec: PackedExercise = { ...base, id: 'r1', type: 'recognize', fr: 'Elles sont ici.', question: '?', options: ['a', 'b'], correct: 1, de: '', req: [] };
    expect(checkExercise(rec, 1).correct).toBe(true);
    expect(checkExercise(rec, 0).correct).toBe(false);
    const err = { ...base, id: 'e1', type: 'error' as const, fr: 'Elle est allé au cinéma.', wrong: 'allé', fix: 'allée', de: '', req: [] };
    expect(wrongIndex(err)).toBe(2);
    expect(checkExercise(err, 'allée')).toMatchObject({ correct: true, expected: 'Elle est allée au cinéma.' });
    expect(checkExercise(err, 'allés').correct).toBe(false);
  });
});

describe('Satz bauen und Lücken: Stolperstellen', () => {
  it('ein Satzzeichen am Ende ist keine eigene Kachel, es steht fest dahinter', () => {
    const { tiles, end } = buildPuzzle('Il y a un café ici ?', ['est'], 3);
    expect(end).toBe(' ?');
    expect([...tiles].sort()).toEqual(['Il', 'a', 'café', 'est', 'ici', 'un', 'y'].sort());
    expect(buildPuzzle('Je ne suis pas seul.').tiles.sort()).toEqual(['Je', 'ne', 'pas', 'seul', 'suis'].sort());
    expect(buildPuzzle('Je ne suis pas seul.').end).toBe('.');
    // ein frei stehendes Satzzeichen mitten im Satz hängt am Wort davor
    expect(buildTiles('Attention : il pleut', [], 2).sort()).toEqual(['Attention :', 'il', 'pleut'].sort());
  });

  it('andere gültige Wortfolgen zählen, auch mit anderem letzten Wort', () => {
    const ex: PackedExercise = { ...base, id: 's2', type: 'build', de: '', answer: 'Il y a un café ici ?', alt: ['Ici, il y a un café ?'], req: [] };
    const { tiles } = buildPuzzle(ex.answer, [], 1);
    expect(tiles).not.toContain('?');
    expect(checkExercise(ex, ['Il', 'y', 'a', 'un', 'café', 'ici']).correct).toBe(true);
    expect(checkExercise(ex, ['ici', 'Il', 'y', 'a', 'un', 'café'])).toMatchObject({ correct: true, expected: 'Ici, il y a un café ?' });
    expect(checkExercise(ex, ['Il', 'y', 'a', 'ici', 'un', 'café']).correct).toBe(false);
  });

  it('eine Ablenker-Kachel mit anderem Akzent ist falsch, nicht fast richtig', () => {
    expect(checkBuild(['Il', 'va', 'a', 'Paris'], 'Il va à Paris.')).toMatchObject({ correct: false, kind: 'wrong' });
  });

  it("Lücken wie {qu'elle} sind ein Stück, beide Apostrophe gelten", () => {
    const ex: PackedExercise = { ...base, id: 'c9', type: 'cloze', fr: "C'est la musique {qu'elle} écoute.", de: '', req: [] };
    expect(parseGaps(ex.fr)).toEqual([{ text: "C'est la musique " }, { gap: ["qu'elle"] }, { text: ' écoute.' }]);
    expect(checkExercise(ex, ["qu'elle"]).kind).toBe('correct');
    expect(checkExercise(ex, ['qu’elle']).kind).toBe('correct');
    expect(checkExercise(ex, ["qu' elle"]).correct).toBe(true);
    expect(checkExercise(ex, ['que elle']).correct).toBe(false);
    const on: PackedExercise = { ...base, id: 'c8', type: 'cloze', fr: "Une histoire {qu'on|qu’on} lit.", de: '', req: [] };
    expect(checkExercise(on, ['qu’on']).kind).toBe('correct');
  });
});

describe('Konjugations-Drill', () => {
  it('einfache Zeiten aus der Tabelle', () => {
    expect(conjugate(conj, 'aller', 'present', 5)).toEqual(['allons']);
    expect(conjugate(conj, 'être', 'imparfait', 0)).toEqual(['étais']);
    expect(conjugate(conj, 'avoir', 'futur', 1)).toEqual(['auras']);
  });

  it('passé composé mit avoir und mit être (Angleichung)', () => {
    expect(conjugate(conj, 'manger', 'passe-compose', 0)).toEqual(['ai mangé']);
    expect(conjugate(conj, 'aller', 'passe-compose', 3)).toEqual(['est allée']);
    expect(conjugate(conj, 'aller', 'passe-compose', 8)).toEqual(['sont allées']);
    expect(conjugate(conj, 'aller', 'passe-compose', 5)).toEqual(['sommes allés', 'sommes allées']);
  });

  it('futur proche, passé récent, Imperativ', () => {
    expect(conjugate(conj, 'manger', 'futur-proche', 0)).toEqual(['vais manger']);
    expect(conjugate(conj, 'arriver', 'passe-recent', 2)).toEqual(["vient d'arriver"]);
    expect(conjugate(conj, 'manger', 'passe-recent', 2)).toEqual(['vient de manger']);
    expect(conjugate(conj, 'aller', 'imperatif', 1)).toEqual(['va']);
    expect(conjugate(conj, 'aller', 'imperatif', 0)).toEqual([]);
  });

  it('Anzeige mit Pronomen', () => {
    expect(withPronoun(0, 'ai mangé', 'passe-compose')).toBe("j'ai mangé");
    expect(withPronoun(5, 'allons', 'present')).toBe('nous allons');
    // stummes h wie ein Vokal, h aspiré ohne Apostroph
    expect(withPronoun(0, 'habite', 'present')).toBe("j'habite");
    expect(withPronoun(0, 'hésite', 'present')).toBe("j'hésite");
    expect(withPronoun(0, 'habite', 'subjonctif')).toBe("que j'habite");
    expect(withPronoun(0, 'hais', 'present')).toBe('je hais');
    expect(withPronoun(0, 'heurte', 'present')).toBe('je heurte');
    expect(withPronoun(2, 'aille', 'subjonctif')).toBe("qu'il aille");
  });

  it('erzeugt gemischte Aufgaben', () => {
    const items = drillItems(conj, [{ verb: 'être', tense: 'present' }, { verb: 'avoir', tense: 'present' }], 6, 3);
    expect(items).toHaveLength(6);
    for (const item of items) expect(item.answers.length).toBeGreaterThan(0);
    expect(drillItems(conj, [{ verb: 'être', tense: 'present' }], 6, 3)).toEqual(drillItems(conj, [{ verb: 'être', tense: 'present' }], 6, 3));
  });
});

function unit(id: string, requires: string[], exercises: { id: string; req: string[]; type?: 'cloze' | 'bank' }[]): PackedUnit {
  const ex = exercises.map(
    (e): PackedExercise =>
      e.type === 'bank'
        ? { ...base, id: e.id, type: 'bank', fr: 'Je {suis} là.', options: ['es', 'est'], de: '', req: e.req }
        : { ...base, id: e.id, type: 'cloze', fr: 'Je {suis} là.', de: '', req: e.req },
  );
  return {
    id,
    level: 'A1',
    order: 1,
    title: id,
    grammar: '',
    goal: '',
    requires,
    rankLimit: 100,
    newWords: [],
    dialog: { title: '', scene: '', lines: [] },
    discover: { examples: [], question: '', answer: '' },
    rule: { id: `a1-${id}`, level: 'A1', title: '', summary: '', examples: [] },
    drills: [],
    exercises: ex,
    apply: { kind: 'write', task: '', minWords: 20, points: [], sample: '', sampleDe: '' },
    bilanz: [],
    req: [...new Set(exercises.flatMap((e) => e.req))],
  };
}

const done = (unitId: string): UnitProgress => ({ id: unitId, unitId, practiceRounds: 1, practiceBest: 1, bilanz: { day: 1, score: 1, passed: true }, updatedAt: 0 });
const result = (unitId: string, exerciseId: string, correct: boolean, at: number): ExerciseResult => ({
  id: `${unitId}${exerciseId}${at}`,
  exerciseId,
  unitId,
  topicId: unitId,
  at,
  day: 1,
  correct,
  context: 'practice',
});

describe('Freischaltregeln', () => {
  const exercises = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, req: i < 9 ? ['a', 'b'] : ['a', 'x', 'y'] }));
  const u1 = unit('u1', [], exercises);
  const u2 = unit('u2', ['u1'], exercises);

  it('eine Übung verwendet nur bekannte Wörter', () => {
    expect(availableExercises(u1.exercises, new Set(['a']))).toHaveLength(0);
    expect(availableExercises(u1.exercises, new Set(['a', 'b']))).toHaveLength(9);
    expect(availableExercises(u1.exercises, new Set(['a', 'b', 'x', 'y']))).toHaveLength(12);
  });

  it('fehlende Wörter mit Zeitangabe: 12 Wörter sind etwa 5 Minuten', () => {
    expect(minutesFor(12)).toBe(5);
    expect(minutesFor(0)).toBe(0);
    const gate = unitGate(u1, new Map(), new Set(['a']));
    expect(gate.missingWords).toEqual(['b', 'x', 'y']);
    expect(gate.minutes).toBe(1);
    expect(gate.status).toBe('offen');
  });

  it('Wortvorrat zu klein: Sätze würden sich wiederholen', () => {
    expect(unitGate(u1, new Map(), new Set(['a'])).poolTooSmall).toBe(true);
    expect(unitGate(u1, new Map(), new Set(['a', 'b'])).poolTooSmall).toBe(false);
  });

  it('Voraussetzungen: Themen davor', () => {
    expect(unitGate(u2, new Map(), new Set()).status).toBe('gesperrt');
    expect(unitGate(u2, new Map(), new Set()).missingUnits).toEqual(['u1']);
    const progress = new Map([['u1', done('u1')]]);
    expect(unitGate(u2, progress, new Set()).status).toBe('offen');
    expect(unitGate(u1, progress, new Set()).status).toBe('fertig');
    expect(currentUnit([u1, u2], new Map())?.id).toBe('u1');
    expect(currentUnit([u1, u2], progress)?.id).toBe('u2');
  });

  it('übersprungen per Bilanz-Test zählt als erledigt', () => {
    const skipped = new Map<string, UnitProgress>([['u1', { id: 'u1', unitId: 'u1', practiceRounds: 0, practiceBest: 0, skipped: true, updatedAt: 0 }]]);
    expect(unitGate(u2, skipped, new Set()).status).toBe('offen');
    expect(bilanzResult(8, 10)).toEqual({ score: 0.8, passed: true });
    expect(bilanzResult(7, 10).passed).toBe(false);
  });

  it('die sechs Schritte in der richtigen Reihenfolge', () => {
    const p: UnitProgress = { id: 'u1', unitId: 'u1', practiceRounds: 0, practiceBest: 0, updatedAt: 0 };
    expect(nextStep(undefined)).toBe('dialog');
    expect(nextStep({ ...p, dialogDay: 1 })).toBe('discover');
    expect(nextStep({ ...p, dialogDay: 1, discoverDay: 1 })).toBe('rule');
    expect(nextStep({ ...p, dialogDay: 1, discoverDay: 1, ruleDay: 1 })).toBe('practice');
    expect(nextStep({ ...p, dialogDay: 1, discoverDay: 1, ruleDay: 1, practiceRounds: 1 })).toBe('apply');
    expect(nextStep({ ...p, dialogDay: 1, discoverDay: 1, ruleDay: 1, practiceRounds: 1, applyDay: 1 })).toBe('bilanz');
    expect(nextStep(done('u1'))).toBe('done');
  });

  it('zuerst die Wörter lernen, die die meisten Übungen freischalten', () => {
    expect(wordsToLearn(u1, new Set(['a']))[0]).toBe('b');
    expect(wordsToLearn(u1, new Set(['a', 'b'])).sort()).toEqual(['x', 'y']);
  });

  it('Übungsrunde: Neues zuerst, Wortbank nur beim ersten Kontakt, alte Themen eingemischt', () => {
    const withBank = unit('u3', [], [{ id: 'k0', req: [], type: 'bank' }, ...Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, req: [] }))]);
    const first = pickPractice(withBank, new Set(), [], [], 1);
    expect(first).toHaveLength(10);
    expect(first[0].ex.id).toBe('k0');
    const results = first.map((item, i) => result('u3', item.ex.id, i !== 3, i));
    const second = pickPractice(withBank, new Set(), results, [], 2);
    // erst die fünf noch nie gesehenen, dann die falsch gelöste
    expect(second.slice(0, 5).map((i) => i.ex.id)).toEqual(['c9', 'c10', 'c11', 'c12', 'c13']);
    expect(second[5].ex.id).toBe(first[3].ex.id);
    expect(second.some((i) => i.ex.type === 'bank')).toBe(false);
    const mixed = pickPractice(withBank, new Set(['a', 'b']), [], [u1], 3);
    expect(mixed.filter((i) => i.context === 'mix')).toHaveLength(2);
    expect(mixed.filter((i) => i.context === 'mix').every((i) => i.unitId === 'u1')).toBe(true);
    expect(mixed).toHaveLength(10);
  });

  it('Fehlerquote je Thema, hohe Quote plant das Thema neu ein', () => {
    const results = Array.from({ length: 10 }, (_, i) => result('u1', `c${i}`, i >= 4, i));
    expect(errorRate('u1', results)).toEqual({ n: 10, rate: 0.4 });
    expect(unitsToRevisit([u1, u2], new Map([['u1', done('u1')]]), results)).toEqual(['u1']);
    const good = Array.from({ length: 10 }, (_, i) => result('u1', `c${i}`, i >= 1, i));
    expect(unitsToRevisit([u1], new Map([['u1', done('u1')]]), good)).toEqual([]);
    // nicht erledigte Themen werden nicht neu eingeplant
    expect(unitsToRevisit([u1], new Map(), results)).toEqual([]);
  });
});
