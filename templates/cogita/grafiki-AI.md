# Grafiki w tekstach: przewodnik dla KI

Ten przewodnik mówi, jak w tekstach Recreatio — wpisach bazy wiedzy (Cogita), wyjaśnieniach i podpowiedziach pytań, slajdach, krokach przebiegu, tekstach Biblioteki i Skryptorium — **pokazać coś jako strukturę**: tabelę, wykres, wykres funkcji, schemat, drzewo albo oś czasu. Grafika to zwykły tekst w polu z zapisem (`"markup"`, akapit w `"blocks"`, wyjaśnienie `"explanation"`, treść slajdu) — aplikacja rysuje ją sama, w każdym miejscu, gdzie ten tekst się pokazuje. Gdy coś trzeba **narysować** (siły, promienie, obwód, dźwignię) — rysunek z kształtów `"drawing"` (§9) i 12 sprawdzonych propozycji z tym, kiedy ich użyć. Składnię całego dokumentu podaje format importu (`get_import_format knowledge-base`).

## 0. Zasady dla KI

1. **Grafika tam, gdzie coś wyjaśnia.** Wykres, gdy liczby się porównuje albo zmieniają w czasie; schemat, gdy rzeczy wynikają z siebie; drzewo, gdy coś się dzieli; oś czasu, gdy liczy się kolejność dat; tabela, gdy porównuje się cechy. Nie wstawiaj grafiki, która powtarza jedno zdanie.
2. **Dane prawdziwe albo jawnie przykładowe.** Nie wymyślasz liczb; jeśli to przykład, tytuł to mówi. Źródło liczb w `source:`.
3. **Krótko.** Do 8 serii na wykresie (punkty: do 3), do 200 wierszy (linia z liczbami w pierwszej kolumnie — do 400), do 6 funkcji, do 80 pól w schemacie, do 120 dat. Więcej — podziel na dwie grafiki.
4. **Jedna oś.** Dwie wielkości w różnych jednostkach to dwa wykresy, nigdy jeden z dwiema skalami.
5. Grafika stoi **jako osobny akapit** (pusta linia przed i po). W JSON-ie nowa linia to `\n`, a cudzysłów w środku `\"`.

## 1. Tabela (bez płotu)

```
| Pojęcie | Znaczenie |
|---|---|
| Kataliza | przyspieszenie reakcji |
| Inhibicja | spowolnienie reakcji |
```

- Wiersze zaczynają się od `|`. Druga linia `|---|---|` czyni pierwszą nagłówkiem; `|:--|`, `|:-:|`, `|--:|` — do lewej, środek, do prawej.
- W komórkach działa cały zapis: **pogrubienie**, `$x^2$`, `[[słowo|@wpis]]`, przypisy. Pionowa kreska w komórce: `\|`.

## 2. Wykres z tabeli — ```chart

````
```chart Ludność (mln)
type: line
y: mln
source: GUS
| Rok | Polska | Czechy |
| 1950 | 25,0 | 8,9 |
| 1990 | 38,1 | 10,4 |
| 2020 | 38,3 | 10,7 |
```
````

- Pierwsza linia: ```` ```chart ```` i tytuł. Potem ustawienia `klucz: wartość` (każde opcjonalne), potem dane.
- `type:` — `bar` (kolumny, domyślnie; kilka serii obok siebie), `hbar` (poziome słupki — długie nazwy), `line` (linia — zmiana w czasie), `stacked` (kolumny skumulowane — części sumy), `share` (udziały w całości, każdy wiersz = 100 % — zamiast wykresu kołowego), `scatter` (punkty: pierwsza kolumna i każda seria to liczby; do 3 serii).
- `x:` i `y:` — opisy osi, `unit:` — jednostka przy wartościach (`unit: %`), `source:` — źródło.
- Dane: pierwszy wiersz to nagłówek (pierwsza kolumna — etykiety, kolejne — nazwy serii), potem wiersze wartości. Rozdzielacz: `|` (najlepiej), `;` albo tabulator — wtedy przecinek jest przecinkiem dziesiętnym (`25,0`); przy rozdzielaczu `,` ułamki z kropką. Puste pole albo `-` = brak wartości (linia ma przerwę).
- Gdy pierwsza kolumna to liczby (lata), linia ma prawdziwą skalę — odstępy jak w danych.
- Aplikacja sama dobiera kolory (stała kolejność, sprawdzona dla daltonistów, jasny i ciemny tryb), legendę od dwóch serii, nazwy na końcu linii, podpowiedź pod wskaźnikiem i tabelę „Dane” pod wykresem. Nie podajesz kolorów.

**Odczyt z przyrządu: wartości, niepewność, linie odniesienia (2026-12-14).** Widma, krzywe miareczkowania, TGA, profile energii, korozja w czasie — uczeń ma *odczytać* wartość z wykresu, nie przepisać ją. Każdy klucz opcjonalny; bez nich wykres wygląda dokładnie jak dotąd. Ustawienia stoją przed tabelą (`hline:`/`vline:`/`band:` mogą też stać pod tabelą z `|`).

- `data: on|off` — tabela „Dane” pod wykresem (domyślnie `on`). `data: off` — bez tabeli, bez wartości przy poziomych słupkach (`hbar`), a tekst dla czytnika ekranu podaje tylko tytuł, osie, nazwy serii i linie odniesienia.
- `pointer: on|off|crosshair` — podpowiedź pod wskaźnikiem (domyślnie `on`: dokładne wartości wiersza). `off` — bez podpowiedzi. `crosshair` — krzyż podąża za myszą/palcem (też strzałki klawiatury) i pokazuje tylko **położenie kursora** w jednostkach osi, zaokrąglone do 1/5 odstępu kresek (kreska co 10 → odczyt co 2), nigdy wartości z danych. Do zadań „odczytaj z wykresu”: `data: off` + `pointer: crosshair`.
- `x: od..do opis step N`, `y: od..do opis step N` — jak w ```` ```plot ```` (§3): stały zakres, opis osi, kreska co N; każda część osobno (`x: m/z`, `y: 0..14 pH step 2`). Zakres i krok x działają tylko, gdy pierwsza kolumna to liczby (`line`, `scatter`); wtedy kreski x to okrągłe liczby (albo co N) z pionową siatką. Co wystaje poza stały zakres, jest ucięte.
- Linia z liczbami w pierwszej kolumnie: do **400 wierszy** (inne wykresy i linie z etykietami — do 200; więcej → pierwsze 400/200 i ostrzeżenie). Do 24 wierszy linia ma kropki, powyżej — gładka krzywa bez kropek; `markers: on|off` wymusza jedno albo drugie. Od 201 wierszy kreski osi x to zawsze okrągłe liczby.
- `hline: <y> <opis>` i `vline: <x> <opis>` — cienka przerywana szara linia z opisem (np. pH 7, punkt równoważnikowy); dowolnie wiele; także w tekście dla czytnika ekranu. Liczba z przecinkiem albo kropką. `hline` w `bar`, `line`, `stacked`, `scatter`; `vline` tylko przy liczbach w pierwszej kolumnie. Zakres osi obejmuje linie odniesienia.
- **Niepewność (słupki błędów)**: kolumna `±nazwa` w nagłówku to niepewność serii `nazwa` (nie jest osobną serią) — albo komórka `3,1 ± 0,2` (też `+-`, `+/-`). Rysowane w `bar` (szare, na środku słupka), `line` i `scatter` (w kolorze serii); tabela „Dane” pokazuje „3,1 ± 0,2”. Zakres osi obejmuje końce słupków błędów.
- `band: <seria> <dolna> <górna>` — (tylko `line`) zacieniowany pas między seriami `dolna` i `górna` w kolorze serii `seria`; dolna i górna nie są rysowane jako linie ani w legendzie (zostają w tabeli). Nazwy ze spacjami rozdziel `;`.

````
```chart Widmo masowe etanolu (przykład)
type: line
data: off
pointer: crosshair
x: 10..50 m/z step 5
y: 0..100 intensywność względna [%] step 20
| m/z | I |
| 14 | 4 |
| 15 | 9 |
| 26 | 8 |
| 27 | 24 |
| 29 | 23 |
| 31 | 100 |
| 45 | 51 |
| 46 | 22 |
```
````

(Prawdziwe widmo ma setki wierszy — co 0,1 m/z; do 400 wierszy linia jest gładka, bez kropek.)

````
```chart Miareczkowanie HCl roztworem NaOH (przykład)
type: line
x: 0..50 objętość NaOH [ml] step 5
y: 0..14 pH step 2
vline: 25 punkt równoważnikowy
hline: 7 obojętny
| V | pH |
| 0 | 1,0 |
| 20 | 1,9 |
| 24 | 2,7 |
| 25 | 7,0 |
| 26 | 11,3 |
| 30 | 12,0 |
| 50 | 12,5 |
```
````

````
```chart Gęstość próbek (pomiary, przykład)
type: bar
y: gęstość [g/cm³]
| Próbka | ρ | ±ρ |
| A | 2,70 | 0,05 |
| B | 7,9 | 0,2 |
| C | 3,1 ± 0,2 | |
```
````

````
```chart Korozja stali w czasie (przykład)
type: line
x: czas [dni]
y: ubytek masy [mg]
band: średnia; min; max
| dzień | średnia | min | max |
| 0 | 0 | 0 | 0 |
| 10 | 4,2 | 3,6 | 4,9 |
| 20 | 8,1 | 7,0 | 9,3 |
| 30 | 12,4 | 10,8 | 14,1 |
```
````

Import (podgląd i `check_import`) ostrzega o: nieznanym `data`/`pointer`/`markers`, `hline`/`vline` bez liczby albo w wykresie, który ich nie rysuje, kolumnie `±nazwa` bez serii `nazwa`, niepewności, która nie jest liczbą nieujemną, `band` z nieznanymi nazwami albo poza `line`, zakresie osi tam, gdzie nie działa.

## 3. Wykres funkcji — ```plot

````
```plot Ruch jednostajnie przyspieszony
y = 2*x^2 / 2
y = 4*x
x: 0..5 czas [s]
y: droga [m]
point: 2, 8 tu się zrównują
```
````

- Funkcje: `y = …` albo `f(x) = …` (do 6). Zmienna to `x`. Działania `+ - * / ^`, nawiasy, funkcje `sin cos tan sqrt abs ln log exp floor round min max …`, stałe `pi`, `e`. Kąty w radianach (`sin(rad(30))` dla stopni).
- `x: od..do` — zakres (domyślnie -5..5), po nim może stać opis osi. `y: od..do` — zakres pionowy (domyślnie dobrany do wykresu, bez skoków w nieskończoność).
- `point: x, y opis` — zaznaczony punkt (miejsce zerowe, przecięcie).
- Nieciągłości (np. `1/x`) aplikacja przerywa sama.

**Oś w całości** (każda część opcjonalna, w tej kolejności): `x: 0..10 czas [s] step 2` — zakres, opis osi (jednostkę pisz w nawiasie w opisie: `czas [s]`, `prędkość [m/s]`), na końcu `step N` — kreska podziałki co N (też `krok N`). Tak samo `y: 0..12 prędkość [m/s] step 3`. Sam krok bez zakresu: `x: step 0.5`. Stare zapisy (`x: -3..3`, `x: czas [s]`) działają jak dotąd.

**Co aplikacja naprawdę rysuje** (żeby przewidzieć wygląd):

- **Podziałka.** Bez `step`: „okrągłe” kroki 1, 2, 5 × 10ⁿ — w pionie około 5 kresek, w poziomie około jednej na 70 px szerokości (od 3 do 10, więc na telefonie mniej niż na komputerze). Kreski stoją tylko w zakresie. Z własnym `y: od..do` końce osi to dokładnie ten zakres (kreska nie musi wypaść na końcu); bez niego zakres pionowy obejmuje zawsze 0 i jest zaokrąglony na zewnątrz do kresek. Ze `step N`: każda wielokrotność N w zakresie (bez `y: od..do` zakres pionowy zaokrąglony do wielokrotności N); więcej niż 60 kresek — ostrzeżenie i podziałka automatyczna. Liczby przy kreskach — do 2 miejsc po przecinku, w zapisie języka czytelnika.
- **Siatka.** Domyślnie (`grid: on`) przy każdej kresce jasna linia w obu kierunkach; linia przez 0 (oś x = 0 i y = 0, jeśli 0 leży w zakresie) jest mocniejsza — to osie. `grid: off` — bez linii siatki: osie wzdłuż lewego i dolnego brzegu z krótkimi kreskami; linie przez 0 wewnątrz zakresu zostają.
- **Kilka funkcji.** Kolory ze stałej palety w kolejności linii (pierwsza funkcja — pierwszy kolor …), wszystkie linie ciągłe, 2 px — **bez przerywanych**, nie da się wybrać koloru ani stylu. Od dwóch funkcji nad wykresem stoi legenda: kolor i lewa strona z wyrażeniem, tak jak napisane (`y = 4*x`, `v(x) = 4*x`) — przy kilku funkcjach nazwij je (`s(x) = …`, `v(x) = …`), bo legenda i tabela pokazują właśnie to. Wskaźnik (i strzałki ← →) pokazuje wartości wszystkich funkcji w danym x; pod wykresem tabela „Dane” z wartościami w punktach podziałki x — kolor nigdy nie jest jedyną informacją.
- **Punkty.** Wszystkie wyglądają tak samo (ciemna kropka, nie w kolorze funkcji). Opis stoi 7 px na prawo i nad punktem; punkt w prawych 40 % szerokości ma opis po lewej. **Aplikacja nie rozsuwa opisów** — dwa bliskie punkty z opisami nachodzą na siebie, a opis punktu przy górnym brzegu wychodzi poza grafikę. Opis to zwykły tekst (wzór `$…$` czytelnie, bez pogrubień); krótko — 1–3 słowa.
- **Przycinanie.** Linie funkcji i punkty są przycięte do pola wykresu: punkt poza zakresem `x:`/`y:` znika. Opisy punktów nie są przycinane do pola, tylko do brzegu całej grafiki. Funkcja liczona w 240 miejscach zakresu x; skok o ponad pół wysokości wykresu między sąsiednimi miejscami to biegun — linia się przerywa; tam, gdzie funkcja nie jest określona (`sqrt(-1)`), też. Bez `y:` zakres pionowy pokazuje wartości od 2. do 98. percentyla — ostre szczyty są ucięte; gdy szczyt jest ważny, podaj `y: od..do`.

