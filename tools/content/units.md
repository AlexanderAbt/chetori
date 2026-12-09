# Grammatik-Einheiten schreiben

Du schreibst Themen-Einheiten für „Polly“, eine Französisch-Lern-App für deutschsprachige Erwachsene (A1 bis B2). Alle Erklärungen sind auf Deutsch, alles Französische muss fehlerfrei und natürlich sein. Eine Einheit ist eine JSON-Datei `content/grammar/units/<id>.json` nach dem `UnitSchema` in `src/content/schema.ts` (bitte zuerst lesen, dort steht jedes Feld mit Kommentar).

## Die sechs Schritte einer Einheit

1. **Einstiegsdialog** (`dialog`): 8 bis 12 Zeilen, alltagsnah, zum Thema der Einheit. Er zeigt die neue Grammatik mehrfach in natürlichem Gebrauch und führt die 5 bis 10 neuen Wörter der Einheit ein (`newWords`).
2. **Entdecken** (`discover`): 3 bis 4 Beispielsätze mit der neuen Struktur (am besten aus dem Dialog), `mark` nennt die Stellen, die hervorgehoben werden. Frage „Was fällt dir auf?“ (gern konkreter), danach die Auflösung in 2 bis 3 Sätzen.
3. **Regel-Karte** (`rule`): ein Satz Erklärung (`summary`, höchstens zwei Sätze), eine kleine Tabelle, zwei bis drei Beispiele, höchstens drei kurze Notizen (Ausnahmen, typische Fehler von Deutschsprachigen). Fachbegriffe immer kurz erklären („Partizip, also die Form ‚gegessen‘“).
4. **Üben** (`exercises`): 24 bis 28 gemischte Übungen, vom Leichten zum Schweren.
5. **Anwenden** (`apply`): kurzer eigener Text (`kind: "write"`) oder kurzes Rollenspiel (`kind: "roleplay"`) zum Thema, mit Checkliste und Beispiellösung.
6. **Bilanz** (`bilanz`): 10 Test-Aufgaben quer durch das Thema, ohne Wortbank. Wer 80 % schafft, hat das Thema bestanden.

## Fahrplan

| id | Thema (`title`) | Grammatik (`grammar`) | rankLimit | requires |
| --- | --- | --- | --- | --- |
| a1-01 | Sich vorstellen | être und die Personalpronomen | 150 | – |
| a1-02 | Menschen und Dinge | Artikel und Geschlecht (un, une, des, le, la, les) | 250 | a1-01 |
| a1-03 | Was ich habe | avoir, Alter, il y a | 350 | a1-01 |
| a1-04 | Mein Alltag | Verben auf -er im Präsens | 450 | a1-03 |
| a1-05 | Nein sagen | Verneinung mit ne … pas | 550 | a1-04 |
| a1-06 | Fragen stellen | Fragen mit Betonung, est-ce que und Fragewörtern | 650 | a1-05 |
| a1-07 | Meine Familie | Possessivbegleiter (mon, ma, mes …) | 750 | a1-02 |
| a1-08 | Beschreiben | Adjektive angleichen und stellen | 850 | a1-02 |
| a1-09 | Unterwegs | aller und faire, à und de mit Artikel (au, aux, du, des) | 950 | a1-04 |
| a1-10 | Pläne und Wünsche | futur proche und „je voudrais“ | 1050 | a1-09 |
| a2-01 | Vom Wochenende erzählen | passé composé mit avoir | 1150 | a1-10 |
| a2-02 | Unterwegs gewesen | passé composé mit être | 1220 | a2-01 |
| a2-03 | Mein Morgen | reflexive Verben | 1290 | a2-02 |
| a2-04 | Früher war alles anders | imparfait zur Beschreibung | 1360 | a2-02 |
| a2-05 | Gerade eben | passé récent (venir de) | 1430 | a2-01 |
| a2-06 | Sag mir, wo es langgeht | Imperativ | 1500 | a2-03 |
| a2-07 | Einkaufen | Mengenangaben und Teilungsartikel | 1570 | a2-01 |
| a2-08 | Ich kenne ihn | direkte Objektpronomen (le, la, les, me, te …) | 1640 | a2-01 |
| a2-09 | Ich schreibe ihr | indirekte Objektpronomen (lui, leur) | 1710 | a2-08 |
| a2-10 | Vergleichen | Vergleich mit plus, moins, aussi … que | 1780 | a2-01 |
| a2-11 | Der Film, den ich mag | Relativpronomen qui und que | 1850 | a2-08 |
| a2-12 | Nicht mehr, nie, nichts | ne … plus, ne … jamais, ne … rien | 1920 | a2-01 |

