# Cogita in the workspace — the decided design

Status: decided on 2026-10-15 from your answers on the page “Cogita rebuild questions” (https://claude.ai/artifact/YQqNZJkSHqu4NQSNhy4bwf). Built on 2026-10-16 (§19). Changed on 2026-10-16: Cogita has its own container, the knowledge base, beside the library (§2.1, §18 row 13). Changed on 2026-10-23 (three parts, IMPLEMENTATION-LOG P1–P5): no built-in content schemas — the owner writes the kinds or imports a template file; statements are entries of any kind with a `blocks` field; no topics — views order by kind axes; the Scriptorium (SCRIPTORIUM.md) holds the writing.

- This file is the target and the only Cogita document. The older background documents (`CogitaAim.md`, `cogita-graph.md`, `COGITA_DESIGN_THINKING.md`) were removed on 2026-10-17; the definitions the code still cites from them are kept in Appendix A.
- A bracketed id such as [B11] points at the question on that page; F01–F47 are the old features and P01–P18 the integrations.
- §18 lists how the open points were settled on 2026-10-15.

## 1. The rule

- **Nothing is lost.** Every ability of the old Cogita stays. It is reformed, and abilities may merge into broader pieces [A8].
- **You declare, the code provides mechanics.** Kinds, questions, revisions, narratives, rules and looks are declared by you and reused as templates.
- **No second access model.** Areas, roles, links and seats carry Cogita. Its container is the knowledge base, a structure beside the library (§2.1).
- **The service stays blind by default** [N8]. The exceptions are in §15.
- **Placement.** Cogita lives in the workspace view **Nauka**, beside **Biblioteka**. Public parts are pages [A1].
  - The interface is Polish only [A3].
  - cogita.pl comes later; public courses start on recreatio.pl [A2, P10].
- **First uses** [A4]:
  - your own study and sermon knowledge;
  - confirmation candidates;
  - school and catechesis classes;
  - live quizzes at parish events.

  Drill (revision) is built first [A5].
- **Start empty.** No old data is carried over [A7].
- **Legacy goes last.** Cogita is the last legacy part still in use. Once it is rebuilt, the whole legacy code goes [N7]: `frontend/src/legacy`, `backend/legacy` and the switch in `main.tsx`.

## 2. Content: the knowledge base with a declared schema

### 2.1 The store

- **Three parts side by side** (2026-10-16; the third on 2026-10-23):
  - **The library** (Biblioteka) normalises every reference: works, quotes, persons as authors, media files (LIBRARY.md).
  - **The Scriptorium** (Skryptorium) holds the writing: texts, deliveries, projects, the owner's text types (SCRIPTORIUM.md).
  - **The knowledge base** (Baza wiedzy) is what Cogita teaches: the owner's kinds and entries (places, persons as subjects, events, mysteries, comments…), questions, templates, revisions, flows, views, sessions and progress.
- **Whoever makes the claim stores the connection** (2026-12-25, common goal, decision 3; it replaces "references run in one direction"). A text says what it is about (its field „Knowledge entries", `about`, may name a tower of a knowledge base); a knowledge entry says which book it comes from; a note says whose brother he is. The word of the connection says what it means; the way back is never stored, it is computed in the browser from the stores this tab has open (`library/refIndex.ts`, `library/pointsAt.ts`), and an overview computed that way says which readable stores it did not look at (`ui/Missing.tsx`). So the Library and the Scriptorium may point into a knowledge base, a knowledge base into both, and a tower shows the texts that speak about it („Where I spoke about this").
- **One storage engine** [N1]. All use the 0064 store: one sealed document per entry under the area key, incremental sync, and 409 `stale` on version conflicts. They are told apart by `app.library.kind` (`books`, `knowledge` — migration 0110 —, `writing` — 0124).
  - Area access is knowledge-base access [L1].
  - A course is one knowledge base, and an area may hold several [L7].
- **References instead of copies** (replaces [B15]). A knowledge base names its sources in its settings, from any area:
  - **libraries, for references only**: their works, quotes and persons can be pointed at in fields and cited, and card templates over them make cards of their entries;
  - **Scriptoria** (2026-10-23): their texts, deliveries and projects are material like a library's, and their **text types are kinds of the base** (§2.2);
  - **other knowledge bases, for reuse**: their kinds, entries, templates, revisions, flows, looks, rules, values and dependencies count here, and they are changed only there.
- **Rules for sources** (the rule for all parts: [ARCHITECTURE.md](ARCHITECTURE.md), "Public is the base").
  - A reused base brings its own sources along, up to 12, with no circles.
  - Each source is read with access to its own area. Whoever cannot read it simply does not see it.
  - Nothing is copied, and the service does not learn about references.
- **Big libraries** hold up to 200,000 entries [F6] (`Cogita:LibraryMaxEntries`; what counts: [LIBRARY.md](LIBRARY.md), "How many entries"). The import page shows the
  number now, after the import and at most, before anything is saved. The sync brings a large library in pages (`Library.Pages.cs`). They get an encrypted copy in IndexedDB, sealed with the area key and cleared at sign-out [N2] (in pieces: `library/keptRows.ts`).
  - The browser searches and filters; there are no blind indexes [N3].
  - On a phone, entries are opened lazily against a local index rather than all at once.

### 2.2 Schema as data

**Kinds are entries of the system kind `kind`.** Each declares:
- a name;
- a **label pattern** such as `{givenNames} {surname}` [B8];
- the **field that tells entries apart** in search results [F4];
- optionally a **reading pattern** (`reading`, 2026-10-31): markup with `{field}` slots for how a learner reads an entry
  of the kind (the „Nowy temat” panel, the explanation after an answer; `reading.ts` `formatReading`) — markup stays
  markup, plain text stays text, a list alone in its line becomes points (folded under a bold heading), a reference a
  link with its name, a reference with a place a footnote, other fields their text; a part up to a blank line whose
  fields are all empty disappears with its heading, a half-empty line loses its dangling separators; the first
  paragraph is the lead. Without it: the summary (a field `summary`/„Streszczenie”) or the first paragraph, then the
  text fields, dates and places. The kind editor shows it live on the kind's first entry;
- its fields and its card templates [D8].

**No kind comes by itself** (2026-10-18), and **no built-in content schema** (2026-10-23, decision 2). A new knowledge base has no kinds. „+ Rodzaj” adds an empty own kind; ready-made schemas are JSON files in the repository (`templates/cogita/*.json`, below), imported under Schemat → "Schemat jako JSON". Built in are only `question` (the engine's learning item — grading depends on it; offered as "+ Pytanie" in Wpisy) and the kinds of the other parts (`person`, `work`, `quote`; `text`, `delivery`, `project`), which a base points at and learns from. A built-in kind is listed only where it was changed or where entries of it exist — the engine still knows all of them. **Every kind can be removed**, a built-in one too. The removal is counted first and listed in the question: entries only of this kind are deleted (with the progress of their cards), entries with another kind lose only this one, entries from source bases stay there, references of other entries to the deleted ones are taken out, reference fields of own kinds pointing only at it are removed (pointing at several: no longer at it), card templates only for it are deleted (for several: without it), add-form steps of this kind are removed (a form without entry steps is deleted), collections lose the deleted entries. A kind that comes from a source base is removed there (`kindRemoval.ts`).

**Field types** [B2]:
- line, long text, and markup (with citations and footnotes);
- **blocks** (2026-10-23, "Treść w blokach"): paragraph, ordered list, unordered list, table; list items and table cells are runs `{text}` or `{ref, locator}` — a real reference with a place. A kind with a `blocks` field is a kind of **statements** (§3);
- number with a unit and, since step 13, a **quantity** (below), and date with precision (year, month or day);
- yes / no / unknown, and choice from a list;
- reference to one or more kinds;
- media (image, audio, video, document) and web address;
- ordered list, and place (a geo point);
- **range with several segments** [B6].

Formula, code and duration are not field types.

**Quantities** (step 13, 2026-10-23; target architecture B.11, decision 15). `core/quantities.ts` holds a small subset of QUDT: seven base dimensions, 33 quantity kinds and 135 units, each with its factor (and offset) to SI. The ids are QUDT's local names (`Torque`, `Energy`; `N-M`, `KiloN`, `DEG_C`).
- Two kinds may share a dimension and still differ. Torque and energy are both M L² T⁻². `N·m` measures torque and, ambiguously, energy; `J` measures only energy.
- **A number field names its quantity** (`quantity`, beside the display unit). A value is then typed in any unit of that kind ("1,5 kN" into a field in N). It is stored as typed, with the unit's id and the SI value: `{ "value": 1.5, "unit": "KiloN", "si": 1500 }`.
  - Lists, filters, sorting and cards read the number in the field's own unit (1500).
  - The value is shown as typed ("1,5 kN").
  - A filter may name a unit ("masa > 2 kg" over a field in grams).
  - Old plain numbers stay; they are in the field's unit.
- **Existing units map to a kind where they are unambiguous, at read time.** "kg" means mass and "m/s²" acceleration. "N·m" stays without a kind until the author picks one: the schema editor says „może znaczyć: energia albo moment siły — wybierz”. No entry is rewritten.
- **Engines stay engine data.** The labs keep computing in SI (`lab2d/engine/materials.json`, `particles/engine/species.json`). Their readouts name a unit from the shared list (`lab/LabFrame.tsx` `labQuantity`; the particle lab's inspector uses it).

**Values:**
- A field may be multi-value [B5].
- A field declared “may be uncertain” carries, for each value [B3]:
  - a state: known, approximate, disputed, unknown, not applicable or pending;
  - a source;
  - a note.
- A source is a library work plus a locator (`s. 23`, `J 3,16`). The existing citation code formats it as a footnote [B4].

**Relations:**
- A reference field names the other side (“wrote” / “written by”), and the other side shows it as a backlink [B9]. Since 2026-10-22 "Odwołują się tutaj" also lists what points without a field ("Wspominają go"): `[[…|@…]]` in markup and statements, revisions, flows, views, collections and texts of Scriptoria — from the one reference index (LIBRARY.md, "References and places in the Scripture").
- A symmetric relation is stored once [B10].
- A relation with data of its own is an entry of a relation kind [B9].
- **A link of a structure** (2026-10-25, [WYWOD.md](WYWOD.md)): the owner may declare a reference field as
  „Połączenie w strukturze” (`structure`).
  - `up`: this entry lies under the one it points at („Należy do”, „Odpowiada na”).
  - `down`: the entries it names lie under it („Argumenty za”).
  - Such fields build trees: the step „Idź po strukturze” and the mode Struktura (§2.3) follow them.
  - They do not count for Informacja / Interpretacja (§3), they stay out of „o: …” and card subjects, and they are not
    a content dependency in „Do zrobienia”.
  - Fields are matched by this declaration only, never by their key or role.
- **A learning order** (2026-10-27): a reference field declared „Kolejność nauki” (`prerequisite`) says what has to
  be known first. `up`: what it points at comes before this entry („Wymaga”); `down`: what it names builds on it.
  The engine reads only this declaration (§6, „The learning order”). Set in Set up → Rodzaje wpisów → the field → „Kolejność nauki”.
- **A field shown only for some values** (`when`, 2026-10-27): „Pokaż, gdy” names a choice field and its values; the
  editor hides the field otherwise and keeps its value. The question kind is built this way (§3).

**Several kinds per entity** [B11]. The entity has the union of their fields, and its label comes from its first kind.

**Not wanted:**
- subentities [B7];
- per-statement aliases [B17];
- private fields [B18]. Neither own nor built-in kinds have them: since 2026-10-22 who reads a field is decided by the area that holds the entry.

**Scope and templates:**
- A schema belongs to one library [B12].
- A schema template, with its card templates, is exported and imported as an independent copy [B12, D8].
- A **public template library** on recreatio.pl, which you maintain, offers Słownictwo, Katechizm, Historia, Książki and others [B14].
  - The old library templates (vocabulary, knowledge map, course, research, flashcards) become such templates, together with view presets [F05, F45].

**A reference with a place** (step 11): a `ref` field with `locator: true` stores each value as `{value, locator}`. A psalm is the Bible of a source library plus "Ps 110", and an entry of a lexicon is the work plus "s. 23".
- A Bible place is read and written alike, with the edition's siglum: "Ps 110,1-7 (BT)" (`placeText`, `library/bible.ts`).
- "Fragment Pisma" finds the entry (`refsOf` reads `{value, locator}`).
- The Bible's text is not stored (decision 12).
- In Schemat, a reference field gets a tick "z miejscem", and the entry editor gets a place input next to the picker.

**Template files** (2026-10-23, decision 3; before: "Gotowy schemat" in the menu, step 11). Ready schemas with their card templates and add forms live as files in the repository, one per schema, in the schema format (`recreatio.cogita.schema`). The owner imports a file on its own (Schemat → "Schemat jako JSON" → Import, with the plan as the question); nothing of them is in the frontend:
- **`komentarz.json`**: the kind "Komentarz" — `about` "O czym" (references with a place, several, to any kind in any store the base reads) and `content` "Treść" (`blocks`), named by its thesis — with the card templates "Teza" and "Tabela z treści".
- **`slownik.json`**: Język, Słowo (tekst, język), Tłumaczenie (słowa), Synonimy, Antonimy, with four "Słówka" templates.
- **`psalterz.json`**: the breviary schema with "Miejsce w Piśmie" as a reference with a place.
- **`pytania.json`** (2026-10-27): ways of adding questions („Prawda czy fałsz — kilka naraz”, „Pytania słowami”,
  „Jedna dobra z kilku”, „Fiszki”) and the view „Pytania według rodzaju”. Generated from the app
  (`scripts/pytania-template.mjs`); `app-cogita-check` fails when it drifts.
- **`podstawy.json`** with **`przyklad-atom.json`**: „Pojęcie” with „Wymaga” as its learning order, a card template, a
  gated revision and the view „Od podstaw”; the example is the atom (atom → nucleus and electron → shell → orbital →
  configuration) with questions of several types.
- **Schemes describe a kind of knowledge, not a kind of book** (2026-10-27, after review): every scheme serves many
  works, and a place in a work is always a reference to a Library work with a place — pages (also pages of a part
  numbered on its own), verses, numbers, minutes are read by the Library, never by Cogita.
- **`fakty.json`** — Fakty i źródła: „Fakt” (one claim about the world: headword, kind of claim, when, where, about
  whom, period, the source with its place, how the source tells it, the judgement after checking — confirmed,
  probable, disputed, simplified, false, fiction, not checkable — other sources) and „Okres” (`@czas/okres`: an era
  or stage with its span as a date range). For a novel about a real person, a history textbook, a report, memoirs,
  a recorded debate; cards „Kiedy?”, „Co wiadomo?”, „Czy to się zgadza?”.
- **`zbior.json`** — Zbiór: „Pozycja” (an item of a set to recognise and tell apart: number, designation, beginning,
  what it is about, marks, a picture or sound, group, where it stands in one or more works, what it is easily
  confused with and how it differs, when it is used) and „Grupa”. For the prefaces of a Missal, songs of a hymnal,
  psalms, articles of a code, works of a catalogue; cards „Która to?” by beginning or by picture/sound, beginnings ↔
  designations, „Czym się różni?”.
- **`ksiazka-AI.md`** — the guide for one's own AI to turn any book into all this (§14): the layers and their schemes,
  then a menu.
- `app-cogita-check` imports all three and checks that the templates in `komentarz.json` are the presets.
- **Importing a file again** (2026-10-25, [WYWOD.md](WYWOD.md) §4): its kinds, card templates and forms carry lasting names (`@komentarz/rodzaj`, `@komentarz/t-teza`, `@psalterz/f-nieszpory` …) and are changed in place — a kind the owner renamed is found again instead of a second, empty one being made. A template or form imported before the files had names is recognised by its name and kinds, only when exactly one such exists, and only after every document has taken what it names (two passes). Kinds that exist are completed: the document's fields in its order, the others kept behind their old neighbours; name, label, `tells` and `system` kept unless named, and the review says what changes. An import never removes a field.
- **The import review** (2026-10-25; one page since 2026-12-26, `importPage/`, `importReview.ts`, `ImportReviewPanel.tsx`; COGITA-ORDER.md "As built: the import"): Import, and the same list under Set up → Rodzaje wpisów. Each change to an existing entry, document or kind is listed field by field (now, then; only the parts that differ, in words) and its proposed value can be edited first. **What only adds or corrects is ticked** and can be unticked, as are new entries. **What takes something away or counts differently waits for a decision**, and the button waits with it: a deletion, a list that loses members, another right answer, another prerequisite, a flow, view or settings that lose something. The world is checked as it will be, in memory, before anything is written. An import completes an existing entry: fields it does not name stay, `null` removes one, its kinds stay and the document's are added.
- **One plan, one save** (2026-11-03, after the owner's Bosko import lost its new kind): the preview, the review and the save use ONE plan per document (`importSession`; the same document gets the same ids for its new items, `importIds`), so the ids in the preview are the stored ids. The save is one batch in dependency order (new kinds with their lasting names, changed kinds, new entries, changed entries, then documents — views after what they name), written by the service in one transaction (`/workspace/library/{id}/entries/save`): all or nothing, and a refusal names every item. Nothing is dropped silently: a save that would store a reference to a kind or entry that would not exist (a field's `to`, an entry's kinds, a ref value, a view's source/group/axis, anything pointing at an unticked new item) is blocked with one line per item and field (`importProblems`); a skipped `@name` is a warning naming the entry and the field. The review counts what really changes („Nic nowego i nic do zmiany” for the same file twice). Right after the save the AI snapshot is rebuilt, and the MCP says when a snapshot is older than the last change. 2026-12-08: an import that deletes entries a work in the Scriptorium uses changes that work in the SAME transaction (`/workspace/library/save-together`; WORK.md → "Both parts always in step").
- **Name spaces of an import:** kinds and entries share one; each sort of document has its own, and a reference inside a document goes first to the sort its key names (`collection`, `view` …). A stored entry never changes its sort (`CogitaLibrary` refuses). A name with „/” is a reference only in a reference field or a cell's `ref`; in a text field it is text. Entries from a document of steps remember it (`_refDoc`), and the review says when another document reaches them. Merged entries keep both names (`_refs`); a row reaching the kept entry by the dropped name only fills what is empty. Export writes `@name` for the base's own ids inside views (steps, groups, axes, `#axis:` columns), templates, revisions, flows, collections and forms, so it can be imported into another base.
- **Names survive every save** (2026-12-25): the lasting name (`_ref`) and the carried names (`_refs`) of a stored entry, kind or document stay through every import, re-import, whole world, part, C30 change, merge and direct save — `keepNames` in `store.ts` puts them back into each save input (`entityInput`, `kindInput`, `docInput`); a name only ever comes from `"ref"`, so `"_ref"`/`"_refs"` written in a file are ignored (`json.ts`). Before, a document given by id with `"_ref"` in the file (revision, collection, template) and a direct `saveDoc`/`saveEntity`/`saveKind` with those keys replaced or dropped them. Check: `app-ref-names-check.mjs` (every path, also a staged save of more than 2000 items).
- **Whole world over the old one: texts keep a tower** (2026-12-25): an item a whole-world import would delete that texts of the Scriptorium point at stays unless the owner says "Delete" (it does not hold up the button), with „17 texts point here” and a group of its own in the review. Only texts count (Scriptorium stores; a delivery counts for its text, joint 2 `textsAbout`) — a quote, a work or another Library entry pointing at a tower does not keep it. An explicit `"remove": true` shows the count and waits for a decision like every deletion. This is apart from what the FILE points at (`pointed`, `wholeWorldKept`). Under the list `<Missing>` names the Scriptoria this tab has not opened; after opening them the counts are made again (the owner's own ticks stay, `Decisions.chosen`). `json.ts` stays pure: `planImport(…, { pointedBy })`, the review injects `importTexts.ts`, which loads joint 2 on demand; `importSession` plans again when the opened stores change. The service's check (MCP `check_import`) cannot see texts: it plans as before and lists such items as deletions, and the format description says so. Check: `app-import-check` §10.

**Schema changes** keep the values of removed or retyped fields, marked “outside the schema”, until someone resolves them [B13].

**The kinds of the other parts** (person, work, quote; text, delivery, project) are built in as kinds a base points at [B1].
- Citations, the ISBN lookup and LaTeX keep running on the library and Scriptorium code.
- They find their fields through **field roles** (authors, title, year, container, locator…).
- **Text types are kinds** (2026-10-23, `textTypeKind`): the text types of a Scriptorium the base draws on are kinds of the base (their id, name and fields). A text carries its type as a second kind (`entityOf`), so its type fields ("Tajemnica", "Obszar") stand next to the core fields. They are foreign kinds (`isForeignKind`): material and reference targets, never created in the base.
- **Old kinds** (`knowledge`, `comment`, `topic`) are gone. Their entries and saved changes stand under the tab **"Stare wpisy"** (shown while there are any; `oldInBase.ts`), to look at and delete; an import naming them as `builtin` is skipped and named.

**What the service sees** [B20]:
- only `entity`; the kinds and their names stay inside the sealed document;
- nothing is published one by one any more (step 8, 2026-10-22): a base is read by whoever reads its area (§13).

**Merging duplicates** [B16] rewrites every reference onto the entry that stays. The other becomes a tombstone pointing at it.

**Version history** [N9]: every save keeps the previous version, and restoring writes it again, as chat messages already do.

**Beyond learning.** Your own kinds also hold non-learning data. The existing registries (Kartoteka, addresses) stay as they are [B19, P18].

### 2.3 Views

- A table with column filters and sorting, a tree by kind, a graph canvas whose positions all authors share [F2, F3], and (2026-10-24) **Struktura**: entries with what their references lead to, as one readable whole (§14.1).
- Saved views (filter, columns, sorting) can be shared by a link [F7].
- **A view is a selection in steps** (2026-10-22, step 9; `views.ts`, `selection.ts`). The steps are the ones a revision graph uses, with the same settings and the same code:
  - a source: everything, a kind (also a kind of a source library or Scriptorium — a text type too —, optionally from one source), a collection, a list, **Z wpisu** (what one entry points at);
  - **Idź po odwołaniu** (`follow`): along one reference field or all of them, or backwards to whatever points at the entries (fields and markup, library material too);
  - **Idź po strukturze** (`structure`, 2026-10-25): along the structure fields (§2.2), down or up, to the end or one level;
  - **Filtr** (`filter.rule`): the collections' rule.
- **Struktura as a whole** (2026-10-25, `StructureView.tsx`; [WYWOD.md](WYWOD.md)). The roots are the source entries;
  a question is headed „Pytanie wiodące”.
  - **Below a root:** a structure step's descendants. Siblings are ordered by their place in the work: the first
    reference with a place to a Library work, read with that work's place scheme. When the work cannot be read, the
    scheme is recognised from the places.
  - **Choices and display:**
    - a tree or text order (Aquinas articles divided into Zarzuty · Sed contra · Odpowiedź · Odpowiedzi na zarzuty);
    - places shown relative to the root;
    - steps after a structure step to the end (e.g. „← O czym”: comments) apply at every step.
  - **The view's `outline`:** `{chip, order?, by?, tie}` sets the field shown above each step, the order (left out: the
    reader's last choice, else text order for Aquinas and the tree for the rest), a field that orders one level first
    (`by`, e.g. the time of a story; else the place in the work), and the field for ties at one place.
  - **Several parents:** a structure field with `multi` puts one entry into several trees (an event in its chapter,
    in the chronology, in a stage of a character).
  - **Opened at a node:** a view can be opened at an entry (`wpisy/widok/<view>/<entry>`). Everything before its
    first „Idź po…” becomes that entry.
- The tree groups by kind, by the values of a field, or by an **axis** (2026-10-23, decision 8; `selection.ts` `Axis`). **An axis is a kind**: its entries are the values (20 entries of "Tajemnica"), ordered by a number field of the values (`sort: { field }`) or by the order in which another entry lists them in a multi-reference field (`sort: { list, field }`), otherwise by name; optionally under **headings** — a reference field of the values (Tajemnica by "część", Obszar by "grupa"). **An entry belongs to a value** if it points at it through a chosen reference field (`via`; none chosen: any), directly or through one step (`through`: first along this field to another entry, which points at the value). An entry can stand in several groups. Topics and "axes of topics" are gone; an old grouping by topics is shown as a notice in Wpisy and on pages.
- In **Wpisy**, "Rodzaj" and "Filtr" are short cuts into the steps; "Wybór i grupy" edits them all (`ViewSteps.tsx`). A view saved before step 9 (`kind` + `rule`) reads as steps and is written in the new shape; the JSON export and import do the same.
- **On a page**: the module **Widok** (`view`) shows a saved view as a table or a tree, with search, sorting and a clicked entry opened below it. Each module keeps its state in the address under its own scope (`?<scope>.q=…`, `pages/partQuery.ts`), so two views on one page do not disturb each other and a link carries the state.
- **Matrix and map** (step 10). A view can be a **matrix**: rows and columns are two groupings, usually two axes such as **"Tajemnica × Obszar"** — 20 mysteries of the rosary (under the headings of their part) × 12 Marian areas (under their groups). Every value of an axis gets its row or column, also an empty one; headings stand over the columns and between the rows (`MatrixGrid`); a cell holds what belongs to both (`viewMatrix`), and a click opens it. A view can also be a **map**: the knowledge map's fog over the view's entries.
  - Sources at the start of a view count together, so one view can hold sermons and statements (`text` from a Scriptorium source — placed by the fields of its text type — and the base's "Komentarz").
  - A table column can be an axis (`#axis:<kind>`), which shows the values of that kind the entry points at.
- **Inner views with a path** (step 10). On a page a cell opens its entries below the matrix (`c=<row>~<col>`), and an entry opens itself (`e=`): a statement with its blocks, a sermon whole with its plan and deliveries (`d=`), anything else as a card. A breadcrumb leads back, and the address carries the whole path.
- **Actions** (step 10, `viewActions.ts`):
  - **Ucz się tego** (pages): the cards of what is shown, asked without an account.
  - **Powtórka z tego widoku / z tego pola** (Wpisy): a revision made of the same steps (`viewToRevision`; leading sources through "Razem").
  - **+ Nowy wpis tutaj** in a cell, or on an empty "+": a new entry carrying the cell's context — the values of both axes go into fitting reference fields (a chosen `via` field, else one pointing at the value's kind, else one pointing at any kind: "O czym"), a field's value into that field. An entry of the base stays in the base; a sermon of a text type is created in the Scriptorium that holds the type, with the values in its fields.
  - **Dodaj do planu** in a cell: the cell's entries become new points at the end of a sermon's plan. A quote is embedded and anything else becomes a link.
- **Retired** (step 10): `entity-table`, `topic-explorer`, `knowledge-map` and the archive's table layout. They left the palette, and existing placements keep rendering; since 2026-10-23 the topic explorer shows only a notice (topics are gone). The converter "Porządki → Moduły stron → Widok" was removed with Porządki (2026-10-23).
- **Choosing many** (2026-10-18): in the table, the box in front of a row, Ctrl+click, Shift+click (everything between), dragging over the boxes, or holding a row on a phone; once something is chosen, a click chooses instead of opening, Esc clears. A bar floating at the bottom (so the list does not move) acts on them: set a field for all (add, replace or remove a value, clear — e.g. the language or a topic), put them into a collection (an existing or a new one), delete them (the question says how many other entries point at them; entries from source bases are left alone).
- Library content appears in the workspace search, Ctrl K [F5, P12].
- “Looks per kind” replace the old approaches, such as the citation view and the vocabulary card [F47].

### 2.4 Adding many at once: forms (added 2026-10-17)

A **form for adding** (Formularz dodawania, doc kind `addform`) says once what one typed row becomes, so a long list is typed, not clicked: “car” Enter “samochód” Enter, next row.

- **The form is a graph** on the model of §4 (nodes, ports, edges, JSON), drawn in its own React Flow canvas because a node shows the fields of its kind:
  - `pick` — **chosen on top** (Na początek): an existing entry such as a language or a category, chosen once and kept for every row until changed; required or optional, one or several, with a default;
  - `entry` — **made from each row** (W każdym wierszu): an entry of a kind. Each field gets its value typed in the row, set once on top, or fixed in the form. Every reference field is an input; an edge from another node fills it.
- **Several in one row.** A node marked “kilka w wierszu” takes several values (Ctrl+Enter or “+ kolejne”). A reference field that takes ONE entry then makes one entry per value (each pair: two English words × one Polish word = two translations); one that takes several takes them all into one entry.
- **Nothing twice.** An entry that already exists is used instead of a new one, recognised by the single-valued fields the node sets (text and language) or by the fields chosen in the form. What it lacks (another topic) is added; entries from a source base are used, not changed. This holds inside one list too (“zamek” for castle and lock is one word with two translations), so retrying a row is harmless.
- **A row with a value that does not fit** (“abc” in a number field) is left out whole. A node is made only when every row entry it is connected to is in the row (a translation needs all its words); otherwise it is skipped with the reason.
- **Keys** are part of the form: Enter, Ctrl+Enter and Shift+Enter each do one of: next field (in the last one: save the row), another value here, save the row, a new line in long text, nothing.
- **Pasting a list** from a sheet or text: one line per row, the columns in the order of the typed fields (tab, ;, =, “ - ”, | or , — recognised by itself), several values in a cell split by a chosen sign. The plan is shown before anything is saved.
- **Saving** runs in the background, row after row, so the next row can be typed at once. Each row can be undone (what it created, unless a later row already uses it).
- **The form describes itself**: the sentence list under the designer and under “Jak działa ten formularz” is generated from the form.
- **Starting points.** “Z rodzaju: X” builds a form from a kind: a kind that is typed (Słowo: its label fields) gets its references as choices on top; a kind that only connects (Tłumaczenie: z → Słowo, na → Słowo) gets an entry per reference — two where the field takes several (a translation with one field “Word” gets “Word 1” and “Word 2”) — whose own references become choices on top: one per row entry where the field takes one entry (each word its language), shared where it takes several (topics).
- **The designer** (reworked twice on 2026-10-17, on request): on top the name, “Zapisz formularz” (“Zapisano” when nothing is unsaved), “Wypełniaj →” and a menu with “Usuń formularz”; then the tools (“Na początek”, “W każdym wierszu” with the kinds, “Kolejny taki jak …”). Below, **the canvas on the left and the nodes on the right**: one module per node, as an accordion — the node chosen on the canvas or by its title is open, so the node and its settings are seen side by side (the first row entry is open at the start; on a phone the modules follow the canvas). Under both: the row order, the keys and the pasting rules, then the generated description. **“+ kolejny taki”** adds the next row entry like this one (the next language): the same kind and fields, its own empty choice where the original had one of its own (its language), the shared choices (topics, and any choice that feeds a field taking several), and the same target where that field takes several.
- **Row order** (“Kolejność pól w wierszu”, form key `order`): the order of the typed row entries — where Enter goes next and how the columns of a pasted list stand — set with ↑ ↓ above the keys. Without it the canvas decides (column, then height); a new “kolejny taki” is placed right after its original.
- **Choosing an entry** (everywhere a reference is picked: the choices on top, the defaults in the designer, reference fields in the entry editor): type to search, or open the list with the arrow; when nothing matches exactly and the place takes exactly one kind with a text field (the one in its label, else its first line), the list ends with “+ Utwórz „…” — Rodzaj”, which creates the entry and chooses it.
- **Editing what is there** (“Edycja tego, co już jest”, beside “Dodawanie” on the filling screen): the saved entries shown in the shape of the form — a row per connecting entry (a translation, a group), its entries in the columns of the row entries that would have made them (the words per language), empty places where something may still be added. The choice on top is the filter: English–Polish shows no German rows. Texts are changed in place; values are added (found or made as when adding, with their language and topics), taken out of a row (×), rows deleted — and nothing is saved until **one button, “Zapisz zmiany (n)”**; leaving with unsaved changes asks first. A field that takes ONE entry (the “z” of a translation) cannot be left empty (delete the row instead) and offers “+ dodaj” only while it is empty; one that takes several (the words of a group) always offers it. Entries from a source base are shown, not changed; a value that fits no column (a language the form does not know) stays on its entry, unseen. A form without a connecting entry shows its first column only.
- **Where.** Built under Set up → Sposoby dodawania (`schematy/dodawanie/<id>`), filled under Wpisy → Dodaj (`dodaj/<id>`, and Ctrl K) — §14.1. Forms belong to the schema JSON (`forms`) and travel with it; a reused base’s forms are usable here.
- **A form as JSON** (2026-10-19): under each form „Formularz jako JSON” exports it with the own kinds it needs (in the schema format, so the Schemat import takes the same document) and imports one beside the generated description: the same `ref` changes the form in place, a new one creates a form. „+ Formularz → Z JSON (wklej)…” imports a form that is not here yet. The form import takes kinds, card templates and forms only; anything else in the document is named as left out. Several entry steps into one field that takes several give their values in the declared row order („Kolejność pól w wierszu”; without it, as on the canvas) — psalm, psalm, canticle. Example: `frontend/scripts/fixtures/brewiarz.json` — the psalter (kinds, a vespers and a compline form, five card templates), checked end to end in `app-cogita-check`.
- **A kind to choose per value** (2026-10-20, entry key `also`): an entry step that takes several values can have several kinds (under „Rodzaj”, „+ inny rodzaj”; stored as the first in `kind`, the rest in `also`) — each value gets a select (Psalm / Pieśń) before its input, typed into that kind's first plain field; values keep the typed order, so one step serves vespers (psalm, psalm, canticle) and lauds (psalm, canticle, psalm). In a pasted list a prefix with the kind name chooses it (`Pieśń: Ap 19,1-7`); without one, the step's own kind. Such a step takes no reference connections.

## 3. Knowledge layer

Since 2026-10-23 the engine knows one fixed learning kind; everything else is the owner's [C1].

| kind | what it is |
|---|---|
| `question` | A hand-written check: an answer form, expected and accepted answers, linked entities, and right and wrong exits used in flows [C4, D1]. It stays built in because grading depends on it: cards, sessions, flows, proposals and the page module "Pytanie" ask it. **One kind with a type, not a kind per type** (2026-10-27, `questionTypes.ts`): „Rodzaj pytania” (`form`) chooses one of fourteen types in four groups — *napisz* (Odpowiedź słowami, Liczba, Data, Luka w tekście), *wybierz* (Jedna z kilku, Kilka z kilku, Prawda czy fałsz), *połącz i ułóż* (Połącz w pary, Ułóż w kolejności, Zbuduj z kafelków — 2026-11-01), *inne* (Fiszka, Kod, Punkt na mapie, Rysunek do poruszania). Every type shares Pytanie, Podpowiedzi, Wyjaśnienie (text and entries), Parametry, „O czym” and „Trzeba znać przed pytaniem” (learning order `up`); the other fields are shown by type (`when`). The editor (`QuestionFields.tsx`) has type chips, options with the right one ticked, pairs (also pasted, „Ile par naraz”, headings of the two sides), a live preview card to answer and a list of what is missing; switching type keeps what fits. Set up → Rodzaje wpisów lists Pytanie with a table of its types. |
| **statements** | **Any entry whose kind has a field of type `blocks`** (decision 4; `library/blocks.ts`, `library/statement.ts`, `cogita/statements.ts`) — the ready kind is "Komentarz" from `templates/cogita/komentarz.json`. Computed, never stored: **the thesis** is the first sentence of the first paragraph of the first `blocks` field (`firstSentence` skips abbreviations such as "św.", "np.", initials, and ignores markup and citations); it names the entry and is the front of a card; missing or longer than 200 characters is a warning in the editor and under "Do zrobienia". **A question** is a statement whose thesis ends with "?"; it is answered as soon as another readable statement points at it (2026-10-25: also when a step lies under it in a structure; computed once per state of the base, so Cogita no longer shows every question as „Pytanie otwarte”). **The badge** "Informacja" / "Interpretacja" comes from references only: only Library sources → information; another statement, or no source → interpretation (a table alone no longer makes an interpretation; since 2026-10-25 links through structure fields do not count — a reconstructed step under its question still reports the source). In texts `![@id]` embeds a statement whole (tables included); `[@id]` or `[[words\|@id]]` links to it. |
| `text` | A text of a Scriptorium: material and a narrative [C2, K1]; it embeds statements the way it embeds quotes. |

- The former `knowledge` (one statement in markup), the library `comment` and the `topic` with its learning fields, aspects and perspectives are gone (2026-10-23). Order comes from the owner's kinds linked by reference fields; views order by kind axes (§2.3).
- **Parallel questions** (“How is David shown in chapter 16, 17, 19?”) are proposed from a pattern for each entity of a set; the author confirms each one, and each becomes a statement of a chosen statement kind with the question as its thesis, pointing at the entry [C5].
- **The pending list** ("Do zrobienia"), shared by all authors [C6], collects:
  - questions without an answer (statements ending with "?" nothing points at);
  - statements without a good thesis;
  - statements whose targets changed since an author last checked them ("Sprawdzone") [C7];
  - cards flagged by learners, and cards many get wrong [D12].
- **Proposals** (Zaproponuj): a reader proposes a question or a statement of a statement kind of the base; an author accepts it into the base.

## 4. One graph engine

- **One editor for everything** [N4]: a React Flow editor core, a node registry with typed ports, evaluation in the browser, and JSON for every graph. Graphs are library entries.
- **Palettes**:
  - card templates (§5);
  - revisions and dependencies (§6);
  - conditions (below);
  - flows (§8);
  - game actions (§11).
- **A Python node** runs Pyodide in the browser. It is loaded lazily (about 10 MB). The service never runs learner code [F12, D10].
- **One logic engine** serves forms, pages, flows, characters, quests and games [G6].
  - The form logic (0043) and page logic (0048) maps move onto it.
  - New inputs: knowness, values, answers, visited steps, time, place.
  - New actions: set a value, go to a step.

## 5. Cards

**Where cards come from:** templates per kind, plus hand-written `question` entries [D1].

**Statements** (2026-10-22, step 6; generalised 2026-10-23). Any entry whose kind has a `blocks` field (§3): the generic "Pole" node gives one item per paragraph, list or table, and the entry is named by its thesis. Template nodes in the group "Wypowiedź" work on any such kind: "Teza" (`statement.thesis`), "Część treści" (`statement.part`, piece n: a paragraph, each list item, each table row), "Tabela z treści" (`statement.table`, two columns as the left and right side of "dopasowanie par"), "O czym jest" (`statement.subjects`: the values of the entry's reference fields, with places — the Scripture by its place alone). Two starts offered for every statement kind, whatever its name: "Teza: o czym → teza" (front: "Co mówi ta wypowiedź o: Łk 1,35?", back: the thesis, a flash card) and "Tabela z treści: dopasuj pary". Pickers that ask for statements (a flow's `line` "co mówi", `expand`, a question's "Wyjaśnienie") name the placeholder `@blocks`, which becomes the statement kinds of the base; a flow shows a statement whole.

**Library and Scriptorium material** (2026-10-22). A base that reads a library or a Scriptorium as a source (`settings.sources`) learns from it too: their kinds that have entries there (quotes, works, persons; texts, deliveries, projects, and the text types) are "material kinds" (`CogitaLibrary.materialKinds`). A template may target one of them — "Luki w cytacie" over quotes, "Pytanie o pole" on a quote's place or a sermon's "Tajemnica" — and then makes cards of their entries, keyed `template:entry` like every card (entry ids are stable, so progress stays). "Wpisy rodzaju" and "Dystraktory" of such a template draw from the same material (`material(kind)`, `poolFor`). The base's own lists ("Wpisy") still show only its own entries.

A template is a graph built from these blocks [D2]:
- a field of the entity, or a reference followed several steps deep;
- a split by a field (“Filtr”, added 2026-10-18): the entries whose field has one of the values arriving at “Porównaj z” — or typed in — and the rest (the words in the language of this card, and the others); without a field it compares the entries themselves (“all but this one”). “Bez powtórzeń” passes each entry or text once;
- the entries of a kind (“Wpisy rodzaju”, 2026-10-18): all of them, or those whose field has one of the arriving or typed values — the words spelled the same, the translations that hold this word (the way back), the words of a language — optionally without this entry, only from the current collection, at most N at random (random per entry, so the card counts as varying). It reads an index per pool and field, built once for all cards, not the whole pool per card;
- pairs from entries (“Pary”, 2026-10-18): from each entry the values of a field that belong on the left (the English words of a translation) and those on the right (the Polish ones; without a right side: all the others), side by side for “dopasowanie par”; an entry missing a side drops out, and no text stands twice on a side or faces itself;
- a text pattern;
- a mask: prefix, suffix or random, keeping a share;
- pick one of a list (the chosen one and the rest);
- distractors, and an image or audio prompt;
- a random value and arithmetic. The old computed questions become these blocks [D9, F11];
- a condition (only when a field is filled), and tolerance;
- extra accepted answers;
- order items and match pairs;
- true or false from a comparison (“born before …?”);
- Python.

**Answer forms** [D3]:
- typed text with a similarity threshold;
- number with tolerance and unit, and date with precision. A number question with a **quantity** (step 13) compares in SI within that kind only:
  - a torque of 12 N·m accepts "12 N·m", "12 Nm", "0,012 kN·m" and a bare "12" (in the question's unit);
  - it rejects "12 J", although the dimension is the same, and the verdict says why („„J” to jednostka wielkości: energia …”);
  - right answers may be written with a unit, and the tolerance is in the question's unit;
  - a question without a quantity takes the kind of an unambiguous unit; an ambiguous unit ("N·m") without a quantity keeps the old check, where only the number counts;
  - the page module „Pytanie” has the same unit, quantity and tolerance, and so does the card step „Odpowiedź: liczba”;
- one choice, several choices, and true or false;
- ordering and matching — matching by tapping (2026-10-18): an item on one side, then its partner on the other; a pair carries one number on both sides, and tapping a paired item undoes its pair;
- a gap in a quote (the old fragment tree) [F10];
- a self-graded flashcard [D4];
- code (Python), and a point on an image or a map.
- **a drawing to manipulate** (`interactive`, added 2026-10-17): the question carries the same JSON as the page module „Animacja” — values, a simulation, controls and rules (see [INTERACTIVE.md](INTERACTIVE.md)). The learner sets values (sliders, dragging) and presses „Sprawdź”; the stored answer is those values, and the check simulates them to the end: correct when a goal rule (or the question's `goal` expression) is reached. `random` values are drawn per attempt and fixed in the card; the `solution` is a computation with them (`v0 = sqrt(cel*g)`). Participants of a live session get the drawing without its goal rules. Since 2026-10-18 the drawing may carry a world of things (a balance of beams and weights, a mobile, gears): the answer is also the world as the learner left it, replayed through the world's own rules (locked stays locked, every changed thing is a move) before it is simulated; a solution may name properties of things (`w3.m = 2; b2.pos = 6`). The eight levels of the Balance Lab are such questions (`frontend/scripts/fixtures/balance-lab-cogita.json`). Since the same day an attempt draws a task of comparable difficulty with the drawing's own `task` (requirements, a solution as expressions — the same generator as a page, [INTERACTIVE.md](INTERACTIVE.md) §12) and keeps its numbers in the card; a question without its own `solution` takes the drawing's `task.solve`.

There are no spoken answers.

**Long pair lists** (2026-10-27). „Połącz w pary” with „Ile par naraz” smaller than the list makes one card per pair
(`questionCards`, key `<question>:p<hash of the left side>`, fingerprint of its own pair): the pair with `n − 1`
others drawn per attempt, so a revision brings back exactly the pairs not yet known, and a list of forty years is
never shown whole. A flow and the page module ask the whole question as one card with `n` pairs drawn per attempt.
Since 2026-11-01 an answer counts for **every pair shown**: each pair goes to its own card — matched
right, it sits; matched wrong or left out, it comes back — and the card asked is scored by its own pair. Before, only
the asked pair counted, so the other pairs just matched stayed new and came straight back on the next card of the same
list, in almost the same set, once per pair.

**Distractors** come from [D15]:
- the same field of other entities of the kind;
- only the current collection;
- a list the author writes;
- similar values.

**One card per value.** A template can make one card for each value, such as each translation or each isotope [D11]. Vocabulary cards in both directions and “which language is this word” cards are templates [F09].

**Vocabulary starts — “Słówka”** (2026-10-18), for the model of a translation that holds words of several languages in one field (“Słowa”), each word with its language. The new-template dialog asks each start for what it needs, by its own names (the field with the words, the language field of a word, the text field, where the translations are), and preselects them.

| start | for | the card |
|---|---|---|
| “z języka na język (oba kierunki)” | the translation | one per language present: its words with the direction (“angielski → polski: house”), the words of the other languages accepted; two languages give both directions |
| “jaki to język?” | the word | tick every language in which a word of this spelling exists (“hotel”: English, Polish); words spelled the same give one card (the first of them; a Warunek holds back the others) |
| “połącz w pary” | the translation | this translation and up to twelve others at random, five pairs in its two languages, matched by tapping; a one-language translation makes none |
| “zaznacz tłumaczenia” | the word | tick all its translations, in one or more languages — the words of the other languages in the translations that hold it (same-language synonyms are not translations) — among four words of the same target languages |
| “przetłumacz słowo (każdy język osobno)” | the word | one card per language it has translations in (“dom (polski) → niemiecki”), every translation into that language accepted |

A fixed direction is a Filtr with the language typed in, behind a “Warunek” so that a translation without that language makes no card. Field lists in a template show the own kind's fields first, then those of related kinds under their names (one reference away before two), then the rest.

**Checking** is one module [F13, D6]:
- bidirectional, prefix and anchor comparison, similar letters, punctuation and a threshold;
- it produces a per-character mask and partial correctness;
- the template holds the settings, and a revision may override them [D5].

**After answering** the learner sees the correct answer, the per-character comparison and the linked knowledge [D14].

**The learning screen** (2026-10-31, `CardFace.tsx`, `OrderAnswer.tsx`, `EntityReading.tsx`, `RevisionRun.tsx`):
- Choice options are shuffled at every showing (the answer keeps the stored option numbers); options have equal width and wrap.
- Ordering is drag and drop with a live preview (pointer events: mouse, touch on the ⋮⋮ grip, pen; auto-scroll near the edge; items of any height); ↑/↓ stay as a secondary control; keyboard Space / arrows / Space / Esc, announced to screen readers. The start order is never the right one (`shuffleAway`).
- Matching shows both columns shuffled, the left never in its stored order (`shuffledPairs`).
- After „Sprawdź” the result stands on the learner's own answer: ✓/✗ on each option, item (with „→ N”, the right place) or pair (with its right partner); a line „4 z 6 na swoim miejscu”; „Pokaż poprawną kolejność” animates the right order and back. No long „Poprawnie: A → B → …” for order, match or choice. Controls lock and „Sprawdź” becomes „Dalej” in the same place.
- Partial credit: ordering takes the better of items in place and neighbouring pairs in order (one swap or one moved item is not zero) (`check.ts`). Every date card says its precision („Podaj rok.”, `PRECISION_ASK`).
- **Dates part by part** (2026-11-01, `checkDate`): year, month and day are compared each on its own — the same scores 1, one off scores ½ („blisko”; also across a boundary: December 1829 and January 1830, the 31st and the 1st), anything else 0. The year is worth half (all of it when only the year is asked), month and day share the other half (a quarter each when the day is asked). Right means every part right, or within the question's tolerance; several accepted answers: the closest counts. The verdict lists the parts (✓ ≈ ✗ with the right value); a date never asks more precisely than its answer is known (`dateAsked`). Answers are read in every usual form (`readDateAnswer`): „1829 11”, „11.1829”, „3.11.1829”, „1829/11/3”, „listopad 1829”, „3 listopada 1829 r.”, „w listopadzie 1829”, „3 XI 1829”, „November 1829”, „1000 p.n.e.”; under the field the reading appears („= listopad 1829”), and what cannot be read („3 listopada” without a year, a word that is no month) is not counted — the card says how to write a date.
- Explanations are collapsed: one line each (title and the first sentence of a `summary` field, else of the first text field), the question's own topic („O czym”) first with two or three lines; expanded: the text with footnotes and „pokaż w tekście”, dates, sources with places, „Otwórz wpis”. Never shown: numbers, choices, lists, references without a place, map points, files, empty fields, and the fields of a linked question.
- Before the first question about a topic („O czym”) the learner has not met, a „Nowy temat” panel shows its title and its lead — the summary, or the first paragraph of its text, with its formatting and clickable footnotes, at most four lines on a phone (six wider, two each when several topics come at once), so the question stays in view. „Czytaj dalej” expands the whole text in place (paragraphs, bold subheadings, footnotes as on the entry page; a footnote in the lead opens the text at its note), „Zwiń tekst” brings the question back; „Czytaj tekst” opens the source at the topic's place (its field with a place, else the first cited source whose text this reader has: the reader in the workspace, the passage itself on a page). Lists under a bold heading stay folded until opened (`reading.ts`; a list written right under its line still counts as a list here). Only real questions count as meeting a topic; which cards come is unchanged.
- Under the card a short line (`whyText`), the full reason as its hint (`whyDetail`). „Zgłoś problem” is an inline form; the report carries the question, the learner's answer, the right one and the score, and „Do zrobienia” shows them.

**Lessons in the style of Lemma** (2026-11-01, IMPLEMENTATION-LOG C11): one idea at a time — read it, practise it,
finish with a short test, see the progress on a map. All of it is data of the existing kinds; the code only reads it.
- **Formulas everywhere** (`$…$`, `$$…$$`, `\$` a dollar): prompts, options, pairs, items, tiles, gaps, hints,
  explanations, „Nowy temat”, entry labels in lists, views, search, Struktura and the teacher's tables. Labels keep
  their formulas through `labelOf(…, tex)` / `lib.labelTex` and are drawn with `TexText`; the plain `label` stays for
  search, sorting, `<option>` and aria. A formula KaTeX cannot read shows its source. A typed answer never needs
  LaTeX: `$x^2$` also accepts „x²” and „x^2”, and the verdict shows the answer as written.
- **Question keys** (built-in `question`, fields in `kinds.ts`; `json` is a field type for data of its own shape):
  `hints` (1–3, each revealed one lowers this answer's maximum by ¼ — `withHints`; the answer records how many),
  `explanation` (shown expanded right after the answer, before the collapsed `explain`/`about` entries), `feedback`
  (one sentence per option, under the chosen and the right ones, ✓/✗), form **`build`** (`items`, `extra`,
  `alternatives`, `preview` math|text, `join`; `BuildAnswer.tsx`: tap, 2-D drag, keyboard, live preview as one
  formula, marks per position, „Pokaż rozwiązanie”; partial credit = the better of the right start and the ordering
  score), **gaps with choices** (`choices` per `[[…]]` gap: a listbox that can show formulas, the others typed; each
  gap scores on its own — `GapAnswer.tsx`), `order` with `preview`, **code** `tests` (examples first, then hidden
  cases, 2 s each, a table per case — `CodeAnswer.tsx`, `python.ts`), **parameters** `params` / `let` / `require`
  (`generator.ts`: drawn per showing with the drawings' expression language, `{a}` placeholders in every text,
  numbers with a comma, `{,}` inside a formula; the card's fingerprint is the written question, so the history stays;
  the answer records the drawn values).
- **Templates compute**: nodes „Oblicz” (`calc`, expressions over `p0…`), „Zbierz” (`aggregate`: sum, count, min,
  max, avg) next to „Losowa wartość” (`random`, also from a list).
- **A lesson** is a revision with `endWhenDone`, `pick: next`, `order: general`: a bar „x z y kart”
  (`lessonProgress`), an end screen (done, right at first try, time, the cards answered wrongly or with a hint,
  „Ćwicz te jeszcze raz” — a levels run of exactly those cards), and the revision key `next` („Następna lekcja”,
  resolved by id or lasting name; `lessons.ts`, `LessonEnd.tsx`). Optional daily goal and streak in Ustawienia →
  Motywacja („Serie dni nauki”, `dailyGoal`; `DailyGoal.tsx`).
- **The quilt** — view mode `quilt`: a tile per entry, grouped like the view, coloured by band with a mark per band;
  a tile opens the entry's reading, its questions with the last result, „Ćwicz to” and „Otwórz w źródle”; the teacher
  sees it per learner and for the class, with per-question statistics (success, attempts, hints, the most frequent
  wrong answer).

**Card history** is kept unless the expected answer changed [D7]. A learner can suspend a card for themselves and flag it for the authors [D12].

**JSON:** new formats only. There is no converter for the old question JSON [D13].

## 6. Revision, collections, knowness, dependencies

**A revision is a graph that selects cards** [F15]. Its nodes:
- sources: a kind — also a kind of a source library or Scriptorium, optionally only from one source ("Skąd", `source.kind` `from`; 2026-10-22) —, a collection, a list (the source "Temat" is gone since 2026-10-23; an old revision with it says what to use instead);
- the steps shared with views (step 9): **Idź po odwołaniu** gives the cards of the entries reached along a reference (or backwards), **Filtr wpisów** keeps the cards whose entry passes the collections' rule;
- **Z wpisu** (`source.from`, step 11): the cards of what one entry points at. A sermon gives its quotes, statements, linked dictionary words and questions, and the places of its plan. A text's panel in the Scriptorium offers **"Powtórka z tego tekstu"** (`fromEntry.ts`), which creates such a revision in a base that draws on the Scriptorium; a base of the same area gets it as a source if needed;
- **Widok** (`source.view`, 2026-10-30): the cards of what a saved view shows — the view decides what is eligible, the revision picks from it; editing the view changes the revision ("Powtórka z tego widoku" in Wpisy, „Widok” in „Nowa powtórka”);
- **Idź po kolejności nauki** (`learning`): what comes before (or builds on) the chosen entries in the learning order, to the basics or one step; `keep` adds them to the cards it starts from (`follow` and `structure` take `keep` too);
- **Filtr znajomości** (`filter.when`): a condition of the one logic (`logic.ts`) — also on knowness, relative to the card (below). In a revision it is checked DURING the run, card by card, with the knowness of now; a card already in the stack stays (A.2);
- one strategy node from a fixed list, with its parameters [E6]: random fixed number, whole stack once, levels, time-knowness — plus the **order** (`general` first — the levels of the learning order —, `text` order in the source, `date`, `random`, `given`, `due`) and the **pick** from the stack (`next` strictly, or `weighted`: random, weaker and longer-waiting cards more often). Since 2026-11-01 the pick does not take a card of the same entry as the one just asked (the pairs of one list, the template questions about one entry) while another card waits — except in a deliberate sequence (`next` with `given`, `text` or `date`). Each card carries its reason (`Why`) and the run shows it („Nowa karta — najpierw ogólne (poziom 2)”, „Do powtórki: znajomość 40 %; pora powtórki minęła 2 dni temu”); the end of a run says what waits and for what.

**A revision is the simplest storyboard** (2026-10-30): information (structured by the schema) plus a view that decides
what the learner sees next, with access to how well each item is known. Everything about *how* knowness is used belongs
to the view and the schema; the computation of knowness is fixed in code and the same everywhere.

**Collections** are saved filters with AND / OR groups, plus explicit lists [F1, F19].

**The learning order** (2026-10-27, `prerequisites.ts`) — declared in the schema, run by the engine:
- **The graph**: reference fields with „Kolejność nauki” (§2.2), a question's „Trzeba znać przed pytaniem” and the
  base's own dependencies (Ustawienia). A question counts for what it is „O czym”.
- **Levels** from the basics: level 1 needs nothing, each next one needs only lower ones. Entries without cards are
  passed through; circles are named in „Do zrobienia”.
- **Known** = the item's knowness ≥ 1 (below): a forgotten basic counts as not known again.
- **„Najpierw podstawy” is a preset, not code** (2026-10-30, `presets.ts`): „Idź po kolejności nauki” (`dir: before`,
  `keep`) pulls the missing basics, „Filtr znajomości” with `{"type": "knowness", "rel": "before", "op": "ge", "than": 1}`
  lets a card in once what comes before it is known (the nearest entries with cards — an entry without cards stands for
  what is before it; a card never waits for what it tests itself; parts of a quote wait for their halves), and the
  strategy orders `general`. The daily preset uses the same steps. An old `gate` node is read as these steps
  (`migrateRevision`: in planning, in the editor — „Zapisz” stores the new form —, in JSON import and export; an
  offline copy with `gate` gets the same condition from its dependencies).
- **Order** `general`: fresh cards lowest level first, so the general comes before the specific; in the stack, new
  cards come only from the lowest level that still has new ones, while cards already asked (wrong, fading) compete by
  weight — a general card that will not stick does not block everything released behind it.
- **Seen**: **Kolejność nauki** (`sciezka`; in the menu of a base of facts) (levels; known, learning, waiting and for what; „Ucz się od podstaw”), an entry's place
  („Poziom 4”, „Najpierw trzeba znać”, „Na tym budują”), the view grouping „Od podstaw”, and the end of a revision
  („3 karty czekają na podstawy — najpierw: Atom”).

**Dependencies:**
- Three kinds: prerequisite, elaboration and context. Each edge has an impact weight, and only prerequisites gate [E3].
- Propagation: parent knowness += child knowness × impact [E4].
- Dependencies inferred from flows and character hand-offs are proposed to the author, who confirms them [E5].

**Knowness** (2026-10-30, `knowness.ts`, `knowing.ts` — replaces the formula of Appendix A.1):
- **One step per answer.** A card keeps only a few values (`CardState`): when it was last answered, how long had
  actually passed before that answer, its interval now, and the best interval reached before its last mistake. The next
  interval comes from these values and the new answer only (`step`); every raw answer stays stored, so `stateOf`
  replays any state if a rule changes. Snapshots (§7) carry the state (`v: 2`).
- **The rules** (named constants): right (≥ 0.9) — the time that actually passed × 3 (`GROWTH`; an early right answer
  never shortens); partly — a third of it (`PARTIAL`), at least a day if days had passed (`PARTIAL_FLOOR`); wrong
  (< 0.25) — back to 5 minutes (`MIN_INTERVAL`), never at once; right just after a mistake — 0.4 × the best interval
  before it (`RELEARN`). Checked as ranges: wrong after 5 days → ~5 min; right then → 1–3 days; partly → 1–2 days;
  right 2 days later → 6–10 days.
- **A card's knowness**: last correctness × √(10 / (1 + 9·t/interval)) — √10 right after a right answer, exactly 1 at
  the due time (the line „known”), then down ever more slowly (10 % only after 111 intervals, never 0); 0 after a wrong
  one. Until 2026-11-01 it was 10^(0.5·(1 − t/interval)): the same at 0 and at the due time, but then a plunge (a card
  answered right once stood at 10^−47 a day later) — the owner: „not linear but limited”.
- **Knowness belongs to the item** — a card is evidence. A card template declares in the schema what its cards test
  and how strongly (`tests`: `this` or a reference field, with a weight; a precise question counts more, one card may
  feed several items); without it, its entry (and a question's „O czym”) with 1. The item's own knowness is the
  weighted mean of its ANSWERED cards (a card never asked is no evidence); inferred knowness along prerequisite edges
  stays (A.3; since 2026-11-01 bounded: the best of itself and child × impact, never a sum). Both the item's and each card's knowness are visible (Postępy → „Moje wpisy”,
  „Moje pytania”).
- **Views see it** (`selection.ts` `filter.when`, `views.ts`): conditions of the one logic gain relative subjects —
  `rel`: `self`, `cards` (its cards; in a revision the card), `before`, `up` (structure parents), or a reference field
  (`okres`) — with `each` (`all` | `any`); columns and sorts `#knowness`, `#due`, `#level`. Without a learner it is the
  viewing user's own (Wiedza: the account's learner; a page: the page's person or this browser).
- It is computed in the browser [E7].
- **Presets in schemes**: a scheme ships ready views and revisions (`templates/cogita/fakty.json`: the view and
  revision „Od ogólnego do szczegółu”, a kind „Miejsce” with coordinates, weights on its card templates). The Don Bosco
  case — nested periods, places, facts in three depths, a learner who sees the Turin years only once the Turin stage is
  known — is built from it with a JSON import alone and checked on a small fixture in `app-cogita-check`.
- **Flows**: the former step „Najpierw podstawy” (`prerequisite`) is read as the „Warunek” it was (knowness ≥ threshold;
  exits `known`/`explain` → `yes`/`no`); dependency proposals [E5] come from such conditions.

**Three bands, the stack, cards that work together** (2026-11-01, owner's algorithm; IMPLEMENTATION-LOG C10). What is
fixed in the app and what a scheme declares — and how to build schemes for it — is in
[templates/cogita/schematy-AI.md](../templates/cogita/schematy-AI.md).
- **The due time is not „unknown”.** A card is in one of three bands (`knowness.ts`, fixed for every kind of knowledge):
  *znane* from 1 (100 %) — not its time yet; *do powtórki* from 0.1 to 1 — known, to repeat now (the interval is the
  moment knowness falls to 1); *nieznane* below 0.1 (`FORGOTTEN`) — never asked, wrong last time, or forgotten (three
  intervals late). The level names stay (`unseen` / `learning` / `known`, stored in filters „Tylko stany”); their
  meaning are the bands.
- **The stack** (`revision.ts`, mode `temporal`): a card leaves only after a fully right answer (`minCorrectness`, 1);
  a free place takes *do powtórki* first (the weakest first), then *nieznane* (new, wrong last time, forgotten — in the
  revision's order), and only when both are used up *znane*, the weakest first („na zapas”, `plan.ahead`) — the run then
  does not end by itself; „Zakończ” shows its end (summary, statistics). „Kończ, gdy nic nie czeka” (`endWhenDone`)
  ends instead; the preset „Tylko zaległe” does. Known cards in the stack are asked only when nothing else is there.
  Each card says its band: „Pora powtórki (znajomość 90 %)”, „Zapomniana …”, „Ostatnio była źle …”, „Nowa karta”,
  „Na zapas — umiesz (…), tę najsłabiej”.
- **Conditions name bands** (`logic.ts` `band`: `learned` — poznane: do powtórki or znane; `known`; `due`; `unknown`).
  The presets gate on „poznane”: what comes before (above) must have been learned — its due time no longer hides what
  builds on it. The old preset shape `rel: before|up, ≥ 1` reads as `learned`; „znane” is there for 100 %.
- **Bounded inference** (`propagate`): an entry stands at least at what builds on it × the weight — the best of them,
  never their sum (four half-known details no longer make an unasked basis „known”; two paths count once).
- **Cards work together through facts** (`Card.facts`, `answerEvidence`): what an answer says about a fact counts for
  every card that asks it, in a revision run (flows and live sessions do not share yet). The pairs of a „Połącz w pary”
  question are facts by themselves: each pair shown counts for the card of its pair; a template names its fact with
  `asks` ([{"of": "this" | field, "facet"}], editor „O jaki fakt pyta”) — two templates (two directions, a question and
  its reverse) with the same fact share
  every answer. A card asking several facts takes an answer when all of them were answered (their mean). The answer of
  the asked card is the one about its own fact. Items and cards: cards feed items (`tests`), items gate cards
  (conditions with bands).
- **„Kilka z kilku” sentence by sentence** (2026-11-01, C14): every sentence counts on its own — marked and should be,
  or left out and should be — and the card's correctness is their mean (`checkMany` with the count). Every sentence is
  a fact (`sentenceFact`); with `show` each sentence has its own card (it and `show − 1` others, drawn freely),
  so one answer counts for every sentence shown and only unknown sentences come back; `share` (a name) makes versions
  of a question share their sentences. **All, some or none may be right** (2026-12-26): every such question has the button
  „None of these”, last in the group; it takes the ticks away and a tick takes it away. The answer is `[-1]`
  (`NONE_OF_THESE`, `check.ts`), `[]` stays „not answered”. None right is written `"correct": []` (`noneRight`,
  `questionTypes.ts`; the store keeps this empty list, `emptySays`); without `correct` the question is unfinished: no card,
  in a class an open vote.
- **Crossing an option out** (2026-12-28, owner, `crossOut.ts`): in „Kilka z kilku” (also in a contest) a long hold on an option, a
  right-click, or Delete / X crosses it out — „I think this one is wrong”. A help for the eye only: never sent, kept or judged. A tap
  ticks it and takes the crossing away. The one long press in Cogita; the keys do the same.
- **Parts, in general** (2026-11-01, C15, `cards.ts` `partFacts`; guide for agents `templates/cogita/czesci-AI.md`, MCP
  `guide-parts`): every question asks parts and every part is a fact `<set>#<part>` (set = `share` or the question).
  From the content: pairs (match), sentences (many), words of a gap with several gaps — each judged on its own. A
  true/false is one sentence (`fact` or the prompt), the same as in a many with the same `share`. Any other form has
  one part only with `fact` (a name; base-wide without `share`); `"#facet"` with `about` is that side of the entry —
  the same fact as a template card with `asks`, so written questions and template cards count for each other.
- **Statistics** follow the bands: zapomniane (< 0.1), do powtórki (0.1–1), umiem, pewnie (`knowStats.ts`).
- **The history of a card after each answer** (2026-11-01, `KnowCharts.tsx` `CardHistoryChart`, `knowStats.ts`
  `cardHistory`): under the verdict in a run with a learner, the knowness of this card over 1 day / 7 / 30 / 90 days /
  a year / from the start (the smallest range showing every answer unless the viewer chose one, remembered per
  browser). Log axis — 10 % and 100 % are both visible lines with the three bands
  behind them; a point is the value right after an answer (filled right, ring partly, grey ring wrong), dashed what
  comes without an answer; the head says the value now and when it falls under 100 % (or 10 %). Same computation as
  everywhere (`step`, `knownessAt`).

### 6.5 Implied knowledge (2026-12-04, `implied.ts`)

Correct answers on harder cards count as evidence for the easier material they build on, so a learner working at the top
of a prerequisite chain is not asked the basics again and again. Off unless the base switches it on; nothing changes for a
base without the keys (the gauge then has exactly its old fields — `app-implied-check`).
- **Settings** (`settings.implied`, `readImplied`): `on` (false), `weight` (0.5), `decay` (0.5), `threshold` (0.85),
  `spotCheck` (0.1), `placement` (false; without effect since 2026-12-26, kept in files); numbers 0–1. Per link `settings.dependencies[].weight` (0–1) overrides
  `weight` for that link (stored on `Dependency.weight`; `impact` keeps its meaning for `propagate`/A.3); such an entry also
  declares the link. Per question: `"evidence": false` (never evidence), `"alwaysAsk": true` (never skipped by implication;
  `Card.evidence` / `Card.alwaysAsk`). UI: Ustawienia → „Wiedza wynikająca” (`AreaImpliedSettings`); the learner switches it
  off for himself next to the spacing choice (`ImpliedChoice`, value `~implied.off` > 0).
- **Evidence**: a card whose last answer was correct and whose knowness is at least FORGOTTEN gives p = min(1, knowness).
  Targets: what its question names under `needs` (only that), else the direct prerequisites of its topics; further down the
  prerequisite graph each step multiplies by `decay`. Share f = Π link weights × decay^(depth − 1); on several paths the
  strongest counts (max-product, never double); never to the card's own topics. implied(T) = 1 − Π(1 − f·p): one card 0.5,
  two 0.75, three 0.875. Shares under `MIN_SHARE` (0.01) are dropped — with the defaults evidence reaches three steps; what a
  source reaches is cached per graph (it does not depend on answers), so after each answer only the sums are redone
  (5 000 cards / ~49 000 edges: ~20–30 ms on top of the gauge; the first call on a new graph ~100 ms).
- **Off for a topic**: one of its own cards answered wrong last → no implied credit (back as soon as it is right again —
  stateless; the same rule covers a wrong spot check).
- **Implied-known card** (`gauge().impliedCards`, `impliedVerdict`): on, not switched off by the learner, not `alwaysAsk`,
  answered correctly at least once (`CardState.right`), and EVERY topic of the card (`about`, else its entry) at least
  `threshold` and not off. Decided: every topic, not only the main one — a question about two topics is skipped only when
  both are implied. Nothing is written anywhere.
- **Spot check**: an implied-known card is asked anyway when `hash(key + ":" + due) < spotCheck`, `due` = its own due time
  (at + interval) — fixed until the card is answered again (`spotRoll`). Verdict `'spot'` vs `'skip'`.
- **Where it acts**: the player skips implied-known questions like known ones (`flowAsk.skipReason` 'implied'; the line
  above the question says „Pominięte N pytań: znasz to, co na nich buduje”, a spot check says why it is asked);
  reviews do not take them (`revision.ts` `eligible`; reason `spot` for spot checks); the world map's home review pool
  leaves them out.
- **The extra question after a mistake** (`checkCardFor`; owner, 2026-12-26): a wrong answer above lowers nothing, but ONE
  card may come next — only if the question answered wrongly itself names what it builds on (`namedBasics`: its `needs` and
  `covers`), and only from there: the least known answered one, on a path else a new one, in a review never one the learner
  has not met. The prerequisites of the question's topics do not count; a question that names nothing (and every template
  card) brings none — the help slide is enough. Reason `check` in reviews, „sprawdzenie tego, na czym buduje ostatnie
  pytanie” before the next question in the player. The reasons (`whyText`, `whyDetail`) take the language of the screen that
  shows them (a run speaks the language of its base, not of the app).
- **Continue without this question** (2026-12-26): every extra question — this one, and the questions of the help after a
  wrong answer (`remedialSteps`) — has a quiet link under the answer (`CardFace` `skipExtra`, `cogitaLearnRun.card.skipExtra`).
  It records nothing and changes no knowness; the help goes on by its "right" exit, a review forgets the question for now
  (`revision.skip`: not counted as skipped, not dropped). On the real screens: `app-extra-question-check`.
- **Map**: `PlaceState.implied` (cards not own-known but implied) and `byImplied` (every card known or implied, at least
  one only implied) — the place panel says „znane przez to, co na tym buduje”. Input `LearnerInput.impliedSkip`; the map
  host (`WorldLandscape.tsx`) passes it from the learner gauge.
- **Placement top-down** (`placement: true`): gone with the placement test (2026-12-26; the arena of every size takes its place,
  [map-decisions](world-map/map-decisions.md)). The key is still read and kept; the credits it gave (`~placed.<tower>`) count on.
- **JSON** (`json.ts`, `impliedImport.ts`): import keeps only known `implied` keys (author's order, clamped) and clamps link
  weights; the preview warns about values outside 0–1, unknown keys, non-booleans, links to nothing, links that form a
  cycle with the order of learning, question flags that are not booleans, and flags/weights while `implied.on` is not
  true. Export writes what is stored (absent keys: nothing). `get_import_format` documents every key with one complete
  example (`impliedExample.ts`); `get_knowledge_setup` carries `settings.implied` and `cards.implied` (full setting with
  defaults, weighted links, questions with `evidence: false` / `alwaysAsk: true` as @names).

### 6.5a For whom (2026-12-06, `settings.audience`)

The owner's answers to the intake of guide-good-world 1.0a (who learns, what they bring, the source at hand, alone or in a class,
what for): free text, at most 4 000 characters (`AUDIENCE_MAX`), Settings → „Dla kogo i w jakiej sytuacji” (`AudienceSetting` in
`CogitaSettings.tsx`). The app computes nothing from it; import/export keep it, `get_knowledge_setup` returns it (`SETUP_SETTINGS`,
backend `SettingsKept`). Beside it `settings.description` (2026-12-26): what this world is, in one sentence of at most 300 characters; it stands
on the world's entrance (§14.1a). A `"predict": true` step on a flow with `"use": "self"` is a first task that does not count (older worlds had one at the
opening; guide 1.6 no longer asks for it): `mountain.ts` does not require it on every road and `worldChecks.ts` does not count it
as a class question.

### 6.6 Variant groups (2026-12-06, `variants.ts`)

Questions with the same `"group": "<name>"` (question data, base-wide, `Card.group` = `group:<name>`) test the same thing
asked differently. Nothing new is stored; without the key everything is as before (`app-variants-check`).
- **State**: for every member the stored marks of ALL members, merged by time (same instant: one, the worse —
  `mergeMarks`), replayed by `stateOf` (`groupMarks`, `groupState` in `knowing.ts`; the review session keeps one state per
  unit under its representative — the first member in the plan, `canon`). The latest answer to any variant decides; the
  interval grows from the group's previous answer. Remove the key: every question has its own history again.
- **One unit**: `gauge` weighs each member 1/n for its topics; reviews collapse a group to one entry (`oneEach`) and pick
  the shown variant when it comes up (`shownOf`); due counts (`dueUnits`: `Learner.reportDue`, CogitaHome, module,
  landscape `dueCards`); `levelsOf`; the map counts units (`LearnerInput.unitOf`, `wmState`); a conquest run (`WorldRun`)
  runs one token per group and shows a variant per attempt; placement asks one variant per group (`oneVariantEach`).
- **Variant** (`pickVariant`): never answered → last answered wrong → answered longest ago, ties random; a variant shown
  earlier in the same run/review comes after all others (decided: otherwise the variant just failed — „last answered
  wrong" — would come right back).
- **Flows**: a step asks exactly its question; skipping uses the group's marks (`FlowPlayer` `marksOf`).
- **Implied** (`implied.ts`): one source per group; `evidence: false` / `alwaysAsk: true` on any member act for the group;
  spot roll per group. Inside a group `answerEvidence` copies are not written (RevisionRun, WorldRun).
- **JSON**: `variantsImport.ts` warns (not text, single member, different `about`, different `core` / `evidence` /
  `alwaysAsk`, only for groups the import touches); `get_import_format knowledge-base` part 7 „Grupy wariantów” with a guide and
  `variantsExample.ts`; `get_knowledge_setup` `cards.variants` {groups, units}; world check `tower.longConquest` (> 6 minutes: each unit once × 30 s × `time` × `difficulty`, the mean of its variants).

## 7. Answers and progress

- **Every answer is stored in the database, sealed.** Knowness and the statistics come from the answers [F16, F22].
- **Statistics with charts** (2026-10-31, `knowStats.ts`, `KnowCharts.tsx`; nothing stored): tiles (known of all,
  answers and accuracy, days in a row, study time, due today); where the cards stand (one stacked bar: „pewnie” ≥ 2,
  „umiem” 1–2, „zanika” 0.5–1, „słabo”, „jeszcze nie”); cards known at the end of each day; answers per day; due in
  the next 14 days; topics („O czym”) weakest first; question kinds by accuracy; the hardest questions. A range of
  7 / 30 / 90 days scopes every chart; each chart is one tab stop (arrows walk it), hover and focus show the same
  readout, and a table under it holds the same values. Shown in Moje postępy, at the end of a run (also on a
  page, for learners from a link), and — since 2026-11-01 — in every learning module on a page: „Moje statystyki” (the
  module's cards, the learner's own answers one by one; `ModuleStats.tsx`, loaded when opened). The teacher (Postępy uczących się) sees the same for each learner, and all
  together: every learner as a stacked bar, topics × learners as a heat map, answers of all per day, the questions
  hardest for all. Colours were validated against both surfaces (blue series; a one-hue ramp for the stages).
- **Knowness is saved too**, as a snapshot per card: the question id plus the direction. A template card’s question id is the stable id of the generated card.
- **Answers go where the learning happens** (2026-11-01, `answersTo.ts`): the learning module on a page names the
  area („Odpowiedzi uczących się do”), else its revision, else the base's Ustawienia; nothing named — the person's
  private area (a seat: the base's area). No course changes a base, so one base serves many courses and pages, and
  each place's teacher sees its own learners [E10].
  - The service takes answers into an area the learner reads, or into one INSIDE it that has an intake (the leaders'
    area of a course); refused (`verdict: "area"`), the browser moves them to the fallback instead of waiting forever.
  - **Their names** (2026-12-20, `learnerNames.ts`): in an area of the person a learner is a seat without a name, so the
    statistics ask the form behind the virtual area (`forms/formSeatNames.ts`) — the name at the seat, which stands in the
    area the question for the NAME writes to (not always the form's own), else the name from the person's own answers;
    elsewhere the area, the ones above it and the base's. Check: `app-learner-names-check`.
  - **A form's „Obszary osób”** (0120) named as the place: each person of the form sends into HER own area of it,
    sealed under that area's key (0136, `area_epoch`) — whoever reads it by the rule (the leaders) opens the answers;
    no intake needed.
  - The teacher (Klasy → Postępy) chooses whose learners: the areas with answers to this base that she reads; from a
    module („Odpowiedzi uczących się →”) or the Kurs tab the area is in the address and the learners come first.
    Each learner opened shows the answers one by one — the question, the answer in words, right or wrong, the time.
  - **Layout (2026-12-03, `Progress.tsx` `ProgressTab`):** one switch on top — „Uczący się (N)" (first when there are learners)
    or „Moje postępy" — and sections instead of folds. Learners: the area (every one with answers that I read, by name —
    also a form's virtual area) with the class tiles, then Osoby (the table) · Tematy · Pytania · Aktywność · Mapa postępów;
    a person opens on her own page (`postepy/<area>/osoba/<holder>`, ◀ ▶ to the next): Przegląd · Pytania · Odpowiedzi ·
    Odznaki · Mapa. Mine: Przegląd · Tematy · Pytania · Mapa · Dane. Answers in areas I don't read are named as a number
    (`hiddenLearners` of `GET …/library/{id}/areas`), with what it takes to see them.
- **Answers reach the storage area exactly the way a form reaches its office.** Each batch is sealed for the learner and for the area’s intake key, and whoever holds the role the intake was made for reads it. Learners write without reading one another.
- **Progress is per person**, including several persons on one account [E11, F06]. Form people (seats) are always visible to their office [E10].
- **Reminders.** The service sees one plain “next due” time per learner and library, and nothing more [E8].
- **A learner’s place in a flow** is kept across devices, together with their progress [G14].
- **Learners without an account** keep their progress in the browser and can save it to an account after signing in [L6, I13].
- **Learning on a page** (2026-10-27, `pageLearner.tsx`): the modules Powtórka, Przebieg and Mapa learn as the page's
  person (`usePerson`) — signed in: oneself; a seat from a form's link: that person; only an access link: „Przedstaw
  się” (given name, surname) makes a person of the link, as in Rozmowy (`createLinkPerson`), and from then on the
  answers go sealed to the course's area; nobody: in the browser. A line under the module says as whom one learns and
  who sees it. A page with an access link reads a base that is not public (`/workspace/libraries` and its entries
  answer the link's roles, `Caller`). The learner of a holder is used only once it is loaded, so the first answers
  after introducing oneself cannot stay in the browser.
- **Statistics** (2026-10-27, `measures.ts`, Moje postępy; for the teacher Klasy → Postępy): per learner and per question — answers, right, time per
  answer (each answer carries it), when last, knowness now and in a week, how long it holds — and known / learning /
  not yet, counted one of three ways chosen above the table: **Pamięć** (the card's state, §6: spacing makes it last —
  right today and in a week holds longer than today and tomorrow — and it fades with time), **Z hierarchią** (as
  Pamięć, and knowing the specific counts for the general it builds on — the item's weighted knowness, A.3),
  **Ostatnia odpowiedź**. Since 2026-10-30 also item by item („Moje wpisy”): the item's knowness from its cards and
  with what builds on it. Scope: the whole base or one
  revision. One's own under „Moje pytania”; the learners' table of a course opens by itself.
- **A whole world without the network** (2026-12-20, [OFFLINE.md](OFFLINE.md)). „Keep on this device" in a base keeps its entries,
  sources, progress, pictures and sounds here; later only the news is fetched. Every opened base opens from its copy first.
- **Offline revision** [E9, F21]. A revision runs without the network. Its answers and knowness are saved later.
  - The browser keeps a cache of some questions by itself.
  - The Android app keeps a larger amount when the learner chooses one.
  - Authoring stays online.
  - The cached questions are sealed under the device’s own key: the vault of `kept.ts`, which in the app is the Android Keystore. Offline answers are sealed to public keys (the storage area’s intake and the learner’s own key), so answering needs no secret at all.
  - Since 2026-10-28 the copies belong to one **account** and are sealed under the device key AND the account's
    key for copies (HKDF of its master key, `core/away.ts`) — neither alone opens them. Without the network the
    app does not fall back to the sign-in form: it opens the shell without network (`shell/AloneShell.tsx`, in the
    SMS edition next to the SMS), where one **signs in on the device**: the app (only the app, and only in the mode
    `kept` while it keeps copies) holds the account's salt and the envelope of its master key, sealed under the
    device key; Argon2id of the password opens the envelope or does not. When the network is back, the same
    password key signs in to the service (no second password), and the outbox goes out by itself. Who was signed
    in and loses the network stays signed in (the bar says „Bez internetu” and leads to the copies). The copy holds
    the learning person (id and public key) and takes in what is answered online at the end of a run and what is
    answered offline. Signing out, „Tylko w pamięci” or dropping the last copy takes the login without network off
    the device. The price: whoever has the phone and its key store can try passwords offline (Argon2id, 64 MiB each).
  - In the strict key-keeping mode (`tab`), nothing is cached.
  - Since 2026-10-27 the kept copy carries what the learning order needs (`offline.ts`): the conditions of its cards
    (since 2026-10-30 each with its relations resolved — `when`; an older copy's gate „Najpierw podstawy” becomes the
    same condition), the learner's earlier answers to
    its cards (only for computing — without them the gate would hold back what is already known), and the intake's
    public key (without it, answers sealed offline could never be read by the course). Cards whose question shows a
    file (picture, sound) are not kept — they cannot open without the network.
  - Not offline: learning on a page through an access link (a course learner without an account); signed-in
    learners keep a revision in Nauka when the author marks it „Trzymaj na urządzeniach bez internetu”.
  - Since 2026-10-31 the copy is made when the plan AND the learner are there (`RevisionRun`): the learner often
    arrives after the run started (a revision with its own answers area gets one only when opened), and the run
    planned without it — no progress, answers dropped, no copy („Nauka bez internetu”: „Nic”). Now the run plans
    again when the learner comes before the first answer (after it: the run stays, only the copy is made), and Nauka
    waits for the revision's own learner. In the app the run says what happened: the copy is new on this device, it
    could not be kept, or the key is not kept here (`tab`).

## 8. Narratives

There are three separate layers: content (§2–3), flow and look [G1].

**A flow is a sealed library entry.** A page shows it through the module `cogita-flow`, which reads the base itself — whoever can read the base can play it there (§13, step 8) [G2].
- A flow never holds text of its own. Everything a learner reads is a statement, a text or an entity [G9].
  - Step titles, choice labels and chapter names are flow data.

**Step types** [G5]:
- show an entity or a statement; show content media;
- a question with right and wrong exits; a choice;
- a condition; changing a value;
- chapters: split and join, only the remaining chapters offered, restart the chapter, go to its end [F32];
- a sub-flow; a step repeated for each item of a set;
- prerequisite: skip if known, otherwise explain;
- expansion: explain a term in place when it is unknown;
- a discovery or recall opening and ending [G13];
- a character line; a hand-off to another flow; end or return.

Each step opens on a new screen or expands in place [G12].

**Narrative templates** are flows with slots ({person}, {collection}) [G7]. Each use points at the template and may override parts, and a change to the template reaches every use.

**Looks:**
- Kinds of look [G4]: reading, slides, presentation scenes, dialogue in chat bubbles [P05], flashcards, map exploration.
- Reusable looks [G8]: themes, layouts per step type, how each kind is shown (a Person card), scene presets, transitions.
- The motion dictionary of 0107 (`motion.ts`) is the transition and motion layer.

**The player** is the presentation engine (0085, 0089). It is extended with question pieces, conditions from the logic engine and modules bound to library content [G3].

**Built on 2026-10-21: the storyboard of a presentation.** One presentation page is both the example and the course. Pages have no second structure for flows.
- The presentation carries `show.story`: values (start, min, max), gates and, for a connected page, the knowledge base (`base`) and the area where answers count (`storage`).
- A gate is a node on the map (`gate:<key>`). A condition gate has a yes and a no exit. Its condition comes from the one logic (`cogita/logic.ts`): answered right or wrong, a value, a visited scene, knowness, time, and/or/not. A set gate changes values and has one exit. Any exit can lead to a gate: „dalej”, a button or an answer.
- The module **Pytanie** (`question`) is a Cogita card on a scene. It has one exit for a right answer and one for a wrong one. A scene with a question waits: „dalej” does not pass it before the answer. Coming back to it asks again.
- Where it runs:
  - Without `base`, answers, values and the place stay in the browser (IndexedDB, holder `page:<id>`). This is the example: nothing leaves the device.
  - With `base`, a signed-in person (or a seat) learns into the knowledge base, as in any Cogita run. The batches are sealed into the named area; without one, a person learns into their private area and a seat stays in the browser. A visitor without an account still gets the browser-only run.
  - A reload resumes at the last scene.
- Editor: Prezentacja → Przejścia. Gates are on the map, each question has its outcome selects, and the panel „Przebieg” holds the mode, the base and the values.
- Files: `pages/presentation/story.ts` (model, gates, the way through them), `storyRun.tsx` (the run on a Cogita `Learner`), `StoryPanel.tsx`, `PathsEditor.tsx`; `pages/parts/question.tsx` and `questionView.tsx`.
- Since step 12 (below) the storyboard is also the flow of a knowledge base: Przebiegi lists it once a flow points at the page, and it plays there through the presentation engine. Flows with their own graph (sessions, games, characters, templates) stay flow entries.
- Not yet: browser progress of a storyboard is not taken over after signing in.

**One narrative: a storyboard is a flow in look `scenes`** (step 12, 2026-10-22; target architecture B.10). Page steps and form steps stay outside (they are tasks for a person), and so does the sermon plan.
- **One structure, stored once.** The storyboard stays in the presentation page: its scenes, „dalej”, buttons, the questions' outcomes, gates and values. It is plaintext like the page, so a public presentation keeps working for every visitor. A knowledge base lists it as a flow that points at it: `{ "name", "look": "scenes", "presentation": "<path>", "narrators": [...] }` (no graph of its own). Nothing is copied, so nothing drifts.
- **The same graph, read as a flow** (`pages/presentation/storyFlow.ts`, `storyToFlow`):

  | storyboard | flow |
  |---|---|
  | scene | step `scene` (`{ page, scene }`), exit `next` = its „dalej” |
  | a question on the scene | the scene step's exits `right` / `wrong` |
  | a button on the scene | an exit `b0`, `b1`, … to its target |
  | condition gate | step `condition` (`yes` / `no`) |
  | set gate | step `set` (`next`) |
  | `end`, `link:<id>` | step `end` (a link keeps its target) |

  The flow engine (`flow.ts`) walks this graph to the same scenes as the presentation's own runtime (`story.ts`) does with the same answers and values. `app-presentation-check` proves it on a storyboard with gates and questions. The flow editor shows the graph (read-only, "Edytuj w prezentacji"), and the map of a presentation flow is its storyboard.
- **The same story runs in Nauka.** Przebiegi lists the presentation flows. Playing one renders the presentation through its own engine (`PagePresentation` with the base's learner instead of the page's person), and answers, values and the place count in the base as on a connected page. The position key is the same (`page:<id>`), so someone who stopped on the page continues in Nauka and the other way round.
- **A step `scene` in any flow** (`{ page, scene }`) can name a scene of a presentation. Outside a presentation flow it shows its title with a link to the presentation (in a new tab) and „dalej”. Drawing a single scene through the engine inside another flow is left open.
- **Where it plays:** in Nauka (Przebiegi, the Nauka tab) the presentation fills the screen below the header as on its page, with the flow's name, the narrator and „zamknij” at the top left. On a page, the module „Przebieg” with a presentation flow links to the presentation page (it *is* a page) instead of playing it inside itself. Whoever cannot see the page sees "[odwołanie niedostępne]".
- **Adding one:** Przebiegi → „+ Nowy przebieg” → „Z prezentacji — adres strony”, or from the presentation editor (below). Files: `pages/presentation/storyFlow.ts` (the graph), `storyOfPage.ts` (the page loaded with the reader's own access), `PresentationInNauka.tsx`, `cogita/presentationFlow.ts` (find or create the pointing flow), `FlowEditor.tsx` (`StoryMap`, `NarratorsEditor`), `FlowPlayer.tsx` (`Narrator`).
- **Narrators chosen by values** (`narrators: [{ character, condition }]`). At every step the first narrator whose condition holds tells it: a character entity with a portrait, above the step, with the step's title. Example: a value `przewodnik` = 1 / 2 chosen at the start picks "Piotr" or "Maria". This works in every look, also above a presentation in Nauka.
- In the presentation editor, the panel „Przebieg” has **„Przebieg w Nauce”**. It creates (or finds) the pointing flow in the story's base and opens it.

**Media** — narration audio, images, video — are sealed library files [G10, F31]. Browser speech is not used [G11].

**Other:**
- Any flow can run live [G15].
- Flow JSON imports notions and the graph together [F34].
- The Cogita intro slides become a page: 0107 is porting them now [F35].

## 9. Characters, values, quests

- **Any entry can be a character.** A character line or a “character speaks” step names it; it has a portrait and a voice [H1]. (Until 2026-10-17 a kind had to be marked “can speak”; that flag is gone, and an old `speaks` in a kind document is ignored.)
  - It is realized by a group of values that change for each learner as they use the course.
  - Its lines are statements (entries with a `blocks` field).
  - Lines fire through the logic engine, on values, knowness and visited steps [H2].
- **Relations between characters are typed links** [H3]. Closeness is a value: flow steps change it, and so does the learner’s progress [H4].
- **Age** is authoring data only [H5].
- **A quest is a flow with goals** [H6].
- **Values** are declared per library and kept between sessions, with a ledger [H7, F37]. Each declares:
  - a scope: person, group or session;
  - a visibility: all, group or person;
  - a type, limits, and whether it is a score.

## 10. Sessions

**A session core of its own.** It shares pieces with the chat core [F23, I3]:
- area-derived keys;
- seat identities and key delivery;
- link persons, signatures and presence.

**Kinds of session** [I2]:
- solo;
- a shared link for people without an account;
- group async, counted per member [E12, F28];
- group sync: several persons on one device, switching who answers [F27];
- live: a host, participants and a projector screen [F23];
- storyboard session: joined by code, with answers and attempts per step and results for the owner [F33];
- game session [F41].

Modes are free, directed and algorithmic, and switching mode keeps your place [I1].

**One way to create a session** (2026-12-06). Every way in — „Nowa sesja” in Sesje (also „Nowa sesja dla klasy” from the class
card), competitions from the world map, „Prowadź tutaj” and „Zadaj” on the map, units, the led lesson and a point of a lesson
plan — fills one draft (`sessionDraft.ts`: kind, title, the class or another area, link/code, now/later, per-kind fields), shows
one form (`SessionForm.tsx`: the common part, then the kind's own section — a competition adds its modes, themes and rules) and
creates through one function (`sessionCore.ts`: area key → session key, join secret, sealed title, `config` + `meta`, keys to the
area's seats, optional first state).

**A lesson plan in points** (2026-12-06, `lesson/lessonPlan.ts` points, `lesson/PlanPoints.tsx`, `lesson/planRun.ts`): a plan
may be a sequence of points — *explore* (what the class sees: a saved set from „Świat klasy”, the class world as now, or the
whole world; minutes for the teacher's clock), *session* (a draft of the common form, created only when the point is reached)
and *lesson parts* (the paths, towers and questions of the plan as a lesson). „Dalej” leaves the current point (its session ends,
except one at own pace) and enters the next (the class view is set; the session or lesson appears on the class page). Where the
lesson stands is a sealed `plan-run` event in the plan's own stream, so any device of the teacher continues it.

**Realtime** is a SignalR hub in the API, on the same hosting [I4]. It uses WebSocket and falls back to SSE or long polling by itself. FCM only wakes phones (“a session is starting”), as it does for chat today.

**Rules and presets** [I5, F24]:
- The live rules become rule templates you declare: first-answer and all-answered actions, timers, speed and first-correct bonuses, penalties, streaks.
- The old presets ship as templates.

**Participants:**
- Teams are an area role or a name typed when joining, and they have team scores [I6, F25].
- Participants are accounts, form people, and link holders who introduce themselves [I7].
- Joining again on another device needs the host’s approval [I8, F26].

**Screens** [I9, I12, F29]:
- the host: panel, question, score;
- a participant: question, score, full screen;
- the projector: a presentation-mode view.

Phones stay awake.

**Results:**
- The host and the leaders’ area see everything; each participant sees their own [I10].
- Answers also enter each participant’s progress (§7).
- Sessions can be planned in the calendar, with a join link [I11, P02].

**Shared revisions** are revision modules on a page at a generated address (`c/<id>`) [I13, F20]; who can use them is decided by the base's area (§13).

**Together (2026-12-27, migration 0161).** A session of kind `together` carries one finished text and the place where everybody is;
followers come by link or short code without an account and send nothing. It uses this live system; the rules stand in
[LITURGY.md](LITURGY.md) "Together".

**Competitions (Zawody, 2026-12-02, migration 0146, `cogita/contest/`).** A session of kind `contest`:
- *Start:* anyone who reads the base's area (not only writers), from the world map menu ☰ → Competition: a dialog (live or race; three times, each its own and each in effect (2026-12-04): the time of a whole question (optional), the time left after the first answer (when "after the first answer" is set to shorten the time; the earlier end wins), and the wait until the next question when it comes by itself (also after "reveal and go on"); what the first answer, "everyone answered" and the end of the time do; points: correct, first, speed, streaks, penalty; templates from `rules.ts`), then towers are toggled on the map (mode `contestPickMode`; order tower by tower / random / alternating, questions per tower; only computer-checked answers). At most 5 open contests per host role.
- *Run:* Nauka tab `zawody/<id>` is the panel (QR, code, participants with connection, latency, answered, points, remove; start / reveal / next / end as `cmd` events); `zawody/<id>/ekran` is the main screen and **the decider** — it claims the role (`decider`, the newest claim wins, `beat` every 15 s), asks, reveals, scores and ends (`useDecider.ts`; the pure rules are in `contestModel.ts`, checked by `scripts/app-contest-check.mjs`). Without a screen the panel can decide.
- *Join:* `#/zawody?sesja=…&j=…&k=…&e=…` (QR, with the key) or `#/zawody` with the code; account members also in the tab. Each device holds a secret; the service derives the participant id from it (`X-Cogita-Entrant`, `Cogita.Contest.cs`), so nobody answers for someone else, and admits at most **30** (`app.cogita_contest_entrant`; removed people come back only when the host lets them in again, `readmit`). Code joiners get the session key from the decider, wrapped for their device's P-256 key (`grant`). Joins and answers are sealed to the host's P-256 key (envelope type 3); the private half is in the sealed config, so any host screen can decide.
- *Time:* devices sync to `GET /cogita/clock` (several probes, the shortest round trip wins, `clock.ts`). A question goes out with a lead after the slowest line and appears everywhere at the same server time `startsAt`; speed and "first" use the reaction measured on the device, bounded below by what the service saw minus the device's latency (`effectiveReaction`); answers count within the round window (+¼ s); a round closes after a grace of the slowest latency (0.8–4 s), or at once when everyone answered.
- *Look and play (2026-12-03):* the host picks a theme for the whole game (`studio` light, `slate` dark graphite, `arcade` colourful, `neon` dark blue with glowing edges; in config and the open `meta`, colours only in `contest.css`). The main screen is two parts: question with answer tiles (shape ▲ ◆ ● ■ plus colour, the same order on every device via `contestOrder`) and the ranking — who answered, who was first (bolt), streak (flame with its length), ▲/▼ since the last round, the round's points; rows glide to their new place and points count up. Devices have the tabs Game / Ranking (own numbers, badges collected and still open, the whole list); after each reveal: right or not, the points in parts, first?, streak kept or lost, place change, new badges. Badges: fastest, 3/5/10 in a row, flawless, lightning (< 2 s), climber (≥ 3 places in one round); at the end a podium and awards (fastest, longest streak, most often first, most accurate). All computed from the stream (`contestStandings.ts`); motion follows the device's setting.
- *Every question form (2026-12-04):* `QuestionView` (`ContestBits.tsx`) shows choice, match, order, gaps, build and typed answers the same way on the main screen (while asking: the pieces, nothing revealed), the panel (live: the right answer and the distribution) and after the reveal: how many chose each answer fills its tile/row from the left (`contestShares.ts`: per option, per right pair, per position, per gap; typed answers grouped). The reveal carries a `tally`, so devices show the same view: on top the question with what was right and what *I* gave (choice tiles marked „Ty", match/order/gaps in their own form with marks, typed answers as a line + the most common answers), below the points. Long options stand in one column, never more than two.
- *Three screens (2026-12-04):* the **panel** is for the host only — controls always on top (start, reveal, next, **pause/continue**, **QR on the screen**, end) and tabs *Live* (every person's answer, right or not, time, points, connection — nobody else sees this), *People*, *Statistics*, *Joining*. The **main screen** shows the question and ranking; a pause draws a curtain (with the QR when it is on), otherwise the QR stands bottom right. **Devices** see a pause (question hidden, clock stopped).
- *When someone drops out (2026-12-04):* a lost connection needs nothing — the device keeps its secret, a banner says it is reconnecting, answers the service did not accept are sent again (up to 5×, same reaction time; only the first counts). **Removed** people see it on their device; `readmit` (server-checked, room for 30) lets them back. Someone on a **new device** joins again by QR and the host merges it with the person (`alias {from, to}`; `to = from` separates): the person's first answer per question counts from any of their devices, earlier points come along (`foldScores`). **Back by QR** (2026-12-23, `contest/RejoinQr.tsx`): next to a person who is offline (People, the Live tab, the "still missing" line of a pause) the host opens a QR just for them. It is the join link with `&w=<token>`; the event `rejoin` carries only `sha256("rejoin:"+token)` in the open and the name sealed. The new device joins with the token sealed to the host, and the decider merges it at once (`alias` with `rejoin` = the hash, which uses the offer up). The device continues as that person without a name form. Only the newest offer for a person counts, once, for 30 min (`REJOIN_FOR`), never for a removed or merged person; a used or old QR shows the name form with a note. A **pause** (`pause`/`resume`) shifts every deadline, the race end and the time after a reveal, and never counts in a reaction (`pausedBetween`); nothing happens by itself while paused.
- *Statistics (2026-12-04, `contestStats.ts`, `ContestPortal.tsx`):* computed only from the stream — one **raw row** per person × question (question start and deadline, shown on the device, accepted by the service, the device's own time, latency, paused time, the time that counts, the answer, correctness, late, the points given at the reveal; *not there* for questions before someone joined). From them: overview, highlights (longest streak, fastest, most accurate, most often first, hardest/easiest question), points or place after every question (one person highlighted, the rest grey, table below), a people table with each person's questions, a question table with the distribution, and the raw rows as CSV. Nothing extra is stored — the stream is the raw data; the reveal stores only what was awarded.
- *Statistics for everyone at the end (2026-12-04):* the same portal on the **main screen** (button *Statystyki* / *Podium* after the end) and on **every device** (tab *Statystyki*, first „Ty”: place, points, right, best streak, average time, firsts, then the own answers question by question). A device never sees others' answers: its rows come from what every reveal told all (right, time, late, points; in a race the marks), people from the standings, its own answers from what it sent — the numbers equal the host's (`app-contest-check`). Per question also how long it was open (start → reveal, without pauses), the time limit, the slowest answer and who got the most points.
- *Charts (2026-12-04, `ContestCharts.tsx`):* **Przebieg** (points or place after each question), **Punkty za pytanie**, **Czas** (open time, median, fastest right, chosen people right/wrong), **Dobre odpowiedzi** (share right + a row per chosen person). Grey = everyone, colour = up to four chosen people (the colour stays with the person; chips are the legend, names at line ends), hover or arrow keys for a hint, each chart as a table. Four validated categorical colours per mode (`.cg-ct-charts`).

**Every device of the host leads (2026-12-06, `hostSync.ts`, check `app-session-host-check`).** The host view keeps nothing that matters in a tab: what it needs comes from the stream. *Live quiz:* the question order is fixed with the first question (`deck` {keys}), every device scores with the card the question names (before, each device planned its own order — another device showed and scored a different card); the **automatic steps** of the rules (reveal after the first/last answer, the timer, "next" by itself) run only in the tab with the newest `lead` {tab} (the one that pressed Start, or „Prowadź stąd"); buttons work on every device and do not repeat what the stream already has; sessions without any `lead` event behave as before. *Lesson* (`LessonHost`, also a unit's led part): the open vote, its round, closed or not, chapter orders and shown slides are read from the stream; a device that opens the lesson (or reloads) jumps its player to the class's step instead of sending its own start, and follows steps sent by another device — the newest action wins. Lesson thresholds travel in the config. Older sessions whose random join secret lives only in the creating browser: that browser puts it once, sealed under the session key, into the stream (`join-secret`); other devices check its hash. Competitions already decide on the newest claimed screen (`decider`); follow lessons on the newest `follow-lead`.

**Partly right (2026-12-21, `rules.ts` `creditOf`, `scoreRound`).** In live sessions, competitions and prepared sessions the right part of an answer earns its share of the points (and of the speed bonus), the wrong part costs its share of `wrongAnswerPenalty`: half right with 1000 / −500 gives 500 − 250. Several choices, gaps, pairs, order and building have parts; one choice, true/false, a word, a number and a date are right or wrong. A streak and "first" need a completely right answer. New sessions start with a penalty of 500 (`NEW_RULES`); sessions made before keep their own rules (`DEFAULT_RULES`, no penalty).

**Difficulty and work (2026-12-21, `rules.ts` `questionRules`, check `app-contest-rules-check`).** A question carries two numbers, 1 = ordinary, 0.2–10 (`readFactor`): `"difficulty"` and, as before, `"time"` (how much work it is). In a world every question carries both (guide-good-world 1.4): `"time"` 1 = about 30 seconds for somebody who sees it for the first time. Their product multiplies the points for a right answer and the speed bonus; penalties, "first" and streaks stay. Rules: `scoring.byDifficulty` (on), `scoring.byWork` (on for new sessions, off for older ones). The tag at the question shows the points where points are counted; the difficulty itself is shown only to who leads, in the panel "only you see this", never to a learner (2026-12-27, owner; `DifficultyTag.tsx`). In the rewards the answer keeps what the question was worth (`AnswerRecord.weight`), rule `"weighted"`. Knowledge, reviews and towers do not count it. **The speed bonus and a question's time:** its window is multiplied by `"time"` like the other clocks. That was so in competitions, the race and prepared sessions; it was missing in the older live sessions (none of their clocks followed `"time"`) and when the seconds per question were changed in a prepared session (the window stayed at 30 s) — both follow now.

**On a bad line (2026-12-21, `contest/contestNet.ts`, `ContestHold.tsx`, check `app-contest-net-check`).** Competitions, races and groups of a prepared session.
- *Whose time counts.* Devices compare their clock with the service's (`clock.ts`) and measure the time from seeing to answering. A delay up to 2 s costs nothing. Beyond that the service's time counted; now the device's does, plus at most 1.5 s (`DELAY_COST`) — if its clock was compared and its statements fit each other (`deviceTrusted`).
- *An answer is never lost.* It is kept on the device with its time and goes out until the service has it — during the round, after the reveal, after the end —, always under the same event number, so nothing is kept twice. Hanging requests are given up after 8–60 s and sent again; before, one hanging request could stop a device for minutes.
- *Counted again at the end of a round* (`settleLate`): an answer given before the reveal but received after it is counted while an answer is shown or after the end, never during a question. "First" can move to another person, streaks of later rounds follow, nothing else moves. The event `scores` or `reveal` carries `rounds` (only what changed); every screen says whose answer was counted. The end waits up to 8 s for somebody out of contact who owes the last answer.
- *The next question without a message* (`foresee`): all questions are on the devices since the lobby (`deck`); the reveal names the moment of the next one (`nextAt`), and the device opens it then. Without contact it goes on by the rules for up to three questions and shows the right answer itself when the time is over; the points come later. Only where the next question comes by itself.
- *A pause waits for every device* (`hold` → `ready` with `hold` → `pause`): the host sees who is missing and can pause at once or not at all. Meanwhile no new question comes.
- *Limits:* the clock that the first answer starts is not known to a device without contact — an answer after it is late. A device that never compared its clock is judged by the service's time.
- No new table or endpoint; the service allows more events per person (repeated sending).

**A story with the whole class (2026-12-21, `lesson/together.ts`, `TogetherFields.tsx`, played by `LessonHost.tsx`, check `app-lesson-together-check`).** The class sees the slides without a way forward or back; at a question or a choice everybody answers on their own device within the time (50 s for a new lesson, 0 = no clock; earlier when all have answered). The answer with most votes carries the story on; a tie or no vote is drawn by lot, computed from session and question, so every device of the teacher draws the same. Then the answer is shown. Settings when the lesson is made: the seconds, and whether it goes on by itself (after a slide: a fixed time, the reading time, or the end of the narrator; after an answer: a fixed time). The teacher's own progress is never used in it, and "from the beginning" starts it from scratch.

**Prepared session on a page (2026-12-21, migration 0147, module `cogita-play`, `cogita/play/`).** The owner prepares a round of questions and puts it on a page; a visitor plays it alone or invites a group — also without an account.
- *Prepared by the owner* (`pages/parts/play.tsx`, `playEditor.tsx`): the base; where the questions come from (`cogita/play/SourcePick.tsx`: the whole base, a revision, or chosen towers and single questions — one tower, several, a region for all of its towers; only what a computer can judge, of the variants of one question at most one; with several towers a round takes the same number from each, `deckOf`; towers are the places of the base's world map, `playTowers.ts`); how many and in which order; alone, group or both; the same question for all or a race at one's own pace; the look; the full rules of a competition (`playModel.ts` `PLAY_RULES`: 30 s per question, the next one by itself after 10 s, 1000 / −500); and what the visitor may change: number, seconds, order, way of playing.
- *Alone* (`AlonePlay.tsx`): in this browser only, nothing is stored; the same rules without the bonus for being first. As a way of learning (`cogita-choose`) every answer given alone counts for the learner (`via` = `play:<module>`).
- *A group* (`GroupPlay.tsx`, `contest/temporary.ts`, `Cogita.Temporary.cs`): `POST /cogita/play` makes a session of kind `contest` that belongs to no role (`cogita_session.host_role_id` NULL). The screen of the competitions with QR and code, below it the controls; whoever leads can play on the same device. The session key is random and made in the browser: it travels in the QR (behind the hash) or wrapped for a device that came by code; the service never sees it. Whoever leads proves it with a secret (header `X-Cogita-Host`; the service keeps only its hash in `cogita_session_temporary`).
- *Two hours*: `ends_at` is set by the service and cannot be moved. After it the service refuses everybody and erases the session with everything in it (`CogitaClock` → `SweepTemporaryAsync`). **A new game names the one before, which is erased at once**; its players see that the game is over. "End and erase" does the same.
- *Kept in this browser* per module (`localStorage`), so a reload brings the group back. The base must be readable by whoever visits the page. Creating is limited per address and per module. Without 0147 the service answers 503 and playing alone still works.
- Checks: `app-play-check`; with browser, service and a private database `scripts/play-drive.mjs` (rows in `scripts/fixtures/play-seed.sql`).

**The class is in every session made for it (2026-12-06, `classes/classSessionModel.ts` `classTakes`, check `app-class-session-check`).** One rule for every kind: live, async, story, game, competition and a lesson with a code (also a unit) show on the class page and their members are in them without a code or name form; the led lesson lays itself over the class pages (`FollowGate`), a task counts from the learner's own progress, „on one device" (`sync`) is the teacher's device. *Competitions for a class:* the class card mounts the participant view (`ContestPlay` `auto`): it joins by itself under the class name, with its device identity kept per session and class person; an account names its person as the event author (confirmed by the service), a person without an account names its seat sealed (the service sees it through the class link). The panel shows the class roster (`contestRosterFacts`: in the session / connected / not yet, points under the class person); Start needs at least one person in. A confirmed person on a second device is merged into the first by the deciding screen (`memberAliases`, an `alias` like the manual one; never into a removed person, never again once the host merged or separated that device); outsiders still join by QR or code; at most 30. *Opening by itself:* an account that learns in a class (`classMember.ts`, or the small workshop) gets one watch over every page (`ClassSessionWatch` in `App.tsx`, one session request for all its classes every 4 s while the tab is visible): a waiting session is a banner ("Open"; a competition already joins hidden), a running one of the kinds played together (live, lesson, game, competition) covers the page — or, while a field outside it has focus, first a banner with "Join now" and a 10 s countdown; never while another session is open (`sesje`/`zawody` in the address) or where the class page shows it. After the end the result stays 20 s, then the page is as it was; the class page itself does the same for guests.

## 11. Games

**Games are part of the graph, not a module** [F36]. A game is made of:
- flows;
- the logic engine with location blocks [J5, F38]: geopoint, position, distance, entering a zone, N members present, every N seconds;
- zones (point, radius, active window) that can open flow steps [F40, J6];
- values with a ledger [F37];
- layouts per role: host, group leader, participant [F39].

**Uses:** a city game, a youth or camp game, a quiz with places [J1].

**Triggers** are evaluated by the service on game data it can read [J2]. This is the first exception to blindness.
- The service receives positions readable only while the game runs, and deletes them when it ends [J3].
- Nobody but the host sees them.
- Spoof detection runs on the host’s device [J4].

## 12. Contributing and exploring

*2026-10-23:* the exploring map (Mapa) works on the owner's kinds: the entries of a chosen kind (or all own kinds) with their reference links and the confirmed dependencies — no topics.

- **Contributions** [K2, K3]:
  - Every writer of the library’s area writes into the library directly. That is the library’s own confidence.
  - Everyone else writes explanations, expansions and questions into a contribution area, and an author approves them before they join the course.
- **Authors** see anonymous counts per card, such as “many learners stall here” [K4].
- **Exploration** is a separate game-like map: fog, frontier, decay, landmarks [K5].
- **Motivation** is chosen by the author per course [K6]. There are no leaderboards outside live sessions [K7].

### Nagrody — points, streak, daily goal, levels, badges (2026-11-02)

- **Rules are data**: a document of kind `reward` („Nagrody”) in the base — points per event (good, partly good,
  wrong, new card, utrwalona card = next review at least `known.days` away, fast answer, every N good in a row, daily
  goal, each streak day × day up to `max`), the daily goal (cards / answers / points / minutes), what makes a streak
  day (goal or any learning) and how many free days it forgives, levels (from N points), badges (a measure from a
  number). A base may hold several; five presets (Set up → Nagrody). JSON key `rewards` in the course format.
- **Nothing is stored**: points are a pure function of the learner's answers (`rewards.ts` `rewardState`), so the
  same answers and rules give the same numbers everywhere — page, Nauka, offline, link holders. Changing the rules
  changes everyone's points. Evidence answers of a pair list (`lead`) count for cards, never twice for an answer.
- **Each place chooses**: page modules „Punkty i seria” (`cogita-rewards`) and „Statystyki na żywo”
  (`cogita-stats`) name a reward document (empty: the base's Ustawienia choice, else the first, else built-in) and
  optionally one revision whose cards count; „Co pokazuje” hides pieces. A revision / link-learning module shows a
  points bar in the run when it names rules or when such a module stands on the same page (`pageRewards.ts`). Nauka
  uses the rules chosen under Ustawienia → Motywacja „Punkty i nagrody”.
- **Live**: every page module has its own `Learner`; learners of the same person in the same base hear each other at
  once (in the page and in other tabs via BroadcastChannel), fresh answers leave after at most 20 s, and the modules
  fetch other devices' answers every 30 s. Only events whose stable id is new are animated („+15”, flame ignites,
  ring fills, level burst, badge pop); `prefers-reduced-motion` turns motion off.
- No leaderboards (K7 stands).
- *2026-11-05 (Prompt 17)*: badges have a kind (start, consistency, accuracy, volume, goals, exploration; derived from
  the measure when not given), four map badges measured by the landscape (regions, map %, days with nothing overdue,
  dated in the learner's values `~award.*`), the page „Odznaki i poziomy", toasts for bonuses only, and motion per
  device — see *Motion and rewards* under the landscape.
- *2026-11-05 (Odznaki) — categories with material steps*: a category is the badge kind; badges of one kind with the
  same measure are the steps of one ladder, ordered by threshold — wood, bronze, silver, gold, diamond (`tier` 1–5 sets
  it; from the fifth step on diamond; `badgeKindOf` derives the kind from the measure only, `start` only when named).
  Built-in rule (owner, after two days of use: too quick): 5 categories × 12 steps, roughly exponential — the first come
  easily, the top ones after months — Seria (streak 2…365 days), Celność (combo 3…200 in a row), Wiedza (utrwalone 1…5000),
  Cele (days with the goal 1…250), Mapa (map % 3…100); a long ladder spreads the five materials (3 wood, 2 bronze, 3 silver,
  2 gold, 2 diamond) with a grade inside a material (Srebro I–III). Levels: 12, each about double the points before
  (0 … 200 000). Ids of former badges with the same threshold kept. A stored higher map step implies the lower ones. Level frames use the
  same scale (frame 0 wood). Toasts and the history name the material; the editor shows it and offers `tier`.

### Generated exercises (2026-11-03)

- **One generator** (`generator.ts`) for questions (`params`, `let`, `require`) and templates (node `generate`, same
  configuration plus `texts` and `only`). Draws: number ranges (`random`, `step`), lists (`values`), entries (`entry` one
  record, `entries` a list — `kind`, `rule`, `where`, `count`, `repeat`); later draws read earlier ones; `require`
  redraws up to 60 times, otherwise no card and a reason for authors (editor samples, lib problems, import preview).
- **One language**: the drawing expressions (`expr.ts`) gained, in generator contexts only, lists `[…]`, `xs[i]`,
  records `it.field`, list functions (with `it`, `i`), `gcd lcm root log(x,b) sig fact binom`, `sub sup plain`, seeded
  `shuffle choose pick`. Animation keeps exactly its old language.
- **Records** of entries: `id`, `label`, `kind`, each field (quantities + `_si`/`_unit`, choices + `_label`, dates as
  `yyyymmdd` + `_text`, references one level deeper, lists).
- **Seeds**: every instance comes from a seed; the answer stores `seed` and `params` (scalars, `@id`, short lists), so
  Postępy, „Do poćwiczenia” and the progress export show exactly what was asked. A question is redrawn at every show,
  a template card when it comes again in a run (`lib.redrawn`).
- **History** stays on the card key (`question` or `template:entry`). It restarts only when the generator changes (the
  question's written answer keys incl. params/let/require; a template's graph with chance nodes) — never per draw.
- Text answers: `rule.spaces`, `rule.scripts` (Al2(SO4)3 = Al₂(SO₄)₃). Number answers with `quantity` accept any unit
  of that quantity (km/h for m/s) and refuse other quantities. Examples: `frontend/scripts/fixtures/generators.json`,
  `templates/cogita/przyklad-generatory.json`; guide `generatory-AI.md` (MCP `guide-generators`).

### The knowledge landscape (2026-11-03)

- **A view mode** `landscape` (page module `view`: `"mode": "krajobraz"`, with `answers` and `rewards` like
  `cogita-revision`); `map` stays the small prerequisite map. Options: `"landscape": {"budget": 60, "bands": {"ring":
  0.5, "due": 0.2, "known": 0.1}}` (budget 6–400; band shares are the defaults, a sum above 1 is scaled down).
- **Heights** (`landscape.ts`): −1 known, −(k−0.1)/0.9 due, 0 learnable now, n ≥ 1 = distinct not-learned learnable
  entries in the whole chain before it (bitsets over the condensed graph; a cycle is one step; entries without cards are
  transparent and not shown as fields). Inputs only: the view's steps, the learning-order graph, the grouping, the
  viewer's knowness.
- **A fixed map** (E, 2026-11-03): `fixedLayout` places every entry once, from the structure alone — never from
  knowness, budget, zoom or width. Each area of the grouping is a sector of EQUAL width from the learner outwards, in
  the axis `sort` order (a value splits its arc equally among its children); the distance is the depth in the
  learning order (longest learnable chain before it, across areas): per area one band of cells per depth level (a
  coarse size ladder 3/5/8/×1.32 with room for new entries), inside a band the free cell nearest to the wanted angle —
  the parent's angle (siblings alternating), a root the middle of the arc, an entry with two values the border towards
  the other. Claims go in id order (UUIDv7 = creation order): a new entry takes a free cell and pushes nobody; a new
  root before an area moves only that area. One axial hex grid edge to edge: band cells and ground between them; the
  learner at (0,0); entries without a value in the hub around it.
- **Heights only**: valley −0.55 (known and due, flat; due is a dot on the field), level ground 0 (learnable now),
  mountain 0.22 + 0.13·min(9, missing). Ground cells take their neighbours' lift (damped); a cell in front never covers
  more than a third of the one behind. Learning lowers a field where it stands.
- **Colour** (2026-11-03, Prompt 3): the whiter, the less known and the less reachable — known in the full colour of
  its area, due lighter (with its dot), learnable now light with a dark edge in its colour, mountains nearly white and
  whiter the higher they are, ground between fields the whitest (it is not knowledge); dark mode fades to the dark
  surface. Steps (OKLab, all eight colours, light and dark): known → due → ring → first mountain ≥ 5.2 apart; marks and
  height say it too. A "+N" field's border is drawn cell by cell inside the land (a prism in front covers it), never as
  a layer over it.
- **Budget** (B.1): fields = singles + "+N" fields ≤ `budget`. Per area (in a zoom: per sub-area) and band (ring,
  due, valley, mountains) the best stand singly — goal route first, then what unlocks most, then the author's order,
  round-robin over the areas — and the rest of that band is ONE "+N" field on its entries' cells ("○ 14", "◑ 3",
  "● 5", "▲ 25"); a lone rest stands singly. Shares (`bands`) are what each band gets first; unused room passes on:
  ring, due, valley, mountains — mountains single only when no ring topic is hidden. When "+N" fields would take over
  half the budget, an area's valley is one field, below that the whole area. Phone 22, tablet 40.
- **Zoom** = a camera on the same map: a "+N" field or an area chip opens its area (sub-values become the sectors,
  more stands singly, heights stay global); the learner stays in the picture; surroundings are drawn flat and faded;
  the other areas wait as buttons at the left/right rim in their direction.
- **Interaction** (C, D; Prompt 3): hovering a field (mouse 80 ms intent, keyboard focus) shows ONLY its connections —
  the prerequisite paths light up down to the ring and valley, what it leads to in the accent colour, the rest dims;
  hover never opens anything. Selecting it (click, tap, Enter, `pole=` in the address; again or Esc or a click outside
  closes) opens its popover: title, progress ring, state in words, ONE primary button (Zacznij / Najpierw powtórz (N) /
  Powtórz / Ustaw jako cel), „Otwórz wpis", „Pokaż ścieżkę" — that head never scrolls away; below it, scrolling, the
  whole route (every step, the goal last), „Co dalej" and „W środku" (all members; each list at most 12rem high, scrolls
  inside). No native tooltips.
- **Popover placement**: in the document (a portal, `position: fixed`), never clipped by the map: above the field when
  it fits, else below, else right or left — of the placements that fit whole in the window (8 px margin) and leave the
  field free, the one covering the fewest route numbers and dots, then the fewest route line points; it follows scrolling,
  hides while its field is off screen. Below 640 px of window a bottom sheet (max 70 vh) — the page gets room under it
  and scrolls the field above it once per selection.
- **Test hooks**: `data-ls-cell`, `data-ls-ci`, `data-ls-owner`, `data-ls-field/-band/-q/-r/-area/-count`, `data-ls-paths`,
  `data-ls-segs/-seg-keys/-route`, `data-ls-step/-step-cell`, `data-ls-stepdot`, `data-ls-progress`, `data-landscape-quest`
  (`data-side`: above/below/right/left/sheet), `data-landscape-quest-head/-close/-state/-unlocks/-inside/-next-item/-route-step`,
  `data-landscape-rim`, `data-ls-area-label/-area-index`, `data-landscape-counts`.
- **Locks**: a ring entry with answered cards below 1 in its chain (`{"type":"knowness","rel":"chain","band":"known"}`)
  offers „Najpierw powtórz" with exactly those cards, then continues with the entry (`RevisionRun.onDone`); the goal
  lives in the learner's sealed positions (`landscape:<viewKey>`).
- **Worker** (`landscape.worker.ts`, main-thread fallback): 10 000 entries / 48 254 edges at 4× CPU slowdown — graph
  59 ms, heights 11 ms, layout 34 ms; after an answer 14 + 15 ms; zoom p95 16.8 ms per frame.
- Prepared for later: `positionOf`, `routeTo`, `heightOf`, field marks, an edge filter (avatars, tours, age variants).

#### Nested landscape (2026-11-03)

- **Groups come from the data.** A view with `"landscape": {"nest": "<ref field>"}` (`nestSort`, default `nr`) reads map
  nodes: entries of any kind with a name, an order and a `structure: "up"` field to the parent node, any depth per
  branch. A content entry names its node in the ref field; without one it stands at the top (`landscapeNest.readNest`).
- **A node is a field.** Its ring is known / all cards of the subtree. Its band is `known`/`due` when everything
  inside is learned, `ring` when anything is ready, else `mountain` as high as the nearest thing inside. It is
  locked when every ring entry inside is locked. Its colour depth comes from the subtree share (`is-k1..4`).
  Popover: the state in words and ONE primary button: the story button for a story unit; „Ustaw jako cel" (the
  nearest mountain inside) for a mountain; „Powtórz" (the due cards of the subtree) in the valley; otherwise
  „Wejdź", which also stays as a link.
- **Fixed packed places** (`nestSlots`): rings around the learner, in the upper half. Order: the earliest entry inside
  (depth in the prerequisite chain), then nodes before entries, then the author's order. Never by progress.
- **Visual language (all landscape views).** Hue = area, intensity = knowledge (due is as deep as known), height =
  distance. Only two markers: repeat and lock. No text on the map: names only in the hover tip and the popover. Hover
  highlights the field and its route and dims nothing. There is a small legend. Without `nest` nothing is merged
  any more (`budget`/`bands` are read and ignored) and empty ground cells are not drawn.

### Stories that count (2026-11-03, G)

- **One story** = one presentation page + one flow in the base pointing at it (`{"look": "scenes", "presentation":
  "<path>", "unit": "@lesson"}`); no second graph. Looks as built: `scenes` + `presentation` plays the page's own engine
  in Nauka (base learner, position `page:<id>` with its `path`); a page module only links to it. Without a
  presentation `scenes`/`slides` render the step player centred (`cg-flow-slides`), `flashcards` as one card,
  `reading`/`dialogue`/`map` identically (bubbles only for `line` steps; no map is drawn for `map`).
- **Answers that count**: a page question names a real question of the story's base (`"question": "@kurs/q"`) — the
  answer lands on that card (its "O czym", shared history with revisions); an own question with `"about"` records its
  module card with `about` on the answer (`AnswerRecord.about`) — `answeredCards` turns such answers into cards that
  count for those entries in views, landscape, path and gates but make nothing askable (`template: '~page'`).
- **Labs**: checked — nothing recorded before. Physics (`goal` of the scene) and animation (a rule with `goal: true`)
  now record correctness 1 once per arrival on `question`/`about` or their own goal card (`useStoryGoal`);
  particles and lab2d have no goal concept (nothing to record).
- **Gates read entries**: the story run opens its base (`openPageBase`) — knowness of an entry (id or `@name`) from
  its cards and questions about it, plus page answers; unknown keys stay card keys. A signed-in reader counts as their
  own person by default and answers go where Nauka puts them (`targetFor`), so Nauka sees them.
- **Done and goals**: `FlowPosition` keeps `chapters` (`hub:i`, restored), `done` (sticky; a presentation when a scene
  whose "dalej" ends is reached), `goals` (union), `path` (presentations). Condition `{"type": "flow", "flow": "@ref",
  "state": "done" | "started" | "goal", "goal"}` via `Facts.flow`, `Gauge.flows` (`learnerFlows`): views
  (`filter.when`), revisions (`RevisionContext.flows`), landscape view steps. Learners in one tab share fresh answers
  and positions at once (`SESSION`, `tell` with positions).
- **A story is a unit field**: the flow's `unit` stands in the landscape even without own cards; done → its field lies
  in the valley; „Pokaż ścieżkę" shows the story's path (KB flows) or the unit's parts, with „Opowieść: … — ukończona".
- **Forks**: presentation paths come from the storyboard (`presentationPath.ts`): per scene its `about` (new scene key)
  plus what its questions/labs count for; the unit itself is no step. In Nauka the path sits over the stage
  (collapsible): "now" = the scene shown (route-aware), the current branch lit, a tap drives the stage there
  (`DriveControl.jump`). The page module `path` follows presentation flows too.

### Story units: review, button, lock (2026-11-03, Prompt 5)

- **One story** = one unit entry (no cards of its own; a prerequisite field → the topics it needs) + one flow with
  `unit`, `goals` and `review` (own graph, or `presentation`). Questions name topics in `about`, never the unit.
- **The unit sinks only after the review** (`flowFacts.storyStage`: new / started / review / passed): a flow with goals
  lowers its unit when it is done AND every goal is reached; without goals as before (done). A done story with a goal
  missing stays where its prerequisites put it (ring) — popover: „Opowieść ukończona — przegląd jeszcze niezdany".
- **The review inside the flow**: a counter value prefixed with the story's name, reset at the review start (the step or
  scene that `review` names), +1 on every "right", a condition looping back while too low, a goal with the same
  condition. Presentation stories record the goals of the base flow that points at them (`pageGoals`, `storyRun`).
- **The button** (`STORY_BUTTON`, landscape popover, Nauka → Kolejność nauki, module `path`): „Zacznij opowieść" / „Kontynuuj
  opowieść" (the player at the saved position) / „Powtórz przegląd" (`reviewStart`: `review`, else the start) /
  „Otwórz opowieść"; never card practice for a story unit. The landscape and the path module play the flow inline
  (`FlowPlayer` with `jumpTo`; a presentation `startAt`); Nauka → Kolejność nauki goes to `…/przebiegi/<flow>/graj[/przeglad]`; a
  presentation from a page module opens its page (`?scena=<key>`, `slides.ts sceneInAddress`).
- **The lock** (`storyLock.ts`, landscape logic): before a story starts, `FlowPlayer` lists what is missing in the
  unit's chain (learnable, not learned — a story unit counts when passed), in route order with links and „Ucz się",
  plus „Ustaw jako cel" (the goal of every landscape view); nothing missing but weak cards (`lockCards`) → „Najpierw
  powtórz (N)" with exactly those cards, then the story. Writers get „Podgląd mimo to"; sessions run without it
  (`gate={false}`). The presentation page itself (outside the player) is not gated.

### The Ścieżka of a story (2026-11-04, Prompt 8)

- **Built from the flow, not from entries** (`storyPath.ts`). The map shows:
  - start and end marks;
  - parts to read (consecutive show steps), parts with questions (consecutive question steps; both counts when mixed),
    and the review (a loop over ≥ 2 questions, plus `review` and the lone "Przegląd" slide before it);
  - forks: choice, chapters, or a scene with several buttons.
- **Drawn** (`PathMap.tsx`, `pathLayout.ts`): bottom → top, layered with crossing reduction. It fits the panel, with zoom
  up to real size, pan and full screen. "Now" is larger, outlined and named; other names come on hover or tap; the
  legend lists only the signs used; fork counters are in words.
- **Logical** (`flowCheck.ts`): one start, one end, every step reachable and able to reach the end. Problems are named
  in the import preview and the editor; no start or no end blocks the import.
- **Choices are the learner's**: the choice screen lists every road with what waits behind it, and locked roads say
  why. The app never picks a road.

### A review ends; the player asks only what is not known (2026-11-04, Prompts 9–10)

- **The player rule** (`flowAsk.ts`, `flow.ts` `PlayContext.skip`): a question step whose own card is known (band
  "znane", ≥ 100 %, from the learner's whole history with merges) is skipped silently through "right": nothing is recorded
  and the card's plan stays. Slides are always shown. It holds for every base and flow, without condition steps.
  Condition steps read a question's knowness from its own card (`flowKnowness`); an id without cards counts as known.
- **Spacer**: when the next question would be the one just answered wrong, a known question comes first (same topic,
  else this story, else any known). It does not count, and only a wrong answer to it is recorded. The same holds in the
  revision engine (`revision.ts`, reason `spacer`).
- **Bar and reason** (`AskHead` in the player): a thin bar without a number (owner, 2026-12-26) counts only questions really
  asked. An extra question (after a mistake, or of the help) is labelled „dodatkowe pytanie" and does not move it. A review
  (`RevisionRun`) keeps „Zostało N pytań" beside its bar; it reaches 0 when the run ends. The line below names the topic (and story) and the reason; tapping it
  shows the last answers and the next review.
- **A review ends** (`RevisionRun`): as soon as everything due or unknown is known at once, it stops and shows
  `RunClosing` — „Powtórka zakończona: N kart…", what it unlocked (by name and kind), one big button (the topic that asked
  for it, else the next goal step, else the first unlocked), „Inne tematy", „Wróć do mapy" and a quiet „Ćwicz dalej"
  (then it practises ahead). Started from „Najpierw powtórz (N)" it says so briefly and opens that topic.
- **Ścieżka counts** (`storyPath.ts` `questionSteps`, `askCounts`; `PathMarks.ask`): „2 z 5 pytań do odpowiedzi"; a part
  whose questions are all known is reading only (icon and words). A choice counts finished roads too.
- **Language** (`lang.ts`): the learning screens (landscape and its side panel, Ścieżka, review end, counters) speak the
  base's language — the setting „Język nauki" (`settings.language`), else detected from the base's own names. LAAG speaks
  German, Bosko Polish. The rest of the app stays Polish.
- **Landscape**: side panel on wide screens (bottom sheet on phones), goal as an ordered step list kept until reached,
  height = longest chain of open prerequisites (equal steps, no cap, scaled to fit), centred markers, "repeat, then go on"
  instead of the lock, ghost outlines and x-ray for hidden fields, rotation in 60° steps.
- **Learning map of a whole base** (`LearningPath`, module path): topics only — questions about something
  (`questionIds`) are not nodes.
- **Import**: a change that only fills an empty field (e.g. a flow's new `review`) is ticked by default.

### After "Koniec", automatic branches, the running story (2026-11-04, Prompt 11)

- **Successors** (`storyNext.ts`, `storyLock.ts` storyAround/nextForStory): what builds on the story's unit in the learning
  order (through entries without cards, up to 4 steps; else what builds on what the story teaches), only story units or
  topics with cards, not yet learned. Ready = the same chain lock as before a story (nothing missing, no weak cards);
  otherwise the missing and the due topics by name. A story says what waits there (its parts, only the questions really
  asked), a topic "N pytań". None ready: the nearest ready field through the learning graph, else "Wróć do mapy". Shown
  as a row of nodes above "Koniec" (PathMap `next`) and on the closing screen (one big button, the others smaller, the
  waiting ones with their reasons). Never from hand-set links.
- **Automatic branches** (`storyPath.ts` options `decide`): a condition step is never a learner's choice. Decided for this
  learner (`runningStory.ts` decideBy — knowness, flow and other stable conditions) it contributes only its branch;
  otherwise both branches up to where they meet become one part marked `auto` (not across a choice, an end or the
  review). Roads back to a choice are `loops` (a short curved arrow into the fork, outside the levels). The end stands
  alone on top; "wybierz 1 z N" counts the roads drawn. A finished story counts what applied ("N z N"); roads not walked
  are `optional` (faded, not counted). Subflow parts are named after their story; a question part after its topic.
- **The running story** (`runningStory.ts`, `FlowPlayer.tsx`): title, path (parts, TERAZ, counter), the bar and
  the question line follow the story that runs; each story keeps its own visited steps (Bosko's colliding step ids put
  TERAZ on the wrong step); inside a subflow the inner story owns the screen and the outer one is a trail line; an inner
  "Koniec" returns to the caller's next step; positions are saved for the running story. Starting a successor on
  `…/przebiegi/<id>/graj` changes the address.
- **The path panel** (`PathMap.tsx`): sized by its container (ResizeObserver; container queries next to the story), a
  readable minimum hexagon (13–14 px), scroll and "Pełny ekran" beyond; the popover is portaled and kept inside the panel
  and the screen (flips); the TERAZ label and fork counters stand in a column beside the graph with leader lines (never
  on a node); legend entries for automatic parts, loops and roads not taken, folded into "Legenda" when narrow; `noun`
  ('parts' | 'topics') says what the counter counts, in the base's language. The learner widens or collapses the path
  next to a story (remembered per browser).

### Detours into another story, and back (2026-11-04, Prompt 13 — C36 part B)

- **The ladder**: one general story, short overviews per stage, deeper stories under them. The overview offers a deeper
  story at the right place with a step `detour` — `{"flow": "@ref", "label": "Chcesz wiedzieć więcej: …", "optional": true}`,
  exits `done` (after the other story's end) and `skip` (declined; absent with `"optional": false`, the editor writes
  `"required": true`). Pure helpers in `detour.ts`; running in `runningStory.ts` (`detourIn`, `backTo`, `backDepths`,
  `insideOf`, `resumeInside`); `flow.ts` `exitAfter` returns to a detour at `done`, `detourRefused` (cycle / deeper than
  `DETOUR_DEPTH` = 3).
- **Player** (`FlowPlayer.tsx`): a card with the other story's name, what waits there ("3 slajdy · 1 pytanie"), "Wejdź" and
  "Dalej bez tego"; already finished — "już znasz", "Przypomnij" (from the start) and "Dalej"; required — only "Wejdź".
  "Wejdź" continues where the learner was in that story. Inside: title, path and counters are the inner story's; above
  it a breadcrumb "Etap 1 › Dom w Becchi" (every caller a button) and "Wróć do: Etap 1" — back to the detour step without
  marking the inner story finished; the path panel says "wewnątrz: Etap 1" (tap: back).
- **Progress belongs to the stories**: the inner story is finished once, wherever (its own `FlowPosition`); its questions
  count as usual; the overview's review covers only its own questions. While a detour is open the overview's position
  holds `step` = the detour, `visited`, and `inside: [{flow, step}, …]` (outermost first; newer place wins in
  `mergePosition`) — a reload rebuilds the stack (`resumeInside`, as far as the saved steps still fit).
- **Optional means optional**: a skipped detour blocks nothing; on the path it is done with a thin outline (`skipped`
  marks) and counts for "ukończono X z Y"; "Co dalej" lists the unfinished optional detours first (opened without the lock,
  like from the overview), then the successors. A required detour passed by without its story keeps the end from counting
  ("Do końca brakuje zagłębienia: …").
- **Path**: one node of kind `detour` (a small arrow down into a hexagon and back; legend "zagłębienie w inną opowieść",
  "pominięte zagłębienie"), named after its story; the popover shows its story and work, with "Otwórz".
- **Direct start**: a deeper story whose unit requires another story's unit (`prerequisite: up`) says "Najpierw: „Etap 1”"
  when opened directly before that story is done (`storyLock.ts` `directStartLock(lib, positions, flow)` → names or `null`);
  entering it as a detour is always allowed. It stays its own field on the landscape.
- **Import / editor**: the target must exist (in the base or the document) — otherwise a warning; a detour into itself or a
  cycle A → B → A (also through subflows) is blocked with both names; a chain deeper than 3 warns. The path check treats
  `done` and `skip` as normal exits. The editor picks the story from a list and shows the same problems.
- **Tests**: `scripts/app-detour-check.mjs` (39); LocalDB `scratchpad/p13-detour/setup.mjs` (fresh refs per run — places
  survive re-import by ref) + `browser.mjs` (17).

### Regions within regions (2026-11-04, Prompt 11)

- **The world** (`regions.ts`): regions are built from the prerequisite connections, never from chapters. Topics (view
  entries with cards, never questions; edges through entries without cards — `levelMap.ts` topicGraphOf) are grouped
  bottom-up into groups of about 5–12 that keep most edges inside, merging only while the group graph stays acyclic
  (cycles of topics stay together), level by level until 7–20 remain on top. Names: a section/chapter of the base when
  most topics share it, else "Rund um / Wokół: <central topic>". Computed once per base in the landscape worker;
  structure only, the same for every learner. A view with `nest` uses the owner's nodes instead (`nestAsRegions`);
  topics next to sub-nodes go into "Weiteres in …", so no map mixes topics and regions.
- **Owner edits** (`view.landscape.regions`): a rename keeps the region's topics, so the name finds its region again
  after a recomputation (best overlap ≥ 50 %); a moved topic is applied by `buildRegions` when it keeps every level acyclic.
- **Two numbers** (`landscapeWords.ts`): Stufen = longest chain of missing topics up to here, this one included (= the
  height); Themen = topics still to learn up to here, this one included (= the length of the step list). Panel "6 Stufen
  · 10 Themen", list "10 Themen bis zum Ziel", the goal's badge = Themen. "Teile" is gone; a section entry offers "N Themen
  in diesem Abschnitt" (its own topics as a path).
- **Around the map** (`LandscapeView.tsx`): breadcrumb, "Zu mir", "Ganze Karte", one sentence "Als Nächstes: X (bereit) ·
  N Karten zu wiederholen" with two buttons, the tally "k von n Gebieten erobert", a region panel (needs before, opens
  next, due cards), a topic panel (state, numbers, one main button, "Weg zeigen", step list, "Was danach kommt",
  "Fragen in diesem Thema" apart from the route, the owner's "In ein anderes Gebiet"). "Weg zeigen" draws one line in
  the list's order (more than 8 topics: the next 5 and the goal, the rest outlined, "+N weitere") and shows the same
  topics as a path next to the map (a topic with its own story: the story's path).
- **For AI**: `landscapeExport.ts` exports the region tree (levels, regions with name, parent, level, topic count, place)
  and each topic's place on its region's map; the MCP text says so.

### Story progress survives a reload (2026-11-04, Prompt 13, Part A)

- **The cause**: the service keeps only the newest batch of kind `position` per holder, base and area (`Cogita.cs`
  `Latest`), but the browser sent one batch per story with ONE place — starting the next story deleted the place of the
  previous one (also a finished one); after a reload only the last story was known. On top: 400 batches a day (each step
  was one), a player that rendered before the learner was loaded and then saved the start over the real place, and a
  resumed run that started with no visited steps.
- **Now** (`learn.ts`): every place is kept in this browser at once (localStorage `cg-pos:<base>:<holder>`, survives
  reload and tab close) and goes out as ONE batch with ALL places of the base (kind `position`, sealed like answers), after
  fetching what other devices sent: at most once a minute, at once when a story ends or a goal is reached, and when the
  tab is hidden. `mergePosition`: the newer place says where the learner stands; "ukończony", goals and finished roads
  only grow — only an explicit "Zapomnij postęp" (`reset`) removes them. Places carry the flow's lasting ref
  (`positionFor`): a story imported again under a new id finds its place. `startRun` restores the visited steps; a step
  that no longer exists resumes at the first step not yet visited. The player restores the place when the learner
  arrives late and never writes a place on mere opening. The daily limit is 2000.

### Motion and rewards: the landscape plays back, answers react, badges and levels (2026-11-05, Prompt 17)

#### The motion rules (MOTION-ORDER, 2026-12-24)

These rules hold for every movement in the whole app, not only in Cogita. A new movement uses a rule M1 to M9 (controls,
`ui/moves.css`) or W1 to W12 (the world's renderer; W10 is a page layer over the map; W11 and W12 belong to boards, `pages/motion/scene/scheme/engine.ts`; W13 to the towns of Orbis). If none fits, there is no movement, or the owner is asked first.
`npm run app:style` counts what goes against them (`transition` of all, `ease-in`, size or place moved, times outside
`ui/moves.css`); the places from before stand in its baseline and may only fall. The order itself:
`documentation/world-map/MOTION-ORDER.md`. The text after these rules (Prompt 17) describes the landscape's playback.

#### 1. Seven rules for every movement

1. **One reason.** A movement shows where something comes from, where it goes, what changed, or that something is running. If it shows none of these, there is no movement.
2. **It starts at once.** On the first frame after the tap. No delays, except the ones written below.
3. **It never blocks.** Every tap works during a movement. A new movement starts from the present position.
4. **One thing moves at a time.** Never two things that want attention. If several things change, they follow the order in section 4.
5. **Only `opacity`, `scale`, `translate` and `clip-path`.** Never `width`, `height`, `top`, `left`, `margin` or `box-shadow`. Never `transition: all`.
6. **Never `ease-in`, never bouncing, never a loop,** except for the two loops named below (M6 without a number, W8).
7. **The choice "Animacje" always applies** (`data-motion` from `ui/motion.ts`). *Reduced:* only fading, nothing moves. *Off:* the final state at once.

**Nothing moves:** while typing, while scrolling, with keyboard navigation, when a page is first shown, on the answers of a question, and on anything that is only touched by the mouse pointer.

#### 2. The values

They stand in `ui/moves.css`, loaded once for the whole app (last in `ui/ui.css`). These are the only times and curves for controls; `bn-rise`, `rg-rise` and `rg-hint-in` are gone.

```css
:root {
  --mo-press: 120ms;  --mo-change: 180ms;  --mo-open: 220ms;  --mo-close: 140ms;
  --mo-out: cubic-bezier(0.23, 1, 0.32, 1);      /* something appears or answers a tap */
  --mo-move: cubic-bezier(0.65, 0, 0.35, 1);     /* something travels from one place to another */
  --mo-from: 0.94;                                /* size a box starts from */
  --mo-give: 0.98;                                /* how far a button gives way */
}
:root[data-motion='reduced'] { --mo-from: 1; --mo-give: 1; }
:root[data-motion='off'] { --mo-press: 0ms; --mo-change: 0ms; --mo-open: 0ms; --mo-close: 0ms; --mo-from: 1; --mo-give: 1; }

/* M1 press */
.mo-press { transition: scale var(--mo-press) var(--mo-out); }
.mo-press:active:not(:disabled) { scale: var(--mo-give); }

/* M2 box above a thing: the outer element is placed by placeAbove, only the inner one (.mo-above) moves.
   Never both on one element: `scale` would also scale the `transform` of the placement, and the box would slide. */
.mo-above { transform-origin: 50% calc(100% + 16px); animation: mo-in var(--mo-open) var(--mo-out); }
.mo-above.is-leaving { animation: mo-out var(--mo-close) var(--mo-out) forwards; pointer-events: none; }
/* M3 menu: --mo-x / --mo-y = middle of its button, measured in the menu */
.mo-menu { transform-origin: var(--mo-x, 50%) var(--mo-y, 0); animation: mo-in var(--mo-change) var(--mo-out); }
@keyframes mo-in { from { opacity: 0; scale: var(--mo-from); } }
@keyframes mo-out { to { opacity: 0; scale: calc((1 + var(--mo-from)) / 2); } }

/* M4 marker: one layer as large as the bar, cut to the chosen option */
.mo-bar { position: relative; isolation: isolate; }
.mo-marker { position: absolute; inset: 0; z-index: -1; pointer-events: none;
  clip-path: inset(var(--t) var(--r) var(--b) var(--l) round 999px); }
.mo-marker.is-ready { transition: clip-path var(--mo-change) var(--mo-move); }
:root[data-motion='reduced'] .mo-marker.is-ready { transition: none; }

/* M5 switch */
.mo-knob { transform-origin: left; transition: translate var(--mo-change) var(--mo-move), scale var(--mo-press) var(--mo-out); }
[aria-checked='true'] > .mo-knob { translate: 18px 0; transform-origin: right; }
:root[data-motion='full'] [role='switch']:active > .mo-knob { scale: 1.18 1; }
:root[data-motion='reduced'] .mo-knob { transition: none; }

/* M6 progress in the button: --p = 0…1, a real number */
.mo-fill { position: absolute; inset: 0; transform-origin: left; scale: var(--p, 0) 1; transition: scale 240ms linear; }
.mo-fill.is-open { scale: 1 1; transition: none; animation: mo-breathe 1600ms ease-in-out infinite; }
@keyframes mo-breathe { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.6; } }
:root[data-motion='off'] .mo-fill { transition: none; animation: none; }

/* M7 placeholder and content lie in the same grid cell */
.mo-swap { display: grid; }
.mo-swap > * { grid-area: 1 / 1; }
.mo-swap > .is-real { animation: mo-fade var(--mo-change) var(--mo-out); }
.mo-swap > .is-gone { opacity: 0; transition: opacity var(--mo-change) var(--mo-out); pointer-events: none; }
@keyframes mo-fade { from { opacity: 0; } }

/* M8 search field grows out of its symbol at the right edge */
.mo-search { clip-path: inset(0 0 0 0 round 999px); transition: clip-path var(--mo-open) var(--mo-out), visibility 0s; }
.mo-search.is-shut { clip-path: inset(0 0 0 calc(100% - 44px) round 999px); visibility: hidden; transition: clip-path var(--mo-close) var(--mo-out), visibility 0s var(--mo-close); }
:root[data-motion='reduced'] .mo-search, :root[data-motion='reduced'] .mo-search.is-shut { transition: none; }

/* M9 next question */
.mo-next { animation: mo-next var(--mo-change) var(--mo-out); }
@keyframes mo-next { from { opacity: 0; translate: 0 6px; } }
:root[data-motion='reduced'] .mo-next { animation-name: mo-fade; }
/* M9, 2026-12-25 (owner): the old card leaves, the card grows when the answer is revealed (worldmap/play/QuestionScreen.tsx) */
.mo-gone { animation: mo-gone var(--mo-close) var(--mo-out) forwards; pointer-events: none; }
@keyframes mo-gone { to { opacity: 0; translate: 0 -6px; } }
.mo-grow { animation: mo-grow var(--mo-change) var(--mo-out); }
@keyframes mo-grow { from { clip-path: inset(-2rem -2rem var(--mo-cut, 0px) -2rem); } to { clip-path: inset(-2rem -2rem 0px -2rem); } }
.mo-settle { animation: mo-settle var(--mo-change) var(--mo-out); }
@keyframes mo-settle { from { translate: 0 var(--mo-shift, 0px); } }
:root[data-motion='reduced'] .mo-gone { animation-name: mo-fade-out; }
:root[data-motion='reduced'] .mo-grow, :root[data-motion='off'] .mo-grow, :root[data-motion='off'] .mo-gone,
:root[data-motion='reduced'] .mo-settle, :root[data-motion='off'] .mo-settle { animation: none; }
```

#### 3. The rules for controls

| Rule | When | What moves | Values | Where |
|---|---|---|---|---|
| **M1 Press** | a button is pressed | it gives way and comes back | to 0.98, 120 ms | `.wk-btn`, `.wk-link-btn` with a surface, round buttons, tool tiles. Not on towers, people, answers |
| **M2 Box** | a thing is tapped | its box grows out of the tip of its pointer | 0.94 to 1 and fading in, 220 ms. Closing: 0.97 and fading out, 140 ms | everything placed by `ui/above.ts`: map and laboratory |
| **M3 Menu** | a menu, "?" or the travel book opens | it grows out of the button that opened it | 0.94 to 1, 180 ms | `PopMenu` in `chat/ChatKit`, help, travel book |
| **M4 Marker** | one of a few options is chosen | the marker glides to the new option | 180 ms | `ui/Segment.tsx`, `.cg-subtabs`, `.wk-tab` |
| **M5 Switch** | something is turned on or off | the knob slides, and stretches while pressed | 18 px in 180 ms, stretch 1.18 | new shared `ui/Switch.tsx`: sound, map layers, full screen, films on the device |
| **M6 Progress** | an action takes longer than 300 ms | the button fills from left to right | 240 ms from value to value | new shared `ui/WorkButton.tsx`: `WorldOnDevice.tsx`, opening a world, story or laboratory, import, saving in the Cogita editors |
| **M7 Placeholder** | content needs longer than 200 ms | the real content fades in over a placeholder of the same shape | 180 ms | `ui/Loading.tsx` gets shapes: question, story page, list, picture card, laboratory |
| **M8 Search** | the magnifying glass is tapped | the field grows out of the symbol to the left | 220 ms, closing 140 ms | only in the head of the travel book |
| **M9 Next question** | the next question comes | the new one fades in and rises 6 px, the old one is gone at once. 2026-12-25 (owner), the question screen of a challenge or a talk: the old card leaves where it stood (a still copy fades out rising 6 px) while the new one comes in; when the answer is revealed the card grows (what was added is uncovered downwards, clip-path); a centred screen moved by it settles from where it stood (translate) | 180 ms; leaving 140 ms; growing 180 ms | challenge, people, review, laboratory questions |

**What must be exact:**

- **M2:** the placement and the movement need **two elements**. `placeAbove` writes `transform` on the outer one. Surface, pointer and movement belong to an inner one, so move the surface and `::after` from `.wk-above` to it. On one single element `scale` also scales the placement, and the box slides sideways (measured: up to 9 px). `placeAbove` keeps measuring the outer element, whose size never changes.
- **M2:** from one thing to the next: the old box is gone at once, only the new one grows. Never two boxes. A tap on a button works from the first frame.
- **M3:** windows in the middle of the screen (`Modal`) only fade in. They do not grow out of anything.
- **M4:** the marker is one layer behind the words, as large as the whole bar, and `clip-path` cuts out the chosen place. So nothing gets distorted. For `.wk-tab` cut out only the 2 px at the bottom. First showing, new language and changed size: put it in place without a movement. Several lines and sideways scrolling bars must work.
- **M6:** four states: *ready, running, done, failed*. The button never changes its size: reserve the width of its longest word. *Running* shows the real number ("4 z 12"). **Without a number, never invent one:** use the calm loop `is-open`. Once visible, it stays for at least 400 ms. *Done* shows a tick for 900 ms, then the button gets its next meaning. *Failed* says it in words, and a tap tries again. While running, more taps do nothing, and the state is read aloud (`aria-busy`, `aria-live`).
- **M7:** if it is shown, it stays for at least 300 ms. Placeholder and content lie in the same grid cell and have the same height. Nothing below may shift by a single pixel. The loading panel of the world stays as it is.
- **M8:** the cursor is in the field in the same tap, otherwise the keyboard does not open on the phone. It finds regions, towers, stories and laboratories by name, also without Polish diacritics. At most eight results. A tap goes there and opens the box.
- **M9:** after an answer only the colour of the chosen option changes (120 ms). Nothing changes its place. 2026-12-25 (owner: "also think about the growing of the card"): what the answer adds below the options (verdict, right answer, explanation) is uncovered downwards (`.mo-grow`), never by animating a height. The leaving card is a still, inert copy over the new one (`.mo-gone`), so the new one can be answered at once. A question screen centred in its place that a size change moves settles from where it stood (`.mo-settle`, translate only).

#### 4. The rules for the world

These run in the renderer (`map3d/m3Anim.ts`), not in CSS. The simple 2D picture shows the same with fading.

| Rule | When | What moves | Values |
|---|---|---|---|
| **W1 Camera** | one goes to a thing | it glides there, slow at the beginning and the end | 700 ms nearby, at most 900 ms. A touch stops it exactly where it is |
| **W2 Guardians gather** | a challenge begins; since 2026-12-26 also: a tower not won, or a centre, is chosen on the map (never by a zoom) | they step down and walk to the centre (to the chosen thing); since 2026-12-27 (owner) whoever has arrived there builds his part of the wall round it; the choice over, his part falls first, then the same way back, up at the end | 400 ms down, then at most 1.7 s walking, each 120 ms after the one before. Everything together at most 3.3 s. His part of the wall 1.6 s, its fall 0.6 s |
| **W3 Knowledge spreads** | a right answer contains easier knowledge | light runs along the paths to the other towers | 1000 ms for every path, no matter how long |
| **W4 A dot turns green** (the owner's change, 2026-12-25: "from the question that was answered, the color green or red … is going to the Guardian, and the dot is changing the color"; until then a light grew to 2.4 times and faded) | a question is settled | first the spark: a small dot in the answer's colour flies from the chosen answer (else the verdict) to the asker's dot, in a small arc; then that dot turns from light red to light green, grows to 1.4 times and settles. Dots that W3 reaches at other guardians turn the same way, without a spark | the spark 350 ms (`--mo-move`, 12 px growing to the dot's size), the turn 600 ms (`--mo-out`). Reduced: no spark, the colour only; off: at once |
| **W5 A guardian gets stronger** (the owner's change, 2026-12-25) | a wrong answer | the spark (light red; between red and green for a partly right answer) flies to where his new dot will stand; a new light red dot grows into his row from 0.6 times and fades in, the others glide to their places; he grows | the spark 350 ms; 13 % per mistake, at most 160 %, in 600 ms. Reduced: no spark, fades |
| **W6 A tower is won** | the last light is out | guardian, tower, land, flowers | guardian bows and fades 800 ms. After 200 ms the tower sinks for 900 ms and the land changes colour with it. Then the flowers come up in 600 ms |
| **W7 Lock becomes speech bubble** | the person is content | the lock fades, the bubble grows | 120 ms, then 0.6 to 1 in 220 ms |
| **W8 Next step** | always, at one thing only: the running way's next step or the step picked in its strip: a tower is a ring at its foot, a path is the path itself, along its whole line (2026-12-27, the owner: "when I select the path itself should be shown"; until then a path blinked at its tower); a path chosen on the map the same; else the house. The ways on the grass stay as they are | it blinks red (2026-12-25, the owner: "should be more clear … for example, a blinking red"; until then a soft light breathed, 50 % to 100 % in 2.4 s) | 60 % to 100 % and back in 1.2 s, only the red core (so red leads in every phase; the owner, later that day: "I'm not sure whether the red blinking … is implemented"). A small page element with CSS above the map (a red line with a dark edge and a thin white halo that stay, written by the picture after each drawn frame), so that the map itself stands still. Reduced and off: steady red |
| **W9 The centre fills up** | a tower is won | the water in the basin of the region rises to the share of won towers | 800 ms, once, after W6. No waves |
| **W10 Something is finished** (the owner's change, 2026-12-26: "a small firework … to show the victory") | a tower is conquered or a part of the way is done, and the map is seen again | twelve small dots fly apart once from where the thing stands on the map and fade (`ui/Burst.tsx`, `.mo-burst`; on the map `worldmap/Firework.tsx`). Also in a laboratory, around the ✓ of a finished task (`worksheet/bench/DoneRise.tsx`) | 700 ms, once per thing, never over the arena or a running part. Reduced, off: none |
| **W11 A thing travels** (boards, 2026-12-28) | a board opens out of another, closes, or changes its form | what is the same on both sides moves from its small place to its large one and grows, word by word where its lines break differently; the rest leaves first and moves as one, nearer or farther; the new comes last and never over a word that travels; lines stay attached | 1500 ms; can be interrupted, goes on from where it is. Reduced: 240 ms fading. Off: at once |
| **W12 A form moves** (boards, 2026-12-28) | one of its things is spoken of for the first time | what the form says in `templates.json` (`movement`, `scheme/moves.ts`): a connection grows, partners light up together, the usual is struck out, a point slides to its place, a layer rises … Only this thing and its connection; everything comes to rest where it stood. Where a board is built up ("A board that is built up", 2027-01-02) the thing comes with this movement: it fades in at its place (420 ms), several one group after another in reading order, at least 350 ms apart; what is hidden fades out (320 ms). Nothing comes while the picture still travels. Later mentions only underline it | once, 400 to 1500 ms, never longer than the passage, no loop, no bouncing. Reduced, off: it is only marked |
| **W13 A resident goes to what he needs** (Orbis as a town, 2027-01-02, the owner: "the persons are going to their dependencies, but only to the dependencies that are also bolded") | somebody lives in a won house, its tower needs others, and some of those stand too | the resident walks along the lanes from his door to the doors of those houses, one after the other, and home; nowhere else. Who has nowhere to go is not seen. A cart drives between two markets whose quarters need each other (`orbis/ui/town/life.ts`) | at walking pace, only when one is near enough to see it; where somebody is depends on the clock alone. Reduced, off: everybody stands |

**The way goes on by itself** (owner, 2026-12-26). When a step of a running way ends, the map shows what was done with W10 (1.7 s, a tower 2.8 s), then where it goes (the next step is picked in the strip and on the map, 1.8 s), and then the step starts. "Go to the step" starts it at once; "Stay on the map" or any other touch, key or wheel stops it for this time. A step left in the middle never goes on by itself. Paths open as stories; conquests and repetitions open in the arena, without an end page in between (`WorldLandscape`, `NextView` `leg`).

**The order after a right answer:** W1, the spark and W4 at the guardian who asked, W3, W4 at the others, W6 for all who fall at the same time, W9, next question (M9). Without W3 and W6 this takes at most 1.5 s (spark 350 + W4 600 + the next asker 550 ms), with everything at most 5 s (4.15 s). **One tap anywhere jumps to the final state and to the next question.**

**The world rests.** When nothing happens, no frame is drawn. People who walk, and the movements above, are the only exceptions. When the question fills the screen, the map does not draw at all.

**Weak devices:** if a movement stays below 30 frames per second, shorten the order: leave out W3, the flowers and W9. Never slow down the answer.

**Repeating, by place** (2026-12-27, the owner: "all of the questions should be repeated"). At a tower, its due questions; at a region's centre, the due questions of ALL its towers: the number on the button is the sum of its
towers' numbers, and the round asks exactly these. Only the house takes a part of the whole world: at most 60 questions of at most 24 towers (`REPEAT_QUESTIONS`, `REPEAT_GUARDIANS`, `model/challenge.ts`). No daily limit in a region.

**A person whose story is closed** has two buttons: "Learn everything you need for it" (highlighted: the towers still missing, one after the other) and "Answer n questions to open it". Whatever else a box can do stands behind ⋯ at its top, in every box alike.

**The start names the aim only.** Under Learn, Listen and Repeat stands what one learns for, never the steps towards it; these are in the strip once the way runs.

**Paths side by side are one path** (`regions/rgTrails.ts`, `TRAIL`): two paths nearer than 46 units of the map (leaving again only beyond 64) in nearly the same direction (38°) for at least 110 px are drawn as one strand; the change from one to
the other is slanted. No strand runs through a tower.

#### 5. What stays out

- **Hold to confirm:** holding has no meaning in this world. Dangerous things have a clear question (`ui/dialogs.tsx`).
- **Buttons that pull the pointer, and cards that tilt:** they exist only for the mouse, or make the map restless.
- **Hearts, confetti, counters that run up, shaking, flashing.** The one exception is W10, the owner's own wish.

#### The landscape plays back (Prompt 17)

Motion explains a real change and nothing else. Each part lasts 300–800 ms; a whole playback is usually under 3 s
(about 4 s when a region is conquered). Nothing blocks input: any click, key or wheel anywhere skips the rest and the
final state stands at once. Several changes play as one ordered sequence: at most 4 single "+N", the rest as one sum.

- **Animacje** (`ui/motion.ts`, `ui/MotionChoice.tsx`): jak w systemie (prefers-reduced-motion) / pełne / ograniczone /
  wyłączone, per device (`rc-motion` in this browser), set as `data-motion` on `<html>`. Ograniczone = fades only;
  wyłączone = instant. No sound anywhere. The choice is on Powiadomienia → Na tym urządzeniu and in the landscape's home
  window (Ustawienia).
- **The last-shown state** (`landscapeShown.ts`): per learner, base and view, in this browser (`cg-ls-shown:<base>:<view>:
  <holder>`, at most 16 kept, the oldest go). Per topic one packed number — band, due, ring share in percent, height —
  under a 32-bit hash of the topic id (5 000 topics ≈ 70 KB), plus the time it was shown and where the pieces stood.
  Written every time the map shows an exact state. The diff, topic by topic: learned (now in the valley, before not),
  review done (land both times, due before, not now), newly learnable (mountain → ring), lowered, otherwise changed,
  new on the map. Newly conquered regions are computed from the diff (only the topmost of them). Points since then come
  from the reward events after the stored time (`pointsSince`), per field through the card's topic.
- **The playback** (`worldPlay.ts` timing, `WorldMap.tsx` drawing): camera glides to fit the changes (tilt and
  rotation kept; not closer than names-in-tiles, not further than the whole map; it stays there) → learned columns sink
  (ease-out 600 ms), their colour fills and the ring fills clockwise; neighbours that got lower sink in a wave just after
  (+60 ms per hex, at most 0.3 s); a done review closes its ring, the amber dot fades and the tile pulses once in its
  region colour (in Do powtórki it turns grey with that pulse) → the orange-red land outline draws itself along the new
  border, the old border fades; newly learnable topics draw their light-yellow outline and a shimmer runs over the top →
  the goal piece walks on, pieces on now-known topics fade → "+N" rises from each field and flies to the points counter
  in the landscape head, which holds those points back and counts up as they arrive → a conquered region raises its flag
  at the label, glows once, and "Obszar zdobyty: … · +N pkt" appears.
- **5 000 topics stay smooth**: with many topics the camera glides over one picture of the old state (the projection is
  linear, so a zoom and pan is an exact image transform; names and pieces step back meanwhile); once it stands, the
  current state is one still picture and each frame redraws only the area that changes (a grid of tiles around the
  changed columns, their neighbours and a small conquered region), there everything touching it from back to front. A
  big conquered region glows at its border only. A first visit of more than 1 500 topics fades in instead of rising.
  The points counter reads a small store, so arriving points repaint only the counter. Measured on the 5 000-topic test
  base after learning one topic: 8.7 ms per frame while the camera glides, 8.6 ms afterwards (p90 17 ms); with changes
  spread over the whole map about 35 ms.
- **Kinds**: `return` (the map shows again: after a run, after a reload) plays all of it; `live` (the map stayed visible,
  e.g. a review module next to it) plays the columns, rings and outlines without camera and without flying points;
  `first` (nothing stored) only lets all columns rise from the ground (0.75 s, a wave from the house outwards).
  Ograniczone: the old picture (old camera, old state) fades into the new one in 0.5 s. Wyłączone: the new state at once.
- **Pokaż zmiany** stands over the map for 60 s after a return playback; it replays the same change.
- **Answers** (`CardFace.tsx`, `cogita.css`): right — green flash (600 ms) and the ✓ draws itself, "+N" floats from the
  button to the counter; wrong — red flash and a small shake (300 ms), then the right option glows softly, no points;
  partly right — option states one after another, then the share counts up. A card that becomes utrwalona (the rewards'
  rule: next review at least `known.days` away) shows a star burst "Utrwalone" (`knownNow.ts`). "N z rzędu" stands by the
  progress from 3 on, glowing at 5, 10 and 20. The end of a run is a summary card (`SessionSummary.tsx`): cards, right,
  points (counting up), topics learned, reviews done, daily goal, and "Wróć do mapy" when the run came from the landscape
  (which then plays back).
- **Toasts** (`RewardToasts.tsx`): at the edge (top right; at the bottom on phones), never over the question, one at a
  time, 3.6 s (a level 2.6 s), Esc or a tap closes; three or more badges at once merge ("+3 odznaki"). Only bonuses are
  toasted (daily goal "+50", streak day, badge, level) — never points per answer. A badge tapped opens "Odznaki i
  poziomy". Every toasted kind is also in "Ostatnie nagrody". Shown once per event (stable ids).
- **Odznaki i poziomy** (`BadgesPage.tsx`): Moje postępy → Nagrody → Odznaki (`…/nagrody/odznaki`), from the points panel, a
  badge or the level chip; on a page or a link it opens under the board. *Since 2026-11-05 (Odznaki), compact:* summary
  chips; the levels as one row of medals (the current one with a crown), a bar and the points to the next title, the full
  list on „Wszystkie poziomy"; the badge categories as tiles (medal in the highest material reached, five pips, the
  material's name, a bar to the next step; the category closest to its next step marked „najbliżej"); a tap opens the
  category's steps (one row; on phones a list under the tile), each with threshold, date or what is left; one category
  open at a time; „Historia nagród" folded, filterable by day. A teacher sees the same page read-only per learner
  (Postępy).
- **Map badges** (exploration, the category Mapa): steps by the share of the map known (10/25/50/75/100 %). The landscape
  measures them (`mapMeasures.ts`, this browser) and stores the date a step was reached in the learner's values
  (`~award.<id>`, the earliest wins), so it stands on every device and for the teacher. The measures `regions` and
  `clean` stay available for owner-defined badges.
- **Embedded Widok** (page module `view`): no mode tabs and no search unless the owner sets `switch: tak`
  („Przełączanie i szukanie"); `u`/`q` of an old address are ignored then. The landscape's own controls stay.
- Checks: `app-playback-check.mjs` (pack/diff/conquests/points/timing/wave/storage/5 000 topics/words),
  `app-rewards-check.mjs` (badges and levels).

### The way to a chosen topic, in steps (2026-11-05)

Dots show how to get to a topic: they appear on what can be learned now and jump, one step at a time, up to the chosen
topic (`worldWay.ts` plans it, `WorldMap.tsx` draws it on its own canvas over the map).

- **The way**: the chosen topic and every topic still to learn before it — also behind known topics (what is missing
  before a known topic is still missing, as the column heights count it). A jump goes from a topic to every topic on the
  way that needs it, directly or through known ones; topics that need each other (a cycle) are one step, nothing jumps
  between them and each of them sends its dot on.
- **The steps**: 0 = learnable now (the dots appear there); otherwise one more than the latest step before it — the
  longest chain of what is missing, i.e. the column's level above the learnable ring, so every jump climbs one level. A
  topic that needs several gets all their dots IN THE SAME STEP (it is due only when the last of them is learned); a dot
  ready earlier hops on the spot in time with the others until then. A dot splits where a topic opens several on the
  way; where dots meet, a ring; at the goal the dot grows and two rings spread.
- **Timing**: the dots appear (0.42 s), then one jump per step (280–600 ms each, all steps together at most about 4.8 s),
  the goal lights up (0.7 s), the dots fade; the way stays drawn as dashed arcs (when near enough — it replaces the old
  route line). It plays once when a topic is chosen (the camera stays where it is); „Pokaż drogę · N kroków" at the
  lower left of the map (top left on phones, where the topic sheet covers the bottom) plays it again — first the camera
  glides out (never in) if part of the way is outside the picture; a click while it plays skips the rest. While it plays
  the region names step back; the step stands on the button („Krok 2 z 6").
- **Motion**: ograniczone — per step the dots of the topics reached fade in, nothing jumps; wyłączone — only the dashed
  way and „Droga: N kroków".
- The goal (no topic chosen) shows its way drawn, not played. The chosen topic's own "needs" links show only what is
  already known (the rest is the way). Legend: „droga do wybranego tematu".
- 5 000 topics: the map is not redrawn while the dots jump (about 0.1 ms per frame for the dots).
- Check: `app-way-check.mjs` (same-step arrival, waiting, split and meet, through known topics, cycles, no way,
  timing, a 5 000-topic random graph, words). Test hooks on the map: `data-wm-way` (target:steps:jumps),
  `data-wm-way-playing`, `-beat`, `-plays`, `-ms`, `-hops`, `-tiles`.

### Stories ↔ questions (2026-11-05, Prompt 23)

- **Slides after an answer (A1)**: the leading story slides of a question's `explain` come first under the answer — also
  inside stories — drawn like the player draws them (`SlideView.tsx`: title, text, quotations with `> — Autor`, formulas,
  footnotes), folded; the topic follows. A show step without its own `title` shows the slide's label (A7a). A blank line
  inside one paragraph block starts a new paragraph, a single newline is a line break (A7b). The position lives in the
  learner's progress per flow; after an import that changes step ids, unknown visited ids drop, the player resumes at the
  first unvisited step, „ukończona", goals and finished roads stay (A7c).
- **„Zobacz w opowieści" (A2)**: the story that shows the slide (`slideLinks.ts`: a started one first, else the deep story
  over the overview), opened at that step in a read-only preview „Podgląd" (`StoryPreview.tsx`: the player without a
  learner and without the lock — nothing is stored), with the ladder breadcrumb of its detours; „Wróć" returns.
- **„Pytania do tego slajdu (N)" (A3)**: in the player's ⋯ menu, in the slide's entry view and under an opened slide;
  „Ćwicz" asks exactly those cards (known ones skipped).
- **„Opowieści | Pytania" (A4/A5)**: a story landscape has a second tab — one field per set of leading slides (label: the
  slide titles), regions = the stories by their ladder, computed, nothing stored (`QuestionLandscape.tsx`); a question
  whose `explain` names a story unit stands in the field „Cała opowieść". Choosing a story selects its group and back.
  The topic view „Pytania — krajobraz" stays separate: it partitions the same questions by learning topic.
- **Import lint (A6)** for kinds with blocks (`slideLint.ts`): the old label „Cytat (…):", a hand-written „Przypisy" list,
  „kliknij dalej", a quotation without `> —`, a citation `[@…]` in a question prompt.
- **Detours as branches (B, A8)**: on every story path (`pathLayout.ts` `withBranches`, `PathMap.tsx`) a detour leaves the
  straight main line as a short arm to one larger hexagon with the inner story's name and its questions („12 pytań · 5
  umiesz"), and rejoins at the next step; sides alternate, two after one slide fan out. States: not entered (pale,
  dashed), skipped (thin), in progress (half filled, „3/8"), finished (filled, check — wherever it was finished). A tap
  opens the same card as the player's detour step (`DetourCard.tsx`, now with the unit's „streszczenie"); „Rozwiń" shows
  the inner story's own detours as branches of the branch. Inside a detour the side panel shows the calling story with
  TERAZ on the branch and „tu wrócisz" on the main line. „Co dalej" says where a detour branches („po slajdzie 2").
  „Co dalej" itself is a row of hexagons above the end like the path's nodes, in their own colour (violet), the name
  under each; what waits there and the button are in the window on tap.
  Phone: shorter arms, names cut with „…", full on tap, no sideways scrolling.
- **Self-check (C)**: revision modes documented (temporal, levels, once, random); `"pick": "sample", "perTopic": N` and
  a graph step `sample`; questions may carry `"core": true` (badge „kluczowe", first in the topic panel) and the condition
  `{"type": "knowness", "rel": "core", …}`; a once run ends with a summary per topic („umiesz" / „luka", links to the topic,
  its slide and „Uzupełnij luki"); „Sprawdź, co wiesz" next to the map modes and the mode „Luki (N)"; a story whose
  questions are all known counts as passed (computed, never stored).
- **Explanation paths (D)**: a `drawing` in a show step (or a drawing field) beside the slide text; interactive questions
  with `"check": "submit"` and `"goals"` in order; import warnings when a drawing's solution misses its goal or names are
  unknown; the flow step `{"type": "review", "of": "story", "threshold": 0.9}` (exits `passed` / `notyet`) replaces the
  hand-built review; `fmtpi`; `$…$` in control labels; block `details` (`::: details …`); MCP `search_entries` with
  `includeData` and lasting names (`ref`, `names`) in entries, hits and links; `"landscape": {"nest": "gehoert"}` with
  stories as nodes.
- **One place (E)**: the chosen story stays chosen between „Opowieści" and „Pytania"; a question group of a detour story
  offers „Pokaż na ścieżce: <overview>" — the overview's path opens with the branch highlighted (also when the chosen map
  field is that story).
- Checks: `app-branches-check.mjs`, `app-slide-links-check.mjs`, `app-selfcheck-check.mjs`, `app-review-step-check.mjs`,
  `app-drawing-check.mjs`.

### One hexagon, several inner routes (2026-11-06)

One tile of the landscape = one flow with `unit`. Inside it the learner chooses (`choice`) between routes; each route is
its own flow called by a `subflow` step, **without `unit`**, ending with `return`. The routes meet again at the shared
checkpoint (question steps of the parent), the shared `review` and one `end`. Any one route is enough; the others stay
optional. Module `cogita/mountain.ts`, check `scripts/app-mountain-check.mjs`.

```
parent (unit @x/prawa):  wstep ─ wybor ─┬─ subflow @x/seg/fakty  ─┐
                                        └─ subflow @x/seg/halley ─┴─ punkt ─ k1 ─ k2 ─ przeglad (review) ─ koniec
segment (no unit):       slide ─ slide ─ return
```

- **Required questions** = question steps of the parent that lie on every route (a `choice` counts only if all its
  options lead there; any other step if one of its exits does). They alone count for „all known" (`flowQuestionsKnown`)
  and for `review` with `"of": "story"` (`reviewCards`) — the same cards whatever the route. A flow without `choice`:
  all its questions, as before. Questions inside a segment are practice only.
- **Completion**: `storyStage` is unchanged (`passed` also when all required questions are known — the tile sinks);
  `storyCompleted(flow, facts)` says whether the story was really walked to the end with its goals (the review).
- **Import / editor warnings** (never blocking; `mountainProblems`, in `json.ts` `flowIssues` and `FlowEditor`):
  segment missing, segment with own `unit` (would be a second tile), segment containing `end` (measured: the player
  still returns, but `return` is the contract), question in a segment, question on only some routes, review on only some
  routes or without required questions, no shared assessment, a route that never ends, a route that does not prepare a
  required question (it shows neither the question's `about` nor one of its `explain` slides — in the parent or in a
  called segment). `core: true` is a field of questions only (a key question of its topic) and is not used here.
- **Counting**: once one road of a `choice` is walked, the others no longer count — during the run too (before: „4 z 7"
  on the way, „6 z 6" at the end); the landscape line excludes them as well; inside a segment of a hexagon the header
  counts the hexagon („2 z 6"), not the segment. Choice options already showed the segment's own work („3 slajdy").
- **Revisit**: after the summit „Od początku" → the other option plays it; the hexagon stays passed, known questions are
  skipped. Untaken roads are drawn as „droga niewybrana" and are not clickable in the path map.

### Links between knowledge bases (2026-11-05, Prompt 24)

Another knowledge base („świat") can be **offered**: Physics at Newton's laws offers History's „Glorious Revolution"; since
2026-12-26 it can also be **required** (COGITA-WORLDS.md). One reference form everywhere (`cogita/worlds.ts`):

```json
"@@historia:@historia/rewolucja-1688"
```

`@@<handle>:<target>` — `handle` is the other base's lasting name (its settings `"handle": "historia"`, lower case,
`a-z0-9-_`, kept when the base is renamed); `target` is a lasting name (`@…`) or an id of an entry, a story (flow) or a
view there. The linking base knows its worlds in its settings — `"worlds": [{"id": "<library id>", "handle": "historia",
"name": "Historia"}]` — never merged (unlike `sources`, which reuse a whole base).

- **Where**: a ref field with `"external": true` (`{"key": "swiaty", "label": "W innych światach", "type": "ref", "multi":
  true, "external": true}` — such a field never keeps `prerequisite` or `structure`; `kindDoc` writes `external`); markup
  `[[rewolucja 1688|@@historia:@historia/rewolucja-1688]]` (`libraryMarkup.ts` `CROSS_ONLY`: one `ref` inline whose key
  starts with `@@`; `markupView.tsx` `MarkupLinks.cross` draws it); a detour step `{"type": "detour", "config": {"flow":
  "@@historia:@historia/f/rewolucja", "label": "Zagłębienie w innym świecie: Historia"}}` — always optional (`detourOf` →
  `optional: true, cross: true`; `"optional": false` only warns), never in this base's cycles, depth or path.
- **Binding or not** (2026-12-26, COGITA-WORLDS.md 4c, `worlds/outerRefs.ts`): it binds in a field with `"prerequisite": "up"`, in
  `needs` of a story, in the "review" phases of a laboratory and in `covers` of a question; everywhere else it is an offer.
  `prerequisites.ts` still skips `@@` (order, heights and knowness here stay), the map reads it as `Place.outer`; only a tower that
  is certainly missing there holds something up (`worldmap/model/world.ts` `hasTower`). The target base decides its own order
  („Najpierw: …").
- **Import** accepts `@@…` everywhere; only `"prerequisite": "down"` outside blocks (`crossImportProblems`; `refsIn` never treats them
  as `@name`). Warnings (`worldsImport.ts`): at planning — what binds, one line per world, and `@@` in a ref field that has neither
  `"external": true` nor `"prerequisite"`; after the preview, once per
  document and base revision, checked against the other bases with the account (`crossCheckFor`, shown under the plan,
  `ImportReviewPanel.tsx`): unknown handle → searched among readable bases by their `handle`; found → added to `worlds`
  in the same one save (`withWorlds`, „Dodano świat …"), not found → „Nieznany świat …"; world not readable → one line;
  target missing → „… nie ma takiego wpisu, opowieści ani widoku. Zapisze się jako zerwane"; a detour to a non-story; the
  base's own handle. **Export** keeps the form as written (`refsOut` no longer prefixes `@`); the settings carry `handle`,
  `worlds` and `groups`, also in the MCP setup snapshot (`SETUP_SETTINGS`), and for reading only `home`, `from`, `movedTo`; an import
  adds `worlds` and takes none away (`worlds/settingsFile.ts`).
- **Removal**: before entries are deleted (selection „Usuń", import `remove`), readable bases whose `worlds` name this base
  are scanned (`incomingIn`, `incomingLinksFor`) — the confirmation says „Linki z innych światów: Fizyka — Prawa Newtona →
  Chwalebna rewolucja — tam staną się zerwane …"; it never blocks.
- **Visibility and progress**: shown only to someone who can read the other base (opened with the account, `openWorld`,
  once per tab); others see nothing, the owner sees „niedostępne". Progress belongs to the base where it happens (the
  other base's own learner). Broken links (target gone, handle unknown) are hidden from learners and listed in the owner's
  „Do zrobienia".
- **Player, landscape, editor** (`WorldLinks.tsx`, `worldWords.ts`, `FlowPlayer.tsx`, `EntityReading.tsx`, `ui.tsx`):
  „W innych światach" cards (`WorldsSection`, from the `external` field values only) on the entry page, the reading, „Nowy
  temat", the landscape's topic panel and at the end of a slide/entry in the player — base name, one sentence, the
  learner's state THERE (`useWorldStanding`: the same holder's learner of that base; story begun/finished, entry % known);
  an inline link (`CrossLink`, via `ui.tsx` `crossLink`, lazy) opens the target in its world (its page or its story, with
  its rules) and shows ◎; the cross-base detour (`CrossDetourStep`) shows the world on the card, plays the other story in
  place (`CrossRun`: that base's content, cards, learner and context; its own lock „najpierw: …" with its own „Ucz się")
  under the breadcrumb „Fizyka › Prawa Newtona › Historia: Chwalebna rewolucja"; finished there → the step exits `done`
  (next step here), „‹ Wróć do: …" → the card again, „Dalej bez tego" → `skip`; unreadable/broken → learners skip it
  silently, the owner sees why. Landscape: `WorldTopic.portals` (readable targets only; the owner all) → a double ring on
  the tile at near zoom (`data-wm-portals`), no lines across bases. Editor: `CrossRefEditor` in ref fields with
  `external` and in the detour's „Opowieść" (`nodeFields` `cross`), picker `WorldPicker` (readable bases → entry/story,
  summary and the exact value before saving; adds the world to `worlds`; „Kopiuj jako link w tekście" for markup).
  Settings „Inne światy" (`OtherWorlds`): the own handle and the list of worlds. „Do zrobienia": `useBrokenWorldLinks`.
- **MCP** (`AiAccess.Worlds.cs`, `AiMcp.Worlds.cs`; MCP.md "Several worlds"): `get_entry` accepts `@@handle:@name` and returns cross
  links in `links`/`linkedFrom` with `collectionId`, `collection` (base name), `crossBase: true`, `binds: true` where it binds, `state`
  ok/outside/broken; `get_related` follows them between shared bases; `search_entries` takes several collections (`collections` or a comma
  list, or a handle) or a `group`; `get_knowledge_setup` returns `Handle`, `Worlds`, `Groups`, `Home`, `CameFrom`, `MovedTo` — of bases
  not shared with the access nothing.
- Docs: `json.ts` („INNE ŚWIATY", field `external`, usage), `opowiesci-AI.md` §8c, `schematy-AI.md` („Inne światy"),
  regenerated `ImportFormats.json` / `ksiazka-AI.md`. Check `scripts/app-worlds-check.mjs` (52).

### House, foundation, wedges, view modes, column height (2026-11-04/05, Prompt 16)

Wins over Prompt 15 where they differ. Layout in `worldLayout.ts`, drawing in `WorldMap.tsx`.

- **The house** has its own tile at 0,0 (no topic on it): a light flat hexagon with a simple flat house outline lying on it
  like the names (rotated and foreshortened with the tile), drawn in depth order. Tapping it selects the start topic;
  "Przywróć widok" centres on it. The old "you are here" dot is gone (changed by the user mid-way).
- **Step 1, the start**: the start topic is the root (no prerequisites) that most of the base builds on; the first ring is
  the other roots and the topics that need only the start (at most 12, the most carrying first).
- **Step 2, the foundation**: how much of the base goes through each topic (transitive dependants, bit sets). The foundation
  is the start, the first ring and every topic at least half of the base builds on (with what they need), at most a
  quarter of the base; a leaf region that is half in it comes in whole. In deep (or very large) bases it grows until its
  rim has room for every top region. Placed as a round disc around the house, split into one contiguous sector per region
  (angle runs or grown sectors, whichever has fewer split sectors), in the order of the regions' connections.
- **Step 3, the wedges**: each other top region gets a direction from the foundation topics its topics draw from (directly
  or through others) and a width by its size; its land grows from its own foundation cells (or the foundation rim on that
  side) outward.
- **Step 4, one solid area**: the disc has exactly the rings the base needs. All top regions grow at the same time, ring by
  ring, each only onto cells next to its own land, the smaller ones finish first (wedges get wider, not longer); an
  enclosed region takes a rim cell from a neighbour that can still grow elsewhere. Inside each land the sub-regions split
  it into runs of a snake over its rings (inner first, so what comes earlier lies further in), down to the leaves. Then
  every topic, in level order across all regions, takes a cell of its own leaf's land, as close to home as allowed, next
  to what it needs. Afterwards: neighbour swaps, repair of cut-off pieces (leaf and top level), hole filling.
- **Computed on every page load** from the structure alone; nothing is stored and nothing is recomputed while the page is
  open (the worker keeps the result). This replaces the stored layout of Prompt 15: stored places kept old cells and
  pushed the start topic to the rim (changed by the user).
- **Labels**: far away every top region is named on its own area; a short line only when the area is too small. Each level
  of sub-regions has its own zoom band between far and the names in the tiles (changed by the user).
- **View modes**: Ogólny, Co umiem (only known land in colour, orange-red outline), Do odkrycia (only learnable-now topics
  in colour, light-yellow outline, known land faint around them), Do powtórki (only due topics; "Nic do powtórki" when none).
- **Column height**: niskie / średnie / wysokie next to the tilt control, ×0.5 / ×1 / ×2 of the base's step, saved with the
  view in this browser (`cg-wm-height:<key>`).

### Radial landscape, labels, rings, view modes (2026-11-04, Prompt 15)

Wins over Prompts 13 and 14 where they differ.

- **Radial layout** (`worldLayout.ts`): home in the centre (cell 0,0 stays free), land in all six directions.
  - Each top region gets a wedge around home, its angle proportional to its topic count. The order around the circle is
    greedy by connections, starting with the author's earliest region; sub-regions split their wedge one level down.
  - Rings by distance: a topic's level is its longest prerequisite chain. Each level gets a band of rings sized by the
    topics up to that level (`3R² + 3R ≥ N`), so a flat base gets several rings per level and a deep one rises outward.
  - Placement goes leaf region by leaf region (the region that starts earliest first), topic by topic in level order.
    A topic grows onto the rim of its own region (empty: the region above, else the innermost free cells of its wedge).
    It prefers a cell next to what it needs and is never closer to home than anything it needs. The scoring penalises
    leaving the band, the wedge and the direction, and rewards occupied neighbours (no holes).
  - Then: bounded swap rounds (two steps, same leaf, only if connections get shorter and the ring rule holds), a repair
    that swaps a cut-off piece of a region back to its main area, and hole filling (a rim topic moves in, or the hole
    wanders outward).
- **Compute once, store, reuse**: the base is sealed in the browser, so the service cannot compute places. A writer's
  browser stores them in the view doc after each change of structure: `landscape.layout = { key, at: { id: [q, r] } }`,
  where `key` = `r15:<topics+edges hash>:<moved topics>`. Every learner reads them. All places present → used as they are
  (5 000 topics: about 50 ms instead of about 250 ms). Key changed → recomputed with the stored places as seeds:
  unchanged topics keep their cells.
- **Tilt**: drag up = flatter (towards the horizon), drag down = more from above (Ctrl/right button and two fingers). The
  slider has the icons "z boku" / "z góry".
- **Region labels**: far away (small tiles, or the whole map in view) every top region is named in its colour (a coloured
  bar and border). A label that does not fit on its area goes to the edge with a dashed line (`keepLabels`); it is never
  dropped. Hover or tap highlights the whole region (glow, the others dimmed); a click zooms to its bounding box.
- **Tiles**: no topic names far or middle. From `NAME_PX` (68 px) each tile shows its name: 1–2 lines, system sans-serif,
  capped at the page font size, a light halo only. At the deepest zoom at most one status word is added. The "cards" and
  "opens next" lines are gone.
- **The ring**: from `RING_PX` (14 px) a ring runs along the hex edge, clockwise from the top. It shows the mean card
  knowness (each card capped at 1, `ringShare`, the same measure as "known"; 90/90/90/100/100/100 % → 95 %). The rest of the
  ring is faint; an amber dot at the top marks due reviews.
- **No signs on fields** at all (the round signs and their legend lines are gone); pieces and flags stay.
- **View modes** above the map ("Ogólny", "Co umiem", "Do powtórki"), remembered per view in this browser
  (`cg-wm-mode:<key>`):
  - "Co umiem" greys everything except known land and the light-yellow frontier.
  - "Do powtórki" greys everything except topics with due reviews.
- **Depth order**: outline, ring and name are drawn with their column, so anything in front covers them. A name whose
  face centre is hidden by a column in front is not drawn. Outlines are full width where visible and redrawn thin (about ⅓,
  lighter) on top, so the covered parts stay readable. A piece or flag behind a column is replaced by a small dot at that
  column's top edge.
- **Colours**: one validated colour-blind-safe hue per top region (neighbouring wedges are consecutive palette slots;
  checked light and dark). When a top region fills the view, its sub-regions shift hue by 0/+20/−20/+40° by a graph
  colouring of touching siblings (`shade`); sub-region labels use their own hue. Lightness and saturation stay for
  knowledge; outlines and ring are independent of region colour.
- **Answer colours** (`choiceMarks.ts`, `CardFace.tsx`):
  - correct and chosen: green ✓;
  - correct and missed: amber "also true", no ✓;
  - wrong and chosen: red ✗;
  - wrong and left out: neutral.
  The score is unchanged.
- **Minus signs** in generated titles stay (`schema.ts` `tidy`). Titles are rendered, not stored, so the one-time repair
  (`titleSigns.ts`) only marks the AI snapshot stale once per base.
- **Review spacing** (`spacing.ts`, `SpacingSettings.tsx`): the first interval and the growth factor.
  - Presets: Standard (15 min, ×3: the old values exactly), Lżej (1 day, ×5), Raz i gotowe (1 year, ×1000).
  - Advanced: an amount, a unit and a factor.
  - The area value lives in the base's `settings` doc (`spacing: {first, growth, locked}`). The learner's own value lives
    in reserved keys `~spacing.*` of their sealed `values` batch (already per holder × base × area, latest-only, synced
    across devices), so no new batch kind and no migration.
  - The effective value is the area's if locked, else the learner's own, else the area's, else the default.
  - Due dates are never stored (they are replayed from the marks), so a change recomputes every card at once and no answers
    are lost.
  - The Nauka start card shows "Powtórki: …" with "Zmień".

### Landscape polish (2026-11-04, Prompt 14)

Wins over Prompt 13 where they differ.

- **Pieces** (`WorldMap.tsx` PieceIcon/GoalFlagIcon, `LandscapeView.tsx`): only from the learner's own action. Opening a
  topic to learn (double-click on the field, "Zacznij", "Ucz się teraz", its story) places a piece; it stays until the topic
  is known. Stored with the learner's progress as the place `pieces:<view>` (`visited` = the topic ids; same merge and
  devices as every story place). A goal places a flag on the goal (from the place `landscape:<view>`) and one goal piece
  on its route at the first topic not yet known — it walks there with a short animation when that changes. Tapping a
  piece opens the topic (its story resumes where the learner stopped), tapping the flag selects the goal and its route;
  far away (hexagons under 18 px) the pieces of one top region merge into one with a number (a tap zooms in). Taps on
  pieces, the flag and region names are found by the map itself, so a drag that starts on them still moves the camera.
- **Free camera** (`worldView.ts`, `WorldMap.tsx`): Ctrl + drag (or the right button) orbits smoothly around the view
  centre (sideways) and tilts (up/down); two fingers rotate (twist), tilt and zoom; plain drag pans; the button rotates by
  45°; the saved view keeps the free angles. Nothing changes the camera automatically. The camera control sits below the
  map (on top of it it covered fields and pieces).
- **Information inside the hexagons** (`worldView.ts` fitInfo, NAME_PX, detailPx, deepestS; changed by the user mid-way):
  one look per zoom for all tiles in view — from 56 px per hexagon every tile shows only its name; at the deepest zoom
  (about four hexagons fill the view, by area at the current tilt; `deepestS`) every tile shows everything: a ring with
  the share known, the name (up to three lines), what is left ("2 brakuje", "5 do powtórki", "gotowe"), steps, cards and
  what it opens. Each line fits its chord of a round area on the top face (shortened with "…", never squeezed into a
  column); drawn onto the face with the tilt and the face's rotation (±30°); hidden when the tilt is below 0.5. No floating
  topic names any more; region names only before the name level. Zooming keeps the column under the cursor in place.
- **Regions touch**: no gap row between top regions, no holes; a region is its colour only.
- **The learner's land as outlines**: no warm fill — an orange-red outline around everything known, a light-yellow one
  around what is learnable now (`--cg-ls-land`, `--cg-ls-ready`, light and dark); known topics keep their region colour.
- **Step height per base** (`stepFor`): from the base's longest chain — `max(0.1, min(0.6, 1.8 / levels))` ground units
  per step, the same for every field; a flat base (3 levels) gets 0.6, a deep one (18 levels or more) keeps 0.1.
- **Layout fix**: a region boxed in while many regions start at once (a flat base) is placed again alone, else takes the
  nearest free cells — no topic ever lands outside the map.
- **Speed**: far away the sides of a column are one shape; while the angle or zoom changes the picture is drawn directly
  (the large off-screen picture is rebuilt when the camera rests); fitted texts are cached per tile and size.

### One landscape with fluid zoom (2026-11-04, Prompt 13, Part C)

Replaces how Prompts 11 and 12 showed the regions (the regions themselves stay).

- **One map** (`worldLayout.ts`, computed in the landscape worker with the regions): every topic one hexagon at a fixed
  place. The top regions are areas in the fan (rounds of anchors next to what they build on, sectors per branch, one row
  of ground between them); inside, the sub-regions as areas (same packer, no gap), down to the topics: each topic on the
  free cell of its region nearest to what it needs. Structure only; nothing moves on zoom or click.
- **Drawing** (`WorldMap.tsx`): a canvas (all columns; for bases over 1 200 topics an off-screen picture with half a
  screen of margin that is only shifted while panning), an overlay for names and signs. Colour = the top region, height =
  steps (one fixed `STEP` for every field), known topics = the learner's land (warm, saturated, soft edge; it grows with
  a short animation), learnable topics a light rim, "you are here" a small dot. No outlines or lines between regions.
- **Zoom** (`worldView.ts`): continuous; region names fade in while a region is 64–820 px wide on screen and its parent
  is already larger (far: only top regions; closer: sub-regions in view; near: topic names from 46 px per hexagon), placed
  by weight without overlap (measured sizes); signs from 14 px. A click selects a topic from 44 px per hexagon, otherwise
  it zooms to the region (as does a double-click and a click on a region's name). The breadcrumb is the chain of regions
  that fill the view; a crumb zooms out to it; Escape one level out.
- **Camera**: the learner's — Ctrl + drag (two fingers up/down) tilts between side and top view, Ctrl + drag sideways or
  the button rotates in 60° steps; a control shows rotation and tilt with "Ansicht zurücksetzen"; kept per learner and
  base (`cg-wm-cam:*`). Nothing changes the angle automatically.
- **Selected topic**: its own connections as soft curves (needs darker, opens lighter). The panel (`LandscapeView.tsx`
  TopicPanel): name, one state sentence, "Najpierw potrzebujesz:" (up to 5, ready ones first, "Ucz się teraz"), "Prowadź mnie
  tutaj" (goal + first missing step) or "Zacznij", "Otwiera dalej: N tematów" folded, one story line with "Pokaż ścieżkę"
  (the path opens in its own large view) and "Najpierw: …" from `directStartLock`, one region line; owner tools in "⋯".
- **Summary**: "Dein Gebiet: N Themen · k von n Gebieten erobert · r bereit · d zu wiederholen" with two buttons.
- **For AI**: `landscapeExport.ts` gives each topic its one place on the single map and each region the centre of its area.
- **Checks**: `app-worldmap-check` (one hexagon each, same places every time, regions contiguous, top regions apart,
  connection lengths, label rules at three zooms, projection exact, one step height).

### Regions show their inside, clicks, a winding layout (2026-11-04, Prompt 12)

Replaces the parts of "Regions within regions" about how a level is laid out, how a region is drawn and what a click does.

- **Clicks** (`LandscapeView.tsx` choose): a region (anything with more than one thing inside) — zoom in smoothly
  (the new level glides in from further away; going up the other way), no popover; a double-click does the same (the
  second click is ignored for 450 ms); the side panel shows the region's name, counts and "Als Nächstes hier" — EVERY
  topic learnable now (free ones first, then "erst wiederholen"). A topic — select it: the panel shows its state, the
  route, what it unlocks and the buttons, and the route lights up on the map at once; a second click on the selected
  topic starts it when it can (learn, review first, its story, review). Breadcrumb, "Hinauf", Escape and pinching out go
  one level up. Hovering shows what a click will do ("hineinzoomen" / "auswählen" / "starten"), the cursor is zoom-in on
  regions.
- **Checks** (`app-levels-check`, graphs `kette8`/`zweige8` in `testGraphs.mjs`): every region ≥ 3 columns on one
  connected area (600 and 220 columns), no cell twice; kette8 winds (≥ 180° of turning along its 8 regions), every
  region touches one it builds on, no empty pocket wider than one row inside the map's outline; zweige8's four branches
  over the start spread ≥ 90°; route steps touch more often than on the old flat map.

### For AI (2026-11-03, H)

- Format text (`json.ts`, → `ksiazka-AI.md`, MCP `knowledge-base`): the flows section complete — steps and exits,
  chapters that merge, goals, narrators, `unit`, presentation flows, the learner's position and the `flow` condition,
  the path beside a story and the module `path`, and `recreatio.cogita.flow` (one flow with what it shows, its unit).
- Guide `guide-stories` (`templates/cogita/opowiesci-AI.md`; part 12 since 2026-12-13: story episodes on flows), examples
  `example-story-unit` (`przyklad-opowiesc.json`, the story-unit course; was `example-story` until 2026-12-13) and
  `example-story-page` (`przyklad-opowiesc-strona.json`) in `ImportFormats.json`; `example-story` is now `STORY_EXAMPLE`
  (`story/storyExample.ts`, „Herbata w schronisku", a short syntax example of a story episode on a flow).
- `get_knowledge_setup`: flows in full (as exported); a section `landscapes` (`krajobrazy`) — per landscape view its
  fixed map from `landscapeExport.ts` (cells `[q, r, "@entry", area]`, ground count, areas, regions; no heights, no
  bands; filter.when steps ignored), computed in the browser into the snapshot; descriptions and the note state the
  snapshot rule (browser of a writer, 45 s after the last change while a tab is open, right after an import) and the
  stale flag. Learner progress never leaves the browser.

### The path map (2026-11-03, F)

- **One component** (`PathMap.tsx`, model `pathLayout.ts`): nodes bottom (start) to top joined by visible ways, like a
  course path, but it forks and merges. Built from the one learning order (`prerequisites.ts`) over a set of entries:
  effective prerequisites through entries outside the set, no detours (transitive reduction), circles cut. Level =
  longest chain before; a fork's single-parent children side by side, centred over the parent in the author's order
  (the import's lasting name `_ref`, else the label — ids minted in the same millisecond are random); a merge centred
  above its branches; per level the fewest moves (pooled blocks, gap ≥ 1). Structure only: progress never moves a node.
  No order at all: a chain in the given order.
- **States** as in the landscape: done (≥ 10 %, sunk, ✓), due (marker), available (all before done; raised, glowing),
  locked (dimmed, lock), "now" (the host's position, else the first open one from below). A way is lit once its start
  is done; newly lit ways and newly done nodes animate (remembered per map across remounts, 1.6 s). At a merge
  "2 z 3 ścieżek". Hover (intent) or tap: a window with name, state, cards and the host's actions; Esc/outside closes.
- **Where**: Nauka → Kolejność nauki (`sciezka`, the whole base; „Ucz się" = basics revision; the level list folds out below); the story
  player `FlowPlayer` (small, collapsible — beside the story on desktop/landscape, below in portrait; `flowPath.ts`:
  the story's entries in reading order, its own order where the learning order says nothing, loops and the chapters'
  done-exit ignored); page module `path` (`{title, library, flow | entry | view, answers}`: a story, a unit's parts
  or the questions about it, a view, or the whole base); a unit field in the landscape („Pokaż ścieżkę (N)", full size,
  `sciezka=` in the address, Back returns to the same landscape place).
- **Story ↔ map**: "now" = the entry of the current step; pointing at a choice/chapter lights its branch; inside a
  chapter its branch stays lit; tapping an open node jumps the story to the step showing it (entering its chapter);
  a chapters fork counts a path as done when the story finished it OR every step of it is learned — the story offers
  only open paths and the same "2 z 3" as the map. Flows' knowness of an entry now counts the questions about it.

## 13. Access

- **A course in areas** [L1, E10]:
  - authors write in the knowledge base's area;
  - its sources may sit in other areas; learners see a source only if they can read its area;
  - learners hold a role that reads it;
  - sessions run in the class area;
  - progress goes to the declared storage area.
- **Readers do not see the authoring tools** [L2].
- **No secret test areas.** Sessions send question copies without answers [L3].
- **User types** (teacher, student, self-learner, researcher, casual) are starting presets of views and display modes [L4].
- **Another organisation** gets access through a link role, as everywhere since 0091 [L8].
- **Visibility follows the area** (step 8, 2026-10-22; decision 3 of the target architecture):
  - members of the base's area read it; through a link or a seat, whoever holds them;
  - a base in a **public** area is public **as a whole** — entries, questions with their answers, drafts, revisions, flows — once a writer has opened it (**Ustawienia → Kto czyta**, after the plain statement; migration 0123 left every existing base unopened; a new base is opened at creation, and the creation form says what that means in a public area);
  - there is no per-item publishing: to make something public, move it into a base of a public area (**Kto widzi → Przenieś**, same id; what it needs can move along, and the old base takes the new one as a source); to keep something for a few, move it into a base of a closed area;
  - pages and keyless sessions read the base itself (`pageBase.ts`), so a page shows exactly what its reader may read.

## 14. In the workspace

| where | what | id |
|---|---|---|
| Workspace views | The part “Nauka”: due now, progress, open sessions. The alert “Powtórka czeka”. | P01 |
| Calendar | Revision as a repeating personal task with a link; sessions as appointments | P02 |
| Notifications | Revision due; a session starting | P03 |
| Chat | Discuss a card in a chat topic; turn a message into a question; the dialogue look | P04, P05 |
| Pages | Modules: revision, live participant, live host, flow player, entity card, and **Widok** (steps 9–10): a saved view as a table, tree, matrix (e.g. Tajemnica × Obszar, with headings) or map. Entity table, topic explorer and knowledge map are retired into it. | P06 |
| Page subject | A page about one entity (“Kim był Dawid?”) | P07 |
| Widgets | A revision, a quiz or a quote of the day on other websites | P08 |
| Forms and steps | Learning targets as steps (“Naucz się: Modlitwy, 80%”), with progress in the office list; enrolling through a form | P09, L5 |
| Public courses | A knowledge base in a public area, opened by a writer (Ustawienia → Kto czyta): everyone reads it as a whole, without an account (§13) | P10 |
| Pages with one module | One common way to put a module on its own page (a form, a revision, a flow…) at `recreatio.pl/#/c/<id>`, owned by whoever creates it, without building a page by hand; the module reads the base itself | F20 |
| Search | Library and knowledge-base content in Ctrl K | P12 |
| Wiedza and Nauka | Two workspace views of Cogita on the same bases (2026-10-24, §14.1): Wiedza for the knowledge (`#/workspace/knowledge/<id>`), Nauka for learning (`#/workspace/learn/<id>`): due now, sessions, offline practice. The library itself has no Cogita tab. | A1 |
| Course (Kurs) | An area of kind Kurs (2026-10-27, `AreaKindPanel.tsx`, nothing built beside the existing pieces) — a help, not a necessity: any page can carry learning modules with their answers area. Since 2026-11-01 any number of bases (its own, the ones on its main page, the kept ones — `courseBases.ts`), each unchanged and usable by other courses; their revisions on the main page send answers to the course; the role Uczący się and its link to that page — whoever opens it introduces themselves and learns without an account — and per base „Postępy uczących się” (Nauka → Postępy of the course's area). | A2 |
| JSON and your AI | Schema, entities, statements, questions and flows from a text: a prompt to copy and an import with review. A whole book: `templates/cogita/ksiazka-AI.md` — step 1 the work with its text and bibliography at once, step 2 after reading a menu (scope; layers — the work's course and elements, facts and sources, chronology, a set of items, concepts; questions; learning order; revisions; fact checking) from which the owner picks; general, not per book: each layer is one general scheme; its appendices come from the app (`scripts/ksiazka-guide.mjs`, checked by `app-cogita-check`) | P13 |
| Android app | Reminders, the screen kept awake, offline practice | P17 |

### 14.0 A base as the knowledge of a work (2026-11-15)

A knowledge base can serve the **structure of a work** in the Scriptorium instead of learning (documentation/WORK.md):
its persons, places, terms, ideas, motifs, objects, events, phases and theme notes.

- **Purpose** — settings field `purpose: "work"` (Ustawienia → „Do czego służy”; `isWorkBase`, `store.ts`). Such a base
  is not offered as a course in Nauka (a button shows it anyway — learning stays possible), its Wiedza says it is the
  knowledge of a work and does not offer „Ucz się z tego wpisu” or the jump to Nauka. Nothing is deleted on a switch;
  the course export carries `purpose`, and so does `get_knowledge_setup`.
- **Ready kinds** — `templates/cogita/dzielo.json` (`scheme-dzielo`): Osoba, Miejsce, Termin, Idea, Motyw, Przedmiot,
  Wydarzenie, Faza, Notatka do tematu, no card templates. The Scriptorium reads them by **field role**
  (`FIELD_ROLES`, `scriptorium/work/workKnowledge.ts`): `forms`, `forbidden`, `preferred`, `definition`, `usage`,
  `description`, `phaseOf`, `validFrom` / `validUntil` (a structure node or text of the work), `storyFrom` /
  `storyUntil`; what must be introduced first is any field with `prerequisite: "up"`.
- **Links both ways.** The Scriptorium points at entries (node `marks`, `[[word|@id|intro]]` in plan and body); an
  entry points at the work through ordinary reference fields to the builtin kinds `node` and `text` (a phase „valid
  from chapter 5”, a note „discussed at 2.1”) — possible when the base lists the Scriptorium among its sources.
  Visibility is unchanged: a target the reader cannot open shows nothing.
- **„W dziele”** (`WorkBox.tsx`) on an entry's page: per work (Scriptoria among the base's sources, and every readable
  Scriptorium whose projects name this base) where the entry is introduced, defined, exemplified, used and recalled,
  in the reading order of the first path, each a link to the node in the structure; places that lie only in versions
  for other readers are counted.

### 14.1 The menu of a base (2026-12-26; two address parts since 2026-10-24)

A base has two address parts on the same store, `#/workspace/learn/<base>/…` and `#/workspace/knowledge/<base>/…` (`cogita/parts.ts`: the
words, and `cogitaTrail` for old addresses). **Which entry stands where is said in one file**, `cogita/menu.ts` (pure): `MENU`, one line per
entry, in the order of the screen; `SET_UP`, one line per thing on the page "Set up"; `PHONE`, the three of the phone. To move an entry move
its line; to rename it change its word in the three `cogitaMenu.json`.

| Who | Sees |
| --- | --- |
| Learner | **Świat** (World) · **Opowieści** (Stories) · **Laboratoria** (Laboratories, when there are any) · **Powtórki** (Reviews) · **Moje postępy** (My progress) |
| Teacher, with teacher mode | the same, and **Lekcje** (Lessons, when package 6 stands: `BUILT.lessons`) · **Klasy** (Classes) · **Na żywo** (Live) |
| Author, side "Write" (Tworzenie) | **Wpisy** (Entries) · **Import** · **Propozycje** (Suggestions) · **Ustawienia** (Set up) |

- **The first page** is the world wherever the base has towers (its own view is drawn as a world); a base of facts begins with Reviews, and only there
  the bar has Order of learning, Flows and the map. `placeOf` is the one place that decides which page an address opens: every known word opens
  its page, also when its entry is hidden (then no entry is lit); an unknown word, or a page of the author for somebody who reads, opens the first page.
- **Stories and Flows** count for a learner only what is for their mode (`story/storyMode.ts`): a base told only with a teacher has no such entry
  without teacher mode; in teacher mode it has, and the list of flows gives a lesson's flow its sign.
- **The second row** (`tabs` of an entry): My progress: What I know · Rewards; Classes: Classes · Progress; Live: Sessions · Competitions; Import:
  Import · To do (with the world checks) · Look through.
- **"More"**: what does not fit into the bar, then **teacher mode** — the same switch as in the world's ☰ (`setTeachChoice`), shown to whoever may
  lead a class with this base —, for readers *Look up* (the entries), *Suggest something* and, while something of their class is open, *From your
  class*; on the phone also the way to the other side. **Older** stands under its own heading at the end and only while a base still has such things: class
  sessions, the old map of a world, old entries.
- **The phone** (bar narrower than 640 px): three entries and "More"; at every width, what does not fit goes under "More" (`useFit`), nothing scrolls
  sideways. An entry under "More" that is open gives the button its name. Drawn in `CogitaMenu.tsx`; `CogitaHome.tsx` only says which word opens which page.
- **Set up** (`ustawienia`, `SetUpPage.tsx`): settings, entry kinds, ways of adding, displays, review plans, paths and flows, graphics, rewards, ways in from the
  Library, card templates — one line each, and below the list the settings themselves (`CogitaSettings`). The pages keep their addresses; at their
  top stands "‹ Set up". `nagrody/zasady[/<document>]` holds only the rules of the rewards, `nagrody` only one's own board.
- Check: `scripts/app-cogita-menu-check.mjs` — every address with who looks → page, side, lit entry; who sees what; the words in three languages; in a
  browser the bar at 320–1280 px and every address opened.

### 14.1a One clear next step (2026-12-26, `cogita/learnNext/`)

At every moment the learner sees one sentence and one button, and is free to choose something else. **One rule** (`worldmap/model/nextStep.ts`) and **one input** for it
(`worldmap/model/nextStepInput.ts`): the map and the card (`nextOfBase.ts`, the same model without drawing, computed after the page has painted) name the same step.

- **Where the card stands** (`NextStepCard`): the world's entrance (`WorldCard`), the end of a story, of a path outside the map and of a laboratory, the reviews when nothing is due,
  an address to a story for lessons only; on the start page and on a class's page one per base (`BaseNextStep`, it writes nothing). Not for a visitor who cannot open the base.
- **The world's entrance**: the base's own sentence, the next step — at the first opening two or three regions to choose from —, "Open the map", "Your goal", the map of its group of
  worlds, "Keep on this device". A base of facts (no towers) keeps its pages; its card names a story, a flow or the reviews (`factsNext.ts`).
- **What is closed is never the step** (a story or a laboratory whose needs are not met): the step is the tower that opens it, when it stands in this region, with the name of
  what it opens; else the region's next open step; else that tower wherever it stands; when nothing in this world opens it, its region. Of several stories left halfway the one left last comes first.
- **The goal** (`goal.ts`): a region, a tower or a story, kept as a place of the learner (`goal:<base>`, sealed like every place). No new rule: a region is "the current one", a story
  comes first. Changed on the entrance, in a region's box, on a story; reached, it falls away.
- **A path left in the middle** (`worldmap/pausedPath.ts`) is offered by its name and goes on where one stopped.
- **Into the map with a task**: `…/swiat?go=review:<region>` a short round, `go=path:<section>` this path, `go=region:<region>` show it (`worldGo.ts`). Done once, and out of the address
  before the map opens.
- **The round of what fades** is the next step at most once a day, and not for what was answered today.
- **Reviews** (`nauka`, `reviews/ReviewsPage.tsx`): the round first, then the other regions that fade, then the author's plans with something due. **My progress** begins with a line for
  each region: firm, to repeat, not known (`reviews/RegionLines.tsx`) — the numbers of the towers' circles.
- Checks: `app-next-everywhere-check` (the same step with and without the map, goal, path, words, address, time), `app-next-way-check` (a learner led by the card alone, in a browser),
  `app-story-mode-check` (which story is for whom).

What the pages do:

- **Wpisy** — find, open, follow references, edit. Search, a kind, a *sposób wyświetlania* (a saved view), and one
  fold **„Dostosuj"** for more: *co pokazać* (Filtr; Wybór — also along references — and groups) apart from *jak
  pokazać* (Tabela, Drzewo, **Struktura**, Macierz, Płótno). Saving a view as new opens it among the displays to be named.
  Under an entry: **„Ucz się tego"** makes a revision of its cards and opens it in Reviews. An entry whose kinds have structure fields shows
  the path from its root and the structure below it, then its „Wejścia z Biblioteki”.
- **Dodaj** (the button above the entries) — a single entry of any own kind (and Pytanie) without anything configured, or a *sposób dodawania*: a
  form that makes several connected entries at once, shown by what it makes („tworzy: Komentarz biblijny ·
  Komentarz"), filled in rows; its graph is not shown here. Readers suggest instead.
- **Rodzaje wpisów** (kinds, fields, references; the schema JSON), **Sposoby dodawania** (the forms for adding, §2.4), **Sposoby wyświetlania**
  (views, §2.3: name, *co* and *jak*, a live result below; delete) — each configured on its own. None belongs to a kind: a form makes
  entries of several kinds, several forms make the same kind, a view combines kinds through their references, and a kind needs neither.
- **Wejścia z Biblioteki** (2026-10-25: documents `anchor` — a work, whole or in parts, → an entry in a view; the Library shows them as
  buttons „W Wiedzy”, [WYWOD.md](WYWOD.md)).
- The workspace menu groups Biblioteka, Skryptorium, Wiedza and Nauka under „Studium".
- **Addresses.** `#/workspace/knowledge/<base>/wpisy[/<id>|/widok/<view>]`, `…/dodaj[/nowy/<kind>|/<form>]`,
  `…/schematy/rodzaje|dodawanie|wyswietlanie[/<id>]`; `#/workspace/learn/<base>/swiat|odcinki|arkusze|nauka|sciezka|powtorki|przebiegi|sesje|zawody|klasy|lekcje|postepy|nagrody|karty|grafiki|mapa|zajecia|przeglad|swiaty`.
  Old ones (`learn/<base>/wpisy`, `schemat`, `schemat/formularz/<id>`, `wpisy/dodaj/<id>`, `wpisy/nowy/<kind>`)
  are replaced by their new place (`cogitaTrail`), so links in texts, pages, notifications, MCP results and
  bookmarks keep working. No address word changed with the menu.
- **A tower's address is lasting** (2026-12-25, package 2 of the common goal): `#/workspace/learn/<base>/swiat/wieza/<id>`
  (with `/<view>` before `wieza` only for another world view than the base's own) opens the world at that tower with its
  box. The base is named by its UUID and the tower by its id, so the address stays valid while improved versions of the
  world are imported into the same base (decision 13: the import keeps the ids of the entries it knows by their lasting
  names). A lasting name works in place of the id (`…/wieza/@zs%2Ft%2Fkrzyz`, resolved through `byImportRef`); every
  segment of the address is decoded on its own, so a name with „/” must be percent-encoded (`%2F`). The tower's „More”
  copies the address („Copy address”, `cogita/pointsHere/CopyAddress.tsx`, `towerAddress.ts`) and lists **„Where I
  spoke about this”**: the texts of the Scriptorium that point at the tower — day, title, where it was spoken, the place
  in the text — newest first, each a link to the one page of the text at that point of its plan and that delivery
  (`pointsHere/TextsHere.tsx`, from `textsAbout` of `library/pointsAt.ts`, loaded only when asked, computed after the
  page has opened; the app's screens hand that loader in, `textsHereProvide.ts`, so the service's import check, which
  reaches the world map, never carries it), with the line that names the Scriptoria not open in this tab
  (`ui/Missing.tsx`). The page of an entry in Wiedza shows the same list. Check: `scripts/app-tower-address-check.mjs`.
  „History → restore” on that page keeps the entry's `_ref`/`_refs` too (`cogita/restoreVersion.ts`, through
  `keepNames`; `app-ref-names-check.mjs`, path 12).
- **Joint 9: from a question into the world and back** (2026-12-25, package 4 of the common goal, DECISIONS.md A3.9).
  A question of the Library's shelf (Temat or Dla kogo: a node of an index of the Scriptorium) names towers in `about`;
  its page shows one button **„Ucz się”** (`cogita/learnHere/LearnHere.tsx`) with the name of the one next tower and
  how many of them are conquered — never a list. The rule (`learnHere/nextTower.ts` `pickTower`): of the given towers,
  in their order, the first one I have not conquered *now*; all conquered → the one that has faded most (the map's own
  measure `guardianTone`; the same tone → the one that falls first; still the same → the first given); none of
  them a tower → no button. „What the map already knows” is literally the map's model: `learnHere/towerStates.ts`
  builds the same world (base world view, sub-world, loaded parts, paths for learning alone) and asks the same model
  (`worldmap/learnerTowers.ts`), only without drawing and without regions (they do not change a tower). Computed, never stored.
  From a page outside Cogita (`learnHere/learnHereLoad.ts` `nextTowerOf(base, entryIds, me)`, loaded after the page has
  painted): the bases of the entries (open stores, else `/library/where`), the base opened read only as links between
  worlds open it (`worlds.ts` `openWorld`: the list of readable bases once per tab, the store from this device's copy
  plus what changed, its sources), its questions (kept per store state, the world screen finds them made), this
  account's learner read only (`holderOfMe`; loaded again it only fetches what came since and takes in what another
  learner of the same person held in this window). The computing itself is ≈ 3–10 ms for 117 towers (≈ 20–50 ms at
  CPU 4×); the cost is opening the base, which the world screen then finds done.
- **The way back is in the address.** The button links to the lasting tower address with the page it stands on:
  `…/swiat/wieza/<id>?z=<that page without "#/">` (`ui/stage/stageModel.ts` `withBack`/`backOf`; the key `z` is the
  one the pages' lists use for „where I came from”). A click also notes that page as the entry it came from (`cgFrom`,
  as Cogita's tabs do). Out of the world: the map's ☰ → last button says „Back to the previous page” (so does the
  stage's ‹, `StageSpec.leavesBack`) and leaves at once, the box and the map's levels with it (`regions/MapView.tsx`:
  `leaveEntry` of the stage entry, where without a way back it closes one panel as before); Esc and the device's Back
  step outwards as everywhere (box, map levels, world) and end on the same page. Either way `WorldScreen` waits until
  the stage's own steps are out of the history (`afterStageBack`) and goes back to the very entry it came from
  (`cogita/leaveTo.ts`, moved out of `CogitaHome.tsx`; the world's entries then lie ahead and go at the next step);
  opened by the address alone (a new tab) it replaces the world's entry with that page. Without `?z=` the world is
  left to the calm card of its tab (next point).
- **The map does not open by itself in a base (owner, 2026-12-26).** The tab „Mapa świata” first shows a calm card inside the
  workspace (`WorldStart.tsx` `StartCard`: name, one line, one button); the button opens the world full screen. It opens at once only
  where someone asked for a certain place: an address with a tower, story or lab, `?z=`, or a teacher who leads. A page whose only
  module is the world still starts by itself. **The way out is always visible:** a pill beside „?” (`.rg-out`, `data-rg-out`) with × and
  where it leads: „Back to the workspace / page / previous page”, or only „Back” where the host names nothing (`mapCore.ts` `MapPartOf`).
  It is hidden while the travel book or a „More” page lies over the map, which have their own ×. ×, Esc and the browser's Back all end
  in the same place: on the card, the focus on its button. Checked: `app-wm-way-out-check`.
- **„In my questions”** (`pointsHere/QuestionsHere.tsx`, `questionsHereModel.ts`): the tower's „More” shows, above
  „Where I spoke about this”, one quiet line with the questions of my index that name this tower in `about`, each a
  link to its page on the shelf. Only from an index open in this tab; closed, it says nothing (the Missing line below
  names the Scriptoria that are not open). Check: `scripts/app-learn-here-check.mjs` (pure rule and addresses; in a
  browser a made-up question page → „Ucz się” → the world at that tower → back to that page, also with Back, Esc and
  the address opened alone; the states equal the map's own model for every tower).
- **The example from the brief** is a template: `templates/cogita/komentarz-biblijny.json` — *Komentarz* (Treść in
  blocks, Argumenty za, Zarzuty → Komentarz) and *Komentarz biblijny* (Fragment Pisma: a reference with a place to a
  Bible work; Komentarz). Its one adding method, „Komentarz do fragmentu Pisma", chooses the Bible once and types per
  row the place („J 21,15") and the comment: two connected entries; the comment can be reused by other passages and
  comments. A viewing method „Komentarz biblijny → Komentarz → all references" as **Struktura** shows the passage (with
  „pokaż w tekście" when the Bible's text is readable, LIBRARY.md), the comment, and its arguments for and against.
- **Built for it** (2026-10-24): forms can type a `blocks` field (paragraphs split at empty lines) and the **place of a
  reference** whose target comes through an edge (`fields[<ref>] = { from: "type" }`, typed under `@loc:<ref>`,
  stored as `{ value, locator }`, and counted with its place when recognising an existing entry); the designer offers
  „miejsce wpisywane w każdym wierszu" on such a field. The view mode **Struktura** (`outline`, `viewOutline`): the
  view's source entries as roots, each further „Idź po odwołaniu" a level below, grouped by field (backwards as
  „← field"), statements whole, cycles marked; on pages it shows as a table.

**Not wanted:**
- printing (flashcards, tests, booklets) [K8, P11];
- quizzes made from sermons [P14];
- a shared Bible library [P15];
- readings linked to verses [P16];
- moving the Kartoteka [P18].

**Dropped:**
- the mock data generator [F07];
- creation artifacts [F43];
- the old Python exercise type, which becomes the Python node [F12].

### 14.1b A question while the world loads (2026-12-26, `cogita/early/`)

Who waits for a world gets a review question at once; what loads goes on behind it.

- **Which question** (`earlyPack.ts`): answered right the last time and due, the longest overdue first; nothing due: the one due soonest that was not answered in the last 12 hours.
  Only of towers already won, one of a group of variants, and only questions complete in themselves (no picture, drawing, map, laboratory, code).
- **Why at once**: this device keeps up to 12 whole questions per base and person, sealed (`~early:…`, `core/copies.ts`), chosen again a few seconds after each change
  (`useEarlyKeep`). Without them (a new device) the service gives the person's answers, and only the due questions are fetched, not the world (`earlyFind.ts`; questions written by
  hand only, not cards of a template). Which towers are won is then read from the learner's stored marks (`askedAgain`); a paused question is never asked. Who has neither a
  mark nor an answer from a tower's run learns without towers and may be asked everything due.
- **On the screen** (`EarlyQuestion.tsx`, around a base in `LearnView`): with the loading layer (after 300 ms), in the place of the page; when the map takes the page, in the card of its
  layer — the same node moves (`earlyStage.ts`), so what is typed stays. Answered while it loads: "Next question". Ready and unanswered: "Open now"; the loaded map waits (its gate in
  `WorldLandscape`). Ready and answered right: it opens by itself after about a second; wrong: the right answer stays until one goes on. "No questions now" holds until the world is left.
- **The answers** wait in this window and, sealed, on this device (`~early-said:…`), until the learner of the world is loaded; it records them as ordinary review answers
  (`via` `repeat:early-…`) with the time they were given (`recordEarly`).
- **Not** for a map in a page module or on a class's page, not for a place opened by a link, not for a base opened outside "Learn".
- **Also while the map is built** (2026-12-27, the owner: "the whole loading process should be done during answering"). The question comes with the tap itself, before anything heavy starts, when this device
  needed 1.5 s or more for this map the last time (`cg-map-ms:<base>` in this browser); on a device that never opened it, when the world has 800 cards or more (`mapBegins`, `earlyStage.ts`). Up to 20 questions are kept; nothing due: the
  others follow, those not seen for the longest time first (never one answered in the last 30 minutes). The map's work before its first picture runs in steps with a painted frame between them
  (`worldmap/mapAhead.ts`, `early/afterPaint.ts`) into the same caches the map reads, so typing goes on. Building the map's island and its first picture still hold the page for a moment each.
- Check: `app-early-question-check`.

## 15. What the service sees

| sealed | readable by the service |
|---|---|
| entries, kinds, templates, flows, looks, rules, media, versions | that an entry exists, its time and size, its library |
| answers, knowness snapshots, places in flows, values | the holder, storage area, time and size of each batch; the next due time |
| session events and results | the kind of session, participants’ ids, times |
| — | game data while a game runs: positions and values [J2] |

A public, opened base (§13) is served to anyone as the same sealed entries and files (`/library/{id}/open`, `/library/{id}/file/{fileId}/sealed`); the browser opens them with the area's published key. The service still reads none of it.

**The AI link** (0126) is the one exception, made explicitly by whoever leads the area: a base chosen for it is
copied by a writer's browser into a readable snapshot (its own entries with labels from Nauka, kinds with the meaning
of every field; no views, revisions or other tools), sealed under a key only the link opens. The service reads that
snapshot only while an assistant's request carries the link (LIBRARY.md → "An AI reads the three parts";
ARCHITECTURE.md → Keys → AI access).

## 16. New storage (migrations)

1. **Library:**
   - the plain kind becomes `entity`, while published entries keep a public kind (until step 8, 2026-10-22: nothing is published one by one now — §13);
   - `library_entry_version`;
   - sealed library files.
2. **Answers:** answer batches (holder, storage area, sealed batch with key copies) and the next due time.
3. **Sessions:**
   - sessions and session events;
   - key delivery to seats, shared with chat;
   - the realtime hub (no table).
4. **Games:** game state the service can read, deleted when the game ends.
5. **Forms:** the form step kind `learn` with its target.
6. **Pages:** the register root `c` for modules published directly.
7. **Knowledge bases (0110):** `app.library.kind` (`books` or `knowledge`); **Scriptoria (0124):** `writing`.
8. **Large imports (0143, 2026-11-22):** `app.library_save_stage` — sealed parts of one save (token, part, library,
   account, items, bytes, payload; no foreign keys, expire after one hour); the final `…/entries/save` with `"stage"`
   writes them in one transaction (`Library.Batch.cs`). Whole-world imports and parts (`"wholeWorld"`, `"part"`):
   JSON.md.
9. **Temporary sessions (0147, 2026-12-21):** `cogita_session.host_role_id` may be NULL (then `ends_at` is required);
   `cogita_session_temporary` (hash of the host's secret, the module). See §10 „Prepared session on a page”.

## 17. Build order

1. **Drill on your own library.**
   - Schema as data, with the built-in kinds as the starting schema; merging; versions; the IndexedDB copy.
   - The graph engine with the template palette and the Python node; the checking module and the answer forms.
   - The knowledge kinds and the pending list.
   - Revision graphs, knowness and dependencies.
   - Answers in the storage area; next due; reminders; the Nauka part.
   - Offline practice.
2. **Publication:**
   - publishing modules directly at `#/c/<id>`, starting with revisions;
   - the page modules, the entity page subject and widgets;
   - Ctrl K.
3. **Forms:** learning steps for candidates and classes, enrolment, and seats’ progress in the office list.
4. **Sessions:**
   - the session core and the realtime hub;
   - live sessions with rules and presets, teams, screens and results;
   - group sync and async;
   - calendar and notifications.
5. **Narratives:**
   - flows, looks and narrative templates;
   - the presentation player;
   - characters and values;
   - storyboard sessions, the dialogue look and the exploration map.
6. **Games:** zones, triggers on the service, location blocks, layouts per role.
7. **Contributing** and anonymous counts. Then the legacy code is deleted.

## 18. Settled on 2026-10-15

| # | question | answer |
|---|---|---|
| 1 | Game positions [J2, J3] | The service reads them only while the game runs and deletes them at its end (§11). |
| 2 | Printing [K8, P11] | No printing. |
| 3 | cogita.pl [A2, P10] | Later. |
| 4 | Session core [F23, I3] | Its own core, sharing pieces with chat (§10). |
| 5 | Realtime [I4] | A SignalR hub on the same hosting (§10). |
| 6 | “Own confidence” [K3] | Every writer of the library’s area writes directly (§12). |
| 7 | Characters [H1] | A group of values that changes for the learner during use (§9). |
| 8 | Offline [E9, F21] | Revision offline, saved later; browser cache plus a larger download in the app (§7). |
| 9 | Storage area [E10] | Exactly the way a form reaches its office (§7). |
| 10 | Text in flows [G9] | Titles and labels are flow data (§8). |
| 11 | Generated pages [F20] | One common way to publish modules directly, under `c` (§14). |
| 12 | Knowness [F16] | Saved with the question id and the direction (§7). |
| 13 | Library and Cogita (2026-10-16) | Parallel structures. A library is a collection of books; a knowledge base holds what is learned. A knowledge base references libraries (for references only) and other knowledge bases (for reuse), also in other areas (§2.1). |

## 19. Built so far

**State on 2026-10-16: every step of §17 is built.**
- Migrations `0109_cogita.sql` and `0110_knowledge_base.sql` are applied to the shared database.
- The legacy code is gone.
- Later the same day, Cogita moved out of the library into its own container, the knowledge base (§2.1).

### Where it lives

| part | files |
|---|---|
| Engine (pure, checked without a browser) | `frontend/src/app/cogita/`: `schema`, `graph`, `check`, `knowness`, `cards`, `revision`, `logic` (the one logic, also used by forms and pages), `flow`, `rules`, `game`, `kinds`, forms for adding: `addForm` (model, plan, row order), `addFormText` (pasted lists, problems, description), `addFormBuild` (a form from a kind, “kolejny taki”), `addFormEdit` (editing what is there) |
| Knowledge base on the schema | `store.ts` (`CogitaLibrary`: own entries plus sources), `sources.ts` (opening the sources), `kinds.ts`, `versions.ts`, `files.ts`, `json.ts`, `presets.ts`; the IndexedDB copy in `libraryStore.ts` and `idb.ts` |
| Learning | `learn.ts` (sealed batches, outbox, due), `holders.ts`, `offline.ts`, `python.ts` with `python.worker.ts` (Pyodide) |
| Screens | `LearnView.tsx` (the workspace views **Wiedza** and **Nauka**: the knowledge bases, due, sessions, offline), `parts.ts` (the two parts, their tabs, old addresses), `CogitaHome.tsx` (one knowledge base and the tabs of its part), `KnowledgeParts.tsx` (Dodaj, Schematy, „Ucz się tego”), `LearnPart.tsx` (the view part), `AddFormEditor.tsx`, `AddFormRun.tsx` and `AddFormRows.tsx` (forms for adding and editing in their shape, §2.4), and the editors and players beside them |
| Sessions | `live.ts` (keys, events, SignalR client with polling fallback), `Sessions.tsx`, `GamePanel.tsx`; creating: `sessionDraft.ts`, `sessionCore.ts`, `SessionForm.tsx` |
| Public pages | `parts/cogita.tsx` (definitions) with `parts/cogitaViews.tsx` (loaded only when shown), `pageBase.ts` (the base as this reader may read it — step 8), `PublicRun.tsx` (a keyless revision), `entitySubject.tsx`, `seatLearn.ts` |
| Visibility | `visibility.ts` (who reads, in words; what an item needs when it moves), `BaseWho.tsx` ("Kto widzi" with the move, "Kto czyta" in settings, "Stare kopie publikacji" — `oldCopies.ts`) |
| Schema connections (step 11) | `schema.ts` (`locator`, `placeText`), the template files `templates/cogita/*.json` (since 2026-10-23; before: `schemaStarts.ts`), `fromEntry.ts` (a revision from a sermon), `ViewEmbed.tsx` (a live view inside a text or plan point); `library/BasePicker.tsx` and the cross-store lookup in `libraryStore.ts` |
| Statements (2026-10-23) | `library/blocks.ts` (the block model, thesis, question), `library/statement.ts` (role, answers, what it is about), `cogita/statements.ts` (statement kinds, `@blocks`), `library/BlocksEditor.tsx` (in the entity editor), `library/markupView.tsx` (`StatementCard`, `StatementMarks`), the nodes in `cardPalette.ts`, the presets in `presets.ts`; old kinds in `oldInBase.ts` |
| Quantities (step 13) | `core/quantities.ts` (kinds, units, parsing, SI); in `schema.ts` `fieldKind`, `fieldUnit`, `quantityEnvelope`; in `check.ts` `checkQuantity`; the field input in `EntityEditor.tsx`, the kind choice in `SchemaEditor.tsx`; rows in `addForm.ts`, filters in `selection.ts`; lab readouts `lab/LabFrame.tsx` `labQuantity` |
| Views | `selection.ts` (the steps shared with revisions, the collections' rule, groups, kind axes — `Axis`, `axisValues`, `axisMembersOf`), `views.ts` (the view document, its list, groups, columns, matrix; view ↔ revision), `viewActions.ts` (create here, add to plan, learn), `ViewSteps.tsx` (with `AxisSettings`), `RuleEditor.tsx` and `MatrixGrid.tsx` (headings); on pages `pages/parts/view.tsx` with `viewViews.tsx` (inner views, map), and `pages/partQuery.ts` (state per module in the address) |
| Forms | `LearnStep.tsx`; the step kind `learn` in `steps.ts` and `StepList.tsx` |
| Service | `backend/Api/`: `Library.Cogita.cs` (versions, files, seat reading), `Cogita.cs` (batches, due, reports, the `c/` addresses), `Cogita.Session.cs`, `CogitaHub.cs` (`/cogita/hub`), `Cogita.Game.cs` (triggers, `CogitaClock`) |

### Where it is used

- **Workspace.**
  - Two views on the same bases (2026-10-24): **Wiedza** (`#/workspace/knowledge`: the bases — created here) and **Nauka** (`#/workspace/learn`: due now, sessions, offline practice); inside a base one menu with the sides Learn and Write (2026-12-26, §14.1). Old addresses lead to the new ones.
  - **Ustawienia** holds the name (and deletion after typing it) and **Źródła**: add a library, a Scriptorium or another knowledge base from any area you read.
  - What comes from a source carries its name. It is read-only here, with a link to where it is changed.
  - The alert **Powtórka czeka** and a daily reminder.
  - A revision becomes a daily task. A session goes into the area's calendar with its join link and code.
  - Ctrl K finds entries and documents of the libraries opened in the tab.
  - The starter **Kurs do nauki** creates an area, a knowledge base, the intake, a daily revision, a learners' role and a link.
- **Pages.** Nine modules: `cogita-revision`, `cogita-flow`, `cogita-live`, `entity-card`, `entity-table`, `topic-explorer` (a notice since 2026-10-23), `knowledge-map`, `seat-learn`, and `view` (step 9). They pick a knowledge base (field kind `knowledge`). Later: `cogita-choose` „Wybór nauki” (2026-12-13, below „Choosing how to learn on a page”).
  - In a presentation: the module `question` and the storyboard (§8, built 2026-10-21).
  - The page subject **Wpis z bazy wiedzy** (`entity`).
  - `c/<8 characters>` addresses for pages with one module.
- **Forms.** The step **Naucz się**.
  - The browser of the person with the link measures the knowness and ticks the step at the threshold.
  - The office sees the step in the list. The details are in Postępy.

### Decided while building

- **Schema JSON references** (2026-10-17). A reference field's `to` names kinds by `@ref`, id or name, also kinds further down the same document. Before, it stayed literal, and a schema copied into another base pointed at kind ids that did not exist there.
- **Files across origins** (2026-10-17). The API exposes `X-Epoch` to the browser (CORS `WithExposedHeaders`); against an API without it, a file is opened by trying the held epochs, newest first.
- **Stored entries are not rewritten.**
  - A knowledge base adds the kind question, plus its own (2026-10-23: knowledge and topic are gone). The kinds of the Library (person, work, quote) and of the Scriptorium (text, delivery, project, and the text types) live there and are only pointed at and learned from.
  - Built-in kinds keep their plaintext kind.
  - Own entities are `entity` entries, with their kinds in `_kinds`.
  - A built-in kind can be renamed by a `kind` entry with `builtin`. Its fields keep their shape.
- **Who learns where.**
  - An account learns into the storage area (or its private area).
  - A seat learns into the course area.
  - Without an account, progress stays in the browser. It is taken over after signing in.
- **Anonymous counts** come from runs with a library (account or seat). A public page has no route to the intake.
- **Live sessions.**
  - Answers are sealed to the area intake (without one, to the session key).
  - The host scores in the browser.
  - Joining with a code gives only the answer buttons. The questions stay on the screen.
- **Size.** The Cogita screens, the page views and the learning step are separate bundles. A page without Cogita loads none of it.

### Checks

| check | count |
|---|---|
| `scripts/app-cogita-check.mjs` (part of `npm run app:check`) | 449 (2026-10-24) |
| `backend/Api.Tests` (22 of them for the game rules) | 472 (2026-10-23) |
| `backend/Kernel.Tests` | 122 |

The full `tsc -p tsconfig.json` is clean now that the legacy tree is gone.

### Left open

- **Browser drives only for parts.** The first one plays a presentation flow in Nauka (step 12, headless Edge against a local service). There is still no end-to-end run with `zz-probe-` data for sessions, games or the learning step. The anonymous routes and the SignalR negotiation answer correctly on a local service against the migrated database.
- **Legacy remnants, kept on purpose.** Six content files stay under `frontend/src/legacy/`:
  - `content/pl.ts` with `content/types.ts` and `types/navigation.ts`;
  - `public/content/pl.ts` with `public/content/types.ts` and `rc/lib/rcRoute.ts`.

  The fixture generators `scripts/cogita-home.mjs` and `scripts/presentation-home.mjs` read them. They go in step 3 of the transfer (`documentation/TRANSFER.md`).
- **Where a library is used.** A library does not know which knowledge bases point at it, because the references are sealed in their settings.
- **Browser drives** for the three parts (2026-10-23, outside the repository): `komentarz-api/-browser.mjs` (import `komentarz.json`, write a comment with a table, learn its thesis) and `axes-api/-browser.mjs` (Tajemnica × Obszar); for Wiedza and Nauka (2026-10-24) `parts-api/-browser.mjs`.

Done on 2026-10-17: the dead `package.json` scripts (`api:types`, `rc:*`, `public:check`, `events:check`) and `_reference/` are removed.

### A world in parts (2026-12-10)

A huge world (thousands of towers) loads only the parts someone wants. A part is the `_part` mark an import with
`"part": "<name>"` stamps (the AI guides `dobry-swiat-AI.md` §1.8 and `weltkarte-AI.md` §5b tell how to split).

- **The index.** Doc kind `worldindex`, sealed like every entry; the service sees one more row, never part names,
  tags or ids inside. `cogita/worldIndex.ts` builds it from the world map's model (`worldInputOf` → `readWorld`):
  per tower its part, direct prerequisites, tags and *attached* entries; plus `shared` (what everyone needs) and the
  tag tree. Compact: every UUID once as 22 characters, then numbers (3 000 towers / 15 000 entries ≈ 480 KiB before
  sealing; the entry limit is 4 MiB).
  - Attached to a tower: entries pointing at it directly (questions, slides, details); an entry without a direct
    pointer inherits the towers of whoever points at it. More than `SPREAD` (12) towers → shared.
  - A flow is attached to the towers of what it names (ids or `@name`), with the entries and subflows it names
    (one level). No tower or more than `FLOW_SPREAD` (40) → shared.
  - Tags, templates, settings, views, graphics and anything unowned → shared.
  - Towers without a part go to part `""` ("Without a part", listed last). Parts are never derived from tags.
- **Who keeps it.** `worldIndexKeeper.ts`, only in a writer's browser with the whole world loaded: 45 s after own
  writes, and 8 s after a writer's first full open if it is missing or stale (`at` = newest change, `count` =
  entries). Built only when the world has ≥ 2 parts, ≥ 400 towers or ≥ 5 000 entries (or already has an index).
  Excluded from the course export and from history.
- **Loading a part.** `LibraryStore.setScope(scope)`; `cogita/worldScope.ts` makes the scope: the chosen towers with
  everything attached, the shared entries, and the towers they need from other parts (prerequisite closure, at most
  `OUTSIDE_CAP` 2 000 — only the towers themselves). First sync: the delta since the index (`since=index.at`), then
  the remaining ids (`POST …/entries/pick`). Every sync keeps only scope ids **or ids the index does not know**
  (new entries always come). The device copy of a part has its own IndexedDB key with the scope key. A partial store
  is read-only: save, delete, move, import throw `libraryData.store.partial`; Cogita shows `writes = false`.
  The AI snapshot and the index keeper skip partial stores. `store.peek(kinds)` reads the index and views before
  anything else (`?kinds=`); an old service that ignores `kinds` returns everything, which then counts as the first
  full sync.
- **The picker.** Nauka (`LearnView` → `WorldParts.tsx` `useWorldGate`) asks before the first load when the index
  has ≥ 2 parts and (≥ 400 towers or ≥ 5 000 entries): checkboxes with tower counts, what each part needs from
  others, the estimated share, "Load chosen" / "Whole world". The choice is kept per device
  (`localStorage cg-world-parts:<library>`). A banner offers "Choose parts" / "Load whole world". Wiedza always
  loads the whole world. The public `/library/{id}/open` route has no partial loading.
- **The map.** `mapCore.loadedWorldInput` removes towers outside the loaded parts from the model (like a class slice:
  no path, goal or count leads there). `worldmap/wmParts.ts` draws them grey (dashed) at their stored `worldmap`
  positions, and a dashed outline with the name around each loaded part; clicking a grey tower names its part and
  offers "Load parts…". Map menu: section "Parts of this world".
- **Students.** A class page (`ClassPage` → `usePageBase(library, area)` → `classPlan`) with a class slice
  (`landscape.only` in the class view) loads only the slice's towers (`classTowers`, same rules as
  `subWorldPlaces`) plus their prerequisites grey; no picker, no new keys or roles — only a load/show restriction.
  When the teacher changes the slice, `followClass` rescopes.
- **Check:** `node scripts/app-world-index-check.mjs` (index, scopes, class slice, partial store with a fake service,
  map helpers, and a measurement: 3 000 towers in 20 parts — one part loads ≈ 884 of 15 346 entries, 5.8 %).
- **Open:** the teacher's class tools (`ClassLead`) and other `usePageBase` users still load the whole world; a scope
  is not widened when the index changes during a session (the next open uses the new one).

## Layers: narrative, worksheets, class sessions, media (2026-12-11)

Spec, design, decisions and the summary: [cogita-layers/](cogita-layers/SUMMARY.md). As built:

- **Knowledge model.** A question key `scope` (`base` default | `narrative` | `worksheet` | `class`) and `owner` (doc id,
  `@name` in JSON). `CogitaLibrary.cards()` returns `{cards, problems, context}`: `cards` base only (every scheduler
  reads it), `context` the bound cards, which only their own player gets (`lib.contextCards(owner)`). Base members of a
  group carry `Card.bound`, so a bound answer credits the group (`variants.ts`). Guard 2: `contentOfLibrary(…, {owner})`.
- **Doc kinds** `episode`, `worksheet`, `classsession`, `media` (JSON lists `episodes`, `worksheets`, `classSessions`,
  `media`); shared types and readers `layers/layers.ts`; base help after a wrong answer `layers/baseHelp.ts`;
  one rule set for import, `check_import` and world checks `layers/layerChecks.ts` (codes `layer.*`).
- **Routes** (Nauka → Opowieści, Laboratoria; class sessions under „Starsze”): `…/learn/<base>/odcinki[/<id>[/edytuj]]` (episode player
  `episode/`), `…/arkusze[/nowy | /<id>[/edytuj | /druk[/klucz]]]` (worksheet run, print, answer key `worksheet/`),
  `…/zajecia[/nowe | /<id>[/sam | /edytuj]]` (presenter, self-run, editor `classSession/`).
- **Learner positions**: `episode:<id>` (heard items, asked groups, pending checkpoint queue derived from them) and
  `worksheet:<id>` (finished tasks) — ordinary `position` batches, monotone merge. Context answers carry
  `via: "episode:<id>" | "worksheet:<id>" | "class:<id>"`.
- **Media** (`media/`): pieced sealed files (RCP2 layout, pieces of `pieceFor(size)` ≥ 1 MiB — 4 MiB before 2026-12-25, key HKDF of the area epoch key per file),
  upload/finish/Range in `backend/Api/Library/Library.Media.cs`, played through the service worker `media-sw.js`
  (built from `src/mediaSw.ts` by the `media-sw` plugin in `vite.config.ts`, lands next to `index.html`); offline
  copies when the episode or medium is in `settings.offline`; ZIP package import/export (`mediaPackage.ts`, `zipRead.ts`).
- **Changed world-check codes**: `question.*` skip bound questions; `map.cardsWithoutSlide` only for towers no slide
  leads to, the rest one info line `map.cardsTaughtByUnit`; `map.lineStartsMid` one info line; import group warnings
  (`variantsImport.ts`) compare `about`/`core` over base members only.
- **Checks:** `app-layers-scope-check`, `app-layers-checks-check`, `app-layers-format-check`, `app-episode-check`,
  `app-worksheet-check`, `app-class-layer-check`, `app-media-check`; Api.Tests `MediaChecks`, `WorldChecksChecks` (ZIP).

## Story episodes on flows (2026-12-13)

Spec, design, decisions and the summary: [cogita-stories/](cogita-stories/SUMMARY.md). As built:

- **Binding.** `episode.flow` names an ordinary flow (`"use": "episode"` marks it); such a flow is no tower path: one choke
  point, `worldmap/wmInput.ts` `flowsOf`, drops it for map lines, units, conquest, placement, lessons and the path checks.
  Narrative questions of that episode may be asked in it; known questions are not skipped there. Checkpoints `after: <step>`,
  links from the steps (`story/storyCore.ts`), „listen again” jumps to the latest walked step that linked the failed group.
- **Player.** `episode/EpisodePlayer.tsx` mounts `FlowPlayer` with `story`; read and listen mode, image, video, music
  (ducked), karaoke (plain slide text only — a slide with markup shows as before), speed, −10 s, resume at step and second
  (`story/StoryStage.tsx`, `story/listenModel.ts`, `media/storyAudio.ts`). A video-only slide advances after the video in
  listen mode. Images are media (`media/MediaImage.tsx`, SVG cleaned by `media/svgClean.ts` before sealing).
- **Nobody is named above a slide (2026-12-26).** The key `"speaker"` of a step is still read, kept and exported (`storyCore.ts`
  `readStepMedia`), and shown nowhere: no line above the slide, no portrait, no name on the lock screen; the import does not ask for
  the portrait. In a conversation the text says who speaks ("Anna: …"); one sync span per turn is enough. The `line` step of a dialogue
  is something else and keeps its character.
- **A place name can be tapped (2026-12-26).** `[[Kock|map:51.6417,22.4417]]` (latitude first, decimal point; optional `@12` = zoom and
  words after it = the name on the map: `[[Kocku|map:51.6417,22.4417@12 Kock]]`) or `[[Kocku|map:@miejsca/kock]]` = an entry with a
  `geo` field, shown under its title. Read by the one markup reader (LIBRARY.md), so it works on slides, in the text read along
  with a recording (the spans see only the words), in podcasts, presentation pages, explanations and page texts. A tap opens
  `ui/geo/PlaceLink.tsx` (a window with the lazily loaded map; ×, Escape, back or a tap beside it close it).
  `ui/geo/placePause.ts` holds what sounds: media elements of the page, and the story's own sound through `onPlaceOpen`
  (`StoryStage.tsx` counts it like a checkpoint lying over the story). Closing goes on at the same step and second, also with the rest
  of the wait before a page turns — and stays silent when it was silent. No internet, or 8 s without a map: one line and "Back".
  The import (`placeImport.ts`, also `check_import`) turns names of the document into ids and reports coordinates it cannot read, unknown
  entries and entries without coordinates; it never refuses. A question's own map is not touched. Check: `app-place-link-check.mjs`.
- **What is loaded ahead at a question (2026-12-28, owner).** Only the recording of the step that comes *for sure* is laid ready on the
  silent second element (`listenModel.ts` `sureNext`). At a question, a choice or a condition with several ways out, every slide that may
  follow is opened (up to 8, `prefetch` with `keep`) and none laid ready or started; the answer plays its own. Checks:
  `app-story-ahead-check.mjs` (real player), `app-story-listen-check.mjs`, `app-story-media-check.mjs`.
- **An opinion is a `choice`, not a question (2026-12-28).** A `one` or `many` question without `"correct"` makes no card, so a step that
  asks it is passed over. The import preview, `check_import` and the world check name every such step (flow, step, question, also with
  `"predict"`): `generatorImport.ts` `noCardReason` → `json.ts` `flowIssues`. The step for it is `choice` with `"of"`, `"hold"` and options
  with `"label"` and `"hint"`; `"ask"` replaces the line „Choose the road (1 of 3):” (`false`: no line), `"hideWork": true` hides what waits
  behind an option (`flow.ts` `choiceAsk`; also in a lesson's vote). The player asks with the base's own world (`lib.genWorld()`), so
  questions drawn from entries, named graphics and kits have their card in a story too. Check: `app-step-card-check.mjs`.
- **Questions in a story (2026-12-25).** One calm column everywhere, also in the world's wide full screen (whose two fixed halves
  are for tower runs: `worldmap.css` and `wmRunFit.ts` `RUN_FACE` leave `.cg-ep` out). The check after a story (`episode/CheckpointSheet.tsx`
  `AskRun`, `episode.css`): a header row (count · ↺ „Od początku" · „Zakończ"), then one card as wide as the story: the question
  left-aligned with the answers, answers as wide as the card, „Sprawdź"/„Dalej" at the start, verdict and help below, „Zobacz slajd"
  closing the card (`ContextQuestion` `tail`). Check `app-story-end-check.mjs` part 4 (five sizes, light/dark, four types, keyboard).
- **Import.** JSON first, files optional (S15): media are declarations; files and VTTs are attached in the same import
  (`importPage/MediaFiles.tsx`), later with the same JSON, or in a ZIP; a VTT is read into `sync` at import (`layersImport.ts` `withSyncFiles`).
- **Checks** `story.*` (`layers/storyChecks.ts`, one rule set for import, `check_import`, world checks); segment episodes now
  report a declared medium without a file as `layer.mediaNoFile` (info). Check scripts `app-story-*-check.mjs`.
  Sample world: `frontend/scripts/fixtures/layers-sample.json`.

## Problem-solving workspaces (2026-12-13)

Spec, design, decisions and the summary: [cogita-workspaces/](cogita-workspaces/SUMMARY.md). As built:

- **A workspace is a worksheet** (doc kind `worksheet`, list `worksheets`, import also `workspaces`; no migration): new optional keys
  `brief`, `resources` (text, passage, media, graphic, slides, table, values; `needs` = opened later), `methods`, task `needs` /
  `uses` / `methods` / `content` / `complete` / `weight`, `findings`, `deliverable`. One pure core `workspace/` (`workspace.ts`
  model, `workspaceGraph.ts` DAG + rules, `workspacePlan.ts` cards, `workspaceState.ts` events/verified values/assessment); an old
  sheet reads, writes, runs and prints exactly as before.
- **Graph.** Tasks consume resources and findings and produce findings; independent tasks in any order; locked tasks stay visible
  with only the missing reasons. **Submitted ≠ verified**: later tasks see only verified values (the key once the producing task is
  done), so mistakes do not cascade. Learner state = events in `chapters` of the position `worksheet:<id>`, written at every answer.
- **Assessment** computed per question (first/best: independent, assisted, wrong), per task and by `weight`.
- **Levels and doing it again** (2026-12-26): every finished task has a level (done / without help / without help and without mistakes),
  the best counted try stays; it can be done again at any time, and counts when the repeat begins 24 h after the last counted try; a
  laboratory has the level of its weakest task (`workspace/taskLevels.ts`, `worksheet/run/taskAgain.ts`; DECISIONS `WB-LEVEL-*`, `WB-AGAIN-1`).
- **Learner UI** (`worksheet/run/*`, phone first): tabs Brief/Tasks/Resources/Methods/Notebook/Result, routes
  `arkusze/<id>[/zlecenie|zadania[/<task>]|materialy|metody|notatnik|wynik]`. **Editor** (`worksheet/editor/*`): tabs incl. Graph, live
  checks in the world-check words. **Print** (`worksheet/print/workspacePrint.ts`): old sheets unchanged, extended ones with brief,
  resources, notebook table and a key with findings and the model.
- **Checks** `workspace.*` (one rule set for import, `check_import`, world checks; `layers/layerChecks.ts` over `workspace/`).
  Fixtures `frontend/scripts/fixtures/workspace-sample.json` (physics, chemistry, history, literature), `workspace-broken.json`;
  checks `app-workspace-{core,checks,editor,print,run}-check.mjs`.
- **„Teach me how to solve this task"** (2026-12-13, decisions K1–K14): from a task (also a locked one, and after a wrong answer) a
  personal, minimal path through the knowledge world, then straight back to the task. What the task needs is derived
  (`workspace/teach.ts` `teachNeeds`: task/method towers and groups, its questions' groups and `about`; refined by the task's
  `teach` {remove, basics, depth, off}); towers in prerequisite order (`teachPath`), each with **Check** (`WorldRun`), **Teach me**
  (`teachRoute`: the steps of the needed groups from the tower's flow with explanations and help, else its slides, then one base
  question per group — played by `FlowPlayer`, `worksheet/run/TeachRoute.tsx`) and **Skip**; guided one at a time
  (`worksheet/run/TeachPath.tsx`). Status mastered (world-map rule, `teachLib.ts` `masteryOf`, computed) / learned / skipped; choices
  in the position `teach:<sheet>:<task>`, never in `worksheet:<id>`. The route never shows the task's questions, answers or findings
  (guard + `workspace.teachGivesAnswer`). Checks `workspace.teach*` only for tasks with `teach`; editor `worksheet/editor/TeachFields.tsx`;
  check `app-workspace-teach-check.mjs`, fixture `workspace-teach.json`.
- **Labs** (2026-12-14, decisions L1–L11, the eight imported chemistry labs as test cases): an extended workspace with a brief opens
  once with the whole brief on one page and an optional cover (`brief.image/alt/caption`; open-parts group `intro`), then the **task
  map** (`TaskMap` in `worksheet/run/LabBits.tsx`: levels of `needs`, wraps to the width, a card per task; only when tasks build on
  each other; list one click away, group `view`). Per task an **orientation** (`orient.known/discover/why` + the verified findings it
  needs as statements). Findings carry **statements** (`statement`, `statementIfRight`, `statementIfWrong`; `{{value}}`,
  `{{finding:}}`, `{{material:}}`): the notebook holds the correct conclusion, the own answer stays in `ws:s` and shows small when
  different; after answering, „Added to your notebook” (`ContextQuestion` prop `after`). **Shared materials** `@<sheet>#<resource>`
  from a worksheet without tasks of the same base (`withMaterials`, one hop, read-only). **Images** on brief, task, text item and
  method (`images`), method `kind`/`icon`, kind icons for resources. Pure parts in `workspace/workspaceLab.ts`; checks
  `workspace.findingNoStatement`/`imageNoAlt` (should), `statementPlaceholder`/`materialUnknown` (must); scroll offset kept per
  view. Check `app-workspace-lab-check.mjs`, fixture `workspace-lab.json`, drive `fullpage-drive.mjs` §9.

## Choosing how to learn on a page (2026-12-13)

Page module `cogita-choose` „Wybór nauki” / „Ways of learning” (`pages/parts/choose.tsx`, editor `chooseEditor.tsx`, view
`chooseViews.tsx`; pure model `cogita/choose/chooseModel.ts`, facts per way `wayFacts.ts`, ring/stars/words `WayBits.tsx`, the
full screen `ChooseStage.tsx`, CSS `choose.css`). As built (second version, same day):

- **Ways.** The owner puts concrete ways into the module in his order — key `items`, a JSON list: `"world"` (the base's world
  map: first world view that is not a class sub-world), `"world:@view"`, `"episode:@name"`, `"worksheet:@name"` (lasting name or
  id), `"session"` (below), `"episode:*"` / `"worksheet:*"` (all of that kind, in the base's order), or `{"item", "title", "text", "role"}` with own
  title, sentence and label above the way („Najpierw posłuchaj”; default „Droga 1”, „Droga 2” …). Duplicates count once; at most
  40. The editor (`chooseEditor.tsx`, above the fields) lists the base's maps, stories and worksheets, ↑↓×, stores lasting names.
- **A prepared live session as a way** (2026-12-21). `{"item": "session", "settings": {…}}`: no entry of the base — its settings are
  those of the module `cogita-play` (§10; without `title` and `library`), edited in place (`play/sessionSettings.ts` reads and writes them).
  Several in one module are `session`, `session:2` …; the name keeps its open group game apart. On the stage: play alone (the answers
  count for the learner) or invite a group; the game opens its own window above the stage, leaving closes it like the map. Topics =
  the towers of its questions, ring = known share, stars like the map (3 at ≥ 80 %). It is suggested once half of its questions are known,
  otherwise after everything else. The service lets the module offer a group when one of its sessions allows it (`Cogita.OffersGroup`).
- **Old tiles.** `items` empty: the first version's keys (`tiles`, `view`, `worldTitle` … `worksheetsText`) are read as ways
  (`waysFromOld`: the world with its view/title/sentence; stories/worksheets → `*` with the tile title as role); nothing set at
  all = world + all stories + all worksheets as before. The editor's first change writes `items` and clears the old keys;
  `items: "[]"` means "no ways". No migration.
- **Missing.** A way the base no longer has (or a kind it lacks) is never shown to readers; writers of the base get a note per
  setting place. Readers without access see `moduleDataCogita.v.closed`.
- **Facts per way** (`factsOf`, only stored data, no own storage): map — towers = places of `readWorld(worldInputOf(…))`, a tower
  is "known" when its known share reaches the world's `knownShare` (not conquest: that needs runs), ring = known share of its
  questions; story — towers it names + towers (`about`) of questions of the groups linked by segments, markers, checkpoints, flow
  steps; ring = walked/heard (as in the Odcinki list), open checkpoint questions; worksheet — towers/groups of tasks and of their
  questions; ring = tasks solved. Knowledge per way = known share of its units (a group once, `variants.ts`; band `known`).
- **Stars** (`starsOf`): ★ started · ★★ finished (map: half its questions known) · ★★★ and its topics ≥ 80 % known (map: every
  tower). **Next way** (`nextWay`, a suggestion): continue the most recent unfinished story/worksheet → first unstarted way in
  order (a worksheet only when its topics are ≥ 50 % known: „apply”; otherwise the map first: „prepare”) → the unfinished map
  („review”) → a way with < 3 stars („improve”).
- **Relations** (`relationsOf`, shown in ⓘ and on tall cards): shared towers with every other way; with a map the total is the
  map's tower count („trains 2 of the 3 topics of the map …”); ways without towers compare shared question groups; nothing in
  common says so. When anything is shared ⓘ adds „all answers count for the same knowledge”.
- **Sizes.** Strip: one chip per way (ring, label, name, stars). Block: cards (label, kind badge with its own colour and icon,
  ring, stars, state line, Start/Continue/Once more, ⓘ, „Powtórka” of a finished story) plus the overview (knowledge of all the
  module's topics, stars of all ways, the next way as a button); narrow or crowded: compact cards. Tall: also the strongest
  relation under each card, the reward board (`RewardBoard` compact: the named `rewards` doc, else a page „Punkty i seria”, else
  the base's own) and the learner line. The learner is the page's (`usePageLearner`), answers to `answers`.
- **Full screen** (`ChooseStage`, loaded on first hover/focus): fixed over the page (100dvh, page scroll locked), the app's
  ground tinted with the kind's colour; a slim top bar — ‹ back to the page, label · kind, name, ring + stars, the other ways of
  the module as a switcher (number, icon, name), screen/window (Fullscreen API, only where it exists — phones and the Android
  shell stay full-window), ×. Esc (not inside a field/dialog, not when the content took it) and back leave. Enter/leave slide;
  `Animacje` reduced: fade; off or prefers-reduced-motion: instant. The content (player/run) hangs on its own DOM node that moves
  between the stage and a hidden dock slot, so leaving keeps a story playing: the dock under the cards says „still open” with
  „Wróć na pełny ekran” and ×. The map runs as its own game (`MapStartsFull`, `MapFullLeave` = leave) and closes on leave.
- **Finish panel**: when the open way becomes finished, a panel in the stage — stars (new ones light up), knowledge of its
  topics before → after, points (`RewardBoard` strip), the next way (`nextWay` skipping this one) and „stay”.
- **Full screen elsewhere.** `EpisodePlayer` and `WorksheetRun` wrap themselves in `FullFrame`: a „Pełny ekran” button above them,
  page mode (fixed over the page, page scroll locked) or screen mode (Fullscreen API on the document, so dialogs stay visible;
  without it — phones, the Android shell — page mode). The content is not re-mounted: its DOM node moves between the slot and the
  overlay, so listening, the step and half-done answers continue. Esc (when the content does not use it) and back leave; a
  frame inside a frame (the module, the class presenter via `InFullFrame`) draws nothing extra. Print links of a worksheet are
  hidden on a page (no Nauka there). Check `app-learn-choice-check.mjs`.
- **Only the way, no app around it** (owner, 2026-12-13: „after choosing, only the map/story/laboratory — the left menu must not be
  visible”). The stage, every `FullFrame` in page or screen mode and `Fullscreen` (Modal.tsx) render through a portal host at the
  end of `<body>` and hold `ui/fullPage.ts` while they stand: `#root` (sidebar, top bar, phone bar, the page) gets `inert` +
  `aria-hidden` and `html.wk-fullpage-open` makes it `visibility: hidden` (after the 0.4 s slide-in; back at once on leave) —
  nothing of the app can show through, whatever its z-index. Counted, so a frame inside a stage keeps the app back; on the last
  release the focus returns where it was. Everything opened from inside goes to `<body>` itself and lies above (dialogs and
  pickers through later portal hosts, media viewer, feedback box, reward toasts); `toast()` has its own host above all
  (`usePortal(true)`, `.wk-portal.is-top`). The stage's bar is `.cg-stage > .cg-stage-top` — the story stage's `.cg-stage-top`
  (a grid, `story/stage.css`) used to stack it into a tall column when both were loaded. The class presenter uses element
  Fullscreen (unchanged). Browser drive: `node scripts/fullpage-drive.mjs [shots]` (headless Edge, `mcp/cdp.mjs`).
- **Signs instead of sentences (owner feedback, 2026-12-13, decisions U1–U9 in `cogita-workspaces/DECISIONS.md`).** The sizes,
  stage and bar described above were simplified; where this differs, this holds:
  - *Card* = kind sign (map/story/worksheet in its colour) · number badge (the label/role is its tooltip) · ⓘ · title (2 lines) · ring
    + stars (only once started; the state sentence is the tooltip) · ONE ▶ button that covers the whole card (aria „Start: <title>”,
    tooltip says why it is next). The sentence of the kind or the owner's `text` (visible only on tall cards), size, state, relations,
    „why next” and „Powtórka” live in ⓘ (`WayInfoBody`, `WayInfoActions`). No relation line under cards, no compact variant. Strip
    chips: number, sign, title, ring, stars. Overview: ring · ★ n/m · ✓ complete ways · ▶ next way (sign + title), reward board when tall.
    The „still open” dock is a small chip (sign, title, back to full screen, ×; the sentence is its tooltip).
  - *Stage top* = one slim row of signs without text (`.cg-stage > .cg-stage-rail`): ‹ back to the page, ☰ switcher (only with more
    than one way; `MenuButton` list „n · title” with the kind sign, the open way checked — `switchItems`), screen toggle, ×. The name is a
    visually hidden heading (focus target); no kind/label/ring/stars, no row of ways. The content keeps its own header; the
    workspace's and the story player's own „‹ back” are hidden inside a stage/frame (`InFullFrame`), kept on their own routes.
  - *Workspace inside*: folds (`worksheet/run/Fold.tsx`, the app's `wk-fold`) for the brief (role + one line), phases, resources,
    methods, notebook entries, assessment details, deliverable findings and brief parts; first visit = only the first (tasks: the
    phase of the next task), later = the last opened per group; the last opened tab and task too. Stored in small own positions
    `wsopen:<sheet ref|id>[:<group>]` (learner, merged per key by `mergePosition`), without an account in `localStorage`
    `cogita.wsopen.<library>`, present/preview only in the window (`openParts.ts`). Task rows: number, title, one glyph (✓ done,
    ◐ begun, ○ ready, lock); steps, „k of n ready” and lock reasons in the tooltip and in the task itself. One primary button
    (start / continue / once more). The purpose legend is behind ⓘ.
  - *Tab bar*: icons from `ui/icons` (brief=clipboard `form`, tasks=`list`, resources=`clip`, methods=`bulb`, notebook=`compose`,
    result=`trophy` — new in the set), the word only on the open tab. In page flow it is sticky at the window's bottom edge (full
    width, opaque, safe area) and stands under the content at its end; on the stage and in an open `FullFrame` the workspace is a
    column (content scrolls in `.wsp-scroll`, the bar is its own row) — the old bar floated 0.5 rem + the stage's bottom padding above
    the edge as a rounded island, over the content. Checked in Node (`app-learn-choice-check`, `app-workspace-run-check` §9) and in
    the browser (`fullpage-drive.mjs`: 10 ways, 1400×900 and 400×800, top/middle/end scrolled, reload keeps the last phase).

## World tags (2026-11-22, change package C2/A5)

**Model.** A reference field with `"tag": "up"` (`schema.ts`, editor checkbox in `KindForm.tsx`) names an entry's tags. A tag is any entry such a field points to, plus every entry of the same kind (a new subtag without towers). A tag's own tag fields name its **parent** tags: a network with levels, a subtag may have several parents. A tower carries the tags of its entry and of its block (`"part": "up"`). Pure code: `cogita/tags.ts` (`tagNetwork`: parents, children, level = longest way from a root, `below` = all towers under a tag across levels, `cut` = edges dropped to break circles; `reachableTags`, `tagCount`, `startTag`, `tagList`, `tagSourcesOf`), `worldmap/wmTags.ts` (`worldTags(world)`, once per world; the kept slice). Mistake tags of questions (field `tags`) are a different thing.

**Map.** `worldmap/WorldTags.tsx` (`TagSlicePicker`): the learner picks a tag (a tree with each subtag under each parent; chips to refine; a breadcrumb; each tag "conquered/all"). First only tags with something reachable (available, started or conquered), "+N" and "Pokaż wszystkie tematy" for the rest. The choice is kept per view and learner on the device (`cg-wm-tag:`). Only the slice is built and drawn: `sceneOf(…, {only})` keeps its towers, their blocks, home, the junctions on them and the ways whose both ends are kept; `Scene.ground` keeps the island of the whole world (same layout, empty clearings). A running navigation adds its route's towers. The list of places and "Sprawdź, co wiesz" work in the slice. Worlds with `SLICE_FROM` (400) towers or more open, without a kept choice, on `startTag` (the reachable root with the most started, then available towers, then the smallest).

**Measured** (`gen600t`: 600 towers, 4 565 entries, 67 stories; headless Edge, 1440×1000): one frame of the whole world 3.4 ms, of a top tag (106 towers) 0.8 ms, of a subtag (25) 0.5 ms; with 6× CPU throttling (a phone) 29.7 / 9.3 / 3.3 ms. `sceneOf` 28.6 ms whole vs 2.3 ms for a top tag (Node). Switching a slice re-rasterizes the ground (~200 ms on a desktop); the island and trees are now one path per colour instead of one `fill` per disc.

**Placement.** Gone since 2026-12-26: an old `"explore"` step (also with `"scope": ["@tag/…"]`) imports, stays in the file and is passed over
in the player (`flow.ts` `RETIRED_STEPS`), also when a place was saved on it.

**Import and MCP.** Circles in the tag network are an import warning (`landscapeImport.ts`). The AI snapshot carries `setup.tags` (`wmExport.ts` `tagsForAi`); MCP `get_knowledge_setup` returns it as section `tags` (documentation/MCP.md). Guide: `templates/cogita/weltkarte-AI.md` §5b; format `cogitaDataFormat.kinds.s07Tag`.

**Checks.** `scripts/app-tags-check.mjs` (43, in `app:check`), click path 18 (`wm-click-paths.mjs`, fixture `fixture-tags.json` from `wm-courses.mjs`, which also writes `gen600t.json`), `Api.Tests` (get_knowledge_setup with tags).

## Good worlds: recommended levels, guide, drawing suggestions (2026-11-22, I1/I7/I8/I9)

**Levels.** Every new knowledge base starts with the recommended conquest levels — `RECOMMENDED_LEVELS` (`worldmap/wmRuns.ts`):
2 levels, 75 % `any`, 90 % `one`, `openAt` 1 — written by `createLibrary` (kind `knowledge`) through `cogita/baseDefaults.ts`;
existing bases keep theirs. `one` counts a card right at the first ask or at the one re-ask at the end of the run; `any`
also later (up to `MAX_ASKS` = 4). Levels are never stored (since 2026-12-26 computed from knowness, below, with the setting now in
force), so a change loses nothing the new rules grant: `worldmap/levelsChange.ts` says which old level carries which new one, in the
import preview (a line + a warning) and in the settings card („Użyj zalecanych", `WorldLevels.tsx`).

**Winning and keeping towers: knowness is the one measure** (2026-12-26, the owner; `worldmap/model/`: `evidence.ts` per question group,
`towers.ts` per tower, `world.ts` the incremental state, `legacy.ts` the day of the change). Everything is computed from the stored
answers; about a tower only moments are stored: a guardian gave way (`~gave.<run>.<tower>`), and the marks below.

- **Known** = the knowness of a question group (§6: `knowness.ts`, with the learner's spacing) is at least 10 % (`FORGOTTEN`). It is
  computed from the answers that **count**: every source but the tower's own explanation path, class votes and the preview. A wrong answer
  is 0, a partly right one counts by its knowness. The answers on the own path move only the review clock (`GroupState.due`), so a group
  can be due later on the map than its tower's circle says. A question answered through another one (`covers`, the same `fact`) is known,
  too, but sinks twice as fast and never moves its review.
- **Won** by itself, at any answer anywhere, as soon as enough groups are known **at once**: the world's level rules (75 % `any`, 90 % `one`).
  A tower is won from the level that opens the next towers (`winLevelOf`: `openAt`; without it the last level; without levels the one rule
  of `knownShare`) — won, "the next towers open" and "his guardian holds the banner" are one thing. All groups known at once, or a guardian
  who gave way in the arena, give every level. The level reached stays until the tower falls. Up to the winning level `attempts` does not
  count: enough groups known at once are enough (`wmRuns.ts` `rulesInForce`, what the words say, too); it counts for the levels above.
- **Warns** (`warns`, from `warnsAt`): every group is below 30 %, or it would fall within 24 hours. The calm amber pulse on the map; "what
  fades" in the next step, the situations and the repetitions is exactly these towers.
- **Falls** (`fallsAt`) only when **every** group is below 10 %: one known group holds the tower. It then counts as not won everywhere
  (`phase: 'fallen'`, `faded`) and is won again like any other. In numbers, with the default spacing: 100 % holds for one interval, 30 % for
  12, 10 % for 111. All questions answered once, never again: it warns after three hours and falls after 27 h 45 min. **One** question
  repeated right the next day holds it for about 333 days.
- **A won tower is marked** (`marks.ts`, written only by the open map, `useWorldModel.ts`, everything in one write): `~gave.w<level>.<tower>` =
  it was won at that moment. Whatever changes afterwards — a question added, moved, suspended or removed by the author, a late wrong answer
  from another device — takes nothing away: it falls only when all the questions it now has are below 10 %. If none of them was known at the
  mark, it stays won and warns until one has been known. `~gave.f.<tower>` ends the marks of a tower that has fallen. `~spacing.used` = the
  spacing the towers were computed with: when it differs at the next opening, what was held under the old one is marked as held
  (`~gave.k<level>-<moment>`) and falls at the earliest 24 hours later. A part of the world (the sub-world of a class) only adds marks, never
  ends one. 600 marks are 57 kB sealed.
- **Learned without an account, then taken along** (`learn.ts` `adoptLocal`): the values come too, merged as between two devices; only
  the account's own day of the change stays as it is.
- **The circle** (`TowerState.circle`): how many groups are firm (≥ 100 %), due (10–100 %), unknown (< 10 %); `toneOf`: the colour of the
  guardian (ARENA.md §3).
- **Everything else reads it**: regions, ranks, chapters, the next step, the people of the stories (`person.ts`: they ask what is below 10 %),
  the arena (ARENA.md §2), the box in the Library (`learnHere`), the laboratories, placement and — new — the reviews outside the map
  (`reviewScopeFor`; before, they counted stored runs of their own) through `worldmap/learnerTowers.ts`. `changesOf(world, before, after)`
  names the towers an answer (or the time) has won, raised, lost or let warn.
- **The day of the change.** The learner's first opening with this rule is kept as `~rules.measure` (the earliest of all devices stays; also
  clients from before that day keep and merge it). Everything the older rules had won before that moment — also by a placement, a stored
  run, a sample, a derived tower, and what had already faded — is won from that moment on (`legacy.ts` reads the older rules once more, only
  for what is older than that day). A tower that would fall at once by the new rule warns first and falls at the earliest 24 hours later.
  Questions won without an own answer get a knowness as if answered right then with the interval the older rule had granted (at least a
  day, a placement credit from the day of the change on): they hold for 111 days. A placement credit given later counts the same way from its
  moment.
- Checks: `app-wm-measure-check` (state machine against a second plain reading, random answers, incremental = full, the day of the
  change, 600 towers), `app-world-model-check`, `app-wm-challenge-check`.

**Guide.** `templates/cogita/dobry-swiat-AI.md` = MCP `guide-good-world` (first guide; the MCP instructions name it); the
stories, world map and schemes guides link it and follow it (tower ≈ 4–8 min, two-level example, explanation forms after an
error instead of three copies, review optional, hint ≤ 100 / label ≤ 32 — the import warns, `json.ts` `HINT_MAX`,
`OPTION_LABEL_MAX`). guide-visuals §9: drawings from shapes and 12 suggestions, each read by the app's readers in
`scripts/app-good-world-check.mjs`. Flow edges without `"id"` are kept (`graph.ts`); `explore` needs one edge (`done`, or
`next` read as `done`).

## World check and feedback resolved by import (2026-11-22, I2/I6)

**World check.** `cogita/worldChecks.ts` (pure) checks a base against `guide-good-world` and returns findings with a code,
a weight (`must` / `should` / `info`), the entity, tower and path with lasting names, the step and a fix hint; it blocks
nothing. Writers see it in Import → „Do zrobienia" → „Kontrola świata" (`WorldChecksPanel.tsx`); AI assistants get the same
list from MCP `get_world_checks` (since 2026-12-06 computed in the writer's browser with the AI snapshot, `setup.worldChecks` in `aiSnapshot.ts`, and only filtered and paged by the server; the bundle `importCheck/server.ts` `recreatioWorldChecks` under Jint remains the fallback for small old snapshots).
It reuses the map's model (towers from the `"style": "world"` view, lines and tickets from `linesOf`), the story path
(`storyPath`: slides and questions in a row per part, help steps never count),
the import preview's flow messages (`flowIssues`, now exported with the flow and step), `pathWarnings`, the slide,
generator, drawing, landscape and cross-world lints, and the map's notes for authors (`map.*`). Its own codes:
`question.flash` (must), `question.noExplanation` (a form without options and without "explanation"), `question.noExplainSlide` (a tower question without "explain"), `question.noCovers` (info, 2026-12-24: from 12 own questions on, none names "covers" — the arena asks every question), `path.wrongSameAsRight` (a question step whose `wrong` reaches the `right` step, without `onWrong`/`retry`), `path.helpRepeatsMain` (a remedial step showing a main-path slide of the same flow) — all should, 2026-12-06 — `question.untaught` (no slide teaches the tower or a tower in its base; info when the base has
presentation stories, whose scenes it cannot see), `question.noTower`, `question.noFeedback`, `tower.noCore`,
`tower.longConquest` (2026-12-26: the tower takes > 6 minutes — every unit, a group or an ungrouped question, once × 30 s × `questionWeight`; before: > 12 units), `tower.longestCorrect` (> 30 % of ≥ 4
`one` questions), `slide.long` (> 130 words of `blocks`/`markup`; info since 2026-12-06 — story slides may be longer; `tower.positions` was removed: the app shuffles the options),
`path.severalTowers` (per branch), `path.slidesInRow` (> 5) and `path.questionsInRow` (> 2) — both info and only hints at the rhythm since
2026-12-26: their words name no number to keep, the thresholds are in the code; `path.roads` (every choice of a path info, more than 3 options should),
`path.emptyChoice` (should, 2026-12-26: a `choice` or `chapters` step with one possibility or none), `path.repeatsAtEnd` (2026-12-20: a `review`
step, or a question / another one of its group that the path already asked, at its end), `path.noQuestions`, `line.ticket` (the unit requires a tower outside the first tower's base),
`fork.labelLong` / `fork.hintLong` (the preview's own sentences about them are dropped), `mistakeTag.noHelp` (no
`byTag`/`wrong:<tag>` in the path that asks it; since 2026-12-10 only for questions of the main teaching line —
`teachingSteps` in `worldChecks.ts`: not remedial steps, not the opening try reached before any non-remedial slide;
since 2026-12-20 the last questions of a path count too — they belong to its last portion; a flow without slides counts every question), `mistakeTag.nearDuplicate` / `mistakeTag.usedOnce`, `tag.usedOnce` /
`tag.nearDuplicate` (map tags), `levels.standard` (info, compared with `RECOMMENDED_LEVELS`), `feedback.open`.
**2026-12-26 (the new guide).**
- `question.centre` (should, `questionCentre.ts`): the right option of a `one` question is the centre of variations of itself. Parts are
  words, names (words with a capital side by side are one part) and numbers with their unit; where every option is one quantity, its
  digits, power of ten, sign and unit (whole numbers below 100 count as a whole). Parts in every option fall out. It speaks only when the right
  option has two or more shared parts, every wrong one has fewer, at least two wrong ones keep one part and change another, and at most one part
  of the right one is its own — so full grids, "A and B / only A / only B", ranges cut in three, prose and formulas stay silent. `many` is left out:
  several right options share parts naturally; what gives them away is `tower.sameCount`.
- `tower.sameCount` (info): from 4 `many` questions of a tower on, 80 % of them have the same number of right options (none counts as a
  number; questions with `show` are left out).
- `question.foreignFields` (should): a field that belongs only to other forms (`QUESTION_TYPES`) still carries something; the fix writes the
  `null`s for the next import. A `drawing`, unknown fields, empty values and switches that are off do not count; `flash` is not looked at.
- `region.noQuestion` (info, `regionsWithoutQuestion` in `worldmap/regions/rgChecks.ts`): regions of `mapHints` at any depth without
  `"question"` whose first story (the chapter's, the hub rule of `rgHubs.ts`) has none either; one finding with the list.
- **How a region is built** (`worldmap/regions/rgForm.ts`; guide-good-world 1.8c): a *chain* (each tower needs the one before) or a *set*
  (towers side by side on a shared base). `mapHints.regions[].build` / `.base` say it; without `build` it is detected: enough prerequisites
  inside (`LOOSE_PER_TOWER`) → chain, else `SET_SHARE` (80 %) of the towers share one direct prerequisite → set, else chain. Map checks
  (`rgChecks.ts`): `regionLoose` for chains only, `regionNoBase`, `regionBaseUnused`, `regionChainByOrder` (a question). Detection changes only
  the checks and the count in `world.dimensions`. A **written** set also changes the map (`rgPlace.ts`: the base at the entrance, the others a
  fan in the order of the list; over 20 towers it is cut along the list) and the order of learning (`model/advice.ts`, `model/nextStep.ts`: the base
  first, also when it stands outside, then the list). Chains keep their places: `"build": "chain"` does not even change the island's hash.
  Check: `scripts/app-wm-region-form-check.mjs`.
- `explore.retired` (info): flows that still have the step of the old placement test; the fix points to the arena. Like `paths.retired`.
- `laboratory.noCheck` (should) was `fortress.noCheck`: a task is checked by a question with a right answer or by a goal / check / criteria on the
  bench; no question group is needed (a missing one is the info `layer.boundNoGroup`). `AiMcp.WorldChecks.cs` `CodeNow` reads the old name in old
  snapshots and in the `code` filter as the new one. `workspace.benchNoAlone` is gone: no rule asks for a task done alone.
- **Lessons are free:** a flow with `"use": "lesson"` meets no `path.*` rule, no `line.ticket` and no `mistakeTag.noHelp` (help it gives still
  counts); a tower only a lesson leads to is `question.noPath`.
- A `many` question with `"correct": []` has a right answer ("None of these", `noneRight`); a bound one without a group stays a vote.
- A question with `show` makes a card per statement or pair (`<question>:<variant>`); the check reads them all as that question.

`map.unreachableSteps` (2026-12-10) means no way at all from the start over any exit (choice options, wrong/wrong:<tag>, partial,
retry, the steps `onWrong`/`retry` expand to, and through the help) — not "off the drawn line". The import preview names an
entry it brings by its new text (`flowIssues` label), and checks an `explore` step's `targetLevels` against the
`levelsSetup` of the settings in the same document (otherwise the levels the base defines).
Check: `scripts/app-world-checks-check.mjs` (a world built to fire every code; the server bundle finds the same; section 4:
the Fizyka shape gives no false `mistakeTag.noHelp` / `map.unreachableSteps` / levels / stale prompts; section 6: the rules of 2026-12-26,
with good and bad options for `question.centre`).

**Feedback resolved by the import (I6).** A course document may carry `"feedback": [{"id", "state": "done", "note"}]`
(`feedbackImport.ts`, called from `planImport`): each known item becomes a change of its `feedback` document (state,
note, `doneAt`) — listed in the review with its category and target, accepted by default (`ImportChange.resolves`), saved
in the same all-or-nothing save; an unknown id is a warning; `"state": "open"` reopens. The note is shown at the speech
bubble and in the snapshot (`feedbackForAi` → `get_feedback`). The server's import check restores the snapshot's feedback
(`restoreBase`), so it sees the same ids. Check: `app-import-check.mjs` §9.

## Class (2026-11-22, change package Part B)

A lesson is a story played together — no parallel structure. Code: `cogita/lesson/` (`lessonTally.ts` pure, `LessonHost.tsx`,
`MapClassTools.tsx`, `lessonApi.ts`), `FlowPlayer` prop `lesson`, `Sessions.tsx`; migration **0144** (session kinds `lesson`, `task`).

- **Who leads (B1/B2):** admin of an area that holds this base (key `base-<id>`, class or course) or admin of the base's own area.
  Only they see the ⚙ menu's switch „Prowadzę / Uczę się" (per device). In teacher mode a tower, path or fork shows
  „Prowadź tutaj" and „Zadaj" instead of the learner's buttons; the leader plays with `learner = null` (nothing counts for them).
- **Lesson (B0/B5/B6):** a session of kind `lesson` in the class area, config `{title, parts:[{flow, start?}], showVotes, thresholds}`
  (several stories in sequence; a story marked `"lesson": true` is listed first). The player reports every step (`step` event with the
  slide entity); a question opens a vote (`question`, round), a choice or chapters a poll (`poll`); students answer (`answer`, sealed for
  the class intake); the leader sees the distribution live with the named errors (question `tags`), closes (`reveal` / `pollend`),
  may start a second round, and continues with the class answer — it goes through the flow like a learner's answer (`wrong:<tag>`,
  run log for `session`/`lastAnswer`). Class answer: most frequent option; typed answers right only with a majority. Hint 70 % / 30 %
  adjustable. Who sees the distribution: leader setting, default after closing. The projector (`…/sesje/<id>/ekran`) never shows names.
- **Students (B3/B4):** „Przedstaw się" asks first name, surname, class, school and a required consent; the seat's name carries class and
  school; the personal link (`#/seat/…`, no password) is shown once to keep (`OwnLinkNote`). A student's first-round vote is recorded in
  their own progress (account: learner targeted to the session's area; page/link: the page learner) — second rounds do not count again.
- **Assignments (B7):** a session of kind `task` (target tower | trail | review + class area + `ends_at`). Students see them on the map
  (list + pennant); done is computed from progress (`assignmentState`), never stored.
- **Class ↔ world (B8):** the class's tools have the course's „Bazy" tool (students = the class's `students` role).
- Checks: `scripts/app-lesson-check.mjs` (30), `Api.Tests` CogitaChecks (kinds); LocalDB drive: session scratchpad `b/drive.mjs` (38).

### The teacher's desk (2026-12-26)

The lesson is led with one thumb: on a phone (under 900 px) or with `?desk` in the address, `Sessions.tsx` shows `lesson/desk/LessonDesk.tsx` instead of the wide layout (`LessonHost.tsx`; each has a way to the other).
Both stand on the same engine, `lesson/useLessonEngine.tsx` (the hidden player that walks the story, the open vote, jump, back, leave out, stop, go on). From top to bottom: two live pictures — the big screen and a pupil's
device, the real views fed from the stream —, the vote with its bars, the notes for the teacher, all steps (✓ done, ● now, ○ to come, – left out; the ways of a choice under it, the one taken is open), and below Back · Map · Next.

- **A lesson with a class** (`lesson/startClassLesson.ts`) is the class's running follow session whose `config` also carries `parts`: the pupils' devices open by themselves, the map of the world is one tap away. No new kind of session.
- **Left out** (`config.skipped`, "flow:step"): the lesson walks past the step, a question counts as answered right for the way on. A choice cannot be left out.
- **Stop here** = `paused`; go on = running, at the last step of the stream, on any device. A jump back to a step whose vote is closed shows its result; "Vote again" opens a new round.
- **A lesson with a code** waits with its code and QR code in view, on the desk and on the big screen, whenever it does not run; stopped halfway it stands under "Lessons" again. On the world map "Lead here" with a class starts the same class lesson; only the base's own area makes a lesson with a code.
- **Back** goes to the step the class came from, not to the one before in the story.
- A device that has just opened (or gone on with) a lesson is ready before its player has reached the step of the class: "Next" tapped in between is kept and done on arrival (`onArrival` in `useLessonEngine.tsx`).
- **Letters**: the question carries the `order` of its options; a device with the code alone answers with `letter: true`, and who counts turns it into the option (`lesson/letters.ts`).

**Notes for the teacher**: the key `"teacher"` in the `config` of a step, and at the top of a flow for the whole lesson (`lesson/teacherNotes.ts`; a text, or `say`, `expect`, `misconceptions` [{`when`, `meet`}], `background`, `sources`).
Shown on the desk and in the author's editor (`NotesEditor.tsx`), nowhere else: not in the stream, not on the big screen, not on a pupil's device, a public page, in the search or a print for pupils. They are hidden, not sealed apart: whoever
reads the base has its key, so nothing personal and no secret belongs into them. Whoever writes a graph out for others calls `withoutNotes`; a new file that reads the notes must be named in the check.

Checks: `app-lesson-desk-check.mjs` (order, letters, config, and a whole lesson led at 390×844 in a real browser), `app-teacher-notes-check.mjs` (format, round trip, and a marker word through every way out).

### The pupils' devices in a lesson (2026-12-26)

`follow/FollowScreen.tsx` decides, `follow/followView.ts` (pure) says what stands there. The picture belongs to the device: nothing a pupil does there moves anybody else's.

- **A question comes by itself** and goes away again when it is closed. In between: **"Look to the front"** (`PupilFront.tsx`) as long as a big screen is open (`big-screen`, `bigScreen.ts`), otherwise what the big screen would show. The teacher can say otherwise (⋮ → Pupils' devices, `follow-pupils`).
- **"Show it here"** takes the big screen onto the own device: a slide is enlarged with two fingers or − and + and moved (`lesson/ZoomView.tsx`), the map is moved as always; "Look to the front" goes back.
  On a map the class looks at together there is "Move the map myself"; nothing of the learner's own map opens meanwhile, and "Follow the teacher again" brings back the teacher's picture (a lesson led from the desk has none: the map as it opens).
- **An answer is never lost** (`follow/keptVotes.ts`): it is sealed at once, lies on the device until the service has it, under the same number every time; after a reload the question shows it as given. When the teacher shows the result, the first round of a question about
  a tower counts for the pupil, once, also after a reload, and also when the lesson ended while the phone was away (then at the next visit). A prediction, a second round and a question of the class do not count, as before.

### On their own, together (2026-12-26)

⋮ → **"On their own"** on the desk (and the same in the wide layout): this story from here or from its beginning, a laboratory or a tower of the step, anything else of the base (`lesson/desk/ownThings.ts`). One tap, and every device opens it in the own player with the own learner
(`follow/OwnRun.tsx`): whoever has a place goes on there, the others begin where the teacher said. The big screen shows the title and how many are done, no names.

- It is the known word `follow-mode { mode: 'path', run }`; `run` may carry `episode`, `lab`, `arena`, `resume`, `title`. No new kind of session, no change of the service.
- **Where each one is** (`lesson/desk/DeskWho.tsx`): not begun, on the way (furthest back first), done; "away" after a minute without a sign. The device sends `progress { participant, what, id, step, done, total, state, at }` sealed for the teacher (`follow/pupilWhere.ts`), at most every 5 s: the place,
  never an answer. A tap on a step shows it; "Show this step at the front" calls all back to it.
- **"Back to the front"** is one button: `follow-mode { mode: 'mirror' }`. The players close as with ×; the place of a story, a path and a laboratory is the learner's, the run through a tower lies sealed on the device (`follow/sealedNote.ts`). "On their own" again goes on exactly there, also after a reload
  or with the phone closed in between. The lesson stands where it stood; no vote is opened a second time.
- **"Teach this story"** stands on a story of the world map while the map is used for leading: it opens the preparation of that story.
- The website of before beside this one: shows the slides, lets answer, opens the same story from the teacher's step, and shows the map for a laboratory or a tower.

Checks: `app-own-together-check.mjs` (the rules; and desk, big screen and two pupils in one real browser over a service that is the page itself, `scripts/harness/ownTogether.*`; `OWN_SHOTS=<folder>` keeps pictures, `OWN_MORE='dark=1'` or `'lang=de'` the same in the dark or in German), `app-follow-check.mjs`.

### Lessons and their preparation (2026-12-26)

The page **Lessons** of teacher mode (`lekcje`, `lesson/prepare/LessonsPage.tsx`): what runs or was stopped halfway ("Go on at: …"), what is prepared (one tap starts it), the stories that can be taught (those for both and those only with a
teacher, and flows with `"use": "lesson"` that belong to no story), and "Older": plans of the old planner, units, class sessions.

- **Preparing** (`lekcje/<story>[/<prepared>]`, `PreparePage.tsx`): for whom (a class one leads, or the base with a code), which stories in which order, what is left out, where a story begins, who sees the votes. It says what is missing (`ready.ts`), and never stops anybody from starting.
- **Going through it** (`Rehearsal.tsx`): the desk of the lesson over a stream that lives only in this tab (`useRehearsal.ts`): both sides of every step, the notes, every question to try. Nothing is sent, nothing counts. Whoever writes in the base writes the notes here too.
- **Saved** as before the lesson planner's plans: a paused session of the class's area without a code (`lessonApi.ts` `savePlan`), its `config` sealed under the area's key; a plan of the old planner has `plan` in it (`isOldPlan`), a lesson with a class `follow`. After the first "Save" every change is kept by itself. For another class a preparation of its own is made.
- **Started** (`work.ts` `startPrepared`): a class → `startClassLesson`, the base → `createLesson`. The preparation stays for the next time. When another lesson runs in the class, the teacher is asked and that one is stopped where it stands. The same start stands on the card of the class (`ClassStart.tsx`).
- **On paper** (`LessonSheet.tsx`): for the teacher with all notes and right answers, for the pupils without any; the same numbers and letters on both.

Check: `app-lesson-prepare-check.mjs` (the rules; and in a real browser over a service that is the page itself: prepared, gone through, started on another device, both sheets, what the service was given).

### A class from a base, joined by QR code (2026-11-22)

Whoever can let people into a base's area (or has a public base) makes a class for the base: Nauka → „Klasy" (teacher mode) → „Nowa klasa" (since
2026-12-25 the class blueprint of People & Groups, see „A class is a group" below) → the QR code opens, full screen for the projector,
with a live count of who joined. No new structure — `cogita/classes/`:

- **What a class is** (`classes.ts`, pure part `classModel.ts`): an area (kind `class`, under the base's area so its data controller
  applies) with the role „Uczniowie" (`students`, reads the class and the base), Przyjęcia read by the teacher, the base remembered as
  `library:base-<id>` (like a course — the map's leader switch finds it) and an access link giving the students role (`link:class-join`)
  whose aim is `#/workspace/klasa/<class>/<base>`. „Nowy kod QR" revokes the old link (who joined stays); „Zamknij dołączanie" too.
- **Joining** (`ClassPage.tsx`, also without sign-in — `App.tsx`): three ways — „Załóż konto" (easiest: name, login, password, consent;
  the account is created, joins and gets the small workspace), „Mam już konto" (sign in, join, keep one's workspace), „Bez konta" (name +
  consent → a person of the link; the personal link `…/klasa/…?miejsce=` is shown to keep and reopens the class on any device).
- **Learning** — the class page shows the base's world (the page module „Widok", Krajobraz) as the account or the person; answers go to
  the class. In the Nauka of the base a student's answers go to the class too (`CogitaHome` `useClassArea`). „Twoje postępy" opens the
  own progress.
- **The small workspace** (`shell/LearnerShell.tsx`): only Nauka, the class pages and Language/Appearance/Security; a start page
  (`LearnerHome.tsx`) with a running lesson on top, „Twoje klasy", tasks with deadlines. Chosen per account (prefs `shell`, sealed, plus
  this device); „Pełna wersja aplikacji" ↔ „Tylko nauka (widok ucznia)" in both menus.
- Checks: `scripts/app-class-check.mjs` (11); LocalDB drive session scratchpad `cl/drive.mjs` (22).
- **A class is a group** (2026-12-25, Cogita order package 5). Cogita no longer makes classes (`createClass` is gone). „Nowa klasa"
  opens People & Groups' „Nowa grupa" (`groups/NewGroup.tsx`, prop `preferred="class"`) with the class blueprint chosen, under the
  base's area when I lead it; when the group is made, `attachBase` (`classes.ts`) gives it the base in the same flow, and the QR code
  follows when the group window closes. Groups I lead in which a position learns, without this base, are listed as „Użyj tej bazy w
  <grupa>" — one tap. The plan is pure (`classModel.ts` `attachPlan`): remember `library:base-<id>` (like every class); for a base in
  another area (`share`) the learning role AND the lead role (teachers) read the base's area; the intake is sealed for the lead role
  (an intake for someone else gets a second envelope, `shareIntake`); ONE code: a live `class-join` stays, else the group's own
  link of the learning position gets the class page as its aim and becomes `class-join` (same token as on the group's done screen),
  a new link only if none is live and only by someone who leads the learning role. Nothing else is created.
- **Who learns** = the group's learning role (`learnersOf` → joint 10 `learningRoleOf`), else the old `students` key. In a blueprint
  class only who holds that role learns there (`learnsIn` — parents read the class but their answers do not go to it). Roster,
  renewing the code (new link first, then the old revoked), deletion and the answers' class use it; sessions, lessons, contests,
  `learn_batch`/`learn_due` are unchanged.
- **Every teacher sees the progress:** `Progress.tsx` opens the intake through any envelope (`openIntakePrivate`), so whoever got
  the teachers position (its link or „add to this role") sees the pupils in Klasy → „Postępy" of the base. The „Klasy" console itself
  stays for who writes the base; a co-teacher cannot show or renew the code (the link is held by its maker's person).
- **Old classes** keep their data and work as before (no group document → `students` key; listed, joinable, progress shown, never
  offered for attaching). Checks: `scripts/app-class-group-check.mjs` (23); LocalDB rehearsal of „done when" (blueprint class →
  attach → pupil joins by the code → creator and a second teacher both see the pupil's answers; an old class beside it).
- **Part of the world** (2026-11-24, `classes/subWorld.ts`, editor `SubWorldEditor.tsx`): what the class sees on its map — the whole
  world or a part: tags (with subtags), single towers and, by default, everything they require. Stored as a view in the BASE (every
  student reads the base, also without an account; the class area's keys they do not): a copy of the base's world view with
  `landscape.only = {tags, places, withBase}` and `forClass: <class area>`, named „<class> — świat"; „Cały świat" removes it.
  `ClassLearn` shows `classViewOf`; lookups of "the" world view skip class views (`isClassView`). WorldLandscape builds the world
  twice — whole (to know tags and prerequisites), then from a cut input (`restrictWorldInput`): towers outside are not in the model,
  flows reaching one are dropped, so the guided way, goals, reviews, signs and counts never point outside. It orders what the class
  sees; it locks nothing (the base stays readable in the Nauka). Checks: `scripts/app-subworld-check.mjs`.
- **Chosen on the map** (2026-11-24, `worldmap/ClassSelect.tsx`): ☰ → „Widoczne dla klasy…" (who writes the base and leads classes of it)
  or „Wybierz na mapie" in the editor (hand-off via sessionStorage `cg-wm-select`) opens selection mode on the whole world, in every
  view mode (normal, full screen, page): a click toggles a tower, a path section (one branch of a fork alone), a fork (all its
  branches); „Ukryj całą opowieść" the last story; Wszystko / Nic / Cofnij / Zapisz / Anuluj. Hidden things stay drawn —
  towers grey (`lit`), sections grey dashed (`hiddenLanes` in WorldPillars). Showing a tower adds its
  missing prerequisites (said in a note). The model is `landscape.only` with `hidePlaces`, `hideFlows`, `hideSections`
  (`{flow, step}` — the section's first step); `classWorldInput` is the ONE computation for the class page and for
  the preview while choosing: `pruneFlow` drops everything from a hidden step on (a choice keeps its numbering via `_dropped`, a
  choice without options or a cut trunk becomes an end, a detour into a vanished story is skipped), a tower outside cuts only the
  sections to it, then `restrictWorldInput` as before. The list editor keeps the map's exceptions.

### A session for a class (2026-12-06)

Nauka → „Na żywo" → „Sesje" → new session → „Dla klasy" (my classes of this base; also from the class card, tab Lekcje → „Nowa sesja dla klasy",
`…/sesje/klasa/<class>`). No new structure: the session (live, async, story) is created IN THE CLASS AREA, without code and link by
default (both stay optional for others).

- **Students** (`classes/ClassSessions.tsx`, on the class page): every 4 s the open sessions of the class (account: its sessions; a
  person without account: `seatSessions`); the session key is derived from the class key (ring, or `seatAreaKeys` of the seat; the
  wrapped key the host delivers every 15 s is the fallback); the student joins by itself with their name (`join`, sealed for the class
  intake, once per device) and takes part in place (`SessionPlay autoJoined`): a live session open at once, async/story on tap; after
  the end the own result until dismissed (≤ 3 h). Lessons keep their own ways (`follow/`, `unit/`, the lesson link).
- **Teacher** (`classes/ClassRoster.tsx` in the session host, room mode): every person of the class — connected now (green), in the
  session (blue), not here yet (grey); answered the current question; points (live) or answers/right; people from outside the class
  (code) listed apart. Pure parts in `classSessionModel.ts`; check `scripts/app-class-session-check.mjs`; LocalDB drive session
  scratchpad `cs/drive.mjs` (24).

### Planning a lesson (2026-11-22, I11)

From a class card („Zaplanuj lekcję") or from the map in teacher mode („Prowadź tutaj" → „Zaplanuj dłuższą lekcję"):
`…/klasy/<class>/plan` (saved plans), `…/plan/nowy[/<tower>]`, `…/plan/<plan>` — `cogita/lesson/LessonPlanner.tsx`, pure part
`lessonPlan.ts`, the world as the map builds it `lessonWorld.ts`.

- **Start** (home, a tower, or a step of a path) and **target** (a tower). The route is the guided route („Prowadź mnie tutaj",
  `wmPlan.ts`) for a class at zero that already has the start tower and everything below it (`classState`, the tour's simulated
  learner) — the real progress of the students is not read (it is sealed per student; a lesson should fit the whole class).
  Each travelled story once (`path`, the first section from its beginning, a later one from its start step), each conquered tower
  (`tower`); reviews fall away.
- **Edit**: untick (stays visible), add (a path, a deepening called by a path of the plan, a tower), move ↑↓ (a warning when something stands before what it needs — `planWarnings`, no ban), remove what was
  added. Per tower: „tylko ścieżka" or „ścieżka + wieża" — the class answers the tower's questions (≤ 12) together.
- **Parts of the lesson** (`lessonPartsOf`): a path → a story part `{flow, start?}`; path + tower → a questions part
  `{questions: [card keys], tower?}` played by `QuestionsRound` in `LessonHost.tsx` with the same votes, distribution and class
  answer (B's tallies; students' first-round votes count for their progress, B4).
- **Storage, no new structure**: a saved plan is a lesson session in the class area without code and link, held `paused`
  (`lessonApi.savePlan`, `isPlanSession`); its sealed `config` carries the parts and the plan (`plan`: start, target, items). „Zacznij
  lekcję" creates a NEW lesson session with the same config — the plan stays reusable; „Kopiuj" saves a copy; plans never appear among
  the sessions to join.
- Checks: `scripts/app-lesson-plan-check.mjs` (28, Bosko shape); LocalDB drive session scratchpad `w4/drive.mjs` (19).

### A unit over several lessons (2026-11-22, Homer spec)

A unit is a doc kind `unit` of the base (course JSON `units`, see JSON.md) — lessons, an ordered list of stages (core / flex /
close, minute range, modes P V R I O Q X, led or individual, fixed or free order, items, bonus items, `skipIf`). Code: `cogita/unit/`
— `unitModel.ts` (pure: read, import problems, where the session stands, console rows, homework, resume target, recap, report),
`unitSession.ts` (events, creating the session), `UnitHost.tsx` (console), `UnitPlay.tsx` + `UnitItems.tsx` (phone), `UnitScreen.tsx`
(projector), `UnitStart.tsx` (Nauka → „Klasy" → class card „Jednostki" → `…/klasy/<class>/jednostki`).

- **One session for the whole unit**: a `lesson` session in the class area (`createUnitSession`), config `{title, unitId, unit, parts: []}`
  (the unit as it was at the start; teacher edits travel as `unit-plan` events). `running` in a lesson, `paused` between lessons (with its
  code, so never taken for a saved plan), `finished` at the end; the same code and QR throughout. Sessions.tsx routes a lesson whose
  config carries `unit` to the console / projector / phone.
- **Events** — teacher, sealed with the session key: `unit-stage` (open a stage), `unit-item` (the current item of a led stage),
  `unit-look` (everyone looks at the screen), `unit-results`, `unit-end` („Zakończ lekcję": the close stage opens), `unit-pause` (between
  lessons), `unit-resume` (next lesson + recap question ids), `unit-plan` (order, skipped, added items, extended minutes), `unit-wall`
  (approved prompt answers, no names), `unit-poll` (poll counts, before/after). Students — sealed for the class intake, only the teacher
  opens them: `progress` `{participant, stage, item, what start|answer|done, step, result right|wrong|partial, tag, predict, lines}` (no
  answer text; `lines` = the chosen line numbers of a `lines` reading question, for the heat map), `help`, `prompt` (open answer ≤ 80 or a
  poll choice). Votes of led stages stay `question`/`answer`/`reveal` (LessonHost, `parts` prop). Backend: `progress`, `help`, `prompt`
  are participant kinds (`Cogita.Session.cs`).
- **Phone**: joins once (account name, no form; remembered per device). Only the current stage: led → follows the teacher
  (`LessonPlay`), prompts and polls answered on the phone; individual → the items in self-study order („2 z 3", free order = a list), then
  „Dobra robota. Poczekaj na klasę." with the bonus items — never the next stage. „Potrzebuję pomocy"; „Wszyscy patrzą na ekran" covers
  the phone. Reports that cannot go out wait in an outbox on the device (`unit-outbox`) and are sent later.
- **Done = own progress**: an item done is the learner value `~unit.<session>.<item>` (`Learner.keepUnitDone`), so homework is right on
  every device; a led item counts as done for whoever was there when the teacher moved past it inside the lesson.
- **Between lessons** (class page, small workspace start page, the session itself): each student sees exactly their unfinished core
  stages of the lessons held (homework, before the next lesson) and the flex stages as optional; playable alone, reported as progress.
- **Console**: time against the range (amber over), remaining core minutes, students × items (not started · working · done · waiting ·
  stuck · help), stuck = `stuckWrong` wrong answers to one question (default 2) or `stuckMinutes` without progress (3), „18 / 26 gotowe",
  top error tags (predictions never), help requests, open answers with hide toggles → „Pokaż na ekranie", poll bars → „Pokaż wyniki",
  the plan (open now, ↑↓, +5 min, skip/unskip, add a path or a prompt, `skipIf` hint from the votes of the named stage), „Zakończ
  lekcję" → close stage → „Koniec lekcji — zadania domowe" → „Wznów": recap = the 2 exit-ticket questions with the most errors (a led
  stage `R<n>`), then the first core stage still open for ≥ `resumeShare` (50 %) of the class, else the new lesson's first stage.
  Stage report (finished, median time, top tags, who still has it).
- **Projector** (`…/ekran`): led stages through `LessonScreen`, the join QR in the corner while the class votes, „18 / 26 gotowe" for
  individual stages with the heat map of the last answered `lines`/`span` reading task (progress carries `lines` + `card`), the open-answer
  wall and poll bars only after the teacher releases them — never a name. Every session projector is a full-screen layer
  (`.cg-projector`, no workspace frame, text from ~28 px at 1080p).
- Not built here: ranking in a quiz (off), deleting single prompt answers (they go
  with the session: „Usuń" removes the session and its events; answers to questions stay in the learners' progress).
- **Group work** (2026-11-24, `unit/groupsModel.ts` pure, `unit/UnitGroups.tsx`): a stage with `work: "groups"` and `groupSize` 2–6 runs on the
  phones. The console forms the groups when the stage opens (`unit-groups`, seeded per session and stage), puts late joiners into the smallest
  group, „Wymieszaj ponownie", moves a student, and closes a question for a group (`unit-gclose`, the majority counts). Every member answers on
  their own phone (`prompt` with `group {q, given, label}`, sealed for the class intake — only the teacher opens it; the own answer is also
  recorded in the own progress and reported as `progress`). The console relays per group what its members answered (`unit-gstate`: initials
  and the answer as a word, status thinking / disagree / agreed / closed, right or wrong) sealed with the session key — every participant
  holds that key, a phone SHOWS only its own group. Agreed = all members gave the same answer (latest counts; order of a multiple choice and
  case of a text do not matter). Console: per group status per question, agreed/correct, the distribution of group answers; projector: group
  numbers and their state only. The relay needs the teacher’s console open; without it students still answer and it still counts.
- Checks: `scripts/app-unit-check.mjs`, `scripts/app-groups-check.mjs`; Api.Tests CogitaChecks (participant kinds); LocalDB drives session scratchpad `unit/drive.mjs`, `grp/drive.mjs`.

### Guided mode — „Prowadź klasę na żywo" (2026-11-24, `follow/`)

The teacher leads a class live: every device of the class shows what the teacher's map shows, and students cannot navigate.
It is no new structure. It is a lesson session (`kind: lesson`) in the class area, with config `{title, follow: true, classArea, library}`.
Its plain `meta` holds `{library, lesson: true, follow: true, className}`, and it has no join code. It runs until „Zakończ" (state `closed`).

- **Turning it on and off.** Use the class card in „Klasy" (`TeacherConsole`) or the map menu (section „Prowadzenie na żywo"). The teacher's
  state is a module store (`followHost.ts`) kept in `sessionStorage`. After a reload, the map finds it again (`resumeFollow`, otherwise a
  scan of the teacher's running lesson sessions with `follow` meta).
- **Teacher bar** (`FollowBar.tsx`): „Na żywo · class · Uczniów: N" with these controls:
  - „Zatrzymaj obraz" / „Wznów": while paused, nothing goes out.
  - „Pokaż uczniom": sends the current state once, even while paused.
  - „Ekran": opens the projector.
  - „Zakończ": asks first, then closes the session.
  - „Otwórz mapę": shown only off the map.
  - During a question: „Odpowiedzi: n z N" (the distribution only for the teacher) and „Pokaż wyniki".

  The bar delivers the session key to seats every 15 s.
- **What goes out (events, sealed with the session key):**
  - `follow-map {view, cam:{cx,cy,rot,fore,spanW,spanH}, chosen, mode, slice, at}`. It is sent after the map stops (350 ms) and only
    when something changed. The camera is a ground window, so each device fits the same ground (`zoomFor`).
  - `follow-show {kind:'map', at}`: back to the map.
  - Story steps reuse the lesson events through FlowPlayer's `lesson` link:
    - `step` for a slide;
    - a question becomes `question` (a vote that `LessonPlay` renders; `slot` is plain) and is answered with `answer`, sealed for the
      class intake;
    - `reveal` carries the tally;
    - a choice becomes `poll`.
  - What students see = `followNow(events)`: the newest of map / slide / question / choice wins.
- **Pinned.** Only content is published, never the teacher's tools. When the teacher opens the QR code, the console or a menu, nothing
  is sent, so students keep the last slide, question or map.
- **Students** (`FollowScreen.tsx`, `FollowGate`): accounts and seats (a no-account seat kept for the class page) on the class page,
  LearnerHome and Nauka. They poll every 8 s for a running follow session of the base. The teacher's view then lies over the page
  (`.cg-follow-overlay`). The followed map is `WorldLandscape` inside `FollowViewContext`: no controls, a shield over the canvas, no tour or
  invite, and the camera is not stored. Only the teacher moves the camera (`setCam(…, 'follow')`). The student's own glides and fits
  are ignored while following. Besides the hub, a follower pulls new events every 3 s while its tab is visible, so a missed push costs
  at most 3 s. When the session closes the overlay disappears, and the student is where they were. While leading, the teacher gets no
  tour or invite.
- **Projector.** `…/sesje/<id>/ekran` shows the same screen, without names.
- **Teacher's class page.** For the leader it now shows the class map (its sub-world) above the console links. This is where „Otwórz
  mapę" leads.
- **Checks.** `scripts/app-follow-check.mjs` (pure: content order, pinned, paused, closed, camera window). LocalDB drive in the session
  scratchpad `gd/drive.mjs` (teacher + account student + seat student + projector).

### The world map: one core, several modes (2026-11-24, `worldmap/mapCore.ts`, `mapMode.ts`, `modes/`)

The world map is one map used in several situations. Each situation is a **mode**. The map itself knows nothing about learners,
classes, tours, lessons or following. `WorldLandscape` keeps its export and props, so every caller works unchanged: EntityList /
LandscapeView, the page modules Widok and Krajobraz, ClassPage, SubWorldEditor, the preview and FollowScreen.

- **Core** (`mapCore.ts` + `WorldPillars`):
  - the model: `useFullWorld` and `useShownWorld`, including the sub-world `landscape.only`;
  - the look: `useMapLook`, which covers regions in the worker, topic and line colours, and geometry (stored, relayout);
  - full screen or page: `useFullScreen`;
  - in `WorldPillars`: drawing, the camera (zoom, rotate, tilt, fit, focus, external camera plus a change observer), picking,
    hover and daylight.
- **A mode** (`MapMode` in `mapMode.ts`) is a plain object. It can contribute:
  - `draw`: the scene and every drawing input of `WorldPillars`, such as route, faint, chosen, focus, marks, lit, goal, tasks,
    chosenSign, under, towerActions, startAction and hiddenLanes;
  - `pick`: what a click does on a tower, path, home, fork or sign, plus double click and plain ground;
  - `buttons`: rebuilds the buttons of a thing that a mode below it draws;
  - slots: `banner` (above the controls), `bar` (before the ☰ menu), `overlay` (after it), `tools` (by the sliders), `below` (under
    the map) and `onMap` (over the picture);
  - `menu`: classes to pick, „Prowadź na żywo", and the class part;
  - `camera`: `follow` (controlled from outside) or `onCamera` (broadcast);
  - `suppress`: tour, invite, side panel, playback, hover, full screen;
  - `exclusive`, `menuLocked`, `hostClass` and `hostData`.
- **Composition** (`composeModes`, checked by `scripts/app-mapmode-check.mjs`). The modes are listed by priority, and inactive ones do
  not count.
  - `draw`: for each key, the first mode that sets it wins (`null` counts).
  - Clicks: the first mode with a handler takes the click. An exclusive mode swallows kinds it has no handler for.
  - Tower buttons that a mode draws with `of` are rebuilt by the modes above it, the nearest first.
  - Slots appear in list order.
  - `suppress`: if any mode suppresses something, it is suppressed.
  - The camera follows the first mode that gives one. Every sender gets camera changes.
  - Menu entries that start a mode come from every mode. When a mode locks the menu, only its own entries remain. `live` comes from
    the first mode that sets it, and the class part stays.
- **The modes, by priority** (`WorldLandscape`):

  | Mode | Who | What it owns |
  |---|---|---|
  | `classSelectMode` | the teacher picks what a class sees | exclusive while picking: everything clickable, hidden parts grey, its bar; menu locked; no tour, invite, side panel or playback. Off: the classes in the menu |
  | `tourMode` (`useTour` + `tourMode`) | the tour | exclusive: its own scene from an invented state, clicks only on what it shows, the demo way strip, its tower buttons (real ones, without effect), the TourCard, camera glides, auto start once; menu locked; no hover, side panel, playback or full screen |
  | `followViewMode` | students and the projector follow | camera from outside (nothing operable), mode, chosen and slice from the teacher; no tour, invite or „Na żywo" |
  | `followHostMode` | the teacher leads live | menu „Prowadź klasę na żywo", resumes a running session, broadcasts camera and state; banner „Na żywo"; `runBar`, `lessonLink` and `backOnMap` for stories; no tour or invite |
  | `teacherMode` | „Prowadzę" | the class part in the menu, „Prowadź tutaj" / „Zadaj" before the learner's buttons, Zadania as overlay, task marks |
  | `authorMode` | whoever writes the base | map hints and question-path problems below the map, „Lage neu" by the sliders |
  | `learnerMode` | the learner (base) | route and focus, navigation marks, view, goal, chosen sign, the way strip, the buttons over a chosen thing (`learnerButtons`, also used by the tour), „Schritt n", clicks |

  The learner's state (navigation, what runs, panels, playback, finish slide) stays in `WorldLandscape`. `learnerMode` only says what
  of it goes on the map.
- **A new use of the map** (for example planning a lesson) is one file in `modes/`:
  1. Export a hook or builder that returns a `MapMode`, with `active: false` when it does not apply.
  2. Set only the keys and slots it owns.
  3. Make it `exclusive` (and `menuLocked`) if nothing below may react while it runs.
  4. Insert it into the `composeModes([...])` list in `WorldLandscape` at its priority.

  The core does not change.
- **In a page module the map starts on a tap** (2026-12-25, owner; `pages/mapStart.ts`, `worldmap/WorldStart.tsx`). Every module
  of a page says how a world map in it starts — set once in `definePart` (`pages/part.ts`) from `ctx.fill`: `'ask'` in the grid,
  slides, a presentation, a widget and a module's own whole window; `'open'` only on the page "one module, the whole page"
  (`PageWhole`). `LandscapeView` hands every world map to `WorldStart`: `'ask'` shows a calm start card (sign, one line, ONE button
  „Start the map", ≥ 44 px) and nothing of the map runs in the module; the tap mounts it with `MapStartsFull` `'now'` — on the stage
  from the first render, never in the module (going or leaving); leaving (Esc, Back, the travel book's close) unmounts it, the card
  stands again and the focus is back on its button. `'open'` = `MapStartsFull` (Widok, Krajobraz wiedzy, Klasa on the whole page).
  Since 2026-12-27 (owner) a map that is the whole page has no way out of its own (`MapIsPage` → `MapStays`): no ×, no "Leave the world"; the browser's
  Back leaves the page. A class page lies under its map and keeps the way back.
  Outside page modules (`null`: the world screen, a class page in the Nauka) and under a teacher's lead (`useFollowView`) nothing
  changed; Wybór nauki says `'open'` around the world the learner chose. Check: `scripts/app-map-start-check.mjs`.

## Predictions and modes (2026-11-22, I3/I4)

**Predictions.** A question step with `"predict": true` is answered normally and keeps its exits (`right`, `wrong`,
`wrong:<tag>`); in a lesson it feeds the class distribution and the class answer. It never enters card history, knowness,
levels, conquest or reviews: FlowPlayer and `LessonPlay` don't record it, the bar (`flowAsk.ts`) doesn't count it, and
path and map counters pass it like a help step. Before and after the answer the player shows
`cogitaLearn.words.predictBefore` / `predictAfter` (base language, `[data-flow-predict]`); the lesson host shows the note to the
students and on the projector (`[data-lesson-predict]`).

**Mode and use.** A flow plays in a mode: `self` (default) or `lesson` (FlowPlayer prop `mode`; the lesson host passes
`lesson`). An entry may say `"use": "self" | "lesson" | "both"` (a field of the question kind; a data key of any entry), and a
step's config `use` overrides it (`modes.ts` `stepUse`; words `modeWords.ts`). A step that doesn't fit the mode is skipped like
`skipWhen` (`skipExitOf`: content by `next`, a question by `right`, detour `skip`, explore `done`, review `passed` without
setting its value). Condition `{"type": "mode", "is": "self" | "lesson"}` (`logic.ts`) works in choice options, condition steps
and `skipWhen`; it is never a ticket or a gate on the map (`usesSession`).

**Choosing by itself.** A choice or chapters branch whose first step doesn't fit the mode, or whose option condition is a mode
that doesn't hold, isn't offered; when the mode leaves one branch, it is taken without asking, also with `of` / `hold`
(`flow.ts` `enter`, `modeOptions`, `openOptions`, `chaptersLeftIn`). When nothing fits, everything stays (the import warns).

**Counting.** `countedGraph(graph, start, {mode, useOf})` bypasses mode-skipped steps and predictions, drops branches the
mode never enters, and bypasses a choice left with one branch. `storyPath` (options `mode`, `useOf`) and
`linesOf(world, given, {mode})` (`wmLines.ts`) count on it. The learner's map counts in `self`; `{mode: 'lesson'}` is there
for the planner and the teacher.

**Import.** `json.ts` `flowIssues` → `modeProblems`: unknown `use` / `is` words, a branch no mode enters, a story with nothing
left in one mode, and a question that is a prediction in one flow and counted in another (`cogitaData.modes.*`).

**Editor.** `ModeEditor.tsx` (below the adaptive editor in FlowEditor): `use` per content step, „przewidywanie" per question,
the steps each mode plays; „Wypróbuj jak na lekcji" (`[data-flow-try="lesson"]`) plays the flow in mode `lesson`.

**Format and guides.** `cogitaDataFormat.course.main.s30Type` (when the app chooses by itself) and `s30Modes`;
`templates/cogita/opowiesci-AI.md` §5 and §8h; example `templates/cogita/przyklad-lekcja.json` = MCP `example-lesson`.

**Checks.** `scripts/app-adaptive-check.mjs` §11 (78 in all); LocalDB drive session scratchpad `w3/drive.mjs` (5: the example
imports clean, plays self-study and lesson in their own orders, the prediction note before and after only there).

## Reading tasks: a Library passage with tasks (2026-11-22, Homer unit „R")

Three question forms of the one kind „Pytanie" (group „You read a passage"), graded by the computer, usable everywhere
(self-study, flows, lessons, page module). Code: `cogita/reading/` — `readingSpec.ts` (pure: ranges, card answer, checks,
tags, heat, glossary, passage lines), `PassageLines.tsx` (loading), `ReadingAnswer.tsx` (the card), `ReadingFields.tsx`
(editor), `linesHeat.ts` (+ `LinesHeatView.tsx`, exported from `linesHeat.ts` — on Windows `LinesHeat.tsx` next to
`linesHeat.ts` would be the same file), `readingImport.ts` (import preview).

- **Passage, never a copy**: `"passage": {"work": "<id | key | @lasting name>", "locator": "XXII 247-272"}`. The browser resolves
  the work in the base and its sources (`lib.markupLook`), else in any open library (`loadedStores`); the place as „Czytaj
  tekst" does it (`placeFor` → the first part that holds it → `findBlocks`/`labelBlocks`). Lines: every hit block split at its
  line breaks (heading, note, page, figure, table skipped; markup dropped), numbered 1… within the passage, at most 400. Not
  reachable: the card says so and offers „Pomiń" (answer `null` = not answered, like an empty answer elsewhere).
- **`lines`** `"lines": "3-5, 9"`; given = line numbers; right only exactly; else `max(0, (hits − wrong) / right)`.
  **`label`** `"roles"` (≥ 2) + `"labels"` rows `"3-4: Achilles"` / `{lines, role}`; given = role index per marked line (−1 none);
  share of right lines. **`span`** `"spans": "12-15; 30-31"`; given = `[from, to]`; right if equal to an accepted range, else
  the best overlap (common / union lines).
- **Tags** `"tags": ["7: tag", "12-13: tag"]`: a wrong or missed line (lines), a wrongly labelled one (label), a wrong range
  touching it (span) — `answerSignals` → `wrong:<tag>`. Template answer nodes don't offer these forms (no passage).
- **Lessons**: votes as usual; `stripCard` keeps passage, marked lines and roles. The leader, the projector (during the vote:
  the passage for everyone, live heat when votes are shown) and the class after closing see a heat map per line — counts,
  never names (`TallyLite.heat`, `TallyEvent.heat`); bars group equal answers (lines sorted), the class answer keeps the
  order of a label answer.
- **Glossary**: field flag `"glossary": "word" | "forms" | "meaning"` (non-ref fields) or `"work"` (a ref: only in that work);
  a kind with `word` and `meaning` makes its entries the glossary; words and forms are underlined case-insensitively, a tap
  shows the meaning.
- Checks: `scripts/app-reading-check.mjs` (47).

## What I know about people (2026-12-25, `cogita/notes/`)

A quiet place, never learning: what I know about people — one line „who is this to me", dated notes, connections in my own
words. It is a Cogita base of its own (store, entries, kinds, fields; no cards, no revisions, no map) in the `notes`
collection of my personal area (`openNotes`, Library & Scriptorium), and it shows only in the person window of People &
Groups, in its two places: `who` (the line, written right there) and `mine` (notes newest first, one line to add another,
connections in both directions, own fields, „Forget what I know about this person").

- **Kinds as data**: `cogita/notes/notesKinds.json` — `@notes/person` (`line`; `refs`, the entries People & Groups joins, as
  addresses; `links`) and `@notes/note` (`day`, `text`, `whom`, `about`). Labels are keys of `cogitaNotes.json`, written into
  the base at the first write in the language of that moment. The owner adds fields („Own fields"); they stand beside the
  keys the app reads.
- **Connections** `{word, to, back?, day?, label?}` are stored once, at the person who makes the claim; `to` is any address of
  `core/address.ts` (person, group, appointment, text, tower). Only a person gets a way back; it is asked once per word and
  known from then on (`knownBack`, read from the stored connections). The other side is computed (`personNoteOf`).
- **Code**: `notesModel.ts` (pure), `personNotes.ts` (`entryFor`, `setLine`, `addNote`, `connect`, `search`, `forget`; making
  one, taking over, own fields), `notesSource.ts` (where it lies: only an account with keys of its own has it, made at the
  first write; a check puts a stand-in with `setNotesSource`), `notesFind.ts` (what a connection may lead to: what Ctrl K's
  sources, the groups and the open bases find, or a pasted address — read there, never a source of them),
  `NotesPlaces.tsx` (the two places, a source of „last contact", the lines and search words of „Osoby").
- **When others may see** (a class, a live lesson, a presentation) both places stay folded and „last contact" shows no note.
- **Two entries of one person**, joined later, show together and can be made one. Notes from before (`oldNoteTexts`) are
  offered for taking over; the old text goes only on yes (`clearOldNoteText`).
- **Nowhere else**: never in `loadedStores()`, so not in Wiedza/Nauka, the map, tower lists, Ctrl K, „points here", the
  export of a base, the AI snapshot (refused) or the class screen; only `people/sectionsAll.ts` imports it.
  Check: `scripts/app-notes-content-check.mjs`.

## Boards (2026-12-28, `cogita/boards/`)

A base can hold **boards**: pictures of how thoughts hang together, made of cards that stand once in the base. They were built for
sermons ([SCRIPTORIUM.md](SCRIPTORIUM.md) "A sermon walks through its boards"), but a base may have them without any sermon.

- **Data.** Two kinds of entries with a mark in the kind itself (`"boards": {"as": "card" | "issue", "role", "gap", "explains",
  "stands", "source", "aliases", "learn"}`): a card is a thought in a few words, an issue a question people ask, with other names and
  larger questions (`within`). Names and roles are data of the kinds (`templates/cogita/tablice.json`), never code. The document
  `board` has `name`, `short`, `about`, `depth` 1 to 3, `form`, `items` (a card or another board at a place of the form), `links`,
  `variants` (`boardModel.ts`). A board inside another shows a small picture of itself (`inside`), which may have another form and
  other words; opened, it stands alone. Never more than two levels are drawn.
- **A file says structure, never position** (2026-12-28, "Calm boards"). `weight: "main"` on one item makes it one step larger; the place
  `aside` exists in every form and holds quiet words beneath the board (examples, a comparison) that point to something behind them;
  `inside.flat` draws a child as a block of its parent, not as a level (at most three blocks, the own form counted); a column may have a
  `sign` (`+`, `=`), `signs: false` leaves out the signs of a form. The order of the file is the reading order, on every screen. The form
  `net` (things and the words between them, readable as sentences along the arrows) is the usual main board of a sermon.
- **`show` and `check`.** Whoever looks sees no sign of the author's work; new, changed, missing and "not said here" appear only in the check.
  What is meant is underlined, nothing has a coloured surface. The name of the board one came from stands small above, as the way back.
- **Entrance** „Tablice" (`knowledge/<base>/tablice`): questions by size, boards, cards; `/t/<board>` a board with its way,
  `/z/<issue>` a question with its boards by depth and every answer given to it side by side, `/m/<card>` a card and where it stands.
  A tower and the page of an entry show „Boards on this" (`pointsHere/BoardsHere.tsx`). „Show as a visitor" hides what waits.
- **Not part of the learning world.** `learningEntities()` leaves these kinds out: no tower, no question, no progress, no finding of
  the world check changes (`app-boards-scale-check` compares a world before and after). An issue may name where it is learned
  (`learn`), then its page leads there.
- **A proposal is an entry of its own** (kind `proposal`: what a card, issue or board should become). Everything imported waits so,
  also other words over accepted ones; the accepted one stays as it is until the author says yes (`settle.ts`). The service never
  hands the kind out to visitors (`Library.Areas.cs`), so **the API is published before the first import into a public base**. A
  board accepted while some of its cards wait is stored without them. A "no" is remembered: the same file does not ask again.
- **Joining and splitting** (`join.ts`): two cards, issues, boards or elements become one, or one card two. What pointed there is
  found through a `merge` document; the passages of sermons that pointed there are asked again, and only those.
- **Import and export**: the list `boards` of the knowledge-base format, merged by `id`; a template of one's own is a row with
  `template` and `layout`. The preview lays every new board out for a phone and names what does not fit (`trialDrawing.ts`).
- **For assistants**: `guide-boards`, `get_boards` ([MCP.md](MCP.md)); without a connection the button „Guides and map" in Describe.
- **"Show the movement"** on a board without a sermon plays it once in the order of reading (`showOf`, `SchemeStage` `showing`).
- **"The language of the boards"** (`/tablice/jezyk`, `BoardLanguage.tsx`): every form with a made-up sample, when it fits and its movement on a
  tap, grouped by `family`; below it every relation as it is drawn. For whoever writes here; linked above the list of the boards. Made from
  `templates.json`, `relations.json` and the forms an import added; the words and samples stand in `locales/*/boardLanguage.json`, so
  **a new built-in form needs its `fits` and `sample` in three languages** (the check says so).
- **Checks**: `app-boards-structure-check` (every form, five screens: the same order, neighbours, connections, sizes and entrances, read back
  from the finished picture), `app-boards-language-check` (the page and every movement, in a browser), `app-boards-walk-check` (a sermon on its three clocks, in a browser), `app-boards-build-check` and `app-boards-build-screen-check` (a board that is built up: every form, without a sermon), `app-boards-check`, `app-boards-guide-check`, `app-boards-scale-check` (300 deliveries, 3 000 cards, 600 boards: every
  step below 60 ms in Node), `app-scheme-drawing-check`; pictures: `app-scheme-pictures`.

### A board that is built up (2027-01-02)

A board can grow with what is said about it: things come, stand back, go, come again. It is one ability of the drawing. A sermon
uses it with the passages of its recording; an explanation with its sentences, a slide or a lesson can use it the same way. The
drawing knows nothing of any of them.

**The four words of a step.** An explanation is a list of steps; each may name things of the board:

| In a step | Means |
|---|---|
| `"show": [...]` | from this step on the thing is there |
| `"highlight": [...]` | it is meant in this step: underlined, and if it was not there yet it comes |
| `"back": [...]` | from here on it stands back: quiet, still readable |
| `"hide": [...]` | from here on it is gone, its place stays empty; its connections go with it. Shown again, it comes back to the same place |

**How a thing is named**: `"item"`, by its `id` on this board; `"item/element"`, an element of the small board drawn inside the item;
`"l:link"`, a connection by its `id`; `"l:item/link"`, a connection inside an item. A name the board does not have is passed over.

**What nobody has to write**

- *The bones* stand there from the beginning: the title, and what one needs to know what is being built (names of rows and columns,
  both ends of a scale or of the axes of a field, the two heads of parallel lanes, "today" on a line of time). They are data of the
  form: `bones` in `templates.json`. A board explains itself with its bones alone, without frames, dots or shadows for what will come.
- *An item* comes with the first of its elements that is named; the elements nobody names come with it, or with the last one that is named.
- *A connection* that is named comes in its step and brings both its ends; one that is not comes as soon as both ends are there.
- *Everything no step names* comes with the last step that shows something. At the end the whole board stands there, except what was
  hidden on purpose. A board no step names anything of is simply there.

**What always holds.** What is seen is a function of the list and the number of the step: forwards, backwards and after a jump the same.
The layout is that of the whole board: nothing moves, and the view never goes closer to the part that is already there. In doubt a thing
stands back; hiding is the exception, for what would be wrong or in the way later on.

**A small example.** The board `house` has the form `chain` with the items `ground`, `walls`, `roof`, `scaffold` and the link `bear`
from `walls` to `roof`:

```json
[
  { "show": ["ground"] },
  { "show": ["scaffold"], "highlight": ["walls"] },
  { "highlight": ["l:bear"] },
  { "back": ["ground"], "hide": ["scaffold"] }
]
```

| | ground | walls | roof | scaffold | bear |
|---|---|---|---|---|---|
| before | | | | | |
| step 1 | there | | | | |
| step 2 | there | **meant** | | there | |
| step 3 | there | there | there (the link brings it) | there | **meant** |
| step 4 | stands back | there | there | gone | there |

**In code** (`pages/motion/scene/scheme/`). The rule is `standing.ts` (pure), what it means for lines and words `presence.ts` (pure):

```ts
const things = thingsOf(scheme, book);                 // once per board
const { now, stands, comes } = stepState(things, steps, at, ms);   // at: -1 before the first step; ms: how long this step lasts
<SchemeStage scheme={scheme} book={book} state={on ? { now, stands, comes } : { now }} focus={[...now]} />
```

`SchemeState.stands` says of each thing whether it is not there yet (`notYet`), stands back (`back`) or is `gone`; what is missing is
there, and without `stands` the whole board stands there as always. `comes` names what this step brought: it comes one after another
with the movement of the form (W12), within `ms`. Every other difference (a jump, the switch, going back) is shown at once. To let the
movement of the form play as well, hand over `first: { key, ids, ms }` for what is meant for the first time. Who looks around by
themselves sees everything: leave `stands` out then. `home` on the stage (another number) brings the view back. On paper everything is there.

**The switch** is ready as well: `BuildUpButton` and `useBuildUp()` (`BuildUp.tsx`), on by default, one setting of the device for
everything told along a board; the owner of the keys hands them to `buildKey` (B, or "." of a presenter). The speed of a recording:
`SpeedButton` and `useRate()` (`cogita/media/`).

**One rule, used in two ways.** The steps of a scene (`pages/motion/scene/steps.ts`) have the same words with the same meaning, and in one step
`hide` counts more than `show` in both. The one difference: a step of a scene says *everything* that is seen in it (`inStep`), the
steps of a board *add up* (`standsAt`), because whoever speaks names only what is new.

### The drawing is a module of its own

`pages/motion/scene/scheme/` draws **things in places and what connects them** and knows no card, sermon or base. Its input is a
*scheme*: a form, items with words and places, links with a kind. It measures words, avoids crossing them with lines, turns
itself for a narrow screen, shows the same as an outline, and moves between two pictures by what they share. So it serves
wherever something of this kind is drawn, because the rules are the same:

- a block ```` ```board ```` in any text the shared markup reader draws: slides, questions, pages, worksheets, the Library, printed
  texts as an outline (guide `grafiki-AI.md`);
- a surface of its own needs only a `Scheme` and `SchemeStage`: the argument of a work, the structure of a sermon series, a lesson
  plan, who belongs to whom, a way with stations, a comparison of versions.

New forms and relations are data (`templates.json`, `relations.json`), in a base also by import. What a row of an import leaves out comes from
the built-in form of the same layout with the most places in common; a thing in a place the layout does not know stands beneath the drawing.

## Map telemetry (2026-12-27, 0164)

Every device that opens the world map tells how long it took and what went wrong, so that a slow phone can be understood from outside.
Sent by `worldmap/wmTelemetry.ts`, kept by `Cogita/MapTelemetry.cs` in `app.map_telemetry`, read by everybody at `#/telemetria`
(`telemetry/TelemetryPage.tsx`; the same as JSON: `GET /telemetry/map?days=7`, at most 60 days and 1000 reports).

| kind | when | what |
| --- | --- | --- |
| `load` | 4 s after the map opened | the four phases, the time since the page was opened, program files / server data / pictures fetched, the calculation of the map, preparing 3D, the first 3D picture, the size of the world, tasks that blocked the page |
| `move` | after 20 s of moving, and when the page is left | the time between pictures in 3D (middle, 95 %, worst, share over 50 ms), the drawing of the simple map, blocking tasks, slow taps |
| `error` | at once, each reason once per page | the 3D map gave up, a phase failed, the map's program did not arrive, nothing stood after 45 s |
| `left` | the page was left after more than 3 s of loading | the phase it was in |
| `crash` | on the next page of the same tab | the page before ended without a word while the map loaded or stood (mostly too little memory) |

- `problem` names the main cause: the longest phase (`slow-world`, `slow-map`, `slow-progress`, `slow-draw`, or `slow-app` before the map), or what
  made moving hard (`slow-frames`, `slow-drawing`, `blocked`, `slow-taps`). A load under 3 s has none.
- **Anonymous, because everybody may read it**: numbers and technical words from a fixed list (`Keys` in the service; the check compares both sides).
  No account, name, base, answer or page address; the sender's address only limits the number of reports, in memory. `visit` is a random number of
  one page load. Rows go after 60 days.
- The map never waits for it and never shows its failures; no cookie; nothing is sent in development or under automation
  (`localStorage['wm-telemetry'] = 'on'` for a check). Blocking tasks, memory and the network are told by Chrome-like browsers only.
- **Which work blocked the page** (second version, the same day): heavy calculations carry a name (`core/steps.ts`, `step('island', …)`);
  `heavy1` … are those that ran in the blocking tasks (name, ms, times), `heavyOther` what no name explains, `block1` … the program file,
  place and function a late picture waited for (Chrome 123 and later; the place is found again with a source map of the same build).
  `early…` is the same before the load, `beforeMs` the time from opening the page (or the last way inside the app) to the load.
  `why: "entrance"` is a load that ended at the card before the map: the world without the map.
- What the first reports led to: a program that fails without a word, or a picture in one colour, is mostly a device taking the graphics
  context away while the map loads: that is `lost` and tried again. A first 3D picture in one colour is drawn again twice, then the map tries
  once more without smoothed edges (`gl-blank` or `gl-compile`, then `gl-blank-plain` and the simple map); slow pictures lower the
  resolution in three steps (`map3d/m3Pace.ts`, `pace` 0 … 3) before the simple map takes over, and short slow moves add up; the
  questions of a base are calculated in pieces (`Pace`), so that the page answers meanwhile.
- What the second version led to (the evening of the same day): some devices give a page no graphics at all any more after a loss, so the device
  remembers its failures before the first picture (`triedOf`, `map3d/m3Pace.ts`) and the next page begins one step gentler: without
  smoothed edges and with the least memory, then with the fewest pixels, then the simple map at once; for a week after the last time, or
  until a choice in the map's menu. `detail` says `try 2` … then. The seconds before the map were the browser building the device's copy of a
  whole library in one go: it lies in pieces now and is read with pauses (`library/keptRows.ts`, also the service's large first
  answer; the copy in one record is still read and rewritten). Reads from the device carry names, too (`read entries`, `read rows`; `after …`: what the reader does
  with it at once; `open`: opening the entries, with pauses).
- **"Web page caused context loss and was blocked"** (the same tablet, with the gentler try): the map's own drawing costs it the graphics. Since
  then the first picture is not the largest one: two small ones are timed (`FEEL`, `stepFor` in `map3d/m3Pace.ts`) and the resolution
  follows from them; the loss tells where it happened (`programs`, `feel=0.25`, `first,ms=40/90` with the times of the small ones, `standing`).
  From the second try on (or with a kept `pace` of 2) the ground is drawn lean (`M3_LEAN` in the shaders: one grass, no contour lines, no
  stones and frayed edges, plain colour sums), about half the work. After a loss the page asks whether it is given graphics again before it
  builds a second 3D map.
- What 66 reports led to (the evening of 2026-12-27): the world was calculated again whenever ANOTHER library arrived, because a base's state followed the common counter of the Library (now each library counts its own
  changes, `content` in `library/libraryStore.ts`); the learner's batches were taken in one by one, each copying all answers (now a page of them at once, `answers-in`); a resolution once lowered never came back (now one
  step up after 40 quick pictures, once per page), and pictures late because the page did something else no longer lower it (`LateFrames`); a map whose canvas was out of the page for a moment gave up (`detached`; now it
  waits). New names: `learner-copy`, `read-library-entries` and the like (words of the address only, never an id).
  Each time the map came to rest it stood still for 0.2 to 0.5 s on slow devices: the finer raster of the fields around the middle (`fieldRaster`, now half the time and named `fine-raster`; where it still takes over 60 ms
  the next one is coarser), and slow devices wait 450 instead of 180 ms before the picture at rest.
- Check: `scripts/app-wm-telemetry-check.mjs` (parts: `load`, `broken`, `again`), `scripts/app-kept-rows-check.mjs`.

## Appendix A — definitions kept from the former specification

The code cites these four sections of the removed `CogitaAim.md` (“Cogita — Final Post-Recreation Product Specification”). They are quoted here unchanged so that the citations keep a target.

### A.1 Knowness (former I.8, I.8.1)

*Superseded on 2026-10-30 by the incremental rules in §6 („Knowness”); kept as the record of the earlier formula.*

Knowness is a computed signal attached to a person/entity context. Knowness snapshots MUST be refreshed when a new correctness entry is written for the related person/entity, and SHOULD remain computationally lightweight and stable.

The knowness behaviour is governed by this function form:

```js
function knowledge(q1, d1, q2, d2, t) {
  const T0 = 5 / 60; // 5 minutes in hours
  const H = Math.max(
    T0,
    Math.pow(T0, 1 - q2) * Math.pow(12 * (d2 + q1 * d1), q2)
  );
  return Math.pow(10, 0.5 * (1 - t / H));
}
```

- `q` = correctness quality terms, `d` = delay terms, `t` = elapsed time from the last relevant question.
- The final update SHOULD use up to the last three correctness entries when available.

### A.2 Selection gating (former I.9.1, I.9.2)

If a revision has dependency mode enabled:
- child cards MUST only be selected into the stack when the parent knowness threshold is met;
- a child already in the active stack MUST NOT be removed during the same stack cycle only because the parent drops later.

Propagation: the propagated amount is `childKnowness * impact`, and it MUST be added to the parent knowness. If the child’s correctness worsens, the child’s knowness drops, the parent loses the corresponding contribution, and child availability is re-evaluated against the dependency gates when the stack is rebuilt.

### A.3 Dependency propagation contract (former II.11)

Knowness propagation MUST implement `parentKnowness += childKnowness * impact`. When the child’s knowness decreases, the parent’s propagated contribution MUST decrease accordingly. Eligibility checks MUST re-evaluate child visibility for the next stack build.

### A.4 Role-oriented live wall (former II.18)

Host wall endpoints MUST allow a control mode, an analytics mode and a presentation-safe output mode. Participant wall endpoints MUST be answer-centric and fairness-safe.

### Przegląd — the teacher goes through the content (2026-11-24)

`cogita/explore/` — `exploreModel.ts` (pure) and `Explore.tsx`; one implementation in the class console (tab „Przegląd", limited to the
class sub-world, switchable to the whole base) and in Import → „Przejrzyj" (`…/przeglad`).

- **Stream**: towers in world order (tag roots as groups), per tower its paths with their steps in story order (`storyPath`, each branch
  once), help steps after them (marked „pomoc"), then what hangs at the tower outside paths; selections: everything, group, tower, path,
  all slides, all questions. Slides render with `SlideBody`; questions with options (✓ correct), tags, feedback per
  option, hints, explanation, about/needs, „Spróbuj odpowiedzieć" (AnswerInput → Verdict).
- **Bar**: Oba / Slajdy / Pytania, „Tylko z uwagami" (world-check findings by entity + open feedback), counter with ↑ ↓ and j/k / arrows,
  print (renders all, then `window.print()` with print CSS). 50 items per page, more on scroll. Phone: the menu is a drawer.
- **AI stays outside**: per item the feedback speech bubble (`FeedbackButton`) and „Kopiuj dla AI"; „Polecenie dla AI" copies a prompt
  (`aiPrompt`) with the base, handle, lasting names (@…), notes, findings and the MCP way (get_feedback, get_world_checks, check_import).
- Checks: `scripts/app-explore-check.mjs` (13); LocalDB drive session scratchpad `ex/drive.mjs` (19).
