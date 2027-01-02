# Orbis: architecture

How Orbis and the five parts of Cogita are built. The order is [ORBIS-ORDER.md](ORBIS-ORDER.md); why something is the way it is stands
in [DECISIONS.md](DECISIONS.md); what is done in [STATUS.md](STATUS.md). What was found out about today's code: [reading/](reading/).

## 1. Five parts

| Part | View id (stored, never renamed) | Collection kind | Address, old | Address, added |
|---|---|---|---|---|
| Bibliotheca | `library` | `books`, `liturgy` | `#/workspace/library/…` | `#/workspace/cogita/bibliotheca/…` |
| Lexicon | `knowledge` | `knowledge` | `#/workspace/knowledge/…` | `#/workspace/cogita/lexicon/…` |
| — Earlier worlds | `learn` | `knowledge` | `#/workspace/learn/…` | `#/workspace/cogita/lexicon/earlier/…` |
| Orbis | `orbis` (new) | `orbis` (new) | — | `#/workspace/cogita/orbis/…` |
| Scriptorium | `scriptorium` | `writing` | `#/workspace/scriptorium/…` | `#/workspace/cogita/scriptorium/…` |
| Cantorium | `cantorium` | `studio` | `#/workspace/cantorium/…` | `#/workspace/cogita/cantorium/…` |

`viewPath` keeps building the old form (QR codes, link aims, texts, older apps). The menu, crumbs and Ctrl K build the new one with
`partPath`.

## 2. Folders

```
frontend/src/app/orbis/
  core/            pure: the rules (types, ids, curves, correctness, covers, graph, knowing, wins, choose, tree)
  content/         pure: what is stored (content.ts), one tower/region read tolerant, names ↔ ids, slides that are told (says.ts), walking a story (story.ts)
  world/           pure: the stack of layers merged into what a learner sees (stack.ts), problems of a stack
  place/           pure: land for regions, places for towers
  import/          pure: formats (json tree), plan (document + present state → new state, changes, faults), export, transfer
  questions/       an Orbis question ↔ `Card` of the app, `answerKey` for the mistake tables
  store/           sealed entries and files, opening a stack, saving, the learner's answers and wins, copies on the device
  ui/              screens
```

`core`, `content`, `world`, `place`, `import` know no React, no browser and no store; the checks `scripts/app-orbis-*-check.mjs`
bundle them directly. `store` is the only folder that seals. Imports go downwards only: ui → store → import/world/place → content → core.

## 3. Storage

A collection of kind `orbis` (`app.library.kind`, 0167) is one **layer**. Types: `content/content.ts`.

- **Index = sealed entries** in the shared store, saved in one transaction with the version check of today (`entries/save`): one
  `orbis-world`, one `orbis-region` per region (also `over` a region of a lower layer), few `orbis-chunk`, few `orbis-import`.
- **Content = sealed files** (`library_file`): gzipped JSON, sealed exactly as every file of the store is today
  (`aad('library','file',id,'library_file',1)`), written once under a new id. Three sorts: **skeleton** of a chunk (up to 4,000
  towers), **pack** (up to 100 towers with slides, questions, bridges), **reach** (computed covers of a region).
- **A story** is one entry `orbis-story` (what the lists need: title, where it belongs, needs, introduces, minutes, its questions, its media) and one file with its steps.
  Its sounds and pictures are files of the same store, named in the entry and sealed like all others (`store/media.ts`); one with the same SHA-256 is not sent again. They are loaded when the
  story is opened, each just before its step. A program from before the stories does not know the entry kind: it learns as before and saves nothing (D118).
- **Saving:** plan → write new files → save the entries in one step → drop files nobody names any more. If the save is refused, the
  new files are dropped and nothing has changed. Files that the last three imports still need for taking them back stay.
- An unchanged file is recognised by the SHA-256 of its text in the index entry and is not written again.
- No new kind of seal, no new AAD. The service sees: entry kinds, sizes, times, file sizes. Which layer lies on which is written nowhere in
  the open, but the service can guess it: whoever opens a world asks for its layers one right after the other, from the top down.