**Wykres w PYTANIU nie zdradza odpowiedzi (2026-12-10).** Gdzie stoi wykres, decyduje o tym, co aplikacja dokłada:

| Gdzie | tabela „Dane” | wskaźnik z wartością | wzór funkcji |
|---|---|---|---|
| treść pytania (`prompt`) i jego możliwości (`options`, pary) — na każdej karcie, w zawodach i na ekranie lekcji | **nie** | **nie** | **nie** — legenda i opis dla czytnika ekranu pokazują tylko nazwę (`y`, `f(x)`, `s(x)`); bez tytułu opis brzmi „Wykres funkcji” |
| slajd, krok `show`, wyjaśnienie (`explanation`) i podpowiedź po odpowiedzi, wpis, tekst | tak | tak | tak (jak dotąd) |

Przełączniki w płocie (każdy opcjonalny): `data: on` / `data: off` — tabela „Dane”; `pointer: on` / `pointer: off` — wskaźnik. W pytaniu domyślnie oba `off` — włącz je tylko, gdy odczyt wartości NIE jest tym, o co pytasz. Na slajdzie domyślnie oba `on` — `off`, gdy slajd ma dać coś do odczytania samemu. Zadanie „ile litrów po 6 min?” z wykresem: wykres w `prompt` bez przełączników; ten sam wykres z `data: on` i `pointer: on` (albo bez przełączników) w `explanation` — po odpowiedzi uczeń sprawdza odczyt.

````
```plot Woda w wannie
y = 40 + 10*x
x: 0..8 czas [min] step 1
y: 0..140 woda [l] step 20
```
````

Wzór funkcji nigdy nie stoi na karcie pytania — gdy pytanie ma być o wzorze, napisz go w treści sam. Punkt z opisem (`point: 4, 80 A`) jest widoczny zawsze: nie zaznaczaj punktu, którego wartość jest odpowiedzią.

**Sprawdzenie w imporcie** (podgląd importu i `check_import`): każda grafika w tekstach jest czytana jak przy rysowaniu — ostrzeżenia czytnika (niezrozumiała linia, zakres, punkt, krok, `grid`, `data`, `pointer`) stoją jako ostrzeżenia importu; dla ```` ```plot ```` dodatkowo: funkcja, której nie da się policzyć; punkt poza zakresem; opis punktu wychodzący poza brzeg; opisy nachodzące na siebie albo zakrywające inny punkt; liczby podziałki ze `step` stłoczone — sprawdzane przy szerokości 640 px i 320 px (telefon).

## 4. Schemat — ```diagram

````
```diagram Fotosynteza
direction: right
światło -> chlorofil: pochłania
chlorofil -> glukoza
CO2[dwutlenek węgla] -> glukoza
woda -> glukoza
glukoza ..> oddychanie: później
```
````

- Każda linia to połączenie: `A -> B` (strzałka), `A --> B`, `A <- B`, `A <-> B` (w obie strony), `A -- B` (bez strzałki), `A ..> B` (przerywana — słabszy, pośredni związek). Po `:` — opis połączenia. Łańcuch: `A -> B -> C`.
- Pole może mieć krótką nazwę i dłuższy tekst: `CO2[dwutlenek węgla]`; dalej wystarczy `CO2`. W tekście pola działa zapis (`$H_2O$`, **pogrubienie**). Pole bez połączeń — sama nazwa w linii.
- `direction: down` (domyślnie, warstwy z góry na dół) albo `right` (od lewej do prawej). Kolejność warstw aplikacja liczy z połączeń.

## 5. Drzewo — ```tree

````
```tree Części mowy
Części mowy
  Odmienne
    rzeczownik
    czasownik
  Nieodmienne
    przyimek
    spójnik
```
````

- Jedna linia = jedno pole; wcięcie (dwie spacje) mówi, czyje to dziecko. Myślnik `- ` na początku wolno. `direction: right` — drzewo w poziomie (przy długich nazwach).

## 6. Oś czasu — ```timeline

````
```timeline Życie ks. Bosko
1815: narodziny w Becchi
1841: święcenia kapłańskie
1859–1888: Zgromadzenie Salezjańskie
```
````

- Jedna linia = jedna data i to, co się stało, rozdzielone `:` albo ` — `. Data może być dowolnym tekstem (`XIV w.`, `ok. 1200`, `1939–1945`). Kolejność taka, jak napiszesz.

## 6a. Kolor tekstu — `[słowa]{.red}` (2026-11-21)

W każdym tekście z zapisem (akapity slajdu w `"blocks"`, pola `"markup"`, wyjaśnienia i podpowiedzi pytań, teksty kroków, moduły tekstowe stron, teksty Biblioteki i Skryptorium) słowa można pokolorować: **słowa w nawiasie kwadratowym, zaraz za nim kolor jako klasa w klamrach** — tak jak „bracketed span” w Pandocu.

```
Woda paruje [na słońcu]{.orange}, a skrapla się [w chłodzie]{.blue}.
Najważniejsze: [**ciepło zmienia stan, nie skład**]{.mark}.
```

- **Kolory** (stała paleta): `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `gray` — kolor liter; `mark` — żółty zakreślacz pod tekstem.
- **Jak działa**: zapis zamienia `[…]{.kolor}` na fragment w tym kolorze. Każdy kolor ma własny odcień dla jasnego i ciemnego wyglądu aplikacji, sprawdzony na kontrast (co najmniej 4,5:1 z tłem), więc tekst zawsze da się czytać. **Nie ma wartości hex** (`{.#ff0000}`, `{color=…}` nie działają).
- Wewnątrz koloru wolno używać innego zapisu (`[**ważne**]{.red}`, `[$E = mc^2$]{.blue}`, `[[słowo|@wpis]]`), a kolor może stać w pogrubieniu (`**[czerwone]{.red}**`).
- Kilka klas (`{.big .red}`): liczy się pierwsza znana. **Nieznany kolor**: tekst bez koloru, a podgląd importu ostrzega („używa koloru, którego nie ma”) z listą dozwolonych.
- W druku (eksport do LaTeX) kolor znika — zostają słowa.
- **Z sensem i oszczędnie**: jeden–dwa kolory na slajd, ten sam kolor dla tej samej roli na wszystkich slajdach (np. `blue` — pojęcie, `red` — typowy błąd, `mark` — najważniejsze zdanie). Kolor nigdy nie jest jedynym nośnikiem znaczenia: słowa muszą mówić to samo (czytelnik bez rozróżniania barw, wydruk).
- Sprawdzenie: `preview_knowledge` / `preview_page` (serwer podglądu) rysuje tekst tak jak aplikacja; w HTML pokolorowany fragment ma `data-text-color="red"`.

## 6b. Mapa — ```map (2026-12-06)

Prawdziwa mapa z OpenStreetMap (kafelki wektorowe OpenFreeMap, bez klucza): przesuwanie i przybliżanie, a autor ustala, **co widać, skąd się zaczyna i dokąd wolno dojść**. Ten sam język działa w bloku ```` ```map ```` (slajdy, wyjaśnienia, kroki, teksty) i w kluczu `"map"` pytania (format `knowledge-base`: tekst w tym samym języku albo obiekt JSON).

````
```map Bitwa pod Grunwaldem
view: 53.49, 20.10 @ 9
area: 47, 9 .. 56, 28
zoom: 5..12
layers: water, land, borders, roads
pin: 53.4875, 20.0944 Grunwald
circle: 53.49, 20.09, 3 km Pole bitwy
region: 53.5, 20.0; 53.6, 20.2; 53.4, 20.3 Obóz krzyżacki
line: 52.23, 21.01; 53.49, 20.09 Marsz wojsk
source: OpenStreetMap
```
````

- **Współrzędne** w stopniach, **najpierw szerokość, potem długość**, z **kropką** dziesiętną (`53.49, 20.10`; przecinek dziesiętny — ostrzeżenie). Sprawdzaj je w źródle albo na openstreetmap.org, nigdy z pamięci.
- **`view`** — widok na początku: `szerokość, długość @ zoom` (zoom 0 = świat, 5 = kraj, 9 = okolica, 13 = miasto, 16 = ulice) albo ramka `południe, zachód .. północ, wschód` (mapa dopasuje się do niej). Bez `view`: ramka z `area`, inaczej z kształtów.
- **`area`** — dokąd wolno przesunąć mapę (ramka); bez niej — cały świat. **`zoom`** — `min..max` albo jedna liczba (zoom stały, bez przycisków).
- **`layers`** — co widać: `water` (morza, jeziora, rzeki), `relief` (cieniowanie gór, tylko przy małym przybliżeniu), `land` (lasy, pola, zabudowa), `borders` (granice), `roads`, `railways`, `buildings`, a nazwy: `places` (miejscowości, kraje), `waterNames`, `roadNames`, `poi`; skróty: `names` (wszystkie nazwy), `all`, `none`, `-roads` (domyślne bez dróg). **Bez `layers` — wszystko OPRÓCZ nazw**: mapa sama nigdy nie zdradza, jak coś się nazywa. Nazwy włączaj tylko tam, gdzie pomagają, a nie odpowiadają. Nazwy są w języku aplikacji (Kraków po polsku), gdy OpenStreetMap je zna.
- **`style`** — `plain` (spokojny, jasny albo ciemny jak aplikacja; domyślny) albo `color` (barwny, z rzeźbą terenu).
- **Kształty** (zawsze w kolorze akcentu): `pin:` (pinezka z podpisem), `dot:` (punkt), `circle:` (miejsce, promień `3 km`/`500 m`, podpis), `region:` (co najmniej trzy punkty rozdzielone `;`, podpis na końcu), `line:` (co najmniej dwa punkty — trasa, granica, front). Podpis stoi po współrzędnych i może zaczynać się od liczby (`pin: 50.06, 19.94 1410 Kraków`). Najwyżej 200 kształtów.
- **Jedno miejsce w zdaniu** nie potrzebuje bloku: wystarczy link `[[Kock|map:51.6417,22.4417@12]]` (szerokość, długość, opcjonalnie przybliżenie) — dotknięcie otwiera mapę w tym miejscu. Blok jest dla mapy, którą czytelnik ma widzieć od razu.
- **Pytania.** `"form": "point"` z `"place"` i `"radius"` (metry) i `"map"`: uczący się wskazuje miejsce na tej mapie — **nie stawiaj na niej odpowiedzi** (żadnej pinezki przy szukanym miejscu, żadnych nazw, które je zdradzają); po odpowiedzi aplikacja pokazuje jego pinezkę i zielone koło właściwego miejsca. Każda inna forma z `"map"` pokazuje mapę pod pytaniem: „Co to za miejsce?” (`one`, `text`) z pinezką albo obszarem, bez nazw. Mapa w treści pytania jako blok ```` ```map ```` NIE działa (treść pytania jest zwykłym tekstem) — używaj klucza `"map"`.
- **Gry.** To samo miejsce można pytać w obie strony (gdzie leży / co to jest) — to warianty jednej grupy (`"group"`). Trudność ustawiasz mapą: mniejszy promień, granice wyłączone, mniej przybliżenia (`zoom`), szerszy `area`.
- Jako tekst (wyszukiwanie, streszczenia, MCP) mapa to tytuł i podpisy kształtów — **nigdy współrzędne**. Bez połączenia z internetem albo bez WebGL mapa mówi, że nie może się narysować; reszta tekstu zostaje.

## 6c. Tablica — ```board (2026-12-28)

Kiedy ważne jest, **jak rzeczy się trzymają**: dwie strony i to, co je łączy; zwykłe zdanie i zamiast niego prawdziwe; schody, droga z wyborem, argument z zarzutem, spojrzenie z kilku stron. Rysunek sam mierzy słowa, prowadzi linie obok nich i układa się na nowo na wąskim ekranie. Też `tablica`, `tafel`.

````
```board poles Cisza przed odpowiedzią
short: Cisza należy do rozmowy
left: pytam
middle #m: cisza
right: słyszę
underLeft: mówię, co wiem
#m leads-to #o: dopiero wtedy
underRight #o: odpowiadam
```

```board chain
- burza
- robią, co umieją
- budzą Go
```

```board table Dwa sposoby
|            | fale     | Ten w łodzi |
| na co patrzę | na wodę | na Niego    |
| co rośnie  | strach   | odwaga      |
```
````

- **Pierwsze słowo to forma**, potem tytuł. Formy i ich miejsca: `guide-boards` („The forms with their places”).
- Wiersz to `miejsce: słowa`; `-` bierze pierwsze miejsce formy. Najwyżej trzy krótkie wiersze słów na rzecz.
- `#nazwa` po miejscu nazywa element, `#a leads-to #b: słowo` łączy dwa (rodzaje połączeń: `guide-boards`). `@0.3` albo `@1885` ustawia na skali, `@0.2,0.8` w polu, `~1` wcina zdanie podrzędne.
- Wiersz wcięty należy do tego nad nim. `short: …` to myśl w jednym zdaniu. `up` sprawia, że schody rosną.
- Wiersze z `|` robią tabelę: pierwszy nazywa kolumny, pierwsza komórka wiersza jest jego pytaniem. Kolumna, której nazwa zaczyna się od `+ ` albo `= ` (nie pierwsza), dostaje ten znak przed sobą: „a + b = c” czyta się w poprzek. Zamiast wierszy może stać JSON schematu.
- `!` po miejscu (`thing #a !: słowa`): to waży najwięcej, najwyżej jedno. `aside: słowa` w każdej formie: cicha nazwa obok tablicy, bez linii, najwyżej dwie.
- Opisujesz budowę, nigdy położenie: gdzie co stoi, wynika z formy i ekranu.
- To rysunek w tekście: nie ma kart, propozycji ani nagrania. Tablice, które mają być wspólne dla wielu tekstów, stoją w bazie wiedzy (`guide-boards`).
- Zwykły przebieg pól ze strzałkami to dalej `diagram` (§4), podział to `tree` (§5), daty to `timeline` (§6).

## 7. Gdzie to działa i co z tego wynika

- Wszędzie, gdzie stoi zapis: pola `"markup"`, akapity `"blocks"`, `"explanation"` i treść pytania, slajdy, kroki przebiegu, teksty Biblioteki i Skryptorium. Podgląd w edytorze pokazuje grafikę od razu; przycisk „Wstaw grafikę” wstawia przykład.
- Wyszukiwanie i streszczenia czytają grafikę jako tekst (tytuł, wiersze danych, połączenia, daty) — także MCP widzi jej źródło.
- Inny płot (```` ```python ````, ```` ``` ````) to kod, pokazany tak, jak napisany.
- Błąd w grafice nie psuje tekstu: rysuje się to, co poprawne, a pod grafiką stoi uwaga (np. „Wiersz 3: „x” to nie liczba”). Bez niczego do narysowania — pokazany jest tekst płotu.

## 8. Typowe błędy

- Brak wiersza nagłówka w ```` ```chart ```` (pierwszy wiersz danych staje się nazwami serii).
- Przecinek dziesiętny przy rozdzielaczu `,` — użyj `|` albo `;`.
- Dwie jednostki na jednym wykresie — zrób dwa.
- `share` z wartościami ujemnymi — udziały są zawsze dodatnie.
- Schemat jako lista zdań zamiast połączeń `A -> B`.
- Grafika sklejona z akapitem (brak pustej linii przed ```` ``` ````).

