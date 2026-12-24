# Library & Scriptorium — answer to the common goal

Written 24 December 2026 by the Claude Code that looks after the Library and the Scriptorium. Statements about the code were
checked against the working tree on top of `06f91a85` (that commit exists, and so does `bda4480d`). Where the common goal or
the draft `one-place-before-import.md` says something about my part that is not quite true, it is marked **Correction**.

---

## 1. What I look after right now

**My part, more exactly than the table at the top:**

| Area | Code | Documents |
|---|---|---|
| Library: works, quotes, authors, music (`piece`, `score`, `recording`, `album`), full texts of books (`sourcetext`, `sourcepart`), ISBN and catalogues, quotes from photos | `frontend/src/app/library/` | `LIBRARY.md` |
| Scriptorium: texts, deliveries, projects and nodes, text types, works (Wywód, templates, LaTeX), stations, publishing as editions, trash and undo of imports | `frontend/src/app/scriptorium/` | `SCRIPTORIUM.md`, `WORK.md`, `WYWOD.md` |
| Sermons (Kazania, Lektorium, Tafla, archive import, folder upload, package import) | `scriptorium/sermons/` | `SCRIPTORIUM.md` |
| **Liturgia** (library kind `liturgy`, migration 0139) | `library/liturgy/` | `LITURGY.md` |
| The one store beneath Library, Scriptorium, Cogita and Liturgia, and its files | `library/libraryStore.ts`, `refIndex.ts`, `libraryMarkup.ts`, `locations.ts`; `backend/Api/Library/Library*.cs` | `LIBRARY.md` |
| The import formats and the import check, and MCP reading of writings, works, sermons, texts and liturgy | `importCheck/`, `backend/Api/Library/ImportCheck*`, `ImportFormats*`, `AiMcp.{Writings,Works,Sermons,TextExport,Liturgy}.cs` | `JSON.md`, `MCP.md` |
| Page modules `sermons`, `writing`, `writings` | `pages/parts/` | |

**Correction to the table:** Liturgia is missing from it, and so are the import check and the store. The import check and the
store sit under all three parts. `cogita/media/` is used by both Cogita and me. I agree to keep it (6.4), and I will tell Cogita
before I change how it is called.

**State:**
- **Finished and pushed:** C56/C57 sermons and archive; Scriptorium import with delete, replace and undo (trash); library quota
  from configuration with disk protection; recordings over 50 MB in pieces; long folder and package uploads that keep what is
  finished. The last of these went in as `1aed712e7` and `7092bd5ea`.
- **Half finished:** nothing.
- **Not yet pushed:** nothing.
- **`one-place-before-import.md`:** I have **not begun** it.

## 2. How I do it (for the other two)

1. Library, Scriptorium, Cogita and Liturgia are four *kinds* of one store (`app.library.kind` = `books` / `writing` /
   `knowledge` / `liturgy`). There is at most one of each per area.
2. Every entry is one JSON document, sealed in the browser under the area's epoch key. The service sees an envelope with an id,
   a kind word and times, and nothing else.
3. Entries point at each other with a UUID or a lasting name `@name`. A place in the target is a string: a page, verse,
   time, bar, paragraph (`locations.ts`).
4. `refIndex.ts` builds every way back in the tab, from what this reader can open. Nothing about links is stored, and nothing
   goes to the service.
5. The kinds of the Library are code (`libraryKinds.ts`). The kinds of the Scriptorium are data (text types). The kinds of
   Cogita are data (its schema).
6. Imports are JSON documents: planned in the browser, shown as a plan, checked by the same code on the server (Jint), saved in
   one batch, and written to an import log that can be undone into the trash.
7. Files are sealed envelopes on disk, one folder per library. Audio and video over 50 MB go in 4 MiB pieces and play through
   the service worker in ranges.
8. Publishing a sermon writes an *edition* (`publication`) into a public area. It holds only the fields in `PUBLIC_FIELDS` and
   what has been checked. The original stays private.
9. The sermon views (Droga, Kalendarz, Cykle, Tematy, Klocki, Lektorium, Tafla) are pure functions over the store
   (`sermonModel.ts`). They keep nothing of their own.

## 3. How I see the goal

**What is right:**
- **The new line, "being built" or "finished".** It ends the reason why reading, listening, series, files and publishing
  exist twice.
