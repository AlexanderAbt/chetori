/**
 * Claude über die Anthropic-API. Aktiv nur, wenn auf dem Server Zugangsdaten hinterlegt sind
 * (ANTHROPIC_API_KEY oder eine Anmeldung per `ant auth login`). Jeder Aufruf kostet Geld.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { AiError, type AiProvider, type Completion } from './provider';

export type AnthropicOptions = {
  model?: string;
  /** Denk-Aufwand; ohne Angabe gilt der Standard des Modells */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  client?: Anthropic;
};

export function anthropicProvider(options: AnthropicOptions = {}): AiProvider {
  const client = options.client ?? new Anthropic();
  const model = options.model ?? 'claude-opus-5-5';
  return {
    name: `anthropic (${model})`,
    async complete(input: Completion) {
      try {
        const response = await client.beta.messages.parse({
          model,
          max_tokens: 16000,
          // lehnt das Modell eine Anfrage ab, versucht die API es mit einem Ersatzmodell
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: input.system,
          messages: [{ role: 'user', content: input.user }],
          output_config: { format: betaZodOutputFormat(input.schema), ...(options.effort ? { effort: options.effort } : {}) },
        });
        if (response.stop_reason === 'refusal') throw new AiError('Das Sprachmodell hat die Anfrage abgelehnt.', 'refused');
        if (response.parsed_output != null) return response.parsed_output;
        // Format nicht eingehalten oder abgeschnitten: den Text prüft und beanstandet runAi
        return response.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
      } catch (err) {
        if (err instanceof AiError) throw err;
        if (err instanceof Anthropic.AuthenticationError) throw new AiError('Die Zugangsdaten für die Anthropic-API sind ungültig.', 'unavailable');
        if (err instanceof Anthropic.RateLimitError) throw new AiError('Die Anthropic-API ist gerade ausgelastet.', 'unavailable');
        if (err instanceof Anthropic.APIConnectionError) throw new AiError('Die Anthropic-API ist nicht erreichbar.', 'unavailable');
        if (err instanceof Anthropic.APIError) throw new AiError(`Fehler der Anthropic-API (${err.status}).`, 'unavailable');
        throw err;
      }
    },
  };
}
