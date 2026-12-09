/**
 * „Heute“: eine Hauptaktion (die Vokabeln des Tages mit einem Knopf), daneben Serie und
 * Tagesziel, darunter der Rest des Tages als drei Kacheln. Am Handy stehen dieselben Blöcke
 * untereinander.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { SPEAKWRITE, TEXT_BY_ID, UNIT_BY_ID } from '@/src/content/pack';
import { STEP_LABEL, minutesFor } from '@/src/core/grammar/unlock';
import { GOAL_SECONDS, goalProgress, totalSeconds, weekSeconds } from '@/src/core/motivation/goal';
import { nextSuggestion, type Suggestion } from '@/src/core/motivation/plan';
import { weeklyGoal } from '@/src/core/motivation/summary';
import { dateOfDay, dayOf, weekStartOf } from '@/src/core/time';
import { useSync } from '@/src/services/sync';
import { useDue, useStreak, useToday, useTodayPlan } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Cheer, Hero as HeroCard, Icon, PageTitle, ProgressBar, Screen, Split, T, Tile, Tiles, radius, space, useLayout, useTheme, type IconName } from '@/src/ui';
import { WEEKDAY_SHORT, minutesLabel, sessionMinutes } from '../vocab/format';
import { LanguageButton } from '../start/LanguageButton';

type Item = { key: string; icon: IconName; /** Bereich, zu dem der Vorschlag gehört */ area: string; title: string; sub: string; href: string; done: boolean };

const SPEAK_TITLE: Record<string, string> = { pronounce: 'Aussprache', minidialog: 'Mini-Dialog', roleplay: 'Rollenspiel', monolog: 'Monolog', writing: 'Schreiben' };
const TEXT_KIND: Record<string, string> = { dialog: 'Dialog', story: 'Geschichte', info: 'Infotext' };

/** Vorschlag in Worte fassen: Titel, Unterzeile, Ziel. */
function describe(s: Suggestion): Item | null {
  switch (s.kind) {
    case 'reviews':
      return { key: 'reviews', icon: 'cards', area: 'Vokabeln', title: 'Wiederholungen', sub: s.done ? 'Alle fälligen Karten erledigt' : `${s.count} ${s.count === 1 ? 'Karte' : 'Karten'} fällig`, href: '/lernen?mode=heute', done: s.done };
    case 'new':
      return { key: 'new', icon: 'star', area: 'Vokabeln', title: 'Neue Wörter', sub: s.done ? 'Tageswert erreicht' : `${s.count} bis zum Tageswert`, href: '/lernen?mode=heute', done: s.done };
    case 'unit': {
      const unit = UNIT_BY_ID.get(s.unitId);
      if (!unit) return null;
      const practice = s.step === 'practice' || s.step === 'apply' || s.step === 'bilanz';
      const sub =
        practice && s.missing.length > 0
          ? `Vorher ${s.missing.length} ${s.missing.length === 1 ? 'Wort' : 'Wörter'} der Einheit lernen (ca. ${minutesFor(s.missing.length)} Min.)`
          : s.done
            ? `Heute schon geübt · weiter mit: ${STEP_LABEL[s.step]}`
            : `Nächster Schritt: ${STEP_LABEL[s.step]}`;
      return { key: 'unit', icon: 'book', area: 'Lektion', title: unit.title, sub, href: `/einheit?id=${unit.id}`, done: s.done };
    }
    case 'text': {
      const text = TEXT_BY_ID.get(s.textId);
      if (!text) return null;
      const sub = s.done ? 'Heute gehört oder gelesen' : s.repeat ? 'Noch einmal hören: Beim zweiten Mal verstehst du mehr' : `${TEXT_KIND[text.kind] ?? 'Text'} auf deinem Niveau`;
      return { key: 'text', icon: 'headphones', area: 'Hören & Lesen', title: text.title, sub, href: `/text?id=${text.id}`, done: s.done };
    }
    case 'speak': {
      const done = s.done ? 'Heute schon gesprochen oder geschrieben' : null;
      if (s.type === 'pronounce') return { key: 'speak', icon: 'mic', area: 'Sprechen', title: 'Aussprache', sub: done ?? 'Ein paar Sätze nachsprechen', href: '/aussprache', done: s.done };
      const lookup = {
        minidialog: () => SPEAKWRITE.miniDialogs.find((t) => t.id === s.id)?.title,
        roleplay: () => SPEAKWRITE.roleplays.find((t) => t.id === s.id)?.title,
        monolog: () => SPEAKWRITE.monologs.find((t) => t.id === s.id)?.topic,
        writing: () => SPEAKWRITE.writing.find((t) => t.id === s.id)?.title,
      }[s.type];
      const route = { minidialog: 'minidialog', roleplay: 'rollenspiel', monolog: 'monolog', writing: 'schreiben' }[s.type];
      return { key: 'speak', icon: s.type === 'writing' ? 'pen' : 'chat', area: s.type === 'writing' ? 'Schreiben' : 'Sprechen', title: lookup() ?? SPEAK_TITLE[s.type], sub: done ?? SPEAK_TITLE[s.type], href: `/${route}?id=${s.id}`, done: s.done };
    }
  }
}

