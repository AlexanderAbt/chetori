import { z } from 'zod';

/**
 * Schemas des Inhaltspakets. Alles, was ein LLM (oder ein Mensch) als Inhalt schreibt, wird
 * hiergegen geprüft, bevor es in die App kommt.
 */

export const LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export const LevelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof LevelSchema>;

export const THEMES = [
  'Grundwörter',
  'Menschen & Familie',
  'Körper & Gesundheit',
  'Essen & Trinken',
  'Wohnen & Haushalt',
  'Kleidung & Aussehen',
  'Stadt & Verkehr',
  'Reisen & Urlaub',
  'Arbeit & Beruf',
  'Schule & Lernen',
  'Freizeit & Sport',
  'Kultur & Medien',
  'Natur & Tiere',
  'Wetter & Zeit',
  'Zahlen & Mengen',
  'Gefühle & Charakter',
  'Denken & Meinung',
  'Kommunikation',
  'Einkaufen & Geld',
  'Technik & Dinge',
  'Gesellschaft & Staat',
  'Bewegung & Orte',
  'Alltag & Tätigkeiten',
  'Eigenschaften',
] as const;
export const ThemeSchema = z.enum(THEMES);
export type Theme = z.infer<typeof ThemeSchema>;

const short = (max: number) => z.string().trim().min(1).max(max);

/** Zweisprachiger Satz. */
export const BilingualSchema = z.object({ fr: short(240), de: short(260) }).strict();

/** Antippbares Stück eines Satzes (wie `PackedLine.tok`): Text, [Wort, Wort-ID] oder [Wort, '', Bedeutung]. */
export const PieceSchema = z.union([z.string(), z.tuple([z.string(), z.string()]), z.tuple([z.string(), z.string(), z.string()])]);

/**
 * Beispielsatz einer Karte. Im Paket rechnet tools/build-content.ts dazu:
 * `tok` antippbare Stücke, `at` Stellen des Kartenworts in `tok`, `form` Erklärung, wenn die Form im
 * Satz nicht die Kartenform ist („ai · ich-Form von avoir“).
 */
export const WordExampleSchema = z
  .object({
    fr: short(240),
    de: short(260),
    tok: z.array(PieceSchema).optional(),
    at: z.array(z.number().int().min(0)).optional(),
    form: short(120).optional(),
  })
  .strict();

/**
 * Wortdaten, wie sie das LLM zu einer Grundform liefert. Geschlecht, Lautschrift, Niveau und
 * Häufigkeit kommen aus Lexique und FLELex dazu.
 */
export const WordSourceSchema = z
  .object({
    /** ID aus dem Kartenstapel, z. B. „chien__n“ */
    id: z.string().regex(/^.+__(n|v|adj|adv|prep|conj|pro|det|int|num)$/),
    /** Anzeige und erwartete Antwort: Nomen mit bestimmtem Artikel („le chien“, „l'ami“), Verben im Infinitiv */
    fr: short(60),
    /** Geschlecht bei Nomen */
    g: z.enum(['m', 'f', 'mf']).optional(),
    /** Nomen, das ohne Artikel gelernt wird: Grußformeln, Anreden, Monate, Wochentage („bonjour“, „madame“, „mai“) */
    bare: z.literal(true).optional(),
    /** Weibliche Form, wenn sie sich unterscheidet: „l'amie“, „belle“ */
    fem: short(60).optional(),
    /** Weitere gültige französische Antworten */
    alt: z.array(short(60)).max(4).optional(),
    /** Deutsche Übersetzungen, die erste wird angezeigt. Nomen mit Artikel („der Hund“) */
    de: z.array(short(60)).min(1).max(4),
    /** Kurzer Zusatz, wenn die deutsche Bedeutung allein mehrdeutig ist: „Zeitpunkt“, „umgangssprachlich“ */
    note: short(48).optional(),
    /** Beispielsatz aus möglichst einfachen Wörtern (Regeln: tools/lib/examples.ts) */
    ex: WordExampleSchema,
    theme: ThemeSchema,
    /** Grund, falls der Eintrag keine Karte werden soll (Tagger-Fehler, Dublette, Eigenname) */
    skip: short(120).optional(),
  })
  .strict();