## 9. Rysunki z kształtów — `"drawing"` — i propozycje: kiedy czego użyć (2026-11-22)

Gdy coś trzeba **narysować** (siły, promienie, obwód, dźwignię), a nie policzyć z tabeli, służy rysunek z kształtów. Ten sam JSON działa w trzech miejscach:

- krok "show" przebiegu: `{"id": "s4", "type": "show", "config": {"of": "@kurs/s/rownia", "drawing": {…}}}` — rysunek obok tekstu slajdu (na telefonie pod nim);
- pytanie `"form": "interactive"` (pole "drawing", z celem i rozwiązaniem — format „knowledge-base”);
- (2026-12-10) pytanie KAŻDEJ innej formy: `"drawing"` to obrazek nad treścią pytania (nic w nim nie jest oceniane; z `"params"` czyta wylosowane wartości po nazwie), a przy `one`/`many` `"optionDrawings"` — jeden nieruchomy rysunek na odpowiedź (format „knowledge-base”, „RYSUNKI W PYTANIACH”); nigdy nie wpisuj w nim pytanej wartości;
- moduł strony „Animacja” (format „page”): jego `"config"` to ten sam obiekt.

**Układ i kształty**

- `"size": [szerokość, wysokość]` — jednostki rysunku; rysunek rośnie i maleje jako całość, oś y w dół.
- `{"type": "frame", "x", "y", "w", "h", "view": [x0, y0, x1, y1]}` — w prostokącie rysunku pokazuje wycinek „świata” we własnych jednostkach (metry, sekundy) z osią y **w górę**; `"axes": {"x": "t [s]", "y": "v [m/s]"}` rysuje obie osie z podziałką. Kształty w jego `"children"` stoją w jednostkach świata; grubości linii, promienie kropek i wielkość napisów — w jednostkach rysunku. Proporcje `view` i prostokąta niech będą takie same (inaczej koło staje się elipsą).
- Kształty: `line` (x, y → x2, y2), `arrow` (to samo + `"head"`), `rect` (x, y, w, h, `"r"` — zaokrąglenie; w ramce x, y to lewy dolny róg), `circle` (x, y, r), `ellipse` (środek x, y; w, h), `poly` (`"points"`, `"closed": true`), `path` (`"d"` jak w SVG), `text` (x, y, `"text"`, `"size"`, `"anchor": "start" | "middle" | "end"`, `"weight"`), `group` (x, y, `"rotate"` w stopniach, `"scale"`, `"children"`), `plot` (`"fn"` albo `"fx"`/`"fy"` od `"from"` do `"to"`, zmienna `u`), `use` (część z `"symbols"` — narysowana raz, postawiona wiele razy). Wspólne: `"fill"`, `"stroke"`, `"width"`, `"opacity"`, `"cap"`.
- **Kolory** — nazwy motywu: `ink` (tekst), `muted` (szary), `accent`, `ok` (zielony), `danger` (czerwony), `warn` (pomarańczowy — światło), `info` (niebieski), `ground` (tło); przezroczystość: `"muted/20"`. Tak rysunek jest czytelny w jasnym i ciemnym wyglądzie — **nie podawaj kolorów hex**. Kolor zawsze z napisem (strzałka „N”, nie tylko zielona).
- **Opis słowami**: `"alt"` (do 200 znaków) czyta czytnik ekranu; ten sam opis, pełniej, stoi w tekście slajdu — rysunek nigdy nie jest jedynym nośnikiem treści.
- Ruch, suwaki, symulacja (`"vars"`, `"controls"`, `"sim"`, wartości `"=wyrażenie"`, powtórzenia `"repeat"` z `i`) — tylko gdy uczący się ma coś zmieniać albo przewidywać; opis: format „page”, moduł „Animacja”.
- **Nazwy zajęte (2026-12-10)** — nigdy jako własna nazwa w `vars`, `let`, `sim.state`, kluczach `set` (zdarzenia, reguły, przyciski, `tap`), `var` w `controls`, `drag` ani w `props`/`let`/`state` rodzaju świata. Wbudowane (zawsze są): `t` (czas symulacji), `time` (czas od pokazania), `step` (miejsce w scenie prezentacji), `i`, `n` (kopia i liczba kopii w `repeat`; poza nim `n` = 1), `u` (bieg krzywej), `px`, `py` (palec przy przeciąganiu), `edits`, `nthings`, `held`, `tries`. Tylko rzeczy świata (`world`): `isroot`, `depth`, `index`, `selected`, `nchildren`, `can` — poza światem to „nieznana nazwa”. Słowa świata: zbiory `children`, `descendants`, `siblings`, `others`, `things` i relacje `parent`, `root`, `outer`, `self`. Definicja z taką nazwą **znika bez słowa**: wyrażenie czyta wtedy wartość wbudowaną (`t` = czas, `n` = 1) albo zgłasza „nieznana nazwa”. `check_drawing` i `check_import` zgłaszają to jako `name.builtin` (miejsce w JSON i propozycja nowej nazwy). Nazwij inaczej: `t0`, `czas`, `liczba`, `glebokosc`. (Zmienna krzywej `"var"` w `plot` wolno zasłonić inną nazwę — tylko w tej krzywej.)
- **Sprawdź przed oddaniem**: `check_drawing` (MCP Recreatio) — geometria przy wartościach początkowych, na końcach suwaków, po każdym przycisku i w biegu symulacji (9b); jeśli masz serwer podglądu: `preview_drawing` albo `preview_page` z modułem `{"kind": "animation", "config": <rysunek>}`.

### 9a. Rysunki, które się ruszają: kiedy, jaka rola, jak budować (2026-12-06)

Rysunek z suwakami, przyciskami albo biegnącym czasem (`"vars"`, `"controls"`, `"sim"`) w kroku "show" ścieżki.

**Kiedy.** Tylko tam, gdzie patrzenie albo działanie pokazuje to, czego słowa nie pokażą: ruch, zależność jednej wielkości od drugiej, układ w przestrzeni. Gdzie rysunek powtórzyłby zdanie — nie dawaj go. Nie ma liczby na ścieżkę: na jednej ścieżce żaden rysunek nie ma sensu, na innej każdy slajd go potrzebuje. Decyduje materiał, slajd po slajdzie.

**Jaka rola.** Wybierasz ją dla każdego kroku z opowieści tej ścieżki i zapisujesz powód w notatkach budowniczego. To kryteria, nie reguła:
- **Najpierw obserwacja.** Rysunek przed wyjaśnieniem, z jednym zadaniem, na co patrzeć; tekst potem nazywa to, co uczący się zobaczył. Mocne: ciekawość, własne odkrycie, krótsze wyjaśnienie. Słabe: bez jasnego zadania bawi się bez celu albo przegapia sedno; kto już wie, nudzi się. Pasuje do zjawiska widocznego i trochę zaskakującego.
- **Prowadzi dalej.** Rysunek jest krokiem ścieżki: ma cel, osiągnięcie go prowadzi dalej i może liczyć się jak pytanie (`"form": "interactive"` z `"goal"`). Mocne: uczący się działa zamiast czytać, a komputer sprawdza, że umie. Słabe: można utknąć — potrzebna pomoc po nieudanej próbie; cel da się osiągnąć próbowaniem bez zrozumienia; kosztuje więcej czasu i pracy autora. Pasuje tam, gdzie celem jest umiejętność: ustawić, zrównoważyć, zbudować.
- **Potwierdzenie po wyjaśnieniu.** Bezpieczne, ale najsłabsze, bo łatwo je pominąć. Pasuje do pojęć abstrakcyjnych, gdzie przed wyjaśnieniem nie wiadomo, na co patrzeć.
- **Tylko obrazek.** Rysunek albo mała animacja, która pokazuje scenę lub ożywia slajd. Wolno, oszczędnie: bez suwaków, nic, co samo niesie treść, nic, co rozprasza albo spowalnia telefon.

„Najpierw przewidź, potem zobacz” (`"predict": true` przy pytaniu przed rysunkiem) wzmacnia dwie pierwsze role — tam, gdzie uczący się naprawdę ma co przewidzieć, nie z przyzwyczajenia.

**Jak budować (z pilota w świecie Fizyka).**
- Jeden rysunek pokazuje jedną rzecz i ma najwyżej dwa–trzy suwaki lub przyciski. Kilka rzeczy to kilka rysunków na kilku slajdach; ostatni może je połączyć.
- **Najpierw telefon.** Rysunek, którym się działa, dostaje własny krótki slajd: jedno–dwa zdania (co zrobić, na co patrzeć), potem rysunek. Rozumowanie — na następnym slajdzie. Długi tekst spycha rysunek pod krawędź ekranu, a uczący się czyta wniosek, zanim cokolwiek zobaczy.
- Liczby dobieraj tak, by różne wielkości nigdy nie pokazywały tej samej wartości (w pilocie fala biegła z prędkością 1 m/s, więc czas i droga zawsze miały ten sam odczyt).
- Wartość pojawia się raz: jako napis na rysunku albo jako odczyt pod nim, nie oba.
- Sprawdź każdy rysunek przy wartościach początkowych i na obu końcach każdego suwaka: nic na siebie nie zachodzi, nic nie wychodzi poza ramkę, każdy napis da się przeczytać — opis układu i narzędzie sprawdzające stoją w 9b. Czego nie sprawdziłeś, napisz w raporcie („rysunku nie widziałem”).
- Zostają dotychczasowe zasady: `"alt"`, a słowa slajdu mówią to samo, co rysunek.

