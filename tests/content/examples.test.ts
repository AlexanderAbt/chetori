/**
 * Beispielsätze der Vokabelkarten: Regeln je Platz (tools/lib/examples.ts) und die Daten, die die
 * Karte zum Satz braucht (tok, at, form im gebauten Paket content/pack/words.json).
 */
import { describe, expect, it } from 'vitest';
import wordsJson from '@/content/pack/words.json';
import conjJson from '@/content/pack/conj.json';
import { WordExampleSchema } from '@/src/content/schema';
import type { Word } from '@/src/core/types';
import { loadPack, type DeckWord } from '@/tools/lib/pack';
import { EXAMPLE_START_UNTIL, EXAMPLE_STRICT_UNTIL, checkExamples, countByRule, exampleExtras, exampleRule, loadConj } from '@/tools/lib/examples';

const pack = loadPack();
const conj = loadConj();
const WORDS = (wordsJson as unknown as { words: Word[] }).words;
const byId = new Map(WORDS.map((w) => [w.id, w]));

describe('Beispielsätze: Regeln je Platz', () => {
  it('Stufen: Einstieg 0–20, streng 21–299, Bericht ab 300', () => {
    expect(EXAMPLE_START_UNTIL).toBe(21);
    expect(EXAMPLE_STRICT_UNTIL).toBe(300);
    expect(exampleRule(0)).toEqual({ level: 'start', pool: 60, min: 2, max: 5 });
    expect(exampleRule(20).level).toBe('start');
    expect(exampleRule(21)).toEqual({ level: 'strict', pool: 21, min: 3, max: 7 });
    expect(exampleRule(299).level).toBe('strict');
    expect(exampleRule(300).level).toBe('report');
  });

  const result = checkExamples(pack, conj);

  it('STRENG: die ersten 300 Karten halten alle Regeln ein', () => {
    expect(result.strict.map((i) => i.text)).toEqual([]);
  });

  it('BERICHT: Verstöße ab Platz 300 werden gezählt, nicht bemängelt', () => {
    const counts = Object.entries(countByRule(result.report))
      .map(([rule, n]) => `${rule} ${n}`)
      .join(', ');
    console.log(`Beispielsätze ab Platz ${EXAMPLE_STRICT_UNTIL}: ${result.reportWords} von ${result.reportTotal} Sätzen mit Verstoß (${counts})`);
    expect(result.reportTotal).toBe(pack.words.length - EXAMPLE_STRICT_UNTIL);
    expect(result.reportWords).toBeLessThanOrEqual(result.reportTotal);
  });

  it('der Prüfer findet typische Fehler', () => {
    const avoir = pack.byId.get('avoir__v')!;
    const issues = (fr: string, w: DeckWord = avoir) => checkExamples({ ...pack, words: [{ ...w, ex: { fr, de: 'x.' } }] }, conj).strict.map((i) => i.rule);
    expect(issues("J'ai un frère et une sœur.")).toEqual(expect.arrayContaining(['späteres Wort', 'Länge']));
    expect(issues("Je n'ai pas le temps.")).toContain('Grammatik');
    expect(issues('Qu\'est-ce que tu as ?')).toContain('Grammatik');
    expect(issues("J'ai le temps!")).toContain('Schreibweise');
    expect(issues('Je suis là.')).toContain('Wort fehlt');
    const chien = pack.byId.get('chien__n')!;
    expect(issues('Il a eu un chien.', chien)).toContain('Grammatik');
    expect(issues('Je te donne un chien.', chien)).toContain('Grammatik');
  });
});

