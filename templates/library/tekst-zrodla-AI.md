# Przewodnik: pełny tekst źródła w Bibliotece (dla AI)

Ten przewodnik obowiązuje przy dwóch importach: **„work-with-text”** (nowe dzieło razem z pełnym tekstem) i **„source-text”** (tekst albo kolejne części dzieła, które już jest w Bibliotece). Oba używają tego samego formatu `"recreatio/source-text"`, wersja `1`. Opis pól formatu stoi przed tym przewodnikiem; tutaj są zasady, które mówią, JAK z niego korzystać. Gdy coś się różni, pierwszeństwo mają: polecenie właściciela, potem ten przewodnik, potem przykłady w opisie formatu.

Oznaczenia: **[sprawdzone]** — zachowanie sprawdzone na obecnym kodzie (skrypt `frontend/scripts/app-source-guide-check.mjs`); **[ograniczenie]** — tak działa dziś i trzeba się do tego dostosować; rzeczy, których format nie ma, są wyłącznie w części „Ograniczenia obecnej wersji” — nigdy nie wpisuj pól, których tam nie opisano jako istniejących.

**Obowiązkowo, zanim oddasz dokument** (pełny tok w § 16 — tu skrót):

1. Każde `loc` czytane bez reszty, w jednym zapisie poziomów na gałąź dzieła (§ 6.4–6.5); żadnych ostrzeżeń o nakładaniu się części bez wyjaśnienia.
2. Każdy wzór przechodzi KaTeX w `check_import` — we wszystkich miejscach z tekstem (§ 9.1); żadnych `\DeltaS`, `$$a$ i $b$$`, `$x$$y$`.
3. W JSON każdy ukośnik LaTeX podwojony: `"\\frac"`, `"\\$25"` (§ 9.1, tabela).
4. Wzory z EPUB odtworzone jako całe wyrażenia, wzory z obrazków przepisane i oznaczone, luki nazwane — tekst z lukami we wzorach nie jest kompletny matematycznie (§ 10.1, § 11.1).
5. Każdy odsyłacz ma przypis i odwrotnie, także w blokach `statement`, tabelach i podpisach; żaden przypis nie usunięty (§ 8).
6. `check_import` (formaty `work-with-text` / `source-text`, duży plik przez `start_upload`) bez błędów, każde ostrzeżenie wyjaśnione albo poprawione (§ 2, § 15).
7. Przy aktualizacji: te same klucze dzieła i części, te same `loc` i strony (§ 14).

## 0. Zasada

**Import pełnego tekstu zachowuje strukturę źródła i sprawia, że jego najmniejsze sensowne jednostki da się wskazać.** Tekst nie jest workiem słów do przeszukiwania, tylko dziełem, które ktoś będzie cytował („s. 45”, „J 21,15”, „nr 24”, „Twierdzenie 2.3”), czytał od miejsca, porównywał z innym wydaniem i do którego będą prowadzić odwołania z baz wiedzy (Cogita) i ze Skryptorium.

Z tego wynika:

1. **Najpierw zbadaj strukturę, potem dziel.** Zanim napiszesz pierwszy blok: spis treści, nagłówki wszystkich poziomów, numeracja (rozdziały, paragrafy, numery, wersety, punkty), paginacja i jej serie, przypisy (gdzie stoją, jak są numerowane), rysunki, tabele, wzory, aneksy. Zapisz sobie plan podziału i dopiero według niego pisz JSON.
2. **Dziel według jednostek znaczeniowych źródła**, nie według rozmiaru. Nigdy po równych kawałkach („po 20 akapitów”, „po 5 stron”), nigdy setki akapitów w jednym niepodzielonym bloku.
3. **Blok = jedna jednostka tekstu**: akapit, nagłówek, cytat blokowy, lista, tabela, przypis, rysunek, twierdzenie z treścią. Akapit to akapit źródła, nie linia PDF-u.
4. **Numeracja tylko taka, jaka jest** — albo jawnie oznaczona jako redakcyjna (§ 6.3). Nic nie zmyślaj: ani tekstu, ani numerów stron, ani etykiet.

## 1. Słownik i rola każdego identyfikatora

| Pojęcie | Gdzie w JSON | Do czego służy | Czym NIE jest |
|---|---|---|---|
| **dzieło** | `"work"` (obiekt z `key` i `data` albo `"@klucz"`) | wpis Biblioteki z opisem bibliograficznym; tekst dołącza się do niego | — |
| **wydanie** | osobne dzieło z polem `editionOf` → dzieło pierwotne; `"edition"` w dokumencie to tylko ustawienia TEGO tekstu (język, `pdfPageOffset`, `note`, `macros`, `psalms`) | strony obowiązują tylko w swoim wydaniu; miejsca w strukturze łączą wydania i przekłady | `"edition"` w dokumencie nie tworzy nowego wydania |
| **część** (portion) | `portion.key`, `portion.label`, `portion.order` | jednostka zapisu i wymiany: import z tym samym `key` **zastępuje** część; `label` — nazwa w spisie części; `order` — kolejność w dziele | `key` NIE jest miejscem do cytowania (§ 1.1) |
| **blok** | element `"blocks"` | jednostka tekstu; jego `loc`, strony i etykiety go wskazują | numer bloku (pozycja w tablicy) nie jest stały — zmienia się przy poprawkach |
| **miejsce** | `"loc"` bloku | adres w strukturze dzieła, w zapisie układu miejsc (`"scheme"`): „rozdz. 3, ak. 5”, „J 21,15”, „nr 24”, „2.0121”, „§ 43” | nie numer strony (strony to bloki `page` i `{{page …}}`) |
| **strona** | blok `{"type": "page", "page": "45"}` albo `{{page 45}}` w tekście | początek drukowanej strony dokładnie tam, gdzie wypada; `pdf` — numer strony pliku | nie wolno jej wymyślać ani przeliczać z długości tekstu |
| **seria stron** | zapis strony: `xii`, `8`, `8*`, `8'`, `8''`, `(8)`, `[8]`, `8**`, `A12` | osobne numeracje jednej książki (§ 7.3) | `8` i `8*` to dwie różne strony |
| **przypis** | blok `note` z `id` + `{{note id}}` w tekście | przypis dolny lub końcowy z odsyłaczem; `id` pokazywany jest jako znak odsyłacza | `id` przypisu nie jest adresem do cytowania |
| **etykieta** | `"label"` w `statement`, `figure`, `table`; `\tag{…}` we wzorze `$$…$$` | „Twierdzenie 2.3”, „Rys. 3.1”, „Tabela 2”, „(2.4)” — cel dla `{{ref …}}`, dla „Przejdź” w czytniku i dla `read_text` | nie opis redakcyjny (ten idzie do `alt`) |

### 1.1. Które identyfikatory gdzie działają [sprawdzone w kodzie]

- **Cytat i odwołanie** (cytat w Bibliotece, przypis, odwołanie wpisu bazy wiedzy w Cogicie, źródło fragmentu w Skryptorium): dzieło + **miejsce** zapisane jak w dziele — `loc` w strukturze („rozdz. 3, ak. 5”, „J 21,15-17”, „nr 24”) albo strony („s. 45–47”, „s. 8*”). Takie miejsce dostaje „pokaż w tekście”, jeśli tekst je zawiera. **Klucz części (`portion.key`) nie jest miejscem** — nikt go nie cytuje i nie jest rozpoznawany jako lokalizator.
- **Czytnik**: `#/workspace/library/<biblioteka>/<dzieło>/tekst/<miejsce>` — `<miejsce>` to miejsce w strukturze, strona albo etykieta („Twierdzenie 2.3”, „(2.4)”, „Rys. 1.2”). Pole „Przejdź” przyjmuje to samo. Spis części pokazuje `label`.
- **MCP `read_text`**: `locator` = miejsce („rozdz. 3” obejmuje „rozdz. 3, ak. 5” itd. — dopasowanie od początku zapisu), zakres („rozdz. 3, ak. 2 - rozdz. 3, ak. 4”, „J 21,15-17”), strony („s. 45-47”, „s. 12*”) albo etykieta; `part` = **klucz części** albo jej `label` (tylko do czytania część po części, z `start` i `limit` liczonymi w blokach). Blok bez własnego `loc` dziedziczy miejsce bloku przed nim.
- **MCP `search_text`**: szuka słów w blokach i zwraca miejsce i strony każdego trafienia — dlatego blok bez miejsca i bez strony jest trafieniem, którego nie da się zacytować.
- **Cogita / Skryptorium**: odwołanie to dzieło + miejsce (pole z miejscem). Strony prowadzą tylko do tekstu tego samego wydania; miejsce w strukturze także do innego wydania i przekładu (`editionOf`).

Wniosek: **każdy fragment, który ktoś może chcieć zacytować, musi mieć adres** — miejsce w strukturze (własne albo odziedziczone z nagłówka), stronę albo etykietę.

## 2. Gdzie, jak i ile

- `get_import_format("work-with-text")` / `("source-text")` — format; ten przewodnik osobno: `guide-source-text`.
- **Sprawdzenie przed oddaniem**: `check_import` z formatem `work-with-text` (nowe dzieło, cały dokument, także z `"portions"`) — uruchamia ten sam plan importu co aplikacja, nic nie zapisuje. Dokument większy niż ok. 100 kB: najpierw `start_upload`, potem `check_import` z `upload`. Limit `check_import`: 32 MiB znaków.
  - `check_import` z formatem `source-text` czyta też dokument z `"portions"` i pokazuje ten sam podgląd co aplikacja (jedna linia na część, ostrzeżenia o nakładaniu się między częściami). Od 2026-12-10: jeśli `"work"` wskazuje dzieło, którego pełny tekst jest w udostępnionych zbiorach, sprawdza **względem tego zapisanego tekstu** (zastąpienia, nakładanie z istniejącymi częściami, poprawki z § 14.1; `note` mówi, z jakim tekstem). Bez takiego tekstu — na przykładowym dziele bez tekstu.
  - **`export_text(text, part?, start?, indexed?, maxChars?)`** — zapisany tekst w formacie importu, z `base` i `rev` (§ 14.1).
  - `check_import` z `work-with-text` sprawdza na pustej Bibliotece: nie wie, czy dzieło o tym kluczu już istnieje (§ 2.1).
  - Oba składają każdy wzór tym samym KaTeX co czytnik, z `edition.macros` (§ 9.1) i tymi samymi regułami miejsc (§ 6.4–6.5) — kod aplikacji uruchomiony na serwerze.
  - **Wywołanie**: `check_import(format: "source-text" | "work-with-text", document: <obiekt JSON albo tekst JSON>, language: "pl" | "en" | "de")` → `ok`, `summary`, `changes` (linie podglądu), `errors` (blokują import), `warnings` (jednakowe zgrupowane: `text`, `count`, `examples`), `note` (na czym sprawdzono). Długi tekst w kawałkach: `document` = kawałek tekstu JSON, `part` = 1…`of` (≤ 500), wspólne `upload` (własny identyfikator); sprawdzenie rusza po ostatnim kawałku (`partsMissing` do tego czasu).
  - **`start_upload()`** (bez argumentów) → `upload`, `url`, `expiresAt` (30 min), `maxCharacters` (32 MiB): `curl -X POST --data-binary @plik.json "<url>"` (gzip: `-H "Content-Encoding: gzip"`), potem `check_import(format, upload: "<upload>")` bez `document`. Adres jest jednorazowy, tylko dla tego połączenia; nic nie zapisuje w Recreatio.
  - Bez połączenia MCP: ten sam kod sprawdza lokalnie `frontend/scripts/app-source-text-check.mjs` (wzorzec: `checkSourceText` z `importCheck/parts.ts`).
