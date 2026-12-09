/**
 * Tab „Lektionen“: oben die aktuelle Einheit als die eine Hauptaktion, daneben der Stand des
 * Kurses mit dem Weg ins Nachschlagewerk. Darunter die Einheiten eines Niveaus als Kacheln:
 * fertige mit Haken, gesperrte ausgegraut mit dem Grund. Themen mit gestiegener Fehlerquote
 * stehen dazwischen zum Wiederholen.
 */
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { RULES, UNITS, UNIT_BY_ID } from '@/src/content/pack';
import type { PackedUnit } from '@/src/content/types';
import { STEPS, STEP_LABEL, currentUnit, errorRate, isUnitDone, minutesFor, nextStep, unitGate, unitsToRevisit, wordsToLearn, type UnitGate } from '@/src/core/grammar/unlock';
import type { UnitProgress } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { useKnown } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Button, Card, Chip, Hero, Icon, PageTitle, ProgressBar, Row, Screen, Split, T, Tile, Tiles, radius, space, useLayout, useTheme } from '@/src/ui';
import { percent, stepDone, stepPath } from './model';

const LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_NAME: Record<Level, string> = {
  A1: 'Einstieg',
  A2: 'Grundlagen',
  B1: 'Mittelstufe',
  B2: 'Obere Mittelstufe',
};

/** Mindestbreite einer Kachel im Raster der Einheiten. */
const TILE_MIN = 260;

const unitsOf = (level: Level): PackedUnit[] => UNITS.filter((u) => u.level === level);

/** Warum eine Einheit gesperrt ist: welche Einheiten vorher abgeschlossen sein müssen. */
function lockReason(gate: UnitGate): string {
  const orders = gate.missingUnits
    .map((id) => UNIT_BY_ID.get(id)?.order)
    .filter((n): n is number => n !== undefined)
    .sort((a, b) => a - b);
  if (orders.length === 0) return 'Noch gesperrt';
  if (orders.length === 1) return `Erst Einheit ${orders[0]} abschließen`;
  return `Erst die Einheiten ${orders.slice(0, -1).join(', ')} und ${orders[orders.length - 1]} abschließen`;
}

export function LessonsHome() {
  const units = useApp((s) => s.units);
  const results = useApp((s) => s.results);
  const known = useKnown();
  const { phone } = useLayout();

  const gates = useMemo(() => new Map(UNITS.map((u) => [u.id, unitGate(u, units, known)])), [units, known]);
  const current = useMemo(() => currentUnit(UNITS, units), [units]);
  const revisit = useMemo(() => unitsToRevisit(UNITS, units, results), [units, results]);
  const done = UNITS.filter((u) => isUnitDone(units.get(u.id))).length;

  // Vorgewählt ist das Niveau der aktuellen Einheit, bis man selbst ein anderes wählt
  const [picked, setPicked] = useState<Level | null>(null);
  const level: Level = picked ?? ((current ?? UNITS[UNITS.length - 1])?.level as Level | undefined) ?? 'A1';
  const list = unitsOf(level);
  const doneHere = list.filter((u) => isUnitDone(units.get(u.id))).length;
  const rulesHere = RULES.filter((r) => r.level === level).length;

  return (
    <Screen tab width="wide">
      <PageTitle title="Lektionen" sub="Grammatik in Themen-Einheiten: entdecken, verstehen, üben." />

      <Split
        stretch
        main={
          current ? (
            <CurrentUnit unit={current} />
          ) : (
            <Hero
              testID="lessons-all-done"
              label="Geschafft"
              title="Alle Einheiten von A1 und A2 geschafft"
              sub="Die Einheiten für B1 und B2 folgen. Bis dahin: wiederholen und im Nachschlagewerk weiterlesen."
              action="Zum Nachschlagewerk"
              actionIcon="book"
              onAction={() => router.push('/regeln')}
            />
          )
        }
        aside={<Course done={done} />}
      />

      {revisit.length > 0 ? (
        <View style={{ gap: space.m }} testID="lessons-revisit">
          <View style={{ gap: 2 }}>
            <T v="heading">Wiederholen empfohlen</T>
            <T v="small" c="muted">
              Bei diesen Themen sind zuletzt mehr Fehler passiert. Eine kurze Runde frischt sie auf.
            </T>
          </View>
          <Tiles min={TILE_MIN}>
            {revisit.map((id) => {
              const unit = UNIT_BY_ID.get(id)!;
              const rate = errorRate(id, results, 10).rate;
              return (
                <Tile
                  key={id}
                  icon="refresh"
                  label={`Einheit ${unit.order} · kurze Runde`}
                  title={unit.title}
                  sub={`${unit.grammar} · zuletzt ${percent(rate)} Fehler`}
                  onPress={() => router.push(stepPath(id, 'practice'))}
                  testID={`revisit-${id}`}
                />
              );
            })}
          </Tiles>
        </View>
      ) : null}

      <View style={{ gap: space.m }}>
        <View
          style={{
            flexDirection: phone ? 'column' : 'row',
            alignItems: phone ? 'stretch' : 'center',
            gap: space.m,
          }}
        >
          <View style={{ flex: phone ? undefined : 1, gap: 2 }}>
            <T v="heading">Einheiten</T>
            <T v="small" c="muted" testID="lessons-level-summary">
              {level} · {LEVEL_NAME[level]}
              {list.length > 0 ? `: ${doneHere} von ${list.length} geschafft` : ''}
            </T>
          </View>
          <LevelSwitch value={level} onChange={setPicked} />
        </View>

        {list.length > 0 ? (
          <Tiles min={TILE_MIN}>
            {list.map((unit) => {
              const gate = gates.get(unit.id)!;
              const p = units.get(unit.id);
              const isCurrent = current?.id === unit.id;
              const sub = gate.status === 'fertig' ? `${unit.grammar} · ${p?.skipped ? 'übersprungen' : p?.bilanz ? `Bilanz ${percent(p.bilanz.score)}` : 'geschafft'}` : unit.grammar;
              return (
                <Tile
                  key={unit.id}
                  icon="book"
                  label={`Einheit ${unit.order}`}
                  title={unit.title}
                  sub={sub}
                  done={gate.status === 'fertig'}
                  locked={gate.status === 'gesperrt' ? lockReason(gate) : undefined}
                  right={isCurrent ? <Chip label="hier weiter" tone="muted" /> : gate.status === 'läuft' ? <Chip label="angefangen" tone="muted" /> : undefined}
                  onPress={() => router.push(`/einheit?id=${unit.id}`)}
                  testID={`unit-${unit.id}`}
                />
              );
            })}
          </Tiles>
        ) : (
          <Card testID="lessons-later" style={{ gap: space.m }}>
            <View style={{ gap: 2 }}>
              <T w="600">Die Einheiten für {level} folgen</T>
              <T v="small" c="muted">
                Die {rulesHere} Regel-Karten für {level} stehen schon im Nachschlagewerk.
              </T>
            </View>
            <Button label={`${level}-Regeln ansehen`} variant="soft" icon="book" onPress={() => router.push(`/regeln?level=${level}`)} testID={level === 'B1' ? 'lessons-b1' : 'lessons-b2'} />
          </Card>
        )}
      </View>
    </Screen>
  );
}

