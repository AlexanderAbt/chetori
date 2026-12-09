/**
 * Übersicht der Probeprüfungen A1 bis B2: Stand je Niveau (bestanden, bereit, noch früh),
 * frühere Versuche, Start.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { EXAMS } from '@/src/content/pack';
import { estimateMinutes, examReadiness } from '@/src/core/exam';
import type { ExamResult } from '@/src/data/repo';
import { useLevelInput } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Icon, Screen, T, goBack, space } from '@/src/ui';
import { contentLine, dayLabel, levelId, points } from './format';

const SHOWN_ATTEMPTS = 3;

export function ExamList() {
  const results = useApp((s) => s.exams);
  const input = useLevelInput();
  const minutes = useMemo(() => EXAMS.map(estimateMinutes), []);

  return (
    <Screen back title="Probeprüfungen" onBack={() => goBack('/heute')}>
      <T c="muted" testID="exams-intro">
        Jede Probeprüfung ist aufgebaut wie das DELF: Hören, Lesen, Schreiben und Sprechen zu je 25 Punkten, bestanden mit 50 von 100 und mindestens 5 in jedem Teil. Sie dauert je nach Niveau etwa{' '}
        {Math.min(...minutes)} bis {Math.max(...minutes)} Minuten am Stück.
      </T>
      {EXAMS.map((exam, i) => (
        <ExamCard key={exam.id} exam={exam} minutes={minutes[i]} results={results.filter((r) => r.level === exam.level)} readiness={examReadiness(exam.level, input)} />
      ))}
    </Screen>
  );
}

function ExamCard({ exam, minutes, results, readiness }: { exam: (typeof EXAMS)[number]; minutes: number; results: ExamResult[]; readiness: ReturnType<typeof examReadiness> }) {
  const id = levelId(exam);
  const best = results.filter((r) => r.passed).sort((a, b) => b.total - a.total || a.at - b.at)[0];
  const attempts = [...results].sort((a, b) => b.at - a.at);
  const status = best ? { label: 'Bestanden', tone: 'success' as const } : readiness.ready ? { label: 'Bereit', tone: 'primary' as const } : { label: 'Noch früh', tone: 'muted' as const };

  return (
    <Card testID={`exam-card-${id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <T v="heading" style={{ flex: 1 }}>
          {exam.title}
        </T>
        <View testID={`exam-status-${id}`}>
          <Chip label={status.label} tone={status.tone} />
        </View>
      </View>

      {best ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Icon name="trophy" size={28} color="success" />
          <View style={{ flex: 1 }}>
            <T w="600" c="success" testID={`exam-passed-${id}`}>
              {exam.level} geschafft
            </T>
            <T v="small" c="muted">
              am {dayLabel(best.day)} · {points(best.total)} von 100 Punkten
            </T>
          </View>
        </View>
      ) : readiness.ready ? (
        <T v="small" c="muted">
          Wortschatz und Themen für {exam.level} sind erarbeitet. Ein guter Zeitpunkt für die Probeprüfung.
        </T>
      ) : (
        <T v="small" c="muted" testID={`exam-hint-${id}`}>
          {readiness.hint} Starten kannst du sie trotzdem jederzeit.
        </T>
      )}

      <T v="caption" c="muted">
        {contentLine(exam)} · etwa {minutes} Min.
      </T>

      <Button
        label={results.length ? 'Noch einmal' : 'Starten'}
        icon="play"
        variant={readiness.ready && !best ? 'primary' : 'soft'}
        wide
        onPress={() => router.push(`/pruefung?id=${exam.id}`)}
        testID={`exam-start-${id}`}
      />

      {attempts.length ? (
        <View style={{ gap: space.xs, paddingTop: space.xs }} testID={`exam-attempts-${id}`}>
          <T v="caption" c="muted" w="600">
            {attempts.length === 1 ? 'Bisheriger Versuch' : 'Bisherige Versuche'}
          </T>
          {attempts.slice(0, SHOWN_ATTEMPTS).map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <T v="small" style={{ flex: 1 }}>
                {dayLabel(r.day)}: {points(r.total)} Punkte
                {r.graded && (r.graded.writing === 'self' || r.graded.speaking === 'self') ? ' · mit Selbsteinschätzung' : ''}
              </T>
              <Chip label={r.passed ? 'bestanden' : 'nicht bestanden'} tone={r.passed ? 'success' : 'muted'} />
            </View>
          ))}
          {attempts.length > SHOWN_ATTEMPTS ? (
            <T v="caption" c="muted">
              und {attempts.length - SHOWN_ATTEMPTS} weitere
            </T>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
