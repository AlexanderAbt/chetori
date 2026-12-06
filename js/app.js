import { units, lessons, sounds } from '../content/course.js';
import { esc, shuffle } from './util.js';
import { lessonItems, cardIndex } from './steps.js';
import * as audio from './audio.js';
import * as store from './store.js';
import * as sync from './sync.js';
import { runLesson } from './lesson.js';
import { runReview } from './review.js';
import { icon, logo, spk } from './icons.js';

const APP = 'Chetori';
const VERSION = '2.0.0';
const course = { units, lessons };
const cards = cardIndex(lessons);
const app = document.getElementById('app');
let fullscreen = false;

// ───────────────────────── Darstellung
function applyTheme() {
  const t = store.settings().theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1117' : '#f6f4ef');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// ───────────────────────── Navigation
const TABS = [
  { href: '#/', id: 'home', label: 'Lernen', ic: 'home' },
  { href: '#/review', id: 'review', label: 'Wiederholen', ic: 'cards' },
  { href: '#/sounds', id: 'sounds', label: 'Aussprache', ic: 'wave' },
  { href: '#/settings', id: 'settings', label: 'Einstellungen', ic: 'gear' },
];

function shell(active, html) {
  fullscreen = false;
  const due = store.dueCards().length;
  app.innerHTML = `
    <div class="page">${html}</div>
    <nav class="tabs" aria-label="Hauptnavigation">
      ${TABS.map((t) => `<a href="${t.href}" class="${t.id === active ? 'on' : ''}" ${t.id === active ? 'aria-current="page"' : ''}>
        ${icon(t.ic)}<span>${t.label}</span>${t.id === 'review' && due ? `<span class="badge">${due > 99 ? '99+' : due}</span>` : ''}</a>`).join('')}
    </nav>`;
  window.scrollTo(0, 0);
  wireSpeakers(app);
}

// Alle Lautsprecher mit data-k (Karten-Schlüssel) oder data-w (Wort) verdrahten
function wireSpeakers(root) {
  root.querySelectorAll('.spk[data-k]').forEach((b) => {
    b.onclick = () => play(cards.get(b.dataset.k), b);
  });
}
function play(it, btn) {
  if (!it) return;
  const p = audio.play(it.fa, it.voice, { rate: store.settings().rate });
  btn?.classList.add('playing');
  p.then((r) => { btn?.classList.remove('playing'); if (r.missing) { btn?.classList.add('missing'); toast('Für dieses Wort gibt es noch keine Aufnahme.'); } });
}

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [view, arg] = h.split('/');
  if (view === 'lesson') {
    const l = lessons.find((x) => x.id === arg);
    if (l) return startLesson(l);
  }
  if (view === 'review') return arg === 'run' || arg === 'extra' ? startReview(arg === 'extra') : reviewView();
  if (view === 'sounds') return soundsView();
  if (view === 'settings') return settingsView();
  return homeView();
}
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

// ───────────────────────── Startseite
const isDone = (l) => !!store.state.lessons[l.id]?.done;
const minutesFor = (l) => Math.max(6, Math.round((l.words.length * 2 + l.sentences.length * 2 + l.dialog.lines.length * 1.2) * 0.3));

function audioShare(l) {
  const { words, sentences, lines } = lessonItems(l);
  const all = [...words, ...sentences, ...lines];
  return all.filter((x) => audio.has(x.fa, x.voice)).length / all.length;
}

