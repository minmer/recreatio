# Decisions — Cogita story episodes on flows (2026-12-13)

Every judgement call made while building SPEC.md. Append; re-read before writing (several agents append).

- **S1. Folder.** The spec writes `docs/cogita-stories/`; `docs/` is the committed frontend build and is never edited by
  hand, so the design documents live in `documentation/cogita-stories/` (the same choice as for the layers, D-layers).
- **S2. Binding and the choke point.** `episode.flow` is the source of truth; `"use": "episode"` (also `odcinek`/`folge`) marks
  a flow as an episode flow even without a binding. An episode flow is dropped in ONE place, `worldmap/wmInput.ts` `flowsOf`
  — every consumer of the world (map lines, units, conquest, explore, class sub-worlds, placement, lessons, AI landscapes,
  all `path.*`/`line.*`/`fork.*`/`mistakeTag.*` world checks) reads that list. `readFlow` ignores `unit` on a marked flow.
- **S3. Speaker.** The flow player no longer shows narrators (removed 2026-11-05 by the owner) and only `line` steps had a
  character. Smallest extension: `"speaker": "@character"` on any step (and on a slide entry). The portrait is the
  character's `"image"` data key naming a media doc, else its first image media field (as the `line` bubble does). No registry.
- **S4. "Predict step".** There is no step type `predict`; a prediction is a `question` step with `"predict": true`. Everything
  the spec says about predict steps applies to those (audio, listen stops, never counts).
- **S5. A flow episode ignores segments and markers.** With `flow` set, `segments`/`markers`/timed `questions` are not played
  (and not checked by the segment rules); checkpoints use `after: <step id>`. Mixing both would need two timelines.
- **S6. Questions of a flow episode are asked by its question steps.** The episode's `questions` list is not used for flow
  episodes; owner checks (`layer.otherOwner`) still run on it.
- **S7. VTT is read at import into `sync`.** A `syncFile` in the package is parsed by the import and stored as inline `sync`
  on the step/episode (sealed with the flow/episode doc), `syncFile` kept as provenance. No separate sealed text files, no
  fetch at playback; re-importing a corrected VTT replaces the spans in place (same step ids, same lasting names).
- **S8. One player, two modes.** Listen mode lives inside `FlowPlayer` (no second player); it is offered for any flow whose
  steps carry `audio` (and for every flow episode). The second within a step is persisted only for episodes (position
  `episode:<id>`, step `"<flowStep>@<second>"`); plain flows resume at the step as today.
- **S9. Presentation-backed flows** (`presentation`) are not episode flows; an episode binds an ordinary graph.
- **S10. Answers keep `via: <flow id>`** in episode flows (as in any flow) — the existing per-flow statistics name the story;
  the episode is found through the binding. Narrative questions credit their group exactly like base answers.
- **S11. No silent skipping in episode flows.** The flow player's rule "a question the learner knows is skipped" (Prompt 10)
  would cut story dialogues; with the `story` prop it is off. Spacers, retries and implied checks stay as they are.
- **S12. Help from the base.** `layers/baseHelp.ts` no longer takes remedial slides from episode flows (they are the story's
  reactions, not base help).
- **S13. Package split.** Six parallel packages (media, stage/listen, episodes, import+checks, MCP, example) instead of 4–5:
  the example story and the MCP texts are large writing tasks with no shared files, and `FlowPlayer.tsx` (P2) and
  `episode/*` (P3) are each big enough for one agent; P3 uses only the `story` prop of `FlowPlayer`.
- **P1-1. SVG cleaned in `uploadMedia`, not in the player.** `media/svgClean.ts` (pure, no DOM — also runnable in node) runs on
  every SVG before it is sealed, so both `MediaUpload` and the package import (`uploadPackageMedia` → `uploadMedia`) are covered.
  Removed: script/foreignObject/iframe/embed/object/… with content, `on*`, pointers (`href`/`xlink:href`/`src`/`data`/…) other than
  `#…` or `data:image/(png|jpeg|gif|webp);base64`, any `javascript:`/`vbscript:` value, outside `url(…)` (CSS → `none`), `@import`,
  `expression`, `behavior`/`-moz-binding`, animations targeting `href`/`on*`, DOCTYPE (entities), PIs except `<?xml?>`, comments.
  A file whose first element is not `<svg>` is refused (`cogitaMedia.errors.badSvg`). `.svgz` is not accepted (cannot be cleaned).
  Shown always as `<img>` (no script runs there either).
