/**
 * Lern-Sitzung des Vokabeltrainers. Ein Bildschirm für alle Arten:
 *   heute     beide Stapel: erst Eintippen, dann Karteikarten mit den neuen Wörtern dazwischen
 *             (`stapel=karten` oder `stapel=tippen` nimmt nur einen Stapel)
 *   extra     wie heute, dazu n weitere neue Wörter
 *   woerter   bestimmte Wörter neu lernen (z. B. die fehlenden Wörter eines Themas)
 *   sorgen    Sorgenkinder gezielt üben (ändert den Zeitplan nicht)
 *   liste     eigene Liste: Neues lernen, Bekanntes üben (das Üben ändert den Zeitplan nicht)
 *   schnell   Schnelldurchlauf: die häufigsten Wörter am Stück eintippen
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import type { Card as CardDoc, Rating } from '@/src/core/types';
import { canMarkKnown, cardId, isReversed, knownOutcome, outcomes } from '@/src/core/vocab/machine';
import { dueToday, newWordsOn, pickNewWords } from '@/src/core/vocab/queue';
import { createSession, interleave, nextItem, requeue, requeueSoon, type Session, type SessionItem } from '@/src/core/vocab/session';
import { troubleItems } from '@/src/core/vocab/stats';
import { feedback } from '@/src/services/feedback';
import { useStudyTimer } from '@/src/state/hooks';
import { answerCard, getScheduler, knowCard, knowWord, now, recordCram, startNewWord, today, updateSettings, useApp, wordOf } from '@/src/state/store';
import { Appear, Button, Card, Cheer, Empty, GROW, IconButton, Screen, T, goBack, radius, space, useLayout, useTheme, type StackName } from '@/src/ui';
import { FlashView, TypedView, wordFaces } from './cards';

type Mode = 'heute' | 'extra' | 'woerter' | 'sorgen' | 'liste' | 'schnell';

type Item = SessionItem | { kind: 'quick'; wordId: string };

type Stats = { cards: number; right: number; fresh: number; skipped: number };

type Totals = Record<'flash' | 'typed', number>;

type State = {
  session: Session;
  item: Item | null;
  /** Karten, die nur geübt werden (ohne Einfluss auf den Zeitplan) */
  cram: Set<string>;
  seq: number;
  /** Karten je Stapel zu Beginn (für die beiden Fortschrittsbalken) */
  totals: Totals;
  stats: Stats;
  /** Schnelldurchlauf: Wörter, die noch kommen, und wie viele es am Anfang waren */
  quick: string[];
  quickTotal: number;
};

const TITLES: Record<Mode, string> = {
  heute: 'Lernen',
  extra: 'Lernen',
  woerter: 'Neue Wörter',
  sorgen: 'Sorgenkinder',
  liste: 'Liste üben',
  schnell: 'Schnelldurchlauf',
};

/** Zu welchem Stapel ein Eintrag der Sitzung gehört. Neue Wörter beginnen als Karteikarte. */
const stackOf = (item: SessionItem): 'flash' | 'typed' => (item.kind === 'new' || item.cardId.endsWith('|fr-de') ? 'flash' : 'typed');

/** Was je Stapel noch offen ist: der Reihe nach, in den Lernschritten und die Karte, die gerade zu sehen ist. */
function leftOf(session: Session, current: Item | null): Totals {
  const out: Totals = { flash: 0, typed: 0 };
  for (const item of session.main) out[stackOf(item)]++;
  for (const w of session.waiting) out[stackOf({ kind: 'card', cardId: w.cardId })]++;
  if (current && current.kind !== 'quick') out[stackOf(current)]++;
  return out;
}

