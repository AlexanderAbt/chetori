/**
 * Eine eigene Liste: Fortschritt, Wörter suchen und hinzufügen, entfernen, eigenes Wort anlegen,
 * umbenennen, löschen und „Üben“ (Neues lernen, Bekanntes üben, ohne Einfluss auf den Zeitplan).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Word } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { dueToday } from '@/src/core/vocab/queue';
import { countWords, wordStatus } from '@/src/core/vocab/stats';
import { useToday } from '@/src/state/hooks';
import { deleteList, saveList, useApp, wordOf } from '@/src/state/store';
import { Button, Card, Empty, Field, Icon, IconButton, Note, ProgressBar, Screen, Section, Stat, T, goBack, space, useTheme } from '@/src/ui';
import { ListNameSheet } from './ListsScreen';
import { searchWords, useWordIndex } from './search';
import { CustomWordSheet, WordRow } from './WordParts';

const HITS = 8;

export function ListScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = String(params.id ?? '');
  const { c } = useTheme();
  const list = useApp((s) => s.lists.find((l) => l.id === id));
  const cards = useApp((s) => s.cards);
  const day = useToday();
  const custom = useApp((s) => s.customWords);
  const { index } = useWordIndex();
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [customFr, setCustomFr] = useState<string | null>(null);

  const ids = useMemo(() => list?.wordIds ?? [], [list]);
  const members = useMemo(() => new Set(ids), [ids]);
  const words = useMemo(
    () =>
      [...ids]
        .reverse()
        .map((w) => custom.get(w) ?? wordOf(w))
        .filter((w): w is Word => !!w),
    [ids, custom],
  );
  const hits = useMemo(() => (search.trim() ? searchWords(index, search).slice(0, HITS) : []), [index, search]);
  // Wörter, deren Lernschritte heute noch offen sind
  const learningNow = useMemo(() => {
    const due = dueToday(cards, day);
    return new Set([...due.flashLearning, ...due.typeLearning].map((card) => card.itemId));
  }, [cards, day]);

  if (!list) {
    return (
      <Screen back title="Liste">
        <Empty icon="star" title="Liste nicht gefunden" text="Vielleicht wurde sie gelöscht." />
        <Button label="Zu den Listen" wide onPress={() => router.replace('/listen')} testID="list-missing-back" />
      </Screen>
    );
  }

  const counts = countWords(ids, cards);
  const hasCards = (w: string) => cards.has(cardId(w, 'fr-de')) || cards.has(cardId(w, 'de-fr'));
  const fresh = ids.filter((w) => !hasCards(w) && !!wordOf(w)).length;
  const practice = ids.filter((w) => (cards.get(cardId(w, 'de-fr'))?.stage ?? 0) >= 3).length;
  const steps = ids.filter((w) => learningNow.has(w)).length;
  const canPractice = fresh + practice + steps > 0;

  const setWords = (wordIds: string[]) => saveList({ id: list.id, name: list.name, wordIds });
  const add = (wordId: string) => {
    if (!list.wordIds.includes(wordId)) setWords([...list.wordIds, wordId]);
  };
  const toggle = (wordId: string) => (members.has(wordId) ? setWords(list.wordIds.filter((w) => w !== wordId)) : add(wordId));
  const remove = (wordId: string) => setWords(list.wordIds.filter((w) => w !== wordId));
  const destroy = () => {
    deleteList(list.id);
    setEditing(false);
    goBack('/listen');
  };
  const closeEdit = () => {
    setEditing(false);
    setConfirmDelete(false);
  };

  return (
    <Screen
      back
      title={list.name}
      right={<IconButton name="pen" label="Liste bearbeiten" onPress={() => setEditing(true)} testID="list-edit" />}
      footer={
        ids.length ? (
          <Button
            label="Üben"
            sub={canPractice ? [fresh ? `${fresh} neu` : '', steps ? `${steps} in der Lernphase` : '', practice ? `${practice} zum Üben` : ''].filter(Boolean).join(' · ') : 'für heute alles gelernt'}
            wide
            size="l"
            disabled={!canPractice}
            onPress={() => router.push(`/lernen?mode=liste&list=${encodeURIComponent(list.id)}`)}
            testID="list-practice"
          />
        ) : undefined
      }>
      {ids.length ? (
        <Card testID="list-progress">
          <View style={{ flexDirection: 'row' }}>
            <Stat value={ids.length} label={ids.length === 1 ? 'Wort' : 'Wörter'} />
            <Stat value={counts.bekannt} label="bekannt" tone="primary" />
            <Stat value={counts.sicher} label="sicher" tone="success" />
            <Stat value={counts.neu} label="neu" tone="muted" />
          </View>
          <ProgressBar value={counts.bekannt / ids.length} />
          <T v="small" c="muted">
            {canPractice
              ? 'Üben führt neue Wörter ein und fragt bekannte ab. Dein Zeitplan ändert sich dabei nicht.'
              : 'Die Wörter dieser Liste sind für heute gelernt. Morgen fragt deine normale Sitzung sie ab.'}
          </T>
        </Card>
      ) : null}

      <Section title="Wörter hinzufügen">
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Field value={query} onChangeText={setQuery} placeholder="Suchen: Französisch oder Deutsch" returnKeyType="search" testID="list-search" />
          </View>
          {query ? <IconButton name="close" label="Suche leeren" onPress={() => setQuery('')} testID="list-search-clear" /> : null}
        </View>
        {hits.length ? (
          <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
            {hits.map((w, i) => {
              const has = members.has(w.id);
              return (
                <WordRow
                  key={w.id}
                  word={w}
                  status={wordStatus(w.id, cards)}
                  onPress={() => toggle(w.id)}
                  right={<Icon name={has ? 'check' : 'plus'} color={has ? 'success' : 'primary'} />}
                  last={i === hits.length - 1}
                  testID={`list-add-${w.id}`}
                />
              );
            })}
          </Card>
        ) : search.trim() ? (
          <T c="muted">Kein Wort im Stapel gefunden.</T>
        ) : null}
        <Button
          label={query.trim() ? `„${query.trim()}“ als eigenes Wort anlegen` : 'Eigenes Wort anlegen'}
          icon="plus"
          variant={search.trim() && !hits.length ? 'soft' : 'ghost'}
          wide
          onPress={() => setCustomFr(query.trim())}
          testID="list-custom"
        />
      </Section>

      <Section title={ids.length ? `In der Liste (${ids.length})` : 'In der Liste'}>
        {words.length ? (
          <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
            {words.map((w, i) => (
              <WordRow
                key={w.id}
                word={w}
                status={wordStatus(w.id, cards)}
                onPress={() => router.push(`/wort?id=${encodeURIComponent(w.id)}`)}
                right={<IconButton name="close" label={`${w.fr} aus der Liste entfernen`} color="muted" size={36} onPress={() => remove(w.id)} testID={`list-remove-${w.id}`} />}
                last={i === words.length - 1}
                testID={`list-word-${w.id}`}
              />
            ))}
          </Card>
        ) : (
          <T c="muted" testID="list-empty">
            Noch keine Wörter. Such oben nach Wörtern aus dem Stapel oder leg ein eigenes an.
          </T>
        )}
      </Section>

      {customFr !== null ? (
        <CustomWordSheet
          initialFr={customFr}
          onClose={() => setCustomFr(null)}
          onPick={(wordId) => {
            add(wordId);
            setQuery('');
          }}
        />
      ) : null}
      {editing ? (
        <ListNameSheet
          title="Liste bearbeiten"
          initial={list.name}
          exceptId={list.id}
          action="Umbenennen"
          onSave={(name) => {
            saveList({ id: list.id, name, wordIds: list.wordIds });
            closeEdit();
          }}
          onClose={closeEdit}>
          <View style={{ height: 1 }} />
          {confirmDelete ? (
            <Note tone="danger" title={`„${list.name}“ löschen?`}>
              <T v="small">Die Wörter bleiben in deinem Stapel und behalten ihren Lernstand. Nur die Liste verschwindet.</T>
              <View style={{ flexDirection: 'row', gap: space.s, paddingTop: space.s }}>
                <Button label="Abbrechen" variant="outline" flex onPress={() => setConfirmDelete(false)} testID="list-delete-cancel" />
                <Button label="Löschen" icon="trash" flex tone={{ fg: c.onPrimary, bg: c.danger }} onPress={destroy} testID="list-delete-confirm" />
              </View>
            </Note>
          ) : (
            <Button label="Liste löschen" icon="trash" variant="danger" wide onPress={() => setConfirmDelete(true)} testID="list-delete" />
          )}
        </ListNameSheet>
      ) : null}
    </Screen>
  );
}
