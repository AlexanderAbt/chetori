/**
 * Diktat: Satz hören (beliebig oft, auch langsam), eintippen, Abgleich Wort für Wort.
 * Ohne Text-ID: Auswahl aus Beispielsätzen bekannter Wörter und offenen Texten.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { TEXT_BY_ID, WORDS } from '@/src/content/pack';
import { checkDictation, type DictationWord } from '@/src/core/reading';
import { feedback } from '@/src/services/feedback';
import { speak } from '@/src/services/speech';
import { useKnown, useStudyTimer, useToday } from '@/src/state/hooks';
import { logActivity, useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, Field, IconButton, Note, ProgressBar, Screen, Stat, T, goBack, space, useKeys, useTheme, type FieldHandle } from '@/src/ui';
import { dictationSentences, exampleSentences, type Sentence } from './logic';
import { lineVoices, useStopOnLeave, useVoices } from './player';
import { NotFound, TextPicker } from './shared';

/** So langsam spricht „Langsam“ (das normale Tempo kommt aus den Einstellungen). */
const SLOW = 0.6;

export function DictationScreen() {
  const params = useLocalSearchParams<{ id?: string; mode?: string }>();
  useStudyTimer('listen');
  useStopOnLeave();
  if (params.id) {
    const text = TEXT_BY_ID.get(params.id);
    if (!text) return <NotFound title="Diktat" fallback="/diktat" />;
    return <Dictation key={text.id} refId={text.id} title={text.title} sentences={dictationSentences(text)} />;
  }
  if (params.mode === 'woerter') return <WordsDictation />;
  return <TextPicker route="/diktat" title="Diktat" intro="Hör einen Satz, schreib ihn auf. Danach vergleicht die App Wort für Wort. Das verbindet Laut und Schreibung." />;
}

function WordsDictation() {
  const known = useKnown();
  const day = useToday();
  // die Auswahl bleibt während des Diktats gleich, auch wenn sich der Wortschatz ändert
  const [sentences] = useState(() => exampleSentences(WORDS, known, day));
  if (sentences.length === 0) {
    return (
      <Screen back title="Diktat" onBack={() => goBack('/diktat')}>
        <Empty icon="cards" title="Noch keine Sätze" text="Lerne zuerst ein paar Wörter. Ihre Beispielsätze kommen dann hier ins Diktat." />
      </Screen>
    );
  }
  return <Dictation refId="woerter" title="Beispielsätze" sentences={sentences} />;
}

type Checked = { words: DictationWord[]; accentOnly: boolean[]; correct: number; total: number; input: string };

