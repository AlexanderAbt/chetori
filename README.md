# Chetori – Persisch, wie man es spricht

Eine kleine Web-App (PWA) zum Lernen von **gesprochenem Teheraner Alltagspersisch** – nach dem Babbel-Prinzip:
kurze Lektionen zu Alltagssituationen, neue Wörter mit Audio, dann Sätze und ein Abschlussdialog,
Grammatik nur in kurzen Tipps, Übungen (Lückentext, Reihenfolge, Zuordnen, Nachsprechen) und
Wiederholung mit Spaced Repetition. Angezeigt wird nur die Umschrift, keine persische Schrift, keine Bilder.

- Läuft auf GitHub Pages, offline nutzbar, auf dem iPhone über „Zum Home-Bildschirm“.
- Audio: ElevenLabs v3, einmalig erzeugt und als MP3 im Repo gespeichert.
- Fortschritt: wird über eine Datei in einem **privaten** GitHub-Repo zwischen Mac und iPhone synchronisiert.
  Der Zugangsschlüssel wird nur im Speicher des jeweiligen Geräts abgelegt, nie im Code.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `content/lessons/uXX.js` | 10 Einheiten mit je 10 Lektionen (A1: 1–50, A2: 51–100) |
| `content/course.js` | Einheiten, Aussprache-Seite |
| `js/steps.js` | Baut aus einer Lektion die Übungsabfolge |
| `js/lesson.js`, `js/review.js` | Lektions-Player und Wiederholung |
| `js/srs.js` | Spaced Repetition (vereinfachtes SM-2) |
| `js/sync.js`, `js/store.js` | Fortschritt lokal + GitHub-Synchronisation |
| `sw.js` | Service Worker (offline, Audio-Cache) |
| `audio/` | Generierte Aufnahmen + `index.json` |
| `tools/generate-audio.mjs` | Audio in Etappen erzeugen |
| `tools/validate.mjs` | Inhalte prüfen |

## Audio erzeugen (in Etappen)

Der ganze Kurs (100 Lektionen, A1–A2, 2.560 Aufnahmen) braucht knapp 50.000 ElevenLabs-Credits (v3 ≈ 1 Credit pro Zeichen), mit Puffer für Neuaufnahmen rund 57.000. Das Skript
fragt dein Restguthaben ab und hört rechtzeitig auf; beim nächsten Lauf macht es dort weiter.

1. ElevenLabs-API-Schlüssel anlegen (Berechtigungen: *Text to Speech*, *User: Read*) und einmalig
   im macOS-Schlüsselbund speichern – das Kommando fragt ihn verdeckt ab:
   ```sh
   security add-generic-password -a "$USER" -s elevenlabs-api -w
   ```
2. Stimmen in `tools/voices.json` eintragen (`f` = weiblich, `m` = männlich).
   Mit einem bezahlten Plan gehen Stimmen aus der Voice Library (z. B. native Teheraner Sprecher).
   Im Free-Plan nur selbst designte Stimmen. Stimmen mit Credit-Multiplikator vermeiden.
3. Probe hören, dann loslegen:
   ```sh
   node tools/generate-audio.mjs --test && afplay tools/probe-f.mp3
   node tools/generate-audio.mjs --dry-run
   node tools/generate-audio.mjs --push
   ```

Weitere Optionen: `--lessons 1-3`, `--budget 1500`, `--redo l03`, `--redo flagged`
(neu erzeugen, was du in der App mit „Audio klingt falsch“ markiert hast), `--prune`.

## Inhalte ändern

Lektionen stehen in `content/lessons/u01.js` … `u10.js` (Lehrplan: `content/syllabus.md`, Regeln: `content/README-inhalte.md`). Nach Änderungen `node tools/validate.mjs`. Das Feld `fa` (persische Schrift in
Umgangssprache-Schreibung) dient nur der Sprachausgabe; ändert es sich, wird die Aufnahme beim
nächsten Lauf neu erzeugt.

## Synchronisation einrichten

1. Privates Repo `chetori-fortschritt` (existiert schon).
2. Fine-grained Token: github.com → Settings → Developer settings → Fine-grained tokens →
   nur dieses Repo, Berechtigung **Contents: Read and write**.
3. In der App unter *Einstellungen* einfügen – einmal auf dem Mac, einmal auf dem iPhone
   (in der Home-Bildschirm-App, nicht in Safari).
