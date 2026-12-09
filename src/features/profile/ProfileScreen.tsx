/**
 * Profil: Einstellungen, Abgleich zwischen den Geräten, Sicherung. Fortschritt und Partner-Ansicht
 * liegen eine Ebene tiefer.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { FSRS5_WEIGHTS } from '@/src/core/fsrs';
import { FIT_MIN_REVIEWS, evaluate, fitWeights, historiesOf } from '@/src/core/fsrs-fit';
import { loadForecast } from '@/src/core/vocab/stats';
import { pickBackup, restoreBackup, saveBackup } from '@/src/services/backup';
import { formatTime, parseTime, remindersSupported, setReminder } from '@/src/services/reminder';
import { connect, disconnect, syncNow, useSync } from '@/src/services/sync';
import { useToday } from '@/src/state/hooks';
import { deleteProfile, getScheduler, selectProfile, setDeviceValue, setFsrsWeights, updateProfile, updateSettings, useApp } from '@/src/state/store';
import { Button, Card, FONTS, Field, IconButton, Note, PALETTES, ProgressBar, Row, Screen, Section, Segmented, Sheet, T, applyFont, radius, setPalette, space, useTheme } from '@/src/ui';

function Toggle({ value, onChange, testID }: { value: boolean; onChange: (value: boolean) => void; testID?: string }) {
  const { c } = useTheme();
  return <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} thumbColor={c.surface} testID={testID} />;
}

/** Zahl mit Minus und Plus. */
function Stepper({ value, onChange, min, max, step = 1, label, testID }: { value: number; onChange: (value: number) => void; min: number; max: number; step?: number; label?: string; testID: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      <IconButton name="minus" label="Weniger" size={36} bg="surfaceAlt" disabled={value <= min} onPress={() => set(value - step)} testID={`${testID}-minus`} />
      <T w="600" center style={{ minWidth: 56 }} testID={`${testID}-value`}>
        {label ?? value}
      </T>
      <IconButton name="plus" label="Mehr" size={36} bg="surfaceAlt" disabled={value >= max} onPress={() => set(value + step)} testID={`${testID}-plus`} />
    </View>
  );
}

function Confirm({ visible, title, text, action, onConfirm, onClose }: { visible: boolean; title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <T c="muted">{text}</T>
      <Button label={action} variant="danger" wide onPress={onConfirm} testID="confirm-yes" />
      <Button label="Abbrechen" variant="ghost" wide onPress={onClose} testID="confirm-no" />
    </Sheet>
  );
}

function Learning() {
  const settings = useApp((s) => s.settings);
  const cards = useApp((s) => s.cards);
  const today = useToday();
  const peak = useMemo(() => Math.max(...loadForecast(cards, today, settings.newPerDay, getScheduler(), 30)), [cards, today, settings.newPerDay]);
  return (
    <Section title="Lernen">
      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row
          title="Neue Wörter pro Tag"
          sub={`In den nächsten 30 Tagen höchstens ${peak} Wiederholungen am Tag (etwa ${Math.max(1, Math.round((peak * 8) / 60))} Min.)`}
          right={<Stepper value={settings.newPerDay} min={5} max={50} step={5} onChange={(newPerDay) => updateSettings({ newPerDay })} testID="set-new" />}
        />
        <Row title="Töne" sub="Kurzer Ton bei richtig und falsch" right={<Toggle value={settings.sounds} onChange={(sounds) => updateSettings({ sounds })} testID="set-sounds" />} />
        <Row
          title="Akzente streng werten"
          sub={settings.strictAccents ? 'Ein fehlender Akzent zählt als „Nochmal“' : 'Ein fehlender Akzent zählt als „Schwer“'}
          right={<Toggle value={settings.strictAccents} onChange={(strictAccents) => updateSettings({ strictAccents })} testID="set-accents" />}
        />
        <View style={{ paddingVertical: space.m, gap: space.s }}>
          <T>Sprechtempo beim Vorlesen</T>
          <Segmented
            options={[
              { value: 0.75, label: 'langsam (0,75×)' },
              { value: 1, label: 'normal (1×)' },
            ]}
            value={settings.rate}
            onChange={(rate) => updateSettings({ rate: rate as 0.75 | 1 })}
          />
        </View>
      </Card>
    </Section>
  );
}

