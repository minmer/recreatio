# Library — the backbone of citation

Status: implemented 2026-10-01 (migration `0064_library.sql`); since 2026-10-23 one of three parts (below). This file
explains the design; the code comments carry the details.

## Three parts

| part | job | holds | document |
|---|---|---|---|
| **Library** (Biblioteka) | normalise every reference; it holds nothing else | works (texts and, since 2026-10-26, music), quotes, persons as authors, media files | this file |
| **Scriptorium** (Skryptorium) | writing that uses the knowledge and cites the sources | texts, deliveries, projects, text types | [SCRIPTORIUM.md](SCRIPTORIUM.md) |
| **Cogita** (Nauka) | knowledge: the owner's own kinds, their entries and links; learning | own kinds and entries (places, persons as subjects, events, mysteries, comments…), questions, templates, revisions, flows, views | [COGITA.md](COGITA.md) |

**References.** The Scriptorium cites the Library and links to or embeds Cogita; Cogita cites the Library (and since
2026-11-15 may point back at Scriptorium texts and structure nodes — [WORK.md](WORK.md)); the Library points only at
other Library entries (a quote → its work, a work → its authors and its container). Backlinks ("Powiązania",
"Odwołują się tutaj") show every direction.

**Persons exist twice, on purpose.** A Library person is an author, a target for references. A Cogita person is a
described subject of an owner-written kind. If the owner wants a bridge, the kind gets a reference field to Library
persons; reference fields can point into source libraries already.

All three use the same sealed store (`app.library` / `app.library_entry`), told apart by `app.library.kind`:
`books` (Library), `writing` (Scriptorium, migration 0124) and `knowledge` (Cogita, 0110).

## What it is for

- **Citing.** A work, an author or a quote exists once. Sermons, statements, cards and pages point at it; footnotes
  and bibliographies follow Polish humanities practice.
- **Real shelves.** Books with ISBN scanning, the national catalogues, own numbers and measurements.
- **A collection of quotations**, each with its source and its place in it. A page shows them as a collection or as a
  "thought of the day". What one thinks about a quote is a statement in Nauka, not part of the quote.

## Model

A **library** belongs to an **area**, and an area has at most one library (the service refuses a second; the same
holds for a Scriptorium). Area access is library access: whoever holds the area's epoch key reads it; write
capability on the area means editing. "Tylko ja" (the personal area) is the default.

