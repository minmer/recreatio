# Pytania z części: przewodnik dla KI

Ten przewodnik mówi, jak pisać pytania do bazy wiedzy (Cogita), żeby **każda część pytania liczyła się osobno** i żeby **odpowiedź na jedną kartę liczyła się dla każdej innej karty, która pyta o to samo**. Składnię dokumentu podaje format importu `knowledge-base` (MCP Recreatio: `get_import_format`), wspólne zasady schematów — przewodnik `guide-schemes` (`templates/cogita/schematy-AI.md`).

> **Najpierw „guide-good-world”** (`get_import_format guide-good-world`). W **świecie do nauki** (wieże, ścieżki, opowieści) warianty jednego kroku — pytanie na drodze, jego łatwiejsza wersja po pomyłce, wersje zapasowe — łączy `"group": "<wieża>/<krok>"`, nie `"share"` ani `"fact"` (§3). `"share"` i `"fact"` są dla baz faktów i dla pytań, które mają **część wspólną**: to samo zdanie, tę samą parę, tę samą informację.
 
## 0. Zasady dla KI

1. Piszesz **pytania** (rodzaj `"question"`) jako wpisy w `"entities"` dokumentu `{"format": "recreatio.cogita.course", "version": 1, "name", "entities": [...]}`; każdy wpis ma własny `"ref"` (`"@temat/q-nazwa"`), odniesienia piszesz jako `"@ref"`.
2. **Nie wymyślasz kluczy.** Do części służą tylko: `"show"`, `"share"`, `"fact"` (i `"about"`, który już znasz); do wariantów jednego kroku `"group"`. Wszystko inne liczy aplikacja.
3. Nazwy w `"share"` i `"fact"` są **stałe i opisowe** (`"aussagen-skript-1"`, `"Grunwald 1410"`): ta sama nazwa = ta sama rzecz. Dwie różne rzeczy nigdy nie dostają tej samej nazwy.
4. Odpowiadasz jednym dokumentem JSON i krótkim raportem: jakie zbiory `"share"` i jakie fakty `"fact"` założyłeś i które pytania je dzielą, oraz które pytania mają `"covers"` (i dlaczego).

## 1. Co aplikacja liczy sama — tego nie deklarujesz

- **Pytanie pyta o części; każda część jest faktem.** Odpowiedź mówi o każdej części osobno, wynik karty to średnia części.
- **Części z treści pytania** (nic nie dopisujesz):
  - `"match"` (Połącz w pary) — każda para; wynik: część dobrze połączonych par.
  - `"many"` (Kilka z kilku) — każde zdanie: dobrze, gdy zaznaczone i powinno być, albo pominięte i nie powinno; wynik: średnia zdań. Przykład: 3 zdania, jedno dobrze pominięte, dwa źle → 33 %. Dobre mogą być **wszystkie, kilka albo żadne**; gdy żadne, piszesz `"correct": []`, a dobrą odpowiedzią jest przycisk „Żadna z tych odpowiedzi” (aplikacja pokazuje go zawsze sama — nie dopisuj takiego zdania do `"options"`). Brak `"correct"` to pytanie niedokończone: nie powstanie z niego karta.
  - `"gap"` z kilkoma lukami (`[[słowo]]` kilka razy w tekście) — każde słowo w luce.
- **Jedna odpowiedź liczy się dla każdej karty o tej samej części.** Karta, której wszystkie części zostały właśnie ocenione, dostaje tę ocenę (średnią) — nie wraca od razu, choć sama nie była pytana.
- Pamięć karty, trzy pasma (nieznane / do powtórki / znane) i stos powtórki — jak w `guide-schemes`; części niczego tu nie zmieniają, tylko dostarczają więcej odpowiedzi.

## 2. Co deklarujesz

