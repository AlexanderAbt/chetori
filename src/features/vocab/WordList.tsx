/**
 * Wortliste: alle Wörter des Stapels und die eigenen, mit Suche (Französisch und Deutsch,
 * Akzente egal) und Filtern nach Status, Niveau und Thema.
 */
import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { LEVELS, THEMES, type Level, type Theme } from '@/src/content/schema';
import type { Word } from '@/src/core/types';
import { wordStatus, type WordStatus } from '@/src/core/vocab/stats';
import { useApp } from '@/src/state/store';
import { Button, Chip, Empty, Field, Icon, Row, Screen, Sheet, T, space } from '@/src/ui';
import { STATUS_LABEL } from './format';
import { searchWords, useWordIndex } from './search';
import { WordRow } from './WordParts';

const STATUSES: WordStatus[] = ['neu', 'lernend', 'sicher'];

export function WordList() {
  const cards = useApp((s) => s.cards);
  const { words, index } = useWordIndex();
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const [status, setStatus] = useState<WordStatus | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);

  const statusOf = useMemo(() => {
    const out = new Map<string, WordStatus>();
    for (const w of words) out.set(w.id, wordStatus(w.id, cards));
    return out;
  }, [words, cards]);
  const levels = useMemo(() => LEVELS.filter((l) => words.some((w) => w.level === l)), [words]);
  const themeCounts = useMemo(() => {
    const out = new Map<Theme, number>();
    for (const w of words) out.set(w.theme, (out.get(w.theme) ?? 0) + 1);
    return out;
  }, [words]);

  const results = useMemo(
    () => searchWords(index, search, (w) => (!status || statusOf.get(w.id) === status) && (!level || w.level === level) && (!theme || w.theme === theme)),
    [index, search, status, level, theme, statusOf],
  );
  const filtered = !!(query.trim() || status || level || theme);
  const reset = () => {
    setQuery('');
    setStatus(null);
    setLevel(null);
    setTheme(null);
  };

  const renderItem = useCallback(
    ({ item }: { item: Word }) => <WordRow word={item} status={statusOf.get(item.id) ?? 'neu'} onPress={() => router.push(`/wort?id=${encodeURIComponent(item.id)}`)} testID={`word-${item.id}`} />,
    [statusOf],
  );

  return (
    <Screen back title="Wortliste" fixed contentStyle={{ gap: space.m, paddingBottom: 0 }}>
      <Field value={query} onChangeText={setQuery} placeholder="Suchen: Französisch oder Deutsch" returnKeyType="search" clearButtonMode="while-editing" testID="words-search" />
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Chip label="Alle" active={!status} onPress={() => setStatus(null)} testID="words-status-alle" />
          {STATUSES.map((s) => (
            <Chip key={s} label={STATUS_LABEL[s]} active={status === s} onPress={() => setStatus(status === s ? null : s)} testID={`words-status-${s}`} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {levels.map((l) => (
            <Chip key={l} label={l} active={level === l} onPress={() => setLevel(level === l ? null : l)} testID={`words-level-${l}`} />
          ))}
          <Chip label={theme ?? 'Alle Themen'} icon="list" active={!!theme} onPress={() => setThemeOpen(true)} testID="words-theme" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 }}>
        <T v="small" c="muted" testID="words-count">
          {results.length} von {words.length} Wörtern
        </T>
        {filtered ? <Button label="Zurücksetzen" size="s" variant="ghost" onPress={reset} testID="words-reset" style={{ minHeight: 24, paddingHorizontal: 0 }} /> : null}
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={results}
        keyExtractor={(w) => w.id}
        renderItem={renderItem}
        initialNumToRender={20}
        maxToRenderPerBatch={30}
        windowSize={11}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: space.xl }}
        ListEmptyComponent={<Empty icon="search" title="Nichts gefunden" text="Versuch es mit einem anderen Wort oder setz die Filter zurück." />}
        testID="words-list"
      />
      <Sheet visible={themeOpen} onClose={() => setThemeOpen(false)} title="Thema">
        <View>
          <Row
            title="Alle Themen"
            sub={`${words.length} Wörter`}
            right={!theme ? <Icon name="check" color="primary" /> : null}
            onPress={() => {
              setTheme(null);
              setThemeOpen(false);
            }}
            testID="theme-alle"
          />
          {THEMES.filter((t) => themeCounts.has(t)).map((t, i, all) => (
            <Row
              key={t}
              title={t}
              sub={`${themeCounts.get(t)} Wörter`}
              right={theme === t ? <Icon name="check" color="primary" /> : null}
              onPress={() => {
                setTheme(t);
                setThemeOpen(false);
              }}
              last={i === all.length - 1}
              testID={`theme-${i}`}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
