# Przewodnik: przestrzeń w prezentacji — jedna kamera przez płaszczyzny w głębi

Stan: 29 listopada 2026. Dotyczy stron w trybie `"mode": "presentation"` (format „page”). Renderer: `presentation/space.ts` i `PresentationView.tsx`; import i podgląd czytają dokładnie to, co opisane niżej.

## 1. Model w jednym zdaniu

Scena może mieć **przestrzeń** (`"space"`): kilka płaszczyzn (obrazów) stojących w różnej **odległości** przed kamerą. Jest **jedna kamera** dla całej prezentacji, sterowana przewijaniem: jedzie do przodu, a wielkość i położenie każdej płaszczyzny wynikają wyłącznie z jej odległości:

```
k  = depth / (depth − kamera)            pozorna wielkość
c' = focus + (c − focus) · k             wszystko rośnie wokół jednego punktu zbiegu
```

Bliska płaszczyzna (mała `depth`) rośnie szybko i ucieka za krawędzie ekranu, daleka prawie stoi. Nie ma osobnej animacji żadnego obrazu — jest tylko ruch kamery. Przewijanie do tyłu cofa kamerę; zatrzymanie przewijania zatrzymuje ją w tym miejscu (każda pozycja daje zawsze ten sam obraz).

## 2. Oś czasu: spoczynek i jazda

- Każda scena ma `"steps"` kroków; między scenami jest jedna jednostka przejścia (jak w każdej prezentacji).
- Scena **spoczywa** przez wszystkie swoje kroki: kamera stoi w punkcie 0 tej sceny i płaszczyzny są dokładnie tam, gdzie je opisano (`x`, `y`, `w` = kompozycja „w spoczynku”). Kroki zmieniają tylko teksty — nikt nie zostaje zawieszony w połowie jazdy.
- Kamera jedzie **tylko w zmianie** do następnej sceny: odległość `"travel"` tej sceny (domyślnie: do bramy, inaczej 60 % drogi do głównego obiektu), po krzywej `move.ease` następnej sceny (§4a), w czasie `duration` następnej sceny.
- Następna scena zaczyna się dokładnie tam, gdzie kamera wtedy jest — dlatego ruch jest ciągły przez granice scen.
- Klawisze, gesty, kropki nawigacji i „#scena” w adresie skaczą na tę samą oś (to ta sama nawigacja co zawsze — nie ma drugiego systemu).

## 3. Płaszczyzny

```json
"space": {
  "planes": [
    { "image": "page-image:@krajobraz", "role": "back", "depth": 6000, "clean": true },
    { "image": "page-image:@kosciol", "role": "subject", "depth": 1500, "x": 50, "y": 57, "w": 12, "tall": { "w": 26 } },
    { "image": "page-image:@galezie", "role": "near", "depth": 260, "x": 50, "y": 50, "w": 130, "h": 125, "tall": { "w": 260 } }
  ]
}
```

| klucz | znaczenie |
|---|---|
| `image` | `page-image:@klucz` (z listą `"images"`), `page-image:<id>`, `https://…` albo `/…`. Bez poprawnego obrazu płaszczyzna odpada (import to mówi). |
| `role` | `back` — daleki plan; **kryje cały ekran** (jak `object-fit: cover`) i nigdy nie jest mniejszy niż ekran. `subject` — cel jazdy (domyślny punkt zbiegu). `near` — pierwszy plan, mija kamerę. |
| `depth` | odległość przed kamerą w spoczynku sceny, 10–100 000. Domyślnie back 4000, subject 1500, near 300. Liczy się tylko stosunek: `near` < `subject` < `back`. |
| `x`, `y`, `w`, `h` | środek i wielkość w % sceny w spoczynku; `h` pominięte — według proporcji obrazu. Płaszczyzna kryjąca (`back` albo `"cover": true`) je pomija. |
| `crop` | gdzie siedzi wycinek płaszczyzny kryjącej („50% 60%”, „left”) — na wąskim ekranie decyduje, co zostaje w kadrze. |
| `cover` | `true` — płaszczyzna kryje ekran także przy innej roli. |
| `opacity` | 0–1, domyślnie 1. |
| `clean` | `true` — dalekie zdjęcie **bez** głównego obiektu (czysta płyta). Tylko wtedy wycięty `subject` może stać przed nim, bez podwójnego obrazu. |
| `gate` | otwór — patrz §5. |
| `tall` | `{ x, y, w, h, crop }` na pionowym ekranie (telefon). |

