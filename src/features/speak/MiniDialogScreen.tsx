/**
 * Mini-Dialog auswendig lernen, in drei Stufen:
 *   1 ganz hören und mitlesen
 *   2 die eigenen Zeilen (B) verdeckt: erst sprechen oder tippen, dann aufdecken
 *   3 nur die deutschen Stichworte: die App spricht A, man antwortet aus dem Gedächtnis
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { MiniDialog } from '@/src/content/schema';
import { checkSpoken, type DictationWord } from '@/src/core/reading';
import { frenchVoices, speak, speakLines, stopSpeaking } from '@/src/services/speech';
import { useStudyTimer } from '@/src/state/hooks';
import { logActivity } from '@/src/state/store';
import { Bubble, Button, Card, Chip, Empty, IconButton, Screen, T, goBack, radius, space, useKeys, useTheme } from '@/src/ui';
import { ChatBubble, LaterNote, SLOW, SpeakOrType, useRate, useWorkLevel } from './shared';

type Stage = 1 | 2 | 3;
type Answer = { input: string; words: DictationWord[]; ok: boolean };

const STAGES: { stage: Stage; label: string; text: string }[] = [
  { stage: 1, label: '1 Hören', text: 'Hör den ganzen Dialog und lies mit. Tipp eine Zeile an, um sie einzeln zu hören.' },
  { stage: 2, label: '2 Verdeckt', text: 'Die App spricht A. Deine Zeilen sind verdeckt: Sprich oder tipp sie, dann deck auf.' },
  { stage: 3, label: '3 Stichworte', text: 'Jetzt nur noch die deutschen Stichworte. Hör A zu und antworte aus dem Gedächtnis.' },
];

export function MiniDialogScreen() {
  useStudyTimer('speak');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const dialog = SPEAKWRITE.miniDialogs.find((d) => d.id === id);
  if (!dialog)
    return (
      <Screen back title="Mini-Dialog" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Diesen Dialog gibt es nicht" />
      </Screen>
    );
  return <DialogTrainer key={dialog.id} dialog={dialog} />;
}

function useVoices(): [string | undefined, string | undefined] {
  const [voices, setVoices] = useState<[string | undefined, string | undefined]>([undefined, undefined]);
  useEffect(() => {
    let alive = true;
    void frenchVoices().then((v) => {
      if (alive) setVoices([v[0]?.id, v[1]?.id ?? v[0]?.id]);
    });
    return () => {
      alive = false;
    };
  }, []);
  return voices;
}

function DialogTrainer({ dialog }: { dialog: MiniDialog }) {
  const work = useWorkLevel();
  const [stage, setStage] = useState<Stage>(1);
  const [round, setRound] = useState(0);
  const go = (s: Stage) => {
    stopSpeaking();
    setStage(s);
    setRound((r) => r + 1);
  };
  return (
    <Screen back title={dialog.title} onBack={() => goBack('/sprechen')} fixed>
      <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
        {STAGES.map((s) => (
          <Chip key={s.stage} label={s.label} active={stage === s.stage} onPress={() => go(s.stage)} testID={`md-stage-${s.stage}`} />
        ))}
      </View>
      {stage === 1 ? <Listen key={round} dialog={dialog} onNext={() => go(2)} work={work.level} /> : <Practice key={round} dialog={dialog} stage={stage} onNext={() => go(3)} onRepeat={() => go(stage)} />}
    </Screen>
  );
}

/** Stufe 1: ganz hören und mitlesen. */
function Listen({ dialog, onNext, work }: { dialog: MiniDialog; onNext: () => void; work: MiniDialog['level'] }) {
  const rate = useRate();
  const voices = useVoices();
  const [playing, setPlaying] = useState(-1);
  const [slow, setSlow] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const playAll = () => {
    if (playing >= 0) {
      stop.current?.();
      setPlaying(-1);
      return;
    }
    stop.current = speakLines(
      dialog.lines.map((l) => l.fr),
      { rate: slow ? SLOW : rate, voices: dialog.lines.map((l) => (l.who === 'A' ? voices[0] : voices[1])), onLine: setPlaying },
    );
  };
  useKeys({ Enter: onNext });
  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: space.m, paddingBottom: space.m }}>
        <LaterNote level={dialog.level} work={work} />
        <Card tone="surfaceAlt">
          <T v="small" c="muted">
            {STAGES[0].text}
          </T>
          <T>{dialog.scene}</T>
        </Card>
        {dialog.lines.map((l, i) => (
          <ChatBubble
            key={i}
            who={l.who === 'A' ? 'ai' : 'me'}
            label={l.who === 'A' ? 'A' : 'Du (B)'}
            fr={l.fr}
            de={l.de}
            showDe
            onSpeak={() => speak(l.fr, { rate: slow ? SLOW : rate, voice: l.who === 'A' ? voices[0] : voices[1] })}
            testID={`md-line-${i}`}
          />
        ))}
        {playing >= 0 ? (
          <T v="small" c="primary" center testID="md-playing">
            {`Zeile ${playing + 1} von ${dialog.lines.length}`}
          </T>
        ) : null}
      </ScrollView>
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label={playing >= 0 ? 'Anhalten' : 'Ganz anhören'} icon={playing >= 0 ? 'stop' : 'play'} variant="soft" flex onPress={playAll} testID="md-play" />
          <Button label={slow ? 'Langsam: an' : 'Langsam: aus'} icon="slow" variant={slow ? 'primary' : 'outline'} flex onPress={() => setSlow((s) => !s)} testID="md-slow" />
        </View>
        <Button label="Weiter: deine Zeilen verdeckt" wide size="l" onPress={onNext} testID="md-next" />
      </View>
    </>
  );
}