function homeView() {
  const next = lessons.find((l) => !isDone(l)) || null;
  const nextUnit = next ? units.find((u) => u.id === next.unit) : null;
  const due = store.dueCards().length;
  const doneCount = lessons.filter(isDone).length;
  const st = store.streak();
  const levels = [...new Set(units.map((u) => u.level))];
  const anyAudio = audio.stats().files > 0; // „Audio x %“ erst zeigen, wenn es überhaupt Aufnahmen gibt

  const unitHtml = (u, i) => {
    const ls = lessons.filter((l) => l.unit === u.id);
    if (!ls.length) return '';
    const d = ls.filter(isDone).length;
    const current = next && next.unit === u.id;
    const complete = d === ls.length;
    return `<details class="unit ${current ? 'current' : ''} ${complete ? 'complete' : ''}" ${current ? 'open' : ''}>
      <summary>
        <span class="u-num">${complete ? icon('check') : i + 1}</span>
        <span class="u-txt"><b>${esc(u.title)}</b><span class="u-bar"><i style="width:${Math.round((d / ls.length) * 100)}%"></i></span></span>
        <span class="u-count">${d}/${ls.length}</span>${icon('down')}
      </summary>
      <ul class="lessons">${ls.map((l) => {
        const n = lessons.indexOf(l) + 1;
        const share = audioShare(l);
        return `<li><a class="lesson ${isDone(l) ? 'done' : ''} ${l === next ? 'next' : ''}" href="#/lesson/${l.id}">
          <span class="dot">${isDone(l) ? icon('check') : n}</span>
          <span class="l-txt"><b>${esc(l.title)}</b><small>${esc(l.subtitle)}</small></span>
          ${anyAudio && share < 1 ? `<span class="l-audio" title="Anteil vorhandener Aufnahmen">${share === 0 ? 'Audio folgt' : `Audio ${Math.round(share * 100)} %`}</span>` : ''}
          ${icon('chevron')}</a></li>`;
      }).join('')}</ul>
    </details>`;
  };

  const html = `
    <header class="appbar">
      <a class="wordmark" href="#/">${logo}${APP}</a>
      <span class="streak ${st ? 'on' : ''}" title="Tage in Folge gelernt">${icon('flame')} ${st}</span>
    </header>

    ${next ? `<section class="hero">
      <div class="eyebrow"><span class="level">${esc(nextUnit.level)}</span> Lektion ${lessons.indexOf(next) + 1} von ${lessons.length}</div>
      <h2>${esc(next.title)}</h2>
      <p class="sub">${esc(next.subtitle)}</p>
      <div class="meta"><span>${icon('clock')} ca. ${minutesFor(next)} Min.</span><span>${icon('ear')} ${next.words.length} Wörter</span><span>${icon('mic')} Dialog</span></div>
      <a class="btn primary wide" href="#/lesson/${next.id}">${doneCount ? 'Weiterlernen' : 'Erste Lektion starten'}</a>
    </section>` : `<section class="hero"><h2>Kurs abgeschlossen!</h2><p class="sub">Du hast alle ${lessons.length} Lektionen geschafft. Bleib mit der Wiederholung dran.</p></section>`}

    ${due ? `<a class="tile" href="#/review/run"><span class="tile-ic">${icon('refresh')}</span><div><b>${due} ${due === 1 ? 'Karte' : 'Karten'} wiederholen</b><small>Dauert nur ein paar Minuten</small></div>${icon('chevron')}</a>` : ''}
    ${syncNotice(doneCount > 0)}

    <div class="section-h"><h3>Dein Kurs</h3><span>${doneCount} von ${lessons.length} Lektionen</span></div>
    ${levels.map((lv) => `<div class="level-h">${lv === 'A1' ? 'Niveau A1 · Grundlagen' : 'Niveau A2 · Alltag sicher meistern'}</div>
      ${units.map((u, i) => (u.level === lv ? unitHtml(u, i) : '')).join('')}`).join('')}
    ${lessons.length < 100 ? '<p class="empty small">Weitere Lektionen sind in Arbeit.</p>' : ''}`;
  shell('home', html);
}

// Ohne eingerichtete Synchronisation liegt der Lernstand nur in diesem Browser – das soll man sehen.
const syncProblem = () => sync.status.state === 'error';
function syncNotice(hasProgress) {
  let title, sub;
  if (syncProblem()) [title, sub] = ['Synchronisation klappt nicht', sync.status.msg];
  else if (sync.isConfigured()) return '';
  else if (hasProgress) [title, sub] = ['Lernstand nur auf diesem Gerät', 'Synchronisation einrichten, damit er auf allen Geräten ankommt'];
  else [title, sub] = ['Schon auf einem anderen Gerät gelernt?', 'Synchronisation einrichten und Lernstand holen'];
  return `<a class="tile" href="#/settings"><span class="tile-ic">${icon('cloud')}</span><div><b>${esc(title)}</b><small>${esc(sub)}</small></div>${icon('chevron')}</a>`;
}

function startLesson(l) {
  fullscreen = true;
  audio.stop();
  runLesson(app, l, course, { onExit: () => go('#/'), onNext: (n) => { location.hash = `#/lesson/${n.id}`; } });
}

