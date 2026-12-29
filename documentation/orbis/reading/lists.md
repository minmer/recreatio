# Raw inventory lists — Library, knowledge bases (Cogita), Scriptorium, Cantorium, shared

Working material for the "rebuild lost nothing" proof. Paths are relative to the worktree root
`C:/Users/AKM.LAPTOP-AKM/recreatio-orbis`. Line numbers were read from the files at HEAD `3e0b9c9e5`
(detached worktree). Abbreviations: FE = `frontend/src/app/`, BE = `backend/Api/`.

Part keys used below: **LIB** = Library (`library`), **KNO** = knowledge bases (`knowledge`, `learn`),
**SCR** = Scriptorium (`scriptorium`), **CAN** = Cantorium (`cantorium`), **SHR** = shared.

---

## A. Addresses

### A1. Top-level views (FE/routes.ts)

| Address | Opens | Where |
|---|---|---|
| `#/library[/…]` | LIB | FE/routes.ts:464 (`library: 'app.view.library'`) |
| `#/scriptorium[/…]` | SCR | FE/routes.ts:471 |
| `#/cantorium[/…]` | CAN | FE/routes.ts:478 |
| `#/knowledge/<baza>/…` | KNO, WIEDZA part (`wpisy`, `dodaj`, `schematy`…) | FE/routes.ts:485 |
| `#/learn/<baza>/…` | KNO, NAUKA part (`nauka`, `swiat`…) | FE/routes.ts:494 |
| `#/klasa/<areaId>/<libraryId>` | class page, with or without account | FE/routes.ts:500; App.tsx:457; FE/cogita/classes/classModel.ts:135 (`classIdOf`) |
| `#/zawody?sesja=…&j=…&k=…&e=…` or `#/zawody` | contest join (no account) | FE/routes.ts:134; App.tsx:361; FE/cogita/contest/ContestPlay.tsx:630 (`ContestJoinPage`) |
| `#/razem?sesja=…&j=…&k=…&e=…[&screen=1]` or `#/razem` | Together (Liturgia follow-along, no account) | FE/routes.ts:140; App.tsx:366; FE/library/liturgy/show/TogetherPage.tsx:91 |
| `#/piesn/<collection>/<recording>?glosy=…` | song page for readers, no account | FE/routes.ts:143; App.tsx:371; FE/library/voices/SongPage.tsx:18 |
| `#/workspace/…` | workspace shell wrapping the views above | FE/App.tsx (shell, not listed in detail) |

### A2. Knowledge bases — part and tab parser

| Address (after `knowledge/<baza>/` or `learn/<baza>/`) | Opens | Where |
|---|---|---|
| word sets KNOWLEDGE / LEARN | which part owns a tab | FE/cogita/parts.ts:45, :47 |
| `cogitaTrail` legacy map (`schemat`, `wpisy/dodaj`, `wpisy/nowy`) | rewrites old addresses | FE/cogita/parts.ts:64 |
| `schematy/rodzaje[/<rodzaj>]` | Schema: kinds | FE/cogita/parts.ts:42; KnowledgeParts.tsx:91-97 |
| `schematy/dodawanie[/<id>]` | Schema: add forms | KnowledgeParts.tsx:98 |
| `schematy/wyswietlanie[/<id>]` | Schema: views | KnowledgeParts.tsx:101-103 |
| `wpisy` | entries (find, open, change) | FE/cogita/CogitaHome.tsx:224 |
| `dodaj[/<form>]`, `dodaj/nowy/<rodzaj>` | add one entry or add-form | CogitaHome.tsx:225 |
| `do-zrobienia` | open tasks | CogitaHome.tsx:227 |
| `propozycje` | proposals | CogitaHome.tsx:228 |
| `wejscia[/<id>]` | entries from Library ("Wejścia") | CogitaHome.tsx:229 |
| `zaproponuj` | suggest (read-only users) | CogitaHome.tsx:230 |
| `json` | Cogita JSON import/export | CogitaHome.tsx:231 |
| `tablice[/t/<board> \| /z/<issue> \| /m/<card>]` | boards, issues, cards | CogitaHome.tsx:232; FE/cogita/parts.ts:13 (doc comment); FE/cogita/boards/ui/BoardsPage.tsx |
| `stare` | old entries | CogitaHome.tsx:233 |
| `ustawienia[/<CUT_WORD>]` | settings (SetUpPage; cut-world variant) | CogitaHome.tsx:275-276 |
| `nauka` | what is due now (Powtórki, Przebiegi) | CogitaHome.tsx:237 |
| `swiat[/<widok>]` | world map as own page | CogitaHome.tsx:242 |
| `swiaty` | group map of worlds | CogitaHome.tsx:250 |
| `lekcje[/<opowieść>]` | teacher's lessons | CogitaHome.tsx:252 |
| `sciezka` | learning path | CogitaHome.tsx:254 |
| `grafiki` | graphics for several slides | CogitaHome.tsx:256 |
| `karty[/<id>]` | card templates | CogitaHome.tsx:257 |
| `powtorki[/<id>]` | revision editor | CogitaHome.tsx:258 |
| `przebiegi` | flows | CogitaHome.tsx:259 |
| `klasy[/…]` | classes and their plans | CogitaHome.tsx:260 |
| `przeglad` | explore | CogitaHome.tsx:261 |
| `zawody` | contests (Pult / Leinwand) | CogitaHome.tsx:263 |
| `odcinki[/…]` | episodes (stories) | CogitaHome.tsx:265 |
| `arkusze[/<arkusz>[/druk[/<klucz>]]]` | worksheets | CogitaHome.tsx:266 |
| `zajecia[/…]` | class sessions | CogitaHome.tsx:267 |
| `sesje[/<sessionId>]` | live sessions | CogitaHome.tsx:268 |
| `postepy[/ja \| /<areaId>]` | progress (own, or class) | CogitaHome.tsx:270 |
| `mapa` | exploration map | CogitaHome.tsx:271 |
| `nagrody` | rewards | CogitaHome.tsx:273 |
| `bez-sieci[/<libraryId>:<revisionId>]` (learn) | offline learning | FE/cogita/AwayLearn.tsx:37, :202; LearnView.tsx:129 |
| menu address list (slug per menu entry, incl. `world`, `stories`, `labs`, `reviews`, `progress`, `worlds`, `order`, `flows`, `oldMap`, `boards`, `lessons`, `classes`, `live`, `lookUp`, `suggest`, `fromClass`, `classSessions`, `entries`, `import`, `setup`, `oldEntries`) | menu entries and their tabs | FE/cogita/menu.ts:86-126 (tab sets 91-92, 104-105, 117-118) |
| `wpisy` with trailing `dodaj` (old: `wpisy/dodaj/<formularz>`) | redirected | FE/cogita/parts.ts:14, :64-75 |

### A3. Library (`#/library/<libraryId>/…`, view LIB)

| Address | Opens | Where |
|---|---|---|
| `#/library` | list of libraries | LibraryView.tsx:103 (root) |
| `#/library/polka[/…]` | shelf (`SHELF = 'polka'`) with one search and entrances | FE/library/shelf/Shelf.tsx:57; LibraryView.tsx:168 |
| `#/library/<libraryId>` (no tab) | default tab `zrodla` | LibraryView.tsx:272 |
| `…/zrodla` | works (not music) | LibraryView.tsx:91-96 (TABS) |
| `…/muzyka` | works with music type | LibraryView.tsx:93 |
| `…/cytaty` | quotes | LibraryView.tsx:94 |
| `…/osoby` | persons | LibraryView.tsx:95 |
| `…/mapa` | library map | LibraryView.tsx:293 (tab list), LibraryMap |
| `…/json` | Library JSON import/export | LibraryView.tsx:293 |
| `…/ustawienia` | settings | LibraryView.tsx:293 |
| `…/duplikaty` | duplicate pairs (shown when present) | LibraryView.tsx:293, :300 |
| `…/stare` | old entries and topics to index | LibraryView.tsx:293, :301-302 |
| `…/<entryId>` (UUID) | entry editor | LibraryView.tsx:286-288 |
| `…/<workId>/tekst[/<locator>]` | source reader (Czytnik) | LibraryView.tsx:279-280; FE/library/SourceReader.tsx |
| `…/<workId>/ekran` | big-screen view of a piece or score | LibraryView.tsx:283-284 |
| `…/nowy/<kind>[/<preset>]` | new entry of a kind | LibraryView.tsx:289-290 |
| `…/<libraryId>` where library kind is `liturgy` | Liturgy home (see A4) | LibraryView.tsx:~166 (`LiturgyHome` call) |
| `…/<libraryId>` where id is a knowledge or writing base | redirect hint | LibraryView.tsx:~163-165 |

### A4. Liturgy collection inside LIB (`library/<id>/…` where library kind is liturgy)

