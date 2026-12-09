import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProfileGate } from '@/src/features/profile/ProfileGate';
import { Sidebar, isFocusRoute } from '@/src/features/shell/Sidebar';
import { rememberLanguage } from '@/src/features/start/language';
import { noteActivity } from '@/src/state/hooks';
import { flush, getDeviceValue, init, setDeviceValue, touchDay, useApp } from '@/src/state/store';
import { remindersSupported, setReminder } from '@/src/services/reminder';
import { setAudioMuted } from '@/src/persisch/audio';
import { startFaSync } from '@/src/persisch/sync';
import { setSpeechMuted } from '@/src/services/speech';
import { startSync } from '@/src/services/sync';
import { applyFont, setPalette, useLayout, useTheme, type FontFamilyName, type PaletteName } from '@/src/ui';

export default function RootLayout() {
  const { c, dark } = useTheme();
  const status = useApp((s) => s.status);
  const profile = useApp((s) => s.profile);
  const { sidebar } = useLayout();
  const pathname = usePathname();
  // Farbwelt und Schrift stehen im Gerätespeicher. Erst zeigen, wenn die Schrift geladen ist.
  const [lookReady, setLookReady] = useState(false);

  useEffect(() => {
    void init().then(() => {
      setPalette(getDeviceValue<PaletteName>('look:palette'));
      void applyFont(getDeviceValue<FontFamilyName>('look:font')).then(() => setLookReady(true));
      setSpeechMuted(getDeviceValue<boolean>('dev:mute') === true);
      setAudioMuted(getDeviceValue<boolean>('dev:mute') === true);
      touchDay();
      startSync();
      startFaSync();
      // die Erinnerung gehört zum Profil und wandert beim Abgleich mit: auf diesem Gerät einstellen
      const reminder = useApp.getState().settings.reminder;
      if (remindersSupported && reminder) void setReminder(reminder);
    });
    // Geht die App in den Hintergrund, sofort speichern (sonst könnten die letzten Antworten fehlen)
    const background = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void flush();
    });
    if (Platform.OS !== 'web') return () => background.remove();
    // Im Browser: Tastatur zählt als Aktivität, und beim Verlassen der Seite wird noch gespeichert
    const leave = () => void flush();
    document.documentElement.lang = 'de';
    window.addEventListener('keydown', noteActivity);
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', leave);
    return () => {
      background.remove();
      window.removeEventListener('keydown', noteActivity);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', leave);
    };
  }, []);

  const profileId = profile?.id;
  // zuletzt genutzte Sprache: trägt auf der Startseite die Hauptaktion
  useEffect(() => {
    if (status === 'ready' && profileId) rememberLanguage(pathname);
  }, [status, profileId, pathname]);

  // Für automatische Prüfungen ohne Tippen (Simulator): einmalige Startseite aus dem Gerätespeicher
  useEffect(() => {
    if (status !== 'ready' || !profileId) return undefined;
    const start = getDeviceValue<string>('dev:start');
    if (typeof start !== 'string' || !start.startsWith('/')) return undefined;
    setDeviceValue('dev:start', null);
    setTimeout(() => router.navigate(start as never), 150);
    return undefined;
  }, [status, profileId]);

  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: c.bg }} onTouchStart={noteActivity}>
        {status === 'loading' || !lookReady ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={c.primary} />
          </View>
        ) : !profile ? (
          <ProfileGate />
        ) : (
          // Tablet und Laptop: Seitenleiste links, sie bleibt auch auf Unterseiten stehen (nicht auf der Sprachwahl)
          <View style={{ flex: 1, flexDirection: 'row' }}>
            {sidebar && !isFocusRoute(pathname) && pathname !== '/' ? <Sidebar /> : null}
            <View style={{ flex: 1 }}>
              <Stack key={profile.id} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="persisch/(tabs)" />
                <Stack.Screen name="lernen" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
                <Stack.Screen name="pruefung" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
                <Stack.Screen name="persisch/lektion" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
                <Stack.Screen name="persisch/abfrage" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
              </Stack>
            </View>
          </View>
        )}
      </View>
    </SafeAreaProvider>
  );
}
