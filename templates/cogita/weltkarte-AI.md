# Mapa świata — jak zbudować bazę wiedzy, żeby mapa była czytelna — przewodnik dla AI

Mapa świata to inny wygląd widoku „Krajobraz”: **miejsca** (tematy, „wieże”) stoją jako okrągłe filary, **ścieżki** biegną między nimi jak linie kolei, nad nimi idą **opowieści** jako trasy przez wiele wież, a uczący się widzi, co już umie, czego mu brakuje i jak tam dojść. Mapa powstaje wyłącznie z danych — z tematów, pytań, wymagań i przebiegów. Ten przewodnik mówi, jak je przygotować. Formaty: **knowledge-base** (rodzaje, wpisy, pytania, "flows", "views", "settings"), opowieści: **guide-stories** (templates/cogita/opowiesci-AI.md), schemat: **guide-schemes** (templates/cogita/schematy-AI.md).

> **Najpierw przeczytaj „guide-good-world”** — co to jest dobry świat; ten przewodnik mówi, jak go zapisać, żeby mapa była czytelna.

> **Trzy poziomy (2026-12-20).** **Wieża** to mała porcja wiedzy; tylko przy jej zdobywaniu i w powtórkach sprawdza się wiedzę. **Ścieżka** to przebieg ("flows"), który prowadzi do jednej wieży i ją wyjaśnia — na mapie linia (§3–5). **Opowieść** to odcinek ("episodes"), poziom wyżej: idzie przez kilka wież, ma własne wymagania ("needs") i wprowadza wiedzę ("introduces") — na mapie trasa (§5c, §11.1). Dawne „drogi do pytań” ("paths", drogowskazy „?”) są usunięte (§13).

## 0. Jak włączyć mapę świata

Widok w trybie "landscape" z `"style": "world"`; miejsca to wpisy rodzaju z kroku "source.kind":

```json
{"views": [{"ref": "@kurs/w/mapa", "name": "Mapa świata", "mode": "landscape",
  "steps": [{"type": "source.kind", "config": {"kind": "@kurs/temat"}}],
  "landscape": {"style": "world"}}]}
```

- Bez `"style"` widok zostaje krajobrazem z sześciokątów (tak jak dotąd).
- Bez kroku "source.kind" aplikacja sama wybiera rodzaje miejsc: te, o których są pytania ("about"), bez jednostek opowieści, slajdów i pytań.
- `"nest": "<pole>"` (jak w krajobrazie) barwi miejsca według węzłów właściciela; bez niego kolory dają obszary policzone z wymagań. Kolor to tylko barwa — nie zmienia linii ani położenia związanych miejsc.

## 1. Miejsca: jeden temat = jedno miejsce

- **Jeden temat = ok. 4–8 minut nauki**: liczba pytań zależy od czasu jednego pytania, zwykle 10–15; ich "about" wskazuje ten temat. Wysokość filaru = karty, których jeszcze brakuje do tego miejsca (jego własne i całej jego podstawy); zdobyte miejsce jest płaskie.
- **Nie są miejscami**: jednostka opowieści ("unit" przebiegu), slajdy (pokazuje je krok "show"), pytania, węzły obszarów mapy ("nest"), a także odcinki, arkusze i zajęcia (warstwy, §5c).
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
- **Jedna wieża ma jedną ścieżkę**, rzadko dwie–trzy; kilka dróg do tej samej wieży nie jest zaletą (guide-good-world §1.6). Ścieżka kończy się pytaniem swojej ostatniej porcji, bez powtórki — sprawdza wieża.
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
- **Formy wyjaśnienia, nie kopie** (guide-good-world §1.6): wybór formy („Z przykładem”, „Krok po kroku”, „Krótko”) dopiero po błędzie — `wrong:<znacznik>` → "choice" z "of" i "hint", gałęzie to kroki pomocy (`"remedial": true`), które wracają na drogę do **tej samej** wieży. To nie rozwidlenie: mapa rysuje jedną drogę, pomoc — małą pętlę przy wieży. Nie trzy kopie drogi (dzieci, szkoła, dorośli) wybierane na początku.
- Jeśli gałęzie rozwidlenia się później schodzą, kończą się na najbliższym wspólnym przystanku.
- Miejsce, w którym zatrzymuje się kilka linii, to **węzeł przesiadkowy** (pierścień wokół filaru). Panel wieży i panel rozwidlenia wymieniają wszystkie kierunki: linia, gałąź, cel, liczba slajdów i pytań, bilet. Uczący się wybiera na mapie, a ścieżka otwiera się od razu w wybranej gałęzi.
- Etykieta opcji wyboru jest nazwą gałęzi („Do warsztatów”, „Z Dominikiem Savio”) — najwyżej 32 znaki.
- **Opis rozwidlenia (2026-11-11)**: co czeka na drogach, opisz w samym wyborze — `"of"` (slajd nad możliwościami) i `"hint"` przy możliwości (jedna linia, najwyżej 100 znaków). Etykiety zostają nazwami linii; węzeł przesiadkowy pokazuje w swoim panelu przy każdej drodze jej "hint". Nie dodawaj osobnego slajdu przed wyborem tylko do opisu — slajd drogi przed rozwidleniem leży na torze do węzła i liczyłby się jak każdy inny slajd.

## 5. Bilety: kiedy odcinek jest otwarty

Bilet odcinka powstaje tylko z trzech źródeł:

1. **„Wymaga” jednostki** — na pierwszym odcinku linii: wymagane tematy muszą być **zdobyte** (to samo „zdobyte” co wszędzie: przy poziomach — ostatni poziom, bez poziomów — „knownShare” kart umianych), wymagana jednostka z własną ścieżką — zaliczona.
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
- Krok `"explore"` z tagiem w `"scope"` i „Sprawdź, co wiesz” przy wybranym tagu sprawdzają tylko wieże pod nim.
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

