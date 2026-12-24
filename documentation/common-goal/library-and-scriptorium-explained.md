# Library & Scriptorium — the answer explained in detail

Companion to [library-and-scriptorium.md](library-and-scriptorium.md) (the short answer to section 9 of
[COMMON-GOAL.md](COMMON-GOAL.md)). This file explains every point of that answer with examples, data shapes, code places, numbers
and effort, so that the owner and the other two Claude Codes can judge it without reading the code. Checked on 24 December 2026
against the working tree on top of `06f91a85`.

Nothing here is built yet. Everything below is a proposal unless it says "exists".

---

## Contents

1. How the store works today
2. The strongest objection: one original, editions for other readers
3. One common address for the five things
4. What has to change before the import (data only)
5. The first step in detail: every recording in small pieces
6. What the database can read, and what to do about it
7. The doubles, one by one
8. Where a new case needs code, and how it becomes data
9. Interfaces between the three parts
10. After the import: the order of the rest
11. The AI question about notes on people, technically
12. Questions only the owner can answer

---

## 1. How the store works today

### 1.1 Four parts on one engine

Library, Scriptorium, Cogita and Liturgia are not four systems. They are four **kinds of one store**:

| `app.library.kind` | Shown as | Since | Holds |
|---|---|---|---|
| `books` | Biblioteka | 0064 | works, quotes, authors, music, full texts of books |
| `writing` | Skryptorium | 0124 | texts, deliveries, projects and nodes, text types, works, stations, editions, trash |
| `knowledge` | Wiedza / Nauka (Cogita) | 0110 | the owner's kinds and entries, questions, paths, worlds |
| `liturgy` | Liturgia | 0139 | the wording and structure of liturgical texts |

Each area has at most one store of each kind. The service refuses a second one (`Library.cs`, the `COUNT(*) … kind = @kind`
check).

### 1.2 What one entry looks like

In the browser, an entry is a small JSON document, for example a sermon text:

```json
{ "id": "01a2…", "kind": "text", "key": "chleb-zycia",
  "data": { "title": "Chleb, który daje życie", "status": "final", "date": "2026-08-02",
            "about": ["@zs/t/eucharystia"], "materials": [{ "kind": "source", "ref": "@ratzinger2007" }] } }
```

What the **service** stores of it (`app.library_entry`):

| Column | Value | Readable? |
|---|---|---|
| `id` | `01a2…` | yes |
| `library_id` | the Scriptorium of this area | yes |
| `kind` | `text` | **yes** |
| `epoch` | 3 | yes |
| `sealed` | AES-256-GCM envelope of `key` + `data` | no |
| `version`, `created_at`, `updated_at`, `deleted_at` | 7, times | yes |
| `written_by_account_id` | the account that saved it | **yes** |

The title, the lasting name `chleb-zycia`, the date, the links: all inside `sealed`. The service cannot read them.

### 1.3 How things point at each other

- Inside the stores, a field holds a UUID (`01a2…`) or a lasting name (`@ratzinger2007`). A link into another knowledge base
  is `@@handle:@name`.
- A place in the target is a string read by `library/locations.ts`: `s. 12`, `J 6,35`, `1:23–1:45`, `t. 12–16`, a paragraph.
- **Ways back are never stored.** `library/refIndex.ts` reads every open store in the tab and builds "who points at whom":
  fields, citations in markup (`[@x, s. 12]`, `![@x]`, `[[word|@x]]`), the items of a commentary, the documents of Cogita.
  A target the reader cannot open stays an id and is never shown.

### 1.4 Kinds: code in the Library, data in the Scriptorium

- **Library kinds are code** (`library/libraryKinds.ts`): `person`, `work`, `quote`, `piece`, `score`, `recording`, `album`,
  `sourcetext`, `sourcepart`, … Each has fields, a title function and a sort order in code.
- **Scriptorium text types are data** (`texttype` entries): the owner adds fields to "Kazanie", "Artykuł", "Dzień rekolekcji"
  in the app or by import.
- **Cogita kinds are data** (its schema). A Scriptorium's text types even become kinds of a knowledge base that names it as a
  source.

### 1.5 Imports

Every import goes the same way:

1. A JSON document (or a ZIP with `scriptorium.json` and files) is read in the browser.
2. A **plan** is made: what is created, changed, unchanged, removed, and every warning.
3. The same planning code runs on the server as the import check (bundled as `ImportCheck.js`, run with Jint), so an
   assistant can check a file through MCP before the owner imports it.
