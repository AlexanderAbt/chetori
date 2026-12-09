/**
 * Reine Logik des Persisch-Kurses: Lern-Einträge, Stimmen-Zuordnung, Übungsabfolge einer Lektion
 * (nach dem Babbel-Prinzip). Ohne Oberfläche, wird auch von `tools/persisch/` benutzt.
 */
import type { CourseSentence, CourseWord, DialogLine, Lesson, Tip, Voice } from '../../content/persisch/course';
import { norm, pickDistinct, shuffle, tokens } from './util';

export type ItemKind = 'w' | 's';

/** Wort oder Satz mit Schlüssel und Stimme: Grundlage für Übungen, Karten und Aufnahmen. */
export type Item = CourseSentence & { kind: ItemKind; lessonId: string; key: string; voice: Voice };

export type Line = DialogLine & { kind: 'd'; lessonId: string; idx: number; key: string; voice: Voice; mine: boolean };

/** Was abgespielt werden kann: Umschrift, Schrift für die Aufnahme, Stimme. */
export type Playable = { t: string; fa: string; voice: Voice };

export const itemKey = (lessonId: string, kind: string, t: string): string => `${lessonId}:${kind}:${norm(t)}`;

/** Alle Einträge einer Lektion mit Schlüssel und Stimme. */
export function lessonItems(lesson: Lesson): { words: Item[]; sentences: Item[]; lines: Line[] } {
  const words = lesson.words.map((w: CourseWord, i): Item => ({
    ...w,
    kind: 'w',
    lessonId: lesson.id,
    key: itemKey(lesson.id, 'w', w.t),
    voice: w.v || (i % 2 ? 'm' : 'f'),
  }));
  const sentences = lesson.sentences.map((s, i): Item => ({
    ...s,
    kind: 's',
    lessonId: lesson.id,
    key: itemKey(lesson.id, 's', s.t),
    voice: s.v || (i % 2 ? 'f' : 'm'),
  }));
  const d = lesson.dialog;
  const lines = d.lines.map((l, i): Line => ({
    ...l,
    kind: 'd',
    lessonId: lesson.id,
    idx: i,
    key: `${lesson.id}:d:${i}`,
    voice: d.voices[l.s],
    mine: l.s === d.learner,
  }));
  return { words, sentences, lines };
}

export type AudioItem = { lessonId: string; voice: Voice; fa: string; t: string; kind: 'w' | 's' | 'd' };