/** Auswahl mit Rahmen um das Gewählte. */
function Choice({ on, onPress, children, testID }: { on: boolean; onPress: () => void; children: React.ReactNode; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      testID={testID}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 42, paddingHorizontal: space.m, borderRadius: radius.m, backgroundColor: c.surfaceAlt, borderWidth: 1.5, borderColor: on ? c.text : 'transparent' }}>
      {children}
    </Pressable>
  );
}

/** Farben und Schrift zum Aussuchen. Beides gilt für dieses Gerät, nicht für den Lernstand. */
function Look() {
  const { palette, family } = useTheme();
  return (
    <Section title="Aussehen">
      <Card style={{ gap: space.m }}>
        <T v="small" w="600" c="muted">
          Farben
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {PALETTES.map((p) => (
            <Choice
              key={p.value}
              on={p.value === palette}
              testID={`look-${p.value}`}
              onPress={() => {
                setPalette(p.value);
                setDeviceValue('look:palette', p.value);
              }}>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: p.primary }} />
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: p.accent, marginLeft: -5 }} />
              </View>
              <T v="small" w={p.value === palette ? '600' : '500'}>
                {p.label}
              </T>
            </Choice>
          ))}
        </View>
        <T v="small" w="600" c="muted">
          Schrift
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {FONTS.map((f) => (
            <Choice
              key={f.value}
              on={f.value === family}
              testID={`font-${f.value}`}
              onPress={() => {
                void applyFont(f.value).then((ok) => {
                  if (ok) setDeviceValue('look:font', f.value);
                });
              }}>
              <T v="small" w={f.value === family ? '600' : '500'}>
                {f.label}
              </T>
            </Choice>
          ))}
        </View>
      </Card>
    </Section>
  );
}

const percent = (value: number) => `${Math.round(value * 100)} %`;
const lossLabel = (value: number) => value.toFixed(3).replace('.', ',');

