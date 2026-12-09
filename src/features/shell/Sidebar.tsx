/**
 * Seitenleiste für Tablet und Laptop. Sie ersetzt dort die Leiste am unteren Rand und bleibt
 * auch auf den Unterseiten stehen. Am Tablet zeigt sie nur Symbole. Sie zeigt die Bereiche der
 * gerade gewählten Sprache (Persisch oder Französisch) und führt zurück zur Sprachwahl.
 */
import { router, usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { streak as faStreak, usePersian } from '@/src/persisch/store';
import { useStreak } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { langOf, toStart } from '../start/language';
import { Icon, Logo, SIDEBAR_WIDTH, T, Wordmark, radius, space, useLayout, useTheme, type IconName, type PressState } from '@/src/ui';

type Entry = { href: string; label: string; icon: IconName; routes: string[] };

/** Die fünf Bereiche (Französisch). `routes` sind die Unterseiten, die zum Bereich gehören. */
export const AREAS: Entry[] = [
  { href: '/heute', label: 'Heute', icon: 'today', routes: [] },
  { href: '/vokabeln', label: 'Vokabeln', icon: 'cards', routes: ['/woerter', '/wort', '/listen', '/liste', '/sorgenkinder', '/saetze', '/statistik'] },
  { href: '/lektionen', label: 'Lektionen', icon: 'book', routes: ['/einheit', '/schritt', '/regeln', '/regel'] },
  { href: '/hoeren', label: 'Hören & Lesen', icon: 'headphones', routes: ['/text', '/diktat', '/nachsprechen', '/laute', '/laut', '/medien'] },
  { href: '/sprechen', label: 'Sprechen & Schreiben', icon: 'mic', routes: ['/aussprache', '/minidialog', '/rollenspiel', '/monolog', '/schreiben', '/mediation', '/debatte', '/gespraech', '/verlauf'] },
];

/** Die vier Bereiche des Persisch-Kurses. */
export const FA_AREAS: Entry[] = [
  { href: '/persisch', label: 'Lernen', icon: 'book', routes: [] },
  { href: '/persisch/wiederholen', label: 'Wiederholen', icon: 'cards', routes: [] },
  { href: '/persisch/aussprache', label: 'Aussprache', icon: 'speaker', routes: [] },
  { href: '/persisch/einstellungen', label: 'Einstellungen', icon: 'settings', routes: [] },
];

const MORE: Entry[] = [
  { href: '/fortschritt', label: 'Fortschritt', icon: 'chart', routes: ['/pruefungen'] },
  { href: '/profil', label: 'Profil', icon: 'person', routes: ['/entwickler'] },
];

/** Seiten im Vollbild: Dort lenkt die Leiste nur ab. */
const FOCUS = ['/lernen', '/pruefung', '/persisch/lektion', '/persisch/abfrage'];
export const isFocusRoute = (pathname: string): boolean => FOCUS.includes(pathname);

const isActive = (entry: Entry, pathname: string): boolean => pathname === entry.href || entry.routes.includes(pathname);

function go(href: string, pathname: string): void {
  if (pathname === href) return;
  // von einer Unterseite aus: erst zurück zur Übersicht, damit sich nichts stapelt
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href as never);
}

function Item({ entry, active, compact, pathname, onPress }: { entry: Entry; active: boolean; compact: boolean; pathname: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={entry.label}
      accessibilityState={{ selected: active }}
      onPress={onPress ?? (() => go(entry.href, pathname))}
      testID={`side-${entry.href === '/' ? 'sprache' : entry.href.slice(1).replace('/', '-')}`}
      style={(state) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: compact ? 'center' : 'flex-start',
        gap: space.m,
        minHeight: 44,
        paddingHorizontal: compact ? 0 : space.m,
        borderRadius: radius.m,
        backgroundColor: active ? c.surface : (state as PressState).hovered ? c.surfaceAlt : 'transparent',
        opacity: state.pressed ? 0.7 : 1,
      })}>
      <Icon name={entry.icon} color={active ? 'primary' : 'muted'} size={21} strokeWidth={active ? 2.1 : 1.9} />
      {compact ? null : (
        <T w={active ? '600' : '500'} c={active ? 'text' : 'muted'} numberOfLines={1} style={{ flexShrink: 1, fontSize: 15 }}>
          {entry.label}
        </T>
      )}
    </Pressable>
  );
}

export function Sidebar() {
  const { c } = useTheme();
  const { mode } = useLayout();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const profile = useApp((s) => s.profile);
  const lang = langOf(pathname) ?? 'fr';
  const frStreak = useStreak();
  const faProgress = usePersian((s) => s.progress);
  const streak = lang === 'fa' ? { count: faStreak(faProgress) } : frStreak;
  const compact = mode !== 'desktop';
  const areas = lang === 'fa' ? FA_AREAS : AREAS;
  // Fortschritt und Prüfungen gehören zu Französisch, das Profil zu beiden
  const more = lang === 'fa' ? MORE.filter((e) => e.href === '/profil') : MORE;
  return (
    <View
      testID="sidebar"
      style={{ width: SIDEBAR_WIDTH[compact ? 'tablet' : 'desktop'], backgroundColor: c.bg, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.l, paddingLeft: compact ? space.m : space.l, paddingRight: compact ? space.m : space.s, gap: 2 }}>
      <Pressable accessibilityRole="link" accessibilityLabel="Polly, zur Startseite" onPress={toStart} style={{ alignItems: compact ? 'center' : 'flex-start', paddingHorizontal: compact ? 0 : space.s, marginBottom: space.xl }}>
        {compact ? <Logo size={40} /> : <Wordmark height={42} />}
      </Pressable>
      {areas.map((e) => (
        <Item key={e.href} entry={e} active={isActive(e, pathname)} compact={compact} pathname={pathname} />
      ))}
      <View style={{ flex: 1 }} />
      {streak.count > 0 ? (
        <View testID="side-streak" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: compact ? 'center' : 'flex-start', gap: space.s, paddingHorizontal: compact ? 0 : space.m, paddingVertical: space.s }}>
          <Icon name="flame" color="primary" fill size={19} />
          <T w="600" style={{ fontSize: 15 }}>
            {compact ? streak.count : `${streak.count} ${streak.count === 1 ? 'Tag' : 'Tage'}`}
          </T>
        </View>
      ) : null}
      <Item entry={{ href: '/', label: lang === 'fa' ? 'Persisch · wechseln' : 'Französisch · wechseln', icon: 'globe', routes: [] }} active={false} compact={compact} pathname={pathname} onPress={toStart} />
      {more.map((e) => (
        <Item key={e.href} entry={e.href === '/profil' && profile && !compact ? { ...e, label: profile.name } : e} active={isActive(e, pathname)} compact={compact} pathname={pathname} />
      ))}
    </View>
  );
}