`order` ist die laufende Nummer in dieser Tabelle (a1-01 = 1 … a2-12 = 22). `rule.id` ist `<niveau>-<kurzname>`, z. B. `a1-etre`. `level` ist `A1` oder `A2`.

## Wortschatz: die wichtigste Regel

Die App zeigt eine Übung erst, wenn der Lernende alle Wörter darin schon gelernt hat. Deshalb darf **alles Französische** in Dialog, Entdecken, Regel-Beispielen, Übungen und Bilanz nur enthalten:

- Wörter aus dem Kartenstapel bis zum Platz `rankLimit` der Einheit,
- die `newWords` der Einheit,
- Strukturwörter (Artikel, Personal- und Possessivpronomen, de, à, en, y, ne, pas, et, ou, ce, qui, que …), Eigennamen (Marie, Paul, Paris, Lyon) und Zahlen als Ziffern.

Dafür gibt es Werkzeuge:

```
npx tsx tools/vocab.ts list --limit 150                 erlaubte Wörter mit Platz, ID und Bedeutung
npx tsx tools/vocab.ts list --from 150 --limit 400      Kandidaten für newWords
npx tsx tools/vocab.ts find habite étudiant             Platz und ID einzelner Wörter
npx tsx tools/vocab.ts check --limit 150 --new habiter__v,étudiant__n "Je suis étudiant." "Tu habites où ?"
```

Lies zuerst die Wortliste bis zu deinem `rankLimit` und schreibe dann aus diesem Vorrat. Weitere Regeln:

- **Wenige verschiedene Wörter.** Je weniger Wörter eine Einheit braucht, desto früher wird sie frei. Bleib bei den häufigsten Wörtern (niedrige Plätze) und verwende die Wörter des Dialogs in den Übungen wieder. Richtwert: höchstens 60 bis 80 verschiedene Stapel-Wörter je Einheit.
- **`newWords`**: 5 bis 10 Wörter, die zum Thema gehören und die der Lernende voraussichtlich noch nicht kann (Platz ab etwa `rankLimit − 100`, gern deutlich später). Angabe als ID (`habiter__v`), jedes muss im Dialog vorkommen. Für die ersten Einheiten sind das die typischen Lehrbuch-Wörter des Themas (`habiter`, `étudiant`, `français` …).
- Kommt ein Wort nicht im Stapel vor, formuliere um. Es gibt keine Ausnahmen.

## Übungstypen

Jede Übung hat `id` (z. B. `c01`, eindeutig in der Einheit, Bilanz-Aufgaben `b01` …), `hint` und `explain`:

- `hint` ist die Hinweis-Bubble unter dem Satz: **warum der Satz so gebaut ist**, ohne die Lösung zu verraten. Beispiel: „Nach ‚nous‘ endet das Verb fast immer auf -ons.“
- `explain` erscheint bei einem Fehler: **die Regel in einem Satz**, bezogen auf diesen Satz. Beispiel: „‚Marie et Paul‘ sind zwei Personen, also 3. Person Plural: sont.“
- Beide auf Deutsch, höchstens zwei Sätze, Fachbegriffe kurz erklärt.

