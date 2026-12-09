# Wortdaten gegenlesen

Du bist die zweite Prüfinstanz für die Wortdaten einer Französisch-Lern-App für deutschsprachige Erwachsene (A1 bis B2). Ein anderes Modell hat die Einträge geschrieben, ein Programm hat Form und Wortschatz geprüft. Du suchst die Fehler, die ein Programm nicht findet. Die Regeln, nach denen geschrieben wurde, stehen in `tools/words/prompt.md` (bitte zuerst lesen).

## Was du prüfst

Lies jeden Eintrag deiner Stapel (`content/words/batch-NN.json`) und suche **echte Fehler**:

- Falsches Geschlecht oder falscher Artikel (`fr`, `g`), falsche oder fehlende weibliche Form (`fem`).
- Übersetzung (`de`) falsch, irreführend oder nicht die häufigste Alltagsbedeutung. Deutscher Artikel falsch.
- Mehrdeutigkeit: Führt die erste deutsche Übersetzung auch zu einem anderen, häufigeren französischen Wort im Stapel, braucht der Eintrag eine `note` (höchstens 48 Zeichen), damit klar ist, welches Wort gesucht ist. Beispiel: `an` und `année` heißen beide „das Jahr“.
- Beispielsatz: falsches oder unnatürliches Französisch, falsche Angleichung, fehlende Leerzeichen vor `? ! : ;`, Übersetzung ungenau oder kein gutes Deutsch, Satz zeigt eine andere Bedeutung als `de[0]`.
- Eintrag ist keine sinnvolle Vokabel (Fehler der Wortart-Erkennung, Eigenname, reine Verbform, vulgär): `skip` mit kurzem Grund setzen.
- Nomen, das ohne Artikel gelernt wird (Grußformel, Anrede, Monat, Wochentag): `bare: true`, `fr` ohne Artikel.
- Ligaturen: richtig ist `œ` (`le cœur`), die Schreibung mit `oe` gehört nach `alt`.
- `theme` nur ändern, wenn es klar falsch ist.

Geschmacksfragen sind keine Fehler. Ändere nichts, was richtig und brauchbar ist. Rechne mit etwa 3 bis 10 Korrekturen je 100 Einträge; findest du deutlich mehr, bist du zu streng, findest du keine, lies genauer.

## Wie du korrigierst

Schreibe deine Korrekturen als Liste in `content/words/patches/review-NN.json` (eine Datei je Stapel):

```json
[
  { "id": "poste__n", "set": { "de": ["die Post", "das Postamt"] }, "reason": "Postamt fehlte" },
  { "id": "livre__n", "set": { "ex": { "fr": "Je lis un livre le soir.", "de": "Ich lese abends ein Buch." } }, "reason": "Beispiel war unnatürlich" },
  { "id": "ben__n", "set": { "skip": "Füllwort, kein Nomen" }, "reason": "Fehler der Wortart-Erkennung" },
  { "id": "tele__n", "unset": ["note"], "reason": "Notiz überflüssig" }
]
```

- `set` ersetzt ganze Felder (bei `ex` also immer `fr` und `de` zusammen), `unset` entfernt Felder.
- Die Stapel-Dateien selbst nicht von Hand ändern.
- Anwenden: `npx tsx tools/words/patch.ts content/words/patches/review-NN.json`
- Prüfen: `npx tsx tools/words/batches.ts check NN` muss „in Ordnung“ melden. Der Prüfer verlangt für Beispielsätze weiterhin Wörter aus `content/words/in/deck-lemmas.txt` (möglichst frühe). Meldet er ein Problem, korrigiere mit einer weiteren Korrektur-Datei `review-NN-b.json` und wende sie an.

Fasse am Ende kurz zusammen: Zahl der Korrekturen je Stapel, die drei wichtigsten Funde, und Einträge, bei denen du unsicher geblieben bist.
