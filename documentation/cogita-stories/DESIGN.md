# Cogita story episodes on flows — design (2026-12-13)

Section 0 of [SPEC.md](SPEC.md), the data shapes, the work packages and the P0 API. Judgement calls: [DECISIONS.md](DECISIONS.md)
(S1…). Paths are relative to `frontend/src/app/cogita/` unless they start with `backend/`, `frontend/`, `templates/`,
`documentation/`. The previous build this one extends: [../cogita-layers/DESIGN.md](../cogita-layers/DESIGN.md) (episodes,
media, `layer.*` checks, scope/owner, ZIP import).

**No migration.** Everything is data of existing doc kinds (`flow`, `episode`, `media`) and entity data; learner state uses the
existing `position` batches. Highest migration stays `0146_cogita_contest.sql`.

## 0. What exists (verified in the code, 2026-12-13)

| Spec believes | Found | Consequence |
|---|---|---|
| Flow graph `nodes`/`edges`, steps `show line expand opening question choice chapters condition set review detour` | yes — `flow.ts` `STEP_TYPES` (+ `scene subflow each handoff chapterEnd restart explore end return`). A step is a `GraphNode {id, type, x, y, config}`; **everything a step carries is in `config`** (free keys survive import/export) | new step keys go into `config`; no new step type |
| step `predict` | **no such step type**: a prediction is `{"type": "question", "config": {"predict": true}}` (`modes.ts` `isPredict`); it never records | "predict step" in this spec = question step with `predict: true` |
| exits `right wrong wrong:<tag> partial` | yes (+ `rightOnRetry`, `pick:<i>`, `retry`, `onWrong` shorthands expanded by `adaptive.ts` `expandAdaptive`) | reaction slides = ordinary `show` steps behind those exits |
| `look` `dialogue`, `scenes` | `LOOK_TYPES` has them; the player renders `dialogue` like `reading` (only `slides`/`cards`/`reading` classes) | unchanged |
| `narrators` with portrait + name above the step | **not shown any more**: `FlowPlayer.tsx` (2026-11-05, owner: „remove completely") — narrators only act in presentations. A `line` step shows a `Bubble`: `character` entity (portrait = its first image *media field*, a `MediaRef`) + `of` (a knowledge entry holding the sentence) | per-step speaker did not exist for `show` → new step key `speaker` (S3) |
| `graphics`/`drawing` with transitions | yes (`slideGraphics.ts`, `WithSlideDrawing`, `transition`, `drawingAt`) | images sit next to them |
| flows backed by a presentation storyboard | yes (`presentation`, `PresentationInNauka`) | episode flows are ordinary graphs (S9) |
| learner's place persisted (step, visited, chosen ways, done) | `learn.ts` `FlowPosition {flow, step, visited (first-visit order), chapters, at, done, goals, inside, ref, sig}` per flow id, written by `FlowPlayer` 200 ms after a step, merged monotonically (`mergePosition`). **Chosen ways are not stored** — `visited` + `runningStory.ts` replays. No second within a step | the episode position `episode:<id>` keeps `"<step>@<second>"` (§2.6) |
| episodes `audio/video/story`, segments, markers, checkpoints, carry-forward, timed questions | yes — `layers/layers.ts` `Episode`, `episode/episodeModel.ts` (timeline over segments), `EpisodePlayer.tsx`, `CheckpointSheet.tsx`; position `episode:<id>` with `p:<event>` / `asked:<group>@<event>` in `chapters` | flow episodes re-express the timeline as "walked steps" (§3.3) |
| narrative questions never asked outside the episode | yes — `store.ts` `cards()` leaves them out; `FlowPlayer.tsx` `contentOfLibrary(lib, cards, {owner})` is guard 2 | an episode flow passes `{owner: episode}` |
| `layer.boundInBaseFlow` | yes, `layers/layerChecks.ts` (should) — and the step is skipped | P0: not for the flow's own episode (§3.2) |
| media audio/video encrypted, chunked, streamed, offline, ZIP | yes — `media/` (RCP2 pieces, `media-sw.js` range streaming, `mediaOffline.ts`, `mediaPackage.ts` + `zipRead.ts`), `backend/Api/Library/Library.Media.cs` (no mime restriction) | reused for images |
| raster images as media | **partly**: `readPieced` accepts `type: "image"`, `mediaTypeOf('image/*') = 'image'`, the backend stores any file — but the extension table (`mediaStore.ts` `mimeOf`) knows no image, `probeMedia` skips images, there is **no renderer for an image media doc**, no SVG sanitizing, `layersImport.ts` `EXT` has no image extensions, `mediaOffline` caches only episode media. Images exist elsewhere as `MediaRef` files (`files.ts`, one sealed blob ≤ 50 MB): `show.config.media` and entity media fields, drawn by `ui.tsx` `MediaView` — not fillable from a ZIP | images become media docs (P1); `MediaRef` images keep working |
| world checks assume a self-study path | `worldChecks.ts` iterates `worldInputOf(lib).flows` — **every flow, not only lines**: `checkRuns` (`path.slidesInRow/questionsInRow/longClosing/noQuestions`), `path.noOpening` (flows with `unit`), `path.wrongSameAsRight`, `path.helpRepeatsMain`, `fork.*`, `mistakeTag.noHelp`; `path.severalTowers`/`line.ticket` over `linesOf` lines (flows with `unit` + what they call). The map (`mapCore.ts`) filters `flowFitsMode`; `wmGraph`, `exploreModel`, `subWorld`, `placementWorld`, `lessonWorld`, `wmExport` all read `worldInputOf(…).flows` | **choke point = `worldmap/wmInput.ts` `flowsOf`** (P0 drops episode flows there) |
| — | `FlowPlayer` silently skips a question the learner knows (Prompt 10, `skipStep`) | would cut story dialogues: off in episode flows (P0) |
| — | the import already resolves `@name` in any step `config` key (a step `"audio": "@w/m/a1"` is stored as the media doc id) and exports it back as `@name`; `episode.flow` resolves through `PREFER.flow` | P4 adds `PREFER` entries only to disambiguate (`audio/music/video/image` → media) |
| — | segment-only rules in `layerChecks.ts` (checkpoint `after` must be a segment, an `audio` episode needs `media`) | P0 branches flow episodes out (P4 adds their own rules) |
| — | no VTT, no sync, no music layer, no listen mode anywhere | new |

## 1. What is extended, what is new — onto files

| Spec | Where | Package |
|---|---|---|
| §1 binding `episode.flow`, `use: "episode"`, not a tower path | `layers/layers.ts` (`Episode.flow`), `flow.ts` (`use: 'episode'`, no `unit`), `modes.ts` `flowFitsMode`, `worldmap/wmInput.ts` `flowsOf`, `story/storyCore.ts` | P0 ✓ |
| §1 narrative questions allowed in their episode flow | `story/storyCore.ts` `askableInFlow`; `layers/layerChecks.ts` (no `boundInBaseFlow`); `FlowPlayer.tsx` guard via `contentOfLibrary(…, {owner})`, no silent skip | P0 ✓ |
| §1 links from steps, checkpoints `after: <step>`, listen-again → latest linking step | `story/storyCore.ts` `stepLinks`, `walkGroups`, `latestLinkingStep`; player: `episode/` | P0 ✓ / P3 |
| §1 place + second | episode position `episode:<id>` `"<step>@<second>"` (`storySpotOf/Text`); flow place = the flow's own position | P0 ✓ / P3 |
| §2 step media keys, speaker | `story/storyCore.ts` `readStepMedia`; rendering in `FlowPlayer.tsx` + `story/StoryStage.tsx` | P0 ✓ / P2 |
| §2 images as media, SVG sanitized, offline, ZIP | `media/mediaStore.ts`, `media/MediaImage.tsx`, `media/svgClean.ts`, `media/mediaOffline.ts`, `layers/layersImport.ts` `EXT` | P1 (+P4 for EXT) |
| §2 music layer, ducking, one long file | `media/storyAudio.ts` (engine), `longFileSpans` (P0), player use in P2 | P1 / P2 |
| §3 sync inline + VTT, matching | `story/sync.ts` (complete in P0); karaoke `story/Karaoke.tsx` | P0 ✓ / P2 |
| §4 read/listen modes | `FlowPlayer.tsx`, `story/listenModel.ts`, `story/StoryStage.tsx` | P2 |
| §5 import (ZIP with VTT), `check_import` | `json.ts`, `layers/layersImport.ts`, `CogitaJson.tsx`/`ImportReviewPanel.tsx`/`importReview.ts`, `importCheck/knowledge.ts`, `backend/Api/Library/AiMcp.Upload.cs`/`AiMcp.ImportCheck.cs` | P4 |
| §6 checks | new `layers/storyChecks.ts`, called from `layerChecks.ts` (import + world checks + MCP — one implementation) | P4 |
| §7 MCP | `layers/layersFormat.ts`, `templates/cogita/warstwy-AI.md`, new `templates/cogita/opowiesci-AI.md`, `scripts/import-formats.mjs`, `aiAccess/aiSnapshot.ts`, `backend/Api/Library/AiMcp.cs` | P5 |
| §8 „Sowa z rysą" | `story/storyExample.ts`, `frontend/scripts/fixtures/sowa-z-rysa/` | P6 |

## 2. Data shapes (course JSON `recreatio.cogita.course`)

### 2.1 Episode bound to a flow
```json
{ "ref": "@sowa/ep", "name": "Sowa z rysą", "kind": "story", "towers": ["@sowa/t/wapien", "@sowa/t/gips"],
  "flow": "@sowa/f/opowiesc", "pause": 1.2,
  "checkpoints": [ { "id": "c1", "after": "jaskinia-koniec", "name": "Po jaskini" }, { "id": "c2", "after": "tablica-4", "groups": ["wapien-hcl"] } ],
  "media": "@sowa/m/calosc", "syncFile": "media/sowa-calosc.vtt" }
```
- `flow` (new): the episode plays this flow instead of segments; `segments`/`markers` are then ignored (S5). It is the source of
  truth; the flow may additionally say `"use": "episode"` (also `odcinek`/`folge`) — a marked flow is an episode flow even
  unbound, and its `unit` is ignored.
- `checkpoints[].after` names a **step id** of the bound flow (a segment id in segment episodes — unchanged). `at` is not used.
  `groups` absent = every group the walked steps linked since the previous checkpoint of the walk.
- `questions` (timed) are not used by flow episodes: the flow's question steps ask (S6).
- `media` + `sync`/`syncFile` (optional): ONE long recording; each step then has `"at": "m:ss"`; a step plays
  [its `at`, the next larger `at` of any step) — `longFileSpans`. The episode-level `sync`/VTT has cue times on the long file.
- `pause` (new, seconds 0–10): pause between steps in listen mode.
- `kind`: `story` (read first) or `audio` (listen first, audio expected on steps — info check) — `video` behaves like `audio`.

### 2.2 Flow step keys (in `config`; also on the slide entry a step shows)
```json
{ "id": "jaskinia-1", "type": "show", "config": { "of": "@sowa/s/jaskinia-1",
  "audio": "@sowa/m/s01", "music": "@sowa/m/jaskinia-tlo", "image": "@sowa/m/img-jaskinia", "alt": "Klasa w jaskini z latarkami",
  "video": "@sowa/m/film-krople", "speaker": "@sowa/p/narrator",
  "sync": [ { "t": [0.0, 2.4], "text": "Klasa stoi w Jaskini Łokietka." }, { "t": [2.4, 5.1], "text": "Przewodnik świeci latarką." } ],
  "syncFile": "media/sowa-01.vtt", "at": "3:12",
  "links": { "towers": ["@sowa/t/wapien"], "groups": ["krasy"], "slides": [] } } }
```
| key | on | meaning |
|---|---|---|
| `audio` | show, line, expand, opening, question, choice (incl. `predict`), any | narration/dialogue clip of the step; on a question/choice the question read aloud |
| `music` | any | background music from here on until another `music` or `"music": null` (`musicAfter`); ducked under narration |
| `video` | show/line | a video inside the slide |
| `image` + `alt` | show/line/choice-with-`of` | raster/SVG image media; `alt` required (should) |
| `sync` | show/line (and questions with `audio`) | spans `{t:[from,to], text}` in seconds of the step's audio (of the long file in one-file mode) |
| `syncFile` | same | VTT in the package; the import reads it into `sync` (S7) and keeps `syncFile` as provenance |
| `at` | any | start of the step in the episode's long recording |
| `speaker` | any | entry (a character of the story) shown with name + portrait above the step; portrait = its `image` data key (a media `@name`, S3) or its first image media field |
| `links` | any | explicit `{towers, groups, slides}` in addition to the derived links |

Step precedence: the step's key wins over the same key on the slide entry; `at` and `links` only from the step
(`readStepMedia(config, slideData)`).

### 2.3 Media items — images
`media: [{ "ref": "@sowa/m/img-jaskinia", "name": "Jaskinia", "mime": "image/webp", "package": "media/jaskinia.webp" }]` —
mimes `image/png`, `image/jpeg`, `image/webp`, `image/svg+xml` (sanitized in the browser before sealing, P1). Sealed, pieced,
offline and packaged exactly like audio (`IMAGE_MIMES`, `mediaKindOf`). `duration` null for images.

### 2.4 VTT
Standard WebVTT (`WEBVTT` header, optional cue ids and settings, `NOTE`/`STYLE`/`REGION` skipped, `<v Name>`/`<b>`… tags
stripped, multi-line cues joined with a space). Times `hh:mm:ss.mmm` or `mm:ss.mmm`. `parseVtt` → `{cues, errors[{line,
reason: header|time|empty}]}`. Errors are import warnings/`story.vtt` findings, never block playback.

### 2.5 Characters
Ordinary entries of the story's own kind (e.g. „Postać" with `imie`, `opis`), imported with the story, optional `"image":
"@media"` in their data (portrait). No registry (SPEC boundary). `line` steps keep using `character`; `speaker` works on every step.

### 2.6 Persistence of "second within step"
- The flow place stays the flow's own `FlowPosition` (step, visited, chapters, inside, sig) written by `FlowPlayer`.
- The episode keeps `FlowPosition {flow: "episode:<id>", step: "<flowStep>@<second>", chapters: ["p:cp:<id>", "asked:<group>@<step>"], done, ref: "episode:<lasting>"}`
  — the same position kind the segment episodes use (only `step` holds a flow step id). On resume: if the flow position's
  step equals the spot's step, playback starts at `second`, else at 0. Written by the episode player (P3) at most every 15 s
  while playing and on every step/answer/pause (as today). `mergePosition` unions `chapters` (passed/asked only grow).
- Re-importing a corrected audiobook keeps ids (lasting names) → positions stay; a step whose audio changed simply starts at
  `second` of the new file (clamped by the player).

### 2.7 Listen mode in the flow player
One `FlowPlayer` for both modes (S8). Mode per device (`localStorage`), switchable at any moment without losing the run.
- **Read**: today's player + image/video/speaker, music toggle, karaoke text when `sync` exists (tap a sentence → play from
  its start).
- **Listen**: on entering a step: play its audio clip (or its long-file span) from `second`, music layer (`musicAfter`) ducked,
  current span highlighted + scrolled into view (`spanAt`); on clip end: wait `episode.pause` (default 1 s) then `go('next')`.
  On interaction steps (`isInteractionStep`: question incl. predict, choice, chapters, review, explore, detour) play their audio,
  then wait for the answer/tap; after the answer continue along the chosen exit (reaction slides are ordinary steps). A step
  without audio shows its text and waits for „Dalej" (no TTS). `paused` (checkpoint sheet) stops everything. Speed 0.75–2,
  back 10 s, Media Session (title = episode, artist = speaker) and background audio as far as the web platform allows.

## 3. Rules at the choke points (P0, built)

1. **Not a tower path**: `worldmap/wmInput.ts` `flowsOf` skips `isEpisodeFlow(episodeBindingsOf(lib), id)` → no world-map
   line, no unit path, no tower completion/conquest, no `path.*`/`line.*`/`fork.*`/`mistakeTag.*` from `worldChecks.ts`,
   nothing in explore/subWorld/placement/lesson worlds/AI landscapes. `readFlow` drops `unit` of a `use: "episode"` flow and
   `flowFitsMode` is false for it. `layers/baseHelp.ts` does not take help slides from episode flows.
2. **Narrative questions in their flow**: `askableInFlow(question, flowId, bindings)`; `layerChecks.ts` reports
   `layer.boundInBaseFlow` only for bound questions the flow's episode does not own (another episode's question in an episode
   flow is still reported there until P4's `story.otherOwner` takes it over). `question.untaught/noTower/flash` already skip
   bound questions. In the player the caller passes `contentOfLibrary(lib, cards, {owner: episode.id})`.
3. **Checkpoints by steps**: groups = `walkGroups(episode, cp, walked, linksOf)`; listen-again = `latestLinkingStep(walked,
   group, linksOf, towers)` then `FlowPlayer jumpTo={{step, at: Date.now()}}`. Carry-forward/closing check unchanged in
   meaning (P3 re-expresses `episodeModel.ts` pending/asked over walked steps; `p:cp:<id>`, `asked:<g>@<step>`).
4. **Segment episodes unchanged**: everything above only applies when `episode.flow` is set (`isFlowEpisode`); `layerChecks.ts`
   keeps the segment rules for them; old flows without `use: "episode"` and without a binding behave exactly as before
   (checked: same flows, lines, findings — `app-story-core-check` §5, and the existing suites).

## 4. Work packages (run in parallel after P0; DISJOINT ownership)

Common rules: [AGENT-RULES.md](AGENT-RULES.md). Each package: its own locale file (en/de/pl), its own check script, append
decisions as `P<n>-<k>` in DECISIONS.md, report what another package must do. A file not listed as owned: read only.

### P1 — Media: images, music, one long file (≈4k lines to read)
- **Own**: `media/mediaStore.ts` (image + `.vtt`/`.svg` extensions in `mimeOf`, `probeMedia` for images: width/height optional),
  `media/MediaImage.tsx` (replace stub: sealed image via `mediaSource`/blob, `alt`, missing → alt text, `loading="lazy"`),
  new `media/svgClean.ts` (sanitize SVG before sealing: no script/foreignObject/on*/external href), `media/MediaUpload.tsx`
  (accept images), `media/mediaOffline.ts` (cache all `episodeMediaRefs` of flow episodes), `media/storyAudio.ts` (replace
  stub: two `<audio>` channels, ducking, long-file clip end at `to`, rate, Media Session, background), `media/MediaPlayer.tsx`,
  `media/mediaPackage.ts`, `media/zipRead.ts`, `media/mediaSeal.ts`, `media/media.css`, `frontend/src/mediaSw.ts`,
  `backend/Api/Library/Library.Media.cs` (only if needed), `backend/Api.Tests/MediaChecks.cs`, locale `cogitaMedia.json`,
  `frontend/scripts/app-media-check.mjs`, new `frontend/scripts/app-story-media-check.mjs`.
- **Builds on**: `story/storyCore.ts` (`IMAGE_MIMES`, `mediaKindOf`, `episodeMediaRefs`, `mediaDocOf`), `layers/layers.ts` `MediaDoc`.
- **Final API** (stubs by P0): `createStoryAudio(lib, events): StoryAudio`, `<MediaImage media alt className? />`.
- **Must not touch**: `FlowPlayer.tsx`, `episode/*`, `json.ts`, `layers/*`, `story/*`.
- Check: `app-story-media-check` (SVG sanitizer cases, image mime/extension table, long-file clip bounds, music state transitions
  with a fake `HTMLAudioElement`), `app-media-check` still passes.

### P2 — Story stage and listen mode in the flow player (≈5k)
- **Own**: `FlowPlayer.tsx` (after P0's wiring), `story.css`, new `story/StoryStage.tsx` (speaker head, image/video, karaoke
  text, mode switch, music toggle, speed, −10 s), new `story/Karaoke.tsx`, new `story/listenModel.ts` (pure: what to play on a
  step, when to advance, music after each step, resume second), new `story/stage.css`, new locale `cogitaStory.json`, new
  `frontend/scripts/app-story-listen-check.mjs`.
- **Builds on**: `StoryPlay` prop (P0: `episode`, `onStep` wired, no silent skip; P2 wires `paused`, `mode`, `second`,
  `onSecond`, `onMode`), `readStepMedia`, `isInteractionStep`, `musicAfter`, `longFileSpans`, `mediaDocOf`, `sync.ts`
  (`matchSync`, `spanAt`, `spansWithin`), P1 stubs `createStoryAudio`/`MediaImage`. Slide text for matching: `slideText.ts`
  (read only). Listen/Read also for a plain flow whose steps carry `audio` (without second persistence, S8).
- **Must not touch**: `episode/*`, `media/*`, `story/storyCore.ts`, `story/sync.ts` (ask P0-owner via DECISIONS), `json.ts`.
- Check: `app-story-listen-check` (listen model: auto-advance after clip + pause, stop at question/choice/predict, continue
  along exit after answer, music start/continue/stop, long-file span, resume second, karaoke span placement from `matchSync`).

### P3 — Episodes played through flows (≈4k)
- **Own**: `episode/EpisodePlayer.tsx` (flow mode: mounts `FlowPlayer` with `contentOfLibrary(lib, cards, {owner})`,
  `gate={false}`, `story={…}`; checkpoint sheet after `after` steps, carry-forward, closing check at the flow's end,
  listen-again → `jumpTo`; keeps `episode:<id>` position with `"<step>@<second>"`), `episode/episodeModel.ts` (walked-steps
  variant of pending/asked/offer/closing), `episode/episodeLib.ts`, `episode/EpisodeTab.tsx`, `episode/EpisodeEditor.tsx`
  (choose the flow, checkpoints by step), `episode/CheckpointSheet.tsx`, `episode/episode.css`, locale `cogitaEpisode.json`,
  `frontend/scripts/app-episode-check.mjs`, new `frontend/scripts/app-story-episode-check.mjs`. Targeted rule: in
  `CogitaHome.tsx` only the flows list (line with `readUse(e.data.use) !== 'lesson'`) — an episode flow opens its episode.
  `classSession/Presenter.tsx` only if a flow episode range needs a prop (from = start step).
- **Builds on**: `FlowPlayer` `story` prop, `walkGroups`, `checkpointsAfter`, `latestLinkingStep`, `flowStepLinks`,
  `lookupOfLib`, `storySpotOf/Text`, `episodeMediaRefs`, `isFlowEpisode`.
- **Must not touch**: `FlowPlayer.tsx` (props only), `media/*`, `json.ts`, `layers/*`.
- Check: `app-story-episode-check` (pending over walked steps, explicit/derived checkpoint groups, carry-forward after a skipped
  checkpoint, closing check, listen-again target, position round trip with second, segment episodes unchanged).

### P4 — Import, `check_import` and the checks of §6 (≈6k)
- **Own**: `json.ts` (`PREFER` `audio/music/video/image` → `media`; `alt` free text; flow problems that only make sense for
  tower paths skipped for episode flows), `layers/layersImport.ts` (image `EXT`; VTT from the package → step/episode `sync`,
  re-import replaces sync in place), `layers/layerChecks.ts` (call `storyFindings`; replace `boundInBaseFlow` for episode flows by
  `story.otherOwner`), new `layers/storyChecks.ts`, `worldChecks.ts` (only if a call is needed), `importCheck/knowledge.ts`,
  `CogitaJson.tsx`, `ImportReviewPanel.tsx`, `importReview.ts`, locales `worldChecks.json`, `cogitaData.json`,
  `backend/Api/Library/AiMcp.Upload.cs` + `AiMcp.ImportCheck.cs` (keep `.vtt` texts of a ZIP and give them to the check),
  `backend/Api.Tests/ImportCheckChecks.cs`, `WorldChecksChecks.cs`, new `frontend/scripts/app-story-checks-check.mjs`, fixture
  `frontend/scripts/fixtures/story-broken.json`.
- **Codes** (`story.*`, one implementation for import preview, `check_import`, `get_world_checks`): must — `story.flowMissing`
  (episode.flow does not resolve), `story.unreachable`, `story.choiceNoWayOn` (every option loops back to the choice),
  `story.otherOwner`, `story.checkpointStep` (after names no step), `story.mediaMissing`/`story.mediaUnreadable` (or the
  existing `layer.media*`), `story.pastEnd` (`at`/sync past the medium's end), `story.syncOrder`; should — `story.imageNoAlt`,
  `story.longListening` (audio episode: > ~6 min of audio without question/choice/predict), `story.wrongNowhere`,
  `story.syncUnmatched` (per unmatched span), `story.vtt`, `story.mediaKind` (an image under `audio` …); info —
  `story.noAudio`, `story.musicNeverStops`, `story.branchNoRejoin`. Tests prove findings on `story-broken.json` and none on
  intentional structures (dead-end choice returning, retry loops with a counter, reaction slides, rejoining branches).
- **Builds on**: `storyCore.ts` (all), `sync.ts` (`parseVtt`, `matchSync`, `syncIssues`), slide text via `slideText.ts`.
- **Must not touch**: `FlowPlayer.tsx`, `episode/*`, `media/*` (P1 owns `mediaPackage.readPackage` — it already returns every
  file of the ZIP incl. `.vtt`), `story/*`.

### P5 — MCP: format, setup, guides (≈4k)
- **Own**: `layers/layersFormat.ts` (section "Episode flows and media on slides" with every key + small example),
  locale `cogitaDataFormat.json`, `templates/cogita/warstwy-AI.md` (an episode can be a flow), new
  `templates/cogita/opowiesci-AI.md` (`guide-stories`, SPEC §7.3 — CRLF/LF as the other guides), `frontend/scripts/import-formats.mjs`
  (register `guide-stories` and `example-story` = `STORY_EXAMPLE` from `story/storyExample.ts`), `aiAccess/aiSnapshot.ts`
  (episodes show `flow`; flows `use`; per-episode media summary: steps with/without audio, sync coverage, total duration),
  `backend/Api/Library/AiMcp.cs` (descriptions, setup keys), `AiMcp.WorldChecks.cs` (code descriptions), `backend/Api.Tests/AiAccessChecks.cs`,
  `frontend/scripts/app-layers-format-check.mjs`, `app-ai-snapshot-check.mjs`.
- **Must not touch**: `story/storyExample.ts` (P6), `json.ts`, players.

### P6 — „Sowa z rysą" (≈2k to read, much to write)
- **Own**: `story/storyExample.ts` (`STORY_EXAMPLE`, the complete course.json, Polish), `frontend/scripts/fixtures/sowa-z-rysa/`
  (course.json written from `STORY_EXAMPLE`, placeholder PNG images, a short demo audio for the first two slides + their VTT),
  new `frontend/scripts/make-story-package.mjs` (builds the ZIP into a given folder), new `frontend/scripts/app-story-example-check.mjs`.
- Contents per SPEC §8: 2–3 towers with base questions (every narrative group has a base member), characters (Jan, Adrian,
  Piotrek, Pan Zenon, Lisek, pani Nowak, przewodnik, wujek Staszek, mama Adriana, policjant, narrator), slides, narrative
  questions (`owner` = the episode), the episode flow (`use: "episode"`) with the 10 interaction beats, the episode with
  `flow` and checkpoints `after`, media items. Retry = `wrong` → help slide → back, counted with a value; second failure →
  resolve slide; dead ends return to the choice.
- **Check**: imports through `memoryBase` without errors; `storyFindings` (once P4 lands; until then `layerFindings`) gives no
  must; every narrative question reachable; VTT parses and matches the first two slides.
- **Must not touch**: everything outside the owned files.

### P-integration (last, alone)
Regenerate `node scripts/import-formats.mjs` (→ `ImportFormats.json`, `ksiazka-AI.md` appendices) and
`node scripts/import-check-bundle.mjs` (→ `ImportCheck.js`; until then `app-import-registry-check` fails "older than the app");
`npm run app:check`, `npx tsc`, `npm run app:i18n`, `vite build` to a scratch folder, `dotnet build recreatio.sln`,
`dotnet run --project Api.Tests`, `Kernel.Tests`; compare existing worlds before/after (`templates/cogita/przyklad-*.json`,
`fixtures/layers-sample.json`, `LAYERS_EXAMPLE`, scale check): same cards, lines and finding counts; import the Sowa ZIP
through `memoryBase`; write `SUMMARY.md`; short as-built lines in `documentation/COGITA.md`, `ARCHITECTURE.md`, `JSON.md`, `MCP.md`.

## 5. P0 as built (2026-12-13) — the API the packages build against

**`story/sync.ts`** (pure, no imports — `layers.ts` reads episode spans through it):
```ts
export interface SyncSpan { readonly t: readonly [number, number]; readonly text: string }
export function readSyncTime(v: unknown): number | null;          // 2.4 | "0:02.400" | "00:00:02.400"
export function readSync(raw: unknown): SyncSpan[];               // lenient; also {from,to,text}
export const syncJson: (spans) => Record<string, unknown>[];
export type VttErrorReason = 'header' | 'time' | 'empty';
export interface VttError { readonly line: number; readonly reason: VttErrorReason }
export interface VttResult { readonly cues: readonly SyncSpan[]; readonly errors: readonly VttError[] }
export function parseVtt(text: string): VttResult;
export function vttTime(seconds: number): string;                  // "00:00:02.400"
export const syncToVtt: (spans) => string;
export interface SyncPlace { readonly span: number; readonly from: number; readonly to: number }   // char offsets in the text
export interface SyncMatching { readonly matched: readonly SyncPlace[]; readonly unmatched: readonly number[] }
export function matchSync(text: string, spans: readonly Pick<SyncSpan, 'text'>[]): SyncMatching;   // in order, letters+digits only, case-folded
export type SyncIssueReason = 'order' | 'reversed' | 'pastEnd';
export interface SyncIssue { readonly span: number; readonly reason: SyncIssueReason }
export function syncIssues(spans, duration: number | null): SyncIssue[];   // 0.1 s slack at the end
export function spanAt(spans, at: number): number;                 // -1: none
export const spansWithin: (spans, from: number, to: number | null) => SyncSpan[];
```

**`story/storyCore.ts`** (pure; imports `layers.ts`, `schema.ts`, `modeWords.ts`, `sync.ts`):
```ts
export { isEpisodeUse };                                           // "episode" | "odcinek" | "folge" (from modeWords.ts)
export interface DocLike { readonly id: string; readonly data: Readonly<Record<string, unknown>> }
export interface EpisodeBindings { byFlow: Map<flow, episode[]>; byEpisode: Map<episode, flow>; marked: Set<flow>; unresolved: Map<episode, ref> }
export const NO_BINDINGS: EpisodeBindings;
export function episodeBindings(episodes: readonly DocLike[], flows: readonly DocLike[], byRef?: (name: string) => string | undefined): EpisodeBindings;
export const isEpisodeFlow: (b, flowId) => boolean;               // bound or marked
export const episodesOfFlow: (b, flowId) => readonly string[];
export function episodeBindingsOf(lib): EpisodeBindings;           // memo per store + revision
export const isFlowEpisode: (e: Pick<Episode, 'flow'>) => boolean;
export function askableInFlow(q: { scope?: string; owner?: string }, flowId: string, b: EpisodeBindings): boolean;
export const STEP_MEDIA_KEYS: readonly ['audio','music','video','image','alt','sync','syncFile','at','speaker','links'];
export interface StepMedia { audio?; music?: string | null; video?; image?; alt?; sync?: readonly SyncSpan[]; syncFile?; at?: number; speaker?; links: Links }
export function readStepMedia(config, slide?: Data | null): StepMedia;   // step wins; at/links only from the step
export const hasStepMedia: (m: StepMedia) => boolean;
export const musicAfter: (current: string | null, m: Pick<StepMedia, 'music'>) => string | null;
export const mediaRefsOf: (m: StepMedia) => string[];
export const IMAGE_MIMES: readonly string[]; export const isImageMime: (mime) => boolean;
export type MediaKind = 'audio' | 'video' | 'image' | 'other'; export const mediaKindOf: (mime) => MediaKind;
export const KIND_OF_KEY: Record<'audio'|'music'|'video'|'image', readonly MediaKind[]>;
export function mediaDocOf(lib, ref: string | null | undefined): MediaDoc | null;     // id or "@name"
export function episodeMediaRefs(episode, graph | null, look: StepLookup): string[];  // long file, segments, steps, slides, speakers
export const INTERACTION_STEPS: ReadonlySet<string>; export const isInteractionStep: (node) => boolean;
export function longFileSpans(steps: { id; at? }[], duration: number | null): Map<step, { from: number; to: number | null }>;
export interface StepLookup { entity(ref): { id; kinds; data } | undefined; about?(id): readonly string[] }
export function lookupOfLib(lib): StepLookup;                      // about = role-less ref fields + data.about
export function shownSlideOf(node): string | null;
export function askedOf(node): string[];
export function stepLinks(node, look): Links;                      // question → its group; slide → itself + towers it is about; + config.links
export function flowStepLinks(graph, look): Map<step, Links>;
export const checkpointsAfter: (episode, step: string) => Checkpoint[];
export function walkGroups(episode, cp: Checkpoint, walked: readonly string[], linksOf: (step) => Links): string[];
export function latestLinkingStep(walked, group: string | null, linksOf, towers?: readonly string[]): string | null;
export interface StorySpot { readonly step: string | null; readonly second: number }
export function storySpotOf(step: string | undefined): StorySpot;  // "<step>@<second>"
export const storySpotText: (spot: StorySpot) => string;
export interface StoryStepEvent { flow: string; step: string | null; from: string | null; visited: readonly string[]; ended: boolean }
export type StoryMode = 'read' | 'listen';
export interface StoryPlay { episode: string; paused?: boolean; mode?: StoryMode; second?: number;
  onStep?(e: StoryStepEvent): void; onSecond?(step: string, second: number): void; onMode?(mode: StoryMode): void }
```

**Changed files**
- `layers/layers.ts`: `Episode.flow?`, `Episode.sync?`, `Episode.syncFile?`, `Episode.pause?` (0–10 s) read/written (round trip).
- `modeWords.ts`: `isEpisodeUse`. `flow.ts`: `Flow.use?: 'self' | 'lesson' | 'episode'`; `readFlow` reads `use: "episode"`
  and drops `unit` then. `modes.ts`: `flowFitsMode` accepts `'episode'` (false in every mode).
- `worldmap/wmInput.ts` `flowsOf`: skips episode flows (bound or marked).
- `layers/layerChecks.ts`: `layer.boundInBaseFlow` not for the flow's own episode; a flow episode skips the segment rules
  (towers, asked questions, `baseChanged` still run).
- `layers/baseHelp.ts`: no help slides from episode flows.
- `json.ts`: no `flowUseUnknown` warning for `use: "episode"`.
- `FlowPlayer.tsx`: prop `story?: StoryPlay`; with it no silent skip of known questions (`ctx.skip` and the skip effect) and
  `onStep` fired on every step change. `paused/mode/second/onSecond/onMode` are declared, wired by P2. Answers keep
  `via: <flow id>` (S10).
- Stubs with final signatures: `media/storyAudio.ts` (`StoryClip`, `StoryAudioEvents`, `StoryActions`, `StoryAudio`,
  `createStoryAudio` throws "not built (P1)"), `media/MediaImage.tsx` (`MediaImageProps {media, alt, className?}`, renders
  nothing), `story/storyExample.ts` (`STORY_EXAMPLE` placeholder).
- Check `frontend/scripts/app-story-core-check.mjs` (52 checks).