- **Rozmiar**: jedna część — najwyżej ok. 3,5 MB JSON bloków (UTF-8; w praktyce ok. 2 mln znaków); większa jest odrzucana. Cały dokument nie ma osobnego limitu w aplikacji.
- **Jeden kompletny JSON na jedno dzieło w jednym wydaniu.** Kilka plików wyłącznie z powodu rzeczywistych granic (długość jednej odpowiedzi, limit części): pierwszy z `"work"` (obiekt) i `"entries"`, następne z `"work": "@klucz-dzieła"` i kolejnymi częściami, z tym samym `"scheme"` i `"edition"`. Nigdy nie przerywaj części w środku — dokończ ją albo zacznij od niej następny plik.

### 2.1. Istniejące dzieło

- Szukaj, zanim utworzysz: `search_entries` po tytule i autorze, `list_texts` — czy dzieło i tekst już są. Jeśli są — użyj ich klucza (`"work": "@klucz"`) i kluczy ich części.
- Import „work-with-text” z obiektem `"work"`, którego `key` już istnieje w bibliotece docelowej, **uzupełnia** ten wpis (nie tworzy drugiego). Klucz z innej biblioteki jest tylko celem odwołań. [sprawdzone dla planu z bazą]
- Tożsamość bibliograficzna z tego, co widać: strona tytułowa, strona redakcyjna (copyright), nagłówek artykułu, metadane EPUB (`dc:title`, `dc:creator`, `dc:date`, `dc:identifier`). **Nigdy z nazwy pliku** (rok, tytuł, autor z nazwy pliku to zgadywanie). Rok wydania, które przepisujesz, nie rok pierwodruku — chyba że to ten sam druk.

## 3. Badanie struktury (zanim podzielisz)

Sporządź (dla siebie) plan: lista jednostek najwyższego poziomu w kolejności źródła (z tytułami i, jeśli są, stronami początku), pod nimi jednostki niższe, numeracja jednostek i jej zasięg (czy „1.” zaczyna się od nowa w każdym rozdziale), serie stron, rodzaj przypisów, elementy nietekstowe. Porównaj plan ze spisem treści — ale **spis treści nie jest wyczerpujący**: bywa, że nie zawiera wstępu, aneksów, przypisów końcowych, bibliografii, indeksu.

Potem decyzja:

- **Części** (portion) = jednostki najwyższego sensownego poziomu: rozdziały książki, artykuł (jedna część dla krótkiego), księgi Biblii, kwestie Sumy, rozdziały dokumentu; wstęp, przedmowa, aneks, bibliografia, indeks — jako osobne części, jeśli są w źródle.
- **Nagłówki** (`heading`, poziomy 1–4) w części = jej wewnętrzny podział; numer i tytuł jak w druku.
- **Bloki** = akapity i inne jednostki.
- **Miejsca** (`loc`) = numeracja źródła, na nagłówkach (wtedy dziedziczą ją bloki pod nimi) i/lub na blokach.

## 4. Części: `key`, `label`, `order`

- `key`: krótki, stały, z liter, cyfr, spacji i `_ . : ( ) -`, najwyżej 60 znaków („rozdz-3”, „wstep”, „J”, „I-q2”, „aneks-a”). **Raz nadany, nie zmienia się** — od niego zależy zastępowanie części przy poprawkach.
- `label`: nazwa w spisie części, jak w druku („Rozdział III. Studnia”). Brak — użyty zostanie `key`.
- `order`: liczba, kolejność w dziele (1, 2, 3 …); brak — przy nowej części: następna po istniejących, przy istniejącej: jej dotychczasowa. Części są sortowane po `order`, potem po `label`.
- Każda część czytana jest osobno: dlatego w tekście stronicowanym **każda część zaczyna się blokiem `page`** ze stroną, na której się zaczyna (§ 7.2).

## 5. Bloki — tylko te, które istnieją

Typy: `heading` (`level` 1–4, `text`), `paragraph` (`text`), `quote` (`text`), `list` (`items`, `ordered`), `table` (`columns`, `rows`, `label`, `text` = podpis), `note` (`id`, `text`), `page` (`page`, `pdf`), `statement` (`kind`, `label`, `title`, `text` i/lub `blocks`), `figure` (`label`, `text` = podpis, `alt` = opis), `code` (`text`, `lang`). Każdy blok może mieć `loc` i `"uncertain": true`.

W tekście (`text`, `items`, komórki, podpisy): `{{page 46}}` / `{{page 46 pdf 52}}` — początek strony w środku bloku; `{{note 3}}` — odsyłacz; `{{? wyraz}}` — niepewna lektura; `{{gap}}` — luka; `{{ref Twierdzenie 2.3}}` — odwołanie do etykiety; `$…$`, `$$…$$` — wzory LaTeX (w JSON ukośnik podwojony: `"\\frac"`); `\$` — znak dolara.

**[ograniczenie]** Pola, których nie ma na tej liście (np. `author`, `image`, `src`, `id` w akapicie, `style`), **są po cichu pomijane** — import ich nie zapisze i nie ostrzeże. Nie wpisuj ich.

## 6. Miejsca (`loc`) i numeracja

### 6.1. Układy miejsc (`"scheme"`) i zapis sprawdzony funkcją `parsePlace` [sprawdzone]

| scheme | dla | zapisy przyjmowane |
|---|---|---|
| `pages` | książki, artykuły (domyślny) | strony: `s. 8`, `s. 8–9`, `s. xii`, serie (§ 7.3); w strukturze także zapis jak w `outline`: `rozdz. 3`, `rozdz. 3, ak. 5` |
| `outline` | dzieła z hierarchią (tom, część, księga, rozdział, §, akapit) | `t. 2, cz. 1, rozdz. 3`, `ks. 1, rozdz. 1, ak. 1`, `cz. 2, rozdz. 1, ak. 3`, `rozdz. 3, § 2`, `rozdz. 3, ak. 5–7` (`akapit 5` = `ak. 5`) |
| `bible` | Pismo Święte i komentarze werset po wersecie | `J 21`, `J 21,15`, `J 21,15-17`, `Ps 51(50),3`, `Mt 5,3-12; 6,1` |
| `numbered` | dokumenty z numerami (Kościół, prawo) | `nr 24`, `nn. 24–26`, `KKK 1234`, `kan. 915 § 1` |
| `aquinas` | Suma i dzieła tak zbudowane | `I, q. 2, a. 3`, `I-II, q. 90, a. 1, ad 2`, `III q. 75 a. 1 co.` |
| `decimal` | numeracja dziesiętna | `2.0121`, `4.1–4.116` |
| `sections` | paragrafy (§) | `§ 43`, `§§ 1–5`, `cz. II, xi` |

Każdy układ przyjmuje też strony (`s. 212`). Układ dzieła ustala się raz: z pola `scheme` dzieła albo z rodzaju (Biblia → `bible`, dokument → `numbered`, reszta → `pages`); dokument z innym `"scheme"` niż już zapisany tekst jest odrzucany.

Zasady:
- `loc` w zapisie dzieła, pełny (od najwyższego poziomu, który rozróżnia: „rozdz. 3, ak. 5”, nie samo „ak. 5”, jeśli akapity liczone są w rozdziałach).
- Nagłówek z `loc` nadaje miejsce blokom po nim (dziedziczenie aż do następnego `loc`). Na nagłówkach to samo miejsce może się powtarzać; na innych blokach powtórzone miejsce daje ostrzeżenie.
- Niezrozumiały zapis daje ostrzeżenie „miejsce … nieczytelne” albo „… reszta …” — popraw, nie ignoruj.
- **[ograniczenie]** `numbered` nie zna akapitów: „nr 5, ak. 2” jest czytane jako „nr 5”, a reszta jest po cichu odrzucana (bez ostrzeżenia). `pkt` / `ust.` nie są poziomami żadnego układu.

### 6.2. Numeracja oryginalna

Numery wydrukowane w źródle (rozdziały, paragrafy, numery dokumentu, wersety) przepisuj dokładnie — to one są adresami. Tytuł i numer nagłówka w `text` jak w druku; `loc` w zapisie układu.

### 6.3. Numeracja redakcyjna (gdy źródło jej nie ma)

Jeśli dzieło nie ma żadnej numeracji poniżej rozdziału, a jego fragmenty trzeba cytować bez stron (EPUB bez paginacji, tekst z sieci), wolno nadać **redakcyjne numery akapitów** w układzie `outline` (albo `pages` dla rozdziałów z numerem): `rozdz. N, ak. M` [sprawdzone: zapis czytany bez reszty, czytnik i `read_text` go znajdują].

Warunki:
- **Nigdy nie przedstawiaj numeracji redakcyjnej jako drukowanej**: nie wpisuj numerów do `text` akapitu; w `"edition": {"note": …}` napisz, że numery `ak.` są redakcyjne i według jakiej reguły je liczono.
- **Reguła liczenia deterministyczna** i zapisana: np. „od 1 w każdym rozdziale; liczy się każdy blok tekstu głównego (`paragraph`, `quote`, `list`); nie liczą się nagłówki, przypisy, podpisy, tabele, rysunki”. Ta sama reguła w całym dziele i przy każdej poprawce — inaczej odwołania przestaną trafiać.
- Rozdziały bez numeru w druku (Wstęp, Posłowie) dostają miejsce tylko wtedy, gdy kolejność rozdziałów jest jednoznaczna; w notce opisz, jak je policzono. W razie wątpliwości lepiej bez `loc` dla takiego rozdziału niż z niepewnym.
- **[ograniczenie]** Aplikacja nie rozróżnia w danych numerów redakcyjnych od drukowanych — jedyną informacją jest `edition.note`.

