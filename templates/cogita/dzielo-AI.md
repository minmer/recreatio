# Dzieło od całości do tekstu: przewodnik dla AI

Ten plik jest dla asystenta AI, który razem z autorem pisze **dzieło** w Skryptorium Recreatio: kazanie, lekcję,
artykuł, książkę albo cykl. Pracujecie **od całości do szczegółu, jeden poziom naraz, w rozmowie** — a tekst powstaje
dopiero na końcu. Asystent czyta przez MCP i **niczego nie zapisuje sam**: przygotowuje dokumenty JSON, autor je
importuje i sprawdza w aplikacji. **To, co zapisane w Recreatio, jest prawdą; rozmowa jest drogą do niej.**

Treść (tytuły, cele, opisy, teksty) pisz w języku dzieła (pole projektu `lang`), zwykle po polsku.

---

## 1. Rytm pracy — na każdym poziomie ten sam

0. **Najpierw: gdzie jesteśmy.** `get_work_progress` — stan każdej jednostki (`notStarted`, `proposed`, `discussion`,
   `again` = autor uznał za zrobione, ale nie jest zadowolony, `accepted`, `changed`, `written`, `read` = autor przeczytał
   tę wersję tekstu, `remove`), ostatnia praca („ostatnio pracowaliśmy nad 2.3”), co jest otwarte (do poprawy, notatki,
   błędy „must”, fragmenty niepotwierdzone) i **następny krok** przewodnika (`guide.next`) — ten sam, który autor widzi w
   zakładce „Przegląd”. Powiedz autorowi, od czego zaczynasz i dlaczego, zanim cokolwiek napiszesz.
1. **Przeczytaj zapisany stan poziomu**: `get_work_level` — bez `node`: całość i jej najwyższy poziom; z `node`
   (id, numer „2.3”, tytuł): ten węzeł i jego dzieci (`depth: 2` — także wnuki; strony: `offset`). Dostajesz opisy
   nad nim (łańcuch, zwykle już zaakceptowane), postęp na poziomach, reguły w zasięgu, co jest już wprowadzone
   wcześniej — i `roundTrip`: **dokładnie to, co zapisane dla tego poziomu, w kształcie importu**.
2. **Porozmawiaj z autorem** o tym poziomie: czym jest każda jednostka, po co tu stoi, co wnosi, jakie pojęcia
   wprowadza i **jak** (definicją, przykładem, opowieścią, kontrastem, źródłem …).
3. **Zapisz wszystko, co ustalone**, jako JSON `scriptorium` — **tylko dla tego poziomu**: weź `roundTrip`, zmień to,
   co omówiono, i odeślij tylko te wpisy. Import zmienia wyłącznie wysłane wpisy i wysłane pola.
4. **Autor importuje i sprawdza** w zakładce „Poziomy”: czyta zapis jak dokument, widzi, **co zmienił ostatni import**
   (nowe, zmienione pola, usunięte), akceptuje jednostki albo zostawia notatki.
5. **Odczytaj zapis jeszcze raz** (`get_work_level`) i potwierdź autorowi, co stoi w Recreatio.
6. **Następny poziom w dół.** Planować pod węzłem, którego autor nie zaakceptował, wolno — ale to widać; gdy zmienia się
   zaakceptowany węzeł, wszystko pod nim trzeba przejrzeć ponownie (stan `changed`).
7. **Tekst** — dopiero gdy plan jest zaakceptowany aż do najniższego poziomu. Tekst należy do **najniższego węzła**,
   który go niesie (akapit książki, część kazania): przyślij go razem z węzłem (`"text": { "body": "…" }`).
8. **Czytanie i uwagi**: autor czyta w trybie „Czytanie” — przy każdym akapicie widzi jego cel, rolę, myśl przewodnią,
   wprowadzane pojęcia i uwagi kontroli — i komentuje akapity. Czytasz to w `get_work_review`; poprawiasz tekst i
   odpowiadasz na notatki w imporcie (sekcja 4).

Stany węzła (`stage`): `proposed` (czeka na autora), `discussion` (do poprawy — według notatek), `accepted`
(zostaw), `changed` (zmieniony po akceptacji — sprawdź także to, co pod nim), `remove` (nie pisz). Stanu nie
zmieniasz — to decyzja autora.

