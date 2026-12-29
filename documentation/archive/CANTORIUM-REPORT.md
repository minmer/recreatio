# Cantorium — Bericht über den Bau

25. Dezember 2026 · zum Auftrag „the Cantorium, a vocal recording studio as the fourth part of REcreatio“ · die technische
Beschreibung steht in [CANTORIUM.md](../CANTORIUM.md), der gemeinsame Notenkern in [MUSIC.md](../MUSIC.md).

## In Kürze

- **Das Cantorium ist gebaut**, als vierter Teil neben Bibliothek, Scriptorium und Cogita, mit allen sieben Phasen des
  Auftrags. Ein ganzer Durchgang in der echten App gegen eine lokale Testdatenbank — anmelden, Cantorium gründen, Sitzung aus MusicXML, zwei Takes mit einem Testmikrofon, Vorschläge, A/B, Mix, WAV-Export, neu laden, Tab mitten im Take schließen — besteht alle 38 Prüfungen; die Datenbank enthält nur Geheimtext.
- **Alles geschieht im Browser.** Aufnahme, Analyse, Korrektur, Mix und Export laufen auf deinem Computer; der Dienst speichert
  nur versiegelte Daten (Sammlungsart `studio`, eine pro Bereich). Keine Cloud-KI, kein Audiodienst, nichts von einem CDN.
- **Lizenzen:** nur permissiver Code (MIT, BSD, Apache-2.0, ISC, zlib); kein GPL, AGPL oder LGPL, kein Rubber Band. Neu ist
  nur `onnxruntime-web` (MIT). MP3, FLAC, Hall und Vocoder sind eigener Code. Nicht-kommerzielle Modelle sind optional, stehen
  alle in der Registry und lassen sich mit einem Schalter abstellen.
- **Gemessen:** 827 Zeilen im letzten vollen Lauf; 821 erfüllt oder nur gemessen, 6 bekannte Lücken, kein Fehler. Die nicht erreichten Ziele sind als „bekannte Lücke“ mit Grund vermerkt
  (`frontend/scripts/cantorium/gaps.json`): die Formanten bei hohen Stimmen (330 Hz) nach ±200 ct, eine Formantverschiebung um
  +2 Halbtöne, die beim „u“ etwas zu weit geht (16,6 % statt 12 ± 3 %), und die Bildrate des Editors beim Zoomen in der Testumgebung ohne echte Grafikkarte.
- **Nicht von mir committet.** Ich habe keine Phasen-Commits gemacht (Entscheidung 27); deine Commits haben den
  Arbeitsbaum zwischendurch mitgenommen, zuletzt um 17:40. Was danach kam — die Korrekturen von heute Abend und dieser
  Bericht — liegt unversioniert auf `main`.

## Was vor dem ersten Einsatz zu tun ist

1. **Migration 0160 und API.** Du hast auf der Live-Seite schon einen Take aufgenommen — die Sammlungsart `studio` ist also
   in der Datenbank und die API kennt sie. Ich habe die Migration nur auf einer lokalen Testdatenbank laufen lassen, nie gegen
   die Produktion. Die MCP-Zusammenfassung steckt in `backend/Api/Library/AiMcp.Studio.cs` (mit den Änderungen in
   `AiMcp.cs`, `AiMcpOverview.cs` und `AiAccess.Read.cs`, seit deinem Commit von 17:16 im Repository); ist die API seitdem
   nicht neu veröffentlicht, fehlt auf dem Server nur `get_cantorium_sessions`.
2. **Neu bauen.** Der Stand auf recreatio.pl ist der Build von 17:40. Darin sind schon der Menüeintrag „Cantorium“ und die
   deutschen Texte der Bearbeitung. Noch nicht darin (an den gebauten Dateien nachgesehen): die Layout-Korrektur
   (Spurzeilen, „Take gespeichert“, Transportleiste — der Fehler auf deinem Screenshot), Zahlen mit Dezimalkomma
   („−5,5 dBFS“ statt „-5.5“) und die Kalibrierungsliste. Ein neuer Build bringt außerdem den Abspielkopf nach einem Take,
   die Tonhöhe mit Modellen und „Aus Datei installieren“ für die Laufzeit-Dateien.
3. **Modelle (freiwillig).** Ohne Modelle läuft alles mit eigenem Code (pYIN, Rendern Stufe A/B, Spectral Gating,
   Silbenklassifikator). Die Dateien liegen schon auf deinem Laptop in `frontend/public/cantorium/models/` (nicht in git);
   auf der Seite „Über und Lizenzen“ → „Aus Datei installieren“ wählst du zuerst die sechs Dateien in `ort/`, dann
   `mms-fa/model_q4.onnx` (Liedtext, Option A) und nach Wunsch `deepfilternet3/`. Ein Build mit `CANTORIUM_MODELS=1`
   würde alle Dateien auf die Seite legen — GitHub nimmt aber keine Datei über 100 MB (`mms-fa`, `rmvpe`); also so nicht.

## Was gebaut ist, Phase für Phase

### Phase 1 — Notenkern, Speicher, Aufnahme, Kopfhörermix

Gebaut:
- **Gemeinsamer Notenkern** `frontend/src/app/music/score/` (für Cantorium und Bibliothek): MusicXML partwise und timewise, `.mxl`,
  Tempo- und Taktkarte, Silben, Dynamik, mehrere Stimmen je Part, Konzerttonhöhe, Leitstimmen-Synth, Klick, Referenzton,
  MIDI. Beschrieben in [MUSIC.md](../MUSIC.md). Kein Verovio.
- **Speicher:** Sammlungsart `studio` (Migration 0160), versiegelte Einträge für Sitzung, Spur, Take, Mix, Stimmprofil und
  Verlauf (Rückgängig), Audio als FLAC 24 Bit in versiegelten Dateien, Analysen als versiegelter Cache je Take.
- **Aufnahme-Engine:** AudioWorklet, Rohaufnahme als Float32 in Stücken alle ¼ s in OPFS (mit Journal und einem Web Lock je
  Take), danach FLAC und versiegelt; Wiederherstellung nach einem Absturz beim nächsten Öffnen. Latenzmessung (MLS und
  Sweep), Taktdrift, Pegel- und True-Peak-Anzeige, Raumton, Einzähler, Take-Bahnen.
- **Kopfhörermix aus den Noten:** Leitstimme je Notenstimme, schon aufgenommene Spuren, Klick, Referenzton vor dem Take; nach
  jedem Take prüft das Cantorium, ob der Kopfhörer ins Mikrofon übergesprochen hat (Bleed), und bietet auf Wunsch eine
  bereinigte Kopie an.
- **Geräteseite mit Assistent** und „Alles bereit?“ (Mikrofonfreigabe, Ein- und Ausgang, geschlossene Kopfhörer, Pegel,
  Latenz, Raumton).

Fehlt oder nur Ersatz:
- Die **Latenzmessung mit echtem Gerät** konnte ich nicht prüfen: das Testmikrofon hat keinen Rückweg vom Ausgang. Die
  Messung selbst ist mit simulierten Schleifen geprüft (±0,01 Sample).
- MusicXML: Wiederholungen, Sprünge, Artikulationen und weitere Strophen werden nicht gelesen; ZIP64 nicht.
- Ein Ringpuffer-Überlauf (nie beobachtet) wird gezählt, aber nicht mit Stille aufgefüllt.

### Phase 2 — Analyse und Editor-Ansicht

Gebaut:
- **Analyse in einem Worker** nach jedem Take: pYIN (eigener Code), Merkmale und Klassen je 5 ms (Vokal, Konsonant, Atem,
  Stille), Oktavreparatur mit den Noten als Vorwissen, Zuordnung der gesungenen Töne zu den Noten (Viterbi, DTW als
  Gegenprobe), Einsätze, Tonart, Vocal-Percussion-Schläge.
- **Zerlegung der Tonhöhenkurve** je Ton: Zentrum, Drift, Vibrato (Rate, Umfang), Ein- und Ausgang (Scoop, Overshoot, Fall),
  Feinanteil — die Grundlage jeder natürlichen Korrektur.
- **Silben:** beide Wege, wie verlangt. B (Vokal/Konsonant/Stille-Klassifikator) läuft immer; A (MMS-Aligner, CC-BY-NC) nur
  mit geladenem Modell und erlaubten NC-Modellen und wird gegen B geprüft: A verschiebt nie einen Ton, den B auf einen klaren
  Einsatz gesetzt hat; einen Widerspruch, den es nicht klären kann, markiert es zur Durchsicht.
- **Neuronale Tonhöhe (optional):** SwiftF0, FCPE, CREPE tiny, RMVPE laufen mit pYIN zusammen. Weil sie auf den
  Testtönen ungenauer sind als pYIN (bis 16–30 ct gegen 0,4 ct), entscheiden sie nur mit über stimmhaft/stumm und Oktave;
  den Wert gibt pYIN.
- **Editor-Ansicht** (Pianorolle) mit Notengeistern und Silben, Tonhöhenkurve nach Abweichung gefärbt, Wellenform,
  Take-Bahnen.

Fehlt oder nur Ersatz:
- Bei **kurzen Tönen** (unter 0,8 s), in denen das Vibrato erst einsetzt, liegt das gemessene Zentrum bis etwa 4 ct daneben;
  die ≤ 3-ct-Zeile gilt deshalb für stabile Töne.

### Phase 3 — Vorschläge, Makros, Stufe A, A/B

Gebaut:
- **Vorschläge je Ton** (Tonhöhe, Drift, Timing, Pegel, Ausklang, Silbe) und für Probleme (Zischlaute, Plosive, Übersteuerung,
  Atem, fehlender oder zusätzlicher Ton), mit Stärke „mild“/„deutlich“ und Schwellen aus der Wahrnehmungsforschung; alle
  einstellbar. Ein Stimmprofil je Sänger lernt Gewohnheiten (z. B. hohe gehaltene Töne zu tief).
- **Makros** wie bei Melodyne: Zentrum zu x %, Drift, Vibrato, Timing — immer nur als Vorschlag, nie erzwungen.
- **Rendern Stufe A** (TD-PSOLA, eigener Code) für die sofortige Vorschau; nur geänderte Töne werden gerechnet und mit kurzen
  Blenden in stimmlosen oder leisen Stellen eingesetzt; stimmlose Stellen werden nie verstimmt.
- **A/B** (Taste B): Original gegen korrigiert, sampelgenau umgeschaltet, auf Wunsch mit gleicher Lautheit.

Fehlt oder nur Ersatz:
- Ein **Fall am Tonende** wird als Blende um −9 dB vorgeschlagen, nicht als Tonhöhenänderung (Entscheidung 21).

### Phase 4 — Werkzeuge und Timing

Gebaut: Auswahl (Lasso), Tonhöhe (rastet auf die Note bis ±30 ct, sonst auf den Halbton; Alt frei), Drift, Vibrato,
Übergang, Timing, Teilen/Verbinden, Pegel, Formant, Bereich (Atem, Blende); Zeitkorrekturen als Warp; unbegrenztes
Rückgängig/Wiederholen, mit dem Take gespeichert; 24 Tastenkürzel (Taste ? zeigt sie); Loop, Scrubben, Solo/Stumm.

Fehlt oder nur Ersatz:
- **60 Bilder je Sekunde beim Zoomen** wurden in der Testumgebung (Edge ohne Grafikkarte, SwiftShader) nicht erreicht;
  Scrollen ja. Auf deinem Rechner mit echter Grafikkarte noch nicht gemessen.

### Phase 5 — Aufräumkette, Mix, Lautheit, Exporte, Veröffentlichen

Gebaut:
- **Kette je Spur**, jede Stufe abschaltbar und mit Mischregler: Hochpass nach Rolle, Declick/Plosive, Entrauschen aus dem
  Raumton (höchstens 10–12 dB), Atem leiser (−6 … −12 dB, nie entfernt), De-Esser, Leveling, EQ-Vorlagen, zwei Kompressoren,
  Sättigung, Hall- und Delay-Sends.
- **Summe:** Hall aus selbst erzeugten Impulsantworten, Delay, Glue-Kompressor, True-Peak-Limiter; Lautheit nach
  BS.1770-4 / EBU R128. **Demo** −14 LUFS / −1 dBTP, **Master** ohne Lautheitsnormalisierung.
- **A cappella:** Vocal Percussion (Kick/Snare/Hat erkannt, aufs Raster, Transienten, Kick-Verstärkung), Bass mit
  Suboktave.
- **Exporte:** Takes trocken oder bearbeitet als WAV/FLAC 24 Bit/48 kHz, Stems (ZIP), Mix als WAV, FLAC und MP3 (320 kbit/s,
  eigener Encoder), korrigierte Töne als MIDI, Abweichungsbericht als CSV und Druckansicht (PDF über den Browser).
- **In der Bibliothek veröffentlichen:** der Mix wird neu versiegelt als Aufnahme eines Notenwerks; aus der Bibliothek führt
  „Im Cantorium aufnehmen“ zurück. Sitzungen lassen sich als JSON/ZIP exportieren und importieren.

Fehlt oder nur Ersatz:
- MP3 nur mit langen Blöcken und ohne Bit-Reservoir (Vorechos bis etwa 12 ms möglich); für Demos reicht es.
- True Peak liest bei Inhalt bis Nyquist (synthetische Percussion) bis 0,6 dB zu niedrig.
- Das Entrauschungsmodell (DeepFilterNet3) schneidet bei manchen gehaltenen Vokalen zu tief; es ist darum aus, je Spur
  zuschaltbar und mit Vorschau.

### Phase 6 — Comping, Auto-Comp, Dopplungen, Ensemble-Intonation

Gebaut: Bewertung jeder Phrase je Take (Tonhöhe, Timing, Stabilität, Rauschen, Übersteuerung, Fehlendes), **Auto-Comp**,
Phrasen per Doppelklick tauschen, Grenzen ziehen, Blenden; **Dopplungen und Harmonien an die Führungsstimme anpassen**
(Enge, Enden, Konsonanten; bei Dopplungen auch die Tonhöhe); **Ensemble-Intonation** auf gehaltenen Akkorden zwischen
deinen gestapelten Stimmen (gleichstufig gegen den Akkord, auf Wunsch reine Intervalle), als Vorschläge.

### Phase 7 — Stufen B und C, WebGPU, Modelle, MCP, Üben

Gebaut:
- **Stufe B:** ein WORLD-artiger Vocoder in eigenem TypeScript (Spektralhülle, Aperiodizität, Synthese) für größere
  Verschiebungen und Formanten; Töne, die die Qualitätsprüfung von Stufe A nicht bestehen, gehen automatisch hierhin.
- **Stufe C:** PC-NSF-HiFiGAN über ONNX Runtime Web, nur mit WebGPU, NC-Gewichte, abschaltbar.
- **Modell-Registry** und Seite „Über das Cantorium: Modelle und Lizenzen“ mit Lizenz, Größe, Quelle, SHA-256 und
  Ersatz je Modell, Download mit Größe und Fortschritt, Größenbudget je Stufe, Schalter „Nicht-kommerzielle Modelle
  erlauben“.
- **MCP-Zusammenfassung** für deinen Assistenten: `get_cantorium_sessions` gibt je Sitzung die Spuren, je Ton die
  Abweichung in ct und ms, was korrigiert wurde und um wie viel, und was noch offen ist — nie Audio, nie Namen der Sänger.
- **Übungsmodus** (auch auf dem Handy): mitsingen ohne Speichern, mit Bewertung je Phrase.

Fehlt oder nur Ersatz:
- Stufe C auf WASM läuft 2,3-mal langsamer als Echtzeit, daher nur mit WebGPU; auf synthetischen Vokalen verschiebt sie
  einzelne Formanten stark (schlimmster Fall „o“, F2). Stufe B ist der Standard.
- FCPE ist ohne WebGPU zu langsam für das 15-s-Budget (18–25 s für 3 min); SwiftF0 oder pYIN passen.
- Die Live-Tonhöhe beim Singen ist ein eigener YIN (SwiftF0 arbeitet nur auf ganzen Fenstern, PESTO ist LGPL).

## Messergebnisse

Alle Zeilen kommen aus `cd frontend && node scripts/app-cantorium-check.mjs` (Ergebnisdatei
`frontend/scripts/cantorium/last-results.json`). Die synthetischen Stimmen haben eine bekannte Wahrheit (Vibrato, Drift,
Scoops, Overshoot, eingestreute Fehler von ±40 ms und ±30 ct); deine eigenen Takes fehlen noch (siehe „Offene Punkte“).

Lauf vom 2026-12-25 17:38 UTC (`node scripts/app-cantorium-check.mjs`).

