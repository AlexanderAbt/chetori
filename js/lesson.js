// Lektions-Player: zeigt die Schritte aus steps.js nacheinander an.
import { esc, norm, shuffle, sleep } from './util.js';
import { buildSteps, lessonItems, GRADED } from './steps.js';
import * as audio from './audio.js';
import * as store from './store.js';
import { newCard } from './srs.js';
import { icon } from './icons.js';

export function runLesson(root, lesson, course, { onExit, onNext }) {
  const steps = buildSteps(lesson, course.lessons, audio.has);
  const lessonNo = course.lessons.indexOf(lesson) + 1;
  const unit = course.units.find((u) => u.id === lesson.unit);
  const weak = new Set(); // Item-Schlüssel mit Fehlern
  let graded = 0;
  let correct = 0;
  let pos = 0;
  let tok = 0; // ändert sich bei jedem Schritt → laufende Abläufe brechen ab

  root.innerHTML = `
    <div class="player">
      <header class="p-top">
        <button class="icon-btn" data-exit aria-label="Lektion verlassen">${icon('close')}</button>
        <div class="bar" role="progressbar" aria-label="Fortschritt"><i></i></div>
      </header>
      <main class="stage" aria-live="polite"></main>
      <footer class="p-foot"></footer>
    </div>`;
  const stage = root.querySelector('.stage');
  const foot = root.querySelector('.p-foot');
  const bar = root.querySelector('.bar i');
  root.querySelector('[data-exit]').onclick = () => { tok++; audio.stop(); cleanup(); onExit(); };

  const onKey = (e) => {
    if (e.target.matches('input, textarea')) return;
    if (e.key === 'Enter' || (e.key === ' ' && !e.target.matches('button'))) {
      const b = foot.querySelector('.btn.primary:not([disabled])');
      if (b) { e.preventDefault(); b.click(); }
    } else if (/^[1-4]$/.test(e.key)) {
      const b = stage.querySelectorAll('[data-opt]:not([disabled])')[+e.key - 1];
      if (b) b.click();
    } else if (e.key === 'r') {
      stage.querySelector('[data-replay]')?.click();
    }
  };
  document.addEventListener('keydown', onKey);
  const cleanup = () => document.removeEventListener('keydown', onKey);

  const rate = () => store.settings().rate;
  const say = (it, slow = false) => audio.play(it.fa, it.voice, { rate: slow ? 0.7 : rate() });

  // Vorsprechen → Pause zum Nachsprechen
  async function listenRepeat(it, cueEl, t) {
    const set = (html, cls = '') => { if (cueEl && t === tok) { cueEl.hidden = false; cueEl.className = `cue ${cls}`; cueEl.innerHTML = html; } };
    set(`${icon('ear')} Hör genau zu …`, 'listen');
    const r = await say(it);
    if (t !== tok) return;
    if (r.missing) { set('Audio für diesen Eintrag ist noch nicht generiert.', 'missing'); return; }
    if (!r.ok) { set(`${icon('play')} Tippe auf den Text, um ihn zu hören.`, 'missing'); return; }
    if (!store.settings().speakPause) { cueEl.hidden = true; return; }
    const ms = Math.min(9000, Math.max(1600, (r.duration || 1.5) * 1300 + 700));
    set(`${icon('mic')} Jetzt du – sprich laut nach! <span class="cue-bar"><i style="animation-duration:${ms}ms"></i></span>`, 'speak');
    await sleep(ms);
    set(`${icon('check')} Super. Nochmal hören? Tipp auf den Text.`, 'done');
  }

  function setFoot(kind, { text = '', label = 'Weiter', onClick } = {}) {
    if (kind === 'none') { foot.className = 'p-foot'; foot.innerHTML = ''; return; }
    foot.className = `p-foot ${kind}`;
    const msg = kind === 'ok' ? `<div class="fb">${icon('check')} <b>${text || 'Richtig!'}</b></div>`
      : kind === 'bad' ? `<div class="fb">${icon('close')} <span>Richtig wäre: <b>${text}</b></span></div>` : '';
    foot.innerHTML = `${msg}<button class="btn primary wide">${esc(label)}</button>`;
    foot.querySelector('button').onclick = onClick || next;
  }

  function wrong(step, item) {
    if (item) weak.add(item.key);
    if (!step.retry && GRADED.has(step.type)) {
      const copy = { ...step, retry: true };
      if (copy.options) copy.options = shuffle(copy.options);
      if (copy.chips) copy.chips = shuffle(copy.chips);
      const at = steps.findIndex((s) => s.type === 'dialog-listen');
      steps.splice(at < 0 ? steps.length - 1 : at, 0, copy);
    }
  }
  function scored(ok) { graded++; if (ok) correct++; }

  function next() {
    pos++;
    show();
  }

  function show() {
    tok++;
    audio.stop();
    const step = steps[pos];
    bar.style.width = `${Math.round((pos / (steps.length - 1)) * 100)}%`;
    stage.scrollTop = 0;
    stage.className = `stage s-${step.type}`;
    setFoot('none');
    R[step.type](step, tok);
  }

  const bubble = (l, { hideT = false, hideDe = false } = {}) => `
    <div class="bubble ${l.mine ? 'me' : 'them'}" data-line="${l.idx}">
      <div class="who">${esc(lesson.dialog.names[l.s])}</div>
      <div class="bt ${hideT ? 'concealed' : ''}" data-say="${l.idx}">${esc(l.t)}</div>
      <div class="bd ${hideDe ? 'concealed' : ''}">${esc(l.de)}</div>
      ${l.note ? `<div class="bn">${esc(l.note)}</div>` : ''}
    </div>`;

  const R = {
    intro() {
      const { words, sentences } = lessonItems(lesson);
      stage.innerHTML = `
        <div class="kicker">Lektion ${lessonNo} · ${esc(unit?.title || '')}</div>
        <h1 class="l-title">${esc(lesson.title)}</h1>
        <p class="l-sub">${esc(lesson.subtitle)}</p>
        <p class="l-intro">${esc(lesson.intro)}</p>
        <ul class="l-plan">
          <li>${icon('ear')} ${words.length} neue Wörter</li>
          <li>${icon('chat')} ${sentences.length} Sätze für den Alltag</li>
          <li>${icon('mic')} Abschlussdialog „${esc(lesson.dialog.title)}“</li>
        </ul>
        <p class="hint">Alles wird vorgesprochen. Sprich jedes Mal laut nach – auch wenn es sich am Anfang komisch anfühlt.</p>`;
      setFoot('next', { label: 'Los geht’s' });
    },

    present(step, t) {
      const it = step.item;
      stage.innerHTML = `
        <div class="kicker">${esc(step.label)}</div>
        <button class="phrase" data-replay aria-label="Anhören: ${esc(it.t)}">${esc(it.t)}</button>
        <div class="meaning">${esc(it.de)}</div>
        <div class="cue" hidden></div>
        ${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}
        ${it.formal ? `<div class="formal"><span class="tag">Förmlich</span><b>${esc(it.formal)}</b>${it.fnote ? `<span>${esc(it.fnote)}</span>` : ''}</div>` : ''}
        <div class="tools">
          <button class="chip-btn" data-again>${icon('play')} Nochmal</button>
          <button class="chip-btn" data-slow>${icon('slow')} Langsam</button>
          <button class="chip-btn subtle" data-flag>${icon('flag')} Audio klingt falsch</button>
        </div>`;
      const cue = stage.querySelector('.cue');
      const again = () => listenRepeat(it, cue, tok);
      stage.querySelector('[data-replay]').onclick = again;
      stage.querySelector('[data-again]').onclick = again;
      stage.querySelector('[data-slow]').onclick = () => say(it, true);
      stage.querySelector('[data-flag]').onclick = (e) => flag(it, e.currentTarget);
      if (store.settings().autoplay) listenRepeat(it, cue, t);
      setFoot('next');
    },

    'quiz-meaning'(step) {
      const it = step.item;
      stage.innerHTML = `
        <div class="kicker">Was bedeutet das?</div>
        <button class="phrase sm" data-replay>${esc(it.t)}</button>
        <div class="opts">${step.options.map((o, i) => `<button class="opt" data-opt="${i}">${esc(o.de)}</button>`).join('')}</div>`;
      stage.querySelector('[data-replay]').onclick = () => say(it);
      if (store.settings().autoplay) say(it);
      choose(step, it, (o) => o.key === it.key, `${it.t} = ${it.de}`);
    },

    'quiz-listen'(step) {
      const it = step.item;
      stage.innerHTML = `
        <div class="kicker">Was hörst du?</div>
        <button class="big-play" data-replay aria-label="Anhören">${icon('play')}</button>
        <button class="link-btn" data-slow>${icon('slow')} langsam</button>
        <div class="opts">${step.options.map((o, i) => `<button class="opt translit" data-opt="${i}">${esc(o.t)}</button>`).join('')}</div>`;
      stage.querySelector('[data-replay]').onclick = () => say(it);
      stage.querySelector('[data-slow]').onclick = () => say(it, true);
      say(it);
      choose(step, it, (o) => o.key === it.key, `${it.t} (${it.de})`);
    },

    match(step) {
      const left = shuffle(step.pairs);
      const right = shuffle(step.pairs);
      stage.innerHTML = `
        <div class="kicker">Ordne zu</div>
        <p class="hint">Tippe ein persisches Wort an und dann die passende Bedeutung.</p>
        <div class="match">
          <div class="col">${left.map((w) => `<button class="opt translit" data-l="${esc(w.key)}">${esc(w.t)}</button>`).join('')}</div>
          <div class="col">${right.map((w) => `<button class="opt" data-r="${esc(w.key)}">${esc(w.de)}</button>`).join('')}</div>
        </div>`;
      let sel = null; // {side, key, el}
      let left2 = step.pairs.length;
      let errs = 0;
      const byKey = Object.fromEntries(step.pairs.map((w) => [w.key, w]));
      stage.querySelectorAll('.match .opt').forEach((b) => {
        b.onclick = () => {
          if (b.classList.contains('done')) return;
          const side = b.dataset.l ? 'l' : 'r';
          const key = b.dataset.l || b.dataset.r;
          if (side === 'l') say(byKey[key]);
          if (!sel || sel.side === side) {
            sel?.el.classList.remove('sel');
            sel = { side, key, el: b };
            b.classList.add('sel');
            return;
          }
          if (sel.key === key) {
            [sel.el, b].forEach((x) => { x.classList.remove('sel'); x.classList.add('done'); x.disabled = true; });
            if (side === 'r') say(byKey[key]);
            sel = null;
            if (--left2 === 0) {
              scored(errs === 0);
              setFoot('ok', { text: errs ? 'Alles zugeordnet!' : 'Perfekt zugeordnet!' });
            }
          } else {
            errs++;
            const lk = side === 'l' ? key : sel.key;
            wrong(step, byKey[lk]);
            [sel.el, b].forEach((x) => { x.classList.remove('sel'); shake(x); });
            sel = null;
          }
        };
      });
    },

    cloze(step) {
      const it = step.item;
      const sentence = step.toks.map((w, i) => (i === step.gapIndex ? '<span class="gap" aria-label="Lücke">&nbsp;</span>' : `<span>${esc(w)}</span>`)).join(' ');
      stage.innerHTML = `
        <div class="kicker">Ergänze den Satz</div>
        <p class="de-hint">${esc(it.de)}</p>
        <div class="sentence">${sentence}</div>
        <div class="chips">${step.options.map((o, i) => `<button class="chip" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`;
      let erred = false;
      stage.querySelectorAll('.chip').forEach((b) => {
        b.onclick = () => {
          const ok = norm(b.textContent) === norm(step.toks[step.gapIndex]);
          if (!ok) {
            shake(b); b.disabled = true; b.classList.add('bad');
            if (!erred) { erred = true; wrong(step, it); }
            return;
          }
          stage.querySelector('.gap').textContent = step.toks[step.gapIndex];
          stage.querySelector('.gap').classList.add('filled');
          stage.querySelectorAll('.chip').forEach((c) => { c.disabled = true; });
          b.classList.add('ok');
          scored(!erred);
          say(it);
          setFoot('ok', { text: erred ? 'Jetzt stimmt’s!' : 'Richtig!' });
        };
      });
    },

    order(step) {
      const it = step.item;
      stage.innerHTML = `
        <div class="kicker">Bring die Wörter in die richtige Reihenfolge</div>
        <p class="de-hint">${esc(it.de)}</p>
        <div class="answer" aria-label="Deine Antwort"></div>
        <div class="chips pool">${step.chips.map((c, i) => `<button class="chip" data-i="${i}">${esc(c.t)}</button>`).join('')}</div>`;
      const answer = stage.querySelector('.answer');
      const pool = stage.querySelector('.pool');
      const picked = [];
      const check = () => {
        if (picked.length !== step.toks.length) return;
        const got = picked.map((i) => norm(step.chips[i].t)).join(' ');
        const ok = got === step.toks.map(norm).join(' ');
        stage.querySelectorAll('.chip').forEach((c) => { c.disabled = true; });
        answer.classList.add(ok ? 'ok' : 'bad');
        scored(ok);
        say(it);
        if (ok) setFoot('ok');
        else { wrong(step, it); setFoot('bad', { text: esc(it.t) }); }
      };
      pool.querySelectorAll('.chip').forEach((b) => {
        b.onclick = () => {
          const i = +b.dataset.i;
          if (b.parentElement === pool) { answer.appendChild(b); picked.push(i); } else { pool.appendChild(b); picked.splice(picked.indexOf(i), 1); }
          check();
        };
      });
    },

    tip(step) {
      stage.innerHTML = `
        <div class="tip">
          <div class="tip-k">${icon('bulb')} Kurz erklärt</div>
          <h2>${esc(step.tip.title)}</h2>
          <p>${esc(step.tip.text)}</p>
        </div>`;
      setFoot('next');
    },

    async 'dialog-listen'(step, t) {
      const d = lesson.dialog;
      stage.innerHTML = `
        <div class="kicker">Abschlussdialog</div>
        <h2 class="d-title">${esc(d.title)}</h2>
        <p class="hint">Hör dir das Gespräch an. Tippe auf eine Zeile, um sie noch einmal zu hören.</p>
        <div class="chat"></div>
        <div class="tools"><button class="chip-btn" data-again>${icon('play')} Ganz anhören</button>
        <button class="chip-btn" data-hide>Übersetzung ausblenden</button></div>`;
      const chat = stage.querySelector('.chat');
      chat.innerHTML = step.lines.map((l) => bubble(l)).join('');
      chat.querySelectorAll('.bubble').forEach((b) => { b.classList.add('pending'); });
      wireLines(chat, step.lines);
      stage.querySelector('[data-hide]').onclick = (e) => {
        chat.classList.toggle('no-de');
        e.currentTarget.textContent = chat.classList.contains('no-de') ? 'Übersetzung zeigen' : 'Übersetzung ausblenden';
      };
      const playAll = async (myTok) => {
        for (const l of step.lines) {
          if (myTok !== tok) return;
          const b = chat.querySelector(`[data-line="${l.idx}"]`);
          b.classList.remove('pending');
          b.classList.add('speaking');
          b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const r = await say(l);
          if (myTok !== tok) return;
          if (!r.ok) await sleep(1400);
          b.classList.remove('speaking');
          await sleep(350);
        }
      };
      stage.querySelector('[data-again]').onclick = () => { const m = ++tok; playAll(m); };
      setFoot('next');
      await playAll(t);
    },

    async 'dialog-role'(step, t) {
      const d = lesson.dialog;
      stage.innerHTML = `
        <div class="kicker">Jetzt bist du dran</div>
        <p class="hint">${roleHint(d.names[d.learner])} Wähle, was du sagst – und sprich es laut mit.</p>
        <div class="chat"></div>
        <div class="opts role-opts"></div>`;
      const chat = stage.querySelector('.chat');
      const opts = stage.querySelector('.role-opts');
      let erred = false;
      for (const r of step.role) {
        if (t !== tok) return;
        const l = r.line;
        if (!l.mine) {
          chat.insertAdjacentHTML('beforeend', bubble(l));
          const b = chat.lastElementChild;
          b.classList.add('speaking');
          b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const res = await say(l);
          if (t !== tok) return;
          if (!res.ok) await sleep(1200);
          b.classList.remove('speaking');
          continue;
        }
        chat.insertAdjacentHTML('beforeend', `<div class="bubble me ghost"><div class="who">${esc(d.names[l.s])}</div><div class="bd">${esc(l.de)}</div></div>`);
        chat.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        opts.innerHTML = r.options.map((o, i) => `<button class="opt translit" data-opt="${i}">${esc(o.t)}</button>`).join('');
        await new Promise((resolve) => {
          opts.querySelectorAll('.opt').forEach((b, i) => {
            b.onclick = () => {
              if (r.options[i] !== l) {
                shake(b); b.disabled = true; b.classList.add('bad');
                if (!erred) { erred = true; weak.add(`${lesson.id}:dialog`); }
                return;
              }
              resolve();
            };
          });
        });
        if (t !== tok) return;
        opts.innerHTML = '';
        chat.lastElementChild.remove();
        chat.insertAdjacentHTML('beforeend', bubble(l));
        const b = chat.lastElementChild;
        b.classList.add('speaking');
        const res = await say(l);
        if (t !== tok) return;
        b.classList.remove('speaking');
        if (res.ok && store.settings().speakPause) {
          const ms = Math.min(9000, Math.max(1600, (res.duration || 1.5) * 1300 + 600));
          opts.innerHTML = `<div class="cue speak">${icon('mic')} Sprich nach! <span class="cue-bar"><i style="animation-duration:${ms}ms"></i></span></div>`;
          await sleep(ms);
          opts.innerHTML = '';
        } else await sleep(400);
      }
      if (t !== tok) return;
      scored(!erred);
      wireLines(chat, step.lines);
      setFoot('ok', { text: erred ? 'Dialog geschafft!' : 'Fehlerfrei durch den Dialog!' });
    },

    async 'dialog-speak'(step, t) {
      const d = lesson.dialog;
      stage.innerHTML = `
        <div class="kicker">Rollenspiel – frei sprechen</div>
        <p class="hint">Jetzt ohne Hilfe: Wenn du dran bist, sag deinen Satz laut auf Persisch. Dann deck auf und vergleiche.</p>
        <div class="chat"></div>
        <div class="role-opts"></div>`;
      const chat = stage.querySelector('.chat');
      const ctl = stage.querySelector('.role-opts');
      setFoot('next', { label: 'Überspringen' });
      for (const l of step.lines) {
        if (t !== tok) return;
        chat.insertAdjacentHTML('beforeend', bubble(l, { hideT: l.mine }));
        const b = chat.lastElementChild;
        b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        if (l.mine) {
          ctl.innerHTML = `<button class="btn primary wide" data-reveal>${icon('eye')} Aufdecken</button>`;
          await new Promise((res) => { ctl.querySelector('[data-reveal]').onclick = res; });
          if (t !== tok) return;
          ctl.innerHTML = '';
          b.querySelector('.bt').classList.remove('concealed');
        }
        b.classList.add('speaking');
        const r = await say(l);
        if (t !== tok) return;
        if (!r.ok) await sleep(1200);
        b.classList.remove('speaking');
        await sleep(300);
      }
      wireLines(chat, step.lines);
      setFoot('next', { label: 'Weiter' });
    },

    summary() {
      const { words, sentences } = lessonItems(lesson);
      const now = Date.now();
      let added = 0;
      for (const it of [...words, ...sentences]) {
        const c = store.state.cards[it.key];
        if (!c) { store.state.cards[it.key] = newCard(now, weak.has(it.key)); added++; }
        else if (weak.has(it.key) && c.due > now) store.state.cards[it.key] = { ...c, due: now, u: now };
      }
      const pct = graded ? Math.round((correct / graded) * 100) : 100;
      const prev = store.state.lessons[lesson.id];
      store.state.lessons[lesson.id] = { done: true, at: now, u: now, best: Math.max(pct, prev?.best || 0), runs: (prev?.runs || 0) + 1 };
      const xp = 10 + correct * 2;
      store.addXp(xp);
      store.save();
      const nextLesson = course.lessons[lessonNo];
      bar.style.width = '100%';
      stage.innerHTML = `
        <div class="done-badge">${icon('check')}</div>
        <h1 class="l-title center">Lektion geschafft!</h1>
        <p class="l-sub center">${esc(lesson.title)} – ${esc(lesson.subtitle)}</p>
        <div class="stats">
          <div><b>${pct}%</b><span>richtig</span></div>
          <div><b>+${xp}</b><span>XP</span></div>
          <div><b>${added}</b><span>neu in der Wiederholung</span></div>
        </div>
        <p class="hint center">${weak.size ? 'Die wackligen Wörter kommen gleich in der Wiederholung dran.' : 'Die neuen Wörter wiederholst du ab morgen.'}</p>`;
      foot.className = 'p-foot next';
      foot.innerHTML = `${nextLesson ? `<button class="btn primary wide" data-n>Nächste Lektion: ${esc(nextLesson.title)}</button>` : ''}
        <button class="btn ${nextLesson ? 'ghost' : 'primary'} wide" data-home>Zur Übersicht</button>`;
      foot.querySelector('[data-home]').onclick = () => { cleanup(); onExit(); };
      foot.querySelector('[data-n]')?.addEventListener('click', () => { cleanup(); onNext(nextLesson); });
    },
  };

  function choose(step, it, isRight, correctText) {
    const btns = stage.querySelectorAll('[data-opt]');
    btns.forEach((b) => {
      b.onclick = () => {
        const o = step.options[+b.dataset.opt];
        const ok = isRight(o);
        btns.forEach((x) => { x.disabled = true; });
        b.classList.add(ok ? 'ok' : 'bad');
        if (!ok) {
          btns.forEach((x) => { if (isRight(step.options[+x.dataset.opt])) x.classList.add('ok'); });
          wrong(step, it);
        }
        scored(ok);
        say(it);
        setFoot(ok ? 'ok' : 'bad', { text: esc(correctText) });
      };
    });
  }

  function wireLines(chat, lines) {
    chat.querySelectorAll('[data-say]').forEach((el) => {
      el.onclick = () => { if (!el.classList.contains('concealed')) say(lines[+el.dataset.say]); };
    });
  }

  show();
}

function roleHint(name) {
  const m = /\(([^)]+)\)/.exec(name);
  if (m) return `Du bist <b>${esc(m[1])}</b>.`;
  return name === 'Du' ? 'Du sprichst die rechte Seite.' : `Du bist <b>${esc(name)}</b>.`;
}

export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

export function flag(it, btn) {
  const k = `${it.voice}|${it.fa}`;
  const f = audio.file(it.fa, it.voice);
  if (!f) { btn.textContent = 'Kein Audio vorhanden'; return; }
  store.state.flagged[k] = { on: true, file: f, t: it.t, u: Date.now() };
  store.save();
  btn.innerHTML = `${icon('check')} Markiert – wird neu erzeugt`;
  btn.disabled = true;
}
