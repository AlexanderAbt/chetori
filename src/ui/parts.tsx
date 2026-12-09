/**
 * Kleine Bausteine: Karte, Zeile, Abschnitt, Marke, Balken, Ring, Hinweis-Bubble, Umschalter.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { Button, type PressState } from './Button';
import { useLayout } from './layout';
import { radius, shade, space, useTheme, type ColorName } from './theme';

/** Weiße Fläche mit runden Ecken, ohne Rand. Mit onPress wird sie zum Knopf und unter der Maus etwas dunkler. */
export function Card({ children, onPress, style, tone, pad, testID }: { children?: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; tone?: ColorName; pad?: number; testID?: string }) {
  const { c, dark } = useTheme();
  const { phone } = useLayout();
  const bg = tone ? c[tone] : c.surface;
  const base: ViewStyle = { backgroundColor: bg, borderRadius: radius.l, padding: pad ?? (phone ? space.l : 20), gap: space.s };
  if (!onPress) return <View testID={testID} style={[base, style]}>{children}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        const step = (dark ? 0.05 : -0.03) * (pressed ? 2 : 1);
        return [base, hovered || pressed ? { backgroundColor: shade(bg, step) } : null, style];
      }}>
      {children}
    </Pressable>
  );
}

/**
 * Die eine Hauptaktion einer Übersichtsseite: kleine Rubrik, großer Titel, Unterzeile, darunter
 * eigener Inhalt (Fortschritt, Marken) und der einzige farbige Knopf der Seite.
 */
export function Hero({ label, title, sub, children, action, actionSub, actionIcon, onAction, secondary, onSecondary, testID, actionTestID, secondaryTestID }: { label?: string; title: string; sub?: string; children?: ReactNode; action: string; actionSub?: string; actionIcon?: IconName; onAction: () => void; /** zweite, leise Aktion daneben */ secondary?: string; onSecondary?: () => void; testID?: string; actionTestID?: string; secondaryTestID?: string }) {
  const { phone } = useLayout();
  return (
    <Card pad={phone ? space.l : space.xxl} style={{ gap: phone ? space.l : space.xl, flexGrow: 1 }} testID={testID}>
      <View style={{ gap: space.xs }}>
        {label ? (
          <T v="small" w="600" c="muted">
            {label}
          </T>
        ) : null}
        <T v={phone ? 'title' : 'display'}>{title}</T>
        {sub ? <T c="muted">{sub}</T> : null}
      </View>
      {children}
      <View style={{ flexDirection: phone ? 'column' : 'row', alignItems: phone ? 'stretch' : 'center', gap: space.s }}>
        <Button label={action} sub={actionSub} icon={actionIcon} size="l" wide={phone} onPress={onAction} testID={actionTestID} style={phone ? undefined : { minWidth: 260 }} />
        {secondary ? <Button label={secondary} variant="ghost" size="l" wide={phone} onPress={onSecondary} testID={secondaryTestID} /> : null}
      </View>
    </Card>
  );
}

/**
 * Kachel für ein Raster: oben das Symbol mit der Rubrik, darunter Titel und Unterzeile. Erledigt
 * trägt sie einen Haken. Gesperrt (`locked` nennt den Grund) ist sie blass und nicht antippbar.
 */