**Visibility is decided by the area, and only by it** (since 2026-10-22). Members of the area see its library; if
the area is public, everyone does. There is no per-entry publishing and there are no private fields. To make an entry
public, move it into the library of a public area ("Przenieś do innej biblioteki" in the entry's "Kto widzi" box);
the id stays. Entries move only within their part: library to library, Scriptorium to Scriptorium, base to base
(`Library.MayMove`).

**All readable libraries work together.** The workspace opens one library and syncs the others in the background
(`LibraryStore.peers`): references, embedding, search and backlinks reach across all libraries the user can read. A
Scriptorium's peers are the libraries and the other Scriptoria; Cogita's bases are found by id. Lists, saving and
export stay per library. An entry of another library is edited in its own library.

An **entry** is one typed document. The kinds live in `frontend/src/app/library/libraryKinds.ts` (`LIBRARY_KINDS`):

| kind | what | key fields |
|---|---|---|
| `person` | author, editor, translator, institution | given names, surname or single name, years, description |
| `work` | a source: book, chapter, article, periodical, Church document, Bible, web page, talk — and music (2026-10-26): piece, score, recording, album | authors / editors / translators (refs), container (ref), volume, issue, edition, publisher, place, year, series, pages, page count, binding, height / width / thickness, siglum, ISBN, own number, DOI, URL, original title; music has its own fields (below, „Music”) |
| `quote` | a passage of a work | text, work (ref), locator (`s. 23`, `J 3,16`, `nr 24`), translation |

Media files belong to the library they are uploaded into (`library_file`, sealed under the area key).

Keyed kinds carry a **citation key** (`ratzinger2007`). **The key is a writing aid; the id is what is stored**
(2026-10-22): you type `[@ratzinger2007, s. 23]`, the store saves `[@<id of the work>, s. 23]` (`storedMarkup`), and
every editor, preview, JSON export and AI description shows the key again (`shownMarkup`) — unless that key, seen
from here, would find a different entry (two libraries may use the same key), in which case the id stays visible.
Renaming a key orphans nothing; the previous key stays at the entry as an alias (`_aliases`), so old JSON files and
texts in libraries you cannot edit still find it. Texts cite Pandoc-style: `[@ratzinger2007, s. 23]`, several sources
in one note as `[@bt, J 6,35; @ratzinger2007]`, an own footnote as `^[…]`, and an embedded quote or statement as
`![@key]`. Footnotes follow Polish humanities practice (`libraryCite.ts`): the first mention is full, later ones are
short with "dz. cyt.", an immediate repeat is "Tamże", and a bibliography closes the text.

**Sources are cited, own entries are linked** (2026-10-22). Only what comes from outside becomes a footnote: a work
(a dictionary entry is a work with the headword as locator), a quote, a person (`SOURCE_KINDS`, `isSource`). A
citation of an own entry — a text, a project, a delivery, an entry of a knowledge base — becomes a link in the line
where the footnote would stand: `[@ratzinger2007, s. 183; @kazanie-chleb]` gives a footnote for the book and
"(zob. Chleb życia)" as a link. `[[these words|@key]]` links with your own words. A target the reader cannot open
stays a footnote "[brak źródła]" in a citation, and "[odwołanie niedostępne]" (or just the words of a `[[…]]`)
everywhere else — never its title or key.
`[[Kock|map:51.6417,22.4417]]` and `[[Kock|map:@entry]]` (2026-12-26) are places: a quiet link with a small pin that opens a map
(`placeLink.ts` reads the target, `ui/geo/PlaceLink.tsx` shows it; COGITA.md, "Story episodes on flows"). An entry named this way
counts as a reference like `[[…|@entry]]`; print, LaTeX, search and word counts take only the words; an unreadable target leaves the words.

**One reader for every text** (2026-10-22). The markup reader lives here and serves all three parts: the same parser
(`libraryMarkup.ts`: `parseMarkup`, `parseInline`, `safeHref`) and the same drawing pieces (`markupView.tsx`:
`Blocks`, `Inlines`, `countNotes`, `NoteList`, `OwnRef`, and for statements `StatementBody`, `StatementMarks`,
`StatementCard`) draw Scriptorium texts, plan points and deliveries, statements and markup fields of Cogita
(`cogita/ui.tsx` `Markup`, through `CogitaLibrary.markupLook`), and the page `text` part (`ui/richText.tsx`,
`LibraryLines.tsx`). The rules for statements — thesis, question, Informacja / Interpretacja — are computed in
`library/blocks.ts` and `library/statement.ts` for every entry whose kind has a `blocks` field (COGITA.md §3).

## Storage and cryptography

- `app.library`: area, epoch, sealed name, kind (`books`, `knowledge`, `writing`).
- `app.library_entry`: kind (plaintext), epoch, **one sealed JSON document** (`{v, id, kind, key, data}`) under the
  area's epoch key, AAD `library:entry:<id>:library_entry:1`. The service never sees fields, references or keys.
- Concurrency: `version` per entry. A save with a stale version gets 409 `stale`, and the editor offers to load the
  newer version or overwrite.
- Sync: the browser holds the whole library in memory (`libraryStore.ts`) and asks only for what changed since its
  last read (`updated_at`). Deleted entries are tombstones without a body.
- Search, backlinks, key uniqueness and citation formatting all run in the browser, because only the browser can read
  entries.
- **Keys:** unique within a library (a taken key gets a letter); a suggested key avoids every key of the libraries you
  can read, and choosing a key used in another readable library is a warning, not an error (texts hold ids). A typed
  key resolves in the current library first (its keys, then its aliases), then in the others. Before a key changes,
  texts that still name the entry by the old key are rewritten to its id (`LibraryStore.pinCitations`) — the same
  happens before a move to another library.
- **Moving** (`POST /workspace/library/{id}/entry/{entryId}/move`, `Library.Areas.cs`): the browser reseals the entry
  under the target area's key; the id stays, so every reference keeps working. The old version goes to
  `library_entry_version`; `app.library_moved` (0122) lets the old library's sync report the entry as gone.

## Deleting, and entries of kinds that left (2026-10-23)

- **A whole library** (also a Scriptorium or a knowledge base) is deleted in its Ustawienia with all its entries,
  after typing its name.
- **Many entries at once**: every list has check boxes and a bar with "Usuń (n)" (`EntryPick.tsx`); the question says
  how many other entries point at them.
- **"Stare wpisy"**: entries of kinds a part no longer keeps — in a library: texts, deliveries, projects (now in the
  Scriptorium), comments (now an own kind in Nauka) and topics (gone) — are listed with their name and kind, to look
  at and delete. Nothing breaks because of them, and they never disappear by themselves (`OldEntries.tsx`,
  `oldKinds.ts`). The Scriptorium and Nauka have the same list for their own old kinds.

## My notes and forgetting (0151, 2026-12-25)

- **My notes** (collection kind `notes`): only in a personal area, at most one per area (unique index), and only when
  the account has keys of its own (`core/ownKeys.ts` and `OwnKeys.HasOwnKeysAsync` answer the same; both say no until
  People & Groups build them, so today none can be made). The service hides it from everybody except the person of the
  area: lists, a seat, a page, a link, an AI access by name or by area, publishing, `/library/where` and moving in or out
  all refuse it (`Library.Notes.cs`; checked by `NotesChecks.cs`).
- **Every row says `note`**; the real kind lies inside the envelope. The service refuses any other row kind there.
- **In the browser** `loadLibraries` leaves my notes and every kind it does not know out of the list (`shownLibraryRow`);
  `notesRowOf(area)` keeps the notes row. `openNotes(ring, area)` (`libraryStore.ts`) opens it in a store of its own
  that is never in `loadedStores()`: search, links, lists, snapshots and the world map cannot meet it. It has no
  neighbours, is never moved, never writes an AI copy, and the snapshot builder refuses it even when asked
  (`aiSnapshot.ts`). Signing out clears it with the others (`forgetLibraries`). The window itself is built by Cogita
  (`PersonNotes`) and People & Groups; until then nothing in the app opens it.
- **Forget** (`LibraryStore.forget`, planned by `forget.ts`, sent to `POST /workspace/library/{id}/forget`), for every
  collection: the entry goes with all its versions and the files no remaining entry names, and also the trash entries
  that hold it; import logs lose the lines that name it (written again without keeping a version; a log left empty
  goes). One transaction; the AI copies and staged saves of that collection are emptied. What stays is a mark in
  `library_forgotten` with only the entry id and the day; a sync since that day returns it as a tombstone without a
  kind, and other devices drop their sealed copy. Links in other entries stay and say their target is missing.
  The button (`ForgetEntry.tsx`) says honestly that a sealed copy stays in the database backups until they are
  overwritten; for now it is meant only for my notes. At most 200 entries, files and logs per call.
- **Deleting an area or an account** counts my notes on their own line (`AreaDeletion.cs`, `AccountDeletion.cs`).
  Check: `app-notes-check` (plays the service: nothing readable leaves the browser) and `NotesChecks` (every refusal;
  after forgetting no table and no file still has the entry).

## References and places in the Scripture (2026-10-22)

**One reference index** (`library/refIndex.ts`) answers "who points here?" over every library, Scriptorium and
knowledge base this tab has open — computed in the browser from what the reader can already read; nothing is stored,
nothing goes to the service. It finds, without knowing the kind (`refsOf`):

- ids in fields (a quote's work, a field of a text type, a Cogita reference field, a reference with a place
  `{value, locator}`);
- references in markup, with their place: `[@x, Dz 1,14]`, `![@x, s. 3]`, `[[words|@x]]` — in a text's body, its
  further information, every plan point (the hit names the point), what a delivery added, the paragraphs of a
  statement;
- the references in the cells of a statement's lists and tables;
- the source of an uncertain Cogita value `{work, locator}`;
- documents of a knowledge base: revisions, flows, views, collections, card templates, add forms — every id in them.
  Merges and settings are bookkeeping and do not count; fields starting with `_` neither.

Keys in markup resolve first in the entry's own store, then in the libraries, then in the other bases.

**Addresses of people and places** (2026-12-25, joint 1 of the common goal): a field value `person:…`, `seat:…`, `link:…`,
`contact:…`, `area:…`, `event:…` or `household:…` (optionally `#place`: an occurrence, a person in the household) is a
target too, `kind:id` (`addressRead.ts`, a stand-in until `core/address.ts` exists).

**What points here** (2026-12-25, joint 2, `pointsAt.ts`): `pointsAt(targets)` gives every hit (the thing, its store, the place
in the target, the field, the day) and `missing`: the stores this account may read that are not open in this tab;
`openStores(missing)` is the one button; `textsAbout(targets)` only texts with their deliveries, newest first. The box
„Powiązania" says in one line which stores it did not look at (Cogita's `ui/Missing.tsx`) and
opens them; when nothing is missing it says nothing. A name in another knowledge base that stays written in a text
(`[[words|@@handle:@name]]`, or a whole `@@handle:@name` value) counts too: the open base with that `settings.handle` answers
by the lasting name (`_ref`, then `_refs`) or the id; a base's own `refsOf` without that resolver still ignores such names.
Each entry is read once per change (the parse is kept per data object; only the key lookup runs again), and
`warmPointsAt()` / `warmReferenceIndex` read everything ahead in slices of about 8 ms, so the first list only looks keys up.

**A name finds its target, or says so** (2026-12-25, `findName.ts`, `namePlaces.ts`): every import of the Library and the
Scriptorium reads `<uuid>`, `@name` and `@@handle:@name` in fields, lists, nodes and plans and stores what it finds as an id.
The document's own keys come first; then every place the import can read (this store, its neighbours, the knowledge bases of
the Scriptorium's lens, a planned `knowledge` section) — a name found in two places stops the import with an error that
names both, never a guess. A link that finds no target is listed with its place (`plan.missing`, `MissingLinks.tsx`), and
saving waits for the tick „import without these links". Links inside a text (`[[word|@name]]`, `[[word|@@handle:@name]]`) are
checked the same way; a cross-base link stays written. The check on the server (`check_import`) answers the same, but a name
it cannot see (a base outside this access, an entry stored in the app) is „not checked", never „missing".
Check: `app-name-find-check`.

- **"Powiązania"** under every entry (`LibraryRelations.tsx`): quotes, texts with the plan point ("plan, punkt 2.1 ·
  Dz 1,14"), deliveries, projects, and per knowledge base its entries (statements among them) and documents.
  "Szukaj we wszystkich, które możesz czytać" opens every library and base the account may read
  (`LibraryStore.openEverything`); "Sprawdź strony" looks through the pages this account leads (`pageUses.ts`) and
  lists the modules that show the entry — other pages are never asked.
- **Cogita** shows the same under "Odwołują się tutaj".
- **The library map** draws grey lines for what is not a field (markup, cells).

**Places in the Scripture** (`library/bible.ts`) are read, never stored: a locator stays the text someone wrote. The
book table has the 73 books with Polish (Biblia Tysiąclecia), Latin (Nova Vulgata) and English names and
abbreviations. The parser reads `Dz 1,14`, `Dz 1:14`, ranges `1,14-16`, across chapters `Łk 1,26–2,5`, lists
`Dz 1,8.14` (English `Acts 1:8,14`), whole chapters `Ps 23`, `Rdz 1-3`, several places `Mt 5,3-12; 6,1; Łk 6,20`, the
second numbering of the psalms `Ps 51(50),3`, parts of a verse `22,2a`, "i następne" `16,9nn`. Only references to a
work with `workType: bible` are read this way.

- **"Fragment Pisma"** on a Bible work: type a place and see every quote, statement, plan point, text and base entry
  pointing at an overlapping place ("Dz 1:14" also finds "Dz 1,12-14"), in every edition the reader has.
- **Quotes stand in canonical order** (`quoteOrder`, `bibleKey`): "Rdz" before "Mt", "Dz 1,8" before "Dz 1,14".

## Places in a work and source texts (2026-10-24)

A work is complete **without** its text: it is cited, quoted and referred to by place. When a full text arrives later,
every place already written somewhere leads into it — nothing is re-entered and nothing is stored to make the link.

**One model of places** (`library/locations.ts`) is used by footnotes, quotes, Cogita fields with a place, the
Scriptorium's markup, JSON and the blocks of a text. A locator stays the text someone wrote; what it *means* is read
by the **scheme** of its work (the work field "Układ miejsc", else from its kind: Pismo Święte → `bible`, Dokument →
`numbered`, anything else → `pages`):

| scheme | for | examples |
|---|---|---|
| `pages` | pages of this edition (books, articles) | `s. 23`, `s. 23–25`, `s. 23, 27`, `s. xii`, `rozdz. 3, s. 45` |
| `bible` | book, chapter, verse — every translation alike | `J 21,15-17`, `Ps 51(50),3`, `Łk 1,26–2,5`, `Mt 5,3-12; 6,1` |
| `numbered` | numbered paragraphs (Church documents, catechism, codes) | `nr 24`, `nn. 24–26`, `KKK 1234`, `kan. 915 § 1` |
| `aquinas` | part, question, article, objection / sed contra / corpus / answer | `I-II, q. 90, a. 1, ad 2`, `I q. 2 a. 3 co.` |
| `decimal` | decimal propositions (Tractatus) | `2.0121`, `4.1–4.116`, `TLP 6.54` |
| `sections` | numbered remarks with parts (Philosophical Investigations) | `§ 43`, `§§ 1–5`, `cz. II, xi` |
| `outline` | volume, part, book, chapter, section, paragraph — as many levels as the work has | `t. 2, cz. 1, rozdz. 3`, `ks. II, rozdz. 4, § 2` |
| `time` | minutes and seconds of a recording (2026-10-26) — like pages, of this performance only | `1:23`, `1:23–1:45`, `0:45; 2:10–2:30`, `1:02:03` |

- **Structure vs. edition.** A *structural* place (a verse, a number, a proposition, a chapter) is the same in every
  edition and translation; a *page* belongs to the one edition whose work entry is cited. A place may carry both
  (`rozdz. 3, s. 45`). Compound and discontinuous places (`Mt 5,3-12; 6,1`, `s. 23, 27`; since 2026-10-25 also parts after `;` in pages, outlines and Aquinas: `s. 45–47; 58–60`, `rozdz. 1; rozdz. 9`; a part that starts lower than the one before stays in its frame: `I q. 2 a. 3; a. 4`, `t. 2, rozdz. 1; rozdz. 9`) are lists of spans; a
  shorter path means the whole unit (a chapter holds its verses). Outline places may skip levels and are compared
  level by level.
- **Psalms**: the work field "Numeracja psalmów" says whether its places are Hebrew (Biblia Tysiąclecia, the
  default) or Greek (Vulgate); places are compared in Hebrew numbering, so editions line up.
- **Editions**: "Wydanie / przekład dzieła" points an edition or translation at the work it renders. A structural
  place cited in one edition may open the text of another (shown as such); a page never.
- Quotes are ordered by the scheme of their work (`workLocatorKey`): pages as numbers, the Scripture by the canon,
  Aquinas by part, question, article.
- **Page series** (2026-10-27): a book whose parts are paged separately — front matter, appendices, inserts — writes
  each page as printed, with any marks before, after or around the number: `s. xii`, `s. 12*`, `s. 3'`, `s. 3''`,
  `s. (7)`, `s. [7]`, `s. A12`, `s. †3`, `s. iv*`. There is no list of marks: the SERIES is the pattern of the marks
  (`#*`, `(#)`, `A#`, `i*`; `#` the plain pages, `i` roman front matter; `locations.ts` `readPage`). Not marks:
  separators, quotation marks, letters after the number (`23n` is "and next", `12a` a column) and a lone bracket
  (`(s. 7)`). Each series is a band of its own, computed from its pattern (FNV-1a; the same in the service,
  `AiAccess.PageValue`) — the same number in two series stays two pages, a range stays in its series (`s. 45'–47'`),
  and the numbers stored in a text's directory stay valid. The work field „Serie stron” (`pageSeries`) gives the
  order of the series by one example page each (`xii 12* 1 3'`; the marks alone still work: `* 1 '`); without it:
  roman, plain, then the others. A text's directory names the series of each part (`ManifestPart.series`) and the AI
  snapshot names those of a text (`pageSeries`), so pages are written back as printed. A book has „Gatunek” too
  (powieść biograficzna, podręcznik, mszał …).

**A source text** is stored like everything else, sealed under its area's key, in **any library one may write** —
not necessarily the work's. So the work can stand in a public library and its text in a private one; whoever reads
only the work's library sees the work and its quotes, never the text (not in footnotes, search, JSON, the AI link,
embeds or pages). The AI link and MCP read a text only through the collection it is stored in (below). Two kinds, neither listed among the sources:

| kind | holds | sync |
|---|---|---|
| `sourcetext` | the directory of one text of one work: `work`, `scheme`, `edition` (PDF page offset, language, psalm numbering, note), its parts with key, label, order, first / last place, pages, block and word counts | whole, like every entry |
| `sourcepart` | one portion (a book of the Bible, a chapter) with its blocks in the original order | **heavy**: the sync (`?light=1`) brings only its row; the reader fetches it by id (`?ids=`, at most 50) when it is read. `words` (2026-12-21): the offsets of the words per block with the version of the rule (`words.ts`); an untouched block keeps its numbers when another is corrected |

A block is a `heading` (level 1–4), `paragraph`, `quote`, `list`, `table`, `note` (a footnote with its id),
`page` (a printed page starts here, with the PDF page), or — for textbooks, below — `statement`, `figure`, `code`. Blocks carry `loc` where they have their own structural place;
a block without one belongs to the place before it. Inside text: `{{page 46 pdf 52}}` (a page break exactly where it
falls, also mid-paragraph), `{{note 3}}`, `{{? word}}` (uncertain reading), `{{gap}}`; `"uncertain": true` marks a
whole block.

**JSON `recreatio/source-text`, version 1** (`library/sourceText.ts`): one document = one portion of one edition;
the description, with an example for every scheme (book, Scripture, Church document, Aquinas, Tractatus,
Investigations, an outlined work), stands beside the import and is the prompt for one's own AI ("Kopiuj opis (dla
AI)"). Its rule: transcribe exactly, mark what is uncertain, **never invent text or numbers**. The import is checked
before anything is written (format, version, the work, a scheme that contradicts the work, unknown blocks, unreadable
places, page order, notes without references and the reverse, size ≤ 3.5 MB per portion) and shown as a preview.
**Portions without duplicates:** a portion with the same `portion.key` replaces itself, the same portion again writes
nothing ("bez zmian"), another key covering the same places is flagged. The part is saved before the directory, so a
directory never points at a missing part. Export gives the whole text back as documents.
- **Chapters that begin mid-page** (2026-10-27): every part starts with a `page` block for the page it begins on —
  parts are read on their own — so consecutive chapters share that one boundary page. That is not a duplicate: the
  check flags pages only when two parts share more than the page where one ends and the other begins (or exactly
  the same pages with the same blocks and words). Before, every chapter of a book warned about its neighbour, and
  the preview kept only the last part of a document (one temporary id for all), so a part was compared with the one
  before it only; now with all earlier parts and the text already stored.

**A whole text in one document** (2026-10-24): instead of `portion` + `blocks`, a document may carry
`"portions": [{ "portion": {…}, "blocks": [ … ] }, …]` — the whole text, or a list of documents. The description
says how to split a source (books of the Bible, chapters, a short article as one part), that end notes go into the part
they belong to, and how to continue in the next reply without breaking a part.

