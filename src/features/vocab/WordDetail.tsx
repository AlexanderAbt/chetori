/**
 * Wort-Detail: alles zum Wort, der Lernstand je Richtung, die letzten Abfragen und die Aktionen
 * „Jetzt lernen“, „Als Nächstes lernen“, „Zu Liste hinzufügen“.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import { RATING_LABEL, type Card as CardDoc } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { wordStatus } from '@/src/core/vocab/stats';
import { useToday } from '@/src/state/hooks';
import { prioritize, useApp, wordOf } from '@/src/state/store';
import { Button, Card, Chip, Empty, Note, Row, Screen, Section, T, space, useTheme } from '@/src/ui';
import { Example, WordHead } from './cards';
import { DIRECTION_LABEL, MODE_LABEL, POS_LABEL, RATING_TONE, STATUS_LABEL, STATUS_TONE, cardDueLabel, dayLabel, stageLabel } from './format';
import { AddToListSheet } from './WordParts';

const RECENT = 8;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
      <T v="small" c="muted" style={{ width: 120 }}>
        {label}
      </T>
      <T v="small" style={{ flex: 1 }}>
        {value}
      </T>
    </View>
  );
}

function DirectionState({ title, card, today }: { title: string; card: CardDoc | undefined; today: number }) {
  return (
    <View style={{ gap: 4 }}>
      <T w="600">{title}</T>
      <Fact label="Stufe" value={stageLabel(card)} />
      {card ? <Fact label="Nächste Abfrage" value={cardDueLabel(card, today)} /> : null}
      {card ? <Fact label="Fehlversuche" value={card.fails ? `${card.fails}× vergessen` : 'keine'} /> : null}
    </View>
  );
}

export function WordDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = String(params.id ?? '');
  const custom = useApp((s) => s.customWords);
  const cards = useApp((s) => s.cards);
  const reviews = useApp((s) => s.reviews);
  const priority = useApp((s) => s.priority);
  const lists = useApp((s) => s.lists);
  const today = useToday();
  const { c } = useTheme();
  const [listOpen, setListOpen] = useState(false);
  // eigene Wörter liegen im Lernstand: custom abonniert, damit ein neues Wort sofort erscheint
  const word = custom.get(id) ?? wordOf(id);
  const recent = useMemo(() => reviews.filter((r) => r.itemId === id).slice(-RECENT).reverse(), [reviews, id]);
  const reviewCount = useMemo(() => reviews.reduce((n, r) => n + (r.itemId === id ? 1 : 0), 0), [reviews, id]);

  if (!word) {
    return (
      <Screen back title="Wort">
        <Empty icon="search" title="Wort nicht gefunden" text="Vielleicht wurde es gelöscht." />
      </Screen>
    );
  }

  const status = wordStatus(word.id, cards);
  const isNew = status === 'neu';
  const queued = priority.includes(word.id);
  const inLists = lists.filter((l) => l.wordIds.includes(word.id));
  const meanings = word.de.slice(1);

  return (
    <Screen
      back
      title="Wort"
      footer={
        isNew ? (
          <>
            <Button label="Jetzt lernen" wide size="l" onPress={() => router.push(`/lernen?mode=woerter&ids=${encodeURIComponent(word.id)}`)} testID="word-learn" />
            <Button label={queued ? 'Vorgemerkt' : 'Als Nächstes lernen'} icon={queued ? 'check' : undefined} variant="soft" wide disabled={queued} onPress={() => prioritize([word.id])} testID="word-prioritize" />
          </>
        ) : undefined
      }>
      <Card>
        <WordHead word={word} />
        <T v="heading" center testID="word-meaning">
          {word.de[0]}
        </T>
        {meanings.length ? (
          <T c="muted" center>
            auch: {meanings.join(', ')}
          </T>
        ) : null}
        {word.alt?.length ? (
          <T v="small" c="muted" center>
            Auch richtig: {word.alt.join(', ')}
          </T>
        ) : null}
        {word.note ? (
          <T v="small" c="muted" center>
            {word.note}
          </T>
        ) : null}
        <Example word={word} />
        <View style={{ gap: 4, paddingTop: space.xs }}>
          {word.custom ? (
            <Fact label="Herkunft" value="von dir angelegt, nicht im Stapel" />
          ) : (
            <>
              <Fact label="Wortart" value={POS_LABEL[word.pos] ?? word.pos} />
              <Fact label="Niveau" value={word.level} />
              <Fact label="Thema" value={word.theme} />
              <Fact label="Häufigkeit" value={`Platz ${word.rank + 1} von ${WORDS.length}`} />
            </>
          )}
        </View>
      </Card>

      {queued && isNew ? (
        <Note tone="success" icon="check">
          Vorgemerkt: Das Wort kommt als nächstes neues Wort in deiner Sitzung dran.
        </Note>
      ) : null}

      <Section title="Lernstand">
        <Card testID="word-progress">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <T v="small" c="muted">
              Status
            </T>
            <Chip label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} testID="word-status" />
          </View>
          {isNew ? (
            <T c="muted">Noch nicht gelernt. Mit „Jetzt lernen“ führst du es sofort ein, „Als Nächstes lernen“ setzt es an die Spitze der neuen Wörter.</T>
          ) : (
            <View style={{ gap: space.m }}>
              <DirectionState title={DIRECTION_LABEL['fr-de']} card={cards.get(cardId(word.id, 'fr-de'))} today={today} />
              <DirectionState title={DIRECTION_LABEL['de-fr']} card={cards.get(cardId(word.id, 'de-fr'))} today={today} />
            </View>
          )}
        </Card>
      </Section>

      {recent.length ? (
        <Section title={reviewCount > RECENT ? `Letzte Abfragen (${RECENT} von ${reviewCount})` : 'Letzte Abfragen'}>
          <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
            {recent.map((r, i) => (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderBottomWidth: i === recent.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
                <View style={{ flex: 1 }}>
                  <T v="small">{dayLabel(r.day)}</T>
                  <T v="caption" c="muted">
                    {r.cardId.endsWith('de-fr') ? 'Deutsch → Französisch' : 'Französisch → Deutsch'} · {MODE_LABEL[r.mode]}
                    {r.input ? ` · „${r.input}“` : ''}
                  </T>
                </View>
                <View>
                  <Chip label={RATING_LABEL[r.rating]} tone={RATING_TONE[r.rating]} />
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
        <Row icon="star" title="Zu Liste hinzufügen" sub={inLists.length ? `In: ${inLists.map((l) => l.name).join(', ')}` : 'Eigene Listen, z. B. „Urlaub“'} onPress={() => setListOpen(true)} last testID="word-add-list" />
      </Card>

      <AddToListSheet wordId={word.id} visible={listOpen} onClose={() => setListOpen(false)} />
    </Screen>
  );
}
