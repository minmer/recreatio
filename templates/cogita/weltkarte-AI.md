# Mapa świata — jak zbudować bazę wiedzy, żeby mapa była czytelna — przewodnik dla AI

Mapa świata to inny wygląd widoku „Krajobraz”: **miejsca** (tematy, „wieże”) stoją jako okrągłe filary, **ścieżki** biegną między nimi jak linie kolei, nad nimi idą **opowieści** jako trasy przez wiele wież, a uczący się widzi, co już umie, czego mu brakuje i jak tam dojść. Mapa powstaje wyłącznie z danych — z tematów, pytań, wymagań i przebiegów. Ten przewodnik mówi, jak je przygotować. Formaty: **knowledge-base** (rodzaje, wpisy, pytania, "flows", "views", "settings"), opowieści: **guide-stories** (templates/cogita/opowiesci-AI.md), schemat: **guide-schemes** (templates/cogita/schematy-AI.md).

> **Najpierw przeczytaj „guide-good-world”** — co to jest dobry świat; ten przewodnik mówi, jak go zapisać, żeby mapa była czytelna.

> **Cztery struktury (2026-12-26; guide-good-world §1.2b).** **Wieża** trzyma jedną porcję wiedzy z jej grupami pytań, sprawdzaną na arenie i w powtórkach; jej wielkość mierzy się czasem, nie liczbą pytań (§1). **Ścieżka** to przebieg ("flows"), który prowadzi do jednej wieży i wyjaśnia to, o co ona pyta — na mapie linia (§3–5). **Laboratorium** to problem do rozwiązania — na mapie dom, który uczeń odbudowuje (§11.2, §12). **Opowieść** to odcinek ("episodes"): idzie przez kilka wież, ma własne wymagania ("needs") i wprowadza wiedzę ("introduces") — na mapie postać i trasa (§5c, §11.1); lekcja to opowieść grana z nauczycielem. Dawne „drogi do pytań” ("paths", drogowskazy „?”) są usunięte (§13).

## 0. Jak włączyć mapę świata

Widok w trybie "landscape" z `"style": "world"`; miejsca to wpisy rodzaju z kroku "source.kind":

```json
{"views": [{"ref": "@kurs/w/mapa", "name": "Mapa świata", "mode": "landscape",
  "steps": [{"type": "source.kind", "config": {"kind": "@kurs/temat"}}],
  "landscape": {"style": "world"}}]}
```

- Każdy nowy świat ma `"style": "world"`. Bez niego widok jest starszym krajobrazem z sześciokątów — nadal czytanym, już nie budowanym.
- Bez kroku "source.kind" aplikacja sama wybiera rodzaje miejsc: te, o których są pytania ("about"), bez jednostek opowieści, slajdów i pytań.
- `"nest": "<pole>"` (jak w krajobrazie) barwi miejsca według węzłów właściciela; bez niego kolory dają obszary policzone z wymagań. Kolor to tylko barwa — nie zmienia linii ani położenia związanych miejsc.

## 1. Miejsca: jeden temat = jedno miejsce

- **Wieżę mierzy się czasem, nigdy liczbą pytań: ok. 4–6 minut** (guide-good-world §1.3). Każda grupa pytań (warianty jednego kroku to jedna grupa, "group") liczy się raz: 30 sekund × `"time"` × `"difficulty"`. To może być 14 krótkich pytań albo 5 zadań z rachunkiem; nie dodawaj ani nie usuwaj pytania dla samej liczby. "about" pytań wskazuje ten temat. Długość ścieżki do niego nie ma znaczenia (guide-good-world §1.3). Wysokość filaru = karty, których jeszcze brakuje do tego miejsca (jego własne i całej jego podstawy); zdobyte miejsce jest płaskie.
- **Nie są miejscami**: jednostka opowieści ("unit" przebiegu), slajdy (pokazuje je krok "show"), pytania, węzły obszarów mapy ("nest"), a także opowieści i laboratoria (warstwy, §5c): stoją na mapie, ale nie trzymają wiedzy.
- **Większy temat jako blok z częściami** — tylko wtedy, gdy schemat mówi to wprost: pole-odwołanie z `"part": "up"` w rodzaju części wskazuje blok, do którego część należy (czytane jak `"prerequisite": "up"`); `"part": "down"` w rodzaju bloku wskazuje jego części. Na mapie blok to płaski dysk tuż nad ziemią, a części stoją na nim jako stykające się filary.

```json
{"ref": "@kurs/temat", "name": "Temat", "label": "{nazwa}", "fields": [
  {"key": "nazwa", "label": "Nazwa", "type": "line"},
  {"key": "wymaga", "label": "Wymaga", "type": "ref", "to": ["@kurs/temat"], "multi": true, "prerequisite": "up"},
  {"key": "czesc", "label": "Część bloku", "type": "ref", "to": ["@kurs/temat"], "part": "up"}]}
```

- **Jedno pole nigdy nie ma jednocześnie `"part"` i `"prerequisite"`** — takie pole aplikacja czyta tylko jako wymaganie i zgłasza je autorom. Część należy do jednego bloku.
- Bez pola z `"part"` nie ma bloków (obszary "nest" i kolory to tylko barwy).

## 2. Wymagania: tylko to, czego treść naprawdę wymaga

- Pole z `"prerequisite": "up"` (np. „Wymaga”) wskazuje to, co trzeba znać BEZPOŚREDNIO wcześniej. Wymagania wyznaczają **wysokość** (suma brakujących kart w całej podstawie) i **położenie** (podstawa stoi blisko tego, co na niej buduje).
- Bez kół: koło aplikacja trzyma razem jako grupę i zgłasza autorom.
- `"needs"` pytań nie zmienia mapy ani wysokości — porządkuje tylko kolejność kart w miejscu i źródła biletów.

## 3. Ścieżki to linie

- **Jedna ścieżka prowadzi do jednej wieży** (albo kończy się rozwidleniem do kilku wież), nigdy przez kilka wież — przez kilka wież idzie opowieść (§11.1).
- **Jedna wieża ma jedną ścieżkę** z `"use": "self"`. Różne sposoby wyjaśnienia tej samej rzeczy to wybór wewnątrz ścieżki, nie kilka ścieżek (guide-good-world §1.6). Ścieżka kończy się, gdy rzecz jest wyjaśniona, bez powtórki — sprawdza wieża.
- **Jeden przebieg = jedna linia**; nazwa przebiegu to nazwa linii („Z Ruą”). Linie nie mają własnych kolorów — kolor znaczy tylko stan i wybraną drogę. Tor jest rysowany na trzy sposoby: **gruby** — już przebyty, **cienki ciągły** — można nim iść, ale nie przynosi nic nowego (karty są już znane skądinąd), **przerywany** — przynosi nową wiedzę (im mniej nowego, tym gęstsze kreski). Każdy tor ma strzałkę kierunku.
- **Gdzie stoi krok**: slajd pokazuje miejsce (krok "show" z "of" — wprost temat, albo slajd, który polem-odwołaniem wskazuje temat, np. „O czym”, albo przez pytania, które go objaśniają, "explain"); pytanie stoi tam, o czym jest ("about"). Dlatego **łącz każdą scenę i każde pytanie z właściwym tematem**.
- **Przystanki** powstają tylko z tego, co pokazane. Pytanie „pożyczone” (o innym temacie) wprowadza swoją kartę na tym odcinku, ale nie robi przystanku. Krok "review" (Przegląd; tylko w starszych światach, nowe ścieżki go nie mają) nie robi przystanku i niczego nie wprowadza. Przebieg, który nie pokazuje żadnego miejsca, staje w miejscach swoich pytań.
- **Każdy slajd i każde pytanie to kropka na torze** (pytanie inną figurą) — na torze wybranym (kliknięta wieża lub tor, prowadzona droga); niewybrane tory są rysowane zgrubnie, bez kropek. Nie rysujemy pionka.
- **Slajd drogi**: slajd bez tematu (puste „thema”) po treści wieży należy do drogi **dalej** — do następnego przystanku albo do rozwidlenia, nie do przyjazdu do wieży.
- **Początek linii**: pierwszy odcinek wychodzi z miejsca, którego wymaga jednostka (najgłębszego; wymagana jednostka z własną ścieżką — z ostatniego przystanku jej linii), a bez wymagań z domu („Start”). Linia, która zaczyna się w środku świata, robi tam węzeł przesiadkowy.
- **Zagłębienie** (krok "detour", zob. guide-stories §8b) jest rysowane jako **pętla dokładnie przy kroku, który je woła**. Ścieżka z własną jednostką zachowuje przy tym swój własny tor (swój początek); przebieg bez jednostki, wołany tylko jako zagłębienie, zaczyna i kończy się w miejscu, które go woła.

## 4. Rozwidlenia leżą między wieżami

- Krok "choice", "chapters" albo scena z kilkoma przyciskami: **każde wyjście to gałąź linii** (także `choice → subflow`).
- **Rozwidlenie** — wybór, którego gałęzie prowadzą do różnych wież — jest **własnym węzłem na drodze**, nie wieżą: droga przychodzi od wieży przez slajdy drogi do węzła, a z węzła do każdej wieży gałęzi biegnie osobny tor. Węzeł mówi, ile slajdów leży przed nim i ile dróg z niego wychodzi („1 slajd, potem rozwidlenie: 2 drogi”). Leży między wieżą a celami gałęzi, blisko wieży: tym dalej, im więcej slajdów jest przed nim w stosunku do długości gałęzi (10–45 % wolnej drogi do najbliższego celu). Gałąź nosi nazwę swojego celu. Wybór z `"hold": true` czeka zawsze na decyzję uczącego się.
- **Wybór wewnątrz ścieżki** (guide-good-world §1.6) stoi tam, gdzie naprawdę coś daje, także na początku: różne obrazy tej samej rzeczy (prąd jako autostrada albo jako woda — "choice" z "of" i "hold") albo kilka równych części w dowolnej kolejności ("chapters" z "chapterEnd" i wyjściem "done"). Gałęzie schodzą się w drodze do **tej samej** wieży, więc to nie rozwidlenie mapy. Pustych wyborów (krótko czy długo, „umiem / wyjaśnij mi”, jedna możliwość) i trzech kopii drogi (dzieci, szkoła, dorośli) nie ma. Po błędzie inną formę wyjaśnienia daje `wrong:<znacznik>` → "choice" z krokami pomocy (`"remedial": true`): mapa rysuje jedną drogę, pomoc — małą pętlę przy wieży.
- Jeśli gałęzie rozwidlenia się później schodzą, kończą się na najbliższym wspólnym przystanku.
- Miejsce, w którym zatrzymuje się kilka linii, to **węzeł przesiadkowy** (pierścień wokół filaru). Panel wieży i panel rozwidlenia wymieniają wszystkie kierunki: linia, gałąź, cel, liczba slajdów i pytań, bilet. Uczący się wybiera na mapie, a ścieżka otwiera się od razu w wybranej gałęzi.
- Etykieta opcji wyboru jest nazwą gałęzi („Do warsztatów”, „Z Dominikiem Savio”) — najwyżej 32 znaki.
- **Opis rozwidlenia (2026-11-11)**: co czeka na drogach, opisz w samym wyborze — `"of"` (slajd nad możliwościami) i `"hint"` przy możliwości (jedna linia, najwyżej 100 znaków). Etykiety zostają nazwami linii; węzeł przesiadkowy pokazuje w swoim panelu przy każdej drodze jej "hint". Nie dodawaj osobnego slajdu przed wyborem tylko do opisu — slajd drogi przed rozwidleniem leży na torze do węzła i liczyłby się jak każdy inny slajd.

