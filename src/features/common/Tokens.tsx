/**
 * Französischer Text zum Antippen: Jedes Wort zeigt Übersetzung und Aussprache und lässt sich als
 * Karte speichern. Gebraucht im Einstiegsdialog der Einheiten und im Text-Leser.
 */
import { useState } from 'react';
import { View, type TextStyle } from 'react-native';
import { WORD_BY_ID } from '@/src/content/pack';
import type { Piece } from '@/src/content/types';
import { STRUCTURE_FORMS } from '@/src/core/lexicon/structure';
import { cardId } from '@/src/core/vocab/machine';
import { wordStatus } from '@/src/core/vocab/stats';
import { speak } from '@/src/services/speech';
import { addCustomWord, introduce, useApp } from '@/src/state/store';
import { Button, Chip, IconButton, Note, Sheet, T, space, useTheme, type FontName } from '@/src/ui';
import { STATUS_LABEL, STATUS_TONE, germanOf } from '../vocab/format';

export type TappedWord = { surface: string; wordId: string; de: string; context?: { fr: string; de: string } };

/**
 * Eine Zeile aus antippbaren Stücken. `known` markiert, welche Wörter der Lernende kennt:
 * unbekannte Wörter des Stapels sind gepunktet unterstrichen. `active` hebt die Zeile hervor
 * (Mitlesen).
 */
export function TokenText({
  pieces,
  known,
  onWord,
  context,
  active,
  v = 'body',
  size,
  style,
}: {
  pieces: readonly Piece[];
  known?: ReadonlySet<string>;
  onWord?: (word: TappedWord) => void;
  context?: { fr: string; de: string };
  active?: boolean;
  v?: FontName;
  /** eigene Schriftgröße (lange Lesetexte); gilt auch für die antippbaren Wörter */
  size?: { fontSize: number; lineHeight: number };
  style?: TextStyle;
}) {
  const { c } = useTheme();
  return (
    <T v={v} style={[size, active ? { color: c.primary } : null, style]}>
      {pieces.map((piece, i) => {
        if (typeof piece === 'string') return piece;
        const [surface, wordId, de] = piece;
        const unknown = !!wordId && !!known && !known.has(wordId);
        return (
          <T
            key={i}
            v={v}
            onPress={onWord ? () => onWord({ surface, wordId, de: de ?? '', context }) : undefined}
            style={[size, active ? { color: c.primary } : null, unknown ? { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: c.accent } : null]}>
            {surface}
          </T>
        );
      })}
    </T>
  );
}

/** Was beim Antippen eines Worts erscheint: Übersetzung, Aussprache, „Als Karte speichern“. */
export function WordSheet({ word, onClose }: { word: TappedWord | null; onClose: () => void }) {
  const cards = useApp((s) => s.cards);
  const custom = useApp((s) => s.customWords);
  const rate = useApp((s) => s.settings.rate);
  const [saved, setSaved] = useState<string | null>(null);
  if (!word) return <Sheet visible={false} onClose={onClose} />;
  const entry = word.wordId ? WORD_BY_ID.get(word.wordId) : undefined;
  const fr = entry?.fr ?? word.surface;
  const structure = !entry && STRUCTURE_FORMS[word.surface.toLowerCase().replace(/[’ʼ]/g, "'")] !== undefined;
  const hasCard = entry ? cards.has(cardId(entry.id, 'fr-de')) || cards.has(cardId(entry.id, 'de-fr')) : [...custom.values()].some((w) => w.fr.toLowerCase() === word.surface.toLowerCase());
  const close = () => {
    setSaved(null);
    onClose();
  };
  const save = () => {
    if (entry) introduce([entry.id]);
    else addCustomWord({ fr: word.surface.toLowerCase(), de: word.de, ex: word.context });
    setSaved(fr);
  };
  return (
    <Sheet visible onClose={close} title={fr}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="heading" testID="word-sheet-de">
            {entry ? germanOf(entry) : word.de || 'Keine Übersetzung hinterlegt'}
          </T>
          {entry?.ipa ? <T c="muted">[{entry.ipa}]</T> : null}
          {entry && entry.fr.toLowerCase() !== word.surface.toLowerCase() ? (
            <T v="small" c="muted">
              im Text: {word.surface}
            </T>
          ) : null}
        </View>
        <IconButton name="speaker" label="Anhören" color="primary" bg="primarySoft" onPress={() => speak(fr, { rate })} />
      </View>
      {entry ? <Chip label={STATUS_LABEL[wordStatus(entry.id, cards)]} tone={STATUS_TONE[wordStatus(entry.id, cards)]} /> : null}
      {entry?.note ? (
        <T v="small" c="muted">
          {entry.note}
        </T>
      ) : null}
      {saved ? (
        <Note tone="success" icon="check">
          Gespeichert. Das Wort kommt in deiner nächsten Lern-Sitzung dran.
        </Note>
      ) : hasCard ? (
        <T v="small" c="muted">
          Dieses Wort ist schon unter deinen Karten.
        </T>
      ) : structure || (!entry && !word.de) ? null : (
        <Button label="Als Karte speichern" icon="plus" variant="soft" wide onPress={save} testID="word-sheet-save" />
      )}
    </Sheet>
  );
}
