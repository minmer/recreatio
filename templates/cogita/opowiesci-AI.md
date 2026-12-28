# Opowieść, która liczy się w Cogicie — przewodnik dla AI

Ten przewodnik mówi, jak zbudować kurs w formie opowieści tak, żeby każda odpowiedź liczyła się w bazie wiedzy: w krajobrazie, na ścieżce, w powtórkach i w postępach. Ścieżka do jednej wieży: **example-adaptive**. Jednostka z przebiegiem, który jest stroną-prezentacją: **example-story-unit** (baza wiedzy) i **example-story-page** (strona) — starszy wzór, bo jego przebieg idzie przez kilka tematów. Opowieść-odcinek przez kilka wież (słuchowisko, audiobook, interaktywna historia ze slajdami i pytaniami w imieniu postaci) i jak ją dobrze napisać: **część 12**, krótki przykład zapisu **example-story**. Lekcja, czyli opowieść z nauczycielem: **§8h–8i**, przykład **example-lesson**. Formaty: **knowledge-base** (sekcja "flows") i **page** (prezentacja, "story", moduły "question" i "path").

> **Najpierw przeczytaj „guide-good-world”** (`get_import_format guide-good-world`) — co to jest dobry świat: wieże, w których sprawdza się i powtarza wiedzę, ścieżki, które spokojnie wyjaśniają, i opowieści ponad nimi. Ten przewodnik mówi, jak to zapisać.
>
> **W przygotowaniu (26 grudnia 2026).** Pełne wyjaśnienie, jak buduje się dobrą opowieść, dopiero powstaje. Część 12 podaje obowiązującą składnię i ogólny opis — to jeszcze nie jest gotowa metoda. Części 1–11 (ścieżki) obowiązują bez zmian. Co robić do tego czasu: guide-good-world §1.7a.
>
> **Trzy poziomy (właściciel, 20 grudnia 2026).** Części 1–11 mówią o **ścieżce** — wyjaśnieniu prowadzącym do jednej wieży (w aplikacji i w formacie nazywa się ono też „opowieścią z jednostką”): spokojnie, po kolei, wybór tylko tam, gdzie coś daje, bez spisu treści na początku i bez powtórki na końcu (§7). Część 12 mówi o **opowieści** w pełnym sensie — odcinku przez kilka wież, który jak wieża czegoś wymaga i coś wprowadza, w dowolnej formie, z pytaniami w środku albo bez nich; po nim aplikacja zawsze daje te same trzy możliwości sprawdzenia. Dróg do pytania (`paths`) już nie ma. Lekcja nie jest osobną budowlą: to opowieść grana z nauczycielem (§8h).
>
> **Co ten przewodnik nazywa „czytane, już nie budowane”** (26 grudnia 2026): aplikacja nadal to otwiera, w nowych światach tego nie ma — krok "review" (§7), krok "explore" (§8e), `"speaker"` (§12.8), osobna ścieżka do lekcji dla wieży (§8i).

## 1. Jedna opowieść = jedna jednostka + jeden przebieg (+ ewentualnie strona)

- **Jednostka** (rodzaj „Jednostka opowieści”): jeden wpis na ścieżkę, z polem-odwołaniem `"prerequisite": "up"` (np. „Wymaga”) wskazującym tematy, które trzeba znać PRZED opowieścią. Dopóki ich nie umiesz, ścieżka jest zamknięta: na mapie świata to bilet na początku jej linii (w starszym krajobrazie: góra z ponumerowaną drogą), a odtwarzacz pokazuje, czego brakuje.
- **Przebieg w bazie** wskazuje na jednostkę: `"unit": "@kurs/jednostka"`. Opowieść z własnym grafem: kroki "show", "line", "question", "chapters" (sekcja "flows"). Opowieść jako strona-prezentacja: `{"ref": "@kurs/opowiesc", "name": "…", "look": "scenes", "presentation": "<adres strony>", "unit": "@kurs/jednostka"}` — bez własnego "graph", nie kopiuj storyboardu: jego mapą jest strona.
- **Strona-prezentacja** (gdy opowieść ma sceny): w "show.story" stoi "base": id bazy wiedzy — bez niego wszystko zostaje tylko w przeglądarce. W Nauce przebieg gra tę prezentację; miejsce i odpowiedzi są te same co na stronie.
- **"unit"** w starszym krajobrazie (sześciokąty) to jedno pole (także gdy sama nie ma kart); „Pokaż ścieżkę” pokazuje kroki opowieści; gdy opowieść jest zaliczona (patrz 7), pole opada do doliny.

## 2. Co się liczy — pytania o tematach, nigdy o jednostce

- **Pytanie na scenie** (moduł "question") albo krok "question" przebiegu:
  - `"question": "@kurs/q/parowanie"` — PRAWDZIWE pytanie bazy (wpis rodzaju "question"). Odpowiedź leży na jego karcie: liczy się dla jego "about" i dzieli historię z powtórkami — nigdy kopia.
  - własne pytanie strony z `"about": ["@kurs/t/chmury"]` — liczy się dla tych wpisów; nigdy nie trafia do powtórki jako karta.
  - bez obu — liczy się tylko w opowieści (bramka "answered" z id modułu).
- **"about" pytań wymienia TEMATY, nigdy jednostkę.** Jednostka opowieści nie ma własnych kart: jej stan to opowieść i przegląd. Gdyby pytania były o jednostce, miałaby karty — opadłaby po kilku dobrych odpowiedziach bez opowieści, a jej przycisk ćwiczyłby karty zamiast grać opowieść.
- **Moduły strony z celem** (to nie laboratoria — te są arkuszami, guide-workspaces): "physics" z celem sceny ("goal": ciało w obszarze) i "animation" z regułą `"goal": true` — osiągnięty cel to dobra odpowiedź na "question" albo "about" modułu (raz na każde wejście w scenę). "particles" i "lab2d" nie mają celu — nic nie zapisują.
- **Kto się uczy**: zalogowany — jako własna osoba (albo ta wybrana u góry strony), odpowiedzi idą tam, gdzie każe baza (jak w Nauce). Bez konta — w przeglądarce.

## 3. Kolejność nauki to ścieżka

- Tematy z polem „Wymaga” (`"prerequisite": "up"`) tworzą ścieżkę: kilka tematów wymagających tego samego to **rozwidlenie**, temat wymagający kilku to **miejsce spotkania** („2 z 3 ścieżek”).
- Ścieżka stoi w Nauce → Ścieżka, obok opowieści i jako moduł strony "path": `{"title", "library": "<id bazy>", "flow": "<id przebiegu>"}` (albo "entry" — części jednostki, "view" — widok, nic — cała baza; wtedy jednostki-opowieści stoją na niej jak kroki, z przyciskiem opowieści).
- **Sceny mówią, czego dotyczą**: scena z pytaniem liczy jego wpisy; scena bez pytania (wstęp, miejsce spotkania) dostaje `"about": ["@kurs/t/start"]` w "show.scenes". Jednostka sama nie jest krokiem ścieżki opowieści.

## 4. Rozwidlenie, które się schodzi

- **Prezentacja**: scena rozwidlenia z przyciskami (`"go": {"rozwidlenie": "parowanie"}`) do pierwszej sceny każdej drogi. Pytanie na końcu drogi: `"go": {"parowanie:right": "gate:wszystko", "parowanie:wrong": "parowanie"}`. Bramka sprawdza, czy wszystkie drogi są poznane, i wraca do rozwidlenia, dopóki nie są:
  `{"key": "wszystko", "type": "condition", "when": {"type": "and", "items": [{"type": "knowness", "of": "@kurs/t/parowanie", "band": "learned"}, …]}, "yes": "razem", "no": "rozwidlenie"}`
- **Przebieg w bazie**: krok "chapters" (każdy rozdział to droga), "chapterEnd" na końcu każdej drogi, wyjście "done" do kroku spotkania.

## 5. Bramki czytają znajomość

- `{"type": "knowness", "of": "@kurs/t/start", "band": "learned"}` — "of" może być @nazwą wpisu bazy: liczy jego karty i pytania o nim (także odpowiedzi ze stron). Pasma: "learned" (poznane — od 10 %, także do powtórki), "known" (pewne — od 100 %), "due" (do powtórki, 10–100 %), "unknown" (nieznane, poniżej 10 %).

### Bez pustych slajdów decyzji

Slajd, na którym nie ma już nic do rozstrzygnięcia, się pomija — warunkiem, nie przyciskiem:

- **Prezentacja**: bramka przed slajdem — `{"key": "czy", "type": "condition", "when": {…}, "yes": "dalej", "no": "slajd"}` — i cel `gate:czy` w "go" poprzedniej sceny. "yes" prowadzi od razu dalej, "no" na slajd.
- **Własny graf przebiegu**: każdy krok "show", "opening", "line" i "scene" (bez pytania) przyjmuje `"skipWhen": {warunek}` — gdy warunek jest spełniony, opowieść idzie od razu dalej. Krok "choice", któremu zostaje dokładnie JEDNA obowiązująca możliwość (pozostałe mają "condition", który nie jest spełniony), sam ją wybiera (z jej "actions"); `"hold": true` zatrzymuje wybór mimo to. **Kiedy aplikacja wybiera sama** (2026-11-22) — tylko gdy wybór jest jasny: (a) jak wyżej, bez "of" i bez "hold"; (b) na prowadzonej drodze do celu („Prowadź mnie tutaj” na mapie świata) na każdym rozwidleniu bierze gałąź, która prowadzi do celu; (c) gdy w aktywnym trybie (nauka samodzielna albo lekcja, §8h) pasuje tylko JEDNA gałąź — wtedy także z "of" i "hold", a ani uczący się, ani nauczyciel nie widzą wyboru.
- **Wybór z opisem w nim samym (2026-11-11)**: rozwidlenie to JEDEN krok — jego opis w `"of"` (wpis-slajd, jak w "show": tytuł, tekst ze wszystkimi znacznikami, przypisy, linki, także "@@świat:", wzory, `::: details`, "drawing"), a pod nazwą każdej możliwości jedna linia w `"hint"`. **Nie stawiaj osobnego slajdu przed wyborem tylko po to, żeby opisać możliwości** — uczący się czytałby je dwa razy na dwóch ekranach, a licznik liczyłby dwa kroki. Nazwa możliwości ("label") to nazwa linii na mapie — najwyżej 32 znaki; "hint" — najwyżej 100. Wybór z `"of"` nie wybiera sam (jak `"hold": true`) — chyba że rozstrzyga tryb (§8h). Przykład (rozwidlenie do dwóch wież): `{"id": "dokad", "type": "choice", "config": {"of": "@kurs/s/rozstaje", "title": "Dokąd teraz?", "options": [{"label": "Do warsztatów", "hint": "jak ksiądz Bosko uczył chłopców zawodu"}, {"label": "Do szkoły", "hint": "lekcje wieczorowe i pierwsi nauczyciele"}]}}`. **Wybór tam, gdzie coś daje — także na samym początku** (guide-good-world §1.6): różne obrazy tej samej rzeczy („Jak ci wyjaśnić prąd: jak autostradę czy jak płynącą wodę?” — "choice" z "of" i `"hold": true`; drogi się schodzą, każda mówi, gdzie jej obraz się kończy) albo równe części w dowolnej kolejności ("chapters" z "chapterEnd" i "done", §4). **Pustych wyborów nie ma**: krótko czy długo, łatwo czy trudno, „umiem / wyjaśnij mi”, jedna możliwość („Ruszamy?”), trzy kopie drogi (dla dzieci, dla szkoły, dla dorosłych).
- **Warunki** (te same wszędzie): znajomość — `{"type": "knowness", "of": "@kurs/t/start", "band": "learned"}`; **niedawna powtórka** — `{"type": "answered", "of": "<pytanie>", "correct": true, "within": 7}` (dobrze odpowiedziano w ciągu ostatnich 7 dni; bez "within" czas nie gra roli); złożone "and", "or", "not". Warunek, którego nie da się odczytać, nigdy nie pomija kroku.

## 6. Ukończona opowieść i warunek „Przebieg”

- Koniec: scena, po której „dalej” prowadzi do "end" (albo krok "end" przebiegu). Opowieść jest wtedy „ukończona” — zostaje, także po „od początku”. Cele przebiegu ("goals") zapisują się jako osiągnięte i zostają osiągnięte.
- Warunek `{"type": "flow", "flow": "@kurs/opowiesc", "state": "done"}` ("started", "goal" z "goal": "id") działa w widokach ("filter.when"), powtórkach i krokach widoku krajobrazu.
- Postęp uczącego się jest prywatny: nie ma go w eksporcie ani w MCP.

## 7. Koniec ścieżki — bez powtórki

