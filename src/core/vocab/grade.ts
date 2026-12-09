/**
 * Automatische Prüfung beim Eintippen. Die App schlägt eine Bewertung vor, ein Tipp bestätigt,
 * eine andere Bewertung bleibt wählbar. Die Fälle folgen der Tabelle im Konzept:
 *
 *   exakt richtig                        → Gut, bei sehr schneller Antwort Einfach
 *   ein Tippfehler oder fehlender Akzent → Schwer, Stelle markiert
 *   falscher Artikel                     → Nochmal („Das Geschlecht gehört zum Wort“)
 *   Artikel fehlt                        → Hinweis „mit Artikel“, noch keine Bewertung
 *   anderes, passendes Wort              → „Auch richtig, gesucht war …“, ohne Abzug
 *   falsch                               → Nochmal
 *   Hinweis-Knopf benutzt                → höchstens Schwer
 */
import { closeness, diffExpected, normalizeAnswer, stripAccents, type Closeness, type DiffPart } from '../text';
import type { Rating, Word } from '../types';

export type GradeKind = 'correct' | 'accent' | 'typo' | 'article-wrong' | 'article-missing' | 'synonym' | 'wrong';

export type Verdict = {
  kind: GradeKind;
  /** vorgeschlagene Bewertung; null heißt: noch keine Bewertung, die Karte bleibt offen */
  rating: Rating | null;
  /** Lösung zur Anzeige */
  expected: string;
  /** Lösung in Stücken, falsche Stellen markiert */
  diff: DiffPart[];
  /** kurze Rückmeldung auf Deutsch */
  message?: string;
};

export type GradeTarget = Pick<Word, 'fr' | 'alt' | 'fem' | 'g'>;

export type GradeOptions = {
  /** fehlender Akzent zählt als „Nochmal“ statt „Schwer“ */
  strictAccents?: boolean;
  hintUsed?: boolean;
  /** Antwortzeit in Millisekunden */
  ms?: number;
  /** Findet ein anderes Wort mit derselben deutschen Bedeutung, das zur Eingabe passt */
  synonym?: (input: string) => string | undefined;
  /** Ist die Eingabe selbst ein anderes französisches Wort? Dann ist sie kein Tippfehler. */
  isOtherWord?: (input: string) => boolean;
};

type Article = { text: string; gender: 'm' | 'f' | null; plural: boolean; elided: boolean };

const ARTICLES: Record<string, Omit<Article, 'text'>> = {
  le: { gender: 'm', plural: false, elided: false },
  un: { gender: 'm', plural: false, elided: false },
  la: { gender: 'f', plural: false, elided: false },
  une: { gender: 'f', plural: false, elided: false },
  les: { gender: null, plural: true, elided: false },
  des: { gender: null, plural: true, elided: false },
};

/** „la maison“ → Artikel und Rest; „l'ami“ → elidierter Artikel. */
export function splitArticle(text: string): { article: Article | null; rest: string } {
  if (text.startsWith("l'")) return { article: { text: "l'", gender: null, plural: false, elided: true }, rest: text.slice(2) };
  const space = text.indexOf(' ');
  if (space > 0) {
    const head = text.slice(0, space);
    const info = ARTICLES[head];
    if (info) return { article: { text: head, ...info }, rest: text.slice(space + 1) };
  }
  return { article: null, rest: text };
}

/** Sehr schnelle Antwort: anderthalb Sekunden Bedenkzeit plus 0,3 Sekunden je Buchstabe. */
export function isFast(ms: number | undefined, expected: string): boolean {
  return ms !== undefined && ms > 0 && ms <= 1500 + 300 * [...expected].length;
}

const RANK: Record<Closeness, number> = { exact: 0, accent: 1, typo: 2, wrong: 3 };

