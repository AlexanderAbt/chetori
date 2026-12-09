/**
 * Farben, Abstände und Schrift. Alle Farbwerte der App stehen in dieser Datei.
 *
 * Aussehen: ruhig und klar. Heller, neutraler Grund mit weißen Flächen ohne Rand, eine einzige
 * Markenfarbe für die Hauptaktion und eine Zweitfarbe für kleine Akzente. Grün, Gelb und Rot
 * kommen nur bei richtig, fast richtig und falsch vor.
 */
import { useColorScheme, type TextStyle } from 'react-native';
import { create } from 'zustand';

/** Neutrale Töne ohne Farbstich und die Farben für Rückmeldungen. In jeder Farbwelt gleich. */
const neutralLight = {
  /** Seitengrund */
  bg: '#F5F5F3',
  /** Flächen auf dem Grund (Karten) */
  surface: '#FFFFFF',
  /** eingelassene Flächen, Hover, Marken */
  surfaceAlt: '#EEEEEB',
  text: '#18181B',
  muted: '#63636B',
  faint: '#A1A1A8',
  border: '#E3E3DF',
  danger: '#D63B3B',
  dangerSoft: '#FBE9E7',
  success: '#1B9A57',
  successSoft: '#E2F4E9',
  warn: '#B87400',
  warnSoft: '#FAEFD6',
  info: '#3568D4',
  infoSoft: '#E5EDFB',
  /** Artikel weiblicher Nomen (männliche tragen `info`) */
  fem: '#C8457E',
  overlay: 'rgba(20, 20, 22, 0.45)',
};

const neutralDark: typeof neutralLight = {
  bg: '#111113',
  surface: '#1B1B1E',
  surfaceAlt: '#28282C',
  text: '#F3F3F1',
  muted: '#A6A6AD',
  faint: '#6C6C74',
  border: '#303035',
  danger: '#F26D6D',
  dangerSoft: '#3A1B1B',
  success: '#46C987',
  successSoft: '#16301F',
  warn: '#E5A93A',
  warnSoft: '#33280F',
  info: '#6E9BF2',
  infoSoft: '#18253F',
  fem: '#F07FB0',
  overlay: 'rgba(0, 0, 0, 0.65)',
};

/** Was eine Farbwelt festlegt: Markenfarbe (Hauptaktion) und Zweitfarbe (Akzente). */
type Brand = { primary: string; onPrimary: string; primarySoft: string; accent: string; accentSoft: string };

export type Colors = typeof neutralLight & Brand;
export type ColorName = keyof Colors;

export type PaletteName = 'orange' | 'blau' | 'tinte' | 'gruen' | 'petrol' | 'violett';

const BRANDS: Record<PaletteName, { label: string; light: Brand; dark: Brand }> = {
  orange: {
    label: 'Orange & Blau',
    light: { primary: '#F25C1F', onPrimary: '#FFFFFF', primarySoft: '#FDE8DD', accent: '#2B50F0', accentSoft: '#E4E9FD' },
    dark: { primary: '#F4682D', onPrimary: '#FFFFFF', primarySoft: '#3A1E12', accent: '#7F96FF', accentSoft: '#1B2347' },
  },
  blau: {
    label: 'Blau & Orange',
    light: { primary: '#2B50F0', onPrimary: '#FFFFFF', primarySoft: '#E4E9FD', accent: '#F25C1F', accentSoft: '#FDE8DD' },
    dark: { primary: '#5574FF', onPrimary: '#FFFFFF', primarySoft: '#1B2347', accent: '#FF7A45', accentSoft: '#3A1E12' },
  },
  tinte: {
    label: 'Schwarz & Orange',
    light: { primary: '#18181B', onPrimary: '#FFFFFF', primarySoft: '#E6E6E2', accent: '#F25C1F', accentSoft: '#FDE8DD' },
    dark: { primary: '#F3F3F1', onPrimary: '#18181B', primarySoft: '#2E2E33', accent: '#FF7A45', accentSoft: '#3A1E12' },
  },
  gruen: {
    label: 'Grün & Gelb',
    light: { primary: '#12964E', onPrimary: '#FFFFFF', primarySoft: '#DDF2E5', accent: '#EFA00B', accentSoft: '#FCF0D6' },
    dark: { primary: '#35BE74', onPrimary: '#07210F', primarySoft: '#16301F', accent: '#F5B53A', accentSoft: '#33280F' },
  },
  petrol: {
    label: 'Petrol & Koralle',
    light: { primary: '#0E7C86', onPrimary: '#FFFFFF', primarySoft: '#DBEFF0', accent: '#EF5B4C', accentSoft: '#FDE6E2' },
    dark: { primary: '#3DB5BF', onPrimary: '#06201F', primarySoft: '#123033', accent: '#FF8274', accentSoft: '#3B1B17' },
  },
  violett: {
    label: 'Violett & Gelb',
    light: { primary: '#6246EA', onPrimary: '#FFFFFF', primarySoft: '#EAE6FD', accent: '#EFA00B', accentSoft: '#FCF0D6' },
    dark: { primary: '#8E78FF', onPrimary: '#FFFFFF', primarySoft: '#221C47', accent: '#F5B53A', accentSoft: '#33280F' },
  },
};