### 6.4. Gramatyka zapisu `outline` [sprawdzone]

Miejsce w `outline` to **ciąg poziomów, każdy z rodzajem i wartością**. Porównuje się oba — „ak. 1” w „ks. 1, § 1” to inne miejsce niż „ak. 1” w „cz. 1, rozdz. 1”.

```
miejsce   := poziom ("," poziom)*            ; kilka miejsc: "miejsce; miejsce"
poziom    := słowo liczba ("–" liczba)?       ; zakres tylko na jednym poziomie
słowo     := t. | cz. | ks. | rozdz. | § | ak.   (i odpowiedniki niżej)
liczba    := cyfry (także 0) | liczba rzymska (i v x l c d m)
kropkowy  := "I.2.3"  → rozdz. 1, § 2, ak. 3  (bez słów; od rozdziału w dół)
```

| poziom (od góry) | zapis kanoniczny | przyjmowane także |
|---|---|---|
| tom | `t.` | `tom`, `vol`, `volumen`, `bd`, `band` |
| część | `cz.` | `część`, `part`, `pars`, `teil`, `pt` |
| księga | `ks.` | `księga`, `lib`, `liber`, `book`, `buch` |
| rozdział | `rozdz.` | `rozdział`, `r`, `cap`, `c`, `caput`, `ch`, `chap`, `chapter`, `kap`, `kapitel` |
| paragraf | `§` | `sekcja`, `sect`, `sectio`, `section`, `art`, `artykuł` |
| akapit | `ak.` | `akapit`, `par`, `para`, `¶`, `abs` |

Reguły [sprawdzone w `app-source-text-check.mjs`, § 7]:
- **Najwyżej 6 poziomów, każdy najwyżej raz, porządek stały** (t. > cz. > ks. > rozdz. > § > ak.) — niezależnie od kolejności w zapisie. Dowolny poziom wolno pominąć.
- Liczby: cyfry (`0` dozwolone: „t. 0”), rzymskie (`rozdz. III` = `rozdz. 3`). **Liter nie ma**: „ak. a” zostaje jako nieprzeczytana reszta (ostrzeżenie), a pojedyncza litera `i v x l c d m` jest czytana jako liczba rzymska („ak. c” = ak. 100!) — dla podpunktów literowych użyj numeracji redakcyjnej i opisz ją w `edition.note`.
- Słowo spoza tabeli (`ust.`, `pkt`, `art. 5a`) zostaje **resztą** — import ostrzega „nieodczytana część”; takie `loc` nie trafia w odwołania.
- Ostrzeżenie „miejsce już było” porównuje **postać kanoniczną**: „r. III, ak. 2” i „rozdz. 3, ak. 2” to to samo miejsce.
- Wstęp, przedmowa, aneksy bez numeru: nie mają liczby — dostają numer redakcyjny w osobnej gałęzi (np. `cz. 0` dla wstępu, `cz. 9` dla aneksów, opisane w `edition.note`) albo nie dostają `loc` (§ 6.3).

### 6.5. Gałęzie wydania: poziomy oryginalne i redakcyjne [sprawdzone]

Wydanie złożone (np. definicje i prawa przed księgami, potem trzy księgi z sekcjami) ma **gałęzie** o różnych poziomach: „cz. 1, rozdz. 1, ak. 1–8” obok „ks. 1, § 1, ak. 1–2”. Tak się porównuje:

| A | B | wynik | dlaczego |
|---|---|---|---|
| `ks. 1, § 1, ak. 1–2` | `cz. 1, rozdz. 1, ak. 1–8` | rozłączne | każdemu brakuje poziomu, który drugi ma w środku swojego ciągu — inna gałąź |
| `ks. 1, § 1, ak. 3` | `ks. 2, § 1, ak. 3` | rozłączne | te same liczby, inna księga |
| `cz. 1` | `ks. 1` | rozłączne | żaden wspólny poziom |
| `rozdz. 3` | `rozdz. 3, ak. 5` | A zawiera B | B jest głębiej |
| `t. 1, rozdz. 3` | `rozdz. 3, ak. 5` | nakładają się | pominięty tom u góry, akapit u dołu — to nie inna gałąź |
| `rozdz. 3, ak. 5` | `rozdz. 3, § 2, ak. 5` | nakładają się | jeden zapis to podzbiór drugiego (cytat bez §) |
| `rozdz. 1, ak. 1–4` | `rozdz. 1, ak. 5–8` | rozłączne | zakresy przyległe |
| `rozdz. 1, ak. 1–5` | `rozdz. 1, ak. 4–8` | nakładają się | prawdziwe nakładanie |
| część od `ks. 1, § 1, ak. 3` do `ks. 1, § 3, ak. 4` | `ks. 1, § 2, ak. 7` | zawiera | zakres części biegnie w porządku dzieła, nie „§ 1–3 i ak. 3–4” osobno |

Zasady dla autora konwersji:
- **Jedna gałąź = jeden zestaw poziomów**, ten sam w każdym bloku tej gałęzi. Nie mieszaj „ks. 1, § 1, ak. 1” z „ks. 1, ak. 2” w jednej sekcji.
- Poziom redakcyjny (np. `cz.` grupująca księgi) wolno dodać nad oryginalnymi: `cz. 3, ks. 1, § 1, ak. 1` jest czytane poziom po poziomie [sprawdzone], a cytat „ks. 1, § 1, ak. 1” nadal je znajduje. Opisz go w `edition.note`. Nie jest to jednak wymagane: gałęzie rozróżniają się już po rodzajach poziomów.
- `read_text` (serwer) dopasowuje `loc` po początku zapisu: pisz w MCP tak, jak w danych (`rozdz. 3`, nie `r. 3`) — **[ograniczenie]** serwer nie zna synonimów poziomów.

## 7. Strony

### 7.1. Tylko prawdziwa paginacja

Strony zapisuje się wyłącznie wtedy, gdy źródło je ma: PDF/skan wydania drukowanego (numery z druku), EPUB z rzeczywistą listą stron (`page-list` w nav, kotwice `epub:type="pagebreak"` / `role="doc-pagebreak"`). **Nigdy nie wymyślaj stron** — z długości tekstu, z numeru ekranu, z pliku EPUB bez page-list. `pdf` (strona pliku) tylko dla PDF; `edition.pdfPageOffset`, gdy wszędzie drukowana = PDF − przesunięcie.

### 7.2. Granice stron

- Blok `page` stoi przed pierwszym blokiem strony; `{{page N}}` w środku bloku dokładnie tam, gdzie zaczyna się strona N (także w środku zdania i w przypisie, który przechodzi na następną stronę).
- **W tekście stronicowanym każda część zaczyna się blokiem `page`**, także jeśli poprzednia część kończy się na tej samej stronie. Ta wspólna strona nie dubluje tekstu: dwie części dzielące tylko stronę graniczną nie są uznawane za duplikat [sprawdzone]. Ta reguła **nie dotyczy** tekstów bez paginacji.
- **Każda strona ma swoją granicę** — także pusta, z samym rysunkiem, tablica: blok `page` (bez tekstu albo z blokiem `figure`). Luka 2–40 stron w jednej serii daje ostrzeżenie „Brak stron” [sprawdzone]. Strony nienumerowane w druku (np. wklejka z ilustracjami bez numeru): nie zmyślaj im numeru; jeśli wydanie liczy je w nawiasie kwadratowym (`[6]`), to osobna seria (§ 7.3). Strony, które w druku nie istnieją (różnica PDF–druk), pomiń.
- Kolejność: strona niższa po wyższej w tej samej serii daje ostrzeżenie — sprawdź kolejność.

### 7.3. Serie stron

Jedna książka może mieć kilka numeracji: rzymska przedmowa (`xii`), zwykła (`8`), dodatek z gwiazdką (`8*`), primy (`8'`, `8''` — także `8’`, `8”`, `8″` jako znaki typograficzne), w nawiasach (`(8)`, `[8]`), z literą przed (`A12`), z kilkoma znakami (`8**`). **Każdy taki zapis to inna seria — `8`, `[8]`, `8*`, `8'`, `8''`, `(8)`, `8**` to siedem różnych stron** [sprawdzone]. Pisz stronę dokładnie tak, jak jest wydrukowana. Litera **po** liczbie nie tworzy serii („8a” to strona 8 i reszta „a” — kolumna). W polu dzieła `pageSeries` podaj po jednej przykładowej stronie każdej serii w kolejności książki („xii 1 1*”) — od tego zależy porządek serii.

Ostrzeżenie o kolejności stron porównuje strony tylko w obrębie **jednej serii** — przejście między seriami (`[6]` → `6`, `2*` → `3`) nie daje ostrzeżenia [sprawdzone]. Część, która obejmuje kilka serii, ma zakres stron osobno w każdej serii; cytat „s. 2*” trafia tylko w strony z gwiazdką. `8”` (cudzysłów zamykający zaraz po liczbie) to ta sama seria co `8''`; cudzysłów otwierający („, “) w tekście pozostaje cudzysłowem. Wartość bloku `page` musi być dokładnie jedną etykietą strony — nic za nią.

### 7.4. Wspólne zakresy stron a duplikaty

Dwie części mogą dzielić stronę graniczną (koniec jednej, początek drugiej) — to poprawne. Jeżeli nowa część obejmuje te same miejsca albo te same strony co inna część z innym kluczem (więcej niż stronę graniczną), podgląd ostrzega „obejmuje te same miejsca — czy to nie ten sam fragment pod innym kluczem?” [sprawdzone] — to prawie zawsze duplikat: użyj klucza istniejącej części.

## 8. Przypisy

