# Several worlds side by side

State: 26 December 2026, built. Pages 1–2 are for the owner; the technical part is the design; where the code differs from it, "As built" at the
end holds. All examples are made up.

A *world* is a knowledge base as the learner sees it: an island with towers.

## For the owner

### 1. Prerequisites across worlds (built first)

**What binds.** A prerequisite field, a story's or a laboratory's "needs", and "covers" on a question may name something in another
world, written as links are written today: `@@mathe:@fractions`. Inside such a field it now binds. Everywhere else a link stays an
offer. It holds exactly as strongly as a prerequisite inside the world, because the same code asks the question: "does this
learner have that tower?" One difference: a person in a story can ask what is missing only in the world she stands in. For something
from another world she names it and shows the way there.

**Who is not held up.** If the learner cannot read the other world, the prerequisite does not exist for that person: no
text, no grey tower. If the world can be read but its towers have not been looked at yet, it does not hold either. A technical gap
never locks anybody. Towers already won and stories already begun stay as they are.

**What a world knows of the others.** Two small things:

1. **The height map**, the same for everybody: the towers with names, places, heights and direct prerequisites, and the outlines of
   the regions. We store it in the document kind `worldmap`, which exists but which nothing has used since the island is computed.
   It is made in the browser of somebody who writes in the world, together with the world index and by the same part of the program.
   Estimated 70–100 kB for 600 towers (to be measured).
2. **The picture of a learner's towers**, one per learner and world: which towers the person has, and the moment each would fall if
   nothing more is answered. So the picture stays right for weeks without computing. Beside it stands a short list: which right
   answers from *other* worlds count here, for which question, and when they were given. Estimated 30 kB for 600 towers, at most
   120 kB with a long list. It is stored with the learner's places in that world, so it reaches the other devices the way places do.
   It is locked so that **only the learner** can open it. A teacher can at most see that there is a locked note, not what is in it
   and not that something was answered in another world.

**An answer that proves something elsewhere** is stored once, in the world where it was given. The other world receives it through
the short list, with the time of the answer, and treats it like "covers" inside a world. Votes in class prove nothing, as today.

**How the pictures stay fresh.** Loading a world makes its picture new; so does winning a tower or losing one. For the other worlds of
the group a quiet task runs when the device is idle: first it collects what the answers in each world prove elsewhere, then it works
out the towers of each. Because every tower carries the moment it falls, a world must only be opened again when something in it has
changed. An ordinary hourly run therefore opens no world, or one. Worlds are opened one after the other. An old picture stays until
the new one of that world is complete; an interrupted run goes on with the worlds it has not reached.

**What the learner sees**, in the box of the tower: "Mathematics: you have 25 of the 100 towers there. *Fractions* — you need this
one, and you have it. *Equations* — you need this one, and you do not have it yet: go there and win it." One tap leads there, one tap
leads back to the same tower.

### 2. Groups and their map

**A group is a statement in each world:** "I belong to *Physics*". There is no central list. Whoever may write in a world can put it
into a group; the worlds may lie in different areas; a world may be in several groups (all of physics, and one competition). The
name is locked like everything in the world, so whoever reads one world of the group can read the name; the dialog says so. A closed
world of a group is invisible to those who cannot read it, because only the closed world itself says that it belongs there.

**The map of the group** is a light drawing of its own, not the big map. The big map needs every world loaded in full and
would be too heavy on a phone. The light one lives from the height maps alone. Every world is a round island. Its area grows with its
number of towers, and it shows its regions and the towers already won. Worlds that need much from each other stand next to
each other. The arrangement is computed the same way on every device. Public worlds are placed first and closed ones around them,
so a closed world never leaves a gap and never moves the public ones. A tap travels to an island; only that world is then loaded, and
the one before last is let go. Coming back leads to the same place.

### 3. One home, others add

We use the **circles** of the Library and the Scriptorium. The addition says "I belong to this home". The home says nothing, and the
import check refuses a home that names an addition. Whoever may read both sees one world: the program lays the addition over the home
when it opens it, with a mechanism that exists ("sources"). An addition may add towers, questions, paths, stories and laboratories; it
can never hide, lock or change anything of the home, and a tower won in the home stays won. Whoever may read only the home gets
exactly today's world, because nothing in the home has changed. **In class, in a lesson or a contest, and in everything sent to others,
the home is always shown alone**, also when the teacher may read an addition.

**Answers go to the base that owns the question.** An answer to a question of the closed book discussion is stored there and never
with the public world, where a teacher of the public world could otherwise see that it exists. Ranks and shares are computed from what
this learner sees. Where they would give an addition away, they too are stored with the addition. Every base is edited, exported,
checked and handed to an AI on its own.

### 4. Cutting a large world

**The old world stays and becomes one of the new ones** (normally the foundations). The others are taken out of it. This is the
simplest safe way: its address, name, classes and settings go on working, and nothing has to be deleted.

| What | How |
|---|---|
| Towers, questions, paths, stories, laboratories, feedback | **move**, with the same ids and lasting names |
| Question types, templates, looks, tags, graphics, building kits | move once into a small common base without towers, which all the worlds use as a source (this exists today) |
| Slides that two worlds show; a question that a story needs in another world | **copied**; the copied question "covers" the original, so an answer still counts there |
| Old versions of a moved thing | move with it |
| Pictures and sound files, the import history, all answers of learners | **stay where they are**; the new world reads them from there |

**All or nothing.** Everything that takes long happens beforehand and changes nothing. The cut itself is one single step in the
service: either everything has moved or nothing has. Joining two worlds is the same step the other way round. Before that there is a
preview, and a trial that builds the new worlds in memory and compares, tower by tower, what was won before and after.

**Nobody's progress is moved or rewritten.** The new world says "I was cut out of that one", and the learner's browser reads the
answers given there too. This costs a little loading time, but nothing can get lost on the way.

### What this does not do

No access right changes. **No database script is needed.** The service gets two small additions: one lets a browser fetch only the
"places" of a learner, the other is the one-step move. The service still sees no names and no prerequisites. It could notice
that one learner's browser asks for several worlds one after another; it can notice that today as well.

### What you may want to decide differently

1. Some worlds may already have an `@@…` link in a prerequisite field, where it was only an offer. After the deployment it
   binds. The world check will list these places.
2. A world may be in several groups. If you want only one, it is one line.
3. A learner without an account who came by a link sees the other worlds only if that same link lets the person read them.
4. Inside a world, an answer on a tower's own path proves nothing for that tower. An answer in *another* world always proves, on a path
   too, because that path is not the tower's own.

---

## Technical part

### 0. Facts this rests on

- An entry id is unique over **all** libraries (`app.library_entry.id` is the primary key). So one id cannot be in two bases, a copy
  needs a new id, and a move keeps the id. `GET /library/where?ids=` (≤ 400) says where an entry lies now, and stays silent about
  libraries the caller may not read.
- The service accepts any well-formed entry kind; `circle` and `addition` came without a migration. The kinds of
  `app.learn_batch` are fixed by a CHECK constraint, so a new batch kind would need a script. We add none.
- `position` batches are "latest only" per holder, library and area: the whole state is pulled, merged and posted. Unknown fields of a
  `FlowPosition` survive in old clients (`mergePosition` spreads the younger one; `bench`, `calc` and `ways:` are precedents). They carry
  the key for the area too, at most 512 kB. `run` batches are for the holder alone, but they are never replaced: every picture would stay.
- The island is computed from a hash (`rgIsland.ts`); no place of a tower is stored. `worldmap` is in `DOC_KINDS`, excluded from
  export, import and history (`json.ts`), and read by nobody. `wmExport.worldLayouts` already gives places, regions and names of a world
  view for the AI snapshot, without drawing.
