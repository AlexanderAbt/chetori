/**
 * Erinnerung: eine Nachricht am Tag zur selbst gewählten Zeit (am besten an einen festen Anlass
 * gekoppelt, etwa die Zugfahrt). Nur in der iPhone-App; im Browser gibt es sie nicht.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const remindersSupported = Platform.OS !== 'web';

const TEXTS = ['Ein paar Minuten Französisch? Deine Wiederholungen sind bereit.', 'Zeit für deine Karten. Fünf Minuten reichen fürs Tagesziel.', 'Kurz Französisch üben? Der Vorschlag für heute steht bereit.'];

/** „07:30“ → { hour: 7, minute: 30 } */
export function parseTime(time: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

export const formatTime = (hour: number, minute: number) => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

/**
 * Stellt die tägliche Erinnerung ein (oder mit null ab). Liefert false, wenn Mitteilungen nicht
 * erlaubt sind.
 */
export async function setReminder(time: string | null): Promise<boolean> {
  if (!remindersSupported) return false;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const at = time ? parseTime(time) : null;
  if (!at) return true;
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Polly', body: TEXTS[(at.hour + at.minute) % TEXTS.length] },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: at.hour, minute: at.minute },
  });
  return true;
}
