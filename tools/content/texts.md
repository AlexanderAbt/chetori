# Texte und Dialoge für „Hören & Lesen“ schreiben

Du schreibst kurze Texte und Dialoge für „Polly“, eine Französisch-Lern-App für deutschsprachige Erwachsene. Die App bietet einen Text erst an, wenn der Lernende mindestens 95 % seiner Wörter kennt. Die Texte werden vorgelesen (jede Zeile einzeln), mitgelesen, als Diktat und zum Nachsprechen benutzt. Ein Text ist eine JSON-Datei `content/texts/<id>.json` nach dem `TextSchema` in `src/content/schema.ts` (bitte zuerst lesen).

## Plan

| id | Niveau | rankLimit | Besonderheit |
| --- | --- | --- | --- |
| t-a1-01 … t-a1-20 | A1 | 100 + 50 × Nummer (150, 200 … 1100) | 60 bis 140 Wörter |
| t-a2-01 … t-a2-20 | A2 | 1100 + 45 × Nummer (1145, 1190 … 2000) | 120 bis 240 Wörter |
| t-a2-05, -10, -15, -20 | A2 | wie oben | `long: true`: Geschichte fürs freie Lesen, 300 bis 450 Wörter, bis zu 60 Zeilen |

Wechsle die Art ab: `dialog` (zwei, selten drei Sprecher, jede Zeile mit `who`), `story` (kleine Geschichte mit einer Pointe oder Wendung) und `info` (kurzer Sachtext: eine Stadt, ein Fest, ein Alltagsthema in Frankreich). Die Themen sollen Erwachsene interessieren: Alltag, Arbeit, Reisen, Essen, Wohnen, Freunde, Missverständnisse, Kultur. Keine Kinderbuch-Sätze, keine Lehrbuch-Floskeln. Ein Text darf ruhig witzig sein.

## Wortschatz

- Mindestens 95 % der Wörter eines Textes liegen innerhalb der ersten `rankLimit` Wörter des Kartenstapels. Strukturwörter (Artikel, Pronomen, de, à, en, y, ne, pas, et, ou, ce, qui, que …), Eigennamen und Ziffern sind frei und zählen als bekannt.
- Jedes andere Wort (höchstens 5 %) braucht einen Eintrag in `gloss`: Grundform → deutsche Bedeutung, z. B. `{ "boulangerie": "die Bäckerei" }`. Ideal sind 98 % und nur zwei, drei Wörter in `gloss`.
- Werkzeuge:

```
npx tsx tools/vocab.ts list --limit 300                 erlaubte Wörter mit Platz, ID und Bedeutung
npx tsx tools/vocab.ts find boulangerie mange           Platz einzelner Wörter (auch gebeugte Formen)
npx tsx tools/vocab.ts check --limit 300 "Phrase." "Phrase."
```

Lies zuerst die Wortliste bis zu deinem `rankLimit` und schreibe aus diesem Vorrat. Bei frühen Texten (bis etwa 400 Wörter) ist der Vorrat klein: kurze Sätze, viel Wiederholung, Präsens.

## Form

- `lines`: Ein Satz oder eine Sinneinheit pro Zeile (höchstens etwa 20 Wörter), jede Zeile mit genauer, natürlicher deutscher Übersetzung in `de`. Bei `story` und `info` kein `who`.
- Grammatik passend zum Niveau: A1 Präsens, futur proche, einfache Verneinung und Fragen; in späteren A1-Texten gern „je voudrais“. A2 dazu passé composé, imparfait, Imperativ, Objektpronomen, Vergleich, Relativsätze mit qui und que.
- `questions`: zuerst eine grobe Frage (`kind: "global"`, „Worum geht es?“), dann zwei bis drei Detailfragen (`kind: "detail"`). Fragen und die je drei Antworten auf Deutsch, `correct` ist der Index der richtigen Antwort (0 bis 2). Die richtige Antwort steht nicht immer an derselben Stelle, und die falschen Antworten sind plausibel, aber eindeutig falsch.
- `title` auf Französisch (auch aus dem erlaubten Wortschatz), `titleDe` auf Deutsch.
- Französische Typografie: Leerzeichen vor `?`, `!`, `:` und `;`. Gerader Apostroph `'`.

## Ablauf

1. Wortliste lesen, Text schreiben, Datei anlegen.
2. Prüfen: `npx tsx tools/validate.ts content/texts/<id>.json`, bis „in Ordnung“ erscheint. Meldet der Prüfer zu wenig Abdeckung, ersetze die späten Wörter durch frühere, statt `gloss` aufzublähen.
3. Am Ende alle deine Texte noch einmal lesen: Ist das Französisch fehlerfrei und natürlich? Stimmen Übersetzungen und Antworten?

Hältst du eine Meldung des Prüfers für einen Fehler im Prüfer, umgehe sie nicht mit schlechterem Inhalt, sondern nenne sie in deiner Zusammenfassung. Fasse am Ende kurz zusammen: Dateien, Art und Thema je Text, offene Zweifel.