export function Tile({ icon, label, title, sub, right, onPress, done, locked, minHeight = 128, testID }: { icon?: IconName; label?: string; title: string; sub?: string; right?: ReactNode; onPress?: () => void; done?: boolean; locked?: string; minHeight?: number; testID?: string }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const shown: IconName | undefined = locked ? 'lock' : done ? 'check' : icon;
  const badge = shown ? (
    <View style={{ width: 34, height: 34, borderRadius: radius.s + 2, alignItems: 'center', justifyContent: 'center', backgroundColor: done && !locked ? c.successSoft : c.surfaceAlt }}>
      <Icon name={shown} size={18} color={locked ? 'faint' : done ? 'success' : 'text'} strokeWidth={done ? 2.4 : 1.9} />
    </View>
  ) : null;
  const arrow = right ?? (onPress && !locked ? <Icon name="forward" size={16} color="faint" /> : null);
  const text = (
    <View style={{ gap: 2 }}>
      <T w="600" c={locked ? 'muted' : 'text'} numberOfLines={2}>
        {title}
      </T>
      {locked || sub ? (
        <T v="small" c="muted" numberOfLines={2}>
          {locked ?? sub}
        </T>
      ) : null}
    </View>
  );
  // am Handy flach wie eine Zeile: Symbol links, Text in der Mitte, Pfeil rechts
  if (phone) {
    return (
      <Card onPress={locked ? undefined : onPress} testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, opacity: locked ? 0.6 : 1 }}>
        {badge}
        <View style={{ flex: 1, gap: 2 }}>
          {label ? (
            <T v="caption" w="600" c="muted" numberOfLines={1}>
              {label}
            </T>
          ) : null}
          {text}
        </View>
        {arrow}
      </Card>
    );
  }
  return (
    <Card onPress={locked ? undefined : onPress} testID={testID} style={{ flexGrow: 1, minHeight, justifyContent: 'space-between', gap: space.m, opacity: locked ? 0.6 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {badge}
        {label ? (
          <T v="caption" w="600" c="muted" numberOfLines={1} style={{ flex: 1 }}>
            {label}
          </T>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {arrow}
      </View>
      {text}
    </Card>
  );
}

/** Zeile in einer Liste: Symbol, Titel, Unterzeile, rechts ein Wert oder Pfeil. */
export function Row({ title, sub, icon, right, onPress, tone, last, testID }: { title: string; sub?: string; icon?: IconName; right?: ReactNode; onPress?: () => void; tone?: ColorName; last?: boolean; testID?: string }) {
  const { c } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      {icon ? <Icon name={icon} color={tone ?? 'muted'} strokeWidth={1.9} /> : null}
      <View style={{ flex: 1 }}>
        <T c={tone ?? 'text'} w="600">
          {title}
        </T>
        {sub ? (
          <T v="small" c="muted">
            {sub}
          </T>
        ) : null}
      </View>
      {typeof right === 'string' ? <T c="muted">{right}</T> : right}
      {onPress && right === undefined ? <Icon name="forward" size={18} color="faint" /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={(state) => ({ opacity: state.pressed ? 0.6 : 1, backgroundColor: (state as PressState).hovered ? c.surfaceAlt : 'transparent', marginHorizontal: -space.s, paddingHorizontal: space.s, borderRadius: radius.s })}>
      {content}
    </Pressable>
  );
}

/** Überschrift eines Abschnitts mit optionalem Verweis rechts. */
export function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children?: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.m }}>
        {/* Der Titel darf umbrechen, die Aktion rechts bleibt ganz lesbar */}
        <T v="heading" style={{ flexShrink: 1 }}>
          {title}
        </T>
        {action ? (
          <Pressable onPress={onAction} hitSlop={8} style={{ flexShrink: 0 }}>
            <T v="small" c="primary" w="600">
              {action}
            </T>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Kleine Marke (Niveau, Status). Mit onPress ein Filter-Knopf. */
export function Chip({ label, tone = 'muted', active, onPress, icon, align = 'flex-start', testID }: { label: string; tone?: 'muted' | 'primary' | 'success' | 'warn' | 'danger' | 'info' | 'accent'; active?: boolean; onPress?: () => void; icon?: IconName; /** in einer Zeile mit zentrierten Nachbarn: 'center' */ align?: 'flex-start' | 'center'; testID?: string }) {
  const { c } = useTheme();
  const map = {
    muted: [c.muted, c.surfaceAlt],
    primary: [c.primary, c.primarySoft],
    success: [c.success, c.successSoft],
    warn: [c.warn, c.warnSoft],
    danger: [c.danger, c.dangerSoft],
    // „info“ ist eine ruhige, neutrale Marke: Blau bleibt den Bewertungen vorbehalten
    info: [c.text, c.surfaceAlt],
    accent: [c.accent, c.accentSoft],
  } as const;
  // gewählte Filter sind dunkel statt farbig: Die Markenfarbe gehört der Hauptaktion
  const [fg, bg] = active ? [c.bg, c.text] : map[tone];
  const body = (
    <View testID={onPress ? undefined : testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, paddingHorizontal: 10, paddingVertical: onPress ? 7 : 3, borderRadius: radius.pill, alignSelf: align }}>
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <T v="caption" w="600" style={{ color: fg }}>
        {label}
      </T>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} hitSlop={4}>
      {body}
    </Pressable>
  );
}

/** Im Browser wächst ein Balken weich auf seine neue Breite. */
export const GROW: ViewStyle | null = Platform.OS === 'web' ? ({ transitionProperty: 'width', transitionDuration: '350ms' } as ViewStyle) : null;

export function ProgressBar({ value, color = 'primary', height = 8 }: { value: number; color?: ColorName; height?: number }) {
  const { c } = useTheme();
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <View style={[{ width: `${v * 100}%`, height, borderRadius: height / 2, backgroundColor: c[color] }, GROW]} />
    </View>
  );
}

