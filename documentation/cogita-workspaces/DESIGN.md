# Cogita problem-solving workspaces — design (2026-12-13)

Answer to [SPEC.md](SPEC.md). Judgement calls are numbered in [DECISIONS.md](DECISIONS.md) (W1…). Paths are relative to
`frontend/src/app/cogita/` unless they start with `frontend/`, `backend/`, `templates/` or `documentation/`.

**In one sentence:** a workspace is the existing doc kind `worksheet`, read through one new pure core (`workspace/`) that adds a
brief, resources, methods, findings, a deliverable and a task graph to the keys a worksheet already has — so every old worksheet
already *is* a workspace (without edges, findings or deliverable) and behaves, imports, exports and prints exactly as before.

**No migration, no new doc kind, no new store** (W1, W2). Learner state lives in the existing position `worksheet:<id>` (W6).

## 1. What exists (inspected 2026-12-13)

| Piece | Where | What it does today |
|---|---|---|
| Doc kind `worksheet`, JSON list `worksheets` | `kinds.ts` `DOC_KINDS`, `json.ts` `docLists`/`LIST_OF`/`DOC_ORDER`, `store.ts` `SHARED_DOCS` | sealed per entry like any doc; the import resolves every `"@name"` string inside the doc data (`refsIn`, unknown ones kept as `@name` — `layer.linkGone`) |
| Model | `layers/layers.ts` `readWorksheet`/`worksheetJson` (types `Worksheet`, `Phase`, `WorksheetTask`, `WorksheetStep`, `SharedValue`, `Purpose`) | name, subject, story, shared `data`, phases (`review`/`core`/`application`) → tasks with `towers`/`groups`/`slides`, `steps`, `final`, `formula`, `hints`, `solution`, `selfCheck`, `space`. Lenient reader (missing/duplicate ids renamed `p1`, `p1t2`), exact round trip |
| Questions | ordinary questions, `scope: "worksheet"`, `owner` = the sheet (`layers/layers.ts`, `store.ts` `contextCards`) — never scheduled outside; answers credit their group (`Card.bound`). A bound question with a correct answer **must** have a group with a base member (`layer.boundNoGroup`/`boundNoBase`) | |
| Run model | `worksheet/worksheetModel.ts`: `cardLookup` (bound first, then base, by id or `@name`), `planSheet` (stages formula → steps → final, numbering, `missing`), `answerable`, `stagesFor` (self-check = result only), `firstFailing`, `taskVerdict`, `sheetProgress`, `positionAfter` (position `worksheet:<id>`: `visited` = finished tasks, `step` = next, `done` = every answerable task) | |
| Run UI | `worksheet/WorksheetRun.tsx` (in a `FullFrame`): overview (phases, shared data, purpose legend, print links) → `TaskRun`: one `layers/ContextQuestion` per stage (`via: worksheet:<id>`, base help after a wrong answer), task hints (not recorded), self-check compare (never recorded), summary | each stage answered once (no retry), stage results only in React state — leaving a task mid-way loses them |
| Tab / routes | `worksheet/WorksheetTab.tsx` — `…/learn/<base>/arkusze[/nowy · /<id>[/edytuj · /druk[/klucz]]]`, also `arkusze/@<ref>`; `WorksheetList` cards (also used by `cogita-choose`) | |
| Print | `worksheet/WorksheetPrint.tsx` + `worksheetModel.ts` `printSheet` (never a value or solution) / `answerKey`; `@page worksheet` A4 in `worksheet.css` | |
| Editor | `worksheet/WorksheetEditor.tsx` (form or JSON; „Nowe pytanie liczbowe" creates a bound number question; saves `_authored` via `authoredStamp`) | |
| Checks | `layers/layerChecks.ts` (worksheet part: `layer.linkGone`/`otherOwner` for task links and stage questions, `layer.baseChanged`; `linkedOf` for the `_authored` stamp), Jint bundle `backend/Api/Library/ImportCheck.js` | |
| World | `worksheet/LayerLinks.tsx` (`TowerLayers` in a tower panel by `sheetTowers`; `PathLayerSteps`), `worldmap/wmPaths.ts` step `{worksheet}` done when the position is `done` | |
| Class | `classSession/sessionModel.ts` item `{worksheet, phase}` (`worksheetLinks` from task links + step/final questions), `Presenter.tsx` mounts `WorksheetRun mode="present"` | |
| Choose module | `choose/wayFacts.ts` (topics from task links + stage questions, share = visited/tasks, `done`), `ChooseStage.tsx` mounts `WorksheetRun` | |
| MCP | format part „Warstwy" (`layers/layersFormat.ts`, `locales/*/cogitaDataFormat.json`, `LAYERS_EXAMPLE`), guide `templates/cogita/warstwy-AI.md` (`guide-layers`), `get_knowledge_setup` section `worksheets` (`aiAccess/aiSnapshot.ts`, `backend/Api/Library/AiMcp.cs`) | |
| Reusable | flows (`FlowPlayer.tsx` with `FlowScope {owner}` guard), slides (`SlideView`/`SlideBody`), library passages (`reading/readingSpec.ts` `PassageRef {work, locator}`, `reading/PassageLines.tsx` `usePassage`), media (`media/MediaImage.tsx`, `MediaPlayer.tsx`, doc `media`), graphics (doc `graphic`), markup tables/charts (`Markup`), quantities/number grading (`check.ts`, `core/quantities.ts`, `sigFigs`), positions (`learn.ts` `FlowPosition`, `keepPosition`, `mergePosition`) | |

## 2. The schema (one JSON list `worksheets`, doc kind `worksheet`)

Every key of a worksheet keeps its meaning. New keys, all optional (absent = the old behaviour):

```json
{ "ref": "@lab/titration", "name": "Titration", "subject": "chemistry", "story": "old key — shown as the brief's context",
  "brief": { "role": "Lab analyst", "objective": "Find the acid concentration.", "context": "markup",
             "constraints": ["…"], "success": ["c within 2 %"] },
  "data": [ { "symbol": "M", "name": "molar mass", "value": 36.46, "unit": "g/mol" } ],
  "resources": [
    { "id": "r-proc", "name": "Procedure", "kind": "document", "text": "markup (tables, ```chart, $…$)" },
    { "id": "r-table", "name": "Readings", "kind": "dataset", "table": { "columns": ["V [mL]", "pH"], "rows": [[0, 1.2], [12.5, 7.0]] },
      "needs": ["t-vol"] },
    { "id": "r-src", "name": "Charter", "kind": "passage", "passage": { "work": "@lib/charter", "locator": "s. 3" } },
    { "id": "r-photo", "name": "Seal", "kind": "image", "media": "@m/seal" },
    { "id": "r-const", "kind": "reference", "values": [ { "symbol": "g", "name": "…", "value": 9.81, "unit": "m/s²" } ],
      "slides": ["@slide"], "graphic": "@graphic" } ],
  "methods": [ { "id": "m-titr", "name": "Acid–base titration", "text": "markup", "towers": ["@t/acids"], "groups": ["ph"],
                 "slides": ["@s/titration"], "flows": ["@flow/titration"], "sources": [ { "work": "@lib/chem-book", "locator": "s. 41" } ] } ],
  "findings": [
    { "id": "f-v", "name": "Volume used", "type": "number", "unit": "mL", "task": "t-vol", "question": "@q/tit-v" },
    { "id": "f-kind", "name": "Sample is", "type": "classification", "task": "t-class", "question": "@q/tit-kind" },
    { "id": "f-claim", "name": "Thesis", "type": "conclusion", "task": "t-thesis", "question": "@q/thesis", "verify": "own" },
    { "id": "f-given", "name": "Room temperature", "type": "measurement", "task": "t-vol", "value": 21.5, "unit": "°C" } ],
  "phases": [ { "id": "p1", "name": "Lab", "purpose": "core", "tasks": [
    { "id": "t-vol", "title": "Read the burette", "uses": ["r-proc"], "methods": ["m-titr"] },
    { "id": "t-conc", "title": "Concentration", "needs": ["f-v"], "uses": ["r-table"], "weight": 2,
      "content": [ { "text": "With V = {{finding:f-v}} …" }, { "slides": ["@s/moles"] },
                   { "question": "@q/tit-n", "label": "amount of NaOH" }, { "question": "@q/tit-c", "role": "final", "finding": "f-c" },
                   { "text": "Right — …", "role": "feedback", "when": "right" }, { "text": "c = n / V", "role": "conclusion" },
                   { "flow": "@flow/explain" }, { "resource": "r-table" } ],
      "steps": [], "final": "…", "formula": "…", "hints": ["…"], "solution": "…", "selfCheck": true, "space": 6,
      "complete": "correct" } ] } ],
  "deliverable": { "title": "Lab report", "text": "markup", "needs": ["t-conc"], "findings": ["f-c", "f-kind"],
                   "content": [ { "question": "@q/report-check" } ], "write": true, "model": "markup", "space": 12 } }
