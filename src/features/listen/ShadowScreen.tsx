/**
 * Nachsprechen (Shadowing): Satz für Satz hören und direkt nachsprechen. Mit Spracherkennung
 * zeigt die App, welche Wörter verstanden wurden; ohne sie bewertest du dich selbst.
 */
import { useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { TEXT_BY_ID, WORDS } from '@/src/content/pack';
import { checkSpoken } from '@/src/core/reading';
import { feedback } from '@/src/services/feedback';
import { useListen } from '@/src/services/listen';
import { speak, stopSpeaking } from '@/src/services/speech';
import { useKnown, useStudyTimer, useToday } from '@/src/state/hooks';
import { logActivity, useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, IconButton, Note, ProgressBar, Screen, Stat, T, goBack, space, useKeys, useTheme } from '@/src/ui';
import { dictationSentences, exampleSentences, type Sentence } from './logic';
import { lineVoices, useStopOnLeave, useVoices } from './player';
import { NotFound, TextPicker } from './shared';

const SLOW = 0.6;

export function ShadowScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  useStudyTimer('listen');
  useStopOnLeave();
  if (params.id) {
    const text = TEXT_BY_ID.get(params.id);
    if (!text) return <NotFound title="Nachsprechen" fallback="/nachsprechen" />;
    return <Shadowing key={text.id} refId={text.id} title={text.title} sentences={dictationSentences(text, 10)} />;
  }
  if (params.mode === 'woerter') return <WordsShadowing />;
  return <TextPicker route="/nachsprechen" title="Nachsprechen" intro="Hör einen Satz und sprich ihn gleich danach nach, mit derselben Melodie. Am Anfang Satz für Satz, mit Pause." />;
}

function WordsShadowing() {
  const known = useKnown();
  const day = useToday();
  const [sentences] = useState(() => exampleSentences(WORDS, known, day));
  if (sentences.length === 0) {
    return (
      <Screen back title="Nachsprechen" onBack={() => goBack('/nachsprechen')}>
        <Empty icon="cards" title="Noch keine Sätze" text="Lerne zuerst ein paar Wörter. Ihre Beispielsätze kommen dann hier zum Nachsprechen." />
      </Screen>
    );
  }
  return <Shadowing refId="woerter" title="Beispielsätze" sentences={sentences} />;
}

type Stats = { firstTry: number; repeats: number };

