# Cogita story episodes on flows — summary (2026-12-13)

What the owner's [SPEC.md](SPEC.md) asked for, as built — with the owner's two corrections of the same day: **S14** ("Sowa z
rysą" is only a demo, not built anywhere; `example-story` is a short syntax example) and **S15** (JSON first, media files
optional). The mapping onto the code is in [DESIGN.md](DESIGN.md), every judgement call in [DECISIONS.md](DECISIONS.md)
(S1–S15, P1-* … P7-*).

## What was built, and where

Paths are relative to `frontend/src/app/cogita/` unless they start with `backend/`, `frontend/`, `templates/`.

| Part | What | Where |
|---|---|---|
| Binding (§1) | `episode.flow` (source of truth) + `"use": "episode"` on the flow; an episode flow is never a tower path — dropped at ONE choke point for map lines, units, conquest, placement, lessons, AI landscapes and every `path.*`/`line.*`/`fork.*`/`mistakeTag.*` check; narrative questions of the episode may be asked in it (no `layer.boundInBaseFlow`), known questions are not skipped there; links from steps; checkpoints `after: <step>`; "listen again" → latest walked step that linked the failed group | `story/storyCore.ts`, `worldmap/wmInput.ts` (`flowsOf`), `flow.ts`, `modes.ts`, `layers/layers.ts`, `layers/baseHelp.ts` |
| Episode player | segment episodes unchanged; flow episodes mount `FlowPlayer` with the `story` prop (read/listen, paused under the checkpoint sheet), walked steps instead of a timeline, carry-forward, closing check, place = flow position + `episode:<id>` spot `"<step>@<second>"`, range for class sessions; editor: "story flow" select, checkpoints "after step …" | `episode/EpisodePlayer.tsx`, `episode/episodeModel.ts`, `episode/EpisodeEditor.tsx`, `episode/EpisodeTab.tsx`, `CogitaHome.tsx` (a bound flow opens its episode) |
| Media on slides (§2) | step/slide keys `audio`, `music` (until another or `null`, ducked), `video`, `image` + `alt`, `speaker` (a character entry: name + portrait from its `image` data key), one long recording (`episode.media` + per-step `at`); images as media (png/jpeg/webp, SVG cleaned before sealing), offline with the episode | `story/storyCore.ts`, `story/StoryStage.tsx`, `media/storyAudio.ts`, `media/MediaImage.tsx`, `media/svgClean.ts`, `media/mediaStore.ts`, `media/mediaOffline.ts`, `media/MediaUpload.tsx` |
| Sync (§3) | inline `sync` spans or `syncFile` (WebVTT, read into `sync` at import); matching in order on letters/digits; karaoke highlight + follow in listen mode, tap-to-play in read mode — only on plain slide text (P7-2) | `story/sync.ts`, `story/Karaoke.tsx`, `story/listenModel.ts`, `layers/layersImport.ts` (`withSyncFiles`) |
| Two modes (§4) | one player: read (as before + image, video, speaker, music toggle, karaoke) and listen (plays each step's clip, advances after it + `pause`, stops at question/choice/prediction, continues along the chosen exit; a video-only slide advances after the video, P7-3), speed, −10 s, Media Session, resume at step and second, mode per device | `FlowPlayer.tsx`, `story/StoryStage.tsx`, `story/listenModel.ts`, `story/stage.css`, locale `cogitaStory.json` |
| Import (§5) | JSON alone is complete; media are declarations; files (audio, music, video, images, VTT) attached in the same import per medium or by one multi-pick, later by importing the same JSON again with files, or in a ZIP; lasting names → re-import replaces media and sync in place | `json.ts`, `layers/layersImport.ts`, `CogitaJson.tsx`, `importReview.ts`, `ImportReviewPanel.tsx` |
| Checks (§6) | `story.*` — one rule set for import preview, `check_import`, `get_world_checks`; segment episodes: declared medium without file = `layer.mediaNoFile` (info) | `layers/storyChecks.ts` (called from `layers/layerChecks.ts`), `importCheck/knowledge.ts`, `registry.ts`, `server.ts`, locale `worldChecks.json` |
| MCP (§7) | format section in „Warstwy” (`storiesDescription`), `guide-layers` §4a, `guide-stories` part 12 (writing a good story), `example-story` = `STORY_EXAMPLE`; `get_knowledge_setup`: episode `flow`, flow `use`, `cards.episodeMedia`; ZIP `.vtt` texts for `check_import`; code descriptions | `layers/layersFormat.ts`, `templates/cogita/opowiesci-AI.md`, `warstwy-AI.md`, `scripts/import-formats.mjs`, `aiAccess/aiSnapshot.ts`, `backend/Api/Library/AiMcp.cs`, `AiMcp.WorldChecks.cs`, `AiMcp.Upload.cs`, `AiMcp.ImportCheck.cs`, `ImportFormats.json`, `ImportCheck.js` (regenerated) |
| Example (§8, after S14) | `STORY_EXAMPLE` „Herbata w schronisku” (syntax example); test fixture „Bazylia na parapecie” (2 towers, 3 characters, 18 steps, every pattern once) with a demo tone WAV + VTT | `story/storyExample.ts`, `frontend/scripts/fixtures/story-sample.json`, `frontend/scripts/fixtures/story-sample/media/glos-1.wav` + `glos-1.vtt`, `frontend/scripts/fixtures/story-broken.json` |

Check codes (`story.*`): **must** `flowMissing`, `unreachable`, `choiceNoWayOn`, `otherOwner` (does not block an import —
the player skips that step), `checkpointStep`, `mediaMissing` (a medium not declared at all), `mediaUnreadable` (an
attached file that cannot be read), `pastEnd` (only against an attached file with a known duration), `syncOrder`;
**should** `imageNoAlt`, `wrongNowhere`, `syncUnmatched`, `mediaKind`, `questionRepeated`, `choiceWayOnTaken` (S18/S19), `noNeeds`, `needsBoth` (2026-12-20; `longListening` removed the same day — a story without questions is a form, not a fault); **info** `needsGap`, `mediaNoFile`, `vtt`,
`noAudio`, `musicNeverStops`, `branchNoRejoin`. Intentional story structures (dead-end choice returning, a second try with another question of the
group, reaction slides, rejoining branches) give no finding.

**Replaced on 2026-12-20 (DECISIONS.md, last entries):** after a story always the same three ways — all groups, only the wrong and unasked ones, nothing.

**Added the same day (S16, S17):** the end of every episode (flow or segments) offers the **Powtórka** — every group met in the episode, asked once with a BASE question only (never the story's narrative variants, unseen variants first), also from the finished sheet and the episode list (`episodeModel.ts` `walkMet`/`timelineMet`, `episodeLib.ts` `revisionAsks`, `EpisodePlayer.tsx`, `EpisodeTab.tsx`); and the feedback sign for the AI on every step of a flow, carrying flow + step (`feedback.ts`, `FeedbackButton.tsx` `FeedbackPlace`, `FlowPlayer.tsx`; MCP `get_feedback` returns `flow` "@name" + `step`).

**Added the same day (S18, S19):** in an episode flow a **way taken at a choice is gone on return** — options already taken stand struck out and disabled with „Już sprawdzone” (every `choice` is `"once"` by default there; `"once": false` opts out, `"once": true` opts in for ordinary flows; all taken → all open again; kept as `FlowPosition.took` + `tookFrom`, united across devices within one walk, cleared by a restart; `flow.ts` `choiceOnce`/`takenOptions`, `learn.ts` `mergePosition`, `runningStory.ts`, `FlowPlayer.tsx`); and **a question is never asked twice in the same form** — a second try asks another question of the same group, after the second failure the story resolves it (guidance in `opowiesci-AI.md` §8g/§12, `warstwy-AI.md` §4a, format `stories.*` + `course.main.s30Type`, `AiMcp.WorldChecks.cs`); new should-checks `story.questionRepeated` (two steps name the question, or a loop / `retry` back to its step) and `story.choiceWayOnTaken` (every way on from a once-choice can loop back to it); if a flow still loops to the same question step, the player asks another unseen variant of the group (`story/retryVariant.ts`: the episode's own first, then base). `STORY_EXAMPLE`, `STORY_FORMAT_EXAMPLE` and `story-sample.json` follow both rules.

## How an AI agent's story gets in

1. The agent reads `get_import_format guide-stories` (part 12) and `knowledge-base` (section on episode flows) and writes
   ONE `recreatio.cogita.course` JSON: towers + base questions, character entries, slide entries, narrative questions
   (`scope: "narrative"`, `owner` = the episode, a base member in every group), the flow (`use: "episode"`), the episode
   (`flow`, `checkpoints` with `after`), and `media` items as declarations (`name`, `mime`, `package` = the file name the
   owner will attach, `duration` if known). It checks it with `check_import` (JSON alone; info `story.mediaNoFile` is
   expected).
2. The owner imports the JSON: Wiedza → „Więcej” → „Import i eksport (JSON)”. The review lists every declared medium
   without a stored file and every `syncFile`, each with its own "attach file", plus one multi-pick matched by file name.
   Attaching nothing is fine: the story is complete for reading.
3. Later (recorded audiobook, images): import the same JSON again and attach the files (or a ZIP with `course.json` +
   files). Same lasting names → the same docs and step ids; media files and VTT spans are replaced in place; learners'
   positions stay.

## How to try read and listen mode (`story-sample.json`)

1. In a test knowledge base: Wiedza → „Więcej” → „Import i eksport (JSON)” → load
   `frontend/scripts/fixtures/story-sample.json`. Optionally attach `frontend/scripts/fixtures/story-sample/media/glos-1.wav`
   and `glos-1.vtt` (the other media have no files on purpose).
2. Nauka → „Więcej” → „Odcinki” → the episode (or the flow in Nauka's flow list, which opens its episode). Read mode:
   speaker above the step, image `alt` in place of the missing PNG, the dialogue, the retry with help, the dead-end choice.
   With the WAV attached: „Posłuchaj” on the first slide plays a 6 s tone (one tone per sentence — no speech) and the three
   sentences light up; tap a sentence to play from there.
3. Switch to „Słuchaj” (listen): the first step plays and advances after the clip + pause; steps without audio show
   „Dalej”; questions wait for the answer. Leave the checkpoint step to see the checkpoint sheet; close and reopen — the
   place (and second) is kept.

Without a browser: `node scripts/check.mjs story` in `frontend/` (the `app-story-*-check.mjs` scripts).

## Verification (2026-12-13, P7)

| What | Result |
|---|---|
| `npx tsc -p . --noEmit` (frontend) | clean |
| `npm run app:i18n` | 138 files, 26 489 keys × 3 languages; hard-coded text 1 (the ratchet) |
| `npm run app:check` | 139 of 145; the 6 failures are the known pre-existing ones: app-cogita-check (two contest „a round:”), good-world I1, tex, wm-guide (CRLF), wm-presentation (globalAlpha), style font-size 13 > 12. `app-json-check` passes once `ksiazka-guide.mjs` runs BEFORE `import-formats.mjs`. |
| story checks | `app-story-core` / `-media` / `-listen` (50) / `-episode` / `-checks` / `-sample` (33) all pass |
| `vite build --outDir <scratch>` | builds (never into `docs/`) |
| `dotnet build recreatio.sln` | 0 warnings, 0 errors |
| `dotnet run --project backend/Api.Tests` | passed (exit 0) against the regenerated bundle |
| Kernel.Tests | 126 passed |

**Existing content unchanged.** HEAD (`git archive`) and the working tree, same inputs: all `templates/cogita/przyklad-*.json`,
fixtures `generators.json`, `question-drawings.json`, `layers-sample.json`, `LAYERS_EXAMPLE`, and the synthetic world of
`app-world-checks-scale-check`: the same cards, context cards, flows, units, world places/cards/issues, map lines, import
lines and warnings, and the same finding counts per code — except the intended S15 change for segment episodes without
attached files: `layers-sample` 2 × `layer.mediaMissing`/must → 2 × `layer.mediaNoFile`/info, `LAYERS_EXAMPLE` 3 → 3
likewise. `story-sample.json` imports alone with only info findings; with `glos-1.wav`/`.vtt` attached its first step
carries the VTT cues as `sync`, all spans match, no must finding.

## Not verified in a real browser, phone or Android

Everything ran in Node (esbuild bundles, server rendering) and the .NET runners. Not tried by hand: listen mode with real
audio in Firefox/Chrome (autoplay policy, the "tap to start listening" fallback, music ducking and fades, the long-file clip
end), karaoke scrolling, a video-only slide advancing after the video, background audio and lock-screen controls on a phone,
the Capacitor Android shell, offline playback of story media, image decryption/lazy loading, SVG cleaning of real-world
SVGs, attaching files in the import review, a real ZIP with VTTs through `start_upload`.

## Open points

- Switching to listen mode in the middle of a video-only slide does not start the video (it autoplays only when it loads; P7-3).
- A slide with markup other than bold and italics has no karaoke (P7-2); bold and italics read along and keep their formatting (P7-2a, 2026-12-23).
- `SNAPSHOT_FORMAT` not raised (P7-4): `cards.episodeMedia` appears in a base's AI snapshot at its next rebuild.
- `example-story` now names the short syntax example; the older course `przyklad-opowiesc.json` is `example-story-unit` (P5).
- No synthetic speech by design; the demo WAV is a tone. „Sowa z rysą” is written by the owner's agent (S14).
- Background audio relies on the web platform only (as for episodes, D22 of the layers).

## Deploy and database

- **No migration.** Episodes, flows and media are existing doc kinds; the spot within a step uses the existing `position`
  batches. The highest migration stays `0146_cogita_contest.sql`.
- **API deploy needed** for the MCP side: regenerated `ImportFormats.json` (format section, `guide-stories` part 12,
  `guide-layers` §4a, `example-story`, `example-story-unit`), `ImportCheck.js` + `ImportCheck.locales.json` (`story.*` rules
  in `check_import`/`get_world_checks`), `AiMcp.cs` / `AiMcp.WorldChecks.cs` (descriptions, setup keys), `AiMcp.Upload.cs` /
  `AiMcp.ImportCheck.cs` (`.vtt` texts of a ZIP, a declared file missing from the ZIP = warning). Image upload uses the media
  endpoints of the layers build (`Library.Media.cs`) — deployed together with it.
- **Frontend deploy** = the committed `docs/` build (players, import, checks).
- Nothing was deployed and nothing was committed.
