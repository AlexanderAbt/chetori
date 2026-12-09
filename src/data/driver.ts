/**
 * Speicher-Schnittstelle: eine einzige Tabelle aus Dokumenten, je Profil und Sammlung.
 * Zwei Treiber: SQLite auf dem Handy (platform.native.ts), IndexedDB im Browser (platform.web.ts).
 * Für Tests und Werkzeuge gibt es den Treiber im Arbeitsspeicher.
 */
export type Row = {
  profile: string;
  coll: string;
  id: string;
  data: unknown;
  /** Zeitpunkt der letzten Änderung (echte Uhr), entscheidet beim Abgleich: der spätere Stand gewinnt */
  updated: number;
  /** 1 = noch nicht zum Server übertragen */
  dirty: 0 | 1;
  /** 1 = gelöscht (bleibt als Markierung stehen, damit der Abgleich die Löschung weiterträgt) */
  deleted: 0 | 1;
};

export type RowRef = Pick<Row, 'profile' | 'coll' | 'id' | 'updated'>;

export interface Driver {
  load(profile: string): Promise<Row[]>;
  put(rows: readonly Row[]): Promise<void>;
  dirty(profile: string, limit: number): Promise<Row[]>;
  /** als übertragen markieren, aber nur Zeilen, die seitdem nicht wieder geändert wurden */
  clean(rows: readonly RowRef[]): Promise<void>;
  /**
   * Zeilen vom Server übernehmen: Eine Zeile wird nur geschrieben, wenn sie neuer ist als die
   * eigene (der spätere Stand gewinnt). Liefert, wie viele Zeilen übernommen wurden.
   */
  merge(rows: readonly Row[]): Promise<number>;
  /** alle Zeilen eines Profils als „noch zu übertragen“ markieren (beim Verbinden mit einem Server) */
  touch(profile: string): Promise<void>;
  wipe(profile: string): Promise<void>;
}

const keyOf = (r: Pick<Row, 'profile' | 'coll' | 'id'>) => `${r.profile}\u0000${r.coll}\u0000${r.id}`;

export function memoryDriver(): Driver {
  const rows = new Map<string, Row>();
  return {
    async load(profile) {
      return [...rows.values()].filter((r) => r.profile === profile).map((r) => ({ ...r }));
    },
    async put(list) {
      for (const r of list) rows.set(keyOf(r), { ...r, data: structuredClone(r.data) });
    },
    async dirty(profile, limit) {
      return [...rows.values()].filter((r) => r.profile === profile && r.dirty === 1).slice(0, limit).map((r) => ({ ...r }));
    },
    async clean(list) {
      for (const ref of list) {
        const r = rows.get(keyOf(ref));
        if (r && r.updated === ref.updated) r.dirty = 0;
      }
    },
    async merge(list) {
      let applied = 0;
      for (const r of list) {
        const own = rows.get(keyOf(r));
        if (own && own.updated >= r.updated) continue;
        rows.set(keyOf(r), { ...r, data: structuredClone(r.data) });
        applied++;
      }
      return applied;
    },
    async touch(profile) {
      for (const r of rows.values()) if (r.profile === profile) r.dirty = 1;
    },
    async wipe(profile) {
      for (const [key, r] of rows) if (r.profile === profile) rows.delete(key);
    },
  };
}