**A work and its text in one import** ("Dzieło z tekstem (JSON)" in Źródła, `sourceImport.ts`): `"work"` is an object
(`{ "key", "data": { workType, title, authors: ["@…"], container: "@…", … } }`), `"entries"` the persons and the
journal or book it names (library entries, `@key` references), then the text in `portions`. The work and its entries
go through the library import (a known key is completed, not doubled; the work takes the text's scheme when its kind
would not give it), then the text goes into the chosen library (also a private one); the work page opens with
"Czytaj". The same document again changes nothing new. In the box on a work page, such a document is accepted if its
work is this one (its fields are left alone); the library JSON import sends a source-text document to these two
places.

**Where it shows** (`SourceBox.tsx`, `SourceReader.tsx`, `SourceJump.tsx`):

- On the work's page, "Tekst źródła": which texts exist (parts, words, in which library), "Czytaj", and the JSON
  import with the choice of library (a public library asks first: copyright).
- **The reader** `#/workspace/library/<library>/<work>/tekst[/<place>]`: contents (parts with their places and
  pages), places at the margin, page breaks in the flow, footnotes with jumps, uncertain readings marked; "Przejdź"
  to a place; search in the whole text (parts are fetched for it, diacritics ignored); "Obok" puts another edition
  beside it, aligned by structural places (`alignEditions`); selecting text offers "Dodaj cytat" — a new quote with
  the text, the work and the place of the selection (verses, numbers, or the pages of this edition) — and "Kopiuj z
  miejscem". The margin and page labels are CSS `::before`, so they never get into a selection.
- **Links made while reading:** a footnote in a text or a plan, a quote, a cell of a statement (a Komentarz biblijny
  pointing at "Łk 1,35") and a Cogita field with a place show "pokaż w tekście" when this reader can read a text of
  that work and the place is in it: the passage opens right there (also on a page), and in the workspace "czytnik"
  opens the reader at the place. A place that falls into several parts is flagged as ambiguous instead of guessed.
  Texts are found in what the reader has open: the drawing store and its neighbours, and the libraries of this tab.

### Textbooks: formulas, theorems, proofs (2026-11-01)

Any text may carry **formulas in LaTeX**: `$…$` in a sentence, `$$…$$` on its own line (also mid-paragraph),
numbered as printed with `\tag{2.4}`; `\$` is a dollar. Pandoc's rule decides what a `$` is (no space inside the
dollars, no digit after the closing one) plus one for Polish prices: a `$` right after a digit or letter (`10$`,
`US$`) opens nothing (`core/tex.ts`), unless an index follows it directly: `_`, `^` or `{}` (`k$_{promu}$`,
`krok$^{-3}$`, `ω${}^{5}$`; since 2026-12-31, no stored text had to change). Three blocks more: `statement` (`kind` definition, theorem, lemma,
proposition, corollary, axiom, conjecture, fact, property, example, remark, exercise, problem, solution, answer,
proof, notation, algorithm, other; `label` as printed, `title`, content as `text` or nested `blocks`, statements
inside statements), `figure` (`label`, caption `text`, `alt` — what it shows, by the transcriber) and `code` (kept
character for character, only page marks count); a `table` may have `label` and a caption `text`. `{{ref
twierdzenia 2.3}}`, `{{ref (2.4)}}`, `{{ref Rys. 1.2}}` refer to them in the words of the book. The edition may name
the book's own macros (`edition.macros`, `"\\R": "\\mathbb{R}"`); `\newcommand` and `\DeclareMathOperator` inside a
formula are moved there.

- **Stored flat:** a statement is a head block with `id` (`s1`, `s2` … in order), its content blocks carry `in`; the
  export nests them again, so export → import changes nothing. The directory counts `formulas` per part and keeps
  its `labels` as keys (`theorem 2.3`, `eq 2.4`, `figure 1.2` — `library/textLabels.ts`: „twierdzenia”, „tw.”,
  „Theorem” are the same theorem), so a label finds its part without opening one.
