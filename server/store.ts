/**
 * Speicher des Servers: eine SQLite-Datei (node:sqlite, ohne zusätzliche Pakete).
 *
 *   users      die erlaubten Konten (Alex, Leon) mit dem Hash ihres Schlüssels
 *   docs       der Lernstand als Dokumente je Konto; `seq` zählt Änderungen hoch
 *   summaries  was der Partner sehen darf (Serie und Fortschritt)
 *   ai_usage   Zahl der KI-Aufrufe je Konto und Tag
 */
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { PartnerSummary } from '../src/core/types';
import type { SyncResponse, SyncRow } from '../src/shared/api';

export type User = { id: string; name: string };

/** Zeilen je Antwort; mehr holt die App in weiteren Runden. */
export const PAGE = 1000;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

type DocRow = { coll: string; id: string; data: string; updated: number; deleted: number; seq: number };

export type Store = ReturnType<typeof openStore>;

export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS docs (
      user TEXT NOT NULL, coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
      updated INTEGER NOT NULL, deleted INTEGER NOT NULL, seq INTEGER NOT NULL,
      PRIMARY KEY (user, coll, id)
    );
    CREATE INDEX IF NOT EXISTS docs_seq ON docs (user, seq);
    CREATE TABLE IF NOT EXISTS summaries (user TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_usage (user TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_usage_user ON ai_usage (user, at);
  `);

  const getDoc = db.prepare('SELECT updated FROM docs WHERE user = ? AND coll = ? AND id = ?');
  const putDoc = db.prepare(
    `INSERT INTO docs (user, coll, id, data, updated, deleted, seq) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user, coll, id) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = excluded.deleted, seq = excluded.seq`,
  );
  const fullDoc = db.prepare('SELECT coll, id, data, updated, deleted, seq FROM docs WHERE user = ? AND coll = ? AND id = ?');
  const maxSeq = db.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM docs WHERE user = ?');
  const since = db.prepare('SELECT coll, id, data, updated, deleted, seq FROM docs WHERE user = ? AND seq > ? ORDER BY seq LIMIT ?');

  const toRow = (r: DocRow): SyncRow & { seq: number } => ({ coll: r.coll, id: r.id, data: JSON.parse(r.data), updated: r.updated, deleted: r.deleted ? 1 : 0, seq: r.seq });

  return {
    close: () => db.close(),

    // ---------- Konten ----------

    /** Legt ein Konto an und liefert den Schlüssel. Er steht nur hier im Klartext. */
    addUser(name: string): User & { token: string } {
      const id = `u_${randomBytes(6).toString('hex')}`;
      const token = randomBytes(24).toString('base64url');
      db.prepare('INSERT INTO users (id, name, token_hash, created) VALUES (?, ?, ?, ?)').run(id, name.trim(), hash(token), Date.now());
      return { id, name: name.trim(), token };
    },
    /** Neuer Schlüssel für ein bestehendes Konto (der alte gilt nicht mehr). */
    renewToken(id: string): string | undefined {
      const token = randomBytes(24).toString('base64url');
      const result = db.prepare('UPDATE users SET token_hash = ? WHERE id = ?').run(hash(token), id);
      return result.changes ? token : undefined;
    },
    users(): User[] {
      return db.prepare('SELECT id, name FROM users ORDER BY created').all() as User[];
    },
    userByToken(token: string): User | undefined {
      return db.prepare('SELECT id, name FROM users WHERE token_hash = ?').get(hash(token)) as User | undefined;
    },
    removeUser(id: string): boolean {
      db.prepare('DELETE FROM docs WHERE user = ?').run(id);
      db.prepare('DELETE FROM summaries WHERE user = ?').run(id);
      db.prepare('DELETE FROM ai_usage WHERE user = ?').run(id);
      return db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;
    },

    // ---------- Abgleich ----------

    /**
     * Nimmt geänderte Zeilen eines Geräts an und liefert alles, was sich seit `cursor` geändert hat.
     * Je Dokument gewinnt der spätere Stand. Verliert eine geschickte Zeile, kommt der Stand des
     * Servers in der Antwort mit, damit das Gerät ihn übernimmt.
     */
    sync(user: string, cursor: number, rows: readonly SyncRow[]): SyncResponse {
      const accepted = new Set<string>();
      const rejected: (SyncRow & { seq: number })[] = [];
      db.exec('BEGIN');
      try {
        let seq = (maxSeq.get(user) as { seq: number }).seq;
        for (const r of rows) {
          const own = getDoc.get(user, r.coll, r.id) as { updated: number } | undefined;
          if (own && own.updated >= r.updated) {
            if (own.updated > r.updated) rejected.push(toRow(fullDoc.get(user, r.coll, r.id) as DocRow));
            continue;
          }
          seq += 1;
          putDoc.run(user, r.coll, r.id, JSON.stringify(r.data ?? null), r.updated, r.deleted, seq);
          accepted.add(`${r.coll}\u0000${r.id}`);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      const scanned = since.all(user, cursor, PAGE + 1) as DocRow[];
      const more = scanned.length > PAGE;
      const page = more ? scanned.slice(0, PAGE) : scanned;
      const last = more ? page[page.length - 1].seq : (maxSeq.get(user) as { seq: number }).seq;
      const fresh = page.filter((r) => !accepted.has(`${r.coll}\u0000${r.id}`)).map(toRow);
      const known = new Set(fresh.map((r) => `${r.coll}\u0000${r.id}`));
      return { rows: [...fresh, ...rejected.filter((r) => !known.has(`${r.coll}\u0000${r.id}`))], seq: last, more };
    },
    docCount(user: string): number {
      return (db.prepare('SELECT COUNT(*) AS n FROM docs WHERE user = ?').get(user) as { n: number }).n;
    },

    // ---------- Partner-Übersicht ----------

    putSummary(user: string, summary: PartnerSummary): void {
      db.prepare('INSERT INTO summaries (user, data, updated) VALUES (?, ?, ?) ON CONFLICT (user) DO UPDATE SET data = excluded.data, updated = excluded.updated').run(
        user,
        JSON.stringify(summary),
        Date.now(),
      );
    },
    /** Übersichten aller anderen Konten. */
    partners(user: string): PartnerSummary[] {
      const rows = db.prepare('SELECT s.data, u.name, u.id FROM summaries s JOIN users u ON u.id = s.user WHERE s.user <> ? ORDER BY u.created').all(user) as { data: string; name: string; id: string }[];
      return rows.map((r) => ({ ...(JSON.parse(r.data) as PartnerSummary), userId: r.id, name: r.name }));
    },

    // ---------- KI-Verbrauch ----------

    logAi(user: string, kind: string): void {
      db.prepare('INSERT INTO ai_usage (user, kind, at) VALUES (?, ?, ?)').run(user, kind, Date.now());
    },
    aiCallsSince(user: string, at: number): number {
      return (db.prepare('SELECT COUNT(*) AS n FROM ai_usage WHERE user = ? AND at >= ?').get(user, at) as { n: number }).n;
    },
  };
}
