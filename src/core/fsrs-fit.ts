/**
 * Anpassung von FSRS an die eigenen Daten: Aus dem Verlauf der Langzeit-Abfragen wird geschätzt,
 * wie schnell diese Person wirklich vergisst, und die Parameter werden so verschoben, dass die
 * Vorhersage „weiß es noch“ besser zum Erlebten passt.
 *
 * Verfahren: Fehlermaß ist der Log-Verlust der Vorhersage über alle Langzeit-Abfragen. Angepasst
 * werden die Parameter mit dem größten Einfluss (Start-Stabilität je Bewertung, Start-Schwierigkeit,
 * Wachstum nach „gewusst“, Rückfall nach „Nochmal“, Abzug für „Schwer“, Bonus für „Einfach“),
 * einer nach dem anderen per Intervallsuche. Eine schwache Bindung an die Standardwerte hält
 * Parameter fest, zu denen es kaum Daten gibt.
 */
import { CLAMP_PARAMETERS, fsrs, generatorParameters } from 'ts-fsrs';
import { FSRS5_WEIGHTS } from './fsrs';
import type { Rating, Review } from './types';

/** So viele Langzeit-Abfragen braucht es, bevor eine Anpassung sinnvoll ist. */
export const FIT_MIN_REVIEWS = 400;

/** Bewertungen einer Karte ab dem Eintritt in die Langzeitphase; gaps[i] = Tage seit der vorigen. */
export type History = { ratings: Rating[]; gaps: number[] };

type Memory = { stability: number; difficulty: number };
type Model = { next_state(state: Memory | null, days: number, rating: number): Memory; forgetting_curve(days: number, stability: number): number };

function modelOf(weights: readonly number[]): Model {
  const engine = fsrs(generatorParameters({ w: [...weights], request_retention: 0.9, enable_short_term: false, enable_fuzz: false }));
  const model = (engine as unknown as { model?: { algorithm?: Model } }).model?.algorithm;
  if (!model || typeof model.next_state !== 'function') throw new Error('ts-fsrs: Rechenmodell nicht erreichbar');
  return model;
}

const siblingId = (cardId: string): string | null => (cardId.endsWith('|fr-de') ? `${cardId.slice(0, -6)}|de-fr` : cardId.endsWith('|de-fr') ? `${cardId.slice(0, -6)}|fr-de` : null);

/**
 * Baut aus dem Verlauf die Bewertungsfolgen nach, so wie sie in den FSRS-Stand der Karten
 * eingegangen sind. Jede Karte hat ihre eigene Folge. Einträge mit `fsrs` sagen selbst, welche
 * Bewertung gezählt hat (gelernte Karteikarte, Eintippen, Langzeitphase). „Kenn ich schon“
 * startet beide Karten mit „Einfach“. Reine Lernschritte und Extra-Üben zählen nicht.
 *
 * Verläufe aus der ersten Fassung haben kein `fsrs`: Dort startete der bestandene Test am
 * Folgetag beide Richtungen gemeinsam.
 */
export function historiesOf(reviews: readonly Review[]): History[] {
  type Entry = { history: History; lastDay: number; own: number };
  const entries = new Map<string, Entry>();
  const start = (cardId: string, rating: Rating, day: number, own: number) => entries.set(cardId, { history: { ratings: [rating], gaps: [0] }, lastDay: day, own });
  const push = (entry: Entry, rating: Rating, day: number) => {
    entry.history.ratings.push(rating);
    entry.history.gaps.push(Math.max(0, day - entry.lastDay));
    entry.lastDay = day;
    entry.own++;
  };
  const sorted = [...reviews].filter((r) => r.mode !== 'cram').sort((a, b) => a.at - b.at);
  for (const r of sorted) {
    const sibling = siblingId(r.cardId);
    if (r.mode === 'known') {
      start(r.cardId, 4, r.day, 1);
      if (sibling) start(sibling, 4, r.day, 0);
      continue;
    }
    const entry = entries.get(r.cardId);
    if (r.fsrs !== undefined) {
      if (entry) push(entry, r.fsrs, r.day);
      else start(r.cardId, r.fsrs, r.day, 1);
      continue;
    }
    if (r.mode === 'learn') continue;
    if (r.mode === 'test' && r.rating === 1 && (!entry || entry.own === 0)) {
      // erstes Eintippen falsch: Die Karte hat (noch) keinen eigenen FSRS-Stand
      if (entry) entries.delete(r.cardId);
      continue;
    }
    // ab hier: Einträge der ersten Fassung
    if (!entry || (r.mode === 'test' && entry.own === 0)) {
      start(r.cardId, r.rating, r.day, 1);
      if (r.mode === 'test' && sibling && !entries.has(sibling)) start(sibling, r.rating, r.day, 0);
      continue;
    }
    push(entry, r.rating, r.day);
  }
  return [...entries.values()].map((e) => e.history).filter((h) => h.ratings.length > 1);
}

