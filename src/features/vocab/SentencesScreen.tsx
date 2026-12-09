/**
 * Satzkarten aus Fehlern: Sie entstehen im Bilanz-Test, beim Schreiben, im Gespräch und in
 * Übungen und laufen im Vokabeltrainer mit (Deutsch → Französisch).
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { dayOf } from '@/src/core/time';
import type { SentenceCard } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { speak } from '@/src/services/speech';
import { useToday } from '@/src/state/hooks';
import { removeSentence, useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, IconButton, Note, Screen, T, space, useTheme } from '@/src/ui';
import { SOURCE_LABEL, cardDueLabel, dayLabel } from './format';

/** Französischer Satz, der einzutippende Teil hervorgehoben. */
function Cloze({ sentence }: { sentence: SentenceCard }) {
  const { c } = useTheme();
  const at = sentence.cloze ? sentence.fr.indexOf(sentence.cloze) : -1;
  if (!sentence.cloze || at < 0) return <T w="600">{sentence.fr}</T>;
  return (
    <T w="600">
      {sentence.fr.slice(0, at)}
      <T w="700" style={{ color: c.primary, textDecorationLine: 'underline' }}>
        {sentence.cloze}
      </T>
      {sentence.fr.slice(at + sentence.cloze.length)}
    </T>
  );
}

export function SentencesScreen() {
  const { c } = useTheme();
  const sentences = useApp((s) => s.sentences);
  const cards = useApp((s) => s.cards);
  const rate = useApp((s) => s.settings.rate);
  const today = useToday();
  const [confirm, setConfirm] = useState<string | null>(null);
  const list = useMemo(() => [...sentences.values()].sort((a, b) => b.createdAt - a.createdAt), [sentences]);

  if (list.length === 0) {
    return (
      <Screen back title="Satzkarten">
        <Empty icon="pen" title="Noch keine Satzkarten" text="Satzkarten entstehen aus deinen Fehlern: im Bilanz-Test einer Einheit, in Übungen, beim Schreiben und im Gespräch. Du übst sie dann in deiner täglichen Sitzung, bis der Satz sitzt." />
      </Screen>
    );
  }

  return (
    <Screen back title="Satzkarten">
      <T c="muted">
        {list.length === 1 ? 'Ein Satz' : `${list.length} Sätze`} aus deinen Fehlern. Sie kommen in deiner täglichen Sitzung dran: Du siehst den deutschen Satz und antwortest auf Französisch.
      </T>
      {list.map((s) => {
        const card = cards.get(cardId(s.id, 'de-fr'));
        return (
          <Card key={s.id} testID={`sentence-${s.id}`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' }}>
              <Chip label={SOURCE_LABEL[s.source]} tone="primary" />
              <T v="caption" c="muted">
                {dayLabel(dayOf(s.createdAt))}
              </T>
            </View>
            <T v="heading">{s.de}</T>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
              <View style={{ flex: 1 }}>
                <Cloze sentence={s} />
              </View>
              <IconButton name="speaker" label="Satz anhören" color="primary" onPress={() => speak(s.fr, { rate })} testID={`sentence-speak-${s.id}`} />
            </View>
            {s.note ? (
              <Note tone="info" icon="info">
                {s.note}
              </Note>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <T v="small" c="muted" style={{ flex: 1 }}>
                {card ? `Nächste Abfrage: ${cardDueLabel(card, today)}${card.fails ? ` · ${card.fails}× vergessen` : ''}` : 'Keine Karte mehr'}
              </T>
              {confirm === s.id ? null : <Button label="Löschen" icon="trash" size="s" variant="ghost" onPress={() => setConfirm(s.id)} testID={`sentence-delete-${s.id}`} />}
            </View>
            {confirm === s.id ? (
              <Note tone="danger" title="Satzkarte löschen?">
                <T v="small">Die Karte verschwindet aus deinen Wiederholungen.</T>
                <View style={{ flexDirection: 'row', gap: space.s, paddingTop: space.s }}>
                  <Button label="Abbrechen" variant="outline" flex onPress={() => setConfirm(null)} testID="sentence-delete-cancel" />
                  <Button
                    label="Löschen"
                    tone={{ fg: c.onPrimary, bg: c.danger }}
                    icon="trash"
                    flex
                    onPress={() => {
                      removeSentence(s.id);
                      setConfirm(null);
                    }}
                    testID="sentence-delete-confirm"
                  />
                </View>
              </Note>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
