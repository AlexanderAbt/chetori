/**
 * Abgeleitete Größen des Lernstands für die Oberfläche.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { COVERAGE_BASE, SPEAKWRITE, TEXTS, UNITS, WORDS } from '../content/pack';
import { isUnitDone } from '../core/grammar/unlock';
import { streak, type Area } from '../core/motivation/goal';
import { todayPlan, type SpeakTask, type Suggestion } from '../core/motivation/plan';
import { levelCoverage, unlockedLevels, type LevelInput } from '../core/motivation/progress';
import { dayOf } from '../core/time';
import { dueCount, dueToday, flashCount, newWordsOn, typeCount } from '../core/vocab/queue';
import { countWords, knownWordIds } from '../core/vocab/stats';
import { addTime, useApp } from './store';

/** Heutiger Lerntag. Rechnet nach, wenn die App wieder nach vorn kommt und einmal pro Minute. */
export function useToday(): number {
  const offset = useApp((s) => s.clockOffset);
  const [day, setDay] = useState(() => dayOf(Date.now() + offset));
  useEffect(() => {
    const update = () => setDay(dayOf(Date.now() + offset));
    update();
    const timer = setInterval(update, 60_000);
    const sub = AppState.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [offset]);
  return day;
}

/** Bekannte Wörter (Grundlage für Freischaltung und Abdeckung). */
export function useKnown(): Set<string> {
  const cards = useApp((s) => s.cards);
  return useMemo(() => knownWordIds(cards), [cards]);
}

/**
 * Was heute im Vokabeltrainer ansteht, je Stapel. Die einzige Quelle für „fällig“ in der
 * Oberfläche: `flash` = Karteikarten, `typed` = Eintippen, `count` = beide zusammen.
 */
export function useDue() {
  const cards = useApp((s) => s.cards);
  const newPerDay = useApp((s) => s.settings.newPerDay);
  const day = useToday();
  return useMemo(() => {
    const due = dueToday(cards, day);
    const introduced = newWordsOn(cards, day);
    const open = WORDS.length - new Set([...cards.values()].filter((c) => c.kind === 'word').map((c) => c.itemId)).size;
    return { ...due, flash: flashCount(due), typed: typeCount(due), count: dueCount(due), newLeft: Math.max(0, Math.min(newPerDay - introduced, open)), introduced };
  }, [cards, day, newPerDay]);
}

const WORD_IDS = WORDS.map((w) => w.id);

/** Zählung des Stapels nach Status. */
export function useCounts() {
  const cards = useApp((s) => s.cards);
  return useMemo(() => countWords(WORD_IDS, cards), [cards]);
}

export function useStreak() {
  const dayLogs = useApp((s) => s.days);
  const day = useToday();
  return useMemo(() => streak([...dayLogs.values()], day), [dayLogs, day]);
}

/** Erledigte Themen, Wortschatz und Prüfungen: Grundlage für Niveaus und Freischaltungen. */
export function useLevelInput(): LevelInput {
  const units = useApp((s) => s.units);
  const exams = useApp((s) => s.exams);
  const known = useKnown();
  return useMemo(() => {
    const count = (level: 'A1' | 'A2') => {
      const all = UNITS.filter((u) => u.level === level);
      return { done: all.filter((u) => isUnitDone(units.get(u.id))).length, total: all.length };
    };
    return { known: known.size, units: { A1: count('A1'), A2: count('A2') }, exams: exams.filter((e) => e.passed).map((e) => e.level) };
  }, [units, exams, known]);
}

/** „Du verstehst … % eines typischen Textes“ je Niveau. */
export function useCoverage() {
  const known = useKnown();
  return useMemo(() => levelCoverage(WORDS, known, COVERAGE_BASE), [known]);
}

const SPEAK_TASKS: SpeakTask[] = [
  ...SPEAKWRITE.miniDialogs.map((t) => ({ kind: 'minidialog' as const, id: t.id, level: t.level })),
  ...SPEAKWRITE.roleplays.map((t) => ({ kind: 'roleplay' as const, id: t.id, level: t.level })),
  ...SPEAKWRITE.monologs.map((t) => ({ kind: 'monolog' as const, id: t.id, level: t.level })),
  ...SPEAKWRITE.writing.map((t) => ({ kind: 'writing' as const, id: t.id, level: t.level })),
].sort((a, b) => a.level.localeCompare(b.level));

const SPEAK_ACTIVITIES = new Set(['pronounce', 'minidialog', 'monolog', 'mediation']);

/** Der Tagesvorschlag für „Heute“. */
export function useTodayPlan(): Suggestion[] {
  const day = useToday();
  const due = useDue();
  const known = useKnown();
  const levelInput = useLevelInput();
  const cards = useApp((s) => s.cards);
  const units = useApp((s) => s.units);
  const results = useApp((s) => s.results);
  const texts = useApp((s) => s.texts);
  const conversations = useApp((s) => s.conversations);
  const writings = useApp((s) => s.writings);
  const activities = useApp((s) => s.activities);
  const log = useApp((s) => s.days.get(day));
  const offset = useApp((s) => s.clockOffset);
  return useMemo(() => {
    const stepToday = [...units.values()].some((u) => [u.dialogDay, u.discoverDay, u.ruleDay, u.applyDay, u.bilanz?.day].includes(day));
    const spoke = [...conversations.map((c) => c.startedAt), ...writings.map((w) => w.at)].some((at) => dayOf(at) === day);
    const speakDone = new Set([...conversations.map((c) => c.scenarioId), ...writings.map((w) => w.taskId), ...activities.filter((a) => SPEAK_ACTIVITIES.has(a.kind)).map((a) => a.refId)]);
    return todayPlan({
      day,
      due: due.count,
      reviewsToday: log?.reviews ?? 0,
      newLeft: due.newLeft,
      newToday: due.introduced,
      known,
      units: UNITS,
      unitProgress: units,
      grammarToday: stepToday || results.some((r) => r.day === day),
      texts: TEXTS,
      textProgress: texts,
      speakTasks: SPEAK_TASKS,
      speakDone,
      unlocked: unlockedLevels(levelInput),
      speakToday: spoke || activities.some((a) => a.day === day && SPEAK_ACTIVITIES.has(a.kind)),
    });
    // offset: Zeitstempel von Gesprächen hängen an der verstellbaren Uhr
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, due, known, levelInput, cards, units, results, texts, conversations, writings, activities, log, offset]);
}

let lastTouch = Date.now();
/** Bei jeder Berührung oder Taste rufen: Nur Zeit mit Aktivität zählt als Lernzeit. */
export const noteActivity = () => {
  lastTouch = Date.now();
};

/**
 * Zählt aktive Lernzeit für einen Bereich, solange die Seite offen ist. Pausen von mehr als
 * einer Minute ohne Eingabe zählen nicht mit.
 */
export function useStudyTimer(area: Area, active = true): void {
  const pending = useRef(0);
  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      noteActivity();
      let last = Date.now();
      const tick = () => {
        const t = Date.now();
        const idle = t - lastTouch > 60_000;
        if (!idle && AppState.currentState === 'active') pending.current += Math.min(t - last, 10_000);
        last = t;
        if (pending.current >= 5000) {
          const seconds = Math.floor(pending.current / 1000);
          pending.current -= seconds * 1000;
          addTime(area, seconds);
        }
      };
      const timer = setInterval(tick, 2500);
      return () => {
        clearInterval(timer);
        tick();
        const seconds = Math.round(pending.current / 1000);
        pending.current = 0;
        if (seconds > 0) addTime(area, seconds);
      };
    }, [area, active]),
  );
}
