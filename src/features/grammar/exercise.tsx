/**
 * Eine Grammatik-Übung auf dem Bildschirm: alle Übungstypen, Prüfen, Rückmeldung mit Regel und
 * Lösung zum Anhören. Gebraucht in der Übungsrunde und (ohne Hilfen) im Bilanz-Test.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { parseGaps, wrongIndex } from '@/src/core/grammar/check';
import { TENSE_LABEL } from '@/src/core/grammar/conjugate';
import type { DiffPart } from '@/src/core/text';
import { ai } from '@/src/services/ai';
import { feedback } from '@/src/services/feedback';
import { speak } from '@/src/services/speech';
import { useApp } from '@/src/state/store';
import { Bubble, Button, Chip, Field, IconButton, Note, ProgressBar, Screen, T, radius, space, useKeys, useTheme, type FieldHandle } from '@/src/ui';
import { canSubmit, drillHome, emptyInput, evaluate, prepare, ruleOf, type Input, type Outcome, type Prepared, type RoundItem } from './model';

const TYPE_LABEL: Record<string, string> = {
  cloze: 'Lückentext',
  bank: 'Lückentext mit Wortbank',
  transform: 'Umformen',
  build: 'Satz bauen',
  translate: 'Satz übersetzen',
  recognize: 'Form erkennen',
  dialog: 'Dialog ergänzen',
  error: 'Fehler finden',
  drill: 'Konjugation',
};

export function useRate(): number {
  return useApp((s) => s.settings.rate);
}

/** Lautsprecher-Knopf für einen französischen Satz. */
export function Speaker({ text, label = 'Anhören', testID }: { text: string; label?: string; testID?: string }) {
  const rate = useRate();
  return <IconButton name="speaker" label={label} color="primary" size={36} onPress={() => speak(text, { rate })} testID={testID} />;
}

// ---------- Satz mit Lücken ----------

type Atom = { kind: 'word'; text: string; space: boolean } | { kind: 'gap'; index: number; space: boolean };

/** Zerlegt einen Satz in Wörter und Lücken. Wörter, die an einer Lücke kleben („J'{ai}“), bleiben ohne Abstand. */
function atomsOf(text: string, offset: number): Atom[] {
  const atoms: Atom[] = [];
  let n = 0;
  for (const part of parseGaps(text)) {
    if ('gap' in part) {
      atoms.push({ kind: 'gap', index: offset + n++, space: false });
      continue;
    }
    for (const piece of part.text.split(/(\s+)/)) {
      if (piece === '') continue;
      const last = atoms[atoms.length - 1];
      if (/^\s+$/.test(piece)) {
        if (last) last.space = true;
      } else if (/^[?!:;»]+$/.test(piece) && last?.kind === 'word') {
        // „ici ?“ bricht nicht vor dem Fragezeichen um
        last.text += ` ${piece}`;
        last.space = false;
      } else atoms.push({ kind: 'word', text: piece, space: false });
    }
  }
  return atoms;
}

export const gapCount = (text: string) => parseGaps(text).filter((p) => 'gap' in p).length;

type SlotState = { value: string; expected?: string; state?: 'ok' | 'accent' | 'wrong' };

