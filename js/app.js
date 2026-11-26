import { units, lessons, sounds } from '../content/course.js';
import { esc, shuffle } from './util.js';
import { lessonItems, cardIndex } from './steps.js';
import * as audio from './audio.js';
import * as store from './store.js';
import * as sync from './sync.js';
import { runLesson } from './lesson.js';
import { runReview } from './review.js';
import { icon } from './icons.js';

const VERSION = '1.0.0';
const course = { units, lessons };
const cards = cardIndex(lessons);
const app = document.getElementById('app');
let fullscreen = false; // während Lektion/Wiederholung keine Neuzeichnung durch Sync

// ───────────────────────── Navigation
const TABS = [
  { href: '#/', id: 'home', label: 'Lernen', ic: 'learn' },
  { href: '#/review', id: 'review', label: 'Wiederholen', ic: 'repeat' },
  { href: '#/sounds', id: 'sounds', label: 'Aussprache', ic: 'sound' },
  { href: '#/settings', id: 'settings', label: 'Einstellungen', ic: 'gear' },
];

function shell(active, html) {
  fullscreen = false;
  const due = store.dueCards().length;
  app.innerHTML = `
    <div class="page">${html}</div>
    <nav class="tabs" aria-label="Hauptnavigation">
      ${TABS.map((t) => `<a href="${t.href}" class="${t.id === active ? 'on' : ''}" ${t.id === active ? 'aria-current="page"' : ''}>
        ${icon(t.ic)}<span>${t.label}</span>${t.id === 'review' && due ? `<em>${due}</em>` : ''}</a>`).join('')}
    </nav>`;
  window.scrollTo(0, 0);
}

function syncBadge() {
  const s = sync.status;
  const cls = { ok: 'ok', syncing: 'busy', error: 'err', offline: 'off', off: 'none' }[s.state] || 'none';
  const t = s.state === 'ok' && s.at ? `Synchronisiert ${new Date(s.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : s.msg;
  return `<a class="sync ${cls}" href="#/settings" title="${esc(t)}">${icon('cloud')}<span>${esc(t)}</span></a>`;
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

function go(hash) {
  if (location.hash === hash) route(); else location.hash = hash;
}

// ───────────────────────── Übersicht
function lessonAudio(l) {
  const { words, sentences, lines } = lessonItems(l);
  const all = [...words, ...sentences, ...lines];
  return { have: all.filter((x) => audio.has(x.fa, x.voice)).length, total: all.length };
}

function homeView() {
  const next = lessons.find((l) => !store.state.lessons[l.id]?.done) || null;
  const due = store.dueCards().length;
  const doneCount = lessons.filter((l) => store.state.lessons[l.id]?.done).length;
  const html = `
    <header class="top">
      <div class="brand"><b>Goftogu</b><span>Persisch sprechen</span></div>
      ${syncBadge()}
    </header>
    <section class="today">
      <div class="stat">${icon('fire')}<b>${store.streak()}</b><span>Tage in Folge</span></div>
      <div class="stat"><b>${store.todayXp()}</b><span>XP heute</span></div>
      <div class="stat"><b>${doneCount}/${lessons.length}</b><span>Lektionen</span></div>
    </section>
    ${due ? `<a class="cta review-cta" href="#/review/run">${icon('repeat')}<div><b>${due} ${due === 1 ? 'Karte' : 'Karten'} fällig</b><span>Kurz wiederholen, bevor du Neues lernst</span></div>${icon('arrow')}</a>` : ''}
    ${next ? `<a class="cta next-cta" href="#/lesson/${next.id}"><div class="n">${lessons.indexOf(next) + 1}</div><div><small>${doneCount ? 'Weiter mit' : 'Starte mit'}</small><b>${esc(next.title)}</b><span>${esc(next.subtitle)}</span></div>${icon('arrow')}</a>`
      : `<div class="cta next-cta done"><div><b>Alle Lektionen geschafft!</b><span>Bleib mit der Wiederholung dran.</span></div></div>`}
    ${units.map((u) => `
      <h2 class="unit">${esc(u.title)}</h2>
      <ol class="lessons">
        ${lessons.filter((l) => l.unit === u.id).map((l) => {
          const st = store.state.lessons[l.id];
          const a = lessonAudio(l);
          const n = lessons.indexOf(l) + 1;
          return `<li><a class="lesson ${st?.done ? 'is-done' : ''} ${l === next ? 'is-next' : ''}" href="#/lesson/${l.id}">
            <span class="num">${st?.done ? icon('check') : n}</span>
            <span class="txt"><b>${esc(l.title)}</b><small>${esc(l.subtitle)}</small></span>
            <span class="meta">${a.have < a.total ? `<span class="audio-meter" title="Audio ${a.have}/${a.total}">${icon('play')}${Math.round((a.have / a.total) * 100)}%</span>` : ''}</span>
          </a></li>`;
        }).join('')}
      </ol>`).join('')}
    <p class="foot-note">Nur gesprochenes Alltagspersisch (Teheran). Umschrift statt Schrift – alles zum Nachsprechen.</p>`;
  shell('home', html);
}

function startLesson(l) {
  fullscreen = true;
  audio.stop();
  runLesson(app, l, course, {
    onExit: () => go('#/'),
    onNext: (n) => { location.hash = `#/lesson/${n.id}`; },
  });
}

