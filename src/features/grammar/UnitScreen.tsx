/**
 * Übersicht einer Einheit: die sechs Schritte mit Stand, Freischaltung (fehlende Wörter,
 * Voraussetzungen), Bilanz-Test direkt und nach Abschluss das Ergebnis.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { UNIT_BY_ID } from '@/src/content/pack';
import type { PackedUnit } from '@/src/content/types';
import { PASS_SCORE, REVISIT_RATE, STEPS, STEP_LABEL, errorRate, isUnitDone, nextStep, unitGate, wordsToLearn, type Step } from '@/src/core/grammar/unlock';
import { dateOfDay } from '@/src/core/time';
import { useKnown } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, Icon, Note, Row, Screen, T, goBack, space } from '@/src/ui';
import { canOpen, percent, ruleOf, stepDone, stepPath } from './model';
import { MissingWords, StatusChip, StepBar } from './parts';

const dayLabel = (day: number) => dateOfDay(day).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

export function UnitScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const unit = UNIT_BY_ID.get(id ?? '');
  if (!unit) {
    return (
      <Screen back title="Einheit" onBack={() => goBack('/lektionen')}>
        <Empty icon="book" title="Diese Einheit gibt es nicht" />
        <Button label="Zu den Lektionen" wide onPress={() => router.replace('/lektionen')} testID="unit-to-lessons" />
      </Screen>
    );
  }
  return <UnitView unit={unit} />;
}

function UnitView({ unit }: { unit: PackedUnit }) {
  const units = useApp((s) => s.units);
  const results = useApp((s) => s.results);
  const known = useKnown();
  const p = units.get(unit.id);
  const gate = useMemo(() => unitGate(unit, units, known), [unit, units, known]);
  const missing = useMemo(() => wordsToLearn(unit, known), [unit, known]);
  const rule = ruleOf(unit.id);
  const done = isUnitDone(p);
  const locked = gate.status === 'gesperrt';
  const next = nextStep(p);
  const rate = errorRate(unit.id, results, 10);

  const sub = (step: Step): string => {
    switch (step) {
      case 'dialog':
        return unit.dialog.title;
      case 'discover':
        return 'Was fällt dir auf?';
      case 'rule':
        return rule?.title ?? unit.grammar;
      case 'practice':
        return p && p.practiceRounds > 0
          ? `${p.practiceRounds} ${p.practiceRounds === 1 ? 'Runde' : 'Runden'} · beste ${percent(p.practiceBest)}`
          : `${gate.available.length} von ${unit.exercises.length} Übungen frei`;
      case 'apply':
        return unit.apply.kind === 'roleplay' ? 'Kurzes Rollenspiel' : 'Kurzer eigener Text';
      default:
        return p?.bilanz ? `${percent(p.bilanz.score)} · ${p.bilanz.passed ? 'bestanden' : 'noch nicht bestanden'}` : `${unit.bilanz.length} Aufgaben, bestanden ab ${percent(PASS_SCORE)}`;
    }
  };

  const footer = locked ? null : done ? (
    <Button label="Noch eine Runde üben" wide size="l" icon="refresh" onPress={() => router.push(stepPath(unit.id, 'practice'))} testID="unit-practice-again" />
  ) : (
    <Button label={`Weiter: ${STEP_LABEL[next]}`} wide size="l" icon="forward" onPress={() => router.push(stepPath(unit.id, next))} testID="unit-continue" />
  );

  return (
    <Screen back title={unit.title} onBack={() => goBack('/lektionen')} footer={footer}>
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Chip label={`${unit.level} · Einheit ${unit.order}`} tone="primary" />
          <StatusChip status={gate.status} />
        </View>
        <T v="heading" testID="unit-grammar">
          {unit.grammar}
        </T>
        <T c="muted">{unit.goal}</T>
        <StepBar progress={p} done={done} locked={locked} />
      </View>

      {locked ? (
        <Note tone="info" icon="lock" title="Erst die Grundlagen">
          <View style={{ gap: space.s }}>
            <T v="small">Diese Einheit baut auf {gate.missingUnits.length === 1 ? 'einem Thema' : 'Themen'} auf, das du noch nicht abgeschlossen hast:</T>
            {gate.missingUnits.map((uid) => {
              const req = UNIT_BY_ID.get(uid);
              return req ? <Button key={uid} label={`${req.order}. ${req.title}`} icon="forward" size="s" variant="soft" onPress={() => router.push(`/einheit?id=${uid}`)} testID={`unit-requires-${uid}`} /> : null;
            })}
          </View>
        </Note>
      ) : null}

      {done ? (
        <Card tone="successSoft" testID="unit-result">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Icon name="trophy" color="success" />
            <T v="heading" style={{ flex: 1 }}>
              {p?.skipped ? 'Übersprungen' : 'Geschafft'}
            </T>
          </View>
          <T>
            {p?.bilanz ? `Bilanz-Test: ${percent(p.bilanz.score)}, bestanden am ${dayLabel(p.bilanz.day)}.` : 'Einheit abgeschlossen.'}
            {p && p.practiceRounds > 0 ? ` ${p.practiceRounds} Übungsrunden, beste ${percent(p.practiceBest)}.` : ''}
          </T>
          {rate.n >= 6 && rate.rate > REVISIT_RATE ? <T v="small">Zuletzt {percent(rate.rate)} Fehler: Wiederholen empfohlen.</T> : null}
        </Card>
      ) : null}

      {!locked && missing.length > 0 && (!done || gate.poolTooSmall) ? <MissingWords unit={unit} gate={gate} words={missing} /> : null}

      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }} testID="unit-steps">
        {STEPS.map((step, i) => {
          const ok = stepDone(p, step);
          const open = !locked && canOpen(p, step);
          const isNext = !done && !locked && step === next;
          return (
            <Row
              key={step}
              icon={ok ? 'check' : open ? 'forward' : 'lock'}
              tone={ok ? 'success' : isNext ? 'primary' : open ? undefined : 'muted'}
              title={`${i + 1}. ${STEP_LABEL[step]}`}
              sub={sub(step)}
              right={isNext ? <Chip label="als Nächstes" tone="primary" /> : undefined}
              onPress={open ? () => router.push(stepPath(unit.id, step)) : undefined}
              last={i === STEPS.length - 1}
              testID={`step-${step}`}
            />
          );
        })}
      </Card>

      {!done && !locked ? (
        <Card testID="unit-skip">
          <T w="600">Kennst du das Thema schon?</T>
          <T v="small" c="muted">
            Mach direkt den Bilanz-Test ({unit.bilanz.length} Aufgaben, ohne Hilfen). Ab {percent(PASS_SCORE)} gilt die Einheit als geschafft und du überspringst sie.
          </T>
          <Button label="Bilanz-Test direkt machen" variant="outline" icon="target" onPress={() => router.push(stepPath(unit.id, 'bilanz', '&direkt=1'))} testID="unit-skip-test" />
        </Card>
      ) : null}

      {rule ? (
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          <Row icon="book" title="Regel-Karte im Nachschlagewerk" sub={rule.title} onPress={() => router.push(`/regel?id=${rule.id}`)} last testID="unit-rule" />
        </Card>
      ) : null}
    </Screen>
  );
}