function Slot({ slot, active, number, onPress, testID }: { slot: SlotState; active: boolean; number?: number; onPress?: () => void; testID?: string }) {
  const { c } = useTheme();
  const bg = slot.state === 'ok' ? c.successSoft : slot.state === 'accent' ? c.warnSoft : slot.state === 'wrong' ? c.dangerSoft : c.surfaceAlt;
  const line = slot.state === 'ok' ? c.success : slot.state === 'accent' ? c.warn : slot.state === 'wrong' ? c.danger : active ? c.primary : c.faint;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={number ? `Lücke ${number}` : 'Lücke'}
      testID={testID}
      style={{ minWidth: 60, minHeight: 34, paddingHorizontal: 8, borderRadius: radius.s, borderBottomWidth: 2, borderBottomColor: line, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      {slot.state === 'wrong' ? (
        <>
          {slot.value ? (
            <T v="heading" w="500" style={{ color: c.danger, textDecorationLine: 'line-through' }}>
              {slot.value}
            </T>
          ) : null}
          <T v="heading" w="700" c="success">
            {slot.expected}
          </T>
        </>
      ) : slot.state === 'accent' ? (
        <T v="heading" w="600" c="warn">
          {slot.expected}
        </T>
      ) : slot.value ? (
        <T v="heading" w="600" c={slot.state === 'ok' ? 'success' : 'text'}>
          {slot.value}
        </T>
      ) : (
        <T v="caption" c="faint">
          {number ?? '…'}
        </T>
      )}
    </Pressable>
  );
}

/** Satz mit Lücken als umbrechende Zeile; `cue` steht in Klammern hinter der ersten Lücke. */
export function GapSentence({ text, offset = 0, slots, active, onSlot, numbered, cue, testID }: { text: string; offset?: number; slots: SlotState[]; active?: number; onSlot?: (index: number) => void; numbered?: boolean; cue?: string; testID?: string }) {
  const atoms = useMemo(() => atomsOf(text, offset), [text, offset]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 8 }} testID={testID}>
      {atoms.map((a, i) => (
        <View key={i} style={{ marginRight: a.space ? 6 : 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {a.kind === 'word' ? (
            <T v="heading" w="500">
              {a.text}
            </T>
          ) : (
            <>
              <Slot slot={slots[a.index] ?? { value: '' }} active={active === a.index} number={numbered ? a.index + 1 : undefined} onPress={onSlot ? () => onSlot(a.index) : undefined} testID={`gap-${a.index}`} />
              {cue && a.index === 0 ? (
                <T v="body" c="muted">
                  ({cue})
                </T>
              ) : null}
            </>
          )}
        </View>
      ))}
    </View>
  );
}

/** Lösung mit markierten Stellen, die in der Eingabe fehlten oder falsch waren. */
export function DiffText({ parts, v = 'body' }: { parts: DiffPart[]; v?: 'body' | 'heading' }) {
  const { c } = useTheme();
  return (
    <T v={v} w="600">
      {parts.map((p, i) => (
        <T key={i} v={v} w="600" style={p.ok ? undefined : { color: c.danger, textDecorationLine: 'underline' }}>
          {p.text}
        </T>
      ))}
    </T>
  );
}

/** Kachel (Satz bauen) oder Wort zum Antippen (Fehler finden). */
function Tile({ label, onPress, selected, ghost, tone, testID }: { label: string; onPress?: () => void; selected?: boolean; ghost?: boolean; tone?: 'ok' | 'wrong' | 'here'; testID?: string }) {
  const { c } = useTheme();
  const border = tone === 'ok' ? c.success : tone === 'wrong' ? c.danger : tone === 'here' ? c.warn : selected ? c.primary : c.border;
  const bg = tone === 'ok' ? c.successSoft : tone === 'wrong' ? c.dangerSoft : tone === 'here' ? c.warnSoft : selected ? c.primarySoft : c.surface;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress || ghost}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({
        paddingHorizontal: 12,
        minHeight: 44,
        justifyContent: 'center',
        borderRadius: radius.m,
        borderWidth: 1,
        borderColor: ghost ? c.surfaceAlt : border,
        backgroundColor: ghost ? c.surfaceAlt : bg,
        opacity: pressed ? 0.7 : 1,
      })}>
      <T v="body" w="500" style={{ opacity: ghost ? 0 : 1 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Auswahl (Wortbank, Form erkennen) mit Nummer für die Tastatur. */
function Option({ label, index, selected, state, onPress, testID }: { label: string; index: number; selected: boolean; state?: 'ok' | 'wrong'; onPress?: () => void; testID?: string }) {
  const { c } = useTheme();
  const border = state === 'ok' ? c.success : state === 'wrong' ? c.danger : selected ? c.primary : c.border;
  const bg = state === 'ok' ? c.successSoft : state === 'wrong' ? c.dangerSoft : selected ? c.primarySoft : c.surface;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.m, borderWidth: selected || state ? 2 : 1, borderColor: border, backgroundColor: bg, opacity: pressed ? 0.8 : 1 })}>
      {Platform.OS === 'web' ? (
        <T v="caption" c="faint" style={{ width: 12 }}>
          {index + 1}
        </T>
      ) : null}
      <T style={{ flex: 1 }} w={selected ? '600' : '400'}>
        {label}
      </T>
    </Pressable>
  );
}

