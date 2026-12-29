# Cantorium: Modelle einmal im Konto, auf jedem Gerät geladen — Bericht (25.12.2026)

## Was gebaut ist

**Schritt 0 — die Laufzeit installiert sich wie ein Modell.** „Aus Datei installieren“ nimmt jetzt neben den Modelldateien
auch die sechs Dateien der ONNX Runtime (Ordner `ort/`, beide Fassungen) und das offizielle Paket
`onnxruntime-web-1.31.1.tgz` (die Dateien unter `package/dist/`, jede an ihrer SHA-256 geprüft). Das war der Fehler hinter
„0 Dateien installiert. 6 Dateien passen zu keinem Modell“. Die ONNX Runtime hat im Panel eine eigene Zeile je Fassung:
Version, Größe, in diesem Browser ja/nein, in meinem Konto ja/nein (welches Studio). Ist ein Modell da und seine
Laufzeit-Fassung nicht, sagt das Panel genau das und nennt die Dateien (`ort/…` oder das Paket), nie „Modell fehlt“.

**Kopien im Konto.** Jede Datei der Registry (Modell oder Laufzeit) kann als versiegelte Datei in Stücken in einem Studio
liegen, mit einem kleinen Eintrag der neuen Art `model`: Modell, Dateiname, Bytes, SHA-256, Registry-Version, Zeitpunkt.
Hochgeladen wird über den bestehenden Weg in Stücken (bis 500 MB, MMS mit 242 MB passt). Der Dienst sieht nur Chiffrat und
Größen; Studios sind nie öffentlich. Ein Studio hält eine Datei nie zweimal.

**Ladereihenfolge** (`models/loader.ts`, auf der Seite vorbereitet von `models/fetching.ts`, weil ein Worker keine Schlüssel
hat): 1. Cache Storage, 2. der eigene Server, 3. das Konto — jedes Studio, das ich öffnen kann; die erste Kopie mit der
richtigen SHA-256, in Stücken mit Fortschritt geholt, im Browser geöffnet, geprüft, in den Cache gelegt —, 4. sonst
`notInstalled` mit „Aus Datei installieren“ und dem Hochladen. Eine falsche Prüfsumme wird abgewiesen und nie gespeichert.
Geladen wird erst bei Gebrauch; vor dem ersten Download steht die Größe, über etwa 20 MB (die Laufzeit mitgezählt) wird
zuerst gefragt („Laden“ / „Nicht jetzt“ im Cantorium, je Gerät gemerkt).

**Handys** bekommen nur, was Handys brauchen: CPU-Modelle bis 20 MB (SwiftF0, CREPE tiny, DeepFilterNet3) und die
WASM-Fassung. RMVPE, der Vocoder, MMS und die WebGPU-Fassung werden dort weder angeboten noch geladen, auch nicht aus dem
Konto. Mit ausgeschalteten nicht-kommerziellen Modellen werden deren Kopien weder angeboten, geladen noch hochgeladen.

**Panel „O programie / licencje“** (`ModelsPanel.tsx`, `ModelsAccount.tsx`):
- „Zapisz w koncie“ lädt hoch, was dieser Browser schon hat, direkt aus dem Cache.
- „Wgraj z pliku do konta“ prüft die gewählten Dateien, behält sie hier und lädt sie in einem Zug hoch; „Ordner ins Konto
  hochladen“ und „Ordner wählen…“ nehmen einen ganzen Ordner mit allen Unterordnern (die Modelle liegen in eigenen Ordnern).
- Je Modell: in diesem Browser, im Konto (welches Studio), Größe, „nicht auf Handys“, laden, testen, vom Gerät entfernen,
  aus dem Konto entfernen.
- Fortschritt, „Anhalten“; ein unterbrochenes Hochladen geht beim nächsten Druck dort weiter, wo es stand (20 Stunden).
- Reicht der Platz des Studios nicht, sagt das Panel, wie viel gebraucht wird und wie hoch die Grenze mindestens sein muss.
- Speicherzeile: ob der Browser den Speicher behält (`navigator.storage.persist()` beim ersten Modell), wie viel belegt
  ist. Hat der Browser trotzdem geräumt, kommt die Kopie mit angezeigter Größe wieder aus dem Konto.

Texte in Englisch, Deutsch und Polnisch. Beschreibung in `CANTORIUM.md` („Models and licences“, „Browsers and devices“,
Entscheidungen 39–46), `OFFLINE.md` und `ARCHITECTURE.md`.

## Prüfungen

