# Cogita problem-solving workspaces — summary (2026-12-13)

What the owner's [SPEC.md](SPEC.md) asked for, as built. The mapping onto the code is in [DESIGN.md](DESIGN.md), every judgement
call in [DECISIONS.md](DECISIONS.md) (W1–W15, P1-* … P4-*, P7-*, X1–X10).

**In one sentence:** a workspace is the existing doc kind `worksheet`, read through one pure core (`workspace/`) that adds a brief,
resources, methods, findings, a deliverable and a task graph to the keys a worksheet already had — so every old worksheet already
is a workspace (without edges, findings or deliverable) and imports, runs, prints and is checked exactly as before. No migration, no
new doc kind, no new store (W1, W2).

## What was built, and where

Paths are relative to `frontend/src/app/cogita/` unless they start with `backend/`, `frontend/`, `templates/`.

| Part | What | Where |
|---|---|---|
| Model and keys | `brief` (role, objective, context, constraints, success; old `story` = context), `resources` (text, passage, media, graphic, slides, table, values; `kind` only a display hint; `needs` = opened later; old `data` = `~data`), `methods` (text, towers, groups, slides, flows, library sources), task keys `needs`/`uses`/`methods`/`content`/`complete`/`weight`, content items (text with role explain/feedback/conclusion and `when`, slides, question with `finding`, flow, resource), `findings` (id, name, type with aliases, producing `task`, `question` or author `value`, unit, `verify` key/own), `deliverable` (findings, graded content, own text, model, print space). `readWorkspace` / `workspaceJson` wrap `readWorksheet` / `worksheetJson` (old sheet → the very same JSON) | `workspace/workspace.ts` |
| DAG | nodes = tasks + `~deliverable`; edges from needed tasks, needed findings (→ producing task), used resources (→ what they need); Kahn order with document order as tie-break; cycles; availability per node (done / available / locked with only the MISSING reasons), `unlockFrontier`; rules `validateWorkspace` + `materialProblems` (P7-1) | `workspace/workspaceGraph.ts` |
| Plan with cards | `planWorkspace` (items with cards, missing, answerable — content without questions is answerable, W12), `keyValueOf` (typed key values; `many` sorted), `planProblems` / `contentProblems` | `workspace/workspacePlan.ts` |
| Submitted vs verified | learner state = events in `chapters` of the position `worksheet:<id>` (`ws:s` submitted, `ws:m` marks, `ws:h` hints, `ws:x` own text, `ws:d` done), written at every answer (`resumeAt`); downstream tasks, `{{finding:id}}` and the deliverable see only `verifiedValue` (key value once the producing task is done; `verify: "own"` keeps a right own answer) — a wrong answer never cascades (W5–W7) | `workspace/workspaceState.ts` |
| Assessment | per question first and best attempt (independent / assisted / wrong), per task independent / assisted / partly / wrong / open / unrated, the whole by `weight`; computed, no second grading path (W8) | `workspace/workspaceState.ts` `assessment`, `worksheet/run/AssessmentView.tsx` |
| Learner UI (phone first) | shell with a sticky bottom tab bar, tabs only with content: Brief `zlecenie`, Tasks `zadania`, Resources `materialy`, Methods `metody`, Notebook `notatnik`, Result `wynik`; routes `…/learn/<base>/arkusze/<id>[/<tab>]` and `…/arkusze/<id>/zadania/<task>` (`druk`, `edytuj`, `nowy` reserved); locked tasks listed with reasons and "do first"; task run in item order with feedback after its question, retries for `complete: "correct"`, flows in place, hints, self-check; a done task opens on its summary (P1-5); deliverable with assembled findings, graded items, own text (draft on blur), model after handing in; present mode (class) records nothing | `worksheet/WorksheetRun.tsx` (`WorksheetRun` unchanged props, `WorkspaceRun` with route), `worksheet/run/*`, `worksheet/WorksheetTab.tsx`, `worksheet/useSheet.ts`, locale `cogitaWorkspace.json` |
| Editor | tabs General, Tasks, Resources, Methods, Findings, Deliverable, Graph; pickers for towers/slides/flows/media/graphics/groups/library passages; „new question" for a finding/content item creates a bound question of the fitting form; rename follows every reference, delete removes them; Graph = SVG in levels with locked-by lines plus a list; the checks live on every change, also on the JSON text, in the same words as the world checks (P7-2); old sheet saved unchanged = exactly `worksheetJson` | `worksheet/WorksheetEditor.tsx`, `worksheet/editor/*` (`editModel.ts` pure), locale `cogitaWorkspaceEditor.json` |
| Import and checks | list `worksheets` (import also `workspaces`); one rule set for import preview, `check_import` and world checks: `workspace.*` — must `cycle`, `unknownNeed`, `unknownResource`, `unknownMethod`, `unknownFinding`, `duplicateId`, `reservedId`, `findingNoTask`, `findingNoValue`, `findingElsewhere`, `questionMissing`, `passageInvalid`; should `deliverableEmpty`, `findingForm`, `taskEmpty`, `resourceEmpty`; info `findingUnused`; new references reuse `layer.linkGone` / `otherOwner` / `mediaNoFile` / `mediaUnreadable`; the authoring stamp counts the new questions and method towers | `layers/layerChecks.ts`, `json.ts`, `importCheck/knowledge.ts`, locale `worldChecks.json`, fixtures `frontend/scripts/fixtures/workspace-sample.json` (physics, chemistry, history, literature) and `workspace-broken.json` (every code once) |
| MCP | format section in „Warstwy" (`workspacesDescription`), `example-workspace` = `WORKSPACE_EXAMPLE`, guide `guide-workspaces` (`templates/cogita/warsztaty-AI.md`: when a workspace, the parts, the DAG and verified values, four disciplines, checks, checklist), worksheet paragraph of `guide-layers`; `get_knowledge_setup` section `worksheets` passes the new keys; descriptions of `workspace.*` in `get_world_checks` | `workspace/workspaceFormat.ts`, `layers/layersFormat.ts`, `templates/cogita/warstwy-AI.md`, `frontend/scripts/import-formats.mjs`, `backend/Api/Library/AiMcp.cs`, `AiMcp.WorldChecks.cs`, regenerated `ImportFormats.json`, `ImportCheck.js`, `ImportCheck.locales.json`, `templates/cogita/ksiazka-AI.md` |
| Print and answer key | old sheets: exactly `printSheet` / `answerKey` through the old components; extended workspaces: brief box, resources (locked ones "open only after …"), methods, tasks with explain texts, prompts, answer lines and a "needs" line, an empty notebook table, deliverable lines; the key adds the findings' key values, feedback, conclusions and the model; never a key value, feedback, conclusion, solution or model on the student sheet (P4-3) | `worksheet/WorksheetPrint.tsx`, `worksheet/print/workspacePrint.ts` + `.css`, locale `cogitaWorkspacePrint.json` |
| Consumers | class sessions: links of a worksheet item = task links + method towers/groups + questions of `taskItems`; „Wybór nauki": topics from `questionRefsOf` + method towers, ring over tasks + deliverable; tower panels (`LayerLinks`) show workspaces whose methods name the tower; question-path step `{worksheet}` unchanged (done = position `done`) | `classSession/sessionModel.ts`, `classSession/sessionWorld.ts`, `choose/wayFacts.ts`, `worksheet/worksheetModel.ts` (`sheetTowers`/`sheetGroups`), `worksheet/LayerLinks.tsx` |