| Was | Ziel | Gemessen | Stand |
|---|---|---|---|
| **Aufnahme** | | | |
| FLAC 24 Bit verlustfrei (3 min, Rundweg) | 0 abweichende Samples | 0 | erfüllt |
| Latenz aus simulierter Schleife (1234 Samples) | 1234 ± 1 Samples | 1234 Samples | erfüllt |
| Latenzmessung MLS mit Rauschen (10 dB SNR) | ≤ 0,1 Sample | 0,009 Samples | erfüllt |
| Absturz mitten im Take: verlorenes Audio | ≤ 256 ms | 140 ms | erfüllt |
| Takt-Drift korrigiert (40 ppm) | 95 996 ± 2 Frames (96 000 × (1 − 40 ppm)) | 95996 Frames | erfüllt |
| **Analyse** | | | |
| f0 Zentrum, stabile Töne 42–1200 Hz | ≤ 3 ct | 0,353 ct | erfüllt |
| Vibrato-Rate | ± 0,2 Hz | 0,019 Hz | erfüllt |
| Vibrato-Umfang | ± 10 % | 8,94 % | erfüllt |
| Stimmhaftigkeit, F-Maß | notieren | 99,2 % | gemessen |
| f0 Zentrum mit Modell (pYIN + SwiftF0 fusioniert) | ≤ 3 ct | 0,358 ct | erfüllt |
| f0 Zentrum mit Modell (pYIN + FCPE fusioniert) | ≤ 3 ct | 0,358 ct | erfüllt |
| Zuordnung Töne ↔ Noten (±40 ms, ±30 ct eingestreut) | 100 % | 100 % | erfüllt |
| Einsatzfehler, Median | ≤ 20 ms | 1,09 ms | erfüllt |
| Quartett-Fixture: Zuordnung | 100 % | 100 % | erfüllt |
| Quartett-Fixture: Einsatzfehler, Median | ≤ 20 ms | 1,07 ms | erfüllt |
| 3-Minuten-Take, ganze Analyse (Node, ein Kern) | ≤ 15 s (WASM) | 4,48 s | erfüllt |
| 5-Minuten-Take im Analyse-Worker (Browser) | ≤ 25 s (15 s je 3 min, hochgerechnet) | 5,18 s | gemessen |
| **Vorschläge** | | | |
| Eingestreute Fehler gefunden | ≥ 95 % | 99,1 % | erfüllt |
| Vorschläge auf unberührten Tönen | ≤ 2 % | 0 % | erfüllt |
| Ganze Kette (Analyse → Vorschläge): gefunden | ≥ 95 % | 98,1 % | erfüllt |
| Ganze Kette: auf unberührten Tönen | ≤ 2 % | 1,12 % | erfüllt |
| Angenommene Tonhöhenkorrektur: Restfehler | < 2 ct | 1,50 ct | erfüllt |
| **Rendern** | | | |
| Nulltest, leere Änderungsliste | < −90 dB | bitgenau (−∞ dB) | erfüllt |
| Vibrato erhalten (Rate) nach Korrektur | ± 0,2 Hz | 0,028 Hz | erfüllt |
| Vibrato erhalten (Umfang) | ± 10 % | 1,07 % | erfüllt |
| Atem abgesenkt, nicht entfernt | −8 ± 0,3 dB | −8,00 dB | erfüllt |
| Formanten nach ±200 ct, Stufe A | ± 5 % | 22,4 % | Lücke |
| Formanten nach ±200 ct, Stufe B | ± 5 % | 12,8 % | Lücke |
| Rundweg +50/−50 ct, Stufe A: Tonhöhe zurück | ≤ 1 ct | 0,084 ct | erfüllt |
| Rundweg +50/−50 ct, Stufe A: spektraler Abstand | notieren | 11,8 dB | gemessen |
| Rundweg +50/−50 ct, Stufe B: spektraler Abstand | notieren | 3,75 dB | gemessen |
| Vorschau: eine Note von 1 s | ≤ 15 ms | 7,59 ms | erfüllt |
| Endgültig: 100 Töne eines 3-Minuten-Takes, Stufe A | ≤ 2 s | 658 ms | erfüllt |
| Stufe B: 1 s Note bei 110 Hz | ≤ 250 ms | 103 ms | erfüllt |
| **Mix und Export** | | | |
| Demo-Export: True Peak | ≤ −1 dBTP | −1,02 dBTP | erfüllt |
| Kette einer Spur, 3 min | ≤ 1,5 s | 818 ms | erfüllt |
| Summe 8 Spuren × 3 min | ≤ 1,5 s | 1036 ms | erfüllt |
| Erster Mix auf der Seite (Edge) | ≤ 20 s | 2,24 s | erfüllt |
| **Editor** | | | |
| Bildzeit beim Scrollen und Zoomen, 8 × 5 min | ≤ 16,7 ms (p95) | 33,4 ms p95 | Lücke |
| Hauptthread-Arbeit je Bild | ≤ 16,7 ms (p95) | 27,6 ms p95 | Lücke |
| **Lizenzen** | | | |
| npm-Pakete im Cantorium (transitiv) permissiv | alle | alle permissiv | erfüllt |
| Jedes npm-Paket im Lizenzpanel aufgeführt | alle | alle aufgeführt | erfüllt |
| Kein GPL/AGPL/LGPL in Registry und Codeliste | keins | keins | erfüllt |
| Jede Modelldatei in der Registry (Größe, SHA-256) | alle | alle verzeichnet | erfüllt |
| NC-Schalter aus: kein NC-Modell, jede Aufgabe hat einen Weg | keins | keins | erfüllt |
| Prüfung erkennt GPL hinter MIT (Selbsttest) | erkannt | erkannt | erfüllt |

**Übersicht je Bereich:**

| Bereich | Zeilen | erfüllt | nur gemessen | bekannte Lücke | fehlgeschlagen |
|---|---|---|---|---|---|
| score | 52 | 49 | 3 | 0 | 0 |
| pitch | 38 | 22 | 16 | 0 | 0 |
| align | 53 | 13 | 40 | 0 | 0 |
| suggest | 86 | 62 | 24 | 0 | 0 |
| render | 49 | 30 | 17 | 2 | 0 |
| world | 53 | 14 | 37 | 2 | 0 |
| codec | 64 | 49 | 15 | 0 | 0 |
| mix | 64 | 58 | 6 | 0 | 0 |
| engine | 60 | 58 | 2 | 0 | 0 |
| models | 103 | 37 | 66 | 0 | 0 |
| store | 42 | 35 | 7 | 0 | 0 |
| aibrief | 20 | 15 | 5 | 0 | 0 |
| ui | 3 | 3 | 0 | 0 | 0 |
| browser | 129 | 122 | 7 | 0 | 0 |
| perf | 11 | 1 | 8 | 2 | 0 |

**Weitere Prüfungen:** Typprüfung des ganzen Frontends (`tsc --noEmit`) ohne Fehler; `npm run app:i18n` besteht (alle Texte in Englisch, Deutsch und Polnisch mit denselben Schlüsseln); `app-json-cantorium-check` 42 von 42; der Build (`vite build`) läuft in 55 s durch und enthält keine Modell- oder WASM-Dateien (Chunks: CantoriumView 106 kB, gzip 39 kB; EditMode 121 kB, gzip 41 kB; MixMode 50 kB; RecordMode 28 kB; Analyse-Worker 111 kB, Mix-Worker 90 kB, Render-Worker 53 kB — alles erst beim Öffnen des Cantoriums geladen); Backend-Build (Release) 0 Warnungen, 0 Fehler; `Api.Tests` bestanden; der Durchgang in der echten App 38 von 38 (unten). Die Stilprüfung (`app:style`) liegt in zwei Zählern über ihrer Grenze (wk-hint 557 statt 553, Inline-Styles 89 statt 88); beide kommen aus parallel bearbeiteten Seiten, nicht aus dem Cantorium (dort 0 und 0).

**Im echten App-Lauf gegen eine lokale Datenbank** (`scripts/cantorium/browser/e2e-app.mjs`, nur mit `CANTORIUM_E2E=1`):

| Schritt | Ergebnis |
|---|---|
| Konto anlegen, Bereich, Menü, Cantorium gründen | bestanden; im vollen Menü steht „Cantorium“ nach „Skriptorium“, im kurzen Menü (Konto ohne Seite) fehlt es wie Bibliothek und Skriptorium |
| Geräteseite | Pegel „Guter Pegel: Spitzen bei −7,6 dBFS“; die Latenz lässt sich mit dem Testmikrofon nicht messen (kein Rückweg) — die Seite sagt das in Worten |
| „Alles bereit?“ | 12 Punkte; offen nur Kalibrierung und Raumton |
| Neue Sitzung mit der Quartett-MusicXML | 5 Stimmen (Sopran, Alt, Tenor, Bass, VP) in 2,5 s |
| Take 1 und 2 | Aufnahme beginnt 2,2 s nach dem Tippen (das Mikrofon öffnet), gespeichert 1,9 s nach „Stopp“, analysiert nach 1,3–1,9 s |
| Bearbeiten | 21 Vorschläge in 0,7 s; die ersten vier sind genau die eingebauten Verstimmungen (+30, −25, +40, −35 ct); 3 angenommen und gespeichert |
| A/B | umgeschaltet, die Wiedergabe läuft durch |
| Mischung und Export | −14,0 LUFS / −3,2 dBTP in 3,3 s; Demo-WAV 24 Bit / 48 kHz, nachgemessen −14 LUFS |
| Neu laden | Takes, angenommene Vorschläge und Mix sind da |
| Tab 5 s in Take 3 geschlossen | „1 Take hat auf diesem Computer überlebt … abgeschnitten“ nach 8,7 s; gespeichert und analysiert |
| Was die Datenbank hält | Studioname versiegelt (67 B); Einträge Sitzung, 5 Spuren, 3 Takes, Mix, Verlauf; 8 Dateien (5,2 MB) mit dem Kopf „RC“ statt FLAC, WAV oder MusicXML, Entropie 7,997–8,000 bit/Byte, keine Namen und keine Silben im Klartext |

Dabei gefunden und behoben: der Menüeintrag fehlte; CSS-Klassen des Cantoriums kollidierten mit denen des Cogita-Wettbewerbs (gequetschte Überschriften, abgeschnittene Spurzeilen — das hast du gesehen); die Pianorolle blieb in der Entwicklungsansicht leer; Kalibrierungsläufe ohne Echo zeigten unmögliche Zahlen; der nächste Take begann am Stopp-Punkt statt am Anfang des letzten.

## Entscheidungen, die ich ohne dich getroffen habe

Die vollständige Liste mit Begründung steht in [CANTORIUM.md](../CANTORIUM.md) unter „Decisions taken without the owner“
(38 Punkte). Diese solltest du ansehen:

- **MP3-Kennung:** Der erste MP3-Frame trägt den Info-Tag im LAME-Format mit der Kennung „LAME“ (ohne Versionsangabe), weil
  ffmpeg und Browser Verzögerung und Auffüllung (lückenloses Abspielen) nur dahinter lesen. Es ist kein LAME-Code darin.
  Willst du den Namen nicht in deinen Dateien, kann ich ihn entfernen; dann spielen manche Player am Anfang 26 ms Stille.
- **Ein Studio je Bereich**, nie öffentlich; das Menü öffnet es direkt, die Liste aller Studios ist unter `?wszystkie`.
- **Rohaufnahme unverschlüsselt auf dem Gerät**, nur während der Aufnahme (OPFS), bis der Take versiegelt gespeichert ist —
  sonst wäre ein Absturz nicht sicher.
- **Formantmaß:** Die ±5-%-Zeilen messen die Verschiebung der gemittelten LPC-Hülle je Formantband (`formantShift`) mit
  einer Vertrauensregel; das klassische Spitzenpicken war auf den Testvokalen unbrauchbar (bis 383 % unter ±1 dB EQ).
- **Bekannte Lücken** werden als „GAP“ gedruckt und lassen die Prüfung nicht scheitern; eine Lücke darf nur verschwinden,
  nie größer werden.
- **Pegel und Zahlen:** Drift wird ab 2 ppm korrigiert; Übersprechen gilt ab 5 % als leicht, ab 15 % als deutlich; ein Take
  enthält seinen Einzähler.
- **Harmonien** folgen beim Anpassen der Führungsstimme nur im Timing; die Tonhöhe ziehen nur Dopplungen mit.
- **Neuronale Tonhöhe** gibt nie den Wert, nur Stimmhaftigkeit und Oktave (siehe Phase 2).
- **Nach einem Take** springt der Abspielkopf an den Anfang des Takes zurück, damit „Take n aufnehmen“ gleich dieselbe Stelle
  noch einmal aufnimmt; die scharf geschaltete Spur bleibt scharf.
- **Kalibrierungsläufe ohne klares Echo** stehen als „Das Signal kam nicht klar zurück“ in der Liste, ohne Zahlen.
- **Kommentare im Code** sind Englisch wie in den neueren Modulen; [ARCHITECTURE.md](../ARCHITECTURE.md) verlangt noch Deutsch.
- **Keine Phasen-Commits**, weil du deinen Arbeitsbaum selbst committest.

## Testanleitung für deine erste Stunde

Am besten in Chrome oder Edge am Computer, mit geschlossenen Kopfhörern. Die Bezeichnungen sind die deutschen der App; auf
Polnisch heißen die drei Modi „Nagrywanie“, „Edycja“ und „Miks“. Wenn etwas nicht geht: schick mir den Schritt, was du
gesehen hast, einen Screenshot und — wenn möglich — die Fehler aus der Browser-Konsole (F12 → Konsole).

### 1. Geräte kalibrieren

Im Menü deines Bereichs „Cantorium“ öffnen; beim ersten Mal „Ein Cantorium gründen“ und den Bereich wählen. Dann
„Geräte“ (bzw. „Geräte und Kalibrierung“).
- **Mikrofonfreigabe** erlauben, **Eingang und Ausgang** wählen (dein Interface).
- **„Ich trage geschlossene Kopfhörer“** abhaken.
- **„Den Pegel prüfen“**: einige Sekunden deine lauteste Phrase singen. Du siehst den Rat zur Verstärkung (Ziel: Spitzen
  um −12 dBFS).
- **„Die Latenz messen“**: eine Kopfhörermuschel ans Mikrofon halten (oder Ausgang und Eingang per Kabel verbinden). Du
  hörst mehrmals ein kurzes Testsignal; danach steht die Latenz in ms mit ihrer Streuung da.
- **Raumton**: 3 Sekunden Stille aufnehmen.
- Am Ende: **„Alles ist bereit für die Aufnahme.“**

Sag mir: wenn die Latenzmessung keinen Wert findet oder stark streut (Wert und Streuung, Interface, Browser); wenn der
Pegel nichts anzeigt; wenn „Alles bereit?“ einen Punkt rot lässt, den du für erledigt hältst.

### 2. Die MusicXML von Nr. 1 importieren

Zurück auf der Studioseite: **„Neue Sitzung“ → „Mit Noten“ → „Aus einer Datei“** und die MusicXML-Datei von „Teraz ty“ wählen
(oder **„Aus der Bibliothek“**, wenn die Noten dort als Notenwerk liegen). Titel, Werk („Musical …“) und Nummer („Nr. 1“)
eintragen.
- Du siehst „„Teraz ty“: n Stimmen.“ und darunter eine Spur je Stimme mit einer Rolle aus ihrem Namen (Lead, Harmonie, Bass,
  VP). Tempo und Takt stehen aus der Datei da.
- **„Die Sitzung anlegen“** — die Sitzung erscheint auf der Studioseite unter dem Werk, nach Nummer.

Sag mir: die Fehlermeldung beim Lesen (Wortlaut) und schick mir die Datei; wenn Stimmen fehlen, falsch heißen oder Silben
fehlen; wenn Tempo oder Takt nicht stimmen.

### 3. Zwei Takes der Leadstimme aufnehmen

In der Sitzung, Modus **„Aufnahme“**, die Spur mit der Rolle „Lead“ scharf schalten (**„Scharf schalten“**) und
**„Take 1 auf … aufnehmen“** (dort steht der Name der Spur, z. B. „Sopran“).
- Du hörst den Bezugston und den Einzähler, dann die übrigen Stimmen aus dem Leitsynth und den Klick, so laut wie unter
  „Kopfhörermischung und Take-Optionen“ eingestellt. Deine eigene Stimme als Führung ist standardmäßig aus („Meine eigene
  Stimme als Führung“).
- Beim Singen läuft deine Tonhöhe als Linie über den Noten, die aktuelle Silbe hervorgehoben (Karaoke).
- **„Stopp“** — nach etwa einer Sekunde steht „Take gespeichert“, die Take-Bahn erscheint, kurz danach ist die Analyse fertig.
- Danach steht der Abspielkopf wieder dort, wo der Take begann; **„Take 2 auf … aufnehmen“** nimmt dieselbe Stelle noch
  einmal auf.
- Probe für die Absturzsicherheit (wenn du magst): während eines Takes den Tab schließen; beim nächsten Öffnen steht
  „1 Take hat auf diesem Computer überlebt“ → „Speichern“.

Sag mir: wenn der Take gegen die Begleitung verschoben klingt (um wie viel, ungefähr), wenn Aussetzer zu hören sind, wenn
nach „Stopp“ nichts gespeichert wird, wenn das Übersprechen gemeldet wird, obwohl du geschlossene Kopfhörer trägst.

### 4. Vorschläge ansehen und einige annehmen

Modus **„Bearbeiten“**. Die Lead-Spur steht vorn, die anderen gedimmt. Rechts der Reiter **„Vorschläge“**.
- Die gesungenen Töne sind Blöcke über den Notengeistern (mit Silben); die Kurve ist nach Abweichung gefärbt (blau zu tief,
  rot zu hoch).
- Jeder Vorschlag nennt Ton, Silbe, Art und Maß. **„Annehmen“** für einzelne, **„Diese Phrase
  annehmen“**, **„Alle annehmen“** oder „Ab … annehmen“.
- Ein angenommener Vorschlag ist sofort zu hören (Vorschau, Stufe A); nach 4 s Ruhe rechnet das Cantorium die endgültige
  Fassung (Reiter „Berechnung“ zeigt, mit welcher Stufe).
- **Rückgängig** und **Wiederholen** gehen beliebig weit zurück und bleiben nach dem Schließen erhalten.

Sag mir: Vorschläge an Stellen, die gut gesungen sind (Takt, Silbe, was vorgeschlagen wurde), oder offensichtliche Fehler
ohne Vorschlag; wenn die Korrektur künstlich klingt (welcher Ton, wie: metallisch, flatternd, Knacks an der Naht).

