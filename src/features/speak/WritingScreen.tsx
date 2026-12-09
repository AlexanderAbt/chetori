/**
 * Texte schreiben: Aufgabe mit Punkten, die vorkommen sollen, Wortzähler und Mindestlänge wie im
 * DELF. Mit KI: verbesserter Text, die wichtigsten Fehler (je Fehler eine Satzkarte), neue
 * Wörter. Ohne KI: Musterlösung daneben, Punkte zum Abhaken, eigene Sätze als Satzkarte.
 * Der Entwurf bleibt erhalten, wenn man die Seite verlässt (siehe drafts.ts).
 */
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { WritingTask } from '@/src/content/schema';
import { newId } from '@/src/core/time';
import type { Writing } from '@/src/core/types';
import { ai } from '@/src/services/ai';
import type { Correction } from '@/src/shared/api';
import { useStudyTimer } from '@/src/state/hooks';
import { now, saveWriting } from '@/src/state/store';
import { Button, Card, Chip, Empty, Field, Note, ProgressBar, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { clearDraft, getDraft, setDraft } from './drafts';
import { ErrorList, LaterNote, NewWords, OwnSentence, PhraseList, TaskCheck, countWords, sentencesOf, useAi, useWorkLevel } from './shared';

export function WritingScreen() {
  useStudyTimer('write');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const task = SPEAKWRITE.writing.find((w) => w.id === id);
  if (!task)
    return (
      <Screen back title="Schreiben" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Diese Schreibaufgabe gibt es nicht" />
      </Screen>
    );
  return <Writer key={task.id} task={task} />;
}

/** Großes Textfeld mit Akzent-Leiste und Wortzähler. */
export function Composer({ value, onChange, min, placeholder, accents = true, testID }: { value: string; onChange: (text: string) => void; min?: number; placeholder: string; accents?: boolean; testID: string }) {
  const words = countWords(value);
  const short = min !== undefined && words < min;
  return (
    <View style={{ gap: space.s }}>
      <Field value={value} onChangeText={onChange} multiline accents={accents} placeholder={placeholder} testID={`${testID}-input`} style={{ minHeight: 260 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T v="small" c={short ? 'muted' : 'success'} w="600" testID={`${testID}-count`}>
          {min !== undefined ? `${words} von mindestens ${min} Wörtern` : `${words} Wörter`}
        </T>
        {min !== undefined && !short ? <Chip label="Mindestlänge erreicht" tone="success" icon="check" /> : null}
      </View>
      {min !== undefined ? <ProgressBar value={words / min} color={short ? 'warn' : 'success'} height={6} /> : null}
    </View>
  );
}

/** Punkte zum Abhaken. */
export function Checklist({ items, ticked, onToggle, testPrefix }: { items: readonly string[]; ticked: ReadonlySet<number>; onToggle: (i: number) => void; testPrefix: string }) {
  return (
    <View style={{ gap: space.s }}>
      {items.map((p, i) => (
        <Pressable key={i} onPress={() => onToggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: ticked.has(i) }} testID={`${testPrefix}-${i}`} hitSlop={4}>
          <TaskCheck text={p} done={ticked.has(i)} />
        </Pressable>
      ))}
    </View>
  );
}

/** Zwei Spalten am Laptop, untereinander auf dem Handy. */
export function Columns({ left, right }: { left: ReactNode; right: ReactNode }) {
  const { width } = useWindowDimensions();
  if (width < 1000)
    return (
      <>
        {left}
        {right}
      </>
    );
  return (
    <View style={{ flexDirection: 'row', gap: space.l, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: space.l }}>{left}</View>
      <View style={{ flex: 1, gap: space.l }}>{right}</View>
    </View>
  );
}

export function useWide(): boolean {
  return useWindowDimensions().width >= 1000;
}

function Writer({ task }: { task: WritingTask }) {
  const { c } = useTheme();
  const aiOn = useAi();
  const work = useWorkLevel();
  const wide = useWide();
  const [text, setText] = useState(() => getDraft(task.id));
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [showUseful, setShowUseful] = useState(false);
  const [confirmShort, setConfirmShort] = useState(false);
  const [phase, setPhase] = useState<'write' | 'review'>('write');
  const [result, setResult] = useState<Correction | 'loading' | 'failed' | null>(null);
  const [submitted, setSubmitted] = useState('');
  const words = countWords(text);
  const short = words < task.minWords;

  const change = (t: string) => {
    setText(t);
    setDraft(task.id, t);
    setConfirmShort(false);
  };
  const toggle = (i: number) =>
    setTicked((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const submit = (force = false) => {
    if (!text.trim()) return;
    if (short && !force) {
      setConfirmShort(true);
      return;
    }
    const own = text.trim();
    const doc: Writing = { id: newId('t'), taskId: task.id, at: now(), text: own, errors: [], words: countWords(own) };
    saveWriting(doc);
    clearDraft(task.id);
    setSubmitted(own);
    setPhase('review');
    setConfirmShort(false);
    if (!aiOn) return;
    setResult('loading');
    void ai({ kind: 'correct', level: task.level, task: task.task, text: own }).then((r) => {
      if (!r) {
        setResult('failed');
        return;
      }
      setResult(r);
      saveWriting({ ...doc, corrected: r.corrected, errors: r.errors });
    });
  };

  const revise = () => {
    setText(submitted);
    setDraft(task.id, submitted);
    setResult(null);
    setPhase('write');
  };
  const fresh = () => {
    setText('');
    clearDraft(task.id);
    setTicked(new Set());
    setResult(null);
    setPhase('write');
  };

  const taskCard = (
    <Card>
      <T testID="write-task">{task.task}</T>
      <T v="caption" c="muted">
        {`Mindestens ${task.minWords} Wörter, auf Französisch.`}
      </T>
    </Card>
  );

  if (phase === 'review') {
    const withAi = aiOn && result !== 'failed';
    const correction = result && typeof result === 'object' ? result : null;
    return (
      <Screen
        key="review"
        back
        title={task.title}
        onBack={() => goBack('/sprechen')}
        contentStyle={wide ? { maxWidth: 1100 } : undefined}
        footer={
          <>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button label="Überarbeiten" variant="soft" flex onPress={revise} testID="write-revise" />
              <Button label="Fertig" flex onPress={() => goBack('/sprechen')} testID="write-finish" />
            </View>
            <Button label="Neu anfangen, leeres Blatt" variant="ghost" size="s" wide onPress={fresh} testID="write-fresh" />
          </>
        }>
        <Note tone="success" icon="check">
          <T v="small" testID="write-saved">{`Gespeichert: ${countWords(submitted)} Wörter. Du findest den Text im Verlauf.`}</T>
        </Note>
        {withAi ? (
          correction ? (
            <>
              <Note tone="info" icon="chat">
                {correction.comment}
              </Note>
              <Columns
                left={
                  <Card>
                    <T v="heading">Dein Text</T>
                    <T>{submitted}</T>
                  </Card>
                }
                right={
                  <Card>
                    <T v="heading">Verbessert</T>
                    <T testID="write-corrected">{correction.corrected}</T>
                  </Card>
                }
              />
              <Section title="Die wichtigsten Fehler">
                <ErrorList errors={correction.errors} source="writing" testPrefix="write-error" />
              </Section>
              {correction.newWords.length ? (
                <Section title="Neue Wörter">
                  <NewWords words={correction.newWords} testPrefix="write-word" />
                </Section>
              ) : null}
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
              <ActivityIndicator color={c.primary} />
              <T c="muted">Die KI korrigiert deinen Text …</T>
            </View>
          )
        ) : (
          <>
            {aiOn ? <Note tone="warn">Die KI hat gerade nicht geantwortet. Vergleiche selbst mit der Musterlösung.</Note> : null}
            <Columns
              left={
                <Card>
                  <T v="heading">Dein Text</T>
                  <T testID="write-own">{submitted}</T>
                </Card>
              }
              right={
                <Card tone="surfaceAlt">
                  <T v="heading">Musterlösung</T>
                  <T testID="write-sample">{task.sample}</T>
                </Card>
              }
            />
            <Section title="Hast du an alles gedacht?">
              <Card>
                <Checklist items={task.points} ticked={ticked} onToggle={toggle} testPrefix="write-point" />
                <T v="small" c="muted">{`${ticked.size} von ${task.points.length} Punkten abgehakt`}</T>
              </Card>
            </Section>
            {task.useful.length ? (
              <Section title="Nützliche Sätze zum Vergleich">
                <PhraseList phrases={task.useful} save="writing" testPrefix="write-useful" />
              </Section>
            ) : null}
            <OwnSentence source="writing" picks={sentencesOf(submitted)} testID="write-own" />
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen
      key="write"
      back
      title={task.title}
      onBack={() => goBack('/sprechen')}
      footer={
        confirmShort ? (
          <View style={{ gap: space.s }}>
            <Note tone="warn" icon="alert">
              <T v="small" testID="write-short">{`Dein Text hat erst ${words} von ${task.minWords} Wörtern. Im DELF kostet ein zu kurzer Text Punkte.`}</T>
            </Note>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button label="Weiterschreiben" variant="soft" flex onPress={() => setConfirmShort(false)} testID="write-continue" />
              <Button label="Trotzdem abgeben" variant="outline" flex onPress={() => submit(true)} testID="write-force" />
            </View>
          </View>
        ) : (
          <Button label={aiOn ? 'Korrigieren lassen' : 'Fertig: mit Musterlösung vergleichen'} icon="check" wide size="l" disabled={!text.trim() || aiOn === null} onPress={() => submit()} testID="write-submit" />
        )
      }>
      <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
        <Chip label={task.level} tone="primary" />
        <Chip label={`mindestens ${task.minWords} Wörter`} />
        <Chip label={aiOn ? 'mit KI-Korrektur' : 'mit Musterlösung'} tone={aiOn ? 'success' : 'muted'} />
      </View>
      <LaterNote level={task.level} work={work.level} />
      {taskCard}
      <Card>
        <T v="heading">Das soll vorkommen</T>
        <Checklist items={task.points} ticked={ticked} onToggle={toggle} testPrefix="write-point" />
      </Card>
      {task.useful.length ? (
        <View style={{ gap: space.s }}>
          <Button label={showUseful ? 'Nützliche Sätze ausblenden' : `Nützliche Sätze zeigen (${task.useful.length})`} variant="ghost" size="s" icon="list" onPress={() => setShowUseful((v) => !v)} testID="write-useful-toggle" />
          {showUseful ? <PhraseList phrases={task.useful} testPrefix="write-phrase" /> : null}
        </View>
      ) : null}
      <Composer value={text} onChange={change} min={task.minWords} placeholder="Schreib hier deinen Text auf Französisch …" testID="write" />
      {text.trim() ? (
        <T v="caption" c="muted">
          Dein Entwurf bleibt erhalten, solange die App offen ist.
        </T>
      ) : null}
    </Screen>
  );
}
