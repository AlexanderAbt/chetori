/**
 * Bausteine der Wort-Bildschirme: Wortzeile, „Zu Liste hinzufügen“, eigenes Wort anlegen.
 */
import { memo, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import { normalizeFrench } from '@/src/core/text';
import type { Word } from '@/src/core/types';
import type { WordStatus } from '@/src/core/vocab/stats';
import { addCustomWord, saveList, useApp } from '@/src/state/store';
import { Button, Chip, Field, Icon, Note, Row, Sheet, T, space, useTheme } from '@/src/ui';
import { STATUS_LABEL, STATUS_TONE, germanOf, wordsLabel } from './format';

/** Zeile einer Wortliste: Französisch, Deutsch, Status. */
export const WordRow = memo(function WordRow({ word, status, onPress, right, last, testID }: { word: Word; status: WordStatus; onPress?: () => void; right?: ReactNode; last?: boolean; testID?: string }) {
  const { c } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T w="600">{word.fr}</T>
        <T v="small" c="muted">
          {germanOf(word)}
        </T>
      </View>
      <View>
        <Chip label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />
      </View>
      {right}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${word.fr}: ${germanOf(word)}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  );
});

/** Auswahl der eigenen Listen für ein Wort, mit „Neue Liste“. */
export function AddToListSheet({ wordId, visible, onClose }: { wordId: string; visible: boolean; onClose: () => void }) {
  const lists = useApp((s) => s.lists);
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const taken = lists.some((l) => l.name.toLowerCase() === trimmed.toLowerCase());
  const toggle = (id: string) => {
    const list = lists.find((l) => l.id === id);
    if (!list) return;
    const has = list.wordIds.includes(wordId);
    saveList({ id: list.id, name: list.name, wordIds: has ? list.wordIds.filter((w) => w !== wordId) : [...list.wordIds, wordId] });
  };
  const create = () => {
    if (!trimmed || taken) return;
    saveList({ name: trimmed, wordIds: [wordId] });
    setName('');
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Zu Liste hinzufügen">
      {lists.length ? (
        <View>
          {lists.map((l, i) => {
            const has = l.wordIds.includes(wordId);
            return (
              <Row
                key={l.id}
                title={l.name}
                sub={has ? `enthält das Wort · ${wordsLabel(l.wordIds.length)}` : wordsLabel(l.wordIds.length)}
                right={<Icon name={has ? 'check' : 'plus'} color={has ? 'success' : 'primary'} />}
                onPress={() => toggle(l.id)}
                last={i === lists.length - 1}
                testID={`sheet-list-${l.id}`}
              />
            );
          })}
        </View>
      ) : (
        <T c="muted">Du hast noch keine eigene Liste. Leg eine an, zum Beispiel „Urlaub“.</T>
      )}
      <View style={{ gap: space.s }}>
        <T v="small" w="600">
          Neue Liste
        </T>
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field value={name} onChangeText={setName} placeholder="Name, z. B. Urlaub" onSubmitEditing={create} returnKeyType="done" maxLength={40} testID="sheet-list-name" />
          </View>
          <Button label="Anlegen" icon="plus" disabled={!trimmed || taken} onPress={create} testID="sheet-list-create" />
        </View>
        {taken ? <Note tone="warn">Eine Liste mit diesem Namen gibt es schon.</Note> : null}
      </View>
    </Sheet>
  );
}

const byForm = (() => {
  let map: Map<string, Word> | null = null;
  return () => {
    if (map) return map;
    map = new Map();
    for (const w of WORDS) {
      for (const form of [w.fr, w.lemma, ...(w.alt ?? [])]) {
        const key = normalizeFrench(form);
        if (!map.has(key)) map.set(key, w);
      }
    }
    return map;
  };
})();

/** Wort aus dem Stapel mit genau dieser Schreibweise (mit oder ohne Artikel). */
export function packWordByForm(fr: string): Word | undefined {
  const key = normalizeFrench(fr);
  return key ? byForm().get(key) : undefined;
}

/**
 * Eigenes Wort anlegen, das es im Stapel nicht gibt. Gibt es die Schreibweise schon im Stapel,
 * wird das vorhandene Wort angeboten. Nur einblenden, solange es offen ist (dann startet es leer
 * bzw. mit `initialFr`).
 */
export function CustomWordSheet({ onClose, onPick, initialFr = '' }: { onClose: () => void; onPick: (wordId: string) => void; initialFr?: string }) {
  const [fr, setFr] = useState(initialFr);
  const [de, setDe] = useState('');
  const [tried, setTried] = useState(false);
  const [force, setForce] = useState(false);
  const existing = useMemo(() => packWordByForm(fr), [fr]);
  const pick = (id: string) => {
    onPick(id);
    onClose();
  };
  const create = () => {
    setTried(true);
    if (!fr.trim() || !de.trim()) return;
    if (existing && !force) return;
    pick(addCustomWord({ fr: fr.trim(), de: de.trim() }).id);
  };
  return (
    <Sheet visible onClose={onClose} title="Eigenes Wort">
      <T c="muted">Für Wörter, die es im Stapel nicht gibt. Nomen am besten mit Artikel, z. B. „la crème solaire“.</T>
      <View style={{ gap: space.xs }}>
        <T v="small" w="600">
          Französisch
        </T>
        <Field
          value={fr}
          onChangeText={(t) => {
            setFr(t);
            setForce(false);
          }}
          accents placeholder="la crème solaire" maxLength={60} state={tried && !fr.trim() ? 'error' : undefined} testID="custom-fr" />
      </View>
      <View style={{ gap: space.xs }}>
        <T v="small" w="600">
          Deutsch
        </T>
        <Field value={de} onChangeText={setDe} placeholder="die Sonnencreme" maxLength={60} onSubmitEditing={create} returnKeyType="done" state={tried && !de.trim() ? 'error' : undefined} testID="custom-de" />
      </View>
      {tried && (!fr.trim() || !de.trim()) ? <Note tone="danger">{!fr.trim() ? 'Trag das französische Wort ein.' : 'Trag die deutsche Bedeutung ein.'}</Note> : null}
      {existing && !force ? (
        <Note tone="info" title="Gibt es schon im Stapel" icon="info">
          <T v="small">
            „{existing.fr}“ ({germanOf(existing)}) ist schon dabei, mit Aussprache und Beispielsatz.
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, paddingTop: space.s }}>
            <Button label="Dieses Wort nehmen" size="s" onPress={() => pick(existing.id)} testID="custom-take-existing" />
            <Button label="Trotzdem neu anlegen" size="s" variant="outline" onPress={() => setForce(true)} testID="custom-force" />
          </View>
        </Note>
      ) : null}
      <T v="small" c="muted">
        Eigene Wörter kommen sofort in die Lernphase und tauchen in deiner nächsten Sitzung auf.
      </T>
      <Button label="Wort anlegen" icon="plus" wide disabled={!!existing && !force} onPress={create} testID="custom-create" />
    </Sheet>
  );
}
