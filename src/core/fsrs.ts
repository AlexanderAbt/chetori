/**
 * FSRS-Hülle. Die App plant in ganzen Lerntagen: FSRS bekommt als Zeitpunkt immer 12 Uhr des
 * Lerntags, kurze Lernschritte laufen nicht über FSRS, sondern über die Sitzung (Stufe 2).
 *
 * Gewichte: die FSRS-5-Standardwerte, sie ergeben als erste Abstände 3 Tage (Gut) und
 * 16 Tage (Einfach), wie im Konzept beschrieben. Eigene Gewichte aus der Optimierung
 * lassen sich später einsetzen.
 */
import { createEmptyCard, fsrs, generatorParameters, type Card as LibCard, type Grade } from 'ts-fsrs';
import { DAY_MS, fsrsTime } from './time';
import type { FsrsState, Rating } from './types';

export const FSRS5_WEIGHTS = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898,
  0.51655, 0.6621,
];

export type SchedulerOptions = { weights?: number[]; retention?: number };

export type Scheduler = {
  /** Erste Bewertung einer Karte (Ende der Lernphase). */
  first(day: number, rating: Rating): FsrsState;
  /** Folgebewertung. */
  next(state: FsrsState, day: number, rating: Rating): FsrsState;
  /** Abstände in Tagen, die jede der vier Bewertungen ergäbe. */
  preview(state: FsrsState | null, day: number): Record<Rating, number>;
  /** Wahrscheinlichkeit, die Karte am angegebenen Tag noch zu wissen (0 bis 1). */
  retrievability(state: FsrsState, day: number): number;
};

const RATINGS: Rating[] = [1, 2, 3, 4];

export function createScheduler(options: SchedulerOptions = {}): Scheduler {
  const engine = fsrs(
    generatorParameters({
      w: options.weights ?? FSRS5_WEIGHTS,
      request_retention: options.retention ?? 0.9,
      enable_short_term: false,
      enable_fuzz: false,
      maximum_interval: 36500,
    }),
  );
  const decay = -(engine.parameters.w[20] ?? 0.5);
  const factor = Math.pow(0.9, 1 / decay) - 1;

  const toLib = (state: FsrsState): LibCard =>
    ({
      due: fsrsTime(state.lastDay + state.scheduledDays),
      stability: state.stability,
      difficulty: state.difficulty,
      elapsed_days: 0,
      scheduled_days: state.scheduledDays,
      reps: state.reps,
      lapses: state.lapses,
      learning_steps: 0,
      state: state.state,
      last_review: fsrsTime(state.lastDay),
    }) as LibCard;

  const fromLib = (card: LibCard, day: number): FsrsState => ({
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastDay: day,
    // ohne Kurzzeit-Schritte plant FSRS immer mindestens einen Tag
    scheduledDays: Math.max(1, Math.round((card.due.getTime() - fsrsTime(day).getTime()) / DAY_MS)),
  });

  const step = (card: LibCard, day: number, rating: Rating): FsrsState => fromLib(engine.next(card, fsrsTime(day), rating as Grade).card, day);

  return {
    first: (day, rating) => step(createEmptyCard(fsrsTime(day)), day, rating),
    next: (state, day, rating) => step(toLib(state), day, rating),
    preview(state, day) {
      const card = state ? toLib(state) : createEmptyCard(fsrsTime(day));
      const out = {} as Record<Rating, number>;
      for (const r of RATINGS) out[r] = step(card, day, r).scheduledDays;
      return out;
    },
    retrievability(state, day) {
      const elapsed = Math.max(0, day - state.lastDay);
      return Math.pow(1 + (factor * elapsed) / state.stability, decay);
    },
  };
}
