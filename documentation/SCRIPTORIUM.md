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
| recording | `delivery.recordings` — files (`{id, label, file}`, sealed, ≤ 50 MB each) — or `audio` / `video` addresses |
| transcript | `delivery.transcript`; a paragraph may begin with its time, `[12:30] …`. Pasted SRT / VTT becomes such paragraphs (`transcript.ts`) |
| Konspekt | `text.konspekt` (markup) |
| corrections | `delivery.corrections`: `{id, at, quote, was, right, kind}` — `quote` finds the words in the transcript, `at` the moment; kinds `error` / `imprecise` / `slip` |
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
- **Own decision: a public edition, not a move.** Publishing writes an entry `publication` (`of`: text or project,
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
  history, a filter is not.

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
MCP; the answer is an ordinary `scriptorium` import. Everything an import changes on a sermon is a **proposal**
(`proposals.ts`): changed fields in `aiUnchecked` / `aiFields`, each new or changed correction, material or parallel with
`proposed: "yes"`. *Opis* marks them and offers "Sprawdzone" for one and for all; *Publikacja* leaves the rest out.
Items an import does not name stay, checked ones are never lost, and an import cannot call itself checked.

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
- `scriptoriumDescription()` (Polish) describes all four kinds, text types with a worked example ("Kazanie maryjne"
  with Tajemnica, Obszar and a Scripture place), the markup and Scripture places. Every JSON panel of the Scriptorium
  shows it.
- **Read by an AI** (0126): the area's AI link (area → Dostęp → "Dostęp dla AI") can include the Scriptorium; the
  assistant then searches the texts, deliveries, projects and text types and reads each with its references
  (LIBRARY.md → "An AI reads the three parts"). A text's text type is its second kind there, and the type's fields
  are described like any kind's.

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

## Checks

- `app-sermon-check.mjs` (2026-12-20): capture, transcript, liturgical day, the four cases in `templates/sermons/` (Sunday from a
  recording only; retreat 4 days × 3 + men; Roraty 20 days; funeral with a source that is not public) from import over
  proposals and publishing in steps to the visitor's page, the room's filters, the modes, the prompt, the MCP brief.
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
