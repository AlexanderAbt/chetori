/**
 * Echte Inhalte: Podcasts, Nachrichten und Videos in einfachem Französisch. Verlinkt statt
 * kopiert, gedacht als Übergang zu authentischem Material ab B1.
 */
import { Linking, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import { LEVELS } from '@/src/content/schema';
import type { LinkItem } from '@/src/content/schema';
import { unlockedLevels } from '@/src/core/motivation/progress';
import { useLevelInput } from '@/src/state/hooks';
import { Button, Card, Chip, Icon, Note, Screen, Section, T, goBack, space, type IconName } from '@/src/ui';

const KIND: Record<LinkItem['kind'], { label: string; icon: IconName }> = {
  podcast: { label: 'Podcast', icon: 'headphones' },
  news: { label: 'Nachrichten', icon: 'globe' },
  video: { label: 'Video', icon: 'play' },
};

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');

export function MediaScreen() {
  const unlocked = unlockedLevels(useLevelInput());
  const links = SPEAKWRITE.links;
  const levels = LEVELS.filter((l) => links.some((x) => x.level === l));
  return (
    <Screen back title="Echte Inhalte" onBack={() => goBack('/hoeren')}>
      <T c="muted">Podcasts, Nachrichten und Videos für Lernende, in einfachem Französisch. Sie öffnen sich im Browser, die App kopiert nichts.</T>
      {!unlocked.B1 ? (
        <Note tone="info" icon="info" title="Gedacht ab B1">
          Reinhören kannst du jederzeit. Viel wird jetzt noch schwer sein, die Texte in „Hören & Lesen“ passen besser zu deinem Wortschatz.
        </Note>
      ) : null}
      {levels.map((level) => (
        <Section key={level} title={`Ab ${level}`}>
          {links
            .filter((l) => l.level === level)
            .map((l) => (
              <Card key={l.id} testID={`media-${l.id}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <Icon name={KIND[l.kind].icon} color="primary" />
                  <T v="heading" style={{ flex: 1 }}>
                    {l.title}
                  </T>
                </View>
                <View style={{ flexDirection: 'row', gap: space.xs }}>
                  <Chip label={l.level} tone="primary" />
                  <Chip label={KIND[l.kind].label} />
                </View>
                <T v="small">{l.note}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <Button label="Öffnen" icon="link" variant="soft" size="s" onPress={() => void Linking.openURL(l.url)} testID={`media-open-${l.id}`} />
                  <T v="caption" c="faint" numberOfLines={1} style={{ flex: 1 }}>
                    {hostOf(l.url)}
                  </T>
                </View>
              </Card>
            ))}
        </Section>
      ))}
    </Screen>
  );
}