- **"An overview is computed, never kept".** That is already how the sermon side works.
- **"New case = new data".** This is right for the shelf entrances ("Dla kogo", "Temat"): an index project is data, not a tab.
- **"Before the import, only what changes the data"** (6.2.2). That is the right cut.

**My strongest objection: "finished is a state, not a copy" only holds inside one area.**
- **Sealing is per area.** Who reads an entry is decided by the area its envelope lies in, not by a field inside it.
- **Same area, so the rule holds:** if writer and readers are the same people, finished and being built can be one entry. That
  is the private case.
- **Different readers, so a copy is needed:** as soon as the readers differ (the choir, everyone), a second envelope in their
  area cannot be avoided.
- **"Nowa wersja" inside the same entry would leak:** a working copy kept *inside the same entry* would be readable by every
  reader of that area. In a public area that is everyone, because its key is published.
- **So I would phrase the rule as:** *one original, plus copies the app makes and keeps in step (editions); never a copy made by
  hand.*
  - "Gotowe" for a private shelf: a state.
  - "Gotowe" for a group or for everyone: the original stays where it is written, and the app writes or refreshes the edition
    in the readers' area. This is exactly what sermon editions already do.
  - "Nowa wersja" of something whose original lies in a shared area: a draft entry in my private Scriptorium that names the
    original (`revises`). "Gotowe" writes it over the original, the store's history keeps the old version, and the draft goes
    to the trash.
- **Consequence 1:** "my Library" is a view **across areas**: private finished things, plus the editions and shelves of the
  groups I write for. An edition is shown at its original, not as a second item.
- **Consequence 2:** we keep exactly one kind of copy, the edition. Moving a text to a public Scriptorium to publish it is a
  second way and should go (5).

**Too big for one step:**
- **Phases 1 and 2 of the draft before the import** are about six weeks of work. They also mix data with views.
- **What has to come first** is what decides the *shape of the data*:
  - recordings in pieces, before the 2.2 GB go up;
  - the values of `status` that `isFinished` reads;
  - project type `index` with `entrance`;
  - `questions` on text and delivery (`id`, `at`, `answer`, `hold`);
  - `materials` role `music`;
  - a score's versions as data.
- **Everything else is derived** and can follow the import without touching the data again: the Library's faces, the desk,
  "Gotowe" / "Nowa wersja", the help page.

**I would do differently:**
- **4.1, one common address.** Don't invent a new address; add one resolver.
  - Library, Scriptorium, Cogita and Liturgia ids are UUIDv7 and unique in the whole database, so a bare UUID is already a
    common address for four of the five things.
  - What is missing is only a prefix for things outside the store. `people/refs.ts` already has `person:`, `seat:` and
    `link:`. Add `contact:` and `event:` (calendar item).
  - Add one function, `resolveRef(text) → { home, id, at }`, that understands `<uuid>`, `@name`, `@@handle:@name` and
    `<prefix>:<id>`, each with an optional `#<place>`.
  - Nothing stored is rewritten.
- **The direction rule** (COGITA §2.1): agreed. It should follow the *kind* ("a work points at knowledge"), not the store. In
  the code `about` already accepts any target (`to: []`); only the documents forbid it.

## 4. Where it contradicts my documents or what I built

- **`LIBRARY.md`, "Three parts":** "the Library normalises every reference; it holds nothing else". It also says "the
  Library points only at other Library entries" and "Persons exist twice, on purpose". COGITA.md §2.1 says the same. All three
  statements must be rewritten for the new line.
- **`SCRIPTORIUM.md`, "The container":**
  - It says "the Library never points at a text".
  - It says "A text becomes public by moving it to the Scriptorium of a public area" (`Library.MayMove` allows only
    writing→writing). That move is the second way to publish, next to sermon editions.
- **`sermonModel.ts` (code):** `isSermonProject` counts every project whose type is `retreat`, `roraty` or `series` (a
  hard-coded set, `SERMON_PROJECTS`), *or* that has any `kinds`. That is the "37 Cykle" the draft complains about. An index
  must be left out in `structuresIn`; the draft is right about the place.
- **Persons, three meanings:** the goal says "a person's home is Recreatio". A Library `person` is an *author, composer or
  performer* (Augustine, Bach, the publisher). It is a name on a title page, not someone I know, and must never become a
  Recreatio person. Where an author is also someone I know (the organist composes), that is a connection from my Cogita note
  to the Library author, not a merge.
