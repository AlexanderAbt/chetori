import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { font, fontStyle, useTheme, type ColorName, type FontName } from './theme';

export type TProps = TextProps & {
  /** Schriftgröße */
  v?: FontName;
  /** Farbe */
  c?: ColorName;
  /** Schriftstärke */
  w?: TextStyle['fontWeight'];
  center?: boolean;
};

/** Text in den Größen und Farben des Design-Systems. */
export function T({ v = 'body', c = 'text', w, center, style, ...rest }: TProps) {
  const { c: colors } = useTheme();
  const own = style ? (StyleSheet.flatten(style) as TextStyle) : undefined;
  const { fontWeight: base, ...size } = font[v] as TextStyle;
  // Die Stärke steckt im Schriftnamen: zuletzt setzen, damit kein `fontWeight` aus `style` dazwischenfunkt
  return <RNText {...rest} style={[size, { color: colors[c] }, center ? { textAlign: 'center' } : null, style, fontStyle(w ?? own?.fontWeight ?? base)]} />;
}