/** Abstände an die eigenen Daten anpassen: FSRS lernt, wie schnell diese Person wirklich vergisst. */
function Spacing() {
  const reviews = useApp((s) => s.reviews);
  const custom = useApp((s) => s.fsrsWeights);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState<{ tone: 'success' | 'info'; text: string } | null>(null);
  const histories = useMemo(() => historiesOf(reviews), [reviews]);
  const current = useMemo(() => evaluate(custom ?? FSRS5_WEIGHTS, histories), [custom, histories]);
  const enough = current.count >= FIT_MIN_REVIEWS;
  const fit = async () => {
    setBusy(true);
    setNote(null);
    setProgress(0);
    // zwischen den Rechenschritten kurz Luft lassen, damit die Oberfläche flüssig bleibt
    const result = await fitWeights(histories, {
      tick: (p) => {
        setProgress(p);
        return new Promise<void>((resolve) => setTimeout(resolve, 0));
      },
    });
    if (result.better) {
      setFsrsWeights(result.weights);
      setNote({ tone: 'success', text: `Angepasst. Die Vorhersage trifft deine Antworten jetzt besser (Fehlermaß ${lossLabel(result.before.loss)} → ${lossLabel(result.after.loss)}). Die neuen Abstände gelten ab der nächsten Abfrage jeder Karte.` });
    } else {
      setFsrsWeights(null);
      setNote({ tone: 'info', text: 'Die Standardwerte passen schon gut zu dir. Es bleibt bei ihnen.' });
    }
    setBusy(false);
  };
  return (
    <Section title="Abstände der Wiederholungen">
      <Card testID="spacing">
        {enough ? (
          <>
            <T c="muted">
              Polly sagt für jede Karte vorher, ob du sie noch weißt, und plant danach den Abstand. Aus deinen {current.count} Langzeit-Abfragen lässt sich das auf dich einstellen.
            </T>
            <View style={{ flexDirection: 'row', gap: space.l }}>
              <View style={{ flex: 1 }}>
                <T v="heading" testID="spacing-predicted">
                  {percent(current.predicted)}
                </T>
                <T v="small" c="muted">
                  vorhergesagt gewusst
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T v="heading" testID="spacing-actual">
                  {percent(current.actual)}
                </T>
                <T v="small" c="muted">
                  tatsächlich gewusst
                </T>
              </View>
            </View>
            <Button label={busy ? `Rechnet … ${percent(progress)}` : custom ? 'Neu anpassen' : 'An meine Daten anpassen'} variant="soft" wide disabled={busy} onPress={() => void fit()} testID="spacing-fit" />
          </>
        ) : (
          <>
            <T c="muted">
              Polly plant die Abstände mit den Standardwerten von FSRS. Ab {FIT_MIN_REVIEWS} Langzeit-Abfragen lassen sie sich an dich anpassen.
            </T>
            <ProgressBar value={current.count / FIT_MIN_REVIEWS} />
            <T v="small" c="muted" testID="spacing-count">
              {current.count} von {FIT_MIN_REVIEWS} Abfragen
            </T>
          </>
        )}
        {note ? <Note tone={note.tone}>{note.text}</Note> : null}
        {custom ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <T v="small" c="muted" style={{ flex: 1 }} testID="spacing-custom">
              Eigene Werte sind aktiv.
            </T>
            <Button
              label="Standardwerte"
              variant="ghost"
              size="s"
              disabled={busy}
              onPress={() => {
                setFsrsWeights(null);
                setNote(null);
              }}
              testID="spacing-reset"
            />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function Reminder() {
  const reminder = useApp((s) => s.settings.reminder);
  const [denied, setDenied] = useState(false);
  const at = (reminder ? parseTime(reminder) : null) ?? { hour: 7, minute: 30 };
  const apply = async (time: string | null) => {
    updateSettings({ reminder: time });
    const ok = await setReminder(time);
    setDenied(!ok && time !== null);
    if (!ok && time !== null) updateSettings({ reminder: null });
  };
  if (!remindersSupported) {
    return (
      <Section title="Erinnerung">
        <Card>
          <T c="muted">Erinnerungen gibt es in der iPhone-App. Im Browser lassen sie sich nicht zuverlässig zustellen.</T>
        </Card>
      </Section>
    );
  }
  return (
    <Section title="Erinnerung">
      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row title="Tägliche Erinnerung" sub="Am besten zu einem festen Anlass, etwa der Zugfahrt" right={<Toggle value={reminder !== null} onChange={(on) => void apply(on ? formatTime(at.hour, at.minute) : null)} testID="set-reminder" />} last={reminder === null} />
        {reminder !== null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.m }}>
            <Stepper value={at.hour} min={0} max={23} label={`${String(at.hour).padStart(2, '0')} Uhr`} onChange={(hour) => void apply(formatTime(hour, at.minute))} testID="set-reminder-hour" />
            <Stepper value={at.minute} min={0} max={55} step={5} label={`${String(at.minute).padStart(2, '0')} Min.`} onChange={(minute) => void apply(formatTime(at.hour, minute))} testID="set-reminder-minute" />
          </View>
        ) : null}
      </Card>
      {denied ? <Note tone="warn">Mitteilungen sind für Polly nicht erlaubt. Schalte sie in den Einstellungen des iPhones ein.</Note> : null}
    </Section>
  );
}

function Together() {
  const settings = useApp((s) => s.settings);
  const hours = Math.round(settings.weeklyGoalMinutes / 60);
  return (
    <Section title="Zu zweit">
      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row
          title="Gemeinsames Wochenziel"
          sub="Lernzeit von euch beiden zusammen"
          right={<Stepper value={hours} min={1} max={40} label={`${hours} Std.`} onChange={(h) => updateSettings({ weeklyGoalMinutes: h * 60 })} testID="set-goal" />}
        />
        <Row
          title="Wochen-Challenge"
          sub="Freiwillig: Wer hat mehr Gesprächsminuten?"
          right={<Toggle value={settings.challenge} onChange={(challenge) => updateSettings({ challenge })} testID="set-challenge" />}
          last
        />
      </Card>
    </Section>
  );
}

