/**
 * Aussprache: Sätze nachsprechen und Wort für Wort gegen den Soll-Satz prüfen. Die Sätze kommen
 * aus den Beispielsätzen bekannter Wörter und aus den Mini-Dialogen. Ohne Spracherkennung
 * bewertet man sich selbst.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SPEAKWRITE, WORDS } from '@/src/content/pack';
import type { Level } from '@/src/content/schema';
import { checkSpoken } from '@/src/core/reading';
import { useListen } from '@/src/services/listen';
import { speak } from '@/src/services/speech';
import { useKnown, useStudyTimer } from '@/src/state/hooks';
import { logActivity } from '@/src/state/store';
import { Bubble, Button, Card, Chip, Icon, Note, ProgressBar, Screen, T, goBack, space, useKeys, useTheme } from '@/src/ui';
import { SLOW, countWords, levelIndex, useRate, useWorkLevel } from './shared';

type Target = { fr: string; de: string; from: string };
type Result = { ok: boolean; ratio?: number };

const ROUND = 8;

function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Eine Runde Sätze: bis zu fünf Beispielsätze bekannter Wörter, der Rest aus Mini-Dialogen. */
function pickSentences(known: ReadonlySet<string>, work: Level): Target[] {
  const fits = (fr: string) => {
    const n = countWords(fr);
    return n >= 3 && n <= 13;
  };
  const fromWords = shuffle(WORDS.filter((w) => known.has(w.id) && w.ex.fr && fits(w.ex.fr)))
    .slice(0, 5)
    .map((w) => ({ fr: w.ex.fr, de: w.ex.de, from: `Beispiel zu „${w.fr}“` }));
  const lines = (maxLevel: number) =>
    SPEAKWRITE.miniDialogs
      .filter((d) => levelIndex(d.level) <= maxLevel)
      .flatMap((d) => d.lines.filter((l) => fits(l.fr)).map((l) => ({ fr: l.fr, de: l.de, from: `Mini-Dialog „${d.title}“` })));
  const pool = [...shuffle(lines(levelIndex(work))), ...shuffle(lines(3))];
  const picked: Target[] = [...fromWords];
  for (const t of pool) {
    if (picked.length >= ROUND) break;
    if (!picked.some((p) => p.fr === t.fr)) picked.push(t);
  }
  return shuffle(picked);
}

function Heard({ words }: { words: { text: string; ok: boolean }[] }) {
  const { c } = useTheme();
  return (
    <T v="heading" testID="pron-words">
      {words.map((w, i) => (
        <T key={i} v="heading" style={{ color: w.ok ? c.success : c.danger, textDecorationLine: w.ok ? 'none' : 'underline' }}>
          {i ? ' ' : ''}
          {w.text}
        </T>
      ))}
    </T>
  );
}

