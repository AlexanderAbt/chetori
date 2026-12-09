# Entscheidungen und Annahmen

Eine Zeile pro Entscheidung. Alles hier ist für die Revision gedacht: Wo das Konzept offen war,
steht ein Standardwert, der sich an einer Stelle ändern lässt.

## Plattform und Aufbau

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Technik | Expo (React Native, TypeScript): iPhone-App und Web-App aus einer Codebasis | iPhone ist das Hauptziel, die Web-App läuft auf dem Mac und für lange Schreibaufgaben am Laptop |
| Android | nicht gebaut | nicht gebraucht; die Codebasis schließt es nicht aus |
| Speicher | lokal zuerst: SQLite auf dem iPhone, IndexedDB im Browser | läuft offline (Zug); `src/data/` |
| Zwei Personen | Profile auf dem Gerät, jedes mit eigenem Lernstand; mit Server je Person ein Konto | getrennte Lernstände laut Konzept |
| Abgleich | eigener kleiner Server auf dem Mac (`server/`, Hono + SQLite) statt Supabase | kostenlos, sofort testbar, keine Anmeldung nötig. Die App spricht nur vier HTTP-Routen an; ein Wechsel zu Supabase tauscht `src/services/sync.ts` und `server/` |
| Konflikte | je Dokument gewinnt der spätere Stand (Uhr des Geräts); Löschungen bleiben als Markierung | einfach und für zwei Geräte pro Person ausreichend. Geht eine Geräte-Uhr falsch, kann ein älterer Stand gewinnen |
| Lernzeit auf zwei Geräten | Tagesprotokolle je Gerät, beim Lesen zusammengezählt | sonst überschriebe das Handy die Minuten vom Laptop |
| Partner-Ansicht | Der Server speichert je Konto nur eine Übersicht (Serie, Zahlen, Niveau). Karten und Fehler des anderen sind nicht abrufbar | „Serie und Fortschritt, keine Fehler“ |
| Anmeldung | ein Schlüssel je Konto, als Verbindungscode in die App kopiert | zwei Nutzer, kein Passwort-Verfahren nötig |
| Laden beim Start | der ganze Lernstand eines Profils wird beim Start in den Speicher geladen | einfach und schnell genug: im Browser etwa 1,3 s mit 100 Lerntagen (27.000 Einträge). Wird es nach vielen Monaten spürbar, lässt sich der Verlauf der Abfragen nachladen |
| Entwickler-Menü | Demo-Stand und Datum-Verschieben sind für abgeglichene Profile gesperrt; ein Profil mit Demo-Stand lässt sich nicht verbinden | sonst landete ein Test-Lernstand auf dem Server und allen Geräten |
| Aussehen | ruhig und klar: heller, neutraler Grund mit weißen Flächen ohne Rand und ohne Schatten, **eine** Markenfarbe für die Hauptaktion und eine Zweitfarbe für kleine Akzente. Grün, Gelb und Rot nur für richtig, fast richtig und falsch (bei den Bewertungen als kleiner Punkt). Die Stapel haben keine eigenen Farben mehr. Flache Knöpfe. Im Profil stehen sechs Farbwelten zur Wahl (Standard: Orange & Blau) und fünf Schriften (Standard: Figtree, liegt der App bei) | Rückmeldung vom 6.12.2026 auf die erste, bunte Fassung (zu viele Farben, zu viel Blau, Unterkanten an Knöpfen und Karten, runde Schrift). Alle Farben stehen in `src/ui/theme.ts`, die Schriften in `src/ui/fonts.ts` |
| Logo | ein P, das zugleich der Papagei ist, aus wenigen geometrischen Formen (Rechteck, Halbkreis, Viertelkreise, Kreis). Als Wortmarke ist es der Anfangsbuchstabe von „Polly“; „olly“ ist aus denselben Formen gebaut. Das App-Icon zeigt es weiß auf der Markenfarbe | `src/ui/Logo.tsx`. Ersetzt den gezeichneten Papagei der ersten Fassung (zu rund, zu viele Details) |
| Laptop und Tablet | ab 760 px eine Seitenleiste links statt der Leiste unten (bis 1100 px nur Symbole), ab 1100 px stehen Inhalte nebeneinander. Die Lernsitzung läuft im Vollbild | `src/ui/layout.ts`, `src/features/shell/Sidebar.tsx`. Heute, Vokabeln und die Lernsitzung nutzen die Breite schon, die übrigen Seiten folgen |
| Tagesgrenze | Ein Lerntag wechselt um 4 Uhr morgens | späte Lerneinheiten zählen zum richtigen Tag; `src/core/time.ts` |

