/**
 * /schritt?id=<einheit>&step=<dialog|discover|rule|practice|apply|bilanz>[&direkt=1]
 * Ein Schritt einer Einheit. Gesperrte Einheiten und noch nicht erreichte Schritte zeigen, was
 * vorher dran ist.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { UNIT_BY_ID } from '@/src/content/pack';
import { STEPS, STEP_LABEL, nextStep, unitGate, type Step } from '@/src/core/grammar/unlock';
import { useKnown } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Empty, Note, Screen, T, goBack, space } from '@/src/ui';
import { ApplyStep } from './ApplyStep';
import { BilanzStep } from './BilanzStep';
import { DialogStep, DiscoverStep, RuleStep, StepFrame } from './LearnSteps';
import { canOpen, stepPath } from './model';
import { PracticeStep } from './PracticeStep';

export function StepScreen() {
  const params = useLocalSearchParams<{ id?: string; step?: string; direkt?: string }>();
  const units = useApp((s) => s.units);
  const known = useKnown();
  const unit = UNIT_BY_ID.get(params.id ?? '');
  const step = params.step as Step;

  if (!unit || !STEPS.includes(step)) {
    return (
      <Screen close title="Lektion" onBack={() => goBack('/lektionen')}>
        <Empty icon="book" title="Diesen Schritt gibt es nicht" />
        <Button label="Zu den Lektionen" wide onPress={() => router.replace('/lektionen' as never)} testID="step-to-lessons" />
      </Screen>
    );
  }

  const gate = unitGate(unit, units, known);
  const progress = units.get(unit.id);
  const direct = params.direkt === '1' && step === 'bilanz';

  if (gate.status === 'gesperrt') {
    return (
      <StepFrame unit={unit} step={step}>
        <Note tone="info" icon="lock" title="Diese Einheit ist noch gesperrt">
          <View style={{ gap: space.s }}>
            <T v="small">Schließ zuerst ab:</T>
            {gate.missingUnits.map((id) => {
              const req = UNIT_BY_ID.get(id);
              return req ? <Button key={id} label={`${req.order}. ${req.title}`} size="s" variant="soft" icon="forward" onPress={() => router.replace(`/einheit?id=${id}` as never)} testID={`step-requires-${id}`} /> : null;
            })}
          </View>
        </Note>
      </StepFrame>
    );
  }

  if (!direct && !canOpen(progress, step)) {
    const next = nextStep(progress);
    return (
      <StepFrame unit={unit} step={step}>
        <Note tone="info" icon="info" title={`Erst: ${STEP_LABEL[next]}`}>
          <T v="small">Die Schritte bauen aufeinander auf. Mach zuerst den Schritt „{STEP_LABEL[next]}“.</T>
        </Note>
        <Button label={`Zu: ${STEP_LABEL[next]}`} wide onPress={() => router.replace(stepPath(unit.id, next) as never)} testID="step-goto-next" />
      </StepFrame>
    );
  }

  const key = `${unit.id}-${step}`;
  switch (step) {
    case 'dialog':
      return <DialogStep key={key} unit={unit} />;
    case 'discover':
      return <DiscoverStep key={key} unit={unit} />;
    case 'rule':
      return <RuleStep key={key} unit={unit} />;
    case 'practice':
      return <PracticeStep key={key} unit={unit} />;
    case 'apply':
      return <ApplyStep key={key} unit={unit} />;
    default:
      return <BilanzStep key={`${key}-${direct}`} unit={unit} direct={direct} />;
  }
}
