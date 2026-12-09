/**
 * Tab „Hören & Lesen“. Oben die eine Hauptaktion (der Text für heute), daneben der Stand der
 * eigenen Texte. Darunter klar getrennte Abschnitte: „Noch einmal hören“, die drei Trainingsarten
 * und alle Texte mit Filter. Angeboten wird ein Text ab 95 % bekannter Wörter, bei den übrigen
 * steht, was noch fehlt.
 */
import { router } from 'expo-router';
import { forwardRef, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { SOUNDS, TEXTS } from '@/src/content/pack';
import type { PackedText } from '@/src/content/types';
import { pickText } from '@/src/core/motivation/progress';
import type { Coverage } from '@/src/core/reading';
import { useKnown, useToday } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Hero, Icon, PageTitle, ProgressBar, Row, Screen, Split, T, Tile, Tiles, WIDE_WIDTH, radius, space, useLayout, useTheme } from '@/src/ui';
import { KIND_LABEL, lengthLabel, minutesOf, percent, repeatList } from './logic';
import { SCROLL_BODY_SCREEN, UnlockHint, useCoverages } from './shared';

type LevelFilter = 'alle' | 'A1' | 'A2';
type KindFilter = 'alle' | 'dialog' | 'story' | 'info' | 'long';

const LEVELS: LevelFilter[] = ['alle', ...(['A1', 'A2'] as const).filter((l) => TEXTS.some((t) => t.level === l))];
const KINDS: { value: KindFilter; label: string }[] = [
  { value: 'alle', label: 'Alle Arten' },
  { value: 'dialog', label: 'Dialoge' },
  { value: 'story', label: 'Geschichten' },
  { value: 'info', label: 'Infotexte' },
  { value: 'long', label: 'Lang' },
];

/** So viele Texte zeigt die Liste, bevor man „Alle zeigen“ wählt. */
const FIRST = 9;

const kindOf = (text: PackedText): string => (text.long ? 'Lange Geschichte' : KIND_LABEL[text.kind]);

/**
 * Der Inhalt scrollt selbst, damit die Seite zur Textliste springen kann. Breite und Ränder wie
 * bei `Screen` mit `width="wide"`.
 */
const WideBody = forwardRef<ScrollViewInstance, { children?: ReactNode }>(function WideBody({ children }, ref) {
  const { phone } = useLayout();
  const side = phone ? space.l : space.xxl;
  return (
    <ScrollView ref={ref} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
      <View
        style={{
          width: '100%',
          maxWidth: WIDE_WIDTH + 2 * side,
          alignSelf: 'center',
          paddingHorizontal: side,
          paddingTop: phone ? space.l : space.xxl,
          paddingBottom: space.xl,
          gap: space.l,
        }}
      >
        {children}
      </View>
    </ScrollView>
  );
});