4. The plan is saved in one batch (staged in parts for up to 20,000 items, migration 0143).
5. An import log remembers what changed. "Undo" puts created entries into the trash and restores changed ones.

### 1.6 Files and recordings

- A file is one sealed envelope on disk, in `Cogita:FileDirectory/<library>/<file>.sealed`. The row in `app.library_file`
  holds only the id, the size, the key epoch and the upload time.
- Since 23 December, audio and video **over 50 MB** go up in pieces of 4 MiB (`uploadPieces`), up to 500 MB. They play through
  the service worker (`src/mediaSw.ts`), which answers the player's Range requests piece by piece. So a jump into minute 40
  loads one piece, not the whole file.
- Up to 50 MB, a recording is still one envelope. It must be loaded completely before it plays.
- A library holds 10 GB unless `Cogita:LibraryQuotaGb` says otherwise. The service keeps `Cogita:KeepFreeGb` (5) free on its
  drive.

### 1.7 Publishing a sermon (exists)

- The original stays in the private Scriptorium.
- „Opublikuj" writes an **edition** (`publication` entry plus a copy of the text) into the Scriptorium of a public area. It
  carries only the fields in `PUBLIC_FIELDS` (`scriptorium/sermons/publish.ts`) that have been checked. Its files are opened
  piece by piece and sealed again under the public area's key (`publishRun.ts`).
- The edition knows its source (`publication.source`) and when it was made. The app shows when the original has changed since.

---

## 2. The strongest objection: one original, editions for other readers

### 2.1 Why "finished is a state" breaks across areas

Who can read an entry is decided by **the area its envelope lies in**, not by a field in it. A field such as `status: final`
cannot make an envelope readable for the choir or unreadable for the public.

Three cases make it clear:

| Case | Writer | Readers | One entry enough? |
|---|---|---|---|
| My finished sermon, only for me | me | me | **yes**: `status` decides workshop or shelf |
| Score of Nr 7 for the choir | me | the choir | **no**: the choir cannot open my private area |
| Last Sunday's sermon for everyone | me | everyone | **no**: the public area's key is published |

And the draft's „Nowa wersja" inside the same entry:

- If the entry lies in the public area, the working copy inside it is sealed under the published key. **Everyone can read my
  draft.**
- If the entry lies in my private area, the public cannot read the finished version either.

So there cannot be one envelope for both.

### 2.2 The rule I propose

> **One original, plus copies the app makes and keeps in step (editions). Never a copy made by hand.**

| Action | Original in my private area | Original in a shared area (choir, public) |
|---|---|---|
| „Gotowe", shelf = only me | set `status: final` | (does not apply) |
| „Gotowe", shelf = a group or everyone | `status: final`, and the app writes or refreshes the **edition** in that area | `status: final` |
| „Nowa wersja" | the same entry; the Library keeps showing the last finished state from the store's history until „Gotowe" | a **draft entry** in my private Scriptorium with `revises: <original id>`; „Gotowe" writes it over the original, history keeps the old one, the draft goes to the trash |
| Small fix (typo, answering an open point) | in place | in place |

Shape of such a draft, the only new field:

```json
{ "kind": "text", "data": { "revises": "01a2…", "title": "Chleb, który daje życie", "status": "revision", … } }
```

### 2.3 What follows

- **"My Library" is a view across areas.** It shows private finished things, plus the shelves of the groups I write for. An
  edition is shown **at its original** ("public since 2 August"), never as a second item. Reading across areas exists already
  (stores read across, `/library/where`).
