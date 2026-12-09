/**
 * 4. Üben: eine Runde gemischter Übungen aus bekannten Wörtern, alte Themen eingemischt, dazu
 * Konjugations-Drill. Ist der Wortvorrat zu klein, schlägt die App erst neue Wörter vor.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { PackedUnit } from '@/src/content/types';
import { MIN_POOL, STEP_LABEL, isUnitDone, unitGate, wordsToLearn } from '@/src/core/grammar/unlock';
import { feedback } from '@/src/services/feedback';
import { useKnown, useStudyTimer } from '@/src/state/hooks';
import { now, saveResults, updateUnit, useApp } from '@/src/state/store';
import { Button, Card, Empty, Note, Stat, T, goBack, space, useKeys } from '@/src/ui';
import { ExercisePlayer, SolutionRow } from './exercise';
import { StepFrame, goStep } from './LearnSteps';
import { drillVerbs, percent, practiceRound, resultOf, stepDone, type Outcome, type RoundItem } from './model';
import { MissingWords } from './parts';

type Run = { seed: number; items: RoundItem[]; index: number; outcomes: Outcome[] };

export function PracticeStep({ unit }: { unit: PackedUnit }) {
  const known = useKnown();
  const units = useApp((s) => s.units);
  const gate = useMemo(() => unitGate(unit, units, known), [unit, units, known]);
  const [run, setRun] = useState<Run | null>(() => (gate.poolTooSmall ? null : makeRun(unit, known)));
  const [finished, setFinished] = useState(false);
  useStudyTimer('grammar', !finished);

  const start = () => {
    setFinished(false);
    setRun(makeRun(unit, known));
  };

  // Wortvorrat zu klein: erst neue Wörter vorschlagen, Üben bleibt möglich
  if (!run) return <PoolTooSmall unit={unit} onStart={start} />;

  if (run.items.length === 0) {
    return (
      <StepFrame unit={unit} step="practice">
        <Empty icon="cards" title="Noch keine Übung frei" text="Jede Übung nutzt nur Wörter, die du kennst. Lern zuerst die Wörter dieser Einheit." />
        <MissingWords unit={unit} gate={gate} words={wordsToLearn(unit, known)} testID="practice-learn-words" />
      </StepFrame>
    );
  }

  if (finished) return <Summary unit={unit} run={run} onAgain={start} />;

  const item = run.items[run.index];
  const onDone = (outcome: Outcome) => {
    saveResults([resultOf(item, outcome)]);
    const outcomes = [...run.outcomes, outcome];
    if (run.index + 1 < run.items.length) {
      setRun({ ...run, index: run.index + 1, outcomes });
      return;
    }
    // Runde geschafft: Rundenzahl und beste Quote
    const score = outcomes.filter((o) => o.correct).length / outcomes.length;
    const p = useApp.getState().units.get(unit.id);
    updateUnit(unit.id, { practiceRounds: (p?.practiceRounds ?? 0) + 1, practiceBest: Math.max(p?.practiceBest ?? 0, score) });
    feedback('done');
    setRun({ ...run, outcomes });
    setFinished(true);
  };

  return (
    <ExercisePlayer
      key={`${run.seed}-${run.index}`}
      item={item}
      mode="practice"
      position={run.index}
      total={run.items.length}
      title={`${STEP_LABEL.practice} · ${unit.title}`}
      onClose={() => goBack(`/einheit?id=${unit.id}`)}
      onDone={onDone}
    />
  );
}

function makeRun(unit: PackedUnit, known: ReadonlySet<string>): Run {
  const s = useApp.getState();
  const seed = (now() % 1_000_000) + 1;
  return { seed, items: practiceRound(unit, known, s.results, s.units, seed), index: 0, outcomes: [] };
}

function PoolTooSmall({ unit, onStart }: { unit: PackedUnit; onStart: () => void }) {
  const known = useKnown();
  const units = useApp((s) => s.units);
  const gate = useMemo(() => unitGate(unit, units, known), [unit, units, known]);
  const words = useMemo(() => wordsToLearn(unit, known), [unit, known]);
  const drills = drillVerbs(unit, known).length > 0;
  const canPractice = gate.available.length > 0 || drills;
  return (
    <StepFrame
      unit={unit}
      step="practice"
      footer={
        canPractice ? (
          <Button label={`Trotzdem üben (${gate.available.length} ${gate.available.length === 1 ? 'Übung' : 'Übungen'}${drills ? ' und Drill' : ''})`} variant="outline" wide onPress={onStart} testID="practice-anyway" />
        ) : null
      }>
      <Note tone="info" icon="info" title="Erst neue Wörter">
        <T v="small">
          Für dieses Thema sind erst {gate.available.length} von {unit.exercises.length} Übungen frei. Mit so wenigen Sätzen würden sie sich schnell wiederholen. Lern zuerst ein paar neue Wörter, ab {MIN_POOL} freien Übungen wird es abwechslungsreich.
        </T>
      </Note>
      <MissingWords unit={unit} gate={gate} words={words} testID="practice-learn-words" />
    </StepFrame>
  );
}

function Summary({ unit, run, onAgain }: { unit: PackedUnit; run: Run; onAgain: () => void }) {
  const progress = useApp((s) => s.units.get(unit.id));
  const right = run.outcomes.filter((o) => o.correct).length;
  const total = run.outcomes.length;
  const wrong = run.items.map((item, i) => ({ item, outcome: run.outcomes[i] })).filter((x) => x.outcome && !x.outcome.correct);
  const done = isUnitDone(progress);
  const toApply = !done && !stepDone(progress, 'apply');
  const next = () => (toApply ? goStep(unit, 'apply') : done ? goBack(`/einheit?id=${unit.id}`) : goStep(unit, 'bilanz'));
  useKeys({ Enter: next });
  return (
    <StepFrame
      unit={unit}
      step="practice"
      footer={
        <>
          <Button label={done ? 'Zur Übersicht' : `Weiter: ${STEP_LABEL[toApply ? 'apply' : 'bilanz']}`} wide size="l" onPress={next} testID="practice-next" />
          <Button label="Noch eine Runde" variant="soft" wide icon="refresh" onPress={onAgain} testID="practice-again" />
        </>
      }>
      <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
        <T v="display" center>
          Runde geschafft
        </T>
        <T c="muted" center>
          {wrong.length === 0 ? 'Alles richtig. Stark!' : 'Was diesmal falsch war, kommt in der nächsten Runde zuerst dran.'}
        </T>
      </View>
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${right} / ${total}`} label="richtig" tone="success" />
          <Stat value={percent(total ? right / total : 0)} label="Quote" tone="primary" />
          <Stat value={progress?.practiceRounds ?? 1} label={(progress?.practiceRounds ?? 1) === 1 ? 'Runde' : 'Runden'} />
        </View>
      </Card>
      {wrong.length > 0 ? (
        <Card testID="practice-wrong">
          <T v="heading">Noch einmal ansehen</T>
          {wrong.map(({ item, outcome }) => (
            <SolutionRow key={item.key} item={item} outcome={outcome} />
          ))}
        </Card>
      ) : null}
      {done ? null : <Button label="Zur Übersicht" variant="ghost" onPress={() => goBack(`/einheit?id=${unit.id}`)} testID="practice-overview" />}
    </StepFrame>
  );
}