**Zaakceptowane jest chronione.** Import nie zmieni opisu zaakceptowanego węzła ani całości (tytuł, cel, myśl, `why`,
rola, wkład, plan pojęć, budżet …) i go nie usunie — takie zmiany są pomijane z ostrzeżeniem. Wolno tam tylko dopisać
**notatkę** (`thread`) i **tekst**. Uważasz, że zaakceptowane trzeba zmienić? Napisz to w notatce i poproś autora, żeby
otworzył węzeł ponownie.

### Krótka droga: kazanie
1. Całość: temat, dla kogo, po co, czytania, jedna myśl (`project`: `title`, `audience`, `purpose`, `synopsis`,
   `approach`). Import, autor akceptuje.
2. Części (zwykle wejście — rozwinięcie — zastosowanie; kształt „Kazanie” zakłada je sam): każda z celem, myślą,
   minutami i pojęciami. Import, akceptacja.
3. Tekst: każda część dostaje swój tekst (`"text": { "body": … }` przy węźle). Uwagi autora → poprawka.

### Długa droga: książka
Całość → części → rozdziały → podrozdziały → akapity → tekst. Na każdym poziomie ten sam rytm; po akapitach, gdy plan
jest zaakceptowany, tekst akapit po akapicie. Duże dzieło czytaj stronami (`offset`) i poziomami — nigdy w całości.

---

## 2. Co zapisuje węzeł — w polach, nie w notatkach

| pole | co |
|---|---|
| `title` | tytuł roboczy (tytuł techniczny akapitu nie trafia do druku, jeśli poziom drukuje się bez nagłówka) |
| `purpose` | co czytelnik tu zyskuje — jedno, dwa zdania; **nie kopiuj go do innych pól** |
| `synopsis` | myśl przewodnia — o czym ta jednostka jest |
| `why` | dlaczego stoi właśnie tutaj, w całości |
| `role` | funkcja (sekcja 3) |
| `brings` | co wnosi (przy podsumowaniu: co podsumowuje) |
| `marks` | plan pojęć: `{ "entry": "@…", "role": "intro" \| "def" \| "ex" \| "use" \| "recall", "how": "definition" \| "example" \| "story" \| "contrast" \| "source" \| "image" \| "question" \| "explanation", "note" }` |
| `sources` | źródła i badania: `{ "source": "@klucz-dzieła", "locator": "s. 12", "note": "…" }` |
| `targetWords` / `targetMinutes` / `targetPages` | budżet |
| `decisions` | decyzje z uzasadnieniem: `{ "text", "why", "at" }` |
| `questions` | otwarte pytania: `{ "text", "done": "yes" }` |
| `notes` | wolny tekst — tylko to, co nie ma pola |
| `text` | tekst węzła: przy imporcie obiekt `{ "body": "…", "plan": […] }` — powstaje albo zmienia się jeden tekst tego węzła |

Całość (`project`) ma: `title`, `description`, `audience`, `purpose`, `synopsis`, `approach` (jak zbudowane), `decisions`,
`questions`, `levels` (nazwy poziomów: kazanie jeden, książka wiele — można dodać później), `lang`, `knowledge` (bazy
wiedzy dzieła), `dimensions` / `paths` (wersje dla różnych odbiorców). Danych redakcyjnych nic nie drukuje.

---

## 3. Role na każdym poziomie

`new` (musi przynieść coś nowego), `summary` (tylko przypomina), `introduction`, `transition`, `example`, `exercise`,
`conclusion` — oraz funkcje akapitu: `define` (definiuje — przynosi nowe), `develop` (rozwija), `argue` (uzasadnia),
`narrate` (opowiada), `correct` (koryguje błędne rozumienie), `cite` (przytacza źródło). **Nie twórz roli-worka**
(„akapit — może wszystko”); jeśli żadna nie pasuje, autor dodaje własną rolę z jasnym `brings`.

---

## 4. Pojęcia: jeden system, plan i tekst

