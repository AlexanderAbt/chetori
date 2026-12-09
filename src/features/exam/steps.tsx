/**
 * Die Teile der Probeprüfung: Hören, Lesen, Schreiben, Sprechen. Jede Ansicht zeigt eine Aufnahme,
 * einen Text oder eine Aufgabe; die Antworten hält der Ablauf (ExamScreen).
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { Exam } from '@/src/content/schema';
import { EXAM_PARTS, prepSeconds, wordCount, type ExamPart } from '@/src/core/exam';
import { useListen } from '@/src/services/listen';
import { speakLines, type VoiceInfo } from '@/src/services/speech';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Field, Icon, Note, ProgressBar, T, radius, space, useTheme } from '@/src/ui';
import { PART_LABEL, clock, duration } from './format';

/** höchstens so oft abspielbar, wie in der echten Prüfung */
export const MAX_PLAYS = 2;

type Question = Exam['listening'][number]['questions'][number];
type Recording = Exam['listening'][number];

/* ------------------------------------------------------------------ Kleinteile */

/** Vier Balken für die vier Teile, darunter die Namen; der aktuelle Teil ist hervorgehoben. */
export function PartProgress({ done, current }: { done: Record<ExamPart, number>; current: ExamPart | null }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s }} testID="exam-progress">
      {EXAM_PARTS.map((p) => (
        <View key={p} style={{ flex: 1, gap: 4 }}>
          <ProgressBar value={done[p]} height={6} color={done[p] >= 1 ? 'success' : 'primary'} />
          <T v="caption" c={p === current ? 'text' : 'muted'} w={p === current ? '600' : undefined} numberOfLines={1}>
            {PART_LABEL[p]}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Kopf eines Schritts: „Teil 1 · Hören“ und „Aufnahme 2 von 4“. */
export function StepHead({ part, label }: { part: ExamPart; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
      <Chip label={`Teil ${EXAM_PARTS.indexOf(part) + 1} · ${PART_LABEL[part]}`} tone="primary" />
      <T v="small" c="muted" testID="exam-step-label">
        {label}
      </T>
    </View>
  );
}

export function Bullets({ items }: { items: readonly string[] }) {
  return (
    <View style={{ gap: 4 }}>
      {items.map((item, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.s }}>
          <T v="small" c="muted">
            •
          </T>
          <T v="small" style={{ flex: 1 }}>
            {item}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Eine von drei Antworten zum Antippen. */
function Option({ letter, label, selected, onPress, testID }: { letter: string; label: string; selected: boolean; onPress: () => void; testID: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      role="radio"
      aria-checked={selected}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        padding: space.m,
        minHeight: 48,
        borderRadius: radius.m,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primarySoft : c.surface,
        opacity: pressed ? 0.8 : 1,
      })}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? c.primary : c.surfaceAlt }}>
        <T v="small" w="700" style={{ color: selected ? c.onPrimary : c.muted }}>
          {letter}
        </T>
      </View>
      <T style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
}

/** Fragen mit je drei Antworten. testID der Antworten: `<prefix>-<Frage>-<Antwort>`. */
export function Questions({ prefix, questions, answers, onAnswer }: { prefix: string; questions: readonly Question[]; answers: readonly (number | null)[]; onAnswer: (q: number, option: number) => void }) {
  const open = questions.filter((_, i) => answers[i] == null).length;
  return (
    <View style={{ gap: space.l }}>
      {questions.map((q, qi) => (
        <View key={qi} style={{ gap: space.s }}>
          <T w="600">
            {qi + 1}. {q.q}
          </T>
          {q.options.map((o, oi) => (
            <Option key={oi} letter={'ABC'[oi]} label={o} selected={answers[qi] === oi} onPress={() => onAnswer(qi, oi)} testID={`${prefix}-${qi}-${oi}`} />
          ))}
        </View>
      ))}
      {open > 0 ? (
        <T v="small" c="muted" testID="exam-open">
          {open === 1 ? 'Eine Frage ist noch ohne Antwort.' : `${open} Fragen sind noch ohne Antwort.`} Ohne Antwort gibt es keinen Punkt.
        </T>
      ) : null}
    </View>
  );
}

/** Zählt von `total` Sekunden herunter, solange `running` gilt; ruft am Ende `onEnd`. */
function useCountdown(total: number, running: boolean, onEnd: () => void): number {
  const [left, setLeft] = useState(total);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!running) return undefined;
    const start = Date.now();
    setLeft(total);
    const timer = setInterval(() => {
      const rest = Math.max(0, total - Math.floor((Date.now() - start) / 1000));
      setLeft(rest);
      if (rest === 0) {
        clearInterval(timer);
        end.current();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [running, total]);
  return left;
}

/* ------------------------------------------------------------------ Hören */

/** Stimme je Zeile: Bei mehreren Sprechern wechseln die Stimmen (die Rolle selbst wird nicht vorgelesen). */
export function voicesFor(lines: Recording['lines'], voices: readonly VoiceInfo[]): (string | undefined)[] | undefined {
  const speakers: string[] = [];
  for (const l of lines) if (l.who && !speakers.includes(l.who)) speakers.push(l.who);
  if (speakers.length < 2 || voices.length < 2) return undefined;
  return lines.map((l) => voices[Math.max(0, speakers.indexOf(l.who ?? '')) % voices.length].id);
}

export function ListeningStep({
  recording,
  plays,
  onPlay,
  answers,
  onAnswer,
  voices,
}: {
  recording: Recording;
  plays: number;
  onPlay: () => void;
  answers: readonly (number | null)[];
  onAnswer: (q: number, option: number) => void;
  voices: readonly VoiceInfo[];
}) {
  const rate = useApp((s) => s.settings.rate);
  const [line, setLine] = useState(-1);
  const stop = useRef<(() => void) | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      stop.current?.();
      if (watchdog.current) clearTimeout(watchdog.current);
    },
    [],
  );
  const playing = line >= 0;
  const left = MAX_PLAYS - plays;

  // Meldet die Sprachausgabe das Ende einer Zeile nicht (kommt bei langen Sätzen im Browser vor), gilt der Durchgang nach großzügiger Wartezeit als beendet.
  const onLine = (i: number) => {
    setLine(i);
    if (watchdog.current) clearTimeout(watchdog.current);
    if (i < 0) return;
    watchdog.current = setTimeout(
      () => {
        stop.current?.();
        setLine(-1);
      },
      15_000 + (recording.lines[i].fr.length / 6) * 1000,
    );
  };

  const play = () => {
    if (left <= 0 || playing) return;
    onPlay();
    stop.current = speakLines(
      recording.lines.map((l) => l.fr),
      { rate, voices: voicesFor(recording.lines, voices), onLine },
    );
  };

  return (
    <View style={{ gap: space.l }}>
      <T>{recording.intro}</T>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Button
            label={playing ? 'Läuft …' : plays === 0 ? 'Anhören' : 'Noch einmal hören'}
            icon={playing ? 'speaker' : 'play'}
            disabled={left <= 0 || playing}
            onPress={play}
            testID="listen-play"
          />
          <T v="small" c="muted" style={{ flex: 1 }} testID="listen-plays">
            Gehört: {plays} von {MAX_PLAYS}
          </T>
        </View>
        {playing ? (
          <ProgressBar value={(line + 1) / recording.lines.length} />
        ) : (
          <T v="small" c="muted">
            {left <= 0 ? 'Die Aufnahme ist zweimal gelaufen. Beantworte jetzt die Fragen.' : 'Wie in der Prüfung: höchstens zweimal, der Text bleibt verdeckt. Lies die Fragen am besten vorher.'}
          </T>
        )}
      </Card>
      <Questions prefix="listen" questions={recording.questions} answers={answers} onAnswer={onAnswer} />
    </View>
  );
}

/* ------------------------------------------------------------------ Lesen */

/** Ab dieser Breite stehen Lesetext und Fragen nebeneinander (Laptop). */
export const SPLIT_WIDTH = 1000;

export function ReadingStep({
  reading,
  answers,
  onAnswer,
  split,
}: {
  reading: Exam['reading'][number];
  answers: readonly (number | null)[];
  onAnswer: (q: number, option: number) => void;
  /** nebeneinander, jede Spalte scrollt für sich */
  split?: boolean;
}) {
  const text = (
    <Card testID="read-text">
      {reading.text.split('\n').map((p, i) =>
        p.trim() ? (
          <T key={i} selectable style={{ lineHeight: 26 }}>
            {p}
          </T>
        ) : null,
      )}
    </Card>
  );
  const questions = <Questions prefix="read" questions={reading.questions} answers={answers} onAnswer={onAnswer} />;
  if (split) {
    return (
      <View style={{ flex: 1, minHeight: 0, gap: space.m }}>
        <T>{reading.intro}</T>
        <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: space.xl }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.l }}>
            {text}
          </ScrollView>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.l }}>
            {questions}
          </ScrollView>
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: space.l }}>
      <T>{reading.intro}</T>
      {text}
      {questions}
    </View>
  );
}

