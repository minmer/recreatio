# Scriptorium — writing

Status: built 2026-10-23 (migration `0124_scriptorium.sql`; IMPLEMENTATION-LOG, P3 and P5). One of three parts:
the **Library** holds the sources ([LIBRARY.md](LIBRARY.md)), **Cogita** holds the knowledge ([COGITA.md](COGITA.md)),
and the **Scriptorium** holds the writing that uses the knowledge and cites the sources: sermons, conferences,
articles, course texts, page texts — with their deliveries and projects.

**References.** A text cites the Library (works, quotes, persons become footnotes) and links to or embeds Cogita (an
entry as a link, a saved view as a live block). The Library never points at a text. Since 2026-11-15 a Cogita entry may
point back at a text or a structure node of a work ("introduced in 2.1", a phase "valid from chapter 5") when its base
lists this Scriptorium as a source — a reader who cannot open the Scriptorium sees nothing of it. Backlinks show every
direction.

**Works** (2026-11-15, [WORK.md](WORK.md)): a project is a tree of structure nodes of any depth with roles, purposes and
targets, dimensions and paths (editions), a rulebook, unit templates and cycles, the knowledge of the work in Cogita
with phases, the concept register ("introduced before used"), checks, LaTeX per path and an MCP briefing. Since 2026-12-06
(C49) also passages with kinds and source checks, the guided way with an overview of progress, work templates, and one
import for the Scriptorium part and the work's knowledge base.

## The container

- A Scriptorium is a library of kind `writing` in the shared sealed store (`app.library` / `app.library_entry`):
  one sealed document per entry under the area's epoch key, incremental sync, versions, 409 `stale`.
- **One per area**, like a library; the service refuses a second ("Ten obszar ma już swoje skryptorium").
- **Visibility is the area's.** Members read it; in a public area everyone does (`/library/{id}/open`, after the
  area rule is settled, as for a library). `/library/where` finds entries in it.
- **A text becomes public by moving** it to the Scriptorium of a public area ("Kto widzi" → move); its id stays, so
  every reference keeps working. Its text type can go along (a check box); otherwise readers there do not see the
  type's fields. Entries move only Scriptorium → Scriptorium (`Library.MayMove`). **Sermons are published differently**:
  a public edition is written there and the original stays (below, "Publishing").

## Kinds

| kind | what | fields |
|---|---|---|
| `text` | own writing: a sermon, conference, article, course or page text, a note | the core fields, the same for every text: title, subtitle, project, status, date, occasion, place, readings, summary, **plan**, **body**, **further**, audio, video, target words — plus the fields of its **text type** (`textType`) |
| `delivery` | one time a text was preached or given (Wygłoszenie) | texts (refs), date, occasion, place, audience, readings, audio, video, duration, summary, **coverage**, **added**, transcript |
| `project` | a book, a series, a collection | project type, title, subtitle, description, **outline** (`{heading}` and `{text: ref}` items — old projects; with structure nodes the outline is read from the tree, `projectOutline`), status, deadline, target words; since 2026-11-15 the work: lang, levels, dimensions, paths, own roles, knowledge bases, latexClass, citationStyle |
| `texttype` | the owner's own kind of text ("Rodzaj tekstu") | name, description, **fields** |
| `node` | a structure node of a work: part, chapter, section … unit (2026-11-15, WORK.md) | project, parent, order, title, purpose, synopsis, role, brings, targets (words / minutes), status, notes, **text**, **split** / **variant** / skip (dimensions), template, **marks** |
| `publication` | the public edition of a sermon or of a structure, only in a public area's Scriptorium, written only by publishing (2026-12-20) | of, source, title, publishedAt, sig, content, files |
| `rule` | a rule of writing, with why and where it applies; without a project: the own rulebook | project, rule, why, weight, scope (node, role, template, dimension + value, entity), good / bad examples, check + param |
| `unittemplate` | the inner shape of a kind of unit (a 5-minute sermon, a lesson) | name, description, role, targets, **parts** |

### Text types belong to the owner

- A text type is a name plus extra fields, described with **the same schema machinery as a Cogita kind**
  (`KindDef` / `FieldDef`) and edited with **the same editor** (`cogita/KindForm.tsx`, used by Nauka's Schemat and by
  `TextTypeEditor.tsx`).
- Example: "Kazanie maryjne" with `tajemnica` (ref → the owner's Cogita kind "Tajemnica") and `obszar` (ref →
  "Obszar").
- Field types for a text type: line, text, number, date, yes/no, choice, reference, web address, list (no media, map,
  range or markup — the text has its own markup). No "uncertain" values, no label pattern. The keys of the core fields
  are refused (`CORE_KEYS`).
- A reference field points at a Cogita kind of any base the author can read, or at `work`, `quote`, `person` or
  `text`; with `locator: true` it carries a place ("Fragment Pisma": the Bible + "Łk 1,26-38").
- A text fills its type's fields with the same inputs as Cogita (`TypeFields.tsx`). It sees Nauka through a read-only
  lens (`lens.ts`), which never creates Cogita entries.
- The fields show as "Tajemnica: Zwiastowanie" over the text, in the preview, on pages and in LaTeX (`typeLines`). A
  target the reader cannot open shows nothing, not even its name.
- **A text without a type is a plain text.** Values of a field the type no longer has stay in the text and are not
  shown.

## The workspace

- **Skryptorium** stands in the sidebar between Biblioteka and Nauka (`#/workspace/scriptorium`): the list of
  Scriptoria and a form to create one. The area picker leaves out areas that already have one and warns when the area
  is public.
- A Scriptorium has the tabs **Kazania** (2026-12-20), **Teksty, Wygłoszenia, Projekty, Rodzaje tekstów, Import / eksport, Ustawienia**, and
  **Stare wpisy** while it holds other kinds. Since 2026-12-06 it **opens on its works** (a new one from a template):
  texts that belong to a work (linked from a node, or with `project`) are reached through the work, and the text list
  shows the loose texts (everything on request); a work opens on its overview with the guide (WORK.md). Texts can be filtered by type; every list has select and delete.
  Ustawienia: the name, who reads it, and deleting it with all entries after typing its name.
