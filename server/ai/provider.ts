/**
 * KI-Aufruf mit Prüfung: Jede Ausgabe des Sprachmodells wird gegen ein JSON-Schema geprüft.
 * Passt sie nicht, wird sie neu angefordert (mit dem Hinweis, was nicht gestimmt hat).
 */
import { z } from 'zod';
import { AI_SCHEMAS, type AiRequest, type AiResult } from '../../src/shared/api';
import { buildPrompt } from './prompts';

export type Completion = {
  system: string;
  user: string;
  /** das verlangte Format */
  schema: z.ZodType;
  kind: AiRequest['kind'];
};

export interface AiProvider {
  /** Name für die Statusanzeige, z. B. „anthropic“ */
  readonly name: string;
  /** Liefert die Antwort des Modells als Objekt oder als JSON-Text. */
  complete(input: Completion): Promise<unknown>;
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: 'invalid' | 'refused' | 'unavailable' = 'invalid',
  ) {
    super(message);
  }
}

/** JSON aus einer Modell-Antwort holen, auch wenn sie in ```json … ``` steht oder Text drumherum hat. */
export function extractJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
    throw new Error('Die Antwort ist kein JSON.');
  }
}

const describe = (error: z.ZodError) =>
  error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || 'Antwort'}: ${i.message}`)
    .join('; ');

/** Prüfungen über das Schema hinaus. Liefert einen Mangel als Text oder die bereinigte Antwort. */
function settle<K extends AiRequest['kind']>(request: Extract<AiRequest, { kind: K }>, data: AiResult<K>): { ok: AiResult<K> } | { problem: string } {
  const r = request as AiRequest;
  if (r.kind === 'mediation') {
    const d = data as AiResult<'mediation'>;
    if (d.covered.length !== r.points.length) return { problem: `covered muss genau ${r.points.length} Einträge haben, es sind ${d.covered.length}.` };
  }
  if (r.kind === 'chat') {
    const d = data as AiResult<'chat'>;
    const tasksDone = [...new Set(d.tasksDone)].filter((i) => i < r.tasks.length).sort((a, b) => a - b);
    return { ok: { ...d, tasksDone } as AiResult<K> };
  }
  if (r.kind === 'correct' || r.kind === 'exam') {
    // Fehler, deren Zitat gar nicht im Text steht, wären für die Anzeige nutzlos
    const d = data as AiResult<'correct'> | AiResult<'exam'>;
    const text = r.text.toLowerCase();
    const errors = d.errors.filter((e) => text.includes(e.quote.toLowerCase().trim()));
    return { ok: { ...d, errors } as AiResult<K> };
  }
  return { ok: data };
}

/**
 * Stellt die Anfrage und prüft die Antwort. Ungültige Antworten werden bis zu `retries`-mal neu
 * angefordert; danach gibt es einen Fehler statt einer halbgaren Antwort.
 */
export async function runAi<K extends AiRequest['kind']>(provider: AiProvider, request: Extract<AiRequest, { kind: K }>, retries = 2): Promise<AiResult<K>> {
  const schema = AI_SCHEMAS[request.kind] as unknown as z.ZodType<AiResult<K>>;
  const prompt = buildPrompt(request);
  let problem = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    const user = problem ? `${prompt.user}\n\nDeine letzte Antwort war ungültig (${problem}). Antworte noch einmal, genau im verlangten JSON-Format.` : prompt.user;
    const raw = await provider.complete({ system: prompt.system, user, schema, kind: request.kind });
    let value: unknown;
    try {
      value = extractJson(raw);
    } catch (err) {
      problem = err instanceof Error ? err.message : 'kein JSON';
      continue;
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      problem = describe(parsed.error);
      continue;
    }
    const settled = settle(request, parsed.data);
    if ('ok' in settled) return settled.ok;
    problem = settled.problem;
  }
  throw new AiError(`Das Sprachmodell hat ${retries + 1}-mal keine gültige Antwort geliefert: ${problem}`, 'invalid');
}