### 5. A/B vergleichen

Abspielen (Leertaste) und mit **Taste B** zwischen Original und korrigiert wechseln. „Gleiche Lautheit für A und B“ ist an,
damit du die Stimmung vergleichst, nicht die Lautstärke.
- Der Wechsel ist lückenlos; außerhalb der korrigierten Töne hörst du keinen Unterschied (dort ist es bitgenau das Original).
- Vibrato, Atem und Einsätze sollen gleich bleiben, nur gestimmter und enger.

Sag mir: wenn du beim Umschalten einen Sprung oder Klick hörst; wenn du im ABX die korrigierte Fassung an Artefakten
erkennst — welcher Ton, welches Artefakt. Das ist das wichtigste Ziel des Auftrags.

### 6. Eine Harmonie aufnehmen und an die Führung anpassen

Zurück zu **„Aufnahme“**, die Harmonie-Spur wählen (oder „Spur hinzufügen“ → „Harmonie“) und einen Take aufnehmen; statt
des Leitsynths für Lead hörst du jetzt deinen Lead-Take, trocken.
Dann **„Bearbeiten“**, die Harmonie-Spur wählen, Reiter **„Dopplung“**: **„Führungsspur“** = Lead, **„Enge“** einstellen
(1 = genau auf die Führung), „Enden folgen der Führung“ und „Konsonanten folgen der Führung“ nach Wunsch,
**„An die Führung anpassen“**.
- Einsätze, Enden und Konsonanten der Harmonie rücken an die der Leadstimme; die Tonhöhe der Harmonie bleibt (die
  Ensemble-Vorschläge im Reiter „Vorschläge“ betreffen sie).
- **Rückgängig** nimmt die Anpassung zurück.

Sag mir: wenn Einsätze danach nicht zusammen sind (welcher Takt), wenn die Harmonie gedehnt oder gestaucht klingt.

### 7. Mischen und exportieren

Modus **„Mischung“**. Fader, Panorama, Stumm/Solo je Spur; ein Klick auf den Namen einer Spur zeigt ihre Kette, „Summe“ die
der Summe; dazu die Lautheit („Integrierte Lautheit“, „True Peak“).
- Unter **„Exportieren“**: **„Demo (−14 LUFS, −1 dBTP)“** als **„WAV 24 Bit“** oder **„MP3 320 kbit/s“**, **„Master (ohne
  Limiter)“**, **„Alle Stems (ZIP)“**, Takes trocken oder bearbeitet, MIDI, Abweichungsbericht.
- Die Datei wird direkt auf deinem Computer gespeichert; die Zeile darunter nennt, was sie gemessen hat (z. B.
  „−14,0 LUFS · −1,6 dBTP“).
- Wenn du willst: **„In der Bibliothek veröffentlichen“** → Notenwerk wählen → **„Veröffentlichen“**; die Aufnahme erscheint
  dann beim Notenwerk in der Bibliothek.

Sag mir: wenn die Lautheit der Datei nicht der angezeigten entspricht (gemessen womit), wenn der Mix beim Fader-Bewegen
stockt, wenn ein Export fehlschlägt (Wortlaut der Meldung).

## Offene Punkte

- **Deine Noten und Takes.** Die MusicXML von Nr. 1 und Nr. 7 lagen nicht in `frontend/scripts/fixtures/music/`; ich habe
  eigene Fixtures mit Silben in mehreren Stimmen geschrieben (`cantorium-quartet.musicxml`, `cantorium-two-voices.musicxml`).
  Leg die beiden Dateien dorthin und eigene Takes (WAV mit gleichnamiger MusicXML) nach
  `frontend/scripts/fixtures/cantorium/own/`; `node scripts/cantorium-bench.mjs` (in `frontend/`) misst dann alles darauf
  neu. Die Standardwerte sind aus den synthetischen Messungen gewählt.
- **Formanten bei hohen Stimmen** (330 Hz, ±200 ct): Stufe A 22 %, Stufe B 12,8 % statt ±5 %. Die Qualitätsprüfung schickt
  solche Töne von A nach B; besser würde es mit LP-PSOLA und Hüllkorrektur in Stufe A.
- **Editor-Bildrate beim Zoomen** auf einem Rechner mit Grafikkarte messen.
- **Latenzmessung mit echtem Interface** (siehe Schritt 1).
- **Fünf FFT-Implementierungen** im Cantorium (aus parallelen Teilen entstanden) sollten zu einer zusammengeführt werden.
- **Entrauschungsmodell** schneidet bei manchen gehaltenen Vokalen; bleibt Opt-in, bis es an echten Takes geprüft ist.
- **MP3** ohne kurze Blöcke und Bit-Reservoir.
- **Echte Geräte, echte Stimme.** Der Durchgang in der echten App sang mit einem Testmikrofon aus einer Datei; Latenzmessung,
  Übersprechen und die Qualität der Korrektur an deiner Stimme zeigt erst deine erste Stunde.

## Anhang: alle Messzeilen

Die Zeilennamen sind die englischen der Prüfausgabe. „Lücke“ = bekannte, begründete Lücke; „·“ = nur gemessen.

### score

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | quartet: parts / voices | 5/5 | 5/5 |
| ok | quartet: notes and rests per part (S/A/T/B/VP) | 42/42/42/28/80 | 42/42/42/28/80 |
| ok | quartet: lyrics per part | 39/39/39/25/0 | 39/39/39/25/0 |
| ok | quartet: timed notes (ties merged, rests out) | 40/40/40/25/75 | 40/40/40/25/75 |
| ok | quartet: measures / length (quarters) | 16/56 | 16/56, m. 9 at 32 |
| ok | quartet: tempo map | 0:92 32:76 | 0:92 32:76 |
| ok | quartet: time signatures | m1@0:4/4 m9@32:3/4 | m1@0:4/4 m9@32:3/4 |
| ok | quartet: key | 1 major | 1 major |
| ok | quartet: title / composer / lyricist | Wieczór — Kwartet próbny / Cantorium / Cantorium | Wieczór — Kwartet próbny / Cantorium / Cantorium |
| ok | tempo change: seconds at the change and after (error) | 0 s | < 1e-9 |
| ok | tempo: secondsAt ↔ quartersAt round trip (max error) | 7,1e-15 q/s | < 1e-9 |
| ok | ties: S m. 8→9 over the tempo and time change (end error) | 0 s | < 1e-9 |
| ok | ties: B m. 4→5 merged (end in quarters) | 17,0 q | 17 |
| ok | lyrics: one word „śpie-wa-my” (syllabic) | śpie:begin wa:middle my:end | śpie:begin wa:middle my:end |
| ok | lyrics: extend over the melisma (score and timed) | true/true | true/true |
| ok | tenor: transpose −12, sounding pitch, divisions 4 → 8 | −12 55 22,33 | -12 55 22,33 |
| ok | dynamics: marks (p×4 mf×5 f×4, wedge) | 15,0 | 15, crescendo@16, wedge-stop@24 |
| ok | dynamics: in force on the notes (m. 1, 5, 7) | p mf f | p mf f |
| ok | VP: percussion, unpitched, instrument sounds | true 65 true | true 65 true, Kick / Hi-hat |
| ok | beatOf: m. 9 at 33.5 q | 9/9/2,5 | 9/9/2.5 |
| ok | note ids unique and stable across re-parse | 234 | 234 ids, same score |
| ok | two voices: voices, notes, lyrics, timed | 2 12/8 9/8 12/8 | 2 12/8 9/8 12/8 |
| ok | pickup: measure "0", 1 quarter, first note on beat 4 | 0 1 4 | 0 1 4 |
| ok | repeats not expanded (measures / length) | 4/13 | 4/13 |
| ok | metronome with dotted beat unit → quarters per minute | 0:90 | 0:90 |
| ok | chord: top note first, the others in chord | 78 [74] | 78 [74] |
| ok | grace: on the beat, 60 ms taken from the main note | 60,0 ms | 60, main note after it |
| ok | triplets: starts 4, 4⅓, 4⅔ q | 4,0000 4,3333 4,6667 q | 4 4.3333 4.6667 |
| ok | <forward> in voice 2: next note at 4 q | 4,00 q | 4 |
| ok | melisma over triplets; <sound dynamics> as the nearest mark | true mf@0 p@5 | true mf@0 p@5 |
| ok | .mxl: same score as the .musicxml | true | true |
| ok | .mxl without DecompressionStream (Node zlib), any name | true | true |
| ok | encodings: UTF-8, UTF-8 BOM, UTF-16 LE/BE BOM | true | true |
| ok | broken .mxl → stable error code | score.notZip | score.notZip |
| ok | robustness: entities, CDATA, comments, DOCTYPE subset, unknown elements, odd attributes, elision | true | true |
| ok | voicesOf: pitched voices first, percussion last | P1,DR | P1,DR |
| ok | timewise: read as the same partwise score | true | true |
| ok | errors: stable codes | score.notMusicXml score.badXml score.badXml | score.notMusicXml score.badXml score.badXml |
| ok | speed: parse 200 bars × 8 parts (12800 notes, 3.0 MB), best of 5 | 81,4 ms | < 300 |
| · | speed: the same, first run (JIT warm-up included) | 142 ms | info |
| · | speed: timedNotes of all 8 voices | 19,5 ms | info |
| ok | guide: held-note pitch by autocorrelation, A4 = 440 and 442 (max error) | 0,305 ct | ≤ 2 |
| ok | reference tone: pitch (max error) / peak | 0,000 / −13,11 ct / dBFS | ≤ 2 / ≤ −12 |
| ok | guide: 3 minutes at 48 kHz (bright, 360 notes), best of 3 | 32,0 ms | < 300 |
| · | guide: the same, first run | 36,3 ms | info |
| ok | guide: soprano of the quartet and the VP hits render (finite, audible) | 6,9 ms, VP peak 0,148 | finite, VP > 0.01 |
| ok | click: onsets on the beat times (56 beats, 3 sounds, max error) | 0,499 samples | ≤ 1, accents on bar starts |
| ok | click: count-in 2 bars of 3/4 at ♩=76 before m. 9 (length, onsets) | 4,736842 s, 0,4736842104612151 samples | 4.736842 s, ≤ 1 |
| ok | MIDI with the tempo map: read back (times max error) | 0,338 ms | ≤ 1, notes/keys/channels/RPN |
| ok | MIDI at 120 bpm (no map): read back (times max error) | 0,258 ms | ≤ 1 |
| ok | MIDI: pitch bends (max error against midi + cents) | 0,012 ct | ≤ 0.05 |
| ok | MIDI: ticks follow the score (m. 9 beat 2 at 33 q) | 0,0031 ms | ≤ 1 |

### pitch

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | f0 center error, stable notes 42–1200 Hz (max /mean est−truth/ same frames; worst 45 Hz i vib -40 dB) | 0,353 ct | ≤ 3 |
| · | f0 center via decompose(est) − decompose(truth), same notes (max) | 0,709 ct | measured |
| · | f0 frames found in the stable parts | 100 % | measured |
| ok | f0 center error at 44.1 kHz, 42–1200 Hz with vibrato (max) | 0,303 ct | ≤ 3 |
| ok | f0 center error, vowels i and u 42–1100 Hz, −40 dB (max) | 0,156 ct | ≤ 3 |
| · | voicing onset after silence or consonants: est − truth (median / max /Δ/) | 5 / 10 ms | measured |
| · | voicing end: est − truth (median / max /Δ/) | 0 / 10 ms | measured |
| ok | vibrato found on notes with vibrato (36) | 36,0 notes | = 36 |
| ok | vibrato rate error, 4.5–7 Hz (max) | 0,019 Hz | ≤ 0.2 |
| ok | vibrato extent error against the synthesised extent, ±20–80 ct (max) | 8,94 % | ≤ 10 |
| · | vibrato extent error against decompose of the truth curve (max) | 3,82 % | measured |
| · | vibrato extent error at 55 and 82 Hz (bass), 4.5–7 Hz (max) | 12,0 % | measured |
| · | voicing F-measure (all material; truth voiced = amplitude > 0.2) | 99,2 % | measured |
| · | voicing precision / recall | 99,7 / 98,8 % | measured |
| ok | octave errors (frames > 600 ct off) among voiced frames | 0 % | ≤ 1 |
| ok | fusion: one track, no prior — max /change/ | 0 ct | < 0.01, voicing unchanged |
| ok | fusion: one good track + candidates + agreeing prior — frames changed > 1 ct | 0 frames | 0 |
| ok | fusion: prior an octave below the singer throughout — frames changed | 0 frames | 0 (octave guard) |
| ok | octave repair with a second tracker (67 injected frames; share left wrong) | 0 % | ≤ 1 |
| ok | octave repair with the score prior only | 0 % | ≤ 1 |
| ok | octave repair with candidates + prior | 0 % | ≤ 1 |
| · | octave errors left without help (one track, no prior: unchanged by design) | 100 % | measured |
| ok | fusion: pitch invented where every tracker is unvoiced | 0 frames | 0 |
| · | frame classes: accuracy on synthesised vowels, consonants, breaths, silence | 99,5 % | measured |
| · | frame classes: recall silence / voiced / unvoiced / breath | 98 / 100 / 100 / 100 % | measured |
| ok | sibilance band: "s" against the vowel after it (mean sibDb) | 37,2 dB | ≥ 10 |
| ok | live tracker vs offline pYIN, held notes 110–880 Hz with vibrato, 48 and 44.1 kHz (mean /Δ/, worst note) | 1,76 ct | ≤ 10 |
| ok | live tracker time per 128-sample block (average) | 0,046 ms | < 0.2 |
| ok | live tracker: one push of 1.5 s computes only the latest frames | 2,00 frames | ≤ 2 |
| · | live tracker on a phrase (consonants, scoops, leaps): octave errors / frames > 50 ct off | 0,35 / 2,8 % | measured |
| ok | VP hits found (70 hits, −18…0 dB, hat pairs 60 ms apart) | 98,6 % | ≥ 95 |
| · | VP extra hits (no truth within 30 ms) | 0 hits | measured |
| · | VP kind accuracy (kick / snare / hat) | 100 % | measured |
| ok | VP onset error (median /Δ/) | 0,205 ms | ≤ 5 |
| · | VP onset error (90th percentile) | 0,461 ms | measured |
| ok | speed: pYIN, 180 s at 48 kHz | 1,20 s | ≤ 5 |
| · | speed: frame features (with classes) | 0,767 s | measured |
| ok | speed: pYIN + features together | 1,97 s | ≤ 8 |

### align

| | Zeile | Wert | Grenze |
|---|---|---|---|
| · | f0 source for the alignment rows | pyin |  |
| ok | clean renders: notes mapped to the right written note | 100 % | 100 % |
| ok | clean renders: vowel-onset error, median | 1,09 ms | ≤ 20 |
| · | clean renders: vowel-onset error, 90th percentile | 4,32 ms |  |
| · | clean renders: extra notes found (none sung) | 0 | 0 |
| · | clean renders, free mode: takes with exactly the sung number of notes | 6 of 6 (lead 24/24, lead 24/24, bass 24/24, bass 24/24, high 24/24, high 24/24) |  |
| · | clean renders, free mode: onset error to the nearest sung note, median | 1,16 ms |  |
| · | clean renders, free mode: onset error, 90th percentile | 4,47 ms |  |
| · | skipped note: it is in `missing` | yes | yes |
| · | skipped note: the others mapped right | 15/15 |  |
| · | extra note: found as x<n> | x0 | x<n> |
| · | extra note: the written notes mapped right | 16/16 |  |
| · | late entry by 300 ms: notes mapped right | 16/16 |  |
| · | late entry by 300 ms: vowel-onset error, median | 0,853 ms |  |
| · | repeated pitch ×4 with unvoiced consonants: notes split and mapped | 6/6 | 6/6 |
| · | repeated pitch ×4 with unvoiced consonants: onset error, max | 5,11 ms |  |
| · | repeated pitch ×4 with nasal consonants: notes split and mapped | 6/6 | 6/6 |
| · | repeated pitch ×4 with nasal consonants: onset error, max | 6,24 ms |  |
| · | held note cut short: its end error | 5,30 ms |  |
| · | method dtw (map only, cross-check): notes mapped right | 16/16 |  |
| ok | free mode: notes found on a 12-note melody with vibrato | 12,0 | 12 |
| ok | free mode: key of a G major melody | G major | G major |
| · | free mode: notes snapped to the written scale tone | 12,0 | 12 |
| ok | measures: pitch error vs injected detune, stable notes (20), max deviation | 0,633 ct | ≤ 3 |
| · | measures: pitch error vs injected detune, short notes (28), max deviation | 4,73 ct |  |
| ok | measures: onset vs injected timing error, max deviation | 6,00 ms | ≤ 10 |
| · | measures: onset vs injected timing error, median deviation | 0,789 ms |  |
| ok | pipeline: 180 s take, 304 notes, total time | 4,48 s | ≤ 15 |
| · | pipeline: stage pyin | 1785 ms |  |
| · | pipeline: stage features | 894 ms |  |
| · | pipeline: stage hits | 0,114 ms |  |
| · | pipeline: stage align | 325 ms |  |
| · | pipeline: stage fuse | 149 ms |  |
| · | pipeline: stage realign | 667 ms |  |
| · | pipeline: stage decompose | 290 ms |  |
| · | pipeline: stage key | 0,477 ms |  |
| · | pipeline: stage measure | 1,39 ms |  |
| · | pipeline: stage suggest | 370 ms |  |
| · | pipeline: notes mapped right (3-minute take) | 100 % |  |
| · | pipeline: vowel-onset error, median (3-minute take) | 1,11 ms |  |
| · | pipeline: measured onset vs sung timing (offset 1.5 s), median deviation | 1,11 ms |  |
| · | pipeline: suggestions | 502 |  |
| · | free pipeline: notes, key | 12 notes, G major | 12 notes, G major |
| · | free pipeline: pitch error vs injected detune (snapped targets), max deviation | 0,820 ct |  |
| ok | quartet fixture, 4 sung voices: notes mapped right | 100 % | 100 % |
| ok | quartet fixture: vowel-onset error, median | 1,07 ms | ≤ 20 |
| · | quartet fixture, VP part (75 hits): hits mapped to their written note | 100 % |  |
| · | lyrics A right (±8 ms): agreed / moved / disputed of 24 | 24 / 0 / 0 |  |
| ok | lyrics A right: vowel-onset error median, B alone → with A | 0,6 → 0,6 ms | not worse (+1 ms) |
| ok | lyrics A wrong by 150 ms on 6 notes: notes moved away from the truth | 0 | 0 |
| ok | lyrics A wrong by 150 ms: of those notes marked for review | 6 of 6 | all |
| ok | lyrics B placed 9 consonant onsets 50 ms late, A right: error after the check, median | 8,87 ms | ≤ 10 |
| · | lyrics B late: notes moved back by A | 9 of 9 |  |