- `Learner` exists per base. Own batches are read by holder only: no right to the library is needed to read one's own old answers
  (`OwnBatchesCommand`). A `Learner` without a target reads and sends no places.
- `worldmap/learnerTowers.ts` (new tonight) gives a learner's towers without the map, by the same model, and writes nothing.
  `TowerState.fallsAt` is there: a moment, or null when it cannot fall.
- `CogitaLibrary.setSources` already lays other bases over one, with `origin(id)` and `isOwn(id)`. `byImportRef` looks **only into the
  own store**, and imports use it to decide "change" or "create".
- Card keys of template cards contain the template's id. **A template that gets a new id loses progress.** Hence the common base in 4d.
- **A handle is not unique.** `@@mathe` is always resolved with `settings.worlds` (or the own handle) of the base that wrote it.
- **An entry's seal binds only its own id and the key of its area** (`library.ts entryAad`), not its base. Between two bases of the *same area*
  a sealed entry can move as it is: nothing is sealed or uploaded again, and its old versions, which hang on its id, may stay with it.
- A new knowledge base is open at once in a public area (`area_rule_at`); an old one only after its owner confirmed it.

### 1. Contract (written first, by one person, before anybody builds)

`frontend/src/app/cogita/worlds/types.ts` holds types and constants only. All new files live in `frontend/src/app/cogita/worlds/`; the
existing `worlds.ts` stays where it is.

```ts
/** A binding reference into another world, as written: "@@mathe:@fractions". */
export interface OuterRef { readonly handle: string; readonly ref: string }

/** Kind `worldmap`, format 2. The base's OWN towers, read with the base's own `sources` open (kinds and templates may lie there);
 *  never anything of an addition. `worldindex` and `worldmap` count in neither `at` nor `count`. */
export interface HeightMap {
  readonly v: 2;
  readonly at: string;                                     // newest updatedAt it was built from (the service's text, like WorldIndex)
  readonly count: number;                                  // number of entries it was built from
  readonly ids: readonly string[];                         // towers, short uuid (worldIndex.shortUuid), foundation first
  readonly refs: readonly string[];                        // lasting names without "@", '' = none
  readonly labels: readonly string[];                      // at most 80 characters
  readonly xy: readonly (readonly [number, number])[];     // whole numbers, Island.pos
  readonly h: readonly number[];                           // depth
  readonly needs: readonly (readonly number[])[];          // indexes into ids
  readonly outer: readonly (readonly [number, string])[];  // [tower, "@@mathe:@fractions"]
  readonly proves: readonly (readonly [string, readonly string[]])[]; // [question short id, refs "@@…"], inner covers followed; never a question with use "lesson"
  readonly provesRefs?: readonly string[];                 // beside `proves`: the lasting name of each of these questions, without "@", '' = none
  readonly asks: readonly string[];                        // "@@…" refs that are not towers (needs of stories, laboratories)
  readonly regions: readonly { readonly name: string; readonly level: number; readonly towers: readonly number[]; readonly ring: readonly number[] }[];
  readonly coast: readonly number[];                       // [x, y, …], at most 64 points
}

/** Inside FlowPosition of flow PICTURE_FLOW (`step: ''`, `visited: []`), field `picture`: sealed for the holder only.
 *  Complete by itself: with `from` it says how far each other world was read, so it can be written as soon as it is worked out. */
export interface TowerPicture {
  readonly v: 1;
  readonly at: number;                                     // when it was worked out (ms)
  readonly map: readonly [string, number];                 // [HeightMap.at, .count] it was worked out with
  readonly seen: string;                                   // learner's `since` of this base: nothing newer was read
  readonly has: readonly (readonly [string, number])[];    // [tower short id, falls at (s), 0 = cannot fall]
  readonly asked: readonly (readonly [string, number])[];  // [question as `nameKey` (heightRead.ts), known until (s)], only what others ask for
  readonly from: readonly (readonly [string, string, string])[]; // other worlds: [library short id, its learner's `since`, sign of what its `proves` names here]
  readonly in: readonly (readonly [string, number, number])[]; // [question as `nameKey`, answered at (s), index into `from`]
}
export const PICTURE_FLOW = '~picture';
export const PICTURE_MAX = 120_000;                        // the sealed text
export const IN_MAX = 1500;                                // youngest kept; at most 5 per question and source
```

### 2. Step 4c — prerequisites and pictures

**Smallest version of use on its own — three stops, in this order:** (1) references bind, the height map, a picture whenever a world is
loaded, the box with the way there and back; a world with answers but no picture yet holds nobody up. (2) "covers" across worlds: a world
that is loaded collects by itself what its neighbours prove here. (3) The quiet run: the same two functions for the whole group.

**Reading references (`worlds/outerRefs.ts`, pure).** `outerOf(entry fields)` collects `@@` values of fields with `prerequisite`
(`up`; `down` is not allowed outwards and gets an import error), `covers`, and `needs` of questions, episodes and worksheets.
Prerequisite wins over `external: true` on the same field.

- `wmTypes.ts`: `Place.outer?: readonly OuterRef[]`. `wmGraph.readWorld` fills it. **`Place.needs` stays inner only**: hash, island,
  depth and ranks do not change. `settings.dependencies` with an `@@` parent goes the same way (today `readWorld` reports it as `dangling`).