| Address | Opens | Where |
|---|---|---|
| `…/resources` (default) | resources | FE/library/liturgy/LiturgyHome.tsx:33 (`TABS`), :41 |
| `…/resource/<id>` | one resource | LiturgyHome.tsx:42 |
| `…/songs` | songs tab | LiturgyHome.tsx:33, :56 |
| `…/calendar[/<date>]` | calendar reader | LiturgyHome.tsx:55 |
| `…/import` | Liturgy JSON panel | LiturgyHome.tsx:57 |
| `…/history` | import history | LiturgyHome.tsx:58 |
| `…/settings` | settings | LiturgyHome.tsx:59 |
| `…/screen/<kind>/<date>/<hour>/<profile>/<optional>[/<psalmody>]` and `…/screen/text/<id>` | liturgy screen (hours, texts) | LiturgyHome.tsx:43, :183-189 |

### A5. Scriptorium (`#/scriptorium/<libraryId>/…`, view SCR)

| Address | Opens | Where |
|---|---|---|
| `…/` (no tab) | opens on the workshop (`warsztat`) | ScriptoriumView.tsx:249 |
| `…/projekty` | projects (works list) | ScriptoriumView.tsx:86, :267, :309 |
| `…/teksty` | texts | ScriptoriumView.tsx:87 |
| `…/wyglaszenia` | deliveries (lectures, sermons) | ScriptoriumView.tsx:91 |
| `…/rodzaje` | text types | ScriptoriumView.tsx:92 |
| `…/reguly` | rulebook | ScriptoriumView.tsx:94 |
| `…/szablony` | unit templates | ScriptoriumView.tsx:95 |
| `…/wzory` | whole-work templates (JSON as text) | ScriptoriumView.tsx:97 |
| `…/json` | Scriptorium JSON | ScriptoriumView.tsx:267, :295, :306 |
| `…/kosz` | trash (undo/restore) | ScriptoriumView.tsx:267, :296, :307 |
| `…/ustawienia` | settings | ScriptoriumView.tsx:267, :297, :305 |
| `…/stare` | old entries | ScriptoriumView.tsx:267, :298, :308 |
| `…/warsztat[/<ctx>/<id>]` | workshop (desks, "W toku", context) | ScriptoriumView.tsx:249; FE/scriptorium/workshop/Workshop.tsx:42-43; OpenArea.tsx:126 |
| `…/kazania[/<mode>[/<chosen>]]` (mode words zapis, pisanie, opis, porzadek, publikacja) | sermons | FE/scriptorium/sermons/modes.ts:21-29; SermonsView.tsx:99-104 |
| `…/nowy/<kind>[…]` | new writing of a kind (text, delivery, project…) | ScriptoriumView.tsx:259-260; ScriptoriumView.tsx:443 |
| `…/nowe-dzielo[/<preset>]` (preset `own:<id>` = own template) | new work, guided | ScriptoriumView.tsx:263 |
| `…/<entryId>` (UUID) | writing editor; a project opens the work view | ScriptoriumView.tsx:258; WritingEditor.tsx:174 |
| `…/<entryId>/dane` | data tab of a songbook/text | ScriptoriumView.tsx:258 |
| `…/<songbookId>/{ekran,piesn}[…]` (BOOK_ROUTES `[undefined,'ekran','piesn']`) | songbook page, screen, song | FE/scriptorium/songbook/kind.ts:9; ScriptoriumView.tsx:257; SongbookView.tsx:53-61 |
| `…/<workId>/<tab>` tabs `przeglad`(default), `czytanie`, `plan` | work review, reading, plan | FE/scriptorium/work/WorkView.tsx:52 (MAIN_TABS), :127 |
| `…/<workId>/<tab>` more tabs `przebieg`, `pojecia`, `zrodla`, `kontrola`, `reguly`, `szablony`, `druk`, `ustawienia`, `struktura`, `tabela`, `dane` | work tabs | WorkView.tsx:53 (MORE_TABS) |
| `…/<workId>/poziomy` | old alias of the review | WorkView.tsx:55, :128 |
| series/book tabs `przeglad`, `poziomy`, `plan`, `przebieg` for series | work for series | WorkView.tsx:61 (BOOK_TABS) |

### A6. Cantorium (`#/cantorium[/…]`, view CAN)

| Address | Opens | Where |
|---|---|---|
| `#/cantorium` | studio list; if only one studio, redirect into it | CantoriumView.tsx:74-92 |
| `#/cantorium?wszystkie` | studio list even with one studio | paths.ts:12 (`ALL_STUDIOS`), :25; CantoriumView.tsx:83 |
| `#/cantorium/nowa?nuty=<library>~<entry>~<item>` | new session from a Library score | paths.ts:14; CantoriumView.tsx:81; FromLibrary.tsx |
| `…/<studioId>` | studio home (sessions, licences) | CantoriumView.tsx:92, :109-112 (StudioHome) |
| `…/<studioId>/urzadzenia` | devices page | paths.ts:17; CantoriumView.tsx:121 |
| `…/<studioId>/cwiczenie` | practice page | paths.ts:17; CantoriumView.tsx:122 |
| `…/<studioId>/licencje` | licences (about) | paths.ts:17; CantoriumView.tsx:123 |
| `…/<studioId>/<sessionId>/<modeWord>[/…]` | session screen; mode words `nagrywanie` (record, default), `rezyserka` (regie), `edycja` (edit), `miks` (mix) | paths.ts:6-8, :28; CantoriumView.tsx:138; SessionScreen.tsx:133-136 |

### A7. Classes, contests, Together, songs (no account needed unless noted)

| Address | Opens | Where |
|---|---|---|
| `klasa/<areaId>/<libraryId>` | class page (join with/without account) | Section A1; ClassPage.tsx:57-59 |
| `zawody?sesja=&j=&k=&e=` / `zawody` | contest play | ContestPlay.tsx:630 |
| `razem?sesja=&j=&k=&e=[&screen=1]` / `razem` | Together follow-along or leader page | TogetherPage.tsx:91 |
| `piesn/<collection>/<recording>?glosy=` | song page (voices) | SongPage.tsx:18-20 |

---

## B. JSON formats

Format id, reader file (where the format is read/written), UI place (from `ImportFormats.json` `where` or code),
and whether it is in `backend/Api/Library/ImportFormats.json`. The JSON file has **103** formats (`formats[]`),
all listed in section B2. Ids with `recreatio/` prefix are the document `format` value.

### B1. Document formats in the app (`"format": "recreatio/…"` and related)

