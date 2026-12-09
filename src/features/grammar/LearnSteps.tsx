/**
 * Die ersten drei Schritte einer Einheit: Einstiegsdialog hören und lesen, die Regel selbst
 * entdecken, Regel-Karte.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { WORD_BY_ID } from '@/src/content/pack';
import type { PackedUnit } from '@/src/content/types';
import { STEPS, STEP_LABEL, type Step } from '@/src/core/grammar/unlock';
import { WordSheet, TokenText, type TappedWord } from '@/src/features/common/Tokens';
import { germanOf } from '@/src/features/vocab/format';
import { frenchVoices, speak, speakLines, stopSpeaking } from '@/src/services/speech';
import { useKnown, useStudyTimer } from '@/src/state/hooks';
import { introduce, today, updateUnit, useApp } from '@/src/state/store';
import { Button, Card, Field, IconButton, Note, Screen, Segmented, T, goBack, space, useKeys, useTheme } from '@/src/ui';
import { Bubbled, Speaker, useRate } from './exercise';
import { ruleOf, stepPath } from './model';
import { RuleView } from './RuleView';

/** Rahmen eines Schritts: Kopfzeile mit Schließen, darunter Einheit und Schrittnummer. */
export function StepFrame({ unit, step, footer, children, right }: { unit: PackedUnit; step: Step; footer?: ReactNode; children?: ReactNode; right?: ReactNode }) {
  return (
    <Screen close title={STEP_LABEL[step]} onBack={() => goBack(`/einheit?id=${unit.id}`)} footer={footer} right={right}>
      <T v="caption" c="muted" testID="step-caption">
        {unit.title} · Schritt {STEPS.indexOf(step) + 1} von {STEPS.length}
      </T>
      {children}
    </Screen>
  );
}

/** Zum nächsten Schritt (ersetzt die Seite, „Zurück“ führt zur Einheit). */
export function goStep(unit: PackedUnit, step: Step, extra = '') {
  router.replace(stepPath(unit.id, step, extra) as never);
}

// ---------- 1. Einstiegsdialog ----------

