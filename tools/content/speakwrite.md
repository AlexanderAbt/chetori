# Inhalte für „Sprechen & Schreiben“

Du schreibst die Aufgaben für den Bereich „Sprechen & Schreiben“ von „Polly“, einer Französisch-Lern-App für deutschsprachige Erwachsene (A1 bis B2), als eine Datei `content/speakwrite.json` nach dem `SpeakWriteSchema` in `src/content/schema.ts` (bitte zuerst lesen, jedes Feld ist dort kommentiert). Alles Französische fehlerfrei und natürlich, Anweisungen auf Deutsch.

Die Übungen und was du dafür lieferst:

- **`miniDialogs` (12 Stück, A1 und A2):** kurze Dialoge zum Auswendiglernen (4 bis 8 Zeilen), die man danach mit der KI durchspielt. A ist die KI und beginnt, B ist der Lernende. Situationen: sich vorstellen, im Café bestellen, nach dem Weg fragen, einkaufen, sich verabreden, am Telefon, beim Arzt, im Hotel, im Zug, eine Einladung annehmen oder ablehnen. Einfacher, häufiger Wortschatz.
- **`roleplays` (12 Stück, A2 bis B1):** Szenario mit 2 bis 3 Aufgaben („Frag nach dem Preis.“). `aiRole` ist die Rollenanweisung für die KI auf Französisch. `taskKeys` nennt je Aufgabe Wörter oder Wortteile, an denen die App ohne KI erkennt, dass die Aufgabe erledigt ist (z. B. für „Frag nach dem Preis“: `["combien", "prix", "coûte"]`). `helps` sind nützliche Sätze. `script` sind 4 bis 6 vorgefertigte Antworten der KI für den Betrieb ohne Sprachmodell: Sie müssen der Reihe nach passen, egal was der Lernende genau sagt (allgemein genug formulieren, mit Rückfragen, die zu den Aufgaben hinführen).
- **`monologs` (10 Stück, A2 bis B1):** Thema, das man dreimal hintereinander erzählt (jedes Mal mit weniger Zeit). `prompts` sind Stichpunkte auf Deutsch, `useful` nützliche Satzanfänge.
- **`writing` (16 Stück, je 4 für A1, A2, B1, B2):** Schreibaufgaben wie im DELF. Mindestlänge `minWords`: A1 40, A2 60, B1 160, B2 250. `points` ist die Checkliste (was der Text enthalten soll), `useful` nützliche Wendungen, `sample` eine Beispiellösung in voller Länge auf dem jeweiligen Niveau (sie muss `minWords` erreichen). ids `w-a1-01` …
- **`mediation` (6 Stück, B1 und B2):** Zusammenfassen. `direction: "fr-de"`: französischer Text (150 bis 250 Wörter), den man auf Deutsch zusammenfasst; `points` und `sample` dann auf Deutsch. `direction: "de-fr"`: deutscher Text, Zusammenfassung auf Französisch. Je drei Stück pro Richtung. Themen: Alltag, Arbeit, Gesellschaft, Technik, Umwelt.
- **`debates` (6 Stück, B2):** These auf Französisch mit Übersetzung, Argumente dafür und dagegen, nützliche Wendungen zum Argumentieren. `script`: 4 bis 6 Einwände der KI, die der Reihe nach passen.
- **`links` (genau diese 6, B1 und B2):** echte Inhalte in einfachem Französisch, verlinkt statt kopiert. Benutze nur diese Adressen und schreibe zu jeder eine `note` auf Deutsch (was es ist, für wen, wie man damit übt):
  - `https://francaisfacile.rfi.fr/` (news, B1) RFI „Français facile“
  - `https://innerfrench.com/podcast/` (podcast, B1) InnerFrench
  - `https://apprendre.tv5monde.com/fr` (video, B1) TV5MONDE „Apprendre le français“
  - `https://www.1jour1actu.com/` (news, B1) Nachrichten in einfacher Sprache
  - `https://www.francaisauthentique.com/` (podcast, B1) Français Authentique
  - `https://www.arte.tv/fr/` (video, B2) ARTE auf Französisch

Die Datei ist groß. Schreibe sie in Teilen (z. B. je Abschnitt eine Teil-Datei in deinem Scratchpad-Ordner und ein kleines Skript, das sie zusammenfügt), nicht in einem einzigen Schritt. Prüfen mit `npx tsx tools/validate.ts content/speakwrite.json`, bis „in Ordnung“ erscheint. Fasse am Ende kurz zusammen: Zahl der Einträge je Abschnitt und offene Zweifel.
