/**
 * Tab „Sprechen & Schreiben“. Oben die eine Aufgabe für heute, daneben Niveau, KI-Stand und
 * Verlauf. Darunter zwei Abschnitte, Sprechen und Schreiben, mit einer Kachel je Übungsart. Ein
 * Tipp auf eine Art klappt ihre Aufgaben direkt unter der Kachelreihe auf (eine Art zur Zeit).
 * Höhere Niveaus bleiben wählbar und sind als „später“ gekennzeichnet.
 */
import { router } from 'expo-router';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { Level } from '@/src/content/schema';
import type { Suggestion } from '@/src/core/motivation/plan';
import { useTodayPlan } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Card, Chip, Hero, Icon, IconButton, PageTitle, Row, Screen, Split, T, Tile, space, useLayout, useTheme, type IconName } from '@/src/ui';
import { ITEMS, KINDS, KIND_LABEL, doneIds, itemOf, ordered, type Item, type Kind } from './catalog';
import { isLater, levelIndex, useAi, useWorkLevel } from './shared';

/** So viele Aufgaben einer Art sind zu sehen, bevor „Alle zeigen“ den Rest aufklappt. */
const PREVIEW = 6;

const SPEAKING: Kind[] = ['minidialog', 'roleplay', 'monolog', 'debate'];
const WRITING: Kind[] = ['writing', 'mediation'];
const KIND_OF = new Map(KINDS.map((k) => [k.kind, k] as const));

type Today = { lead: string; title: string; sub: string; href: string; icon: IconName; kind: string; level?: Level };

const PRONOUNCE: Omit<Today, 'lead'> = { title: 'Aussprache', sub: 'Ein paar Sätze nachsprechen, Wort für Wort geprüft.', href: '/aussprache', icon: 'mic', kind: 'Aussprache' };

const fromItem = (item: Item): Omit<Today, 'lead'> => ({ title: item.title, sub: item.sub, href: item.route, icon: KIND_OF.get(item.kind)?.icon ?? 'chat', kind: KIND_LABEL[item.kind], level: item.level });

/** Die Aufgabe für heute: derselbe Vorschlag wie auf der Heute-Seite, sonst die erste offene auf dem eigenen Niveau. */
function useTodayTask(work: Level, done: ReadonlySet<string>): Today {
  const plan = useTodayPlan();
  return useMemo(() => {
    const s = plan.find((p): p is Extract<Suggestion, { kind: 'speak' }> => p.kind === 'speak');
    if (s) {
      const lead = s.done ? 'Heute schon geübt · wer mag, macht weiter' : 'Für heute';
      const item = s.type !== 'pronounce' && s.id ? itemOf(s.id) : undefined;
      if (item) return { lead, ...fromItem(item) };
      if (s.type === 'pronounce') return { lead, ...PRONOUNCE };
    }
    const open = [...SPEAKING, ...WRITING].map((kind) => ordered(ITEMS[kind], work, done)[0]).find((i) => i && !done.has(i.id) && !isLater(i.level, work));
    return { lead: 'Als Nächstes', ...(open ? fromItem(open) : PRONOUNCE) };
  }, [plan, work, done]);
}

/** Abschnitt mit Überschrift und einer kurzen Erklärzeile. */
function Group({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.m, marginTop: space.s }}>
      <View style={{ gap: 2 }}>
        <T v="heading">{title}</T>
        <T v="small" c="muted">
          {text}
        </T>
      </View>
      {children}
    </View>
  );
}

/**
 * Raster mit fester Spaltenzahl (Laptop drei, Tablet zwei, Handy eine): Die Kacheln bleiben
 * gleich breit, auch wenn eine Reihe nicht voll ist. `panel` erscheint direkt unter der Reihe,
 * in der die Kachel mit der Nummer `openIndex` steht.
 */
function Grid({ tiles, openIndex, panel }: { tiles: ReactNode[]; openIndex: number; panel: ReactNode }) {
  const { phone, desktop } = useLayout();
  const columns = phone ? 1 : desktop ? 3 : 2;
  const rows: ReactNode[][] = [];
  tiles.forEach((tile, i) => {
    if (i % columns === 0) rows.push([]);
    rows[rows.length - 1].push(tile);
  });
  return (
    <View style={{ gap: space.m }}>
      {rows.map((row, r) => (
        <Fragment key={r}>
          <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: space.m }}>
            {Array.from({ length: columns }, (_, i) => (
              <View key={i} style={{ flex: 1 }}>
                {row[i] ?? null}
              </View>
            ))}
          </View>
          {openIndex >= 0 && Math.floor(openIndex / columns) === r ? panel : null}
        </Fragment>
      ))}
    </View>
  );
}