- **Import** (`planSourceImport`, `core/jsonText.ts`): repairs what an AI spoils when it writes LaTeX into JSON —
  backslashes not escaped at all (`\\` stays a row break), `\f` `\t` `\n` `\r` `\b` read as control characters in
  `\frac` `\theta` `\nabla` `\rho` `\beta` (also in the book's own macros), `\( \)` and `\[ \]`, bare `\begin{align}`,
  doubled backslashes, `\tag` in a sentence, a page break inside a formula, a fenced answer — and says each repair.
  Every formula is set by KaTeX in the preview (loaded when the dialog opens); one that does not set is named with
  KaTeX's words and stays visible as LaTeX. Further warnings: a single `$`, missing pages (a gap in the numbering),
  references without a target, a label twice, unknown kinds, empty statements.
- **Reader:** KaTeX (`ui/tex/`, a lazy chunk of ~300 kB with woff2 fonts only — `vite.config.ts` drops woff/ttf) is
  fetched with the part when the text has formulas. KaTeX's gaps are bridged: `\label`, `\eqref`, `\ref`, `\qed`,
  `\intertext`, `\hdots`, `\mathbbm`, `multline`, `eqnarray`, `\DeclareMathOperator`; numbered environments never
  count by themselves (the book's number is the `\tag`). Statements stand in boxes (claims, definitions, examples,
  proofs ending with ∎ unless the text already ends with one); references are buttons (in this part: marked; in
  another: opened there); „Przejdź” and the address take labels (`…/tekst/Twierdzenie 2.3`, `(2.4)`); search finds
  formulas by symbol (`∑`, `ε`) and by LaTeX (`\frac`, `x^2`); a wide formula scrolls in its own strip, its number
  follows it on a phone; punctuation stays with its formula. A selection or copy with formulas gives their LaTeX
  (`$…$`), whole even when the selection starts inside one — so quotes keep them, and a quote shows them set.
- **Everywhere else:** the shared markup (knowledge bases, Scriptorium, Cogita, page „Tekst”, presentations) sets
  `$…$` and `$$…$$` too (`libraryMarkup.ts` `math`); LaTeX export passes formulas through (`amsmath`, `amssymb`);
  plain text and search use `texPlain` (`∫₀¹ f(x) dx`).
- **AI link / MCP:** formulas stay LaTeX; a statement's blocks carry `within` (its kinds), numbered blocks `labels`,
  a statement head its `end`; `read_text` takes a label as printed and returns the whole statement; `search_text`
  matches symbols through each block's `search` line.
- Checks: `scripts/app-tex-check.mjs` (108 textbook formulas across fields, every repair, the textbook fixture
  `scripts/fixtures/podrecznik-wzory.json` clean and spoiled four ways → the same blocks), `Api.Tests` (labels,
  statement ranges, rendering, symbol search).

### Correcting a stored text, editions, quotes against the text (2026-12-10)

- **Changes through the import** (`library/textEdit.ts`, `planTextChanges`): per part one of `blocks` (whole, as
  before), `edits` (set / delete / after / into, numbers in the stored state, guard `was`), `take` (blocks of stored
  parts — split, merge, from another work with `move`), `remove`, or nothing (relabel, rename via `oldKey`, id kept);
  at the document `base` + `replace` (find/with/count/parts in the whole text). `rev` = `partRev` (cyrb53-like hash of
  label, order, blocks), `base` = `textRev`; both computed, never stored. `edits`/`remove` need `rev`, `replace`
  needs `base`; a stale one is refused. Everything is computed against the state before the import; every new
  content goes through `planSourceImport`. A portion with `partial` (a page of `export_text`) cannot come back as
  `blocks`. Writes in batches; moves in one transaction (`saveTogether`).
- **Preview and save** (`sourceImport.ts` `previewPortions` / `writePortions`, `SourceBox.tsx`): the stored parts a
  document needs are loaded lazily (`partsNeeded`, `loadParts`); the preview says "loading" until they are there.
- **MCP:** the snapshot (format 2) carries per block `src` (the stored block), per part `rev`, per text `rev`;
  `export_text` returns the import document (nested or indexed, paged at top-level units); `check_import`
  `source-text` gets the stored texts it touches (`AiMcpTools.StoredTextsJsonAsync` → `importCheck/storedTexts.ts`).
- **Editions:** another publisher, year or translation is its own work with `editionOf`; each may have a text. A work
  without a text is complete — quotes point at it.
- **Quotes against the text** (`library/quoteCheck.ts`): same / elsewhere / differs (with what the text reads and the
  missing words) / notFound — words compared, case and punctuation ignored, ellipses are gaps. Shown on a quote
  (`SourceJump.tsx` `QuoteTextCheck`), warned on a text import (`quoteWarnings`), in the AI snapshot as
  `data.textCheck`.
- **Joining libraries** (`library/libraryJoin.ts`, Settings → "Join into another library"): every entry moves with
  its id (`moveTo`; text parts `moveHeavyTo`); sure duplicates (ISBN/ISMN/DOI) merged unless both have a text;
  unsure ones left for the Duplicates tab.

### Pictures of a source text, and what is not right in the texts (2026-12-31, behind the switch `sources`)

Code: `library/figures/` and `library/textCheck/`, loaded only when needed.

- **Kind `figures`**: one entry beside a source text (`text`, `items`, `names`), in the same collection. The imported text is never written to,
  so nothing is imported again and an older app drops nothing. `items` are the pictures of figures: part, printed number, place, name of the
  original file, sealed file, a second file (`more`), credit. `names` are pictures inside sentences, by file name: a picture or a formula in its
  place, one for all places with the same file.
- **The number of a figure** (`figures.ts`): the printed one, also when it stands in a paragraph of its own beside the figure. A number that only a
  converter gave names nothing. Numbers may begin again in every part, so a figure is its part and its number.
- **Matching** (`match.ts`): by file name, then by where the picture stands in the XHTML of an e-book, then by number, else by hand. Whatever fits
  twice does not fit. A preview, one confirmation; an interrupted run goes on, because what is there already is left out.
- **Packages** (`open.ts`): epub, ZIP, folder, single files. A book with `META-INF/encryption.xml` is refused. SVG goes through the cleaner.
- **Who sees them**: whoever reads the collection. A public collection takes a picture only when it keeps rights and the picture has a record of its own that
  lets everybody have it (`mayHold.ts`, `rights/pictures.ts`; whoever puts it in is asked). Without that the service gives a visitor neither the pictures nor
  a word that there are any (`Library.Rights.cs`). Packages with pictures and moves into a public collection stay refused. The copy for an AI does not hold them.
- **In the reader** (`FiguresIn.tsx`): the picture in its place; "Fig. 6.4" in the text opens it. This is reckoned when reading and stored nowhere.
- **The report** (`#/workspace/library/braki`, `TextReport.tsx`): figures without a picture, formulas that do not draw, references without a target,
  texts without page numbers; the results are remembered by the version of a part. Other lines join in `others.ts`. The import shows the same list.
- **Checks**: `app-figures-check`, `app-text-report-check`, `app-source-pictures-check` (browser), `SourcePictureChecks.cs` (who gets the files).

### What could be put in order: a look, nothing more (2026-12-31, behind the switch `sources`)

Code: `library/proposals/`, loaded only at `#/workspace/library/propozycje`, for whoever leads the group of a library. The person starts it by a button.

- **It writes nothing.** What the folder may touch of a collection is the type `ReadStore` (`model.ts`), reading functions only. A collection that is not open yet is
  opened with `asideStore`: no copy for the assistant, no index of a world. The page stands beside the Library (`LibraryView`), because opening the Library itself starts both.
  `app-proposals-check` holds the list of every name the folder may import; a new one goes there only after somebody looked that it does not write.
- **Groups** (`run.ts`, one after the other): the same texts (`same.ts`, over `versions/equal.ts`, `locations.ts`, `libraryDuplicates.ts`), what others read (`exposed.ts`, over
  `rights/outside.ts`), published sermons, gaps, leftovers of a test, what stays. Similar sentences come last: about four seconds for a thousand quotations beside 7,000 texts.
- **Ideas are made only about things in collections one leads.** Others appear only as the other side of a pair. Learning worlds are looked at only when they are public, for what they point at.
- **Yes, no, later** are kept on the device (`marks.ts`, by a sum of ids) and in the file (`file.ts`, `recreatio/proposals`), never in an entry. From a file only these three words come back.
- Checks: `app-proposals-check`, `app-proposals-page-check` (browser).

## Reading on pages

The service never decrypts. A page opens libraries in the browser (`libraryOpen.ts`):

- **public area**: `GET /library/{id}/open?since=` (anonymous) returns all sealed entries under published epoch keys,
  plus the area id and the sealed name; the browser opens them with `/area/{id}/key?epoch=`. Served only when the area
  is public **and** the library has been settled (`area_rule_at`, 0122). The same holds for a Scriptorium; a
  knowledge base must also be opened explicitly by a writer (COGITA.md §13).
- **otherwise, as a member** (or through a link or seat): `/workspace/library/{id}/entries` with the keys this
  browser holds.
  - `?since=` — only what changed since; `?ids=a,b` — exactly these (at most 50, the URL length);
    `?kinds=worldindex,view` (2026-12-10) — only rows of these plaintext kinds (at most 30; an invalid list → 400;
    with `ids` the kinds are ignored). The kind is already visible to the service, so nothing new is revealed.
  - `POST /workspace/library/{id}/entries/pick` with `{"ids": [...]}` (2026-12-10) — the same rows as `?ids=`, up to
    1 000 per call, for loading one part of a large world (COGITA.md §19, "A world in parts"). Seat twin:
    `POST /seat/{token}/library/{id}/entries/pick`; `GET /seat/{token}/library/{id}/entries` takes `kinds` too.
    The browser falls back to `?ids=` chunks of 50 when an older service has no pick route.
- **references outside**: ids not found are looked up with `GET /library/where?ids=` (only entries the caller can
  read, or that lie in a public area); those libraries are opened too. What remains is unreadable.
- An entry that moved to another library is found there (`findOnPage`), so a page configured with the old library
  still shows it.

## Page modules

| kind | shows | sizes |
|---|---|---|
| `quotes` — Zbiór cytatów (quote collection) | the quotes of a library, or of one work | small: "Myśl dnia" (one or two quotes, changing daily, the same for everyone); tall: search |

Texts on pages come from the Scriptorium (`writing`, `writings` — SCRIPTORIUM.md). Who sees a module's content is who
can read its library; a reader who cannot sees "Tej biblioteki nie widzisz". A module whose library has gone shows a
notice instead of an error.

## The shelf: one search, its entrances (2026-12-25)

The Library list page shows, above the libraries, **one search over everything I can read** and four entrance cards —
only when something finished exists; a Library with only books looks as before. Address `library/polka/…`
(`library/shelf/`: `shelfModel.ts` pure, `useShelf.ts` opens the stores, `Shelf.tsx` draws). Nothing is stored:
everything is read from the open stores of all my areas (writing stores, Liturgia, books), editions at their original.

- **Szukaj** (`polka/szukaj/<words>`): titles, summaries, plans, transcripts and words of songs; finished things first,
  then "in the workshop"; books below; a button searches the full texts of books (fetches their text parts). A hit in a
  transcript opens the sermon at that second (`?t=`).
- **A sentence** (`polka/zdanie`, 2026-12-26): the second mode of the same search — do these words stand in something published,
  and where (SCRIPTORIUM.md, "Check a sentence"). The answer is what a visitor gets from my public Scriptoria; hits of the
  other circles stand under it, marked.
- **Songbooks** (`polka/spiewniki`, 2026-12-27): the finished songbooks ([LITURGY.md](LITURGY.md) "Songs and songbooks"); the
  search finds one by name and a song in it by number, first line or any line. Without a finished one there is no such entrance.
- **Temat** (`polka/temat[/<node>]`): the nodes of an index structure of kind theme (my questions); a question's page
  lists its explanations by chapter with ▶ where a recording exists, then sermons, booklets and articles on it. When
  the question names towers of a world (`about`), one button „Ucz się” at the end opens the world at the one next tower
  and ‹ brings back to this page (Cogita's `learnHere/LearnHere.tsx`, COGITA.md §14 „Joint 9”).
  2026-12-25: nothing needs an index. Without one, Temat gathers the topics the finished texts carry (`themesOf`), the most
  used first, then A–Z; a new sermon brings its own. 2026-12-28: questions of a knowledge base with boards that the texts answer
  come first in the same list, with a way to all answers; a topic word that is one of their names is not listed again. A theme's page (`polka/temat/<library>/t:<word>`) lists explanations
  (`use: block`), sermons, booklets, articles. More than 24 themes: the first 24, a filter by the folded word and one
  button for all. Finished explanations are no loose texts, but they open their theme and the search finds them. A node
  keeps `topics` and `about` (the import used to drop them).
- **Dzień** (`polka/dzien[/<day>|/kalendarz/…]`): today and the coming Sunday first, then the whole church year; a day
  page puts all years beside each other; „Godziny" opens the Liturgia calendar on that date; a switch leads to the
  calendar by date. The day of a text comes from the Liturgia library when one is open, otherwise from its words.
- **Dla kogo** (`polka/dla-kogo`): the occasions index, otherwise the audiences of the texts (its line then counts audiences,
  not occasions).
- **Droga** (`polka/droga[/<filter>]`): the places of service, filters all / series / booklets / articles / films.

Each card says in one line what is behind it; one without content does not appear. At every thing one row of actions,
only those that fit: Czytaj, Słuchaj, Drukuj (LaTeX), Cytuj. Old sermon addresses (`kazania`, `kazania/droga`, `kazania/kalendarz/…`,
bare `kazania/cykle`, `kazania/tematy`, `kazania/bloki`, `kazania/szukaj/…`) lead here (`sermons/oldAddresses.ts`); deeper
ones open the same page as before. Check: `app-shelf-check`.

**Old topics and the help page** (2026-12-25): under „Stare wpisy" old `topic` entries can become nodes of the Scriptorium's index by
theme (the Temat entrance): a preview first, names already there left out, the old entries stay until the owner removes them
(`topicIndex.ts`, `TopicsToIndex.tsx`). „Gdzie co jest" (`library/polka/gdzie`, `shelf/WhereIsWhat.tsx`) shows the one table of
what belongs where (`belongs.ts`), linked at the foot of the shelf and of the workshop. Check: `app-text-page-check`.

## Books on the shelf

A `work` of a printed kind (book, periodical, Bible, document, other) also records:
- page count, binding (`BINDINGS` in `libraryKinds.ts`), height / width / thickness in cm;
- series and the original title;
- the library's own number for the copy (`libraryNumber`).

The library is meant to work with real shelves:

- **Scan to get to a book** (`BookLookup.tsx`, "Skanuj kod" beside the library search):
  - The code on the back cover (EAN-13 = ISBN) or on an own label (the library number) opens that book.
  - An unknown ISBN offers "Znajdź w katalogach i dodaj" (find in catalogues and add).
  - Codes are read from the live camera, from a photo of the code, or by typing. `barcode.ts` uses the browser's
    `BarcodeDetector` where it exists and ZXing (`@zxing/library`, its own lazy chunk `vendor-barcode`) everywhere
    else.
  - The Android app declares `CAMERA` for this.
- **The catalogue** (`libraryCatalog.ts`):
  - `GET /library/catalog/{isbn}` (`LibraryCatalog.cs`) relays the Biblioteka Narodowa union catalogue (MARC 21),
    e-ISBN (publishers' ONIX) and Open Library. The first two send no CORS headers, so the browser cannot ask them
    directly.
  - The browser parses the answer, so mapping the catalogue data onto library fields happens there.
  - The browser calls the relay without a session, so no account is tied to a lookup. The service rate-limits by IP
    and caches answers for an hour.
  - One ISBN often has several descriptions (editions). All of them are shown, the fullest exact one first.
  - Persons already in the library are reused; new ones are created with the work.
  - In the editor, "Uzupełnij z katalogu" fills **only empty fields**.
- **Own numbers**: "Nadaj kolejny" proposes the next free number in the style of the last one (`B-0042` → `B-0043`);
  a duplicate number is flagged; a label can be scanned into the field.

## Music (2026-10-26)

The library stores music as well as books. It is its own tab, **„Muzyka”**, next to „Źródła”. A music work is
an ordinary `work` with a music kind, so it is cited, referred to with a place, searched, exported and moved like any
other source. **The kind decides which fields the work has** (the `when` of each field in `libraryKinds.ts`; the kind
select groups the kinds under „Teksty i wystąpienia” and „Muzyka”). The tab has one button per kind.

| kind | what it is | its own fields |
|---|---|---|
| `piece` — Utwór muzyczny | the piece as such: what one names when asked „what is this?” | composer, lyricist, arrangement, translation of the words, other titles and incipit, catalogue number (KV 618, BWV 147), key, voicing, genre, year written, language, and `words`: the hymn in Liturgia that holds its words (2026-12-27; the old field `lyrics` is only shown where it still holds something, with a button that moves it, [LITURGY.md](LITURGY.md) "Songs and songbooks") |
| `score` — Nuty | an edition of the notation | its piece, composer, lyricist, arrangement, editors, edition, volume, publisher, place, year, catalogue number, ISMN, pages, binding, size, shelf number — and its **files** |
| `recording` — Nagranie | a performance | its piece, performers (a choir, a conductor, soloists), album and track number, arrangement, key, voicing, other titles, duration, publisher, year — and its **tracks** |
| `album` — Płyta, album | a CD or album of recordings | performers, publisher, year, catalogue number, duration, shelf number |

**Versions of a score** (2026-12-25, `scoreVersions.ts`): a file of a score may carry `version` (a date or a word) and
`current: yes`. A stored version never changes: an import that names it with another file keeps the stored one and says so,
and one the file leaves out stays; new versions come beside it. MusicXML (`.musicxml`, `.xml`, `.mxl`) is stored as it is.
A work that is still being made has `status` (idea / draft / revision / final, empty = finished) and a draft of its new
version `revises` (`finished.ts`; see SCRIPTORIUM.md "Finished or being built"). A Scriptorium text points at its music with
a material `{ "role": "music", "ref": "@nr-7" }`.

A score and a recording point at their piece (`piece`); a recording at its album (`album`). The pickers offer only
pieces (only albums), and a name typed there makes a new piece (album). A score or recording without its own title or
composer takes them from its piece. Typing a performer that starts like an ensemble („Chór…”, „Schola…”, „Zespół…”,
„Orkiestra…”, „Ensemble…”) makes an institution with its whole name, not a first name and a surname.

**Files** (`library/MusicFiles.tsx`, `library/music.ts`):

- **Tracks of a recording.** A recording is one file (the whole) or several tracks: one per voice or instrument. Each
  track has a name (Sopran, Alt, Tenor, Bas, Organy, …) and a role: „Głos albo instrument” (`part`, sounds together
  with the other parts) or „Całe nagranie” (`whole`, heard alone). Several files can be added at once; the file name
  suggests the voice („Barka - Sopran.mp3” → Sopran, „ave_verum_Tenor2.ogg” → Tenor II, „Barka S.mp3” → Sopran,
  „full mix” → Całość). A single track without a voice in its name is the whole recording.
- **Files of a score:** the full score, separate parts, notation files (PDF, images, MusicXML, MIDI), each with what
  it is.
- Files are uploaded only after the entry is saved, and only for writers. Each file is encrypted in the browser under
  the area's key, like every entry (`library_file`; audio and video up to 500 MB, always in pieces of `pieceFor(size)` ≥ 1 MiB,
  so they play after the first piece and a played one stays on the device — SCRIPTORIUM.md „Recordings in pieces"; every other
  file up to 50 MB — `cogita/media/fileLimit.ts`; the library limit below). The list of files is saved
  at once with every upload, replacement or removal (`entryDraft.commit`), not after the usual pause: the file is
  already on the server, and a closed tab must not leave it without its entry. A file is opened only when
  someone asks: „▶ Odsłuchaj” plays a track, „Pokaż” shows a PDF or image in place, anything else downloads. A page
  with five tracks does not download five files.
- **Files belong to their entry.** They go away when the entry is deleted (also many at once) or when a track is
  removed (after a question that names it). They move with it to another library, sealed again under that area's
  key; this is how a recording becomes public. A track can be replaced and reordered.

**How many entries** (2026-12-29, `Library.Room.cs`):
- One limit for every library, `Cogita:LibraryMaxEntries` in the service's settings, 200,000 by default. Before, it was 50,000 and
  removed entries counted.
- Every entry that is there counts, of any kind: in a knowledge base also kinds, flows, templates and settings. Removed entries and
  old versions do not count.
- A save is measured by what it leaves behind, so what it removes makes room. A save that adds nothing always goes.
- `GET /workspace/library/{id}/room` gives `entries`, `max` and `maxItems` (20,000 new, changed and removed entries in one save). The
  import page and the MCP tool `check_import` show them. A refused save says `verdict: "full"` with `now`, `after`, `max`.
- The copy for AI is the narrower limit for very large bases: 28 MB packed for one library, and all copies of one link
  together at most 200 MB unpacked.
- `check_import` computes on the server for 180 s at most: 48,000 entries took 35 s and 1.4 GB of memory. A check that runs out of
  time says `too_long`; the import page makes the same check in the browser without this limit. `search_entries` took about 1 s there.
- A save that fails in the service says why (`code`: `dbTimeout`, `dbBusy`, `dbFull`, `dbUnreachable`, `memory`;
  `ServiceFault.cs`) and whether it is certain that nothing was saved. The details stand in the log of the service under the
  request id ([CHAT.md](CHAT.md) says where the log lies).

**How much a library holds** (2026-12-23, `Library.Quota.cs`):
- Every library has the same limit, `Cogita:LibraryQuotaGb` in the service's settings. It defaults to 10 GB; a
  missing or invalid value means the default. Both upload routes (one envelope, media in pieces) and the file list
  (`quota`) use that one number. The sum of `library_file.size` is counted.
- The server's drive is protected as well: a file is refused if less than `Cogita:KeepFreeGb` (default 5) would
  stay free on the drive of `Cogita:FileDirectory`. While pieces are joined, the pieces and the finished file exist
  side by side, so both are counted, already when a piece arrives. If the free space cannot be measured, nothing is
  refused for that reason.
- The two refusals are different: `libraryFull` (429, with `quota` and `used`) and `diskFull` (507). The browser
  shows them in the app's language (`cogita/files.ts` `spaceRefusal`).
- The files themselves lie in `Cogita:FileDirectory`, one folder per library. Without that setting they lie in
  `private-cogita-files` beside the API program. A database backup does not contain them.
- The Scriptorium's folder and package uploads weigh the files against the free space first and keep what is
  finished when a long run stops (SCRIPTORIUM.md, „Long uploads keep what is finished").

**Places in a recording are times** (`locations.ts`, scheme `time`): `1:23`, `1:23–1:45`, `0:45; 2:10–2:30`,
`1:02:03`, `1:23.5`. A recording reads its places this way by its kind. Like a page, a time belongs to this one
performance, not to the piece (`isStructural` says no), so it never matches another recording. Quotes of a recording
are ordered by time.

**Footnotes** (`libraryCite.ts`):

| kind | full |
|---|---|
| piece | W. A. Mozart, *Ave verum corpus*, KV 618, sł. …, oprac. … |
| score | W. A. Mozart, *Ave verum corpus* [nuty], oprac. J. Kowalski, Stuttgart 2005, s. 3 |
| recording | *Ave verum corpus* (W. A. Mozart), wyk. Schola Katedralna, [nagranie], w: *Muzyka katedry*, nr 5, Dux, 2024, 1:23 |
| album | *Muzyka katedry*, wyk. Schola Katedralna, [płyta], Dux, 2010 |

The short form is „W. A. Mozart, *Ave verum corpus*, dz. cyt., 2:10”. A recording without a composer is listed by its
performers.

**JSON.** The music fields are described with the others, with two more examples (a piece, and a recording in voices
with its composer and choir). A file is written as the export writes it (`{ "file", "type", "name", "mime",
"library" }`); a file the document invents is dropped with a warning, and the track stays. So an AI can describe
pieces, recordings and their tracks without files; the files are added in the app. An export followed by an import of
the same library changes nothing.

**Built for what comes later** (not built now; the data is ready):

1. A page module with the voices of a recording (the player exists, "Voices of a recording" below; a page links to the song's address).
2. **Listening cards in Cogita.** A card template will play a recording from a moment and ask for the piece:
   - choosing among several pieces (wrong answers from other pieces of the same library or genre), or typing the
     title;
   - a typed answer counts if it matches any name the piece is known by (`titlesOf`: the title, the original title,
     the other titles and the incipit of the piece and of the recording);
   - several recordings of one piece are one answer (`pieceBehind`).
   - The moment is a reference with a place, as Cogita already stores it: `{ "value": <recording>, "locator": "1:23" }`,
     or chosen by the card from the length.
3. Later still: bars as places in a score (`t. 12–16`, `cz. 2`, `zwr. 3`), and showing MusicXML as notation.

### Shown and shared (2026-12-28)

A piece with sheet music or words, and a score, have „On the screen" (`…/<entry>/ekran`), „Share by link" and „Second device" (`liturgy/show/WorkShow.tsx`; LITURGY.md, „Share by link"). A score goes out only when whoever writes in the collection has opened it: the switch „This sheet music may be shown to people I invite" on its page, or the same yes inside the window of the link. The yes and the number of devices stand at the service (`library_live`), not in the entry, so no import and no export carries them.

### The Cantorium and the Library (2026-12-25)

The Cantorium (CANTORIUM.md) records against the Library's scores and publishes into it; the Library stores nothing of the
Cantorium.

- 2026-12-27: sheet music that everybody in the studio can read is used where it stands, without a copy; finished voices are
  published line by line ("Voices of a recording" below).
- **„Nagraj w Cantorium”** stands at every MusicXML file (.musicxml, .xml, .mxl) of a `score` work (`MusicFiles.tsx`). It opens
  `#/workspace/cantorium/nowa?nuty=<library>~<entry>~<item>`. The new session uses that file where it stands (a sealed copy only where not everybody in the studio can read it) and keeps
  `{ libraryId, entryId, fileId, version }` and the file's SHA-256, so it always knows which version it was recorded against.
- **„Nagrania w Cantorium”** under the files of a score lists the sessions of every studio this account may read that recorded
  against this work, each with its tracks and takes and whether it used the current score file
  (`cantorium/links/ScoreRecordings.tsx` over `cantorium/store/refs.ts`, loaded lazily; nothing is stored in the Library).
  Readers who cannot open a studio see nothing of it.
- **Publishing** makes or feeds an ordinary `recording` work (`cantorium/store/publish.ts`): one per song and Library, a line per finished
  voice, a ready mix beside them when wished. It is a Library recording like any other: Cogita episodes and pages use it, and
  moving it moves its files.

### Voices of a recording (2026-12-27, 0162)

A track of a recording that names its written voice is a **line**. Fields of an item of `tracks` beside `id`, `label`, `role`, `file`:

| field | what |
|---|---|
| `voice` | the written voice in words ("Sopran"); it makes the track a line |
| `part` | the voice of the score (`<part>/<voice>`), for the order and for the words |
| `singer` | the name that may stand here; absent: "Singer 1, 2 …" |
| `transpose` | semitones from the written notes (−12: an octave lower) |
| `date`, `gain` | when it was finished; suggested loudness in dB (every voice alone at −23 LUFS) |
| `listen` | the small copy for listening (MP3 128 kbit/s mono); `file` stays the lossless one |
| `lead`, `seconds` | seconds in the file before the first beat; its length. All lines of a song begin and end together |
| `sung` | `yes` on a ready mix: singers are heard in it, though it is no single voice |

The recording also names its `score` and the file of it (`scoreFile`). All are optional: older recordings open as before, and their
parts play together too when there are at least two. **Replacing a file by hand** drops `listen`, `lead` and `seconds`, which belonged to the old one.

**One page, one player** (`library/voices/`: `RecordingVoices.tsx` on the entry's page and the song's sheet, `SongPage.tsx` at
`#/piesn/<collection>/<recording>` without an account where the area is public). A row per written voice; first one singer each; another
singer, several at once, nobody, "without my voice" and "only my voice" while it plays, the place stays. The words and the notes
(karaoke bars) move along when the recording names a score the reader can open. The link carries the choice (`glosy`, `tryb`, `moj`,
`t`); lines of a narrower circle are left out of it, and the page says so.

**Together to the sample** (`voiceEngine.ts`): every voice is one decoded buffer on one clock, all started at one moment of it; nothing can
run apart. The gap an MP3 begins with is taken out by comparing the decoded with the written length (decoders differ). Only the chosen
voices are loaded. When another choice is ready while it plays, all voices start again together at the running place and fade into each other:
one that joined by itself came 40 ms late on a busy machine (Firefox), started together they stay together. Limit 10 ms at the beginning and after three minutes; measured
less than 0.01 ms in Edge and Firefox.

**Circles.** A line stands once. A narrower circle adds lines through its addition (`items.tracks`); whoever reads both sees one
song, the private lines marked, everybody else no trace of them. "Show this voice to …" moves the line and its files outwards and back.

**A voice is a person** (`consent.ts`, `Library.Voices.cs`, table `library_voice`). A public area shows a voice only when it was declared: this
file holds the voice of a singer who agreed. The singer is a hash made in the studio's browser; the service never learns who. A
writer declares with `POST /workspace/library/{id}/voices` (`singer`, `agreed: true`, `files`); a mix with finished voices of others in it names their files instead
(`of`), and the service takes their singers over. The opening of a public collection (`/library/{id}/open`) lists the declared files; a
visitor's browser shows no other voice or mix. Imports, moves, additions and hand-made entries go through the same check before saving (`mayStandThere`).
`POST /workspace/library/voices/withdraw` takes every file of one singer away where the caller may write, mixes included; where they may not, the
declaration goes, so visitors no longer get it. An older service refuses a declaration, and then nothing is published.

Checks: `app-voices-check.mjs` (areas `voices` and `base` of `app-cantorium-check.mjs`), `browser/ui-voices.mjs` (the dialog, the page, the
offset in Edge and Firefox; `VOICES_LONG=1`: three minutes without a break), `Api.Tests/VoiceChecks.cs` (LocalDB).

## Quotes from a book

The usual way of collecting quotes:
1. Read and mark passages in pencil.
2. After a few pages, photograph the marked pages.
3. Give the photos and the prompt to your own AI chat. It transcribes them as JSON.
4. Import that JSON. All the quotes are bound to that book.

The app calls no AI and uploads no photos. Only the JSON comes in.

`QuoteIntake.tsx` sits under a work's fields as "Cytaty z tej książki": the list sorted by page; quick add (text and
page; the page stays for the next quote); and "Import cytatów z JSON":
  1. Choose what counts as a quote: pencil-marked passages, or the whole text of each photo. Copy the prompt
     (`quotesPrompt`). It names the book, explains the transcription rules and carries the JSON format.
  2. Paste the AI's answer, or load it as a file.
  3. Review each quote: uncertain readings are marked "do sprawdzenia"; quotes already in the book are unchecked; page
     ranges become `s. 23–24`.
  4. Save them all at once.

The format is `recreatio/quotes` (`libraryQuotes.ts`, version 3). Its description is generated from the `quote`
kind's fields plus `check` (what to verify — shown in the review, never saved), `page`, `uncertain` and `id`. Older
fields (`topics`, `comment`, `description`, `notes`) are named in the review and not saved: topics are gone, and what
one thinks about a quote is a statement in Nauka. "Eksportuj cytaty tej książki" writes the same format with ids;
re-importing it changes those quotes in place.

## JSON

- **Library documents** (`recreatio/library`, version 3): sources only — `work`, `quote`, `person`. Export everything
  or chosen kinds. Import matches entries by id or by key and changes them in place, setting only the fields given.
  References can be `@keys`, so a whole library can be written by hand or by an AI. Nothing is deleted. A file with
  other kinds (texts, deliveries, projects, comments, topics — an older file) is refused as a whole, with what is in
  it and where it belongs: the Scriptorium's format `recreatio/scriptorium`, an own kind in Nauka with
  `templates/cogita/komentarz.json`, or nowhere (topics).
- **Safe import (2026-12-25):** the description ends with the table „what belongs where" (`library/belongs.ts`, also the
  MCP guide `guide-where`) and the data guide `libraryDataFormat.ts`. The preview says how many entries will be finished and
  how many in the workshop, and groups look-alikes (two versions of the same music) in one line (`importStand.ts`). In a
  public area the save needs a tick; the head of the Library says who reads it (`ReadersLine.tsx`). Details:
  SCRIPTORIUM.md → „A safe import".
- **Lenient values:** numbers may carry units (`"384 s."`, `"20,5 cm"`), and a select field takes its value or its
  label (`"hard"` or `"Twarda"`).
- **Where:** the library's "Import / eksport" tab, the bottom of every list (that kind only), and every entry. On a
  **new** entry, the one entry of its kind in the document becomes this entry, so pasting a book written by an AI opens
  that book.
- **Quotes of one book** (`recreatio/quotes`, above) are imported on that book's page.
- **Description:** every JSON panel shows `libraryDescription()`, generated from the kinds registry; it says that the
  library holds sources only and where the other things live.
- **Checks:** `scripts/app-library-check.mjs` enforces that every field is described, that the examples import
  without warnings, that export followed by import changes nothing, and that a file with other kinds is refused with
  the right format named. Its section 6 covers the book tools: ISBN rules, a drawn EAN-13 decoded by ZXing, the
  catalogue parsers against a real BN/e-ISBN answer in `scripts/fixtures/`, person reuse, own numbers, and the quotes
  format.

## An AI reads the three parts — the AI link (0126)

The JSON above goes **into** the app; the AI link lets an assistant **read** what is already written, without
copying files. Whoever leads an area opens the area → Dostęp → "Dostęp dla AI" (on a private area, right under its
name), ticks the collections (the Library, the Scriptorium, any knowledge base of that area — nothing else of the
area, and nothing of other areas), chooses how long it lasts (a week, a month, three months, a year) and gets a link
`https://api.<domain>/ai/<secret>` to copy into ChatGPT, Claude or any assistant that can fetch addresses.

- **What the assistant gets** (read-only, `GET` only): the guide at the link itself (what is there, how fresh, how
  to ask, the markup notes), `/search?q=…` (all words, any case and Polish letters; `part`, `kind`, `limit`,
  `offset`; without `q` it browses everything page by page; also `/search/<words>` for tools that cannot add
  parameters), `/entry/<id or key>` (all fields, what it cites with titles, what cites it), `/kinds` (each kind with
  the meaning of its fields), `/openapi.json` (for a ChatGPT action: Create a GPT → Configure → Actions → Import from
  URL).
- **What a snapshot is:** per collection, the entries of its own kinds as the app shows them — the title, the kind
  (and a text's text type), the citation key, the fields (markup with keys where they find the entry again), the
  references; for a base, its own entries (no views, revisions or other tools). Old kinds ("Stare wpisy") are left
  out. Titles, keys and references resolve **only inside the link**: a quote from another area's library stays a
  bare id.
- **Fresh by itself:** after a write to a collection that a link copies, the writer's browser rebuilds that snapshot
  when things are quiet (45 s); opening the Dostęp tab also refreshes stale ones, and "Odśwież teraz" forces it.
- **Who:** leaders make, show again, extend, change the collections and delete; writers refresh; every member sees
  that a link exists, what it shows and how often it was used. The link works only while its creator still leads the
  area. Deleting it stops it at once and removes its snapshots.
- **For web-reading assistants** (2026-10-24): a client that asks for HTML (`Accept: text/html`, as browsers and ChatGPT's web tool do, or `?format=html`) gets the same answers as a page where every address is a real link — the guide links the kinds, every collection, every kind of entry and the full list; list pages link each entry and the next page; entries link what they cite and what cites them. Such tools open only links they have seen, not addresses built from a template. JSON stays the default (`?format=json`, ChatGPT actions). `HEAD` is answered too.
- **As an MCP server** (0127): ChatGPT and other MCP assistants connect once to `https://api.recreatio.pl/mcp` with
  OAuth and pick these links on a consent page; then they search, read and follow references through tools
  ([MCP.md](MCP.md)), and read full texts (`list_texts`, `read_text` by place, `search_text`).
- **Full texts** (2026-10-24): a library's snapshot carries the texts stored in it — blocks with their place (own and
  inherited, written the app's way), pages and readable marks (`aiSnapshot.ts` `snapshotTexts`; the parts are fetched
  for it). A text in a library the link does not hold never appears. Over ~30 MB packed, the snapshot is made without
  texts and says so.
- **Following the area** (0128): a link can show the whole area — "Cały obszar — także zbiory, które dojdą później",
  the default for new links and for links made on the consent page. A library, Scriptorium or base created later
  becomes part of it at once (the service adds it when the collection is created, when links are listed and when a
  link is read), and the browser that created it builds its first snapshot. Links made before 0128 that held every
  collection their area had at the time follow it from then on; the others keep their choice. Switch it under
  Dostęp dla AI → Zbiory.
- **How it stays sealed:** ARCHITECTURE.md → Keys → AI access.

## How the Scriptorium and Cogita build on this

- **The Scriptorium** (SCRIPTORIUM.md) cites works, quotes and persons in its texts and plans, embeds quotes, and its
  text types may point at Library kinds (`work` with a place: "Fragment Pisma").
- **A knowledge base reads libraries as sources** (`settings.sources`, `cogita/sources.ts`): their works, quotes and
  persons are reference targets and card material (a template over quotes makes cards of a library's quotes; a
  revision can take "Cytaty" from one library); they are never copied. A reference with a place (`locator: true`)
  stores `{value, locator}`: a psalm is the Bible plus "Ps 110".
- **Statements** — comments, theses, questions — are entries of the owner's own kinds in Nauka, built on the field
  type `blocks` (COGITA.md §3). They cite the Library; the Library never points at them.
- **Cards are computed, not stored.** A card is `template:entry[:value]` plus a direction; answers go into sealed
  `learn_batch` rows of the storage area, keyed by those ids.
- **„W Wiedzy” at a work** (2026-10-25, [WYWOD.md](WYWOD.md)). A knowledge base can explain a work, or parts of it,
  through its „Wejścia z Biblioteki”: documents of the base naming the work, its places
  (`s. 45–47; 58–60`; empty = the whole work), an entry and a view.
  - **Where they show:**
    - the work's page has a box „W Wiedzy”, grouped by base and ordered by place (the whole before its parts);
    - on a phone, a line under the title;
    - the reader has buttons for the anchors that touch the part being read;
    - another edition shows anchors with structural places.
  - **How they are found:** by the reference index over the stores this tab opened (`library/anchorHits.ts`). The
    Library stores nothing, and a reader who cannot read the base sees no trace of it. „Powiązania” no longer
    repeats anchors, and rows of statements there are titled by their thesis.
  - **In search and „Fragment Pisma”** an anchor is titled „Wejście z Biblioteki: …” and opens where it leads (its
    view at its entry).

## Circles: collections that belong together (2026-12-25)

The rule behind it holds for every part and is written in [ARCHITECTURE.md](ARCHITECTURE.md), "Public is the base".

A **circle** is an ordinary collection (Library, Scriptorium; the model takes any store) that says it belongs to
wider ones. Rights stay with the areas: who reads a collection reads its area, nothing else decides. A thing stands
once, in the widest circle it may stand in; narrower circles point outwards and add, never the other way.

- **The statement** is one sealed entry of kind `circle` in the narrower collection: `{"wider": [libraryId, …]}`
  (`circles.ts`, `statementOf`). The wider collection holds nothing about it, so a public entry has no trace of its
  narrower circles. The set is computed over the loaded stores (`circleSets`): widest first, depth per circle,
  `setOf`, `wider(a, b)`. A cycle is cut at the edge that closes it, in id order, and Settings say so. A collection
  without a statement works as before.
- **Settings → who sees** has the box „Belongs to" (`BelongsBox`): the wider collections of the same part that are
  open here, ticked = belongs. Saving writes or removes the `circle` entry.
- **The quiet line** under the readers line (`CircleLine`): „You write in … · also shown …" with a link to each
  wider circle. Every mark of another circle carries its name (`CircleMark`, ◐ + name), never colour alone.
- **„Show as …"** (same line) shows the page as the reader of one circle would see it: that circle and its wider
  ones (`readByCircle`); „visitor" = only the circles others read without an account. Computed from the circles'
  entries, nothing stored; it holds for the open tab.
- **Lists** of a narrower circle show the wider circle's things in their place, marked, once (`useCircleList`);
  opening one stays at the narrower address and shows the thing read-only with „open in its own circle" and the
  additions of this circle (`ThingElsewhere`). Counts and search treat one thing as one.
- **A knowledge base** (2026-12-26) has the same statement with exactly one wider base, its **home**
  (Cogita → Set up → „Home of this world", `cogita/worlds/home.ts`). The addition uses the home's kinds, templates, looks,
  drawings and names (`namedAnywhere`); who reads both learns them as one world (`cogita/worlds/joined.ts`), and nothing
  of the addition is ever stored with the home (`homeGuard.ts`, `app-worlds-trace-check`). Design:
  [COGITA-WORLDS.md](COGITA-WORLDS.md), step 4a.

### Additions and open places

- **An addition** is an entry of kind `addition` in a narrower circle: `{of, fields, items, fill, note}` — one per
  thing and collection (`ownAddition`). What it may carry is a table in code, `ADDABLE` in `additions.ts`, per kind
  (text, delivery, node, project, work, quote, person, liturgical text): which fields it may add (never the wider
  one's title or words — `notAllowed` names the rest), which list items (files, tracks, questions …) and which
  places it may fill. Forms, the import and the checks read the same table.
- **A named open place** in markup: `::: pominięte {miejsce="piosenka" źródło="@key" powód="prawa autorskie"}` with
  the description everyone reads inside (`place`/`ort` also work). `markupPlaces` lists them; a name stands once
  per text (`twicePlaces`). Lists have places too (an item with `place`).
- **Reading:** the reader of the narrower circle sees the filling at the place, marked with the circle's name
  (`CircleFills`, `data-markup-filled`); everybody else the description. Further fields, items and notes of the
  additions stand in a box „Added in narrower circles" (`AdditionsBox`). A filling whose place disappeared waits
  there under „without a place" until it is placed again or removed.
- **Writing an addition:** in the narrower circle the read-only thing has the addition editor: places, the
  permitted fields, list items one per line, files and tracks, a note. An item keeps what the line does not show (moment,
  answer, file); an item the editor cannot write is left alone.
- **On the desk and on the page** (2026-12-26): the desk of a narrower circle (`workshop/workshopModel.ts`, `deskLists`)
  also reads the additions — the row shows the thing it belongs to and its moment, the answer is saved **in the addition**
  (`answerAdded`). Accepting a correction that lies in an addition asks once whether everyone may see it (`settleAdded`):
  yes → it goes to the delivery in the wider circle and leaves the addition, both in one save; no → it stays, accepted.
  On the sermon's page, read in the narrower circle, notes, open points and corrections stand at their plan point or
  moment (`sermons/page/pageWork.ts`), marked with the circle's name; only for display, nothing is saved into the wider entry.
  One function counts open points for the desk, the import's preview and the page: `openPointsIn` (`openPoints.ts`).

### What a visitor sees

One decision, in code only in `library/visitorSees.ts`:

| | |
| --- | --- |
| the words of a finished text | shown — also when nobody has checked yet what an import wrote (`aiUnchecked`) |
| proposed items (`proposed: "yes"`) | not shown, not in what a visitor can fetch |
| private work (`PRIVATE_WORK`: open points, notes to improve, threads, decisions …) | not shown, not in what a visitor can fetch |
| the marks `aiUnchecked`, `aiFields` | not shown (the author sees them) |

A public area hands out its entries sealed as they lie, and everybody has the key: not showing is not enough. So
`heldBack` takes these things **out of the entry** and `heldAside.ts` puts them into the addition of my narrower private
circle: by the set import, by the button in the circle box, and before an area is opened. `visitorData` is the same decision
for the page a visitor reads and for „Show as … visitor", for what still lies there from before.

**Before an area becomes public** (`areas/OpenArea.tsx`, over the switch in the area's settings): how many texts and other
entries would become readable, how many texts nobody has checked, how many hold private work, proposed items, held points
or somebody else's words, each in a list that leads there; and every sermon with context notes nobody accepted. „Move private work" takes it out of all entries at once into
the narrower circle's additions, one save per collection. The narrower circle must lie in another area that is not public;
without one the panel says so. The switch itself stays a decision of its own. An area that is already open has the same list
under „See what lies here for everyone".
- **The editor's circle box** (`CircleTools`, Scriptorium side panel):
  - in a circle others read, private work (`PRIVATE_WORK`: notes to improve, open points, threads, decisions …)
    does not stay: one button moves it into my narrowest private circle's addition — both saved together;
  - „Make an open place from a passage": the exact passage (standing once) becomes a named place with its
    description; the words go into the chosen narrower circle's addition — one save over both. Earlier versions
    keep the words (see moving outwards for the history);
  - links to things that lie only in a narrower circle are named (`inwardLinks`) with the three ways out: describe
    the passage as an open place, move the target outwards, or leave the link out. Such a link is never saved as an
    id in a wider circle.

### Moving outwards and inwards (replaces publishing by copy)

- **„Move to another circle"** (the circle box in the editor's side panel, Library and Scriptorium; `CircleMove.tsx`, plan in
  `movePlan.ts`). Outwards: the original moves into the chosen wider circle and keeps its id (`LibraryStore.moveTo` with the
  cleaned data). What may not go along is saved first as this circle's addition (`moveOutWithAddition`; a failed move takes a
  new addition back): private work (`PRIVATE_WORK`), fields outside `PUBLIC_FIELDS` (they are the `kept` fields of `ADDABLE`,
  shown to this circle's readers beside the thing), unchecked AI changes, proposed list items. Files that stay behind stay
  in this collection with the addition; only files that go along are carried.
- **The preview** names what goes, what stays behind, links readers there could not follow, and offers the things that
  belong to it here (its node, its deliveries, the targets of its links) to go along. A link not taken along is left out
  (`leaveLinksOut`: the field stays in the addition); a link inside the words is named — make an open place or take the
  target along.
- **Rights travel** (`refusalOf`): a quoted text, a withheld citation, a liturgical text whose edition's `permitted_usage`
  lacks `share` cannot move outwards; the preview says why and points to the open place.
- **Inwards, the way back** (`planMoveIn`): the narrower circle's addition is joined into the entry again — fields it lacks,
  list items, fillings back in the words in place of their open place (`putBack`) — and the addition goes. The preview says
  honestly that readers of the wider circle may have read or stored it, and how many entries there link to it.
- **History stays in its circle** (0158, `Library.Areas.cs` MoveAsync): the earlier versions and the version that moves go to
  `app.library_entry_version_left` under the old collection; the entry starts again at version 1 with today as its day.
  Readers of the new circle neither receive them nor learn that there are any. Writers of the old circle find them under
  „Versions from before it moved" on the thing's page there (`LeftHistory`). Without 0158 the move works as before.
- **What a public collection hands to a visitor** (`GET /library/{id}/open`): never `trash` and `importlog` entries (removed
  words, undo values); entries moved away come as tombstones, so a visitor's copy drops them. Versions are only for
  members; files are served by id only under a public epoch (unchanged). Members of the area still read the trash.
- **Series**: the numbers a reader sees are counted from the parts they can read (`seqOf`), so three public sermons of ten
  read 1–3 of 3. The stored `order` is a sort key and travels.
- **Existing editions** (`publication`) keep working. Scriptorium → Settings lists the editions of this circle's texts
  that lie in a wider circle („Replace by moving", one or all; `ReplaceEditions.tsx`): the original and its deliveries (or
  the structure and its nodes) move to the edition's place, the rest stays as the addition, the copy is removed. The room
  (`roomOf`) shows originals lying in the Scriptorium beside editions, under the same address (`?lo=<text>`). The
  edition code stays until no edition is left.

### One import for a set of circles

- **Format** `recreatio/collection-set` v1 (`collectionSet.ts`; example `templates/library/collection-set-example.json`, four
  made-up circles): `circles` (id, name, suggest, belongsTo) and `parts` (circle, part: library | scriptorium | liturgy |
  knowledge, document — or in a ZIP the path of its file, the head file being `collection-set.json`). Each part keeps its
  own format, planner and rules. The Library and Scriptorium imports take entries of kind `addition` (`ADDITION` in
  `libraryKinds.ts`); exports include them.
- **Names over the whole file**: a part may use names made in its circle or a wider one; a name made only in a narrower
  circle stops the import and says where (`inwardNames`). Inside a part the findName rules hold as always.
- **In the app** (Settings → „Import a set of collections", `CollectionSetImport.tsx`): each circle is assigned to one of
  my areas by hand (never guessed; remembered per set name on this device). A missing collection is made in that area
  with its belongs-to statement (the collections of the same part in the wider circles); a missing area is made in Areas
  as always. One preview grouped by circle (who reads it, what each part does), a tick for every circle other people read,
  then saved. The preview runs the same steps as the import, into copies in memory (`collectionSetRun.ts`), so its counts,
  files and missing links are the ones the run will meet.
- **Order**: the widest circle first; inside a circle Library, **knowledge base**, Scriptorium, Liturgia. The knowledge base
  goes through Cogita's own planner (new entries and plain changes; what needs a look there stays and is said; nothing is
  deleted). A missing base is made, not opened to visitors, and refused in an area that is already public.
- **Links**: every plan gets the open bases, also the one just saved. What still finds no target goes through the same gate
  as in the ordinary import (`useMissingGate`).
- **Files** (`collectionSetFiles.ts`): from the same ZIP, or chosen beside it now or later. **A file goes only to the circle
  whose document names it**, by its whole path; named in two circles, each gets its own copy. The preview says per circle
  how many go up, how large they are and what is missing; a file nobody names is listed and not uploaded. A loose file
  (only a name) takes the one missing path with that name; with two such paths it is left out.
- **Into a public area** nothing goes that a visitor may not receive („What a visitor sees"): it is held aside in the
  narrowest circle of the set that is not public.
- **While it runs** (2027-01-02): every part of the app the run needs is loaded before the first write; if one cannot be had,
  this is said and nothing is written. The copies for the AI link wait until the whole run is over (`aiWait.ts`:
  `beforeCopies`, `copyLater`); before, they were made in the middle of it and asked for the words of three languages.
  When a run stops, the page says what is saved, what is begun and what is missing, with one button that goes on with the
  same files (`SetStopped`, `StoppedView`); the technical line is folded.
- **Again, broken off, undo**: importing the same file again changes nothing (an addition without id is matched to the one
  already there, `pinAdditions`). A broken-off import is run again: what is saved stays, the rest follows, file by file. The
  same file after an import without files and links adds only what is missing. One undo for the whole set
  (`collectionSetUndo.ts`): the head record lies in the narrowest circle, the earlier states beside what they are about, in
  the same collection. They are written before the entries. „Undo the last set import" takes it all back, files and the
  belongs-to statements too; what somebody changed afterwards is named first. Collections and areas made on the way stay, empty.
- **Check**: `check_import` with format `collection-set` checks the file, the names between parts and every part with its own
  check, per circle (`importCheck/collectionSetCheck.ts`); names made by a wider part of the same file count as known. With
  the ZIP it also says which named files are missing and which files nobody names.

### Tidy up what was there before

- **Where**: Settings of any collection → „Tidy up collections" (`TidyUp.tsx`, pure part `tidyPlan.ts`). One table of all my
  collections: name, area, who reads, entries, last change, links in (counted over what is open in the tab; „Open all").
- **„Compare with …"** one other collection or all others. Twins only by the look-alike rules: a text or delivery of the same
  day with the same occasion (a text also through its deliveries), a delivery whose transcript begins the same (at least
  40 letters), a work with the same ISBN (13 digits, hyphens ignored). Each kept entry is the twin of one old entry. The
  collection's own records (import records, the belongs-to statement, trash) are never compared; they go with it.
- **Per entry or for all**, nothing ticked in advance: take over a field only the old twin has (into a collection more people
  read only what moving outwards would carry; its files are copied over), let links go to the kept twin (every open entry
  that names the old id names the kept one; the kept one learns the old lasting names as aliases), remove the old twin;
  for an entry only here: keep, remove, or move to a collection read by no more people (outwards goes from the entry
  itself, package 4).
- **Preview and undo**: „Show what will happen" lists every change; the undo copy (`importlog` with `undo.tidyId`, in
  pieces of 100) is written first into a private collection I choose; „Undo the last tidy-up" writes the earlier states
  back, brings removed entries back (into their collection, or into the private one if that collection is gone) and moves
  moved entries back. **From a collection others read an entry leaves at once and completely** (`forget`: no trash, no
  old version, no file), the preview says so in capitals; elsewhere it is removed as always.
- **The end**: when only its own records are left (and no parts of texts), the collection can be deleted; then, if its area
  holds nothing else (only its people) and is not my own space, the area too (its name typed).

### Groups, help and the AI copy

- **A group template may bring circles** (`blueprints[].circles`, read by `library/blueprintCircles.ts` from the community
  format, PEOPLE-AND-GROUPS.md §21): key, words in en/de/pl, kind, `reads` ("everyone" or positions), `writes`, `belongsTo`.
  Whoever reads a narrower circle must read its wider ones; circles with the same readers share one area — the group's own
  when all positions read, a public one for "everyone", else one under the group for exactly those positions
  (`circleHomes`). Made-up example with four circles: `templates/communities/group-four-circles.json`. Making those areas and
  collections from a template is not built yet: it needs roles granted on new sub-areas, which is the group builder's part.
- **„Gdzie co jest"** (`belongs.ts`) says where to write: open the circle that should read it and write there; a part only some
  may read is an addition at a named open place; something for others moves outwards, never a copy.
- **AI copies**: every collection keeps its own snapshot. An addition stands only in the snapshot of its own circle, with the
  id of its thing in `of`; nothing is merged into the wider one's snapshot.
- **On the device**: the sealed copies follow their collection (a deleted or moved-away collection takes its copy along).
  Signing out empties every store and the device copies; pages that drew fillings from narrower circles draw again
  without them, and „Show as …" ends (`onLibrariesForgotten`).

Checks: `node scripts/app-circles-check.mjs` (sets, two and four circles, the table, open places, show as, moving a
series of ten sermons with three made public, rights, the way back, the set import, tidy up 24 entries with 22 twins, a
group template with four circles, size: ten circles with 1,700 entries). `node scripts/app-set-import-check.mjs` (the ZIP with
a base, two circles, an addition and files: import, again, broken off, undo, over an older version without files; the desk's
answers; what a visitor receives). `node scripts/app-circles-desk-check.mjs [folder for pictures]` (the same in the browser:
desk, page, addition editor, opening an area, set import; 320/360/1280 px, three languages, dark, keyboard).

## Rights: how far a text goes (2026-12-31, 0172)

Behind the trial `sources` while it is looked at. The trial hides screens and protects nothing: what reaches whom is decided by the service.

**One question, one place.** `library/rights/decide.ts` answers "what may this person see of this passage, here?" with a step (whole text; short quotation; fetched on
this device; link and "Find it in your copy"; description) and the reason. `known.ts` says what is known about a thing: its own record, what older fields say
(`old.ts`: the licence of an edition, `origin`, `withheld`, `ai`, the singers' agreement) and its source. Where two speak, the stricter counts. Nothing known means
"to check", and strangers get no whole text. Steps 3 and 4 are slots (`Fetchable`, `Findable`).

**The record.** Kind `rights`, one per thing or part of it (`of`, `item`), with an id computed from both (`rightsId`), so a thing cannot have two in a library. A
protected introduction in a free novel is a record about that part. A picture goes out only with a record of its own.

**The mark.** The service cannot read a sealed record, so a plain mark goes along in the same save (`app.library_reach`): how far an entry or a file goes (0 whoever
writes, 1 members, 2 a class, 3 an access link, 4 everybody), until when, and whether the assistant may read it. `app.library_guard` says that a library keeps
rights. Only then the marks count, in every way out: list, single entry, older versions, files, a place in a class, links, public addresses, the connector. A whole text or file
without a mark stays with whoever writes. Such a library cannot be opened to everybody, and nothing can be moved out of it, while that would carry a text further
than its mark. What is held back is answered like something that does not exist. A library without the guard answers as before (`Library.Rights.cs`, `RightsReachChecks.cs`).

- **Earlier versions** of anything that is or was a whole text are for whoever writes there. Records of rights never go below a member, in any library.
- **A mark belongs to its thing** and goes along when it moves; what leaves a library with the guard takes its reach along. It also belongs to its **words**: a save
  with other words says it again (`again`), never further than it stood, or the service takes it back. In a public library that is a refusal in plain words.
- **Who opens.** Further than the members only whoever leads the group. What somebody else marks further stays with the members and waits; the page lists it
  (`waiting` in `work.ts`). Closing is for whoever writes.
- **Through a library of one's own and on, or back:** what came out of a library that keeps rights carries no further word than "the members" into a group the person
  does not lead (`KeptElsewhereAsync`). What is theirs from the start goes where they write, as ever. A move with other words counts as a save: the app says `again`
  when they are the same.
- **Switching the guard off** counts everything that would open and names who would read it; in a public group it is refused while anything would. Opening the group
  counts the same things.
- **Live.** A yes for showing something live comes from whoever leads the group; an older yes stays. A whole text marked for fewer than people with a link needs such a yes.
  Shown live, only a record holds something back; an edition without a yes is offered to be opened, as before.
- **What cannot be stopped:** whoever may read a text can copy it, or save it as a file and put it into a library of their own.

**The page** (`…/library/<id>/prawa`): every source with its state and a proposal from the years of death or from a table (csv, or `recreatio/rights` JSON), single lines
to change, one confirmation, the way back for a whole run. "This library keeps rights" is a step of its own and first shows who would lose what. A list shows what is
open to others already. Imports only propose.

**Who asks it.** A wording is never freer than any source it names, however far its own record goes, and a source nobody knows counts as "to check"; laid over an
older wording, stricter words close it in the same save (`onSave.ts`). Translating (`forVersions.ts`): only from what is free or my own, never Holy Scripture. The
page of a passage (`forPassages.ts`): the words when they may be read, otherwise what helps to find them in one's own copy; the same hints stand beside a text that is closed (`FindClosed.tsx`). The
report on the texts (`textLines.ts`): open and not cleared, and quotations that no longer agree with their text.

**When something is about to go out** (`goesOut.ts`): prints and files of the Liturgia, a songbook, a session with others, and the copy for the assistant ask the same question,
with the trial, and for everybody where the library keeps rights. A quotation longer than 150 words or 1500 letters is shortened for strangers (`shortened` in `decide.ts`).
A text that did not arrive is described (`ClosedText.tsx`), never an error.

Checks: `app-rights-check.mjs`, `app-share-live-check.mjs`, `app-json-rights-check.mjs`, `Api.Tests` (`CHECKS_ONLY=rights`).

## History

- 2026-10-01: the library with texts, topics and projects (0064).
- 2026-10-21/22: sermons with plans and deliveries; comments as statements; one topic system; visibility by area;
  "Porządki", the screen of migrations in the browser.
- 2026-10-23, three parts (IMPLEMENTATION-LOG, P1–P5): the library holds sources only. Texts, deliveries and projects
  moved to the Scriptorium (with LaTeX, the plan editor and the archive); the comment became an own kind in Nauka on
  the field type `blocks`; topics, aspects and perspectives are gone — order comes from own kinds linked by
  reference fields. All earlier content was test data, so there was no migration; "Porządki" and its rebuilds were
  removed, and old entries stand under "Stare wpisy".
- 2026-10-24: one model of places for every reference (schemes, structure vs. edition, editions); source texts in
  portions with a reader, imported as JSON (IMPLEMENTATION-LOG, L1).
- 2026-10-26: music — pieces, scores with their files, recordings with their tracks (voices and instruments), albums;
  places in time (IMPLEMENTATION-LOG, M1).
- 2026-12-10: corrections of stored texts through the import, `export_text`, quotes checked against texts, joining
  libraries (IMPLEMENTATION-LOG, C54).

## Adding a kind

1. Add a `LibKind` in `libraryKinds.ts` and put it into `LIBRARY_KINDS` (a source) or `WRITING_KINDS` (writing). It
   needs fields with `says`, `title`, `sort`, and a filled `example`.
2. If it should cite in a special way, add a case to `citeSegs` / `workSegs` in `libraryCite.ts`.
3. If it gets its own workspace tab, add it to `TABS` in `LibraryView.tsx` (and `LIBRARY_TAB` in
   `LibraryEditor.tsx`), or to the Scriptorium's tabs.
4. Run `npm run app:check`. The library check fails until every field is described and the example imports cleanly.

## Passages and footnotes (2026-12-31)

New things to see stand behind the switch `sources` (`core/trials.ts`); the page of an address opens for everybody.

- **Reading places** (`locations.ts`, `bible.ts`): a single number in a book with one chapter is a verse; letters of verses are kept and shown
  (`marks`), comparing sees whole verses; act and scene, stanza and line are structure; the position of a device or a percentage is no place.
- **One function for footnotes**, `cite/cite.ts` `cite(style, target, place, look, state, options)` with `references(...)` for the list. Style `notes` is
  what it always was (`scripts/fixtures/cite-style1.txt` holds it letter for letter), `authorYear` comes from the same data. The kind of copy
  (`edition.copy` of a source text, else `copy` of the work: print, ebook, web, recording) decides how a place is written. An estimated page or the
  position of a device never stands in a footnote. Fields marked `quiet` in `libraryKinds.ts` are read and exported, but not described yet.
- **The lasting address** `#/passage/<id>/<place>[/<first...last words>][?in=<collection>]` (`passage/address.ts`, `open.ts`, `PassagePage.tsx`): the public
  description of the work before a private one, structure before page, the words when the place has moved. Closed, deleted and unknown answer alike.
- **The kind `passage`** (`passage/kinds.ts`, `entry.ts`): numbers, percentages and a handful of words by which everybody finds it in their own copy;
  whatever is saved or imported is cut to that. `hand` names what a person corrected.
- **"Find it in your copy"** (`passage/FindIt.tsx`, `estimate.ts`, `keep.ts`): what somebody finds stays on their device.
- Checks: `app-places-check`, `app-cite-check`, `app-passage-check`, `app-passage-view-check` (browser).

## My own works, and one picker for passages (2026-12-31, behind the switch `sources`)

- **Finished is a state, not a copy** (`library/own/editions.ts`). *My own works* (`library/polka/moje`) lists the finished texts, blocks, books and series of
  the Scriptoria this person may open, each once under its own id. What has become of it is read, never stored: written (the text), spoken (a `delivery`: day,
  place, recording, transcript), published (a `publication`, by its `source`). Where only the edition can be opened, nothing says that there is a text behind it.
- **Perhaps the same work** (`likely`, `confirm.ts`): same title or day and at least half of the words, same title and day, or a book with the same title. Only
  proposed. A yes writes `textwork` and `wording` entries that point; a no stays on the device.
- **Everything with words is read by `asWording`** (`library/versions/version.ts`): places in books, quotations, Liturgia, songs, texts, deliveries, and now public
  editions and texts that have only a plan (`field: 'plan'`; what is taken in from other blocks is left out). One page (`library/wersje/…`), one pointer (`Carrier`).
- **One picker** (`library/pick/PassagePick.tsx`; `PickButton.tsx` loads it on the first tap). What it writes is the form each place has always had (`put.ts`):
  `[@id, place]` with or without the words, `![@id]` for a quotation, `{ value, locator }`, `{ source, locator }`, `{ ref, locator }`, or the carrier itself in an
  arrangement. Older apps read all of it. `BlockPicker` stays: a block that is taken in keeps its plan and its usage.
- **Quotations in my texts** (`library/polaczenia[/<text>]`; `connect.ts`, `lookThrough.ts`): five equal words in a row, followed over single different words; at
  least eight words (five between quotation marks). Quotations, prayers and songs at once, full texts of books on asking. A yes writes a `wording` with `from` (my
  words) and a place (the source), into a library that is not public; the text itself is never changed.
- Checks: `app-own-check`, `app-own-page-check` (browser).

## Passages from websites (2026-12-31, 0172, second block)

Behind the switch `sources`; the page of an address (`#/passage/…`) shows it to everybody. The service never asks a website and never passes a text on.

- **Templates are data** (`library/fetch/template.ts`, table `app.fetch_source`, `Library/FetchSources.cs`): name, edition, rights, how an address is made
  from a place, how the passage is recognised, what is left out, who may read it (the link; only the operator; everybody, with who allowed it and when),
  what the check expects. https, one public host, bounded sizes; the service and the app read the same vectors (`scripts/fixtures/fetch-sources.json`).
  Everybody but the operator gets the rules of a website only while it is allowed and its last check was right; every change of a template forgets its
  check. Written in *Sprawy → Websites for passages*: bring a JSON file, try a place, "Check now" (changes nothing until it is written down), try unsure names of books.
- **The way of a foreign page** (`request.ts`, `appWire.ts`, `html.ts`, `recognise.ts`): no cookies, no address of ours, moves only inside the same host, 1.5 MB, 12 s.
  In a browser only websites that allow it; in the app the request of the system, asked in this one place. The page is read by a reader of our own that hands out words
  only; no element is ever made of it, and our own markup is not applied to it.
- **All or nothing** (`plan.ts`, `passage.ts`): every verse, in order, on the right page, or the link. Psalms are asked for in the numbers of that edition;
  where two countings do not match verse by verse there is the link. Half a verse shows the whole one and says so.
- **One piece everywhere** (`Ladder.tsx`, the button `PlaceOpen.tsx`): texts of the open libraries and the psalm of the breviary, then what can be read from
  websites after a tap (or the switch for this device), then links, then how to find it in one's own copy. The words live in this piece and are gone when it closes or
  the page is left. They never lie in a store, an export, a copy for an assistant, or a file for reading offline; printed only where the source allows it. Nothing waits for it.
- **The hours** (`office.ts`): `officeFor` says whether there is a link or a text for a day and an hour; `fetchOffice` gives parts only when every psalm matches the
  form. Never printed, never shown to a room.
- Checks: `app-fetch-check` (with noise and attacks), `app-fetch-view-check` (browser), `Api.Tests` (`CHECKS_ONLY=fetch`). Websites in them are invented.
