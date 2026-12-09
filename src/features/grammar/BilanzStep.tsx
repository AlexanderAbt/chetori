/**
 * 6. Bilanz: kurzer Test ohne Hilfen. Bestanden (ab 80 %) schließt die Einheit ab, direkt gemacht
 * wird sie übersprungen. Jeder Fehler wird eine Wiederholungskarte im Vokabeltrainer.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { UNITS } from '@/src/content/pack';
import type { PackedUnit } from '@/src/content/types';
import { PASS_SCORE, STEP_LABEL, bilanzResult, currentUnit } from '@/src/core/grammar/unlock';
import { ai } from '@/src/services/ai';
import { feedback } from '@/src/services/feedback';
import { useStudyTimer } from '@/src/state/hooks';
import { addSentence, saveResults, today, updateUnit, useApp } from '@/src/state/store';
import { Button, Card, Icon, Note, Stat, T, goBack, space, useKeys } from '@/src/ui';
import { ExercisePlayer, SolutionRow } from './exercise';
import { StepFrame, goStep } from './LearnSteps';
import { bilanzRound, percent, resultOf, sentenceFromError, type Outcome } from './model';

type Phase = 'intro' | 'run' | 'checking' | 'review' | 'result';

export function BilanzStep({ unit, direct }: { unit: PackedUnit; direct: boolean }) {
  const items = useMemo(() => bilanzRound(unit), [unit]);
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  /** Selbstbewertung offener Übersetzungen: Index → richtig? */
  const [self, setSelf] = useState<Record<number, boolean>>({});
  const [summary, setSummary] = useState<{ score: number; passed: boolean; cards: number } | null>(null);
  useStudyTimer('grammar', phase !== 'result');

  const finish = (list: Outcome[]) => {
    const right = list.filter((o) => o.correct).length;
    const result = bilanzResult(right, list.length);
    saveResults(items.map((item, i) => resultOf(item, list[i])));
    const day = today();
    updateUnit(unit.id, direct && result.passed ? { bilanz: { day, ...result }, skipped: true } : { bilanz: { day, ...result } });
    // Fehler werden Wiederholungskarten (außer bei einem nicht bestandenen Test vor der Einheit)
    let cards = 0;
    if (!(direct && !result.passed)) {
      items.forEach((item, i) => {
        if (list[i].correct || item.kind !== 'exercise') return;
        addSentence(sentenceFromError(item.ex, unit.id, list[i]));
        cards++;
      });
    }
    if (result.passed) feedback('done');
    setOutcomes(list);
    setSummary({ ...result, cards });
    setPhase('result');
  };

  /** Übersetzungen, die die hinterlegten Lösungen nicht kennen: erst die KI, sonst selbst prüfen. */
  const afterTest = async (list: Outcome[]) => {
    const open = list.map((o, i) => (o.uncertain ? i : -1)).filter((i) => i >= 0);
    if (open.length === 0) {
      finish(list);
      return;
    }
    setPhase('checking');
    const answers = await Promise.all(
      open.map((i) => {
        const item = items[i];
        if (item.kind !== 'exercise' || item.ex.type !== 'translate') return Promise.resolve(null);
        return ai({ kind: 'translation', de: item.ex.de, solutions: item.ex.answers, given: list[i].given });
      }),
    );
    const next = [...list];
    open.forEach((i, k) => {
      const a = answers[k];
      if (a) next[i] = a.ok ? { ...next[i], correct: true, kind: 'correct', uncertain: false, why: a.why || undefined } : { ...next[i], uncertain: false, why: a.why || undefined };
    });
    if (next.some((o) => o.uncertain)) {
      setOutcomes(next);
      setPhase('review');
    } else finish(next);
  };

  if (phase === 'intro') return <Intro unit={unit} direct={direct} count={items.length} onStart={() => setPhase('run')} />;

  if (phase === 'run') {
    const item = items[index];
    return (
      <ExercisePlayer
        key={`bilanz-${index}`}
        item={item}
        mode="bilanz"
        position={index}
        total={items.length}
        title={STEP_LABEL.bilanz}
        onClose={() => goBack(`/einheit?id=${unit.id}`)}
        onDone={(o) => {
          const list = [...outcomes, o];
          setOutcomes(list);
          if (index + 1 < items.length) setIndex(index + 1);
          else void afterTest(list);
        }}
      />
    );
  }

  if (phase === 'checking') {
    return (
      <StepFrame unit={unit} step="bilanz">
        <Note tone="info" icon="clock">
          Deine Übersetzungen werden geprüft …
        </Note>
      </StepFrame>
    );
  }

  if (phase === 'review') {
    const open = outcomes.map((o, i) => (o.uncertain ? i : -1)).filter((i) => i >= 0);
    const ready = open.every((i) => self[i] !== undefined);
    return (
      <StepFrame
        unit={unit}
        step="bilanz"
        footer={
          <Button
            label="Auswerten"
            wide
            size="l"
            disabled={!ready}
            onPress={() => finish(outcomes.map((o, i) => (o.uncertain ? { ...o, uncertain: false, correct: self[i] === true, kind: self[i] ? 'correct' : 'wrong', self: self[i] === true } : o)))}
            testID="bilanz-evaluate"
          />
        }>
        <T v="heading">Prüf selbst</T>
        <T c="muted">Für diese Übersetzungen kennt die App nur bestimmte Lösungen. Vergleiche: War deine Antwort auch richtig?</T>
        {open.map((i) => {
          const item = items[i];
          if (item.kind !== 'exercise' || item.ex.type !== 'translate') return null;
          return (
            <Card key={i} testID={`bilanz-review-${i}`}>
              <T v="small" c="muted">
                {item.ex.de}
              </T>
              <T w="600">Deine Antwort: {outcomes[i].given}</T>
              <T v="small">Lösungen: {item.ex.answers.join(' · ')}</T>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button label="Ja, richtig" flex variant={self[i] === true ? 'primary' : 'outline'} onPress={() => setSelf((s) => ({ ...s, [i]: true }))} testID={`bilanz-self-yes-${i}`} />
                <Button label="Nein" flex variant={self[i] === false ? 'danger' : 'outline'} onPress={() => setSelf((s) => ({ ...s, [i]: false }))} testID={`bilanz-self-no-${i}`} />
              </View>
            </Card>
          );
        })}
      </StepFrame>
    );
  }

  const retry = () => {
    setIndex(0);
    setOutcomes([]);
    setSelf({});
    setSummary(null);
    setPhase('intro');
  };
  return <Result unit={unit} direct={direct} outcomes={outcomes} summary={summary!} items={items} onRetry={retry} />;
}