- Blok `note` z `id` = znak odsyłacza jak w druku („1”, „*”, „a”) — **czytnik pokazuje `id` jako znak**; w tekście `{{note id}}` w miejscu odsyłacza.
- **Zasięg `id`: jedna część.** Numeracja zaczynająca się od nowa w każdym rozdziale (= w każdej części) jest w porządku [sprawdzone]. Ten sam `id` dwa razy w jednej części daje ostrzeżenie „przypis powtórzony”; odsyłacz bez przypisu i przypis bez odsyłacza — też.
- **[ograniczenie]** Jeśli numeracja przypisów zaczyna się od nowa w obrębie jednej części (np. w każdym podrozdziale), znaki muszą być rozróżnione (np. „2.1”, „2.2”) — a czytnik pokaże wtedy ten zapis zamiast drukowanego „1”. Zapisz to w `edition.note`. Alternatywa: części na poziomie podrozdziałów, jeśli to sensowne jednostki.
- Przypis stoi po akapicie z odsyłaczem albo na końcu części. **Przypisy końcowe** (na końcu książki lub rozdziału) — w tej części, do której odsyłają, nie w osobnej części „Przypisy”.
- Przypis, który przechodzi na następną stronę: jeden blok `note` z `{{page …}}` w miejscu przejścia.
- Odsyłacz, którego przypisu nie da się znaleźć: zostaw `{{note …}}` i dodaj blok `note` z tekstem `{{? brak przypisu w źródle}}` albo z niepewną lekturą i `"uncertain": true` — nie wymyślaj treści.
- **Odsyłacze w każdym miejscu z tekstem** liczą się tak samo: w akapicie, w treści i tytule `statement` (także zagnieżdżonego, np. w dowodzie), w komórce i nagłówku tabeli, w jej podpisie, w podpisie i opisie rysunku, w liście [sprawdzone]. Blok `note` stoi w tej samej części, nie wewnątrz `statement`.
- **Drobny podział dzieła** (część = sekcja): przypis, do którego odsyłają dwie części (wspólny przypis końcowy), wpisz **do każdej z nich, z tym samym `id` i tą samą treścią** [sprawdzone] — w danych nie ma odsyłaczy między częściami. W `edition.note` napisz, że przypis jest powielony.
- **EPUB — graf odsyłaczy, zanim podzielisz**: zbierz każdy odsyłacz jako parę (plik XHTML, `id` fragmentu) → cel (plik, `#id`), nie sam numer — numery powtarzają się między plikami. Dopiero według tego grafu przydziel przypisy częściom; przypis bez odsyłacza i odsyłacz bez celu wypisz w raporcie. **Nigdy nie usuwaj przypisu**, żeby zgasić ostrzeżenie: brakujący odsyłacz → `{{note id}}` w miejscu z druku albo przypis zostaje z ostrzeżeniem, opisany w raporcie.

## 9. Etykiety: twierdzenia, rysunki, tabele, wzory, ćwiczenia

- `statement` — `kind` z listy: definition, theorem, lemma, proposition, corollary, axiom, conjecture, fact, property, example, remark, exercise, problem, solution, answer, proof, notation, algorithm (skrót: `{"type": "theorem", …}`); `label` jak w druku („Twierdzenie 2.3”, „Ćwiczenie 3.1”), `title` — nazwa własna („o trzech ciągach”), treść w `text` albo zagnieżdżona w `blocks` (do 4 poziomów). Dowód, rozwiązanie i odpowiedź nie są celami odwołań.
- `figure` — `label` („Rys. 3.1”), `text` = podpis z druku, `alt` = opis tego, co widać, napisany przez przepisującego.
- `table` — `label`, `text` = podpis, `columns`, `rows`.
- Wzór numerowany: `$$ … \tag{2.4} $$` — etykieta „(2.4)”.
- Odwołanie w tekście: `{{ref Twierdzenie 2.3}}`, `{{ref (2.4)}}`, `{{ref rys. 3.1}}` — działa także między częściami; brak celu daje ostrzeżenie (cel może być w części, której jeszcze nie zaimportowano).
- Trzy różne rzeczy: **widoczny podpis** (z druku, w `text`), **identyfikator techniczny** (`label` — tylko wydrukowana etykieta; nie wymyślaj „Rys. 7”, gdy rysunek nie ma numeru — wtedy bez `label`, sam podpis i `alt`), **opis redakcyjny** (w `alt`, nigdy jako podpis).
- Kilka rysunków na jednej stronie: każdy osobnym blokiem `figure` z własną etykietą, w kolejności druku. Ta sama etykieta dwa razy w części daje ostrzeżenie (odwołania trafią w pierwszą).

### 9.1. Wzory: zapis, ukośniki, sprawdzanie [sprawdzone w `app-source-text-check.mjs`, § 8]

