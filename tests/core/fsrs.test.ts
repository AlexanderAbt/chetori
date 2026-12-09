import { describe, expect, it } from 'vitest';
import { createScheduler } from '@/src/core/fsrs';
import { dayOf, fsrsTime, weekStartOf, weekdayOf } from '@/src/core/time';

describe('FSRS-Hülle', () => {
  const s = createScheduler();
  const day = 20000;

  it('erste Abstände wie im Konzept: Gut etwa 3 Tage, Einfach etwa 16 Tage', () => {
    expect(s.first(day, 1).scheduledDays).toBe(1);
    expect(s.first(day, 2).scheduledDays).toBe(2);
    expect(s.first(day, 3).scheduledDays).toBe(3);
    expect(s.first(day, 4).scheduledDays).toBe(16);
  });

  it('Abstände wachsen bei „Gut“ zum Fälligkeitstag', () => {
    let state = s.first(day, 3);
    const days = [state.scheduledDays];
    let d = day;
    for (let i = 0; i < 4; i++) {
      d += state.scheduledDays;
      state = s.next(state, d, 3);
      days.push(state.scheduledDays);
    }
    expect(days).toEqual([3, 11, 35, 101, 269]);
    expect(state.reps).toBe(5);
  });

  it('„Nochmal“ senkt die Stabilität und zählt als vergessen', () => {
    let state = s.first(day, 3);
    state = s.next(state, day + 3, 3);
    const lapsed = s.next(state, day + 14, 1);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.stability).toBeLessThan(state.stability);
    expect(lapsed.difficulty).toBeGreaterThan(state.difficulty);
  });

  it('Vorschau nennt die Abstände aller vier Bewertungen', () => {
    expect(s.preview(null, day)).toEqual({ 1: 1, 2: 2, 3: 3, 4: 16 });
    const state = s.first(day, 3);
    const p = s.preview(state, day + 3);
    expect(p[3]).toBe(11);
    expect(p[2]).toBeLessThan(p[3]);
    expect(p[4]).toBeGreaterThan(p[3]);
  });

  it('Abrufwahrscheinlichkeit liegt am Fälligkeitstag beim Zielwert 90 %', () => {
    const state = s.first(day, 3);
    expect(s.retrievability(state, day)).toBe(1);
    expect(s.retrievability(state, day + 3)).toBeGreaterThan(0.88);
    expect(s.retrievability(state, day + 3)).toBeLessThan(0.93);
    expect(s.retrievability(state, day + 60)).toBeLessThan(0.6);
  });
});

describe('Zeitrechnung', () => {
  it('der Lerntag wechselt um 4 Uhr morgens', () => {
    const late = new Date(2026, 11, 6, 23, 30).getTime();
    const night = new Date(2026, 11, 7, 3, 59).getTime();
    const morning = new Date(2026, 11, 7, 4, 1).getTime();
    expect(dayOf(night)).toBe(dayOf(late));
    expect(dayOf(morning)).toBe(dayOf(late) + 1);
  });

  it('Wochentage: 7.12.2026 ist ein Montag', () => {
    const monday = dayOf(new Date(2026, 11, 7, 12).getTime());
    expect(weekdayOf(monday)).toBe(0);
    expect(weekStartOf(monday + 3)).toBe(monday);
    expect(fsrsTime(monday).getUTCHours()).toBe(12);
  });
});