function build(mode: Mode, params: { ids?: string; list?: string; n?: string; stapel?: string }): State {
  const s = useApp.getState();
  const day = today();
  const due = dueToday(s.cards, day);
  const allWords = [...WORDS, ...s.customWords.values()];
  const cram = new Set<string>();
  let main: SessionItem[] = [];
  let learning: string[] = [];
  let quick: string[] = [];
  const hasCards = (id: string) => s.cards.has(cardId(id, 'fr-de')) || s.cards.has(cardId(id, 'de-fr'));
  const fresh = (wordId: string): SessionItem => ({ kind: 'new', wordId });
  const card = (c: CardDoc): SessionItem => ({ kind: 'card', cardId: c.id });

  if (mode === 'heute' || mode === 'extra') {
    const flash = params.stapel !== 'tippen';
    const typed = params.stapel !== 'karten';
    const left = Math.max(0, s.settings.newPerDay - newWordsOn(s.cards, day)) + (mode === 'extra' ? Number(params.n ?? 10) : 0);
    // erst Eintippen, dann Karteikarten. Neue Wörter stehen zwischen den Wiederholungen, damit
    // zwischen ihren Lernschritten andere Karten liegen.
    main = [...(typed ? due.typeDue.map(card) : []), ...(flash ? interleave(due.flashDue.map(card), pickNewWords(allWords, s.cards, left, s.priority).map(fresh)) : [])];
    learning = [...(typed ? due.typeLearning : []), ...(flash ? due.flashLearning : [])].map((c) => c.id);
  } else if (mode === 'woerter') {
    const ids = (params.ids ?? '').split(',').filter((id) => id && wordOf(id));
    const wanted = new Set(ids);
    main = ids.filter((id) => !hasCards(id)).map(fresh);
    // schon vorgemerkte Wörter dieser Auswahl stehen in ihren Lernschritten
    learning = due.flashLearning.filter((c) => wanted.has(c.itemId)).map((c) => c.id);
  } else if (mode === 'sorgen' || mode === 'liste') {
    const ids = mode === 'sorgen' ? troubleItems(s.cards).slice(0, 20).map((t) => t.itemId) : (s.lists.find((l) => l.id === params.list)?.wordIds ?? []);
    // Liste: Die offenen Lernschritte ihrer Wörter gehören dazu
    const members = new Set(ids);
    learning = mode === 'liste' ? [...due.typeLearning, ...due.flashLearning].filter((c) => members.has(c.itemId)).map((c) => c.id) : [];
    for (const id of ids) {
      const c = s.cards.get(cardId(id, 'de-fr'));
      if (c && c.stage >= 3) {
        cram.add(c.id);
        main.push(card(c));
      } else if (mode === 'liste' && !hasCards(id) && wordOf(id)) main.push(fresh(id));
    }
  } else {
    quick = WORDS.slice(s.settings.quickIndex)
      .filter((w) => !hasCards(w.id))
      .map((w) => w.id);
  }
  const session = createSession(main, learning, now());
  const totals = leftOf(session, null);
  const first = nextItem(session, now());
  const firstQuick = quick[0];
  return {
    session: first.session,
    item: mode === 'schnell' ? (firstQuick ? { kind: 'quick', wordId: firstQuick } : null) : first.item,
    cram,
    seq: 0,
    totals,
    stats: { cards: 0, right: 0, fresh: 0, skipped: 0 },
    quick: quick.slice(1),
    quickTotal: quick.length,
  };
}