- Every entry says inside its seal to which collection it belongs (`of`); one that names another, or none, is not taken (`otherLayer`).
- **An older state from the service** (a version, `state` or `next` below the copy on this device, the same version with other content, or the last
  save of the copy missing; that and the world entry are asked for by name at every opening): a fault of its own (`olderState`). Learning goes on
  with the newer copy if it is complete; nothing is saved or imported until somebody decides (`ui/OlderState.tsx`, D84). `store/older.ts` notices it
  and takes the service's state, `store/lost.ts` says what would be missing and writes the newer copy as documents. The numbers of the lost state stay
  with the copy (`floor`) and go into the next save; the world then says `restored` and `lost`, and other devices follow by themselves.
  Only 403, 404 and 410 count as "no access" (`store/faults.ts`, `isNo`); a copy then goes through `letGo` (`store/copy.ts`), which keeps the ones
  that know more than the service. `store/lost.ts` offers what only this device still has (`ui/OnlyHere.tsx`). Answers the service has lost go out
  again (`store/learner.ts`, `sendLost`). `stamp` is new with every save, so that two states with the same number are not mixed up (`store/kept.ts`).
- Old service or missing migration: the browser asks `GET /workspace/library/features`; without `orbis` in it Orbis says what is missing
  and offers nothing that would fail.

**Loading.** Always: entries and skeleton files of the stack. Per region: its reach file. On entering: its pack. Files are kept
sealed on the device (`core/keptFiles.ts`); their ids never change content, so a copy is never stale.

**Who may call what.** Not public and not there is the same answer (404) everywhere. "Its worlds": D91.

| Request | Account | Held link | Place (seat) | Nobody |
|---|---|---|---|---|
| `GET /library/{id}/open`, `…/file/{f}/sealed`, `GET /area/{id}/key` | public | public | public | public |
| `GET /workspace/libraries` | its groups; a pupil of a class: its worlds | its worlds | no | no |
| `GET /workspace/library/{id}/entries`, `POST …/entries/pick`, `GET …/file/{f}`, `…/files`, `…/entry/{e}/versions`, `…/version/{n}`, `POST /workspace/learn/library/{id}/report` | its groups; a pupil of a class: its worlds | its worlds | no | no |
| `POST /workspace/area/{id}/guest` (the key alone, for a role of a class) | who may let people in there | no | no | no |
| `GET /workspace/library/{id}/room` and everything that writes a layer | who writes in the group | no | no | no |
| `GET /seat/{token}/libraries`, `…/library/{id}`, `…/entries`, `…/entries/pick`, `…/file/{f}` | with the token | with the token | its worlds | no |
| `POST`, `GET /workspace/learn/batches`, `…/due` | own answers; new ones to what it opens, to public worlds, to the worlds of a linked place | no | no | no |
| `POST`, `GET /seat/{token}/learn/batches`, `…/due`, `…/report` | with the token | with the token | own answers; new ones to its worlds and public ones | no |

`Api.Tests/OrbisChecks.cs` asks these directly. For the content of a world the browser of a visit asks only the first row.

## 4. Layers

A layer names its one base in `orbis-world.base`; the base holds no trace of it. A world = the opened layer and all below it.
`world/stack.ts` merges from the bottom up: an upper layer adds towers, regions, and to towers below entrances, groups, questions,
covers, bridges and slides. It cannot change or remove anything below; there is no form for it.

- Ids carry their layer, so an addition can never collide with a later addition below.
- **Missing below:** what refers to a tower or group that is gone is left out in the merged world with everything attached to it, and
  listed for the author (`problems`). Nothing is deleted. After a mere change everything stays visible and is listed for checking.
- **Values after a change below** (`world/firm.ts`, `world/afresh.ts`). Heights and finished covers hold for one state of ALL layers beneath, which a
  layer notes when it computes (`base.on`). If one of them is another one now, the stored values of that layer are not used, nor those of layers
  above that have not looked themselves. Heights are then computed while merging. Covers are computed by whoever learns, region by
  region in the background, and only where such a layer has a say or something covers such a region; all others use the stored lists.
  Until it is done the session says so (`Session.computing`): no tower is shown lower, no moment is stored as a win. Kept values carry the
  states of all layers in their key. What is needed only for computing is let go of when it is done (`Afresh.forget`). The author ends this by looking through (`confirmBase`), which also works when only a layer in the
  middle is old: what is stored is then right over that layer as it stands.
- Height, reach and common covers may differ in an upper world (another entrance, another question): the `over` region keeps the
  different values. Places never differ.
