import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Button';
import { useLayout } from './layout';
import { T } from './Text';
import { MAX_WIDTH, radius, space, useTheme } from './theme';

/**
 * Fläche über der Seite (Wort antippen, Auswahl). Am Handy kommt sie von unten, am Laptop
 * öffnet sie sich als Dialog in der Mitte.
 */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { phone } = useLayout();
  return (
    <Modal visible={visible} transparent animationType={phone ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: phone ? 'flex-end' : 'center', padding: phone ? 0 : space.xl }}>
        <Pressable accessibilityLabel="Schließen" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.overlay }} />
        <View
          style={[
            { width: '100%', alignSelf: 'center', maxHeight: '85%', backgroundColor: c.bg },
            phone
              ? { maxWidth: MAX_WIDTH, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + space.l }
              : { maxWidth: 560, borderRadius: radius.xl, paddingBottom: space.xl },
          ]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.s, paddingTop: space.s }}>
            <T v="heading" style={{ flex: 1 }} numberOfLines={1}>
              {title ?? ''}
            </T>
            <IconButton name="close" label="Schließen" onPress={onClose} testID="sheet-close" />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.s, gap: space.m }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