### suggest

| | Zeile | Wert | Grenze |
|---|---|---|---|
| · | measures from | align | align when built |
| ok | injected note errors found (pitch, drift, timing, level, release, syllable) | 99,1 % | ≥ 95 |
| ok | suggestions on untouched notes (nothing or below leave) | 0 % | ≤ 2 |
| · | injected notes with a further suggestion of another kind | 0 % | measured |
| · | missed (first 6) | t40:fall |  |
| · | notes in the corpus | 202 | ~ 200 |
| ok | pitch ±12 ct found (strength mild) | 19/19, strength 19/19 | all |
| ok | pitch ±25 ct found (strength clear) | 12/12, strength 12/12 | all |
| ok | pitch ±40 ct found (strength clear) | 16/16, strength 16/16 | all |
| ok | pitch ±4 ct (below leave) left alone | 23/23 | all |
| ok | accepted pitch edit: error left (max over the found) | 1,50 ct | < 2 |
| · | accepted pitch edit: error left (median) | 0,200 ct | measured |
| ok | vibrato changed by any suggestion | 0 | 0 |
| ok | drift suggestions: driftScale range | 0,45 … 0,55 | 0.4 … 0.6, never 0 |
| ok | review notes: mild left alone, clear suggested with less confidence | mild 1/1, clear 1/1 at 0,23 (others ≥ 0,72) | all |
| ok | short notes (100 ms): mild left alone, clear suggested | mild 2/2, clear 2/2 | all |
| ok | stylistic falls at phrase ends (120 ct / 200 ms) left alone | 2/2 | all |
| ok | injected problems found (sibilance, plosive, clip, breath, missing, extra) | 100 % | ≥ 95 |
| · | problems: per kind found | sib 5/5, plo 4/4, clip 1/1, breath 29/29, missing 1/1, extra 1/1 |  |
| ok | problem suggestions where nothing was injected | sib 0, plo 0, breath 0, clip 0, noise 0 | none |
| ok | breath cuts within −12 … −6 dB (never removed) | −12 … −8,5 dB | −12 … −6 |
| ok | reasons without words or with an unfilled value (en, de, pl) | 0 | 0 |
| · | a reason in Polish | 40 ct za wysoko |  |
| · | suggest() time, ~200 notes | 317 ms | measured (analysis budget §10) |
| ok | noise floor −46 dBFS warned, −75 dBFS not | true / false | true / false |
| · | stacked thresholds: ±12 ct become clear | 6/19 | measured |
| ok | profile "late onsets": late-onset suggestions surer | 13/13 | all |
| ok | ids stable for the same analysis | true | true |
| ok | macro center 100 %: every note onto its target (max error left) | 0,050 ct | ≤ 0.05 |
| ok | macro center 70 %: clear errors move 70 % of the way | 0,698 … 0,701 | 0.70 ± 0.01 |
| ok | macro center 70 %: errors under 8 ct move less | 0,29 … 0,42 | < 0.7 |
| ok | macro center 0 %: offsets removed | 0 | 0 |
| ok | macros leave hand-edited notes (unless asked) | 3 / −40,3 ct | 3 / moved |
| ok | macros never touch the vibrato | 0 | 0 |
| ok | macro effects = what applying changes (counts) | 149/149 89/89 30/30 190/190 | equal |
| ok | macro drift 100 %: sagging notes held straight | 14/14 | all |
| ok | accepted sag suggestions (14): sag left in the render vs driftScale × sag, last 15 % before the end ramp (max /Δ/) | 1,00 ct | ≤ 3 |
| · | accepted sag suggestions: sag before the end ramp, before → after (driftScale) | −28,2 … −27 → −16,1 … −12,7 (0,45 … 0,55) ct | measured |
| ok | macro drift 100 %: sag left in the render, last 15 % before the end ramp (max) | 2,10 ct | ≤ 3 |
| · | macro drift 100 %: sag left, last 15 % with the 40 ms end ramp (max) / worst frame | 6,9 / 34,5 ct | measured (render/curve.ts ramp) |
| ok | macro leveling 100 %: the loud notes (+9 dB) come down against their phrase | −9,9 −12,0 −9,5 −8,3 −9,4 −7,6 dB | ≈ −9 |
| ok | macro timing 100 %: onsets onto the beat (max error left) | 0 ms | ≤ 1 |
| ok | accept all: every edit and region written, every id accepted | true | true |
| ok | reject an accepted suggestion: its edit taken back | true | true |
| ok | accept per phrase: only suggestions inside it | true | true |
| ok | accept "everything above 20 ct" | true | true |
| ok | isEmpty: empty and zero-valued lists, not a 1 ct offset | true true false | true true false |
| ok | editsKey stable across key order and neutral values, changes with a value or the tier | true true true (A-9165e6f5b279684b) | true true true |
| ok | undo all 150 steps → the start, redo all → the end | 150 true true | 150 true true |
| ok | history of 300 steps compacted to ≤ 200, survives JSON | 200 true | 200 true |
| ok | a drag (10 moves, one key) is one undo step | 1 true | 1 true |
| ok | splits and merges: stable ids, merged end | t13,t13,3,t13,1,t13,2; t16 gone true; t15 ends at t16's end true; its edit dropped true | t13,t13.3,t13.1,t13.2 |
| ok | held chords found (one, three voices; the moving line not in it) | 1 chord(s), 3 voices, root 0 | 1, 3, 0 |
| ok | ensemble: the voice 15 ct sharp is flagged, the others not | fifth 1 (−15 ct), third 0, bass 0, moving 0 | fifth ≈ −15, others 0 |
| ok | ensemble pure intervals: the major third | −13,7 ct | ≈ −14 (−13.7 ± 1.5) |
| ok | ensemble pure intervals: the (sharp) fifth, the bass stays | −13,1 ct, bass 0 | ≈ +2 − 15, bass 0 |
| · | ensemble reason in Polish | Tercja wielka w stroju naturalnym: −14 ct |  |
| ok | take scores per phrase (A: phrase 2 bad; B: phrases 1 and 3 bad) | A 99/50/99/99 · B 48/100/50/99 | bad < good |
| · | take reason in Polish | Intonacja: średnio 34 ct od właściwej wysokości |  |
| ok | auto-comp picks the good take per phrase | ABAA | ABAA |
| ok | auto-comp cuts inside a vowel | 0 of 2 | 0 |
| ok | auto-comp crossfades | 10 10 10 ms | 10 … 30 |
| ok | auto-comp: a missing note is taken from the other take (2 switches in that phrase) | CDC, cuts in vowels 0 | CDC, 0 |
| · | double: onset error before aligning (median) | 25,5 ms | measured (±40 ms injected) |
| ok | double: onset error after aligning at tightness 1 (median) | 0 ms | ≤ 10 |
| · | double: onset error after aligning, 90th percentile | 1,8e-12 ms | measured |
| · | double: consonant start error with "consonants" (median) | 4,4e-13 ms | measured |
| · | double: note end error with "endings" (median) | 8,82 ms | measured |
| ok | double without "consonants": consonants keep their length (max change) | 3,6e-12 ms | ≤ 2 |
| ok | double at tightness 0: the warp is the identity | true | true |
| · | double at tightness 0.5: onset error (median) | 12,8 ms | measured (≈ half) |
| ok | double pitch pull (double 10 ct sharp, tightness 1) | −6,9 ct on 16 notes | ≈ −7 (70 %) |
| · | double warp anchors / DTW time | 191 anchors, 15 ms | measured |
| ok | double written into the edit list (warp + pulls) | true | true |
| ok | voice profile: tendencies found | flatHighSustained 13,4, lateOnsets 16,1, scoops 11,2 | flatHighSustained ≈ 12, lateOnsets ≈ 18 |
| ok | voice profile: range and vibrato | 5498–6899 ct, 5,52 Hz ±48,1 ct | G3–A4, 5.5 Hz ±50 ct |
| ok | voice profile updated by a clean take: tendencies weaker, takes counted, strengths learned | gone ms, 3 takes, center 0,8, timing 0,5 | < 18, 3, center up, timing down |
| · | a tendency in Polish | Za nisko na wysokich, trzymanych dźwiękach: średnio 13,4 ct (13 nut) |  |
| · | end to end: analyseTake time | 2762 ms | measured |
| ok | end to end: injected note errors found | 98,1 % | ≥ 95 |
| ok | end to end: suggestions on untouched notes | 1,12 % | ≤ 2 |
| · | end to end: missed | t84:time15 t124:time15 | measured |
| · | end to end: suggestions on untouched notes, which | t103:timing 17,2 | measured |
| ok | end to end: macro drift 100 %: sag left in the render, last 15 % before the end ramp (max of 14) | 3,30 ct | ≤ 4 |
| ok | end to end: accepted sag suggestions (14): sag left vs driftScale × sag, before the end ramp (max /Δ/) | 1,60 ct | ≤ 4 |
| · | end to end: measured onset of untouched notes (sung on the beat): median, 10th percentile | 1,0, −2,1 ms | measured (agent "align") |

### render

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | null test: empty edit list, difference | −∞ (bit-exact) dB | < −90 |
| ok | null test: only zero/neutral values, difference | −∞ (bit-exact) dB | < −90 |
| Lücke | formants F1–F3 after ±200 ct, tier A: worst shift where the metric is trusted (82 of 180) | 22,4 % | ≤ 5 |
| · | formants, tier A: worst trusted case | e 330 Hz +200 vib F1: 22,4 % |  |
| · | formants after ±200 ct at 110 Hz: trusted 37 of 60, worst | 2,39 % | measured |
| · | formants after ±200 ct at 220 Hz: trusted 27 of 60, worst | 4,60 % | measured |
| · | formants after ±200 ct at 330 Hz: trusted 18 of 60, worst | 22,4 % | measured |
| · | formants after ±200 ct, F1: trusted 4 of 60, worst | 22,4 % | measured |
| · | formants after ±200 ct, F2: trusted 32 of 60, worst | 4,60 % | measured |
| · | formants after ±200 ct, F3: trusted 46 of 60, worst | 3,11 % | measured |
| · | formants after ±200 ct, median shift (trusted) | 0,524 % | measured |
| · | formants after ±200 ct, worst reading incl. untrusted | 23,0 % | measured (o 220 Hz -200 F2) |
| · | harmonic envelope < 4 kHz vs the reference (RMS, level removed): median / worst | 2,60 / 7,66 dB | measured |
| · | formant gate on clean shifts (±50 … ±200 ct, 96 notes): max | 24,6 % | ≤ 5: 8 flagged (i 330 Hz +200: 6.8 dB, i 330 Hz -200: 7.7 dB, u 330 Hz +200: 7.1 dB, i 330 Hz -200 vib: 6.1 dB, u 330 Hz +200 vib: 6.2 dB, u 330 Hz -200 vib: 7.2 dB, i 330 Hz -100: 7.4 dB, i 330 Hz -100 vib: 6.1 dB) |
| ok | formant gate: true envelope error of the flagged notes (min) vs the passed ones (90th percentile / max) | 6,08 vs 4,46 / 6,68 dB | flags only renders that are really off: min(flagged) > p90(passed) |
| ok | phasiness gate on clean shifts: max | −34,4 dB | ≤ -30: 0 of 96 flagged |
| ok | level gate on clean shifts: max /Δ/ | 0,700 dB | ≤ 1 |
| ok | phasiness gate on rough noise (< 1 kHz, −15 dB, 9 notes): min | −26,1 dB | > -30: 9 of 9 flagged |
| ok | formant gate on formants moved 9 % (9 notes): min | 6,99 % | > 5: 9 of 9 flagged |
| · | gates on a pitch track an octave off (9 notes, tier A) | 4,00 of 9 flagged | measured |
| ok | pitch: rendered center vs wanted (max /error/), 32 notes | 0,968 ct | ≤ 2 (worst: a 110 Hz -45 ct vib) |
| ok | vibrato kept: rate (max /Δ/), center shifts only | 0,028 Hz | ≤ 0.2 |
| ok | vibrato kept: extent (max /ratio − 1/) | 1,07 % | ≤ 10 |
| ok | round trip +50/−50: pitch back (max /error/) | 0,084 ct | ≤ 1 |
| · | round trip +50/−50: log-spectral distance (worst) | 11,8 dB | info |
| · | round trip +50/−50: SNR against the original (worst) | 21,6 dB | info (PSOLA keeps the waveform only up to a fraction of a period) |
| ok | timing: onset moved +40 ms lands at (error) | 1,3e-7 ms | ≤ 2 |
| ok | timing: the consonant before keeps its length (/Δ/) | 3,4e-8 ms | ≤ 1 |
| ok | timing: the next note's onset unchanged (/shift/) | 0,000016 ms | ≤ 2 |
| ok | timing: the previous note unchanged (/shift/) | 0,0000011 ms | ≤ 2 |
| ok | timing: output length unchanged | 0 samples | 0 |
| · | timing, legato: the joint moved +30 ms lands at (error) | 0,0041 ms | info |
| ok | unvoiced frames of an edited note untouched (max /Δ/, consonant) | 0 | = 0 |
| ok | VP: hit moved +20 ms lands at (error), pitch edit ignored | 0,000011 ms | ≤ 0.5 |
| ok | VP: the next hit unchanged (/shift/) | 1,1e-8 ms | ≤ 0.5 |
| ok | ±700 ct renders: finite, same length | yes | gates: +700: all gates pass; -700: all gates pass |
| ok | splices: largest jump at a fade vs the original's local maximum | 0 dB | ≤ 3 (5 fades; worst timing) |
| ok | region gain −6 dB applied (inside the region) | −6,00 dB | −6 ± 0.05 |
| ok | region gain: outside untouched (/Δ/) | 0 dB | 0 |
| ok | track +2 dB and note −3 dB | 2,00 / −1,00 dB | +2 / −1 ± 0.05 |
| ok | breath region −8 dB (breath lowered, not removed) | −8,00 dB | −8 ± 0.3 |
| · | de-essing −10 dB: 5–9 kHz in the "s" / below 3 kHz | −7,3 / −0,4 dB | info (dynamic) |
| Lücke | formant shift +2 st (tier A): F1, F2 rise, lowest / highest (trusted 7 of 20) | 10,8 / 16,6 % | 12 ± 3 (farthest: u 220 Hz F2) |
| ok | robot effect (track.hard): residual vibrato / center error | 1,34 / −0,02 ct | ≤ 3 / ≤ 2 |
| · | vibrato rate ×1.2 / depth ×0.5: measured ratios | 1,205 / 0,511 | info |
| ok | async: a note asking for tier C is rendered by it | 1 span(s), 1 call(s) | ≥ 1 |
| ok | final: a note failing a gate on A is re-rendered with B, the result says so | t0 A→B (formant) | fallback (preview: 1 failing gate(s), only reported) |
| ok | speed: one 1 s note edit (preview, min of 15) | 7,59 ms | ≤ 15 (median 10.3 ms, machine shared) |
| ok | speed: 100 edited notes of a 3-minute take (final, tier A, min of 2) | 658 ms | ≤ 2000 |

### world