/* ------------------------------------------------------------------ Schreiben */

export function TaskCard({ task, points, extra }: { task: string; points: readonly string[]; extra?: string }) {
  return (
    <Card>
      <T>{task}</T>
      <T v="small" w="600" style={{ marginTop: space.xs }}>
        Darauf kommt es an
      </T>
      <Bullets items={points} />
      {extra ? (
        <T v="small" c="muted">
          {extra}
        </T>
      ) : null}
    </Card>
  );
}

export function WritingStep({ task, text, onChange }: { task: Exam['writing'][number]; text: string; onChange: (text: string) => void }) {
  const count = wordCount(text);
  const enough = count >= task.minWords;
  return (
    <View style={{ gap: space.l }}>
      <TaskCard task={task.task} points={task.points} extra={`Mindestens ${task.minWords} Wörter.`} />
      <View style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <T v="small" w="600" style={{ flex: 1 }}>
            Dein Text
          </T>
          <Icon name={enough ? 'check' : 'pen'} size={16} color={enough ? 'success' : 'muted'} />
          <T v="small" c={enough ? 'success' : 'muted'} testID="write-count">
            {count} {count === 1 ? 'Wort' : 'Wörter'} · mindestens {task.minWords}
          </T>
        </View>
        <Field
          value={text}
          onChangeText={onChange}
          multiline
          accents
          autoCapitalize="sentences"
          placeholder="Auf Französisch"
          testID="write-input"
          style={{ minHeight: Math.min(420, 160 + task.minWords) }}
        />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ Sprechen */

export type SpeakAnswer = { started: boolean; text: string; source: 'listen' | 'typed' | null };

type Phase = 'ready' | 'prep' | 'speak' | 'done';

/**
 * Sprechaufgabe: Vorbereitung und Sprechzeit mit Timer. Mit Spracherkennung entsteht eine
 * Mitschrift, ohne sie spricht man laut und schätzt sich danach selbst ein. Tippen geht immer.
 */
export function SpeakingStep({ task, answer, onChange }: { task: Exam['speaking'][number]; answer: SpeakAnswer; onChange: (patch: Partial<SpeakAnswer>) => void }) {
  const prep = prepSeconds(task.task);
  const listen = useListen();
  const [phase, setPhase] = useState<Phase>(answer.started && answer.source !== 'typed' ? 'done' : 'ready');
  const [typing, setTyping] = useState(answer.source === 'typed');

  const startSpeaking = () => {
    setPhase('speak');
    onChange({ started: true, text: '', source: null });
    if (listen.available) void listen.start({ continuous: true, lang: 'fr-FR' });
  };
  const finish = () => {
    if (listen.listening) listen.stop();
    setPhase('done');
  };
  const prepLeft = useCountdown(prep, phase === 'prep', startSpeaking);
  const speakLeft = useCountdown(task.seconds, phase === 'speak', finish);

  // Mitschrift übernehmen, sobald die Erkennung fertig ist
  const heard = listen.result?.text ?? '';
  useEffect(() => {
    if (heard) onChange({ text: heard, source: 'listen' });
    // nur wenn ein neues Ergebnis da ist
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heard]);

  const typeInstead = () => {
    if (listen.listening) listen.stop();
    setTyping(true);
    setPhase('ready');
    onChange({ started: answer.text.trim().length > 0, text: answer.source === 'typed' ? answer.text : '', source: 'typed' });
  };

  const info = (
    <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
      <Chip icon="clock" label={`Sprechzeit ${duration(task.seconds)}`} />
      <Chip label={prep ? `Vorbereitung ${duration(prep)}` : 'ohne Vorbereitung'} />
    </View>
  );

  if (typing) {
    const count = wordCount(answer.text);
    return (
      <View style={{ gap: space.l }}>
        <TaskCard task={task.task} points={task.points} />
        <T v="small" c="muted">
          Schreib auf, was du sagen würdest, so wie du es sprechen würdest.
        </T>
        <Field
          value={answer.text}
          onChangeText={(text) => onChange({ text, source: 'typed', started: text.trim().length > 0 })}
          multiline
          accents
          autoCapitalize="sentences"
          placeholder="Deine Antwort auf Französisch"
          testID="speak-input"
          style={{ minHeight: 200 }}
        />
        <T v="small" c="muted" testID="speak-count">
          {count} {count === 1 ? 'Wort' : 'Wörter'}
        </T>
        <Button
          label="Doch lieber sprechen"
          variant="ghost"
          icon="mic"
          onPress={() => {
            setTyping(false);
            setPhase('ready');
            onChange({ started: false, text: '', source: null });
          }}
          testID="speak-voice"
        />
      </View>
    );
  }

  return (
    <View style={{ gap: space.l }}>
      <TaskCard task={task.task} points={task.points} />
      {phase === 'ready' ? (
        <View style={{ gap: space.m }}>
          {info}
          {!listen.available ? (
            <Note tone="info" icon="info">
              Hier gibt es keine Spracherkennung. Sprich laut, wenn die Zeit läuft, und schätz dich danach anhand der Kriterien selbst ein. Oder tipp deine Antwort.
            </Note>
          ) : null}
          {prep ? (
            <View style={{ gap: space.s }}>
              <Button label={`Vorbereitung starten (${clock(prep)})`} icon="clock" wide size="l" onPress={() => setPhase('prep')} testID="speak-prep" />
              <Button label="Gleich sprechen" variant="ghost" wide onPress={startSpeaking} testID="speak-start" />
            </View>
          ) : (
            <Button label={`Sprechen (${clock(task.seconds)})`} icon="mic" wide size="l" onPress={startSpeaking} testID="speak-start" />
          )}
        </View>
      ) : null}

      {phase === 'prep' ? (
        <Card>
          <T v="small" c="muted" center>
            Vorbereitung
          </T>
          <T v="display" center testID="speak-timer">
            {clock(prepLeft)}
          </T>
          <T v="small" c="muted" center>
            Leg dir Stichwörter zurecht: Was willst du sagen, welche Wendungen brauchst du?
          </T>
          <Button label="Ich bin bereit" wide onPress={startSpeaking} testID="speak-ready" />
        </Card>
      ) : null}

      {phase === 'speak' ? (
        <Card>
          <T v="small" c="muted" center>
            {listen.listening ? 'Ich höre zu …' : 'Sprich jetzt'}
          </T>
          <T v="display" center testID="speak-timer">
            {clock(speakLeft)}
          </T>
          <ProgressBar value={1 - speakLeft / task.seconds} />
          {listen.partial ? (
            <T c="muted" testID="speak-partial">
              {listen.partial}
            </T>
          ) : !listen.listening ? (
            <T v="small" c="muted" center>
              Sprich laut, die App hört hier nicht mit. Danach schätzt du dich selbst ein.
            </T>
          ) : null}
          <Button label="Fertig" icon="stop" wide onPress={finish} testID="speak-stop" />
        </Card>
      ) : null}

      {phase === 'done' ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Icon name="check" color="success" />
            <T w="600" testID="speak-done">
              Gesprochen
            </T>
          </View>
          {answer.text ? (
            <>
              <T v="small" c="muted">
                Mitschrift
              </T>
              <T testID="speak-transcript">{answer.text}</T>
            </>
          ) : (
            <T v="small" c="muted">
              Ohne Mitschrift: Du schätzt dich bei der Bewertung anhand der Kriterien selbst ein.
            </T>
          )}
          <Button label="Noch einmal sprechen" variant="ghost" icon="refresh" onPress={() => setPhase('ready')} testID="speak-again" />
        </Card>
      ) : null}

      {listen.error ? <Note tone="warn">{`${listen.error} Sprich trotzdem laut und schätz dich danach selbst ein, oder tipp die Antwort.`}</Note> : null}
      {phase !== 'prep' ? <Button label="Antwort lieber tippen" variant="ghost" icon="keyboard" onPress={typeInstead} testID="speak-type" /> : null}
    </View>
  );
}