| Klucz | Gdzie | Co znaczy |
|---|---|---|
| `"show": n` | `match`, `many` | Długa lista: na karcie `n` par / zdań (2–12), **każda para / każde zdanie ma swoją kartę** (ona + `n − 1` losowych innych; na karcie może nie być żadnego dobrego zdania — wtedy dobra odpowiedź to „Żadna z tych odpowiedzi”). Powtórka wraca tylko do części, których uczący się jeszcze nie umie. Bez `"show"`: wszystko na jednej karcie. |
| `"share": "nazwa"` | każde pytanie | Zbiór części: pytania z tą samą nazwą **dzielą te same części** — to samo zdanie (many, truefalse), tę samą parę (match), to samo słowo w luce (gap), ten sam nazwany fakt. Bez `"share"` części należą tylko do tego pytania. |
| `"fact": "nazwa"` | pytanie bez części: `text`, `number`, `date`, `one`, `truefalse`, `order`, `build`… | Jedyna część pytania. Pytania o tym samym fakcie dzielą odpowiedzi (`"Kiedy był Grunwald?"` i `"Co było w 1410?"` z `"fact": "Grunwald 1410"`). Bez `"share"` nazwa obowiązuje w całej bazie. |
| `"fact": "#strona"` | jak wyżej, z `"about"` | Strona wpisu z `"about"` (pierwszego): `"#data"` przy `"about": ["@grunwald"]` to **ten sam fakt, co karta szablonu** z `"asks": [{"of": "this", "facet": "data"}]` o tym wpisie. Tak pytania pisane ręcznie i karty z szablonów liczą się wzajemnie. |
| `"truefalse"` + `"share"` | | Ocena jednego zdania — **to samo zdanie, co w `"many"` z tym samym `"share"`**. Treść zdania: `"fact"` (dokładnie tak, jak w `"options"`), bez niego treść pytania. |

Wynik pytania **zawsze** jest średnią części — nie deklarujesz wag ani punktów.

## 3. Jak decydujesz

| Sytuacja | Co piszesz |
|---|---|
| Kilka zdań do oceny jednym kryterium („Które są twierdzeniami?”, „Które są prawdziwe według tekstu?”) | Jedno `"many"`; przy więcej niż 5 zdaniach `"show": 3`–`4`. |
| Warianty jednego kroku nauki: pytanie na drodze, łatwiejsze po pomyłce, zapasowe (inne liczby, inne zdania, inna forma) | Wszystkie z tym samym `"group": "<wieża>/<krok>"` (2–4 pytania) — liczą się jako jedna jednostka. **Bez** `"share"` i `"fact"`. |
| Kilka pytań, w których stoją częściowo te same zdania | Każda wersja `"many"` z **tym samym** `"share"`; zdania pisane **identycznie** (ten sam tekst = to samo zdanie). |
| To samo zdanie także jako „Prawda czy fałsz” | `"truefalse"` z tym samym `"share"`, `"fact"` = tekst zdania z `"options"`, `"value"` = czy spełnia kryterium. |
| Rok — wydarzenie, pojęcie — definicja (długa lista) | `"match"` z `"show": 4`–`6`; druga lista z częścią tych samych par: to samo `"share"`, pary pisane identycznie. |
| Tekst z kilkoma ważnymi słowami | `"gap"` z kilkoma `[[lukami]]`; inny tekst z tymi samymi słowami w tym samym kontekście: to samo `"share"`. |
| Jedna informacja pytana z dwóch stron (data ↔ wydarzenie, pojęcie ↔ nazwa) | Oba pytania z tym samym `"fact"`. |
| Pytanie o stronę wpisu, o którą pytają też karty szablonów | `"about": ["@wpis"]`, `"fact": "#strona"` (nazwa `facet` z `"asks"` szablonu). |
| Pytanie, które sprawdza coś innego niż jego części (zastosowanie, wniosek) | **Bez** `"share"` i `"fact"` — liczy się tylko samo. |
| Pytanie, na które nie da się dobrze odpowiedzieć, nie znając odpowiedzi na inne, łatwiejsze pytanie | `"covers": ["@łatwiejsze-pytanie"]` — §3a. |

## 3a. Pytanie, które zawiera inne: `"covers"` (2026-12-24)