## 5. Bilety: kiedy odcinek jest otwarty

Bilet odcinka powstaje tylko z trzech źródeł:

1. **„Wymaga” jednostki** — na pierwszym odcinku linii: wymagane tematy muszą być **zdobyte** (to samo „zdobyte” co wszędzie, §12: od poziomu "openAt", §8), wymagana jednostka z własną ścieżką — zaliczona.
2. **Warunek opcji**, od której zaczyna się gałąź (`"condition"` w opcji kroku "choice").
3. **Bramka**: krok "condition", którego jedno wyjście opuszcza linię.

Żeby odcinek otwierał się dopiero po pewnej wiedzy, postaw tam warunek "knowness" (na temat z `"band": "known"` znaczy: temat zdobyty; na pojedyncze karty — że te karty są umiane):

```json
{"id": "ch2", "type": "choice", "config": {"options": [
  {"label": "Do warsztatów"},
  {"label": "Do studentów", "condition": {"type": "knowness", "of": "@kurs/temat/comollo", "band": "known"}},
  {"label": "Z Dominikiem Savio"}]}}
```

- **Bramy**: gałąź z własnym warunkiem nosi na początku **małą kłódkę z nazwą wymaganej wieży**; przy „Wymaga” z kilkoma wieżami linia zaczyna się **węzłem bramy**. Tory od wymaganych wież do bramy (i do zamkniętej wieży) mapa pokazuje, gdy wybrany cel prowadzi przez tę bramę — w zwykłym widoku ich nie ma.
- **Wieża stoi na krążkach**: jeden krążek (zawsze tej samej wysokości) na każdą wieżę, którą trzeba zdobyć wcześniej — także pośrednio, każdą raz; na dole to, co przychodzi najpierw, na górze wymaganie bezpośrednie. Zdobyta wieża znika z krążków wszystkich wież, które jej wymagają; wieża bez krążków jest gotowa do zdobycia. Z bliska krążki to paski z nazwami ich wież; kliknięcie krążka płynnie przenosi do jego wieży (z drogą powrotną).
- Panel i dymek **zamkniętej wieży** wymieniają każdą brakującą wieżę, także pośrednią, z jej stanem (otwarta, zamknięta, zdobyta).
- Panel biletu pokazuje przy każdej brakującej karcie jej **źródło**: odcinek, który ją wprowadza (otwarty teraz albo czego sam wymaga), albo „bez slajdu”.
- **Nieznany typ warunku** bilet traktuje jako niespełniony („nieznany typ”) i zgłasza autorom; sam przebieg działa dalej jak dotąd.

## 5a. Pomoc po złej odpowiedzi to nie linia (2026-11-20)

Przebieg adaptacyjny (guide-stories §8g: "onWrong", "retry", "wrong:<znacznik>", "partial", "rightOnRetry", kroki z `"remedial": true`) nie rysuje nowych torów ani rozwidleń: pomoc to **mała przerywana pętla przy wieży pytania**, a panel wieży mówi „N kroków pomocy po złych odpowiedziach (nie liczą się)”. Kroki pomocy nie robią przystanków, nie wprowadzają kart i nie liczą się do postępu ani do liczników dróg. Kroki "condition" z warunkami na odpowiedzi przejścia (`"session"`, `"lastAnswer"`, `"streak"`) — tak jak "set" — są niewidoczne: nie są bramkami ani biletami (rozstrzygają się dopiero w drodze). Slajdy pomocy łącz z tematem pytania, żeby pętla stała przy właściwej wieży. Kroki z `"use": "lesson"` i przewidywania (`"predict": true`) nie są krokami linii ucznia (guide-stories §8h).

## 5b. Tagi: sieć tematów do filtrowania mapy (2026-11-22)

Duży świat uczący się ogląda **po kawałku**: w soczewce „Etap” wybiera tag, mapa wyróżnia wieże pod nim, pozostałe blakną, ale zostają widoczne (wyspa i położenia te same). Tagi wybierają autorzy.

- **Jak:** pole odwołania z `"tag": "up"` — to, na co wskazuje, to tagi wpisu. Tag to dowolny wpis, zwykle rodzaju „Tag”; jego pola tagu wskazują tagi **nadrzędne** (sieć z poziomami; podtag może mieć **kilku** rodziców).
- **Wieża** nosi tagi swojego wpisu i tagi swojego bloku (`"part": "up"`).
- **Tag nadrzędny pokazuje wszystkie wieże pod sobą** (wszystkie poziomy); uczący się zawęża podtagiem; przy tagu: zdobyte / wszystkie.
- **Bez kół** (tag nie leży nad samym sobą) — import ostrzega, aplikacja tnie koło.
- **Najpierw przeczytaj tagi świata:** `get_knowledge_setup`, sekcja `"tags"` (`ref, name, parents, level, towers, towersBelow`) — używaj istniejących.
- To nie **znaczniki błędów** pytania (pole `"tags"`, guide-stories §8g).

**Ogromny świat w częściach (2026-12-10).** Tag zawęża tylko rysunek; ładuje się wtedy cały świat. Świat z więcej niż ~400 wieżami albo 20 000 elementów dzieli się na **części** (`"part": "<name>"` w nagłówku pliku, jeden plik na część z `"wholeWorld": true`; wspólne rzeczy — rodzaje, widoki z widokiem mapy, wpisy tagów, ustawienia… — w jednym pliku bez `"part"` i bez `"wholeWorld"`, importowanym najpierw; szczegóły: guide-good-world §1.8 i format `knowledge-base`). Świat z co najmniej 2 częściami i 400 wieżami (albo 5000 wpisami) najpierw pyta uczącego się, które części załadować; wieże innych części, których wybrane wymagają, są szare poza przerywanymi obrysami załadowanych części, a linie do niezaładowanych części kończą się na granicy.

```json
{"kinds": [
  {"ref": "@k/tag", "name": "Tag", "label": "{name}", "fields": [{"key": "name", "label": "Nazwa", "type": "line"}, {"key": "nad", "label": "Należy do", "type": "ref", "multi": true, "tag": "up", "to": ["@k/tag"]}]},
  {"ref": "@k/temat", "name": "Temat", "label": "{name}", "fields": [{"key": "name", "label": "Nazwa", "type": "line"}, {"key": "tagi", "label": "Tagi", "type": "ref", "multi": true, "tag": "up", "to": ["@k/tag"]}]}
 ],
 "entities": [
  {"ref": "@tag/mechanika", "kinds": ["@k/tag"], "data": {"name": "Mechanika"}},
  {"ref": "@tag/energia", "kinds": ["@k/tag"], "data": {"name": "Energia"}},
  {"ref": "@tag/energia-mechaniczna", "kinds": ["@k/tag"], "data": {"name": "Energia mechaniczna", "nad": ["@tag/mechanika", "@tag/energia"]}},
  {"ref": "@temat/hustawka", "kinds": ["@k/temat"], "data": {"name": "Huśtawka", "tagi": ["@tag/energia-mechaniczna"]}}
 ]}
```

## 5c. Warstwy: opowieści i laboratoria (2026-12-11, zmiana 2026-12-26)

Warstwy (przewodnik **guide-layers**, format „knowledge-base”, część „Warstwy”) chodzą przez te same wieże i **nie zmieniają ich położenia ani wymagań**:

- **Wiedzę trzymają tylko wieże.** Opowieść (odcinek) stoi na mapie jako postać i trasa, laboratorium (arkusz) jako dom; żadne z nich nie jest wieżą ani wymaganiem wieży. Linie rysują tylko ścieżki do wież. Okienko wieży wymienia opowieści i laboratoria, które ją linkują ("towers", "links" segmentów i znaczników, "towers"/"groups" zadań).
- **Pytania związane** ("scope": "narrative" | "worksheet") nie są kropkami na torach i nigdy nie padają na ścieżce, w powtórce ani na arenie. Ich odpowiedzi liczą się jednak dla swojej grupy — odpowiedź w opowieści albo w laboratorium może więc pomóc zdobyć wieżę i ją utrzymać.
- **Jednostka opowieści zostaje linią.** Przy przenoszeniu świata („Jednostka opowieści”, „Część opowieści”, „Linia (opowieść)”) przebiegi i ich jednostki zostają; odcinek dochodzi obok i wskazuje te same slajdy. Linia nie znika z mapy, bo powstał odcinek.
- **Opowieść mówi, co zakłada i co wprowadza** ("needs", "introduces"; guide-layers §4): wieże wprowadzane świecą na trasie, a okienko wieży wymienia opowieści, które ją wyjaśniają, wspominają albo zakładają. `"needs": []` = dla każdego od razu.
- **Osoba opowieści najpierw pyta** (2026-12-24): gdy czegoś z "needs" brakuje, osoba ma małą kłódkę i sama zadaje tylko brakujące pytania; co uczeń niedawno odpowiedział dobrze gdziekolwiek, pomija. Zła odpowiedź nie ma skutków. Bez braków od razu ma dymek. "needs" może wymieniać **wieże i pojedyncze pytania** (`"@pytanie"` = dokładnie to pytanie; wieża bez wymienionych pytań = jej najwyżej trzy najszersze pytania). Nieobowiązkowe `"before"` (co mówi przy kłódce) i `"welcome"` (co mówi potem) — jedno albo dwa zdania, najwyżej ok. 240 znaków. Szczegóły: guide-stories §12, guide-layers §4.
- **Po opowieści uczeń wybiera** (automatycznie): wszystkie pytania z opowieści, tylko błędne i jeszcze niezadane, albo żadne. Odpowiedzi liczą się dla grup pytań jak każde inne; samo obejrzenie opowieści nie zdobywa wieży.
- **Lekcja to opowieść grana z nauczycielem** (guide-good-world §1.7): odcinek z przebiegiem `"use": "lesson"` — widzi go tylko nauczyciel w trybie „Prowadzę” i klasa, która za nim podąża; bez "use" ta sama opowieść gra się w pojedynkę i razem. Dawne zajęcia ("classSessions": lista punktów po kolei) są nadal czytane i stoją na mapie jak trasa odcinka, ale już się ich nie buduje.

## 5d. Wyspa z regionami i wskazówki mapy (2026-12-17, opcjonalnie)