// ───────────────────────── Wiederholen
function reviewView() {
  const due = store.dueCards();
  const learned = Object.keys(store.state.cards).filter((k) => cards.has(k));
  const byLesson = lessons.map((l) => ({ l, items: learned.map((k) => cards.get(k)).filter((it) => it.lessonId === l.id) })).filter((g) => g.items.length);
  const soon = Object.values(store.state.cards).filter((c) => c.due > Date.now() && c.due < Date.now() + 864e5).length;
  const html = `
    <header class="top"><div class="brand"><b>Wiederholen</b><span>Spaced Repetition</span></div>${syncBadge()}</header>
    <section class="card-box">
      ${due.length ? `<p class="big-num"><b>${due.length}</b> ${due.length === 1 ? 'Karte ist' : 'Karten sind'} fällig</p>
        <a class="btn primary wide" href="#/review/run">${icon('repeat')} Jetzt wiederholen${due.length > store.settings().reviewLimit ? ` (${store.settings().reviewLimit})` : ''}</a>`
      : `<p class="big-num">${learned.length ? 'Alles erledigt für jetzt.' : 'Noch keine Karten.'}</p>
        <p class="hint">${learned.length ? `${soon ? `In den nächsten 24 Stunden werden ${soon} Karten fällig.` : 'Die nächsten Karten kommen später wieder.'}` : 'Nach jeder Lektion landen die neuen Wörter und Sätze hier.'}</p>
        ${learned.length ? '<a class="btn ghost wide" href="#/review/extra">Extra-Runde (zählt nicht für die Planung)</a>' : ''}`}
    </section>
    ${byLesson.length ? `<h2 class="unit">Deine Wörter und Sätze <small>${learned.length}</small></h2>
      ${byLesson.map((g) => `<details class="wordlist"><summary>${esc(g.l.title)} <small>${g.items.length}</small></summary>
        <ul>${g.items.map((it) => `<li><button class="wl-play" data-k="${esc(it.key)}" aria-label="Anhören">${icon('play')}</button>
          <span class="translit">${esc(it.t)}</span><span class="de">${esc(it.de)}</span></li>`).join('')}</ul></details>`).join('')}` : ''}`;
  shell('review', html);
  app.querySelectorAll('.wl-play').forEach((b) => {
    b.onclick = () => { const it = cards.get(b.dataset.k); audio.play(it.fa, it.voice); };
  });
}

function startReview(extra) {
  const limit = store.settings().reviewLimit;
  let keys;
  if (extra) keys = shuffle(Object.keys(store.state.cards).filter((k) => cards.has(k))).slice(0, 12);
  else keys = store.dueCards().map(([k]) => k).filter((k) => cards.has(k)).slice(0, limit);
  fullscreen = true;
  runReview(app, cards, { keys, extra, onExit: () => go('#/review') });
}

