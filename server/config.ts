/**
 * Einstellungen des Servers aus der Umgebung. Eine Datei `data/server/polly.env` wird, wenn es
 * sie gibt, vorher eingelesen (Zeilen der Form NAME=Wert).
 *
 *   POLLY_PORT        Port, Standard 8787
 *   POLLY_DB          SQLite-Datei, Standard data/server/polly.db
 *   POLLY_WEB         Ordner mit dem Web-Build, Standard dist
 *   POLLY_PUBLIC_URL  Adresse, unter der die Geräte den Server erreichen (für den Verbindungscode)
 *   POLLY_AI          off (Standard) | anthropic | local | mock
 *   POLLY_AI_MODEL    Modell; bei anthropic Standard claude-opus-5-5, bei local Pflicht
 *   POLLY_AI_URL      bei local: Adresse der Schnittstelle, Standard http://localhost:11434/v1 (Ollama)
 *   POLLY_AI_KEY      bei local: Schlüssel, falls die Schnittstelle einen verlangt
 *   POLLY_AI_EFFORT   bei anthropic: low | medium | high | xhigh | max
 *   POLLY_AI_DAILY    KI-Aufrufe je Konto und Tag, Standard 300
 *
 * Die KI ist ausdrücklich ausgeschaltet, solange POLLY_AI nicht gesetzt ist: Ein vorhandener
 * ANTHROPIC_API_KEY allein löst keine kostenpflichtigen Aufrufe aus.
 */
import { existsSync } from 'node:fs';
import { hostname } from 'node:os';
import { anthropicProvider } from './ai/anthropic';
import { localProvider } from './ai/local';
import { mockProvider } from './ai/mock';
import type { AiProvider } from './ai/provider';

export type Config = { port: number; db: string; web: string; publicUrl: string; ai: AiProvider | null; dailyAiCalls: number };

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env = process.env): Config {
  const file = 'data/server/polly.env';
  if (env === process.env && existsSync(file)) process.loadEnvFile(file);
  const port = Number(env.POLLY_PORT ?? 8787);
  return {
    port,
    db: env.POLLY_DB ?? 'data/server/polly.db',
    web: env.POLLY_WEB ?? 'dist',
    publicUrl: (env.POLLY_PUBLIC_URL ?? `http://${hostname()}:${port}`).replace(/\/+$/, ''),
    ai: providerOf(env),
    dailyAiCalls: Number(env.POLLY_AI_DAILY ?? 300),
  };
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

export function providerOf(env: Env): AiProvider | null {
  const kind = (env.POLLY_AI ?? 'off').toLowerCase();
  if (kind === 'anthropic') {
    const effort = EFFORTS.find((e) => e === env.POLLY_AI_EFFORT);
    return anthropicProvider({ model: env.POLLY_AI_MODEL || undefined, effort });
  }
  if (kind === 'local') {
    if (!env.POLLY_AI_MODEL) throw new Error('POLLY_AI=local braucht POLLY_AI_MODEL (Name des Modells).');
    return localProvider({ baseUrl: env.POLLY_AI_URL ?? 'http://localhost:11434/v1', model: env.POLLY_AI_MODEL, apiKey: env.POLLY_AI_KEY || undefined });
  }
  if (kind === 'mock') return mockProvider;
  if (kind === 'off' || kind === '') return null;
  throw new Error(`Unbekannter Wert für POLLY_AI: ${kind}`);
}

/** Verbindungscode: Adresse und Schlüssel in einem Stück zum Einfügen in der App. */
export function connectCode(url: string, token: string): string {
  return `polly1.${Buffer.from(JSON.stringify({ u: url, t: token })).toString('base64url')}`;
}