| | Zeile | Wert | Grenze |
|---|---|---|---|
| Lücke | formants F1–F3 after ±200 ct, worst shift where the metric is trusted (80 of 180) | 12,8 % | ≤ 5 |
| · | formants: worst trusted case | e 330 Hz +200 ct vibrato F1: 12,8 % |  |
| · | formants after ±200 ct at 110 Hz: trusted 37 of 60, worst | 1,92 % | measured |
| · | formants after ±200 ct at 220 Hz: trusted 27 of 60, worst | 5,52 % | measured |
| · | formants after ±200 ct at 330 Hz: trusted 16 of 60, worst | 12,8 % | measured |
| · | formants after ±200 ct, F1: trusted 3 of 60, worst | 12,8 % | measured |
| · | formants after ±200 ct, F2: trusted 32 of 60, worst | 5,52 % | measured |
| · | formants after ±200 ct, F3: trusted 45 of 60, worst | 3,11 % | measured |
| · | formants after ±200 ct, median shift (trusted) | 0,448 % | measured |
| · | formants after ±200 ct, worst reading incl. untrusted | 24,3 % | measured |
| · | formants: worst reading incl. untrusted at | u 330 Hz +200 ct vibrato F2 |  |
| · | formants after analysis/synthesis alone, worst shift | 9,84 % | measured |
| · | envelope at the target harmonics < 5 kHz vs the reference, RMS: median | 1,99 dB | measured |
| · | envelope at the target harmonics < 5 kHz vs the reference, RMS: worst | 4,78 dB | measured |
| ok | pitch after ±200 ct, mean error (a, all f0) | 0,077 ct | ≤ 1 |
| · | identity (target = cents): log-spectral distance | 3,02 dB | measured |
| · | identity: SNR | 1,29 dB | measured |
| · | identity: level | −0,011 dB | measured |
| · | identity: the vocoder's own level (level following off) | 1,30 dB | measured |
| · | identity, level following off: log-spectral distance | 3,13 dB | measured |
| ok | identity: pitch, mean offset | 0,0056 ct | ≤ 1 |
| · | identity: pitch, RMS per frame | 1,53 ct | measured |
| · | round trip +50/−50 ct: log-spectral distance | 3,75 dB | measured |
| · | round trip: SNR | 1,84 dB | measured |
| · | round trip: level | −0,010 dB | measured |
| ok | round trip: pitch back, mean offset | 0,039 ct | ≤ 1 |
| · | round trip: pitch, RMS per frame | 1,72 ct | measured |
| ok | unvoiced frames: samples not bit-exact | 0 | 0 of 69600 |
| ok | formant shift +2 st: F1, F2 rise, lowest (trusted 7 of 20) | 11,0 % | 12 ± 3 |
| Lücke | formant shift +2 st: F1, F2 rise, highest | 16,8 % | 12 ± 3 |
| · | formant shift: farthest case | u 220 Hz F2 |  |
| · | formant shift +2 st: left against the fresh voice, worst | 4,92 % | measured |
| ok | a4 = 442 Hz, +100 ct: pitch error | 0,004 ct | ≤ 1 |
| ok | 45 Hz -150 ct: pitch error | 0,0014 ct | ≤ 1 |
| · | 45 Hz -150 ct: level | −0,035 dB | measured |
| ok | 55 Hz +120 ct: pitch error | 0,0054 ct | ≤ 1 |
| · | 55 Hz +120 ct: level | 0,025 dB | measured |
| ok | 880 Hz -120 ct: pitch error | 0,0063 ct | ≤ 1 |
| · | 880 Hz -120 ct: level | −0,00055 dB | measured |
| ok | 1100 Hz +80 ct: pitch error | 0,014 ct | ≤ 1 |
| · | 1100 Hz +80 ct: level | 0,00072 dB | measured |
| ok | speed: 1 s note at 55 Hz, analysis + synthesis (fastest of 5) | 168 ms | ≤ 250 |
| · | speed at 55 Hz: CPU time (median of 5) | 187 ms | measured |
| · | speed at 55 Hz: analysis / synthesis (last run) | 165 / 19 ms | measured |
| ok | speed: 1 s note at 110 Hz, analysis + synthesis (fastest of 5) | 103 ms | ≤ 250 |
| · | speed at 110 Hz: CPU time (median of 5) | 110 ms | measured |
| · | speed at 110 Hz: analysis / synthesis (last run) | 95 / 10 ms | measured |
| ok | speed: 1 s note at 220 Hz, analysis + synthesis (fastest of 5) | 105 ms | ≤ 250 |
| · | speed at 220 Hz: CPU time (median of 5) | 110 ms | measured |
| · | speed at 220 Hz: analysis / synthesis (last run) | 91 / 15 ms | measured |
| ok | speed: 1 s note at 330 Hz, analysis + synthesis (fastest of 5) | 107 ms | ≤ 250 |
| · | speed at 330 Hz: CPU time (median of 5) | 109 ms | measured |
| · | speed at 330 Hz: analysis / synthesis (last run) | 96 / 20 ms | measured |

### codec

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | FLAC 16-bit round trip: differing samples (10 signals) | 0 | 0 |
| ok | FLAC 16-bit STREAMINFO MD5 wrong | 0 | 0 |
| ok | FLAC 24-bit round trip: differing samples (10 signals) | 0 | 0 |
| ok | FLAC 24-bit STREAMINFO MD5 wrong | 0 | 0 |
| · | FLAC size / PCM size, synthVoice 24-bit mono (−66 dBFS floor) | 0,633 | written |
| · | FLAC size / PCM size, synthVoice 16-bit mono (dithered) | 0,449 | written |
| · | FLAC MB per minute, 48 kHz 24-bit mono synthVoice | 5,47 MB | written (WAV: 8.64) |
| ok | FLAC encode, 3 min mono 48 kHz 24-bit (best of 3) | 1,00 s | ≤ 2 |
| ok | FLAC decode, 3 min mono 48 kHz 24-bit (best of 3) | 0,206 s | ≤ 1 |
| ok | FLAC 3 min round trip: differing samples | 0 | 0 |
| ok | ffmpeg decodes our FLAC (strict CRC): errors / differing files of 14 | 0 / 0 | 0 / 0 |
| ok | our decoder on ffmpeg FLAC (7 settings): errors / differing of 70 | 0 / 0 | 0 / 0 |
| ok | ffmpeg STREAMINFO MD5 ≠ ours (same samples) | 0 | 0 |
| ok | WAV float32 round trip: largest difference | 0 | 0 (exact) |
| ok | WAV pcm24 round trip: largest error | 0,500 LSB | ≤ 1 |
| ok | WAV pcm16 round trip without dither: largest error | 0,500 LSB | ≤ 1 |
| ok | WAV pcm16 with TPDF dither: RMS error (TPDF + rounding ≈ 0.5) | 0,498 LSB | 0.4 … 0.6 |
| ok | WAV pcm16 with TPDF dither: largest error (bound 1.5) | 1,46 LSB | < 1.5 |
| ok | WAV pcm16 of a 16-bit signal: bit-exact (no second dither) | 0 LSB | 0 |
| ok | WAV EXTENSIBLE 24-bit with odd LIST, bext, JUNK: differing samples | 0 | 0 |
| ok | WAV from ffmpeg (u8, s16, s24, s32, f32, f64; stereo and 6 ch): worst error | 0,992 LSB | ≤ 1 |
| ok | MP3 encode, 3 min stereo 44.1 kHz 192 kbit/s (best of 3) | 2,79 s | ≤ 6 |
| ok | MP3 3 min at 192 kbit/s: bytes as bit rate (incl. info frame) | 192 kbit/s | ≈ 192 |
| ok | MP3 rejects 3 channels with a code | mp3-channels | mp3-channels |
| · | MP3 stereo 44.1 kHz 128 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 34,1 dB | written |
| ok | MP3 stereo 44.1 kHz 192 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 40,3 dB | ≥ 20 |
| · | MP3 stereo 44.1 kHz 256 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 43,2 dB | written |
| · | MP3 stereo 44.1 kHz 320 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 45,2 dB | written |
| ok | MP3 mono 44.1 kHz 192 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 47,9 dB | ≥ 20 |
| · | MP3 stereo 48 kHz 128 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 34,7 dB | written |
| ok | MP3 stereo 48 kHz 192 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 40,5 dB | ≥ 20 |
| · | MP3 stereo 48 kHz 256 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 43,2 dB | written |
| · | MP3 stereo 48 kHz 320 kbit/s, two sung voices: SNR after ffmpeg (worst channel) | 44,6 dB | written |
| ok | MP3 decoded by ffmpeg (strict): files with errors of 9 | 0 | 0 |
| ok | MP3 decoded length − input length, worst (info tag: delay and padding) | 0 samples | ≤ 1152 (one frame) |
| ok | MP3 decoded vs input: lag of the best SNR, worst | 0 samples | 0 |
| ok | MP3 without the info frame: ffmpeg errors / delay found | 0 / 1057 samples | 0 / 1057 |
| ok | MP3 of 0, 1 and 1000 samples: files wrong (errors or length) | 0 | 0 |
| · | MP3 pre-echo before percussive hits (long blocks only), 192 kbit/s | −45,8 dB re hit | written |
| ok | MLS orders 2–20: circular autocorrelation not two-valued; 21–24 unbalanced | 0 | 0 |
| ok | sweep 20 Hz–20 kHz 1 s: first/last sample (10 ms fades) | 0 | 0 |
| ok | latency, MLS order 16, clean delays 0 / 37.3 / 480.6 / 12345.25: worst error | 0,012 samples | ≤ 0.1 |
| ok | latency, MLS order 16, 100 Hz–8 kHz + noise at 10 dB SNR: worst error | 0,009 samples | ≤ 0.1 |
| ok | latency, MLS order 16, band-limited and noisy: lowest clarity | 68,2 | ≥ 3 |
| ok | latency, sweep 1 s, clean delays 0 / 37.3 / 480.6 / 12345.25: worst error | 0,00001 samples | ≤ 0.1 |
| ok | latency, sweep 1 s, 100 Hz–8 kHz + noise at 10 dB SNR: worst error | 0,010 samples | ≤ 0.1 |
| ok | latency, sweep 1 s, band-limited and noisy: lowest clarity | 11,9 | ≥ 3 |
| ok | summarizeRuns: median of runs (one outlier, one with clarity 2.5) | 481 samples | 480.55, used 4 |
| ok | summarizeRuns: spread of the middle three of five | 0,0021 ms | 0.00208 |
| ok | drift ±50 / 7.3 / 0 ppm over 60 s (band-limited, noisy): worst error | 0,0035 ppm | ≤ 2 |
| ok | drift: lowest confidence | 0,981 | > 0.5 |
| ok | drift +50 ppm after correctDrift: remaining | 0,0041 ppm | ≤ 2 |
| · | drift test of 60 s (resampling + estimate), per case | 1,59 s | written |
| · | bleed correlation, take without leak (other voices + click in the phones) | 0,0033 | written |
| · | bleed correlation, take without leak, the phones play the sung melody | 0,0079 | written |
| ok | bleed correlation, leak -17.4 dB re voice | 0,097 | > 5 × without |
| ok | bleed lag found, leak -17.4 dB (at 70 samples, band-passed) | 72,0 samples | 65 … 85 |
| ok | removeBleed, 60 s take, leak -17.4 dB re voice: bleed reduced | 22,4 dB | ≥ 15 |
| · | removeBleed, 60 s take, 512 taps: time | 1,63 s | written |
| ok | bleed correlation, leak -23.4 dB re voice | 0,049 | > 5 × without |
| ok | bleed lag found, leak -23.4 dB (at 70 samples, band-passed) | 72,0 samples | 65 … 85 |
| ok | removeBleed, 60 s take, leak -23.4 dB re voice: bleed reduced | 16,4 dB | ≥ 15 |
| · | removeBleed, leak -16.8 dB swinging ±3 dB at 0.07 Hz: fixed filter / NLMS μ 0.002 | 12,2 / 12,1 dB | written |
| ok | removeBleed on a take without bleed: voice SNR change (room noise −62 dBFS) | 1,2e-8 dB | < 0.5 |

### mix

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | Tech 3341 case 1: 1 kHz −23 dBFS stereo | −23,0 LUFS | −23.0 ± 0.1 |
| ok | 1 kHz −20 dBFS stereo | −20,0 LUFS | −20.0 ± 0.1 |
| ok | Tech 3341 case 2: 1 kHz −33 dBFS | −33,0 LUFS | −33.0 ± 0.1 |
| ok | Tech 3341 case 3: −36/−23/−36 dBFS (relative gate) | −23,0 LUFS | −23.0 ± 0.1 |
| ok | Tech 3341 case 4: −72/−36/−23/−36/−72 dBFS (both gates) | −23,0 LUFS | −23.0 ± 0.1 |
| ok | Tech 3341 case 5: −26/−20/−26 dBFS | −23,0 LUFS | −23.0 ± 0.1 |
| ok | alternating −36 / −26 dBFS (5 s each) against the gating rules | 0,0067 LU | ± 0.1 (expected -28.60) |
| ok | K-weighting formula vs the BS.1770 48 kHz table (max coefficient error) | 9,6e-12 | < 1e-5 |
| ok | true peak: 0 dBFS samples, fs/4 sine at 45° (inter-sample peak) | 3,13 dBTP | +3.0 ± 0.2 (sample peak 0.00 dBFS) |
| ok | true peak: 997 Hz sine at amplitude 0.5 | −6,02 dBTP | −6.02 ± 0.1 |
| ok | true peak: 20 kHz sine at amplitude 0.5 (interpolator near Nyquist) | −6,24 dBTP | −6.02 ± 0.5 |
| ok | null: every stage off, 0 dB, centre → L = R = x·cos(π/4) | 0 | = 0 (bit exact) |
| ok | null: sends at −120 dB come back empty | 0 samples | 0 |
| ok | pan law: hard left keeps the power (L² + R²) | 0 dB | 0 ± 0.01 |
| ok | high-pass 100 Hz (4th order) at 100 Hz | −3,01 dB | −3.0 ± 0.1 |
| ok | high-pass 100 Hz (4th order) at 50 Hz | −24,1 dB | −24 ± 0.5 |
| ok | EQ lead preset at 3.2 kHz (presence +2 dB) | 2,00 dB | +2 ± 0.5 |
| ok | EQ lead preset at 1 kHz (untouched) | 0,056 dB | 0 ± 0.5 |
| ok | compressor: 12 dB over the threshold at 4:1 → 9 dB less | 9,03 dB | 9 ± 0.3 |
| ok | leveling: phrases 12 dB apart, amount 0.5 → apart | 6,00 dB | 6 ± 1 (before 12.0 dB) |
| ok | leveling: gains stay within ±6 dB | 5,96 dB | ≤ 6 |
| ok | denoise: −45 dBFS white noise, 3 s room tone → noise in pauses down | 12,0 dB | 10 … 12 |
| ok | denoise: voiced level change (worst note) | 0,011 dB | < 0.5 |
| ok | denoise: the profile came from the room tone | room | room |
| ok | denoise: musical noise — kurtosis ratio of the residual (pauses) | 1,20 | ≤ 1.35 (log ratio ≤ 0.3) |
| · | denoise: profile from the take itself → noise in pauses down | 12,0 dB | measured (profile: take) |
| ok | breaths (4) lowered by the set 8 dB (worst deviation) | 1,5e-8 dB | ≤ 0.5 |
| ok | breaths: consonants (unvoiced) untouched (worst) | 2,8e-8 dB | ≤ 0.2 |
| ok | breaths from BREATH frames (features fallback) | 4,00 breaths | 4, within 10 ms |
| ok | de-esser: a burst 8 dB above the voice's typical sibilance → down | 4,78 dB | ≥ 4 |
| · | de-esser: typical sibilants (largest reduction) | 0,656 dB | measured |
| ok | de-esser: vowels unchanged (worst note) | 0,000002 dB | ≤ 0.1 |
| ok | declick: a clean voice is left alone (detections, max change) | 0 events | 0 (max change 0.0e+0) |
| ok | declick: clicks found (5 in pauses, 5 in vowels) | 10,0 of 10 | ≥ 9 |
| ok | declick: click error energy against the clean voice reduced | 21,7 dB | ≥ 15 |
| ok | plosive: low burst (< 160 Hz) against the static high-pass alone | 10,9 dB | ≥ 6 |
| ok | plosive: detections (one burst; the low sung onset is not one) | 1,00 | 1 |
| ok | plosive: vowels unchanged (worst) | 0 dB | ≤ 0.1 |
| ok | saturation ×2: alias energy off the harmonics (7 kHz, drive 1) | −25,9 dB | ≤ base rate − 10 (base rate -13.3 dB) |
| ok | saturation: a −40 dBFS signal passes at unity | −0,0095 dB | 0 ± 0.05 |
| ok | reverb IRs: RT60 at 500 Hz and 2 kHz against the design (worst) | 5,06 % | ≤ 10 (room 500 Hz 0.69 s, room 2000 Hz 0.57 s, plate 500 Hz 1.76 s, plate 2000 Hz 1.85 s, hall 500 Hz 2.29 s, hall 2000 Hz 1.95 s) |
| ok | reverb: correlation of the ears in the tail (plate) | −0,0078 | /ρ/ < 0.3 |
| ok | reverb: FFT convolution against the direct sum (max error) | −146 dB | < −100 |
| ok | delay: echoes of an impulse at 100 ms and 200 ms | 0 samples | ≤ 2 |
| ok | VP kick thump: energy < 120 Hz on kicks (least, 6 thumps) | 2,87 dB | ≥ +1 |
| ok | VP kick thump: snares unchanged below 120 Hz (worst) | 0 dB | ≤ 0.1 |
| ok | VP kick finder (no hits given): thumps on the 6 kicks, none elsewhere | 6,00 thumps | 6 (6 on kicks) |
| ok | VP transient shaper (attack 0.5): crest factor of kicks and snares rises (least) | 1,21 dB | > 0.5 |
| ok | sub-octave: follows f0/2 per cycle (95th percentile, vibrato ±30 ct) | 1,94 ct | ≤ 5 (max 2.20, 136 cycles) |
| ok | sub-octave: level against the voice at −8 dB (worst note) | 0,106 dB | ≤ 1 |
| ok | demo export: integrated loudness of the mix | −14,0 LUFS | −14.0 ± 0.3 (reported -14.007) |
| ok | demo export: true peak of the mix | −1,02 dBTP | ≤ −1.0 (reported -1.020) |
| ok | true peak: screened scan against the exhaustive one (demo mix) | 0 dB | 0 (exhaustive -1.020 dBTP) |
| · | true peak: ideal band-limited 4× interpolation of the demo mix (near-Nyquist under-read of a 4× meter) | −0,391 dBTP | measured (meter -1.02 dBTP) |
| · | demo export: limiter gain reduction / normalisation | 1,18 dB | measured (gain 2.3 dB, LRA 2.3 LU) |
| ok | master target: not normalised | 0 dB | 0 |
| ok | master target: true peak | −2,14 dBTP | ≤ −1.0 (reported -2.138) |
| ok | solo wins: the bus plays only the soloed track | 0 | 0 |
| ok | limiter: true peak after limiting a signal at 3.6 dBTP | −1,02 dBTP | ≤ −1.0 |
| ok | limiter: a signal under the ceiling passes unchanged | 0 | 0 (bit exact) |
| ok | speed: processTrack, 3 min mono 48 kHz, default lead chain (with sends) | 818 ms | ≤ 1500 (best of 2) |
| · | speed: processTrack, 3 min, every stage on (saturation too) | 1248 ms | measured |
| ok | speed: processBus, 8 tracks × 3 min (plate, delay, glue, demo) | 1036 ms | ≤ 1500 (best of 2) |
| · | speed: that bus — loudness and true peak | −14,0 LUFS | measured (-2.59 dBTP) |

