/**
 * Rollenspiel: Szene auf Deutsch, zwei bis drei Aufgaben, dann das Gespräch mit der App.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { Roleplay } from '@/src/content/schema';
import { useStudyTimer } from '@/src/state/hooks';
import { Button, Card, Chip, Empty, Note, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { ChatSession } from './ChatSession';
import { LaterNote, PhraseList, TaskCheck, useAi, useWorkLevel } from './shared';

export function RoleplayScreen() {
  useStudyTimer('speak');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const roleplay = SPEAKWRITE.roleplays.find((r) => r.id === id);
  if (!roleplay)
    return (
      <Screen back title="Rollenspiel" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Dieses Rollenspiel gibt es nicht" />
      </Screen>
    );
  return <Roleplayer key={roleplay.id} roleplay={roleplay} />;
}

function Roleplayer({ roleplay }: { roleplay: Roleplay }) {
  const { c } = useTheme();
  const ai = useAi();
  const work = useWorkLevel();
  const [round, setRound] = useState(0);
  const [started, setStarted] = useState(false);

  if (started && ai !== null)
    return (
      <ChatSession
        key={round}
        onRestart={() => setRound((r) => r + 1)}
        setup={{
          kind: 'roleplay',
          scenarioId: roleplay.id,
          title: roleplay.title,
          level: roleplay.level,
          role: roleplay.aiRole,
          tasks: roleplay.tasks,
          taskKeys: roleplay.taskKeys,
          opener: roleplay.opener,
          script: roleplay.script,
          helps: roleplay.helps,
          ai,
          context: roleplay.scene,
        }}
      />
    );

  return (
    <Screen
      back
      title={roleplay.title}
      onBack={() => goBack('/sprechen')}
      footer={<Button label="Gespräch beginnen" icon="chat" wide size="l" disabled={ai === null} onPress={() => setStarted(true)} testID="rp-start" />}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Chip label={roleplay.level} tone="primary" />
        <Chip label="Rollenspiel" />
      </View>
      <LaterNote level={roleplay.level} work={work.level} />
      <Card>
        <T v="heading">Die Situation</T>
        <T testID="rp-scene">{roleplay.scene}</T>
      </Card>
      <Card>
        <T v="heading">Deine Aufgaben</T>
        {roleplay.tasks.map((t, i) => (
          <TaskCheck key={i} text={t} done={false} />
        ))}
        <T v="small" c="muted">
          Die Häkchen füllen sich, sobald du eine Aufgabe im Gespräch erledigst.
        </T>
      </Card>
      <Section title="So geht es">
        <T v="small" c="muted">
          Die App eröffnet das Gespräch und liest jede Antwort vor. Du antwortest per Mikrofon oder Tastatur. Unterbrochen wird nicht: Fehler kommen erst danach dran. Hilfen: „Hinweis“ zeigt nützliche Sätze, „Übersetzung“ die letzte Antwort auf Deutsch, „Langsamer“ spricht sie noch einmal langsam.
        </T>
        {ai === null ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <T v="small" c="muted">
              Prüfe die KI …
            </T>
          </View>
        ) : ai ? (
          <Note tone="success" icon="check">
            Mit KI: Die App antwortet frei auf das, was du sagst, und nennt danach deine wichtigsten Fehler.
          </Note>
        ) : (
          <Note tone="info" icon="info">
            Ohne KI antwortet die App mit vorbereiteten Sätzen der Reihe nach. Die Aufgaben erkennt sie an Stichwörtern. Danach vergleichst du selbst mit nützlichen Sätzen.
          </Note>
        )}
      </Section>
      <Section title="Nützliche Sätze">
        <PhraseList phrases={roleplay.helps} testPrefix="rp-help" />
      </Section>
    </Screen>
  );
}