/** Abschnitt der Seite: Überschrift, höchstens eine kurze Erklärzeile, rechts Platz für eine Angabe. */
function Block({ title, sub, right, children, onLayout }: { title: string; sub?: string; right?: ReactNode; children?: ReactNode; onLayout?: (e: LayoutChangeEvent) => void }) {
  return (
    <View style={{ gap: space.m, marginTop: space.m }} onLayout={onLayout}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="heading">{title}</T>
          {sub ? (
            <T v="small" c="muted">
              {sub}
            </T>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** Randspalte: wie viele Texte schon passen, dazu die zwei Wege zu mehr Lesen und Hören. */
function Library({ open, heard, onAll, onFree }: { open: number; heard: number; onAll: () => void; onFree: () => void }) {
  const total = TEXTS.length;
  return (
    <Card style={{ flexGrow: 1, gap: space.m }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Alle Texte zeigen"
        onPress={onAll}
        testID="listen-texts"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.m,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <T v="small" w="600" c="muted">
            Deine Texte
          </T>
          <T v="title">
            {open} von {total}
          </T>
          <T v="small" c="muted">
            passen schon zu deinem Wortschatz{heard ? ` · ${heard} gehört` : ''}
          </T>
        </View>
        <Icon name="forward" size={16} color="faint" />
      </Pressable>
      <ProgressBar value={total ? open / total : 0} />
      <View style={{ flex: 1 }} />
      <View>
        <Row icon="book" title="Freies Lesen" sub="Längere, leichte Geschichten, nur wegen des Inhalts" onPress={onFree} testID="listen-free" />
        <Row icon="globe" title="Echte Inhalte" sub="Podcasts, Nachrichten, Videos ab B1" onPress={() => router.push('/medien' as never)} last testID="listen-media" />
      </View>
    </Card>
  );
}

export function ListenHome() {
  const { c } = useTheme();
  const { phone } = useLayout();
  const known = useKnown();
  const progress = useApp((s) => s.texts);
  const activities = useApp((s) => s.activities);
  const day = useToday();
  const covs = useCoverages();
  const pick = useMemo(() => pickText(TEXTS, known, progress, day), [known, progress, day]);
  const repeats = useMemo(() => repeatList(TEXTS, progress, day), [progress, day]);
  const [level, setLevel] = useState<LevelFilter>('alle');
  const [kind, setKind] = useState<KindFilter>('alle');
  const [all, setAll] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const listY = useRef(0);

  const openCount = TEXTS.filter((t) => covs.get(t.id)!.status !== 'gesperrt').length;
  const heardCount = TEXTS.filter((t) => progress.get(t.id)?.days.length).length;
  const soundsDone = new Set(activities.filter((a) => a.kind === 'sound').map((a) => a.refId)).size;
  // nächster gesperrter Text: der mit den wenigsten fehlenden Wörtern
  const nextLocked = useMemo(() => {
    const locked = TEXTS.filter((t) => covs.get(t.id)!.status === 'gesperrt' && !t.long);
    return locked.sort((a, b) => covs.get(a.id)!.toUnlock.length - covs.get(b.id)!.toUnlock.length)[0];
  }, [covs]);

  const shown = TEXTS.filter((t) => (level === 'alle' || t.level === level) && (kind === 'alle' || (kind === 'long' ? t.long : t.kind === kind && !t.long)));
  const visible = all ? shown : shown.slice(0, FIRST);
  // der Text der Hauptaktion steht nicht noch einmal unter „Noch einmal hören“
  const again = repeats.filter((r) => r.text.id !== pick?.text.id);

  const showList = (k: KindFilter) => {
    setKind(k);
    setLevel('alle');
    setTimeout(
      () =>
        scroll.current?.scrollTo({
          y: Math.max(0, listY.current - space.s),
          animated: true,
        }),
      50,
    );
  };

  const pickCov = pick ? covs.get(pick.text.id) : undefined;
  const hero = pick ? (
    <Hero
      testID="listen-pick"
      label={[pick.repeat ? `Noch einmal hören · ${(progress.get(pick.text.id)?.days.length ?? 0) + 1}. Tag` : 'Für heute', kindOf(pick.text), pick.text.level].join(' · ')}
      title={pick.text.title}
      sub={pick.text.titleDe}
      action="Anhören"
      actionIcon="headphones"
      onAction={() => router.push(`/text?id=${pick.text.id}` as never)}
      actionTestID="listen-pick-open"
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Chip label={lengthLabel(pick.text)} />
        {pickCov ? <Chip label={`${percent(pickCov.share)} der Wörter kennst du`} /> : null}
      </View>
    </Hero>
  ) : nextLocked ? (
    <Card pad={phone ? space.l : space.xxl} style={{ flexGrow: 1, gap: phone ? space.l : space.xl }} testID="listen-pick-locked">
      <View style={{ gap: space.xs }}>
        <T v="small" w="600" c="muted">
          {openCount ? 'Alle offenen Texte gehört' : 'Noch kein Text frei'} · am nächsten dran
        </T>
        <T v={phone ? 'title' : 'display'}>{nextLocked.title}</T>
        <T c="muted">{nextLocked.titleDe} · Ein Text passt, sobald du 95 % seiner Wörter kennst.</T>
      </View>
      <UnlockHint cov={covs.get(nextLocked.id)!} testID="listen-pick-learn" />
    </Card>
  ) : (
    <Card pad={phone ? space.l : space.xxl} style={{ flexGrow: 1, gap: space.xs }}>
      <T v={phone ? 'title' : 'display'}>Alle Texte gehört</T>
      <T c="muted">Hör dir einen Text noch einmal an oder lies frei weiter.</T>
    </Card>
  );

  return (
    <Screen tab fixed width="wide" contentStyle={SCROLL_BODY_SCREEN}>
      <WideBody ref={scroll}>
        <PageTitle title="Hören & Lesen" sub="Texte, die zu deinem Wortschatz passen, und Training fürs Ohr" />

        <Split stretch main={hero} aside={<Library open={openCount} heard={heardCount} onAll={() => showList('alle')} onFree={() => showList('long')} />} />

        {again.length ? (
          <Block title="Noch einmal hören" sub="Denselben Text an 2 bis 3 Tagen hören macht das Verstehen flüssiger.">
            <Tiles min={280}>
              {again.map((r) => (
                <Tile
                  key={r.text.id}
                  icon="refresh"
                  label={`${r.times}× gehört · ${r.due ? 'heute dran' : 'morgen wieder'}`}
                  title={r.text.title}
                  sub={r.text.titleDe}
                  onPress={() => router.push(`/text?id=${r.text.id}` as never)}
                  testID={`repeat-${r.text.id}`}
                />
              ))}
            </Tiles>
          </Block>
        ) : null}

        <Block title="Trainieren" sub="Kurze Übungen fürs Ohr und für die Aussprache">
          <Tiles min={240} fill>
            <Tile
              icon="speaker"
              title="Laut-Training"
              sub={`vin oder vent? ${soundsDone} von ${SOUNDS.sessions.length} Sitzungen`}
              done={soundsDone >= SOUNDS.sessions.length}
              onPress={() => router.push('/laute' as never)}
              testID="listen-sounds"
            />
            <Tile icon="keyboard" title="Diktat" sub="Satz hören, eintippen, Wort für Wort vergleichen" onPress={() => router.push('/diktat' as never)} testID="listen-dictation" />
            <Tile icon="mic" title="Nachsprechen" sub="Satz für Satz hören und direkt mitsprechen" onPress={() => router.push('/nachsprechen' as never)} testID="listen-shadow" />
          </Tiles>
        </Block>

        <Block
          title="Texte und Dialoge"
          sub="Ab 95 % bekannter Wörter passt ein Text. Die Zahl an jeder Karte zeigt deinen Stand."
          right={
            <T v="small" c="muted" testID="texts-count">
              {shown.length} {shown.length === 1 ? 'Text' : 'Texte'}
            </T>
          }
          onLayout={(e) => {
            listY.current = e.nativeEvent.layout.y;
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: space.s,
            }}
          >
            {LEVELS.map((l) => (
              <Chip key={l} label={l === 'alle' ? 'Alle Niveaus' : l} active={level === l} onPress={() => setLevel(l)} testID={`filter-level-${l}`} />
            ))}
            {phone ? null : (
              <View
                style={{
                  width: 1,
                  height: 18,
                  backgroundColor: c.border,
                  marginHorizontal: space.xs,
                }}
              />
            )}
            {KINDS.map((k) => (
              <Chip key={k.value} label={k.label} active={kind === k.value} onPress={() => setKind(k.value)} testID={`filter-kind-${k.value}`} />
            ))}
          </View>
          {kind === 'long' ? (
            <T v="small" c="muted">
              Freies Lesen: längere Geschichten zum Genießen. Lies ohne Wörterbuch weiter, solange du der Handlung folgen kannst.
            </T>
          ) : null}
          {shown.length === 0 ? (
            <T c="muted" style={{ paddingVertical: space.l }}>
              Keine Texte mit diesem Filter.
            </T>
          ) : (
            <Tiles min={280}>
              {visible.map((t) => (
                <TextTile key={t.id} text={t} cov={covs.get(t.id)!} read={!!progress.get(t.id)?.days.length} />
              ))}
            </Tiles>
          )}
          {shown.length > FIRST && !all ? <Button label={`Alle ${shown.length} zeigen`} variant="soft" onPress={() => setAll(true)} testID="texts-all" style={{ alignSelf: 'center' }} /> : null}
        </Block>
      </WideBody>
    </Screen>
  );
}

/**
 * Ein Text als Kachel: oben Art, Niveau und Dauer, rechts der Anteil bekannter Wörter. Ein
 * gesperrter Text ist blass und zeigt statt des Wegs zum Text, was noch zu lernen ist.
 */
function TextTile({ text, cov, read }: { text: PackedText; cov: Coverage; read: boolean }) {
  const { c } = useTheme();
  const label = `${kindOf(text)} · ${text.level} · ${minutesOf(text)} Min.`;
  const share = (
    <T v="caption" w="600" c="muted">
      {percent(cov.share)}
    </T>
  );
  if (cov.status !== 'gesperrt') {
    return (
      <Tile
        icon={text.kind === 'dialog' ? 'people' : 'book'}
        label={label}
        title={text.title}
        sub={read ? `${text.titleDe} · gelesen` : text.titleDe}
        right={share}
        done={read}
        onPress={() => router.push(`/text?id=${text.id}` as never)}
        testID={`text-${text.id}`}
      />
    );
  }
  return (
    <Card
      testID={`text-${text.id}`}
      style={{
        flexGrow: 1,
        minHeight: 128,
        justifyContent: 'space-between',
        gap: space.m,
      }}
    >
      <View style={{ gap: space.m, opacity: 0.6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: radius.s + 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.surfaceAlt,
            }}
          >
            <Icon name="lock" size={18} color="faint" strokeWidth={1.9} />
          </View>
          <T v="caption" w="600" c="muted" numberOfLines={1} style={{ flex: 1 }}>
            {label}
          </T>
          {share}
        </View>
        <View style={{ gap: 2 }}>
          <T w="600" c="muted" numberOfLines={2}>
            {text.title}
          </T>
          <T v="small" c="muted" numberOfLines={2}>
            {text.titleDe}
          </T>
        </View>
      </View>
      <UnlockHint cov={cov} testID={`text-learn-${text.id}`} compact />
    </Card>
  );
}