### engine

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | ring: random interleavings, frames out of order or wrong | 0 | = 0 of 400 000 (2 ch, across the 2^32 wrap) |
| ok | ring: overflow counts the frames that did not fit | 144 frames | = 144 (200 + 200 into 256) |
| ok | ring: two threads flat out, frames wrong or lost | 0 | = 0 of 4 000 000 (2 ch, ring of 4096) |
| · | ring: two threads flat out, throughput | 1154 × real time | information |
| ok | ring: real-time producer, consumer polling every 10 ms — dropped | 0 frames | = 0 (3 s, 128-frame quanta) |
| ok | chunks: files of a 3.50 s take (1 s chunks + 2 journal slots) | 6,00 files | 0..3.f32 (192 000 B each, last shorter) + journal-0/1.json |
| ok | recovery: finished take rebuilt bit-exact | 168000 frames | = 168000, max /Δ/ = 0 |
| ok | recovery: take interrupted midway — audio lost after the last flush | 140 ms | ≤ 256 ms (flush every ¼ s), the rest bit-exact |
| ok | recovery: two interleaved channels apart again | 2,00 channels | bit-exact |
| ok | recovery: newest journal slot torn → the other slot is used | 168000 frames | = 168000 |
| ok | recovery: missing middle chunk filled with silence, time line kept | 48000 frames | = 48000 missing, length unchanged |
| ok | chunks: store fails mid-take → goes on in memory, take whole | 168000 frames | = 168000, one warning |
| ok | recovery: takes found on opening, discarded after saving | 3,00 takes | take-a, take-crash, take-st → without take-crash |
| ok | recovery: a take being written (Web Lock) is left alone | 1,00 takes | take-st while take-a is held → both after |
| ok | recovery: files that cannot be read yet → not offered, never silence | 0 takes | = 0 offered; reading throws |
| ok | writer: chunks + meters per second of audio | 5,35 ms/s | ≤ 20 ms/s (< 2 % of a core) |
| ok | transport: count-in 1 bar 4/4 at 120 | 2,00 s | = 2 |
| ok | transport: count-in 2 bars 6/8 at ♩ = 90 | 4,00 s | = 4 |
| ok | transport: count-in 2 bars 3/4 at 100 | 3,60 s | = 3.6 |
| ok | transport: pre-roll rounded up to whole beats | 1,50 s | 1.2 s at 120 → 1.5 |
| ok | transport: punch plan (ref 1 s, count-in 2 s, pre-roll 2 s, 10–20 s) | 15,5 s (τ stop) | lead 3, play from 8, record τ 1 → 15.5, punch 10–20 |
| ok | transport: session ↔ transport time round trip | 0 s | ≤ 1e-9 |
| ok | transport: take placed with the latency taken off | 5,99 s | = 8 − 2 − 0.012 = 5.988 |
| ok | transport: cycle 4–8 s × 3 → lanes on the right session time | 0,011 samples | 3 lanes, each sample within ±1 of its session time |
| ok | transport: cycle stopped 0.3 s into pass 3 → that pass left out | 2,00 lanes | = 2 (a pass needs ≥ 0.5 s) |
| ok | transport: punch into a comp splits the lane underneath | 3,00 segments | a −2–10 · b 10–20 · a 20–30 |
| ok | transport: auto-stop after 3 s of silence (only after singing) | 5,98 s | ≈ 6 (sang 2–3 s) |
| ok | meters: inter-sample peak sine (fs/4, 45°) — sample peak | −3,01 dBFS | ≈ −3.01 |
| ok | meters: inter-sample peak sine — true peak (4× polyphase) | −0,078 dBTP | 0 ± 0.3 |
| ok | meters: 997 Hz sine at −6.02 dBFS — RMS | −9,03 dBFS | −9.03 ± 0.05 |
| ok | meters: 997 Hz sine at −6.02 dBFS — true peak | −6,02 dBTP | −6.02 ± 0.1 |
| ok | meters: clip held until reset (2 ch) | 1,00 | held, then cleared |
| ok | meters: levels of a finished take (true peak) | −0,078 dBTP | 0 ± 0.3 |
| ok | gain advice: peaks around −12 dBFS (7 cases) | 0 wrong | = 0 |
| ok | room tone: −60 dBFS noise floor measured | −60,0 dBFS | −60 ± 1, no warning |
| ok | room tone: −50 dBFS → warning (above −55) | −50,0 dBFS | warning |
| ok | room tone: a 0.2 s cough does not raise the floor | −62,0 dBFS | ≤ −60 |
| ok | room tone: mains hum named | 50,0 Hz | = 50, key hum |
| ok | monitor: reverb impulse decays | −73,7 dB | ≤ −40 (last vs first 100 ms) |
| ok | live: tracker keeps up — frames, none skipped | 1707 frames | = 1707, 0 skipped |
| ok | live: tracker at 140 % of real time — the live view skips | 64,3 % of audio | ≈ 64 % skipped (half a core), frame times exact |
| ok | live: real LiveTracker through the feed — frames per second | 98,3 frames/s | ≥ 95 (10 ms frames), none skipped |
| ok | live: real LiveTracker through the feed — median pitch error | 0,0058 ct | ≤ 10 on voiced frames |
| · | live: real LiveTracker cost | 15,9 ms/s | information |
| ok | live: a failing tracker switches the live view off | 1,00 | off, no error |
| ok | headphone mix: levels, constant-power pan, mute, offsets | 1,00 | exact sums |
| ok | headphone mix: a source cut to a loop span (zero-padded) | 0 | sample 10 = 0, 11 = 1 |
| ok | calibration: simulated loopback, 1234 samples | 1234 samples | 1234 ± 1 |
| ok | calibration: same, capture began later (frame bookkeeping) | 1234 samples | 1234 ± 1 |
| ok | calibration: five runs summarised | 25,7 ms | 25.708 ms, verdict good |
| ok | calibration: unclear runs → "unclear" | 2,00 runs used | < 3 → unclear |
| ok | calibration: drift of a capture running 25 ppm fast | 25,0 ppm | 25 ± 3 |
| ok | calibration: device profile written | 25,7 ms | latency, spread, drift, date |
| ok | bleed: none / some / much of the mix in the take | 0,099 corr. | none < mild < clear (none < … < clear) |
| ok | bleed: nothing played → no bleed | 0 corr. | = 0 |
| ok | recovery: a measured drift is corrected on the take | 95996 frames | 96000 × (1 − 40e-6) ± 2 |
| ok | caps: Chrome/Edge, Firefox, Safari, Android app, http, isolated | studio/reduced/reduced/rough | studio/reduced/reduced/rough, path port (sab when isolated) |
| ok | caps: the writer worker adds what only workers see (OPFS sync) | 1,00 | opfsSync from the worker |
| ok | ready: "everything ready" check (13 situations) | 0 wrong | = 0 |
| ok | words: engine keys present in en, de, pl | 71,0 keys | all present |

### models

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | npm packages in the Cantorium/music code, transitively (21: react, loose-envify, js-tokens, onnxruntime-web, flatbuffers, guid-typescript, long, onnxruntime-common, platform, protobufjs, @protobufjs/aspromise, @protobufjs/base64, @protobufjs/codegen, @protobufjs/eventemitter, @protobufjs/fetch, @protobufjs/float, @protobufjs/path, @protobufjs/pool, @protobufjs/utf8, @types/node, undici-types) | all permissive | MIT/BSD/Apache/ISC/zlib/0BSD/Unlicense |
| ok | licence check catches GPL behind MIT and LGPL, accepts "MIT OR GPL" (self-test) | caught | caught |
| ok | every imported npm package is listed in the registry's code list (the licence panel) | all listed | all listed |
| ok | code list: every licence permissive or our own implementation | 23 entries | all |
| ok | onnxruntime-web imported only as types (runtime loaded from cantorium/models/ort/) | types only | types only |
| ok | registry: 9 models with licence, source, size, sha256, nonCommercial, input format; NC → permissive fallback | complete | complete |
| ok | every model's about / attribution (/ reason) text in en, de, pl | all there | all there |
| ok | registry and code list: no GPL/AGPL/LGPL anywhere | none | none |
| ok | public/cantorium/models: 11 model files (586.2 MB with the runtime) — each in the registry with size and sha256 | all registered | all registered |
| ok | public/cantorium/models/ort: 6 runtime files = onnxruntime-web 1.31.1 dist (MIT) | identical | identical |
| ok | public/cantorium/models is git-ignored (.gitignore "*") | yes | yes |
| ok | registry RUNTIME matches node_modules/onnxruntime-web | matches | matches |
| ok | NC switched off: no NC model is chosen, every task has a path (f0: fcpe, vocoder: tier-b, denoise: deepfilternet3, align: classifier) | none NC | none NC |
| ok | NC allowed (default): tier C and lyrics option A are chosen | pc-nsf-hifigan, mms-fa | pc-nsf-hifigan, mms-fa |
| ok | settings parse field by field (bad backend → auto, unknown ids dropped) | {"allowNonCommercial":false,"backend":"auto","off":["fcpe"]} | NC off, auto, [fcpe] |
| ok | size budget base (no runtime) | 0 MB | ≤ 0 MB |
| ok | size budget f0-live (wasm + swiftf0) | 15,1 MB | ≤ 16 MB |
| ok | size budget f0-offline (wasm + swiftf0, fcpe) | 62,9 MB | ≤ 64 MB |
| ok | size budget f0-robust (webgpu + rmvpe) | 215 MB | ≤ 220 MB |
| ok | size budget render-A (no runtime) | 0 MB | ≤ 0 MB |
| ok | size budget render-B (no runtime) | 0 MB | ≤ 0 MB |
| ok | size budget render-C (webgpu + pc-nsf-hifigan) | 85,5 MB | ≤ 90 MB |
| ok | size budget denoise (wasm + deepfilternet3) | 23,5 MB | ≤ 25 MB |
| ok | size budget align-A (webgpu + mms-fa) | 270 MB | ≤ 280 MB |
| ok | mixed-radix FFT 960: max error against the direct DFT / round trip | 4,10e-11 / 1,96e-15 | < 1e-9 |
| · | mixed-radix FFT 960: time per transform | 0,144 ms | measured |
| ok | archives: ZIP (stored, deflated) and TAR entries read back bit-exact | exact | exact |
| ok | loader sha256 (crypto.subtle) = node:crypto | equal | equal |
| ok | Polish romanised with the syllable kept per letter | zmilujsiez [0001112223] | zmilujsiez |
| ok | CTC Viterbi alignment on known emissions | 3-5 8-12 15-15 | 3-5 8-12 15-15 |
| ok | CTC: a doubled letter needs a blank between (two spans) | 2,00 spans | 2 |
| ok | DeepFilterNet frame with an identity network: output = input (STFT, ERB, deep filter, chunks) | −153 dB | < −90 |
| ok | DeepFilterNet ERB bands: 32 bands, ≥ 2 bins, 481 bins in all | 32 / 2 / 481 | 32 / 2 / 481 |
| · | f0 pyin: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 0,358 ct | ≤ 3 (pitch target) |
| · | f0 pyin: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 26 / 0 / 0 of 26 | measured |
| · | f0 pyin: frames found in the stable parts | 100 % | measured |
| · | f0 pyin: voicing F-measure / octave errors | 0,995 / 0,00 % | measured |
| · | f0 pyin: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,019 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 pyin: time per minute of 48 kHz audio (JS) | 0,308 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| · | f0 swiftf0: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 29,9 ct | ≤ 3 (pitch target) |
| · | f0 swiftf0: stable notes within ±3 ct / off by > 50 ct / without pitch (42 Hz, 45 Hz) | 18 / 0 / 3 of 26 | measured |
| · | f0 swiftf0: frames found in the stable parts | 85,4 % | measured |
| · | f0 swiftf0: voicing F-measure / octave errors | 0,947 / 0,00 % | measured |
| · | f0 swiftf0: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,059 Hz / 47,3 % | ±0.2 Hz / ±10 % |
| · | f0 swiftf0: time per minute of 48 kHz audio (ORT WASM, 1 thread) | 1,49 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| · | f0 crepe-tiny: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 16,2 ct | ≤ 3 (pitch target) |
| · | f0 crepe-tiny: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 15 / 1 / 0 of 26 | measured |
| · | f0 crepe-tiny: frames found in the stable parts | 99,5 % | measured |
| · | f0 crepe-tiny: voicing F-measure / octave errors | 0,989 / 1,65 % | measured |
| · | f0 crepe-tiny: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,019 Hz / 38,7 % | ±0.2 Hz / ±10 % |
| · | f0 crepe-tiny: time per minute of 48 kHz audio (ORT WASM, 1 thread) | 57,0 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| · | f0 fcpe: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 42 Hz) | 28,8 ct | ≤ 3 (pitch target) |
| · | f0 fcpe: stable notes within ±3 ct / off by > 50 ct / without pitch (42 Hz, 1200 Hz) | 19 / 2 / 3 of 26 | measured |
| · | f0 fcpe: frames found in the stable parts | 87,5 % | measured |
| · | f0 fcpe: voicing F-measure / octave errors | 0,950 / 0,00 % | measured |
| · | f0 fcpe: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,017 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 fcpe: time per minute of 48 kHz audio (ORT WASM, 1 thread) | 7,25 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| · | f0 rmvpe: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 10,4 ct | ≤ 3 (pitch target) |
| · | f0 rmvpe: stable notes within ±3 ct / off by > 50 ct / without pitch (1200 Hz) | 21 / 1 / 1 of 26 | measured |
| · | f0 rmvpe: frames found in the stable parts | 91,7 % | measured |
| · | f0 rmvpe: voicing F-measure / octave errors | 0,963 / 0,91 % | measured |
| · | f0 rmvpe: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,019 Hz / 8,5 % | ±0.2 Hz / ±10 % |
| · | f0 rmvpe: time per minute of 48 kHz audio (ORT WASM, 1 thread) | 16,5 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| ok | f0 pyin+swiftf0: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 0,358 ct | ≤ 3 (pitch target) |
| · | f0 pyin+swiftf0: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 26 / 0 / 0 of 26 | measured |
| · | f0 pyin+swiftf0: frames found in the stable parts | 100 % | measured |
| · | f0 pyin+swiftf0: voicing F-measure / octave errors | 0,993 / 0,00 % | measured |
| · | f0 pyin+swiftf0: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,016 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 pyin+swiftf0: time per minute of 48 kHz audio (both) | 1,68 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| ok | f0 pyin+crepe-tiny: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 0,358 ct | ≤ 3 (pitch target) |
| · | f0 pyin+crepe-tiny: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 26 / 0 / 0 of 26 | measured |
| · | f0 pyin+crepe-tiny: frames found in the stable parts | 100 % | measured |
| · | f0 pyin+crepe-tiny: voicing F-measure / octave errors | 0,994 / 0,00 % | measured |
| · | f0 pyin+crepe-tiny: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,019 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 pyin+crepe-tiny: time per minute of 48 kHz audio (both) | 42,4 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| ok | f0 pyin+fcpe: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 0,358 ct | ≤ 3 (pitch target) |
| · | f0 pyin+fcpe: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 26 / 0 / 0 of 26 | measured |
| · | f0 pyin+fcpe: frames found in the stable parts | 100 % | measured |
| · | f0 pyin+fcpe: voicing F-measure / octave errors | 0,993 / 0,00 % | measured |
| · | f0 pyin+fcpe: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,015 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 pyin+fcpe: time per minute of 48 kHz audio (both) | 5,96 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| ok | f0 pyin+rmvpe: center error on stable notes 42–1200 Hz (max over notes found and within 50 ct; worst at 45 Hz) | 0,358 ct | ≤ 3 (pitch target) |
| · | f0 pyin+rmvpe: stable notes within ±3 ct / off by > 50 ct / without pitch (none) | 26 / 0 / 0 of 26 | measured |
| · | f0 pyin+rmvpe: frames found in the stable parts | 100 % | measured |
| · | f0 pyin+rmvpe: voicing F-measure / octave errors | 0,993 / 0,00 % | measured |
| · | f0 pyin+rmvpe: vibrato rate / extent error via decompose (max; 0 notes without vibrato found) | 0,015 Hz / 8,9 % | ±0.2 Hz / ±10 % |
| · | f0 pyin+rmvpe: time per minute of 48 kHz audio (both) | 16,5 s/min | 3 min ≤ 15 s → ≤ 5 s/min |
| ok | SwiftF0: 30 s windows with context = one pass (max pitch difference, 40 s note) | 0,000069 ct | < 0.5 |
| · | tier C (PC-NSF-HiFiGAN): pitch after ±200 ct, vowels a e i o u at 131–262 Hz (max) | 0,057 ct | ±5 |
| · | tier C: formants F1–F3 (LPC) vs a synthesised reference at the target pitch, ±200 ct (median / worst) | 2,5 % / 168,5 % (o F2) | ±5 % (tiers A, B target) |
| · | tier C: formants F1–F3 (LPC) of the output vs the input — formants kept (median / worst) | 1,4 % / 42,3 % (u F1) | measured |
| · | tier C: copy synthesis log-spectral distance, voiced frames to 15 kHz (mean) | 10,4 dB | measured |
| · | tier C: real-time factor, ORT WASM 1 thread (WebGPU is the intended backend) | 1,92 × real time | measured |
| · | denoise DeepFilterNet3 (limit 12 dB): noise in the pauses lowered (−45 dBFS noise) | 11,1 dB | ≤ 12–13 |
| · | denoise DeepFilterNet3 (limit 12 dB): SNR on synthetic sung notes before → after (sample by sample) | 34,1 → 9,5 dB | measured |
| · | denoise DeepFilterNet3 (limit 12 dB): level of the synthetic sung notes against the clean voice | −1,74 dB | measured |
| · | denoise DeepFilterNet3: time per minute of 48 kHz audio (ORT WASM, 1 thread) | 3,48 s/min | measured |
| · | denoise DeepFilterNet3 (no limit): noise in the pauses lowered (−45 dBFS noise) | 24,3 dB | measured |
| · | denoise DeepFilterNet3 (no limit): SNR on synthetic sung notes before → after (sample by sample) | 34,1 → 7,0 dB | measured |
| · | denoise DeepFilterNet3 (no limit): level of the synthetic sung notes against the clean voice | −2,14 dB | measured |
| · | MMS aligner: vowel onset error on synthetic syllables (median; synthetic vowels are not speech) | 60,0 ms | measured |
| · | MMS aligner: path score (mean log-probability per frame) | −0,139 | measured |
| · | MMS aligner: time per minute of audio (ORT WASM, 1 thread, 4-bit weights) | 86,1 s/min | measured |

