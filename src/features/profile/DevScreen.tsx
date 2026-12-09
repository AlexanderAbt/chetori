import { useState } from 'react';
import { View } from 'react-native';
import { DAY_MS, dateOfDay } from '@/src/core/time';
import { emptySnapshot } from '@/src/data/repo';
import { demoSnapshot } from '@/src/state/demo';
import { useToday } from '@/src/state/hooks';
import { replaceData, setClockOffset, setDeviceValue, touchDay, useApp } from '@/src/state/store';
import { Button, Card, Note, Screen, T, space } from '@/src/ui';

/**
 * Entwickler-Menü: Datum verschieben („am Folgetag eintippen“ ausprobieren) und einen
 * Demo-Lernstand laden, um spätere Stufen zu sehen.
 */
export function DevScreen() {
  const offset = useApp((s) => s.clockOffset);
  const deviceId = useApp((s) => s.deviceId);
  const newPerDay = useApp((s) => s.settings.newPerDay);
  const today = useToday();
  // Abgeglichene Profile sind gesperrt: Sonst landete ein Test-Lernstand auf dem Server und allen Geräten
  const connected = useApp((s) => !!s.profile?.remote);
  const [busy, setBusy] = useState(false);
  const days = Math.round(offset / DAY_MS);
  const shift = (d: number) => {
    setClockOffset((days + d) * DAY_MS);
    touchDay();
  };
  const demo = async (n: number) => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    await replaceData(n === 0 ? emptySnapshot() : demoSnapshot({ days: n, today, newPerDay, deviceId, skipEvery: 11 }));
    // merken: Ein Profil mit Demo-Stand lässt sich nicht mit dem Server verbinden
    const profileId = useApp.getState().profile?.id;
    if (profileId) setDeviceValue(`demo:${profileId}`, n > 0);
    touchDay();
    setBusy(false);
  };
  return (
    <Screen back title="Entwickler">
      {connected ? (
        <Note tone="warn" title="Gesperrt für dieses Profil">
          Dieses Profil gleicht mit dem Server ab. Damit kein Test-Lernstand auf die anderen Geräte gelangt, lassen sich Datum und Demo-Stand hier nicht ändern. Leg zum Ausprobieren ein eigenes Profil an.
        </Note>
      ) : null}
      <Card>
        <T v="heading">Datum</T>
        <T c="muted" testID="dev-date">
          Lerntag: {dateOfDay(today).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {days ? ` (${days > 0 ? '+' : ''}${days} Tage)` : ''}
        </T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="+1 Tag" variant="soft" flex disabled={connected} onPress={() => shift(1)} testID="dev-plus-1" />
          <Button label="+7 Tage" variant="soft" flex disabled={connected} onPress={() => shift(7)} testID="dev-plus-7" />
          <Button label="Zurücksetzen" variant="outline" flex disabled={!days} onPress={() => shift(-days)} testID="dev-reset-date" />
        </View>
        <T v="small" c="muted">
          Verschiebt nur die Uhr der App. Ein neuer Lerntag beginnt um 4 Uhr morgens.
        </T>
      </Card>
      <Card>
        <T v="heading">Demo-Lernstand</T>
        <T c="muted">Spielt mit der echten Lernlogik Lerntage durch und ersetzt den Lernstand dieses Profils.</T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="10 Tage" variant="soft" flex loading={busy} disabled={connected} onPress={() => void demo(10)} testID="dev-demo-10" />
          <Button label="45 Tage" variant="soft" flex loading={busy} disabled={connected} onPress={() => void demo(45)} testID="dev-demo-45" />
          <Button label="100 Tage" variant="soft" flex loading={busy} disabled={connected} onPress={() => void demo(100)} testID="dev-demo-100" />
        </View>
        <Button label="Lernstand leeren" variant="danger" wide loading={busy} disabled={connected} onPress={() => void demo(0)} testID="dev-clear" />
        <Note tone="warn">Der bisherige Lernstand dieses Profils geht dabei verloren. Vorher im Profil eine Sicherung speichern.</Note>
      </Card>
    </Screen>
  );
}
