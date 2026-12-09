/**
 * Bausteine des Persisch-Kurses im Design-System von Polly: Lautsprecher neben jedem persischen
 * Text, Antwort-Knöpfe, Hinweise, Rückmeldung unter der Übung und der Rahmen der Lern-Sitzungen.
 */
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import * as audio from '@/src/persisch/audio';
import type { Playable } from '@/src/persisch/steps';
import { flagRecording, usePersian } from '@/src/persisch/store';
import { Button, Icon, IconButton, MAX_WIDTH, Note, ProgressBar, T, radius, space, useLayout, useTheme, type PressState } from '@/src/ui';

// ---------- Abspielen ----------

/** Welcher Lautsprecher gerade spielt (leuchtet dann in der Markenfarbe). */
const usePlaying = create<{ key: string | null }>(() => ({ key: null }));
let playSeq = 0;

export const keyOf = (it: Playable): string => `${it.voice}|${it.fa}`;

/** Aufnahme abspielen: Tempo aus den Einstellungen, `slow` = deutlich langsamer. */
export function say(it: Playable, { slow = false, id }: { slow?: boolean; id?: string } = {}): Promise<audio.PlayResult> {
  const rate = slow ? 0.7 : usePersian.getState().settings.rate;
  const n = ++playSeq;
  usePlaying.setState({ key: id ?? keyOf(it) });
  const p = audio.play(it.fa, it.voice, { rate });
  void p.then(() => {
    if (playSeq === n) usePlaying.setState({ key: null });
  });
  return p;
}

export function stopAudio(): void {
  playSeq++;
  audio.stop();
  usePlaying.setState({ key: null });
}

const SPEAKER = { s: 34, m: 44, l: 56, xl: 96 } as const;

/**
 * Lautsprecher-Knopf direkt neben einem persischen Text. Gibt es (noch) keine Aufnahme, ist er
 * blass und nicht antippbar.
 */
export function Speaker({ item, size = 'm', id, onPress, testID }: { item: Playable; size?: keyof typeof SPEAKER; id?: string; onPress?: () => void; testID?: string }) {
  const { c } = useTheme();
  const k = id ?? keyOf(item);
  const playing = usePlaying((s) => s.key === k);
  const missing = !audio.has(item.fa, item.voice);
  const d = SPEAKER[size];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={missing ? 'Noch keine Aufnahme' : 'Anhören'}
      disabled={missing}
      hitSlop={6}
      onPress={onPress ?? (() => void say(item, { id: k }))}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        return {
          width: d,
          height: d,
          borderRadius: d / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: missing ? c.surfaceAlt : playing ? c.primary : hovered ? c.primarySoft : c.primarySoft,
          opacity: pressed ? 0.7 : 1,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        };
      }}>
      <Icon name="speaker" size={Math.round(d * 0.48)} color={missing ? 'faint' : playing ? c.onPrimary : 'primary'} strokeWidth={2} />
    </Pressable>
  );
}

/** Persischer Text (Umschrift) mit Lautsprecher davor. Antippen des Texts spielt ihn auch ab. */
export function Phrase({ item, big, onPress, testID }: { item: Playable; /** Wort statt Satz */ big?: boolean; onPress?: () => void; testID?: string }) {
  const play = onPress ?? (() => void say(item));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <Speaker item={item} size={big ? 'l' : 'm'} onPress={play} testID={testID ? `${testID}-speaker` : undefined} />
      <Pressable onPress={play} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={item.t}>
        <T v={big ? 'display' : 'title'} testID={testID}>
          {item.t}
        </T>
      </Pressable>
    </View>
  );
}

// ---------- Antworten ----------

export type Mark = 'sel' | 'ok' | 'bad' | 'done' | undefined;

/** Antwort zum Antippen (Mehrfachauswahl, Zuordnen). Im Browser mit Nummer für die Tastatur. */
export function Option({ label, index, mark, disabled, onPress, translit, testID }: { label: string; index?: number; mark?: Mark; disabled?: boolean; onPress?: () => void; /** persische Umschrift: etwas kräftiger */ translit?: boolean; testID?: string }) {
  const { c } = useTheme();
  const border = mark === 'ok' ? c.success : mark === 'bad' ? c.danger : mark === 'sel' ? c.primary : c.border;
  const bg = mark === 'ok' ? c.successSoft : mark === 'bad' ? c.dangerSoft : mark === 'sel' ? c.primarySoft : c.surface;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || mark === 'done'}
      accessibilityRole="button"
      accessibilityState={{ selected: mark === 'sel', disabled: disabled || mark === 'done' }}
      accessibilityLabel={label}
      testID={testID}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        return {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.m,
          minHeight: 54,
          paddingHorizontal: space.l,
          paddingVertical: space.s,
          borderRadius: radius.m,
          borderWidth: mark && mark !== 'done' ? 2 : 1,
          borderColor: hovered && !mark && !disabled ? c.primary : border,
          backgroundColor: bg,
          opacity: mark === 'done' ? 0.3 : pressed ? 0.8 : 1,
        };
      }}>
      {Platform.OS === 'web' && index !== undefined ? (
        <T v="caption" c="faint" style={{ width: 12 }}>
          {index + 1}
        </T>
      ) : null}
      <T style={{ flex: 1 }} w={translit ? '700' : '500'} v={translit ? 'heading' : 'body'}>
        {label}
      </T>
    </Pressable>
  );
}