describe('Beispielsätze im Paket: tok, at, form', () => {
  it('das Paket ist mit den Quellen gebaut (npm run content:build)', () => {
    expect(WORDS.length).toBe(pack.words.length);
    const stale = pack.words.filter((w) => byId.get(w.id)?.ex.fr !== w.ex.fr || byId.get(w.id)?.ex.de !== w.ex.de).map((w) => w.id);
    expect(stale).toEqual([]);
  });

  it('jedes Wort hat tok und at; at zeigt auf eine Form des Kartenworts', () => {
    const bad: string[] = [];
    for (const w of WORDS) {
      const ex = WordExampleSchema.safeParse(w.ex);
      if (!ex.success) bad.push(`${w.id}: Schema ${ex.error.issues[0]?.message}`);
      const { tok, at } = w.ex;
      if (!tok || !at || at.length === 0) {
        bad.push(`${w.id}: tok/at fehlt`);
        continue;
      }
      const text = tok.map((p) => (typeof p === 'string' ? p : p[0])).join('');
      if (text !== w.ex.fr.replace(/[’ʼ`]/g, "'")) bad.push(`${w.id}: tok ergibt nicht den Satz`);
      for (const i of at) {
        const p = tok[i];
        if (typeof p === 'string' || p[1] !== w.id) {
          bad.push(`${w.id}: at ${i} zeigt nicht auf das Wort`);
          continue;
        }
        if (!pack.lexicon.lemmaIdsOf(p[0].toLowerCase()).includes(w.id)) bad.push(`${w.id}: „${p[0]}“ ist keine Form des Worts`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('form: genau richtig für avoir, être, aller, faire und ein Nomen in der Mehrzahl', () => {
    expect(byId.get('avoir__v')!.ex.form).toBe('ai · ich-Form von avoir');
    expect(byId.get('être__v')!.ex.form).toBe('suis · ich-Form von être');
    expect(byId.get('aller__v')!.ex.form).toBe('vais · ich-Form von aller');
    expect(byId.get('faire__v')!.ex.form).toBe('fais · ich-Form von faire');
    expect(byId.get('an__n')!.ex.form).toBe('ans · Mehrzahl von an');
    expect(byId.get('oeil__n')!.ex.form).toBe('yeux · Mehrzahl von œil');
    expect(byId.get('blanc__adj')!.ex.form).toBe('blanche · weibliche Form von blanc');
    expect(byId.get('pouvoir__v')!.ex.form).toBe('peux · ich-Form von pouvoir');
    // Kartenform im Satz: keine Erklärung
    expect(byId.get('pour__prep')!.ex.form).toBeUndefined();
    expect(byId.get('maison__n')!.ex.form).toBeUndefined();
  });

  it('form: Zeiten, Partizip, Imperativ, Person aus dem Subjekt', () => {
    const form = (id: string, fr: string) => exampleExtras(pack, { ...pack.byId.get(id)!, ex: { fr, de: 'x.' } }, conj).form;
    expect(form('aller__v', 'Il est allé à Paris.')).toBe('allé · Partizip von aller');
    expect(form('aller__v', 'Elle est allée à Paris.')).toBe('allée · Partizip von aller, weiblich');
    expect(form('avoir__v', 'Il avait un chien.')).toBe('avait · er/sie-Form im Imparfait von avoir');
    expect(form('faire__v', 'Il a fait ça.')).toBe('fait · Partizip von faire');
    expect(form('faire__v', 'Il fait ça.')).toBe('fait · er/sie-Form von faire');
    expect(form('parler__v', 'Je parle avec Paul.')).toBe('parle · ich-Form von parler');
    expect(form('parler__v', 'Elle parle avec Paul.')).toBe('parle · er/sie-Form von parler');
    expect(form('parler__v', 'Parle avec Paul !')).toBe('parle · du-Form im Imperativ von parler');
    expect(form('parler__v', 'Nous parlons avec Paul.')).toBe('parlons · wir-Form von parler');
    expect(form('parler__v', 'Ils parlent avec Paul.')).toBe('parlent · sie-Form (Mehrzahl) von parler');
    expect(form('parler__v', 'Qui parle avec Paul ?')).toBe('parle · Form von parler');
    expect(form('beau__adj', 'Marie est belle.')).toBe('belle · weibliche Form von beau');
    expect(form('beau__adj', 'Il a un bel ami.')).toBe('bel · Form vor Vokal von beau');
    expect(form('ami__n', "C'est mon amie.")).toBe('amie · weibliche Form von ami');
    expect(form('marier__v', 'Ma sœur se marie.')).toBe('marie · er/sie-Form von se marier');
  });
});

describe('Konjugationen im Paket: reflexive Verben', () => {
  const verbs = (conjJson as unknown as { verbs: Record<string, { aux: string; refl: boolean }> }).verbs;
  const reflexive = pack.words.filter((w) => w.pos === 'v' && /^(se |s')/.test(w.fr)).map((w) => w.lemma);

  it('jedes Verb hat refl; reflexive Karten haben refl und être', () => {
    expect(reflexive.length).toBe(34);
    for (const v of Object.values(verbs)) expect(typeof v.refl).toBe('boolean');
    for (const lemma of reflexive) expect(verbs[lemma], lemma).toMatchObject({ refl: true, aux: 'être' });
    expect(Object.entries(verbs).filter(([, v]) => v.refl).map(([l]) => l).sort()).toEqual([...reflexive].sort());
    expect(verbs['avoir']).toMatchObject({ refl: false, aux: 'avoir' });
    expect(verbs['aller']).toMatchObject({ refl: false, aux: 'être' });
  });
});
