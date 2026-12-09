import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, fontStyle, useLayout, useTheme, type IconName } from '@/src/ui';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'heute', title: 'Heute', icon: 'today' },
  { name: 'vokabeln', title: 'Vokabeln', icon: 'cards' },
  { name: 'lektionen', title: 'Lektionen', icon: 'book' },
  { name: 'hoeren', title: 'Hören', icon: 'headphones' },
  { name: 'sprechen', title: 'Sprechen', icon: 'mic' },
];

/** Französisch beginnt mit „Heute“ (die Startseite `/` gehört der Sprachwahl). */
export const unstable_settings = { initialRouteName: 'heute' };

export default function TabsLayout() {
  const { c } = useTheme();
  // Tablet und Laptop haben die Seitenleiste: Dort entfällt die Leiste am unteren Rand
  const { sidebar } = useLayout();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: sidebar ? { display: 'none' } : { backgroundColor: c.surface, borderTopColor: c.border, borderTopWidth: 1, height: 58 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, ...fontStyle('600') },
        sceneStyle: { backgroundColor: c.bg },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.title, tabBarButtonTestID: `tab-${tab.name}`, tabBarIcon: ({ color, size }) => <Icon name={tab.icon} color={String(color)} size={size} strokeWidth={2} /> }}
        />
      ))}
    </Tabs>
  );
}