export function SessionScreen() {
  const params = useLocalSearchParams<{ mode?: string; ids?: string; list?: string; n?: string; stapel?: string }>();
  const mode = (params.mode ?? 'heute') as Mode;
  const [st, setSt] = useState<State>(() => build(mode, params));
  const [finished, setFinished] = useState(false);
  const cards = useApp((s) => s.cards);
  const sentences = useApp((s) => s.sentences);
  const { phone } = useLayout();
  useStudyTimer('vocab', !finished);

  const item = st.item;
  const total = mode === 'schnell' ? st.quickTotal : st.totals.flash + st.totals.typed;
  const empty = total === 0 && !item;

  useEffect(() => {
    if (!item && !empty && !finished) {
      setFinished(true);
      feedback('done');
    }
  }, [item, empty, finished]);

  const advance = (session: Session, stats: Partial<Stats> = {}) => {
    setSt((prev) => {
      const next = nextItem(session, now());
      return { ...prev, session: next.session, item: next.item, seq: prev.seq + 1, stats: { ...prev.stats, ...stats } };
    });
  };
  const count = (rating: Rating): Partial<Stats> => ({ cards: st.stats.cards + 1, right: st.stats.right + (rating > 1 ? 1 : 0) });

  /** Erster Kontakt mit einem neuen Wort: Die Bewertung legt die Karten an. */
  const rateNew = (wordId: string, rating: Rating | 'known', ms: number) => {
    const again = startNewWord(wordId, rating, { ms });
    advance(requeue(st.session, again, now()), { ...count(rating === 'known' ? 4 : rating), fresh: st.stats.fresh + 1 });
  };

  /** „Kenn ich schon“ bei einem Wort, das schon in den Lernschritten steckt. */
  const markKnown = (wordId: string, ms: number) => {
    knowCard(wordId, { ms });
    advance(st.session, count(4));
  };

  const rate = (card: CardDoc, rating: Rating, meta: { ms: number; input?: string }) => {
    if (st.cram.has(card.id)) {
      recordCram(card.id, rating, meta);
      advance(rating === 1 ? requeue(st.session, [{ cardId: card.id, minutes: 1 }], now()) : st.session, count(rating));
      return;
    }
    advance(requeue(st.session, answerCard(card.id, rating, meta), now()), count(rating));
  };

  const nextQuick = (wordId: string, rating: Rating, meta: { ms: number; input: string }) => {
    const known = rating >= 3;
    if (known) knowWord(wordId, meta);
    updateSettings({ quickIndex: (wordOf(wordId)?.rank ?? 0) + 1 });
    setSt((prev) => ({
      ...prev,
      item: prev.quick[0] ? { kind: 'quick', wordId: prev.quick[0] } : null,
      quick: prev.quick.slice(1),
      seq: prev.seq + 1,
      stats: { ...prev.stats, cards: prev.stats.cards + 1, right: prev.stats.right + (known ? 1 : 0), skipped: prev.stats.skipped + (known ? 0 : 1) },
    }));
  };

  const body = useMemo(() => {
    if (!item) return null;
    const key = `${st.seq}`;
    const ctx = { now: now(), day: today(), scheduler: getScheduler() };
    if (item.kind === 'new') {
      const word = wordOf(item.wordId);
      if (!word || cards.has(cardId(item.wordId, 'fr-de'))) return <Skip key={key} onSkip={() => advance(st.session)} />;
      // Ein neues Wort ist sofort eine Karteikarte mit allen Bewertungen, dazu „Kenn ich schon“
      return (
        <FlashView key={key} tag="Neu" {...wordFaces(word, false, true)} outcomes={outcomes(null, ctx)} onRate={(rating, ms) => rateNew(word.id, rating, ms)} onKnown={(ms) => rateNew(word.id, 'known', ms)} known={knownOutcome(ctx)} />
      );
    }
    if (item.kind === 'quick') {
      const word = wordOf(item.wordId);
      if (!word) return <Skip key={key} onSkip={() => advance(st.session)} />;
      return <TypedView key={key} target={{ kind: 'word', word }} outcomes={null} quick tag={`Platz ${word.rank + 1}`} onRate={(rating, meta) => nextQuick(word.id, rating, meta)} />;
    }
    const card = cards.get(item.cardId);
    if (!card) return <Skip key={key} onSkip={() => advance(st.session)} />;
    const cram = st.cram.has(card.id);
    const results = cram ? null : outcomes(card, ctx);
    const onFlash = (rating: Rating, ms: number) => rate(card, rating, { ms });
    const onTyped = (rating: Rating, meta: { ms: number; input: string }) => rate(card, rating, meta);
    const typedTag = cram ? 'Extra-Üben' : card.stage === 2 ? 'Noch einmal' : card.stage === 3 ? 'Erstes Eintippen' : undefined;

    if (card.kind === 'sentence') {
      const sentence = sentences.get(card.itemId);
      if (!sentence) return <Skip key={key} onSkip={() => advance(st.session)} />;
      if (sentence.cloze) return <TypedView key={key} target={{ kind: 'sentence', sentence }} outcomes={results} tag="Aus einem Fehler" onRate={onTyped} />;
      return (
        <FlashView
          key={key}
          stack="typed"
          tag="Aus einem Fehler"
          outcomes={results}
          onRate={onFlash}
          speakOnOpen={sentence.fr}
          front={
            <T v="title" center>
              {sentence.de}
            </T>
          }
          back={
            <View style={{ gap: space.m }}>
              <T v="heading" center>
                {sentence.fr}
              </T>
              {sentence.note ? (
                <T c="muted" center>
                  {sentence.note}
                </T>
              ) : null}
            </View>
          }
        />
      );
    }

    const word = wordOf(card.itemId);
    if (!word) return <Skip key={key} onSkip={() => advance(st.session)} />;
    if (card.direction === 'fr-de') {
      // Karteikarte. Im zweiten Lernschritt steht Deutsch vorn, die Antwort wird im Kopf gegeben.
      const reversed = isReversed(card);
      // solange das Wort seine ersten Lernschritte nicht geschafft hat, bleibt „Kenn ich schon“ wählbar
      const known = !cram && canMarkKnown(card);
      return (
        <FlashView
          key={key}
          tag={card.stage === 2 ? (reversed ? 'Auf Französisch?' : 'Lernen') : undefined}
          {...wordFaces(word, reversed, true)}
          outcomes={results}
          onRate={onFlash}
          onKnown={known ? (ms) => markKnown(word.id, ms) : undefined}
          known={known ? knownOutcome(ctx) : undefined}
        />
      );
    }
    return <TypedView key={key} target={{ kind: 'word', word }} outcomes={results} tag={typedTag} onRate={onTyped} onSynonym={() => advance(requeueSoon(st.session, card.id, now()))} />;
    // st und cards bestimmen die Ansicht; die Funktionen darunter hängen nur von ihnen ab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, st.seq, cards, sentences]);

  const close = () => goBack('/vokabeln');

  if (empty) {
    return (
      <Screen close title={TITLES[mode]}>
        <Empty
          icon="check"
          title={mode === 'schnell' ? 'Alle Wörter durchgesehen' : mode === 'sorgen' ? 'Keine Sorgenkinder' : 'Hier gibt es gerade nichts zu tun'}
          text={mode === 'heute' ? 'Alle fälligen Karten sind erledigt und der Tageswert an neuen Wörtern ist erreicht.' : undefined}
        />
        <Button label="Zurück" wide onPress={close} testID="session-back" />
      </Screen>
    );
  }

  if (finished) return <Finished mode={mode} stats={st.stats} onDone={close} />;

  const left = leftOf(st.session, item);
  const quickLeft = st.quick.length + (item ? 1 : 0);
  const bars: { stack: StackName; label: string; done: number; total: number }[] =
    mode === 'schnell'
      ? [{ stack: 'typed', label: TITLES[mode], done: st.quickTotal - quickLeft, total: st.quickTotal }]
      : (['typed', 'flash'] as const)
          .filter((stack) => st.totals[stack] > 0)
          .map((stack) => ({ stack, label: stack === 'typed' ? 'Eintippen' : 'Karteikarten', done: Math.max(0, st.totals[stack] - left[stack]), total: st.totals[stack] }));
  const current: StackName | null = item ? (item.kind === 'quick' ? 'typed' : stackOf(item)) : null;

  return (
    <Screen fixed width="focus" contentStyle={{ paddingTop: phone ? space.s : space.l, paddingBottom: phone ? space.m : space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <IconButton name="close" label="Schließen" onPress={close} testID="nav-back" />
        {bars.map((bar) => (
          <StackBar key={bar.stack} {...bar} active={current === bar.stack} />
        ))}
      </View>
      {/* am Laptop sitzt die Karte in der Mitte, die Knöpfe direkt darunter */}
      <View style={{ flex: 1, justifyContent: phone ? undefined : 'center' }}>
        <Appear key={st.seq} style={phone ? { flex: 1 } : undefined}>
          {body}
        </Appear>
      </View>
    </Screen>
  );
}

/** Fortschritt eines Stapels. Der Stapel der aktuellen Karte ist hervorgehoben. */
function StackBar({ stack, label, done, total, active }: { stack: StackName; label: string; done: number; total: number; active: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, gap: 5, opacity: active ? 1 : 0.4 }} testID={`bar-${stack}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="caption" w="600" numberOfLines={1}>
          {label}
        </T>
        <T v="caption" c="muted" testID={`bar-${stack}-count`}>
          {done} / {total}
        </T>
      </View>
      <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: c.border, overflow: 'hidden' }}>
        <View style={[{ width: `${total ? Math.min(100, (done / total) * 100) : 0}%`, height: 6, borderRadius: radius.pill, backgroundColor: c.primary }, GROW]} />
      </View>
    </View>
  );
}

/** Ende der Sitzung: was geschafft ist, in drei Zahlen. */
function Finished({ mode, stats, onDone }: { mode: Mode; stats: Stats; onDone: () => void }) {
  const { phone } = useLayout();
  // am Handy sitzt der Knopf unten am Daumen, am Laptop direkt unter dem Ergebnis
  const done = <Button label="Fertig" wide size="l" onPress={onDone} testID="session-done" />;
  const tiles: { value: number | null; unit?: string; label: string }[] = [
    { value: stats.cards, label: stats.cards === 1 ? 'Karte' : 'Karten' },
    { value: stats.cards ? Math.round((stats.right / stats.cards) * 100) : null, unit: ' %', label: 'gewusst' },
    mode === 'schnell' ? { value: stats.right, label: 'schon bekannt' } : { value: stats.fresh, label: stats.fresh === 1 ? 'neues Wort' : 'neue Wörter' },
  ];
  return (
    <Screen close title="" onBack={onDone} footer={phone ? done : undefined}>
      <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.xl }}>
        <Cheer size={120} />
        <T v="display" center>
          Geschafft
        </T>
        <T c="muted" center>
          {mode === 'schnell' ? 'Was du schon konntest, kommt erst in etwa zwei Wochen wieder.' : 'Die Karten kommen wieder, kurz bevor du sie vergisst.'}
        </T>
      </View>
      <Card pad={0} style={{ flexDirection: 'row', paddingVertical: space.xl }}>
        {tiles.map((t) => (
          <View key={t.label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <T v="display">
              {t.value === null ? '–' : <CountUp value={t.value} />}
              {t.value === null ? '' : (t.unit ?? '')}
            </T>
            <T v="small" c="muted">
              {t.label}
            </T>
          </View>
        ))}
      </Card>
      {phone ? null : done}
    </Screen>
  );
}

/** Zahl, die beim Erscheinen von null hochzählt. */
function CountUp({ value, ms = 700 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      // schnell los, sanft ankommen
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return <>{shown}</>;
}

/** Eintrag, zu dem es nichts mehr zu zeigen gibt (Karte gelöscht, Wort schon gelernt): sofort weiter. */
function Skip({ onSkip }: { onSkip: () => void }) {
  useEffect(() => {
    onSkip();
    // einmal beim Erscheinen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
