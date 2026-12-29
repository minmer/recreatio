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
`partPath`. Orbis stands behind the switch `orbis/flag.ts` (per device, off) until it is finished.

## 2. Folders

```
frontend/src/app/orbis/
  flag.ts          the switch
  core/            pure: the rules (types, ids, curves, correctness, covers, graph, knowing, wins, choose, tree)
  content/         pure: what is stored (content.ts), one tower/region read tolerant, names ↔ ids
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
- **Saving:** plan → write new files → save the entries in one step → drop files nobody names any more. If the save is refused, the
  new files are dropped and nothing has changed. Files that the last three imports still need for taking them back stay.
- An unchanged file is recognised by the SHA-256 of its text in the index entry and is not written again.
- No new kind of seal, no new AAD. The service sees: entry kinds, sizes, times, file sizes.
- Old service or missing migration: the browser asks `GET /workspace/library/features`; without `orbis` in it Orbis says what is missing
  and offers nothing that would fail.

**Loading.** Always: entries and skeleton files of the stack. Per region: its reach file. On entering: its pack. Files are kept
sealed on the device (`core/keptFiles.ts`); their ids never change content, so a copy is never stale.

## 4. Layers

A layer names its one base in `orbis-world.base`; the base holds no trace of it. A world = the opened layer and all below it.
`world/stack.ts` merges from the bottom up: an upper layer adds towers, regions, and to towers below entrances, groups, questions,
covers, bridges and slides. It cannot change or remove anything below; there is no form for it.

- Ids carry their layer, so an addition can never collide with a later addition below.
- **Missing below:** what refers to a tower or group that is gone is left out in the merged world with everything attached to it, and
  listed for the author (`problems`). Nothing is deleted. After a mere change (`base.state` older than the base) everything stays
  visible and is listed for checking.
- Height, reach and common covers may differ in an upper world (another entrance, another question): the `over` region keeps the
  different values. Places never differ.
- Before the author deletes or changes something, the browser looks through all Orbis layers the author can read (`uses` of their
  regions) and shows what builds on it.

## 5. The learner

- **Answers and wins are the truth**, everything else is computed. They go into `app.learn_batch` as today: sealed for the holder,
  kind `answers`, body `{ v: 1, kind: 'answers', orbis: 1, answers, wins }`. An answer lies under the library id of the layer the
  question comes from, a win under the id of the opened world. The area is always the learner's own; the owner of a base gets nothing.
- Without an account: on the device, taken along after signing in, in batches that fit.
- Merging devices = union by id. Nothing computed is synced.
- **Computed and kept on the device** (sealed copy): per tower one value and three dates; per group nine numbers and three dates;
  for every answered question its direct groups, mistakes and reach, so that a later answer elsewhere can be computed without loading
  its region again.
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

A question is **independent** when all its direct groups lie in one tower. Its covers do not make it dependent, because covers never lock.

## 7. Place on the map

The author never places anything. `place/` gives every new region land (circles) inside its parent and every new tower a free point in
its region, near what it needs. Both are stored and never move; a region that outgrows its land gets a further circle. The same input
gives the same result.

## 8. Formats

`recreatio/orbis-world`, `recreatio/orbis-region`, `recreatio/orbis-tower`. Shared head: `format`, `version`, `part`, `collection`,
`state`. JSON uses names, never numbers: tower `inertia`, group `inertia/law`, in another layer `physics:inertia/law`. Shares and
losses are percent in JSON, 0 to 1 inside. Fields that are not named stay; deleting stands under `remove`. Computed values never appear.

One source for description, example, guide, MCP list and `check_import`, as for every other format (`core/jsonTree.ts`,
`scripts/import-formats.mjs`, `importCheck/registry.ts`).

## 9. Checks

`app-orbis-core-check` (rules), `-curves-check` (2,000 random groups), `-import-check`, `-stack-check`, `-place-check`,
`-store-check` (seals, all or nothing, with a service made up in memory), `-nav-check`, `-size-check` (100,000 towers; alone, measures),
and `Api.Tests` for the service. Browser drives run only against LocalDB.
