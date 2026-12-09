import { describe, expect, it } from 'vitest';
import { EXAMS } from '@/src/content/pack';
import { choicePoints, countCorrect, criteriaPoints, estimateMinutes, examOutcome, examReadiness, partPoints, prepSeconds, wordCount } from '@/src/core/exam';
import type { LevelInput } from '@/src/core/motivation/progress';

describe('Probeprüfung: Punkte', () => {
  it('Hören und Lesen: Anteil richtiger Antworten auf 25 Punkte, in halben Punkten', () => {
    expect(choicePoints(16, 16)).toBe(25);
    expect(choicePoints(0, 16)).toBe(0);
    expect(choicePoints(8, 16)).toBe(12.5);
    expect(choicePoints(5, 16)).toBe(8); // 7,8125 → 8
    expect(choicePoints(1, 3)).toBe(8.5); // 8,33 → 8,5
    expect(choicePoints(3, 0)).toBe(0);
    expect(choicePoints(20, 16)).toBe(25);
  });

  it('zählt richtige Antworten über alle Aufnahmen, ohne Antwort zählt falsch', () => {
    const sections = [{ questions: [{ correct: 0 }, { correct: 2 }] }, { questions: [{ correct: 1 }] }];
    expect(countCorrect(sections, [[0, 2], [1]])).toEqual({ correct: 3, total: 3 });
    expect(countCorrect(sections, [[0, null], [2]])).toEqual({ correct: 1, total: 3 });
    expect(countCorrect(sections, [])).toEqual({ correct: 0, total: 3 });
  });

  it('Selbsteinschätzung: erfüllt voll, teilweise halb, nicht und offen gar nicht', () => {
    expect(criteriaPoints(['yes', 'yes', 'yes', 'yes'])).toBe(25);
    expect(criteriaPoints(['no', 'no', 'no', 'no'])).toBe(0);
    expect(criteriaPoints(['yes', 'partly', 'no', 'yes'])).toBe(15.5); // 2,5 / 4 · 25 = 15,625
    expect(criteriaPoints(['partly', 'partly', 'partly'])).toBe(12.5);
    expect(criteriaPoints(['yes', null, undefined])).toBe(8.5);
    expect(criteriaPoints([])).toBe(0);
  });

  it('mehrere Aufgaben eines Teils zählen gleich viel', () => {
    expect(partPoints([25, 15])).toBe(20);
    expect(partPoints([25, 0, 12])).toBe(12.5); // 12,33 → 12,5
    expect(partPoints([30])).toBe(25);
    expect(partPoints([])).toBe(0);
  });

  it('DELF-Regel: 50 von 100 und in jedem Teil mindestens 5', () => {
    expect(examOutcome({ listening: 12.5, reading: 12.5, writing: 12.5, speaking: 12.5 })).toEqual({ total: 50, passed: true, weak: [] });
    expect(examOutcome({ listening: 12.5, reading: 12.5, writing: 12.5, speaking: 12 }).passed).toBe(false);
    // genug Punkte, aber ein Teil unter 5
    const weak = examOutcome({ listening: 25, reading: 25, writing: 25, speaking: 4.5 });
    expect(weak.total).toBe(79.5);
    expect(weak.passed).toBe(false);
    expect(weak.weak).toEqual(['speaking']);
    expect(examOutcome({ listening: 5, reading: 20, writing: 15, speaking: 10 }).passed).toBe(true);
    expect(examOutcome({ listening: 0, reading: 0, writing: 0, speaking: 0 })).toEqual({ total: 0, passed: false, weak: ['listening', 'reading', 'writing', 'speaking'] });
  });
});

describe('Probeprüfung: Hilfen', () => {
  it('zählt Wörter wie im DELF (Apostroph verbindet, Satzzeichen zählen nicht)', () => {
    expect(wordCount("J'habite à Paris depuis 2 ans.")).toBe(6);
    expect(wordCount('Salut Camille ! Ça va ?')).toBe(4);
    expect(wordCount('  \n ')).toBe(0);
    expect(wordCount('c’est-à-dire\nbisous')).toBe(2);
  });

  it('Vorbereitungszeit aus der Aufgabe', () => {
    expect(prepSeconds('Teil 3 – Meinung zu einem Text (10 Minuten Vorbereitung): Lesen Sie …')).toBe(600);
    expect(prepSeconds('Standpunkt vertreten (30 Minuten Vorbereitung): …')).toBe(1800);
    expect(prepSeconds('Teil 1 – Gespräch (ohne Vorbereitung): …')).toBe(0);
    expect(prepSeconds('Gespräch mit der Prüferin: Stellen Sie sich vor.')).toBe(0);
    expect(prepSeconds('Rollenspiel: Sie sind auf einem Markt …')).toBe(120);
  });

  it('schätzt die Dauer der vier Prüfungen plausibel', () => {
    const minutes = EXAMS.map(estimateMinutes);
    expect(minutes).toHaveLength(4);
    for (const m of minutes) {
      expect(m % 5).toBe(0);
      expect(m).toBeGreaterThanOrEqual(30);
      expect(m).toBeLessThanOrEqual(180);
    }
    // höhere Niveaus dauern länger
    expect(minutes[3]).toBeGreaterThan(minutes[0]);
  });

  it('jede Prüfung im Paket lässt sich voll punkten', () => {
    for (const exam of EXAMS) {
      const listening = exam.listening.reduce((s, r) => s + r.questions.length, 0);
      const reading = exam.reading.reduce((s, r) => s + r.questions.length, 0);
      const parts = {
        listening: choicePoints(listening, listening),
        reading: choicePoints(reading, reading),
        writing: partPoints(exam.writing.map((w) => criteriaPoints(w.points.map(() => 'yes' as const)))),
        speaking: partPoints(exam.speaking.map((s) => criteriaPoints(s.points.map(() => 'yes' as const)))),
      };
      expect(examOutcome(parts)).toEqual({ total: 100, passed: true, weak: [] });
    }
  });
});

describe('Probeprüfung: Bereitschaft', () => {
  const units = { A1: { done: 3, total: 10 }, A2: { done: 0, total: 12 } };
  const input = (patch: Partial<LevelInput> = {}): LevelInput => ({ known: 200, units, exams: [], ...patch });

  it('A1 ist bereit, sobald A2 offen wäre, sonst ein ruhiger Hinweis', () => {
    const early = examReadiness('A1', input());
    expect(early.ready).toBe(false);
    expect(early.hint).toContain('3 von 10');
    expect(early.hint).toContain('jetzt 200');
    expect(examReadiness('A1', input({ known: 650 }))).toEqual({ ready: true, hint: null });
    expect(examReadiness('A1', input({ units: { ...units, A1: { done: 10, total: 10 } } })).ready).toBe(true);
  });

  it('A2 und B1 folgen den Freischaltungen, B2 der Probeprüfung B1', () => {
    expect(examReadiness('A2', input()).hint).toContain('erst A1');
    expect(examReadiness('A2', input({ known: 700 })).hint).toContain('1500');
    expect(examReadiness('A2', input({ known: 1600 })).ready).toBe(true);
    expect(examReadiness('B1', input({ known: 1600 })).hint).toContain('1900');
    expect(examReadiness('B1', input({ known: 2000 })).ready).toBe(true);
    expect(examReadiness('B2', input({ known: 2000 })).ready).toBe(false);
    expect(examReadiness('B2', input({ known: 2000, exams: ['A1', 'A2', 'B1'] })).ready).toBe(true);
  });
});