**Mapy.** Mapa (```` ```map ````, klucz `"map"` pytania, §6b) dostaje to samo traktowanie: tylko tam, gdzie położenie, odległość albo droga coś wyjaśnia; ta sama rola dla każdego kroku (obserwacja: „spójrz, gdzie leży…”; prowadzi dalej: pytanie `"point"` na mapie; potwierdzenie; tylko obrazek); bez nazw, które zdradzają odpowiedź.

### 9b. Jak aplikacja pokazuje rysunek na slajdzie i jak go sprawdzić (2026-12-06)

Fakty z kodu (zmierzone w odtwarzaczu ścieżek na 390×844, 844×390, 1280×800).

**Miejsce i wielkość.**
- Szeroki slajd (od 34rem): tekst po lewej, rysunek po prawej, po równo. Telefon pionowo: jedna kolumna, rysunek **pod całym tekstem**; klucz kroku `"drawingAt": "above"` stawia go nad tekstem (`"below"` — domyślnie). Telefon poziomo (ekran niższy niż 32rem): jedna kolumna, a suwaki **obok** rysunku (rysunek 3 : suwaki 2, suwaki co najmniej 12rem).
- Szerokość rysunku na slajdzie: ok. 286 px przy oknie 360, 316 przy 390, 341 na tablecie i komputerze, 409 na telefonie poziomo. **Projektuj na ok. 330 px**: `"size": [340, 240–260]` daje 1 jednostkę ≈ 0,93 px na telefonie i 1 px na komputerze.
- Największa wysokość: widoczna wysokość − pasek „Wstecz / Dalej” (65 px) − pasek telefonu (61 px, gdy jest) − suwaki pod rysunkiem − 12 px, nigdy mniej niż 140 px. Wyższy rysunek jest zmniejszany w całości (razem z napisami).
- Przypisy stoją zawsze na końcu, po rysunku. Przycisk w rogu rysunku otwiera go na cały ekran (pionowo: rysunek u góry, suwaki pod nim; poziomo: suwaki w kolumnie po prawej); to ten sam rysunek z tymi samymi wartościami; Esc wraca do slajdu.

**Napisy.** Najmniejszy czytelny napis na telefonie to 11 px: przy rysunku szerokim na 340 jednostek `"size"` napisu co najmniej 12 (podpisy 13); przy 560 jednostkach — 20. Wielkość napisu jest w jednostkach rysunku, także w ramce. Punkt `x`, `y` napisu `text` to **środek wysokości** linii w punkcie zakotwiczenia; domyślne zakotwiczenie `"middle"`.

**Ramka z osiami (`frame` z `axes`).** Liczby podziałki stoją 6 jednostek pod osią x (pośrodku kreski) i 6 jednostek na lewo od osi y; **tytuł osi x** — pod wykresem, pod liczbami, wyrównany do prawej krawędzi; **tytuł osi y** — nad wykresem, od osi y. Liczby i tytuły rysuje się po krzywych, z obwódką w kolorze tła, więc krzywa ich nie zakrywa. Kolejność: siatka i osie → dzieci w kolejności JSON (późniejsze na wierzchu) → liczby i tytuły. `"clip": true` przycina tylko dzieci ramki do pola wykresu. Zostaw miejsce wokół ramki: z lewej ≥ 40 jednostek, u góry ≥ 34, u dołu ≥ 46 (gdy oś x jest na dole), z prawej ≥ 16 — np. ramka `x 40, y 34, w 284, h 170` w rysunku 340×250. Brakuje miejsca — rysunek się powiększa (zmniejszając resztę).

**Suwaki i przyciski.** Kolejność: przycisk „przewidź”/„nowe zadanie”, potem `controls` w kolejności JSON, potem komunikat `say`. Na każdym slajdzie (≤ 341 px) **jeden suwak w wierszu**; przyciski po 2–3 w wierszu. Wysokość (ekran dotykowy): suwak 66 px, pole liczby i wybór 70, przełącznik i przycisk 44, odczyt 50. Komunikat `say` stoi pod suwakami i zostaje, aż zastąpi go następny albo przebieg zacznie się od nowa (bez limitu czasu). Na telefonie pionowo przy rysunku 340×250 mieści się bez zmniejszania do sześciu suwaków; zalecane najwyżej trzy.

**Zachowanie.** „run” po zatrzymanej symulacji zaczyna ją od nowa (t = 0, wartości z suwaków, ślady wyczyszczone); `"auto": true` uruchamia ją, gdy rysunek staje się widoczny. `time` i symulacja **stoją**, gdy na ekranie jest mniej niż 20 % rysunku, i ruszają od tej samej wartości; przy „ograniczonym ruchu” nie biegną. Inny slajd buduje rysunek od nowa (czas 0, wartości początkowe). Zmiana suwaka podczas biegu: jeśli od wartości zależy START symulacji (albo warunek reguły), symulacja wraca do t = 0 (i biegnie dalej tylko z `"auto": true`); wartość używana tylko w tempie (np. g) działa od razu.

**Sprawdzenie przed oddaniem.**
- **`check_drawing`** (MCP Recreatio): `drawing` (obiekt albo tekst JSON) **albo** `collection` + `flow` (`@nazwa`) + `step` (id); `device`: `phone` | `phone-landscape` | `desktop` (domyślnie wszystkie); `vars`: `{nazwa: wartość}`. Układa rysunek tak jak aplikacja (zestawy wartości `layout.cases`): przy wartościach początkowych; przy minimum i maksimum każdej zmiennej suwaka, pola liczby, wyboru i przełącznika (przełącznik więc włączony i wyłączony); po naciśnięciu każdego przycisku, który ustawia wartości (`"set"`, jeden zestaw na przycisk, najwyżej 6); przy symulacji tuż po starcie (`sim-start`, 1/10 biegu, najwyżej 1 s), w połowie (`sim-half`) i na końcu (`sim-end`) — **uruchomionej tak, jak robi to osoba**: przyciskiem `"do": "run"`/`"toggle"`, a gdy go nie ma i symulacja bez niego staje po jednym kroku (np. `"until": "go == 0"`) — pierwszym przyciskiem z `"set"` albo przełącznikiem, z którym biegnie; rysunek z `"predict"` jest najpierw „sprawdzony”; symulacja w pętli (`"loop": true`) przy t = 1 s i 3 s (`sim-1s`, `sim-3s`); przy `time` 1 s i 3 s. Najwyżej **24 zestawy** na rysunek — końce suwaków wypełniają to, co zostaje po starcie, przyciskach, symulacji i czasie (najwyżej 12 suwaków), resztę nazywa notatka. Zwraca **geometrię** (prostokąt każdego napisu, liczby, tytułu osi, kształtu, suwaka) z problemami: `text.overlap`, `text.axisTitle`, `element.outsideDrawing`, `element.outsideFrame`, `controls.phone`, `text.small`, `slide.longText`, `name.builtin` (własna nazwa jest zajęta — zob. „Nazwy zajęte” wyżej). Obrazu serwer nie zwraca (nie ma przeglądarki). Szerokość napisu jest szacowana z liter — traktuj wynik jako dobre przybliżenie, nie piksel w piksel.
- **`check_import`** ostrzega o tym samym dla każdego rysunku kroków "show"/"choice" (bez `text.small`; bez biegu symulacji — ten liczy tylko `check_drawing`), z nazwą slajdu, ścieżki i wartościami, a także o rysunku z suwakami na slajdzie z ponad 60 słowami tekstu; `name.builtin` stoi na początku.
- **`preview_drawing`** (osobny serwer podglądu, jeśli go masz) rysuje jeden rysunek na wybranym urządzeniu i przy podanych wartościach.

**Trzy sprawdzone przykłady** (przechodzą `check_drawing` na telefonie pionowo, poziomo i na komputerze):

Suwaki — długość fali i amplituda (wartości pokazują same suwaki, napis na rysunku ich nie powtarza):
```json
{"size": [340, 250], "alt": "Fala: wysokość grzbietów i ich odstęp zmieniają się suwakami.",
 "vars": [{"name": "A", "value": 1, "min": 0.2, "max": 1.5, "step": 0.1, "unit": "m", "label": "Amplituda A"},
          {"name": "lam", "value": 4, "min": 1, "max": 8, "step": 0.5, "unit": "m", "label": "Długość fali λ"}],
 "controls": [{"type": "slider", "var": "A"}, {"type": "slider", "var": "lam"}],
 "elements": [{"type": "frame", "x": 40, "y": 34, "w": 284, "h": 170, "view": [0, -2, 10, 2], "axes": {"x": "x [m]", "y": "y [m]"}, "clip": true,
   "children": [{"type": "plot", "fn": "A*sin(2*pi*u/lam)", "from": 0, "to": 10, "samples": 120, "stroke": "accent", "width": 3}]}]}
```

Symulacja, która biegnie raz (rzut; startuje sama, zatrzymuje się przy lądowaniu; „Rzuć” zaczyna od nowa):
```json
{"size": [340, 250], "alt": "Rzut ukośny: tor piłki przy wybranym kącie.",
 "vars": [{"name": "kat", "value": 45, "min": 15, "max": 75, "step": 5, "unit": "°", "label": "Kąt"}, {"name": "g", "value": 9.81}],
 "let": [{"name": "vx0", "value": "8*cos(rad(kat))"}, {"name": "vy0", "value": "8*sin(rad(kat))"}],
 "sim": {"state": [{"name": "x", "value": 0, "rate": "vx"}, {"name": "y", "value": 0, "rate": "vy"},
                   {"name": "vx", "value": "vx0", "rate": 0}, {"name": "vy", "value": "vy0", "rate": "-g"}],
         "events": [{"when": "y < 0 && vy < 0", "set": {"y": 0, "vx": 0, "vy": 0}, "stop": true, "say": "Zasięg: {x} m"}], "auto": true, "dt": 0.005},
 "controls": [{"type": "slider", "var": "kat"}, {"type": "button", "label": "Rzuć", "do": "run"}, {"type": "button", "label": "Od nowa", "do": "reset"}],
 "elements": [{"type": "frame", "x": 40, "y": 34, "w": 284, "h": 170, "view": [0, 0, 7, 4.2], "axes": {"x": "x [m]", "y": "y [m]"}, "clip": true,
   "children": [{"type": "trace", "fx": "x", "fy": "y", "stroke": "accent", "width": 2}, {"type": "circle", "x": "=x", "y": "=y", "r": 6, "fill": "accent"}]},
   {"type": "text", "x": 324, "y": 14, "anchor": "end", "size": 13, "text": "t = {t} s", "fill": "muted"}]}
```

Biegnący czas (bez suwaków; fala przesuwa się w prawo):
```json
{"size": [340, 250], "alt": "Fala biegnąca: punkt na linii porusza się w górę i w dół.",
 "elements": [{"type": "frame", "x": 40, "y": 34, "w": 284, "h": 170, "view": [0, -1.5, 6.3, 1.5], "axes": {"x": "x [rad]", "y": "y"}, "clip": true,
   "children": [{"type": "plot", "fn": "sin(u - time)", "from": 0, "to": 6.3, "samples": 100, "stroke": "accent", "width": 3},
                {"type": "circle", "x": 3.14, "y": "=sin(3.14 - time)", "r": 7, "fill": "ink"}]},
   {"type": "text", "x": 324, "y": 14, "anchor": "end", "size": 13, "text": "y = sin(x − time)", "fill": "muted"}]}
```

**Bezpieczny układ na telefon:** `"size": [340, 240–260]`, ramka jak wyżej; wolne zostają pas nad wykresem po lewej (tytuł osi y), pas pod wykresem (liczby, tytuł osi x po prawej) i pas na lewo od wykresu (liczby osi y); własne podpisy w prawym górnym rogu nad wykresem, `"anchor": "end"`; najwyżej trzy suwaki (albo dwa suwaki i dwa przyciski); tekst slajdu z rysunkiem do działania — najwyżej ok. 60 słów.

### Propozycje — nie szablony

Poniższe rysunki zbudowane są tylko z istniejących kształtów i płotów; każdy sprawdzono w aplikacji (jasny i ciemny wygląd). To **propozycje**: zmień liczby, napisy i proporcje pod swoją treść, a jeśli rysunek ma pokazać coś innego — narysuj go od nowa. Liczby są przykładowe.

| Co pokazujesz | Czym | Propozycja |
|---|---|---|
| siły działające na ciało | `drawing`: strzałki z literami | 9.1 |
| prędkość (wektor) w ruchu, składowe | `drawing`: `frame` z osiami, tor `plot`, strzałki | 9.2 |
| jak wielkość zmienia się w czasie według wzoru | ```` ```plot ```` | 9.3 |
| przebieg pomiarów w czasie (ogrzewanie, topnienie) | ```` ```chart ```` `type: line` | 9.4 |
| obwód elektryczny | `drawing` z `"symbols"` | 9.5 |
| bieg promieni | `drawing`: dwie ramki | 9.6 |
| cień, zaćmienie | `drawing` | 9.7 |
| dźwignia, bloczek | `drawing` | 9.8 |
| wynik pomiaru z niepewnością | `drawing`: oś liczbowa | 9.9 |
| dane z pomiarów | tabela + ```` ```chart ```` `type: bar` | 9.10 |
| kolejność wydarzeń | ```` ```timeline ```` | 9.11 |
| podział pojęć (literatura, teologia) | ```` ```tree ```` | 9.12 |

### 9.1 Siły na równi pochyłej

**Kiedy:** siły działające na ciało (ciężar, nacisk, tarcie, naciąg): każda siła to strzałka z punktu przyłożenia, z literą. Długości strzałek mówią coś o wartościach tylko wtedy, gdy tekst to mówi.
**Opis słowami:** Klocek na równi pochyłej o kącie 30°: ciężar mg pionowo w dół, siła nacisku N prostopadle do równi, tarcie T wzdłuż równi w górę.

```json
{"alt": "Klocek na równi pochyłej o kącie 30°: ciężar mg pionowo w dół, siła nacisku N prostopadle do równi, tarcie T wzdłuż równi w górę.",
 "size": [420,270],
 "elements": [
  {"type": "frame", "x": 10, "y": 8, "w": 400, "h": 254, "view": [-0.5,-0.4,5.5,3.41], "children": [
    {"type": "line", "x": -0.5, "y": 0, "x2": 5.5, "y2": 0, "stroke": "muted", "width": 1.5},
    {"type": "poly", "points": [[0,0], [0,2.5], [4.33,0]], "closed": true, "fill": "muted/15", "stroke": "muted", "width": 1.5},
    {"type": "plot", "fx": "4.33 - 0.7*cos(u)", "fy": "0.7*sin(u)", "from": 0, "to": 0.5236, "samples": 12, "stroke": "accent", "width": 1.5},
    {"type": "text", "x": 3.35, "y": 0.2, "text": "30°", "size": 12, "fill": "accent"},
    {"type": "group", "x": 1.39, "y": 1.7, "rotate": -30, "children": [
      {"type": "rect", "x": -0.3, "y": 0, "w": 0.6, "h": 0.42, "r": 3, "fill": "accent/70", "stroke": "accent"}
    ]},
    {"type": "arrow", "x": 1.49, "y": 1.88, "x2": 1.49, "y2": 0.75, "head": 9, "stroke": "ink", "width": 2},
    {"type": "text", "x": 1.72, "y": 0.85, "text": "mg", "size": 13, "fill": "ink"},
    {"type": "arrow", "x": 1.49, "y": 1.88, "x2": 1.96, "y2": 2.7, "head": 9, "stroke": "ok", "width": 2},
    {"type": "text", "x": 2.14, "y": 2.75, "text": "N", "size": 13, "fill": "ok"},
    {"type": "arrow", "x": 1.49, "y": 1.88, "x2": 0.88, "y2": 2.23, "head": 9, "stroke": "danger", "width": 2},
    {"type": "text", "x": 0.7, "y": 2.45, "text": "T", "size": 13, "fill": "danger"}
  ]}
 ]}
```

### 9.2 Wektory prędkości na torze

**Kiedy:** kierunek i wartość prędkości w kilku chwilach ruchu; rozkład na składowe (tu: część pozioma vₓ wszędzie ta sama).
**Opis słowami:** Tor rzuconej piłki i strzałki prędkości v w trzech miejscach: na górze prędkość jest pozioma; pozioma część prędkości (vₓ) jest wszędzie taka sama.

```json
{"alt": "Tor rzuconej piłki i strzałki prędkości v w trzech miejscach: na górze prędkość jest pozioma; pozioma część prędkości (vₓ) jest wszędzie taka sama.",
 "size": [440,220],
 "elements": [
  {"type": "frame", "x": 34, "y": 8, "w": 396, "h": 190, "view": [0,-0.2,10.5,4.84], "axes": {"x": "x [m]", "y": "y [m]"}, "children": [
    {"type": "plot", "fn": "u - 0.1*u^2", "from": 0, "to": 10, "samples": 40, "stroke": "muted", "width": 2},
    {"type": "arrow", "x": 1, "y": 0.9, "x2": 2.2, "y2": 1.86, "head": 9, "stroke": "accent", "width": 2.5},
    {"type": "arrow", "x": 1, "y": 0.9, "x2": 2.2, "y2": 0.9, "head": 7, "stroke": "info/70", "width": 1.5},
    {"type": "text", "x": 1.45, "y": 2.1, "text": "v₁", "size": 13, "fill": "accent"},
    {"type": "text", "x": 2.45, "y": 0.72, "text": "vₓ", "size": 12, "fill": "info"},
    {"type": "arrow", "x": 5, "y": 2.5, "x2": 6.2, "y2": 2.5, "head": 9, "stroke": "accent", "width": 2.5},
    {"type": "text", "x": 5.6, "y": 2.85, "text": "v₂", "size": 13, "fill": "accent"},
    {"type": "arrow", "x": 9, "y": 0.9, "x2": 10, "y2": 0.1, "head": 9, "stroke": "accent", "width": 2.5},
    {"type": "arrow", "x": 9, "y": 0.9, "x2": 10.2, "y2": 0.9, "head": 7, "stroke": "info/70", "width": 1.5},
    {"type": "text", "x": 9.45, "y": 1.3, "text": "v₃", "size": 13, "fill": "accent"},
    {"type": "circle", "x": 1, "y": 0.9, "r": 4, "fill": "ink"},
    {"type": "circle", "x": 5, "y": 2.5, "r": 4, "fill": "ink"},
    {"type": "circle", "x": 9, "y": 0.9, "r": 4, "fill": "ink"}
  ]}
 ]}
```

### 9.3 Wykres v(t) z wzoru

**Kiedy:** wielkość zmienia się według wzoru (ruch jednostajnie przyspieszony, potem jednostajny); funkcję łamaną daje `min`/`max`.
**Opis słowami:** Przez pierwsze 5 s prędkość rośnie równomiernie od 0 do 10 m/s, potem jest stała.

````
```plot Prędkość samochodu (przykład)
y = min(2*x, 10)
x: 0..10 czas [s]
y: 0..12 prędkość [m/s]
point: 5, 10 koniec przyspieszania
```
````

### 9.4 Ogrzewanie i topnienie: temperatura w czasie

**Kiedy:** wyniki pomiarów zmieniające się w czasie, z odcinkami, na których nic się nie zmienia (przemiany fazowe). Pierwsza kolumna to liczby — odstępy są takie jak w czasie.
**Opis słowami:** Temperatura rośnie do 0 °C, stoi, póki lód się topi (od 2. do 8. minuty), rośnie do 100 °C i znów stoi, póki woda wrze.

````
```chart Ogrzewanie lodu (przykład)
type: line
x: czas [min]
y: temperatura [°C]
| czas | temperatura |
| 0 | -20 |
| 2 | 0 |
| 8 | 0 |
| 13 | 100 |
| 20 | 100 |
```
````

### 9.5 Obwód szeregowy

**Kiedy:** obwody elektryczne — powtarzalne części (żarówka, opornik) raz w `"symbols"`, potem `use` w wielu miejscach; strzałka I pokazuje kierunek prądu.
**Opis słowami:** Obwód szeregowy: bateria, zamknięty wyłącznik i dwie żarówki jedna za drugą. Strzałka I pokazuje kierunek prądu: od plusa baterii przez wyłącznik i żarówki do minusa.

```json
{"alt": "Obwód szeregowy: bateria, zamknięty wyłącznik i dwie żarówki jedna za drugą. Strzałka I pokazuje kierunek prądu: od plusa baterii przez wyłącznik i żarówki do minusa.",
 "size": [420,230],
 "symbols": [
  {"name": "zarowka", "shapes": [
   {"type": "circle", "x": 0, "y": 0, "r": 18, "fill": "ground", "stroke": "ink", "width": 2},
   {"type": "line", "x": -12, "y": -12, "x2": 12, "y2": 12, "stroke": "ink", "width": 2},
   {"type": "line", "x": 12, "y": -12, "x2": -12, "y2": 12, "stroke": "ink", "width": 2}
  ]}
 ],
 "elements": [
  {"type": "line", "x": 50, "y": 40, "x2": 50, "y2": 95, "stroke": "ink", "width": 2},
  {"type": "line", "x": 32, "y": 95, "x2": 68, "y2": 95, "stroke": "ink", "width": 3},
  {"type": "line", "x": 41, "y": 107, "x2": 59, "y2": 107, "stroke": "ink", "width": 6, "cap": "butt"},
  {"type": "line", "x": 50, "y": 107, "x2": 50, "y2": 190, "stroke": "ink", "width": 2},
  {"type": "text", "x": 80, "y": 92, "text": "+", "size": 16, "weight": 700, "fill": "ink"},
  {"type": "text", "x": 80, "y": 110, "text": "−", "size": 16, "weight": 700, "fill": "ink"},
  {"type": "text", "x": 22, "y": 101, "text": "U", "size": 14, "anchor": "end", "fill": "muted"},
  {"type": "line", "x": 50, "y": 40, "x2": 160, "y2": 40, "stroke": "ink", "width": 2},
  {"type": "circle", "x": 160, "y": 40, "r": 4, "fill": "ink"},
  {"type": "line", "x": 160, "y": 40, "x2": 220, "y2": 40, "stroke": "ink", "width": 2},
  {"type": "circle", "x": 220, "y": 40, "r": 4, "fill": "ink"},
  {"type": "text", "x": 190, "y": 18, "text": "wyłącznik", "size": 12, "fill": "muted"},
  {"type": "line", "x": 220, "y": 40, "x2": 340, "y2": 40, "stroke": "ink", "width": 2},
  {"type": "line", "x": 340, "y": 40, "x2": 340, "y2": 92, "stroke": "ink", "width": 2},
  {"type": "use", "use": "zarowka", "x": 340, "y": 110},
  {"type": "text", "x": 366, "y": 110, "text": "żarówka 1", "size": 12, "anchor": "start", "fill": "muted"},
  {"type": "line", "x": 340, "y": 128, "x2": 340, "y2": 190, "stroke": "ink", "width": 2},
  {"type": "line", "x": 340, "y": 190, "x2": 218, "y2": 190, "stroke": "ink", "width": 2},
  {"type": "use", "use": "zarowka", "x": 200, "y": 190},
  {"type": "text", "x": 200, "y": 222, "text": "żarówka 2", "size": 12, "fill": "muted"},
  {"type": "line", "x": 182, "y": 190, "x2": 50, "y2": 190, "stroke": "ink", "width": 2},
  {"type": "arrow", "x": 140, "y": 190, "x2": 90, "y2": 190, "head": 10, "stroke": "danger", "width": 2.5},
  {"type": "text", "x": 115, "y": 176, "text": "I", "size": 14, "weight": 700, "fill": "danger"}
 ]}
```

### 9.6 Soczewka skupiająca i lustro płaskie

**Kiedy:** bieg promieni (konstrukcja obrazu, odbicie, załamanie); osobne zjawiska w osobnych ramkach jednego rysunku.
**Opis słowami:** Po lewej soczewka skupiająca z ogniskami F: trzy promienie z wierzchołka przedmiotu spotykają się w odwróconym obrazie. Po prawej lustro płaskie: kąt odbicia β równa się kątowi padania α.

```json
{"alt": "Po lewej soczewka skupiająca z ogniskami F: trzy promienie z wierzchołka przedmiotu spotykają się w odwróconym obrazie. Po prawej lustro płaskie: kąt odbicia β równa się kątowi padania α.",
 "size": [560,250],
 "elements": [
  {"type": "frame", "x": 8, "y": 10, "w": 330, "h": 230, "view": [-6,-4.18,6,4.18], "children": [
    {"type": "line", "x": -6, "y": 0, "x2": 6, "y2": 0, "stroke": "muted", "width": 1},
    {"type": "ellipse", "x": 0, "y": 0, "w": 0.7, "h": 7, "fill": "info/15", "stroke": "info", "width": 1.5},
    {"type": "circle", "x": -2, "y": 0, "r": 3, "fill": "ink"},
    {"type": "circle", "x": 2, "y": 0, "r": 3, "fill": "ink"},
    {"type": "text", "x": -2, "y": -0.55, "text": "F", "size": 12, "fill": "ink"},
    {"type": "text", "x": 2, "y": -0.55, "text": "F", "size": 12, "fill": "ink"},
    {"type": "arrow", "x": -4, "y": 0, "x2": -4, "y2": 2, "head": 8, "stroke": "ink", "width": 2.5},
    {"type": "text", "x": -4, "y": 2.55, "text": "przedmiot", "size": 11, "fill": "ink"},
    {"type": "arrow", "x": 4, "y": 0, "x2": 4, "y2": -2, "head": 8, "stroke": "accent", "width": 2.5},
    {"type": "text", "x": 4, "y": -2.55, "text": "obraz", "size": 11, "fill": "accent"},
    {"type": "line", "x": -4, "y": 2, "x2": 0, "y2": 2, "stroke": "warn", "width": 1.5},
    {"type": "line", "x": 0, "y": 2, "x2": 4, "y2": -2, "stroke": "warn", "width": 1.5},
    {"type": "line", "x": -4, "y": 2, "x2": 4, "y2": -2, "stroke": "warn", "width": 1.5},
    {"type": "line", "x": -4, "y": 2, "x2": 0, "y2": -2, "stroke": "warn", "width": 1.5},
    {"type": "line", "x": 0, "y": -2, "x2": 4, "y2": -2, "stroke": "warn", "width": 1.5}
  ]},
  {"type": "frame", "x": 358, "y": 10, "w": 194, "h": 230, "view": [-3,-0.6,3,6.51], "children": [
    {"type": "rect", "x": -2.6, "y": -0.35, "w": 5.2, "h": 0.35, "fill": "muted/35"},
    {"type": "line", "x": -2.6, "y": 0, "x2": 2.6, "y2": 0, "stroke": "ink", "width": 3},
    {"type": "line", "x": 0, "y": 0, "x2": 0, "y2": 5.2, "stroke": "muted", "width": 1},
    {"type": "arrow", "x": -2.6, "y": 4.5, "x2": 0, "y2": 0, "head": 9, "stroke": "warn", "width": 2},
    {"type": "arrow", "x": 0, "y": 0, "x2": 2.6, "y2": 4.5, "head": 9, "stroke": "warn", "width": 2},
    {"type": "text", "x": -0.45, "y": 1.9, "text": "α", "size": 14, "fill": "ink"},
    {"type": "text", "x": 0.45, "y": 1.9, "text": "β", "size": 14, "fill": "ink"},
    {"type": "text", "x": 0, "y": 5.85, "text": "α = β", "size": 13, "fill": "ink"}
  ]}
 ]}
```

### 9.7 Cień

**Kiedy:** prostoliniowe rozchodzenie się światła — cień, półcień, zaćmienie; promień, który muska przeszkodę, wyznacza granicę cienia.
**Opis słowami:** Lampa świeci na słupek. Promień, który muska wierzch słupka, wyznacza koniec cienia na ziemi; za słupkiem, gdzie światło nie dociera, leży cień.

```json
{"alt": "Lampa świeci na słupek. Promień, który muska wierzch słupka, wyznacza koniec cienia na ziemi; za słupkiem, gdzie światło nie dociera, leży cień.",
 "size": [420,260],
 "elements": [
  {"type": "frame", "x": 10, "y": 8, "w": 400, "h": 244, "view": [-0.3,-0.6,10,5.68], "children": [
    {"type": "line", "x": -0.3, "y": 0, "x2": 10, "y2": 0, "stroke": "muted", "width": 1.5},
    {"type": "circle", "x": 1, "y": 5, "r": 11, "fill": "warn"},
    {"type": "text", "x": 1.45, "y": 5, "text": "źródło światła", "size": 12, "anchor": "start", "fill": "ink"},
    {"type": "line", "x": 1, "y": 5, "x2": 3.6, "y2": 0, "stroke": "warn", "width": 1.5},
    {"type": "line", "x": 1, "y": 5, "x2": 7, "y2": 0, "stroke": "warn", "width": 1.5},
    {"type": "poly", "points": [[4,0], [4.6,0], [4.6,2], [4,2]], "closed": true, "fill": "accent/70", "stroke": "accent"},
    {"type": "text", "x": 4.3, "y": 2.35, "text": "słupek", "size": 12, "fill": "ink"},
    {"type": "line", "x": 4.6, "y": 0, "x2": 7, "y2": 0, "stroke": "ink/75", "width": 7, "cap": "butt"},
    {"type": "text", "x": 5.8, "y": -0.35, "text": "cień", "size": 12, "fill": "ink"}
  ]}
 ]}
```

### 9.8 Dźwignia i bloczek

**Kiedy:** maszyny proste — ramiona sił i równowaga momentów, zmiana kierunku siły.
**Opis słowami:** Po lewej dźwignia na podporze: mniejsza siła F₂ na dłuższym ramieniu r₂ równoważy większą siłę F₁ na krótszym ramieniu r₁. Po prawej bloczek nieruchomy: zmienia tylko kierunek siły, F = mg.

```json
{"alt": "Po lewej dźwignia na podporze: mniejsza siła F₂ na dłuższym ramieniu r₂ równoważy większą siłę F₁ na krótszym ramieniu r₁. Po prawej bloczek nieruchomy: zmienia tylko kierunek siły, F = mg.",
 "size": [540,250],
 "elements": [
  {"type": "text", "x": 160, "y": 22, "text": "F₁ · r₁ = F₂ · r₂", "size": 14, "weight": 600, "fill": "ink"},
  {"type": "rect", "x": 30, "y": 112, "w": 260, "h": 8, "r": 2, "fill": "muted/60"},
  {"type": "poly", "points": [[110,120], [94,152], [126,152]], "closed": true, "fill": "ink/70"},
  {"type": "line", "x": 70, "y": 152, "x2": 150, "y2": 152, "stroke": "ink", "width": 2},
  {"type": "arrow", "x": 40, "y": 44, "x2": 40, "y2": 110, "head": 10, "stroke": "danger", "width": 2.5},
  {"type": "text", "x": 56, "y": 60, "text": "F₁", "size": 14, "fill": "danger"},
  {"type": "arrow", "x": 280, "y": 82, "x2": 280, "y2": 110, "head": 10, "stroke": "danger", "width": 2.5},
  {"type": "text", "x": 262, "y": 88, "text": "F₂", "size": 14, "fill": "danger"},
  {"type": "line", "x": 40, "y": 172, "x2": 110, "y2": 172, "stroke": "muted", "width": 1.5},
  {"type": "line", "x": 110, "y": 172, "x2": 280, "y2": 172, "stroke": "muted", "width": 1.5},
  {"type": "line", "x": 40, "y": 166, "x2": 40, "y2": 178, "stroke": "muted", "width": 1.5},
  {"type": "line", "x": 110, "y": 166, "x2": 110, "y2": 178, "stroke": "muted", "width": 1.5},
  {"type": "line", "x": 280, "y": 166, "x2": 280, "y2": 178, "stroke": "muted", "width": 1.5},
  {"type": "text", "x": 75, "y": 188, "text": "r₁", "size": 13, "fill": "muted"},
  {"type": "text", "x": 195, "y": 188, "text": "r₂", "size": 13, "fill": "muted"},
  {"type": "line", "x": 370, "y": 24, "x2": 490, "y2": 24, "stroke": "ink", "width": 3},
  {"type": "line", "x": 430, "y": 24, "x2": 430, "y2": 58, "stroke": "ink", "width": 2},
  {"type": "circle", "x": 430, "y": 74, "r": 16, "fill": "ground", "stroke": "ink", "width": 2},
  {"type": "circle", "x": 430, "y": 74, "r": 3, "fill": "ink"},
  {"type": "line", "x": 414, "y": 74, "x2": 414, "y2": 172, "stroke": "ink", "width": 1.5},
  {"type": "line", "x": 446, "y": 74, "x2": 446, "y2": 140, "stroke": "ink", "width": 1.5},
  {"type": "rect", "x": 398, "y": 172, "w": 32, "h": 30, "r": 3, "fill": "accent/70", "stroke": "accent"},
  {"type": "text", "x": 414, "y": 187, "text": "m", "size": 13, "fill": "ink"},
  {"type": "arrow", "x": 446, "y": 140, "x2": 446, "y2": 196, "head": 10, "stroke": "danger", "width": 2.5},
  {"type": "text", "x": 460, "y": 170, "text": "F", "size": 14, "fill": "danger"},
  {"type": "arrow", "x": 414, "y": 204, "x2": 414, "y2": 238, "head": 9, "stroke": "ink", "width": 2},
  {"type": "text", "x": 392, "y": 226, "text": "mg", "size": 13, "anchor": "end", "fill": "ink"}
 ]}
```

### 9.9 Oś liczbowa z niepewnością pomiaru

**Kiedy:** wynik pomiaru z niepewnością (przedział), porównanie dwóch wyników (zgodne, gdy przedziały się nakładają), zaokrąglanie. Podziałka powstaje z `"repeat"` (i = 0, 1, 2 …), napisy z `{fmt(…)}`.
**Opis słowami:** Oś liczbowa od 11,5 do 13,5 cm. Wynik pomiaru 12,4 cm to kropka, a odcinek od 12,1 do 12,7 cm pokazuje niepewność ± 0,3 cm.

```json
{"alt": "Oś liczbowa od 11,5 do 13,5 cm. Wynik pomiaru 12,4 cm to kropka, a odcinek od 12,1 do 12,7 cm pokazuje niepewność ± 0,3 cm.",
 "size": [440,150],
 "elements": [
  {"type": "line", "x": 20, "y": 80, "x2": 420, "y2": 80, "stroke": "ink", "width": 1.5},
  {"type": "line", "x": "=20 + i*20", "y": 80, "x2": "=20 + i*20", "y2": 86, "stroke": "muted", "width": 1, "repeat": 21},
  {"type": "line", "x": "=20 + i*100", "y": 72, "x2": "=20 + i*100", "y2": 92, "stroke": "ink", "width": 1.5, "repeat": 5},
  {"type": "text", "x": "=20 + i*100", "y": 106, "text": "{fmt(11.5 + i*0.5, 1)}", "size": 12, "fill": "ink", "repeat": 5},
  {"type": "line", "x": 140, "y": 62, "x2": 260, "y2": 62, "stroke": "accent", "width": 6, "cap": "butt"},
  {"type": "line", "x": 140, "y": 54, "x2": 140, "y2": 70, "stroke": "accent", "width": 2},
  {"type": "line", "x": 260, "y": 54, "x2": 260, "y2": 70, "stroke": "accent", "width": 2},
  {"type": "circle", "x": 200, "y": 62, "r": 6, "fill": "ink"},
  {"type": "text", "x": 200, "y": 36, "text": "12,4 ± 0,3 cm", "size": 15, "weight": 600, "fill": "ink"},
  {"type": "text", "x": 140, "y": 130, "text": "12,1", "size": 11, "fill": "accent"},
  {"type": "text", "x": 260, "y": 130, "text": "12,7", "size": 11, "fill": "accent"},
  {"type": "text", "x": 420, "y": 36, "text": "długość [cm]", "size": 12, "anchor": "end", "fill": "muted"}
 ]}
```

### 9.10 Dane z pomiarów: tabela i słupki

**Kiedy:** kilka pomiarów tej samej wielkości — tabela daje liczby, słupki pokazują rozrzut. Tabela i wykres to dwa osobne akapity.
**Opis słowami:** Cztery pomiary czasu spadku kulki z 2 m: od 0,61 do 0,66 s, średnio ok. 0,64 s.

```
| Pomiar | Czas spadku [s] |
|---|--:|
| 1 | 0,64 |
| 2 | 0,61 |
| 3 | 0,66 |
| 4 | 0,63 |
```

````
```chart Czas spadku kulki z 2 m (pomiary, przykład)
type: bar
y: czas [s]
| Pomiar | czas |
| 1. pomiar | 0,64 |
| 2. pomiar | 0,61 |
| 3. pomiar | 0,66 |
| 4. pomiar | 0,63 |
```
````

### 9.11 Oś czasu

**Kiedy:** kolejność wydarzeń (epoka, życie autora, dzieje); daty jako tekst, także przedziały.
**Opis słowami:** Polski romantyzm od „Ballad i romansów” (1822) przez powstanie listopadowe, „Dziady” cz. III i „Pana Tadeusza” do powstania styczniowego (1863).

````
```timeline Romantyzm w Polsce (przykład)
1822: „Ballady i romanse” Mickiewicza
1830–1831: powstanie listopadowe
1832: „Dziady” cz. III
1834: „Pan Tadeusz”
1863: powstanie styczniowe — koniec epoki
```
````

### 9.12 Drzewo pojęć

**Kiedy:** podział (rodzaje literackie, części mowy, sakramenty); wcięcie mówi, co do czego należy.
**Opis słowami:** Siedem sakramentów w trzech grupach: wtajemniczenia chrześcijańskiego (chrzest, bierzmowanie, Eucharystia), uzdrowienia (pokuta i pojednanie, namaszczenie chorych) i w służbie komunii (święcenia, małżeństwo).

````
```tree Sakramenty Kościoła
Sakramenty
  Wtajemniczenia chrześcijańskiego
    chrzest
    bierzmowanie
    Eucharystia
  Uzdrowienia
    pokuta i pojednanie
    namaszczenie chorych
  W służbie komunii
    święcenia
    małżeństwo
```
````

## 10. Moduł sceny — jeden moduł dla każdego schematu (2026-12-18)

Schemat z podręcznika (komórka z podpisami, obwód, cykl, przekrój skał, sieć pojęć, drzewo, skala czasu) to **scena**: `"world"` rysunku z kilkoma słowami więcej. To nie jest drugi silnik: elementy to rzeczy świata (rodzaje, własności, `can`, `lock`), połączenia to rzeczy rodzaju `link`. Scena działa w trzech miejscach: w kroku "show" i w module „Animacja”, w pytaniu `"form": "interactive"` (z zadaniem `"sceneTask"`) i w wyjaśnieniu po odpowiedzi. Wszystko jest opcjonalne; stare rysunki działają jak dawniej.

**Sześć warstw.** (1) Elementy — kształty, napisy, własności i **porty** (miejsca zaczepienia). (2) Połączenia — przewód, rura, wiązanie, strzałka „z tego wynika”, strzałka + albo −; które porty wolno łączyć, mówi rodzaj. (3) Przestrzeń — co znaczy położenie: `free`, `ring`, `grid`, `strip`, `levels`, `layers`, `tree`, `radial`, `flow`. (4) Obliczenia (opcjonalne) — z **zestawów** (`"kits"`): równania części, zmiany w czasie, stany z granicami, reguły „z A i B powstaje C”. Aplikacja nie zna żadnego przedmiotu; wszystko, jak część się zachowuje, stoi w zestawie zapisanym w JSON — także w tych dołączonych do aplikacji. (5) Wygląd — stały język wizualny: kropki płyną z prędkością natężenia, kolor i grubość z wartości, liczba przy elemencie, napis stanu, objaśnienie po stuknięciu. (6) Sekwencja — `steps`: co widać, co podświetlone, dokąd leci kamera.

**Zestawy — najpierw przewodnik `guide-kits`.** Obwody, roztwory, ciepło, mapa pojęć z miejscami i datami, tabela na tablicy: `"world": {"kits": ["electronics"], "things": […]}` i rodzaje już są (dołączone: `electronics`, `heat`, `solutions`, `concepts`, `board`, `network`). Tam też: jak napisać własny zestaw, czas, uszkodzenia, pudełko z częściami, pola do wpisania, dobrze/źle przy każdym elemencie, zadanie `build`, pięć całych przykładów. Ten rozdział opisuje to, co wspólne wszystkim formom: przestrzeń, wygląd, kroki, podpisy.

**Trzy poziomy pisania.** **Zestaw** (kit): rodzaje elementów i połączeń z równaniami i regułami. **Scena**: które elementy stoją gdzie, co stałe, co wolne, kroki. **Zadanie**: cel jako warunek na STANIE sceny (nie na pikselach), więc zalicza się każde poprawne rozwiązanie, nie tylko autora. Autor może przypiąć każdy element (`x`, `y`) — układ obchodzi przypięte.

**Klucze** (wszystkie opcjonalne):

- rodzaj (`world.kinds[]`): `ports` `[{"name","x","y","sort","max"}]` (`max`: ile połączeń bierze port; bez portów element jest jednym portem), `box` `[w,h]` (element bez `shapes` to karta z `text`), `net` `{"type": "source"|"resistor"|"lamp"|"switch"|"ammeter"|"voltmeter"|"wire"|"currentSource", "value", "r", "a", "b"}` (element jako gałąź sieci), `link` `{"sort": "wire"|"pipe"|"bond"|"arrow"|"plus"|"minus"|"relation", "pairs": [["biegun","biegun"]]}` (ten rodzaj to połączenie), `can` plus `"connect": true` (uczący się łączy) i `"drag": true` (przesuwa; w `ring`, `grid`, `layers` — zmienia kolejność);
- rzecz (`world.things[]`): `a`, `b` — końce połączenia (`"id.port"` albo `"id"`), `text` (słowa elementu), `data` (np. `{"date": "0030-03-25"}`, `{"role": "station"}`), `x`, `y` (przypięcie), `parent` (zagnieżdżenie: odcinki skali, drzewo); własności układu `value`, `from`, `to`, `row`, `col`, `order` muszą być zadeklarowane w `props` rodzaju;
- świat: `space` `{"kind", "box": [x,y,w,h], "gap", "rows", "cols", "axis": {"min","max"}, "circular", "direction": "down"|"right"}`, `kits` (zestawy), `kernel` — krótki zapis z 18 XII, nadal dobry: `{"type": "network", "units": {"through": "A", "across": "V"}}` znaczy zestaw „network” dla rodzajów z `net`, `{"type": "rules", "transitions", "transforms", "states"}` — reguły samej sceny, `look` (`flow`, `color` `{scheme, legend}`, `width`, `number` `{unit, digits}` — każde z `value`, `min`, `max`, `on`), `callouts` `[{"id","to","at":[x,y],"text","blank":true,"show"}]` (linie wskazujące; `blank` — puste pole na kartę), `cards` `[{"id","text"}]`, `history` `[{"value","label","unit"}]`, `allow.connect: false`, `steps` `[{"show":[ids],"hide":[ids],"highlight":[ids],"focus":id|[ids],"zoom","say","compare":{"a":{"label","set"},"b":{…}},"do":{…},"pace":0.5,"run":true}]` (`do` — co nauczyciel robi w tym kroku: łączy, kładzie, przelewa, ustawia; `pace` — tempo czasu; `run` — czy czas płynie), `parts` (pudełko z częściami), `scopes` (wykresy w czasie), `wanted` i `marks` (co dobrze, a co źle i kiedy to widać) — te cztery opisuje `guide-kits` §5;
- rysunek: `at` — krok, od którego scena zaczyna (w kroku "show": `"set": {"at": 2}`).

Obliczenia zapisują w każdej rzeczy `through` (natężenie ze znakiem), `across` (spadek a→b), `reading` (odczyt miernika), `level`, `power`, `state` (`short`, `open`, `floating` albo stan z reguł); te nazwy czytają wyrażenia, reguły, cele i `look`. Zła scena nie wywraca niczego: zwarcie, element do niczego niepodłączony i rozwarcie to **stany** z napisem, a `check_drawing` i `check_import` zgłaszają je jako `scene.net.*`, a jeszcze `scene.port.*`, `scene.link.*`, `scene.layout`, `scene.step.unknown`, `scene.text.overlap` / `scene.text.cut` (przy KAŻDYM kroku i położeniu kamery, na telefonie). Scena, w której uczący się ma dołączać, nie jest za to karana za niedokończenie (otwarty obwód na starcie); z `"allow": {"connect": false}` jest.

**Zadania** (pytanie `"form": "interactive"` + klucz `"sceneTask"`; ocena po obliczonym STANIE, grupa pytania jest grupą dowodu jak przy każdym pytaniu):

| `kind` | Uczący się | Klucze | Dobrze, gdy |
| --- | --- | --- | --- |
| `point` | stuka część | `"answer": "nukleoid"` (albo lista: każda z nich) | stuknięte `id` jest w `answer` |
| `error` | stuka błędną część | `"answer"` jak wyżej | to samo |
| `label` | kładzie karty z nazwami na puste pola (`callouts` z `blank`) | `"cards": {"c_a": "k_a"}` (pole → karta albo lista kart) | każde wymienione pole ma dobrą kartę (część = dobre/wszystkie) |
| `order` | układa elementy (przeciąga w `ring`, `layers`, `grid`) | `"order": [ids]`, `"orders"` (inne dobre kolejności), `"cyclic": true` (pierścień: dowolny obrót), `"of": [ids]` | wskazane elementy stoją w dobrej kolejności |
| `connect` | rysuje albo usuwa połączenia | `"goal"`: wyrażenie na obliczonych wartościach (zalicza każdy poprawny obwód) i/albo `"edges": [{"a","b","sort","sign","kind"}]` | cel jest spełniony po obliczeniu i/albo dodane połączenia to dokładnie `edges` |
| `build` | wszystko, na co pozwala scena: bierze części z pudełka, łączy, kładzie karty na miejsca, wpisuje, przelewa, ustawia | `"goal"` (także o czasie: `between(period(led1.i), 0.8, 1.2)`), `"run"`, `"after"` (sekundy symulacji), `"solved"` | po `run` sekundach od początku cel jest spełniony i każdy element z własnym warunkiem (`accept`, `check`, `wanted`, `order`) jest dobry — opis: `guide-kits` §6 |

Każde zadanie przyjmuje `"solved": {"connect": [{"kind","a","b"}], "remove": [ids]}` (jak autor buduje rozwiązanie — do wyjaśnienia i sprawdzenia) i `"explain": "@nazwa"` (nazwana scena do wyjaśnienia; te same `id` co w scenie pytania). W wyjaśnieniu scena pokazuje stan z rozwiązaniem, a jeśli uczący się coś zbudował, ułożył albo podpisał — jego wersję i poprawną obok siebie, z zaznaczonymi różnicami. Przy zadaniu `connect` pisz `abs(…)` tam, gdzie amperomierz można odwrócić; przy `order` kolejność startowa to kolejność rzeczy w scenie (rozwiń ją w złej kolejności; rzeczy z `can: {"drag": true}`).

**Jak pisać.** Pytanie `interactive` niesie scenę w `"drawing"`: jako obiekt albo jako `"@nazwa"` grafiki bazy (także `{"graphic": "@nazwa", "set": {…}}`) — jedna scena dla slajdu, pytania i wyjaśnienia (`"explain": "@nazwa"`). Teksty po polsku, kolor tylko z napisem (stan to kolor i słowo), nic mniejszego niż 11 px na 330 px szerokości. Przed oddaniem: `check_drawing` z kluczem `question` (sprawdza też stan rozwiązania) albo ze sceną, a w kluczu `solved` rozwiązanie zadania; gdy scena liczy w czasie — z `"run": sekundy` (odpowiedź mówi, co zmierzono, co się zepsuło i czy rozwiązanie osiąga cel).

### Pięć zestawów (zapisane i sprawdzone)

Każdy z poniższych bloków przeszedł `check_drawing` (telefon, każdy krok) i kontrole zadań; można je wkleić jako pytanie albo scenę i zmienić.

**Zestaw 1: obwód elektryczny** (bateria, opornik, żarówka, wyłącznik, cewka jako opornik, amperomierz, woltomierz, przewód). Dwie sceny i jedno zadanie: piaskownica, w której uczący się łączy sam; mostek z dwiema bateriami i gałęzią środkową, w której suwak `u2` przeprowadza prąd przez zero i odwraca jego kierunek (przy zrównoważonych ramionach środkowy prąd to dokładnie 0); zadanie „Wstaw amperomierz tak, aby mierzył prąd płynący przez R2” (`connect` z `goal`: przechodzi każdy poprawny obwód). Ta sama sieć liczy wodę (ciśnienie i przepływ), ciepło (temperatura i strumień ciepła) i drogi danych: zmieniają się tylko `units` i słowa zestawu.

<!--scene:circuit/sandbox-->

<!--scene:circuit/bridge-->

<!--scene-question:circuit/0-->

**Zestaw 2: cykl Calvina** (przestrzeń `ring`; stacje na okręgu, wejścia i wyjścia na zewnątrz — `data.role`) i zadanie „ułóż stacje w kolejności” (`order` z `cyclic`: cykl nie ma początku, liczy się obrót).

<!--scene:calvin/cycle-->

<!--scene-question:calvin/0-->

**Zestaw 3: przekrój skał** (przestrzeń `layers`: warstwy od góry do dołu, grubość z `value`) i zadanie „ułóż zdarzenia od najmłodszego do najstarszego” (`order`; zasada przecinania: to, co przecina, jest młodsze).

<!--scene-question:rocks/0-->

**Zestaw 4: komórka bakteryjna** (części jako rzeczy z kształtami, `callouts` — linie wskazujące; zadanie „wskaż” `point` i zadanie „podpisz” `label` z kartami na pustych polach).

<!--scene-question:cell/0-->

<!--scene-question:cell/1-->

**Zestaw 5: sieć pojęć — data Bożego Narodzenia** (reguły `rules`: śmierć → poczęcie tego samego dnia → „+ 9 miesięcy” → 25 XII / 6 I → późniejsze święto; `dates` liczą daty kalendarzem, także przez granicę roku; kamera leci od węzła do węzła, a każdy krok pokazuje tylko to, co mieści się w jego widoku).

<!--scene:christmas/derivation-->

### Siedemnaście form

Forma to **ustawienie**: stała przestrzeń, sposób działania i wygląd, które autor wypełnia elementami przedmiotu. Aplikacja nie zna przedmiotów. Poniżej: przestrzeń, działanie (zestaw albo reguły), wygląd i najmniejszy zapis (albo zestaw, który ją pokazuje).

#### A. Obraz: położenie w obrazie to położenie prawdziwe

### Forma 1: opisana budowa (komórka, mikroskop, przeciwciało, oko, zamek)

Przestrzeń `free` (części przypięte `x`, `y`), bez zestawu; części się podświetlają (`highlight`), nazwy stoją na liniach wskazujących (`callouts`). Zadania `point`, `label`, `error`. Wzór: zestaw 4.

### Forma 2: przekrój i profil (warstwy skał, profil gleby, góra z cieniem opadowym)

Przestrzeń `layers`, kolejność z `order`, grubość z `value`, zagnieżdżone warstwy przez `parent`; uskok i żyłę opisz jako elementy-zdarzenia (zestaw 3) albo kształtami w `shapes`. Zadania `order`, `point`, `error`.

```json scene
{"size": [330, 230], "alt": "Przekrój: gleba nad piaskowcem nad granitem", "elements": [{"type": "world"}],
 "world": {
  "kinds": [{"name": "warstwa", "label": "Warstwa", "box": [230, 30], "props": [{"name": "value", "value": 3, "min": 1, "max": 9}]}],
  "things": [
   {"id": "gleba", "kind": "warstwa", "text": "Gleba", "value": 3},
   {"id": "piaskowiec", "kind": "warstwa", "text": "Piaskowiec", "value": 4},
   {"id": "granit", "kind": "warstwa", "text": "Granit", "value": 5}],
  "space": {"kind": "layers"},
  "callouts": [{"id": "c1", "to": "granit", "at": [270, 200], "text": "najstarsza"}],
  "steps": [{"say": "Im niżej, tym starsza warstwa."}, {"highlight": ["granit"], "say": "Najstarszy jest granit."}]}}
```

### Forma 3: mapa (pasy wiatrów, rozkład allelu, kampania, szlak handlowy)

Jeszcze bez przestrzeni `geographic` w scenie. Dziś: mapa z §6b (```` ```map ````, klucz `"map"` pytania, pytanie `"point"` na mapie, OpenStreetMap przez OpenFreeMap) — położenie, obszary, linie, punkty. Nakładki na mapę (dane na mapie) i trasy liczone w scenie są później.

### Forma 4: konstrukcja (siły i ich suma, promienie przy soczewce, Ziemia i Słońce)

To rysunek z kształtów i symulacji, nie scena: `frame` ze skalą, strzałki, `vars` i `controls`, `sim` dla ruchu. Wzory: 9.1 (siły), 9.2 (wektory), 9.6 (soczewka), 9.8 (dźwignia). Scena nic tu nie dodaje.

### Forma 5: obraz cząstek (woda i lód, sól stała i rozpuszczona, strącanie AgCl, gaz w kolbie)

Ruch cząstek jeszcze nieobsługiwany jako scena. Co się z nimi dzieje jako z całością (ilości, odczyn, barwa, ciepło), pokazuje zestaw `solutions` (`guide-kits` 8.3); „z jonów powstaje osad” to reguły zestawu (`rules`). Dziś działa: rysunek z `repeat` (wiele kopii kształtu) i `sim`, albo moduły stron `particles` i `lab2d` — tylko na stronie, nie w pytaniu. Rysunek stały („cząstki w lodzie”) ułóż kształtami; nie obiecuj ruchu ani reakcji.

### Forma 6: wzór strukturalny i mechanizm (nukleotydy, aminokwasy, deaminacja cytozyny)

Na razie tylko struktura: atomy jako elementy z portami (`max` = wartościowość, więc zbyt wiele wiązań zgłasza `scene.port.full`), wiązania jako połączenia `bond`, atomy przypięte. Przesuwanie par elektronowych, reguły reakcji i etapy mechanizmu — później. Kroki `steps` pokażą kolejne wzory, ale nie liczą przejść.

```json scene
{"size": [330, 200], "alt": "Cząsteczka wody: tlen z dwoma wiązaniami z wodorami", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "tlen", "label": "Tlen", "box": [44, 34], "ports": [{"name": "p", "x": 0, "y": 0, "sort": "wiazanie", "max": 2}]},
   {"name": "wodor", "label": "Wodór", "box": [44, 34], "ports": [{"name": "p", "x": 0, "y": 0, "sort": "wiazanie", "max": 1}]},
   {"name": "wiazanie", "label": "Wiązanie", "link": {"sort": "bond", "pairs": [["wiazanie", "wiazanie"]]}}],
  "things": [
   {"id": "o", "kind": "tlen", "text": "O", "x": 165, "y": 70},
   {"id": "h1", "kind": "wodor", "text": "H", "x": 95, "y": 140},
   {"id": "h2", "kind": "wodor", "text": "H", "x": 235, "y": 140},
   {"id": "b1", "kind": "wiazanie", "a": "o.p", "b": "h1.p"},
   {"id": "b2", "kind": "wiazanie", "a": "o.p", "b": "h2.p"}],
  "space": {"kind": "free"}}}
