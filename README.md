# Polly – Persisch und Französisch

Eine App für zwei Sprachen, für zwei Personen. Die **Startseite** fragt, was heute dran ist:

- **Persisch** – gesprochenes Teheraner Alltagspersisch, A1 bis A2, in 100 kurzen Lektionen (der
  Kurs aus „Chetori“): neue Wörter mit eingesprochenen Aufnahmen, Sätze, kurze Tipps,
  Abschlussdialog zum Mitsprechen, Wiederholung. Angezeigt wird die lateinische Umschrift.
- **Französisch** – A1 bis B2, fünf Bereiche um einen gemeinsamen Lernstand: **Heute**,
  **Vokabeln**, **Lektionen**, **Hören & Lesen**, **Sprechen & Schreiben**. Grundlage ist das
  Konzept in `docs/`.

Beide Sprachen teilen Design, Profile und Einstellungen für Farben und Schrift; gewechselt wird
über die Weltkugel (oben rechts bzw. unten in der Seitenleiste). Entscheidungen und Annahmen stehen
in [DECISIONS.md](DECISIONS.md).

Eine Codebasis (Expo, React Native, TypeScript) für die **iPhone-App** und die **Web-App** (Mac,
Laptop). Der Lernstand liegt auf dem Gerät und läuft ohne Netz. Französisch gleicht ein kleiner
eigener Server zwischen den Geräten ab (und zeigt Serie und Fortschritt des anderen), Persisch wie
bisher eine Datei in einem privaten GitHub-Repo.

## Schnellstart

```sh
npm install
npm test                 # Lernlogik, Server, Abgleich
npm run typecheck
npm run web              # Web-App im Browser (Entwicklungsmodus)
```

Beim ersten Start ein Profil anlegen (Alex oder Leon). Zum Ausprobieren späterer Stände gibt es
unter **Profil → Entwickler-Menü** einen Demo-Lernstand (10, 45 oder 100 Lerntage) und „Datum
verschieben“.

## iPhone

```sh
npx expo prebuild -p ios                               # erzeugt ios/ (nicht eingecheckt)
npx expo run:ios --device --configuration Release      # baut und installiert auf dem angeschlossenen iPhone
```

Signiert wird mit dem Team aus `app.json` (`ios.appleTeamId`), die Kennung ist
`de.alexanderabt.polly`. Beim ersten Mal in Xcode (`ios/Polly.xcworkspace`) unter *Signing &
Capabilities* das Team bestätigen. Im Simulator: `npx expo run:ios`.

Die App fragt nach Mikrofon und Spracherkennung (erst beim ersten Sprechen), nach Mitteilungen
(erst beim Einschalten der Erinnerung) und nach dem lokalen Netz (erst beim Verbinden mit dem
Server).

## Server: Abgleich zwischen Geräten und Partner-Ansicht

Der Server läuft auf dem Mac, braucht kein Konto bei einem Anbieter und kostet nichts.

```sh
npm run build:web                      # Web-App bauen; der Server liefert sie mit aus
npm run server:user -- add Alex        # Konto anlegen: zeigt den Verbindungscode (nur dieses eine Mal)
npm run server:user -- add Leon
npm run server                         # startet auf Port 8787
```

In der App: **Profil → Abgleich zwischen Geräten**, Verbindungscode einfügen, „Verbinden“. Das
geht auf jedem Gerät einmal; danach gleicht die App im Hintergrund ab (nach Änderungen, alle 90
Sekunden und wenn sie nach vorn kommt). Ohne Netz läuft alles weiter und wird später nachgeholt.

- Die Web-App ist dann unter `http://<name-des-macs>.local:8787` erreichbar.
- Der Code enthält die Adresse, unter der die Geräte den Mac erreichen. Standard ist der Name des
  Macs im Heimnetz. Für unterwegs (z. B. über Tailscale) vorher `POLLY_PUBLIC_URL` setzen.
- Weitere Befehle: `npm run server:user -- list | renew Name | remove Name`.
- Als Dienst, der beim Anmelden startet: `tools/server-service.sh install` (`status`, `remove`).
- Die Daten liegen in `data/server/polly.db` (nicht eingecheckt). Sichern heißt: diese Datei kopieren.

Einstellungen stehen in der Umgebung oder in `data/server/polly.env` (Zeilen `NAME=Wert`):

