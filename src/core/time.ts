/**
 * Zeitrechnung der App. Gerechnet wird in ganzen Tagen (Tagesnummern), ein Tag wechselt
 * um 4 Uhr morgens Ortszeit, damit eine späte Lerneinheit noch zum richtigen Tag zählt.
 */
export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const DAY_ROLLOVER_HOURS = 4;

/** Tagesnummer (Tage seit 1970) des Lerntags, zu dem der Zeitpunkt gehört. */
export function dayOf(ms: number): number {
  const d = new Date(ms - DAY_ROLLOVER_HOURS * HOUR_MS);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** Zeitpunkt, den FSRS für einen Lerntag bekommt: immer 12 Uhr UTC, damit Abstände ganze Tage sind. */
export function fsrsTime(day: number): Date {
  return new Date(day * DAY_MS + 12 * HOUR_MS);
}

/** Wochentag 0 = Montag … 6 = Sonntag. */
export function weekdayOf(day: number): number {
  return (new Date(day * DAY_MS).getUTCDay() + 6) % 7;
}

/** Tagesnummer des Montags der Woche. */
export function weekStartOf(day: number): number {
  return day - weekdayOf(day);
}

/** Kalenderdatum eines Lerntags (für Anzeigen). */
export function dateOfDay(day: number): Date {
  const u = new Date(day * DAY_MS);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12);
}

/** Uhr, die sich für Tests und das Entwickler-Menü verschieben lässt. */
export type Clock = { now(): number };

export function createClock(offsetMs: () => number = () => 0): Clock {
  return { now: () => Date.now() + offsetMs() };
}

let counter = 0;
/** Kurze, sortierbare ID. Für zwei Nutzer reicht Zeit + Zähler + Zufall. */
export function newId(prefix = ''): string {
  counter = (counter + 1) % 1296;
  const rand = Math.floor(Math.random() * 1_679_616)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}${Date.now().toString(36)}${counter.toString(36).padStart(2, '0')}${rand}`;
}