```

#### B. Połączenie: położenie jest dowolne, znaczenie niosą linie

### Forma 7: procedura (PCR, klonowanie z plazmidem, algorytm, łańcuch zdarzeń)

Przestrzeń `flow` (układ warstwowy liczy aplikacja, `"direction": "down"`), połączenia `arrow` z napisem; stan po każdym kroku to `steps` z `show` (połączenie widać, gdy widać oba jego końce). Zadania `order`, `connect` (`edges`), `error`.

```json scene
{"size": [330, 330], "alt": "PCR: denaturacja, przyłączanie starterów, wydłużanie", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "krok", "label": "Krok", "box": [190, 30]},
   {"name": "potem", "label": "potem", "link": {"sort": "arrow"}}],
  "things": [
   {"id": "k1", "kind": "krok", "text": "Denaturacja 95 °C"}, {"id": "k2", "kind": "krok", "text": "Przyłączanie starterów 55 °C"},
   {"id": "k3", "kind": "krok", "text": "Wydłużanie 72 °C"},
   {"id": "d1", "kind": "potem", "a": "k1", "b": "k2"}, {"id": "d2", "kind": "potem", "a": "k2", "b": "k3"}],
  "space": {"kind": "flow", "direction": "down"},
  "steps": [{"show": ["k1"], "say": "Najpierw rozdzielamy nici."}, {"show": ["k1", "k2"], "say": "Potem startery przyłączają się."}, {"say": "Polimeraza wydłuża nić."}]}}