/** Inhalt, der beim Erscheinen kurz von unten einblendet (neue Karte, Rückseite). */
export function Appear({ children, style, from = 10 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; /** Weg in Punkten */ from?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** Tagesziel-Ring. */
export function Ring({ value, size = 120, stroke = 12, color = 'primary', children }: { value: number; size?: number; stroke?: number; color?: ColorName; children?: ReactNode }) {
  const { c } = useTheme();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceAlt} strokeWidth={stroke} fill="none" />
        {v > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={c[color]}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${length * v} ${length}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

/** Hinweis-Bubble: das kleine „i“ unter einem Satz. Antippen zeigt den Hinweis. */
export function Bubble({ text, label = 'Hinweis', open: initial = false }: { text: string; label?: string; open?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen((v) => !v)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} testID="hint-bubble">
        <Icon name="info" size={18} color="muted" />
        <T v="small" c="muted" w="600">
          {label}
        </T>
      </Pressable>
      {open ? (
        <View style={{ backgroundColor: c.surfaceAlt, borderRadius: radius.m, padding: space.m }}>
          <T v="small">{text}</T>
        </View>
      ) : null}
    </View>
  );
}

/** Umschalter zwischen wenigen Möglichkeiten. */
export function Segmented<V extends string | number>({ options, value, onChange }: { options: readonly { value: V; label: string }[]; value: V; onChange: (value: V) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: radius.m, padding: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, paddingVertical: 8, borderRadius: radius.s, alignItems: 'center', backgroundColor: on ? c.surface : 'transparent' }}>
            <T v="small" w={on ? '600' : '400'} c={on ? 'text' : 'muted'}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Hinweisfläche (Erfolg, Fehler, Info). */
export function Note({ tone = 'info', title, children, icon }: { tone?: 'info' | 'success' | 'warn' | 'danger'; title?: string; children?: ReactNode; icon?: IconName }) {
  const { c } = useTheme();
  const bg = { info: c.surfaceAlt, success: c.successSoft, warn: c.warnSoft, danger: c.dangerSoft }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.m, padding: space.m, flexDirection: 'row', gap: space.m }}>
      {icon ? <Icon name={icon} color={tone === 'info' ? 'muted' : tone} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <T w="600">{title}</T> : null}
        {typeof children === 'string' ? <T v="small">{children}</T> : children}
      </View>
    </View>
  );
}

/** Leerer Zustand einer Liste. */
export function Empty({ icon = 'check', title, text }: { icon?: IconName; title: string; text?: string }) {
  return (
    <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.xxl }}>
      <Icon name={icon} size={36} color="faint" />
      <T v="heading" center>
        {title}
      </T>
      {text ? (
        <T c="muted" center>
          {text}
        </T>
      ) : null}
    </View>
  );
}

/** Kennzahl mit Beschriftung. */
export function Stat({ value, label, tone = 'text' }: { value: string | number; label: string; tone?: ColorName }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T v="title" c={tone}>
        {value}
      </T>
      <T v="caption" c="muted">
        {label}
      </T>
    </View>
  );
}