/** Eine große Zahl mit ihrer Bezeichnung. */
function Figure({ value, label, testID }: { value: number; label: string; testID?: string }) {
  const { phone } = useLayout();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T v="display" c={value > 0 ? 'text' : 'faint'} style={phone ? undefined : { fontSize: 44, lineHeight: 50 }} testID={testID}>
        {value}
      </T>
      <T v="small" c="muted">
        {label}
      </T>
    </View>
  );
}

/** Die Hauptaktion: Was jetzt dran ist, mit einem einzigen farbigen Knopf. */
function Hero({ vocabOpen, next }: { vocabOpen: boolean; next: Item | null }) {
  const { phone } = useLayout();
  const due = useDue();
  const pad = phone ? space.l : space.xxl;
  if (!vocabOpen && !next) {
    return (
      <Card pad={pad} style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }} testID="today-done">
        <Cheer size={phone ? 72 : 96} />
        <View style={{ flex: 1, gap: space.xs }}>
          <T v="title">Für heute ist alles erledigt</T>
          <T c="muted">Wer mehr will, macht mehr: Jeder Bereich ist jederzeit frei wählbar.</T>
        </View>
      </Card>
    );
  }
  if (!vocabOpen && next) {
    return <HeroCard label={`Als Nächstes · ${next.area}`} title={next.title} sub={next.sub} action="Weiter" onAction={() => router.push(next.href as never)} testID={`today-${next.key}`} actionTestID="today-start" />;
  }
  const minutes = sessionMinutes({ flash: due.flash, typed: due.typed, fresh: due.newLeft });
  return (
    <Card pad={pad} style={{ gap: phone ? space.l : space.xl }} testID="today-reviews">
      <View style={{ gap: 2 }}>
        <T v={phone ? 'title' : 'display'}>Vokabeln für heute</T>
        <T c="muted">Erst eintippen, dann die Karteikarten mit den neuen Wörtern.</T>
      </View>
      <View style={{ flexDirection: 'row', gap: space.l }}>
        <Figure value={due.typed} label="eintippen" testID="today-typed" />
        <Figure value={due.flash} label={due.flash === 1 ? 'Karteikarte' : 'Karteikarten'} testID="today-flash" />
        <Figure value={due.newLeft} label={due.newLeft === 1 ? 'neues Wort' : 'neue Wörter'} testID="today-new" />
      </View>
      <Button label="Lernen starten" sub={`ca. ${minutes} Min.`} size="l" wide={phone} onPress={() => router.push('/lernen?mode=heute')} testID="today-start" style={phone ? undefined : { minWidth: 260 }} />
    </Card>
  );
}

/** Der Rest des Tages: je Bereich eine Kachel, Erledigtes mit Haken. */
function Plan({ items }: { items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space.m }}>
      <T v="heading">Danach</T>
      <Tiles min={240} fill>
        {items.map((item) => (
          <Tile key={item.key} icon={item.icon} label={item.area} title={item.title} sub={item.sub} done={item.done} onPress={() => router.push(item.href as never)} testID={`today-${item.key}`} />
        ))}
      </Tiles>
    </View>
  );
}

