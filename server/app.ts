/**
 * Der Server von Polly: Abgleich des Lernstands zwischen den Geräten, Partner-Übersicht und
 * KI-Aufrufe. Läuft auf einem eigenen Rechner (z. B. dem Mac, der immer an ist). Nur die
 * angelegten Konten kommen hinein; jedes Konto sieht ausschließlich den eigenen Lernstand
 * und von den anderen nur die Übersicht (Serie und Fortschritt, keine Fehler, keine Karten).
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { AiRequestSchema, PartnerSummarySchema, SyncRequestSchema, type Health } from '../src/shared/api';
import { AiError, runAi, type AiProvider } from './ai/provider';
import type { Store, User } from './store';

export type AppOptions = {
  store: Store;
  /** Sprachmodell oder null, wenn keins eingerichtet ist */
  ai: AiProvider | null;
  /** KI-Aufrufe je Konto und Tag (Schutz vor versehentlich hohen Kosten) */
  dailyAiCalls?: number;
  /** Ordner mit dem Web-Build der App, der mit ausgeliefert wird */
  webRoot?: string;
};

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};

export function createApp(options: AppOptions) {
  const { store, ai } = options;
  const dailyAiCalls = options.dailyAiCalls ?? 300;
  const app = new Hono<{ Variables: { user: User } }>();

  app.use('/api/*', cors({ origin: '*', allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['GET', 'POST', 'PUT', 'OPTIONS'], maxAge: 86400 }));
  app.use('/api/*', bodyLimit({ maxSize: 12 * 1024 * 1024, onError: (c) => c.json({ error: 'Die Anfrage ist zu groß.' }, 413) }));

  // Anmeldung: jedes Konto hat einen eigenen Schlüssel
  app.use('/api/*', async (c, next) => {
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const user = token ? store.userByToken(token) : undefined;
    if (!user) return c.json({ error: 'Nicht angemeldet.' }, 401);
    c.set('user', user);
    await next();
  });

  app.get('/api/health', (c) => {
    const health: Health = { ok: true, name: 'polly', ai: ai !== null, provider: ai?.name ?? 'keine', user: c.get('user').name };
    return c.json(health);
  });

  app.post('/api/sync', async (c) => {
    const parsed = SyncRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Ungültige Anfrage.' }, 400);
    return c.json(store.sync(c.get('user').id, parsed.data.since, parsed.data.rows));
  });

  app.put('/api/summary', async (c) => {
    const parsed = PartnerSummarySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Ungültige Anfrage.' }, 400);
    store.putSummary(c.get('user').id, parsed.data);
    return c.json({ ok: true });
  });

  app.get('/api/partners', (c) => c.json({ partners: store.partners(c.get('user').id) }));

  app.post('/api/ai', async (c) => {
    if (!ai) return c.json({ error: 'Auf diesem Server ist kein Sprachmodell eingerichtet.' }, 503);
    const parsed = AiRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Ungültige Anfrage.' }, 400);
    const user = c.get('user');
    if (store.aiCallsSince(user.id, Date.now() - 86_400_000) >= dailyAiCalls) return c.json({ error: 'Die Tagesgrenze für KI-Aufrufe ist erreicht.' }, 429);
    store.logAi(user.id, parsed.data.kind);
    try {
      return c.json(await runAi(ai, parsed.data));
    } catch (err) {
      if (err instanceof AiError) return c.json({ error: err.message }, err.code === 'unavailable' ? 503 : 502);
      console.error('KI-Aufruf fehlgeschlagen', err);
      return c.json({ error: 'Der KI-Aufruf ist fehlgeschlagen.' }, 502);
    }
  });

  app.all('/api/*', (c) => c.json({ error: 'Unbekannte Adresse.' }, 404));

  // Web-Build der App mit ausliefern: alle Routen der App führen auf index.html
  const root = options.webRoot ? resolve(options.webRoot) : null;
  if (root && existsSync(join(root, 'index.html'))) {
    app.get('*', (c) => {
      const path = normalize(decodeURIComponent(new URL(c.req.url).pathname));
      let file = join(root, path);
      if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
      const index = file.endsWith('index.html');
      return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
        headers: { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': index ? 'no-cache' : 'public, max-age=31536000, immutable' },
      });
    });
  }

  return app;
}
