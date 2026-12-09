/**
 * Datenmodell nach dem Konzept: Nutzer, Wort, Karte, Wiederholung, Grammatikthema, Übung,
 * Ergebnis, Text/Dialog, Gespräch. Inhalte (Wort, Übung, Text) kommen aus dem Inhaltspaket,
 * alles andere ist Lernstand und liegt im lokalen Speicher.
 */
import type { Level, Theme } from '../content/schema';
import type { Piece } from '../content/types';

/** Bewertung wie bei Anki: 1 Nochmal, 2 Schwer, 3 Gut, 4 Einfach. */
export type Rating = 1 | 2 | 3 | 4;
export const RATING = { again: 1, hard: 2, good: 3, easy: 4 } as const;
export const RATING_LABEL: Record<Rating, string> = { 1: 'Nochmal', 2: 'Schwer', 3: 'Gut', 4: 'Einfach' };

/** Abfragerichtung einer Karte. */
export type Direction = 'fr-de' | 'de-fr';

/**
 * Stufe einer Karte. Jedes Wort hat zwei Karten, die getrennt geplant werden: die Karteikarte
 * (fr-de: umdrehen, selbst bewerten) und die Eintipp-Karte (de-fr).
 *   2 Lernschritte in der Sitzung, gezählt in Karten
 *   3 erstes Eintippen am Folgetag (nur Eintipp- und Satzkarten)
 *   4 Langzeitphase mit FSRS
 */
export type Stage = 2 | 3 | 4;

/** Wort aus dem Inhaltspaket (Grundform mit allem, was die Karte braucht). */
export type Word = {
  id: string;
  lemma: string;
  pos: string;
  /** Anzeige und erwartete Antwort, Nomen mit Artikel */
  fr: string;
  g?: 'm' | 'f' | 'mf';
  fem?: string;
  alt?: string[];
  de: string[];
  note?: string;
  /** Nomen, das ohne Artikel gelernt wird (bonjour, lundi) */
  bare?: true;
  /**
   * Beispielsatz. `tok`: antippbare Stücke wie `PackedLine.tok` (für `TokenText`), `at`: Stellen des
   * Kartenworts in `tok`, `form`: Erklärung, wenn die Form im Satz abweicht („ai · ich-Form von avoir“).
   */
  ex: { fr: string; de: string; tok?: Piece[]; at?: number[]; form?: string };
  theme: Theme;
  level: Level;
  /** Platz in der Lernreihenfolge (0 = häufigstes Wort) */
  rank: number;
  ipa?: string;
  /** Anteil an Lehrbuch-Texten der Niveaus A1 bis B2, in Millionsteln (für „Du verstehst … %“) */
  cov?: [number, number, number, number];
  /** vom Nutzer oder aus einem Gespräch hinzugefügt */
  custom?: boolean;
};

/** FSRS-Zustand einer Karte. Gerechnet wird in ganzen Lerntagen. */
export type FsrsState = {
  /** Stabilität in Tagen: nach so vielen Tagen liegt die Abrufwahrscheinlichkeit bei 90 % */
  stability: number;
  /** Schwierigkeit 1 bis 10 */
  difficulty: number;
  reps: number;
  lapses: number;
  /** Zustand in der Zählung von ts-fsrs (2 = Review) */
  state: number;
  /** Lerntag der letzten Bewertung */
  lastDay: number;
  /** geplanter Abstand in Tagen */
  scheduledDays: number;
};

export type Card = {
  /** `${itemId}|${direction}` */
  id: string;
  /** Wort-ID oder ID einer Satzkarte */
  itemId: string;
  kind: 'word' | 'sentence';
  direction: Direction;
  stage: Stage;
  /**
   * Stufe 2: Lernschritt in der Sitzung.
   * Karteikarte: 1 = Französisch → Deutsch, 2 = Deutsch → Französisch im Kopf, 3 = noch einmal
   * Französisch → Deutsch. Eintipp-Karte: 0 = wartet, bis die Karteikarte gelernt ist,
   * 1 und 2 = noch einmal tippen.
   */
  step: 0 | 1 | 2 | 3;
  /** Die Lernschritte sind geschafft (Stufe 3 oder 4) */
  learned: boolean;
  /** Tag, an dem die Karte fällig ist */
  dueDay: number;
  fsrs: FsrsState | null;
  /** Wie oft die Karte vergessen wurde (Nochmal beim Eintippen oder in der Langzeitphase) */
  fails: number;
  /** Geschwisterregel: bis zu diesem Tag zurückgestellt */
  buriedUntil?: number;
  /** Tag, an dem das Wort in die Lernphase kam (zählt gegen „neue Wörter pro Tag“) */
  introDay?: number;
  lastRating?: Rating;
  lastDay?: number;
  createdAt: number;
  updatedAt: number;
};

/** Eine Abfrage. Grundlage für Statistik und die spätere FSRS-Anpassung. */
export type Review = {
  id: string;
  cardId: string;
  itemId: string;
  at: number;
  day: number;
  rating: Rating;
  /** Antwortzeit in Millisekunden */
  ms: number;
  /** Eingabe beim Eintippen */
  input?: string;
  stage: Stage;
  /** learn = Lernschritt, test = erstes Eintippen, review = Langzeit, known = „Kenn ich schon“, cram = Extra-Üben ohne Einfluss auf den Zeitplan */
  mode: 'learn' | 'test' | 'review' | 'known' | 'cram';
  /** Bewertung, die an dieser Stelle in den FSRS-Stand der Karte eingegangen ist (fehlt bei reinen Lernschritten) */
  fsrs?: Rating;
};