```

- **Brief** — `role`, `objective`, `context` (markup), `constraints[]`, `success[]`. Without `brief`, the old `story` is the
  context (`briefOf`). A plain string is read as the objective.
- **Resources** — what is shown is decided by the keys present, never by the subject: `text` (markup — documents, observations,
  reference texts, ```` ```chart ```` / tables / `$…$` included), `passage` (a library work + locator, read like reading questions),
  `media` (doc `media`: image, audio, video), `graphic` (doc `graphic`), `slides` (base slides), `table` (columns + rows — datasets,
  measurement series), `values` (symbol/name/value/unit — constants, measured values). `kind` is only a display hint
  (`document` · `passage` · `dataset` · `measurement` · `image` · `diagram` · `reference` · `media`). `needs` = unlocked later (task
  ids and/or finding ids, all must be met). The old `data` is the resource `~data` (`resourcesOf`), never written as a resource.
- **Methods** — `text`, links to towers (`towers`, `groups`), base `slides` and `flows`, and library `sources` (`{work, locator}`).
  Tasks name them in `methods`. Methods are always open.
- **Tasks** — the existing task plus `needs` (task ids and finding ids; `"task:x"`/`"finding:x"` disambiguate), `uses` (resource
  ids — a task whose resource is still locked is locked too), `methods`, `content` (ordered items, below), `complete`
  (`answered` = default and old behaviour; `correct` = done only when every question is right, retries allowed), `weight`
  (assessment, default 1). Phases stay the container of tasks (W4); a workspace without stages simply has one phase.