### store

| | Zeile | Wert | Grenze |
|---|---|---|---|
| · | codec in use for takes | flac | FLAC 24-bit (agent codec) |
| ok | studio of an area: the oldest studio row of that area, none elsewhere | yes | yes |
| ok | session: 3 tracks and 4 takes saved, reloaded (order, lanes, comp, guide, voice) | 3 tracks, lanes 2/1/1 | 3 tracks, lanes 2/1/1 |
| ok | take audio round trip, 24-bit: largest sample difference | 0 | 0 (bit-exact) |
| ok | take audio: stored file = the same audio encoded again (bytes) | equal | equal |
| ok | a saved take never changes its audio (file, length, bits, rate refused) | kept | kept |
| · | take file size per minute (48 kHz mono 24-bit, FLAC) | 5,42 MB | WAV 8.6 MB; FLAC about half |
| · | saving a take, per minute of audio (encode + upload + write, in memory) | 348 ms |  |
| ok | deleting a take removes its file and its lane | yes | yes |
| ok | analysis cache round trip: typed arrays and numbers bit-exact (NaN, -0, Infinity kept) | equal | equal |
| · | analysis cache file per minute of take (gzip, byte-shuffled) | 202 KiB | plain JSON 2562 KiB |
| · | analysis cache: save time per minute of take | 71,5 ms |  |
| ok | analysis cache: same version → cached; other version / none / broken → recompute | ok; recompute:version; missing; unreadable | ok; version; missing; unreadable |
| ok | render key: same edits in another key order → same; other edits or tier → other | yes | yes |
| ok | render cache: 5 renders of a take → the 3 newest kept, 2 files removed | 3 kept, +3 files | 3 kept, +3 files |
| ok | render cache: a kept render plays back as stored | yes | yes |
| ok | render cache dropped at once (renders are only a cache) | 3,00 files | 3 |
| ok | undo history: 300 steps saved and restored exactly (250 undo, 50 redo) | equal | equal |
| ok | undo history entry, 300 steps (as stored, JSON before sealing) | 17,4 KiB | whole lists 528 KiB; entry max 4 MiB |
| · | undo history: bytes per step | 59,4 B |  |
| ok | undo history over the entry limit: oldest steps folded, present and redo kept | 48 undo left in 8 KiB | present + 50 redo kept |
| ok | debounced history saving: 3 quick changes → 1 write (take + history together) | 1 write(s) | 1 |
| ok | history whose present differs from the take: kept as undo before the take’s edits | yes | yes |
| ok | a score work’s "recordings in the Cantorium": its session, computed (nothing stored on the Library side) | 1 session, 4 takes | 1 session, 4 takes |
| ok | score file and room tone read back as stored | yes | yes |
| ok | tracks added at a place, moved, removed; the mix saved over the same entry | yes | yes |
| ok | voice profiles listed by name; removing one clears it from its tracks | yes | yes |
| ok | the studio list: one row per session with its tracks and takes, grouped | 3 tracks, 4 takes | 3 tracks, 4 takes |
| ok | score index for the Library, export file name, export read back (other formats refused) | yes | yes |
| ok | sessions grouped by work and number (natural order, newest first) | as expected | Antyfony:-(5) / Musical:-(6),Nr 2(42),Nr 10(1) / -:-(3) |
| ok | JSON alone → import: the structure, takes left out with a warning each | 3 tracks, 0 takes, 6 warnings | 3 tracks, 0 takes |
| ok | ZIP export → import into a second studio: same documents (ids renamed) | equal | equal |
| ok | ZIP export → import: every file bit-for-bit (takes, analysis, room tone, score) | 7 equal | equal |
| · | ZIP export + import of the session (in memory) | 16,6 ms | ZIP 3117 KiB |
| ok | import keeps the undo histories | yes | yes |
| ok | a newer export version is refused, not guessed | newerFormat | newerFormat |
| ok | publish: a Library recording with the whole and 3 voice tracks, files sealed into the Library | 4 tracks (whole/part/part/part) | whole + 3 parts |
| ok | publish: the session records where its mix went (the Library stores no link back) | yes | yes |
| ok | crash recovery: a recovered take saved as a take (its id, its journal), saving again keeps one | yes | yes |
| ok | crash recovery of a cycle take: one take per lane, fixed ids, saving again keeps one of each | yes | yes |
| ok | files follow their entries: none orphaned, none missing; track and session delete take all | clean | clean |
| ok | a document over one envelope (4 MiB) is refused before sending | tooBig | tooBig |

### aibrief

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | fixture: bass voice, its notes, the wrong note | Bas (P4/1), 25 notes, note 9: bar 5 „dum” | a bass voice with lyrics |
| · | bass take analysed (pipeline, end to end) | 0,708 s | 40 s of singing |
| ok | session: title, work, number, mode, A4, score from the Library (ids only) | Wieczór / Pieśni wieczorne / Nr 3, score, 440 Hz, library entry-score | Wieczór / Pieśni wieczorne / Nr 3, score, 440 Hz, library entry-score |
| ok | bass track: role, score voice, the take that counts (analysed) | bass, Bas, lane 1 ok | bass, Bas, lane 1 ok |
| ok | the wrong note: its bar and syllable | bar 5, beat 3, „dum” (dum dum dum), G2 | bar 5, „dum” |
| ok | the wrong note: pitch, sung 25 ct flat | −25,0 ct | −25 ± 6 |
| ok | the wrong note: onset, sung 40 ms late | 41,0 ms | +40 ± 15 |
| ok | the wrong note: the brief rounds the measured values (ct, ms integers) | −24,76 ct → −25, 40,87 ms → 41 | integers |
| ok | the wrong note: open suggestions | timing clear 41 (onsetLate); pitch clear 25 (pitchFlat) | pitch (flat) open |
| ok | a note corrected by hand: the correction and what remains | fix {"ct":10,"byHand":true}, ct 0 → 10 | fix ct +10 by hand, after = ct + 10 |
| ok | bass track: notes listed of sung (only those with something to say) | 4 of 25 | < 25 |
| · | bass track: stats (pitch mean /ct/, onset mean /ms/), open, todo | 1,1 ct, 2,6 ms, open 4 (4 clear), todo 4 |  |
| ok | soprano take without analysis: said as missing | missing | missing |
| ok | analysis of an older version: said as "version", no notes | version | version |
| ok | note limit 1: the clearest problem stays, the cut is counted | 1 kept (t24), cut 3 | 1 kept, cut 3 |
| ok | snapshot: v 2, part studio, one light entry per session, the brief in studio | v 2, studio, 1 entry (session) | v 2, studio, 1 entry (session) |
| ok | snapshot: no audio, no file id (takes, analyses, score) | none | none |
| · | snapshot size (JSON, one session, 2 tracks) | 3,38 KiB |  |
| · | building the brief: first time / again (digests and score kept per tab) | 7 / 1 ms |  |
| · | the wrong note in the brief | {"id":"t9","at":11,78,"bar":"5","beat":3,"syl":"dum","words":"dum dum dum","pitch":"G2","ct":-25,"ms":41,"endMs":-93,"open":[{"kind":"timing","strength":"clear","size":41,"conf":0,84,"why":"onsetLate","values":{"ms":41}},{"kind":"pitch","strength":"clear","size":25,"conf":0,84,"why":"pitchFlat","values":{"cents":25}}]} |  |

### ui

| | Zeile | Wert | Grenze |
|---|---|---|---|
| ok | classes the Cantorium uses (296) styled by no other stylesheet | none | none |
| ok | classes the Cantorium styles (278) used by no other part | none | none |
| ok | custom properties the Cantorium sets (6) set by no other stylesheet | none | none |

### browser