function Revealed({ words }: { words: DictationWord[] }) {
  const { c } = useTheme();
  return (
    <T>
      {words.map((w, i) => (
        <T key={i} style={{ color: w.ok ? c.success : c.danger }}>
          {i ? ' ' : ''}
          {w.text}
        </T>
      ))}
    </T>
  );
}

/** Stufe 2 und 3: Zeile für Zeile, A spricht die App, B ist man selbst. */
function Practice({ dialog, stage, onNext, onRepeat }: { dialog: MiniDialog; stage: 2 | 3; onNext: () => void; onRepeat: () => void }) {
  const { c } = useTheme();
  const rate = useRate();
  const voices = useVoices();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [input, setInput] = useState('');
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [logged, setLogged] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lines = dialog.lines;
  const line = lines[step];
  const mine = lines.map((l, i) => (l.who === 'B' ? i : -1)).filter((i) => i >= 0);
  const finished = step >= lines.length;

  // A-Zeilen spricht die App, danach ist man selbst dran
  useEffect(() => {
    if (!line || line.who !== 'A') return undefined;
    const at = step;
    speak(line.fr, { rate, voice: voices[0], onDone: () => setStep((s) => (s === at ? s + 1 : s)) });
    return undefined;
    // nur beim Wechsel der Zeile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (!finished || logged) return;
    const correct = mine.filter((i) => answers[i]?.ok).length;
    logActivity({ kind: 'minidialog', refId: dialog.id, correct, total: mine.length });
    setLogged(true);
  }, [finished, logged, mine, answers, dialog.id]);

  const reveal = (text: string) => {
    if (!line) return;
    const r = checkSpoken(text ? [text] : [], line.fr);
    setAnswers((a) => ({ ...a, [step]: { input: text, words: r.words, ok: !!text && r.understood } }));
    setInput('');
  };
  const advance = () => setStep((s) => s + 1);
  const answered = line ? answers[step] : undefined;
  useKeys({ Enter: line?.who === 'A' || answered ? advance : undefined }, !finished);

  const toggle = (i: number) =>
    setShown((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const correct = mine.filter((i) => answers[i]?.ok).length;

  return (
    <>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: space.m, paddingBottom: space.m }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        <Card tone="surfaceAlt">
          <T v="small" c="muted">
            {STAGES[stage - 1].text}
          </T>
          <T v="small">{dialog.scene}</T>
        </Card>
        {lines.slice(0, Math.min(step + 1, lines.length)).map((l, i) => {
          if (l.who === 'A') {
            const textShown = stage === 2 || shown.has(i);
            return (
              <ChatBubble
                key={i}
                who="ai"
                label="A"
                fr={textShown ? l.fr : `„${l.de}“`}
                de={l.de}
                showDe={stage === 2 && shown.has(i)}
                onToggleDe={() => toggle(i)}
                onSpeak={() => speak(l.fr, { rate, voice: voices[0] })}
                testID={`md-line-${i}`}
              />
            );
          }
          const a = answers[i];
          if (!a)
            return (
              <View key={i} style={{ alignItems: 'flex-end', gap: 2 }} testID={`md-line-${i}`}>
                <T v="caption" c="muted">
                  Du (B)
                </T>
                <View style={{ maxWidth: '88%', borderRadius: radius.l, borderWidth: 2, borderStyle: 'dashed', borderColor: c.primary, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.xs }}>
                  {stage === 3 ? <T testID="md-cue">{l.de}</T> : <T c="muted">Deine Zeile ist verdeckt.</T>}
                  {stage === 2 ? <Bubble label="Auf Deutsch" text={l.de} /> : null}
                </View>
              </View>
            );
          return (
            <View key={i} style={{ alignItems: 'flex-end', gap: 2 }} testID={`md-line-${i}`}>
              <T v="caption" c="muted">
                Du (B)
              </T>
              <View style={{ maxWidth: '88%', borderRadius: radius.l, backgroundColor: c.primarySoft, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.xs }}>
                <Revealed words={a.words} />
                <T v="small" c="muted">
                  {a.input ? `Du: ${a.input}` : 'Ohne Antwort aufgedeckt'}
                </T>
              </View>
              <View>
                <Chip label={a.ok ? 'gekonnt' : 'noch üben'} tone={a.ok ? 'success' : 'warn'} icon={a.ok ? 'check' : 'refresh'} />
              </View>
            </View>
          );
        })}
        {finished ? (
          <Card testID="md-summary">
            <T v="heading">{`${correct} von ${mine.length} deiner Zeilen gekonnt`}</T>
            <T c="muted">{correct === mine.length ? (stage === 2 ? 'Bereit für Stufe 3: nur noch Stichworte.' : 'Du kannst den Dialog auswendig. Sehr gut!') : 'Wiederhole die Stufe, bis alle Zeilen sitzen.'}</T>
          </Card>
        ) : null}
      </ScrollView>
      <View style={{ gap: space.s }}>
        {finished ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Stufe wiederholen" variant="soft" flex onPress={onRepeat} testID="md-repeat" />
            {stage === 2 ? <Button label="Weiter zu Stufe 3" flex onPress={onNext} testID="md-next" /> : <Button label="Fertig" flex onPress={() => goBack('/sprechen')} testID="md-finish" />}
          </View>
        ) : line.who === 'A' ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <IconButton name="slow" label="Langsamer anhören" color="primary" bg="primarySoft" size={48} onPress={() => speak(line.fr, { rate: SLOW, voice: voices[0] })} testID="md-slow" />
            <View style={{ flex: 1 }}>
              <Button label="Weiter" wide onPress={advance} testID="md-continue" />
            </View>
          </View>
        ) : answered ? (
          <Button label="Weiter" wide size="l" onPress={advance} testID="md-continue" />
        ) : (
          <>
            <SpeakOrType value={input} onChange={setInput} onSubmit={reveal} hints={line.fr.split(/\s+/)} submitLabel="Aufdecken" submitIcon="eye" testID="md-answer" autoFocus />
            <Button label="Ohne Antwort aufdecken" variant="ghost" size="s" onPress={() => reveal('')} testID="md-reveal" />
          </>
        )}
      </View>
    </>
  );
}
