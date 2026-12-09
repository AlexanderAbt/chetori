/**
 * Zusammenfassen (Mediation): einen Text in der anderen Sprache zusammenfassen, Richtung laut
 * Aufgabe. Mit KI: welche Kernaussagen getroffen sind. Ohne KI: Kernaussagen zum Abhaken und
 * die Musterlösung.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { Mediation } from '@/src/content/schema';
import { newId } from '@/src/core/time';
import type { Writing } from '@/src/core/types';
import { ai } from '@/src/services/ai';
import { speakLines } from '@/src/services/speech';
import type { MediationResult } from '@/src/shared/api';
import { useStudyTimer } from '@/src/state/hooks';
import { logActivity, now, saveWriting } from '@/src/state/store';
import { Button, Card, Chip, Empty, Note, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { clearDraft, getDraft, setDraft } from './drafts';
import { ErrorList, LaterNote, TaskCheck, countWords, useAi, useRate, useWorkLevel } from './shared';
import { Checklist, Columns, Composer, useWide } from './WritingScreen';

export function MediationScreen() {
  useStudyTimer('write');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const mediation = SPEAKWRITE.mediation.find((m) => m.id === id);
  if (!mediation)
    return (
      <Screen back title="Zusammenfassen" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Diese Aufgabe gibt es nicht" />
      </Screen>
    );
  return <Mediator key={mediation.id} mediation={mediation} />;
}

function Mediator({ mediation }: { mediation: Mediation }) {
  const { c } = useTheme();
  const aiOn = useAi();
  const work = useWorkLevel();
  const rate = useRate();
  const wide = useWide();
  const toFrench = mediation.direction === 'de-fr';
  const [text, setText] = useState(() => getDraft(mediation.id));
  const [phase, setPhase] = useState<'write' | 'review'>('write');
  const [submitted, setSubmitted] = useState('');
  const [result, setResult] = useState<MediationResult | 'loading' | 'failed' | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [logged, setLogged] = useState(false);
  const [reading, setReading] = useState(false);
  const stopReading = useRef<(() => void) | null>(null);
  useEffect(() => () => stopReading.current?.(), []);

  const read = () => {
    if (reading) {
      stopReading.current?.();
      setReading(false);
      return;
    }
    setReading(true);
    stopReading.current = speakLines(mediation.text.split(/\n+/).filter(Boolean), { rate, onDone: () => setReading(false) });
  };

  const change = (t: string) => {
    setText(t);
    setDraft(mediation.id, t);
  };

  const submit = () => {
    const own = text.trim();
    if (!own) return;
    stopReading.current?.();
    setReading(false);
    const doc: Writing = { id: newId('t'), taskId: mediation.id, at: now(), text: own, errors: [], words: countWords(own) };
    saveWriting(doc);
    clearDraft(mediation.id);
    setSubmitted(own);
    setPhase('review');
    if (!aiOn) return;
    setResult('loading');
    void ai({ kind: 'mediation', level: mediation.level, direction: mediation.direction, source: mediation.text, points: mediation.points, summary: own }).then((r) => {
      if (!r) {
        setResult('failed');
        return;
      }
      setResult(r);
      const covered = mediation.points.filter((_, i) => r.covered[i]).length;
      logActivity({ kind: 'mediation', refId: mediation.id, correct: covered, total: mediation.points.length });
      setLogged(true);
      if (r.errors.length) saveWriting({ ...doc, errors: r.errors });
    });
  };

  const complete = () => {
    if (!logged) logActivity({ kind: 'mediation', refId: mediation.id, correct: ticked.size, total: mediation.points.length });
    setLogged(true);
    goBack('/sprechen');
  };

  const toggle = (i: number) =>
    setTicked((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const direction = toFrench ? 'Deutsch → Französisch' : 'Französisch → Deutsch';

  if (phase === 'review') {
    const withAi = aiOn && result !== 'failed';
    const checked = result && typeof result === 'object' ? result : null;
    return (
      <Screen
        key="review"
        back
        title="Zusammenfassen"
        onBack={() => goBack('/sprechen')}
        contentStyle={wide ? { maxWidth: 1100 } : undefined}
        footer={
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button
              label="Überarbeiten"
              variant="soft"
              flex
              onPress={() => {
                setText(submitted);
                setDraft(mediation.id, submitted);
                setResult(null);
                setPhase('write');
              }}
              testID="med-revise"
            />
            <Button label="Abschließen" flex onPress={complete} testID="med-finish" />
          </View>
        }>
        <Note tone="success" icon="check">
          <T v="small" testID="med-saved">{`Gespeichert: ${countWords(submitted)} Wörter. Du findest die Zusammenfassung im Verlauf.`}</T>
        </Note>
        {withAi && !checked ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <T c="muted">Die KI vergleicht mit den Kernaussagen …</T>
          </View>
        ) : null}
        {checked ? (
          <>
            <Note tone="info" icon="chat">
              {checked.comment}
            </Note>
            <Card>
              <T v="heading">{`${mediation.points.filter((_, i) => checked.covered[i]).length} von ${mediation.points.length} Kernaussagen getroffen`}</T>
              {mediation.points.map((p, i) => (
                <TaskCheck key={i} text={p} done={!!checked.covered[i]} />
              ))}
            </Card>
            {checked.errors.length && toFrench ? (
              <Section title="Die wichtigsten Fehler">
                <ErrorList errors={checked.errors} source="writing" testPrefix="med-error" />
              </Section>
            ) : null}
          </>
        ) : null}
        {!withAi ? (
          <>
            {aiOn ? <Note tone="warn">Die KI hat gerade nicht geantwortet. Vergleiche selbst.</Note> : null}
            <Section title="Welche Kernaussagen hast du getroffen?">
              <Card>
                <Checklist items={mediation.points} ticked={ticked} onToggle={toggle} testPrefix="med-point" />
                <T v="small" c="muted" testID="med-ticked">{`${ticked.size} von ${mediation.points.length} abgehakt`}</T>
              </Card>
            </Section>
          </>
        ) : null}
        <Columns
          left={
            <Card>
              <T v="heading">Deine Zusammenfassung</T>
              <T testID="med-own">{submitted}</T>
            </Card>
          }
          right={
            <Card tone="surfaceAlt">
              <T v="heading">Musterlösung</T>
              <T testID="med-sample">{mediation.sample}</T>
            </Card>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen
      key="write"
      back
      title="Zusammenfassen"
      onBack={() => goBack('/sprechen')}
      footer={<Button label={aiOn ? 'Prüfen lassen' : 'Fertig: mit Kernaussagen vergleichen'} icon="check" wide size="l" disabled={!text.trim() || aiOn === null} onPress={submit} testID="med-submit" />}>
      <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
        <Chip label={mediation.level} tone="primary" />
        <Chip label={direction} tone="info" />
      </View>
      <LaterNote level={mediation.level} work={work.level} />
      <T v="heading">{mediation.title}</T>
      <T c="muted">
        {toFrench
          ? 'Lies den deutschen Text und fass ihn auf Französisch zusammen, etwa 60 bis 120 Wörter. Nur das Wichtigste, in deinen eigenen Worten.'
          : 'Lies den französischen Text und fass ihn auf Deutsch zusammen, etwa 60 bis 120 Wörter. Nur das Wichtigste, in deinen eigenen Worten.'}
      </T>
      <Card tone="surfaceAlt">
        {!toFrench ? <Button label={reading ? 'Vorlesen anhalten' : 'Vorlesen'} icon={reading ? 'stop' : 'speaker'} variant="soft" size="s" onPress={read} testID="med-read" /> : null}
        <T testID="med-source">{mediation.text}</T>
      </Card>
      <Composer value={text} onChange={change} accents={toFrench} placeholder={toFrench ? 'Ta synthèse en français …' : 'Deine Zusammenfassung auf Deutsch …'} testID="med" />
      {text.trim() ? (
        <T v="caption" c="muted">
          Dein Entwurf bleibt erhalten, solange die App offen ist.
        </T>
      ) : null}
    </Screen>
  );
}
