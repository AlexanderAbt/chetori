/**
 * Jede Route einmal öffnen (mit Demo-Lernstand), auf Fehler prüfen, Bildschirmfoto machen.
 * Läuft still über den Test-Browser (kein Ton, kein Mikrofon).
 *
 *   node tools/test/smoke-routes.mjs [Adresse der Web-App] [Ordner für Bildschirmfotos] [Breite] [Höhe]
 *
 * Ohne Breite läuft die Prüfung in Handybreite (420 × 860), für den Laptop z. B. 1440 900.
 *
 * Die Web-App muss laufen, z. B. `npm run build:web && npm run server` (dann http://localhost:8787).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open, spoken } from './silent-browser.mjs';
const URL = process.argv[2] ?? 'http://localhost:8787';
const out = process.argv[3] || mkdtempSync(join(tmpdir(), 'polly-routes-'));
const ROUTES = [
  ['start', '/'], ['heute', '/heute'], ['vokabeln', '/vokabeln'], ['lektionen', '/lektionen'], ['hoeren', '/hoeren'], ['sprechen', '/sprechen'],
  ['woerter', '/woerter'], ['wort', '/wort?id=avoir__v'], ['listen', '/listen'], ['sorgenkinder', '/sorgenkinder'], ['saetze', '/saetze'], ['statistik', '/statistik'],
  ['profil', '/profil'], ['fortschritt', '/fortschritt'], ['entwickler', '/entwickler'],
  ['regeln', '/regeln'], ['regel', '/regel?id=a1-etre'], ['einheit', '/einheit?id=a1-01'], ['schritt-dialog', '/schritt?id=a1-01&step=dialog'], ['schritt-ueben', '/schritt?id=a1-01&step=practice'],
  ['text', '/text?id=t-a1-01'], ['diktat', '/diktat'], ['diktat-text', '/diktat?id=t-a1-01'], ['nachsprechen', '/nachsprechen?id=t-a1-01'], ['laute', '/laute'], ['laut', '/laut?id=s01'], ['medien', '/medien'],
  ['aussprache', '/aussprache'], ['minidialog', '/minidialog?id=md-01'], ['rollenspiel', '/rollenspiel?id=rp-01'], ['monolog', '/monolog?id=mo-01'], ['schreiben', '/schreiben?id=w-a1-01'],
  ['mediation', '/mediation?id=me-01'], ['debatte', '/debatte?id=db-01'], ['gespraech', '/gespraech'], ['verlauf', '/verlauf'],
  ['pruefungen', '/pruefungen'], ['pruefung', '/pruefung?id=exam-a1'], ['lernen', '/lernen?mode=heute'], ['lernen-schnell', '/lernen?mode=schnell'],
  // Persisch
  ['fa-lernen', '/persisch'], ['fa-wiederholen', '/persisch/wiederholen'], ['fa-aussprache', '/persisch/aussprache'], ['fa-einstellungen', '/persisch/einstellungen'],
  ['fa-lektion', '/persisch/lektion?id=l01'], ['fa-lektion-56', '/persisch/lektion?id=l56'], ['fa-abfrage', '/persisch/abfrage?extra=1'],
];
const size = process.argv[4] ? { width: Number(process.argv[4]), height: Number(process.argv[5] ?? 900) } : {};
const { browser, page, errors } = await open(`${URL}/`, size);
await page.getByTestId('profile-new-Alex').click();
// das neue Profil muss gespeichert sein, bevor die Seite neu lädt
await page.waitForTimeout(1500);
await page.goto(`${URL}/entwickler`);
await page.getByTestId('dev-demo-45').waitFor({ timeout: 20000 });
await page.getByTestId('dev-demo-45').click();
await page.waitForTimeout(3000);
const problems = [];
for (const [name, path] of ROUTES) {
  const before = errors.length;
  await page.goto(`${URL}${path}`);
  await page.waitForFunction(() => document.body.innerText.trim().length > 20, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  const text = await page.locator('body').innerText();
  if (/Unmatched Route|This screen doesn't exist|Page could not be found/i.test(text)) problems.push(`${name}: Route fehlt`);
  if (text.trim().length < 20) problems.push(`${name}: leer`);
  if (errors.length > before) problems.push(`${name}: ${errors.slice(before).join(' | ').slice(0, 300)}`);
  await page.screenshot({ path: `${out}/${name}.png` });
}
// Vorschläge auf „Heute“: Jeder führt auf eine echte Seite
await page.goto(`${URL}/heute`);
await page.getByTestId('today-goal').waitFor({ timeout: 15000 });
const keys = await page.locator('[data-testid^="today-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
for (const key of keys.filter((k) => ['today-reviews', 'today-new', 'today-unit', 'today-text', 'today-speak'].includes(k))) {
  await page.goto(`${URL}/heute`);
  // die Hauptaktion ist eine Fläche mit eigenem Knopf, die übrigen Zeilen sind selbst Knöpfe
  await page.getByTestId(key).waitFor({ timeout: 15000 });
  const start = page.getByTestId(key).getByTestId('today-start');
  await ((await start.count()) ? start : page.getByTestId(key)).click({ timeout: 15000 });
  await page.waitForTimeout(1200);
  const text = await page.locator('body').innerText();
  const where = new globalThis.URL(page.url());
  console.log(key, '→', where.pathname + where.search, /nicht gefunden|Unmatched|gibt es nicht/i.test(text) ? 'FEHLT' : 'ok');
}
console.log('gesprochen (stumm):', (await spoken(page)).length);
console.log(problems.length ? 'PROBLEME:\n' + problems.join('\n') : `alle ${ROUTES.length} Routen ohne Fehler`);
console.log('Bildschirmfotos:', out);
await browser.close();
process.exit(problems.length ? 1 : 0);
