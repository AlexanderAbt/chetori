// Wiederholung mit Spaced Repetition
import { esc, shuffle, pickDistinct } from './util.js';
import * as audio from './audio.js';
import * as store from './store.js';
import { grade, previewLabel, newCard } from './srs.js';
import { icon } from './icons.js';

export function runReview(root, cardMap, { keys, extra = false, onExit }) {
  const queue = keys.map((k) => ({ key: k, again: 0 })).filter((q) => cardMap.has(q.key));
  const pool = [...cardMap.values()].filter((it) => store.state.cards[it.key]);
  const total = queue.length;
  let done = 0;
  let right = 0;
  let tok = 0;

  root.innerHTML = `
    <div class="player">
      <header class="p-top">
        <button class="icon-btn" data-exit aria-label="Wiederholung beenden">${icon('close')}</button>
        <div class="bar"><i></i></div>
        <span class="count"></span>
      </header>
      <main class="stage"></main>
      <footer class="p-foot"></footer>
    </div>`;
  const stage = root.querySelector('.stage');
  const foot = root.querySelector('.p-foot');
  const bar = root.querySelector('.bar i');
  const count = root.querySelector('.count');
  const exit = () => { tok++; audio.stop(); document.removeEventListener('keydown', onKey); store.save(); onExit(); };
  root.querySelector('[data-exit]').onclick = exit;

  const onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const b = foot.querySelector('.btn.primary:not([disabled])');
      if (b) { e.preventDefault(); b.click(); }
    } else if (/^[1-4]$/.test(e.key)) {
      const b = root.querySelectorAll('[data-opt]:not([disabled]), [data-g]')[+e.key - 1];
      if (b) b.click();
    }
  };
  document.addEventListener('keydown', onKey);

  const rate = () => store.settings().rate;
  const say = (it, slow) => audio.play(it.fa, it.voice, { rate: slow ? 0.7 : rate() });

  function apply(key, g) {
    if (g >= 3) right++;
    if (extra) return;
    const c = store.state.cards[key] || newCard();
    store.state.cards[key] = grade(c, g);
    if (g === 1) {
      const q = queue.find((x) => x.key === key);
      if (!q || q.again < 1) queue.push({ key, again: 1 });
    }
    store.save({ sync: false });
  }

  function nextCard() {
    tok++;
    audio.stop();
    const q = queue.shift();
    bar.style.width = `${Math.round((done / Math.max(1, total)) * 100)}%`;
    count.textContent = `${Math.min(done + 1, total)}/${total}`;
    if (!q) return finish();
    const it = cardMap.get(q.key);
    const canListen = audio.has(it.fa, it.voice);
    if (canListen && Math.random() < 0.45) listen(it, q); else recall(it, q);
  }

  function listen(it, q) {
    const distract = pickDistinct(pool.filter((x) => x.key !== it.key), 3, [it.de], (x) => x.de);
    const options = shuffle([it, ...distract]);
    stage.className = 'stage';
    stage.innerHTML = `
      <div class="kicker">Hör zu – was bedeutet das?</div>
      <button class="big-play" data-replay>${icon('play')}</button>
      <div class="opts">${options.map((o, i) => `<button class="opt" data-opt="${i}">${esc(o.de)}</button>`).join('')}</div>`;
    foot.className = 'p-foot'; foot.innerHTML = '';
    stage.querySelector('[data-replay]').onclick = () => say(it);
    say(it);
    stage.querySelectorAll('[data-opt]').forEach((b) => {
      b.onclick = () => {
        const ok = options[+b.dataset.opt] === it;
        stage.querySelectorAll('[data-opt]').forEach((x) => { x.disabled = true; if (options[+x.dataset.opt] === it) x.classList.add('ok'); });
        if (!ok) b.classList.add('bad');
        stage.insertAdjacentHTML('beforeend', `<div class="reveal"><div class="phrase sm">${esc(it.t)}</div></div>`);
        apply(q.key, ok ? 3 : 1);
        done += q.again ? 0 : 1;
        say(it);
        foot.className = `p-foot ${ok ? 'ok' : 'bad'}`;
        foot.innerHTML = `<div class="fb">${icon(ok ? 'check' : 'close')} <b>${ok ? 'Richtig!' : `${esc(it.t)} = ${esc(it.de)}`}</b></div><button class="btn primary wide">Weiter</button>`;
        foot.querySelector('button').onclick = nextCard;
      };
    });
  }

  function recall(it, q) {
    const card = store.state.cards[q.key] || newCard();
    stage.className = 'stage';
    stage.innerHTML = `
      <div class="kicker">Wie sagt man auf Persisch?</div>
      <div class="meaning big">${esc(it.de)}</div>
      <p class="hint">Sag es laut. Dann deck auf und vergleiche.</p>
      <div class="reveal" hidden>
        <button class="phrase" data-replay>${esc(it.t)}</button>
        ${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}
        ${it.formal ? `<div class="formal"><span class="tag">Förmlich</span><b>${esc(it.formal)}</b></div>` : ''}
      </div>`;
    foot.className = 'p-foot next';
    foot.innerHTML = `<button class="btn primary wide">${icon('eye')} Aufdecken</button>`;
    foot.querySelector('button').onclick = () => {
      stage.querySelector('.reveal').hidden = false;
      stage.querySelector('[data-replay]').onclick = () => say(it);
      say(it);
      const labels = ['Nochmal', 'Schwer', 'Gut', 'Leicht'];
      foot.className = 'p-foot grade';
      foot.innerHTML = `<p class="g-q">Wie gut wusstest du es?</p><div class="grades">${labels.map((l, i) => `
        <button class="g g${i + 1}" data-g="${i + 1}"><b>${l}</b><small>${extra ? '' : previewLabel(card, i + 1)}</small></button>`).join('')}</div>`;
      foot.querySelectorAll('[data-g]').forEach((b) => {
        b.onclick = () => { const g = +b.dataset.g; apply(q.key, g); done += q.again ? 0 : 1; nextCard(); };
      });
    };
  }

  function finish() {
    bar.style.width = '100%';
    if (total) store.addXp(5 + right);
    store.save();
    stage.innerHTML = `
      <div class="done-badge">${icon('check')}</div>
      <h1 class="l-title center">${total ? 'Wiederholung geschafft!' : 'Nichts zu wiederholen'}</h1>
      <p class="l-sub center">${total ? `${total} Karten${extra ? ' (Extra-Runde, ohne Planung)' : ''}` : 'Mach eine neue Lektion – dann gibt es Nachschub.'}</p>
      ${total ? `<div class="stats"><div><b>${right}</b><span>gewusst</span></div><div><b>+${5 + right}</b><span>XP</span></div></div>` : ''}`;
    foot.className = 'p-foot next';
    foot.innerHTML = '<button class="btn primary wide">Fertig</button>';
    foot.querySelector('button').onclick = exit;
  }

  nextCard();
}
