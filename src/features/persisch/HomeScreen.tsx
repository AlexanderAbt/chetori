/**
 * „Lernen“ im Persisch-Kurs: die nächste Lektion als Hauptaktion, fällige Wiederholungen,
 * Hinweis zum Abgleich und der ganze Kurs nach Niveau und Einheit (wie in Chetori).
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as audio from '@/src/persisch/audio';
import { LESSONS, UNITS, lessonNo, levelTitle, unitOf, type Lesson, type Unit } from '@/src/persisch/course';
import { lessonItems, minutesFor } from '@/src/persisch/steps';
import { dueCards, isDone, streak, usePersian } from '@/src/persisch/store';
import { isConfigured, useFaSync } from '@/src/persisch/sync';
import { Card, Chip, Hero, Icon, PageTitle, ProgressBar, Screen, Section, Split, T, Tile, radius, space, useLayout, useTheme, type PressState } from '@/src/ui';
import { LanguageButton } from '../start/LanguageButton';

/** Anteil der Einträge einer Lektion, für die es eine Aufnahme gibt. */
function audioShare(l: Lesson): number {
  const { words, sentences, lines } = lessonItems(l);
  const all = [...words, ...sentences, ...lines];
  return all.filter((x) => audio.has(x.fa, x.voice)).length / all.length;
}

export function PersianHome() {
  const { sidebar, desktop } = useLayout();
  const progress = usePersian((s) => s.progress);
  const next = LESSONS.find((l) => !isDone(progress, l.id)) ?? null;
  const doneCount = LESSONS.filter((l) => isDone(progress, l.id)).length;
  const due = dueCards(progress).length;
  const days = streak(progress);

  const hero = next ? (
    <Hero
      label={`${unitOf(next)?.level ?? ''} · Lektion ${lessonNo(next)} von ${LESSONS.length}`}
      title={next.title}
      sub={next.subtitle}
      action={doneCount ? 'Weiterlernen' : 'Erste Lektion starten'}
      actionSub={`ca. ${minutesFor(next)} Min.`}
      onAction={() => router.push(`/persisch/lektion?id=${next.id}`)}
      testID="fa-hero"
      actionTestID="fa-start">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Chip label={`${next.words.length} Wörter`} icon="headphones" />
        <Chip label={`${next.sentences.length} Sätze`} icon="book" />
        <Chip label="Dialog" icon="chat" />
      </View>
    </Hero>
  ) : (
    <Card testID="fa-course-done" style={{ gap: space.xs }}>
      <T v="title">Kurs abgeschlossen!</T>
      <T c="muted">Du hast alle {LESSONS.length} Lektionen geschafft. Bleib mit der Wiederholung dran.</T>
    </Card>
  );

  const reviewTile = due ? <Tile icon="refresh" label="Wiederholen" title={`${due} ${due === 1 ? 'Karte' : 'Karten'} wiederholen`} sub="Dauert nur ein paar Minuten" onPress={() => router.push('/persisch/abfrage')} testID="fa-due" minHeight={0} /> : null;
  const notice = <SyncNotice hasProgress={doneCount > 0} />;

  return (
    <Screen tab width="wide">
      <PageTitle
        title="Persisch"
        sub="Gesprochenes Teheraner Alltagspersisch"
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            {sidebar ? null : <StreakPill days={days} />}
            {sidebar ? null : <LanguageButton />}
          </View>
        }
      />
      {desktop ? (
        <Split
          main={
            <>
              {hero}
              <Course next={next} />
            </>
          }
          aside={
            <>
              <StreakCard days={days} />
              {reviewTile}
              {notice}
            </>
          }
        />
      ) : (
        <>
          {hero}
          {reviewTile}
          {notice}
          {sidebar ? <StreakCard days={days} /> : null}
          <Course next={next} />
        </>
      )}
    </Screen>
  );
}

function StreakPill({ days }: { days: number }) {
  const { c } = useTheme();
  return (
    <View testID="fa-streak" accessibilityLabel="Tage in Folge gelernt" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 42, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: c.surface }}>
      <Icon name="flame" size={18} color={days ? 'primary' : 'faint'} fill={days > 0} />
      <T w="600">{days}</T>
    </View>
  );
}

function StreakCard({ days }: { days: number }) {
  return (
    <Card testID="fa-streak-card" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <Icon name="flame" size={30} color={days ? 'primary' : 'faint'} fill={days > 0} />
      <View style={{ flex: 1 }}>
        <T v="heading">{days ? `${days} ${days === 1 ? 'Tag' : 'Tage'} in Folge` : 'Heute beginnt deine Serie'}</T>
        <T v="small" c="muted">
          Eine Lektion oder Wiederholung am Tag hält die Serie.
        </T>
      </View>
    </Card>
  );
}