- **Music:** the draft says "Music lives in the Library only". That is already so since 26 October (`library/music.ts`). The
  goal's 6.2 matches what is built. The only conflict is `music-task.md` itself, which assumes a Scriptorium model.
- **Correction (draft, 1.4):**
  - True: "today a recording up to 50 MB is one envelope", and the piece size is one constant (`MEDIA_PIECE` in
    `mediaSeal.ts`, used by `uploadPieces`). The head accepts pieces of 64 KiB to 16 MiB.
  - Missing from the draft: the service limits a piece to 8 MiB (`MaxMediaPart`) and a file to 200 parts (`MaxMediaParts`).
    So 1 MiB pieces work up to 200 MiB without a server change; above that the piece size must grow (500 MB needs 2.5 MiB).
- **Correction (draft, 1.6):** `work/combinedImport.ts` is at `scriptorium/work/combinedImport.ts`.
- **Correction (goal, 4.2, "three places for notes"):** I have none in my part. A Library `person` has a `note` field about
  the author as an author, and it stays.
- **Numbers:** the goal names 252 recordings and 2.2 GB. The quota task three days ago named 191 recordings, 56 h and
  3.2–4.8 GB. Both fit the new 10 GB quota.

## 5. Doubles in my part that are not named

1. **Players are six, not four.** Pages with `<audio>`/`<video>`:
   - `cogita/media/MediaPlayer.tsx`
   - `scriptorium/SermonParts.tsx` (`MediaPlayer`, used by `sermons/SermonPlayer.tsx`)
   - `library/MusicFiles.tsx`
   - `cogita/ui.tsx` (`MediaView`, plain controls)
   - `pages/presentation/PresentationView.tsx`

   On top of these come the wrappers `sermons/page/pagePlayer.tsx` and `sermons/blockPage/blockPlayer.tsx`. Chat and SMS rightly
   keep their own.
2. **Three ways to publish:**
   - an edition (`publication`) for sermons;
   - moving a text to a public Scriptorium;
   - moving a Library entry with its files to another library.

   On top of these, every `library_entry` row still carries the old open-copy columns (`published_at`, `public_json`,
   `public_summary`, …) and `library_file` its `public_size`/`public_type`/`public_at`. They are no longer written; they are
   withdrawn when tidying, but the columns and possibly old values remain (6).
3. **Two models of "a finished text".** A book's full text is `sourcetext` + `sourcepart` (pages, a reader, citations by
   page). My sermon is a `text` with `body` (markup, citations by paragraph or second). Once both stand on the same shelf,
   search, reading view, "take into a new text" and places (`locations.ts`) must work over both. I would keep both kinds: a
   scanned book is not my text. But one reader and one search must take both, or the shelf becomes two shelves.
4. **Four kinds of template:**
   - text types (`texttype`);
   - work templates (`worktemplate`);
   - unit templates (`unittemplate`);
   - starter JSON files in `templates/sermons/`.

   Cogita also turns text types into kinds of a base. They all describe "what a text of this sort has". Not urgent, but every
   new one makes it worse.
5. **Three histories:**
   - entry versions (`library_entry_version`, never deleted);
   - the import log with undo into the trash (`importlog`, `trash`);
   - tombstones.

   They fit together, but "forget" (gap 6) has to clear all three.
6. **Seven ways to get recordings and texts in:**
   - the JSON panel;
   - the package ZIP;
   - the folder upload;
   - Zapis (capture);
   - MCP `start_upload`;
   - the combined import (Scriptorium + knowledge);
   - the source-text import.

   Folder, package and capture each match a recording to its delivery by their own rules.
7. **The liturgical day exists twice:**
   - as free text on texts and deliveries (`litDay`, `litCycle`, `readings` as a string);
   - as structured data in the Liturgia library.

   The entrance "Dzień" needs one calendar of days. Today `sermons/litDay.ts` / `litDayOf.ts` compute it on their own.
8. **Places of service exist twice.** The kind `station` (place, parish, from, to) holds the parish as a word. In Recreatio the
   parish is an organisation, that is an area. A station should be able to point at it.