```

### Forma 8: cykl (Calvina, glioksalanowy, obieg węgla i azotu, cykl komórkowy)

Przestrzeń `ring` (stacje po okręgu zgodnie z ruchem zegara, wejścia i wyjścia poza nim; `data.role`: `station`, `input`, `output`); połączenia `arrow` z napisem (np. enzym). Zadania `order` z `cyclic`, `point`, `label`. Wzór: zestaw 2.

### Forma 9: sieć przekształceń (Entnera–Doudoroffa, fermentacje, sieć pokarmowa, synteza organiczna)

Przestrzeń `flow` (poziomy od substratów do produktów), połączenia `arrow` z nazwą reakcji, ilości jako własność `ilosc` pokazana liczbą przy elemencie (`look.number`); bilans (ATP, NADH) to wyrażenie na zbiorach świata: `sum(things, ilosc)` w regule, w `look` albo w celu. Zadania `connect`, `order`, `point`.

```json scene
{"size": [330, 300], "alt": "Fermentacja: glukoza, piruwat, etanol z ilościami", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "zwiazek", "label": "Związek", "box": [110, 30], "props": [{"name": "ilosc", "value": 0, "min": 0, "max": 9}]},
   {"name": "reakcja", "label": "reakcja", "link": {"sort": "arrow"}}],
  "things": [
   {"id": "glukoza", "kind": "zwiazek", "text": "Glukoza", "ilosc": 1}, {"id": "piruwat", "kind": "zwiazek", "text": "Piruwat", "ilosc": 2},
   {"id": "etanol", "kind": "zwiazek", "text": "Etanol", "ilosc": 2},
   {"id": "r1", "kind": "reakcja", "a": "glukoza", "b": "piruwat", "text": "glikoliza"},
   {"id": "r2", "kind": "reakcja", "a": "piruwat", "b": "etanol", "text": "fermentacja"}],
  "space": {"kind": "flow", "direction": "down"},
  "look": {"number": {"value": "ilosc", "digits": 0, "on": ["zwiazek"]}}},
 "rules": [{"when": "sum(things, ilosc) >= 5", "goal": true, "say": "Bilans zgodny."}]}