**Ścieżka kończy się, gdy rzecz jest wyjaśniona** (guide-good-world §1.6): żadnego bloku pytań na końcu, żadnego slajdu z podsumowaniem „z zasady”, żadnego kroku "review", żadnego pytania, które na tej ścieżce już padło (ani innego wariantu jego grupy). Krótka lista do zapamiętania (2–4 punkty) stoi na końcu tylko wtedy, gdy ścieżka miała dużo wokół rzeczy najważniejszej. Sprawdza i powtarza wieża. Długość ścieżki nie ma znaczenia. Przebieg bez "goals" jest zaliczony, gdy uczący się doszedł do końca; z celami — gdy jest ukończony **i** każdy cel osiągnięty. Kontrola świata: `path.repeatsAtEnd`. Strona-prezentacja otwiera się na scenie z adresu `?scena=<klucz>`.

**Krok "review" — czytany, już nie budowany.** Składnia, żeby zrozumieć stary przebieg: `{"id": "przeglad", "type": "review", "config": {"of": "story", "threshold": 0.9}}` z wyjściami "passed" i "notyet"; pyta jeszcze raz o pytania przebiegu, których uczący się nie umie, a przebieg bez "goals" dostaje sam cel „Przegląd zdany”. Jeszcze starszy zapis to licznik `"<opowieść>.przeglad"`: kroki "set" (zero na początku, +1 po każdym "right"), warunek "value" na końcu, cel z tym samym warunkiem i `"review": "<id kroku>"` na górze przebiegu (w prezentacji: "story.values" i bramki "set"). Gdy przebudowujesz taką ścieżkę, usuń cały ten blok razem z celem.

### 7a. Odtwarzacz pyta tylko o to, czego uczący się nie umie (2026-11-04)

- Pytanie, którego karta jest już **znana** (od 100 %, z całej historii uczącego się — opowieści, powtórki, ćwiczenia), odtwarzacz pomija po cichu wyjściem "right": bez odpowiedzi, bez zmiany planu karty. Slajdy pokazuje zawsze. **Nie dopisuj warunków „pomiń, gdy umie”** — reguła dotyczy każdej bazy i każdego przebiegu.
- Pominięte pytanie idzie przez "right" (także przez krok "set" za nim); opowieść z samymi znanymi pytaniami można przeczytać.
- Po złej odpowiedzi to samo pytanie nie wraca od razu: najpierw jedno znane („przerywnik” — z tego samego tematu albo opowieści). Przerywnik się nie liczy i nic nie zmienia, chyba że odpowiedź jest zła.
- Nad pytaniem: pasek postępu drogi, bez liczby (liczy tylko pytania, które naprawdę padną), i powód („nowe”, „do powtórki (78 %)”, „pomyłka przed chwilą”, „przerywnik”). Dodatkowe pytanie po pomyłce (pytanie sprawdzające po slajdzie z pomocą albo pytanie o to, co źle odpowiedziane pytanie samo podaje w „needs” lub „covers”) ma podpis „dodatkowe pytanie”, nie przesuwa paska i można je pominąć („Dalej bez tego pytania”): nic się nie zapisuje. Na ścieżce: „2 z 5 pytań do odpowiedzi”; część z samymi znanymi pytaniami — „tylko do przeczytania”.

## 8. Przycisk opowieści i ekran zamknięcia

- **Przycisk** (pole w krajobrazie, węzeł w Nauce → Ścieżka i w module "path"): „Zacznij opowieść” (nowa), „Kontynuuj opowieść” (w drodze — od miejsca, w którym uczący się skończył), „Powtórz przegląd” (tylko stare opowieści z przeglądem, §7), „Otwórz opowieść” (zaliczona). Nigdy nie ćwiczy kart jednostki.
- **Ekran zamknięcia** (odtwarzacz przed opowieścią — ta sama logika co krajobraz): czegoś przed jednostką brakuje — lista od podstaw z odnośnikami i „Ucz się” przy każdym, do tego „Ustaw jako cel” (cel w krajobrazie); wszystko poznane, ale w łańcuchu są słabe, już pytane karty — „Najpierw powtórz (N)” z dokładnie tymi kartami, potem od razu opowieść. Kto pisze w bazie, ma „Podgląd mimo to”.

## 8a. Ścieżka: początek, koniec, wybory (2026-11-04)

Obok opowieści stoi mapa jej **części**, liczona z samego grafu przebiegu — od dołu (początek) do góry (koniec):

- **slajdy do przeczytania** — kolejne kroki "show" (i "line", "expand", "opening", sceny bez pytań) to jedna część;
- **pytania do odpowiedzi** — kolejne "question" (sceny z pytaniami) to jedna część; nazwa: „Pytania — <slajd przed nimi>”;
- **przegląd** — tylko w starych opowieściach (§7): krok "review" albo pętla, która wraca do pytań;
- **wybór drogi** — "choice", "chapters" albo scena z kilkoma przyciskami: rysowany jako rozwidlenie; drogi stoją obok siebie;
- "condition" i "set" są przezroczyste (należą do części, w której stoją).

Ścieżka musi być logiczna, inaczej import ostrzega z nazwy kroku, a bez początku albo końca w ogóle nie zapisze przebiegu:

- **jeden początek** ("start"; pominięty — jedyny krok, do którego nic nie prowadzi) i **jeden koniec** (krok "end"; drogi wyboru mogą wracać do wyboru, ale jedna możliwość musi prowadzić dalej — np. „Kończę”);
- każdy krok osiągalny z początku (bez drugiego początku, bez luźnych kroków);
- z każdego kroku da się dojść do końca: pytanie ma OBA wyjścia "right" i "wrong", każda możliwość wyboru ma krok, każda pętla ma wyjście.

Kroki "condition" (np. „czy już to umiesz?” przed slajdem) są **automatyczne**: ścieżka rysuje tylko gałąź, która dotyczy uczącego się, a bez uczącego się — obie gałęzie jako jedną część ze znakiem „automatycznie”. Nie są wyborem i nie liczą się do „wybierz 1 z N”. Droga, która wraca do wyboru, ma na ścieżce strzałkę z powrotem do niego (pętla, nie koniec). Ukończona opowieść liczy tylko to, co jej dotyczyło („ukończono N z N”); drogi wyboru, którymi uczący się nie szedł, są bledsze i się nie liczą.

Po „Koniec” ścieżka i ekran zamknięcia same pokazują, co dalej: tematy i opowieści, które w kolejności nauki („Najpierw trzeba znać”) przychodzą po jednostce tej opowieści — gotowe do wybrania, a te, na które jeszcze za wcześnie, bledsze, z tym, czego brakuje albo co trzeba najpierw powtórzyć; gdy nic nie jest gotowe — najbliższe pole, którego można się uczyć, albo „Wróć do mapy”. Nie dodawaj do opowieści ręcznych odnośników „następna opowieść”.

Przy wyborze opowieść się zatrzymuje: uczący się widzi wszystkie drogi z nazwy i z tym, co czeka za każdą („3 slajdy do przeczytania · 5 pytań do odpowiedzi”), zamknięte z powodem (warunek "condition" możliwości; "not" — „Zamknięte, bo: …”), i sam wybiera. Nadaj możliwościom nazwy, które mówią, dokąd prowadzą („Droga A: młodość”), a wyborowi "title".

**Opinia i rozmowa: uczący się odpowiada, a nie wybiera drogę (2026-12-28).** Pytanie bez dobrej odpowiedzi nie jest krokiem "question": z "one" albo "many" bez "correct" nie powstaje karta, uczący się czyta „Tego pytania tu nie ma.”, a opowieść idzie dalej wyjściem "right" (także przy "predict"; import wymienia każdy taki krok). Opinia i odpowiedź w rozmowie to krok "choice" z `"of"` (kto i co mówi), `"hold": true` i możliwościami z "label" i "hint". `"ask"` stawia własne zdanie w miejscu „Wybierz drogę (1 z 3):” (`false` — bez zdania), a `"hideWork": true` usuwa spod możliwości „1 slajd do przeczytania”:

```json part
{"id": "odpowiedz", "type": "choice", "config": {"of": "@kurs/s/pytanie-babci", "hold": true, "ask": "Co odpowiesz babci?", "hideWork": true, "options": [{"label": "Pomogę ci jutro", "hint": "obiecujesz coś na później"}, {"label": "Już idę", "hint": "odkładasz telefon"}]}}
```

Na lekcji klasa głosuje nad takim wyborem jak nad każdym innym i widzi to samo zdanie. Nic się tu nie liczy.

**Opis i wybór na jednym ekranie (2026-11-11).** Wybór z `"of"` pokazuje swój slajd (tytuł, tekst, rysunek obok tekstu — na telefonie pod nim) NAD możliwościami; "title" wyboru jest wtedy nagłówkiem możliwości (bez "title" — bez osobnego nagłówka). Każda możliwość może mieć `"hint"`: jedną krótką linię pod nazwą (zwykły tekst ze znacznikami w linii, najwyżej 100 znaków — dłuższy daje ostrzeżenie przy imporcie); stoi nad tym, co czeka za możliwością, i nad powodem zamknięcia. "label" zostaje krótką nazwą drogi (najwyżej 32 znaki) — to nazwa linii na mapie świata. Na ścieżce taki wybór jest JEDNYM krokiem (węzeł rozwidlenia), jego slajd nie jest osobną częścią „slajdy do przeczytania”; licznik postępu liczy go raz; slajd liczy się jako pokazany (jego temat, jak przy "show"). W trybie przeglądania („Już za Tobą — tylko do przejrzenia”) widać tekst i możliwości z zaznaczoną wybraną; można też wybrać inną drogę.

## 8b. Drabina opowieści i zagłębienia (2026-11-04)

Opowieści układaj jak drabinę: **jedna ogólna** („Kim jest ksiądz Bosko?”), pod nią **krótkie przeglądy** etapów („Etap 1: Dzieciństwo i szkoły”), pod nimi **głębsze opowieści** („Dom w Becchi bez ojca”, …). Przegląd zostaw krótki. Głębszą treść daj do **własnej opowieści** (własny przebieg, zwykle z własnym "unit") i połącz ją w przeglądzie krokiem **"detour"** w miejscu, w którym pasuje:

```json
{"id": "z1", "type": "detour", "config": {"flow": "@bosko/becchi", "label": "Chcesz wiedzieć więcej: Dom w Becchi bez ojca", "optional": true}}
```

z krawędziami `{"from": "z1", "out": "done", "to": "s5"}` i `{"from": "z1", "out": "skip", "to": "s5"}` (zwykle oba wyjścia do tego samego następnego kroku).

- **Rysunek przy slajdzie**: krok "show" z "drawing" (ten sam JSON co moduł „Animacja” i pytanie "interactive": vars, controls — suwaki —, elements) pokazuje rysunek obok tekstu slajdu (na telefonie pod nim) — statyczny albo z suwakami, bez oceny: `{"id": "s7", "type": "show", "config": {"of": "@laag/folie/zwei-geraden", "drawing": {…}}}`; "drawing" może też być kluczem pola slajdu, które trzyma rysunek — albo grafiką bazy ("@…", z dodatkami tego slajdu, §8j), wspólną dla kilku slajdów, z płynnym przejściem.
- **Długi dowód zwinięty**: w treści slajdu blok `::: details Beweisidee` … `:::` (w polu "blocks": `{"type": "details", "summary": "Beweisidee", "text": "…"}`) — pokazany zwinięty z nagłówkiem.
- **W odtwarzaczu** krok pokazuje kartę: nazwę tamtej opowieści, co w niej czeka („7 slajdów · 16 pytań”), „Wejdź” i „Dalej bez tego”. Gdy tamta jest już ukończona — „już znasz”, „Przypomnij” i „Dalej”.
- **„Wejdź”** gra tamtą w środku: tytuł, ścieżka i liczniki są wtedy jej, nad nią pasek „Etap 1 › Dom w Becchi bez ojca” z „Wróć do: Etap 1” (powrót na krok zagłębienia, bez ukończenia). Jej „Koniec” wraca do przeglądu wyjściem "done". Kto wyjdzie z aplikacji w środku, po powrocie jest znów w środku.
- **Postęp należy do opowieści**, nie do drogi: głębsza jest ukończona raz, gdziekolwiek ją skończono (wprost albo przez zagłębienie); jej pytania liczą się jak zawsze.
- **Pominięte** ("optional": true, domyślnie) niczego nie blokuje — ani końca przeglądu, ani tego, co po nim; na ścieżce stoi jako przerobione (cienki obrys), a w „Co dalej” po końcu przeglądu jako pierwsze.
- **"optional": false** (rzadko) — tylko „Wejdź”, bez wyjścia "skip"; koniec przeglądu go wymaga.
- Najwyżej **3 zagłębienia** jedno w drugim. **Koło** (A → B → A) import odrzuca z nazwami obu opowieści.
- Głębsza opowieść jest też **własnym polem** w krajobrazie i można ją zacząć wprost. Jeśli jej jednostka wymaga jednostki przeglądu (pole z "prerequisite": "up", np. „Wymaga” → jednostka etapu), otwarta wprost przed ukończeniem przeglądu mówi „Najpierw: „Etap 1””; z przeglądu wchodzi się zawsze.

