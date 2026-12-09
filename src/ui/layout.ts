/**
 * Bildschirmbreite: Handy, Tablet oder Laptop. Alle Seiten fragen hier nach, statt eigene
 * Schwellen zu setzen.
 */
import { useWindowDimensions } from 'react-native';

export type LayoutMode = 'phone' | 'tablet' | 'desktop';

/** Ab dieser Breite gibt es die Seitenleiste (Tablet: nur Symbole). */
export const TABLET_MIN = 760;
/** Ab dieser Breite stehen Inhalte nebeneinander (Laptop). */
export const DESKTOP_MIN = 1100;

/** Breite der Seitenleiste. */
export const SIDEBAR_WIDTH = { phone: 0, tablet: 84, desktop: 248 } as const;

export function useLayout(): { mode: LayoutMode; width: number; height: number; phone: boolean; desktop: boolean; sidebar: boolean } {
  const { width, height } = useWindowDimensions();
  const mode: LayoutMode = width >= DESKTOP_MIN ? 'desktop' : width >= TABLET_MIN ? 'tablet' : 'phone';
  return { mode, width, height, phone: mode === 'phone', desktop: mode === 'desktop', sidebar: mode !== 'phone' };
}
