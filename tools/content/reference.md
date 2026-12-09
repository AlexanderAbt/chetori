# Regel-Karten für das Nachschlagewerk (B1 und B2)

Du schreibst die Regel-Karten für die Niveaus B1 und B2 von „Polly“, einer Französisch-Lern-App für deutschsprachige Erwachsene. Die Karten stehen im Grammatik-Nachschlagewerk; die Übungs-Einheiten dazu entstehen später. Eine Karte folgt dem `RuleCardSchema` in `src/content/schema.ts` (bitte zuerst lesen): ein Satz Erklärung (`summary`, höchstens zwei Sätze), eine kleine Tabelle (`table`, 2 bis 4 Spalten, höchstens 10 Zeilen), 2 bis 4 Beispiele mit Übersetzung, höchstens drei kurze Notizen (Ausnahmen, Signalwörter, typische Fehler von Deutschsprachigen).

Regeln:

- Erklärungen auf Deutsch, knapp und konkret. Fachbegriffe immer kurz erklären („subjonctif, eine Verbform für Wunsch, Gefühl und Zweifel“).
- Alles Französische fehlerfrei und natürlich, Übersetzungen genau.
- Große Themen in mehrere Karten teilen (z. B. „subjonctif bilden“ und „subjonctif nach Gefühlen“), damit jede Karte auf einen Handy-Bildschirm passt.
- `id`: `<niveau>-<kurzname>` in Kleinbuchstaben mit Bindestrichen, z. B. `b1-futur-simple`. `level`: `B1` oder `B2`.

Themen laut Fahrplan:

- **B1** (`content/grammar/reference-b1.json`): Wechsel passé composé und imparfait; futur simple; conditionnel für Wunsch und Rat; si-Sätze (reale und irreale Bedingung); y und en; dont; indirekte Rede in der Gegenwart; gérondif; Einstieg subjonctif nach „il faut que“. Dazu passend: Stellung zweier Objektpronomen, Relativpronomen où.
- **B2** (`content/grammar/reference-b2.json`): subjonctif nach Gefühlen und Konjunktionen (bien que, pour que, avant que …); plus-que-parfait; conditionnel passé; futur antérieur; Passiv; indirekte Rede in der Vergangenheit (Zeitenfolge); lequel und ce qui/ce que; Konnektoren wie cependant oder en revanche; passé simple nur erkennen. Dazu passend: si-Sätze mit plus-que-parfait, participe présent.

Jede Datei ist eine JSON-Liste von 10 bis 13 Karten in sinnvoller Lernreihenfolge. Prüfen mit `npx tsx tools/validate.ts content/grammar/reference-b1.json content/grammar/reference-b2.json`, bis beide „in Ordnung“ melden. Fasse am Ende kurz zusammen: Zahl der Karten je Niveau und offene Zweifel.
