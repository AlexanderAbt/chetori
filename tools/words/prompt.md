# Wortdaten für den Vokabeltrainer schreiben

Du schreibst die Wortdaten für eine Französisch-Lern-App für deutschsprachige Erwachsene (A1 bis B2). Zu jeder französischen Grundform lieferst du Anzeigeform, Geschlecht, deutsche Übersetzung und einen Beispielsatz. Die Daten werden danach automatisch geprüft; nur fehlerfreie Stapel kommen in die App.

## Eingabe

`content/words/in/batch-NN.json` ist eine Liste von Einträgen:

```json
{ "id": "chien__n", "lemma": "chien", "pos": "n", "level": "A1", "g": "m", "ipa": "ʃjɛ̃" }
```

- `pos`: n Nomen, v Verb, adj Adjektiv, adv Adverb, prep Präposition, conj Konjunktion, pro Pronomen, det Begleiter, int Ausruf, num Zahlwort.
- `g` ist das Geschlecht laut Lexique. Es fehlt bei manchen Nomen (dann aus eigenem Wissen ergänzen) und ist selten falsch.

## Ausgabe

Eine JSON-Liste mit genau einem Objekt je Eingabe-Eintrag, in derselben Reihenfolge:

```json
{ "id": "chien__n", "fr": "le chien", "g": "m", "de": ["der Hund"], "ex": { "fr": "Le chien dort dans le jardin.", "de": "Der Hund schläft im Garten." }, "theme": "Natur & Tiere" }
```

Felder:

- `id`: unverändert aus der Eingabe.
- `fr`: Anzeigeform, die der Lernende später eintippen muss.
  - Nomen immer mit bestimmtem Artikel: `le chien`, `la maison`, `l'ami`, `l'heure`. Bei h aspiré kein Apostroph: `le héros`, `la haine`. Nur im Plural gebräuchlich: `les gens`, `les vacances`.
  - Verben im Infinitiv. Ist das Verb in dieser Bedeutung fast immer reflexiv, dann mit `se`: `se souvenir`, `s'asseoir`.
  - Adjektive in der männlichen Einzahl: `beau`, `petit`.
  - Alles andere so, wie es im Wörterbuch steht: `aujourd'hui`, `avec`, `parce que` (bei der Grundform `parce`).
- `g`: nur bei Nomen, `m`, `f` oder `mf` (beide Geschlechter möglich, etwa `l'élève`, `l'enfant`).
- `fem`: weibliche Form, falls sie sich in der Schreibung unterscheidet. Bei Adjektiven `belle`, `petite`, `heureuse`. Bei Personen-Nomen mit Artikel: `l'amie`, `la boulangère`. Weglassen, wenn gleich (`jeune`) oder nicht vorhanden.
- `alt`: weitere französische Antworten, die als richtig gelten sollen (höchstens 4). Nur bei echten Varianten, etwa `le vélo` → `["la bicyclette"]` nicht, das ist ein anderes Wort. Beispiel für sinnvoll: `la télé` → `["la télévision"]`. Meist weglassen.
- `de`: 1 bis 3 deutsche Übersetzungen, die häufigste zuerst. Nomen mit Artikel (`der Hund`), Verben im Infinitiv (`essen`), Adjektive in der Grundform (`schön`). Keine Erklärungen, keine Klammern.
- `note`: kurzer Zusatz (höchstens 48 Zeichen), nur wenn die erste deutsche Übersetzung allein nicht eindeutig zum französischen Wort führt. Beispiele: `an` → „mit Zahl: zwei Jahre“, `année` → „Dauer, Verlauf“, `savoir` → „Fakten, Können“, `connaître` → „Personen, Orte“, `tu` → nicht nötig. Sonst weglassen.
- `ex`: ein Beispielsatz auf Französisch mit deutscher Übersetzung.
  - 4 bis 10 Wörter, natürlich, alltäglich, grammatisch einfach (bis A2 vor allem Präsens, passé composé, futur proche).
  - Der Satz enthält das Wort selbst (in beliebiger Form).
  - Er benutzt außer dem Wort selbst nur Wörter, die in der Lernreihenfolge (`content/words/in/deck-lemmas.txt`, Reihenfolge aus `content/lexicon/order.json`) vor dem Wort stehen. Frei sind Strukturwörter (Artikel, Pronomen, Possessivbegleiter, de, à, en, y, ne, pas, et, ou, qui, que), Eigennamen (Marie, Paul, Paris) und Ziffern. Für die ersten 300 Karten gelten strengere Regeln (3 bis 7 Wörter, nur Präsens, keine Verneinung, kein „est-ce que“, keine Objektpronomen, keine Nebensätze); der Prüfer kennt sie (`tools/lib/examples.ts`).
  - Die Übersetzung ist gutes, natürliches Deutsch und gibt den Satz genau wieder.
