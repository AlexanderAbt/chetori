/**
 * Statistik des Vokabeltrainers: fällige Karten, Trefferquote, Wörter nach Status und Niveau,
 * Vorschau der Wiederholungslast und Lernzeit der letzten Woche. Balken aus einfachen Views.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { LEVELS } from '@/src/content/schema';
import { totalSeconds, type Area } from '@/src/core/motivation/goal';
import { weekdayOf } from '@/src/core/time';
import { accuracy, countWords, dueByDay } from '@/src/core/vocab/stats';
import { useToday } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Card, Section, Screen, Stat, T, radius, space, useTheme, type ColorName } from '@/src/ui';
import { WEEKDAY_SHORT, minutesLabel, percentLabel } from './format';
import { useWordIndex } from './search';
import { Forecast } from './VocabHome';

type Segment = { value: number; color: ColorName };
type Column = { key: string; label: string; top: string; segments: Segment[]; strong?: boolean };

const sum = (segments: readonly Segment[]) => segments.reduce((n, s) => n + s.value, 0);

/** Senkrechte Balken, gestapelt von unten nach oben. */
function Columns({ columns, height = 96, testID }: { columns: Column[]; height?: number; testID?: string }) {
  const { c } = useTheme();
  const max = Math.max(1, ...columns.map((col) => sum(col.segments)));
  return (
    <View style={{ flexDirection: 'row', gap: space.xs }} testID={testID}>
      {columns.map((col) => {
        const total = sum(col.segments);
        return (
          <View key={col.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <T v="caption" w={col.strong ? '700' : '400'} c={total ? 'text' : 'faint'}>
              {col.top}
            </T>
            <View style={{ height, width: '100%', maxWidth: 44, justifyContent: 'flex-end' }}>
              <View style={{ height: total ? Math.max(3, (total / max) * height) : 2, borderRadius: 4, overflow: 'hidden', backgroundColor: c.surfaceAlt, flexDirection: 'column-reverse' }}>
                {col.segments.map((s, i) => (s.value > 0 ? <View key={i} style={{ flex: s.value, backgroundColor: c[s.color] }} /> : null))}
              </View>
            </View>
            <T v="caption" c={col.strong ? 'text' : 'muted'} w={col.strong ? '600' : '400'}>
              {col.label}
            </T>
          </View>
        );
      })}
    </View>
  );
}

/** Waagerechter Balken mit Beschriftung, Segmente nebeneinander. */
function Bar({ label, right, segments, total, testID }: { label: string; right: string; segments: Segment[]; total: number; testID?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 4 }} testID={testID}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
        <T v="small" w="600">
          {label}
        </T>
        <T v="small" c="muted" style={{ flexShrink: 1, textAlign: 'right' }}>
          {right}
        </T>
      </View>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: c.surfaceAlt, overflow: 'hidden', flexDirection: 'row' }}>
        {segments.map((s, i) => (s.value > 0 && total > 0 ? <View key={i} style={{ width: `${(s.value / total) * 100}%`, backgroundColor: c[s.color] }} /> : null))}
      </View>
    </View>
  );
}

function Legend({ items }: { items: { label: string; color: ColorName }[] }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: 4 }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: radius.s / 4, backgroundColor: c[it.color] }} />
          <T v="caption" c="muted">
            {it.label}
          </T>
        </View>
      ))}
    </View>
  );
}

const AREAS: { area: Area; label: string; color: ColorName }[] = [
  { area: 'vocab', label: 'Vokabeln', color: 'primary' },
  { area: 'grammar', label: 'Grammatik', color: 'info' },
  { area: 'listen', label: 'Hören & Lesen', color: 'accent' },
  { area: 'speak', label: 'Sprechen', color: 'danger' },
  { area: 'write', label: 'Schreiben', color: 'muted' },
];

const weekday = (day: number, today: number) => (day === today ? 'heute' : WEEKDAY_SHORT[weekdayOf(day)]);