**Dwie warstwy ucieczki.** Najpierw piszesz tekst tak, jak ma go zobaczyć czytnik (warstwa LaTeX / znaczników), potem zapisujesz go jako napis JSON — **każdy `\` podwojony**:

| w czytniku (tekst) | w pliku JSON | co to jest |
|---|---|---|
| `Koszt \$25` | `"Koszt \\$25"` | dolar jako znak, nie początek wzoru → „Koszt $25” |
| `$\Delta S = \frac{Q}{T}$` | `"$\\Delta S = \\frac{Q}{T}$"` | wzór w tekście |
| `$50\%$` | `"$50\\%$"` | procent we wzorze (sam `%` w LaTeX to komentarz) |
| `$\{x\}$` | `"$\\{x\\}$"` | nawiasy klamrowe jako znaki |
| `$$E = mc^2 \tag{2.4}$$` | `"$$E = mc^2 \\tag{2.4}$$"` | wzór wystawiony z etykietą „(2.4)” |
| makro `\alphav` | `"edition": {"macros": {"\\alphav": "\\alpha_v"}}` | własny skrót książki |

Pojedynczy `\` w JSON psuje tekst: `"\frac"` to znak sterujący `\f` + „rac”. Import naprawia najczęstsze takie błędy i **mówi o tym** („Poprawiono we wzorach …”) — to ratunek, nie reguła: oddawaj dokument bez tych ostrzeżeń.

**Nazwa polecenia kończy się na pierwszym znaku, który nie jest literą.** `\DeltaS` to JEDNO (nieznane) polecenie, nie `\Delta` i `S`; podobnie `\alphav`, `\cdotx`, `\inA`. Pisz `\Delta S`, `\Delta{}S` albo `{\Delta}S`. Import przy błędzie „Undefined control sequence” podpowiada podział („chodziło o „\Delta S”?”), ale **niczego nie zmienia sam** — to może być makro, którego brakuje w `edition.macros`. Makro z `edition.macros` jest poleceniem jak każde inne.

**Ograniczniki czytnika** (ten sam podział w imporcie, w czytniku i w `check_import`):
- `$…$` — wzór w tekście: zaraz po otwierającym `$` nie ma spacji, zamykający `$` nie stoi po spacji ani przed cyfrą, przed otwierającym `$` nie ma litery ani cyfry. `$$…$$` — wzór wystawiony.
- `$x$$y$` — czytnik widzi dwa wzory, ale Markdown, Pandoc i narzędzia EPUB czytają `$$` jako wzór wystawiony; import ostrzega „wzory obok siebie bez spacji”. Pisz `$x$ $y$` albo jeden wzór `$x y$`.
- `$$a$ i $b$$` — od pierwszego `$$` do następnego `$$` to JEDEN wzór wystawiony z `$` w środku (KaTeX: „Can't use function '$' in math mode”); import ostrzega „sklejone wzory”.
- Dolar, który nie zaczyna wzoru i nie jest `\$`, daje ostrzeżenie „pojedynczy znak $”.

**Sprawdzanie KaTeX — wszędzie, gdzie jest tekst**: akapit, nagłówek, lista, kolumny, komórki i podpis tabeli, przypis, tytuł i treść `statement`, podpis i `alt` rysunku [sprawdzone]. `check_import` (`source-text`, `work-with-text`) składa wzory tym samym KaTeX co czytnik, z makrami wydania; błąd daje ostrzeżenie z miejscem i wzorem; ponad 25 błędów — reszta jako liczba („…i jeszcze N wzorów”), nigdy po cichu. **Wzór, który się składa, nie musi być wierny**: składnia nie sprawdza, czy to wzór z książki — porównaj z obrazem strony (§ 15 pkt 3).

## 10. Obrazy niosące informację

Format przechowuje **tylko tekst** rysunku: etykietę, podpis i opis (`alt`, do 4000 znaków). Nie przechowuje pliku obrazu. Dlatego: opisz w `alt` wszystko, co jest informacją (osie, wartości, napisy na rysunku, relacje), dane wykresu przepisz jako `table`, schemat — opisem słownym. **Nigdy nie twierdź, że rysunek został odtworzony** — opis jest opisem. Mapy, nuty, rękopisy: podpis + opis + `"uncertain": true` tam, gdzie odczyt jest niepewny.

### 10.1. Wzory jako obrazki

EPUB i skany często mają wzory tylko jako pliki obrazów (`<img src="math/eq0042.png">`). Taki wzór trzeba **przepisać do LaTeX z obrazu** — nie z nazwy pliku, nie z `alt="equation"`:
- Przepisz cały wzór, sprawdź go z obrazem (wskaźniki, potęgi, znaki, nawiasy), potem KaTeX (`check_import`).
- **Ten sam plik obrazu = ten sam wzór**: przepisz go raz i używaj tej samej postaci we wszystkich miejscach (zbierz pary plik → LaTeX, zanim zaczniesz).
- Odczyt niepewny: wzór + `{{? …}}` w tekście zaraz po nim albo blok z `"uncertain": true`; wzoru nieczytelnego nie zgaduj — `{{gap}}` w jego miejscu i wpis w raporcie.
- **Tekst z lukami we wzorach nie jest kompletny matematycznie** — napisz w `edition.note` i w raporcie, ile wzorów jest niepewnych lub brakuje i gdzie.

## 11. EPUB

- Czytaj **pakiet**: `META-INF/container.xml` → plik OPF → `metadata` (tożsamość), `manifest` (pliki), **`spine` (kolejność czytania — jedyna miarodajna)**, nav (EPUB 3) / NCX (EPUB 2) — spis treści, **niewyczerpujący** (pomija pliki, sekcje bez tytułu, przypisy).
- **Granica pliku XHTML ≠ granica rozdziału**: rozdział bywa podzielony na kilka plików, a jeden plik może zawierać kilka rozdziałów. Dziel według nagłówków (`h1`–`h6`, `section` z `epub:type`) i spisu, nie według plików.
- Kotwice (`id`) i odsyłacze (`a href="…#…"`) — tylko do ustalenia, który przypis należy do którego odsyłacza; `epub:type="noteref"` / `"footnote"` / `"endnote"` / `role="doc-…"`. Przypisy z osobnego pliku wpisz do części, która do nich odsyła.
- **Paginacja tylko z prawdziwych kotwic stron** (`page-list`, `pagebreak`): wtedy bloki `page` / `{{page …}}` dokładnie w miejscach kotwic, a reguła „część zaczyna się od `page`” obowiązuje. Bez nich — **żadnych stron**; adresem jest struktura (`outline`, ewentualnie numeracja redakcyjna z § 6.3).
- CSS: nie przenosi się; z klas odczytaj tylko znaczenie (wcięcie cytatu → `quote`, kapitaliki w nagłówku → `heading`). MathML → LaTeX w `$…$`. Tabele HTML → `table`. Obrazy → `figure` (§ 10).

### 11.1. Matematyka z EPUB: całe wyrażenia

Konwertery EPUB rozbijają matematykę na elementy HTML: `<i>v</i><sup>2</sup>`, `<span class="math">Δ</span><i>S</i>`, osobne `<math>` dla każdej litery. **Nie zamieniaj każdego elementu na osobny wzór** — to daje `$v$$^2$`, `$\Delta$$S$` (§ 9.1).
- Odtwórz **całe wyrażenie** jako jeden wzór: „<i>v</i><sup>2</sup> = 2<i>as</i>” → `$v^2 = 2as$`. Granica wzoru to granica wyrażenia w zdaniu, nie granica elementu.
- **Nie każde `<sup>` to matematyka**: odsyłacz przypisu (`<sup><a epub:type="noteref">`) → `{{note …}}`; liczebnik porządkowy („1<sup>st</sup>”, „XIX<sup>e</sup>”), skrót, kolejność wydania — zwykły tekst (bez indeksu górnego albo opis w `edition.note`). Matematyka tylko wtedy, gdy wyrażenie jest matematyczne w treści.
- Kursywa pojedynczej litery w zdaniu matematycznym (`<i>x</i>`) to zmienna → `$x$`; kursywa słowa — wyróżnienie, nie wzór.
- MathML (`<math>`) → LaTeX całego elementu; sprawdź, czy sąsiednie elementy `<math>` nie są jednym wyrażeniem.
- Po konwersji: ostrzeżenia „wzory obok siebie”, „sklejone wzory” i KaTeX w `check_import` to prawie zawsze ślady rozbitego wyrażenia — popraw konwersję, nie pojedyncze miejsca.

## 12. PDF i skan

- Zakładki PDF (bookmarks) i etykiety stron PDF (page labels) — pomoc przy strukturze i paginacji, ale **miarodajny jest numer wydrukowany na stronie**. `pdf` = numer strony pliku.
- Tekst główny w **akapitach, nie liniach**: łącz linie, usuwaj dzielenie wyrazów na końcu linii (tylko wtedy, gdy łącznik jest typograficzny, nie częścią wyrazu).
- **Żywa pagina** (nagłówek/stopka z tytułem i numerem) nie jest tekstem — pomiń; numer z niej to strona.
- **Kolumny**: czytaj kolumnę po kolumnie w kolejności druku, nie wierszami w poprzek.
- **Obszar przypisów** na dole strony → bloki `note`; przypis przechodzący na kolejną stronę — jeden blok z `{{page …}}`.
- **Zepsute kodowanie** (warstwa tekstowa z błędnymi znakami, ligatury, polskie znaki jako inne litery): odczytaj z obrazu strony; czego nie da się odczytać — `{{? …}}` / `"uncertain": true`.
- **Wydanie ≠ skan**: opisujesz wydanie (strona tytułowa, redakcyjna), nie plik; rok i wydawca z druku, **nigdy z nazwy pliku**.

## 13. Zalecenia według rodzaju źródła

- **Podręczniki**: `pages`; części = rozdziały; `statement` dla definicji, twierdzeń, przykładów, ćwiczeń, rozwiązań; wzory LaTeX z `\tag`; `figure`, `table`; makra książki w `edition.macros`.
- **Artykuły**: dzieło `article` z `container` → czasopismo (w `entries`), `pages` w opisie; jedna część dla krótkiego artykułu, kilka dla długiego (według sekcji); strony z druku.
- **Literatura i poezja**: części = rozdziały / utwory; wiersz: każda strofa jako blok (wersy rozdzielone `\n` w `text`) albo `list` dla wyliczeń; nie zmieniaj łamania wersów; numery wersów, jeśli są w druku, w `loc` (`outline`/`sections`).
- **Komentarze biblijne**: dzieło z `"scheme": "bible"`; `loc` z wersetami na nagłówkach jednostek komentarza (powtarzalne) i na wersetach przekładu; rodzaje komentarza (przekład, analiza, komentarz teologiczny) jako nagłówki bez `loc` albo z `loc` zakresu; strony z druku jak zwykle. Uwaga: dwie części o pokrywających się zakresach wersetów dostaną ostrzeżenie o nakładaniu.
- **Dzieła teologiczne i filozoficzne**: zachowaj ich własną numerację (`aquinas`, `decimal`, `sections`, `outline`), nie tylko strony.
- **Dokumenty kościelne**: `numbered`, `loc` = numer dokumentu na każdym numerowanym akapicie; przypisy dokumentu jako `note`.
- **Księgi liturgiczne (pełny tekst drukowanego wydania)**: `pages` z seriami stron (`pageSeries`), rubryki jako zwykły tekst w kolejności druku. Ustrukturyzowana biblioteka liturgiczna (obchody, teksty, przypisania) to osobny format `liturgy` — nie ten.
- **Prace zbiorowe**: tekst dołącza się do JEDNEGO dzieła, a część nie ma pola autora. Jeśli rozdziały różnych autorów będą cytowane osobno, zrób każdy rozdział osobnym dziełem `chapter` z `authors`, `container` → tom (tom w `entries`, z `editors`) i `pages`, i dołącz do niego jego tekst — jeden dokument na rozdział. Tekst całego tomu jako jednego dzieła: autor rozdziału tylko w nagłówku (ograniczenie, § 17).

## 14. Aktualizacja i stabilność odwołań

- To samo dzieło: ten sam klucz (`"work": "@klucz"`), te same klucze części, ten sam `scheme`.
- Część z tym samym `key` **zastępuje** poprzednią w całości [sprawdzone]; identyczna — nic się nie zapisuje. Części **niewymienione w dokumencie zostają bez zmian** [sprawdzone]. Nowy `key` — dochodzi nowa część.
- Od 2026-12-10 import także **poprawia, usuwa, przemianowuje, dzieli i łączy** zapisane części — § 14.1.
- Odwołania (cytaty, Cogita, Skryptorium) wskazują **miejsca i strony**, nie klucze części ani numery bloków — przetrwają poprawkę, dopóki te same miejsca i strony są w tekście. Nie zmieniaj więc `loc`, reguły numeracji redakcyjnej ani numerów stron bez powodu w źródle.
- Porównanie miejsc w `outline` uwzględnia rodzaj poziomu (§ 6.5) od 2026-12-08. **Żadne zapisane `loc` nie zmienia przez to znaczenia** i nic nie trzeba importować ponownie: zmieniło się tylko to, które pary miejsc uznaje się za nakładające — fałszywe ostrzeżenia między gałęziami znikają, cytaty trafiają jak wcześniej. Dodanie poziomu redakcyjnego nad istniejącymi `loc` (np. `cz. 3, …`) zmienia już adresy — rób to tylko przy pierwszym imporcie, nie w aktualizacji.

### 14.1. Poprawki istniejącego tekstu (export_text → zmiany → check_import)

1. **Pobierz tekst**: `export_text(text)` zwraca dokument dokładnie w formacie importu — bloki tak, jak są zapisane, `"base"` (stan całego tekstu) i przy każdej części `"rev"` (stan tej części). `indexed: true` daje bloki płasko z numerem `"n"` (do `edits` i `take`), domyślnie zagnieżdżone. Długi tekst przychodzi stronami (`NextPart`, `NextStart`); część niepełna ma `"partial"` i **nigdy** nie wraca jako `"blocks"` (import ją odrzuci — usunąłby resztę).
2. **Napisz tylko zmiany** — ten sam `"work"`, ten sam `"base"`; przy każdej części dokładnie jeden rodzaj treści:

| przy części | co robi | wymaga |
|---|---|---|
| `"blocks": […]` | część w całości (nowa albo zastąpiona) — jak dotąd | — (`rev` zalecany) |
| `"edits": [ … ]` | poprawki zapisanych bloków; `n` liczone w stanie **przed** poprawkami | `"rev"` |
| `"take": [ … ]` | część złożona z zapisanych części: podział, połączenie, przeniesienie z innego dzieła | — |
| `"remove": true` | część znika | `"rev"` |
| nic | bloki zostają; zmienia się `label`, `order` albo klucz (`"portion": {"key": "nowy", "oldKey": "stary"}`, identyfikator zostaje) | — |

`edits`: `{"n": 12, "block": {…}, "was": "słowa, które teraz tam stoją"}` (zastąp; `was` — zabezpieczenie: blok musi je zawierać), `{"n": 12, "delete": true}`, `{"after": 12, "blocks": […]}` (wstaw za blokiem; `-1` = na początek), `{"into": 12, "blocks": […]}` (dopisz wewnątrz twierdzenia/dowodu). Blok w twierdzeniu, za którym coś wstawiasz, zostaje w twierdzeniu.

`take`: `{"key": "rozdz-1", "first": 0, "last": 9}` — bloki 0–9 części `rozdz-1` (bez `first`/`last` — cała); z innego dzieła: `"work": "@inne"`; `"move": true` zabiera całą część z tamtego tekstu (w jednym zapisie: tu dochodzi, tam znika). Zakres nigdy nie tnie twierdzenia. Wszystko liczy się względem stanu przed importem, więc część może się podzielić sama: `rozdz-1` bierze bloki 0–9 siebie samej, nowa `rozdz-1b` — bloki od 10.

Na poziomie dokumentu: `"replace": [{"find": "błendem", "with": "błędem", "count": 3, "parts": ["rozdz-1"]}]` — zamiana w całym tekście (w `text`, `title`, `alt`, listach, tabelach; nie w etykietach); **wymaga `"base"`**; `count` — ile razy ma wystąpić (inna liczba = błąd, nic się nie zmienia).

3. **`check_import` (format `source-text`)** liczy zmiany względem zapisanego tekstu (z odpisu dla AI): podaje wiersz na część (np. „poprawki: 2 zmienione, 1 usunięty, 0 dodanych”), usunięcia, przeniesienia, i wszystkie błędy naraz. Gdy właściciel zmienił tekst po odczycie, `rev`/`base` się nie zgadzają — import w aplikacji odmawia; przeczytaj ponownie (`export_text`) i powtórz zmianę. Nic nie ginie po cichu.
4. Każda nowa treść przechodzi te same sprawdzenia co zwykły import (miejsca, strony, przypisy, wzory, nakładanie) — przykład w § 18.11.

### 14.2. Wydania, przekłady i cytaty bez pełnego tekstu

- **Dzieło bez tekstu jest pełnoprawne.** Cytat (`quote`: `text`, `work`, `locator`) wskazuje dzieło także wtedy, gdy pełnego tekstu nie ma — utwórz dzieło (`library`), choćby tylko z tytułem, autorem i rokiem.
- **Inne wydanie** (wydawnictwo, rok, przekład, opracowanie) to **osobne dzieło** z `"editionOf"` wskazującym oryginał; każde może mieć własny pełny tekst. Stron jednego wydania nigdy nie szuka się w innym; miejsca struktury (werset, numer, rozdział) — tak, z dopiskiem, że to tekst innego wydania.
- **Cytat a pełny tekst**: gdy dzieło ma tekst, aplikacja porównuje cytat z tekstem w jego miejscu — zgodny / jest, ale gdzie indziej / różni się (z tym, co stoi w tekście) / nie znaleziono. Wielkość liter, interpunkcja i cudzysłowy się nie liczą, litery (z diakrytykami) tak; `…` i `[…]` to luki. Import tekstu ostrzega o cytatach dzieła, które różnią się od nowego tekstu; `get_entry` cytatu ma `textCheck`. Cytat się **nie** zmienia sam — to, co zapisał cytujący, zostaje; poprawia człowiek.
- Dwa teksty tego samego wydania w jednej bibliotece to błąd (dwa wpisy dzieła o tym samym ISBN): połącz dzieła (zakładka „Duplikaty”) albo przenieś części przez `take` z `"move": true`.
- **Łączenie bibliotek** (Ustawienia biblioteki → „Połącz z inną biblioteką”): wszystkie wpisy z identyfikatorami przechodzą do drugiej biblioteki, odwołania zostają; dzieła na pewno te same (ISBN/ISMN/DOI) są scalane, chyba że oba mają pełny tekst.

## 15. Rodzaje sprawdzania

1. **Składnia**: JSON parsuje się (jeden obiekt, bez komentarzy).
2. **Kompletność**: wszystko ze źródła jest w JSON (porównanie z planem z § 3, ze spisem treści i z liczbą stron).
3. **Wierność wizualna**: porównanie wybranych stron z obrazem źródła (akapity, przypisy, wzory, kolejność kolumn).
4. **Import w aplikacji**: `check_import` (§ 2), potem podgląd importu u właściciela — bez błędów; każde ostrzeżenie wyjaśnione.
5. **Czytnik i cytowanie**: po imporcie `list_texts`, `read_text` z kilkoma miejscami, stronami i etykietami, `search_text` z kilkoma słowami — czy trafiają tam, gdzie trzeba.

`check_import` sprawdza punkt 4 — nie zastępuje punktów 2, 3 i 5.

**Jak czytać ostrzeżenia.** `check_import` grupuje jednakowe komunikaty (liczba + przykłady) i zwraca wszystkie błędy naraz. Każde ostrzeżenie mówi, **gdzie**: „Część N:” (kolejna część dokumentu), klucz i nazwa części, „blok 4.2” (blok 4, w nim drugi zagnieżdżony), zapis `loc` taki, jak w dokumencie; ostrzeżenia o nakładaniu podają oba zakresy w postaci kanonicznej („ks. 1, § 1, ak. 1–2 / cz. 1, rozdz. 1, ak. 1–8”). Listy są ucinane jawnie: „…i jeszcze N” — nigdy po cichu. Przyczyny, które to zwykle są **błędem konwersji, nie kodu**:

| ostrzeżenie | zwykła przyczyna | poprawka |
|---|---|---|
| nakładanie się miejsc między częściami | ta sama gałąź podzielona dwa razy albo różne zestawy poziomów w jednej gałęzi | jedna gałąź = jeden zestaw poziomów (§ 6.5) |
| „nieodczytana część” w `loc` | poziom spoza gramatyki (`ust.`, litera) | § 6.4 |
| „miejsce już było” | ten sam akapit dwa razy (także w innym zapisie) | numeracja redakcyjna (§ 6.3) |
| KaTeX „Undefined control sequence” + podpowiedź | sklejona nazwa polecenia (`\DeltaS`) albo brak makra | spacja / `edition.macros` (§ 9.1) |
| „sklejone wzory”, „wzory obok siebie”, „pojedynczy znak $” | rozbite wyrażenie z EPUB | całe wyrażenia (§ 11.1) |
| odsyłacz bez przypisu / przypis bez odsyłacza | przypis w innej części, numer zamiast pary plik#id | graf odsyłaczy (§ 8) |

## 16. Tok pracy przed oddaniem (obowiązkowy, 17 kroków)

1. **Źródło i tożsamość**: wydanie z druku / metadanych (nie z nazwy pliku); istniejące dzieło sprawdzone (`search_entries`, `list_texts`) — jeśli jest, jego klucz i jego `scheme`.
2. **Plan struktury** (§ 3): spis, wszystkie poziomy nagłówków, gałęzie (§ 6.5), paginacja i serie (§ 7.3), przypisy, rysunki, tabele, wzory, aneksy.
3. **Gramatyka miejsc** (§ 6.4): zestaw poziomów każdej gałęzi zapisany przed pisaniem JSON; numeracja redakcyjna z regułą w `edition.note`.
4. **EPUB/PDF czytany jako całość**: spine / kolejność kolumn, żywa pagina usunięta, akapity zamiast linii (§ 11, § 12).
5. **Graf przypisów** (§ 8): pary plik#id → cel; każdy przypis przydzielony części, która do niego odsyła; wspólne powielone.
6. **Matematyka**: wyrażenia odtworzone w całości (§ 11.1), wzory z obrazków przepisane, ten sam obraz = ten sam wzór, luki nazwane (§ 10.1); makra w `edition.macros`.
7. **JSON**: jeden obiekt, `"format": "recreatio/source-text"`, `"version": 1`, właściwy `"scheme"`; każdy `\` LaTeX podwojony (§ 9.1, tabela).
8. **Klucze i kolejność**: krótkie, stałe, unikalne; przy aktualizacji dotychczasowe; `order` jak w źródle.
9. **Nagłówki i cele**: wszystkie poziomy, numer i tytuł jak w druku; każdy cytowalny fragment ma miejsce, stronę albo etykietę.
10. **Strony**: tylko prawdziwe; każda strona ma granicę; część stronicowana zaczyna się blokiem `page`; `pageSeries` ustawione.
11. **Etykiety, tabele, rysunki**: etykieta tylko drukowana, `\tag` jak w druku, tabele kompletne, opis w `alt`.
12. **Niepewne miejsca**: `{{? …}}`, `{{gap}}`, `"uncertain": true` — nigdy po cichu poprawione.
13. **`check_import`** (duży plik: `start_upload` + POST + `check_import` z `upload`): zero błędów.
14. **Każde ostrzeżenie** wyjaśnione albo usunięte u źródła (tabela w § 15) — zwłaszcza: nakładanie się, `loc` z resztą, KaTeX, sklejone wzory, przypisy.
15. **Pokrycie i duplikaty**: liczba części, bloków i stron zgodna z planem; nic pominięte (wstęp, aneksy, przypisy końcowe); żaden fragment w dwóch częściach.
16. **Wierność**: wybrane strony (z wzorami, tabelami, przypisami) porównane z obrazem źródła — KaTeX sprawdza składnię, nie wierność.
17. **Raport dla właściciela**: co jest redakcyjne, co niepewne, ile wzorów i przypisów ma luki, które ostrzeżenia zostały i dlaczego; po imporcie `read_text`/`search_text` z kilkoma miejscami, stronami i etykietami.

## 17. Ograniczenia obecnej wersji

- Brak pola autora części (prace zbiorowe — § 13); brak pliku obrazu (tylko podpis i opis — § 10); brak oznaczenia numeracji redakcyjnej w danych (tylko `edition.note`).
- Poprawki (§ 14.1) widzą tekst tak, jak pokazuje go odpis dla AI; odpis sprzed 2026-12-10 nie ma bloków w postaci zapisanej — `export_text` prosi wtedy, by właściciel raz otworzył Bibliotekę.
- Nieznane pola bloków są pomijane bez ostrzeżenia (§ 5).
- `numbered` po cichu odrzuca dalsze poziomy („nr 5, ak. 2” = „nr 5”).
- `check_import` dla `source-text` zna tekst, który już jest w Bibliotece, tylko gdy jest on w udostępnionych zbiorach (inaczej sprawdza względem pustego tekstu i mówi to w uwadze).
- Ostrzeżenie o kolejności stron przy przeplatanych seriach bywa fałszywe (§ 7.3).
- Numer przypisu powtarzający się w jednej części wymaga sztucznego `id` (§ 8); przypis wspólny dla dwóch części trzeba powielić (§ 8).
- `outline`: zakres tylko na jednym poziomie w jednym `loc` („ak. 1–8”, nie „rozdz. 1, ak. 3 – rozdz. 2, ak. 4”); brak liter jako numerów; pojedyncza litera i/v/x/l/c/d/m czytana jako liczba rzymska (§ 6.4).
- `read_text` na serwerze nie zna synonimów poziomów („r. 3” ≠ „rozdz. 3”) — pisz zapis z danych (§ 6.5).
- Import nie ma pola na „wzór z obrazka” ani na kompletność matematyczną — tylko `{{? …}}`, `{{gap}}`, `uncertain` i `edition.note` (§ 10.1).

## 18. Przykłady

Wszystkie przykłady są zmyślone albo z tekstów domeny publicznej i przechodzą przez prawdziwy plan importu bez błędów i bez ostrzeżeń (`frontend/scripts/app-source-guide-check.mjs`). Pliki: `templates/library/examples/`.

### 18.1. Książka stronicowana, dwa rozdziały dzielące stronę 12

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-ksiazka-1931",
    "data": { "workType": "book", "title": "O ogrodach klasztornych", "subtitle": "Szkice", "authors": ["@nowak-jan"], "publisher": "Wydawnictwo Przykładowe", "place": "Kraków", "year": "1931", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "nowak-jan", "data": { "personType": "person", "givenNames": "Jan", "surname": "Nowak" } }
  ],
  "scheme": "pages",
  "edition": { "language": "pl", "pdfPageOffset": 6 },
  "portions": [
    {
      "portion": { "key": "rozdz-1", "label": "Rozdział I. Mury", "order": 1 },
      "blocks": [
        { "type": "page", "page": "11", "pdf": 17 },
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "Rozdział I. Mury" },
        { "type": "paragraph", "text": "Ogród klasztorny zaczyna się od muru. Mur nie zamyka, lecz wyznacza miejsce, w którym można się zatrzymać.{{note 1}}" },
        { "type": "paragraph", "text": "Za murem rosną zioła, a przy furcie stoi stara grusza, o której {{page 12 pdf 18}} mówi się, że pamięta pierwszych braci." },
        { "type": "note", "id": "1", "text": "Por. rozdz. II niniejszej książki." }
      ]
    },
    {
      "portion": { "key": "rozdz-2", "label": "Rozdział II. Studnia", "order": 2 },
      "blocks": [
        { "type": "page", "page": "12", "pdf": 18 },
        { "type": "heading", "level": 1, "loc": "rozdz. 2", "text": "Rozdział II. Studnia" },
        { "type": "paragraph", "text": "Na środku wirydarza jest studnia. Wszystkie ścieżki prowadzą do niej i od niej się zaczynają." },
        { "type": "paragraph", "text": "Kto czerpie wodę, musi się pochylić {{page 13 pdf 19}} — i to jest pierwsza lekcja ogrodu." }
      ]
    }
  ]
}
```

