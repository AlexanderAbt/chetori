/**
 * Die Ansichten einer Lern-Sitzung. Zwei Stapel, die man auf einen Blick unterscheidet:
 *   Karteikarte  Wort sehen, im Kopf antworten, umdrehen, selbst bewerten
 *   Eintippen    deutsche Bedeutung sehen, französisches Wort tippen, die App prüft
 * Unter jedem Bewertungsknopf steht, wann die Karte wiederkommt.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import type { DiffPart } from '@/src/core/text';
import { RATING_LABEL, type Rating, type SentenceCard, type Word } from '@/src/core/types';
import { gradeTyped, gradeWord, hintMask, type Verdict } from '@/src/core/vocab/grade';
import type { Outcome } from '@/src/core/vocab/machine';
import { WORD_BY_ID, synonymIndex } from '@/src/content/pack';
import { feedback } from '@/src/services/feedback';
import { speak } from '@/src/services/speech';
import { useKnown } from '@/src/state/hooks';
import { useApp } from '@/src/state/store';
import { Appear, Button, Field, Icon, IconButton, KeyCap, Note, T, radius, ratingColors, space, useKeys, useLayout, useTheme, type FieldHandle, type IconName, type StackName } from '@/src/ui';
import { germanOf, outcomeLabel } from './format';

/** Was die vier Bewertungen auslösen. Ohne Angabe (Extra-Üben) bleibt die Zeile unter den Knöpfen leer. */
export type Outcomes = Record<Rating, Outcome> | null;

function useRate(): number {
  return useApp((s) => s.settings.rate);
}

/** Tastenkürzel zeigen wir nur dort, wo es eine Tastatur gibt. */
function useKeyHints(): boolean {
  const { phone } = useLayout();
  return Platform.OS === 'web' && !phone;
}

/**
 * Schriftgröße, bei der das längste Wort noch in eine Zeile passt (ein langes Wort wie
 * „immédiatement“ bräche sonst mitten im Wort um). `room` ist die verfügbare Breite in Punkten.
 */
export function fitSize(text: string, base: number, room: number): number {
  const longest = Math.max(1, ...text.split(/[\s-]+/).map((part) => part.length));
  // ein Zeichen der fetten Schrift ist im Mittel gut 0,6 Schriftgrößen breit
  return Math.max(22, Math.min(base, Math.floor(room / (0.62 * longest))));
}

const STACK: Record<StackName, { label: string; icon: IconName }> = {
  flash: { label: 'Karteikarte', icon: 'cards' },
  typed: { label: 'Eintippen', icon: 'keyboard' },
  verbs: { label: 'Verben', icon: 'refresh' },
};

/** Französisches Wort. Der Artikel trägt die Farbe des Geschlechts: blau männlich, rosa weiblich. */
export function WordText({ word, size = 40, testID }: { word: Word; size?: number; testID?: string }) {
  const { c } = useTheme();
  const tone = word.g === 'f' ? c.fem : word.g === 'm' ? c.info : null;
  const article = tone ? /^(le|la|les|un|une) /i.exec(word.fr) : null;
  const style = { fontSize: size, lineHeight: Math.round(size * 1.2) };
  // bei l’ und bei Wörtern ohne Artikel ist das Geschlecht nicht zu sehen: ein kleines m oder f dahinter
  const mark = tone && !article ? (word.g === 'f' ? 'f' : 'm') : null;
  return (
    <T v="word" center style={style} testID={testID}>
      {article ? (
        <T v="word" style={[style, { color: tone! }]}>
          {article[0]}
        </T>
      ) : null}
      {article ? word.fr.slice(article[0].length) : word.fr}
      {mark ? (
        <T v="body" w="600" style={{ color: tone! }}>
          {`  ${mark}`}
        </T>
      ) : null}
    </T>
  );
}

/**
 * Beispielsatz mit Übersetzung. Das Lernwort ist hervorgehoben, und wenn seine Form von der Karte
 * abweicht, steht darunter, welche es ist („ai · ich-Form von avoir“). Jedes Wort lässt sich
 * antippen und zeigt dann seine Bedeutung. Wörter, die man noch nicht gelernt hat, sind gepunktet
 * unterstrichen.
 */
