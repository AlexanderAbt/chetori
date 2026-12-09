/**
 * Probeprüfung im DELF-Format: Einführung, vier Teile (Hören, Lesen, Schreiben, Sprechen),
 * Bewertung, Ergebnis. Wer mittendrin schließt, wird gefragt: Die Antworten gehen dabei verloren.
 */
import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { EXAMS } from '@/src/content/pack';
import type { Exam } from '@/src/content/schema';
import { EXAM_PARTS, choicePoints, countCorrect, estimateMinutes, examOutcome, examReadiness, partPoints, type CriterionRating, type ExamPart, type PartScores } from '@/src/core/exam';
import type { Area } from '@/src/core/motivation/goal';
import { ai, aiAvailable } from '@/src/services/ai';
import { feedback } from '@/src/services/feedback';
import { frenchVoices, stopSpeaking, type VoiceInfo } from '@/src/services/speech';
import { useLevelInput, useStudyTimer } from '@/src/state/hooks';
import { saveExam } from '@/src/state/store';
import { Button, Card, Empty, Note, Row, Screen, Sheet, T, goBack, space } from '@/src/ui';
import { PART_ICON, PART_LABEL, partSummary } from './format';
import { GradeStep, ResultView, openRatings, taskPoints, type Grades, type TaskGrade } from './grade';
import { ListeningStep, PartProgress, ReadingStep, SPLIT_WIDTH, SpeakingStep, StepHead, WritingStep, type SpeakAnswer } from './steps';

type Step = { kind: 'intro' } | { kind: ExamPart; index: number } | { kind: 'grade' } | { kind: 'result' };

type Answers = {
  listening: (number | null)[][];
  reading: (number | null)[][];
  writing: string[];
  speaking: SpeakAnswer[];
};

const AREA: Record<ExamPart, Area> = { listening: 'listen', reading: 'listen', writing: 'write', speaking: 'speak' };
const FALLBACK = '/pruefungen';

function stepsOf(exam: Exam): Step[] {
  return [
    { kind: 'intro' },
    ...EXAM_PARTS.flatMap((part) => exam[part].map((_, index): Step => ({ kind: part, index }))),
    { kind: 'grade' },
    { kind: 'result' },
  ];
}

function emptyAnswers(exam: Exam): Answers {
  return {
    listening: exam.listening.map((r) => r.questions.map(() => null)),
    reading: exam.reading.map((r) => r.questions.map(() => null)),
    writing: exam.writing.map(() => ''),
    speaking: exam.speaking.map(() => ({ started: false, text: '', source: null })),
  };
}

const STEP_NOUN: Record<ExamPart, string> = { listening: 'Aufnahme', reading: 'Text', writing: 'Aufgabe', speaking: 'Aufgabe' };

/** Französische Stimmen laden, aber nicht ewig warten (manche Browser melden nie welche). */
function useVoices(): VoiceInfo[] {
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  useEffect(() => {
    let alive = true;
    void Promise.race([frenchVoices(), new Promise<VoiceInfo[]>((r) => setTimeout(() => r([]), 1500))]).then((v) => alive && setVoices(v));
    return () => {
      alive = false;
    };
  }, []);
  return voices;
}

export function ExamScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const exam = EXAMS.find((e) => e.id === id);
  if (!exam) {
    return (
      <Screen back title="Probeprüfung" onBack={() => goBack(FALLBACK)}>
        <Empty icon="alert" title="Diese Prüfung gibt es nicht" />
        <Button label="Zu den Probeprüfungen" wide onPress={() => goBack(FALLBACK)} testID="exam-missing-back" />
      </Screen>
    );
  }
  return <ExamFlow key={exam.id} exam={exam} />;
}