### 18.2. EPUB bez numerów stron

Bez bloków `page`; adresem jest struktura (`outline`).

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-epub-2024",
    "data": { "workType": "book", "title": "Krótka droga przez psalmy", "authors": ["@wisniewska-anna"], "publisher": "Wydawnictwo Przykładowe", "year": "2024", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "wisniewska-anna", "data": { "personType": "person", "givenNames": "Anna", "surname": "Wiśniewska" } }
  ],
  "scheme": "outline",
  "edition": { "language": "pl", "note": "Wydanie EPUB bez numeracji stron drukowanych (brak page-list). Miejsca to rozdziały wydania." },
  "portions": [
    {
      "portion": { "key": "rozdz-1", "label": "1. Psalm pierwszy", "order": 1 },
      "blocks": [
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "1. Psalm pierwszy" },
        { "type": "paragraph", "text": "Psałterz otwiera się błogosławieństwem. Zanim padnie jakakolwiek prośba, pada obietnica." },
        { "type": "heading", "level": 2, "text": "Drzewo nad wodą" },
        { "type": "paragraph", "text": "Obraz drzewa zasadzonego nad strumieniem nie mówi o szybkim wzroście, lecz o wytrwałym korzeniu.{{note 1}}" },
        { "type": "note", "id": "1", "text": "Por. Jr 17,8." }
      ]
    },
    {
      "portion": { "key": "rozdz-2", "label": "2. Psalm drugi", "order": 2 },
      "blocks": [
        { "type": "heading", "level": 1, "loc": "rozdz. 2", "text": "2. Psalm drugi" },
        { "type": "paragraph", "text": "Drugi psalm przenosi nas z ogrodu na plac, na którym narody spiskują." }
      ]
    }
  ]
}
```

### 18.3. EPUB z kotwicami stron (page-list)

Strony z kotwic, rzymska przedmowa i zwykłe strony; bez `pdf`.

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-epub-strony-2019",
    "data": { "workType": "book", "title": "Mała historia dzwonów", "authors": ["@zielinski-piotr"], "publisher": "Wydawnictwo Przykładowe", "year": "2019", "edition": "wyd. 2", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "zielinski-piotr", "data": { "personType": "person", "givenNames": "Piotr", "surname": "Zieliński" } }
  ],
  "scheme": "pages",
  "edition": { "language": "pl", "note": "EPUB z listą stron (nav page-list) odpowiadającą wydaniu drukowanemu z 2019 r.; granice stron wzięte z kotwic epub:type=\"pagebreak\"." },
  "portions": [
    {
      "portion": { "key": "wstep", "label": "Wstęp", "order": 1 },
      "blocks": [
        { "type": "page", "page": "ix" },
        { "type": "heading", "level": 1, "text": "Wstęp" },
        { "type": "paragraph", "text": "Dzwon jest instrumentem, który gra dla tych, którzy go nie widzą. Ta książka opowiada {{page x}} o jego drodze z odlewni na wieżę." }
      ]
    },
    {
      "portion": { "key": "rozdz-1", "label": "1. Odlewnia", "order": 2 },
      "blocks": [
        { "type": "page", "page": "1" },
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "1. Odlewnia" },
        { "type": "paragraph", "text": "Forma dzwonu powstaje z gliny, wosku i cierpliwości. Odlewnik mierzy grubość ścianki {{page 2}} szablonem, który przechodzi z ojca na syna." }
      ]
    }
  ]
}
```