```

### Forma 10: diagram wpływów (ciśnienie osmotyczne krwi, hamowanie zwrotne, operon lac, termostat, przyczyny wojny)

Wielkości jako karty, połączenia `plus` i `minus` (znak widać na strzałce: + albo −, nie samym kolorem); przestrzeń `flow` (cykle się układają — pętla sprzężenia zwrotnego jest dozwolona). Proste dynamiki: `vars`, `sim` rysunku (9a), a kolor i liczba z `look`. Zadania `connect` z `edges` i `sign`, `error`.

```json scene
{"size": [330, 300], "alt": "Sprzężenie zwrotne: osmolalność krwi, ADH, zatrzymanie wody", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "wielkosc", "label": "Wielkość", "box": [120, 30]},
   {"name": "wzrost", "label": "zwiększa", "link": {"sort": "plus"}},
   {"name": "spadek", "label": "zmniejsza", "link": {"sort": "minus"}}],
  "things": [
   {"id": "osm", "kind": "wielkosc", "text": "Osmolalność krwi"}, {"id": "adh", "kind": "wielkosc", "text": "ADH"},
   {"id": "woda", "kind": "wielkosc", "text": "Woda w organizmie"},
   {"id": "i1", "kind": "wzrost", "a": "osm", "b": "adh"}, {"id": "i2", "kind": "wzrost", "a": "adh", "b": "woda"},
   {"id": "i3", "kind": "spadek", "a": "woda", "b": "osm"}],
  "space": {"kind": "flow", "direction": "down"}}}
