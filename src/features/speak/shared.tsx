/**
 * Gemeinsame Bausteine für Sprechen & Schreiben: KI-Zustand, Niveau, nützliche Sätze,
 * Satzkarten aus Fehlern, neue Wörter als Karten, Eingabe per Mikrofon oder Tastatur.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { WORDS } from '@/src/content/pack';
import { LEVELS, type Level } from '@/src/content/schema';
import { clozeOf } from '@/src/core/correction';
import { estimatedLevel, unlockedLevels } from '@/src/core/motivation/progress';
import type { SentenceCard } from '@/src/core/types';
import { cardId } from '@/src/core/vocab/machine';
import { aiAvailable } from '@/src/services/ai';
import { useListen } from '@/src/services/listen';
import { speak } from '@/src/services/speech';
import { useLevelInput } from '@/src/state/hooks';
import { addCustomWord, addSentence, introduce, useApp } from '@/src/state/store';
import { Button, Card, Chip, Field, Icon, IconButton, Note, T, radius, space, useTheme, type FieldHandle } from '@/src/ui';

export type Phrase = { fr: string; de: string };
export type ErrorItem = { quote: string; fix: string; why: string };

/** Tempo für „langsamer“ */
export const SLOW = 0.7;

export function useRate(): number {
  return useApp((s) => s.settings.rate);
}

/** Ist eine KI verbunden? null, solange die Antwort des Servers aussteht. */
export function useAi(): boolean | null {
  const url = useApp((s) => s.profile?.remote?.url);
  const token = useApp((s) => s.profile?.remote?.token);
  const [ok, setOk] = useState<boolean | null>(url ? null : false);
  useEffect(() => {
    if (!url) {
      setOk(false);
      return undefined;
    }
    let alive = true;
    setOk(null);
    void aiAvailable().then((value) => {
      if (alive) setOk(value);
    });
    return () => {
      alive = false;
    };
  }, [url, token]);
  return ok;
}

/** Niveau, auf dem gerade gearbeitet wird: das höchste freigeschaltete. */
export function useWorkLevel(): { level: Level; label: string; detail: string } {
  const input = useLevelInput();
  return useMemo(() => {
    const unlocked = unlockedLevels(input);
    const level = [...LEVELS].reverse().find((l) => unlocked[l]) ?? 'A1';
    return { level, ...estimatedLevel(input) };
  }, [input]);
}

export const levelIndex = (level: Level) => LEVELS.indexOf(level);
export const isLater = (level: Level, work: Level) => levelIndex(level) > levelIndex(work);

/** Wörter zählen wie im DELF: alles zwischen zwei Leerzeichen, das Buchstaben oder Ziffern enthält. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[0-9A-Za-zÀ-ÖØ-öø-ÿŒœ]/.test(w)).length;
}

/** Sätze eines Texts (für „eigenen Satz als Satzkarte speichern“). */
export function sentencesOf(text: string): string[] {
  return (text.match(/[^.!?…\n]+[.!?…]*/g) ?? []).map((s) => s.trim()).filter((s) => countWords(s) >= 2);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Dauer in Worten: „unter 1 Minute“, „4 Minuten“. */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return 'unter 1 Minute';
  const m = Math.round(seconds / 60);
  return m === 1 ? '1 Minute' : `${m} Minuten`;
}

