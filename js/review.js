// Wiederholung mit Spaced Repetition
import { esc, shuffle, pickDistinct } from './util.js';
import * as audio from './audio.js';
import * as store from './store.js';
import { grade, previewLabel, newCard } from './srs.js';
import { icon, spk } from './icons.js';

export function runReview(root, cardMap, { keys, extra = false, onExit }) {
  const queue = keys.map((k) => ({ key: k, again: 0 })).filter((q) => cardMap.has(q.key));
  const pool = [...cardMap.values()].filter((it) => store.state.cards[it.key]);
  const total = queue.length;
  const started = Date.now();
  let done = 0;
  let right = 0;

  root.innerHTML = `
    <div class="player">
      <header class="p-top">
        <button class="x" data-exit aria-label="Wiederholung beenden">${icon('close')}</button>
        <div class="bar"><i></i></div>
        <span class="count"></span>
      </header>
      <main class="stage"><div class="stage-in"></div></main>
      <footer class="p-foot"><div class="p-foot-in"></div></footer>
    </div>`;
  const stage = root.querySelector('.stage-in');
  const footer = root.querySelector('.p-foot');
  const foot = root.querySelector('.p-foot-in');
  const bar = root.querySelector('.bar i');
  const count = root.querySelector('.count');
  const exit = () => { audio.stop(); document.removeEventListener('keydown', onKey); store.save(); onExit(); };
  root.querySelector('[data-exit]').onclick = exit;

  const onKey = (e) => {
    if (e.key === 'Enter') {
      const b = foot.querySelector('.btn.primary:not([disabled])');
      if (b) { e.preventDefault(); b.click(); }
    } else if (/^[1-4]$/.test(e.key)) {
      const b = root.querySelectorAll('[data-opt]:not([disabled]), [data-g]')[+e.key - 1];
      if (b) b.click();
    } else if (e.key === ' ') {
      const b = stage.querySelector('.spk[data-main]');
      if (b) { e.preventDefault(); b.click(); }
    }
  };
  document.addEventListener('keydown', onKey);

  function say(it, btn) {
    const p = audio.play(it.fa, it.voice, { rate: store.settings().rate });
    if (btn) { btn.classList.add('playing'); p.then((r) => { btn.classList.remove('playing'); if (r.missing) btn.classList.add('missing'); }); }
    return p;
  }

  function apply(key, g) {
    if (g >= 3) right++;
    if (extra) return;
    store.state.cards[key] = grade(store.state.cards[key] || newCard(), g);
    if (g === 1) {
      const q = queue.find((x) => x.key === key);
      if (!q || q.again < 1) queue.push({ key, again: 1 });
    }
    store.save({ sync: false });
  }

  function nextCard() {
    audio.stop();
    const q = queue.shift();
    bar.style.width = `${Math.round((done / Math.max(1, total)) * 100)}%`;
    count.textContent = `${Math.min(done + 1, total)} / ${total}`;
    if (!q) return finish();
    const it = cardMap.get(q.key);
    if (audio.has(it.fa, it.voice) && Math.random() < 0.45) listen(it, q); else recall(it, q);
  }

  function setFoot(kind, html) {
    footer.className = `p-foot ${kind}`;
    foot.innerHTML = html;
  }

  function listen(it, q) {
    const options = shuffle([it, ...pickDistinct(pool.filter((x) => x.key !== it.key), 3, [it.de], (x) => x.de)]);
    stage.innerHTML = `
      <p class="prompt">Hör zu – was bedeutet das?</p>
      <div class="listen-hero">${spk('data-main')}</div>
      <div class="opts">${options.map((o, i) => `<button class="opt" data-opt="${i}"><span class="k">${i + 1}</span>${esc(o.de)}</button>`).join('')}</div>`;
    setFoot('hidden', '<button class="btn primary wide" disabled>Weiter</button>');
    const main = stage.querySelector('.spk[data-main]');
    main.onclick = () => say(it, main);
    say(it, main);
    stage.querySelectorAll('[data-opt]').forEach((b) => {
      b.onclick = () => {
        const ok = options[+b.dataset.opt] === it;
        stage.querySelectorAll('[data-opt]').forEach((x) => { x.disabled = true; if (options[+x.dataset.opt] === it) x.classList.add('ok'); });
        if (!ok) b.classList.add('bad');
        apply(q.key, ok ? 3 : 1);
        if (!q.again) done++;
        say(it, main);
        setFoot(ok ? 'ok' : 'bad', `<div class="fb"><div class="fb-ic">${icon(ok ? 'check' : 'close')}</div><div class="fb-t"><b>${ok ? 'Richtig!' : 'Nicht ganz'}</b><span><b style="display:inline;font-size:1rem;color:var(--ink)">${esc(it.t)}</b> = ${esc(it.de)}</span></div></div><button class="btn primary wide">Weiter</button>`);
        foot.querySelector('.btn').onclick = nextCard;
      };
    });
  }

  function recall(it, q) {
    const card = store.state.cards[q.key] || newCard();
    stage.innerHTML = `
      <p class="prompt">Wie sagt man das auf Persisch? Sag es laut.</p>
      <p class="trans big">${esc(it.de)}</p>
      <div class="reveal" hidden style="margin-top:28px">
        <div class="phrase-row">${spk('data-main', 'lg')}<div class="phrase ${it.kind === 's' ? 'md' : ''}">${esc(it.t)}</div></div>
        ${it.note ? `<div class="info"><div class="note"><div class="note-h">${icon('bulb')} Gut zu wissen</div>${esc(it.note)}</div></div>` : ''}
      </div>`;
    setFoot('', `<button class="btn secondary wide">${icon('eye')} Aufdecken</button>`);
    foot.querySelector('.btn').onclick = () => {
      stage.querySelector('.reveal').hidden = false;
      const main = stage.querySelector('.spk[data-main]');
      main.onclick = () => say(it, main);
      say(it, main);
      const labels = ['Nochmal', 'Schwer', 'Gut', 'Leicht'];
      setFoot('', `<p class="grade-q">Wie gut wusstest du es?</p><div class="grades">${labels.map((l, i) => `
        <button class="g g${i + 1}" data-g="${i + 1}">${l}<small>${extra ? '' : previewLabel(card, i + 1)}</small></button>`).join('')}</div>`);
      foot.querySelectorAll('[data-g]').forEach((b) => {
        b.onclick = () => { apply(q.key, +b.dataset.g); if (!q.again) done++; nextCard(); };
      });
    };
  }

  function finish() {
    bar.style.width = '100%';
    if (total) store.addActivity(Math.max(1, Math.round((Date.now() - started) / 60000)));
    store.save();
    stage.innerHTML = `
      <div class="done-wrap">
        <div class="done-ring">${icon('check')}</div>
        <h1>${total ? 'Wiederholung geschafft!' : 'Gerade nichts fällig'}</h1>
        <p>${total ? (extra ? 'Extra-Runde – zählt nicht für die Planung.' : 'Die Karten kommen wieder, kurz bevor du sie vergisst.') : 'Mach eine neue Lektion, dann gibt es Nachschub.'}</p>
        ${total ? `<div class="stats"><div><b>${total}</b><span>Karten</span></div><div><b>${right}</b><span>gewusst</span></div><div><b>${Math.max(1, Math.round((Date.now() - started) / 60000))}</b><span>Minuten</span></div></div>` : ''}
      </div>`;
    setFoot('', '<button class="btn primary wide">Fertig</button>');
    foot.querySelector('.btn').onclick = exit;
  }

  nextCard();
}
