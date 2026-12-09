/**
 * Punkte für die Liga. Es gibt sie nur für Lernarbeit, die im Plan steht: fällige Karten, neue
 * Wörter, Schritte einer Lektion, Texte, Sprech- und Schreibaufgaben. Nichts fürs Öffnen der App
 * und nichts für freies Zusatz-Üben, damit sich Punkte nicht erschleichen lassen.
 */
export const POINTS = {
  /** fällige Karte (Karteikarte oder Eintippen) */
  card: 1,
  /** neues Wort gelernt oder als bekannt markiert */
  newWord: 3,
  /** Verbkarte */
  verb: 2,
  /** Schritt einer Lektion */
  lessonStep: 10,
  /** Text oder Dialog mit Fragen */
  text: 10,
  /** Sprech- oder Schreibaufgabe */
  task: 15,
  /** Tagesziel erreicht */
  goal: 10,
} as const;

export type DayActivity = { cards: number; newWords: number; verbs?: number; lessonSteps?: number; texts?: number; tasks?: number; goalMet?: boolean };

export function dayPoints(a: DayActivity): number {
  return (
    a.cards * POINTS.card +
    a.newWords * POINTS.newWord +
    (a.verbs ?? 0) * POINTS.verb +
    (a.lessonSteps ?? 0) * POINTS.lessonStep +
    (a.texts ?? 0) * POINTS.text +
    (a.tasks ?? 0) * POINTS.task +
    (a.goalMet ? POINTS.goal : 0)
  );
}