## 5c. Warstwy: odcinki, arkusze, zajęcia (2026-12-11)

Warstwy (przewodnik **guide-layers**, format „knowledge-base”, część „Warstwy”) chodzą przez te same wieże, ale **nie zmieniają mapy**:

- **Odcinek (opowieść), arkusz i zajęcia nie są miejscami ani liniami.** Wieże zostają jedynymi miejscami, przebiegi z jednostką — jedynymi liniami. Panel wieży wymienia odcinki i arkusze, które ją linkują ("towers", "links" segmentów i znaczników, "towers"/"groups" zadań).
- **Pytania związane** ("scope": "narrative" | "worksheet" | "class") nie są kropkami na torach, nie liczą się do kart wieży przy zdobywaniu ani do jej wysokości i nigdy nie padają w przebiegu wieży, powtórce ani w „Sprawdź, ile już umiesz”. Ich odpowiedzi liczą się jednak dla grupy — więc wieża rośnie i maleje także od odpowiedzi w odcinku.
- **Jednostka opowieści zostaje linią.** Przy przenoszeniu świata („Jednostka opowieści”, „Część opowieści”, „Linia (opowieść)”) przebiegi i ich jednostki zostają; odcinek dochodzi obok i wskazuje te same slajdy. Linia nie znika z mapy, bo powstał odcinek.
- **Opowieść mówi, co zakłada i co wprowadza** ("needs", "introduces"; guide-layers §4): mapa pokazuje przy trasie brakujące wieże („Najpierw: …” — podpowiedź, nie blokada), wieże wprowadzane świecą na trasie, a panel wieży wymienia opowieści, które ją wyjaśniają, wspominają albo zakładają. `"needs": []` = dla każdego od razu.
- **Od 2026-12-24 osoba opowieści najpierw pyta** (zastępuje „podpowiedź, nie blokada” wyżej): z niespełnionym "needs" osoba ma małą kłódkę i sama zadaje tylko brakujące pytania; co uczeń niedawno odpowiedział dobrze gdziekolwiek, pomija; bez braków od razu ma dymek. "needs" może wymieniać **wieże i pojedyncze pytania** (`"@pytanie"` = dokładnie to pytanie; wieża bez wymienionych pytań = jej najwyżej trzy najszersze pytania). Nieobowiązkowe `"before"` (co mówi przy kłódce) i `"welcome"` (co mówi potem) — jedno albo dwa zdania, najwyżej ok. 240 znaków. `"needs": []` zostaje: dla każdego od razu. Szczegóły: guide-stories §12, guide-layers §4.
- **Po opowieści uczeń wybiera** (automatycznie): wszystkie pytania z opowieści, tylko błędne i jeszcze niezadane, albo żadne. Odpowiedzi liczą się dla grup pytań jak każde inne; samo obejrzenie opowieści nie zdobywa wieży.

## 5d. Wyspa z regionami i wskazówki mapy (2026-12-17, opcjonalnie)

**Grafika mapy (2026-12-18)**: uczeń wybiera na swoim urządzeniu (☰ → Grafika) pełną (prawdziwy model 3D) albo uproszczoną (mapa 2D); obie znaczą to samo — pokazują te same miejsca, wysokości, kolory i nazwy — import, format i dane się nie zmieniają, nic tu nie trzeba ustawiać.

Mapa to jedna wyspa: regiony (zagnieżdżone) jak kraje, w nich wieże ułożone według wymagań, z odznakami (udział, stopień), przyciskami Trenuj i Atakuj w panelu regionu i soczewkami (Mapa, Etap, Odcinki, Pytania, Lekcje). Położenie wynika **tylko z wymagań**. Region: najpierw wskazówka świata, potem część świata ("part"), potem dział najwyższego poziomu ("part": "up"), na końcu propozycja z wymagań (ok. 30–60 wież). Nazwa wieży na mapie: całe słowa do ok. 14 znaków. Świat może to podpowiedzieć w ustawieniach (bez tego wszystko działa):

```json
{"settings": {"mapHints": {
  "regions": [{"name": "Budowa atomu", "towers": ["@atom", "@elektron"], "areas": ["@dzial-atom"]}],
  "short": [{"of": "@wlasciwosci-substancji", "name": "Właściwości"}],
  "at": [{"of": "@arkusz-ph", "tower": "@kwasy"}]
}}}
```

