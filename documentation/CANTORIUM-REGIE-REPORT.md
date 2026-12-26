# Die Regie im Cantorium: Bericht (26.12.2026)

Das Cantorium arbeitet jetzt mit dir wie ein Aufnahmeleiter. Sobald eine Stimme gesungen ist, öffnet sich zuerst die
**Regie**. Sie beantwortet eine Frage: Was kommt als Nächstes? Der Editor bleibt für die Feinarbeit, eine Taste entfernt.
Wie alles gebaut ist, steht in [CANTORIUM.md](CANTORIUM.md), Abschnitt „Control room“.

## Was gebaut ist

- **Die Karte.** Jede Phrase ist ein Feld mit ihren Worten und einem Zustand: gut, von dir gewählt, Frage offen, noch einmal
  singen, nicht aufgenommen. Darüber steht ein großer nächster Schritt mit den Minuten, die noch bleiben, gerechnet aus deinem
  eigenen Tempo. Je Abschnitt siehst du, ob genug gute Takes da sind.
- **Die Wahl zwischen Takes.** Jede Phrase hat zwei Werte: wie gesungen und nach kleiner Korrektur, abzüglich deren Preis. Eine
  sauber gesungene, etwas zu tiefe Phrase gewinnt gegen eine übersteuerte. Der beste ganze Take ist die Grundlage, nur schwache
  Stellen werden ersetzt. Geschnitten wird in der Stille, vor Verschlusslauten, neben dem Atem oder im Zischlaut, nie im Ton.
- **Falsch zugeordnete Takes** werden genannt, nicht bewertet, und auf Wunsch neu zugeordnet.
- **Durchhören.** Leertaste spielt. Enter oder ein Tipp auf die große Fläche heißt „Hier stimmt etwas nicht“, B heißt „Schön,
  behalten“. Die Musik läuft weiter. Das Cantorium sucht rückwärts den Ton, den du gemeint hast, und lernt deine Reaktionszeit.
- **Markierungen.** Jede wird eine Karte: ein Satz zum Fehler, eine fertige Abhilfe zum Vergleichen, vier große Antworten. Liegt
  dort ein Schnitt oder eine Korrektur, wird zuerst das verdächtigt und das Original angeboten.
- **Vergleich.** Zwei Fassungen, nur 1 und 2 genannt, in zufälliger Folge, gleich laut, an derselben Stelle umschaltbar. Was sie
  waren, steht nach der Antwort da.
- **Noch einmal singen.** Eine Liste mit Grund und Rat, stimmschonend geordnet. Ein Druck, dann sind die Hände frei: Vorlauf,
  Aufnahme, kurzes Urteil, nächste Runde. Der beste Versuch wird einmal mit der alten Fassung verglichen und erst dann eingesetzt.
  Klingt die neue Aufnahme deutlich anders als die alte (Abstand, Raum, Klang), sagt es das nach der ersten Runde.
- **Lernen.** Deine Antworten verschieben die Gewichte der Wahl und die Stärke der Korrekturen. Es steht in Worten da und lässt
  sich vergessen. Was du entschieden hast, ändert sich dadurch nie.
- **Ein Rückgängig für alles**, auch über Karten hinweg (Strg+Z). Mittendrin aufhören kostet nichts.
- **Handy.** Karte, Durchhören, Markierungen und Fragen gehen mit einem Daumen. Markierungen vom Handy erscheinen am Computer.
- **Dein Assistent** liest jetzt auch die Regie: Zustand je Phrase, offene Fragen, deine Markierungen, die Liste zum Wiederholen
  und was entschieden ist. Weiterhin kein Ton.
- **Export.** Im Mix unter „Exportieren“: alle Takes einer Stimme und die gewählte Fassung als WAV-Dateien, die alle im selben
  Moment beginnen, für jedes andere Programm.

## Was nur einfach gelöst ist

- **Kein Schnitt im gehaltenen Vokal.** Wo es keine saubere Schnittstelle gibt, wird die ganze Phrase getauscht oder neu gesungen.
- **Eine einzelne Phrase lässt sich nicht zeitlich verschieben**, nur ein ganzer Take. Sitzt eine Phrase falsch, kommt sie aus
  einem anderen Take.