/** Wort-Kachel (Lückentext, Satz bauen). */
export function WordChip({ label, mark, disabled, onPress, testID }: { label: string; mark?: 'ok' | 'bad'; disabled?: boolean; onPress?: () => void; testID?: string }) {
  const { c } = useTheme();
  const border = mark === 'ok' ? c.success : mark === 'bad' ? c.danger : c.border;
  const bg = mark === 'ok' ? c.successSoft : mark === 'bad' ? c.dangerSoft : c.surface;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        return {
          paddingHorizontal: 14,
          minHeight: 48,
          justifyContent: 'center',
          borderRadius: radius.m,
          borderWidth: mark ? 2 : 1,
          borderColor: hovered && !mark && !disabled ? c.primary : border,
          backgroundColor: bg,
          opacity: disabled && !mark ? 0.45 : pressed ? 0.7 : 1,
        };
      }}>
      <T v="heading" w="700" c={mark === 'ok' ? 'success' : mark === 'bad' ? 'danger' : 'text'}>
        {label}
      </T>
    </Pressable>
  );
}

// ---------- Hinweise ----------

/** „Gut zu wissen“ und „Förmlich oder geschrieben“ unter einem neuen Wort oder Satz. */
export function ItemNotes({ note, formal, fnote, spoken }: { note?: string; formal?: string; fnote?: string; spoken: string }) {
  const { c } = useTheme();
  return (
    <>
      {note ? (
        <Note icon="info" title="Gut zu wissen">
          {note}
        </Note>
      ) : null}
      {formal ? (
        <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.m, padding: space.m, flexDirection: 'row', gap: space.m }}>
          <Icon name="book" color="accent" />
          <View style={{ flex: 1, gap: 2 }}>
            <T w="600">Förmlich oder geschrieben</T>
            <T v="small">
              <T v="small" w="700">
                {formal}
              </T>
              {fnote ? ` – ${fnote}` : ''}
            </T>
            <T v="small" c="muted">
              Nur zum Wiedererkennen. Gesprochen sagst du: {spoken}
            </T>
          </View>
        </View>
      ) : null}
    </>
  );
}

/** „Aufnahme klingt falsch?“: merkt die Aufnahme für den nächsten Audio-Lauf vor. */
export function FlagLink({ item }: { item: Playable }) {
  const flagged = usePersian((s) => s.progress.flagged[keyOf(item)]?.on === true);
  const file = audio.file(item.fa, item.voice);
  if (!file) return null;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={flagged}
      onPress={() => flagRecording(item.voice, item.fa, file, item.t)}
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingTop: space.m }}
      testID="fa-flag">
      <Icon name={flagged ? 'check' : 'alert'} size={15} color="faint" />
      <T v="caption" c="faint">
        {flagged ? 'Gemerkt – wird neu aufgenommen' : 'Aufnahme klingt falsch?'}
      </T>
    </Pressable>
  );
}

// ---------- Vorsprechen und Nachsprechen ----------

export type CueState = { kind: 'listen' } | { kind: 'speak'; ms: number } | { kind: 'done' } | { kind: 'missing' } | null;