Na poziomie `space`: `"focus": {x, y}` — punkt zbiegu w % sceny (domyślnie: otwór bramy, inaczej `subject`, inaczej środek); `"travel"` — droga kamery; `"tall": {"focus": {…}}`.

Najwyżej 8 płaszczyzn na scenę. Kolejność rysowania wynika z `depth` (dalsze pod spodem), nie z kolejności na liście.

**Płaszczyzna, którą kamera mija:** przy powiększeniu ×7 zaczyna znikać, przy ×14 już jej nie ma (kamera ją minęła). Gałęzie i filary wychodzą więc poza ekran wcześniej, niż zgasną.

## 4. Przejście między przestrzeniami: `"change": "travel"`

Scena, która ma przestrzeń i następuje po scenie z przestrzenią, powinna mieć `"change": "travel"`. Kamera jedzie wtedy dalej bez przerwy. Są dwa rodzaje:

1. **Przez bramę** (poprzednia scena ma płaszczyznę z `gate`): następna scena leży **za otworem w tej samej przestrzeni**. Widać ją przez otwór, gdy scena z bramą jest już cała; kamera wjeżdża w otwór, brzegi bramy wychodzą poza ekran, nic nie przenika. To jest przejście „przez portal do nawy”.
2. **Bez bramy:** obie przestrzenie jadą dalej do przodu, a nowa **przenika nad starą** w czasie jednej jednostki przejścia (stara zostaje cała pod spodem, nie robi się przezroczysta). Daleki plan nowej kryje ekran od początku, więc nie widać pustych brzegów. Zrób to w momencie, gdy cel starej sceny wypełnia już dużą część ekranu, a nowa zaczyna się od tego samego miejsca (np. kościół zbliżony → fasada): ustaw `travel` starej sceny na ok. 0,8–0,85 `depth` jej `subject`.

Teksty (moduły z `"show"`) to **warstwa interfejsu**, nie część przestrzeni: przy `travel` tekst wychodzącej sceny znika w pierwszych 35 % przejścia, tekst nowej pojawia się od 60 % — dwóch tekstów nigdy nie ma naraz. Nie skalują się w perspektywie. Ich miejsca, `arrive`, przyciski i nawigacja działają jak zawsze.

Po ostatniej scenie przestrzeni (np. przed zapisami) użyj zwykłego przejścia (`"fade"`, `"dissolve"`): kamera dojeżdża swoją drogę, a spokojna scena bez `space` przenika nad nią. Brama nie jest wtedy otwierana (tabernakulum zostaje zamknięte — po prostu nie dawaj mu `gate`).

## 4a. Jazda: krzywa, wzrost, przenikanie, nawigacja

Jak biegnie jazda DO sceny z `"change": "travel"` — w `space.move` TEJ (nadchodzącej) sceny; bez `move` obowiązują wartości domyślne:

```json
"space": { "planes": [ … ], "move": { "ease": "smoother", "grow": 0.1, "blend": { "from": 0.25, "to": 0.85 } } }
```

| klucz | znaczenie |
|---|---|
| `ease` | krzywa kamery: `smoother` (domyślnie — najłagodniejszy start i dojazd: zerowa prędkość i zerowe przyspieszenie na obu końcach), `smooth`, `sine`, `linear`. Jest symetryczna — w przód i w tył wygląda tak samo. |
| `grow` | cała nadchodząca przestrzeń (wszystkie jej płaszczyzny jako jedna grupa, nigdy teksty ani przyciski) rośnie w czasie jazdy o tyle wokół swojego punktu zbiegu (0–0,4, domyślnie 0,1 = 10 %) i **tak zostaje** — bez cofnięcia na końcu; następna jazda zaczyna się z tego stanu. Nigdy nie jest mniejsza niż 1, więc ekran zostaje pokryty. Działa tylko bez bramy (za bramą przestrzeń już jedzie razem z kamerą). Kompozycję w spoczynku pisz więc z myślą, że po przyjeździe jest o `grow` większa wokół `focus`. |
| `blend` | między którymi częściami jazdy (0–1) nowa przestrzeń przenika nad starą (domyślnie 0,25–0,85): najpierw widać głębię odchodzącej, potem nowa staje się dominująca, a dojeżdża już cała. |