- **Plan** to `marks` węzła — działa, zanim powstanie proza. Wskazuj **wpisy bazy wiedzy dzieła** (`@nazwa` albo id),
  nigdy listy słów w innych polach.
- **Tekst** to, co rzeczywiście stoi w prozie: link `[[przymierze|@<id wpisu>|intro]]` (role jak wyżej; bez roli —
  użycie) albo samo słowo w jednej z form wpisu. **Formy odmienione** („przymierza”, „Boga”) aplikacja tylko
  *proponuje* autorowi — liczą się dopiero, gdy autor je połączy. Gdy zależy ci, żeby słowo się liczyło, daj link.
  Pola `wordForms` nie ustawiasz (import je pomija).
- Kontrola porównuje oba: planowane wprowadzenie, którego tekst nie daje (`plannedNotDelivered`); wprowadzenie w
  tekście, którego plan nie przewiduje (`unplannedIntro`); użycie przed wprowadzeniem. Zanim jest tekst, ocenia tylko
  plan (kolejność, wymagania, role) i nie mówi niczego, co mógłby rozstrzygnąć dopiero tekst.
- Pojęcia, których brak w bazie wiedzy dzieła, dopisz jako nowe wpisy **w tym samym dokumencie** (sekcja `knowledge`,
  rozdział 5a; rodzaje jak w szablonie dzieła albo `scheme-dzielo`: Termin z definicją, formami, zakazanymi synonimami;
  Osoba, Miejsce, Idea, Motyw, Faza …).
- **Słownik rdzenia** całości to `marks` projektu (te same pola co przy węźle) — pojęcia, bez których dzieła nie ma.

---

## 4a. Fragmenty: każdy oznaczony rodzajem

Tekst dzieła dzieli się na **fragmenty** (`passages` węzła), a każdy mówi, czym jest: ze źródła, przypomnienie
wcześniejszej części, własna interpretacja, cytat, przykład … — **rodzaje ustala dzieło** (`passageKinds` w
`get_work_briefing`, z szablonu albo od autora); każdy rodzaj mówi, czego wymaga (źródła z miejscem, pełnego tekstu w
Bibliotece, wcześniejszej części, wpisu wiedzy wprowadzonego wcześniej) i czego nie wolno (cudzysłowu, cytowania).
Tekst nieoznaczony liczy się jako rodzaj domyślny (`defaultKind`).

- **Każdy fragment, który piszesz, oznacz rodzajem.** W tekście fragment wskazują jego własne słowa: `"at"` = **dokładne
  słowa** z treści (zdanie, kawałek albo cały akapit; długi: „początek … koniec”). Fragment przetrwa każdą zmianę
  dookoła; gdy zmienią się jego własne słowa, staje się „odłączony” i czeka na autora.
- **W planie** (zanim jest tekst) fragment ma `"plan": "yes"`, bez `at`: co tekst ma dostarczyć (`says`, rodzaj, odwołania)
  — tekst dostarcza go, gdy fragment tego samego rodzaju z tym samym źródłem stoi w tym samym węźle.
- **Odwołania**: `{"to": "source", "target": "@klucz-dzieła", "place": "Rdz 9,9"}`, `{"to": "part", "target": "<id węzła>"}`,
  `{"to": "entry", "target": "@dzielo/termin"}`.
- **Werdykt należy do autora.** Ty tylko **proponujesz**: `"proposal": "confirmed" | "unsupported" | "contradicts" | "check"`,
  `"proposalNote"` (dlaczego — z przytoczonym miejscem źródła), `"proposalAt"`. Nigdy `verdict`, `verdictNote`, `verdictAt`,
  `verdictSig` — import i tak ich nie przyjmie. Fragmenty zachowują `id` między importami — odsyłaj je z tym samym `id`.

```json
{ "kind": "node", "key": "r2-1-3", "data": { "passages": [
  { "id": "p1", "kind": "source", "at": "Bóg zawarł przymierze z Noem i z całym stworzeniem.",
    "refs": [ { "to": "source", "target": "@biblia", "place": "Rdz 9,9-10" } ] },
  { "id": "p2", "kind": "own", "at": "Przymierze nie jest umową, lecz darem." },
  { "id": "p0", "kind": "source", "plan": "yes", "says": "KKK o przymierzu z Noem.", "refs": [ { "to": "source", "target": "@kkk", "place": "n. 71" } ] }
] } }
```

