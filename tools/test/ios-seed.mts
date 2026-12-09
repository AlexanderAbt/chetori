// Legt im Simulator ein Profil mit Demo-Lernstand an (ohne Tippen): schreibt direkt in die App-Datenbank.
import { DatabaseSync } from 'node:sqlite';
import * as store from '../../src/state/store.ts';
import { memoryDriver } from '../../src/data/driver.ts';
import { demoSnapshot } from '../../src/state/demo.ts';

const [dbPath, name = 'Alex', days = '45'] = process.argv.slice(2);
const driver = memoryDriver();
await store.init(driver);
await store.createProfile(name);
const s = store.useApp.getState();
if (Number(days) > 0) await store.replaceData(demoSnapshot({ days: Number(days), today: store.today(), newPerDay: 20, deviceId: s.deviceId, skipEvery: 11 }));
await store.flush();
const rows = [...(await driver.load('_')), ...(await driver.load(s.profile!.id))];
const db = new DatabaseSync(dbPath);
db.exec('DELETE FROM docs');
const insert = db.prepare('INSERT OR REPLACE INTO docs (profile, coll, id, data, updated, dirty, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)');
db.exec('BEGIN');
for (const r of rows) insert.run(r.profile, r.coll, r.id, JSON.stringify(r.data), r.updated, r.dirty, r.deleted);
db.exec('COMMIT');
db.close();
console.log(`${rows.length} Zeilen für ${name} geschrieben`);
