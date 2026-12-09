/**
 * Freies Gespräch über ein selbst gewähltes Thema. Geht nur mit KI: Ohne sie kann niemand
 * vorhersehen, was man sagt. Dann verweist die Seite ehrlich auf Rollenspiele und Debatten.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import { useStudyTimer } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Field, Note, Row, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { ChatSession } from './ChatSession';
import { doneIds, ITEMS, ordered } from './catalog';
import { LevelChips, useAi, useWorkLevel } from './shared';

const TOPICS = ['Mein Wochenende', 'Urlaub und Reisen', 'Meine Arbeit', 'Essen und Kochen', 'Ein Film oder eine Serie', 'Sport und Bewegung', 'Pläne für nächstes Jahr', 'Meine Stadt'];

export function FreeChatScreen() {
  useStudyTimer('speak');
  const { c } = useTheme();
  const ai = useAi();
  const work = useWorkLevel();
  const conversations = useApp((s) => s.conversations);
  const writings = useApp((s) => s.writings);
  const activities = useApp((s) => s.activities);
  const [topic, setTopic] = useState('');
  const [started, setStarted] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const done = useMemo(() => doneIds(conversations, writings, activities), [conversations, writings, activities]);

  if (ai && started)
    return (
      <ChatSession
        key={round}
        onRestart={() => setRound((r) => r + 1)}
        setup={{
          kind: 'free',
          scenarioId: started,
          title: 'Freies Gespräch',
          level: work.level,
          role: `Tu es un ami francophone sympathique. Tu discutes avec l'apprenant (niveau ${work.level}) de ce sujet : « ${started} ». Parle simplement, utilise surtout des mots courants, n'introduis que peu de mots nouveaux, pose une question à la fois.`,
          tasks: [],
          opener: null,
          script: [],
          helps: [
            { fr: 'Tu peux répéter, s’il te plaît ?', de: 'Kannst du das bitte wiederholen?' },
            { fr: 'Comment on dit … en français ?', de: 'Wie sagt man … auf Französisch?' },
            { fr: 'Je ne suis pas sûr(e), mais je pense que…', de: 'Ich bin nicht sicher, aber ich glaube, dass …' },
            { fr: 'Et toi, qu’est-ce que tu en penses ?', de: 'Und du, was hältst du davon?' },
            { fr: 'Par exemple, …', de: 'Zum Beispiel …' },
          ],
          ai: true,
          context: `Thema: ${started}`,
        }}
      />
    );

  const roleplay = ordered(ITEMS.roleplay, work.level, done)[0];
  const debate = ordered(ITEMS.debate, work.level, done)[0];

  return (
    <Screen back title="Freies Gespräch" onBack={() => goBack('/sprechen')} footer={ai ? <Button label="Gespräch beginnen" icon="chat" wide size="l" disabled={!topic.trim()} onPress={() => setStarted(topic.trim())} testID="free-start" /> : undefined}>
      {ai === null ? (
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
          <ActivityIndicator color={c.primary} />
          <T c="muted">Prüfe die Verbindung zur KI …</T>
        </View>
      ) : ai ? (
        <>
          <T c="muted">Fünf bis fünfzehn Minuten am Tag über ein Thema deiner Wahl. Die KI spricht auf deinem Niveau und unterbricht nicht. Danach siehst du deine wichtigsten Fehler.</T>
          <Section title="Worüber möchtest du sprechen?">
            <Field value={topic} onChangeText={setTopic} placeholder="Ein Thema, auf Deutsch oder Französisch" onSubmitEditing={() => topic.trim() && setStarted(topic.trim())} testID="free-topic" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {TOPICS.map((t, i) => (
                <Chip key={t} label={t} active={topic === t} onPress={() => setTopic(t)} testID={`free-topic-${i}`} />
              ))}
            </View>
          </Section>
        </>
      ) : (
        <>
          <Card testID="free-no-ai">
            <T v="heading">Dafür braucht es eine KI</T>
            <T>Im freien Gespräch kann niemand vorher wissen, was du sagst. Darauf passend zu antworten, kann nur ein Sprachmodell. Gerade ist keins verbunden.</T>
            <T c="muted">In Rollenspielen und Debatten sprichst du auch ohne KI: Die App antwortet mit vorbereiteten Sätzen und erkennt deine Aufgaben an Stichwörtern.</T>
            <Button label="KI im Profil verbinden" variant="ghost" size="s" onPress={() => router.push('/profil')} testID="free-profile" />
          </Card>
          <Section title="Stattdessen">
            <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
              {roleplay ? <Row icon="chat" title={`Rollenspiel: ${roleplay.title}`} sub={roleplay.sub} right={<LevelChips level={roleplay.level} work={work.level} />} onPress={() => router.push(roleplay.route)} testID="free-roleplay" /> : null}
              {debate ? <Row icon="people" title="Debatte" sub={debate.title} right={<LevelChips level={debate.level} work={work.level} />} onPress={() => router.push(debate.route)} testID="free-debate" /> : null}
              <Row icon="list" title="Alle Rollenspiele und Debatten" onPress={() => router.navigate('/sprechen')} last testID="free-all" />
            </Card>
          </Section>
          <Note tone="info">{`Freies Gespräch ist für B1 gedacht. Es gibt ${SPEAKWRITE.roleplays.length} Rollenspiele und ${SPEAKWRITE.debates.length} Debatten mit vorbereiteten Antworten.`}</Note>
        </>
      )}
    </Screen>
  );
}
