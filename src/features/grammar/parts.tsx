/**
 * Kleine Bausteine der Lektionen: Stand der sechs Schritte, Status einer Einheit, Hinweis auf
 * fehlende Wörter.
 */
import { router } from 'expo-router';
import { View } from 'react-native';
import type { PackedUnit } from '@/src/content/types';
import { STEPS, minutesFor, nextStep, type UnitGate, type UnitStatus } from '@/src/core/grammar/unlock';
import type { UnitProgress } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { useApp } from '@/src/state/store';
import { Button, Chip, Note, T, space, useTheme } from '@/src/ui';
import { stepDone } from './model';

/** Sechs Striche: erledigt, als Nächstes, offen. */
export function StepBar({ progress, done, locked }: { progress: UnitProgress | undefined; done?: boolean; locked?: boolean }) {
  const { c } = useTheme();
  const next = nextStep(progress);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`${STEPS.filter((s) => done || stepDone(progress, s)).length} von 6 Schritten erledigt`}>
      {STEPS.map((s) => (
        <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: done || stepDone(progress, s) ? c.success : s === next && !locked ? c.primary : c.surfaceAlt }} />
      ))}
    </View>
  );
}

export const STATUS_TONE: Record<UnitStatus, 'muted' | 'primary' | 'success' | 'info'> = { gesperrt: 'muted', offen: 'info', läuft: 'primary', fertig: 'success' };

export function StatusChip({ status }: { status: UnitStatus }) {
  return <Chip label={status} tone={STATUS_TONE[status]} icon={status === 'gesperrt' ? 'lock' : status === 'fertig' ? 'check' : undefined} />;
}

/**
 * „Für alle Übungen brauchst du noch 12 Wörter dieser Einheit“ mit Knopf zu genau diesen Wörtern. Wörter, die schon
 * in der Lernphase sind, zählen, sobald sie einmal richtig abgerufen wurden.
 */
export function MissingWords({ unit, gate, words, compact, testID = 'unit-learn-words' }: { unit: PackedUnit; gate: UnitGate; words: string[]; compact?: boolean; testID?: string }) {
  const cards = useApp((s) => s.cards);
  if (words.length === 0) return null;
  const learning = words.filter((id) => cards.has(cardId(id, 'fr-de')) || cards.has(cardId(id, 'de-fr'))).length;
  const n = words.length;
  const minutes = minutesFor(n);
  return (
    <Note tone="info" icon="lock" title={`Für alle Übungen brauchst du noch ${n} ${n === 1 ? 'Wort' : 'Wörter'} dieser Einheit`}>
      <View style={{ gap: space.s }}>
        {compact ? null : (
          <T v="small">
            Übungen nutzen nur Wörter, die du kennst. {gate.available.length} von {unit.exercises.length} Übungen sind schon frei.
            {learning > 0 ? ` ${learning} davon lernst du gerade; sie zählen, sobald du sie einmal richtig abgerufen hast.` : ''}
          </T>
        )}
        <Button label={learning === n ? 'Lernphase fortsetzen' : `${n === 1 ? 'Das Wort' : `Die ${n} Wörter`} jetzt lernen (ca. ${minutes} Min.)`} icon="cards" variant="soft" size="s" onPress={() => router.push(`/lernen?mode=woerter&ids=${words.join(',')}`)} testID={testID} />
      </View>
    </Note>
  );
}
