/**
 * Fortschritt in echten Größen: sichere Wörter, Textverständnis je Niveau, erledigte Themen,
 * geschätztes Niveau, Lernzeit. Dazu die Partner-Ansicht: Serie und Fortschritt des anderen,
 * keine Fehler.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { LEVELS } from '@/src/content/schema';
import { totalSeconds, weekSeconds } from '@/src/core/motivation/goal';
import { estimatedLevel, unlockedLevels } from '@/src/core/motivation/progress';
import { weekStartOf } from '@/src/core/time';
import type { PartnerSummary } from '@/src/core/types';
import { useSync } from '@/src/services/sync';
import { useCounts, useCoverage, useLevelInput, useStreak, useToday } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Card, Chip, ProgressBar, Row, Screen, Section, Stat, T, space, useTheme } from '@/src/ui';
import { minutesLabel } from '../vocab/format';

const AREAS = [
  { key: 'vocab', label: 'Vokabeln' },
  { key: 'grammar', label: 'Lektionen' },
  { key: 'listen', label: 'Hören & Lesen' },
  { key: 'speak', label: 'Sprechen' },
  { key: 'write', label: 'Schreiben' },
] as const;

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function Bar({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
        <T v="small" style={{ flex: 1 }}>
          {label}
        </T>
        <T v="small" c="muted">
          {text}
        </T>
      </View>
      <ProgressBar value={value} height={6} />
    </View>
  );
}

function Week() {
  const { c } = useTheme();
  const day = useToday();
  const days = useApp((s) => s.days);
  const streak = useStreak();
  const start = weekStartOf(day);
  const week = useMemo(() => weekSeconds([...days.values()], day), [days, day]);
  const perDay = WEEKDAYS.map((_, i) => days.get(start + i));
  const max = Math.max(300, ...perDay.map((l) => totalSeconds(l)));
  const perArea = AREAS.map((a) => ({ ...a, seconds: perDay.reduce((sum, l) => sum + (l?.seconds[a.key] ?? 0), 0) }));
  return (
    <Section title="Diese Woche">
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={minutesLabel(week.total)} label="gelernt" tone="primary" />
          <Stat value={streak.count} label={streak.count === 1 ? 'Tag Serie' : 'Tage Serie'} tone="accent" />
          <Stat value={streak.buffersLeft} label={streak.buffersLeft === 1 ? 'Puffertag übrig' : 'Puffertage übrig'} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s, height: 84 }}>
          {perDay.map((log, i) => {
            const seconds = totalSeconds(log);
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: space.xs }}>
                <View style={{ width: '100%', height: Math.max(3, (seconds / max) * 60), borderRadius: 4, backgroundColor: log?.goalMet ? c.primary : seconds > 0 ? c.primarySoft : c.surfaceAlt }} />
                <T v="caption" c={start + i === day ? 'text' : 'muted'} w={start + i === day ? '700' : undefined}>
                  {WEEKDAYS[i]}
                </T>
              </View>
            );
          })}
        </View>
        <T v="caption" c="muted">
          Kräftige Balken: Tagesziel erreicht. Ein verpasster Tag friert die Serie ein, statt sie zu löschen (zwei Puffertage pro Woche).
        </T>
        {week.total > 0 ? (
          <View style={{ gap: space.s }}>
            {perArea
              .filter((a) => a.seconds > 0)
              .map((a) => (
                <Bar key={a.key} label={a.label} value={a.seconds / week.total} text={minutesLabel(a.seconds)} />
              ))}
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function Partner({ p }: { p: PartnerSummary }) {
  return (
    <Card testID={`partner-${p.name}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <T v="heading" style={{ flex: 1 }}>
          {p.name}
        </T>
        <Chip label={p.todayGoalMet ? 'heute geschafft' : 'heute noch offen'} tone={p.todayGoalMet ? 'success' : 'muted'} icon={p.todayGoalMet ? 'check' : undefined} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Stat value={p.streak} label={p.streak === 1 ? 'Tag Serie' : 'Tage Serie'} tone="accent" />
        <Stat value={p.secureWords} label="sichere Wörter" tone="success" />
        <Stat value={p.topicsDone} label="Themen" />
      </View>
      <T v="small" c="muted">
        {p.knownWords} bekannte Wörter · {p.level} · diese Woche {minutesLabel(p.weekSeconds)}
      </T>
      {p.coverage
        .filter((cov) => cov.percent > 0)
        .slice(0, 2)
        .map((cov) => (
          <Bar key={cov.level} label={`Versteht einen typischen ${cov.level}-Text zu`} value={cov.percent / 100} text={`${cov.percent} %`} />
        ))}
    </Card>
  );
}

export function ProgressScreen() {
  const counts = useCounts();
  const coverage = useCoverage();
  const input = useLevelInput();
  const exams = useApp((s) => s.exams);
  const partners = useSync((s) => s.partners);
  const level = estimatedLevel(input);
  const unlocked = unlockedLevels(input);
  const total = counts.neu + counts.lernend + counts.sicher;
  return (
    <Screen back title="Fortschritt">
      <Card testID="progress-level">
        <T v="caption" c="muted">
          Geschätztes Niveau
        </T>
        <T v="title">{level.label}</T>
        <T c="muted">{level.detail}</T>
      </Card>

      <Section title="Wortschatz">
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat value={counts.sicher} label="sicher" tone="success" />
            <Stat value={counts.bekannt} label="bekannt" tone="primary" />
            <Stat value={counts.lernend} label="lernend" tone="warn" />
            <Stat value={counts.neu} label="neu" tone="muted" />
          </View>
          <ProgressBar value={total ? counts.bekannt / total : 0} />
          <T v="caption" c="muted">
            „Bekannt“ heißt: gelernt und zuletzt richtig abgerufen. „Sicher“ heißt: sitzt seit mindestens drei Wochen.
          </T>
        </Card>
      </Section>

      <Section title="Textverständnis">
        <Card>
          {coverage.map((cov) => (
            <Bar key={cov.level} label={`Du verstehst einen typischen ${cov.level}-Text zu`} value={cov.percent / 100} text={`${cov.percent} %`} />
          ))}
          <T v="caption" c="muted">
            Anteil der Wörter, die du kennst, an Lehrbuch-Texten des Niveaus. Ab 95 % liest sich ein Text flüssig.
          </T>
        </Card>
      </Section>

      <Section title="Themen" action="Zu den Lektionen" onAction={() => router.push('/lektionen')}>
        <Card>
          <Bar label="A1" value={input.units.A1.total ? input.units.A1.done / input.units.A1.total : 0} text={`${input.units.A1.done} von ${input.units.A1.total}`} />
          <Bar label="A2" value={input.units.A2.total ? input.units.A2.done / input.units.A2.total : 0} text={`${input.units.A2.done} von ${input.units.A2.total}`} />
        </Card>
      </Section>

      <Week />

      <Section title="Meilensteine" action="Probeprüfungen" onAction={() => router.push('/pruefungen')}>
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          {LEVELS.map((l, i) => {
            const passed = exams.filter((e) => e.level === l && e.passed).pop();
            const sub = passed ? `Geschafft mit ${Math.round(passed.total)} von 100 Punkten` : unlocked[l] ? 'Bereit für die Probeprüfung' : 'Kommt später';
            return <Row key={l} icon={passed ? 'trophy' : unlocked[l] ? 'target' : 'lock'} tone={passed ? 'success' : undefined} title={`${l}${passed ? ' geschafft' : ''}`} sub={sub} onPress={() => router.push('/pruefungen')} last={i === LEVELS.length - 1} testID={`progress-exam-${l}`} />;
          })}
        </Card>
      </Section>

      {partners.length > 0 ? (
        <Section title="Zu zweit">
          {partners.map((p) => (
            <Partner key={p.userId} p={p} />
          ))}
          <T v="caption" c="muted">
            Ihr seht voneinander Serie und Fortschritt, keine Fehler und keine einzelnen Karten.
          </T>
        </Section>
      ) : null}
    </Screen>
  );
}
