/**
 * Reine Hilfen für Hören & Lesen: Beschriftungen, „Noch einmal hören“, Textstelle zu einer Frage,
 * Abschnitte langer Texte, Sätze fürs Diktat, Durchgänge im Laut-Training.
 */
import type { PackedLine, PackedText } from '@/src/content/types';
import type { SoundSession } from '@/src/content/schema';
import type { Coverage } from '@/src/core/reading';
import { dateOfDay } from '@/src/core/time';
import type { Card, TextProgress, Word } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';

export const KIND_LABEL: Record<PackedText['kind'], string> = { dialog: 'Dialog', story: 'Geschichte', info: 'Infotext' };

/** Ungefähre Hördauer: rund 120 Wörter pro Minute. */
export function minutesOf(text: Pick<PackedText, 'total'>): number {
  return Math.max(1, Math.round(text.total / 120));
}

export function lengthLabel(text: Pick<PackedText, 'total'>): string {
  return `${text.total} Wörter · ${minutesOf(text)} Min.`;
}

export const percent = (share: number) => `${Math.floor(share * 100)} %`;

/** Kurzes Datum eines Lerntags: „Mo., 7. Dez.“ */
export function shortDay(day: number): string {
  return dateOfDay(day).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Sprecher eines Dialogs in der Reihenfolge ihres ersten Auftritts. */
export function speakersOf(lines: readonly Pick<PackedLine, 'who'>[]): string[] {
  const out: string[] = [];
  for (const l of lines) if (l.who && !out.includes(l.who)) out.push(l.who);
  return out;
}

export type RepeatItem = { text: PackedText; times: number; last: number; due: boolean };

/**
 * „Noch einmal hören“: Texte, die an weniger als 3 Tagen gehört wurden, zuletzt vor höchstens
 * einer Woche. Fällig ist ein Text, wenn er heute noch nicht dran war.
 */
export function repeatList(texts: readonly PackedText[], progress: ReadonlyMap<string, TextProgress>, day: number): RepeatItem[] {
  const out: RepeatItem[] = [];
  for (const text of texts) {
    const p = progress.get(text.id);
    if (!p || p.days.length === 0 || p.days.length >= 3) continue;
    const last = Math.max(...p.days);
    if (day - last > 7) continue;
    out.push({ text, times: p.days.length, last, due: last < day });
  }
  return out.sort((a, b) => Number(b.due) - Number(a.due) || a.last - b.last);
}

export type UnlockPlan = {
  /** so viele Wörter fehlen bis 95 % */
  need: number;
  /** davon noch ohne Karte, die häufigsten zuerst, höchstens 20 */
  learn: string[];
  /** davon schon in der Lernphase */
  learning: number;
};

/** Was ein gesperrter Text noch braucht und welche Wörter der Knopf „lernen“ bekommt. */
export function unlockPlan(cov: Coverage, cards: ReadonlyMap<string, Card>): UnlockPlan {
  const hasCards = (id: string) => cards.has(cardId(id, 'fr-de')) || cards.has(cardId(id, 'de-fr'));
  const fresh = cov.toUnlock.filter((id) => !hasCards(id));
  return { need: cov.toUnlock.length, learn: fresh.slice(0, 20), learning: cov.toUnlock.length - fresh.length };
}

export const learnRoute = (ids: readonly string[]) => `/lernen?mode=woerter&ids=${ids.map(encodeURIComponent).join(',')}`;

// ---------- Textstelle zu einer Frage ----------

const STOP = new Set(
  (
    'der die das den dem des ein eine einen einem einer eines und oder aber nicht kein keine keinen ist sind war waren hat hatte haben wird werden ' +
    'sich sie ihr ihre ihren ihrem ihrer ihn ihm ihnen er es wir ich du man mir mich dir dich uns euch unser unsere ' +
    'sein seine seinen seinem seiner mein meine meinen meinem meiner dein deine deinen deinem deiner ' +
    'zu zum zur im in am an auf aus bei mit nach von vom vor für um über unter durch gegen ohne bis seit ' +
    'was wer wie wo woher wohin warum wann welche welcher welches wen wem dass weil als auch noch schon nur sehr so dann denn doch mal ' +
    'ja nein gibt geht macht will möchte muss kann soll etwas alles viel viele mehr erst wieder immer heute morgen dort hier da'
  ).split(' '),
);

function stems(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-zäöüßéèêàâçîïôûù0-9]+/)) {
    if (raw.length < 3 || STOP.has(raw)) continue;
    out.add(raw.slice(0, 5));
  }
  return out;
}

/**
 * Zeile, in der die Antwort auf eine Detailfrage steht: Wörter der richtigen Antwort (und schwächer
 * der Frage) werden in der deutschen Übersetzung jeder Zeile gesucht. Seltene Wörter zählen mehr
 * als solche, die in vielen Zeilen stehen (Namen, Hauptthema). -1, wenn nichts passt.
 */
