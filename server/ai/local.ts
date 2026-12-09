/**
 * Sprachmodell über eine „Chat Completions“-Schnittstelle, wie sie lokale Programme anbieten
 * (z. B. Ollama auf diesem Mac: kostenlos, läuft ohne Internet). Die Adresse und das Modell
 * kommen aus der Konfiguration des Servers.
 */
import { z } from 'zod';
import { AiError, type AiProvider, type Completion } from './provider';

export type LocalOptions = { baseUrl: string; model: string; apiKey?: string; fetch?: typeof fetch };

export function localProvider(options: LocalOptions): AiProvider {
  const call = options.fetch ?? fetch;
  const url = `${options.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  return {
    name: `lokal (${options.model})`,
    async complete(input: Completion) {
      const format = JSON.stringify(z.toJSONSchema(input.schema));
      let res: Response;
      try {
        res = await call(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}) },
          body: JSON.stringify({
            model: options.model,
            temperature: 0.3,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: `${input.system}\n\nAntworte ausschließlich mit einem JSON-Objekt nach diesem JSON-Schema, ohne Text davor oder danach:\n${format}` },
              { role: 'user', content: input.user },
            ],
          }),
        });
      } catch {
        throw new AiError('Das lokale Sprachmodell ist nicht erreichbar.', 'unavailable');
      }
      if (!res.ok) throw new AiError(`Das lokale Sprachmodell meldet einen Fehler (${res.status}).`, 'unavailable');
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return body.choices?.[0]?.message?.content ?? '';
    },
  };
}