| Format id | Reader / writer file | Import button (UI place) | In ImportFormats.json |
|---|---|---|---|
| `recreatio/library` | FE/library/libraryJson.ts:45 (`LIBRARY_FORMAT`); FE/library/libraryDataFormat.ts:11 | Library → collection → tab „Import / eksport” (JSON biblioteki) | yes (`library`) |
| `recreatio/quotes` | FE/library/libraryJson.ts:98; FE/library/libraryQuotes.ts:39 (`QUOTES_FORMAT`) | Library → work → „Cytaty z tej książki” → „Import cytatów z JSON…” (QuoteIntake.tsx:205) | yes (`quotes`) |
| `recreatio/source-text` | FE/library/sourceText.ts:37 (`SOURCE_FORMAT`); FE/library/libraryJson.ts:234; FE/library/textEdit.ts:649; FE/cogita/json.ts:742 | Library → work → frame „Tekst źródła” → „Dodaj tekst (JSON)” | yes (`source-text`, format id without prefix) |
| `recreatio/scriptorium` | FE/library/libraryJson.ts:55 (`SCRIPTORIUM_FORMAT`); FE/scriptorium/scriptoriumJson.ts:6 | Scriptorium → tab „Import / eksport” | yes (`scriptorium`) |
| `recreatio/work-template` | FE/scriptorium/work/workTemplate.ts:32 (`WORK_TEMPLATE_FORMAT`) | Scriptorium → new work → template; own template = entry „Szablon dzieła” (worktemplate) | yes (`work-template`) |
| `recreatio/collection-set` | FE/library/collectionSet.ts:22 (`COLLECTION_SET_FORMAT`); `PART_FORMAT` line 27 maps parts to `library`, `scriptorium`, `liturgy`, `knowledge-base` | Library or Scriptorium → collection → Settings → „Importuj zestaw zbiorów” | yes (`collection-set`) |
| `recreatio/liturgy` | FE/library/liturgy/liturgyJson.ts:30 (`LITURGY_FORMAT`) | Library → liturgy collection → tab „Import” (LiturgyJsonPanel) | yes (`liturgy`) |
| `recreatio/area` | FE/areas/areaJson.ts:42 (`AREA_FORMAT`); areaImport.ts; areaExport.ts | Areas → area → its kind tab JSON (AreaJsonPanel) | yes (`area`) |
| `recreatio/community` | FE/communities/community.ts:22 (`COMMUNITY_FORMAT`); FE/communities/communityJson.ts:2 | Communities → „Nowa wspólnota z JSON” | yes (`community`) |
| `recreatio/page` | FE/pages/pageJson.ts:58 (`PAGE_FORMAT`) | Pages → page → „Edytuj” → „JSON strony” | yes (`page`) |
| `recreatio/module` | FE/pages/pageJson.ts:59 (`MODULE_FORMAT`); FE/forms/formFormat.ts | Module JSON (page editor) | not a separate id; referenced by `form` |
| `recreatio/part` | FE/pages/pageJson.ts:60 (`PART_FORMAT`) | page part JSON | no |
| `recreatio/scheme` | FE/calendar/schemeJson.ts:32 (`SCHEME_FORMAT`) | Calendar → Settings → „Schematy terminów” | yes (`calendar-scheme`) |
| `recreatio/plan` | FE/calendar/schemeJson.ts:33 (`PLAN_FORMAT`) | Calendar → Settings → „Plany” | yes (`calendar-plan`) |
| `recreatio/calendar` | FE/calendar/calendarJson.ts:29 (`CALENDAR_FORMAT`) | Calendar → Settings → „Terminy jako JSON” | yes (`calendar`) |
| `recreatio/tasks` | FE/calendar/tasksJson.ts:34 (`TASKS_FORMAT`) | Calendar → Zadania → „Import i eksport (JSON)” | yes (`tasks`) |
| `recreatio/masses` | FE/masses/massesJson.ts:44 (`MASSES_FORMAT`) | Masses → „Więcej” → „Import i eksport (JSON)” | yes (`masses`) |
| `recreatio/bookings` | FE/bookings/bookingsJson.ts:27 (`BOOKINGS_FORMAT`) | Bookings → „Więcej” → import/export | yes (`bookings`) |
| `recreatio/registry` | FE/registry/postalJson.ts:18 (`REGISTRY_FORMAT`) | Registry (Kartoteka) → tab „Import i JSON” | yes (`registry`) |
| `recreatio/entries` | FE/forms/entriesJson.ts:38 (`ENTRIES_FORMAT`) | Forms → form → tab „Zgłoszenia” → JSON listy | yes (`form-entries`) |
| `recreatio/form-export` | FE/forms/formExport.tsx:31 (`FORM_EXPORT_FORMAT`) | Forms export | no separate id |
| `recreatio/roles` | FE/roles/rolesJson.ts:33 (`ROLES_FORMAT`) | Roles → „Więcej” → import/export | yes (`roles`) |
| `recreatio/contacts` | FE/phone/contactsJson.ts:21 (`CONTACTS_FORMAT`) | Contacts → „Więcej” → import/export | yes (`contacts`) |
| `recreatio/chat` | FE/chat/chatJson.ts:33 (`CHAT_FORMAT`) | Chat → conversation → „Rozmowa jako JSON” | yes (`chat`) |
| `recreatio/lamps` | FE/lamps/lampsJson.ts:35 (`LAMPS_FORMAT`) | Lamps → „Import i eksport (JSON)” | yes (`lamps`) |
| `recreatio/persons` | FE/account/personsJson.ts:22 (`PERSONS_FORMAT`) | Account → „Moje dane” → JSON | yes (`persons`) |
| `recreatio/workspace-view` | FE/workspace/viewJson.ts:23 (`VIEW_FORMAT`) | Account → Notifications → „Powiadomienia jako JSON” | yes (`workspace-view`) |
| `recreatio/addresses` | FE/pages/addressesJson.ts:24 (`ADDRESSES_FORMAT`) | Settings → „Adresy i domeny” → import/export | yes (`addresses`) |
| `recreatio/learn-progress` | FE/cogita/progressJson.ts:22 (`PROGRESS_FORMAT`) | Cogita → Nauka → „Moje postępy” → JSON | yes (`learn-progress`) |
| `recreatio/lab2d` | FE/lab/lab2d/engine/scene.ts:19 (`SCENE_FORMAT`); FE/lab/lab2d/presets.ts:12 | lab scenes (not in the five parts) | no |
| `recreatio/lab2d-clip` | FE/lab/lab2d/clip/clip.ts:31 (`CLIP_FORMAT`) | lab clip | no |
| `recreatio/particles` | FE/lab/particles/engine/scene.ts:8,191; particlePresets.ts:13 | lab particles (not in the five parts) | no |
| `recreatio/lab` | referenced in FE (grep hit only) | lab | no |
| `recreatio.cantorium.session` | FE/cantorium/store/studioJson.ts:28 (`SESSION_FORMAT`) | Cantorium → session → export/import (SessionFile.tsx, SessionImport.tsx) | no |
| `recreatio.cantorium.rec` (take journal) | FE/cantorium/engine/chunks.ts:21 (`JOURNAL_FORMAT`) | Cantorium recording journal (not user-imported) | no |
| `recreatio.cogita.course` | named in BE/Library/AiMcp.cs:919 description (get_knowledge_setup) and FE/cogita/json.ts | Cogita base export shape | ImportFormats `knowledge-base` (see B2) |

### B2. Ids in `backend/Api/Library/ImportFormats.json` (103 formats, all listed)

Format: `id` — title (group). Titles as in the file (Polish, abbreviated where long).

| id | title | group |
|---|---|---|
| liturgy | Liturgia — cały zbiór | Biblioteka — Liturgia |
| example-liturgy | Przykład całej biblioteki liturgicznej | Biblioteka — Liturgia |
| library | Biblioteka — wpisy (źródła, cytaty, osoby, muzyka) | Biblioteka |
| work-with-text | Dzieło z pełnym tekstem | Biblioteka |
| source-text | Tekst źródła — do istniejącego dzieła | Biblioteka |
| knowledge-base | Baza wiedzy (Cogita) — rodzaje, wpisy, pytania, powtórki | Cogita |
| knowledge-forms | Formularze dodawania (Cogita) | Cogita |
| scriptorium | Skryptorium — własne teksty, wygłoszenia, projekty | Skryptorium |
| collection-set | Zestaw zbiorów — kręgi publiczne i prywatne w jednym pliku | Biblioteka |
| example-sermon-boards | Przykład: dwa kazania i ich tablice | Skryptorium |
| example-collection-set | Przykład zestawu z czterema kręgami | Biblioteka |
| page | Strona (JSON strony) | Strony |
| community | Wspólnota — drzewo jednostek | Obszary |
| area | Obszar z rodzajem | Obszary |
| calendar | Terminy jednego kalendarza | Kalendarz |
| calendar-scheme | Schemat terminów kalendarza | Kalendarz |
| calendar-plan | Plan kalendarza | Kalendarz |
| tasks | Zadania | Kalendarz |
| masses | Msze, nabożeństwa i intencje | Parafia |
| bookings | Rezerwacje | Parafia |
| registry | Kartoteka (adresy, domy, kolęda) | Parafia |
| form | Formularz (moduł „form”) | Formularze |
| form-entries | Lista osób formularza (zgłoszenia) | Formularze |
| quotes | Cytaty jednej książki — na przykładzie | Biblioteka |
| contacts | Kontakty (książka adresowa) | Kontakty i konto |
| roles | Role konta | Kontakty i konto |
| chat | Rozmowa (wiadomości, wątki) | Rozmowy |
| lamps | Lampy BLE | Lampy |
| persons | Moje dane (osoby konta) | Kontakty i konto |
| workspace-view | Powiadomienia: „Czeka na Ciebie” | Kontakty i konto |
| addresses | Adresy i domeny | Strony |
| learn-progress | Moje postępy w bazie wiedzy | Cogita |
| text-plan | Plan tekstu z jego treści — na przykładzie | Skryptorium |
| guide-good-world | Przewodnik: dobry świat wiedzy | Przewodniki dla AI |
| guide-where | Co gdzie należy | Przewodniki dla AI |
| guide-layers | Przewodnik: warstwy | Przewodniki dla AI |
| example-layers | Przykład kursu: Misja ISS — warstwy | Przykłady |
| guide-source-text | Przewodnik: pełny tekst źródła | Przewodniki dla AI |
| guide-book | Przewodnik: książka → Biblioteka i baza wiedzy | Przewodniki dla AI |
| guide-argument | Przewodnik: rekonstrukcja wywodu dzieła (Wywód) | Przewodniki dla AI |
| guide-schemes | Przewodnik: jak budować schemat wiedzy | Przewodniki dla AI |
| guide-visuals | Przewodnik: grafiki, rysunki i kolory | Przewodniki dla AI |
| guide-kits | Przewodnik: zestawy i laboratorium | Przewodniki dla AI |
| guide-sermon | Przewodnik: kazanie z nagraniem | Przewodniki dla AI |
| guide-boards | Przewodnik: jak z myśli powstaje tablica | Przewodniki dla AI |
| guide-parts | Przewodnik: pytania z części | Przewodniki dla AI |
| guide-generators | Przewodnik: ćwiczenia generowane | Przewodniki dla AI |
| guide-stories | Przewodnik: ścieżki i opowieści | Przewodniki dla AI |
| example-story | Przykład zapisu: „Herbata w schronisku” | Przykłady |
| guide-workspaces | Przewodnik: warsztaty | Przewodniki dla AI |
| example-workspace | Przykład zapisu: „Deszczówka w ogrodzie” | Przykłady |
| guide-world-map | Przewodnik: mapa świata | Przewodniki dla AI |
| guide-work | Przewodnik: dzieło od całości do jednostki | Przewodniki dla AI |
| guide-community | Przewodnik: wspólnota | Przewodniki dla AI |
| example-community-szkola | Przykład wspólnoty: szkoła z klasami | Przykłady |
| example-community-dk-rejon-13 | Przykład wspólnoty: Domowy Kościół, rejon z trzema kręgami | Przykłady |
| example-community-dk-rejon-1 | Przykład wspólnoty: Domowy Kościół, drugi rejon | Przykłady |
| example-community-dk-krakow | Przykład wspólnoty: archidiecezja → rejony → kręgi | Przykłady |
| example-community-oaza | Przykład wspólnoty: oaza w parafii | Przykłady |
| example-community-turnus | Przykład wspólnoty: turnus rekolekcji | Przykłady |
| example-community-chor | Przykład wspólnoty: chór | Przykłady |
| example-community-grupa-nauki | Przykład wspólnoty: grupa ucząca się z Cogitą | Przykłady |
| kit-electronics | Zestaw scen „electronics” — Elektronika | Zestawy scen |
| kit-heat | Zestaw scen „heat” — Ciepło | Zestawy scen |
| kit-solutions | Zestaw scen „solutions” — Kwasy i zasady | Zestawy scen |
| kit-concepts | Zestaw scen „concepts” — Mapa pojęć | Zestawy scen |
| kit-board | Zestaw scen „board” — Tabela na tablicy | Zestawy scen |
| kit-network | Zestaw scen „network” — Sieć przepływów | Zestawy scen |
| kit-sermon | Zestaw scen „sermon” — Tafla kazania | Zestawy scen |
| example-scenes | Przykład kursu: sceny i laboratorium | Przykłady |
| scheme-fakty | Schemat: Fakty i źródła | Gotowe schematy baz wiedzy |
| scheme-zbior | Schemat: Zbiór | Gotowe schematy baz wiedzy |
| scheme-boards | Schemat: Tablice | Gotowe schematy baz wiedzy |
| scheme-wywod | Schemat: Opis dzieła | Gotowe schematy baz wiedzy |
| scheme-podstawy | Schemat: Pojęcia z kolejnością nauki | Gotowe schematy baz wiedzy |
| scheme-dzielo | Schemat: Wiedza dzieła | Gotowe schematy baz wiedzy |
| scheme-pytania | Schemat: Pytania | Gotowe schematy baz wiedzy |
| example-atom | Przykład kursu: budowa atomu | Przykłady |
| example-generators | Przykład kursu: ćwiczenia generowane | Przykłady |
| example-world | Przykład kursu: świat wiedzy | Przykłady |
| example-story-unit | Przykład kursu: Skąd się bierze deszcz — opowieść | Przykłady |
| example-adaptive | Przykład kursu: przebieg adaptacyjny | Przykłady |
| example-lesson | Przykład kursu: jedna opowieść, sam albo z nauczycielem | Przykłady |
| example-unit | Przykład kursu: jednostka lekcji | Przykłady |
| example-world-page | Przykład strony: Świat wiedzy | Przykłady |
| example-story-page | Przykład strony: opowieść „Skąd się bierze deszcz” | Przykłady |
| guide-space | Przewodnik: przestrzeń w prezentacji | Przewodniki dla AI |
| example-space-page | Przykład strony: droga do kościoła | Przykłady |
| work-template | Szablon dzieła | Skryptorium |
| example-work-article | Gotowy szablon dzieła: Artykuł | Skryptorium |
| example-work-book | Gotowy szablon dzieła: Książka | Skryptorium |
| example-work-cycle | Gotowy szablon dzieła: Cykl | Skryptorium |
| example-work-lesson | Gotowy szablon dzieła: Lekcja | Skryptorium |
| example-work-novel | Gotowy szablon dzieła: Powieść | Skryptorium |
| example-work-scholarly | Gotowy szablon dzieła: Praca naukowa | Skryptorium |
| example-work-sermon | Gotowy szablon dzieła: Kazanie | Skryptorium |
| example-sermon-niedziela | Przykład kazań: niedziela | Skryptorium |
| example-sermon-rekolekcje | Przykład kazań: rekolekcje | Skryptorium |
| example-sermon-roraty | Przykład kazań: roraty | Skryptorium |
| example-sermon-pogrzeb | Przykład kazań: pogrzeb | Skryptorium |
| example-sermon-tafla-2026-06-07 | Przykład kazań: tafla-2026-06-07 | Skryptorium |
| example-sermon-droga | Przykład kazań: droga | Skryptorium |
| example-sermon-rodzaje-tekstow | Przykład kazań: rodzaje-tekstow | Skryptorium |