function Dictation({ refId, title, sentences }: { refId: string; title: string; sentences: Sentence[] }) {
  const rate = useApp((s) => s.settings.rate);
  const voices = useVoices();
  const voiceIds = useMemo(() => lineVoices(sentences, voices), [sentences, voices]);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const [results, setResults] = useState<Checked[]>([]);
  const [done, setDone] = useState(false);
  const field = useRef<FieldHandle>(null);
  const s = sentences[index];

  const play = (slow = false) => speak(s.fr, { rate: slow ? SLOW : rate, voice: voiceIds[index] });

  // jeder neue Satz wird einmal vorgespielt
  useEffect(() => {
    if (done) return undefined;
    const t = setTimeout(() => {
      play();
      field.current?.focus();
    }, 350);
    return () => clearTimeout(t);
    // nur beim Satzwechsel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  const check = () => {
    if (checked) return;
    const strict = checkDictation(input, s.fr, true);
    const loose = checkDictation(input, s.fr, false);
    const result: Checked = { words: strict.words, accentOnly: strict.words.map((w, k) => !w.ok && loose.words[k].ok), correct: strict.correct, total: strict.total, input: input.trim() };
    setChecked(result);
    setResults((r) => [...r, result]);
    field.current?.blur();
    feedback(result.correct === result.total ? 'ok' : 'wrong');
  };

  const next = () => {
    if (index + 1 < sentences.length) {
      setIndex(index + 1);
      setInput('');
      setChecked(null);
      return;
    }
    const correct = results.reduce((n, r) => n + r.correct, 0);
    const total = results.reduce((n, r) => n + r.total, 0);
    logActivity({ kind: 'dictation', refId, correct, total });
    feedback('done');
    setDone(true);
  };

  useKeys({ Enter: next }, !!checked && !done);

  if (done) {
    const correct = results.reduce((n, r) => n + r.correct, 0);
    const total = results.reduce((n, r) => n + r.total, 0);
    const perfect = results.filter((r) => r.correct === r.total).length;
    const share = total ? correct / total : 0;
    return (
      <Screen
        close
        title={title}
        onBack={() => goBack('/hoeren')}
        footer={
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch ein Diktat" variant="outline" flex onPress={() => router.replace('/diktat' as never)} testID="dictation-again" />
            <Button label="Fertig" flex onPress={() => goBack('/hoeren')} testID="dictation-done" />
          </View>
        }>
        <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
          <T v="display" center testID="dictation-result">
            {Math.round(share * 100)} %
          </T>
          <T c="muted" center>
            {share === 1 ? 'Jedes Wort richtig geschrieben.' : share >= 0.8 ? 'Fast alles richtig. Die Fehler stehen unten.' : 'Hör die Sätze ruhig öfter und langsamer an.'}
          </T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${correct}/${total}`} label="Wörter richtig" tone="primary" />
          <Stat value={`${perfect}/${results.length}`} label="Sätze fehlerfrei" tone="success" />
        </View>
        {results.some((r) => r.correct < r.total) ? (
          <Card>
            <T v="heading">Deine Fehler</T>
            {results.map((r, i) =>
              r.correct < r.total ? (
                <View key={i} style={{ gap: 2 }}>
                  <Marked words={r.words} accentOnly={r.accentOnly} />
                  <T v="small" c="muted">
                    Du: {r.input || '(nichts)'}
                  </T>
                </View>
              ) : null,
            )}
          </Card>
        ) : null}
      </Screen>
    );
  }

  const wrong = checked ? checked.total - checked.correct : 0;
  const accents = checked ? checked.accentOnly.filter(Boolean).length : 0;
  return (
    <Screen
      close
      title={title}
      onBack={() => goBack('/hoeren')}
      right={
        <T c="muted" style={{ paddingRight: space.s }} testID="dictation-count">
          {index + 1} / {sentences.length}
        </T>
      }
      footer={
        checked ? (
          <Button label={index + 1 < sentences.length ? 'Weiter' : 'Ergebnis'} wide size="l" onPress={next} testID="dictation-next" />
        ) : (
          <Button label="Prüfen" wide size="l" onPress={check} testID="dictation-check" />
        )
      }>
      <ProgressBar value={(index + (checked ? 1 : 0)) / sentences.length} />
      <View style={{ alignItems: 'center', gap: space.m, paddingVertical: space.m }}>
        <IconButton name="speaker" label="Satz anhören" size={72} bg="primarySoft" color="primary" onPress={() => play()} testID="dictation-play" />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="Noch einmal" icon="refresh" size="s" variant="outline" onPress={() => play()} testID="dictation-again-play" />
          <Button label="Langsam" icon="slow" size="s" variant="outline" onPress={() => play(true)} testID="dictation-slow" />
        </View>
        {s.who ? <Chip label={s.who} /> : null}
      </View>
      {checked ? (
        <View style={{ gap: space.m }}>
          <View style={{ gap: space.xs }}>
            <T v="caption" c="muted" w="600">
              LÖSUNG
            </T>
            <Marked words={checked.words} accentOnly={checked.accentOnly} big />
            <T v="small" c="muted">
              {s.de}
            </T>
          </View>
          {wrong ? (
            <T c="muted" testID="dictation-input-echo">
              Du: {checked.input || '(nichts)'}
            </T>
          ) : null}
          {wrong === 0 ? (
            <Note tone="success" icon="check" title="Alles richtig" />
          ) : (
            <Note tone="danger" title={`${wrong} von ${checked.total} ${checked.total === 1 ? 'Wort' : 'Wörtern'} falsch oder fehlend`}>
              {accents ? `Bei ${accents === 1 ? 'einem Wort' : `${accents} Wörtern`} fehlt nur der Akzent (gelb markiert). Akzente gehören zur Schreibung und zählen mit.` : 'Rot markiert: falsch oder vergessen. Hör den Satz noch einmal und lies mit.'}
            </Note>
          )}
        </View>
      ) : (
        <View style={{ gap: space.s }}>
          <Field
            ref={field}
            value={input}
            onChangeText={setInput}
            accents
            multiline
            blurOnSubmit
            submitBehavior="submit"
            returnKeyType="done"
            onSubmitEditing={check}
            placeholder="Schreib, was du hörst"
            testID="dictation-input"
            style={{ minHeight: 96 }}
          />
          <T v="caption" c="muted">
            Groß- und Kleinschreibung und Satzzeichen zählen nicht, Akzente schon.
          </T>
        </View>
      )}
    </Screen>
  );
}

/** Lösung mit markierten Wörtern: rot falsch oder fehlend, gelb nur der Akzent. */
function Marked({ words, accentOnly, big }: { words: DictationWord[]; accentOnly: boolean[]; big?: boolean }) {
  const { c } = useTheme();
  const v = big ? 'heading' : 'body';
  return (
    <T v={v} testID={big ? 'dictation-solution' : undefined}>
      {words.map((w, k) => (
        <Fragment key={k}>
          <T v={v} style={w.ok ? undefined : { color: accentOnly[k] ? c.warn : c.danger, textDecorationLine: 'underline' }}>
            {w.text}
          </T>
          {k < words.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </T>
  );
}