export function Example({ word }: { word: Word }) {
  const rate = useRate();
  const { c } = useTheme();
  const known = useKnown();
  const [gloss, setGloss] = useState<{ surface: string; de: string } | null>(null);
  const { fr, de, tok, at, form } = word.ex;
  if (!fr) return null;
  const marked = new Set(at ?? []);
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: radius.m, paddingVertical: space.m, paddingLeft: space.l, paddingRight: space.s, flexDirection: 'row', alignItems: 'center', gap: space.s }} testID="example">
      <View style={{ flex: 1, gap: 2 }}>
        <T w="500" testID="example-fr">
          {tok
            ? tok.map((piece, i) => {
                if (typeof piece === 'string') return piece;
                const [surface, wordId, meaning] = piece;
                const own = marked.has(i);
                const entry = wordId ? WORD_BY_ID.get(wordId) : undefined;
                const german = meaning ?? (entry ? germanOf(entry) : '');
                const unknown = !own && !!wordId && !known.has(wordId);
                return (
                  <T
                    key={i}
                    w={own ? '700' : '500'}
                    onPress={german ? () => setGloss({ surface, de: german }) : undefined}
                    style={unknown ? { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: c.faint } : null}>
                    {surface}
                  </T>
                );
              })
            : fr}
        </T>
        <T v="small" c="muted">
          {de}
        </T>
        {gloss ? (
          <T v="small" w="600" style={{ marginTop: 4 }} testID="example-gloss">
            {gloss.surface} · {gloss.de}
          </T>
        ) : form ? (
          <T v="small" w="500" c="muted" style={{ marginTop: 4 }} testID="example-form">
            {form}
          </T>
        ) : null}
      </View>
      <IconButton name="speaker" label="Beispielsatz anhören" color="muted" onPress={() => speak(fr, { rate })} />
    </View>
  );
}

/**
 * Die große Karte: eine weiße Fläche. Oben steht klein, zu welchem Stapel sie gehört, daneben
 * eine Marke wie „Neu“.
 */
export function CardFrame({ stack, tag, right, children, onPress, compact, testID }: { stack: StackName; tag?: string; right?: ReactNode; children?: ReactNode; onPress?: () => void; /** niedriger: beim Eintippen steht das Feld im Mittelpunkt */ compact?: boolean; testID?: string }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} testID={`stack-${stack}`}>
          <Icon name={STACK[stack].icon} size={16} color="muted" strokeWidth={1.9} />
          <T v="caption" w="600" c="muted">
            {STACK[stack].label}
          </T>
        </View>
        {tag ? (
          <View style={{ backgroundColor: c.accentSoft, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill }} testID="card-tag">
            <T v="caption" w="600" style={{ color: c.accent }}>
              {tag}
            </T>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.l, paddingVertical: space.m }}>{children}</View>
    </>
  );
  const style = {
    flex: phone ? 1 : undefined,
    minHeight: phone ? undefined : compact ? 230 : 400,
    backgroundColor: c.surface,
    borderRadius: radius.xl,
    padding: phone ? space.l : space.xl,
    gap: space.s,
  } as const;
  if (!onPress) return <View style={style} testID={testID}>{body}</View>;
  return (
    <Pressable style={style} onPress={onPress} accessibilityLabel="Karte umdrehen" testID={testID}>
      {body}
    </Pressable>
  );
}

/** „Kenn ich schon“: Das Wort gilt ohne Prüfung als bekannt. Darunter steht, wann es sich wieder meldet. */
function KnownLink({ onKnown, known }: { onKnown: () => void; known?: Outcome }) {
  const hints = useKeyHints();
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onKnown}
      hitSlop={4}
      testID="rate-known"
      style={(state) => ({ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 40, paddingHorizontal: space.m, borderRadius: radius.m, backgroundColor: (state as { hovered?: boolean }).hovered || state.pressed ? c.surfaceAlt : 'transparent' })}>
      <T v="small" w="600">
        Kenn ich schon
      </T>
      {known ? (
        <T v="small" c="muted">
          {`überspringen, Kontrolle in ${outcomeLabel(known)}`}
        </T>
      ) : null}
      {hints ? <KeyCap label="K" /> : null}
    </Pressable>
  );
}

/**
 * Die vier Bewertungen. Unter jedem Knopf steht, wann die Karte wiederkommt (erst Minuten, dann
 * Tage). `suggested` ist der Vorschlag der App beim Eintippen (Enter bestätigt ihn). `onKnown`
 * zeigt darunter „Kenn ich schon“.
 */
