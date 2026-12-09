/**
 * KI-Aufrufe der App. Sie gehen an den eigenen Server (nie direkt an einen Anbieter, der Schlüssel
 * bleibt auf dem Server). Ist kein Server verbunden oder hat er kein Sprachmodell, liefert jede
 * Funktion null: Die Oberfläche fällt dann auf den Betrieb ohne KI zurück (Musterlösung zum
 * Vergleichen, vorgefertigte Antworten im Rollenspiel).
 */
import type { Roleplay } from '../content/schema';
import { stripAccents } from '../core/text';
import { AI_SCHEMAS, type AiRequest, type AiResult, type Health, type Turn } from '../shared/api';
import { useApp } from '../state/store';

export type { Turn } from '../shared/api';

export function serverOf(): { url: string; token: string } | null {
  const remote = useApp.getState().profile?.remote;
  return remote ? { url: remote.url.replace(/\/+$/, ''), token: remote.token } : null;
}

let health: { url: string; at: number; value: Health | null } | null = null;

/** Zustand des Servers (eine Minute gemerkt). */
export async function serverHealth(force = false): Promise<Health | null> {
  const server = serverOf();
  if (!server) return null;
  if (!force && health && health.url === server.url && Date.now() - health.at < 60_000) return health.value;
  let value: Health | null = null;
  try {
    const res = await fetch(`${server.url}/api/health`, { headers: { Authorization: `Bearer ${server.token}` } });
    if (res.ok) value = (await res.json()) as Health;
  } catch {
    value = null;
  }
  health = { url: server.url, at: Date.now(), value };
  return value;
}

/** Ist ein Sprachmodell erreichbar? */
export async function aiAvailable(): Promise<boolean> {
  return (await serverHealth())?.ai === true;
}

/** Ruft die KI. Liefert null, wenn keine verfügbar ist oder der Aufruf scheitert. */
export async function ai<K extends AiRequest['kind']>(request: Extract<AiRequest, { kind: K }>): Promise<AiResult<K> | null> {
  const server = serverOf();
  if (!server || !(await aiAvailable())) return null;
  try {
    const res = await fetch(`${server.url}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${server.token}` },
      body: JSON.stringify(request),
    });
    if (!res.ok) return null;
    const parsed = AI_SCHEMAS[request.kind].safeParse(await res.json());
    return parsed.success ? (parsed.data as AiResult<K>) : null;
  } catch {
    return null;
  }
}

// ---------- Betrieb ohne KI ----------

const plain = (text: string) => stripAccents(text.toLowerCase().replace(/[’ʼ`´]/g, "'"));

/** Welche Aufgaben eines Rollenspiels erledigt sind, erkannt an Stichwörtern in den eigenen Sätzen. */
export function tasksDoneByKeys(roleplay: Pick<Roleplay, 'taskKeys'>, history: readonly Turn[]): number[] {
  const mine = plain(history.filter((t) => t.who === 'me').map((t) => t.fr).join(' '));
  const done: number[] = [];
  roleplay.taskKeys.forEach((keys, i) => {
    if (keys.some((k) => mine.includes(plain(k)))) done.push(i);
  });
  return done;
}

/**
 * Nächste Antwort ohne Sprachmodell: die vorgefertigten Sätze der Reihe nach. Sind sie
 * aufgebraucht, ist das Gespräch zu Ende.
 */
export function scriptedTurn(script: readonly { fr: string; de: string }[], history: readonly Turn[]): { fr: string; de: string; end: boolean } {
  const said = history.filter((t) => t.who === 'me').length;
  const index = Math.min(Math.max(0, said - 1), script.length - 1);
  return { ...script[index], end: said >= script.length };
}
