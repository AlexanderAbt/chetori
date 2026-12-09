/**
 * Regel-Karte: ein Satz Erklärung, eine kleine Tabelle, Beispiele zum Anhören, Hinweise.
 * Gebraucht im Schritt „Regel-Karte“ und im Nachschlagewerk.
 */
import { View } from 'react-native';
import type { RuleCard } from '@/src/content/schema';
import { Card, Chip, T, radius, space, useTheme } from '@/src/ui';
import { Speaker } from './exercise';

export function RuleTable({ table }: { table: NonNullable<RuleCard['table']> }) {
  const { c } = useTheme();
  const cell = (text: string, head: boolean, key: number, first: boolean) => (
    <View key={key} style={{ flex: 1, paddingVertical: space.s, paddingHorizontal: space.s, borderLeftWidth: first ? 0 : 1, borderLeftColor: c.border }}>
      <T v="small" w={head ? '700' : first ? '600' : '400'} c={head ? 'muted' : 'text'}>
        {text}
      </T>
    </View>
  );
  return (
    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: radius.m, overflow: 'hidden' }} testID="rule-table">
      <View style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt }}>{table.head.map((h, i) => cell(h, true, i, i === 0))}</View>
      {table.rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface }}>
          {table.head.map((_, i) => cell(row[i] ?? '', false, i, i === 0))}
        </View>
      ))}
    </View>
  );
}

export function RuleView({ rule }: { rule: RuleCard }) {
  return (
    <View style={{ gap: space.l }} testID="rule-card">
      <View style={{ gap: space.s }}>
        <Chip label={rule.level} tone="primary" />
        <T v="title" testID="rule-title">
          {rule.title}
        </T>
        <T testID="rule-summary">{rule.summary}</T>
      </View>
      {rule.table ? <RuleTable table={rule.table} /> : null}
      <View style={{ gap: space.s }}>
        <T v="heading">Beispiele</T>
        {rule.examples.map((ex, i) => (
          <Card key={i} tone="surfaceAlt" pad={space.m}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T w="500">{ex.fr}</T>
                <T v="small" c="muted">
                  {ex.de}
                </T>
              </View>
              <Speaker text={ex.fr} label="Beispiel anhören" testID={`rule-example-${i}`} />
            </View>
          </Card>
        ))}
      </View>
      {rule.notes?.length ? (
        <View style={{ gap: space.s }}>
          <T v="heading">Gut zu wissen</T>
          {rule.notes.map((note, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: space.s }}>
              <T c="primary">•</T>
              <T v="small" style={{ flex: 1 }}>
                {note}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
