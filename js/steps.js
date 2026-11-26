// Reine Logik: Kurs-Items, Stimmen-Zuordnung, Übungsabfolge einer Lektion.
// Wird von der App und von tools/*.mjs (Node) benutzt – kein DOM hier.
import { norm, tokens, shuffle, pickDistinct } from './util.js';

export const itemKey = (lessonId, kind, t) => `${lessonId}:${kind}:${norm(t)}`;

// Alle Items einer Lektion mit Schlüssel und Stimme
export function lessonItems(lesson) {
  const words = lesson.words.map((w, i) => ({
    ...w, kind: 'w', lessonId: lesson.id, key: itemKey(lesson.id, 'w', w.t),
    voice: w.v || (i % 2 ? 'm' : 'f'),
  }));
  const sentences = lesson.sentences.map((s, i) => ({
    ...s, kind: 's', lessonId: lesson.id, key: itemKey(lesson.id, 's', s.t),
    voice: s.v || (i % 2 ? 'f' : 'm'),
  }));
  const d = lesson.dialog;
  const lines = d.lines.map((l, i) => ({
    ...l, kind: 'd', lessonId: lesson.id, idx: i, key: `${lesson.id}:d:${i}`,
    voice: d.voices[l.s], mine: l.s === d.learner,
  }));
  return { words, sentences, lines };
}

// Alles, was Audio braucht – in Kursreihenfolge (für das Generator-Skript)
export function audioItems(lessons) {
  const out = [];
  const seen = new Set();
  for (const lesson of lessons) {
    const { words, sentences, lines } = lessonItems(lesson);
    for (const it of [...words, ...sentences, ...lines]) {
      const k = `${it.voice}|${it.fa}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ lessonId: lesson.id, voice: it.voice, fa: it.fa, t: it.t, kind: it.kind });
    }
  }
  return out;
}

// Karteikarten-Inhalte (Wörter + Sätze aller Lektionen)
export function cardIndex(lessons) {
  const map = new Map();
  for (const lesson of lessons) {
    const { words, sentences } = lessonItems(lesson);
    for (const it of [...words, ...sentences]) map.set(it.key, it);
  }
  return map;
}

function tipsAfter(lesson, where) {
  return (lesson.tips || []).filter((t) => t.after === where).map((tip) => ({ type: 'tip', tip }));
}

// Baut die Schrittfolge einer Lektion (Babbel-artig)
// hasAudio(fa, voice) → bool, damit Hör-Übungen nur bei vorhandenem Audio entstehen
export function buildSteps(lesson, allLessons, hasAudio = () => false) {
  const { words, sentences, lines } = lessonItems(lesson);
  const idx = allLessons.findIndex((l) => l.id === lesson.id);
  const earlier = allLessons.slice(0, Math.max(0, idx)).flatMap((l) => lessonItems(l).words);
  const later = allLessons.slice(idx + 1).flatMap((l) => lessonItems(l).words);
  const wordPool = [...words, ...earlier, ...later];
  const steps = [{ type: 'intro' }];

  // 1) Neue Wörter in Dreiergruppen: vorstellen → abfragen
  let quizToggle = 0;
  for (let g = 0; g < words.length; g += 3) {
    const group = words.slice(g, g + 3);
    for (const w of group) steps.push({ type: 'present', item: w, label: 'Neues Wort' });
    for (const w of shuffle(group)) {
      const listen = hasAudio(w.fa, w.voice) && quizToggle++ % 2 === 1;
      const near = pickDistinct([...words, ...earlier.slice(-12)].filter((x) => x.key !== w.key), 3, [w.de], (x) => x.de);
      const more = near.length < 3 ? pickDistinct(wordPool.filter((x) => x.key !== w.key && !near.includes(x)), 3 - near.length, [w.de, ...near.map((x) => x.de)], (x) => x.de) : [];
      const distract = [...near, ...more];
      if (listen) {
        steps.push({ type: 'quiz-listen', item: w, options: shuffle([w, ...pickDistinct(wordPool.filter((x) => x.key !== w.key), 3, [w.t], (x) => x.t)]) });
      } else {
        steps.push({ type: 'quiz-meaning', item: w, options: shuffle([w, ...distract]) });
      }
    }
  }
  steps.push(...tipsAfter(lesson, 'words'));

  // 2) Zuordnen (max. 5 Paare je Runde)
  const chunks = [];
  const sh = shuffle(words);
  for (let i = 0; i < sh.length; i += 5) chunks.push(sh.slice(i, i + 5));
  if (chunks.length > 1 && chunks.at(-1).length < 3) {
    const last = chunks.pop();
    chunks.at(-1).push(...last);
  }
  for (const c of chunks) steps.push({ type: 'match', pairs: c });

  // 3) Sätze: vorstellen → Lückentext oder Reihenfolge
  const tokenPool = [...words.flatMap((w) => tokens(w.t)), ...sentences.flatMap((s) => tokens(s.t))];
  sentences.forEach((s, i) => {
    steps.push({ type: 'present', item: s, label: 'Neuer Satz' });
    const toks = tokens(s.t);
    const canOrder = toks.length >= 3;
    const wantCloze = s.gap && (i % 2 === 0 || !canOrder);
    if (wantCloze) {
      const gi = toks.findIndex((x) => norm(x) === norm(s.gap));
      const opts = pickDistinct(tokenPool, 3, [s.gap, ...toks]);
      steps.push({ type: 'cloze', item: s, toks, gapIndex: gi, options: shuffle([toks[gi], ...opts]) });
    } else if (canOrder) {
      steps.push({ type: 'order', item: s, toks, chips: shuffle(toks.map((t, k) => ({ t, k }))) });
    }
    steps.push(...tipsAfter(lesson, i + 1));
  });

  // 4) Abschlussdialog: anhören → Rolle wählen → frei sprechen
  const mine = lines.filter((l) => l.mine);
  const sentPool = [...sentences, ...lines.filter((l) => !l.mine)];
  const role = lines.map((l) => {
    if (!l.mine) return { line: l };
    const others = pickDistinct([...mine, ...sentPool].filter((x) => x !== l), 2, [l.t], (x) => x.t);
    return { line: l, options: shuffle([l, ...others]) };
  });
  steps.push({ type: 'dialog-listen', lines });
  steps.push({ type: 'dialog-role', lines, role });
  steps.push({ type: 'dialog-speak', lines });
  steps.push({ type: 'summary' });
  return steps;
}

// Schritte, die bewertet werden (für Wiederholung bei Fehlern)
export const GRADED = new Set(['quiz-meaning', 'quiz-listen', 'cloze', 'order', 'match']);
