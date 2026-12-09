import { beforeEach, describe, expect, it } from 'vitest';
import { WORDS } from '@/src/content/pack';
import { goalProgress } from '@/src/core/motivation/goal';
import { DAY_MS } from '@/src/core/time';
import { dueToday } from '@/src/core/vocab/queue';
import { knownWordIds } from '@/src/core/vocab/stats';
import { memoryDriver, type Driver } from '@/src/data/driver';
import { demoSnapshot } from '@/src/state/demo';
import * as store from '@/src/state/store';

const { useApp } = store;
let driver: Driver;

beforeEach(async () => {
  driver = memoryDriver();
  useApp.setState({ status: 'loading', profiles: [], profile: null, clockOffset: 0 });
  await store.init(driver);
});

describe('Lernstand', () => {
  it('Profile haben getrennte Lernstände', async () => {
    const alex = await store.createProfile('Alex');
    store.introduce([WORDS[0].id, WORDS[1].id]);
    expect(useApp.getState().cards.size).toBe(4);
    const leon = await store.createProfile('Leon');
    expect(useApp.getState().cards.size).toBe(0);
    store.introduce([WORDS[5].id]);
    await store.selectProfile(alex.id);
    expect(useApp.getState().cards.size).toBe(4);
    await store.selectProfile(leon.id);
    expect(useApp.getState().cards.size).toBe(2);
  });

  it('übersteht einen Neustart', async () => {
    await store.createProfile('Alex');
    store.introduce([WORDS[0].id]);
    store.answerCard(`${WORDS[0].id}|fr-de`, 3, { ms: 1200 });
    store.updateSettings({ newPerDay: 12 });
    store.addTime('vocab', 90);
    await store.flush();
    useApp.setState({ status: 'loading', profiles: [], profile: null });
    await store.init(driver);
    const s = useApp.getState();
    expect(s.profile?.name).toBe('Alex');
    expect(s.cards.size).toBe(2);
    expect(s.reviews).toHaveLength(1);
    expect(s.settings.newPerDay).toBe(12);
    expect(s.days.get(store.today())?.seconds.vocab).toBe(90);
  });

  it('Weg eines Worts: als Karteikarte lernen, am Folgetag eintippen, Langzeitphase', async () => {
    await store.createProfile('Alex');
    const id = WORDS[0].id;
    // erster Kontakt: Die Bewertung legt beide Karten an
    expect(store.startNewWord(id, 3)).toEqual([{ cardId: `${id}|fr-de`, minutes: 10 }]);
    expect(useApp.getState().days.get(store.today())?.newWords).toBe(1);
    for (let guard = 0; guard < 10; guard++) {
      const open = dueToday(useApp.getState().cards, store.today()).flashLearning;
      if (open.length === 0) break;
      for (const c of open) store.answerCard(c.id, 3);
    }
    expect(useApp.getState().cards.get(`${id}|fr-de`)?.stage).toBe(4);
    expect(useApp.getState().cards.get(`${id}|de-fr`)?.stage).toBe(3);
    expect(knownWordIds(useApp.getState().cards).has(id)).toBe(true);
    expect(dueToday(useApp.getState().cards, store.today()).typeDue).toHaveLength(0);
    store.setClockOffset(DAY_MS);
    const typed = dueToday(useApp.getState().cards, store.today()).typeDue;
    expect(typed.map((c) => c.id)).toEqual([`${id}|de-fr`]);
    store.touchDay();
    store.answerCard(typed[0].id, 3, { ms: 3000, input: 'x' });
    expect(useApp.getState().cards.get(`${id}|de-fr`)?.stage).toBe(4);
    // Tagesminimum: die fälligen Karten sind erledigt
    expect(goalProgress(useApp.getState().days.get(store.today())).met).toBe(true);
  });

  it('„Kenn ich schon“ überspringt die Lernphase und zählt zum Tageswert der neuen Wörter', async () => {
    await store.createProfile('Alex');
    expect(store.startNewWord(WORDS[3].id, 'known', { ms: 900 })).toEqual([]);
    const s = useApp.getState();
    expect(s.cards.get(`${WORDS[3].id}|de-fr`)?.stage).toBe(4);
    expect(s.cards.get(`${WORDS[3].id}|fr-de`)?.stage).toBe(4);
    expect(s.reviews.at(-1)?.mode).toBe('known');
    expect(s.days.get(store.today())?.newWords).toBe(1);
    // ein zweiter Aufruf für dasselbe Wort ändert nichts
    store.startNewWord(WORDS[3].id, 3);
    expect(useApp.getState().days.get(store.today())?.newWords).toBe(1);
  });

  it('ein Lernstand der ersten Fassung wird beim Öffnen einmal umgestellt', async () => {
    await store.createProfile('Alex');
    const id = WORDS[5].id;
    store.introduce([id]);
    // so sah ein gelerntes Wort früher aus: beide Richtungen warten auf den gemeinsamen Test
    const old = [...useApp.getState().cards.values()].map((c) => ({ ...c, stage: 3 as const, step: 2 as const, learned: true, lastDay: store.today() - 1 }));
    store.getRepo()!.put('cards', old);
    store.getRepo()!.put('kv', [{ id: 'cardModel', value: 1 }]);
    await store.flush();
    useApp.setState({ status: 'loading', profiles: [], profile: null });
    await store.init(driver);
    const s = useApp.getState();
    expect(s.cards.get(`${id}|fr-de`)).toMatchObject({ stage: 4 });
    expect(s.cards.get(`${id}|fr-de`)?.fsrs).not.toBeNull();
    expect(s.cards.get(`${id}|de-fr`)).toMatchObject({ stage: 3, fsrs: null });
  });

  it('Satzkarten, eigene Wörter, Listen und vorgemerkte Wörter', async () => {
    await store.createProfile('Alex');
    const sentence = store.addSentence({ fr: 'Elle est allée au cinéma.', de: 'Sie ist ins Kino gegangen.', cloze: 'allée', source: 'bilanz', topicId: 'a2-01' });
    expect(store.addSentence({ fr: 'Elle est allée au cinéma.', de: '', cloze: 'allée', source: 'bilanz' }).id).toBe(sentence.id);
    expect(useApp.getState().cards.get(`${sentence.id}|de-fr`)?.stage).toBe(3);
    const word = store.addCustomWord({ fr: 'la trottinette', de: 'der Roller' });
    expect(store.wordOf(word.id)?.custom).toBe(true);
    expect(useApp.getState().cards.has(`${word.id}|fr-de`)).toBe(true);
    const list = store.saveList({ name: 'Urlaub', wordIds: [WORDS[10].id] });
    store.saveList({ id: list.id, name: 'Urlaub 2', wordIds: [WORDS[10].id, WORDS[11].id] });
    expect(useApp.getState().lists).toHaveLength(1);
    store.prioritize([WORDS[50].id]);
    expect(useApp.getState().priority).toEqual([WORDS[50].id]);
    store.introduce([WORDS[50].id]);
    expect(useApp.getState().priority).toEqual([]);
    store.removeSentence(sentence.id);
    await store.flush();
    await store.reload();
    expect(useApp.getState().sentences.size).toBe(0);
    expect(useApp.getState().cards.has(`${sentence.id}|de-fr`)).toBe(false);
  });

  it('Sicherung und Wiederherstellung', async () => {
    await store.createProfile('Alex');
    store.introduce([WORDS[0].id]);
    const backup = await store.exportData();
    store.introduce([WORDS[1].id]);
    await store.importData(backup);
    expect(useApp.getState().cards.size).toBe(2);
    await expect(store.importData('{"foo":1}')).rejects.toThrow();
  });

  it('Demo-Stand aus 60 Lerntagen', async () => {
    await store.createProfile('Alex');
    const snap = demoSnapshot({ days: 60, today: store.today(), newPerDay: 20, deviceId: useApp.getState().deviceId, skipEvery: 9 });
    await store.replaceData(snap);
    const s = useApp.getState();
    const known = knownWordIds(s.cards);
    expect(known.size).toBeGreaterThan(900);
    expect(s.units.size).toBeGreaterThan(3);
    const due = dueToday(s.cards, store.today());
    expect(due.flashDue.length + due.typeDue.length).toBeGreaterThan(20);
  });
});