export function RatingRow({ onRate, outcomes, suggested, onKnown, known }: { onRate: (rating: Rating) => void; outcomes: Outcomes; suggested?: Rating | null; onKnown?: () => void; known?: Outcome }) {
  const { c } = useTheme();
  const hints = useKeyHints();
  const colors = ratingColors(c);
  useKeys({
    '1': () => onRate(1),
    '2': () => onRate(2),
    '3': () => onRate(3),
    '4': () => onRate(4),
    k: onKnown,
    K: onKnown,
    Enter: suggested ? () => onRate(suggested) : undefined,
  });
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {([1, 2, 3, 4] as const).map((r) => {
          // alle vier sind ruhig und gleich; nur der Vorschlag der App trägt die Markenfarbe
          const chosen = suggested === r;
          return (
            <Button
              key={r}
              flex
              size="l"
              label={RATING_LABEL[r]}
              sub={outcomes ? outcomeLabel(outcomes[r]) : undefined}
              dot={chosen ? undefined : colors[r].fg}
              keyHint={hints ? String(r) : undefined}
              tone={chosen ? { fg: c.onPrimary, bg: c.primary } : { fg: c.text, bg: c.surface }}
              onPress={() => onRate(r)}
              testID={`rate-${r}`}
              style={{ paddingHorizontal: 6, minHeight: 58 }}
            />
          );
        })}
      </View>
      {onKnown ? <KnownLink onKnown={onKnown} known={known} /> : null}
    </View>
  );
}

/** Karteikarte: Vorderseite, umdrehen, selbst bewerten. */
export function FlashView({
  stack = 'flash',
  tag,
  front,
  back,
  speakOnOpen,
  onRate,
  outcomes,
  onKnown,
  known,
}: {
  stack?: StackName;
  tag?: string;
  /** Vorderseite. Als Funktion bekommt sie gesagt, ob die Karte schon umgedreht ist. */
  front: ReactNode | ((open: boolean) => ReactNode);
  back: ReactNode;
  /** französischer Text, der beim Umdrehen vorgelesen wird (wenn Deutsch vorn stand) */
  speakOnOpen?: string;
  onRate: (rating: Rating, ms: number) => void;
  outcomes: Outcomes;
  onKnown?: (ms: number) => void;
  known?: Outcome;
}) {
  const [open, setOpen] = useState(false);
  const hints = useKeyHints();
  const rate = useRate();
  const { phone } = useLayout();
  const started = useRef(Date.now());
  const elapsed = useRef(0);
  const reveal = () => {
    elapsed.current = Date.now() - started.current;
    setOpen(true);
    if (speakOnOpen) speak(speakOnOpen, { rate });
  };
  useKeys({ Enter: reveal, Space: reveal }, !open);
  return (
    <View style={{ flex: 1, gap: space.l }}>
      <CardFrame stack={stack} tag={tag} onPress={open ? undefined : reveal} testID="flash">
        {typeof front === 'function' ? front(open) : front}
        {open ? (
          <Appear style={{ gap: space.l }}>
            <Divider />
            {back}
          </Appear>
        ) : null}
      </CardFrame>
      {/* am Laptop fester Platz für die Knöpfe, damit die Karte beim Umdrehen nicht springt */}
      <View style={{ minHeight: phone ? undefined : 106, gap: space.xs }}>
        {open ? (
          <RatingRow onRate={(r) => onRate(r, elapsed.current)} outcomes={outcomes} onKnown={onKnown ? () => onKnown(elapsed.current) : undefined} known={known} />
        ) : (
          <>
            <Button label="Umdrehen" wide size="l" keyHint={hints ? 'Leertaste' : undefined} onPress={reveal} testID="flash-reveal" style={{ minHeight: 58 }} />
            {/* wer das Wort schon kennt, muss die Karte nicht erst umdrehen */}
            {onKnown ? <KnownFront onKnown={() => onKnown(Date.now() - started.current)} known={known} /> : null}
          </>
        )}
      </View>
    </View>
  );
}

/** „Kenn ich schon“ unter der Vorderseite, mit der Taste K. */
function KnownFront({ onKnown, known }: { onKnown: () => void; known?: Outcome }) {
  useKeys({ k: onKnown, K: onKnown });
  return <KnownLink onKnown={onKnown} known={known} />;
}

function Divider() {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.border, alignSelf: 'center', width: '60%' }} />;
}

