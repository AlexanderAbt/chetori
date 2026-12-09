import { forwardRef, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { InputAccessoryView, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { T } from './Text';
import { font, fontStyle, radius, space, useTheme } from './theme';

/** Zeichen der Akzent-Leiste: alles, was auf einer deutschen Tastatur fehlt oder umständlich ist. */
export const ACCENTS = ['é', 'è', 'ê', 'à', 'â', 'ç', 'ù', 'û', 'î', 'ï', 'ô', 'œ', 'ë', '’'];

export type FieldHandle = { focus(): void; blur(): void };

export type FieldProps = Omit<TextInputProps, 'onChangeText' | 'value'> & {
  value: string;
  onChangeText: (text: string) => void;
  /** Akzent-Leiste zeigen (Französisch eintippen) */
  accents?: boolean;
  /** Rand in Rot oder Grün nach der Prüfung */
  state?: 'ok' | 'error';
  /** große Schrift für einzelne Wörter */
  big?: boolean;
};

let accessoryCounter = 0;

/**
 * Eingabefeld. Mit accents steht die Akzent-Leiste auf dem iPhone direkt über der Tastatur,
 * im Browser unter dem Feld.
 */
export const Field = forwardRef<FieldHandle, FieldProps>(function Field({ value, onChangeText, accents, state, big, style, multiline, ...rest }, ref) {
  const { c, dark } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const selection = useRef({ start: value.length, end: value.length });
  const [focused, setFocused] = useState(false);
  const [accessoryId] = useState(() => `accents-${++accessoryCounter}`);
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus(), blur: () => input.current?.blur() }));

  const insert = (ch: string) => {
    const { start, end } = selection.current;
    const from = Math.min(start, value.length);
    const to = Math.min(end, value.length);
    onChangeText(value.slice(0, from) + ch + value.slice(to));
    selection.current = { start: from + ch.length, end: from + ch.length };
    input.current?.focus();
  };

  const bar = (
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: Platform.OS === 'ios' ? space.s : 0, paddingVertical: 6 }} style={Platform.OS === 'ios' ? { backgroundColor: c.surfaceAlt } : undefined}>
      {ACCENTS.map((ch) => (
        <Pressable
          key={ch}
          accessibilityRole="button"
          accessibilityLabel={`Zeichen ${ch}`}
          onPress={() => insert(ch)}
          testID={`accent-${ch}`}
          style={({ pressed }) => ({ minWidth: 40, height: 40, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.border : Platform.OS === 'ios' ? c.surface : c.surfaceAlt })}>
          <T w="600">{ch}</T>
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <View style={{ gap: 2 }}>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(text) => {
          selection.current = { start: text.length, end: text.length };
          onChangeText(text);
        }}
        onSelectionChange={(e) => {
          selection.current = e.nativeEvent.selection;
        }}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        keyboardAppearance={dark ? 'dark' : 'light'}
        placeholderTextColor={c.faint}
        multiline={multiline}
        inputAccessoryViewID={accents && Platform.OS === 'ios' ? accessoryId : undefined}
        {...rest}
        style={[
          big ? font.word : font.body,
          fontStyle(big ? '700' : '400'),
          {
            color: c.text,
            backgroundColor: c.surface,
            borderWidth: 1.5,
            borderColor: state === 'ok' ? c.success : state === 'error' ? c.danger : focused ? c.primary : c.border,
            borderRadius: radius.m,
            paddingHorizontal: space.l,
            paddingVertical: space.m,
            minHeight: multiline ? 140 : big ? 64 : 48,
            textAlignVertical: multiline ? 'top' : 'center',
            lineHeight: undefined,
          },
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          style,
        ]}
      />
      {accents && Platform.OS === 'ios' ? <InputAccessoryView nativeID={accessoryId}>{bar}</InputAccessoryView> : null}
      {accents && Platform.OS !== 'ios' ? bar : null}
    </View>
  );
});
