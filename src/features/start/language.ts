/**
 * Zwei Sprachen in einer App: Die Startseite `/` wählt, Persisch liegt unter `/persisch`,
 * Französisch auf den übrigen Seiten (beginnt mit `/heute`).
 */
import { router } from 'expo-router';
import { getDeviceValue, setDeviceValue } from '@/src/state/store';

export type Lang = 'fa' | 'fr';

export const LANGS: Record<Lang, { name: string; home: string }> = {
  fa: { name: 'Persisch', home: '/persisch' },
  fr: { name: 'Französisch', home: '/heute' },
};

/** Seiten für beide Sprachen: Dort bleibt die zuletzt gewählte Sprache. */
const SHARED = ['/profil', '/entwickler'];

/** Zu welcher Sprache eine Seite gehört (null = Startseite). */
export function langOf(pathname: string): Lang | null {
  if (pathname === '/' || pathname === '') return null;
  if (SHARED.includes(pathname)) return getDeviceValue<Lang>('lang:last') ?? 'fr';
  return pathname === '/persisch' || pathname.startsWith('/persisch/') ? 'fa' : 'fr';
}

/** Merkt sich die Sprache der gerade offenen Seite (auch wenn sie direkt aufgerufen wurde). */
export function rememberLanguage(pathname: string): void {
  if (SHARED.includes(pathname)) return;
  const lang = langOf(pathname);
  if (lang && getDeviceValue<Lang>('lang:last') !== lang) setDeviceValue('lang:last', lang);
}

/** Von der Startseite in eine Sprache. Die Wahl wird gemerkt (Hauptknopf beim nächsten Start). */
export function openLanguage(lang: Lang): void {
  setDeviceValue('lang:last', lang);
  router.push(LANGS[lang].home as never);
}

/** Zurück zur Startseite, ohne dass sich Seiten stapeln. */
export function toStart(): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/');
}
