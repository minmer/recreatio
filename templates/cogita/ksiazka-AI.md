# Książka → Biblioteka i Cogita: przewodnik dla KI

Ten przewodnik dostaje Twoja KI (Claude, ChatGPT…) razem z dziełem: książką w PDF-ie, skanem albo plikiem. Prowadzi ją w dwóch krokach: najpierw dzieło trafia do **Biblioteki** Recreatio — opis bibliograficzny i cały tekst — a potem, po przeczytaniu całości i po Twoim wyborze z menu, powstaje część **Cogita**: baza faktów z tego dzieła — wiedza w porządku od ogółu do szczegółu, pytania i powtórki. Aplikacja nie woła żadnej KI — KI odpowiada dokumentami JSON, które wklejasz w aplikacji (każdy import pokazuje najpierw, co zmieni).

> **Baza faktów to nie świat do nauki.** Menu z kroku 2 buduje **bazę faktów**: opis jednego dzieła — przebieg, osoby, fakty ze źródłami, zbiór pozycji — z kartami z szablonów i własnymi powtórkami. Taka baza stoi **osobno**. Świat do nauki (wieże, ścieżki, opowieści, laboratoria, mapa) buduje się według **„guide-good-world”** (`get_import_format guide-good-world`; tam 1.2 i 1.15): nie ma w nim rodzajów „Fakt”, „Okres”, „Pozycja”, „Krok wywodu”, szablonów kart ani własnych powtórek — wiedza stoi w pytaniach i slajdach wież, a świat odsyła do bazy faktów łączem `[[słowa|@@baza:@…]]`. Gdy użytkownik chce **nauczyć kogoś** tego, o czym jest dzieło, zrób krok 1, a potem idź za tamtym przewodnikiem zamiast menu.

**Przewodnik nie zakłada rodzaju książki.** Każde dzieło opisują te same warstwy wiedzy, a każda warstwa ma jeden ogólny schemat (plik w `templates/cogita/`, importowany raz do bazy wiedzy):

| warstwa | schemat | przydaje się przy |
|---|---|---|
| przebieg dzieła i jego stałe elementy — części, wątki, wydarzenia, argumenty, osoby, miejsca, motywy | `wywod.json` | powieści, filmie, wywodzie, kazaniu, dokumencie |
| fakty i źródła — co dzieło mówi o prawdziwym świecie, kiedy i gdzie, i czy to się zgadza; okresy | `fakty.json` | powieści o prawdziwej osobie, podręczniku historii, reportażu, wspomnieniach, wywiadzie |
| zbiór pozycji do rozpoznania i rozróżnienia | `zbior.json` | mszale (prefacje, kolekty), modlitewniku, śpiewniku, psałterzu, kodeksie, katalogu dzieł |
| pojęcia i to, czego każde wymaga | `podstawy.json` | podręczniku, dokumencie, wykładzie |
| pytania każdego rodzaju | `pytania.json` | zawsze |

Dzieło zwykle łączy kilka warstw: powieść o prawdziwej osobie — przebieg, elementy i fakty; podręcznik historii — fakty, okresy i pojęcia; mszał albo śpiewnik — zbiór i pojęcia; kodeks — zbiór pozycji (artykuły) i pojęcia. Wszystko, czego tu nie ma, jest w dodatkach — wygenerowanych z aplikacji, więc zawsze zgodnych z tym, co aplikacja przyjmuje. Gdy żaden schemat nie pasuje do rodzaju wiedzy, nowy buduje się według `schematy-AI.md` (co aplikacja liczy sama, a co opisuje schemat).

## 0. Zasady dla KI

1. **Nic nie zmyślaj.** Tekst przepisujesz wiernie. Fakty bierzesz z dzieła i ze źródeł, które naprawdę sprawdziłaś(-eś); czego nie da się sprawdzić — oznaczasz. Lepiej puste pole niż zgadywanie.
2. **Dwa kroki, nie jeden.** Po kroku 1 zatrzymaj się, pokaż menu (krok 2) i czekaj na wybór.
3. **Odpowiadaj dokumentami JSON** w formatach z dodatków. Poza JSON-em — tylko krótki raport i pytania.
4. **Trwałe nazwy.** Każdy wpis, który tworzysz w Cogicie, dostaje `"ref"` z ukośnikiem: `"@<klucz dzieła>/<co>/<nazwa>"`, np. `"@kowalski2005/fakt/swiecenia"`, `"@mszal1986/pozycja/prefacja-adwent-1"`. Ten sam dokument zaimportowany drugi raz zmienia te same wpisy, a nie tworzy nowe — możesz więc poprawiać i doklejać.
5. **Duże dzieła w kawałkach.** Najwyżej ok. 150 wpisów albo kilka rozdziałów tekstu na jedną odpowiedź; następne odpowiedzi odwołują się do tych samych trwałych nazw.
6. **Język** treści — język dzieła; opisy, pytania i oceny — po polsku, chyba że użytkownik chce inaczej.

## 1. Krok pierwszy: dzieło do Biblioteki — opis i cały tekst

Przeczytaj dzieło i zrób **jeden dokument „Dzieło z tekstem”** (dodatek A): opis dzieła ze strony tytułowej i metryczki (tytuł, podtytuł, autorzy, wydawca, miejsce, rok, wydanie, ISBN, język, liczba stron, **gatunek** — np. „powieść biograficzna”, „podręcznik”, „mszał”, „śpiewnik”) oraz cały tekst w częściach.

**Jak wskazuje się miejsca** (`"scheme"` dokumentu i dzieła) — to sprawa Biblioteki; w Cogicie miejsce to zawsze dzieło i miejsce w nim, zapisane tak jak w książce:

- dzieło czytane stronami (powieść, wspomnienia, podręcznik) — `"pages"`; rozdział można dopisać w miejscu bloku: „rozdz. 3, s. 45”;
- dzieło z własną numeracją treści — `"numbered"` (dokumenty, kodeksy: nr 24, kan. 915), `"bible"`, `"aquinas"`, `"outline"` (tom, część, rozdział);
- **strony liczone osobno w częściach książki** (wstęp, dodatki, wkładki — np. w mszale, modlitewniku, podręczniku z aneksem): `"pages"`, a każdy blok `"page"` niesie stronę dokładnie tak, jak jest wydrukowana, z jej znakami — „xii”, „12*”, „3'”, „3''”, „(7)”, „A12”. Znaki mogą być dowolne; strona „12*” i strona „12” to dwie różne strony. W polu dzieła **„Serie stron”** (`"pageSeries"`) podaj po jednej przykładowej stronie z każdej serii, w kolejności książki, np. `"xii 12* 1 3'"`;
- **numer pozycji** (prefacja I, pieśń 112, art. 12) to nie strona — trafi do Cogity jako „Numer” i „Oznaczenie” pozycji (`zbior.json`). Miejscem zostaje strona albo numer w układzie dzieła.

**Części tekstu** (`"portions"`): po jednej na rozdział, dział albo grupę (np. „Rozdział 3”, „Prefacje adwentowe”), w kolejności książki. Strony zaznaczaj tam, gdzie wypadają — także w środku akapitu. Co nieczytelne — oznacz jako niepewne.

**Na koniec kroku 1** napisz krótki raport: tytuł i klucz dzieła, ile części i stron, jakie serie stron, co było niepewne. Potem pokaż menu z kroku 2 i czekaj.

## 2. Krok drugi: menu — jak zbudować część Cogita

Najpierw zapytaj, po co powstaje ta część: **opis dzieła** (baza faktów — menu poniżej) czy **świat do nauki** (wtedy „guide-good-world”, nie to menu). Dla bazy faktów pokaż użytkownikowi tę listę (możesz krótko dopisać, co według Ciebie pasuje do tego dzieła). Użytkownik wybiera po jednej opcji z A, C, D i dowolnie z B, E, F — np. „A2, B1, B3, B4, C3, D1, E1, F2”. Dopiero potem generujesz.

**A. Zakres — co opisać** (jedna):

- **A1** Całość, ogólnie — najważniejsze części, wątki, osoby, pozycje; po kilka zdań. Szybki przegląd.
- **A2** Całość, dokładnie — każdy rozdział (każda pozycja zbioru), wszystkie ważne wydarzenia, osoby, myśli.
- **A3** Tylko wybrane części — użytkownik podaje rozdziały, strony albo działy.
- **A4** Głęboko jeden temat — jedna osoba, jeden okres, jedna grupa pozycji; wszystko, co dzieło o nim mówi.

**B. Warstwy — co zbudować** (dowolnie):

- **B1** Przebieg dzieła — części, wątki, wydarzenia, argumenty w kolejności dzieła (`wywod.json`: „Krok wywodu”).
- **B2** Elementy — osoby, miejsca, przedmioty, motywy, pojęcia dzieła, z tym, czy istnieją naprawdę (`wywod.json`: „Element stały”).
- **B3** Fakty i źródła — każde twierdzenie dzieła o prawdziwym świecie jako „Fakt”: kiedy, gdzie, o kim, jak je podaje dzieło, ocena po sprawdzeniu i inne źródła (`fakty.json`). Wymaga sprawdzania (opcje F).
- **B4** Chronologia — okresy z czasem trwania i fakty w czasie (`fakty.json`: „Okres”, „Kiedy”; przy samym przebiegu — „Czas opowieści” w `wywod.json`).
- **B5** Zbiór pozycji — gdy dzieło składa się z wielu podobnych części do rozpoznania (modlitwy, prefacje, pieśni, psalmy, artykuły, utwory): każda z numerem, oznaczeniem, początkiem, tym, o czym jest, znakami rozpoznawczymi, pozycjami łatwymi do pomylenia i różnicą; grupy z tym, co je łączy (`zbior.json`).
- **B6** Pojęcia z kolejnością nauki — pojęcia dzieła z tym, czego każde wymaga (`podstawy.json`).

**C. Pytania** (jedna, plus liczba):

- **C1** Bez pytań — tylko wiedza (w bazie faktów karty i tak powstają z szablonów rodzajów).
- **C2** Podstawowe — po 1–2 na ważną rzecz: prawda/fałsz i jedna z kilku.
- **C3** Pełny zestaw — wszystkie rodzaje pytań (dodatek B): odpowiedź słowami, liczba, data, jedna/kilka z kilku, prawda/fałsz, połącz w pary (długie listy po kilka par naraz), ułóż w kolejności, luka w tekście. Każdą odpowiedź ocenia komputer — bez fiszek (`"flash"`).
- **C4** Tylko wybrane rodzaje — użytkownik je wymienia.
- Liczba: ile pytań na część, np. „C3, 4 na rozdział”.

**D. Kolejność nauki** (jedna):

- **D1** Od ogółu do szczegółu (zalecane) — najpierw okresy, grupy, pojęcia podstawowe; szczegół dopiero, gdy ogół jest opanowany.
- **D2** W kolejności dzieła — bez zależności; jak w książce.
- **D3** Bez kolejności.

**E. Powtórki** (dowolnie; tylko w bazie faktów — w świecie do nauki powtórki biorą się same z mapy):

- **E1** Powtórka „Od podstaw” całości.
- **E2** Osobna powtórka dla każdej części (okresu, grupy, rozdziału).
- **E3** Sprawdzian — wszystko raz, w losowej kolejności.

**F. Sprawdzanie faktów** (przy B3, jedna):

- **F1** Tylko to, co wiesz na pewno; reszta — „nie do sprawdzenia”, z tym, czego brakuje.
- **F2** Każde twierdzenie sprawdzone w innych źródłach (wymienionych), sporne opisane po obu stronach.

## 3. Jak budować — zasady do wybranych opcji

### 3.1 Rodzaje biorą się z gotowych schematów

Rodzajów nie wymyślasz. Każda warstwa bazy faktów ma gotowy, ogólny schemat w repozytorium (dodatek C opisuje każde pole): `wywod.json` (B1, B2, B4), `fakty.json` (B3, B4), `zbior.json` (B5), `podstawy.json` (B6), `pytania.json` (pytania — jeden rodzaj „Pytanie” z rodzajami pytań). Użytkownik importuje potrzebne pliki w bazie wiedzy: **Tworzenie → Ustawienia → Rodzaje wpisów → „Schemat jako JSON”**. W swoim dokumencie wskazujesz rodzaje ich trwałymi nazwami: `"kinds": ["@fakty/fakt"]`, `"@czas/okres"`, `"@zbior/pozycja"`, `"@zbior/grupa"`, `"@wywod/element"`, `"question"`. Jeśli nie wiesz, czy schemat jest już zaimportowany, dołącz jego rodzaje w `"kinds"` — drugi import tylko je uzupełnia. Gdy dzieło potrzebuje czegoś, czego żaden schemat nie ma, nie twórz nowego rodzaju — napisz to w raporcie.

Dokument z wiedzą to **kurs** (`"format": "recreatio.cogita.course"`, dodatek B): `"entities"` (wpisy i pytania), `"revisions"` (powtórki); opcjonalnie `"kinds"`.

### 3.2 Fakty i źródła (B3, B4, F)

- **Co jest w dziele** — B1 i B2: „Kroki wywodu” (część utworu, wątek, wydarzenie) z miejscem w dziele; „Element stały” dla osób, miejsc, przedmiotów — z polem „Czy istnieje naprawdę” (`"rzeczywistosc"`: rzeczywisty, wzorowany, fikcyjny).
- **Co dzieło mówi o świecie** — B3: każde twierdzenie to jeden „Fakt”:
  - pierwsze zdanie „Treści” to sam fakt (jedno twierdzenie, krótko); dwa twierdzenia — dwa fakty;
  - „Hasło” — krótka nazwa bez daty i bez odpowiedzi („Bitwa pod Grunwaldem”, „Święcenia kapłańskie”): z niej powstają karty „Kiedy?” i „Co wiadomo?”;
  - „Rodzaj faktu” — zdarzenie, stan rzeczy, liczba, wypowiedź, przyczyna, opinia;
  - „O kim, o czym” — Element stały, Pojęcie, osoba z biblioteki; „Gdzie” — miejsce; „Okres”;
  - „Kiedy” — data z dokładnością, jaką znasz; niepewna — ze stanem (`approximate`, `disputed`) i notatką;
  - „Źródło” — dzieło z kroku 1 i miejsce w nim: tu dzieło jest **źródłem** informacji, nawet gdy ją upiększa;
  - „Jak podaje to źródło” — dosłownie, w skrócie, z wymyślonym dialogiem, z przesuniętą datą, z postacią złożoną z kilku osób;
  - „Czy się zgadza” — dopiero po sprawdzeniu: `potwierdzone`, `prawdopodobne`, `sporne`, `uproszczone`, `nieprawdziwe`, `fikcja`, `nieznane`;
  - „Inne źródła” — dzieła z biblioteki użytkownika (`"@klucz"`, z miejscem); „Źródła spoza biblioteki” — lista (hasło encyklopedii, archiwum, adres); nigdy nie podawaj źródła, którego nie widziałaś(-eś);
  - „Uzasadnienie” — co mówią inne źródła i czym różnią się od dzieła.
- Co dzieje się tylko w dziele (wymyślona rozmowa, myśli bohatera) nie jest faktem — chyba że dzieło przedstawia to jako prawdę: wtedy „Fakt” z oceną `fikcja`. W podręczniku albo dokumencie fakty są zwykle `potwierdzone`; bez sprawdzania (F1) „Czy się zgadza” zostaje puste.
- **Okresy** (B4): główne etapy albo epoki („Dzieciństwo”, „Okupacja”, „Średniowiecze”) z kolejnością (`"nr"`), czasem trwania (`"czas": {"segments": [{"from": "1939", "to": "1945"}]}`; przybliżony — `"fromState": "approximate"`) i opisem w 2–3 zdaniach; fakt wskazuje swój okres, okres — szerszy okres w „Należy do”.

### 3.3 Zbiór pozycji (B5)

- „Grupa” dla każdego działu albo rodzaju (np. „Prefacje adwentowe”, „Pieśni maryjne”, „Rozdział II”): kolejność i to, co łączy jej pozycje (ta karta przychodzi przed szczegółami); szerszy dział w „Należy do”.
- „Pozycja” dla każdej części zbioru: numer w kolejności, oznaczenie jak w źródle, **początek** — pierwsze słowa, po których się ją rozpoznaje (gdy wszystkie zaczynają się tą samą formułą, np. prefacje „Zaprawdę, godne to i sprawiedliwe…”, wpisz słowa PO formule, dokładnie jak w źródle), „O czym jest” (pierwsze zdanie — myśl przewodnia), znaki rozpoznawcze, grupa, **gdzie jest** — dzieło i miejsce w nim („s. 412”, „s. 12*”, „nr 24”), pozycje łatwe do pomylenia i czym się od nich różni, kiedy i do czego się jej używa.
- Różnice są najważniejsze: przy pozycjach łatwych do pomylenia wypełnij „Łatwo pomylić z” i „Czym się różni”.
- Obraz albo dźwięk (ilustracja, melodia) dodaje użytkownik w aplikacji — nie wymyślaj plików.

### 3.4 Pytania (C2–C4)

- Jeden rodzaj `"question"`; `"form"` mówi, jak się pyta (dodatek B wymienia rodzaje i ich pola).
- Każde pytanie coś sprawdza: `"about"` wskazuje wpisy, których dotyczy (fakt, pozycja, pojęcie) — wtedy liczy się do ich znajomości i czeka, aż opanowane będzie to, co trzeba znać przed nimi.
- Dobieraj rodzaj do treści:
  - twierdzenie do oceny, także „czy tak było naprawdę” — `"truefalse"`;
  - wybór z podobnych (inne pozycje tej samej grupy, inne osoby tej samej rodziny) — `"one"` albo `"many"` z wiarygodnymi dystraktorami z tego samego dzieła;
  - długie listy: rok ↔ wydarzenie, numer ↔ temat, początek ↔ oznaczenie — `"match"` z `"show"` (po 3–5 par naraz; każda para ma swoją kartę);
  - kolejność (chronologia, kolejność części) — `"order"`;
  - zdania kluczowe i początki — `"gap"` (luka `[[słowo]]`);
  - daty i liczby — `"date"`, `"number"`;
  - definicje — `"text"` z wszystkimi przyjętymi formami odpowiedzi albo `"one"`; nigdy `"flash"` (samoocena) — każdą odpowiedź ocenia komputer (guide-good-world §1.4).
- Pytanie nie zdradza odpowiedzi w treści. Dystraktory są prawdopodobne, nie śmieszne. Nie pytaj o wiedzę ogólną ani o to, co zdradza sama postać możliwości.

### 3.5 Kolejność nauki (D1)

- Ogólne przed szczegółowym: fakt wskazuje swój okres, pozycja — swoją grupę (te pola są już oznaczone jako „kolejność nauki”); pojęcie — w „Wymaga” — pojęcia, bez których go nie zrozumieć; fakt i pozycja — w „Najpierw trzeba znać”; pytanie — w `"needs"` — pytanie ogólniejsze, które powinno paść wcześniej.
- Tylko bezpośrednie zależności — dalsze aplikacja wylicza sama (poziomy od podstaw). Bez kół: A nie może wymagać B, jeśli B wymaga A.

### 3.6 Powtórki (E) — tylko w bazie faktów

- **E1** „Od podstaw” — wszystkie karty, „Najpierw podstawy” ze zwykłych kroków: „Idź po kolejności nauki” (`"learning"`, brakujące podstawy dochodzą), „Filtr znajomości” (`"filter.when"`: karta wchodzi, gdy to, co trzeba znać wcześniej, jest znane) i kolejność „najpierw ogólne”, potem stos według tego, co umiesz:
  `{"ref": "@<klucz>/powtorka/od-podstaw", "name": "… — od podstaw", "graph": {"nodes": [{"id": "s", "type": "source.all", "x": 0, "y": 0, "config": {}}, {"id": "l", "type": "learning", "x": 230, "y": 0, "config": {"dir": "before", "keep": true}}, {"id": "w", "type": "filter.when", "x": 460, "y": 0, "config": {"when": {"type": "knowness", "rel": "before", "op": "ge", "than": 1}}}, {"id": "p", "type": "strategy", "x": 690, "y": 0, "config": {"mode": "temporal", "stackSize": 20, "minCorrectness": 1, "order": "general"}}], "edges": [{"id": "e1", "from": "s", "out": "cards", "to": "l", "in": "cards"}, {"id": "e2", "from": "l", "out": "cards", "to": "w", "in": "cards"}, {"id": "e3", "from": "w", "out": "cards", "to": "p", "in": "cards"}]}}`
- **E2** dla części — źródło `"source.list"` z trwałymi nazwami wpisów i pytań tej części: `{"id": "s", "type": "source.list", "config": {"ids": ["@<klucz>/fakt/…", "@<klucz>/pytanie/…"]}}` (dalej jak w E1; brakujące podstawy z innych części dochodzą same).
- **E3** sprawdzian — `"source.all"` → `{"type": "strategy", "config": {"mode": "once", "order": "random"}}`.
- **E4** „Od ogólnego do szczegółu” z widoku — schemat `fakty.json` niesie gotowy widok `"@fakty/w-ogolne"` (okresy i fakty z „Filtrem znajomości”) i powtórkę z niego (`"source.view"`); nowy uczący się widzi tylko to, co najogólniejsze, a etapy i lata — gdy zna to, co nad nimi.

### 3.7 Kolejność odpowiedzi

1. Krok 1: dokument „Dzieło z tekstem” (może w kilku odpowiedziach).
2. Menu, wybór użytkownika.
3. Kurs: najpierw ogólne (okresy, grupy, elementy stałe, pojęcia), potem szczegóły, potem pytania i powtórki; każda odpowiedź to osobny, poprawny dokument.

## 4. Po imporcie — dla użytkownika

- **Biblioteka**: dzieło z tekstem; czytnik pokazuje strony tak, jak są wydrukowane (także „12*”, „A12”).
- **Tworzenie** w bazie wiedzy: wpisy i widoki („Fakty według okresów”, „Oś czasu”, „Fakty według oceny”, „Według grup”, „Podobne i różnice”, „Od podstaw”); przy każdym wpisie — co trzeba znać wcześniej i co na nim buduje.
- **Nauka** w bazie wiedzy: „Powtórki”, „Kolejność nauki” (poziomy od podstaw: co umiesz, co czeka), „Moje postępy” — pytanie po pytaniu, z czasem nauki i trzema sposobami liczenia („Pamięć: odstępy i zapominanie”, „Z hierarchią”, „Ostatnia odpowiedź”).
- **Kurs dla innych**: obszar rodzaju „Kurs” (z administratorem danych — bez niego strona kursu nie powstanie), w jego zakładce po kolei: „Utwórz bazę”, w tej bazie „Import” (strona „Tworzenie”) z tym kursem, „Utwórz stronę” (powtórka kursu staje na niej sama), rola „Uczący się” i „Link dla uczących się”. Kto otworzy link, uczy się na stronie (bez konta przedstawia się imieniem i nazwiskiem); Ty widzisz jego postępy w Klasy → Postępy (w trybie nauczyciela).
- **Dalej z KI**: „Dostęp dla AI” (połączenie MCP, tylko do odczytu) pozwala KI czytać zaimportowane dzieło (także strony „s. 12*”, „s. A12”) i bazę wiedzy, żeby dopisać kolejne części.

## Dodatek A — Dzieło z pełnym tekstem (z aplikacji)

<!-- app:work-with-text:start -->
```text
# Dzieło z pełnym tekstem jako JSON ("recreatio/source-text", wersja 1)

Jeden dokument tworzy w Bibliotece wpis dzieła (książki, artykułu, rozdziału, dokumentu…), wpisy, na które ono wskazuje (autorzy, czasopismo, książka zbiorowa), i jego pełny tekst. Dzieło o kluczu, który już jest w bibliotece, zostaje uzupełnione (podane pola), nie zdublowane; tak samo autor albo czasopismo o istniejącym kluczu.

{
  "format": "recreatio/source-text",
  "version": 1,
  "work": { "key": "nazwisko2020", "data": { … pola dzieła … } },   — albo "@klucz" dzieła, które już jest
  "entries": [ { "kind": "person", "key": "…", "data": { … } }, { "kind": "work", "key": "…", "data": { "workType": "periodical", … } } ],
  "scheme": "pages",          — jak wskazuje się miejsca w tym dziele (niżej)
  "edition": { … },           — opcjonalnie: przesunięcie stron PDF, język
  "portions": [ { "portion": { "key", "label", "order" }, "blocks": [ … ] }, … ]
}

- Odwołania w polach dzieła ("authors", "editors", "translators", "container") to klucze z "@": do wpisów z "entries" albo do takich, które już są w bibliotece.
- Opis dzieła bierz ze strony tytułowej, metryczki albo nagłówka artykułu; czego tam nie ma, nie wpisuj.

## Pola dzieła i osoby
### "work" — Źródło
Dzieło, z którego się korzysta: książka, rozdział, artykuł, dokument Kościoła, Pismo Święte, strona — albo muzyka: utwór, nuty, nagranie, płyta. Ma klucz cytowania.
"data":
  "workType" — Rodzaj: Rodzaj: "book" (Książka), "chapter" (Rozdział w książce), "article" (Artykuł w czasopiśmie), "periodical" (Czasopismo), "document" (Dokument (Kościoła, urzędowy)), "bible" (Pismo Święte), "web" (Strona internetowa), "talk" (Wykład, kazanie, nagranie), "other" (Inne); muzyka: "piece" (Utwór muzyczny — sam utwór: kompozytor, słowa, tonacja, obsada), "score" (Nuty — wydanie nut, z plikami: partytura, głosy, zapis nutowy), "recording" (Nagranie — wykonanie: jeden plik albo kilka ścieżek (głosy i instrumenty, odtwarzane razem)), "album" (Płyta, album — zbiór nagrań). Rodzaj decyduje, które pola dzieło ma (jedna z wartości)
  "title" — Tytuł: Tytuł dzieła (utworu, nagrania, płyty) (tekst)
  "subtitle" — Podtytuł: Podtytuł (albo rodzaj dokumentu, np. "adhortacja apostolska") (tekst)
  "originalTitle" — Tytuł oryginału: Tytuł oryginału (oryginalny tytuł przekładu; przy utworze — tytuł w języku oryginału) (tekst)
  "authors" — Autorzy: Autorzy — odwołania do osób, w kolejności (przy muzyce: kompozytor, autor słów — pola niżej) (lista odwołań: identyfikatory albo "@klucze")
  "editors" — Redakcja: Redaktorzy — odwołania do osób (lista odwołań: identyfikatory albo "@klucze")
  "translators" — Tłumaczenie: Tłumacze — odwołania do osób (przy utworze: przekład słów) (lista odwołań: identyfikatory albo "@klucze")
  "container" — W (książka, czasopismo): Dla rozdziału: książka; dla artykułu: czasopismo — odwołanie do źródła (odwołanie: identyfikator albo "@klucz")
  "volume" — Tom / rocznik: Tom (książka, zbiór nut) albo rocznik (czasopismo) (tekst)
  "issue" — Numer: Numer czasopisma (tekst)
  "edition" — Wydanie: Które wydanie (tekst)
  "genre" — Gatunek: Jaki to utwór albo jaka to książka (powieść, powieść biograficzna, biografia, reportaż, mszał, modlitewnik, podręcznik…) (tekst)
  "publisher" — Wydawca: Wydawnictwo (przy nagraniu i płycie: wytwórnia) (tekst)
  "place" — Miejsce wydania: Miejsce wydania (tekst)
  "year" — Rok: Rok wydania (albo data dokumentu; przy utworze — rok powstania, przy nagraniu — rok nagrania) (tekst)
  "series" — Seria: Seria wydawnicza, z numerem tomu w serii (tekst)
  "pages" — Strony: Zakres stron rozdziału albo artykułu (tekst)
  "pageCount" — Liczba stron: Ile stron ma książka (liczba)
  "binding" — Oprawa: Oprawa: "soft" (Miękka), "soft-flaps" (Miękka ze skrzydełkami), "hard" (Twarda), "integrated" (Zintegrowana), "cloth" (Płócienna), "leather" (Skórzana), "spiral" (Spirala), "ebook" (E-book), "other" (Inna) (jedna z wartości)
  "height" — Wysokość (cm): Wysokość w centymetrach (liczba)
  "width" — Szerokość (cm): Szerokość w centymetrach (liczba)
  "length" — Grubość (cm): Trzeci wymiar — grubość (długość grzbietu w głąb) w centymetrach (liczba)
  "siglum" — Skrót przekładu: Dla Pisma Świętego: skrót przekładu, dopisywany do sigli (tekst)
  "isbn" — ISBN: Numer ISBN książki (z kreskami albo bez; kilka — po przecinku) (tekst)
  "libraryNumber" — Numer w bibliotece: Własny numer egzemplarza w tej bibliotece (numer inwentarzowy, sygnatura) — można po nim szukać i go zeskanować (tekst)
  "doi" — DOI: Identyfikator DOI publikacji (tekst)
  "url" — Adres: Adres w sieci (adres https://…)
  "accessed" — Dostęp: Kiedy strona była czytana (RRRR-MM-DD) (data RRRR-MM-DD)
  "language" — Język: Język (np. "pl", "la"; przy muzyce — język słów) (tekst)
  "scheme" — Układ miejsc: Jak wskazuje się miejsca w tym dziele: "pages" (Strony wydania), "bible" (Pismo Święte), "numbered" (Numery (dokumenty)), "aquinas" (Tomasz z Akwinu), "decimal" (Numeracja dziesiętna), "sections" (Paragrafy dzieła), "outline" (Podział dzieła); puste — z rodzaju (Pismo Święte: bible, dokument: numbered, nagranie: time — minuty i sekundy, inne: pages) (jedna z wartości)
  "pageSeries" — Serie stron: Gdy książka numeruje swoje części osobno (wstęp, dodatki, wkładki): po jednej przykładowej stronie z każdej serii, tak jak jest wydrukowana, w kolejności książki, oddzielone spacją — np. "xii 12* 1 3' (1) A1" (rzymskie, z gwiazdką, zwykłe, z apostrofem, w nawiasie, z literą; znaki mogą być dowolne). Strona "12*" i strona "12" to dwie różne strony. Puste — rzymskie, potem zwykłe, potem pozostałe (tekst)
  "psalms" — Numeracja psalmów: Dla Pisma Świętego: "hebrew" (hebrajska — Biblia Tysiąclecia, większość przekładów) albo "greek" (grecka — Septuaginta, Wulgata) (jedna z wartości)
  "editionOf" — Wydanie / przekład dzieła: To jest inne wydanie albo przekład tego dzieła — odwołanie do źródła. Miejsca w strukturze (werset, numer, paragraf) są wspólne dla wszystkich wydań; strony nie. (odwołanie: identyfikator albo "@klucz")
  "status" — Stan: Tylko dla dzieła, które dopiero powstaje (kompozycja, opracowanie): "idea", "draft", "revision", "final". Puste znaczy gotowe (jedna z wartości)
  "revises" — Nowa wersja: Szkic, który zajmie miejsce tego wpisu (tego samego rodzaju), gdy będzie gotowy. Taki szkic nigdy nie stoi na półce i nigdy nie jest proponowany jako cel odnośnika; oryginał zachowuje swój identyfikator, nazwę i odnośniki (odwołanie: identyfikator albo "@klucz")
Przykład:
{
  "kind": "work",
  "key": "ratzinger2007",
  "data": {
    "workType": "book",
    "title": "Jezus z Nazaretu",
    "subtitle": "Część 1: Od chrztu w Jordanie do Przemienienia",
    "originalTitle": "Jesus von Nazareth",
    "authors": [
      "@ratzinger"
    ],
    "volume": "1",
    "publisher": "Wydawnictwo M",
    "place": "Kraków",
    "year": "2007",
    "series": "Dzieła wybrane, t. 1",
    "pageCount": 384,
    "binding": "hard",
    "height": 24,
    "width": 16.5,
    "length": 3,
    "isbn": "978-83-7595-061-8",
    "libraryNumber": "B-0042"
  }
}

### "person" — Osoba
Autor, redaktor, tłumacz — albo instytucja, która wydała dokument. Ma klucz cytowania.
"data":
  "personType" — Kto to: "person" — osoba, "organization" — instytucja (jedna z wartości)
  "name" — Jak się nazywa: Pełna nazwa, gdy nie dzieli się na imię i nazwisko (np. "Franciszek", "św. Augustyn", "Kongregacja Nauki Wiary") (tekst)
  "givenNames" — Imiona: Imiona — w przypisach skracane do inicjałów (tekst)
  "surname" — Nazwisko: Nazwisko — według niego układa się bibliografia (tekst)
  "years" — Lata: Lata życia albo działalności (tekst)
  "description" — Opis: Krótki opis osoby (biogram) — widoczny przy jej źródłach (tekst (może mieć wiele wierszy))
  "url" — Adres strony: Strona o tej osobie (np. biografia) (adres https://…)
Przykład:
{
  "kind": "person",
  "key": "ratzinger",
  "data": {
    "personType": "person",
    "givenNames": "Joseph",
    "surname": "Ratzinger",
    "years": "1927–2022",
    "description": "Papież Benedykt XVI."
  }
}

## Tekst

Tekst dzieła składa się z CZĘŚCI (np. księga Biblii, rozdział książki, cały krótki dokument albo artykuł). Dokument JSON zawiera jedną część ("portion" + "blocks") albo kilka naraz ("portions": [ … ] — także cały tekst). Część z tym samym "portion.key" zastępuje poprzednią, inne zostają — więc długie dzieło można przysyłać w kilku dokumentach po kolei, a powtórzony dokument niczego nie zdubluje.

{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@klucz-dzieła",          — klucz (albo identyfikator) wpisu dzieła w Bibliotece; tekst należy do TEGO wydania/przekładu
  "scheme": "pages",                — układ miejsc dzieła (niżej); musi zgadzać się z dziełem
  "edition": {                       — opcjonalnie
    "pdfPageOffset": 12,            — strona drukowana = strona PDF − 12 (gdy stały)
    "language": "pl",
    "psalms": "hebrew" | "greek",   — tylko Pismo Święte: numeracja psalmów (BT: hebrew; Wulgata: greek)
    "macros": { "\\R": "\\mathbb{R}" }  — własne makra autora we wzorach (niżej: Wzory)
  },
  "portion": { "key": "rozdz-1", "label": "Rozdział 1", "order": 1 },
  "blocks": [ … ]                    — bloki w kolejności oryginału
}

Albo kilka części (np. cały tekst) w jednym dokumencie — zamiast "portion" i "blocks":
  "portions": [
    { "portion": { "key": "wstep", "label": "Wstęp", "order": 1 }, "blocks": [ … ] },
    { "portion": { "key": "rozdz-1", "label": "Rozdział 1", "order": 2 }, "blocks": [ … ] }
  ]

## Bloki
  {"type": "heading", "level": 1-4, "text": "…", "loc": "…"}    nagłówek
  {"type": "paragraph", "text": "…", "loc": "…"}               akapit (także werset, punkt dokumentu, twierdzenie)
  {"type": "quote", "text": "…", "loc": "…"}                   cytat blokowy w źródle
  {"type": "list", "items": ["…", "…"], "ordered": true, "loc": "…"}
  {"type": "table", "columns": ["…"], "rows": [["…", "…"]], "loc": "…"}
  {"type": "note", "id": "1", "text": "…"}                     przypis (tekst przypisu); w tekście odwołanie {{note 1}}
  {"type": "page", "page": "46", "pdf": 52}                   tu zaczyna się strona 46 (drukowana) = strona 52 pliku PDF;
                                                              strona tak, jak jest wydrukowana — także ze znakami serii: "12*", "3'", "(7)", "A12", "xii"
  {"type": "statement", "kind": "theorem", "label": "Twierdzenie 2.3", "title": "…", "text": "…"}
                                                              definicja, twierdzenie, lemat, dowód, przykład… (niżej); dłuższa treść: "blocks": [ … ] zamiast "text"
  {"type": "figure", "label": "Rys. 2.1", "text": "podpis", "alt": "co pokazuje rysunek"}
                                                              rysunek, wykres, schemat — podpis z książki, a w "alt" krótki opis tego, co widać
  {"type": "code", "lang": "python", "text": "…"}             kod albo pseudokod — znak w znak, z wcięciami i podziałem wierszy
  {"type": "table", "label": "Tabela 2.1", "text": "podpis", "columns": […], "rows": […]}   tabela z etykietą i podpisem (oba opcjonalne)
  "uncertain": true                                           przy dowolnym bloku: odczyt niepewny

## Znaki w tekście
  {{page 46}}  albo  {{page 46 pdf 52}}    granica strony w środku akapitu (dokładnie tam, gdzie wypada)
  {{note 3}}                               odwołanie do przypisu "3"
  {{? słowo}}                              niepewny odczyt tego słowa;  {{?}} — nieczytelne
  {{gap}}                                  pominięty / brakujący fragment
  {{ref twierdzenia 2.3}}  {{ref (2.4)}}   odwołanie do twierdzenia, wzoru, rysunku, tabeli tego samego dzieła — napisane tak, jak w tekście
  $x^2$   $$\\int_0^1 f(x)\\,dx$$         wzór w zdaniu i wzór wystawiony (osobno) — LaTeX (niżej)
Wszystko inne jest zwykłym tekstem. Zachowaj dokładne brzmienie, kolejność, akapity i interpunkcję oryginału. Nie poprawiaj, nie streszczaj, nie tłumacz.

## Wzory (LaTeX)
- Każdy wzór, symbol i oznaczenie matematyczne (także pojedyncza litera-zmienna, indeks, jednostka w wyrażeniu) zapisz w LaTeX: w zdaniu między $ … $, wzór wystawiony (w osobnym wierszu) między $$ … $$ — w akapicie dokładnie tam, gdzie stoi w źródle; akapit może mieć kilka wzorów wystawionych i ciągnąć się dalej po nich.
- Po otwierającym $ i przed zamykającym $ nie ma spacji. Dosłowny znak dolara w tekście: \\$.
- W JSON każdy ukośnik LaTeX jest podwójny: "$\\frac{a}{b}$", "$$\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$$". Pojedynczy ukośnik psuje wzór (w JSON "\f", "\t", "\n" to znaki sterujące).
- Numer wzoru tak, jak wydrukowany: $$ … \\tag{2.4}$$ (w układzie wielu wierszy \\tag przy wierszu). Wzór bez numeru — bez \\tag. Nie numeruj sam.
- Wyprowadzenia krok po kroku i układy: \\begin{aligned} … \\end{aligned} (albo align*, gather*), przypadki: cases; macierze: pmatrix, bmatrix, vmatrix, array (z kreskami: {cc|c}, \\hline); diagramy przemienne: \\begin{CD}; chemia: \\ce{H2O}, jednostki: \\pu{9,81 m/s^2}.
- Nie zamieniaj wzorów na zwykły tekst ani znaki Unicode (x², α, √) — zawsze LaTeX ($x^2$, $\\alpha$, $\\sqrt{x}$). Nie upraszczaj, nie przekształcaj, nie poprawiaj — przepisz to, co jest wydrukowane, w tej samej postaci.
- Własne makra autora (np. \\R, \\norm{x}) podaj raz w "edition.macros" ({"\\norm": "\\left\\lVert #1 \\right\\rVert"}) i używaj ich we wzorach; zwykłe \\newcommand we wzorze też zadziała.
- Wzory czyta KaTeX. Nie ma w nim: \\label i \\ref (do odwołań służy {{ref …}}), tabular i \\multicolumn (tabela to blok "table"), tikz, \\includegraphics (rysunek to blok "figure"), \\sideset.
- Granica strony nigdy w środku wzoru — {{page …}} przed wzorem albo po nim.
- Wzory odczytuj z obrazu strony, nie z warstwy tekstowej PDF: warstwa tekstowa zwykle gubi indeksy, ułamki i znaki.

## Twierdzenia, definicje, dowody ("statement")
  {"type": "statement", "kind": "definition", "label": "Definicja 2.1", "text": "Ciąg $(a_n)$ jest zbieżny, gdy …"}
  {"type": "statement", "kind": "theorem", "label": "Twierdzenie 2.2", "title": "o trzech ciągach", "text": "…"}
  {"type": "statement", "kind": "proof", "label": "Dowód", "blocks": [ {"type": "paragraph", "text": "…"}, … ]}
- "kind": definition (Definicja), theorem (Twierdzenie), lemma (Lemat), proposition (Stwierdzenie), corollary (Wniosek), axiom (Aksjomat), conjecture (Hipoteza), fact (Fakt), property (Własność), example (Przykład), remark (Uwaga), exercise (Ćwiczenie), problem (Zadanie), solution (Rozwiązanie), answer (Odpowiedź), proof (Dowód), notation (Oznaczenie), algorithm (Algorytm), other (inne — wtedy liczy się "label").
- "label" — dokładnie tak, jak wydrukowane, z numerem ("Lemat 4.1", "Ćwiczenie 7*"); "title" — nazwa w nawiasie po etykiecie, jeśli jest (bez nawiasów).
- Treść jednym akapitem: "text". Dłuższa (kilka akapitów, wzory wystawione, listy, przypadki, granice stron): "blocks" — zwykłe bloki, także zagnieżdżone twierdzenia (np. lemat wewnątrz dowodu).
- Dowód, rozwiązanie, odpowiedź — osobny "statement" zaraz po tym, czego dotyczy. Znaku końca dowodu (□, ∎, c.n.d.) nie przepisuj: aplikacja stawia go sama.

## Odwołania i etykiety
- W tekście odwołanie do twierdzenia, wzoru, rysunku albo tabeli tego samego dzieła zapisz {{ref …}} — tymi słowami, co w źródle: "z {{ref twierdzenia 2.3}}", "na mocy {{ref (2.4)}}", "por. {{ref Rys. 1.2}}". Czytnik zrobi z nich odnośniki.
- Etykiety (label, \\tag) muszą być jednoznaczne w całym dziele — tak, jak w książce.

## "loc" — miejsce w strukturze dzieła
Podawaj "loc" przy każdym bloku, który ma własny numer w strukturze dzieła (werset, punkt, artykuł, twierdzenie, paragraf, rozdział). Bloki bez własnego numeru (np. akapit w środku rozdziału) nie mają "loc" — należą do miejsca podanego wcześniej. Strony NIE wpisuje się do "loc": strony to bloki "page" i znaki {{page …}}, bo należą do tego jednego wydania.
- "pages" — Strony wydania: Tylko strony tej konkretnej edycji (książki, artykuły bez własnej numeracji). Gdy książka numeruje swoje części osobno (wstęp „xii” albo „12*”, dodatek „3'”, wkładki „(7)”, „A12”), strona niesie znaki swojej serii tak, jak są wydrukowane — dowolne — a dzieło w polu „Serie stron” mówi, w jakiej kolejności serie stoją w książce. Przykłady: s. 23 · s. 23–25 · s. 23, 27 · s. xii · s. 12* · s. 45'–47' · s. (7) · s. A12
- "bible" — Pismo Święte: Księga, rozdział, werset — wspólne dla wszystkich przekładów (numeracja psalmów: hebrajska, grecka w nawiasie). Przykłady: J 21,15-17 · Ps 51(50),3 · Łk 1,26–2,5 · Mt 5,3-12; 6,1
- "numbered" — Numery (dokumenty): Numerowane punkty dokumentów Kościoła, katechizmu, kodeksów; paragraf w numerze po „§". Przykłady: nr 24 · nn. 24–26 · KKK 1234 · kan. 915 § 1
- "aquinas" — Tomasz z Akwinu: Część, kwestia, artykuł; zarzut (arg.), sed contra, odpowiedź (co.), odpowiedź na zarzut (ad). Przykłady: I, q. 2, a. 3 · I-II, q. 90, a. 1, ad 2 · II-II q. 23 a. 1 arg. 1 · III q. 75 a. 1 co.
- "decimal" — Numeracja dziesiętna: Twierdzenia numerowane dziesiętnie, jak w Traktacie logiczno-filozoficznym: każda cyfra po kropce to poziom niżej. Przykłady: 2.0121 · 4.1–4.116 · TLP 6.54
- "sections" — Paragrafy dzieła: Paragrafy (uwagi) numerowane w całym dziele, z częściami, jak w Dociekaniach filozoficznych. Przykłady: § 43 · §§ 1–5 · cz. II, xi
- "outline" — Podział dzieła: Tom, część, księga, rozdział, paragraf, akapit — tyle poziomów, ile ma dzieło. Przykłady: t. 2, cz. 1, rozdz. 3 · ks. II, rozdz. 4, § 2 · rozdz. 3, ak. 5

## Zasady
- Nie wymyślaj tekstu ani numerów: czego nie widać w źródle, tego nie ma w JSON. Niepewne oznacz {{? …}} albo "uncertain": true.
- Numery stron: drukowane, tak jak w książce (także rzymskie: "xii"); numer strony pliku PDF w "pdf", jeśli się różni.
- Przypisy dolne i końcowe: blok "note" (po akapicie albo na końcu części) i {{note …}} w miejscu odsyłacza.
- Jedna część — najwyżej ok. 2 mln znaków.
- Każda strona ma swoją granicę — także pusta albo zajęta w całości przez rysunek ({{page …}} albo blok "page"); import sprawdza, czy żadnej nie brakuje.

## Cały tekst
- Podziel tekst według jego własnego podziału: księgi Biblii (klucz: skrót księgi, np. "J"), rozdziały książki ("rozdz-1", "rozdz-2"), kwestie Sumy ("I-q2"), rozdziały dokumentu; krótki artykuł albo dokument może być jedną częścią.
- Klucze krótkie i stałe; "order" — kolejność w dziele (1, 2, 3…). Wstęp, przedmowa, spis treści, bibliografia, indeks — osobne części tylko wtedy, gdy są w źródle.
- Każdy rozdział to osobna część, z numerem i tytułem jako nagłówkami ("heading") — sprawdź na końcu, czy liczba części zgadza się ze spisem treści i czy żaden rozdział nie został w środku poprzedniego.
- Każda część zaczyna się blokiem "page" ze stroną, na której się zaczyna — także gdy poprzednia część kończy się na tej samej stronie (rozdział od połowy strony). Ta wspólna strona nie dubluje tekstu.
- Przypisy końcowe (na końcu książki albo rozdziału) wpisz w tej części, do której odsyłają.
- Gdy tekst nie mieści się w jednej odpowiedzi: przepisz kolejne części w kolejnych dokumentach (z tym samym "work", "scheme" i "edition"), zaczynając dokładnie tam, gdzie skończyłeś. Nigdy nie przerywaj części w połowie — dokończ ją albo zacznij od niej następny dokument (ta sama część drugi raz zastąpi poprzednią).
Zwróć JEDEN obiekt JSON, bez komentarzy.

## Przykłady
### Strony wydania ("pages")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@ratzinger2007",
  "scheme": "pages",
  "edition": {
    "pdfPageOffset": 12,
    "language": "pl"
  },
  "portion": {
    "key": "rozdz-1",
    "label": "Rozdział 1. Chrzest Jezusa",
    "order": 1
  },
  "blocks": [
    {
      "type": "page",
      "page": "33",
      "pdf": 45
    },
    {
      "type": "heading",
      "level": 1,
      "loc": "rozdz. 1",
      "text": "Rozdział pierwszy. Chrzest Jezusa"
    },
    {
      "type": "paragraph",
      "text": "Pierwsze zdanie akapitu na stronie 33, który przechodzi na następną {{page 34 pdf 46}} stronę i ma przypis.{{note 1}}"
    },
    {
      "type": "paragraph",
      "text": "Kolejny akapit, w którym jedno słowo jest {{? nieczytelne}}, a fragment pominięto {{gap}}.",
      "uncertain": true
    },
    {
      "type": "note",
      "id": "1",
      "text": "Por. J. Jeremias, Teologia Nowego Testamentu, s. 45."
    }
  ]
}

### Pismo Święte ("bible")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@bt",
  "scheme": "bible",
  "edition": {
    "language": "pl",
    "psalms": "hebrew"
  },
  "portion": {
    "key": "J",
    "label": "Ewangelia według św. Jana",
    "order": 43
  },
  "blocks": [
    {
      "type": "heading",
      "level": 1,
      "loc": "J 21",
      "text": "Rozdział 21"
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Jezus ukazuje się nad Jeziorem Tyberiadzkim"
    },
    {
      "type": "paragraph",
      "loc": "J 21,15",
      "text": "A gdy spożyli śniadanie, rzekł Jezus do Szymona Piotra: «Szymonie, synu Jana, czy miłujesz Mnie więcej aniżeli ci?»"
    },
    {
      "type": "paragraph",
      "loc": "J 21,16",
      "text": "I drugi raz powiedział do niego: «Szymonie, synu Jana, czy miłujesz Mnie?»"
    }
  ]
}

### Numery (dokumenty) ("numbered")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@dei-verbum",
  "scheme": "numbered",
  "edition": {
    "language": "pl"
  },
  "portion": {
    "key": "rozdz-2",
    "label": "Rozdział II. Przekazywanie Objawienia Bożego",
    "order": 2
  },
  "blocks": [
    {
      "type": "heading",
      "level": 1,
      "text": "Rozdział II. Przekazywanie Objawienia Bożego"
    },
    {
      "type": "paragraph",
      "loc": "nr 7",
      "text": "Bóg w swej łaskawości postanowił, aby to, co dla zbawienia wszystkich narodów objawił, trwało na zawsze nienaruszone."
    },
    {
      "type": "paragraph",
      "loc": "nr 8",
      "text": "Przeto przepowiadanie apostolskie, które w szczególniejszy sposób wyrażone jest w księgach natchnionych…"
    }
  ]
}

### Tomasz z Akwinu ("aquinas")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@sth",
  "scheme": "aquinas",
  "edition": {
    "language": "la"
  },
  "portion": {
    "key": "I-q2",
    "label": "I, q. 2. De Deo, an Deus sit",
    "order": 2
  },
  "blocks": [
    {
      "type": "heading",
      "level": 1,
      "loc": "I, q. 2",
      "text": "Quaestio 2. De Deo, an Deus sit"
    },
    {
      "type": "heading",
      "level": 2,
      "loc": "I, q. 2, a. 3",
      "text": "Articulus 3. Utrum Deus sit"
    },
    {
      "type": "paragraph",
      "loc": "I, q. 2, a. 3, arg. 1",
      "text": "Ad tertium sic proceditur. Videtur quod Deus non sit."
    },
    {
      "type": "paragraph",
      "loc": "I, q. 2, a. 3, sed contra",
      "text": "Sed contra est quod dicitur Exodi III, ex persona Dei, ego sum qui sum."
    },
    {
      "type": "paragraph",
      "loc": "I, q. 2, a. 3, co.",
      "text": "Respondeo dicendum quod Deum esse quinque viis probari potest."
    },
    {
      "type": "paragraph",
      "loc": "I, q. 2, a. 3, ad 1",
      "text": "Ad primum ergo dicendum quod, sicut Augustinus dicit in Enchiridio…"
    }
  ]
}

### Numeracja dziesiętna ("decimal")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@tractatus",
  "scheme": "decimal",
  "edition": {
    "language": "pl"
  },
  "portion": {
    "key": "2",
    "label": "Twierdzenie 2",
    "order": 2
  },
  "blocks": [
    {
      "type": "paragraph",
      "loc": "2",
      "text": "To, co zachodzi, fakt, to istnienie stanów rzeczy."
    },
    {
      "type": "paragraph",
      "loc": "2.01",
      "text": "Stan rzeczy jest połączeniem przedmiotów (rzeczy)."
    },
    {
      "type": "paragraph",
      "loc": "2.011",
      "text": "Dla rzeczy jest istotne, że może ona być składnikiem stanu rzeczy."
    },
    {
      "type": "paragraph",
      "loc": "2.012",
      "text": "W logice nic nie jest przypadkowe."
    },
    {
      "type": "paragraph",
      "loc": "2.0121",
      "text": "Wyglądałoby to na przypadek, gdyby rzeczy, która mogłaby występować samodzielnie, później miała przypaść w udziale sytuacja."
    }
  ]
}

### Paragrafy dzieła ("sections")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@dociekania",
  "scheme": "sections",
  "edition": {
    "language": "pl"
  },
  "portion": {
    "key": "cz-1-41-45",
    "label": "Część I, §§ 41–45",
    "order": 1
  },
  "blocks": [
    {
      "type": "paragraph",
      "loc": "§ 43",
      "text": "Dla wielkiej klasy przypadków użycia słowa „znaczenie\" — choć nie dla wszystkich — można to słowo objaśnić tak: znaczeniem słowa jest jego użycie w języku."
    },
    {
      "type": "paragraph",
      "loc": "§ 44",
      "text": "Powiedzieliśmy: zdanie „Excalibur ma ostre ostrze\" ma sens także wtedy, gdy Excalibur jest już rozbity."
    }
  ]
}

### Podział dzieła ("outline")
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@wyznania",
  "scheme": "outline",
  "edition": {
    "language": "pl"
  },
  "portion": {
    "key": "ks-1",
    "label": "Księga I",
    "order": 1
  },
  "blocks": [
    {
      "type": "heading",
      "level": 1,
      "loc": "ks. 1",
      "text": "Księga pierwsza"
    },
    {
      "type": "paragraph",
      "loc": "ks. 1, rozdz. 1, ak. 1",
      "text": "Wielki jesteś, Panie, i godzien wielkiej chwały. Stworzyłeś nas dla siebie i niespokojne jest serce nasze, dopóki nie spocznie w Tobie."
    },
    {
      "type": "list",
      "loc": "ks. 1, rozdz. 1, ak. 2",
      "items": [
        "Najpierw wzywać Ciebie?",
        "Czy najpierw Ciebie poznać?"
      ]
    },
    {
      "type": "table",
      "columns": [
        "Łacina",
        "Polski"
      ],
      "rows": [
        [
          "inquietum est cor nostrum",
          "niespokojne jest serce nasze"
        ]
      ]
    }
  ]
}

### Podręcznik ze wzorami (twierdzenia, dowód, macierze, rysunek, tabela, kod)
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@analiza1",
  "scheme": "pages",
  "edition": {
    "language": "pl",
    "pdfPageOffset": 10,
    "macros": {
      "\\R": "\\mathbb{R}",
      "\\norm": "\\left\\lVert #1 \\right\\rVert"
    }
  },
  "portion": {
    "key": "rozdz-2",
    "label": "Rozdział 2. Ciągi liczbowe",
    "order": 2
  },
  "blocks": [
    {
      "type": "page",
      "page": "41",
      "pdf": 51
    },
    {
      "type": "heading",
      "level": 1,
      "text": "Rozdział 2. Ciągi liczbowe"
    },
    {
      "type": "heading",
      "level": 2,
      "text": "2.1. Granica ciągu"
    },
    {
      "type": "statement",
      "kind": "definition",
      "label": "Definicja 2.1",
      "text": "Ciąg $(a_n)$ liczb rzeczywistych jest zbieżny do $g \\in \\R$, gdy $$\\forall_{\\varepsilon > 0}\\; \\exists_{N \\in \\mathbb{N}}\\; \\forall_{n \\geq N} \\quad |a_n - g| < \\varepsilon. \\tag{2.1}$$ Piszemy wtedy $\\lim_{n \\to \\infty} a_n = g$."
    },
    {
      "type": "statement",
      "kind": "theorem",
      "label": "Twierdzenie 2.2",
      "title": "o trzech ciągach",
      "text": "Jeżeli $a_n \\leq b_n \\leq c_n$ dla $n \\geq n_0$ oraz $\\lim a_n = \\lim c_n = g$, to $\\lim b_n = g$."
    },
    {
      "type": "statement",
      "kind": "proof",
      "label": "Dowód",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Niech $\\varepsilon > 0$. Z {{ref (2.1)}} dla ciągów $(a_n)$ i $(c_n)$ istnieje $N$ takie, że dla $n \\geq N$ {{page 42 pdf 52}} mamy $$\\begin{aligned} g - \\varepsilon &< a_n \\leq b_n \\\\ &\\leq c_n < g + \\varepsilon. \\end{aligned}$$"
        },
        {
          "type": "paragraph",
          "text": "Stąd $|b_n - g| < \\varepsilon$ dla $n \\geq N$.{{note 1}}"
        }
      ]
    },
    {
      "type": "statement",
      "kind": "example",
      "label": "Przykład 2.3",
      "blocks": [
        {
          "type": "paragraph",
          "text": "Dla macierzy $$A = \\begin{pmatrix} 1 & 2 \\\\ 0 & 1 \\end{pmatrix}, \\qquad A^n = \\begin{pmatrix} 1 & 2n \\\\ 0 & 1 \\end{pmatrix}$$ ciąg $\\norm{A^n}$ nie jest zbieżny — por. {{ref twierdzenie 2.2}}."
        },
        {
          "type": "paragraph",
          "text": "Funkcja $f(x) = \\begin{cases} x^2, & x \\geq 0, \\\\ -x, & x < 0 \\end{cases}$ jest ciągła."
        }
      ]
    },
    {
      "type": "figure",
      "label": "Rys. 2.1",
      "text": "Wykres ciągu $a_n = \\frac{(-1)^n}{n}$.",
      "alt": "Punkty na przemian nad i pod osią poziomą, coraz bliżej zera."
    },
    {
      "type": "table",
      "label": "Tabela 2.1",
      "text": "Wyrazy ciągu $a_n = \\left(1 + \\frac{1}{n}\\right)^n$.",
      "columns": [
        "$n$",
        "$a_n$"
      ],
      "rows": [
        [
          "1",
          "$2$"
        ],
        [
          "10",
          "$2{,}5937\\ldots$"
        ]
      ]
    },
    {
      "type": "code",
      "lang": "pseudokod",
      "text": "dla n := 1, 2, …\n    jeśli |a(n) − g| < ε: zwróć n"
    },
    {
      "type": "note",
      "id": "1",
      "text": "Tak samo dowodzi się wersji dla funkcji: jeśli $f \\leq g \\leq h$ w otoczeniu punktu $x_0$, to granice też są uporządkowane."
    }
  ]
}

## Pełny przykład (artykuł w czasopiśmie, tekst w dwóch częściach)
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "kowalski2020",
    "data": {
      "workType": "article",
      "title": "Miłość, która pyta",
      "subtitle": "O J 21,15-17",
      "authors": [
        "@kowalski"
      ],
      "container": "@przeglad",
      "year": "2020",
      "volume": "12",
      "issue": "2",
      "pages": "45–60",
      "language": "pl"
    }
  },
  "entries": [
    {
      "kind": "person",
      "key": "kowalski",
      "data": {
        "personType": "person",
        "givenNames": "Jan",
        "surname": "Kowalski"
      }
    },
    {
      "kind": "work",
      "key": "przeglad",
      "data": {
        "workType": "periodical",
        "title": "Przegląd Biblijny"
      }
    }
  ],
  "scheme": "pages",
  "edition": {
    "language": "pl",
    "pdfPageOffset": -44
  },
  "portions": [
    {
      "portion": {
        "key": "wstep",
        "label": "Wstęp",
        "order": 1
      },
      "blocks": [
        {
          "type": "page",
          "page": "45",
          "pdf": 1
        },
        {
          "type": "heading",
          "level": 1,
          "text": "Miłość, która pyta"
        },
        {
          "type": "paragraph",
          "text": "Trzykrotne pytanie Jezusa odpowiada trzykrotnemu zaparciu się Piotra.{{note 1}} Nie jest przesłuchaniem, lecz uzdrowieniem {{page 46 pdf 2}} pamięci."
        },
        {
          "type": "note",
          "id": "1",
          "text": "Por. J 18,15-27."
        }
      ]
    },
    {
      "portion": {
        "key": "rozdz-1",
        "label": "1. Słowa pytania",
        "order": 2
      },
      "blocks": [
        {
          "type": "heading",
          "level": 2,
          "text": "1. Słowa pytania"
        },
        {
          "type": "paragraph",
          "text": "W dwóch pierwszych pytaniach pada czasownik agapao, w trzecim — phileo."
        }
      ]
    }
  ]
}

## Jak aplikacja używa tych danych
- Dzieło i wpisy z "entries" trafiają do biblioteki, w której importuje się dokument; tekst — do biblioteki wybranej przy imporcie. Po zapisie otwiera się strona dzieła.
- Dzieło, autorzy i czasopismo to zwykłe wpisy Biblioteki (widzi je, kto widzi jej obszar): mają swoje strony i cytuje się je kluczem — [@kowalski2020, s. 47] w tekście Skryptorium, we wpisie bazy wiedzy albo w module strony „Tekst” staje się przypisem.
- Na stronie dzieła ramka „Tekst źródła” pokazuje, jakie teksty są (części, słowa, w której bibliotece), i otwiera czytnik („Czytaj”).
- Czytnik (#/workspace/library/<biblioteka>/<dzieło>/tekst/<miejsce>): spis części, miejsca na marginesie, granice stron, przypisy; „Przejdź” do miejsca, szukanie w całym tekście, „Obok” — inne wydanie albo przekład tego dzieła, wyrównane według miejsc w strukturze.
- Zaznaczony fragment można dodać jako cytat (z dziełem i miejscem) albo skopiować z miejscem.
- Każde miejsce, które już gdzieś zacytowano (przypis, cytat, odwołanie we wpisie bazy wiedzy, pole z miejscem), dostaje „pokaż w tekście”, jeśli jest w tym tekście: fragment otwiera się na miejscu, także na stronie. Nic się przy tym nie zapisuje — połączenie powstaje przy czytaniu.
- Miejsce w strukturze (werset, numer, artykuł) prowadzi też do tekstu innego wydania tego dzieła ("editionOf"); strona — tylko do tekstu tego wydania.
- „W Wiedzy” przy dziele i w czytniku: wejścia z baz wiedzy, które czytający może otworzyć, wskazujące to dzieło albo jego miejsca.
- Tekst jest zapieczętowany kluczem obszaru biblioteki, w której go zapisano — może to być inna (np. prywatna) biblioteka niż ta z dziełem. Kto jej nie czyta, nie widzi tekstu: ani w czytniku, ani w szukaniu, ani na stronie.
- „Dostęp dla AI” (link obszaru, serwer MCP), jeśli obejmuje bibliotekę z tekstem, daje go asystentowi do czytania: list_texts, read_text (według miejsca), search_text.
- Tekstu nie ma w JSON biblioteki ("recreatio/library"); oddaje go eksport w ramce „Tekst źródła” — w tym formacie.
- Wzory ($…$, $$…$$) czytnik składa jak w druku (KaTeX), także macierze, układy i numery wzorów; wzór, którego nie da się złożyć, zostaje widoczny jako kod LaTeX. Import sprawdza każdy wzór i mówi, które nie przechodzą.
- Twierdzenia, definicje, dowody, przykłady stoją w ramkach z etykietą; dowód kończy ∎. „Przejdź” przyjmuje też etykiety („Twierdzenie 2.3”, „(2.4)”, „Rys. 1.2”), a odwołanie {{ref …}} w tekście prowadzi do celu — także w innej części.
- Szukanie w tekście znajduje też wzory: po słowach i znakach („α”, „∫”, „sin”) i po LaTeX („\frac”, „x^2”). Zaznaczony fragment ze wzorem trafia do cytatu i schowka jako LaTeX ($…$).
- „Dostęp dla AI” oddaje wzory jako LaTeX w $…$ i $$…$$; read_text przyjmuje też etykietę („Twierdzenie 2.3”, „(2.4)”).
```
<!-- app:work-with-text:end -->

## Dodatek B — Cogita jako JSON (z aplikacji)

<!-- app:cogita-json:start -->
```text
# Cogita jako JSON

Formaty:
  "recreatio.cogita.course" — cały kurs: rodzaje, wpisy, szablony kart, powtórki, przebiegi, zbiory, wygląd, zasady, wartości
  "recreatio.cogita.schema" — rodzaje z ich szablonami kart i formularzami dodawania (niezależna kopia do innej bazy wiedzy); eksport schematu nie zawiera widoków, ale import przyjmuje je w każdym formacie, tak jak "anchors"
    schemat może nieść GOTOWE widoki i powtórki ("views", "revisions") — import tworzy je jak każde inne, użytkownik kopiuje je i zmienia; z trwałą nazwą ("@fakty/…") kolejny import schematu je uaktualnia;
    np. templates/cogita/fakty.json niesie widok i powtórkę „Od ogólnego do szczegółu”: {"views": [{"ref": "@fakty/w-ogolne", "name": "Od ogólnego do szczegółu", "steps": [{"type": "source.kind", "config": {"kind": "@czas/okres"}}, {"type": "source.kind", "config": {"kind": "@fakty/fakt"}}, {"type": "filter.when", "config": {"when": {"type": "knowness", "rel": "before", "op": "ge", "than": 1}}}]}], "revisions": [{"ref": "@fakty/p-ogolne", "name": "Od ogólnego do szczegółu", "graph": …}]}
  "recreatio.cogita.entities" — same wpisy (także wypowiedzi i pytania)
  "recreatio.cogita.flow" — przebieg razem z tym, co pokazuje

Wspólne:
  "format", "version": 1, "name" — nazwa
  "ref" — własna nazwa wpisu, np. "@dawid"; inne pola odwołują się do niej tak samo: "@dawid".
  Istniejące wpisy rozpoznaje się po identyfikatorze (z eksportu) albo po trwałej nazwie; import UZUPEŁNIA je w miejscu: pola, których dokument nie wymienia, zostają, a "pole": null usuwa pole; pole-lista podana w dokumencie zastępuje całą dotychczasową listę. Przed zapisem właściciel widzi każdą zmianę w tym, co już jest, stare obok nowego, i może ją poprawić: to, co poprawia albo uzupełnia, jest włączone; to, co coś zabiera (null, krótsza lista, inna poprawna odpowiedź, inne wymaganie, "remove"), czeka na jego decyzję.
  ZMIANA PO IDENTYFIKATORZE: {"ref": "<identyfikator>", "data": {"nazwa": "Nowa nazwa"}} — "kinds" można pominąć (wpis zachowuje swoje rodzaje); "id" działa tak samo jak "ref".
  USUWANIE: {"ref": "<identyfikator albo @trwała/nazwa>", "remove": true} — w "entities" (wpis) i w listach dokumentów ("flows", "views", "revisions", "templates", "collections", "forms", "anchors", "looks", "rules", "values", "rewards"); rodzajów import nie usuwa (Ustawienia → Rodzaje wpisów → „Usuń rodzaj”).
    Podgląd wymienia każde usunięcie z nazwą i tym, co na nie wskazuje; każde można odznaczyć; nic nie znika po cichu.
    Odwołania do usuwanego wpisu w polach-odwołaniach innych wpisów (np. "wymaga", "pole", "about" pytania) i w zbiorach zostają z nich usunięte w tym samym zapisie — podgląd mówi, z których. Jeśli wskazuje na niego coś innego (krok albo "unit" przebiegu, widok, powtórka, szablon, wejście, komórka wypowiedzi), zapis nie przejdzie: popraw to w tym samym dokumencie, usuń to też albo odznacz usunięcie.
    Odpowiedzi i historia uczących się zostają: karty usuniętych wpisów po prostu się nie liczą (postępy, statystyki, krajobraz); wpis da się przywrócić z historii wersji, a wtedy jego odpowiedzi liczą się znowu.
    Ten sam wpis zmieniany i usuwany w jednym dokumencie — zostaje tylko usunięty (z ostrzeżeniem).
  CAŁY ŚWIAT: "wholeWorld": true w nagłówku kursu (obok "format") czyni plik całą bazą wiedzy. To, co jest w pliku, zachowuje swoje identyfikatory (jak zawsze); wszystko inne z tej bazy jest usuwane w tym samym zapisie — wpisy oraz struktury rodzajów, które niesie kurs ("templates", "revisions", "flows", "looks", "rules", "values", "collections", "views", "forms", "anchors", "rewards"). Nigdy nie usuwa: rodzajów, "settings", uwag, odpowiedzi i postępów uczących się.
    Podgląd zaczyna się od wiersza "CAŁY ŚWIAT: … zostanie usunięte" i wymienia każde usunięcie z nazwy; każde można odznaczyć. Odwołania jak przy "remove": true (pola odwołań i zbiory je tracą; krok przebiegu, widok, …, który dalej wskazuje na usuwane, zatrzymuje zapis). To, czego nie ma w pliku, ale plik na to wskazuje (identyfikator albo trwała nazwa w wartości), zostaje, z ostrzeżeniem. Eksport bazy zaimportowany z "wholeWorld": true niczego nie usuwa. W aplikacji element, na który wskazują teksty Skryptorium (np. temat, o którym mówi kazanie albo rozdział książki), jest na początku odznaczony i pokazuje, ile tekstów na niego wskazuje: zostaje, dopóki właściciel go nie zaznaczy. check_import nie widzi tekstów i podaje takie elementy jako usunięcia.
    CZĘŚCI: "part": "<name>" w nagłówku (np. "mechanika", także bez "wholeWorld") przypisuje wszystko, co plik tworzy albo zmienia, do tej części. Z "wholeWorld": true usuwane jest tylko to, co należy do TEJ części; inne części i to, co nigdy nie przyszło z częścią, zostają (podgląd liczy te drugie). Element należy do części, z którą przyszedł ostatnio — zaimportuj część raz z "part", żeby jej istniejące elementy do niej należały.
  PODZIAŁ OGROMNEGO ŚWIATA (2026-12-10): świat z więcej niż ~400 wieżami albo więcej niż 20 000 elementów (jeden plik mieści najwyżej 20 000) dzieli się na części po ~50–400 wież, każda to spójny obszar (książka, epoka, temat) z niewieloma wymaganiami w innych częściach; te wskazują na części podstawowe albo wcześniejsze, nigdy w kółko.
    WSPÓLNY PLIK najpierw: JEDEN plik BEZ "part" i BEZ "wholeWorld" zawiera to, czego używają wszystkie części — rodzaje, szablony, ustawienia, widoki (także widok mapy świata), wpisy tagów (drzewo tagów), powtórki, nagrody, grafiki. Nigdy "wholeWorld" bez "part" w podzielonym świecie: usunęłoby każdą inną część.
    JEDEN PLIK NA CZĘŚĆ: "part": "<name>" + "wholeWorld": true; zawiera wieże części i wszystko o nich — pytania i slajdy, których "about" na nie wskazuje, slajdy pomocy, przebiegi części. "wholeWorld" usuwa wtedy tylko elementy z TĄ częścią (_part), których plik już nie zawiera; tego, co nie ma części, plik części nigdy nie usuwa. Przebieg zostaje w swojej części (albo kończy się na wieży części, której wymaga); przebieg dotykający więcej niż 40 wież ładuje się dla wszystkich. Wieże innych części nazywa się ich trwałymi nazwami (@name). Kolejność importu: wspólny plik, potem części od podstaw w górę (wskazywana wieża musi już istnieć).
    NAZWY CZĘŚCI: krótkie, stałe, ludzkie — uczący się wybierają po nich części; liczba na początku je porządkuje ("01 Podstawy", "02 Algebra"). Nazwa jest kluczem: przy kolejnych importach się jej nie zmienia.
    CO WIDZĄ UCZĄCY SIĘ: świat z co najmniej 2 częściami i co najmniej 400 wieżami (albo 5000 wpisami) najpierw ładuje tylko mały zapieczętowany indeks i pyta, które części załadować (zapamiętane na urządzeniu, do zmiany w menu mapy, albo „załaduj cały świat”). Wieże innych części, których wybrane wymagają, ładują się też, szare, poza przerywanymi obrysami załadowanych części; drogi do niezaładowanych części kończą się na granicy. Dopóki załadowane są tylko części, baza jest tylko do odczytu (edycja, importy i usuwanie wymagają całego świata). Podświat klasy (widok z "forClass" i "landscape.only") sprawia, że jej uczniowie ładują tylko wieże dane klasie i, szare, to, czego one wymagają — bez wyboru części; porządkuje, co uczniowie widzą i ładują, nie jest zabezpieczeniem.
    INDEKS (rodzaj dokumentu "worldindex", zapieczętowany jak każdy wpis; serwer nigdy nie widzi części ani tagów) buduje sama przeglądarka autora — 45 s po zapisie albo imporcie, albo gdy autor otworzy cały świat, a indeksu brak lub jest nieaktualny. Nigdy nie wkładaj go do importu; nie ma go w eksportach ani w get_knowledge_setup. To, na co wskazuje więcej niż 12 wież, i wszystkie wpisy tagów liczą się jako wspólne (zawsze ładowane).
    UWAGI ZAŁATWIONE (2026-11-22): "feedback": [{"id": "<feedback id z get_feedback>", "state": "done", "note": "co zmieniono"}] w nagłówku kursu oznacza uwagi jako załatwione — w tym samym zapisie co reszta pliku (wszystko albo nic). Podgląd wymienia każdą (domyślnie przyjęta, można odznaczyć); załatwiona jest dopiero, gdy właściciel potwierdzi import. Notatkę pokazują aplikacja i get_feedback. Nieznane id to ostrzeżenie, nie błąd. "state": "open" otwiera uwagę ponownie. Import nigdy nie tworzy uwag, nie zmienia ich tekstu i ich nie usuwa. Uwaga o pytaniu (slajdzie), które ten sam plik usuwa ({"ref", "remove": true}), też może być oznaczona jako załatwiona: uwaga zostaje z notatką, tylko jej cel już nie istnieje. USUWANIE (2026-12-10): {"id": "<feedback id>", "state": "remove"} usuwa uwagę w tym samym zapisie (nieaktualną, dotyczącą usuniętego wpisu, zdublowaną) — to usunięcie w podglądzie, można je odznaczyć. Każdą uwagę, którą AI załatwiła, trzeba oznaczyć ("done") albo usunąć ("remove"): podgląd i check_import ostrzegają o otwartych uwagach przy wpisach, które plik zmienia lub usuwa, a których plik nie wymienia.
  Zapis jest JEDEN: nowe rodzaje (z trwałymi nazwami), zmiany rodzajów, nowe wpisy, zmiany wpisów, widoki i reszta oraz usunięcia — wszystko albo nic. Identyfikatory nowych rzeczy w podglądzie to te, które się zapiszą.
  Rozmiar: najwyżej 20 000 elementów razem z usunięciami (jeden wpis do 4 MB, wszystkie razem zapieczętowane do ok. 150 MB). Do 2000 elementów i 16 MB idzie jednym żądaniem; większy zapis jest wysyłany w częściach, a mimo to zapisywany w JEDNEJ transakcji — wszystko albo nic (plik 4 MB to jeden podgląd i jeden zapis, ok. 6 MB przesyłu).
  Zapis nie przejdzie, jeśli coś wskazywałoby na rodzaj albo wpis, którego nie ma (np. pole "to" z nieznanym rodzajem, wartość z nieistniejącym identyfikatorem, odwołanie do nowej rzeczy odznaczonej w przeglądzie) — lista mówi, który element i które pole.
  Rodzaj można wskazać jego trwałą nazwą ("kinds": ["@wywod/krok"]) — znajdzie się także po zmianie nazwy.
  Nazwa z „/" jest TRWAŁA: zostaje przy wpisie (także przy widoku, wejściu, szablonie, formularzu, rodzaju), a ten sam dokument zaimportowany drugi raz zmienia te same rzeczy zamiast tworzyć nowe; wielkość liter nie ma znaczenia.
    Kroki rekonstrukcji: "@<klucz dzieła>/<rekonstrukcja>/<krok>", np. "@kowalski2020/calosc/pytanie", "@kowalski2020/wstep/arg1" — każda rekonstrukcja jednego dzieła ma własny środkowy człon.
    Trwałe nazwy są wspólne dla całej bazy: dokument, który trafia w nazwy wpisów z innego dokumentu, zmieni je (podgląd to mówi) — inna rekonstrukcja potrzebuje innego członu (np. "calosc-2").
    Nazwy bez „/" działają tylko w swoim dokumencie. Rodzaje i wpisy mają wspólne nazwy, każdy rodzaj dokumentów (widoki, wejścia, szablony…) własne: wejście "@q" nie zmieni wpisu "@q".
    W polu-odwołaniu i w odwołaniu komórki ("ref") nazwa, która nigdzie nie prowadzi, wypada (z ostrzeżeniem, które podaje wpis i pole); w polu tekstowym "@autor/rok" jest tekstem i zostaje.
  Dzieło, osobę, cytat z biblioteki wskazuje się jej kluczem albo identyfikatorem ("@kowalski2020") — tylko z bibliotek, z których korzysta ta baza (Ustawienia → Źródła); nie tworzy się ich tutaj.
  INNE ŚWIATY (odwołania do innej bazy wiedzy — coś do dalszego czytania albo, gdzie tak powiesz, wymaganie): "@@<nazwa bazy>:<@trwała/nazwa albo identyfikator>", np. "@@historia:@historia/rewolucja-1688" — wpis, opowieść (przebieg) albo widok tamtej bazy;
    nazwa bazy to jej trwała nazwa z jej Ustawień: {"settings": {"handle": "historia"}} (małe litery, cyfry, „-”, „_”; zostaje po zmianie nazwy bazy);
    baza, która odwołuje się do innych, zna je w Ustawieniach: {"settings": {"handle": "fizyka", "worlds": [{"id": "<identyfikator tamtej bazy>", "handle": "historia", "name": "Historia"}]}} — import sam dopisuje świat, gdy znajdzie wśród baz, które czytasz, bazę z tą nazwą;
    gdzie: w polu-odwołaniu z "external": true (rodzaj: {"key": "swiaty", "label": "W innych światach", "type": "ref", "multi": true, "external": true}, wpis: "swiaty": ["@@historia:@historia/rewolucja-1688", "@@historia:@historia/f/rewolucja"]),
    w zapisie tekstu: [[rewolucja 1688|@@historia:@historia/rewolucja-1688]], jako zagłębienie: {"id": "z2", "type": "detour", "config": {"flow": "@@historia:@historia/f/rewolucja", "label": "Zagłębienie w innym świecie: Historia"}} (zawsze nieobowiązkowe; wyjścia "done" i "skip");
    import przyjmuje je wszędzie oprócz pola z "prerequisite": "down" (inaczej ten świat decydowałby, czego wymaga tamten) — sprawdza je w tamtej bazie i ostrzega (nieznany świat, świat, którego nie czytasz, brak takiego wpisu, zagłębienie do czegoś, co nie jest opowieścią, "@@…" w polu, które nie ma ani "external": true, ani "prerequisite"); eksport zapisuje je w tej samej postaci;
    WIĄŻĄ tylko w czterech miejscach: w polu z "prerequisite": "up" (wieża wymaga tamtej wieży w innym świecie), w "needs" opowieści, w wieżach faz "review" laboratorium i w "covers" pytania (dobra odpowiedź tutaj dowodzi też tamtego pytania). Uczący się czyta, czego tam potrzebuje i czy już to ma, i jednym dotknięciem przechodzi tam i z powrotem; kto nie może czytać tamtej bazy, nic z tego nie widzi i nic go nie zatrzymuje. Wszędzie indziej ("external": true, linki w tekście, zagłębienia) są tylko czymś do dalszego czytania. Nigdy nie zmieniają wysokości, kolejności ani grup tej bazy; tamta baza sama decyduje, co jest w niej wcześniej.
    GRUPY (2026-12-26): {"settings": {"groups": [{"id": "<identyfikator grupy>", "name": "Nauki przyrodnicze"}]}} — światy z tą samą grupą stoją na jednej mapie (najwyżej 8 grup w bazie); sama nazwa oznacza grupę o tej nazwie w tej bazie, a gdy jej nie ma — nową; żeby dołączyć do grupy innego świata, wpisz też jej "id";
    import dodaje "worlds" z pliku do światów, które baza już zna, i żadnego nie usuwa; "home" (czyim uzupełnieniem jest ta baza), "from" i "movedTo" (skąd przyszły i dokąd poszły jej części) stoją w eksporcie tylko do czytania — import je pomija.
  DLA KOGO (2026-12-06): {"settings": {"audience": "<text>"}} — odpowiedzi właściciela, kto się tu uczy i w jakiej sytuacji (wiek, poziom, co przynosi, źródło pod ręką, sam czy w klasie, po co); dowolny tekst do 4000 znaków; aplikacja nic z niego nie liczy; get_knowledge_setup go zwraca, żeby ten, kto ulepsza świat, przeczytał go najpierw (guide-good-world 1.0a).
  CZYM JEST TEN ŚWIAT (2026-12-26): {"settings": {"description": "<jedno zdanie>"}} — dla uczących się, do 300 znaków; stoi na karcie przy wejściu do świata, nad następnym krokiem.
  WSKAZÓWKI MAPY (opcjonalne): {"settings": {"mapHints": {"regions": [{"name": "Budowa atomu", "question": "Skąd wiemy, co jest w środku atomu?", "towers": ["@atom", "@elektron"], "areas": ["@dzial-atom"]}], "short": [{"of": "@wlasciwosci-substancji", "name": "Właściwości"}], "at": [{"of": "@arkusz-ph", "tower": "@kwasy"}]}}} — "regions": region wprost dla wieży i/lub działu (wpis-blok: wszystkie jego części, także zagnieżdżonych bloków), kolejność listy to wskazówka kolejności; "name": krótki tytuł regionu, jedno do trzech słów; "question" (najwyżej 200 znaków): jego podtytuł — czego region jako rozdział chce się dowiedzieć, jedno krótkie zdanie pod tytułem w jego okienku i przy wyborze następnego regionu. Daj każdemu regionowi oba (guide-good-world 1.8); bez "question" liczy się pytanie jego opowieści, inaczej żadne. Import zastępuje "mapHints" w całości: wpisz znowu wszystkie regiony, "short", "at", "stories" i "labs"; "short": krótka nazwa wieży na mapie (bez niej: całe słowa do ok. 14 znaków); "at": gdzie stoi arkusz (laboratorium) lub odcinek (bez tego: przy pierwszej wieży, którą linkuje). Bez wskazówek mapa bierze część świata ("part"), potem dział najwyższego poziomu, potem propozycję z wymagań. Zagnieżdżenie: wpis regionu może mieć własne "regions" (do 4 poziomów), np. {"name": "Chemia nieorganiczna", "areas": ["@dziedzina-nieorganiczna"], "regions": [{"name": "Związki nieorganiczne", "towers": ["@tlenki", "@kwasy"]}]} — wieża (lub dział) należy do najgłębszego regionu, który ją wymienia; wieże wymienione tylko wyżej tworzą własną część o nazwie rodzica; każdy poziom 3–8 części, wieże dopiero tam, gdzie poziom ma ok. 8–15. Bez wskazówek liczy się też hierarchia świata: części i rodzaje działów ze "structure": "up". Nieznane klucze na każdym poziomie to ostrzeżenia. OPOWIEŚCI I LABORATORIA (2026-12-18, także w "mapHints"): {"stories": [{"of": "@chem/ep/sowa", "question": "…?", "colour": "#2e86c1", "start": "edge", "required": ["@chem/atom"], "refreshed": ["@chem/mol"], "taught": ["@chem/stezenie"], "story": ["@chem/historia"]}], "labs": [{"of": "@chem/ark/miareczkowanie", "needs": ["@chem/kwasy"], "uses": ["@chem/zobojetnianie"], "method": "Miareczkowanie", "open": "all"}]} — "stories": odcinek jako trasa (przystanki = wieże jego segmentów po kolei, potem jego własne wieże; punkty kontrolne i części z odcinka): "question" pytanie prowadzące, "colour" "#rgb"/"#rrggbb", "start" "edge" albo wieża (domyślnie pierwszy przystanek), i rola wiedzy wież — "required" (potrzebne wcześniej, nie wyjaśniane; bez klucza: bezpośrednie wymagania wież uczonych/odświeżanych, których odcinek nie linkuje), "refreshed" (przypominane krótko tylko, gdy uczniowi brakuje wieży), "taught" (rdzeń, jego pytania liczą się dla grup; domyślna rola każdej linkowanej wieży), "story" (wiedza poboczna, nigdy wymaganie). "labs": arkusz jako budynek — "needs" (wieże, na których buduje — stawiają je i podnoszą jak wieżę, a jego panel wymienia niezdobyte jako to, co pomoże; domyślnie wieże faz "review") wobec "uses" (wieże, z których korzysta; domyślnie pozostałe), "method" (ćwiczona metoda lub umiejętność; domyślnie jego "methods"), "open": "all" (domyślnie) | "any" | "always" | n (co najmniej n potrzebnych wież zdobytych) — kiedy jego panel mówi „otwarte”; nigdy nie zamyka: wejść można zawsze (kamera podchodzi do budynku, a stół roboczy z niego wyrasta; przy wyjściu kamera wraca tam, gdzie stała; jedno ustawienie urządzenia robi z tego miękką zmianę). WEJŚCIE (2026-12-23): to, w co wchodzi się z mapy, jest miejscem na jednej scenie nad nią — opowieść prowadzi jej postać od sceny do sceny, każda scena stoi przy pierwszej wieży albo laboratorium, które nazywa jej krok ("links" albo "about" pokazanego slajdu; arkusz w "links": {"towers": […]} stawia scenę w tym laboratorium), ścieżka sunie po swojej drodze, powtórka idzie wieża po wieży; szczegóły: guide-world-map §9.1. Bez "at" odcinek stoi przy swoim początku, a laboratorium jak wieża, której wymaganiami są potrzebne wieże (w regionie, gdzie stoi ich najwięcej, tak wysoko jak taka wieża; nigdy w centrum). Własne "needs" i "introduces" odcinka mają pierwszeństwo przed "required" i "taught" tutaj. Sprawdzenie mapy (ostrzeżenia importu i panel autora „Sprawdzenie mapy”): odnośniki w mapHints, które nie wskazują niczego właściwego rodzaju (ze ścieżką, np. mapHints.regions[1].regions[0].towers[2]), regiony bez wież albo takie, których wieże prawie się nie wymagają (od 5 wież, poniżej 0,2 wymagania w środku na wieżę; wymagania między regionami w obie strony nigdy nie są zgłaszane), odcinki bez wież, wieża w dwóch rolach, wieża poboczna wymagana przez uczoną, laboratoria bez miejsca (bez wieży i bez "at"), ta sama rzecz w centrach dwóch regionów, laboratorium w "things" centrum (hubLab: stoi jak wieża; ostrzeżenie mówi, gdzie). Stare zajęcia (classsession) są tu nadal czytane ("at", "stories"."of"), już nie budowane. Więcej i kompletny przykładowy świat: guide-world-map §5d i §11.
  MODEL ŚWIATA (opcjonalny, każdy klucz można pominąć; 2026-12-26, guide-good-world 1.8a): JEDNA miara — znajomość grupy pytań. Od 100 % grupa jest pewna, od 10 do 100 % jest do powtórki, poniżej 10 % już nieznana; znana jest od 10 %. Wieżę zdobywa się na arenie (Strażnik wiedzy ma same zielone kropki) albo sama staje się zdobyta, gdy w jednej chwili znanych jest dość grup (poziomy w "levelsSetup"); odpowiedzi na jej własnej ścieżce, głosy klasy i przewidywania jej nie zdobywają. Zdobyta wieża ostrzega, gdy wszystkie jej grupy są poniżej 30 % albo padłaby w ciągu doby, a pada dopiero, gdy wszystkie są poniżej 10 %. Na każdej wieży stoi jej Strażnik wiedzy; arena działa w każdym rozmiarze: cały świat, region, część regionu, wieża, wieża z fundamentem. Autor niczego do tego nie pisze; pomagają "covers" przy pytaniach i grupy wariantów. Poziom wieży, udział regionu, stopień i następny krok są liczone, nigdy zapisywane. {"settings": {"ranks": {"thresholds": [25, 60, 90], "names": {"pl": ["Nowy", "Odkrywca", "Znawca", "Mistrz"]}, "graceDays": 7, "core": ["@kwasy"]}, "helpers": [{"name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1"}]}} — ranks.thresholds: udziały regionu wg nakładu dla stopni 2–4 (rosnąco, 1–100; domyślnie 25/60/90); ranks.names: cztery nazwy na język en/de/pl (albo jedna lista dla wszystkich; spokojne słowa, bez stopni wojskowych); stopnie widać tylko w Księdze podróży; ranks.graceDays: ile dni trzyma się chwiejący stopień (0–60; domyślnie 7); ranks.core: wieże uznane za rdzeń (do wyliczonych); helpers[]: grupa postaci — name, stories (odcinki), freedBy (jedna z jej historii albo "any"; domyślnie pierwsza). "figures": {"knights": false} wyłącza małe postacie zdobytych wież (domyślnie są; pomiń); figures.defenders jest nadal czytane, nic nie rysuje i już się go nie pisze. Laboratorium (arkusz) stoi na mapie jako ruina, którą uczący się odbudowuje w etapach 0–10, kończąc jego zadania (ukończona część wg "weight" zadań, domyślnie 1, w dziesiątych, w dół; pierwsze ukończone zadanie daje co najmniej etap 1, etap 10 dopiero, gdy wszystko zrobione; wiedza w wieżach, powtórki i zapominanie go nie zmieniają; najwyższy etap zostaje) — autor nic do tego nie pisze. Dla najwyższego stopnia należy do najniższego regionu, który obejmuje wszystkie potrzebne mu wieże, i jest ukończone przy etapie 10. Na arenie, ścieżce i w opowieści nie ma zegara; "time" przy pytaniu mnoży zegar tylko w zawodach na żywo (i punkty).
  Eksport zapisuje trwałe nazwy, a identyfikatory własnych wpisów, rodzajów i dokumentów w widokach, szablonach, powtórkach, przebiegach, zbiorach i formularzach jako "@nazwa" — da się go zaimportować do innej bazy.

Kto czyta: bazę czyta ten, kto czyta jej obszar. W obszarze jawnym (gdy baza jest otwarta: Ustawienia → Kto czyta) każdy, bez konta — cała baza, także odpowiedzi pytań i szkice.
  Pojedynczych wpisów się nie publikuje: to, co ma być publiczne, trafia do osobnej bazy w obszarze jawnym (wpis → Kto widzi → Przenieś; identyfikator zostaje). Moduły stron (powtórka, przebieg, karta wpisu) czytają bazę tak, jak widzi ją czytelnik strony.

"kinds" — rodzaje:
  "name" — nazwa, "label" — wzór etykiety, np. "{givenNames} {surname}", "tells" — pole, które odróżnia imienników,
  "reading" — tekst do czytania: jak uczący się widzi wpis tego rodzaju („Nowy temat” przed pierwszym pytaniem o ten wpis, wyjaśnienie po odpowiedzi) — zapis z polami w klamrach, jak "label",
    np. "{streszczenie}\n\n{opis}\n\n**Wydarzenia**\n{wydarzenia}\n\n*{czas}*"; pierwszy akapit to zapowiedź (krótko; reszta po „Czytaj dalej”);
    pole "markup" zostaje zapisem (pogrubienia, przypisy [@dzielo, s. 12]), "text" — tekstem, "list" sama w linii — punktami (pod pogrubionym śródtytułem zwinięta, aż uczący się ją otworzy),
    "ref" — link z nazwą wpisu, "ref" z "locator" — przypis do źródła z miejscem (z „pokaż w tekście”), data, liczba, wybór — tekstem; pliki i miejsca na mapie się nie pokazują;
    część wzoru do pustej linii, w której wszystkie pola są puste, znika razem ze swoim śródtytułem;
    bez "reading": streszczenie (pole "streszczenie" albo "summary") albo pierwszy akapit tekstu, potem pola z tekstem, daty i miejsca; "reading": "" usuwa wzór
  "builtin" — zmiana wbudowanego rodzaju (person, work, quote — z biblioteki; text, delivery, project — ze skryptorium; question);
    innych wbudowanych treści nie ma: rodzaje pisze właściciel bazy albo importuje gotowy schemat (niżej)
  "fields": [{"key", "label", "type", "multi", "uncertain", "unit", "quantity", "options", "to", "inverse", "symmetric", "locator", "structure", "prerequisite", "part", "tag", "external", "when", "media", "rangeOf", "says"}]
  "structure" (odwołanie) — połączenie w STRUKTURZE (np. wywód artykułu): "up" — ten wpis leży POD tym, na co wskazuje (krok → krok wyżej: „Należy do"); "down" — wskazane wpisy leżą pod nim („Argumenty za");
    widok „Struktura" z krokiem "structure" rysuje z tego drzewo w kolejności miejsc w dziele; takie pole nie czyni wypowiedzi „interpretacją"
  "prerequisite" (odwołanie) — KOLEJNOŚĆ NAUKI: "up" — to, na co wskazuje, trzeba znać WCZEŚNIEJ (pojęcie → „Wymaga": orbital wymaga elektronu i atomu); "down" — to, na co wskazuje, buduje na tym wpisie („Prowadzi do");
    z takich pól (i z pola "needs" pytań) aplikacja liczy poziomy od podstaw: karty szczegółu przychodzą, gdy podstawy są opanowane (widok albo powtórka z „Filtrem znajomości” "rel": "before" — np. gotowa „Najpierw podstawy”; Nauka → Kolejność nauki), z kolejnością "general" nowe karty idą od ogólnych do szczegółowych;
    to coś innego niż "structure" (co pod czym leży); koło (A wymaga B, B wymaga A) nie działa i stoi w „Do zrobienia"
    np. {"key": "wymaga", "label": "Wymaga", "type": "ref", "to": ["@pojecie"], "multi": true, "prerequisite": "up", "inverse": "Na tym budują"}
  "part" (odwołanie) — BLOK Z CZĘŚCIAMI (mapa świata): "up" — wpis jest częścią bloku, na który wskazuje; "down" — blok wskazuje swoje części; nigdy razem z "prerequisite" na tym samym polu (wtedy liczy się tylko jako wymaganie); część należy do jednego bloku; bez takiego pola nie ma bloków — przewodnik „guide-world-map”;
  "tag": "up" (odwołanie) — TAGI (mapa świata, 2026-11-22): to, na co wskazuje pole, to tagi tego wpisu; tagiem jest dowolny wpis (zwykle własnego rodzaju „Tag”), a pola tagu TAGU wskazują jego tagi NADRZĘDNE — sieć z poziomami, w której podtag może należeć do dwóch lub więcej nadrzędnych (nie ścisłe drzewo); wieża nosi tagi swojego wpisu i swojego bloku ("part": "up"); tag nadrzędny pokazuje wszystkie wieże pod sobą na wszystkich poziomach, uczący się wybiera na mapie tag i zawęża podtagiem (rysowany jest tylko ten wycinek); bez kół (import ostrzega, koło zostaje przecięte); najpierw przeczytaj istniejące tagi (MCP get_knowledge_setup, sekcja "tags"); to nie to samo co znaczniki błędów "tags" pytania; przykład: {"key": "nad", "label": "Należy do", "type": "ref", "multi": true, "tag": "up", "to": ["@k/tag"]} — przewodnik „guide-world-map” §5b;
  "external": true (odwołanie) — pole może wskazywać także wpisy i opowieści INNEJ bazy wiedzy ("@@historia:@historia/rewolucja-1688", patrz „INNE ŚWIATY” wyżej) — jako ofertę „W innych światach”; do prawdziwego wymagania w innej bazie służy pole z "prerequisite": "up" (bez "structure"); edytor ma przy nim „Link do innego świata”;
    np. {"key": "swiaty", "label": "W innych światach", "type": "ref", "multi": true, "external": true}
  "when" — pole tylko dla niektórych wartości pola-wyboru tego samego rodzaju: {"field": "typ", "values": ["bitwa", "traktat"]} — JEDEN rodzaj z polem „typ” zamiast osobnego rodzaju dla każdego typu; edytor pokazuje pole tylko przy tych wartościach
  "quantity" (liczba) — jaka wielkość (identyfikator z QUDT, np. "Torque", "Mass"); wtedy wartość wpisuje się w dowolnej jednostce tej wielkości, a zapisuje tak, jak wpisano, razem z SI:
    {"value": 1.5, "unit": "KiloN", "si": 1500} ("unit" — identyfikator jednostki z QUDT: "N", "KiloN", "N-M", "J", "KiloGM", "DEG_C" …; liczba bez jednostki — w jednostce pola);
    np. {"key": "moment", "label": "Moment obrotowy", "type": "number", "unit": "N·m", "quantity": "Torque"}, a we wpisie: "moment": {"value": 12, "unit": "N-M", "si": 12};
    bez "quantity" pole bierze wielkość z jednostki, gdy jest jednoznaczna ("kg" → Mass; "N·m" — moment siły albo energia — trzeba wybrać)
  pytanie z liczbą i wielkością: {"form": "number", "calculator": true, "prompt": "Jaki moment siły…?", "answers": ["12"], "unit": "N·m", "quantity": "Torque", "tolerance": 0.1} — „12 N·m" i „0,012 kN·m" są dobre, „12 J" nie (energia, choć wymiar ten sam)
  wielkości i ich jednostki: Dimensionless (bez wymiaru): —, %; PlaneAngle (kąt): rad, °, obr; Length (długość): m, km, dm, cm, mm, µm, nm, in, ft, mi, ly; Area (pole powierzchni): m², dm², cm², mm², km², ha; Volume (objętość): m³, dm³, cm³, mm³, l, ml, hl; Mass (masa): kg, dag, g, mg, µg, t, lb; Time (czas): s, ms, µs, min, h, d, rok; Frequency (częstotliwość): Hz, kHz, MHz, GHz, 1/s, 1/min; AngularVelocity (prędkość kątowa): rad/s, °/s, obr/s, obr/min; Velocity (prędkość): m/s, cm/s, km/h, km/s, mph, kn; Acceleration (przyspieszenie): m/s², cm/s², g₀; Force (siła): N, mN, kN, MN, kgf, dyn; Momentum (pęd): kg·m/s, N·s; Energy (energia (praca, ciepło)): J, mJ, kJ, MJ, cal, kcal, W·h, kW·h, eV, N·m, mN·m, kN·m; Torque (moment siły): N·m, mN·m, kN·m; Power (moc): W, mW, kW, MW, KM; Pressure (ciśnienie): Pa, hPa, kPa, MPa, bar, mbar, atm, mmHg, psi; ThermodynamicTemperature (temperatura): K, °C, °F; Density (gęstość): kg/m³, g/cm³, g/l, kg/l, g/ml; DynamicViscosity (lepkość dynamiczna): Pa·s, mPa·s, cP; KinematicViscosity (lepkość kinematyczna): m²/s; SpecificEnergy (energia właściwa (entalpia na kilogram)): J/kg, kJ/kg; SpecificHeatCapacity (ciepło właściwe): J/(kg·K); ThermalConductivity (przewodność cieplna): W/(m·K); ElectricCurrent (natężenie prądu): A, mA, µA; ElectricCharge (ładunek elektryczny): C, mA·h, A·h; Voltage (napięcie): V, mV, kV; Resistance (opór elektryczny): Ω, kΩ, MΩ; Capacitance (pojemność elektryczna): F, µF, nF, pF; AmountOfSubstance (liczność materii): mol, mmol; AmountOfSubstanceConcentration (stężenie molowe): mol/m³, mol/l; MolarMass (masa molowa): kg/mol, g/mol; LuminousIntensity (światłość): cd
  "options" (wybór z listy) — [{"value", "label"}]
  "to" (odwołanie) — na jakie rodzaje wskazuje: ["@ref rodzaju z tego dokumentu", "Nazwa rodzaju", "work"]; puste — na dowolne
  "locator": true (odwołanie z miejscem) — każda wartość to {"value": "@dzielo", "locator": "Ps 110"}: psalm to Biblia z biblioteki + miejsce, hasło to leksykon + „s. 23"; miejsca w Piśmie aplikacja czyta (Ps 110 · Łk 1,46-55) i po nich szuka; tekstu Biblii się nie przechowuje
    np. {"key": "miejsce", "label": "Miejsce w Piśmie", "type": "ref", "to": ["work"], "locator": true}, a we wpisie: "miejsce": {"value": "@bt", "locator": "Ps 110,1-7"}
  "blocks" (treść w blokach) — lista bloków: {"type": "paragraph", "text": "zapis"} | {"type": "ordered"|"unordered", "items": [komórka, …]} | {"type": "table", "columns": ["nagłówek", …], "rows": [[komórka, …], …]} | {"type": "details", "summary": "Beweisidee", "text": "zapis"} (do rozwinięcia — zwinięty z nagłówkiem "summary");
    komórka to lista kawałków: {"text": "…"} albo {"ref": "@wpis", "locator": "Łk 1,35"} — prawdziwe odwołanie (do wpisu tej bazy, innej bazy albo źródła biblioteki), z miejscem albo bez
    każdy rodzaj z polem "blocks" jest rodzajem WYPOWIEDZI (np. Komentarz): teza = pierwsze zdanie pierwszego akapitu (najwyżej 200 znaków) — nazwa wpisu i pierwsza strona karty;
    teza zakończona „?” czyni wpis pytaniem — odpowiedzią jest wypowiedź, która się do niego odwołuje; „informacja” (odwołuje się tylko do źródeł biblioteki) albo „interpretacja” (do innej wypowiedzi albo do żadnego źródła) liczy się z odwołań i nie zapisuje się
  gotowe schematy to pliki w repozytorium, importowane jak każdy schemat (Ustawienia → Rodzaje wpisów → „Schemat jako JSON” → Import): templates/cogita/komentarz.json (Komentarz: „O czym” — odwołania z miejscem do dowolnego wpisu, „Treść” — bloki; z szablonami kart „Teza” i „Tabela z treści”),
    templates/cogita/slownik.json (Język, Słowo, Tłumaczenie, Synonimy, Antonimy — z szablonami „Słówka”), templates/cogita/psalterz.json (psalm z miejscem w Piśmie, miejsca brewiarza),
    templates/cogita/komentarz-biblijny.json (Komentarz z argumentami za i zarzutami, Komentarz biblijny do fragmentu Pisma),
    templates/cogita/pytania.json (jeden schemat pytań: wbudowany rodzaj „Pytanie” z jego rodzajami pytań i polami, sposoby dodawania wielu pytań naraz — prawda/fałsz, odpowiedź słowami, fiszki — i widok „Pytania według rodzaju”),
    templates/cogita/podstawy.json (kolejność nauki: „Pojęcie” z polem „Wymaga” — "prerequisite": "up" —, karty „czym jest”, widok „Od podstaw” i sposób dodawania pojęć z tym, czego wymagają; przykład z atomem do zaimportowania jako kurs: templates/cogita/przyklad-atom.json),
    templates/cogita/fakty.json (fakty i źródła — z dowolnego źródła: powieści o prawdziwej osobie, podręcznika, reportażu, wspomnień, nagrania: „Fakt” — jedno twierdzenie o świecie z hasłem, rodzajem, kiedy, gdzie, o kim, okresem, źródłem z miejscem, tym, jak je podaje źródło, oceną po sprawdzeniu (potwierdzone, sporne, uproszczone, nieprawdziwe, fikcja…) i innymi źródłami; „Okres” — epoka albo etap z czasem trwania; karty „Kiedy?”, „Co wiadomo?”, „Czy to się zgadza?”; widoki według okresów, oś czasu, według oceny i rodzaju, od podstaw),
    templates/cogita/zbior.json (zbiór pozycji do rozpoznania i rozróżnienia — prefacje i modlitwy, pieśni, psalmy, artykuły ustawy, utwory, obrazy: „Pozycja” z numerem, oznaczeniem, początkiem, tym, o czym jest, znakami rozpoznawczymi, obrazem albo dźwiękiem, grupą, miejscem w dziełach, pozycjami łatwymi do pomylenia i różnicą, użyciem; „Grupa” — dział z tym, co go wyróżnia; karty „Która to?” po początku albo obrazie, początki ↔ oznaczenia, „Czym się różni?”; widoki według numeru, grup, podobnych i różnic),
    templates/cogita/ksiazka-AI.md (jak przygotować dowolną książkę z KI w dwóch krokach: Biblioteka z całym tekstem, potem menu wyboru — zakres, warstwy, pytania, kolejność nauki, powtórki — i kurs Cogita),
    templates/cogita/wywod.json (opis dzieła: „Krok wywodu” — rola (pytanie, teza, argument, zarzut… albo wątek, część utworu, wydarzenie, etap, opis), miejsce w dziele, treść, ważny fragment, „Należy do” — połączenie w strukturze, także w kilku strukturach naraz, czas opowieści; „Element stały” — pojęcie, postać, miejsce, motyw… w dziele albo ponad dziełami („Ogólnie”); Komentarz — własna uwaga; widoki „Wywód” (drzewo, kolejność tekstu, czas opowieści), „Elementy stałe”; karty ze ścisłym sprawdzaniem: fragmenty ↔ tezy, teza do fragmentu, dzieło tezy, znaczenie elementu; jak przygotować tekst i strukturę dzieła dla KI w dwóch krokach: templates/cogita/wywod-AI.md)
  typy pól: "line" (Wiersz tekstu), "text" (Dłuższy tekst), "markup" (Tekst z przypisami), "blocks" (Treść w blokach (akapity, listy, tabele)), "number" (Liczba z jednostką), "date" (Data (rok, miesiąc albo dzień)), "bool" (Tak / nie / nie wiadomo), "choice" (Wybór z listy), "ref" (Odwołanie), "media" (Obraz, dźwięk, film, dokument), "url" (Adres strony), "list" (Lista w kolejności), "geo" (Miejsce na mapie), "range" (Zakres z kilku odcinków)
  wartość niepewna: {"value": …, "state": "known|approximate|disputed|unknown|na|pending", "source": {"work": "@dzielo", "locator": "s. 23"}, "note": "…"}
  data: "1999", "1999-05", "1999-05-03", "-1000" (przed Chr.); zakres: {"segments": [{"from": 992, "to": 1000}]}

"entities" — wpisy: {"ref", "kinds": ["person", "Postać"], "data": {pole: wartość}}
  wypowiedź — wpis rodzaju z polem "blocks", np. komentarz z templates/cogita/komentarz.json:
    "kinds": ["Komentarz"], "data": {"about": [{"value": "@bt", "locator": "Łk 1,35"}], "content": [{"type": "paragraph", "text": "Duch Święty zstępuje na Maryję jak na Apostołów. Łukasz opisuje oba wydarzenia tymi samymi słowami."}, {"type": "table", "columns": ["Zwiastowanie", "Pięćdziesiątnica"], "rows": [[[{"ref": "@bt", "locator": "Łk 1,35"}], [{"ref": "@bt", "locator": "Dz 1,8"}]]]}]}
    rodzaju „wiedza” ("knowledge") już nie ma — stare takie wpisy stoją w Wiedzy pod „Stare wpisy”
    tematów i perspektyw nie ma — porządek dają własne rodzaje (np. "Tajemnica" z polami "numer" i "czesc" → rodzaj "Część"; "Obszar" z polem "grupa"), a wpisy wskazują na nie polami-odwołaniami (komentarz: "about"; kazanie: pola swojego rodzaju tekstu, np. "tajemnica", "obszar")
    rodzaj tekstu ze skryptorium, z którego korzysta baza, jest tu rodzajem: tekst ma jego pola obok stałych (tytuł, data, plan…) — widoki grupują i macierze ustawiają teksty według nich
    karty z wypowiedzi: szablon z "kinds": ["@rodzaj z polem blocks"] i węzłami "statement.thesis" (teza), "statement.part" ({"n": 2} — drugi kawałek; puste: akapity), "statement.table" ({"table": 1, "left": 1, "right": 2} — pary z kolumn), "statement.subjects" (o czym: wartości pól-odwołań, z miejscem)
    zapis tekstu w akapicie i w polach "markup" (ten sam co w Skryptorium): akapity oddziela pusta linia, "## śródtytuł", **pogrubienie**, *kursywa*, [opis](https://…), ^[przypis], "> cytat", "- punkt"; LISTA NUMEROWANA: jeden punkt w wierszu „1. …”, „2. …”, „3. …”, numerowane po kolei — punkty w osobnych akapitach albo blokach zostają jedną listą, dopóki każdy numer idzie po poprzednim, lista zaczęta od innego numeru pokazuje ten numer („4. …” zaczyna od 4); import ostrzega, gdy lista numerowana zaczyna się od nowa zaraz po innej („1.” w dwóch akapitach czyta się „1. 1.”); kolejne bloki {"type": "ordered"} liczą dalej;
    [[słowo|@wpis]] — link do wpisu (tej bazy, innej bazy albo biblioteki) z tymi słowami; nigdy przypis;
    [@dzielo, s. 23] — źródło: dzieło, cytat, osoba z biblioteki staje się przypisem; ten sam zapis na wypowiedź, wpis czy tekst daje w tekście link „(zob. etykieta)”
    CYTAT — osobny akapit, każda linia od "> "; słowa w cudzysłowie, źródło jako przypis na końcu słów; ostatnia linia od "> — " to podpis (kto mówi) pod cytatem:
      "> „Wszystkie następne lata zostały głęboko naznaczone tym snem.” [@bosco-biografia, s. 5]\n> — Teresio Bosco"
      — pokazany jako wyróżniony blok z podpisem; NIGDY „**Cytat (T. Bosco):** „…”” w zwykłym akapicie (wtedy to zwykły tekst); przypisy zbierają się same pod tekstem — nie pisz ich ręcznie ani listy „Przypisy”
    BLOK DO ROZWINIĘCIA (długi dowód, szczegóły): w zapisie "::: details Beweisidee" w osobnej linii, potem treść (akapity, wzory, listy), na końcu ":::" w osobnej linii — pokazany zwinięty, z tym nagłówkiem; w polu "blocks" także jako blok {"type": "details", "summary": "Beweisidee", "text": "zapis treści"} (zapisuje się jako akapit z tym zapisem)
    TABELE I GRAFIKI (2026-11-16) w każdym zapisie: tabela jako wiersze zaczynające się od „|” (druga linia „|---|” czyni pierwszą nagłówkiem); grafika jako osobny blok w płocie: „```chart Tytuł” (type: bar|hbar|line|stacked|share|scatter, potem tabela: wiersz nagłówka, wiersze wartości; odczyt z przyrządów (2026-12-14): data: off — bez tabeli „Dane”, pointer: off|crosshair — bez podpowiedzi z dokładną wartością, crosshair pokazuje tylko położenie kursora zaokrąglone do 1/5 odstępu kresek; x: 0..50 V [ml] step 5 i y: 0..14 pH step 2 jak w ```plot; linia z liczbami do 400 wierszy, powyżej 24 wierszy bez kropek (markers: on|off); hline: 7 obojętny / vline: 25 punkt równoważnikowy — przerywane linie odniesienia; słupki niepewności z kolumny „±nazwa” albo komórki „3,1 ± 0,2”; band: średnia; min; max — zacieniowany pas; guide-visuals §2), „```plot” (y = sin(x), x: -3..3, point: 1, 2 opis; x: 0..10 czas [s] step 2 — zakres, opis osi z jednostką, kreska co 2; grid: off; data: on|off (tabela „Dane”), pointer: on|off (wartość pod wskaźnikiem) — W PYTANIU (prompt, options) oba domyślnie wyłączone, a wzoru nigdy nie widać (legenda tylko „y”, „f(x)”), żeby zadanie z odczytu nie zdradzało odpowiedzi; na slajdach, w krokach i w wyjaśnieniu po odpowiedzi oba włączone; import ostrzega o punktach poza zakresem i o opisach punktów, które na siebie nachodzą albo są ucięte), „```diagram” (A -> B: opis, A ..> B, direction: right), „```tree” (wcięte wiersze), „```timeline” (1815: co się stało), „```map” (view, area, zoom, layers, pin / dot / circle / region / line — mapa z OpenStreetMap, bez nazw, jeśli ich nie wybrano; guide-visuals §6b), zamknięta „```” — rysowana wszędzie, gdzie tekst się pokazuje, z tabelą danych; szczegóły: przewodnik „guide-visuals”
    KOLOROWY TEKST (2026-11-21) w każdym tekście z zapisem (akapity slajdu w "blocks", pola "markup", wyjaśnienia i podpowiedzi pytań, teksty kroków): [te słowa]{.red} — słowa w nawiasie kwadratowym, za nim kolor jako klasa w klamrach (jak „bracketed span” Pandoca); kolory: red, orange, yellow, green, teal, blue, purple, pink, gray, mark ("mark" — żółty zakreślacz pod tekstem); stała paleta, nigdy wartość hex: każdy kolor ma własny odcień dla jasnego i ciemnego wyglądu, zawsze czytelny na slajdzie; może zawierać inny zapis ([**ważne**]{.blue}, [$x^2$]{.green}) i stać w nim (**[pogrubione czerwone]{.red}**); kilka klas — liczy się pierwsza znana; nieznany kolor pokazuje tekst bez koloru, a podgląd importu ostrzega; w druku (LaTeX) bez koloru; kolorów używaj oszczędnie i z sensem (np. ten sam kolor dla tego samego na wszystkich slajdach), nigdy jako jedynego nośnika znaczenia — słowa też muszą to mówić
  pytanie — JEDEN rodzaj "question"; "form" (rodzaj pytania) mówi, jak się pyta, i od niego zależy, które pola się wypełnia (w światach wiedzy każdą odpowiedź ocenia aplikacja — nie używaj "flash", który uczący się ocenia sam: guide-good-world §1.4):
    "text" — Odpowiedź słowami: Uczący się wpisuje odpowiedź; liczy się podobieństwo — literówka daje część punktów. Dobrych odpowiedzi może być kilka. Pola: "prompt" (pytanie), "answers" (poprawne odpowiedzi, np. ["siedem", "7"])
    "number" — Liczba: Uczący się wpisuje liczbę, może z jednostką; tolerancja mówi, ile wolno się pomylić. Pola: "prompt" (pytanie), "answers" (poprawne odpowiedzi, np. ["12"]), "unit" (jednostka, np. "N·m"), "quantity" (wielkość, np. "Torque"), "tolerance" (tolerancja, np. 0.5), "relative" (tolerancja względna, np. false)
    "date" — Data: Uczący się wpisuje datę — z dokładnością do roku, miesiąca albo dnia. Pola: "prompt" (pytanie), "answers" (poprawne odpowiedzi, np. ["1410-07-15"]), "precision" (dokładność daty, np. "year"), "tolerance" (tolerancja, np. 0)
    "gap" — Luka w tekście: Tekst z zakrytym słowem — w treści [[słowo]] (albo „…” i dobre odpowiedzi niżej); uczący się wpisuje, czego brakuje. Kilka luk: każda osobno; luka z „Do wyboru” jest listą do wybrania (może mieć wzory), bez — polem do wpisania. Pola: "prompt" (tekst z luką), "answers" (poprawne odpowiedzi, np. ["Ojczyzno"]), "choices" (do wyboru w lukach, np. [["Satz 2.1", "Lemma 3.4"], []]), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "one" — Jedna z kilku: Kilka możliwości, dobra jest jedna; kolejność miesza się przy każdym pytaniu. Do każdej możliwości można dopisać zdanie, które uczący się zobaczy po odpowiedzi. Pola: "prompt" (pytanie), "options" (do wyboru, np. ["Pięć", "Siedem", "Dwanaście"]), "correct" (które są dobre, np. [1]), "feedback" (zdanie do każdej możliwości, np. ["Za mało — policz też zbiór pusty.", "", "Tak: 2^3 = 8.", "Za dużo."]), "optionDrawings" (rysunki odpowiedzi (JSON), np. [{"size": [120, 120], "elements": [{"type": "arrow", "x": 20, "y": 100, "x2": 68, "y2": 36}]}, null, …]), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "many" — Kilka z kilku: Kilka możliwości; dobre mogą być wszystkie, niektóre albo żadna. Uczący się zaznacza każdą dobrą albo wybiera „Żadna z tych odpowiedzi” — ten przycisk stoi pod każdym takim pytaniem. Każde zdanie liczy się osobno (dobrze zaznaczone albo dobrze pominięte), wynik to ich średnia; każde jest też osobnym faktem, więc liczy się na każdej karcie, na której stoi. Długa lista z „Ile naraz” — każde zdanie ma swoją kartę. Do każdej możliwości można dopisać zdanie na po odpowiedzi. Pola: "prompt" (pytanie), "options" (do wyboru, np. ["Pięć", "Siedem", "Dwanaście"]), "correct" (które są dobre, np. [1]), "feedback" (zdanie do każdej możliwości, np. ["Za mało — policz też zbiór pusty.", "", "Tak: 2^3 = 8.", "Za dużo."]), "optionDrawings" (rysunki odpowiedzi (JSON), np. [{"size": [120, 120], "elements": [{"type": "arrow", "x": 20, "y": 100, "x2": 68, "y2": 36}]}, null, …]), "show" (ile naraz, np. 4), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "truefalse" — Prawda czy fałsz: Jedno zdanie; uczący się mówi, czy jest prawdziwe. Pola: "prompt" (zdanie), "value" (prawda?, np. true)
    "match" — Połącz w pary: Dwie kolumny (np. rok — wydarzenie); uczący się łączy je w pary. Długa lista pokazuje się po kilka par naraz. Pola: "prompt" (polecenie), "left" (lewa strona, np. ["1410", "1569", "1791"]), "right" (prawa strona, np. ["Bitwa pod Grunwaldem", "Unia lubelska", "Konstytucja 3 maja"]), "leftLabel" (nagłówek lewej strony, np. "Rok"), "rightLabel" (nagłówek prawej strony, np. "Wydarzenie"), "show" (ile naraz, np. 4), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "order" — Ułóż w kolejności: Elementy pomieszane; uczący się układa je po kolei (przeciąga). Z „Podglądem” nad listą widać ułożone razem — jako wzór albo tekst. Pola: "prompt" (polecenie), "items" (w dobrej kolejności, np. ["1s", "2s", "2p", "3s"]), "extra" (kafelki zbędne, np. ["$\\forall a\\in A$", "$P(a)$"]), "preview" (podgląd, np. "math"), "join" (między kafelkami, np. " "), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "build" — Zbuduj z kafelków: Uczący się składa odpowiedź z kafelków (wzór, zaprzeczenie, wyrażenie, linijkę dowodu) i od razu widzi ją złożoną; są kafelki zbędne, może być kilka dobrych kolejności. Pola: "prompt" (polecenie), "items" (w dobrej kolejności, np. ["$\\exists a\\in A$", "$:$", "$\\neg P(a)$"]), "extra" (kafelki zbędne, np. ["$\\forall a\\in A$", "$P(a)$"]), "alternatives" (inne dobre kolejności, np. [["…", "…"]]), "preview" (podgląd, np. "math"), "join" (między kafelkami, np. " "), "tags" (znaczniki błędów, np. ["", "too-literal", ""])
    "lines" — Zaznacz wersy: Uczący się czyta fragment tekstu z Biblioteki (wskazany dziełem i miejscem — tekst nigdy nie jest kopiowany do bazy) i stuka wersy, które odpowiadają na polecenie; częściowo dobrze liczy się częściowo. Pola: "prompt" (polecenie), "passage" (fragment, np. {"work": "@iliada-dmochowski", "locator": "XXII 247-272"}), "lines" (dobre wersy, np. "3-5, 9"), "tags" (znaczniki błędów, np. ["7: myli-narratora"])
    "label" — Przypisz wersy: Uczący się czyta fragment z Biblioteki i każdemu zaznaczonemu wersowi przypisuje rolę (narrator, postać, bóg …); każdy wers liczy się osobno. Pola: "prompt" (polecenie), "passage" (fragment, np. {"work": "@iliada-dmochowski", "locator": "XXII 247-272"}), "roles" (role, np. ["narrator", "Hektor", "Achilles"]), "labels" (wersy i role, np. ["1: Hektor", "3-4: Achilles"]), "tags" (znaczniki błędów, np. ["7: myli-narratora"])
    "span" — Znajdź środek: Uczący się czyta fragment z Biblioteki i zaznacza pierwszy i ostatni wers środka (porównania, epitetu …); częściowe pokrycie liczy się częściowo. Pola: "prompt" (polecenie), "passage" (fragment, np. {"work": "@iliada-dmochowski", "locator": "XXII 247-272"}), "spans" (dobre zakresy, np. "12-15; 30-31"), "tags" (znaczniki błędów, np. ["7: myli-narratora"])
    "flash" — Fiszka (sam oceniasz): Przód i odwrotna strona; uczący się odwraca kartę i sam mówi, czy umiał. Pola: "prompt" (przód fiszki), "back" (odwrotna strona, np. ["Najmniejsza część pierwiastka"])
    "point" — Miejsce na mapie: Uczący się wskazuje punkt na mapie; liczy się, czy trafił w promień. Pola: "prompt" (pytanie), "place" (miejsce, np. {"lat": 53.49, "lon": 20.1}), "radius" (promień (m), np. 20000)
    "code" — Kod (Python): Uczący się pisze funkcję transform(x) w Pythonie; sprawdzają ją widoczne przykłady (wejście → wynik), potem ukryte przypadki porównane z rozwiązaniem wzorcowym. Każdy przypadek ma 2 sekundy. Pola: "prompt" (pytanie), "task" (zadanie, np. "…"), "starter" (początek kodu, np. "def transform(x): …"), "tests" (przykłady, np. [{"input": [3, 1, 2], "output": [1, 2, 3], "note": "rosnąco"}]), "createInput" (dane testowe, np. "def create_input(seed): …"), "reference" (rozwiązanie wzorcowe, np. "def reference(x): …"), "cases" (ile przypadków, np. 5)
    "interactive" — Rysunek do poruszania: Uczący się ustawia rysunek (suwaki, przeciąganie) i sprawdza; dobrze, gdy symulacja osiąga cel. Pola: "prompt" (pytanie), "drawing" (rysunek (JSON), np. "{… JSON rysunku …}"), "goal" (cel (wyrażenie), np. "abs(x - cel) < 0.5"), "solution" (rozwiązanie, np. "v0 = 12"), "goals" (cele po kolei, np. …), "check" (kiedy sprawdzać, np. …)
    wspólne dla każdego: "form" (rodzaj pytania), "prompt" (pytanie), "hints" (podpowiedzi), "explanation" (wyjaśnienie (tekst)), "explain" (wyjaśnienie (wpisy)), "about" (o czym), "needs" (najpierw trzeba znać), "covers" (zawiera (łatwiejsze pytania)), "params" (parametry), "let" (wartości liczone), "require" (warunki losowania), "share" (wspólne części), "fact" (o jaki fakt pyta), "core" (pytanie kluczowe), "use" (gdzie gra), "time" (wartość czasu);
      "about": ["@wpis"] — co pytanie sprawdza: jego wynik liczy się do znajomości tych wpisów, a pytanie czeka, aż opanujesz to, co trzeba znać przed nimi;
      "needs": ["@wpis albo @pytanie"] — co trzeba opanować przed tym pytaniem (pytanie ogólne przed szczegółowym)
      "core": true — pytanie kluczowe tematów z "about" (jedno albo dwa na wieżę: to, co ją niesie); w bazie faktów powtórka pytań kluczowych pyta o nie raz, po nim widać „lukę” (filtr „Luki” na krajobrazie, warunek "rel": "core"), karta nosi znak „kluczowe”, a w panelu tematu stoi na górze; np. {"ref": "@q/becchi-1", "kinds": ["question"], "data": {"form": "one", "prompt": "Gdzie urodził się Jan Bosko?", "options": ["Becchi", "Turyn", "Chieri"], "correct": "Becchi", "about": ["@t/becchi"], "core": true}}
    pary: lewa i prawa strona w tej samej kolejności; długa lista z "show" (2–12) — na karcie tyle par, każda para ma swoją kartę, wracają te, których uczący się jeszcze nie umie
    części (2026-11-01): każde pytanie pyta o części, a każda część jest faktem liczonym osobno — para (match), zdanie (many: dobrze zaznaczone albo dobrze pominięte, wynik to średnia; z "show" każde zdanie ma swoją kartę), słowo w luce (gap z kilkoma lukami); pytanie bez części (text, number, date, one, truefalse, flash, order…) ma jedną część tylko z "fact" (nazwa faktu; "#strona" = ta strona wpisu z "about", ten sam fakt co karta szablonu z "asks"); "share" (nazwa) sprawia, że pytania z tą samą nazwą dzielą te same części — jedna odpowiedź liczy się dla każdej karty, która o nią pyta; "truefalse" z "share" to zdanie, to samo co w "many" z tym samym "share"
    "many" (2026-12-26): "correct" wymienia wszystkie dobre możliwości — mogą to być wszystkie, niektóre albo żadna; gdy żadna, pisz "correct": [] (brak "correct" = pytanie niedokończone, bez karty). Uczący się odpowiada wtedy przyciskiem „Żadna z tych odpowiedzi”, który stoi pod każdym pytaniem "many" — nie dopisuj go do "options". Z "show" na karcie może nie być żadnego dobrego zdania. Także wtedy każda możliwość ma swoje "feedback".
    np. {"ref": "@q-lata", "kinds": ["question"], "data": {"form": "match", "prompt": "Połącz rok z wydarzeniem", "left": ["1410", "1569", "1791", "1918"], "right": ["Bitwa pod Grunwaldem", "Unia lubelska", "Konstytucja 3 maja", "Odzyskanie niepodległości"], "leftLabel": "Rok", "rightLabel": "Wydarzenie", "show": 3}}
    np. {"ref": "@q-atom", "kinds": ["question"], "data": {"form": "one", "prompt": "Co jest w jądrze atomu?", "options": ["Elektrony", "Protony i neutrony", "Tylko neutrony"], "correct": [1], "about": ["@atom"]}}
    np. {"ref": "@q-orbital", "kinds": ["question"], "data": {"form": "truefalse", "prompt": "Na jednym orbitalu mogą być najwyżej dwa elektrony.", "value": true, "about": ["@orbital"], "needs": ["@q-atom"]}}
    "gap" — w treści [[słowo]] to luka (uczący się widzi „…”), a bez "answers" dobrą odpowiedzią jest to słowo; kilka luk — każda osobno (wynik: część dobrych luk);
      "choices" — do każdej luki po kolei lista ZŁYCH możliwości: luka z listą jest do wybrania (dobre słowo dochodzi samo, mogą być wzory), z pustą [] — do wpisania
    WZORY: $…$ w zdaniu, $$…$$ osobno — w pytaniu, możliwościach, parach, elementach, kafelkach, podpowiedziach, wyjaśnieniu; \$ to zwykły dolar; wpisywanie odpowiedzi nigdy nie wymaga LaTeX-a
    ZAŁAMANIA WIERSZY (2026-12-03): w polach pytania — "prompt", "options", "left", "right", "items", "extra", "feedback", "explanation", "hints" — pojedyncze \n to nowa linia (ten sam akapit), pusta linia (\n\n) to nowy akapit; obok $$…$$ nic nie trzeba (wzór i tak stoi we własnej linii, \n przed nim i po nim nie robi pustej linii); pytanie z kilkoma liniami stoi wyrównane do lewej, wzory osobno pozostają na środku; listy ("options", "left", "right", "items", "extra") podawaj jako tablice — w zwykłym tekście każda linia to osobny element
    "hints" — podpowiedzi przed odpowiedzią (1–3, od łagodnej do konkretnej): każda odsłonięta obniża najwyższy wynik tej odpowiedzi o 0,25 (jedna — najwyżej 0,75);
    "explanation" — wyjaśnienie (zapis, 2–4 zdania, wzory, źródła [@dzieło, s. 12]) zaraz po odpowiedzi, rozwinięte; "explain" — wpisy po nim, zwinięte;
      slajdy opowieści na początku "explain" (wpisy rodzaju z polem „Treść w blokach”, które pokazuje krok "show" przebiegu) stoją po odpowiedzi PIERWSZE, narysowane jak w odtwarzaczu (tytuł, tekst, cytaty z „> — Autor”, wzory, przypisy), zwinięte; pod rozwiniętym: „Zobacz w opowieści” (podgląd opowieści na tym slajdzie: niczego nie zapisuje; najpierw opowieść już zaczęta, potem głębsza przed przeglądem, z drabiną zagłębień „Etap 1 › Sen dziewięciolatka”) i „Pytania do tego slajdu (N)” z „Ćwicz”; pytania o tych samych początkowych slajdach to jedno pole mapy „Pytania” obok „Opowieści”; "explain" wskazujące JEDNOSTKĘ opowieści („Część opowieści”, gdy pytanie obejmuje całą opowieść, np. oś czasu) — pole „Cała opowieść” tej opowieści, a „Zobacz w opowieści” otwiera ją od początku; [@klucz] cytowania nie wpisuj w "prompt" (import ostrzega) — źródło należy do "explanation";
    "feedback" (one, many) — po jednym zdaniu do każdej możliwości, w kolejności "options" ("" — bez zdania): po odpowiedzi stoi pod wybraną i pod dobrymi
    "build" — kafelki dobrej odpowiedzi po kolei w "items", zbędne w "extra", inne dobre kolejności w "alternatives" (lista list), "preview": "math" (całość jako jeden wzór; kafelek $…$ wchodzi bez dolarów) albo "text", "join" — co stoi między kafelkami (domyślnie spacja);
      np. {"form": "build", "prompt": "Bilden Sie die Negation von $\\forall a\\in A: P(a)$.", "items": ["$\\exists a\\in A$", "$:$", "$\\neg P(a)$"], "extra": ["$\\forall a\\in A$", "$P(a)$"], "preview": "math"}
      "order" z "preview" pokazuje nad listą ułożone razem (jak "build"); "extra" przy "order" nic nie zmienia — zmiana "form" na "build" je włącza
    LEKTURA FRAGMENTU (2026-11-22) — "lines", "label", "span": uczący się czyta fragment tekstu z Biblioteki — pytanie podaje tylko dzieło i miejsce, "passage": {"work": "<id, klucz albo @trwała nazwa dzieła>", "locator": "<miejsce tak, jak liczy je dzieło, np. XXII 247-272>"}; sam tekst NIGDY nie trafia do bazy (aplikacja otwiera go z biblioteki, którą baza ma jako źródło, albo z dowolnej otwartej biblioteki; gdy żadna nie jest dostępna, karta to mówi i pozwala pominąć). Wersy liczone są 1, 2, 3 … w obrębie fragmentu (każdy blok dzielony na końcach wierszy — jeden wers na wiersz); w edytorze pytania można rozwinąć fragment z numerami.
      "lines" — "lines": dobre wersy, np. "3-5, 9"; częściowo = (dobrze zaznaczone − źle zaznaczone) / dobre wersy; np. {"form": "lines", "prompt": "Zaznacz wersy, w których Achilles odmawia umowy.", "passage": {"work": "@iliada-dmochowski", "locator": "XXII 247-272"}, "lines": "14-18"}
      "label" — "roles": role do wyboru (co najmniej dwie), "labels": jeden wiersz na zaznaczony wers lub zakres, "3-4: Achilles" (albo {"lines": "3-4", "role": "Achilles"}); każdy zaznaczony wers liczy się osobno;
      "span" — "spans": zakresy, które liczą się jako znalezione, "12-15; 30-31"; uczący się stuka pierwszy i ostatni wers, częściowo = pokrycie (wspólne wersy / wszystkie wersy);
      "tags" przy tych trzech: jeden wiersz na zakres wersów, "7: myli-narratora" — źle zaznaczony lub pominięty wers (lines), źle przypisany wers (label), zaznaczony zakres, który go dotyka (span) niesie znacznik, dla "wrong:<tag>";
      na lekcji klasa głosuje nad fragmentem, a ekran pokazuje mapę cieplną: ile osób zaznaczyło każdy wers, nigdy kto;
      SŁOWNICZEK — rodzaj, którego pola mają "glossary": "word" (słowo), "forms" (inne formy: lista albo po jednej w wierszu / po przecinku), "meaning" (objaśnienie) i opcjonalnie "work" (pole-odwołanie: tylko w tym dziele), czyni swoje wpisy słowniczkiem: w każdym fragmencie te słowa są podkreślone, a stuknięcie pokazuje znaczenie; np. rodzaj {"ref": "@k/slowko", "name": "Słówko", "fields": [{"key": "slowo", "type": "line", "glossary": "word"}, {"key": "formy", "type": "list", "glossary": "forms"}, {"key": "znaczenie", "type": "text", "glossary": "meaning"}]}
  MAPY (2026-12-06, OpenStreetMap przez OpenFreeMap): "map" przy KAŻDYM pytaniu — przy "form": "point" (z "place" {"lat", "lon"} i "radius" w metrach) to mapa, na której się odpowiada, przy każdej innej formie pokazana pod pytaniem („Co to za miejsce?” z "one"/"text"). "map" to tekst w języku bloku ```map (guide-visuals §6b) albo obiekt: {"view": {"center": [lat, lon], "zoom": 0–20} | {"bounds": [[południe, zachód], [północ, wschód]]} (widok na początku), "area": [[południe, zachód], [północ, wschód]] (dokąd można przesunąć mapę), "zoom": [min, max] albo jedna liczba (stały), "layers": ["water", "relief", "land", "borders", "roads", "railways", "buildings", "places", "waterNames", "roadNames", "poi"] ("names" = cztery warstwy nazw; bez "layers": wszystko OPRÓCZ nazw — mapa nigdy sama nie nazywa miejsca), "style": "plain" | "color", "shapes": [{"pin" | "dot": [lat, lon], "label"}, {"circle": [lat, lon], "r": metry, "label"}, {"region": [[lat, lon], …≥3], "label"}, {"line": [[lat, lon], …≥2], "label"}], "title", "source"}; współrzędne w stopniach, najpierw szerokość, kropka dziesiętna. Przy "point" nigdy nie umieszczaj odpowiedzi na mapie (żadnej pinezki, żadnych zdradzających nazw); po odpowiedzi aplikacja pokazuje właściwe koło. Pytanie "point" bez "map" otwiera się nad Polską bez nazw. Import ostrzega przy każdym błędnym kluczu, współrzędnej lub warstwie.
    RYSUNKI W PYTANIACH (2026-12-10) — "drawing" przy KAŻDEJ formie oprócz "interactive" (tam rysunek jest samą odpowiedzią): ten sam JSON co rysunek kroku „show” (size, alt, vars, let, sim, controls, rules, elements — obiekt albo jego tekst JSON; guide-visuals §9a/9b), rysowany NAD treścią pytania na każdej karcie, która je zadaje (ścieżka, sprawdzenie, powtórka, zdobywanie, „Sprawdź, ile umiesz”, zawody i lekcje), dopasowany do telefonu (najwyżej 45 % wysokości ekranu, nigdy szerszy niż odpowiedzi), z przyciskiem pełnego ekranu. Na to, co słowa opisują źle: strzałki, kierunki i kąty, obwód, dźwignia, bieg promieni (wykresy funkcji: ```plot w treści). Domyślnie nieruchomy; "vars" i "controls" są dozwolone — suwak, którym uczący się próbuje — ale NIC w rysunku nie jest oceniane: odpowiada się w formie pytania. Nigdy nie wpisuj pytanej wartości jako tekstu rysunku.
      Z "params": rysunek czyta parametry i wartości "let" pytania PO NAZWIE — każda liczba jest wartością rysunku (w wyrażeniach "=…": "x2": "=30 + 16*F*cos(rad(a))"), a każdy tekst rysunku może mieć wstawki jak teksty pytania ("text": "F = {F} N"); nazwa, którą rysunek określa sam (vars, let), wygrywa. Tak wygenerowane pytanie rysuje własne liczby: długości strzałek, kąty.
      "optionDrawings" (one, many) — jeden rysunek na odpowiedź, w kolejności "options" (null tam, gdzie go nie ma): ten sam JSON, pokazany NIERUCHOMO w odpowiedzi (bez sterowania, bez ruchu), po dwie odpowiedzi w wierszu (2 × 2 na telefonie); rysunki idą za przetasowanymi odpowiedziami. Odpowiedź zachowuje tekst — krótki podpis; to on trafia do odpowiedzi i statystyk.
      Import sprawdza każdy rysunek jak rysunek slajdu (teksty na sobie, poza krawędzią albo polem wykresu, za małe na telefonie, nazwy wbudowane, za dużo sterowania obok pytania na telefonie) i OSTRZEGA, gdy rysunek pokazuje pytaną wartość jako tekst: przy "number" oczekiwaną liczbę (w jej tolerancji albo w pokazanych cyfrach), chyba że podaje ją sama treść; przy "one"/"many" tekst poprawnej odpowiedzi (chyba że na rysunku stoją wszystkie odpowiedzi); przy "text"/"gap" przyjmowaną odpowiedź. Z "params" sprawdzanych jest kilka wylosowanych wersji. check_drawing układa rysunek pytania: {"question": <"data" pytania>} — albo {"question": …, "option": 2} dla rysunku drugiej odpowiedzi.
      Przykład — rysunek nad pytaniem liczbowym:
        {"ref": "@fiz/q/wypadkowa-rysunek", "kinds": ["question"], "data": {"form": "number", "calculator": "basic", "prompt": "Na punkt działają dwie siły jak na rysunku: F₁ = 3 N w prawo i F₂ = 4 N w górę. Ile wynosi siła wypadkowa?", "answers": ["5"], "unit": "N", "tolerance": 0.05, "drawing": {"size": [240, 180], "alt": "Dwie strzałki z jednego punktu: F₁ w prawo, F₂ w górę.", "elements": [{"type": "arrow", "x": 40, "y": 150, "x2": 130, "y2": 150, "head": 9, "stroke": "accent", "width": 3}, {"type": "arrow", "x": 40, "y": 150, "x2": 40, "y2": 30, "head": 9, "stroke": "ok", "width": 3}, {"type": "line", "x": 130, "y": 150, "x2": 130, "y2": 30, "stroke": "muted", "width": 1}, {"type": "line", "x": 40, "y": 30, "x2": 130, "y2": 30, "stroke": "muted", "width": 1}, {"type": "circle", "x": 40, "y": 150, "r": 4, "fill": "ink"}, {"type": "text", "x": 85, "y": 168, "text": "F₁ = 3 N", "size": 14}, {"type": "text", "x": 48, "y": 90, "text": "F₂ = 4 N", "size": 14, "anchor": "start"}]}}}
      Przykład — rysunek rysuje wylosowane wartości (params, let):
        {"ref": "@fiz/q/skladowa-x", "kinds": ["question"], "data": {"form": "number", "calculator": true, "prompt": "Siła F = {F} N działa pod kątem α = {a}° do osi x (rysunek). Ile wynosi jej składowa x? Zaokrąglij do 0,1 N.", "params": [{"name": "F", "random": [4, 9]}, {"name": "a", "random": [20, 70], "step": 5}], "let": [{"name": "fx", "value": "F*cos(rad(a))"}], "answers": ["{fx}"], "tolerance": 0.05, "unit": "N", "drawing": {"size": [260, 200], "alt": "Strzałka siły F pod kątem α do osi x.", "elements": [{"type": "line", "x": 30, "y": 170, "x2": 250, "y2": 170, "stroke": "muted", "width": 1}, {"type": "text", "x": 244, "y": 186, "text": "x", "size": 14}, {"type": "arrow", "x": 30, "y": 170, "x2": "=30 + 16*F*cos(rad(a))", "y2": "=170 - 16*F*sin(rad(a))", "head": 9, "stroke": "accent", "width": 3}, {"type": "text", "x": "=38 + 16*F*cos(rad(a))", "y": "=160 - 16*F*sin(rad(a))", "text": "F = {F} N", "size": 14, "anchor": "start"}, {"type": "text", "x": 80, "y": 186, "text": "α = {a}°", "size": 14, "anchor": "start"}]}}}
      Przykład — cztery strzałki do wyboru (optionDrawings):
        {"ref": "@fiz/q/wypadkowa-wybierz", "kinds": ["question"], "data": {"form": "one", "prompt": "F₁ = 3 N działa w prawo, F₂ = 4 N w górę. Która strzałka przedstawia siłę wypadkową?", "options": ["5 N, w prawo i w górę", "7 N, w prawo i w górę", "5 N, w prawo i w dół", "7 N, w prawo i w dół"], "correct": [0], "feedback": ["", "Długości sił nie dodają się wprost: √(3² + 4²) = 5.", "F₂ działa w górę — wypadkowa też idzie w górę.", "Ani długość, ani kierunek: √(3² + 4²) = 5, a F₂ działa w górę."], "optionDrawings": [{"size": [120, 120], "alt": "Strzałka 5 N w prawo i w górę", "elements": [{"type": "arrow", "x": 20, "y": 100, "x2": 68, "y2": 36, "head": 8, "stroke": "accent", "width": 3}]}, {"size": [120, 120], "alt": "Strzałka 7 N w prawo i w górę", "elements": [{"type": "arrow", "x": 15, "y": 105, "x2": 82, "y2": 15, "head": 8, "stroke": "accent", "width": 3}]}, {"size": [120, 120], "alt": "Strzałka 5 N w prawo i w dół", "elements": [{"type": "arrow", "x": 20, "y": 20, "x2": 68, "y2": 84, "head": 8, "stroke": "accent", "width": 3}]}, {"size": [120, 120], "alt": "Strzałka 7 N w prawo i w dół", "elements": [{"type": "arrow", "x": 15, "y": 15, "x2": 82, "y2": 105, "head": 8, "stroke": "accent", "width": 3}]}]}}
    PEŁNE PYTANIE INTERAKTYWNE, gotowe do importu tak, jak stoi — przeciągnij grot wektora wypadkowego: obie siły są losowane przy każdej próbie (wartości z "random", nie do ustawienia — nie ustawia ich żadne sterowanie ani przeciąganie), uczący się przeciąga grot (kółko z "drag" ustawia rx i ry; odczyty pokazują ich wartości), "goal" porównuje z wylosowanymi siłami, "solution" to rachunek z nimi (pokazany po złej odpowiedzi; import liczy go do końca i ostrzega, gdy nie trafia w cel), "check": "submit" — przy przeciąganiu nic nie zdradza celu:
      {"format": "recreatio.cogita.course", "version": 1, "name": "Rysunki w pytaniach (2026-12-10)", "entities": [{"ref": "@fiz/q/wypadkowa-przeciagnij", "kinds": ["question"], "data": {"form": "interactive", "prompt": "Przeciągnij grot czerwonej strzałki tak, żeby pokazywała wypadkową R = F₁ + F₂.", "drawing": {"size": [320, 300], "alt": "Dwie siły F₁ i F₂ z początku układu i czerwona strzałka R do ustawienia.", "vars": [{"name": "ax", "value": 3, "min": 1, "max": 4, "step": 1, "random": [1, 4]}, {"name": "ay", "value": 1, "min": 0, "max": 2, "step": 1, "random": [0, 2]}, {"name": "bx", "value": 1, "min": 0, "max": 2, "step": 1, "random": [0, 2]}, {"name": "by", "value": 3, "min": 1, "max": 3, "step": 1, "random": [1, 3]}, {"name": "rx", "value": 1, "min": 0, "max": 6, "step": 0.5, "unit": "N", "label": "Rₓ"}, {"name": "ry", "value": 1, "min": 0, "max": 6, "step": 0.5, "unit": "N", "label": "R_y"}], "controls": [{"type": "readout", "var": "rx"}, {"type": "readout", "var": "ry"}], "elements": [{"type": "frame", "x": 44, "y": 12, "w": 260, "h": 240, "view": [0, 0, 6.5, 6], "axes": {"x": "x [N]", "y": "y [N]"}, "children": [{"type": "arrow", "x": 0, "y": 0, "x2": "=ax", "y2": "=ay", "head": 9, "stroke": "accent", "width": 3}, {"type": "arrow", "x": 0, "y": 0, "x2": "=bx", "y2": "=by", "head": 9, "stroke": "ok", "width": 3}, {"type": "arrow", "x": 0, "y": 0, "x2": "=rx", "y2": "=ry", "head": 9, "stroke": "danger", "width": 3}, {"type": "circle", "x": "=rx", "y": "=ry", "r": 0.22, "fill": "danger", "drag": {"x": "rx", "y": "ry", "label": "Grot wypadkowej R"}}]}, {"type": "text", "x": 120, "y": 284, "text": "F₁ niebieska, F₂ zielona, R czerwona", "size": 13}]}, "goal": "abs(rx - (ax + bx)) < 0.3 && abs(ry - (ay + by)) < 0.3", "solution": "rx = ax + bx; ry = ay + by", "check": "submit"}}]}
    ZADANIA NA SCENIE (2026-12-18) — pytanie "interactive" może mieć klucz "sceneTask" (dodatkowy; bez niego ocena jak dawniej). Rysunek w "drawing" jest sceną: świat z częściami, połączeniami i miejscami, których zachowanie pochodzi z zestawów ("world": {"kits": ["electronics"], …}; opis: format "page", moduł "Animacja"; zestawy, obliczenia i całe przykłady: guide-kits; siedemnaście form: guide-visuals §10). Ocena po obliczonym STANIE sceny, nie po pikselach — zalicza się każde poprawne rozwiązanie. Grupa pytania jest grupą dowodu jak zawsze. Rodzaje, po jednym przykładzie:
      { "sceneTask": { "kind": "point", "answer": "nukleoid" } }   — stuka część; "answer" to id części albo lista (każde z nich jest dobre)
      { "sceneTask": { "kind": "error", "answer": ["w3", "w4"] } }   — stuka błędną część; te same klucze
      { "sceneTask": { "kind": "label", "cards": { "c_nukleoid": "k_nukleoid", "c_wicz": "k_wicz" } } }   — kładzie karty ("cards" świata) na puste pola ("callouts" z "blank": true); pole → karta albo lista kart
      { "sceneTask": { "kind": "order", "order": ["rubp", "pga", "bpg", "g3p", "ru5p"], "cyclic": true } }   — układa elementy w "ring", "layers" albo "grid" (przeciąga; "can": {"drag": true}); "orders" — inne dobre kolejności, "of" — tylko te elementy się liczą, "cyclic" — pierścień, liczy się obrót
      { "sceneTask": { "kind": "connect", "goal": "abs(abs(a1.reading) - abs(r2.through)) < 0.0001 && abs(r2.through) > 0.05", "solved": { "remove": ["w4"], "connect": [{ "kind": "przewod", "a": "r2.b", "b": "a1.a" }, { "kind": "przewod", "a": "a1.b", "b": "bat.minus" }] }, "explain": "@obwod" } }   — rysuje i usuwa połączenia; "goal" to wyrażenie na wartościach jądra (zalicza każdy poprawny obwód; pisz abs(…), gdzie miernik można odwrócić) i/albo "edges": [{"a","b","sort","sign","kind"}] — dodane połączenia mają być dokładnie takie
      { "sceneTask": { "kind": "build", "run": 6, "after": 1, "goal": "between(period(led1.i), 0.8, 1.2) && !happened(any(things, damaged))", "solved": { "add": [{ "id": "r1", "kind": "resistor", "set": { "R": 18000 }, "place": "s1" }], "connect": [["r1.b", "led1.anode"]], "put": { "k1": "n1" }, "write": { "n2.date": "25 grudnia" }, "set": { "r2.R": 33000 }, "act": [{ "name": "pour", "a": "acid", "b": "base", "value": 30, "t": 1 }] } } }   — uczący się może wszystko, na co pozwala scena: brać części z pudełka, łączyć, kłaść karty na miejsca, wpisywać w pola, przelewać, ustawiać wartości. Potem scena biegnie od początku przez "run" sekund symulacji (to, co patrzy wstecz — period, max, happened — liczy się od "after"); dobrze znaczy: "goal" jest spełnione ORAZ każde miejsce, pole, część i połączenie z własnym warunkiem ("accept", "check", "wanted", "order") jest dobre. Bez "goal" decydują same elementy. Uczący się widzi przy każdym elemencie: dobrze, źle albo jeszcze nie.
    "run" i "after" także przy innych rodzajach (połączony obwód oceniany po 2 s).
    Każde zadanie przyjmuje "solved" (słowa powyżej; także {"connect": [{"kind","a","b"}], "remove": [id…], "order": [id…]}) (jak autor buduje rozwiązanie — do wyjaśnienia i do sprawdzenia, że rozwiązanie autora przechodzi własną ocenę) i "explain": "@nazwa" (nazwana grafika bazy do wyjaśnienia; te same id co w scenie pytania). Po odpowiedzi scena pokazuje stan z rozwiązaniem, a jeśli uczący się coś zbudował, ułożył albo podpisał, jego wersję obok poprawnej, z zaznaczonymi różnicami. "drawing" pytania to sama scena albo "@nazwa" grafiki bazy. check_drawing i check_import uruchamiają scenę ("run": sekundy) i mówią, co zmierzono, jakie stany się zaczęły i skończyły, wynik każdego elementu oraz czy "solved" osiąga cel, a nietknięta scena nie.
    CEL W WIERSZACH, JEDEN STÓŁ, TEKSTY (2026-12-21) — "goal" może być listą, której wszystkie wiersze muszą być spełnione: "goal": [{"when": "between(period(led1.i), 0.8, 1.2)", "label": "miga mniej więcej raz na sekundę"}, {"when": "!happened(any(things, damaged))", "label": "nic się nie pali"}]; podczas budowania każdy wiersz stoi przy stole z ✓, ✗ albo „mierzę…” — daj każdemu "label". "world": {"bench": "migacz"} nazywa stół: sceny jednego arkusza o tej samej nazwie idą dalej od tego, co uczący się już zbudował. TEKST JAKO OBIEKT: zestaw z "kind": "text" ("categories", "linkKinds", "ruleLayers", "structures", "readouts") i "world": {"kits": ["@kurs/tekst"], "texts": [{"id": "lk", "work": "<dzieło w Bibliotece>", "loc": "Łk 4,16-30"}], "segments", "structures", "offer"}; uczący się koloruje, łączy i układa słowa, cel czyta segments(), links(), words(), warstwy reguł i budowle, "solved": {"text": {"segments", "links", "builds", "layers"}}. Odcinek to adres ({"text", "loc", "words": [pierwsze, ostatnie]}), numery słów podaje read_text z words = true. Wszystkie klucze i cały przykład: guide-kits, rozdziały 6 i 11.
    "time" — ile czasu zajmuje pytanie (każda forma; liczba 0,2–10). 1 to zwykłe pytanie: kto widzi je pierwszy raz, rozumie je i odpowiada w około 30 sekund; dłuższe dostaje wielokrotność (45 sekund: 1.5, dwie minuty: 4). Pisz ją przy KAŻDYM pytaniu, także gdy wynosi 1 (bez klucza pytanie liczy się jako 1): z niej, a nie z liczby pytań, liczy się wielkość wieży (guide-good-world 1.3, 1.4). W zawodach (na żywo i wyścig) każdy zegar tego pytania jest przez nią mnożony — czas na pytanie, czas pozostały po pierwszej odpowiedzi i okno premii za szybkość; np. 0,5 dla szybkiego prawda/fałsz, 2 dla obliczenia, 3 dla długiej odpowiedzi słowami. Mnożone są przez nią także punkty za dobrą odpowiedź (zob. "difficulty"). Poza 0,2–10 wartość jest przycinana (z ostrzeżeniem); nie liczba — pomijana (z ostrzeżeniem).
    "difficulty" — jak trudno znaleźć odpowiedź (każda forma): liczba 0,2–10, 1 = zwykłe pytanie (także bez klucza). Pisz ją przy KAŻDYM pytaniu, tak jak "time". Łatwiejsze niż zwykłe: poniżej 1 (np. 0.7), trudniejsze: powyżej 1 (np. 1.3, 1.8, 2.5) — dowolna liczba dziesiętna, żeby dało się pytania dokładnie rozróżnić. Dobra odpowiedź jest warta zwykłe punkty × "difficulty" × "time" ("time" mówi, ile to pracy): "difficulty": 1.5 z "time": 2 daje 1000 × 1,5 × 2 = 3000 punktów — w zawodach, sesjach na żywo i przygotowanych: punkty za dobrą odpowiedź i premia za szybkość, w nagrodach: punkty za dobrą albo częściowo dobrą odpowiedź. Pytaniu, które wymaga kilku kroków myślenia, daj wyższe "difficulty", a takiemu, w którym jest dużo pisania albo liczenia — wyższe "time". Wiedza, powtórki i zdobywanie wież tego nie liczą. Poza 0,2–10 wartość jest przycinana (z ostrzeżeniem); nie liczba — także słowo, np. "hard" — pomijana (z ostrzeżeniem).
    "covers": ["@pytanie", …] (2026-12-24) — ŁATWIEJSZE pytania, które dobra odpowiedź na to pytanie już zawiera: kto dobrze odpowie na „Jak Józef jest spokrewniony z Abrahamem?”, tego nie trzeba już pytać „Kto jest ojcem Izaaka?”. Wpisuj tylko wtedy, gdy dobra odpowiedź jest niemożliwa bez znajomości drugiego pytania — nigdy dlatego, że wieże od siebie zależą (to mówią "needs" i wymagania wież), i nigdy dla pytania tylko podobnego. Dwa pytania z tym samym "fact" już liczą się jako jedno — nie potrzebują "covers". Dobra odpowiedź liczy się wtedy także dla zawartych pytań, również przez kilka kroków (A zawiera B, B zawiera C → A zawiera C; koła są przecinane); uchodzą za znane, ale wracają do powtórki wcześniej niż pytania naprawdę odpowiedziane. Zła odpowiedź liczy się tylko dla własnego pytania. Bez "covers" odpowiedź liczy się tylko dla własnego pytania — nic nie jest zgadywane z kolejności wież. Celem mogą być tylko pytania; import ostrzega przed celem, który nie jest pytaniem, pytaniem, które wskazuje samo siebie, i kołami (A → B → A).
    "calculator" (2026-12-22) — czy podczas odpowiadania jest kalkulator: true (jest; jego klawisze przychodzą z dalszego poziomu, a jeśli nigdzie nie są podane — zestaw klawiszy "school"), false (nie ma), nazwa zestawu klawiszy ("basic", "school", "science" albo własny zestaw rodzaju calculator: {"ref": "@course/keys", "kind": "calculator", "name": "…", "keys": ["sq", "sqrt", "pct"], "constants": [{"name": "g", "value": 9.81, "unit": "m/s²"}], "angle": "deg"}) lub {"keys": […], "also": […], "constants": […]}. Ten sam klucz stoi przy zadaniu, laboratorium, arkuszu i w ustawieniach bazy; liczy się to, co zapisane, a wygrywa najbliższe (pytanie → zadanie → laboratorium → arkusz → baza). Gdzie nigdzie nic nie zapisano, pytanie, które prosi o liczbę (forma "number" albo luka, której odpowiedzią jest liczba, a nie wybór), ma kalkulator z klawiszami school; każde inne go nie ma. Zestawy klawiszy: basic = sq, sqrt; school = sq, pow, sqrt, pct, pi, sin, cos, tan, log (stopnie); science = wszystkie dwadzieścia (do tego cbrt, root, e, asin, acos, atan, ln, exp, abs, fact, binom); oryginał trafia do bazy przez {"take": "school"} w "kits". Import ostrzega przed klawiszami, których nie ma żaden kalkulator, przed zestawem, którego nie ma, i przed klawiszami potrzebnymi w "solution" albo "let", których kalkulatorowi brakuje, a raz radzi, gdy pytania proszące o liczbę nie mówią, czy wolno użyć kalkulatora (wtedy go mają). Pisz "calculator" przy każdym pytaniu, które prosi o liczbę. Klucze i przykłady: guide-kits 13.8.
    "code" — "tests": widoczne przykłady [{"input": …, "output": …, "note": "…"}] (wartości JSON albo tekst JSON), sprawdzane przed ukrytymi przypadkami z "createInput"/"reference"; każdy przypadek ma 2 s; wynik: część zdanych
    GENERATOR — PARAMETRY (każdy rodzaj; zadanie losowane od nowa przy każdym pokazaniu karty; ten sam mechanizm ma szablon w węźle "generate"):
      "params" — losowane po kolei: {"name": "a", "random": [20, 99], "step": 1} (liczba z przedziału; całe granice — krok 1) · {"name": "f", "values": ["sin", "cos"]} (jedna z listy; element może być listą)
        · {"name": "kation", "entry": {"kind": "@rodzaj", "where": "it.ladunek > 0"}} — jeden wpis z bazy · {"name": "zd", "entries": {"kind": "@rodzaj", "count": 4}} — kilka RÓŻNYCH (bez "count": wszystkie pasujące, w ich kolejności);
        "where" — wyrażenie z "it" (kandydat), może czytać wcześniejsze parametry (anion pasujący do kationu); "rule" — reguła jak w zbiorach ({"op": "and", "items": [{"field": "data", "cmp": "filled"}]}); wpis wylosowany już w tym zadaniu nie wraca ("repeat": true — może);
        wylosowany wpis to rekord: kation.label, kation.id, kation.kind i każde pole po kluczu — liczba (z wielkością: pole_si w SI, pole_unit), tekst, wybór (pole_label — nazwa), tak/nie jako 1/0, data jako liczba rrrrmmdd do porównań (pole_text — słowami), odwołanie jako rekord jeden krok dalej (zd[0].okres.label)
      "let": [{"name": "n", "value": "lcm(kation.ladunek, -anion.ladunek)"}] — liczone po kolei (język wyrażeń niżej); "require": ["isint(x)", "a != b"] — losuje od nowa (do 60 razy), aż wszystkie są spełnione; gdy się nie da — karta NIE powstaje (nigdy zepsuta), a autor widzi powód w edytorze, w „Do zrobienia” i w podglądzie importu
      w tekstach (prompt, options, answers, items, left, right, back, hints, explanation, feedback, extra, choices) {wyrażenie} to wartość — liczby z przecinkiem, we wzorze {,}, wpis — jego nazwa, lista — przez przecinek;
        cały element listy jako jedna lista: "options": ["{dobra}", "{zle}"] — gdy {zle} to lista, każdy jej element jest osobną możliwością (tak samo items, left, right, answers); "correct": ["{k}"], "value": "{a.data < b.data}" (prawda/fałsz), "tolerance": "{tol}" — też liczone;
        {…} z nazwą spoza parametrów to zwykły tekst (LaTeX: \mathbb{N}, x^{2}); kto chce literę parametru jako grupę LaTeX-a, pisze ją ze spacjami: \frac{ a }{2}
      USUWANIE GENERATORA (albo innego pola) importem: import UZUPEŁNIA zapisane pytanie — pominięty klucz zostawia zapisaną wartość, więc pytanie zaimportowane ponownie bez "params" nadal losuje stare parametry; aby je usunąć, napisz "params": null (oraz "let": null, "require": null); podgląd importu ostrzega, gdy pytanie ma params, z których żaden nie występuje w zastępniku jego tekstów (prompt, options, answers, hints, explanation, feedback …)
      odpowiedź zapisuje numer losowania ("seed") i wylosowane wartości (wpisy jako "@id", krótkie listy); karta zostaje ta sama (klucz pytania) — historia zaczyna się od nowa TYLKO, gdy zmieni się generator (params, let, require) albo wzór odpowiedzi (answers, options, correct, items …), nigdy przy losowaniu
      "rule" przy form "text": {"spaces": true} — spacje się nie liczą; {"scripts": true} — indeksy (₂, ²) jak zwykłe cyfry: Al2(SO4)3 = Al₂(SO₄)₃
      np. {"form": "number", "calculator": false, "prompt": "Bestimmen Sie $r$ mit $0\\le r<{n}$ und ${a} = q\\cdot {n} + r$.", "params": [{"name": "a", "random": [20, 99]}, {"name": "n", "random": [3, 9]}], "let": [{"name": "r", "value": "mod(a, n)"}], "answers": ["{r}"]}
      np. {"form": "number", "calculator": true, "prompt": "Samochód przejechał {s} m w {t} s. Jaka była jego średnia prędkość?", "params": [{"name": "s", "random": [20, 500], "step": 10}, {"name": "t", "random": [2, 60]}], "let": [{"name": "v", "value": "s / t"}], "answers": ["{v}"], "unit": "m/s", "quantity": "Velocity", "tolerance": 0.01, "relative": true}
      np. {"form": "one", "prompt": "Co było wcześniej?", "params": [{"name": "a", "entry": {"kind": "@hist/zdarzenie"}}, {"name": "b", "entry": {"kind": "@hist/zdarzenie", "where": "it.data != a.data"}}], "let": [{"name": "pierwsze", "value": "minby([a, b], it.data)"}, {"name": "drugie", "value": "maxby([a, b], it.data)"}], "options": ["{pierwsze.label}", "{drugie.label}"], "correct": [0]}
    JĘZYK WYRAŻEŃ w generatorach (let, require, where, {…}, „Oblicz”):
      Wyrażenia w zadaniach generowanych — ten sam język co w rysunkach (liczby z kropką, teksty w apostrofach, + - * / % ^, < <= > >= == !=, && || !, w ? a : b), a do tego:
        listy: [1, 2, 3], [a, b]; element: lista[0] (od 0; lista[-1] — ostatni); lista + lista — połączone
        wpis (wylosowany z bazy): wpis.pole (np. kation.ladunek), wpis.id, wpis.label; pole liczbowe z wielkością: wpis.pole_si (w SI), wpis.pole_unit; data: wpis.data (liczba rrrrmmdd, do porównań), wpis.data_text (słowami); odwołanie: wpis.okres.label (jeden krok dalej)
        wyrażenie dla każdego elementu (filter, map, sortby, count, any, all, find, sum, avg, min, max, minby, maxby): "it" — element, "i" — jego miejsce (od 0), np. filter(jony, it.ladunek < 0), map(wydarzenia, it.label)
        teksty porównują się alfabetycznie ("Ala" < "Ola"); == porównuje też listy (element po elemencie) i wpisy (po id)
        losowanie w wyrażeniu (shuffle, choose, pick) używa numeru zadania — ten sam numer daje to samo zadanie
        funkcje liczbowe:
          sin — sinus (kąt w radianach — rad(30) zamienia stopnie)
          cos — cosinus (radiany)
          tan — tangens (radiany)
          asin — arcus sinus — wynik w radianach (deg(...) zamienia na stopnie)
          acos — arcus cosinus (radiany)
          atan — arcus tangens (radiany)
          atan2 — atan2(y, x) — kąt wektora (x, y) w radianach
          sinh — sinus hiperboliczny
          cosh — cosinus hiperboliczny
          tanh — tangens hiperboliczny
          sqrt — pierwiastek kwadratowy
          cbrt — pierwiastek sześcienny
          abs — wartość bezwzględna
          sign — znak: −1, 0 albo 1
          floor — w dół do całości
          ceil — w górę do całości
          trunc — część całkowita
          round — round(x) albo round(x, cyfry) — zaokrąglenie
          clamp — clamp(x, od, do) — x przycięte do przedziału
          lerp — lerp(a, b, t) — od a do b: t = 0 daje a, t = 1 daje b
          exp — e do potęgi x
          ln — logarytm naturalny
          log10 — logarytm dziesiętny
          log2 — logarytm o podstawie 2
          pow — pow(a, b) — to samo co a^b
          hypot — hypot(x, y) — długość wektora
          deg — radiany na stopnie
          rad — stopnie na radiany
          mod — mod(a, b) — reszta, zawsze od 0 do b (także dla ujemnych)
          step — step(próg, x) — 0 przed progiem, 1 od progu
          smooth — smooth(od, do, x) — łagodnie od 0 do 1, gdy x idzie od „od" do „do"
          tri — tri(x) — fala trójkątna 0 → 1 → 0, okres 1 (odbijanie, zygzak)
          rand — rand(x) — „losowa" liczba 0–1, zawsze ta sama dla tego samego x (np. rand(i) dla każdej kopii)
          onstep — onstep(x, krok) — 1, gdy x leży na siatce kroku (onstep(2.25, 0.25) → 1): warunek zadań losowych, żeby rozwiązanie dało się ustawić
          root — root(x, n) — pierwiastek stopnia n (root(27, 3) → 3; z liczby ujemnej tylko nieparzystego stopnia)
          log — log(x) — dziesiętny, log(x, b) — o podstawie b: log(8, 2) → 3
          sig — sig(x, n) — zaokrąglenie do n cyfr znaczących: sig(0.012345, 2) → 0,012
          fact — fact(n) — silnia n! (n całkowite 0–170)
          binom — binom(n, k) — symbol Newtona: na ile sposobów wybrać k z n
          limexp — limexp(x) — e do potęgi x, powyżej x = 40 dalej jako linia prosta (równania zestawu: solver nigdy nie trafia na nieskończoność)
          asinh — area sinus hiperboliczny
          between — between(x, a, b) — 1, gdy x leży od a do b razem z końcami, w przeciwnym razie 0
          isint — isint(x) — 1, gdy x jest liczbą całkowitą (warunek: wynik ma być całkowity)
          fmt — fmt(x, cyfry) — liczba jako tekst z przecinkiem: fmt(9.81, 1) → "9,8"
          fmtpi — fmtpi(x, cyfry) — liczba jako wielokrotność π: fmtpi(2.356) → "0,75π", fmtpi(3.1416) → "π" (do 2 miejsc, bez zer na końcu)
        funkcje list, tekstów i wpisów:
          len — len(x) — ile elementów ma lista (albo znaków tekst)
          first — first(lista) — pierwszy element
          last — last(lista) — ostatni element
          at — at(lista, i) — element na miejscu i, licząc od 0 (−1: ostatni); to samo co lista[i]
          take — take(lista, k) — pierwsze k elementów
          drop — drop(lista, k) — bez pierwszych k elementów
          slice — slice(lista, od, do) — kawałek: od włącznie, do wyłącznie (od 0; ujemne liczą od końca)
          reverse — reverse(lista) — w odwrotnej kolejności
          sort — sort(lista) — rosnąco: liczby według wartości, teksty alfabetycznie, wpisy według nazwy (malejąco: reverse(sort(lista)))
          shuffle — shuffle(lista) — losowo przemieszana (los zadania: ten sam numer zadania, ta sama kolejność)
          choose — choose(lista, k) — k różnych elementów wybranych losowo (bez powtórzeń)
          pick — pick(lista) — jeden element wybrany losowo
          contains — contains(lista, x) — 1, gdy x jest na liście (w tekście: gdy tekst zawiera x)
          index — index(lista, x) — miejsce x na liście, od 0 (−1: nie ma)
          unique — unique(lista) — każdy element raz
          range — range(od, do, krok) — liczby od…do WŁĄCZNIE (range(1, 5) → [1, 2, 3, 4, 5]); krok domyślnie 1
          join — join(lista, separator) — elementy w jednym tekście (domyślnie przez przecinek)
          concat — concat(a, b, …) — listy połączone w jedną (pojedyncza wartość dochodzi jako element)
          list — list(a, b, …) — lista z tych wartości (to samo co [a, b, …])
          get — get(wpis, "klucz") — pole wpisu po kluczu (to samo co wpis.klucz)
          str — str(x) — jako tekst; liczba z przecinkiem, do 12 cyfr znaczących
          num — num(tekst) — liczba z tekstu ("3,5" → 3.5)
          sub — sub(x) — cyfry i znaki + − ( ) w indeksie dolnym: "SO" + sub(4) → "SO₄"
          sup — sup(x) — w indeksie górnym: "Al" + sup("3+") → "Al³⁺"
          plain — plain(x) — indeksy z powrotem jako zwykłe znaki: "Al₂(SO₄)₃" → "Al2(SO4)3"
          upper — upper(tekst) — wielkimi literami
          lower — lower(tekst) — małymi literami
          gcd — gcd(a, b, …) — największy wspólny dzielnik liczb całkowitych (także listy)
          lcm — lcm(a, b, …) — najmniejsza wspólna wielokrotność (także listy): lcm(3, 2) → 6
          addmonths — addmonths(data, n) — ten sam dzień n miesięcy później: addmonths("03-25", 9) → "12-25"
          adddays — adddays(data, n) — n dni później: adddays("12-25", 12) → "01-06"
          dayno — dayno(data) — numer dnia, żeby liczyć dni między datami: dayno(b) - dayno(a)
          sameday — sameday(a, b) — 1, gdy to ten sam dzień, jakkolwiek zapisany („25 marca” i "03-25"); rok liczy się tylko wtedy, gdy mają go obie daty
          readdate — readdate(tekst) — wpisana data jako "MM-DD" albo "YYYY-MM-DD" (pusto: to nie data)
          if — if(warunek, a, b) — a, gdy warunek jest spełniony, inaczej b (to samo co warunek ? a : b)
          filter — filter(lista, warunek) — te elementy, dla których warunek jest spełniony: filter(jony, it.ladunek > 0)
          map — map(lista, wyrażenie) — wyrażenie dla każdego elementu: map(wydarzenia, it.label)
          sortby — sortby(lista, klucz) — rosnąco według wyrażenia: sortby(wydarzenia, it.data) — od najwcześniejszego
          find — find(lista, warunek) — pierwszy element, który spełnia warunek (nie ma: "")
          any — any(lista, warunek) — 1, gdy choć jeden element spełnia warunek
          all — all(lista, warunek) — 1, gdy każdy element spełnia warunek
          count — count(lista) — ile elementów; count(lista, warunek) — ile spełnia warunek
          sum — sum(lista) albo sum(lista, wyrażenie) — suma: sum(skladniki, it.masa)
          avg — avg(lista) albo avg(lista, wyrażenie) — średnia
          min — min(a, b, …) — najmniejsza liczba; min(lista); min(lista, wyrażenie)
          max — max(a, b, …) — największa liczba; max(lista); max(lista, wyrażenie)
          minby — minby(lista, klucz) — element z najmniejszym kluczem: minby(wydarzenia, it.data) — najwcześniejsze
          maxby — maxby(lista, klucz) — element z największym kluczem
        Granice: lista do 2000 elementów, w jednym wyrażeniu do 200000 kroków po listach — więcej daje NaN (zadanie się nie losuje).
    "interactive" — rysunek do poruszania: "drawing" (ten sam JSON co moduł strony „Animacja”: vars, let, sim, controls, rules z "goal": true, world, elements — jako tekst JSON),
    "goal" (wyrażenie celu, np. "abs(x - cel) < 0.5 && y <= 0"; puste — reguły rysunku z "goal"), "solution" ("kat = 45; v0 = sqrt(cel*g)" — rachunek z wartościami rysunku; w świecie także "w2.pos = 5"; puste — "task.solve" rysunku, a jego "task" losuje przy każdej próbie zadanie tak samo trudne);
    sprawdzane przez symulację ustawionych wartości do końca (świat — odtworzony według jego reguł: co zablokowane, zostaje); wartości z "random" losowane przy każdej próbie;
    "goals" (zamiast "goal"): kilka celów PO KOLEI, np. ["x > 3", "y < 1"] — dobrze dopiero, gdy najpierw spełniony jest pierwszy, a potem drugi; "check": "live" (domyślnie — rysunek pokazuje trafienie już przy próbach, ocena po „Sprawdź”) albo "submit" (przy próbach nic nie zdradza celu, dopiero „Sprawdź” ocenia);
    podgląd importu liczy "solution" do końca i ostrzega, gdy rozwiązanie NIE osiąga celu, oraz wymienia nieznane nazwy w "let", "goal", "goals", "rules" i wyrażeniach elementów; w tekstach rysunku fmt(x, cyfry) i fmtpi(x) (wielokrotność π: fmtpi(2.356) → „0,75π”); nazwy suwaków i odczytów mogą mieć wzory ($…$), napisy na samym rysunku (elementy "text") są zwykłym tekstem (π, ², indeksy przez sub()/sup())

"templates" — szablony kart: {"name", "kinds": ["@rodzaj"], "direction": "a→b", "graph": {"nodes": [{"id", "type", "x", "y", "config"}], "edges": [{"id", "from", "out", "to", "in"}]}, "tests", "asks"} — dla bazy faktów (karty z pól wpisów); w świecie z wieżami wiedza stoi w pytaniach wież, bez szablonów (guide-good-world 1.2, 1.15)
  szablon może dotyczyć rodzaju z biblioteki ("quote", "work", "person") albo ze skryptorium ("text", "delivery", "project"), z których korzysta ta baza: wtedy karty powstają z ich wpisów, np. {"name": "Miejsce cytatu", "kinds": ["quote"], "direction": "locator", "graph": …}
  "tests" — co sprawdzają karty szablonu i jak mocno: [{"of": "this" (ten wpis) | "klucz pola-odwołania" (wpisy, na które wskazuje), "weight": 0–10}]; bez "tests": ten wpis z wagą 1.
    Znajomość należy do wpisu, a karta jest jego dowodem: dokładne pytanie waży więcej niż ogólne, jedna karta może liczyć się dla kilku wpisów;
    np. karta „Co się wtedy stało?” faktu: "tests": [{"of": "this", "weight": 1}, {"of": "okres", "weight": 0.3}, {"of": "gdzie", "weight": 0.3}]
  "asks" — o jaki FAKT pytają karty szablonu: [{"of": "this" | "klucz pola-odwołania", "facet": "nazwa faktu"}] albo krótko ["data"]; karty, które pytają o ten sam fakt tego samego wpisu, dzielą każdą odpowiedź
    — np. „Kiedy było X?” i „Co było w listopadzie 1829?” z "asks": ["data"]: dobra odpowiedź na jedną liczy się dla obu; w pętli „Dla każdej wartości” fakt jest osobny dla każdej wartości; bez "asks": karta liczy się tylko dla siebie;
    pary pytania „Połącz w pary” są faktami same z siebie: każda pokazana para liczy się dla karty swojej pary
  węzły liczące: "random" ({"min", "max", "step"} albo {"list": ["3", "5"]}, albo lista z wejścia "items"; "count": 4 — tyle RÓŻNYCH naraz) — losuje przy każdej karcie; "calc" („Oblicz”): {"expr": "p0 * p1; p0 + 1", "inputs": 2, "decimals": 2} — wyrażenia językiem rysunków (mod, round, fmt, sqrt …), jedno w wierszu albo po „;”, każde daje wartość (lista — kilka); p0…p7 — pierwsza liczba z wejścia, n0…n7 — ile wartości przyszło, l0…l7 — wszystkie wartości wejścia jako lista (wpisy jako rekordy: sum(l0, it.masa)); "aggregate" („Zbierz”): {"op": "sum"|"count"|"min"|"max"|"avg", "decimals"} — wejście "values" (np. "follow" → "field" liczbowe); wyjście "value" łączy się z "pattern", "answer.number" ("expected") i "answer.one" ("expected" albo "distractors", np. "p0 + 1; p0 - 1; p0 * 2")
  węzeł "generate" („Generator”) — TEN SAM generator co w pytaniach (GENERATOR wyżej): "config": {"params": […], "let": […], "require": […], "texts": [{"name": "pytanie", "value": "Jaki wzór ma {kation.label} z {anion.label}?"}]} — "this" w wyrażeniach to wpis tej karty (this.symbol); "only": "this.ladunek > 0" — kartę dostają tylko takie wpisy rodzaju (pozostałe bez ostrzeżenia);
    każda nazwa (parametr, wartość liczona, tekst) ma swoje wyjście o tej nazwie: liczby i teksty jako wartości, wpisy jako wpisy, lista jako kilka wartości — do "prompt" (przez "pattern" albo prosto tekst z "texts"), "answer.*" ("expected", "distractors", "items", "left", "right"), "card"
    gdy zadania nie da się wylosować (60 prób), dla tego wpisu nie powstaje karta — z powodem w podglądzie szablonu; karta zapisuje wylosowane wartości i numer losowania; historia karty zaczyna się od nowa tylko po zmianie grafu szablonu
  węzeł "card" przyjmuje też "hints" (podpowiedzi — teksty, od łagodnej do konkretnej) i "solution" (rozwiązanie — tekst z wartościami zadania, po odpowiedzi)

Znajomość — liczy ją aplikacja, tak samo wszędzie (nie ustawia się jej w JSON):
  każda odpowiedź zostaje zapisana; karta pamięta tylko kilka wartości: kiedy ostatnio odpowiedziano, ile czasu naprawdę minęło przed tą odpowiedzią, odstęp do następnego razu i najlepszy odstęp przed ostatnim błędem;
  dobrze (od 90%): odstęp = czas, który naprawdę minął × 3 (odpowiedź przed terminem go nie skraca); częściowo: jedna trzecia tego czasu, co najmniej dzień, jeśli minęły dni; źle (poniżej 25%): 5 minut; dobrze zaraz po błędzie: 0,4 × najlepszy odstęp sprzed błędu
    — np. źle po 5 dniach: wraca po 5 minutach; dobrze zaraz potem: za 2 dni; znów dobrze po 2 dniach: za 6 dni;
  znajomość karty: poprawność ostatniej odpowiedzi × √(10 ÷ (1 + 9 · czas od odpowiedzi ÷ odstęp)) — zaraz po dobrej 3,16, w dniu powtórki 1, potem spada coraz wolniej (10 % dopiero po 111 odstępach, nigdy 0); po złej 0;
  trzy pasma (stałe): „znane” od 1 (100 %) — jeszcze nie pora; „do powtórki” od 0,1 do 1 — umiesz, a teraz (albo zaraz) trzeba powtórzyć: termin powtórki NIE znaczy „nie umiem”; „nieznane” poniżej 0,1 — nigdy nie pytane, ostatnio źle albo zapomniane (111 odstępów po terminie);
  znajomość wpisu: średnia znajomości jego kart Z ODPOWIEDZIĄ, ważona "weight" z "tests" (karta jeszcze nie pytana nie jest dowodem); to, co na nim buduje (pola z "prerequisite" — połowa — i zależności z Ustawień, z ich wagą), podnosi ją co najmniej do tej części najlepszego z nich — nigdy do ich sumy

"revisions" — powtórki: {"name", "graph", "next"} (źródła → kroki → … → jeden „Sposób pytania") — dla bazy faktów; świat z wieżami nie ma własnych powtórek ani zbiorów z powtórką: mapa sama wyzywa i powtarza (guide-good-world 1.15)
  LEKCJA W BAZIE FAKTÓW (nie lekcja z klasą: ta jest opowieścią z nauczycielem, guide-good-world 1.7) — zwykła powtórka z "endWhenDone": true, "pick": "next", "order": "general": w trakcie pasek „x z y kart”, na końcu podsumowanie (zrobione, dobrze za pierwszym razem, czas, karty ze złą odpowiedzią i „Ćwicz te jeszcze raz”);
    "next": "@kurs/lekcja-2" — trwała nazwa (albo identyfikator) powtórki, która idzie po tej: na końcu przycisk „Następna lekcja”
  także kroki wspólne z widokami: {"type": "follow", "config": {"field": "authors", "back": false}} — karty wpisów, do których prowadzi odwołanie (albo, "back": true, które wskazują na te wpisy); {"type": "filter.rule", "config": {"rule": {"op": "and", "items": [{"field", "cmp", "value"}]}}} — karty wpisów spełniających regułę; {"type": "structure", "config": {"dir": "down|up", "one": true}} — karty wpisów, które leżą w strukturze pod tymi wpisami (albo nad nimi); "follow" i "structure" z "keep": true zostawiają też karty, od których wyszły
  źródło „rodzaj z biblioteki": {"type": "source.kind", "config": {"kind": "quote", "from": "<identyfikator biblioteki>"}} — "from" puste: z tej bazy i ze wszystkich źródeł
  źródło „widok”: {"type": "source.view", "config": {"view": "@widok"}} — karty wpisów, które pokazuje zapisany widok: widok decyduje, co wchodzi w grę, powtórka z tego wybiera; zmiana widoku zmienia powtórkę, a jego „Filtry znajomości” na końcu działają w trakcie powtórki
    np. {"name": "Od ogólnego do szczegółu", "graph": {"nodes": [{"id": "w", "type": "source.view", "config": {"view": "@fakty/w-ogolne"}}, {"id": "p", "type": "strategy", "config": {"mode": "temporal", "order": "general"}}], "edges": [{"id": "e1", "from": "w", "out": "cards", "to": "p", "in": "cards"}]}}
  „Filtr znajomości”: {"type": "filter.when", "config": {"when": warunek}} — zostają karty, dla których warunek jest spełniony, sprawdzany W TRAKCIE powtórki przy każdej karcie: co czekało, wchodzi, gdy warunek zacznie obowiązywać; karta już w stosie zostaje
    warunek to ta sama logika co w przebiegach: {"type": "knowness", "rel": "before", "band": "learned"} — to, co trzeba znać wcześniej, jest poznane;
    "band" — pasmo zamiast liczby: "learned" (poznane: do powtórki albo znane — termin powtórki nie zamyka tego, co dalej) | "known" (znane, od 100 %) | "due" (do powtórki) | "unknown" (nieznane); albo liczba: "op": "ge", "than": 0.5 (dawne "rel": "before" / "up" z "than": 1 czyta się jako "learned");
    "rel": "self" (ten wpis) | "cards" (jego karty; w powtórce: ta karta) | "before" (to, co trzeba znać wcześniej — najbliższe wpisy z kartami w kolejności nauki) | "up" (to, pod czym leży w strukturze) | "chain" (już pytane karty CAŁEJ drogi przed nim — przez wszystkie stopnie, także przez wpisy bez pytań i koła; nigdy niepytane się nie liczą) | "core" (pytania kluczowe tematu — pytania z "core": true, które go wymieniają w "about"; w powtórce: tematów tej karty) | klucz pola-odwołania (to, na co wskazuje, np. "okres");
    luki tematu (pytanie kluczowe już pytane i teraz nieznane): {"type": "knowness", "rel": "core", "each": "any", "band": "unknown"} — np. „Uzupełnij luki” bierze karty tematów, których pytanie kluczowe jest nieznane;
    blokada krajobrazu jako warunek do każdego widoku i powtórki: {"type": "knowness", "rel": "chain", "band": "known"} — każda już pytana karta całej drogi przed wpisem jest znana (nic w niej nie blednie, nic nie było ostatnio źle);
    "each": "all" (domyślnie — każdy) | "any" (choć jeden); gdy nic takiego nie ma, "all" jest spełnione; "of": "@wpis" zamiast "rel" — znajomość jednego wpisu; warunki łączą "and" / "or" / "not": {"type": "and", "items": [ … ]}
  „Idź po kolejności nauki”: {"type": "learning", "config": {"dir": "before" | "after", "one": true, "keep": true}} — karty tego, co trzeba znać wcześniej (albo, "after", co na tym buduje), aż do podstaw albo ("one") o krok; "keep": true dokłada je do kart wyjściowych
  „Próbka z każdego tematu”: {"type": "sample", "config": {"perTopic": 2}} — z każdego tematu (pierwszy z "about" karty, inaczej jej wpis) zostaje do "perTopic" losowych kart; co dzień inna próbka; razem z „Razem” ("union") np. wszystkie karty luk + próbka reszty — sprawdzian na wyrywki
  „Sposób pytania” ("strategy"): {"mode": "temporal" (według tego, co umiem) | "levels" | "once" | "random", "order", "pick", "perTopic", "stackSize", "count", "levels", "minCorrectness", "endWhenDone", "rule"}
    "once" („Cały stos, każda raz”): każda karta stosu dokładnie raz, w "order"; zła odpowiedź NIE wraca w tym przebiegu; karta, której warunek zacznie obowiązywać w trakcie, dołącza do kolejki; na końcu każdy temat jako „umiesz” albo „luka” (luka: któraś jego karta nie była całkiem dobra) z „Temat”, „Zobacz w opowieści” i „Uzupełnij luki”
    "random": jak "once", ale tylko pierwsze "count" kart (domyślnie 20) po "order" (bez "order": losowo)
    "levels" („Poziomy”): stos "stackSize" kart; dobra odpowiedź podnosi kartę o poziom (do "levels", domyślnie 5, 1–20), zła wraca na poziom 1, a dobra po złej też idzie na 1; karta na najwyższym poziomie w tym przebiegu już nie wraca — przebieg kończy się sam
    "minCorrectness" (0–1, domyślnie 1) — od jakiej poprawności odpowiedź liczy się jako dobra (dla stosu i poziomów); "stackSize" (domyślnie 20) — ile kart naraz w stosie ("temporal", "levels"); "rule" — co powtórka zmienia w surowości sprawdzania szablonu, np. {"caseSensitive": false}
    "temporal": stos "stackSize" kart; karta wychodzi ze stosu dopiero po całkiem dobrej odpowiedzi ("minCorrectness", domyślnie 1); wolne miejsce bierze najpierw to, co do powtórki (najsłabsze najpierw), potem nieznane (nowe, ostatnio złe, zapomniane — w "order"), a gdy obu nie ma — znane, które zna się najsłabiej („na zapas”: powtórka sama się nie kończy); "endWhenDone": true — koniec, gdy nic nie czeka i nie ma nic nowego
    "order" — kolejność: "general" (najpierw ogólne — według poziomów kolejności nauki) | "text" (jak w tekście źródła — miejsce w dziele) | "date" (według najwcześniejszej daty wpisu) | "random" | "given" (jak przychodzą) | "due" (najpierw zaległe); bez "order": w stosie "general", w stałej kolejce "random"
    "pick" — wybór ze stosu: "next" (ściśle następna według kolejności) | "weighted" (losowo, częściej to, co słabiej znane i dłużej czeka; domyślnie) | "sample" (próbka: z każdego tematu tylko "perTopic" losowych kart, domyślnie 2 — np. "mode": "once", "pick": "sample", "perTopic": 2 sprawdza każdy temat na wyrywki; potem ściśle następna); inna wartość — import ostrzega, działa jak domyślna; przy każdej karcie uczący się widzi, dlaczego przyszła
  „Sprawdź, co wiesz — cała książka”: {"name": "Sprawdź, co wiesz — cała książka", "graph": {"nodes": [{"id": "q", "type": "source.kind", "config": {"kind": "question"}}, {"id": "k", "type": "filter.rule", "config": {"rule": {"op": "and", "items": [{"field": "core", "cmp": "eq", "value": "true"}]}}}, {"id": "p", "type": "strategy", "config": {"mode": "once", "order": "general", "pick": "next"}}], "edges": [{"id": "e1", "from": "q", "out": "cards", "to": "k", "in": "cards"}, {"id": "e2", "from": "k", "out": "cards", "to": "p", "in": "cards"}]}} — każde pytanie kluczowe raz (tylko w bazie faktów; w świecie z wieżami robi to arena)
  „Uzupełnij luki”: źródło → {"type": "filter.when", "config": {"when": {"type": "knowness", "rel": "core", "each": "any", "band": "unknown"}}} → „Razem” ← (to samo źródło → {"type": "sample", "config": {"perTopic": 1}}) → „Sposób pytania” {"mode": "once"}: wszystkie karty luk i po jednej na wyrywki z reszty ("band": "unknown" obejmuje też nigdy niepytane — najpierw powtórka z poprzedniego punktu)
  „Najpierw podstawy” to zwykłe kroki: {"type": "learning", "config": {"dir": "before", "keep": true}} → {"type": "filter.when", "config": {"when": {"type": "knowness", "rel": "before", "band": "learned"}}} → „Sposób pytania” z "order": "general"; dawny krok "gate" import i eksport zamieniają na nie
"flows" — przebiegi (opowieści, kursy krok po kroku): {"ref", "name", "look": "reading|slides|scenes|dialogue|flashcards|map", "start", "graph", "goals", "lines", "narrators", "slots", "template", "fill", "overrides", "presentation", "unit", "review"}
  "graph": {"nodes": [{"id", "type", "x", "y", "config"}], "edges": [{"id", "from", "out", "to", "in": "in"}]} — kroki i przejścia ("out" — wyjście kroku; "id" i "in" przejścia można pominąć);"start": id pierwszego kroku (pominięte — jedyny krok, do którego nic nie prowadzi);
  ŚCIEŻKA MUSI BYĆ LOGICZNA: dokładnie jeden początek i jeden koniec (krok "end", "return" albo "handoff"), każdy krok osiągalny z początku, z każdego kroku da się dojść do końca, każde wyjście ("right" I "wrong" pytania, każda możliwość wyboru) prowadzi do kroku; podgląd importu wymienia z nazwy każdy krok, który to łamie (drugi początek, krok nieosiągalny, ślepy zaułek, pętla bez wyjścia), a przebieg bez początku albo bez końca się nie zapisze;
  kroki ("type") i ich wyjścia:
    "show" {"of": "@wpis", "title", "media", "drawing", "drawingAt"} → "next" — pokazuje wpis (wypowiedź z „Treść w blokach” w całości, inne wpisy z polami); tytuł kroku: "title" kroku, bez niego — nazwa pokazanego slajdu (jego etykieta, np. pole „tytul”); w akapicie bloku pusta linia zaczyna nowy akapit, pojedyncze przejście do nowej linii łamie wiersz; cytat to akapit z wierszami „> …” i ostatnim „> — Autor”, przypisy [^1] w tekście i „[^1]: …” na końcu (lista „Przypisy” powstaje sama — import ostrzega przed „Cytat (…):”, ręczną listą „Przypisy”, „kliknij dalej” i cytatem bez „> —”); miejsce uczącego się w opowieści leży w jego postępie (pozycja przebiegu: krok, odwiedzone, ukończona, cele — także na innych urządzeniach); po imporcie, który zmienia identyfikatory kroków, znikają tylko nieistniejące odwiedzone kroki, odtwarzacz wraca do pierwszego nieodwiedzonego kroku od początku, „ukończona”, cele i przebyte drogi zostają (stałe "id" kroków — np. "s<klucz>" — zachowują miejsce); "drawing" — RYSUNEK OBOK TEKSTU SLAJDU (szeroko: tekst po lewej, rysunek po prawej; na telefonie pod całym tekstem — "drawingAt": "above" stawia go nad tekstem, "below" to domyślne; inna wartość: ostrzeżenie importu; przypisy stoją zawsze na końcu, po rysunku; każdy rysunek ma przycisk, który pokazuje go na całym ekranie z suwakami i odczytami, Esc wraca do slajdu z tymi samymi wartościami; na telefonie rysunek się zmniejsza, żeby on i jego suwaki zmieściły się razem na jednym ekranie nad paskiem „Wstecz / Dalej”): ten sam JSON co moduł strony „Animacja” i pytanie "interactive" (vars, let, controls — suwaki, elements …), statyczny albo z suwakami, bez celu i bez oceny; jako obiekt, tekst JSON albo klucz pola pokazanego wpisu, które trzyma rysunek (np. "drawing": "rysunek" — pole typu "json"/"text"), np. {"id": "s7", "type": "show", "config": {"of": "@laag/folie/zwei-geraden", "drawing": {"vars": [{"name": "m", "value": 1, "min": -3, "max": 3, "step": 0.5}], "controls": [{"type": "slider", "var": "m", "label": "Steigung $m$"}], "elements": [{"type": "plot", "fn": "m*x + 1", "from": -5, "to": 5}, {"type": "plot", "fn": "-x + 2", "from": -5, "to": 5}]}}};
    "question" {"of": "@pytanie"} → "right" | "wrong" — pytanie z bazy; odpowiedź leży na JEGO karcie: liczy się dla tego, o czym jest ("about"), i wspólnie z powtórkami; ODTWARZACZ PYTA TYLKO O TO, CZEGO UCZĄCY SIĘ NIE UMIE: pytanie, którego karta jest już znana (od 100 %, z całej historii — opowieści, powtórki, ćwiczenia), pomija po cichu wyjściem "right" — bez odpowiedzi i bez zmiany planu karty; slajdy pokazuje zawsze; nie dopisuj do tego warunków — dotyczy każdej bazy i każdego przebiegu (przegląd z samymi znanymi pytaniami od razu się kończy, opowieść da się wtedy przeczytać); po złej odpowiedzi to samo pytanie nie wraca od razu — najpierw jedno znane („przerywnik”, nie liczy się i nic nie zmienia, chyba że odpowiedź jest zła);
    "choice" {"title", "of", "options": [{"label", "hint", "condition", "actions"}], "hold"} → "o0", "o1", … — wybór („Którędy dalej?”): opowieść zatrzymuje się i pokazuje WSZYSTKIE możliwości z nazwy i z tym, co czeka za każdą („3 slajdy do przeczytania · 5 pytań do odpowiedzi”); możliwość, której "condition" nie jest spełniony, stoi zamknięta i mówi, co ją otworzy (z warunkiem "not" — dlaczego jest zamknięta); aplikacja wybiera sama tylko wtedy, gdy wybór jest jasny: (a) bez "of" i bez "hold", gdy otwarta jest dokładnie jedna możliwość (pozostałe mają "condition", który nie jest spełniony); (b) na prowadzonej drodze do celu („Prowadź mnie tutaj” na mapie świata): na każdym rozwidleniu gałąź, która prowadzi do celu; (c) gdy w aktywnym trybie (nauka samodzielna albo lekcja — zob. PRZEWIDYWANIA I TRYBY) pasuje tylko JEDNA gałąź — wtedy także z "of" albo "hold", a ani uczący się, ani nauczyciel nie widzą wyboru; drogi mogą wracać do wyboru (wtedy zostają otwarte na później); (2026-12-13) "once": true — opcja już wybrana stoi po powrocie przekreślona i nieaktywna („już sprawdzone”; gdy wybrano wszystkie, wszystkie znów są otwarte; początek od nowa to czyści) — domyślnie w przebiegu odcinka ("use": "episode"), w innych przebiegach wyłączone, chyba że ustawione; "once": false zostawia każdą opcję wybieralną; (2026-11-11) "of" — wpis-slajd jak w kroku "show": jego tytuł i tekst (akapity, cytaty, przypisy, linki, wzory, "drawing") stoją NAD możliwościami na JEDNYM ekranie, a "title" wyboru jest wtedy nagłówkiem możliwości; wybór z "of" nigdy nie wybiera sam (jak "hold": true); "hint" — jedna krótka linia pod nazwą możliwości (zwykły tekst ze znacznikami w linii; najwyżej 100 znaków, dłuższa: ostrzeżenie); "label" zostaje krótką nazwą drogi (nazwa linii na mapie świata; najwyżej 32 znaki, dłuższa: ostrzeżenie);nie stawiaj osobnego slajdu przed wyborem tylko po to, by opisać możliwości;
    "explore" {"scope", "downTo", "modes", "default", "targetLevels", "streak", "errors", "recheck", "once", "push", "title", "of"} → "done" (wystarczy jedno przejście; "next" liczy się jako "done") — dawne sprawdzenie, ile uczący się już umie: NADAL CZYTANE, JUŻ NIE BUDOWANE (2026-12-26). Aplikacja go nie proponuje i przechodzi przez taki krok od razu wyjściem "done"; dawne wyniki zostają. Zamiast niego jest arena w każdym rozmiarze (cały świat, region, część regionu, wieża, wieża z fundamentem); autor nic do niej nie pisze, pomaga jej "covers" przy pytaniach;
    "chapters" {"title", "chapters": [{"title"}]} → "c0", "c1", … i "done" — ROZWIDLENIE, KTÓRE SIĘ SCHODZI: pokazuje wszystkie drogi z tym, co czeka za każdą; przerobione (w tej opowieści albo takie, których każdy krok uczący się już umie) stoją jako „ukończone”, „Ukończono 2 z 3 ścieżek”, a gdy wszystkie są za nim — idzie wyjściem "done"; "chapterEnd" — koniec drogi (wraca do wyboru); "restart" — ta droga od nowa;
    "condition" {"condition": warunek} → "yes" | "no" — bez ekranu, np. „pomiń, gdy umie”: {"type": "knowness", "of": "@temat", "band": "known"}; na ścieżce NIGDY nie jest wyborem uczącego się: rysuje się tylko gałąź, która go teraz dotyczy, a gdy tego jeszcze nie wiadomo — obie razem jako jedna część ze znakiem „automatycznie”; droga, która wraca do wyboru, ma na ścieżce krótką strzałkę z powrotem; ścieżka ma jeden „Koniec” na górze, a nad nim to, co w kolejności nauki przychodzi po tej opowieści (bez ręcznych odnośników); "set" {"actions": [{"type": "set"|"add", "value", "to"|"by"}]} → "next";
    "expand" {"of", "threshold"} → "next" (wyjaśnia, gdy jeszcze nie umie); "opening" {"mode": "discovery"|"recall"}; "line" {"character", "of", "mood"}; "subflow" {"flow"}; "each" {"collection"|"kind", "flow"}; "handoff" {"flow"}; "detour" {"flow": "@inna-opowiesc", "label": "Chcesz wiedzieć więcej: …", "optional": true} → "done" | "skip"; "review" {"of": "story", "threshold": 0.9} → "passed" | "notyet" (PRZEGLĄD W JEDNYM KROKU — patrz niżej); "end"; "return"
    ZAGŁĘBIENIE ("detour") — opowieści układaj jak drabinę: jedna ogólna, pod nią krótkie przeglądy etapów, pod nimi głębsze opowieści; PRZEGLĄD ZOSTAW KRÓTKI, głębszą treść daj do WŁASNEJ opowieści (własny przebieg, zwykle z własnym "unit") i połącz ją krokiem "detour" z "optional": true w miejscu, w którym pasuje; odtwarzacz pokazuje kartę: nazwę tamtej opowieści, co w niej czeka („7 slajdów · 16 pytań”), „Wejdź” i „Dalej bez tego” (gdy już ukończona: „już znasz”, „Przypomnij” i „Dalej”); „Wejdź” gra ją w środku (tytuł, ścieżka i liczniki są wtedy jej, nad nią pasek „Etap 1 › Dom w Becchi” z „Wróć do: Etap 1” — powrót na krok zagłębienia bez ukończenia), jej koniec wraca wyjściem "done", „Dalej bez tego” idzie wyjściem "skip" (zwykle oba do tego samego następnego kroku); postęp należy do opowieści: tamta jest ukończona raz, gdziekolwiek ją skończono, a jej pytania liczą się jak zawsze; pominięte zagłębienie niczego nie blokuje, na ścieżce liczy się jako przerobione (cienki obrys), a w „Co dalej” po końcu opowieści stoi jako pierwsze; przegląd opowieści obejmuje tylko jej własne pytania; "optional": false (rzadko) — tylko „Wejdź”, a koniec opowieści go wymaga (wtedy bez wyjścia "skip"); najwyżej 3 zagłębienia jedno w drugim; KOŁO (A → B → A) import odrzuca z nazwami obu; głębsza opowieść, której "unit" wymaga (pole z "prerequisite": "up") jednostki przeglądu, otwarta wprost przed ukończeniem przeglądu mówi „Najpierw: Etap 1” — z przeglądu wchodzi się zawsze; przykład: {"id": "z1", "type": "detour", "config": {"flow": "@bosko/becchi", "label": "Chcesz wiedzieć więcej: Dom w Becchi bez ojca", "optional": true}}, krawędzie {"from": "z1", "out": "done", "to": "s5"} i {"from": "z1", "out": "skip", "to": "s5"}
    krok "scene" {"page": "adres/strony", "scene": "klucz sceny", "title"} — scena prezentacji; wyjścia "next", przy pytaniu na scenie "right" / "wrong", przyciski "b0", "b1", …
  PRZEBIEGI ADAPTACYJNE (2026-11-20) — odpowiedź decyduje, co będzie dalej; każde nowe wyjście bez krawędzi wraca do starego, więc przebiegi bez nich działają dokładnie jak dotąd:
    wyjścia kroku "question": "right" (wynik ≥ "rightAt", domyślnie 1 — podpowiedzi już obniżają wynik) · "rightOnRetry" (dobrze w późniejszej próbie po "retry"; bez krawędzi: "right") · "partial" (wynik ≥ "partialAt", np. {"rightAt": 1, "partialAt": 0.5}; bez krawędzi: jak źle) · "pick:<i>" (wybrano możliwość i, liczoną jak w "options" od 0 — do pytań diagnostycznych i o opinię; sprawdzane najpierw) · "wrong:<tag>" (zła odpowiedź z tym znacznikiem błędu) · "wrong";
    znaczniki błędów w PYTANIU: "tags": ["", "myli-narratora-z-postacia", "", "zbyt-doslownie"] — jeden na możliwość (one, many: źle wybrana albo pominięta dobra), na parę (match), na lukę (gap), na pozycję (order, build), w tej samej kolejności; puste = bez znacznika; błędy bez znacznika albo bez krawędzi idą przez "wrong";
    jeszcze raz: {"retry": {"after": ["@slajd", …], "max": 1}} — po złej odpowiedzi slajdy, potem TO SAMO pytanie jeszcze raz (bez pytania-przerywnika); wyjścia "right" (pierwsza próba), "rightOnRetry", "wrong" (po ostatniej próbie); każda próba trafia do historii karty i liczy się dla planu i znajomości; "max" powyżej 2 to ostrzeżenie;
    skrót (odtwarzacz go rozwija, eksport go zachowuje): {"onWrong": {"show": ["@prosciej"], "byTag": {"zbyt-doslownie": ["@slajd-doslownie"]}, "check": "@latwiejsze-pytanie", "then": "continue" | "retry", "max": 1}, "onRight": {"skip": ["@podstawy"]}} — po złej odpowiedzi slajdy (dla znacznika: jego własne zamiast tych), potem łatwiejsze pytanie sprawdzające, potem opowieść idzie dalej (stara krawędź "wrong", inaczej tam, dokąd prowadzi "right") albo pytanie wraca ("retry": nadal czytane, już się go nie buduje — lepiej łatwiejsze pytanie tej samej grupy, guide-good-world 1.15); "onRight.skip" — po dobrej odpowiedzi te slajdy (wpis albo id kroku) są pomijane;
    kroki pomocy (wygenerowane, krok z "remedial": true albo to, co osiągalne tylko przez "wrong:<tag>", "partial", "rightOnRetry") nigdy nie liczą się do postępu: ścieżka, mapa świata i liczniki za wyborem pokazują tylko główną drogę, pomoc — jako małą pętlę przy tej samej części/wieży („3 kroki pomocy”); zwykła krawędź "wrong" zostaje jak dotąd;
    warunki na odpowiedzi TEGO przejścia (w krokach "condition", w "condition" możliwości i w "skipWhen"; nigdy bilety na mapie): {"type": "session", "since": "<id kroku>" | "flowStart" | "unit" (domyślnie: całe przejście), "wrong" | "right" | "partial" | "hintsUsed": {"op": "ge", "than": 3}} · {"type": "lastAnswer", "correct": false | "partial": true | "tag": "zbyt-doslownie" | "hintsUsed" | "timeMs": {"op", "than"}} · {"type": "streak", "right": 3 | "wrong": 2}; liczniki ręczne nie są potrzebne;
    podgląd importu wymienia dla każdego pytania jego drogi i ostrzega o znacznikach bez krawędzi, krawędziach do znaczników, których pytanie nie ma, pomocy bez powrotu, "max" > 2 i slajdach pomocy niepowiązanych z tematem pytania ("about"); autorzy widzą — tylko zsumowane dla wszystkich uczących się — jak często wybrano każdą drogę, jak często następne sprawdzenie po niej było dobre i jak często wystąpił każdy znacznik (Postępy uczących się); pełny przykład: "example-adaptive"
  PRZEWIDYWANIA I TRYBY (2026-11-22) — lekcja to opowieść grana z nauczycielem (guide-good-world 1.7): JEDNA treść, DWIE kolejności: samodzielnie najpierw wyjaśnienie, potem pytanie; na lekcji najpierw sytuacja bez odpowiedzi i przewidywanie, na które głosują wszyscy, potem wyjaśnienie pasujące do odpowiedzi, potem pytanie sprawdzające zrozumienie:
    "predict": true na kroku "question" — PRZEWIDYWANIE: pokazane i rozwiązywane jak zwykle, jego wyjścia działają ("right", "wrong", "wrong:<tag>" — wyjaśnienie dokładnie tego błędu), na lekcji otwiera głosowanie klasy i rozkład; ale NIGDY się nie liczy: żadnej odpowiedzi w historii karty, żadnej znajomości, poziomu, zdobycia ani powtórki (także dla uczniów klasy); odtwarzacz mówi przed odpowiedzią i po niej „To pytanie się nie liczy — to przewidywanie”; na ścieżce i na mapie świata liczy się jak krok pomocy; nigdy to samo pytanie jako przewidywanie i jako pytanie sprawdzające zrozumienie — import ostrzega, gdy pytanie jest przewidywaniem w jednej opowieści, a liczy się w innej;
    "use": "self" | "lesson" | "both" (domyślnie "both") — KTO GRA slajd albo pytanie: jako klucz w "data" wpisu (np. {"tytul": …, "use": "lesson"}; pytanie ma go też jako pole) albo w "config" kroku (wygrywa — ten sam slajd może służyć inaczej w dwóch opowieściach); krok, którego use nie pasuje do aktywnego trybu, jest pomijany jak przy "skipWhen" (slajd przez "next", pytanie przez "right", objazd przez "skip"); gałąź "choice" albo "chapters", której PIERWSZY krok nie pasuje, w tym trybie nie obowiązuje (nikt jej nie widzi); gdy pasuje tylko jedna gałąź, aplikacja bierze ją sama (zob. "choice"); ścieżka, mapa świata i liczniki pokazują tylko to, co gra aktywny tryb — kroki pominięte przez tryb nigdy nie brakują; tryb nie jest tagiem;
    warunek {"type": "mode", "is": "lesson" | "self"} — w krokach "condition", w możliwościach wyboru i w "skipWhen", na to, czego nie pokrywają oznaczenia (np. pytanie na wyjście tylko na lekcji); nigdy bilet na mapie;
    tryb: "self" dla każdego, kto uczy się sam; "lesson", gdy nauczyciel prowadzi lekcję (tryb „Prowadzę”; tylko kto ma rolę nauczyciela albo administratora w obszarze klasy);
    import ostrzega przed nieznanym "use" albo "is", gałęzią, do której żaden tryb nigdy nie wchodzi, i opowieścią, z której w jednym trybie nic nie zostaje; pełny przykład: "example-lesson"
  UWAGI TYLKO DLA NAUCZYCIELA (2026-12-26) — w "config" dowolnego kroku albo na górze przebiegu obok "name" dla całej lekcji:
    "teacher": {"say": "…", "expect": ["…"], "misconceptions": [{"when": "…", "meet": "…"}], "background": "…", "sources": ["@book", "my own notes"]}
    "say" co powiedzieć albo zrobić; "expect" jakich odpowiedzi się spodziewać; "misconceptions" typowy błąd i jak na niego odpowiedzieć; "background" co musi wiedzieć tylko nauczyciel; "sources" wpisy albo teksty. "teacher": "tekst" to skrót dla "say"; wszystko jest opcjonalne, "expect" i "sources" mogą być jednym tekstem, Markdown działa. Widzi je tylko ten, kto prowadzi (pulpit lekcji, jej przygotowanie, kartka dla nauczyciela) — nigdy duży ekran ani urządzenia uczniów. Są ukryte, ale nie osobno zaszyfrowane: nic osobistego i żadnych tajemnic (dostęp AI do obszaru je zawiera). Ostrzeżenie, gdy "teacher" stoi obok "config" (przepadłoby), na slajdzie, pytaniu albo we wpisie opowieści (czytaliby go wszyscy) albo ma nieznany klucz lub kształt.
    PIERWSZE ZADANIE, KTÓRE SIĘ NIE LICZY: na ścieżce do samodzielnej nauki ("use": "self" na początku przebiegu) krok z "predict": true to zapowiedziane zadanie przed wyjaśnieniem: nigdy się nie liczy, nie musi leżeć na każdej drodze (bez ostrzeżenia), a kontrola świata nie traktuje jego pytania jako pytania klasy (question.classInTower); pytanie może należeć do wieży ("about"), ale takie, którego ta sama ścieżka nie zadaje drugi raz. Starsze światy mają je na drodze dla tych, którzy już umieją; dziś ścieżka zaczyna od samej rzeczy i nie potrzebuje takiego zadania (guide-good-world 1.6).
    DROGI, WSPÓLNA CZĘŚĆ, UKOŃCZENIE ŚCIEŻKI (2026-12-10; guide-good-world 1.6): droga = jedna trasa od "start" do końca; drogi rozstrzygają się TYLKO na krokach "choice" — po jednej na każdą możliwość (możliwość, która wraca do tego samego wyboru, to objazd, nie droga); wyjścia pytania ("right", "wrong", "wrong:<tag>", "partial" …), warunki i "skipWhen" NIE tworzą dróg. Wspólna część = kroki leżące na każdej drodze. Ukończenie ścieżki wymaga tylko wspólnej części (wszystkie jej pytania znane — albo przejście do końca z osiągniętymi celami). KAŻDA odpowiedź liczy się tam, gdzie padła: do historii i znajomości karty; wieżę (przez "about" pytania) zdobywają odpowiedzi dane gdzie indziej niż na jej własnej ścieżce — na arenie, w powtórce, w opowieści, w laboratorium, na ścieżce innej wieży — bo na własnej ścieżce informacja stała tuż przed pytaniem; tam odpowiedź zapisuje ostatni kontakt i przesuwa powtórkę. Pytanie tylko na niektórych drogach daje ostrzeżenie, chyba że jego "about" to wieża tego przebiegu (jego "unit" albo to, o czym są pytania wspólnej części) — np. pierwsze zadanie w starszym świecie — albo krok ma "optional": true (zamierzone; nie liczy się do ukończenia), albo "predict": true (nigdy się nie liczy).
DLA KOGO JEST PRZEBIEG (2026-11-26, zmiana 2026-12-26) — "use" na górze przebiegu:
    "self" — tylko do nauki w pojedynkę (nie ma go na mapie, gdy nauczyciel prowadzi); "lesson" — tylko z nauczycielem: widzi go wyłącznie nauczyciel w trybie „Prowadzę” na mapie świata (Nauka → Świat) i klasa, która podąża za nim na żywo, nigdy uczeń sam (mapa i lista przebiegów); bez "use" — w obu trybach.
    ŚCIEŻKA DO WIEŻY ma zawsze "use": "self" i każda wieża jej potrzebuje; osobnych ścieżek lekcji przy wieżach już się nie buduje (stare są czytane). LEKCJA to opowieść grana z nauczycielem — odcinek z przebiegiem, z "needs" i "introduces". Cztery rodzaje opowieści: tylko w pojedynkę ("self"); ta sama w pojedynkę i razem (bez "use"); jedna w dwóch wersjach (dwa przebiegi przez te same wieże, "self" i "lesson"); tylko z nauczycielem ("lesson"). Szczegóły: guide-good-world 1.7.
    Mapa ma dwa tryby (dla nauczyciela: „Prowadzę / Uczę się” w menu ☰ mapy): te same wieże w tych samych miejscach, inne linie. Import ostrzega przed nieznanym "use". Pytania klasy (głosowania, przewidywania) to wpisy pytań z "use": "lesson" i bez "about": stoją w lekcjach jako kroki "predict" i nie należą do żadnej wieży.
GRAFIKI NA KILKU SLAJDACH (2026-11-26) — "graphics": [{"ref": "@kurs/g/atom", "name": "Atom", "drawing": {size, elements, vars …}}] (ten sam JSON co "drawing"); częściom, które slajdy zmieniają, nadaj "id".
    W kroku "show" (albo "choice" z "of"): "drawing": "@kurs/g/atom" — grafika taka, jaka jest; albo {"graphic": "@kurs/g/atom", "add": [części na wierzchu], "change": {"<id>": {…}}, "hide": ["<id>"], "set": {"vars": {…}}} — grafika i to, co dodaje TEN slajd.
    Między dwoma slajdami z tą samą grafiką obraz zostaje, wchodzi tylko nowy tekst: część o tym samym "id" zostaje (jej jednorazowe wejście nie gra drugi raz, pętle grają dalej), część w innym miejscu, rozmiarze, obrocie albo kolorze płynnie przechodzi ze starego stanu w nowy (0,7 s), nowa część gra swój "motion" albo się pojawia, brakująca znika; części z wyrażeniami ruszają się same. Krok bez grafiki pomiędzy przerywa ciąg.
    "transition" (w "config" kroku albo na górze przebiegu dla wszystkich jego kroków): "fade" (domyślnie), "slide", "zoom", "none" — jak wchodzi tekst slajdu; przy „mniej ruchu” zawsze od razu. Import ostrzega przed nieznanymi wartościami i przed "@…", którego nie ma.
ZESTAWY DO SCEN (2026-12-20) — "kits": [{"ref": "@kurs/kit/woda", "name": "Woda", "about": "…", "sources": [{"what", "value", "source", "url", "verified": true|false}], "domains", "constants", "functions", "curves", "models", "kinds", "extend", "actions", "rules", "states", "units", "look", "time", "parts"}]: jakie są części i jak się zachowują — równania, zmiany w czasie, stany z granicami, krzywe z kart katalogowych — jako dane; sama aplikacja nie zna żadnego przedmiotu. Scena nazywa zestawy, których używa: "world": {"kits": ["electronics", "@kurs/kit/woda"], "things": […]} — w grafice, pytaniu, slajdzie, arkuszu, opowieści. Zestawy dołączone do aplikacji mają proste nazwy: "electronics", "heat", "solutions", "concepts", "board", "network" (do przeczytania: get_import_format kit-electronics, kit-heat … — kopiuj i zmieniaj pod własną nazwą). Dwa zestawy w jednej scenie działają razem. Jak napisać zestaw, z każdym kluczem i pięcioma całymi przykładami: guide-kits. Import wypróbowuje każdy zestaw i nazywa to, czego nie ma. "version", a w kopii "basedOn": {"kit": "electronics", "version": "…"}: aplikacja pokazuje, co kopia ma inaczej. Zestaw może też dotyczyć tekstu ("kind": "text") — guide-kits, rozdział 11.
ZESTAWY STOŁU ROBOCZEGO (2026-12-22) — obok zestawów scen "kits" zawiera zestawy stołu, każdy z rodzajem ("kind"): "tools" (co uczący się może zrobić: {"id", "label", "icon", "on", "with", "when", "why", "ask", "do", "keep", "say"}; "do" tylko z kroków mark, connect, insert, set, move, remove, renew, write, run, find, show, open, take, check, calculate, say), "toolbox" (najwyżej pięć "categories" → grupy → narzędzia, trzy poziomy; "nodes" z nazwami narzędzi, grupami, {"heading"}, {"each": "groups"|"linkKinds"|"layers"|"stock"}, {"new": "<mark>"}; "from": "<id zadania>"), "marks" (sposoby zaznaczania w grupy: "takes", "look", "named", "overlap", "max", "fields", "options"), "checks" (warunki z wolnymi miejscami: {"id", "params", "lines"}), "program" (instrukcje z "words", "ask", "do", sprawdzane przez "runs"), "lab" (cała metoda z wolnymi miejscami "params" i "tasks" o stałych id; arkusz używa jej przez "use": "@course/lab", "params": {…}) albo "calculator" (zestaw klawiszy). Jeden dokument może zawierać kilka rodzajów ("kits": [ … ] w środku). Nazwy: "<kit>#<id>"; samo id jest szukane najpierw we własnym zestawie. Oryginały: bench-base, bench-text, bench-scene, bench-program, checks-base, program-base i zestawy klawiszy basic, school, science — kopiowane do bazy przez {"take": "bench-text"} ("as" dla innej nazwy; zapisuje się "basedOn"; nowszy oryginał jest zgłaszany, nigdy nie przejmowany sam). "extend" wskazuje zestaw tego samego rodzaju, który zmienia (to samo id → zmienione, {"id", "remove": true} → usunięte; skrzynka narzędzi może podać "order"). Wygrywa najbliższe: zestawy bazy → laboratorium → arkusz → zadanie; zadanie nigdy nie zmienia skrzynki narzędzi; laboratorium tylko zawęża zestawy swojego świata. Żadnych wierszy, pozycji ani rozmiarów ekranu w zestawie. Pytanie na stole: "sceneTask" z "targets" ({"<id>": {"label", "places": [{"text", "loc", "words": [pierwsze, ostatnie]} | {"part"} | {"line"}], "also", "not": [{…, "why"}], "fit", "slack", "whole"}}), liniami celu z "id", "about", "when", "close", "closePoints", "level": must|should|bonus|never, "points", "live", "say", "check": {"use": "every-place", "params": {"of": "<target>"}} i "samples" (stany z oczekiwanym werdyktem: right, close, wrong, not yet). Import odrzuca szóstą kategorię, czwarty poziom, krąg, nieznane laboratorium i laboratorium, które zmienia działanie swojego świata; reszta to ostrzeżenia. Okno importu uruchamia "trials" zestawów, próbuje każdego narzędzia i odtwarza próbki. Każdy klucz z przykładami: guide-kits część 13; dobre warunki: część 14; jedna metoda użyta dwa razy: część 15.
  JEDNOSTKI LEKCJI ("units", 2026-11-22) — NADAL CZYTANE, JUŻ NIE BUDOWANE (2026-12-26): lekcja to opowieść grana z nauczycielem ("use": "lesson", guide-good-world 1.7), bez planu minut i etapów. Starsze jednostki otwierają się dalej. Składnia: {"ref", "name", "lessons": [{"title"}], "stages": [{"id": "L1.3", "lesson": 1, "title", "type": "core" | "flex" | "close", "minutes": [min, max], "modes": ["P","V","R","I","O","Q","X"], "led": true|false, "order": "fixed" | "free", "work": "together" | "alone" | "groups", "groupSize": 2–6, "items": [{"flow": "@ścieżka", "start"?: {"step"}} | {"questions": ["@pytanie", …]} | {"prompt", "max", "anonymous"} | {"poll", "options", "id"?, "after"?}], "bonus": [...], "skipIf": {"stage", "above"}}], "settings"?: {"stuckWrong": 2, "stuckMinutes": 3, "resumeShare": 0.5}}; import blokuje nieznane ścieżki i pytania; przykład starszego pliku: "example-unit"
  "goals": [{"id", "title", "condition"}] — cele (przebieg z celami to zadanie); osiągnięte zapisują się przy miejscu uczącego się i zostają osiągnięte; przebieg z celami opuszcza swoją jednostkę do doliny dopiero, gdy jest ukończony I każdy cel osiągnięty (bez celów: gdy ukończony);
  PRZEGLĄD W JEDNYM KROKU (od 2026-11-05 — zamiast kilku kroków na każde pytanie): {"id": "przeglad", "type": "review", "config": {"of": "story", "threshold": 0.9}} → "passed" | "notyet". Krok starszych światów — nadal działa, w nowym świecie go nie ma (guide-good-world 1.6, 1.15). NIE na ścieżce do wieży (2026-12-20): ścieżka kończy się, gdy rzecz jest wyjaśniona; sprawdzanie i powtarzanie dzieje się przy wieży, a po opowieści aplikacja sama proponuje sprawdzenie (path.repeatsAtEnd). Krok pyta jeszcze raz o pytania TEGO przebiegu (kroki "question"; "of": "@inny-przebieg" — o jego pytania), których uczący się jeszcze nie umie — każde raz w rundzie (złe nie wraca w tej rundzie; znane pomija jak zawsze), potem pokazuje wynik („Umiesz 9 z 10 (90 %)”): co najmniej "threshold" (0–1, domyślnie 0.9) → "passed", inaczej "notyet" (bez połączenia: opowieść kończy się z przeglądem jeszcze niezdanym, a na końcu stoi „Powtórz przegląd”; albo połącz z wyborem „Spróbuj jeszcze raz” / „Zakończ na razie” — nie z samym sobą); zapisuje wartość "value" (domyślnie „<nazwa opowieści bez @>.przeglad”: 1 zdany, 0 nie); przebieg BEZ "goals" dostaje sam cel „Przegląd zdany” ("goal" — inna nazwa celu, np. „Durchsicht bestanden”) z warunkiem tej wartości, a „Powtórz przegląd” wraca do tego kroku (gdy "review" nie wskazuje innego); na ścieżce to jeden węzeł „Przegląd”; przykład: {"nodes": [… {"id": "q9", "type": "question", "config": {"of": "@kurs/q/opady"}}, {"id": "przeglad", "type": "review", "config": {"of": "story", "threshold": 0.9, "goal": "Przegląd zdany"}}, {"id": "koniec", "type": "end"}], "edges": [… {"from": "q9", "out": "right", "to": "przeglad"}, {"from": "q9", "out": "wrong", "to": "przeglad"}, {"from": "przeglad", "out": "passed", "to": "koniec"}]} ("notyet" bez połączenia)
  PRZEGLĄD Z OSOBNYCH KROKÓW (najstarszy sposób; nadal czytany, już nie budowany): licznik uczącego się z nazwą opowieści na początku ("deszcz.przeglad"); krok "set" zeruje go na początku przeglądu, po każdym pytaniu "right" stoi krok "set" {"actions": [{"type": "add", "value": "deszcz.przeglad", "by": 1}]}, na końcu "condition" {"type": "value", "value": "deszcz.przeglad", "op": "ge", "than": 3} ("yes" → koniec, "no" → początek przeglądu), a cel przebiegu ma ten sam warunek; "review": "<id kroku>" na górze przebiegu mówi, dokąd prowadzi „Powtórz przegląd” (bez niego: na początek)
  PYTANIA O TEMATACH, NIGDY O JEDNOSTCE: "about" pytań opowieści wymienia tematy; jednostka ("unit") nie ma własnych kart — inaczej opadłaby po kilku dobrych odpowiedziach bez opowieści, a jej przycisk ćwiczyłby karty zamiast grać opowieść;
  "narrators" — kto opowiada, według wartości: [{"character": "@piotr", "condition": {"type": "value", "value": "przewodnik", "op": "eq", "than": 1}}, {"character": "@maria"}] — opowiada pierwszy, którego warunek jest spełniony (bez warunku: zawsze); jego portret i imię stoją nad krokiem i zapowiadają jego tytuł
  "unit": "@wpis" — JEDNOSTKA, którą jest ta opowieść: w krajobrazie jedno pole (także gdy sama nie ma kart), „Pokaż ścieżkę” pokazuje ścieżkę opowieści, a gdy opowieść dobiegnie końca (z celami: i przegląd jest zdany), pole opada do doliny; pole-odwołanie jednostki z "prerequisite": "up" (np. „Wymaga” → tematy) zamyka opowieść, dopóki tego nie umiesz — w krajobrazie stoi jako góra z drogą do niej
  przycisk opowieści (pole w krajobrazie, węzeł w Nauce → Kolejność nauki i w module "path"): „Zacznij opowieść” (nowa), „Kontynuuj opowieść” (w drodze — od miejsca, w którym skończył), „Powtórz przegląd” (ukończona, cel nieosiągnięty — od "review"), „Otwórz opowieść” (zdana); nigdy nie ćwiczy kart jednostki
  ekran zamknięcia (odtwarzacz przed opowieścią, ta sama logika co krajobraz): brakuje czegoś przed jednostką — lista od podstaw z odnośnikami i „Ucz się” przy każdym, do tego „Ustaw jako cel” (cel w krajobrazie); wszystko poznane, ale w łańcuchu są słabe karty — „Najpierw powtórz (N)” z dokładnie tymi kartami, potem od razu opowieść; kto pisze w bazie, ma „Podgląd mimo to”
  przebieg z prezentacji (JEDNA opowieść = strona-prezentacja + ten przebieg, bez kopii): {"name": "Droga", "look": "scenes", "presentation": "parafia/droga", "unit": "@lekcja", "narrators": […]} — bez własnego "graph": jego mapą jest storyboard strony (sceny, przyciski, pytania, bramki, wartości — "story" w JSON strony, z "base": id tej bazy); w Nauce gra tę prezentację, a odpowiedzi, wartości i miejsce, w którym ktoś skończył, liczą się w tej bazie (to samo miejsce co na stronie); zobaczy ją tylko ten, kto może zobaczyć stronę; pytanie na scenie z "question": "@pytanie" liczy się jak tu krok "question", a "about" sceny mówi, czego scena dotyczy (dla ścieżki); przegląd na stronie: wartość w "story.values", bramki "set" (zero, +1 przy "right") i bramka "condition" z wynikiem, "review": "<klucz sceny początku przeglądu>", "goals" przebiegu jak wyżej (liczą się z wartości strony); strona otwiera się na scenie z adresu "?scena=<klucz>"
  miejsce uczącego się (prywatne, jak postępy; nigdy w eksporcie ani w MCP): krok, odwiedzone, przerobione drogi rozdziałów, „ukończony” (osiągnięty koniec — zostaje także po „od początku”), osiągnięte cele — warunek {"type": "flow", "flow": "@przebieg", "state": "done" | "started" | "goal", "goal": "id celu"} czyta je w widokach ("filter.when"), powtórkach i krokach widoku krajobrazu (np. tematy dopiero po ukończonej opowieści)
  ścieżka obok opowieści (2026-11-04): mapa CZĘŚCI przebiegu, liczona z samego grafu — początek i koniec jako własne znaki; „slajdy do przeczytania” (kolejne kroki "show"/"line"/"expand"/"opening"/scena bez pytań), „pytania do odpowiedzi” (kolejne "question"/scena z pytaniami; krok z jednym i drugim — oba liczniki), „przegląd” (pętla wracająca do pytań, aż wszystkie umiesz, i krok z "review"; pojedynczy slajd tuż przed nią należy do niej), „wybór drogi” ("choice", "chapters" i scena z kilkoma przyciskami — rysowany jako rozwidlenie z licznikiem „wybierz 1 z 3” / „wybrano 1 z 3” / „ukończono 2 z 3 ścieżek”); kroki "condition"/"set" są przezroczyste; zawsze od dołu (początek) do góry (koniec), cała w ramce (zmniejszona; „+”, „−”, „Dopasuj”, „Pełny ekran”), obecna część większa, obrysowana i z nazwą obok, inne nazwy po wskazaniu (pierwsze dotknięcie — okienko, drugie — otwiera), legenda zawsze pod mapą; „X z Y” liczy dokładnie narysowane sześciokąty; część jest ukończona, gdy ją przeszedł (pytania: i nauczył się, przegląd: i wszystko umie); dawny opis: mała mapa ścieżki idzie za krokiem; wskazana możliwość wyboru podświetla swoją drogę; klik w wolny krok przenosi opowieść do niego; na stronie stoi też osobno jako moduł "path" ({"library", "flow": "<id przebiegu>"} — także dla przebiegu z prezentacji)
  "recreatio.cogita.flow" — JEDEN przebieg razem z tym, co pokazuje (eksport z edytora przebiegów): {"format": "recreatio.cogita.flow", "version": 1, "flow": {przebieg jak wyżej}, "entities": [wpisy, które pokazuje — także postacie i jednostka "unit"]} — importuje się w tym samym miejscu co kurs; wpisy z "ref" łączą się z istniejącymi
"collections" — zbiory: {"name", "rule": {"op": "and|or", "items": [{"field", "cmp", "value"}]}, "list": ["@wpis"]}
"views" — widoki (te same kroki co powtórka, po wpisach): {"name", "mode": "table|tree|matrix|map|canvas|outline|quilt|landscape", "steps": [krok, …], "query", "group", "matrix", "columns": ["klucz pola" | "#axis:@oś"], "sort": {"key", "dir": 1|-1}, "landscape": {"nest": "pole"}}
  na początku źródła — kilka pod rząd sumuje się (np. kazania i komentarze): "source.all" | "source.kind" {"kind": "@rodzaj" albo "text" ze skryptorium, "from"} | "source.collection" {"collection": "@zbiór"} | "source.list" {"ids": ["@wpis"]};
  także "source.from" {"entry": "@kazanie"} — to, na co wskazuje wpis (kazanie: jego cytaty, wypowiedzi, słowa ze słownika, miejsca z planu; w powtórce: „Z wpisu" — powtórka z kazania);
  potem "follow" {"field", "back"}, "structure" {"dir": "down|up", "one": true} (po polach struktury — bez "one": do samego końca; "one": true — jeden poziom) i "filter.rule" {"rule"} (źródło po innym kroku zaczyna od nowa);
  także "filter.when" {"when": warunek} i "learning" {"dir", "one", "keep"} — te same co w powtórce; w widoku liczy się znajomość tego, kto patrzy (uczącego się na tym koncie; na stronie — osoby strony albo tej przeglądarki),
    np. fakty okresu dopiero, gdy okres jest znany: {"type": "filter.when", "config": {"when": {"type": "knowness", "rel": "okres", "op": "ge", "than": 1}}}; tylko wpisy, których podstawy są znane: "rel": "before";
  kolumny i "sort" ze znajomości: "#knowness" (znajomość wpisu), "#due" (kiedy powtórzyć), "#level" (poziom w kolejności nauki), np. "sort": {"key": "#knowness", "dir": 1} — najpierw najsłabsze;
  "mode": "quilt" (Mapa postępów) — kafelek na wpis w kolorze tego, jak dobrze uczący się go zna (nowe, uczę się, do powtórki, umiem), pogrupowany jak "group" (np. idee według lekcji pod rozdziałami: {"by": "axis", "kind": "@lekcja", "via": ["lekcja"], "sort": {"field": "nr"}, "group": "rozdzial"}); klik: tekst, pytania, „Ćwicz to”, „Otwórz w źródle”; widać go w Moje postępy (nauczycielowi w Klasy → Postępy) i w module „Widok”
  "mode": "landscape" (Krajobraz) — mapa wiedzy tego, kto patrzy. NOWY ŚWIAT używa zawsze MAPY ŚWIATA ("landscape": {"style": "world"}, następny punkt). Bez "style" jest to starszy wygląd, sześciokątne kolumny na jednej mapie — NADAL CZYTANY, JUŻ NIE BUDOWANY: miejsca, obszary (grupy po ok. 5–12 tematów z połączeń „Najpierw trzeba znać”) i wysokość kolumny (ilu tematów jeszcze brakuje) liczy aplikacja, nigdy import;
    "landscape": {"nest": "<pole odwołania>", "nestSort": "nr", "regions": {"names": {"<klucz obszaru>": {"name": "Restklassen", "topics": ["@temat", …]}}, "moves": {"@temat": "<klucz obszaru>"}}} — "regions" zapisuje aplikacja: nazwy obszarów i tematy przeniesione przez właściciela; "budget" i "bands" ze starszych baz są czytane i nie mają wpływu;
    "nest" (tylko starszy wygląd): obszary z danych zamiast z obliczeń — węzeł mapy to zwykły wpis własnego rodzaju ("nazwa", "nr" — kolejność, pole odwołania do rodzaju węzłów z "structure": "up" — węzeł nadrzędny; puste: węzeł najwyższy), a wpis treści wskazuje swój węzeł polem odwołania o kluczu z "nest" (bez węzła stoi na najwyższym poziomie); "nestSort" — liczbowe pole kolejności węzłów (domyślnie "nr"); wpisy węzła, który ma też węzły niżej, stoją we własnym obszarze „Pozostałe w: …”. Na mapie świata regiony układa "mapHints.regions";
    np. {"ref": "@swiat/w-krajobraz", "name": "Krajobraz wiedzy", "mode": "landscape", "steps": [{"type": "source.kind", "config": {"kind": "@swiat/temat"}}], "group": {"by": "axis", "kind": "@swiat/tag", "via": ["tagi"]}}; zagnieżdżony: rodzaj węzłów {"ref": "@swiat/pole", "name": "Pole mapy", "label": "{nazwa}", "fields": [{"key": "nazwa", "type": "line"}, {"key": "nr", "type": "number"}, {"key": "nad", "type": "ref", "to": ["@swiat/pole"], "structure": "up"}]}, węzły {"ref": "@swiat/m-ruch", "kinds": ["@swiat/pole"], "data": {"nazwa": "Ruch", "nr": 1, "nad": "@swiat/m-fizyka"}}, temat z polem {"key": "pole", "type": "ref", "to": ["@swiat/pole"]} → "data": {"pole": "@swiat/m-ruch"}, widok {"ref": "@swiat/w-pola", "name": "Krajobraz pól", "mode": "landscape", "steps": [{"type": "source.kind", "config": {"kind": "@swiat/temat"}}], "landscape": {"nest": "pole"}}
  "landscape": {"style": "world"} — MAPA ŚWIATA (dla każdego nowego świata): tematy (wieże) jako okrągłe filary, ścieżki (przebiegi) jako linie między nimi, opowieści (odcinki) jako postacie, laboratoria jako domy, rozwidlenia jako węzły przesiadkowe, „Wymaga” jednostki, warunek opcji wyboru i krok "condition" jako bilety odcinków; wysokość i położenie liczy aplikacja (nigdy w imporcie); poziomy zdobywania w Ustawieniach: {"settings": {"levelsSetup": {"levels": 0–5, "rules": [{"pct", "attempts": "any|one|first"}], "knownShare", "pillarWidth", "locked"}}} (zalecane dla każdego świata i początek każdej nowej bazy — guide-good-world §1.3: {"levels": 2, "rules": [{"pct": 75, "attempts": "any"}, {"pct": 90, "attempts": "one"}], "knownShare": 1, "openAt": 1}; "one" = pytanie może być raz złe i dobre przy następnej próbie; bez ustawienia: 0 — nic się nie zmienia; zmianę poziomów objaśnia podgląd importu); bloki z częściami przez pole z "part" — przewodnik „guide-world-map”; CZĘŚĆ ŚWIATA (2026-11-24): {"style": "world", "only": {"tags": ["@…tag"], "places": ["@…wieża"], "withBase": true}} — mapa pokazuje tylko wieże tych tagów (z podtagami), te wieże i (withBase, domyślnie tak) wszystko, czego wymagają; drogi, cele, powtórki i liczby zostają w tej części, przebiegi sięgające wieży spoza niej znikają; 2026-11-24 — WYJĄTKI wybrane na mapie (także samo "only" bez tags/places = cały świat z wyjątkami): "hidePlaces": ["@…wieża"] (ukryte wygrywają z wybranymi), "hideFlows": ["@…przebieg"] (cała opowieść), "hideSections": [{"flow": "@…przebieg", "step": "<id kroku>"}] (od tego kroku dalej: gałąź rozwidlenia znika — wybór traci tę opcję, pozostałe zostają; na pniu opowieść kończy się w tym miejscu; id kroku pierwszego kroku odcinka, stałe przy ponownym imporcie); ukrycie wieży obcina tylko odcinki do niej, opowieść zachowuje pozostałe gałęzie; widok z "forClass": "<id obszaru klasy>" to część świata klasy (ustawia ją nauczyciel, nie import);
  "mode": "outline" (Struktura) rysuje źródła jako korzenie, a pod nimi to, do czego prowadzą kroki; "outline": {"chip": "klucz pola nad każdym krokiem (np. rola)", "order": "tree|text" (bez "order": ostatni wybór czytelnika, a na początek kolejność tekstu u Tomasza i drzewo w innych dziełach), "by": "klucz pola, według którego najpierw układają się kroki jednego poziomu (np. czas — czas opowieści; bez "by": według miejsca w dziele)", "tie": "klucz pola przy tym samym miejscu (np. nr)"};
    widok otwarty od wpisu (wejście z Biblioteki) zastępuje tym wpisem wszystko przed pierwszym „Idź po…”; np. {"name": "Wywód", "mode": "outline", "steps": [{"type": "source.kind", "config": {"kind": "@krok"}}, {"type": "filter.rule", "config": {"rule": {"op": "and", "items": [{"field": "nalezy", "cmp": "empty"}]}}}, {"type": "structure", "config": {"dir": "down"}}], "outline": {"chip": "rola", "order": "tree", "tie": "nr"}}
  grupowanie (drzewo "group", wiersze i kolumny "matrix": {"rows": grupowanie, "cols": grupowanie}): {"by": "kind"} | {"by": "field", "field": "klucz"} | {"by": "axis", "kind": "@rodzaj", "via", "through", "depth", "sort", "group"} — OŚ: jej wartości to wpisy rodzaju
    "via": ["pole"] — przez które pola-odwołania wpis należy do wartości (puste: przez dowolne); "through": "pole" albo "*" — także o jeden krok dalej (wpis → przez to pole → inny wpis → przez "via" → wartość); "depth": "all" albo liczba — "through" przez wszystkie (albo n) poziomy: na każdej drodze w górę wartość najbliższego wpisu, który ją ma, a wpis z własną wartością ma tylko ją (np. {"by": "axis", "kind": "@obszar", "via": ["obszar"], "through": "wymaga", "depth": "all", "sort": {"field": "nr"}}; w krajobrazie pole struktury w górę działa tak samo bez "depth")
    "sort": {"field": "numer"} — kolejność według pola liczbowego wartości, albo {"list": "@rozaniec", "field": "tajemnice"} — według kolejności w polu-odwołaniu innego wpisu; bez "sort" — według nazwy
    "group": "czesc" — nagłówki: pole-odwołanie wartości (np. część tajemnic); w macierzy nad kolumnami i między wierszami
  kolumna "#axis:@rodzaj" — wartości tej osi (wpisy rodzaju), na które wskazuje wpis
  np. {"name": "Postacie według okresu", "mode": "tree", "steps": [{"type": "source.kind", "config": {"kind": "@postac"}}], "group": {"by": "axis", "kind": "@okres", "via": ["okres"], "sort": {"field": "od"}}}
  np. macierz 20 × 12 — Tajemnica × Obszar: {"name": "Tajemnica × Obszar", "mode": "matrix", "steps": [{"type": "source.kind", "config": {"kind": "text"}}, {"type": "source.kind", "config": {"kind": "@komentarz"}}], "matrix": {"rows": {"by": "axis", "kind": "@tajemnica", "sort": {"field": "numer"}, "group": "czesc"}, "cols": {"by": "axis", "kind": "@obszar", "group": "grupa"}}}
    — 20 tajemnic różańca (w czterech częściach) × 12 maryjnych obszarów (w grupach); w polu: kazania ze skryptorium (rodzaj tekstu „Kazanie maryjne” z polami "tajemnica" i "obszar") i komentarze, których "about" wskazuje tajemnicę i obszar; puste pola też są widoczne
  na stronie: moduł "view" {"library": "<id bazy>", "view": "<id widoku>", "mode": "tabela|drzewo|macierz|mapa|postepy|krajobraz", "answers": "<id obszaru kursu>", "rewards": "<id nagród>"} — pole macierzy (klik) i wpis otwierają się pod spodem, droga w adresie osobno dla każdego modułu; w krajobrazie uczy się osoba strony: "answers" i "rewards" jak w module „Powtórka”, nauka liczy się dla modułów „Punkty i seria” i „Statystyki na żywo” tej strony
"rewards" — nagrody (punkty, seria dni, cel dnia, poziomy, odznaki); kilka w bazie, każde miejsce wybiera swoje (moduł „Punkty i seria” / „Statystyki na żywo” na stronie, Ustawienia → Motywacja → „Punkty i nagrody” w Nauce):
  {"ref": "@kurs/punkty", "name": "Punkty i seria",
   "points": {"correct": 10, "partial": 5, "wrong": 1, "first": 5, "known": 20, "fast": 0, "combo": 15, "goal": 50, "streak": 5}, "weighted": true,
   "known": {"days": 1}, "fast": {"seconds": 8}, "combo": {"every": 5}, "goal": {"amount": 20, "unit": "cards|answers|points|minutes"},
   "streak": {"counts": "goal|any", "grace": 0, "max": 10},
   "levels": [{"at": 0, "name": "Początkujący"}, {"at": 100, "name": "Uczeń"}],
   "badges": [{"id": "tydzien", "name": "Tydzień z rzędu", "icon": "star|flame|target|book|bolt|crown|medal|leaf|check|rocket", "measure": "points|streak|best|known|cards|answers|correct|days|combo|goals|level|regions|map|clean", "atLeast": 7, "points": 0, "says": "…", "kind": "start|consistency|accuracy|volume|goals|exploration", "tier": 2}]}
  "points": "correct" × poprawność za dobrą odpowiedź (od 90%), "partial" × poprawność za częściowo dobrą, "wrong" za złą (za próbę), "first" za pierwszą odpowiedź na kartę, "known" za kartę utrwaloną (następna powtórka co najmniej "known.days" dni dalej), "fast" za dobrą w "fast.seconds" s, "combo" co "combo.every" dobrych z rzędu (przerwa ponad 30 min zaczyna od nowa), "goal" za cel dnia, "streak" × dzień serii (do "streak.max")
   "weighted": true (domyślnie) — odpowiedź na pytanie z "difficulty" albo "time" daje punkty "correct" i "partial" pomnożone przez to, ile pytanie jest warte; false — każde pytanie tak samo
  "goal": cel dnia — "cards" różnych kart, "answers" odpowiedzi, "points" punktów (bez premii za cel i serię), "minutes" minut nauki; "streak": dzień serii to dzień z celem ("goal") albo z jakąkolwiek nauką ("any"), "grace" — tyle dni przerwy nie przerywa serii
  "badges": "regions" (obszary mapy znane w całości), "map" (procent tematów mapy, 0–100) i "clean" (dni z rzędu bez kart po terminie) liczy krajobraz — taka odznaka przychodzi, gdy uczący się go otworzy, a jej data zostaje zapisana w jego postępach; "kind" (niekonieczne) to kategoria na stronie „Odznaki i poziomy” — bez niego wynika z miary; odznaki jednej kategorii z tą samą miarą to stopnie jednej drabiny: od najniższego progu drewno, brąz, srebro, złoto, diament (drabina do 5 stopni: po jednym; dłuższa rozkłada pięć materiałów po równo, z numerem w materiale — „Srebro II”), "tier" 1–5 (niekonieczne) ustawia materiał wprost; wbudowane zasady mają 5 kategorii po 12 stopni, mniej więcej wykładniczo (pierwsze łatwe, najwyższe po miesiącach), i 12 poziomów, każdy mniej więcej dwa razy dalej
  punkty nie są zapisywane: liczy je aplikacja z odpowiedzi uczącego się — zmiana zasad zmienia punkty wszystkich; czego brakuje, bierze się z zasad wbudowanych; rankingów nie ma (tylko w sesjach na żywo)

WIEDZA WYNIKAJĄCA (2026-12-04) — dobre odpowiedzi na trudniejszych kartach liczą się jako dowód dla łatwiejszego materiału, na którym stoją: kto pracuje na szczycie łańcucha wymagań, nie jest ciągle pytany o podstawy. Bez poniższych kluczy nic się nie zmienia.
  "settings": [{"implied": {"on", "weight", "decay", "threshold", "spotCheck", "placement"}}] — każdy klucz opcjonalny; liczby 0–1 (poza zakresem: przycięte, z ostrzeżeniem); nieznane klucze są pomijane z ostrzeżeniem:
    "on" (domyślnie false) — włącza dla wszystkich uczących się w tej bazie; brak albo false: jak dotąd;
    "weight" (domyślnie 0.5) — udział w, który jedna obecnie znana karta wyżej daje temu, na czym stoi: w · p, p = jej znajomość, najwyżej 1; udziały łączą się jako 1 − Π(1 − w·p): jedna karta 50 %, dwie 75 %, trzy 87,5 %, nigdy ponad 100 %;
    "decay" (domyślnie 0.5) — każdy kolejny krok w dół łańcucha mnoży udział przez tę liczbę; przy kilku drogach liczy się tylko najsilniejsza (nic podwójnie);
    "threshold" (domyślnie 0.85) — od tej wartości wynikającej tematu jego karty liczą się przy planowaniu jako znane: powtórki ich nie biorą, odtwarzacz pomija je jak znane, mapa świata pokazuje wieżę jako „znaną przez to, co na niej buduje” (nie przez własne odpowiedzi);
    "spotCheck" (domyślnie 0.1) — taka część kart pomijanych jako wynikające i tak jest pytana (dla karty stała, aż zostanie znów odpowiedziana); zła odpowiedź tam — albo na dowolnej własnej karcie tematu — wyłącza to dla tematu, aż jego karty znów będą dobrze odpowiedziane;
    "placement" (domyślnie false) — nadal czytane, w nowym świecie bez działania i już nie pisane (2026-12-26): należało do dawnego sprawdzenia, ile uczący się już umie (krok "explore"), które zastąpiła arena.
  Dokąd idzie dowód: wzdłuż kolejności nauki (pola z "prerequisite": "up" oraz "settings.dependencies"): karta, której temat wymaga T, jest dowodem dla T, i dalej w dół. Jeśli pytanie ma "needs", jego dowód idzie tylko do tego, co wymienia "needs" (i stamtąd w dół). Karta nigdy nie daje dowodu własnym tematom. Dla krawędzi: "settings": [{"dependencies": [{"parent": "@podstawa", "child": "@pozniej", "weight": 0.8}]}] — "weight" 0–1 zastępuje "implied.weight" dla tej krawędzi (pierwszy krok pytania z "needs" to krawędź cel-needs → pytanie); taki wpis deklaruje też krawędź, jeśli pola tego nie robią. Import ostrzega o wagach poza 0–1, krawędziach donikąd i krawędziach zamykających cykl.
  Dla pytania: "evidence": false — to pytanie nigdy nie jest dowodem dla swoich podstaw (tak naprawdę z nich nie korzysta);
  "alwaysAsk": true — nigdy nie pomijane jako wynikające (kluczowe pytanie, które zawsze trzeba powtarzać; pomijane, gdy znane z własnych odpowiedzi — jak zawsze).
  Uczący się widzi powód („pominięte: znasz to, co na tym buduje”) i może to dla siebie wyłączyć (jego wartość "~implied.off" — nigdy w imporcie).
  Zabezpieczenia: liczone na bieżąco — nic nie trafia do historii ani odstępu karty, więc gdy karty wyżej zostaną zapomniane albo źle odpowiedziane, podstawa wraca sama; pomijane są tylko karty, na które uczący się choć raz odpowiedział dobrze; karta jest dowodem tylko, gdy jej ostatnia odpowiedź jest dobra i nie jest zapomniana; zła odpowiedź wyżej nie obniża podstawy, tylko dokłada JEDNO dodatkowe pytanie jako sprawdzenie (najsłabiej znane) — tylko gdy źle odpowiedziane pytanie samo podaje, na czym buduje ("needs" albo "covers"), i tylko stamtąd; w powtórce tylko takie, które uczący się już zna; pytanie, które niczego nie podaje, nie dokłada żadnego (wystarczy slajd z pomocą). Uczący się może pójść dalej bez niego: nic się nie zapisuje.
  get_knowledge_setup pokazuje "settings.implied", a w "cards.implied" całe ustawienie z wartościami domyślnymi, krawędzie z "weight" i pytania z "evidence": false / "alwaysAsk": true (jako @nazwy); check_import zgłasza powyższe ostrzeżenia.
  Pełny przykład (recreatio.cogita.course; „Druga zasada dynamiki” wymaga „Sił”, które wymagają „Kinematyki”; pytanie o drugą zasadę wymienia „Kinematykę” w "needs", więc jego dowód idzie tylko tam, i jest zawsze pytane; pytanie o jednostkę nie jest dowodem):
{"format":"recreatio.cogita.course","kinds":[{"ref":"@fizyka/k/temat","name":"Temat","label":"{name}","fields":[{"key":"name","label":"Nazwa","type":"line"},{"key":"wymaga","label":"Najpierw trzeba znać","type":"ref","multi":true,"prerequisite":"up"}]}],"entities":[{"ref":"@fizyka/kinematyka","kind":"@fizyka/k/temat","data":{"name":"Kinematyka"}},{"ref":"@fizyka/sily","kind":"@fizyka/k/temat","data":{"name":"Siły","wymaga":["@fizyka/kinematyka"]}},{"ref":"@fizyka/newton2","kind":"@fizyka/k/temat","data":{"name":"Druga zasada dynamiki","wymaga":["@fizyka/sily"]}},{"ref":"@fizyka/q/v","kind":"question","data":{"form":"one","prompt":"Ciało przebywa 100 m w 20 s. Jaka jest jego średnia prędkość?","options":["5 m/s","20 m/s","2000 m/s"],"correct":[0],"about":["@fizyka/kinematyka"]}},{"ref":"@fizyka/q/f-ma","kind":"question","data":{"form":"one","prompt":"Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?","options":["3 m/s²","12 m/s²","0,33 m/s²"],"correct":[0],"about":["@fizyka/newton2"],"needs":["@fizyka/kinematyka"],"alwaysAsk":true}},{"ref":"@fizyka/q/jednostka","kind":"question","data":{"form":"one","prompt":"Jaka jest jednostka siły w układzie SI?","options":["niuton","dżul","wat"],"correct":[0],"about":["@fizyka/newton2"],"evidence":false}}],"settings":[{"implied":{"on":true,"weight":0.5,"decay":0.5,"threshold":0.85,"spotCheck":0.1},"dependencies":[{"parent":"@fizyka/sily","child":"@fizyka/newton2","kind":"prerequisite","weight":0.8}]}]}
## Grupy wariantów (2026-12-06)
GRUPY WARIANTÓW (2026-12-06) — pytania, które sprawdzają to samo, tylko inaczej zapytane. Dobrowolne: bez "group" wszystko działa dokładnie jak dotąd.
  klucz: "group": "<name>" w danych pytania (rodzaj "question") — dowolny tekst, ważny w całej bazie: każde pytanie z tą samą nazwą (bez spacji na brzegach, wielkość liter się liczy) należy do jednej grupy; nic więcej nie trzeba deklarować, żadnych ustawień. Pytanie bez "group" jest grupą z jednego. Grupować można tylko pytania pisane (rodzaj "question"), nie karty szablonów.
  znajomość grupy — liczona, nigdy zapisywana: odpowiedzi zostają przy pytaniu, które zadano; dla każdego wariantu aplikacja łączy zapisane odpowiedzi WSZYSTKICH wariantów w kolejności czasu i odtwarza je zwykłą regułą odstępów. Zatem: o stanie grupy decyduje OSTATNIA odpowiedź na KTÓRYKOLWIEK wariant (dobra odpowiedź na jeden wariant liczy się dla pozostałych; świeży błąd przy jednym wariancie nie jest zakryty starszym sukcesem przy innym — ani średnia, ani najlepszy wariant); następny odstęp rośnie z czasu od poprzedniej odpowiedzi grupy, niezależnie od wariantu (nowy wariant nie zaczyna znowu od krótkich odstępów); dwie odpowiedzi w tej samej chwili liczą się raz (gorsza). Usunięcie "group" przywraca każdemu pytaniu dokładnie jego własną historię — nic do przeliczania, nic nie ginie.
  JEDNA jednostka wszędzie, gdzie liczy się obciążenie uczącego się: powtórki (stos i kolejka mają JEDNO miejsce na grupę — grupa do powtórki to jedna karta, nie trzy), liczba kart do powtórki (przypomnienie, strona startowa, moduł, krajobraz), liczby wieży (razem, znane, wysokość, kolor, zdobycie, koło wiedzy, kropki Strażnika wiedzy) i arena. Znajomość tematu waży każdy z n wariantów przez 1/n — grupa jest jednym świadectwem dla swoich tematów.
  który wariant jest pokazywany, gdy przychodzi kolej grupy (powtórka, arena): ten znany najsłabiej według jego WŁASNYCH odpowiedzi — najpierw wariant nigdy nie odpowiadany, potem ostatnio odpowiedziany źle, potem ten, na który odpowiedziano najdawniej; przy remisie losowo. Powtórka pokazuje tylko warianty zawarte w jej planie. W obrębie jednej rundy albo powtórki wariant już pokazany idzie po wszystkich innych, więc ponowienie po błędzie pokazuje inny wariant, dopóki jakiś zostaje.
  arena i poziomy: arena zadaje JEDNO pytanie z każdej grupy, której uczący się jeszcze nie zna (pytanie bez grupy jest grupą z jednego); po złej odpowiedzi ta sama grupa pyta później INNYM wariantem, dopóki jakiś zostaje (znowu najsłabiej znanym) — dlatego dobrze mieć ich 2–4, a wśród nich łatwiejszy. Procenty poziomów ("pct" reguł, „z jedną poprawką”) liczą grupy, nie pytania; karty wieży = jej grupy. Grupa, której fakty ("fact"/"share", pary, zdania) były już w tej rundzie dobrze odpowiedziane, nie jest pytana.
  kroki przebiegu: krok "question" zadaje DOKŁADNIE pytanie, które wskazuje — także drugie pytanie pokazywane zaraz po błędzie ("onWrong" "check", krawędź "wrong" albo krok pomocy z wariantem tej samej grupy). Grupa decyduje tylko o POMIJANIU: krok jest pomijany jako „już znany”, gdy jego grupa jest znana, dokładnie tak jak dotąd znana karta. Zaraz po złej odpowiedzi grupa nie jest znana, więc drugie pytanie zostaje zadane; po dobrej jest znana, więc późniejszy krok z innym wariantem tej samej grupy zostaje pominięty.
  wiedza wynikająca (settings.implied): grupa jest JEDNYM świadectwem (liczonym raz, ze stanem grupy), nigdy jednym na wariant. "evidence": false przy KTÓRYMKOLWIEK wariancie: cała grupa nie jest świadectwem. "alwaysAsk": true przy KTÓRYMKOLWIEK wariancie: żaden wariant nie jest nigdy pomijany jako wynikający. Takie przełączniki ustawiaj przy wszystkich wariantach (podgląd ostrzega, gdy się różnią). Kontrola wyrywkowa jest losowana raz na grupę. Przewidywania ("predict": true) nigdy się nie liczą, jak dotąd.
  "group" a "fact"/"share": "fact" nazywa pojedynczy fakt wspólny dla kilku pytań — każda odpowiedź jest KOPIOWANA (zapisywana) do historii każdej innej karty pytającej o ten fakt, a podejście pomija karty, których fakty już siedzą; "share" pozwala pytaniom wielokrotnego wyboru, prawda/fałsz i z lukami dzielić zdania lub słowa jako fakty. Żadne z nich nie zmniejsza obciążenia (każda karta zostaje osobną jednostką), a ich kopie zostają zapisane po usunięciu klucza. "group" — dla wariantów jednego kroku; "fact"/"share" — tylko dla pytań, które pytają o nakładające się CZĘŚCI (pary, zdania, luki). Można je łączyć; wewnątrz grupy żadna odpowiedź nie jest kopiowana do innego wariantu (grupa już ją ma).
  podgląd importu i check_import ostrzegają przed: "group", które nie jest tekstem; grupą z jednym wariantem (pewnie literówka w nazwie); wariantami z różnym "about" (grupa sprawdza JEDNĄ rzecz); wariantami różniącymi się "core"; wariantami różniącymi się "evidence" albo "alwaysAsk" (działają na całą grupę). Sprawdzane są tylko grupy, których dotyka import, a istniejące pytania bazy liczą się jako warianty. get_knowledge_setup wymienia grupy w cards.variants: groups (nazwa, warianty i ich tematy jako trwałe nazwy) i units (ile jednostek dają wszystkie karty). get_world_checks zgłasza tower.longConquest, gdy wieża zajmuje więcej niż około 6 minut: jedno pytanie na grupę (albo pytanie bez grupy) × 30 sekund × "time" × "difficulty", średnia wariantów grupy; pytanie bez tych dwóch liczb liczy się jako 30 sekund.
  PORADNIK DLA AUTORA — do jednej grupy należy to, co sprawdza TEN SAM krok rozumienia, tak że kto zna jeden wariant, zna i pozostałe: to samo pytanie z innymi liczbami, słowami lub przykładami; ten sam fakt zapytany z innej strony; drugie pytanie po błędzie w tym kroku; pytania zapasowe na późniejsze powtórki. NIE grupuj: pytań z różnych kroków lub tematów ("about" musi być takie samo); pytania i tego, co trzeba znać najpierw; pytania kluczowego ("core") ze zwykłymi (kluczowe tylko z kluczowymi); głosowań klasy i przewidywań ("use": "lesson", "predict": true); pytań wyraźnie różnej trudności lub rodzaju (rozpoznać wzór i go użyć to dwa kroki). Rozsądna wielkość: 2–4 warianty w grupie (jeden na ścieżce, jeden po błędzie, jeden–dwa zapasowe); więcej niż 6 rzadko pomaga. Nazywaj grupę od wieży i kroku ("newton2/a"); uczący się nigdy nie widzą tej nazwy. Wieżę mierzy się czasem, nie liczbą grup ani pytań: każda grupa liczy się raz, 30 sekund × "time" × "difficulty", niezależnie od liczby wariantów; dobre jest około 4–6 minut (guide-good-world 1.3). Po imporcie sprawdź: get_knowledge_setup cards.variants i get_world_checks (kod tower.longConquest).
  pełny przykład — wieża ze ścieżką z trzech kroków; każdy krok ma pytanie główne, drugie pytanie po błędzie ("onWrong" "check") i zapasowe, zgrupowane według kroku; jej podejście zadaje 3 pytania, nie 9:
{"format":"recreatio.cogita.course","kinds":[{"ref":"@fizyka/k/temat","name":"Temat","label":"{name}","fields":[{"key":"name","label":"Nazwa","type":"line"}]}],"entities":[{"ref":"@fizyka/newton2","kind":"@fizyka/k/temat","data":{"name":"Druga zasada dynamiki"}},{"ref":"@fizyka/q/a-1","kind":"question","data":{"form":"one","prompt":"Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?","options":["3 m/s²","12 m/s²","0,33 m/s²"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/a"}},{"ref":"@fizyka/q/a-2","kind":"question","data":{"form":"one","prompt":"Siła wypadkowa 10 N działa na skrzynię o masie 5 kg. Jakie jest przyspieszenie skrzyni?","options":["2 m/s²","50 m/s²","0,5 m/s²"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/a"}},{"ref":"@fizyka/q/a-3","kind":"question","data":{"form":"one","prompt":"Rowerzysta z rowerem ma masę 80 kg; wypadkowa siła wynosi 40 N. Ile wynosi przyspieszenie?","options":["0,5 m/s²","2 m/s²","3200 m/s²"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/a"}},{"ref":"@fizyka/q/f-1","kind":"question","data":{"form":"one","prompt":"Jaka wypadkowa siła nadaje ciału o masie 3 kg przyspieszenie 4 m/s²?","options":["12 N","0,75 N","7 N"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/f"}},{"ref":"@fizyka/q/f-2","kind":"question","data":{"form":"one","prompt":"Samochód o masie 1000 kg przyspiesza o 2 m/s². Jaka jest wypadkowa siła?","options":["2000 N","500 N","1002 N"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/f"}},{"ref":"@fizyka/q/f-3","kind":"question","data":{"form":"one","prompt":"Piłka o masie 0,5 kg uzyskuje przyspieszenie 20 m/s². Jaka siła na nią działa?","options":["10 N","40 N","20,5 N"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/f"}},{"ref":"@fizyka/q/p-1","kind":"question","data":{"form":"one","prompt":"Siłę działającą na ten sam wózek podwojono. Co dzieje się z przyspieszeniem?","options":["rośnie dwa razy","maleje dwa razy","nie zmienia się"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/p"}},{"ref":"@fizyka/q/p-2","kind":"question","data":{"form":"one","prompt":"Pchasz te same sanki trzy razy mocniej. Jak zmienia się ich przyspieszenie?","options":["rośnie trzy razy","maleje trzy razy","nie zmienia się"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/p"}},{"ref":"@fizyka/q/p-3","kind":"question","data":{"form":"one","prompt":"Silnik łodzi daje połowę dotychczasowej siły wypadkowej. Co dzieje się z przyspieszeniem łodzi?","options":["maleje dwa razy","rośnie dwa razy","nie zmienia się"],"correct":[0],"about":["@fizyka/newton2"],"group":"newton2/p"}}],"flows":[{"ref":"@fizyka/sciezka-newton2","name":"Druga zasada dynamiki","unit":"@fizyka/newton2","start":"krok1","graph":{"nodes":[{"id":"krok1","type":"question","x":0,"y":0,"config":{"of":"@fizyka/q/a-1","onWrong":{"check":"@fizyka/q/a-2","then":"continue"}}},{"id":"krok2","type":"question","x":0,"y":120,"config":{"of":"@fizyka/q/f-1","onWrong":{"check":"@fizyka/q/f-2","then":"continue"}}},{"id":"krok3","type":"question","x":0,"y":240,"config":{"of":"@fizyka/q/p-1","onWrong":{"check":"@fizyka/q/p-2","then":"continue"}}},{"id":"koniec","type":"end","x":0,"y":360,"config":{}}],"edges":[{"from":"krok1","out":"right","to":"krok2"},{"from":"krok1","out":"wrong","to":"krok2"},{"from":"krok2","out":"right","to":"krok3"},{"from":"krok2","out":"wrong","to":"krok3"},{"from":"krok3","out":"right","to":"koniec"},{"from":"krok3","out":"wrong","to":"koniec"}]}}]}
## Warstwy: opowieści (odcinki), laboratoria (arkusze) i media (2026-12-11)
WARSTWY (2026-12-11) — jeden rdzeń świata, kilka dróg przez niego. Rdzeń to wieże (tematy) i grupy pytań ("group"); warstwa podstawowa to dotychczasowy świat (slajdy, przebiegi, pomoc po błędzie — to ona pomaga zawsze, gdy w innej warstwie coś pójdzie źle). Warstwa narracyjna to odcinki ("episodes": słuchowisko, film, opowieść ze slajdów), dalej laboratoria ("worksheets": problem do rozwiązania, na mapie dom do odbudowania; ten sam arkusz można wydrukować). Lekcja to opowieść grana z nauczycielem ("use": "lesson"); osobne zajęcia ("classSessions") są nadal czytane, już nie budowane. Warstwy nigdy nie kopiują treści bazy — wskazują wieże, grupy, slajdy i pytania przez @nazwy. Dobrowolne: dokument bez tych list i bez "scope" działa dokładnie jak dotąd; eksport starej bazy różni się tylko pustymi listami.
  KONTEKST PYTANIA: "scope": "base" (domyślnie — brak klucza to "base", tak jak wszystkie dotychczasowe pytania) | "narrative" | "worksheet" | "class"; "owner": "@nazwa" właściciela — odcinka (narrative), arkusza (worksheet) albo zajęć (class); rodzaj właściciela musi pasować do kontekstu (zapisany jako identyfikator dokumentu, eksportowany jako @nazwa). Pytanie związane z kontekstem (nie "base") MUSI mieć właściciela. Pytanie odcinka albo zajęć MUSI mieć "group" z co najmniej jednym pytaniem "base" (zwykle o tym samym "about") — inaczej import zgłasza błąd; pytanie arkusza (laboratorium) może stać bez grupy albo w grupie bez pytania "base" — wtedy dobra odpowiedź liczy się tylko w tym arkuszu (uwaga, info). "sigFigs": [min, max] (tylko "form": "number") — ile cyfr znaczących przyjąć; poza zakresem odpowiedź jest zła, z uwagą; bez klucza — bez sprawdzania. "class" występuje tylko w starszych zajęciach: pytanie klasy w lekcji to pytanie z "use": "lesson", bez "about" i bez "scope".
  WIEDZA: stan wiedzy liczy się dla GRUPY. Dobra albo zła odpowiedź na pytanie związane liczy się dla grupy dokładnie jak odpowiedź na każde inne jej pytanie — dla wieży, poziomów zdobywania, powtórek i wiedzy wynikającej. Typowo: opowieść pyta o konkretny przypadek (rakieta, załoga ISS, bohater z imieniem), a warstwa podstawowa — o tę samą zasadę na innych danych (winda zamiast rakiety); zasługa przechodzi przez grupę i wiedza wraca potem w powtórkach bazy. Pytanie bez dobrej odpowiedzi (głosowanie, "one"/"many" bez "correct", krok "predict") jest pokazywane i nigdy nie liczone — także w odcinku; przewidywanie z dobrą odpowiedzią (najpierw przewiduj, potem opowieść pokazuje, co się dzieje) jest oceniane.
  NIGDY POZA KONTEKSTEM: pytania "narrative", "worksheet" i "class" nie trafiają do żadnej powtórki, przeglądu, areny, wyrywkowego sprawdzenia, losowania, gry ani zawodów i nie robią kart szablonów; padają tylko w odcinku, arkuszu albo zajęciach, które są ich właścicielem. Krok przebiegu warstwy podstawowej, który wskazuje takie pytanie, jest pomijany i zgłaszany (layer.boundInBaseFlow). Nie wpisuj ich więc do przebiegów ani do "explain" warstwy podstawowej.
  MEDIA ("media"): jeden plik nagrania albo filmu — {"ref": "@…", "name", "mime": "audio/mpeg" | "audio/mp4" | "video/mp4" | …, "duration": sekundy, "size": bajty, "package": "media/plik.mp3"}. Plik jest przechowywany w Recreatio zaszyfrowany jak wszystkie dane (w kawałkach, odtwarzany strumieniowo, także offline, gdy baza jest offline), nigdy jako zewnętrzny link. "duration", "mime" i "size" mierzy przeglądarka przy wgrywaniu — wartości z importu są tylko zapowiedzią i zostają zastąpione; "duration" w dokumencie pozwala sprawdzić znaczniki przed wgraniem. "package" to ścieżka pliku w paczce ZIP; "file" (zaszyfrowany plik) zapisuje aplikacja — nie pisz go.
  PACZKA ZIP: kurs z mediami to jeden plik ZIP: "course.json" (ten dokument) + pliki pod ścieżkami z "package" (np. "media/iss-1.mp3"). Import w aplikacji (Import → plik .zip) czyta course.json, szyfruje i wgrywa każdy plik w przeglądarce, a potem zapisuje wszystko naraz. Zwykły JSON z mediami bez pliku: aplikacja prosi o pliki (dopasowane po nazwie z "package"). Każde wskazane medium musi istnieć w bazie albo w paczce i dać się odczytać — inaczej import jest zablokowany. Dla AI: start_upload przyjmuje także ZIP (POST pliku .zip); check_import sprawdza wtedy course.json i wymienia media, których paczka nie zawiera. Pliki trafiają do Recreatio dopiero, gdy właściciel zaimportuje paczkę w aplikacji.
  ODCINEK ("episodes"): {"ref", "name", "kind": "audio" | "video" | "story" (tylko tekst i slajdy, bez mediów), "description", "towers": ["@wieża", …] (wieże, przez które prowadzi), "media": "@medium" (JEDEN długi plik — wtedy "markers"), "segments", "markers", "checkpoints", "questions"}. Dwa sposoby, oba pełnoprawne: SEGMENTY — wiele krótkich plików (np. 1–1,5 minuty), każdy segment ze swoim "media", grane jeden po drugim jak jeden strumień; JEDEN PLIK ZE ZNACZNIKAMI — "media" odcinka i "markers" w sekundach (segmenty bez "media" są wtedy rozdziałami tego pliku, z "from"/"to"). Nigdy obu naraz. Samo słuchanie nie daje wiedzy — tylko odpowiedzi; „wysłuchane” to tylko postęp. CZEGO WYMAGA I CO WPROWADZA (2026-12-20): "needs": ["@wieża", …] — wieże, które trzeba znać wcześniej; [] = otwarty dla każdego (napisz to, gdy nic nie jest potrzebne); "introduces": ["@wieża", …] — wieże, które wyjaśnia. Widać to na liście, przed startem, na mapie i w panelach tych wież; o co najpierw pyta osoba opowieści: ROZMOWA Z OSOBĄ niżej; samo słuchanie nie zalicza wprowadzonych wież. FORMA: opowieść interaktywna może po drodze pytać i się rozgałęziać, podcast może nie mieć ani jednego pytania — obie są pełne, żadna kontrola nie woli jednej z nich.
  ROZMOWA Z OSOBĄ (2026-12-24): na mapie osoba opowieści ma mały dymek (można z nią teraz porozmawiać) albo małą kłódkę (jeszcze nie). Z kłódką najpierw pyta o to, czego jej opowieść naprawdę potrzebuje, a czego uczący się jeszcze nie wie. "needs" może wskazywać wieże I pojedyncze pytania: "needs": ["@wieża", "@pytanie", …] — wskazane pytanie pada dokładnie takie; dla potrzebnej wieży bez wskazanych pytań osoba bierze jej najszersze pytania (te, które przez "covers" zawierają najwięcej innych), najwyżej trzy. To, na co uczący się gdziekolwiek odpowiedział dobrze i co jeszcze pamięta (powtórka, laboratorium, wyzwanie), jest pomijane; jeśli nic nie zostaje, od początku ma dymek. "needs": [] = otwarty dla każdego; bez "needs" wieże biorą się z przystanków opowieści. Zła odpowiedź nie ma skutków: aplikacja pokazuje dobrą, a pytanie wraca później; można odejść w każdej chwili i zachować to, na co już odpowiedziano. "before": co osoba mówi z kłódką (jedno albo dwa zdania, np. "Zanim porozmawiamy: pokaż mi, co już wiesz."), "welcome": co mówi potem — oba nieobowiązkowe, zwykły tekst, najwyżej ok. 240 znaków; bez nich aplikacja mówi ogólne zdanie. To zastępuje zasadę „początek każdej opowieści jest otwarty dla każdego”.
  SEGMENT: {"id": "s1" (stały w odcinku; bez niego s1, s2 …), "name", "media": "@medium" (segmentowo) albo "from"/"to" (rozdział jednego pliku), "slides": ["@slajd"] (co pokazuje — w odcinku "story" to jego treść), "text": zapis (tekst segmentu odcinka "story"), "links": {"towers": ["@wieża"], "groups": ["nazwa grupy"], "slides": ["@slajd bazy"]}}. "links" mówią, o czym jest ta chwila: z nich powstają pytania punktu kontrolnego, „Posłuchaj jeszcze raz od 14:20” po złej odpowiedzi i kontrola zmian bazy. Grupy to nazwy z "group" pytań (bez @).
  ZNACZNIK ("markers", jeden plik): {"id": "k1", "at": "14:20" (sekunda), "links": jak w segmencie}. Znacznik po końcu pliku ("duration" medium) to błąd (layer.markerPastEnd). Segment albo znacznik bez żadnego linku — uwaga (layer.unlinked).
  PUNKT KONTROLNY ("checkpoints"): {"id": "c1", "after": "s1" (po segmencie) albo "at": "15:00", "name", "groups": ["nazwa grupy", …]}. Bez "groups": wszystkie grupy podlinkowane od poprzedniego punktu (segmenty, znaczniki, pytania), w kolejności pierwszego linku. Uczący się wybiera „Sprawdź, co zostało” albo „Słuchaj dalej” — sprawdzenie to oferta, nigdy przymus. Sprawdzenie pyta grupy po kolei: pytanie TEGO odcinka z tej grupy (scope narrative, owner = ten odcinek), a gdy go nie ma — pytanie "base" grupy. „Słuchaj dalej” przenosi niezadane grupy: przy następnym punkcie najpierw zaległe, potem nowe; PO KAŻDEJ OPOWIEŚCI (2026-12-20) aplikacja sama proponuje trzy możliwości — autor nic do tego nie pisze: (1) wszystkie pytania: po jednym z każdej spotkanej grupy, a do tego grupy wież z "introduces", których opowieść nigdzie nie nazywa; (2) tylko grupy, na które odpowiedziano w opowieści źle albo o które w ogóle nie zapytano — grupa z błędną odpowiedzią zostaje, nawet jeśli potem udało się łatwiejsze pytanie; (3) nic. Po jednym pytaniu na grupę, najpierw wariant jeszcze niepokazany (własny odcinka, potem z bazy); przewidywania i pytania tylko na lekcję — nigdy. Przycisk „Powtórka” przy ukończonym odcinku otwiera ten sam wybór jeszcze raz. Zaległe przetrwają zamknięcie aplikacji i zmianę urządzenia. Po złej odpowiedzi: pomoc z warstwy podstawowej (wyjaśnienie, slajd pomocy, pomoc do znacznika błędu) i „Posłuchaj jeszcze raz od …” — od ostatniego znacznika albo segmentu z tą grupą. Punkt bez grup albo z grupami, których nic wcześniej nie linkuje — ostrzeżenie (layer.checkpointEmpty, layer.checkpointUnlinked).
  PYTANIA ODCINKA ("questions"): [{"question": "@pytanie", "at": "6:10"} albo {"question": "@pytanie", "after": "s2"}] — pytania tego odcinka (scope narrative, owner = ten odcinek) w danej chwili: odtwarzanie staje, pada pytanie, potem gra dalej; pominięte zostaje zaległe jak przy „Słuchaj dalej”. Ich grupy liczą się jako podlinkowane w tej chwili.
  CZAS: liczba sekund (860) albo tekst "m:ss" / "h:mm:ss" ("14:20", "1:02:03"); zapisywany jako sekundy, pokazywany jako m:ss, z dokładnością do sekundy. W odcinku z segmentami czas biegnie od początku pierwszego segmentu przez wszystkie po kolei.
  ARKUSZ ("worksheets") — wydruk jest formą pierwszą (A4, druk do PDF z przeglądarki, osobny klucz odpowiedzi), wersja w aplikacji (najpierw telefon) czyta ten sam dokument; nic nie jest pisane dwa razy: {"ref", "name", "subject", "story": zapis (opowieść ramowa), "data": [{"symbol": "g", "name", "value": 9.81, "unit": "m/s²", "note"}] (wspólne dane całego arkusza — tabela w druku i w aplikacji; pytania mają własne liczby), "phases": [{"id": "p1", "name", "purpose": "review" | "core" | "application" (powtórka | sedno | zastosowanie — kolor w druku i w aplikacji; nieznane → "core"), "intro": zapis, "tasks": […]}]}.
  ZADANIE: {"id": "t1" (stały w arkuszu), "title", "text": zapis, "towers": ["@wieża"], "groups": ["nazwa grupy"], "slides": ["@slajd"], "steps": [{"label": "wypadkowa siła", "question": "@pytanie"}] (wartości pośrednie, każda sprawdzana osobno — pomoc trafia w krok, który się nie udał), "final": "@pytanie" (wartość końcowa), "formula": "@pytanie" (wzór z klocków — pytanie "form": "build"), "hints": ["…"], "solution": zapis (rozwiązanie wzorcowe — tylko w kluczu i po samosprawdzeniu), "selfCheck": true (licz na kartce, wpisz tylko wynik, potem porównaj z rozwiązaniem), "space": 6 (linijki na odpowiedź w druku, domyślnie 4)}. Każde pytanie kroku, wyniku i wzoru ma "scope": "worksheet" i "owner" = ten arkusz.
  OCENA LICZB: "form": "number" z "unit" — jednostki równoważne się liczą (km i m, przedrostki: 1500 kN = 1,5 MN); "tolerance" (z "relative": true — część wartości, 0.02 = 2 %; bez niego — bezwzględnie, w jednostce pytania) przyjmuje zaokrąglenia; "sigFigs": [min, max] — rozsądna liczba cyfr znaczących; "calculator": true | false | zestaw klawiszy — czy obok odpowiedzi stoi kalkulator (klucz "calculator" pytań): pisz go przy każdym pytaniu o liczbę. Wzór z klocków: "form": "build" ("items" po kolei, "extra" zbędne, "preview": "math").
  ZAJĘCIA ("classSessions") — NADAL CZYTANE, JUŻ NIE BUDOWANE (2026-12-26): lekcja to opowieść grana z nauczycielem, odcinek z przebiegiem "use": "lesson" (guide-good-world 1.7). Starsze zajęcia otwierają się dalej: {"ref", "name", "forClass": identyfikator obszaru klasy (opcjonalnie), "items": […]} — lista punktów bez rozgałęzień, które prowadzący pokazuje po kolei; pytania klasy z zajęć liczą się tylko tam, gdzie aplikacja zna ucznia (konto albo link klasy) — anonimowe głosy nigdy.
  PUNKT ZAJĘĆ (dawna składnia; jeden z): {"slides": ["@slajd", …]} · {"flow": "@przebieg", "from": "krok", "to": "krok"} (cała ścieżka wieży albo jej odcinek) · {"episode": "@odcinek", "from": "s1", "to": "s2"} (odcinek albo jego segmenty) · {"worksheet": "@arkusz", "phase": "p2"} (arkusz albo jego faza) · {"question": "@pytanie"} (pytanie klasy: "scope": "class" z "owner" = te zajęcia — liczone dla grupy; albo głosowanie/przewidywanie "use": "lesson" bez dobrej odpowiedzi — bez grupy, nigdy nie liczone); do tego "id": "i1", "towers", "groups", "note" (notatka dla prowadzącego). Linki punktu liczą się też same: wieże slajdów, linki segmentów, zadań arkusza, grupa pytania.
  W ŚWIECIE: opowieść stoi na mapie jako postać, laboratorium jako dom ("mapHints.labs"); wiedzę trzymają tylko wieże, a okienko wieży wymienia opowieści i laboratoria, które ją linkują. Opowieść może prowadzić wokół laboratorium (jej segmenty linkują te same wieże i grupy).
  KONTROLA (podgląd importu, check_import i get_world_checks — te same reguły): błędy ("must" — import zablokowany): layer.boundNoOwner (pytanie związane bez "owner"), layer.ownerMismatch (właściciel nie istnieje albo jest innego rodzaju niż kontekst), layer.otherOwner (odcinek, arkusz albo zajęcia wymieniają pytanie związane z innym właścicielem — usuń je stamtąd albo zmień jego "owner"), layer.boundNoGroup (bez "group"), layer.boundNoBase (grupa bez pytania "base") — przy pytaniu arkusza obie to uwaga (info): liczy się tylko w tym arkuszu, layer.markerPastEnd (znacznik po końcu medium — sprawdzany tylko, gdy jego plik jest dołączony), layer.mediaMissing / layer.mediaUnreadable (medium w ogóle niezadeklarowane, segment albo odcinek "audio"/"video" bez żadnego medium, albo dołączony plik, którego nie da się odczytać), layer.linkGone (link do wieży, grupy, slajdu, pytania albo medium, których nie ma); ostrzeżenia ("should"): layer.checkpointEmpty, layer.checkpointUnlinked, layer.baseChanged (od ostatniego zapisu odcinka, arkusza albo zajęć grupa straciła pytania albo karty wieży zmieniły się co najmniej o 25 % — przejrzyj opowieść i zapisz ją ponownie), layer.boundInBaseFlow; uwaga ("info"): layer.mediaNoFile (zadeklarowane medium, którego plik nie jest jeszcze dołączony), layer.unlinked. Pytania związane nie są „bez wieży”, „nienauczone” ani „błyskowe” z powodu kontekstu, gdy ich grupa ma pytanie "base" w wieży.
  MCP: get_knowledge_setup ma sekcje "media", "episodes" (odcinki), "worksheets" (arkusze) i "classSessions" (zajęcia), stronicowane jak pozostałe (offset/nextOffset), w kształcie tego formatu; "cards.scopes" = {"counts": {"base": n, "narrative": n, "worksheet": n, "class": n}, "owners": [{"owner": "@odcinek", "kind": "episode", "scope": "narrative", "name", "questions": ["@pytanie", …]}], "orphans": ["@pytanie" związane bez istniejącego właściciela]} — kontekst i właściciel każdego pytania związanego. Przewodnik: guide-layers (warstwy, model wiedzy, kiedy która warstwa, jak przenieść istniejący świat).
  EKSPORT: listy "media", "episodes", "worksheets", "classSessions" (puste w bazie bez warstw), "owner" jako @nazwa, media z "package" (eksport z mediami to paczka ZIP z plikami). "_authored" (stan bazy przy ostatnim zapisie odcinka, arkusza albo zajęć — dla layer.baseChanged) zapisuje aplikacja; nie pisz go. Kolejność list w dokumencie jest dowolna: aplikacja zapisuje najpierw media, potem odcinki i arkusze, na końcu zajęcia.
  PRZENOSZENIE ŚWIATA: warstwa podstawowa zostaje bez zmian (wieże, jednostki opowieści z ich przebiegami, slajdy, pytania, grupy); odcinek dostaje segmenty, które wskazują istniejące slajdy i wieże, a konkretne pytanie opowieści staje się wariantem związanym ("scope": "narrative", "owner", ta sama "group" co zasada w bazie). Dokładnie: guide-layers.
  PRZYKŁAD — kompletny "course.json" paczki ZIP z plikami media/iss-1.mp3, media/iss-2.mp3 i media/iss-film.mp4 (dwie wieże ze slajdami, trzy grupy z pytaniem "base" w każdej, odcinek z segmentami i pytaniami, film z jednym plikiem i znacznikami, arkusz z krokiem, wynikiem, wzorem i samosprawdzeniem, lekcja jako opowieść z nauczycielem: głosowanie klasy, wyjaśnienie błędu, slajd, pytanie wieży):
{"format":"recreatio.cogita.course","version":1,"name":"Misja ISS — przykład warstw","kinds":[{"ref":"@warstwy/k/temat","name":"Temat nauki","label":"{nazwa}","fields":[{"key":"nazwa","label":"Nazwa","type":"line"},{"key":"wymaga","label":"Wymaga","type":"ref","to":["@warstwy/k/temat"],"multi":true,"prerequisite":"up"}]},{"ref":"@warstwy/k/slajd","name":"Slajd","label":"{tytul}","fields":[{"key":"tytul","label":"Tytuł","type":"line"},{"key":"tekst","label":"Tekst","type":"markup"},{"key":"o_czym","label":"O czym","type":"ref","to":["@warstwy/k/temat"],"multi":true}]}],"entities":[{"ref":"@warstwy/t/newton2","kind":"@warstwy/k/temat","data":{"nazwa":"Druga zasada dynamiki"}},{"ref":"@warstwy/t/orbita","kind":"@warstwy/k/temat","data":{"nazwa":"Ruch po orbicie","wymaga":["@warstwy/t/newton2"]}},{"ref":"@warstwy/s/newton2","kind":"@warstwy/k/slajd","data":{"tytul":"Siła, masa i przyspieszenie","tekst":"Wypadkowa siła nadaje ciału przyspieszenie: $F = m \\cdot a$. Ta sama siła rozpędza lekkie ciało szybciej niż ciężkie.","o_czym":["@warstwy/t/newton2"]}},{"ref":"@warstwy/s/orbita","kind":"@warstwy/k/slajd","data":{"tytul":"Dlaczego stacja nie spada","tekst":"Stacja spada cały czas — ale leci tak szybko w bok, że Ziemia „ucieka” spod niej. Grawitacja nie znika: zakrzywia tor w okrąg.","o_czym":["@warstwy/t/orbita"]}},{"ref":"@warstwy/s/pomoc-grawitacja","kind":"@warstwy/k/slajd","data":{"tytul":"Grawitacja sięga daleko","tekst":"Na wysokości stacji grawitacja to wciąż ok. 90 % ziemskiej. Astronauta unosi się nie dlatego, że jej nie ma, lecz dlatego, że spada razem ze stacją — tak samo szybko jak ona.","o_czym":["@warstwy/t/orbita"]}},{"ref":"@warstwy/s/pomoc-orbita","kind":"@warstwy/k/slajd","data":{"tytul":"Spadać i nie spaść","tekst":"Bez silników stacja leci dalej w bok, bo nic jej nie hamuje. Grawitacja ściąga ją w dół dokładnie tak szybko, jak Ziemia zakrzywia się pod nią — dlatego stale mija Ziemię.","o_czym":["@warstwy/t/orbita"]}},{"ref":"@warstwy/q/winda","kind":"question","data":{"form":"number","calculator":"basic","prompt":"Winda o masie 800 kg przyspiesza w górę o 1,5 m/s². Jaka wypadkowa siła na nią działa?","answers":["1200"],"unit":"N","tolerance":0.02,"relative":true,"explanation":"$F = m \\cdot a = 800 \\cdot 1{,}5 = 1200$ N.","explain":["@warstwy/s/newton2"],"about":["@warstwy/t/newton2"],"group":"warstwy/sila"}},{"ref":"@warstwy/q/wozek","kind":"question","data":{"form":"one","prompt":"Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?","options":["3 m/s²","12 m/s²","0,33 m/s²"],"correct":[0],"feedback":["Tak: $a = F / m = 6 / 2$.","To iloczyn siły i masy — przyspieszenie to iloraz.","To masa przez siłę — odwrotnie."],"tags":["","mnozy-zamiast-dzielic","odwraca-iloraz"],"explain":["@warstwy/s/newton2"],"about":["@warstwy/t/newton2"],"group":"warstwy/przyspieszenie"}},{"ref":"@warstwy/q/orbita","kind":"question","data":{"form":"one","prompt":"Dlaczego satelita na orbicie nie spada na Ziemię?","options":["Spada, ale leci tak szybko w bok, że stale mija Ziemię","Na tej wysokości nie ma grawitacji","Silniki stale go podtrzymują"],"correct":[0],"feedback":["Tak: grawitacja zakrzywia jego tor w okrąg.","Grawitacja na wysokości ISS to ok. 90 % ziemskiej.","Na orbicie silniki są wyłączone — korekty to rzadkie impulsy."],"tags":["","brak-grawitacji","silniki-podtrzymuja"],"explain":["@warstwy/s/orbita"],"about":["@warstwy/t/orbita"],"group":"warstwy/orbita"}},{"ref":"@warstwy/q/iss-rakieta","kind":"question","data":{"form":"number","calculator":"basic","prompt":"Rakieta z załogą na ISS ma masę 300 t i tuż po starcie przyspiesza o 5 m/s². Jaka wypadkowa siła na nią działa?","answers":["1500"],"unit":"kN","tolerance":0.02,"relative":true,"explanation":"$F = 300\\,000 \\cdot 5 = 1\\,500\\,000$ N = 1500 kN.","about":["@warstwy/t/newton2"],"group":"warstwy/sila","scope":"narrative","owner":"@warstwy/ep/iss"}},{"ref":"@warstwy/q/iss-silniki","kind":"question","data":{"form":"one","prompt":"Załoga wyłącza silniki stacji na orbicie. Co dzieje się ze stacją?","options":["Dalej okrąża Ziemię","Zaczyna spadać prosto w dół","Zatrzymuje się w miejscu"],"correct":[0],"feedback":["Tak — nic jej nie hamuje, a grawitacja dalej zakrzywia tor.","Leci tak szybko w bok, że stale mija Ziemię.","Bez siły hamującej prędkość zostaje."],"tags":["","silniki-podtrzymuja","brak-ruchu-bez-sily"],"about":["@warstwy/t/orbita"],"group":"warstwy/orbita","scope":"narrative","owner":"@warstwy/ep/iss"}},{"ref":"@warstwy/q/ark-sila","kind":"question","data":{"form":"number","calculator":"basic","prompt":"Rakieta o masie 300 t przyspiesza o 4 m/s². Jaka wypadkowa siła na nią działa?","answers":["1200"],"unit":"kN","tolerance":0.02,"relative":true,"sigFigs":[2,4],"about":["@warstwy/t/newton2"],"group":"warstwy/sila","scope":"worksheet","owner":"@warstwy/ark/iss"}},{"ref":"@warstwy/q/ark-przyspieszenie","kind":"question","data":{"form":"number","calculator":"basic","prompt":"Po odrzuceniu zbiorników masa rakiety spada do 200 t, a wypadkowa siła zostaje ta sama (1200 kN). Jakie jest teraz przyspieszenie?","answers":["6"],"unit":"m/s²","tolerance":0.05,"relative":true,"sigFigs":[1,3],"about":["@warstwy/t/newton2"],"group":"warstwy/przyspieszenie","scope":"worksheet","owner":"@warstwy/ark/iss"}},{"ref":"@warstwy/q/ark-wzor","kind":"question","data":{"form":"build","prompt":"Ułóż wzór na przyspieszenie z siły i masy.","items":["$a$","$=$","$F$","$/$","$m$"],"extra":["$\\cdot$"],"preview":"math","about":["@warstwy/t/newton2"],"group":"warstwy/przyspieszenie","scope":"worksheet","owner":"@warstwy/ark/iss"}},{"ref":"@warstwy/q/ark-kapsula","kind":"question","data":{"form":"number","calculator":"basic","prompt":"Ta sama siła 1200 kN działałaby na samą kapsułę o masie 12 t. Jakie byłoby przyspieszenie?","answers":["100"],"unit":"m/s²","tolerance":0.05,"relative":true,"about":["@warstwy/t/newton2"],"group":"warstwy/przyspieszenie","scope":"worksheet","owner":"@warstwy/ark/iss"}},{"ref":"@warstwy/q/lekcja-grawitacja","kind":"question","data":{"form":"one","prompt":"Astronauta unosi się w stacji kosmicznej. Czy działa na niego grawitacja Ziemi?","options":["Tak, prawie tak samo jak na Ziemi","Nie, w kosmosie jej nie ma","Tylko gdy stacja stoi"],"correct":[0],"feedback":["Tak — unosi się, bo spada razem ze stacją.","Grawitacja sięga daleko; na wysokości ISS to ok. 90 %.","Stacja nigdy nie stoi — gdyby stała, spadłaby."],"tags":["","brak-grawitacji","brak-ruchu-bez-sily"],"use":"lesson"}}],"media":[{"ref":"@warstwy/m/iss-1","name":"Misja ISS — część 1: start","mime":"audio/mpeg","duration":84,"package":"media/iss-1.mp3"},{"ref":"@warstwy/m/iss-2","name":"Misja ISS — część 2: orbita","mime":"audio/mpeg","duration":95,"package":"media/iss-2.mp3"},{"ref":"@warstwy/m/iss-film","name":"Misja ISS — film","mime":"video/mp4","duration":240,"package":"media/iss-film.mp4"}],"episodes":[{"ref":"@warstwy/ep/iss","name":"Misja ISS","kind":"audio","description":"Słuchowisko: start rakiety i pierwsza doba na orbicie.","towers":["@warstwy/t/newton2","@warstwy/t/orbita"],"needs":[],"introduces":["@warstwy/t/newton2","@warstwy/t/orbita"],"segments":[{"id":"s1","name":"Start","media":"@warstwy/m/iss-1","links":{"towers":["@warstwy/t/newton2"],"groups":["warstwy/sila","warstwy/przyspieszenie"],"slides":["@warstwy/s/newton2"]}},{"id":"s2","name":"Na orbicie","media":"@warstwy/m/iss-2","links":{"towers":["@warstwy/t/orbita"],"groups":["warstwy/orbita"],"slides":["@warstwy/s/orbita"]}}],"checkpoints":[{"id":"c1","after":"s1","name":"Po starcie"},{"id":"c2","after":"s2","name":"Na orbicie"}],"questions":[{"question":"@warstwy/q/iss-rakieta","after":"s1"},{"question":"@warstwy/q/iss-silniki","at":"2:30"}]},{"ref":"@warstwy/ep/iss-film","name":"Misja ISS — film","kind":"video","towers":["@warstwy/t/newton2","@warstwy/t/orbita"],"needs":["@warstwy/t/newton2"],"introduces":["@warstwy/t/orbita"],"media":"@warstwy/m/iss-film","segments":[{"id":"start","name":"Start","from":"0:00","to":"1:50"},{"id":"orbita","name":"Orbita","from":"1:50","to":"4:00"}],"markers":[{"id":"k1","at":"0:40","links":{"towers":["@warstwy/t/newton2"],"groups":["warstwy/sila"],"slides":["@warstwy/s/newton2"]}},{"id":"k2","at":"2:10","links":{"towers":["@warstwy/t/orbita"],"groups":["warstwy/orbita"],"slides":["@warstwy/s/orbita"]}}],"checkpoints":[{"id":"c1","at":"1:50","name":"Po starcie"},{"id":"c2","at":"3:50","groups":["warstwy/orbita"]}]},{"ref":"@warstwy/ep/lekcja","name":"Lekcja: Misja ISS","kind":"story","description":"Tylko z nauczycielem: głosowanie, wyjaśnienie, pytanie sprawdzające.","towers":["@warstwy/t/orbita"],"needs":["@warstwy/t/newton2"],"introduces":["@warstwy/t/orbita"],"flow":"@warstwy/f/lekcja"}],"worksheets":[{"ref":"@warstwy/ark/iss","name":"Misja ISS — arkusz","subject":"fizyka","story":"Jesteś inżynierem lotu. Zanim rakieta wystartuje do stacji, sprawdź jej liczby.","data":[{"symbol":"g","name":"przyspieszenie ziemskie","value":9.81,"unit":"m/s²"},{"symbol":"m","name":"masa rakiety przy starcie","value":300,"unit":"t"}],"phases":[{"id":"p1","name":"Start","purpose":"core","intro":"Druga zasada dynamiki: $F = m \\cdot a$.","tasks":[{"id":"t1","title":"Siła i przyspieszenie","text":"Rakieta przyspiesza o 4 m/s², potem odrzuca zbiorniki.","towers":["@warstwy/t/newton2"],"groups":["warstwy/sila","warstwy/przyspieszenie"],"steps":[{"label":"wypadkowa siła","question":"@warstwy/q/ark-sila"}],"final":"@warstwy/q/ark-przyspieszenie","formula":"@warstwy/q/ark-wzor","hints":["Najpierw zamień tony na kilogramy."],"solution":"$F = 300\\,000 \\cdot 4 = 1\\,200\\,000$ N; $a = 1\\,200\\,000 / 200\\,000 = 6$ m/s².","space":6}]},{"id":"p2","name":"Kapsuła","purpose":"application","tasks":[{"id":"t2","title":"Sama kapsuła","text":"Policz na kartce, wpisz tylko wynik i porównaj z rozwiązaniem.","towers":["@warstwy/t/newton2"],"groups":["warstwy/przyspieszenie"],"steps":[],"final":"@warstwy/q/ark-kapsula","solution":"$a = 1\\,200\\,000 / 12\\,000 = 100$ m/s².","selfCheck":true}]}]}],"flows":[{"ref":"@warstwy/f/lekcja","name":"Lekcja: Misja ISS","use":"lesson","look":"reading","start":"glosowanie","graph":{"nodes":[{"id":"glosowanie","type":"question","x":0,"y":0,"config":{"of":"@warstwy/q/lekcja-grawitacja","predict":true}},{"id":"pomoc1","type":"show","x":200,"y":60,"config":{"of":"@warstwy/s/pomoc-grawitacja","remedial":true}},{"id":"orbita","type":"show","x":0,"y":120,"config":{"of":"@warstwy/s/orbita"}},{"id":"sprawdz","type":"question","x":0,"y":240,"config":{"of":"@warstwy/q/orbita"}},{"id":"pomoc2","type":"show","x":200,"y":300,"config":{"of":"@warstwy/s/pomoc-orbita","remedial":true}},{"id":"koniec","type":"end","x":0,"y":360,"config":{}}],"edges":[{"id":"e1","from":"glosowanie","out":"right","to":"orbita","in":"in"},{"id":"e2","from":"glosowanie","out":"wrong","to":"pomoc1","in":"in"},{"id":"e3","from":"pomoc1","out":"next","to":"orbita","in":"in"},{"id":"e4","from":"orbita","out":"next","to":"sprawdz","in":"in"},{"id":"e5","from":"sprawdz","out":"right","to":"koniec","in":"in"},{"id":"e6","from":"sprawdz","out":"wrong","to":"pomoc2","in":"in"},{"id":"e7","from":"pomoc2","out":"next","to":"koniec","in":"in"}]}}]}

## Odcinki na przebiegach i media na slajdach (2026-12-13)
ODCINKI NA PRZEBIEGACH (2026-12-13) — odcinek można odtwarzać PRZEZ PRZEBIEG: interaktywna opowieść (albo audiobook) ze slajdów z narracją, muzyką, obrazami i filmem, tekst podświetlany w rytm nagrania (karaoke), drogi, które się rozchodzą i schodzą, i pytania, na które uczący się odpowiada w imieniu postaci. Przebieg to zwykły przebieg ("flows", graf kroków z wyjściami — te same kroki, wyjścia, wybory, warunki, wartości i kroki pomocy); wszystko nowe to klucz w "config" kroku albo przy odcinku. W aplikacji czytany jako tekst (tryb czytania) albo słuchany jako audiobook (tryb słuchania). Odcinki z segmentami (wyżej) działają bez zmian. Media są nieobowiązkowe: sam JSON jest pełną opowieścią (tryb czytania); pliki dołącza się później (zob. NAJPIERW JSON). Jak napisać dobrą opowieść: guide-stories (część 12); krótki przykład zapisu: example-story.
  POWIĄZANIE: odcinek wskazuje swój przebieg — {"ref": "@…/ep/x", "kind": "story" | "audio" | "video", "flow": "@…/f/x", "towers", "checkpoints", "pause": 1.2} — to powiązanie jest źródłem prawdy. Przebieg powinien też mieć "use": "episode" (także "odcinek" / "folge"): tak oznaczony przebieg jest przebiegiem odcinka, nawet zanim odcinek go wskaże, a jego "unit" jest pomijane. Gdy jest "flow", "segments", "markers" i pytania w czasie ("questions") odcinka nie są odtwarzane (pomiń je). "kind": "story" = najpierw czytanie (nagranie nieobowiązkowe), "audio" / "video" = najpierw słuchanie (każdy mówiony krok powinien mieć nagranie). "pause": sekundy (0–10, domyślnie 1) między dwoma krokami w trybie słuchania. "image" + "alt": obraz samej opowieści (medium lub grafika, "@nazwa"), na jej karcie na liście odcinków i w module strony „Wybór nauki" — jak "brief": {"image"} warsztatu; obrazy i dźwięk pojedynczych slajdów można też dodać ręcznie w odtwarzaczu (⋯) albo w edytorze przebiegu. PRZEBIEG ODCINKA NIE JEST ŚCIEŻKĄ WIEŻY: nie jest linią na mapie świata, nie jest ścieżką jednostki, samo przejście niczego nie zdobywa (liczą się tylko odpowiedzi, dla swoich grup), nie wchodzi do światów klasy, a kontrole ścieżek do samodzielnej nauki (path.*, line.ticket, fork.*, mistakeTag.*, kontrole linii mapy) go nie dotyczą — ma własne kontrole (story.*). Slajdy pomocy bazy nigdy nie są z niego brane.
  PYTANIA W PRZEBIEGU ODCINKA: krok "question" może zadać pytanie TEGO odcinka ("scope": "narrative", "owner": "@odcinek" — bez layer.boundInBaseFlow) albo dowolne pytanie bazy; pytanie opowieści innego właściciela to błąd (story.otherOwner). Odpowiedzi liczą się dokładnie jak wszędzie (dla grupy pytania, z "via" = przebieg); wybory ("choice") i przewidywania ({"type": "question", "config": {"of": "@…", "predict": true}} — nie ma typu kroku "predict") nigdy się nie liczą. W przebiegu odcinka pytanie, które uczący się już umie, NIE jest pomijane (dialog zostaje cały). Wyjścia jak w każdym przebiegu: "right", "wrong", "wrong:<tag>", "partial", "rightOnRetry", "pick:<i>" oraz "o0", "o1", … dla opcji wyboru; slajd-reakcja po wyjściu to zwykły krok "show" z własnym nagraniem; W OPOWIEŚCI PYTANIE NIGDY NIE PADA DWA RAZY W TEJ SAMEJ POSTACI (to brzmi nienaturalnie): druga próba zadaje INNE pytanie tej samej "group" — inny wariant, to samo powiedziane przez inną postać albo łatwiejsze pytanie krok po kroku: "wrong" → slajd pomocy → drugi krok pytania z tym innym pytaniem; jego "right" prowadzi dalej, jego "wrong" (druga porażka) — do slajdu, w którym inna postać rozwiązuje zadanie, i opowieść idzie dalej. Bez skrótu "retry", bez "onWrong" z "then": "retry", bez krawędzi z powrotem do tego samego kroku pytania, bez dwóch kroków z tym samym pytaniem (story.questionRepeated); gdyby przebieg mimo to wrócił do tego samego kroku pytania, odtwarzacz zada inny, jeszcze niepokazany wariant grupy (najpierw pytanie odcinka, potem pytanie bazy), a bez niego to samo pytanie. Ślepa uliczka wyboru prowadzi do slajdu i z powrotem do wyboru. PRZEBYTA DROGA JEST NIEDOSTĘPNA: w przebiegu odcinka każdy "choice" jest domyślnie "once" — po powrocie do wyboru opcje już wybrane stoją przekreślone i nieaktywne („już sprawdzone”, przy czytaniu i słuchaniu), wybrać można tylko pozostałe; zapamiętane z miejscem uczącego się i łączone między urządzeniami, czyszczone, gdy odcinek zaczyna się od nowa; gdy przebyto wszystkie opcje, wszystkie znów są dostępne (nigdy ślepy zaułek). "once": false przy kroku zostawia każdą opcję wybieralną; "once": true włącza to w zwykłym przebiegu. Dlatego opcja, która prowadzi dalej, nie powinna wracać do wyboru (story.choiceWayOnTaken).
  LINKI I PUNKTY KONTROLNE: kroki same linkują grupy — krok pytania grupę swojego pytania, krok slajdu swój slajd i to, o czym slajd jest (jego pola-odwołania i "about"); "links": {"towers": ["@wieża"], "groups": ["nazwa grupy"], "slides": ["@slajd"]} w config kroku dodaje więcej. "checkpoints": [{"id": "c1", "after": "<id kroku>", "name", "groups"}] — "after" to ID KROKU powiązanego przebiegu (nie "at"); bez "groups" punkt kontrolny proponuje każdą grupę, którą droga uczącego się podlinkowała od poprzedniego punktu. Oferta i przenoszenie dalej jak w odcinkach z segmentami, tak samo jak wybór trzech możliwości po opowieści; „Posłuchaj jeszcze raz” po złej odpowiedzi wraca do ostatniego przebytego kroku, który podlinkował nieudaną grupę.
  KLUCZE KROKU (w "config" kroku; "audio" … "speaker" mogą też stać w danych wpisu-slajdu, który krok pokazuje — wygrywa klucz kroku; "at" i "links" tylko przy kroku): "audio": "@medium" (narracja albo dialog tego kroku; przy pytaniu, wyborze albo przewidywaniu — przeczytane pytanie) · "music": "@medium" (muzyka w tle od tego kroku, przez kolejne kroki, aż do innego "music" albo "music": null; ściszana pod narracją) · "video": "@medium" (film w slajdzie; show/line) · "image": "@medium" + "alt": "co pokazuje obraz" (obraz rastrowy albo SVG na slajdzie, obok rysunku albo zamiast niego; "alt" jest potrzebny uczącym się bez obrazu — story.imageNoAlt) · "sync": [{"t": [od, do], "text": "…"}] (karaoke, zob. SYNCHRONIZACJA) · "syncFile": "media/x.vtt" (plik WebVTT w paczce) · "at": "m:ss" (początek kroku w jednym długim nagraniu odcinka, zob. JEDEN PLIK) · "speaker" (dawny klucz, nadal czytany, nic nie pokazuje: kto mówi, stoi w tekście — „Anna: …”) · "links" (zob. wyżej). Każde medium to pozycja "media" wskazana przez @nazwę.
  KTO MÓWI: mówi to sam tekst slajdu, z dwukropkiem („Anna: …”); nad slajdem nie ma linii z mówiącym i nie ma osobnego rodzaju dla postaci (guide-good-world 1.5). Autor dba o to, żeby osoba miała wszędzie to samo imię i ten sam obraz ("image" slajdu). Ze starszych plików nadal czytane, już nie pisane: "speaker": "@postać" przy kroku i wpisy postaci z portretem w "image". Krok "line" ("character" z "of", dymek) działa dalej.
  MIEJSCE W TEKŚCIE (2026-12-26; w każdym tekście bazy, także w tekście nagrania): "[[słowa|map:szerokość,długość]]", np. "[[Kock|map:51.6417,22.4417]]" — najpierw szerokość, kropka dziesiętna; opcjonalnie przybliżenie ("@12") i nazwa na mapie, gdy tekst ją odmienia ("[[Kocku|map:51.6417,22.4417@12 Kock]]"); albo "[[słowa|map:@wpis]]", gdy wpis ma pole typu "geo". Dotknięcie zatrzymuje opowieść i dźwięk i otwiera tam mapę; po zamknięciu opowieść idzie dalej od tej samej sekundy. Import zgłasza złe współrzędne i nieznane wpisy.
  OBRAZY JAKO MEDIA: pozycja "media" może być obrazem — "mime": "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml" (SVG jest czyszczony w przeglądarce przed zapieczętowaniem: bez skryptów, bez foreignObject, bez obsługi on…=, bez zewnętrznych odnośników), "package": "media/x.webp", bez "duration". Obrazy są przechowywane jak nagrania: zaszyfrowane, w kawałkach, offline razem z bazą; ich pliki dołącza się jak nagrania (nieobowiązkowo, zob. NAJPIERW JSON). Obraz pod "audio" albo nagranie pod "image" jest zgłaszane (story.mediaKind).
  SYNCHRONIZACJA (karaoke): "sync" przypisuje fragmentom tekstu kroku (tekstowi slajdu, treści pytania) czasy w nagraniu kroku — [{"t": [0.0, 2.4], "text": "Klasa stoi w Jaskini Łokietka."}, …], czasy w sekundach (2.4) albo jako tekst ("0:02.4", "00:00:02.400"), na poziomie zdań albo słów, po kolei, bez nakładania się, w granicach długości medium (story.syncOrder, story.pastEnd). Fragmenty są dopasowywane do tekstu po kolei, porównywane są tylko litery i cyfry (wielkość liter, odstępy i interpunkcja się nie liczą); fragment bez dopasowania to ostrzeżenie (story.syncUnmatched) i nigdy nie wstrzymuje odtwarzania. Zamiast "sync" w dokumencie: "syncFile": "media/sowa-03.vtt" — zwykły plik WebVTT w paczce (nagłówek "WEBVTT", wpisy "00:00.000 --> 00:02.400" z nieobowiązkowymi id i ustawieniami; bloki NOTE/STYLE/REGION pomijane, znaczniki jak <v Jan> usuwane, wiersze wpisu łączone); import wczytuje go do "sync", a "syncFile" zostaje jako źródło; uszkodzony VTT to ostrzeżenie (story.vtt). Ponowny import poprawionego VTT zastępuje fragmenty w miejscu. Tryb słuchania podświetla bieżący fragment i podąża za nim; w trybie czytania dotknięcie fragmentu odtwarza od jego początku. Bez "sync": bez podświetlenia.
  JEDEN PLIK: zamiast fragmentu nagrania na krok odcinek może mieć JEDNO długie nagranie — "media": "@medium" przy odcinku (+ "sync" albo "syncFile" z czasami w długim pliku) i przy każdym mówionym kroku "at": "m:ss"; krok gra od swojego "at" do najbliższego większego "at" dowolnego kroku (gałęzie są nagrane w pliku jedna po drugiej), ostatni do końca. Nie mieszaj: gdy odcinek ma "media", kroki mają "at", nie "audio".
  ODTWARZANIE: tryb czytania = odtwarzacz przebiegu z obrazami, filmem, przełącznikiem muzyki i karaoke; tryb słuchania = gra nagranie każdego kroku, a po "pause" odtwarzacz sam przechodzi dalej, pod spodem gra muzyka (ściszona), i ZATRZYMUJE SIĘ przy każdym pytaniu, wyborze, przewidywaniu, chapters, review i detour (grając ich "audio"), czeka na odpowiedź albo dotknięcie, potem idzie dalej wybranym wyjściem. Krok bez nagrania pokazuje swój tekst i czeka na „Dalej” (bez syntezy mowy). Tempo, 10 s wstecz, sterowanie na ekranie blokady. Uczący się może w każdej chwili zmienić tryb; miejsce to krok i sekunda w nim (wznawiane na każdym urządzeniu). Trwałe nazwy wszędzie: ponowny import poprawionego audiobooka (nowe pliki, nowe czasy, te same ref i id kroków) zastępuje media i synchronizację w miejscu i zachowuje miejsce i odpowiedzi każdego uczącego się.
  NAJPIERW JSON, PLIKI NIEOBOWIĄZKOWE: piszesz JSON — tekst, postacie, slajdy, pytania, przebieg odcinka, odcinek i pozycje media jako DEKLARACJE ({"ref", "name", "mime", "package": "media/s01.mp3"}, "duration", jeśli znana) — a właściciel importuje go tak, jak jest. Pliki (nagrania, muzykę, filmy, obrazy, VTT) właściciel dołącza później: w tym samym imporcie JSON (każda pozycja media proponuje swój plik, dopasowany po ścieżce "package" albo nazwie pliku) albo importując ten sam JSON jeszcze raz z plikami. ZIP ("course.json" + pliki pod ich ścieżkami "package" + pliki VTT z "syncFile") jest nadal przyjmowany, ale nigdy nie jest wymagany. Zadeklarowane medium bez pliku to tylko informacja („plik jeszcze nie dołączony”): opowieść działa w trybie czytania, tryb słuchania gra kroki, których nagrania już są. Nie wymyślaj nagrań: zadeklaruj to, co właściciel nagra, i powiedz, jakich plików się spodziewasz. Dla AI: check_import sprawdza sam JSON; z ZIP-em (start_upload) sprawdza też pliki (czytelność, długości, VTT, dopasowanie fragmentów).
  KONTROLE PRZEBIEGÓW ODCINKÓW (podgląd importu, check_import i get_world_checks — jedna implementacja): must — story.flowMissing ("flow" odcinka nie wskazuje żadnego przebiegu), story.unreachable (krok, do którego nie prowadzi żadna droga), story.choiceNoWayOn (każda opcja wyboru wraca do niego), story.otherOwner (krok pytania wskazuje pytanie opowieści innego odcinka; must, ale nie blokuje importu — odtwarzacz pomija ten krok), story.checkpointStep ("after" nie wskazuje kroku przebiegu), story.mediaMissing (krok, slajd, mówiący albo odcinek wskazuje medium, którego w ogóle nie ZADEKLAROWANO w "media"), story.mediaUnreadable (dołączonego pliku nie da się odczytać), story.pastEnd ("at" albo fragment synchronizacji po końcu medium — sprawdzane tylko, gdy plik i jego długość są znane), story.syncOrder (fragmenty nie rosną albo są odwrócone); should — story.noNeeds (odcinek nie podaje "needs" albo "introduces"), story.needsBoth (wieża na obu listach), story.needsKind ("needs" wskazuje wpis, który nie jest ani wieżą z pytaniami, ani pytaniem), story.sayLong ("before" / "welcome" dłuższe niż ok. 240 znaków), story.imageNoAlt, story.wrongNowhere (wyjście "wrong" pytania prowadzi donikąd — bez reakcji, bez drogi dalej), story.syncUnmatched (dla każdego fragmentu niepasującego do tekstu), story.mediaKind (obraz pod "audio", nagranie pod "image" …), story.questionRepeated (to samo pytanie może paść dwa razy: krawędź wraca do jego kroku — także "retry" albo "onWrong" z "then": "retry" — albo dwa kroki je wskazują), story.choiceWayOnTaken (każda droga dalej z wyboru "once" może też wrócić do niego — po powrocie jest już przekreślona); info — story.needsGap (to, co leży bezpośrednio przed wprowadzaną wieżą, nie jest na żadnej z list), story.mediaNoFile (zadeklarowane medium, którego plik nie jest jeszcze dołączony — opowieść i tak da się czytać; plik dołącz później, importując ten sam JSON z plikiem), story.vtt ("syncFile", którego VTT nie jest jeszcze dołączony albo nie dał fragmentów), story.noAudio (mówione kroki bez nagrania w odcinku "audio"), story.musicNeverStops (muzyka włączona i nigdy nie wyłączona), story.branchNoRejoin (gałąź, która nigdy nie wraca do głównej drogi). Zamierzone struktury nie dają uwag: ślepa uliczka wracająca do wyboru, druga próba innym pytaniem tej samej grupy, slajdy-reakcje, gałęzie, które się schodzą. Pytania opowieści zadane w przebiegu własnego odcinka nie są question.untaught, question.noTower, question.flash ani layer.boundInBaseFlow.
  MCP: get_knowledge_setup pokazuje każdy odcinek z jego "flow" (jako @nazwa), każdy przebieg z "use": "episode" oraz "cards.episodeMedia" — dla każdego odcinka {"episode": "@…", "name", "kind", "flow": "@…" albo null, "longFile": "@medium" albo null, "steps" (kroki, które coś pokazują albo o coś pytają; segmenty w odcinku z segmentami), "withAudio" (kroki z zadeklarowanym nagraniem), "withoutAudio", "withSync" (kroki z nagraniem, które mają fragmenty synchronizacji), "syncCoverage" (withSync / withAudio, 0–1, null bez nagrań), "declared" (wskazane media, które są zadeklarowane), "withFile" (z nich te z dołączonym plikiem), "notAttached" (zadeklarowane media, które czekają na plik, jako @nazwy), "duration" (znane dotąd sekundy nagrań: długi plik albo suma różnych fragmentów), "unknownDuration" (fragmenty, których długość nie jest jeszcze znana — zwykle jeszcze bez pliku), "images", "videos", "music" (kroki, które włączają muzykę), "missing" (wskazane, ale niezadeklarowane media)}.
  PISANIE: guide-stories, część 12 — jak napisać dobrą opowieść w tym formacie (etapy do pokazania właścicielowi, początek, stawka, co idzie źle, powód w fabule dla każdego momentu wiedzy, interakcje w roli postaci, drugie próby i ślepe uliczki, rytm słuchowiska, pisanie dla ucha). Krótki przykład zapisu do zaimportowania: example-story (każdy klucz tej części na kilku krokach, media zadeklarowane bez plików).
  PRZYKŁAD — mały "course.json" (do zaimportowania tak, jak jest; jego cztery pozycje media to deklaracje — media/s01.mp3, media/q01.mp3, media/tlo.mp3, media/naciek.webp — których pliki właściciel może dołączyć później): wieża, cztery slajdy, pytanie bazy i pytanie opowieści odcinka w jednej grupie, przebieg odcinka z narracją, muzyką włączoną i wyłączoną, obrazem z alt, fragmentami karaoke, przeczytanym pytaniem, slajdem-reakcją po "right", a po "wrong" slajdem pomocy, potem INNYM pytaniem tej samej grupy (pytaniem bazy) i po drugiej porażce slajdem, w którym przewodnik wyjaśnia, oraz odcinek z "flow" i punktem kontrolnym po kroku:
{"format":"recreatio.cogita.course","version":1,"name":"W jaskini — odcinek na przebiegu","kinds":[{"ref":"@jaskinia/k/temat","name":"Temat nauki","label":"{nazwa}","fields":[{"key":"nazwa","label":"Nazwa","type":"line"}]},{"ref":"@jaskinia/k/slajd","name":"Slajd","label":"{tytul}","fields":[{"key":"tytul","label":"Tytuł","type":"line"},{"key":"tekst","label":"Tekst","type":"markup"},{"key":"o_czym","label":"O czym","type":"ref","to":["@jaskinia/k/temat"],"multi":true}]}],"entities":[{"ref":"@jaskinia/t/wapien","kind":"@jaskinia/k/temat","data":{"nazwa":"Wapień i kwas"}},{"ref":"@jaskinia/s/naciek","kind":"@jaskinia/k/slajd","data":{"tytul":"Naciek","tekst":"Przewodnik świeci latarką na naciek. Skąd się tu wziął? — pyta Jan.","o_czym":["@jaskinia/t/wapien"]}},{"ref":"@jaskinia/s/dobrze","kind":"@jaskinia/k/slajd","data":{"tytul":"Właśnie tak","tekst":"— Właśnie tak — kiwa głową przewodnik. — Deszcz niesie dwutlenek węgla i powoli rozpuszcza skałę.","o_czym":["@jaskinia/t/wapien"]}},{"ref":"@jaskinia/s/pomoc","kind":"@jaskinia/k/slajd","data":{"tytul":"Pomyśl o deszczu","tekst":"Adrian szepcze: — Pomyśl, co deszcz zabiera z powietrza, zanim wsiąknie w skałę.","o_czym":["@jaskinia/t/wapien"]}},{"ref":"@jaskinia/s/wyjasnia","kind":"@jaskinia/k/slajd","data":{"tytul":"Przewodnik wyjaśnia","tekst":"— Deszcz zabiera z powietrza dwutlenek węgla — mówi przewodnik. — Taka woda to słaby kwas. Przez tysiące lat rozpuściła tę skałę.","o_czym":["@jaskinia/t/wapien"]}},{"ref":"@jaskinia/q/deszcz","kind":"question","data":{"form":"one","prompt":"Co sprawia, że woda deszczowa rozpuszcza wapień?","options":["Rozpuszczony w niej dwutlenek węgla","Sól z powietrza","Niska temperatura"],"correct":[0],"feedback":["Tak: woda z CO₂ to słaby kwas.","W deszczu prawie nie ma soli.","Zimno nie rozpuszcza skały."],"about":["@jaskinia/t/wapien"],"group":"jaskinia/rozpuszczanie"}},{"ref":"@jaskinia/q/jan-naciek","kind":"question","data":{"form":"one","prompt":"Przewodnik: Jan, co wydrążyło tę jaskinię?","options":["Woda deszczowa z dwutlenkiem węgla","Lawa wulkanu","Ludzie z kilofami"],"correct":[0],"feedback":["Tak — przez tysiące lat.","W Ojcowie nie było wulkanów.","To naturalna jaskinia."],"about":["@jaskinia/t/wapien"],"group":"jaskinia/rozpuszczanie","scope":"narrative","owner":"@jaskinia/ep/jaskinia"}}],"media":[{"ref":"@jaskinia/m/s01","name":"Naciek — narracja","mime":"audio/mpeg","duration":6,"package":"media/s01.mp3"},{"ref":"@jaskinia/m/q01","name":"Pytanie przewodnika","mime":"audio/mpeg","duration":4,"package":"media/q01.mp3"},{"ref":"@jaskinia/m/tlo","name":"Kapanie wody","mime":"audio/mpeg","duration":60,"package":"media/tlo.mp3"},{"ref":"@jaskinia/m/naciek","name":"Naciek w świetle latarki","mime":"image/webp","package":"media/naciek.webp"}],"flows":[{"ref":"@jaskinia/f/jaskinia","name":"W jaskini","use":"episode","look":"reading","start":"naciek","graph":{"nodes":[{"id":"naciek","type":"show","x":0,"y":0,"config":{"of":"@jaskinia/s/naciek","audio":"@jaskinia/m/s01","music":"@jaskinia/m/tlo","image":"@jaskinia/m/naciek","alt":"Latarka oświetla biały naciek na ścianie jaskini","sync":[{"t":[0,2.6],"text":"Przewodnik świeci latarką na naciek."},{"t":[2.6,5.4],"text":"Skąd się tu wziął? — pyta Jan."}]}},{"id":"pytanie","type":"question","x":0,"y":120,"config":{"of":"@jaskinia/q/jan-naciek","audio":"@jaskinia/m/q01"}},{"id":"pomoc","type":"show","x":200,"y":180,"config":{"of":"@jaskinia/s/pomoc"}},{"id":"znowu","type":"question","x":200,"y":240,"config":{"of":"@jaskinia/q/deszcz"}},{"id":"wyjasnia","type":"show","x":200,"y":300,"config":{"of":"@jaskinia/s/wyjasnia","music":null}},{"id":"dobrze","type":"show","x":0,"y":240,"config":{"of":"@jaskinia/s/dobrze","music":null}},{"id":"koniec","type":"end","x":0,"y":360,"config":{}}],"edges":[{"id":"e1","from":"naciek","out":"next","to":"pytanie","in":"in"},{"id":"e2","from":"pytanie","out":"right","to":"dobrze","in":"in"},{"id":"e3","from":"pytanie","out":"wrong","to":"pomoc","in":"in"},{"id":"e4","from":"pomoc","out":"next","to":"znowu","in":"in"},{"id":"e5","from":"dobrze","out":"next","to":"koniec","in":"in"},{"id":"e6","from":"znowu","out":"right","to":"dobrze","in":"in"},{"id":"e7","from":"znowu","out":"wrong","to":"wyjasnia","in":"in"},{"id":"e8","from":"wyjasnia","out":"next","to":"koniec","in":"in"}]}}],"episodes":[{"ref":"@jaskinia/ep/jaskinia","name":"W jaskini","kind":"story","description":"Klasa w Jaskini Łokietka.","towers":["@jaskinia/t/wapien"],"needs":[],"introduces":["@jaskinia/t/wapien"],"flow":"@jaskinia/f/jaskinia","pause":1,"checkpoints":[{"id":"c1","after":"dobrze","name":"Po jaskini"}]}]}

## Warsztaty: problemy, dowody i wyniki (2026-12-13)
WARSZTATY (2026-12-13) — arkusz („worksheets”) może być warsztatem rozwiązywania problemu z dowolnej dziedziny: zlecenie, materiały (niektóre otwierane później), metody, zadania z wyraźnymi warunkami wstępnymi, sprawdzone ustalenia, wynik i automatyczna ocena. To ten sam rodzaj dokumentu i ta sama lista: każdy klucz WORKSHEET i TASK powyżej zachowuje znaczenie, każdy nowy klucz jest nieobowiązkowy, a stary arkusz jest warsztatem bez krawędzi, ustaleń i wyniku — importuje się, działa, eksportuje i drukuje dokładnie jak dotąd. Import przyjmuje też nazwę listy "workspaces" (eksport pisze "worksheets"). Najpierw JSON: media i dzieła Biblioteki nazywa się przez @nazwa, pliki dołącza się później i nigdy nie są wymagane.
  TRZY WARSTWY, TRZY ZADANIA: światy (wieże, grupy, przebiegi) porządkują WIEDZĘ i jej wymagania; odcinki porządkują ZDARZENIA i opowieść; warsztaty porządkują PROBLEMY, DZIAŁANIA, DOWODY i WYNIKI. Warsztat nie uczy wieży od zera — jego metody wskazują wieże i źródła Biblioteki, które tego uczą, a pomoc po błędzie przychodzi z podstawy, jak wszędzie.
  ZLECENIE: "brief": {"role": "kim jest uczący się w tym problemie", "objective": "co ma wyjść", "context": zapis (sytuacja), "constraints": ["…"], "success": ["po czym poznać sukces"]} — sam tekst jest celem; bez "brief" sytuacją jest dawna "story".
  MATERIAŁY: "resources": [{"id": "r-…", "name", "kind": "document" | "passage" | "dataset" | "measurement" | "image" | "diagram" | "reference" | "media" (tylko wskazówka dla wyświetlania), "text": zapis (dokumenty, obserwacje; tabele, ```chart i $…$ dozwolone), "passage": {"work": "@dzieło Biblioteki", "locator": "s. 3"} (miejsce w dziele Biblioteki, czytane jak pytania lekturowe), "media": "@medium" (obraz, dźwięk, film — zadeklarowany w "media"), "graphic": "@grafika", "slides": ["@slajd"], "table": {"columns": ["V [mL]", "pH"], "rows": [[0, 1.2], [12.5, 7.0]]} (zbiory danych, serie pomiarów), "values": [{"symbol", "name", "value", "unit", "note"}] (stałe, zmierzone wartości), "needs": ["t-…", "f-…"] (otwarty dopiero, gdy te zadania są zrobione / ustalenia sprawdzone; puste: od początku)}]. O tym, co widać, decydują obecne klucze, nigdy dziedzina. Dawne "data" zostaje i jest pokazywane jako pierwszy materiał.
  METODY: "methods": [{"id": "m-…", "name", "text": zapis (jak działa metoda), "towers": ["@wieża"], "groups": ["grupa"], "slides": ["@slajd"], "flows": ["@przebieg"], "sources": [{"work": "@dzieło Biblioteki", "locator": "…"}]}] — objaśnienia metod badawczych i narzędzi z odnośnikami do wież i źródeł Biblioteki, które ich uczą. Metody są zawsze otwarte; zadania wymieniają używane w "methods".
  ZADANIA (nowe klucze obok dawnych): "needs": ["t-inne", "f-ustalenie"] (zadania, które muszą być zrobione, i ustalenia, które muszą być sprawdzone wcześniej; "task:x" / "finding:x" rozstrzygają), "uses": ["r-…"] (materiały, z którymi zadanie pracuje — gdy materiał jest jeszcze zamknięty, zadanie też), "methods": ["m-…"], "content": [elementy po kolei], "complete": "answered" (domyślnie, jak dotąd: zrobione, gdy na każde pytanie odpowiedziano raz) | "correct" (zrobione dopiero, gdy każde pytanie jest dobrze; powtórki dozwolone i liczone jako z pomocą), "weight": 2 (w ocenie i w etapie laboratorium na mapie, domyślnie 1). Fazy zostają pojemnikiem zadań; warsztat bez etapów ma jedną fazę.
  ELEMENTY TREŚCI ("content", po kolei; każdy może mieć własne "id"): {"text": zapis, "role": "explain" (domyślnie) | "feedback" | "conclusion", "when": "right" | "wrong"} (informacja zwrotna dotyczy pytania przed nią; wniosek pojawia się po pytaniach), {"slides": ["@slajd"]}, {"question": "@pytanie", "label": "…", "role": "question" | "formula" | "step" | "final", "finding": "f-…"} (odpowiedź zgłasza to ustalenie), {"flow": "@przebieg"} (istniejący przebieg odtwarzany na miejscu), {"resource": "r-…"} (materiał pokazany w treści). Dawne etapy "formula", "steps", "final" padają po treści (jeśli treść już o nie nie pyta), potem jeszcze niezadane pytania ustaleń zadania. W zapisie {{finding:f-…}} pokazuje SPRAWDZONĄ wartość ustalenia.
  USTALENIA: "findings": [{"id": "f-…", "name", "type": "number" | "text" | "choice" | "evidence" | "conclusion" (inne słowa: measurement, quantity, value, calculation → number; fact, observation, date → text; classification, category → choice; source, quote, citation → evidence; claim, interpretation, argument, thesis → conclusion), "task": "t-…" (zadanie, które je daje — wymagane), "question": "@pytanie" (którego odpowiedź je zgłasza), "value" (sprawdzona wartość według autora; inaczej kluczem jest poprawna odpowiedź pytania — dowód może być {"text", "passage": {"work", "locator"}, "lines": [3, 4], "resource": "r-…"}), "take": "period(led1.i)" (co brać ze SCENY pytania — zmierzoną wartość, wartość części, "w3.content.text" to słowa leżące na miejscu; bez tego pytanie interaktywne nie przekazuje nic do odczytania), "unit", "verify": "key" (domyślnie) | "own", "note"}]. Ustalenie z "value" i bez pytania jest dane, gdy jego zadanie jest zrobione (przekazany pomiar, data odczytana z dokumentu).
  ZGŁOSZONE ≠ SPRAWDZONE: to, co wpisał uczący się, zostaje w notatniku ze swoją oceną; dalsze zadania, {{finding:…}} i wynik widzą tylko wartość sprawdzoną — gdy zadanie, które ją daje, jest zrobione, klucz ("value", inaczej poprawną odpowiedź). Zła odpowiedź w jednym zadaniu nigdy nie przechodzi do następnego. "verify": "own" zachowuje własną odpowiedź, gdy została oceniona jako dobra (gdzie dobrych odpowiedzi jest kilka); pytanie bez poprawnej odpowiedzi przyjmuje własne zgłoszenie.
  WYNIK: "deliverable": {"title", "text": zapis (co ma powstać), "needs": ["t-…", "f-…"] (domyślnie: zadania jego ustaleń), "findings": ["f-…"] (zebrane w tej kolejności), "content": [elementy jak w zadaniu — oceniane pytania], "write": true (własny tekst: raport, rekonstrukcja, interpretacja, projekt — zapamiętany, nie oceniany), "model": zapis (wzorcowa odpowiedź, po oddaniu i w kluczu), "space": 10 (linie w druku)}.
  OCENA jest liczona, nigdy pisana: dla każdego pytania pierwsza i najlepsza próba — samodzielnie (dobrze za pierwszym razem, bez podpowiedzi, pomocy i rozwiązania), z pomocą (dobrze inaczej), źle; dla zadania samodzielnie / z pomocą / częściowo / źle / otwarte; całość według "weight" zadań. Odpowiedzi nadal liczą się dla wiedzy przez grupy pytań, jak każda odpowiedź.
  POCHODZENIE (opcjonalnie, przy ustaleniu): "from": ["f-…", "r-…", "t-…", "m-…", "@wpis", {"passage": {"work", "locator"}, "note"}] — na czym ustalenie się opiera: inne ustalenia, materiały, zadania, metody (dozwolony przedrostek "finding:"/"resource:"/"task:"/"method:"), źródło zewnętrzne jako "@nazwa" albo fragment Biblioteki. Uczący się widzi w notatniku łańcuch (co na czym się opiera). "conflicts": ["f-…"] — ustalenia sprzeczne z tym (pokazane po obu stronach; uczący się je waży).
  STATUS WIEDZY (opcjonalnie, przy ustaleniu): "status": "hypothesis" | "observation" | "fact" | "interpretation" | "conclusion" (aliasy: assumption, conjecture → hypothesis; measurement, datum → observation; verified, established → fact; reading, analysis → interpretation; claim, thesis → conclusion) — ustawia autor, niezależnie od „wysłane/sprawdzone"; "confidence": "low" | "medium" | "high" albo odsetek 0–1; "uncertainty": liczba (± w jednostce ustalenia). Bez "status" nic nie jest pokazywane ani wyprowadzane z "type".
  KRYTERIA (opcjonalnie, przy zadaniu albo wyniku) — kilka dobrych rozwiązań, oceniane tylko automatycznie: "criteria": [{"id": "k-…", "name", "weight": 1, "required": false, "when": {…}, "met": markup, "unmet": markup}] albo {"items": [...], "minimum": n | "score": 0–1}. Zaliczone, gdy spełnione jest każde "required" i co najmniej "minimum" kryteriów albo odsetek "score" wag (bez obu: wszystkie). "when" (wszystko ustawione musi zachodzić; "any": [warunki] — wystarczy jedna alternatywa): "finding": "f-…" (sprawdzone; z "grade": "right" — własny wpis był dobry), "range": [od, do] (własna liczba ustalenia, inaczej sprawdzona wartość; null = strona otwarta; "unit" do porównania z jednostkami), "keywords": {"words": ["a|b", …], "min": n} (we własnym wpisie ustalenia — bez "finding": we własnym tekście wyniku; podobna pisownia się liczy), "item": "<id elementu>" albo "question": "@q" (dobra odpowiedź w tej części; "independent": true = za pierwszym razem bez pomocy), "assembled": {"ids": ["f-…"], "min": n, "section": "s-…"}, "before": ["f-a", "f-b"] (w złożonym wyniku). Wyniki widać po zakończeniu części; kryteria są w kluczu, nigdy na arkuszu.
  SKŁADANIE WYNIKU (opcjonalnie): "sections": [{"id": "s-…", "title", "text", "accepts": [statusy, rodzaje ustaleń albo "resource"], "min", "max"}] — uczący się układa w sekcjach sprawdzone ustalenia (nigdy niesprawdzony wpis) i dostępne materiały, we własnej kolejności; "pick": true — jedna lista według własnego wyboru zamiast sekcji; "pool": ["f-…", "r-…"] — karty do wyboru (domyślnie wszystkie ustalenia). Złożenie zostaje z postępem na każdym urządzeniu; oddać można dopiero, gdy każda sekcja ma swoje "min".
  ŚCIEŻKA NAUKI ZADANIA (2026-12-13, opcjonalnie) — „Naucz mnie, jak rozwiązać to zadanie": z zadania uczący się otwiera osobistą, najkrótszą ścieżkę przez świat wiedzy i wraca do zadania dokładnie tam, gdzie był (odpowiedzi, materiały, notatnik i ustalenia zostają nietknięte; ścieżka jest zapisywana osobno, pozycja "teach:…"). CZEGO ZADANIE POTRZEBUJE, wyprowadza się samo, nic nowego do pisania: "towers" i "groups" zadania, wieże i grupy jego "methods" oraz jego pytania — ich grupy (pytania BAZY tych grup, nigdy związane, dają wieże przez "about") i ich "about". Przed potrzebnymi wieżami stoją ich wymagania wstępne (pola "prerequisite": "up"), wymagania najpierw; zdobyta wieża zatrzymuje schodzenie. Doprecyzowanie: "teach": {"remove": ["@wieża", "group:…"] (pomiń), "basics": false (bez wymagań wstępnych), "depth": 1 (poziomy wymagań), "off": true (bez ścieżki)} — "teach": false to "off". WIEŻA to tu wpis, o którym ("about") są pytania bazy. Przy każdej wieży uczący się może: sprawdzić (arena z tą jedną wieżą — opanowanie tylko z odpowiedzi), dać się nauczyć (najkrótsza trasa: z przebiegu wieży ("unit") tylko kroki potrzebnych grup z ich slajdami "explain" i pomocą po "wrong"; bez przebiegu slajdy wyjaśnień; potem po jednym pytaniu bazy z każdej potrzebnej grupy jako sprawdzenie — nigdy całe zdobywanie) albo pominąć. Stan: opanowane (zdobyte, z odpowiedzi), przerobione (trasa przejrzana), pominięte — przerobione i pominięte nigdy nie liczą się jako opanowane. ŚCIEŻKA NIGDY NIE UCZY ODPOWIEDZI: nie pokazuje własnych pytań zadania, informacji zwrotnych, wniosków, modelu, rozwiązania ani wartości; pytania bazy z grupy zadania o tej samej odpowiedzi i slajdy z {{finding:…}} są pomijane. Kontrole (tylko zadania z "teach"): workspace.teachTowerUnknown, workspace.teachGroupUnknown, workspace.teachGivesAnswer (should), workspace.teachNothing, workspace.teachCycle (info). Przygotuj świat: przebieg na wieżę z "unit" i krótkimi slajdami wyjaśnień, pytania bazy w grupach używanych przez zadanie, z INNYMI wartościami niż w zadaniu.
  LABORATORIA (2026-12-14, wszystko opcjonalne, niezależne od dziedziny; stary arkusz czyta się i zapisuje jak dotąd): WPROWADZENIE — przestrzeń robocza z "brief" otwiera się raz całym zleceniem na jednej stronie (rola, kontekst, cel, kryteria sukcesu, ograniczenia) z opcjonalną okładką: "brief": {"image": "@medium lub @grafika", "alt": "co pokazuje obraz", "caption"}; potem mapa zadań. MAPA ZADAŃ — rysowana z "needs" (zadania i ustalenia), gdy zadania na sobie budują; uczący się może przełączyć na listę. ORIENTACJA w zadaniu: "orient": {"known": "co już wiemy", "discover": "czego się tu dowiemy", "why": "dlaczego to ważne"} — "known" wymienia też sprawdzone ustalenia potrzebne zadaniu (jako ich zdania), "discover" bez podania to nazwy ustaleń zadania; nic do powiedzenia → brak ramki. ZDANIA: ustalenie staje się w notatniku samodzielnym zdaniem — "statement" (każda odpowiedź), "statementIfRight", "statementIfWrong" (po błędnej odpowiedzi: POPRAWNY, ostrożnie sformułowany wniosek, np. "Poprawka: …"); symbole {{value}} (sprawdzona wartość z jednostką), {{finding:f-id}} (inne ustalenie), {{material:id}} (odnośnik do materiału). Własna odpowiedź zostaje osobno do oceny i stoi drobno obok tylko wtedy, gdy się różni; po odpowiedzi zadanie pokazuje, co trafiło do notatnika. Ustalenie tak/nie lub wyboru bez zdania: workspace.findingNoStatement. WSPÓLNE MATERIAŁY: arkusz z "resources" i bez zadań to zbiór materiałów; inny arkusz tej samej bazy używa materiału przez "@<trwała nazwa arkusza>#<id materiału>" — w "uses" zadania, jako element treści {"resource": "@…#r-…"} albo w tekście jako {{material:@…#r-…}}; rozwiązywane przy otwarciu (jeden krok, tylko do odczytu, otwarte od początku), eksportowane dokładnie jak zapisane. OBRAZY: "image" (+ "alt", "caption") w zleceniu, w zadaniu, w tekstowym elemencie treści (tekst może być wtedy pusty) i "images": [{"image", "alt", "caption"}] w metodzie — media lub grafiki bazy, przez @nazwę. METODY: "kind" (np. technique, instrument, model, rule — jego ikona) i ilustracje; zakładka Metody wyjaśnia dodatkową wiedzę dziedzinową, wieże pozostają osobną ścieżką w kontekście. KAŻDY TEKST, który widzi uczeń (zlecenie z warunkami i kryteriami sukcesu, orientacja, metody, wskazówki, treść, informacje zwrotne, twierdzenia, wynik), pokazuje {{material:…}} jako mały chip z tytułem materiału, który otwiera go na miejscu; nierozwiązany nie pokazuje nic, nigdy nawiasów klamrowych. MATERIAŁY PRZY PYTANIU: karta pytania pokazuje "uses" zadania jako chipy; element treści z pytaniem może je zawęzić własnym "uses" (identyfikatory z "uses" zadania): {"question": "@q", "finding": "f-x", "uses": ["r-data"]}. MAPA ZADAŃ: każde zadanie bez wymagań stoi w górnym rzędzie; otwarte ma znak „Zacznij tutaj". Liczby w tabelach i {{value}} idą za językiem ucznia (przecinek dziesiętny po polsku i niemiecku); zapisane wartości i sprawdzanie odpowiedzi się nie zmieniają („4,5" i „4.5" liczą się tak samo). KONTROLE: should — workspace.findingNoStatement, workspace.imageNoAlt; must — workspace.statementPlaceholder (nieznane {{…}} w twierdzeniu lub innym tekście — poza twierdzeniami tylko {{finding:}} i {{material:}}), workspace.materialUnknown ({{material:}}, "@arkusz#id" lub "uses" pytania, którego nie ma); obraz wskazujący donikąd to layer.linkGone. JEDEN STÓŁ (2026-12-23; jak go używać: guide-workspaces, rozdział 18): arkusz, który pisze "bench", ma zadanie z "goal", "check" albo "lay" lub zadaje pytanie, na które odpowiada się rękami (scena do zbudowania, połączenia albo z celem; pytanie z kodem), stoi na JEDNYM stole dla całego arkusza; jego zadania kładzie się na nim, a zmiana zadania niczego na nim nie zmienia. ARKUSZ: "bench": {"objects": [{"name": "text", "sort": "scene" | "text" | "program" | "python", "label": "…", "drawing": {…} | "program": {…}}], "kits": ["nazwy"], "toolbox": "nazwa" | {…}, "defaults": {…}} — po jego własnych przedmiotach po jednym na stół jego pytań laboratoryjnych (to samo "world": {"bench": "nazwa"} i te same teksty albo te same części dzielą JEDEN przedmiot), potem po jednym na pytanie z kodem; nagłówek przedmiotu to "label", a bez niego etykiety jego tekstów, a bez nich "alt" rysunku; "use": "@lab" + "params" (metoda, rozpisywana przy otwarciu); "requires": ["@x/ark/other"] (zalecane wcześniej: link, nigdy blokada); "targets"; "calculator". ZADANIE: "lay": ["text"] (przedmioty z "bench.objects", pierwszy pokazany pierwszy; bez tego: przedmioty jego pytań laboratoryjnych), "goal" (linie {"when", "label", …} albo tekst łączony &&), "check" ({"use", "params"} albo lista), "targets", "write": true (uczący się pisze do notatnika), "kind": "work" | "questions" | "write" | "mixed" (bez tego: z tego, co zadanie zawiera), "fresh": true (stół jest raz opróżniany, gdy uczący się do niego dochodzi), "alone": true (dawny klucz ostatniego zadania bez pomocy — nadal czytany, już nie pisany: pomoc jest zawsze), "pass": n (bramka: n jego pytań dobrze, liczy się najlepsza odpowiedź; bez tego: wszystkie), "help": {"find": "słowo"} (krok pomocy Szukaj otwiera się z nim), "calculator". Zadanie z liniami celu, "check", "lay" albo "write" to praca na stole — nigdy puste, nigdy ślepy zaułek. Pytanie laboratoryjne zadane gdzie indziej jest stołem z tym jednym zadaniem. KONTROLA: must — workspace.layUnknown (przy "bench": nazwa, której nie ma w "bench.objects"); should — workspace.passTooMany, workspace.requiresUnknown. NARZĘDZIA: tylko te, których potrzebują otwarte zadania — zestaw podrzędny i zadanie wybierają swoją część ("from" dla narzędzi późniejszego zadania; guide-kits 13.3), nigdy całe standardowe pudełko. KAŻDE ZADANIE MOŻNA ZROBIĆ JESZCZE RAZ na pustym stole, na wyższy poziom: zrobione — bez pomocy — bez pomocy i bez błędów; powtórka liczy się po 24 godzinach, najlepszy wynik zostaje; autor nic do tego nie pisze. Każde zadanie sprawdza komputer: pytanie z poprawną odpowiedzią albo cel na stole (get_world_checks: laboratory.noCheck). Po oddaniu wyniku stół uczącego się staje obok "solved" autora (jedno z możliwych rozwiązań) z trzema pytaniami; Pracownia (całe pudełko zestawu, bez celu) otwiera się jako osobne miejsce.
  GRAF: zadania zużywają materiały i ustalenia i dają ustalenia — skierowany graf bez cykli. Zadania bez drogi między sobą można robić w dowolnej kolejności. Zamknięte zadanie zostaje widoczne z tym, czego jeszcze brakuje (zadanie, ustalenie z jego zadaniem, materiał z jego powodami), i z otwartymi zadaniami do zrobienia najpierw. Cykle są błędami.
  IDENTYFIKATORY: "id" materiałów, metod, ustaleń, zadań i elementów treści są lokalne w warsztacie (zwykłe napisy w "needs", "uses", "methods", "findings", "task", "finding", "resource"), jednoznaczne wśród zadań, ustaleń, materiałów i metod, nigdy nie zaczynają się od "~" i nie zawierają "|". Wszystko poza warsztatem nazywa się przez @nazwa (pytania, wieże, slajdy, przebiegi, media, grafiki, dzieła Biblioteki).
  PYTANIA: każde pytanie warsztatu to zwykłe pytanie, zwykle "scope": "worksheet" z "owner" = warsztat, oceniane według formy — liczba + jednostka z "tolerance" i "sigFigs", one/many dla klasyfikacji, lines/label/span na fragmencie dla dowodów, text/date/order/build dla faktów i rekonstrukcji. W "group" z członkiem "base" dobra odpowiedź liczy się dla grupy i jej wieży; bez grupy albo w grupie bez członka "base" — tylko w tym warsztacie (uwaga: layer.boundNoGroup / layer.boundNoBase, info). Można też wskazać pytania bazowe świata (bramka: "pass") — liczą się jak wszędzie.
  DRUK: wydrukowany arkusz pokazuje zlecenie, materiały (tekst, wartości, tabele; fragment jako dzieło + miejsce, media i grafiki po nazwie, „otwarte po” przy zamkniętych), metody, każde zadanie z objaśnieniami, pytaniami, liniami na odpowiedź i wierszem „wymaga”, pustą tabelę ustaleń w notatniku i linie na wynik — nigdy wartości z klucza, informacji zwrotnej, wniosku ani wzorcowej odpowiedzi. Osobny klucz odpowiedzi dodaje poprawne odpowiedzi, wartości kluczowe ustaleń, informacje zwrotne, wnioski, rozwiązania i wzorcową odpowiedź. Stare arkusze drukują się dokładnie jak dotąd.
  KONTROLE (podgląd importu, check_import, get_world_checks): must — workspace.cycle, workspace.unknownNeed, workspace.unknownResource, workspace.unknownMethod, workspace.unknownFinding, workspace.duplicateId, workspace.reservedId, workspace.findingNoTask, workspace.findingNoValue (bez pytania, bez wartości, żaden element go nie wymienia), workspace.findingTake ("take" nazywa coś, czego nie ma w scenie pytania), workspace.findingElsewhere (element jednego zadania zgłasza ustalenie innego), workspace.questionMissing (pytanie treści, którego nie ma), workspace.passageInvalid (fragment Biblioteki bez "work" albo jego "work" to wpis tej bazy, który nie jest dziełem); should — workspace.deliverableEmpty, workspace.findingForm (forma pytania nie pasuje do rodzaju ustalenia), workspace.taskEmpty, workspace.resourceEmpty (materiał, który nic nie pokazuje); info — workspace.findingUnused. Kontrole layer.* arkuszy obowiązują także: odnośniki donikąd layer.linkGone, pytania innego właściciela layer.otherOwner, media materiałów layer.mediaNoFile / layer.mediaUnreadable. Od 2026-12-13 także: must — workspace.unreachable (zadanie albo wynik nigdy się nie otworzy: czeka na cykl, puste zadanie albo ustalenie bez istniejącego zadania), workspace.fromUnknown ("from"/"conflicts" wskazuje coś, czego tu nie ma), workspace.fromCycle (ustalenia przez "from" opierają się na sobie w kółko), workspace.criterionUnknown (kryterium wskazuje coś, czego nie ma), workspace.criterionInvalid (brak warunku, "range"/"grade" bez "finding", od > do, "keywords" bez ustalenia poza wynikiem z "write", "assembled"/"before" bez sekcji), workspace.criteriaImpossible ("minimum" większe niż liczba kryteriów albo "score" przy samych wagach 0); should — workspace.fromLater (opiera się na czymś, co uczący się ma dopiero później), workspace.fromMissing (interpretacja albo wniosek bez "from"), workspace.statusUnknown, workspace.restsOnHypotheses (wniosek tylko na hipotezach), workspace.sectionInvalid (sekcja, której nie da się wypełnić: min > max, nieznane "accepts", za mało pasujących kart); info — workspace.conflictOpen (sprzeczne ustalenia, których nie waży żadna interpretacja ani wniosek).
  MCP: get_knowledge_setup, sekcja "worksheets" (po polsku: "arkusze"), podaje każdy warsztat ze wszystkimi tymi kluczami tak, jak jest zapisany, w kształcie tego formatu.
  PRZEWODNIK: guide-workspaces — jak zaprojektować dobry warsztat rozwiązywania problemu w każdej dziedzinie (zlecenie, materiały otwierane przez ustalenia, metody z wieżami i źródłami, niezależne zadania z wyraźnymi warunkami, ustalenia sprawdzone przed dalszym użyciem, wynik, ocena). Krótki przykład zapisu do zaimportowania: example-workspace.
  PRZYKŁAD — mały "course.json" (do zaimportowania tak, jak jest; obraz jest deklaracją, media/skala.webp, plik nieobowiązkowy): wieża, slajd, trzy grupy z pytaniem "base" w każdej i warsztat z każdym kluczem — zlecenie, dane wspólne, pięć materiałów (procedura, obraz, zbiór danych otwierany po pierwszym zadaniu, wartości wzorcowe, fragment z Biblioteki), metoda, cztery ustalenia (liczba, dany pomiar, klasyfikacja, wniosek z "verify": "own"), dwa niezależne zadania i jedno, które wymaga ustalenia (objaśnienie, wartość {{finding:…}}, informacja zwrotna przy dobrej i złej odpowiedzi, wniosek, "complete": "correct"), oraz wynik z pytaniem, własnym tekstem i wzorcową odpowiedzią:
{"format":"recreatio.cogita.course","version":1,"name":"Deszczówka w ogrodzie — przykład warsztatu","kinds":[{"ref":"@warsztat/k/temat","name":"Temat nauki","label":"{nazwa}","fields":[{"key":"nazwa","label":"Nazwa","type":"line"}]},{"ref":"@warsztat/k/slajd","name":"Slajd","label":"{tytul}","fields":[{"key":"tytul","label":"Tytuł","type":"line"},{"key":"tekst","label":"Tekst","type":"markup"},{"key":"o_czym","label":"O czym","type":"ref","to":["@warsztat/k/temat"],"multi":true}]}],"entities":[{"ref":"@warsztat/t/ph","kind":"@warsztat/k/temat","data":{"nazwa":"Odczyn i pH"}},{"ref":"@warsztat/s/skala-ph","kind":"@warsztat/k/slajd","data":{"tytul":"Skala pH","tekst":"pH poniżej 7 — odczyn kwasowy, 7 — obojętny, powyżej 7 — zasadowy. Każdy stopień w dół to dziesięć razy więcej jonów $H^+$.","o_czym":["@warsztat/t/ph"]}},{"ref":"@warsztat/q/ph-baza","kind":"question","data":{"form":"number","calculator":false,"prompt":"Pasek wskaźnika w soku z cytryny przybrał kolor czerwony odpowiadający pH 2,4. Zapisz pH.","answers":["2,4"],"tolerance":0.1,"explain":["@warsztat/s/skala-ph"],"about":["@warsztat/t/ph"],"group":"warsztat/ph"}},{"ref":"@warsztat/q/odczyn-baza","kind":"question","data":{"form":"one","prompt":"Roztwór ma pH 9. Jaki ma odczyn?","options":["zasadowy","kwasowy","obojętny"],"correct":[0],"feedback":["Tak — powyżej 7.","Kwasowy jest poniżej 7.","Obojętny ma dokładnie 7."],"explain":["@warsztat/s/skala-ph"],"about":["@warsztat/t/ph"],"group":"warsztat/odczyn"}},{"ref":"@warsztat/q/deszcz-baza","kind":"question","data":{"form":"one","prompt":"Dlaczego nawet czysty deszcz ma pH nieco poniżej 7?","options":["Rozpuszcza dwutlenek węgla z powietrza","Zawiera sól z morza","Jest zimny"],"correct":[0],"feedback":["Tak — powstaje słaby kwas węglowy.","Sól nie zmienia odczynu.","Temperatura nie robi z wody kwasu."],"about":["@warsztat/t/ph"],"group":"warsztat/deszcz"}},{"ref":"@warsztat/q/ws-ph","kind":"question","data":{"form":"number","calculator":false,"prompt":"Odczytaj z pomiaru pH próbki A (deszczówka z beczki).","answers":["4,2"],"tolerance":0.1,"about":["@warsztat/t/ph"],"group":"warsztat/ph","scope":"worksheet","owner":"@warsztat/ark/deszczowka"}},{"ref":"@warsztat/q/ws-odczyn","kind":"question","data":{"form":"one","prompt":"Jaki odczyn ma próbka A?","options":["kwasowy","obojętny","zasadowy"],"correct":[0],"feedback":["Tak.","Obojętny ma pH 7.","Zasadowy ma pH powyżej 7."],"about":["@warsztat/t/ph"],"group":"warsztat/odczyn","scope":"worksheet","owner":"@warsztat/ark/deszczowka"}},{"ref":"@warsztat/q/ws-przyczyna","kind":"question","data":{"form":"one","prompt":"Co najlepiej tłumaczy tak niskie pH deszczówki po burzy?","options":["Tlenki siarki i azotu z powietrza nad miastem","Nawóz wapniowy w ogrodzie","Woda z wodociągu"],"correct":[0],"feedback":["Tak — kwaśny deszcz.","Wapń podnosi pH, a nie obniża.","Woda z wodociągu ma odczyn bliski obojętnego."],"about":["@warsztat/t/ph"],"group":"warsztat/deszcz","scope":"worksheet","owner":"@warsztat/ark/deszczowka"}},{"ref":"@warsztat/q/ws-norma","kind":"question","data":{"form":"truefalse","prompt":"Czy deszczówka z beczki nadaje się do podlewania storczyków (pH 5,5–6,5)?","value":false,"about":["@warsztat/t/ph"],"group":"warsztat/odczyn","scope":"worksheet","owner":"@warsztat/ark/deszczowka"}}],"media":[{"ref":"@warsztat/m/skala","name":"Skala barw wskaźnika uniwersalnego","mime":"image/webp","package":"media/skala.webp"}],"worksheets":[{"ref":"@warsztat/ark/deszczowka","name":"Deszczówka w ogrodzie","subject":"chemia","brief":{"role":"Laborant ogrodu botanicznego","objective":"Ustal, czy deszczówka z beczki nadaje się do podlewania storczyków.","context":"Po burzy ogrodnik zebrał deszczówkę do beczki. Storczyki źle znoszą wodę o odczynie poza zakresem pH 5,5–6,5.","constraints":["Masz tylko wskaźnik uniwersalny i pehametr."],"success":["pH odczytane z dokładnością do 0,1","opinia poparta pomiarem i przyczyną"]},"data":[{"symbol":"pH_{min}","name":"najniższe pH dla storczyków","value":5.5}],"resources":[{"id":"r-procedura","name":"Procedura pomiaru","kind":"document","text":"1. Zanurz pasek wskaźnika na 2 s.\n2. Porównaj barwę ze skalą.\n3. Potwierdź pehametrem."},{"id":"r-skala","name":"Skala barw","kind":"image","media":"@warsztat/m/skala"},{"id":"r-pomiary","name":"Pomiary pehametrem","kind":"dataset","table":{"columns":["próbka","pH"],"rows":[["A — beczka",4.2],["B — wodociąg",7.1]]},"needs":["t-odczyt"]},{"id":"r-normy","name":"Wymagania roślin","kind":"reference","values":[{"symbol":"pH","name":"storczyki","value":"5,5–6,5"},{"symbol":"pH","name":"borówki","value":"4,0–5,5"}]},{"id":"r-podrecznik","name":"Podręcznik: kwaśne deszcze","kind":"passage","passage":{"work":"@lib/chemia-podrecznik","locator":"s. 41"}}],"methods":[{"id":"m-ph","name":"Pomiar pH","text":"Wskaźnik daje przybliżenie, pehametr — wynik z dokładnością do 0,1.","towers":["@warsztat/t/ph"],"groups":["warsztat/ph"],"slides":["@warsztat/s/skala-ph"],"sources":[{"work":"@lib/chemia-podrecznik","locator":"s. 38"}]}],"findings":[{"id":"f-ph","name":"pH próbki A","type":"number","task":"t-odczyt","question":"@warsztat/q/ws-ph"},{"id":"f-temp","name":"Temperatura wody","type":"measurement","unit":"°C","task":"t-odczyt","value":18,"note":"podał ogrodnik"},{"id":"f-odczyn","name":"Odczyn próbki A","type":"classification","task":"t-odczyn","question":"@warsztat/q/ws-odczyn","statement":"Próbka A ma odczyn {{value}} (pH {{finding:f-ph}})."},{"id":"f-przyczyna","name":"Przyczyna","type":"conclusion","task":"t-przyczyna","question":"@warsztat/q/ws-przyczyna","verify":"own","statement":"Najbardziej prawdopodobna przyczyna: {{value}}."}],"phases":[{"id":"p1","name":"Badanie","purpose":"core","tasks":[{"id":"t-odczyt","title":"Zmierz pH","uses":["r-procedura","r-skala"],"methods":["m-ph"],"towers":["@warsztat/t/ph"],"groups":["warsztat/ph"],"content":[{"text":"Wykonaj pomiar według procedury."},{"resource":"r-skala"},{"question":"@warsztat/q/ws-ph","label":"pH próbki A","finding":"f-ph"}],"hints":["Barwa pomarańczowa to pH około 4."],"space":2},{"id":"t-odczyn","title":"Nazwij odczyn","needs":["f-ph"],"uses":["r-pomiary"],"towers":["@warsztat/t/ph"],"groups":["warsztat/odczyn"],"complete":"correct","content":[{"text":"Twoje pH: {{finding:f-ph}}."},{"question":"@warsztat/q/ws-odczyn"},{"text":"Dobrze — poniżej 7.","role":"feedback","when":"right"},{"text":"Gdzie na skali leży 7?","role":"feedback","when":"wrong"},{"text":"Im niższe pH, tym bardziej kwasowy roztwór.","role":"conclusion"}]},{"id":"t-przyczyna","title":"Znajdź przyczynę","uses":["r-podrecznik"],"methods":["m-ph"],"towers":["@warsztat/t/ph"],"groups":["warsztat/deszcz"],"weight":2,"content":[{"slides":["@warsztat/s/skala-ph"]},{"question":"@warsztat/q/ws-przyczyna"}]}]}],"deliverable":{"title":"Opinia dla ogrodnika","text":"Napisz dwa zdania: czy podlewać storczyki deszczówką i dlaczego.","findings":["f-ph","f-odczyn","f-przyczyna","f-temp"],"content":[{"question":"@warsztat/q/ws-norma"}],"write":true,"model":"Nie: deszczówka ma pH 4,2 (odczyn kwasowy) przez tlenki siarki i azotu z powietrza; storczyki potrzebują pH 5,5–6,5.","space":6}}]}
"anchors" —wejścia z Biblioteki: {"ref", "name", "work": "@klucz dzieła albo identyfikator", "locator": "s. 45–60" | "s. 1–3; 27–30" | "I q. 2 a. 3; a. 4" | "" (całe dzieło), "entry": "@wpis tej bazy (nie dzieło)", "view": "@widok albo jego nazwa", "note"}
  przy dziele w Bibliotece pojawia się przycisk z nazwą wejścia — tylko dla tych, którzy mogą czytać tę bazę (Biblioteka niczego nie zapisuje); kilka wejść jednego dzieła może dotyczyć całości, początku, końca, także kilku części naraz
  części oddziela „;”; część, która zaczyna się niżej niż poprzednia, należy do jej ramy („I q. 2 a. 3; a. 4” — artykuł 4 tej samej kwestii; „t. 2, rozdz. 1; rozdz. 9” — rozdział 9 tego samego tomu)
"forms" — formularze dodawania (należą do schematu): {"ref", "name", "says", "graph", "keys", "paste", "order"}
  węzeł "pick" — wybór na początek, zostaje dla wszystkich wierszy: "config": {"label", "kinds": ["@rodzaj"], "many", "optional", "value": ["@wpis"]}
  węzeł "entry" — wpis z każdego wiersza: "config": {"kind": "@rodzaj", "also": ["@inny rodzaj"] (rodzaj wybierany przy każdej wartości; na liście przedrostek „Nazwa rodzaju: …”), "label", "many" (kilka w wierszu), "optional": true (może zostać puste — wpisy, do których prowadzi, powstają i bez niego), "reuse": "same|never", "identity": ["pole"],
    "fields": {"pole": {"from": "type|ask|fixed", "value": "tekst"}}} — type: wpisywane w wierszu, ask: ustawiane na początek ("value" — domyślnie), fixed: stała wartość
  krawędź {"id", "from": węzeł, "out": "out", "to": węzeł "entry", "in": klucz pola-odwołania} — wypełnia to pole wpisem z węzła "from";
    kilka krawędzi do pola, które przyjmuje kilka: wartości po kolei według położenia węzłów (z góry na dół); wpis powstaje, gdy w wierszu są wszystkie połączone
  "order": ["id węzła entry"] — kolejność pól w wierszu (Enter, kolumny wklejanej listy); bez niej jak na płótnie
  "keys": {"enter", "ctrlEnter", "shiftEnter"}: "next", "more", "save", "newline", "none"
  "paste": {"columns": "auto", "tab", ";", "=", " - ", "|", ",", "values": ",", ";", "/", "|", "header": true|false}
## Jak aplikacja używa tych danych
  Wiedza: wpisy stoją w „Wpisy” (tabela, drzewo, struktura, macierz, płótno — według widoków), każdy ze swoją stroną (pola, odwołania, kolejność nauki); rodzaje, szablony, widoki i sposoby dodawania — w „Ustawieniach”; wejścia ("anchors") dają przy dziele w Bibliotece i w czytniku przycisk „W Wiedzy”.
  Nauka: szablony robią z wpisów karty (z kluczem „szablon:wpis”); powtórki wybierają z kart i pytają; „Kolejność nauki” pokazuje kolejność nauki; widoki i powtórki z „Filtrem znajomości” pokazują to, co uczący się już może.
  Krajobraz (widok "landscape", na stronie "krajobraz"): z kolejności nauki i znajomości liczy dla każdego wpisu wysokość (dolina, pierścień, góry), z grupowania widoku — kierunek; uczący się wybiera tam, czego się uczyć, ustawia cel (zapisany prywatnie jak postępy), a blokada każe najpierw powtórzyć słabe karty z drogi przed wpisem.
  Czytanie w Nauce: przed pierwszym pytaniem o wpis z "about" stoi „Nowy temat” (tytuł i zapowiedź, „Czytaj dalej”, „Czytaj tekst” do miejsca w źródle), po odpowiedzi — wyjaśnienie; oba według "reading" jego rodzaju, a bez niego — streszczenie albo pierwszy akapit, potem pola z tekstem.
  Odpowiedzi: każda zapisuje się zaszyfrowana w przeglądarce — dla uczącego się i dla obszaru przyjęć kursu (Ustawienia), gdzie nauczyciel widzi „Postępy”; z nich liczy się znajomość kart i wpisów. Serwis nie czyta odpowiedzi; widzi tylko, kiedy następna powtórka i ile kart czeka — na osobę i bazę (do przypomnienia).
  Strony: moduły „Widok” (tabela, drzewo, macierz, mapa), „Powtórka”, „Kurs / opowieść”, „Karta wpisu” czytają bazę tak, jak widzi ją czytelnik strony; uczy się osoba strony (zalogowana — ona sama, bez konta — ta przeglądarka).
  Nagrody ("rewards"): moduły „Punkty i seria” i „Statystyki na żywo” na stronie oraz Nauka (Motywacja „Punkty i nagrody”, Moje postępy → „Nagrody”) liczą z odpowiedzi punkty, serię, cel dnia, poziom i odznaki — na żywo, przy każdej odpowiedzi; nic z tego nie jest zapisywane.
  Inne bazy wiedzy, które korzystają z tej jako źródła, widzą jej rodzaje, wpisy, szablony, powtórki i przebiegi tylko do odczytu; link dla AI i MCP czytają ją bez zmian.
  Inne światy ("@@nazwa:…"): na stronie wpisu i tematu stoi „W innych światach” — karty z nazwą tamtej bazy, jednym zdaniem i stanem uczącego się TAM; link w tekście otwiera taką kartę; zagłębienie w innym świecie gra tamtą opowieść z paskiem „Fizyka › Prawa Newtona › Historia: Chwalebna rewolucja” i wraca na swój krok; w krajobrazie znak portalu przy polu (z bliska) i lista w panelu tematu — bez linii między bazami. To, czego wieża, opowieść albo laboratorium WYMAGA w innej bazie, stoi w jej okienku: „Matematyka: masz tam 25 z 100 wież. Ułamki — ta wieża jest potrzebna i już ją masz.”, z drogą tam i z powrotem.
    Widzi je tylko ten, kto może czytać tamtą bazę (inni nie widzą nic; właściciel widzi „niedostępne”); postęp zapisuje się w bazie, w której powstaje (odpowiedzi w Historii należą do Historii); linki do dalszego czytania w ogóle nie wpływają na tę bazę; wymaganie ("prerequisite": "up", "needs") zatrzymuje wieżę, opowieść albo laboratorium, dopóki uczący się nie ma tamtej wieży, a "covers" pytania dowodzi czegoś tam.
    Zerwane (tamten wpis usunięty, nazwa nieznana) są dla uczących się ukryte, a właściciel widzi je w „Do zrobienia”; usuwając wpis, podgląd mówi, które bazy do niego linkują.
  Kto czyta: ten, kto czyta jej obszar (w obszarze jawnym — każdy); wpisy są szyfrowane kluczem obszaru.
  Import usuwa tylko to, co dokument wymienia z "remove": true — albo, z "wholeWorld": true w nagłówku, wszystko z bazy (albo z jej "part"), czego nie ma w pliku — podgląd pokazuje każde, i nie dotyka odpowiedzi ani postępów: nowa karta zaczyna bez historii, a karta, której poprawna odpowiedź się zmieniła, zaczyna historię od nowa (zmiana wag "tests" historii nie zmienia).
  Dróg do pytań ("paths") już nie ma (2026-12-20). Lista jest pomijana z jednym ostrzeżeniem; istniejących aplikacja nigdzie nie pokazuje, usuwa je następny import całego świata ("wholeWorld") albo pojedynczo {"ref": "@…", "remove": true}. Przez kilka wież prowadzi opowieść ("episodes").
```
<!-- app:cogita-json:end -->

## Dodatek C — Rodzaje gotowych schematów (z plików)

<!-- app:template-kinds:start -->
```text
## templates/cogita/wywod.json — Opis dzieła — kroki (wywód, przebieg) i elementy stałe
### "@wywod/krok" — Krok wywodu, etykieta {tresc}
- "rola" — Rola (choice; do wyboru: "pytanie", "odpowiedz", "argument", "zarzut", "sedcontra", "replika", "rozroznienie", "przyklad", "wniosek", "opis", "streszczenie", "czesc", "watek", "wydarzenie", "etap"): Co ten krok robi w dziele. W tekście, który dowodzi: Pytanie (teza kończy się „?”), Odpowiedź — teza autora, Argument — racja za tym, pod czym stoi, Zarzut — racja przeciw, Sed contra, Odpowiedź na zarzut, Rozróżnienie, Przykład, Wniosek. W tekście, który opowiada albo opisuje: Wątek (początek równoległej struktury: budowa utworu, chronologia, rozwój postaci), Część utworu (rozdział, scena), Wydarzenie, Etap (etap rozwoju), Opis, Streszczenie. Listę można rozszerzać — każda nowa możliwość to nowa pozycja, nie nowy schemat.
- "miejsce" — Miejsce w dziele (ref; z miejscem; → work): Dzieło z Biblioteki i miejsce kroku w jego układzie miejsc: „s. 46–47”, „I q. 2 a. 3 arg. 1”, „rozdz. 3”. Początek struktury: cały zakres (np. „s. 45–60”). Bez miejsca — całe dzieło. Przesłanka, której autor nie wypowiada wprost: bez wartości.
- "tresc" — Treść (blocks): Pierwsze zdanie to teza kroku — własnymi słowami, najwyżej 200 znaków, bez miejsca w nawiasie. Dalej krótkie streszczenie. Tekstu źródła się tu nie przepisuje; dosłowny fragment idzie do pola „Ważny fragment”. Własna ocena to osobny Komentarz.
- "fragment" — Ważny fragment (text): Najważniejsze zdanie (najwyżej trzy) z tego miejsca — dokładnie tak, jak w tekście, bez cudzysłowu. Z niego i z tezy powstają karty: które fragmenty należą do których tez.
- "nalezy" — Należy do (ref; kilka; → @wywod/krok; struktura up): Krok bezpośrednio wyżej: pytanie, na które ten krok odpowiada; teza, którą wspiera albo atakuje; zarzut, na który odpowiada; rozdział, w którym jest wydarzenie; wątek, do którego należy. Krok może należeć do kilku struktur naraz (wydarzenie w rozdziale i w chronologii). Puste tylko na początku struktury.
- "elementy" — Elementy stałe (ref; kilka; → @wywod/element): Elementy stałe dzieła, o których ten krok mówi albo których używa: pojęcie (np. wolność w tym tekście), postać, miejsce.
- "czas" — Czas opowieści (number): Tylko w opowieści: kolejność w czasie samej historii (1 — najwcześniej; to samo, gdy dzieje się naraz). Wspomnienie z końca książki, które opowiada o dzieciństwie, ma mały numer. Według tego pola układa się widok „Wywód — w czasie opowieści”.
- "nr" — Nr w tym samym miejscu (number): Tylko gdy kilka kroków pod tym samym krokiem ma to samo miejsce (np. pięć dróg w „co.”): 1, 2, 3 w kolejności tekstu.
### "@wywod/element" — Element stały, etykieta {nazwa}
- "nazwa" — Nazwa (line): Jak element nazywa się w dziele: słowo („wolność”), imię postaci, nazwa miejsca. Bez dzieła (pojęcie ponad dziełami): jego zwykła nazwa („Wolność”).
- "czym" — Czym jest (choice; do wyboru: "pojecie", "postac", "miejsce", "przedmiot", "grupa", "motyw", "pytanie"): Co to za element. Listę można rozszerzać (np. „Symbol”, „Zwierzę”) — nowa możliwość to nowa pozycja, nie nowy schemat.
- "rzeczywistosc" — Czy istnieje naprawdę (choice; do wyboru: "rzeczywisty", "wzorowany", "fikcyjny", "nieznane"): Przy dziele, które opowiada o rzeczywistości (powieść o prawdziwej osobie, film historyczny, wspomnienia, reportaż): czy element istnieje naprawdę. Fakty o nim — z ich źródłami i oceną — to wpisy rodzaju „Fakt” (templates/cogita/fakty.json), które wskazują ten element w „O kim, o czym”.
- "opis" — Opis (blocks): Pierwsze zdanie: jak TO dzieło rozumie albo przedstawia element (najwyżej 200 znaków, własnymi słowami). Dalej szczegóły: cechy, zmiany, relacje. Bez dzieła: co znaczy ogólnie.
- "miejsce" — Miejsce w dziele (ref; kilka; z miejscem; → work): Gdzie dzieło wprowadza albo opisuje element (dzieło z Biblioteki i miejsce; kilka miejsc — kilka wartości). Pusty: element ponad dziełami (np. „Wolność” w ogóle), na który wskazują elementy z dzieł.
- "fragment" — Ważny fragment (text): Zdanie (najwyżej trzy), w którym dzieło najlepiej pokazuje element — dokładnie jak w tekście.
- "ogolnie" — Ogólnie (ref; kilka; → @wywod/element): Element ponad dziełami, do którego ten się odnosi: „wolność” u Kanta i „wolność” u Milla wskazują na „Wolność”. W komentarzu można potem pokazać, czym się różnią.
- "nalezy" — Część albo aspekt (ref; → @wywod/element; struktura up): Element szerszy, którego ten jest aspektem albo częścią: „wolność wyboru” pod „Wolność”, pokój pod domem, członek pod rodziną.
### "@komentarz/rodzaj" — Komentarz, etykieta {content}
- "about" — O czym (ref; kilka; z miejscem): Czego dotyczy komentarz: krok, element stały, werset Pisma (dzieło z biblioteki i miejsce), cytat, osoba, inny wpis — dowolny rodzaj, z tej bazy, z bibliotek i baz, z których korzysta
- "content" — Treść (blocks): Pierwsze zdanie pierwszego akapitu to teza (nazwa wpisu). Własna myśl — o kroku, o elemencie, o całym dziele, o czymkolwiek w Cogicie — zawsze „interpretacja”, osobno od tego, co mówi dzieło.
Szablony kart: „Fragmenty i tezy jednego dzieła — połącz w pary”, „Do tego fragmentu — która teza?”, „Z którego dzieła jest ta teza?”, „Co znaczy w tym dziele…?”.
Sposoby dodawania: „Pytania dzieła — wiersz po wierszu”, „Kroki pod krokiem — wiersz po wierszu”, „Elementy stałe dzieła — wiersz po wierszu”.
Widoki: „Wywód”, „Wywód — kolejność tekstu”, „Wywód — w czasie opowieści”, „Pytania wiodące i inne początki”, „Elementy stałe”, „Elementy stałe — tabela”.

## templates/cogita/fakty.json — Fakty i źródła — co źródło mówi o świecie, kiedy i gdzie, i czy to się zgadza
### "@fakty/fakt" — Fakt, etykieta {tresc}
- "tresc" — Treść (blocks): Pierwsze zdanie to sam fakt — jedno twierdzenie o świecie, krótko, własnymi słowami (najwyżej 200 znaków): „Bitwa pod Grunwaldem odbyła się 15 lipca 1410 roku.”, „Karol Wojtyła przyjął święcenia kapłańskie 1 listopada 1946 roku.”, „Woda wrze w 100 °C pod ciśnieniem 1013 hPa.”. Dalej szczegóły. Dwa twierdzenia to dwa fakty.
- "haslo" — Hasło (line): Krótka nazwa bez daty i bez odpowiedzi — do kart „Kiedy?” i „Co wiadomo?”: „Bitwa pod Grunwaldem”, „Święcenia kapłańskie Karola Wojtyły”, „Chrzest Polski”.
- "rodzaj" — Rodzaj faktu (choice; do wyboru: "zdarzenie", "stan", "liczba", "wypowiedz", "przyczyna", "opinia"): Jaki to fakt — od tego zależy, jak go sprawdzić i o co pytać (zdarzenie: kiedy i gdzie; wypowiedź: kto i do kogo; liczba: ile). Opinii nie potwierdza się źródłem — opisuje się, kto tak ocenia.
- "kogo" — O kim, o czym (ref; kilka): Osoby, miejsca, rzeczy, pojęcia, których fakt dotyczy — wpisy tej bazy (np. Element stały, Pojęcie) albo osoby i dzieła z biblioteki.
- "kiedy" — Kiedy (date; niepewne): Data z dokładnością, jaką znamy — rok, miesiąc albo dzień; przybliżona albo sporna — ze stanem, źródłem i notatką. Fakt bez daty — puste.
- "gdzie" — Gdzie (ref; kilka; → @miejsce/miejsce): Miejsce — wpis rodzaju „Miejsce” (ze współrzędnymi): gdzie to się stało, gdzie ktoś był.
- "okres" — Okres (ref; kilka; → @czas/okres; struktura up; kolejność nauki up): Okres, epoka albo etap, do którego fakt należy („Okupacja”, „Średniowiecze”, „Dzieciństwo”). Okres jest ogólniejszy — jego karty przychodzą przed kartami faktów.
- "zrodlo" — Źródło (ref; kilka; z miejscem; → work): Skąd ten fakt: dzieło z biblioteki, które go podaje — książka, artykuł, nagranie, film, dokument, strona — z miejscem w nim (strona, rozdział, werset, minuta). Jak czytać to miejsce, wie Biblioteka (układ miejsc dzieła). Gdy uczysz się z jednego dzieła, to jest ono — także wtedy, gdy coś upiększa albo zmyśla.
- "jak" — Jak podaje to źródło (text): Jak źródło to przedstawia: dosłownie, w skrócie, z dopowiedzeniami, w scenie z wymyślonym dialogiem, z inną datą, bez kontekstu, z postacią złożoną z kilku osób… Opis, bez oceny.
- "ocena" — Czy się zgadza (choice; do wyboru: "potwierdzone", "prawdopodobne", "sporne", "uproszczone", "nieprawdziwe", "fikcja", "nieznane"): Ocena po sprawdzeniu w innych źródłach. Bez sprawdzenia — puste.
- "potwierdzenia" — Inne źródła (ref; kilka; z miejscem; → work): Dzieła z biblioteki, które to potwierdzają albo mu przeczą — z miejscem, jak przy „Źródle”.
- "poza" — Źródła spoza biblioteki (list): Gdy źródła nie ma w bibliotece — każde w osobnej linii: hasło encyklopedii, archiwum, adres strony. Lepiej dodać je do biblioteki i wskazać w „Inne źródła”.
- "uzasadnienie" — Uzasadnienie (text): Dlaczego taka ocena: co mówią inne źródła, czym różnią się od źródła faktu, czego nie da się sprawdzić.
- "wymaga" — Najpierw trzeba znać (ref; kilka; kolejność nauki up): Fakty albo pojęcia, które trzeba znać wcześniej, żeby ten zrozumieć (wybór na papieża wymaga faktu, że ktoś był kardynałem). Tylko bezpośrednie.
### "@czas/okres" — Okres, etykieta {nazwa}
- "nazwa" — Nazwa (line): Okres, epoka albo etap: „Okupacja”, „Średniowiecze”, „Dzieciństwo w Wadowicach”, „Pontyfikat”, „Adwent”.
- "czas" — Kiedy (range): Od–do, z dokładnością, jaką znamy: „1939–1945”, „ok. 960–992”, „1978–2005”, „1990–” (bez końca). Okres bez dat — puste.
- "nr" — Kolejność (number): Numer w kolejności (1 — najwcześniejszy) — według niego układają się okresy w widokach, także gdy dat brak albo okresy nachodzą na siebie.
- "opis" — Opis (markup): Najważniejsze o tym okresie w dwóch–trzech zdaniach — to, co trzeba wiedzieć, zanim przyjdą szczegóły.
- "gdzie" — Gdzie (ref; kilka; → @miejsce/miejsce): Gdzie toczył się ten okres albo etap („Becchi”, „Chieri”, „Turyn”) — może zostać puste.
- "nalezy" — Należy do (ref; → @czas/okres; struktura up; kolejność nauki up): Szerszy okres, w którym ten leży („Młodość” w „Życie przed kapłaństwem”, „Wczesne średniowiecze” w „Średniowiecze”).
### "@miejsce/miejsce" — Miejsce, etykieta {nazwa}
- "nazwa" — Nazwa (line): Nazwa miejsca: „Becchi”, „Chieri”, „Turyn”, „Valdocco”, „Wadowice”.
- "polozenie" — Położenie (geo): Współrzędne: {"lat": 45.0703, "lon": 7.6869} — szerokość i długość geograficzna (punkt na mapie).
- "opis" — Opis (markup): Czym jest to miejsce i dlaczego jest ważne — jedno–dwa zdania.
- "w" — Leży w (ref; → @miejsce/miejsce): Większe miejsce, w którym leży (Valdocco w Turynie, Becchi koło Castelnuovo) — może zostać puste.
Szablony kart: „Hasło → co wiadomo (fiszka)”, „Hasło → kiedy (rok)”, „Czy to się zgadza? (wybór oceny)”, „Okres → co wtedy było (fiszka)”.
Sposoby dodawania: „Fakty ze źródła — wiersz po wierszu”, „Okresy — wiersz po wierszu”.
Widoki: „Fakty według okresów”, „Oś czasu”, „Fakty według oceny”, „Fakty według rodzaju”, „Fakty od podstaw”, „Od ogólnego do szczegółu”.

## templates/cogita/zbior.json — Zbiór — pozycje do rozpoznania i rozróżnienia (modlitwy, prefacje, pieśni, psalmy, artykuły, utwory, obrazy…)
### "@zbior/pozycja" — Pozycja, etykieta {oznaczenie}
- "nr" — Numer (number): Kolejność w zbiorze albo w grupie (1, 2, 3…) — według niej układają się widoki. Oznaczenie, pod którym pozycja stoi w źródle („P 12”, „Ps 23”, „KV 618”, „art. 12”), idzie do „Oznaczenia”.
- "oznaczenie" — Oznaczenie (line): Jak pozycję nazywa zbiór — tytuł, numer, sygnatura: „Prefacja o Adwencie I”, „Pieśń 112: Czarna Madonna”, „Psalm 23”, „Art. 12 Konstytucji”, „Sonata c-moll op. 13 (Patetyczna)”.
- "poczatek" — Początek (text): Pierwsze słowa (wers, fraza, zdanie), po których się ją rozpoznaje — dokładnie jak w źródle. Gdy wszystkie pozycje zaczynają się tą samą formułą (prefacje: „Zaprawdę, godne to i sprawiedliwe…”), wpisz słowa PO niej.
- "tresc" — O czym jest (blocks): Pierwsze zdanie: o czym jest — myśl przewodnia, własnymi słowami (najwyżej 200 znaków). Dalej najważniejsze myśli, po kolei.
- "znaki" — Znaki rozpoznawcze (list): Słowa, obrazy, motywy, cechy, po których ją poznać — każdy w osobnej linii („czuwanie”, „podwójne przyjście”; „tonacja d-moll”; „czerwony płaszcz”).
- "obraz" — Obraz albo dźwięk (media): Gdy rozpoznaje się ją także po obrazie albo dźwięku — zdjęcie, ilustracja, fragment melodii. Plik dodaje się w aplikacji.
- "grupa" — Grupa (ref; → @zbior/grupa; struktura up; kolejność nauki up): Grupa, dział albo rodzaj, do którego należy („Prefacje adwentowe”, „Pieśni maryjne”, „Rozdział II. Wolności i prawa”). Grupa jest ogólniejsza: najpierw poznaje się grupę, potem jej pozycje.
- "miejsce" — Gdzie jest (ref; kilka; z miejscem; → work): Dzieło z biblioteki i miejsce w nim — strona, numer, werset, minuta nagrania; ta sama pozycja może stać w kilku dziełach (pieśń w dwóch śpiewnikach). Jak czytać to miejsce, wie Biblioteka (układ miejsc dzieła, także strony w osobno liczonych częściach książki).
- "podobne" — Łatwo pomylić z (ref; kilka; → @zbior/pozycja): Pozycje podobne do tej — te, które łatwo pomylić (z tej samej grupy, o tym samym temacie, o podobnym początku).
- "roznica" — Czym się różni (text): Czym różni się od tych, z którymi łatwo ją pomylić: inna myśl, inny obraz, inne słowo kluczowe.
- "uzycie" — Kiedy i do czego (text): Kiedy, przy jakiej okazji i do czego się jej używa („w Adwencie do 16 grudnia”, „na pogrzebach”, „gdy umowa jest nieważna”).
- "wymaga" — Najpierw trzeba znać (ref; kilka; kolejność nauki up): Co trzeba znać wcześniej — pojęcie, inną pozycję. Tylko bezpośrednie.
### "@zbior/grupa" — Grupa, etykieta {nazwa}
- "nazwa" — Nazwa (line): Nazwa grupy, działu albo rodzaju: „Prefacje”, „Prefacje adwentowe”, „Pieśni wielkanocne”, „Rozdział II Konstytucji”.
- "nr" — Kolejność (number): Numer grupy w kolejności zbioru — według niego układają się grupy w widokach.
- "opis" — Czym się wyróżnia (markup): Co łączy pozycje tej grupy i czym różni się ona od innych — dwa–trzy zdania, ogólnie.
- "nalezy" — Należy do (ref; → @zbior/grupa; struktura up; kolejność nauki up): Szerszy dział („Prefacje” → „Prefacje adwentowe”).
- "miejsce" — Gdzie jest (ref; kilka; z miejscem; → work): Dzieło z biblioteki i zakres grupy w nim („s. 400–412”, „nr 1–20”).
Szablony kart: „Oznaczenie → o czym jest (fiszka)”, „Początek → która to? (wybór z tej samej grupy)”, „Początki i oznaczenia z tej samej grupy — połącz w pary”, „Oznaczenie → jak się zaczyna (fiszka)”, „Czym się różni od podobnych? (fiszka)”, „Obraz albo dźwięk → która to? (wybór z tej samej grupy)”, „Grupa → czym się wyróżnia (fiszka)”.
Sposoby dodawania: „Pozycje zbioru — wiersz po wierszu”.
Widoki: „Według numeru”, „Według grup”, „Podobne i różnice”, „Od podstaw”.

## templates/cogita/podstawy.json — Pojęcia z kolejnością nauki — od podstaw do szczegółów
### "@podstawy/pojecie" — Pojęcie, etykieta {nazwa}
- "nazwa" — Nazwa (line): Jak się nazywa pojęcie: „Atom”, „Orbital”, „Liczba atomowa”.
- "czym" — Czym jest (markup): Jedno–dwa zdania: czym jest to pojęcie — tak, żeby zrozumiał je ktoś, kto zna już to, czego ono wymaga.
- "wymaga" — Wymaga (ref; kilka; → @podstawy/pojecie; kolejność nauki up): Pojęcia, które trzeba znać WCZEŚNIEJ, żeby zrozumieć to (orbital wymaga powłoki elektronowej; elektron wymaga atomu). Tylko bezpośrednie — dalsze wynikają same. Puste: pojęcie podstawowe. Z tego pola aplikacja liczy poziomy od podstaw: karty pojęcia przychodzą, gdy umiesz to, czego ono wymaga.
- "dziedzina" — Dziedzina (line): Np. „Chemia”, „Fizyka” — odróżnia pojęcia o tej samej nazwie.
- "przyklad" — Przykład (text): Przykład albo ilustracja (nieobowiązkowo).
Szablony kart: „Czym jest pojęcie? (fiszka)”, „Jakie to pojęcie? (wpisz nazwę)”, „Pojęcia i ich znaczenie — połącz w pary”.
Sposoby dodawania: „Pojęcia — wiersz po wierszu, z tym, czego wymagają”.
Widoki: „Od podstaw”.

## templates/cogita/pytania.json — Pytania — jeden schemat, wiele rodzajów pytań
### "@pytania/pytanie" (wbudowany "question") — Pytanie, etykieta {prompt}
- "form" — Rodzaj pytania (choice; do wyboru: "text", "number", "date", "gap", "one", "many", "truefalse", "match", "order", "build", "lines", "label", "span", "flash", "point", "code", "interactive"): Jak się pyta i odpowiada — od tego zależy, które pola niżej się wypełnia: text (Odpowiedź słowami), number (Liczba), date (Data), gap (Luka w tekście), one (Jedna z kilku), many (Kilka z kilku), truefalse (Prawda czy fałsz), match (Połącz w pary), order (Ułóż w kolejności), build (Zbuduj z kafelków), lines (Zaznacz wersy), label (Przypisz wersy), span (Znajdź środek), flash (Fiszka (sam oceniasz)), point (Miejsce na mapie), code (Kod (Python)), interactive (Rysunek do poruszania)
- "prompt" — Pytanie (markup): Treść pytania; przy „Prawda czy fałsz” — zdanie, przy fiszce — jej przód, przy luce — tekst z luką [[słowo]] (kilka luk: każda osobno). Wzory: $…$ w zdaniu, $$…$$ osobno
- "hints" — Podpowiedzi (list): Podpowiedzi przed odpowiedzią, od łagodnej do konkretnej (1–3, z wzorami $…$); każda odsłonięta obniża najwyższy wynik tej odpowiedzi o ¼
- "explanation" — Wyjaśnienie (tekst) (markup): Wyjaśnienie pokazywane zaraz po odpowiedzi, rozwinięte (2–4 zdania, wzory $…$, źródła [@dzieło, s. 12])
- "answers" — Poprawne odpowiedzi (list; tylko gdy form: text, number, date, gap): Przyjmowane odpowiedzi (text, number, date, gap) — pierwsza jest wzorcowa; wpisywanie nigdy nie wymaga LaTeX-a
- "options" — Do wyboru (list; tylko gdy form: one, many): Możliwości (one, many) — mogą mieć wzory $…$
- "correct" — Które są dobre (list; tylko gdy form: one, many): Numery dobrych możliwości, od 0 (one, many); many: wszystkie, niektóre albo żadna — pusta lista [] mówi, że żadna nie jest dobra (bez tego pola pytanie jest niedokończone)
- "feedback" — Zdanie do każdej możliwości (list; tylko gdy form: one, many): Po jednym zdaniu do każdej możliwości, w tej samej kolejności co „Do wyboru” (puste: bez zdania) — po odpowiedzi stoi pod wybraną i pod dobrymi (one, many)
- "optionDrawings" — Rysunki odpowiedzi (JSON) (json; tylko gdy form: one, many): Jeden rysunek na odpowiedź, w kolejności odpowiedzi (null tam, gdzie go nie ma) — ten sam JSON co "drawing"; pokazany nieruchomo w odpowiedzi, po dwie odpowiedzi w wierszu (2 × 2 na telefonie). Odpowiedź zachowuje swój tekst (krótki podpis).
- "tags" — Znaczniki błędów (list; tylko gdy form: gap, one, many, match, order, build, lines, label, span): Jeden znacznik błędu na każdą możliwość (one, many), parę (match), lukę (gap) lub pozycję (order, build), w tej samej kolejności (puste: bez znacznika); przy fragmencie (lines, label, span) jeden wiersz na zakres wersów, "7: znacznik" — przebieg może się według niego rozgałęzić wyjściem „wrong:<tag>”
- "passage" — Fragment (json; tylko gdy form: lines, label, span): Fragment tekstu z Biblioteki: {"work": "<id albo @nazwa dzieła>", "locator": "<miejsce, np. XXII 136-213>"} — wersy liczone są 1, 2, 3 … w obrębie fragmentu
- "lines" — Dobre wersy (line; tylko gdy form: lines): Wersy fragmentu, które odpowiadają na polecenie, np. "3-5, 9" (rodzaj lines)
- "roles" — Role (list; tylko gdy form: label): Role do wyboru, po jednej w wierszu, np. narrator, Hektor, Achilles (rodzaj label)
- "labels" — Wersy i role (list; tylko gdy form: label): Jeden wiersz na zaznaczony wers lub zakres: "1: Hektor", "3-4: Achilles" (rodzaj label)
- "spans" — Dobre zakresy (line; tylko gdy form: span): Zakresy, które liczą się jako znalezione, np. "12-15; 30-31" (rodzaj span)
- "value" — Prawda? (bool; tylko gdy form: truefalse): Czy zdanie jest prawdziwe (truefalse)
- "left" — Lewa strona (list; tylko gdy form: match): Lewa strona par, np. lata (match)
- "right" — Prawa strona (list; tylko gdy form: match): Prawa strona par, w tej samej kolejności, np. wydarzenia (match)
- "leftLabel" — Nagłówek lewej strony (line; tylko gdy form: match): Nad lewą kolumną karty, np. „Rok” (match)
- "rightLabel" — Nagłówek prawej strony (line; tylko gdy form: match): Nad prawą kolumną karty, np. „Wydarzenie” (match)
- "show" — Ile naraz (number; tylko gdy form: many, match): Długa lista: tyle par (match) albo zdań (many) na jednej karcie (2–12) — każda para / każde zdanie ma wtedy swoją kartę, a resztę miejsc zajmują losowe inne; puste: wszystko na jednej karcie
- "share" — Wspólne części (text): Nazwa zbioru części: pytania z tą samą nazwą liczą odpowiedź na tę samą część razem — to samo zdanie (many, truefalse), tę samą parę (match), to samo słowo w luce (gap), ten sam nazwany fakt (fact). Np. kilka wersji „Które zdania są twierdzeniami?”. Puste: części tylko tego pytania
- "fact" — O jaki fakt pyta (text): Nazwa jednego faktu, o który pyta pytanie bez części (text, number, date, one, flash, order…): pytania o tym samym fakcie dzielą odpowiedzi — np. „Kiedy był Grunwald?” i „Co było w 1410?” z "fact": "Grunwald 1410". „Prawda czy fałsz”: zdanie, które ocenia (bez tego — treść pytania), to samo co zdanie w „Kilka z kilku” z tym samym "share"
- "items" — W dobrej kolejności (list; tylko gdy form: order, build): Elementy w poprawnej kolejności (order); kafelki dobrej odpowiedzi w kolejności (build)
- "extra" — Kafelki zbędne (list; tylko gdy form: order, build): Kafelki, których nie trzeba użyć (build); „Ułóż w kolejności” ich nie pokazuje
- "alternatives" — Inne dobre kolejności (json; tylko gdy form: build): Inne przyjmowane odpowiedzi z kafelków: lista list, np. [["$B$", "$=$", "$A$"]] (build)
- "preview" — Podgląd (choice; tylko gdy form: order, build; do wyboru: "math", "text"): math albo text — jak pokazać to, co ułożone (build: domyślnie wzór; order: bez — bez podglądu)
- "join" — Między kafelkami (json; tylko gdy form: order, build): Co stoi między kafelkami w podglądzie — tekst, domyślnie " " (build, order)
- "choices" — Do wyboru w lukach (json; tylko gdy form: gap): Do każdej luki [[…]] po kolei lista ZŁYCH możliwości, np. [["Satz 2.1", "Lemma 3.4"], []] — luka z listą jest do wybrania, z pustą — do wpisania (gap)
- "back" — Odwrotna strona (list; tylko gdy form: flash): Co jest na odwrocie fiszki (flash)
- "tolerance" — Tolerancja (number; tylko gdy form: number, date): Ile wolno się pomylić (liczba; data — w jednostkach dokładności)
- "relative" — Tolerancja względna (bool; tylko gdy form: number): Tolerancja jako ułamek wartości (liczba)
- "unit" — Jednostka (line; tylko gdy form: number): Jednostka liczby
- "quantity" — Wielkość (choice; tylko gdy form: number; do wyboru: "Dimensionless", "PlaneAngle", "Length", "Area", "Volume", "Mass", "Time", "Frequency", "AngularVelocity", "Velocity", "Acceleration", "Force", "Momentum", "Energy", "Torque", "Power", "Pressure", "ThermodynamicTemperature", "Density", "DynamicViscosity", "KinematicViscosity", "SpecificEnergy", "SpecificHeatCapacity", "ThermalConductivity", "ElectricCurrent", "ElectricCharge", "Voltage", "Resistance", "Capacitance", "AmountOfSubstance", "AmountOfSubstanceConcentration", "MolarMass", "LuminousIntensity"): Jaka wielkość (number): Torque, Energy, Mass, Length … — wtedy odpowiedź może mieć inną jednostkę tej wielkości (przeliczana), a jednostka innej wielkości jest błędem (12 J na pytanie o moment siły)
- "precision" — Dokładność daty (choice; tylko gdy form: date; do wyboru: "year", "month", "day"): year, month albo day
- "task" — Zadanie (text; tylko gdy form: code): Opis zadania (code)
- "starter" — Początek kodu (text; tylko gdy form: code): Kod na start, z def transform(x): (code)
- "createInput" — Dane testowe (text; tylko gdy form: code): def create_input(seed): … — dane do sprawdzenia (code)
- "reference" — Rozwiązanie wzorcowe (text; tylko gdy form: code): def reference(x): … — wynik, z którym porównuje się kod (code)
- "cases" — Ile przypadków (number; tylko gdy form: code): Na ilu danych sprawdzić (code)
- "tests" — Przykłady (json; tylko gdy form: code): Widoczne przykłady: [{"input": [3, 1, 2], "output": [1, 2, 3], "note": "…"}] — sprawdzane przed ukrytymi przypadkami (code); może być tekstem JSON
- "place" — Miejsce (geo; tylko gdy form: point): Szukany punkt: {"lat": …, "lon": …} (point)
- "radius" — Promień (m) (number; tylko gdy form: point): Jak blisko trzeba trafić, w metrach (point)
- "drawing" — Rysunek (JSON) (text): Rysunek — ten sam JSON co w module strony „Animacja” i na slajdzie: vars, let, sim, controls, rules, world, elements. Przy „interactive” to on jest odpowiedzią (rules z "goal": true — cel); przy każdej innej formie obrazek nad pytaniem (nieruchomy albo z suwakami do próbowania — nic w nim nie jest oceniane); z "params" czyta wylosowane wartości po nazwie.
- "goal" — Cel (wyrażenie) (line; tylko gdy form: interactive): Kiedy odpowiedź jest dobra, np. "abs(x - cel) < 0.5 && y <= 0" — liczone w symulacji do końca; puste: reguły rysunku z "goal": true (interactive)
- "solution" — Rozwiązanie (line; tylko gdy form: interactive): Wartości, które rozwiązują zadanie, np. "kat = 45; v0 = 12" albo własności rzeczy "w2.pos = 5" — pokazywane po złej odpowiedzi; puste: "task.solve" rysunku (interactive)
- "goals" — Cele po kolei (list; tylko gdy form: interactive): Kilka celów (wyrażeń), które trzeba osiągnąć PO KOLEI, np. ["x > 3", "y < 1"] — zamiast "goal" (interactive)
- "check" — Kiedy sprawdzać (choice; tylko gdy form: interactive; do wyboru: "live", "submit"): "live" (domyślnie) — rysunek pokazuje trafienie już podczas prób, ocena po „Sprawdź”; "submit" — nic nie zdradza celu, dopiero „Sprawdź” ocenia (interactive)
- "explain" — Wyjaśnienie (wpisy) (ref; kilka): Wpisy pokazywane po odpowiedzi, zwinięte (np. wypowiedź z treścią w blokach)
- "params" — Parametry (json): Wartości losowane przy każdym pytaniu: [{"name": "a", "random": [2, 30], "step": 1}], {"name": "f", "values": [...]}, 2026-11-03 także wpisy z bazy: {"name": "kation", "entry": {"kind": "@rodzaj", "where": "it.ladunek > 0"}}, {"name": "zd", "entries": {"kind": "@rodzaj", "count": 4}}; w tekstach {a}, {kation.symbol}
- "let" — Wartości liczone (json): Liczone z parametrów, po kolei: [{"name": "r", "value": "mod(a, n)"}] — język wyrażeń rysunków z listami i wpisami (filter, map, sortby, choose, gcd, lcm, sub, sup …); w tekstach {r}, {fmt(x, 2)}
- "require" — Warunki losowania (list): Warunki, które losowanie musi spełnić, np. "a > 2*n" — losuje się od nowa (do 60 razy); gdy się nie da, karta nie powstaje
- "core" — Pytanie kluczowe (bool): Kluczowe dla tematów z „O czym”: „Sprawdź, co wiesz” pyta o nie raz, a ich znajomość mówi, czy temat to „luka” (warunek z rel "core")
- "group" — Grupa wariantów (line): Pytania z tą samą nazwą grupy sprawdzają to samo, tylko inaczej zapytane: mają wspólną znajomość (decyduje ostatnia odpowiedź na którekolwiek), liczą się jako JEDNA karta w powtórkach, liczbach do powtórki i przy zdobywaniu wieży, a uczący się dostaje wariant znany najsłabiej. Puste: bez grupy.
- "time" — Wartość czasu (number): Ile czasu zajmuje to pytanie w porównaniu z innymi (domyślnie 1; np. 0,5 – szybkie, 2 – dwa razy dłuższe, od 0,2 do 10). W zawodach każdy zegar pytania rośnie razem z nią: czas na pytanie, czas pozostały po pierwszej odpowiedzi i okno premii za szybkość. Mnożone są przez nią także punkty za dobrą odpowiedź: 1,5 daje o połowę więcej, 0,5 – połowę.
- "difficulty" — Trudność (number): Jak trudno znaleźć odpowiedź, jako liczba: 1 to zwykłe pytanie (także bez podania), mniej niż 1 – łatwiejsze, więcej niż 1 – trudniejsze, np. 0,8, 1,3, 2; od 0,2 do 10. W zawodach, w przygotowanych sesjach i w nagrodach punkty za dobrą odpowiedź są przez nią mnożone, razem z wartością czasu. To, co już umiesz, i droga na mapie od tego nie zależą.
- "map" — Mapa (text): Mapa do pytania (OpenStreetMap, bez nazw, jeśli ich nie dodasz): przy „Pokaż na mapie” mapa, na której się odpowiada, przy każdej innej formie pokazana pod pytaniem („Co to za miejsce?”). Te same wiersze co blok ```map: view (widok na początku), area (dokąd można przesunąć), zoom, layers, pin / dot / circle / region / line.
- "use" — Gdzie gra (choice; do wyboru: "both", "self", "lesson"): Kiedy pytanie się pojawia: w nauce samodzielnej i na lekcji (domyślnie), tylko w nauce samodzielnej albo tylko na lekcji. Krok przebiegu może to zmienić polem "use".
- "scope" — Kontekst (choice; do wyboru: "base", "narrative", "worksheet", "class"): Gdzie pytanie jest zadawane: base (domyślnie) — wszędzie, jak każde dotychczasowe pytanie; narrative, worksheet albo class — tylko w odcinku, arkuszu lub zajęciach wskazanych w „Właściciel”. Pytanie związane liczy się dla swojej grupy jak każda inna wersja, ale powtórki, zdobywanie, sprawdzenie poziomu i wyrywkowe pytania nigdy go nie zadają; jego grupa potrzebuje co najmniej jednego pytania bazy.
- "owner" — Właściciel (odcinek, arkusz, zajęcia) (line): Odcinek, arkusz lub zajęcia, które zadają to pytanie (jego identyfikator; w JSON jego @nazwa) — wymagany, gdy kontekst nie jest base, i odpowiedniego rodzaju.
- "sigFigs" — Cyfry znaczące (json; tylko gdy form: number): Ile cyfr znaczących może mieć odpowiedź, [min, max], np. [2, 4] (number); puste: nie sprawdzane
- "calculator" — Kalkulator (json): Kalkulator obok odpowiedzi: true (klawisze laboratorium albo bazy), false (bez kalkulatora), zestaw klawiszy ("basic", "school", "science") albo { "keys", "also", "constants" }; puste: jest, gdy pytanie pyta o liczbę
- "about" — O czym (ref; kilka): Wpisy, które to pytanie sprawdza: jego wynik liczy się do ich znajomości, a samo pytanie czeka, aż opanujesz to, co trzeba znać przed nimi
- "needs" — Najpierw trzeba znać (ref; kilka; kolejność nauki up): Wpisy albo pytania, które trzeba opanować, zanim padnie to pytanie (np. „Czym jest atom?” przed „Czym jest orbital?”)
- "covers" — Zawiera (łatwiejsze pytania) (ref; kilka; → question): Łatwiejsze pytania, które dobra odpowiedź na to pytanie już zawiera — tylko wtedy, gdy nie da się odpowiedzieć na nie dobrze bez ich znajomości (np. „Jak Józef jest spokrewniony z Abrahamem?” zawiera „Kto jest ojcem Izaaka?”). Nigdy dlatego, że wieże od siebie zależą.
Sposoby dodawania: „Prawda czy fałsz — wiele naraz”, „Pytania z odpowiedzią słowami — wiele naraz”, „Jedna z kilku — wiele naraz (pierwsza możliwość jest dobra)”, „Fiszki — wiele naraz”.
Widoki: „Pytania według rodzaju”.
```
<!-- app:template-kinds:end -->