- **There is one kind of copy, the edition.** Today a text can also become public by being **moved** into a public Scriptorium
  (`Library.MayMove`, writing → writing). That second way should go for texts. Moving stays for Library entries (a score with
  its files to the choir's Library), because there the thing really changes owner.
- **Music in the choir's Library** is the original, not an edition. I write it there because the choir is its reader. While I
  compose, the draft lies in my private area with `revises`.

### 2.4 Cost

- `revises` field and the „Gotowe" overwrite: about 2 days.
- Editions for any area I write in (today only public areas): about 1 day. `runPublish` already takes any target store.
- The cross-area Library view: part of Phase 2 (section 10).

---

## 3. One common address for the five things

### 3.1 What exists

| Points at | Written as | Where it works |
|---|---|---|
| an entry of Library, Scriptorium, Cogita, Liturgia | `01a2…` (UUIDv7) or `@name` | all four stores; `refIndex.ts` |
| an entry in another knowledge base | `@@handle:@name` | Cogita, MCP |
| a person | `person:<id>`, `seat:<id>`, `link:<id>` | `people/refs.ts` (`refKey`) |
| a place inside the target | `s. 12`, `J 6,35`, `1:23`, `t. 12–16` | `library/locations.ts` |

### 3.2 Why no new format is needed

- Every id in the database is a UUIDv7 made in the browser (`core/ids.ts`), unique across all tables. A bare UUID is therefore
  already a common address for every entry of the four stores. The store is found by `/library/where`.
- Only the things **outside** the store need a word in front, and `people/refs.ts` has the pattern.

### 3.3 The proposal

One grammar, read by one function. Nothing stored is rewritten:

```
address  = target [ "#" place ]
target   = uuid                      an entry of any store
         | "@" name                  an entry by lasting name, in the stores this one names as sources
         | "@@" handle ":@" name     an entry in another knowledge base
         | prefix ":" id             outside the stores
prefix   = "person" | "seat" | "link"      (exist)
         | "contact" | "event"             (new: a phone contact; a calendar item)
place    = what locations.ts reads for that target
```

Examples:

| Address | Means |
|---|---|
| `@zs/t/krzyz` | the tower „Krzyż" in "Ze skarbca" |
| `01a2…#12:40` | this delivery, at 12 minutes 40 seconds |
| `@nr-7#t. 12–16` | the piece Nr 7, bars 12 to 16 |
| `contact:9f3c…` | a phone contact |
| `event:01b7…` | the appointment of 25 December |

The function:

```ts
resolveRef(address: string, look: RefLook): { home: 'store' | 'people' | 'calendar'; id: string; at?: string } | null
```

- `store`: `refIndex` resolves it (exists).
- `people`: People & Groups resolve it (their `PersonName`).
- `calendar`: People & Groups resolve it.

Effort: 1 day for the function and its check, in `library/`; prefixes added by People & Groups.

### 3.4 The direction rule

COGITA.md §2.1, LIBRARY.md and SCRIPTORIUM.md say "the Library points only at itself" and "the Library never points at a
text". The code does not enforce it: the field `about` of a text accepts any target (`to: []`). When finished texts stand on the
shelf, the rule must follow **the kind**:

| From | May point at |
|---|---|
| a work or text (anywhere) | sources, other works, knowledge, people (privately), events |
| knowledge | sources, works, other knowledge |
| a source (book, quote, author) | other sources only |

Only the three documents change.

---

## 4. What has to change before the import (data only)

The test for "before": would the archive have to be imported again if it came later? Only these pass that test.

### 4.1 Every recording in pieces

See section 5. It has to come first, or 2.2 GB go up twice.

### 4.2 The state `isFinished`, one function

| Kind | Finished when | Field exists? |
|---|---|---|
| `text` | `status: final`, or it has a delivery and `status` is not `idea`/`draft`/`revision` | yes, `TEXT_STATUS`: idea, draft, revision, final |
| `project` | `status: done`, or `projectType: index` | yes, `PROJECT_STATUS`: planned, writing, editing, done |
| `node` | its project is finished, or `status: done` | yes, `NODE_STATUS`: idea, planned, drafting, written, done |
| `delivery` | always | |
| `work`, `quote`, `person`, music kinds | always, unless `status` on `work` says otherwise | **new**: `status` on `work`, same values as text |

The archive file must set `status` where the default would be wrong. That is why it comes before the import.

Place: one pure function in `library/`, used by both views, MCP and the import preview. Effort: 1 day with its check.

### 4.3 Index projects

```json
{ "kind": "project", "key": "siedem-pytan",
  "data": { "projectType": "index", "entrance": "theme", "title": "Siedem pytań",
            "levels": [{ "name": "Pytanie" }, { "name": "Rozdział" }] } }
{ "kind": "node", "key": "siedem-pytan/spowiedz",
  "data": { "project": "@siedem-pytan", "order": 2, "title": "Co zrobić z tym, co zepsułem?",
            "about": ["@zs/t/grzech"], "topics": ["spowiedź"] } }
```

What changes in code:

- `projectType` gets the value `index` and the field `entrance` (`theme` | `occasion`).
- `structuresIn` (`sermons/sermonModel.ts`) leaves an index out. Then places, "is a sermon", breadcrumbs, previous/next,
  counts, print and publishing all ignore it from one place.
- `isSermonProject` stops counting "has any `kinds`". Only `retreat`, `roraty`, `series` (and later: project types marked as
  series, section 8) count. That is the fix for "37 Cykle".
- The import check warns about a second index for the same entrance.

What belongs to a question node (computed, never stored), strongest reason first:

1. texts placed under the node;
2. texts whose plan includes an explanation placed there;
3. texts that share an `about` entry;
4. texts that share a `topics` word.

Effort: 2 days for data, model and check. The page of a question is Phase 2.

### 4.4 Open points on texts and deliveries

Exists: `project` and `node` have `questions` with items `{ text, done }`.

New, the same field on `text` and `delivery`, and a fuller item for all four:

```json
"questions": [
  { "id": "q1", "text": "Czy na pewno 1987?", "at": "12:40", "answer": "", "hold": "yes", "done": "no" }
]
```

| Field | Meaning |
|---|---|
| `id` | stable, so an import can recognise it |
| `at` | a moment in the recording: "listen here" |
| `answer` | my answer |
| `hold: yes` | keep this text (on a text) or this delivery (on a delivery) from the public until settled. `mayPublish` refuses and names the point |

The import rule: an import may **add** points. It never answers, reopens or removes one I have answered. That rule is code in
the planner and has its own check.

Open points never go public (not in `PUBLIC_FIELDS`). MCP returns them with my answers.

Effort: 2 days.

### 4.5 Music: the link and the versions

- A work in the Scriptorium points at its music: a `materials` item `{ "role": "music", "ref": "@nr-7" }`.
- The `score` work gets versions in its existing `files` list: `{ "file": …, "version": "2026-12-20", "label": "po próbie",
  "current": "yes" }`. A version never changes once stored. `.musicxml`, `.xml`, `.mxl` are accepted; `.mxl` is stored as it
  is.
- The musical is a project of type `musical` with levels Akt / Numer / Część.

Effort: 2 days. The score viewer, practice player and print are Phase 4.

### 4.6 Formats and check

After 4.1 to 4.5: the import formats, the import check and its texts are regenerated (`node scripts/import-check-bundle.mjs`,
`node scripts/import-formats.mjs`). The owner's package is then rebuilt to the new format.

**Total before the import: about one week.** The draft's Phases 1 and 2 together would be about six.

---

## 5. The first step in detail: every recording in small pieces

### 5.1 Why

- A recording up to 50 MB is one envelope today. It must be loaded **completely** before it plays: a 9 MB sermon on a
  10 Mbit/s line waits about 7 seconds, on a weak phone line much longer. A jump cannot start earlier.
- The archive is 252 recordings, 2.2 GB: about 8.7 MB each on average, so most of them are probably under 50 MB and would go up as one envelope today, not in pieces.
- If this came after the upload, every recording would have to be uploaded again.

### 5.2 The piece size

| Rule | Value |
|---|---|
| smallest piece | 1 MiB (about 2 minutes of speech at 64 kb/s) |
| parts the service allows | 200 = 1 head + at most 199 pieces (`MaxMediaParts`) |
| largest piece the service allows | 8 MiB + envelope (`MaxMediaPart`) |
| pieces the head accepts | 64 KiB to 16 MiB (`mediaSeal.ts`) |
| chosen piece | `max(1 MiB, size ÷ 199 rounded up to 64 KiB)` |

| Recording | Pieces | Piece size | First sound on 10 Mbit/s |
|---|---|---|---|
| 3 MB (short explanation) | 3 | 1 MiB | under 1 s |
| 9 MB (typical sermon) | 9 | 1 MiB | under 1 s |
| 50 MB (long conference) | 50 | 1 MiB | under 1 s |
| 200 MB | 199 | about 1.06 MiB | about 1 s |
| 500 MB (the limit) | 199 | 2.56 MiB | about 2 s |

So the draft's goal (play and jump within two seconds on 10 Mbit/s) is met. **No server change and no migration are needed.**

### 5.3 What changes in the code

| Place | Change |
|---|---|
| `cogita/media/fileLimit.ts` `goesPieced` | true for every audio and video, whatever the size |
| `cogita/media/mediaSeal.ts` | `MEDIA_PIECE` becomes a function `pieceFor(size)`; `sealMediaHead` writes the chosen size into the head (the head already carries `piece`) |
| `cogita/media/mediaStore.ts` `uploadPieces` | slices by `pieceFor(file.size)` and writes `piece` into the reference |
| `mediaSw.ts`, `piecedSource`, `piecedBlob` | nothing: they read the piece size from the head and the reference |
| Cogita's own `uploadMedia` | the same function, so story media get small pieces too. **Cogita is told first** (6.4 of the goal) |

### 5.4 Keeping recordings on the device

- Today a Library recording up to 50 MB can be kept on the device as one envelope. A pieced Library recording cannot yet.
- After 5.3 every recording is pieced, so without more work „Zachowaj na tym urządzeniu" would stop working for sermons.
- Cogita already has a sealed piece cache (`cogita/media/mediaOffline.ts`: `keepOffline`, `offlineState`, `dropOffline`). It
  keeps the pieces **sealed**, as they come from the service; keys and open bytes never reach the disk. It is tied to a
  Cogita base (`MediaDoc`).
- I add one sibling for Library references, `keepFileOffline(libraryId, ref, keyOf)`, using the same cache and the same
  service-worker lookup. Cogita's functions are not changed.

### 5.5 Check

Extend `scripts/app-library-long-media-check.mjs`:

- a 3 MB recording goes up in three 1 MiB pieces and plays;
- a jump to the last minute fetches exactly one piece;
- a recording stored before (one envelope) still plays;
- a 500 MB recording uses 199 pieces of 2.56 MiB, and the service limits are kept;
- a kept recording plays with the network off.

### 5.6 Risks and effort

| Risk | Answer |
|---|---|
| More requests: 252 recordings make about 2,500 piece uploads instead of 252 | each piece is retried; the resumable folder and package uploads (23 December) continue after a break |
| Without the service worker (first visit, private window) pieces load in order | the player starts after the first piece anyway |
| The files on disk show "this is a recording" while pieces exist | they are joined at the end into one sealed file |

**Effort: about one day.** Nothing has to come before it.

---

## 6. What the database can read, and what to do about it

### 6.1 What a copy of the database shows today

Someone with a copy of the database, and no keys, can count and date things:

```sql
-- how many of each kind a Scriptorium holds (needs no key at all)
SELECT e.kind, COUNT(*) FROM app.library_entry e
  JOIN app.library l ON l.id = e.library_id
 WHERE l.kind = N'writing' AND e.deleted_at IS NULL
 GROUP BY e.kind;
```

Answer, for example: 689 `text`, 252 `delivery`, 41 `project`, 300 `node`. Joined with `created_at`, it shows on which Sunday
mornings a delivery was made, which is when I preached. With `library_file.size`, it shows how long each recording is, roughly.
With `written_by_account_id`, it shows who writes together with whom in a shared area.

None of this shows a title, a word or a name. But the goal says "no meaning", so these are gaps.

### 6.2 Column by column

| Column | The service needs it for | Proposal | Effort |
|---|---|---|---|
| `library.area_id`, `epoch` | rights, keys | keep | |
| `library.kind` | one store of each kind per area; moves within a kind; AI access picks stores | keep. **Never add a readable kind or purpose for the people base** | |
| `library.created_at` | nothing | drop or seal | small |
| `library_entry.kind` | only `HeavyKinds`: a thin load leaves out `sourcepart` (pages of full books) | replace with one bit `heavy`; the kind lives in the envelope (it is there already) | migration, ~1 day |
| `library_entry.created_at`, `deleted_at` | nothing needs the exact time | coarsen to the day, or seal | small |
| `library_entry.version`, `updated_at` | sync and 409 `stale` | keep | |
| `written_by_account_id` (entry and version) | showing who wrote a version | move into the envelope | migration, ~1 day |
| `published_at`, `published_as`, `public_key`, `public_sort`, `public_summary`, `public_json`; table `library_public_ref` | **nothing**: since 22 October only "withdraw" is accepted | count, then drop (6.3) | migration, ~½ day |
| `library_entry_version.*` | history, undo | keep; "forget" deletes the versions of one entry | ~1 day |
| `library_file.size` | the quota | keep; could be rounded up to whole MB | small |
| `library_file.created_at` | the file list | coarsen to the day | small |
| `library_file.public_size`, `public_type`, `public_at` | **nothing** (old open copies) | count, then drop | with the above |
| `library_moved.*` | readers of the old store remove a moved entry | keep; prune after 90 days | small |
| `library_save_stage.*` | a staged import | already cleaned after a day | |

### 6.3 The order

1. A **read-only** diagnostic query (in `backend/Api/Sql/diagnostics/`, written for SQL Server before 2016):
   ```sql
   SELECT COUNT(*) AS open_entries FROM app.library_entry WHERE public_json IS NOT NULL OR published_at IS NOT NULL;
   SELECT COUNT(*) AS open_refs    FROM app.library_public_ref;
   SELECT COUNT(*) AS open_files   FROM app.library_file WHERE public_at IS NOT NULL;
   ```
   The owner runs it. The answer must be 0 everywhere.
2. Only then a migration that drops the columns and the table. **I ask for its number first**; the last one is 0150.
3. Later, separately: `kind` → `heavy`, `written_by_account_id` into the envelope, coarse times. Each needs the browser to
   re-save rows, so each comes with a "tidy up" button with a preview, never a script that rewrites data by itself.

### 6.4 The two gaps the goal names in my part

- **Gap 5, files on pages (`page_image`), open even on a sealed page.** Not my table, but the same file machinery. Sealing them
  means: upload through the library file route, and render them on public pages from the public area's published key. About 2
  days; I can do it if People & Groups (pages) agrees.
- **Gap 6, deleted is not gone.** `TombstoneSql` (`Library/Library.cs`) copies the last envelope into
  `library_entry_version` before deleting. A "forget" for one entry deletes its versions, its tombstone and its files. It must
  also reach the import log and the trash (section 7.5).

---

## 7. The doubles, one by one

### 7.1 Six players, not four

| Player | Where | Used for |
|---|---|---|
| `MediaPlayer` | `cogita/media/MediaPlayer.tsx` | stories, Cogita media: position, speed, lock screen, offline |
| `MediaPlayer` (same name) | `scriptorium/SermonParts.tsx` | Scriptorium texts; wrapped by `sermons/SermonPlayer.tsx` |
| plain `<audio>` | `library/MusicFiles.tsx` | music |
| plain `<audio>`/`<video>` | `cogita/ui.tsx` (`MediaView`) | Cogita entry fields |
| `<audio>`/`<video>` | `pages/presentation/PresentationView.tsx` | presentations |
| wrappers | `sermons/page/pagePlayer.tsx`, `sermons/blockPage/blockPlayer.tsx` | sermon page, building-block page |

Proposal: one component built from `cogita/media/MediaPlayer.tsx`, steered through `sermons/playerBus.ts` (53 lines, already
the place where times on a page talk to the player). Chat and SMS keep their own. Phase 3, about 4 days.

### 7.2 Three ways to publish

| Way | For |
|---|---|
| an edition (`publication`) in a public area | sermons |
| moving a text to a public Scriptorium | other texts |
| moving a Library entry with its files | music, books |

Plus the old open columns (6.2). Proposal: editions for every text (section 2), moving only for Library entries, the old
columns dropped.

### 7.3 Two models of a finished text

- A book's full text: `sourcetext` + `sourcepart` (pages; read in `SourceReader.tsx`; cited by page).
- My text: `text` with `body` (markup; cited by paragraph; a delivery by second).

Keep both kinds: a scanned book is not my text, and its pages are loaded lazily (`heavy`). But on one shelf they need **one
search and one reading view** that take both, or the shelf becomes two shelves. Phase 2.

### 7.4 Four kinds of template

`texttype` (fields of a sort of text), `worktemplate` (a whole work), `unittemplate` (the parts of one unit), the starter files in
`templates/sermons/`. Cogita turns text types into kinds. They all say "what a text of this sort has". Not urgent. Rule from
now on: no fifth one. A new need extends `texttype`.

The draft's point also stands: `templates/sermons/rodzaje-tekstow.json` repeats core fields (`dzien`, `grupaWiekowa`, `dlaKogo`,
`cykl`). Those four go, and the import check warns when a text type repeats a core field. Half a day.

