import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
  Platform: { OS: 'web' },
}));

import { createApp } from '@/server/app';
import { connectCode } from '@/server/config';
import { openStore, type Store } from '@/server/store';
import { WORDS } from '@/src/content/pack';
import { memoryDriver, type Driver } from '@/src/data/driver';
import { connect, disconnect, normalizeUrl, parseConnectCode, syncNow, useSync } from '@/src/services/sync';
import * as store from '@/src/state/store';

const { useApp } = store;
const BASE = 'http://mac.test:8787';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let server: Store;
let tokens: { alex: string; leon: string };
let online = true;

/** Ein „Gerät“: eigener Speicher. Wechselt die App auf dieses Gerät, als wäre sie dort gestartet. */
async function device(driver: Driver, name: string): Promise<void> {
  await store.flush();
  useApp.setState({ status: 'loading', profiles: [], profile: null, clockOffset: 0 });
  await store.init(driver);
  if (!useApp.getState().profile) await store.createProfile(name);
}

beforeEach(() => {
  server = openStore();
  tokens = { alex: server.addUser('Alex').token, leon: server.addUser('Leon').token };
  const app = createApp({ store: server, ai: null });
  online = true;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!online) throw new TypeError('Network request failed');
    return app.request(url.replace(BASE, ''), init);
  });
  useSync.setState({ status: 'off', lastAt: null, error: null, partners: [], health: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Abgleich zwischen Geräten', () => {
  it('ein zweites Gerät bekommt den ganzen Lernstand und trägt Neues zurück', async () => {
    const phone = memoryDriver();
    const laptop = memoryDriver();
    await device(phone, 'Alex');
    store.introduce([WORDS[0].id, WORDS[1].id]);
    store.answerCard(`${WORDS[0].id}|fr-de`, 3, { ms: 900 });
    store.updateSettings({ newPerDay: 15 });
    expect(await connect(connectCode(BASE, tokens.alex))).toEqual({ ok: true, user: 'Alex' });
    expect(useSync.getState().status).toBe('idle');
    expect(useApp.getState().profile?.remote).toMatchObject({ url: BASE, user: 'Alex' });
    const sent = server.docCount(server.users()[0].id);
    expect(sent).toBeGreaterThan(5);

    // Laptop: leeres Profil, verbinden, alles ist da
    await device(laptop, 'Alex');
    expect(useApp.getState().cards.size).toBe(0);
    expect((await connect(BASE, tokens.alex)).ok).toBe(true);
    expect(useApp.getState().cards.size).toBe(4);
    expect(useApp.getState().reviews).toHaveLength(1);
    expect(useApp.getState().settings.newPerDay).toBe(15);

    // am Laptop weiterlernen, das Handy bekommt es
    await sleep(3);
    store.introduce([WORDS[2].id]);
    store.updateSettings({ newPerDay: 25 });
    expect(await syncNow()).toBe(true);
    await device(phone, 'Alex');
    expect(useApp.getState().cards.size).toBe(4);
    expect(await syncNow()).toBe(true);
    expect(useApp.getState().cards.size).toBe(6);
    expect(useApp.getState().settings.newPerDay).toBe(25);
    // nichts mehr offen: ein weiterer Abgleich überträgt nichts
    expect(await phone.dirty(useApp.getState().profile!.id, 10)).toEqual([]);
  });

  it('ohne Netz geht nichts verloren: Änderungen werden später übertragen', async () => {
    const phone = memoryDriver();
    await device(phone, 'Alex');
    expect((await connect(BASE, tokens.alex)).ok).toBe(true);
    const before = server.docCount(server.users()[0].id);
    online = false;
    store.introduce([WORDS[3].id]);
    expect(await syncNow()).toBe(false);
    expect(useSync.getState().status).toBe('offline');
    expect(useApp.getState().cards.size).toBe(2);
    online = true;
    expect(await syncNow()).toBe(true);
    expect(useSync.getState().status).toBe('idle');
    expect(server.docCount(server.users()[0].id)).toBeGreaterThan(before);
  });

  it('Tageszeiten zweier Geräte zählen zusammen, statt sich zu überschreiben', async () => {
    const phone = memoryDriver();
    const laptop = memoryDriver();
    await device(phone, 'Alex');
    await connect(BASE, tokens.alex);
    store.addTime('vocab', 120);
    await syncNow();
    await device(laptop, 'Alex');
    await connect(BASE, tokens.alex);
    store.addTime('write', 200);
    await syncNow();
    const day = store.today();
    expect(useApp.getState().days.get(day)?.seconds).toMatchObject({ vocab: 120, write: 200 });
    await device(phone, 'Alex');
    await syncNow();
    expect(useApp.getState().days.get(day)?.seconds).toMatchObject({ vocab: 120, write: 200 });
    expect(useApp.getState().days.get(day)?.goalMet).toBe(true);
  });

  it('der Partner sieht Serie und Fortschritt, aber keine Karten', async () => {
    const alexPhone = memoryDriver();
    const leonPhone = memoryDriver();
    await device(alexPhone, 'Alex');
    store.introduce([WORDS[0].id]);
    store.addTime('vocab', 400);
    await connect(BASE, tokens.alex);
    await device(leonPhone, 'Leon');
    expect((await connect(BASE, tokens.leon)).ok).toBe(true);
    expect(useApp.getState().cards.size).toBe(0);
    const partners = useSync.getState().partners;
    expect(partners).toHaveLength(1);
    expect(partners[0]).toMatchObject({ name: 'Alex', streak: 1, todayGoalMet: true, weekSeconds: 400 });
    // Alex sieht Leon erst nach dessen Abgleich
    await device(alexPhone, 'Alex');
    await syncNow();
    expect(useSync.getState().partners.map((p) => p.name)).toEqual(['Leon']);
  });

  it('ohne Server: die anderen Profile auf dem Gerät sind die Partner', async () => {
    const tablet = memoryDriver();
    await device(tablet, 'Alex');
    store.addTime('vocab', 350);
    await store.createProfile('Leon');
    await syncNow();
    expect(useSync.getState().status).toBe('off');
    expect(useSync.getState().partners).toHaveLength(1);
    expect(useSync.getState().partners[0]).toMatchObject({ name: 'Alex', weekSeconds: 350, todayGoalMet: true });
  });

  it('meldet einen falschen Schlüssel und eine falsche Adresse verständlich', async () => {
    await device(memoryDriver(), 'Alex');
    expect(await connect(BASE, 'falsch')).toEqual({ ok: false, error: 'Der Server kennt diesen Schlüssel nicht.' });
    online = false;
    expect(await connect(BASE, tokens.alex)).toEqual({ ok: false, error: 'Unter dieser Adresse ist kein Polly-Server erreichbar.' });
    expect((await connect('', '')).ok).toBe(false);
    expect(useApp.getState().profile?.remote).toBeUndefined();
  });

  it('verbindet keine Test-Stände aus dem Entwickler-Menü', async () => {
    await device(memoryDriver(), 'Alex');
    store.setClockOffset(86_400_000);
    expect(await connect(BASE, tokens.alex)).toMatchObject({ ok: false, error: expect.stringContaining('Datum') });
    store.setClockOffset(0);
    store.setDeviceValue(`demo:${useApp.getState().profile!.id}`, true);
    expect(await connect(BASE, tokens.alex)).toMatchObject({ ok: false, error: expect.stringContaining('Demo-Lernstand') });
    expect(server.docCount(server.users()[0].id)).toBe(0);
    store.setDeviceValue(`demo:${useApp.getState().profile!.id}`, false);
    expect((await connect(BASE, tokens.alex)).ok).toBe(true);
  });

  it('trennen lässt den Lernstand auf dem Gerät', async () => {
    await device(memoryDriver(), 'Alex');
    store.introduce([WORDS[0].id]);
    await connect(BASE, tokens.alex);
    disconnect();
    expect(useApp.getState().profile?.remote).toBeUndefined();
    expect(useApp.getState().cards.size).toBe(2);
    await syncNow();
    expect(useSync.getState().status).toBe('off');
  });

  it('liest Verbindungscode und Adresse', () => {
    expect(parseConnectCode(`  ${connectCode('http://mac.local:8787', 'abc-DEF_1')} `)).toEqual({ url: 'http://mac.local:8787', token: 'abc-DEF_1' });
    expect(parseConnectCode('http://mac.local:8787')).toBeNull();
    expect(normalizeUrl('mac.local:8787/')).toBe('http://mac.local:8787');
    expect(normalizeUrl('https://polly.example.org')).toBe('https://polly.example.org');
  });
});
