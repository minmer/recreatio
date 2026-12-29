# Orbis: Abschlussbericht

## Was sich für dich ändert

Im Menü steht jetzt **Cogita** mit fünf Teilen: Bibliotheca, Lexicon, Orbis, Scriptorium, Cantorium. Unter dem Lexicon stehen die „früheren Welten“. Alle alten Adressen führen an denselben Ort wie bisher.

**Orbis** ist neu: Welten mit Regionen und Türmen auf einer Karte. Ein Turm wird erobert, indem man genug seiner Fragengruppen zeigt. Man kann über den Turm selbst lernen, in der Arena durch eine ganze Region gehen oder ein großes Ziel wählen und sich den Weg dorthin zeigen lassen. Was verblasst, meldet sich zur Wiederholung. Eine Welt kann auf einer anderen liegen und ihr etwas hinzufügen, ohne sie zu ändern.

## Was je Teil gebaut wurde

| Teil | Was und warum |
|---|---|
| Kern | Neu gebaut: Regeln für Wissen, Verblassen, Abdeckung, Eroberung und Lernbaum. Die alte Rechnung war an die alten Welten gebunden. |
| Speicher und Schichten | Neu: Inhalte in versiegelten Stücken, damit große Welten schnell öffnen. Der Dienst sieht weiterhin nur Verschlüsseltes. |
| Import | Eine Seite für alles (`#/workspace/import`), mit Vorschau vor dem Speichern. Die anderen Formate gehen von dort an ihre gewohnten Orte. |
| Lexicon | Erweitert: fertige Arten (Begriff, Person, Ort, Ereignis, Gedanke), mehrere Sprachen in einem Eintrag, ein Lexicon auf einem anderen. Bestehende Sammlungen bleiben, wie sie sind. |
| Verbindungen | Neu: Vor dem Löschen sagt die App, was darauf aufbaut. |
| Prüfprotokoll | Neu: wer was geprüft hat, Mensch oder KI. Eine KI darf nur hineinschreiben, wenn du es für diese Verbindung erlaubst. |
| Übernahme | Neu: „In Orbis übernehmen …“ im Menü einer früheren Welt. Erst ein Probelauf mit Bericht, dann der echte Schritt, danach auch rückgängig zu machen. Die alte Welt wird nie verändert. |

**Nebenbei behoben:** Der Dienst schrieb Inhalte von KI-Anfragen in seine Protokolldatei; das tut er nicht mehr. Zwei offene Tabs ohne Konto verlieren keine Antworten mehr. Ein voller Speicher im Browser gilt nicht mehr als gespeichert.

## Bitte bestätigen

Aus dem Auftrag, gebaut wie beschrieben: Liturgie bleibt in der Bibliotheca · ein Turm liegt in genau einer Region · Kernfolien gibt es nur einmal · nach einer halb richtigen Antwort wird erst gekappt, dann gerechnet · die Form der Vergessenskurve mit neun Zahlen je Gruppe · volle Gruppen gelten in der Arena als richtig · ein Turm fällt erst, wenn alles unter 10 Prozent liegt · Siege bleiben, auch wenn der Autor Anteile ändert · die Darstellung des Lernbaums · eine Wiederholung nach etwa einer halben Stunde · Wissen wird je Welt getrennt gerechnet · Türme der Basis behalten ihren Platz · die Richtung neuer Verweise · das Protokoll je Bereich, mit ausdrücklicher Erlaubnis.

Von mir entschieden (Begründung in [DECISIONS.md](DECISIONS.md)):

- Neue Adressen kommen zu den alten hinzu; Namen in den drei Sprachen (D2, D7).
- Wer eine ganze Schicht löscht, löscht auch die Antworten darauf (D19).
- Wie halb richtige Antworten und sehr kleine Anteile zählen (D20, D24, D26, D72).
- Wo die Arena beginnt und wie sie steigt; was im Baum als gezeigt gilt (D27, D29).
- Jede Frage prüft mindestens eine Gruppe ihres eigenen Turms (D40).
- Baut die Basis dort, wo eine obere Welt schon steht, rückt nur die obere zur Seite (D44).
- Reservierungen im Prüfprotokoll laufen nach 48 Stunden ab (D62).
- Ändert sich die Basis, rechnen die Geräte der Lernenden neu, bis der Autor nachgesehen hat (D74, D75).
- Nach einer zurückgespielten Sicherung fragt Orbis einmal, welcher Stand gilt (D84).

## Gut zu wissen

- Ein Turm, der nur ein einziges Mal erobert wurde, fällt ohne Wiederholung schon nach etwa 28 Stunden. Das folgt aus der Formel im Auftrag. Wenn dir das zu streng ist, sag es: Es ist eine Zahl.
- Nach einer zurückgespielten Sicherung soll zuerst der Autor mit dem neuesten Stand die Welt öffnen. Sonst können Nummern doppelt vergeben werden.
- Verlässt jemand einen Bereich, bleiben alte Schnappschüsse für KI-Verbindungen mit dem alten Schlüssel lesbar, bis sie neu gemacht werden.

## Gemessen

Auf einem schnellen Notebook, Welt mit 100.000 Türmen: erstes Bild etwa 2 Sekunden, eine Antwort etwa 1 Millisekunde, Import einer Region etwa 3,5 Sekunden, Speicher etwa 530 MB. **Kein Handy wurde geprüft.** Bei einer so großen Welt wird ein Handy wahrscheinlich an seine Grenze kommen; übliche Welten mit einigen hundert Türmen sind weit davon entfernt.

## Unfertig oder nicht geprüft

- Kein echtes Handy, kein Firefox von Hand.
- Orbis meldet fällige Wiederholungen nur in Orbis selbst, nicht in der Glocke und nicht als Mitteilung.
- Geschichten, Labore und Unterrichtsstunden früherer Welten kommen bei der Übernahme nicht mit; der Bericht nennt sie.
- Schon vor dem Umbau scheiterten einige Prüfungen (siehe [STATUS.md](STATUS.md)); sie scheitern noch, aber keine neue.

## Deine Schritte

1. Migrationen 0167 und 0168: hast du schon ausgeführt.
2. Dienst und Website: veröffentliche ich nach diesem Bericht; der Stand steht in [STATUS.md](STATUS.md).
3. Auf dem Server einmal die alten Protokolldateien des Dienstes löschen, weil darin noch Inhalte von KI-Anfragen stehen können.
4. App: `deploy.bat app`, wenn du die neue Fassung auf den Handys haben willst.