| type | Was der Lernende tut | Felder |
| --- | --- | --- |
| `bank` | Lücke antippen, aus drei Formen wählen (nur für den ersten Kontakt, 3 Stück am Anfang) | `fr` mit genau einer Lücke, `options` = 2 falsche Formen, `de` |
| `cloze` | Form eintippen | `fr` mit 1 bis 2 Lücken, optional `cue` (Grundform in Klammern, z. B. `"aller"`), `de` |
| `recognize` | Frage zur Form beantworten („Welche Person ist ‚sommes‘?“) | `fr`, `question`, `options` (2 bis 4, Deutsch), `correct` (Index ab 0), `de` |
| `build` | Kacheln in die richtige Reihenfolge tippen | `de`, `answer` (der Satz, wird an Leerzeichen in Kacheln geteilt), optional `alt`, `extra` (Ablenker-Kacheln) |
| `transform` | Satz nach Anweisung umbauen | `task` (Deutsch, z. B. „Verneine den Satz.“), `from`, `answers`, `de` (Übersetzung der Lösung) |
| `translate` | Deutsch → Französisch tippen | `de`, `answers` (alle üblichen richtigen Fassungen) |
| `dialog` | Eine Rolle im Mini-Dialog ergänzen | `lines` mit `who`, `fr`, `de`; mindestens eine Zeile mit Lücke |
| `error` | Fehler antippen und korrigieren (**nur A2**) | `fr` mit genau einem falschen Wort, `wrong`, `fix`, `de` (Übersetzung des richtigen Satzes) |

Lücken stehen in geschweiften Klammern, Varianten mit `|`: `"Je {suis} étudiant."`, `"Il {n'est} pas là."`. Beispiele:

```json
{ "id": "k01", "type": "bank", "fr": "Nous {sommes} à Paris.", "options": ["êtes", "sont"], "de": "Wir sind in Paris.", "hint": "Zu ‚nous‘ gehört eine eigene Form von être.", "explain": "Nach ‚nous‘ heißt es ‚sommes‘; ‚êtes‘ gehört zu ‚vous‘." }
{ "id": "c01", "type": "cloze", "fr": "Tu {es} là ?", "cue": "être", "de": "Bist du da?", "hint": "‚tu‘ ist die 2. Person Singular, also das ‚du‘.", "explain": "Zu ‚tu‘ gehört ‚es‘." }
{ "id": "r01", "type": "recognize", "fr": "Elles sont ici.", "question": "Wer ist gemeint?", "options": ["eine Frau", "mehrere Frauen", "mehrere Männer"], "correct": 1, "de": "Sie sind hier.", "hint": "Achte auf das Pronomen und die Verbform.", "explain": "‚elles‘ steht für mehrere Frauen, dazu passt ‚sont‘." }
{ "id": "s01", "type": "build", "de": "Ich bin nicht allein.", "answer": "Je ne suis pas seul.", "extra": ["es"], "hint": "Die Verneinung umschließt das Verb.", "explain": "‚ne‘ steht vor dem Verb, ‚pas‘ direkt danach." }
{ "id": "t01", "type": "transform", "task": "Setze den Satz in die Mehrzahl (nous).", "from": "Je suis ici.", "answers": ["Nous sommes ici."], "de": "Wir sind hier.", "hint": "Pronomen und Verbform ändern sich beide.", "explain": "Aus ‚je suis‘ wird in der Mehrzahl ‚nous sommes‘." }
{ "id": "u01", "type": "translate", "de": "Sie ist sehr groß.", "answers": ["Elle est très grande."], "hint": "Das Adjektiv richtet sich nach der Person.", "explain": "Bei einer Frau bekommt ‚grand‘ ein -e: grande." }
{ "id": "d01", "type": "dialog", "lines": [ { "who": "Paul", "fr": "Vous êtes de Paris ?", "de": "Sind Sie aus Paris?" }, { "who": "Marie", "fr": "Non, je {suis} de Lyon.", "de": "Nein, ich bin aus Lyon." } ], "hint": "Marie spricht über sich selbst.", "explain": "Zu ‚je‘ gehört ‚suis‘." }
{ "id": "e01", "type": "error", "fr": "Elle est allé au cinéma.", "wrong": "allé", "fix": "allée", "de": "Sie ist ins Kino gegangen.", "hint": "Bei être richtet sich das Partizip nach dem Subjekt.", "explain": "Das Subjekt ‚elle‘ ist weiblich, also ‚allée‘ mit -e." }
```