Domain neutrality: no code path knows a subject. Physics calculations, chemical measurements, historical evidence and literary
arguments differ only in content — question forms (number + unit + tolerance; one/many classification; lines/span evidence on a
library passage; text/order), resource keys, finding types and words. The four domains of `workspace-sample.json` run through the
same functions without a finding.

## How to try it

1. Nauka → a knowledge base → Import i eksport → load `frontend/scripts/fixtures/workspace-sample.json` (or ask the MCP for
   `example-workspace`). The preview shows no workspace or layer problem.
2. Nauka → **Arkusze**: four workspaces (Drop test, Titration, Town charter, Poem). Open one: Brief, Tasks (a locked task names
   what is missing), Resources (one opens only after a task), Methods, Notebook (submitted next to verified), Result.
3. As a writer: Edytuj → the tabs and the Graph; Druk and Klucz for the print.

## Verification (2026-12-13, P7)

| Check | Result |
|---|---|
| `npx tsc -p . --noEmit` (frontend) | clean |
| `npm run app:i18n` | 142 files, 26 996 keys × 3 languages; hard-coded text left 1 (ratchet unchanged) |
| `npm run app:check` | 145 of 151 — the six known failures only (app-cogita 2 contest "a round:", good-world I1, style font-size 13 > 12, tex, wm-presentation globalAlpha, wm-guide) |
| `app-workspace-core-check` / `-checks-check` / `-editor-check` / `-print-check` / `-run-check` | 83 / 46 / 68 / 55 / 42 passed |
| `app-class-layer-check`, `app-learn-choice-check`, `app-layers-checks-check`, `app-layers-format-check`, `app-worksheet-check` | passed |
| `vite build` into the scratchpad | built |
| `dotnet build recreatio.sln` | 0 warnings, 0 errors |
| `dotnet run --project backend/Api.Tests` | 896 checks passed (the guide-workspaces assertion is strict, P7-5) |
| `dotnet run --project backend/Kernel.Tests` | 126 passed |
| HEAD vs working tree: import, cards, world findings per code, `check_import`, worksheet stamps, `planSheet`/`stagesFor` stages, `printSheet`/`answerKey`, class-session links — `templates/cogita/przyklad-*.json`, `layers-sample.json`, `LAYERS_EXAMPLE`, `story-sample.json`, `generators.json`, `question-drawings.json`, the 233-tower world of `app-world-checks-scale-check` | identical. Old sheets: `workspacePrint`/`workspaceKey` = the old print and key, `planWorkspace` items = the old stages. Differences only on `workspace-sample.json`, which HEAD read as plain sheets: stamps and class links now include the new questions and method towers — intended |
| `workspace-sample.json` | imports with no `workspace.*` / `layer.*` finding, nothing blocks |
| `WORKSPACE_EXAMPLE` | imports; its only workspace/layer finding is `layer.mediaNoFile` (info, the declared image has no file — JSON first) |

