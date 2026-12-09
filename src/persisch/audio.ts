/**
 * Wiedergabe der Persisch-Aufnahmen (ElevenLabs v3, einmalig erzeugt, liegen in `audio/`).
 * Die Dateien sind in die App gebündelt (`audioFiles.ts`), laufen also auch ohne Netz.
 * Gesucht wird nach Stimme und persischer Schrift; fehlt die Stimme, tut es auch die andere.
 */
import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';
import INDEX from '../../audio/index.json';
import { AUDIO_FILES } from './audioFiles';

type Index = { items: Record<string, string> };

const items = (INDEX as Index).items ?? {};
const byFa = new Map<string, string>();
for (const [k, file] of Object.entries(items)) {
  const fa = k.slice(k.indexOf('|') + 1);
  if (!byFa.has(fa)) byFa.set(fa, file);
}

/** Dateiname der Aufnahme oder null. */
export function file(fa: string, voice: string): string | null {
  const f = items[`${voice}|${fa}`] || byFa.get(fa) || null;
  return f && AUDIO_FILES[f] !== undefined ? f : null;
}
export const has = (fa: string, voice: string): boolean => !!file(fa, voice);
export const stats = (): { files: number } => ({ files: new Set(Object.values(items).filter((f) => AUDIO_FILES[f] !== undefined)).size });

export type PlayResult = { ok: boolean; missing?: boolean; interrupted?: boolean; duration: number };

/**
 * Stumm für automatische Prüfungen (wie die Sprachausgabe, `dev:mute`): Abläufe gehen weiter,
 * als wäre die Aufnahme kurz gelaufen.
 */
let muted = false;
export const setAudioMuted = (value: boolean): void => {
  muted = value;
};

let player: AudioPlayer | null = null;
let pending: ((r: PlayResult) => void) | null = null;
/** lädt die Datei nicht (kaputt, gesperrt): nicht ewig warten */
let loadTimer: ReturnType<typeof setTimeout> | null = null;
/** Sicherheitsnetz, falls das Ende nicht gemeldet wird */
let endTimer: ReturnType<typeof setTimeout> | null = null;

function clearTimers(): void {
  if (loadTimer) clearTimeout(loadTimer);
  if (endTimer) clearTimeout(endTimer);
  loadTimer = null;
  endTimer = null;
}

function settle(r: PlayResult): void {
  clearTimers();
  const p = pending;
  pending = null;
  p?.(r);
}

function getPlayer(): AudioPlayer {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 100 });
  player.addListener('playbackStatusUpdate', (s: AudioStatus) => {
    if (!pending) return;
    if (s.didJustFinish) {
      settle({ ok: true, duration: s.duration || 0 });
      return;
    }
    if (s.isLoaded && s.duration > 0 && !endTimer) {
      if (loadTimer) clearTimeout(loadTimer);
      loadTimer = null;
      const me = pending;
      const ms = (s.duration / Math.max(0.5, s.playbackRate || 1)) * 1000 + 1500;
      endTimer = setTimeout(() => {
        if (pending === me) settle({ ok: true, duration: s.duration });
      }, ms);
    }
  });
  return player;
}

export function stop(): void {
  try {
    player?.pause();
  } catch {
    // schon gestoppt
  }
  if (pending) settle({ ok: false, interrupted: true, duration: 0 });
}

/** Spielt eine Aufnahme. Das Versprechen löst nach dem Ende auf (`ok`, Dauer in Sekunden). */
export function play(fa: string, voice: string, { rate = 1 }: { rate?: number } = {}): Promise<PlayResult> {
  const f = file(fa, voice);
  stop();
  if (!f) return Promise.resolve({ ok: false, missing: true, duration: 0 });
  return new Promise((resolve) => {
    pending = resolve;
    if (muted) {
      const me = resolve;
      setTimeout(() => {
        if (pending === me) settle({ ok: true, duration: 0.3 });
      }, 300);
      return;
    }
    try {
      const p = getPlayer();
      p.replace(AUDIO_FILES[f]);
      p.setPlaybackRate(rate, 'high');
      p.play();
      const me = resolve;
      loadTimer = setTimeout(() => {
        if (pending === me) settle({ ok: false, duration: 0 });
      }, 10000);
    } catch {
      settle({ ok: false, duration: 0 });
    }
  });
}