/** Umschalter für das Niveau: ruhig, das gewählte liegt weiß obenauf. */
function LevelSwitch({ value, onChange }: { value: Level; onChange: (level: Level) => void }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: c.surfaceAlt,
        borderRadius: radius.m,
        padding: 3,
      }}
      testID="lessons-levels"
    >
      {LEVELS.map((level) => {
        const on = level === value;
        return (
          <Pressable
            key={level}
            accessibilityRole="button"
            accessibilityLabel={`Niveau ${level}`}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(level)}
            testID={`lessons-level-${level}`}
            style={{
              flex: phone ? 1 : undefined,
              minWidth: 72,
              paddingVertical: 8,
              paddingHorizontal: space.m,
              borderRadius: radius.s,
              alignItems: 'center',
              backgroundColor: on ? c.surface : 'transparent',
            }}
          >
            <T v="small" w={on ? '600' : '400'} c={on ? 'text' : 'muted'}>
              {level}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Stand des Kurses und der Weg ins Nachschlagewerk. */
function Course({ done }: { done: number }) {
  const { c } = useTheme();
  const units = useApp((s) => s.units);
  const perLevel = LEVELS.map((level) => ({ level, list: unitsOf(level) }))
    .filter((x) => x.list.length > 0)
    .map((x) => `${x.level}: ${x.list.filter((u) => isUnitDone(units.get(u.id))).length} von ${x.list.length}`)
    .join(' · ');
  return (
    <Card style={{ flexGrow: 1, justifyContent: 'space-between', gap: space.l }} testID="lessons-course">
      <View style={{ gap: space.m }}>
        <T v="small" w="600" c="muted">
          Dein Kurs
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
          <T v="display" testID="lessons-done-count">
            {done}
          </T>
          <T c="muted" style={{ flexShrink: 1 }}>
            von {UNITS.length} Einheiten geschafft
          </T>
        </View>
        <ProgressBar value={UNITS.length ? done / UNITS.length : 0} />
        <T v="small" c="muted">
          {perLevel}
        </T>
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: c.border }}>
        <Row icon="book" title="Nachschlagewerk" sub={`Alle ${RULES.length} Regel-Karten von A1 bis B2, mit Suche`} onPress={() => router.push('/regeln')} last testID="lessons-rules" />
      </View>
    </Card>
  );
}

/** Die sechs Schritte der Einheit als Balken. Am Laptop steht unter jedem sein Name. */
function Steps({ progress }: { progress: UnitProgress | undefined }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const next = nextStep(progress);
  const doneCount = STEPS.filter((s) => stepDone(progress, s)).length;
  const position = Math.max(0, STEPS.indexOf(next)) + 1;
  return (
    <View style={{ gap: space.s }} accessibilityLabel={`${doneCount} von ${STEPS.length} Schritten erledigt`}>
      <View style={{ flexDirection: 'row', gap: phone ? 4 : space.s }}>
        {STEPS.map((s) => {
          const done = stepDone(progress, s);
          return (
            <View key={s} style={{ flex: 1, gap: 6 }}>
              <View
                style={{
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: done ? c.primary : c.surfaceAlt,
                }}
              />
              {phone ? null : (
                <T v="caption" w={s === next ? '600' : '500'} c={s === next ? 'text' : done ? 'muted' : 'faint'} numberOfLines={1}>
                  {STEP_LABEL[s]}
                </T>
              )}
            </View>
          );
        })}
      </View>
      {phone ? (
        <T v="small" c="muted">
          Schritt {position} von {STEPS.length}: {STEP_LABEL[next]}
        </T>
      ) : null}
    </View>
  );
}

/** Hinweis im Kasten: Für die Übungen fehlen noch Wörter der Einheit. Rechts die leisere der beiden Aktionen. */
function WordsHint({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderRadius: radius.m,
        padding: space.m,
        flexDirection: phone ? 'column' : 'row',
        alignItems: phone ? 'stretch' : 'center',
        gap: space.m,
      }}
      testID="lessons-missing"
    >
      <View
        style={{
          flex: phone ? undefined : 1,
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: space.m,
        }}
      >
        <Icon name="cards" color="muted" />
        <View style={{ flex: 1, gap: 2 }}>
          <T w="600">{title}</T>
          <T v="small" c="muted">
            {text}
          </T>
        </View>
      </View>
      {children}
    </View>
  );
}