/** Satzkarte, die aus einem Fehler entsteht (Bilanz-Test, Schreiben, Gespräch). */
export type SentenceCard = {
  id: string;
  fr: string;
  de: string;
  /** Teil des Satzes, der einzutippen ist. Fehlt er, wird der Satz als Karteikarte selbst bewertet. */
  cloze?: string;
  /** Erklärung des Fehlers */
  note?: string;
  source: 'bilanz' | 'exercise' | 'writing' | 'conversation';
  topicId?: string;
  createdAt: number;
};

/** Eigene Wortliste („Urlaub“). */
export type WordList = {
  id: string;
  name: string;
  wordIds: string[];
  createdAt: number;
  updatedAt: number;
};

/** Ergebnis einer Grammatik-Übung. Daraus entsteht die Fehlerquote pro Thema. */
export type ExerciseResult = {
  id: string;
  exerciseId: string;
  unitId: string;
  topicId: string;
  at: number;
  day: number;
  correct: boolean;
  /** z. B. typo, accent, wrong, order */
  errorKind?: string;
  given?: string;
  /** practice, bilanz oder mix (altes Thema eingemischt) */
  context: 'practice' | 'bilanz' | 'mix';
};

/** Fortschritt in einer Einheit: welche der sechs Schritte erledigt sind. */
export type UnitProgress = {
  id: string;
  unitId: string;
  dialogDay?: number;
  discoverDay?: number;
  ruleDay?: number;
  /** Zahl abgeschlossener Übungsrunden und beste Quote */
  practiceRounds: number;
  practiceBest: number;
  applyDay?: number;
  bilanz?: { day: number; score: number; passed: boolean };
  /** über den Bilanz-Test übersprungen */
  skipped?: boolean;
  updatedAt: number;
};

/** Gehörter oder gelesener Text (für „wiederholtes Hören“ und den Tagesvorschlag). */
export type TextProgress = {
  id: string;
  textId: string;
  /** Tage, an denen der Text gehört oder gelesen wurde */
  days: number[];
  questionsCorrect?: number;
  questionsTotal?: number;
  updatedAt: number;
};

/** Gespräch mit der KI. */
export type Conversation = {
  id: string;
  scenarioId: string;
  kind: 'roleplay' | 'free' | 'debate' | 'minidialog' | 'monolog';
  startedAt: number;
  durationSec: number;
  transcript: { who: 'me' | 'ai'; fr: string; de?: string }[];
  errors: { quote: string; fix: string; why: string }[];
  newWords?: { fr: string; de: string }[];
};

/** Schreibaufgabe mit Korrektur. */
export type Writing = {
  id: string;
  taskId: string;
  at: number;
  text: string;
  corrected?: string;
  errors: { quote: string; fix: string; why: string }[];
  words: number;
};

/** Tagesprotokoll: aktive Minuten je Bereich und erledigte Dinge. Basis für Tagesziel, Serie, Wochenziel. */
export type DayLog = {
  id: string;
  day: number;
  /** aktive Sekunden je Bereich */
  seconds: { vocab: number; grammar: number; listen: number; speak: number; write: number };
  reviews: number;
  newWords: number;
  /** Zahl der Karten, die am Tagesanfang fällig waren */
  dueAtStart: number;
  dueDone: number;
  /** Tagesminimum erreicht (fällige Karten erledigt oder 5 Minuten aktiv) */
  goalMet: boolean;
  updatedAt: number;
};

export type Settings = {
  newPerDay: number;
  sounds: boolean;
  /** fehlender Akzent zählt als „Nochmal“ statt „Schwer“ */
  strictAccents: boolean;
  /** Erinnerung „HH:MM“ oder null */
  reminder: string | null;
  /** gemeinsames Wochenziel in Minuten (beide zusammen) */
  weeklyGoalMinutes: number;
  /** freiwillige Wochen-Challenge */
  challenge: boolean;
  /** Sprechtempo beim Abspielen */
  rate: 0.75 | 1;
  /** Platz im Stapel, bis zu dem der Schnelldurchlauf gekommen ist */
  quickIndex: number;
};

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 20,
  sounds: true,
  strictAccents: false,
  reminder: null,
  weeklyGoalMinutes: 600,
  challenge: false,
  rate: 1,
  quickIndex: 0,
};

/** Profil auf diesem Gerät. Die Einstellungen liegen im Lernstand des Profils und wandern beim Abgleich mit. */
export type Profile = {
  id: string;
  name: string;
  createdAt: number;
  /** Zugang zum Abgleich-Server, sobald verbunden */
  remote?: { url: string; token: string; user: string };
  updatedAt: number;
};

/** Was der Partner sehen darf: Serie und Fortschritt, keine Fehler. */
export type PartnerSummary = {
  userId: string;
  name: string;
  streak: number;
  knownWords: number;
  secureWords: number;
  topicsDone: number;
  level: string;
  coverage: { level: Level; percent: number }[];
  weekSeconds: number;
  weekSpeakSeconds: number;
  todayGoalMet: boolean;
  updatedAt: number;
};