## 8c. Inne światy: linki i zagłębienia do innej bazy wiedzy (2026-11-05)

Opowieść może zaprosić do **innej bazy wiedzy** („świata”) — Fizyka przy prawach Newtona do Historii przy chwalebnej rewolucji. Link i zagłębienie to zawsze **oferta**; wymaganiem jest tylko to, co opowieść sama wpisze w `"needs"` (np. `"needs": ["@@mathe:@brueche"]`): wtedy postać mówi, czego brakuje w tamtym świecie, i pokazuje drogę tam i z powrotem — nigdy o to nie pyta. Odwołanie ma postać `"@@<nazwa bazy>:<@trwała/nazwa albo identyfikator>"`:

```json
{"settings": {"handle": "fizyka", "worlds": [{"id": "<identyfikator bazy Historia>", "handle": "historia", "name": "Historia"}]}}
```

- **Nazwa bazy** to `"handle"` z jej Ustawień (`{"settings": {"handle": "historia"}}` w tamtej bazie) — małe litery, cyfry, „-”. Lista `"worlds"` mówi, którą bazę ta nazwa oznacza; jeśli jej nie podasz, import sam dopisze świat, gdy wśród baz, które czyta użytkownik, jest baza o tej nazwie.
- **Link w tekście slajdu** (w każdym polu z zapisem): `Newton żył w czasach [[chwalebnej rewolucji|@@historia:@historia/rewolucja-1688]].` — klik otwiera kartę: nazwa świata, jedno zdanie, stan uczącego się tam, „Otwórz”.
- **Zagłębienie w innym świecie** — krok `detour`, którego `"flow"` wskazuje opowieść tamtej bazy:

```json
{"id": "z2", "type": "detour", "config": {"flow": "@@historia:@historia/f/rewolucja", "label": "Zagłębienie w innym świecie: Historia"}}
```
  krawędzie jak przy zwykłym zagłębieniu: `{"from": "z2", "out": "done", "to": "s4"}` i `{"from": "z2", "out": "skip", "to": "s4"}`. Jest **zawsze nieobowiązkowe** (`"optional": false` nie obowiązuje). „Wejdź” gra tamtą opowieść z paskiem „Fizyka › Prawa Newtona › Historia: Chwalebna rewolucja” i wraca na ten krok.
- **Pole wpisu** z `"external": true` (zob. schematy-AI.md) zbiera linki „W innych światach” przy temacie.

**Jak aplikacja używa tych danych:** na stronie wpisu i tematu stoi „W innych światach” (karty z nazwą bazy, zdaniem i stanem uczącego się w tamtej bazie); w krajobrazie przy polu znak portalu (z bliska) i lista w panelu tematu, bez linii między bazami. Widzi je tylko ten, kto może czytać tamtą bazę — inni nie widzą nic, właściciel widzi „niedostępne”. **Postęp zostaje tam, gdzie powstaje**: odpowiedzi w Historii liczą się w Historii, nie w Fizyce. Linki i zagłębienia nie liczą się do znajomości, krajobrazu, celów, przeglądu ani powtórek tej bazy (wiążą tylko `"needs"`, pola z `"prerequisite": "up"` i `"covers"` pytania), a tamta baza sama decyduje, co jest w niej wcześniej („Najpierw: …”). Odwołanie, które się zerwało (wpis usunięty, nazwa nieznana), uczący się nie widzi; właściciel ma je w „Do zrobienia”. Import przyjmuje `@@…` wszędzie oprócz pola z `"prerequisite": "down"` i poza tym tylko ostrzega (nieznany świat, świat bez dostępu, brak wpisu, zagłębienie do czegoś, co nie jest opowieścią); eksport zapisuje je tak samo.

## 8d. Mapa świata: ścieżki jako linie (2026-11-09)

W widoku z `"landscape": {"style": "world"}` każda ścieżka jest **linią** między miejscami (tematami) — opowieść-odcinek stoi na mapie jako osoba (część 12) —, rozwidlenie — **węzłem przesiadkowym**, a „Wymaga” jednostki, warunek opcji wyboru i krok "condition" — **biletem** odcinka. Żeby ta mapa była czytelna: każdy slajd i każde pytanie wskazuje właściwy temat, przebieg zaczyna się od pierwszego slajdu, etykiety opcji są krótkie (to nazwy gałęzi), a zagłębienia wołają przebiegi, które naprawdę należą do wątku. Wszystko o miejscach, blokach (`"part": "up"`), przystankach, biletach, poziomach i liście dla autorów: **guide-world-map** (templates/cogita/weltkarte-AI.md).

## 8e. Krok "explore" („Sprawdź, ile już umiesz”) — czytany, już nie budowany

Kto coś już umie, idzie na **arenę** — z panelu wieży, podregionu, regionu albo całego świata (guide-good-world §1.8). Autor nic do tego nie pisze: żadnego kroku na początku świata ani przed długim łańcuchem wież.

W starych opowieściach krok może stać dalej: `{"id": "sprawdz", "type": "explore", "config": {"scope": ["@kurs/dziedzina/mechanika"], "downTo": "@kurs/t/swobodny-spadek"}}` z wyjściem "done" (dalsze klucze: "title", "modes", "default", "targetLevels", "streak", "errors", "recheck", "once", "push"). Import go przyjmuje, a to, co ktoś nim zaliczył (`~placed.<wieża>`), zostaje. Aplikacja nic przy nim nie pokazuje i od razu idzie dalej wyjściem "done". Kontrola świata wymienia takie przebiegi: `explore.retired` (uwaga; dawne drogi do pytania: `paths.retired`). Gdy przebudowujesz opowieść, usuń krok i poprowadź jego krawędź "done" od kroku przed nim.

## 8f. Drogi do pytania — usunięte (2026-12-20)

Dróg do pytania ("paths", drogowskaz „?”) nie ma już w aplikacji: import je pomija z jedną uwagą, a import całego świata usuwa stare. Pytanie, które prowadzi przez kilka wież, to tytuł **opowieści** (§12).

## 8g. Przebieg adaptacyjny: odpowiedź decyduje, co dalej (2026-11-20)

Pytanie ma dziś nie tylko „dobrze” i „źle”. Każde nowe wyjście bez krawędzi wraca do starego — przebieg bez nich działa jak dotąd. Nie buduj liczników ani kroków "set" po każdym pytaniu: wystarczy kilka linii przy samym kroku.

- **Znaczniki błędów w pytaniu** (`"tags"`): jeden na możliwość (one, many), parę (match), lukę (gap) albo pozycję (order, build), w tej samej kolejności; pusty = bez znacznika. Przykład: `"options": ["Autor", "Chłopiec, który mówi „ja”", "Matka"], "correct": [1], "tags": ["myli-narratora-z-autorem", "", "myli-narratora-z-postacia"]`. Nazwy krótkie, małymi literami, z łącznikami — opisują BŁĄD MYŚLENIA, nie możliwość.
- **Wyjścia kroku "question"**: `"right"`, `"wrong"`, `"wrong:<znacznik>"` (zła odpowiedź z tym znacznikiem), `"partial"` (wynik ≥ `"partialAt"`, np. `{"partialAt": 0.5}` — ma sens przy many, match, gap, order, build), `"rightOnRetry"` (dobrze w drugiej próbie), `"pick:<i>"` (wybrano możliwość i — pytania diagnostyczne). Podpowiedzi już obniżają wynik.
- **Jeszcze raz**: `{"retry": {"after": ["@slajd"], "max": 1}}` — po złej odpowiedzi slajdy, potem to samo pytanie (bez przerywnika). Obie próby trafiają do historii karty. `"max"` 1, najwyżej 2. Używaj tylko na wyraźne życzenie właściciela: to samo pytanie drugi raz od razu nuży; łatwiejsze pytanie tej samej grupy i powtórki wieży robią to lepiej. **W opowieści-odcinku (§12) nigdy** — tam druga próba zadaje INNE pytanie tej samej grupy (§12.6), a pętla do tego samego pytania to `story.questionRepeated`.
- **Skrót pomocy** — zwykle wystarczy:

```json
{"id": "sonda", "type": "question", "config": {"of": "@kurs/q/kto",
  "onWrong": {"show": ["@kurs/s/prosciej"], "byTag": {"myli-narratora-z-autorem": ["@kurs/s/autor"]},
              "check": "@kurs/q/latwe", "then": "continue"},
  "onRight": {"skip": ["@kurs/s/podstawy"]}}}
```

  Po złej odpowiedzi: slajdy (dla znacznika — jego własne zamiast ogólnych), potem łatwiejsze pytanie sprawdzające tej samej grupy (można je pominąć), potem `"then"`: `"continue"` (domyślnie; dalej: stara krawędź "wrong", inaczej tam, dokąd prowadzi "right") albo `"retry"` (to samo pytanie jeszcze raz; wyjścia "right", "rightOnRetry", "wrong" — tylko na życzenie właściciela). `"onRight.skip"`: po dobrej odpowiedzi te slajdy są pomijane. Aplikacja sama rozwija skrót w kroki; eksport oddaje skrót.

  **Pomoc wyjaśnia, przede wszystkim dlaczego** — nie powtarza faktów, tylko mówi, co je łączy; wystarcza sama, bez pytania po niej. **Pomoc to własne slajdy** (2026-11-26): slajdy w `"show"`, `"byTag"` i `"retry.after"` są slajdami pomocy napisanymi dla tego błędu (`…/h1`, `…/h2`), których główna droga nie pokazuje. Nigdy nie wskazuj tam slajdu głównej drogi (`…/s1`): uczący się właśnie go przeczytał albo przeczyta za chwilę — dostaje go dwa razy. Import ostrzega („pomoc … pokazuje jeszcze raz …”).
- **Warunki na odpowiedzi tego przejścia** — w kroku "condition", w "condition" możliwości wyboru i w "skipWhen":
  - `{"type": "session", "since": "unit" | "flowStart" | "<id kroku>", "wrong": {"op": "ge", "than": 3}}` (także "right", "partial", "hintsUsed"),
  - `{"type": "lastAnswer", "correct": false}` · `{"type": "lastAnswer", "tag": "zbyt-doslownie"}` · `{"type": "lastAnswer", "hintsUsed": {"op": "ge", "than": 1}}`,
  - `{"type": "streak", "right": 3}` — ostatnie 3 odpowiedzi dobre (skrót dla pewnych siebie).
  Pomoc stoi przy błędzie; slajdu z podsumowaniem „po trzech błędach” już się nie buduje.
- **Pomoc się nie liczy**: kroki pomocy (wygenerowane, z `"remedial": true` albo osiągalne tylko przez "wrong:<znacznik>", "partial", "rightOnRetry") nie wchodzą do postępu, liczników przy wyborach ani linii na mapie — ścieżka i mapa pokazują je jako małą pętlę przy tej samej części/wieży („3 kroki pomocy”). Własny slajd pomocy za "wrong:<znacznik>" oznacz `"remedial": true`.
- **Formy wyjaśnienia po błędzie, nie kopie drogi** (guide-good-world §1.6): gdy pojawi się trudność, `wrong:<znacznik>` może prowadzić do wyboru formy (`"choice"` z `"of"` i `"hint"`), a jego gałęzie to kroki pomocy (`"remedial": true`), które wracają na drogę. Formy różnią się naprawdę (narracja, długość, przykłady), ale wszystkie używają tych samych faktów i pytań; ich liczbę i nazwy wybiera autor:

```json
{"nodes": [
  {"id": "q", "type": "question", "config": {"of": "@kurs/q/hustawka"}},
  {"id": "jak", "type": "choice", "config": {"of": "@kurs/s/jak-wyjasnic", "title": "Jak to wyjaśnić?", "remedial": true, "options": [
    {"label": "Z przykładem", "hint": "brat i siostra na huśtawce"}, {"label": "Ze wzorem — pomyślę sam", "hint": "jeden wzór, jedno pytanie"},
    {"label": "Krok po kroku", "hint": "trzy krótkie slajdy"}, {"label": "Krótko", "hint": "jedno zdanie"}]}},
  {"id": "f1", "type": "show", "config": {"of": "@kurs/s/hustawka-przyklad", "remedial": true}},
  {"id": "f2", "type": "show", "config": {"of": "@kurs/s/hustawka-wzor", "remedial": true}},
  {"id": "f3", "type": "show", "config": {"of": "@kurs/s/hustawka-kroki", "remedial": true}},
  {"id": "f4", "type": "show", "config": {"of": "@kurs/s/hustawka-krotko", "remedial": true}},
  {"id": "check", "type": "question", "config": {"of": "@kurs/q/hustawka-latwe", "remedial": true}},
  {"id": "dalej", "type": "show", "config": {"of": "@kurs/s/rownowaga"}},
  {"id": "koniec", "type": "end"}],
 "edges": [
  {"from": "q", "out": "right", "to": "dalej"}, {"from": "q", "out": "wrong", "to": "dalej"},
  {"from": "q", "out": "wrong:myli-mase-z-ramieniem", "to": "jak"},
  {"from": "jak", "out": "o0", "to": "f1"}, {"from": "jak", "out": "o1", "to": "f2"}, {"from": "jak", "out": "o2", "to": "f3"}, {"from": "jak", "out": "o3", "to": "f4"},
  {"from": "f1", "out": "next", "to": "check"}, {"from": "f2", "out": "next", "to": "check"}, {"from": "f3", "out": "next", "to": "check"}, {"from": "f4", "out": "next", "to": "check"},
  {"from": "check", "out": "right", "to": "dalej"}, {"from": "check", "out": "wrong", "to": "dalej"}, {"from": "dalej", "out": "next", "to": "koniec"}]}
```
- **Slajdy pomocy przy temacie**: niech wskazują ten sam temat co pytanie ("about" pytania ↔ pole-odwołanie slajdu, np. "o_czym") — inaczej import ostrzega.
- **Podgląd importu** wymienia przy każdym pytaniu jego drogi i ostrzega: znacznik bez krawędzi, krawędź do znacznika, którego pytanie nie ma, pomoc bez powrotu, "max" > 2, slajd pomocy poza tematem. Autorzy widzą później (zsumowane, nigdy dla jednej osoby), jak często wybrano każdą drogę, ile następnych sprawdzeń było dobrych i które znaczniki są najczęstsze — tam warto poprawić wyjaśnienie.
- Pełny przykład: „example-adaptive” (templates/cogita/przyklad-adaptacyjny.json).

## 8h. Lekcja to opowieść z nauczycielem (2026-12-26)

Lekcja i opowieść mają to samo zadanie: wprowadzają temat (guide-good-world §1.7). Lekcja jest więc **opowieścią, którą prowadzi nauczyciel** — odcinkiem (część 12) z `"needs"` i `"introduces"`, z tych samych slajdów, dźwięków, obrazów i pytań. Która z czterech opowieści to jest, mówi `"use"` przebiegu (§8i).

- **Nauczyciel decyduje.** Żadnych minut i żadnej liczby kroków. Nauczyciel może krok pominąć, przeskoczyć, wrócić, skończyć w połowie i następnym razem iść dalej. Buduj każdy krok tak, żeby następny działał także bez niego, gdzie się da.
- **Dwie strony każdego kroku.** Klasa widzi: slajd, obraz, dźwięk, głosowanie, pytanie, na które każdy odpowiada sam, zadanie dla grup, część laboratorium. Tylko nauczyciel: co może powiedzieć, jakich odpowiedzi się spodziewać, typowe błędy myślenia i jak na każdy odpowiedzieć, tło i źródła. Te uwagi stoją w kluczu `"teacher"` (niżej), nigdy na slajdzie.
- **Rytm, który się sprawdził** (propozycja, nie obowiązek): sytuacja bez odpowiedzi → głosowanie → nauczyciel pokazuje wynik i wyjaśnia dokładnie ten błąd, który klasa pokazała (`wrong:<znacznik>`) → rozmowa, praca w grupach albo część laboratorium → pytania na zrozumienie (pytania wież, każdy sam, liczą się) → trzy pytania na wyjście. Dobrze jest zacząć od pytania, nie od wykładu.

Kroki i klucze:

- **Uwagi tylko dla nauczyciela — `"teacher"`** (2026-12-26) w "config" kroku, a dla całej lekcji na górze przebiegu, obok "name": `"teacher": {"say": "co powiedzieć albo zrobić", "expect": ["czego się spodziewać"], "misconceptions": [{"when": "typowy błąd", "meet": "jak na niego odpowiedzieć"}], "background": "tło", "sources": ["@ksiazka", "własne notatki"]}`. `"teacher": "tekst"` to skrót dla "say"; każdą część można pominąć, "expect" i "sources" mogą być jednym tekstem, Markdown działa. Widzi je tylko ten, kto prowadzi: na pulpicie lekcji, w przygotowaniu (Nauka → Lekcje) i na kartce dla nauczyciela — nigdy duży ekran ani urządzenia uczniów. Są ukryte, ale nie osobno zaszyfrowane: nic osobistego i żadnych tajemnic; kto dał AI dostęp do swojego obszaru, dał jej także te uwagi. Import ostrzega, gdy klucz stoi obok "config" (przepada), na slajdzie, pytaniu albo we wpisie opowieści (czytaliby go wszyscy) i gdy ma nieznany klucz albo kształt.
- **Przewidywanie**: `"predict": true` na kroku "question", np. `{"id": "p", "type": "question", "config": {"of": "@kurs/q/ktora-kula", "predict": true}}`. Pytanie pokazuje się i ma wyjścia jak każde (`"right"` → krótkie potwierdzenie dlaczego, `"wrong:<znacznik>"` → wyjaśnienie dokładnie tego błędu, `"wrong"`), na lekcji otwiera głosowanie i rozkład — ale **nigdy się nie liczy**: nie trafia do historii karty, znajomości, poziomów, zdobycia ani powtórek (także uczniom klasy). Odtwarzacz mówi przed odpowiedzią i po niej „To pytanie się nie liczy — to przewidywanie”. Na ścieżce i mapie świata liczy się jak krok pomocy. Pytanie-przewidywanie patrzy w przód („Co się stanie, gdy…?”, „Która kula spadnie pierwsza?”), a jego złe możliwości to typowe przedsądy klasy, każda ze znacznikiem. **Pytania klasy nie należą do wież** (2026-11-26): głosowanie i przewidywanie to osobny wpis pytania z `"use": "lesson"` i **bez "about"**, ale z dobrą odpowiedzią ("correct"); opinia bez dobrej odpowiedzi to krok "choice" (§8) — nie ma go w przebiegu wieży, jej poziomach ani powtórkach (mapa i tak nie bierze pytania "lesson" do wieży; kontrola świata zgłasza `question.classInTower`). **Nigdy to samo pytanie jako przewidywanie i jako pytanie sprawdzające zrozumienie** — import ostrzega.
- **Kto gra krok — `"use"`**: `"self"` (tylko samodzielnie), `"lesson"` (tylko na lekcji), `"both"` (domyślnie). Na wpisie — klucz w jego "data" (`{"tytul": …, "tekst": …, "use": "lesson"}`; pytanie ma też pole "use") — albo w "config" kroku (wygrywa; ten sam slajd może służyć inaczej w dwóch opowieściach). Krok, którego tryb nie gra, jest pomijany jak przy "skipWhen" (slajd przez "next", pytanie przez "right", objazd przez "skip").
- **Gałęzie według trybu**: gałąź "choice" albo "chapters", której PIERWSZY krok nie pasuje do trybu, w tym trybie nie obowiązuje i nikt jej nie widzi. Gdy pasuje tylko jedna, aplikacja bierze ją sama (§5, (c)) — nauczyciel nigdy nie widzi przełącznika, a opowieść idzie za trybem.
- **Warunek trybu**: `{"type": "mode", "is": "lesson"}` (albo `"self"`) w krokach "condition", w "condition" możliwości wyboru i w "skipWhen" — na to, czego nie pokrywają oznaczenia, np. pytanie na wyjście tylko na lekcji. Nigdy bilet na mapie.
- **Tryb** to nie znacznik: "self" ma każdy, kto uczy się sam; "lesson" — opowieść prowadzona przez nauczyciela (tryb „Prowadzę” w menu ☰ świata, tylko z rolą nauczyciela albo administratora w obszarze klasy). Ścieżka, mapa i liczniki pokazują tylko to, co gra aktywny tryb; kroki pominięte przez tryb nigdy nie „brakują”.
- **Projektor**: każdy krok da się pokazać na ekranie klasy — slajd zrozumiały bez klikania, pytanie mieści się na ekranie.
- **Import** ostrzega przed nieznanym "use" albo "is", gałęzią, do której żaden tryb nie wchodzi, i opowieścią, z której w jednym trybie nic nie zostaje.

Wzór opowieści, która działa w obu formach (jeden przebieg bez "use", różne tylko pojedyncze kroki):

```
sytuacja (both) → wyjaśnienie (use: self) → głosowanie (predict, use: lesson)
   right → „tak — dlaczego” (lesson)      wrong:<znacznik> → wyjaśnienie tego błędu (lesson)
→ doświadczenie: slajd „Razem w klasie” (use: lesson), slajd „Sam w domu” (use: self) — jeden po drugim, bez wyboru
→ pytanie na zrozumienie (both, liczy się) → {"type": "mode", "is": "lesson"} → pytania na wyjście
```

Pełny przykład: „example-lesson” (templates/cogita/przyklad-lekcja.json).

## 8i. Dla kogo jest ścieżka i opowieść: "use" na górze przebiegu (2026-12-26)

**Ścieżka wieży** zawsze ma `"use": "self"` — jest dla uczącego się samego i nigdy nie służy jako lekcja. Bez niej uczeń samodzielnie do wieży nie dojdzie.

**Opowieść** (odcinek z `"flow"`) to jedna z czterech — przy każdej powiedz, która:

| Opowieść | "use" jej przebiegu |
|---|---|
| tylko dla jednej osoby | `"self"` |
| ta sama sam albo razem — nauczyciel prowadzi ją bez zmian | bez "use" (`"episode"` znaczy to samo); krok, który należy tylko do jednej formy, ma własne "use" (§8h) |
| jedna opowieść w dwóch wersjach | dwa odcinki z dwoma przebiegami przez te same wieże: `"self"` i `"lesson"`. Druga jest zbudowana inaczej (najpierw głosowanie, praca w grupach, doświadczenie, rozmowa). Nazwij opowieść w obu tytułach — klucza, który je łączy, nie ma |
| tylko z nauczycielem | `"lesson"` |

```json
"flows": [{"ref": "@kurs/f/lekcja-ulamki", "name": "Pizza na siedem osób — lekcja", "use": "lesson", "start": "s1", "graph": {…}}],
"episodes": [{"ref": "@kurs/ep/lekcja-ulamki", "name": "Pizza na siedem osób — lekcja", "kind": "story", "flow": "@kurs/f/lekcja-ulamki", "needs": ["@kurs/t/dzielenie"], "introduces": ["@kurs/t/ulamki"]}]
```

Odcinkiem przebieg staje się przez `"flow"` w odcinku, także z `"use": "self"` albo `"lesson"`. Kto nie prowadzi, nie widzi opowieści tylko z nauczycielem; opowieść dla obu form gra się samemu bez pytania. Nauczyciel włącza „Prowadzę” w menu ☰ świata. Import ostrzega przed nieznanym "use".

**Czytane, już nie budowane:** druga ścieżka do lekcji dla każdej wieży (przebieg z "unit" i `"use": "lesson"`), lekcja jako lista punktów (`classSessions`), planer „Zaplanuj lekcję”, jednostki na kilka lekcji (`units`, przykład `example-unit`). Stare dalej się otwierają.

## 8j. Jedna grafika na kilku slajdach i przejścia (2026-11-26)

**Grafika bazy** (`"graphics"` w JSON kursu) to rysunek (ten sam JSON co "drawing": size, elements, vars, controls…), który pokazuje kilka slajdów. Części, które slajdy zmieniają, mają `"id"`:

```json
"graphics": [{ "ref": "@kurs/g/atom", "name": "Atom",
  "drawing": { "size": [400, 240], "alt": "Jądro i elektrony",
    "elements": [ { "id": "jadro", "type": "circle", "x": 200, "y": 120, "r": 24, "fill": "accent" },
                  { "id": "e1", "type": "circle", "x": 280, "y": 120, "r": 6, "fill": "muted" } ] } }]
```

W kroku "show" (albo "choice" z "of"):

- `"drawing": "@kurs/g/atom"` — grafika taka, jaka jest;
- `"drawing": {"graphic": "@kurs/g/atom", "add": [ {część}, … ], "change": {"e1": {"x": 120, "fill": "ok"}}, "hide": ["e1"], "set": {"vars": {"n": 3}}}` — grafika i to, co dodaje TEN slajd: nowe części na wierzchu ("add"), zmiana części o danym "id" ("change" — wartości zastępują, także "motion"), części pominięte ("hide"), wartości na górze ("set"; "vars" łączą się z vars grafiki).