## Zwei Sprachen: Persisch (aus Chetori) und Französisch

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Zusammenführung | Chetori (bisher eine PWA aus HTML und JavaScript) ist in diese Codebasis umgezogen und neu in React Native gebaut; Inhalte, Übungsabfolge, Wiederholung und Abgleich sind unverändert übernommen | eine App, ein Design für beide Sprachen. Die alte PWA liegt in der Git-Geschichte |
| Startseite | `/` fragt nach der Sprache und zeigt je Sprache Fälliges, Serie und Fortschritt. Die zuletzt genutzte Sprache trägt die Hauptaktion (`lang:last` im Gerätespeicher) | `src/features/start/` |
| Routen | Französisch wie bisher, nur „Heute“ liegt jetzt unter `/heute`. Persisch unter `/persisch` mit eigenen Tabs (Lernen, Wiederholen, Aussprache, Einstellungen) | `app/persisch/`; welche Seite zu welcher Sprache gehört: `src/features/start/language.ts` |
| Wechseln | Weltkugel oben rechts (Handy) bzw. „… · wechseln“ in der Seitenleiste führt zur Startseite. Profil und Entwickler-Menü gehören zu beiden Sprachen | `LanguageButton.tsx`, `Sidebar.tsx` |
| Design | Persisch nutzt das Design-System von Polly (Farben, Schrift, Knöpfe, Karten, Fortschrittsbalken); Abläufe und Texte der Lektionen bleiben wie in Chetori | Bausteine in `src/features/persisch/parts.tsx` |
| Lernstand Persisch | je Profil im Gerätespeicher (`fa:progress:<Profil>`), getrennt vom Französisch-Lernstand. Einstellungen (Vorsprechen, Tempo, Karten pro Runde) je Gerät | `src/persisch/store.ts` |
| Abgleich Persisch | wie in Chetori über `progress.json` im privaten GitHub-Repo `chetori-fortschritt`, gleiches Format und gleiches Zusammenführen. So kommt der bisherige Stand mit einem Verbinden in die neue App. Der Zugangsschlüssel liegt je Profil auf dem Gerät | der Polly-Server bleibt für Französisch; ein Umzug des Persisch-Stands dorthin wäre möglich, war aber nicht gefragt. `src/persisch/sync.ts` |
| Aufnahmen | die ElevenLabs-Aufnahmen (1.339 MP3, Lektion 1–56) sind in die App gebündelt und laufen ohne Netz. Lektionen ohne Aufnahme zeigen „Audio folgt“ und lassen die Hörübungen weg | `audio/`, `src/persisch/audioFiles.ts` (erzeugt von `tools/persisch/audio-map.mjs`) |
| App-Name | bleibt „Polly“ mit der Kennung `de.alexanderabt.polly` | Annahme. Ein Build ersetzt die bisherige Polly-App auf dem iPhone; ihr Lernstand bleibt (gleiche Kennung). Name und Kennung stehen in `app.json` |
| Inhalte | nichts hinzugefügt oder entfernt, in keiner der beiden Sprachen | Vorgabe |