function ExamFlow({ exam }: { exam: Exam }) {
  const steps = useMemo(() => stepsOf(exam), [exam]);
  const [pos, setPos] = useState(0);
  const [answers, setAnswers] = useState<Answers>(() => emptyAnswers(exam));
  const [plays, setPlays] = useState<number[]>(() => exam.listening.map(() => 0));
  const [grades, setGrades] = useState<Grades | null>(null);
  const [result, setResult] = useState<{ parts: PartScores; total: number; passed: boolean; weak: ExamPart[] } | null>(null);
  const [withAi, setWithAi] = useState(false);
  const [ask, setAsk] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const saved = useRef(false);
  const voices = useVoices();
  const input = useLevelInput();
  const readiness = useMemo(() => examReadiness(exam.level, input), [exam.level, input]);

  const step = steps[pos];
  const { width } = useWindowDimensions();
  const split = step.kind === 'reading' && width >= SPLIT_WIDTH;
  const part = step.kind === 'intro' || step.kind === 'grade' || step.kind === 'result' ? null : step.kind;
  const running = step.kind !== 'intro' && step.kind !== 'result';
  useStudyTimer(part ? AREA[part] : 'listen', part !== null);

  useEffect(() => {
    void aiAvailable().then(setWithAi);
  }, []);

  // Nachfrage statt Abbruch aus Versehen (Schließen, Zurück-Geste, Zurück im Browser)
  const release = usePreventRemove(running && !leaving, ({ repeat }) => {
    pending.current = repeat;
    setAsk(true);
  });
  const close = () => {
    if (running) setAsk(true);
    else goBack(FALLBACK);
  };
  const leave = () => {
    setAsk(false);
    setLeaving(true);
    stopSpeaking();
    const repeat = pending.current;
    pending.current = null;
    if (repeat) repeat();
    else {
      release();
      goBack(FALLBACK);
    }
  };
  const stay = () => {
    pending.current = null;
    setAsk(false);
  };

  const go = (to: number) => {
    stopSpeaking();
    setPos(Math.max(0, Math.min(steps.length - 1, to)));
  };

  // Bewertung: KI, wenn verbunden; sonst Selbsteinschätzung. Leere Aufgaben zählen 0.
  const startGrading = async () => {
    go(steps.findIndex((s) => s.kind === 'grade'));
    const grade = async (part: 'writing' | 'speaking', task: string, criteria: readonly string[], text: string, done: boolean): Promise<TaskGrade> => {
      if (!done) return { source: 'empty' };
      if (text.trim()) {
        const r = await ai({ kind: 'exam', level: exam.level, part, task: `${task}\n\nKriterien:\n- ${criteria.join('\n- ')}`, text });
        if (r) return { source: 'ai', points: r.points, comment: r.comment, errors: r.errors };
      }
      return { source: 'self', ratings: criteria.map(() => null) };
    };
    const [writing, speaking] = await Promise.all([
      Promise.all(exam.writing.map((w, i) => grade('writing', w.task, w.points, answers.writing[i], answers.writing[i].trim().length > 0))),
      Promise.all(exam.speaking.map((s, i) => grade('speaking', s.task, s.points, answers.speaking[i].text, answers.speaking[i].started || answers.speaking[i].text.trim().length > 0))),
    ]);
    setGrades({ writing, speaking });
  };

  const finish = () => {
    if (!grades || saved.current) return;
    saved.current = true;
    const listening = countCorrect(exam.listening, answers.listening);
    const reading = countCorrect(exam.reading, answers.reading);
    const parts: PartScores = {
      listening: choicePoints(listening.correct, listening.total),
      reading: choicePoints(reading.correct, reading.total),
      writing: partPoints(grades.writing.map(taskPoints)),
      speaking: partPoints(grades.speaking.map(taskPoints)),
    };
    const outcome = examOutcome(parts);
    const by = (list: { source: string }[]) => (list.some((g) => g.source === 'self') || !list.some((g) => g.source === 'ai') ? 'self' : 'ai') as 'ai' | 'self';
    saveExam({ level: exam.level, parts, total: outcome.total, passed: outcome.passed, graded: { writing: by(grades.writing), speaking: by(grades.speaking) } });
    feedback('done');
    setResult({ parts, ...outcome });
    go(steps.length - 1);
  };

  const rate = (p: 'writing' | 'speaking', task: number, criterion: number, value: CriterionRating) =>
    setGrades((g) => {
      if (!g) return g;
      const list = g[p].map((t, i) => (i === task && t.source === 'self' ? { ...t, ratings: t.ratings.map((r, ci) => (ci === criterion ? value : r)) } : t));
      return { ...g, [p]: list };
    });

  const answerChoice = (p: 'listening' | 'reading', section: number, q: number, option: number) =>
    setAnswers((a) => ({ ...a, [p]: a[p].map((list, i) => (i === section ? list.map((v, j) => (j === q ? option : v)) : list)) }));

  // Fortschritt je Teil
  const done = Object.fromEntries(
    EXAM_PARTS.map((p) => {
      const all = steps.filter((s) => s.kind === p).length;
      const before = steps.slice(0, pos).filter((s) => s.kind === p).length;
      return [p, step.kind === 'grade' || step.kind === 'result' ? 1 : all ? before / all : 0];
    }),
  ) as Record<ExamPart, number>;

  let body: ReactNode = null;
  let footer: ReactNode = null;
  const prev = steps[pos - 1];
  const canBack = part !== null && part !== 'listening' && prev !== undefined && prev.kind !== 'listening' && prev.kind !== 'intro';
  const next = steps[pos + 1];
  const nav = (label: string, onNext: () => void) => (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {canBack ? <Button label="Zurück" variant="outline" icon="back" onPress={() => go(pos - 1)} testID="exam-prev" /> : null}
      <Button label={label} size="l" flex onPress={onNext} testID="exam-next" />
    </View>
  );

  if (step.kind === 'intro') {
    const summary = partSummary(exam);
    body = (
      <View style={{ gap: space.l }}>
        <T c="muted">Aufgebaut wie das DELF {exam.level}: vier Teile zu je 25 Punkten. Etwa {estimateMinutes(exam)} Minuten, am besten am Stück.</T>
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          {EXAM_PARTS.map((p, i) => (
            <Row key={p} icon={PART_ICON[p]} title={`${i + 1}. ${PART_LABEL[p]}`} sub={summary[p]} right="25 Punkte" last={i === EXAM_PARTS.length - 1} />
          ))}
        </Card>
        <Note tone="info" icon="info" title="Bewertung">
          {`Hören und Lesen wertet die App aus. Schreiben und Sprechen ${withAi ? 'bewertet die KI' : 'schätzt du am Ende selbst ein, anhand der Kriterien jeder Aufgabe'}. Bestanden mit 50 von 100 Punkten und mindestens 5 in jedem Teil.`}
        </Note>
        <T v="small" c="muted">
          Für das Hören: Ton an, am besten mit Kopfhörern. Jede Aufnahme läuft höchstens zweimal, der Text bleibt verdeckt.
        </T>
        {!readiness.ready && readiness.hint ? (
          <T v="small" c="muted" testID="exam-hint">
            {readiness.hint} Du kannst die Prüfung trotzdem machen, sie zeigt dir, wo du stehst.
          </T>
        ) : null}
      </View>
    );
    footer = <Button label="Prüfung beginnen" size="l" wide onPress={() => go(1)} testID="exam-begin" />;
  } else if (step.kind === 'grade') {
    body = grades ? (
      <GradeStep exam={exam} grades={grades} texts={{ writing: answers.writing, speaking: answers.speaking.map((s) => s.text) }} onRate={rate} />
    ) : (
      <Empty icon="clock" title="Einen Moment" text="Die Antworten werden ausgewertet." />
    );
    const open = grades ? openRatings(grades) : 0;
    footer = (
      <View style={{ gap: space.xs }}>
        {open > 0 ? (
          <T v="small" c="muted" center testID="grade-open">
            Noch {open} {open === 1 ? 'Kriterium' : 'Kriterien'} ohne Einschätzung
          </T>
        ) : null}
        <Button label="Ergebnis ansehen" size="l" wide disabled={!grades || open > 0} onPress={finish} testID="exam-finish" />
      </View>
    );
  } else if (step.kind === 'result') {
    body = result && grades ? <ResultView exam={exam} parts={result.parts} outcome={result} grades={grades} answers={answers} /> : null;
    footer = <Button label="Fertig" size="l" wide onPress={() => goBack(FALLBACK)} testID="exam-done" />;
  } else {
    const n = exam[step.kind].length;
    const head = <StepHead part={step.kind} label={`${STEP_NOUN[step.kind]} ${step.index + 1} von ${n}`} />;
    const i = step.index;
    if (step.kind === 'listening') {
      body = (
        <>
          {head}
          <ListeningStep
            key={`l${i}`}
            recording={exam.listening[i]}
            plays={plays[i]}
            onPlay={() => setPlays((p) => p.map((v, j) => (j === i ? v + 1 : v)))}
            answers={answers.listening[i]}
            onAnswer={(q, o) => answerChoice('listening', i, q, o)}
            voices={voices}
          />
        </>
      );
    } else if (step.kind === 'reading') {
      body = (
        <>
          {head}
          <ReadingStep key={`r${i}`} split={split} reading={exam.reading[i]} answers={answers.reading[i]} onAnswer={(q, o) => answerChoice('reading', i, q, o)} />
        </>
      );
    } else if (step.kind === 'writing') {
      body = (
        <>
          {head}
          <WritingStep key={`w${i}`} task={exam.writing[i]} text={answers.writing[i]} onChange={(text) => setAnswers((a) => ({ ...a, writing: a.writing.map((t, j) => (j === i ? text : t)) }))} />
        </>
      );
    } else {
      body = (
        <>
          {head}
          <SpeakingStep
            key={`s${i}`}
            task={exam.speaking[i]}
            answer={answers.speaking[i]}
            onChange={(patch) => setAnswers((a) => ({ ...a, speaking: a.speaking.map((s, j) => (j === i ? { ...s, ...patch } : s)) }))}
          />
        </>
      );
    }
    const label = next?.kind === 'grade' ? 'Zur Bewertung' : next && next.kind !== step.kind ? `Weiter zu ${PART_LABEL[next.kind as ExamPart]}` : 'Weiter';
    footer = nav(label, next?.kind === 'grade' ? () => void startGrading() : () => go(pos + 1));
  }

  return (
    <>
      <Screen key={pos} close title={exam.title} onBack={close} footer={footer} fixed={split} contentStyle={split ? { maxWidth: 1160, paddingBottom: 0 } : undefined}>
        {step.kind !== 'intro' && step.kind !== 'result' ? <PartProgress done={done} current={part} /> : null}
        {body}
      </Screen>
      <Sheet visible={ask} onClose={stay} title="Prüfung abbrechen?">
        <T>Deine Antworten gehen verloren, und die Prüfung zählt nicht. Du kannst sie später neu beginnen.</T>
        <Button label="Weitermachen" size="l" wide onPress={stay} testID="exam-stay" />
        <Button label="Abbrechen" variant="danger" wide onPress={leave} testID="exam-leave" />
      </Sheet>
    </>
  );
}
