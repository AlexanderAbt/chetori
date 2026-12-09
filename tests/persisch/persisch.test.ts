import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
  Platform: { OS: 'web' },
}));

import { LESSONS, UNITS } from '@/src/persisch/course';
import { blank, dueCards, merge, type Progress } from '@/src/persisch/progress';
import { grade, newCard } from '@/src/persisch/srs';
import { audioItems, buildSteps, cardIndex, lessonItems } from '@/src/persisch/steps';
import { b64decode, b64encode } from '@/src/persisch/sync';
import { dayKey } from '@/src/persisch/util';

const ROOT = join(__dirname, '..', '..');

describe('Persisch: Kurs', () => {
  it('hat 100 Lektionen in Einheiten mit eindeutigen Schlüsseln', () => {
    expect(LESSONS).toHaveLength(100);
    const unitIds = new Set(UNITS.map((u) => u.id));
    for (const l of LESSONS) expect(unitIds.has(l.unit)).toBe(true);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    // jede Karte ist über ihren Schlüssel auffindbar
    const cards = cardIndex(LESSONS);
    for (const l of LESSONS) {
      const { words, sentences } = lessonItems(l);
      for (const it of [...words, ...sentences]) expect(cards.get(it.key)?.lessonId).toBe(it.lessonId);
    }
  });
});

describe('Persisch: Schritte einer Lektion', () => {
  it('beginnt mit der Einführung, endet mit Dialog und Abschluss', () => {
    for (const l of LESSONS.slice(0, 12)) {
      const steps = buildSteps(l, LESSONS, () => true);
      expect(steps[0].type).toBe('intro');
      expect(steps.at(-1)!.type).toBe('summary');
      const types = steps.map((s) => s.type);
      expect(types).toContain('dialog-listen');
      expect(types).toContain('dialog-role');
      expect(types.indexOf('dialog-listen')).toBeLessThan(types.indexOf('dialog-role'));
      // jedes neue Wort wird vorgestellt
      const shown = new Set(steps.flatMap((s) => (s.type === 'present' ? [s.item.key] : [])));
      for (const w of lessonItems(l).words) expect(shown.has(w.key)).toBe(true);
    }
  });

  it('Hörübungen nur mit Aufnahme', () => {
    const steps = buildSteps(LESSONS[0], LESSONS, () => false);
    expect(steps.some((s) => s.type === 'quiz-listen')).toBe(false);
  });

  it('Lückentext: die Lücke steht unter den Antworten', () => {
    for (const l of LESSONS.slice(0, 30)) {
      for (const s of buildSteps(l, LESSONS, () => true)) {
        if (s.type !== 'cloze') continue;
        expect(s.options.map((o) => o.toLowerCase())).toContain(s.toks[s.gapIndex].toLowerCase());
      }
    }
  });
});

describe('Persisch: Wiederholung', () => {
  it('„Gut“ verlängert den Abstand, „Nochmal“ macht die Karte sofort fällig', () => {
    const now = Date.UTC(2026, 0, 1);
    const c = newCard(now);
    const good = grade(c, 3, now);
    expect(good.due).toBeGreaterThan(now);
    const again = grade(good, 1, now + 1000);
    expect(again.due).toBeLessThanOrEqual(now + 1000 + 15 * 60_000);
    expect(again.lapses).toBe(good.lapses + 1);
  });

  it('fällige Karten nach Fälligkeit sortiert', () => {
    const p = blank();
    p.cards.b = { ...newCard(0), due: 20 };
    p.cards.a = { ...newCard(0), due: 10 };
    p.cards.c = { ...newCard(0), due: 99 };
    expect(dueCards(p, 50).map(([k]) => k)).toEqual(['a', 'b']);
  });
});

describe('Persisch: Abgleich (wie Chetori)', () => {
  const lesson = (u: number) => ({ done: true, at: u, u, best: 90, runs: 1 });

  it('je Eintrag gewinnt der neuere, Lernminuten = Maximum', () => {
    const x: Partial<Progress> = { lessons: { a: lesson(1), b: lesson(5) }, days: { '2026-01-01': 4 }, u: 5 };
    const y: Partial<Progress> = { lessons: { a: { ...lesson(3), best: 70 }, c: lesson(2) }, days: { '2026-01-01': 9, '2026-01-02': 2 }, u: 3 };
    const m = merge(x, y);
    expect(m.lessons.a.best).toBe(70);
    expect(Object.keys(m.lessons).sort()).toEqual(['a', 'b', 'c']);
    expect(m.days).toEqual({ '2026-01-01': 9, '2026-01-02': 2 });
    expect(m.u).toBe(5);
    // gleiche Eingaben in anderer Reihenfolge, gleiches Ergebnis
    expect(merge(y, x)).toEqual(m);
  });

  it('Zurücksetzen verwirft ältere Einträge auf allen Geräten', () => {
    const resetAt = Date.UTC(2026, 5, 1, 12);
    const old: Partial<Progress> = { lessons: { a: lesson(resetAt - 1) }, days: { '2026-05-30': 10 } };
    const fresh: Partial<Progress> = { resetAt, lessons: { b: lesson(resetAt + 1) }, days: { [dayKey(new Date(resetAt))]: 3 } };
    const m = merge(old, fresh);
    expect(Object.keys(m.lessons)).toEqual(['b']);
    expect(m.days['2026-05-30']).toBeUndefined();
    expect(m.resetAt).toBe(resetAt);
  });

  it('Base64 mit persischer Schrift und Umlauten hin und zurück', () => {
    const s = JSON.stringify({ t: 'salâm', fa: 'سلام، خوبی؟', de: 'Grüße – „hallo“', e: '😀' });
    expect(b64decode(b64encode(s))).toBe(s);
    expect(b64encode(s)).toBe(Buffer.from(s, 'utf8').toString('base64'));
    // wie GitHub es liefert: mit Zeilenumbrüchen
    const wrapped = Buffer.from(s, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n');
    expect(b64decode(wrapped)).toBe(s);
  });
});

describe('Persisch: Aufnahmen', () => {
  const index = JSON.parse(readFileSync(join(ROOT, 'audio/index.json'), 'utf8')) as { items: Record<string, string> };
  const map = readFileSync(join(ROOT, 'src/persisch/audioFiles.ts'), 'utf8');

  it('jede Aufnahme liegt in audio/ und ist in die App gebündelt', () => {
    const files = new Set(Object.values(index.items));
    expect(files.size).toBeGreaterThan(1000);
    for (const f of files) {
      expect(existsSync(join(ROOT, 'audio', f)), f).toBe(true);
      expect(map.includes(`'${f}': require('../../audio/${f}')`), f).toBe(true);
    }
  });

  it('die bisherigen Lektionen sind vollständig vertont', () => {
    const missing = audioItems(LESSONS.slice(0, 56)).filter((a) => !index.items[`${a.voice}|${a.fa}`]);
    expect(missing.map((a) => `${a.lessonId} ${a.t}`)).toEqual([]);
  });
});