Not in ImportFormats.json (no id there, only reader code): `recreatio/module`, `recreatio/part`,
`recreatio/form-export`, `recreatio/lab2d`, `recreatio/lab2d-clip`, `recreatio/particles`, `recreatio/lab`,
`recreatio.cantorium.session`, `recreatio.cantorium.rec`.

---

## C. MCP tools (BE/Library/AiMcp*.cs) — 36 tools

`Inputs` = method parameters without the infrastructure ones (`http`, `db`, `config`, `cancellationToken`).

| # | Tool | File:line | Inputs | Purpose (from the tool description) |
|---|---|---|---|---|
| 1 | get_boards | Library/AiMcp.Boards.cs:199 | collection, show, query, issue, offset | Map of thoughts of a knowledge base: issues, cards, boards, with where it was said |
| 2 | get_cues | AiMcp.Boards.cs:214 | delivery, from, to | Exact times of a recording (cues, word starts) |
| 3 | list_collections | AiMcp.cs:399 | — | List authorized collections: Libraries, Scriptoria, knowledge bases |
| 4 | get_schema | AiMcp.cs:418 | collection | Entry types (kinds) of the collections with their fields |
| 5 | search_entries | AiMcp.cs:435 | query, collection, kind, limit, offset, includeData, collections, group | Search/list entries (all words must occur) |
| 6 | get_entry | AiMcp.cs:479 | id, schema | One complete entry by id, citation key or lasting name |
| 7 | get_related | AiMcp.cs:507 | id, depth, direction, fields, includeData | Follow references breadth-first (network of grounds/objections) |
| 8 | list_texts | AiMcp.cs:636 | collection, work | List full texts of works |
| 9 | read_text | AiMcp.cs:658 | text, locator, part, start, limit, words | Read a full text exactly as transcribed, by place |
| 10 | search_text | AiMcp.cs:706 | query, text, collection, limit, offset, fromText | Search words in full texts |
| 11 | search | AiMcp.cs:769 | query | Standard search over collections and pages |
| 12 | fetch | AiMcp.cs:788 | id | Standard fetch: full readable text of one entry (or page `page:<p>`) |
| 13 | get_knowledge_setup | AiMcp.cs:919 | collection, section, offset | Everything that steers learning in a knowledge base, in export shape `recreatio.cogita.course` |
| 14 | list_import_formats | AiMcp.cs:1036 | — | List of import formats (all 103 ids, see B2) |
| 15 | get_import_format | AiMcp.cs:1048 | format, part | One import format as the app describes it (keys, rules, examples), or a guide; long ones in parts |
| 16 | check_drawing | AiMcp.Drawing.cs:61 | drawing, collection, flow, step, question, option, device, vars, maxBoxes, language, kits, run | Check layout of a drawing for phone, sideways phone, desktop |
| 17 | get_feedback | AiMcp.Feedback.cs:33 | collection, state, category | Feedback left on cards, questions, slides of knowledge bases |
| 18 | check_import | AiMcp.ImportCheck.cs:125 | format, document, collection, language, part, of, upload, run | Check a JSON document before import: all errors and warnings, what it would change |
| 19 | get_work_level | AiMcp.Level.cs:26 | project, node, depth, path, offset, limit, includeText | One level of a work, paged |
| 20 | get_liturgy_library | AiMcp.Liturgy.cs:58 | collection, offset, limit, snapshotId | Whole liturgical collection as exported (`recreatio/liturgy`) |
| 21 | list_pages | AiMcp.Pages.cs:216 | query, area, limit, offset | Web pages of authorized areas (read-only) |
| 22 | get_page | AiMcp.Pages.cs:247 | path | One page in full (title, mode, look, modules) |
| 23 | get_work_progress | AiMcp.Progress.cs:30 | project, path, state, offset, limit | Where a work stands and where to continue (call first) |
| 24 | get_work_sources | AiMcp.Progress.cs:45 | project, node, path | Passages of one node for checking against sources |
| 25 | get_work_review | AiMcp.Review.cs:19 | project, status, path | Author's review of a work's structure in reading order |
| 26 | get_sermons | AiMcp.Sermons.cs:117 | collection, structure, query, missing, offset, limit | The author's sermons as the app sees them |
| 27 | get_cantorium_sessions | AiMcp.Studio.cs:262 | collection, session, track, open, notes, offset, limit, perTrack | Recording sessions of the shared Cantorium, per take/track |
| 28 | export_text | AiMcp.TextExport.cs:31 | text, part, start, indexed, maxChars | Export a stored full text in `recreatio/source-text` format |
| 29 | start_upload | AiMcp.Upload.cs:62 | (none; returns one-time address) | Address for uploading a large JSON (>~100 kB) for check_import |
| 30 | get_work_briefing | AiMcp.Works.cs:39 | project, path | Whole briefing of a work (rules with reasons, structure) |
| 31 | get_work_context | AiMcp.Works.cs:51 | project, node, path | What a writer needs at one node on one path |
| 32 | get_work_checks | AiMcp.Works.cs:64 | project, path, node | Check report of a work, as the app computes it |
| 33 | get_world_checks | AiMcp.WorldChecks.cs:55 | collection, weight, code, entity, offset, limit, language | Check a knowledge base against guide-good-world |
| 34 | get_writings | AiMcp.Writings.cs:254 | collection, kind, project, strand, lang, origin, query, offset, limit | Every writing of the Scriptorium (sermons, articles, devotions…) |
| 35 | get_block_usage | AiMcp.Writings.cs:273 | collection, block, query, offset, limit | Building blocks of the Scriptorium and where they are used |
| 36 | get_access_overview | AiMcpOverview.cs:46 | — | Tree of what this access may read, per authorized area |