/** Niveau einer Aufgabe als neutrale Marke, dazu ein Haken für Gemachtes und „später“ für Höheres. */
function Marks({ level, work, done }: { level: Level; work: Level; done: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      {done ? <Icon name="check" size={16} color="success" strokeWidth={2.4} /> : null}
      {isLater(level, work) ? <Chip label="später" tone="muted" /> : null}
      <Chip label={level} tone="muted" />
    </View>
  );
}

/** Die Aufgaben einer Übungsart: am Laptop in zwei Spalten. */
function Tasks({ kind, list, work, done, all, onToggleAll, onClose }: { kind: Kind; list: Item[]; work: Level; done: ReadonlySet<string>; all: boolean; onToggleAll: () => void; onClose: () => void }) {
  const { desktop } = useLayout();
  const info = KIND_OF.get(kind);
  const shown = all ? list : list.slice(0, PREVIEW);
  const made = list.filter((i) => done.has(i.id)).length;
  const columns = desktop && shown.length > 1 ? 2 : 1;
  const per = Math.ceil(shown.length / columns);
  return (
    <Card testID={`speak-list-${kind}`} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1 }}>
          <T w="600">{info?.title}</T>
          <T v="small" c="muted">
            {info?.text}
            {made ? ` · ${made} von ${list.length} gemacht` : ''}
          </T>
        </View>
        <IconButton name="close" label="Liste schließen" size={36} color="muted" onPress={onClose} testID={`speak-close-${kind}`} />
      </View>
      <View style={{ flexDirection: 'row', gap: space.xxl }}>
        {Array.from({ length: columns }, (_, c) => {
          const part = shown.slice(c * per, (c + 1) * per);
          return (
            <View key={c} style={{ flex: 1 }}>
              {part.map((item, i) => (
                <Row
                  key={item.id}
                  tone={isLater(item.level, work) ? 'muted' : undefined}
                  title={item.title}
                  sub={item.sub}
                  right={<Marks level={item.level} work={work} done={done.has(item.id)} />}
                  onPress={() => router.push(item.route as never)}
                  last={i === part.length - 1}
                  testID={`speak-item-${item.id}`}
                />
              ))}
            </View>
          );
        })}
      </View>
      {list.length > PREVIEW ? (
        <Pressable onPress={onToggleAll} testID={`speak-more-${kind}`} hitSlop={6} style={{ alignSelf: 'flex-start', paddingTop: space.s }}>
          <T v="small" w="600" c="muted" style={{ textDecorationLine: 'underline' }}>
            {all ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}
          </T>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** Niveau, KI-Stand und Verlauf: drei ruhige Zeilen neben der Hauptaktion. */
function Status({ level, detail, history, ai }: { level: Level; detail: string; history: number; /** null, solange die Antwort des Servers aussteht */ ai: boolean | null }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const cell = { flexGrow: 1, justifyContent: 'center' } as const;
  const line = <View style={{ height: 1, backgroundColor: c.border }} />;
  return (
    <Card pad={0} style={{ flexGrow: 1, gap: 0, paddingHorizontal: phone ? space.l : 20, paddingVertical: space.xs }}>
      <View style={cell}>
        <Row icon="target" title={`Passend für dich: ${level}`} sub={detail} onPress={() => router.push('/fortschritt')} last testID="speak-level" />
      </View>
      {line}
      <View style={cell}>
        <Row
          icon={ai ? 'check' : 'info'}
          title={ai === null ? 'KI wird geprüft …' : ai ? 'KI verbunden' : 'Ohne KI'}
          sub={ai === null ? 'Einen Moment.' : ai ? 'Freie Gespräche und Korrektur deiner Texte.' : 'Du übst mit Musterlösungen und vorbereiteten Gesprächen. Verbinden im Profil.'}
          onPress={() => router.push('/profil')}
          last
          testID="speak-ai-status"
        />
      </View>
      {line}
      <View style={cell}>
        <Row icon="list" title="Verlauf" sub={history ? `${history} Gespräche und Texte zum Nachlesen` : 'Deine Gespräche und Texte zum Nachlesen'} onPress={() => router.push('/verlauf')} last testID="speak-history" />
      </View>
    </Card>
  );
}

export function SpeakHome() {
  const work = useWorkLevel();
  const ai = useAi();
  const conversations = useApp((s) => s.conversations);
  const writings = useApp((s) => s.writings);
  const activities = useApp((s) => s.activities);
  /** die aufgeklappte Übungsart und ob ihre ganze Liste zu sehen ist */
  const [open, setOpen] = useState<Kind | null>(null);
  const [all, setAll] = useState(false);
  const done = useMemo(() => doneIds(conversations, writings, activities), [conversations, writings, activities]);
  const pronounced = useMemo(() => activities.filter((a) => a.kind === 'pronounce').reduce((n, a) => n + (a.total ?? 0), 0), [activities]);
  const lists = useMemo(() => Object.fromEntries(KINDS.map(({ kind }) => [kind, ordered(ITEMS[kind], work.level, done)])) as Record<Kind, Item[]>, [work.level, done]);
  const today = useTodayTask(work.level, done);
  const toggle = (kind: Kind) => {
    setOpen((current) => (current === kind ? null : kind));
    setAll(false);
  };

  /** Kachel einer Übungsart: oben, wie viele Aufgaben bis zum eigenen Niveau bereitstehen. */
  const kindTile = (kind: Kind): ReactNode => {
    const info = KIND_OF.get(kind);
    if (!info) return null;
    const list = lists[kind];
    const ready = list.filter((i) => !isLater(i.level, work.level)).length;
    const made = list.filter((i) => done.has(i.id)).length;
    const lowest = list.reduce<Level | null>((min, i) => (min === null || levelIndex(i.level) < levelIndex(min) ? i.level : min), null);
    const label = ready > 0 ? `${ready} ${ready === 1 ? 'Aufgabe' : 'Aufgaben'}${made ? ` · ${made} gemacht` : ''}` : lowest ? `ab ${lowest} · später` : undefined;
    return (
      <Tile
        key={kind}
        icon={info.icon}
        label={label}
        title={info.title}
        sub={info.text}
        right={<Icon name={open === kind ? 'minus' : 'plus'} size={16} color={open === kind ? 'text' : 'faint'} />}
        onPress={() => toggle(kind)}
        testID={`speak-kind-${kind}`}
      />
    );
  };
  const panel = open ? <Tasks kind={open} list={lists[open]} work={work.level} done={done} all={all} onToggleAll={() => setAll((v) => !v)} onClose={() => setOpen(null)} /> : null;

  const speaking: ReactNode[] = [
    <Tile key="pronounce" icon="mic" label={pronounced ? `${pronounced} Sätze geübt` : undefined} title="Aussprache" sub="Sätze nachsprechen, Wort für Wort geprüft" onPress={() => router.push('/aussprache')} testID="speak-pronounce" />,
    ...SPEAKING.map(kindTile),
    <Tile
      key="free"
      icon="chat"
      label={isLater('B1', work.level) ? 'ab B1 · später' : 'ab B1'}
      title="Freies Gespräch"
      sub="Über ein Thema deiner Wahl"
      locked={ai === false ? 'Nur mit KI. Verbinden im Profil.' : undefined}
      onPress={() => router.push('/gespraech')}
      testID="speak-free"
    />,
  ];
  // die Übungsarten stehen hinter der Aussprache-Kachel
  const speakingOpen = open ? SPEAKING.indexOf(open) : -1;
  const writingOpen = open ? WRITING.indexOf(open) : -1;

  return (
    <Screen tab width="wide">
      <PageTitle title="Sprechen & Schreiben" sub="Aufgaben passend zu deinem Niveau" />
      <Split
        stretch
        main={
          <Hero label={today.lead} title={today.title} sub={today.sub} action="Starten" actionIcon={today.icon} onAction={() => router.push(today.href as never)} testID="speak-today" actionTestID="speak-today-start">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <Chip label={today.kind} tone="muted" />
              {today.level ? <Chip label={today.level} tone="muted" /> : null}
            </View>
          </Hero>
        }
        aside={<Status level={work.level} detail={work.detail} history={conversations.length + writings.length} ai={ai} />}
      />
      <Group title="Sprechen" text="Vom Nachsprechen bis zum freien Gespräch: Ein Tipp auf eine Art zeigt ihre Aufgaben.">
        <Grid tiles={speaking} openIndex={speakingOpen >= 0 ? speakingOpen + 1 : -1} panel={panel} />
      </Group>
      <Group title="Schreiben" text="Kurze Texte wie im DELF und Zusammenfassungen in der anderen Sprache.">
        <Grid tiles={WRITING.map(kindTile)} openIndex={writingOpen} panel={panel} />
      </Group>
    </Screen>
  );
}
