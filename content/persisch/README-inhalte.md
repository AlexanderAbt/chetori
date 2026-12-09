# Richtlinien für Lektionsinhalte

Ziel: **gesprochenes Teheraner Alltagspersisch**, Niveau A1 → A2, für deutschsprachige Lernende.
Angezeigt wird **nur die Umschrift** (`t`) und Deutsch. Die persische Schrift (`fa`) dient
ausschließlich der Sprachausgabe (ElevenLabs v3) und wird nie angezeigt.

## Format einer Lektion

```js
{
  id: 'l23', unit: 'u03',
  title: 'Gorosname!',            // kurzer persischer Titel in Umschrift (ein typischer Satz der Lektion)
  subtitle: 'Hunger und Durst',   // deutsch, 2–4 Wörter
  intro: 'Situation in 1–2 Sätzen, Du-Form, konkret und alltagsnah.',
  words: [ { t, fa, de, note?, formal?, fnote? }, ... ],      // 8–10 neue Wörter/Ausdrücke
  sentences: [ { t, fa, de, gap, note?, formal?, fnote? } ],   // 6–8 Sätze
  tips: [ { after: 'words' | <Satznummer 1-basiert>, title, text } ],  // 2 kurze Tipps
  dialog: {
    title: 'Im Restaurant', voices: { A: 'f', B: 'm' }, names: { A: 'Kellnerin', B: 'Du' }, learner: 'B',
    lines: [ { s: 'A', t, fa, de, note? }, ... ],               // A1: 6–8 Zeilen, A2: 8–12 Zeilen
  },
}
```

- `gap`: genau ein Wort, das **so** (gleiche Schreibung) als eigenes Token in `t` vorkommt; es wird im Lückentext abgefragt. Wähle das lehrreichste Wort (meist das neue Wort / die Verbform).
- `note`: max. 1 Satz, nur wenn hilfreich (wörtliche Bedeutung, Aufbau, Nutzung).
- `formal` + `fnote`: **nur** wenn sich die Schrift-/förmliche Sprache vom Gesprochenen unterscheidet. `formal` ist die förmliche Variante in Umschrift, `fnote` erklärt in einem kurzen Satz den Unterschied. Nicht übertreiben – nur echte, lehrreiche Unterschiede.
- `tips`: Grammatik nur nebenbei, auf Deutsch, 1–3 Sätze, mit Beispielen in Umschrift. Kulturtipps erwünscht (Ta’ârof, Alltag in Iran). Kein Fachjargon ohne Erklärung.
- Dialog: realistische Szene, natürlicher Ton. Die Lerner-Rolle (`learner`) braucht mindestens 3 Zeilen. Abwechselnd weibliche/männliche Stimmen (`voices`). `names` deutsch (z. B. „Verkäuferin“, „Du“, „Maryam“). Wörter, die (noch) nicht gelernt wurden, sind im Dialog ok, wenn sie selten sind und die deutsche Übersetzung sie klar macht.
- Sätze und Dialog sollen **nur bekannte Wörter** nutzen: aus früheren Lektionen (siehe `content/syllabus.md` und bestehende Dateien) plus die neuen Wörter der Lektion.
- Wörter innerhalb einer Lektion: jedes `t` nur einmal (Wörter und Sätze haben eigene Listen). Keine Bilder, keine Emojis.

## Umschrift (`t`)

| Laut | Schreibung | Beispiel |
| --- | --- | --- |
| langes, dunkles a (آ) | `â` | âb, salâm |
| kurzes a | `a` | bad, haft |
| e, o, i, u | `e o i u` | merci, do, chi, dur |
| Diphthong | `ey`, `ow` | kheyli, dowr |
| خ | `kh` | khub |
| ق / غ | `gh` | ghahve, ghazâ |
| ش, چ, ژ | `sh`, `ch`, `zh` | shab, chây, zhâpon |
| ج | `j` | jâ |
| ی (Konsonant) | `y` | yavâsh |
| Glottalstopp (ع/ء) | `’` (U+2019) | sâ’at, ta’ârof, ba’d |
| Ezâfe | `-e` / nach Vokal `-ye` | sobh-e shomâ, khune-ye man |
| „und“ angehängt | `-o` | khâhar-o barâdar |
| Objektmarker râ (gesprochen) | `-o` nach Konsonant, `-ro` nach Vokal | film-o didam, khune-ro |

- Kleinschreibung, Eigennamen groß (Tehrun, Shirin, Âlmân). Satzzeichen wie im Deutschen (`?` `!` `.` `,`).
- Immer die **gesprochene** Form: mikhâm (nicht mikhâham), miram, migam, midam, mitunam, miyâd, bâshe, nemidunam, khune, nun, tehrun, un, inja→injâ, chetori, -in statt -id, -e statt ast, ye statt yek, tu statt dar, barâ statt barâye, ham statt niz, vali statt ammâ (beides ok), bâhât/behet/azash usw.

## Persische Schrift (`fa`) – nur für die Sprachausgabe

- In **umgangssprachlicher Schreibung**, so wie Iraner informell tippen, damit die Stimme die gesprochene Form spricht: `می‌خوام`, `نمی‌دونم`, `خونه`, `اون`, `چطوری؟`, `می‌گم`, `میاد`, `بریم`, `گرونه`, `کجاست؟`, `خوبه`, `کتابا` (Plural -â), `فیلمو دیدم` (Objekt-o), `خواهر و برادر` (für khâhar-o barâdar).
- Mehrdeutige Kurzwörter mit Vokalzeichen eindeutig machen: neun = `نُه` (sonst „na“), zehn = `دَه`, wann = `کِی` (sonst „ki“).
- Zahlen ausschreiben (`سه تا`), nie Ziffern. Halbabstand (ZWNJ, U+200C) bei می‌/‌ها/‌ام wie üblich.
- Gleiche Zeile im Dialog und als Satz → identischen `fa`-Text verwenden.
- Satzzeichen persisch (`،` `؟`) oder `!` `.`.

## Didaktik je Lektion (Babbel-Prinzip)

1. Neue Wörter (vorgesprochen, nachsprechen) → Abfrage → Zuordnen
2. Sätze, die die Wörter im Kontext zeigen; Grammatik steckt in den Sätzen und wird in 1–2 Tipps erklärt
3. Abschlussdialog in einer realistischen Szene, der Wörter und Sätze der Lektion wieder aufgreift
4. Jede 10. Lektion einer Einheit ist ein **Gesamtdialog**: wenige neue Wörter (4–6), Sätze, die die Einheit wiederholen, und ein längerer Dialog (10–14 Zeilen).

Prüfen: `npm run content:fa -- --file content/persisch/lessons/u05.js`