- `prerequisites.ts` keeps skipping `@@` (knowness never flows over a world's border).
- `fromWorld.ts coversIn` keeps skipping `@@`. The way out is `HeightMap.proves`.

**One place decides "has" (`worlds/outerNeeds.ts`).**

```ts
type OuterState = 'has' | 'lacks' | 'unknown' | 'away';
outerState(ref, near, now): OuterState
```

| State | When | Holds up? | Shown to the learner |
|---|---|---|---|
| `has` | tower in `picture.has` with `falls === 0 \|\| falls > now` | no | yes |
| `lacks` | height map and picture there, tower not had | **yes** | yes, with the way there |
| `unknown` | readable, but no height map or no picture yet, or the name is not in the map | no | yes: "is still being looked up" |
| `away` | not readable by this holder, or part of a loop between worlds | no | **nothing** |

A name not found in the map is looked for in the worlds of `settings.movedTo` (4d) before it is `unknown`. A reference to a question
uses `picture.asked`. Loops are found with a depth-first search over `needs` and `outer` of the height maps.

`needsWith(world, id)` gives inner and outer needs, and `hasTower(state, outer, id)` answers both. The outer answers go into the model
(`ModelOptions.outer`, kept in `ModelState`), so that the map and everybody who asks without the map (`learnerTowers.ts`) get the same.
Every reader that today asks "are its needs conquered?" takes these two: `attackableIn` (with it `nextStep.ts`, `advice.ts`),
`chapters.ts`, `storyTalk`, laboratory opening, `PrereqBar`, `storyLock.ts`, `learnHere/nextTower.ts`. `personAsks` and the arena never
*ask* something of another world; they name it with the way there. No other code learns about other worlds.

**What neighbours say (`worlds/near.ts`).** `nearOf(who, libraryId): Promise<Near | null>` peeks the kinds `settings`, `circle`,
`classsession`, `worldmap` of one base (null: not readable) and gives handle, its `worlds` (to resolve its references), groups, home,
`from`, `movedTo`, the ids of its class sessions (votes) and the height map.

- `LibraryStore.peek(kinds, slot = '')` and `peekKept` get a slot in the key (`entries-peek:<lib>:near`), because today a second list
  of kinds overwrites the first; the remembered `peekKinds` is kept per slot too. `forgetLibraries` and `forgetLibrary` clear all slots.
- With an account the list comes from `readableBases(me)`, offline from its kept copy. Without one, only bases in `settings.worlds`, by
  `loadOpen(id, null, undefined, kinds)` or the way of the link or seat. **Not `pageLibrary`**: it loads the whole base and keeps it for
  the tab. A kept copy of a base that is no longer in the readable list is deleted, and with it what it said.
- Bases named in `settings.worlds` are asked at once. All readable bases: once a day, one after another, in `core/ahead` with
  `when: 'idle'`, and when the group map opens. `ahead` never repeats a key it has done: the day (or the hour) belongs into the key.
- `findWorld` (imports, choosing) opens every readable base in full today; it takes `nearOf` instead.

**Making the height map (`worlds/heightMap.ts`, pure; `worldIndexKeeper.ts`).** `buildHeightMap(lib, island): HeightMap`, from what
`worldLayouts` uses. The keeper writes it with the same timers and conditions (writer, whole store, quiet), if the base has a `handle`,
a group or an index. If no writer has made one, the learner's browser makes it when it has the whole world loaded anyway and keeps it on
the device. Region rings are thinned to at most 24 points, the coast to 64.

- **`stamp`, `indexCurrent`, `buildWorldIndex` and the height map leave out both kinds, `worldindex` and `worldmap`, and both documents go
  out in one save.** Today only `worldindex` is left out: then each document would make the other one old, for ever.
- Old documents without `v: 2` are ignored and stay; the new one is a separate document.
- `rebuildIndex` opens the base without its sources today. It must load them (`loadSources`) for the height map: kinds and templates may
  lie there, after a cut always.

**Making a picture (`worlds/picture.ts`, pure).** `pictureOf(state, now, had, asked, proofs): TowerPicture` from the model's tower
state: `has` = `conquered`, falls = `fallsAt`, null → 0. Off the map the state comes from `learnerTowers`. Nothing is worked out twice.

- **The day of the change.** What the old rules had won begins to fall 24 h after the learner opened the world under the new rules
  (`~rules.measure`). A world not opened since then has no such day; its picture carries 0 for all its towers. Otherwise they would look
  fallen a day later. A picture never writes a learner value (`~rules.*`, ranks, streak, chapters).
- **Never answered there:** no answers, runs or values of this learner in a world, and no proofs for it → an empty picture, without opening
  the world. So a prerequisite holds from the first day for somebody who has never been there.
- **A part of a world** (`store.partial`): only the loaded towers are renewed; for the others the old picture is kept. The height map is
  made from the whole only.

**Sealing.** `sealForHolder(holder, json): Promise<string>` and `openForHolder` in `learn.ts`: a random key, wrapped to the holder's
`wrapPublicKey` with the functions `sealBatch` uses for `key_for_holder`, **no key for the area**. The text is padded to one of four
lengths first (16, 32, 64, 84 kB), so its length says almost nothing. The result goes as text into `picture` of the position. Reason: `position` batches also carry a key
for the class area. For a holder without an account the progress lies open on the device today, and so does the picture.

- `mergePosition`: the younger picture wins as a whole. No union: `from` stands in the same picture, so the next one reads on from there.
- It has a method of its own (`keepPicture`), not `keepPosition`: that one writes every place into `localStorage`.
- Written at once when a tower is won or falls; other changes of `has`, `asked`, `in`, `map` at most every 5 minutes and on leaving; a
  world that is not open only when one of them changed.
- `placesToSend` drops the picture first when a batch would grow over 500 kB, never a place. The picture can be made again.
- Views that go through `positions` (`flowFacts.ts`, `StoryRoute`, the teacher's pages) look flows up by name; the check feeds them a `~picture`.

**Proofs into the model.** `ModelOptions.proven?: ReadonlyMap<string /* question id */, readonly { at: number; source: string }[]>`.
`buildModel` turns each into a covered record of the question's groups (`covered: true`, right, time of the answer; it holds half as
long as a real one, `COVER_SHARE`), through the same function that handles `covers`. A wrong answer never gets here. Reviews do not use
`covers` inside a world either, so nothing changes there.

**Collecting (`worlds/proofs.ts`, pure but for the reading).** `proofsFor(world, neighbours, old picture)`: for each neighbour whose
`proves` names this world, the learner's own answers since the mark in `from`. **The neighbour itself is not loaded.** Every right answer
counts, on paths, in laboratories, stories and the arena; not: `via` = a class session (a vote), `via: 'podglad'` (preview). If the
sign of its `proves` has changed (an author added or removed a "covers"), that neighbour is read from the beginning. A proof that
reaches a question which itself proves something further is followed, at most 3 worlds. A neighbour that can no longer be read keeps
its old entries. This runs when a world is loaded, and in the run. A seat or a visitor has only this, no run.

**The run over the group (`worlds/run.ts`; accounts only).**

1. *Collect* for every world of the groups of the current world and every world named by `outer`, `asks` or `proves`. Only a world without a
   height map is opened once, to make it. No picture is written before all of them were asked.
2. *Work out.* A world is opened only if its picture is missing, its `map` changed, there are answers newer than `seen`, or its `in`
   or `asked` list changed. Open, build, compute, **write its picture**, close, next. Never two at once.

- When: at once if the last complete run on this device (one moment per holder and group, kept there) is older than 2 days or missing;
  5 minutes after answers that prove something elsewhere; otherwise hourly. Only while the page is visible, nothing was touched for 60 s, and no arena, story, lesson or contest is open. Not with
  `thrifty()`; not under 20 % battery where the browser tells it; with `connection.type === 'cellular'` only worlds that are on the device.
- Interrupted: nothing to store. Every finished picture stands; the next run finds the others unchanged and goes on with them.
- Memory: `openWorld`, `storeOf`, `accountSources` and `pageLibrary` keep every world for the tab, so the run must not use them.
  **`accountStore` is not enough**: every `LibraryStore` puts itself on the global `bus` for good, each change there makes all other stores
  compute anew (also the world on the screen), and the first `sync` starts the AI copy and the index keeper for a writer.
  `LibraryStore` gets a third mode beside notes, `'aside'`: not on the bus, no peers, no AI copy, no index, no writing; with its sources
  opened the same way. A world that is open on the screen is read from there.
- `lib.cards()` for 10,000 entries is one long block. The run passes `{ quiet: true }`, which gives way every 10 ms.

**Service (additive).** `GET /workspace/learn/batches` and the seat route take an optional `kinds=position,answers`. Unknown kinds
give 400. An old service ignores it; the browser filters by `kind` anyway.

**What the learner sees.** `worldmap/OuterNeeds.tsx` in the tower's box, the story's and the laboratory's box. The way there is
`worldTrail(null, {kind:'tower', id})` with `withBack(hash, here)`, the way back is `backOf` and `leaveTo`; all four exist. No new movement.
The words go into `locales/{en,de,pl}/cogitaWorlds.json`.

**Import and checks.** `crossImportWarnings` no longer asks for `external: true` on a prerequisite field; it says that the reference binds.
`coversImport.ts` accepts `@@`. World check codes: `outerMissing` (name not there), `outerLoop`, `outerHidden` (this world is read by
more people than the one it needs), `outerNeed` (info: binds since this version). **Checks that look into another base run in the app
only and are left out of the AI snapshot**: it goes to readers of this base, who may not know the other one. These texts change with the
step, because they would be wrong at once: `json.ts`, `opowiesci-AI.md` §8c, `schematy-AI.md`, `AiMcp.cs`.

**Useful without the rest:** yes. It works between any two worlds that know each other's handle.

### 3. Step 4b — groups

**Smallest version of use on its own:** `settings.groups`, its panel, and a page with the worlds of the group as a list: name, "25 of
100", a tap that travels and leads back. Then the islands, then the order by needs.

- **Stored** in `settings.groups: [{ id, name, at }]` (≤ 8; `id` a new uuid). The name with the newest `at` among readable members is
  shown. Renaming writes to all members this person may write, in one `saveTogether` (≤ 8 bases each); the others follow by `at`.
- When a world joins a group, it gets the other members into its `worlds` list, **only those read by everybody who reads it** (public
  among public, or the same area). Visitors without an account find the group this way, and a public world never names a closed one.
  `worlds` holds 40 names and silently drops the rest: what a reference uses comes first, then members, and the panel says when it is full.
- `worlds/groups.ts` (pure): `groupsIn(nears)`, `membersOf(groupId, nears)`. Additions (4a) are no members.
- **One world at a time:** travelling to a world lets go of all but the last two (`releaseWorld` in `worlds.ts`: out of `openWorld`,
  `stores` and the bus, unless it is a source of an open one). Today every world opened stays for the tab.
- **Layout: `worlds/groupLayout.ts`, pure.** Radius `R = max(56, 9·√towers)`, gap `0.35·(R₁+R₂)`. Order: public worlds, then the rest;
  inside each class more towers first, then id. The first stands at (0, 0). Each next one tries 24 directions around every placed
  island at touching distance plus gap, drops overlaps, and takes the lowest `Σ needs(a,b)·distance + 0.2·distance to the centre`.
  Ties: smaller angle, then id. A later world never moves an earlier one.
- **Drawing: `worlds/GroupMap.tsx` + `groupMap.css`, SVG.** A round disc, the regions and coast of the height map scaled into it, one
  path for towers had and one for the others, name, "25 of 100". Every island is a link (≥ 44 px, reachable by keyboard); a list of
  the same worlds stands below. On 390 px the page scrolls. No 3D, no per-frame work. Entering and leaving use the stage's
  existing change `travel`.
- **Address:** `#/workspace/learn/<base>/swiaty[/<groupId>]`; way in: a button in `MapMenu.tsx` and on the world's start card. Its
  place in the menu follows `COGITA-ORDER.md`.
- **Same place on return:** the way back carries the thing (`?z=`); the camera of a world is kept per tab in
  `sessionStorage` `recreatio:cogita:camera:<lib>`.
- **While a world loads**, `WorldLoading` may show its disc from the height map with the towers had.

**Useful without the rest:** yes; without 4c the islands simply have no neighbours by need.

### 4. Step 4a — home and additions

**Smallest version of use on its own:** the statement, the line that says where one writes, the check `homeNamesAddition`, and the
addition opened by itself with its home as first source and with 4c to the home's towers. The joined view comes only together with its
filter, `JoinedLearner` and both checks; otherwise not at all.

- **Statement:** the sealed entry `circle` `{ wider: [homeId] }` in the addition (`library/circles.ts`, unchanged). In a knowledge base
  exactly one id. `CircleLine` (`CircleUi.tsx`) gets its place on the page of a knowledge base. The same line is missing in Liturgia
  (`LibraryView` hands over to `LiturgyHome` before it); give it one there too.
- **Learning view:** `worlds/joined.ts` `joinedLibrary(home, additions)` = a new `CogitaLibrary` over the home's store with
  `setSources([...home sources, ...additions])`. Settings, views and `mapHints` are the home's. `worldInputOf` turns `@@<home>:@x` into
  the id when that base is part of the join, so it becomes an inner need. An address of the addition opens the joined world.
- **The filter (`additionPart`, pure, with its own check).** `setSources` alone lets an addition change the home: its `merge` entries hide
  home entries, its `kind`, `look`, `rules`, `values`, `reward` and `settings.dependencies` count for all. From an addition come only its
  own entries, paths, stories, laboratories and media, and its own kinds and templates for its own entries. No need runs from a home
  tower to an addition (also not by a `down` field or `dependencies`). A question of an addition on a home tower is asked there, but does
  not count for whether the tower is won: what is won in the home alone is won.
- **Never joined:** class, lesson, contest, live room, screen page, page modules, a class view, what is taken offline for others. They
  send ids and texts to people who may not read the addition. Always the single base.
- **Everything else uses the single base:** editing, export, import, checks, world index, height map, AI snapshot, feedback list. The
  joined library is `readonly` and refuses to save. Choosing another world in the editor of a home does not offer its additions.
- **Editing the addition:** its home is always its first source (`loadSources`), so kinds and templates are there. For names there is
  `namedAnywhere(ref)`: own store, then sources of kind `knowledge` — for `kindOf`, graphics, kits, tags and references (needed in 4d
  too). **`byImportRef` itself stays as it is**, because imports decide with it. An import that would create a kind or template whose name
  stands in a source is refused with "lives in …": a second one with a new id would give new cards.
- **Who reads the addition but not the home** opens it alone; needs into the home are `away`. What uses kinds of the home is missing
  there; the dialog that makes an addition says so.
- **With a part of the home loaded**, things of an addition on towers outside the part are not shown.
- **Finding additions:** `nearOf` over the readable bases, those whose `circle` names this home. Nobody else can find them.
- **Answers: `worlds/joinedLearner.ts`**, `class JoinedLearner extends Learner`, over one `Learner` per base. `progress` is the union.
  The addition's learner has the target of the addition's own settings, never the area a page or class names for the home.

| Record | Stored in |
|---|---|
| answer, snapshot, run, suspended card | the base that owns the question or tower |
| place in a story, laboratory work | the base that owns the story or laboratory |
| `~rank.`, `~chapter.`, `~streak.`, chosen ways | the addition, if there is one (read: addition, else home) |
| `~placed.`, `~gave.`, `~labstage.`, `~award.` | the base that owns the named thing |
| due count | each base for its own cards |

- **Guard: an allow-list, not a search for foreign ids.** A record goes to the home only if *every* id in it is known to the home alone;
  everything else, also anything not understood, goes to the addition. The ids stand in more places than `via`: `key` and suspended keys
  (`template:entry`), `branch`, `about`, `lead`, `tags`; `inside`, `visited`, `goals`, `chapters`, `took` of a place; the keys of values
  (`~gave.<run>.<tower>`); runs. Exception: an answer to a home question asked in an addition's story goes home, with `via` cut to its sort
  and `branch`, `about`, `lead`, `tags` without what the home does not know. The check feeds every sort of record through it and
  reads the home's opened batches: nothing in them that could not be there without the addition.
- **Pictures** stay per base. Home and addition are two worlds for step 4c; a proof from the addition reaches the home's picture, which
  only the learner can open.
- **Import and world check `homeNamesAddition`** (error): `sources`, `worlds`, `@@handle` or an id in the home that belongs to a base
  whose `circle` names this home. Only somebody who can read the addition can get this message, and it never goes into the snapshot.

**Useful without the rest:** yes, also for a single world without a group.

### 5. Step 4d — cutting and joining

**Smallest version of use on its own:** plan, preview and `tryCut` — they change nothing and show where a world can be cut. Then the
service step and the run; then joining. Until joining works, the app offers only the preview.

**The unit is "take one world out of this one".** Cutting into four is three such steps. Each is complete in itself, so stopping
between them is safe. New worlds are made **in the same area**; so nobody gains or loses a right. In a public area a new base is open at
once: an old base whose owner never confirmed the opening (`area_rule_at` empty) must be confirmed first, or the cut is refused.

**Plan (`worlds/cut/plan.ts`, pure).** `planCut(lib, choice): CutPlan` with `choice = { name, handle, parts, regions, tags, towers }`.
It needs the whole world loaded, not a part.

| Moves | Rule |
|---|---|
| tower, its questions, its path, attached entries | with the tower; a question on towers of both sides goes with the deeper one and is listed in the preview |
| story, laboratory, class session, goal, reward | where most of its towers are; equal: it stays |
| feedback | with its target |
| kinds, templates, look, rules, values, tags, graphics, kits, merges | once, into the common base `<name> · common` (made at the first cut; no towers, no island), entered in `sources` of both worlds |
| slides and media used on both sides | copy with a new id, same lasting name |
| question that a story shows but whose tower is on the other side | copy with a new id and `covers: ["@@…:@original"]` |
| base view, class views (`forClass`) | copy, limited to the towers there |
| settings | new: `handle`, `groups`, `worlds`, `sources`, `from`, its share of `mapHints` and `dependencies`; old: `movedTo`, `worlds`, `sources`, the same group (made if there is none) |
| `circle`, `importlog`, `worldindex`, `worldmap`, every kind the plan does not know | stay |

- References that now cross are rewritten **in the same step**: `needs`, `covers`, links → `@@handle:@name`. An entry without a lasting
  name gets one first (`refOfTarget`).
- A base has at most 12 sources (`MAX_SOURCES`) and 40 `worlds`: the plan refuses before it would go over.
- Own files get `library: <old id>` in their `MediaRef` and stay. All readers of files already take `media.library` into account.
- **An addition keeps the old world as its home.** What it says about moved towers becomes a crossing reference by `movedTo`. The preview
  names the additions this person can read, and says that there may be others.
- The preview shows towers per world, crossing prerequisites, things that touch both sides, copies, and what `worldChecks` says.
- `tryCut` applies the plan to stores in memory and compares.

**Run (`worlds/cut/run.ts`).** The plan is an entry of kind `importlog` with `what: 'cut'` in the old base: `{ choice, newIds, state }`.
That kind is never given to visitors, and it is the record for undoing. (1) Write the plan with all new ids. (2) Create the bases.
(3) Seal only what changes (references that now cross, copies, settings, own files) and upload it in pieces with the existing stage.
(4) One commit. (5) Class keys (`base-<id>` for classes this person leads), index, height maps. Steps 1–3 and 5 can be repeated without
harm. If an entry has changed since, the service answers `stale`, nothing has moved, and the plan is made anew. **If the answer to
step 4 is lost**, `GET /library/where` for one moved id says whether it happened. Pieces live for one hour: what takes longer to upload
starts again at (3).

**Service (new file `Library.MoveTogether.cs`):** `POST /workspace/library/move-together`
`{ moves: [{ entryId, from, to, version }], parts: [as in save-together] }`. One transaction; libraries locked in the order of their ids;
Write on all of them; **all in one area, else 400** (another area has another key and other readers: that stays `MoveAsync`, one by one).
First the moves, by a few set statements: check library, version and not deleted; `library_id` and `updated_at` new; a row in
`library_moved` each. Seal, kind, version, `created_at` and old versions stay as they are. Then `parts` with the code of
`SaveTogetherAsync` (its stages of 0143 too), which now finds the moved entries in their new library. At most 20,000 moves, 20,000 saved
entries, 160 MB. It is an address of its own, not a field of `save-together`: an old service answers 404 and nothing has happened,
whereas an unknown field would be ignored in silence.

- **Not with the rows of `MoveAsync`.** It copies the history of each entry, one command per entry. Measured on a LocalDB with copies of the
  tables (made-up rows of 3 kB, a busy machine): with 3 old versions each, 18,900 of 20,000 entries were through after 12 minutes, nine
  tenths of it copying history. As above, 20,000 moves took 1.3 s, and 2,000 changed entries saved one by one 9 s more.
- The ids go with `SqlBulkCopy` into a temporary table before the transaction; each statement gets a `CommandTimeout` of 300 s.
- While it runs, `library_entry` is locked for **everybody**: more than about 5,000 row locks become one table lock, and readers wait. So
  the changed entries should be few; the preview says how many, and the button says "best when nobody is learning".
- `updated_at` rises by one tick per entry in the old order: lists without an order of their own keep it.

**Learners (`learn.ts`).** `settings.from: [{ id, at, was: { <new id>: <old id> } }]`; a cut of a cut names both. `Learner` also reads the
holder's own batches of these libraries, keeps what belongs to entries of this base, and never writes there:

- answers, snapshots, runs: union by id;
- places: `mergePosition` (not the `~picture` of the old world);
- values: the rules of `withChanges` (earliest award, highest laboratory stage, earliest `~rules.measure`), otherwise the own value wins;
- suspended cards: the own list as soon as there is one, else the old one.

`areaProgress` (teacher) reads the same libraries. The old world ignores answers without a card, as today.

**Old addresses.** An id that is not here: `GET /library/where`. A name that is not here: `refs` of the height maps in `movedTo`,
then the worlds themselves. `resolveCross`, `WorldScreen`, `cogitaPath` targets and page modules go through one function,
`worlds/leadOn.ts`.

**Joining** is `planJoin(a, b)`, within one area: the same commit from b to a; a gets b in `from`, b keeps `movedTo: a` and stays empty. Equal lasting
names for different things stop the join and are listed; copies made by the cut are recognised by `was` and fall together again.

**Never delete the old base after a cut:** the service would delete its answers and files. The delete dialog refuses while a readable
world names it in `from`, `movedTo` or `sources`; deleting the area says it too.

**Test:** `scripts/lib/madeUpWorld.mjs` makes worlds of any size with a fixed seed: first 24 towers, then 600 towers with
6,000 questions, 8 regions, 20 stories, 10 laboratories, 5 learners. Condition: the same towers won, the same places, the same values,
before the cut, after it, and after joining again; also with the connection broken after each step.

### 6. Step 4e — formats, MCP, guide

**Smallest version of use on its own:** after each of the other steps its part of this one: the format text, the check and the line of the
guide. Never a format text for something that is not live.

- Export and import of settings: `groups`; `from` and `movedTo` are exported for reading only and ignored on import. An addition's
  export says `home: "@@handle"` for reading; `circle` itself is not in a file, so an import never makes an addition.
- The snapshot (`aiSnapshot.ts`) gets `setup.world`: `{ handle, groups, home?, from?, movedTo?, outer, proves }`. The snapshot of a home
  says **nothing** of additions, also not in its world checks; that of an addition names its home.
- `get_knowledge_setup`: the worlds of the group *among those shared with this access*. `get_entry` and `get_related`: a crossing
  prerequisite carries `binds: true`. `search_entries`: optional `group`. `get_world_checks`: the new codes, worked out by the service
  among the shared bases. `check_import`: resolves `@@` in binding fields among the shared bases; not shared and unknown give the same
  note, never an error.
- Guide 1.8b: remove *planned* step by step, only for what is live.

### 7. New website, old service — and the other way round

| | Old service | Old website (open tab) |
|---|---|---|
| height map, groups, `from`, `movedTo` | an ordinary sealed entry or field | ignores them; `saveSettings` keeps unknown fields; its index keeper writes the index once more, at most once per opening |
| pictures | an ordinary `position` batch | passes the unknown field through |
| `kinds=` | ignored, slower | not used |
| binding `@@` | — | shown as an offer, as today |
| joined world | — | opens the bases one by one |
| cut | 404: "not possible yet", nothing changed | sees moved entries as gone; its answers still arrive in the old base and count (`from`); saving a moved entry is refused ("belongs to another library") |

Order of deployment: service, then website. **No script.**

### 8. Risks

1. **`JoinedLearner` lets an id of an addition into the home's progress.** The one place where a trace could arise in what is stored.
   Hence the allow-list and the check that feeds in every record type. If time is short, leave out the joined view rather than the guard.
2. **Many people lose the same step at once.** On the first day no pictures exist: everything is `unknown` and holds nobody up; within
   minutes needs may start to hold. Won towers and begun stories are not affected.
3. **Memory on phones** during the run, if something still holds on to a world that was let go. Measure with three worlds of 600 towers. If it does
   not hold, the run on phones only takes worlds that are on the device and stops after one.
4. **The cut blocks everybody** while it runs (section 5). Measure on LocalDB with the made-up world. If the transaction takes longer than
   20 s, save the changed entries in sets too, or take out smaller worlds; do not split the commit.
5. **Two devices write positions at the same moment:** each pulls, then posts, and the later one replaces the other's batch. A place set on
   the other device in that second can be lost; this is so today. The run makes it no more frequent as long as it writes only what changed.
6. **A closed world needed by a public one** shows its handle and its name in the public data (as a link does today: an import puts it into
   `worlds`). The check `outerHidden` says so.
7. **Old answers are loaded by every world cut out of a base.** Later loads come from the device copy; the first is as slow as
   opening the old world. A seat has no device copy: slow every time.

## As built

### Pictures, proofs, the quiet run (4c)

**Files:** `frontend/src/app/cogita/worlds/{picture,pictureKeeper,proofs,beside,run,useWorlds,useBeside}.ts`; check `frontend/scripts/app-worlds-pictures-check.mjs`.

- **One place for everything another world says:** `Learner.beside` (`worlds/beside.ts`, `gatherBeside`). It holds `proven`, `outer`, `nearOf`, `thereOf`,
  `proofs`, `ready`. The map and `learnerTowers` read it there; without it both behave as before. Pages without a map load it only on demand (`useBeside.ts`).
- **`has / lacks / unknown / away`:** only `lacks` holds a tower, a story or a laboratory up. `hasTower(state, ref, by)` is the one function that decides.
  A circle between worlds is `away`. While the own height map is missing and another world points back here, `lacks` counts as `unknown`.
- **`outer` fetches a picture only when the map asks for it.** The first answer is `unknown`, the next one is right.
- **Never answered there:** nothing is stored. `answeredThere` asks the service for one kind after the other and opens no batch.
- **`asked` in the picture:** value 0 = looked at, not known. A name that is not there at all is left out. The run notes on the device which names it has
  looked for (`run-asked:…`), so a wrong name does not open the world every hour.
- **The run writes into the holder's own area**, never into the area of a class. There it would look as if the learner had just been learning.
  `keepPictureIn` first reads what lies in the own area and sends it again unchanged; if one batch there cannot be opened, nothing is written.
- **`~picture` in the class's batch:** the map sends the picture with the places, so a class sees that a picture is there and one of four sizes, nothing else.
- **A proof older than the day of the change:** if the learner has no old answers of their own there, the day moves back to the first proof
  (`sinceWithProofs`), so the new rule judges it. Otherwise the proof would count for nothing.
- **A tower that fell only by time** needs no new picture: the old one already says so. "At once" is only a win or an early fall.
- **"World changed"** means the height map is newer than the picture, not merely different: a writer's stored map can be older than what the map showed.
- **`movedTo` (4d)** is followed by lasting name and by `from.was`, also twice; circles through moved towers are found. With an account the worlds a
  neighbour sent parts to are asked for together with it.
- **An addition proves nothing in its own home** (4a): the rule stands in `provingInto` (`proofs.ts`), so the map and the quiet run both keep it.
- **A picture that grows too long** loses its oldest proofs, never a tower. Limits as in `types.ts`.
- **A height map nobody stored** is made beside the map only up to 150 towers (`smallHeightMap`): the island is computed in one block, 4.8 s of CPU time for
  600 towers, and the page stands still meanwhile. A large world gets it from a writer's browser, or from its own map on the screen, which reuses the island it has drawn.
- **Not written:** in a lesson, while following somebody, on a map for picking, and before `~rules.measure` is stored.

**Known, left as it is**

- After somebody learned in a world, the next run opens it once more: their own answers reach the service after the moment written in `seen`.
- A tower without questions counts as `lacks` for others until the learner has opened that world once.
- Offline, the picture this device saw last counts.

**The run** is on: `RUN_ON` in `worlds/run.ts` is the one switch. With `false` a loaded world still collects its neighbours' proofs by itself.

**Measured** (three made-up worlds, 600 towers, 6,000 questions and about 8,500 answers each; headless Edge, JS heap; the machine was at full load):
before, with world 3 open and its model, 36.3 MB; highest in the run over worlds 1 and 2 63.5 MB after collecting garbage, 122.3 MB with it; after runs 1 to 4
37.4, 37.5, 37.4 and 37.6 MB. One store in the tab the whole time; a run with nothing to do opened none. The page's longest blocks per world in CPU time: `linesOf` 0.7 to 1.0 s,
reading the world 0.3 to 0.6 s, the model 0.35 to 0.4 s; between them the run gives way and stops at a touch. Not measured on a phone.

### Groups and their map (4b)

- **Address** `#/workspace/learn/<base>/swiaty[/<groupId>]` (`parts.ts` LEARN, `menu.ts` entry `worlds`, `CogitaHome.tsx`). Entry only when the
  base is in a group (`MenuFacts.groups`), last in the learner's bar, so a phone has it under "More". The old site does not know the word and
  shows its first page. Way in also from the map's menu (`worldmap/MapMenu.tsx`, `worlds/GroupWay.tsx`).
- **Files** in `frontend/src/app/cogita/worlds/`: `WorldsPage.tsx` (page), `GroupMap.tsx` + `groupMap.css` (drawing), `groupLand.ts` (pure: what one
  has, size, coast, names), `groupPaths.ts` (addresses), `useGroup.ts` (what the readable worlds say, their pictures), `GroupsSetting.tsx` +
  `groupSave.ts` (settings), `cameraKept.ts` (camera of the tab). Words: `locales/*/worldGroups.json` (not `cogitaWorlds.json`: that one
  is in the bundle of the service's import check).
- **The map** is plain SVG, drawn once. Phone: no island under 34 px radius; if the group is wider, the sea is pushed sideways inside its frame
  and the world one came from stands in the middle. Desktop: about two thirds of the window's height. If names would touch, the map
  grows a little; then a name may lie over its own shore. Worlds that need each other are joined by a dotted way over the sea.
- **Colours**: a region is the greener the more of it is held; held towers strong green dots; a ring along the shore shows the share. A world whose
  picture is missing says only how many towers it has, and the list below says "not looked up yet" (never "0").
- **There and back**: an island opens its world at once (`…/swiat?z=<the group's map>`), × or Back leads to the map again. The own island opens the
  view (and tower) one left. The map of a world opens where one last stood in this tab (`sessionStorage` `recreatio:cogita:camera:<base>`,
  by view; `MapStage.tsx`), not when the address names a thing or carries `?go=`, not while a class is led. This also holds after ×.
- **Memory**: `CogitaHome.tsx` calls `travelled()`: this world and the last one stay loaded.
- **Settings, "Groups of worlds"**: joining writes `groups` and puts into this world's "Other worlds" only members that every reader of this
  world can read. Lists of the OTHER worlds are never written silently: their own panel offers "Add to the list". Renaming writes all member
  worlds one may write, in one transaction per 8 worlds; the others show the newest name by themselves. An addition has no panel.
- **A world one cannot read** is nowhere: no island, no gap, no number, no request for it.
- **Not built**: the page for visitors without an account (the address is in the workspace); the disc while a world loads (`WorldLoading` is a card
  of four phases; a picture in it would have changed the shared panel and its height).
- **Check**: `node scripts/app-worlds-map-check.mjs [shots-dir]` (9 parts; `NO_BROWSER=1`: the 5 pure ones)..

### A home and its additions (4a)

- **Files** in `frontend/src/app/cogita/worlds/`: `home.ts` (statement, pure), `useHome.ts`, `HomeBox.tsx` (line, box, dialogs), `homeChecks.ts`
  (`homeNamesAddition`, held imports), `joined.ts` (`JOINED_ON`, `additionPart`, `JoinedLibrary`), `homeGuard.ts` (the allow-list, pure),
  `joinedLearner.ts`, `useJoined.ts` (who sees both, `TOGETHER`: on which pages). Words: `locales/*/cogitaAdditions.json`.
- **One switch**: `JOINED_ON` in `joined.ts`. `false` = the small version alone: line, box, lent home, checks. Nothing stored depends on it.
- **The home is a LENT source**: kinds, templates, looks, drawings and names hold; its towers are pointed at, never learned, counted or
  exported in the addition alone. A home named in "Sources" by hand stays a full source. No chains: a home that is an addition is not offered.
- **Making an addition** also notes the home under "Other worlds" of the addition (needs `@@home:…`). Nothing is ever written in the home.
  Undoing deletes nothing; the dialog says how many entries lean on kinds of the home.
- **Where the joined world shows**: only at the address of the ADDITION, on the side of learning (map, learn, paths, runs, stories, worksheets, own
  progress, awards), for whoever reads both, not in a class, not while leading a lesson. "Only this world" shows the addition alone, as
  long as the tab is open. At the address of the home always the home alone; its line links to the joined world.
- **To look at only**: an author edits in "Knowledge" or after "Only this world". Exports, checks, search, AI snapshot: always the single base.
- **What goes to the home** (`homeGuard.ts`): answers to its questions, places in its stories, runs, marks and credits of its towers, own settings
  (spacing, rules, stack) — each field by name, without `via`, `about`, `lead`, `tags` that name the addition; an unknown one is dropped.
  **To the addition**: all else, also what nobody thought of. **Nowhere**: "fallen" marks of home towers, deleted marks.
- **Differs — points, ranks, streaks, chapters, awards** go to the addition only (the design split awards): a rank reached with towers of both
  would be a number that does not fit in the home.
- **Differs — no picture of the towers** is made in the joined view, and an addition proves nothing for its own home (`proofs.ts provingInto`: map, run and cut preview):
  the mark of such a proof would lie in the home's values. Pictures are made when a base is open alone, or by the quiet run.
- **Differs — `won` stays won**: the home's spacing and its day of the change count for both. Towers won in the addition alone get a mark that
  holds them a day (`JoinedLearner.keepWon`), as when the spacing changes.
- **An addition cannot change the home**: its fields that would make a home tower need, contain or prove something are cut in the joined
  view, also merges, dependencies, stories that take over a path of the home, settings, looks, views, reviews.
- **A question of the addition about a home tower** is asked in its paths, stories and reviews, not by that tower's guardian. Reminders: per base.
- **Also fixed**: a lent template no longer asks the books a second time (`store.ts cards()`); a story of an addition may link and need towers of
  its home (`layers/layerChecks.ts`).
- **Checks**: `app-worlds-home-check` (5), `app-worlds-joined-check` (4), `app-worlds-trace-check` (5: every sort of record, opened with the key
  of the home's area), `app-worlds-addition-check [folder]` (3, browser: phone and desktop)..

### Cutting a world and joining two (4d)

**Files:** `frontend/src/app/cogita/worlds/cut/*`, `worlds/leadOn.ts`, words `locales/*/worldCut.json`. The head of `plan.ts` is the contract.

- **Two switches.** `CUT_ON` (`cut/CutSetting.tsx`): the card in Set up and the page behind `ustawienia/podzial`. `OFFERED` (`cut/offered.ts`):
  the last button, for cutting and for joining; without it the page still shows preview and trial. The learner's half has no switch.
- **The learner's half costs a base without `from` nothing:** `Learner.brings` stays `null`, `along`, `backHere`, `leadOn` answer at once and ask
  nobody (first point of section 9 in `app-worlds-cut-check`).
- **`Learner.progress` is a view** of the stored progress and of what `brings` adds. Sent, kept on the device and compared with the service is only
  what is stored in this base; what waited offline for the old world still goes to the old world.
- **A world that cannot reach the old one does not open half:** `load` fails instead of showing fewer towers (marks and ranks are written from
  what is seen). What the service refuses (403, 404, 410) counts as nothing.
- **`~gone.<key>`** is stored with a value the learner deletes or a card asked again: the old world still holds the old word.
- **Values of a thing in a world joined whole** go before the own ones: it lived there. The design let the own value win always.
- **A question of both sides, left out on one and asked again on the other, stays left out when the worlds are joined.** Asked, it took away a won tower
  (found by the check). Whoever wants it asks it again.
- **After joining, a question of both sides goes on with its better side** (`from[].apart`, since when it was two cards; `side`, where the copy lived;
  `from.ts` betterSide): the side on which it stays known longer, reckoned like the model does (own path, votes, placements, what other questions prove).
  The answers of both in one row gave a state neither world had: two mistakes in a row, or a shorter interval. All of them stay stored. The trial of
  joining takes more (won, known, open) for no difference.
- **What a right answer proved across the border while there were two worlds stays proven after joining** (`~echo.<card>` in `before`), also when its card
  is left out now: between worlds a card left out goes on proving, inside one world it does not.
- **What remains:** when a question was fresher on one side and is known longer on the other, the longer one goes on, and what was right on the other
  counts as a proof (half as long). For some hours or days it can be less fresh than it was over there, never unknown earlier. More would need a second
  row of answers per question in `worldmap/model`.
- **Cut, learnt, joined, cut again:** what was answered in a world in between, under a thing's own name, belongs to the copy made of it today, too
  (`plan.ts`, `join.ts` again: a further row of `from` for the older worlds). Without it a won tower could close.
- **What was written after the plan stops it:** right before the commit both bases are read once more; an entry the plan does not know (`homes`, `read`) is
  `stale`. Otherwise a new question or a remark would stay behind, away from its tower.
- **What is written between that look and the commit follows** (`late.ts`; `run.ts` carryLate, the first thing after the commit): the record says when the
  youngest entry was written that the plan knew (`seen`); whatever is younger in the old base goes to the world of its towers, after a join to the one that
  holds everything. On any device, and again without harm. Only NEW entries: one that was changed meanwhile and moves stops the commit itself.
- **An old file** cannot undo a cut: the common base stays a source although the file does not name it (`settingsFile.ts` isShared; no "remove" in the
  settings either), and a tower that lives in the new world is not made here a second time (`homeChecks.ts`).
- **What does not follow by itself** (planned live lessons, learning steps and pupils' pages by a link, page parts over a whole world, AI access for chosen
  collections) is said in the preview, before the button.
- **Stored states:** `planned`, `moved`, `done`. Whether the bases exist and the pieces are uploaded is asked anew. So "go on" always plans again with
  the same ids; the empty bases are made right before the commit, so others see an empty one for seconds only.
- **A lost answer** is settled by the record itself: the commit carries it with the state `moved`. `plan.probe` is not needed for it.
- **Going on after an interruption tries the plan again** (`RunWith.check`): the button of yesterday does not carry out what is no longer the same.
- **"Give up"** exists only while nothing has moved. The record goes first, so a commit still on its way finds none; then the empty bases.
- **The choice goes into the plan as towers**, not as regions: the key of a region is its number, and that may change overnight.
- **The trial on the page** uses the author's own progress (`heldOf`), read anew. Of other people it knows nothing; the page says so.
- **The old base cannot be deleted** while a world it gave things to is there (`neededBy`, `BaseSection` in the settings). The common base neither.
- **An old address** (`leadOn`): the id or name is looked for in `movedTo`, also through several worlds. In the address bar it is replaced; a page
  module, an embedded view and a link show the thing in the world of today. Not readable = as with any closed world, no name. `usePageBase(id, class, want)` asks only when the base has `movedTo`; another `want` never opens the base anew.
- **Without an account:** what this browser learnt in the old world counts in the new one, too (`useLocalLearner(id, lib)`, `along`).
- **A class** gets the new world from whoever leads it when the cut finishes. A class somebody else leads keeps the old base: its pupils' answers go on
  there (`classFor`), and its teacher sees them there.
- **A tab that has the world open while it is cut** looks for the new common base in its list of bases, which is older: `accountSources` (`sources.ts`)
  asks once more when a base is not in a list older than 5 seconds. Without it all kinds were missing until the page was loaded again.
- **Only a world of its own can be cut or joined:** not an addition, not a base without the world map. Two worlds to join lie in one area.

**Open**

- A live lesson that was planned before the cut opens the old base; what moved is not shown there (`Sessions.tsx`, `ClassSessions`). Not tested.
- A page module that shows the reviews of a whole old base covers only what stayed in it.
- A pupil's page by a seat (`useSeatLibrary`, `pages/parts/cogitaViews.tsx`) does not lead on.
- An unfinished join is shown in the world that takes everything, not in the other one.
- Whoever has no private area gets no pictures (as everywhere): then nothing in the other world holds that person up.
- A world this tab has opened only for a link keeps the sources it was opened with: cut by somebody else meanwhile, its names may be missing until reload.

**Measured, 600 towers** (4,493 moves, 47 entries written; LocalDB): the commit took 1.7 s, 4.2 s and, with the processor at 100 %, 12.3 s; joining 9.7 s.
A reader waits so long at most (1.1 s, 10.2 s), a learner's answers 0.2 s and 1.1 s. The end (height maps, classes) takes 10–70 s; the tab must stay open.

### The service: moving in one step, places only

**One-step move** — `POST /workspace/library/move-together` (`backend/Api/Library/Library.MoveTogether.cs`), signed in.

- **Body:** `{ "moves": [{ "entryId", "from", "to", "version" }], "parts": [as in save-together] }`; `parts` may be missing. Large parts go
  up before with `…/entries/save/stage` of the library they are saved in (the new one for a moved entry) and are named by `stage`.
- **Does, in one transaction:** the moves, then the parts with the code of `save-together`. A moved entry keeps its seal, kind, epoch, version,
  `created_at`, author and old versions; `updated_at` rises by one tick each in the old order; a row in `library_moved` tells the old
  library's next sync that it is gone. To change a moved entry, name it in the part of its **new** library with its unchanged version.
- **Limits:** 1–20,000 moves; 8 libraries in all; parts as in save-together (5,000 entries / 40 MB inline, with stages 20,000 entries,
  160 MB per part); a library holds at most 200,000 entries, removed ones not counted (`Library.Room.cs`). The request must stay under 30 MB (20,000 moves are about 3 MB).
- **Rights:** Write on every library named, all in one area, same kind of library on both sides. Not readable = not there = 404.

| Answer | Meaning |
|---|---|
| 200 `{ moved, at, parts: [{ library, saved, entries, removed }] }` | everything is done |
| 409 `verdict: "stale"`, `problems: [{ library, entryId, error, version, there }]` | nothing moved; every entry in the way is named. `there: true`: it lies in the new library already. `version: 0`: gone. A problem in the parts has no `there` |
| 409 `verdict: "conflict"` | nothing moved: an entry of the parts lies in another library than the part says |
| 409 `verdict: "rule"` | public area, the old base was never confirmed (`area_rule_at`), the new one is open: confirm first |
| 409 without `verdict` | the uploaded pieces are gone (one hour): upload again |
| 400 / 401 / 403 / 404 | unreadable, two areas, too full / no session / may only read / no such library — nothing moved |

- **Lost answer:** send the same request again: `stale` with `there: true` for all moves = it has happened. Or `GET /library/where`.
- **Every refusal drops the uploaded pieces**, as in save-together (not 401 and a body that cannot be read).
- **While it runs** `app.library_entry` is locked for everybody, from the first move to the end. Measured on the busy LocalDB: 5,000 moves + 500
  changed entries (3 kB) 5–6 s, once 21 s; 20,000 + 2,000 in 11 s, of which the moves 1.5 s. The changed entries cost the time. An old service answers 404 and does nothing; no script.

**Places only** — `GET /workspace/learn/batches?kinds=position,answers` and `GET /seat/{token}/learn/batches?kinds=…`: only these kinds, also in
`total` and in the paging. Allowed: answers, snapshots, position, values, suspend, run; empty or unknown: 400. Without it the answer is the one
of before. An old service ignores it: filter by `kind` in the browser as well.

### Formats and AI access (4e)

- **Where things are.** Browser: `cogita/worlds/aiWorld.ts` (`setup.world`), `cogita/worlds/settingsFile.ts` (settings in a file),
  `importCheck/outer.ts` (bundled for the service). Service: `AiAccess.Worlds.cs` (resolve, groups, home, cut), `AiMcp.Worlds.cs` (answers,
  checks, imports). Checks: `scripts/app-worlds-ai-check.mjs`, `AiAccessChecks.Worlds` and `.WorldsTogetherAsync`. Text: MCP.md "Several worlds".
- **`setup.world` holds more than the design's list**: `towers` (ids, refs, needs, outer of the own map), so that the service can run
  `outerFindings` itself. It is absent for a base that has nothing to do with others. `SNAPSHOT_FORMAT` 6: every old copy is rebuilt.
- **Stricter than risk 6 of the design.** A base's own `worlds` list used to show name and id of a closed world to an AI access. Now the
  service names only shared bases; of any other only the handle that stands in the content. The browser also writes the handle instead
  of the name into the copy (`onlyKnownNames`). `sources` that are not shared keep their id (without it an import would take them away)
  and lose their name.
- **Hence an import adds `worlds` and takes none away** (removing one: Settings of the base), and a source without a name keeps the one the
  base has. Otherwise a round trip through the AI would delete the worlds the service left out.
- **`home`, `from`, `movedTo`** are in an export, never taken from a file; one warning only when they differ from the base. They are
  not in the AI's `Document`; the service gives them as `Home`, `CameFrom`, `MovedTo`, shared bases only. `before` never goes out.
- **Groups in a file**: a name alone means this base's group of that name, else a new one; joining another world's group needs its `id`.
- **A home never says that it has an addition**, not even when both are shared; the addition says it. A document for a home that names a
  shared addition is held by `check_import` (as in the app); if the addition is not shared, nothing is said, and the app holds it later.
- **A cut**: a name is looked for in `movedTo`, also over several cuts; into a base that is not shared it stays `broken`, without a hint.
- **`check_import`**: missing in a shared base = warning; not shared or unknown = the same line of `advice` per handle. A Scriptorium document
  with a `knowledge` section does not get these lines yet (`checkScriptorium` does not pass `worldRefs`).
- **`get_world_checks`** adds `outerMissing`, `outerLoop`, `outerHidden`, `outerNeed`; `homeNamesAddition` is said only in the app.
- **Old API, new app** and the other way round: an old service ignores `setup.world`; the new one reads an old copy as a base by itself.