// ───────────────────────── Wiederholen
function reviewView() {
  const due = store.dueCards();
  const learned = Object.keys(store.state.cards).filter((k) => cards.has(k));
  const groups = lessons.map((l) => ({ l, items: learned.map((k) => cards.get(k)).filter((it) => it.lessonId === l.id) })).filter((g) => g.items.length);
  const soon = Object.values(store.state.cards).filter((c) => c.due > Date.now() && c.due < Date.now() + 864e5).length;
  const limit = store.settings().reviewLimit;
  const html = `
    <h1 class="page-title">Wiederholen</h1>
    <p class="page-sub">Wörter und Sätze kommen genau dann wieder, wenn du sie sonst vergessen würdest.</p>
    <section class="card">
      ${due.length ? `<h3>${due.length} ${due.length === 1 ? 'Karte ist' : 'Karten sind'} fällig</h3>
        <p class="muted small">${due.length > limit ? `Eine Runde hat ${limit} Karten.` : 'Hören, verstehen, selbst sagen.'}</p>
        <div class="btns"><a class="btn primary wide" href="#/review/run">Wiederholung starten</a></div>`
      : `<h3>${learned.length ? 'Alles erledigt' : 'Noch nichts zu wiederholen'}</h3>
        <p class="muted small">${learned.length ? (soon ? `In den nächsten 24 Stunden werden ${soon} Karten fällig.` : 'Die nächsten Karten kommen in ein paar Tagen.') : 'Nach jeder Lektion landen die neuen Wörter und Sätze hier.'}</p>
        ${learned.length ? '<div class="btns"><a class="btn secondary wide" href="#/review/extra">Extra-Runde üben</a></div>' : ''}`}
    </section>
    ${groups.length ? `<div class="group-h">DEIN WORTSCHATZ · ${learned.length}</div>
      <div class="list">${groups.map((g) => `<details class="wl"><summary><span>${lessons.indexOf(g.l) + 1}. ${esc(g.l.title)}</span><small>${g.items.length}</small></summary>
        <ul>${g.items.map((it) => `<li>${spk(`data-k="${esc(it.key)}"`, 'sm')}<div><b>${esc(it.t)}</b><small>${esc(it.de)}</small></div></li>`).join('')}</ul></details>`).join('')}</div>` : ''}`;
  shell('review', html);
}

function startReview(extra) {
  const limit = store.settings().reviewLimit;
  const keys = extra
    ? shuffle(Object.keys(store.state.cards).filter((k) => cards.has(k))).slice(0, 12)
    : store.dueCards().map(([k]) => k).filter((k) => cards.has(k)).slice(0, limit);
  fullscreen = true;
  runReview(app, cards, { keys, extra, onExit: () => go('#/review') });
}

// ───────────────────────── Aussprache
function findWord(t) {
  for (const l of lessons) {
    const it = lessonItems(l).words.find((w) => w.t === t);
    if (it) return it;
  }
  return null;
}

function soundsView() {
  const html = `
    <h1 class="page-title">Aussprache</h1>
    <p class="page-sub">${APP} zeigt Persisch in lateinischer Umschrift. Die meisten Buchstaben sprichst du wie im Deutschen – hier sind die Ausnahmen. Tippe auf den Lautsprecher neben einem Wort, um es zu hören.</p>
    <div class="list">
      ${sounds.map((s) => `<div class="sound">
        <span class="sym">${esc(s.sym)}</span>
        <div style="flex:1;min-width:0"><p>${esc(s.de)}</p><div class="examples">${s.ex.map((t) => {
          const w = findWord(t);
          return w ? `<div class="example">${spk(`data-k="${esc(w.key)}"`, 'sm')}<b>${esc(t)}</b><small>${esc(w.de)}</small></div>` : '';
        }).join('')}</div></div></div>`).join('')}
    </div>
    <div class="group-h">GESPROCHEN STATT GESCHRIEBEN</div>
    <section class="card">
      <p class="muted small" style="margin-top:0">Gesprochenes Persisch klingt deutlich anders als geschriebenes. Du lernst hier nur die gesprochene Teheraner Form. Wo es einen Unterschied gibt, zeigt die Lektion die förmliche Variante zum Wiedererkennen.</p>
      <ul class="rules">
        <li><b>ân → un</b><span class="arrow">·</span>Tehrân → Tehrun, nân → nun, khiyâbân → khiyâbun</li>
        <li><b>ast → -e</b><span class="arrow">·</span>gerân ast → gerun-e („ist teuer“)</li>
        <li><b>-id → -in</b><span class="arrow">·</span>dârid → dârin, beravid → berin</li>
        <li><b>Kürzer</b><span class="arrow">·</span>mikhâham → mikhâm, beravam → beram, yek → ye</li>
        <li><b>va → -o</b><span class="arrow">·</span>khâhar va barâdar → khâhar-o barâdar</li>
        <li><b>dar → tu</b><span class="arrow">·</span>dar Tehrân → tu Tehrun</li>
      </ul>
    </section>`;
  shell('sounds', html);
}

