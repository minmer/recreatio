# Cogita layers — summary (2026-12-11)

What the owner's [SPEC.md](SPEC.md) asked for, as built. The mapping onto the code and the work packages are in
[DESIGN.md](DESIGN.md), every choice where the spec was open in [DECISIONS.md](DECISIONS.md) (D1–D49, P1-* … P7-*).

## What was built, and where

Paths are relative to `frontend/src/app/cogita/` unless they start with `backend/`, `frontend/`, `templates/`.

| Part | What | Where |
|---|---|---|
| Knowledge model | question keys `scope` (`base` default, `narrative`, `worksheet`, `class`) and `owner`; `lib.cards()` = base cards only + `context` (bound cards); bound answers credit the group through `Card.bound`; guard 2 for flows naming a question; variant choice in context; base help after a wrong answer | `layers/layers.ts`, `store.ts`, `variants.ts`, `knowing.ts`, `layers/contextAsk.ts`, `layers/baseHelp.ts`, `layers/ContextQuestion.tsx`, `FlowPlayer.tsx` |
| Narrative layer | episodes (`audio` / `video` / `story`), segmented or one file with markers, checkpoints („Sprawdź, co zostało” / „Słuchaj dalej”), carried-forward queue persisted as the position `episode:<id>`, timed questions, „listen again from 14:20”, speed, resume, Media Session, offline copies when in `settings.offline`; editor | `episode/` |
| Media storage | pieced sealed files (RCP2 layout, pieces of `pieceFor(size)` ≥ 1 MiB — 4 MiB before 2026-12-25, key = HKDF of the area epoch key per file), chunked resumable upload, Range on every sealed download, playback through the service worker `media-sw.js` (fallback: whole-file decrypt ≤ 100 MB), duration/mime/size measured at upload, ZIP package export/import | `media/`, `frontend/src/mediaSw.ts`, `frontend/vite.config.ts` (`media-sw` plugin), `backend/Api/Library/Library.Media.cs`, `Library.Cogita.cs` (`SendSealedFileAsync`) |
| Worksheets | one definition → A4 print (`@page worksheet`), separate answer key, interactive phone-first run: formula from blocks, intermediate values graded one by one, number + unit with tolerance, unit conversion and significant figures, self-check; progress as the position `worksheet:<id>`; editor | `worksheet/`, `check.ts` (`sigFigs`) |
| Class layer (minimal) | doc `classsession` = ordered items (slides, flow range, episode range, worksheet phase, class question) with derived links; presenter (projector, nothing recorded), self-run (`sam`, recorded), „Start z klasą” = an ordinary live lesson of the session's class questions; class-scoped questions found by the live lesson host | `classSession/`, `lesson/LessonHost.tsx` |
| Import / export | lists `media`, `episodes`, `worksheets`, `classSessions`; `owner` as `@name`; `_authored` stamps; ZIP with `course.json` + `media/`; media picker; old exports import unchanged | `json.ts`, `layers/layersImport.ts`, `CogitaJson.tsx`, `ImportReviewPanel.tsx`, `importReview.ts` |
| Quality checks | one rule set for import, `check_import` and the world checks: `layer.*` codes (must / should / info); `question.*` skip bound questions; `map.cardsWithoutSlide` narrowed + one line `map.cardsTaughtByUnit`; `map.lineStartsMid` one line; import group warnings compare `about`/`core` over base members only | `layers/layerChecks.ts`, `worldChecks.ts`, `worldmap/wmLines.ts`, `variantsImport.ts`, `locales/*/worldChecks.json` |
| MCP | part „Warstwy” of the format text, guide `guide-layers`, example `example-layers`; `get_knowledge_setup` sections `media`/`episodes`/`worksheets`/`classSessions` + `cards.scopes`; `check_import` with the layer rules and ZIP uploads (`packageFiles`); `get_world_checks` with the new codes and the file-row state of media | `layers/layersFormat.ts`, `templates/cogita/warstwy-AI.md`, `aiAccess/aiSnapshot.ts`, `backend/Api/Library/AiMcp*.cs`, `ImportCheck.cs`, `ImportCheck.js` (regenerated) |

Routes (Nauka; the tabs sit under „Więcej” for writers, readers see `odcinki`/`arkusze` only when the base has some):
`#/workspace/learn/<base>/odcinki[/<id>[/edytuj]]`, `…/arkusze[/nowy | /<id>[/edytuj | /druk[/klucz]]]` (also
`arkusze/@<ref>`), `…/zajecia[/nowe | /<id>[/sam | /edytuj]]`. Worksheets and episodes are listed in a tower's panel on
the world map and can be question-path steps `{"worksheet": …}` / `{"episode": …}` (D21, P3-3/P3-4).

## How to try it

The tiny sample world is **`frontend/scripts/fixtures/layers-sample.json`** — 2 towers, 1 episode (2 segments, 2
checkpoints, a prediction, a timed question), 1 worksheet (one phase, one staged task), 1 class session (a vote, slides,
a flow range, an episode range, a worksheet phase, a class question), 2 media items with `package` paths. It imports
cleanly through the app's own import (no warning; checked by `app-layers-checks-check`). The larger example of the
MCP format (`example-layers`, `LAYERS_EXAMPLE`) imports cleanly too.