**Przejście między slajdami z tą samą grafiką** dzieje się samo: obraz zostaje, a tekst slajdu wchodzi na nowo. Część o tym samym "id" (albo o identycznej treści) zostaje — jej jednorazowe ruchy (wejście) nie grają drugi raz, pętle grają dalej; część w innym miejscu, rozmiarze, obrocie albo kolorze **płynnie przechodzi** ze starego stanu w nowy (0,7 s); nowa część gra swój ruch ("motion"), a bez niego się pojawia; część, której już nie ma, znika. Części z wyrażeniami ("=x0 + v*t") ruszają się same — nie przechodzą płynnie. Krok bez grafiki pomiędzy przerywa ciąg (następny slajd pokazuje grafikę od nowa, z jej wejściem).

Dobry wzór: najpierw slajd z gołą grafiką, potem kolejne slajdy, z których każdy dodaje albo przesuwa jedną rzecz (`"add"`/`"change"`) — uczący się widzi, co się zmieniło. Nie kopiuj rysunku do każdego kroku; nie zmieniaj na jednym slajdzie więcej niż dwóch–trzech części.

**Jak wchodzi slajd**: `"transition"` w "config" kroku albo na górze przebiegu (dla wszystkich jego kroków): `"fade"` (domyślnie, przenikanie), `"slide"` (wsuwa się z prawej), `"zoom"` (rośnie ze środka), `"none"` (od razu). Przy „mniej ruchu” (Wygląd) zawsze od razu. Import ostrzega przed nieznaną wartością i przed "@…", którego nie ma.

**Scena, która liczy, w opowieści (2026-12-20)** — obwód, zlewki, mapa pojęć z zestawów (`guide-kits`). Nauczyciel **pokazuje**, laboratorium **daje budować** — ta sama scena, te same zestawy:

- Kroki sceny (`"world": {"steps": […]}`) mówią i **robią**: `"do"` — łączy, kładzie kartę, przelewa, ustawia (`{"act": [{"name": "pour", "a": "kwas", "b": "zasada", "value": 20}]}`), `"pace": 0.5` — czas płynie wolniej, `"run": false` — czas stoi.
- Kolejne slajdy z tą samą grafiką i rosnącym `at`: `"drawing": {"graphic": "@kurs/g/zlewki", "set": {"at": 2}}` — każdy pokazuje scenę po wszystkich krokach do tego miejsca. Na jednym slajdzie kroki przechodzi się przyciskami ◀ ▶.
- Na slajdzie uczący się może sam spróbować (przesunąć suwak, dolać) — bez oceny. Oceniane jest dopiero pytanie `"interactive"` z `"sceneTask"`.
- Po pokazie zaproś do laboratorium (arkusz, `guide-workspaces`): to samo do zbudowania, z mniejszą liczbą gotowych części niż w pokazie.
- Przykład: przebieg „Pokaz: zlewki i migacz” w `example-scenes`.

## 9. Kolejność importu

1. Utwórz stronę (sam adres), jeśli opowieść jest prezentacją — przebieg musi znać jej adres.
2. Zaimportuj bazę wiedzy (knowledge-base): tematy, jednostkę z „Wymaga”, pytania ("about" — tematy), przebieg z "unit" (i "presentation").
3. Zaimportuj stronę (page): w "show.story.base" id bazy, w module "path" — "library" i "flow" (id przebiegu).
4. Sprawdź stronę narzędziami podglądu (check_page, preview_page), a bazę — get_knowledge_setup: przebiegi stoją tam w całości, a "landscapes" pokazuje stałą mapę każdego krajobrazu (komórki, obszary, regiony — bez wysokości). Odpis bazy powstaje w przeglądarce kogoś, kto w niej pisze — 45 s po ostatniej zmianie, póki karta jest otwarta, i od razu po imporcie; "SnapshotCurrent": false mówi, że baza zmieniła się później.

### Poprawki i usuwanie w tym samym imporcie

Jeden dokument może też zmieniać i usuwać to, co już jest — wszystko w jednym zapisie (albo nic):

```json
{"format": "recreatio.cogita.entities", "version": 1, "name": "Poprawki opowieści",
 "entities": [
  {"ref": "<id jednostki>", "data": {"wymaga": ["<id tematu A>", "<id tematu B>"]}},
  {"ref": "<id starego pytania>", "remove": true},
  {"ref": "@opowiesc/pytanie-nowe", "kinds": ["question"], "data": {"form": "one", "prompt": "…", "options": ["…", "…"], "correct": [0], "about": ["<id tematu A>"]}}
 ],
 "flows": [{"ref": "<id starego przebiegu>", "remove": true}]}
```

- Zmiana po identyfikatorze: tylko wymienione pola; "kinds" można pominąć; lista (tu "wymaga") zastępuje całą starą.
- Usunięcie: `{"ref": "<id>", "remove": true}`; podgląd wymienia każde z nazwą (można odznaczyć). Odwołania w polach innych wpisów ("about" pytań, "wymaga") znikają w tym samym zapisie; jeśli na wpis wskazuje przebieg ("unit", krok), zapis nie przejdzie — usuń albo popraw przebieg w tym samym dokumencie.
- Odpowiedzi uczących się zostają; karty usuniętego pytania przestają się liczyć (postępy, przegląd, krajobraz).

### Cały świat w jednym pliku ("wholeWorld", "part", 2026-11-22)

Gdy plik opisuje CAŁY świat (całą bazę), nie trzeba wypisywać usunięć: w nagłówku kursu `"wholeWorld": true` — to, co jest w pliku, zachowuje identyfikatory, a wszystko inne z bazy (wpisy i struktury: przebiegi, widoki, powtórki, szablony, zbiory, formularze, wejścia, nagrody, drogi, wyglądy, reguły, wartości) jest usuwane w tym samym zapisie. Nigdy: rodzaje, ustawienia, uwagi, odpowiedzi i postępy.

```json
{"format": "recreatio.cogita.course", "version": 1, "name": "Fizyka — mechanika",
 "wholeWorld": true, "part": "mechanika",
 "kinds": [ … ], "entities": [ … ], "flows": [ … ], "views": [ … ]}
```

- Podgląd zaczyna się od wiersza „CAŁY ŚWIAT: … zostanie usunięte” i wymienia każde usunięcie (można odznaczyć); serwerowe sprawdzenie importu (MCP) pokazuje to samo, zanim cokolwiek się zapisze.
- `"part"`: wszystko, co plik tworzy albo zmienia, należy do tej części; z `"wholeWorld": true` usuwane jest tylko to, co należy do TEJ części. To, co nigdy nie przyszło z częścią, zostaje (podgląd je liczy) — zaimportuj część raz z `"part"`, żeby jej istniejące elementy do niej należały. Duży świat (fizyka) dziel tak na części, jedna część = jeden plik.
- To, czego nie ma w pliku, ale plik na to wskazuje (id albo trwała nazwa), zostaje — z ostrzeżeniem. Odwołania jak przy `"remove": true`: przebieg innej części, który wskazuje na usuwany wpis, zatrzymuje zapis.
- Eksport bazy zaimportowany z `"wholeWorld": true` niczego nie usuwa. Do 20 000 elementów w jednym zapisie (duży idzie w częściach, ale zapisuje się w jednej transakcji).

### Kolor w tekście slajdu (2026-11-21)