| Name | Bedeutung | Standard |
| --- | --- | --- |
| `POLLY_PORT` | Port | 8787 |
| `POLLY_PUBLIC_URL` | Adresse für den Verbindungscode | `http://<name-des-macs>:8787` |
| `POLLY_DB` | Datenbank-Datei | `data/server/polly.db` |
| `POLLY_WEB` | Ordner mit dem Web-Build | `dist` |
| `POLLY_AI` | `off`, `local`, `anthropic` oder `mock` | `off` |
| `POLLY_AI_MODEL` | Modell | bei `anthropic`: `claude-opus-5-5` |
| `POLLY_AI_URL` | bei `local`: Adresse der Schnittstelle | `http://localhost:11434/v1` |
| `POLLY_AI_DAILY` | KI-Aufrufe je Konto und Tag | 300 |

### Sprachmodell (optional)

Ohne Sprachmodell funktioniert alles: Schreibaufgaben zeigen eine Musterlösung zum Vergleich,
Rollenspiele laufen nach vorbereitetem Verlauf, Prüfungen fragen eine Selbsteinschätzung ab.
Mit Sprachmodell kommen Korrektur, freie Gespräche, Feedback und Bewertung dazu. Jede Antwort des
Modells wird gegen ein Schema geprüft und bei Fehlern neu angefordert.