- **P1-2. Image size not stored.** `probeMedia` measures width/height of an image (optional), but `MediaDoc`/`mediaJson` are
  `layers/layers.ts` (not P1's), so the box is not persisted; `MediaImage` lays out by the image itself (`max-width:100%`).
- **P1-3. Images open through `mediaSource`** (service-worker stream, else a blob) like audio — no second path; `MediaImage`
  opens only when it comes near the viewport (IntersectionObserver, 400 px). Any `image/*` uploads (gif/avif too); only
  png/jpeg/webp/svg count as slide images for the checks (`IMAGE_MIMES`).
- **P1-4. `mimeOf`** now ignores a browser type of `application/octet-stream` (falls back to the extension) and normalises
  `image/jpg`/`image/pjpeg`/`image/x-png`/`image/svg`; the extension table is exported as `MEDIA_EXTENSIONS` (incl. `.vtt` → `text/vtt`)
  — P4 may reuse it for `layersImport.ts` `EXT` instead of a second table.
- **P1-5. `mediaSource` errors are typed.** `MediaSourceError extends WorkspaceError` with `reason: missing | unreadable | offline`
  (existing catches unchanged); `storyAudio` maps it to `onError('missing' | 'unreadable')`; `offline` counts as `unreadable`.
- **P1-6. Story audio semantics** (`media/storyAudio.ts`): `playing` = narration is playing. `pause()` holds narration AND music,
  `resume()` restarts both; `play(null)` stops only the narration (music continues at full volume). A clip of the long file
  stops at `to` (timer on the remaining time ÷ rate + `timeupdate`), `onEnded` exactly once per `play`; the same file as the
  previous clip is not reopened, only moved. `startAt` at/after the clip end → `onEnded` at once without playing. A play()
  rejected with `AbortError` (interrupted by the next play/pause) is no error; `NotAllowedError` → `blocked`. Music: volume
  0.55 alone, 0.15 under narration, 400 ms fades; same music = continues; `setMusicOn(false)` releases the file but remembers
  what would play. Music keeps rate 1 when the narration speed changes. Optional third parameter `deps` (audio element, source,
  session, timers) exists only for the check; callers use `createStoryAudio(lib, events)`.
- **P1-7. Offline for stories.** `mediaOffline.ts` `storyMediaDocs(lib, episode | null, flowId?)` (= `episodeMediaRefs` resolved
  to docs with a file) and `keepStoryOffline(lib, episode, flowId?)` — wanted when `settings.offline` names the episode, the flow
  or one of its media. **Need (P3):** `EpisodePlayer` should call `keepStoryOffline(lib, ep)` for flow episodes (today it keeps
  only `ep.media` + segment media). Both are re-exported from `mediaStore.ts`.
- **P1-8. `packageText(files, path)`** in `mediaPackage.ts` (re-exported by `mediaStore.ts`): the text of a package file found
  like `packageFile` (exact path, else base name), BOM dropped — for P4 reading `syncFile` VTTs. `readPackage` already returns
  every file; `.vtt` now gets `text/vtt`. **Note (P4):** `CogitaJson.tsx` picks loose package files with
  `accept="audio/*,video/*"` — images and `.vtt` need adding there.
- **P1-9. `MediaUpload accept`** gains `'image'` (png/jpeg/webp/svg) and `'any'` (audio, video, images) with their own texts;
  the default `'media'` (audio+video) is unchanged.
- **S14. Owner's correction (2026-12-13): "Sowa z rysą" is only a demo.** It is not built as an importable course, fixture
  or MCP example; the owner's AI agent writes it directly. We build only what is needed to import such a story. Tests use
  small neutral fixtures; `example-story` is a short generic syntax example, not the Sowa story.
- **S15. Owner's correction: JSON first, files optional.** The normal import is the JSON alone (text, questions, flows,
  episodes, media items as declarations). Files (audio, music, video, images, VTT) are attached optionally in the same JSON
  import, per media item (matched by `package` path / file name), or later by importing the same JSON again with files.
  A ZIP stays accepted but is never required. A declared medium without a file is NOT a must: it is an info finding
  ("file not attached yet"); the story plays in read mode and listen mode plays the steps that have audio. Still a must:
  a step naming a medium that is not declared at all, and an attached file that cannot be read; time checks (`at`, `sync`
  past the end) run only when the file and its duration are known.
- **P3-1. One player entry, two implementations.** `EpisodePlayer` dispatches on `isFlowEpisode`: segment episodes run the
  unchanged `SegmentEpisodePlayer`; flow episodes run `FlowEpisodeRun` (mounts `FlowPlayer` with `story`, `gate={false}`,
  `contentOfLibrary(lib, cards, {owner: episode})`). The FlowPlayer stays mounted (hidden, `paused`) while a checkpoint/closing
  sheet is shown, so its run is never lost.
- **P3-2. When a checkpoint fires.** "after: X" is offered when the learner LEAVES X: the next root-flow step follows X along a
  graph edge, or the flow ends. A jump (listen again), restoring the remembered place, or steps inside a subflow/detour do not
  count (`leftSteps`). A checkpoint fires once (`p:cp:<id>`). Several checkpoints after the same step make one sheet. In a flow
  episode a checkpoint without `after` means "at the end".
- **P3-3. Walk = first-visit order.** Due/asked/listen-again use the walked steps in first-visit order (union of the episode
  position's `visited` and the flow's own `visited`). A step revisited later (retry loop, dead end) keeps its first index, so a
  revisit does not reopen a group already asked.
- **P3-4. Answers in the flow mark their group asked** (FlowPlayer `onAnswer`; predictions ignored). Due groups = groups of
  passed checkpoints + of question steps already LEFT (the one the learner stands on is not due yet); at the end everything
  the walk linked (closing check).
- **P3-5. A prediction step does not link its question's group** (only its explicit `links`) — otherwise a prediction after a
  question would reopen the group just asked. Done in `walkModel`, `stepLinks` (P0) unchanged.
- **P3-6. Read/listen start mode** per episode and device (`localStorage cg-ep-mode:<id>`, written by `onMode`); default `read`
  for `kind: story`, `listen` for audio/video. Passed as `story.mode`.