function German({ text, label }: { text: string; label?: string }) {
  if (!text) return null;
  return (
    <T v="small" c="muted" testID="exercise-de">
      {label ? `${label}: ` : ''}
      {text}
    </T>
  );
}

// ---------- Ansicht je Übungstyp ----------

type BodyProps = {
  item: RoundItem;
  prepared: Prepared;
  input: Input;
  setInput: (update: (prev: Input) => Input) => void;
  outcome: Outcome | null;
  mode: 'practice' | 'bilanz';
  active: number;
  setActive: (index: number) => void;
  field: React.RefObject<FieldHandle | null>;
  onEnter: () => void;
};

/**
 * Eingabefeld mit Akzent-Leiste. Enter (Return) im Feld prüft oder springt zur nächsten Lücke;
 * ohne Feld im Fokus übernimmt useKeys.
 */
function Typing({ value, onChange, field, onEnter, placeholder, label, testID }: { value: string; onChange: (text: string) => void; field: React.RefObject<FieldHandle | null>; onEnter: () => void; placeholder: string; label?: string; testID: string }) {
  return (
    <View style={{ gap: space.xs }}>
      {label ? (
        <T v="caption" c="muted">
          {label}
        </T>
      ) : null}
      <Field
        ref={field}
        value={value}
        onChangeText={onChange}
        accents
        placeholder={placeholder}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={onEnter}
        testID={testID}
        // im Browser bleibt das Feld nach Enter fokussiert (nächste Lücke); auf dem iPhone sorgt submitBehavior dafür
        {...(Platform.OS === 'web' ? ({ blurOnSubmit: false } as object) : null)}
      />
    </View>
  );
}

function slotsOf(prepared: Prepared, input: Input, outcome: Outcome | null): SlotState[] {
  return prepared.gaps.map((answers, i) => {
    const check = outcome?.gapChecks[i];
    const value = input.gaps[i] ?? '';
    if (!check) return { value };
    return { value: value.trim(), expected: check.expected, state: check.kind === 'correct' ? 'ok' : check.kind === 'accent' ? 'accent' : 'wrong' };
  });
}

