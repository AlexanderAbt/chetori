/**
 * Die gebündelten Schriften. Jede liegt in vier Stärken bei; geladen wird nur die gewählte.
 * Lässt sie sich nicht laden, bleibt es bei der Systemschrift.
 */
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { loadAsync, type FontSource } from 'expo-font';
import { DEFAULT_FONT, FONT_WEIGHTS, fontFile, setFontFamily, type FontFamilyName } from './theme';

type Files = Record<(typeof FONT_WEIGHTS)[number], FontSource>;

const FILES: Record<Exclude<FontFamilyName, 'system'>, Files> = {
  jakarta: { 400: PlusJakartaSans_400Regular, 500: PlusJakartaSans_500Medium, 600: PlusJakartaSans_600SemiBold, 700: PlusJakartaSans_700Bold },
  figtree: { 400: Figtree_400Regular, 500: Figtree_500Medium, 600: Figtree_600SemiBold, 700: Figtree_700Bold },
  dmsans: { 400: DMSans_400Regular, 500: DMSans_500Medium, 600: DMSans_600SemiBold, 700: DMSans_700Bold },
  manrope: { 400: Manrope_400Regular, 500: Manrope_500Medium, 600: Manrope_600SemiBold, 700: Manrope_700Bold },
};

export const FONTS: { value: FontFamilyName; label: string }[] = [
  { value: 'figtree', label: 'Figtree' },
  { value: 'jakarta', label: 'Jakarta' },
  { value: 'dmsans', label: 'DM Sans' },
  { value: 'manrope', label: 'Manrope' },
  { value: 'system', label: 'System' },
];

const loaded = new Set<FontFamilyName>(['system']);

/** Schrift laden (höchstens drei Sekunden warten) und einschalten. Gibt zurück, ob es geklappt hat. */
export async function applyFont(name: FontFamilyName | null | undefined): Promise<boolean> {
  const family: FontFamilyName = name && (name === 'system' || name in FILES) ? name : DEFAULT_FONT;
  if (!loaded.has(family) && family !== 'system') {
    const files = FILES[family];
    const map = Object.fromEntries(FONT_WEIGHTS.map((w) => [fontFile(family, w), files[w]]));
    try {
      await Promise.race([loadAsync(map), new Promise((_, reject) => setTimeout(() => reject(new Error('Schrift lädt nicht')), 3000))]);
      loaded.add(family);
    } catch {
      setFontFamily('system');
      return false;
    }
  }
  setFontFamily(family);
  return true;
}