/** Alles, was eine Aufnahme braucht, in Kursreihenfolge (für den Audio-Generator). */
export function audioItems(lessons: readonly Lesson[]): AudioItem[] {
  const out: AudioItem[] = [];
  const seen = new Set<string>();
  for (const lesson of lessons) {
    const { words, sentences, lines } = lessonItems(lesson);
    for (const it of [...words, ...sentences, ...lines]) {
      const k = `${it.voice}|${it.fa}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ lessonId: lesson.id, voice: it.voice, fa: it.fa, t: it.t, kind: it.kind });
    }
  }
  return out;
}

/** Karteikarten-Inhalte: Wörter und Sätze aller Lektionen, nach Schlüssel. */
export function cardIndex(lessons: readonly Lesson[]): Map<string, Item> {
  const map = new Map<string, Item>();
  for (const lesson of lessons) {
    const { words, sentences } = lessonItems(lesson);
    for (const it of [...words, ...sentences]) map.set(it.key, it);
  }
  return map;
}

export type Chip = { t: string; k: number };
export type RoleTurn = { line: Line; options?: Line[] };

export type Step =
  | { type: 'intro' }
  | { type: 'present'; item: Item; label: string }
  | { type: 'quiz-meaning'; item: Item; options: Item[]; retry?: boolean }
  | { type: 'quiz-listen'; item: Item; options: Item[]; retry?: boolean }
  | { type: 'match'; pairs: Item[]; retry?: boolean }
  | { type: 'cloze'; item: Item; toks: string[]; gapIndex: number; options: string[]; retry?: boolean }
  | { type: 'order'; item: Item; toks: string[]; chips: Chip[]; retry?: boolean }
  | { type: 'tip'; tip: Tip }
  | { type: 'dialog-listen'; lines: Line[] }
  | { type: 'dialog-role'; lines: Line[]; role: RoleTurn[] }
  | { type: 'dialog-speak'; lines: Line[] }
  | { type: 'summary' };

export type StepType = Step['type'];

function tipsAfter(lesson: Lesson, where: 'words' | number): Step[] {
  return (lesson.tips || []).filter((t) => t.after === where).map((tip) => ({ type: 'tip', tip }));
}

/**
 * Baut die Schrittfolge einer Lektion. `hasAudio(fa, voice)` sagt, ob es eine Aufnahme gibt:
 * Hör-Übungen entstehen nur dann.
 */
export function buildSteps(lesson: Lesson, allLessons: readonly Lesson[], hasAudio: (fa: string, voice: Voice) => boolean = () => false): Step[] {
  const { words, sentences, lines } = lessonItems(lesson);
  const idx = allLessons.findIndex((l) => l.id === lesson.id);
  const earlier = allLessons.slice(0, Math.max(0, idx)).flatMap((l) => lessonItems(l).words);
  const later = allLessons.slice(idx + 1).flatMap((l) => lessonItems(l).words);
  const wordPool = [...words, ...earlier, ...later];
  const steps: Step[] = [{ type: 'intro' }];

  // 1) Neue Wörter in Dreiergruppen: vorstellen, dann abfragen
  let quizToggle = 0;
  for (let g = 0; g < words.length; g += 3) {
    const group = words.slice(g, g + 3);
    for (const w of group) steps.push({ type: 'present', item: w, label: 'Neues Wort' });
    for (const w of shuffle(group)) {
      const listen = hasAudio(w.fa, w.voice) && quizToggle++ % 2 === 1;
      const near = pickDistinct([...words, ...earlier.slice(-12)].filter((x) => x.key !== w.key), 3, [w.de], (x) => x.de);
      const more = near.length < 3 ? pickDistinct(wordPool.filter((x) => x.key !== w.key && !near.includes(x)), 3 - near.length, [w.de, ...near.map((x) => x.de)], (x) => x.de) : [];
      const distract = [...near, ...more];
      if (listen) {
        steps.push({ type: 'quiz-listen', item: w, options: shuffle([w, ...pickDistinct(wordPool.filter((x) => x.key !== w.key), 3, [w.t], (x) => x.t)]) });
      } else {
        steps.push({ type: 'quiz-meaning', item: w, options: shuffle([w, ...distract]) });
      }
    }
  }
  steps.push(...tipsAfter(lesson, 'words'));

  // 2) Zuordnen (höchstens 5 Paare je Runde)
  const chunks: Item[][] = [];
  const sh = shuffle(words);
  for (let i = 0; i < sh.length; i += 5) chunks.push(sh.slice(i, i + 5));
  if (chunks.length > 1 && chunks[chunks.length - 1].length < 3) {
    const last = chunks.pop()!;
    chunks[chunks.length - 1].push(...last);
  }
  for (const c of chunks) steps.push({ type: 'match', pairs: c });

  // 3) Sätze: vorstellen, dann Lückentext oder Reihenfolge
  const tokenPool = [...words.flatMap((w) => tokens(w.t)), ...sentences.flatMap((s) => tokens(s.t))];
  sentences.forEach((s, i) => {
    steps.push({ type: 'present', item: s, label: 'Neuer Satz' });
    const toks = tokens(s.t);
    const canOrder = toks.length >= 3;
    const wantCloze = s.gap && (i % 2 === 0 || !canOrder);
    if (wantCloze) {
      const gi = toks.findIndex((x) => norm(x) === norm(s.gap!));
      const opts = pickDistinct(tokenPool, 3, [s.gap!, ...toks]);
      steps.push({ type: 'cloze', item: s, toks, gapIndex: gi, options: shuffle([toks[gi], ...opts]) });
    } else if (canOrder) {
      steps.push({ type: 'order', item: s, toks, chips: shuffle(toks.map((t, k) => ({ t, k }))) });
    }
    steps.push(...tipsAfter(lesson, i + 1));
  });

  // 4) Abschlussdialog: anhören, Rolle wählen, frei sprechen
  const mine = lines.filter((l) => l.mine);
  const sentPool: (Item | Line)[] = [...sentences, ...lines.filter((l) => !l.mine)];
  const role: RoleTurn[] = lines.map((l) => {
    if (!l.mine) return { line: l };
    // falsche Antworten sehen aus wie Dialogzeilen (nur Text und Stimme zählen)
    const others = pickDistinct([...mine, ...sentPool].filter((x) => x !== l), 2, [l.t], (x) => x.t).map((x): Line => ('idx' in x ? x : { ...l, t: x.t, fa: x.fa, de: x.de, idx: -1, key: x.key }));
    return { line: l, options: shuffle([l, ...others]) };
  });
  steps.push({ type: 'dialog-listen', lines });
  steps.push({ type: 'dialog-role', lines, role });
  steps.push({ type: 'dialog-speak', lines });
  steps.push({ type: 'summary' });
  return steps;
}

/** Schritte, die bewertet werden (und bei Fehlern später wiederkommen). */
export const GRADED = new Set<StepType>(['quiz-meaning', 'quiz-listen', 'cloze', 'order', 'match']);

/** Geschätzte Dauer einer Lektion in Minuten. */
export const minutesFor = (l: Lesson): number => Math.max(6, Math.round((l.words.length * 2 + l.sentences.length * 2 + l.dialog.lines.length * 1.2) * 0.3));