- **Content items** (`readContent`, each keeps an `id`, generated `c1`, `c2`… when absent): `{text, role: explain|feedback|conclusion,
  when?: right|wrong}` (feedback refers to the preceding question), `{slides}` / `{slide}`, `{question, label?, role?:
  question|formula|step|final, finding?}`, `{flow}` (an existing flow played in place, owner context), `{resource}` (show a resource
  inline). The legacy stages `formula`, `steps`, `final` are appended after `content` as question items with the keys `formula`,
  `step1…`, `final` (unless the content already asks that question), then the finding questions of the task that are not asked
  yet (key `~<finding>`): `taskItems(ws, task)`. For an old sheet this is exactly the stage list of `planSheet`.
- **Findings** — `id`, `name`, `type` (`number` · `text` · `choice` · `evidence` · `conclusion`; aliases `measurement`/`quantity`/
  `value`/`calculation` → number, `fact`/`observation`/`date` → text, `classification`/`category` → choice, `source`/`quote`/
  `citation` → evidence, `claim`/`interpretation`/`argument`/`thesis` → conclusion), `task` (the producing task — required), `question`
  (the question whose answer submits it), `value` (the author's verified value; else the question's correct answer), `unit`,
  `verify` (`key` default | `own`), `note`. Evidence values carry `{text?, passage?, lines?, resource?}`.
- **Deliverable** — `title`, `text`, `needs` (default: the tasks of its `findings`), `findings` (assembled in this order),
  `content` (graded items, same as a task), `write` (the learner's own text — kept, not graded), `model` (model answer, shown after
  submitting and in the key), `space` (print lines, default 10). In the graph and the position it is the node `~deliverable`.
- **Assessment** is computed, not authored (W8): per question the first and the best attempt (`independent` · `assisted` · `wrong`),
  per task `independent` · `assisted` · `partly` · `wrong` · `open` · `unrated`, the whole by task weight (`assessment`).
- **References**: `@name` strings inside the doc are resolved by the existing import (questions, towers, slides, flows, media,
  graphics); plain ids (`needs`, `uses`, `methods`, `findings`, `task`) are local to the workspace. Library works stay as written
  (`@lib/…`, resolved by the passage reader like reading questions). Authored ids must not start with `~` or contain `|`.
