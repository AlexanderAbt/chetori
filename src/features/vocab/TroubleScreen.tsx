/**
 * Sorgenkinder: Wörter (und Satzkarten), die oft vergessen wurden. Gezieltes Üben fragt sie ab,
 * ohne den Zeitplan zu ändern.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { cardId } from '@/src/core/vocab/machine';
import { TROUBLE_FAILS, troubleItems, wordStatus } from '@/src/core/vocab/stats';
import { useApp, wordOf } from '@/src/state/store';
import { Button, Card, Chip, Empty, Note, Screen, T, space, useTheme } from '@/src/ui';
import { STATUS_LABEL, STATUS_TONE, germanOf } from './format';

/** So viele nimmt die Sitzung „Gezielt üben“ auf einmal (siehe SessionScreen). */
const SESSION_MAX = 20;

const TIMES = ['nullmal', 'einmal', 'zweimal', 'dreimal', 'viermal', 'fünfmal'];
const times = (n: number) => TIMES[n] ?? `${n}-mal`;

export function TroubleScreen() {
  const { c } = useTheme();
  const cards = useApp((s) => s.cards);
  const sentences = useApp((s) => s.sentences);
  useApp((s) => s.customWords);
  const items = useMemo(() => troubleItems(cards), [cards]);
  // geübt werden kann, was gerade nicht in der Lernphase steckt
  const ready = items.slice(0, SESSION_MAX).filter((t) => (cards.get(cardId(t.itemId, 'de-fr'))?.stage ?? 0) >= 3).length;

  if (items.length === 0) {
    return (
      <Screen back title="Sorgenkinder">
        <Empty
          icon="check"
          title="Keine Sorgenkinder"
          text={`Wörter, die du ${times(TROUBLE_FAILS)} oder öfter vergisst, sammeln sich automatisch hier. Dann kannst du sie gezielt üben.`}
        />
      </Screen>
    );
  }

  return (
    <Screen
      back
      title="Sorgenkinder"
      footer={
        <Button
          label="Gezielt üben"
          sub={ready ? `${ready} ${ready === 1 ? 'Karte' : 'Karten'}, ändert deinen Zeitplan nicht` : 'gerade alle in der Lernphase'}
          wide
          size="l"
          disabled={!ready}
          onPress={() => router.push('/lernen?mode=sorgen')}
          testID="trouble-practice"
        />
      }>
      <T c="muted" testID="trouble-explain">
        Wörter, die du mindestens {times(TROUBLE_FAILS)} vergessen hast, landen automatisch hier, und gezieltes Üben fragt sie zusätzlich ab, ohne deinen Zeitplan zu ändern.
      </T>
      {!ready ? <Note tone="info">Alle Sorgenkinder stecken gerade in der Lernphase. Sie kommen in deiner normalen Sitzung dran.</Note> : null}
      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }} testID="trouble-list">
        {items.map((t, i) => {
          const word = wordOf(t.itemId);
          const sentence = word ? undefined : sentences.get(t.itemId);
          if (!word && !sentence) return null;
          const status = word ? wordStatus(word.id, cards) : null;
          const body = (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T w="600">{word ? word.fr : sentence!.fr}</T>
                <T v="small" c="muted">
                  {word ? germanOf(word) : `Satzkarte: ${sentence!.de}`}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <View>
                  <Chip label={`${t.fails}× vergessen`} tone="danger" />
                </View>
                {status ? (
                  <View>
                    <Chip label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />
                  </View>
                ) : null}
              </View>
            </View>
          );
          if (!word) return <View key={t.itemId}>{body}</View>;
          return (
            <Pressable key={t.itemId} accessibilityRole="button" onPress={() => router.push(`/wort?id=${encodeURIComponent(word.id)}`)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })} testID={`trouble-${word.id}`}>
              {body}
            </Pressable>
          );
        })}
      </Card>
    </Screen>
  );
}