**Grafika mapy (2026-12-18)**: uczeń wybiera na swoim urządzeniu (☰ → Grafika) pełną (prawdziwy model 3D) albo uproszczoną (mapa 2D); obie znaczą to samo — pokazują te same miejsca, wysokości, kolory i nazwy — import, format i dane się nie zmieniają, nic tu nie trzeba ustawiać.

Mapa to jedna wyspa: regiony (zagnieżdżone) jak kraje, w nich wieże ułożone według wymagań, z udziałem opanowanych wież i dwiema możliwościami w okienku regionu: poznawaj (ścieżkami, od podstaw) albo zmierz się (arena, §12a). Położenie wynika **tylko z wymagań**. Region: najpierw wskazówka świata, potem część świata ("part"), potem dział najwyższego poziomu ("part": "up"), na końcu propozycja z wymagań. Nazwa wieży na mapie: całe słowa do ok. 14 znaków. Świat może to podpowiedzieć w ustawieniach (bez tego wszystko działa):

```json
{"settings": {"mapHints": {
  "regions": [{"name": "Budowa atomu", "question": "Skąd wiemy, co jest w środku atomu?", "towers": ["@atom", "@elektron"], "areas": ["@dzial-atom"]}],
  "short": [{"of": "@wlasciwosci-substancji", "name": "Właściwości"}],
  "at": [{"of": "@arkusz-ph", "tower": "@kwasy"}]
}}}
```

- **"regions"** — region wprost: wieże ("towers") i/lub działy ("areas" — wszystkie części bloku, także zagnieżdżonych); kolejność listy = wskazówka kolejności (wcześniejszy bliżej Startu, gdy nie rozstrzygają wymagania). Region to tematyczna grupa wież, zbudowana jako łańcuch albo jako zbiór ("build", niżej). Wieża może wymagać wież z wcześniejszych i z późniejszych regionów, a regiony mogą się wymagać nawzajem — żadne sprawdzenie tego nie zgłasza (koło wymagań samych wież — jak w §2); z wymagań „Sprawdzenie mapy” ocenia tylko to, jak region jest zbudowany (§11.4).
- **"name" i "question" (2026-12-24): tytuł i podtytuł — daj oba każdemu regionowi** (guide-good-world §1.8). "name" to krótki tytuł, jedno do trzech słów (np. "Sól i woda"), nie pytanie; "question" stoi pod nim jako podtytuł: w każdym wpisie "regions" (na każdym poziomie) jedno pytanie, na które region odpowiada (do 200 znaków, np. "Dlaczego sól rozpuszcza się w wodzie?"). Import zastępuje "mapHints" w całości: wpisz znowu wszystkie regiony i pozostałe klucze. Region to rozdział: pytanie → wieże → laboratorium → odpowiedź; pytanie stoi w okienku nad regionem i w Księdze podróży. Bez niego aplikacja bierze pytanie pierwszej opowieści regionu ("stories[].question"), a bez tego — nic (nigdy nie wymyśla). Za długie albo nie-tekst: ostrzeżenie importu.
- **"build" i "base" (2026-12-26): jak region jest zbudowany** — zdecyduj to dla każdego regionu, zanim zaplanujesz wieże (guide-good-world §1.8c):
  - `"build": "chain"` — **łańcuch**: każda wieża potrzebuje poprzedniej, bez niej nie da się jej zrozumieć (dowód, wyprowadzenie, umiejętność krok po kroku).
  - `"build": "set"` — **zbiór**: wieże stoją obok siebie na wspólnej podstawie i nie potrzebują siebie nawzajem (sceny jednej części powieści po jej przeglądzie, osoby i motywy dzieła, wydarzenia okresu). W większości materiałów to lepsza budowa. `"base": ["@wieża", …]` — na czym zbiór stoi, zwykle jedna wieża przeglądowa; może leżeć w regionie albo poza nim. Bez "base" podstawą jest wieża, której większość wież wymaga bezpośrednio. "base" liczy się tylko przy `"build": "set"`.
  - **Kolejność źródła nie jest wymaganiem:** w zbiorze zostaje jako kolejność listy "towers".
  - **Co robi zapisany zbiór:** podstawa stoi u wejścia do regionu (gdy leży poza nim, wachlarz otwiera się w jej stronę), pozostałe wieże za nią jak wachlarz, w kolejności listy; „Poznawaj” i następny krok biorą najpierw podstawę (gdy nie jest znana), potem wieże w kolejności listy, a uczeń może wybrać każdą otwartą. Zbiór powyżej 20 wież aplikacja dzieli wzdłuż listy. Łańcuch wygląda i uczy jak dotąd; to, co jest znane, zdobyte albo opanowane, liczy się w obu tak samo.
  - **Bez "build"** aplikacja rozpoznaje budowę sama, po kolei: dość wymagań w środku (0,2 na wieżę) = łańcuch; inaczej co najmniej 80 % wież z jednym wspólnym **bezpośrednim** wymaganiem = zbiór na tej wieży; inaczej łańcuch. Rozpoznany zbiór zmienia tylko ostrzeżenia, nie mapę ani kolejność nauki, a region, który ma swój przegląd w środku, liczy się jako łańcuch, dopóki nie napisze „set”. Dlatego pisz "build" przy każdym regionie. Inna wartość to ostrzeżenie importu.

Łańcuch:

```json
{"settings": {"mapHints": {"regions": [
  {"name": "Sole", "question": "Dlaczego sól rozpuszcza się w wodzie?", "build": "chain",
   "towers": ["@jony", "@budowa-soli", "@rozpuszczanie-soli", "@stracanie-osadu"]}
]}}}
```

Zbiór — sceny jednej części powieści, podstawą jest jej przegląd; każda scena wymaga tylko przeglądu:

```json
{"settings": {"mapHints": {"regions": [
  {"name": "Dżuma, część I", "question": "Dlaczego miasto tak późno uznaje, że to dżuma?", "build": "set", "base": ["@czesc1-przeglad"],
   "towers": ["@czesc1-przeglad", "@szczury", "@smierc-dozorcy", "@narada-lekarzy", "@zamkniecie-bram"]}
]}}}
```

- **Regiony w regionach (2026-12-18)**: wpis w "regions" może mieć własne "regions" (do 4 poziomów). Wieża (i dział) należy do **najgłębszego** regionu, który ją wymienia; wieże wymienione tylko wyżej tworzą własną część o nazwie rodzica. Każdy poziom ma 3–8 części, wieże stoją dopiero tam, gdzie poziom ma ok. 8–15 wież. Bez wskazówek widok bierze hierarchię świata: części ("part"), a także działy rodzaju ze `"structure": "up"` (np. „Dziedzina” → „Poddziedzina”); podział z wymagań tylko na końcu, gdy część ma ponad 20 wież. Nieznane klucze na każdym poziomie są ostrzeżeniem importu.

```json
{"settings": {"mapHints": {"regions": [
  {"name": "Chemia nieorganiczna", "areas": ["@dziedzina-nieorganiczna"], "regions": [
    {"name": "Związki nieorganiczne", "towers": ["@tlenki", "@kwasy", "@zasady", "@sole"]},
    {"name": "Reakcje", "areas": ["@dzial-reakcje"]}
  ]},
  {"name": "Chemia organiczna", "areas": ["@dziedzina-organiczna"]}
]}}}
```

- **"short"** — krótka nazwa wieży na mapie (do 24 znaków), gdy całe słowa nie wystarczą („Właściwości substancji” → „Właściwości…”).
- **"at"** — gdzie stoi na mapie laboratorium (arkusz) albo opowieść (odcinek; także dawne zajęcia): przy tej wieży (`{"of": "@dokument", "tower": "@wieża"}`). Bez tego: odcinek przy swoim początku, dawne zajęcia w środku swoich wież, laboratorium tam, gdzie stałaby wieża o tych samych wymaganiach (§11.2).
- **"hub" w regionie (2026-12-19)** — centrum regionu: miejsce (nie wieża — bez wymagań, nigdy zdobyte) na polanie w środku jego terenu, wieże stoją wokół. `{"name": "Sole", "towers": […], "hub": {"intro": "@przebieg-lub-slajdy", "things": ["@odcinek"]}}` — "things": opowieści (odcinki) stojące w centrum (to "at" hurtem, z centrum jako miejscem; od 2026-12-23 laboratorium nigdy nie stoi w centrum — wymienione tu stoi jak wieża, §11.2, a import ostrzega i mówi, gdzie stoi: `hubLab`, §11.4); "intro": przebieg wprowadzający w region. Rzecz wymieniona w dwóch centrach stoi w pierwszym (ostrzeżenie). Bez "hub" każda rzecz idzie do centrum sama: odcinek do regionu, w którym leży ponad połowa wież, których uczy, inaczej do najniższego regionu obejmującego wszystkie (centrum grupy), inaczej do Startu (centrum świata); "at" wciąż stawia rzecz przy wieży, a "start" odcinka decyduje o jego centrum ("edge" = Start). Każdy poziom ma swoje centrum; nazwa i postęp regionu stoją przy nim.
- **"look"** (obok "regions") — `"station"`: abstrakcyjny wygląd stacji badawczej; bez klucza zostaje krajobraz. Centra i polany powstają tylko w świecie, który wymienia "hub" albo "look" — świat bez nich wygląda dokładnie jak dotąd.

Opowieści jako trasy (stories: pytanie prowadzące, kolor, początek, role wież required / refreshed / taught / story), laboratoria (labs: ruina odbudowywana w etapach, miejsce i wysokość z wymagań, potrzebne i używane wieże, metoda, reguła otwarcia), „Sprawdzenie mapy” i **kompletny przykładowy świat**: §11 na końcu tego przewodnika.

## 6. Karty bez slajdu

Karta jest wprowadzona, gdy na ścieżce **pada po slajdzie, który ją wyjaśnia** — jako krok "question" albo przez swoje `"explain"` wskazujące slajd, który jest pokazany. Karta, której nie wprowadza żadna ścieżka, jest uczona **bezpośrednio** („Ucz się bezpośrednio”) — ale tylko taka: gdzie ścieżka istnieje, droga prowadzi przez nią. Miejsce bez żadnej linii stoi wolno.

Uwaga dla autorów `map.cardsWithoutSlide` (od 2026-12-11): grupę pytań uczą slajdy jednostki jej wieży jako całość — nie trzeba slajdu, który odpowiada na każde pytanie wprost. Zgłaszana jest tylko wieża, w której żaden slajd jej jednostki nie stoi przed pytaniami jakiejś grupy (pytanie bez grupy to grupa z jednego); reszta to jedna linia informacyjna dla całego świata. Podobnie `map.lineStartsMid`: tylko początek w środku na głównej drodze (kroki pomocy się nie liczą), reszta zbiorczo.

## 7. Bez położeń, kolorów i wysokości w imporcie