function Shadowing({ refId, title, sentences }: { refId: string; title: string; sentences: Sentence[] }) {
  const { c } = useTheme();
  const rate = useApp((s) => s.settings.rate);
  const voices = useVoices();
  const voiceIds = useMemo(() => lineVoices(sentences, voices), [sentences, voices]);
  const listen = useListen();
  const [index, setIndex] = useState(0);
  const [showText, setShowText] = useState(true);
  const [tries, setTries] = useState(0);
  const [stats, setStats] = useState<Stats>({ firstTry: 0, repeats: 0 });
  const [selfRate, setSelfRate] = useState(!listen.available);
  const [done, setDone] = useState(false);
  const s = sentences[index];

  const play = (slow = false) => speak(s.fr, { rate: slow ? SLOW : rate, voice: voiceIds[index] });

  useEffect(() => {
    if (done) return undefined;
    const t = setTimeout(() => play(), 350);
    return () => clearTimeout(t);
    // nur beim Satzwechsel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  const heard = useMemo(() => (listen.result ? checkSpoken([listen.result.text, ...listen.result.alternatives], s.fr) : null), [listen.result, s.fr]);
  useEffect(() => {
    if (heard) feedback(heard.understood ? 'ok' : 'wrong');
  }, [heard]);

  const again = () => {
    listen.reset();
    setTries((t) => t + 1);
    setStats((st) => ({ ...st, repeats: st.repeats + 1 }));
    play();
  };

  const next = (ok: boolean) => {
    const st = { firstTry: stats.firstTry + (ok && tries === 0 ? 1 : 0), repeats: stats.repeats };
    setStats(st);
    listen.reset();
    setTries(0);
    if (index + 1 < sentences.length) {
      setIndex(index + 1);
      return;
    }
    stopSpeaking();
    logActivity({ kind: 'shadowing', refId, correct: st.firstTry, total: sentences.length });
    feedback('done');
    setDone(true);
  };

  const restart = () => {
    listen.reset();
    setTries(0);
    setStats({ firstTry: 0, repeats: 0 });
    setIndex(0);
    setDone(false);
  };

  const record = () => {
    stopSpeaking();
    void listen.start({ hints: s.fr.split(/\s+/) });
  };

  useKeys({ Space: () => play(), Enter: selfRate ? () => next(true) : heard ? () => next(heard.understood) : undefined }, !done && !listen.listening);

  if (done) {
    return (
      <Screen
        close
        title={title}
        onBack={() => goBack('/hoeren')}
        footer={
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch einmal" variant="outline" flex onPress={restart} testID="shadow-again-all" />
            <Button label="Fertig" flex onPress={() => goBack('/hoeren')} testID="shadow-done" />
          </View>
        }>
        <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
          <T v="display" center testID="shadow-result">
            {sentences.length} Sätze
          </T>
          <T c="muted" center>
            Nachgesprochen. Je öfter du denselben Text nachsprichst, desto flüssiger wird er.
          </T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${stats.firstTry}/${sentences.length}`} label="auf Anhieb geklappt" tone="success" />
          <Stat value={stats.repeats} label="Wiederholungen" tone="primary" />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      close
      title={title}
      onBack={() => goBack('/hoeren')}
      right={
        <T c="muted" style={{ paddingRight: space.s }} testID="shadow-count">
          {index + 1} / {sentences.length}
        </T>
      }
      footer={
        selfRate ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch einmal" icon="refresh" variant="outline" flex onPress={again} testID="shadow-retry" />
            <Button label="Hat geklappt" icon="check" flex onPress={() => next(true)} testID="shadow-ok" />
          </View>
        ) : listen.listening ? (
          <Button label="Fertig gesprochen" icon="stop" wide size="l" onPress={listen.stop} testID="shadow-stop" />
        ) : heard ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch einmal" icon="refresh" variant="outline" flex onPress={again} testID="shadow-retry" />
            <Button label="Weiter" flex onPress={() => next(heard.understood)} testID="shadow-next" />
          </View>
        ) : listen.error ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Selbst bewerten" variant="outline" flex onPress={() => setSelfRate(true)} testID="shadow-self-error" />
            <Button label="Noch einmal sprechen" icon="mic" flex onPress={record} testID="shadow-record" />
          </View>
        ) : (
          <Button label="Jetzt nachsprechen" icon="mic" wide size="l" onPress={record} testID="shadow-record" />
        )
      }>
      <ProgressBar value={index / sentences.length} />
      <Card style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {s.who ? <Chip label={s.who} tone="primary" /> : null}
          <View style={{ flex: 1 }} />
          <Chip label={showText ? 'Text verdecken' : 'Text zeigen'} icon="eye" onPress={() => setShowText(!showText)} testID="shadow-toggle-text" />
        </View>
        {showText ? (
          <View style={{ gap: space.xs }}>
            {heard ? (
              <T v="heading" testID="shadow-sentence">
                {heard.words.map((w, k) => (
                  <Fragment key={k}>
                    <T v="heading" style={{ color: w.ok ? c.success : c.danger }}>
                      {w.text}
                    </T>
                    {k < heard.words.length - 1 ? ' ' : ''}
                  </Fragment>
                ))}
              </T>
            ) : (
              <T v="heading" testID="shadow-sentence">
                {s.fr}
              </T>
            )}
            <T v="small" c="muted">
              {s.de}
            </T>
          </View>
        ) : (
          <T c="muted" testID="shadow-hidden">
            Nur hören: Der Text ist verdeckt.
          </T>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <IconButton name="speaker" label="Satz anhören" size={56} bg="primarySoft" color="primary" onPress={() => play()} testID="shadow-play" />
          <Button label="Langsam" icon="slow" size="s" variant="outline" onPress={() => play(true)} testID="shadow-slow" />
        </View>
      </Card>

      {listen.listening ? (
        <Note tone="info" icon="mic" title="Ich höre zu …">
          {listen.partial || 'Sprich den Satz jetzt nach.'}
        </Note>
      ) : heard ? (
        heard.understood ? (
          <Note tone="success" icon="check" title="Verstanden">
            {`${heard.correct} von ${heard.total} Wörtern erkannt.`}
          </Note>
        ) : (
          <Note tone="warn" title="Noch nicht ganz">
            {`${heard.correct} von ${heard.total} Wörtern erkannt. Rot: Diese Wörter hat die Erkennung nicht verstanden.`}
          </Note>
        )
      ) : selfRate ? (
        <Note tone="info" icon="info">
          {`${listen.available ? 'Du bewertest dich selbst' : 'Ohne Spracherkennung bewertest du dich selbst'}: Hör zu, sprich nach, und wenn es flüssig klang, weiter.`}
        </Note>
      ) : listen.error ? (
        <Note tone="warn" icon="alert">
          {listen.error}
        </Note>
      ) : (
        <T v="small" c="muted">
          Hör den Satz, dann tippe auf „Jetzt nachsprechen“ und sprich ihn mit derselben Melodie.
        </T>
      )}
      {heard ? (
        <T v="small" c="muted" testID="shadow-heard">
          Erkannt: „{heard.heard}“
        </T>
      ) : null}
      {!selfRate && !listen.listening ? <Button label="Ohne Mikrofon: selbst bewerten" variant="ghost" size="s" onPress={() => setSelfRate(true)} testID="shadow-self" /> : null}
    </Screen>
  );
}