export function answerLine(question: { kind: string; q: string; options: readonly string[]; correct: number }, lines: readonly Pick<PackedLine, 'de'>[]): number {
  if (question.kind === 'global') return -1;
  const answer = stems(question.options[question.correct] ?? '');
  const asked = stems(question.q);
  const perLine = lines.map((l) => stems(l.de));
  const spread = (s: string) => perLine.filter((w) => w.has(s)).length;
  const weight = new Map<string, number>();
  for (const s of new Set([...answer, ...asked])) weight.set(s, 1 / Math.max(1, spread(s)));
  let best = -1;
  let bestScore = 0;
  perLine.forEach((words, i) => {
    let score = 0;
    for (const s of answer) if (words.has(s)) score += weight.get(s)!;
    for (const s of asked) if (words.has(s) && !answer.has(s)) score += 0.4 * weight.get(s)!;
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = i;
    }
  });
  return bestScore >= 0.3 ? best : -1;
}

// ---------- lange Texte ----------

/** Abschnitte für das freie Lesen: rund 70 Wörter je Abschnitt, Zeilen bleiben ganz. */
export function sectionsOf(lines: readonly Pick<PackedLine, 'fr'>[], size = 70): number[][] {
  const out: number[][] = [];
  let current: number[] = [];
  let words = 0;
  lines.forEach((line, i) => {
    current.push(i);
    words += line.fr.split(/\s+/).length;
    if (words >= size) {
      out.push(current);
      current = [];
      words = 0;
    }
  });
  if (current.length) {
    // ein kurzer Rest kommt zum letzten Abschnitt
    if (out.length && words < size / 3) out[out.length - 1].push(...current);
    else out.push(current);
  }
  return out;
}

// ---------- Diktat und Nachsprechen ----------

export type Sentence = { fr: string; de: string; who?: string; line?: number };

const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

/** Sätze eines Texts zum Diktat: höchstens `max`, in Textreihenfolge, nicht zu kurz und nicht zu lang. */
export function dictationSentences(text: Pick<PackedText, 'lines'>, max = 8): Sentence[] {
  const all = text.lines.map((l, i) => ({ fr: l.fr, de: l.de, who: l.who, line: i }));
  const fit = all.filter((s) => wordCount(s.fr) >= 3 && wordCount(s.fr) <= 16);
  const pool = fit.length >= Math.min(max, 4) ? fit : all;
  if (pool.length <= max) return pool;
  // gleichmäßig über den Text verteilt
  const step = pool.length / max;
  return Array.from({ length: max }, (_, k) => pool[Math.floor(k * step)]);
}

/** Zufall mit Startwert (gleiches Ergebnis am selben Tag). */
export function seeded(seed: number): () => number {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Beispielsätze bekannter Wörter fürs Diktat, jeden Tag eine andere Auswahl. */
export function exampleSentences(words: readonly Word[], known: ReadonlySet<string>, day: number, n = 8): Sentence[] {
  const pool = words.filter((w) => known.has(w.id) && w.ex.fr && wordCount(w.ex.fr) >= 3 && wordCount(w.ex.fr) <= 12);
  const seen = new Set<string>();
  const out: Sentence[] = [];
  for (const w of shuffle(pool, seeded(day))) {
    if (seen.has(w.ex.fr)) continue;
    seen.add(w.ex.fr);
    out.push({ fr: w.ex.fr, de: w.ex.de });
    if (out.length >= n) break;
  }
  return out;
}

// ---------- Laut-Training ----------

export const FOCUS_LABEL: Record<SoundSession['focus'], string> = {
  nasal: 'Nasenlaute',
  vowel: 'Vokale',
  silent: 'Stumme Endungen',
  liaison: 'Bindung',
  consonant: 'Konsonanten',
};

/** Die letzte Sitzung mischt alle Schwerpunkte, auch wenn ihr Feld nur einen nennt. */
export function focusLabel(session: Pick<SoundSession, 'focus' | 'title'>): string {
  return /^wiederholung/i.test(session.title) ? 'Gemischt' : FOCUS_LABEL[session.focus];
}

/** Lautschrift für die Anzeige: „[∅]“ heißt stumm. */
export function ipaLabel(ipa: string): string {
  return ipa.replace(/\s+/g, ' ').trim() === '[∅]' ? 'stumm' : ipa;
}

export type Trial = { pair: number; target: 'a' | 'b'; /** wievielter Durchgang dieses Paars (0 bis 3) */ take: number };

/**
 * Jedes Wortpaar viermal, jedes Wort zweimal, gemischt; dasselbe Paar möglichst nicht direkt
 * hintereinander. Über `take` bekommt jeder Durchgang eines Paars eine andere Stimme.
 */
export function soundTrials(pairs: number, random: () => number = Math.random): Trial[] {
  const base: Trial[] = [];
  for (let p = 0; p < pairs; p++) {
    const order = random() < 0.5 ? (['a', 'b', 'a', 'b'] as const) : (['b', 'a', 'b', 'a'] as const);
    order.forEach((target, take) => base.push({ pair: p, target, take }));
  }
  let best = shuffle(base, random);
  for (let attempt = 0; attempt < 40; attempt++) {
    if (best.every((t, i) => i === 0 || best[i - 1].pair !== t.pair)) break;
    best = shuffle(base, random);
  }
  return best;
}

/** Stimme eines Durchgangs: Die Durchgänge eines Paars verteilen sich auf möglichst viele Stimmen. */
export function voiceIndex(trial: Pick<Trial, 'pair' | 'take'>, voices: number): number {
  return voices ? (trial.pair + trial.take) % voices : -1;
}