`"covers": ["@pytanie", …]` przy pytaniu wymienia **łatwiejsze pytania, które dobra odpowiedź na to pytanie już zawiera**. Kto odpowie dobrze, ten zna według aplikacji także te pytania: liczą się jako znane, więc Strażnik wiedzy wieży już ich nie zadaje. Do powtórki wracają jednak wcześniej niż pytania, na które uczący się odpowiedział sam. Zła odpowiedź niczego im nie odbiera. Bez `"covers"` odpowiedź liczy się tylko dla własnego pytania — aplikacja nigdy nie zgaduje tego z wymagań wież.

**Kiedy pytanie naprawdę zawiera inne?** Tylko wtedy, gdy **dobra odpowiedź jest niemożliwa bez znajomości tamtej**.

- „Jak Józef jest spokrewniony z Abrahamem?” (prawnuk: Abraham → Izaak → Jakub → Józef) zawiera „Kto jest ojcem Izaaka?”: kto zna całą linię, zna też to ogniwo.
- „Ile to 12 · 15?” nie zawiera „Ile to 12 · 10?”: można to policzyć inaczej.

```
{ "ref": "@rodzina/q-jozef-abraham", "kinds": ["question"], "data": { "form": "text", "prompt": "Jak Józef jest spokrewniony z Abrahamem?", "answers": ["prawnuk", "jest jego prawnukiem"], "about": ["@rodzina/patriarchowie"], "covers": ["@rodzina/q-ojciec-izaaka"] } },
{ "ref": "@rodzina/q-ojciec-izaaka", "kinds": ["question"], "data": { "form": "text", "prompt": "Kto jest ojcem Izaaka?", "answers": ["Abraham"], "about": ["@rodzina/patriarchowie"] } }
```

**Nie** piszesz `"covers"`:

- dlatego, że **wieże zależą od siebie** — kolejność wież to pola wymagań (`"prerequisite"`) i `"needs"`, nie `"covers"`;
- dla wariantów jednego kroku — wspólne `"group"` (§3) już liczy je jako jedno; dla dwóch pytań o **ten sam fakt** robi to `"fact"` / `"share"` (§2);
- dla pytań, które są tylko o tym samym temacie albo podobne.

Zapis: tylko pytania (nie wieże, nie slajdy), nigdy samo pytanie, bez kół (A zawiera B, a B zawiera A). Aplikacja idzie po łańcuchu (A zawiera B, B zawiera C → dobra odpowiedź na A liczy się też dla C), więc wpisujesz tylko najbliższe łatwiejsze pytania. Import ostrzega przy wpisie, który nie jest pytaniem, przy pytaniu, które wskazuje samo siebie, i przy kole (jedno ostrzeżenie na koło). Nieznana nazwa zatrzymuje import. Kontrola świata pokazuje to samo jako `preview.covers`.

## 4. Przykład

```json
{
  "format": "recreatio.cogita.course", "version": 1, "name": "Aussagen — Skript, Kapitel 1",
  "entities": [
    { "ref": "@logik/q-aussagen-a", "kinds": ["question"], "data": {
      "form": "many", "prompt": "Welche der folgenden Sätze sind Aussagen im Sinne des Skripts?",
      "options": ["„$-5 \\in \\mathbb{N}$”", "„Bitte schließen Sie die Tür.”", "„Wie spät ist es?”", "„$2 + 2 = 5$”", "„Rechnen Sie $3 \\cdot 4$ aus.”", "„Es gibt Außerirdische.”"],
      "correct": [0, 3, 5], "show": 3, "share": "aussagen-kap1" } },
    { "ref": "@logik/q-aussagen-b", "kinds": ["question"], "data": {
      "form": "many", "prompt": "Markieren Sie alle Aussagen.",
      "options": ["„$2 + 2 = 5$”", "„Wie spät ist es?”", "„Jede gerade Zahl größer als 2 ist Summe zweier Primzahlen.”"],
      "correct": [0, 2], "share": "aussagen-kap1" } },
    { "ref": "@logik/q-tf-225", "kinds": ["question"], "data": {
      "form": "truefalse", "prompt": "„$2 + 2 = 5$” ist eine Aussage.", "fact": "„$2 + 2 = 5$”", "value": true,
      "share": "aussagen-kap1" } },
    { "ref": "@hist/q-grunwald-kiedy", "kinds": ["question"], "data": { "form": "date", "prompt": "Kiedy była bitwa pod Grunwaldem?", "answers": ["1410-07-15"], "precision": "year", "fact": "Grunwald 1410" } },
    { "ref": "@hist/q-grunwald-co", "kinds": ["question"], "data": { "form": "text", "prompt": "Jaka bitwa była w 1410 roku?", "answers": ["Grunwald", "bitwa pod Grunwaldem"], "fact": "Grunwald 1410" } }
  ]
}
```

