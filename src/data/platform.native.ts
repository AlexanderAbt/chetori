import * as SQLite from 'expo-sqlite';
import type { Driver, Row } from './driver';

type Raw = { profile: string; coll: string; id: string; data: string; updated: number; dirty: number; deleted: number };

const toRow = (r: Raw): Row => ({ ...r, data: JSON.parse(r.data), dirty: r.dirty ? 1 : 0, deleted: r.deleted ? 1 : 0 });

export async function openDriver(): Promise<Driver> {
  const db = await SQLite.openDatabaseAsync('polly.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS docs (
      profile TEXT NOT NULL,
      coll TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL,
      updated INTEGER NOT NULL,
      dirty INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (profile, coll, id)
    );
    CREATE INDEX IF NOT EXISTS docs_dirty ON docs (profile, dirty);
  `);
  return {
    async load(profile) {
      const rows = await db.getAllAsync<Raw>('SELECT * FROM docs WHERE profile = ?', profile);
      return rows.map(toRow);
    },
    async put(rows) {
      if (rows.length === 0) return;
      await db.withExclusiveTransactionAsync(async (txn) => {
        const stmt = await txn.prepareAsync(
          'INSERT OR REPLACE INTO docs (profile, coll, id, data, updated, dirty, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)',
        );
        try {
          for (const r of rows) await stmt.executeAsync(r.profile, r.coll, r.id, JSON.stringify(r.data), r.updated, r.dirty, r.deleted);
        } finally {
          await stmt.finalizeAsync();
        }
      });
    },
    async dirty(profile, limit) {
      const rows = await db.getAllAsync<Raw>('SELECT * FROM docs WHERE profile = ? AND dirty = 1 LIMIT ?', profile, limit);
      return rows.map(toRow);
    },
    async clean(rows) {
      if (rows.length === 0) return;
      await db.withExclusiveTransactionAsync(async (txn) => {
        for (const r of rows) {
          await txn.runAsync('UPDATE docs SET dirty = 0 WHERE profile = ? AND coll = ? AND id = ? AND updated = ?', r.profile, r.coll, r.id, r.updated);
        }
      });
    },
    async merge(rows) {
      if (rows.length === 0) return 0;
      let applied = 0;
      await db.withExclusiveTransactionAsync(async (txn) => {
        const stmt = await txn.prepareAsync(
          `INSERT INTO docs (profile, coll, id, data, updated, dirty, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (profile, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated, dirty = excluded.dirty, deleted = excluded.deleted
           WHERE excluded.updated > docs.updated`,
        );
        try {
          for (const r of rows) {
            const result = await stmt.executeAsync(r.profile, r.coll, r.id, JSON.stringify(r.data), r.updated, r.dirty, r.deleted);
            applied += result.changes;
          }
        } finally {
          await stmt.finalizeAsync();
        }
      });
      return applied;
    },
    async touch(profile) {
      await db.runAsync('UPDATE docs SET dirty = 1 WHERE profile = ?', profile);
    },
    async wipe(profile) {
      await db.runAsync('DELETE FROM docs WHERE profile = ?', profile);
    },
  };
}