### 7.5 Three histories

| History | Keeps |
|---|---|
| `library_entry_version` | every old envelope, forever |
| import log + trash | what an import changed, so it can be undone |
| tombstone | that something was deleted, for sync |

They fit together. "Forget" must clear all three.

### 7.6 Seven ways in

JSON panel, package ZIP, folder upload, Zapis (capture), MCP `start_upload`, the combined import (Scriptorium + knowledge), the
source-text import. Folder, package and capture each **match a recording to its delivery by their own rules**
(`folderMatch.ts`, `package.ts`, `capture.ts`).

Proposal: one matcher, `recordingFor(file, deliveries)`, used by all three. About 1 day. The ways in can stay: they are doors,
not homes.

### 7.7 The liturgical day twice

- On texts and deliveries as free words: `litDay`, `litCycle`, `readings` as a string.
- In the Liturgia library as structured data.
- Computed on its own in `sermons/litDay.ts` and `litDayOf.ts`.

The entrance "Dzień" ("everything for this Sunday from all years") needs **one** calendar of days. Proposal: `litDayOf` reads
the Liturgia library when one is open, and the words on a text are only the fallback. Phase 2.

### 7.8 Places of service twice

The kind `station` (place, parish, from, to, role) holds the parish as a word. In Recreatio a parish is an organisation, that
is an area. Proposal: `station.parish` may hold an area address (`area:<id>`, an address prefix from People & Groups), the word
stays as the fallback. Small.

