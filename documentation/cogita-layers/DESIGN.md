# Cogita layers — design (2026-12-11)

Section 0 of [SPEC.md](SPEC.md). Choices where the spec is open are numbered in [DECISIONS.md](DECISIONS.md) (D1…).
Paths are relative to `frontend/src/app/` unless they start with `backend/`, `frontend/`, `templates/` or `documentation/`.

**No migration is needed.** Every new entity is a doc kind of the knowledge base (sealed per entry like every other
doc, `app.library_entry`); media files use the existing `app.library_file` rows plus files on disk; learner state
uses the existing `position` batches. The highest migration stays `0146_cogita_contest.sql` (D2).

## 1. Concepts → existing code

| Spec concept | Exists today | What changes |
|---|---|---|
| World, tower ("Temat nauki"), place | `cogita/worldmap/wmInput.ts` (`worldInputOf`, place kinds from the `style: "world"` view), `wmGraph.ts` `readWorld`, `wmTypes.ts` | nothing; layers link towers by `@name` |
| Question, 13 forms | `cogita/questionTypes.ts`, `cards.ts` `questionCard`, `check.ts` `checkCard` | new question keys `scope`, `owner` (`kinds.ts` question fields); `check.ts` number grading gets `sigFigs` |
| Question group (variant group) | `cogita/variants.ts` (`groupIndex`, `groupMarks`, `pickVariant`, `oneEach`, `dueUnits`, `fpOf`), `knowing.ts` `groupState`, `gauge` | `groupIndex`/`fpOf` also take the context-bound members a card carries (`Card.bound`) — §3 |
| Knowness, marks, bands | `knowness.ts`, `knowing.ts`, `learn.ts` (`Learner.marks/record`) | none; context answers are ordinary answers (`via: "episode:<id>"` / `"worksheet:<id>"` / `"class:<id>"`) |
| Revisions, `filter.when`, strategies | `revision.ts` (`eligible`, `canon`, `shownOf`) | none (fed by `lib.cards()`, which no longer contains bound cards) |
| Reviews, due counts | `learn.ts` `reportDue`, `CogitaHome.tsx`, `pages/parts/cogitaViews.tsx`, `LandscapeView.tsx` `dueCards` | none (same) |
| Conquest run, tower levels | `worldmap/WorldRun.tsx`, `wmState.ts`, `wmRuns.ts` | none (same) |
| Placement, spot checks, implied | `worldmap/wmPlacement.ts`, `PlacementStep.tsx`, `implied.ts` | none (same) |
| Story flows, slides, units ("Jednostka/Część opowieści", "Slajd opowieści", "Linia (opowieść)") | `flow.ts`, `FlowPlayer.tsx` (`contentOfLibrary`), `slideLib.ts`, `slideLinks.ts`, `SlideView.tsx`, `storyPath.ts`, `wmLines.ts` | `contentOfLibrary` refuses a context-bound question outside its owner (guard 2, §3); the base layer itself is unchanged |
| Error tags, help slides | question `tags`, flow `onWrong.byTag`, remedial steps (`adaptive.ts`) | read by the new `layers/baseHelp.ts` to show base help after a wrong answer in any layer |
| Question paths | `worldmap/wmPaths.ts`, doc `qpath` | step kinds `{worksheet}` and `{episode}` (done = finished in its own player) |
| Class, lesson, votes, `use: "lesson"`, predictions, `forClass` | `classes/` (class = area, `subWorld.ts` `forClass` views), `lesson/` (`lessonTally.ts` `LessonPart`, `LessonHost.tsx`), `sessionCore.ts` `createSessionFrom`, `unit/` (Homer units), `follow/` | new doc kind `classsession` with its own presenter (`classSession/`); attaching to a class starts an ordinary `lesson` session through `createSessionFrom` whose question parts are the session's class questions |
| Encrypted storage | `cogita/files.ts` (`uploadFile`/`fileUrl`, one sealed blob ≤ 50 MB, `library_file`), pieced format of shares `phone/shareSeal.ts` (RCP2, 4 MiB pieces, per-piece AES-GCM + AAD, `pieceSpan`) and `backend/Api/Phone/Phone.Share.cs` (parts + finish + `Range`) | new pieced library media (`cogita/media/`), same piece layout, key derived from the area epoch key (§5); `Library.Media.cs` endpoints |
| Print / PDF | browser print with `@page` CSS: `masses/sheet.ts`, `library/liturgy/export.ts`, `explore/Explore.tsx` | worksheet print view in the app with `@media print` (`worksheet/worksheet.css`) |
| Audio/video players | `chat/MediaViewer.tsx` (video), chat audio player, `library/music.ts` (no player) | new `media/MediaPlayer.tsx` (audio + video, speed, resume, Media Session) |
| Upload for AI | MCP `start_upload` (`backend/Api/Library/AiMcp.Upload.cs`, memory only), browser page `aiAccess/AiUpload.tsx` (`#/ai-plik/<token>`) | the upload accepts a ZIP package; `check_import` lists media the document references but the package lacks (§6) |
| Course JSON | `cogita/json.ts` (`exportCourse`, `planImport`, `LIST_OF`, `PREFER`, `WHOLE_WORLD_DOCS`, `DOC_ORDER`), `importReview.ts` | lists `episodes`, `worksheets`, `classSessions`, `media`; question `scope`/`owner`; package ZIP |
| Import preview / `check_import` | `importCheck/` registry (`knowledge.ts`, `server.ts`), Jint bundle `backend/Api/Library/ImportCheck.js` | the knowledge-base adapter runs `layerProblems` (§7) |
| World checks | `cogita/worldChecks.ts`, map issues `worldmap/wmLines.ts`, `WorldChecksPanel.tsx`, MCP `AiMcp.WorldChecks.cs`, texts `locales/*/worldChecks.json`, `cogitaWorld.json` | context-bound questions skipped by `question.*`; `map.cardsWithoutSlide` narrowed; `map.lineStartsMid` aggregated; new `layer.*` codes (§7) |
| AI snapshot, `get_knowledge_setup` | `aiAccess/aiSnapshot.ts` (course via `exportCourse`), `backend/Api/Library/AiMcp.cs` (`SetupKeys`, `SetupOf`) | new sections `episodes`, `worksheets`, `classSessions`, `media`; `cards.scopes` |
| `get_import_format`, guides | `frontend/scripts/import-formats.mjs` → `backend/Api/Library/ImportFormats.json`; course text from `json.ts` `courseDescription` (keys in `locales/*/cogitaDataFormat.json`); guides `templates/cogita/*-AI.md` | new part „Warstwy” in the course text; new guide `templates/cogita/warstwy-AI.md` (`guide-layers`); `dobry-swiat-AI.md`, `weltkarte-AI.md` updated |
| Offline | `offline.ts` (copies per account), base setting `settings.offline` | sealed media pieces cached in Cache Storage when the base is offline-enabled (§5) |
| Learner position persistence | `learn.ts` `FlowPosition`, `keepPosition`, `positionFor`, `mergePosition` (monotone) | an episode keeps its place as a position with `flow: "episode:<id>"` (§4.4) |