- **P3-7. Resume second**: `story.second` = the episode spot's second only if the flow's own position resumes at the same step
  (`resumeSecond`), else 0. The spot's second is kept at most every 15 s; step, walk, checkpoints and answers immediately.
- **P3-8. Range (Zajęcia)**: `from` = a step id → `jumpTo` on start (when nothing is remembered); `to` = a step id → leaving it
  ends the episode (closing check). Presenter.tsx unchanged.
- **P3-9. Editor**: a "Story flow" select (non-presentation flows); with a flow, segments, markers, timed questions and the
  per-segment media are hidden, the media card offers only the optional long file; checkpoints are placed "after step …";
  their default groups are previewed along a breadth-first walk from the start (`graphOrder`).
- **P3-10. Readers' flow list** (`CogitaHome.tsx`, the one targeted line): a flow bound to an episode opens `odcinki/<episode>`.
- **P3-11. S15 in the episode player.** The flow episode player never looks at media files: it starts, walks, checkpoints and
  closes the same with or without attached files (no "no media" state for flow episodes — that note stays only in segment
  episodes, unchanged). Playing/skipping audio per step is FlowPlayer's listen mode (P2); offline keeping (`keepStoryOffline`)
  only takes media docs that have a file. The only blocking state is a flow that does not resolve (`cogitaEpisode.flow.missing`).
- **P2-1. One hook, one bar.** The stage lives in `story/StoryStage.tsx` `useStoryStage` (called once in `FlowPlayerIn`, before
  any early return); FlowPlayer only places `bar` (under the head), `top` (speaker, image, video above the step body) and
  `karaoke` (passed to `EntityView`/`Bubble`, current step only, never on a "Wstecz" view). The bar shows for every flow
  episode and for a plain flow only when some step has PLAYABLE audio/music (S8, S15); otherwise nothing new renders.
- **P2-2. Read mode never plays by itself.** "Posłuchaj" or tapping a karaoke sentence plays the step's clip; it never
  advances. Listen mode plays on entering, advances by `next` after clip end + `episode.pause` (default 1 s, clamped 0–10)
  only on show/line/expand/opening/scene; interaction steps (`isInteractionStep`) play their audio then wait; after an
  answer the existing "Dalej" continues along the chosen exit. A step without a (playable) clip shows its text and a note
  and waits for "Dalej".
- **P2-3. Clip choice.** A step's own `audio` (or its slide's) wins; only a step WITHOUT `audio` uses its piece of the long
  file. A declared `audio` without a file does not fall back to the long file (its spans would not fit). Spans are made
  relative to the clip (own `sync` in long-file mode, else `spansWithin` of the episode `sync`).
- **P2-4. Music along the walk.** Music is applied incrementally on each step (`musicAfter`), so a loop back to a step sets
  its music again and a detour keeps the running music; on opening and after a jump back (same flow, fewer visited)
  it is refolded over `visited` (`musicOnStep`). One per-device toggle (`cg-story-music`, default on) for both modes.
- **P2-5. Mode and speed per device.** `cg-story-mode` (host's `story.mode` wins at start, `onMode` on every switch);
  speed shares the media player's `recreatio.media.rate`. Switching listen → read stops only the narration (`play(null)`,
  music keeps going) and remembers its second; back to listen resumes there. Lock-screen "next" works only on non-
  interaction steps.
