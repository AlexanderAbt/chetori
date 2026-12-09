/**
 * Text-Leser. Zwei Wege: „Erst hören“ (Text verdeckt, dann Fragen) oder „Lesen“ (Mitlesen mit
 * Markierung, Wörter antippen, Übersetzung je Zeile). Danach die Fragen: erst die grobe, dann die
 * Detailfragen, mit Verweis auf die Textstelle bei Fehlern. Zum Schluss wird der Text als gehört
 * vermerkt (wiederholtes Hören an 2 bis 3 Tagen).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import { TEXT_BY_ID } from '@/src/content/pack';
import type { PackedLine, PackedText } from '@/src/content/types';
import { textCoverage } from '@/src/core/reading';
import { feedback } from '@/src/services/feedback';
import { useKnown, useStudyTimer, useToday } from '@/src/state/hooks';
import { markText, useApp } from '@/src/state/store';
import { Button, Card, Chip, Icon, IconButton, Note, ProgressBar, Row, Screen, Stat, T, goBack, radius, space, useKeys, useTheme, type ColorName } from '@/src/ui';
import { TokenText, WordSheet, type TappedWord } from '../common/Tokens';
import { answerLine, sectionsOf, speakersOf } from './logic';
import { lineVoices, usePlayer, useVoices, type Player } from './player';
import { NotFound, SCROLL_BODY_SCREEN, ScrollBody, TextMeta, UnlockHint } from './shared';

type Phase = 'start' | 'listen' | 'read' | 'questions' | 'done';

const SPEAKER_COLORS: ColorName[] = ['primary', 'accent', 'info', 'warn'];

export function TextScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  useStudyTimer('listen');
  const text = id ? TEXT_BY_ID.get(id) : undefined;
  if (!text) return <NotFound title="Text" fallback="/hoeren" />;
  return <Reader key={text.id} text={text} />;
}

function Reader({ text }: { text: PackedText }) {
  const known = useKnown();
  const progress = useApp((s) => s.texts.get(text.id));
  const day = useToday();
  const voices = useVoices();
  const cov = useMemo(() => textCoverage(text, known), [text, known]);
  const speakers = useMemo(() => speakersOf(text.lines), [text]);
  const frLines = useMemo(() => text.lines.map((l) => l.fr), [text]);
  const voiceIds = useMemo(() => lineVoices(text.lines, voices), [text, voices]);
  const questions = useMemo(() => [...text.questions].sort((a, b) => Number(a.kind !== 'global') - Number(b.kind !== 'global')), [text]);
  const refs = useMemo(() => questions.map((q) => answerLine(q, text.lines)), [questions, text]);

  const [phase, setPhase] = useState<Phase>('start');
  const [heard, setHeard] = useState(false);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [qi, setQi] = useState(0);
  const [finished, setFinished] = useState(false);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [tapped, setTapped] = useState<TappedWord | null>(null);
  const [allDe, setAllDe] = useState(false);
  const [deOpen, setDeOpen] = useState<Set<number>>(new Set());

  const player = usePlayer(frLines, voiceIds, () => {
    setHeard(true);
    markText(text.id);
  });

  // Mitlesen: die laufende Zeile bleibt im Blick
  const scroll = useRef<ScrollViewInstance>(null);
  const linesTop = useRef(0);
  const sectionTop = useRef<number[]>([]);
  const lineY = useRef<number[]>([]);
  const sections = useMemo(() => (text.long ? sectionsOf(text.lines) : [text.lines.map((_, i) => i)]), [text]);
  const sectionOf = useMemo(() => {
    const out: number[] = [];
    sections.forEach((sec, k) => sec.forEach((i) => (out[i] = k)));
    return out;
  }, [sections]);
  const scrollToLine = (i: number) => {
    const y = lineY.current[i];
    if (y === undefined) return;
    const top = linesTop.current + (text.long ? (sectionTop.current[sectionOf[i]] ?? 0) : 0);
    scroll.current?.scrollTo({ y: Math.max(0, top + y - 120), animated: true });
  };
  const following = phase === 'read' && player.status === 'playing' && !player.single;
  useEffect(() => {
    if (following && player.line >= 0) scrollToLine(player.line);
    // nur bei Zeilenwechsel
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following, player.line]);

  const lastDay = progress?.days.length ? Math.max(...progress.days) : null;
  const repeat = !!progress?.days.length && lastDay !== day;
  const correct = answers.filter((a, i) => a === questions[i].correct).length;

  const showLine = (index: number) => {
    setPhase('read');
    setMarked((m) => new Set(m).add(index));
    setTimeout(() => scrollToLine(index), 150);
  };

  const toQuestions = () => {
    player.stop();
    setPhase('questions');
  };

  const finish = () => {
    player.stop();
    markText(text.id, { questionsCorrect: correct, questionsTotal: questions.length });
    feedback('done');
    setFinished(true);
    setPhase('done');
  };

  const header = { back: true, title: text.title, onBack: () => goBack('/hoeren') };

  // ---------- Start ----------
  if (phase === 'start') {
    return (
      <Screen {...header}>
        <TextMeta text={text} cov={cov} />
        <View style={{ gap: 2 }}>
          <T v="title" testID="text-title">
            {text.title}
          </T>
          <T c="muted">{text.titleDe}</T>
        </View>
        {cov.status === 'gesperrt' ? (
          <Note tone="warn" icon="lock" title="Noch etwas schwer">
            <T v="small">Du kennst {Math.floor(cov.share * 100)} % der Wörter. Leicht wird es ab 95 %.</T>
            <UnlockHint cov={cov} testID="text-learn" compact />
          </Note>
        ) : null}
        {repeat ? (
          <Note tone="info" icon="refresh" title={`Zum ${(progress?.days.length ?? 0) + 1}. Mal`}>
            Denselben Text an 2 bis 3 Tagen hören macht dich flüssiger. Beim zweiten Mal verstehst du meist schon mehr.
          </Note>
        ) : null}
        <Card onPress={() => setPhase('listen')} testID="text-mode-listen">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="headphones" color="primary" size={28} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="heading">Erst hören</T>
              <T v="small" c="muted">
                Text verdeckt. Hör zu, dann beantworte die Fragen. So wie in der Prüfung.
              </T>
            </View>
            <Icon name="forward" color="faint" size={18} />
          </View>
        </Card>
        <Card onPress={() => setPhase('read')} testID="text-mode-read">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Icon name="book" color="primary" size={28} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="heading">Lesen</T>
              <T v="small" c="muted">
                Mit Text und Mitlesen. Wörter antippen, jede Zeile einzeln anhören, Übersetzung bei Bedarf.
              </T>
            </View>
            <Icon name="forward" color="faint" size={18} />
          </View>
        </Card>
        {progress?.questionsTotal ? (
          <T v="small" c="muted" testID="text-last">
            Zuletzt {progress.questionsCorrect ?? 0} von {progress.questionsTotal} Fragen richtig · an {progress.days.length} {progress.days.length === 1 ? 'Tag' : 'Tagen'} gehört
          </T>
        ) : null}
      </Screen>
    );
  }

  // ---------- Erst hören ----------
  if (phase === 'listen') {
    return (
      <Screen
        {...header}
        footer={
          <>
            <PlayerBar player={player} count={text.lines.length} toggle={false} />
            <Button label="Zu den Fragen" wide variant={heard ? 'primary' : 'outline'} onPress={toQuestions} testID="text-to-questions" />
          </>
        }>
        <Card tone="surfaceAlt" style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.m }}>
          <Icon name="headphones" size={40} color="primary" />
          <T v="heading" center>
            {player.status === 'playing' ? `Satz ${player.line + 1} von ${text.lines.length}` : heard ? 'Einmal ganz gehört' : 'Hör zuerst nur zu'}
          </T>
          <T c="muted" center>
            Achte auf die Frage: „{questions[0].q}“
          </T>
          {speakers.length ? (
            <T v="small" c="muted" center>
              Es sprechen: {speakers.join(', ')}
            </T>
          ) : null}
          <IconButton
            name={player.status === 'playing' ? 'pause' : 'play'}
            label={player.status === 'playing' ? 'Pause' : 'Abspielen'}
            size={72}
            bg="primary"
            color="onPrimary"
            onPress={() => (player.status === 'playing' ? player.pause() : player.playAll())}
            testID="listen-play"
          />
        </Card>
        {heard ? (
          <Note tone="success" icon="check">
            Weiter zu den Fragen, oder hör noch einmal zu.
          </Note>
        ) : null}
        <Button label="Text zeigen" icon="eye" variant="ghost" onPress={() => setPhase('read')} testID="text-show" />
        <TextKeys player={player} />
      </Screen>
    );
  }

  // ---------- Fragen ----------
  if (phase === 'questions') {
    const q = questions[qi];
    const chosen = answers[qi];
    const ref = refs[qi];
    const choose = (k: number) => {
      if (chosen !== null) return;
      setAnswers((a) => a.map((v, i) => (i === qi ? k : v)));
      feedback(k === q.correct ? 'ok' : 'wrong');
      if (k !== q.correct && ref >= 0) setMarked((m) => new Set(m).add(ref));
    };
    const next = () => (qi + 1 < questions.length ? setQi(qi + 1) : finish());
    return (
      <Screen
        {...header}
        footer={
          chosen !== null ? (
            <Button label={qi + 1 < questions.length ? 'Weiter' : 'Ergebnis'} wide size="l" onPress={next} testID="question-next" />
          ) : (
            <Button
              label={player.status === 'playing' && !player.single ? 'Pause' : 'Noch einmal hören'}
              icon={player.status === 'playing' && !player.single ? 'pause' : 'headphones'}
              variant="outline"
              wide
              onPress={() => (player.status === 'playing' && !player.single ? player.pause() : player.playAll())}
              testID="question-listen"
            />
          )
        }>
        <QuestionKeys count={q.options.length} onChoose={choose} onNext={chosen !== null ? next : undefined} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Chip label={q.kind === 'global' ? 'Grobe Frage' : 'Detailfrage'} tone={q.kind === 'global' ? 'primary' : 'info'} />
          <T v="small" c="muted" style={{ flex: 1, textAlign: 'right' }} testID="question-count">
            Frage {qi + 1} von {questions.length}
          </T>
        </View>
        <ProgressBar value={(qi + (chosen !== null ? 1 : 0)) / questions.length} />
        <T v="heading" testID="question-text">
          {q.q}
        </T>
        <View style={{ gap: space.s }}>
          {q.options.map((o, k) => (
            <Option key={k} label={o} index={k} state={chosen === null ? 'open' : k === q.correct ? 'right' : k === chosen ? 'wrong' : 'off'} onPress={() => choose(k)} />
          ))}
        </View>
        {chosen !== null ? (
          chosen === q.correct ? (
            <Note tone="success" icon="check" title="Richtig" />
          ) : (
            <Note tone="danger" title="Nicht ganz">
              <T v="small" testID="question-feedback">
                Richtig ist: „{q.options[q.correct]}“.{ref < 0 ? ' Hör den Text noch einmal im Ganzen.' : ''}
              </T>
              {ref >= 0 ? <LineRef line={text.lines[ref]} index={ref} player={player} onShow={() => showLine(ref)} /> : null}
            </Note>
          )
        ) : null}
      </Screen>
    );
  }

  // ---------- Ergebnis ----------
  if (phase === 'done') {
    const all = correct === questions.length;
    const days = progress?.days.length ?? 1;
    return (
      <Screen {...header} footer={<Button label="Fertig" wide size="l" onPress={() => goBack('/hoeren')} testID="text-done" />}>
        <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
          <T v="display" center testID="text-result">
            {correct} von {questions.length}
          </T>
          <T c="muted" center>
            {all
              ? 'Alles verstanden.'
              : correct * 2 >= questions.length
                ? 'Gut verstanden. Die markierten Stellen kannst du im Text nachlesen.'
                : 'Hör den Text morgen noch einmal. Beim zweiten Mal verstehst du mehr.'}
          </T>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={`${Math.round((correct / questions.length) * 100)} %`} label="Fragen richtig" tone={all ? 'success' : 'primary'} />
          <Stat value={days} label={days === 1 ? 'Tag gehört' : 'Tage gehört'} />
          <Stat value={`${Math.floor(cov.share * 100)} %`} label="Wörter bekannt" />
        </View>
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          <Row icon="book" title="Text lesen" sub={marked.size ? 'Die Stellen zu deinen Fehlern sind markiert' : 'Mit Übersetzung und Wörtern zum Antippen'} onPress={() => setPhase('read')} testID="done-read" />
          <Row icon="keyboard" title="Diktat zu diesem Text" sub="Sätze hören und aufschreiben" onPress={() => router.push(`/diktat?id=${text.id}` as never)} testID="done-dictation" />
          <Row icon="mic" title="Nachsprechen" sub="Satz für Satz hören und mitsprechen" onPress={() => router.push(`/nachsprechen?id=${text.id}` as never)} testID="done-shadow" />
          <Row
            icon="refresh"
            title="Morgen noch einmal hören"
            sub={days >= 3 ? 'Du hast den Text an 3 Tagen gehört. Er ist jetzt dein Text.' : 'Der Text steht morgen oben in „Hören & Lesen“. Wiederholtes Hören an 2 bis 3 Tagen macht flüssiger.'}
            right={<Icon name="check" color="success" />}
            last
          />
        </Card>
      </Screen>
    );
  }

  // ---------- Lesen ----------
  const toggleDe = (i: number) => {
    if (allDe) {
      // aus „alle“ wird „alle außer dieser“
      setAllDe(false);
      setDeOpen(new Set(text.lines.map((_, k) => k).filter((k) => k !== i)));
      return;
    }
    setDeOpen((open) => {
      const next = new Set(open);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };
  const renderLine = (i: number) => (
    <LineRow
      key={i}
      line={text.lines[i]}
      index={i}
      big={!!text.long}
      speaker={text.lines[i].who ? speakers.indexOf(text.lines[i].who!) : -1}
      active={player.line === i && player.status !== 'idle'}
      marked={marked.has(i)}
      showDe={allDe || deOpen.has(i)}
      known={known}
      onWord={setTapped}
      onPlay={() => player.playLine(i)}
      onToggleDe={() => toggleDe(i)}
      onLayout={(y) => {
        lineY.current[i] = y;
      }}
    />
  );
  return (
    <Screen
      {...header}
      fixed
      contentStyle={SCROLL_BODY_SCREEN}
      footer={
        <>
          <PlayerBar player={player} count={text.lines.length} />
          {finished ? (
            <Button label="Fertig" wide onPress={() => goBack('/hoeren')} testID="text-done" />
          ) : (
            <Button label="Zu den Fragen" wide onPress={toQuestions} testID="text-to-questions" />
          )}
        </>
      }>
      <ScrollBody ref={scroll}>
        <TextKeys player={player} />
        <TextMeta text={text} cov={cov} />
        <View style={{ gap: 2 }}>
          <T v="title">{text.title}</T>
          <T c="muted">{text.titleDe}</T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
          <Chip
            label="Übersetzung"
            icon={allDe ? 'check' : undefined}
            active={allDe}
            onPress={() => {
              setAllDe(!allDe);
              setDeOpen(new Set());
            }}
            testID="text-de-all"
          />
          <T v="caption" c="muted" style={{ flex: 1, minWidth: 180 }}>
            Gepunktet: Wörter, die du noch nicht kennst. Antippen zeigt die Übersetzung.
          </T>
        </View>
        <View
          style={{ gap: text.long ? space.xl : space.xs }}
          onLayout={(e) => {
            linesTop.current = e.nativeEvent.layout.y;
          }}>
          {text.long
            ? sections.map((sec, k) => (
                <View
                  key={k}
                  style={{ gap: space.xs }}
                  onLayout={(e) => {
                    sectionTop.current[k] = e.nativeEvent.layout.y;
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                    <T v="caption" c="muted" w="600" style={{ flex: 1 }}>
                      ABSCHNITT {k + 1} VON {sections.length}
                    </T>
                    <Button label="Ab hier anhören" icon="play" size="s" variant="ghost" onPress={() => player.playAll(sec[0])} testID={`section-play-${k}`} />
                  </View>
                  {sec.map(renderLine)}
                </View>
              ))
            : text.lines.map((_, i) => renderLine(i))}
        </View>
      </ScrollBody>
      <WordSheet word={tapped} onClose={() => setTapped(null)} />
    </Screen>
  );
}

function LineRow({
  line,
  index,
  big,
  speaker,
  active,
  marked,
  showDe,
  known,
  onWord,
  onPlay,
  onToggleDe,
  onLayout,
}: {
  line: PackedLine;
  index: number;
  big: boolean;
  speaker: number;
  active: boolean;
  marked: boolean;
  showDe: boolean;
  known: ReadonlySet<string>;
  onWord: (w: TappedWord) => void;
  onPlay: () => void;
  onToggleDe: () => void;
  onLayout: (y: number) => void;
}) {
  const { c } = useTheme();
  const tone = speaker >= 0 ? SPEAKER_COLORS[speaker % SPEAKER_COLORS.length] : null;
  return (
    <View
      testID={`line-${index}`}
      onLayout={(e) => onLayout(e.nativeEvent.layout.y)}
      style={{
        flexDirection: 'row',
        gap: space.s,
        paddingVertical: space.s,
        paddingLeft: space.s,
        borderRadius: radius.m,
        backgroundColor: active ? c.primarySoft : marked ? c.warnSoft : 'transparent',
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        {line.who ? (
          <T v="caption" w="700" c={tone ?? 'muted'}>
            {line.who}
          </T>
        ) : null}
        {big ? (
          <TokenText pieces={line.tok} known={known} onWord={onWord} context={{ fr: line.fr, de: line.de }} active={active} size={{ fontSize: 19, lineHeight: 30 }} />
        ) : (
          <TokenText pieces={line.tok} known={known} onWord={onWord} context={{ fr: line.fr, de: line.de }} active={active} />
        )}
        {showDe ? (
          <T v="small" c="muted" testID={`line-de-text-${index}`}>
            {line.de}
          </T>
        ) : null}
      </View>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <IconButton name="speaker" size={36} label="Zeile anhören" color={active ? 'primary' : 'muted'} onPress={onPlay} testID={`line-play-${index}`} />
        <Pressable accessibilityRole="button" accessibilityLabel="Übersetzung" onPress={onToggleDe} hitSlop={6} testID={`line-de-${index}`} style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.s, backgroundColor: showDe ? c.primarySoft : 'transparent' }}>
          <T v="caption" w="700" c={showDe ? 'primary' : 'faint'}>
            DE
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** Abspielleiste: alles abspielen, Pause, Stopp, Tempo. Ohne `toggle`, wenn der Bildschirm einen eigenen großen Knopf hat. */
function PlayerBar({ player, count, toggle = true }: { player: Player; count: number; toggle?: boolean }) {
  const playing = player.status === 'playing' && !player.single;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {toggle ? (
        <IconButton
          name={playing ? 'pause' : 'play'}
          label={playing ? 'Pause' : player.status === 'paused' ? 'Weiter abspielen' : 'Alles abspielen'}
          size={48}
          bg="primary"
          color="onPrimary"
          onPress={() => (playing ? player.pause() : player.playAll())}
          testID="player-toggle"
        />
      ) : null}
      <IconButton name="stop" label="Stopp" disabled={player.status === 'idle'} onPress={player.stop} testID="player-stop" />
      <View style={{ flex: 1, gap: 4 }}>
        <T v="small" w="600" numberOfLines={1} testID="player-state">
          {player.status === 'idle' ? (toggle ? 'Alles abspielen' : `${count} Zeilen`) : player.single ? `Zeile ${player.line + 1}` : `${player.status === 'paused' ? 'Pause bei ' : ''}Zeile ${player.line + 1} von ${count}`}
        </T>
        <ProgressBar value={player.line < 0 ? 0 : (player.line + 1) / count} height={4} />
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <Chip label="0,75×" active={player.rate === 0.75} onPress={() => player.setRate(0.75)} testID="player-rate-075" />
        <Chip label="1×" active={player.rate === 1} onPress={() => player.setRate(1)} testID="player-rate-1" />
      </View>
    </View>
  );
}