1. In a knowledge base: Wiedza → „Więcej” → „Import i eksport (JSON)” → load `layers-sample.json`. The review lists
   the two media without a file; pick two short audio files (matched by file name) or import the course as a ZIP with
   `course.json` + `media/iss-1.mp3`, `media/iss-2.mp3`. Without files the episode opens but says its media are
   missing (`layer.mediaMissing`).
2. Nauka → „Więcej” → „Odcinki” → Misja ISS: play, let the checkpoint come, try both choices, close the tab and come
   back (the pending groups survive), answer wrong and use „listen again”.
3. „Arkusze” → the sheet: run a task step by step, print it (`druk`), print the answer key (`druk/klucz`).
4. „Zajęcia” → the session: the projector (←/→), „Przejdź samodzielnie”, „Start z klasą” with a class.
5. Wiedza → „Do zrobienia” → „Kontrola świata”: no `layer.*` finding once the media are uploaded.

Without a browser: `node scripts/check.mjs layers episode worksheet class media` in `frontend/`.

## Verification (2026-12-11, P7)

- `npx tsc -p . --noEmit`: clean. `npm run app:i18n`: 26 361 keys × 3 languages, hard-coded text 1 (the ratchet).
- `npm run app:check`: 133 of 139; the 6 failures are the known pre-existing ones (app-cogita-check: two contest
  „a round:” checks; good-world I1; tex; wm-guide (CRLF guide file vs LF format text); wm-presentation (globalAlpha);
  style font-size 13 > 12). The layers work raised no style count.
- `vite build` (to a scratch folder): builds; `media-sw.js` lands next to `index.html`.
- `dotnet build recreatio.sln`: 0 warnings, 0 errors. `Api.Tests`: passed (incl. `MediaChecks`, the ZIP and
  media-state checks in `WorldChecksChecks`) against the regenerated bundle. `Kernel.Tests`: 126 passed.
- Existing worlds (all `templates/cogita/przyklad-*.json`, the fixtures `generators.json`, `question-drawings.json`,
  and the Science-scale synthetic world of `app-world-checks-scale-check` — 233 towers, 6 990 questions): with the
  code of HEAD and with the layers, the same cards, units, world-map cards and the same finding counts by code. The
  sample's base without its layers shows the intended change: `map.cardsWithoutSlide` → one `map.cardsTaughtByUnit`.
  The real Science / Pismo Święte / Literatura exports are not in the repository and were not run.

## Not verified in a real browser, phone or Android

Everything above ran in Node (esbuild bundles of the app code) and the .NET test runners. Not tried by hand:
playback through the service worker in Firefox/Chrome (range requests, seeking, segment prefetch, the 100 MB blob
fallback), background audio and lock-screen controls on a phone, the Capacitor Android shell (WebView service worker,
Media Session), offline playback from Cache Storage, upload of a large file (500 MB, resume after a broken
connection), the ZIP import of a real package with real media, printing to PDF on A4, the presenter in full screen
with a real class and a live lesson with students' devices.

## Open points of the class layer

Kept small on purpose (D28, P4-7, P4-8). Left for later: live per-student dashboards for items other than questions;
streaming slides and episode ranges to students' devices during a live lesson; timing per item; editing during the
session; homework from a session; groups; printed hand-outs per item; sharing sessions between bases; attaching a
session to a class without starting a live lesson; a list of sessions for class members on the class page; a per-item
„predict” flag; creating class questions inside the session editor (they are authored in the question editor with
context `class`); compiling sessions into Homer units; a second device as a remote; resuming the projector at the last
item; drag-and-drop ordering (now ↑/↓).

## Other open points

- Uploaded media whose import save fails afterwards stay unreferenced (no cleanup yet, P5-8).
- `map.cardsWithoutSlide` per question group (instead of per tower) needs the step order of every flow — left at tower
  level (P5-2).
- Background audio relies on the web platform only (no native plugin, D22).
- Shared data of a worksheet is shown, not injected into prompts (D16).

## Deploy and database

- **No migration.** Episodes, worksheets, class sessions and media are doc kinds (sealed `app.library_entry` rows);
  media bytes are `app.library_file` rows plus files on disk; learner state uses the existing `position` batches. The
  highest migration stays `0146_cogita_contest.sql`.
- **API deploy needed** for `Library.Media.cs` (media upload/finish), Range on sealed downloads and the CORS headers
  (`Program.cs`), the ZIP upload of `start_upload`, the regenerated `ImportCheck.js` / `ImportFormats.json` (MCP formats,
  guides, layer rules in `check_import`/`get_world_checks`). Until then the app can author episodes, worksheets and
  sessions, but media upload fails and the MCP server knows nothing of layers.
- **Frontend deploy** = the committed `docs/` build; it must carry `media-sw.js` next to `index.html` (the Vite plugin
  emits it).
- Nothing was deployed and nothing was committed.