Intended behaviour changes for existing worksheets (P1-4, P1-5): answering now also writes events into `chapters` (`visited`,
`step`, `done` unchanged); a task finishes at its last answer; a done task opens on its summary with "Solve again" instead of
restarting.

**Not verified in a real browser or on a phone** — the UI was checked by rendering in Node (check scripts) and by the build only.

## Second round: evidence, several solutions, assembly (2026-12-13, X1–X10)

All optional keys — without them nothing changes (HEAD vs working tree on every template and fixture: identical import, findings,
preview, `check_import`, round trip, plan, print and key).

| Requirement | Before | Now |
|---|---|---|
| Provenance | a finding knew its task and question (evidence: a passage) | `from` (findings, resources, tasks, methods, `@source`, passage) shown as a chain in the notebook; `fromUnknown` / `fromCycle` / `fromLater` / `fromMissing` (X1) |
| Epistemic status, uncertainty, conflicts | only the finding `type` | `status`, `confidence`, `uncertainty`, `conflicts` — written, never derived; `statusUnknown`, `restsOnHypotheses`, `conflictOpen` (X2) |
| Several valid solutions | one key per finding (`verify: "own"` the only escape) | `criteria` on tasks and the deliverable: ranges with units, keywords with similar spelling, alternatives, questions, assembly; weights, required, pass rule; results after the part; only in the answer key on paper (X3, X8) |
| Assembling the result | a fixed `findings` list | `sections` / `pick` / `pool`: the learner places verified findings and open resources, ↑ ↓ ×, kept on every device, hand-in waits for `min` (X4) |
| Persistence across sessions and devices | events in the position (merge) | unchanged; the assembly joins as a latest-wins text event (X4) |
| Authoring | tabs, graph, cycle and unknown-id checks | editors for status/provenance/criteria/sections, graph marks `unreachable` (new must check), a **Preview** tab that runs the draft as a learner (X5–X7) |
| Scale and disciplines | four sample workspaces | `workspace-evidence.json` (physics, chemistry, history, literature) and a generated 3-task sheet and 24-task investigation per discipline (X10) |
| MCP | format, guide, checks | `s20`–`s23`, guide §15, 12 more codes described; regenerated `ImportFormats.json`, `ImportCheck.js`, `ImportCheck.locales.json` (X9) |