export const DEFAULT_PALETTE: PaletteName = 'orange';

/** Farbwelten zum Aussuchen, mit ihren beiden Farben für die Vorschau. */
export const PALETTES: { value: PaletteName; label: string; primary: string; accent: string }[] = (Object.keys(BRANDS) as PaletteName[]).map((value) => ({
  value,
  label: BRANDS[value].label,
  primary: BRANDS[value].light.primary,
  accent: BRANDS[value].light.accent,
}));

/** Schriften zum Aussuchen. `system` ist die Schrift des Geräts. */
export type FontFamilyName = 'jakarta' | 'figtree' | 'dmsans' | 'manrope' | 'system';
export const DEFAULT_FONT: FontFamilyName = 'figtree';

/** Gewählte Farbwelt und geladene Schrift. Die Schrift bleibt `system`, bis ihre Dateien geladen sind. */
const useLook = create<{ palette: PaletteName; family: FontFamilyName }>(() => ({ palette: DEFAULT_PALETTE, family: 'system' }));

export const setPalette = (name: PaletteName | null | undefined): void => useLook.setState({ palette: name && name in BRANDS ? name : DEFAULT_PALETTE });
/** Nur aufrufen, wenn die Schriftdateien geladen sind (siehe `fonts.ts`). */
export const setFontFamily = (family: FontFamilyName): void => useLook.setState({ family });

const cache = new Map<string, Colors>();
function colorsOf(palette: PaletteName, dark: boolean): Colors {
  const key = `${palette}|${dark}`;
  let c = cache.get(key);
  if (!c) {
    c = { ...(dark ? neutralDark : neutralLight), ...BRANDS[palette][dark ? 'dark' : 'light'] };
    cache.set(key, c);
  }
  return c;
}

export function useTheme(): { c: Colors; dark: boolean; palette: PaletteName; family: FontFamilyName } {
  const scheme = useColorScheme();
  const palette = useLook((s) => s.palette);
  const family = useLook((s) => s.family);
  const dark = scheme === 'dark';
  return { c: colorsOf(palette, dark), dark, palette, family };
}

/** Farbe abdunkeln (amount < 0) oder aufhellen (amount > 0), für Hover und gedrückte Knöpfe. */
export function shade(hex: string, amount: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const target = amount < 0 ? 0 : 255;
  const t = Math.min(1, Math.abs(amount));
  const mix = (v: number) => Math.round(v + (target - v) * t);
  const [r, g, b] = [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)];
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const radius = { s: 8, m: 12, l: 16, xl: 22, pill: 999 } as const;

export const font = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.4 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.2 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  /** französisches Wort auf der Karte */
  word: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -0.5 },
} as const;

export type FontName = keyof typeof font;

/** Die vier gebündelten Stärken einer Schrift. */
export const FONT_WEIGHTS = [400, 500, 600, 700] as const;
export const fontFile = (family: FontFamilyName, weight: number): string => `${family}-${weight}`;

/**
 * Jede Stärke ist eine eigene Schriftdatei, deshalb wird sie über den Namen gewählt und nicht
 * über `fontWeight`. Mit der Systemschrift bleibt es bei `fontWeight`.
 */
export function fontStyle(weight: TextStyle['fontWeight'] = '400'): TextStyle {
  const family = useLook.getState().family;
  const n = weight === 'bold' ? 700 : weight === 'normal' ? 400 : Number(weight) || 400;
  const step = n >= 700 ? 700 : n >= 600 ? 600 : n >= 500 ? 500 : 400;
  if (family === 'system') return { fontWeight: String(step) as TextStyle['fontWeight'] };
  return { fontFamily: fontFile(family, step), fontWeight: 'normal' };
}

/** Schmale Lesebreite, Breite einer Lernkarte und breite Übersichtsbreite (Laptop). */
export const MAX_WIDTH = 720;
export const FOCUS_WIDTH = 820;
export const WIDE_WIDTH = 1240;

/** Farbe je Bewertung (1 Nochmal, 2 Schwer, 3 Gut, 4 Einfach): nur als kleiner Punkt am Knopf. */
export function ratingColors(c: Colors): Record<1 | 2 | 3 | 4, { fg: string; bg: string }> {
  return {
    1: { fg: c.danger, bg: c.dangerSoft },
    2: { fg: c.warn, bg: c.warnSoft },
    3: { fg: c.success, bg: c.successSoft },
    4: { fg: c.info, bg: c.infoSoft },
  };
}

/** Die Lernstapel. Sie unterscheiden sich durch Symbol und Namen, nicht durch eine eigene Farbe. */
export type StackName = 'flash' | 'typed' | 'verbs';