function Intro({ unit, direct, count, onStart }: { unit: PackedUnit; direct: boolean; count: number; onStart: () => void }) {
  useKeys({ Enter: onStart });
  return (
    <StepFrame unit={unit} step="bilanz" footer={<Button label="Test starten" wide size="l" icon="target" onPress={onStart} testID="bilanz-start" />}>
      <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
        <Icon name="target" size={40} color="primary" />
        <T v="title" center>
          {direct ? 'Bilanz-Test direkt' : 'Bilanz-Test'}
        </T>
        <T c="muted" center>
          {unit.grammar}
        </T>
      </View>
      <Card>
        <T>
          {count} Aufgaben, ohne Hinweise und ohne Zwischenstand. Bestanden ab {percent(PASS_SCORE)}.
        </T>
        <T v="small" c="muted">
          {direct
            ? 'Bestehst du, gilt die Einheit als geschafft und du kannst sie überspringen. Sonst arbeitest du sie ganz normal durch.'
            : 'Bestehst du, ist die Einheit geschafft. Jeder Fehler wird eine Wiederholungskarte im Vokabeltrainer.'}
        </T>
      </Card>
    </StepFrame>
  );
}

function Result({
  unit,
  direct,
  outcomes,
  summary,
  items,
  onRetry,
}: {
  unit: PackedUnit;
  direct: boolean;
  outcomes: Outcome[];
  summary: { score: number; passed: boolean; cards: number };
  items: ReturnType<typeof bilanzRound>;
  onRetry: () => void;
}) {
  const units = useApp((s) => s.units);
  const following = currentUnit(UNITS, units);
  const right = outcomes.filter((o) => o.correct).length;
  const wrong = items.map((item, i) => ({ item, outcome: outcomes[i] })).filter((x) => !x.outcome.correct);
  const primary = summary.passed
    ? following && following.id !== unit.id
      ? { label: `Nächste Einheit: ${following.title}`, go: () => router.replace(`/einheit?id=${following.id}` as never) }
      : { label: 'Zu den Lektionen', go: () => router.replace('/lektionen' as never) }
    : direct
      ? { label: 'Einheit durcharbeiten', go: () => goBack(`/einheit?id=${unit.id}`) }
      : { label: 'Noch eine Runde üben', go: () => goStep(unit, 'practice') };
  useKeys({ Enter: primary.go });
  return (
    <StepFrame
      unit={unit}
      step="bilanz"
      footer={
        <>
          <Button label={primary.label} wide size="l" onPress={primary.go} testID="bilanz-next" />
          <Button label="Zur Übersicht der Einheit" variant="ghost" wide onPress={() => goBack(`/einheit?id=${unit.id}`)} testID="bilanz-overview" />
        </>
      }>
      <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }} testID="bilanz-result">
        <T v="display" center c={summary.passed ? 'success' : 'text'}>
          {percent(summary.score)}
        </T>
        <T v="heading" center testID="bilanz-verdict">
          {summary.passed ? (direct ? 'Bestanden: Einheit übersprungen' : 'Bestanden: Einheit geschafft') : 'Noch nicht bestanden'}
        </T>
        <T c="muted" center>
          {summary.passed ? 'Das Thema sitzt.' : `Bestanden ist ab ${percent(PASS_SCORE)}. ${direct ? 'Die Einheit hilft dir, die Lücken zu schließen.' : 'Eine Übungsrunde, dann klappt es.'}`}
        </T>
      </View>
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${right} / ${outcomes.length}`} label="richtig" tone="success" />
          <Stat value={summary.cards} label={summary.cards === 1 ? 'neue Satzkarte' : 'neue Satzkarten'} tone="primary" />
        </View>
        {summary.cards > 0 ? (
          <T v="small" c="muted">
            Deine Fehler kommen als Satzkarten im Vokabeltrainer wieder.
          </T>
        ) : null}
      </Card>
      {wrong.length > 0 ? (
        <Card testID="bilanz-errors">
          <T v="heading">Deine Fehler</T>
          {wrong.map(({ item, outcome }) => (
            <SolutionRow key={item.key} item={item} outcome={outcome} />
          ))}
        </Card>
      ) : null}
      {!summary.passed && !direct ? (
        <Button label="Test noch einmal" variant="outline" onPress={onRetry} testID="bilanz-retry" />
      ) : null}
    </StepFrame>
  );
}
