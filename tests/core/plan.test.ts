import { describe, expect, it } from 'vitest';
import type { PackedText, PackedUnit } from '@/src/content/types';
import { emptyDayLog, updateDayLog } from '@/src/core/motivation/goal';
import { nextSuggestion, pickSpeak, todayPlan, type PlanInput, type SpeakTask } from '@/src/core/motivation/plan';
import { mergeDays, summaryOf, weeklyGoal } from '@/src/core/motivation/summary';
import { dayOf } from '@/src/core/time';
import type { DayLog, TextProgress, UnitProgress, Word } from '@/src/core/types';

const DAY = dayOf(new Date(2026, 11, 8, 12).getTime()); // ein Dienstag
const ids = (n: number, prefix = 'w') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

function unit(id: string, requires: string[], req: string[]): PackedUnit {
  return { id, level: 'A1', order: 1, requires, req, exercises: [{ id: `${id}-x1`, req }], bilanz: [] } as unknown as PackedUnit;
}
function text(id: string, need: Record<string, number>): PackedText {
  const total = Object.values(need).reduce((a, b) => a + b, 0);
  return { id, level: 'A1', need, total, outside: 0, rankLimit: 100 } as unknown as PackedText;
}

const TASKS: SpeakTask[] = [
  { kind: 'minidialog', id: 'md-01', level: 'A1' },
  { kind: 'writing', id: 'w-a1-01', level: 'A1' },
  { kind: 'roleplay', id: 'rp-01', level: 'A2' },
];

function input(patch: Partial<PlanInput> = {}): PlanInput {
  return {
    day: DAY,
    due: 0,
    reviewsToday: 0,
    newLeft: 20,
    newToday: 0,
    known: new Set(),
    units: [unit('a1-01', [], ['w0', 'w1', 'w2']), unit('a1-02', ['a1-01'], ['w3'])],
    unitProgress: new Map(),
    grammarToday: false,
    texts: [text('t1', { w0: 50, w1: 30, w2: 20 })],
    textProgress: new Map(),
    speakTasks: TASKS,
    speakDone: new Set(),
    unlocked: { A1: true, A2: false, B1: false, B2: false },
    speakToday: false,
    ...patch,
  };
}

describe('Tagesvorschlag', () => {
  it('am ersten Tag: neue Wörter und die erste Einheit, noch kein Text und kein Gespräch', () => {
    const plan = todayPlan(input());
    expect(plan.map((s) => s.kind)).toEqual(['new', 'unit']);
    expect(plan[1]).toMatchObject({ unitId: 'a1-01', step: 'dialog', missing: ['w0', 'w1', 'w2'] });
    expect(nextSuggestion(plan)?.kind).toBe('new');
  });

  it('hält die Reihenfolge ein: fällige Karten, neue Wörter, Einheit, Text, Sprechen', () => {
    const plan = todayPlan(input({ due: 12, known: new Set(ids(40)) }));
    expect(plan.map((s) => s.kind)).toEqual(['reviews', 'new', 'unit', 'text', 'speak']);
    expect(plan[0]).toMatchObject({ count: 12, done: false });
    expect(plan[2]).toMatchObject({ missing: [] });
    expect(plan[4]).toMatchObject({ type: 'pronounce' });
  });

  it('Erledigtes bleibt stehen und ist abgehakt, der nächste offene Schritt rückt vor', () => {
    const plan = todayPlan(input({ due: 0, reviewsToday: 30, newLeft: 0, newToday: 20, known: new Set(ids(40)), grammarToday: true }));
    expect(plan.slice(0, 3).map((s) => [s.kind, s.done])).toEqual([
      ['reviews', true],
      ['new', true],
      ['unit', true],
    ]);
    expect(nextSuggestion(plan)?.kind).toBe('text');
  });

  it('ohne fällige Karten und ohne Abfragen heute gibt es keinen Wiederholungs-Eintrag', () => {
    expect(todayPlan(input()).some((s) => s.kind === 'reviews')).toBe(false);
    expect(todayPlan(input({ newLeft: 0 })).some((s) => s.kind === 'new')).toBe(false);
  });

  it('nimmt die nächste freie Einheit und nennt ihren nächsten Schritt', () => {
    const progress = new Map<string, UnitProgress>([
      ['a1-01', { id: 'a1-01', unitId: 'a1-01', practiceRounds: 2, practiceBest: 0.9, bilanz: { day: DAY - 1, score: 0.9, passed: true }, updatedAt: 0 }],
      ['a1-02', { id: 'a1-02', unitId: 'a1-02', dialogDay: DAY - 1, discoverDay: DAY - 1, practiceRounds: 0, practiceBest: 0, updatedAt: 0 }],
    ]);
    const plan = todayPlan(input({ unitProgress: progress }));
    expect(plan.find((s) => s.kind === 'unit')).toMatchObject({ unitId: 'a1-02', step: 'rule' });
    const all = new Map(progress).set('a1-02', { ...progress.get('a1-02')!, skipped: true });
    expect(todayPlan(input({ unitProgress: all })).some((s) => s.kind === 'unit')).toBe(false);
  });

  it('ein Text kommt erst, wenn er die Abdeckungsregel erfüllt, und gilt nach dem Lesen als erledigt', () => {
    expect(todayPlan(input({ known: new Set(['w0', 'w1']) })).some((s) => s.kind === 'text')).toBe(false);
    const open = todayPlan(input({ known: new Set(['w0', 'w1', 'w2']) })).find((s) => s.kind === 'text');
    expect(open).toMatchObject({ textId: 't1', repeat: false, done: false });
    const read = new Map<string, TextProgress>([['t1', { id: 't1', textId: 't1', days: [DAY], updatedAt: 0 }]]);
    expect(todayPlan(input({ known: new Set(['w0', 'w1', 'w2']), textProgress: read })).find((s) => s.kind === 'text')).toMatchObject({ textId: 't1', done: true });
    const yesterday = new Map<string, TextProgress>([['t1', { id: 't1', textId: 't1', days: [DAY - 1], updatedAt: 0 }]]);
    expect(todayPlan(input({ known: new Set(['w0', 'w1', 'w2']), textProgress: yesterday })).find((s) => s.kind === 'text')).toMatchObject({ repeat: true, done: false });
  });
});

