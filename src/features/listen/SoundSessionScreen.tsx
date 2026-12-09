/**
 * Eine Sitzung im Laut-Training: Ein Wort eines Paars wird gesprochen, du tippst an, welches es
 * war. Die Stimme wechselt von Runde zu Runde, die Rückmeldung kommt sofort, mit beiden Wörtern
 * zum Vergleichshören.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SOUNDS } from '@/src/content/pack';
import type { SoundSession } from '@/src/content/schema';
import { feedback } from '@/src/services/feedback';
import { speak, type VoiceInfo } from '@/src/services/speech';
import { useStudyTimer } from '@/src/state/hooks';
import { logActivity, useApp } from '@/src/state/store';
import { Bubble, Button, Card, Chip, Icon, IconButton, Note, ProgressBar, Screen, Stat, T, goBack, radius, space, useKeys, useTheme } from '@/src/ui';
import { focusLabel, soundTrials, voiceIndex, type Trial } from './logic';
import { useStopOnLeave, useVoices } from './player';
import { NotFound } from './shared';

type SoundWord = SoundSession['pairs'][number]['a'];

export function SoundSessionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  useStudyTimer('listen');
  useStopOnLeave();
  const session = SOUNDS.sessions.find((s) => s.id === id);
  if (!session) return <NotFound title="Laut-Training" fallback="/laute" />;
  return <Session key={session.id} session={session} />;
}

/** Stimme und Tempo eines Durchgangs: Stimmen im Wechsel, der letzte Durchgang eines Paars etwas langsamer. */
function voiceOf(trial: Trial | undefined, voices: readonly VoiceInfo[], rate: number): { voice?: VoiceInfo; rate: number } {
  if (!trial) return { rate };
  const i = voiceIndex(trial, voices.length);
  return { voice: i >= 0 ? voices[i] : undefined, rate: trial.take === 3 ? rate * 0.85 : rate };
}