New files: `workspace/workspaceEvidence.ts` (provenance tree, conflicts, assembly, criteria evaluation),
`worksheet/run/evidenceBits.tsx`, `worksheet/editor/CriteriaFields.tsx`, `frontend/scripts/app-workspace-evidence-check.mjs`,
`frontend/scripts/fixtures/workspace-evidence.json`.

Verification (X): `tsc` clean; `app:i18n` 27 147 keys × 3, hard-coded 1; `app-workspace-evidence-check` 100 passed;
`check.mjs worksheet workspace layers class learn-choice json import` 33 of 33; `npm run app:check` 146 of 152 — the six known failures only (after one border-radius fix in the editor CSS); `dotnet build` 0/0, `Api.Tests` 896 passed.
Not tried in a real browser or on a phone (rendered in Node only).

Open (X): criteria do not enter the computed assessment or `finished` (X3) — say if they should; a task whose only questions have no
card is not `unreachable` (the plan's `answerable` covers it, X5); passages and outside sources in `from` are edited in JSON only (X6).

## Third round: „Teach me how to solve this task” (2026-12-13, K1–K14)

From a task — also a locked one, and in the help area after a wrong answer — the learner opens a personal, minimal learning path
through the knowledge world and returns to the task exactly where he was. Domain-independent; nothing new is required from authors.

- **What the task needs** is derived (`workspace/teach.ts` `teachNeeds`): the task's `towers` / `groups`, those of its `methods`, its
  questions' groups (their base members' `about`) and `about`; the author refines with `"teach": {remove, basics, depth, off}`.
- **The path** (`teachPath`): the needed towers and their prerequisites, prerequisites first, down to what the learner has mastered;
  name, short description, why it is there, and a status: **mastered** (the world-map rule, computed from answers — `teachLib.ts`
  `masteryOf`), **learned** (route gone through), **skipped** — learned and skipped never count as mastered.
- **Per tower** „Check if I know this” (the world map's conquest run `WorldRun`), „Teach me” (`teachRoute`: from the tower's flow only
  the steps of the needed groups with their explanations and help after a mistake, else its slides; then one base question per group;
  played by `FlowPlayer`), „Skip”. Choose all / none, a guided mode one tower at a time (progress bar, back, leave), a summary, „Back to
  the task”. The task view stays mounted underneath; the path writes only `teach:<sheet>:<task>` (and its route positions), never
  `worksheet:<id>`, so answers, resources, notebook and findings are untouched; two devices merge.
- **Never the answer:** routes drop the task's own and any bound question, base questions of the task's group with the same answer,
  and slides with `{{finding:…}}`; the task's feedback, conclusions, model and solution are not base entries at all.
- **Authoring:** per task „Learning path” in the editor (derived towers/groups read only, leave out, prerequisites, depth, off,
  preview of the path with steps and what the guard kept out); the Preview tab runs it like a learner. Task list: „k of n ready”.
- **Checks** (only tasks with `teach`; editor, import preview, `check_import`, `get_world_checks` — one implementation
  `teachProblems`): `workspace.teachTowerUnknown`, `teachGroupUnknown`, `teachGivesAnswer` (should), `teachNothing`, `teachCycle` (info).