### 18.4. Akapity numerowane redakcyjnie

Reguła liczenia w `edition.note`; numery tylko w `loc`, nie w tekście.

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-rozwazania-2025",
    "data": { "workType": "book", "title": "Rozważania o ciszy", "authors": ["@kaminski-tomasz"], "year": "2025", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "kaminski-tomasz", "data": { "personType": "person", "givenNames": "Tomasz", "surname": "Kamiński" } }
  ],
  "scheme": "outline",
  "edition": { "language": "pl", "note": "Numery akapitów (ak.) są REDAKCYJNE: nadane przy imporcie, w źródle ich nie ma. Liczone od 1 w każdym rozdziale; liczy się każdy akapit tekstu głównego (paragraph, quote, list); nagłówki, przypisy i podpisy się nie liczą." },
  "portions": [
    {
      "portion": { "key": "rozdz-1", "label": "Rozdział 1. Zanim zaczniesz mówić", "order": 1 },
      "blocks": [
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "Rozdział 1. Zanim zaczniesz mówić" },
        { "type": "paragraph", "loc": "rozdz. 1, ak. 1", "text": "Cisza nie jest brakiem słów. Jest miejscem, w którym słowo może zostać usłyszane." },
        { "type": "paragraph", "loc": "rozdz. 1, ak. 2", "text": "Kto nigdy nie milczy, ten nie wie, co mówi." },
        { "type": "quote", "loc": "rozdz. 1, ak. 3", "text": "Jest czas milczenia i czas mówienia (Koh 3,7)." }
      ]
    },
    {
      "portion": { "key": "rozdz-2", "label": "Rozdział 2. Cisza wspólnoty", "order": 2 },
      "blocks": [
        { "type": "heading", "level": 1, "loc": "rozdz. 2", "text": "Rozdział 2. Cisza wspólnoty" },
        { "type": "paragraph", "loc": "rozdz. 2, ak. 1", "text": "Wspólne milczenie jest trudniejsze niż samotne, bo trzeba w nim znieść obecność drugiego." },
        { "type": "list", "loc": "rozdz. 2, ak. 2", "ordered": true, "items": ["Milczenie przy stole.", "Milczenie po modlitwie.", "Milczenie nocy."] }
      ]
    }
  ]
}
```

### 18.5. Podręcznik: definicja, wzór, przykład, rysunek, tabela, ćwiczenia

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-fizyka-2020",
    "data": { "workType": "book", "title": "Fizyka dla początkujących", "subtitle": "Ruch jednostajny", "authors": ["@lis-maria"], "year": "2020", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "lis-maria", "data": { "personType": "person", "givenNames": "Maria", "surname": "Lis" } }
  ],
  "scheme": "pages",
  "edition": { "language": "pl", "macros": { "\\vv": "\\vec{v}" } },
  "portions": [
    {
      "portion": { "key": "rozdz-3", "label": "3. Ruch jednostajny", "order": 3 },
      "blocks": [
        { "type": "page", "page": "41" },
        { "type": "heading", "level": 1, "loc": "rozdz. 3", "text": "3. Ruch jednostajny" },
        { "type": "statement", "kind": "definition", "label": "Definicja 3.1", "text": "Ruch jest jednostajny, gdy wartość prędkości $|\\vv|$ się nie zmienia." },
        { "type": "paragraph", "text": "Droga przebyta w czasie $t$ wynosi wtedy $$s = v\\,t. \\tag{3.1}$$" },
        { "type": "statement", "kind": "example", "label": "Przykład 3.2", "blocks": [
          { "type": "paragraph", "text": "Rowerzysta jedzie z prędkością $v = 5\\ \\mathrm{m/s}$ przez $t = 60\\ \\mathrm{s}$. Ze wzoru {{ref (3.1)}} $s = 300\\ \\mathrm{m}$." }
        ] },
        { "type": "figure", "label": "Rys. 3.1", "text": "Wykres drogi od czasu w ruchu jednostajnym.", "alt": "Prosta wychodząca z początku układu współrzędnych, nachylona w górę; oś pozioma t, oś pionowa s." },
        { "type": "table", "label": "Tabela 3.1", "text": "Pomiary z doświadczenia.", "columns": ["$t$ [s]", "$s$ [m]"], "rows": [["0", "0"], ["10", "50"], ["20", "100"]] },
        { "type": "page", "page": "42" },
        { "type": "heading", "level": 2, "text": "Ćwiczenia" },
        { "type": "statement", "kind": "exercise", "label": "Ćwiczenie 3.1", "text": "Z tabeli {{ref tabela 3.1}} oblicz prędkość. Porównaj z {{ref rys. 3.1}}." },
        { "type": "statement", "kind": "exercise", "label": "Ćwiczenie 3.2", "text": "Ile czasu potrzeba na przejechanie $1\\ \\mathrm{km}$ z prędkością z {{ref przykład 3.2}}?" }
      ]
    }
  ]
}
```

