import { openDB } from 'idb';
import type { Driver, Row } from './driver';

/** IndexedDB im Browser: ein Objektspeicher „docs“ mit dem Schlüssel [profile, coll, id]. */
export async function openDriver(name = 'polly'): Promise<Driver> {
  const db = await openDB(name, 1, {
    upgrade(database) {
      const store = database.createObjectStore('docs', { keyPath: ['profile', 'coll', 'id'] });
      store.createIndex('profile', 'profile');
      store.createIndex('dirty', ['profile', 'dirty']);
    },
  });
  return {
    async load(profile) {
      return (await db.getAllFromIndex('docs', 'profile', profile)) as Row[];
    },
    async put(rows) {
      if (rows.length === 0) return;
      const tx = db.transaction('docs', 'readwrite');
      for (const r of rows) void tx.store.put(r);
      await tx.done;
    },
    async dirty(profile, limit) {
      return (await db.getAllFromIndex('docs', 'dirty', [profile, 1], limit)) as Row[];
    },
    async clean(rows) {
      if (rows.length === 0) return;
      const tx = db.transaction('docs', 'readwrite');
      for (const ref of rows) {
        const r = (await tx.store.get([ref.profile, ref.coll, ref.id])) as Row | undefined;
        if (r && r.updated === ref.updated) void tx.store.put({ ...r, dirty: 0 });
      }
      await tx.done;
    },
    async merge(rows) {
      if (rows.length === 0) return 0;
      let applied = 0;
      const tx = db.transaction('docs', 'readwrite');
      for (const r of rows) {
        const own = (await tx.store.get([r.profile, r.coll, r.id])) as Row | undefined;
        if (own && own.updated >= r.updated) continue;
        void tx.store.put(r);
        applied++;
      }
      await tx.done;
      return applied;
    },
    async touch(profile) {
      const tx = db.transaction('docs', 'readwrite');
      let cursor = await tx.store.index('profile').openCursor(profile);
      while (cursor) {
        if ((cursor.value as Row).dirty !== 1) void cursor.update({ ...(cursor.value as Row), dirty: 1 });
        cursor = await cursor.continue();
      }
      await tx.done;
    },
    async wipe(profile) {
      const tx = db.transaction('docs', 'readwrite');
      let cursor = await tx.store.index('profile').openCursor(profile);
      while (cursor) {
        void cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    },
  };
}