export type WordSource = z.infer<typeof WordSourceSchema>;

export const WordBatchSchema = z.array(WordSourceSchema);

/* ------------------------------------------------------------------ Grammatik */

/**
 * Lücken stehen im Satz in geschweiften Klammern, Varianten mit senkrechtem Strich:
 * „Je {suis} étudiant.“, „Il {n'est|n’est} pas là.“
 */
export const GAP_RE = /\{([^{}]+)\}/g;
const gapText = (max: number) => short(max).refine((s) => /\{[^{}]+\}/.test(s), 'braucht mindestens eine Lücke in {geschweiften Klammern}');

const exerciseBase = {
  /** eindeutig innerhalb der Einheit, z. B. „c03“ */
  id: z.string().regex(/^[a-z]{1,3}\d{1,3}$/),
  /** Hinweis-Bubble: warum der Satz so gebaut ist. Deutsch, höchstens zwei Sätze. */
  hint: short(240),
  /** Erklärung bei Fehlern: die Regel in einem Satz. Deutsch. */
  explain: short(240),
};

export const TENSES = ['present', 'passe-compose', 'imparfait', 'futur-proche', 'passe-recent', 'imperatif', 'futur', 'conditionnel', 'subjonctif'] as const;
export const TenseSchema = z.enum(TENSES);
export type Tense = z.infer<typeof TenseSchema>;

export const ExerciseSchema = z.discriminatedUnion('type', [
  /** Lückentext, Form eintippen */
  z.object({ ...exerciseBase, type: z.literal('cloze'), fr: gapText(240), cue: short(40).optional(), de: short(260) }).strict(),
  /** Lückentext mit Wortbank (nur beim ersten Kontakt): eine Lücke, dazu zwei falsche Formen */
  z.object({ ...exerciseBase, type: z.literal('bank'), fr: gapText(240), options: z.array(short(40)).min(2).max(3), de: short(260) }).strict(),
  /** Umformen: Ausgangssatz nach Anweisung umbauen */
  z
    .object({ ...exerciseBase, type: z.literal('transform'), task: short(140), from: short(240), answers: z.array(short(240)).min(1).max(5), de: short(260) })
    .strict(),
  /** Satz bauen: Kacheln in die richtige Reihenfolge bringen. `answer` ist der Satz, `extra` sind Ablenker-Kacheln. */
  z
    .object({
      ...exerciseBase,
      type: z.literal('build'),
      de: short(260),
      answer: short(240),
      alt: z.array(short(240)).max(3).optional(),
      extra: z.array(short(30)).max(3).optional(),
    })
    .strict(),
  /** Satz übersetzen, Deutsch → Französisch */
  z.object({ ...exerciseBase, type: z.literal('translate'), de: short(260), answers: z.array(short(240)).min(1).max(6) }).strict(),
  /** Form erkennen: Frage zur Form mit 2 bis 4 Antworten */
  z
    .object({
      ...exerciseBase,
      type: z.literal('recognize'),
      fr: short(240),
      question: short(200),
      options: z.array(short(80)).min(2).max(4),
      correct: z.number().int().min(0).max(3),
      de: short(260),
    })
    .strict(),
  /** Dialog ergänzen: mindestens eine Zeile mit Lücke */
  z
    .object({
      ...exerciseBase,
      type: z.literal('dialog'),
      lines: z.array(z.object({ who: short(20), fr: short(240), de: short(260) }).strict()).min(2).max(6),
    })
    .strict(),
  /** Fehler finden (ab A2): genau ein falsches Wort antippen und korrigieren */
  z.object({ ...exerciseBase, type: z.literal('error'), fr: short(240), wrong: short(40), fix: short(40), de: short(260) }).strict(),
]);
export type Exercise = z.infer<typeof ExerciseSchema>;
export type ExerciseType = Exercise['type'];

