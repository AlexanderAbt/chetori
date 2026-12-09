/**
 * 5. Anwenden: kurzer eigener Text oder kurzes Rollenspiel zum Thema. Mit KI wird korrigiert,
 * ohne KI (der Normalfall) vergleicht man mit der Musterlösung und hakt die Punkte selbst ab.
 */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { PackedUnit } from '@/src/content/types';
import { STEP_LABEL, isUnitDone } from '@/src/core/grammar/unlock';
import { newId } from '@/src/core/time';
import type { Writing } from '@/src/core/types';
import { ai, aiAvailable } from '@/src/services/ai';
import type { Correction } from '@/src/shared/api';
import { useStudyTimer } from '@/src/state/hooks';
import { now, saveWriting, today, updateUnit, useApp } from '@/src/state/store';
import { Button, Card, Chip, Field, Icon, Note, Segmented, T, goBack, radius, space, useTheme } from '@/src/ui';
import { Speaker } from './exercise';
import { StepFrame, goStep } from './LearnSteps';
import { countWords } from './model';

function Check({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} testID={testID} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, paddingVertical: 6 }}>
      <View style={{ width: 24, height: 24, borderRadius: radius.s, borderWidth: 2, borderColor: on ? c.success : c.faint, backgroundColor: on ? c.success : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {on ? <Icon name="check" size={16} color="onPrimary" strokeWidth={2.6} /> : null}
      </View>
      <T style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}

export function ApplyStep({ unit }: { unit: PackedUnit }) {
  useStudyTimer('write');
  const progress = useApp((s) => s.units.get(unit.id));
  const { apply } = unit;
  const [text, setText] = useState('');
  const [points, setPoints] = useState<boolean[]>(() => apply.points.map(() => false));
  const [phase, setPhase] = useState<'write' | 'compare'>('write');
  const [hasAi, setHasAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [sampleDe, setSampleDe] = useState(false);
  const words = countWords(text);
  const enough = words >= apply.minWords;

  useEffect(() => {
    let alive = true;
    void aiAvailable().then((ok) => alive && setHasAi(ok));
    return () => {
      alive = false;
    };
  }, []);

  const compare = async () => {
    const own = text.trim();
    // im Verlauf festhalten (Sprechen & Schreiben → Verlauf), mit Korrektur, falls es eine gibt
    const doc: Writing = { id: newId('t'), taskId: `unit-${unit.id}`, at: now(), text: own, errors: [], words: countWords(own) };
    if (own) saveWriting(doc);
    if (hasAi) {
      setBusy(true);
      const result = await ai({ kind: 'correct', level: unit.level, task: apply.task, text });
      setBusy(false);
      setCorrection(result);
      if (result && own) saveWriting({ ...doc, corrected: result.corrected, errors: result.errors });
    }
    setPhase('compare');
  };

  const finish = () => {
    if (progress?.applyDay === undefined) updateUnit(unit.id, { applyDay: today() });
    if (isUnitDone(progress)) goBack(`/einheit?id=${unit.id}`);
    else goStep(unit, 'bilanz');
  };

  const toggle = (i: number) => setPoints((p) => p.map((x, k) => (k === i ? !x : x)));
  const checklist = (
    <View>
      {apply.points.map((pt, i) => (
        <Check key={i} label={pt} on={points[i]} onPress={() => toggle(i)} testID={`apply-point-${i}`} />
      ))}
    </View>
  );

  if (phase === 'write') {
    return (
      <StepFrame
        unit={unit}
        step="apply"
        footer={
          <Button
            label={hasAi ? 'Korrigieren lassen' : 'Fertig: mit Musterlösung vergleichen'}
            wide
            size="l"
            disabled={!enough}
            loading={busy}
            onPress={() => void compare()}
            testID="apply-done"
          />
        }>
        <Card>
          <Chip label={apply.kind === 'roleplay' ? 'Rollenspiel' : 'Eigener Text'} tone="primary" icon={apply.kind === 'roleplay' ? 'chat' : 'pen'} />
          <T testID="apply-task">{apply.task}</T>
          {apply.kind === 'roleplay' ? (
            <T v="small" c="muted">
              Schreib das Gespräch auf: deine Sätze und, wenn du magst, die Antworten der anderen Person.
            </T>
          ) : null}
        </Card>
        <View style={{ gap: space.xs }}>
          <T v="heading">Das soll drin sein</T>
          {checklist}
        </View>
        <Field value={text} onChangeText={setText} multiline accents placeholder="Schreib hier auf Französisch …" testID="apply-text" style={{ minHeight: 180 }} />
        <T v="small" c={enough ? 'success' : 'muted'} testID="apply-count">
          {words} / {apply.minWords} Wörter{enough ? ' · genug für den Vergleich' : ''}
        </T>
      </StepFrame>
    );
  }

  return (
    <StepFrame unit={unit} step="apply" footer={<Button label={isUnitDone(progress) ? 'Fertig' : `Weiter: ${STEP_LABEL.bilanz}`} wide size="l" onPress={finish} testID="apply-finish" />}>
      {correction ? (
        <Card testID="apply-correction">
          <T v="heading">Korrektur</T>
          <T>{correction.corrected}</T>
          {correction.errors.map((e, i) => (
            <View key={i} style={{ gap: 2 }}>
              <T v="small">
                <T v="small" c="danger" style={{ textDecorationLine: 'line-through' }}>
                  {e.quote}
                </T>
                {' → '}
                <T v="small" c="success" w="600">
                  {e.fix}
                </T>
              </T>
              <T v="small" c="muted">
                {e.why}
              </T>
            </View>
          ))}
          <Note tone="info">{correction.comment}</Note>
        </Card>
      ) : hasAi ? (
        <Note tone="warn">Die Korrektur hat gerade nicht geklappt. Vergleiche selbst mit der Musterlösung.</Note>
      ) : null}
      <Card tone="surfaceAlt">
        <T v="caption" c="muted">
          Dein Text
        </T>
        <T testID="apply-own">{text.trim()}</T>
      </Card>
      <Card testID="apply-sample">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <T v="heading" style={{ flex: 1 }}>
            Musterlösung
          </T>
          <Speaker text={apply.sample} label="Musterlösung anhören" />
        </View>
        <Segmented
          options={[
            { value: 'fr', label: 'Französisch' },
            { value: 'de', label: 'Mit Übersetzung' },
          ]}
          value={sampleDe ? 'de' : 'fr'}
          onChange={(v) => setSampleDe(v === 'de')}
        />
        <T>{apply.sample}</T>
        {sampleDe ? (
          <T v="small" c="muted" testID="apply-sample-de">
            {apply.sampleDe}
          </T>
        ) : null}
      </Card>
      <View style={{ gap: space.xs }}>
        <T v="heading">Hast du alles drin?</T>
        <T v="small" c="muted">
          Vergleiche mit der Musterlösung und hak ab, was dein Text schon enthält.
        </T>
        {checklist}
      </View>
      {points.every(Boolean) ? (
        <Note tone="success" icon="check">
          Alle Punkte drin. Gut gemacht!
        </Note>
      ) : null}
      <Button label="Text weiter bearbeiten" variant="ghost" onPress={() => setPhase('write')} testID="apply-edit" />
    </StepFrame>
  );
}