**Czas** jazdy to `"duration"` nadchodzącej sceny (ms, domyślnie 2200 przy `travel`). Jazda biegnie w czasie równo, a kształt nadaje jej tylko `ease` — nie przenosi szarpnięcia ręki.

**Równo dla oka:** wielkość płaszczyzny to depth / (depth − kamera), więc przy równym ruchu kamery obraz rósłby pod koniec coraz szybciej. Krzywa działa więc na logarytmie wielkości płaszczyzny odniesienia (`subject`, inaczej najdalszej): obraz rośnie równo, a `ease` sam decyduje o łagodnym starcie i dojeździe. Wszystkie płaszczyzny dalej wynikają z tej jednej kamery.

**Nawigacja** — w `show`: `"navigate": "scenes"` — jeden gest (kółko, trackpad, palec, klawisz, kropka) wykonuje cały krok albo całą zmianę sceny, która dojeżdża sama do spoczynku; dalszy rozpęd trackpada jest połykany, aż ręka się zatrzyma. `"scroll"` (domyślnie) — swobodnie przez kroki, między scenami i tak skok. Dla prezentacji z przestrzenią zalecane `"scenes"`.

## 5. Brama

```json
{ "image": "page-image:@fasada", "role": "back", "depth": 1200, "crop": "50% 60%",
  "gate": { "shape": "arch", "x": 50, "y": 64, "w": 16, "h": 36 } }
```

- `gate` opisuje otwór w % **obrazu** (nie ekranu): środek `x`, `y`, szerokość `w`, wysokość `h`; `shape`: `rect`, `arch` (prosty dół, półkole u góry), `ellipse`. Aplikacja przelicza go według wycinka (`crop`) na każdym ekranie — na telefonie otwór zostaje na drzwiach.
- Przez otwór widać następną scenę; wszystko, co w tej scenie stoi **głębiej** niż brama, ma ten otwór wycięty (nie zasłoni widoku).
- `travel` sceny z bramą domyślnie = `depth` bramy: kamera przejeżdża przez otwór dokładnie w spoczynku następnej sceny.
- Brama to najczęściej sama płaszczyzna `back` (fasada na cały kadr); może to też być osobny wycięty portal (`subject`) przed dalszym zdjęciem — wtedy dalsze zdjęcie ma otwór wycięty automatycznie.
- Jedna brama na scenę; następna scena musi mieć `space` i `"change": "travel"`.

## 6. Ekrany: szeroki i pionowy

- Płaszczyzny kryjące zawsze wypełniają ekran; o tym, co widać na telefonie, decyduje `crop` (albo `tall.crop`).
- Wycięte obiekty dostają na telefonie własne `tall` (zwykle większe `w`, żeby cel nie był malutki).
- Punkt zbiegu na telefonie: `space.tall.focus` (domyślnie liczony z bramy/obiektu po przeliczeniu).
- Pierwszy plan (`near`) musi wychodzić poza ekran przynajmniej jedną krawędzią na **obu** ekranach — na pionowym zwykle `tall.w` 250–300.

## 7. Mniej ruchu (prefers-reduced-motion)

Kamera stoi w spoczynku każdej sceny (kompozycja z `x`, `y`, `w`), `travel` zamienia się w przenikanie, bramy się nie otwierają, `grow` nie działa. Treść i nawigacja są te same.

## 8. Przygotowanie obrazów

Najważniejsze: **nie animuj nieodpowiednich obrazów — przygotuj odpowiednie.**