- **"regions"** — region wprost: wieże ("towers") i/lub działy ("areas" — wszystkie części bloku, także zagnieżdżonych); kolejność listy = wskazówka kolejności (wcześniejszy bliżej Startu, gdy nie rozstrzygają wymagania). Region to tematyczna grupa wież budowanych razem: wieża może wymagać wież z wcześniejszych i z późniejszych regionów, a regiony mogą się wymagać nawzajem — żadne sprawdzenie tego nie zgłasza (koło wymagań samych wież — jak w §2); z wymagań regionu „Sprawdzenie mapy” ostrzega tylko przed regionem od 5 wież, którego wieże prawie się nie wymagają (§11.4).
- **"question" (2026-12-24)** — w każdym wpisie "regions" (na każdym poziomie) jedno pytanie, na które region odpowiada (do 200 znaków, np. "Dlaczego sól rozpuszcza się w wodzie?"). Region to rozdział: pytanie → wieże → laboratorium → odpowiedź; pytanie stoi w okienku nad regionem i w dzienniku podróży. Bez niego aplikacja bierze pytanie pierwszej opowieści regionu ("stories[].question"), a bez tego — nic (nigdy nie wymyśla). Za długie albo nie-tekst: ostrzeżenie importu.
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
- **"at"** — gdzie stoi na mapie arkusz (laboratorium), odcinek albo lekcja (zajęcia): przy tej wieży (`{"of": "@dokument", "tower": "@wieża"}`). Bez tego: lekcja w środku swoich wież, odcinek przy swoim początku, laboratorium tam, gdzie stałaby wieża o tych samych wymaganiach (§11.2).
- **"hub" w regionie (2026-12-19)** — centrum regionu: miejsce (nie wieża — bez wymagań, nigdy zdobyte) na polanie w środku jego terenu, wieże stoją wokół. `{"name": "Sole", "towers": […], "hub": {"intro": "@przebieg-lub-slajdy", "things": ["@odcinek", "@zajecia"]}}` — "things": odcinki i zajęcia stojące w centrum (to "at" hurtem, z centrum jako miejscem; od 2026-12-23 laboratorium nigdy nie stoi w centrum — wymienione tu stoi jak wieża, §11.2, a import ostrzega i mówi, gdzie stoi: `hubLab`, §11.4); "intro": przebieg wprowadzający w region. Rzecz wymieniona w dwóch centrach stoi w pierwszym (ostrzeżenie). Bez "hub" każda rzecz idzie do centrum sama: odcinek do regionu, w którym leży ponad połowa wież, których uczy (lekcja: jej wież), inaczej do najniższego regionu obejmującego wszystkie (centrum grupy), inaczej do Startu (centrum świata); "at" wciąż stawia rzecz przy wieży, a "start" odcinka decyduje o jego centrum ("edge" = Start). Każdy poziom ma swoje centrum; nazwa i postęp regionu stoją przy nim.
- **"look"** (obok "regions") — `"station"`: abstrakcyjny wygląd stacji badawczej; bez klucza zostaje krajobraz. Centra i polany powstają tylko w świecie, który wymienia "hub" albo "look" — świat bez nich wygląda dokładnie jak dotąd.

Opowieści jako trasy (stories: pytanie prowadzące, kolor, początek, role wież required / refreshed / taught / story), laboratoria (labs: ruina odbudowywana w etapach, miejsce i wysokość z wymagań, potrzebne i używane wieże, metoda, reguła otwarcia), lekcje, „Sprawdzenie mapy” i **kompletny przykładowy świat**: §11 na końcu tego przewodnika.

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

- **Zalecane (guide-good-world §1.3)**, każda nowa baza zaczyna od tego. Inne ustawienie (np. 3 poziomy 75/85/95) zostaje, dopóki właściciel nie zdecyduje; zmianę (3 → 2) objaśnia podgląd importu — nic, co dają nowe reguły, nie przepada (poziomy liczy się z przebiegów).
- **Bez ustawienia — 0 poziomów**: nic się nie zmienia, miejsce jest osiągnięte, gdy jego karty są umiane ("knownShare" — jaka część, domyślnie wszystkie). Wysokość samej wieży (nad krążkami) liczy wtedy jej karty jeszcze nieumiane, a nie wszystkie karty: wieża maleje z każdą umianą kartą.
- **1–5 poziomów**: zdobyć miejsce = odpowiedzieć na jego karty w jednym **przebiegu**; poziom na próg ("pct"), co się liczy ("attempts": "any" — w ogóle dobrze, "one" — po jednej poprawce, "first" — za pierwszym razem) — bez odstępu między poziomami: jeden przebieg podnosi o każdy poziom, którego próg spełnia; **wszystko dobrze za pierwszym razem** daje od razu wszystkie poziomy i wyróżnienie „Mistrzowsko”. Wtedy **powtarzane są tylko zdobyte miejsca** — strona ustawień pokazuje przed zapisem, ile kart wyjdzie z powtórek.
- **"openAt" — kiedy otwierają się ścieżki wieży** (ustawienie autora; uczący się go nie zmieniają): pominięte = dopiero gdy wieża jest **całkiem zdobyta** (domyślnie); `0` = **od razu**, bez zdobywania (ścieżki wychodzące z wieży są otwarte, choć wieża nie jest zdobyta); `1`…(liczba poziomów − 1) = **od tego poziomu** (np. `1` przy 2 poziomach: ścieżki otwierają się po poziomie 1, a wieża jest zdobyta dopiero po 2). Wartość równa liczbie poziomów albo większa oznacza zdobycie (jak pominięta). Przy 0 poziomów ma sens tylko `0`. Ścieżki wychodzące z „Startu” są zawsze otwarte. **Ten sam próg obowiązuje wieże, które jej wymagają**: wieża „przejezdna” (zdobyta albo z poziomem "openAt") nie jest już krążkiem pod nimi, nie blokuje ich przebiegu ani bram i droga nie wraca, by ją dokończyć.
- **Wieżę wolno zdobywać zawsze**, gdy zdobyte są jej wymagania (nie trzeba najpierw zobaczyć wszystkich kart). Panel daje **dwie drogi**: „Zdobywaj teraz” — przebieg po wszystkich kartach, z informacją, ile z nich nigdy jeszcze nie padło — albo „Najpierw powtórz (N)” — tylko karty już wyjaśnione, które jeszcze nie siedzą (i te, których nie wyjaśnia żadna ścieżka). Jeśli ścieżka wyjaśnia jeszcze nieznane karty, trzecia droga: „Najpierw odkryj drogę”.
- "pillarWidth" (0,4–1) to domyślna szerokość filarów; uczący się zmienia ją i poziomy dla siebie („Moje ustawienia”), chyba że `"locked": true`.

- **Zaliczone sprawdzeniem (2026-11-12)**: wieża zaliczona krokiem "explore" („Sprawdź, ile już umiesz”, zob. guide-stories §8e) ma na mapie przerywany pierścień wokół wierzchu, a w panelu „zaliczona sprawdzeniem — karty jeszcze do potwierdzenia”. Bramy, bilety, drogi i "openAt" traktują ją jak zdobytą na poziomie "openAt". Jej jeszcze nie pytane karty wchodzą do powtórki przy domu, ale najwyżej 20 na jedną powtórkę (najpierw ostatnio zaliczonych wież). Przy rozwidleniu możliwość, która prowadzi do niezrobionego sprawdzania z otwartymi wieżami, stoi pierwsza jako „Zalecane”.

