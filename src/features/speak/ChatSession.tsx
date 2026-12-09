/**
 * Gespräch als Chat, gemeinsam für Rollenspiel, Debatte und freies Gespräch. Die App eröffnet,
 * man antwortet per Mikrofon oder Tastatur. Antworten kommen von der KI oder ohne KI aus den
 * vorbereiteten Sätzen. Während des Gesprächs wird nicht korrigiert; danach gibt es Transkript,
 * erledigte Aufgaben und die wichtigsten Fehler (mit KI) bzw. Sätze zum Vergleich (ohne KI).
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import type { Conversation } from '@/src/core/types';
import { newId } from '@/src/core/time';
import { ai, scriptedTurn, tasksDoneByKeys } from '@/src/services/ai';
import { speak, stopSpeaking } from '@/src/services/speech';
import type { Feedback } from '@/src/shared/api';
import { now, saveConversation } from '@/src/state/store';
import { Button, Card, Note, Screen, Section, Sheet, T, goBack, space, useTheme } from '@/src/ui';
import { ChatBubble, ErrorList, NewWords, OwnSentence, PhraseList, SLOW, SpeakOrType, TaskCheck, formatClock, formatDuration, useRate, type Phrase } from './shared';

export type ChatTurn = { who: 'me' | 'ai'; fr: string; de?: string };

export type ChatSetup = {
  kind: 'roleplay' | 'debate' | 'free';
  scenarioId: string;
  title: string;
  level: string;
  /** Rolle der KI als Anweisung auf Französisch */
  role: string;
  /** Aufgaben auf Deutsch */
  tasks: string[];
  /** Stichwörter je Aufgabe (Erkennung ohne KI) */
  taskKeys?: string[][];
  /** erster Satz der App; null: die KI eröffnet selbst */
  opener: Phrase | null;
  /** vorbereitete Antworten für den Betrieb ohne KI */
  script: Phrase[];
  /** nützliche Sätze für „Hinweis“ und zum Vergleich danach */
  helps: Phrase[];
  ai: boolean;
  /** Situation über dem Gespräch */
  context?: string;
};

type Reply = { fr: string; de: string; end: boolean; tasksDone: number[] };

