import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Button';
import { useLayout } from './layout';
import { T } from './Text';
import { FOCUS_WIDTH, MAX_WIDTH, WIDE_WIDTH, space, useTheme } from './theme';

export type ScreenProps = {
  /** Titel in der Kopfzeile. Ohne Titel und ohne back gibt es keine Kopfzeile. */
  title?: string;
  /** Zurück-Pfeil zeigen (Unterseiten) */
  back?: boolean;
  /** statt Zurück: Schließen-Kreuz (Sitzungen) */
  close?: boolean;
  onBack?: () => void;
  /** rechts in der Kopfzeile */
  right?: ReactNode;
  /** fester Bereich unter dem Inhalt (Knöpfe) */
  footer?: ReactNode;
  /** ohne Scrollen: der Inhalt füllt die Fläche selbst */
  fixed?: boolean;
  /** Seite liegt in einem Tab: unten kein Abstand für die Home-Leiste nötig */
  tab?: boolean;
  /**
   * Breite des Inhalts: `narrow` zum Lesen und für Formulare (Standard), `focus` für eine
   * Lernkarte, `wide` für Übersichten, die am Laptop mehrere Spalten zeigen.
   */
  width?: 'narrow' | 'focus' | 'wide';
  children?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

export function goBack(fallback = '/'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}

/** Rahmen jeder Seite: sichere Ränder, Kopfzeile, begrenzte Breite, Platz für die Tastatur. */
export function Screen({ title, back, close, onBack, right, footer, fixed, tab, width = 'narrow', children, contentStyle }: ScreenProps) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { phone } = useLayout();
  const header = title !== undefined || back || close;
  const maxWidth = width === 'wide' ? WIDE_WIDTH : width === 'focus' ? FOCUS_WIDTH : MAX_WIDTH;
  // am Laptop mehr Luft um den Inhalt
  const side = phone ? space.l : space.xxl;
  const frame = { width: '100%', maxWidth: maxWidth + 2 * side, alignSelf: 'center' } as const;
  const body = (
    <View style={[frame, { paddingHorizontal: side, paddingTop: header ? space.s : phone ? space.l : space.xxl, paddingBottom: space.xl, gap: space.l }, fixed ? { flex: 1 } : null, contentStyle]}>
      {children}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {header ? (
        <View style={[frame, { flexDirection: 'row', alignItems: 'center', minHeight: phone ? 48 : 64, paddingHorizontal: side - space.s, gap: space.xs }]}>
          {back || close ? <IconButton name={close ? 'close' : 'back'} label={close ? 'Schließen' : 'Zurück'} onPress={onBack ?? (() => goBack())} testID="nav-back" /> : <View style={{ width: space.s }} />}
          <T v="heading" numberOfLines={1} style={{ flex: 1 }}>
            {title ?? ''}
          </T>
          {right}
        </View>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {fixed ? body : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
            {body}
          </ScrollView>
        )}
        {footer ? (
          <View style={[frame, { paddingHorizontal: side, paddingTop: space.s, paddingBottom: (tab ? 0 : insets.bottom) + space.m, gap: space.s, backgroundColor: c.bg }]}>{footer}</View>
        ) : tab ? null : (
          <View style={{ height: insets.bottom }} />
        )}
      </KeyboardAvoidingView>
    </View>
  );
}