Nie zapisuj w imporcie współrzędnych, kolorów ani wysokości. Położenie liczy aplikacja ze struktury (zawsze tak samo dla tych samych danych); przeglądarka osoby, która pisze w bazie, zapisuje je sama w dokumencie "worldmap" po każdej zmianie (oraz po „Ułóż mapę od nowa”) — nowe miejsca dochodzą, stare się nie przesuwają. Dokument "worldmap" nie wchodzi do eksportu kursu.

## 8. Poziomy: zdobywanie miejsc (ustawienie bazy)

```json
{"settings": {"levelsSetup": {"levels": 2, "rules": [
  {"pct": 75, "attempts": "any"},
  {"pct": 90, "attempts": "one"}], "knownShare": 1, "openAt": 1}}}
```

- **Zalecane (guide-good-world §1.3)**, każda nowa baza zaczyna od tego. Inne ustawienie (np. 3 poziomy 75/85/95) zostaje, dopóki właściciel nie zdecyduje; zmianę (3 → 2) objaśnia podgląd importu — nic, co dają nowe reguły, nie przepada.
- **Bez ustawienia — 0 poziomów**: nic się nie zmienia, miejsce jest osiągnięte, gdy jego karty są umiane ("knownShare" — jaka część, domyślnie wszystkie). Wysokość samej wieży (nad krążkami) liczy wtedy jej karty jeszcze nieumiane, a nie wszystkie karty: wieża maleje z każdą umianą kartą.
- **1–5 poziomów** (nowy świat: zawsze 2): poziom na próg — `"pct"` mówi, ile procent grup pytań wieży musi być znanych w jednej chwili, `"attempts"`, co się liczy ("any" — w ogóle dobrze, "one" — po jednej poprawce, "first" — za pierwszym razem). Do poziomu, od którego wieża jest zdobyta ("openAt"), "attempts" nie ma znaczenia — liczy się tylko, ile grup jest znanych naraz; działa na poziomach powyżej. Grupa jest **znana od 10 % znajomości** (§12). Wieżę zdobywa się na arenie albo sama staje się zdobyta, gdy gdziekolwiek indziej — w powtórce, opowieści, laboratorium, na ścieżce innej wieży — dość grup jest znanych naraz; odpowiedzi na jej **własnej** ścieżce jej nie zdobywają. **Wszystko dobrze za pierwszym razem** daje wyróżnienie „Mistrzowsko”.
- **"openAt" — od którego poziomu wieża jest zdobyta i otwierają się jej ścieżki** (ustawienie autora; uczący się go nie zmieniają): `1`…(liczba poziomów − 1) = **od tego poziomu** (zalecane `1` przy 2 poziomach: wieża jest zdobyta od 75 %, drugi poziom to wyższy wynik); pominięte albo wartość równa liczbie poziomów lub większa = dopiero od **ostatniego** poziomu; `0` = ścieżki otwarte **od razu**, bez zdobywania (zdobyta jest wieża od poziomu 1). Przy 0 poziomów ma sens tylko `0`. Ścieżki wychodzące z „Startu” są zawsze otwarte. **Ten sam próg obowiązuje wieże, które jej wymagają**: wieża zdobyta (albo otwarta od razu przez `0`) nie jest już krążkiem pod nimi, nie blokuje ich przebiegu ani bram i droga nie wraca, by ją dokończyć.
- **Na arenę wolno wejść zawsze.** Okienko wieży daje po kolei: „Naucz mnie” (jej ścieżka; najbardziej widoczne), „Zdobądź kaskadowo” (arena, §12a: wieża razem z jej jeszcze niezdobytym fundamentem) i na końcu „Zdobądź — tylko ta wieża”.
- "pillarWidth" (0,4–1) to domyślna szerokość filarów; uczący się zmienia ją i poziomy dla siebie („Moje ustawienia”), chyba że `"locked": true`.

- **Dawne sprawdzenie, ile uczeń już umie** (krok `"explore"`) — nadal czytane, już nie budowane (2026-12-26): aplikacja go nie proponuje i przechodzi przez taki krok od razu. Wieże kiedyś nim zaliczone zostają zaliczone. Zamiast niego jest arena w każdym rozmiarze.

## 9. Jak aplikacja używa tych danych

Widok `"style": "world"` rysuje jedną mapę — wyspę: regiony (zagnieżdżone, §5d), a w nich wieże w kolorze tematu na krążkach brakujących wymagań; na każdej wieży jej Strażnik wiedzy, na zdobytych także koło wiedzy (§12a); opowieści jako postacie z trasami przez wieże (§11), laboratoria jako domy, dom „Start”. Grafika pełna to model 3D (prawdziwa wyspa), uproszczona — ta sama mapa 2D z góry (☰ → Grafika). Kliknięcie wieży pokazuje drogę do niej (reszta szarzeje). Panele: wieża (poziom, brakujące wieże, kolejność zdobywania, źródła kart, odcinki i arkusze), odcinek (bilet), laboratorium („otwarte” albo „zamknięte”, co pomoże, „Wejdź”, podejście do budynku, metoda, wieże potrzebne i używane; §9.1), region (jego pytanie, udział, następny krok, „poznawaj” i „zmierz się”, §12a). „Prowadź mnie tutaj” (w tej sesji) prowadzi **łańcuchem**: do pierwszej brakującej wieży, potem do następnej (w porządku wymagań), na końcu do celu. Autorzy (kto pisze w bazie) mają w menu ☰ „Sprawdzenie mapy (dla autorów)” z listą uwag do danych. Przez MCP (`get_knowledge_setup`, sekcja "landscapes") widok mapy świata ma postać `{"style": "world", "places": [[x, y, "@temat", "@blok" | null], …], "home": [x, y], "lines": [{"flow", "name", "stops", "deepening", "branches"}], "stations"}` — współrzędne w jednostkach ziemi (promień filaru 28), do wglądu, nie do importu.

### 9.1. Wejście: jedna scena (2026-12-23)

Ekran świata otwiera mapę od razu na **jednej scenie** (bez pytania o pełny ekran); mapa w module strony zostaje częścią strony i przechodzi na scenę przyciskiem ⛶, a w bardzo małym module (poniżej 300 × 260 px) jest spokojnym obrazkiem z „Wejdź”. Mapa jest miejscem, a wszystko, w co się z niej wchodzi — zdobywanie wieży, powtórka, ścieżka, laboratorium, opowieść, lekcja — to miejsce nad nią; pomoc z wnętrza (droga do wieży) to miejsce jeszcze wyżej. Autor nic do tego nie pisze; poniżej, co widzi uczeń i co z danych o tym decyduje.

- **Jeden nagłówek:** ‹, nazwa, gdzie miejsce leży („Laboratorium · …”) i pełny ekran przeglądarki; w środku miejsca nie ma drugiego. ‹, Esc i „Wstecz” przeglądarki to jeden krok: najpierw zamykają otwarty panel, potem miejsce (wraca się do tego pod nim); dopiero z mapy wychodzi się ze świata (z ekranu świata do Nauki bazy).
- **Dok** — rząd pod miejscami na to, co idzie z uczniem: jak daleko jest (postęp), dźwięk opowieści i kalkulator, gdy pole na liczbę go daje (guide-kits 13.8). Miejsca kurczą się nad nim, nic nie jest zasłonięte. Na ekranie pytania areny kalkulator staje w miejscu sceny (pionowo u góry, poziomo po lewej), jego klawisze piszą wprost w pole pytania, a po zamknięciu scena wraca; każde nowe pytanie zaczyna się pustym kalkulatorem.
- **Laboratorium:** panel budynku mówi, co pomoże (do trzech niezdobytych wież z "needs") — **wejść można zawsze** — i ma jedno ustawienie tego urządzenia, „Podejście do budynku”: włączone (domyślnie) — kamera spokojnie podchodzi do budynku, a stół roboczy wyrasta z miejsca, w którym budynek stanął; wyłączone — tylko miękka zmiana obrazu. Przy ograniczonym ruchu zawsze miękka zmiana, przy wyłączonym — żadna. Arkusz na stole roboczym wypełnia całe miejsce (guide-workspaces 18). Przy wyjściu stół kurczy się z powrotem w budynek, a kamera wraca dokładnie tam, gdzie stała przed podejściem; nowy etap budynek bierze na oczach ucznia (§12).
- **Opowieść dzieje się na mapie.** Jej postać stoi na mapie; dotknięta — kamera schodzi do niej, a opowieść z niej wyrasta. **Każda scena stoi przy pierwszej wieży albo laboratorium, które nazywa jej krok**: "links" kroku albo "about" slajdu, który krok pokazuje (arkusz w "links": {"towers": ["@…/ark/…"]} stawia scenę w laboratorium); krok, który nic nie nazywa, stoi tam, gdzie poprzedni. Między dwoma miejscami scena chowa się w postać, mapa pokazuje, co zmieniła odpowiedź (światło wieży), postać idzie z kamerą do następnego miejsca, a następna scena z niego wyrasta; dotknięcie kończy przejście od razu (ograniczony ruch: miękkie zmiany i cięcie; wyłączony: cięcie). Do laboratorium schodzi z drogi pod same drzwi. Po wyjściu czeka tam, gdzie opowieść ją zostawiła; opowieść, która kończy się w laboratorium, otwiera jego panel.
- **Ścieżka** jedzie po swojej drodze: kamera sunie wzdłuż niej, ścieżka z niej wyrasta; na końcu stoi się przy jej wieży.
- **Powtórka to jedna runda na arenie.** „Powtórka” stoi w domu „Start” obok „Ucz się” i „Słuchaj”, gdy cokolwiek jest do powtórki. Wszyscy Strażnicy, którzy coś mają, stoją razem i pytają — tylko o to, co jest do powtórki — w losowej kolejności, nigdy ten sam dwa razy z rzędu, póki inny ma jeszcze pytanie. Jedna runda ma najwyżej 24 pytania; gdy jest ich więcej, najpierw te najsłabiej znane. Kolory na mapie zmieniają się po rundzie.
- **Konkurs na żywo** tylko miękko zmienia obraz, nigdy nie leci — tam liczy się czas.
- **Bez strony „ukończone”:** co poszło źle, czyta się przy jego wieży; następne proponuje sama rzecz (karta drogi, postać, budynek).
- **Pomoc ze stołu:** w świecie pomoc zadania prowadzi też do wieży jego pytań (jej ścieżka wyjaśniająca, inaczej jej pytania) — jako miejsce nad stołem; ‹ wraca do stołu dokładnie takiego, jak był (guide-workspaces 18.4).
- **Adresy:** `…/swiat/wieza/<id>` (także `laboratorium`, `opowiesc`, `droga`; stare adresy `lekcja` działają dalej) otwiera tę rzecz od razu — wieżę i drogę pokazuje na mapie, w resztę wchodzi; z `/mapa` na końcu tylko pokazuje, gdzie leży.

### 9.2. Jak się korzysta z mapy (2026-12-24)

Autor nic do tego nie pisze poza "question" (§5d); to opis tego, co widzi uczeń.

