/**
 * „Wiederholen“ im Persisch-Kurs: was fällig ist, die Extra-Runde und der eigene Wortschatz nach
 * Lektion, mit Lautsprecher neben jedem Eintrag.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { CARDS, LESSONS, lessonNo, type Lesson } from '@/src/persisch/course';
import type { Item } from '@/src/persisch/steps';
import { dueCards, usePersian } from '@/src/persisch/store';
import { Button, Card, Icon, PageTitle, Screen, Section, T, radius, space, useLayout, useTheme, type PressState } from '@/src/ui';
import { LanguageButton } from '../start/LanguageButton';
import { Speaker } from './parts';

export function ReviewHome() {
  const { sidebar } = useLayout();
  const progress = usePersian((s) => s.progress);
  const limit = usePersian((s) => s.settings.reviewLimit);
  const due = dueCards(progress).filter(([k]) => CARDS.has(k));
  const learned = useMemo(() => Object.keys(progress.cards).filter((k) => CARDS.has(k)), [progress.cards]);
  const groups = useMemo(
    () => LESSONS.map((l) => ({ l, items: learned.map((k) => CARDS.get(k)!).filter((it) => it.lessonId === l.id) })).filter((g) => g.items.length),
    [learned],
  );
  const now = Date.now();
  const soon = Object.values(progress.cards).filter((c) => c.due > now && c.due < now + 864e5).length;

  return (
    <Screen tab>
      <PageTitle title="Wiederholen" sub="Wörter und Sätze kommen genau dann wieder, wenn du sie sonst vergessen würdest." right={sidebar ? null : <LanguageButton />} />
      <Card style={{ gap: space.m }} testID="fa-review-card">
        {due.length ? (
          <>
            <View style={{ gap: 2 }}>
              <T v="title">
                {due.length} {due.length === 1 ? 'Karte ist' : 'Karten sind'} fällig
              </T>
              <T c="muted">{due.length > limit ? `Eine Runde hat ${limit} Karten.` : 'Hören, verstehen, selbst sagen.'}</T>
            </View>
            <Button label="Wiederholung starten" size="l" wide onPress={() => router.push('/persisch/abfrage')} testID="fa-review-start" />
          </>
        ) : (
          <>
            <View style={{ gap: 2 }}>
              <T v="title">{learned.length ? 'Alles erledigt' : 'Noch nichts zu wiederholen'}</T>
              <T c="muted">
                {learned.length ? (soon ? `In den nächsten 24 Stunden werden ${soon} Karten fällig.` : 'Die nächsten Karten kommen in ein paar Tagen.') : 'Nach jeder Lektion landen die neuen Wörter und Sätze hier.'}
              </T>
            </View>
            {learned.length ? <Button label="Extra-Runde üben" variant="outline" wide onPress={() => router.push('/persisch/abfrage?extra=1')} testID="fa-review-extra" /> : null}
          </>
        )}
      </Card>
      {groups.length ? (
        <Section title="Dein Wortschatz" action={String(learned.length)}>
          <Card pad={0} style={{ gap: 0, overflow: 'hidden' }}>
            {groups.map((g, i) => (
              <LessonWords key={g.l.id} lesson={g.l} items={g.items} last={i === groups.length - 1} />
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

function LessonWords({ lesson, items, last }: { lesson: Lesson; items: Item[]; last: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        testID={`fa-words-${lesson.id}`}
        style={(state) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: 14, backgroundColor: (state as PressState).hovered ? c.surfaceAlt : 'transparent' })}>
        <T w="600" style={{ flex: 1 }} numberOfLines={1}>
          {lessonNo(lesson)}. {lesson.title}
        </T>
        <T v="small" c="faint">
          {items.length}
        </T>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="forward" size={16} color="faint" />
        </View>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: space.m, paddingBottom: space.s }}>
          {items.map((it) => (
            <View key={it.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: 8, paddingHorizontal: 4, borderRadius: radius.s }}>
              <Speaker item={it} size="s" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T w="700">{it.t}</T>
                <T v="small" c="muted">
                  {it.de}
                </T>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