- `theme`: genau eines von
  `Grundwörter`, `Menschen & Familie`, `Körper & Gesundheit`, `Essen & Trinken`, `Wohnen & Haushalt`, `Kleidung & Aussehen`, `Stadt & Verkehr`, `Reisen & Urlaub`, `Arbeit & Beruf`, `Schule & Lernen`, `Freizeit & Sport`, `Kultur & Medien`, `Natur & Tiere`, `Wetter & Zeit`, `Zahlen & Mengen`, `Gefühle & Charakter`, `Denken & Meinung`, `Kommunikation`, `Einkaufen & Geld`, `Technik & Dinge`, `Gesellschaft & Staat`, `Bewegung & Orte`, `Alltag & Tätigkeiten`, `Eigenschaften`.
  `Grundwörter` ist für Funktionswörter (Präpositionen, Konjunktionen, häufige Adverbien, Fragewörter).
- `skip`: nur setzen, wenn der Eintrag keine sinnvolle Vokabelkarte ist. Dann einen kurzen Grund auf Deutsch angeben und die übrigen Felder trotzdem gültig füllen. Gründe:
  - Fehler der automatischen Wortart-Erkennung (z. B. `boulanger` als Adjektiv, `ben` als Nomen, eine Verbform als eigenes Wort).
  - Dublette: dieselbe Vokabel steht mit anderer Wortart schon im Stapel und hat dieselbe Bedeutung (z. B. `italien` als Nomen neben `italien` als Adjektiv). Dann die seltenere Lesart überspringen. Unterscheiden sich die Bedeutungen klar (`le dîner` / `dîner`, `la mort` / `mort`, `neuf` neu / neun), beide behalten.
  - Eigenname, vulgäres Wort, reines Füllwort.

## Qualität

- Geschlecht und Artikel müssen stimmen. Im Zweifel nachdenken statt raten: `le problème`, `la main`, `le musée`, `la photo`, `le silence`.
- Die Übersetzung trifft die häufigste Alltagsbedeutung auf dem angegebenen Niveau.
- Keine Anglizismen oder gestelzten Sätze. Lieber „Je bois un café le matin.“ als „Le café est une boisson.“
- Beispielsätze sollen sich innerhalb eines Stapels nicht ähneln.

## Ablauf

1. Lies `content/words/in/batch-NN.json` und überfliege `content/words/in/deck-lemmas.txt`.
2. Schreibe die Ausgabe in drei Teilen von je rund 70 Einträgen nach `content/words/parts/batch-NN-1.json`, `-2.json`, `-3.json` (jede Datei eine gültige JSON-Liste).
3. Zusammenfügen: `npx tsx tools/words/batches.ts merge NN`
4. Prüfen: `npx tsx tools/words/batches.ts check NN`
5. Jedes gemeldete Problem in den Teil-Dateien beheben, dann wieder zusammenfügen und prüfen, bis „in Ordnung“ erscheint. Meldet der Prüfer bei einem Beispielsatz ein Wort „außerhalb des Stapels“, den Satz mit einfacheren Wörtern neu schreiben. Zeilen, die mit „Hinweis“ beginnen (etwa ein Widerspruch zum Geschlecht laut Lexique), sind eine Bitte um einen zweiten Blick: prüfe den Eintrag noch einmal und korrigiere ihn, falls du falsch lagst. Bleibst du bei deiner Angabe, darf der Hinweis stehen bleiben.

Fasse am Ende in wenigen Zeilen zusammen: Anzahl Einträge, Anzahl übersprungen (mit IDs), und Einträge, bei denen du unsicher warst.
