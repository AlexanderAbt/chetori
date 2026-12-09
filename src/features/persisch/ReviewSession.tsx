/**
 * Wiederholung des Persisch-Kurses: fällige Karten (oder eine Extra-Runde, die den Zeitplan nicht
 * ändert). Jede Karte kommt entweder als Hörverstehen (Aufnahme hören, Bedeutung wählen) oder als
 * Abruf (deutsch sehen, laut auf Persisch sagen, aufdecken, selbst bewerten).
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as audio from '@/src/persisch/audio';
import { CARDS } from '@/src/persisch/course';
import { newCard, previewLabel, type Grade } from '@/src/persisch/srs';
import type { Item } from '@/src/persisch/steps';
import { addActivity, dueCards, gradeCard, syncSoon, usePersian } from '@/src/persisch/store';
import { pickDistinct, shuffle } from '@/src/persisch/util';
import { feedback } from '@/src/services/feedback';
import { Appear, Button, Card, Cheer, T, goBack, ratingColors, space, useKeys, useLayout, useTheme } from '@/src/ui';
import { FootBar, ItemNotes, Option, Phrase, SessionFrame, Solution, Speaker, say, stopAudio, type Foot, type Mark } from './parts';

type Entry = { key: string; again: number };

const GRADES: { g: Grade; label: string }[] = [
  { g: 1, label: 'Nochmal' },
  { g: 2, label: 'Schwer' },
  { g: 3, label: 'Gut' },
  { g: 4, label: 'Leicht' },
];

export function ReviewSession() {
  const { extra } = useLocalSearchParams<{ extra?: string }>();
  const isExtra = extra === '1';
  // die Runde steht beim Öffnen fest; „Nochmal“ hängt Karten hinten an
  const [initial] = useState<Entry[]>(() => {
    const { progress, settings } = usePersian.getState();
    const keys = isExtra
      ? shuffle(Object.keys(progress.cards).filter((k) => CARDS.has(k))).slice(0, 12)
      : dueCards(progress)
          .map(([k]) => k)
          .filter((k) => CARDS.has(k))
          .slice(0, settings.reviewLimit);
    return keys.map((key) => ({ key, again: 0 }));
  });
  const order = useRef<Entry[]>(initial.slice());
  const total = initial.length;
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(0);
  const right = useRef(0);
  const started = useRef(Date.now());
  const [foot, setFoot] = useState<Foot>({ kind: 'hidden' });
  const current = order.current[pos] ?? null;

  useEffect(() => () => stopAudio(), []);

  const close = () => {
    stopAudio();
    syncSoon();
    goBack('/persisch/wiederholen');
  };

  const nextCard = () => {
    stopAudio();
    setFoot({ kind: 'hidden' });
    setPos((p) => p + 1);
  };

  /** Bewertung festhalten. „Nochmal“ kommt in dieser Runde noch einmal. */
  const apply = (entry: Entry, g: Grade) => {
    if (g >= 3) right.current++;
    if (!entry.again) setDone((d) => d + 1);
    if (isExtra) return;
    gradeCard(entry.key, g);
    if (g === 1 && entry.again < 1) order.current.push({ key: entry.key, again: 1 });
  };

  if (!current) return <Finished total={total} right={right.current} started={started.current} extra={isExtra} onDone={close} />;

  const it = CARDS.get(current.key)!;
  return (
    <SessionFrame progress={total ? done / total : 0} count={`${Math.min(done + 1, total)} / ${total}`} onClose={close} footer={<FootBar foot={foot} onNext={nextCard} />}>
      <Appear key={pos} style={{ flexGrow: 1, gap: space.l }}>
        <CardView key={pos} item={it} entry={current} pool={[...CARDS.values()]} extra={isExtra} setFoot={setFoot} apply={apply} next={nextCard} />
      </Appear>
    </SessionFrame>
  );
}

function CardView({ item, entry, pool, extra, setFoot, apply, next }: { item: Item; entry: Entry; pool: Item[]; extra: boolean; setFoot: (f: Foot) => void; apply: (e: Entry, g: Grade) => void; next: () => void }) {
  // Hörverstehen nur mit Aufnahme, sonst Abruf
  const [mode] = useState<'listen' | 'recall'>(() => (audio.has(item.fa, item.voice) && Math.random() < 0.45 ? 'listen' : 'recall'));
  return mode === 'listen' ? <Listen item={item} entry={entry} pool={pool} setFoot={setFoot} apply={apply} next={next} /> : <Recall item={item} entry={entry} extra={extra} setFoot={setFoot} apply={apply} next={next} />;
}

