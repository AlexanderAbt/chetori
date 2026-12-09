/**
 * Das gebündelte Inhaltspaket (content/pack/*.json, gebaut von tools/build-content.ts).
 */
import conjJson from '../../content/pack/conj.json';
import examsJson from '../../content/pack/exams.json';
import rulesJson from '../../content/pack/rules.json';
import soundsJson from '../../content/pack/sounds.json';
import speakwriteJson from '../../content/pack/speakwrite.json';
import textsJson from '../../content/pack/texts.json';
import unitsJson from '../../content/pack/units.json';
import wordsJson from '../../content/pack/words.json';
import type { ConjData } from '../core/grammar/conjugate';
import { createSynonymIndex } from '../core/vocab/grade';
import type { Word } from '../core/types';
import type { Exam, PhonieCard, RuleCard, SoundSession, SpeakWrite } from './schema';
import type { PackedText, PackedUnit } from './types';

export const WORDS = (wordsJson as unknown as { words: Word[] }).words;
/** Anteil der Strukturwörter an Lehrbuch-Texten je Niveau, in Millionsteln */
export const COVERAGE_BASE = (wordsJson as unknown as { coverageBase: number[] }).coverageBase;
export const WORD_BY_ID = new Map(WORDS.map((w) => [w.id, w]));

export const UNITS = [...(unitsJson as unknown as PackedUnit[])].sort((a, b) => a.level.localeCompare(b.level) || a.order - b.order);
export const UNIT_BY_ID = new Map(UNITS.map((u) => [u.id, u]));

export type PackedRule = RuleCard & { unitId?: string };
export const RULES = rulesJson as unknown as PackedRule[];
export const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));

export const TEXTS = [...(textsJson as unknown as PackedText[])].sort((a, b) => a.rankLimit - b.rankLimit || a.id.localeCompare(b.id));
export const TEXT_BY_ID = new Map(TEXTS.map((t) => [t.id, t]));

export const SOUNDS = soundsJson as unknown as { sessions: SoundSession[]; cards: PhonieCard[] };
export const SPEAKWRITE = speakwriteJson as unknown as SpeakWrite;
export const EXAMS = examsJson as unknown as Exam[];
export const CONJ = conjJson as unknown as ConjData;

let synonyms: ReturnType<typeof createSynonymIndex> | undefined;
/** Index für „Auch richtig, gesucht war …“ (wird beim ersten Gebrauch gebaut). */
export function synonymIndex() {
  return (synonyms ??= createSynonymIndex(WORDS));
}