function ExerciseBody(props: BodyProps) {
  const { item, prepared, input, setInput, outcome, mode, active, setActive, field, onEnter } = props;
  const done = outcome !== null;
  const hint = mode === 'practice' && item.kind === 'exercise' ? <Bubble text={item.ex.hint} /> : null;

  if (item.kind === 'drill') {
    const { drill } = item;
    return (
      <View style={{ gap: space.l }}>
        <View style={{ gap: space.xs }}>
          <T v="caption" c="muted">
            Konjugiere im {TENSE_LABEL[drill.tense]}
            {drill.tense === 'imperatif' ? ' (Aufforderung)' : ''}
          </T>
          <T v="title" testID="drill-prompt">
            {drill.verb}
          </T>
          <T v="heading" c="primary">
            {drill.tense === 'imperatif' ? `an „${drill.label}“` : `${drill.label} …`}
          </T>
        </View>
        {done ? null : <Typing value={input.text} onChange={(text) => setInput((p) => ({ ...p, text }))} field={field} onEnter={onEnter} placeholder={drill.tense === 'imperatif' ? 'Form eintippen' : `${drill.label} …`} testID="exercise-input" />}
      </View>
    );
  }

  const { ex } = item;
  switch (ex.type) {
    case 'cloze':
    case 'bank': {
      const slots = slotsOf(prepared, ex.type === 'bank' ? { ...input, gaps: [prepared.bank[input.choice ?? -1] ?? ''] } : input, outcome);
      const many = prepared.gaps.length > 1;
      return (
        <View style={{ gap: space.l }}>
          <GapSentence text={ex.fr} slots={slots} active={done ? -1 : active} numbered={many} onSlot={done || ex.type === 'bank' ? undefined : (i) => (setActive(i), field.current?.focus())} cue={ex.type === 'cloze' ? ex.cue : undefined} testID="exercise-sentence" />
          <German text={ex.de} />
          {hint}
          {done ? null : ex.type === 'bank' ? (
            <View style={{ gap: space.s }}>
              {prepared.bank.map((option, i) => (
                <Option key={i} label={option} index={i} selected={input.choice === i} onPress={() => setInput((p) => ({ ...p, choice: i }))} testID={`bank-${i}`} />
              ))}
            </View>
          ) : (
            <Typing
              value={input.gaps[active] ?? ''}
              onChange={(text) => setInput((p) => ({ ...p, gaps: p.gaps.map((g, i) => (i === active ? text : g)) }))}
              field={field}
              onEnter={onEnter}
              placeholder="Lücke ausfüllen"
              label={many ? `Lücke ${active + 1} von ${prepared.gaps.length}` : undefined}
              testID="exercise-input"
            />
          )}
        </View>
      );
    }
    case 'dialog': {
      const slots = slotsOf(prepared, input, outcome);
      let offset = 0;
      return (
        <View style={{ gap: space.m }}>
          <T v="small" c="muted">
            Ergänze die fehlenden Wörter.
          </T>
          {ex.lines.map((line, i) => {
            const start = offset;
            offset += gapCount(line.fr);
            return (
              <Bubbled key={i} who={line.who} alt={i % 2 === 1}>
                <GapSentence text={line.fr} offset={start} slots={slots} active={done ? -1 : active} numbered={prepared.gaps.length > 1} onSlot={done ? undefined : (g) => (setActive(g), field.current?.focus())} testID={`dialog-line-${i}`} />
                <German text={line.de} />
              </Bubbled>
            );
          })}
          {hint}
          {done ? null : (
            <Typing
              value={input.gaps[active] ?? ''}
              onChange={(text) => setInput((p) => ({ ...p, gaps: p.gaps.map((g, i) => (i === active ? text : g)) }))}
              field={field}
              onEnter={onEnter}
              placeholder="Lücke ausfüllen"
              label={prepared.gaps.length > 1 ? `Lücke ${active + 1} von ${prepared.gaps.length}` : undefined}
              testID="exercise-input"
            />
          )}
        </View>
      );
    }
    case 'transform':
      return (
        <View style={{ gap: space.l }}>
          <T w="600">{ex.task}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <T v="heading" w="500" style={{ flex: 1 }} testID="exercise-sentence">
              {ex.from}
            </T>
            <Speaker text={ex.from} />
          </View>
          <German text={ex.de} label="Gemeint ist" />
          {hint}
          {done ? null : <Typing value={input.text} onChange={(text) => setInput((p) => ({ ...p, text }))} field={field} onEnter={onEnter} placeholder="Neuer Satz auf Französisch" testID="exercise-input" />}
        </View>
      );
    case 'translate':
      return (
        <View style={{ gap: space.l }}>
          <T v="caption" c="muted">
            Übersetze ins Französische
          </T>
          <T v="heading" w="500" testID="exercise-sentence">
            {ex.de}
          </T>
          {hint}
          {done ? null : <Typing value={input.text} onChange={(text) => setInput((p) => ({ ...p, text }))} field={field} onEnter={onEnter} placeholder="Auf Französisch" testID="exercise-input" />}
        </View>
      );
    case 'build':
      return <BuildBody {...props} hint={hint} />;
    case 'recognize': {
      return (
        <View style={{ gap: space.l }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <T v="heading" w="500" style={{ flex: 1 }} testID="exercise-sentence">
              {ex.fr}
            </T>
            <Speaker text={ex.fr} />
          </View>
          {done ? <German text={ex.de} /> : null}
          <T w="600">{ex.question}</T>
          <View style={{ gap: space.s }}>
            {ex.options.map((option, i) => (
              <Option
                key={i}
                label={option}
                index={i}
                selected={input.choice === i}
                state={done ? (i === ex.correct ? 'ok' : i === input.choice ? 'wrong' : undefined) : undefined}
                onPress={done ? undefined : () => setInput((p) => ({ ...p, choice: i }))}
                testID={`option-${i}`}
              />
            ))}
          </View>
          {hint}
        </View>
      );
    }
    case 'error':
      return <ErrorBody {...props} hint={hint} />;
  }
}

/** Sprechblase einer Dialogzeile. */
export function Bubbled({ who, alt, active, children }: { who?: string; alt?: boolean; active?: boolean; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: active ? c.primarySoft : alt ? c.surfaceAlt : c.surface, borderRadius: radius.l, borderWidth: alt && !active ? 0 : 1, borderColor: active ? c.primary : c.border, padding: space.m, gap: space.xs }}>
      {who ? (
        <T v="caption" w="700" c={active ? 'primary' : 'muted'}>
          {who}
        </T>
      ) : null}
      {children}
    </View>
  );
}

