/**
 * Dezente Töne bei richtig, falsch und fertig, auf dem iPhone dazu ein kurzes Vibrieren.
 * Abschaltbar in den Einstellungen.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useApp } from '../state/store';

const SOURCES = {
  ok: require('../../assets/sounds/ok.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  done: require('../../assets/sounds/done.wav'),
} as const;

export type Tone = keyof typeof SOURCES;

const players = new Map<Tone, AudioPlayer>();

export function feedback(tone: Tone): void {
  if (!useApp.getState().settings.sounds) return;
  try {
    let player = players.get(tone);
    if (!player) {
      player = createAudioPlayer(SOURCES[tone]);
      player.volume = 0.5;
      players.set(tone, player);
    }
    void player.seekTo(0);
    player.play();
  } catch {
    // ohne Ton weiter
  }
  if (Platform.OS === 'ios') {
    const type = tone === 'wrong' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success;
    void Haptics.notificationAsync(type).catch(() => undefined);
  }
}