/** Vorder- und Rückseite einer Wort-Karteikarte. `reversed` = Deutsch steht vorn. */
export function wordFaces(word: Word, reversed: boolean, auto: boolean): { front: ReactNode | ((open: boolean) => ReactNode); back: ReactNode; speakOnOpen?: string } {
  // die Lautschrift erscheint erst mit der Rückseite
  const french = (details: boolean) => <FrenchSide word={word} auto={auto && !reversed} details={details} />;
  const german = (
    <View style={{ gap: space.xs }}>
      <T v="title" center testID="flash-de">
        {germanOf(word)}
      </T>
      {word.note ? (
        <T v="small" c="muted" center>
          {word.note}
        </T>
      ) : null}
    </View>
  );
  const details = (
    <View style={{ gap: space.m }}>
      {reversed ? french(true) : german}
      <Example word={word} />
    </View>
  );
  return { front: reversed ? german : french, back: details, speakOnOpen: reversed ? word.fr : undefined };
}

/** Französisches Wort groß mit Lautsprecher, darunter klein die Lautschrift. */
export const WordHead = FrenchSide;

function FrenchSide({ word, auto, details = true }: { word: Word; auto?: boolean; /** Lautschrift und weibliche Form zeigen */ details?: boolean }) {
  const rate = useRate();
  const { phone } = useLayout();
  useEffect(() => {
    if (auto) speak(word.fr, { rate });
    // nur beim Erscheinen sprechen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id, auto]);
  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flexShrink: 1 }}>
          <WordText word={word} size={fitSize(word.fr, phone ? 40 : 56, phone ? 262 : 600)} testID="word-fr" />
        </View>
        <IconButton name="speaker" label="Anhören" color="text" bg="surfaceAlt" size={40} onPress={() => speak(word.fr, { rate })} />
      </View>
      {details && (word.ipa || word.fem) ? (
        <T v="small" c="faint" center>
          {[word.ipa ? `[${word.ipa}]` : null, word.fem ? `weiblich: ${word.fem}` : null].filter(Boolean).join('  ·  ')}
        </T>
      ) : null}
    </View>
  );
}

function Diff({ parts }: { parts: DiffPart[] }) {
  const { c } = useTheme();
  const { phone } = useLayout();
  const size = fitSize(parts.map((p) => p.text).join(''), 40, phone ? 300 : 700);
  const style = { fontSize: size, lineHeight: Math.round(size * 1.2) };
  return (
    <T v="word" center style={style} testID="typed-expected">
      {parts.map((p, i) => (
        <T key={i} v="word" style={[style, p.ok ? null : { color: c.danger, textDecorationLine: 'underline' }]}>
          {p.text}
        </T>
      ))}
    </T>
  );
}

export type TypedTarget = { kind: 'word'; word: Word } | { kind: 'sentence'; sentence: SentenceCard };

/**
 * Eintippen (Deutsch → Französisch). Die App prüft und schlägt eine Bewertung vor, ein Tipp
 * bestätigt, eine andere Bewertung bleibt wählbar.
 */