- **Kostenlos, lokal:** [Ollama](https://ollama.com) installieren, ein Modell laden und in
  `data/server/polly.env` eintragen: `POLLY_AI=local` und `POLLY_AI_MODEL=<name>`. Die Qualität
  der Korrekturen hängt stark vom Modell ab.
- **Claude (kostet Geld):** `POLLY_AI=anthropic` und einen Schlüssel als `ANTHROPIC_API_KEY`.
  Ein vorhandener Schlüssel allein schaltet nichts ein; ohne `POLLY_AI` bleibt die KI aus.

## Persisch (früher Chetori)

| Pfad | Inhalt |
| --- | --- |
| `content/persisch/lessons/uXX.js` | 10 Einheiten mit je 10 Lektionen (A1: 1–50, A2: 51–100) |
| `content/persisch/course.js` | Einheiten, Aussprache-Seite; Lehrplan in `syllabus.md`, Regeln in `README-inhalte.md` |
| `src/persisch/` | Übungsabfolge (`steps.ts`), Wiederholung (`srs.ts`), Lernstand (`store.ts`, `progress.ts`), GitHub-Abgleich (`sync.ts`), Wiedergabe (`audio.ts`) |
| `src/features/persisch/` | Bildschirme: Lernen, Lektion, Wiederholen, Aussprache, Einstellungen |
| `app/persisch/` | Routen unter `/persisch` |
| `audio/` | Aufnahmen (ElevenLabs v3) und `index.json`; `src/persisch/audioFiles.ts` bündelt sie in die App |
| `tools/persisch/` | Audio erzeugen, Inhalte prüfen |

Der Lernstand gehört zum Profil (`fa:progress:<Profil>` im Gerätespeicher). Alle Aufnahmen sind in
die App gebündelt und laufen auch ohne Netz.

### Synchronisation einrichten

Dieselbe Datei `progress.json` im privaten Repo `chetori-fortschritt` wie bisher: Wer schon mit
Chetori gelernt hat, verbindet einmal und bekommt seinen Stand zurück.

1. Fine-grained Token: github.com → Settings → Developer settings → Fine-grained tokens → nur dieses
   Repo, Berechtigung **Contents: Read and write**.
2. In der App unter **Persisch → Einstellungen** einfügen, auf jedem Gerät einmal. Der Schlüssel
   bleibt nur auf dem Gerät, je Profil.

### Audio erzeugen (in Etappen)

Der ganze Kurs braucht knapp 50.000 ElevenLabs-Credits (v3 ≈ 1 Credit pro Zeichen). Das Skript
fragt das Restguthaben ab und hört rechtzeitig auf; beim nächsten Lauf macht es dort weiter.

1. ElevenLabs-API-Schlüssel (Berechtigungen: *Text to Speech*, *User: Read*) einmalig im
   macOS-Schlüsselbund speichern: `security add-generic-password -a "$USER" -s elevenlabs-api -w`
2. Stimmen stehen in `tools/persisch/voices.json` (`f` = weiblich, `m` = männlich).
3. Probe hören, dann loslegen:
   ```sh
   npm run audio:fa -- --test && afplay tools/persisch/probe-f.mp3
   npm run audio:fa -- --dry-run
   npm run audio:fa
   ```

Weitere Optionen: `--lessons 1-3`, `--budget 1500`, `--redo l03`, `--redo flagged` (neu erzeugen,
was in der App mit „Aufnahme klingt falsch?“ markiert wurde), `--prune`, `--push`. Am Ende wird
`src/persisch/audioFiles.ts` neu geschrieben (von Hand: `npm run audio:fa:map`). Neue Aufnahmen
kommen mit dem nächsten Build in die App.

### Inhalte ändern

Lektionen stehen in `content/persisch/lessons/u01.js` … `u10.js`. Danach `npm run content:fa`.
Das Feld `fa` (persische Schrift in Umgangssprache-Schreibung) dient nur der Aufnahme; ändert es
sich, wird sie beim nächsten Lauf neu erzeugt.

## Prüfen

```sh
npm test && npm run typecheck
node tools/test/smoke-routes.mjs http://localhost:8787            # öffnet jede Seite einmal in Handybreite (Web-App muss laufen)
node tools/test/smoke-routes.mjs http://localhost:8787 "" 1440 900  # dasselbe in Laptopbreite
tools/test/ios-shots.sh <Pfad zu Polly.app> <Ordner>         # Bildschirmfotos im Simulator
```

Beide Skripte laufen ohne Ton, ohne Fenster und ohne Mikrofon. Eigene Browser-Tests bitte immer
über `tools/test/silent-browser.mjs` starten: Ein gewöhnlicher Test-Browser liest sonst jedes
französische Wort und jede persische Aufnahme über die Lautsprecher vor.

## Aufbau

```
app/              Routen (expo-router): Startseite `/`, Französisch (fünf Tabs ab `/heute`) und
                  Persisch (`/persisch`), jeweils nur eine Weiterleitung
src/core/         Lernlogik ohne Oberfläche: FSRS, Stufen, Eintipp-Prüfung, Freischaltregeln,
                  Übungsprüfung, Abdeckung, Tagesvorschlag, Serie, Prüfungs-Auswertung
src/state/        Lernstand der App (ein Speicher für alle Bereiche)
src/data/         Speicher auf dem Gerät (SQLite bzw. IndexedDB), Sicherung
src/services/     Abgleich, Sprachausgabe, Spracherkennung, KI-Zugriff, Erinnerung
src/features/     Bildschirme je Bereich (Startseite: `start/`, Persisch: `persisch/`)
src/persisch/     Persisch-Kurs: Logik, Lernstand, Abgleich, Aufnahmen
src/ui/           Design-System
content/          Inhaltspaket Französisch: 2.086 Wörter, 22 Einheiten (A1, A2), 48 Regel-Karten
                  (A1 bis B2), 40 Texte, Laut-Training, Sprech- und Schreibaufgaben, 4 Probeprüfungen;
                  Persisch in `content/persisch/`
audio/            Persisch-Aufnahmen (ElevenLabs v3)
server/           Server für Abgleich, Partner-Ansicht und KI
tools/            Inhalts-Pipeline (Import der Wortlisten, Bauen, Prüfen), Hilfsskripte;
                  Persisch in `tools/persisch/`
tests/            Tests für Lernlogik, Inhalte, Server und Abgleich
```

Inhalte neu bauen: `npm run content:import` (lädt Lexique und FLELex nach `data/raw/`),
`npm run content:build`, `npm run content:validate`. Quellen und Lizenzen: `content/LICENSES.md`.

## Grenzen des ersten Entwurfs

- Grammatik-Einheiten gibt es für A1 und A2; B1 und B2 sind als Regel-Karten im Nachschlagewerk.
- Französisch wird mit der Stimme des Geräts vorgelesen; eingesprochene Aufnahmen gibt es nur für
  Persisch.
- Aussprache wird über die Spracherkennung geprüft (was wurde verstanden?), nicht Laut für Laut.
- Gespräche laufen abwechselnd, nicht in Echtzeit.
- Beim Abgleich gewinnt je Eintrag der spätere Stand. Geht die Uhr eines Geräts stark falsch, kann
  ein älterer Stand gewinnen.
- Die Web-App erreicht einen Server ohne https nur, wenn sie selbst ohne https geladen wurde (also
  vom Server im Heimnetz, nicht von einer https-Seite).