- **Okienko nad rzeczą.** Dotknięcie rzeczy otwiera jedno małe okienko tuż nad nią (nazwa, jedna linijka, najwyżej trzy przyciski): świat — nad Startem (Zacznij/Dalej · Coś innego · Przewodnik); region — nad jego środkiem (pytanie albo następny brakujący krok · poznawaj · zmierz się · Więcej); wieża — nad jej szczytem (stan · do dwóch działań · Więcej); laboratorium — nad dachem (etap n z 10 albo co pomoże · Wejdź); postać — nad głową, także gdy idzie (jej pytanie · Słuchaj); ścieżka — nad jej środkiem (dokąd i jak długo · Idź). Jedno dotknięcie, nigdy dwa; to samo dotknięcie, Esc, Wstecz albo morze zamyka. „Więcej” to cała strona z jedną drogą z powrotem.
- **Poziomy.** Dotknięcie regionu wchodzi do niego; morze albo Wstecz — poziom wyżej. Przybliżanie i oddalanie też zmienia poziom (gdy region wypełnia ok. 60 % ekranu — do środka, poniżej ok. 40 % — wyżej), ale dopiero, gdy obraz stoi; kamera sama nigdy się nie oddala.
- **Drogi i granice.** Droga nieprzebyta jest udeptana (brązowa), przebyta — brukowana (kamień); wybrana — szersza, z jasnym brzegiem. Drogi można dotknąć dopiero przy wybranej wieży (tylko jej drogi). Granice regionów to jedna wyraźna linia, nigdy w kolorze dróg.
- **Region to rozdział:** pytanie (pierwsza część jego opowieści) → wieże → laboratorium (etap 10) → odpowiedź (ostatnia część opowieści); brakujące kroki się pomija. Ostatnia część opowieści rozdziału czeka, aż wieże i laboratorium regionu są gotowe — to jedyna rzecz, która czeka. Zdobyty rozdział zostaje zdobyty; raz pokazuje się nad nim odpowiedź, warsztat i otwarte drogi. Regiony bez fundamentów są bledsze — nigdy zamknięte.
- **Jeden następny krok:** zadanie od nauczyciela → rzecz zaczęta → raz dziennie to, co ostrzega → następny krok bieżącego rozdziału → wybór 2–3 regionów. Jego okienko otwiera się przy wejściu, rzecz świeci i ma strzałkę. Kółko w lewym górnym rogu pokazuje kroki bieżącego regionu, a dotknięte otwiera Księgę podróży (następny krok, region i jego kroki, drzewo regionów, zdobyte, stopnie, ustawienia mapy).

## 10. Lista kontrolna (to samo, co lista dla autorów)

- [ ] Każdy temat ma swoje pytania ("about" = ten temat), każde z `"time"` i `"difficulty"`; wieża zajmuje ok. 4–6 minut; żadne pytanie nie jest o jednostce opowieści.
- [ ] Każdy region ma krótki tytuł ("name") i pytanie jako podtytuł ("question").
- [ ] Wymagania tylko bezpośrednie, bez kół; żadne odwołanie nie prowadzi donikąd.
- [ ] Bloki tylko przez `"part": "up"` (albo `"down"`), nigdy na polu z `"prerequisite"`; każda część w jednym bloku.
- [ ] Każda ścieżka pokazuje swoje miejsca (slajd z tematem albo pytania o tematach) — ścieżka bez rozpoznawalnych miejsc nie jest rysowana. Jedna ścieżka na wieżę, z "use": "self", bez spisu treści na początku i bez powtórki na końcu.
- [ ] Każda opowieść (odcinek) ma "needs" (puste = dla każdego) i "introduces".
- [ ] W "needs" opowieści tylko wieże i pojedyncze pytania; "before" / "welcome" (jeśli są) krótkie i przyjazne.
- [ ] `"covers"` tylko przy pytaniach, których dobra odpowiedź naprawdę zawiera łatwiejsze pytanie (guide-parts §3a) — nigdy z wymagań wież; bez kół.
- [ ] Ścieżka zaczyna się od swojego pierwszego slajdu ("start" przebiegu = pierwszy krok, nie gdzieś w środku); żaden krok nie jest nieosiągalny.
- [ ] Warunki tylko znanych typów ("knowness", "value", "answered", "visited", "flow", "time", "place", "zone", "and", "or", "not", "xor").
- [ ] Wątek, który wymienia swoje części, ma do każdej zagłębienie; jednostka wymaga etapu, a nie wymagań etapu sąsiedniego.
- [ ] „Wymaga” jednostki wskazuje istniejące tematy albo jednostki; "unit" przebiegu istnieje.
- [ ] Miejsca bez linii i karty bez slajdu są zamierzone (uczy się ich bezpośrednio).
- [ ] Opowieści i laboratoria (jeśli są) wskazują istniejące wieże i grupy; ich pytania związane nie stoją w przebiegach wież; linie jednostek opowieści zostały.
- [ ] Obszary kolorów mają sensowne nazwy (obszar nazwany od innego tematu niż jego środek — nazwij go w widoku).
- [ ] Bez współrzędnych, kolorów i wysokości w imporcie.
- [ ] Nic, czego już się nie buduje: krok "explore", "classSessions", "units", "paths", "speaker", "figures.defenders", własne powtórki i szablony (guide-good-world §1.15).
- [ ] Poziomy: 2 zalecane (75 % "any", 90 % "one", "openAt": 1) albo inne z decyzji właściciela.
- [ ] Tagi (jeśli są): pole z `"tag": "up"`; istniejące tagi z `get_knowledge_setup` → "tags" użyte ponownie; bez kół; podtag może mieć kilku rodziców.

## 11. Mapa: trasy, laboratoria, sprawdzenie, przykład (do §5d, 2026-12-18)

Wszystko tu jest opcjonalne i dochodzi w "settings.mapHints" obok "regions", "short" i "at" (§5d); świat bez wskazówek działa jak dotąd, dane ucznia i zdobywanie się nie zmieniają.

### 11.1. Opowieść jako trasa: "stories" (2026-12-18)

Opowieść (odcinek, "episodes") jest w widoku trasą przez wieże — bez wskazówki też: **przystanki** w kolejności segmentów ("links.towers" każdego segmentu, potem "towers" odcinka i jego znaczników), **części** = segmenty, **punkty kontrolne** = "checkpoints" (stoją po ostatnim przystanku segmentu z "after"). Wskazówka dodaje to, czego odcinek sam nie mówi:

```json
"stories": [{"of": "@chem/ep/sowa", "question": "Dlaczego sowa widzi w ciemności?", "colour": "#2e86c1", "start": "edge",
  "required": ["@chem/atom"], "refreshed": ["@chem/mol"], "taught": ["@chem/stezenie"], "story": ["@chem/historia-lampy"]}]
```

- **"of"** — odcinek (wymagane; jeden wpis na trasę, liczy się pierwszy). Dawne zajęcia ("classSessions") są tu nadal przyjmowane.
- **"question"** — pytanie prowadzące trasy (do 200 znaków).
- **"colour"** (także "color") — kolor linii: `"#rgb"` albo `"#rrggbb"`; inna wartość jest ostrzeżeniem i nie ma koloru. To jedyny kolor w imporcie — wybór autora dla trasy; położenia i wysokości nadal liczy aplikacja (§7).
- **"start"** — `"edge"` (trasa wchodzi z brzegu mapy) albo wieża, od której się zaczyna; bez tego — pierwszy przystanek.
- **Role wiedzy wież** (cztery listy wież). **Najpierw liczy się to, co mówi sama opowieść** ("needs" → wymagane, "introduces" → uczone; guide-layers §4) — tych dwóch list nie trzeba tu powtarzać; "required" i "taught" zostają dla starszych światów, "refreshed" i "story" dzielą resztę:
  - **"required"** — potrzebne wcześniej, **nie wyjaśniane** w odcinku. Na trasie widać, których uczniowi brakuje (niezdobytych). Bez "needs" odcinka i bez klucza "required" lista jest **wyliczana**: bezpośrednie wymagania wież "taught" i "refreshed", których odcinek nie linkuje; `"required": []` znaczy „nic”.
  - **"refreshed"** — przypominane krótko **tylko wtedy, gdy uczniowi brakuje tej wieży**.
  - **"taught"** — rdzeń odcinka; jego pytania liczą się dla grup. To **domyślna rola** każdej wieży, którą odcinek linkuje — gdy nie ma "introduces"; gdy jest, pozostałe linkowane wieże są "story".
  - **"story"** — wiedza z opowieści, poboczna; **nigdy nie jest wymaganiem** (wieża "taught"/"refreshed" tego odcinka nie może jej wymagać — ostrzeżenie).
  - Wieża w dwóch listach: liczy się pierwsza w kolejności required › refreshed › taught › story (ostrzeżenie). Wieża z rolą "refreshed"/"taught"/"story", której odcinek nie linkuje, dochodzi jako przystanek po linkowanych. Wieże "required" nie są przystankami (chyba że odcinek je linkuje).
- **Postęp** ucznia (ile części za nim, gdzie jest) widok bierze z jego miejsca w odcinku — nic do zapisania.

### 11.2. Laboratorium: "labs" (2026-12-18)

Arkusz ("worksheets"/"workspaces") stoi na mapie jako laboratorium — ruina, którą uczeń odbudowuje w etapach 0–10 (§12) — bez wskazówki też (potrzebne = wieże ("towers") zadań w fazach `"purpose": "review"`, używane = pozostałe wieże zadań i metod, metoda = nazwy jego "methods"; panel mówi „otwarte”, gdy wszystkie potrzebne są zdobyte). **Wejść można zawsze** (§9.1).

```json
"labs": [{"of": "@chem/ark/miareczkowanie", "needs": ["@chem/kwasy", "@chem/zasady"], "uses": ["@chem/zobojetnianie"],
  "method": "Miareczkowanie", "open": "all"}]
```