/** Serie mit den Tagen dieser Woche und dem Tagesziel. */
function StreakCard() {
  const { c } = useTheme();
  const day = useToday();
  const days = useApp((s) => s.days);
  const log = days.get(day);
  const streak = useStreak();
  const goal = goalProgress(log);
  const minutesLeft = Math.max(1, Math.ceil((GOAL_SECONDS - totalSeconds(log)) / 60));
  const monday = weekStartOf(day);
  const on = streak.count > 0;
  return (
    <Card testID="today-goal" style={{ gap: space.l, flexGrow: 1, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Icon name="flame" size={30} color={on ? 'primary' : 'faint'} fill={on} />
        <View style={{ flex: 1 }}>
          <T v="title" testID="today-streak">
            {on ? `${streak.count} ${streak.count === 1 ? 'Tag' : 'Tage'} in Folge` : 'Heute beginnt deine Serie'}
          </T>
          {streak.frozen ? (
            <T v="small" c="muted">
              Gestern hat ein Puffertag die Serie gehalten.
            </T>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {WEEKDAY_SHORT.map((label, i) => {
          const d = monday + i;
          const met = days.get(d)?.goalMet === true;
          const today = d === day;
          return (
            <View key={label} style={{ alignItems: 'center', gap: 5 }}>
              <View style={{ width: 30, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: met ? c.primary : c.surfaceAlt, borderWidth: today && !met ? 1.5 : 0, borderColor: c.text }}>
                {met ? <Icon name="check" size={16} color={c.onPrimary} strokeWidth={2.6} /> : null}
              </View>
              <T v="caption" w={today ? '700' : '500'} c={today ? 'text' : 'faint'}>
                {label}
              </T>
            </View>
          );
        })}
      </View>
      <View style={{ gap: space.s }}>
        <ProgressBar value={goal.fraction} color={goal.met ? 'success' : 'primary'} />
        <T v="small" c={goal.met ? 'success' : 'muted'} w={goal.met ? '600' : '400'} testID="today-minutes">
          {goal.met ? 'Tagesziel erreicht' : `Noch ${minutesLeft} Min. bis zum Tagesziel`}
        </T>
      </View>
    </Card>
  );
}

/** Die anderen: gemeinsames Wochenziel und wer heute schon gelernt hat. */
function Together() {
  const day = useToday();
  const days = useApp((s) => s.days);
  const goalMinutes = useApp((s) => s.settings.weeklyGoalMinutes);
  const challenge = useApp((s) => s.settings.challenge);
  const name = useApp((s) => s.profile?.name ?? '');
  const partners = useSync((s) => s.partners);
  const own = useMemo(() => weekSeconds([...days.values()], day), [days, day]);
  if (partners.length === 0) return null;
  const monday = weekStartOf(day);
  // Stände der anderen gelten nur, solange sie aus dieser Woche (bzw. von heute) stammen
  const current = partners.map((p) => {
    const at = dayOf(p.updatedAt);
    return { ...p, weekSeconds: at >= monday ? p.weekSeconds : 0, weekSpeakSeconds: at >= monday ? p.weekSpeakSeconds : 0, todayGoalMet: at === day && p.todayGoalMet };
  });
  const theirs = current.reduce((sum, p) => sum + p.weekSeconds, 0);
  const goal = weeklyGoal(own.total, theirs, goalMinutes);
  return (
    <Card testID="today-together">
      <T v="small" w="600" c="muted">
        Gemeinsames Wochenziel
      </T>
      <ProgressBar value={goal.fraction} color={goal.met ? 'success' : 'primary'} />
      <T v="small" w="600" testID="today-week">
        {minutesLabel(goal.seconds)} von {minutesLabel(goalMinutes * 60)}
        {goal.met ? ' · geschafft' : ''}
      </T>
      {current.map((p) => (
        <Pressable key={p.userId} accessibilityRole="button" onPress={() => router.push('/fortschritt')} testID={`today-partner-${p.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingTop: space.s }}>
          <Icon name="person" color="muted" />
          <View style={{ flex: 1 }}>
            <T w="600">{p.name}</T>
            <T v="small" c="muted">
              {p.streak} {p.streak === 1 ? 'Tag' : 'Tage'} Serie · {minutesLabel(p.weekSeconds)} diese Woche
            </T>
          </View>
          {p.todayGoalMet ? <Icon name="check" color="success" strokeWidth={2.4} /> : null}
        </Pressable>
      ))}
      {challenge ? (
        <T v="small" c="muted">
          Wochen-Challenge „Gesprächsminuten“: {name} {Math.round(own.speak / 60)} · {current.map((p) => `${p.name} ${Math.round(p.weekSpeakSeconds / 60)}`).join(' · ')}
        </T>
      ) : null}
    </Card>
  );
}

export function TodayScreen() {
  const { c } = useTheme();
  const { sidebar } = useLayout();
  const day = useToday();
  const name = useApp((s) => s.profile?.name ?? '');
  const plan = useTodayPlan();
  const date = dateOfDay(day).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  // Karteikarten, Eintippen und neue Wörter sind eine Sitzung: zusammen die Hauptaktion
  const vocab = plan.filter((s) => s.kind === 'reviews' || s.kind === 'new');
  const vocabOpen = vocab.some((s) => !s.done);
  const rest = plan.filter((s) => s.kind !== 'reviews' && s.kind !== 'new');
  const nextRest = vocabOpen ? undefined : nextSuggestion(rest);
  const next = nextRest ? describe(nextRest) : null;
  const items = rest.filter((s) => s !== nextRest).map(describe).filter((x): x is Item => x !== null);
  if (!vocabOpen && vocab.length > 0) items.unshift({ key: 'reviews', icon: 'cards', area: 'Vokabeln', title: 'Vokabeln', sub: 'Karten und neue Wörter für heute erledigt', href: '/vokabeln', done: true });
  return (
    <Screen tab width="wide">
      <PageTitle
        title="Heute"
        sub={date}
        right={
          sidebar ? null : (
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <LanguageButton />
              <Pressable
                testID="today-profile"
                accessibilityRole="button"
                accessibilityLabel="Profil"
                onPress={() => router.push('/profil')}
                style={({ pressed }) => ({ width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: pressed ? 0.6 : 1 })}>
                <T w="600">{name.slice(0, 1).toUpperCase() || '?'}</T>
              </Pressable>
            </View>
          )
        }
      />
      <Split
        stretch
        main={<Hero vocabOpen={vocabOpen} next={next} />}
        aside={
          <>
            <StreakCard />
            <Together />
          </>
        }
      />
      <Plan items={items} />
    </Screen>
  );
}
