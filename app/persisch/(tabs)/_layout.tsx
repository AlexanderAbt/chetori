import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dueCards, usePersian } from '@/src/persisch/store';
import { Icon, fontStyle, useLayout, useTheme, type IconName } from '@/src/ui';

/** Die vier Bereiche des Persisch-Kurses (wie in Chetori). */
const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Lernen', icon: 'book' },
  { name: 'wiederholen', title: 'Wiederholen', icon: 'cards' },
  { name: 'aussprache', title: 'Aussprache', icon: 'speaker' },
  { name: 'einstellungen', title: 'Einstellungen', icon: 'settings' },
];

export default function PersianTabsLayout() {
  const { c } = useTheme();
  // Tablet und Laptop haben die Seitenleiste: Dort entfällt die Leiste am unteren Rand
  const { sidebar } = useLayout();
  const insets = useSafeAreaInsets();
  const due = usePersian((s) => dueCards(s.progress).length);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: sidebar ? { display: 'none' } : { backgroundColor: c.surface, borderTopColor: c.border, borderTopWidth: 1, height: 58 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, ...fontStyle('600') },
        tabBarBadgeStyle: { backgroundColor: c.primary, color: c.onPrimary, fontSize: 11, ...fontStyle('600') },
        sceneStyle: { backgroundColor: c.bg },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarButtonTestID: `fa-tab-${tab.name}`,
            tabBarBadge: tab.name === 'wiederholen' && due > 0 ? (due > 99 ? '99+' : due) : undefined,
            tabBarIcon: ({ color, size }) => <Icon name={tab.icon} color={String(color)} size={size} strokeWidth={2} />,
          }}
        />
      ))}
    </Tabs>
  );
}
