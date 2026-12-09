import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '@/server/app';
import { mockProvider } from '@/server/ai/mock';
import { AiError, extractJson, runAi, type AiProvider, type Completion } from '@/server/ai/provider';
import { buildPrompt } from '@/server/ai/prompts';
import { connectCode, providerOf } from '@/server/config';
import { openStore, PAGE, type Store } from '@/server/store';
import type { PartnerSummary } from '@/src/core/types';
import { AI_SCHEMAS, type AiRequest, type SyncResponse, type SyncRow } from '@/src/shared/api';

const row = (id: string, updated: number, data: unknown = { id }, coll = 'cards', deleted: 0 | 1 = 0): SyncRow => ({ coll, id, data, updated, deleted });

/** Sprachmodell, das der Reihe nach die vorgegebenen Antworten liefert. */
function scripted(answers: unknown[]): AiProvider & { calls: Completion[] } {
  const calls: Completion[] = [];
  return {
    name: 'Test',
    calls,
    async complete(input) {
      calls.push(input);
      const next = answers[Math.min(calls.length - 1, answers.length - 1)];
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

const CORRECT: Extract<AiRequest, { kind: 'correct' }> = { kind: 'correct', level: 'A1', task: 'Stell dich vor.', text: 'Je suis allemand. Je habite à Berlin.' };
const GOOD = { corrected: "Je suis allemand. J'habite à Berlin.", errors: [{ quote: 'Je habite', fix: "J'habite", why: 'Vor Vokal wird je zu j’.' }], comment: 'Gut gemacht.', newWords: [] };

describe('Server: Anmeldung und Abgleich', () => {
  let store: Store;
  let alex: { id: string; token: string };
  let leon: { id: string; token: string };
  let app: ReturnType<typeof createApp>;
  const call = (path: string, token: string | null, init: { method?: string; body?: unknown } = {}) =>
    app.request(path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  const sync = async (token: string, since: number, rows: SyncRow[] = []) => (await (await call('/api/sync', token, { body: { since, rows } })).json()) as SyncResponse;

  beforeEach(() => {
    store = openStore();
    alex = store.addUser('Alex');
    leon = store.addUser('Leon');
    app = createApp({ store, ai: null });
  });

  it('lässt nur angelegte Konten hinein', async () => {
    expect((await call('/api/health', null)).status).toBe(401);
    expect((await call('/api/health', 'falsch')).status).toBe(401);
    const res = await call('/api/health', alex.token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, name: 'polly', ai: false, provider: 'keine', user: 'Alex' });
    expect((await call('/api/sync', null, { body: { since: 0, rows: [] } })).status).toBe(401);
  });

  it('ein neuer Schlüssel ersetzt den alten, ein gelöschtes Konto kommt nicht mehr hinein', async () => {
    const token = store.renewToken(alex.id)!;
    expect((await call('/api/health', alex.token)).status).toBe(401);
    expect((await call('/api/health', token)).status).toBe(200);
    store.removeUser(leon.id);
    expect((await call('/api/health', leon.token)).status).toBe(401);
  });

  it('überträgt Änderungen von einem Gerät zum anderen', async () => {
    // Handy schickt zwei Karten
    const phone = await sync(alex.token, 0, [row('c1', 100), row('c2', 100)]);
    expect(phone.rows).toEqual([]);
    expect(phone.seq).toBe(2);
    // Laptop holt alles ab
    const laptop = await sync(alex.token, 0);
    expect(laptop.rows.map((r) => r.id)).toEqual(['c1', 'c2']);
    expect(laptop.seq).toBe(2);
    // Laptop ändert c1, Handy bekommt nur diese Änderung
    await sync(alex.token, laptop.seq, [row('c1', 200, { id: 'c1', stage: 3 })]);
    const again = await sync(alex.token, phone.seq);
    expect(again.rows).toEqual([{ ...row('c1', 200, { id: 'c1', stage: 3 }), seq: 3 }]);
    expect((await sync(alex.token, again.seq)).rows).toEqual([]);
  });

  it('der spätere Stand gewinnt; ein veralteter Stand bekommt den des Servers zurück', async () => {
    await sync(alex.token, 0, [row('c1', 200, { id: 'c1', v: 'neu' })]);
    const late = await sync(alex.token, 1, [row('c1', 150, { id: 'c1', v: 'alt' })]);
    expect(late.rows).toEqual([{ ...row('c1', 200, { id: 'c1', v: 'neu' }), seq: 1 }]);
    expect((await sync(alex.token, 0)).rows[0].data).toEqual({ id: 'c1', v: 'neu' });
    // gleicher Zeitstempel: nichts zu tun, nichts kommt zurück
    expect((await sync(alex.token, 1, [row('c1', 200, { id: 'c1', v: 'neu' })])).rows).toEqual([]);
  });

  it('trägt Löschungen weiter', async () => {
    await sync(alex.token, 0, [row('l1', 100, { id: 'l1', name: 'Urlaub' }, 'lists')]);
    await sync(alex.token, 1, [row('l1', 300, { id: 'l1' }, 'lists', 1)]);
    const other = await sync(alex.token, 0);
    expect(other.rows).toEqual([{ ...row('l1', 300, { id: 'l1' }, 'lists', 1), seq: 2 }]);
  });

  it('liefert große Stände in Runden', async () => {
    const many = Array.from({ length: PAGE + 250 }, (_, i) => row(`r${i}`, 100 + i, { id: `r${i}` }, 'reviews'));
    await sync(alex.token, 0, many.slice(0, 800));
    await sync(alex.token, 0, many.slice(800));
    const first = await sync(alex.token, 0);
    expect(first.rows).toHaveLength(PAGE);
    expect(first.more).toBe(true);
    const second = await sync(alex.token, first.seq);
    expect(second.rows).toHaveLength(250);
    expect(second.more).toBe(false);
    expect(new Set([...first.rows, ...second.rows].map((r) => r.id)).size).toBe(PAGE + 250);
  });

  it('trennt die Lernstände der Konten', async () => {
    await sync(alex.token, 0, [row('c1', 100, { id: 'c1', geheim: true })]);
    expect((await sync(leon.token, 0)).rows).toEqual([]);
    await sync(leon.token, 0, [row('c1', 50, { id: 'c1', von: 'Leon' })]);
    expect((await sync(alex.token, 0)).rows[0].data).toEqual({ id: 'c1', geheim: true });
    expect((await sync(leon.token, 0)).rows[0].data).toEqual({ id: 'c1', von: 'Leon' });
  });

  it('weist ungültige Anfragen ab', async () => {
    expect((await call('/api/sync', alex.token, { body: { since: -1, rows: [] } })).status).toBe(400);
    expect((await call('/api/sync', alex.token, { body: { since: 0, rows: [{ coll: 'cards' }] } })).status).toBe(400);
    expect((await call('/api/nichts', alex.token)).status).toBe(404);
  });

  it('Partner-Übersicht: jeder sieht Serie und Fortschritt des anderen, sonst nichts', async () => {
    const summary: PartnerSummary = {
      userId: 'egal',
      name: 'egal',
      streak: 12,
      knownWords: 340,
      secureWords: 120,
      topicsDone: 4,
      level: 'A1 in Arbeit',
      coverage: [{ level: 'A1', percent: 71 }],
      weekSeconds: 5400,
      weekSpeakSeconds: 600,
      todayGoalMet: true,
      updatedAt: 1,
    };
    expect((await call('/api/summary', alex.token, { method: 'PUT', body: summary })).status).toBe(200);
    expect((await call('/api/summary', alex.token, { method: 'PUT', body: { ...summary, streak: 'viel' } })).status).toBe(400);
    await sync(alex.token, 0, [row('c1', 100, { id: 'c1', lapses: 9 })]);
    const seen = (await (await call('/api/partners', leon.token)).json()) as { partners: PartnerSummary[] };
    // Name und Konto kommen vom Server, nicht aus der hochgeladenen Übersicht
    expect(seen.partners).toEqual([{ ...summary, userId: alex.id, name: 'Alex' }]);
    expect(JSON.stringify(seen)).not.toContain('lapses');
    expect(((await (await call('/api/partners', alex.token)).json()) as { partners: PartnerSummary[] }).partners).toEqual([]);
  });
});

describe('Server: KI mit Schema-Prüfung', () => {
  it('nimmt eine gültige Antwort an, auch als JSON-Text in einem Code-Block', async () => {
    expect(await runAi(scripted([GOOD]), CORRECT)).toEqual(GOOD);
    expect(await runAi(scripted(['```json\n' + JSON.stringify(GOOD) + '\n```']), CORRECT)).toEqual(GOOD);
    expect(extractJson('Hier ist es: {"ok": true, "why": ""} Fertig.')).toEqual({ ok: true, why: '' });
  });

  it('fordert bei ungültigem JSON oder falschem Format neu an und sagt, was nicht gestimmt hat', async () => {
    const provider = scripted(['kein json', { corrected: 'x', errors: 'keine' }, GOOD]);
    expect(await runAi(provider, CORRECT)).toEqual(GOOD);
    expect(provider.calls).toHaveLength(3);
    expect(provider.calls[0].user).not.toContain('ungültig');
    expect(provider.calls[1].user).toContain('Deine letzte Antwort war ungültig');
    expect(provider.calls[2].user).toContain('errors');
  });

  it('gibt nach drei ungültigen Antworten auf, statt Halbgares zu liefern', async () => {
    const provider = scripted([{ falsch: true }]);
    await expect(runAi(provider, CORRECT)).rejects.toBeInstanceOf(AiError);
    expect(provider.calls).toHaveLength(3);
  });

  it('Fehler, deren Zitat nicht im Text steht, werden verworfen', async () => {
    const answer = { ...GOOD, errors: [...GOOD.errors, { quote: 'steht nirgends', fix: 'x', why: 'y' }] };
    expect((await runAi(scripted([answer]), CORRECT)).errors).toEqual(GOOD.errors);
  });

  it('Zusammenfassung: je Kernaussage genau ein Wert, sonst neu anfordern', async () => {
    const request: AiRequest = { kind: 'mediation', level: 'B1', direction: 'fr-de', source: 'Un texte.', points: ['a', 'b', 'c'], summary: 'Eine Zusammenfassung.' };
    const provider = scripted([{ covered: [true], comment: 'ok', errors: [] }, { covered: [true, false, true], comment: 'ok', errors: [] }]);
    expect((await runAi(provider, request)).covered).toEqual([true, false, true]);
    expect(provider.calls[1].user).toContain('genau 3');
  });

  it('Gespräch: erledigte Aufgaben nur im gültigen Bereich, ohne Doppelte', async () => {
    const request: AiRequest = { kind: 'chat', level: 'A2', mode: 'roleplay', role: 'Tu es serveur.', tasks: ['Bestell einen Kaffee.', 'Frag nach dem Preis.'], history: [{ who: 'ai', fr: 'Bonjour !' }, { who: 'me', fr: 'Un café.' }] };
    const turn = await runAi(scripted([{ fr: 'Voilà.', de: 'Bitte.', tasksDone: [1, 0, 0, 7] }]), request);
    expect(turn).toEqual({ fr: 'Voilà.', de: 'Bitte.', tasksDone: [0, 1], end: false });
    const prompt = buildPrompt(request);
    expect(prompt.system).toContain('Tu es serveur.');
    expect(prompt.user).toContain('0. Bestell einen Kaffee.');
    expect(prompt.user).toContain('Lernender: Un café.');
  });

  it('die Schein-KI liefert für jede Art eine gültige Antwort', async () => {
    const requests: AiRequest[] = [
      CORRECT,
      { kind: 'chat', level: 'A1', mode: 'roleplay', role: 'r', tasks: ['a'], history: [] },
      { kind: 'feedback', level: 'A1', history: [{ who: 'me', fr: 'Bonjour.' }] },
      { kind: 'translation', de: 'Hallo', solutions: ['Bonjour'], given: 'Salut' },
      { kind: 'synonym', de: 'Auto', expected: 'la voiture', given: "l'auto" },
      { kind: 'mediation', level: 'B1', direction: 'de-fr', source: 'Ein Text.', points: ['a', 'b'], summary: 'Un résumé.' },
      { kind: 'exam', level: 'A2', part: 'writing', task: 'Schreib eine Mail.', text: 'Bonjour, je vous écris.' },
    ];
    for (const request of requests) {
      const result = await runAi(mockProvider, request as never, 0);
      expect(AI_SCHEMAS[request.kind].safeParse(result).success).toBe(true);
    }
  });

  it('jedes Antwort-Schema lässt sich als JSON-Schema an ein Sprachmodell geben', () => {
    for (const schema of Object.values(AI_SCHEMAS)) {
      expect(z.toJSONSchema(schema)).toMatchObject({ type: 'object' });
      expect(() => betaZodOutputFormat(schema)).not.toThrow();
    }
  });

  it('über die Schnittstelle: 503 ohne Sprachmodell, 400 bei ungültiger Anfrage, 429 über der Tagesgrenze', async () => {
    const store = openStore();
    const alex = store.addUser('Alex');
    const post = (app: ReturnType<typeof createApp>, body: unknown) => app.request('/api/ai', { method: 'POST', headers: { Authorization: `Bearer ${alex.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect((await post(createApp({ store, ai: null }), CORRECT)).status).toBe(503);
    const app = createApp({ store, ai: scripted([GOOD]), dailyAiCalls: 2 });
    expect((await post(app, { kind: 'correct', text: 'x' })).status).toBe(400);
    expect((await post(app, { ...CORRECT, text: 'x'.repeat(7000) })).status).toBe(400);
    const ok = await post(app, CORRECT);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual(GOOD);
    expect((await post(app, CORRECT)).status).toBe(200);
    expect((await post(app, CORRECT)).status).toBe(429);
    const broken = createApp({ store: openStore(), ai: scripted([{ falsch: 1 }]) });
    const other = openStore();
    const leon = other.addUser('Leon');
    const res = await createApp({ store: other, ai: scripted([{ falsch: 1 }]) }).request('/api/ai', { method: 'POST', headers: { Authorization: `Bearer ${leon.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(CORRECT) });
    expect(res.status).toBe(502);
    expect(broken).toBeDefined();
  });
});

describe('Server: Einstellungen', () => {
  it('die KI ist aus, solange sie nicht ausdrücklich eingeschaltet wird', () => {
    expect(providerOf({})).toBeNull();
    expect(providerOf({ ANTHROPIC_API_KEY: 'sk-test' })).toBeNull();
    expect(providerOf({ POLLY_AI: 'mock' })?.name).toBe('Schein-KI');
    expect(providerOf({ POLLY_AI: 'local', POLLY_AI_MODEL: 'gemma' })?.name).toBe('lokal (gemma)');
    expect(() => providerOf({ POLLY_AI: 'local' })).toThrow();
    expect(() => providerOf({ POLLY_AI: 'irgendwas' })).toThrow();
  });

  it('der Verbindungscode enthält Adresse und Schlüssel', () => {
    const code = connectCode('http://mac.local:8787', 'abc');
    expect(code.startsWith('polly1.')).toBe(true);
    expect(JSON.parse(Buffer.from(code.slice(7), 'base64url').toString())).toEqual({ u: 'http://mac.local:8787', t: 'abc' });
  });
});
