/**
 * Monolog dreimal: dasselbe Thema dreimal erzählen, mit 90, 60 und 45 Sekunden. Weniger Zeit
 * bringt weniger Zögern. Auf Wunsch schreibt die Spracherkennung mit. Danach eine
 * Selbsteinschätzung in einem Satz, mit KI dazu die wichtigsten Fehler.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { Monolog } from '@/src/content/schema';
import { newId } from '@/src/core/time';
import type { Conversation } from '@/src/core/types';
import { ai } from '@/src/services/ai';
import { feedback as tone } from '@/src/services/feedback';
import { useListen } from '@/src/services/listen';
import type { Feedback } from '@/src/shared/api';
import { useStudyTimer } from '@/src/state/hooks';
import { logActivity, now, saveConversation } from '@/src/state/store';
import { Button, Card, Chip, Empty, Field, Note, ProgressBar, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { ErrorList, LaterNote, NewWords, OwnSentence, PhraseList, countWords, formatClock, useAi, useWorkLevel } from './shared';

export const MONOLOG_SECONDS = [90, 60, 45] as const;

const SELF = ['Flüssiger als beim ersten Mal.', 'Etwa gleich wie beim ersten Mal.', 'Mir haben oft Wörter gefehlt.', 'Schwieriger als gedacht.'];

export function MonologScreen() {
  useStudyTimer('speak');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [run, setRun] = useState(0);
  const monolog = SPEAKWRITE.monologs.find((m) => m.id === id);
  if (!monolog)
    return (
      <Screen back title="Monolog" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Dieses Thema gibt es nicht" />
      </Screen>
    );
  return <Monologue key={`${monolog.id}-${run}`} monolog={monolog} onRestart={() => setRun((r) => r + 1)} />;
}

type Phase = 'ready' | 'running' | 'paused' | 'assess';

function Monologue({ monolog, onRestart }: { monolog: Monolog; onRestart: () => void }) {
  const { c } = useTheme();
  const work = useWorkLevel();
  const aiOn = useAi();
  const listen = useListen();
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [left, setLeft] = useState<number>(MONOLOG_SECONDS[0]);
  const [spoken, setSpoken] = useState<number[]>([]);
  const [texts, setTexts] = useState<string[]>([]);
  const [transcribe, setTranscribe] = useState(false);
  const [self, setSelf] = useState('');
  const [saved, setSaved] = useState(false);
  const [review, setReview] = useState<Feedback | 'loading' | 'failed' | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [startedAt] = useState(() => now());
  const startMs = useRef(0);
  const recording = useRef(-1);
  const duration = MONOLOG_SECONDS[round];

  // Mitschrift der Runde, die gerade aufgenommen wurde
  useEffect(() => {
    if (!listen.result || recording.current < 0) return;
    const at = recording.current;
    const text = listen.result.text;
    setTexts((t) => {
      const n = [...t];
      n[at] = text;
      return n;
    });
  }, [listen.result]);

  const stop = (auto: boolean) => {
    const used = Math.min(duration, Math.round((Date.now() - startMs.current) / 1000));
    setSpoken((s) => {
      const n = [...s];
      n[round] = used;
      return n;
    });
    setLeft(0);
    setPhase('paused');
    if (recording.current >= 0) listen.stop();
    if (auto) tone('done');
  };

  useEffect(() => {
    if (phase !== 'running') return undefined;
    const timer = setInterval(() => {
      const rest = duration - (Date.now() - startMs.current) / 1000;
      if (rest <= 0) stop(true);
      else setLeft(Math.ceil(rest));
    }, 250);
    return () => clearInterval(timer);
    // läuft, solange die Runde läuft
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);

  const start = () => {
    startMs.current = Date.now();
    setLeft(duration);
    setPhase('running');
    if (transcribe && listen.available) {
      recording.current = round;
      void listen.start({ continuous: true });
    } else recording.current = -1;
  };

  const nextRound = () => {
    if (round + 1 < MONOLOG_SECONDS.length) {
      setRound(round + 1);
      setLeft(MONOLOG_SECONDS[round + 1]);
      setPhase('ready');
      listen.reset();
    } else finish();
  };

  const transcript = (assessment: string): Conversation['transcript'] => [
    ...MONOLOG_SECONDS.map((secs, i) => ({ who: 'me' as const, fr: texts[i]?.trim() ?? '', de: `Runde ${i + 1} · ${formatClock(spoken[i] ?? 0)} von ${formatClock(secs)}` })),
    ...(assessment.trim() ? [{ who: 'me' as const, fr: assessment.trim(), de: 'Selbsteinschätzung' }] : []),
  ];

  const finish = () => {
    setPhase('assess');
    const rounds = spoken.filter((s) => s > 0).length;
    logActivity({ kind: 'monolog', refId: monolog.id, correct: rounds, total: MONOLOG_SECONDS.length });
    const doc: Conversation = {
      id: newId('c'),
      scenarioId: monolog.id,
      kind: 'monolog',
      startedAt,
      durationSec: spoken.reduce((a, b) => a + b, 0),
      transcript: transcript(''),
      errors: [],
      newWords: [],
    };
    saveConversation(doc);
    setConversation(doc);
    const said = texts.filter((t) => t?.trim());
    if (aiOn && said.length) {
      setReview('loading');
      void ai({ kind: 'feedback', level: monolog.level, history: said.map((fr) => ({ who: 'me' as const, fr })) }).then((r) => {
        if (!r) {
          setReview('failed');
          return;
        }
        setReview(r);
        setConversation((d) => {
          if (!d) return d;
          const next = { ...d, errors: r.errors, newWords: r.newWords };
          saveConversation(next);
          return next;
        });
      });
    }
  };

  // Die Mitschrift der letzten Runde kann nach dem Stopp noch nachkommen
  useEffect(() => {
    if (phase !== 'assess') return;
    setConversation((d) => {
      if (!d) return d;
      const next = { ...d, transcript: transcript(saved ? self : '') };
      saveConversation(next);
      return next;
    });
    // nur, wenn sich die Mitschrift ändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts]);

  const saveSelf = () => {
    if (!conversation) return;
    const next = { ...conversation, transcript: transcript(self) };
    saveConversation(next);
    setConversation(next);
    setSaved(true);
  };

  const header = (
    <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
      {MONOLOG_SECONDS.map((secs, i) => (
        <Chip key={i} label={`Runde ${i + 1} · ${formatClock(secs)}`} tone={spoken[i] ? 'success' : i === round && phase !== 'assess' ? 'primary' : 'muted'} icon={spoken[i] ? 'check' : undefined} />
      ))}
    </View>
  );

  if (phase === 'assess') {
    const said = texts.filter((t) => t?.trim()).length;
    return (
      <Screen
        key="assess"
        back
        title="Monolog"
        onBack={() => goBack('/sprechen')}
        footer={
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch einmal" variant="soft" flex onPress={onRestart} testID="mo-again" />
            <Button label={saved ? 'Fertig' : 'Speichern'} flex onPress={saved ? () => goBack('/sprechen') : saveSelf} testID="mo-save" />
          </View>
        }>
        {header}
        <Card testID="mo-summary">
          <T v="heading">Drei Runden geschafft</T>
          {MONOLOG_SECONDS.map((secs, i) => {
            const words = countWords(texts[i] ?? '');
            return (
              <View key={i} style={{ gap: 2 }}>
                <T w="600">{`Runde ${i + 1}: ${formatClock(spoken[i] ?? 0)} von ${formatClock(secs)}${words ? `, ${words} Wörter` : ''}${words && (spoken[i] ?? 0) >= 15 ? ` (${Math.round((words / (spoken[i] ?? secs)) * 60)} pro Minute)` : ''}`}</T>
                {texts[i]?.trim() ? (
                  <T v="small" c="muted">
                    {texts[i]}
                  </T>
                ) : null}
              </View>
            );
          })}
          {said === 0 ? (
            <T v="small" c="muted">
              Ohne Mitschrift. Das ist in Ordnung: Es geht ums Sprechen.
            </T>
          ) : null}
        </Card>

        <Section title="Wie lief es?">
          <T v="small" c="muted">
            Ein Satz genügt. Er steht später im Verlauf.
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {SELF.map((s, i) => (
              <Chip key={s} label={s} active={self === s} onPress={() => setSelf(s)} testID={`mo-self-${i}`} />
            ))}
          </View>
          <Field value={self} onChangeText={(t) => { setSelf(t); setSaved(false); }} placeholder="Dein Satz, zum Beispiel: Weniger gezögert." testID="mo-self" />
          {saved ? (
            <Note tone="success" icon="check">
              <T v="small" testID="mo-saved">
                Gespeichert. Du findest den Monolog im Verlauf.
              </T>
            </Note>
          ) : null}
        </Section>

        {review === 'loading' ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <T c="muted">Die KI sieht sich deine Mitschrift an …</T>
          </View>
        ) : review && review !== 'failed' ? (
          <>
            <Note tone="info" icon="chat">
              {review.comment}
            </Note>
            <Section title="Die wichtigsten Fehler">
              <ErrorList errors={review.errors} source="conversation" testPrefix="mo-error" />
            </Section>
            {review.newWords.length ? (
              <Section title="Neue Wörter">
                <NewWords words={review.newWords} testPrefix="mo-word" />
              </Section>
            ) : null}
          </>
        ) : (
          <>
            <Section title="Zum Vergleich: nützliche Sätze">
              <PhraseList phrases={monolog.useful} save="conversation" testPrefix="mo-useful" />
            </Section>
            <OwnSentence source="conversation" picks={texts.filter((t) => t?.trim())} testID="mo-own" />
          </>
        )}
      </Screen>
    );
  }

  const running = phase === 'running';
  return (
    <Screen
      back
      title="Monolog"
      onBack={() => goBack('/sprechen')}
      footer={
        phase === 'paused' ? (
          <Button label={round + 1 < MONOLOG_SECONDS.length ? `Runde ${round + 2}: ${MONOLOG_SECONDS[round + 1]} Sekunden` : 'Auswertung'} wide size="l" onPress={nextRound} testID="mo-next" />
        ) : (
          <Button label={running ? 'Stopp' : 'Start'} icon={running ? 'stop' : 'play'} variant={running ? 'danger' : 'primary'} wide size="l" onPress={running ? () => stop(false) : start} testID="mo-toggle" />
        )
      }>
      {header}
      <LaterNote level={monolog.level} work={work.level} />
      <Card>
        <T v="heading" testID="mo-topic">
          {monolog.topic}
        </T>
        {monolog.prompts.map((p, i) => (
          <T key={i} v="small">{`• ${p}`}</T>
        ))}
      </Card>

      <Card style={{ alignItems: 'center' }}>
        <T v="caption" c="muted">
          {`Runde ${round + 1} von 3`}
        </T>
        <T v="display" c={running && left <= 10 ? 'warn' : 'text'} testID="mo-timer">
          {formatClock(phase === 'ready' ? duration : left)}
        </T>
        <View style={{ alignSelf: 'stretch' }}>
          <ProgressBar value={phase === 'ready' ? 1 : left / duration} color={running && left <= 10 ? 'warn' : 'primary'} />
        </View>
        <T v="small" c="muted" center>
          {phase === 'ready'
            ? round === 0
              ? 'Erzähl frei zum Thema. Die Leitfragen helfen. Fehler sind erlaubt, einfach weitersprechen.'
              : 'Dasselbe Thema noch einmal, mit weniger Zeit. Versuch, alles Wichtige wieder unterzubringen.'
            : running
              ? 'Sprich laut. Stopp, wenn du fertig bist.'
              : 'Runde geschafft.'}
        </T>
        {running && recording.current >= 0 ? (
          <T v="small" c="primary" center testID="mo-partial">
            {listen.partial || 'Ich höre zu …'}
          </T>
        ) : null}
        {phase === 'paused' && texts[round] ? (
          <T v="small" c="muted" center>
            {texts[round]}
          </T>
        ) : null}
      </Card>

      {listen.available ? (
        <Button
          label={transcribe ? 'Mitschrift: an' : 'Mitschrift: aus'}
          icon="mic"
          variant={transcribe ? 'soft' : 'outline'}
          size="s"
          disabled={running}
          onPress={() => setTranscribe((t) => !t)}
          testID="mo-transcribe"
        />
      ) : null}
      {listen.error ? <Note tone="warn">{listen.error}</Note> : null}

      <Section title="Nützliche Sätze">
        <PhraseList phrases={monolog.useful} testPrefix="mo-phrase" />
      </Section>
    </Screen>
  );
}