/** Regel-Karte: ein Satz Erklärung, eine kleine Tabelle, Beispiele. Steht auch im Nachschlagewerk. */
export const RuleCardSchema = z
  .object({
    id: z.string().regex(/^(a1|a2|b1|b2)-[a-z0-9-]+$/),
    level: LevelSchema,
    title: short(80),
    summary: short(320),
    table: z.object({ head: z.array(short(40)).min(2).max(4), rows: z.array(z.array(z.string().max(60)).min(2).max(4)).min(1).max(10) }).strict().optional(),
    examples: z.array(BilingualSchema).min(2).max(4),
    notes: z.array(short(220)).max(3).optional(),
  })
  .strict();
export type RuleCard = z.infer<typeof RuleCardSchema>;

const unitExercises = z.array(ExerciseSchema);

/** Themen-Einheit mit den sechs Schritten aus dem Konzept. */
export const UnitSchema = z
  .object({
    id: z.string().regex(/^(a1|a2)-\d\d$/),
    level: LevelSchema,
    order: z.number().int().min(1),
    /** Thema, z. B. „Sich vorstellen“ */
    title: short(60),
    /** Grammatik, z. B. „être und die Personalpronomen“ */
    grammar: short(80),
    /** „Du kannst …“ */
    goal: short(180),
    /** Einheiten, die vorher erledigt sein müssen */
    requires: z.array(z.string()),
    /** Übungen dürfen Wörter der Lernreihenfolge bis zu diesem Platz benutzen (plus newWords) */
    rankLimit: z.number().int().min(50),
    /** 5 bis 10 neue Wörter (IDs aus dem Stapel), die der Einstiegsdialog einführt */
    newWords: z.array(z.string()).min(5).max(10),
    /** 1. Einstiegsdialog */
    dialog: z
      .object({
        title: short(80),
        scene: short(220),
        lines: z.array(z.object({ who: short(20), fr: short(240), de: short(260) }).strict()).min(6).max(14),
      })
      .strict(),
    /** 2. Entdecken: Beispiele mit markierter Struktur, Frage, Auflösung */
    discover: z
      .object({
        examples: z.array(z.object({ fr: short(240), de: short(260), mark: z.array(short(40)).min(1).max(4) }).strict()).min(3).max(4),
        question: short(200),
        answer: short(420),
      })
      .strict(),
    /** 3. Regel-Karte */
    rule: RuleCardSchema,
    /** Konjugations-Drills, aus den Konjugationstabellen erzeugt */
    drills: z.array(z.object({ verb: short(30), tense: TenseSchema }).strict()).max(10),
    /** 4. Üben */
    exercises: unitExercises.min(20).max(32),
    /** 5. Anwenden: kurzer eigener Text oder kurzes Rollenspiel */
    apply: z
      .object({
        kind: z.enum(['write', 'roleplay']),
        task: short(320),
        minWords: z.number().int().min(10).max(120),
        /** Was der Text enthalten soll (Checkliste, Deutsch) */
        points: z.array(short(140)).min(2).max(4),
        /** Beispiellösung auf Französisch */
        sample: z.string().trim().min(20).max(700),
        sampleDe: z.string().trim().min(20).max(800),
      })
      .strict(),
    /** 6. Bilanz: kurzer Test */
    bilanz: unitExercises.min(8).max(12),
  })
  .strict();
export type Unit = z.infer<typeof UnitSchema>;

/* ------------------------------------------------------------------ Hören & Lesen */

export const TextSchema = z
  .object({
    id: z.string().regex(/^t-(a1|a2|b1)-\d\d$/),
    level: LevelSchema,
    kind: z.enum(['dialog', 'story', 'info']),
    title: short(80),
    titleDe: short(90),
    /** Wortschatz bis zu diesem Platz der Lernreihenfolge (dazu höchstens 5 % Wörter aus `gloss`) */
    rankLimit: z.number().int().min(50),
    /** längere Geschichte fürs freie Lesen */
    long: z.literal(true).optional(),
    lines: z.array(z.object({ who: short(20).optional(), fr: short(320), de: short(340) }).strict()).min(4).max(60),
    /** erst eine grobe Frage, dann 2 bis 3 Detailfragen; Fragen und Antworten auf Deutsch */
    questions: z
      .array(
        z
          .object({ kind: z.enum(['global', 'detail']), q: short(200), options: z.array(short(120)).length(3), correct: z.number().int().min(0).max(2) })
          .strict(),
      )
      .min(3)
      .max(4),
    /** Wörter außerhalb des Stapels: Grundform → deutsche Bedeutung */
    gloss: z.record(z.string(), short(60)).optional(),
  })
  .strict();