Co z tego wynika: zdanie „$2 + 2 = 5$” stoi w obu wersjach i w pytaniu „Prawda czy fałsz” — gdy uczący się oceni je dobrze w jednym miejscu, pozostałe dwie karty tego zdania nie wracają od razu. Wersja A ma 6 zdań, więc `"show": 3` daje każdemu zdaniu własną kartę; wersja B (3 zdania) zostaje jedną kartą, liczoną zdanie po zdaniu. Dwa pytania o Grunwald dzielą jeden fakt.

## 5. Czego nie robić

- Nie pisz tego samego zdania / pary **różnie** (inne cudzysłowy, spacja, wzór inaczej) w pytaniach z tym samym `"share"` — to wtedy dwie różne części.
- Nie dawaj tego samego `"share"` pytaniom z **innym kryterium** („Które są Aussagen?” i „Które są prawdziwe?”): zdanie „$2 + 2 = 5$” jest Aussage, ale nie jest prawdziwe — to dwa różne fakty, więc dwa różne `"share"`.
- Nie używaj `"fact"` w `"many"`, `"match"` ani w `"gap"` z kilkoma lukami — ich części biorą się z treści.
- Nie dawaj `"show"` krótkim listom (do 4 zdań / par) — jedna karta wystarcza.
- Nie łącz wariantów jednego kroku przez `"share"` ani `"fact"` — do tego jest `"group"`. Starsze światy, które tak robią, są nadal czytane.
- Nie pisz nowych fiszek (`"form": "flash"`) w świecie do nauki — są nadal czytane, ale uczący się ocenia je sam; wybierz formę, którą sprawdza komputer.
- Nie deklaruj wag części, punktów ani własnego sposobu liczenia wyniku — wynik to zawsze średnia części.
- Nie łącz przez `"fact"` pytań, które tylko dotyczą tego samego tematu (do tego służy `"about"`); `"fact"` znaczy: **ta sama informacja**.
- Nie pisz `"covers"` z wymagań wież ani „na zapas”: tylko gdy dobra odpowiedź jest niemożliwa bez znajomości tamtego pytania (§3a).

## 6. Zanim odpowiesz — sprawdź

- Każde `"share"` ma jedno kryterium, a jego zdania / pary są w każdym pytaniu napisane znak w znak tak samo.
- Każde `"truefalse"` z `"share"` ma `"fact"` równe jednemu ze zdań `"options"` tego zbioru, a `"value"` zgadza się z `"correct"` tego zdania.
- Każde `"fact"` zaczynające się od `#` ma `"about"`, a nazwa po `#` to `facet` z `"asks"` szablonu tego rodzaju wpisu.
- Warianty jednego kroku mają wspólne `"group"`, nie `"share"` ani `"fact"`.
- Każde `"many"` ma `"correct"`; gdy żadne zdanie nie jest dobre, stoi tam `[]`.
- Długie listy (od 6) mają `"show"`, krótkie nie.
- Każde `"covers"` wskazuje tylko pytania, które dobra odpowiedź naprawdę zawiera; żadne nie wskazuje samego siebie, nie ma kół.
- W raporcie: lista zbiorów `"share"` (nazwa, kryterium, pytania), lista faktów `"fact"` (nazwa, pytania), lista pytań z `"covers"` (pytanie → łatwiejsze pytania).
