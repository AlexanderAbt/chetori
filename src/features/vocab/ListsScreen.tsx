/**
 * Eigene Listen („Urlaub“, „Arbeit“): Übersicht mit Fortschritt, neue Liste anlegen.
 */
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { countWords } from '@/src/core/vocab/stats';
import { saveList, useApp } from '@/src/state/store';
import { Button, Card, Empty, Field, Icon, Note, ProgressBar, Screen, Sheet, T, space } from '@/src/ui';
import { wordsLabel } from './format';

/** Name für eine neue Liste oder Umbenennen: Eingabe mit Prüfung auf leer und doppelt. */
export function ListNameSheet({ title, initial = '', exceptId, action, onSave, onClose, children }: { title: string; initial?: string; exceptId?: string; action: string; onSave: (name: string) => void; onClose: () => void; children?: ReactNode }) {
  const lists = useApp((s) => s.lists);
  const [name, setName] = useState(initial);
  const [tried, setTried] = useState(false);
  const trimmed = name.trim();
  const taken = lists.some((l) => l.id !== exceptId && l.name.toLowerCase() === trimmed.toLowerCase());
  const save = () => {
    setTried(true);
    if (!trimmed || taken) return;
    onSave(trimmed);
  };
  return (
    <Sheet visible onClose={onClose} title={title}>
      <Field value={name} onChangeText={setName} placeholder="Name, z. B. Urlaub" maxLength={40} onSubmitEditing={save} returnKeyType="done" autoFocus state={tried && (!trimmed || taken) ? 'error' : undefined} testID="list-name" />
      {taken ? <Note tone="warn">Eine Liste mit diesem Namen gibt es schon.</Note> : tried && !trimmed ? <Note tone="danger">Gib der Liste einen Namen.</Note> : null}
      <Button label={action} wide onPress={save} testID="list-name-save" />
      {children}
    </Sheet>
  );
}

export function ListsScreen() {
  const lists = useApp((s) => s.lists);
  const cards = useApp((s) => s.cards);
  const [creating, setCreating] = useState(false);

  const create = (name: string) => {
    const list = saveList({ name, wordIds: [] });
    setCreating(false);
    router.push(`/liste?id=${encodeURIComponent(list.id)}`);
  };

  return (
    <Screen back title="Eigene Listen" footer={<Button label="Neue Liste" icon="plus" wide size="l" onPress={() => setCreating(true)} testID="lists-new" />}>
      {lists.length === 0 ? (
        <Empty icon="star" title="Noch keine Listen" text="Sammle Wörter für ein Ziel, zum Beispiel „Urlaub“ oder „Arbeit“. Neue Wörter lernst du dort zuerst, bekannte übst du gezielt." />
      ) : (
        <View style={{ gap: space.m }}>
          {lists.map((l) => {
            const counts = countWords(l.wordIds, cards);
            const total = l.wordIds.length;
            return (
              <Card key={l.id} onPress={() => router.push(`/liste?id=${encodeURIComponent(l.id)}`)} testID={`list-${l.id}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <Icon name="star" color="primary" />
                  <View style={{ flex: 1 }}>
                    <T v="heading">{l.name}</T>
                    <T v="small" c="muted">
                      {total ? `${wordsLabel(total)} · ${counts.bekannt} bekannt · ${counts.sicher} sicher` : 'noch leer'}
                    </T>
                  </View>
                  <Icon name="forward" size={18} color="faint" />
                </View>
                {total ? <ProgressBar value={counts.bekannt / total} /> : null}
              </Card>
            );
          })}
        </View>
      )}
      {creating ? <ListNameSheet title="Neue Liste" action="Anlegen" onSave={create} onClose={() => setCreating(false)} /> : null}
    </Screen>
  );
}