- In markup of a task, `{{finding:<id>}}` shows the VERIFIED value of that finding (`withFindings`; `…` while not verified).
- Import also accepts the list name `workspaces` (alias of `worksheets`, P3); export writes `worksheets`.

## 3. The graph (`workspace/workspaceGraph.ts`)

Nodes: the tasks and `~deliverable`. Edges (`deps`): a needed task; a needed finding → its producing task; a used resource →
whatever the resource's `needs` name. Rules (`validateWorkspace`, no cards needed): **must** `workspace.cycle` (each cycle once,
`[a, b, a]`), `unknownNeed`, `unknownResource`, `unknownMethod`, `unknownFinding` (a content item or the deliverable names a finding
that does not exist), `duplicateId` (across tasks, findings, resources, methods), `reservedId`, `findingNoTask`, `findingNoValue`
(no question, no value, not named by an item), `findingElsewhere` (an item of task A claims a finding of task B); **should**
`deliverableEmpty`; **info** `findingUnused`. With cards/stored forms (`planProblems` / `contentProblems`): **must**
`questionMissing` (new content items only — missing legacy stages stay `layer.linkGone`), **should** `findingForm` (e.g. a number
finding asked by a choice question), `taskEmpty` (only in an extended workspace). An old worksheet yields nothing (checked).