## 9. Jak aplikacja używa tych danych

Widok `"style": "world"` rysuje jedną mapę — wyspę: regiony (zagnieżdżone, §5d), a w nich wieże w kolorze tematu (nasycenie: nigdy nie widziane, częściowo, pełne) na krążkach brakujących wymagań; wysokość wieży = jej poziom wynikający z dowodów (§12), łuki poziomów i pierścień wiedzy na zdobytych, chorągiewka przy zdobytych z kartami do powtórki; opowieści jako trasy przez wieże (§11), dom „Start”. Grafika pełna to model 3D (prawdziwa wyspa), uproszczona — ta sama mapa 2D z góry (☰ → Grafika). Kliknięcie wieży pokazuje drogę do niej (reszta szarzeje). Panele: wieża (poziom, brakujące wieże, kolejność zdobywania, źródła kart, odcinki i arkusze), odcinek (bilet), laboratorium („otwarte” albo „zamknięte”, co pomoże, „Wejdź”, podejście do budynku, metoda, wieże potrzebne i używane; §9.1), region (odznaka z udziałem, stopień, przyciski Trenuj i Atakuj, §12). „Prowadź mnie tutaj” (w tej sesji) prowadzi **łańcuchem**: do pierwszej brakującej wieży, potem do następnej (w porządku wymagań), na końcu do celu. Autorzy (kto pisze w bazie) mają w menu ☰ „Sprawdzenie mapy (dla autorów)” z listą uwag do danych. Przez MCP (`get_knowledge_setup`, sekcja "landscapes") widok mapy świata ma postać `{"style": "world", "places": [[x, y, "@temat", "@blok" | null], …], "home": [x, y], "lines": [{"flow", "name", "stops", "deepening", "branches"}], "stations"}` — współrzędne w jednostkach ziemi (promień filaru 28), do wglądu, nie do importu.

### 9.1. Wejście: jedna scena (2026-12-23)

Ekran świata otwiera mapę od razu na **jednej scenie** (bez pytania o pełny ekran); mapa w module strony zostaje częścią strony i przechodzi na scenę przyciskiem ⛶, a w bardzo małym module (poniżej 300 × 260 px) jest spokojnym obrazkiem z „Wejdź”. Mapa jest miejscem, a wszystko, w co się z niej wchodzi — zdobywanie wieży, powtórka, ścieżka, laboratorium, opowieść, lekcja — to miejsce nad nią; pomoc z wnętrza (droga do wieży) to miejsce jeszcze wyżej. Autor nic do tego nie pisze; poniżej, co widzi uczeń i co z danych o tym decyduje.

- **Jeden nagłówek:** ‹, nazwa, gdzie miejsce leży („Laboratorium · …”) i pełny ekran przeglądarki; w środku miejsca nie ma drugiego. ‹, Esc i „Wstecz” przeglądarki to jeden krok: najpierw zamykają otwarty panel, potem miejsce (wraca się do tego pod nim); dopiero z mapy wychodzi się ze świata (z ekranu świata do Nauki bazy).
- **Dok** — rząd pod miejscami na to, co idzie z uczniem: jak daleko jest (postęp), dźwięk opowieści i kalkulator, gdy pole na liczbę go daje (guide-kits 13.8). Miejsca kurczą się nad nim, nic nie jest zasłonięte.
- **Laboratorium:** panel budynku mówi, co pomoże (do trzech niezdobytych wież z "needs") — **wejść można zawsze** — i ma jedno ustawienie tego urządzenia, „Podejście do budynku”: włączone (domyślnie) — kamera spokojnie podchodzi do budynku, a stół roboczy wyrasta z miejsca, w którym budynek stanął; wyłączone — tylko miękka zmiana obrazu. Przy ograniczonym ruchu zawsze miękka zmiana, przy wyłączonym — żadna. Arkusz na stole roboczym wypełnia całe miejsce (guide-workspaces 18). Przy wyjściu stół kurczy się z powrotem w budynek, a kamera wraca dokładnie tam, gdzie stała przed podejściem; nowy etap budynek bierze na oczach ucznia (§12).
- **Opowieść dzieje się na mapie.** Jej postać stoi na mapie; dotknięta — kamera schodzi do niej, a opowieść z niej wyrasta. **Każda scena stoi przy pierwszej wieży albo laboratorium, które nazywa jej krok**: "links" kroku albo "about" slajdu, który krok pokazuje (arkusz w "links": {"towers": ["@…/ark/…"]} stawia scenę w laboratorium); krok, który nic nie nazywa, stoi tam, gdzie poprzedni. Między dwoma miejscami scena chowa się w postać, mapa pokazuje, co zmieniła odpowiedź (światło wieży), postać idzie z kamerą do następnego miejsca, a następna scena z niego wyrasta; dotknięcie kończy przejście od razu (ograniczony ruch: miękkie zmiany i cięcie; wyłączony: cięcie). Do laboratorium schodzi z drogi pod same drzwi. Po wyjściu czeka tam, gdzie opowieść ją zostawiła; opowieść, która kończy się w laboratorium, otwiera jego panel.
- **Ścieżka** jedzie po swojej drodze: kamera sunie wzdłuż niej, ścieżka z niej wyrasta; na końcu stoi się przy jej wieży.
- **Powtórka to obrona, wieża po wieży**, w porządku mapy (najpierw to, czego uczy się wcześniej; pytania bez wieży na końcu): kamera sunie do wieży, tam padają jej pytania, z powrotem na mapie kolor wraca przy tej wieży, potem następna; dotknięcie idzie dalej, ‹ kończy.
- **Konkurs i zajęcia** tylko miękko zmieniają obraz, nigdy nie lecą — tam liczy się czas.
- **Bez strony „ukończone”:** co poszło źle, czyta się przy jego wieży; następne proponuje sama rzecz (karta drogi, postać, budynek).
- **Pomoc ze stołu:** w świecie pomoc zadania prowadzi też do wieży jego pytań (jej ścieżka wyjaśniająca, inaczej jej pytania) — jako miejsce nad stołem; ‹ wraca do stołu dokładnie takiego, jak był (guide-workspaces 18.4).
- **Adresy:** `…/swiat/wieza/<id>` (także `laboratorium`, `opowiesc`, `lekcja`, `droga`) otwiera tę rzecz od razu — wieżę i drogę pokazuje na mapie, w resztę wchodzi; z `/mapa` na końcu tylko pokazuje, gdzie leży.