Słowa na slajdzie można pokolorować: `[te słowa]{.red}` (kolory `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `gray`, a `mark` — zakreślacz). Stała paleta, czytelna w jasnym i ciemnym wyglądzie; nieznany kolor — tekst bez koloru i ostrzeżenie w imporcie. Szczegóły: „guide-visuals” §6a.

## 10. Typowe błędy

- Pytania z jednostką w "about" — jednostka dostaje karty, opada bez opowieści, a jej przycisk ćwiczy karty.
- Spis treści na początku („Na tej drodze: …”), slajd „Ruszamy?”, zdania o aplikacji („Ta wieża czeka teraz na zdobycie”) — zacznij od samej rzeczy.
- Pusty wybór: krótko / długo, łatwo / trudno, „umiem / wyjaśnij mi”, trzy kopie drogi (dla dzieci, dla szkoły, dla dorosłych) — wybór jest tam, gdzie coś daje (§5); każde rozwidlenie wymienia `path.roads`, zostaw to, o którym umiesz powiedzieć, co daje.
- Pytanie `"flash"` (samoocena) — w świecie wiedzy każdą odpowiedź ocenia komputer.
- Blok pytań, przegląd albo slajd z podsumowaniem na końcu ścieżki (`path.repeatsAtEnd`) — ścieżka kończy się, gdy rzecz jest wyjaśniona; sprawdza wieża. Ścieżka przez kilka wież — jedna ścieżka prowadzi do jednej wieży; przez kilka wież idzie opowieść (§12).
- To samo pytanie jeszcze raz po błędzie (`"then": "retry"`) — slajd pomocy, potem łatwiejsze pytanie tej samej grupy (§8g).
- Pytanie klasy (głosowanie, przewidywanie) z "about" — trafia do wieży (`question.classInTower`).
- Strona bez "story.base" — odpowiedzi zostają w przeglądarce, Nauka ich nie widzi.
- "unit" wskazuje temat zamiast jednostki.
- Bramka z "band": "known" zaraz po jednej odpowiedzi — "known" wymaga powtórek; do „przeszedł drogę” użyj "learned".
- Rozwidlenie bez powrotu — po pierwszej drodze opowieść idzie dalej i reszta dróg przepada; użyj bramki z powrotem albo "chapters".
- Kopia storyboardu w "graph" przebiegu — dwa grafy rozjeżdżają się; wystarczy "presentation".
- Sceny wstępu i spotkania bez "about" — ścieżka nie ma ich kroków.
- Długi przegląd z całą głęboką treścią w środku — rozdziel: przegląd krótki, głębsze w osobnych opowieściach przez "detour".
- Zagłębienie bez krawędzi "done" (albo "skip" przy "optional": true) — ścieżka ma ślepy zaułek; dwie opowieści, które przez zagłębienia wchodzą jedna w drugą — import odrzuca koło.
- Cytat wpisany w akapit jako „**Cytat (T. Bosco):** „…”” — pokazuje się jak zwykły tekst. Cytat to osobny akapit z „> ” (rozdział 11).

## 11. Tekst kroku: akapity, cytaty, przypisy (2026-11-05)

Pola "markup" (tekst wpisu, który krok pokazuje) czyta się na ekranie kroku — od lewej, w szerokości do czytania. Żeby wyglądały czysto:

- Krótkie akapity (2–4 zdania), oddzielone pustą linią; śródtytuł `## …` tylko przy dłuższym tekście.
- **Cytat** — osobny akapit, każda linia od `> `; słowa w cudzysłowie, źródło jako przypis na końcu słów; ostatnia linia `> — Kto` to podpis pod cytatem:

  ```
  > „Wszystkie następne lata zostały głęboko naznaczone tym snem.” [@bosco-biografia, s. 5]
  > — Teresio Bosco
  ```

  Pokazuje się jako wyróżniony blok z podpisem po prawej.
- **Źródło** — `[@klucz-dzieła, s. 12]` na końcu zdania (dzieło w bibliotece, z której baza korzysta); przypisy numerują się same i stoją pod tekstem, kolejne z tego samego dzieła jako „Tamże”. Nie pisz numerów, list „Przypisy” ani źródeł w nawiasach ręcznie.
- Odesłanie do innej części opowieści albo innego wpisu — `[[słowa|@wpis]]` (link), nie cudzysłów z nazwą.
- Przejście dalej daje przycisk „Dalej →” pod tekstem — nie kończ tekstu zdaniem „kliknij dalej”.

## Slajdy i pytania (2026-11-05)

- **Pytanie → slajd.** Zacznij "explain" każdego pytania od 1–2 slajdów opowieści (wpisów z „Treścią w blokach”, które pokazuje krok "show"), potem temat. Po odpowiedzi uczący się widzi te slajdy pierwsze, narysowane jak w odtwarzaczu (zwinięte), a pod nimi „Zobacz w opowieści” — podgląd opowieści na tym slajdzie, który niczego nie zapisuje (nawet gdy opowieść jest zamknięta lub nie zaczęta; nad nią drabina zagłębień, np. „Etap 1 › Sen dziewięciolatka”).
- **Slajd → pytania.** Każdy slajd pokazuje „Pytania do tego slajdu (N)” (pytania, których "explain" go wymienia) z „Ćwicz”: w odtwarzaczu w menu „⋯”, we wpisie slajdu obok odwołań.
- **Mapa „Pytania”.** Obok mapy opowieści: jedno pole na grupę pytań o tych samych początkowych slajdach, przy swojej opowieści, w kolejności slajdów. Pytanie o całą opowieść (np. oś czasu) ma w "explain" JEDNOSTKĘ opowieści — stoi w polu „Cała opowieść”.
- **Tytuł slajdu.** Odtwarzacz pokazuje "title" kroku "show"; bez niego — nazwę slajdu (jego etykietę, np. „tytul”). Nie powtarzaj tytułu w tekście.
- **Pisownia bloków.** Pusta linia w akapicie = nowy akapit. Cytat: wiersze „> …” i ostatni „> — Autor, Dzieło”. Przypisy: [^1] w tekście i „[^1]: …” na końcu (lista „Przypisy” powstaje sama). Import ostrzega przed: „Cytat (…):”, ręcznie pisaną listą „Przypisy”, „kliknij dalej”, cytatem bez „> —” i cytowaniem [@…] w treści pytania.
- **Miejsce w opowieści** jest w postępie uczącego się (krok, odwiedzone, ukończona, cele). Import, który zmienia identyfikatory kroków, nie kasuje postępu: odtwarzacz zaczyna od pierwszego nieodwiedzonego kroku, „ukończona”, cele i przebyte drogi zostają. Dawaj krokom stałe "id" (np. "s<klucz slajdu>").

## 12. Opowieść-odcinek: słuchowisko i interaktywna historia na przebiegu (2026-12-13)

Części 1–11 mówią o opowieści, która jest **ścieżką jednej wieży** (jednostka + przebieg, linia na mapie). Ta część mówi o czymś innym: o **odcinku** — opowieści, która prowadzi przez **kilka wież naraz**, czytanej jak rozdział albo słuchanej jak audiobook, ze slajdami, obrazami, muzyką, filmem, tekstem podświetlanym w rytm nagrania i pytaniami, na które uczący się odpowiada **w imieniu postaci**. Technicznie to odcinek (warstwa opowieści, `guide-layers`) odtwarzany **przez przebieg**: `"episodes": [{"ref": "@sowa/ep", "kind": "story", "flow": "@sowa/f/opowiesc", …}]`, a przebieg ma `"use": "episode"` (dla jednej osoby i z nauczycielem; tylko dla jednej z tych form: `"self"` albo `"lesson"`, §8i). Dokładna składnia każdego klucza: format `knowledge-base`, część „Warstwy” → „Odcinki na przebiegach i media na slajdach”. Krótki przykład zapisu do zaimportowania: **`example-story`** (każdy klucz na kilku krokach). Przykłady w tej części to małe ilustracje z jednej wymyślonej opowieści („Sowa z rysą”: trzech chłopców, sowy z wapienia w Ojcowie, nieuczciwy sprzedawca) — nie gotowy kurs do skopiowania; nazwy w fragmentach JSON są poglądowe.

Kiedy odcinek, a kiedy jednostka (1–11):

| Właściciel chce … | Buduj |
|---|---|
| nauczyć jednej wieży krok po kroku, z pomocą po każdym błędzie | ścieżkę wieży (części 1–11, `guide-good-world`) — zawsze najpierw |
| opowieść, w której uczący się działa: odpowiada jako postać, wybiera, przewiduje | **odcinek na przebiegu** (ta część) |
| lekcję, którą prowadzi nauczyciel | odcinek na przebiegu z `"use": "lesson"` albo ta sama opowieść prowadzona bez zmian (§8h–8i) |
| opowieść, podcast albo film, którego się słucha albo ogląda — bez pytań w środku | odcinek z segmentami albo z jednym nagraniem i znacznikami (`guide-layers` §4) |

**Obie formy są pełnowartościowe.** Pytania w opowieści są nieobowiązkowe i żadna kontrola ich nie żąda; formę wybierasz z właścicielem — do tego, co opowieść ma zrobić.

**Opowieść jak wieża czegoś wymaga i coś wprowadza (2026-12-20).** Każdy odcinek mówi: `"needs": ["@wieża", …]` — co słuchacz musi już wiedzieć; `"introduces": ["@wieża", …]` — jaką wiedzę opowieść wnosi. `"needs": []` znaczy „otwarta dla wszystkich” — pierwsza opowieść świata zwykle taka jest. To, co w świecie stoi bezpośrednio przed wprowadzaną wieżą, należy do "needs" albo opowieść wprowadza to także (`story.needsGap`); ta sama wieża nigdy nie stoi w obu listach. Opowieść stoi na liście, na mapie i w panelach swoich wież, z znakiem „dla wszystkich” przy `"needs": []`. Opowieści mogą się nakładać: kilka może iść przez te same wieże.

**Osoba opowieści najpierw pyta (2026-12-24).** Na mapie opowieść to osoba. Gdy jej `"needs"` nie jest jeszcze spełnione, osoba ma małą kłódkę: przed opowieścią sama zadaje **tylko brakujące pytania** — to, na co uczący się odpowiedział już dobrze gdziekolwiek (i niedawno), jest pomijane; gdy nic nie brakuje, od razu ma dymek i można słuchać. Zła odpowiedź nie ma skutków, można w każdej chwili odejść i zachować to, co już odpowiedziane. To zastępuje dawną zasadę „początek każdej opowieści jest otwarty dla wszystkich”; `"needs": []` dalej znaczy „otwarta dla wszystkich”.

- `"needs"` może wymieniać **wieże i pojedyncze pytania** (`"@pytanie"`). Pytanie w `"needs"` = osoba pyta **dokładnie o nie**. Wieża bez wymienionych pytań = osoba bierze jej najszersze pytania (te, które przez `"covers"` zawierają najwięcej innych, `guide-parts` §3a), najwyżej trzy. Nic innego (slajd, jednostka, temat bez pytań) do `"needs"` nie wchodzi (`story.needsKind`).
- `"before"` — co osoba mówi przy kłódce, jedno albo dwa zdania („Zanim zaczniemy: pokaż mi, co już wiesz o skałach.”); `"welcome"` — co mówi potem, gdy kłódka zmienia się w dymek („Dobrze, teraz mogę ci opowiedzieć, co znalazłam w jaskini.”). Oba nieobowiązkowe; bez nich aplikacja mówi ogólne zdanie. Najwyżej około 240 znaków (`story.sayLong`). Bez słów walki: osoba prosi, nie wyzywa.

Przykład: `{"ref": "@sowa/ep", …, "needs": ["@skaly/q-wapien-co", "@skaly/osady"], "introduces": ["@skaly/kras"], "before": "Zanim zaczniemy: czy wiesz, z czego jest ta skała?", "welcome": "Tak, to wapień. Chodź, pokażę ci jaskinię."}` — osoba pyta o jedno wymienione pytanie i o najwyżej trzy najszersze pytania wieży „osady”, chyba że uczący się już je zna.

Odcinek **nie jest ścieżką wieży**: nie jest linią na mapie, nie zalicza wieży, a kontrole ścieżek (`path.*`, `line.ticket`, `fork.*`, `mistakeTag.*`) go nie dotyczą. Liczy się przez **grupy pytań**: każda dobra albo zła odpowiedź w odcinku liczy się dla grupy pytania dokładnie tak jak w bazie, a wiedza wraca później w powtórkach bazy z innymi danymi. Dlatego pod odcinkiem musi stać dobra baza (wieże, grupy z pytaniem "base", pomoc po błędach) — `guide-layers` §1–§2.

Audiobook nagrywa właściciel **poza Recreatio**. Nie ma syntezy mowy, ustawień głosu ani nagrywania w aplikacji. **Najpierw JSON, pliki nieobowiązkowe**: ty piszesz JSON — tekst, postacie, slajdy, pytania, przebieg, odcinek i pozycje `media` jako deklaracje (`"name"`, `"mime"`, `"package"`: nazwa pliku, który właściciel dołączy) — a właściciel importuje go tak, jak jest. Pliki (nagrania, muzykę, obrazy, filmy, VTT) dołącza później: w tym samym imporcie JSON (każda pozycja media proponuje swój plik) albo importując ten sam JSON jeszcze raz z plikami; ZIP jest przyjmowany, ale nigdy nie jest wymagany. Zadeklarowane medium bez pliku to tylko informacja — opowieść działa w trybie czytania od pierwszego importu. Nie wymyślaj nagrań: piszesz tekst tak, żeby dało się go dobrze przeczytać na głos (12.8), deklarujesz, co właściciel nagra, i mówisz mu, jakich plików się spodziewasz.

### 12.1 Pisz etapami i pokazuj każdy etap właścicielowi

Nie pisz od razu JSON-a ani całej opowieści. Po każdym etapie pokaż wynik właścicielowi i poczekaj na odpowiedź — poprawka na etapie jednego zdania kosztuje minutę, na etapie gotowego przebiegu cały dzień.

1. **Jedno zdanie**: kto chce czego, co mu przeszkadza, czego uczący się nauczy się po drodze. *„Trzech chłopców odkrywa, że sprzedawca pamiątek w Ojcowie odlewa „wapienne” sowy z gipsu i niszczy tym starego rzeźbiarza — a żeby to udowodnić, muszą naprawdę zrozumieć wapień, gęstość i reakcję z kwasem.”*
2. **Trzy zdania**: początek — komplikacja — rozwiązanie.
3. **Trzy akapity**: to samo z głównymi zwrotami akcji i z tym, gdzie stoją momenty wiedzy.
4. **Cała opowieść**: sceny po kolei, dialogi, bez interakcji. Na tym etapie właściciel czyta historię jak historię.
5. **Interakcje**: dla każdej sceny — kim jest uczący się (którą postacią), co robi (dialog pytań, przewidywanie, wybór), które grupy pytań to ćwiczy, co się dzieje po złej odpowiedzi. Tabela wystarczy.
6. Dopiero teraz **JSON** (12.9), `check_import`, poprawki.

Na każdym etapie **tnij, co nie niesie historii**: scenę, która niczego nie zmienia, postać, która tylko „jest”, wyjaśnienie, którego nikt w historii nie potrzebuje. **Każda postać poboczna ma funkcję** — w „Sowie”: przewodnik daje wiedzę o jaskini (beat 1), pani Nowak daje powód do szukania skały i do pytania przy tablicy, Pan Zenon jest osobą, która ma coś do stracenia, Lisek jest przeciwnikiem, wujek Staszek daje dorosłą obecność na konfrontacji, mama Adriana (dziennikarka) daje termin (artykuł w poniedziałek) i stawkę (fałszywy zarzut w gazecie), policjant daje ostateczny sprawdzian argumentu. Gdy postaci nie da się tak opisać jednym zdaniem — wytnij ją albo połącz z inną.

### 12.2 Początek: konkretne miejsce, coś się dzieje

- Zacznij **w konkretnym miejscu, w którym coś się dzieje**: „Klasa stoi w Jaskini Łokietka. Przewodnik świeci latarką na naciek.” — nie „Jan był ciekawskim chłopcem, który lubił przyrodę”.
- **Nigdy nie otwieraj opisem postaci.** Postacie pokazują się przez to, co robią i mówią: Piotrek, który bierze najbłyszczący kamień, bo „ten na pewno jest cenny”, mówi o sobie więcej niż akapit charakterystyki.
- Opisy postaci możesz napisać **po** opowieści — dla właściciela i dla portretów, nie dla słuchacza. To notatka poza bazą: osobnego rodzaju dla postaci nie ma (12.8).
- Pierwsza scena ma już zawierać pierwszy moment wiedzy (beat 1: jak powstała jaskinia) — ale jako coś, co dzieje się w scenie, nie jako wykład przed nią.

### 12.3 Stawka: ktoś sympatyczny ma coś do stracenia, i jest termin

- Potrzebna jest **sympatyczna osoba, która może coś stracić**: Pan Zenon od 45 lat rzeźbi sowy z wapienia z doliny, pozwala Piotrkowi potrzymać dłuto — i mimochodem mówi, że po sezonie chyba da sobie spokój. Od tej chwili słuchacz wie, o co toczy się gra, zanim bohaterowie to zrozumieją.
- Potrzebny jest **termin**: artykuł ukaże się w poniedziałek; jeśli do tego czasu prawda nie wyjdzie na jaw, gazeta napisze, że obaj sprzedawcy sprzedają gips.
- Stawka rośnie w trakcie: najpierw chodzi o sowę za kieszonkowe, potem o rzeźbiarza, potem o jego dobre imię w gazecie, na końcu o Piotrka trzymanego za kołnierz.

### 12.4 Coś musi pójść źle — i bohaterowie to pogarszają

Opowieść, w której każda próba się udaje, jest wykładem. Zaplanuj porażki:

- **Test, który zawodzi z powodu, który później okaże się kluczem.** Ocet na sowie Liska nie musuje — bo sowa jest szkliwiona. Szkliwo wraca w beat 7 jako odpowiedź: uczciwy test potrzebuje niepokrytego kawałka.
- **Niewinny cierpi przez błąd bohaterów.** Lisek kapie octem na sowę Zenona — też nic. Dziennikarka notuje, że „widocznie obaj sprzedają gips”. Chłopcy, którzy chcieli pomóc, właśnie zaszkodzili.
- **Fałszywe oskarżenie i przyłapanie.** Piotrek zakrada się do furgonetki Liska i zostaje złapany; Lisek wzywa policję na „włamywacza”.
- **Sprytny przeciwnik używa półwiedzy bohaterów przeciwko nim.** Lisek wie, że dzieci znają test z octem, i robi z niego przedstawienie; wielkodusznie zwraca chłopcom pieniądze i zabiera ich sowę — usuwając dowód. Przeciwnik, który jest głupi, nic nie uczy.
- Rozwiązanie przychodzi z **wiedzy, którą uczący się właśnie zdobył** (świeży surowy odlew nie musuje), nie z przypadku.

### 12.5 Każdy moment wiedzy ma powód w fabule

- **Wiedza nigdy nie pada „bo tak”.** Każde pytanie ma powód w historii: Piotrek zostaje wywołany do tablicy, bo szeptał na lekcji (beat 4); chłopcy szukają skały, bo pani Nowak zadała projekt; Adrian mierzy gęstość, bo sowa wydała mu się dziwnie lekka (beat 3).
- **Każdy rekwizyt ma wiarygodne źródło**: ocet z kuchni, waga kuchenna i garnek z wodą do pomiaru objętości przez wyparcie, kamień ze strumienia (bo starszy pan powiedział, gdzie leżą dobre), woda wapienna — tylko tam, gdzie da się ją sensownie zdobyć.
- **Sprawdź naukę**, zanim napiszesz scenę: wapienia nie da się odlać, gipsu tak; wapień ma gęstość ok. 2,6–2,7 g/cm³, gips ok. 2,3, odlew gipsowy ok. 1,0–1,3; kwas octowy z kuchni jest słaby, ale z wapieniem musuje; szkliwo zatrzymuje reakcję; CO₂ wykrywa woda wapienna. Liczby, które padają w historii, muszą pasować do odpowiedzi pytań.
- Prowadź **tabelę momentów wiedzy**: scena → powód w fabule → grupy pytań → co z tego wraca później. Każdy wiersz bez powodu w fabule to scena do przepisania.

### 12.6 Interakcje (gdy opowieść je ma): uczący się działa jako postać

- **Uczący się jest jedną z postaci** („jako Jan”, „jako Piotrek”, „jako szepczący pomocnik Piotrka”) i odpowiada na to, co ta postać właśnie musi wiedzieć. Pytanie mówi głosem sceny: „Jan, co wydrążyło tę jaskinię?” — nie „Wybierz poprawną odpowiedź”.
- **Wolę krótkie dialogi kilku pytań niż pojedyncze pytania**: przewodnik pyta, Jan odpowiada, przewodnik dopytuje (beat 1: co to za skała i skąd → jak deszcz z CO₂ ją rozpuszcza → jak rosną nacieki). Każde pytanie ma wyjścia `"right"` i `"wrong"` do krótkich slajdów-reakcji wypowiadanych przez postać.
- **Zła odpowiedź to pech postaci, a pomaga inna postać**: Adrian szepcze podpowiedź, przewodnik mówi „pomyśl o deszczu”. Potem druga próba — ale **nigdy to samo pytanie w tej samej formie**: w opowieści pytanie zadane drugi raz tymi samymi słowami brzmi nienaturalnie (nikt tak nie rozmawia). Druga próba to **inne pytanie tej samej grupy** (`"group"`): inny wariant (inne dane, inna sytuacja), to samo zagadnienie powiedziane przez inną postać („Adrian: a jak myślisz, skąd w ogóle ta dziura w skale?”) albo łatwiejsze pytanie krok po kroku. W przebiegu: pytanie → `"wrong"` → slajd pomocy → **drugi krok pytania z innym pytaniem** → `"right"` dalej, `"wrong"` (druga porażka) → slajd, w którym inna postać wyjaśnia, i opowieść idzie dalej. Nie używaj skrótu `"retry"` ani `"onWrong"` z `"then": "retry"` i nie prowadź krawędzi z powrotem do tego samego kroku pytania; dwa kroki z tym samym pytaniem też nie (`story.questionRepeated`). Gdyby przebieg mimo to wrócił do tego samego kroku, odtwarzacz zada inny, jeszcze niepokazany wariant grupy (najpierw pytanie tego odcinka, potem pytanie bazy) — a bez niego to samo pytanie; nie polegaj na tym. Nikt nie utyka w pętli; nikogo nie karze się powtarzaniem.
- **Ślepe uliczki uczą i wracają.** W wyborze (beat 8: kupić drugą sowę / rozbić naszą / znowu policja / zdobyć jego surowy materiał) każda zła opcja prowadzi do krótkiego slajdu, który mówi, *dlaczego* to nie zadziała (Lisek nie sprzeda, Lisek zabrał naszą sowę, policja nie ma nic nowego) — i z powrotem do wyboru. Przynajmniej jedna opcja prowadzi dalej (inaczej `story.choiceNoWayOn`). **Przebyta droga jest potem niedostępna**: po powrocie do wyboru opcja, którą uczący się już poszedł, stoi przekreślona i nieaktywna z dopiskiem „już sprawdzone” (widać, co już zbadał), a do wyboru zostają pozostałe. W przebiegu odcinka to zachowanie domyślne każdego `"choice"` (`"once": true`); `"once": false` przy kroku zostawia wszystkie opcje wybieralne (np. wybór, do którego się wraca, żeby powtórzyć scenę). Gdy przebyte są wszystkie opcje, wszystkie znów są dostępne — wybór nigdy nie staje się ślepym zaułkiem. Dlatego **opcja, która prowadzi dalej, nie powinna wracać do wyboru** (np. dalej → pytanie → `"wrong"` → z powrotem do wyboru): po powrocie byłaby już przekreślona, a uczący się musiałby najpierw jeszcze raz przejść ślepe uliczki (`story.choiceWayOnTaken`) — błąd na tej drodze obsłuż na niej samej. Początek odcinka od nowa znów otwiera wszystkie opcje.
- **Gałęzie są krótkie i się schodzą.** Dwie, trzy sceny, potem wspólna droga. Długie osobne zakończenia to dwa razy więcej nagrań i połowa słuchaczy, która ich nie usłyszy.
- **Przewidywania** (`{"type": "question", "config": {"of": "@…", "predict": true}}`) przed rozstrzygnięciem: „co się stanie, gdy Lisek poleje octem sowę Zenona?” (beat 6). Nigdy się nie liczą — służą napięciu. Rozwiązanie pokazuje następna scena.
- **Każde pytanie jest oceniane przez komputer** i należy do grupy z pytaniem "base" (to samo zjawisko z innymi danymi): pytanie opowieści `"scope": "narrative"`, `"owner": "@sowa/ep"`, ta sama `"group"` i to samo `"about"` co pytanie bazy (`guide-layers` §2, §8.3). Każda możliwość ma `"feedback"`.
- **Odpowiedzi z klocków** (`"form": "build"`, `"order"`) dobrze robią argumentację (beat 10: argument dla policjanta) i kolejność czynności (beat 9: odlewanie gipsu). Przy złej kolejności reakcja postaci pyta o brakujące ogniwo („a dlaczego u starszego pana też nie musowało?”) i daje drugą próbę.
- **Interakcja nie jest obowiązkiem.** Opowieść grana (jak „Sowa z rysą”) żyje z tego, że uczący się działa; podcast opowiada i na tym poprzestaje. Pytaj tam, gdzie pytanie należy do sceny — nie po to, żeby co kilka minut coś padło.

### 12.7 Rytm klasycznego słuchowiska kryminalnego

- **Od razu w akcję** — pierwsza scena już się dzieje (12.2).
- **Spokojne sceny między szczytami**: po konfrontacji wieczór u Zenona, herbata, szkliwo. Słuchacz musi odetchnąć, a ty masz miejsce na wiedzę.
- **Wskazówki leżą otwarcie w dialogu**: sowa „dziwnie lekka”, „ta sama rysa na uchu”, Lisek, który chętnie sam kapie octem. Słuchacz może zgadnąć — i powinien móc.
- **Podsumowanie przed każdym decydującym momentem**: zanim chłopcy pójdą do furgonetki, Adrian krótko mówi, co wiedzą, a czego nie. To także naturalne miejsce na punkt kontrolny (`"after": "<ten krok>"`).
- **Rozwiązanie wyjaśnia każdą wskazówkę.** Zrób listę wskazówek: gdzie podana → gdzie wyjaśniona. Wskazówka bez wyjaśnienia to dziura; wyjaśnienie bez wcześniejszej wskazówki to oszustwo wobec słuchacza.

### 12.8 Pisz dla ucha

- **Prawdziwe czynności i dźwięki zamiast streszczeń**: „Ocet syczy na kamieniu. Na sowie — nic. Kropla spływa po szkliwie.” zamiast „Przeprowadzili test, który nie dał wyniku”.
- **Krótkie, mówione zdania.** Jedno zdanie = jeden oddech. Liczby tak, jak się je mówi („dwa i siedem dziesiątych grama na centymetr sześcienny” w tekście czytanym, „2,7 g/cm³” na slajdzie — gdy obie wersje się różnią, slajd pokazuje to, co słychać, inaczej karaoke nie trafi; patrz niżej).
- **Rozróżnialne głosy**: każda postać ma swój nawyk mowy (Piotrek przesadza, Adrian liczy, Jan pyta, Lisek mówi „proszę pana” i się śmieje). Słuchacz bez obrazu musi wiedzieć, kto mówi, po dwóch słowach.
- **Miejsce, którego można dotknąć (2026-12-26)**: nazwę miejsca w slajdzie albo w tekście nagrania zapisz jako link `[[Kock|map:51.6417,22.4417]]` (najpierw szerokość, kropka dziesiętna; opcjonalnie przybliżenie: `@12`). Dotknięcie zatrzymuje opowieść i dźwięk i otwiera mapę w tym miejscu; po zamknięciu opowieść idzie dalej od tej samej sekundy. Gdy nazwa jest odmieniona, dodaj nazwę na mapę: `[[Kocku|map:51.6417,22.4417 Kock]]`; gdy miejsce jest wpisem z polem `geo`: `[[Kocku|map:@miejsca/kock]]`. W `sync` pisz same słowa, bez linku. Import zgłasza złe współrzędne i nieznane wpisy.
- **Kto mówi, stoi w samym tekście**: w rozmowie „Anna: …”. Żadnej linii z imieniem nad slajdem; `"speaker"` przy kroku jest czytane, ale już się go nie pisze. Imienia przed dwukropkiem lektor nie czyta — fragment karaoke zaczyna się po nim i mimo to pasuje.
- **Narrator mówi mało** — miejsce, czas, czynność; resztę niosą dialogi.
- **Tekst slajdu = to, co słychać.** Karaoke dopasowuje fragmenty nagrania do tekstu slajdu (litery i cyfry); didaskalia, które lektor pomija, psują dopasowanie (`story.syncUnmatched`). Uwagi dla lektora pisz w osobnej notatce dla właściciela, nie w tekście slajdu.
- Jeden slajd to ok. 20–40 sekund mówienia; dłuższa scena to kilka slajdów (każdy z własnym obrazem albo bez).

### 12.9 Zapis: od opowieści do paczki

Kolejność w jednym dokumencie `recreatio.cogita.course` (import sam układa kolejność zapisu):

1. **Wieże i pytania bazy**, jeśli nie ma ich jeszcze w świecie — każda grupa pytań opowieści musi mieć pytanie "base".
2. **Rodzaj**: slajd opowieści (tytuł, tekst, „O czym” → wieże) — ten sam co w ścieżkach świata. Własnego rodzaju „Postać” nie ma: to ty pilnujesz, żeby ta sama osoba miała wszędzie to samo imię i ten sam obraz (portret jako `"image"` kroku, zawsze to samo medium).
3. **Slajdy** — tekst dokładnie taki, jaki przeczyta lektor (12.8); „O czym” linkuje wieże, więc kroki slajdów same linkują ich grupy.
4. **Pytania opowieści**: `"scope": "narrative"`, `"owner"` = odcinek, `"group"` i `"about"` jak pytanie bazy, `"feedback"` dla każdej możliwości.
5. **Przebieg odcinka**: `"use": "episode"`, bez `"unit"`; kroki z **stałymi `"id"`** (np. `"jaskinia-1"`, `"tablica-3"` — postęp uczących się i punkty kontrolne wiszą na nich, ponowny import ich nie zmienia). W `"config"` kroków: `"audio"`, `"music"` / `"music": null`, `"image"` + `"alt"`, `"video"`, `"sync"` / `"syncFile"` (jeden fragment na wypowiedź osoby wystarczy), ewentualnie `"links"`. Pytania z `"audio"` (pytanie przeczytane), reakcje jako zwykłe kroki `"show"`.
6. **Odcinek**: `{"ref": "@sowa/ep", "name": "Sowa z rysą", "kind": "story", "needs": [], "introduces": ["@skaly/wapien", "@skaly/kras"], "welcome": "Dobrze, że jesteś. Posłuchaj, co znalazłam w jaskini.", "towers": [...], "flow": "@sowa/f/opowiesc", "pause": 1.2, "checkpoints": [{"id": "c1", "after": "jaskinia-koniec", "name": "Po jaskini"}]}`. `"kind": "story"`, dopóki nie ma nagrań (czytanie najpierw); `"audio"`, gdy audiobook jest gotowy. Punkty kontrolne są nieobowiązkowe; bez `"groups"` punkt proponuje grupy przebytych kroków. **Po odcinku aplikacja zawsze sama daje trzy możliwości** — nic do tego nie piszesz: (1) wszystkie grupy pytań powiązane z opowieścią, a do tego grupy wież z `"introduces"`, których opowieść nigdzie nie wymienia; (2) tylko te, na które w opowieści odpowiedziano źle albo których nie zadano; (3) nic. Grupa, na którą w opowieści odpowiedziano dobrze, w drugiej możliwości nie wraca; raz zła zostaje, nawet jeśli łatwiejsze pytanie poszło potem dobrze. Każda grupa pada raz i nigdy tym samym pytaniem, dopóki jest inne: najpierw nowe pytanie odcinka, potem nowe pytanie bazy. Odpowiedzi liczą się jak w każdej powtórce, a „Powtórka” ukończonego odcinka otwiera ten sam wybór. Dlatego pytania bazy piszesz tak, by nie potrzebowały niczego z fabuły (bez imion postaci, bez „ta sowa”); grupa bez pytania odpada (`layer.boundNoBase`).
7. **Media jako deklaracje**: obrazy (`image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`), nagrania, muzyka, filmy — każde z `"name"`, `"mime"` i `"package"` (nazwa pliku). Deklaruj tylko to, co właściciel naprawdę dołączy; kroki bez nagrań po prostu ich nie mają (w odcinku `"story"` to nie jest uwaga).
8. **Pliki później i nieobowiązkowo**: właściciel dołącza je w imporcie JSON (dopasowanie po `"package"` albo nazwie pliku) albo w ZIP-ie (`course.json` + pliki + VTT z `"syncFile"`). `check_import` sprawdza sam JSON; z ZIP-em przez `start_upload` także pliki.

Fragment — dialog z reakcjami i drugą próbą INNYM pytaniem tej samej grupy (beat 1):

```json
{"id": "jaskinia-q1", "type": "question", "config": {"of": "@sowa/q/jan-skala", "audio": "@sowa/m/q01"}},
{"id": "jaskinia-q1-pomoc", "type": "show", "config": {"of": "@sowa/s/pomoc-skala"}},
{"id": "jaskinia-q1-znowu", "type": "question", "config": {"of": "@sowa/q/adrian-skala-krok"}},
{"id": "jaskinia-q1-dobrze", "type": "show", "config": {"of": "@sowa/s/q1-dobrze"}},
{"id": "jaskinia-q1-adrian", "type": "show", "config": {"of": "@sowa/s/q1-adrian-wyjasnia"}}
```

Kto mówi, stoi w tekście: slajd `pomoc-skala` zaczyna się od „Adrian: Pomyśl o deszczu …”, pytanie `jan-skala` od „Przewodnik: Janku, …”. Krawędzie: `jaskinia-q1` `"right"` → `jaskinia-q1-dobrze`, `"wrong"` → `jaskinia-q1-pomoc` → `jaskinia-q1-znowu` (pytanie `@sowa/q/adrian-skala-krok` — ta sama `"group"` co `@sowa/q/jan-skala`, ale inne słowa, inna postać i łatwiej, krok po kroku); `jaskinia-q1-znowu` `"right"` → `jaskinia-q1-dobrze`, `"wrong"` (druga porażka) → `jaskinia-q1-adrian`; oba slajdy → następne pytanie dialogu. Żadna krawędź nie wraca do `jaskinia-q1`.

**Audiobook później.** Właściciel nagrywa poza aplikacją i importuje ten sam dokument jeszcze raz z dołączonymi plikami (i ewentualnie dopisanymi `"audio"`, albo jednym długim plikiem: `"media"` przy odcinku i `"at": "m:ss"` przy krokach, oraz VTT). Te same `ref` i `id` kroków = postęp i odpowiedzi uczących się zostają; media i synchronizacja są zastępowane w miejscu. Gdy odcinek ma nagrania, zmień `"kind"` na `"audio"`.

### 12.10 Kontrole i lista kontrolna

Kontrole (podgląd importu, `check_import`, `get_world_checks` — jedna implementacja):

| Kod | Waga | Znaczy | Popraw |
|---|---|---|---|
| `story.flowMissing` | must | `"flow"` odcinka nie wskazuje przebiegu | popraw @nazwę albo dodaj przebieg |
| `story.unreachable` | must | do kroku nie prowadzi żadna droga | dodaj krawędź albo usuń krok |
| `story.choiceNoWayOn` | must | każda opcja wyboru wraca do niego | jedna opcja musi prowadzić dalej |
| `story.otherOwner` | must | krok pyta pytanie opowieści innego odcinka (nie blokuje importu — odtwarzacz pomija ten krok) | zmień `"owner"` albo pytanie |
| `story.checkpointStep` | must | `"after"` nie wskazuje kroku | wpisz `"id"` kroku przebiegu |
| `story.mediaMissing` / `story.mediaUnreadable` | must | wskazane medium nie jest w ogóle zadeklarowane w `"media"` / dołączonego pliku nie da się odczytać | zadeklaruj je / dołącz plik jeszcze raz |
| `story.pastEnd` | must | `"at"` albo fragment `"sync"` po końcu medium (tylko gdy plik i jego długość są znane) | popraw czasy albo plik |
| `story.syncOrder` | must | fragmenty `"sync"` nie rosną | uporządkuj czasy |
| `story.imageNoAlt` | should | obraz bez `"alt"` | opisz, co pokazuje |
| `story.noNeeds` | should | odcinek nie mówi, czego wymaga (`"needs"`) albo co wprowadza (`"introduces"`) | wpisz obie listy; `"needs": []` = dla wszystkich |
| `story.needsBoth` | should | ta sama wieża stoi w `"needs"` i w `"introduces"` | zostaw ją w jednej liście |
| `story.needsGap` | info | to, co stoi bezpośrednio przed wprowadzaną wieżą, nie jest ani w `"needs"` (jako wieża albo jej pytanie), ani w `"introduces"` | dopisz do jednej z list albo zostaw świadomie |
| `story.needsKind` | should | `"needs"` wymienia coś, co nie jest ani wieżą z pytaniami, ani pytaniem (slajd, jednostka …) — osoba nie ma o co zapytać | wpisz wieżę albo pojedyncze pytanie (`"@pytanie"`) |
| `story.sayLong` | should | `"before"` albo `"welcome"` dłuższe niż 240 znaków | skróć do jednego albo dwóch zdań |
| `story.wrongNowhere` | should | wyjście `"wrong"` pytania prowadzi donikąd | reakcja postaci i droga dalej |
| `story.syncUnmatched` | should | fragment nagrania nie pasuje do tekstu slajdu | wyrównaj tekst slajdu z nagraniem |
| `story.mediaKind` | should | obraz pod `"audio"`, nagranie pod `"image"` … | wskaż medium właściwego rodzaju |
| `story.questionRepeated` | should | to samo pytanie może paść drugi raz: krawędź wraca do jego kroku (także `"retry"`, `"onWrong"` z `"then": "retry"`) albo dwa kroki pytają o to samo pytanie | druga próba = inne pytanie tej samej grupy; po drugiej porażce historia to rozwiązuje |
| `story.choiceWayOnTaken` | should | każda droga dalej z wyboru może też wrócić do wyboru — po powrocie jest już przekreślona | niech droga dalej nie wraca do wyboru (albo `"once": false`) |
| `story.mediaNoFile` | info | zadeklarowane medium czeka na swój plik (opowieść da się czytać, tryb słuchania gra kroki, które mają nagranie) | nic — właściciel dołączy plik później, importując ten sam JSON z plikiem |
| `story.vtt` | info | `"syncFile"`, którego VTT nie jest jeszcze dołączony albo nie dał fragmentów | dołącz plik VTT |
| `story.noAudio` | info | mówione kroki bez nagrania w odcinku `"audio"` | dograj albo zostaw `"kind": "story"` |
| `story.musicNeverStops` | info | muzyka nigdy nie wyłączona | `"music": null` przy kroku, gdzie ma ucichnąć |
| `story.branchNoRejoin` | info | gałąź nie wraca na główną drogę | połącz ją z dalszą sceną |

Lista kontrolna:

- [ ] Etapy pokazane właścicielowi: zdanie → trzy zdania → trzy akapity → opowieść → interakcje; dopiero potem JSON.
- [ ] Początek w konkretnym miejscu w środku akcji; żadnego opisu postaci na początku.
- [ ] Sympatyczna osoba, która ma coś do stracenia, i termin; stawka rośnie.
- [ ] Coś idzie źle i bohaterowie to pogarszają; przeciwnik jest sprytny; rozwiązanie wynika z wiedzy uczącego się.
- [ ] Każdy moment wiedzy ma powód w fabule, każdy rekwizyt źródło; nauka sprawdzona, liczby zgodne z pytaniami.
- [ ] Każda postać poboczna ma funkcję; zbędne wycięte.
- [ ] Interakcje w roli postaci, krótkie dialogi; zła odpowiedź → pomoc innej postaci → druga próba INNYM pytaniem tej samej grupy (nigdy to samo pytanie w tej samej formie, żadnej pętli do tego samego kroku pytania, bez `"retry"`) → rozwiązanie przez historię; ślepe uliczki wracają, a po powrocie przebyta opcja jest przekreślona („już sprawdzone”); droga dalej nie wraca do wyboru; gałęzie krótkie i się schodzą.
- [ ] Wskazówki otwarcie w dialogu, podsumowanie przed decydującym momentem, rozwiązanie wyjaśnia każdą wskazówkę.
- [ ] Tekst dla ucha: czynności i dźwięki, krótkie zdania, rozróżnialne głosy, tekst slajdu = to, co słychać.
- [ ] Każde pytanie opowieści: `"scope": "narrative"`, `"owner"`, grupa z pytaniem "base", to samo `"about"`, `"feedback"`.
- [ ] Odcinek mówi `"needs"` (`[]` = dla wszystkich) i `"introduces"`; forma (z pytaniami czy bez) wybrana z właścicielem.
- [ ] W `"needs"` tylko wieże i pojedyncze pytania; gdy liczy się konkretna wiedza, wymienione są pytania; `"before"` / `"welcome"` (jeśli są) to jedno albo dwa przyjazne zdania osoby.
- [ ] Każda grupa powiązana z odcinkiem ma pytanie bazy, na które da się odpowiedzieć bez fabuły — o nie pyta wybór po odcinku.
- [ ] Powiedziane, która z czterech opowieści to jest (sam / sam albo razem / dwie wersje / tylko z nauczycielem, §8i); w opowieści z nauczycielem żadnych minut, a pytania klasy z `"use": "lesson"` i bez `"about"`.
- [ ] Kto mówi, stoi w tekście („Anna: …”); żadnego `"speaker"`, żadnego rodzaju „Postać”.
- [ ] Przebieg `"use": "episode"` (albo `"self"` / `"lesson"`), stałe `"id"` kroków; odcinek z `"flow"`; punkty kontrolne (jeśli są) z `"after"`.
- [ ] Każdy obraz z `"alt"`; muzyka wyłączona `"music": null`, gdzie ma ucichnąć; każde wskazane medium zadeklarowane w `"media"` z nazwą pliku w `"package"`; właściciel wie, jakie pliki może dołączyć (nieobowiązkowo).
- [ ] `check_import` (sam JSON; z plikami — ZIP przez `start_upload`): zero błędów; uwagi `story.*` wyjaśnione właścicielowi.
