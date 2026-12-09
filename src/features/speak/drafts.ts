/**
 * Entwürfe für Schreibaufgaben und Zusammenfassungen. Sie liegen im Gerätespeicher (nicht im
 * abgeglichenen Lernstand): Wer die Aufgabe verlässt oder die App schließt, findet seinen Text
 * auf diesem Gerät wieder vor.
 */
import { getDeviceValue, setDeviceValue, useApp } from '@/src/state/store';

const keyOf = (taskId: string) => `draft:${useApp.getState().profile?.id ?? ''}:${taskId}`;

export function getDraft(taskId: string): string {
  return getDeviceValue<string>(keyOf(taskId)) ?? '';
}

export function setDraft(taskId: string, text: string): void {
  if ((getDeviceValue<string>(keyOf(taskId)) ?? '') === text) return;
  setDeviceValue(keyOf(taskId), text.trim() ? text : '');
}

export function clearDraft(taskId: string): void {
  if (getDeviceValue<string>(keyOf(taskId))) setDeviceValue(keyOf(taskId), '');
}