- **"of"** — arkusz (wymagane).
- **"needs"** — wieże **potrzebne**: laboratorium na nich buduje (wyznaczają region, miejsce i wysokość), a jego panel wymienia te jeszcze niezdobyte jako to, co pomoże („Najpierw zdobądź: …”) — **wejścia nie zamykają**; **"uses"** — wieże, z których laboratorium **korzysta** (ćwiczy je, nie wymaga).
- **"method"** — metoda albo umiejętność, którą ćwiczy (do 80 znaków).
- **"open"** — kiedy panel, podpowiedź nad budynkiem i opis regionu mówią „otwarte”: `"all"` (domyślnie — wszystkie potrzebne zdobyte), `"any"` (choć jedna), `"always"`, albo liczba n ≥ 1 (co najmniej n potrzebnych); inaczej mówią „zamknięte · brakuje N wież”. **Niczego to nie zamyka: wejść można zawsze** (§9.1). Inna wartość — ostrzeżenie, liczy się "all".
- **Miejsce i wysokość** (2026-12-23): laboratorium ma te same zależności co wieża — wieże potrzebne to jego wymagania — więc stoi i jest podniesione jak wieża o tych samych wymaganiach. **Region:** główny, w którym stoi najwięcej potrzebnych wież (remis: według klucza regionu), a w nim najgłębszy z największą ich liczbą (remis: ten z najwyższą z nich). **Miejsce:** po nich i blisko nich, w tych samych odstępach co wieże (od potrzebnych jak od bezpośredniego wymagania, od pozostałych wież i laboratoriów jak od każdej innej wieży), z drogą od każdej potrzebnej wieży (zarośniętą, póki ta wieża niezdobyta). **Wysokość:** własne pole na wysokości wieży o tych samych wymaganiach — nigdy niżej niż potrzebne wieże; dom ma rozmiar zwykłej wieży. Laboratorium nie jest niczyim wymaganiem: wysokości i kolejność wież się nie zmieniają (wieże obok najwyżej lekko się odsuwają). Używane wieże tylko lekko przyciągają (nie są wymaganiem i nie podnoszą pola); bez potrzebnych stoi jak wieża bez wymagań, w regionie używanych. "at" (§5d) stawia je przy tej wieży, w jej regionie. Bez żadnej wieży i bez "at" nie stoi na mapie (§11.4). Nigdy nie stoi na polanie centrum — jego działka trzyma się od niej tak daleko jak tarcza wieży — także gdy "hub" je wymienia (`hubLab`, §11.4).
- **Co zapisać, żeby stało we właściwym miejscu:** wieże, na których buduje — "towers" zadań w fazach `"purpose": "review"` albo "needs" tutaj (one wyznaczają region, miejsce i wysokość); wieże, z których tylko korzysta — pozostałe "towers" zadań i metod albo "uses"; miejsce tuż przy jednej wieży — "at". Region wynika z tych wież: laboratorium nie wpisuje się do "regions" ani do "hub".

### 11.3. Lekcje

- **Lekcja** to opowieść grana z nauczycielem: na mapie jest odcinkiem jak każdy inny (§11.1), a z `"use": "lesson"` na górze jej przebiegu widzi ją tylko nauczyciel w trybie „Prowadzę”. Dawne zajęcia ("classSessions") są nadal czytane i rysowane tak samo; nowych się nie pisze.

### 11.4. Sprawdzenie mapy

Import ostrzega — a panel autora „Sprawdzenie mapy (dla autorów)” w menu ☰ pokazuje to samo — dlaczego coś się nie pojawi albo stoi inaczej, niż mówi wskazówka. To zawsze ostrzeżenia, nigdy błędy: nic nie blokuje (`check_import`: "warnings"; `get_world_checks` ich nie podaje). Import sprawdza tylko bazę z "mapHints" — cały świat, gdy import przynosi "mapHints", inaczej tylko to, czego dotyka:

- **nieznany odnośnik** w "mapHints" na każdym poziomie, z dokładną ścieżką (np. `mapHints.regions[1].regions[1].towers[4]`) — także odnośnik do złego rodzaju (wieża tam, gdzie ma być odcinek; arkusz w "stories");
- region bez żadnej wieży mapy (nie jest rysowany); ta sama wieża dwa razy na tym samym poziomie (liczy się pierwsza);
- **budowa regionu** ("build", §5d; od 2026-12-26) — jedyne sprawdzenia wymagań regionów; wymagania do wcześniejszych i do późniejszych regionów oraz regiony wymagające się nawzajem są dozwolone i nie są zgłaszane:
  - `regionLoose` — **łańcuch**, którego wieże prawie się nie wymagają (od 5 wież, mniej niż 0,2 wymagania w środku na wieżę); nigdy dla zbioru;
  - `regionNoBase` — zbiór, którego wieże nie mają wspólnego bezpośredniego wymagania, a region nie podaje "base";
  - `regionBaseUnused` — wieże zbioru, które nie stoją na podanej podstawie, ani wprost, ani przez inną wieżę (ostrzeżenie je wymienia);
  - `regionChainByOrder` — pytanie, nie błąd: łańcuch od 8 wież, w którym każda wymaga dokładnie poprzedniej. Czy naprawdę jest potrzebna, czy to tylko kolejność źródła? Jeśli tylko kolejność: niech wieże wymagają przeglądu, a kolejność zostaje na liście;
- **odcinek bez wież** mapy; wieża w dwóch rolach; wieża "story" wymagana przez wieżę "taught"/"refreshed";
- **laboratorium bez miejsca** (nie linkuje żadnej wieży mapy i nie ma "at" — nie stoi na mapie); dawne zajęcia bez wieży;
- ta sama rzecz w centrach dwóch regionów (zostaje w pierwszym); **laboratorium w "hub.things"** (`hubLab`, od 2026-12-23) — przy każdym takim wpisie, z jego ścieżką: laboratorium nie stoi w centrum, ostrzeżenie mówi, gdzie stoi (obok wieży z "at", inaczej wśród wież, których potrzebuje, inaczej tych, z których korzysta, a bez żadnej — że nie ma miejsca; region nazywa tylko, gdy wskazówki dają go jednoznacznie). Laboratorium i tak stoi jak wieża (§11.2) — usuń je z "things"; jego miejsce zmieniają potrzebne wieże albo "at";
- tylko import: wartości, których nie da się odczytać ("build", "base", "colour", "open", "look"; "hub" albo całe "mapHints", które nie są obiektem); nieznane klucze.

### 11.5. Kompletny przykład

Mały świat: 13 wież w dwóch regionach z podregionami, krótkie nazwy, odcinek ze wszystkimi czterema rolami, pytaniem prowadzącym, kolorem i początkiem z brzegu, laboratorium (potrzebne/używane/metoda/reguła, zadania z pytaniami, które sprawdza komputer). Pokazuje mapę, nie treść: wieża dobrego świata zajmuje ok. 4–6 minut, a tu ma jedną grupę pytań. Przechodzi kontrolę importu **bez żadnego ostrzeżenia**:

```json
{
  "format": "recreatio.cogita.course",
  "version": 1,
  "name": "Roztwory — przykład mapy z regionami",
  "kinds": [
    { "ref": "@rx/k/temat", "name": "Temat", "label": "{name}", "fields": [
      { "key": "name", "label": "Nazwa", "type": "line" },
      { "key": "wymaga", "label": "Wymaga", "type": "ref", "multi": true, "prerequisite": "up" },
      { "key": "dzial", "label": "Dział", "type": "ref", "part": "up" }
    ] },
    { "ref": "@rx/k/dzial", "name": "Dział", "label": "{name}", "fields": [{ "key": "name", "label": "Nazwa", "type": "line" }] }
  ],
  "entities": [
    { "ref": "@rx/dzial-materia", "kind": "@rx/k/dzial", "data": { "name": "Budowa materii" } },
    { "ref": "@rx/dzial-roztwory", "kind": "@rx/k/dzial", "data": { "name": "Roztwory" } },

    { "ref": "@rx/atom", "kind": "@rx/k/temat", "data": { "name": "Atom", "dzial": "@rx/dzial-materia" } },
    { "ref": "@rx/elektron", "kind": "@rx/k/temat", "data": { "name": "Elektrony walencyjne", "wymaga": ["@rx/atom"], "dzial": "@rx/dzial-materia" } },
    { "ref": "@rx/wiazanie", "kind": "@rx/k/temat", "data": { "name": "Wiązanie chemiczne", "wymaga": ["@rx/elektron"], "dzial": "@rx/dzial-materia" } },
    { "ref": "@rx/czastka", "kind": "@rx/k/temat", "data": { "name": "Cząstki materii", "dzial": "@rx/dzial-materia" } },
    { "ref": "@rx/mieszanina", "kind": "@rx/k/temat", "data": { "name": "Mieszaniny jednorodne i niejednorodne", "wymaga": ["@rx/czastka"], "dzial": "@rx/dzial-materia" } },
    { "ref": "@rx/stan-skupienia", "kind": "@rx/k/temat", "data": { "name": "Stany skupienia", "wymaga": ["@rx/czastka"], "dzial": "@rx/dzial-materia" } },

    { "ref": "@rx/rozpuszczalnosc", "kind": "@rx/k/temat", "data": { "name": "Rozpuszczalność", "wymaga": ["@rx/mieszanina"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/stezenie", "kind": "@rx/k/temat", "data": { "name": "Stężenie procentowe", "wymaga": ["@rx/rozpuszczalnosc"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/roztwor-nasycony", "kind": "@rx/k/temat", "data": { "name": "Roztwór nasycony i krystalizacja", "wymaga": ["@rx/stezenie", "@rx/rozpuszczalnosc"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/ph", "kind": "@rx/k/temat", "data": { "name": "Odczyn i skala pH", "wymaga": ["@rx/stezenie"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/kwasy", "kind": "@rx/k/temat", "data": { "name": "Kwasy", "wymaga": ["@rx/ph"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/zasady", "kind": "@rx/k/temat", "data": { "name": "Zasady", "wymaga": ["@rx/ph"], "dzial": "@rx/dzial-roztwory" } },
    { "ref": "@rx/zobojetnianie", "kind": "@rx/k/temat", "data": { "name": "Reakcja zobojętniania", "wymaga": ["@rx/kwasy", "@rx/zasady"], "dzial": "@rx/dzial-roztwory" } },

    { "ref": "@rx/q/atom", "kind": "question", "data": { "form": "one", "prompt": "Co tworzy jądro atomu?", "options": ["protony i neutrony", "elektrony"], "correct": [0], "about": ["@rx/atom"] } },
    { "ref": "@rx/q/elektron", "kind": "question", "data": { "form": "number", "calculator": false, "prompt": "Ile elektronów walencyjnych ma tlen?", "answers": ["6"], "about": ["@rx/elektron"] } },
    { "ref": "@rx/q/wiazanie", "kind": "question", "data": { "form": "one", "prompt": "Jakie wiązanie łączy atomy w cząsteczce wody?", "options": ["kowalencyjne spolaryzowane", "jonowe"], "correct": [0], "about": ["@rx/wiazanie"] } },
    { "ref": "@rx/q/czastka", "kind": "question", "data": { "form": "one", "prompt": "Dlaczego zapach rozchodzi się po pokoju?", "options": ["cząstki są w ciągłym ruchu", "powietrze jest lżejsze od zapachu"], "correct": [0], "about": ["@rx/czastka"] } },
    { "ref": "@rx/q/mieszanina", "kind": "question", "data": { "form": "one", "prompt": "Która mieszanina jest jednorodna?", "options": ["sól w wodzie", "piasek w wodzie"], "correct": [0], "about": ["@rx/mieszanina"] } },
    { "ref": "@rx/q/stan", "kind": "question", "data": { "form": "one", "prompt": "Jak nazywa się przejście cieczy w gaz?", "options": ["parowanie", "krzepnięcie"], "correct": [0], "about": ["@rx/stan-skupienia"] } },
    { "ref": "@rx/q/rozpuszczalnosc", "kind": "question", "data": { "form": "one", "prompt": "Od czego najczęściej rośnie rozpuszczalność soli w wodzie?", "options": ["od wyższej temperatury", "od mieszania"], "correct": [0], "about": ["@rx/rozpuszczalnosc"], "group": "rx/rozpuszczalnosc" } },
    { "ref": "@rx/q/stezenie", "kind": "question", "data": { "form": "number", "calculator": true, "prompt": "Ile procent soli ma roztwór z 10 g soli i 90 g wody?", "answers": ["10"], "about": ["@rx/stezenie"], "group": "rx/stezenie" } },
    { "ref": "@rx/q/nasycony", "kind": "question", "data": { "form": "one", "prompt": "Co się dzieje, gdy studzimy roztwór nasycony?", "options": ["wypadają kryształy", "nic"], "correct": [0], "about": ["@rx/roztwor-nasycony"], "group": "rx/nasycony" } },
    { "ref": "@rx/q/rozpuszczalnosc-2", "kind": "question", "data": { "form": "one", "prompt": "Jak zmienia się rozpuszczalność cukru w cieplejszej wodzie?", "options": ["rośnie", "maleje"], "correct": [0], "about": ["@rx/rozpuszczalnosc"], "group": "rx/rozpuszczalnosc" } },
    { "ref": "@rx/q/stezenie-2", "kind": "question", "data": { "form": "number", "calculator": true, "prompt": "Ile procent cukru ma roztwór z 25 g cukru i 75 g wody?", "answers": ["25"], "about": ["@rx/stezenie"], "group": "rx/stezenie" } },
    { "ref": "@rx/q/nasycony-2", "kind": "question", "data": { "form": "one", "prompt": "Co zobaczysz, gdy do roztworu nasyconego dosypiesz soli?", "options": ["sól zostanie na dnie", "sól się rozpuści"], "correct": [0], "about": ["@rx/roztwor-nasycony"], "group": "rx/nasycony" } },
    { "ref": "@rx/q/ph", "kind": "question", "data": { "form": "one", "prompt": "Jaki odczyn ma roztwór o pH 3?", "options": ["kwasowy", "zasadowy"], "correct": [0], "about": ["@rx/ph"] } },
    { "ref": "@rx/q/kwasy", "kind": "question", "data": { "form": "one", "prompt": "Który jon odpowiada za odczyn kwasowy?", "options": ["H⁺", "OH⁻"], "correct": [0], "about": ["@rx/kwasy"] } },
    { "ref": "@rx/q/zasady", "kind": "question", "data": { "form": "one", "prompt": "Który jon odpowiada za odczyn zasadowy?", "options": ["OH⁻", "H⁺"], "correct": [0], "about": ["@rx/zasady"] } },
    { "ref": "@rx/q/zobojetnianie", "kind": "question", "data": { "form": "one", "prompt": "Co powstaje w reakcji kwasu z zasadą?", "options": ["sól i woda", "tylko gaz"], "correct": [0], "about": ["@rx/zobojetnianie"] } },
    { "ref": "@rx/q/lab-stezenie", "kind": "question", "data": { "form": "number", "calculator": true, "prompt": "Wsypujesz 25 g soli do 100 g wody i mieszasz, aż się rozpuści. Ile procent soli ma roztwór?", "answers": ["20"], "about": ["@rx/stezenie"], "group": "rx/stezenie", "scope": "worksheet", "owner": "@rx/ark/nasycony" } },
    { "ref": "@rx/q/lab-krysztaly", "kind": "question", "data": { "form": "number", "calculator": true, "prompt": "W gorącej wodzie rozpuściło się 45 g soli, a po ostudzeniu w roztworze zostało 32 g. Ile gramów kryształów wypadło?", "answers": ["13"], "about": ["@rx/roztwor-nasycony"], "group": "rx/nasycony", "scope": "worksheet", "owner": "@rx/ark/nasycony" } }
  ],
  "episodes": [
    { "ref": "@rx/ep/czajnik", "name": "Kamień w czajniku", "kind": "story", "description": "Skąd biały osad na dnie czajnika?",
      "needs": ["@rx/czastka", "@rx/rozpuszczalnosc"], "introduces": ["@rx/stezenie", "@rx/roztwor-nasycony"],
      "segments": [
        { "id": "s1", "name": "W kuchni", "text": "Woda się gotuje i paruje — a na dnie zostaje biały nalot.", "links": { "towers": ["@rx/stan-skupienia"] } },
        { "id": "s2", "name": "Ile się rozpuści?", "text": "Woda z kranu niesie rozpuszczone sole; im mniej wody, tym większe stężenie.", "links": { "towers": ["@rx/rozpuszczalnosc", "@rx/stezenie"], "groups": ["rx/rozpuszczalnosc", "rx/stezenie"] } },
        { "id": "s3", "name": "Kamień", "text": "Gdy roztwór staje się nasycony, sól wypada jako kamień.", "links": { "towers": ["@rx/roztwor-nasycony"], "groups": ["rx/nasycony"] } }
      ],
      "checkpoints": [
        { "id": "c1", "after": "s2", "name": "Po stężeniu", "groups": ["rx/stezenie"] }
      ] }
  ],
  "worksheets": [
    { "ref": "@rx/ark/nasycony", "name": "Laboratorium: roztwór nasycony", "subject": "chemia", "story": "Przygotowujesz roztwór nasycony i sprawdzasz, ile soli wypadnie po ostudzeniu.",
      "phases": [
        { "id": "p1", "name": "Przypomnienie", "purpose": "review", "tasks": [
          { "id": "t1", "title": "Stężenie", "text": "Przygotuj roztwór i policz jego stężenie.", "towers": ["@rx/stezenie"], "groups": ["rx/stezenie"], "steps": [], "final": "@rx/q/lab-stezenie" }
        ] },
        { "id": "p2", "name": "Doświadczenie", "purpose": "core", "tasks": [
          { "id": "t2", "title": "Krystalizacja", "text": "Ostudź roztwór i zważ kryształy.", "towers": ["@rx/roztwor-nasycony"], "groups": ["rx/nasycony"], "steps": [], "final": "@rx/q/lab-krysztaly" }
        ] }
      ] }
  ],
  "settings": [
    { "mapHints": {
      "regions": [
        { "name": "Budowa materii", "areas": ["@rx/dzial-materia"], "regions": [
          { "name": "Atomy", "towers": ["@rx/atom", "@rx/elektron", "@rx/wiazanie"] },
          { "name": "Substancje", "towers": ["@rx/czastka", "@rx/mieszanina", "@rx/stan-skupienia"] }
        ] },
        { "name": "Roztwory", "areas": ["@rx/dzial-roztwory"], "regions": [
          { "name": "Rozpuszczanie", "towers": ["@rx/rozpuszczalnosc", "@rx/stezenie", "@rx/roztwor-nasycony"] },
          { "name": "Kwasy i zasady", "towers": ["@rx/ph", "@rx/kwasy", "@rx/zasady", "@rx/zobojetnianie"] }
        ] }
      ],
      "short": [
        { "of": "@rx/mieszanina", "name": "Mieszaniny" },
        { "of": "@rx/roztwor-nasycony", "name": "Roztwór nasycony" }
      ],
      "at": [
        { "of": "@rx/ark/nasycony", "tower": "@rx/roztwor-nasycony" }
      ],
      "stories": [
        { "of": "@rx/ep/czajnik", "question": "Skąd się bierze kamień w czajniku?", "colour": "#2e86c1", "start": "edge",
          "required": ["@rx/czastka"],
          "refreshed": ["@rx/rozpuszczalnosc"],
          "taught": ["@rx/stezenie", "@rx/roztwor-nasycony"],
          "story": ["@rx/stan-skupienia"] }
      ],
      "labs": [
        { "of": "@rx/ark/nasycony", "needs": ["@rx/rozpuszczalnosc", "@rx/stezenie"], "uses": ["@rx/roztwor-nasycony"], "method": "Ważenie i krystalizacja", "open": "all" }
      ]
    } }
  ]
}
```

## 12. Model świata: jedna miara, stopnie, laboratoria, pomocnicy (2026-12-26)

Aplikacja liczy wszystko, co uczeń widzi na mapie — zdobyte wieże, ostrzeżenia, udział regionu, stopień, następny krok — z **jednej miary: jak dobrze znana jest każda grupa pytań**. Nic z tego nie jest zapisywane jako wyrok, więc mapa, stopień i następny krok nigdy sobie nie przeczą. Format importu się nie zmienia; poniżej, co model czyta z bazy (angielski opis: `guide-good-world` §1.8a).

- **Jedna miara: znajomość.** Po dobrej odpowiedzi grupa stoi daleko ponad 100 % i opada; każda powtórka sprawia, że opada wolniej. **Od 100 %** jest pewna, **od 10 do 100 %** do powtórki, **poniżej 10 %** już nieznana. Zdobyta wieża **ostrzega**, gdy wszystkie jej grupy są poniżej 30 % albo padłaby w ciągu doby; **pada** dopiero, gdy wszystkie są poniżej 10 % — jedna dobrze znana grupa ją utrzymuje.
- **Co się liczy:** odpowiedzi na arenie (także w przerwanej rundzie), w powtórkach, opowieściach, laboratoriach, pytania wież na lekcji, ścieżki innych wież i pytania zawarte w dobrej odpowiedzi ("covers", §12a). **Nie zdobywają wieży** odpowiedzi na jej **własnej** ścieżce: informacja stała tuż przed pytaniem, więc zapisują tylko ostatni kontakt i przesuwają powtórkę. **Nigdy** nie liczą się głosowania i przewidywania klasy ("use": "lesson", "predict": true).
- **Region:** udział wg nakładu (wysokie wieże ważą więcej) podzielony na nieodkryte / odkryte / opanowane. Wymagania między regionami (do wcześniejszych i do późniejszych, także regiony wymagające się nawzajem) to normalna budowa przedmiotu — nie błąd. Z wymagań sprawdzenie mapy ocenia tylko budowę regionu — łańcuch albo zbiór (§5d, §11.4).
- **Stopnie** (nigdy nie przyznawane, liczone; chwieją się przez `graceDays`, zanim spadną; widać je tylko w Księdze podróży): 1 poniżej pierwszego progu; 2 od niego i gdy wszystkie wieże rdzenia są zaczęte; 3 od drugiego i gdy rdzeń jest zdobyty; 4 od trzeciego i gdy laboratoria regionu są ukończone (bez laboratorium: od trzeciego progu). Rdzeń liczy aplikacja (wieże, na których buduje najwięcej innych); autor dodaje własne przez `ranks.core`. Ustawienia (wszystkie klucze opcjonalne; znane klucze i błędy ze ścieżką pokazuje `check_import`, np. `settings.ranks.thresholds`, `settings.helpers[0].freedBy`):