- Neuer Bereich `models-account` (`node scripts/app-cantorium-check.mjs models-account`): **33 von 33 Zeilen bestanden**,
  mit dem offiziellen Paket (`ORT_PACKAGE=…`) auch dieses (6 Dateien, SHA-256 stimmt). Geprüft:
  - die Laufzeit beider Fassungen und das Paket-Archiv installieren sich aus Datei; Modell und `ort/` zusammen gewählt;
  - in Edge, ohne irgendetwas auf dem Server: Laufzeit aus Datei, SwiftF0 aus dem Konto → Tonhöhe im Worker richtig
    (220 Hz, 0,4 ct Abweichung);
  - Reihenfolge: ein Cache-Treffer holt nichts, der Server geht vor dem Konto, das Konto greift, wenn beides fehlt;
  - falsche Prüfsumme (vom Server und aus dem Konto) abgewiesen und nicht gespeichert;
  - Hoch- und Herunterladen ergibt dieselben Bytes, auch in 15 Stücken; Fortsetzen nach Abbruch; verlorene Stücke neu;
  - keine Doppelten in einem Studio; der NC-Schalter versteckt und sperrt; Handys: kein WebGPU-Modell;
  - nach dem ersten Laden arbeitet das Modell ohne Netz (ein neuer Worker in Edge, keine einzige Anfrage).
- Neuer Bereich `hearing` (Nachtrag unten): 13 von 13. `browser` (alle Bildschirme in Edge): siehe Nachtrag.
- `models`, `store`, `ui`: 148 von 148. `app-json-cantorium-check`: 42 von 42. `npm run app:i18n`: bestanden.
  `tsc` (ganzes Frontend): ohne Fehler.
- `app:style` meldet zwei Zahlen über der Grenze (`wk-hint` 557/553, `style={{…}}` 89/88) — nicht aus diesen Dateien, sie
  standen schon vorher darüber.

## Hinweis zum Stand

Dein Commit von 19:29 enthält schon Schritt 0 (die Laufzeit aus Datei); das Konto, die Fragen und das neue Panel stehen
noch unkommittet im Arbeitsbaum und brauchen einen neuen Build von `docs/`. Am Dienst ist nichts zu ändern.

## So benutze ich es

1. Auf dem PC: `node scripts/cantorium-models.mjs --all` (im Ordner `frontend/`).
2. Im Cantorium unter „O programie / licencje“ → „Aus Datei installieren“ → **„Ordner wählen…“** und den Ordner
   `frontend/public/cantorium/models/` wählen: damit sind alle Modelldateien und der Ordner `ort/` auf einmal dabei
   (der Browser fragt einmal, ob er den Ordner lesen darf). Einzelne Dateien gehen weiter über „Dateien wählen…“.
3. „Zapisz w koncie“ (auf Deutsch „Im Konto speichern“) drücken (Fortschritt abwarten; bei einer Unterbrechung einfach noch einmal drücken).
4. Auf einem anderen Gerät das Cantorium öffnen: es holt, was es braucht, aus dem Konto — Kleines sofort, Großes nach
   einem „Laden“.

## Nachtrag: Spuren in einer Flucht, Kopfhörer nach Wahl

**Die Take-Bahnen stehen jetzt genau untereinander** — in einer Spur und über alle Spuren: dieselben Spalten für alle
(Abspielen · Nummer · Balken · Ort und Länge · Marken · Menü). Die Marken („spielt“, Übersprechen, Analyse) teilen sich eine
Spalte und schieben den Balken nicht mehr. Die Zeitangabe „2:010.0“ war ein Rundungsfehler (9,96 s wurde zu „010.0“); sie
rundet jetzt zuerst auf Zehntel: „2:10.0“.

**„In meinen Kopfhörern, während ich singe“** steht jetzt sichtbar über den Spuren:
- fünf Schnellwahlen: *Nur meine Stimme* · *Meine Stimme + meine Partie* (die Führung der Stimme, die ich singe — so habe ich
  „die Vorbereitung meiner Stimme“ verstanden) · *Meine Stimme + die anderen* · *Alles* · *Nur die anderen*; jede andere
  Mischung heißt „Eigene Mischung“;
- darunter jede Quelle als Knopf zum An- und Ausschalten: meine Stimme live, meine Partie, die anderen Stimmen, die
  aufgenommenen Spuren, mein früherer Take (zum Neusingen oder Doppeln), das Metronom (dasselbe wie in der Transportleiste,
  es gehört zur Sitzung) und der Bezugston; unter „Pegel“ ein Regler je Quelle;
- die Wahl merkt sich jedes Gerät; das Einzählen ist immer zu hören; Abspielen außerhalb eines Takes spielt weiter die ganze
  Sitzung. Beim Üben gibt es denselben Schalter „Meine eigene Stimme hören“.

Geprüft im neuen Bereich `hearing` mit der echten Kopfhörer-Zusammenstellung auf dem Quartett (Sopran aufnahmebereit, Sopran
und Alt schon aufgenommen): jede Schnellwahl spielt genau, was sie nennt. Entscheidung 47 in `CANTORIUM.md`.