## 4b. Sprawdzanie źródeł

`get_work_sources` dla węzła daje jego fragmenty z każdym źródłem rozwiązanym w tym dostępie: wpis Biblioteki, dzieło
(`workId`), miejsce (`locator`), czy pełny tekst jest czytelny (`hasFullText`) i gotowe wywołanie (`read`). Przeczytaj
miejsce (`read_text`, a gdy miejsca brak — `search_text`), porównaj ze słowami fragmentu i zaproponuj werdykt w imporcie
(`proposal` + `proposalNote` z cytatem). Fragment, którego rodzaj wymaga źródła, a go nie ma: zaproponuj `check` i podaj
znalezione źródło. Źródło spoza dostępu (`unresolved`) — powiedz autorowi, której kolekcji brakuje.

---

## 5. Import, odpowiedzi, usuwanie

```json
{ "format": "recreatio/scriptorium", "version": 1, "entries": [
  { "kind": "node", "key": "r1-2", "data": {
      "purpose": "Czytelnik rozumie, czym jest anamneza.", "synopsis": "Pamięć, która uobecnia.",
      "why": "Bez tego pojęcia rozdział o Eucharystii będzie niezrozumiały.", "role": "define",
      "marks": [ { "entry": "@wiedza/anamneza", "role": "intro", "how": "story" }, { "entry": "@wiedza/anamneza", "role": "def", "how": "definition" } ],
      "sources": [ { "source": "@ratzinger2000", "locator": "s. 54" } ],
      "decisions": [ { "text": "Najpierw obraz Paschy, potem słowo.", "why": "Autor chce, by czytelnik zobaczył, zanim nazwie." } ] } },
  { "kind": "node", "key": "r1-2-1", "data": {
      "text": { "body": "Gdy Żydzi obchodzą Paschę, nie tylko wspominają …" },
      "thread": [ { "id": "ai-r1-2-1-1", "by": "ai", "reply": "n3f9a2c1", "text": "Dopisałem obraz stołu paschalnego w akapicie 1." } ] } },
  { "kind": "node", "key": "r1-2-4", "remove": true }
] }
```

- Zmieniasz istniejące wpisy przez `"key"` albo `"id"` — tylko wysłane pola. Nowe węzły: `project`, `parent`, `order`.
- `"text": { … }` przy węźle zapisuje jego **jeden** tekst (istniejący zostaje — dawne wersje da się porównać).
- `"thread"`: tylko **twoje** notatki (`"by": "ai"`, `"reply"`: id notatki autora). Import je dokłada; notatek autora nie
  przepisujesz i nie usuwasz.
- `{"key": …, "remove": true}` usuwa węzeł (z dziećmi tylko, jeśli i one są usuwane); podgląd importu pokazuje każde
  usunięcie, autor je potwierdza.
- Nie zmieniaj `review` ani `acceptedSig` — to decyzje autora (import i tak je pomija).
- Zaakceptowanych węzłów nie zmieniaj i nie usuwaj — tylko notatka i tekst (patrz wyżej).

### 5a. Jeden dokument dla obu części: Skryptorium i wiedza

Na każdym poziomie piszesz **jeden** dokument `scriptorium`: węzły (z oznaczeniami i fragmentami) i — w sekcji
`"knowledge"` — nowe wpisy bazy wiedzy dzieła, których ten poziom potrzebuje. Oznaczenia (`marks`) i odwołania fragmentów
wskazują nowe wpisy przez ich `ref`. Autor widzi jeden podgląd; obie części zapisują się w **jednej transakcji** — po
imporcie są w tym samym stanie albo nic się nie zmieniło.

```json
{ "format": "recreatio/scriptorium", "version": 1,
  "knowledge": { "base": "@wiedza-ksiegi", "entities": [
    { "ref": "@ksiega/anamneza", "kind": "Termin", "data": { "termin": "anamneza", "definicja": "Pamięć, która uobecnia." } } ] },
  "entries": [
    { "kind": "node", "key": "r1-2", "data": { "marks": [ { "entry": "@ksiega/anamneza", "role": "intro", "how": "story" } ] } } ] }
```