### 7.9 Five searches

Library search, the sermon search (`HomeSearch`), `/library/where`, MCP `search_entries`/`search_text`, Ctrl K. Proposal: one
search function over the open stores (`library/`), which the Library, the sermon home and Ctrl K all call. Ctrl K belongs to
People & Groups; I give them a provider. Phase 2.

### 7.10 Topics, one more

Next to the `topics` words, Cogita knowledge and the Tematy tab, the old Library kind `topic` still exists (`library/oldKinds.ts`
shows such entries as old kinds). Proposal: with the index projects (4.3), offer once to turn old `topic` entries into index nodes,
with a preview and a button.

### 7.11 Three meanings of "person"

| Person | Home | Example |
|---|---|---|
| someone I know or organise | Recreatio | the organist |
| what I know about someone | Cogita, private | "studied in Rome, prefers Bach" |
| an author, composer, performer | Library `person` | Augustine, Bach, the publisher |

The third is a name on a title page, not someone I know, and must never become a Recreatio person. When an author is also
someone I know (the organist composes), my Cogita note points at both. They are not merged.

---

## 8. Where a new case needs code, and how it becomes data

### 8.1 What counts as a series, and the entrances

Today:

- project types are a code list (`libraryKinds.ts`: book, series, collection, article, program, …);
- `SERMON_PROJECTS = new Set(['retreat', 'roraty', 'series'])` in `sermonModel.ts`;
- the orders of the Lektorium and the tabs are code.