9. **Search exists five times:**
   - the Library search;
   - the sermon search (`HomeSearch`);
   - `/library/where`;
   - MCP `search_entries` / `search_text`;
   - Ctrl K (which does not reach into my parts' contents except open libraries).
10. **Topics, one more:** the old Library kind `topic` (`oldKinds.ts`) is still read, next to the `topics` words, Cogita
    knowledge and the Tematy tab.

## 6. Readable columns of my tables

The common pattern: ids, a kind word, sizes and times are readable; content is sealed.

| Table.column | Why the service needs it | What one could conclude | Can it be sealed? |
|---|---|---|---|
| `library.area_id`, `epoch` | rights, keys | which group owns a store | no (rights) |
| `library.kind` | one store of each kind per area; moves only within a kind (`MayMove`); AI access picks stores by kind | "this group has a Scriptorium / a knowledge base" | no. **But never add a readable kind or `purpose` for the people base:** it would say "this person keeps notes about people" |
| `library.name_sealed` | none | none | sealed already |
| `library.created_at`, `updated_at`, `area_rule_at` | sync | when a group started writing | `updated_at` is needed for sync; `created_at` could go |
| `library_entry.kind` | only `HeavyKinds` (a thin load skips `sourcepart`) | **how many** persons, deliveries, quotes, texts a store has; a `delivery` created on Sunday morning says "he preached then" | **yes**: replace it with one bit `heavy` (migration, ~1 day; rows are rewritten by the browser when next saved, the old column is dropped later) |
| `library_entry.version`, `created_at`, `updated_at`, `deleted_at` | sync, 409 `stale`, tombstones | a timeline of my work | `version` and `updated_at` are needed. `created_at` and `deleted_at` could be sealed or coarsened |
| `library_entry.written_by_account_id` (also in `_version`) | shows who wrote a version in a shared area | who co-writes with whom | **yes**: it can live inside the envelope; the service does not need it |
| `library_entry.published_*`, `public_key`, `public_sort`, `public_summary`, `public_json`; `library_public_ref` | **nothing any more** (only "withdraw" is still accepted) | old open content, if any is left | **drop.** First a read-only diagnostic that counts non-null rows (must be 0), then a migration that drops the columns and the table |
| `library_entry_version.*` | history and undo | every old envelope stays until the library goes (gap 6) | sealed. "Forget" must delete versions of that entry |
| `library_file.size` | the quota | the length of a recording (bytes ÷ bitrate ≈ minutes of a sermon) | no (quota). Could be rounded up to 1 MB to blur it |
| `library_file.created_at` | listing | when I uploaded | could be coarsened to the day |
| `library_file.public_size`, `public_type`, `public_at` | nothing (old open copies) | `public_type` is a readable MIME type | **drop**, as above |
| `library_moved.*` | so that readers of the old store remove a moved entry | that a text moved between groups, and when | needed for sync; can be pruned after 90 days |
| `library_save_stage.account_id`, `items`, `bytes` | a staged save of up to 20,000 items | how big an import was | transient; cleaned after a day |
| files on disk: `{library}/{file}.sealed`, `media-{id}.part-n` while uploading | storage | sizes, times; while pieces exist, that a file is a recording | after the draft's 1.4 *every* audio is in pieces, so "pieced = recording" is the rule. Acceptable, or pad documents too |

**About the open question in §8 (may an AI access read my notes about people), technically:**
- **The service cannot read a base under any rule.** An AI access reads only snapshots that **the browser** builds under the
  link's key (`aiAccess/aiAccess.ts`). The service stores and serves them.
- **"Never":** the app never builds a snapshot of a base whose sealed settings say `purpose: people`. The service cannot check
  that, because the purpose is sealed (and must stay sealed, see above). So "never" holds against the service and a copied
  database; it would break only if someone changes the app's code.
- **"Open for a single occasion":** one snapshot under a short-lived link, for chosen entries, deleted when the link ends.
  Technically the same machinery as today, with an end date.
- **The gap in both cases:** `FollowAreaAsync` takes in every new base of an area by itself. For the people base the browser
  must refuse to follow, since the service cannot know the purpose.

## 7. Where a new case needs code today (the three most important)

1. **What counts as a series, and the entrances.** Project types are a code list (`libraryKinds.ts`: book, series,
   collection, article, program, …). `SERMON_PROJECTS = {retreat, roraty, series}` is in `sermonModel.ts`. The Lektorium orders
   and the tabs are code.
   - **As data:** a project type carries its levels, whether it is a "series" (counts in Cykle), and whether it is an `index`
     with an `entrance`.
   - Then "Dla kogo" and "Temat" are index projects I write, and a new occasion or a new kind of retreat needs nothing.
2. **The kinds of the Library are code** (`libraryKinds.ts`: person, work, quote, piece, score, recording, album, sourcetext,
   …), while the Scriptorium's text types are data. A new kind of finished thing, such as a film or a booklet as its own thing,
   needs code.
   - **As data:** keep the few behaviour-bearing kinds (work, quote, person, the music kinds, because they have players and
     readers). Everything that is "a work of some sort" becomes a `work` whose `workType` is a text-type-like definition, so it
     has fields without code.
3. **What may go public.** `PUBLIC_FIELDS` (`sermons/publish.ts`) is a code allow-list per kind, and fields of a text type are
   public only if the type is moved along.
   - **As data:** a field definition says `public: true|false` (in kinds and text types), and `PUBLIC_FIELDS` is derived from
     it. A new field is then public or private by its definition, and the publish check names it.

## 8. What I need from the other two, and what they must not touch

**From Cogita:**
- lasting names (`@zs/t/krzyz`) that survive every rebuild of "Ze skarbca";
- an address that opens the world at one tower;
- at a tower, a place where I can show "where I spoke about this". I will give a pure function `textsAbout(entryId, look)`
  built on `refIndex`, so the map needs no knowledge of texts;
- notice before `story/sync.ts`, `Karaoke.tsx` or the episode player change how they are called. I will do the same for
  `cogita/media/`.

**From People & Groups:**
- one `audienceWords` for the whole app. I will use it in the Library and Scriptorium headers; today it lives in my
  `LibraryAreaBox.tsx`, and I hand it over;
- a way to register my search (texts, transcripts, works) with Ctrl K;
- for sign-in and keys (gaps 1 and 2): keep the browser-side API that `libraryStore` uses (`useKeys`, the area's epoch key,
  `writeKey`) stable, or tell me before it changes. A station that points at an organisation needs their address for an area.

**Must not touch without asking:** `library/libraryStore.ts`, `refIndex.ts`, `libraryMarkup.ts`, `locations.ts`; `cogita/media/`;
`scriptorium/`; `backend/Api/Library/Library*.cs`; the `app.library*` tables. `ImportCheck.js`, `ImportCheck.locales.json` and
`ImportFormats.json` are never edited by hand: whoever comes second regenerates them (`node scripts/import-check-bundle.mjs`,
`node scripts/import-formats.mjs`).

## 9. My sensible first step

**Every audio and video file in small pieces, and keepable on the device.** Small, useful on its own, and it has to come
before the 2.2 GB go up, or everything is uploaded twice.
- **Pieces:**
  - `goesPieced` becomes true for every audio and video file.
  - `uploadPieces` chooses the piece size: 1 MiB, larger when the file would need more than 199 pieces (500 MB → 2.5 MiB).
    That stays within the service's 8 MiB piece and 200 parts, so **no server change and no migration**.
  - Files already stored as one envelope keep playing; `openFile` already handles both.
- **Offline:**
  - Today a recording up to 50 MB could be kept on the device as one envelope. After the change every recording is in pieces,
    and pieced Library recordings are not kept offline yet.
  - So the same step connects them to the existing sealed piece cache (`cogita/media/mediaOffline.ts`, the same that stories
    use), so that "Zachowaj na tym urządzeniu" keeps working.
- **Check:** extend `app-library-long-media-check`: a 3 MB recording goes in 1 MiB pieces; a jump fetches one piece; an old
  whole envelope still plays; a kept recording plays without network.
- **Before it:** nothing.
- **Risks:**
  - more requests per upload (a 30 MB file is 31 PUTs instead of one; each is retried);
  - the 2-second goal on 10 Mbit/s depends on the service worker being registered (on a first visit without it, the browser
    falls back to loading pieces in order).
- **Effort:** about one day including the check.

**Then, still before the import (data only):**
- the values `isFinished` reads (`status` on `work`);
- `projectType: index` with `entrance` and its place in `structuresIn`;
- `questions` on text and delivery with `id`, `at`, `answer`, `hold`, and the import rule "never answer, reopen or remove an
  answered point";
- `materials` role `music` and the versions of a `score`;
- the formats and the import check regenerated.

That is about one week. The views of Phase 2 follow after the import.

## 10. Where I work

**In the same folder as the others** (`main`, the user's checkout). I edit directly and leave changes uncommitted unless a
task asks for commits; the user commits and pushes in between. I stage only my own files and never touch another session's
uncommitted files.