export type Evaluation = {
  /** mittlerer Log-Verlust je Abfrage (kleiner ist besser) */
  loss: number;
  /** gewertete Abfragen (mindestens ein Tag Abstand) */
  count: number;
  /** vorhergesagter und tatsächlicher Anteil „gewusst“ */
  predicted: number;
  actual: number;
};

/** Wie gut sagen diese Parameter den Verlauf vorher? */
export function evaluate(weights: readonly number[], histories: readonly History[]): Evaluation {
  const model = modelOf(weights);
  let loss = 0;
  let count = 0;
  let predicted = 0;
  let actual = 0;
  for (const h of histories) {
    let state = model.next_state(null, 0, h.ratings[0]);
    for (let i = 1; i < h.ratings.length; i++) {
      const gap = h.gaps[i];
      if (gap >= 1) {
        const r = Math.min(0.9999, Math.max(0.0001, model.forgetting_curve(gap, state.stability)));
        const knew = h.ratings[i] > 1;
        loss -= Math.log(knew ? r : 1 - r);
        predicted += r;
        if (knew) actual++;
        count++;
      }
      state = model.next_state(state, gap, h.ratings[i]);
    }
  }
  return count === 0 ? { loss: 0, count: 0, predicted: 0, actual: 0 } : { loss: loss / count, count, predicted: predicted / count, actual: actual / count };
}

/** Parameter, die angepasst werden (Index in den FSRS-Gewichten). */
const FITTED = [1, 2, 3, 4, 5, 8, 9, 10, 11, 15, 16];
/** Bindung an die Standardwerte: entspricht einer Vorannahme „Faktor e^0,5 daneben ist normal“. */
const PRIOR = 2;
const GOLDEN = (Math.sqrt(5) - 1) / 2;

export type FitResult = {
  weights: number[];
  before: Evaluation;
  after: Evaluation;
  /** true, wenn die neuen Parameter den Verlauf spürbar besser vorhersagen */
  better: boolean;
};

export type FitOptions = {
  start?: readonly number[];
  rounds?: number;
  /** nach jedem Parameter gerufen (0 bis 1); darf warten, damit die Oberfläche flüssig bleibt */
  tick?: (progress: number) => void | Promise<void>;
};

/**
 * Sucht Parameter, die den eigenen Verlauf besser vorhersagen. Ausgangspunkt und Anker sind die
 * Standardwerte. Liefert auch dann ein Ergebnis, wenn sich nichts verbessern ließ (`better: false`).
 */
export async function fitWeights(histories: readonly History[], options: FitOptions = {}): Promise<FitResult> {
  const base = FSRS5_WEIGHTS;
  const weights = [...(options.start ?? base)];
  const rounds = options.rounds ?? 3;
  const before = evaluate(weights, histories);
  if (before.count === 0) return { weights, before, after: before, better: false };
  const bounds = CLAMP_PARAMETERS(2, false);
  const objective = (w: number[]) => {
    let penalty = 0;
    for (const i of FITTED) penalty += Math.log(w[i] / base[i]) ** 2;
    return evaluate(w, histories).loss + (PRIOR * penalty) / before.count;
  };
  const steps = rounds * FITTED.length;
  let done = 0;
  for (let round = 0; round < rounds; round++) {
    for (const i of FITTED) {
      // Grenzen: die der Bibliothek, höchstens Faktor 10 vom Standard, Start-Stabilitäten bleiben geordnet
      let lo = Math.max(bounds[i][0], base[i] / 10, 0.001);
      let hi = Math.min(bounds[i][1], base[i] * 10);
      if (i >= 1 && i <= 3) {
        lo = Math.max(lo, weights[i - 1]);
        if (i < 3) hi = Math.min(hi, weights[i + 1]);
      }
      const at = (z: number) => {
        const w = [...weights];
        w[i] = Math.exp(z);
        return objective(w);
      };
      let a = Math.log(lo);
      let b = Math.log(hi);
      let c = b - GOLDEN * (b - a);
      let d = a + GOLDEN * (b - a);
      let fc = at(c);
      let fd = at(d);
      while (b - a > 0.02) {
        if (fc < fd) {
          b = d;
          d = c;
          fd = fc;
          c = b - GOLDEN * (b - a);
          fc = at(c);
        } else {
          a = c;
          c = d;
          fc = fd;
          d = a + GOLDEN * (b - a);
          fd = at(d);
        }
      }
      const best = Math.exp((a + b) / 2);
      // nur übernehmen, wenn es wirklich besser ist (die Suche setzt ein einziges Tal voraus)
      const candidate = [...weights];
      candidate[i] = Number(best.toFixed(5));
      if (objective(candidate) < objective(weights)) weights[i] = candidate[i];
      done++;
      await options.tick?.(done / steps);
    }
  }
  const after = evaluate(weights, histories);
  return { weights, before, after, better: after.loss < before.loss * 0.995 };
}
