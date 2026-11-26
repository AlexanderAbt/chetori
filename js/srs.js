// Vereinfachtes SM-2 (Spaced Repetition)
const MIN = 60e3;
const DAY = 864e5;

export function newCard(now = Date.now(), weak = false) {
  // Neue Karten kommen am nächsten Tag dran, Wackelkandidaten sofort.
  return { due: weak ? now : now + 18 * 3600e3, ivl: 0, ease: 2.5, reps: 0, lapses: 0, u: now };
}

// g: 1 = nochmal, 2 = schwer, 3 = gut, 4 = leicht
export function grade(card, g, now = Date.now()) {
  const c = { ...card, u: now };
  if (g === 1) {
    c.reps = 0;
    c.lapses = (c.lapses || 0) + 1;
    c.ivl = 0;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.due = now + 10 * MIN;
    return c;
  }
  let ivl;
  if (c.reps === 0) ivl = g === 4 ? 3 : 1;
  else if (c.reps === 1) ivl = g === 2 ? 2 : g === 3 ? 3 : 5;
  else ivl = c.ivl * (g === 2 ? 1.2 : g === 3 ? c.ease : c.ease * 1.3);
  if (g === 2) c.ease = Math.max(1.3, c.ease - 0.15);
  if (g === 4) c.ease = c.ease + 0.15;
  ivl = Math.max(1, ivl * (0.95 + Math.random() * 0.1));
  c.ivl = Math.round(ivl * 10) / 10;
  c.reps += 1;
  // 3 Std. früher, damit die Karte am Zieltag morgens schon fällig ist
  c.due = now + c.ivl * DAY - 3 * 3600e3;
  return c;
}

export function previewLabel(card, g) {
  if (g === 1) return '10 Min.';
  const d = grade(card, g, 0).ivl;
  return d < 1.5 ? '1 Tag' : `${Math.round(d)} Tage`;
}