### 9.2. Jak się korzysta z mapy (2026-12-24)

Autor nic do tego nie pisze poza "question" (§5d); to opis tego, co widzi uczeń.

- **Okienko nad rzeczą.** Dotknięcie rzeczy otwiera jedno małe okienko tuż nad nią (nazwa, jedna linijka, najwyżej trzy przyciski): świat — nad Startem (Zacznij/Dalej · Coś innego · Przewodnik); region — nad jego środkiem (pytanie albo następny brakujący krok · Trenuj · Atakuj · Więcej); wieża — nad jej szczytem (stan · do dwóch działań · Więcej); laboratorium — nad dachem (etap n z 10 albo co pomoże · Wejdź); postać — nad głową, także gdy idzie (jej pytanie · Słuchaj); ścieżka — nad jej środkiem (dokąd i jak długo · Idź). Jedno dotknięcie, nigdy dwa; to samo dotknięcie, Esc, Wstecz albo morze zamyka. „Więcej” to cała strona z jedną drogą z powrotem.
- **Poziomy.** Dotknięcie regionu wchodzi do niego; morze albo Wstecz — poziom wyżej. Przybliżanie i oddalanie też zmienia poziom (gdy region wypełnia ok. 60 % ekranu — do środka, poniżej ok. 40 % — wyżej), ale dopiero, gdy obraz stoi; kamera sama nigdy się nie oddala.
- **Drogi i granice.** Droga nieprzebyta jest udeptana (brązowa), przebyta — brukowana (kamień); wybrana — szersza, z jasnym brzegiem. Drogi można dotknąć dopiero przy wybranej wieży (tylko jej drogi). Granice regionów to jedna wyraźna linia, nigdy w kolorze dróg.
- **Region to rozdział:** pytanie (pierwsza część jego opowieści) → wieże → laboratorium (etap 10) → odpowiedź (ostatnia część opowieści); brakujące kroki się pomija. Ostatnia część opowieści rozdziału czeka, aż wieże i laboratorium regionu są gotowe — to jedyna rzecz, która czeka. Zdobyty rozdział zostaje zdobyty; raz pokazuje się nad nim odpowiedź, warsztat i otwarte drogi. Regiony bez fundamentów są bledsze — nigdy zamknięte.
- **Jeden następny krok:** zadanie od nauczyciela → rzecz zaczęta → raz dziennie to, co blednie → następny krok bieżącego rozdziału → wybór 2–3 regionów. Jego okienko otwiera się przy wejściu, rzecz świeci i ma strzałkę. Kółko w lewym górnym rogu pokazuje kroki bieżącego regionu, a dotknięte otwiera dziennik podróży (następny krok, region i jego kroki, drzewo regionów, zdobyte, ustawienia mapy).

## 10. Lista kontrolna (to samo, co lista dla autorów)

- [ ] Każdy temat ma swoje pytania ("about" = ten temat); żadne pytanie nie jest o jednostce opowieści.
- [ ] Wymagania tylko bezpośrednie, bez kół; żadne odwołanie nie prowadzi donikąd.
- [ ] Bloki tylko przez `"part": "up"` (albo `"down"`), nigdy na polu z `"prerequisite"`; każda część w jednym bloku.
- [ ] Każda ścieżka pokazuje swoje miejsca (slajd z tematem albo pytania o tematach) — ścieżka bez rozpoznawalnych miejsc nie jest rysowana. Jedna ścieżka na wieżę (rzadko 2–3), bez powtórki na końcu.
- [ ] Każda opowieść (odcinek) ma "needs" (puste = dla każdego) i "introduces".
- [ ] W "needs" opowieści tylko wieże i pojedyncze pytania; "before" / "welcome" (jeśli są) krótkie i przyjazne.
- [ ] `"covers"` tylko przy pytaniach, których dobra odpowiedź naprawdę zawiera łatwiejsze pytanie (guide-parts §3a) — nigdy z wymagań wież; bez kół.
- [ ] Ścieżka zaczyna się od swojego pierwszego slajdu ("start" przebiegu = pierwszy krok, nie gdzieś w środku); żaden krok nie jest nieosiągalny.
- [ ] Warunki tylko znanych typów ("knowness", "value", "answered", "visited", "flow", "time", "place", "zone", "and", "or", "not", "xor").
- [ ] Wątek, który wymienia swoje części, ma do każdej zagłębienie; jednostka wymaga etapu, a nie wymagań etapu sąsiedniego.
- [ ] „Wymaga” jednostki wskazuje istniejące tematy albo jednostki; "unit" przebiegu istnieje.
- [ ] Miejsca bez linii i karty bez slajdu są zamierzone (uczy się ich bezpośrednio).
- [ ] Odcinki, arkusze i zajęcia (jeśli są) wskazują istniejące wieże i grupy; ich pytania związane nie stoją w przebiegach wież; linie jednostek opowieści zostały.
- [ ] Obszary kolorów mają sensowne nazwy (obszar nazwany od innego tematu niż jego środek — nazwij go w widoku).
- [ ] Bez współrzędnych, kolorów i wysokości w imporcie.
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

