/**
 * Sicherung des Lernstands als Datei: speichern (teilen bzw. herunterladen) und wieder einlesen.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { exportData, importData, useApp } from '../state/store';

function fileName(): string {
  const name = (useApp.getState().profile?.name ?? 'profil').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `polly-${name}-${new Date().toISOString().slice(0, 10)}.json`;
}

/** Schreibt die Sicherung des aktiven Profils. Im Browser als Download, am Handy über „Teilen“. */
export async function saveBackup(): Promise<void> {
  const json = await exportData();
  const name = fileName();
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Sicherung speichern' });
}

/** Datei wählen und ihren Inhalt liefern (null, wenn abgebrochen). */
export async function pickBackup(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (asset.file) return asset.file.text();
  return new File(asset.uri).text();
}

/** Ersetzt den Lernstand des aktiven Profils durch den Inhalt einer Sicherung. */
export async function restoreBackup(json: string): Promise<void> {
  await importData(json);
}