1. **Daleki plan (`back`)** — zdjęcie na cały ekran, szersze niż 16:9 (np. 2400×1350) z marginesem na wycinek pionowy; najważniejsze w środkowej 1/3 szerokości. Jeśli przed nim ma stać wycięty cel, zdjęcie musi być **czystą płytą bez tego celu** (`"clean": true`) — inaczej obiekt jest dwa razy.
2. **Alternatywa bez wycinania:** pomiń osobny `subject` i niech kamera zbliża się do samego zdjęcia (`focus` na celu w zdjęciu, `travel` 0,5–0,8 `depth`). Tak nic nie „pływa”.
3. **Cel (`subject`)** — PNG z przezroczystym tłem, perspektywa i światło jak na zdjęciu, dolna krawędź „posadzona” (cień, śnieg) — inaczej wygląda jak naklejka.
4. **Pierwszy plan (`near`)** — PNG z przezroczystym tłem, w proporcjach ekranu, którego treść **dotyka krawędzi obrazu tylko tam, gdzie obraz wychodzi poza ekran** (gałęzie wchodzą z rogów, filary z boków). Nigdy treść ucięta prostą krawędzią w środku kadru. Lekko rozmyty (głębia ostrości).
5. **Brama** — fasada na cały kadr, z drzwiami w znanym miejscu (podaj ich prostokąt w % obrazu). Otwór może być zamalowany — aplikacja go wycina; jeśli sam portal jest osobnym PNG, otwór niech będzie przezroczysty.
6. **Kolejna przestrzeń za bramą** — jej daleki plan ma punkt zbiegu (np. ołtarz) w środku otworu bramy poprzedniej sceny: perspektywa obu zdjęć z tej samej osi.
7. **Przejście bez bramy** — ostatni kadr starej sceny (powiększony cel) i pierwszy kadr nowej powinny pokazywać to samo z podobnej odległości i osi (np. kościół z bliska ↔ fasada).
8. Mapy głębi, maski i osobne kompozycje na telefon **nie są potrzebne**: głębię daje `depth` płaszczyzn, maskę — `gate`, telefon — `crop`/`tall`.

Do „Traditio viva” (krajobraz → kościół → nawa → ołtarz → tabernakulum → zapisy → kontakt):

| scena | płaszczyzny | przejście do następnej |
|---|---|---|
| krajobraz | `back` krajobraz **bez kościoła** (`clean`), `subject` kościół-PNG, `near` gałęzie | bez bramy, gdy kościół jest duży (`travel` ≈ 0,85 × depth kościoła) |
| kościół | `back` fasada na cały kadr z `gate` na portalu; `near` mur/gałęzie | przez bramę |
| nawa | `back` nawa z punktem zbiegu na ołtarzu (`clean`, bez ołtarza) albo bez `subject`; `near` filary i ławki | bez bramy, gdy ołtarz wypełnia kadr |
| ołtarz | `back` otoczenie ołtarza; `near` świeczniki | bez bramy |
| tabernakulum | `back` tabernakulum z otoczeniem, `near` wieczna lampka; **bez** `gate` | `"dissolve"` albo `"fade"` do zapisów |
| zapisy, kontakt | bez `space`; tło warstwą (`layers`) tekstury | zwykłe |

Z obecnych plików: `01–05-cel.png` dają sens tylko przy czystych płytach (01–05 bez celu) — inaczej użyj samych zdjęć bez wycięć. `02-cel.png` (portal) jako brama potrzebuje znanego prostokąta drzwi; prościej: `02-kosciol.jpg` jako `back` z `gate`.

## 9. Kontrole (import, podgląd, MCP)

Import i `check_page` mówią: brak dalekiego planu kryjącego ekran; dwie bramy w scenie; `travel` krótsze niż brama; brama bez następnej przestrzeni z `travel`; scena z przestrzenią po scenie z przestrzenią bez `travel` (informacja); kamera jedzie ≥ 90 % do celu bez bramy; `near` kończy się wewnątrz ekranu (szeroko albo `tall`); `near` dalej niż cel; wycięty cel na zdjęciu, które nie jest `clean`; płaszczyzna bez obrazu albo bez `depth`; `move` w scenie bez `travel`; `grow` poza 0–0,4; `blend.from` po `blend.to`; nieznane `ease` albo `navigate`.