- **P2-6. Second within the step.** `story.second` applies at the start of a step as long as the learner has done nothing
  in this player (`!moved`, also when learner data loads late — P3's note); `onSecond(step, s)` once per whole second, s
  relative to the clip. A second past a (corrected, shorter) clip is clamped to its end − 0.5 s.
- **P2-7. Karaoke text is plain.** With matching spans the slide text is drawn as text pieces (`white-space: pre-wrap`,
  `**`/`__`/heading marks stripped) instead of Markup; without any matched span the slide renders exactly as before. Time
  ticks drive a tiny external store (`StageClock` + `useSyncExternalStore`), so FlowPlayer does not re-render per tick.
- **P2-8. S15 in the player.** Playable = the media doc exists AND has a `file`. Without a file: audio/long file → no clip
  (text + "Dalej"), music → silence, video → nothing, image → its `alt` (nothing without alt), portrait → the character's
  image field or initial. A `missing` error from the audio engine is never shown; only `unreadable` (a real attached file
  that fails) gives a quiet note, `blocked` (autoplay) a "tap to start listening" button in listen mode.
- **P2-9. Paused.** `story.paused` → `pause()` (narration and music, P1-6) and the window keyboard handler of FlowPlayer does
  nothing (P3 keeps the player mounted under the checkpoint sheet); unpausing resumes or starts the step's clip.
- **P6-1. After S14/S15: two small neutral stories instead of "Sowa z rysą".** A first full Sowa build (course + ZIP builder)
  was deleted when S14 arrived; nothing of it remains. `scripts/fixtures/story-sample.json` ("Bazylia na parapecie", ~19
  steps, 2 towers, 3 characters) is the test fixture; `STORY_EXAMPLE` ("Herbata w schronisku", 1 tower) is the short syntax
  example for `example-story`. Both carry every pattern once: speaker, audio + `syncFile`, audio + inline `sync`, image + `alt`,
  portrait via the character's `image` data key, a two-question dialogue with right/wrong reaction slides, a retry counted
  with a value (`set` add 1 → `condition` value ≥ 2 → no: help slide back to the question / yes: resolve slide, on), a choice
  whose dead end returns to it, a prediction (`predict: true`, with `correct` + `feedback` so it picks right/wrong reactions;
  it never counts), the episode flow (`use: "episode"`) and an episode with one checkpoint `after` a step. STORY_EXAMPLE
  additionally shows `music` and `"music": null`.
- **P6-2. Retry with a value, not `onWrong`/`retry`.** The SPEC names "counted with a value"; the adaptive shorthands
  would hide the help slide's speaker. Counter name `<world>.proby.<step>`; never reset (a run starts with empty values).
- **P6-3. Predictions get a group.** A prediction with `correct` is a graded question for the layer rules
  (`layer.boundNoGroup` must), so it names a group that has a base question; its answer is never recorded.
- **P6-4. Checkpoint placement.** `after` sits on a step every path passes (sample: the joining slide `po-rozmowie`;
  example: the prediction `przewiduj`), because P3-2 offers it when the step is LEFT — a step on only one branch would be skipped.
- **P6-5. Demo audio is a generated tone, not speech** (no TTS): `fixtures/story-sample/media/glos-1.wav` (6 s, 8 kHz 8-bit
  mono, one tone per sentence) + `glos-1.vtt` (3 cues = the 3 sentences of the slide). The other declared media have no
  files on purpose (S15: info `story.mediaNoFile`). Choice option labels stay ≤ 32 characters (`flow.preview` warns).
- **P4-1. One rule set, called from `layerChecks.ts`.** `layers/storyChecks.ts` `storyIssues` runs on the same state as the
  `layer.*` rules (plan preview, `check_import`, `get_world_checks`). Media/sync rules run on EVERY own flow whose steps carry
  media keys (a plain flow can be listened to, S8); structure rules (unreachable, choice without a way on, wrongNowhere, branches,
  music, other owner, listening length, no audio) only on episode flows. In slide/entry data only `"@…"` or a media doc id counts
  as a media reference (an old `video` URL field stays text); step keys always count. A step medium that does not resolve stays
  `"@name"` in the import (json.ts `STEP_MEDIA_REF` → `keep`) so `story.mediaMissing` names it instead of a silent drop.
- **P4-2. `story.otherOwner` is must in the world checks but does not block an import** (`blocksImport` in `layerChecks.ts`, used by
  `importProblems` and `importCheck/knowledge.ts`). The player skips such a step safely (guard of `contentOfLibrary`), exactly as
  before with `layer.boundInBaseFlow` (should); P0's core check imports a fixture with such a step on purpose. Episode flows no
  longer get `layer.boundInBaseFlow` at all (P0's check line updated: `story.otherOwner` there instead).
- **P4-3. Branches.** A branch point = a step with ≥ 2 distinct targets. Branches that come back to the step (dead-end options,
  retry loops) are not "ways"; among the remaining forward branches one that shares no step with any other is
  `story.branchNoRejoin` (info). `choiceNoWayOn`: no option reaches an end (or an open exit) without entering the choice again.
  `wrongNowhere`: a graded, non-predict question step without a `wrong` edge. `longListening`: longest stretch of known clip
  durations (or long-file spans) between interaction steps > 360 s, once per episode.
- **P4-4. S15 applied.** Declared medium without a file → `story.mediaNoFile` (info); `story.mediaMissing` (must) only for a
  medium that is not declared; `story.mediaUnreadable` (must) for an attached file the caller found unreadable; `pastEnd`/sync
  times only against a medium whose file is there (`mediaState` ok) with a duration; `story.vtt` (syncFile not attached) is info;
  inline `sync` is always matched against the text. The ZIP check in C# (`PackageProblems`) reports a declared file missing from
  the package as a WARNING now (was an error) and never lists `.vtt` files as unused. NOT changed: `layer.mediaMissing` of
  SEGMENT episodes (old rule set, its own tests) — the coordinator should decide whether S15 extends to them.
- **P4-5. VTT at import = a transform before planning.** `layersImport.ts` `withSyncFiles(course, textOf)` puts the cues as `sync`
  next to every `syncFile` (steps, episodes, entries; the file wins over inline spans — it is the newer version) and returns the
  line errors as preview warnings; `syncFile` stays as provenance. The app reads every chosen `.vtt` (from a ZIP or attached
  loose) and applies the transform in preview, options and save (`CogitaJson.tsx`), so re-importing the same JSON with a
  corrected VTT replaces the spans in place (same doc, same step ids). `check_import`: the C# ZIP reader keeps the text of `.vtt`
  files (≤ 2 MiB) and hands them as `{path, text}` items inside `packageFiles` (`PackageFilesJson`); `importCheck/server.ts` →
  `registry.ts` (`packageTexts`) → `knowledge.ts` apply the same transform. Small targeted edits in `server.ts`/`registry.ts`
  (no package owns them). Works without any package file (JSON alone).
- **P4-6. Attaching files in the JSON import (S15).** `CogitaJson.tsx` lists every declared medium without a stored file and every
  `syncFile` with its own "attach file" (a medium without `package` is attached by its doc id) plus one multi-pick matched by file
  name (audio/video/image/.vtt); `mediaNeeds(docs, find(path, id))`. The image extension table for export paths stays in
  `layersImport.ts` (mime → extension; `MEDIA_EXTENSIONS` of P1 is the opposite direction and lives in a browser module).
- **P5-1. `guide-stories` already existed** (`templates/cogita/opowiesci-AI.md`, the story-unit guide, referenced as §8b/§8g/§8h by
  other guides, checks and `worldChecks.json`). The writing guide of SPEC §7.3 is therefore its new **part 12** ("Opowieść-odcinek"),
  Polish like the rest of the file, CRLF kept; parts 1–11 unchanged. Illustrations are small snippets from the "Sowa" idea (S14),
  never a full course.
- **P5-2. `example-story` renamed.** The id belonged to the old story-unit course (`przyklad-opowiesc.json`, pair of
  `example-story-page`); it is now `example-story-unit` (registry, `example-story-page` text, guide intro, MCP instructions) and
  `example-story` = `STORY_EXAMPLE` ("Herbata w schronisku", P6). `documentation/COGITA.md` line ~1610 still says
  `example-story` (`przyklad-opowiesc.json`) — integration's doc pass.
- **P5-3. The format section lives inside the part „Warstwy".** `json.ts` calls `layersDescription()` once, so
  `storiesDescription()` (keys `cogitaDataFormat.stories.*`, 16 per language) is appended there with its own small example
  `STORY_FORMAT_EXAMPLE` (one tower, three slides, a character with portrait, base + narrative question in one group, flow with
  narration, music on/off, image + alt, speaker, sync, question read aloud, retry help, checkpoint `after`). Its episode is
  `kind: "story"` (audio on some steps only, so no `story.noAudio`); its media are declarations (S15).
- **P5-4. `cards.episodeMedia`** (next to `cards.scopes`, so no new snapshot section): per episode `steps` (steps that show or
  ask — not condition/set/end/return/restart/chapterEnd/subflow/each/handoff; segments for segment episodes), `withAudio`
  (own `audio`, or an `at` span of the long file), `withSync` (step `sync`, or episode spans inside its long-file span),
  `syncCoverage`, `declared`/`withFile`/`notAttached` (S15, over `episodeMediaRefs`), `duration` (long file, else distinct
  clips summed; declared durations count), `unknownDuration`, `images`/`videos`/`music`, `missing` (named, not declared).
  The service passes `episodeMedia` with the sections media/episodes/worksheets/classSessions AND flows (`scopes` not with
  flows). SNAPSHOT_FORMAT is not raised (`aiAccess/snapshotFormat.ts` is not P5's): old snapshots gain it at their next
  rebuild (any change or import).
- **P5-5. Retry in stories** is documented as the existing shorthand `{"retry": {"after": [help], "max": 1}}` (exits right /
  rightOnRetry / wrong) with the hand-built counter as alternative — owner's wish for stories overrides §8g's "only on request".
- **P5-6. For P4 (not fixed by P5):** (a) `story.branchNoRejoin` fires on the plain retry loop question →(wrong) help → back to the
  question: the "right" branch is reported as never rejoining (the help branch's reach excludes the question). (b) S15:
  `LAYERS_EXAMPLE` without its package is still blocked — `layerChecks.ts` reports segment/episode media without a file as
  blocking ("… nie ma jeszcze pliku"); `app-layers-format-check` now expects no blocking media message (fails until fixed).
- **P4-7. S15 for segment episodes too** (coordinator/P6): a declared medium without a file is `layer.mediaNoFile` (info) instead of
  `layer.mediaMissing` (must); `layer.markerPastEnd` only against a medium whose file is there. `layer.mediaMissing` stays must
  for an audio/video episode naming no medium at all, a segment without media, and a medium that is not declared.
  `app-layers-checks-check.mjs` updated to these expectations. Choice option labels > 32 characters do not warn in episode flows
  (their options are never map lines).
- **P7-1. Texts name P4's final codes.** `AiMcp.WorldChecks.cs`, `cogitaDataFormat.json` (stories `s12Checks`, layers `s19Checks`),
  `opowiesci-AI.md` 12.10 and `warstwy-AI.md` §7/§9 list exactly: must `story.flowMissing`, `unreachable`, `choiceNoWayOn`,
  `otherOwner` (must, does not block an import), `checkpointStep`, `mediaMissing`, `mediaUnreadable`, `pastEnd`, `syncOrder`; should
  `imageNoAlt`, `longListening`, `wrongNowhere`, `syncUnmatched`, `mediaKind`; info `mediaNoFile`, `vtt`, `noAudio`, `musicNeverStops`,
  `branchNoRejoin`; for segment episodes `layer.mediaNoFile` (info) and `layer.markerPastEnd` only against an attached file. A VTT
  whose lines do not parse stays an import warning (not a `story.vtt` finding).
- **P7-2. Karaoke only on plain text.** `listenModel.ts` `isPlainMarkup` (the app's `parseMarkup`: only paragraphs of text and line
  breaks) gates `karaokePieces`; a slide or `line` bubble with any markup (bold, italics, colour, $TeX$, link, reference, footnote,
  heading, list, quote, fence, table) renders through `Markup` as before, without highlighting and without tap-to-play; listen mode
  still plays and advances. P2-7's stripping of `**`/`__`/`#` is therefore no longer reached for such slides (`plainPiece` kept).
- **P7-2a (2026-12-23, owner). Karaoke also with bold and italics.** Conversation slides write each line as `**Maja:** …`, so P7-2
  switched karaoke off for every podcast slide although the sync (inline or from `syncFile`) was stored. `listenModel.ts`
  `isKaraokeMarkup` now gates `karaokePieces`: paragraphs of text, line breaks, `**bold**` and `*italic*`/`_italic_` (nested too).
  `emphasisOf` marks bold/italic per character by the same rules as `parseMarkup` (per paragraph; a lone `*` or `snake_case` stays
  text), `piecesRuns` cuts that into runs per piece, and `Karaoke.tsx` renders them as `<strong>`/`<em>` with the markers hidden — so a
  span may begin or end inside a bold stretch and the formatting is kept. The speaker label lies between spans (letters-only matching
  skips it) and stays bold, unhighlighted. Every other markup still turns karaoke off as in P7-2. `isPlainMarkup` and `plainPiece` kept
  for callers; `Karaoke.tsx` no longer uses `plainPiece`.
- **P7-3. A video-only slide advances in listen mode.** `listenModel.ts` `videoEndAction`: a show/line/expand/opening/scene step
  without a clip whose `video` has a file starts the video by itself in listen mode (`MediaPlayer autoPlay`, read at load) and goes
  on over `next` after its end + the episode pause; questions/choices wait as always; read mode never advances; a step with audio
  AND video keeps the audio as the clip (the video is played by hand). Switching to listen mode in the middle of such a step does
  not start the video (the player reads `autoPlay` when the file loads) — the learner taps play or „Dalej”.
- **P7-4. SNAPSHOT_FORMAT not raised.** `app-ai-snapshot-check` (shape of Library/Scriptorium snapshots) is unchanged by
  `cards.episodeMedia`, so the check does not demand it; raising it would rebuild every snapshot of every AI link (Library texts
  included) to add a section that is empty for every existing base (flow episodes did not exist; segment episodes are two days
  old). A base that gets a story is changed by its import, which rebuilds its snapshot anyway.
- **P7-5. `documentation/COGITA.md` `example-story`** line now names `STORY_EXAMPLE` and `example-story-unit` (`przyklad-opowiesc.json`).
- **S16. Owner's wish (2026-12-13, after the build): the end of an episode is a revision independent of the story.** The former
  closing check (`walkClosing` / `closingGroups` → `asksFor`, which asked the episode's OWN narrative variant first) is replaced
  at the end of BOTH kinds of episodes (flow and segments) by the **Powtórka** (`cogitaEpisode.revision`): every group the
  learner MET in the episode — linked by walked steps / heard segments and markers (a question step links its question's
  group, so every asked group is in), timed questions, and the groups of passed checkpoints — open or already asked, right or
  wrong, once each, in first-met order (`walkMet` / `timelineMet` in `episodeModel.ts`). Each group is asked with ONE **base**
  question (`revisionAsks` in `episodeLib.ts`): never a bound card (narrative/worksheet/class — `scope`/`owner` checked even
  though `lib.cards()` has none) and never a base question with `"use": "lesson"` (class votes/predictions); chosen like every
  variant (`pickVariant`: never answered → last wrong → longest ago), but variants the story already showed (walked question
  steps incl. predictions, timed questions, answers in the flow and at checkpoints in this session) come last; without a
  learner the first unshown one. A group without a base question is skipped (verified: such a bound question is
  `layer.boundNoBase` must at import, a linked group that does not exist is `layer.linkGone` for segment episodes). Answers go
  through `ContextQuestion` with `via: episode:<id>` exactly like checkpoint answers (ordinary answers — knowness, reviews) and
  mark the group asked. The revision has no "listen again" (it is independent of the story); the base help after a wrong
  answer stays. Where it is offered: the end sheet (`CheckpointOffer kind="revision"`, replacing `closing`), the finished
  sheet („Powtórka”, `data-ep-revision`), and the episode list for a finished episode (route `…/odcinki/<id>/powtorka` →
  `EpisodePlayer revision`, which opens the revision as soon as cards and the place are loaded). Mid-story checkpoints and
  „Sprawdź teraz” are unchanged (they still prefer the episode's own narrative variant, D12). `walkClosing`/`closingGroups`
  stay exported (tests, `pendingOf`), the player no longer uses them; locale keys `sheet.closingTitle`/`closingSays` are unused.
- **S17. Feedback at every step of a flow.** `FeedbackTarget` gains optional `flow` + `step` (doc ids; backward compatible —
  older feedback has none) and a kind `step` (a step without an entry of its own). `FlowPlayer` provides `FeedbackPlace`
  (React context: running flow + current step; for "Wstecz" the past step) and every `FeedbackButton` inside adds it
  (`placedTarget`) — slide/entry (`EntityView`), question cards (`CardFace`), so no second button is added where one exists.
  New buttons: `line` bubbles and the flow's character lines (target = the line's entry), and one per step for steps without an
  own entry/card (choice or explore without `of`, chapters, detour, scene, a show step with only image/video/audio, an
  unknown/missing entry); none for automatic steps (condition, set) and `review` (its cards carry theirs). Matching
  (`sameTarget`): card key, else entry (a slide's comments show in every flow), else flow + step. For the AI
  (`feedbackForAi` → snapshot → MCP `get_feedback`): `flow: "@name"`, `flowName`, `step: "<step id>"`; `check_import`'s
  snapshot reader maps `flow` back to the doc id. Checkpoint sheets got no button (optional in the request). Visibility
  unchanged (writers only).
- **S18. Owner's wish (2026-12-13): a way taken at a choice is gone on return.** *Shown disabled, not hidden*: back at the
  choice, options already taken stand struck out (`<s>`, `.is-taken`: dashed, faded), disabled, with „Już sprawdzone" /
  "Already explored" / „Schon erkundet" (`cogitaLearnPath.flow.optionTaken`) — the learner sees what he already explored and
  that the story remembers it; hiding would make the choice look different each time and hide the dead ends' lesson. Rules
  (`flow.ts`): `choiceOnce(flow, node)` = step key `"once"` if set, else `flow.use === "episode"` (ordinary flows keep the old
  behaviour — every option stays choosable — unless a step says `"once": true`; an episode flow can opt out per step with
  `"once": false`). `takeOption` records `FlowState.took[flow][step] = [indices]` (also an automatic single-option pick);
  `takenOptions(flow, node, state, open)` gives the struck ones — and NONE when every open option is taken (author error or a
  loop: never a dead end); the next pick after that fallback starts the list anew. Only `choice` steps: `chapters` already
  mark done chapters, detours/scenes are not "ways" in this sense. *Persisted explicitly* (P0 rebuilt chosen ways from
  `visited`, which cannot say which option was taken): `FlowPosition.took` (`"<step>:<index>"`) + `tookFrom` (ms, start of the
  walk). `mergePosition`: same `tookFrom` → union (two devices in one walk), different → the newer walk's list wins (a restart
  clears it on every device), `reset` → gone; old positions without the fields merge as `tookFrom` 0 (backward compatible).
  `FlowPlayer`: `tookFrom` per flow (from the kept place; `Date.now()` for a fresh run, a place that no longer fits, „Od
  początku" and the episode's restart, which remounts the player with `fresh`); `startRun`/`resumeInside`/`detourIn` read
  `took`. A flow played by an episode (`story` prop) counts as `use: "episode"` even without the marker. "Wstecz" (view-only)
  shows a past choice as it was (struck = taken at that time), and re-choosing from it is allowed only for options not taken
  now. Listen mode: the choice waits as before, taken options disabled; a class lesson gets them as `open: false`. No editor
  field for `"once"` (a checkbox cannot express "default"; JSON only — import/export round-trip it as a step key).
  *Checks*: `story.choiceNoWayOn` unchanged (the all-taken fallback means `once` can never create a dead end). New
  `story.choiceWayOnTaken` (should): a `once` choice whose EVERY way on can also loop back to it (way on → question → wrong →
  back to the choice) — on return the way on is struck and the learner must re-walk the dead ends first (fallback) before it
  reopens. Locale `worldChecks.story.choiceWayOnTaken`.
- **S19. Owner's wish (2026-12-13): a question is never asked twice in the same form in a story.** Guidance everywhere
  (opowiesci-AI §8g + §12.6/12.9/12.10/checklist, warstwy-AI §4a/§9, format `stories.s03/s12/s15`, `AiMcp.WorldChecks.cs`): a
  second try asks a DIFFERENT question of the same group (another variant, said by another character, or easier step by step);
  after the second failure the story resolves it. No `retry` shorthand / `onWrong.then: "retry"` / edge back to the same
  question step in an episode flow. New check `story.questionRepeated` (should, `layers/storyChecks.ts`): a question entity named
  by two steps of an episode flow (`messageTwice`), or a question step that can be reached again from itself (a graph loop,
  incl. the expanded `retry`) or carries `retry` / `onWrong.then: "retry"` (`message`). *Player decision*: if an episode flow
  still returns to a question step already asked in this run (`state.log` has it), `FlowPlayer` asks another variant of the
  question's group instead (`story/retryVariant.ts`): first a narrative variant owned by THIS episode, then a base variant —
  never one asked in this run, never another owner's, never a `"use": "lesson"` one; without such a variant, the named question.
  Chosen once per visit (stable while answering). Ordinary flows unchanged (the adaptive retry there still repeats the same
  question by design, §8g). Examples changed: `STORY_EXAMPLE` (q-2 wrong → help → `q-2b` Ania's easier question → right/
  resolve; the counter `set`/`condition` is gone), `story-sample.json` (q-woda wrong → help → `q-woda-2` Kuba's step-by-step
  question → right/resolve; 18 steps), `STORY_FORMAT_EXAMPLE` (wrong → help → the base question `znowu` → right/„Przewodnik
  wyjaśnia" with `music: null`), the "good story" of `app-story-checks-check` and `story-broken.json` (new flow parts that
  trigger both new codes).

## S16 — Pictures and sound by hand (2026-12-14)

Owner: images and audio must be addable to the slides of a story by hand, not only through the JSON import.

**Where:** the flow editor has a section „Pictures and sound of the slides". It opens by itself when an episode plays the flow.

**What it shows:**
- Every slide-showing step (show, line, expand, opening, scene, question, choice, end), in story order from the start.
- Per slide, a picture slot and a sound slot. Each slot can pick a medium already in the base (filtered by type) or upload one with the existing `MediaUpload` (sealed, like every medium).
- A description for the picture.
- A listen button, and a thumbnail of the picture.

**How it is stored:** into the step config with the same keys as the import (`image`, `alt`, `audio`), saved with the flow. The JSON format and the player are unchanged.

**Rules:**
- What the slide entry itself carries shows as „from the slide"; setting it on the step overrides it for that step only.
- Removing a picture removes its description.
- A new recording drops the step's `sync`/`syncFile`, because those timed the old file.
- Music and video stay JSON-only.

**Code:** story/storyMediaEdit.ts (pure) and story/StoryMediaEditor.tsx. Tests are in app-story-checks-check §5.

**Addendum (same day):**
- The owner could not find the section from the player, so the player's ⋯ menu now has „Obraz i dźwięk tego slajdu" for people who can write in the base, on every slide of a stored flow.
  - It opens a sheet for that one step (`StepMediaSheet`).
  - It saves the flow document.
  - It shows the change on the slide at once, through a per-flow override of the edited steps in the player.
- Story cover: an episode has `image` + `alt` (a medium or graphic). It is set in the episode editor and shown on the episode list card and on its card in „Wybór nauki".
- Lab cover: a workspace has the existing `brief.image`, now also shown on its „Wybór nauki" card.
- `PictureField`, used by every workspace picture, can now upload an image directly.

- **End check (owner, 2026-12-20; replaces the automatic offer of S16).** The end of an episode makes ONE offer: "Czy chcesz zobaczyć,
  ile zapamiętałeś z tego odcinka?". One word for every kind ("odcinek" / "episode" / "Episode") instead of a noun per kind. It asks one
  question per met group, the episode's own first (`endAsks`; a prediction only when the group has no other), with "Zobacz slajd"
  (`endSlides`). A checkpoint standing at the end is part of it and makes no offer of its own. The Powtórka (base only) stays as a
  button. Check: `app-story-end-check.mjs`.
- **Three ways after a story (owner, 2026-12-20; replaces the one offer above).** After every story — flow or segments, with or without
  questions — the same choice, without anything written by the author: (1) all question groups of the story, (2) only the groups
  answered wrongly or not asked yet, (3) nothing. `episodeLib.ts` `endAsks`: the groups the learner met on the way plus the groups of
  the towers in `introduces` that the story names nowhere (`introducedGroups`; branches not taken are not asked). For (2) a group that
  was answered wrongly in the story stays in even when an easier question went right afterwards; a right answer in a check after the
  story clears it. (2) is shown disabled when nothing is left; the same choice opens from the list („Powtórka").
- **What a story needs and introduces (owner, 2026-12-20).** `needs` and `introduces` on the episode (towers). `"needs": []` is kept
  when saving (`libraryStore.ts` `emptySays`) because it says "open to everyone". A missing tower is a hint ("first: …"), never a lock,
  and listening alone earns no tower: evidence comes only from answers. Both win over `mapHints.stories` (`regions/rgLayers.ts`
  `roleIn`). Checks: `story.noNeeds`, `story.needsBoth` (should), `story.needsGap` (info). Scripts: `app-story-end-check`,
  `app-story-checks-check`, `app-wm-layers-check`.
- **The questions of a story are one calm column (owner, 2026-12-25: "rethink the layouting of this asking after the story").** The
  world's wide full screen split every card into two fixed halves (question left, what follows right — meant for tower runs); inside a
  story (48rem) that left an empty right half and a scrolling left one. Now a card inside a story (`.cg-ep`) never splits — the check at
  the end and the questions on the way (`worldmap.css`, `wmRunFit.ts` `RUN_FACE`). The check (`CheckpointSheet.tsx` `AskRun`,
  `episode.css`): one header row (the count; ↺ „Od początku" as in the story's own header, then „Zakończ"), one card as wide as the
  story — the question left-aligned where the answers start, the answers as wide as the card, „Sprawdź"/„Dalej" at the start, the
  verdict and the help under the answer, „Zobacz slajd" closing the card behind a hairline (`ContextQuestion` `tail`). No lone
  „Od początku" under the check; under the other sheets it stands at the start. Check: `app-story-end-check.mjs` part 4.

- **The person on the map has a box above the head (owner, 2026-12-24, MAP-USE-ORDER §3).** A tap opens one box above the person,
  also while she walks: her story's question as the one line, "Listen", and what she still needs to be understood. The walker card
  and the letter badges are gone. **Only the ending of a chapter's story waits** (§8.1): the last part of the first story of a region
  (≥ 2 parts) opens when the region's towers and laboratory are done (`worldmap/model/chapters.ts` `storyEndingWaits`; the episode
  player shows `endingWaits`). Everything else stays a hint, never a lock.

- **A person asks first (owner, 2026-12-24, GUARDIANS-ORDER §7).** Over a walking person stands a speech bubble (one can talk to her
  now; every level) or a small lock (not yet; only inside her story's region or when one is close); the letter badges are gone. A tap
  on her with a lock opens her box: she speaks herself (`"before"`, else a general sentence), "N Fragen beantworten" and
  "Kennenlernen". She asks only what her story really needs (`"needs"` may name single questions `"@question"` — exactly these; for a
  needed tower without named questions its widest questions, at most three) and only what the learner does not know freshly, wherever
  it was answered (`worldmap/model/person.ts`). A wrong answer has no consequence; leaving keeps what was answered. At the end the lock
  turns into a speech bubble, she says `"welcome"` and the button is "Zuhören". **This replaces "the beginning of every story is open
  to everybody"**; `"needs": []` stays open to everybody, and a story already begun never locks again. Only the ending of a chapter's
  story still waits (§8.1 above).