export function TypedView({
  target,
  onRate,
  onSynonym,
  outcomes,
  tag,
  quick,
}: {
  target: TypedTarget;
  onRate: (rating: Rating, meta: { ms: number; input: string }) => void;
  /** „Auch richtig, gesucht war …“: Die Karte kommt gleich noch einmal, ohne Abzug */
  onSynonym?: () => void;
  outcomes: Outcomes;
  tag?: string;
  /** Schnelldurchlauf: ohne Bewertungsknöpfe, nur gewusst oder nicht */
  quick?: boolean;
}) {
  const strictAccents = useApp((s) => s.settings.strictAccents);
  const rate = useRate();
  const hints = useKeyHints();
  const [input, setInput] = useState('');
  const [hint, setHint] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const started = useRef(Date.now());
  const ms = useRef(0);
  const field = useRef<FieldHandle>(null);

  const expected = target.kind === 'word' ? target.word.fr : (target.sentence.cloze ?? target.sentence.fr);
  const spoken = target.kind === 'word' ? target.word.fr : target.sentence.fr;

  useEffect(() => {
    const t = setTimeout(() => field.current?.focus(), 150);
    return () => clearTimeout(t);
  }, []);

  const check = (raw: string) => {
    ms.current = Date.now() - started.current;
    const options = { strictAccents, hintUsed: hint, ms: ms.current };
    const v = raw.trim() === '' ? null : target.kind === 'word' ? gradeWord(raw, target.word, synonymIndex(), options) : gradeTyped(raw, { fr: expected }, options);
    if (v && v.kind === 'article-missing') {
      // noch keine Bewertung: mit Artikel noch einmal
      setNotice(v.message ?? 'Bitte mit Artikel.');
      field.current?.focus();
      return;
    }
    const result: Verdict = v ?? { kind: 'wrong', rating: 1, expected, diff: [{ text: expected, ok: false }] };
    setNotice(null);
    setVerdict(result);
    field.current?.blur();
    speak(spoken, { rate });
    if (result.kind !== 'synonym') feedback(result.rating === 1 ? 'wrong' : 'ok');
  };

  const done = (rating: Rating) => onRate(rating, { ms: ms.current, input });
  // ein anderes passendes Wort: im Schnelldurchlauf zählt es als nicht gewusst, sonst kommt die Karte gleich noch einmal
  const afterSynonym = () => (quick || !onSynonym ? done(1) : onSynonym());
  const nextQuick = () => done(verdict?.rating ?? 1);
  useKeys({ Enter: verdict?.kind === 'synonym' ? afterSynonym : quick && verdict ? nextQuick : undefined }, !!verdict);

  const prompt =
    target.kind === 'word' ? (
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <T v="title" center testID="typed-prompt">
          {germanOf(target.word)}
        </T>
        {target.word.note ? (
          <T v="small" c="muted" center>
            {target.word.note}
          </T>
        ) : null}
      </View>
    ) : (
      <View style={{ alignItems: 'center', gap: space.s }}>
        <T v="heading" center testID="typed-prompt">
          {target.sentence.de}
        </T>
        {target.sentence.cloze ? (
          <T c="muted" center>
            {target.sentence.fr.replace(target.sentence.cloze, '_____')}
          </T>
        ) : null}
      </View>
    );

  return (
    <View style={{ flex: 1, gap: space.l }}>
      <CardFrame stack="typed" tag={tag} compact={!verdict} testID="typed">
        {prompt}
        {verdict ? (
          <>
            <Divider />
            <View style={{ gap: space.m }}>
              {target.kind === 'sentence' && target.sentence.cloze ? (
                <T v="heading" center testID="typed-expected">
                  {target.sentence.fr}
                </T>
              ) : (
                <Diff parts={verdict.diff} />
              )}
              {input.trim() && verdict.kind !== 'correct' ? (
                <T c="muted" center>
                  Deine Eingabe: {input.trim()}
                </T>
              ) : null}
              {verdict.kind === 'synonym' ? (
                <Note tone="info" title="Auch richtig" icon="info">
                  {verdict.message ?? `Gesucht war: ${verdict.expected}`}
                </Note>
              ) : verdict.message ? (
                <Note tone={verdict.rating === 1 ? 'danger' : 'warn'}>{verdict.message}</Note>
              ) : null}
              {target.kind === 'word' ? <Example word={target.word} /> : target.sentence.note ? <Note tone="info">{target.sentence.note}</Note> : null}
            </View>
          </>
        ) : hint ? (
          <T v="heading" c="muted" center testID="typed-hint">
            {hintMask(expected)}
          </T>
        ) : null}
      </CardFrame>
      {verdict ? (
        verdict.kind === 'synonym' ? (
          <Button label="Weiter" wide size="l" keyHint={hints ? 'Enter' : undefined} onPress={afterSynonym} testID="typed-synonym-next" />
        ) : quick ? (
          <Button label="Weiter" wide size="l" keyHint={hints ? 'Enter' : undefined} onPress={nextQuick} testID="typed-next" />
        ) : (
          <RatingRow onRate={done} outcomes={outcomes} suggested={verdict.rating} />
        )
      ) : (
        <View style={{ gap: space.s }}>
          <Field ref={field} value={input} onChangeText={setInput} accents big placeholder="auf Französisch" onSubmitEditing={() => check(input)} submitBehavior="submit" returnKeyType="done" testID="typed-input" style={{ textAlign: 'center' }} />
          {notice ? <Note tone="warn">{notice}</Note> : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            {quick ? (
              <Button label="Weiß ich nicht" variant="outline" flex size="l" onPress={() => check('')} testID="typed-unknown" />
            ) : (
              <Button label="Hinweis" variant="outline" icon="info" flex size="l" disabled={hint} onPress={() => setHint(true)} testID="typed-hint-button" />
            )}
            <Button label="Prüfen" flex size="l" keyHint={hints ? 'Enter' : undefined} onPress={() => check(input)} testID="typed-check" />
          </View>
        </View>
      )}
    </View>
  );
}
