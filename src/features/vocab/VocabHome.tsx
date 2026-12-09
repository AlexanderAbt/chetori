/**
 * Vokabeln: die beiden Stapel nebeneinander (Karteikarten und Eintippen), jeder mit eigener Farbe,
 * eigenem Zähler und eigenem Start. Darunter der Wortschatz, die nächsten sieben Tage und die
 * Werkzeuge (Wortliste, eigene Listen, Sorgenkinder …).
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import { dateOfDay } from '@/src/core/time';
import { loadForecast, troubleItems } from '@/src/core/vocab/stats';
import { useCounts, useDue, useToday } from '@/src/state/hooks';
import { getScheduler, useApp } from '@/src/state/store';
import { Button, Card, Icon, PageTitle, Row, Screen, Split, T, Tiles, radius, space, useLayout, useTheme, type IconName } from '@/src/ui';
import { WEEKDAY_SHORT, cardsLabel, sessionMinutes } from './format';

/**
 * Die nächsten Tage als Balken: wie viele Karten bei gleichbleibendem Tempo kommen. Jeder Balken
 * trägt seine Zahl und seinen Wochentag. `open` ist, was heute tatsächlich noch offen ist.
 */
export function Forecast({ days = 7, open }: { days?: number; open?: number }) {
  const { c } = useTheme();
  const cards = useApp((s) => s.cards);
  const newPerDay = useApp((s) => s.settings.newPerDay);
  const due = useDue();
  const today = useToday();
  const load = useMemo(() => loadForecast(cards, today, newPerDay, getScheduler(), days, due.newLeft), [cards, today, newPerDay, days, due.newLeft]);
  const values = load.map((n, i) => (i === 0 ? (open ?? due.count) : n));
  const max = Math.max(1, ...values);
  const height = 84;
  const weekday = (i: number) => WEEKDAY_SHORT[(dateOfDay(today + i).getDay() + 6) % 7];
  const dense = days > 10;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: dense ? 3 : space.s }} testID="forecast">
      {values.map((n, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          {dense && i % 7 !== 0 ? null : (
            <T v="caption" w={i === 0 ? '700' : '500'} c={i === 0 ? 'text' : 'muted'}>
              {n}
            </T>
          )}
          <View style={{ width: '100%', maxWidth: 44, height: Math.max(4, (n / max) * height), borderRadius: 6, backgroundColor: i === 0 ? c.primary : c.border }} />
          <T v="caption" w={i === 0 ? '700' : '500'} c={i === 0 ? 'text' : 'faint'}>
            {dense ? (i % 7 === 0 ? weekday(i) : ' ') : i === 0 ? 'heute' : weekday(i)}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Ein Stapel: Symbol und Name, die Zahl der fälligen Karten, ein Start-Knopf. */
function StackTile({ icon, title, what, count, extra, primary, onStart, testID }: { icon: IconName; title: string; what: string; count: number; extra?: string; /** der Stapel, der als Erster dran ist: Sein Knopf trägt die Markenfarbe */ primary?: boolean; onStart: () => void; testID: string }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const open = count > 0 || !!extra;
  return (
    <Card pad={phone ? space.l : space.xl} style={{ flexGrow: 1, gap: space.l }} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 40, height: 40, borderRadius: radius.m, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={21} strokeWidth={1.9} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="heading">{title}</T>
          <T v="small" c="muted">
            {what}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
        <T v="display" c={open ? 'text' : 'faint'} style={{ fontSize: 44, lineHeight: 50 }} testID={`${testID}-count`}>
          {count}
        </T>
        <T c="muted">fällig{extra ? ` · ${extra}` : ''}</T>
      </View>
      {open ? (
        <Button label="Start" wide variant={primary ? 'primary' : 'soft'} onPress={onStart} testID={`${testID}-start`} />
      ) : (
        <View style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Icon name="check" color="success" strokeWidth={2.4} size={18} />
          <T v="small" w="600" c="success">
            Heute nichts mehr fällig
          </T>
        </View>
      )}
    </Card>
  );
}

/** Der Wortschatz als ein Balken: sicher, lernend, neu. */
function Vocabulary() {
  const { c } = useTheme();
  const counts = useCounts();
  const total = Math.max(1, counts.sicher + counts.lernend + counts.neu);
  const parts = [
    { key: 'sicher', value: counts.sicher, color: c.success, hint: 'sitzt seit mindestens drei Wochen' },
    { key: 'lernend', value: counts.lernend, color: c.primary, hint: 'in Arbeit' },
    { key: 'neu', value: counts.neu, color: c.border, hint: 'noch nicht gelernt' },
  ];
  return (
    <Card testID="vocab-counts">
      <T v="heading">Dein Wortschatz</T>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: c.surfaceAlt, gap: 2 }}>
        {parts.map((p) => (p.value > 0 ? <View key={p.key} style={{ flex: p.value / total, backgroundColor: p.color }} /> : null))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.l }}>
        {parts.map((p) => (
          <View key={p.key} style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.color }} />
              <T v="heading" testID={`vocab-${p.key}`}>
                {p.value}
              </T>
            </View>
            <T v="caption" w="600" c="muted">
              {p.key}
            </T>
            <T v="caption" c="faint">
              {p.hint}
            </T>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function VocabHome() {
  const due = useDue();
  const counts = useCounts();
  const cards = useApp((s) => s.cards);
  const sentences = useApp((s) => s.sentences);
  const lists = useApp((s) => s.lists);
  const newPerDay = useApp((s) => s.settings.newPerDay);
  const trouble = useMemo(() => troubleItems(cards).length, [cards]);
  const open = due.count + due.newLeft;
  const minutes = sessionMinutes({ flash: due.flash, typed: due.typed, fresh: due.newLeft });
  const { phone } = useLayout();

  return (
    <Screen tab width="wide">
      <PageTitle
        title="Vokabeln"
        sub="Zwei Stapel: Karteikarten zum Erkennen, Eintippen zum Schreiben"
        right={open > 0 && !phone ? <Button label="Alles lernen" sub={`${cardsLabel(open)} · ca. ${minutes} Min.`} onPress={() => router.push('/lernen?mode=heute')} testID="vocab-start" style={{ minWidth: 240, minHeight: 54 }} /> : null}
      />
      <Tiles min={280} fill>
        <StackTile
          primary={phone ? false : open === 0}
          icon="cards"
          title="Karteikarten"
          what="umdrehen und selbst bewerten"
          count={due.flash}
          extra={due.newLeft > 0 ? `${due.newLeft} neu` : undefined}
          onStart={() => router.push('/lernen?mode=heute&stapel=karten')}
          testID="stack-flash"
        />
        <StackTile icon="keyboard" title="Eintippen" what="französisches Wort schreiben" count={due.typed} onStart={() => router.push('/lernen?mode=heute&stapel=tippen')} testID="stack-typed" />
      </Tiles>
      {open > 0 ? (
        phone ? (
          <Button label="Alles lernen" sub={`${cardsLabel(open)} · ca. ${minutes} Min.`} wide size="l" onPress={() => router.push('/lernen?mode=heute')} testID="vocab-start" />
        ) : null
      ) : counts.neu > 0 ? (
        <Button label="Noch 10 neue Wörter" variant="soft" wide size="l" onPress={() => router.push('/lernen?mode=extra&n=10')} testID="vocab-extra" />
      ) : null}

      <Split
        main={
          <>
            <Vocabulary />
            <Card testID="vocab-week">
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
                <T v="heading" style={{ flex: 1 }}>
                  Die nächsten 7 Tage
                </T>
                <T v="small" w="600" c="muted" onPress={() => router.push('/profil')} testID="vocab-pace" style={{ textDecorationLine: 'underline' }}>
                  Tempo ändern
                </T>
              </View>
              <T v="small" c="muted">
                So viele Karten kommen pro Tag auf dich zu, wenn du täglich {newPerDay} neue Wörter lernst.
              </T>
              <Forecast open={open} />
            </Card>
          </>
        }
        aside={
          <Card pad={0} style={{ paddingHorizontal: 20, paddingVertical: space.xs, gap: 0 }}>
            <Row icon="list" title="Wortliste" sub={`${WORDS.length} Wörter, mit Suche und Filter`} onPress={() => router.push('/woerter')} testID="vocab-words" />
            <Row icon="star" title="Eigene Listen" sub={lists.length ? `${lists.length} ${lists.length === 1 ? 'Liste' : 'Listen'}` : 'Zum Beispiel „Urlaub“'} onPress={() => router.push('/listen')} testID="vocab-lists" />
            <Row icon="alert" title="Sorgenkinder" sub={trouble ? `${trouble} oft vergessene Wörter` : 'Noch keine oft vergessenen Wörter'} onPress={() => router.push('/sorgenkinder')} testID="vocab-trouble" />
            <Row icon="pen" title="Satzkarten" sub={sentences.size ? `${sentences.size} Sätze aus deinen Fehlern` : 'Entstehen aus Fehlern in Übungen und Texten'} onPress={() => router.push('/saetze')} testID="vocab-sentences" />
            <Row icon="bolt" title="Schnelldurchlauf" sub="Zeig, was du schon kannst: tippen statt lernen" onPress={() => router.push('/lernen?mode=schnell')} testID="vocab-quick" />
            <Row icon="chart" title="Statistik" last onPress={() => router.push('/statistik')} testID="vocab-stats" />
          </Card>
        }
      />
    </Screen>
  );
}