| | Zeile | Wert | Grenze |
|---|---|---|---|
| · | e2e: the real app against a local API and database | skipped | CANTORIUM_E2E=1 with a local API, Vite and LocalDB |
| · | Edge: capabilities (plain page) | noSab | information: gaps on a not isolated page |
| ok | Edge, MessagePort path: take length | 220500 frames | = 5 s × 44100 (exact frames) |
| ok | Edge, MessagePort path: take against the fake microphone | 1,00 corr. | ≥ 0.99 |
| ok | Edge, MessagePort path: worst quarter second (no dropped samples) | 1,000 corr. | ≥ 0.98  |
| ok | Edge, MessagePort path: storage while recording | opfs-sync | opfs-sync (sync handles in the worker) |
| ok | Edge: live meters and pitch while recording | 43,2 meter posts/s | ≤ 60/s; pitch frames 495 (439 voiced) |
| ok | Edge: OfflineAudioContext loopback, 1234 samples (DelayNode) | 1234 samples | 1234 ± 1 |
| ok | Edge: same loopback through the capture worklet + writer | 1234 samples | 1234 ± 1 |
| ok | Edge: renderer killed 3 s into a take → recovered from OPFS | 3,02 s | ≥ 2.57 s (meters said 3.07 s), not complete; found after 0.1 s |
| ok | Edge: recovered take against the fake microphone | 1,00 corr. | ≥ 0.99, worst quarter ≥ 0.98 (0.99994)  |
| ok | Edge: IndexedDB fallback — recorded and found by the recovery | 88200 frames | = 2 s × 44100 (exact), bit-exact, complete |
| ok | Edge: recovery leaves a take alone while recording and until saved (Web Lock) | false/false/true offered | false/false/true (recording / done, unsaved / studio closed) |
| · | Edge: capabilities (COOP/COEP page) | — | information: SharedArrayBuffer available |
| ok | Edge, SharedArrayBuffer ring (COOP/COEP): take length | 220500 frames | = 5 s × 44100 (exact frames) |
| ok | Edge, SharedArrayBuffer ring: take against the fake microphone | 1,00 corr. | ≥ 0.99, worst quarter ≥ 0.98 (0.99958)  |
| ok | Edge: errors in the page | 0 | none |
| ok | ui-edit: incremental preview laid over the copy = a full preview of the same edits (6 steps, largest sample difference) | 0 | ≤ 1e-6; one note +30 ct: whole 55 ms, Δ 0.0e+0; a second note: incremental 13 ms, Δ 0.0e+0; the first again: incremental 10 ms, Δ 0.0e+0; a level edit: incremental 6 ms, Δ 0.0e+0; a region (whole take again): whole 19 ms, Δ 0.0e+0; a note after the region: incremental 7 ms, Δ 0.0e+0 |
| ok | ui-edit: incremental preview of a one-note change (slowest of the incremental steps, Node) | 13,3 ms | < a whole-take preview (30 ms for 12.8 s) |
| ok | ui-edit: keys → actions (undo/redo, play, A/B, tools, nudges, accept/reject, help, zoom) | 16/16 | all |
| ok | ui-edit: pitch tool: snap to the target (±30 ct), else the semitone; whole cents; Alt free | 4/4; drag 1 st → 120 ct, Alt 5 px → 35,7 ct | 4/4; +120 (lands on 7000); +35.7 |
| ok | ui-edit: comp: a phrase taken from another take; its border dragged | A:0-3 B:3-6 A:6-10 | A:0-3 B:3-6 A:6-10; moved → A:0-2.5 B:2.5-6 A:6-10 |
| ok | ui-edit Edge: studio in memory: 3 tracks, 3 of 4 takes analysed by the analysis worker first | 3,00 takes | 3; notes 10/10/10, suggestions 7/8/6; 1.8 s  |
| ok | ui-edit Edge: Edycja opens: the roll drawn, the notes counted | 0,312 s | ≤ 5 s; 10 notes, 3 frames |
| ok | ui-edit Edge: a take not analysed yet: analysed when the editor asks, progress shown per stage | 5,00 stages seen | ≥ 2 (decoded → pitch model → pitch traced → notes found → saving); then 24 notes in 0.9 s |
| ok | ui-edit Edge: suggestions panel: grouped by kind, with reason, size and confidence | 11,0 suggestions | ≥ 1; kinds pitch, interval, level; first: 28 ct sharpClear28 ct73 % sure |
| ok | ui-edit Edge: accept all: the edits and the marks saved with the take | 11,0 accepted | = 11; 6 notes edited; saved in 1.8 s |
| ok | ui-edit Edge: Ctrl+Z takes the acceptance back (edits and marks), Ctrl+Shift+Z brings it again — both saved | undone / redone | undone / redone |
| ok | ui-edit Edge: Ctrl+A, ↑ ↑ ↑, Shift+↑: every note +13 ct, saved | 10,0 notes | all 10 at +13 ct (13 ct) |
| ok | ui-edit Edge: four undos: back to the untouched take | untouched | untouched |
| ok | ui-edit Edge: pitch tool (key 2), drag one semitone up: snapped onto the next semitone | 124 ct | +50…+150, lands 0.02 ct from a semitone (≤ 0.15); tool center, cursor over the note "pitch" |
| ok | ui-edit Edge: pitch tool with Alt: free, no snap | 37,0 ct | 37 ± 5.3 (one pixel = 5.1 ct); canvas top 128.6875→128.6875, view top 7960.71→7960.71 |
| ok | ui-edit Edge: instant preview (tier A) of the last one-note change, in the render worker | 15,0 ms | ≤ 100 ms and incremental ("changed notes only, 15 ms") |
| ok | ui-edit Edge: final render (background, tier B: tier C not installed here) | 73,0 ms | ≤ 5000 for 13 s ("rendered with tier B in 73 ms"); render panel: Instant previewchanged notes only, 15 msFinal renderrendered with tier B in 73 msRenderer per noteA: 2 notesTier C (neural)not installed or not allowed — tier B |
| ok | ui-edit Edge: A/B: B pressed → the original at the output, sample for sample (largest difference over 2.1 s) | -Infinity dBFS | ≤ −120 (exact); button "B: corrected" → aria-pressed true; 164352 samples recorded, peak 0.720; 0 swaps while recording; shift -142080; worst at -1.000 s, 0 samples differ from -1.000 s |
| ok | ui-edit Edge: A/B: B again → the corrected take: differs inside the edited note, equal outside it | −22,4 / −∞ dB rms inside / max outside | inside > −40, outside ≤ −120; 164224 samples, 0 swaps, shift -141696; matched loudness off for this one; outside: 0 samples differ, worst at -1.000 s |
| ok | ui-edit Edge: a preview arriving while playing: taken over on the same time line (unedited stretch across the swap) | −126 dBFS | ≤ −100 (a 12 ms crossfade of equal samples), ≥ 1 swap while recording (1); shift -142080 |
| ok | ui-edit Edge: S splits the selected note at the playhead (one note more), Ctrl+Z joins it again | 11,0 notes | one more than before; undone true |
| ok | ui-edit Edge: lasso on empty ground selects the notes inside it | 4,00 notes | 4 (the first four, 0.3–5.2 s) |
| ok | ui-edit Edge: note panel for the selection: the values as numbers | 11,0 fields | ≥ 8 |
| ok | ui-edit Edge: macro "center" at 100 %: the affected notes shown, applied in one step, one undo takes it back | 10,0 notes edited | > 2; "8 notes change"; undone true |
| ok | ui-edit Edge: takes scored per phrase; Auto-comp written to the track | 1,00 segments | ≥ 1; 1 phrases in the table; 1:0.0–13.0 |
| ok | ui-edit Edge: "Fit to the guide": the double warped onto the lead (withWarp), undoable | kept warp points | > 0; aligned true; undone true |
| ok | ui-edit Edge: undo survives leaving the editor (history kept with the take) | yes | undo enabled after the reload and it works (2 → 1 edited notes) |
| ok | ui-edit Edge: ? opens the shortcuts sheet, Esc closes it | 24,0 shortcuts | ≥ 20; closed true |
| ok | ui-edit Edge: phone (390 px): listen and accept, no tools, a calm note, no sideways scrolling | 1 tab, tools hidden | 1 tab, tools hidden, note shown, page 390 px ≤ 391, a suggestion accepted and saved (true) |
| ok | ui-edit Edge: without write access: only the select tool, no accept buttons, a note says why | 1 tool, 0 accept buttons | 1, 0; "Preview…You can listen and look; changes need write access to this studio." |
| ok | ui-edit Edge: the editor in Polish | yes | Odtwórz, Pętla (OdtwórzB: poprawionePętlaZaznaczWysokośćDryfWibratoPrzejścieCzasPodzie) |
| ok | ui-edit Edge: errors in the page | 0 | none |
| · | ui-edit Edge: screenshots | C:\Users\AKM~1.LAP\AppData\Local\Temp\cantorium-shots\ui-edit | information |
| ok | ui-mix: mix engine: demo (4 voices × 20 s), integrated loudness | −14,0 LUFS | −14 ± 0.5 |
| ok | ui-mix: mix engine: demo, true peak | −1,61 dBTP | ≤ −1.0 (+0.1) |
| ok | ui-mix: mix engine: first mix (every chain runs) | 1933 ms | ≤ 3000 for 4 × 20 s |
| ok | ui-mix: mix engine: a fader and a pan moved — no chain runs again | 272 ms | ≤ first mix / 2 (1933 ms), 0 chains run |
| ok | ui-mix: demo as WAV 24-bit / 48 kHz, measured on the file | −14,0 LUFS | −14 ± 0.5; 24-bit, 48000 Hz |
| ok | ui-mix: demo as WAV, true peak on the file | −1,61 dBTP | ≤ −1.0 (+0.1) |
| ok | ui-mix: demo as FLAC 24-bit, true peak on the file | −1,61 dBTP | ≤ −1.0 (+0.1); 24-bit |
| ok | ui-mix: demo as MP3 320 kbps (own encoder) | 321 kbps | 320 ± 10 over the mix (22.02 s with the tails, 863 KiB); encoded in 423 ms |
| · | ui-mix: mix engine: master, integrated loudness (no normalisation) | −14,7 LUFS | information |
| ok | ui-mix: mix engine: master, true peak against the ceiling | −2,36 dBTP | ≤ -1 (+0.05); limiter cut 0.00 dB; gain 0.00 dB |
| ok | ui-mix: master 12 dB hotter: turned down by gain only, transients kept | −10,6 dB | < 0, true peak -1.00 dBTP ≤ ceiling, limiter 0 |
| ok | ui-mix: solo the bass = every other track muted (largest sample difference) | 0 | 0 (both 22.02 s) |
| ok | ui-mix: comp: equal-power crossfade at a cut, largest sample step | 0,086 | ≤ the take's own largest step (0.2128) |
| ok | ui-mix: VP onto the grid (100 %, eighths): onset after the move | 0 ms off | ≤ 1 ms (from ±20–25 ms) |
| ok | ui-mix: VP onto the grid (50 %): half the way | 0,500 | 0.5 |
| ok | ui-mix: denoise preview: cut into the voice (same / −6 dB / pauses gated) | 0,00 / 6,02 / 0,00 dB | 0 / 6.02 / < 1 |
| ok | ui-mix: deviation CSV: BOM, header of 16, one line per note, quoted cells | 2 lines | 2 notes; n2: 30 ct → 0 ct after the correction, accepted |
| ok | ui-mix: MIDI of the corrected notes: format 1, a tempo track and one per voice | 3,00 tracks | MThd, 3 tracks (tempo + 2 voices) |
| ok | ui-mix Edge: studio in memory: 4 tracks, 5 takes analysed by the analysis worker | 5,00 takes | 5; notes 12/12/12/62/13; 2.9 s  |
| ok | ui-mix Edge: first mix on the page (open → loudness shown) | 2,24 s | ≤ 20 s; -14 LUFS, -1.61 dBTP |
| ok | ui-mix Edge: demo target as shown | −14,0 LUFS | −14 ± 0.5, true peak ≤ −0.9 |
| ok | ui-mix Edge: the corrected alto: rendered by the render client, then mixed | corrected | corrected (else "unrendered" is shown); all: raw corrected raw raw raw |
| ok | ui-mix Edge: play (a real tap): the mix plays, the bus meter moves | 0,882 level 0…1 | > 0 while playing; time 0:00.7 / 0:18.0 |
| ok | ui-mix Edge: a fader moved while playing (master): heard without stopping | 643 ms | ≤ 1500 ms from the move to the new mix; -14.52 → -16.78 LUFS; still playing |
| ok | ui-mix Edge: master: no normalisation, true peak under the ceiling | −4,06 dBTP | ≤ −0.95 |
| ok | ui-mix Edge: denoise model not installed here: only the chain's own gating, no choice offered | gating | gating (the model appears once installed and allowed) |
| ok | ui-mix Edge: VP in a free session: the grid says why it cannot move the hits | note shown | note shown, the slider off |
| ok | ui-mix Edge: phone (390 px): strips as rows, the chains wait for a bigger screen (a calm note) | yes | yes, no sideways scrolling (page 390 px wide) |
| ok | ui-mix Edge: "File → Export…" opens the exports | yes | yes |
| ok | ui-mix Edge: export demo WAV: loudness of the file | −14,0 LUFS | −14 ± 0.5; 24-bit 48000 Hz, -1.61 dBTP, Ave-verum-test-demo.wav |
| ok | ui-mix Edge: export demo MP3 320: loudness of the decoded file | −14,0 LUFS | −14 ± 0.6; 321 kbps, true peak -1.61 dBTP (information) |
| ok | ui-mix Edge: export master WAV: true peak of the file | −2,13 dBTP | ≤ −0.95 (the ceiling, by gain); -14.52 LUFS |
| ok | ui-mix Edge: export master FLAC 24-bit | 24,0 bit | 24, 48 kHz, 18.0 s, -14.52 LUFS |
| ok | ui-mix Edge: export stems: one ZIP, a stem per track | 4,00 files | 4; 18.4 MB |
| ok | ui-mix Edge: export a take dry and processed (WAV 24-bit, 48 kHz) | 16,0 s / 16,0 s | both mono 24-bit; 10 take buttons (5 takes × 2) |
| ok | ui-mix Edge: export MIDI of the corrected notes | 5,00 tracks | 5 (tempo + 4 voices) |
| ok | ui-mix Edge: export the deviation report (CSV) | 112 lines | header + one per sung note, UTF-8 BOM, CRLF; Track,Take,In the mix,Note,Time (s),Bar,Beat,Syllable,Target |
| ok | ui-mix Edge: report to print: a table and a pitch chart per track | 3,00 charts | ≥ 3 (VP has no pitch); rows 111 |
| ok | ui-mix Edge: session as ZIP: session.json and every file | 11,0 files | ≥ 1 + 5 takes + analyses; 6.9 MB |
| ok | ui-mix Edge: import the ZIP again (the window of the studio home): a new session, same tracks and takes | 4 tracks, 5 takes | = 4 tracks, 5 takes; warnings none |
| ok | ui-mix Edge: publish to a Library: a recording with the whole and a stem per voice | 5,00 tracks | 5 (Whole, Sopran, Alt, Bas, Beatbox); link #/workspace/library/library-ui/01a2ae46-0ad4-719c-b642-4063e5bd7f61 |
| ok | ui-mix Edge: licences page: never leaves the browser, the models manager, the size budget | 9,00 tiers | 9; models panel mounted true |
| ok | ui-mix Edge: the mixer in Polish | yes | Odtwórz, Plik (Odtwórz0:00.0 / 0:18.0−14,0 LUFS · −1,6 dBTPDemo: doprowadzo) |
| ok | ui-mix Edge: errors in the page | 0 | none |
| · | ui-mix Edge: screenshots | C:\Users\AKM~1.LAP\AppData\Local\Temp\cantorium-shots\ui-mix | information |
| ok | ui-studio: errors in words (en): store 16, score 9, import 4, browser 6 | 35,0 of 35 | all, no key or {placeholder} left; tooBig: “Too large to save: 5.0 MB (at most 4.0 MB).” |
| ok | ui-studio: errors in words (de): store 16, score 9, import 4, browser 6 | 35,0 of 35 | all, no key or {placeholder} left; tooBig: “Zu groß zum Speichern: 5.0 MB (höchstens 4.0 MB).” |
| ok | ui-studio: errors in words (pl): store 16, score 9, import 4, browser 6 | 35,0 of 35 | all, no key or {placeholder} left; tooBig: “Za duże do zapisania: 5.0 MB (najwyżej 4.0 MB).” |
| ok | ui-studio: new session from the quartet fixture: one track per voice, roles from the names | 5,00 tracks | 5: Sopran, Alt, Tenor, Bas, VP — got Sopran, Alt, Tenor, Bas, VP (lead, harmony, harmony, bass, vp); title “Wieczór — Kwartet próbny” |
| ok | ui-studio: practice scoring: exact / 30 ct high / an octave low / silent (hit-near-miss) | 40-0-0 / 0-40-0 / 40-0-0 / 0-0-40 of 40 | all hit / all near / all hit (folded) / all miss; 2 phrases; ±25/±50 ct |
| ok | ui-studio: transport loop: wrap 1/5/7/10.5 s in 2–6 s; regions cleaned | 1 / 5 / 3 / 2,5 s | 1 / 5 / 3 / 2.5; reversed → ordered, too short → none, past the end → cut ([{"from":2,"to":6},null,{"from":90,"to":100}]) |
| ok | ui-studio Edge: the studio list: two studios in two areas, the read-only one marked | 2,00 studios | 2: Choir studioParish choir · changed 24 Dec 2026 / Quartet studioVocal quartet · changed 20 Dec 2026 · read only |
| ok | ui-studio Edge: a studio can be founded in the area without one (one per area) | offered | offered (Youth group or a private area) |
| ok | ui-studio Edge: studio home: sessions grouped by work (A–Z, without a work last), then number | 3 works | Christmas carols [—: Silent night] / Missa brevis [No. 1: Agnus Dei, Kyrie; No. 2: Gloria] / Without a work [—: Warm-up] — got Christmas carols [—: Silent night] / Missa brevis [No. 1: Agnus Dei, Kyrie; No. 2: Gloria] / Without a work [—: Warm-up] |
| ok | ui-studio Edge: a session row: tracks, takes, when | free singing · 4 tracks · 1 take · changed 1 Jan, 01:00 | the Kyrie: 4 tracks · 1 take |
| ok | ui-studio Edge: new session: the quartet MusicXML gives 5 voices with roles | 5,00 voices | Sopran, Alt, Tenor, Bas, VP — got Sopran, Alt, Tenor, Bas, VP (lead, harmony, harmony, bass, vp); title “Wieczór — Kwartet próbny”;  “Wieczór — Kwartet próbny”: 5 voices. |
| ok | ui-studio Edge: create: the session with its score, 6 tracks (a double guided by the soprano) | 6 tracks | 6 in 0.1 s; score cantorium-quartet.musicxml; double: {"track":"01a2ae46-4ca7-7877-ba2e-683e66bbfd00","tightness":0.6,"endings":true,"consonants":true} |
| ok | ui-studio Edge: the session frame: three tabs, recording first, the tracks listed | Recording / Editing / Mix | Recording / Editing / Mix, record mode with 6 tracks |
| ok | ui-studio Edge: the tabs switch the mode (one transport stays) | mix / edit / record | mix / edit / record; errors of the other modes (theirs): none |
| ok | ui-studio Edge: room tone before the first take: recorded and kept with the session | kept | kept in 5.3 s; the fake microphone sings, so the noise warning came (kept anyway) |
| ok | ui-studio Edge: the input meter with the microphone open | −6,50 dBFS peak | a level shows (peak −6.5 · RMS −12.7 dBFS) |
| ok | ui-studio Edge: record: the button names the armed track and the take number |  Record take 1 on Sopran | Record take 1 on Sopran |
| ok | ui-studio Edge: a take of 4 s of music (stopped at session time ≥ 4 s), the count-in kept before 0 | 4,84 s of music | ≥ 4, ends where stopped (4.89 s ± 0.35); starts at -2.671 s (count-in −2.61 s − latency); 7.51 s in all; recording began 0.4 s after the tap |
| ok | ui-studio Edge: the take appears in the soprano's lane | yes | saved and drawn 0.3 s after stop; after-take box “Take saved” |
| ok | ui-studio Edge: after the take the same track stays armed (a retake is next) |  Record take 2 on Sopran | Record take 2 on Sopran |
| ok | ui-studio Edge: the take: voice present, latency from the browser (not calibrated), bleed measured | −1,1 dBFS peak | peak > −40; latency 62.0 ms, calibrated false; bleed {"correlation":0.013859929583118862,"removed":false}; karaoke true |
| ok | ui-studio Edge: the new take analysed in the background (real analysis worker) | done | done (the tag goes);  |
| ok | ui-studio Edge: errors while recording and saving | 0 | none |
| ok | ui-studio Edge: after a saved take nothing is offered for recovery (capture discarded) | nothing | nothing |
| ok | ui-studio Edge: devices: permission, input open, headphones, level check | ok/ok/ok/warn | ok/ok/ok/ok or warn; level advice “A little loud (peaks at −1.1 dBFS). Turn the input gain down by about 11 dB.” after 9.2 s |
| ok | ui-studio Edge: the ready check: 12 items; latency not measured here, so not ready | 12,0 items | 12; browser:ok permission:ok input:ok output:ok sampleRate:ok calibration:todo drift:warn headphones:ok level:warn roomTone:todo storage:ok persistent:warn; “ 2 things are still open.” |
| ok | ui-studio Edge: devices on a phone: a calm note, the browser's gaps and the ready list | yes | yes; no sideways scrolling (390 px) |
| ok | ui-studio Edge: errors on the devices page | 0 | none |
| ok | ui-studio Edge: practice: sing along with live scoring, nothing stored | So far: 5 on pitch, 0 close, 31 off of 36 notes. | a phrase scored while singing (Phrase 1: 5 of 36 notes on pitch · on average 104 cents low); takes 2 → 2 (unchanged) |
| ok | ui-studio Edge: errors in practice | 0 | none |
| ok | ui-studio Edge: phone (390 px): no sideways scrolling on the list, home, dialog and session | 390/390/390/390 px | ≤ 391 each |
| ok | ui-studio Edge: the studio home in Polish (plurals) | Nowa sesja | Nowa sesja; swobodny śpiew · 4 ścieżki · 0 ujęć · zmienione 1 sty, 01:00 |
| ok | ui-studio Edge: errors in the Polish page | 0 | none |
| · | ui-studio Edge: screenshots | C:\Users\AKM~1.LAP\AppData\Local\Temp\cantorium-shots\ui-studio | information |

### perf

| | Zeile | Wert | Grenze |
|---|---|---|---|
| · | perf-edit: studio: 8 tracks × 5 min, one take analysed in the analysis worker | 5,18 s | information (§10: a 3-minute take ≤ 15 s, so ≈ 25 s for 5 min); 244 notes, 60001 f0 frames, 154 suggestions; synth 3.2 s, saving 8 takes 14.3 s |
| · | perf-edit: Edycja open with 8 analysed tracks | 2,00 s | information; 10 frames drawn, tiles painted/scaled 0/0 |
| · | perf-edit: idle frame interval (the machine with the other checks running) | 16,8 ms p95 | information; p50 16.7 ms, max 16.8 ms over 91 frames; 16 logical CPUs |
| · | perf-edit: the browser's GPU | software | information; ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) — so the roll draws on CPU canvases (an emulated GPU canvas measured 117 ms p50 per frame here) |
| · | perf-edit: the machine while measuring (this browser, the other agents' checks and everything else) | 85,0 % of the CPUs busy | information; 16 logical CPUs — the frame times below are measured under this load |
| Lücke | perf-edit: scrolling and zooming 8 × 5 min (one wheel event per frame): frame time | 33,4 ms p95 | ≤ 16.7; p50 16.7 ms, 52 of 372 frames over 25 ms; this browser's floor (a bare canvas of the roll's size filled every frame) p50 16.7 / p95 16.8 ms |
| Lücke | perf-edit: the same: the editor's main-thread work per frame (event, roll draw, layout and paint on the page's thread) | 27,6 ms p95 | ≤ 16.7; p50 7.8 ms, max 60.3 ms over 372 frames (372 events) |
| · | perf-edit: the same: the roll's own draw (tiles of the 7 dimmed tracks + the selected one live) | 13,3 ms p95 | information; p50 2.4 ms, max 34.7 ms over 231 draws |
| · | perf-edit: the same by gesture: frame time p50/p95 ms | 6,00 gestures | information; zoom in 33.3/50.0 (work 60.3, draw 34.7, 10 tiles painted); scroll 16.7/33.3 (work 20.3, draw 10.4, 22 tiles painted); zoom 16.7/33.4 (work 32.6, draw 15.5, 46 tiles painted); pitch scroll 16.7/16.8 (work 20.9, draw 6.2, 4 tiles painted); pitch zoom 16.7/33.4 (work 28.7, draw 14.8, 32 tiles painted); scroll back 16.7/16.8 (work 23.3, draw 6.7, 18 tiles painted) |
| · | perf-edit: real wheel input (CDP, scroll and Ctrl-zoom alternating): frame interval | 49,9 ms p95 | information; p50 16.7 ms, max 50.1 ms over 132 frames |
| ok | perf-edit: errors in the page | 0 | none |