/** Kleine Marke unter dem Wort: „Hör zu“, „Jetzt du!“ mit ablaufendem Balken, „Gut“. */
export function Cue({ cue }: { cue: CueState }) {
  const { c } = useTheme();
  const bar = useRef(new Animated.Value(1)).current;
  const ms = cue?.kind === 'speak' ? cue.ms : 0;
  useEffect(() => {
    if (!ms) return;
    bar.setValue(1);
    Animated.timing(bar, { toValue: 0, duration: ms, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [ms, bar]);
  if (!cue) return null;
  const look = {
    listen: { fg: c.muted, bg: c.surfaceAlt, icon: 'headphones' as const, text: 'Hör zu' },
    speak: { fg: c.accent, bg: c.accentSoft, icon: 'mic' as const, text: 'Jetzt du!' },
    done: { fg: c.success, bg: c.successSoft, icon: 'check' as const, text: 'Gut' },
    missing: { fg: c.muted, bg: c.surfaceAlt, icon: 'info' as const, text: 'Audio folgt noch' },
  }[cue.kind];
  return (
    <View testID={`fa-cue-${cue.kind}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: look.bg }}>
      <Icon name={look.icon} size={17} color={look.fg} strokeWidth={2} />
      <T v="small" w="600" style={{ color: look.fg }}>
        {look.text}
      </T>
      {cue.kind === 'speak' ? (
        <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: c.border, overflow: 'hidden' }}>
          <Animated.View style={{ width: 44, height: 4, backgroundColor: look.fg, transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-44, 0] }) }] }} />
        </View>
      ) : null}
    </View>
  );
}

/** Wie lange Zeit zum Nachsprechen bleibt (nach der Länge der Aufnahme). */
export const speakPauseMs = (duration: number, extra = 700): number => Math.min(9000, Math.max(1600, (duration || 1.5) * 1300 + extra));

// ---------- Rückmeldung ----------

export type Foot =
  | { kind: 'hidden' }
  | { kind: 'next'; label?: string; onPress?: () => void }
  | { kind: 'ok' | 'bad'; title?: string; body?: ReactNode; label?: string; onPress?: () => void }
  | { kind: 'custom'; node: ReactNode };

/** Fußleiste der Lektion: Rückmeldung (richtig oder nicht) und der Knopf zum Weitergehen. */
export function FootBar({ foot, onNext }: { foot: Foot; onNext: () => void }) {
  if (foot.kind === 'custom') return <>{foot.node}</>;
  if (foot.kind === 'hidden') return <View style={{ minHeight: 54 }} />;
  const label = foot.label ?? 'Weiter';
  const press = foot.onPress ?? onNext;
  return (
    <View style={{ gap: space.s }}>
      {foot.kind === 'ok' || foot.kind === 'bad' ? (
        <View testID={`fa-feedback-${foot.kind}`}>
          <Note tone={foot.kind === 'ok' ? 'success' : 'danger'} icon={foot.kind === 'ok' ? 'check' : 'alert'} title={foot.title ?? (foot.kind === 'ok' ? 'Richtig!' : 'Nicht ganz')}>
            {foot.body}
          </Note>
        </View>
      ) : null}
      <Button label={label} wide size="l" onPress={press} testID="fa-next" />
    </View>
  );
}

/** Lösung in der Rückmeldung: persischer Text mit Lautsprecher. */
export function Solution({ item, extra }: { item: Playable; extra?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingTop: 4 }}>
      <Speaker item={item} size="s" />
      <View style={{ flex: 1 }}>
        <T w="700">{item.t}</T>
        {extra ? (
          <T v="small" c="muted">
            {extra}
          </T>
        ) : null}
      </View>
    </View>
  );
}

// ---------- Rahmen einer Lern-Sitzung ----------

/**
 * Vollbild für Lektion und Wiederholung: oben Schließen und Fortschritt, in der Mitte die Übung
 * (scrollbar), unten die Fußleiste. Maße wie `Screen` aus dem Design-System.
 */
export function SessionFrame({ progress, count, onClose, footer, children, scrollRef, contentStyle }: { progress: number; count?: string; onClose: () => void; footer?: ReactNode; children?: ReactNode; scrollRef?: React.RefObject<ComponentRef<typeof ScrollView> | null>; contentStyle?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { phone } = useLayout();
  const side = phone ? space.l : space.xxl;
  const frame = { width: '100%', maxWidth: MAX_WIDTH + 2 * side, alignSelf: 'center', paddingHorizontal: side } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={[frame, { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: phone ? 52 : 68, paddingHorizontal: side - space.s }]}>
        <IconButton name="close" label="Schließen" onPress={onClose} testID="nav-back" />
        <View style={{ flex: 1 }}>
          <ProgressBar value={progress} height={10} />
        </View>
        {count ? (
          <T c="muted" style={{ minWidth: 44, textAlign: 'right', paddingRight: space.s }} testID="fa-count">
            {count}
          </T>
        ) : null}
      </View>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View style={[frame, { flexGrow: 1, paddingTop: phone ? space.m : space.xl, paddingBottom: space.xl, gap: space.l }, contentStyle]}>{children}</View>
      </ScrollView>
      {footer ? <View style={[frame, { paddingTop: space.s, paddingBottom: insets.bottom + space.m, backgroundColor: c.bg }]}>{footer}</View> : <View style={{ height: insets.bottom }} />}
    </View>
  );
}
