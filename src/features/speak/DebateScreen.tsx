/**
 * Debatte: eine These, Argumente dafür und dagegen, nützliche Wendungen. Dann verteidigt man
 * seine Seite gegen die Einwände der App. Ohne KI gibt es vorbereitete Einwände gegen die These,
 * also verteidigt man dann die These.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SPEAKWRITE } from '@/src/content/pack';
import type { Debate } from '@/src/content/schema';
import { useStudyTimer } from '@/src/state/hooks';
import { Button, Card, Chip, Empty, Note, Screen, Section, T, goBack, space, useTheme } from '@/src/ui';
import { ChatSession } from './ChatSession';
import { LaterNote, PhraseList, useAi, useWorkLevel } from './shared';

type Side = 'pro' | 'contra';

/** Aufgaben jeder Debatte, ohne KI an Stichwörtern erkannt. */
const TASKS = ['Begründe deine Meinung mit einem Argument.', 'Geh auf einen Einwand ein: Gib recht oder widersprich.', 'Fass am Ende deine Position zusammen.'];
const TASK_KEYS = [
  ['parce que', 'car ', 'puisque', 'a mon avis', 'je pense que', 'je trouve que', 'selon moi', 'a mon sens', "d'abord", 'premierement'],
  ['certes', 'vous avez raison', "c'est vrai", "je ne suis pas d'accord", 'je ne partage pas', 'au contraire', 'pourtant', 'cependant', 'admettons', 'en revanche', 'oui, mais', "d'accord, mais"],
  ['pour conclure', 'en conclusion', 'en resume', 'pour resumer', 'finalement', 'bref', 'en somme'],
];

export function DebateScreen() {
  useStudyTimer('speak');
  const { id } = useLocalSearchParams<{ id?: string }>();
  const debate = SPEAKWRITE.debates.find((d) => d.id === id);
  if (!debate)
    return (
      <Screen back title="Debatte" onBack={() => goBack('/sprechen')}>
        <Empty icon="alert" title="Diese Debatte gibt es nicht" />
      </Screen>
    );
  return <Debater key={debate.id} debate={debate} />;
}

function Debater({ debate }: { debate: Debate }) {
  const { c } = useTheme();
  const ai = useAi();
  const work = useWorkLevel();
  const [side, setSide] = useState<Side>('pro');
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const chosen: Side = ai ? side : 'pro';
  const { thesis } = debate;

  if (started && ai !== null)
    return (
      <ChatSession
        key={round}
        onRestart={() => setRound((r) => r + 1)}
        setup={{
          kind: 'debate',
          scenarioId: debate.id,
          title: 'Debatte',
          level: debate.level,
          role: `Tu débats avec l'apprenant (niveau ${debate.level}). Thèse : « ${thesis.fr} » L'apprenant est ${chosen === 'pro' ? 'pour' : 'contre'} cette thèse ; toi, tu défends la position opposée. Fais une objection polie et concrète à la fois, puis pose une question.`,
          tasks: TASKS,
          taskKeys: TASK_KEYS,
          opener:
            chosen === 'pro'
              ? { fr: `Le sujet du jour : « ${thesis.fr} » Vous êtes pour, moi je suis plutôt contre. Alors, convainquez-moi : pourquoi ?`, de: `Das Thema heute: „${thesis.de}“ Sie sind dafür, ich bin eher dagegen. Also, überzeugen Sie mich: Warum?` }
              : { fr: `Le sujet du jour : « ${thesis.fr} » Moi, je suis pour. Vous êtes contre ? Expliquez-moi pourquoi.`, de: `Das Thema heute: „${thesis.de}“ Ich bin dafür. Sie sind dagegen? Erklären Sie mir, warum.` },
          script: debate.script,
          helps: [...debate.useful, ...(chosen === 'pro' ? debate.pro : debate.contra)],
          ai,
          context: `These: ${thesis.fr}`,
        }}
      />
    );

  return (
    <Screen back title="Debatte" onBack={() => goBack('/sprechen')} footer={<Button label="Debatte beginnen" icon="chat" wide size="l" disabled={ai === null} onPress={() => setStarted(true)} testID="db-start" />}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Chip label={debate.level} tone="primary" />
        <Chip label="Debatte" />
      </View>
      <LaterNote level={debate.level} work={work.level} />
      <Card>
        <T v="caption" c="muted">
          These
        </T>
        <T v="heading" testID="db-thesis">
          {thesis.fr}
        </T>
        <T c="muted">{thesis.de}</T>
      </Card>

      <Section title="Deine Seite">
        {ai === null ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <T v="small" c="muted">
              Prüfe die KI …
            </T>
          </View>
        ) : ai ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Ich bin dafür" flex variant={side === 'pro' ? 'primary' : 'outline'} onPress={() => setSide('pro')} testID="db-side-pro" />
            <Button label="Ich bin dagegen" flex variant={side === 'contra' ? 'primary' : 'outline'} onPress={() => setSide('contra')} testID="db-side-contra" />
          </View>
        ) : (
          <Note tone="info" icon="info">
            <T v="small" testID="db-side-note">
              Ohne KI kommen vorbereitete Einwände gegen die These. Du verteidigst deshalb die These. Mit KI kannst du auch dagegen argumentieren.
            </T>
          </Note>
        )}
        <T v="small" c="muted">
          {`Du argumentierst ${chosen === 'pro' ? 'dafür' : 'dagegen'}, die App hält dagegen. Aufgaben: ${TASKS.join(' ')}`}
        </T>
      </Section>

      <Section title={chosen === 'pro' ? 'Argumente für dich' : 'Argumente für dich (dagegen)'}>
        <PhraseList phrases={chosen === 'pro' ? debate.pro : debate.contra} testPrefix="db-mine" />
      </Section>
      <Section title="Darauf musst du gefasst sein">
        <PhraseList phrases={chosen === 'pro' ? debate.contra : debate.pro} testPrefix="db-other" />
      </Section>
      <Section title="Nützliche Wendungen">
        <PhraseList phrases={debate.useful} testPrefix="db-useful" />
      </Section>
    </Screen>
  );
}