// ───────────────────────── Aussprache
function soundsView() {
  const findWord = (t) => {
    for (const l of lessons) {
      const it = lessonItems(l).words.find((w) => w.t === t);
      if (it) return it;
    }
    return null;
  };
  const html = `
    <header class="top"><div class="brand"><b>Aussprache</b><span>So liest du die Umschrift</span></div></header>
    <p class="intro-p">Die App zeigt kein persisches Alphabet, sondern eine Umschrift. Die meisten Buchstaben sprichst du wie im Deutschen – hier die Ausnahmen. Betont wird meistens die letzte Silbe.</p>
    <ul class="sounds">
      ${sounds.map((s) => `<li>
        <span class="sym">${esc(s.sym)}</span>
        <div><p>${esc(s.de)}</p><div class="ex">${s.ex.map((t) => {
          const w = findWord(t);
          return w ? `<button class="ex-btn" data-t="${esc(t)}">${icon('play')}<span class="translit">${esc(t)}</span><small>${esc(w.de)}</small></button>` : '';
        }).join('')}</div></div></li>`).join('')}
    </ul>
    <section class="card-box">
      <h3>Gesprochen vs. geschrieben</h3>
      <p>Persisch klingt im Alltag deutlich anders, als es geschrieben wird. Diese App lehrt dir nur die gesprochene Teheraner Form. Wo es einen Unterschied gibt, siehst du ihn als <span class="tag">Förmlich</span>-Hinweis – nur zur Info, nicht zum Lernen.</p>
      <ul class="rules">
        <li><b>ân → un:</b> Tehrân → Tehrun, nân → nun, khiyâbân → khiyâbun</li>
        <li><b>„ist“ → -e:</b> gerân ast → gerun-e</li>
        <li><b>-id → -in:</b> dârid → dârin, beravid → berin</li>
        <li><b>Verkürzungen:</b> mikhâham → mikhâm, beravam → beram, yek → ye</li>
        <li><b>„und“ → -o:</b> khâhar va barâdar → khâhar-o barâdar</li>
        <li><b>„in“:</b> dar → tu</li>
      </ul>
    </section>`;
  shell('sounds', html);
  app.querySelectorAll('.ex-btn').forEach((b) => {
    b.onclick = () => {
      const w = findWord(b.dataset.t);
      audio.play(w.fa, w.voice).then((r) => { if (r.missing) toast('Audio für dieses Wort ist noch nicht generiert.'); });
    };
  });
}

