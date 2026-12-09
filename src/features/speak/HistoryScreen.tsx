/**
 * Verlauf: bisherige Gespräche und Texte zum Nachlesen, mit Transkript und Fehlern. Fehler
 * lassen sich auch hier noch als Satzkarte speichern.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SPEAKWRITE, UNIT_BY_ID } from '@/src/content/pack';
import type { Conversation, Writing } from '@/src/core/types';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Empty, Row, Screen, Section, T, goBack, space, type IconName } from '@/src/ui';
import { KIND_LABEL, itemOf, titleOf } from './catalog';
import { ChatBubble, ErrorList, NewWords, formatClock, formatDate, formatDuration } from './shared';

type Entry = { type: 'conversation'; at: number; doc: Conversation } | { type: 'writing'; at: number; doc: Writing };
type Filter = 'all' | 'talk' | 'text';

const ICON: Record<string, IconName> = { roleplay: 'chat', free: 'chat', debate: 'people', minidialog: 'people', monolog: 'clock', writing: 'pen', mediation: 'book' };

const writingKind = (w: Writing) => (w.taskId.startsWith('me-') ? 'mediation' : 'writing');

function subOf(e: Entry): string {
  if (e.type === 'conversation') {
    const c = e.doc;
    const mine = c.transcript.filter((t) => t.who === 'me' && t.fr).length;
    const parts = [KIND_LABEL[c.kind], formatDate(c.startedAt), c.kind === 'monolog' ? formatClock(c.durationSec) : `${mine} ${mine === 1 ? 'Antwort' : 'Antworten'}`];
    if (c.errors.length) parts.push(`${c.errors.length} Fehler`);
    return parts.join(' · ');
  }
  const w = e.doc;
  const parts = [KIND_LABEL[writingKind(w)], formatDate(w.at), `${w.words} Wörter`];
  if (w.errors.length) parts.push(`${w.errors.length} Fehler`);
  return parts.join(' · ');
}

const entryTitle = (e: Entry) => (e.type === 'conversation' ? titleOf(e.doc.kind, e.doc.scenarioId) : titleOf('writing', e.doc.taskId));

export function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const conversations = useApp((s) => s.conversations);
  const writings = useApp((s) => s.writings);
  const [filter, setFilter] = useState<Filter>('all');
  const entries = useMemo<Entry[]>(
    () =>
      [...conversations.map((doc): Entry => ({ type: 'conversation', at: doc.startedAt, doc })), ...writings.map((doc): Entry => ({ type: 'writing', at: doc.at, doc }))].sort((a, b) => b.at - a.at),
    [conversations, writings],
  );

  const open = id ? entries.find((e) => e.doc.id === id) : undefined;
  if (id && open) return <Detail entry={open} />;

  const shown = entries.filter((e) => filter === 'all' || (filter === 'talk' ? e.type === 'conversation' : e.type === 'writing'));
  return (
    <Screen back title="Verlauf" onBack={() => goBack('/sprechen')}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Chip label={`Alle (${entries.length})`} active={filter === 'all'} onPress={() => setFilter('all')} testID="history-filter-all" />
        <Chip label={`Gespräche (${conversations.length})`} active={filter === 'talk'} onPress={() => setFilter('talk')} testID="history-filter-talk" />
        <Chip label={`Texte (${writings.length})`} active={filter === 'text'} onPress={() => setFilter('text')} testID="history-filter-text" />
      </View>
      {shown.length === 0 ? (
        <Empty icon="list" title="Noch nichts hier" text="Gespräche, Monologe und Texte erscheinen hier, sobald du sie beendet hast." />
      ) : (
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          {shown.map((e, i) => (
            <Row
              key={e.doc.id}
              icon={ICON[e.type === 'conversation' ? e.doc.kind : writingKind(e.doc)] ?? 'list'}
              title={entryTitle(e)}
              sub={subOf(e)}
              onPress={() => router.push(`/verlauf?id=${e.doc.id}`)}
              last={i === shown.length - 1}
              testID={`history-item-${i}`}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}

function Detail({ entry }: { entry: Entry }) {
  const item = itemOf(entry.type === 'conversation' ? entry.doc.scenarioId : entry.doc.taskId);
  const again = item ? <Button label="Noch einmal üben" variant="soft" wide onPress={() => router.push(item.route)} testID="history-again" /> : null;

  if (entry.type === 'writing') {
    const w = entry.doc;
    const kind = writingKind(w);
    const unit = w.taskId.startsWith('unit-') ? UNIT_BY_ID.get(w.taskId.slice(5)) : undefined;
    const sample = unit ? unit.apply.sample : kind === 'mediation' ? SPEAKWRITE.mediation.find((m) => m.id === w.taskId)?.sample : SPEAKWRITE.writing.find((t) => t.id === w.taskId)?.sample;
    return (
      <Screen back title={entryTitle(entry)} onBack={() => goBack('/verlauf')} footer={again}>
        <T c="muted" testID="history-detail-sub">
          {subOf(entry)}
        </T>
        <Card>
          <T v="heading">{kind === 'mediation' ? 'Deine Zusammenfassung' : 'Dein Text'}</T>
          <T testID="history-text">{w.text}</T>
        </Card>
        {w.corrected ? (
          <Card>
            <T v="heading">Verbessert</T>
            <T>{w.corrected}</T>
          </Card>
        ) : null}
        {w.errors.length ? (
          <Section title="Fehler">
            <ErrorList errors={w.errors} source="writing" testPrefix="history-error" />
          </Section>
        ) : null}
        {sample ? (
          <Card tone="surfaceAlt">
            <T v="heading">Musterlösung</T>
            <T>{sample}</T>
          </Card>
        ) : null}
      </Screen>
    );
  }

  const c = entry.doc;
  return (
    <Screen back title={entryTitle(entry)} onBack={() => goBack('/verlauf')} footer={again}>
      <T c="muted" testID="history-detail-sub">
        {`${subOf(entry)}${c.kind !== 'monolog' ? ` · ${formatDuration(c.durationSec)}` : ''}`}
      </T>
      <Section title={c.kind === 'monolog' ? 'Deine Runden' : 'Transkript'}>
        <View style={{ gap: space.s }} testID="history-transcript">
          {c.kind === 'monolog'
            ? c.transcript.map((t, i) => (
                <Card key={i}>
                  <T v="caption" c="muted">
                    {t.de ?? ''}
                  </T>
                  <T c={t.fr ? 'text' : 'muted'}>{t.fr || 'ohne Mitschrift'}</T>
                </Card>
              ))
            : c.transcript.map((t, i) => <ChatBubble key={i} who={t.who} fr={t.fr} de={t.de} showDe label={t.who === 'me' ? 'Du' : undefined} />)}
        </View>
      </Section>
      {c.errors.length ? (
        <Section title="Die wichtigsten Fehler">
          <ErrorList errors={c.errors} source="conversation" testPrefix="history-error" />
        </Section>
      ) : c.kind !== 'monolog' ? (
        <T v="small" c="muted">
          Für dieses Gespräch sind keine Fehler gespeichert. Lies das Transkript mit etwas Abstand noch einmal: Was würdest du heute anders sagen?
        </T>
      ) : null}
      {c.newWords?.length ? (
        <Section title="Neue Wörter">
          <NewWords words={c.newWords} testPrefix="history-word" />
        </Section>
      ) : null}
    </Screen>
  );
}