export type TextItem = z.infer<typeof TextSchema>;

/** Laut-Training: Wortpaare zum Unterscheiden. */
const soundWord = z.object({ fr: short(40), ipa: short(40), de: short(60) }).strict();
export const SoundSessionSchema = z
  .object({
    id: z.string().regex(/^s\d\d$/),
    title: short(60),
    focus: z.enum(['nasal', 'vowel', 'silent', 'liaison', 'consonant']),
    /** Worum es geht und worauf man hören soll (Deutsch) */
    intro: short(420),
    pairs: z.array(z.object({ a: soundWord, b: soundWord }).strict()).min(6).max(10),
    tip: short(240),
  })
  .strict();
export type SoundSession = z.infer<typeof SoundSessionSchema>;

/** Phonie-Graphie-Karte: Wie schreibt man den Laut? */
export const PhonieCardSchema = z
  .object({
    id: z.string().regex(/^p\d\d$/),
    ipa: short(12),
    title: short(80),
    spellings: z.array(z.object({ graph: short(20), examples: z.array(short(30)).min(1).max(4) }).strict()).min(1).max(6),
    note: short(240).optional(),
  })
  .strict();
export type PhonieCard = z.infer<typeof PhonieCardSchema>;

export const SoundsSchema = z.object({ sessions: z.array(SoundSessionSchema).min(8).max(12), cards: z.array(PhonieCardSchema).min(10).max(30) }).strict();

/* ------------------------------------------------------------------ Sprechen & Schreiben */

const phrase = BilingualSchema;

export const MiniDialogSchema = z
  .object({
    id: z.string().regex(/^md-\d\d$/),
    level: LevelSchema,
    title: short(60),
    scene: short(220),
    /** A spricht die KI, B der Lernende */
    lines: z.array(z.object({ who: z.enum(['A', 'B']), fr: short(200), de: short(220) }).strict()).min(4).max(10),
  })
  .strict();

export const RoleplaySchema = z
  .object({
    id: z.string().regex(/^rp-\d\d$/),
    level: LevelSchema,
    title: short(60),
    /** Situation auf Deutsch */
    scene: short(260),
    /** Rolle der KI als Anweisung auf Französisch, z. B. „Tu es serveur dans un café à Lyon.“ */
    aiRole: short(240),
    /** 2 bis 3 Aufgaben auf Deutsch: „Frag nach dem Preis.“ */
    tasks: z.array(short(140)).min(2).max(3),
    /** Wörter, an denen die App ohne KI erkennt, dass eine Aufgabe erledigt ist (je Aufgabe eine Liste) */
    taskKeys: z.array(z.array(short(30)).min(1).max(8)).min(2).max(3),
    /** Erster Satz der KI */
    opener: phrase,
    /** Hilfen: nützliche Sätze */
    helps: z.array(phrase).min(3).max(8),
    /** Vorgefertigte Antworten der KI für den Betrieb ohne Sprachmodell, in dieser Reihenfolge */
    script: z.array(phrase).min(3).max(8),
  })
  .strict();

export const MonologSchema = z
  .object({ id: z.string().regex(/^mo-\d\d$/), level: LevelSchema, topic: short(120), prompts: z.array(short(140)).min(3).max(5), useful: z.array(phrase).min(3).max(8) })
  .strict();

export const WritingTaskSchema = z
  .object({
    id: z.string().regex(/^w-(a1|a2|b1|b2)-\d\d$/),
    level: LevelSchema,
    title: short(60),
    task: short(420),
    minWords: z.number().int().min(20).max(300),
    points: z.array(short(140)).min(2).max(5),
    useful: z.array(phrase).max(8),
    sample: z.string().trim().min(40).max(2400),
  })
  .strict();