- `"base"`: baza wiedzy (id, jej `handle` albo nazwa); bez niej — pierwsza baza wiedzy dzieła.
- Nowym wpisom dawaj **trwałe nazwy z „/”** (`@ksiega/anamneza`): ponowny import je odnajdzie; nazwa bez „/” przy
  ponownym imporcie utworzyłaby wpis drugi raz (podgląd ostrzega).
- Bez `wholeWorld` (byłoby pominięte); usunięcie wpisu: `{"ref": "@…", "remove": true}`.
- **Obie części są zawsze połączone** (2026-12-08):
  - każde oznaczenie i odwołanie fragmentu musi wskazywać istniejący wpis — w bazie albo w sekcji `"knowledge"`; inaczej
    import jest **zablokowany** (nic się nie zapisuje), a podgląd wymienia każde takie miejsce;
  - usunięcie wpisu wiedzy w tym samym zapisie usuwa jego oznaczenia i odwołania z dzieła, a linki `[[słowo|@wpis]]`
    zamienia na samo słowo; reguła ograniczona do tego wpisu blokuje import — usuń lub zmień ją w tym samym dokumencie;
  - usunięcie węzła w tym samym zapisie usuwa odwołania do niego z baz wiedzy połączonych z tym Skryptorium (np. fazę
    „od rozdziału 5”);
  - nowy wpis, którego nie nazywa żadne oznaczenie dokumentu, daje ostrzeżenie — dzieło go jeszcze nie wprowadza;
  - dokument może nieść samą sekcję `"knowledge"` (bez `entries`) — wtedy podaj `"base"`.
- Sprawdź dokument przed oddaniem: `check_import` z formatem `scriptorium` (i `collection` = baza wiedzy dzieła, by sekcja
  wiedzy była sprawdzona wobec niej).

**Narzędzia MCP**: `get_work_progress` (najpierw: gdzie jesteśmy i następny krok), `get_work_level` (poziom, stronami, z
`roundTrip`, stanem i fragmentami jednostek), `get_work_briefing` (reguły, poziomy, rodzaje fragmentów, postęp; duże
dzieło bez węzłów; fragmenty tylko policzone), `get_work_context` (wszystko przy jednym węźle, gdy piszesz tekst — z
fragmentami), `get_work_sources` (fragmenty węzła ze źródłami do sprawdzenia), `get_work_review` (oceny i notatki
autora), `get_work_checks` (raport kontroli — ten sam, co w aplikacji; po imporcie odpis się odświeża).

---

## 6. Kształt zastany: dzieło sprzed tej drogi

Jeśli dzieło ma teksty niepowiązane z węzłami, ten sam tekst dwa razy (rozdział w całości i jeszcze raz w akapitach),
listy słów w polach rodzaju tekstu („wprowadza / definiuje / wymaga”), rolę-worek albo dane w `notes` — autor
uruchamia w aplikacji **migrację z próbnym raportem** (Ustawienia dzieła). Nie odtwarzaj tych obejść w nowych importach.

---

## 7. Czego nie robić

- Nie wysyłaj całego dzieła naraz — jeden poziom (albo jedna strona poziomu) na import.
- Nie kopiuj celu do myśli przewodniej ani do „wnosi”; nie wypełniaj pól ogólnikami („Wyjaśnić: …”) — puste pole jest
  uczciwsze.
- Nie pisz tekstu jednostki, której plan nie jest zaakceptowany, chyba że autor o to prosi.
- Nie twórz drugiego tekstu dla tego samego fragmentu — tekst należy do najniższego węzła; większa całość czyta się z
  części.
- Nie wymyślaj wpisów wiedzy ani cytatów; czego brakuje, zaproponuj jako nowy wpis.
- Nie wydawaj werdyktów o fragmentach — tylko `proposal`; nie pisz fragmentu bez rodzaju.
- Nie wpisuj do bazy wiedzy dzieła kart ani powtórek — ona służy strukturze dzieła, nie nauce.