export function DialogStep({ unit }: { unit: PackedUnit }) {
  useStudyTimer('grammar');
  const rate = useRate();
  const known = useKnown();
  const progress = useApp((s) => s.units.get(unit.id));
  const [showDe, setShowDe] = useState(false);
  const [line, setLine] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [tapped, setTapped] = useState<TappedWord | null>(null);
  const [voices, setVoices] = useState<string[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const lines = unit.dialog.lines;
  const speakers = useMemo(() => [...new Set(lines.map((l) => l.who ?? ''))], [lines]);
  const newWords = unit.newWords.map((id) => WORD_BY_ID.get(id)).filter((w): w is NonNullable<typeof w> => !!w);

  // Die neuen Wörter der Einheit werden sofort Karten im Vokabeltrainer
  useEffect(() => {
    introduce(unit.newWords);
  }, [unit.newWords]);

  useEffect(() => {
    void frenchVoices().then((list) => setVoices(list.map((v) => v.id)));
    return () => {
      stop.current?.();
      stopSpeaking();
    };
  }, []);

  const voiceOf = (who?: string) => (voices.length ? voices[Math.max(0, speakers.indexOf(who ?? '')) % voices.length] : undefined);

  const playAll = () => {
    if (playing) {
      stop.current?.();
      setPlaying(false);
      setLine(-1);
      return;
    }
    setPlaying(true);
    stop.current = speakLines(
      lines.map((l) => l.fr),
      {
        rate,
        voices: lines.map((l) => voiceOf(l.who)),
        onLine: setLine,
        onDone: () => {
          setPlaying(false);
          setLine(-1);
        },
      },
    );
  };
  const playOne = (i: number) => {
    stop.current?.();
    stop.current = null;
    setPlaying(false);
    setLine(i);
    speak(lines[i].fr, { rate, voice: voiceOf(lines[i].who), onDone: () => setLine((cur) => (cur === i ? -1 : cur)) });
  };
  const next = () => {
    stop.current?.();
    if (progress?.dialogDay === undefined) updateUnit(unit.id, { dialogDay: today() });
    goStep(unit, 'discover');
  };
  useKeys({ Enter: next, Space: playAll });

  return (
    <StepFrame unit={unit} step="dialog" footer={<Button label={`Weiter: ${STEP_LABEL.discover}`} wide size="l" onPress={next} testID="step-next" />}>
      <View style={{ gap: space.xs }}>
        <T v="title">{unit.dialog.title}</T>
        <T c="muted">{unit.dialog.scene}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
        <Button label={playing ? 'Anhalten' : 'Ganzen Dialog anhören'} icon={playing ? 'pause' : 'play'} variant="soft" onPress={playAll} testID="dialog-play" />
        <View style={{ flex: 1, minWidth: 180 }}>
          <Segmented
            options={[
              { value: 'fr', label: 'Nur Französisch' },
              { value: 'de', label: 'Mit Übersetzung' },
            ]}
            value={showDe ? 'de' : 'fr'}
            onChange={(v) => setShowDe(v === 'de')}
          />
        </View>
      </View>
      <T v="small" c="muted">
        Tipp ein Wort an für Übersetzung und Aussprache. Gepunktet unterstrichen: Wörter, die du noch nicht kennst.
      </T>
      <View style={{ gap: space.s }} testID="dialog-lines">
        {lines.map((l, i) => (
          <Bubbled key={i} who={l.who} alt={speakers.indexOf(l.who ?? '') % 2 === 1} active={line === i}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
              <View style={{ flex: 1, gap: 2 }}>
                <TokenText pieces={l.tok} known={known} onWord={setTapped} context={{ fr: l.fr, de: l.de }} active={line === i} />
                {showDe ? (
                  <T v="small" c="muted" testID={`dialog-de-${i}`}>
                    {l.de}
                  </T>
                ) : null}
              </View>
              <IconButton name="speaker" label="Zeile anhören" color="primary" size={36} onPress={() => playOne(i)} testID={`dialog-line-play-${i}`} />
            </View>
          </Bubbled>
        ))}
      </View>
      <Card testID="dialog-new-words">
        <T v="heading">Neue Wörter</T>
        <T v="small" c="muted">
          Diese {newWords.length} Wörter sind jetzt Karten in deinem Vokabeltrainer und kommen in der nächsten Lern-Sitzung dran.
        </T>
        {newWords.map((w) => (
          <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <T w="600">{w.fr}</T>
              <T v="small" c="muted">
                {germanOf(w)}
              </T>
            </View>
            <Speaker text={w.fr} label={`${w.fr} anhören`} />
          </View>
        ))}
      </Card>
      <WordSheet word={tapped} onClose={() => setTapped(null)} />
    </StepFrame>
  );
}

// ---------- 2. Entdecken ----------

/** Markiert die Stellen eines Satzes, die die neue Struktur zeigen. */
function Marked({ text, marks }: { text: string; marks: readonly string[] }) {
  const { c } = useTheme();
  const ranges: [number, number][] = [];
  const lower = text.toLowerCase();
  for (const m of marks) {
    let from = 0;
    for (;;) {
      const at = lower.indexOf(m.toLowerCase(), from);
      if (at < 0) break;
      if (!ranges.some(([a, b]) => at < b && at + m.length > a)) ranges.push([at, at + m.length]);
      from = at + m.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const parts: { text: string; mark: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a > pos) parts.push({ text: text.slice(pos, a), mark: false });
    parts.push({ text: text.slice(a, b), mark: true });
    pos = b;
  }
  if (pos < text.length) parts.push({ text: text.slice(pos), mark: false });
  return (
    <T v="heading" w="400">
      {parts.map((p, i) =>
        p.mark ? (
          <T key={i} v="heading" w="700" style={{ color: c.primary, backgroundColor: c.primarySoft }}>
            {p.text}
          </T>
        ) : (
          p.text
        ),
      )}
    </T>
  );
}

export function DiscoverStep({ unit }: { unit: PackedUnit }) {
  useStudyTimer('grammar');
  const progress = useApp((s) => s.units.get(unit.id));
  const [guess, setGuess] = useState('');
  const [shown, setShown] = useState(false);
  const { discover } = unit;
  const next = () => {
    if (!shown) {
      setShown(true);
      return;
    }
    if (progress?.discoverDay === undefined) updateUnit(unit.id, { discoverDay: today() });
    goStep(unit, 'rule');
  };
  useKeys({ Enter: next });
  return (
    <StepFrame
      unit={unit}
      step="discover"
      footer={shown ? <Button label={`Weiter: ${STEP_LABEL.rule}`} wide size="l" onPress={next} testID="step-next" /> : <Button label="Auflösung zeigen" wide size="l" icon="eye" onPress={next} testID="discover-reveal" />}>
      <T c="muted">Lies die Sätze und achte auf die markierten Stellen.</T>
      <View style={{ gap: space.s }}>
        {discover.examples.map((ex, i) => (
          <Card key={i} testID={`discover-example-${i}`}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Marked text={ex.fr} marks={ex.mark} />
                <T v="small" c="muted">
                  {ex.de}
                </T>
              </View>
              <Speaker text={ex.fr} />
            </View>
          </Card>
        ))}
      </View>
      <Card tone="infoSoft">
        <T v="heading">Was fällt dir auf?</T>
        <T testID="discover-question">{discover.question}</T>
        {shown ? null : <Field value={guess} onChangeText={setGuess} multiline placeholder="Deine Vermutung (freiwillig)" testID="discover-guess" style={{ minHeight: 80 }} />}
      </Card>
      {shown ? (
        <Note tone="success" icon="check" title="Auflösung">
          <View style={{ gap: space.s }}>
            {guess.trim() ? (
              <T v="small" c="muted">
                Deine Vermutung: {guess.trim()}
              </T>
            ) : null}
            <T testID="discover-answer">{discover.answer}</T>
          </View>
        </Note>
      ) : null}
    </StepFrame>
  );
}

// ---------- 3. Regel-Karte ----------

export function RuleStep({ unit }: { unit: PackedUnit }) {
  useStudyTimer('grammar');
  const progress = useApp((s) => s.units.get(unit.id));
  const rule = ruleOf(unit.id) ?? unit.rule;
  const next = () => {
    if (progress?.ruleDay === undefined) updateUnit(unit.id, { ruleDay: today() });
    goStep(unit, 'practice');
  };
  useKeys({ Enter: next });
  return (
    <StepFrame unit={unit} step="rule" footer={<Button label={`Weiter: ${STEP_LABEL.practice}`} wide size="l" onPress={next} testID="step-next" />}>
      <RuleView rule={rule} />
      <T v="small" c="muted">
        Diese Karte steht auch im Nachschlagewerk unter {rule.level}.
      </T>
    </StepFrame>
  );
}
