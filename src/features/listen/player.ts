/**
 * Abspielen von Texten: Zeile für Zeile mit Markierung der laufenden Zeile, Pause und Stopp,
 * eine einzelne Zeile, Tempo aus den Einstellungen. Beim Verlassen des Bildschirms ist Ruhe.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { frenchVoices, speak, speakLines, stopSpeaking, type VoiceInfo } from '@/src/services/speech';
import { updateSettings, useApp } from '@/src/state/store';

/** Hält die Sprachausgabe an, sobald der Bildschirm den Fokus verliert oder geschlossen wird. */
export function useStopOnLeave(): void {
  useFocusEffect(useCallback(() => () => stopSpeaking(), []));
}

/** Französische Stimmen des Geräts (leer, solange sie noch geladen werden). */
export function useVoices(): VoiceInfo[] {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  useEffect(() => {
    let alive = true;
    void frenchVoices().then((v) => alive && setVoices(v));
    return () => {
      alive = false;
    };
  }, []);
  return voices;
}

/** Stimme je Zeile: Bei Dialogen bekommt jeder Sprecher eine eigene, wenn das Gerät mehrere hat. */
export function lineVoices(lines: readonly { who?: string }[], voices: readonly VoiceInfo[]): (string | undefined)[] {
  if (voices.length < 2) return lines.map(() => undefined);
  const speakers: string[] = [];
  return lines.map((l) => {
    if (!l.who) return undefined;
    if (!speakers.includes(l.who)) speakers.push(l.who);
    return voices[speakers.indexOf(l.who) % voices.length].id;
  });
}

export type PlayerStatus = 'idle' | 'playing' | 'paused';

export type Player = {
  status: PlayerStatus;
  /** laufende oder angehaltene Zeile, -1 wenn keine */
  line: number;
  /** läuft gerade nur eine einzelne Zeile */
  single: boolean;
  rate: 0.75 | 1;
  /** alle Zeilen ab der angehaltenen Stelle (oder ab `from`) */
  playAll(from?: number): void;
  pause(): void;
  stop(): void;
  playLine(index: number): void;
  setRate(rate: 0.75 | 1): void;
};

export function usePlayer(texts: readonly string[], voices: readonly (string | undefined)[], onComplete?: () => void): Player {
  const rate = useApp((s) => s.settings.rate);
  const [status, setStatus] = useState<PlayerStatus>('idle');
  const [line, setLine] = useState(-1);
  const [single, setSingle] = useState(false);
  const cancel = useRef<(() => void) | null>(null);
  const resume = useRef(0);
  const complete = useRef(onComplete);
  complete.current = onComplete;

  // Bildschirm verlassen: Ruhe, und beim Zurückkommen steht der Spieler auf Pause an derselben Stelle
  useFocusEffect(
    useCallback(
      () => () => {
        cancel.current?.();
        cancel.current = null;
        stopSpeaking();
        setSingle(false);
        setStatus((s) => (s === 'playing' ? 'paused' : s));
      },
      [],
    ),
  );

  const run = (from: number, r: number) => {
    cancel.current?.();
    setSingle(false);
    setStatus('playing');
    cancel.current = speakLines(texts, {
      rate: r,
      voices,
      from,
      onLine: (i) => {
        if (i < 0) {
          cancel.current = null;
          resume.current = 0;
          setStatus('idle');
          setLine(-1);
          complete.current?.();
          return;
        }
        resume.current = i;
        setLine(i);
      },
    });
  };

  const playAll = (from?: number) => run(from ?? (status === 'paused' ? resume.current : 0), rate);

  const pause = () => {
    cancel.current?.();
    cancel.current = null;
    stopSpeaking();
    setSingle(false);
    setStatus('paused');
  };

  const stop = () => {
    cancel.current?.();
    cancel.current = null;
    stopSpeaking();
    resume.current = 0;
    setStatus('idle');
    setLine(-1);
    setSingle(false);
  };

  const playLine = (index: number) => {
    cancel.current?.();
    cancel.current = null;
    resume.current = index;
    setSingle(true);
    setStatus('playing');
    setLine(index);
    speak(texts[index], {
      rate,
      voice: voices[index],
      onDone: () => {
        setStatus('idle');
        setSingle(false);
        setLine(-1);
      },
    });
  };

  const setRate = (next: 0.75 | 1) => {
    updateSettings({ rate: next });
    // läuft gerade alles: an der aktuellen Zeile mit dem neuen Tempo weiter
    if (status === 'playing' && !single) run(resume.current, next);
  };

  return { status, line, single, rate, playAll, pause, stop, playLine, setRate };
}
