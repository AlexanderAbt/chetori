// Lektions-Player: zeigt die Schritte aus steps.js nacheinander an.
import { esc, norm, shuffle, sleep } from './util.js';
import { buildSteps, lessonItems, GRADED } from './steps.js';
import * as audio from './audio.js';
import * as store from './store.js';
import { newCard } from './srs.js';
import { icon, spk } from './icons.js';

export function runLesson(root, lesson, course, { onExit, onNext }) {
  const steps = buildSteps(lesson, course.lessons, audio.has);
  const lessonNo = course.lessons.indexOf(lesson) + 1;
  const unit = course.units.find((u) => u.id === lesson.unit);
  const weak = new Set();
  const started = Date.now();
  let graded = 0;
  let correct = 0;
  let pos = 0;
  let tok = 0; // wechselt bei jedem Schritt → laufende Abläufe brechen ab

  root.innerHTML = `
    <div class="player">
      <header class="p-top">
        <button class="x" data-exit aria-label="Lektion verlassen">${icon('close')}</button>
        <div class="bar" role="progressbar" aria-label="Fortschritt"><i></i></div>
      </header>
      <main class="stage"><div class="stage-in"></div></main>
      <footer class="p-foot"><div class="p-foot-in"></div></footer>
    </div>`;
  const stageWrap = root.querySelector('.stage');
  const stage = root.querySelector('.stage-in');
  const footer = root.querySelector('.p-foot');
  const foot = root.querySelector('.p-foot-in');
  const bar = root.querySelector('.bar i');
  root.querySelector('[data-exit]').onclick = () => { tok++; audio.stop(); cleanup(); onExit(); };

  const onKey = (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'Enter') {
      const b = foot.querySelector('.btn.primary:not([disabled])');
      if (b) { e.preventDefault(); b.click(); }
    } else if (/^[1-9]$/.test(e.key)) {
      const b = stage.querySelectorAll('[data-opt]:not([disabled])')[+e.key - 1];
      if (b) b.click();
    } else if (e.key === ' ' || e.key === 'r') {
      const b = stage.querySelector('.spk[data-main]');
      if (b) { e.preventDefault(); b.click(); }
    }
  };
  document.addEventListener('keydown', onKey);
  const cleanup = () => document.removeEventListener('keydown', onKey);

  const rate = () => store.settings().rate;
  function say(it, { slow = false, btn = null } = {}) {
    const p = audio.play(it.fa, it.voice, { rate: slow ? 0.7 : rate() });
    if (btn) {
      btn.classList.add('playing');
      p.then((r) => { btn.classList.remove('playing'); if (r.missing) btn.classList.add('missing'); });
    }
    return p;
  }

  // Vorsprechen → Pause zum Nachsprechen
  async function listenRepeat(it, btn, cue, t) {
    const set = (html, cls = '') => { if (t === tok && cue) { cue.hidden = false; cue.className = `cue ${cls}`; cue.innerHTML = html; } };
    set(`${icon('ear')} Hör zu`);
    const r = await say(it, { btn });
    if (t !== tok) return;
    if (r.missing) { set('Audio folgt noch'); return; }
    if (!r.ok) { cue.hidden = true; return; }
    if (!store.settings().speakPause) { cue.hidden = true; return; }
    const ms = Math.min(9000, Math.max(1600, (r.duration || 1.5) * 1300 + 700));
    set(`${icon('mic')} Jetzt du! <span class="cue-bar"><i style="animation-duration:${ms}ms"></i></span>`, 'speak');
    await sleep(ms);
    set(`${icon('check')} Gut`, 'done');
  }

  // Fußleiste: 'hidden' | 'next' | 'ok' | 'bad'
  function setFoot(kind, { title = '', html = '', label = 'Weiter', onClick } = {}) {
    footer.className = `p-foot ${kind === 'hidden' ? 'hidden' : kind}`;
    if (kind === 'hidden') { foot.innerHTML = '<button class="btn primary wide" disabled>Weiter</button>'; return; }
    const fb = kind === 'ok' || kind === 'bad'
      ? `<div class="fb"><div class="fb-ic">${icon(kind === 'ok' ? 'check' : 'close')}</div><div class="fb-t"><b>${title || (kind === 'ok' ? 'Richtig!' : 'Nicht ganz')}</b>${html ? `<span>${html}</span>` : ''}</div></div>` : '';
    foot.innerHTML = `${fb}<button class="btn primary wide">${esc(label)}</button>`;
    foot.querySelector('.btn').onclick = onClick || next;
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
  const scored = (ok) => { graded++; if (ok) correct++; };

  function next() { pos++; show(); }

  function show() {
    tok++;
    audio.stop();
    const step = steps[pos];
    bar.style.width = `${Math.round((pos / (steps.length - 1)) * 100)}%`;
    stageWrap.scrollTop = 0;
    setFoot('hidden');
    R[step.type](step, tok);
  }

  const phraseRow = (it, cls = '') => `<div class="phrase-row">${spk('data-main', cls === 'md' ? '' : 'lg')}<div class="phrase ${cls}" data-main-text>${esc(it.t)}</div></div>`;
  const wireMain = (it) => {
    const b = stage.querySelector('.spk[data-main]');
    const t = stage.querySelector('[data-main-text]');
    const play = () => say(it, { btn: b });
    if (b) b.onclick = play;
    if (t) t.onclick = play;
    return b;
  };

  const lineHtml = (l, { hideT = false, ghost = false } = {}) => `
    <div class="line ${l.mine ? 'me' : 'them'} ${ghost ? 'ghost' : ''}" data-line="${l.idx}">
      ${ghost ? '' : spk(`data-say="${l.idx}"`, 'sm')}
      <div class="bubble">
        <div class="who">${esc(lesson.dialog.names[l.s])}</div>
        ${ghost ? '' : `<div class="bt ${hideT ? 'concealed' : ''}">${esc(l.t)}</div>`}
        <div class="bd">${esc(l.de)}</div>
        ${l.note && !ghost ? `<div class="bn">${esc(l.note)}</div>` : ''}
      </div>
    </div>`;
  const wireLines = (chat, lines) => chat.querySelectorAll('.spk[data-say]').forEach((b) => {
    b.onclick = () => {
      const line = b.closest('.line');
      if (line.querySelector('.bt.concealed')) return;
      say(lines[+b.dataset.say], { btn: b });
    };
  });

  const R = {
    intro() {
      const { words, sentences } = lessonItems(lesson);
      stage.innerHTML = `
        <div class="intro-top">
          <div class="eyebrow"><span class="level">${esc(unit?.level || '')}</span> Lektion ${lessonNo} · ${esc(unit?.title || '')}</div>
          <h1>${esc(lesson.title)}</h1>
          <p class="sub">${esc(lesson.subtitle)}</p>
          <p class="story">${esc(lesson.intro)}</p>
        </div>
        <ul class="plan">
          <li>${icon('ear')}<span><b>${words.length} neue Wörter</b> hören und nachsprechen</span></li>
          <li>${icon('book')}<span><b>${sentences.length} Sätze</b> für den Alltag</span></li>
          <li>${icon('mic')}<span><b>Dialog</b> „${esc(lesson.dialog.title)}“ selbst sprechen</span></li>
        </ul>`;
      setFoot('next', { label: 'Los geht’s' });
    },

    present(step, t) {
      const it = step.item;
      stage.innerHTML = `
        <p class="prompt">${it.kind === 'w' ? 'Neues Wort – hör zu und sprich nach' : 'Neuer Satz – hör zu und sprich nach'}</p>
        ${phraseRow(it, it.kind === 's' ? 'md' : '')}
        <p class="trans">${esc(it.de)}</p>
        <div class="under"><span class="cue" hidden></span><button class="slow" data-slow>${icon('snail')} Langsam</button></div>
        <div class="info">
          ${it.note ? `<div class="note"><div class="note-h">${icon('bulb')} Gut zu wissen</div>${esc(it.note)}</div>` : ''}
          ${it.formal ? `<div class="formal"><div class="note-h">${icon('book')} Förmlich oder geschrieben</div><b>${esc(it.formal)}</b>${it.fnote ? ` – ${esc(it.fnote)}` : ''}<div class="small muted">Nur zum Wiedererkennen. Gesprochen sagst du: <b>${esc(it.t)}</b></div></div>` : ''}
        </div>
        <button class="flag" data-flag>${icon('flag')} Aufnahme klingt falsch?</button>`;
      const btn = stage.querySelector('.spk[data-main]');
      const cue = stage.querySelector('.cue');
      const again = () => listenRepeat(it, btn, cue, tok);
      btn.onclick = again;
      stage.querySelector('[data-main-text]').onclick = again;
      stage.querySelector('[data-slow]').onclick = () => say(it, { slow: true, btn });
      stage.querySelector('[data-flag]').onclick = (e) => flag(it, e.currentTarget);
      if (store.settings().autoplay) listenRepeat(it, btn, cue, t);
      setFoot('next');
    },

    'quiz-meaning'(step) {
      const it = step.item;
      stage.innerHTML = `
        <p class="prompt">Was bedeutet das?</p>
        ${phraseRow(it, 'md')}
        <div class="opts">${step.options.map((o, i) => `<button class="opt" data-opt="${i}"><span class="k">${i + 1}</span>${esc(o.de)}</button>`).join('')}</div>`;
      const b = wireMain(it);
      if (store.settings().autoplay) say(it, { btn: b });
      choose(step, it, (o) => o.key === it.key, b);
    },

    'quiz-listen'(step) {
      const it = step.item;
      stage.innerHTML = `
        <p class="prompt">Hör zu – was hörst du?</p>
        <div class="listen-hero">${spk('data-main')}<button class="slow" data-slow>${icon('snail')} Langsam</button></div>
        <div class="opts">${step.options.map((o, i) => `<button class="opt translit" data-opt="${i}"><span class="k">${i + 1}</span>${esc(o.t)}</button>`).join('')}</div>`;
      const b = wireMain(it);
      stage.querySelector('[data-slow]').onclick = () => say(it, { slow: true, btn: b });
      say(it, { btn: b });
      choose(step, it, (o) => o.key === it.key, b);
    },

    match(step) {
      const left = shuffle(step.pairs);
      const right = shuffle(step.pairs);
      stage.innerHTML = `
        <p class="prompt">Ordne zu: Tippe ein Wort an und dann seine Bedeutung.</p>
        <div class="match">
          <div class="col">${left.map((w) => `<button class="opt translit" data-l="${esc(w.key)}">${esc(w.t)}</button>`).join('')}</div>
          <div class="col">${right.map((w) => `<button class="opt" data-r="${esc(w.key)}">${esc(w.de)}</button>`).join('')}</div>
        </div>`;
      let sel = null;
      let remaining = step.pairs.length;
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
            for (const x of [sel.el, b]) { x.classList.remove('sel'); x.classList.add('ok'); }
            const pair = [sel.el, b];
            setTimeout(() => pair.forEach((x) => { x.classList.remove('ok'); x.classList.add('done'); x.disabled = true; }), 350);
            if (side === 'r') say(byKey[key]);
            sel = null;
            if (--remaining === 0) {
              scored(errs === 0);
              setFoot('ok', { title: errs ? 'Alles zugeordnet!' : 'Perfekt!' });
            }
          } else {
            errs++;
            wrong(step, byKey[side === 'l' ? key : sel.key]);
            for (const x of [sel.el, b]) { x.classList.remove('sel'); x.classList.add('bad'); shake(x); setTimeout(() => x.classList.remove('bad'), 450); }
            sel = null;
          }
        };
      });
    },

    cloze(step) {
      const it = step.item;
      const sentence = step.toks.map((w, i) => (i === step.gapIndex ? '<span class="gap">&nbsp;</span>' : esc(w))).join(' ');
      stage.innerHTML = `
        <p class="prompt">Ergänze den Satz</p>
        <p class="trans" style="margin:0 0 14px">${esc(it.de)}</p>
        <div class="sentence">${sentence}</div>
        <div class="chips">${step.options.map((o, i) => `<button class="chip" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`;
      let erred = false;
      stage.querySelectorAll('.chip').forEach((b) => {
        b.onclick = () => {
          if (norm(b.textContent) !== norm(step.toks[step.gapIndex])) {
            shake(b); b.disabled = true; b.classList.add('bad');
            if (!erred) { erred = true; wrong(step, it); }
            return;
          }
          const gap = stage.querySelector('.gap');
          gap.textContent = step.toks[step.gapIndex];
          gap.classList.add('filled');
          stage.querySelectorAll('.chip').forEach((c) => { c.disabled = true; });
          b.classList.add('ok');
          scored(!erred);
          const fb = feedbackAudio(it);
          setFoot('ok', { title: erred ? 'Jetzt stimmt’s!' : 'Richtig!', html: fb.html });
          fb.wire();
        };
      });
    },

    order(step) {
      const it = step.item;
      stage.innerHTML = `
        <p class="prompt">Bilde den Satz</p>
        <p class="trans" style="margin:0 0 18px">${esc(it.de)}</p>
        <div class="answer" aria-label="Deine Antwort"></div>
        <div class="chips pool">${step.chips.map((c, i) => `<button class="chip" data-i="${i}">${esc(c.t)}</button>`).join('')}</div>`;
      const answer = stage.querySelector('.answer');
      const pool = stage.querySelector('.pool');
      const picked = [];
      const check = () => {
        if (picked.length !== step.toks.length) return;
        const ok = picked.map((i) => norm(step.chips[i].t)).join(' ') === step.toks.map(norm).join(' ');
        stage.querySelectorAll('.chip').forEach((c) => { c.disabled = true; if (ok) c.classList.add('ok'); });
        answer.classList.add(ok ? 'ok' : 'bad');
        scored(ok);
        const fb = feedbackAudio(it);
        if (ok) setFoot('ok', { html: fb.html });
        else { wrong(step, it); setFoot('bad', { title: 'Nicht ganz. Richtig ist:', html: fb.html }); }
        fb.wire();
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
        <div class="tipcard">
          <div class="note-h">${icon('bulb')} Kurz erklärt</div>
          <h2>${esc(step.tip.title)}</h2>
          <p>${esc(step.tip.text)}</p>
        </div>`;
      setFoot('next');
    },

    async 'dialog-listen'(step, t) {
      const d = lesson.dialog;
      stage.innerHTML = `
        <div class="d-head"><p class="prompt" style="margin-bottom:6px">Abschlussdialog</p><h2>${esc(d.title)}</h2>
        <p class="muted small">Hör zu und lies mit. Tippe auf den Lautsprecher, um eine Zeile zu wiederholen.</p></div>
        <div class="chat">${step.lines.map((l) => lineHtml(l)).join('')}</div>
        <div class="d-tools"><button class="pill" data-again>${icon('speaker')} Nochmal ganz</button><button class="pill" data-hide>Übersetzung ausblenden</button></div>`;
      const chat = stage.querySelector('.chat');
      chat.querySelectorAll('.line').forEach((x) => x.classList.add('pending'));
      wireLines(chat, step.lines);
      stage.querySelector('[data-hide]').onclick = (e) => {
        chat.classList.toggle('no-de');
        e.currentTarget.textContent = chat.classList.contains('no-de') ? 'Übersetzung zeigen' : 'Übersetzung ausblenden';
      };
      const playAll = async (my) => {
        for (const l of step.lines) {
          if (my !== tok) return;
          const row = chat.querySelector(`.line[data-line="${l.idx}"]`);
          row.classList.remove('pending');
          row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const r = await say(l, { btn: row.querySelector('.spk') });
          if (my !== tok) return;
          if (!r.ok) await sleep(1300);
          await sleep(300);
        }
      };
      stage.querySelector('[data-again]').onclick = () => playAll(++tok);
      setFoot('next');
      await playAll(t);
    },

    async 'dialog-role'(step, t) {
      const d = lesson.dialog;
      stage.innerHTML = `
        <p class="prompt">Jetzt bist du dran. ${roleHint(d.names[d.learner])} Wähle deinen Satz und sprich ihn laut mit.</p>
        <div class="chat"></div>
        <div class="opts role-opts" style="margin-top:8px"></div>`;
      const chat = stage.querySelector('.chat');
      const opts = stage.querySelector('.role-opts');
      let erred = false;
      for (const r of step.role) {
        if (t !== tok) return;
        const l = r.line;
        if (!l.mine) {
          chat.insertAdjacentHTML('beforeend', lineHtml(l));
          const row = chat.lastElementChild;
          row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          const res = await say(l, { btn: row.querySelector('.spk') });
          if (t !== tok) return;
          if (!res.ok) await sleep(1200);
          continue;
        }
        chat.insertAdjacentHTML('beforeend', lineHtml(l, { ghost: true }));
        chat.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        opts.innerHTML = r.options.map((o, i) => `<button class="opt translit" data-opt="${i}"><span class="k">${i + 1}</span>${esc(o.t)}</button>`).join('');
        await new Promise((resolve) => {
          opts.querySelectorAll('.opt').forEach((b, i) => {
            b.onclick = () => {
              if (r.options[i] !== l) {
                shake(b); b.disabled = true; b.classList.add('bad');
                erred = true;
                return;
              }
              resolve();
            };
          });
        });
        if (t !== tok) return;
        opts.innerHTML = '';
        chat.lastElementChild.remove();
        chat.insertAdjacentHTML('beforeend', lineHtml(l));
        const row = chat.lastElementChild;
        const res = await say(l, { btn: row.querySelector('.spk') });
        if (t !== tok) return;
        if (res.ok && store.settings().speakPause) {
          const ms = Math.min(9000, Math.max(1600, (res.duration || 1.5) * 1300 + 600));
          opts.innerHTML = `<span class="cue speak">${icon('mic')} Sprich nach! <span class="cue-bar"><i style="animation-duration:${ms}ms"></i></span></span>`;
          await sleep(ms);
          opts.innerHTML = '';
        } else await sleep(400);
      }
      if (t !== tok) return;
      scored(!erred);
      wireLines(chat, step.lines);
      setFoot('ok', { title: erred ? 'Dialog geschafft!' : 'Fehlerfrei!' });
    },

    async 'dialog-speak'(step, t) {
      stage.innerHTML = `
        <p class="prompt">Rollenspiel ohne Hilfe: Sag deinen Satz laut auf Persisch, bevor du aufdeckst.</p>
        <div class="chat"></div>
        <div class="role-opts"></div>`;
      const chat = stage.querySelector('.chat');
      const ctl = stage.querySelector('.role-opts');
      setFoot('next', { label: 'Überspringen' });
      for (const l of step.lines) {
        if (t !== tok) return;
        chat.insertAdjacentHTML('beforeend', lineHtml(l, { hideT: l.mine }));
        const row = chat.lastElementChild;
        row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        if (l.mine) {
          ctl.innerHTML = `<button class="btn secondary wide" data-reveal>${icon('eye')} Aufdecken</button>`;
          await new Promise((res) => { ctl.querySelector('[data-reveal]').onclick = res; });
          if (t !== tok) return;
          ctl.innerHTML = '';
          row.querySelector('.bt').classList.remove('concealed');
        }
        const r = await say(l, { btn: row.querySelector('.spk') });
        if (t !== tok) return;
        if (!r.ok) await sleep(1200);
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
      store.addActivity(Math.max(1, Math.round((now - started) / 60000)));
      store.save();
      const mins = Math.max(1, Math.round((now - started) / 60000));
      const nextLesson = course.lessons[lessonNo];
      bar.style.width = '100%';
      stage.innerHTML = `
        <div class="done-wrap">
          <div class="done-ring">${icon('check')}</div>
          <h1>Lektion geschafft!</h1>
          <p>${esc(lesson.title)} · ${esc(lesson.subtitle)}</p>
          <div class="stats">
            <div><b>${pct}%</b><span>richtig</span></div>
            <div><b>${added || words.length}</b><span>Wörter &amp; Sätze</span></div>
            <div><b>${mins}</b><span>Minuten</span></div>
          </div>
          <p class="small" style="margin-top:18px">${weak.size ? 'Was noch wackelt, kommt gleich in der Wiederholung dran.' : 'Die neuen Wörter wiederholst du ab morgen.'}</p>
        </div>`;
      footer.className = 'p-foot';
      foot.innerHTML = `${nextLesson ? `<button class="btn primary wide" data-n>Weiter zu Lektion ${lessonNo + 1}</button>` : ''}
        <button class="btn ${nextLesson ? 'quiet' : 'primary'} wide" data-home>Zur Übersicht</button>`;
      foot.querySelector('[data-home]').onclick = () => { cleanup(); onExit(); };
      foot.querySelector('[data-n]')?.addEventListener('click', () => { cleanup(); onNext(nextLesson); });
    },
  };

  // Antwort-Feedback mit Lautsprecher neben der richtigen Lösung
  function feedbackAudio(it) {
    return {
      html: `<span style="display:flex;align-items:center;gap:8px;margin-top:4px">${spk('data-fb', 'sm')}<b style="font-family:var(--font-d);font-size:1.05rem;color:var(--ink)">${esc(it.t)}</b></span>`,
      wire() {
        const b = foot.querySelector('[data-fb]');
        if (!b) return;
        b.onclick = () => say(it, { btn: b });
        say(it, { btn: b });
      },
    };
  }

  function choose(step, it, isRight, mainBtn) {
    const btns = stage.querySelectorAll('[data-opt]');
    btns.forEach((b) => {
      b.onclick = () => {
        const ok = isRight(step.options[+b.dataset.opt]);
        btns.forEach((x) => { x.disabled = true; });
        b.classList.add(ok ? 'ok' : 'bad');
        if (!ok) {
          shake(b);
          btns.forEach((x) => { if (isRight(step.options[+x.dataset.opt])) x.classList.add('ok'); });
          wrong(step, it);
        }
        scored(ok);
        say(it, { btn: mainBtn });
        setFoot(ok ? 'ok' : 'bad', ok ? {} : { title: 'Nicht ganz', html: `<b>${esc(it.t)}</b> heißt „${esc(it.de)}“` });
      };
    });
  }

  show();
}

function roleHint(name) {
  const m = /\(([^)]+)\)/.exec(name);
  if (m) return `Du bist ${esc(m[1])}.`;
  return name === 'Du' ? '' : `Du bist ${esc(name)}.`;
}

export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

export function flag(it, btn) {
  const k = `${it.voice}|${it.fa}`;
  const f = audio.file(it.fa, it.voice);
  if (!f) { btn.textContent = 'Für diesen Eintrag gibt es noch keine Aufnahme.'; return; }
  store.state.flagged[k] = { on: true, file: f, t: it.t, u: Date.now() };
  store.save();
  btn.innerHTML = `${icon('check')} Gemerkt – wird neu aufgenommen`;
  btn.disabled = true;
}