// ───────────────────────── Einstellungen
function settingsView() {
  const s = store.settings();
  const c = sync.getCfg();
  const flagged = Object.entries(store.state.flagged).filter(([, f]) => f.on);
  const st = audio.stats();
  const ss = sync.status;
  const html = `
    <h1 class="page-title">Einstellungen</h1>

    <div class="group-h">SYNCHRONISATION</div>
    <section class="card">
      <h3>Mac und iPhone abgleichen</h3>
      <p class="muted small">Dein Lernstand wird in einem privaten GitHub-Repo gespeichert. Der Zugangsschlüssel bleibt nur auf diesem Gerät.</p>
      <div class="status ${ss.state}">${icon(ss.state === 'ok' ? 'check' : 'cloud')}<span>${esc(ss.msg)}${ss.at ? ` · ${new Date(ss.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</span></div>
      <label class="field">Privates Repo
        <input id="repo" value="${esc(c.owner ? `${c.owner}/${c.repo}` : c.repo)}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="benutzername/chetori-fortschritt"></label>
      <label class="field">Zugangsschlüssel (Fine-grained Token)
        <input id="token" type="password" value="${esc(c.token)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
      <div class="btns">
        <button class="btn primary" id="connect">${c.token ? 'Jetzt abgleichen' : 'Verbinden'}</button>
        ${c.token ? '<button class="btn quiet" id="forget">Schlüssel entfernen</button>' : ''}
      </div>
      <details class="how"><summary>So bekommst du den Schlüssel</summary>
        <ol>
          <li>github.com → <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b></li>
          <li>Name „${APP}“, Ablauf nach Wunsch (höchstens ein Jahr)</li>
          <li><b>Repository access:</b> „Only select repositories“ → dein privates Fortschritts-Repo</li>
          <li><b>Permissions → Contents:</b> „Read and write“ – sonst nichts</li>
          <li>Kopieren und oben einfügen. Aufs iPhone kommt er per Universeller Zwischenablage vom Mac.</li>
        </ol>
        <p class="small muted">Auf dem iPhone in der App vom Home-Bildschirm eingeben, nicht in Safari – die beiden haben getrennte Speicher.</p>
      </details>
    </section>

    <div class="group-h">LERNEN</div>
    <div class="list">
      <div class="row"><label for="autoplay">Automatisch vorsprechen</label><span class="switch"><input type="checkbox" id="autoplay" ${s.autoplay ? 'checked' : ''}><span></span></span></div>
      <div class="row"><label for="speakPause">Pause zum Nachsprechen</label><span class="switch"><input type="checkbox" id="speakPause" ${s.speakPause ? 'checked' : ''}><span></span></span></div>
      <div class="row"><label for="rate">Sprechtempo</label><select id="rate">${[[0.8, 'Langsamer'], [0.9, 'Etwas langsamer'], [1, 'Normal']].map(([v, l]) => `<option value="${v}" ${s.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="row"><label for="reviewLimit">Karten pro Wiederholung</label><select id="reviewLimit">${[10, 20, 30, 50].map((n) => `<option ${s.reviewLimit === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><label for="theme">Darstellung</label><select id="theme">${[['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'Wie das System']].map(([v, l]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>

    <div class="group-h">AUFNAHMEN</div>
    <section class="card">
      <p class="small muted" style="margin-top:0">${st.files} Aufnahmen verfügbar, <span id="cached">…</span> davon offline gespeichert.</p>
      <div class="btns"><button class="btn secondary" id="dl">Alle offline speichern</button></div>
      ${flagged.length ? `<p class="small" style="margin-top:16px"><b>${flagged.length}</b> als fehlerhaft gemerkt – werden beim nächsten Audio-Lauf neu aufgenommen:</p>
        <p class="small muted">${flagged.map(([, f]) => esc(f.t)).join(' · ')}</p>
        <button class="btn quiet" id="unflag">Liste leeren</button>` : ''}
    </section>

    <div class="group-h">FORTSCHRITT</div>
    <section class="card">
      <p class="small muted" style="margin-top:0">Löscht Lektionen, Karten und Lerntage – auf allen verbundenen Geräten.</p>
      <div class="btns"><button class="btn danger" id="reset">Fortschritt zurücksetzen</button></div>
    </section>
    <p class="empty small">${APP} ${VERSION}</p>`;
  shell('settings', html);

  const $ = (id) => document.getElementById(id);
  $('connect').onclick = async () => {
    const raw = $('repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const [a, b] = raw.includes('/') ? raw.split('/') : ['', raw];
    const token = $('token').value.trim();
    if (!token) return toast('Bitte zuerst den Zugangsschlüssel einfügen.');
    $('connect').disabled = true;
    try {
      await sync.connect({ token, owner: a, repo: b || 'chetori-fortschritt' });
      toast(sync.status.state === 'ok' ? 'Abgeglichen' : sync.status.msg);
    } catch (e) { toast(e.message); }
    settingsView();
  };
  $('forget') && ($('forget').onclick = () => { sync.forget(); settingsView(); });
  $('autoplay').onchange = (e) => store.setSettings({ autoplay: e.target.checked });
  $('speakPause').onchange = (e) => store.setSettings({ speakPause: e.target.checked });
  $('rate').onchange = (e) => store.setSettings({ rate: +e.target.value });
  $('reviewLimit').onchange = (e) => store.setSettings({ reviewLimit: +e.target.value });
  $('theme').onchange = (e) => { store.setSettings({ theme: e.target.value }); applyTheme(); };
  $('dl').onclick = async () => {
    $('dl').disabled = true;
    await audio.cacheAll((d, t) => { const el = $('cached'); if (el) el.textContent = `${d}`; void t; });
    toast('Alle Aufnahmen sind offline verfügbar.');
    if ($('dl')) $('dl').disabled = false;
  };
  $('unflag') && ($('unflag').onclick = () => {
    for (const k of Object.keys(store.state.flagged)) store.state.flagged[k] = { ...store.state.flagged[k], on: false, u: Date.now() };
    store.save();
    settingsView();
  });
  $('reset').onclick = (e) => {
    const b = e.currentTarget;
    if (b.dataset.armed) { store.reset(); toast('Fortschritt zurückgesetzt.'); settingsView(); return; }
    b.dataset.armed = '1';
    b.textContent = 'Wirklich alles löschen?';
    b.classList.add('armed');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Fortschritt zurücksetzen'; b.classList.remove('armed'); } }, 4000);
  };
  audio.cachedCount().then((n) => { const el = $('cached'); if (el) el.textContent = n; });
}

// ───────────────────────── Kleinkram
let toastTimer;
function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

function clearResolvedFlags() {
  let changed = false;
  for (const [k, f] of Object.entries(store.state.flagged)) {
    if (!f.on) continue;
    const i = k.indexOf('|');
    const now = audio.file(k.slice(i + 1), k.slice(0, i));
    if (now && now !== f.file) { store.state.flagged[k] = { ...f, on: false, u: Date.now() }; changed = true; }
  }
  if (changed) store.save();
}

async function boot() {
  applyTheme();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  await audio.loadIndex();
  clearResolvedFlags();
  store.setSyncHook(() => sync.schedule());
  let lastU = store.state.u;
  store.onChange(() => {
    if (!fullscreen && store.state.u !== lastU && !location.hash.startsWith('#/settings')) { lastU = store.state.u; route(); }
  });
  let lastProblem = syncProblem();
  sync.onStatus(() => {
    if (location.hash.startsWith('#/settings') && !document.activeElement?.matches('input')) settingsView();
    // Startseite neu zeichnen, wenn ein Sync-Fehler auftaucht oder verschwindet
    const onHome = !location.hash.replace(/^#\/?/, '');
    if (syncProblem() !== lastProblem && onHome && !fullscreen) route();
    lastProblem = syncProblem();
  });
  window.addEventListener('hashchange', route);
  route();
  if (sync.isConfigured()) sync.syncNow();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync.syncNow(); });
  window.addEventListener('online', () => sync.syncNow());
  if (store.settings().autoDownload && navigator.onLine) setTimeout(() => audio.cacheAll().catch(() => {}), 3000);
}

boot();
