import { Pressable } from 'react-native';
import { Icon, radius, useTheme } from '@/src/ui';
import { toStart } from './language';

/** Runder Knopf oben rechts (Handy): zurück zur Sprachwahl. */
export function LanguageButton() {
  const { c } = useTheme();
  return (
    <Pressable
      testID="language-switch"
      accessibilityRole="button"
      accessibilityLabel="Sprache wechseln"
      onPress={toStart}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: pressed ? 0.6 : 1 })}>
      <Icon name="globe" size={20} color="text" />
    </Pressable>
  );
}