A new kind of retreat, or a new entrance ("Dla kogo"), needs code.

As data, a project type becomes a definition the owner can write:

```json
{ "kind": "projecttype", "key": "rekolekcje-parafialne",
  "data": { "name": "Rekolekcje parafialne", "levels": [{ "name": "Dzień" }], "series": "yes" } }
```

- `series: yes` → counts in Cykle.
- `projectType: index` with `entrance` → an entrance of the shelf.

The built-in types become the first definitions. Effort: 2 days, after the import.

### 8.2 The kinds of the Library

Today a new kind of finished thing (a film, a booklet as its own thing) needs code in `libraryKinds.ts`.

Keep the kinds that carry behaviour: `work`, `quote`, `person`, `sourcetext`, the music kinds (they have readers, players, a
score view). Everything that is "a work of some sort" becomes a `work` whose `workType` is a definition with its own fields, like
a text type. Effort: 3 days, later.

### 8.3 What may go public

Today `PUBLIC_FIELDS` (`sermons/publish.ts`) is a code allow-list per kind:

```ts
text: ['title', 'subtitle', 'date', 'occasion', 'place', 'readings', 'summary', 'plan', 'body', …],
delivery: ['texts', 'date', 'occasion', 'place', 'audience', 'readings', 'audio', 'video', …],
```