describe('Sprechen und Schreiben im Tagesvorschlag', () => {
  const base = { speakTasks: TASKS, speakDone: new Set<string>(), unlocked: { A1: true, A2: false, B1: false, B2: false } };

  it('erst Nachsprechen, ab 150 Wörtern Aufgaben des freigeschalteten Niveaus', () => {
    expect(pickSpeak({ ...base, day: DAY, known: new Set(ids(10)) })).toBeUndefined();
    expect(pickSpeak({ ...base, day: DAY, known: new Set(ids(60)) })).toEqual({ type: 'pronounce' });
    const even = DAY % 2 === 0 ? DAY : DAY + 1;
    expect(pickSpeak({ ...base, day: even, known: new Set(ids(200)) })).toEqual({ type: 'minidialog', id: 'md-01' });
    expect(pickSpeak({ ...base, day: even + 1, known: new Set(ids(200)) })).toEqual({ type: 'writing', id: 'w-a1-01' });
  });

  it('überspringt Gemachtes, wechselt die Art, wenn nichts mehr offen ist, und nimmt A2 erst nach Freischaltung', () => {
    const even = DAY % 2 === 0 ? DAY : DAY + 1;
    const known = new Set(ids(200));
    expect(pickSpeak({ ...base, day: even, known, speakDone: new Set(['md-01']) })).toEqual({ type: 'writing', id: 'w-a1-01' });
    expect(pickSpeak({ ...base, day: even, known, speakDone: new Set(['md-01', 'w-a1-01']) })).toEqual({ type: 'pronounce' });
    expect(pickSpeak({ ...base, day: even, known, speakDone: new Set(['md-01']), unlocked: { A1: true, A2: true, B1: false, B2: false } })).toEqual({ type: 'roleplay', id: 'rp-01' });
  });
});

describe('Partner-Übersicht', () => {
  const log = (day: number, device: string, seconds: number, speak = 0): DayLog => ({
    ...updateDayLog({ ...emptyDayLog(day, 0), id: `d${day}-${device}` }, { add: { vocab: seconds, speak } }, 0),
  });

  it('legt die Tagesprotokolle mehrerer Geräte zusammen', () => {
    const days = mergeDays([log(DAY, 'handy', 200), log(DAY, 'laptop', 150), log(DAY - 1, 'handy', 400)]);
    expect(days).toHaveLength(2);
    const today = days.find((d) => d.day === DAY)!;
    expect(today.seconds.vocab).toBe(350);
    expect(today.goalMet).toBe(true);
  });

  it('enthält Serie, Wortschatz, Themen und Wochenzeit, aber nichts über Fehler', () => {
    const words = ids(3).map((id) => ({ id, cov: [100000, 100000, 100000, 100000] }) as unknown as Word);
    const summary = summaryOf({
      userId: 'u1',
      name: 'Leon',
      today: DAY,
      now: 5,
      cards: new Map(),
      dayLogs: [log(DAY, 'handy', 200, 100), log(DAY, 'laptop', 150), log(DAY - 1, 'handy', 400)],
      unitProgress: new Map([['a1-01', { id: 'a1-01', unitId: 'a1-01', practiceRounds: 1, practiceBest: 1, skipped: true, updatedAt: 0 }]]),
      exams: [],
      words,
      units: [unit('a1-01', [], []), unit('a1-02', ['a1-01'], [])],
      coverageBase: [0, 0, 0, 0],
    });
    expect(summary).toMatchObject({ name: 'Leon', streak: 2, todayGoalMet: true, knownWords: 0, secureWords: 0, topicsDone: 1, weekSeconds: 850, weekSpeakSeconds: 100, level: 'Einstieg', updatedAt: 5 });
    expect(Object.keys(summary).sort()).toEqual(['coverage', 'knownWords', 'level', 'name', 'secureWords', 'streak', 'todayGoalMet', 'topicsDone', 'updatedAt', 'userId', 'weekSeconds', 'weekSpeakSeconds']);
  });

  it('gemeinsames Wochenziel: beide zusammen', () => {
    expect(weeklyGoal(3 * 3600, 2 * 3600, 600)).toMatchObject({ seconds: 18000, fraction: 0.5, met: false });
    expect(weeklyGoal(6 * 3600, 5 * 3600, 600).met).toBe(true);
    expect(weeklyGoal(100, 0, 0).fraction).toBe(0);
  });
});
