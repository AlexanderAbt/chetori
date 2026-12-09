/**
 * Die Aufgaben des Bereichs nach Übungsart, mit Titel, Niveau, Ziel-Route und der Frage,
 * ob sie schon gemacht wurden.
 */
import { SPEAKWRITE, UNIT_BY_ID } from '@/src/content/pack';
import type { Level } from '@/src/content/schema';
import type { Conversation, Writing } from '@/src/core/types';
import type { Activity } from '@/src/data/repo';
import type { IconName } from '@/src/ui';
import { levelIndex } from './shared';

export type Kind = 'minidialog' | 'roleplay' | 'monolog' | 'writing' | 'mediation' | 'debate';

export type Item = { id: string; kind: Kind; level: Level; title: string; sub: string; route: string };

export const KINDS: { kind: Kind; title: string; icon: IconName; text: string }[] = [
  { kind: 'minidialog', title: 'Mini-Dialoge', icon: 'people', text: 'Kurze Dialoge auswendig lernen, in drei Stufen' },
  { kind: 'roleplay', title: 'Rollenspiele', icon: 'chat', text: 'Eine Szene mit Aufgaben, die App spielt die andere Rolle' },
  { kind: 'monolog', title: 'Monolog dreimal', icon: 'clock', text: 'Dasselbe Thema dreimal erzählen, jedes Mal mit weniger Zeit' },
  { kind: 'writing', title: 'Texte schreiben', icon: 'pen', text: 'Kurze Texte wie im DELF, mit Musterlösung oder Korrektur' },
  { kind: 'mediation', title: 'Zusammenfassen', icon: 'book', text: 'Einen Text in der anderen Sprache zusammenfassen' },
  { kind: 'debate', title: 'Debatten', icon: 'people', text: 'Eine Meinung gegen Einwände verteidigen' },
];

const cut = (text: string, n = 90) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);
/** erster Satz einer Szene, für die Unterzeile */
const first = (text: string) => cut(text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text, 110);

export const ITEMS: Record<Kind, Item[]> = {
  minidialog: SPEAKWRITE.miniDialogs.map((d) => ({ id: d.id, kind: 'minidialog', level: d.level, title: d.title, sub: first(d.scene), route: `/minidialog?id=${d.id}` })),
  roleplay: SPEAKWRITE.roleplays.map((r) => ({ id: r.id, kind: 'roleplay', level: r.level, title: r.title, sub: first(r.scene), route: `/rollenspiel?id=${r.id}` })),
  monolog: SPEAKWRITE.monologs.map((m) => ({ id: m.id, kind: 'monolog', level: m.level, title: cut(m.topic.split(':')[0], 60), sub: cut(m.topic.split(':').slice(1).join(':').trim() || m.prompts[0]), route: `/monolog?id=${m.id}` })),
  writing: SPEAKWRITE.writing.map((w) => ({ id: w.id, kind: 'writing', level: w.level, title: w.title, sub: `mindestens ${w.minWords} Wörter`, route: `/schreiben?id=${w.id}` })),
  mediation: SPEAKWRITE.mediation.map((m) => ({ id: m.id, kind: 'mediation', level: m.level, title: m.title, sub: m.direction === 'fr-de' ? 'Französisch → Deutsch' : 'Deutsch → Französisch', route: `/mediation?id=${m.id}` })),
  debate: SPEAKWRITE.debates.map((d) => ({ id: d.id, kind: 'debate', level: d.level, title: cut(d.thesis.de, 80), sub: cut(d.thesis.fr, 90), route: `/debatte?id=${d.id}` })),
};

const ALL = new Map(Object.values(ITEMS).flatMap((list) => list.map((i) => [i.id, i] as const)));

export function itemOf(id: string): Item | undefined {
  return ALL.get(id);
}

/** IDs der Aufgaben, die schon einmal gemacht wurden. */
export function doneIds(conversations: readonly Conversation[], writings: readonly Writing[], activities: readonly Activity[]): Set<string> {
  const done = new Set<string>();
  for (const c of conversations) done.add(c.scenarioId);
  for (const w of writings) done.add(w.taskId);
  for (const a of activities) if (a.kind === 'minidialog' || a.kind === 'monolog' || a.kind === 'mediation') done.add(a.refId);
  return done;
}

/**
 * Reihenfolge der Übersicht: zuerst Offenes auf dem eigenen Niveau, dann Offenes darunter,
 * dann Erledigtes, zuletzt Höheres („später“).
 */
export function ordered(items: readonly Item[], work: Level, done: ReadonlySet<string>): Item[] {
  const group = (i: Item) => {
    const d = levelIndex(i.level) - levelIndex(work);
    if (d > 0) return 3 + d;
    if (done.has(i.id)) return 2;
    return d === 0 ? 0 : 1;
  };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => group(a.item) - group(b.item) || levelIndex(b.item.level) - levelIndex(a.item.level) || a.index - b.index)
    .map((x) => x.item);
}

/** Titel für den Verlauf. */
export function titleOf(kind: Conversation['kind'] | 'writing', scenarioId: string): string {
  if (kind === 'free') return `Freies Gespräch: ${scenarioId}`;
  // Text aus dem Schritt „Anwenden“ einer Einheit
  if (scenarioId.startsWith('unit-')) return `Einheit: ${UNIT_BY_ID.get(scenarioId.slice(5))?.title ?? scenarioId.slice(5)}`;
  return itemOf(scenarioId)?.title ?? scenarioId;
}

export const KIND_LABEL: Record<Conversation['kind'] | 'writing' | 'mediation', string> = {
  roleplay: 'Rollenspiel',
  free: 'Freies Gespräch',
  debate: 'Debatte',
  minidialog: 'Mini-Dialog',
  monolog: 'Monolog',
  writing: 'Text',
  mediation: 'Zusammenfassung',
};