### 18.6. Komentarz biblijny: werset i rodzaj komentarza

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-komentarz-j21",
    "data": { "workType": "book", "title": "Ewangelia według św. Jana 21. Komentarz", "authors": ["@krol-pawel"], "year": "2022", "language": "pl" }
  },
  "entries": [
    { "kind": "person", "key": "krol-pawel", "data": { "personType": "person", "givenNames": "Paweł", "surname": "Król" } }
  ],
  "scheme": "bible",
  "edition": { "language": "pl" },
  "portions": [
    {
      "portion": { "key": "J21-15-17", "label": "J 21,15-17. Trzy pytania", "order": 1 },
      "blocks": [
        { "type": "page", "page": "212" },
        { "type": "heading", "level": 1, "loc": "J 21,15-17", "text": "J 21,15-17. Trzy pytania" },
        { "type": "heading", "level": 2, "text": "Przekład" },
        { "type": "paragraph", "loc": "J 21,15", "text": "Gdy zjedli śniadanie, Jezus rzekł do Szymona Piotra: „Szymonie, synu Jana, czy miłujesz Mnie bardziej niż ci?”" },
        { "type": "paragraph", "loc": "J 21,16", "text": "Rzekł do niego po raz drugi: „Szymonie, synu Jana, czy miłujesz Mnie?”" },
        { "type": "heading", "level": 2, "text": "Analiza filologiczna" },
        { "type": "heading", "level": 3, "loc": "J 21,15", "text": "W. 15" },
        { "type": "paragraph", "text": "Czasownik agapaō w pytaniu i phileō w odpowiedzi — zmiana, którą komentatorzy tłumaczą różnie.{{note 1}}" },
        { "type": "heading", "level": 2, "text": "Komentarz teologiczny" },
        { "type": "heading", "level": 3, "loc": "J 21,15-17", "text": "W. 15-17" },
        { "type": "paragraph", "text": "Trzy pytania odpowiadają trzem zaparciom. Nie są przesłuchaniem, lecz {{page 213}} uzdrowieniem pamięci." },
        { "type": "note", "id": "1", "text": "Przegląd stanowisk zob. Excursus 4." }
      ]
    }
  ]
}
```

### 18.7. Księga liturgiczna z trzema seriami stron

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-modlitewnik-1950",
    "data": { "workType": "book", "title": "Modlitewnik parafialny (przykład)", "year": "1950", "language": "pl", "pageSeries": "xii 1 1*" }
  },
  "scheme": "pages",
  "edition": { "language": "pl", "note": "Trzy serie stron: rzymska przedmowa (i–xii), część główna (1–…), dodatek z gwiazdką (1*–…)." },
  "portions": [
    {
      "portion": { "key": "przedmowa", "label": "Przedmowa", "order": 1 },
      "blocks": [
        { "type": "page", "page": "xi" },
        { "type": "heading", "level": 1, "text": "Przedmowa" },
        { "type": "paragraph", "text": "Modlitewnik ten zebrano dla wiernych, którzy chcą modlić się razem {{page xii}} z Kościołem przez cały rok." }
      ]
    },
    {
      "portion": { "key": "modlitwy-poranne", "label": "Modlitwy poranne", "order": 2 },
      "blocks": [
        { "type": "page", "page": "1" },
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "Modlitwy poranne" },
        { "type": "paragraph", "text": "W imię Ojca i Syna, i Ducha Świętego. Amen." },
        { "type": "paragraph", "text": "Boże, Ty mnie strzeżesz w nocy {{page 2}} i budzisz do światła dnia." }
      ]
    },
    {
      "portion": { "key": "dodatek-piesni", "label": "Dodatek. Pieśni", "order": 3 },
      "blocks": [
        { "type": "page", "page": "1*" },
        { "type": "heading", "level": 1, "text": "Dodatek. Pieśni" },
        { "type": "paragraph", "text": "Kiedy ranne wstają zorze, Tobie ziemia, Tobie morze, {{page 2*}} Tobie śpiewa żywioł wszelki." }
      ]
    }
  ]
}
```

### 18.8. Kilka rysunków na jednej stronie (jedna część, zapis bez `portions`)

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-atlas-1912",
    "data": { "workType": "book", "title": "Atlas roślin łąkowych (przykład)", "year": "1912", "language": "pl" }
  },
  "scheme": "pages",
  "edition": { "language": "pl" },
  "portion": { "key": "tabl-7", "label": "Tablica VII. Koniczyny", "order": 7 },
  "blocks": [
    { "type": "page", "page": "57" },
    { "type": "heading", "level": 1, "text": "Tablica VII. Koniczyny" },
    { "type": "figure", "label": "Ryc. 21", "text": "Koniczyna łąkowa (Trifolium pratense).", "alt": "Rysunek kreskowy: pęd z trzema listkami i kulistą główką kwiatową." },
    { "type": "figure", "label": "Ryc. 22", "text": "Koniczyna biała (Trifolium repens).", "alt": "Rysunek kreskowy: płożąca łodyga z białą główką na długiej szypułce." },
    { "type": "figure", "label": "Ryc. 23", "text": "Listek koniczyny w powiększeniu.", "alt": "Pojedynczy listek z jasną, łukowatą plamą pośrodku." },
    { "type": "paragraph", "text": "Na ryc. {{ref ryc. 21}}–{{ref ryc. 23}} przedstawiono dwa najpospolitsze gatunki." }
  ]
}
```

### 18.9. Przypisy numerowane od nowa w każdym rozdziale

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": {
    "key": "przyklad-eseje-1935",
    "data": { "workType": "book", "title": "Eseje o czytaniu (przykład)", "year": "1935", "language": "pl" }
  },
  "scheme": "pages",
  "edition": { "language": "pl" },
  "portions": [
    {
      "portion": { "key": "rozdz-1", "label": "I. Czytanie powolne", "order": 1 },
      "blocks": [
        { "type": "page", "page": "7" },
        { "type": "heading", "level": 1, "loc": "rozdz. 1", "text": "I. Czytanie powolne" },
        { "type": "paragraph", "text": "Kto czyta powoli, czyta dwa razy.{{note 1}} Wolne czytanie nie jest stratą czasu, lecz jego odzyskaniem.{{note 2}}" },
        { "type": "note", "id": "1", "text": "Przysłowie znane w wielu wersjach." },
        { "type": "note", "id": "2", "text": "Zob. niżej, rozdz. II, przyp. 1." }
      ]
    },
    {
      "portion": { "key": "rozdz-2", "label": "II. Czytanie na głos", "order": 2 },
      "blocks": [
        { "type": "page", "page": "15" },
        { "type": "heading", "level": 1, "loc": "rozdz. 2", "text": "II. Czytanie na głos" },
        { "type": "paragraph", "text": "Głos zmusza do uwagi: nie da się przeczytać na głos zdania, którego się nie rozumie.{{note 1}}" },
        { "type": "paragraph", "text": "Dlatego dawniej czytano niemal zawsze półgłosem {{page 16}} — nawet w samotności.{{note 2}}" },
        { "type": "note", "id": "1", "text": "Przypis 1 rozdziału II — numeracja przypisów zaczyna się w każdym rozdziale od nowa, jak w druku." },
        { "type": "note", "id": "2", "text": "Przypis zaczyna się na stronie 16 i {{page 17}} przechodzi na stronę 17." }
      ]
    }
  ]
}
```

### 18.10. Aktualizacja istniejącego dzieła (z 18.1)

Format „source-text”: `rozdz-2` zastępuje poprzednią wersję (ten sam klucz, dodany przypis), `rozdz-3` dochodzi, `rozdz-1` zostaje bez zmian.

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@przyklad-ksiazka-1931",
  "scheme": "pages",
  "portions": [
    {
      "portion": { "key": "rozdz-2", "label": "Rozdział II. Studnia", "order": 2 },
      "blocks": [
        { "type": "page", "page": "12", "pdf": 18 },
        { "type": "heading", "level": 1, "loc": "rozdz. 2", "text": "Rozdział II. Studnia" },
        { "type": "paragraph", "text": "Na środku wirydarza jest studnia. Wszystkie ścieżki prowadzą do niej i od niej się zaczynają." },
        { "type": "paragraph", "text": "Kto czerpie wodę, musi się pochylić {{page 13 pdf 19}} — i to jest pierwsza lekcja ogrodu.{{note 1}}" },
        { "type": "note", "id": "1", "text": "Przypis uzupełniony przy poprawce: w pierwszym imporcie go brakowało." }
      ]
    },
    {
      "portion": { "key": "rozdz-3", "label": "Rozdział III. Ławka", "order": 3 },
      "blocks": [
        { "type": "page", "page": "14", "pdf": 20 },
        { "type": "heading", "level": 1, "loc": "rozdz. 3", "text": "Rozdział III. Ławka" },
        { "type": "paragraph", "text": "Pod murem stoi kamienna ławka. Nikt nie pamięta, kto ją postawił." }
      ]
    }
  ]
}
```

### 18.11. Poprawki zapisanego tekstu (po `export_text` z `indexed: true`)

Literówka w całym tekście, poprawka jednego akapitu, podział `rozdz-2` na dwie części, usunięcie zbędnej części i nowa nazwa `rozdz-3`. Wartości `base` i `rev` są przykładowe — biorą się z `export_text`.

```json
{
  "format": "recreatio/source-text",
  "version": 1,
  "work": "@przyklad-ksiazka-1931",
  "scheme": "pages",
  "base": "3f2a9c41d07be815",
  "replace": [ { "find": "wirydaża", "with": "wirydarza", "count": 2 } ],
  "portions": [
    {
      "portion": { "key": "rozdz-1" },
      "rev": "a1b2c3d4e5f60718",
      "edits": [
        { "n": 3, "block": { "type": "paragraph", "text": "Ogród zaczyna się od furtki, nie od muru." }, "was": "Ogród zaczyna się od muru" },
        { "after": 3, "blocks": [ { "type": "paragraph", "text": "Akapit pominięty w pierwszym imporcie." } ] }
      ]
    },
    { "portion": { "key": "rozdz-2" }, "rev": "0f1e2d3c4b5a6978", "take": [ { "key": "rozdz-2", "first": 0, "last": 3 } ] },
    { "portion": { "key": "rozdz-2b", "label": "Rozdział II (dokończenie)", "order": 2.5 }, "take": [ { "key": "rozdz-2", "first": 4 } ] },
    { "portion": { "key": "dodatek-roboczy" }, "rev": "9988776655443322", "remove": true },
    { "portion": { "key": "rozdz-3-lawka", "oldKey": "rozdz-3", "label": "Rozdział III. Ławka" } }
  ]
}
```