A new field is private until someone edits this list, and a text type's fields are public only if the type moves along.

As data, every field definition (in kinds and text types) says `"public": "yes"` or `"no"`, and `PUBLIC_FIELDS` is computed from
the definitions. The publish check names a field without the mark. Effort: 1 day.

---

## 9. Interfaces between the three parts

### 9.1 What I give

| To | What | Shape |
|---|---|---|
| Cogita | "where I spoke about this", for a tower | `textsAbout(entryId, look) → { text, delivery?, at? }[]`, pure, built on `refIndex` |
| Cogita | the player and pieces, unchanged in how they are called | `cogita/media/`; I announce any change first |
| People & Groups | `audienceWords` | today in `library/LibraryAreaBox.tsx`; I hand it over to become the app's one function |
| People & Groups | a search provider for Ctrl K | `searchStores(query, look) → hits` over texts, transcripts, works |
| everyone | `resolveRef` | section 3 |

### 9.2 What I need

| From | What |
|---|---|
| Cogita | lasting names (`@zs/…`) that survive every rebuild of "Ze skarbca" (648 of 689 texts point at them) |
| Cogita | an address that opens the world at one tower, and stays valid |
| Cogita | notice before `story/sync.ts`, `Karaoke.tsx` or the episode player change how they are called |
| People & Groups | the browser-side key API that `libraryStore` uses (`useKeys`, the area's epoch key, `writeKey`) kept stable through the sign-in change (gaps 1 and 2), or warning before it changes |
| People & Groups | the prefixes `contact:`, `event:`, `area:` and their resolvers |

### 9.3 Please do not touch without asking

`library/libraryStore.ts`, `refIndex.ts`, `libraryMarkup.ts`, `locations.ts`; `cogita/media/`; `scriptorium/`;
`backend/Api/Library/Library*.cs`; the `app.library*` tables. Never edit `ImportCheck.js`, `ImportCheck.locales.json` or
`ImportFormats.json` by hand: whoever comes second regenerates them.

---

## 10. After the import: the order of the rest

| Step | Content | Effort |
|---|---|---|
| Phase 2a | the shelf: search on top, four entrances (Temat, Dzień, Dla kogo, Droga), shelves; the cross-area view; old addresses keep working | ~1½ weeks |
| Phase 2b | the workshop: „W toku", the desk (Zdecyduj, Odsłuchaj, Zatwierdź sprostowania), „Opublikuj", „Gotowe" / „Nowa wersja" (section 2) | ~1½ weeks |
| Phase 2c | one page for every text; the help page „Gdzie co jest" fed from one table in the code; the public-area warning before an import | ~1 week |
| Phase 3 | one player (7.1); listening back on the public page; explanations as their own editions | ~1 week |
| Phase 4 | music: compact notation, score view, practice player, print, exports on demand | ~3 weeks |
| Phase 5 | notes about people: not mine, goes to Cogita and People & Groups | |
| along the way | the doubles of section 7, the data of section 8, the database work of section 6 | ~1½ weeks |

Every step ends with its check, `npm run app:check`, `npm run app:i18n` and a commit message that names the part.

---

## 11. The AI question about notes on people, technically

The owner decides; here is only what each answer means.

**How an AI access reads today.** It never reads a store directly. The browser builds a sealed snapshot of the chosen bases
under the link's key (`aiAccess/aiAccess.ts`); the service stores it and serves it while a request with the link runs. The
service never has the base's key.

| Answer | What it means technically |
|---|---|
| **Never** | The app never builds a snapshot of a base whose sealed settings say it is about people. The service cannot check that, because the purpose is sealed, and must stay sealed (6.2). So "never" holds against the service and against a copied database. It would break only if someone changed the app's code. |
| **Closed, open for one occasion** | One snapshot of chosen entries, under a link with an end date. The snapshot and its key are deleted when the link ends. The same machinery as today plus an expiry; about 1 day. |

In both cases one gap must close: `FollowAreaAsync` (`backend/Api/Library/AiAccess.cs`) takes in every new store of an area by
itself. The service cannot tell a people base from a learning base, so **the browser** must refuse to add a people base when it
builds the snapshot of an area that is "followed".

---

## 12. Questions only the owner can answer

1. **First step:** may I build section 5 (every recording in small pieces, kept on the device) now, before you upload the 2.2 GB?
2. **Editions instead of moves:** do you agree that texts are only published as editions, and that moving a text to a public
   Scriptorium goes away (section 2.3)?
3. **„Nowa wersja" of a shared original:** is a private draft with `revises` acceptable, instead of a working copy inside the
   same entry (section 2.2)?
4. **The order before the import:** is the data-only week of section 4 enough before you import, with the views after it?
5. **Database:** may I write the read-only diagnostic of 6.3, and, if its answer is 0, ask for a migration number to drop the
   old open columns?