- Before the author deletes or changes something, the browser looks through all Orbis layers the author can read (`uses` of their
  regions) and shows what builds on it.

## 5. The learner

- **Answers and wins are the truth**, everything else is computed. They go into `app.learn_batch` as today: sealed for the holder,
  kind `answers`, body `{ v: 1, kind: 'answers', orbis: 1, answers, wins }`. An answer lies under the library id of the layer the
  question comes from, a win under the id of the opened world. The area is always the learner's own; the owner of a base gets nothing.
- **What came along from an earlier world** (DECISIONS D85) is a record `carried` in the same batches (`store/carried.ts`): the starting state of groups
  and towers, no answers. `transfer/progress.ts` reads it from the earlier world with that world's own engine, `run/brought.ts` shows the trial, takes it
  along and back, `run/whoHere.ts` says who else learned with this browser and who learns where nobody is signed in, `core/knowing.ts` (`sow`) and `core/wins.ts` go on from it. `scripts/app-orbis-progress-check.mjs` compares both worlds over a year,
  `scripts/app-orbis-answers-go-check.mjs` where answers in the earlier worlds go.
- Without an account: a personal link or a place in a class learns as its own person, at the service. Nobody of these: a visit, only in the tab (D92,
  `store/place.ts`, `store/visitAlong.ts`, `ui/Visit.tsx`). A place linked with an account: `store/placeAlong.ts` (D94). What older versions kept on the device: unsealed, taken along after signing in, in batches that fit. Two tabs write in one transaction
  (`core/idb.ts`, `idbUpdate`), so none loses the answers of the other.
- Every answer and every win goes to the device at once, a small write of its own (`store/journal.ts`); sending stays bundled. What a crash
  left there is taken up on the next opening.
