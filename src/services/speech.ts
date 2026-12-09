/**
 * Sprachausgabe. Gesprochen wird mit den französischen Stimmen des Geräts (iPhone, Mac, Browser).
 * Mehrere Stimmen im Wechsel helfen beim Laut-Training (verschiedene Sprecher).
 */
import * as Speech from 'expo-speech';

export type SpeakOptions = {
  /** 1 = normal, 0.75 = langsamer */
  rate?: number;
  /** Stimme aus frenchVoices() */
  voice?: string;
  lang?: string;
  onDone?: () => void;
};

export type VoiceInfo = { id: string; name: string; language: string };

let voices: VoiceInfo[] | null = null;

/** Französische Stimmen des Geräts, die besseren zuerst. */
export async function frenchVoices(): Promise<VoiceInfo[]> {
  if (voices && voices.length > 0) return voices;
  try {
    const all = await Speech.getAvailableVoicesAsync();
    const quality = (v: { quality?: string; name: string }) => (v.quality === 'Enhanced' || /premium|enhanced|natural/i.test(v.name) ? 0 : 1);
    voices = all
      .filter((v) => /^fr([-_]|$)/i.test(v.language))
      // die Spaß-Stimmen von macOS (Bells, Bubbles …) taugen nicht zum Lernen
      .filter((v) => !/eloquence|bells|bubbles|bad news|good news|organ|cellos|jester|whisper|wobble|zarvox|trinoids|boing|albert|bahh|superstar|junior|ralph|fred|kathy/i.test(`${v.identifier} ${v.name}`))
      .sort((a, b) => quality(a) - quality(b) || Number(!/fr[-_]FR/i.test(a.language)) - Number(!/fr[-_]FR/i.test(b.language)))
      .map((v) => ({ id: v.identifier, name: v.name, language: v.language }));
  } catch {
    voices = [];
  }
  return voices;
}

let current = 0;

/**
 * Stumm für automatische Prüfungen (Simulator): Die Sprachausgabe läuft dort über die
 * Lautsprecher des Rechners. Gesetzt aus dem Gerätespeicher (`dev:mute`).
 */
let muted = false;
export const setSpeechMuted = (value: boolean): void => {
  muted = value;
};

export function speak(text: string, options: SpeakOptions = {}): void {
  const token = ++current;
  if (muted) {
    // der Ablauf geht weiter, als wäre zu Ende gesprochen
    setTimeout(() => {
      if (token === current) options.onDone?.();
    }, 50);
    return;
  }
  void Speech.stop().then(() => {
    if (token !== current) return;
    Speech.speak(text.replace(/[«»]/g, ''), {
      language: options.lang ?? 'fr-FR',
      rate: options.rate ?? 1,
      voice: options.voice,
      onDone: () => {
        if (token === current) options.onDone?.();
      },
      onStopped: () => undefined,
      onError: () => {
        if (token === current) options.onDone?.();
      },
    });
  });
}

export function stopSpeaking(): void {
  current++;
  void Speech.stop();
}

/** Spricht mehrere Zeilen nacheinander; onLine meldet, welche gerade dran ist. Liefert eine Funktion zum Abbrechen. */
export function speakLines(lines: readonly string[], options: SpeakOptions & { onLine?: (index: number) => void; voices?: readonly (string | undefined)[]; from?: number } = {}): () => void {
  let stopped = false;
  const next = (i: number) => {
    if (stopped) return;
    if (i >= lines.length) {
      options.onLine?.(-1);
      options.onDone?.();
      return;
    }
    options.onLine?.(i);
    speak(lines[i], { ...options, voice: options.voices?.[i] ?? options.voice, onDone: () => next(i + 1) });
  };
  next(options.from ?? 0);
  return () => {
    stopped = true;
    stopSpeaking();
  };
}