Also MCP endpoints (not tools): `app.MapMcp("/mcp")` and `/mcp/{link}` (BE/Library/AiMcp.cs:96-97).

### C2. Guide ids served (`get_import_format` with `guide-*`)

Count: **19**. All are listed in ImportFormats.json (B2): `guide-good-world`, `guide-where`, `guide-layers`,
`guide-source-text`, `guide-book`, `guide-argument`, `guide-schemes`, `guide-visuals`, `guide-kits`,
`guide-sermon`, `guide-boards`, `guide-parts`, `guide-generators`, `guide-stories`, `guide-workspaces`,
`guide-world-map`, `guide-work`, `guide-community`, `guide-space`.
Their texts come from `templates/…/*-AI.md` (see the `where` field in ImportFormats.json, e.g. `templates/cogita/dobry-swiat-AI.md`).

---

## D. Page modules (parts) that show content of the five parts

Files under FE/pages/parts/. `kind` = the part's `kind:` value; "reads" = the collection kind or field it reads.
Lab parts (`lab2d`, `particles`, `physics`, `animation`), `map`, `calendar`, `program`, `events`, `people`,
`masses` (`live.tsx`), `slots`, `chat`, `costs`, `image`, `links`, `faq` etc. are **not** listed (not in the five parts).

| kind | file:line | Reads |
|---|---|---|
| cogita-revision | FE/pages/parts/cogita.tsx:99 | knowledge base (`library`, kind knowledge; FROM_BASE cogita.tsx:50); revision doc |
| cogita-flow | cogita.tsx:130 | knowledge base; flow doc |
| cogita-live | cogita.tsx:157 | knowledge base; live session |
| entity-card | cogita.tsx:179 | knowledge base; entity (`entity` kinds) |
| entity-table | cogita.tsx:209 | knowledge base; entity kind + columns |
| topic-explorer | cogita.tsx:240 | knowledge base |
| knowledge-map | cogita.tsx:267 | knowledge base (landscape) |
| seat-learn | cogita.tsx:296 | seat token; revision |
| cogita-teacher | cogita.tsx:330 | knowledge base (teacher view) |
| cogita-class | cogita.tsx:359 | area (`area` field, cogita.tsx:365) + knowledge base |
| cogita-rewards | cogita.tsx:400 | knowledge base (rewards) |
| cogita-stats | cogita.tsx:429 | knowledge base (stats) |
| cogita-landscape | cogita.tsx:470 | knowledge base (landscape) |
| cogita-settings | cogita.tsx:508 | knowledge base; answers area |
| cogita-choose | FE/pages/parts/choose.tsx:72 | knowledge base (`library`, choose.tsx:79); area answers |
| cogita-play | FE/pages/parts/play.tsx:73 | knowledge base (`library`, play.tsx:80) |
| path | FE/pages/parts/path.tsx:33 | knowledge base (`library`, path.tsx:38); entry line |
| view | FE/pages/parts/view.tsx:45 | knowledge base (`library`), libraryEntry kind `view`, rewards kind `reward` |
| question | FE/pages/parts/question.tsx:193 | inline question (form/prompt/options/correct…); no collection read |
| layers | FE/pages/parts/layers.tsx:133 | stories/layers (text fields only) |
| entry-list | FE/pages/parts/entries.tsx:163 | form (`form`), page, questions of the form (forms, not the five parts; shown for knowledge too) |
| entry-panel | entries.tsx:271 | entries panel |
| quotes | FE/pages/parts/quotes.tsx:28 | Library: `library` kind `library`; work entries (`entryKinds: ['work']`, quotes.tsx:39) |
| text | FE/pages/parts/text.tsx:80 | Library (optional `library`, text.tsx:96); own body text |
| writing | FE/pages/parts/writing.tsx:31 | Scriptorium (`scriptorium`, writing.tsx:40); entry kinds `text` (writing.tsx:41) |
| writings | FE/pages/parts/writings.tsx:49 | Scriptorium; project entries (writings.tsx:60) |
| sermons | FE/pages/parts/sermons.tsx:34 | Scriptorium (sermons.tsx:42) |
| sermon-showcase | FE/pages/parts/sermonShowcase.tsx:35 | Scriptorium (sermon showcase) |
| seat-submission | FE/pages/parts/seat.tsx:222 | form (seat) |
| seat-shared | seat.tsx:300 | seat (shared) |
| seat-steps | seat.tsx:404 | seat (steps) |
| seat-tasks | seat.tsx:516 | seat tasks; optional form |
| seat-chat | seat.tsx:571 | seat chat |
| seat-ask | seat.tsx:620 | seat ask |

Variants that render the same parts (files only): `cogitaViews.tsx`, `chooseViews.tsx`, `classViews.tsx`,
`pathViews.tsx`, `playViews.tsx`, `landscapeViews.tsx`, `viewViews.tsx`, `questionView.tsx`, `chooseEditor.tsx`,
`playEditor.tsx`, `sermonShowcaseEditor.tsx`, `partTexts.ts`, `registry.ts` (registry: `partOf`, registry.ts:257).

---

## E. Collection kinds (`app.library.kind`) and the entry/document kinds inside

Collection kind = `LibraryKind` (FE/library/library.ts:44): `books`, `knowledge`, `writing`, `liturgy`, `notes`, `studio`.
Constants: `NOTES_KIND` library.ts:51, `STUDIO_KIND` library.ts:57. `libraryKindOf` library.ts:87.

### E1. `books` — Library (LIB)

| Entry kind | File:line | Notes |
|---|---|---|
| work | FE/library/libraryKinds.ts:376 | workTypes: book, chapter, article, periodical, document, bible, web, talk, other (libraryKinds.ts:261-269); music types piece, score, recording, album (libraryKinds.ts:275-283), hebrew (:300) |
| quote | libraryKinds.ts:522 | |
| person | libraryKinds.ts:223 | |
| importlog | libraryKinds.ts:1624 | import history (not a tab) |
| addition | libraryKinds.ts:1945 | circle additions |
| trash | libraryKinds.ts:1916 | Scriptorium trash, made by app |
| publication | libraryKinds.ts:1823 | derived, not imported |
| LIBRARY_KINDS (tabs) | libraryKinds.ts:1895 | `[WORK, QUOTE, PERSON]` |

### E2. `writing` — Scriptorium (SCR)

| Entry kind | File:line | Notes |
|---|---|---|
| text | libraryKinds.ts:1019 | Scriptorium texts |
| delivery | libraryKinds.ts:1103 | wygłoszenia |
| project | libraryKinds.ts:1701 | projectTypes: book, series, collection, article, program, retreat, roraty, index, musical, songbook, other (libraryKinds.ts:1174-1188) |
| texttype | libraryKinds.ts:1788 | rodzaje tekstów |
| node | libraryKinds.ts:1509 | structure of a work |
| rule | libraryKinds.ts:1585 | rulebook |
| unittemplate | libraryKinds.ts:1670 | unit templates |
| worktemplate | libraryKinds.ts:1649 | whole-work templates |
| station | libraryKinds.ts:1847 | |
| importlog / trash / addition | as E1 | |
| WRITING_KINDS | libraryKinds.ts (`WRITING_KINDS` array at ~libraryKinds.ts:1901) | list of the above |

### E3. `knowledge` — knowledge bases (KNO)

Doc kinds (`DOC_KINDS`, FE/cogita/kinds.ts:65): `kind`, `template`, `revision`, `flow`, `look`, `rules`,
`values`, `collection`, `view`, `settings`, `merge`, `contribution`, `addform`, `anchor`, `reward`, `worldmap`,
`qpath` (abolished), `feedback`, `unit`, `graphic`, `kit`, `worldindex`, `benchshow`, `media`, `episode`,
`worksheet`, `classsession`, `board`, `proposal`.
Entity kinds: `entity` (kinds.ts:58 `ENTITY`), with the user's own kinds; a question is `question` (kinds.ts:204).
Built-in entity kinds (kinds.ts:304): `person`, `work`, `quote`, `text`, `delivery`, `project`, `node`, and `lit_*` (liturgy kinds, see E4).
Legacy: `knowledge` (kinds.ts `LEGACY_KNOWLEDGE`, kinds.ts:63).

### E4. `liturgy` — Liturgia inside LIB

`lit_work`, `lit_edition`, `lit_text`, `lit_passage`, `lit_template`, `lit_observance`, `lit_assignment`,
`lit_rule`, `lit_calendar` — FE/library/liturgy/names.ts:8-10.

### E5. `studio` — Cantorium (CAN)

