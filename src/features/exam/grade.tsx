/**
 * Bewertung und Ergebnis der Probeprüfung. Schreiben und Sprechen bewertet die KI, wenn eine
 * verbunden ist; sonst schätzt man sich je Kriterium selbst ein (erfüllt, teilweise, nicht).
 */
import { useState } from 'react';
import { View } from 'react-native';
import type { Exam } from '@/src/content/schema';
import { PART_MAX, PART_MIN, PASS_TOTAL, criteriaPoints, half, type CriterionRating, type ExamPart, type PartScores } from '@/src/core/exam';
import type { ExamResult } from '@/src/data/repo';
import type { ErrorItem } from '@/src/shared/api';
import { Button, Card, Chip, Icon, Note, ProgressBar, Section, T, space } from '@/src/ui';
import { PART_ICON, PART_LABEL, points } from './format';
import { Bullets } from './steps';

export type TaskGrade =
  | { source: 'ai'; points: number; comment: string; errors: ErrorItem[] }
  | { source: 'self'; ratings: (CriterionRating | null)[] }
  /** kein Text geschrieben oder Aufgabe nicht gesprochen: 0 Punkte */
  | { source: 'empty' };

export type Grades = { writing: TaskGrade[]; speaking: TaskGrade[] };

export function taskPoints(g: TaskGrade): number {
  return g.source === 'ai' ? half(g.points) : g.source === 'self' ? criteriaPoints(g.ratings) : 0;
}

/** Wie viele Kriterien noch ohne Selbsteinschätzung sind. */
export function openRatings(grades: Grades): number {
  return [...grades.writing, ...grades.speaking].reduce((n, g) => n + (g.source === 'self' ? g.ratings.filter((r) => r == null).length : 0), 0);
}

const RATINGS: { value: CriterionRating; label: string }[] = [
  { value: 'yes', label: 'erfüllt' },
  { value: 'partly', label: 'teilweise' },
  { value: 'no', label: 'nicht' },
];

function RatingRow({ value, onChange, testID }: { value: CriterionRating | null; onChange: (v: CriterionRating) => void; testID: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {RATINGS.map((r) => (
        <Button key={r.value} label={r.label} size="s" flex variant={value === r.value ? 'primary' : 'outline'} onPress={() => onChange(r.value)} testID={`${testID}-${r.value}`} />
      ))}
    </View>
  );
}

function AiGrade({ grade }: { grade: Extract<TaskGrade, { source: 'ai' }> }) {
  return (
    <View style={{ gap: space.s }}>
      <T>{grade.comment}</T>
      {grade.errors.map((e, i) => (
        <View key={i} style={{ gap: 2 }}>
          <T v="small">
            <T v="small" c="danger" style={{ textDecorationLine: 'line-through' }}>
              {e.quote}
            </T>
            {'  →  '}
            <T v="small" c="success" w="600">
              {e.fix}
            </T>
          </T>
          <T v="small" c="muted">
            {e.why}
          </T>
        </View>
      ))}
    </View>
  );
}