- **Der Klangvergleich** nimmt vier Merkmale, die schon gemessen sind (Pegel, Raum, Helligkeit, Zischlaute), kein volles Spektrum.
- **Tiefere Tonart und nur der Rhythmus** sind ein Rat mit einem Link zum Üben, kein eigener Ablauf.
- **Ein fast einen Halbton falscher Ton** wird keinem Notenkopf zugeordnet. Das Cantorium sagt dann „nicht zu erkennen“, weil es
  nicht weiß, ob der Ton fehlt oder falsch ist.
- **Die Aufgabe „korrigierte Fassung nie schlechter als der Take“** war nicht als erledigt vermerkt. Hier ist sie nicht
  nachgebaut: Die Regie korrigiert von selbst nur Tonhöhe (bis 35 Cent) und Pegel (bis 3 dB), nie die Zeit.

## Prüfungen

@@CHECKS@@

Geprüft ist alles mit künstlichen Stimmen. **Mit deinen echten Aufnahmen und auf einem echten Handy ist es noch nicht erprobt.**
Die Schwellen (Reaktionszeit, 400 ms, Grenzen der Fragen) stehen an einer Stelle: `frontend/src/app/cantorium/dsp/regie/constants.ts`.

## Entscheidungen ohne dich

1. Zusammengestellt wird erst auf deinen Druck, nicht von selbst. Nichts ändert den Klang, ohne dass du es auslöst.
2. Eine Antwort legt ihre Phrase fest, auch „kein Unterschied“, und ändert sonst nichts.
3. Höchstens vier Fragen zu Korrekturen je Stimme. Sonst käme bei jeder Phrase dieselbe Geschmacksfrage.
4. Eine Korrektur gilt als teurer als ein sauber eingesetzter anderer Take.
5. Gelernt wird in ein einziges Profil je Studio, weil du alle Stimmen selbst singst.
6. Neue Takes aus „Noch einmal singen“ ersetzen nie von selbst etwas.
7. Der Verlauf von „Rückgängig“ ist nicht im Export.
8. Je Phase ein Commit, wie im Auftrag. Nichts ist gepusht, `docs/` ist nicht gebaut.

Die volle Begründung steht in CANTORIUM.md, Entscheidungen 50 bis 58.

## Die ersten 20 Minuten mit „Witaj, pokarmie“

Die Regie ist erst nach dem nächsten Build auf der Seite. Öffne die Sitzung dann am Computer, mit Kopfhörern.

1. **Minute 0 bis 2.** Die Sitzung öffnet sich in der Regie. Wähle den Sopran und warte, bis die Takes angehört sind. Steht oben,
   ein Take liege an der falschen Stelle, drücke „Neu zuordnen“. Dann der große Knopf: zusammenstellen lassen.
2. **Minute 2 bis 3.** Sieh die Karte an. Die Farben zeigen, wo Fragen offen sind und was neu gesungen werden soll. Tippe ein Feld
   an, wenn du es gleich hören willst.
3. **Minute 3 bis 7.** „Durchhören“. Leertaste zum Starten, Enter, wenn dich etwas stört, B, wenn etwas schön ist. Nicht anhalten.
4. **Minute 7 bis 11.** Die Karten zu deinen Markierungen. A ist, wie es jetzt klingt, B mit der Abhilfe. 1 übernimmt, 2 zeigt eine
   andere, 3 setzt die Stelle auf die Liste, 4 lässt sie. Traf die Karte den falschen Ton, nimm die Pfeiltasten.
5. **Minute 11 bis 15.** Die Fragen. Höre 1 und 2, antworte ohne langes Überlegen. 0 heißt kein Unterschied. Wird es zu viel, drücke
   „Entscheide den Rest selbst“.
6. **Minute 15 bis 20.** „Noch einmal singen“. Prüfe vorher Mikrofon und Kopfhörer. Eine Stelle, drei Runden, dann der Vergleich.
   Mit zwei oder drei Stellen bist du durch.

Danach steht oben „Fertig, zur Mischung“. Kommt dir ein Schritt falsch vor, hilft „Rückgängig“ oben rechts, Schritt für Schritt.