function Sync() {
  const remote = useApp((s) => s.profile?.remote);
  const sync = useSync();
  const [address, setAddress] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await connect(address, token);
    setBusy(false);
    if (result.ok) {
      setAddress('');
      setToken('');
    } else setError(result.error);
  };
  const now = async () => {
    setBusy(true);
    await syncNow();
    setBusy(false);
  };

  if (!remote) {
    return (
      <Section title="Abgleich zwischen Geräten">
        <Card>
          <T c="muted">Der Lernstand liegt auf diesem Gerät. Mit einem eigenen Polly-Server läuft er auf allen Geräten mit, und ihr seht Serie und Fortschritt des anderen.</T>
          <Field value={address} onChangeText={setAddress} placeholder="Verbindungscode oder Adresse des Servers" autoCapitalize="none" autoCorrect={false} testID="sync-address" />
          {address.trim() && !address.includes('polly1.') ? <Field value={token} onChangeText={setToken} placeholder="Schlüssel" autoCapitalize="none" autoCorrect={false} secureTextEntry testID="sync-token" /> : null}
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button label="Verbinden" wide loading={busy} disabled={!address.trim()} onPress={() => void submit()} testID="sync-connect" />
          <T v="caption" c="muted">
            Den Verbindungscode zeigt der Server beim Anlegen eines Kontos (npm run server:user -- add Name).
          </T>
        </Card>
      </Section>
    );
  }
  const state =
    sync.status === 'syncing'
      ? 'Gleicht ab …'
      : sync.status === 'offline' || sync.status === 'error'
        ? (sync.error ?? 'Der Abgleich hat nicht geklappt.')
        : sync.lastAt
          ? `Zuletzt abgeglichen: ${new Date(sync.lastAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
          : 'Noch nicht abgeglichen';
  return (
    <Section title="Abgleich zwischen Geräten">
      <Card>
        <View style={{ gap: 2 }}>
          <T w="600" testID="sync-account">
            Verbunden als {remote.user}
          </T>
          <T v="small" c="muted">
            {remote.url}
          </T>
        </View>
        <T v="small" c={sync.status === 'error' || sync.status === 'offline' ? 'warn' : 'muted'} testID="sync-state">
          {state}
        </T>
        <T v="small" c="muted">
          {sync.health?.ai ? `Sprachmodell: ${sync.health.provider}` : 'Ohne Sprachmodell: Musterlösungen und vorbereitete Gespräche statt KI-Korrektur.'}
        </T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="Jetzt abgleichen" variant="soft" flex loading={busy || sync.status === 'syncing'} onPress={() => void now()} testID="sync-now" />
          <Button label="Trennen" variant="outline" flex onPress={() => setAsking(true)} testID="sync-disconnect" />
        </View>
      </Card>
      <Confirm
        visible={asking}
        title="Verbindung trennen?"
        text="Der Lernstand bleibt auf diesem Gerät und auf dem Server. Neue Änderungen werden nicht mehr übertragen."
        action="Trennen"
        onClose={() => setAsking(false)}
        onConfirm={() => {
          disconnect();
          setAsking(false);
        }}
      />
    </Section>
  );
}

function Backup() {
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const save = async () => {
    setBusy(true);
    setNote(null);
    try {
      await saveBackup();
    } catch {
      setNote({ tone: 'danger', text: 'Die Sicherung konnte nicht gespeichert werden.' });
    }
    setBusy(false);
  };
  const pick = async () => {
    setNote(null);
    try {
      const json = await pickBackup();
      if (json) setPending(json);
    } catch {
      setNote({ tone: 'danger', text: 'Die Datei konnte nicht gelesen werden.' });
    }
  };
  const restore = async () => {
    const json = pending;
    setPending(null);
    if (!json) return;
    try {
      await restoreBackup(json);
      setNote({ tone: 'success', text: 'Der Lernstand aus der Sicherung ist wieder da.' });
    } catch (err) {
      setNote({ tone: 'danger', text: err instanceof Error && err.message.includes('Polly') ? err.message : 'Das ist keine gültige Polly-Sicherung.' });
    }
  };
  return (
    <Section title="Sicherung">
      <Card>
        <T c="muted">Speichert den ganzen Lernstand dieses Profils als Datei.</T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="Sichern" icon="download" variant="soft" flex loading={busy} onPress={() => void save()} testID="backup-save" />
          <Button label="Einlesen" icon="upload" variant="outline" flex onPress={() => void pick()} testID="backup-load" />
        </View>
        {note ? <Note tone={note.tone}>{note.text}</Note> : null}
      </Card>
      <Confirm
        visible={pending !== null}
        title="Sicherung einlesen?"
        text="Der jetzige Lernstand dieses Profils wird durch den aus der Datei ersetzt."
        action="Lernstand ersetzen"
        onClose={() => setPending(null)}
        onConfirm={() => void restore()}
      />
    </Section>
  );
}

export function ProfileScreen() {
  const profile = useApp((s) => s.profile);
  const count = useApp((s) => s.profiles.length);
  const [name, setName] = useState(profile?.name ?? '');
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => setName(profile?.name ?? ''), [profile?.name]);
  if (!profile) return null;
  const rename = () => {
    if (name.trim()) updateProfile(profile.id, { name: name.trim() });
    setRenaming(false);
  };
  return (
    <Screen back title="Profil">
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <View style={{ flex: 1 }}>
            <T v="title" testID="profile-current">
              {profile.name}
            </T>
            <T v="small" c="muted">
              {count > 1 ? `Eins von ${count} Profilen auf diesem Gerät` : 'Jedes Profil hat seinen eigenen Lernstand'}
            </T>
          </View>
          <IconButton name="pen" label="Umbenennen" bg="surfaceAlt" onPress={() => setRenaming(true)} testID="profile-rename" />
        </View>
        <Button label="Profil wechseln" variant="soft" icon="people" wide onPress={() => void selectProfile(null)} testID="profile-switch" />
      </Card>

      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row icon="chart" title="Fortschritt" sub="Wortschatz, Textverständnis, Themen, Lernzeit" onPress={() => router.push('/fortschritt')} testID="profile-progress" />
        <Row icon="trophy" title="Probeprüfungen" sub="Meilensteine im Format des DELF" onPress={() => router.push('/pruefungen')} last testID="profile-exams" />
      </Card>

      <Look />
      <Learning />
      <Spacing />
      <Reminder />
      <Together />
      <Sync />
      <Backup />

      <Section title="Sonstiges">
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          <Row icon="settings" title="Entwickler-Menü" sub="Datum verschieben, Demo-Lernstand laden" onPress={() => router.push('/entwickler')} testID="profile-dev" />
          <Row icon="trash" title="Profil löschen" tone="danger" onPress={() => setDeleting(true)} last testID="profile-delete" />
        </Card>
      </Section>

      <Sheet visible={renaming} onClose={() => setRenaming(false)} title="Name ändern">
        <Field value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" onSubmitEditing={rename} returnKeyType="done" testID="profile-name-input" />
        <Button label="Speichern" wide disabled={!name.trim()} onPress={rename} testID="profile-name-save" />
      </Sheet>
      <Confirm
        visible={deleting}
        title={`Profil „${profile.name}“ löschen?`}
        text="Der Lernstand dieses Profils wird von diesem Gerät gelöscht. Auf einem verbundenen Server bleibt er erhalten."
        action="Profil löschen"
        onClose={() => setDeleting(false)}
        onConfirm={() => {
          setDeleting(false);
          void deleteProfile(profile.id);
        }}
      />
    </Screen>
  );
}
