/**
 * Formen des Inhaltspakets, wie es tools/build-content.ts schreibt (Quelle plus Ausgerechnetes).
 */
import type { Exercise, TextItem, Unit } from './schema';

/**
 * Stück einer Zeile zum Antippen: reiner Text, [Wort, Wort-ID] für Wörter des Stapels oder
 * [Wort, '', Bedeutung] für Strukturwörter und Wörter außerhalb des Stapels.
 */
export type Piece = string | [string, string] | [string, string, string];

/** Übung mit den Wörtern des Stapels, die man dafür kennen muss. */
export type PackedExercise = Exercise & { req: string[] };

export type PackedLine = { who?: string; fr: string; de: string; tok: Piece[] };

export type PackedUnit = Omit<Unit, 'exercises' | 'bilanz' | 'dialog'> & {
  dialog: { title: string; scene: string; lines: PackedLine[] };
  exercises: PackedExercise[];
  bilanz: PackedExercise[];
  /** alle Wörter des Stapels, die die Einheit braucht */
  req: string[];
};

export type PackedText = Omit<TextItem, 'lines' | 'gloss'> & {
  lines: PackedLine[];
  /** Wort-ID → wie oft das Wort im Text vorkommt */
  need: Record<string, number>;
  /** Zahl aller Wörter */
  total: number;
  /** Wörter außerhalb des Stapels */
  outside: number;
};
