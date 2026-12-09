/**
 * Lektion des Persisch-Kurses: die Schritte aus `steps.ts` nacheinander (wie in Chetori).
 * Neue Wörter vorstellen und abfragen, zuordnen, Sätze mit Lückentext oder Satzbau, kurze Tipps,
 * zum Schluss der Dialog: anhören, Rolle mitsprechen, frei sprechen. Fehler kommen später noch
 * einmal, wackelige Wörter sind in der Wiederholung sofort fällig.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LESSONS, lessonById, lessonNo, unitOf, type Lesson } from '@/src/persisch/course';
import * as audio from '@/src/persisch/audio';
import { GRADED, buildSteps, lessonItems, minutesFor, type Item, type Line, type Step } from '@/src/persisch/steps';
import { completeLesson, usePersian } from '@/src/persisch/store';
import { norm, shuffle, sleep } from '@/src/persisch/util';
import { feedback } from '@/src/services/feedback';
import { Appear, Button, Card, Cheer, Chip, Empty, Icon, Screen, T, goBack, radius, space, useKeys, useLayout, useTheme, type IconName } from '@/src/ui';
import { Cue, FlagLink, FootBar, ItemNotes, Option, Phrase, SessionFrame, Solution, Speaker, WordChip, say, speakPauseMs, stopAudio, type CueState, type Foot, type Mark } from './parts';

export function LessonScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const lesson = lessonById(id);
  if (!lesson) {
    return (
      <Screen close title="Lektion" onBack={() => goBack('/persisch')}>
        <Empty icon="book" title="Diese Lektion gibt es nicht" />
        <Button label="Zur Übersicht" wide onPress={() => goBack('/persisch')} />
      </Screen>
    );
  }
  return <Player key={lesson.id} lesson={lesson} />;
}

/** Was jeder Schritt vom Player bekommt. */
type Api = {
  lesson: Lesson;
  /** wechselt bei jedem Schritt: laufende Abläufe brechen ab, wenn er sich geändert hat */
  token: () => number;
  setFoot: (foot: Foot) => void;
  next: () => void;
  wrong: (step: Step, item?: Item) => void;
  scored: (ok: boolean) => void;
  scrollToEnd: () => void;
};