/** Die Einheit, an der gerade gearbeitet wird, mit dem nächsten Schritt als Hauptaktion. */
function CurrentUnit({ unit }: { unit: PackedUnit }) {
  const units = useApp((s) => s.units);
  const cards = useApp((s) => s.cards);
  const known = useKnown();
  const { phone } = useLayout();
  const p = units.get(unit.id);
  const gate = useMemo(() => unitGate(unit, units, known), [unit, units, known]);
  const missing = useMemo(() => wordsToLearn(unit, known), [unit, known]);
  const step = nextStep(p);
  const started = p?.dialogDay !== undefined;

  // Übungen nutzen nur gelernte Wörter. Sind zu wenige frei, fehlen erst noch Wörter der Einheit.
  const needWords = gate.poolTooSmall && missing.length > 0 && (step === 'practice' || !started);
  // Stehen die Übungen als Nächstes an, sind die Wörter die Hauptaktion; vorher nur ein Hinweis
  const wordsFirst = needWords && step === 'practice';
  const n = missing.length;
  const minutes = minutesFor(n);
  const learning = missing.filter((id) => cards.has(cardId(id, 'fr-de')) || cards.has(cardId(id, 'de-fr'))).length;
  const learnLabel = learning === n ? 'Lernphase fortsetzen' : `${n} ${n === 1 ? 'Wort' : 'Wörter'} lernen`;
  const learn = () => router.push(`/lernen?mode=woerter&ids=${missing.join(',')}`);
  const proceed = () => router.push(stepPath(unit.id, step));
  const free = `${gate.available.length} von ${unit.exercises.length} Übungen`;

  return (
    <Hero
      testID="lessons-current"
      label={`${started ? 'Du bist mittendrin' : 'Als Nächstes'} · ${unit.level} · Einheit ${unit.order}`}
      title={unit.title}
      sub={unit.grammar}
      action={wordsFirst ? learnLabel : `Weiter: ${STEP_LABEL[step]}`}
      actionSub={wordsFirst ? `ca. ${minutes} Min.` : undefined}
      actionIcon={wordsFirst ? 'cards' : 'forward'}
      onAction={wordsFirst ? learn : proceed}
      actionTestID={wordsFirst ? 'lessons-learn-words' : 'lessons-continue'}
      secondary="Zur Einheit"
      onSecondary={() => router.push(`/einheit?id=${unit.id}`)}
      secondaryTestID="lessons-current-open"
    >
      <Steps progress={p} />
      {needWords ? (
        <WordsHint
          title={`Für die Übungen fehlen dir noch ${n} ${n === 1 ? 'Wort' : 'Wörter'}`}
          text={
            wordsFirst
              ? `Die Übungen nutzen nur Wörter, die du schon gelernt hast. Bisher sind erst ${free} frei.`
              : `Die Übungen nutzen nur Wörter, die du schon gelernt hast (ca. ${minutes} Min. Lernzeit). Mit dem ${STEP_LABEL[step]} kannst du trotzdem schon beginnen.`
          }
        >
          {wordsFirst ? (
            <Button label="Trotzdem üben" variant="outline" size="s" wide={phone} onPress={proceed} testID="lessons-continue" style={phone ? undefined : { alignSelf: 'center' }} />
          ) : (
            <Button label={learnLabel} variant="outline" size="s" icon="cards" wide={phone} onPress={learn} testID="lessons-learn-words" style={phone ? undefined : { alignSelf: 'center' }} />
          )}
        </WordsHint>
      ) : null}
    </Hero>
  );
}