// ───────────────────────── Einstellungen
async function settingsView() {
  const s = store.settings();
  const c = sync.getCfg();
  const flagged = Object.entries(store.state.flagged).filter(([, f]) => f.on);
  const st = audio.stats();
  const html = `
    <header class="top"><div class="brand"><b>Einstellungen</b><span>Version ${VERSION}</span></div></header>

    <section class="card-box">
      <h3>${icon('cloud')} Synchronisation über GitHub</h3>
      <p class="hint">Dein Fortschritt wird in einem <b>privaten</b> GitHub-Repo gespeichert, damit Mac und iPhone denselben Stand haben. Der Zugangsschlüssel wird nur auf diesem Gerät gespeichert – nie im Code.</p>
      <div class="sync-state ${sync.status.state}">${esc(sync.status.msg)}${sync.status.at ? ` · zuletzt ${new Date(sync.status.at).toLocaleString('de-DE')}` : ''}</div>
      <label>Repo (privat)
        <input id="repo" value="${esc(c.owner ? `${c.owner}/${c.repo}` : c.repo)}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="benutzername/goftogu-fortschritt"></label>
      <label>Zugangsschlüssel (Fine-grained Token)
        <input id="token" type="password" value="${esc(c.token)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
      <div class="row">
        <button class="btn primary" id="connect">${c.token ? 'Jetzt synchronisieren' : 'Verbinden'}</button>
        ${c.token ? '<button class="btn ghost" id="forget">Schlüssel entfernen</button>' : ''}
      </div>
      <details class="how"><summary>So erstellst du den Schlüssel</summary>
        <ol>
          <li>Auf github.com: <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>.</li>
          <li>Name z. B. „Goftogu“, Ablauf nach Wunsch (max. 1 Jahr).</li>
          <li><b>Repository access:</b> „Only select repositories“ → nur dein privates Fortschritts-Repo.</li>
          <li><b>Permissions → Repository → Contents:</b> „Read and write“. Sonst nichts.</li>
          <li>Token kopieren und hier einfügen. Auf dem iPhone geht das per „Universelle Zwischenablage“ vom Mac aus.</li>
        </ol>
        <p>Wichtig: Auf dem iPhone den Schlüssel in der App vom Home-Bildschirm eingeben – nicht in Safari, die beiden haben getrennte Speicher.</p>
      </details>
    </section>

    <section class="card-box">
      <h3>${icon('play')} Audio</h3>
      <label class="switch"><input type="checkbox" id="autoplay" ${s.autoplay ? 'checked' : ''}><span>Automatisch vorsprechen</span></label>
      <label class="switch"><input type="checkbox" id="speakPause" ${s.speakPause ? 'checked' : ''}><span>Pause zum Nachsprechen</span></label>
      <label>Sprechtempo
        <select id="rate">${[[0.8, 'Langsamer (0,8×)'], [0.9, 'Etwas langsamer (0,9×)'], [1, 'Normal']].map(([v, l]) => `<option value="${v}" ${s.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="hint">${st.files} Aufnahmen verfügbar · <span id="cached">…</span> offline gespeichert</p>
      <button class="btn ghost" id="dl">Alle Aufnahmen offline speichern</button>
      ${flagged.length ? `<div class="flagged"><p><b>${flagged.length}</b> als fehlerhaft markiert – werden beim nächsten Lauf von <code>tools/generate-audio.mjs --redo flagged</code> neu erzeugt:</p>
        <ul>${flagged.map(([, f]) => `<li>${esc(f.t)}</li>`).join('')}</ul>
        <button class="btn ghost" id="unflag">Markierungen löschen</button></div>` : ''}
    </section>

    <section class="card-box">
      <h3>${icon('repeat')} Wiederholung</h3>
      <label>Karten pro Wiederholung
        <select id="reviewLimit">${[10, 20, 30, 50].map((n) => `<option ${s.reviewLimit === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    </section>

    <section class="card-box danger">
      <h3>Fortschritt zurücksetzen</h3>
      <p class="hint">Löscht alle Lektionen, Karten und XP – auf allen synchronisierten Geräten.</p>
      <button class="btn ghost" id="reset">Zurücksetzen …</button>
    </section>`;
  shell('settings', html);

  const $ = (id) => document.getElementById(id);
  $('connect').onclick = async () => {
    const raw = $('repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const [a, b] = raw.includes('/') ? raw.split('/') : ['', raw];
    const token = $('token').value.trim();
    if (!token) return toast('Bitte zuerst den Zugangsschlüssel einfügen.');
    $('connect').disabled = true;
    try {
      await sync.connect({ token, owner: a, repo: b || 'goftogu-fortschritt' });
      toast(sync.status.state === 'ok' ? 'Synchronisiert ✓' : sync.status.msg);
    } catch (e) { toast(e.message); }
    settingsView();
  };
  $('forget') && ($('forget').onclick = () => { sync.forget(); settingsView(); });
  $('autoplay').onchange = (e) => store.setSettings({ autoplay: e.target.checked });
  $('speakPause').onchange = (e) => store.setSettings({ speakPause: e.target.checked });
  $('rate').onchange = (e) => store.setSettings({ rate: +e.target.value });
  $('reviewLimit').onchange = (e) => store.setSettings({ reviewLimit: +e.target.value });
  $('dl').onclick = async () => {
    $('dl').disabled = true;
    await audio.cacheAll((d, t) => { const el = $('cached'); if (el) el.textContent = `${d}/${t}`; });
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
    b.textContent = 'Wirklich alles löschen? Nochmal tippen.';
    b.classList.add('armed');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Zurücksetzen …'; b.classList.remove('armed'); } }, 4000);
  };
  audio.cachedCount().then((n) => { const el = $('cached'); if (el) el.textContent = `${n}/${st.files}`; });
}

// ───────────────────────── Kleinkram
let toastTimer;
function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// Markierungen auflösen, wenn die Datei inzwischen neu erzeugt wurde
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
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  navigator.storage?.persist?.().catch(() => {});
  await audio.loadIndex();
  clearResolvedFlags();
  store.setSyncHook(() => sync.schedule());
  sync.onStatus(() => {
    const el = document.querySelector('.sync');
    if (el && !fullscreen) el.outerHTML = syncBadge();
  });
  let lastU = store.state.u;
  store.onChange(() => {
    // Neue Daten vom anderen Gerät → Übersicht neu zeichnen
    if (!fullscreen && store.state.u !== lastU && !location.hash.startsWith('#/settings')) { lastU = store.state.u; route(); }
  });
  window.addEventListener('hashchange', route);
  route();
  if (sync.isConfigured()) sync.syncNow();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync.syncNow(); } });
  window.addEventListener('online', () => sync.syncNow());
  if (store.settings().autoDownload && navigator.onLine) {
    setTimeout(() => audio.cacheAll().catch(() => {}), 2500);
  }
}

boot();