function Session({ session }: { session: SoundSession }) {
  const rate = useApp((s) => s.settings.rate);
  const voices = useVoices();
  const [phase, setPhase] = useState<'intro' | 'trial' | 'done'>('intro');
  const [trials, setTrials] = useState<Trial[]>(() => soundTrials(session.pairs.length));
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<'a' | 'b' | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const index = SOUNDS.sessions.indexOf(session);
  const nextSession = SOUNDS.sessions[index + 1];

  const trial = trials[round];
  const pair = trial ? session.pairs[trial.pair] : session.pairs[0];
  const target = trial ? pair[trial.target] : pair.a;
  const sound = voiceOf(trial, voices, rate);
  const say = (word: SoundWord) => speak(word.fr, { rate: sound.rate, voice: sound.voice?.id });

  // jede Runde spielt ihr Wort einmal vor
  useEffect(() => {
    if (phase !== 'trial') return undefined;
    const t = setTimeout(() => say(target), 300);
    return () => clearTimeout(t);
    // nur beim Rundenwechsel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);

  const pick = (side: 'a' | 'b') => {
    if (picked || !trial) return;
    const ok = side === trial.target;
    setPicked(side);
    setResults((r) => [...r, ok]);
    feedback(ok ? 'ok' : 'wrong');
  };

  const next = () => {
    if (round + 1 < trials.length) {
      setRound(round + 1);
      setPicked(null);
      return;
    }
    const correct = results.filter(Boolean).length;
    logActivity({ kind: 'sound', refId: session.id, correct, total: results.length });
    feedback('done');
    setPhase('done');
  };

  const restart = () => {
    setTrials(soundTrials(session.pairs.length));
    setRound(0);
    setPicked(null);
    setResults([]);
    setPhase('trial');
  };

  useKeys(
    {
      '1': phase === 'trial' && !picked ? () => pick('a') : undefined,
      '2': phase === 'trial' && !picked ? () => pick('b') : undefined,
      Space: phase === 'trial' ? () => say(target) : undefined,
      Enter: phase === 'intro' ? () => setPhase('trial') : phase === 'trial' && picked ? next : undefined,
    },
    phase !== 'done',
  );

  const header = { title: session.title, onBack: () => goBack('/laute') };

  if (phase === 'intro') {
    return (
      <Screen back {...header} footer={<Button label="Los geht's" wide size="l" onPress={() => setPhase('trial')} testID="sound-start" />}>
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <Chip label={`Sitzung ${index + 1} von ${SOUNDS.sessions.length}`} tone="primary" />
          <Chip label={focusLabel(session)} />
        </View>
        <T v="title">{session.title}</T>
        <T>{session.intro}</T>
        <Bubble text={session.tip} label="Tipp" />
        <View style={{ gap: space.s }}>
          <T v="heading">Die Wortpaare</T>
          <T v="small" c="muted">
            Hör sie dir vorher in Ruhe an. Danach kommt jedes Paar viermal dran, mit wechselnden Stimmen: {trials.length} Runden.
          </T>
          {session.pairs.map((p, i) => (
            <Card key={i} pad={space.m}>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <WordButton word={p.a} onPress={() => speak(p.a.fr, { rate })} testID={`sound-pair-${i}-a`} />
                <WordButton word={p.b} onPress={() => speak(p.b.fr, { rate })} testID={`sound-pair-${i}-b`} />
              </View>
            </Card>
          ))}
        </View>
      </Screen>
    );
  }

  if (phase === 'done') {
    const correct = results.filter(Boolean).length;
    const share = results.length ? correct / results.length : 0;
    // Paare mit Verwechslungen
    const confused = [...new Set(trials.filter((_, i) => results[i] === false).map((t) => t.pair))];
    return (
      <Screen
        close
        {...header}
        footer={
          <>
            {nextSession ? <Button label="Nächste Sitzung" sub={nextSession.title} wide onPress={() => router.replace(`/laut?id=${nextSession.id}` as never)} testID="sound-next-session" /> : null}
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button label="Noch einmal" variant="outline" flex onPress={restart} testID="sound-restart" />
              <Button label="Fertig" variant={nextSession ? 'soft' : 'primary'} flex onPress={() => goBack('/laute')} testID="sound-done" />
            </View>
          </>
        }>
        <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
          <T v="display" center testID="sound-result">
            {Math.round(share * 100)} %
          </T>
          <T c="muted" center>
            {share >= 0.9 ? 'Sehr sicher gehört.' : share >= 0.7 ? 'Gut. Die Paare unten lohnen noch einmal.' : 'Diese Laute brauchen noch Übung. Hör die Paare unten noch einmal in Ruhe an.'}
          </T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${correct}/${results.length}`} label="richtig erkannt" tone="success" />
          <Stat value={confused.length} label={confused.length === 1 ? 'Paar verwechselt' : 'Paare verwechselt'} tone={confused.length ? 'warn' : 'muted'} />
        </View>
        {confused.length ? (
          <View style={{ gap: space.s }}>
            <T v="heading">Noch einmal vergleichen</T>
            {confused.map((p) => (
              <Card key={p} pad={space.m}>
                <View style={{ flexDirection: 'row', gap: space.s }}>
                  <WordButton word={session.pairs[p].a} onPress={() => speak(session.pairs[p].a.fr, { rate })} testID={`sound-review-${p}-a`} />
                  <WordButton word={session.pairs[p].b} onPress={() => speak(session.pairs[p].b.fr, { rate })} testID={`sound-review-${p}-b`} />
                </View>
              </Card>
            ))}
          </View>
        ) : null}
        <Bubble text={session.tip} label="Tipp" />
      </Screen>
    );
  }

  const ok = picked ? picked === trial.target : null;
  return (
    <Screen
      close
      fixed
      {...header}
      right={
        <T c="muted" style={{ paddingRight: space.s }} testID="sound-count">
          {round + 1} / {trials.length}
        </T>
      }
      footer={picked ? <Button label={round + 1 < trials.length ? 'Weiter' : 'Ergebnis'} wide size="l" onPress={next} testID="sound-next" /> : null}>
      <ProgressBar value={(round + (picked ? 1 : 0)) / trials.length} />
      <View style={{ flex: 1, justifyContent: 'center', gap: space.xl }}>
        <View style={{ alignItems: 'center', gap: space.s }}>
          <T v="heading" center>
            Welches Wort hörst du?
          </T>
          <IconButton name="speaker" label="Noch einmal hören" size={88} bg="primarySoft" color="primary" onPress={() => say(target)} testID="sound-replay" />
          <T v="caption" c="muted" center testID="sound-voice">
            {sound.voice ? `Stimme: ${sound.voice.name}` : 'Stimme des Geräts'}
            {sound.rate < rate ? ' · etwas langsamer' : ''}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          {(['a', 'b'] as const).map((side) => (
            <Choice
              key={side}
              word={pair[side]}
              state={!picked ? 'open' : side === trial.target ? 'right' : side === picked ? 'wrong' : 'off'}
              showMeaning={!!picked}
              onPress={() => pick(side)}
              testID={`sound-pick-${side}`}
            />
          ))}
        </View>
        {picked ? (
          <View style={{ gap: space.s }}>
            {ok ? (
              <Note tone="success" icon="check" title={`Richtig: ${target.fr}`} />
            ) : (
              <Note tone="danger" title="Verwechselt">
                {`Gesprochen wurde „${target.fr}“ [${target.ipa}], nicht „${pair[picked].fr}“ [${pair[picked].ipa}]. Hör beide noch einmal im Vergleich.`}
              </Note>
            )}
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button label={pair.a.fr} icon="speaker" variant="soft" flex onPress={() => say(pair.a)} testID="sound-compare-a" />
              <Button label={pair.b.fr} icon="speaker" variant="soft" flex onPress={() => say(pair.b)} testID="sound-compare-b" />
            </View>
          </View>
        ) : (
          <T v="small" c="muted" center>
            Tippe auf das Wort, das du gehört hast. Am Laptop: 1 oder 2, Leertaste zum Wiederholen.
          </T>
        )}
      </View>
    </Screen>
  );
}

function WordButton({ word, onPress, testID }: { word: SoundWord; onPress: () => void; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${word.fr} anhören`}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.s, borderRadius: radius.m, backgroundColor: c.surfaceAlt, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="speaker" size={20} color="primary" />
      <View style={{ flex: 1 }}>
        <T w="600">{word.fr}</T>
        <T v="caption" c="muted">
          [{word.ipa}] · {word.de}
        </T>
      </View>
    </Pressable>
  );
}

function Choice({ word, state, showMeaning, onPress, testID }: { word: SoundWord; state: 'open' | 'right' | 'wrong' | 'off'; showMeaning: boolean; onPress: () => void; testID: string }) {
  const { c } = useTheme();
  const border = state === 'right' ? c.success : state === 'wrong' ? c.danger : c.border;
  const bg = state === 'right' ? c.successSoft : state === 'wrong' ? c.dangerSoft : c.surface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={word.fr}
      onPress={state === 'open' ? onPress : undefined}
      testID={testID}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 120,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        padding: space.m,
        borderRadius: radius.l,
        borderWidth: state === 'right' || state === 'wrong' ? 2 : 1,
        borderColor: border,
        backgroundColor: bg,
        opacity: state === 'off' ? 0.6 : pressed ? 0.8 : 1,
      })}>
      <T v="word" center style={{ fontSize: 28, lineHeight: 34 }}>
        {word.fr}
      </T>
      <T c="muted" center>
        [{word.ipa}]
      </T>
      {showMeaning ? (
        <T v="caption" c="muted" center>
          {word.de}
        </T>
      ) : null}
    </Pressable>
  );
}