function Listen({ item, entry, pool, setFoot, apply, next }: { item: Item; entry: Entry; pool: Item[]; setFoot: (f: Foot) => void; apply: (e: Entry, g: Grade) => void; next: () => void }) {
  const [options] = useState(() => {
    // falsche Antworten am liebsten aus dem, was schon gelernt ist
    const learned = usePersian.getState().progress.cards;
    const known = pickDistinct(pool.filter((x) => x.key !== item.key && learned[x.key]), 3, [item.de], (x) => x.de);
    const more = known.length < 3 ? pickDistinct(pool.filter((x) => x.key !== item.key && !known.includes(x)), 3 - known.length, [item.de, ...known.map((x) => x.de)], (x) => x.de) : [];
    return shuffle([item, ...known, ...more]);
  });
  const [picked, setPicked] = useState<number | null>(null);
  const { phone } = useLayout();

  useEffect(() => {
    setFoot({ kind: 'hidden' });
    void say(item);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (i: number) => {
    if (picked !== null) return;
    const ok = options[i] === item;
    setPicked(i);
    apply(entry, ok ? 3 : 1);
    feedback(ok ? 'ok' : 'wrong');
    void say(item);
    setFoot({ kind: ok ? 'ok' : 'bad', body: <Solution item={item} extra={`= ${item.de}`} />, onPress: next });
  };
  useKeys({ ...Object.fromEntries(options.map((_, i) => [String(i + 1), () => choose(i)])), Space: () => void say(item) });

  const markOf = (i: number): Mark => (picked === null ? undefined : options[i] === item ? 'ok' : i === picked ? 'bad' : undefined);
  return (
    <View style={{ gap: space.l }} testID="fa-review-listen">
      <T v={phone ? 'body' : 'heading'} w="600" c="muted">
        Hör zu – was bedeutet das?
      </T>
      <View style={{ alignItems: 'center', paddingVertical: space.s }}>
        <Speaker item={item} size="xl" testID="fa-listen" />
      </View>
      <View style={{ gap: space.s }}>
        {options.map((o, i) => (
          <Option key={o.key} index={i} label={o.de} mark={markOf(i)} disabled={picked !== null} onPress={() => choose(i)} testID={`fa-opt-${i}`} />
        ))}
      </View>
    </View>
  );
}

function Recall({ item, entry, extra, setFoot, apply, next }: { item: Item; entry: Entry; extra: boolean; setFoot: (f: Foot) => void; apply: (e: Entry, g: Grade) => void; next: () => void }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const [open, setOpen] = useState(false);
  const card = usePersian.getState().progress.cards[entry.key] ?? newCard();
  const colors = ratingColors(c);

  const rate = (g: Grade) => {
    apply(entry, g);
    next();
  };

  const reveal = () => {
    setOpen(true);
    void say(item);
    setFoot({
      kind: 'custom',
      node: (
        <View style={{ gap: space.s }}>
          <T v="small" c="muted" center>
            Wie gut wusstest du es?
          </T>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            {GRADES.map(({ g, label }) => (
              <Button key={g} label={label} sub={extra ? undefined : previewLabel(card, g)} dot={colors[g].fg} variant="outline" flex onPress={() => rate(g)} keyHint={String(g)} testID={`fa-grade-${g}`} />
            ))}
          </View>
        </View>
      ),
    });
  };

  useEffect(() => {
    setFoot({ kind: 'custom', node: <Button label="Aufdecken" icon="eye" variant="outline" wide size="l" onPress={reveal} keyHint="↵" testID="fa-reveal" /> });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useKeys(open ? { '1': () => rate(1), '2': () => rate(2), '3': () => rate(3), '4': () => rate(4), Space: () => void say(item) } : { Enter: reveal, Space: reveal });

  return (
    <View style={{ gap: space.l }} testID="fa-review-recall">
      <T v={phone ? 'body' : 'heading'} w="600" c="muted">
        Wie sagt man das auf Persisch? Sag es laut.
      </T>
      <T v="display">{item.de}</T>
      {open ? (
        <Appear style={{ gap: space.l, paddingTop: space.l }}>
          <Phrase item={item} big={item.kind === 'w'} testID="fa-phrase" />
          <ItemNotes note={item.note} spoken={item.t} />
        </Appear>
      ) : null}
    </View>
  );
}

function Finished({ total, right, started, extra, onDone }: { total: number; right: number; started: number; extra: boolean; onDone: () => void }) {
  const { phone } = useLayout();
  const mins = Math.max(1, Math.round((Date.now() - started) / 60000));
  const saved = useRef(false);
  useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    if (total) {
      addActivity(mins);
      feedback('done');
    } else syncSoon();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = [
    { value: String(total), label: total === 1 ? 'Karte' : 'Karten' },
    { value: String(right), label: 'gewusst' },
    { value: String(mins), label: mins === 1 ? 'Minute' : 'Minuten' },
  ];
  return (
    <SessionFrame progress={1} onClose={onDone} footer={<Button label="Fertig" wide size="l" onPress={onDone} testID="fa-done" />}>
      <View style={{ flexGrow: 1, justifyContent: 'center', gap: space.xl }} testID="fa-review-done">
        <View style={{ alignItems: 'center', gap: space.m }}>
          <Cheer size={phone ? 100 : 120} />
          <T v="display" center>
            {total ? 'Wiederholung geschafft!' : 'Gerade nichts fällig'}
          </T>
          <T c="muted" center>
            {total ? (extra ? 'Extra-Runde – zählt nicht für die Planung.' : 'Die Karten kommen wieder, kurz bevor du sie vergisst.') : 'Mach eine neue Lektion, dann gibt es Nachschub.'}
          </T>
        </View>
        {total ? (
          <Card pad={0} style={{ flexDirection: 'row', paddingVertical: space.xl }}>
            {stats.map((s) => (
              <View key={s.label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <T v="title">{s.value}</T>
                <T v="small" c="muted">
                  {s.label}
                </T>
              </View>
            ))}
          </Card>
        ) : null}
      </View>
    </SessionFrame>
  );
}
