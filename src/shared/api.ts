/**
 * Schnittstelle zwischen App und Server: was die KI liefern muss. Jede Antwort der KI wird gegen
 * diese Schemas geprüft; passt sie nicht, fordert der Server sie neu an.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1).max(max);

/** Ein Fehler: die Stelle im Original, die Verbesserung und eine kurze Erklärung auf Deutsch. */
export const ErrorItemSchema = z.object({ quote: text(300), fix: text(300), why: text(300) });
export type ErrorItem = z.infer<typeof ErrorItemSchema>;

const WordPairSchema = z.object({ fr: text(80), de: text(80) });

/** Korrektur eines geschriebenen Texts: die 3 bis 5 wichtigsten Fehler, nicht alle. */
export const CorrectionSchema = z.object({
  corrected: text(4000),
  errors: z.array(ErrorItemSchema).max(5),
  /** ein bis zwei Sätze auf Deutsch: was gut war, worauf achten */
  comment: text(500),
  newWords: z.array(WordPairSchema).max(6).default([]),
});
export type Correction = z.infer<typeof CorrectionSchema>;

/** Ein Zug der KI im Gespräch. */
export const ChatTurnSchema = z.object({
  fr: text(600),
  de: text(700),
  /** Nummern der Aufgaben (ab 0), die der Lernende bisher erledigt hat */
  tasksDone: z.array(z.number().int().min(0).max(9)).default([]),
  /** das Gespräch ist zu einem natürlichen Ende gekommen */
  end: z.boolean().default(false),
});
export type ChatTurn = z.infer<typeof ChatTurnSchema>;

/** Rückmeldung nach einem Gespräch: keine Unterbrechung währenddessen, danach die wichtigsten Fehler. */
export const FeedbackSchema = z.object({
  errors: z.array(ErrorItemSchema).max(5),
  newWords: z.array(WordPairSchema).max(6).default([]),
  comment: text(500),
});
export type Feedback = z.infer<typeof FeedbackSchema>;

/** Prüfung einer freien Übersetzung oder eines anderen passenden Worts. */
export const CheckSchema = z.object({ ok: z.boolean(), why: z.string().trim().max(300).default('') });
export type Check = z.infer<typeof CheckSchema>;

/** Zusammenfassung (Mediation): welche Kernaussagen getroffen wurden. */
export const MediationResultSchema = z.object({ covered: z.array(z.boolean()).max(6), comment: text(500), errors: z.array(ErrorItemSchema).max(5).default([]) });
export type MediationResult = z.infer<typeof MediationResultSchema>;

/** Bewertung eines Prüfungsteils (Schreiben oder Sprechen), 0 bis 25 Punkte. */
export const ExamGradeSchema = z.object({ points: z.number().min(0).max(25), comment: text(600), errors: z.array(ErrorItemSchema).max(5).default([]) });
export type ExamGrade = z.infer<typeof ExamGradeSchema>;

export type Turn = { who: 'me' | 'ai'; fr: string };

export type AiRequest =
  | { kind: 'correct'; level: string; task: string; text: string }
  | { kind: 'chat'; level: string; mode: 'roleplay' | 'free' | 'debate'; role: string; tasks: string[]; history: Turn[] }
  | { kind: 'feedback'; level: string; history: Turn[] }
  | { kind: 'translation'; de: string; solutions: string[]; given: string }
  | { kind: 'synonym'; de: string; expected: string; given: string }
  | { kind: 'mediation'; level: string; direction: 'fr-de' | 'de-fr'; source: string; points: string[]; summary: string }
  | { kind: 'exam'; level: string; part: 'writing' | 'speaking'; task: string; text: string };

const TurnSchema = z.object({ who: z.enum(['me', 'ai']), fr: z.string().max(2000) });
const level = z.enum(['A1', 'A2', 'B1', 'B2']);

/** Anfragen an die KI, wie der Server sie annimmt (mit Obergrenzen für die Länge). */
export const AiRequestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('correct'), level, task: text(1000), text: text(6000) }),
  z.object({ kind: z.literal('chat'), level, mode: z.enum(['roleplay', 'free', 'debate']), role: text(1000), tasks: z.array(text(300)).max(6), history: z.array(TurnSchema).max(80) }),
  z.object({ kind: z.literal('feedback'), level, history: z.array(TurnSchema).min(1).max(80) }),
  z.object({ kind: z.literal('translation'), de: text(500), solutions: z.array(text(500)).min(1).max(8), given: text(500) }),
  z.object({ kind: z.literal('synonym'), de: text(200), expected: text(200), given: text(200) }),
  z.object({ kind: z.literal('mediation'), level, direction: z.enum(['fr-de', 'de-fr']), source: text(4000), points: z.array(text(400)).min(1).max(6), summary: text(4000) }),
  z.object({ kind: z.literal('exam'), level, part: z.enum(['writing', 'speaking']), task: text(1000), text: text(6000) }),
]);

export const AI_SCHEMAS = {
  correct: CorrectionSchema,
  chat: ChatTurnSchema,
  feedback: FeedbackSchema,
  translation: CheckSchema,
  synonym: CheckSchema,
  mediation: MediationResultSchema,
  exam: ExamGradeSchema,
} as const;

export type AiResult<K extends AiRequest['kind']> = z.infer<(typeof AI_SCHEMAS)[K]>;

/** Zeile im Abgleich (wie im Gerätespeicher, ohne Profil). */
export const SyncRowSchema = z.object({ coll: z.string().max(40), id: z.string().max(200), data: z.unknown(), updated: z.number(), deleted: z.union([z.literal(0), z.literal(1)]) });
export type SyncRow = z.infer<typeof SyncRowSchema>;
export const SyncRequestSchema = z.object({ since: z.number().int().min(0), rows: z.array(SyncRowSchema).max(2000) });
export type SyncResponse = { rows: (SyncRow & { seq: number })[]; seq: number; more: boolean };

/** Was der Partner sehen darf (siehe PartnerSummary in core/types). */
export const PartnerSummarySchema = z.object({
  userId: z.string().max(80),
  name: z.string().max(80),
  streak: z.number().int().min(0),
  knownWords: z.number().int().min(0),
  secureWords: z.number().int().min(0),
  topicsDone: z.number().int().min(0),
  level: z.string().max(40),
  coverage: z.array(z.object({ level, percent: z.number().min(0).max(100) })).max(4),
  weekSeconds: z.number().min(0),
  weekSpeakSeconds: z.number().min(0),
  todayGoalMet: z.boolean(),
  updatedAt: z.number(),
});

export type Health = { ok: true; name: string; ai: boolean; provider: string; user?: string };