function BuildBody({ item, prepared, input, setInput, outcome, hint }: BodyProps & { hint: ReactNode }) {
  const { c } = useTheme();
  if (item.kind !== 'exercise' || item.ex.type !== 'build') return null;
  const done = outcome !== null;
  const used = new Set(input.tiles);
  return (
    <View style={{ gap: space.l }}>
      <T v="caption" c="muted">
        Bring die Wörter in die richtige Reihenfolge
      </T>
      <T v="heading" w="500" testID="exercise-sentence">
        {item.ex.de}
      </T>
      {hint}
      <View
        testID="build-answer"
        style={{ minHeight: 60, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, paddingVertical: space.s, borderBottomWidth: 2, borderBottomColor: done ? (outcome.correct ? c.success : c.danger) : c.border }}>
        {input.tiles.map((t, i) => (
          <Tile key={`${t}-${i}`} label={prepared.tiles[t]} onPress={done ? undefined : () => setInput((p) => ({ ...p, tiles: p.tiles.filter((x) => x !== t) }))} testID={`build-chosen-${i}`} />
        ))}
        {prepared.end.trim() && input.tiles.length > 0 ? <T v="heading">{prepared.end.trim()}</T> : null}
      </View>
      {done ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {prepared.tiles.map((t, i) => (
            <Tile key={i} label={t} ghost={used.has(i)} onPress={() => setInput((p) => ({ ...p, tiles: [...p.tiles, i] }))} testID={`tile-${i}`} />
          ))}
        </View>
      )}
    </View>
  );
}

function ErrorBody({ item, prepared, input, setInput, outcome, field, onEnter, hint }: BodyProps & { hint: ReactNode }) {
  if (item.kind !== 'exercise' || item.ex.type !== 'error') return null;
  const done = outcome !== null;
  const tapped = input.token !== null ? prepared.tokens[input.token] : null;
  const wrong = wrongIndex(item.ex);
  return (
    <View style={{ gap: space.l }}>
      <T v="caption" c="muted">
        Ein Wort ist falsch. Tipp es an und korrigiere es.
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }} testID="exercise-sentence">
        {prepared.tokens.map((t, i) => (
          <Tile
            key={i}
            label={t}
            selected={input.token === i}
            // nach dem Prüfen: gefundenes Wort grün, falsch angetipptes rot, die eigentliche Fehlerstelle gelb
            tone={done ? (i === wrong ? (outcome.tokenOk ? 'ok' : 'here') : input.token === i ? 'wrong' : undefined) : undefined}
            onPress={
              done
                ? undefined
                : () => {
                    setInput((p) => ({ ...p, token: i }));
                    setTimeout(() => field.current?.focus(), 50);
                  }
            }
            testID={`token-${i}`}
          />
        ))}
      </View>
      <German text={item.ex.de} label="Gemeint ist" />
      {hint}
      {done || tapped === null ? null : (
        <Typing value={input.text} onChange={(text) => setInput((p) => ({ ...p, text }))} field={field} onEnter={onEnter} placeholder={`statt „${tapped.replace(/[.,!?;:]+$/, '')}“`} label="Richtig heißt es:" testID="exercise-input" />
      )}
    </View>
  );
}