export function gradeTyped(rawInput: string, target: GradeTarget, options: GradeOptions = {}): Verdict {
  const input = normalizeAnswer(rawInput);
  const variants = [target.fr, ...(target.alt ?? []), ...(target.fem ? [target.fem] : [])];
  const expected = target.fr;
  const wrong = (): Verdict => ({ kind: 'wrong', rating: 1, expected, diff: diffExpected(input, expected) });
  if (!input) return wrong();

  // 1. Vergleich mit allen gültigen Antworten
  let best: { level: Closeness; variant: string } = { level: 'wrong', variant: expected };
  let articleProblem: Verdict | null = null;
  for (const variant of variants) {
    const want = normalizeAnswer(variant);
    const result = compareWithArticle(input, want, target);
    if (result.verdict) {
      articleProblem = articleProblem ?? { ...result.verdict, expected: variant, diff: diffExpected(input, variant) };
      continue;
    }
    if (RANK[result.level] < RANK[best.level]) best = { level: result.level, variant };
  }

  // Tippfehler nur, wenn die Eingabe nicht selbst ein anderes Wort ist („poison“ statt „poisson“)
  if (best.level === 'typo' && options.isOtherWord?.(input)) best = { level: 'wrong', variant: expected };

  if (best.level === 'wrong') {
    if (articleProblem) return cap(articleProblem, options);
    // 2. anderes, passendes Wort
    const other = options.synonym?.(input);
    if (other) {
      return { kind: 'synonym', rating: null, expected, diff: [{ text: expected, ok: true }], message: `Auch richtig, gesucht war „${expected}“.` };
    }
    return wrong();
  }

  const shown = best.variant;
  if (best.level === 'exact') {
    const rating: Rating = isFast(options.ms, shown) ? 4 : 3;
    return cap({ kind: 'correct', rating, expected: shown, diff: [{ text: shown, ok: true }] }, options);
  }
  if (best.level === 'accent') {
    return cap(
      { kind: 'accent', rating: options.strictAccents ? 1 : 2, expected: shown, diff: diffExpected(input, shown), message: 'Fast: Achte auf den Akzent.' },
      options,
    );
  }
  return cap({ kind: 'typo', rating: 2, expected: shown, diff: diffExpected(input, shown), message: 'Fast: ein Tippfehler.' }, options);
}

/** Hinweis-Knopf benutzt: höchstens „Schwer“. */
function cap(verdict: Verdict, options: GradeOptions): Verdict {
  if (options.hintUsed && verdict.rating !== null && verdict.rating > 2) return { ...verdict, rating: 2 };
  return verdict;
}

function compareWithArticle(input: string, want: string, target: GradeTarget): { level: Closeness; verdict?: Omit<Verdict, 'expected' | 'diff'> } {
  const whole = closeness(input, want);
  if (whole === 'exact') return { level: 'exact' };
  const w = splitArticle(want);
  if (!w.article) return { level: whole };
  const i = splitArticle(input);
  const noun = closeness(i.rest, w.rest);
  if (noun === 'wrong') return { level: whole === 'accent' ? 'accent' : 'wrong' };
  if (!i.article) {
    // Das Nomen stimmt, aber der Artikel fehlt
    return { level: 'wrong', verdict: { kind: 'article-missing', rating: null, message: 'Bitte mit Artikel.' } };
  }
  const gender = w.article.gender ?? (target.g === 'm' || target.g === 'f' ? target.g : null);
  if (i.article.gender && gender && i.article.gender !== gender) {
    return { level: 'wrong', verdict: { kind: 'article-wrong', rating: 1, message: 'Das Geschlecht gehört zum Wort.' } };
  }
  if (w.article.plural !== i.article.plural) {
    return { level: 'wrong', verdict: { kind: 'article-wrong', rating: 1, message: w.article.plural ? 'Das Wort steht im Plural.' : 'Gesucht ist die Einzahl.' } };
  }
  // richtiges Geschlecht, aber nicht derselbe Artikel: „un chien“ statt „le chien“ ist in Ordnung,
  // „le ami“ statt „l'ami“ ist ein Schreibfehler
  if (i.article.elided !== w.article.elided) return { level: noun === 'exact' ? 'typo' : noun === 'accent' ? 'typo' : 'wrong' };
  return { level: noun };
}