- **How far apart repetitions lie:** the learner's own choice for this world (kept with the goals), else the author's (`orbis-world.spacing`, which may
  be locked; set on the author's page or by import), else the app's; the same rule as in the earlier worlds. The learner chooses on the map under "More". Another choice computes everything anew in the background.
- Merging devices = union by id. Nothing computed is synced.
- **Computed and kept on the device** (sealed copy): per tower one value and three dates; per group nine numbers and three dates;
  for every answered question its direct groups, mistakes and reach, so that a later answer elsewhere can be computed without loading
  its region again.
- **Where one stands in a story** lies in the learner's document (`store/learnerDoc.ts`, `stories`): the way, as pairs of step and exit, the second in the sound, and how often it was told to the end.
  Values, visited steps and the step one stands on follow from the way (`content/story.ts`, `again`), so a changed story goes on at the last place that still fits. On the device it stands at once; to the
  service it goes bundled and when one leaves. An answer given in a story is an ordinary answer with `place.story`; choices and guesses are none. `run/stories.ts` is what the screens ask.
  A program from before the stories drops `stories` from the document when it writes it; the next change on a device that still has it brings it back.
- **"Ask me in three hours"** (`run/later.ts`, D121, D122): every question can be put off, and everything that needs hearing at once. This lies on the device alone (`orbis-later:…`, sealed like the learner's
  document; for a visit in the tab), never at the service, and leaves no answer. One place decides: `Desk.turn` gives `null` for what is put off, as for a question that cannot be shown, so a tower, the arena, a repetition, practice and the tree
  take another one. The number of a repetition leaves it out. Stories ask all the same. `ui/learn/PutOffNote.tsx` says what waits, until when, and asks it now after all.
- **Which part of the world concerns one** ([FILTERS-DESIGN.md](FILTERS-DESIGN.md), D95 to D106). An author's filters are entries `orbis-filter`; the learner's
  choice lies in their document and beside the answers (`store/choice.ts`, list `scope`). `core/filters.ts` computes from the skeleton alone what is there,
  came along or waits; `run/sieve.ts` passes it to questions, repetition, tree and map; `core/parts.ts` judges wins over a part. `run/chosen.ts` tells any
  view, without knowing a map. Nothing chosen: no sieve, everything runs as in a world without filters. It hides nothing from anybody and protects nothing.
- Choosing itself stands behind the switch `orbis-filters` (`src/app/core/trials.ts`, D102). Screens: `ui/choice/` (choosing, my choice, what a tower and grey land
  say), addresses `choice` and `choice/change`; the signs on the map: `ui/map/choiceSigns.ts`.
- `core/knowing.ts` holds the answers of one learner in one world and gives the exact value and dates of a group. After an answer it
  names the groups concerned; their towers are computed at once if visible, the rest in the background. Never while loading.

## 6. The rules (core)

Order section 4 is the specification. The names there and in the code:

| Order | Code |
|---|---|
| correctness per direct group, `2/n`, mistake table | `correctness.ts` |
| capped curve, dates, three curves per group | `curves.ts` |
| covers across levels, "in common", circles | `covers.ts` |
| height, circles in prerequisites | `graph.ts` |
| own knowledge, contributions, what an answer touches | `knowing.ts` |
| level −1…3, both ways, falling, dates of the tower | `wins.ts` |
| who may be asked, influence, the four orders | `choose.ts` |
| goals, what is missing, stop at 70 %, repetition in the tree | `tree.ts` |
| which part is chosen, what comes along, what waits | `filters.ts` |
| a win over a part, a tower that has grown | `parts.ts` |
| the way to a tower and what is missing there, where a part is chosen (outside of the core) | `run/ways.ts` |

A question is **independent** when all its direct groups lie in one tower. Its covers do not make it dependent, because covers never lock.

## 7. Place on the map

The author never places anything. `place/` gives every new region land (circles) inside its parent and every new tower a free point in
its region, near what it needs. Both are stored and never move; a region that outgrows its land gets a further circle. The same input
gives the same result.

## 8. Formats

`recreatio/orbis-world`, `recreatio/orbis-region`, `recreatio/orbis-tower`, `recreatio/orbis-filter`, `recreatio/orbis-story`. Shared head: `format`, `version`, `part`, `collection`,
`state`. A slide that is told (`content/says.ts`, checked by `import/told.ts`, its face `ui/learn/ToldFace.tsx`) keeps its words in `says`; its `text` is made from them (D108). What stands in its picture at a sentence is computed by the drawing of the boards (`pages/motion/scene/scheme/standing.ts`), never here. JSON uses names, never numbers: tower `inertia`, group `inertia/law`, in another layer `physics:inertia/law`. Shares and
losses are percent in JSON, 0 to 1 inside. Fields that are not named stay; deleting stands under `remove`. Computed values never appear.

One source for description, example, guide, MCP list and `check_import`, as for every other format (`core/jsonTree.ts`,
`scripts/import-formats.mjs`, `importCheck/registry.ts`).

**Stories:** `import/stories.ts` lays them onto the stored ones, `storyCheck.ts` judges them, `media.ts` takes the files beside the documents, `zip.ts` packs and unpacks a world,
`cogitaStory.ts` turns a story of a knowledge base into one of Orbis. The player is `ui/story/` (`StoryPage`, `StoryRows` for the lists on the map, at regions and towers; `useStorySound` over the
sound of the earlier stories, `cogita/story/`), the author's reading view `ui/author/StoryRead.tsx`. Addresses: `stories`, `story/<id>`, `author/stories`, `author/story/<id>`.

## 9. Checks

`app-orbis-core-check` (rules), `-curves-check` (2,000 random groups), `-import-check`, `-told-check` (slides that are told; pictures and measures: `scripts/orbis-told-look.mjs`), `-stack-check`, `-place-check`,
`-store-check` (seals, all or nothing, with a service made up in memory), `-session-check` (a learner from opening to closing, several
devices), `-open-check` (a visit, signing in during it, personal links, closed worlds, the keys of a class), `app-idb-update-check` (two tabs, in a real browser), `-nav-check`, `-size-check` (100,000 towers; alone, measures),
`-story-check` (format, partial updates, ZIP there and back, a course of a knowledge base), `-story-learn-check` (answers, repetition, resuming, two devices), `-story-play-check` (the real pages in a headless browser: a ZIP imported, told with sound, left and resumed, exported and imported again),
`-sound-check` (sounds there and back, missing ones, putting off in every way of asking, two devices), `-sound-play-check` (the same on the real pages; both browser checks stand on `scripts/orbis-page-kit.mjs`),
`-filters-check` (random worlds and choices against a slow calculation of its own), `-filter-import-check`, `-choice-check` (four learners, two devices, an older
app, a year of answers against the app from before the filters, a link and a visitor), `scripts/orbis-choice-look.mjs` (the real app),
and `Api.Tests` for the service. Browser drives run only against LocalDB.