/** Ohne Abgleich liegt der Lernstand nur auf diesem Gerät: Das soll man sehen. */
function SyncNotice({ hasProgress }: { hasProgress: boolean }) {
  const sync = useFaSync();
  let title: string;
  let sub: string;
  if (sync.state === 'error') [title, sub] = ['Synchronisation klappt nicht', sync.msg];
  else if (isConfigured()) return null;
  else if (hasProgress) [title, sub] = ['Lernstand nur auf diesem Gerät', 'Synchronisation einrichten, damit er auf allen Geräten ankommt'];
  else [title, sub] = ['Schon mit Chetori gelernt?', 'Synchronisation einrichten und Lernstand holen'];
  return <Tile icon={sync.state === 'error' ? 'alert' : 'refresh'} label="Synchronisation" title={title} sub={sub} onPress={() => router.push('/persisch/einstellungen')} testID="fa-sync-notice" minHeight={0} />;
}

function Course({ next }: { next: Lesson | null }) {
  const progress = usePersian((s) => s.progress);
  const doneCount = LESSONS.filter((l) => isDone(progress, l.id)).length;
  const levels = [...new Set(UNITS.map((u) => u.level))];
  // „Audio x %“ erst zeigen, wenn es überhaupt Aufnahmen gibt
  const anyAudio = audio.stats().files > 0;
  return (
    <Section title="Dein Kurs" action={`${doneCount} von ${LESSONS.length} Lektionen`}>
      {levels.map((lv) => (
        <View key={lv} style={{ gap: space.s, marginTop: space.s }}>
          <T v="small" w="600" c="muted">
            {levelTitle(lv)}
          </T>
          {UNITS.filter((u) => u.level === lv).map((u) => (
            <UnitCard key={u.id} unit={u} index={UNITS.indexOf(u)} next={next} anyAudio={anyAudio} />
          ))}
        </View>
      ))}
    </Section>
  );
}

function UnitCard({ unit, index, next, anyAudio }: { unit: Unit; index: number; next: Lesson | null; anyAudio: boolean }) {
  const { c } = useTheme();
  const progress = usePersian((s) => s.progress);
  const lessons = useMemo(() => LESSONS.filter((l) => l.unit === unit.id), [unit.id]);
  const done = lessons.filter((l) => isDone(progress, l.id)).length;
  const current = !!next && next.unit === unit.id;
  const complete = done === lessons.length;
  const [open, setOpen] = useState(current);
  if (!lessons.length) return null;
  return (
    <Card pad={0} style={{ gap: 0, overflow: 'hidden' }} testID={`fa-unit-${unit.id}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={(state) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l, backgroundColor: (state as PressState).hovered ? c.surfaceAlt : 'transparent' })}>
        <View style={{ width: 40, height: 40, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: current ? c.primary : complete ? c.successSoft : c.surfaceAlt }}>
          {complete ? (
            <Icon name="check" size={20} color="success" strokeWidth={2.4} />
          ) : (
            <T w="700" style={{ color: current ? c.onPrimary : c.muted }}>
              {index + 1}
            </T>
          )}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <T w="600">{unit.title}</T>
          <ProgressBar value={done / lessons.length} color={complete ? 'success' : 'primary'} height={5} />
        </View>
        <T v="small" c="faint" style={{ fontVariant: ['tabular-nums'] }}>
          {done}/{lessons.length}
        </T>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="forward" size={18} color="faint" />
        </View>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: space.s, paddingBottom: space.s }}>
          {lessons.map((l) => (
            <LessonRow key={l.id} lesson={l} done={isDone(progress, l.id)} next={l === next} anyAudio={anyAudio} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function LessonRow({ lesson, done, next, anyAudio }: { lesson: Lesson; done: boolean; next: boolean; anyAudio: boolean }) {
  const { c } = useTheme();
  const share = anyAudio ? audioShare(lesson) : 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${lessonNo(lesson)}. ${lesson.title}`}
      onPress={() => router.push(`/persisch/lektion?id=${lesson.id}`)}
      testID={`fa-lesson-${lesson.id}`}
      style={(state) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: 10, paddingHorizontal: space.s, borderRadius: radius.m, backgroundColor: (state as PressState).hovered ? c.surfaceAlt : 'transparent', opacity: state.pressed ? 0.7 : 1 })}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 2,
          borderColor: done ? c.success : next ? c.primary : c.border,
          backgroundColor: done ? c.success : 'transparent',
        }}>
        {done ? (
          <Icon name="check" size={15} color={c.onPrimary} strokeWidth={3} />
        ) : (
          <T v="caption" w="700" c={next ? 'primary' : 'faint'} style={{ fontVariant: ['tabular-nums'] }}>
            {lessonNo(lesson)}
          </T>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T w="600" numberOfLines={1}>
          {lesson.title}
        </T>
        <T v="small" c="muted" numberOfLines={1}>
          {lesson.subtitle}
        </T>
      </View>
      {share < 1 ? (
        <T v="caption" c="faint">
          {share === 0 ? 'Audio folgt' : `Audio ${Math.round(share * 100)} %`}
        </T>
      ) : null}
      <Icon name="forward" size={16} color="faint" />
    </Pressable>
  );
}