## Vokabeln

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Neue Wörter pro Tag | 20, im Profil einstellbar (5 bis 50), mit Vorschau der Wiederholungslast | Vorschlag des Konzepts |
| Zwei Stapel | Jedes Wort hat eine Karteikarte (französisch sehen, umdrehen, selbst bewerten) und eine Eintipp-Karte (deutsch sehen, französisch tippen). Beide haben ihren eigenen Zeitplan und kommen nie am selben Tag | Entscheidung vom 6.12.2026. Wer ein Wort erkennt, aber nicht schreiben kann, wiederholt nur das Eintippen öfter; `src/core/vocab/machine.ts` |
| Neues Wort | erscheint sofort als Karteikarte mit allen vier Bewertungen, ohne Zwischenbildschirm. Unter jedem Knopf steht, wann die Karte wiederkommt | die Einführung der ersten Fassung (nur „Weiter“ / „Kenn ich schon“) war verwirrend |
| Lernschritte am ersten Tag | in Minuten, wie bei Anki: Nochmal 1 Min. (von vorn), Schwer 6 Min. (derselbe Schritt), Gut 10 Min. (zweiter Schritt, dann Deutsch → Französisch im Kopf), danach gelernt. Einfach: sofort gelernt, mit dem langen Abstand von FSRS (etwa 16 Tage). Ist sonst nichts mehr zu tun, kommen wartende Karten früher | Rückmeldung vom 6.12.2026: „Es ist ja eigentlich immer Minuten bei Anki“. Vorher zählte die App in Karten. `STEP_MINUTES` in `src/core/vocab/machine.ts` |
| Nach dem Lernen | Die Karteikarte beginnt ihre Langzeitphase mit „Gut“ (etwa 3 Tage) oder „Einfach“ (etwa 16 Tage). Das erste Eintippen folgt am nächsten Tag | |
| Falsch getippt | Lösung sehen, in derselben Sitzung nach 1 Minute und nach 10 Minuten noch einmal tippen. Die Karteikarte bleibt unberührt | früher warf ein falscher Test beide Richtungen zurück |
| „Kenn ich schon“ | **ohne Prüfung**: Das Wort gilt als bekannt, beide Stapel melden sich in etwa zwei Wochen. Wählbar auf Vorder- und Rückseite, solange die Karteikarte ihre ersten Lernschritte nicht geschafft hat (auch bei Wörtern, die an einem früheren Tag begonnen wurden). Zählt zum Tageswert der neuen Wörter | **Abweichung vom Konzept** (dort: sofort eintippen), Entscheidung vom 6.12.2026: Das Wort war gerade zu sehen, Eintippen wäre Abschreiben. Im Schnelldurchlauf bleibt das Eintippen, dort sieht man das Wort vorher nicht |
| FSRS | `ts-fsrs` 6 mit den FSRS-5-Standardwerten, Zielwert 90 %, ganze Tage | ergibt als erste Abstände 2 / 3 / 16 Tage (Schwer / Gut / Einfach), wie im Konzept beschrieben |
| FSRS-Anpassung | ab 400 Langzeit-Abfragen im Profil auslösbar; angepasst werden 11 der 19 Parameter mit schwacher Bindung an die Standardwerte | eigener Rechenkern (`src/core/fsrs-fit.ts`), läuft auf dem Gerät. Bestehende Fälligkeiten bleiben, neue Abstände gelten ab der nächsten Abfrage |
| Akzente | fehlender Akzent = „Schwer“; Schalter „streng“ macht daraus „Nochmal“ | Tabelle im Konzept |
| Geschwisterkarten | Karteikarte und Eintippen eines Worts nie am selben Tag | Konzept |
| „bekannt“ | Die Karteikarte hat ihre Lernschritte geschafft und steht nicht gerade wieder darin | Definition des Konzepts (gelernt, einmal richtig abgerufen, zuletzt nicht falsch); Grundlage für Freischaltung und Abdeckung. Ob das Wort schon richtig getippt wurde, spielt fürs Verstehen keine Rolle |
| „sicher“ | beide Richtungen in der Langzeitphase, Gedächtnis-Stabilität von mindestens 21 Tagen | für die Anzeige; `SECURE_DAYS` in `src/core/vocab/stats.ts` |
| Strukturwörter | Artikel, Pronomen, Eigennamen sind keine Karten und zählen als bekannt | sonst erreicht kein Text 95 % |
| Eigene Listen üben | ändert den Zeitplan nicht (außer offenen Lernschritten) | „gezielt üben, ohne den Plan zu verändern“ |

## Grammatik, Hören und Lesen

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Umfang | A1 und A2 vollständig (22 Einheiten), B1 und B2 als Regel-Karten im Nachschlagewerk | B1/B2-Einheiten braucht ihr erst in Monaten; das Format darf sich vorher noch ändern |
| Freischaltung | Übung nur aus bekannten Wörtern; fehlende Wörter mit Knopf „genau diese lernen“ | Konzept |
| Abdeckung | Text wird ab 95 % bekannter Wörter angeboten, 98 % gilt als ideal | Konzept |
| „Du verstehst X %“ | Anteil der bekannten Wörter an Lehrbuch-Texten des Niveaus (FLELex-Häufigkeiten); höheres Niveau nie über dem darunter | `src/core/motivation/progress.ts` |
| Vorlesen | Stimme des Geräts (iOS-Sprachausgabe bzw. Browser), Tempo 0,75× und 1× | keine Kosten; fertige Aufnahmen wären ein Zusatz |

