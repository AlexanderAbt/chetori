/**
 * Typen des Persisch-Kurses. Die Inhalte selbst stehen als JavaScript in `course.js` und
 * `lessons/uXX.js`, damit die Werkzeuge in `tools/persisch/` sie ohne Übersetzung lesen können.
 * Format und Regeln: `README-inhalte.md`.
 */

/** Stimme einer Aufnahme: f = weiblich, m = männlich */
export type Voice = 'f' | 'm';

export type CourseWord = {
  /** Umschrift (das, was angezeigt wird) */
  t: string;
  /** persische Schrift in Umgangssprache, nur für die Sprachausgabe */
  fa: string;
  de: string;
  note?: string;
  /** förmliche oder geschriebene Variante, nur zum Wiedererkennen */
  formal?: string;
  fnote?: string;
  v?: Voice;
};

export type CourseSentence = CourseWord & {
  /** genau ein Wort aus `t`, das im Lückentext abgefragt wird */
  gap?: string;
};

export type DialogLine = { s: string; t: string; fa: string; de: string; note?: string };

export type Dialog = {
  title: string;
  voices: Record<string, Voice>;
  names: Record<string, string>;
  /** Rolle der Lernenden */
  learner: string;
  lines: DialogLine[];
};

export type Tip = { after: 'words' | number; title: string; text: string };

export type Lesson = {
  id: string;
  unit: string;
  title: string;
  subtitle: string;
  intro: string;
  words: CourseWord[];
  sentences: CourseSentence[];
  tips?: Tip[];
  dialog: Dialog;
};

export type Unit = { id: string; level: 'A1' | 'A2'; title: string };

export type Sound = { sym: string; de: string; ex: string[] };

export declare const units: Unit[];
export declare const lessons: Lesson[];
export declare const sounds: Sound[];