- **"of"** — odcinek **albo zajęcia** ("classSessions"; od 2026-12-18 lekcja i odcinek to w widoku jeden rodzaj trasy — ta sama linia, ten sam znak początku, te same role wież, kolor i pytanie) (wymagane; jeden wpis na trasę, liczy się pierwszy).
- **"question"** — pytanie prowadzące trasy (do 200 znaków).
- **"colour"** (także "color") — kolor linii: `"#rgb"` albo `"#rrggbb"`; inna wartość jest ostrzeżeniem i nie ma koloru. To jedyny kolor w imporcie — wybór autora dla trasy; położenia i wysokości nadal liczy aplikacja (§7).
- **"start"** — `"edge"` (trasa wchodzi z brzegu mapy) albo wieża, od której się zaczyna; bez tego — pierwszy przystanek.
- **Role wiedzy wież** (cztery listy wież). **Najpierw liczy się to, co mówi sama opowieść** ("needs" → wymagane, "introduces" → uczone; guide-layers §4) — tych dwóch list nie trzeba tu powtarzać; "required" i "taught" zostają dla zajęć i starszych światów, "refreshed" i "story" dzielą resztę:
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

### 11.3. Lekcje — nic nowego

- **Lekcja** ("classSessions") to przygotowana trasa: jej punkty po kolei z ich wieżami ("towers" punktu, wieże odcinka i arkusza, które gra) — widoczna zawsze, także bez trwającej lekcji. Miejsce: "at". W widoku jest **tym samym rodzajem trasy co odcinek** (części = jej punkty): wpis w "stories" z "of" = zajęcia nadaje jej pytanie prowadzące, kolor, początek i role wież (§11.1).

### 11.4. Sprawdzenie mapy

Import ostrzega — a panel autora „Sprawdzenie mapy (dla autorów)” w menu ☰ pokazuje to samo — dlaczego coś się nie pojawi albo stoi inaczej, niż mówi wskazówka. To zawsze ostrzeżenia, nigdy błędy: nic nie blokuje (`check_import`: "warnings"; `get_world_checks` ich nie podaje). Import sprawdza tylko bazę z "mapHints" — cały świat, gdy import przynosi "mapHints", inaczej tylko to, czego dotyka:

- **nieznany odnośnik** w "mapHints" na każdym poziomie, z dokładną ścieżką (np. `mapHints.regions[1].regions[1].towers[4]`) — także odnośnik do złego rodzaju (wieża tam, gdzie ma być odcinek; arkusz w "stories");
- region bez żadnej wieży mapy (nie jest rysowany); ta sama wieża dwa razy na tym samym poziomie (liczy się pierwsza);
- **region, którego wieże prawie się nie wymagają** (od 5 wież, mniej niż 0,2 wymagania w środku na wieżę) — jedyne sprawdzenie wymagań regionów: wymagania do wcześniejszych i do późniejszych regionów oraz regiony wymagające się nawzajem są dozwolone i nie są zgłaszane (od 2026-12-19);
- **odcinek bez wież** mapy; wieża w dwóch rolach; wieża "story" wymagana przez wieżę "taught"/"refreshed";
- **laboratorium bez miejsca** (nie linkuje żadnej wieży mapy i nie ma "at" — nie stoi na mapie); lekcja bez wieży;
- ta sama rzecz w centrach dwóch regionów (zostaje w pierwszym); **laboratorium w "hub.things"** (`hubLab`, od 2026-12-23) — przy każdym takim wpisie, z jego ścieżką: laboratorium nie stoi w centrum, ostrzeżenie mówi, gdzie stoi (obok wieży z "at", inaczej wśród wież, których potrzebuje, inaczej tych, z których korzysta, a bez żadnej — że nie ma miejsca; region nazywa tylko, gdy wskazówki dają go jednoznacznie). Laboratorium i tak stoi jak wieża (§11.2) — usuń je z "things"; jego miejsce zmieniają potrzebne wieże albo "at";
- tylko import: wartości, których nie da się odczytać ("colour", "open", "look"; "hub" albo całe "mapHints", które nie są obiektem); nieznane klucze.

### 11.5. Kompletny przykład

