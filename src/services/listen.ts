/**
 * Spracherkennung des Geräts (iPhone, Chrome, Safari): wandelt gesprochenes Französisch in Text um.
 * Damit prüft die App, ob eine Aussprache verstanden wird, und nimmt gesprochene Antworten an.
 */
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';

export function canListen(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export type ListenOptions = {
  lang?: string;
  /** Wörter, die wahrscheinlich vorkommen (verbessert die Erkennung auf dem iPhone) */
  hints?: string[];
  /** läuft weiter, bis stop() gerufen wird (Monolog, freies Sprechen) */
  continuous?: boolean;
};

export type ListenState = {
  /** Mikrofon ist offen */
  listening: boolean;
  /** bisher erkannter Text (läuft mit) */
  partial: string;
  /** Ergebnis nach dem Ende: bester Text und weitere Lesarten */
  result: { text: string; alternatives: string[] } | null;
  /** Fehler in Klartext (kein Mikrofon, keine Erlaubnis …) */
  error: string | null;
  available: boolean;
  start(options?: ListenOptions): Promise<void>;
  stop(): void;
  reset(): void;
};

const ERRORS: Record<string, string> = {
  'not-allowed': 'Das Mikrofon ist nicht freigegeben. Erlaube es in den Einstellungen.',
  'service-not-allowed': 'Die Spracherkennung ist auf diesem Gerät nicht freigegeben.',
  'language-not-supported': 'Französisch wird von der Spracherkennung dieses Geräts nicht unterstützt.',
  'no-speech': 'Ich habe nichts gehört. Versuch es noch einmal.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Die Spracherkennung braucht gerade eine Internetverbindung.',
};

/** Spracherkennung als Hook: start(), stop(), dazu der mitlaufende Text und das Ergebnis. */
export function useListen(): ListenState {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [result, setResult] = useState<ListenState['result']>(null);
  const [error, setError] = useState<string | null>(null);
  const finals = useRef<string[]>([]);
  const last = useRef<{ text: string; alternatives: string[] }>({ text: '', alternatives: [] });
  const active = useRef(false);

  useEffect(() => {
    const subs = [
      ExpoSpeechRecognitionModule.addListener('start', () => active.current && setListening(true)),
      ExpoSpeechRecognitionModule.addListener('result', (event) => {
        if (!active.current) return;
        const texts = event.results.map((r) => r.transcript).filter(Boolean);
        if (texts.length === 0) return;
        if (event.isFinal) finals.current.push(texts[0]);
        const text = [...finals.current, ...(event.isFinal ? [] : [texts[0]])].join(' ').trim();
        last.current = { text, alternatives: finals.current.length <= 1 ? texts : [text] };
        setPartial(text);
      }),
      ExpoSpeechRecognitionModule.addListener('error', (event) => {
        if (!active.current) return;
        if (event.error !== 'aborted') setError(ERRORS[event.error] ?? 'Die Spracherkennung hat nicht geklappt.');
      }),
      ExpoSpeechRecognitionModule.addListener('end', () => {
        if (!active.current) return;
        active.current = false;
        setListening(false);
        if (last.current.text) setResult(last.current);
      }),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      if (active.current) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // schon beendet
        }
      }
    };
  }, []);

  const start = useCallback(async (options: ListenOptions = {}) => {
    setError(null);
    setResult(null);
    setPartial('');
    finals.current = [];
    last.current = { text: '', alternatives: [] };
    if (!canListen()) {
      setError('Dieses Gerät oder dieser Browser hat keine Spracherkennung. Du kannst stattdessen tippen.');
      return;
    }
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setError(ERRORS['not-allowed']);
        return;
      }
      active.current = true;
      ExpoSpeechRecognitionModule.start({
        lang: options.lang ?? 'fr-FR',
        interimResults: true,
        maxAlternatives: 3,
        continuous: options.continuous ?? false,
        contextualStrings: options.hints,
        addsPunctuation: true,
      });
    } catch {
      active.current = false;
      setError('Die Spracherkennung konnte nicht starten.');
    }
  }, []);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      // schon beendet
    }
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setPartial('');
    setError(null);
  }, []);

  return { listening, partial, result, error, available: canListen(), start, stop, reset };
}