- **The text editor** (`WritingEditor.tsx`, `TextForm.tsx`): tabs **Plan · Treść · Dalsze informacje**, "Dane tekstu"
  (the type's fields), a live preview. Pickers: "Źródło…" (cite a work, quote or person), "Cytat z biblioteki…"
  (embed a quote), "Z bazy wiedzy…" (`BasePicker.tsx`: link an entry of a base `[[słowo|@id]]`, or embed a saved view
  `![@view]` as a block or plan point — it shows what the view selects **now**). Autosave is one hook for all editors
  (`library/entryDraft.ts`).
- **The plan** is the first tab, an outliner (`PlanEditor.tsx`): Enter makes a point (splitting at the cursor), Tab /
  Shift+Tab deeper / higher, Alt+↑↓ moves, Backspace in an empty point removes it, Esc leaves the point. A kind per
  point (thought, quote, example, question, application). "Wklej gotowy plan" reads a typed outline (numbers, letters,
  indentation, `>` quotes, `?` questions — `planFromText`).
- A text's side shows its **Wygłoszenia** with "+ Wygłoszenie". The delivery form (`DeliveryForm.tsx`): text, day,
  place; the recording (a file plays right there, and ⏱ beside a point takes the player's time); "Co z planu zostało
  powiedziane" point by point (three buttons, time, note; "Resztę oznacz: …"); "Co doszło"; summary, transcript.
- **Nauka** box of a text: "Powtórka z tego tekstu" — a revision of what the text points at, in a base that draws on
  this Scriptorium (`cogita/fromEntry.ts`).

## Plan and deliveries

- **A plan point** is `{ id, text, depth, kind }`. `text` is markup, so `[@key, s. 12]` on a source becomes a footnote
  (on an own entry: a link) and a point that is only `![@key]` is a quote or statement shown whole. `depth` is 0 (main
  thought), 1 or 2. Every point keeps a **stable id** wherever it moves; deliveries refer to points by it. The plan's
  sources count like the body's: backlinks, the bibliography, LaTeX (`markupsOf` collects all markup of an entry).
- **A delivery is one time a text was preached** — the record. One text, many deliveries. It says about the plan:
  - `coverage`: per point, `said` / `short` (only mentioned) / `skipped`, the time in the recording (`m:ss`) and a
    note on what was different;
  - `added`: what was said that is not in the plan, with its time and the point it came after;
  - `transcript` (markup).
- A delivery is seen by whoever reads its Scriptorium. A text lists its deliveries from backlinks (`deliveriesOf`),
  newest first. The archive's date is the date a text was **last preached**.

### AI stays outside

Two prompts to copy into one's own chat, each with an import that fills the **open form** (`patchFromDoc`), not the
store behind it:
- on a delivery, "Z nagrania albo zapisu — przez AI we własnym czacie": the plan with its point ids, the rules and the
  format; the answer (Scriptorium JSON for this delivery) fills coverage, added, summary, duration, transcript
  (`deliveryPrompt`);
- on a text with a body, "Plan z treści": the body; the answer fills the plan (`planPrompt`).

## Sermons: record, describe, place, tag, publish (2026-12-20, C56)

Code: `scriptorium/sermons/`. The tab **Kazania** of a Scriptorium is one workspace for all sermons; the page module
`sermons` („Lektorium") is the room where visitors listen and read.

### What a sermon is

| part | where it lives |
|---|---|
| recording | `delivery.recordings` — files (`{id, label, file}`, sealed; audio/video up to 500 MB in pieces, a VTT up to 50 MB) — or `audio` / `video` addresses |
| transcript | `delivery.transcript`; a paragraph may begin with its time, `[12:30] …`. Pasted SRT / VTT becomes such paragraphs (`transcript.ts`) |
| Konspekt | `text.konspekt` (markup) |
| corrections | `delivery.corrections`: `{id, at, quote, was, right, kind}` — `quote` finds the words in the transcript, `at` the moment; kinds `error` / `imprecise` / `slip`, and `context`, which is no mistake ("Context notes" below) |
| gaps | `delivery.gaps`: `{id, at, length, kind: "muted" \| "left-out", reason}` — places that cannot be heard, always public ("The recording as it was") |
| materials | `text.materials`: `{id, kind, label, url \| file \| ref, locator, note}` — link, source, own text, picture, handout |
| parallels | `text.parallels`: `{id, ref, relation, note}`; sermons on the same reading are found by themselves |
| tags | `text.kinds`, `audience`, `topics`, `about` (entries of a knowledge base), `litDay` + `litCycle`, `readings` |

- **Recording first.** The sermon is the `text` entry, the occasion a `delivery`. Both are made in **one save** by
  *Zapis*; plan and body may stay empty for ever. **Own decision:** no text is derived from the transcript and none is
  asked for — the text entry is the sermon's identity (title, tags, place in a structure, links), not a manuscript. One
  sermon preached three times stays one sermon with three deliveries.
- **The liturgical day comes from the date** (`litDayOf.ts`, the calendar of [LITURGY.md](LITURGY.md)); it is stored only
  when another day is meant (Saturday evening → the Sunday, offered by one tap).

### Structures

- **Decided (owner):** what is common is said once, at the level where it belongs, and never copied.
- **Own decision: a retreat, Roraty or a series is a `project` with `node`s** ([WORK.md](WORK.md)), nothing lighter
  beside it. The tree already had order, levels, `split` / `variant` by a dimension, gaps and `text` on a node — exactly
  retreat → day → audience. New are only project types `retreat` and `roraty`, and the shared fields `intro`,
  `konspekt`, `readings`, `terms` (characters, symbols, terms), `materials` on the project and on every node.
  *Porządek* draws the tree simply; "Otwórz jako dzieło" leads to the full work view.
- Shared parts are **read down the chain** whole → day → audience (`sharedAt` in `sermonModel.ts`); kinds and topics of
  the project and the audience of the variant count as tags of every sermon below.
- **An extra sermon** (only for men) is a node without `variant`, with `tags: ["men"]`: it uses the shared parts, has no
  counterpart, and does not count in "day 3 of 4" (`positionOf`).
- A sermon stands in one place of one structure and may stand in several structures. Placing it elsewhere frees the old
  place.

### Tags

- **Decided (owner):** tags are independent of the structure.
- **Own decision: fields of the text, not reference fields of a text type.** A type's fields exist only for texts of that
  type and need a knowledge base; tags must be there for every sermon, set for a hundred at once, and proposed by an
  import. Kinds and audiences have fixed codes (names in three languages) and accept own words (a community); topics are
  free, the words in use are offered. The archive (`writings`) and its axes stay as they are.
- *Porządek* sets or removes a tag on all selected sermons in one save and filters by what is missing.

### Publishing

- **Decided (owner):** funeral sermons are general and need no special privacy; corrections are public, at their place;
  **source references are public, the sources themselves not necessarily**.
- **2026-12-25: replaced by moving between circles** (see "Circles" below): additions keep what is private, so the two
  reasons below fall away. Editions made so far keep working and can be replaced one by one or all.
- **Own decision (2026-12-20): a public edition, not a move.** Publishing writes an entry `publication` (`of`: text or project,
  `source`: the id of the original, `content`, `sig`, files) into the Scriptorium of a **public area**; the original stays
  private and is edited on. Moving (still right for ordinary texts) does not fit: a structure cannot lie in two
  Scriptoria, so "one sermon now, the rest later" would break it; text, node and project carry private things
  (conversation, decisions, notes) and a public area hands out whole entries; the reference of a private source must go
  along, its content never. Who reads is still decided only by the area.
- **What goes out** is a list of allowed fields (`PUBLIC_FIELDS` in `publish.ts`) — anything else cannot leave. What an
  import proposed and nobody checked is left out, or stays as it already was in public.
- **One sermon** takes the way to it in its structure along (its nodes, the shared parts, the position). **A later sermon
  joins the same published structure**; **a whole structure** goes in one save. Withdrawing takes the sermon out of both.
  Not yet published sermons leave no trace in the public Scriptorium, not even a title.
- `sig` compares the edition with the original now: *private*, *public*, *changed since publishing*. A changed shared
  part marks the structure, not every sermon; one step brings it to all of them.
- **Files** are copied: opened in the browser and sealed again under the public area's key. If the save fails, the copies
  go and what was public stays.
- **Citations.** The rule "a target the reader cannot open shows nothing" does **not** hold for sources of a published
  sermon. The edition carries a withheld stand-in (`withheld: "yes"`) of every cited work, quote and person — author,
  title, publisher, year — so footnotes, materials and the bibliography read in full with page; the quote's words, notes
  and files never travel. A reader who may open the source gets the source. Links to own texts that are not public are
  left out, and the author is told which.
- An import cannot create a `publication`.

### The public room („Lektorium")

- **Own decision: its own page module `sermons`**, not `writing` / `writings` extended, and no third place for writing.
  The archive shows ordinary entries of a public area by the fields of their types; the room shows editions — player with
  transcript, corrections, shared parts, moving through a structure. Both stay; neither reads the other's entries. The
  drawing of text, footnotes and sources is the same code.
- Sizes: strip — the newest; block — the last ones; tall and fullscreen — search, a Scripture place ("J 6,24-35", by
  overlap), filters with counts (day, year, kind, audience, structure, topic) and five orders: newest, liturgical year,
  Scripture, retreats and series, topics. The page editor may fix a kind, audience, topic or structure.
- **A sermon, in this order (owner):** player and transcript with jumping times → Konspekt → corrections (standing in the
  transcript, and listed) → shared parts of the structure, marked as such → materials → parallels → prepared text (closed)
  → footnotes and sources → previous / next, the same day for others, the whole. Parts without content do not appear.
- **The address** carries everything: `?lo=` sermon, `lm` second, `lw` which delivery, `lv` order, `lk` kind, `la`
  audience, `lt` topic, `ld` day, `lc` year, `lb` Scripture, `ls` structure, `lq` search. Opening is a step of the browser's
  history, a filter is not. `?lv=zdanie` is "Check a sentence" (below); only there `lz` / `lzd` (its words and date).

### The gallery of sermons

2026-12-28. The page module `sermon-showcase` („Galeria kazań", `pages/parts/sermonShowcase.tsx`, `scriptorium/sermons/showcase/`) is for
whoever comes by and does not search; searching stays the task of the Lektorium. Both read the public collection the same way
(`roomOpen.ts`), so nothing appears here that a visitor could not read there.

- **One sermon large**: the picture of the sermon or its series; without one the title takes its place, with a short line in the accent of the
  series. Day, one sentence (the first of the summary, else of the outline), play with the running position; its board opens in place and
  follows the recording; its questions stand below. It is the newest that has been held, or a chosen one (`sermon`: id, key or title).
- **The others** by `group`: `nowe` — by date, neighbours of one series are one tile; `cykle`; `tematy` — questions first, then topics;
  `rok` — the seasons, from Advent. `count` at first (12), more at one tap. Pictures are fetched when they are near; their place is kept.
  Where no sermon has a picture, no empty places stand for them. Written texts appear only when `kind` names theirs.
- **Sizes:** strip — title, day, play; block — the large sermon; tall, fullscreen, slide — the gallery as well.
- **Opening** a sermon, a question, a series or „all" shows the room of the Lektorium in the same place under the same address
  (`roomAddress.ts`); the gallery stays unseen behind it, so „back" finds the same place. Where both modules stand on one page, a link to a
  sermon or a question opens in the gallery, a list or a search in the Lektorium, and a step taken in one module stays there.
- Check: `scripts/app-sermon-showcase-check.mjs` (page: `harness/showcase.tsx`).

### Modes

**Decided (own):** five tasks, only for sermons — books have their stages in WORK.md. Each has an address
(`…/scriptorium/<id>/kazania/<zapis|pisanie|opis|porzadek|publikacja>/<sermon or structure>`), so the chosen sermon stays
chosen when switching; the last mode is remembered on this device. On a phone the list and the sermon are two steps.

- **Zapis** — drop or choose many recordings and transcripts; files of the same name belong together, date and title are
  read from the name, the liturgical day follows; one save for all.
- **Pisanie** — the ordinary text editor with plan.
- **Opis** — recording and transcript stay in view beside Konspekt, corrections (time from the player, words marked in
  the transcript), tags, materials, parallels, and the request for one's own AI.
- **Porządek** — structures with places, gaps and shared parts; tags for many.
- **Publikacja** — what is public, changed, private, what is missing; the visitor's page before publishing; one sermon,
  the selected ones, or the whole.

### AI proposals

AI stays outside: `sermonPrompt` (`prompt.ts`) is copied into one's own chat, or the assistant reads `get_sermons` over
MCP (since C57 also `get_writings` and `get_block_usage`: the snapshot `sermonBrief.ts` carries all writings, projects,
stations and blocks, bounded by `BRIEF_LIMITS`; notes to improve only as a count; the format chapter „Archiwum autora" is
`sermons/archiveFormat.ts`); the answer is an ordinary `scriptorium` import. Everything an import changes on a sermon is a **proposal**
(`proposals.ts`): changed fields in `aiUnchecked` / `aiFields`, each new or changed correction, material or parallel with
`proposed: "yes"`. *Opis* marks them and offers "Sprawdzone" for one and for all; *Publikacja* leaves the rest out.
Items an import does not name stay, checked ones are never lost, and an import cannot call itself checked.

## The author's archive: home, sermon page, board, blocks, pictures (2026-12-23, C57)

Three owner prompts („predigten-ordnung", „predigten-gesamt", „archive") built at once; where they differ the later one
holds. No migration: everything is fields of the sealed entry documents. All new fields are optional; C56 addresses stay.

**Home** (`sermons/home/`, address `kazania/<droga|kalendarz|cykle|tematy|bloki|szukaj>/…`, last tab kept per device):
*Droga* — stations of service (kind `station`, below) newest first with the series, sermons by year and other texts of each;
*Kalendarz* — year → month → day; *Cykle* — tree structure → day → audience → sermon, single sermons as „Pojedyncze", the
structure page `cykle/<project>` with the along/across grid, the series picture, its strands and its board; *Tematy*;
*Bloki* (building blocks with "used in N"); *Szukaj* — titles, summaries, plans, transcripts (a transcript hit opens the
sermon at that second, `?t=<s>`). One counts line where every number is a link to its list. All text kinds appear; the
written ones (article, devotion, meditation, catechesis, interview, booklet) are listed as "other texts". The five C56
modes stay under „Sposoby pracy". Since 2026-12-25 the finished side lives on the Library shelf (LIBRARY.md, "The shelf"): `kazania`, `kazania/droga`, `kazania/kalendarz/…`, bare `kazania/cykle`, `kazania/tematy`, `kazania/bloki` and `kazania/szukaj/…` lead there; deeper addresses stay. **One review queue** (`review/`, `kazania/sprawdz/<at>`): structure by structure, its
own proposals first, then its sermons; deliveries without coverage and open notes; progress bar.

**Series are not books.** For a sermon structure (`structuresOf`) the work view hides Przegląd (accept workflow, "create
a knowledge base"), Plan ("accepted x of y"), Przebieg and the guide bar, opens on Struktura and adds a tab „Cykl" to its
series page; the works list leaves sermon structures out ("Przyjęte / jednostek") and lists them below as series.

**Folder upload** (Zapis, `home/folderMatch.ts`): names `2026-06-07_1109_Tr1`, `070626_110947_Tr1`, `yyyymmdd_hhmmss`; the
Mass time comes from the occasion („Msza 11.00"); window 15 min before to 90 min after, nearest wins, a tie asks; files
without a match and deliveries without a file are listed; an existing recording is replaced only after confirmation
(same recording id). `.vtt` goes with its recording.

**Long uploads keep what is finished** (2026-12-23, `library/uploadRun.ts`, `home/folderRun.ts`, `pictures/packageRun.ts`):
- Before the first upload the chosen files are weighed against the free space of the library (`loadFiles` → `total`,
  `quota`): „Needs 3.2 GB, 1.9 GB free." If they do not fit, the button stays off.
- Progress is shown in files and in bytes. A request that did not reach the service is tried again, at most three times
  (`retrying`; one envelope again with the same id, where 409 means it arrived). A no of the service stands.
- Folder: each recording is saved at its delivery as soon as its files are up. If the run stops, what is saved stays and
  only the files of the failed recording are removed. Choosing the folder again skips the files already stored at their
  delivery (`stored`, by file name) unless the author ticks them.
- Package: first all entries in one save without their files, then file by file, each attached to its saved entry at once
  (`attachStored`). An entry without id and key gets an id from the library, its place and its content (`packageIds`), so
  the same package again finds it instead of saving it twice. Choosing the same package again uploads only the missing
  files. Attaching uses plain saves, so undoing the package import may then report later changes.
- Check: `app-library-resume-upload-check`.

**One sermon page** (`page/`, `kazania/kazanie/<text>/<view>/<point>/<delivery>`, `-` for an empty step): header (series
picture, breadcrumbs structure › day › audience, previous / next, the same day for others) → Konspekt → deliveries
(place, or the station's place marked as derived) → four views **Tafla, Transkrypt, Artykuł, Plan** that keep the chosen
point and delivery → materials, parallels → „Na ten dzień" (companions) → shared parts and blocks → prepared plan and
text, folded when empty. **One player** per page (`playerBus.ts`, `page/pagePlayer.tsx`): every view follows it; a click
on a point plays exactly its stretch of a delivery (`stretch.ts`: from its start to the next later start, snapped to a
transcript paragraph); per point, which deliveries said it, short, skipped, moved. The public page (`SermonPage.tsx`)
shows the same views without notes and proposals; published deliveries carry `coverage` and `added`.

**Point ids are the anchor everywhere** — plan, coverage, board, notes, article markers. A point of an included block is
`z5/t3`.

**Building blocks** (`blocks.ts`, `blockUsage.ts`, `blockPage/`): a `text` with `use: "block"`. A plan point
`{ "id": "z5", "include": "@block", "skip": ["t4"], "order": ["t1","t3"] }` takes it whole; a change to the block shows in
every sermon. The block page has the usage table (rows = uses × deliveries, columns = block points; a cell plays that
stretch), "used in N", chapters and blocks that include it, `parallels` basis / derived. *Make a block from this*: the
chosen run of points moves into a new block, the include point takes the head's id, so old ids become `z5/<old>` in
coverage, `added`, notes, board and article markers. **Repeat warning**: an earlier delivery of another text said a block
point to the same place (audiences overlap or unknown) within 12 months, or anywhere in the same structure. Include
cycles are refused by the import.

**Tafla** (`board/`): the board is a scene of the scene module generated from the plan (`boardScene.ts`, kit `sermon`:
core, group, thought, quote, example, question, application, unsaid, note, block, picture; links returns, leads,
contrasts, answers, illustrates, in; radial space; zoom levels far / middle / near) — never a stored scene. The author's
changes are `text.board`: `core`, `groups`, `links`, `pins` (positions in 1600×1000 units; moved only on a wide screen),
own `ways`; the import merges a board key by key. Ways: Plan, each delivery in spoken order, Artykuł, own ways; compare
two in two colours; play = camera flight; „Podążaj za nagraniem" follows the page's player. Layer **„Do poprawki"**
(author only): notes `improve` {kind unsaid|unclear|add|image|order|slip, point, after, text, sentence, delivery, at,
state open|done|dropped, public}; „Zrobione" turns a note into a plan change with undo (`taflaModel.ts`: add → new point
under its point; unsaid → new point; unclear → sentence appended; image → words replaced; order → moved after `after`;
slip → no change; inside a block a new point instead, a block is never changed from a sermon). Notes reach readers only
with `public: "yes"`. The structure board (`StructureBoard.tsx`) shows each sermon as an island. A sermon scene can be
placed by reference on pages, slides and Cogita show steps (`{"scene": {"sermon": "@key"}}`, `sceneRef.ts`,
scene-module-format.md).

**One picture per series** (`picture.ts`, `pictures/`): field `picture` {file | package, alt, caption, credit, focus
{x,y} 0–1, accent} on project, node, text, station; text → deepest node → project. Shown as the header of the structure
page and of each sermon page, cards in Droga / Cykle / Lektorium, the faded background of both boards, the LaTeX cover.
The accent is taken from the picture or picked, then darkened / lightened until it reads ≥ 4.5:1 on the hardest ground of each
mode (`--wk-soft`, so also on surface and ground). One click sets the focal point; an image dropped on a structure in Porządek attaches it.

**Package import** (`package.ts`, `pictures/PackagePanel.tsx`): a ZIP with `scriptorium.json` + files; `"package": "path"`
on any file field (`"<sub>Package"` for a media sub-field, e.g. `vttPackage`); `x.vtt` beside `x.mp3` becomes the
transcript when there is none; a PDF no entry names becomes a material „Oryginał (PDF)" (role `original`) of its project
(folder or file name = project key, else the only project); missing and unused files are listed; a re-import takes over
stored files by id or path (nothing twice); a recording over 500 MB or another file over 50 MB needs a web address instead.

**Recordings in pieces** (2026-12-23, every recording since 2026-12-25, `cogita/media/fileLimit.ts`): the limit of a file comes
from ONE function. Every audio and video file, short or long, goes up in pieces (`LibraryStore.upload` → `mediaStore.ts`
`uploadPieces`, up to 500 MB, each piece retried). The piece size is `mediaSeal.ts` `pieceFor(size)` =
max(1 MiB, size ÷ 199 rounded up to 64 KiB): a 9 MB sermon is nine pieces of 1 MiB and starts after the first one; 500 MB is
196 pieces of 2.56 MiB, within the service's 200 parts. The head carries the size, so files stored before (one envelope, or
4 MiB pieces) play as they are. Everything else stays one envelope up to 50 MB. The reference keeps `pieced`, `piece` and `pieces` through saving,
export, import and the import check. `LibraryStore.openFile` plays such a file through the service worker in ranges, so a
jump fetches only the pieces at that point. This also works for readers without an account, through the public sealed copy.
`SermonPlayer` releases the stream when it closes (`releaseSource`). `LibraryStore.fileBlob` opens it piece by piece for
copying (`carryFiles`) and publishing (`publishRun.ts`), and the copy is sealed again in pieces. Deleting is the same for
both kinds: one `library_file` row. **On the device:** a recording that really plays (not one a page only opened) up to 50 MB
(25 MB in the browser) stays on the device, sealed, piece by piece, in the cache the service worker reads first
(`mediaOffline.ts` `keepFileOffline`, `LibraryStore.openFile` → `keepOnFirstPlay`); only in an account's store, never in the
strict mode, emptied at signing out; 200 MB (1 GB in the app) in all, the longest unused first. `LibraryStore.keepFileHere`
keeps one on purpose, of any size. So a kept recording plays with the network off. `cogita/files.ts` `fileUrl` plays a pieced
reference too, wherever it is shown. Check: `app-library-long-media-check` (and `app-media-check`).

**Stations** (kind `station`: place, parish, from, to, role, note, picture): a text or delivery without `place` gets the
station of its date, shown as derived, never stored (`stations.ts`). Overlaps are a warning.

**Texts of every kind**: kinds article, devotion, meditation, catechesis, interview, booklet; a starter set of text types
in `templates/sermons/rodzaje-tekstow.json`. `origin` own | adapted | quoted (+ `source`) — **quoted is never published**
(refused; a public text that becomes quoted is withdrawn at the next publish); `fiction` character | story + `fictionNote`;
`lang`; parallels `translation`. Omission block `::: pominięte {źródło="@key" powód="…"}` … `:::` (also `omitted` /
`ausgelassen`, `source` / `quelle`, `reason` / `grund`). **Strands**: project `strands` {key, name, description}, a heading
`## … {strand=key}`; the read-through `kazania/watek/<project>/<strand>` and the Lektorium filter `?lr=`. Body paragraphs
start with `{point=z3}` for the Artykuł view. **Companions** „Na ten dzień": materials with a `role` (meditation, card,
picture, youth, article, leaflet, original, draft, music) or pointing at a text, on the text, its nodes and the project.
Lektorium: filters by kind, language (`?lg=`) and strand, „adaptacja" label, the fiction note, picture cards; blocks go
along with the texts that include them (`SermonContent.blocks`), never on their own.

**Import checks** (`docCheck.ts`, messages `sermonImport.*`): errors — a point in two groups, unknown link or note kind,
include cycle, focus outside 0–1, quoted into a public Scriptorium; warnings — unknown point ids (groups, links, ways,
notes, coverage), include of a non-block, skip/order the block lacks, unknown strand, picture without file and package,
station overlap.

## Finished or being built, indexes, open points, new versions (2026-12-25)

What the archive needs in its data. No migration: all fields of the sealed entry documents, all optional.

**Finished or being built** is one function, `library/finished.ts` (`isFinished`, `finishedIn` for a whole store), used by
the views, the import preview and the AI snapshot:

| Kind | Finished when |
|---|---|
| `text` | `status: final`, or it has a delivery and its status is not idea / draft / revision |
| `project` | `status: done`, or `projectType: index` |
| `node` | its project is finished, or `status: done` |
| `delivery` | always |
| `work` (Library), quote, person, music, Liturgia | always, unless a work's own `status` (same words as a text) says otherwise |
| anything with `revises` | never |

The snapshot carries `state: finished | building` per entry of Library and Scriptorium; MCP returns it in `search_entries`,
`get_entry`, `fetch` and the readable text („Stan").

**A draft of a new version** (`revises: <id>` on text, node, project and work, same kind): it never stands on the shelf (no
sermon, no structure), is never offered as the target of a link (`RefPicker`, the name finder of imports) and is never
published (`publishBlock.ts`). The original keeps its id, its name and its links. „Gotowe" (writing it over the original)
comes with the workshop. A version is not a draft: two valid wordings of a prayer or a song stand side by side (Liturgia).

**Indexes** (`projectType: index`, `entrance: theme | occasion`, levels as any project): an entrance to the archive, finished
by definition and never a structure — `structuresIn` (`sermons/sermonModel.ts`) leaves it out, so places, "is a sermon",
breadcrumbs, previous/next, counts, print and publishing ignore it. A node of an index may have `text` (my own overview of
the question — private: it is no sermon by its place, published only like any text) and `intro`. The import warns about a
second index for the same entrance (`archiveChecks.ts`). `isSermonProject` counts only retreat, roraty and series (no longer
"has some kinds"). `musical` is a project type too (levels Akt / Numer / Część).

**Open points** (`questions` on project, node, text and delivery; item `{ id, text, at, answer, hold, done }`, `openPoints.ts`):
`at` is a moment in the recording, `hold: yes` keeps the text or delivery from the public until it is settled (`done: yes`) —
publishing refuses and names the point. **The import rule:** an import adds points and may change the words of an unanswered
one; it never answers one (an imported `answer` or `done` is dropped), never reopens or changes an answered one, and never
removes one (not even with `"questions$": "replace"`). A point is recognised by its id, else by its words. Never public.

**Music of a work:** a `materials` item `{ "role": "music", "ref": "@nr-7" }` points at a piece, score or recording in the
Library. **Places of service:** `station.parish` may hold the address of an area (`area:<id>`); the title then names only the
place (the area's name is sealed). **Text types** must not repeat what every text has: a field like „Dla kogo", „Grupa
wiekowa", „Cykl" or „Dzień" is kept, with a warning naming the core field (`repeatsCore`); the starter set
(`templates/sermons/rodzaje-tekstow.json`) has none of them any more.

## The workshop: W toku, the desk, Gotowe and Nowa wersja (2026-12-25)

A Scriptorium opens on its **workshop** (`scriptorium/workshop/`, address `scriptorium/<id>`); what is finished stands on the
Library shelf (LIBRARY.md, "The shelf"). Nothing is stored for it: every list is read from the entries (`workshopModel.ts`).

- **W toku**: everything not finished (`library/finished.ts`) — the next sermon first (the unfinished text with the nearest date
  from today on), then by the last change: running series, works, the musical, single texts, drafts of a new version. A chapter
  is reached through its work, a sermon of a running series through the series. "Everything in progress" opens the rest in place.
- **The desk**, shown only when it holds something: *Zdecyduj* (open points without an answer), *Odsłuchaj* (those with a moment
  `at`), *Zatwierdź sprostowania* (corrections an import proposed), and the context notes, a list of their own ("Context
  notes" below). `warsztat/<zdecyduj|odsluchaj|sprostowania>[/<n>]` shows one
  item at a time with a link to its place (the recording at its second, `?t=`); after an answer the list is read again, so the
  next one follows.
- **Opublikuj**: what changed since it was published, and the publish view. There the preview shows what nobody has read yet as
  it will go out, marked with a dashed line in place, and one button „Sprawdzone, opublikuj" (takes every proposal of the text
  and its deliveries, then publishes). An edition can go into a Scriptorium of **any** other area I write in (decision 9): a
  public one for everyone, a group's for its members (`useSermonDesk` targets, the public ones first).
- **Dodaj**: recording (Zapis), text, import. The tools stay in the tab bar; the five ways of working are a tool now
  („Sposoby pracy"). The bare `kazania` leads to the shelf (Droga).
- One quiet line at the bottom, „Jeszcze nieczytane: N", opens the review queue; nothing else counts it.

**Gotowe and Nowa wersja** (`FinishBar.tsx`, at a text in its editor and on the sermon page, at a work in its editor):
„Gotowe" sets the finished status (text `final`, project `done`) and asks for whom — only me, a group, everyone; for others the
publish view opens with that area's Scriptorium chosen. „Nowa wersja" (only of something finished) makes a draft of its own
with `revises` in my private Scriptorium (in the same one when I have none); the shelf keeps the old one. „Gotowe" on the draft
writes it over the original — the original keeps its id, its key and its links, a delivery or node that named the draft names
the original, the store's history keeps the old version — and the draft goes. A draft never goes into an edition. Check:
`app-workshop-check`.

## One page for every text, one way to a recording's delivery, series as data (2026-12-25)

- **Every text opens on the one page** (`kazania/kazanie/<id>`): a sermon, an article, a booklet day. Its views follow what it has
  (`viewsOf`, `page/pageModel.ts`): Tafla and Plan with a plan or a board, Transkrypt with a delivery that holds a transcript or a
  recording, Artykuł with a body; the author has „Edytuj tekst" there. Lists of the shelf and the sermon home open the page
  (`itemHref`); the workshop opens a text in the making in its editor.
- **One function finds the delivery a recording belongs to** — `deliveryFor(name, deliveries)` in `home/folderMatch.ts`, by the date
  and time in the file's name. The folder upload uses it, Zapis goes through the folder upload first, and a package says where a
  recording the document names nowhere would fit (`report.fits`, a warning; never attached on its own).
- **What counts as a series is data** beside the type list (`PROJECT_TYPE_COUNTS`, `projectTypeCounts` in `libraryKinds.ts`):
  'series' (series, retreat, Roraty), 'book' (book, collection, article, program), neither (decided by whether its parts were
  preached). Project types the owner defines as entries are not built yet (see the status file).

## Songbooks (2026-12-27)

A project with `projectType: "songbook"` is a selection of songs, texts and hours and has a page of its own
(`songbook/SongbookView.tsx`, model `songbook.ts`): order, own numbers, version, stanzas, the screen, „Together", a booklet.
It stands in the list of works under „Songbooks", not among the works with progress. The format and the rules:
[LITURGY.md](LITURGY.md) "Songs and songbooks". A `ref` of a material reaches a text of Liturgia in another collection, by id
or `@key`, with the usual checks of an import; one that is not there is reported.

## A safe import: where things belong, the preview, the public tick (2026-12-25)

- **One table "what belongs where"** lives in code: `library/belongs.ts` (`BELONGS`, 16 rows: a contact, office notes, my
  notes, the next sermon, a new version, open points, a musical's plan, a finished text, an edition for others, a
  songbook, sources, music, prayers, versions, song words, knowledge). `belongsTable()` writes it as markdown; it stands at
  the end of the formats `library` and `scriptorium` and as the guide `guide-where`, which the MCP instructions append
  (`AiMcp.Instructions`). The words are in `libraryData.belongs.*`; change the table there and regenerate.
- **The preview says where things will stand** (`library/importStand.ts`): one line „Po imporcie: N gotowych na półce · M
  w warsztacie · K otwartych spraw (H wstrzymanych)" (finished by `finished.ts`), and **look-alikes in one grouped line**
  per kind of likeness: the same day and occasion, the same start of a transcript (80 folded letters, at least 40), two
  versions of the same music side by side. Both the Scriptorium and the Library import (only `recreatio/library`) show
  them.
- **A public area** (`library.areaPublic`): the import panel shows a warning and a tick to confirm it;
  saving without the tick is refused (`useMissingGate(publicArea)`, `PublicTick` in `MissingLinks.tsx`; the package panel
  too). The head of the Library and the Scriptorium says who reads them (`ReadersLine.tsx`: members, or everyone).
- **The data guides** `archiveDataFormat.ts` (Scriptorium) and `library/libraryDataFormat.ts` (Library) explain the
  fields of package 3 with a made-up example; both are appended to their format descriptions.
- **Undo after a later import**: when many entries were changed since (a recordings import on every delivery), the undo
  panel offers one choice for all („Dla wszystkich: zachowaj późniejsze zmiany / przywróć dawny stan") above the
  per-entry choices.
- **Old open copies**: `backend/Api/Sql/diagnostics/ls-open-copies.sql` counts what is left of the open copies from before
  22 October 2026 (entries, references, files). It only reads; it is not a migration. 0152 (dropping the columns) is
  written only after the owner's count says 0.
- **The rehearsal** (2026-12-25, made-up archive of the owner's size: 689 texts, 252 deliveries, 41 projects, 300 nodes,
  a world of 1 003 entries, 252 recordings of together 4.45 GB): the real planners, sealing and undo in Node, then the
  service's own checks and writes (`ReadSaveMany`, `LockPartAsync`, `RoomAsync`, `WritePartAsync`) on LocalDB.
  - archive: plan 0.4–6 s, 1 326 entries sealed to 19 MB → 2 pieces (the staged save); peak memory ~340 MB in Node;
    LocalDB 1.0 s. recordings: 252 deliveries changed, 0.4–1.1 s plan, 0.7 s LocalDB; files would go in 4 676 pieces of
    1 MiB. The archive a second time: 0 changes, recordings kept. Undo: 1 284 entries to the trash, 252 conflicts (the
    recordings import changed the deliveries) — one choice for all; LocalDB 1.5 s. A stale resend of the archive is
    refused whole.
  - After the undo the database holds every overwritten envelope as an old version (1 578) and the trash copies: an undo
    does not make data disappear. Only emptying the trash (and „Zapomnij", package 5) does.
  - Not rehearsed: the upload of the file bytes and the HTTP / sign-in around the save.

## Context notes (2026-12-26)

A correction item with `kind: "context"` („Kontekst" / „Zusammenhang" / „Context") says what a sentence means where it stands, when
it is easily misused on its own. `was` holds how the words sound alone, `right` the context. It is **not a mistake**: it is
counted and headed separately everywhere (desk, page, preview, import), `was` is quiet and never struck through.
Code: `sermons/context.ts` (what it is, where its passage begins, the text to copy), `page/ContextNote.tsx`.

- **Shown without a tap:** in the transcript at the quoted words; beside the player while its passage plays; after a link or a
  search hit (`?t=`), which then begins at the beginning of the passage. In Tafla and Konspekt the plan point carries a small
  mark that opens it; nothing is drawn into the picture. Copying words that carry a note copies date, title, the link to
  the second and the note with them.
- **Accepting:** a list of its own on the desk (`workshop/ContextDesk.tsx`), one question for the whole list, „May everyone see
  these notes?", then sermon by sermon. A sermon's notes go to the delivery in the wider circle in one save; the same import
  again brings none back. There is no button that accepts everything at once.
- **Before an area is opened** (`areas/OpenArea.tsx`) every sermon with context notes nobody accepted is named, with the way there.
- Check: `app-context-check` (PART=flow | views).

## A sermon walks through its boards (2026-12-28)

A sermon can say which boards of a knowledge base it uses and where in the recording it speaks of what. The view „Tafla" then
follows the recording from board to board; every other sermon keeps its board made from the plan. Boards, cards and questions
stand once in the base ([COGITA.md](COGITA.md) "Boards"); here lies only what was said. Code: `sermons/passages/`,
`cogita/boards/ui/`.

- **Data.** On the text `boards` (`board`, `role` main / side) and `issues` (the questions it answers). On the delivery `passages`:
  `from`, `to`, `quote` (the exact words), `on` (elements of boards, an element of a board inside another, a connection), `issues`
  with `role` core / support, `needs` (passages without which a core one misleads), `own`, `caption`, `kinds`. `cues` keeps the exact
  times of the subtitle file, sealed. For older deliveries a button reads them from the attached VTT (`TimesField.tsx`).
- **One home** (2026-12-28, "Calm boards"). The board with `role: "main"` is the home of the sermon: the walk begins there, goes to a board
  beneath it when the sermon stays there, and comes back. Several "main": the first one. A stretch of less than 4 s on another board does
  not open it, the board that is there marks what is meant. A flat block is no stop. The import advises (`homeCheck.ts`, never refuses):
  no main board or several, a board that cannot be reached from it, more than six boards, a change more often than every 40 s, a stay
  under 8 s.
- **The walk** (`walk.ts`, `BoardWalk.tsx`): one plan (`planWalk`), three clocks — with the recording (`walkOf`), by itself without sound
  (`readWalk`), step by step (`wayOf`); all three visit the same boards in the same order. The picture is there before the words, at
  most one movement at a time (W11, W12), the rest stays readable; the words of the sermon stand in two lines under the picture. A
  line shows all passages. „Only what was said here" leaves out what this sermon did not touch. Tapping an element shows its
  places in every sermon. With the choice "Animacje" reduced or off nothing travels, so there are no stations on the way either: the
  next board stands there at once, on all three clocks.
- **The board grows with the sermon** (2027-01-02, `passages/growth.ts`). The passages are the steps of the list that
  [COGITA.md](COGITA.md) "A board that is built up" describes: at the beginning only the bones of a board are there, each passage
  brings what it speaks of (`on`, `links`), and with the last one the whole board stands. On a small picture of a board the same holds.
  Nobody has to write anything for it: the order of the passages is the order in which the board grows. Two fields of a passage for what
  should not stay: `back` (stands back from here, still readable) and `hide` (gone from here, its place stays empty; the exception).
  Both name only exactly this thing; the same card on another board stays. All three clocks and a jump show the same picture. An
  unknown name in them is an error like in `on`; everything else the import only advises: hidden and spoken of again within 45 s,
  hidden although it carries the board, more hidden than stays. In the check (`check/standing.ts`) the author taps a thing of the
  board and chooses Stays / Stands back / Goes, and from which passage.
- **The switch and the speed.** "Build up" (key B) is on by default and one setting of the device; off, every board stands there whole
  from the beginning. Beside it the speed (1×, 1.25×, 1.5×, 2×; `cogita/media/rate.ts`, `SpeedButton.tsx`): one button, one setting,
  the same in the walk and beside the player of the sermon's page; the pitch of the voice is kept. The walk is planned for the
  speed that is heard, so the shortest stay and the movements keep their real time.
- **Places one after another** (`PieceBar.tsx`): „Hear the answer" on the page of a question plays the core passages and what they
  need, across sermons, names date and occasion, marks every jump and shows the context note of what is heard.
- **Everything imported is a proposal.** The check (`kazania/sprawdz/<text>`, `passages/check/`) is a task of the review queue with
  four steps: the subjects; the board; places to listen to (words probably misheard, places the assistant was unsure of);
  sentences that are not from the author, and gaps. „Fits" takes the ordinary things of the first two in one save; the other
  two are asked one by one, and there is no "accept everything". One tap plays two seconds before the place, the answer
  changes the transcript, the next place plays by itself. Nothing about the check is stored: its steps follow from what is
  unanswered, so one can stop anywhere. In a public area what waits lies in the narrower circle's addition.
- **Change** (`ChangeItem.tsx`): other words, another card, split one, join two, where it stands. Passages that pointed there are
  listed and asked again.
- **Topics**: „Tematy" on the shelf and in the public room lists the questions first and the remaining topic words below. A
  word that is another name of a question is not listed beside it (`cogita/boards/issueTopics.ts`).
- **For visitors** (`RoomCard.tsx`): the same Tafla; `?lzg=<id>` is the page of a question over the sermons of this room. Nothing
  that waits for the author's yes is on the page or in what the service hands out.
- **For an assistant**: `guide-sermon` (from the subtitle file to the import), `guide-boards`, `get_boards`, `get_cues`. Without a connection:
  Describe → „For a chat without a connection" copies or saves both guides with the vocabulary and the map as one Markdown file.
- Checks: `app-boards-check` (also a made-up sermon of six minutes on the three clocks), `app-boards-walk-check` (the same in a browser, with a recording that has only a clock), `app-boards-build-check` and `app-boards-build-screen-check` (boards that grow, as a rule and as pictures), `app-sermon-speed-check`, `app-boards-guide-check`, `app-boards-scale-check`. Example, all made up:
  `templates/sermons/przyklad-tablice.json` (`example-sermon-boards`).

## Check a sentence (2026-12-26)

"Did he say this?" — somebody pastes a sentence and sees whether these words stand in a published recording or text, what
stands before and after, and hears it. Code: `sermons/sentence/` — `sentence.ts` (pure: comparing), `sources.ts` (what is
searched), `SentenceCheck.tsx` (the screen). It is a mode of the search that exists, over the same sermons and items; no second
index. No name of an author is in the code.

- **Entrances:** the page module `sermons` with `"view": "zdanie"` (give it a page of its own and its address is the short link
  for people); the search of the public room (`?lv=zdanie`); „Check a sentence" on every sermon's page; the shelf
  (`#/workspace/library/polka/zdanie`).
- **Comparing** is only comparing words, no AI. Case, punctuation, accents and filler words do not matter; other endings and
  a misheard word count as "nearly the same". It goes over paragraph borders, and through transcripts, prepared texts and
  articles. Input: from 3 to 160 words, also subtitles of a clip (rolling lines count once). A date or a year, when given,
  brings that day first. Order: how much of the sentence stands there, the recording before the text, then the newer.
- **Three answers.** *These words stand here* — the passage with the words marked, the context note open, the player 5 seconds
  earlier, the way to all of it. *Something similar stands here, but not these words* — both side by side, with what is
  missing, what stands there instead, and every piece that was cut out with its number of words. *Not found* — with the
  numbers of recordings and texts published here, counted at that moment, and the recordings without a transcript. Never
  "false" or "not said".
- **Strict on purpose:** a sentence with more than two words left out in the middle is never "these words stand here"; nor one where a
  word is replaced by quite another, or where a word that turns the meaning („nie", "not", „nur") is missing, also directly
  before or after the quoted words. Two halves from two texts are two places, and the page says so.
- **Privacy.** What is typed is not sent, stored or put into the address; only „Copy link" puts it into a link. A visitor's
  page asks for nothing beyond the public collection, so a narrower circle can change neither the answer nor its time. Signed in,
  hits of my own circles that are not public stand under the answer in a list of their own.
- A time inside a paragraph is reckoned from its words and said as "about".
- Check: `app-sentence-check` (PART=flow | big | views) — with 3.4 million characters of transcripts on a processor slowed four
  times.

## The recording as it was (2026-12-26)

Under a recording stand its length, its SHA-256 and a button that saves the file as it is, so that a clip can be compared
with the original. Code: `sermons/recording/`, `core/sha256.ts`, `cogita/media/mediaFacts.ts`.

- The file reference carries `sha256`, `seconds`, `bytes`, measured in the browser when a sound or film goes up
  (`LibraryStore.upload`). For recordings that lay there before: when their author plays them, or with the button beside
  them — not on its own while the device saves data. It is written where the recording lies, and only if I may write there.
- An edition made before shows them after it is published again.
- `recordings[].silenced: "yes"` says that this file is a silenced copy. `gaps` say where something is muted or left out, how
  long and why; they stand under every player, at every answer of „Check a sentence", and always go out with an edition.
  Both are entered in the delivery's editor or come with an import.

## Circles: public and private beside each other (2026-12-25)

Where to write: open the circle that should read it and write there („Gdzie co jest"). Old collections from before are
tidied up in Settings → „Tidy up collections" (LIBRARY.md, "Tidy up what was there before"): compare, take over, redirect,
remove; from a public one things leave at once and completely, the undo copy lies in a private collection. The rule for all parts:
[ARCHITECTURE.md](ARCHITECTURE.md), "Public is the base".

A Scriptorium can belong to wider ones (Settings → who sees → „Belongs to"); the model is in
[LIBRARY.md](LIBRARY.md), "Circles". In the Scriptorium it means:

- the line „You write in … · also shown …" and „Show as …" under the readers line;
- the wider circle's texts, deliveries and nodes stand in the lists of the narrower one, marked with its name; a
  click shows them read-only with this circle's additions and the addition editor;
- the sermon page shows fillings of open places at their place and the box „Added in narrower circles"; notes to improve,
  open points and corrections of an addition stand at their plan point or moment, as they do for an entry of its own;
- the desk shows open points and corrections that lie in additions, saves the answer there, and asks once before an
  accepted correction goes out to everyone (LIBRARY.md, "Additions and open places");
- the editor's side panel has the circle box: move private work out of a circle others read, make an open place
  from a passage (the words go into a narrower circle, one save over both), links inwards named.
- moving a text outwards („make public") replaces publishing by copy: the original moves, private work and private fields
  stay here as the addition, earlier versions stay here; existing editions can be replaced by moving (Settings). The way
  back joins the addition again. See LIBRARY.md, "Moving outwards and inwards".

## Printing: LaTeX

Printing goes through LaTeX (`scriptorium/latex.ts`). The page draws the markup as HTML; the same parse tree is written
out as one self-contained `.tex` file for `pdflatex` or `lualatex` (UTF-8, Polish babel, no separate bibliography
file).

- **A text** becomes an `article`: title page, the meta line, the type's fields, the plan (nested `enumerate`,
  footnotes) before the body, `##` → `\section*`, quotes and embedded statements (their tables as `tabular`), notes and
  citations of sources as `\footnote` in the Polish style (`dz. cyt.`, `Tamże`), citations of own entries by their
  title in the line (`(zob. \emph{…})`), and "Źródła" at the end.
- **"Plan na ambonę"** (`planToLatex`): only the plan, for the pulpit — one page, 14 pt, quotes in full.
- **A project** becomes a `book`: outline headings → `\part*`, texts → `\chapter*` in outline order, one table of
  contents, footnotes counted over the whole book, sources once at the end.
- **Where:** the editor's side panel "LaTeX" (download, copy, preview). The `writing` module offers "Pobierz do druku
  (LaTeX)" from what the reader can see.

## Pages

**Page texts.** Longer texts that are writing (articles, course texts, sermons) live in the Scriptorium; pages show
them through `writing` and `writings`. Short layout copy (headlines, notices, hours) stays inline in page modules.
`pageDescription()` says this rule to an AI.

| kind | shows | sizes |
|---|---|---|
| `writing` — Tekst ze skryptorium | one text | strip: a button; block: title, date and opening; tall or fullscreen: the full text — header → Wygłoszenia (choosing one opens its player, summary and transcript) → Plan (numbered 1, 1.1, 2; with a delivery chosen ✓ said / ◐ short / ✕ skipped, times that jump in the player, what was added after its point) → body → further information, footnotes, sources |
| `sermons` — Lektorium | the published sermons of a public Scriptorium (2026-12-20) | strip: the newest; block: the last ones; tall and fullscreen: the whole room (above, "The public room") |
| `sermon-showcase` — Galeria kazań | the same sermons for people who do not search: one large, the others as pictures (above, "The gallery of sermons") | strip: title and play; block: the large sermon; tall and fullscreen: the gallery as well |
| `writings` — Archiwum tekstów | the texts of a Scriptorium or of one project, newest first | strip: the newest; block: recent texts; tall and fullscreen: the whole archive — search, a filter per axis, **Lista** (year headings) and **Drzewo** (the values of an axis with counts); **Tabela** only where it was set as the start before step 10 |

- **The archive's axes are the reference fields of the text types** (`archive.ts`, `ArchiveCard.tsx`; P5): every
  reference field of a type is an axis — the same key in several types is one axis — and its values are the entries
  the texts point at ("Tajemnica: Zwiastowanie, Nawiedzenie…"), by name; a target the reader cannot open is no value.
  Projects ("Cykl") are an axis too. One value per axis; different axes add up (AND); a value is counted without its
  own axis's filter, so the other values stay visible. **Decided:** the archive stays its own module, not a preset of
  "Widok" — a visitor needs only the Scriptorium, no knowledge base. Tables and matrices over Nauka are the module
  "Widok" (COGITA.md §2.3).
- The state is in the address: `?t=` (open text), `?tw=` (chosen delivery), `?tu=` (view), `?tq=` (search), `?tf=`
  (chosen values), `?to=` (order). A link to a delivery opens its sermon with it chosen.
- Both modules read a Scriptorium through the key `scriptorium`; an older page with `library` still renders
  (`read()` falls back). A module whose Scriptorium has gone shows a notice.

## In Nauka

- **A knowledge base can list Scriptoria as sources** (Ustawienia → Źródła), next to libraries and other bases.
- **Text types are kinds there** (`cogita/kinds.ts` `textTypeKind`): a text carries its type as a second kind, so its
  type fields stand next to the core fields. Views group by them, a matrix "Tajemnica × Obszar" places sermons by them
  next to comments, filters, columns and card templates read them. They are kinds of another part: pointed at and
  learned from, never created in the base. "+ Nowy wpis tutaj" in a matrix cell creates a sermon of the type in the
  Scriptorium that holds the type, with the cell's values in its fields.

## JSON

- **Format `recreatio/scriptorium` version 1** (`scriptoriumJson.ts`, with the Library's import engine): `texttype`,
  `text`, `delivery`, `project`, with `@key` references.
  - In a text type, a reference field's targets may be Cogita kind names ("Tajemnica").
  - In a text, values of type fields may name Cogita entries by name ("Zwiastowanie"), places as
    `{ "value", "locator" }`, numbers with units; unknown fields and names are reported.
  - A file with sources, comments or topics is refused, naming where they belong.
  - 2026-12-25 — names find their target in exactly one place (`@name`, `@@handle:@name` for a tower of a knowledge base,
    an id), or the import says so: two places stop it, a link without a target is listed and saving waits for a tick
    (LIBRARY.md → „A name finds its target, or says so"). The lens no longer takes the first base that knows a name.
- `scriptoriumDescription()` (Polish) describes all four kinds, text types with a worked example ("Kazanie maryjne"
  with Tajemnica, Obszar and a Scripture place), the markup and Scripture places. Every JSON panel of the Scriptorium
  shows it.
- **Read by an AI** (0126): the area's AI link (area → Dostęp → "Dostęp dla AI") can include the Scriptorium; the
  assistant then searches the texts, deliveries, projects and text types and reads each with its references
  (LIBRARY.md → "An AI reads the three parts"). A text's text type is its second kind there, and the type's fields
  are described like any kind's.

### Correcting by import: remove, replace, merge, trash, undo (2026-12-23)

The import corrects as well as adds (`importFix.ts`, read before the plan; the AI-facing text is
`scriptoriumFix.guide`, appended to `scriptoriumDescription()`).

- **Remove an entry**: `{"kind","id"|"key","remove":true, "clearRefs"?: true}` for node, rule, unittemplate, text,
  delivery, project, station and texttype.
  - Refused with a warning:
    - a published entry (a `publication` in a loaded store names it, or `publishedAt`);
    - an accepted entry (`review: accepted` / `acceptedSig`);
    - a text whose deliveries the same import neither removes nor moves;
    - a project with nodes or texts;
    - a node with children.
  - References to it are listed in the preview. They are cleared only with `clearRefs`; a mention inside text is
    kept, with a warning.
- **Remove a list item**: `{"id":"…","remove":true}` inside a list that merges by id. These are materials,
  parallels, improve, corrections, coverage, added, the plan points, strands, project levels, and the board's
  groups, links and ways.
  - A plan point still used by coverage, added, a block's skip/order, notes, the board or a `{point=…}` marker is
    removed only together with them; otherwise the preview names them.
  - A point inside an included block is never removed.
- **Replace a list**: `"<field>$": "replace"` makes the given list the whole list. Verdict items are kept, with a
  warning: checked corrections and proposals, and node passages with a verdict.
- **Clear a field**: `null`.
- **Move**: a delivery whose texts change shows „przeniesione z X do Y".
- **Merge**: `{"kind":"text","id":"<duplicate>","mergeInto":"@orig"}`.
  - Every reference to the duplicate is rewritten. Its deliveries, materials, parallels and improve move to the
    original; notes follow the deliveries.
  - The duplicate goes to the trash. Its id stays as a redirect (`_merged`), so `store.get` still finds the
    original.
- **Preview** (`JsonPanel` groups): „Usunięte", „Przeniesione" and „Zastąpione listy" are open by default, beside
  „Nowe" and „Zmienione", and each line shows its consequences. A re-import of the same file says it changes
  nothing.
- **Trash** (kind `trash`, `trash.ts`, tab „Kosz", `TrashView.tsx`).
  - Every removed entry is kept whole, with its version and files.
  - The removal and the trash entry are one save; files are never deleted then (`saveAll(…, {keepFiles})`).
  - Restore re-saves under the same id with the tombstone's version (`SaveInput.restoreVersion`), so every
    reference works again.
  - After 30 days a writer's opening of the Kosz empties it. Emptying is the only real deletion; files still
    named by a live entry stay.
- **Undo** (`importUndo.ts`, `UndoImportPanel.tsx`; in „Importy" in the Kosz and under the last import of a work).
  - Every import writes `importlog` records with an `importId` and `undo`: per entry, created, changed with the old
    and new value of each field, removed or merged, plus fingerprints. Large imports are split at about 2.5 MB per
    record.
  - „Cofnij ten import" works like this:
    - restores old values;
    - sends what the import created to the trash;
    - brings back what it removed or merged.
  - If a later edit touched the same field, the panel asks per entry: keep the later edit or take the old value.
  - An undone run is marked `undoneAt`; the undo itself can be restored from the trash.
- `check_import` (`scriptorium`) fills `removals` for all kinds. Against the empty state of the server it says that
  removals can only be judged in the app.

## Files

`frontend/src/app/scriptorium/`: `ScriptoriumView.tsx` (list, tabs, settings), `WritingEditor.tsx`, `TextForm.tsx`,
`PlanEditor.tsx`, `DeliveryForm.tsx`, `TextTypeEditor.tsx`, `TypeFields.tsx`, `textTypes.ts` (reading a type, its
lines and marks), `lens.ts`, `TextArticle.tsx` and `SermonParts.tsx` (drawing), `WritingCard.tsx`, `ArchiveCard.tsx`,
`archive.ts`, `archiveLayout.ts`, `sermon.ts` (plan, coverage, prompts), `latex.ts`, `WritingTools.tsx`,
`WritingBoxes.tsx`, `scriptoriumJson.ts`, `format.ts`. Page parts: `pages/parts/writing.tsx`, `writings.tsx`.
Sermons: `scriptorium/sermons/` — `sermonModel.ts` (a sermon, its places, shared parts, position), `litDay.ts` / `litDayOf.ts`,
`transcript.ts`, `capture.ts`, `structure.ts`, `proposals.ts`, `publish.ts` / `publishRun.ts`, `room.ts`, `prompt.ts`, `sermonBrief.ts`
(MCP), `useSermonDesk.ts`, the five modes, `SermonPage.tsx`, `RoomCard.tsx`; page part `pages/parts/sermons.tsx`.
Service: `backend/Api/Library/` (kind `writing`, one per area, moves within the part).

## Music and the Cantorium (2026-12-25)

A text points at its music with a material of role `music` (a Library `piece` or `score`). The Cantorium records against the
score's MusicXML in the Library (`LIBRARY.md`, „Nagraj w Cantorium”); a session may also keep the Scriptorium entry it was
started from (`ScoreSource.scriptorium`), so `cantorium/store/refs.ts` lists it under that text as well. The Scriptorium
stores nothing of the Cantorium.

## Checks

- `app-context-check.mjs`, `app-sentence-check.mjs` (2026-12-26): the three chapters above, with made-up data and a browser.
- `app-sermon-check.mjs` (2026-12-20): capture, transcript, liturgical day, the four cases in `templates/sermons/` (Sunday from a
  recording only; retreat 4 days × 3 + men; Roraty 20 days; funeral with a source that is not public) from import over
  proposals and publishing in steps to the visitor's page, the room's filters, the modes, the prompt, the MCP brief.
- C57 (2026-12-23), DB-free: `app-sermon-scene-check` (board scene of the 7 June case `templates/sermons/tafla-2026-06-07.json`,
  ways, pins, references), `app-sermon-board-check` (note → plan change + undo, pins, following the recording, reader mode),
  `app-sermon-page-check` (point at time, views keep the point, public page without notes), `app-sermon-blocks-check`
  (usage table, repeats, make-a-block ids, cycles), `app-sermon-package-check` (a made-up Roraty 2024 ZIP, vtt, PDF, re-import,
  50 MB, accent contrast), `app-sermon-home-check` (folder matching, tree, counts, review queue, series not books),
  `app-sermon-archive-check` (omission, attributes, LaTeX cover, strands, quoted refused, Lektorium filters); stations case
  `templates/sermons/droga.json`.
- `app-archive-data-check.mjs` (2026-12-25), DB-free: a made-up archive with everything of the section above goes in, a
  second import changes nothing, the open-point rule, index and draft out of structures, links and publishing, "hold"
  refuses, a second index warns, undo leaves the Scriptorium empty; the Library's score versions; the snapshot's `state`.
- `app-scriptorium-fix-check.mjs` (2026-12-23), DB-free with an in-memory archive that keeps versions and tombstones.
  It covers the six cases of the import-correction task:
  - remove a correction from a delivery;
  - remove an empty node;
  - merge a Zapis duplicate;
  - replace the coverage list;
  - undo after a manual edit, both choices;
  - removing a published text is refused.
  It also covers `clearRefs`, plan points in use, block points, the trash and its restore, a re-import as a no-op,
  and `check_import` removals.
- `app-work-check.mjs` (2026-11-15): the six scenarios of WORK.md — book, catechesis in two dimensions, a split
  sub-part, a cycle of 100 sermons with the MCP context of sermon 37, a scholarly article, old outlines and school
  programs, Zapis marks and the JSON of a work.
- `app-library-check.mjs`: section 2i (the format, text types — targets by Cogita kind name, core keys refused,
  values by entry name, places, numbers —, the text with its fields drawn, the AI description) and section 7 (plan
  reading and numbering, pasting, times and links, marks on the drawn plan, LaTeX, prompts, JSON into the form, archive
  rows, axes from text types, filters and counts).
- `app-platform-check.mjs`: LaTeX escaping, citations, quotes, lists, notes, sources and the book layout.
- Browser drives (outside the repository, local service, `zz-probe-` accounts): `scriptorium-api.mjs` /
  `scriptorium-browser.mjs` (P3) and `axes-api.mjs` / `axes-browser.mjs` (P5).
