/**
 * „Einstellungen“ im Persisch-Kurs: Abgleich über GitHub (wie in Chetori), Vorsprechen und Tempo,
 * Aufnahmen und Zurücksetzen. Farben und Schrift gelten für die ganze App und stehen im Profil.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import * as audio from '@/src/persisch/audio';
import { clearFlags, reset, setFaSettings, usePersian } from '@/src/persisch/store';
import { DEFAULT_REPO, connect, forget, getCfg, syncNow, useFaSync } from '@/src/persisch/sync';
import { Button, Card, Field, Icon, Note, PageTitle, Row, Screen, Section, Segmented, Sheet, T, space, useLayout, useTheme } from '@/src/ui';
import { LanguageButton } from '../start/LanguageButton';

const VERSION = '3.0.0';

function Toggle({ value, onChange, testID }: { value: boolean; onChange: (value: boolean) => void; testID?: string }) {
  const { c } = useTheme();
  return <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} thumbColor={c.surface} testID={testID} />;
}

export function SettingsScreen() {
  const { sidebar } = useLayout();
  return (
    <Screen tab>
      <PageTitle title="Einstellungen" sub="Persisch-Kurs" right={sidebar ? null : <LanguageButton />} />
      <SyncSection />
      <LearnSection />
      <RecordingsSection />
      <ProgressSection />
      <Pressable onPress={() => router.push('/profil')} accessibilityRole="link" style={{ alignSelf: 'center' }} testID="fa-to-profile">
        <T v="small" c="muted" center>
          Farben, Schrift und Profile: im Profil
        </T>
      </Pressable>
      <T v="caption" c="faint" center>
        Persisch-Kurs {VERSION} · Aufnahmen: ElevenLabs v3
      </T>
    </Screen>
  );
}

function SyncSection() {
  const sync = useFaSync();
  const profileId = usePersian((s) => s.profileId);
  const [cfg, setCfg] = useState(getCfg);
  const [repo, setRepo] = useState(() => (cfg.owner ? `${cfg.owner}/${cfg.repo}` : cfg.repo));
  const [token, setToken] = useState(cfg.token);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [how, setHow] = useState(false);

  // anderes Profil: dessen Einstellungen zeigen
  useEffect(() => {
    const c = getCfg();
    setCfg(c);
    setRepo(c.owner ? `${c.owner}/${c.repo}` : c.repo);
    setToken(c.token);
  }, [profileId]);

  const run = async () => {
    const raw = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const [owner, name] = raw.includes('/') ? raw.split('/') : ['', raw];
    if (!token.trim()) {
      setMsg('Bitte zuerst den Zugangsschlüssel einfügen.');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      if (cfg.token && cfg.token === token.trim() && cfg.owner && (!owner || owner === cfg.owner) && (name || DEFAULT_REPO) === cfg.repo) await syncNow();
      else await connect({ token: token.trim(), owner, repo: name || DEFAULT_REPO });
      const s = useFaSync.getState();
      setMsg(s.state === 'ok' ? 'Abgeglichen' : s.msg);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
    const c = getCfg();
    setCfg(c);
    setRepo(c.owner ? `${c.owner}/${c.repo}` : c.repo);
    setBusy(false);
  };

  const tone = sync.state === 'ok' ? 'success' : sync.state === 'error' ? 'danger' : 'info';
  const when = sync.at ? ` · ${new Date(sync.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : '';
  return (
    <Section title="Synchronisation">
      <Card style={{ gap: space.m }} testID="fa-sync">
        <View style={{ gap: 2 }}>
          <T v="heading">Mac und iPhone abgleichen</T>
          <T v="small" c="muted">
            Dein Persisch-Lernstand wird in einem privaten GitHub-Repo gespeichert, wie bisher in Chetori. Der Zugangsschlüssel bleibt nur auf diesem Gerät.
          </T>
        </View>
        <Note tone={tone} icon={sync.state === 'ok' ? 'check' : sync.state === 'error' ? 'alert' : 'refresh'}>
          {`${sync.msg}${when}`}
        </Note>
        <View style={{ gap: space.xs }}>
          <T v="small" w="600" c="muted">
            Privates Repo
          </T>
          <Field value={repo} onChangeText={setRepo} autoCapitalize="none" autoCorrect={false} spellCheck={false} placeholder="benutzername/chetori-fortschritt" testID="fa-sync-repo" />
        </View>
        <View style={{ gap: space.xs }}>
          <T v="small" w="600" c="muted">
            Zugangsschlüssel (Fine-grained Token)
          </T>
          <Field value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false} spellCheck={false} placeholder="github_pat_…" testID="fa-sync-token" />
        </View>
        {msg ? (
          <T v="small" c="muted" testID="fa-sync-msg">
            {msg}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Button label={cfg.token ? 'Jetzt abgleichen' : 'Verbinden'} loading={busy} onPress={() => void run()} testID="fa-sync-connect" />
          {cfg.token ? (
            <Button
              label="Schlüssel entfernen"
              variant="ghost"
              onPress={() => {
                forget();
                setCfg(getCfg());
                setToken('');
              }}
              testID="fa-sync-forget"
            />
          ) : null}
        </View>
        <Pressable onPress={() => setHow((v) => !v)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="small" w="600" c="primary">
            So bekommst du den Schlüssel
          </T>
          <View style={{ transform: [{ rotate: how ? '-90deg' : '90deg' }] }}>
            <Icon name="forward" size={14} color="primary" />
          </View>
        </Pressable>
        {how ? (
          <View style={{ gap: space.s }}>
            {[
              'github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token',
              'Name „Chetori“, Ablauf nach Wunsch (höchstens ein Jahr)',
              'Repository access: „Only select repositories“ → dein privates Fortschritts-Repo',
              'Permissions → Contents: „Read and write“ – sonst nichts',
              'Kopieren und oben einfügen. Aufs iPhone kommt er per Universeller Zwischenablage vom Mac.',
            ].map((t, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space.s }}>
                <T v="small" c="faint" style={{ width: 16 }}>
                  {i + 1}.
                </T>
                <T v="small" style={{ flex: 1 }}>
                  {t}
                </T>
              </View>
            ))}
            <T v="small" c="muted">
              Der Schlüssel gilt für dieses Gerät und dieses Profil. Auf jedem Gerät einmal eingeben.
            </T>
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function LearnSection() {
  const s = usePersian((x) => x.settings);
  return (
    <Section title="Lernen">
      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row title="Automatisch vorsprechen" sub="Neue Wörter und Sätze erklingen sofort" right={<Toggle value={s.autoplay} onChange={(autoplay) => setFaSettings({ autoplay })} testID="fa-set-autoplay" />} />
        <Row title="Pause zum Nachsprechen" sub="Nach dem Vorsprechen bist du dran" right={<Toggle value={s.speakPause} onChange={(speakPause) => setFaSettings({ speakPause })} testID="fa-set-pause" />} />
        <View style={{ paddingVertical: space.m, gap: space.s }}>
          <T>Sprechtempo</T>
          <Segmented
            options={[
              { value: 0.8, label: 'Langsamer' },
              { value: 0.9, label: 'Etwas langsamer' },
              { value: 1, label: 'Normal' },
            ]}
            value={s.rate}
            onChange={(rate) => setFaSettings({ rate })}
          />
        </View>
        <View style={{ paddingVertical: space.m, gap: space.s }}>
          <T>Karten pro Wiederholung</T>
          <Segmented options={[10, 20, 30, 50].map((n) => ({ value: n, label: String(n) }))} value={s.reviewLimit} onChange={(reviewLimit) => setFaSettings({ reviewLimit })} />
        </View>
      </Card>
    </Section>
  );
}

function RecordingsSection() {
  const all = usePersian((s) => s.progress.flagged);
  const flagged = Object.values(all).filter((f) => f.on);
  const files = audio.stats().files;
  return (
    <Section title="Aufnahmen">
      <Card style={{ gap: space.m }}>
        <T v="small" c="muted">
          {files} Aufnahmen sind in der App und laufen auch ohne Netz. Neue Aufnahmen kommen mit der nächsten Version der App dazu.
        </T>
        {flagged.length ? (
          <View style={{ gap: space.s }} testID="fa-flagged">
            <T v="small">
              <T v="small" w="700">
                {flagged.length}
              </T>{' '}
              als fehlerhaft gemerkt – werden beim nächsten Audio-Lauf neu aufgenommen:
            </T>
            <T v="small" c="muted">
              {flagged.map((f) => f.t).join(' · ')}
            </T>
            <Button label="Liste leeren" variant="ghost" size="s" onPress={clearFlags} style={{ paddingHorizontal: 0 }} />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function ProgressSection() {
  const [ask, setAsk] = useState(false);
  const [doneMsg, setDoneMsg] = useState(false);
  return (
    <Section title="Fortschritt">
      <Card style={{ gap: space.m }}>
        <T v="small" c="muted">
          Löscht Lektionen, Karten und Lerntage des Persisch-Kurses – auf allen verbundenen Geräten. Französisch bleibt unberührt.
        </T>
        {doneMsg ? (
          <T v="small" c="success" w="600">
            Fortschritt zurückgesetzt.
          </T>
        ) : null}
        <Button label="Fortschritt zurücksetzen" variant="danger" onPress={() => setAsk(true)} testID="fa-reset" />
      </Card>
      <Sheet visible={ask} onClose={() => setAsk(false)} title="Wirklich alles löschen?">
        <T c="muted">Alle Persisch-Lektionen, Karten und Lerntage gehen verloren, auch auf den anderen Geräten.</T>
        <Button
          label="Alles löschen"
          variant="danger"
          wide
          onPress={() => {
            reset();
            setAsk(false);
            setDoneMsg(true);
          }}
          testID="confirm-yes"
        />
        <Button label="Abbrechen" variant="ghost" wide onPress={() => setAsk(false)} testID="confirm-no" />
      </Sheet>
    </Section>
  );
}