export function PronounceScreen() {
  useStudyTimer('speak');
  const known = useKnown();
  const work = useWorkLevel();
  const rate = useRate();
  const listen = useListen();
  const [targets, setTargets] = useState<Target[]>(() => pickSentences(known, work.level));
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<(Result | undefined)[]>([]);
  const [check, setCheck] = useState<ReturnType<typeof checkSpoken> | null>(null);
  const [self, setSelf] = useState(false);
  const [finished, setFinished] = useState(false);
  const target = targets[index];

  useEffect(() => {
    if (target && !finished) speak(target.fr, { rate });
    // nur beim Wechsel des Satzes vorsprechen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, targets, finished]);

  useEffect(() => {
    if (!listen.result || !target) return;
    const r = checkSpoken([listen.result.text, ...listen.result.alternatives], target.fr);
    setCheck(r);
    record({ ok: r.understood, ratio: r.ratio });
    // nur auf ein neues Ergebnis reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listen.result]);

  const record = (r: Result) =>
    setResults((list) => {
      const next = [...list];
      const old = next[index];
      // mehrere Versuche: der beste zählt
      next[index] = old && (old.ok || (old.ratio ?? 0) > (r.ratio ?? 0)) ? old : r;
      return next;
    });

  const next = () => {
    if (listen.listening) listen.stop();
    listen.reset();
    setCheck(null);
    setSelf(false);
    if (index + 1 >= targets.length) {
      const all = [...results];
      const correct = all.filter((r) => r?.ok).length;
      logActivity({ kind: 'pronounce', refId: 'saetze', correct, total: targets.length });
      setFinished(true);
    } else setIndex(index + 1);
  };

  const restart = (only?: Target[]) => {
    setTargets(only?.length ? only : pickSentences(known, work.level));
    setIndex(0);
    setResults([]);
    setCheck(null);
    setSelf(false);
    setFinished(false);
  };

  const speakNow = () => {
    setCheck(null);
    listen.reset();
    void listen.start({ hints: target?.fr.split(/\s+/) });
  };

  useKeys({ Enter: results[index] ? next : undefined }, !finished);

  if (finished) {
    const correct = results.filter((r) => r?.ok).length;
    const unsure = targets.filter((_, i) => !results[i]?.ok);
    return (
      <Screen
        back
        title="Aussprache"
        onBack={() => goBack('/sprechen')}
        footer={
          <>
            {unsure.length ? <Button label={`Die ${unsure.length} unsicheren Sätze noch einmal`} variant="soft" wide onPress={() => restart(unsure)} testID="pron-retry" /> : null}
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button label="Neue Runde" variant="outline" flex onPress={() => restart()} testID="pron-again" />
              <Button label="Fertig" flex onPress={() => goBack('/sprechen')} testID="pron-finish" />
            </View>
          </>
        }>
        <Card>
          <T v="title" testID="pron-summary">{`${correct} von ${targets.length} Sätzen verstanden`}</T>
          <T c="muted">{correct === targets.length ? 'Alles verstanden. Sehr gut!' : 'Die Sätze mit dem Pfeil kannst du gleich noch einmal üben. Langsam anhören hilft.'}</T>
        </Card>
        <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
          {targets.map((t, i) => (
            <View key={t.fr} style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, alignItems: 'flex-start' }}>
              <Icon name={results[i]?.ok ? 'check' : 'refresh'} size={18} color={results[i]?.ok ? 'success' : 'warn'} />
              <View style={{ flex: 1 }}>
                <T>{t.fr}</T>
                <T v="small" c="muted">
                  {t.de}
                </T>
              </View>
            </View>
          ))}
        </Card>
      </Screen>
    );
  }

  if (!target) {
    return (
      <Screen back title="Aussprache" onBack={() => goBack('/sprechen')}>
        <Note tone="info">Gerade gibt es keine Sätze zum Nachsprechen.</Note>
      </Screen>
    );
  }

  const result = results[index];
  const canHear = listen.available && !listen.error;

  return (
    <Screen
      back
      title="Aussprache"
      onBack={() => goBack('/sprechen')}
      footer={
        result ? (
          <Button label={index + 1 >= targets.length ? 'Auswertung' : 'Weiter'} wide size="l" onPress={next} testID="pron-next" />
        ) : (
          <Button label="Überspringen" variant="ghost" wide onPress={() => { record({ ok: false, ratio: 0 }); next(); }} testID="pron-skip" />
        )
      }>
      <View style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Chip label={`Satz ${index + 1} von ${targets.length}`} tone="primary" />
          <T v="caption" c="muted">
            {target.from}
          </T>
        </View>
        <ProgressBar value={index / targets.length} />
      </View>

      <Card>
        <T v="heading" testID="pron-target">
          {target.fr}
        </T>
        <T c="muted">{target.de}</T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="Anhören" icon="speaker" variant="soft" size="s" onPress={() => speak(target.fr, { rate })} testID="pron-listen" />
          <Button label="Langsam" icon="slow" variant="soft" size="s" onPress={() => speak(target.fr, { rate: SLOW })} testID="pron-slow" />
        </View>
      </Card>

      {canHear && !self ? (
        <View style={{ gap: space.m }}>
          <Button
            label={listen.listening ? 'Fertig gesprochen' : check ? 'Noch einmal sprechen' : 'Nachsprechen'}
            icon={listen.listening ? 'stop' : 'mic'}
            variant={listen.listening ? 'danger' : 'primary'}
            size="l"
            wide
            onPress={listen.listening ? listen.stop : speakNow}
            testID="pron-mic"
          />
          {listen.listening ? (
            <T c="muted" center testID="pron-partial">
              {listen.partial || 'Ich höre zu …'}
            </T>
          ) : null}
          {check ? (
            <Card>
              <Heard words={check.words} />
              <Note tone={check.understood ? 'success' : 'warn'} icon={check.understood ? 'check' : 'refresh'}>
                <T v="small" testID="pron-verdict">
                  {check.understood
                    ? `Verstanden: ${check.correct} von ${check.total} Wörtern erkannt.`
                    : `Noch nicht ganz: ${check.correct} von ${check.total} Wörtern erkannt. Hör dir den Satz langsam an und versuch es noch einmal.`}
                </T>
              </Note>
              {check.heard ? (
                <T v="small" c="muted">
                  Gehört: {check.heard}
                </T>
              ) : null}
            </Card>
          ) : null}
          <Bubble label="Wie genau ist das?" text="Die Spracherkennung errät oft, was gemeint war. Grün heißt: verstanden. Feine Unterschiede wie Nasallaute hört sie nicht immer. Ab 80 % erkannter Wörter gilt ein Satz als verstanden." />
          <Button label="Ohne Mikrofon: selbst bewerten" variant="ghost" size="s" onPress={() => setSelf(true)} testID="pron-self-open" />
        </View>
      ) : (
        <View style={{ gap: space.m }}>
          {listen.error ? <Note tone="warn">{listen.error}</Note> : !listen.available ? <Note tone="info">Hier gibt es keine Spracherkennung. Sprich den Satz laut nach und vergleiche selbst mit dem Original.</Note> : <Note tone="info">Sprich den Satz laut nach und vergleiche selbst mit dem Original.</Note>}
          {result ? (
            <Note tone={result.ok ? 'success' : 'warn'} icon={result.ok ? 'check' : 'refresh'}>
              <T v="small" testID="pron-verdict">
                {result.ok ? 'Gut. Weiter zum nächsten Satz.' : 'Hör ihn dir langsam an und sprich ihn noch ein paarmal.'}
              </T>
            </Note>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button label="Klang gut" icon="check" flex onPress={() => record({ ok: true, ratio: 1 })} testID="pron-self-good" />
            <Button label="Noch unsicher" variant="soft" flex onPress={() => record({ ok: false, ratio: 0 })} testID="pron-self-unsure" />
          </View>
          {canHear ? <Button label="Mit Mikrofon prüfen" variant="ghost" size="s" icon="mic" onPress={() => setSelf(false)} testID="pron-self-close" /> : null}
        </View>
      )}
    </Screen>
  );
}