## 2. New entities (course JSON `recreatio.cogita.course`)

All are doc kinds (`kinds.ts` `DOC_KINDS` += `episode`, `worksheet`, `classsession`, `media`), stored, sealed, exported
and removed like `qpath`/`unit`. JSON lists: `media`, `episodes`, `worksheets`, `classSessions`. Every item has `ref`
(lasting name) and `name`; references are `@name` (entries, flows, docs) and group names are plain strings (a group is
the `"group"` value of its questions). Times are seconds (number) or `"m:ss"`/`"h:mm:ss"` text (D9).

### 2.1 Question keys

```json
{ "ref": "@iss-rocket-thrust", "kinds": ["question"], "data": {
  "form": "number", "prompt": "…", "answers": ["7,6"], "unit": "MN", "tolerance": 0.02, "relative": true, "sigFigs": [2, 4],
  "group": "newton-2nd-law", "scope": "narrative", "owner": "@ep-iss" } }
```
- `scope`: `base` (default, absent = base) · `narrative` · `worksheet` · `class`. `owner`: `@name` of an episode,
  worksheet or class session (kind must match the scope). Stored: `scope` as text, `owner` as the doc id (resolved
  by the import like `PREFER`; exported as `@name`).
- `sigFigs` (number form only): `[min, max]` significant figures accepted (D17).

### 2.2 `media`

```json
{ "ref": "@m-iss-1", "name": "Misja ISS — odcinek 1", "mime": "audio/mpeg", "duration": 84.2, "size": 1342177,
  "package": "media/iss-1.mp3" }
```
Stored data adds `file` (`MediaRef` + `pieced: true`, `piece`, `pieces`) once uploaded. `duration` (s), `mime`, `size`
come from the upload (measured in the browser, `loadedmetadata`), never trusted from an import when a file is uploaded.
Export writes `package` (path in the ZIP) instead of `file`.

### 2.3 `episodes`

```json
{ "ref": "@ep-iss", "name": "Misja ISS", "kind": "audio", "description": "…", "towers": ["@t-newton", "@t-orbit"],
  "media": "@m-iss-full",
  "segments": [
    { "id": "s1", "name": "Start", "media": "@m-iss-1", "slides": ["@slide-start"], "text": "…",
      "links": { "towers": ["@t-newton"], "groups": ["newton-2nd-law"], "slides": ["@slide-newton"] } } ],
  "markers": [ { "id": "k1", "at": "14:20", "links": { "towers": [], "groups": ["orbit-speed"], "slides": [] } } ],
  "checkpoints": [ { "id": "c1", "after": "s3", "name": "Po starcie" }, { "id": "c2", "at": "15:00", "groups": ["orbit-speed"] } ],
  "questions": [ { "question": "@iss-rocket-thrust", "at": "06:10" }, { "question": "@iss-crew-mass", "after": "s2" } ] }
```
- `kind`: `audio` | `video` | `story` (text/slides only: segments carry `slides`/`text`, no media).
- Media: either `media` (one long file, markers by `at`) or `media` per segment (segmented, played back to back). Both
  may coexist only as "segments without media + one file" = chapters of the single file (`segments[].from`/`to`
  times) (D8).
- `checkpoints[].groups` absent = every group linked since the previous checkpoint (segments/markers up to this point).
- `questions`: narrative questions placed at a time or after a segment (they are asked there; checkpoints ask groups).

### 2.4 `worksheets`

```json
{ "ref": "@ws-iss", "name": "Misja ISS", "subject": "fizyka", "story": "markup …",
  "data": [ { "symbol": "g", "name": "przyspieszenie ziemskie", "value": 9.81, "unit": "m/s²" } ],
  "phases": [ { "id": "p1", "name": "Rozgrzewka", "purpose": "review", "intro": "markup",
    "tasks": [ { "id": "t1", "title": "Ciąg silników", "text": "markup",
      "towers": ["@t-newton"], "groups": ["newton-2nd-law"],
      "steps": [ { "label": "masa rakiety", "question": "@ws-iss-t1-m" }, { "label": "przyspieszenie", "question": "@ws-iss-t1-a" } ],
      "final": "@ws-iss-t1-f", "formula": "@ws-iss-t1-formula", "hints": ["…"], "solution": "markup …",
      "selfCheck": true, "space": 6 } ] } ] }
```
- `purpose`: `review` | `core` | `application` (colour in print and app).
- Answer schema = the referenced questions (all `scope: "worksheet"`, `owner: "@ws-iss"`): `number` with `unit`,
  `tolerance`, `relative`, `sigFigs`; `formula` = a `build` question (blocks). Nothing is authored twice: print and app
  read the same questions (D15).