- **MCP:** format `s24Teach`, `guide-workspaces` §16, a line in `guide-layers`, descriptions in `AiMcp.WorldChecks.cs`; regenerated
  `ImportFormats.json`, `ImportCheck.js`, `ImportCheck.locales.json`, `ksiazka-AI.md`.

New files: `workspace/teach.ts`, `workspace/teachLib.ts`, `worksheet/run/TeachPath.tsx`, `worksheet/run/TeachRoute.tsx`,
`worksheet/editor/TeachFields.tsx`, `locales/{en,de,pl}/cogitaTeach.json`, `frontend/scripts/app-workspace-teach-check.mjs`,
`frontend/scripts/fixtures/workspace-teach.json` (physics, chemistry, history, literature).

Verification (K): `tsc` clean; `app:i18n` 27 217 keys × 3, hard-coded 1; `app-workspace-teach-check` 52 passed;
`check.mjs worksheet workspace layers class learn-choice json import world story` 49 of 50 (known I1); `npm run app:check` 147 of 153 — the six
known failures only; `dotnet build` 0/0, `Api.Tests` passed (896 checks).
HEAD vs working tree on every `przyklad-*.json`, `layers-sample`, `workspace-sample`, `workspace-evidence`, `story-sample`,
`LAYERS_EXAMPLE`, `WORKSPACE_EXAMPLE`: identical import preview, world-check findings, workspace JSON, stages and print models.
Not tried in a real browser or on a phone (rendered in Node only).

Open (K): the guard does not see the task's numbers in another group or in a slide's prose (only same group + same answer, and
`{{finding:}}`); „Check” needs a signed-in learner; without an account „learned”/„skipped” last only while the window is open; the
quality of „Teach me” depends on the world having a flow per tower (`unit`) with explanation slides — otherwise slides only.

## Fourth round: simpler — signs, folds, a docked bar (2026-12-13, U1–U9)

Owner feedback on five screenshots: too much text per way card, everything expanded in the workspace, the tab bar floating over the
content, the stage's top bar unnecessary. Now: way cards = kind sign, number, title, ring/stars, ONE ▶ (the rest in ⓘ); the stage
top = ‹ · ☰ (list of ways) · screen · × without text; the workspace uses folds (first visit: only the first, later the last
opened — own positions `wsopen:…`, per key; no account: `localStorage`), one primary button, one glyph per task; the tab bar uses
the app's icons and is docked (a row of its own in full screen, sticky at the bottom edge in page flow). Files: `run/Fold.tsx`,
`run/openParts.ts` (new), `TaskList`, `BriefView`, `ResourcesTab`, `MethodsTab`, `Notebook`, `AssessmentView`, `DeliverableView`,
`WorkspaceShell`, `workspace.css`, `choose/ChooseStage.tsx`, `choose.css`, `pages/parts/chooseViews.tsx`, `ui/icons.tsx` (`trophy`),
`EpisodePlayer` (no own „‹” in a stage). Details: COGITA.md „Choosing how to learn on a page” → „Signs instead of sentences”.

## Fifth round: labs — introduction, task map, statements, shared materials, images (2026-12-14, L1–L11)

The eight imported chemistry labs (one world) as test cases. What they showed: every task with the same generic text and hint,
the same "mode" paragraph at the end of every brief, identical deliverables, yes/no findings landing in the notebook as raw
answers, the same sources and reference tools repeated per lab, no pictures, text-only methods.

