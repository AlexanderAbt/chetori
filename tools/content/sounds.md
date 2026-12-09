# Laut-Training schreiben

Du schreibst den kleinen Kurs „Laute unterscheiden“ für „Polly“, eine Französisch-Lern-App für deutschsprachige Erwachsene, als eine Datei `content/sounds.json` nach dem `SoundsSchema` in `src/content/schema.ts` (bitte zuerst lesen).

So läuft die Übung: Die App spricht ein Wort eines Paars mit wechselnden Stimmen, der Lernende tippt an, welches der beiden Wörter er gehört hat (`vin` oder `vent`), und bekommt sofort Rückmeldung. Das Format stammt aus der Forschung zum Training mit vielen Stimmen (High Variability Phonetic Training).

## Inhalt

**`sessions`: genau 10 Sitzungen** (`s01` bis `s10`), je 8 bis 10 Wortpaare, vom Groben zum Feinen. Schwerpunkte für Deutschsprachige:

1. Nasalvokale gegeneinander: [ɛ̃] und [ɑ̃] (vin / vent), [ɑ̃] und [ɔ̃] (blanc / blond), [ɛ̃] und [ɔ̃] (pain / pont). Mindestens drei Sitzungen.
2. Nasalvokal gegen Mundvokal: beau / bon, mot / mon, sa / sans, paix / pain.
3. [y] und [u] (tu / tout, rue / roue), [ø] und [o] oder [u] (deux / dos, peu / pou), [e] und [ə] (les / le, des / de).
4. Stumme Endungen und hörbare Endungen: petit / petite, grand / grande, il vend / ils vendent, il prend / ils prennent. Nur Paare, die wirklich verschieden klingen (nicht `il parle` / `ils parlent`).
5. [s] und [z] und die Liaison: poisson / poison, ils sont / ils ont, deux sœurs / deux heures, dessert / désert.
6. Eine letzte Sitzung als gemischte Wiederholung der schwierigsten Paare mit neuen Wörtern.

Regeln für Paare:

- Beide Seiten sind echte, möglichst häufige Wörter oder kurze Wortgruppen (höchstens drei Wörter), die sich nur im Ziel-Laut unterscheiden oder ihm sehr nahe kommen.
- `ipa` ist die Lautschrift ohne Klammern (`vɛ̃`, `vɑ̃`), sie muss stimmen und bei den beiden Seiten verschieden sein. `de` ist die deutsche Bedeutung.
- Kein Paar doppelt im ganzen Kurs (außer in der Wiederholung mit vertauschter Rolle).
- `intro` erklärt in zwei bis vier Sätzen auf Deutsch, worauf man hören soll und wie man den Laut bildet (Mund, Lippen, Nase), ohne Fachsprache. `tip` ist ein Merksatz.

**`cards`: 18 bis 24 Phonie-Graphie-Karten** (`p01` …): Wie schreibt man den Laut? Je Karte ein Laut (`ipa` in eckigen Klammern, z. B. `[ɛ̃]`), ein deutscher `title` („Der Nasallaut in ‚vin‘“), die Schreibweisen (`graph`: `in`, `ain`, `ein`, `un` …) mit je ein bis vier Beispielwörtern, dazu optional eine `note` (z. B. „Vor Vokal oder doppeltem n ist es kein Nasal: ‚une‘, ‚bonne‘“). Decke ab: die Nasalvokale, [y], [u], [ø], [œ], [o], [ɔ], [e], [ɛ], [ə], [wa], [ɥi], [ʃ], [ʒ], [ɲ], [s]/[z] zwischen Vokalen, stummes h, stumme Endkonsonanten, Liaison.

Prüfen mit `npx tsx tools/validate.ts content/sounds.json`, bis „in Ordnung“ erscheint. Fasse am Ende kurz zusammen: Schwerpunkt jeder Sitzung, Zahl der Karten, offene Zweifel (vor allem Paare, bei denen du dir bei der Lautschrift nicht sicher bist).
