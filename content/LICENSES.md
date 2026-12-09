# Quellen und Lizenzen der Inhalte

Polly ist nur für die private Nutzung gedacht. Vor jeder Weitergabe oder Veröffentlichung müssen
die Lizenzen unten geprüft werden; FLELex schließt kommerzielle Nutzung aus.

| Quelle | Wofür | Lizenz (laut Anbieter) |
| --- | --- | --- |
| **Lexique 3.83** (lexique.org; New, Pallier, Brysbaert, Ferrand) | Grundformen und Formen-Tabelle (mangeons → manger), Geschlecht, Lautschrift, Häufigkeit aus Untertiteln | CC BY-SA 4.0 |
| **FLELex** (CEFRLex, CENTAL, UCLouvain; François, Gala, Watrin, Fairon) | Niveau der Wörter (A1 bis B2), Häufigkeit je Niveau für „Du verstehst X % eines typischen Textes“ | CC BY-NC-SA 4.0 |

Die Rohdaten werden mit `npm run content:import` heruntergeladen und liegen nicht im Repository
(`data/raw/`). Eingecheckt ist nur das daraus abgeleitete Inhaltspaket in `content/`.

Alles Übrige im Inhaltspaket (deutsche Übersetzungen, Beispielsätze, Grammatik-Einheiten und
Übungen, Regel-Karten, Texte und Dialoge, Laut-Training, Sprech- und Schreibaufgaben,
Probeprüfungen) wurde für Polly geschrieben. Die Probeprüfungen folgen dem Aufbau des DELF,
enthalten aber keine Originalaufgaben.

Die Links zu echten Inhalten (Podcasts, Nachrichten) in `content/speakwrite.json` verweisen nur
auf die Seiten der Anbieter; Polly speichert davon nichts.