| Requirement | Existed? | Done |
|---|---|---|
| Introduction with narrative + cover before the map | brief tab (folded on the list) | `IntroView` once per device/account (group `intro`), `brief.image/alt/caption`; tab Zlecenie = the same page |
| Task map as interactive graph | `graphLayout` in the editor only | `TaskMap` (SVG + buttons, wraps to the width, card per task, back keeps the selection), map/list switch (group `view`) |
| Orientation per task (known / discover / why) | "inputs" box (needed findings) | `orient` + derived known facts (as statements) and discover (finding names); `OrientBlock` in the task and the map card |
| Findings as statements; wrong → correct qualified conclusion; show what is added; keep the original | submitted vs verified, original text kept | `statement` / `statementIfRight` / `statementIfWrong` with `{{value}}` `{{finding:}}` `{{material:}}`; notebook of statements; `AddedCard` after answering; "your answer" small, only when different; `workspace.findingNoStatement` |
| Reusable materials across tasks and workspaces | resources per workspace, `uses` | `{{material:id}}` links in any text; `@sheet#id` from a material-library sheet of the same base (one hop, read-only); `workspace.materialUnknown` |
| Methods: illustrated extra knowledge, towers separate | methods with text, towers, sources | `kind` / `icon`, `images`; towers stay their own line ("Teach me" unchanged) |
| Images in intro, task, content slides, methods | only resources (media/graphic) | `image` / `alt` / `caption` on brief, task, text item (image-only allowed), `images` on methods; `MediaView` / `GraphicView` reused; printed; `workspace.imageNoAlt`, `layer.linkGone` |
| Icons, simpler notebook, keep context, no top clipping | partly (round U) | kind icons, ⓘ details in the notebook, map card, scroll offset per view (cause of the clipping: one scroller shared by all views), no second start button on the map |
| Import/export, validation, authoring preview, MCP guides | — | lossless round trip; 4 new codes in the editor, the import preview and `get_world_checks`; editor fields (`PictureField`, orientation, statements, method kind/images, shared materials in the pickers); format section `s25Labs`; `guide-workspaces` §17 + migration; the example has statements |
| Domain-independent, backward-compatible | — | no new doc kind, store or migration; old sheets: no intro, no map, old notebook lines, `withMaterials` returns them unchanged |

Files: `workspace/workspaceLab.ts`, `worksheet/run/LabBits.tsx` (new); `workspace.ts`, `workspaceGraph.ts`, `workspaceFormat.ts`,
`run/{TaskRun,TaskList,Notebook,MethodsTab,ResourcesTab,WorkspaceShell}.tsx`, `workspace.css`, `layers/ContextQuestion.tsx` (`after`),
`layers/layerChecks.ts`, the editor (`pickers`, `TaskFields`, `Sections`, `ContentItems`, `FindingsFields`, `editModel`,
`WorksheetEditor`), print (`workspacePrint.ts`, `WorksheetPrint.tsx`, css), locales `cogitaWorkspace`, `cogitaWorkspaceEditor`,
`cogitaWorkspacePrint`, `worldChecks`, `cogitaDataFormat`; `AiMcp.WorldChecks.cs`. Tests: `scripts/app-workspace-lab-check.mjs` +
`scripts/fixtures/workspace-lab.json` (small, neutral), `fullpage-drive.mjs` section 9. Decisions: DECISIONS.md L1–L11.

## Open points for the owner

- **L:** the eight labs themselves are unchanged — they need statements, orientation, a material library and pictures from their
  author (re-import; `check_import` lists every yes/no or choice finding without a statement). Cover and illustration files are
  uploaded as media.
- **W9 kept:** a bound workspace question still needs a base question in its group (`layer.boundNoGroup` / `boundNoBase`, must).
- **Renaming a task or finding id** in the editor orphans learner progress stored under the old id (P2-5).
- **Saving in the editor is not blocked** by must problems (the bar counts them); the import is blocked (P2-3).
- **P4-3:** a finding with an author `value` and no question prints filled in on the student sheet (given data, not a key).
- **Deliverable draft is saved on blur**, not on every keystroke (P1-10).

## Deploy

- **API deploy needed** for the MCP: regenerated `ImportFormats.json`, `ImportCheck.js` + `ImportCheck.locales.json`, and the
  `AiMcp.cs` / `AiMcp.WorldChecks.cs` descriptions.
- **Frontend**: the usual build into `docs/` by the owner.
- **No migration**, no new store, no new doc kind (also for the learning path: positions only).