Mały świat: 13 wież w dwóch regionach z podregionami, krótkie nazwy, odcinek ze wszystkimi czterema rolami, pytaniem prowadzącym, kolorem i początkiem z brzegu, laboratorium (potrzebne/używane/metoda/reguła) i lekcja. Przechodzi kontrolę importu **bez żadnego ostrzeżenia**:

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
    { "ref": "@rx/q/zobojetnianie", "kind": "question", "data": { "form": "one", "prompt": "Co powstaje w reakcji kwasu z zasadą?", "options": ["sól i woda", "tylko gaz"], "correct": [0], "about": ["@rx/zobojetnianie"] } }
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
          { "id": "t1", "title": "Stężenie", "text": "Policz stężenie roztworu z 36 g soli w 100 g wody.", "towers": ["@rx/stezenie"], "groups": ["rx/stezenie"] }
        ] },
        { "id": "p2", "name": "Doświadczenie", "purpose": "core", "tasks": [
          { "id": "t2", "title": "Krystalizacja", "text": "Ostudź roztwór i zważ kryształy.", "towers": ["@rx/roztwor-nasycony"], "groups": ["rx/nasycony"] }
        ] }
      ] }
  ],
  "classSessions": [
    { "ref": "@rx/zaj/roztwory", "name": "Lekcja: roztwory",
      "items": [
        { "id": "i1", "episode": "@rx/ep/czajnik", "from": "s1", "to": "s2", "note": "Opowieść do s2" },
        { "id": "i2", "worksheet": "@rx/ark/nasycony", "phase": "p2", "note": "Doświadczenie" },
        { "id": "i3", "question": "@rx/q/ph", "towers": ["@rx/ph"], "note": "Na koniec: pH" }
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
        { "of": "@rx/ark/nasycony", "tower": "@rx/roztwor-nasycony" },
        { "of": "@rx/zaj/roztwory", "tower": "@rx/rozpuszczalnosc" }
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

## 12. Model świata: jedna miara, stopnie, atak, laboratoria, pomocnicy (2026-12-18; laboratoria 2026-12-22)

Aplikacja liczy wszystko, co uczeń widzi na mapie — poziom wieży, blednięcie, udział regionu, stopień, atak, sytuacje — z **jednej miary: dowodów na grupę pytań**. Nic z tego nie jest zapisywane jako wyrok, więc mapa, stopień i sytuacje nigdy sobie nie przeczą. Format importu się nie zmienia; poniżej, co model czyta z bazy (angielski opis: `guide-good-world` §1.8a).

- **Co się liczy:** świeże dobre odpowiedzi na pytania wieży, wg grup (warianty jednego pytania to jedna grupa). **Co nigdy się nie liczy:** odpowiedzi na **własnej** ścieżce nauki wieży (tam można cofać; startują tylko zegar powtórek), głosowania i przewidywania klasy ("use": "lesson", "predict": true). Wieża jest zdobyta dopiero dowodem gdzie indziej (atak, bitwa, powtórka, laboratorium); po terminie jej poziom blednie.
- **Region:** udział wg nakładu (wysokie wieże ważą więcej) podzielony na nieodkryte / odkryte / opanowane; pokazuje, ile wież da się teraz zaatakować (wszystkie wymagania zdobyte). Wymagania między regionami (do wcześniejszych i do późniejszych, także regiony wymagające się nawzajem) to normalna budowa przedmiotu — nie błąd (dawna reguła „mniej niż 80% wymagań w środku” nie obowiązuje). Z wymagań ostrzeżenie dostaje tylko region od 5 wież, którego wieże prawie się nie wymagają (`regionLoose`, §11.4).
- **Stopnie** (nigdy nie przyznawane, liczone; chwieją się przez `graceDays`, zanim spadną): 1 poniżej pierwszego progu; 2 od niego i gdy wszystkie wieże rdzenia są zaczęte; 3 od drugiego i gdy rdzeń jest zdobyty; 4 od trzeciego i gdy laboratoria regionu są ukończone (bez laboratorium: od trzeciego progu). Rdzeń liczy aplikacja (wieże, na których buduje najwięcej innych); autor dodaje własne przez `ranks.core`. Ustawienia (wszystkie klucze opcjonalne; znane klucze i błędy ze ścieżką pokazuje `check_import`, np. `settings.ranks.thresholds`, `settings.helpers[0].freedBy`):

```json
{"settings": {
  "ranks": {"thresholds": [25, 60, 90],
            "names": {"pl": ["Rekrut", "Łącznik", "Żołnierz", "Dowódca"]},
            "graceDays": 7, "core": ["@kwasy"]},
  "helpers": [{"name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1"}],
  "figures": {"knights": true, "defenders": false}
}}
```

  `thresholds` — trzy rosnące udziały (1–100) dla stopni 2–4 (domyślnie 25/60/90); `names` — cztery nazwy na język `en`/`de`/`pl` albo jedna lista czterech dla wszystkich (np. historia: „Rekrut, Łącznik, Żołnierz, Dowódca”); `graceDays` 0–60 (domyślnie 7); `core` — wieże ("@nazwa"); `helpers[].stories` — odcinki ("@nazwa"), `freedBy` — jeden z nich albo `"any"` (domyślnie pierwszy); `figures.knights` — rycerze jako figurki (`figures.defenders` jest nadal przyjmowane i nic nie rysuje: laboratoria nie mają figurek; domyślnie włączone; wyłączone zawsze przy ograniczonym ruchu i grafice uproszczonej, uczeń może też wyłączyć w menu mapy).
- **Dwa przyciski regionu: Trenuj i Atakuj.** *Trenuj* wybiera wieże tuż nad stopniem ucznia i prowadzi przez ich ścieżki wyjaśniające. *Atakuj* to wstępny test i zdobywanie naraz: **ok. 12–20 pytań, niezależnie od wielkości regionu** (w dużym regionie najpierw jedno pytanie na podregion); dobra odpowiedź to dowód dla wieży i jej wymagań i następne pytanie idzie wyżej, zła — jeden poziom niżej. Przed atakiem uczeń ocenia siebie („jestem tu nowy / trochę znam / znam dobrze”) i przewiduje, ile wież utrzyma; wynik jest uczciwy na wieżę (zdobyta, niepewna, jeszcze nie). Bitwa o jedną wieżę to to samo w małym i pokazuje swój rozmiar przed startem.
- **Czas:** zegar bierze się z reguł konkursu, razy **`"time"` pytania** (domyślnie 1) — pytaniom z rachunkami albo długim tekstem daj 2–3; szybka dobra odpowiedź daje premię (jej okno też rośnie z `"time"`). Ścieżki wyjaśniające nie mają zegara.
- **Trudność i praca:** dwie liczby dziesiętne, 1 = zwykłe pytanie (bez podania: 1), zakres 0,2–10: `"difficulty"` — jak trudno *znaleźć* odpowiedź, `"time"` — ile to *pracy*. Dobra odpowiedź jest warta zwykłe punkty × `"difficulty"` × `"time"`: 0.8 dla łatwiejszego od reszty, 1.3–1.5 dla kilku kroków myślenia, pułapki, połączenia dwóch miejsc, 2 i więcej tylko dla kilku najtrudniejszych; długie, ale proste = samo `"time"`. Większość pytań zostaw bez jednego i drugiego. Zmienia to tylko punkty, nigdy wiedzę ani drogę przez wieże.
- **Laboratorium = arkusz, na mapie ruina, którą uczeń odbudowuje.** Każde laboratorium, w każdym przedmiocie, małe czy duże, to na mapie ten sam dom: 0 ruina (połamane mury, gruz, trawa), 1 uprzątnięte, 2 fundament, 3 rusztowanie, 4 pół murów, 5 mury, 6 otwory, 7 więźba, 8 dach, 9 okna i drzwi, 10 gotowe (światło w oknach, dym, flaga, drzewa); grafika uproszczona (mapa 2D) ma jeden znak w trzech stanach: ruina (0), budowa (1–9), gotowe (10). **Etap przesuwają tylko ukończone zadania tego arkusza** (ukończone tak, jak liczy je sam arkusz, np. przy `"complete": "correct"` dopiero wtedy, gdy każde pytanie jest dobrze): ukończona część zadań **wg ich wagi** (`"weight"` zadania, domyślnie 1 — ta sama waga co w ocenie) w dziesiątych, w dół; pierwsze ukończone zadanie daje co najmniej etap 1, etap 10 dopiero, gdy wszystko zrobione. Wiedza w wieżach, powtórki i blednięcie go nie zmieniają; co zbudowane, zostaje (najwyższy etap jest zapamiętany przy uczniu, na każdym urządzeniu, także gdy arkusz dostanie później więcej zadań). Przy kilku zadaniach jedno daje kilka etapów naraz — mapa buduje je po kolei, gdy uczeń znów na nią patrzy (przy ograniczonym ruchu od razu). **Autor nic do tego nie pisze** — ani wyglądu, ani etapów; więcej zadań to drobniejsze kroki budowy, zadanie o większej wadze to większy krok. Na mapie nie widać nic z treści laboratorium: mówi o nim nazwa. Dla stopnia 4 laboratorium jest ukończone przy etapie 10; liczy się dla najniższego regionu, który obejmuje wszystkie wieże, których potrzebuje, a region z laboratoriami ma stopień 4 dopiero, gdy wszystkie stoją gotowe. **Każde zadanie niech sprawdza komputer:** pytanie z poprawną odpowiedzią i "group" (kroki, `final`, wzór; "scope": "worksheet") albo praca na stole, którą ocenia sam (`"goal"`, `"check"` albo `"criteria"`; guide-workspaces 18) — zadanie bez jednego i drugiego zgłasza `fortress.noCheck` (kod zachowuje dawną nazwę; arkusz z `"use"` sprawdza się po rozpisaniu z zestawami świata). Do laboratorium prowadzi droga od każdej wieży, której potrzebuje; **wejść można zawsze** — podchodząc bliżej, a kto wychodzi, wraca tam, skąd podszedł (§9.1).
- **Pomocnicy:** grupa postaci z `settings.helpers` jest związana z **odcinkami**; uwalnia ją raz `freedBy` (krótka pierwsza historia), potem wędruje po wyspie; bąbelki stoją tam, gdzie zaczyna się jej następna historia, a bez potrzebnej wiedzy czekają szare z „najpierw: …”. Odcinki muszą łączyć wieże (inaczej `helper.noTowers`).
- **Sprawdzenia autora.** Mapy — ostrzeżenia `check_import` dla bazy z "mapHints" i panel „Sprawdzenie mapy (dla autorów)” (§11.4): `regionLoose`. Świata — `get_world_checks` i „Kontrola świata” (nic nie blokują): `helper.noTowers`; `fortress.noCheck`; `mistakeTag.noHelp` (znacznik błędu bez pomocy); `question.untaught` i `question.noPath` (pytanie, którego żadna ścieżka nie uczy). `get_world_checks` nie podaje sprawdzeń mapy.

### 12a. Strażnicy wiedzy: co pisze autor (2026-12-24)

Na każdej niezdobytej wieży regionu stoi Strażnik wiedzy; jego światełka to pytania, których jeszcze brakuje. Autor pisze do tego tylko dwie rzeczy, obie nieobowiązkowe:

- **`"covers"` przy pytaniu** — łatwiejsze pytania, które dobra odpowiedź na nie już zawiera (`"covers": ["@q-ojciec-izaaka"]` przy „Jak Józef jest spokrewniony z Abrahamem?”). Dobra odpowiedź gasi wtedy także ich światełka, również u innych strażników. Bez `"covers"` odpowiedź liczy się tylko dla własnego pytania; aplikacja nigdy nie zgaduje tego z wymagań wież. Dwa pytania z tym samym `"fact"` już liczą się jako jedno. Kiedy pytanie naprawdę zawiera inne: guide-parts §3a. Ostrzeżenia: import i `preview.covers` w kontroli świata.
- **Osoby opowieści z kłódką** — "needs" z wieżami i pytaniami, "before" / "welcome" (§5c). Kontrole: `story.needsKind`, `story.sayLong`.

## 13. Usunięte: drogi do pytań ("paths", 2026-12-20)

Drogowskazów „?” już nie ma: kto przychodzi z pytaniem, wybiera opowieść (jej pytanie prowadzące, §11.1) albo wieżę („Prowadź mnie tutaj”). Nie zapisuj "paths" w imporcie. Starszy plik z "paths" importuje się dalej — lista jest pomijana z informacją (`paths.retired`), a drogi zapisane wcześniej nie są pokazywane; usuwa je najbliższy import całego świata ("wholeWorld": true) albo {"ref": "@…", "remove": true}. Pytanie prowadzące i sens takiej drogi przenieś do opowieści, która idzie przez te wieże.