```json
{"settings": {
  "ranks": {"thresholds": [25, 60, 90],
            "names": {"pl": ["Nowy", "Odkrywca", "Znawca", "Mistrz"]},
            "graceDays": 7, "core": ["@kwasy"]},
  "helpers": [{"name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1"}]
}}
```

  `thresholds` — trzy rosnące udziały (1–100) dla stopni 2–4 (domyślnie 25/60/90); `names` — cztery nazwy na język `en`/`de`/`pl` albo jedna lista czterech dla wszystkich (spokojne słowa, także w świecie o wojnie — bez stopni wojskowych); `graceDays` 0–60 (domyślnie 7); `core` — wieże ("@nazwa"); `helpers[].stories` — odcinki ("@nazwa"), `freedBy` — jeden z nich albo `"any"` (domyślnie pierwszy); `"figures": {"knights": false}` wyłącza małe postacie zdobytych wież (domyślnie są; zwykle pomiń; uczeń może je też wyłączyć w menu mapy). `figures.defenders` jest nadal czytane, nic nie rysuje i już się go nie pisze.
- **Poznawaj albo zmierz się.** Region i wieża dają obie możliwości. *Poznawaj* prowadzi ścieżkami — w regionie przez wszystkie jego otwarte wieże, od podstaw — więc pisz dobre ścieżki. *Zmierz się* to arena (§12a) w wybranym rozmiarze; zastąpiła dawne sprawdzenie, ile uczeń już umie. Słowa są spokojne: na mapie i w tym, co dla niej piszesz ("before", "welcome", pytania regionów, nazwy stopni), nie ma ataku, wroga, bitwy ani klęski.
- **Czas:** na arenie, na ścieżce i w opowieści nie ma zegara, a późna odpowiedź nigdy nie jest zła. Zegar ma tylko konkurs na żywo; tam mnoży go **`"time"` pytania**. Ma ją **każde** pytanie: 1 to zwykłe pytanie, które ktoś, kto widzi je pierwszy raz, rozumie i rozwiązuje w ok. 30 sekund; dłuższe dostaje wielokrotność (45 sekund: 1.5, dwie minuty: 4). Z niej liczy się też wielkość wieży (§1). Uczeń nigdzie nie widzi tych minut — ani na mapie, ani przy wieży, ani przy pytaniu; nie pisz ich więc w nazwach, slajdach ani pytaniach.
- **Trudność i praca:** dwie liczby dziesiętne przy każdym pytaniu, 1 = zwykłe pytanie, zakres 0,2–10: `"difficulty"` — jak trudno *znaleźć* odpowiedź, `"time"` — ile to *pracy*. Dobra odpowiedź jest warta zwykłe punkty × `"difficulty"` × `"time"`: 0.8 dla łatwiejszego od reszty, 1.3–1.5 dla kilku kroków myślenia, pułapki, połączenia dwóch miejsc, 2 i więcej tylko dla kilku najtrudniejszych; długie, ale proste = wyższe samo `"time"`. Większość pytań leży blisko 1, ale obie liczby stoją przy każdym, także gdy wynoszą 1. Zmienia to tylko punkty, nigdy to, co jest znane, ani drogę przez wieże.
- **Laboratorium = arkusz, na mapie ruina, którą uczeń odbudowuje.** Każde laboratorium, w każdym przedmiocie, małe czy duże, to na mapie ten sam dom: 0 ruina (połamane mury, gruz, trawa), 1 uprzątnięte, 2 fundament, 3 rusztowanie, 4 pół murów, 5 mury, 6 otwory, 7 więźba, 8 dach, 9 okna i drzwi, 10 gotowe (światło w oknach, dym, flaga, drzewa); grafika uproszczona (mapa 2D) ma jeden znak w trzech stanach: ruina (0), budowa (1–9), gotowe (10). **Etap przesuwają tylko ukończone zadania tego arkusza** (ukończone tak, jak liczy je sam arkusz, np. przy `"complete": "correct"` dopiero wtedy, gdy każde pytanie jest dobrze): ukończona część zadań **wg ich wagi** (`"weight"` zadania, domyślnie 1 — ta sama waga co w ocenie) w dziesiątych, w dół; pierwsze ukończone zadanie daje co najmniej etap 1, etap 10 dopiero, gdy wszystko zrobione. Wiedza w wieżach, powtórki i zapominanie go nie zmieniają; co zbudowane, zostaje (najwyższy etap jest zapamiętany przy uczniu, na każdym urządzeniu, także gdy arkusz dostanie później więcej zadań). Przy kilku zadaniach jedno daje kilka etapów naraz — mapa buduje je po kolei, gdy uczeń znów na nią patrzy (przy ograniczonym ruchu od razu). **Autor nic do tego nie pisze** — ani wyglądu, ani etapów; więcej zadań to drobniejsze kroki budowy, zadanie o większej wadze to większy krok. Na mapie nie widać nic z treści laboratorium: mówi o nim nazwa. Dla stopnia 4 laboratorium jest ukończone przy etapie 10; liczy się dla najniższego regionu, który obejmuje wszystkie wieże, których potrzebuje, a region z laboratoriami ma stopień 4 dopiero, gdy wszystkie stoją gotowe. **Każde zadanie niech sprawdza komputer:** pytanie z poprawną odpowiedzią (kroki, `final`, wzór; "scope": "worksheet"; "group", gdy ta wiedza należy do świata — wtedy odpowiedź wzmacnia też wieżę) albo praca na stole, którą ocenia sam (`"goal"`, `"check"` albo `"criteria"`; guide-workspaces 18) — zadanie bez jednego i drugiego zgłasza `laboratory.noCheck` (dawniej `fortress.noCheck`; arkusz z `"use"` sprawdza się po rozpisaniu z zestawami świata). Pomoc jest zawsze, a każde zadanie można zrobić jeszcze raz na wyższy poziom (guide-good-world §1.7a). Do laboratorium prowadzi droga od każdej wieży, której potrzebuje; **wejść można zawsze** — podchodząc bliżej, a kto wychodzi, wraca tam, skąd podszedł (§9.1).
- **Pomocnicy:** grupa postaci z `settings.helpers` jest związana z **odcinkami**; uwalnia ją raz `freedBy` (krótka pierwsza historia), potem wędruje po wyspie; postacie mają dymek albo kłódkę jak każda osoba opowieści (§5c). Odcinki muszą łączyć wieże (inaczej `helper.noTowers`).
- **Sprawdzenia autora.** Mapy — ostrzeżenia `check_import` dla bazy z "mapHints" i panel „Sprawdzenie mapy (dla autorów)” (§11.4): `regionLoose`, `regionNoBase`, `regionBaseUnused`, `regionChainByOrder`. Świata — `get_world_checks` i „Kontrola świata” (nic nie blokują): `helper.noTowers`; `laboratory.noCheck`; `mistakeTag.noHelp` (znacznik błędu bez pomocy); `question.noCovers`; `question.untaught` i `question.noPath` (pytanie, którego żadna ścieżka nie uczy). `get_world_checks` nie podaje sprawdzeń mapy.

### 12a. Strażnicy wiedzy, koło wiedzy i arena (2026-12-26)

Na **każdej** wieży stoi jej Strażnik wiedzy; widać go (i sztandar zdobytej wieży), gdy wieże stoją w pełnej wysokości, czyli po wejściu w region wież. Nie jest przeciwnikiem: pilnuje wiedzy, aż przyjdzie ktoś, kto ją ma.

- **Wieża nigdy niezdobyta:** Strażnik jest blady. **Kropki nad głową** to grupy pytań, te same na mapie i na arenie: zielona = znana (od 10 %) albo dobrze odpowiedziana w tej rundzie, czerwona = cała reszta.
- **Zdobyta:** trzyma sztandar, a jego kolor przechodzi płynnie od zielonego przez żółty i pomarańczowy do czerwonego — tak, jak dobrze uczeń jeszcze to zna. Na wieży leży **koło wiedzy**, wykres kołowy wszystkich jej grup: zielone = pewne (od 100 %), pomarańczowe = do powtórki (10–100 %), czerwone = już nieznane (poniżej 10 %).
- **Utracona:** wraca w pełnej czerwieni, wszystkie kropki są znów czerwone.
- **Wybrana wieża:** jej Strażnik stoi na górze, a Strażnicy wież pod nią schodzą się mu pomóc — tylko z wież nigdy niezdobytych albo utraconych. „Zdobądź kaskadowo” mierzy się ze wszystkimi, pojedyncze wyzwanie tylko z tym na górze — nikt do niego nie dołącza, także po złej odpowiedzi.
- **Arena w każdym rozmiarze:** cały świat, region, część regionu, wieża, wieża z fundamentem. Znanych grup nie pyta, także gdy są już do powtórki — arena zdobywa, powtórka powtarza. Dobra odpowiedź zmienia na zielono swoją kropkę i kropki wszystkiego, co zawiera, u każdego Strażnika, który je ma; po złej przychodzi łatwiejsze pytanie (kaskadowo i na większej arenie także z fundamentu, przy jednej wieży tylko z niej samej). Strażnik z samymi zielonymi kropkami przechodzi na stronę ucznia, a wieża jest zdobyta. Co zdobyte, zostaje, także gdy runda została przerwana.

Autor pisze do tego tylko tyle — i warianty grup (2–4, jeden łatwiejszy), żeby druga próba nie była tym samym pytaniem:

- **`"covers"` przy pytaniu** — łatwiejsze pytania, które dobra odpowiedź na nie już zawiera (`"covers": ["@q-ojciec-izaaka"]` przy „Jak Józef jest spokrewniony z Abrahamem?”). Dobra odpowiedź zmienia wtedy na zielono także ich kropki, również u innych Strażników. Bez `"covers"` odpowiedź liczy się tylko dla własnego pytania; aplikacja nigdy nie zgaduje tego z wymagań wież. Dwa pytania z tym samym `"fact"` już liczą się jako jedno. Kiedy pytanie naprawdę zawiera inne: guide-parts §3a. Ostrzeżenia: import, `preview.covers` i `question.noCovers` w kontroli świata.
- **Osoby opowieści z kłódką** — "needs" z wieżami i pytaniami, "before" / "welcome" (§5c). Kontrole: `story.needsKind`, `story.sayLong`.

## 13. Usunięte: drogi do pytań ("paths", 2026-12-20)

Drogowskazów „?” już nie ma: kto przychodzi z pytaniem, wybiera opowieść (jej pytanie prowadzące, §11.1) albo wieżę („Prowadź mnie tutaj”). Nie zapisuj "paths" w imporcie. Starszy plik z "paths" importuje się dalej — lista jest pomijana z informacją (`paths.retired`), a drogi zapisane wcześniej nie są pokazywane; usuwa je najbliższy import całego świata ("wholeWorld": true) albo {"ref": "@…", "remove": true}. Pytanie prowadzące i sens takiej drogi przenieś do opowieści, która idzie przez te wieże.
