/**
 * Schein-KI für Tests und zum Ausprobieren der Oberfläche ohne Sprachmodell (POLLY_AI=mock).
 * Die Antworten sind fest und haben das richtige Format, inhaltlich prüfen sie nichts.
 */
import type { AiResult } from '../../src/shared/api';
import type { AiProvider, Completion } from './provider';

const ANSWERS: { [K in Completion['kind']]: (input: Completion) => AiResult<K> } = {
  correct: (input) => {
    const text = /<text>\n([\s\S]*?)\n<\/text>/.exec(input.user)?.[1] ?? '';
    const first = text.split(/\s+/).filter(Boolean)[0] ?? 'Bonjour';
    return {
      corrected: text || 'Bonjour.',
      errors: [{ quote: first, fix: first, why: 'Schein-KI: Hier stünde die Erklärung zum wichtigsten Fehler.' }],
      comment: 'Schein-KI: Dein Text ist angekommen. Mit einem echten Sprachmodell steht hier die Rückmeldung.',
      newWords: [],
    };
  },
  chat: (input) => {
    const turns = (input.user.match(/^Lernender:/gm) ?? []).length;
    const tasks = (input.user.match(/^\d+\. /gm) ?? []).length;
    return {
      fr: turns === 0 ? 'Bonjour ! Comment puis-je vous aider ?' : `D'accord. Et ensuite ? (${turns})`,
      de: turns === 0 ? 'Guten Tag! Wie kann ich Ihnen helfen?' : `In Ordnung. Und dann? (${turns})`,
      tasksDone: Array.from({ length: Math.min(turns, tasks) }, (_, i) => i),
      end: tasks > 0 ? turns >= tasks + 1 : turns >= 4,
    };
  },
  feedback: () => ({ errors: [], newWords: [], comment: 'Schein-KI: Das Gespräch ist angekommen.' }),
  translation: () => ({ ok: true, why: '' }),
  synonym: () => ({ ok: false, why: 'Schein-KI: nicht geprüft.' }),
  mediation: (input) => ({ covered: (input.user.match(/^\d+\. /gm) ?? []).map(() => true), comment: 'Schein-KI: Alle Kernaussagen gelten als getroffen.', errors: [] }),
  exam: () => ({ points: 15, comment: 'Schein-KI: Feste Punktzahl, keine echte Bewertung.', errors: [] }),
};

export const mockProvider: AiProvider = {
  name: 'Schein-KI',
  async complete(input) {
    return ANSWERS[input.kind](input as never);
  },
};
