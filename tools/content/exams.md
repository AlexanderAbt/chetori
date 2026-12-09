# Probeprüfungen im DELF-Format

Du schreibst Probeprüfungen für „Polly“, eine Französisch-Lern-App für deutschsprachige Erwachsene. Pro Niveau gibt es eine Prüfung als Meilenstein („A1 geschafft“). Eine Prüfung ist eine Datei `content/exams/exam-<niveau>.json` nach dem `ExamSchema` in `src/content/schema.ts` (bitte zuerst lesen).

Aufbau wie im DELF, vier Teile mit je 25 Punkten:

- **Hören (`listening`)**: 3 bis 4 kurze Aufnahmen (hier als Text in `lines`, die App liest sie vor: Durchsagen, Nachrichten auf dem Anrufbeantworter, kurze Dialoge, ab B1 Radiobeiträge und Interviews). `intro` sagt auf Deutsch, was man hört. Je 2 bis 5 Fragen mit drei Antworten.
- **Lesen (`reading`)**: 3 bis 4 Texte (A1: Schilder, Nachrichten, Anzeigen, Postkarten; A2: Mails, Anzeigen, kurze Artikel; B1: Artikel und Vergleich von Angeboten; B2: zwei längere Sachtexte mit Meinung). `intro` auf Deutsch. Je 2 bis 6 Fragen mit drei Antworten.
- **Schreiben (`writing`)**: A1 ein Formular-ähnlicher Kurztext und eine Nachricht (40 Wörter); A2 zwei Texte von je 60 Wörtern (Erlebnis beschreiben, auf eine Einladung antworten); B1 ein Text von 160 Wörtern (Meinung zu einem Alltagsthema); B2 ein argumentierender Text von 250 Wörtern (Brief oder Beitrag). `points` nennt, was bewertet wird.
- **Sprechen (`speaking`)**: A1 und A2 je drei Teile (sich vorstellen, Fragen stellen oder Monolog, Rollenspiel), B1 drei Teile (Gespräch, Rollenspiel, Meinung zu einem kurzen Text), B2 ein Teil (Standpunkt zu einem Thema vorstellen und verteidigen). `seconds` ist die Sprechzeit, `points` die Bewertungspunkte.

Regeln:

- Fragen und Antworten sind bei A1 und A2 auf Deutsch, bei B1 und B2 auf Französisch. Aufgabenstellungen (`task`, `intro`) immer auf Deutsch, bei B1 und B2 darf der Schreibanlass selbst (z. B. die Mail, auf die man antwortet) französisch zitiert werden.
- Schwierigkeit, Wortschatz und Grammatik passen genau zum Niveau (A1: Präsens, einfache Sätze; A2: dazu Vergangenheit und Zukunft; B1: zusammenhängende Texte, Meinung, Bedingungssätze; B2: Argumentation, abstrakte Themen, Nuancen).
- Die richtige Antwort ist eindeutig aus dem Text belegbar, steht nicht immer an derselben Stelle, und die falschen Antworten sind plausibel.
- Alles Französische fehlerfrei und natürlich, französische Typografie (Leerzeichen vor `?`, `!`, `:`, `;`).
- `title`: „Probeprüfung A1“ usw.

Prüfen mit `npx tsx tools/validate.ts content/exams/exam-<niveau>.json`, bis „in Ordnung“ erscheint. Fasse am Ende kurz zusammen: Aufbau je Prüfung (Zahl der Aufnahmen, Texte, Fragen) und offene Zweifel.
