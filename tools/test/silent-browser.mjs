/**
 * Stiller Test-Browser. PFLICHT für jeden Browser-Test in diesem Projekt: Der Nutzer sitzt am
 * selben Mac und hört sonst jede Sprachausgabe und jeden Ton über die Lautsprecher.
 *
 *   import { open } from './silent-browser.mjs';
 *   const { browser, page, errors } = await open('http://localhost:8787/');
 *
 * - Chromium startet mit --mute-audio (Töne der Seite sind stumm)
 * - window.speechSynthesis wird durch eine stumme Attrappe ersetzt (die echte Sprachausgabe läuft
 *   über macOS und lässt sich NICHT mit --mute-audio abstellen). Die Attrappe ruft onstart/onend
 *   der Äußerung auf, damit Abläufe wie „Zeile für Zeile vorlesen“ weiterlaufen.
 * - page.__spoken (über `spoken(page)`) liefert, was gesprochen worden wäre.
 * - Spracherkennung und Mikrofon sind abgeschaltet (nichts geht nach außen).
 */
import { chromium } from '@playwright/test';

function silence() {
  const spoken = [];
  window.__spoken = spoken;
  const fake = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    getVoices: () => [
      { voiceURI: 'test-fr-1', name: 'Test Amélie', lang: 'fr-FR', localService: true, default: true },
      { voiceURI: 'test-fr-2', name: 'Test Thomas', lang: 'fr-FR', localService: true, default: false },
    ],
    speak(u) {
      spoken.push(u?.text ?? '');
      fake.speaking = true;
      setTimeout(() => {
        try { u?.dispatchEvent ? u.dispatchEvent(new Event('start')) : u?.onstart?.(new Event('start')); } catch {}
        setTimeout(() => {
          fake.speaking = false;
          try { u?.dispatchEvent ? u.dispatchEvent(new Event('end')) : u?.onend?.(new Event('end')); } catch {}
        }, 30);
      }, 5);
    },
    cancel() { fake.speaking = false; },
    pause() {},
    resume() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
  // Die Attrappen-Stimmen sind schlichte Objekte: Chromium würde beim Setzen von utterance.voice werfen
  try {
    Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', {
      configurable: true,
      get() { return this.__voice ?? null; },
      set(v) { this.__voice = v; },
    });
  } catch {}
  // doppelt gesichert: erst die echte Sprachausgabe selbst stumm schalten, dann ersetzen
  try {
    if (window.SpeechSynthesis) {
      window.SpeechSynthesis.prototype.speak = function (u) { fake.speak(u); };
      window.SpeechSynthesis.prototype.getVoices = () => fake.getVoices();
    }
  } catch {}
  try {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => fake });
  } catch {}
  // Kein Mikrofon, keine Spracherkennung: Chromes Erkennung schickte den Ton an einen fremden Dienst
  try {
    for (const name of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, name, { configurable: true, value: undefined });
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Im Test gesperrt', 'NotAllowedError'));
  } catch {}
  // Sicherheitsnetz: auch <audio> und Web Audio bleiben stumm
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { this.muted = true; this.volume = 0; return play.call(this); };
}

export async function open(url, { width = 420, height = 860, dark = false } = {}) {
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light' });
  await context.addInitScript(silence);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
  if (url) await page.goto(url);
  return { browser, context, page, errors };
}

export const spoken = (page) => page.evaluate(() => window.__spoken ?? []);