export function formatDate(at: number): string {
  return new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Niveau-Marke, darunter „später“ für Aufgaben über dem eigenen Niveau. */
export function LevelChips({ level, work, done }: { level: Level; work: Level; done?: boolean }) {
  const later = isLater(level, work);
  return (
    <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {done ? <Chip label="gemacht" tone="success" icon="check" /> : null}
      <Chip label={level} tone={later ? 'muted' : 'primary'} />
      {later ? <Chip label="später" tone="warn" /> : null}
    </View>
  );
}

/** Hinweis, wenn eine Aufgabe über dem eigenen Niveau liegt. Sperrt nichts. */
export function LaterNote({ level, work }: { level: Level; work: Level }) {
  if (!isLater(level, work)) return null;
  return (
    <Note tone="warn" icon="info">
      {`Diese Aufgabe ist auf ${level}, du arbeitest gerade auf ${work}. Probier sie gern, sie darf schwer sein.`}
    </Note>
  );
}

/** Französischer Satz mit Übersetzung und Lautsprecher, optional „Übernehmen“ und „Als Satzkarte speichern“. */
export function PhraseRow({ phrase, onUse, save, testID, last }: { phrase: Phrase; onUse?: () => void; save?: SentenceCard['source']; testID?: string; last?: boolean }) {
  const { c } = useTheme();
  const rate = useRate();
  return (
    <View style={{ gap: space.xs, paddingVertical: space.s, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T>{phrase.fr}</T>
          <T v="small" c="muted">
            {phrase.de}
          </T>
        </View>
        <IconButton name="speaker" label="Anhören" color="primary" size={36} onPress={() => speak(phrase.fr, { rate })} testID={testID ? `${testID}-speak` : undefined} />
      </View>
      {onUse || save ? (
        <View style={{ flexDirection: 'row', gap: space.s, flexWrap: 'wrap' }}>
          {onUse ? <Button label="Übernehmen" size="s" variant="soft" icon="pen" onPress={onUse} testID={testID ? `${testID}-use` : undefined} /> : null}
          {save ? <SaveSentence fr={phrase.fr} de={phrase.de} source={save} testID={testID ? `${testID}-save` : undefined} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Liste nützlicher Sätze in einer Karte. */
export function PhraseList({ phrases, onUse, save, testPrefix }: { phrases: readonly Phrase[]; onUse?: (p: Phrase) => void; save?: SentenceCard['source']; testPrefix: string }) {
  return (
    <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
      {phrases.map((p, i) => (
        <PhraseRow key={`${i}-${p.fr}`} phrase={p} onUse={onUse ? () => onUse(p) : undefined} save={save} testID={`${testPrefix}-${i}`} last={i === phrases.length - 1} />
      ))}
    </Card>
  );
}

/** Knopf „Als Satzkarte speichern“; danach die Bestätigung. */
export function SaveSentence({ fr, de, note, cloze, source, testID }: { fr: string; de: string; note?: string; cloze?: string; source: SentenceCard['source']; testID?: string }) {
  const sentences = useApp((s) => s.sentences);
  const [saved, setSaved] = useState(false);
  const exists = useMemo(() => [...sentences.values()].some((s) => s.fr === fr.trim()), [sentences, fr]);
  if (saved || exists)
    return <Chip label={saved ? 'Gespeichert, kommt ab morgen im Vokabeltrainer' : 'Schon als Satzkarte gespeichert'} tone="success" icon="check" testID={testID ? `${testID}-done` : undefined} />;
  return (
    <Button
      label="Als Satzkarte speichern"
      size="s"
      variant="soft"
      icon="plus"
      onPress={() => {
        addSentence({ fr: fr.trim(), de: de.trim(), note: note?.trim() || undefined, cloze, source });
        setSaved(true);
      }}
      testID={testID}
    />
  );
}

/** Ein Fehler: Original durchgestrichen, Verbesserung, Erklärung, „Als Satzkarte speichern“. */
export function ErrorCard({ error, source, testID }: { error: ErrorItem; source: SentenceCard['source']; testID: string }) {
  const fix = error.fix.trim().replace(/\s+/g, ' ');
  return (
    <Card testID={testID}>
      <T c="danger" style={{ textDecorationLine: 'line-through' }}>
        {error.quote}
      </T>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start' }}>
        <Icon name="forward" size={18} color="success" />
        <T c="success" w="600" style={{ flex: 1 }}>
          {fix}
        </T>
      </View>
      <T v="small" c="muted">
        {error.why}
      </T>
      <SaveSentence fr={fix} de={`Verbessere: „${error.quote}“`} note={error.why} cloze={clozeOf(error.quote, fix)} source={source} testID={`${testID}-save`} />
    </Card>
  );
}

export function ErrorList({ errors, source, testPrefix }: { errors: readonly ErrorItem[]; source: SentenceCard['source']; testPrefix: string }) {
  if (errors.length === 0)
    return (
      <Note tone="success" icon="check">
        Keine wichtigen Fehler gefunden.
      </Note>
    );
  return (
    <View style={{ gap: space.s }}>
      {errors.map((e, i) => (
        <ErrorCard key={`${i}-${e.quote}`} error={e} source={source} testID={`${testPrefix}-${i}`} />
      ))}
    </View>
  );
}

const WORD_BY_FR = new Map(WORDS.map((w) => [w.fr.toLowerCase(), w]));

/** Neue Wörter aus einem Gespräch oder einer Korrektur, einzeln als Karte speicherbar. */
export function NewWords({ words, testPrefix }: { words: readonly Phrase[]; testPrefix: string }) {
  const cards = useApp((s) => s.cards);
  const custom = useApp((s) => s.customWords);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  if (words.length === 0) return null;
  const hasCard = (p: Phrase) => {
    const entry = WORD_BY_FR.get(p.fr.toLowerCase());
    if (entry) return cards.has(cardId(entry.id, 'fr-de')) || cards.has(cardId(entry.id, 'de-fr'));
    return [...custom.values()].some((w) => w.fr.toLowerCase() === p.fr.toLowerCase());
  };
  const save = (p: Phrase) => {
    const entry = WORD_BY_FR.get(p.fr.toLowerCase());
    if (entry) introduce([entry.id]);
    else addCustomWord({ fr: p.fr, de: p.de });
    setSaved((s) => new Set(s).add(p.fr));
  };
  return (
    <Card pad={0} style={{ paddingHorizontal: space.l, gap: 0 }}>
      {words.map((p, i) => (
        <View key={p.fr} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.s }}>
          <View style={{ flex: 1 }}>
            <T w="600">{p.fr}</T>
            <T v="small" c="muted">
              {p.de}
            </T>
          </View>
          {saved.has(p.fr) ? (
            <Chip label="gespeichert" tone="success" icon="check" />
          ) : hasCard(p) ? (
            <Chip label="schon gelernt" />
          ) : (
            <Button label="Als Karte" size="s" variant="soft" icon="plus" onPress={() => save(p)} testID={`${testPrefix}-${i}`} />
          )}
        </View>
      ))}
    </Card>
  );
}

/**
 * Eigenen Satz als Satzkarte speichern (Betrieb ohne KI): Man vergleicht mit der Musterlösung
 * und hält die richtige Form fest. `picks` sind eigene Sätze zum Übernehmen.
 */
export function OwnSentence({ source, picks = [], testID = 'own' }: { source: SentenceCard['source']; picks?: readonly string[]; testID?: string }) {
  const [fr, setFr] = useState('');
  const [de, setDe] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const ready = fr.trim().length > 1 && de.trim().length > 1;
  const save = () => {
    if (!ready) return;
    addSentence({ fr: fr.trim(), de: de.trim(), note: note.trim() || undefined, source });
    setSaved(fr.trim());
    setFr('');
    setDe('');
    setNote('');
  };
  return (
    <Card>
      <T v="heading">Eigenen Satz als Satzkarte</T>
      <T v="small" c="muted">
        Hast du beim Vergleichen einen Fehler entdeckt? Schreib den Satz richtig auf, dann übst du ihn im Vokabeltrainer.
      </T>
      {picks.length ? (
        <View style={{ gap: space.xs }}>
          <T v="caption" c="muted">
            Deine Sätze zum Übernehmen:
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
            {picks.slice(0, 12).map((p, i) => (
              <Chip key={`${i}-${p}`} label={p.length > 48 ? `${p.slice(0, 46)}…` : p} onPress={() => setFr(p)} testID={`${testID}-pick-${i}`} />
            ))}
          </View>
        </View>
      ) : null}
      <Field value={fr} onChangeText={setFr} accents placeholder="Der Satz, richtig auf Französisch" testID={`${testID}-fr`} />
      <Field value={de} onChangeText={setDe} placeholder="Was er bedeutet (Deutsch)" testID={`${testID}-de`} />
      <Field value={note} onChangeText={setNote} placeholder="Worauf achten? (freiwillig)" testID={`${testID}-note`} />
      <Button label="Als Satzkarte speichern" icon="plus" variant="soft" disabled={!ready} onPress={save} testID={`${testID}-save`} />
      {saved ? (
        <Note tone="success" icon="check">
          <T v="small" testID={`${testID}-saved`}>{`„${saved}“ ist gespeichert und kommt ab morgen im Vokabeltrainer dran.`}</T>
        </Note>
      ) : null}
    </Card>
  );
}

/**
 * Antwort sprechen oder tippen. Das Mikrofon füllt das Feld, man kann vor dem Senden noch
 * verbessern. Ohne Spracherkennung bleibt das Tippen.
 */
export function SpeakOrType({
  value,
  onChange,
  onSubmit,
  hints,
  placeholder = 'Auf Französisch antworten',
  submitLabel = 'Senden',
  submitIcon = 'forward',
  disabled,
  testID = 'answer',
  autoFocus,
}: {
  value: string;
  onChange: (text: string) => void;
  onSubmit: (text: string) => void;
  hints?: string[];
  placeholder?: string;
  submitLabel?: string;
  submitIcon?: 'forward' | 'check' | 'eye' | 'chat';
  disabled?: boolean;
  testID?: string;
  autoFocus?: boolean;
}) {
  const listen = useListen();
  const field = useRef<FieldHandle>(null);
  const before = useRef('');
  useEffect(() => {
    if (!listen.result) return;
    const heard = listen.result.text.trim();
    onChange([before.current, heard].filter(Boolean).join(' '));
    listen.reset();
    // nur auf ein neues Ergebnis reagieren
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listen.result]);
  // im Browser gleich ins Feld; auf dem iPhone nicht, sonst verdeckt die Tastatur das Gespräch
  useEffect(() => {
    if (!autoFocus || Platform.OS !== 'web') return undefined;
    const t = setTimeout(() => field.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [autoFocus]);
  const mic = () => {
    if (listen.listening) listen.stop();
    else {
      before.current = value.trim();
      void listen.start({ hints });
    }
  };
  const send = () => {
    if (disabled || !value.trim()) return;
    if (listen.listening) listen.stop();
    onSubmit(value.trim());
  };
  const shown = listen.listening ? [before.current, listen.partial].filter(Boolean).join(' ') : value;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            ref={field}
            value={shown}
            onChangeText={onChange}
            accents
            placeholder={listen.listening ? 'Ich höre zu …' : placeholder}
            onSubmitEditing={send}
            submitBehavior="submit"
            returnKeyType="send"
            editable={!listen.listening}
            testID={`${testID}-input`}
          />
        </View>
        {listen.available ? (
          <IconButton name={listen.listening ? 'stop' : 'mic'} label={listen.listening ? 'Aufnahme beenden' : 'Sprechen'} color={listen.listening ? 'onPrimary' : 'primary'} bg={listen.listening ? 'danger' : 'primarySoft'} size={48} onPress={mic} testID={`${testID}-mic`} />
        ) : null}
        <IconButton name={submitIcon} label={submitLabel} color="onPrimary" bg="primary" size={48} disabled={disabled || !value.trim()} onPress={send} testID={`${testID}-send`} />
      </View>
      {listen.error ? (
        <T v="small" c="warn">
          {listen.error}
        </T>
      ) : null}
    </View>
  );
}

/** Sprechblase im Gespräch. Antworten der App mit Lautsprecher und Übersetzung zum Einblenden. */
export function ChatBubble({ who, fr, de, showDe, onToggleDe, onSpeak, testID, label }: { who: 'me' | 'ai'; fr: string; de?: string; showDe?: boolean; onToggleDe?: () => void; onSpeak?: () => void; testID?: string; label?: string }) {
  const { c } = useTheme();
  const mine = who === 'me';
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }} testID={testID}>
      {label ? (
        <T v="caption" c="muted" style={{ marginBottom: 2 }}>
          {label}
        </T>
      ) : null}
      <View
        style={{
          maxWidth: '88%',
          backgroundColor: mine ? c.primarySoft : c.surface,
          borderColor: c.border,
          borderWidth: mine ? 0 : 1,
          borderRadius: radius.l,
          borderBottomRightRadius: mine ? radius.s : radius.l,
          borderBottomLeftRadius: mine ? radius.l : radius.s,
          paddingHorizontal: space.m,
          paddingVertical: space.s,
          gap: space.xs,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.xs }}>
          <T style={{ flexShrink: 1 }} onPress={onToggleDe}>
            {fr}
          </T>
          {onSpeak ? <IconButton name="speaker" label="Noch einmal anhören" color="primary" size={30} onPress={onSpeak} /> : null}
        </View>
        {showDe && de ? (
          <T v="small" c="muted">
            {de}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** Aufgabe mit Häkchen, das sich beim Erledigen füllt. */
export function TaskCheck({ text, done, testID }: { text: string; done: boolean; testID?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }} testID={testID} accessibilityState={{ checked: done }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.success : 'transparent', borderWidth: done ? 0 : 2, borderColor: c.faint }}>
        {done ? <Icon name="check" size={15} color="onPrimary" /> : null}
      </View>
      <T v="small" c={done ? 'success' : 'text'} w={done ? '600' : '400'} style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}
