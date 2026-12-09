/**
 * Laut-Training, Übersicht: der kleine Kurs aus zehn Sitzungen (Wortpaare unterscheiden) und die
 * Laut-Schrift-Karten (Wie schreibt man den Laut?).
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SOUNDS } from '@/src/content/pack';
import type { PhonieCard } from '@/src/content/schema';
import { speak } from '@/src/services/speech';
import { useStudyTimer } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Note, ProgressBar, Row, Screen, Section, Sheet, T, goBack, radius, space, useTheme } from '@/src/ui';
import { focusLabel, ipaLabel, shortDay } from './logic';
import { useStopOnLeave } from './player';

export function SoundsScreen() {
  useStudyTimer('listen');
  useStopOnLeave();
  const activities = useApp((s) => s.activities);
  const [card, setCard] = useState<PhonieCard | null>(null);
  // letzte Runde je Sitzung
  const last = useMemo(() => {
    const out = new Map<string, { day: number; correct: number; total: number }>();
    for (const a of activities) if (a.kind === 'sound') out.set(a.refId, { day: a.day, correct: a.correct ?? 0, total: a.total ?? 0 });
    return out;
  }, [activities]);
  const sessions = SOUNDS.sessions;
  const doneCount = sessions.filter((s) => last.has(s.id)).length;
  const next = sessions.find((s) => !last.has(s.id));

  return (
    <Screen back title="Laut-Training" onBack={() => goBack('/hoeren')}>
      <T c="muted">Ein Wort wird gesprochen, du tippst an, welches es war: vin oder vent? Wechselnde Stimmen, sofortige Rückmeldung. Etwa zehn Sitzungen reichen für einen deutlichen Fortschritt.</T>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <T v="heading">Dein Kurs</T>
          <T c="muted" testID="sounds-progress">
            {doneCount} von {sessions.length} erledigt
          </T>
        </View>
        <ProgressBar value={doneCount / sessions.length} color="success" />
        {next ? (
          <Button label={`Weiter: ${next.title}`} wide onPress={() => router.push(`/laut?id=${next.id}` as never)} testID="sounds-next" />
        ) : (
          <T v="small" c="muted">
            Alle Sitzungen geschafft. Wiederhole die, bei denen du am meisten verwechselt hast.
          </T>
        )}
      </Card>

      <Section title="Sitzungen">
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          {sessions.map((s, i) => {
            const l = last.get(s.id);
            return (
              <Row
                key={s.id}
                icon={l ? 'check' : 'speaker'}
                tone={l ? 'success' : undefined}
                title={`${i + 1}. ${s.title}`}
                sub={`${focusLabel(s)} · ${s.pairs.length} Wortpaare${l ? ` · erledigt am ${shortDay(l.day)}, ${l.total ? Math.round((l.correct / l.total) * 100) : 0} %` : ''}`}
                onPress={() => router.push(`/laut?id=${s.id}` as never)}
                last={i === sessions.length - 1}
                testID={`sound-${s.id}`}
              />
            );
          })}
        </Card>
      </Section>

      <Section title="Laut und Schrift">
        <T v="small" c="muted">
          Wie schreibt man den Laut? Antippen zeigt alle Schreibungen mit Beispielen zum Anhören.
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {SOUNDS.cards.map((p) => (
            <PhonieTile key={p.id} card={p} onPress={() => setCard(p)} />
          ))}
        </View>
      </Section>
      <PhonieSheet card={card} onClose={() => setCard(null)} />
    </Screen>
  );
}

function PhonieTile({ card, onPress }: { card: PhonieCard; onPress: () => void }) {
  const { c } = useTheme();
  const label = ipaLabel(card.ipa);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={card.title}
      onPress={onPress}
      testID={`phonie-${card.id}`}
      style={({ pressed }) => ({ flexBasis: '47%', flexGrow: 1, minHeight: 84, padding: space.m, gap: 2, borderRadius: radius.l, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1 })}>
      <T v="heading" c={label === 'stumm' ? 'muted' : 'primary'}>
        {label}
      </T>
      <T v="small" c="muted">
        {card.title}
      </T>
    </Pressable>
  );
}

function PhonieSheet({ card, onClose }: { card: PhonieCard | null; onClose: () => void }) {
  const rate = useApp((s) => s.settings.rate);
  if (!card) return <Sheet visible={false} onClose={onClose} />;
  const label = ipaLabel(card.ipa);
  return (
    <Sheet visible onClose={onClose} title={label === 'stumm' ? 'Stumm' : `Laut ${label}`}>
      <T v="heading" testID="phonie-title">
        {card.title}
      </T>
      {label === 'stumm' ? <Chip label="stumm: geschrieben, aber nicht gesprochen" tone="muted" /> : null}
      {card.spellings.map((sp) => (
        <View key={sp.graph} style={{ gap: space.xs }}>
          <T w="700">{sp.graph}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {sp.examples.map((ex) => (
              <Chip key={ex} label={ex} icon="speaker" tone="primary" onPress={() => speak(ex, { rate })} testID={`phonie-ex-${ex}`} />
            ))}
          </View>
        </View>
      ))}
      {card.note ? <Note tone="info">{card.note}</Note> : null}
    </Sheet>
  );
}