FE/cantorium/store/model.ts: `session` (:15), `track` (:16), `take` (:17), `mix` (:18), `voice` (:19), `history` (:21),
`review` (:23), `model` (:25). Sealed model entries live in studios (FE/cantorium/models/*).

### E6. `notes`

Personal notes (`NOTES_KIND`, library.ts:51). Entry kinds not enumerated here (not one of the five parts' main lists).

---

## F. Service endpoints (BE/Library, BE/Cogita)

Handler = the static method named in the mapping (same file, same line as the mapping). Purpose from the route.
104 single-line mappings plus `MapMethods` (AiAccess.Read.cs:61-69) and `MapMcp` (AiMcp.cs:96-97).
`MapBatch` mappings (Library.Batch.cs:71-79) carry `RequestSizeLimitAttribute`.

### F1. Library — BE/Library

| Method | Route | File:line (handler) | Purpose |
|---|---|---|---|
| GET | /workspace/libraries | Library/Library.cs:37 | List my libraries |
| POST | /workspace/libraries | Library.cs:38 | Create a library |
| POST | /workspace/library/{id} | Library.cs:39 | Rename |
| DELETE | /workspace/library/{id} | Library.cs:40 | Delete |
| GET | /workspace/library/{id}/entries | Library.cs:42 | List entries |
| GET | /workspace/library/{id}/room | Library.cs:44 | Entry room (capacity view) |
| POST | /workspace/library/{id}/entries/pick | Library.cs:46 | Pick entries |
| PUT | /workspace/library/{id}/entry/{entryId} | Library.cs:47 | Save entry |
| DELETE | /workspace/library/{id}/entry/{entryId} | Library.cs:48 | Remove entry |
| POST | /workspace/library/{id}/entries/remove | Library.cs:50 | Remove many |
| POST | /workspace/library/{id}/publish | Library.cs:54 | Publish |
| POST | /workspace/library/{id}/forget | Library.cs:56 | Forget (drop local copy) |
| POST | /workspace/library/{id}/entries/save | Library.Batch.cs:71 | Save many entries (one transaction) |
| POST | /workspace/library/{id}/entries/save/stage | Library.Batch.cs:73 | Stage a batch of saves |
| POST | /workspace/library/save-together | Library.Batch.cs:76 | Save several libraries in one transaction |
| POST | /workspace/library/move-together | Library.Batch.cs:79 | Move entries to another base of the area |
| GET | /library/{id}/open | Library.Areas.cs:39 | Public read: open entries |
| GET | /library/{id}/file/{fileId}/sealed | Library.Areas.cs:40 | Public read: sealed file |
| GET | /library/where | Library.Areas.cs:41 | Where an entry lives (readable libraries) |
| POST | /workspace/library/{id}/entry/{entryId}/move | Library.Areas.cs:42 | Move entry |
| POST | /workspace/library/{id}/area-rule | Library.Areas.cs:43 | Area rule for the library |
| GET | /workspace/library/{id}/entry/{entryId}/versions | Library.Cogita.cs:40 | Versions of an entry |
| GET | /workspace/library/{id}/entry/{entryId}/version/{version} | Library.Cogita.cs:41 | One version |
| GET | /workspace/library/{id}/files | Library.Cogita.cs:43 | Files of a library |
| PUT | /workspace/library/{id}/file/{fileId} | Library.Cogita.cs:44 | Upload file |
| GET | /workspace/library/{id}/file/{fileId} | Library.Cogita.cs:45 | Download file |
| DELETE | /workspace/library/{id}/file/{fileId} | Library.Cogita.cs:46 | Drop file |
| DELETE | /workspace/library/{id}/file/{fileId}/public | Library.Cogita.cs:48 | Unpublish file |
| GET | /seat/{token}/library/{id} | Library.Cogita.cs:53 | Seat: library row |
| GET | /seat/{token}/library/{id}/entries | Library.Cogita.cs:54 | Seat: entries |
| POST | /seat/{token}/library/{id}/entries/pick | Library.Cogita.cs:55 | Seat: pick entries |
| GET | /seat/{token}/library/{id}/file/{fileId} | Library.Cogita.cs:56 | Seat: file |
| PUT | /workspace/library/{id}/media/{fileId}/part/{n} | Library.Media.cs:47 | Upload media part |
| POST | /workspace/library/{id}/media/{fileId}/finish | Library.Media.cs:49 | Finish media upload |
| GET | /workspace/library/{id}/voices | Library.Voices.cs:24 | Voices (singers) of a library |
| POST | /workspace/library/{id}/voices | Library.Voices.cs:25 | Declare voices |
| POST | /workspace/library/voices/withdraw | Library.Voices.cs:26 | Withdraw voices |
| GET | /library/catalog/{isbn} | LibraryCatalog.cs:47 | ISBN catalogue lookup |

### F2. AI access and MCP — BE/Library

| Method | Route | File:line | Purpose |
|---|---|---|---|
| GET | /workspace/area/{areaId}/ai-access | Library/AiAccess.cs:56 | List AI links of an area |
| POST | /workspace/area/{areaId}/ai-access | AiAccess.cs:57 | Create AI link |
| PUT | /workspace/area/{areaId}/ai-access/{id}/key | AiAccess.cs:58 | Finish link key |
| POST | /workspace/area/{areaId}/ai-access/{id} | AiAccess.cs:59 | Change link |
| DELETE | /workspace/area/{areaId}/ai-access/{id} | AiAccess.cs:60 | Delete link |
| PUT | /workspace/area/{areaId}/ai-access/{id}/part/{libraryId} | AiAccess.cs:61 | Upload a part |
| GET | /workspace/area/{areaId}/ai-access/{id}/part/{libraryId}/texts | AiAccess.TextObjects.cs:50 | List text objects |
| PUT | …/part/{libraryId}/text/{hash} | AiAccess.TextObjects.cs:51 | Upload text object |
| POST | …/part/{libraryId}/texts/keep | AiAccess.TextObjects.cs:52 | Keep text objects |
| GET | /ai/{token} (+ /search, /search/{*q}, /entry/{entry}, /kinds, /openapi.json, /formats, /formats/{format}) | AiAccess.Read.cs:61-69 (MapMethods) | Read-only AI access by link |
| POST | /ai/upload/{token} | AiMcp.Upload.cs:270 | Receive a large upload |
| GET | /workspace/ai-connections | AiMcpConnections.cs:45 | My AI connections |
| DELETE | /workspace/ai-connections/{id} | AiMcpConnections.cs:46 | Revoke connection |
| POST | /workspace/ai-connections/{id}/links | AiMcpConnections.cs:47 | Add link |
| DELETE | /workspace/ai-connections/{id}/links/{accessId} | AiMcpConnections.cs:48 | Remove link |
| GET | /.well-known/oauth-protected-resource (+ /mcp) | AiOAuth.cs:41-42 | OAuth resource metadata |
| GET | /.well-known/oauth-authorization-server (+ /mcp) | AiOAuth.cs:43-44 | OAuth issuer metadata |
| POST | /oauth/register | AiOAuth.cs:45 | Client registration |
| GET | /oauth/authorize | AiOAuth.cs:46 | Authorize page |
| POST | /oauth/token | AiOAuth.cs:47 | Token |
| GET | /oauth/request/{id} | AiOAuth.cs:50 | Request details |
| POST | /oauth/approve | AiOAuth.cs:51 | Approve |
| POST | /oauth/deny | AiOAuth.cs:52 | Deny |
| ANY | /mcp, /mcp/{link} | AiMcp.cs:96-97 (MapMcp) | MCP endpoint |

### F3. Learning (Cogita) — BE/Cogita

| Method | Route | File:line | Purpose |
|---|---|---|---|
| POST | /workspace/learn/batches | Cogita/Cogita.cs:100 | Post learning batch (answers) |
| GET | /workspace/learn/batches | Cogita.cs:101 | My batches |
| GET | /workspace/learn/area/{areaId}/batches | Cogita.cs:102 | Batches of an area |
| POST | /workspace/learn/due | Cogita.cs:103 | Due (post) |
| GET | /workspace/learn/due | Cogita.cs:104 | Due reviews |
| POST | /workspace/learn/library/{id}/report | Cogita.cs:105 | Report progress |
| GET | /workspace/learn/library/{id}/reports | Cogita.cs:106 | Reports |
| GET | /workspace/learn/library/{id}/areas | Cogita.cs:108 | Areas answering in the base |
| GET | /workspace/learn/features | Cogita.cs:110 | Feature flags |
| POST | /seat/{token}/learn/batches | Cogita.cs:112 | Seat: post batch |
| GET | /seat/{token}/learn/batches | Cogita.cs:113 | Seat: batches |
| POST | /seat/{token}/learn/due | Cogita.cs:114 | Seat: due |
| POST | /seat/{token}/learn/library/{id}/report | Cogita.cs:115 | Seat: report |
| POST | /workspace/publish/address | Cogita.cs:118 | Publish address |
| GET | /workspace/publish/addresses | Cogita.cs:119 | My addresses |
| GET | /cogita/clock | Cogita/Cogita.Contest.cs:36 | Server clock (contests) |
| POST | /cogita/session/{id}/game | Cogita/Cogita.Game.cs:46 | Game rules |
| GET | /cogita/session/{id}/game | Cogita.Game.cs:47 | Game state |
| POST | /cogita/session/{id}/position | Cogita.Game.cs:48 | Position |
| POST | /cogita/session/{id}/game/value | Cogita.Game.cs:49 | Game value |
| POST | /workspace/cogita/sessions | Cogita/Cogita.Session.cs:68 | Create session |
| GET | /workspace/cogita/sessions | Cogita.Session.cs:69 | List sessions |
| GET | /workspace/cogita/session/{id}/seats | Cogita.Session.cs:70 | Seats |
| POST | /workspace/cogita/session/{id}/keys | Cogita.Session.cs:71 | Session keys |
| DELETE | /workspace/cogita/session/{id} | Cogita.Session.cs:72 | Delete session |
| GET | /seat/{token}/cogita/sessions | Cogita.Session.cs:74 | Seat: sessions |
| POST | /cogita/join | Cogita.Session.cs:77 | Join by code |
| GET | /cogita/session/{id} | Cogita.Session.cs:78 | One session |
| GET | /cogita/session/{id}/events | Cogita.Session.cs:79 | Events |
| POST | /cogita/session/{id}/events | Cogita.Session.cs:80 | Post events |
| POST | /cogita/session/{id}/state | Cogita.Session.cs:81 | State |
| POST | /cogita/session/{id}/link/end | Cogita.Session.cs:83 | End link |
| POST | /cogita/session/{id}/link/new | Cogita.Session.cs:84 | New link |
| POST | /cogita/play | Cogita/Cogita.Temporary.cs:49 | Temporary play |
| DELETE | /cogita/play/{id} | Cogita.Temporary.cs:50 | Delete temporary play |
| GET | /workspace/library/{id}/live | Cogita/Cogita.Together.cs:51 | Live grants of a base |
| PUT | /workspace/library/{id}/entry/{entryId}/live | Cogita.Together.cs:52 | Set live grant |
| GET | /workspace/cogita/together | Cogita.Together.cs:53 | My together links |
| PUT | /cogita/session/{id}/file/{fileId}/{n} | Cogita/Cogita.TogetherFiles.cs:35 | Put piece of a together file |
| GET | /cogita/session/{id}/file/{fileId}/{n} | Cogita.TogetherFiles.cs:37 | Get piece |
| POST | /telemetry/map | Cogita/MapTelemetry.cs:57 | Map load telemetry (anonymous) |
| GET | /telemetry/map | Cogita/MapTelemetry.cs:62 | Map telemetry read |

Live room / contests / hub (`Cogita/LiveRoom.cs`, `CogitaHub.cs`): no `Map*` lines found in those files.

---

## G. Visible screens per part (component files)

### G1. Library (LIB) — FE/library/LibraryView.tsx (main), plus named components

| Screen / tab | Component file |
|---|---|
| Libraries list, root | LibraryView.tsx:103 (`LibraryView`) |
| Shelf („polka") | FE/library/shelf/Shelf.tsx (`ShelfPage`, `useShelf`) |
| Works / Music / Quotes / Persons tabs | `KindList` in LibraryView.tsx (tab list :91-96) |
| Entry editor | FE/library/LibraryEditor.tsx |
| Map | FE/library/LibraryMap.tsx |
| JSON | FE/library/libraryJson.ts + LibraryView JSON tab |
| Settings | LibraryView.tsx `Settings` |
| Duplicates | LibraryView.tsx `Duplicates` (tab `duplikaty`) |
| Old entries + topics to index | FE/library/OldEntries.tsx, FE/library/TopicsToIndex.tsx |
| Source reader (Czytnik) | FE/library/SourceReader.tsx |
| Big screen (piece/score) | WorkScreen (lazy, LibraryView.tsx:284) |
| Quote intake | FE/library/QuoteIntake.tsx |
| Tidy up | FE/library/TidyUp.tsx |
| Music (files, voices) | FE/library/MusicFiles.tsx, FE/library/music.ts, FE/library/voices/ (SongPage.tsx, lines) |
| Liturgy home (tabs resources, songs, calendar, import, history, settings) | FE/library/liturgy/LiturgyHome.tsx; LiturgyJsonPanel.tsx; show/TogetherPage.tsx (razem); show/* |
| Circles (belongs-to, additions, tidy) | FE/library/CircleTools.tsx, CircleMove.tsx, CircleUi.tsx |
| Public library reading | FE/library/LibraryPublic.tsx, libraryOpen.ts |

### G2. Knowledge bases (KNO) — FE/cogita/

| Screen / tab | Component file |
|---|---|
| Wiedza home (entries, add, schema, to-do, proposals, anchors, propose, json, boards, stale, settings) | FE/cogita/CogitaHome.tsx (`CogitaHome`:124) |
| Entries list and editor | FE/cogita/EntityList.tsx, EntityEditor.tsx, EntityReading.tsx, EntitySelection.tsx |
| Add | FE/cogita/AddForm*.tsx, addForm.ts, `AddTab` (in CogitaHome/KnowledgeParts.tsx:44 `AddHub`) |
| Schema: kinds, add forms, views | FE/cogita/KnowledgeParts.tsx (`SchemaHub`:91), KindForm.tsx, AddFormEditor.tsx |
| Anchors (entries from Library) | FE/cogita/AnchorList.tsx, anchors.ts |
| Boards / issues / cards | FE/cogita/boards/ui/BoardsPage.tsx |
| JSON | FE/cogita/CogitaJson.tsx, json.ts, importPage/ |
| Nauka (what is due) | FE/cogita/LearnView.tsx (`LearnView`:60), LearnPart.tsx, learnHere/, learnNext/ |
| World map / worlds | FE/cogita/LandscapeView.tsx, LandscapeHome.tsx, worldmap/WorldScreen.tsx, worlds/WorldsPage.tsx |
| Path (sciezka) | FE/cogita/LearningPath.tsx |
| Flows (przebiegi), revisions (powtorki), templates (karty) | FE/cogita/FlowsTab? (`FlowEditor.tsx`, `FlowPlayer.tsx`), RevisionEditor, TemplateEditor (in CogitaHome) |
| Stories (odcinki), worksheets (arkusze), class sessions (zajecia) | FE/cogita/episode/, worksheet (WorksheetTab), classSession/ |
| Lessons (lekcje) | FE/cogita/LessonsPage (lessons) |
| Graphics (grafiki) | FE/cogita/GraphicsTab.tsx |
| Classes (klasy), class progress | FE/cogita/classes/ (ClassesTab, ClassPage.tsx, LearnerHome.tsx) |
| Sessions (sesje), live room | FE/cogita/live/, classSession/, LiveRoom client |
| Contests (zawody) | FE/cogita/contest/ (ContestTab, ContestPlay.tsx `ContestJoinPage`:630) |
| Progress (postepy), rewards (nagrody), stats | FE/cogita/Progress.tsx, Rewards*, KnowStats |
| Explore (przeglad), exploration map (mapa) | FE/cogita/explore/, ExploreMap.tsx |
| Offline learning (bez-sieci) | FE/cogita/AwayLearn.tsx |
| Settings (ustawienia), set up | FE/cogita/CogitaSettings.tsx, SetUpPage (CogitaHome) |
| Menu | FE/cogita/CogitaMenu.tsx, menu.ts |

### G3. Scriptorium (SCR) — FE/scriptorium/

| Screen / tab | Component file |
|---|---|
| Scriptorium home (projects, texts, deliveries, text types, rules, unit templates, whole-work templates, JSON, trash, settings, old) | FE/scriptorium/ScriptoriumView.tsx (`Scriptoria` :100-…; tabs :89-98) |
| Writing editor | FE/scriptorium/WritingEditor.tsx, TextForm.tsx, TextArticle.tsx |
| New work (guided) | ScriptoriumView.tsx `NewWork` (:263); FE/scriptorium/work/ |
| Works list | ScriptoriumView.tsx `WorksList` (:319) |
| Work view tabs (review, reading, plan, process, concepts, sources, checks, rules, templates, print, settings, structure, table, data) | FE/scriptorium/work/WorkView.tsx (`WorkView`, tabs :52-56), ReviewView, PlanView, ReadView, CourseView, WorkTree, WorkTable, WorkConcepts, RulesPanel, ChecksPanel, TemplatesPanel, WorkPrint, WorkSettings |
| Songbook (page, screen, song) | FE/scriptorium/songbook/SongbookView.tsx (`SongbookView`:47), kind.ts |
| Trash | FE/scriptorium/TrashView.tsx |
| Workshop (desks, „W toku") | FE/scriptorium/workshop/Workshop.tsx, ContextDesk.tsx, FinishBar.tsx |
| Sermons: capture | FE/scriptorium/sermons/CaptureMode.tsx |
| Sermons: write | FE/scriptorium/sermons/SermonsView.tsx `WriteMode` (:100), SermonEditors.tsx |
| Sermons: describe | FE/scriptorium/sermons/DescribeMode.tsx |
| Sermons: organize | FE/scriptorium/sermons/OrganizeMode.tsx |
| Sermons: publish | FE/scriptorium/sermons/PublishMode.tsx, publish.ts, publishRun.ts |
| Sermon page / player / rooms / showcase | sermons/SermonPage.tsx, SermonPlayer.tsx, RoomCard.tsx, showcase/ |
| Delivery form | FE/scriptorium/DeliveryForm.tsx |
| Text types | FE/scriptorium/TextTypeEditor.tsx, TypeFields.tsx |
| Archive (Archiwum) | FE/scriptorium/ArchiveCard.tsx, archive.ts, archiveLayout.ts |
| Import fixes / undo | FE/scriptorium/importFix.ts, UndoImportPanel.tsx, importUndo.ts |
| Plan editor (text plan) | FE/scriptorium/PlanEditor.tsx |

### G4. Cantorium (CAN) — FE/cantorium/ui/

| Screen / tab | Component file |
|---|---|
| Studio list / create | FE/cantorium/ui/StudioList.tsx (`StudioList`) |
| Studio home (sessions) | FE/cantorium/ui/StudioHome.tsx (`StudioHome`:26) |
| New session (from file or from Library score; free or score) | FE/cantorium/ui/NewSession.tsx, FromLibrary.tsx |
| Recovery (unfinished takes) | FE/cantorium/ui/Recovery.tsx |
| Session screen: record (nagrywanie) | FE/cantorium/ui/record/RecordMode.tsx (+ TrackRows, Meters, AfterTake, Karaoke, SungNotes…) |
| Session screen: regie (rezyserka) | FE/cantorium/ui/regie/RegieMode.tsx (+ HomeView, Card, ListenPass, RetakeRoom, Waiting, Finished) |
| Session screen: edit (edycja) | FE/cantorium/ui/edit/EditMode.tsx (+ RollCanvas, TakesPanel, ChangesPanel, SuggestionsPanel, MacroPanel, RenderPanel) |
| Session screen: mix (miks) | FE/cantorium/ui/mix/MixMode.tsx (+ Strip, BusPanel, ChainPanel, MixGuests) |
| Session settings | FE/cantorium/ui/session/SessionSettings.tsx, SessionScreen.tsx (`SessionScreen`) |
| Devices (urzadzenia) | FE/cantorium/ui/devices/DevicesPage.tsx, ReadyList.tsx |
| Practice (cwiczenie) | FE/cantorium/ui/practice/PracticePage.tsx |
| Licences (licencje) | FE/cantorium/ui/about/AboutPage.tsx |
| Models (sealed models, offers) | FE/cantorium/models/ModelsPanel.tsx, ModelsAccount.tsx, ModelOffers.tsx |
| Exports / publish | FE/cantorium/ui/exports/ExportsPanel.tsx, PublishDialog.tsx, ReportPrint.tsx, SessionFile.tsx, SessionImport.tsx |
| Links to Library/Scriptorium | FE/cantorium/links/ScoreRecordings.tsx, aiStudio.ts, aiRegie.ts, aiBrief.ts |

---

## H. Check scripts (frontend/scripts/app-*-check.mjs) that belong to the five parts

Grouped by filename prefix (heuristic: the file name only; the scripts were not opened).
Files named without `-check` (e.g. `app-scheme-pictures.mjs`) are marked.

**Library (LIB):**
library-check, library-long-media-check, library-merge-check, library-resume-upload-check,
liturgy-check, liturgy-choice-check, liturgy-hours-check, liturgy-page-check, liturgy-show-check,
json-liturgy-check, source-guide-check, source-text-check, text-object-check, text-page-check,
text-select-check, text-table-check, text-view-check, shelf-check, circles-check, circles-desk-check,
copies-check, covers-check, kept-rows-check, set-import-check, notes-check, notes-content-check,
work-tex (named `app-work-tex.mjs`, no -check suffix)

**Knowledge bases (KNO):**
cogita-check, cogita-menu-check, class-check, class-choice-check, class-group-check, class-layer-check,
class-session-check, learn-choice-check, learn-here-check, learn-sync-check, learner-names-check,
lesson-check, lesson-desk-check, lesson-plan-check, lesson-prepare-check, lesson-together-check,
story-ahead-check, story-check, story-checks-check, story-core-check, story-end-check,
story-episode-check, story-listen-check, story-media-check, story-mode-check, story-sample-check,
world-check, world-checks-check, world-checks-scale-check, world-dimensions-check, world-index-check,
world-model-check, world-play-check, world-stage-check, world-story-check, worldmap-check,
worlds-addition-check, worlds-ai-check, worlds-check, worlds-cut-check, worlds-cut-page-check,
worlds-group-check, worlds-height-check, worlds-home-check, worlds-joined-check, worlds-map-check,
worlds-pictures-check, worlds-refs-check, worlds-see-check, worlds-trace-check,
wm-3d-check, wm-arena-check, wm-calculator-check, wm-challenge-check, wm-challenge-screen-check,
wm-chapters-check, wm-daylight-check, wm-feedback-check, wm-feedback2-check, wm-fixture-check,
wm-geometry-check, wm-graphics-check, wm-guardians-check, wm-guide-check, wm-home-check,
wm-hubshape-check, wm-interaction-check, wm-lab-place-check, wm-lab-stage-check, wm-layers-check,
wm-leg-check, wm-loading-check, wm-lod-check, wm-map-check, wm-measure-check, wm-model-check,
wm-motion-check, wm-overlay-check, wm-page-zoom-check, wm-paths-look-check, wm-person-check,
wm-placement-check, wm-presentation-check, wm-region-form-check, wm-renderer-check,
wm-review-empty-check, wm-review-guard-check, wm-runs-check, wm-shapes-check, wm-spacing-check,
wm-station-check, wm-telemetry-check, wm-tip-check, wm-tour-arrow-check, wm-tries-check,
wm-views-check, wm-way-out-check, wm-ways-check,
scene-check, scene-drawing-check, scene-guide-check, scene-kernel-check, scene-layout-check,
scene-object-check, scene-screen-check, scene-solver-check, scene-tasks-check, scene-unit-check,
scene-words-check, lab-check, lab-kit-check, lab-levels-check, contest-check, contest-net-check,
contest-rules-check, session-draft-check, session-host-check, session-link-check, early-question-check,
extra-question-check, feedback-check, follow-check, generator-check, implied-check, drawing-check,
drawing-layout-check, explore-check, adaptive-check, variants-check, way-check, path-check,
tower-address-check, unit-check, levels-check, layers-checks-check, layers-format-check,
layers-scope-check, teacher-notes-check, tags-check, scheme-check, scheme-drawing-check,
scheme-pictures (no -check suffix), ask-check, boards-check, boards-guide-check,
boards-language-check, boards-scale-check, boards-structure-check, boards-walk-check, good-world-check,
subworld-check, map-check, mapmode-check, map-start-check, rewards-check, shuffle-check, detour-check,
sim-check, text-lab-check, bench-check, bench-frame-check, bench-kits-check, bench-ledger-check,
bench-tasks-check

**Scriptorium (SCR):**
scriptorium-fix-check, archive-data-check, workshop-check, work-check, work-import-check,
work-knowledge-check, work-overview-check, work-passages-check, work-progress-check, work-review-check,
work-sources-check, sermon-check, sermon-archive-check, sermon-blocks-check, sermon-board-check,
sermon-home-check, sermon-package-check, sermon-page-check, sermon-scene-check, sermon-showcase-check,
songbook-check, worksheet-check (worksheet kind is a Cogita doc; listed here by name)

**Cantorium (CAN):**
cantorium-check, json-cantorium-check, voices-check (shared with LIB; listed here too)

**Shared / not grouped (unclear from name):**
json-check, json-addresses-check, json-bookings-check, json-calendar-check, json-chat-check,
json-community-check, json-contacts-check, json-lamps-check, json-masses-check, json-parts-check,
json-persons-check, json-progress-check, json-roles-check, json-tasks-check, json-view-check,
import-page-check, import-registry-check, import-check, ai-snapshot-check, ai-texts-check,
ref-names-check, place-link-check, reading-check, reading-list-check, context-check, sentence-check,
selfcheck-check, lemma-check, lemma-code-check, lemma-lessons-check, lemma-quilt-check,
lemma-templates-check, tex-check, workspace-checks-check, workspace-core-check,
workspace-editor-check, workspace-evidence-check, workspace-lab-check, workspace-print-check,
workspace-run-check, workspace-teach-check, mountain-check, who-reads-check, goal-verdict-check,
duty-check, urgency-check, choice-check, text-lab-check (also under Cogita), bench-* (also under Cogita)

Total app-*-check.mjs files: 317 (ls count); none of this section was verified by opening the files.

---

## Gaps and limits (for the reviewer)

- Section A is complete for the view-level routes and the tab/word parsers I could find; lower-level sub-words inside single components (e.g. the full set of query parameters in `?…`) were not enumerated.
- Section B: the reader file for `recreatio/lab*` and `recreatio/module`/`part` was located by grep only.
- Section D lists the part modules that read the five parts; labs and map modules were excluded on purpose.
- Section F: `Cogita/LiveRoom.cs` and `CogitaHub.cs` contain no `Map*` calls; the live room and contest endpoints may be registered elsewhere (not searched further).
- Section H is a filename heuristic, not verified by reading the scripts.
- `notes` collection entry kinds (E6) and the Cogita `bench` area were not enumerated.
- Line numbers in sections A and G for component-level screens are file-level only where stated.
