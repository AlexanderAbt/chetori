/**
 * Nachschlagewerk: alle Regel-Karten nach Niveau (A1 bis B2), mit Suche. Und die einzelne
 * Regel-Karte mit Beispielen zum Anhören und dem Weg zur Einheit.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { RULES, RULE_BY_ID, UNIT_BY_ID, type PackedRule } from '@/src/content/pack';
import { LEVELS, type Level } from '@/src/content/schema';
import { isUnitDone } from '@/src/core/grammar/unlock';
import { stripAccents } from '@/src/core/text';
import { useStudyTimer } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, Field, Icon, Row, Screen, T, goBack, space } from '@/src/ui';
import { RuleView } from './RuleView';

const plain = (text: string) => stripAccents(text.toLowerCase()).replace(/[’']/g, "'");

function searchText(rule: PackedRule): string {
  return plain(
    [rule.title, rule.summary, ...rule.examples.flatMap((e) => [e.fr, e.de]), ...(rule.notes ?? []), ...(rule.table ? [...rule.table.head, ...rule.table.rows.flat()] : [])].join(' '),
  );
}

const INDEX = RULES.map((rule) => {
  const text = searchText(rule);
  return { rule, text, title: plain(rule.title), tokens: [...new Set(text.split(/[^\p{L}\p{N}]+/u).filter(Boolean))] };
});

/**
 * Suche: Jedes Suchwort muss ein Wort der Regel anfangen („pass“ findet „passé“, „ne“ nicht
 * „eine“). Treffer im Titel und die ganze Wortfolge stehen vorn.
 */
function search(query: string, level: Level | 'alle'): PackedRule[] {
  const phrase = plain(query).replace(/[…]|\.\.\./g, ' ').replace(/\s+/g, ' ').trim();
  const words = phrase.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return INDEX.filter((x) => level === 'alle' || x.rule.level === level)
    .filter((x) => words.every((w) => x.tokens.some((t) => t.startsWith(w))))
    .map((x, i) => ({ x, i, score: !phrase ? 0 : x.title.includes(phrase) ? 3 : words.every((w) => x.title.includes(w)) ? 2 : x.text.includes(phrase) ? 1 : 0 }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ x }) => x.rule);
}

/** Erster Satz der Erklärung für die Liste. */
const firstSentence = (text: string) => {
  const m = text.match(/^(.+?[.!?])(\s|$)/);
  return m ? m[1] : text;
};

export function RulesScreen() {
  const params = useLocalSearchParams<{ level?: string }>();
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<Level | 'alle'>(LEVELS.includes(params.level as Level) ? (params.level as Level) : 'alle');
  const units = useApp((s) => s.units);

  const found = useMemo(() => search(query, level), [query, level]);

  return (
    <Screen back title="Nachschlagewerk" onBack={() => goBack('/lektionen')}>
      <Field value={query} onChangeText={setQuery} placeholder="Suchen, z. B. „passé composé“ oder „ne … pas“" testID="rules-search" returnKeyType="search" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {(['alle', ...LEVELS] as const).map((l) => (
          <Chip key={l} label={l === 'alle' ? 'Alle' : l} active={level === l} onPress={() => setLevel(l)} testID={`rules-level-${l}`} />
        ))}
      </View>
      {found.length === 0 ? (
        <Empty icon="search" title="Keine Regel gefunden" text="Versuch ein anderes Wort, auf Deutsch oder Französisch." />
      ) : (
        LEVELS.filter((l) => found.some((r) => r.level === l)).map((l) => {
          const list = found.filter((r) => r.level === l);
          return (
            <View key={l} style={{ gap: space.s }}>
              <T v="heading">
                {l} · {list.length} {list.length === 1 ? 'Regel' : 'Regeln'}
              </T>
              <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
                {list.map((rule, i) => {
                  const done = rule.unitId ? isUnitDone(units.get(rule.unitId)) : false;
                  return (
                    <Row
                      key={rule.id}
                      title={rule.title}
                      sub={firstSentence(rule.summary)}
                      icon={done ? 'check' : 'book'}
                      tone={done ? 'success' : undefined}
                      onPress={() => router.push(`/regel?id=${rule.id}`)}
                      last={i === list.length - 1}
                      testID={`rule-${rule.id}`}
                    />
                  );
                })}
              </Card>
            </View>
          );
        })
      )}
      {level === 'alle' || level === 'B1' || level === 'B2' ? (
        <T v="small" c="muted">
          Für B1 und B2 gibt es schon die Regel-Karten; die Einheiten mit Übungen folgen.
        </T>
      ) : null}
    </Screen>
  );
}

export function RuleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const rule = RULE_BY_ID.get(id ?? '');
  const units = useApp((s) => s.units);
  useStudyTimer('grammar', !!rule);
  if (!rule) {
    return (
      <Screen back title="Regel" onBack={() => goBack('/regeln')}>
        <Empty icon="book" title="Diese Regel gibt es nicht" />
        <Button label="Zum Nachschlagewerk" wide onPress={() => router.replace('/regeln')} testID="rule-to-index" />
      </Screen>
    );
  }
  const unit = rule.unitId ? UNIT_BY_ID.get(rule.unitId) : undefined;
  const progress = unit ? units.get(unit.id) : undefined;
  return (
    <Screen back title="Regel-Karte" onBack={() => goBack('/regeln')}>
      <RuleView rule={rule} />
      {unit ? (
        <Card onPress={() => router.push(`/einheit?id=${unit.id}`)} testID="rule-unit">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name={isUnitDone(progress) ? 'check' : 'book'} color={isUnitDone(progress) ? 'success' : 'primary'} />
            <View style={{ flex: 1 }}>
              <T v="caption" c="muted">
                Einheit {unit.level}
              </T>
              <T w="600">{unit.title}</T>
              <T v="small" c="muted">
                {unit.grammar}
              </T>
            </View>
            <Icon name="forward" size={18} color="faint" />
          </View>
        </Card>
      ) : (
        <T v="small" c="muted">
          Zu dieser Regel gibt es noch keine Einheit mit Übungen.
        </T>
      )}
    </Screen>
  );
}