export const MediationSchema = z
  .object({
    id: z.string().regex(/^me-\d\d$/),
    level: LevelSchema,
    /** fr-de: französischen Text auf Deutsch zusammenfassen, de-fr umgekehrt */
    direction: z.enum(['fr-de', 'de-fr']),
    title: short(80),
    text: z.string().trim().min(200).max(2400),
    /** Kernaussagen, die in der Zusammenfassung stehen müssen (in der Zielsprache) */
    points: z.array(short(200)).min(3).max(5),
    sample: z.string().trim().min(80).max(1200),
  })
  .strict();

export const DebateSchema = z
  .object({
    id: z.string().regex(/^db-\d\d$/),
    level: LevelSchema,
    thesis: phrase,
    pro: z.array(phrase).min(2).max(4),
    contra: z.array(phrase).min(2).max(4),
    useful: z.array(phrase).min(4).max(10),
    /** Einwände der KI für den Betrieb ohne Sprachmodell */
    script: z.array(phrase).min(3).max(6),
  })
  .strict();

export const LinkSchema = z
  .object({ id: z.string().regex(/^ln-\d\d$/), level: LevelSchema, kind: z.enum(['podcast', 'news', 'video']), title: short(80), url: z.string().url(), note: short(240) })
  .strict();

export const SpeakWriteSchema = z
  .object({
    miniDialogs: z.array(MiniDialogSchema).min(8),
    roleplays: z.array(RoleplaySchema).min(8),
    monologs: z.array(MonologSchema).min(8),
    writing: z.array(WritingTaskSchema).min(12),
    mediation: z.array(MediationSchema).min(4),
    debates: z.array(DebateSchema).min(4),
    links: z.array(LinkSchema).min(5),
  })
  .strict();
export type SpeakWrite = z.infer<typeof SpeakWriteSchema>;
export type MiniDialog = z.infer<typeof MiniDialogSchema>;
export type Roleplay = z.infer<typeof RoleplaySchema>;
export type Monolog = z.infer<typeof MonologSchema>;
export type WritingTask = z.infer<typeof WritingTaskSchema>;
export type Mediation = z.infer<typeof MediationSchema>;
export type Debate = z.infer<typeof DebateSchema>;
export type LinkItem = z.infer<typeof LinkSchema>;

/* ------------------------------------------------------------------ Probeprüfung */

const examQuestion = z
  .object({ q: short(220), options: z.array(short(140)).length(3), correct: z.number().int().min(0).max(2) })
  .strict();

/** Probeprüfung im Aufbau des DELF: Hören, Lesen, Schreiben, Sprechen, je 25 Punkte. */
export const ExamSchema = z
  .object({
    id: z.string().regex(/^exam-(a1|a2|b1|b2)$/),
    level: LevelSchema,
    title: short(60),
    /** Hörverstehen: kurze Aufnahmen (hier als Text, wird vorgelesen) mit Fragen */
    listening: z
      .array(
        z
          .object({
            intro: short(200),
            lines: z.array(z.object({ who: short(20).optional(), fr: short(400) }).strict()).min(1).max(14),
            questions: z.array(examQuestion).min(2).max(5),
          })
          .strict(),
      )
      .min(2)
      .max(4),
    /** Leseverstehen */
    reading: z
      .array(z.object({ intro: short(200), text: z.string().trim().min(60).max(3000), questions: z.array(examQuestion).min(2).max(6) }).strict())
      .min(2)
      .max(4),
    /** Schreiben */
    writing: z.array(z.object({ task: short(500), minWords: z.number().int().min(20).max(300), points: z.array(short(160)).min(2).max(5) }).strict()).min(1).max(2),
    /** Sprechen */
    speaking: z.array(z.object({ task: short(500), seconds: z.number().int().min(30).max(600), points: z.array(short(160)).min(2).max(5) }).strict()).min(1).max(3),
  })
  .strict();
export type Exam = z.infer<typeof ExamSchema>;