export function StatsScreen() {
  const cards = useApp((s) => s.cards);
  const reviews = useApp((s) => s.reviews);
  const days = useApp((s) => s.days);
  const newPerDay = useApp((s) => s.settings.newPerDay);
  const today = useToday();
  const { words } = useWordIndex();

  const due = useMemo(() => dueByDay(cards, today, 8), [cards, today]);
  const week = useMemo(() => accuracy(reviews, today - 6), [reviews, today]);
  const month = useMemo(() => accuracy(reviews, today - 29), [reviews, today]);
  const counts = useMemo(() => countWords(words.map((w) => w.id), cards), [words, cards]);
  const byLevel = useMemo(
    () =>
      LEVELS.map((level) => {
        const ids = words.filter((w) => w.level === level && !w.custom).map((w) => w.id);
        return { level, total: ids.length, ...countWords(ids, cards) };
      }),
    [words, cards],
  );
  const time = useMemo(() => {
    const out = [];
    for (let d = today - 6; d <= today; d++) out.push({ day: d, log: days.get(d) });
    return out;
  }, [days, today]);
  const weekSeconds = time.reduce((n, t) => n + totalSeconds(t.log), 0);
  const activeDays = time.filter((t) => totalSeconds(t.log) > 0).length;
  const next7 = due.slice(1).reduce((a, b) => a + b, 0);

  return (
    <Screen back title="Statistik">
      <Section title="Fällige Karten">
        <Card testID="stats-due">
          <View style={{ flexDirection: 'row' }}>
            <Stat value={due[0]} label="heute fällig" tone={due[0] ? 'primary' : 'muted'} />
            <Stat value={next7} label="in den nächsten 7 Tagen" />
          </View>
          <Columns
            columns={due.map((n, i) => ({ key: String(i), label: weekday(today + i, today), top: String(n), segments: [{ value: n, color: i === 0 ? 'primary' : 'primarySoft' }], strong: i === 0 }))}
            testID="stats-due-bars"
          />
          <T v="caption" c="muted">
            Tests und Wiederholungen. Überfälliges zählt zu heute, Lernschritte neuer Wörter kommen dazu.
          </T>
        </Card>
      </Section>

      <Section title="Trefferquote">
        <Card testID="stats-accuracy">
          <View style={{ flexDirection: 'row', gap: space.m }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="title" c={week.total ? 'success' : 'muted'} testID="stats-acc-7">
                {week.total ? percentLabel(week.rate) : '–'}
              </T>
              <T v="caption" c="muted">
                letzte 7 Tage{week.total ? ` · ${week.correct} von ${week.total}` : ''}
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="title" c={month.total ? 'success' : 'muted'} testID="stats-acc-30">
                {month.total ? percentLabel(month.rate) : '–'}
              </T>
              <T v="caption" c="muted">
                letzte 30 Tage{month.total ? ` · ${month.correct} von ${month.total}` : ''}
              </T>
            </View>
          </View>
          <T v="caption" c="muted">
            Gezählt werden Tests und Wiederholungen, alles außer „Nochmal“ gilt als gewusst. Um 90 % ist genau richtig.
          </T>
        </Card>
      </Section>

      <Section title="Wörter">
        <Card testID="stats-words">
          <View style={{ flexDirection: 'row' }}>
            <Stat value={counts.sicher} label="sicher" tone="success" />
            <Stat value={counts.bekannt} label="bekannt" tone="primary" />
            <Stat value={words.length} label="im Stapel" />
          </View>
          <View style={{ gap: space.m }}>
            <Bar label="sicher" right={String(counts.sicher)} segments={[{ value: counts.sicher, color: 'success' }]} total={words.length} testID="stats-status-sicher" />
            <Bar label="lernend" right={String(counts.lernend)} segments={[{ value: counts.lernend, color: 'warn' }]} total={words.length} testID="stats-status-lernend" />
            <Bar label="neu" right={String(counts.neu)} segments={[{ value: counts.neu, color: 'faint' }]} total={words.length} testID="stats-status-neu" />
          </View>
          <T v="caption" c="muted">
            Sicher heißt: beide Richtungen sitzen mindestens drei Wochen.
          </T>
        </Card>
        <Card testID="stats-levels">
          <T w="600">Nach Niveau</T>
          <View style={{ gap: space.m }}>
            {byLevel.map((l) => (
              <Bar
                key={l.level}
                label={l.level}
                right={l.total ? `${l.sicher + l.lernend} von ${l.total} gelernt` : 'noch keine Wörter im Stapel'}
                segments={[
                  { value: l.sicher, color: 'success' },
                  { value: l.lernend, color: 'warn' },
                ]}
                total={l.total}
                testID={`stats-level-${l.level}`}
              />
            ))}
          </View>
          <Legend
            items={[
              { label: 'sicher', color: 'success' },
              { label: 'lernend', color: 'warn' },
              { label: 'neu', color: 'surfaceAlt' },
            ]}
          />
        </Card>
      </Section>

      <Section title="Wiederholungslast" action="Tempo ändern" onAction={() => router.push('/profil')}>
        <Card testID="stats-forecast">
          <Forecast days={30} />
          <T v="caption" c="muted">
            Vorschau der nächsten 30 Tage bei {newPerDay} neuen Wörtern pro Tag.
          </T>
        </Card>
      </Section>

      <Section title="Lernzeit">
        <Card testID="stats-time">
          <View style={{ flexDirection: 'row' }}>
            <Stat value={minutesLabel(weekSeconds)} label="in den letzten 7 Tagen" tone="primary" />
            <Stat value={`${activeDays} von 7`} label="Tagen gelernt" />
          </View>
          <Columns
            columns={time.map((t) => ({
              key: String(t.day),
              label: weekday(t.day, today),
              top: String(Math.round(totalSeconds(t.log) / 60)),
              segments: AREAS.map((a) => ({ value: t.log?.seconds[a.area] ?? 0, color: a.color })),
              strong: t.day === today,
            }))}
            testID="stats-time-bars"
          />
          <Legend items={AREAS.map((a) => ({ label: a.label, color: a.color }))} />
          <T v="caption" c="muted">
            Minuten aktiver Lernzeit pro Tag, aus allen Bereichen.
          </T>
        </Card>
      </Section>
    </Screen>
  );
}