/** Leertaste: abspielen und anhalten (im Browser). */
function TextKeys({ player }: { player: Player }) {
  useKeys({ Space: () => (player.status === 'playing' && !player.single ? player.pause() : player.playAll()) });
  return null;
}

function QuestionKeys({ count, onChoose, onNext }: { count: number; onChoose: (k: number) => void; onNext?: () => void }) {
  useKeys({
    '1': () => onChoose(0),
    '2': () => onChoose(1),
    '3': count > 2 ? () => onChoose(2) : undefined,
    Enter: onNext,
  });
  return null;
}

function Option({ label, index, state, onPress }: { label: string; index: number; state: 'open' | 'right' | 'wrong' | 'off'; onPress: () => void }) {
  const { c } = useTheme();
  const border = state === 'right' ? c.success : state === 'wrong' ? c.danger : c.border;
  const bg = state === 'right' ? c.successSoft : state === 'wrong' ? c.dangerSoft : c.surface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: state !== 'open' }}
      onPress={state === 'open' ? onPress : undefined}
      testID={`option-${index}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        padding: space.m,
        borderRadius: radius.m,
        borderWidth: state === 'right' || state === 'wrong' ? 2 : 1,
        borderColor: border,
        backgroundColor: bg,
        opacity: state === 'off' ? 0.6 : pressed ? 0.8 : 1,
      })}>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}>
        <T v="caption" w="700" c="muted">
          {index + 1}
        </T>
      </View>
      <T style={{ flex: 1 }}>{label}</T>
      {state === 'right' ? <Icon name="check" color="success" /> : state === 'wrong' ? <Icon name="close" color="danger" /> : null}
    </Pressable>
  );
}

/** Verweis auf die Textstelle: Zeile mit Sprecher, Übersetzung, anhören und im Text zeigen. */
function LineRef({ line, index, player, onShow }: { line: PackedLine; index: number; player: Player; onShow: () => void }) {
  return (
    <View style={{ gap: space.xs, marginTop: space.xs }} testID="question-ref">
      <T v="caption" c="muted" w="600">
        HIER STEHT ES (ZEILE {index + 1})
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="small" w="600">
            {line.who ? `${line.who}: ` : ''}
            {line.fr}
          </T>
          <T v="small" c="muted">
            {line.de}
          </T>
        </View>
        <IconButton name="speaker" size={36} label="Stelle anhören" color="primary" onPress={() => player.playLine(index)} testID="question-ref-play" />
      </View>
      <Button label="Im Text zeigen" icon="eye" size="s" variant="ghost" onPress={onShow} testID="question-ref-show" />
    </View>
  );
}