## Sprechen, Schreiben, KI

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| KI | läuft nur über den Server und ist **aus**, solange `POLLY_AI` nicht gesetzt ist | nichts darf ungefragt Geld kosten |
| Ohne KI | Musterlösung zum Selbstvergleich, vorbereitete Gesprächsverläufe, Checklisten | jede Funktion ist ohne KI benutzbar |
| Modell | wahlweise Claude (kostet), ein lokales Modell über Ollama (kostenlos) oder eine Schein-KI für Tests | `server/config.ts` |
| Prüfung der KI-Ausgaben | jede Antwort gegen ein Schema geprüft, bei Fehlern bis zu zweimal neu angefordert, danach Verzicht | Hinweis im Konzept |
| Tagesgrenze KI | 300 Aufrufe pro Konto und Tag | Schutz vor Schleifen; `POLLY_AI_DAILY` |
| Gespräche | abwechselnd (tippen oder sprechen), kein Echtzeit-Sprachmodell | Wahl laut Konzept offen, ohne Kosten nicht testbar |
| Spracherkennung | die des Geräts (iOS), Tippen ist immer möglich | kostenlos |
| Aussprache | Vergleich des Erkannten mit dem Soll-Satz, Wort für Wort; keine Laut-Bewertung | Azure-Bewertung kostet und braucht ein Konto |

## Motivation

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Tagesziel | fällige Karten erledigt oder 5 Minuten gelernt | Konzept |
| Serie | zwei Puffertage pro Woche; ein verpasster Tag friert ein statt zu löschen | Konzept |
| Tagesvorschlag | Wiederholungen → neue Wörter → nächster Schritt der Einheit → ein passender Text → Sprechen (gerade Tage) oder Schreiben (ungerade) | Reihenfolge des Konzepts; `src/core/motivation/plan.ts` |
| Freischaltung Sprechen | Aussprache ab 30, Mini-Dialoge und Schreiben ab 150 bekannten Wörtern | Annahme; Konstanten in `plan.ts` |
| Wochenziel | 10 Stunden zusammen, im Profil einstellbar | Annahme |
| Wochen-Challenge | vorhanden, standardmäßig aus | „optional und abschaltbar“ |
| Erinnerung | eine Mitteilung am Tag zur gewählten Zeit, nur in der iPhone-App | im Browser nicht zuverlässig |
| Punkte | nur für Lernarbeit nach Plan: fällige Karte 1, neues Wort 3, Tagesziel 10 (Lektionen, Texte und Aufgaben kommen mit der Liga dazu). Nichts fürs Öffnen, nichts für Lernschritte oder Extra-Üben. **Zu sehen sind Punkte erst mit der Liga**: Ohne sie versteht niemand, wofür sie stehen | Grundlage der geplanten Wochen-Liga mit Freunden; `src/core/motivation/points.ts` |
| Liga mit Freunden | geplant: Wochen-Rangliste per Einladung, mit Neustart jede Woche | **Abweichung vom Konzept** (dort: keine Rangliste), Entscheidung vom 6.12.2026 |
| Nicht drin | Shop, Leben, Punkte fürs Öffnen, Fremde in der Rangliste, Schuldgefühl-Nachrichten, Multiple Choice bei Vokabeln | Konzept |

## Inhalte

| Punkt | Entscheidung | Warum / wo ändern |
| --- | --- | --- |
| Wortliste | 2.086 Wörter, Reihenfolge nach FLELex-Niveau und Häufigkeit (Lexique) | Quellen in `content/LICENSES.md` |
| Erstellung | Inhalte in dieser Arbeitssitzung geschrieben und durch den Prüfer geschickt (`npm run content:validate`) | keine bezahlte KI-Pipeline |
| Beispielsätze | Für die ersten 300 Wörter gilt streng: nur Wörter, die in der Lernreihenfolge früher kommen (die ersten 21: aus den ersten 60), 3 bis 7 Wörter, Präsens, einfacher Hauptsatz. Für die übrigen wird nur gezählt (111 von 1.786 nutzen ein späteres Wort) | der Test `tests/content/examples.test.ts` prüft das bei jedem Lauf |
| Form im Beispiel | Weicht die Form im Satz von der Karte ab, steht sie erklärt daneben („ai · ich-Form von avoir“). Jedes Wort im Beispiel ist antippbar | die Karte lehrt den Infinitiv, der Satz braucht eine gebeugte Form; `tools/lib/examples.ts` |
| Lizenzen | nur private Nutzung | FLELex erlaubt keine kommerzielle Nutzung |