// ---------- Rückmeldung ----------

/** Was falsch war, in einem Satz. */
function whatWent(item: RoundItem, outcome: Outcome, prepared: Prepared): string | null {
  if (item.kind === 'drill') return outcome.given ? `Deine Antwort: „${outcome.given}“` : 'Keine Antwort.';
  const { ex } = item;
  switch (ex.type) {
    case 'cloze':
    case 'bank':
    case 'dialog': {
      const i = outcome.gapChecks.findIndex((c) => !c.correct);
      if (i < 0) return null;
      const given = ex.type === 'bank' ? outcome.given : outcome.given.split(' · ')[i] ?? '';
      const many = prepared.gaps.length > 1 ? ` in Lücke ${i + 1}` : '';
      return given ? `„${given}“ passt nicht${many}, richtig ist „${outcome.gapChecks[i].expected}“.` : `Richtig wäre${many} „${outcome.gapChecks[i].expected}“.`;
    }
    case 'transform':
    case 'translate':
      return outcome.given ? `Deine Antwort: „${outcome.given}“` : 'Keine Antwort.';
    case 'build':
      return outcome.given ? `Deine Reihenfolge: „${outcome.given}“` : 'Keine Wörter gewählt.';
    case 'recognize':
      return `Richtig ist: „${ex.options[ex.correct]}“.`;
    case 'error':
      if (!outcome.tokenOk) return `Der Fehler steckt in „${ex.wrong}“, richtig ist „${ex.fix}“.`;
      return `Das falsche Wort hast du gefunden. Richtig heißt es „${ex.fix}“.`;
  }
}

/** Die Regel in einem Satz: aus der Übung, beim Drill aus Verb, Person und Zeit. */
function explainOf(item: RoundItem, outcome: Outcome): string {
  if (item.kind === 'exercise') return item.ex.explain;
  const { drill } = item;
  if (drill.tense === 'imperatif') return `Die Aufforderung an „${drill.label}“ heißt „${outcome.solution}“.`;
  return `${drill.verb} im ${TENSE_LABEL[drill.tense]}: „${outcome.solution}“.`;
}