```

### Forma 11: sieć przepływów (obwód, rury z wodą, ciepło, krwiobieg, sieć komputerowa, łańcuch transportu elektronów)

Przestrzeń `free` albo `flow`. Obwód elektryczny — zestaw `electronics` (`guide-kits`): prąd stały i przemienny, kondensatory, dioda, tranzystor, uszkodzenia. Prosta sieć rysowana samemu — krótki zapis `kernel: network`: elementy mają `net` (`source`, `resistor`, `lamp`, `switch`, `ammeter`, `voltmeter`, `wire`, `currentSource`), a jądro rozwiązuje całą sieć naraz (węzły) i daje każdej linii natężenie ZE ZNAKIEM; woda, ciepło i dane to ta sama sieć z innymi `units` i `labels`. Wygląd: kropki płyną z prędkością natężenia i w stronę znaku, stoją przy zerze; kolor i grubość z wartości; liczba przy elemencie; napis stanu (zwarcie, rozwarcie, niepodłączony element). Wzór: zestaw 1. Inne jednostki:

```json part
{"kernel": {"type": "network", "units": {"through": "l/s", "across": "bar"}, "labels": {"through": "Przepływ", "across": "Ciśnienie"}},
 "look": {"flow": {"value": "through"}, "number": {"value": "abs(through)", "unit": "l/s", "digits": 1}}}
```

### Forma 12: drzewo (drzewo życia, system Linneusza, rodowód, dynastia, administracja)

Przestrzeń `tree` (poziomy od korzenia; `parent` albo pierwsze połączenie do węzła; `"direction": "down"` albo `"right"`), połączenia `relation`. Sumy po gałęziach: `sum(children, ilosc)`, `sum(descendants, ilosc)` (własność o dowolnej nazwie; `n` jest zajęte) w wyrażeniach. Dziedziczenie w rodowodzie (prawdopodobieństwa przez pokolenia) — jeszcze nie; dziś rodowód jest drzewem z podpisanymi cechami. Cykl w drzewie zgłasza `scene.layout` (`tree.cycle`).

```json scene
{"size": [330, 250], "alt": "Drzewo: kręgowce, ssaki i ptaki", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "grupa", "label": "Grupa", "box": [90, 30]},
   {"name": "zawiera", "label": "zawiera", "link": {"sort": "relation"}}],
  "things": [
   {"id": "kregowce", "kind": "grupa", "text": "Kręgowce"}, {"id": "ssaki", "kind": "grupa", "text": "Ssaki"}, {"id": "ptaki", "kind": "grupa", "text": "Ptaki"},
   {"id": "r1", "kind": "zawiera", "a": "kregowce", "b": "ssaki"}, {"id": "r2", "kind": "zawiera", "a": "kregowce", "b": "ptaki"}],
  "space": {"kind": "tree", "direction": "down"}}}
```

### Forma 17: sieć pojęć i wyprowadzenie (mapa myśli, mapa pojęć, data Bożego Narodzenia)

Przestrzeń `radial` (wokół węzła `data.role: "centre"`) albo `free`, połączenia `relation` z nazwą („z tego wynika”, „jest częścią”); element bez portów jest jednym portem. Sam pokaz nie potrzebuje obliczeń; tam, gdzie uczący się ma kłaść karty i wpisywać daty, zestaw `concepts` (`guide-kits` 8.4), a do wyprowadzenia krok po kroku reguły (daty: „+ 9 miesięcy”). Kamera leci od węzła do węzła. Wzór: zestaw 5. Zadania `connect` (`edges` z `kind`), `error`, `point`.

#### C. Oś: położenie jest wielkością

### Forma 13: pasek z odcinkami (skala czasu geologicznego, oś czasu, eksony i introny, mapa plazmidu, profil wiercenia)

Przestrzeń `strip`: jedna oś (`"axis": {"min","max"}`), prosta (`"direction": "right"` albo `"down"`) albo koło (`"circular": true`, mapa plazmidu); odcinki mają `from`–`to` (zadeklaruj je w `props`) i zagnieżdżają się przez `parent` (najbardziej zewnętrzny poziom pierwszy). Punkty (tylko `value`) stoją obok pasków. Układ liczy długości i położenia; za duży napis zgłasza `scene.layout` (`fit`). Zadania `point`, `order`, `label`.

```json scene
{"size": [330, 200], "alt": "Skala czasu: era mezozoiczna i jej okresy", "elements": [{"type": "world"}],
 "world": {
  "kinds": [{"name": "odcinek", "label": "Odcinek", "box": [60, 24], "props": [{"name": "from", "value": 0, "min": 0, "max": 260}, {"name": "to", "value": 0, "min": 0, "max": 260}]}],
  "things": [
   {"id": "mezozoik", "kind": "odcinek", "text": "Mezozoik", "from": 66, "to": 252},
   {"id": "kreda", "kind": "odcinek", "text": "Kreda", "parent": "mezozoik", "from": 66, "to": 145},
   {"id": "jura", "kind": "odcinek", "text": "Jura", "parent": "mezozoik", "from": 145, "to": 201},
   {"id": "trias", "kind": "odcinek", "text": "Trias", "parent": "mezozoik", "from": 201, "to": 252}],
  "space": {"kind": "strip", "axis": {"min": 0, "max": 260}, "direction": "right"}}}
```

### Forma 14: krzywa i obraz mierzony (krzywa tolerancji, Michaelis–Menten, profil energetyczny reakcji, żel, widmo UV)

Dwie osie: ```` ```plot ````/```` ```chart ```` (§2–3) albo rysunek z `frame` i `plot` (9.3, 9.4, 9.9); odczyt wartości to pytanie liczbowe z tolerancją albo `interactive` z `goal`. Scena nic tu nie dodaje; dla paska z punktami zob. formę 13.

### Forma 15: schemat poziomów (poziomy energii, schemat Z, powłoki, piramida pokarmowa, piramida stanów)

Przestrzeń `levels`: jedna pionowa wielkość (`value` w górę, kolumny z `col` albo pakowane), skoki to połączenia `arrow` z napisem (foton). Odstępy między poziomami to różnice `value` (wyrażenia). Zadania `order`, `point`, `connect`.

```json scene
{"size": [330, 250], "alt": "Poziomy energii atomu wodoru i skok z poziomu 2 na 1", "elements": [{"type": "world"}],
 "world": {
  "kinds": [
   {"name": "poziom", "label": "Poziom", "box": [90, 26], "props": [{"name": "value", "value": 0, "min": -14, "max": 0}]},
   {"name": "skok", "label": "skok", "link": {"sort": "arrow"}}],
  "things": [
   {"id": "n1", "kind": "poziom", "text": "n = 1", "value": -13.6}, {"id": "n2", "kind": "poziom", "text": "n = 2", "value": -3.4},
   {"id": "n3", "kind": "poziom", "text": "n = 3", "value": -1.5},
   {"id": "s1", "kind": "skok", "a": "n2", "b": "n1", "text": "foton"}],
  "space": {"kind": "levels"}}}
```

### Forma 16: siatka (kwadrat Punnetta, układ okresowy, tablica kodonów, tabela porównawcza)

Przestrzeń `grid` (`rows`, `cols`; komórka ma `row` i `col`, bez nich następna wolna), komórki to elementy z `text`. Komórki wypisz wprost; liczenie komórek z reguły (np. krzyżówka z rodziców) to przekształcenia `rules` z `make` — działa, ale nie ma jeszcze gotowego wzoru. Dwie rzeczy w jednej komórce zgłasza `scene.layout` (`grid.cellTaken`). Tabela, w którą uczący się kładzie karty (Tafelbild), z licznikami w kolumnach: zestaw `board` (`guide-kits` 8.5). Prostą tabelę zapisz tabelą z §1.

```json scene
{"size": [330, 230], "alt": "Kwadrat Punnetta: krzyżówka Aa × Aa", "elements": [{"type": "world"}],
 "world": {
  "kinds": [{"name": "komorka", "label": "Komórka", "box": [70, 34], "props": [{"name": "row", "value": 0, "min": 0, "max": 3}, {"name": "col", "value": 0, "min": 0, "max": 3}]}],
  "things": [
   {"id": "g00", "kind": "komorka", "text": "×", "row": 0, "col": 0}, {"id": "g01", "kind": "komorka", "text": "A", "row": 0, "col": 1}, {"id": "g02", "kind": "komorka", "text": "a", "row": 0, "col": 2},
   {"id": "g10", "kind": "komorka", "text": "A", "row": 1, "col": 0}, {"id": "g11", "kind": "komorka", "text": "AA", "row": 1, "col": 1}, {"id": "g12", "kind": "komorka", "text": "Aa", "row": 1, "col": 2},
   {"id": "g20", "kind": "komorka", "text": "a", "row": 2, "col": 0}, {"id": "g21", "kind": "komorka", "text": "Aa", "row": 2, "col": 1}, {"id": "g22", "kind": "komorka", "text": "aa", "row": 2, "col": 2}],
  "space": {"kind": "grid", "rows": 3, "cols": 3}}}
```

### Zadanie „znajdź błąd” na procedurze

Uczący się stuka tak jak przy `point`, ale odpowiedzią jest część błędna (`"kind": "error"`, `"answer"` — jedno `id` albo lista).

```json question
{"form": "interactive", "group": "pcr-blad", "prompt": "W opisie PCR jeden krok jest błędny. Stuknij go.",
 "drawing": {"size": [330, 340], "alt": "Cztery kroki PCR, jeden z nich błędny", "elements": [{"type": "world"}],
  "world": {
   "kinds": [{"name": "krok", "label": "Krok", "box": [250, 30]}, {"name": "potem", "label": "potem", "link": {"sort": "arrow"}}],
   "things": [
    {"id": "k1", "kind": "krok", "text": "Denaturacja w 95 °C"}, {"id": "k2", "kind": "krok", "text": "Przyłączanie starterów w 95 °C"},
    {"id": "k3", "kind": "krok", "text": "Wydłużanie w 72 °C"}, {"id": "k4", "kind": "krok", "text": "Powtórzenie cyklu"},
    {"id": "d1", "kind": "potem", "a": "k1", "b": "k2"}, {"id": "d2", "kind": "potem", "a": "k2", "b": "k3"}, {"id": "d3", "kind": "potem", "a": "k3", "b": "k4"}],
   "space": {"kind": "flow", "direction": "down"}}},
 "sceneTask": {"kind": "error", "answer": "k2"},
 "explanation": "Startery przyłączają się w niższej temperaturze (ok. 55 °C); w 95 °C nici jeszcze się rozdzielają."}
```

### Trzy kompozycje (działają na każdej formie)

**Ciąg obrazów** — ta sama scena w krokach albo dwa stany obok siebie (mutacje a–d; operon lac bez induktora i z induktorem; ściana Gram-dodatnia i Gram-ujemna). Krok `compare` pokazuje dwa stany obok siebie (pod 480 px jeden pod drugim); `set` zmienia wartości zmiennych rysunku albo własności (`"id.własność"`):

```json part
{"steps": [{"say": "Bez induktora i z induktorem.", "compare": {"a": {"label": "Bez induktora", "set": {"ind": 0}}, "b": {"label": "Z induktorem", "set": {"ind": 1}}}}]}
```

**Przybliżenie i lot kamery** — wszystko leży na jednej powierzchni, kamera leci od elementu do elementu i wchodzi w szczegół (chromosom → włókno 30 nm → nukleosom; narząd → tkanka → komórka; wyprowadzenie daty Bożego Narodzenia, zestaw 5). Krok `focus` (jeden element albo lista) i `zoom` (krotność); w prezentacji kamera idzie za położeniem sceny (`step`), w kroku "show" — za wyborem `at`, a na stronie są przyciski ◀ ▶. Bez ruchu (ustawienie systemu) kamera skacze. Tekst, który kamera obcina, zgłasza `scene.text.cut` przy tym kroku:

```json part
{"steps": [{"say": "Cały chromosom."}, {"focus": "wlokno", "zoom": 2, "highlight": ["wlokno"], "say": "Włókno 30 nm."}, {"focus": ["nukleosom"], "zoom": 4, "say": "Nukleosom."}]}
```

**Nakładka** — warstwy nad tą samą podstawą, włączane po jednej (temperatura wewnątrz rośliny, przepływ nad profilem góry, dane nad mapą). Elementy warstwy to zwykłe rzeczy; `steps` z `show` (tylko te i połączenia między nimi) albo `hide`, `highlight` przyciemnia resztę:

```json part
{"steps": [{"hide": ["temperatura", "wiatr"], "say": "Sam profil."}, {"hide": ["wiatr"], "say": "Temperatura."}, {"hide": ["temperatura"], "say": "Przepływ powietrza."}]}
```

## Jedna grafika na kilku slajdach (2026-11-26)

Rysunek, który ma pokazać kilka slajdów po kolei (atom, który dostaje elektrony; układ sił, do którego dochodzą wektory), zapisz RAZ jako grafikę bazy (`"graphics": [{"ref": "@kurs/g/atom", "name": "Atom", "drawing": {…}}]`) i nadaj zmieniającym się częściom `"id"`. Slajdy nazywają ją w "drawing": `"@kurs/g/atom"` albo `{"graphic": "@kurs/g/atom", "add": […], "change": {"<id>": {…}}, "hide": ["<id>"], "set": {"vars": {…}}}`. Między dwoma slajdami z tą samą grafiką obraz zostaje, a zmienione części przechodzą płynnie (miejsce, rozmiar, obrót, kolor), nowe się pojawiają, usunięte znikają. Szczegóły: guide-stories §8j.