function Player({ lesson }: { lesson: Lesson }) {
  const steps = useRef<Step[]>(null);
  if (!steps.current) steps.current = buildSteps(lesson, LESSONS, audio.has);
  const [pos, setPos] = useState(0);
  const [foot, setFoot] = useState<Foot>({ kind: 'hidden' });
  const weak = useRef(new Set<string>());
  const score = useRef({ graded: 0, correct: 0 });
  const started = useRef(Date.now());
  const token = useRef(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // Seite verlassen: Ton aus, laufende Abläufe beenden
  useEffect(
    () => () => {
      token.current++;
      stopAudio();
    },
    [],
  );

  const next = () => {
    token.current++;
    stopAudio();
    setFoot({ kind: 'hidden' });
    setPos((p) => Math.min(p + 1, steps.current!.length - 1));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const api: Api = {
    lesson,
    token: () => token.current,
    setFoot,
    next,
    wrong(step, item) {
      if (item) weak.current.add(item.key);
      if ('retry' in step && step.retry) return;
      if (!GRADED.has(step.type)) return;
      // Fehler kommen vor dem Dialog noch einmal (neu gemischt)
      const copy = { ...step, retry: true } as Step;
      if ('options' in copy && Array.isArray(copy.options)) (copy as { options: unknown[] }).options = shuffle(copy.options as unknown[]);
      if (copy.type === 'order') copy.chips = shuffle(copy.chips);
      const list = steps.current!;
      const at = list.findIndex((s) => s.type === 'dialog-listen');
      list.splice(at < 0 ? list.length - 1 : at, 0, copy);
    },
    scored(ok) {
      score.current.graded++;
      if (ok) score.current.correct++;
    },
    scrollToEnd: () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60),
  };

  const close = () => {
    token.current++;
    stopAudio();
    goBack('/persisch');
  };

  const step = steps.current[pos];
  const total = steps.current.length - 1;
  const primary = foot.kind === 'next' || foot.kind === 'ok' || foot.kind === 'bad' ? (foot.onPress ?? next) : undefined;
  useKeys({ Enter: primary });

  const finished = step.type === 'summary';
  return (
    <SessionFrame progress={finished ? 1 : pos / total} onClose={close} scrollRef={scroll} footer={<FootBar foot={foot} onNext={next} />}>
      <Appear key={pos} style={{ flexGrow: 1, gap: space.l }}>
        <StepView step={step} api={api} weak={weak.current} score={score.current} started={started.current} />
      </Appear>
    </SessionFrame>
  );
}

function StepView({ step, api, weak, score, started }: { step: Step; api: Api; weak: Set<string>; score: { graded: number; correct: number }; started: number }) {
  switch (step.type) {
    case 'intro':
      return <Intro api={api} />;
    case 'present':
      return <Present item={step.item} api={api} />;
    case 'quiz-meaning':
    case 'quiz-listen':
      return <Quiz step={step} api={api} />;
    case 'match':
      return <Match step={step} api={api} />;
    case 'cloze':
      return <Cloze step={step} api={api} />;
    case 'order':
      return <Order step={step} api={api} />;
    case 'tip':
      return <TipView step={step} api={api} />;
    case 'dialog-listen':
      return <DialogListen lines={step.lines} api={api} />;
    case 'dialog-role':
      return <DialogRole step={step} api={api} />;
    case 'dialog-speak':
      return <DialogSpeak lines={step.lines} api={api} />;
    case 'summary':
      return <Summary api={api} weak={weak} score={score} started={started} />;
  }
}

const usePrompt = () => {
  const { phone } = useLayout();
  return (text: string) => (
    <T v={phone ? 'body' : 'heading'} w="600" c="muted">
      {text}
    </T>
  );
};

// ---------- Einstieg ----------

function Intro({ api }: { api: Api }) {
  const { lesson } = api;
  const unit = unitOf(lesson);
  const { words, sentences } = lessonItems(lesson);
  useEffect(() => api.setFoot({ kind: 'next', label: 'Los geht’s' }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const plan: { icon: IconName; strong: string; rest: string }[] = [
    { icon: 'headphones', strong: `${words.length} neue Wörter`, rest: ' hören und nachsprechen' },
    { icon: 'book', strong: `${sentences.length} Sätze`, rest: ' für den Alltag' },
    { icon: 'chat', strong: 'Dialog', rest: ` „${lesson.dialog.title}“ selbst sprechen` },
  ];
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center', gap: space.xl }} testID="fa-intro">
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
          {unit ? <Chip label={unit.level} tone="primary" /> : null}
          <T v="small" w="600" c="muted">
            Lektion {lessonNo(lesson)} · {unit?.title ?? ''}
          </T>
        </View>
        <T v="display">{lesson.title}</T>
        <T v="heading" w="500" c="muted">
          {lesson.subtitle}
        </T>
        <T style={{ marginTop: space.s }}>{lesson.intro}</T>
      </View>
      <Card style={{ gap: space.m }}>
        {plan.map((p) => (
          <View key={p.icon} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name={p.icon} color="primary" />
            <T style={{ flex: 1 }} c="muted">
              <T w="600">{p.strong}</T>
              {p.rest}
            </T>
          </View>
        ))}
        <T v="small" c="faint">
          ca. {minutesFor(lesson)} Minuten
        </T>
      </Card>
    </View>
  );
}

// ---------- Neues Wort / neuer Satz ----------

function Present({ item, api }: { item: Item; api: Api }) {
  const autoplay = usePersian((s) => s.settings.autoplay);
  const [cue, setCue] = useState<CueState>(null);
  const prompt = usePrompt();

  // Vorsprechen, dann Pause zum Nachsprechen
  const listenRepeat = async () => {
    const t = api.token();
    const set = (c: CueState) => t === api.token() && setCue(c);
    set({ kind: 'listen' });
    const r = await say(item);
    if (t !== api.token()) return;
    if (r.missing) return set({ kind: 'missing' });
    if (!r.ok) return set(null);
    if (!usePersian.getState().settings.speakPause) return set(null);
    const ms = speakPauseMs(r.duration);
    set({ kind: 'speak', ms });
    await sleep(ms);
    set({ kind: 'done' });
  };

  useEffect(() => {
    api.setFoot({ kind: 'next' });
    if (autoplay) void listenRepeat();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useKeys({ Space: () => void listenRepeat(), r: () => void listenRepeat() });

  return (
    <View style={{ gap: space.l }} testID="fa-present">
      {prompt(item.kind === 'w' ? 'Neues Wort – hör zu und sprich nach' : 'Neuer Satz – hör zu und sprich nach')}
      <Phrase item={item} big={item.kind === 'w'} onPress={() => void listenRepeat()} testID="fa-phrase" />
      <T v="heading" w="400" c="muted">
        {item.de}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap', minHeight: 36 }}>
        <Cue cue={cue} />
        <Button label="Langsam" icon="slow" variant="soft" size="s" onPress={() => void say(item, { slow: true })} disabled={!audio.has(item.fa, item.voice)} testID="fa-slow" />
      </View>
      <ItemNotes note={item.note} formal={item.formal} fnote={item.fnote} spoken={item.t} />
      <FlagLink item={item} />
    </View>
  );
}

// ---------- Abfragen ----------

function Quiz({ step, api }: { step: Extract<Step, { type: 'quiz-meaning' | 'quiz-listen' }>; api: Api }) {
  const it = step.item;
  const listen = step.type === 'quiz-listen';
  const [picked, setPicked] = useState<number | null>(null);
  const prompt = usePrompt();
  const autoplay = usePersian((s) => s.settings.autoplay);

  useEffect(() => {
    if (listen || autoplay) void say(it);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (i: number) => {
    if (picked !== null) return;
    const ok = step.options[i].key === it.key;
    setPicked(i);
    if (!ok) api.wrong(step, it);
    api.scored(ok);
    feedback(ok ? 'ok' : 'wrong');
    void say(it);
    api.setFoot(ok ? { kind: 'ok' } : { kind: 'bad', title: 'Nicht ganz', body: <Solution item={it} extra={`heißt „${it.de}“`} /> });
  };
  const keys = Object.fromEntries(step.options.map((_, i) => [String(i + 1), () => choose(i)]));
  useKeys({ ...keys, Space: () => void say(it) });

  const markOf = (i: number): Mark => {
    if (picked === null) return undefined;
    if (step.options[i].key === it.key) return 'ok';
    return i === picked ? 'bad' : undefined;
  };

  return (
    <View style={{ gap: space.l }} testID={`fa-${step.type}`}>
      {prompt(listen ? 'Hör zu – was hörst du?' : 'Was bedeutet das?')}
      {listen ? (
        <View style={{ alignItems: 'center', gap: space.m, paddingVertical: space.s }}>
          <Speaker item={it} size="xl" testID="fa-listen" />
          <Button label="Langsam" icon="slow" variant="soft" size="s" onPress={() => void say(it, { slow: true })} />
        </View>
      ) : (
        <Phrase item={it} testID="fa-phrase" />
      )}
      <View style={{ gap: space.s }}>
        {step.options.map((o, i) => (
          <Option key={o.key} index={i} label={listen ? o.t : o.de} translit={listen} mark={markOf(i)} disabled={picked !== null} onPress={() => choose(i)} testID={`fa-opt-${i}`} />
        ))}
      </View>
    </View>
  );
}

// ---------- Zuordnen ----------

function Match({ step, api }: { step: Extract<Step, { type: 'match' }>; api: Api }) {
  const { phone } = useLayout();
  const [left] = useState(() => shuffle(step.pairs));
  const [right] = useState(() => shuffle(step.pairs));
  const [sel, setSel] = useState<{ side: 'l' | 'r'; key: string } | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<{ keys: string[]; mark: 'ok' | 'bad' } | null>(null);
  const errs = useRef(0);
  const prompt = usePrompt();
  const byKey = useMemo(() => new Map(step.pairs.map((w) => [w.key, w])), [step.pairs]);

  useEffect(() => api.setFoot({ kind: 'hidden' }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (side: 'l' | 'r', key: string) => {
    if (done.has(key) || flash) return;
    if (side === 'l') void say(byKey.get(key)!);
    if (!sel || sel.side === side) {
      setSel({ side, key });
      return;
    }
    if (sel.key === key) {
      const next = new Set(done).add(key);
      setSel(null);
      setFlash({ keys: [`l${key}`, `r${key}`], mark: 'ok' });
      setTimeout(() => {
        setFlash(null);
        setDone(next);
      }, 350);
      if (side === 'r') void say(byKey.get(key)!);
      if (next.size === step.pairs.length) {
        api.scored(errs.current === 0);
        feedback('ok');
        api.setFoot({ kind: 'ok', title: errs.current ? 'Alles zugeordnet!' : 'Perfekt!' });
      }
    } else {
      errs.current++;
      api.wrong(step, byKey.get(side === 'l' ? key : sel.key));
      feedback('wrong');
      setFlash({ keys: [`${sel.side}${sel.key}`, `${side}${key}`], mark: 'bad' });
      setSel(null);
      setTimeout(() => setFlash(null), 450);
    }
  };

  const markOf = (side: 'l' | 'r', key: string): Mark => {
    if (flash?.keys.includes(`${side}${key}`)) return flash.mark;
    if (done.has(key)) return 'done';
    if (sel?.side === side && sel.key === key) return 'sel';
    return undefined;
  };

  return (
    <View style={{ gap: space.l }} testID="fa-match">
      {prompt('Ordne zu: Tippe ein Wort an und dann seine Bedeutung.')}
      <View style={{ flexDirection: 'row', gap: phone ? space.s : space.m }}>
        <View style={{ flex: 1, gap: space.s }}>
          {left.map((w, i) => (
            <Option key={w.key} label={w.t} translit mark={markOf('l', w.key)} onPress={() => tap('l', w.key)} testID={`fa-match-l-${i}`} />
          ))}
        </View>
        <View style={{ flex: 1, gap: space.s }}>
          {right.map((w, i) => (
            <Option key={w.key} label={w.de} mark={markOf('r', w.key)} onPress={() => tap('r', w.key)} testID={`fa-match-r-${i}`} />
          ))}
        </View>
      </View>
    </View>
  );
}

// ---------- Lückentext ----------

function Cloze({ step, api }: { step: Extract<Step, { type: 'cloze' }>; api: Api }) {
  const { c } = useTheme();
  const it = step.item;
  const [bad, setBad] = useState<Set<number>>(new Set());
  const [right, setRight] = useState<number | null>(null);
  const prompt = usePrompt();

  useEffect(() => api.setFoot({ kind: 'hidden' }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (i: number) => {
    if (right !== null || bad.has(i)) return;
    if (norm(step.options[i]) !== norm(step.toks[step.gapIndex])) {
      if (bad.size === 0) api.wrong(step, it);
      setBad(new Set(bad).add(i));
      feedback('wrong');
      return;
    }
    setRight(i);
    api.scored(bad.size === 0);
    feedback('ok');
    void say(it);
    api.setFoot({ kind: 'ok', title: bad.size ? 'Jetzt stimmt’s!' : 'Richtig!', body: <Solution item={it} /> });
  };
  const keys = Object.fromEntries(step.options.map((_, i) => [String(i + 1), () => choose(i)]));
  useKeys(keys);

  return (
    <View style={{ gap: space.l }} testID="fa-cloze">
      {prompt('Ergänze den Satz')}
      <T v="heading" w="400" c="muted">
        {it.de}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 10, rowGap: space.s, paddingVertical: space.s }}>
        {step.toks.map((w, i) =>
          i === step.gapIndex ? (
            <View key={i} testID="fa-gap" style={{ minWidth: 76, paddingHorizontal: 8, borderBottomWidth: 3, borderColor: right !== null ? c.success : c.primary, backgroundColor: right !== null ? c.successSoft : c.primarySoft, borderTopLeftRadius: 6, borderTopRightRadius: 6 }}>
              <T v="title" c={right !== null ? 'success' : 'text'} center>
                {right !== null ? w : ' '}
              </T>
            </View>
          ) : (
            <T key={i} v="title">
              {w}
            </T>
          ),
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {step.options.map((o, i) => (
          <WordChip key={`${o}-${i}`} label={o} mark={right === i ? 'ok' : bad.has(i) ? 'bad' : undefined} disabled={right !== null || bad.has(i)} onPress={() => choose(i)} testID={`fa-chip-${i}`} />
        ))}
      </View>
    </View>
  );
}

// ---------- Satz bauen ----------

function Order({ step, api }: { step: Extract<Step, { type: 'order' }>; api: Api }) {
  const { c } = useTheme();
  const it = step.item;
  const [picked, setPicked] = useState<number[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const prompt = usePrompt();

  useEffect(() => api.setFoot({ kind: 'hidden' }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (i: number) => {
    if (result !== null) return;
    const next = picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i];
    setPicked(next);
    if (next.length !== step.toks.length) return;
    const ok = next.map((k) => norm(step.chips[k].t)).join(' ') === step.toks.map(norm).join(' ');
    setResult(ok);
    api.scored(ok);
    feedback(ok ? 'ok' : 'wrong');
    void say(it);
    if (ok) api.setFoot({ kind: 'ok', body: <Solution item={it} /> });
    else {
      api.wrong(step, it);
      api.setFoot({ kind: 'bad', title: 'Nicht ganz. Richtig ist:', body: <Solution item={it} /> });
    }
  };

  const pool = step.chips.map((ch, i) => ({ ...ch, i })).filter((ch) => !picked.includes(ch.i));
  const line = result === null ? c.border : result ? c.success : c.danger;
  return (
    <View style={{ gap: space.l }} testID="fa-order">
      {prompt('Bilde den Satz')}
      <T v="heading" w="400" c="muted">
        {it.de}
      </T>
      <View testID="fa-answer" style={{ minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, paddingBottom: space.s, borderBottomWidth: 2, borderBottomColor: line }}>
        {picked.map((i) => (
          <WordChip key={i} label={step.chips[i].t} mark={result === null ? undefined : result ? 'ok' : 'bad'} disabled={result !== null} onPress={() => toggle(i)} testID={`fa-picked-${i}`} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, minHeight: 48 }}>
        {pool.map((ch) => (
          <WordChip key={ch.i} label={ch.t} disabled={result !== null} onPress={() => toggle(ch.i)} testID={`fa-chip-${ch.i}`} />
        ))}
      </View>
    </View>
  );
}

// ---------- Tipp ----------

function TipView({ step, api }: { step: Extract<Step, { type: 'tip' }>; api: Api }) {
  useEffect(() => api.setFoot({ kind: 'next' }), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center' }} testID="fa-tip">
      <Card style={{ gap: space.m, padding: space.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="info" size={18} color="accent" />
          <T v="small" w="600" c="accent">
            Kurz erklärt
          </T>
        </View>
        <T v="title">{step.tip.title}</T>
        <T style={{ lineHeight: 25 }}>{step.tip.text}</T>
      </Card>
    </View>
  );
}

// ---------- Dialog ----------

/** Eine Zeile des Dialogs als Sprechblase: die anderen links, du rechts. */
function LineBubble({ line, who, pending, hidden, ghost, showDe = true, onReveal }: { line: Line; who: string; pending?: boolean; hidden?: boolean; ghost?: boolean; showDe?: boolean; onReveal?: () => void }) {
  const { c } = useTheme();
  const me = line.mine;
  return (
    <View testID={`fa-line-${line.idx}`} style={{ flexDirection: me ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: space.s, maxWidth: '92%', alignSelf: me ? 'flex-end' : 'flex-start', opacity: pending ? 0.25 : 1 }}>
      {ghost ? null : (
        <View style={{ paddingTop: 4 }}>
          <Speaker item={line} size="s" id={`line-${line.idx}`} onPress={hidden ? undefined : () => void say(line, { id: `line-${line.idx}` })} />
        </View>
      )}
      <View
        style={{
          flexShrink: 1,
          backgroundColor: ghost ? 'transparent' : me ? c.primarySoft : c.surface,
          borderRadius: radius.l,
          borderTopLeftRadius: me ? radius.l : 6,
          borderTopRightRadius: me ? 6 : radius.l,
          borderWidth: ghost ? 2 : 0,
          borderStyle: ghost ? 'dashed' : 'solid',
          borderColor: c.primary,
          paddingHorizontal: space.m,
          paddingVertical: 10,
          gap: 2,
          minWidth: ghost ? 160 : undefined,
        }}>
        <T v="caption" w="700" c={me ? 'primary' : 'muted'}>
          {who}
        </T>
        {ghost ? null : hidden ? (
          <Pressable onPress={onReveal} accessibilityRole="button" accessibilityLabel="Aufdecken" style={{ height: 26, borderRadius: 6, backgroundColor: c.surfaceAlt, marginVertical: 2, minWidth: 140, justifyContent: 'center', paddingHorizontal: space.s }}>
            <T v="caption" c="faint">
              Erst sprechen, dann aufdecken
            </T>
          </Pressable>
        ) : (
          <T v="heading" w="700">
            {line.t}
          </T>
        )}
        {showDe ? (
          <T v="small" c="muted">
            {line.de}
          </T>
        ) : null}
        {line.note && !ghost && !hidden ? (
          <T v="small" c="accent">
            {line.note}
          </T>
        ) : null}
      </View>
    </View>
  );
}

function DialogListen({ lines, api }: { lines: Line[]; api: Api }) {
  const d = api.lesson.dialog;
  const [shown, setShown] = useState(0);
  const [showDe, setShowDe] = useState(true);
  const run = useRef(0);

  const playAll = async () => {
    const my = ++run.current;
    const t = api.token();
    const alive = () => my === run.current && t === api.token();
    setShown(0);
    for (const l of lines) {
      if (!alive()) return;
      setShown(l.idx + 1);
      const r = await say(l, { id: `line-${l.idx}` });
      if (!alive()) return;
      if (!r.ok) await sleep(1300);
      await sleep(300);
    }
  };

  useEffect(() => {
    api.setFoot({ kind: 'next' });
    void playAll();
    return () => {
      run.current++;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ gap: space.m }} testID="fa-dialog-listen">
      <View style={{ gap: 4 }}>
        <T v="small" w="600" c="muted">
          Abschlussdialog
        </T>
        <T v="title">{d.title}</T>
        <T v="small" c="muted">
          Hör zu und lies mit. Tippe auf den Lautsprecher, um eine Zeile zu wiederholen.
        </T>
      </View>
      <View style={{ gap: space.m, paddingVertical: space.s }}>
        {lines.map((l) => (
          <LineBubble key={l.idx} line={l} who={d.names[l.s]} pending={l.idx >= shown} showDe={showDe} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
        <Button label="Nochmal ganz" icon="refresh" variant="soft" size="s" onPress={() => void playAll()} testID="fa-dialog-again" />
        <Button label={showDe ? 'Übersetzung ausblenden' : 'Übersetzung zeigen'} variant="soft" size="s" onPress={() => setShowDe((v) => !v)} testID="fa-dialog-de" />
      </View>
    </View>
  );
}

function roleHint(name: string): string {
  const m = /\(([^)]+)\)/.exec(name);
  if (m) return `Du bist ${m[1]}.`;
  return name === 'Du' ? '' : `Du bist ${name}.`;
}

function DialogRole({ step, api }: { step: Extract<Step, { type: 'dialog-role' }>; api: Api }) {
  const d = api.lesson.dialog;
  const [shown, setShown] = useState<{ line: Line; ghost: boolean }[]>([]);
  const [options, setOptions] = useState<{ list: Line[]; correct: Line; bad: Set<number> } | null>(null);
  const [cue, setCue] = useState<CueState>(null);
  const answer = useRef<(() => void) | null>(null);
  const erred = useRef(false);
  const prompt = usePrompt();

  useEffect(() => {
    const t = api.token();
    const alive = () => t === api.token();
    api.setFoot({ kind: 'hidden' });
    void (async () => {
      for (const r of step.role) {
        if (!alive()) return;
        const l = r.line;
        if (!l.mine) {
          setShown((s) => [...s, { line: l, ghost: false }]);
          api.scrollToEnd();
          const res = await say(l, { id: `line-${l.idx}` });
          if (!alive()) return;
          if (!res.ok) await sleep(1200);
          continue;
        }
        // deine Zeile: erst wählen, dann hören und nachsprechen
        setShown((s) => [...s, { line: l, ghost: true }]);
        setOptions({ list: r.options ?? [l], correct: l, bad: new Set() });
        api.scrollToEnd();
        await new Promise<void>((resolve) => {
          answer.current = resolve;
        });
        if (!alive()) return;
        setOptions(null);
        setShown((s) => s.map((x) => (x.line === l ? { ...x, ghost: false } : x)));
        const res = await say(l, { id: `line-${l.idx}` });
        if (!alive()) return;
        if (res.ok && usePersian.getState().settings.speakPause) {
          const ms = speakPauseMs(res.duration, 600);
          setCue({ kind: 'speak', ms });
          await sleep(ms);
          setCue(null);
        } else await sleep(400);
      }
      if (!alive()) return;
      api.scored(!erred.current);
      feedback('ok');
      api.setFoot({ kind: 'ok', title: erred.current ? 'Dialog geschafft!' : 'Fehlerfrei!' });
    })();
    return () => {
      answer.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (i: number) => {
    if (!options || options.bad.has(i)) return;
    if (options.list[i] !== options.correct) {
      erred.current = true;
      feedback('wrong');
      setOptions({ ...options, bad: new Set(options.bad).add(i) });
      return;
    }
    answer.current?.();
  };
  const keys = Object.fromEntries((options?.list ?? []).map((_, i) => [String(i + 1), () => choose(i)]));
  useKeys(keys);

  return (
    <View style={{ gap: space.m }} testID="fa-dialog-role">
      {prompt(['Jetzt bist du dran.', roleHint(d.names[d.learner]), 'Wähle deinen Satz und sprich ihn laut mit.'].filter(Boolean).join(' '))}
      <View style={{ gap: space.m, paddingVertical: space.s }}>
        {shown.map(({ line, ghost }) => (
          <LineBubble key={line.idx} line={line} who={d.names[line.s]} ghost={ghost} />
        ))}
      </View>
      {cue ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Cue cue={cue} />
        </View>
      ) : null}
      {options ? (
        <View style={{ gap: space.s }}>
          {options.list.map((o, i) => (
            <Option key={`${o.key}-${i}`} index={i} label={o.t} translit mark={options.bad.has(i) ? 'bad' : undefined} disabled={options.bad.has(i)} onPress={() => choose(i)} testID={`fa-role-${i}`} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function DialogSpeak({ lines, api }: { lines: Line[]; api: Api }) {
  const d = api.lesson.dialog;
  const [count, setCount] = useState(0);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const reveal = useRef<(() => void) | null>(null);
  const prompt = usePrompt();

  useEffect(() => {
    const t = api.token();
    const alive = () => t === api.token();
    api.setFoot({ kind: 'next', label: 'Überspringen' });
    void (async () => {
      for (const l of lines) {
        if (!alive()) return;
        if (l.mine) setHidden((h) => new Set(h).add(l.idx));
        setCount(l.idx + 1);
        api.scrollToEnd();
        if (l.mine) {
          await new Promise<void>((resolve) => {
            reveal.current = resolve;
          });
          if (!alive()) return;
          reveal.current = null;
          setHidden((h) => {
            const n = new Set(h);
            n.delete(l.idx);
            return n;
          });
        }
        const r = await say(l, { id: `line-${l.idx}` });
        if (!alive()) return;
        if (!r.ok) await sleep(1200);
        await sleep(300);
      }
      if (alive()) api.setFoot({ kind: 'next' });
    })();
    return () => {
      reveal.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = hidden.size > 0;
  useKeys({ Space: waiting ? () => reveal.current?.() : undefined });

  return (
    <View style={{ gap: space.m }} testID="fa-dialog-speak">
      {prompt('Rollenspiel ohne Hilfe: Sag deinen Satz laut auf Persisch, bevor du aufdeckst.')}
      <View style={{ gap: space.m, paddingVertical: space.s }}>
        {lines.slice(0, count).map((l) => (
          <LineBubble key={l.idx} line={l} who={d.names[l.s]} hidden={hidden.has(l.idx)} onReveal={() => reveal.current?.()} />
        ))}
      </View>
      {waiting ? <Button label="Aufdecken" icon="eye" variant="outline" wide onPress={() => reveal.current?.()} testID="fa-reveal" /> : null}
    </View>
  );
}

// ---------- Abschluss ----------

function Summary({ api, weak, score, started }: { api: Api; weak: Set<string>; score: { graded: number; correct: number }; started: number }) {
  const { lesson } = api;
  const { phone } = useLayout();
  // Ergebnis einmal festhalten (rein rechnen), gespeichert wird im Effekt
  const [result] = useState(() => {
    const { words, sentences } = lessonItems(lesson);
    const keys = [...words, ...sentences].map((x) => x.key);
    const cards = usePersian.getState().progress.cards;
    const fresh = keys.filter((k) => !cards[k]).length;
    return {
      keys,
      mins: Math.max(1, Math.round((Date.now() - started) / 60000)),
      pct: score.graded ? Math.round((score.correct / score.graded) * 100) : 100,
      added: fresh || words.length,
    };
  });
  const { pct, added, mins } = result;
  const saved = useRef(false);
  const n = lessonNo(lesson);
  const nextLesson = LESSONS[n];

  useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    completeLesson(lesson.id, result.keys, weak, pct, mins);
    feedback('done');
    api.setFoot({
      kind: 'custom',
      node: (
        <View style={{ gap: space.s }}>
          {nextLesson ? <Button label={`Weiter zu Lektion ${n + 1}`} wide size="l" onPress={() => router.replace(`/persisch/lektion?id=${nextLesson.id}`)} testID="fa-next-lesson" /> : null}
          <Button label="Zur Übersicht" variant={nextLesson ? 'ghost' : 'primary'} wide size="l" onPress={() => goBack('/persisch')} testID="fa-overview" />
        </View>
      ),
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = [
    { value: `${pct} %`, label: 'richtig' },
    { value: String(added), label: 'Wörter & Sätze' },
    { value: String(mins), label: mins === 1 ? 'Minute' : 'Minuten' },
  ];
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center', gap: space.xl }} testID="fa-summary">
      <View style={{ alignItems: 'center', gap: space.m }}>
        <Cheer size={phone ? 100 : 120} />
        <T v="display" center>
          Lektion geschafft!
        </T>
        <T c="muted" center>
          {lesson.title} · {lesson.subtitle}
        </T>
      </View>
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
      <T v="small" c="muted" center>
        {weak.size ? 'Was noch wackelt, kommt gleich in der Wiederholung dran.' : 'Die neuen Wörter wiederholst du ab morgen.'}
      </T>
    </View>
  );
}