function FeedbackPanel({ item, outcome, prepared, onSelf }: { item: RoundItem; outcome: Outcome; prepared: Prepared; onSelf: () => void }) {
  const rule = ruleOf(drillHome(item));
  const accent = outcome.correct && outcome.kind === 'accent';
  const tone = outcome.correct ? (accent ? 'warn' : 'success') : 'danger';
  const title = outcome.correct ? (outcome.self ? 'Als richtig gezählt' : accent ? 'Richtig, achte auf die Akzente' : 'Richtig!') : 'Nicht ganz';
  const ex = item.kind === 'exercise' ? item.ex : null;
  const typed = ex && (ex.type === 'transform' || ex.type === 'translate');
  const accentGap = accent ? outcome.gapChecks.find((c) => c.kind === 'accent') : undefined;
  const others = ex?.type === 'translate' ? ex.answers.filter((a) => a !== outcome.solution) : [];
  return (
    <View style={{ gap: space.s }} testID="exercise-feedback">
      <Note tone={tone} icon={outcome.correct ? 'check' : 'alert'} title={title}>
        <View style={{ gap: 4 }}>
          {!outcome.correct ? <T v="small">{whatWent(item, outcome, prepared)}</T> : null}
          {accentGap ? <T v="small">Geschrieben wird „{accentGap.expected}“.</T> : null}
          {!outcome.correct ? (
            <T v="small" testID="exercise-explain">
              {explainOf(item, outcome)}
            </T>
          ) : null}
          {outcome.why ? <T v="small">{outcome.why}</T> : null}
        </View>
      </Note>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {ex?.type === 'dialog' ? (
          // die Lücken im Dialog zeigen die Lösung schon; hier nur zum Anhören
          <T v="small" c="muted" style={{ flex: 1 }}>
            Ganzen Dialog anhören
          </T>
        ) : (
          <View style={{ flex: 1, gap: 2 }}>
            {typed && !outcome.correct && outcome.given ? (
              <DiffText parts={outcome.check.diff} />
            ) : (
              <T w="600" testID="exercise-solution">
                {outcome.solution}
              </T>
            )}
            {outcome.german ? (
              <T v="small" c="muted">
                {outcome.german}
              </T>
            ) : null}
          </View>
        )}
        <Speaker text={outcome.solution} label="Lösung anhören" testID="exercise-listen" />
      </View>
      {others.length > 0 && !outcome.correct ? (
        <T v="small" c="muted">
          Auch richtig: {others.join(' · ')}
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {!outcome.correct && rule ? <Button label={`Regel: ${rule.title}`} icon="book" variant="ghost" size="s" onPress={() => router.push(`/regel?id=${rule.id}`)} testID="exercise-rule" style={{ paddingHorizontal: 0 }} /> : null}
        {outcome.uncertain && !outcome.correct ? <Button label="War meine Antwort auch richtig?" variant="soft" size="s" onPress={onSelf} testID="exercise-self" /> : null}
      </View>
    </View>
  );
}

// ---------- Ablauf einer Übung ----------

/**
 * Eine Übung als ganze Seite. In der Übungsrunde: prüfen, Rückmeldung, weiter. Im Bilanz-Test:
 * ohne Hinweise und ohne Rückmeldung, die Antwort geht sofort weiter.
 */
export function ExercisePlayer({
  item,
  mode,
  position,
  total,
  title,
  onClose,
  onDone,
}: {
  item: RoundItem;
  mode: 'practice' | 'bilanz';
  position: number;
  total: number;
  title: string;
  onClose: () => void;
  onDone: (outcome: Outcome) => void;
}) {
  const prepared = useMemo(() => prepare(item), [item]);
  const [input, setInputState] = useState<Input>(() => emptyInput(prepared));
  const [active, setActive] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const field = useRef<FieldHandle>(null);
  const ready = canSubmit(item, input);
  const typing = item.kind === 'drill' || ['cloze', 'dialog', 'transform', 'translate'].includes(item.ex.type);

  useEffect(() => {
    alive.current = true;
    const t = typing ? setTimeout(() => field.current?.focus(), 150) : undefined;
    return () => {
      alive.current = false;
      if (t) clearTimeout(t);
    };
  }, [typing]);

  const setInput = (update: (prev: Input) => Input) => setInputState(update);

  const submit = async (giveUp = false) => {
    if (outcome || busy.current) return;
    if (!giveUp && !ready) return;
    let o = evaluate(item, giveUp ? emptyInput(prepared) : input, prepared);
    field.current?.blur();
    if (mode === 'bilanz') {
      onDone(o);
      return;
    }
    if (o.uncertain && item.kind === 'exercise' && item.ex.type === 'translate') {
      busy.current = true;
      setChecking(true);
      const answer = await ai({ kind: 'translation', de: item.ex.de, solutions: item.ex.answers, given: o.given });
      busy.current = false;
      if (!alive.current) return;
      setChecking(false);
      if (answer) o = answer.ok ? { ...o, correct: true, kind: 'correct', uncertain: false, why: answer.why || undefined } : { ...o, uncertain: false, why: answer.why || undefined };
    }
    setOutcome(o);
    feedback(o.correct ? 'ok' : 'wrong');
  };

  const gaps = prepared.gaps.length;
  const onEnter = () => {
    if (outcome) {
      onDone(outcome);
      return;
    }
    // mehrere Lücken: Enter springt zur nächsten leeren Lücke, an der letzten wird geprüft
    if (gaps > 1 && item.kind === 'exercise' && item.ex.type !== 'bank' && (input.gaps[active] ?? '').trim() !== '') {
      for (let k = 1; k < gaps; k++) {
        const j = (active + k) % gaps;
        if ((input.gaps[j] ?? '').trim() === '') {
          setActive(j);
          field.current?.focus();
          return;
        }
      }
    }
    void submit();
  };
  const choose = (i: number) => () => {
    if (outcome || item.kind !== 'exercise') return;
    const count = item.ex.type === 'bank' ? prepared.bank.length : item.ex.type === 'recognize' ? item.ex.options.length : 0;
    if (i < count) setInput((p) => ({ ...p, choice: i }));
  };
  useKeys({ Enter: onEnter, '1': choose(0), '2': choose(1), '3': choose(2), '4': choose(3) });

  const label = item.kind === 'drill' ? TYPE_LABEL.drill : TYPE_LABEL[item.ex.type];
  const footer = outcome ? (
    <>
      <FeedbackPanel item={item} outcome={outcome} prepared={prepared} onSelf={() => setOutcome((o) => (o ? { ...o, correct: true, kind: 'correct', self: true } : o))} />
      <Button label={position + 1 >= total ? 'Fertig' : 'Weiter'} wide size="l" onPress={() => onDone(outcome)} testID="exercise-next" />
    </>
  ) : (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <Button label="Weiß ich nicht" variant="outline" flex onPress={() => void submit(true)} disabled={checking} testID="exercise-skip" />
      <Button label={mode === 'bilanz' ? 'Weiter' : 'Prüfen'} flex disabled={!ready} loading={checking} onPress={() => void submit()} testID="exercise-check" />
    </View>
  );

  return (
    <Screen
      close
      title={title}
      onBack={onClose}
      right={
        <T c="muted" style={{ paddingRight: space.s }} testID="exercise-count">
          {position + 1} / {total}
        </T>
      }
      footer={footer}>
      <ProgressBar value={total ? position / total : 0} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Chip label={label} tone="primary" />
        {item.kind === 'exercise' && item.context === 'mix' ? <Chip label="Aus einem früheren Thema" tone="info" icon="refresh" /> : null}
      </View>
      <View testID={`ex-${item.key}`}>
        <ExerciseBody item={item} prepared={prepared} input={input} setInput={setInput} outcome={outcome} mode={mode} active={active} setActive={setActive} field={field} onEnter={onEnter} />
      </View>
    </Screen>
  );
}

/** Für Listen von Ergebnissen: Lösung und Erklärung einer Übung. */
export function SolutionRow({ item, outcome, children }: { item: RoundItem; outcome: Outcome; children?: ReactNode }) {
  const rule = ruleOf(drillHome(item));
  return (
    <View style={{ gap: 4, paddingVertical: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="600">{outcome.solution}</T>
          {outcome.german ? (
            <T v="small" c="muted">
              {outcome.german}
            </T>
          ) : null}
        </View>
        <Speaker text={outcome.solution} />
      </View>
      <T v="small" c="danger">
        {outcome.given ? `Deine Antwort: ${outcome.given}` : 'Keine Antwort'}
      </T>
      <T v="small">{explainOf(item, outcome)}</T>
      {rule ? (
        <Pressable onPress={() => router.push(`/regel?id=${rule.id}`)} hitSlop={6} accessibilityRole="link">
          <T v="small" c="primary" w="600">
            Regel: {rule.title}
          </T>
        </Pressable>
      ) : null}
      {children}
    </View>
  );
}