- `space`: answer lines in print (default 4). `solution` prints only in the answer key.

### 2.5 `classSessions`

```json
{ "ref": "@cs-iss", "name": "Lekcja: Misja ISS", "forClass": "<class area id, optional>",
  "items": [
    { "id": "i1", "slides": ["@slide-newton"] },
    { "id": "i2", "flow": "@unit-newton", "from": "s4", "to": "s9" },
    { "id": "i3", "episode": "@ep-iss", "from": "s1", "to": "s2" },
    { "id": "i4", "worksheet": "@ws-iss", "phase": "p2" },
    { "id": "i5", "question": "@cs-iss-predict", "towers": ["@t-orbit"], "groups": ["orbit-speed"] } ] }
```
Every item may carry `towers`/`groups`/`note`; links are also derived (slides' towers, episode segment links,
worksheet task links, the question's group). Class questions are `scope: "class"` with `owner` = the session, or
`use: "lesson"` questions of the base (votes/predictions, no group needed when they have no correct answer — §SPEC 2.4).

### 2.6 Shared types (one file)

`cogita/layers/layers.ts` (foundation, pure, also bundled into Jint) exports:

```ts
export type Scope = 'base' | 'narrative' | 'worksheet' | 'class';
export const readScope: (v: unknown) => Scope;                       // absent/unknown → 'base'
export const ownerKindOf: (s: Exclude<Scope, 'base'>) => 'episode' | 'worksheet' | 'classsession';
export interface Links { readonly towers: readonly string[]; readonly groups: readonly string[]; readonly slides: readonly string[] }
export const readTime: (v: unknown) => number | null;               // 860 | "14:20" | "1:02:03" → s
export const timeText: (s: number) => string;                       // 860 → "14:20"
export interface MediaDoc { id; name; mime; duration: number | null; size: number | null; file?: PiecedRef; package?: string }
export interface PiecedRef extends MediaRef { readonly pieced: true; readonly piece: number; readonly pieces: number }
export interface Segment { id; name; media?: string; from?: number; to?: number; slides: string[]; text?: string; links: Links }
export interface Marker { id; at: number; links: Links }
export interface Checkpoint { id; after?: string; at?: number; name?: string; groups?: readonly string[] }
export interface EpisodeQuestion { question: string; at?: number; after?: string }
export interface Episode { id; ref?; name; kind: 'audio' | 'video' | 'story'; description; towers; media?: string; segments; markers; checkpoints; questions }
export type Purpose = 'review' | 'core' | 'application';
export interface SharedValue { symbol; name; value: number | string; unit?: string; note?: string }
export interface WorksheetTask { id; title; text; links: Links; steps: { label: string; question: string }[]; final?: string; formula?: string; hints: string[]; solution?: string; selfCheck: boolean; space: number }
export interface Phase { id; name; purpose: Purpose; intro?: string; tasks: WorksheetTask[] }
export interface Worksheet { id; ref?; name; subject?; story?; data: SharedValue[]; phases: Phase[] }
export type SessionItem = ({ kind: 'slides'; slides: string[] } | { kind: 'flow'; flow: string; from?: string; to?: string }
  | { kind: 'episode'; episode: string; from?: string; to?: string } | { kind: 'worksheet'; worksheet: string; phase?: string }
  | { kind: 'question'; question: string }) & { id: string; links: Links; note?: string };
export interface ClassSession { id; ref?; name; forClass?: string; items: SessionItem[] }
export const readEpisode / readWorksheet / readClassSession / readMediaDoc: (id: string, data: unknown) => …;
export const episodeJson / worksheetJson / classSessionJson / mediaJson: (x) => Record<string, unknown>; // stored shape
export interface AuthoredStamp { at: string; groups: Record<string, number>; towers: Record<string, string> } // data._authored
export const EPISODE_POSITION = (id: string) => `episode:${id}`;
```

## 3. Knowledge model — the choke points

1. **`CogitaLibrary.cards()`** (`cogita/store.ts`) is the one source of cards for every scheduler: revisions
   (`revision.ts`), reviews and due counts (`learn.ts`, `CogitaHome.tsx`, `cogitaViews.tsx`, `LandscapeView.tsx`),
   conquest runs and tower levels (`WorldRun.tsx`, `wmInput.ts` → `wmState.ts`), placement (`PlacementStep.tsx`),
   spot checks and implied knowledge (`implied.ts` via `gauge`), games and contests, lessons/units built from towers,
   offline copies, world checks, the MCP import check (`memoryBase.ts`). It now **leaves out** every question card whose
   `scope !== 'base'` and keeps them in a second list; `lib.contextCards(ownerId)` returns them for the episode player,
   the worksheet run and the class presenter only. Template cards are always `base`.
2. **Group knowledge without the cards**: each base member of a group carries `Card.bound = [{key, fingerprint}]` of the
   group's context-bound members. `variants.ts` `groupIndex` adds those keys as members and `fpOf` knows their
   fingerprints, so `groupMarks`/`groupState`/`gauge` merge their answers into the group exactly like any member's. A
   context-bound answer therefore credits the group, the towers and implied knowledge, but the card is never picked.
   `gauge` weighs members 1/n over the cards it sees (base only) — the group's state is shared, so the result is the
   same. A group without a base member keeps its bound answers out of every state (it is a `must` finding).
3. **Guard 2 — flows that name a question directly**: `FlowPlayer.tsx` `contentOfLibrary(lib, cards, context?)` and
   `pages/presentation/storyRun.tsx` return `null` for a question whose scope is not `base` unless `context.owner`
   matches (a base flow step naming a narrative question is skipped and reported, `layer.boundInBaseFlow`).
4. **Variant choice in context**: at a checkpoint the group is asked with the episode's own narrative member if one
   exists (`owner === episode`), else `pickVariant` over the base members (the same rule as everywhere) —
   `layers/contextAsk.ts` `variantFor(lib, cards, bound, group, owner)`.
5. **No correct answer** (`one`/`many` without `correct`, `predict` steps, open prompts): never recorded (as today).

## 4. Runtime

### 4.1 Asking in context (foundation, shared by all three layers)
`layers/ContextQuestion.tsx`: `CardFace` + `learner.record(card, c, {via})` + on wrong `layers/BaseHelp.tsx` (from
`layers/baseHelp.ts` `baseHelpFor(lib, card, outcome)`: the question's `explanation`, its `explain` slides, the help of
the base flow step that asks a base member of the same group for the answer's mistake tag (`onWrong.byTag`, remedial
step slides), else the base member's explain slides). The caller adds its own action (e.g. "listen again from 14:20").

### 4.2 Episode player (`episode/`)
`episodeModel.ts` (pure): timeline (segments back to back or one file with markers), `linksUpTo(t)`, checkpoint groups
(default = linked since the previous checkpoint), `pendingAt(position, episode)`, `listenAgainFor(group)` (latest
marker/segment linking the group before the current time), closing check. `EpisodePlayer.tsx`: `MediaPlayer` (speed
0.75–2, resume, Media Session metadata/actions, background audio as the platform allows — no native plugin, D22),
segment prefetch, checkpoint sheet „Sprawdź, co zostało” / „Słuchaj dalej”, timed narrative questions (pause, ask,
continue), wrong → base help + „Posłuchaj jeszcze raz od 14:20”. `story` kind shows slides/text per segment with the
same checkpoints. Heard time is shown as progress, never credit.

### 4.3 Pending queue — persisted
Stored as the learner's position `{flow: "episode:<id>", step: "<segment>@<seconds>", visited: [heard segment/marker
ids], chapters: ["asked:<group>", "cp:<checkpoint>"], done}` through `Learner.keepPosition` (`mergePosition` is
monotone: heard and asked only grow, newer step wins). Pending = groups linked by heard items and passed checkpoints −
groups asked since they were last linked, in link order (pending first, then new) — derived, so it survives closing
the app and moves between devices without a new store (D11). „Zacznij od nowa” uses `reset: true`.

### 4.4 Worksheet (`worksheet/`)
`worksheetModel.ts` (pure): phases/tasks resolved to cards (`contextCards`), step order, first failing step, self-check.
`WorksheetRun.tsx` (phone-first): one task at a time, intermediate steps each graded on its own (`checkCard`, number +
unit with `quantities.ts` conversion, tolerance, `sigFigs`), then the final value; formula from blocks (`build` form);
self-check = enter the result only, then compare with `solution`; base help on the failing step. `WorksheetPrint.tsx`:
A4, `@page` + `@media print`, purpose colours, shared data table, answer spaces; „Klucz odpowiedzi” prints separately
(solutions + intermediate values). Route `…/learn/<base>/arkusze/<ws>[/druk[/klucz]]`.

### 4.5 Class session (`classSession/`)
`Presenter.tsx`: one item at a time, the presenter advances (keys/swipe), full-screen `.cg-projector`; renders slides
(`SlideBody`), a flow range (`FlowPlayer` in lesson mode), an episode range (`EpisodePlayer` with `from`/`to`,
`mode="present"`), a worksheet phase (`WorksheetRun` read-only presenting), a class question. With `forClass` (or a class
chosen on start) „Start z klasą” creates a `lesson` session through `sessionCore.createSessionFrom` with
`LessonQuestionsPart`s of the session's class questions; votes and answers then use the existing lesson events; an
answer is recorded to a learner's progress only where the app knows the learner (account or class link — the existing
B4 path), anonymous votes never (D27). Left for later: listed in DECISIONS D28.

## 5. Media storage

- **Format** (`cogita/media/mediaSeal.ts`, pure): the RCP2 layout of `phone/shareSeal.ts` reused piece for piece
  (`piecesFor`, `pieceSpan`, 4 MiB pieces, AES-256-GCM per piece, `last` flag in the AAD) — head
  `{v:2, name, type, size, piece, pieces, duration}` sealed first. Key: the area epoch key the library already seals
  with, narrowed per file: `fileKey = HKDF(epochKey, "recreatio:v1:media-file:<fileId>")` (`core/crypto.ts` `derive`),
  AAD `aad('library', 'media-piece' | 'media-piece-last' | 'media-head', '<fileId>.<i>', Field.LibraryFile, 2)`. No
  second scheme: same AES-GCM, same epoch keys, same `library_file` row; only the per-file narrowing (so the service
  worker never holds an area key, D5).
- **Upload** (`media/mediaStore.ts`): `PUT /workspace/library/{id}/media/{fileId}/part/{n}` (n = 0 head, 1… pieces;
  retried per piece, resumable), `POST …/media/{fileId}/finish?epoch&parts` → one `.sealed` file on disk next to the
  other library files, one `library_file` row (size = sealed bytes, ≤ 500 MB per file, library quota as today),
  parts older than 24 h dropped. Backend in a new partial `backend/Api/Library/Library.Media.cs`; writers only.
- **Streaming**: `GET …/file/{fileId}` with `Range` (`PhysicalFile(enableRangeProcessing)`), also the seat and public
  sealed routes; `Accept-Ranges`/`Content-Range` exposed in CORS (`Program.cs`). The browser plays through a service
  worker `media-sw.js` (built from `src/mediaSw.ts` as its own Vite input): the page registers the file key, the sealed
  URL and the head; the worker answers `<audio>/<video>` range requests on `./media-stream/<fileId>` by fetching only
  the covering pieces with `Range`, opening them and slicing — never the whole file in memory. Without a service
  worker (old WebView, private mode): whole-file decrypt into a Blob up to 100 MB, otherwise „play needs a newer
  browser” (D6). Segmented episodes prefetch the next segment.
- **Metadata**: `duration`, `mime`, `size` measured at upload (`probeMedia(file)` via a detached media element) and
  stored in the `media` doc and the sealed head — checks validate markers without decoding.
- **Offline**: when the base has `settings.offline`, `media/mediaOffline.ts` caches sealed pieces of the episodes'
  media in Cache Storage (`rc-media-<library>`); the worker serves them from there when offline.
- **Export/import package**: `media/mediaPackage.ts` — export = store-only ZIP (`phone/zipStore.ts`) with
  `course.json` + `media/<file>` (decrypted, the owner's own copy) ; import = read ZIP (new `media/zipRead.ts`), plan
  `course.json`, upload every media file that a `media` item names by `package` (sealed in the browser), then save the
  plan with `file` filled — one save as today. A plain JSON import with `media` items lacking `file` asks for the files
  (multiple picker, matched by `package` file name). Every referenced media must exist in the base or the package and
  its head must open; otherwise the import is blocked (`importProblems`).
- **AI imports**: `start_upload` takes a ZIP too; the service reads `course.json` and the file list from it (nothing
  stored beyond memory, as today) so `check_import` reports media referenced but not contained. The media itself is
  sealed only by the owner's browser: the owner opens the same package in the app import (or BrowserUrl) (D30).

## 6. Import/export and `check_import`
`json.ts`: `LIST_OF`/`DOC_ORDER`/`WHOLE_WORLD_DOCS`/`PREFER` for the four kinds (media first, then episodes/worksheets,
class sessions last); `owner` resolved to a doc; `_authored` stamp (`AuthoredStamp`) written on save for episodes,
worksheets, sessions (groups' member counts, towers' card-set hashes); export unchanged for old bases (no new keys
when absent). Warnings/errors from `layers/layerChecks.ts` `layerProblems(lib, plan)` — the same function the world
checks call (one rule set, §7).

## 7. Checks
`layers/layerChecks.ts` (pure, in the Jint bundle) → codes `layer.boundNoOwner` / `layer.boundNoGroup` /
`layer.boundNoBase` (must), `layer.ownerMismatch` (must), `layer.markerPastEnd`, `layer.mediaMissing`,
`layer.mediaUnreadable` (must; unreadable only where the caller passes a probe result — the app probes heads, the
service knows which file rows exist), `layer.checkpointEmpty` / `layer.checkpointUnlinked` (should),
`layer.unlinked` (info), `layer.linkGone` (must), `layer.baseChanged` (should), `layer.boundInBaseFlow` (should).
`worldChecks.ts`: `question.noTower`, `question.untaught`, `question.flash`, `question.noExplainSlide`,
`question.classInTower` skip `scope !== 'base'`. `wmLines.ts`: `cardsWithoutSlide` only for towers where no slide of
the tower's unit precedes any card of the group (per group, not per question), the rest one world-level info line;
`lineStartsMid` only when the start is on the main way (help steps excluded), rest aggregated (D33, D34).

## 8. MCP and docs
`get_import_format knowledge-base` part „Warstwy” (every key, a complete small example); new guide `guide-layers`
(`templates/cogita/warstwy-AI.md`: layers, knowledge model, when to use which, migrating story units/parts/lines,
turning a concrete story question into a bound variant, what to leave); `guide-good-world`, `guide-world-map` touched;
`get_knowledge_setup` sections `media`, `episodes`, `worksheets`, `classSessions` (aliases `media`, `odcinki`,
`arkusze`, `zajecia`) with paging and `cards.scopes {counts, owners: [{owner, questions}]}`; `get_world_checks`
descriptions of new/changed codes; `check_import` as §5/§6.

## 9. Work packages

Rules for all: no commits; never `docs/`; every text through `t()` with en/de/pl; each package creates **its own
locale file** (named below) — shared locale files have one owner; comments German, docs English; pure logic in `.ts`;
run `npx tsc --noEmit -p .` (one at a time — queue) and the package's checks; re-read a shared file just before a
targeted edit and keep the edit minimal. Anything needed outside the owned files goes into the package report.

### P0 Foundation — runs FIRST, alone (~2.5k lines)
Goal: types, scope parsing, the choke point, shared context-ask UI, route stubs — so P1–P6 build against it.
- Create: `cogita/layers/layers.ts` (§2.6), `cogita/layers/baseHelp.ts`, `cogita/layers/contextAsk.ts`
  (`variantFor`, `askableIn(owner)`), `cogita/layers/BaseHelp.tsx`, `cogita/layers/ContextQuestion.tsx`,
  stubs with final props: `cogita/episode/EpisodeTab.tsx`, `cogita/episode/EpisodePlayer.tsx`,
  `cogita/worksheet/WorksheetTab.tsx`, `cogita/worksheet/WorksheetRun.tsx`, `cogita/classSession/ClassSessionTab.tsx`,
  `cogita/media/MediaPlayer.tsx`, `cogita/media/mediaStore.ts` (signatures throwing "not built"),
  `cogita/layers/layersFormat.ts` (`layersDescription = () => ''`, owned by P6 afterwards), locale
  `cogitaLayers.json`, check `frontend/scripts/app-layers-scope-check.mjs`.
- Modify (targeted): `cogita/kinds.ts` (DOC_KINDS, DOC_LABEL, question fields `scope`/`owner`/`sigFigs`),
  `cogita/cardBasics.ts` (`Card.scope`, `owner`, `bound`), `cogita/cards.ts` (`questionCard` reads them),
  `cogita/store.ts` (`cards()` split, `contextCards`, `SHARED_DOCS`), `cogita/variants.ts` (`groupIndex`, `fpOf`),
  `cogita/FlowPlayer.tsx` (`contentOfLibrary` guard + optional context), `pages/presentation/storyRun.tsx` (guard),
  `cogita/json.ts` (only what the new `DocKind`s need to compile: `LIST_OF`, `DOC_ORDER`, `docLists`,
  `WHOLE_WORLD_DOCS`), `cogita/parts.ts` + `cogita/CogitaHome.tsx` (tabs `odcinki`, `arkusze`, `zajecia`, lazy),
  `locales/*/cogitaData.json` (docKind labels), `locales/*/cogitaViews.json` (tab names).
- Exports consumed by all: §2.6 types; `lib.contextCards(owner: string): Promise<Card[]>`;
  `variantFor(lib, cards, bound, group, owner): Card | null`; `baseHelpFor(lib, card, outcome): BaseHelp`;
  `<ContextQuestion lib learner card via onDone(outcome) extra? />`; `<BaseHelp help onSlide? />`;
  stub props: `EpisodePlayer {episode, from?, to?, mode: 'learn' | 'present'}`, `WorksheetRun {worksheet, phase?, mode}`,
  `MediaPlayer {media: MediaDoc, startAt?, rate?, onTime, onEnded, kind: 'audio'|'video'}`.
- Tests: `app-layers-scope-check.mjs` — default scope; bound cards absent from `cards()`, present in `contextCards`;
  a bound right answer raises the group's state for a base member (`gaugeFromMarks`); `revision` plan, `dueUnits`,
  `oneEach`, `worldInputOf` cards, `oneVariantEach`, `contentOfLibrary` never return a bound card; existing
  `app-variants-check`, `app-implied-check`, `app-wm-placement-check`, `app-cogita-check` unchanged.

#### P0 as built (2026-12-11) — the API P1–P6 build against
Deviations from the list above are marked ⚑ (and recorded in DECISIONS D41–D49).
- `cogita/layers/layers.ts` (pure): everything of §2.6, plus `SCOPES`, `BoundScope`, `OwnerKind`, `isBoundScope(s)`,
  `scopeOfOwnerKind(k)`, `readOwner(v)`, `BoundMember {key, fingerprint}`, `isBound(card)`, `contextVia(kind, id)`
  (`episode:<id>` | `worksheet:<id>` | `class:<id>`), `EPISODE_POSITION(id)`, `readLinks(raw)`, `mergeLinks(...)`,
  `NO_LINKS`, `EpisodeKind`, `WorksheetStep`, `SessionItemBody`, `PURPOSES`, `DEFAULT_SPACE` (4), `readAuthored(raw)`.
  Readers are lenient (missing ids become `s1`/`k1`/`c1`/`p1`/`p1t1`/`i1`, bad times drop a marker, unknown `purpose` → `core`,
  unknown `kind` → `audio`); each `*Json(x)` is the stored shape (round trip `read*(id, *Json(x))` = `x`). Docs carry `ref`
  from `data._ref` and `authored` from `data._authored`. Task links = the task's own `towers`/`groups`/`slides` (+ `links`);
  segment/marker links = their `links` object; session item links = its `towers`/`groups`.
- `Card` (`cardBasics.ts`): `scope?: BoundScope` (absent = base — old cards are unchanged), `owner?: string` (doc id as
  stored), `bound?: readonly BoundMember[]` (on base members of a group with bound members). `questionCard` reads
  `scope`/`owner`; pair/sentence cards inherit them.
- `store.ts`: `cards(seed)` returns `CardSet {cards, problems, context}` ⚑ — `cards` base only, `context` all bound cards;
  `splitBound(all, problems)` (exported) does the split and the `bound` attachment; without bound questions `cards` is
  the very same list as before. `lib.contextCards(owner?, seed?)` ⚑ (no owner = every bound card, for checks/snapshots
  only). `lib.cardsFor(entity)` also returns bound cards (entry preview). A bound question gets no template cards ⚑.
  `SHARED_DOCS` += `episode`, `worksheet`, `classsession`, `media`.
- `variants.ts`: `groupIndex` adds `bound` keys, `fpOf` knows their fingerprints, new `groupSizes(cards)` (members per
  group without bound ones); `knowing.ts` `gauge` weighs 1/n with `groupSizes` ⚑ (so a topic's knowness is identical to
  the same answer on the base member).
- Guard 2: `contentOfLibrary(lib, cards, context?: FlowScope {owner?})` — `card(id)` of a bound question is `null` unless
  `context.owner === card.owner`; `storyRun.tsx` never returns a bound card.
- `layers/contextAsk.ts`: `groupKey(name)`, `askableIn(owner)(card)`, `variantFor(lib, cards, bound, group, owner,
  learner?: MarksOf | null, shown?)` ⚑ (learner/shown for `pickVariant`; group = name or `group:<name>`).
- `layers/baseHelp.ts`: `baseHelpFor(lib, card, outcome, given?)` ⚑ → `BaseHelp {explanation?, slides, tags, from:
  'question'|'tag'|'step'|'member'|'none', member?, flow?, step?}`; `baseMembers(lib, group, except?)`, `NO_HELP`.
  Tag help = chains of `show` steps behind `wrong:<tag>` / `retry:<tag>` of a step asking the card or a base member
  (expanded `onWrong.byTag` included), then the generic remedial chain behind `wrong`, then the member's `explain`.
- `layers/BaseHelpPanel.tsx` ⚑ (not `BaseHelp.tsx`: on Windows it collides with `baseHelp.ts`) exports
  `<BaseHelp help lib? onSlide? />`.
- `layers/ContextQuestion.tsx`: `<ContextQuestion lib learner card via onDone onAnswered? extra? record? head? nextLabel?
  onSlide? />`; `ContextAnswer {card, outcome, given, ms, help, recorded}`; records with `via`, `ms`, `hints`, `params`,
  `seed`, `tags` (never `about`); `record={false}` = not counted (said on screen).
- Stubs with final props: `EpisodeTab`/`WorksheetTab`/`ClassSessionTab {trail, learner, go}` (go is inside the tab);
  `EpisodePlayer {episode, from?, to?, mode, learner?, onClose?, backLabel?}`; `WorksheetRun {worksheet, phase?, mode,
  learner?, onClose?, backLabel?}`; `MediaPlayer {media, kind, startAt?, rate?, onTime, onEnded, onRate?, onReady?(MediaControls
  {play, pause, seek, time}), title?, artist?, autoPlay?}` ⚑; `media/mediaStore.ts` `uploadMedia`, `probeMedia` →
  `MediaProbe`, `mediaSource`, `mediaReadable` → `MediaState` (throw „not built"); `layers/layersFormat.ts`.
- Tabs ⚑: `odcinki`, `arkusze`, `zajecia` under „Więcej" of the Nauka for writers; readers get `odcinki`/`arkusze` only
  when the base has such docs (`CogitaHome.tsx`), lazy bundles.
- `kinds.ts`: question fields `scope` (choice base/narrative/worksheet/class), `owner` (`line` — the doc id; P5 turns it
  into `@name` on export and resolves it on import ⚑), `sigFigs` (`json`, `when` form = number; no `questionTypes.ts` change).
- `json.ts`: `LIST_OF` (`media`, `episodes`, `worksheets`, `classSessions`), `DOC_ORDER`, `docLists`, `WHOLE_WORLD_DOCS`.
  The generic doc import already stores these lists; `exportCourse` writes them (empty for old bases, D39).
- Locale `cogitaLayers.json`; `cogitaData.json` (docKind.*, question label/says/option.scope); `cogitaViews.json` tabs.
- Regenerated because the question kind changed: `templates/cogita/pytania.json`, appendices of `templates/cogita/ksiazka-AI.md`,
  `backend/Api/Library/ImportCheck.js` + `.locales.json` (P7 regenerates again). `app-cogita-check` expects the new tabs.
- Note for P5: `worldInputOf` still lists bound question entities among `entries` (they are entries, not cards — towers,
  levels, runs and placement read `cards`); flow steps naming them reach the world model as references.

### P1 Media storage — parallel (~3k)
- Create: `backend/Api/Library/Library.Media.cs`, `backend/Api.Tests/MediaChecks.cs`, `cogita/media/mediaSeal.ts`,
  `cogita/media/mediaOffline.ts`, `cogita/media/mediaPackage.ts`, `cogita/media/zipRead.ts`,
  `cogita/media/MediaUpload.tsx`, `src/mediaSw.ts`, locale `cogitaMedia.json`, `frontend/scripts/app-media-check.mjs`.
- Own (replace stubs): `cogita/media/mediaStore.ts`, `cogita/media/MediaPlayer.tsx`.
- Modify: `backend/Api/Library/Library.Cogita.cs` (Range on downloads, map the new routes), `backend/Api/Program.cs`
  (exposed headers), `backend/Api.Tests/Program.cs` (one line), `frontend/vite.config.ts` (SW input, fixed name).
- Exports: `uploadMedia(lib, file, onProgress?, signal?): Promise<MediaDoc>`; `probeMedia(file): Promise<{duration, mime, size}>`;
  `mediaSource(lib, media): Promise<{url: string; release(): void}>`; `mediaReadable(lib, media): Promise<'ok'|'missing'|'unreadable'>`;
  `packCourse(lib, course): Promise<Blob>`; `readPackage(file): Promise<{course: unknown; files: Map<string, File>}>`;
  `keepOffline(lib, media[]): Promise<void>`.
- Tests: seal/open round trip, range → pieces, head metadata, ZIP round trip (`app-media-check`); Api.Tests part
  upload/finish/quota/Range (`MediaChecks`).

### P2 Narrative layer — parallel (~3k)
- Create: `cogita/episode/episodeModel.ts`, `cogita/episode/EpisodeEditor.tsx`, `cogita/episode/CheckpointSheet.tsx`,
  `cogita/episode/episode.css`, locale `cogitaEpisode.json`, `frontend/scripts/app-episode-check.mjs`.
- Own (replace stubs): `cogita/episode/EpisodeTab.tsx`, `cogita/episode/EpisodePlayer.tsx`.
- Read only: `learn.ts`, `variants.ts`, `layers/*`, `media/MediaPlayer.tsx` (props as stubbed), `SlideView.tsx`.
- Exports: `EpisodePlayer` (props above), `pendingOf(episode, position, cards): string[]`, `listenAgainFor(...)`.
- Tests: default checkpoint groups, carried-forward order, closing check, pending from a stored position after reload,
  listen-again target, narrative-variant-else-base choice, no credit without answers.

### P3 Worksheets — parallel (~3k)
- Create: `cogita/worksheet/worksheetModel.ts`, `cogita/worksheet/WorksheetPrint.tsx`, `cogita/worksheet/WorksheetEditor.tsx`,
  `cogita/worksheet/worksheet.css`, locale `cogitaWorksheet.json`, `frontend/scripts/app-worksheet-check.mjs`.
- Own (replace stubs): `cogita/worksheet/WorksheetTab.tsx`, `cogita/worksheet/WorksheetRun.tsx`.
- Modify (targeted): `cogita/check.ts` (`sigFigs` in `checkNumber`), `cogita/cards.ts` (`sigFigs` into the number
  `AnswerSpec` — one line, after P0), `worldmap/wmPaths.ts` (step `{worksheet}`/`{episode}` — small, also used by P2).
- Tests: tolerance (abs/relative), km vs m and prefixes, sig figs, step-by-step grading and first failing step,
  self-check flow, print model (phases, key separate).

### P4 Class layer — parallel (~1.5k)
- Create: `cogita/classSession/sessionModel.ts`, `cogita/classSession/Presenter.tsx`,
  `cogita/classSession/SessionEditor.tsx`, `cogita/classSession/classSession.css`, locale `cogitaClassSession.json`,
  `frontend/scripts/app-class-layer-check.mjs`.
- Own (replace stub): `cogita/classSession/ClassSessionTab.tsx`.
- Read only: `sessionCore.ts`, `lesson/lessonTally.ts`, `classes/*`, `EpisodePlayer`/`WorksheetRun` (stub props).
- Tests: item links derived, order/advance, class-question parts for a lesson session, anonymous never recorded.

### P5 Import/export and checks — parallel (~3.5k)
- Create: `cogita/layers/layerChecks.ts`, `cogita/layers/layersImport.ts`, `frontend/scripts/app-layers-checks-check.mjs`,
  fixtures `frontend/scripts/fixtures/layers-sample.json` (tiny world: 2 towers, 1 episode, 1 worksheet, 1 session, media
  items without files) and `layers-broken.json`.
- Own (after P0): `cogita/json.ts`, `cogita/worldChecks.ts`, `worldmap/wmLines.ts` (the two codes), `importCheck/knowledge.ts`,
  locales `worldChecks.json`, `cogitaWorld.json` (issue texts).
- Modify: `cogita/ImportReviewPanel.tsx` / `cogita/CogitaJson.tsx` (package ZIP and media picker, calling P1's
  `readPackage`/`uploadMedia`), `cogita/WorldChecksPanel.tsx` (pass media probe results), `frontend/scripts/app-wm-model-check.mjs`
  and `app-world-checks-check.mjs` (adjust to narrowed codes), `backend/Api.Tests/WorldChecksChecks.cs`, `ImportCheckChecks.cs`.
- Exports: `layerProblems(lib, plan, media?: Map<string, 'ok'|'missing'|'unreadable'>): Issue[]`, `layerFindings(lib, cards, media?)`.
- Also: the one line `${layersDescription()}` in `courseDescription` (P6's function; until P6 lands, a stub returning `''`
  in `layers/layersFormat.ts` created by P0).
- Tests: every new code fires on `layers-broken.json`; `layers-sample.json` gives no `layer.*`/`question.*` finding for
  bound questions; old exports import unchanged (existing `app-import-check`, `app-json-check`); `cardsWithoutSlide`
  counts drop on the fixture world; Science-scale `app-world-checks-scale-check` still passes.

### P6 MCP, format text and guides — parallel (~2.5k)
- Own: `locales/*/cogitaDataFormat.json`, new `cogita/layers/layersFormat.ts` (`layersDescription(): string`, the part
  „Warstwy” with its example — P5 adds the one call `${layersDescription()}` to `courseDescription` in `json.ts`, D36),
  `templates/cogita/warstwy-AI.md` (new),
  `templates/cogita/dobry-swiat-AI.md`, `templates/cogita/weltkarte-AI.md`, `frontend/scripts/import-formats.mjs`,
  `aiAccess/aiSnapshot.ts` (`cards.scopes`), `backend/Api/Library/AiMcp.cs` (`SetupKeys`, descriptions),
  `backend/Api/Library/AiMcp.WorldChecks.cs` (code descriptions, file-row media state), `AiMcp.ImportCheck.cs` +
  `AiMcp.Upload.cs` (ZIP package listing), `backend/Api.Tests/AiAccessChecks.cs`.
- Tests: `app-ai-snapshot-check` (scopes), `app-import-registry-check` after regeneration, Api.Tests (setup sections,
  ZIP listing).

### P7 Integration — last
Regenerate `node scripts/import-formats.mjs` and `node scripts/import-check-bundle.mjs`; `npm run app:check` (all checks,
i18n ratchet), `vite build`, `dotnet build recreatio.sln`, `Api.Tests`, `Kernel.Tests`; fix regressions; load the
sample fixture through the import (episode, worksheet, session), and load Science / Pismo Święte / Literatura exports
(if present under `frontend/scripts/fixtures` or scratch) for unchanged scheduling and reduced findings; write
`documentation/cogita-layers/SUMMARY.md`, short as-built lines in `documentation/COGITA.md`, `ARCHITECTURE.md` (cogita
row), `JSON.md`, `MCP.md`.