export function ChatSession({ setup, onRestart }: { setup: ChatSetup; onRestart: () => void }) {
  const { c } = useTheme();
  const rate = useRate();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [silent, setSilent] = useState(false);
  const [input, setInput] = useState('');
  const [shownDe, setShownDe] = useState<Set<number>>(new Set());
  const [hints, setHints] = useState(false);
  const [phase, setPhase] = useState<'chat' | 'review'>('chat');
  const [feedback, setFeedback] = useState<Feedback | 'loading' | 'failed' | null>(null);
  const [startedAt] = useState(() => now());
  const [elapsed, setElapsed] = useState(0);
  const [id] = useState(() => newId('c'));
  const alive = useRef(true);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Stand für das Speichern beim Verlassen mitten im Gespräch
  const live = useRef({ turns, phase });
  live.current = { turns, phase };

  const record = (list: ChatTurn[]): Conversation => ({
    id,
    scenarioId: setup.scenarioId,
    kind: setup.kind,
    startedAt,
    durationSec: Math.max(1, Math.round((now() - startedAt) / 1000)),
    transcript: list,
    errors: [],
    newWords: [],
  });

  const reply = async (history: ChatTurn[]) => {
    setBusy(true);
    let next: Reply | null = null;
    if (setup.ai) {
      const r = await ai({ kind: 'chat', level: setup.level, mode: setup.kind, role: setup.role, tasks: setup.tasks, history: history.map(({ who, fr }) => ({ who, fr })) });
      if (r) next = { fr: r.fr, de: r.de, end: r.end, tasksDone: r.tasksDone };
    }
    if (!next && setup.script.length) next = { ...scriptedTurn(setup.script, history), tasksDone: [] };
    if (!alive.current) return;
    setBusy(false);
    if (!next) {
      setSilent(true);
      return;
    }
    const reply = next;
    const keys = setup.taskKeys ? tasksDoneByKeys({ taskKeys: setup.taskKeys }, history) : [];
    setDone((d) => [...new Set([...d, ...reply.tasksDone, ...keys])].filter((i) => i < setup.tasks.length).sort((a, b) => a - b));
    setTurns([...history, { who: 'ai', fr: reply.fr, de: reply.de }]);
    speak(reply.fr, { rate });
    if (reply.end) setEnded(true);
  };

  useEffect(() => {
    alive.current = true;
    if (setup.opener) {
      setTurns([{ who: 'ai', fr: setup.opener.fr, de: setup.opener.de }]);
      speak(setup.opener.fr, { rate });
    } else void reply([]);
    const timer = setInterval(() => setElapsed(Math.round((now() - startedAt) / 1000)), 1000);
    return () => {
      alive.current = false;
      clearInterval(timer);
      stopSpeaking();
      // mitten im Gespräch verlassen: das Gesagte trotzdem in den Verlauf
      const { turns: said, phase: at } = live.current;
      if (at === 'chat' && said.some((t) => t.who === 'me')) saveConversation(record(said));
    };
    // nur beim Start des Gesprächs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = (text: string) => {
    if (busy || ended) return;
    // gerade Apostrophe: so greifen die Stichwörter der Aufgaben auch bei „’“ aus der Akzent-Leiste
    const history: ChatTurn[] = [...turns, { who: 'me', fr: text.replace(/[’ʼ]/g, "'") }];
    setTurns(history);
    setInput('');
    void reply(history);
  };

  const lastAi = turns.reduce((at, t, i) => (t.who === 'ai' ? i : at), -1);
  const mine = turns.filter((t) => t.who === 'me');
  const toggleDe = (i: number) =>
    setShownDe((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const finish = () => {
    stopSpeaking();
    setPhase('review');
    if (mine.length === 0) return;
    const conversation = record(turns);
    saveConversation(conversation);
    if (!setup.ai) return;
    setFeedback('loading');
    void ai({ kind: 'feedback', level: setup.level, history: turns.map(({ who, fr }) => ({ who, fr })) }).then((r) => {
      if (r) saveConversation({ ...conversation, errors: r.errors, newWords: r.newWords });
      if (alive.current) setFeedback(r ?? 'failed');
    });
  };

  const taskList = setup.tasks.length ? (
    <View style={{ gap: space.xs }}>
      {setup.tasks.map((t, i) => (
        <TaskCheck key={i} text={t} done={done.includes(i)} testID={`chat-task-${i}${done.includes(i) ? '-done' : ''}`} />
      ))}
    </View>
  ) : null;

  if (phase === 'review') {
    const withAi = setup.ai && feedback !== 'failed';
    return (
      <Screen
        key="review"
        back
        title={setup.title}
        onBack={() => goBack('/sprechen')}
        footer={
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Noch einmal" variant="soft" flex onPress={onRestart} testID="chat-again" />
            <Button label="Fertig" flex onPress={() => goBack('/sprechen')} testID="chat-finish" />
          </View>
        }>
        <Card testID="chat-review">
          <T v="heading">Gespräch beendet</T>
          <T c="muted">{mine.length ? `${formatDuration(elapsed)}, ${mine.length} ${mine.length === 1 ? 'Antwort' : 'Antworten'} von dir. Gespeichert im Verlauf.` : 'Du hast noch nichts gesagt, deshalb ist nichts gespeichert.'}</T>
          {setup.tasks.length ? (
            <>
              <T w="600" testID="chat-task-count">{`${done.length} von ${setup.tasks.length} Aufgaben erledigt`}</T>
              {taskList}
            </>
          ) : null}
        </Card>

        {mine.length && withAi ? (
          feedback === 'loading' || feedback === null ? (
            <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
              <ActivityIndicator color={c.primary} />
              <T c="muted">Die KI sieht sich das Gespräch an …</T>
            </View>
          ) : typeof feedback === 'object' ? (
            <>
              <Note tone="info" icon="chat">
                {feedback.comment}
              </Note>
              <Section title="Die wichtigsten Fehler">
                <ErrorList errors={feedback.errors} source="conversation" testPrefix="chat-error" />
              </Section>
              {feedback.newWords.length ? (
                <Section title="Neue Wörter aus dem Gespräch">
                  <NewWords words={feedback.newWords} testPrefix="chat-word" />
                </Section>
              ) : null}
            </>
          ) : null
        ) : null}

        {mine.length && !withAi ? (
          <>
            {setup.ai ? <Note tone="warn">Die KI hat gerade keine Rückmeldung geschickt. Vergleiche selbst mit den nützlichen Sätzen.</Note> : null}
            <Section title="Zum Vergleich: nützliche Sätze">
              <T v="small" c="muted">
                Ohne KI gibt es keine Fehlerliste. Lies dein Transkript und vergleiche mit diesen Sätzen. Was du dir merken willst, speicherst du als Satzkarte.
              </T>
              <PhraseList phrases={setup.helps} save="conversation" testPrefix="chat-help" />
            </Section>
            <OwnSentence source="conversation" picks={mine.map((t) => t.fr)} testID="chat-own" />
          </>
        ) : null}

        {turns.length ? (
          <Section title="Transkript">
            <View style={{ gap: space.s }} testID="chat-transcript">
              {turns.map((t, i) => (
                <ChatBubble key={i} who={t.who} fr={t.fr} de={t.de} showDe label={t.who === 'me' ? 'Du' : undefined} />
              ))}
            </View>
          </Section>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen
      back
      title={setup.title}
      onBack={() => goBack('/sprechen')}
      fixed
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingRight: space.s }}>
          <T v="caption" c="muted" testID="chat-clock">
            {formatClock(elapsed)}
          </T>
          <Button label="Beenden" size="s" variant="outline" disabled={mine.length === 0} onPress={finish} testID="chat-end" />
        </View>
      }
      footer={
        ended || silent ? (
          <Button label="Auswertung ansehen" wide size="l" onPress={finish} testID="chat-review-open" />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              {setup.helps.length ? <Button label="Hinweis" size="s" variant="outline" flex onPress={() => setHints(true)} testID="chat-hint" /> : null}
              <Button label="Übersetzung" size="s" variant="outline" flex disabled={lastAi < 0} onPress={() => toggleDe(lastAi)} testID="chat-translate" />
              <Button label="Langsamer" size="s" variant="outline" flex disabled={lastAi < 0} onPress={() => lastAi >= 0 && speak(turns[lastAi].fr, { rate: SLOW })} testID="chat-slower" />
            </View>
            <SpeakOrType value={input} onChange={setInput} onSubmit={send} disabled={busy} hints={setup.helps.flatMap((h) => h.fr.split(/\s+/)).slice(0, 40)} testID="chat" autoFocus />
          </>
        )
      }>
      {taskList ? (
        <Card pad={space.m} testID="chat-tasks">
          {taskList}
        </Card>
      ) : null}
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: space.s, paddingBottom: space.s }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {setup.context ? (
          <T v="small" c="muted">
            {setup.context}
          </T>
        ) : null}
        {turns.map((t, i) => (
          <ChatBubble
            key={i}
            who={t.who}
            fr={t.fr}
            de={t.de}
            showDe={shownDe.has(i)}
            onToggleDe={t.who === 'ai' ? () => toggleDe(i) : undefined}
            onSpeak={t.who === 'ai' ? () => speak(t.fr, { rate }) : undefined}
            testID={`chat-turn-${i}`}
          />
        ))}
        {busy ? (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <ActivityIndicator color={c.primary} />
            <T v="small" c="muted">
              antwortet …
            </T>
          </View>
        ) : null}
        {ended ? (
          <Note tone="success" icon="check">
            <T v="small" testID="chat-ended">
              Das Gespräch ist zu Ende. In der Auswertung siehst du alles noch einmal.
            </T>
          </Note>
        ) : null}
        {silent ? <Note tone="warn">Die KI antwortet gerade nicht. Du kannst das Gespräch auswerten und später weitermachen.</Note> : null}
      </ScrollView>
      <Sheet visible={hints} onClose={() => setHints(false)} title="Nützliche Sätze">
        <T v="small" c="muted">
          Tipp „Übernehmen“, dann steht der Satz im Antwortfeld. Du kannst ihn noch anpassen.
        </T>
        <PhraseList
          phrases={setup.helps}
          onUse={(p) => {
            setInput(p.fr);
            setHints(false);
          }}
          testPrefix="chat-hint"
        />
      </Sheet>
    </Screen>
  );
}