/** Eine Aufgabe in der Bewertung: der eigene Text, dann KI-Urteil oder Selbsteinschätzung. */
function TaskGradeCard({
  part,
  index,
  count,
  task,
  criteria,
  text,
  grade,
  onRate,
}: {
  part: 'writing' | 'speaking';
  index: number;
  count: number;
  task: string;
  criteria: readonly string[];
  text: string;
  grade: TaskGrade;
  onRate: (criterion: number, value: CriterionRating) => void;
}) {
  const [full, setFull] = useState(false);
  return (
    <Card testID={`grade-${part}-${index}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
        <Chip label={count > 1 ? `${PART_LABEL[part]} · Aufgabe ${index + 1}` : PART_LABEL[part]} tone="primary" icon={PART_ICON[part]} />
        <T v="small" c="muted" style={{ marginLeft: 'auto' }} testID={`grade-${part}-${index}-points`}>
          {points(taskPoints(grade))} von {PART_MAX}
        </T>
      </View>
      <T v="small" c="muted" numberOfLines={full ? undefined : 2} onPress={() => setFull((v) => !v)}>
        {task}
      </T>
      {text ? (
        <Card tone="surfaceAlt" pad={space.m}>
          <T v="small" selectable>
            {text}
          </T>
        </Card>
      ) : null}
      {grade.source === 'empty' ? (
        <T v="small" c="muted">
          {part === 'writing' ? 'Kein Text geschrieben: 0 Punkte.' : 'Nicht gesprochen: 0 Punkte.'}
        </T>
      ) : grade.source === 'ai' ? (
        <AiGrade grade={grade} />
      ) : (
        <View style={{ gap: space.m }}>
          {criteria.map((c, ci) => (
            <View key={ci} style={{ gap: space.xs }}>
              <T v="small">{c}</T>
              <RatingRow value={grade.ratings[ci] ?? null} onChange={(v) => onRate(ci, v)} testID={`self-${part}-${index}-${ci}`} />
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

export function GradeStep({ exam, grades, texts, onRate }: { exam: Exam; grades: Grades; texts: { writing: string[]; speaking: string[] }; onRate: (part: 'writing' | 'speaking', task: number, criterion: number, value: CriterionRating) => void }) {
  const self = [...grades.writing, ...grades.speaking].some((g) => g.source === 'self');
  const ai = [...grades.writing, ...grades.speaking].some((g) => g.source === 'ai');
  return (
    <View style={{ gap: space.l }}>
      <T v="title">Bewertung</T>
      <T c="muted">Hören und Lesen hat die App schon ausgewertet. Jetzt geht es um Schreiben und Sprechen.</T>
      {self ? (
        <Note tone="info" title="Selbsteinschätzung" icon="info">
          {ai
            ? 'Wo die KI nicht bewerten konnte, schätzt du dich selbst ein: Geh jedes Kriterium ehrlich durch. Im Ergebnis steht das als Selbsteinschätzung.'
            : 'Ohne KI bewertest du Schreiben und Sprechen selbst: Geh jedes Kriterium ehrlich durch, erfüllt, teilweise oder nicht. Im Ergebnis steht das als Selbsteinschätzung.'}
        </Note>
      ) : null}
      {exam.writing.map((w, i) => (
        <TaskGradeCard key={`w${i}`} part="writing" index={i} count={exam.writing.length} task={w.task} criteria={w.points} text={texts.writing[i] ?? ''} grade={grades.writing[i]} onRate={(c, v) => onRate('writing', i, c, v)} />
      ))}
      {exam.speaking.map((s, i) => (
        <TaskGradeCard key={`s${i}`} part="speaking" index={i} count={exam.speaking.length} task={s.task} criteria={s.points} text={texts.speaking[i] ?? ''} grade={grades.speaking[i]} onRate={(c, v) => onRate('speaking', i, c, v)} />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ Ergebnis */

/** „Hören, Lesen und Schreiben“ */
const listing = (items: string[]) => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`);

type Choice = { questions: readonly { q: string; options: readonly string[]; correct: number }[] };

/** Auflösung einer Aufnahme oder eines Texts: eigene Antwort, richtige Antwort, Text zum Aufdecken. */
function Solution({ title, intro, section, answers, transcript, testID }: { title: string; intro: string; section: Choice; answers: readonly (number | null)[]; transcript: { who?: string; fr: string }[]; testID: string }) {
  const [show, setShow] = useState(false);
  const right = section.questions.filter((q, i) => answers[i] === q.correct).length;
  return (
    <Card testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <T w="600" style={{ flex: 1 }}>
          {title}
        </T>
        <Chip label={`${right} von ${section.questions.length}`} tone={right === section.questions.length ? 'success' : 'muted'} />
      </View>
      <T v="small" c="muted">
        {intro}
      </T>
      {section.questions.map((q, i) => {
        const given = answers[i];
        const ok = given === q.correct;
        return (
          <View key={i} style={{ gap: 2, paddingTop: space.xs }}>
            <T v="small" w="600">
              {i + 1}. {q.q}
            </T>
            <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start' }}>
              <Icon name={ok ? 'check' : 'close'} size={18} color={ok ? 'success' : 'danger'} />
              <View style={{ flex: 1, gap: 2 }}>
                <T v="small" c={ok ? 'success' : 'danger'}>
                  {given == null ? 'Keine Antwort' : `${ok ? '' : 'Deine Antwort: '}${q.options[given]}`}
                </T>
                {!ok ? (
                  <T v="small" w="600">
                    Richtig: {q.options[q.correct]}
                  </T>
                ) : null}
              </View>
            </View>
          </View>
        );
      })}
      <Button label={show ? 'Text ausblenden' : 'Text zeigen'} variant="ghost" size="s" icon="eye" onPress={() => setShow((v) => !v)} testID={`${testID}-text`} />
      {show ? (
        <View style={{ gap: space.xs }}>
          {transcript.map((l, i) => (
            <T key={i} v="small" selectable>
              {l.who ? (
                <T v="small" c="muted" w="600">
                  {l.who}:{' '}
                </T>
              ) : null}
              {l.fr}
            </T>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function ResultView({
  exam,
  parts,
  outcome,
  grades,
  answers,
}: {
  exam: Exam;
  parts: PartScores;
  outcome: Pick<ExamResult, 'total' | 'passed'> & { weak: ExamPart[] };
  grades: Grades;
  answers: { listening: (number | null)[][]; reading: (number | null)[][] };
}) {
  const sourceOf = (list: TaskGrade[]) => (list.some((g) => g.source === 'self') ? 'Selbsteinschätzung' : list.some((g) => g.source === 'ai') ? 'von der KI bewertet' : null);
  const notes: Partial<Record<ExamPart, string | null>> = { listening: 'automatisch', reading: 'automatisch', writing: sourceOf(grades.writing), speaking: sourceOf(grades.speaking) };
  const missing = half(PASS_TOTAL - outcome.total);
  const reasons = [
    missing > 0 ? `Bis ${PASS_TOTAL} Punkte fehlen ${points(missing)}.` : null,
    outcome.weak.length ? `${listing(outcome.weak.map((p) => PART_LABEL[p]))} ${outcome.weak.length === 1 ? 'liegt' : 'liegen'} unter ${PART_MIN} Punkten.` : null,
  ].filter(Boolean);

  return (
    <View style={{ gap: space.l }}>
      <View style={{ alignItems: 'center', gap: space.s, paddingVertical: space.l }}>
        <Icon name={outcome.passed ? 'trophy' : 'target'} size={48} color={outcome.passed ? 'success' : 'primary'} />
        <T v="display" center testID="result-title">
          {outcome.passed ? `${exam.level} geschafft` : 'Noch nicht bestanden'}
        </T>
        <T v="heading" c="muted" center testID="result-total">
          {points(outcome.total)} von 100 Punkten
        </T>
        <T c="muted" center>
          {outcome.passed
            ? `Bestanden nach der DELF-Regel: mindestens ${PASS_TOTAL} Punkte und in jedem Teil mindestens ${PART_MIN}.`
            : `${reasons.join(' ')} Bestanden ist mit ${PASS_TOTAL} Punkten und mindestens ${PART_MIN} in jedem Teil. Die Auflösung unten zeigt, woran es lag.`}
        </T>
      </View>

      <Card>
        {(['listening', 'reading', 'writing', 'speaking'] as const).map((p) => {
          const weak = parts[p] < PART_MIN;
          return (
            <View key={p} style={{ gap: space.xs, paddingVertical: space.xs }} testID={`result-part-${p}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Icon name={PART_ICON[p]} size={20} color={weak ? 'danger' : 'muted'} />
                <T style={{ flex: 1 }}>{PART_LABEL[p]}</T>
                <T w="600" c={weak ? 'danger' : 'text'}>
                  {points(parts[p])} / {PART_MAX}
                </T>
              </View>
              <ProgressBar value={parts[p] / PART_MAX} color={weak ? 'danger' : 'primary'} height={6} />
              {notes[p] ? (
                <T v="caption" c="muted">
                  {notes[p]}
                </T>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Section title="Hören: Auflösung">
        {exam.listening.map((r, i) => (
          <Solution key={i} title={`Aufnahme ${i + 1}`} intro={r.intro} section={r} answers={answers.listening[i] ?? []} transcript={r.lines} testID={`solution-listen-${i}`} />
        ))}
      </Section>
      <Section title="Lesen: Auflösung">
        {exam.reading.map((r, i) => (
          <Solution
            key={i}
            title={`Text ${i + 1}`}
            intro={r.intro}
            section={r}
            answers={answers.reading[i] ?? []}
            transcript={r.text
              .split('\n')
              .filter((p) => p.trim())
              .map((fr) => ({ fr }))}
            testID={`solution-read-${i}`}
          />
        ))}
      </Section>
      <Section title="Schreiben und Sprechen">
        {(['writing', 'speaking'] as const).map((p) =>
          exam[p].map((task, i) => {
            const g = grades[p][i];
            const label = exam[p].length > 1 ? `${PART_LABEL[p]} · Aufgabe ${i + 1}` : PART_LABEL[p];
            return (
              <Card key={`${p}${i}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <T w="600" style={{ flex: 1 }}>
                    {label}
                  </T>
                  <Chip label={`${points(taskPoints(g))} von ${PART_MAX}`} tone="muted" />
                </View>
                {g.source === 'ai' ? (
                  <AiGrade grade={g} />
                ) : g.source === 'empty' ? (
                  <T v="small" c="muted">
                    {p === 'writing' ? 'Kein Text geschrieben.' : 'Nicht gesprochen.'}
                  </T>
                ) : (
                  <>
                    <T v="caption" c="muted">
                      Selbsteinschätzung
                    </T>
                    <Bullets items={task.points.map((c, ci) => `${c}: ${RATINGS.find((r) => r.value === g.ratings[ci])?.label ?? 'offen'}`)} />
                  </>
                )}
              </Card>
            );
          }),
        )}
      </Section>
    </View>
  );
}
