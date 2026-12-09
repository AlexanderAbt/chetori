import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { radius, shade, space, useTheme, type ColorName } from './theme';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  /** primary gefüllt (die eine Hauptaktion), soft neutral gefüllt, outline mit feinem Rand, ghost nur Text, danger rot */
  variant?: 'primary' | 'soft' | 'outline' | 'ghost' | 'danger';
  size?: 'm' | 's' | 'l';
  icon?: IconName;
  /** zweite Zeile unter dem Text (z. B. wann die Karte wiederkommt) */
  sub?: string;
  /** kleiner farbiger Punkt vor dem Text (Bewertungen) */
  dot?: string;
  /** Taste, die den Knopf auslöst: wird als kleine Tastenkappe gezeigt (nur wo eine Tastatur da ist) */
  keyHint?: string;
  disabled?: boolean;
  loading?: boolean;
  /** füllt die Breite */
  wide?: boolean;
  /** gleiche Breite wie die Geschwister in einer Reihe */
  flex?: boolean;
  /** eigene Farbe: Vordergrund und Hintergrund */
  tone?: { fg: string; bg: string };
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Zustand eines Knopfs im Browser: `hovered` gibt es nur dort. */
export type PressState = { pressed: boolean; hovered?: boolean };

/** Flacher Knopf. Unter der Maus und gedrückt wird er etwas dunkler. */
export function Button({ label, onPress, variant = 'primary', size = 'm', icon, sub, dot, keyHint, disabled, loading, wide, flex, tone, style, testID }: ButtonProps) {
  const { c, dark } = useTheme();
  const palette: Record<NonNullable<ButtonProps['variant']>, { bg: string; fg: string; border?: string }> = {
    primary: { bg: c.primary, fg: c.onPrimary },
    soft: { bg: c.surfaceAlt, fg: c.text },
    outline: { bg: c.surface, fg: c.text, border: c.border },
    ghost: { bg: 'transparent', fg: c.primary },
    danger: { bg: c.dangerSoft, fg: c.danger },
  };
  const base: { bg: string; fg: string; border?: string } = tone ? { bg: tone.bg, fg: tone.fg } : palette[variant];
  const ghost = !tone && variant === 'ghost';
  const off = disabled && !loading;
  const p = off && !ghost ? { bg: c.surfaceAlt, fg: c.faint, border: undefined } : base;
  const height = size === 'l' ? 54 : size === 's' ? 36 : 46;
  // dunkle Flächen werden unter der Maus heller, helle dunkler
  const step = dark ? 0.08 : -0.06;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled || loading}
      onPress={onPress}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        const bg = ghost ? (hovered || pressed ? c.surfaceAlt : 'transparent') : pressed ? shade(p.bg, step * 2) : hovered && !off ? shade(p.bg, step) : p.bg;
        return [
          {
            minHeight: height,
            paddingHorizontal: size === 's' ? space.m : space.l,
            paddingVertical: sub ? 6 : 0,
            borderRadius: size === 's' ? radius.s + 2 : radius.m,
            backgroundColor: bg,
            borderWidth: p.border ? 1 : 0,
            borderColor: p.border,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: space.s,
            opacity: ghost && disabled ? 0.45 : 1,
            alignSelf: wide || flex ? undefined : 'flex-start',
            flex: flex ? 1 : undefined,
          },
          style,
        ];
      }}>
      {loading ? <ActivityIndicator color={p.fg} /> : icon ? <Icon name={icon} size={size === 's' ? 17 : 19} color={p.fg} strokeWidth={2} /> : null}
      <View style={{ alignItems: 'center', flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
          <T v={size === 's' ? 'small' : 'body'} w="600" style={{ color: p.fg, flexShrink: 1 }} numberOfLines={1}>
            {label}
          </T>
        </View>
        {sub ? (
          <T v="caption" w="500" style={{ color: p.fg, opacity: 0.7 }} numberOfLines={1}>
            {sub}
          </T>
        ) : null}
      </View>
      {keyHint ? <KeyCap label={keyHint} color={p.fg} /> : null}
    </Pressable>
  );
}

/** Kleine Tastenkappe: zeigt, welche Taste eine Aktion auslöst. */
export function KeyCap({ label, color }: { label: string; color?: string }) {
  const { c } = useTheme();
  const fg = color ?? c.muted;
  return (
    <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 5, borderWidth: 1, borderColor: fg, opacity: 0.45, alignItems: 'center', justifyContent: 'center' }}>
      <T v="caption" w="600" style={{ color: fg, fontSize: 11, lineHeight: 14 }}>
        {label}
      </T>
    </View>
  );
}

/** Runder Knopf nur mit Symbol. */
export function IconButton({ name, onPress, label, color = 'text', size = 40, bg, disabled, testID }: { name: IconName; onPress?: () => void; label: string; color?: ColorName; size?: number; bg?: ColorName; disabled?: boolean; testID?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        return {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg ? c[bg] : hovered ? c.surfaceAlt : 'transparent',
          opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
        };
      }}>
      <Icon name={name} size={Math.round(size * 0.5)} color={color} strokeWidth={2} />
    </Pressable>
  );
}