State per node (`taskAvailability(ws, done)`): `done` (in the learner's done set), `available`, or `locked` with **reasons** — only
what is still missing: `{kind: task, id}`, `{kind: finding, id, task}`, `{kind: resource, id, reasons}` (a used resource still
locked, with its own reasons). Nodes on a cycle are locked naming each other. `unlockFrontier(ws, done, target)` = the open
ancestors to do first. A finding is verified when its task is done (`findingReady`). Independent tasks: any order. The graph's
`order` is Kahn's order with document order as tie-break (used for "next").

## 4. Plan with cards (`workspace/workspacePlan.ts`)

`planWorkspace(ws, look, phase?)` → per task `{id, task, phase, n, items (questions with card | null), missing, answerable,
complete, weight}`, the deliverable (n = 0) and per finding `{finding, card, key}`. `look` is the existing `cardLookup(lib, bound,
base)` from `worksheetModel.ts`. Answerable = a question with a card (as before) **or** (new) content without any question (read →
"done"). `keyValueOf(card, finding)` turns the correct answer into a typed value: number + unit; `one`/`many`/`truefalse`/`order` →
choice; `text`/`gap`/`date`/`build`/`match` → text; `lines`/`label`/`span` → evidence with the passage and the lines; `many` is
sorted (cards shuffle their options per seed).

## 5. Learner state (`workspace/workspaceState.ts`) — position `worksheet:<id>`, nothing new on the service

- `visited` = done tasks and `~deliverable` (old readers — choose progress, question-path steps, the list card — keep working),
  `step` = next task (first *available* not-done task in document order), `done` = every answerable task and an answerable
  deliverable. For an old worksheet without events: byte-identical to `positionAfter` (checked).
- `chapters` (a set, united by `mergePosition`) carries events, one string each: `ws:s|<finding>|<ms>|<r|w|p|o>|<given ≤400>`
  (submitted), `ws:m|<task>|<item>|<ms>|<i|a|w>` (a question answered: independent / assisted / wrong), `ws:h|<task>|<n>` (task
  hints shown), `ws:x|<key>|<ms>|<text ≤4000>` (own text, e.g. the deliverable), `ws:d|<task>` (done — `visited` itself is
  newer-wins in `mergePosition`, so two offline devices would lose a task; the event is united). Write events at every answer, not
  only at the end of a task: leaving mid-task loses nothing (`resumeAt`), revisiting the brief/resources/notebook never touches
  progress (W6, W7).
- **Submitted ≠ verified** (W5): a submission stays in the notebook with its grade; downstream tasks (`inputsFor`, `withFindings`) see
  only `verifiedValue`: once the producing task is done, the key value (author `value` or the question's correct answer). With
  `verify: "own"` the learner's own submission when it was graded right (latest submission counts), otherwise the key. A question
  without a correct answer (open prompt): the own submission (`source: own`). A wrong answer in task 1 never flows into task 2.
- **Independent vs assisted** (W8): `stageMark({correct, hints, tries, helped})` — independent = right at the first try, no question
  hint, no task hint, no help/solution seen; assisted = right otherwise; wrong. `taskResult` / `assessment` use the first and the best
  mark per question. Answers are still recorded to knowledge as today (`ContextQuestion`, `via: worksheet:<id>`) — assessment is a
  view, it adds no second grading.

## 6. Old worksheets are workspaces (W3)

`readWorkspace` = `readWorksheet` + new keys (empty when absent; `extended: false`). `workspaceJson` = `worksheetJson` + the new
keys only where set — for an old sheet the very same JSON. Proven by `app-workspace-core-check` on `LAYERS_EXAMPLE`,
`fixtures/layers-sample.json` and the ISS sheet: identical worksheet part, identical written JSON, identical stages/cards/numbers/
missing refs/answerability vs `planSheet`, identical positions vs `positionAfter` and progress vs `sheetProgress`, no problem,
everything available. Old JSON imports are untouched (the doc data goes through the generic import). `readWorksheet`,
`worksheetJson`, `planSheet`, `printSheet`, `answerKey` stay and keep their callers until a package replaces a caller.

## 7. Domain neutrality

No code path knows a subject. Physics calculations, chemical measurements, historical evidence and literary arguments differ only
in content: which question forms ask (number + unit + tolerance + sigFigs; one/many classification; lines/span evidence on a library
passage; text/order reconstruction), which resource keys show material (table, values, passage, media, text), the finding type, and
words. `subject` stays a free label. The four validation fixtures in `app-workspace-core-check` (drop test, titration, town charter,
poem) run through the same functions with no problem.

## 8. Packages (run in parallel after P0; disjoint files)

All packages: read SPEC, AGENT-RULES, this file (§1–§7, "P0 as built"), DECISIONS. Build against the P0 API; need a change in
`workspace/*` → write it into DECISIONS (P0 files are frozen during the round; the integration applies agreed changes). New UI text
only in the package's **own new locale file** (en/de/pl); `cogitaWorksheet.json` is frozen (its keys stay in use). Never edit
`layers/layers.ts`, `learn.ts`, `json.ts` (except P3), `worksheetModel.ts` (except P1).

### P1 — Learner workspace UI, mobile-first (~5–6k lines to read)
- **Own**: `worksheet/WorksheetRun.tsx` (keep the export, props and `FullFrame`; becomes the workspace shell), new
  `worksheet/run/*` (suggested: `WorkspaceShell.tsx`, `TaskList.tsx` (locked tasks visible with reasons + "do first"),
  `TaskRun.tsx` (content items in order; question items via `ContextQuestion`; feedback `when`; conclusion; flow items through
  `FlowPlayer` with owner context; `complete: "correct"` retries; marks/submit/hint events written at every answer; self-check kept),
  `ResourcesTab.tsx` (text/markup, `usePassage`, table, values = `SharedData`, `MediaImage`/`MediaPlayer`, slides, graphic; locked
  resources with reasons), `MethodsTab.tsx` (towers link to the world/tower panel, slides, flows, passages), `Notebook.tsx`
  (submitted vs verified side by side), `DeliverableView.tsx` (findings assembled, graded items, own text `ws:x|~deliverable`, model
  after submit), `AssessmentView.tsx`), pure run logic `worksheet/run/taskRunModel.ts`, `worksheet/useSheet.ts` (add
  `useWorkspacePlan`), `worksheet/WorksheetTab.tsx` (routes `arkusze/<id>[/<tab>[/<task>]]` — tabs e.g. `zadania`, `materialy`,
  `metody`, `notatnik`, `wynik`; `druk`, `edytuj`, `nowy` stay reserved), `worksheet/worksheetModel.ts` (`sheetTowers`/`sheetGroups`
  also from methods and content questions — feeds `LayerLinks`, `wayFacts`), `worksheet/LayerLinks.tsx`, `worksheet/worksheet.css`,
  new `worksheet/run/workspace.css`, locale **`cogitaWorkspace.json`**.
- Old sheets: same overview/stages/self-check as today inside the "tasks" view; tabs appear only when they have content (an old
  sheet shows brief = story, resources = shared data, no methods/notebook/deliverable). `mode="present"` (class sessions): read-only,
  nothing recorded, `phase` filter kept. Phone first: one column, sticky bottom tab bar, large targets; the open tab and task live
  in the route so back/forward and reload return to the same place.
- Check: `frontend/scripts/app-workspace-run-check.mjs` (taskRunModel: item sequence, feedback visibility, retry/complete rules,
  events per answer, resume after reload, present mode writes nothing; old ISS sheet runs the same stages).
- Do not touch: `workspace/*`, `WorksheetEditor.tsx`, `WorksheetPrint.tsx`, `layers/*`, `json.ts`, `classSession/*`, `choose/*`.

### P2 — Authoring UI (~4k)
- **Own**: `worksheet/WorksheetEditor.tsx` (keep export/props; JSON mode = `workspaceJson`), new `worksheet/editor/*` (brief,
  resources with `needs`, methods with tower/slide/flow/source pickers (`TreePick`/existing pickers), findings (type, unit, verify,
  producing task, question; „new question" creates a bound question of the matching form with `scope: worksheet`, `owner`, a group),
  task extras (`needs`, `uses`, `methods`, `content` items with ↑/↓, `complete`, `weight`), deliverable, a graph view (levels by
  `workspaceGraph().order`, locked-by lines, `validateWorkspace` + `planProblems` shown live)), pure `worksheet/editor/editModel.ts`
  (rename an id → every reference follows; delete → references removed; new ids never collide or start with `~`), locale
  **`cogitaWorkspaceEditor.json`**. Saves `{...workspaceJson(w), _authored: authoredStamp(lib, 'worksheet', data, id)}`.
- Check: `frontend/scripts/app-workspace-editor-check.mjs` (editModel round trips; an old sheet edited and saved without new
  fields writes exactly `worksheetJson`).
- Do not touch: `WorksheetRun.tsx`, `worksheet/run/*`, `workspace/*`, `layers/*`.

### P3 — Import/export, checks, fixtures (~5k)
- **Own**: `layers/layerChecks.ts` (worksheet part: `questionRefsOf`/`linkRefsOf` for `layer.linkGone`/`otherOwner`; `validateWorkspace`
  + `contentProblems(ws, formOf)` mapped to issues `workspace.*` with level as given; `linkedOf` for `_authored` from
  `questionRefsOf` + method towers/groups), `cogita/json.ts` (only: `workspaces` accepted as alias of `worksheets` on import),
  `importCheck/knowledge.ts` (the alias), `locales/*/worldChecks.json` (texts `worldChecks.workspace.<code>.message`),
  `frontend/scripts/fixtures/workspace-sample.json` (the four domains of the core check, importable cleanly — every bound question
  in a group with a base member) and `workspace-broken.json` (every `workspace.*` code once), check
  `frontend/scripts/app-workspace-checks-check.mjs` (import preview, `check_import` via the Jint bundle path as in
  `app-layers-checks-check` §6, world checks; old fixtures give no `workspace.*`), `backend/Api.Tests/ImportCheckChecks.cs` /
  `WorldChecksChecks.cs` (one case each, if the bundle is regenerated locally).
- Do not touch: `workspace/*`, `worksheet/*`, MCP texts. Do not regenerate `ImportCheck.js` except for a local test (integration
  does it).

### P4 — MCP format, guide, print view and answer key (~4k)
- **Own**: new `workspace/workspaceFormat.ts` (`workspacesDescription(): string`, `WORKSPACE_EXAMPLE` — a short syntax example,
  neutral, with groups + base members) and the one call inside `layers/layersFormat.ts` `layersDescription()`;
  `locales/*/cogitaDataFormat.json` (keys `workspaces.*`); new guide `templates/cogita/warsztaty-AI.md` (`guide-workspaces`: when a
  workspace, brief/resources/methods/tasks/findings/deliverable, the DAG and verified values, one paragraph per domain as examples,
  checks, checklist); worksheet paragraph of `templates/cogita/warstwy-AI.md`; `frontend/scripts/import-formats.mjs` (register
  `guide-workspaces`, `example-workspace`); `aiAccess/aiSnapshot.ts` (only if the `worksheets` section drops keys);
  `backend/Api/Library/AiMcp.cs` (descriptions: worksheets = workspaces), `AiMcp.WorldChecks.cs` (descriptions of `workspace.*`),
  `backend/Api.Tests/AiAccessChecks.cs`. Print: `worksheet/WorksheetPrint.tsx`, new `worksheet/print/workspacePrint.ts` (pure:
  brief box, resources (text, values, tables; passage = work + locator; media/graphic by name), methods, tasks with explain texts,
  prompts and answer lines, "needs" line per task, an empty notebook table of findings (name, unit, space), deliverable lines; key:
  stage values as today, findings' key values, feedback/conclusions, model), `worksheet/print/workspacePrint.css`, locale
  **`cogitaWorkspacePrint.json`**. The old print stays byte-identical for old sheets (reuse `printSheet`/`answerKey`).
- Check: `frontend/scripts/app-workspace-print-check.mjs` (old sheets' print model unchanged; a new sheet never prints a key value,
  model or conclusion on the student sheet; the key has them) and `app-layers-format-check` still passing.
- Do not touch: `workspace/workspace*.ts` (P0), `worksheet/run/*`, `layers/layerChecks.ts`.

### P7 — Integration (last, alone)
1. Apply agreed P0 changes from DECISIONS; regenerate `node scripts/ksiazka-guide.mjs`, `node scripts/import-formats.mjs`,
   `node scripts/import-check-bundle.mjs` (in this order).
2. Consumers outside the packages (small, targeted): `classSession/sessionModel.ts` `worksheetLinks` → links of `taskItems`
   questions + method towers; `choose/wayFacts.ts` worksheet branch → topics from `questionRefsOf`, share over `requiredOf` (with
   the deliverable), `done` from the position (the choose files were being changed by the user on 2026-12-13 — re-read first);
   `worldmap/wmPaths.ts` unchanged (done = position `done`).
3. `npm run app:check`, `npx tsc -p . --noEmit`, `npm run app:i18n`, `vite build` into a scratch folder, `dotnet build`,
   `Api.Tests`; load `workspace-sample.json` through the app import; old worksheets (`layers-sample.json`, `LAYERS_EXAMPLE`,
   `templates/cogita/przyklad-*.json`) unchanged.
4. Write `SUMMARY.md` here; as-built lines in `documentation/COGITA.md`, `ARCHITECTURE.md` (cogita row: `workspace/`), `JSON.md`,
   `MCP.md`.

## P0 as built (2026-12-13) — the API to build against

Files: `workspace/workspace.ts`, `workspace/workspaceGraph.ts`, `workspace/workspacePlan.ts`, `workspace/workspaceState.ts` (pure, no
React; safe for the Jint bundle — they import only `layers/layers.ts`, `core/jsonKit`, `core/i18n`, types). Check:
`frontend/scripts/app-workspace-core-check.mjs` (83 checks). No locale file (no UI text in P0); no existing file changed.

`workspace/workspace.ts`
- Constants: `RESERVED = '~'`, `DELIVERABLE = '~deliverable'`, `DATA_RESOURCE = '~data'`, `FINDING_TYPES`, `RESOURCE_KINDS`.
- Types: `FindingType`, `PassageRef {work, locator}`, `FindingValue` (`{type:'number', value: number|null, unit?, text}` |
  `{type:'text'|'conclusion', text}` | `{type:'choice', choices}` | `{type:'evidence', text, passage?, lines?, resource?}`), `Brief
  {role?, objective?, context?, constraints, success}`, `ResourceKind`, `DataTable {columns, rows}`, `Resource {id, name, kind, text?,
  passage?, media?, slides, graphic?, table?, values: SharedValue[], needs, legacy?}`, `Method {id, name, text?, towers, groups,
  slides, flows, sources: PassageRef[]}`, `Finding {id, name, type, task, question?, value?, unit?, verify: 'key'|'own', note?}`,
  `TextRole`, `QuestionRole`, `ContentItem` (kinds `text {text, role, when?}` · `slide {slides}` · `question {question, label, role,
  finding?}` · `flow {flow}` · `resource {resource}`, each with `key`), `WsTask extends WorksheetTask {needs, uses, methods, content,
  complete: 'answered'|'correct', weight}`, `WsPhase extends Phase {tasks: WsTask[]}`, `Deliverable {title, text?, needs, findings,
  content, write, model?, space}`, `Workspace extends Worksheet {phases: WsPhase[], brief, resources, methods, findings,
  deliverable, extended}` (a `Workspace` is a valid `Worksheet` for every old helper).
- `readWorkspace(id, data): Workspace`, `workspaceJson(w): Record<string, unknown>` (round trip `readWorkspace(id, workspaceJson(w))`
  = `w` without `ref`/`authored`), `readContent(raw)`, `contentJson(items)`, `readFindingType(v)`, `readFindingValue(type, raw,
  unit?)`, `findingValueJson(v)`, `readPassageRef(raw)`, `parseDecimal(s)`.
- Views: `tasksOf(w)`, `phaseOf(w, task)`, `briefOf(w)` (story fallback), `resourcesOf(w)` (`~data` first), `legacyItems(task)`,
  `taskItems(w, task)` (content → legacy stages → finding questions; items carry their `finding`), `deliverableItems(w)`,
  `questionRefsOf(w)`, `linkRefsOf(w) → {towers, groups, slides, flows, media, graphics, passages}`.

`workspace/workspaceGraph.ts`
- `NeedRef`, `resolveNeed(w, raw)`; `WorkspaceGraph {nodes, deps, order, cycles}`, `workspaceGraph(w)`.
- `WorkspaceLevel`, `WORKSPACE_CODES`, `WorkspaceCode`, `LEVEL_OF`, `WorkspaceProblem {code, level, at, ids}`,
  `validateWorkspace(w)`.
- `LockReason` (`task` · `finding {task}` · `resource {reasons}`), `NodeState`, `Availability {state, reasons}`, `findingReady(f,
  done)`, `resourceAvailability(w, done)`, `taskAvailability(w, done)` (incl. `~deliverable`), `unlockFrontier(w, done, target)`,
  `taskById(w, id)`.

`workspace/workspacePlan.ts`
- `PlannedItem`, `WsTaskPlan {id, task|null, phase|null, n, items, missing, answerable, complete, weight}`, `PlannedFinding {finding,
  card, key}`, `WorkspacePlan {ws, tasks, deliverable, findings}`.
- `planWorkspace(ws, look: CardLookup, phase?)`, `planOf(plan, id)`, `askedItems(taskPlan)`, `keyValueOf(card, finding?)`,
  `planProblems(plan)`, `contentProblems(ws, formOf: (ref) => form | null)` (the same rules from stored question forms — for
  `layerChecks`/`check_import`).

`workspace/workspaceState.ts`
- `WORKSPACE_POSITION(id)` (= `worksheet:<id>`), `Grade`, `Mark`, `SUBMIT_MAX` (400), `TEXT_MAX` (4000), `givenText(given)`,
  `gradeOf(outcome, open?)`, events `submitEvent(finding, at, grade, given)`, `markEvent(task, item, at, mark)`, `hintEvent(task, n)`,
  `doneEvent(task)`, `textEvent(key, at, text)`, `stageMark({correct, hints?, tries?, helped?})`.
- `Submission {finding, at, grade, text, count}`, `ItemMarks {first, best, tries, at}`, `WorkspaceState {done, finished, step, at,
  submissions, marks (key "<task>|<item>"), hints, texts}`, `readWorkspaceState(position)`.
- `requiredOf(plan)`, `nextPosition(plan, had, {finished?, events?, now, ref?}) → FlowPosition` (pass the WHOLE plan; give it to
  `learner.keepPosition`), `WorkspaceProgress {done, next, finished, tasks}`, `workspaceProgress(plan, state)`.
- `Verified {value, source: 'key'|'own'}`, `NotebookEntry {finding, state: locked|open|submitted|verified, submitted?, verified?}`,
  `verifiedValue(plan, state, id)`, `notebook(plan, state)`, `inputsFor(plan, state, taskId)`, `findingText(value)`,
  `withFindings(text, plan, state, pending?)`.
- `TaskResult`, `resumeAt(plan, state, task)`, `taskComplete(plan, state, task)`, `taskResult(plan, state, task)`, `Assessment
  {results, total, independent, assisted, partly, wrong, open, independentShare, solvedShare}`, `assessment(plan, state)`.

Typical run loop (P1): `ws = readWorkspace(doc.id, doc.data)`; `plan = planWorkspace(ws, cardLookup(lib, bound, base))`; `state =
readWorkspaceState(learner.progress.positions.get(WORKSPACE_POSITION(ws.id)))`; on each answer of a question item →
`learner.keepPosition(nextPosition(plan, had, {now, events: [markEvent(task, item.key, now, stageMark({...})), …(item.finding ?
[submitEvent(item.finding, now, gradeOf(outcome), given)] : [])]}))`; when `taskComplete` → the same with `finished: task`.