`preview_motion` (MCP recreatio-preview) pokazuje klatki pośrednie każdego przejścia i każdego kroku, a w części „Spatial planes per frame” — dla każdej klatki każdą widoczną płaszczyznę (`scena.płaszczyzna rola ×powiększenie`) i problemy: brak kryjącego tła, nie wczytany obraz, `near` z widocznymi krawędziami, teksty dwóch scen naraz. Używaj go z `imagesDir` (pliki o nazwach kluczy) na `desktop` i `phone`.

## 10. Ograniczenia

- Ruch kamery tylko do przodu, wzdłuż jednej osi (bez skrętów i przesunięć bocznych); punkt zbiegu jest stały w scenie.
- Płaszczyzny są płaskie (2,5D) — brak paralaksy wewnątrz jednego obrazu.
- Otwór bramy jest kształtem prostym (prostokąt, łuk, elipsa).
- Najwyżej 8 płaszczyzn na scenę, 1 brama.
- Przestrzeń nie łączy się ze wspólnym tłem `show.backdrop` (używaj płaszczyzn `back`).

## 11. Minimalny przykład (jedna przestrzeń)

```json
{
  "format": "recreatio/page", "version": 1, "path": "przyklad/las", "title": "Las", "mode": "presentation",
  "images": [
    { "key": "las", "label": "Las", "description": "Daleki plan lasu na cały kadr, czysty, ścieżka w środku" },
    { "key": "chata", "label": "Chata", "description": "Chata na przezroczystym tle, w perspektywie zdjęcia" },
    { "key": "paprocie", "label": "Paprocie", "description": "Paprocie wchodzące z dolnych rogów, przezroczyste, 16:9" }
  ],
  "show": { "format": "screen", "nav": "dots", "scenes": [
    { "key": "las", "label": "Las", "steps": 3, "hint": "Przewiń",
      "space": { "planes": [
        { "image": "page-image:@las", "role": "back", "depth": 5000, "clean": true },
        { "image": "page-image:@chata", "role": "subject", "depth": 1600, "x": 50, "y": 58, "w": 14, "tall": { "w": 34 } },
        { "image": "page-image:@paprocie", "role": "near", "depth": 280, "x": 50, "y": 60, "w": 130, "h": 90, "tall": { "w": 280 } }
      ] } },
    { "key": "koniec", "label": "Zapisy", "change": "dissolve", "colors": { "ground": "#14130f" } }
  ] },
  "modules": [
    { "id": "tytul", "kind": "text", "size": { "colSpan": 3, "rowSpan": 1 }, "show": { "places": { "las": { "x": 50, "y": 18, "w": 50, "max": 36 } }, "skin": "plain", "type": "display", "align": "center" }, "config": { "title": "Chata w lesie" } },
    { "id": "zapisy", "kind": "text", "size": { "colSpan": 3, "rowSpan": 3 }, "show": { "places": { "koniec": { "x": 50, "y": 50, "w": 60, "max": 34 } }, "skin": "panel", "type": "heading" }, "config": { "title": "Zapisy", "body": ["Napisz do nas."] } }
  ]
}
```

## 12. Pełny przykład dwóch przestrzeni z bramą

Format MCP **„example-space-page”**: krajobraz (czysta płyta, wycięty kościół, gałęzie) → przenikanie w ruchu do fasady → **przez portal** do nawy (ołtarz, filary) → spokojne zapisy. To ten sam dokument, który sprawdza `app-space-check` i który pokazano w `preview_motion` na komputerze i telefonie.

## 13. Kolejność pracy

1. Zaplanuj oś: sceny, ich `steps`, które przejścia idą przez bramę, a które przenikają w ruchu.
2. Ustal obrazy wg §8 i ich klucze w `"images"`.
3. Napisz `space` każdej sceny: najpierw `back`, potem `subject`, na końcu `near`; `tall` dla telefonu.
4. `check_page` → popraw ostrzeżenia przestrzeni.
5. `preview_motion` z `imagesDir` na `desktop` i `phone` — oglądaj klatki pośrednie i „Spatial planes per frame”.
6. Teksty: krótkie, w górnej albo dolnej części kadru, nie na osi jazdy.