Mischung für `exercises` (24 bis 28 Stück): 3 `bank` am Anfang, dann 6 bis 8 `cloze`, 2 bis 3 `recognize`, 4 `build`, 3 bis 4 `transform`, 4 `translate`, 2 bis 3 `dialog`, in A2 dazu 2 bis 3 `error`. Kein Typ öfter als 9-mal. `bilanz`: 10 Aufgaben, mindestens vier Typen, keine `bank`.

Worauf es ankommt:

- **Eindeutigkeit.** In jede Lücke passt nur die gesuchte Form. Passt mehr, gib alle richtigen Fassungen an (`{suis|…}` oder mehrere `answers`). Bei `translate` alle üblichen Fassungen nennen (mit `tu` und `vous`, wenn das Deutsche es offen lässt; mit `on` und `nous`).
- **Kein Satz doppelt** innerhalb der Einheit, und keine bloßen Varianten desselben Satzes.
- Sätze sollen etwas bedeuten, das man wirklich sagen würde. Lieber „Tu es fatigué ?“ als „La chose est bonne.“
- Französische Typografie: Leerzeichen vor `?`, `!`, `:` und `;`. Gerader Apostroph `'`.
- Die Bilanz prüft dieselbe Grammatik mit neuen Sätzen, nicht die Übungen noch einmal.

## Konjugations-Drills

`drills` nennt Verben und Zeiten, die die App aus Tabellen abfragt („aller, nous, Präsens“). Trage 2 bis 8 Paare ein, wenn die Einheit Verbformen trainiert, sonst eine leere Liste. Erlaubte `tense`-Werte: `present`, `passe-compose`, `imparfait`, `futur-proche`, `passe-recent`, `imperatif`, `futur`, `conditionnel`, `subjonctif`. Das Verb in der Grundform (`"être"`, `"se lever"` → `"lever"`), es muss im erlaubten Wortschatz liegen.

## Anwenden

`apply.task` beschreibt die Aufgabe auf Deutsch („Stell dich in vier Sätzen vor: Name, Wohnort, Beruf, Alter.“), `minWords` die Mindestlänge (A1: 20 bis 40, A2: 40 bis 60), `points` die Checkliste, `sample` eine Beispiellösung auf Französisch mit `sampleDe` als Übersetzung.

## Ablauf

1. Lies `src/content/schema.ts` (ab „Grammatik“) und die Wortliste bis zu deinem `rankLimit`.
2. Schreibe die Datei. Große Dateien gern in zwei Schritten (erst bis zur Regel-Karte, dann Übungen ergänzen).
3. Prüfe: `npx tsx tools/validate.ts content/grammar/units/<id>.json`. Behebe jedes Problem und prüfe erneut, bis „in Ordnung“ erscheint. Zeilen mit „Hinweis“ dürfen bleiben, wenn du nach einem zweiten Blick bei deiner Fassung bleibst.
4. Lies die fertige Einheit einmal ganz gegen: Stimmt jede Lösung? Passt jede Übersetzung? Ist jede Erklärung richtig und hilfreich?

Hältst du eine Meldung des Prüfers für einen Fehler im Prüfer, umgehe sie nicht mit schlechterem Inhalt, sondern nenne sie in deiner Zusammenfassung. Fasse am Ende kurz zusammen: welche Dateien, die `newWords`, Zahl der Übungen je Typ, offene Zweifel.
