/**
 * Warteschlange einer Lernsitzung. Karten in den Lernschritten kommen nach einigen Minuten wieder
 * (wie bei Anki). Ist sonst nichts mehr zu tun, kommen sie früher: Niemand muss warten.
 */
import type { Requeue } from './machine';

/** `new` = erster Kontakt mit einem Wort, das noch keine Karten hat. */
export type SessionItem = { kind: 'new'; wordId: string } | { kind: 'card'; cardId: string };

export type Session = {
  /** was noch der Reihe nach kommt */
  main: SessionItem[];
  /** Karten, die wiederkommen, mit dem Zeitpunkt (ms), ab dem sie dran sind */
  waiting: { cardId: string; at: number }[];
  /** zuletzt gezeigte Karte (kommt nicht zweimal direkt hintereinander, solange es anderes gibt) */
  last?: string;
};

const MINUTE = 60_000;

/** `learning` sind Karten, die schon in den Lernschritten stecken: Sie sind sofort dran, in dieser Reihenfolge. */
export function createSession(main: SessionItem[], learning: string[] = [], now = 0): Session {
  return { main: [...main], waiting: learning.map((cardId, i) => ({ cardId, at: now - learning.length + i })) };
}

export function remaining(session: Session): number {
  return session.main.length + session.waiting.length;
}

/** Nimmt die nächste Karte aus der Warteschlange. `now` ist die aktuelle Zeit in ms. */
export function nextItem(session: Session, now: number): { item: SessionItem | null; session: Session } {
  const byTime = [...session.waiting].sort((a, b) => a.at - b.at);
  const pick = (cardId: string): { item: SessionItem; session: Session } => ({
    item: { kind: 'card', cardId },
    session: { ...session, waiting: session.waiting.filter((w) => w.cardId !== cardId), last: cardId },
  });
  const ready = byTime.find((w) => w.at <= now && w.cardId !== session.last);
  if (ready) return pick(ready.cardId);
  if (session.main.length > 0) {
    const [item, ...main] = session.main;
    return { item, session: { ...session, main, last: item.kind === 'card' ? item.cardId : undefined } };
  }
  if (byTime.length > 0) {
    // nichts anderes mehr da: die Karte kommt früher als geplant
    const other = byTime.find((w) => w.cardId !== session.last) ?? byTime[0];
    return pick(other.cardId);
  }
  return { item: null, session };
}

/** Karte nach einigen Minuten wieder einreihen. */
export function requeue(session: Session, items: readonly Requeue[], now: number): Session {
  let waiting = session.waiting;
  for (const r of items) {
    waiting = [...waiting.filter((w) => w.cardId !== r.cardId), { cardId: r.cardId, at: now + r.minutes * MINUTE }];
  }
  return { ...session, waiting };
}

/** Karte bald noch einmal (z. B. „Auch richtig, gesucht war …“: ohne Abzug). */
export function requeueSoon(session: Session, cardId: string, now: number): Session {
  return requeue(session, [{ cardId, minutes: 0.5 }], now);
}

/**
 * Neue Wörter zwischen die übrigen Karten mischen: nach je `every` Karten eines. Was übrig
 * bleibt, kommt ans Ende.
 */
export function interleave(cards: readonly SessionItem[], fresh: readonly SessionItem[], every = 3): SessionItem[] {
  const out: SessionItem[] = [];
  let next = 0;
  cards.forEach((item, i) => {
    out.push(item);
    if ((i + 1) % every === 0 && next < fresh.length) out.push(fresh[next++]);
  });
  return [...out, ...fresh.slice(next)];
}

/** Neue Wörter hinten anfügen (z. B. „noch 5 neue Wörter“). */
export function append(session: Session, items: SessionItem[]): Session {
  return { ...session, main: [...session.main, ...items] };
}