/** Hinweis-Knopf: Artikel, erster und letzter Buchstabe, dazwischen Striche („la m _ _ _ _ n“). */
export function hintMask(fr: string): string {
  const { article, rest } = splitArticle(fr.replace(/[’ʼ]/g, "'"));
  const masked = rest
    .split(' ')
    .map((word) => {
      const chars = [...word];
      if (chars.length <= 2) return chars[0] + (chars.length === 2 ? ' _' : '');
      return [chars[0], ...chars.slice(1, -1).map((c) => (c === "'" || c === '-' ? c : '_')), chars[chars.length - 1]].join(' ');
    })
    .join('   ');
  if (!article) return masked;
  return article.elided ? `l'${masked}` : `${article.text} ${masked}`;
}

/** Deutsche Bedeutung ohne Artikel und Zusätze, zum Finden gleichbedeutender Wörter. */
function germanKey(de: string): string {
  return de
    .toLowerCase()
    .replace(/^(der|die|das|ein|eine|sich) /, '')
    .replace(/\s*\(.*?\)/g, '')
    .trim();
}

/**
 * Index für „anderes, passendes Wort“: findet zu einem gesuchten Wort ein anderes Wort des
 * Stapels, das dieselbe deutsche Bedeutung hat und zur Eingabe passt.
 */
export function createSynonymIndex(words: readonly Word[]) {
  const byGerman = new Map<string, Word[]>();
  const forms = new Set<string>();
  for (const w of words) {
    for (const de of w.de) {
      const key = germanKey(de);
      const list = byGerman.get(key);
      if (list) list.push(w);
      else byGerman.set(key, [w]);
    }
    for (const form of [w.fr, w.fem, ...(w.alt ?? [])]) {
      if (!form) continue;
      const n = stripAccents(normalizeAnswer(form));
      forms.add(n);
      forms.add(splitArticle(n).rest);
    }
  }
  return {
    /** Anderes Wort mit einer gemeinsamen deutschen Bedeutung, das genau der Eingabe entspricht. */
    find(target: Word, rawInput: string): Word | undefined {
      const input = normalizeAnswer(rawInput);
      const bare = splitArticle(input).rest;
      for (const de of target.de) {
        for (const other of byGerman.get(germanKey(de)) ?? []) {
          if (other.id === target.id) continue;
          for (const form of [other.fr, other.fem, ...(other.alt ?? [])]) {
            if (!form) continue;
            const want = normalizeAnswer(form);
            if (closeness(input, want, false) !== 'wrong' || closeness(bare, splitArticle(want).rest, false) !== 'wrong') return other;
          }
        }
      }
      return undefined;
    },
    /** Ist die Eingabe ein Wort des Stapels (mit oder ohne Artikel)? */
    isWord(rawInput: string): boolean {
      const n = stripAccents(normalizeAnswer(rawInput));
      return forms.has(n) || forms.has(splitArticle(n).rest);
    },
  };
}

export type SynonymIndex = ReturnType<typeof createSynonymIndex>;

/** Prüfung einer Wortkarte mit allem, was der Stapel dazu weiß. */
export function gradeWord(input: string, word: Word, index: SynonymIndex | null, options: Omit<GradeOptions, 'synonym' | 'isOtherWord'> = {}): Verdict {
  return gradeTyped(input, word, {
    ...options,
    synonym: index ? (text) => index.find(word, text)?.fr : undefined,
    isOtherWord: index
      ? (text) => {
          const own = [word.fr, word.fem, ...(word.alt ?? [])].some((f) => f && stripAccents(normalizeAnswer(f)) === stripAccents(normalizeAnswer(text)));
          return !own && index.isWord(text);
        }
      : undefined,
  });
}
