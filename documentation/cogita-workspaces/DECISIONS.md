# Decisions — Cogita problem-solving workspaces (2026-12-13)

Every judgement call made while building SPEC.md. Append as W1, W2, … (P0) and P<n>-<m> (packages); re-read before writing.

## P0 (2026-12-13)

W1. **No new doc kind: a workspace is the doc kind `worksheet`**, JSON list `worksheets` (import also accepts `workspaces`), tab and
    routes `arkusze`, position `worksheet:<id>`, questions `scope: "worksheet"`. Every existing reader (class sessions, question-path
    steps, tower panels, the choose module, MCP sections, checks) keeps working on new workspaces too, and old worksheets need no
    conversion. A second kind would have doubled all of that for one concept.
W2. **No migration, no new service store.** Everything is doc data (sealed per entry) and the existing position batch.
W3. **Old worksheet = workspace without edges.** `readWorkspace` wraps `readWorksheet` (same ids, order, defaults) and adds the new
    keys; `workspaceJson` wraps `worksheetJson` and writes new keys only where set. The legacy stages (`formula` → `steps` → `final`)
    are content items appended after `content`, keyed `formula`/`step<n>`/`final`. Proven identical (stages, cards, numbers,
    answerability, positions, progress) on `LAYERS_EXAMPLE`, `layers-sample.json` and the ISS sheet.
W4. **Phases stay the only container of tasks.** A top-level `tasks` list was rejected: every old consumer (print, class session
    `phase`, checks, choose) reads `phases[].tasks[]`; a workspace that needs no stages has one phase.
W5. **Submitted ≠ verified.** A finding becomes verified when its producing task is done (whatever the learner answered); its value
    is the key (author `value`, else the question's correct answer). `verify: "own"` lets a RIGHT own answer stand (useful where
    several answers are right, or for generated parameters); a question without a correct answer passes the own submission. Downstream
    tasks, `{{finding:id}}` and the deliverable read only verified values, so a mistake never cascades. This continues P3-5 of the
    layers build ("after a wrong step the run goes on with the correct value").
W6. **Learner state = events in `FlowPosition.chapters`** of `worksheet:<id>` (`ws:s|…` submitted, `ws:m|…` marks, `ws:h|…` hints,
    `ws:x|…` own texts, `ws:d|…` done). `chapters` is a set united by `mergePosition`, so devices merge without a new store; the latest
    entry per key wins when reading. Events are written at every answer, so a task left mid-way resumes (`resumeAt`). Submissions are cut
    at 400 characters (like `AnswerRecord.given`), own texts at 4000.
W7. **`ws:d|<task>` besides `visited`.** Inspection showed `mergePosition` takes `visited`/`step` from the NEWER position (only
    `done`, `goals`, `chapters`, `took` are united): two devices finishing different tasks offline would lose one. The done event is
    united; `readWorkspaceState.done` = `visited` ∪ done events, and `nextPosition` folds both back into `visited`. Old sheets without
    any events get no done event, so their positions stay byte-identical to `positionAfter`.
W8. **Assessment is computed, not authored.** Per question the first and the best attempt: independent (right at the first try,
    no question hint, no task hint, no help or solution seen), assisted (right otherwise), wrong. Per task independent / assisted /
    partly / wrong / open / unrated (done without marks — old progress or the projector); the whole by task `weight`. Answers keep
    being recorded to knowledge as before; the assessment adds no second grading path. Optional `complete: "correct"` makes a task
    finish only when every question is right (retries allowed, then assisted).
W9. **Kept: bound questions need a group with a base member** (`layer.boundNoGroup` / `boundNoBase`, must). Workspace questions
    that only make sense in one problem ("read this burette", "the year of this charter") still need a base sibling in their group
    (or `scope: "base"`). Relaxing it for `scope: "worksheet"` is easy (their answers now count for the workspace assessment) but
    changes a documented rule of the layers guide and the MCP descriptions — left as a question for the owner; the fixtures follow
    the rule.
W10. **Locks.** A task is locked while a needed task is not done, a needed finding's task is not done, or a used resource is still
    locked (resources unlock by their own `needs`). Locked tasks stay listed with only the MISSING reasons and the open tasks that
    lead there (`unlockFrontier`). Tasks on a cycle are locked naming each other; the cycle is a must of the checks. Methods never lock.
W11. **"Next task"** = the first available, not-done task in document order (Kahn order breaks ties the same way); with no edges this
    is exactly the old "first unvisited task".
W12. **Content without questions is answerable** (new): a task whose authored `content` has no question at all is done after
    reading. A task with no content and no question stays unanswerable as before.
W13. **References** in the new keys need no new import code: the existing import resolves `"@name"` strings inside layer docs and
    keeps unknown ones; local ids (`needs`, `uses`, `methods`, `findings`, `task`) are plain strings and untouched. Authored ids must
    not start with `~` (reserved: `~deliverable`, `~data`, `~<finding>` items) or contain `|` (event separator).
W14. **Keys of `many` answers are sorted** — cards shuffle options per seed, so the correct-option order is not stable.
W15. **Locale files**: P0 has no UI text. Each package owns one new locale file; `cogitaWorksheet.json` is frozen (its keys stay used).

## P3 — import/export, checks, fixtures (2026-12-13)

P3-1. **One implementation, three places.** The workspace rules live only in `workspace/` (`validateWorkspace`, `contentProblems`);
    `layers/layerChecks.ts` puts them into words once (worksheet branch of `check`). That one function already feeds the import
    preview (`importProblems` → `ImportReviewPanel`), `check_import` (`importCheck/knowledge.ts`) and the world checks
    (`layerFindings` → `worldChecks.ts` → MCP `get_world_checks`); no second path. `must` blocks the import (`blocksImport`), the rest
    warns. Each issue is one line per workspace and code (ids `[workspace id]`, entity = the workspace by `@name`), the place inside
    (task / finding / material / method / deliverable) is in the text (`worldChecks.workspace.at.*`).
P3-2. **Two codes of P3, computed in `layerChecks.ts`, not in `workspace/`**, because they need the raw doc and the base:
    `workspace.passageInvalid` (must) — a passage of a material, a source of a method or an evidence value that is given but has no
    `work` (the reader drops it silently), or whose `work` is an entry of THIS base that is a question or of a base-defined kind (a tower,
    a slide …) and therefore no work; `workspace.resourceEmpty` (should) — a material that shows nothing. Library works themselves
    cannot be checked here (they live in the Library, the browser opens them; the import keeps `@lib/…` as written) — so only what is
    certainly wrong is reported. If P7 wants these codes in `WORKSPACE_CODES`, `resourceEmpty` can move to `validateWorkspace` as is;
    `passageInvalid` needs the raw data and the entity lookup.
P3-3. **New references reuse the layer codes.** Towers/groups/slides/flows of methods, slides/media/graphics of materials and slides/flows
    of content items that point nowhere → `layer.linkGone` (new `layer.what.media` / `.graphic`); a question of the new content,
    of a finding or of the deliverable bound to ANOTHER owner → `layer.otherOwner`; a missing question of the new content →
    `workspace.questionMissing` only (never also `linkGone`; missing legacy stages stay `linkGone`, as P0 decided). Media of a
    material: `layer.mediaNoFile` (info) / `layer.mediaUnreadable` (must) as for episodes. `graphic` added to the docs `layerChecks`
    reads. The authoring stamp (`linkedOf`) also counts groups of content/finding/deliverable questions and method towers/groups.
P3-4. **Old worksheets: proven identical.** For an old sheet the new branch adds nothing, and the old loop is untouched (same order, so
    the same `linkGone` text and stamp key order). Checked ad hoc against the HEAD `layerChecks.ts` on `layers-sample.json`,
    `layers-broken.json` and `LAYERS_EXAMPLE`: import issues, world findings and stamps byte-identical; the permanent check
    asserts no `workspace.*` on them.
P3-5. **Alias `workspaces`** is read in `planImport` as a second `worksheet` list right after `worksheets` (both may be present),
    and `importCheck/knowledge.ts` `DOC_LISTS` has it at the same position (the `d:<kind>:<n>` ids of `restoreBase` stay aligned).
    Export always writes `worksheets`.
P3-6. **Fixtures.** `workspace-sample.json` = the four domains of the core check (physics drop test, chemistry titration, history
    charter, literature poem), each bound question in a group with a base member about a tower (W9), plus intentional structures that
    must stay silent: material opened later, independent tasks, a reading-only task, a question without correct answer, a finding
    with an author value and no question, `verify: "own"`, `complete: "correct"`, `weight`, a brief given as a plain string.
    `workspace-broken.json` = every `workspace.*` code (15 of P0 + 2 of P3) exactly once and nothing else.
P3-7. **No C# change, no bundle regeneration.** The server path is tested with a freshly built in-memory bundle
    (`import-check-bundle.mjs` `bundle()`), as `app-layers-checks-check` §6 does; `ImportCheck.js`/`ImportCheck.locales.json` are left
    for P7, so `Api.Tests` cases for workspaces were not added (they would test the stale bundle).

## P2 — authoring UI (2026-12-13)

P2-1. **The editor reads the stored doc, not the `Worksheet` prop.** `WorksheetTab` (P1) still passes `readWorksheet(...)`, which drops
    the new keys; the editor looks the doc up in `lib.docs('worksheet')` by id and reads it with `readWorkspace` (fallback:
    `worksheetJson(prop)`). Props and export unchanged.
P2-2. **Save = `saveData(draft)` = `workspaceJson(readWorkspace(id, workspaceJson(draft)))`.** The re-read drops empty fields (an empty
    brief disappears, `''` → absent). Old sheet unedited → exactly `worksheetJson` (checked on LAYERS_EXAMPLE, layers-sample, ISS);
    old sheet with an old field edited → still no new key. `_authored` is renewed on every save as before; `_`-keys survive (`saveDoc`).
P2-3. **Saving is never blocked by problems.** Authors save drafts; the bar shows "N must problems" and the Graph tab lists all
    (`validateWorkspace` + `planProblems` with the cards), live on every change and also on the JSON text while it parses.
P2-4. **Problem texts live in `cogitaWorkspaceEditor.problem.<code>`**, not in P3's `worldChecks.workspace.*` — no cross-package key
    dependency during the round. P7 may switch to the world-check texts and drop these 15 keys.
P2-5. **Ids.** New ids `<phase>t<n>`, `f<n>`, `r<n>`, `m<n>`, unique across tasks/findings/resources/methods/phases, never `~…` or
    with `|`/spaces (`idVerdict`, `cleanId`). Renaming is on blur and only when valid. Renaming a task or finding changes the
    learner events keyed by it (`ws:d|…`, `ws:m|…`, `ws:s|…`) — existing learner progress for that id is orphaned; no warning shown.
P2-6. **Rename follows every reference** (needs with/without `task:`/`finding:` prefix — prefix kept, resource needs, deliverable
    needs/findings, finding `task`, content `finding`/`resource`, evidence `resource`, `{{finding:id}}` in all markup: task text,
    hints, solution, content texts, brief context, story, resource/method texts, deliverable text/model). **Delete** removes the
    references; a deleted task's findings stay with `task: ''` (the check says `findingNoTask`, the author reassigns); a deleted
    finding's `{{finding:id}}` markup is left as written; content items showing a deleted resource are removed. Deleting a phase
    deletes its tasks the same way.
P2-7. **„New question" for a finding / content item** creates a bound question in the form matching the finding type (number → `number`
    with the unit, choice → `one`, evidence → `lines` on the passage of the task's first used passage resource, else `text`,
    text/conclusion → `text` with no answer = open). `group` = the task's first group, else its methods' first group; W9 still needs a
    base member in that group, which the author adds (the checks say so). Needs a saved workspace (owner).
P2-8. **Graph view** = SVG, levels left→right from `workspaceGraph().order` (level = 1 + max level of deps), document order within a
    level, cycle nodes in an extra last column in red; edges solid (task), dashed (finding, via), dotted (resource opened by a task);
    "locked by" = `taskAvailability(ws, ∅)` reasons. A list below repeats it for phones/screen readers. Tabs are editor state,
    not the route (routes are P1's `WorksheetTab`).
P2-9. **Tables are typed as text** (columns by commas, rows one per line, cells by `;`; numbers with `,` or `.` become numbers).

## P1 — learner UI (2026-12-13)

P1-1. **`WorksheetRun` keeps its export, props and `FullFrame`**; the route-aware variant is a second export `WorkspaceRun` (same
    props + `at`/`onAt`), used only by `WorksheetTab`. Other hosts (Zajęcia, Wybór nauki, `ChooseStage`) keep tab/task in component
    state. `PhaseHead`, `PurposeLegend`, `SharedData` moved to `worksheet/run/sheetBits.tsx` and are re-exported from `WorksheetRun.tsx`
    (P4's `WorksheetPrint` imports keep working; avoids an import cycle shell ↔ tabs).
P1-2. **Routes**: `arkusze/<id>` = tasks list, `arkusze/<id>/zadania/<task>`, `arkusze/<id>/{zlecenie|materialy|metody|notatnik|wynik}`.
    Unknown words fall back to the task list; `druk`, `edytuj`, `nowy` stay reserved (checked).
P1-3. **The run receives the `Worksheet` the host read** (often `readWorksheet` without the new keys): `workspaceOf(lib, sheet)` re-reads
    the stored doc with `readWorkspace` (fallback: `readWorkspace(id, worksheetJson(sheet))`). Hosts need no change.
P1-4. **Old worksheets now write events too** (`ws:m`, `ws:h`, `ws:d`) when a learner answers — that is what makes "leave mid-task,
    lose nothing" true for them as well. `visited`/`step`/`done` stay exactly as before (old readers unaffected); only `chapters`
    grows. The task is finished at its last answer (before "Dalej"), not after the last "Dalej".
P1-5. **A done task opens on its summary** (verdict, values, notebook entries, solution) with "Solve again"; a new attempt counts answers
    from its start time (`itemLog(…, since)`), while the assessment keeps the FIRST answer ever (honest "independent"). The attempt
    start is component state (leaving mid re-solve returns to the summary). Before: opening a done task restarted it.
P1-6. **Run sequence** (`runView`): everything up to the first unanswered question is shown; `feedback` items belong to the nearest
    preceding question and appear only after it is answered and `when` matches its latest mark; the question just answered stays
    mounted ("held") with its feedback until "Dalej", then the run continues (conclusions appear when reached). `complete: "correct"`:
    a wrong answer is retried with a fresh card until right (best mark counts, like `resumeAt`).
P1-7. **Marks**: `stageMark({correct, hints: question hints + task hints shown, tries: all earlier tries + 1})`; any earlier try makes it
    assisted. Task hints shown are persisted (`ws:h`) so a reload keeps them and keeps the answers after them "assisted".
P1-8. **Present mode ignores locks** (the teacher can show any task/resource; reasons are shown quietly) and keeps events in the
    window only (`recordsTo`). `learn` without an account behaves the same (local), as before ("not counted").
P1-9. **Content-only tasks** end with an explicit "I have read it" (`ws:d`), not automatically on opening.
P1-10. **Deliverable**: assembled findings (verified only), its questions run like a task (answering never hands in), own text with a
    draft kept on blur as `ws:x|~deliverable:draft` (a new key under the reserved `~`), "Hand in" = `ws:x|~deliverable` + done; the model
    shows after handing in; it can be changed and handed in again. Assessment is shown on top of the `wynik` tab; the tab exists for
    every extended workspace even without a deliverable.
P1-11. **Tabs appear only with content**: brief (also an old story), resources (also old `data` as `~data`), methods, notebook (findings),
    result (deliverable or extended). An old sheet keeps its old overview (story + data + legend) inside "Zadania"; with a story or data
    it also gets the Brief/Resources tabs and therefore the bottom bar.
P1-12. **`sheetTowers`/`sheetGroups`** add method towers/groups when the sheet object carries `methods` (a `Workspace`); with
    `readWorksheet` input they are unchanged. `LayerLinks.TowerLayers` now reads workspaces. Towers/groups of content questions are
    not added there (needs cards — `wayFacts` already reads question groups/towers; P7 may switch it to `questionRefsOf`).
P1-13. **Method towers link to `wpisy/<id>`** (the entry page with "learn from here"); on a page without Nauka routes they are names only.

## P4 — MCP format, guide, print (2026-12-13)

P4-1. **The format section is `workspacesDescription()`** (`workspace/workspaceFormat.ts`, texts `cogitaDataFormat.workspaces.s00…s19`),
    appended to `layersDescription()` after the stories section — so `courseDescription` / `knowledge-base` carry it. `WORKSPACE_EXAMPLE`
    („Deszczówka w ogrodzie", Polish like the other format examples) uses every key, imports cleanly (no blocked problem; the only finding
    is `layer.mediaNoFile` info for the declared image — JSON first), its bound questions each sit in a group with a base member (W9).
P4-2. **Print: old sheets are not re-rendered.** `workspacePrint`/`workspaceKey` return `{extended: false}` with exactly `printSheet` /
    `answerKey`, and `WorksheetPrint` renders them through the unchanged `Sheet` / `KeySheet` components. Only `extended` workspaces get the
    new layout. `WorksheetPrint` reads the stored doc by id (like P2-1) because `WorksheetTab` passes the old `Worksheet`; cards are loaded
    like `useSheetPlan` (same seed) in the print file itself — `useSheet.ts` belongs to P1.
P4-3. **Never on the student sheet:** answers of questions, key values of findings that have a question, feedback (and any text with
    `when`), conclusions, solutions, the model. **Printed:** explain texts, a finding with an author `value` and NO question (a given
    measurement — it is not a key; it appears filled in the notebook), `{{finding:x}}` as a slot `[name]`. Resources are author material
    and print fully; a locked one says "Open only after: …" (the teacher may cut it). `flow` items and media/graphics print as "in the app".
P4-4. **Space lines** of an extended task go before its first `final` question, else after all items (old sheets: unchanged).
P4-5. **Needs P1 to keep exporting `PhaseHead` and `PurposeLegend` from `WorksheetRun.tsx`** — the print (old and new) uses them.
P4-6. **No change to `aiSnapshot.ts`**: the `worksheets` setup section is the generic export of the doc data, so every new key passes
    (checked in `AiAccessChecks`: brief, resources.needs, findings, task needs, deliverable, methods via `get_knowledge_setup` "arkusze").
P4-7. **C# test of the guide is conditional** until P7 regenerates `ImportFormats.json`: `guide-workspaces` absent → only instructions and
    descriptions are asserted; present → its section 10 and `example-workspace` must be there.
P4-8. **P3's extra codes** `workspace.passageInvalid` (must) and `workspace.resourceEmpty` (should) and the reuse of `layer.linkGone` /
    `layer.otherOwner` / `layer.mediaNoFile` / `layer.mediaUnreadable` for workspaces are described in the format section, the guide table
    and `AiMcp.WorldChecks.cs`.

## P7 — integration (2026-12-13)

P7-1. **One rule for materials, in `workspace/`.** P3's two codes are computed by `materialProblems(ws, raw, notWork)` in
    `workspace/workspaceGraph.ts` (codes in `MATERIAL_CODES`, levels in `LEVEL_OF`; `WORKSPACE_CODES` stays the 15 codes of the graph and
    the content). `passageInvalid` is one problem per broken passage (`at` = material / method / finding, `ids` = [] without a work or
    [work] when `notWork`); `resourceEmpty` one problem with the empty materials as `ids`. `layerChecks.ts` puts them into the same words
    as before (one line per code and workspace; checked byte-identical on every fixture); the editor passes the raw draft (in JSON mode
    the parsed text) and `lib.entity` as `notWork`, and `problemsAt` puts `resourceEmpty` under each named material.
P7-2. **The editor speaks the checks' words.** `editor/pickers.tsx` `problemText` fills `worldChecks.workspace.<code>.message` (and
    `messageNone`, `passage.*`, `at.*`) like `layerChecks.ts`, with names instead of ids; the 15 keys `cogitaWorkspaceEditor.problem.*` are
    gone in en/de/pl. `{doc}` is the workspace name.
P7-3. **Consumers read workspaces.** `classSession/sessionWorld.ts` returns `readWorkspace` (a `Worksheet` with the new keys);
    `sessionModel.ts` `worksheetLinks` = per task its links, the towers/groups of the methods it names, then the questions of `taskItems`
    (content → legacy stages → finding questions). For an old sheet this adds the formula question (it is asked in the task); on every
    fixture the links stayed identical. `choose/wayFacts.ts`: topics from `sheetTowers`/`sheetGroups` (method towers included) and
    `questionRefsOf`; ring share over the tasks plus `~deliverable` when there is one; `done` from the position as before. `requiredOf` was
    not used: it needs the card plan and would change the share of old sheets with unanswerable tasks. The order of groups inside the
    topic set can differ for an old sheet with a formula (formula first now) — topics are sets (counts, shares, overlaps), nothing shows
    their order.
P7-4. **`WorksheetTab` passes a `Workspace`** (`readWorkspace` instead of `readWorksheet`): the run (`workspaceOf`) and the print use it
    directly; the editor still re-reads the stored doc by id (P2-1), which gives the same object. Old sheets read the same (W3), so the
    list, the run and the print are unchanged for them.
P7-5. **`AiAccessChecks` asserts the guide strictly** now that `ImportFormats.json` is regenerated: `guide-workspaces` must exist with part
    10 and `example-workspace`.
P7-6. **Kept for the owner** (not changed by P7): W9 (bound workspace questions still need a base sibling in their group); renaming a task
    or finding id orphans learner events keyed by it (P2-5); saving is never blocked by must problems (P2-3, the import is); P4-3 (a
    finding with an author value and no question prints filled in on the student sheet as given data); the deliverable draft is saved on
    blur (P1-10).

## X — evidence, several solutions, assembly, reachability (2026-12-13)

Second round against the owner's requirements (provenance, epistemic status, several valid solutions, assembling the result, authoring
aids, scale). Everything is an optional key: a workspace without them reads, runs, prints and is checked exactly as before (checked
against HEAD on every existing fixture and template — identical).

X1. **Provenance is a list on the finding: `from`.** An entry is an id of this workspace (resolved finding → resource → task → method; a
    prefix `finding:` … `method:` forces the kind), an outside source as `@name` (or a uuid), or a Library passage (`{"passage": …}`,
    optional `note`). `resolveFrom` in `workspaceGraph.ts` is the one resolver for checks, run and editor. The learner sees the chain in
    the notebook (`provenanceTree`, at most 4 levels, a loop marked, not followed). Checks: `fromUnknown` (must), `fromCycle` (must, only
    finding → finding edges), `fromLater` (should: rests on a finding, task or locked resource that is not before the producing task),
    `fromMissing` (should: an interpretation or conclusion without `from`); a passage in `from` without a work is the existing
    `passageInvalid`. `from` counts as a use for `findingUnused`.
X2. **The epistemic status is written, never derived.** `status` (hypothesis, observation, fact, interpretation, conclusion; aliases) is
    the author's statement and is independent of submitted / verified (W5). It is NOT derived from the finding `type` (whose aliases
    already fold observation/interpretation into text/conclusion): deriving would have put chips and checks on every existing workspace.
    `confidence` (low/medium/high or 0–1), `uncertainty` (± in the unit, numbers), `conflicts` (shown on both sides). Checks:
    `statusUnknown` (should), `restsOnHypotheses` (should, a conclusion whose `from` are only hypotheses), `conflictOpen` (info, no
    interpretation or conclusion names both in `from`/`conflicts` — an open contradiction can be on purpose).
X3. **Several valid solutions = criteria, graded only by the computer.** `criteria` on a task or the deliverable: each criterion one
    condition (`finding` [+ `grade: "right"`], `range` [+ `unit`], `keywords` {words "a|b", min}, `item`/`question` [+ `independent`],
    `assembled`, `before`, alternatives `any`), `weight`, `required`, feedback `met`/`unmet`; pass rule `minimum` or `score`, else all.
    A range compares the learner's own submitted number (else the verified value) through `checkNumber` with the finding's unit, so
    980 cm/s² meets [9.6, 10] m/s². Keywords match normalized words exactly, and similar spellings through `checkText` (threshold 0.8,
    only for words of 5+ letters — short words must match). Criteria are evaluated only once the part is done (`evaluated`), shown after
    it (task summary, result, assessment), and they do NOT change the computed assessment (W8) or `finished`: they describe the solution
    space beside the graded questions. Checks: `criterionUnknown`, `criterionInvalid`, `criteriaImpossible` (all must).
X4. **Assembling the result.** `sections` (`accepts` statuses / finding types / `resource`, `min`, `max`), or `pick: true` (one list
    `~main`), `pool` (default all findings). Only verified findings and open resources can be placed (never an unverified entry, W5).
    The assembly is one JSON text event under `~assembly` (`ws:x`, latest wins), so it follows the learner to every device like the
    draft; hand-in waits until every section has its `min`. Reordering is ↑ / ↓ / × buttons (also across section borders), not
    drag — the same on a phone; the notebook offers "Add to “section”" for a verified finding. A deliverable with sections or `pick` is
    not `deliverableEmpty` and is answerable. `sectionInvalid` (should).
X5. **`workspace.unreachable` (must).** A node that can never open: it waits (directly or through others) on a cycle node, a task with no
    items, or a finding whose producing task does not exist. Causes that are only cycle nodes are not repeated (the cycle is already
    reported; this kept every existing fixture's findings identical). Not covered: a task whose only questions have no card (open forms
    without a correct answer) — that is the plan's `answerable`, which needs the cards.
X6. **Editor.** Per finding "Status and provenance" (status, confidence, uncertainty for numbers, `from` as chips over findings /
    resources / tasks / methods — passages and outside sources stay as written in JSON and are counted, `conflicts`); `CriteriaFields`
    under every task and the deliverable (rule, conditions, alternatives, feedback); deliverable sections, `pick`, `pool`. Rename and
    delete follow `from`, `conflicts`, criteria and `pool` (`mapEvidence` in `editModel.ts`). The graph draws unreachable nodes dashed
    and says "never opens".
X7. **Learner preview in the editor.** A tab „Preview" renders the draft with `WorkspaceShell mode="preview"`: answers only in the window
    (`recordsTo` → local), locks apply, a bar to open everything (as the class's present mode) and to start over. Nothing is saved.
X8. **Print.** The student sheet shows a set status next to the finding in the notebook table (no new column — old prints stay
    identical), the sections as boxes with lines and the cards to choose from; criteria (rule and every criterion in words, with
    feedback) appear only in the answer key.
X9. **MCP and guide.** `cogitaDataFormat.workspaces.s20Provenance` … `s23Assembly` (after the assessment) and the new codes in
    `s16Checks`; `guide-workspaces` §15 "Evidence, uncertainty and several valid solutions" plus check rows and two checklist lines;
    `get_world_checks` describes the twelve codes. `WORKSPACE_EXAMPLE` is unchanged (its output stays byte-identical); the new keys are
    shown by `frontend/scripts/fixtures/workspace-evidence.json` (physics, chemistry, history, literature).
X10. **Scale.** `app-workspace-evidence-check` builds per discipline a 3-task worksheet and a ~90-minute investigation (24 tasks in four
    phases, 12 resources, 24 findings with statuses, provenance, criteria and three sections): import check, load, solve, reload, two
    devices merged (`mergePosition`), the newer assembly wins — under 8 s each.

## K — "Teach me how to solve this task": a learning path per task (2026-12-13)

K1. **Declaration = what is already there.** No new required key: a task needs the towers and groups in its `towers` / `groups`, those
    of its `methods`, and its questions — their `group` (the *base* members of that group give towers through `about`) and their
    `about`. The optional refinement is `"teach": {"remove": ["@tower", "group:<name>"], "basics": false, "depth": n, "off": true}`
    (`"teach": false` = off; `readTeach`/`teachJson` in `workspace.ts`). `teach` is not one of the keys that make a sheet `extended`:
    an old worksheet with only `teach` still prints and runs as before.
K2. **A tower here = an entry (not a question) with at least one unbound base question about it.** Bound questions never define towers
    or groups — they are the task's own. A group without base questions cannot be taught (`teachGroupUnknown`).
K3. **Order.** The prerequisite graph of the base (`lib.prerequisites()`: settings dependencies + `"prerequisite"` fields), depth first,
    prerequisites before what builds on them. Needed towers always show (mastered ones marked, revisitable); the descent stops at a
    mastered tower (also below a mastered needed one) and at `depth` levels (`basics: false` = 0). The list is frozen while the path is
    open, so a tower that becomes mastered does not jump away under the finger.
K4. **Mastered = the world map's rule, computed, never stored** (`masteryOf` in `teachLib.ts`): `stateOf(...).places.get(t).conquered`
    over `readWorld` with empty lines — levels from conquest runs, placement `~placed.<tower>`, known share, variants once, suspended
    never; a tower that is no place of the map counts by the known share of its cards. Learned and skipped never feed it.
K5. **Storage.** Learner choices are events in `chapters` of the position `teach:<sheet>:<task>` (`tc:s|tower|ms|1/0` choose,
    `tc:k|…` skip, `tc:l|tower|ms` learned); every route keeps its own FlowPlayer position `teach:<sheet>:<task>:<tower>`. Nothing is
    written into `worksheet:<id>`, so the return to the task finds answers, resources, notebook and findings untouched. Two devices:
    `mergePosition` unites the lines; per key the newest wins. Default choice = the towers that are still open. Preview / no account:
    the state lives only in the window and the list says "not counted".
K6. **Learned** = the route was played to its end (FlowPlayer position `done`); without an account, when every question of the route
    was answered in the window.
K7. **Status precedence:** mastered > skipped (when the skip is newer than the last learned) > learned > open.
K8. **The route** (`teachRoute`): the best flow of the base for the tower (rank: has steps of the needed groups, `unit` = the tower,
    number of such steps, slides), followed along its main exits; kept are the question steps of the needed groups (or about the tower
    when no group is needed), each with the slides that explain it before and the help chain after `wrong` (show nodes that are
    `remedial` or whose `wrong` target differs from `right`). Without a flow: the tower's explanation slides (at most 6). Then a check:
    per needed group one allowed base question not yet asked (no group: up to two about the tower). Played as an ad-hoc flow
    (`routeFlowData`, help nodes `remedial`) by `FlowPlayer` with `gate={false}`, `endToClose`. Never a full conquest.
K9. **The answer guard.** Dropped from every route: the task's own questions and any bound question (`owned`; also `contentOfLibrary`
    without owner cannot show them); base questions of a group the task asks with the *same answer* (`answerSig`: options/values/
    normalized answers + unit; `answer`); slides containing `{{finding:` (`finding`). The task's text, feedback, conclusions, model and
    solution are workspace content, never base entries, so no route can reach them. Not detected: the same numbers in another group or
    inside a slide's prose — `teachGivesAnswer` reports only what was dropped.
K10. **Checks are opt-in per task**: only tasks with `teach` (and not off) get `workspace.teach*` findings (old sheets stay silent;
    "old worksheets unchanged"). Levels: `teachTowerUnknown`, `teachGroupUnknown`, `teachGivesAnswer` should; `teachNothing`,
    `teachCycle` info — none blocks an import. ids of these problems are labels (said as names, not ids). A group named by the task
    that does not exist at all is already `layer.linkGone` (must); `teachGroupUnknown` adds the learning-path consequence.
K11. **One implementation** `teachProblems(ws, base)` for the editor (base from the library), the import preview / `check_import` /
    world checks (`layerChecks.ts` builds the same `teachBaseOf` from the state after the import, with the import's own kinds for the
    `"prerequisite"` fields and without episode flows).
K12. **UI.** The action shows in a task (learn and preview, never in present mode) only when the path has a tower; also in a locked task
    and, after a wrong answer, in the help area (replacing the plain button). The path replaces the task view while the task stays
    mounted (hidden), so the return is instant and keeps the run state. "Check if I know this" = `WorldRun` of the tower (needs a
    signed-in learner; disabled with a reason otherwise); "Teach me" (or "Go through again" for mastered/learned); "Skip" / "Don't
    skip". Guided mode: chosen towers one at a time with a progress bar, previous, next, leave; then the summary by status and "Back to
    the task". The badges carry the status as text (not only colour: ✓ filled, ◐ outlined, dashed for skipped). The task list shows
    "k of n ready" per task (learn mode with an account, needed towers only).
K13. **Editor.** Per task "Learning path": the derived towers and groups with where they come from (read only) and "leave out"
    (→ `teach.remove`), prerequisites yes/no and depth, "no learning path", "check this path when importing" (= `teach` present), and
    a preview of the path (towers, steps per route, steps kept out by the guard). The editor's problem list includes `teachProblems`.
K14. **MCP.** Format section `cogitaDataFormat.workspaces.s24Teach`, guide `guide-workspaces` §16 (+ one line in `guide-layers`),
    `get_world_checks` describes the five codes. `WORKSPACE_EXAMPLE` unchanged.

## U — simpler: signs, folds, a docked bar (owner feedback on five screenshots, 2026-12-13)

U1. **"The top is completely unnecessary"** = the stage's top bar as a text row (label · kind, title, ring + stars, the row of all
    ways). It is now one slim row of icon buttons without any text: ‹ (back to the page), ☰ (switcher, only with more than one way),
    screen toggle (where the Fullscreen API exists), ×. Not removed entirely: without ‹/× there is no visible way out on a phone
    (Esc and back are invisible), and the owner asked for switching to stay possible. The title stays as a visually hidden heading
    (focus target, `aria-labelledby` of the dialog). The map keeps the rail too (consistent exit; its own × also leaves).
U2. **Switching ways** reuses the app's `MenuButton`/`PopMenu` (a list „n · title” with the kind sign, the open one checked) — no new
    popover. `switchItems` is pure and tested; the drive checks the list lies above the stage and inside the window.
U3. **Card = one primary action.** The ▶ button covers the whole card (stretched `::after`), ⓘ sits above it. The owner's `role`
    becomes the tooltip of the number badge and a line in ⓘ; `text` is shown on the card only when the module is tall (as the task
    said), otherwise in ⓘ. Stars are the state glyph (★ started … ★★★); before starting only the empty ring. „Powtórka” of a finished
    story moved from the card into ⓘ (`WayInfoActions`). The relation line of tall cards is gone (ⓘ has all relations).
U4. **The open-parts state is its own positions** `wsopen:<sheet ref, else id>` (step = last tab, visited = [last task]) and
    `wsopen:<sheet>:<group>` (step = last opened fold of the group: `zadania`, `zlecenie`, `materialy`, `metody`, `notatnik`, `wynik`),
    never events in `worksheet:<id>`: opening a fold must not start a way (`factsOf` counts that position) and chapters only grow.
    One position per key → two devices merge per key with `mergePosition` (newer wins), nothing is ever written as a whole set, and
    rewriting the same key is skipped. Keyed by the lasting name so a re-imported base finds its folds. Without an account:
    `localStorage` `cogita.wsopen.<library>` (same position shape, at most 200); `present`/`preview`: window only.
U5. **Fold rule:** several folds may be open; only the last OPENED one is remembered; on entering a group exactly one is open — the
    remembered one if it still exists, else the first rule (tasks: the phase of the next/first open task; elsewhere the first).
    The brief on the task list is a fold of the same group (closed on first visit). Opening a task records its phase. Without a
    route (stage), the last tab is restored; the last task is marked in the list, not re-opened (a surprise jump into a task
    would contradict "first … later the last opened part" of the folds; the route of Nauka keeps tab and task as before).
U6. **Task rows**: number, title, ONE glyph (✓ done, half-filled begun = a mark or a hint exists, ring ready, lock locked; in
    present mode a locked task shows "ready"). Steps, "k of n ready" and "locked — open it to see what comes first" are the row's
    tooltip (and screen-reader text); the lock reasons and "do first" are no longer under the row — `TaskRun` of a locked task shows
    both (unchanged), so everything stays reachable. One primary button: continue/start, or "once more" when finished.
U7. **The tab bar never covers content.** On the stage and in an open `FullFrame` the workspace is a grid column: `.wsp-scroll`
    scrolls, `.wsp-tabs` is its own row (static), the stage body / frame body do not scroll for a worksheet. In page flow (Nauka
    route, Zajęcia presenter) it stays `position: sticky; bottom: 0` — full width, square, opaque, safe-area padding — the standard
    docked bottom bar: at the end of the content it stands below the last item; while scrolling, content passes under it (the drive
    reports it). Why it floated before: `bottom: var(--wk-space-2)` + rounded island on ≥ 48 rem and the stage body's bottom padding
    (sticky offsets count from the scroll container's padding edge), so it hovered ~3 rem above the edge over the task rows; and
    `.ws-run` with `margin: 0 auto` inside the stage's grid shrank to its content width.
U8. **Icons** from `ui/icons.tsx`: brief `form` (clipboard), tasks `list`, resources `clip`, methods `bulb`, notebook `compose`,
    result `trophy` (added to the set as a path, no library). The word shows only on the open tab; all tabs have `aria-label`/title.
U9. **Back links:** the workspace's "← back" and the story player's "‹ back" are hidden when `InFullFrame` is set (stage, class
    presenter, which never passed one); kept on their own routes. Keys removed: `cogitaWorkspace.list.locked`,
    `resources.lockedCount`, `lock.opensWhen`. Added: `cogitaWorkspace.brief.context`, `list.lockedSays`, `list.doneOf`,
    `assessment.details`, `notebook.state.*`, `cogitaChoose.stage.wayItem`; `cogitaChoose.part.showsBlock/showsTall` reworded.

## L — labs: introduction, task map, statements, shared materials, images (eight imported chemistry labs as test cases, 2026-12-14)

L1. **Inspect first.** Already there: brief (role, context, objective, success, constraints), `needs` graph with `graphLayout`
    (editor only), findings with submitted vs verified (`ws:s` keeps the original text and grade), resources incl. media/graphic/
    slides, methods with towers/groups/sources, `{{finding:}}` in texts, media infrastructure (`mediaDocOf`, `MediaView`,
    `GraphicView`). Missing: a learner view of the graph, orientation per task, statements, cross-workspace materials, images
    outside resources, method kinds/illustrations. Everything new is optional, read by `workspace.ts`, written only when present,
    and counted in `NEW_TASK` (`orient`, `image`) so an old sheet stays an old sheet.
L2. **Introduction** only for an extended workspace with a brief that has something to say (`hasIntro`), shown once per device/
    account (open-parts group `intro`, key `seen`; never in present mode, never over an opened phase/task). „Start" goes to the
    map; the Zlecenie tab shows the same page any time. **Task map** only when tasks build on each other (`hasMap`: an edge whose
    target is not the result — a single task feeding the result is no way); default view then, list one click away (group `view`).
    Drawn as SVG + `foreignObject` buttons (no inline styles: style ratchet), levels top-down, a wide level wraps after as many
    nodes as fit (measured in an effect; 4 before measuring) — the drive showed 17 independent tasks running far right, with the
    dependent ones centred out of sight. Selecting a node shows its card (orientation, lock reasons, do-first, open). Back from a
    task selects that task again. In map view the extra „Start worksheet" button is gone (the card opens the next task).
L3. **Orientation** replaces the old "inputs" box for extended workspaces: authored `orient.known/discover/why`, plus derived facts —
    the verified findings the task needs (directly or through a needed task), shown as their statements (ready) or named (not yet).
    `discover` defaults to the names of the task's findings. Nothing to say → no box (old sheets: unchanged inputs box).
L4. **Statements.** `statement` / `statementIfRight` / `statementIfWrong` with `{{value}}` (checked value + unit), `{{finding:id}}`,
    `{{material:id}}`. Choice of template: right → IfRight ?? statement; wrong/partly → IfWrong ?? statement ?? IfRight; nothing
    answered → statement ?? IfRight. The notebook always shows the correct conclusion (the value is the verified one, never the
    wrong submission); the learner's answer is a small "your answer" line only when it differs and stays in `ws:s` for assessment.
    After answering, `ContextQuestion` gets an optional `after` slot: the card "Added to your notebook" with exactly that sentence.
L5. **Which findings need a statement** (`workspace.findingNoStatement`, should): type `choice`, or a finding behind a truefalse/one/
    many question — that is where a raw answer ("No, it separates …") is not a sentence. Numbers and own texts read fine as
    "name: value". Existing fixtures (sample, evidence, the history generator) were given statements; the checks fixture "broken"
    expects the code.
L6. **Shared materials** as `@<sheet lasting name>#<resource id>` — the `#` keeps the importer from resolving it, so it exports as
    written and survives re-imports. A material library is just a worksheet with resources and no tasks (no new doc kind).
    Resolved at open (`withMaterials`, one hop: a library's own shared links are not followed → no cycles), added as read-only
    resources with id = the reference, open from the start, never written back. Unknown references: `workspace.materialUnknown`
    (must) in the editor, the import preview and the world checks (lookup over the base's worksheets).
L7. **Scroll and clipping.** Cause: one scroll box (`.wsp-scroll`, or the window in page flow) for all views — switching tab or
    opening a task kept the previous offset, so the new view began mid-way with its head cut off; in page flow the window stayed
    below the workspace's top. Fix: offset kept per view (tab + task); a new view starts at 0 (own box) or brings the shell's top
    into view (page flow); returning restores the remembered offset. The drive now asserts for every tab at 1400×900 and 400×800:
    first element whole and uncovered at scroll 0, the end reachable, the bar covering nothing; plus intro → map → task → back.
L8. **Images**: `image` (+ `alt`, `caption`) on brief, task, text content item (text may then be empty), `images` on a method; also
    readable as an object `{media|graphic|ref, alt, caption}`. Media or graphics by `@name` (resolved by the importer like any
    link); drawn with the existing `MediaView`/`GraphicView`; missing target = `layer.linkGone`, missing alt = `workspace.imageNoAlt`
    (should). Printed in sheet and key.
L9. **Icons instead of words**: resource kinds and method kinds as icons (word in title/aria-label), map/list switch, orientation
    rows (book / search / bulb), notebook details behind ⓘ (status, task, submitted vs checked), the in-result chip and place "+".
    Method `kind` is free text; known kinds (technique, instrument, model, rule, …) get an icon, others a neutral one; `icon`
    overrides with a name from `ui/icons.tsx`.
L10. **Statements in print**: on the sheet the statement with a gap instead of the value (`{{finding:}}` → its name in brackets,
    `{{material:}}` → the material's name); in the key the statement with the key value and, where it differs, the wrong-answer framing.
L11. **The MCP example** got statements on its classification and conclusion findings (they are behind one/many questions); the format
    text has a new section `s25Labs`; `guide-workspaces` §17 (with a neutral account of what the eight labs lacked and a migration
    note) and a checklist line.

## L12 — How the task map is drawn (2026-12-14)

Owner: the map must show the dependencies clearly. worksheet/run/mapLayout.ts, a small layered layout, pure and tested:
- **Direct links only:** a link a→b is dropped when b is reachable from a by a longer way (transitive reduction). One line per pair, one line style. The old dashed, dotted and solid styles (task, finding, material) meant nothing to a learner.
- **Levels:** a task's level is its longest way from the top. A task without prerequisites stands right above its first use, not in the top row.
- **Lanes:** a line crossing several rows runs in its own free lane between the cards, never behind a card. Lines to the same card share one trunk.
- **Order:** cards in a row are ordered by their neighbours' positions, sweeping up and down, and the order with the fewest crossings is kept. Each card is pulled towards its neighbours without overlapping.
- **Ports:** each line has its own start and end point on the card, sorted by side, so arrows never meet in one point.
- **Unlinked tasks:** tasks with no link at all form a centred grid above the graph.
- **Highlight:** the chosen or hovered task highlights its own incoming and outgoing lines; the rest fade.

The stored needs are unchanged; only the drawing changed.

## L13 — Criteria conditions under "when" (bug fix 2026-12-14)

The format text (s22Criteria) documented `{"id", "name", "required", "when": {…}}`, but `readCriteria` read the condition from the criterion itself, so every `when` criterion arrived empty and was reported as `workspace.criterionInvalid` (58 criteria in the eight Chemia labs). The reader now takes `when` (flat keys still read as a fallback, `when` wins); the export writes `when`. No data migration: old flat criteria read the same and are rewritten as `when` on the next save/export. Regression: app-workspace-evidence-check §5b (import, validation, round trip, section-specific and multi-finding assessment).

## L14–L19 — review of "05 · Tajemnica pomarańczowej rzeki" on a phone (2026-12-14)

L14. **{{…}} in every text.** Cause: only some views used `WsMarkup`; the brief lists (objective, constraints = „Warunki", success) went
    through `TexText`/plain text, hints, conclusions in the summary, the solution, the deliverable text and model, criteria feedback,
    section texts and resource texts through plain `Markup` — so `{{material:@chem/ark/materialy-wspolne#r-bhp}}` stood there raw.
    Now one pure function `viewMarkup` (`workspaceLab.ts`) prepares every learner text: `{{material:id}}` (own or `@sheet#id`) → a
    link with the material's title, drawn as a small chip (CSS on `a[href^="#wsp-material:"]`) that opens the same material dialog;
    unresolvable → nothing; `{{finding:x}}` where no value can be filled in → "…"; any other leftover placeholder → nothing. Never
    braces. `WsMarkup` uses it everywhere (also `inline` for list items), `wsPlain` for one-line summaries, and the print
    (`paperText`/`keyText`, now also the brief) the plain mode. The validator: `markupOf` also lists criteria feedback and section
    texts; `workspace.statementPlaceholder` now checks EVERY text — in a statement `{{value}}`/`{{finding:}}`/`{{material:}}`,
    elsewhere `{{finding:<known>}}`/`{{material:}}` (`{{value}}` outside a statement is reported); `materialUnknown` was already
    per field. Message reworded ("a statement or text"). The import blocks on both (must), as before.
L15. **Start tasks on top** (owner's decision). `mapLayout.ts` step 2 no longer pulls a task without prerequisites down to just above its
    first use: every such task has level 0, i.e. the top row(s); lanes carry the long lines. Lanes, trunks, ports, crossing
    minimisation, the grid of unlinked tasks and highlighting are unchanged. Authored numbers stay. An open entry task — no incoming
    line, at least one outgoing line, available, not done — carries „Start here" (play icon + word, under the title, also in the
    selected-task card and the node's tooltip). Tasks without any link (the grid) do not get it: they are doable any time and 16 of
    them all saying „Start here" said nothing. Note: the grid still stands above the graph (kept as decided in L12), so with many
    unlinked tasks the marked start of the way is below them — say if the grid should move under the start row.
L16. **Node size and phones.** `NODE_H` 64 → 88; a node is: number above the state glyph on the left, the title in up to three lines,
    „Start here" across the bottom. Full title on tap: the selected-task card (and the list view, which never truncated). A tap now
    also brings that card into view (under a long map on a phone it was off screen). A narrow box gets two narrower nodes (≥ 120 px)
    instead of one; if the drawing (with its lanes) is still wider than the box, `layoutMap` is tried `compact` (each row centred on
    its own instead of pulled to its neighbours — as wide as its widest row), then with fewer nodes per row, down to one column;
    otherwise the narrowest. Measured at 360 px (drive section 10, 13 nodes, 4 roots): before 480 px drawing in a 294 px box,
    now 212 px — one column, the four start tasks first. Wide screens: unchanged (the first try fits).
L17. **Numbers in the learner's language.** `fmtDecimal` (core/i18n, next to `fmtNumber`): up to 10 decimals, decimal comma in pl/de,
    thousands only from 10 000 and with a narrow no-break space (U+202F) in pl/de, en as `Intl`. `fmtDecimalText` gives a pure decimal
    written as text ("0.20") the comma without touching its digits. Used for dataset cells (learner and print), shared values and
    every finding value (`findingText` → `{{value}}`, notebook, key). Display only: stored values unchanged; `checkNumber`/`readNumber`
    and `parseDecimal` already accept "4,5" and "4.5" (tested).
L18. **Materials while answering.** Verified: rows in „Materiały do tego zadania" are `<details>` — open in place, several at once, close
    again, nothing re-mounts (answers and step stay). Missing was a way in from the question: every unanswered question card of an
    extended workspace now has a „Materiały" chip row (the task's `uses`); a chip opens the material in a dialog over the card
    (`MaterialChips`, the same dialog as the text chips; a locked material says so). The state lives in the row, outside
    `ContextQuestion`, so the typed answer and the step stay (drive: typed „4,5", opened and closed, still „4,5", same scroll).
L19. **`uses` on a question item** (optional): ids from the task's `uses`; when present, only those are the card's chips. Read/written by
    `readContent`/`contentJson` (written only when non-empty — old documents export unchanged); shared `@sheet#id` there are fetched
    like any; an id naming nothing is `workspace.materialUnknown`. Format text `s25Labs` (3 languages), `guide-workspaces` §17,
    regenerated `ksiazka-AI.md`, `ImportFormats.json`, `ImportCheck.js`/`.locales.json`; `AiMcp.WorldChecks.cs` wording.


## Workbench order (WORKBENCH-ORDER.md, 2026-12-22)

### WB-0-1
The mark that the arrow to the house is gone lives per world on the device (memory, storage and a cookie, like the tour's seen mark),
because a person without account or link has nothing else to keep it in, and the order says it never comes back.

### WB-0-2
Whether a person has left anything is read from the learner's progress already loaded for the map (answers, runs, positions, values);
while it is still loading there is no arrow, because an arrow that appears and vanishes again would be worse than one shown a moment later.

### WB-0-3
The sketch `labor-ruine-10-etappen.svg` did not arrive with the order, so the ruin stages are drawn from the table of C.8 and an own
sketch is placed in `documentation/world-map/` under that name; the owner can replace it and the model follows the table, not the file.

### WB-0-4
A laboratory without bench kits falls back to the original kits of its scene (`originals`), because old laboratories must keep working and
nothing a learner has built may be lost.

### WB-FRAME-1 — `ObjectViewProps.onDirect` (new, optional) and the meaning of `onFollow`

`benchTypes.ts` got one optional prop: `onDirect(change)` — a change the object's own gesture makes (a handle of a mark pulled) goes through the bench, which takes the snapshots before, calls `change` and makes it ONE entry of undo; otherwise such a gesture could not be undone (T10). `onFollow(at)` is now documented as: `at` is the address of the OTHER end of the tapped link; the bench reveals it in its object and lays that object beside when it lies on the shelf (S2).

### WB-FRAME-2 — the entries the bench fills in itself (`each`) are tools of one basic step

`{ "each": "groups" }` gives one entry per group whose tool is `{ "do": [{ "mark": "a", "in": "group" }], "on": <the mark kind's takes>, "keep": true }` with the choice `group` bound to the group's id; `linkKinds` → `connect ["a","b"] as "kind"` (`with: []`), `stock` → `insert "item" at "a"`, `layers` → `show layer "layer"` (runs at once, no hand). They are written as data in `bench/ui/trayModel.ts` and run by the same runner as every kit tool, so the frame never needs to know what a group, a link or a part is. A tray entry goes into the hand when its tool has `on` or `with` (or is an `each` entry other than layers); a tool with neither runs at once on the bench.

### WB-FRAME-3 — how the bench reads `show`

`show: "only"` with `what` naming a group (a choice or a bound name) shows only that group (the same again switches it off); `show: "all"` switches "only" off and, when `what` names places (a `find` result), makes them the FOUND places one can step through (‹ ›) — that is how a Find tool shows its hits (G7); `show: "layer"` toggles the layer named by `what`; `show: "zoom"` sets the zoom level (0–2) of the touched thing's object to the value `what` names. None of them is stored or undone.


### WB-0-5 — the owner's sketch arrived (replaces WB-0-3)
The owner sent `labor-ruine-10-etappen.svg` later; it is stored unchanged in `documentation/world-map/`. It is 2D and shows the idea,
the model stays 3D in the map's style; because stages 1 (cleared) and 2 (foundation) look the same in the sketch, the model makes them
clearly different, so that every step of the share is visible.

### WB-0-6 — the final report in English
The owner said everything can be written in English, so the final report (section 13) is written in English, still in simple words
and in the order of section 13.

### WB-PROGRAM-1 — The program has its own small alphabet
A statement does `set` (a target to a value), `wait`, `until`, `repeat` (n / `always`), `if` … `otherwise` … `end`, `say` (`programModel.ts` PROGRAM_STEPS) — control flow must be code like the bench alphabet; everything a learner reads and every value choice is in the `program` kit (`ask` + `do` with expressions over the place names, a target place reads as its value now).

### WB-PROGRAM-2 — The program owns the clock of a run
A fresh run steps the scene's time in `dt` (default 0.1 s), runs lines until one waits at each step and steps a scene with its own `sim` by `goOn(dt)`; goal lines are compiled with an own `Measures` over records of the parts (`cars.light`), so `happened`, `high`, `since` work whether or not the scene has a clock.

### WB-PROGRAM-3 — Named values of a part are said by the program spec
The scene's props are plain numbers; `program.named` (by `part.prop` or `kind.prop`) gives the choice words and a colour of a closed palette (red, yellow, green, blue, orange, grey, white) — `liveModel.ts` stays untouched.

### WB-PROGRAM-4 — A block that opens brings its end
Inserting `repeat`/`if` also inserts the kit's `end` right after it: on a phone nobody has to find and place the end; the shape check still names a lonely or missing end instead of refusing it.

### WB-PROGRAM-5 — “Inserted there” means after the chosen line
Blocks go after the chosen line (nothing chosen: at the end), so a program is built top-down by tapping one line after the other; the new line becomes the focus.

### WB-PROGRAM-6 — The worker computes the whole run, the page plays it back
`program.worker.ts` runs the fresh run (trace of the working line and the values, goals over the run); the page only plays the trace in real time and marks the working line. The screen never executes a program, so it cannot freeze; a loop without waiting stops after 500 statements in one instant (`noWait`), a run after `steps` (default 100 000) statements — each with its sentence.

### WB-PROGRAM-7 — Goals over time are judged by the program object
A goal line like `!happened(cars.light == 2 && walk.light == 1)` needs the whole run, which a bench `env()` of names cannot give; the object judges its goal lines (`report().goals`, `holds(id)` in `env`) after every change, `env().names` carry the values at the end. The verdict package uses that for lines of a program object (NEEDS).

### WB-PROGRAM-8 — Program kits carry trials
A `program` kit may carry `trials` (table or scene, lines, expected end values, goal lines, a stop); `kitTrials` runs them — the same idea as order §4.5 for scene kits.

### WB-PROGRAM-9 — A program on its own: ProgramEditor
Until the frame stands, `ProgramEditor.tsx` gives run/pause/step/reset, undo/redo (the object's own history), Blocks, ↑ ↓ ✕ and the goal lines (one of goals and Blocks open at a time); a value place opens a minimal own choice (chips, or a number with − / + and unit) because the frame's `AskRow` does not exist yet — its changes go through `perform({ set })`.

### WB-PROGRAM-10 — A Python question as a bench object
`pythonObject.ts` uses the editor of `CodeAnswer.tsx` (now exported as `CodeEditor`) and `runCode` unchanged; every visible example is a goal line `case("example-n")`, the hidden cases one line `hidden()`; `runs: true`, so Run in the object header runs the cases; a change of the code makes the last result void.

### WB-PROGRAM-11 — A program kit proves its statements with `runs`, beside the bench's `trials`
The bench's `trials` (`kitTrials.ts`) work tools synchronously and cannot wait for a run over time, so the trials of WB-PROGRAM-8 are written as `runs` (lines, a table or scene, expected end values, goal lines, a stop) and run by `programRun.kitTrials`; `program-base` is registered in `originals.ts` with one line and is read by the bench kits beside `bench-program`.

### WB-RUIN-1 — One house for every laboratory, wherever it stands
Free labs, labs on a hub's ring and labs in the station look are all drawn by `map3d/gl/models/ruin.ts` (4 instanced meshes); the lab modules of `hub.ts` and `fortress.ts` are gone. The house faces south and is scaled only by `labSize`, so subject, name and place change nothing.

### WB-RUIN-2 — Model names stay, only the words changed
`fortressOf`, `FortressState`, `VIA.fortress`, the source `fortress:` and the check code `fortress.noCheck` are kept (play/, existing checks and stored `via` read them); every visible word in en/de/pl and the guides now speaks of a laboratory that is rebuilt.

### WB-RUIN-3 — The highest stage is a learner value `~labstage.<lab>`
`labStagesFor` reads it as max(kept, computed from the worksheet position), and returns `write` with only the rising keys for `learner.keepModelValues`; the whitelist in `cogita/learn.ts` must name `~labstage.` (CALC owns that file).

### WB-RUIN-4 — `labInfo` of MapStage is deprecated, not removed
MapView still passes it while STAGE moves to `labStages`; MapStage ignores it. Delete the prop once MapView no longer passes it. `figures.defenders` is still read from settings and draws nothing.

### WB-RUIN-5 — Building plays 750 ms per stage, at most 4.5 s
M3Anim.setLabs animates only a rise with full motion; reduced or no motion, a lower stage or a new lab snap. The lab part of m3Anim, hub.ts and the 3D/station checks were edited in place because they asserted the removed fortress.

### WB-RUIN-6 — The owner's sketch is followed in the 3D model
Every stage stands on its own square of ground (green at 0 and from 9, earth 1–8); the scaffold stands on one corner (west and south-west), not round the house. Stage 1 = stumps left, plot marked out with pegs and a line, stones piled; stage 2 = a clean, wider, paler foundation course and no stumps; full walls (5) get a darker ring course so 4 and 5 differ from far.

### WB-RUIN-7 — Every neighbouring pair is checked near and far
`app-wm-lab-stage-check.mjs` compares the pieces (near) and the tones of the area turned to the viewer in 4 % steps (far) for 0↔1 … 9↔10; the pictures at 95, 380 and 760 units were looked at for the same pairs.


### WB-VERDICT-1 — Slack: only words beyond the free ones count; a verse only a slack bigger is no "whole verse"
Overlap = common words ÷ (the place's words + the words beyond `slack` at each end). A selection that is the whole verse counts as "which words exactly?" (rule 4) only when the verse is more than `slack` words bigger than the place; otherwise a verse one word longer than its place would contradict "1–2 words more → right".

### WB-VERDICT-2 — `CalcLineView.expr` (optional) added to the shared contract
A consequential error can only be recognised by computing the later lines again with one value replaced; that needs each line as an `expr.ts` expression with its links as `L<n>`. Optional and compatible; without it the check says why it cannot tell (`noFormula`).

### WB-VERDICT-3 — `checks-base` is an original; a task without the world's checks falls back to it
`readSceneTask` expands `check` uses against the world's `checks` kits (`BenchKitSet.checks`, keyed `<ref>#<id>`, also the bare id); where none is given (a question outside a laboratory, the node checks) the original `checks-base` is used, as WB-0-4 does for old laboratories.

### WB-VERDICT-4 — The verdict of a Check is stored as the learner's own text `~goal:<question>`
`goalEvent` writes the `VerdictRecord` (per line its verdict, points, bonus, done, state) as a workspace text event; the criteria read the latest with `{ goal, line }`, `{ goal, points }` or `{ goal }`. No new store, no migration; the last Check counts.

### WB-VERDICT-5 — One target split into two groups is counted together, with a kind remark
A group no target was assigned to whose pieces lie (at least half) in the places of an assigned target is its partner; the places are judged over both, and the message says they may be joined. It is never "wrong", because the content is right.

### WB-VERDICT-6 — A bonus not got is "not yet", never "wrong"; an untouched bench is "not yet" everywhere
No reproach for what was not asked: a bonus line that does not hold is open, and after everything required is right the Check says only that there was more to see. A bench line on a bench with nothing marked, no links and no calculation is "not yet".

### WB-VERDICT-7 — Default of `live`: judgements wait for Check, measurements tick
A line that calls a judging function (of a text or a calculation: found, made, segments, words, appears, wrongStep …) is shown from the last Check and goes grey after a change; any other line (a scene's values, `groups()`) ticks by itself. The author's `live` overrides.

### WB-VERDICT-8 — The bench part of an answer: `given.groups`, `given.members`, `given.links`, `given.calc`
Grading reads them beside `vars`, `world` and `scene` (`readBenchGiven`); an answer without them is judged from the text's coloured segments (a category is a group) and its links, so old answers keep their meaning.

### WB-VERDICT-9 — Places are resolved through the goal function `words(text, loc)`
`verdict.ts` knows no object: a text place becomes a span of words through the objects' own `words()` function (records with `w`, `loc`, `n`), a member `{ t, a, b }` is words a…b of text t, parts and lines are one unit each. Another object only needs to offer the same function and member form.

### WB-VERDICT-10 — GoalList: props optional, a second, judged mode
With `lines` (and `now`, `checked`) the checklist shows levels, points, "7 of 8 · +1" and stale lines; without them it is the old measured checklist, unchanged. Existing callers keep working.


### WB-STAGE-1 — One stage, one DOM, a separate root for its header
`ui/stage/stageStore.ts` keeps exactly one stage at the end of `<body>`; places are layers in it, and their owners portal into a layer's body (their React contexts stay). The header (‹, name, where it lies, browser full screen) is a small React root of its own, so no owner draws it twice.

### WB-STAGE-2 — ‹, Esc and the browser's Back are one step
Each place holds one history step (`chat/backStep.ts` `holdBackStep`); a panel step above it (a level of the map) is closed first (`history.back()`), else the top place leaves to the one under it. Only the map at the bottom leaves the world (`stageModel.backStepOf`).

### WB-STAGE-3 — The world's map is a place, its node moves
`WorldLandscape` draws the whole map into its own node, which moves between the page and the stage (never redrawn: same canvas, same camera). Runs (stories, questions, conquests), laboratories, episodes and lessons are places above it; a detour is a third place above the run. `useFullScreen` in `mapCore.ts` is no longer used by the map (kept for the old static checks that read it).

### WB-STAGE-4 — No invitation veil (M5)
`WorldInvite` is no longer shown; the world screen wraps the map in `MapStartsFull`, so it opens on the stage at once, and ‹ from the map goes to the Nauka of the base (`MapFullLeave`). `WorldInvite.tsx` and its `cogitaWorld.invite.*` keys are left in place (not created by STAGE) for the integrator to delete. `app-wm-loading-check` now asserts the absence of the invitation and finds the map under the run on the stage.

### WB-STAGE-5 — The laboratory's approach: one device setting
`ui/stage/stageSettings.ts` (`rc-lab-approach`: `approach` by default, `soft`) — the toggle stands in the laboratory's panel on the map. Reduced motion always gives the soft change, off gives none.

### WB-STAGE-6 — World addresses
`…/swiat[/<view>]/<wieza|laboratorium|opowiesc|lekcja|droga>/<id>` opens that thing at once (a tower or a path is shown on the map, a laboratory, story or lesson entered); a trailing `/mapa` only shows it where it lies. Short forms `tower:<id|@ref>`, `lab:<id>`, `story:<id>`, `lesson:<id>`, `path:<section>` are for `stageEnter`/`stageDetour` from inside places. Help to a tower = its explanation path (the section leading to it), else its questions.

### WB-STAGE-7 — Old addresses: same place, ‹ into the world
`FullFrame` opens episodes, worksheets and lessons at once when the address is their own tab (`odcinki`, `arkusze`, `zajecia`), and ‹ leads to `…/swiat/<word>/<id>/mapa` (`stageModel.worldPlaceOf`). Contests and the class screen are wrapped in `FullFrame` with kinds `contest`/`class` (soft change, no flight).

### WB-STAGE-8 — Targeted edits outside the card's list
`cogita/PathMap.tsx` (the whole path map is a place; its own Esc removed), `cogita/SlideDrawing.tsx` (the slide's full picture is a place; no automatic browser full screen — the header has the button), `cogita/contest/ContestHost.tsx` and `cogita/classSession/ClassSessionTab.tsx` (entries wrapped in `FullFrame`). `PlaceKind` gained `part` (a part of a page shown whole). Keys `ui.modal.back/backToPage/closeFull` and `cogitaLearn.slide.drawingClose` are now unused.

### WB-STAGE-9 — The first place is measured while invisible
The stage is laid out but invisible (`data-stage-shown="0"`) until its first place has a picture, so the page stays visible meanwhile (never an empty screen) and the place can be measured.

### WB-FRAME-4 — where the panels unfold

The tray, the properties, an ask, the shelf and the editing of a group take the same place directly above the toolbox (below the task line); the task list unfolds above the task line. One panel at a time; the object keeps `objectMin` of the height (`objectMinCalc` with the calculator), a panel at most `trayMax`, the task list at most half — whatever is smaller.

### WB-FRAME-5 — low or high tray by the number and kind of entries, never by the width

A tray of tools, groups, link kinds and layers with at most `searchFrom` entries is ONE row (it scrolls sideways when wider than the screen) and stays open; a stock, a group of tools or more entries is high and closes when a tool goes into the hand. The width does not decide it, so turning the phone never changes how a tray behaves (F9); in a low row the reason of an unusable tool is said on a tap and stands in its title, not in the row.

### WB-FRAME-6 — colour words of the kits

`v1`–`v8` are the palette of the visuals (`--vz-*`, copied into `.bn` for light and dark), `accent info ok warn danger muted ink` the `--wk-*` tokens, `--x` a custom property; anything else is taken as written. Kits stay free of CSS and themes.

### WB-FRAME-7 — the stored bench of version 2

Kept in the same places as before (device slot `sc-bench:<who>|<scope>|<bench>`, window, the learner's position `bench: {sign, shot}` with the v2 state as `shot`). An old `{sign, shot}` is read as the one object the caller names (`oldObject`), without groups; the old reader `benchOfPosition` ignores a v2 shot, so an old scene never gets a state it cannot read.

### WB-FRAME-8 — the bench knows tasks only as `TaskLineModel`

The frame draws the task line and the task list from a small model (tasks with state, reason, needs, goals; works; brief; result; help/next/check/open) that the one who lays the tasks fills (package WORKSHEET); the controller itself only gets the order, the present and the done tasks (`BenchTasks`) for `from`.

### WB-FRAME-9 — the key `/`

`/` opens the tray of the first category with a search across every tool of the bench (whatever their number), the cursor in the field; the field stays until the tray closes.

### WB-FRAME-10 — a narrow header

Below 26 rem the dots of the zoom are left out of the object's header (− and + stay, the level is still in the label), so the name of the object stays readable on 360 px next to run, undo, redo and zoom.

### WB-TEXT-1 — Old text kits keep cutting back; overlap is opt-in per kit, per kind of mark for learner groups
A text kit without `"overlap": true` behaves exactly as before (a new piece cuts the others back), so stored benches, goals and solutions stay valid. Groups made on the bench follow their `MarkKind.overlap` (bench-base `group`: true); a group overlapping itself always merges, and links/stones follow the merged piece (`TextRun.clean`/`settle`/`redirect`).

### WB-TEXT-2 — The three rule layers are expression presets; a layer may carry its own `words`
`TEXT_RULES` stay as names but are expanded by `presetWords` into expressions over a word record `it` (sameForm `it.repeats >= {min}`, sharedWordsAcrossLink `any(it.links, it.kind == '<of>' && it.shared)`, unlinkedWordsInTarget `any(it.links, … it.side == 'target' && !it.shared) && !any(it.links, … it.shared)`; `by: form` uses `repeatsWritten`/`sharedWritten`). `app-text-object-check` proves them equal to the engine of af4dd6d on 120 random states.

### WB-TEXT-3 — Without a tool a mouse drag takes a range, a finger scrolls
G1 says "without a tool a drag scrolls"; a mouse has its wheel for scrolling, so its drag takes a range (thing first, handles appear). On touch the order holds as written; a long press also takes a range but is never the only way.

### WB-TEXT-4 — Handles by tap: tap a handle, then the word it should go to
Every chosen piece and every taken range shows two handles; a tap lifts one (`is-armed`, a line says what to do) and the next tapped word moves that end — the tap way beside dragging (G2). At the close zoom all pieces of the verse show their handles. Handle changes go through `onDirect` (one undo entry).

### WB-TEXT-5 — A tap with a group in hand on a word of that group chooses the piece
With a group in hand, a word already in a piece of the same group selects that piece (its options and handles) instead of marking again; otherwise the tool takes the word. Nothing in hand: a tap cycles through the pieces at the word, then the word itself (`tapAt`, pure, checked).

### WB-TEXT-6 — "give" works as mark + remove through the group remembered in the address
A mark's address carries `g` (its group when touched). `remove` of a mark whose group already changed does nothing more (old kits recolour in place); with overlap a twin piece on the same words takes over the links, note, fields and stones (`TextRun.handOver`).

### WB-TEXT-7 — Find: an expression over `it`, else plain words
A query that compiles and reads only `it`, the tool's names and the run's names is evaluated per word; anything else ("księgę", "rok łaski") is a word search by form or headword (one word of ≥ 3 letters also by its beginning), giving ranges for phrases. `"1"` finds every word.

### WB-TEXT-8 — One TextRun behind several objects, one per source
`textObjects(run, …)` makes one bench object per text over a single run (a WeakMap family), so links go across them, `onFollow` gets the other end in the other object, and each snapshot is the whole shared state (load of either restores both).

### WB-TEXT-9 — Two optional contract additions: `ObjectViewProps.onZoom`, `BenchObject.prepared()`
A pinch, Ctrl+wheel or +/− inside the text asks the bench for a zoom level (`onZoom`; without it the view keeps its own level until the bench changes it). `prepared()` lists the kit's categories as prepared groups for the registry. Both are optional, nothing else changes.

### WB-TEXT-10 — The found jump belongs to the bench
The bench already shows "‹ 1 of 3 ›" and reveals each place; the text view only marks found words (dashed frame, overview cells) and brings a revealed place into sight, so there are no two jump controls.

### WB-CALC-1 — Ten significant digits shown; the story's figures are the same numbers rounded
A result shows 10 significant digits (§10.5), so the story's 439.82 · 87 964.6 · 879.65 appear as 439,8229715 · 87 964,5943 · 879,645943; the check compares them rounded. An answer receives the number exactly as displayed, without grouping and with a plain minus; sigFigs/tolerance judge it as before.

### WB-CALC-2 — Thousands grouped from 10 000 with a narrow space in every language
The table writes "87 964.6" in English too, so grouping uses U+202F in en/de/pl alike, from five integer digits on; `readNumberText` reads it back (and "12,500" in English as twelve thousand five hundred).

### WB-CALC-3 — A missing closing bracket is closed at the end of the line
Pocket calculators do it and a learner on a phone rarely types ")" last; a lone ")" without "(" stays an error in words.

### WB-CALC-4 — Per cent: "a ± b %" means a ± a·b/100, "b %" alone b/100, always written out
As D3 says (`200 + 10 % = 220`), the line shows its reading "200 + 10 % · 200" under it; × and ÷ with % take b/100.

### WB-CALC-5 — Degrees first; trigonometry snapped to exact halves; tan 90° is a domain error
The strip starts in DEG (shown on its tools row when the key set has angle keys) and stores DEG/RAD per strip; sin 30 is exactly 0.5 and cos 90 exactly 0, so school answers are not 0.49999999.

### WB-CALC-6 — An existing line is written anew and applied on Enter, not per keystroke
Tapping a line puts it into the writing row; later lines recompute (with the old values crossed out for 2.6 s) when Enter is pressed, so half-typed edits never ripple through linked lines and answers.

### WB-CALC-7 — The calculator levels are decided by rank, not by nesting
`decideCalc` sorts what is written by level (question, task, lab, worksheet, base) whatever order the hosts nest in; `false` at the nearest written level switches it off, `true` takes the key set named further out (else "school").

### WB-CALC-8 — One hub per page; the dock is drawn by the first registered field or by the stage slot
`calcHub` is a module-level store; whichever registrant owns it (the stage's `CalcDockSlot` first, else the first field) portals the dock to `document.body`, so it rises from below in a card, a lesson slot, a contest or the stage alike. The answer slot above the strip is a proxy of the active field ("the question shrinks to its answer field").

### WB-CALC-9 — Every drop goes through `[data-calc-drop]` hit-testing at the pointer
Drags use dnd-kit sensors and overlay only for the lift; where it lands is decided by the element under the tracked pointer (lines, writing row, fields, answer slot, `useCalcDrop` targets), so the strip, the card and other packages need no common DndContext. The pointer is tracked on the window because dnd-kit's delta follows the strip when it auto-scrolls.

### WB-CALC-10 — A typed word is only a function or constant the key set has
Typing "sin" with the basic set gives the error "„sin" is not a key of this calculator" instead of computing; the import check warns when a solution or `let` needs a key its calculator lacks.

### WB-CALC-11 — Cards do not carry `calculator` yet: CardFace reads it from the question entity
`ownCalcOf(card)` reads `card.calculator` when cards.ts copies it; until then CardFace falls back to `lib.entity(card.question).data.calculator` (hand-written questions). Generated cards follow the base/lab rule only — named under NEEDS.

### WB-CALC-12 — Strips are kept per scope: `lab:<worksheet>`, else `session:<base>`, `lesson:<session>`
One strip per laboratory and one per base session; the lesson slot keeps its own strip on the device (its learner has no progress object). With a `CalcKeeper` the strip also goes into the learner's progress as a flow `calc:<scope>` (younger wins, sent after 8 s quiet, at once on checking or leaving), budgeted together with the benches.

### WB-CALC-13 — Several gaps: one button for the text, each number gap is its own field
The button sits beside "Check"; each typed number gap registers as a field (key `<question>#<n>`) so results drop into it directly and its way is kept per gap; `CalcWay` shows all ways of the question.

### WB-VERDICT-11 — Lines an object judged over its own run come from that run (`VerdictWorld.ownRuns`)
For WB-PROGRAM-7: a goal line over time on a program ("never both green", "at least 5 s") cannot be answered by the values at the end, so the verdict takes `when` and `close` from the object's own run (`ownRunOf(o)` = `goals()` with `report().goals`, matched by the line's source), then what the bench measured, and only then compiles the line here. verdict.ts recognises such an object by its shape (`isOwnRunner`) and never imports it; `ownGoalsOf(lines)` gives the lines to hand over with `setGoals` (those without bench functions); the run's results are part of the state's sign.

### WB-STAGE-10 — A higher laboratory stage reaches the map only when it is seen
WorldLandscape keeps the stages the map showed while a run, a detour or the result slide covers it, and hands the new ones over when the map is seen again, so the building grows in front of the learner (C.6). The stages are still stored with the learner at once (never fall back).

### WB-STAGE-11 — No seals: `labInfo` removed
MapView no longer builds `labInfo`; the deprecated prop is deleted from MapStage (on the integrator's request). Laboratories are drawn only from `labStages`.

### WB-STAGE-12 — A map in a small page module is a calm picture
A compact map whose CONTAINER is below 300 × 260 px shows the kind, the name, the number of places and Enter; the map stays drawn in its detached node and grows onto the stage from there (W18).

### WB-FRAME-11 — `ObjectViewProps.onAsk`: a choice of the object goes through the bench

New optional prop `onAsk(at, tool)`: the view hands over a ToolSpec it makes for one of its things (a value place of a program line: `ask` number or written list, `do: [{ set: { "a.<place>": "v" } }]`); the bench selects `at`, asks in its one ask row (where the tray was) and runs the tool with the kits' runner, ONE entry of undo. Such tools are named `ask:<object>|<id>`, are never kit tools, never go into "recently used" and leave the tool in the hand alone.

### WB-FRAME-12 — `BenchObject.running()` (new, optional)

The header's run/pause follows the object when it says whether it runs now (a run that ends by itself shows ▶ again, a run started by a tool shows ⏸); without it the header shows what its own button did last. The bench asks again whenever the object tells its listeners.

### WB-FRAME-13 — prepared groups and the zoom of the object's own gesture

Groups from `BenchObject.prepared()` (WB-TEXT-9) are added to the registry when the bench is laid and after `clear()`, without an entry of undo, marked `prepared`; a group whose kind no kit knows takes what the first kind of mark of the bench takes. `onZoom(level)` of the view sets the bench's zoom of that object, as its − and + do.

### WB-FRAME-14 — the ask row draws the kits' view of a choice

A number asked starts at the value the kits work out (`askViews`: limits and first value may be expressions over the touched thing, `a.r`), with their step and series; what the ask writes is only the fallback.

### WB-FRAME-15 — the object's header when it has little room (replaces WB-FRAME-10)

The name keeps at least 9 rem: with less room the dots between − and + go; with still less the zoom is ONE button that steps through the three levels (its label says the level). So run, undo, redo and zoom all stay at 360 px and the name is never cut to a letter.

### WB-SCENE-1 — the scene object draws with LiveDrawing in object mode

`sceneObject()` (`bench/objects/sceneObject.ts`) owns the Program; its `View` is `LiveDrawing` with `program` and `object` given, which then has no box, inspector, tools or bar of its own and sends every tap to the bench. Without `object` LiveDrawing behaves exactly as before (old labs, `SceneBench`, `LabBench`).

### WB-SCENE-2 — options of a part are the kits' lasting names

A kind's `options` from the kits win; without them the object derives them from `can` and the kit `actions` (value tools, turn, `<kit>#<action>`, note, renew when damageable, remove for links, to the box for parts), each resolved to the kits' lasting name (`bench-scene#turn`, `bench-base#noteOn`, …; a bare id matches the same id in any kit). A value chosen from the box (`parts[].prop`) comes first.

### WB-SCENE-3 — `move` may say `as`

The step `move` carries an optional `as` (the name of a kit action, `{ move: a, to: b, as: "rotate" }`); `alphabet.ts` keeps it when reading. Without `as` the object moves the part to `to` as before.

### WB-SCENE-4 — the hand may carry the choices already made

`HandOnObject.choices` (optional) gives the object what the learner already chose for the tool in hand (the kind of stock, a link kind), so the lit places follow the choice; the object reads it when present and lights every possible place otherwise.

### WB-SCENE-5 — the snapshot of a scene is the WorldShot plus the object's own pieces

Snapshot = the WorldShot of the world plus group members (`{ part, group }` marks), notes and laid cards. `load` also takes an old WorldShot and a stored `{ sign, shot }`, so stored benches keep working; anything unreadable loads the scene as written.

### WB-SCENE-6 — a value from the box snaps, the same value is done

Setting a property whose values the box offers snaps to the nearest offered value (as the old inspector did); setting the value a part already has returns true without a change, so a tool never fails on it.

### WB-SCENE-7 — everything through the bench's tools

An empty-hand tap selects (Shift adds), a drag with an empty hand is ONE `onDirect` change (back to the start, then the move), two-thing tools go through `onApply` then `onSecond`, and a tap on a wire whose other end is out of view calls `onFollow` with that end. The object never changes itself otherwise.

### WB-SCENE-8 — layers of a scene

`view.layers` may name `readouts`, `scopes` and measurements `<part>.<key>` (`led1.r0`, `rc1.through`); they are drawn over the canvas in a band of at most 38 % of its height, never beside it, so the size the bench gives stays the size.

### WB-SCENE-9 — three zoom levels of a scene

0 shows the whole scene, 1 the area around the chosen part (a third to a half of the scene), 2 the part itself with its values beside it. Ctrl+wheel and two fingers still zoom freely and the wheel pans while zoomed; the free zoom does not call `onZoom` (snapping to a level would fight the hand).

### WB-SCENE-10 — learner names and short values

A part is named by its own words, else by its place (`Resistor Rb1`), else by its kind and number; values with kΩ/MΩ, kHz, kW … above 1000. The patterns are locale keys (`scene.object.of/nth/at`).

### WB-SCENE-11 — the bench hears a running scene at most every 100 ms

`subscribe` throttles the canvas's per-picture notifications to one per 100 ms; the canvas itself hears at once. While a part is held by the finger nobody is told and the frame is not rebuilt, so a re-render of the bench never drops the gesture.

### WB-SCENE-12 — insert into a full place replaces, a free point only for free kinds

Laying a part into a place that holds one swaps them (the old one returns to the box, one undo entry); a point outside the places is allowed only for kinds the kit lets drag freely, otherwise the object says why and the tool fails.


### WB-0-7 — laboratories stand, rise and measure like towers (owner, 2026-12-23)
The owner: "The ruins of the laboratories should be a similar size like the towers, and they have the same dependencies as the towers,
so their place should be calculated by their dependencies, and the height the same thing." A laboratory is therefore placed by the
towers' placement after the towers it needs, stands on its own field at the height of the staircase, and is about as large as a tower;
it leaves the hub rings. Details: WB-RUIN-8 and following.

### WB-VERDICT-12 — The Check record keeps what was fulfilled (done stays done); this replaces "the last Check counts" of WB-VERDICT-4
Order §9.1: a done task stays done when the learner builds on and something from before no longer holds. `goalEvent(question, judgement, at, state)` therefore writes `keptRecord(stored, new)`: a line once right stays right (close stays at least close), points and bonus never fall, done stays done; the last task looks at the whole with its own question.

### WB-KITS-1 — What the bench contract gained for the kits
`find(query, names?)` may read the tool's names, and `"1"` finds every place (the import check tries the tools on them); `valuesAt?(at)` gives the values a tool's expressions read (`a.R`); `ToolContext.kits` and `BenchKitSet.options/series/keySets` carry what the kits say. Two small edits outside KITS follow it: `valuesAt` in `sceneObject.ts`, and `"1"` = every line in `programObject.ts` `find`.

### WB-KITS-2 — Trials are kit data; the objects come from makers, runs from runners
A trial is `{ name, on, do: [{ tool, at, b, choose, new, again }], expect, undo, kits }`. Its objects come from a maker registered for each sort by the package that owns it (`registerObjectMaker`), and their small samples are kit data (`samples.<sort>`, from the world first, then bench-base). Runs that must wait for a run (a program's `runs`) go to a runner registered for each kind (`registerKitRuns`, program: `programRun.kitTrials`). Without a maker or a runner a trial is "not tried" with the reason, never passed.

### WB-KITS-3 — A trial may read other kits beside its own
`"kits": ["program-base"]` in a trial reads those kits for it, so the `bench-program` trial has statements in its stock. If a named kit is missing, the trial fails with a sentence.

### WB-KITS-4 — How the import dialog tries every tool
Every reachable tool is tried: the toolbox at any depth, the options of marks and kinds, and what the objects offer at up to 60 places. Each is tried at up to 4 places until it works (a top line cannot move up, the next one can), and the first refusal is reported. Before the tries one mark is made. The mark of a scene or a program is the member's place with its group (that is how their `kindsAt` says `mark`).

### WB-KITS-5 — A laboratory only narrows, and only where the world has bench kits
K16 refuses a lab that changes how a kit works only when the world has bench kits or copies with `basedOn`, so old worlds keep working. `limit` may narrow min/max, `can.edit` and the values in the box (`limit.parts`), and it never widens them.

### WB-KITS-6 — An extended mark keeps its farthest lasting name
A mark kind redefined under the same id in a kit that extends another keeps the lasting name of the farthest kit (`bench-base#group`). Groups stored under it therefore keep their kind.

### WB-KITS-7 — A tool with a refused step is left out; other kinds pass through
A tool with a step outside the alphabet, or with no step at all, is left out with a note rather than offered half-working. A kit kind the bench does not read (a scene's parts, a text's categories) passes to its object as it is, so the `unknownKind` note is gone.

### WB-KITS-8 — A world copy under a shipped name wins
If a world kit's `ref` is exactly the name of a shipped kit (a copy taken with `take`), `withKits` uses it in place of the shipped kit, and `kitOf` keeps the document's own ref. Without this the copy was ignored.

### WB-KITS-9 — Names the author gives are never layout
The content of `fields`, `set`, `params`, `series`, `samples`, `limit`, `choose`, `trials` and `runs` is never checked against the layout keys (K8): a field may be called `size`, a program value `x`. In a toolbox, `tools` is accepted as another name for `nodes`.

### WB-KITS-10 — Expressions with bound functions skip the compile cache
The cache key of `expr.ts` `compile` ignores `functions`, so the second object would get the first object's functions. Every compile that binds functions (toolRun, kitTrials, benchKits) therefore passes `known: () => true`. The cache itself is left to its owner.

### WB-KITS-11 — Defaults and the fallback are data in bench-base
Where no world kit gives a default, the original's number holds (noted `noDefaults`). A lab without any bench kit falls back to the originals that `bench-base.fallback` names for each sort, as a name or a list: text → bench-text, scene → bench-scene, program → bench-program + program-base.

### WB-KITS-12 — Giving is marking, then removing
`give` = `mark a in who` then `remove a`: marking a mark into another group adds a second mark (text, program), and removing takes the old one away. The scene object moves the mark already when it is marked (its own check 4), so `give` fails on scenes. The import dialog reports this, and it is left to SCENE.

### WB-KITS-13 — The calculator's import notes are part of the knowledge check
`checkKnowledge` (`importCheck/knowledge.ts`) adds `calcImportNotes` (advice and warnings) to the base warnings, so missing keys of a key set are named on the server as well.

### WB-VERDICT-13 — Consequential errors are recomputed by the calculator itself (`VerdictWorld.recalc` = `calcLinesWith`)
CALC gives the lines (`calcLinesOf`) and computes them again with one line's value replaced (`calcLinesWith`), so the verdict takes that as `recalc` (an answer that keeps `given.strip` is graded the same way); the optional `CalcLineView.expr` (WB-VERDICT-2) stays only as a fallback. The replaced line itself never counts as "what follows": a wrong last step is no consequential error, the message says how many steps were right.

### WB-VERDICT-14 — The objects' own `groups()` and `members(g)` go first in a goal line; a scene's lines are compiled by the scene
A text's `members(g)` gives its segment records, a scene's gives part ids (`contains(members("A"), "r1")`): authors write for these, so the verdict's generic versions only stand where no object has them. Lines without bench functions on a scene are compiled once by the scene (`measuredBy(makers, lines)` over `line(when)`) before it runs on, so period, max and happened follow its run.

### WB-STAGE-13 — The calculator's strip has its own row below the places (W15)
The stage has a third row, `[data-stage-dock]` (`StageDock` in `usePlace.tsx`), for what belongs to the learner and needs room: the places shrink above it, so nothing is covered, at most half of the height, and it stays in a detour; the header's own spot (`StageOwn`) is for small things. `ui/` never imports Cogita, so the world (`WorldLandscape`) and the ways of „Wybór nauki" (`ChooseStage`) render `<StageDock><CalcDockSlot/></StageDock>`; a frame opened from a page module without them still gets the fixed dock of CALC.

### WB-STAGE-14 — `CalcKeeper` in the FlowPlayer without `shown`
The FlowPlayer keeps the strip with the learner's progress; without a learner (a lesson, a preview, a class following) it stays on this device, as WB-CALC-12 decided for the lesson slot — `shown` (this window only) would have lost a lesson's strip on reload.

### WB-STAGE-15 — The header is styled with two classes; the first focus waits for it
`ui/ui.css` comes after the views (`mount.tsx`), so `.wk-full-head` alone gave the stage's header 8 px more padding (61 instead of 53 px on a phone); the rule is `.wk-full-head.wk-stage-head`. The header comes from its own lazily loaded root, so the first place waits up to ~2 s for ‹ to take the focus and never takes it from a field the place focused itself.

### WB-FRAME-16 — `BenchObject.tools()` (new, optional): an object's own tools beside the kits'

A scene reads tools from its kit's data (a value of a kind, also the values chosen from the box; its actions). The bench adds every tool an object gives in `tools()` whose lasting name the kits do not have to the kits' tools (`useBench` → `bench.kits`, the same set the runner gets): the kits' own tool always wins, so an author's kit can change any of them. They are offered where the object names them (`options`), never in the toolbox unless a toolbox names them.

### WB-FRAME-17 — `BenchObject.lastMade()` (new, optional): the thing just laid is touched

After a tool whose steps insert something has run, the bench touches what the object that changed made last: thing first, its chip, properties and options at once (the order: "first the thing, then what one does with it"). A tool that stays in the hand stays there.

### WB-FRAME-18 — each object opens at its own zoom level (`BenchObject.zoomStart`, new, optional)

The three levels mean different things per object (§8: text overview · reading · close; circuit everything · area · part), so the level an object opens at is the object's: a circuit at 0 (everything), a text at 1 (reading, also the default when an object says nothing). The learner's level then stays the learner's. A scene should set `zoomStart: 0` (one line in `sceneObject.ts`, package SCENE).

### WB-FRAME-19 — the tool is the hand on the object while a place or a second thing is asked

`bench.handOn` is what the objects get as `hand`: the tool held — or, while the tool that runs waits for a place (`ask.place`) or for its second thing, that tool, also when it was started from the properties with nothing in the hand. `HandOnObject.choices` carries what it is bound to (the stock item, the link kind, a choice already made), so the object lights only where THAT may go. The cursor over the object changes in both cases.

### WB-FRAME-20 — one set of group colours

The frame sets the series colours `--vz-1` … `--vz-8` (light and dark) on `.bn`, the same as the charts of the markup; `cssColor(word)` (`bench/ui/bits.tsx`) turns every colour word of a kit (`v3`, `accent`, `--x`, a CSS colour) into the value to draw. Every object drawn inside the bench uses these, so one group looks the same in a text, on a board and in the hand (G5). The text already does (`.tx-v1 { --tx: var(--vz-1) }`); the scene's own `--so-v1` … `--so-v6` should become `var(--vz-1)` … (package SCENE).

### WB-FRAME-21 — the calculator on the bench

A number the bench asks (`AskRow`) is a field of the calculator (`useCalcField`, key `<tool>#<ask>`): its button beside the field, its result written into the field, Enter in its answer slot sets the value — through the runner, one entry of undo. The task line keeps the slot (`Workbench calc`) where the host puts `CalcButton`, before Help or Next (§5). While the dock stands fixed at the bottom of the page (no slot of the stage), the frame keeps above it what it covers (`html[data-calc-open]`, `--calc-dock-h`): nothing of the frame lies under it, and the object keeps `objectMinCalc` of what is seen. In the bench the calculator's button is a 44 px target, an icon except in the task line of a wide screen. `BenchKeeper` holds a `CalcKeeper` with the same learner, `who` and `shown`, so the strips are kept wherever benches are.

### WB-FRAME-22 — correction to WB-FRAME-17

The words in quotation marks in WB-FRAME-17 are not the order's. The order says (§6, Thing first): touch a word, a mark, a link, a part or a line; where the tray opens, its properties appear: its values and its options. That is what the bench does with the thing just laid.

### WB-FRAME-23 — a group removed takes only its marks

When the learner removes a group, the bench asks every object to `remove` the group's members with the group named in each address (`{ ...member.at, group }`). The scene and the program read an address with `group` as "only this membership" (a part, a line stays); a text's member address is its mark, which goes. Without the group a scene would have put the part back into the box and a program would have lost the line. One entry of undo with the registry, as before.

### WB-KITS-14 — A program kit's runs go to the program's own runner
A program kit's `runs` are run by `programRun.kitTrials`, registered for the kind `program` in kitReview. The bench-program trial reads `program-base` beside it, and bench-base has `samples.program` and the fallback `program → [bench-program, program-base]`, so the trial and the tries have statements to work on.

### WB-KITS-15 — A text bench offers what bench-text names
bench-text has a `text` part with `options` for each thing (mark: give, noteOn, split, remove; link: remove; word: markIn, same, noteOn; phrase and verse: markIn, noteOn), so nothing on a text bench depends on the text model's defaults. The bench kits' text parts reach a text object after the world's own text kits (`withBenchParts`), so the world's own options win for each thing.

### WB-KITS-16 — The calculator's key sets are originals
The shipped key sets (`SHIPPED_KEY_SET_DOCS`) can be taken like any other original (`{"take": "school"}`), with `basedOn` and the version. Key sets write their version as a number, so `versionText` turns a version into text wherever `basedOn` or a newer original is compared.

### WB-KITS-17 — The box's values are tools; renew what can be damaged
One template in bench-scene, `"for": ["edit", "box"]`, makes the tool `value.<kind>.<prop>` both for a value that `can.edit` sets and for a value the box offers. A box value steps through the series `box_<kind>_<prop>` (the box of a scene world before the kit's), and parameters are filled into keys too (`"a.{prop}"`). `fromCan` gives `renew` to the kinds that have a damage state; a box value is never a kind-wide option, because the scene object offers it for each part that came out of the box.

### WB-KITS-18 — A text part beside the bench kinds is checked as a text kit
In `kitCheck`, a document of bench kinds may also have a `text` part (as bench-text does), and that part is checked by `textKitProblems`. A part that only names options does not count as empty.

### WB-KITS-19 — The changed originals are dated 2026-12-23
bench-base, bench-text, bench-scene and bench-program now have the version 2026-12-23. A copy taken earlier is therefore reported as having a newer original (K17), and the copy itself is never changed.


### WB-0-8 — the worksheet check knows bench goals
`workspaceGraph.ts` counts a `goal` condition as a condition and reports a goal naming no question of the part as unknown; `line`,
`points` or `verdict` without `goal`, and points of 0 or less, are invalid — otherwise the import check would have blocked every
criterion that reads the bench (V9).

### WB-FRAME-24 — the bench as a verdict reads it: `benchWorld`, `benchGiven`, `BenchObject.links()` (new, optional)

Only the bench holds all objects together, so it gives what a verdict reads, without knowing any object: `benchGiven(bench)` is the bench part of an answer (the registry, every object's members, every object's links: `readBenchGiven` of `sceneTask.ts` reads it back; the host adds the calculator's `strip`), and `benchWorld(bench)` is that plus the names and functions of all objects merged (in the order of the objects: the first name wins) and the objects' snapshots as `extra` (the state's sign). What belongs to a task stays with the one who lays the task (package WORKSHEET): `calc`/`recalc` from the calculator's strip, `measured` made by `measuredBy` when the task's lines are set, `ownRuns` after `setGoals(ownGoalsOf(lines))` and `settled()`, the Check (`judge`, `check`), GoalList and the evidence (`goalEvent`, the done event). An object that draws links gives them in `links()`, both ends as addresses (a text: package TEXT).

### WB-KITS-20 — The calculator's one line is advice, a third level of the import check
Option (a): `RawCheck.advice` and the level `advice` in the messages and groups of every import check (scripts, the preview MCP's "# Advice", the service's `CheckImportResult.Advice`/`AdviceCount`). It is said after the warnings, never counted as a warning and never blocks (order §10.3: "as advice and not as an error"). The documented examples should still write `calculator` on their number questions; that is the guides package's job.

### WB-KITS-21 — The import dialog replays the samples of every question that comes in
Each interactive question of the plan whose task is judged line by line is graded again on its samples (`replaySamples`), with the kits and graphics it will have. A mismatch, a solution short of the full score and an unreadable constraint are named, and a target without a nearly right sample is advice. For a changed world kit, the dialog names only the sample notes that are new compared with the kit as it was.

### WB-KITS-22 — The dialog judges samples with the constraints the card uses
The dialog reads a task the way the card does (`interactiveSpec`, with the original `checks-base`), so it never promises what the learner will not get. Once the bench and the card pass the world's `checks` kits to `readSceneTask`, the dialog must pass them too.

### WB-KITS-23 — The three rule presets stay where TEXT put them
bench-text names the options for every thing. The presets `sameForm`, `sharedWordsAcrossLink` and `unlinkedWordsInTarget` stay as `TEXT_RULE_PRESETS` in the text model (K9, done by TEXT), because no kit key reads presets and unread data in a kit would be a placeholder.

### WB-KITS-24 — withBenchParts lives in the bench's kit reader
Whoever makes a text object for a bench passes its drawing through `withBenchParts` (`pages/motion/bench/benchKits.ts`), so the frame can use it without importing the Cogita dialog.

### WB-PROGRAM-12 — On the bench a value place is asked by the bench; a unit is shown once
On the bench a tap on a value place hands `placeTool(line, place)` to `onAsk` (chips, or a number starting at `a.<place>` read through `valuesAt`), so the one ask row, the kits' runner and the bench's undo serve it; only the program on its own (`ProgramEditor`) keeps the choice under the line. A `set` value is a choice, a number, an id, or an expression over the line (`a.s + 0.5`); a chip answered as text stays a number; and a place that shows its unit (`2 s`) swallows the same unit written after it in the words (`wait {s} s`), because the original's words now end at the place.

### WB-SCENE-13 — a scene opens showing everything, in the bench's group colours

The scene object sets `zoomStart: 0` (WB-FRAME-18), so a circuit opens whole and the learner zooms in from there. Its group rings and letters take the bench's colours through `cssColor` (`v1`–`v8` → `--vz-*` on `.bn`, WB-FRAME-20); its own `--so-v*` are gone, so a group has one colour on a text and on a circuit (outside a bench a ring falls back to the accent).

### WB-TEXT-11 — A text gives each link and each piece once, however many objects stand over its run
`links()` (WB-FRAME-24) gives both ends as `{ object, at: { mark, g, t, a, b } }`, each end in the object that shows its text; because `benchGiven` reads every object, a link is given only by the object that shows its first end and a piece only by the first object that shows its text, so `linked()` and the stored answer never count anything twice. A link with an end in a text no object shows cannot be addressed and is not given.

### WB-SCENE-14 — on a scene `mark` never moves a mark; `find("1")` is every place

`mark` only puts a part into the group: a mark it has stays where it is, so `bench-base#give` (mark there, then remove `a`) works on scenes as on texts; a mark of another group whose part is already in the target counts as done, a mark into its own group is nothing to do (the tool stops, the mark stays). `find("1")` returns every place of the scene (WB-KITS-1), and a query over `it` may read the tool's names (`it.kind == a.kind`).

### WB-FRAME-25 — the bench while the calculator is open (replaces the measure of WB-FRAME-21)

While the calculator is open over the bench (its dock covers the bottom: `is-docked`) or in the stage's slot (`calcOpen`), the bench gives it the bottom and keeps the object (order §10.4: on a phone the calculator takes at most half of the height, what stands above keeps at least a third):
- the toolbox folds away until the calculator closes (its keys 1–5 and `/` wait too; X still swaps the hand);
- an asked number IS the calculator's answer slot: when the calculator opens while a number is asked — from the ask's own button or from the task line's — the asked field becomes its active field (`calcHub.activate`), and the ask's own row folds away. The row stays mounted (its field stays registered, its limits and its value stay its own) and comes back when the calculator closes; the slot's action sets the value through the runner, one entry of undo;
- the object (with its header) keeps `objectMinCalc` (bench-base: 0.3333) of the WHOLE height of the bench — no longer of what is left above the dock, as WB-FRAME-21 measured (at 390×844 the object then kept about 23 %). A panel gets only what remains.

Measured in app-bench-frame-check at 390×844 and 360×740. The word of the slot's action: `AnswerSlot` (cogita/calc/Calculator.tsx) always says `calculator.checkAnswer` ("Sprawdź"). The bench gives its field `submitLabel: t('bench.ask.set')` ("Ustaw"), which the calculator does not read yet — asked of package CALC; until then the check prints a NOTE, not a failure.

### WB-FRAME-26 — the bench runs the kits of its world

The frame takes the kits it is given (`UseBenchOptions.kits`) and hands them to every run (`ToolContext.kits`, with the objects' own tools beside them, WB-FRAME-16); it never reads an original of the app itself. For a laboratory in a world the host gives `benchKitsOfWorld(…)` (worldKits.ts, package KITS): the world's copies, found by their lasting names; the originals only for a world without any bench kit. Making the objects from the world (`withBenchParts`) and mounting the bench per worksheet stay with package WORKSHEET. Proof: the fixture's `kit=world` — a world whose copy of `bench-text` writes `same` anew (other words, only the touched word, a sentence after it) — runs the world's `same`: one word marked, where the original marks every "the".

### WB-KITS-25 — The dialog tries the toolbox's `each` entries as the tray makes them
`tryTools` (bench/kitTrials.ts) takes the entries of every `each` node from the frame's own tray model (`allTools`/`eachTool`, bench/ui/trayModel.ts) and runs each with its bound value, as `useBench` does: a group's at the places its kind takes, a link kind between two places, a layer on the bench, a stock item first with nothing touched (where the step lands on its own object), then at that object's places; at most 12 entries of one kind, every try undone. A scene's name card needs a blank callout and a thing lying in the box of a free scene needs a point, and no object names either through `find("1")`, so their tries say they could not be laid (NEEDS SCENE) — the bench does not build scene addresses itself.

### WB-RUIN-8 — A laboratory goes through the towers' placement, once every tower stands
`rgPlace.placeTowers` takes `labs` (needs, uses, `at`): the towers choose their sites exactly as without laboratories, then each laboratory, in prerequisite order on its region's axis after its needs, takes the free site nearest the mean of its needs (uses pull half, `at` four times) — where the region is full there, the point nearest that wish with the most room — and the same springs, settle and final rounds keep NEAR_D to its needs, FAR_D to every other body.

### WB-RUIN-9 — The towers keep their places as far as they can
A laboratory takes 80 % of every push between it and a tower, its springs pull only itself and it never takes a site a tower would take; a world without laboratories is placed bit for bit as before (the four pinned worlds without their lab: identical fingerprints), with them a few towers move a little (map check: at most 19 of 250, most not at all).

### WB-RUIN-10 — A laboratory's region: the top region of most of its needs, there the deepest of most
Ties: the key at the top, the most advanced need inside; no needs: the same by what it uses; neither: the region nearest Start; `at` wins. The view's `homeRegionOf` counts the same towers for a laboratory (`at`, else its needs on the map, else its uses), so opening it focuses the region it stands in.

### WB-RUIN-11 — Its field is a tower's field
`rgFields` appends the laboratories after the towers (`firstLab`) with their needs: chain 1 + the longest of theirs, below = all of theirs, at `standUnits` on the towers' staircase with the towers' own scale (`belowMax` over towers only), so no tower's field changes; the house's pad (`LAB.flat` 55) lies flat.

### WB-RUIN-12 — Roads from what it needs, overgrown until conquered
Roads `lab:<lab>:<tower>` are routed by the classic track router from every needed tower to the laboratory (a fixed node `~lab:<id>` of the geometry); drawn inside the focused region, dotted and faded (3D: a dotted ribbon) while that tower is not conquered, never at the island level.

### WB-RUIN-13 — One size, a tower's size
`m3Model.LAB = { half: 54, flat: 55, top: 1.5 }` for every laboratory (`M3Lab.big`/`hub` replaced by `named`): walls 60.5 against a tower's width 56, the finished house's top 80 against the median new learner's tower at work height 87.6 (ridge 62 within the middle half); the house is taller (wall 0.6, roof 0.46) and its plot (`PLOT`, 82 × 65) lies inside the pad; the 2D mark has a tower's radius.

### WB-RUIN-14 — Drawn like the towers at every level
A laboratory is drawn at every level (faded outside the focus), tapped where towers are (not at the island, inside the focused region) and named inside the focused deepest region; its field counts as held from stage 10, before as new.

### WB-RUIN-15 — `hub.things` no longer seats a laboratory
A laboratory listed in a region's `hub.things` stands like a tower all the same; the hub keeps stories, lessons and its intro (guide `weltkarte-AI.md` §11.2 says so; an import-check warning is left to the import check's owner).

### WB-RUIN-16 — Its plot keeps out of a hub's clearing as far as a tower's disc
Its centre keeps a tower's radius more (`LAB_CLEAR` = PLACE_R) out of a hub's clearing than a tower's centre, so the house never stands against the hub's wall (seen on the pictures, fixed).

### WB-RUIN-17 — Pinned checks re-taken only after entry-by-entry comparison
`app-wm-map-check` placement fingerprints and `app-wm-station-base.json` (s86 and s600 only) were re-taken: only the laboratory's anchor, hub slot, roads, field, ruin pieces, the trees around it and tower positions differ (heights, discs and conquest unchanged); chemia and gospels identical.

### WB-PROGRAM-13 — A program drives the scene lying beside it on the same bench
A program with neither a scene nor a table of its own takes, through `beside(others)` (called by `useBench` whenever the objects change), the first object whose `driven()` is not null — or the one its spec names in `drive` — and from then on its targets are that scene's parts (`parts()`), its fresh run starts from a plain copy of the scene as the learner built it (`drawing()`, also across the worker's border) and runs again when the program or the scene changes, and its playback is shown on the scene through `show(values)` — drawn in the scene's own view, never the learner's work (no undo, not in its snapshot, given back by `show(null)` before any change of the learner).

### WB-0-9 — The ground under a laboratory is the map's grass (owner, 2026-12-23)
The owner wrote: "I'm not sure about the ground. Maybe it would be better to make it transparent. So that the grass is visible." No opaque plate under a laboratory at any stage; the stones and the building stand on the map's own grass, the foundation is only the building's footprint.

### WB-CALC-14 — The function keys stay whole: equal columns, a further page behind ›
The function keys stand in equal columns as wide as the widest face needs (at least 2rem), as many as the row holds — one row on a phone, two on a wide screen — and what does not fit waits on a further page behind › (‹ back), so no key is ever cut at the edge, every key is one tap away, and the dock keeps its height (a second row would have pushed the last row of the pad out of the half of a 360×740 screen; a scrolling row could stop in the middle of a key).

### WB-CALC-15 — The slot names its field in whole words; its action says the field's own word
The answer slot's name takes the room its whole name needs (the field beside it gives way first) and wraps; what two lines do not hold ends after the last whole word with "…", and a question's name is cut after a whole word at about 40 characters. The slot's action says what the field's own row says (`submitLabel`: "Ustaw" for a value on the bench), "Sprawdź" otherwise.

### WB-CALC-16 — The import dialog says the calculator's advice quietly, against the base it goes into
The app's import dialog (`useImportReview`) asks `calcImportNotes` as `check_import` does: its warnings stand with the plan's, its advice stands grey under them and never blocks. Both, and the server's check, judge the document against the base it goes into — its settings (kept key by key when the document's settings are silent), its worksheets and its key sets — so the line is never said where the base already decides.

### WB-CALC-17 — On a low phone the keys are a little smaller; a lower screen scrolls the dock
On phones up to 50rem tall the keys are 2.125rem and the paper at least 3.5rem, so the whole pad stays inside the half of a 360×740 screen; a screen lower still scrolls the dock rather than hiding its last keys.

### WB-0-10 — A laboratory's stage only rises across devices
Learner values are otherwise last-writer-wins; `~labstage.` now merges by maximum in learn.ts (withChanges, adoptQueued) and a device that holds a higher stage than the service sends it again, because order C.8 says what has been built never decays (app-learn-sync-check 46 pass, two new cases).

### WB-RUIN-18 — No ground of its own: the map's grass round and between the stones
Following WB-0-9, `ruin.ts` has no plot plate at any stage (the two blocks of earth and lawn are gone, with their tones); the foundation from stage 2 is the house's footprint (walls + `FOOT_LIP` 0.012 a side, was 0.04), the field under it is the relief's own grass, and only a soft contact shadow of about a tower's size (`LAB.half` × 0.85 ≈ 46, was the whole pad × 1.1) lies under it. Stage 8 and 9 still differ from far without the lawn (the scaffold goes, the windows fill); the flat map's ring is line art without fill.

### WB-RUIN-19 — The 3D check knows a laboratory's field
app-wm-3d-check now expects one field per tower and one per laboratory after them (`firstLab`), a region's height as the mean of its towers' fields only (a laboratory never moves it), a laboratory's field no lower than the towers it needs, a laboratory's own field in its region, and a laboratory field's ownership from its stage (the view's word only for towers); every non-laboratory expectation is unchanged.

### WB-RUIN-20 — A plate is checked, not only looked at
app-wm-lab-stage-check: no flat piece on the ground wider than the walls plus two hundredths at any stage in tenths, the same over the instanced mesh of eleven laboratories, and the pieces cover at most half the plot from above at 0–1; the station base re-taken entry by entry (only the ruin's block count, 90 → 84 for three laboratories).

### WB-VERDICT-15 — Copies of a Check's record are merged where they are read; a record is shortened before it is written
Every Check on every device leaves a copy under `~goal:<question>`, and the place keeps them all; `readWorkspaceState` merges them (`mergedRecord`: oldest first through `keptRecord`, ties by their text, an unreadable copy passed over), so a stale device's weaker Check never undoes another device's right lines, points or done. `goalEvent` writes `recordText(…, TEXT_MAX)`: when too long it drops first the lines neither right nor close, then the state sign, then close lines, then right lines (each from the end), never cutting inside the JSON, and read together with the older copies nothing is lost.

### WB-RUIN-21 — WB-RUIN-6's square of ground is withdrawn
The square of ground under every stage (green at 0 and from 9, earth 1–8) of WB-RUIN-6 gives way to WB-0-9 and WB-RUIN-18; the rest of WB-RUIN-6 holds (the sketch's stages, the scaffold on one corner), and the concept's amendment of 2026-12-22 gains a dated bullet (2026-12-23) for place, height, size and ground.

### WB-SCENE-15 — an object names where a thing of its stock can be laid

`BenchObject.insertPlaces?(stockId)` (optional): a scene gives a name card's blank callouts (the empty ones; all full: the others), the free places that take a part (none free: the full ones, laying there replaces) and one free point for a thing that may lie freely, a thing of its box, or a scene without places. The import check tries a stock item there first (`kitTrials.ts`), and the hand lights the same places, so the bench never builds an object's addresses; `find("1")` stays the things of the scene.

### WB-SCENE-16 — a changed kit loses nothing a learner stored; a scene stored empty stays empty

What a stored scene holds but today's kits cannot show (a thing of a kind the kit no longer has, a connection to it, more than the world takes, a value its kind no longer knows, and their groups, notes and name cards) is kept as it came and written back with every snapshot, so a kit that knows it again shows it again. A stored `things: []` is a scene the learner emptied: it loads empty (also on undo and after a tool that failed); only nothing stored, or nothing readable, gives the scene as written.

### WB-TEXT-12 — An old text-lab bench is read whole; a family stores its run once
A text lab of version 1 stored `{ sign, shot: { things: [], text } }`, and `benchStore` hands the whole shot to the one object: `TextObject.load` now reads `text` out of such a shot (`textStateOf`), so every mark, link, note, build and layer comes back. `readTextState` gives `null` for a value with none of `segs`, `links`, `builds`, `layers`, so junk falls back to the author's start (with the author's pieces), while a real empty state (or one with only some of those keys) stays as it is. Several objects over one run (one per source) no longer store the run each: the first object of the family keeps the whole state in its snapshot, the others store `{ keptBy: <its id> }`, and loading such a reference does nothing (the keeper loads the run). Undo and clear stay right because only the keeper's snapshot changes. Every object still loads a whole state, so benches stored before (a full copy in every object) still read, in any order. `textObjects` starts a new family each time it makes objects, and an object that leaves (`dispose`) takes out only its own place, so objects made again under the same ids keep theirs. A family can only lose its keeper if a source text goes away, and then `benchOf` gives the lab a new sign anyway, because the sign counts the texts.

### WB-PROGRAM-14 — Typing into a Python object goes through the bench, one entry of undo per pause
What the learner types stands in the editor at once and is what a run runs (`type`, `text`), but it becomes the object's code — its stored state — only by `commit`, which the view (`program/typing.ts`) hands to the bench's `onDirect` (one entry of undo, saved by the bench) after a pause of 800 ms, and at once when the field is left, a tap lands outside the view (so a tool, undo or run comes after what was typed), the page is hidden and the view goes; the object's steps never commit (a failed tool undone as a whole would take the typing with it), and loading the same state again keeps what is being typed.

### WB-CALC-18 — Keepers of the strip form a stack: the innermost mounted counts
`calcHub.useStore(store, depth)` keeps every mounted `CalcKeeper` with its depth (from a context: one more than the keeper around it); the deepest counts, of the same depth the latest, and when it unmounts the one around it counts again — a FlowPlayer or a review run opened inside a worksheet no longer leaves the worksheet writing to nobody's strip (`cg-calc:|…`), and the order in which passive effects run (child-first) no longer decides.

### WB-CALC-19 — Learner-less strips stay on the device; shown to others, apart from the own ones
A keeper without a learner that shows to others (`shown`: a class on the projector, a preview) keeps its strips on the device under `cg-calc:<who>~shown|<scope>` instead of in the window only, so the next part of a lesson (a FlowPlayer keyed anew) or a reload finds them, and a demonstration never becomes the teacher's own strip; a learner-less keeper inside one that shows (the FlowPlayer's own `CalcKeeper` in its `BenchKeeper`) shows too, as WB-STAGE-14 meant ("on this device").

### WB-CALC-20 — A younger stored strip replaces the loaded one while nothing was changed; the line being written stays
Stores tell the hub when something kept may have changed (`watch`: the learner's `subscribe`, the `storage` event of another tab); while no change was made since the strip was read, a younger copy replaces it, so a strip read from a stale device copy is never the base of a change that would win over the newer one (a change made before the newer copy came still counts as the younger, as before). On any switch of scope or store the line being written stays; a reference in it to a line that is not the same line in the new strip becomes its value (as when a line is deleted), and a field follows its line on only while it is the same line.

### WB-CALC-21 — The strips have their own room in the batch of places
`placesToSend` gives the benches their 180 kB as before strips existed and the strips 100 kB of their own (each the youngest as many as fit); a strip never pushes a bench out. When a learner has more than 100 kB of strips, the oldest stay on their devices and out of the batch.

### WB-CALC-22 — A strip of a later format is never written over; a strip over 40 kB is made smaller silently
A kept strip with `v` > 1 (a newer app wrote it) cannot be read here: the hub writes nothing for that scope (the device and learner stores refuse too), keeps what is written now in the window and says so above the lines. `fitStrip` drops the oldest ways, then the oldest lines (their values stay as numbers where used) without telling the learner, because the screen keeps the whole strip until the page is loaded again.

### WB-GUIDES-1 — bench kits stand in the guide as ```json part, whole examples as ```json course
The guide check reads every ```json kit block as a scene kit (`kitProblems` says `noKinds` for a bench kind), so bench kits are fragments; the question of 13.5 is a ```json question (run by app-scene-guide-check) and the method of part 15 a ```json course, proved by the import check (0 errors, 0 warnings, 0 advice) and the import dialog.

### WB-GUIDES-2 — the guide teaches `"nodes"` in a toolbox
`benchKits.ts` reads `nodes ?? tools`, and a category that changes one of the kit it extends is merged key by key, so an own `"tools"` list loses to the original's `"nodes"`; the guide writes `"nodes"` (as the originals do) and says why in one line.

### WB-GUIDES-3 — the three constraint examples are proved, not argued
Right: a `not` of three words (more than the slack) — the sample "the cat too" is close. Nearly right: the same `not` of two words, which `places.ts` rule 5 never touches, so the dialog says "expects son: close ≠ right". Wrong: a line on `groupOf(…)` names, which even the author's solution fails (5/6).

### WB-GUIDES-4 — which `"calculator"` the examples write
`true` where a quantity is computed (speeds, concentrations, forces, lift and rocket tasks), `false` where the number is counted or found by thinking (electrons, Z, neutrons, the root of an equation, a logarithm by hand), `"basic"` for the resultant force that needs only squares and roots.

### WB-GUIDES-5 — what is not on the screen yet is said once, as the present state
The guides say in one sentence where the app stops today (worksheet questions still on `SceneBench`, a worksheet's `use` written out only by the import check and dialog, the calculator's lab and worksheet levels read only by the import check) instead of describing a plan; phase 2 reads those places again.

### WB-GUIDES-6 — the guides follow the worksheet bench as it now stands
When package WORKSHEET laid worksheets on one bench (`worksheet/bench/WorksheetBench.tsx`), wrote out `use` on the screen and gave the calculator the task and laboratory levels, the sentences of WB-GUIDES-5 about what was not on the screen yet were changed to describe that (guide-kits §12, 13.7, 13.8; scene-module-format; the format key s22Calculator).

### WB-FRAME-27 — nothing the learner built is lost: a state handed in later, another sign, objects that come later, emptying
A review of the paths where the learner's work is stored found ways to lose it in `useBench` and `benchStore.tsx` (its findings 3, 8, 9, 10, 11; 6 is WB-FRAME-28). Decided:
- **A state handed in later for the same sign is read, not ignored.** While nothing was changed here since the state the bench stands on, a younger one is laid on (silently when nothing was ever done here: the host's state arriving after the first picture). After a change here the younger of the two BY ITS STAMP stays and the other is ONE step of undo away; the learner hears which (`bench.keep.took` / `bench.keep.kept`). The bench then writes again, so the store keeps the younger too and a waiting write of the older work is replaced. Its own state coming back (the same content, or one of its last 8 writes) is no news. Tasks done stay done (union). Whole states, never a mix per object: marks live in the objects and point into the registry, so a mix could leave marks of groups the registry has not.
- **Stamps.** A change is stamped `max(now, the stamp of the state it stands on + 1, the last stamp + 1)`; `learnerBench.writeState` stamps the kept copy itself with `max(now, progress + 1, device + 1)` (the inner `at` was the writer's `Date.now()`), and a state read from the progress counts with `max(its own, the progress's)`, as `calcOfPosition` does.
- **Another sign is another bench:** the same objects go back to as written; the registry, the tasks done, undo, the selection, Find, "only this" and a hand bound to a group go. "As written" is kept per object instance (`WeakMap`), so a new object with an old id has its own start (`clear()` laid bench 1's start on reused ids). At the very start nothing goes (a detour hands the view back).
- **Objects that come later** (a new instance, one laid on later, an id that came with its source) get their stored snapshot once; objects not on the bench now keep theirs when the bench is written. A snapshot an object cannot open stays as it was stored and is written so again, and that object is not changed here (a tool run, a direct change or a group removal that would change it is taken back, with `bench.keep.unread`): work on it could not be kept without losing the stored work. A snapshot that fails keeps what was stored (never `null`). Reading and writing share the limits, `pages/motion/bench/benchLimits.ts` (16 objects — those on the bench first —, ids up to 120, 64 groups, 200 tasks done). `onState` gets a copy.
- **`clear()` asks first** when there is work (an object not as written, a group of the learner's, work this version cannot open), with the app's own question (`ui/dialogs` `ask`, a red "Empty"); it is one step of undo and says so (`bench.keep.cleared`); it returns `Promise<boolean>` now (`false`: the learner said no). No host calls it yet.
- **Read again:** `BenchStore.subscribe` (the learner's progress; another tab's `storage` event) and `useStoredBenchState(store, read)` (`read`: the host's own reading, kept stable — with its fallback to older saves, if it has one) give a host the stored state as it follows the progress. A host that hands `state` once still gets all of the above except a state that arrives later.
Proof: `app-bench-frame-check` B3, B9, B10, B11 (the real controller and frame in a browser; B3 also through `deviceBench` + `useKeptBenchState` + `useStoredBenchState`) and B8 (the store in node).

### WB-FRAME-28 — a bench of version 2 has places of its own; version 1 is read only where version 2 has nothing
Version 1 and 2 shared the device slot `sc-bench:<who>|<scope>|<bench>` and the progress place `bench:<scope>|<bench>`: a reader of version 1 (a cached tab, an Android shell not yet updated, `InteractiveAnswer`, `LabAfter`) read `null` for a state of version 2, started as written, and its next write replaced the whole state on every device. Teaching the old readers to read version 2 does not reach the copies already out there. So version 2 moved: the device `sc-bench2:<who>|<scope>|<bench>`, the progress `bench:v2|<scope>|<bench>` — an old reader never finds it, so it never writes over it. `readState` reads version 2; only where it has nothing at all (not even an emptied bench: an empty state, or `shot: null`, stands there) it reads what version 1 kept, as the one object `oldObject`, as before. What an old reader built AFTER the state of version 2 (its stamp younger) stands as that one object, the rest of the bench untouched, so it is not hidden either; an old reader's emptying never empties version 2. The progress needs nothing new: `mergePosition` keeps the newer place whole (`bench` included) for every flow, `placesToSend` takes every place with a `bench`, and a batch is read per flow without looking at its name. No host has written a state of version 2 yet, so nothing is moved. Proof: `app-bench-frame-check` B6 (node: the places, an old read and write, an old emptying, merged → sent → read on another device, the fallback, an emptied bench of version 2).

### WB-RUIN-22 — A laboratory carries no state and no defenders on the flat map
The region layer gives a laboratory no `state` (closed/open/mastered) and no `defenders` any more (`rgView.ts`, `RegionBuilding` in `rgDraw.ts`); `drawMarks` and `drawSatellite` lost their laboratory branches (seals in the warning colour, figures, sentinels) and skip a laboratory — `labMark.ts` draws it from its stage alone, as `WorldPillars` already did; map-check's label case draws them the same way. The dead label code for laboratory names in `Map3D.tsx` is gone (labels are off since 2026-12-19). Model names stay (WB-RUIN-2): `fortressOf`, `FortressState`, `fortressStates`, the via `fortress:`, `fortress.noCheck`, `figures.defenders`.

### WB-RUIN-23 — The import warns when a hub lists a laboratory, and says where it stands
New view check `hubLab` (`rgChecks.ts`, en/de/pl in `cogitaMapView.json`): every `regions[].hub.things` entry that names a laboratory warns at its path that a laboratory no longer stands at a hub (WB-RUIN-15) and where it stands — beside its "at" tower, else among the towers it needs, else among those it uses, in the region `rgPlace.ts` picks (the top region holding most, there the deepest holding most). The region is named only when the hints give every one of those towers a region and leave no tie (the island breaks ties by heights and keys the check does not know); then the message names the towers. A laboratory never counts for `hubTwice`. map-check cross-checks the named region against the island for the Chemia-like world.

### WB-RUIN-24 — No fortress word left in check titles and guide descriptions
Check titles and headers say "laboratory" (world-model, world-play, 3D coast/pads, station header); the two guide descriptions in `import-formats.mjs` (guide-good-world, guide-world-map) say "laboratoria" / "laboratorium jako ruina odbudowywana w dziesięciu etapach" instead of the fortress with seals and defenders; `ImportFormats.json` got only those two formats (`--check` green). Where a title names a model field (`f.seals`, `f.defenders`), the code keeps the field.

### WB-FRAME-29 — on a phone the task gets its room, and it is cut at a word
Held upright, the task line gave the task about 70 px at 360 px ("Zaznacz / wszystki…") and ended in "wszystkich,…" at 390 px; on its side the cut fell inside a word too. Decided: where the task line is narrower than 30rem (a container query on the line, so a bench in a narrow column counts too), Help is its icon alone — its word stays for screen readers and names the button, which stays a 44 px target; Next keeps its word (the one step forward is read). The task is cut at a word: a hidden probe with the same width and clamp (two lines; one on its side) tries beginnings of whole words (`wordCut` in `pages/motion/bench/ui/taskModel.ts`), no comma, colon, full stop or dash hangs before "…", a no-break space binds; measured again when the room or the font changes. When not even the first word fits, the clamp cuts as before. The whole task stays in the button's name and in the task list. The dots and "2 of 3 works" stay beside the task: the chip above it would make the line taller, and the object would pay for it. Proof: `app-bench-frame-check` F4b (browser: pl, de, en at 360 px, pl at 390, 844×390 and 1280×800; node: the cut) and the pictures `pl-360x740-plain`, `pl-390x844-plain`, `pl-844x390-plain`.

### WB-FRAME-30 — a check ends its browser for certain before it counts what is left open
`Browser.close` (`mcp/cdp.mjs`, not FRAME's) asks for 5 s, kills the id it learnt at the start and waits half a second. Under load (a type check beside it) `app-bench-frame-check` counted the socket, the process and its pipe as left open: the question went unanswered and the browser lived on. So the check asks for a missing id again after the start; at the end it waits, bounded, for the socket to close and the started process to end (exit and pipe), and ends what still lives with its whole tree (`taskkill /T /F`) — only what is surely its own: the browser while its socket is open (by its id, or by the listener on its port; the state word of netstat is in the language of Windows, so a listener is known by its far end `0.0.0.0:0`), the started process while node still holds it. A pipe still held by a child of a browser already gone is let go, the profile removed with retries; cdp's `close()` is not called afterwards (it would kill the learnt id once more, by then perhaps another process's). Proof: part 3b starts a browser that does not answer and whose id is unknown, and ends it; part 4 finds nothing left. Checks with the same flake can take `closeBrowser` over, or `cdp.mjs` can await its child itself.

### WB-0-11 — Meister reads the laboratories' stages, region by region as the fortress did
Order C.8 keeps "Meister asks that the laboratories of the region are finished", but the running map never gave the ranks any laboratory, so Meister asked for nothing. Decided: a laboratory counts as finished at stage 10 (kept, it never falls back), it belongs to the lowest region holding every tower it needs (as a fortress did), and a region with laboratories gets Meister only when all of them are finished; the fortress's defenders no longer count. Why: the ruin replaced the fortress, so the stage is the one measure of a finished laboratory. Proof: `app-world-play-check` (labRegionStates; a conquered subregion stays Kenner with its laboratory at 9 and is Meister at 10). A held rank still wobbles for its grace days before it drops, as before.

### WB-0-12 — on an empty bench a tool is "not tried", never "failed"
The import dialog tries every tool on the worksheet's objects as the learner gets them; in a text laboratory the learner writes from nothing, so `split` and its kind found no place and were listed as failures. Decided: when no object of the bench has any place yet, a tool that finds none is shown as not tried (a quiet line, not counted as a fault). Why: an empty start is the lesson's design, not a fault of the kit; on a bench with content "found nothing to work on" stays a failure.

### WB-0-13 — the trial leaves out what an object offers but the bench has no tool for
A scene offers the tools of `bench-scene` whether or not the world takes that kit; the dialog then said "no tool is called bench-scene#turn". Decided: such offers are left out of the trial, exactly as the bench leaves them out of the touched thing's options. Why: the dialog must judge the bench the learner really gets; options written by the author in marks and kinds are still checked.

### WB-0-14 — in a toolbox `tools` is another word for `nodes` before an extension merges
A category that extends the original with its own `"tools"` list lost to the original's `"nodes"`, because the merge is shallow. Decided: both words are read as `nodes` before merging, so the extension's own list replaces the original's. Why: the guide teaches `nodes`, but an author who writes `tools` must not silently keep the original list.

### WB-WORKSHEET-1 — Which bench a question stands on lives in `benchSign.ts`
benchTask/benchOf/benchName/benchWho/benchMemory/shortKey moved out of InteractiveAnswer.tsx (re-exported there, old importers unchanged); `benchTask` also counts an extended scene task. Why: the worksheet bench, the single-question bench and the stores need them without pulling in the old component.

### WB-WORKSHEET-2 — The bench frame got one `rise` slot
FRAME's Workbench takes `rise?: ReactNode`, the panel that rises from the task line (questions, help, verdict, note, write). Why: F6 asks for one panel at a time above the task line, and the frame must not know what a worksheet puts there.

### WB-WORKSHEET-3 — A question bound to a worksheet without a group (or whose group has no normal question) is a note
layer.boundNoGroup / boundNoBase keep their codes but get weight info and their own words (cogitaWorkspace.labNote.*) for scope worksheet; stories and classes keep the must. Why: §9.3 allows a laboratory question that counts only in its laboratory; the author should still read why.

### WB-WORKSHEET-4 — A worksheet that uses a method is read written out wherever the world is at hand
`workspaceOf` passes `worldKitSource` to `readWorkspace`; stored stays `use` + `params`. Why: §4.4 names the lab, never copies it, so a better lab reaches every worksheet.

### WB-WORKSHEET-5 — A gate counts the best answer of each question over all rounds
`pass: n` is passed when n questions were ever answered right (help included); more than it asks means all. Why: a learner who repeats a round must not lose what was right in the first one.

### WB-WORKSHEET-6 — The bench rules speak only where a bench is written
benchNoAlone / layUnknown apply to a worksheet with `bench`; passTooMany and requiresUnknown to any; words in cogitaWorkspace.check.*. Why: old laboratories must never meet new rules.

### WB-WORKSHEET-7 — The calculator key of a question has its words in cogitaData.json
question.label/says.calculator; pytania.json and ksiazka-AI.md regenerated for it. Why: the field list of the format guides is generated from the app's words.

### WB-WORKSHEET-8 — Lab questions sharing one bench lose what one question alone offered
The shared object drops `offer` and `steps`; a question opened alone (W10) keeps them. Why: on a worksheet bench every tool of the kits is there; one question alone may narrow them.

### WB-WORKSHEET-9 — The worksheet bench is kept as one state of version 2
Under (worksheet ref or id, `~bench`, sheetSign); without it the old V1 shots of its questions are read once, per object; re-read when the store says so (useStoredBenchState). Why: Z1, nothing the learner built before is lost, nothing is migrated.

### WB-WORKSHEET-10 — Objects are made once per bench sign, with the kits of the first moment
A later change of kits gives new tools, never new objects. Why: what is built lives in the objects; remaking them would empty the bench.

### WB-WORKSHEET-11 — A lab answer is recorded once per changed bench, never after done
Check records the graded question for its group and tower only when the bench changed since the last record and the part was not done; marks only for a right Check. Why: pressing Check twice must not count twice, and done stays done.

### WB-WORKSHEET-12 — What a Check reached is recorded under the task for its own goal, under the question ref for a question
goalEvent(part.record, …): the task id for `goal`/`check`, the question for a lab question. Why: criteria and conditions of §7.5 name either, and two tasks may share a question.

### WB-WORKSHEET-13 — `fresh` and `alone` empty the bench once per task
The OpenStore remembers that this task started fresh; coming back keeps what was built since. Why: §9.4 asks for an empty start, not for losing work on every visit.

### WB-WORKSHEET-14 — Help in four steps maps to what the bench has
place = the goal line's place; find = the Find tool with the task's word; hint = hints, methods, the tower (in the world), the way to learn; show = the solution laid out, recorded as help. A step with nothing to offer is left out; alone has the place only. Why: §9.4, and no button without a function.

### WB-WORKSHEET-15 — Check judges the learner's own state
Before judging, a playing program is paused and every scene shows its own state again (WB-PROGRAM-13). Why: the verdict must never judge what a program displays.

### WB-WORKSHEET-16 — A laboratory question met anywhere opens as the bench (W10)
Answerable, where the learner is on the card (autoFocus not false) and not inside a page module (.wk-card[data-w]): the stage at once; in a page module a calm picture with Enter; an answer shown again stays the old picture. Check hands one answer to the host, verdict and Next rise on the bench; the host grades with the card read with the world's kits (`onGraded`). Why: no card in between, one task, full screen at once.

### WB-WORKSHEET-17 — Leaving a worksheet bench reports what was built
Only inside a place host: `built { lab, from, to }` with the stages by RUIN's `shareStage` (task weights). Why: the map raises the ruin by the same rule it uses itself.

### WB-WORKSHEET-18 — A Python code question opens on the bench when it can be answered
P5: its object is the code; when Python cannot start the bench says so and nothing is counted. Why: an unavailable runtime is not a wrong answer.

### WB-WORKSHEET-19 — The workshop after the result is its own place and its own bench
Kept under `<scope>|free` as version 2 (the old shot read once). Why: free building must not overwrite the worksheet's bench.

### WB-WORKSHEET-20 — The old bench components are gone
SceneBench.tsx, LabBench.tsx and the bench part of scene.css deleted; ThumbBar and benchContext stay (LiveDrawing, TextLab and benchStore use them). Why: the order removes the old columns; the rest still has users.

### WB-WORKSHEET-21 — A code run gives `{ given, problem }`
`codeGivenOf` returns the answer, or `problem` when Python could not start (the error clipped to 200 characters). Why: both benches say the problem instead of counting it.

### WB-WORKSHEET-22 — A task with work on the bench is never empty and never a dead end
`benchWork` (goal, check, lay, write): `unreachableOf` and `workspace.taskEmpty` no longer treat such a task without content as one that can never be done. Why: the import refused a worksheet whose last task is done alone on the bench.

### WB-WORKSHEET-23 — An object without a name is headed by what it shows
The labels of its texts, else the drawing's `alt`, before the first task's title or the question. Why: a shared text headed by the first task's title misleads on every other task.

### WB-WORKSHEET-24 — A part reads the stored data of its card's entity
`taskParts` looks the question up by `card.entity`. Why: a worksheet written out from a method names its questions as @name; the world's constraints must still apply.

### WB-0-15 — A field checked with the calculator open brings its "Next" and verdict above the strip
In a run inside a page the strip lies over the page's bottom: when a field is checked, `revealAboveDock` (calcHost.tsx) scrolls the card so that "Next" and the verdict stand above it, "Next" never under the bar at the top; the sticky "Next" and browser focus scrolling keep clear of the strip (calc.css). Why: the running app (Z6) showed "Dalej" and the verdict under the strip after checking, so the learner could not go on without closing the calculator, against 10.4.

### WB-WORKSHEET-25 — What a rising panel asks to do next is never scrolled away
Start, Save, Read, Next task stand in the foot of the panel (RiseFrame `foot`), the dots of the questions beside its title; on a phone on its side (height below 30rem) the foot moves into the title row. Why: the panel is at most half the bench (§5) and on 844 × 390 only a few lines high; the next step must be in sight.

### WB-WORKSHEET-26 — The brief gives way to the calculator
Opening the calculator closes the brief (seen once; it stays on top of the task list). Why: who calculates has started, and the object keeps its third of the height only without a second panel.

### WB-WORKSHEET-27 — In the stage the bench takes the height its place gives
A worksheet bench and a lab question bench have no minimum height inside the stage; in the flow of a page they stay a screen high. Why: the calculator's slot takes the bottom of the stage, and a minimum height pushed the task line and half the object under it.

### WB-0-16 — A review or a flow started from a tab opens on the stage at once
`LearnTab` and `FlowsTab` (CogitaHome.tsx) put RevisionRun and FlowPlayer into a `FullFrame` with `startOpen` (kinds review and path); ‹ leads back to the tab, and the review shows no title of its own (`headless`). Why: C.7 says the tabs are doors into the same stage, and the running app (Z6) showed the review inline in the page.

### WB-0-17 — A history step taken as another is let go takes over its entry
`chat/backStep.ts` (`mark`): while a "back" is still owed for a step just let go, a new step replaces that history entry instead of pushing one, and nothing more is owed. Why: a place opened while mounting (React's second mounting in development, or one place swapped for another in one commit) was closed at once by the owed "back"; a Back that changes nothing later, in the rare nested case, is better than a place that closes as it opens.

### WB-STORY-1 — A scene stands where its step points
A step's place is the first laboratory or tower its links name (a shown slide's "about"/ref fields, the step's own "links"); a step that names nothing stays where the one before stood (`worldmap/play/storyWalk.ts`). The author decides with the data already there; no new field.

### WB-STORY-2 — She leads her story; the scene gives way into her
While her story runs her walker stands at the scene's place and walks one leg to the next (`WalkerLead`, `Map3D.lead`), the camera travelling the same time (≤ TRAVEL_MS); between two places the scene gives way into her and grows back out of the next place (`EntryHandle.give`). Every tap ends a leg (the tap is not also a click); reduced motion: soft changes and a cut; motion off: a cut under the scene, nothing gives way.

### WB-STORY-3 — The stage, extended compatibly
`EntryHandle.give(away, at, done)` with `data-stage-away` (the layer under it is seen, still inert); `changeOf(…, { camera })`: a story, lesson or path entered with the camera approaches; the dock is a column of rows (`.wk-stage-far`, `StageDockOr`). Nothing existing changed meaning; places that never call `give` behave as before.

### WB-STORY-4 — One header in a place
Inside a place of the stage (`InFullFrame`) FlowPlayer drops its own ‹ (except back out of a detour inside the story) and crumbs that only repeat the place's name and the slide's title; in a story its walked share in the dock replaces the second count; RevisionRun gets `headless`, WorldRun `placed`; the episode's needs line is not shown in the world. The place's header already says where one is.

### WB-STORY-5 — No "finished" page in the world
FinishShow and the flights to it are gone from WorldLandscape: the missed answers are read at their tower (`readingAt`), a story's end offers its own questions and then closes to the map, the next thing is offered by the thing (the way card, her, the building). `WorldFinish.tsx`, the `WorldFlight` component and the `.cg-wm-fin*`/`.cg-wm-fly*` rules are now dead but were not deleted (not created by this package); `app-wm-presentation-check` asserts the new truth.

### WB-STORY-6 — Back from a place the camera stands where it stood
The way's glide to its next step now runs only for a map that opens or a step that changes on the map, never on the way back from a place (C.5.2); a story that ends at a laboratory opens the laboratory's panel without a flight (`MapView.open(kind, id, still)`). The consequences play where they happened; the way card offers the next step.

### WB-STORY-7 — The 3D map rests under a place
Its calm frames (walkers, gems, pulses) are not drawn while its canvas is invisible under a resting layer; it looks again every 250 ms (`seenCanvas`, `REST_LOOK_MS`). C.5.2 says it rests; in a software renderer the frames piled up into a 7–80 s stall before a leg, on a phone they cost battery.

### WB-STORY-8 — The ?wmdebug=1 readout reads the GL figures once per tick
Reading them (`getParameter`) makes the GPU finish its frame; per render it stalled every render of the map. Diagnostics only; the figures are at most 500 ms old, and they are not read at all while the readout is hidden (a check that hides it and only uses `__m3` waited seconds for the software GPU twice a second).

### WB-STORY-9 — A review is a defence, tower by tower
A review over more than one tower goes tower by tower in the map's order (`defenceOrder`: what is learnt first comes first, questions of no tower last): the camera glides to the tower, its questions are asked there, back on the map the colour comes back at that tower (the map's playback) before the next tower; a tap goes on, ‹ ends it.

### WB-STORY-10 — A path is played on its road
Starting a path the camera glides along its section first and the path grows out of its road (approach); when it ends one stands at its tower (`pathEnd`), the map shows it there.

### WB-STORY-11 — Tower buttons once on a phone
On a narrow screen the tower's buttons stand in the station sheet only (the floating ones are not drawn there), on a wide screen they float; on a narrow screen the way card's bar is its own row, so the way card and „Zakończ" no longer overlap. Same map look (C.7).

### WB-STORY-12 — The host of a place of the world
The world's places (run and detour) get `usePlaceHost()` with their size, the trail and `leave(result)`; `leave({ built })` makes the map play the building's new stage on the way back even before the stored stage catches up. RevisionRun keeps the calculator with the learner (`CalcKeeper`), so a tower's run has its strip.

### WB-STORY-13 — The story fixture is Polish on the outside, neutral inside
`scripts/fixtures/world-story.json`: four towers, Mia's story (her question is a number question with the calculator, W15), a ruin laboratory with a real bench task on the shipped kit "electronics"; English author words, `settings.language` "pl" so the app speaks Polish around them (the base language decides the UI's words in a world). Nothing of a real world.

### WB-STORY-14 — The prerequisite line uses the small text token
`.rg-prereq` is `var(--wk-text-xs)` (it was 0.85em of the 14 px hint ≈ 12 px, which -xs keeps); the walker card's button `var(--wk-text-lg)`, the bars `var(--wk-radius-pill)`, widths as `--w` set from a ref. Same look, tokens instead.

### WB-STORY-15 — What opens as a place closes waits for the history
A place closed by its owner takes its step out of the history a moment later (`chat/backStep.ts`); a panel or a map level opened in that moment lost its own step to it (the laboratory's panel closed again, the map went up a level and the camera to the whole island). `ui/stage` `afterStageBack(f)` runs `f` once that step back has come (popstate, at most 600 ms); the world opens the laboratory's panel where her story ended through it.

### WB-STORY-16 — She waits where her story left her; a tap always lands
When her story's place closes she stays at her last place (still led there) and the camera where it stood: the map's last flight box is forgotten whenever the story (or a glide) moves the camera, so a panel coming up no longer flies back to an old box. A tap during a leg first sends her and the camera to the next place, then ends both at once.

### WB-STORY-17 — The laboratory grows out of where its building lands
With the calm approach (L6) the camera flies to the building first; `MapView.approach` now returns where the building lands (the middle of the map's free part, where the flight fits its box), and the laboratory's place grows out of that point instead of fading in from nowhere.

### WB-STORY-18 — The consequences play where they happened, without a flight
The 3D map no longer flies to changed towers that are out of the picture when the playback starts (C.5.2: back from a place the camera stands where it stood; a tower's run happened at that tower, the towers of her story lit up on her way). „Pokaż zmiany" stands in the row of the map's menu: over the map's top left it lay under the menu's chip of the full screen.

### WB-STORY-19 — The dock's quiet rows share one line
`.wk-stage-dock` has two columns: how far fills the line and the story's sound stands at its end at its own width (a third quiet row goes below); everything else in the dock (the calculator, also through a slot with `display: contents`) spans both. With the calculator open on a phone two quiet lines took its last row of keys.

### WB-STORY-20 — She steps off her way to a laboratory's door
Her way runs through the story's towers only (the routes of the regions), so a scene at a laboratory left her on her way at the nearest point, sometimes far from the building now that laboratories stand by their needs. A leg now has its own ground (`legPath`): from where she stands, beside her way, then off it to the laboratory's door (`doorOf`, LAB.half + half a step from its middle, facing her way); the next leg starts there, so she never jumps.

### WB-STORY-21 — The map reads a laboratory as its bench writes it out
`useMapData` (the laboratory's towers) and the laboratories' stages (its tasks) read a worksheet with the world's kits (`worldKitSource`), as `WorkspaceShell` does: a worksheet that uses a kit of the world has its tasks only once written out, so its building would otherwise count none of them.

### WB-0-18 — Out of a laboratory the camera goes back to where it stood before going closer
MapView remembers the camera (its aim height included) when `approach` flies closer to a building; when the laboratory place closes, `retreat` flies back to exactly that camera once the bench has shrunk into its building (STEP_MS), and a panel coming up again does not move it; the simple map flies back to its last box. Why: the running app (Z6) left the camera at the building's doorstep after stepping out, against C.5.1 ("going out is the same way back") and C.5.2 ("the map stays where it is"); the drive's S8 now checks it.

### WB-0-19 — A laboratory's bench fills its place in the world
In the world's run place (`.cg-wm-runplace`) a laboratory whose worksheet has a bench lays the bench over the whole place: no page scroll, no padding, no gutter, no run zoom (worldmap.css), as a worksheet opened full screen already did. Why: the running app (Z6) showed the bench a screen high at 1280×800 (the place scrolled) and leaving a third of a phone empty below it, so the object lost the height F3 promises.

### WB-0-20 — A task whose every line is measured is done the moment all of it holds, without Check
When nothing of a task is a judgement (every line `live`; no question in the panel, no text to write, no code) and every line holds at once — a bonus too, so that nobody is cut short of it — the bench runs the same Check by itself (`doneWithoutCheck`, `allHoldNow` in sheetCheck.ts; the quiet path of `doCheck` in WorksheetBench.tsx): it records and counts exactly as a pressed Check would, writes nothing unless every part and every question is right, raises nothing, stops nothing, and the dot fills while the line offers the next task. Everything else waits for Check as §9.1 says. Why: stories 2.2 ("I did not press Check") and C.6 ("I build … I step out, and … a scaffold goes up") end tasks without Check, the order lets the story win, and §9.1 itself only leaves judgements to Check — a task without one has nothing to wait for.

### WB-0-21 — A panel opened where the camera stands still makes room for its building when a sheet comes up over it
At the end of her story the laboratory's panel opens without moving the camera (`open(kind, id, still)` in MapView.tsx); it now remembers the box of the story's last look at the building (140 around it), so the rule every panel follows — a sheet that comes up moves the camera until what the panel is about stands in the free part — holds here too. Why: the running app (Z6) showed the half sheet of a phone covering the ruin where she waits, and so, after stepping out (WB-0-18 brings the camera back to exactly that place), the building rising that C.6 ends with.

### WB-0-22 — The calculator left open by a question that is gone counts as closed until a field is served again
The learner's calculator stays open when the question it was opened for goes away (it goes with him, C.5), but a bench now asks whether it STANDS open — open, a field served, a place to draw it (`calcShown` in calcHub.ts) — before it folds its toolbox away, takes the 1–5 keys and drops its brief; where a field is served again it stands open as he left it. Why: the running app (Z6) showed the bench of C.6 opening with no toolbox and no brief, because her story's calculator was still "open" with nothing left to draw it.

### WB-0-23 — A contest and a class lesson on the stage keep one header
Inside a place of the stage (`InFullFrame`) the contest's desk and the member's play (`ContestHost.tsx`) and the lesson's presenter (`classSession/Presenter.tsx`) leave out their own Back and their own name; the presenter on the projector (browser full screen, without the stage's header) keeps both. Why: C.5 says there is one header, and the running app (Z6, W9) showed a second "Back" and the name twice under the stage's ‹ and name.

### WB-0-24 — A tool whose own condition refuses every place of the sample is "not tried", with the kit's own sentence, not a failure
In the import dialog's tries (`bench/kitTrials.ts` tryTools, `KitReviewSection.tsx`), a tool that has places of its kind on the sample but whose `when` says no at each of them is shown as "· Split: not tried — A piece of one word cannot be split." and is not counted among the failures. Why: in the running app (Z6, K10) every text kit showed "2 things did not work out" because Split needs a mark of more than one word and the trial's first mark is one word — the kit was fine.

### WB-GUIDES-7 — the worksheet bench is taught once in guide-workspaces 18, its keys once in the format
guide-workspaces 18 says how and why (objects, task keys, Check, the four help steps, alone, gates, requires, the four combinations of §9.3, W10, the workshop); the knowledge-base format (workspaces.s25Labs) only lists the keys with one line of meaning, and guide-layers 5a, guide-kits §12 and scene-module-format point there. Why: one place to keep true, and the format stays the exact syntax.

### WB-GUIDES-8 — the bench example of the guide is the worksheet the import check proved
The worksheet in guide-workspaces 18.11 is byte for byte the one of a scratch course that imports with exactly the two notes of 18.8 (boundNoGroup, boundNoBase) and nothing else; variants proved layUnknown (error), passTooMany, requiresUnknown, benchNoAlone (warnings) and that a goal-only or lay-only task is neither empty nor unreachable. Why: the guide must not teach what the checks would refuse.

### WB-GUIDES-9 — the §9.3 notes are described as the author meets them
layer.boundNoGroup / boundNoBase on a worksheet question are info in get_world_checks, but check_import lists them among its warnings; the guides say both, and that they never block. Why: an author reading "info" and seeing a warning would think the guide wrong.

### WB-GUIDES-10 — the format words about laboratories on the map follow RUIN's code, entering is left to STORY
course.head.s19WorldModel (the ruin in stages 0–10 by the finished share, the highest stage kept, rank 4 at stage 10 for the lowest region holding its needed towers) and s19MapHints (placed like a tower, never at a hub, regionLoose 0.2 per tower, labNoPlace, hubTwice, hubLab) were brought to the code in three languages; "weight" was left out because the map's stored stage counts every task as one (reported). The "needs"/"open" words of entering stay as they were. Why: the format and guide-world-map must say the same thing as the map.

### WB-GUIDES-11 — the map names what replaced the deleted bench files
In ARCHITECTURE.md the rows that named SceneBench.tsx and worksheet/run/LabBench.tsx now name motion/bench, worksheet/bench/ (each file in one phrase) and LabQuestionBench.tsx; benchContext.ts is described as read only. Why: the map must not point at files that are gone.

### WB-GUIDES-12 — going in is taught once, in guide-world-map §9.1, as the learner sees it
The one stage, the header and Back, the dock, the laboratory's approach and way out, the story's legs, the path on its road, the defence, contest and class, the help way to a tower and the world addresses stand in one new section §9.1 ("Wejście: jedna scena") under "how the app uses the data"; §11.2, §12, guide-good-world 1.8a, guide-workspaces 18 and the format (one sentence "GOING IN" in course.head.s19MapHints) point there. Why: the author writes nothing for it except one lever — a story step's place is the first tower or laboratory its "links" (or its slide's "about") name — and that lever must be found where the walk is described.

### WB-GUIDES-13 — "needs" and "open" of a laboratory are described as words of its panel, never as a lock
Since going in is always possible (STAGE L9), the guides and the format say that "needs" places and raises the laboratory and names what would help, and that "open" only decides whether the panel, the hint over the building and the region's description say "open" or "closed · N towers missing". Why: the old words ("towers needed to enter", "when it is open") would make an author hold back a laboratory that the learner can enter anyway.

## The screen of the laboratory (SCREEN-ORDER.md, 2026-12-24)

### WB-SCREEN-1 — the message line's one action: the way out wins outside Hand
In box, pick and tool the line's action is always the way out (Close / Put away), at the same place; a message's own action (Tasks after "Done.", Redo after an undo, Help after several Checks) is offered only in Hand. Why: §4 asks for the way out at one place; a "Done." arriving while a tool is held must not move it.

### WB-SCREEN-2 — the corners are fixed reservations, the top right one measured
Top left 72 px (task circle), bottom left 64 px (Undo/Run, reserved even before the first undo, so nothing jumps), bottom right 80 px (tool circle); the top right corner is the pane's own chip row (measurements, zoom, shelf, ×) as measured. Texts start beside them and route their link lines into the other margin when a lane would pass under a circle (`textLines` `blocked`).

### WB-SCREEN-3 — a laboratory in a world hides the stage's header row
`holdBare` sets `data-stage-bare`; the head is visually hidden but `wk-stage-name` stays for screen readers. The way out of the laboratory is the task panel's "Leave the laboratory" (and Esc/Back as before).

### WB-SCREEN-4 — tasks do not disturb each other by claims
Each task claims the groups that serve the targets its lines NAME (`targetsRead`: a worksheet's own targets stand under every task, so only named ones count) and the places of those targets. When a task is judged, the groups claimed only by other tasks are left out (registry and members, and a text's own `groups()`/`members()`); a link whose both ends lie in other tasks' places only is left out. `segments()` keeps every mark: a task that counts places must not lose a mark because another task's group holds it. Work that serves only done tasks is drawn pale.

### WB-SCREEN-5 — `fresh` and `alone` are done on a stored bench of their own
"Start on an empty bench" opens `~bench:<task>` (kept like any bench, its sign `sign|task`); only that task is judged there; "Back to the shared bench" returns to the untouched shared bench. Before, `fresh` emptied the shared bench once — with all open tasks at once that would destroy other tasks' work.

### WB-SCREEN-6 — done without Check for every task the bench judges fully
`doneWithoutCheck` no longer requires every line to be measured live: a text judged (segments, found) is done the moment it holds too. Questions, writing and code still wait for the learner; a task whose work holds and that has a question offers it ("Answer"). Changed expectation: `app-bench-tasks-check` §14.

### WB-SCREEN-7 — help chooses last touched > started > first open
`helpTask` is the task whose progress moved last (touched), else one with progress, else the first open one judged here. "Show on the bench" lays the task's objects, takes the fitting tool (connect for a `linked(` line, mark for a group line) and pulses the first place not yet right once.

### WB-SCREEN-8 — the calculator offers the union of the open tasks' keys
`unionCalcSettings` over every open task's calculator setting (and the worksheet's).

### WB-SCREEN-9 — an old text kit's bare option names find their tools
`optionName`: `remove`, `give`, … (TEXT_OPTIONS_DEFAULT) resolve to the last loaded tool of that id, as the kits read their own options. Before, a mark of an old text kit offered nothing and Delete removed nothing.

### WB-SCREEN-10 — judging reruns only when the world's sign changes
Claims are recomputed when the bench's sign changes; each task's judgement is cached by the sign of its own (excluded) world; the time of one round stands in `data-wsb-judge-ms` (measured: 0.3–2.5 ms on the screen fixture).

### WB-SCREEN-11 — defaults of the new screen are kit data
`bench-base` defaults gain `boxMax` 0.45 (0.2–0.8), `measuresShown` 3 (1–6) and `dropWhenDone` true; the mode word is hidden on a narrow line only in Hand.

### WB-SCREEN-12 — check results and lab questions in the line, the question in the panel
A worksheet's Check speaks one sentence in the message line (the old "said" rise is gone); a lab question alone (`LabQuestionBench`) shows its prompt in the task panel (opened at first when the prompt is long), its calm action is Check, then Next when done.

### WB-ABOVE-1 — Properties above the thing (2026-12-24, MAP-USE-ORDER §3)
The bench's Properties and group boxes hang above the chosen thing (`bench/ui/aboveBox.ts` `useFollowAbove` on the shared `ui/above.ts` `placeAbove`), follow it while scrolling and zooming, are not clamped up or down (they leave the view with their thing) and shift sideways only inside a text; opening glides the view once. A drag on the box moves the picture. Tools, shelf, measure and ask stay at the bottom.

### WB-ABOVE-2 — finger and mouse
Tap slop 10 px touch / 4 px mouse and pen, the same limit for drag start and tap, no time limit (a slow tap is a tap; no long-press range). A finger scrolling a text never chooses a word. The opening press never presses a button of the new box. Buttons ≥ 44 px with 8 px gaps. After a touch, imitated mouse events cause no hover (`data-bn-touch`).

### WB-ABOVE-3 — a finished laboratory is a free workshop
At stage 10 (`model/labStage.ts` `isWorkshop`) the laboratory opens as a workshop: nothing is judged or recorded, the task panel lists only the done tasks, Leave changes no stage. What the learner builds there is kept apart (`~bench|workshop`), never touching the worksheet's own bench.

### WB-SELECT-1 — one finger marks while a tool is in the hand (2026-12-25)
With a tool that takes words and an open text, one finger marks from the first word to the last in every direction, straight down too (`text/textGestures.ts` `classify` → `mark`; `.txo.is-marking` has `touch-action: none`). Two fingers scroll (a pinch zooms) and run out softly; one finger beside the words (margin, verse number) scrolls by hand; within 48 px of the upper or lower edge the text scrolls by itself and the end follows. Without a tool a finger scrolls as before. A window above the finger (`.txo-lens`) shows the word under it between its neighbours. The message line says how (`BenchObject.toolLine`, `textLab.view.markLine`). Grounds: Android/iOS selection (snapping to words, handle offset, line hysteresis, magnifier) and the highlight modes of PDF readers (one finger highlights, two scroll).

### WB-SELECT-2 — a point always means a word
`text/textHit.ts` works on the drawn word boxes: between lines the nearer line, between words the nearer word, beside a line its first or last word, above or below the text the first or last line. The moving end stays on its line up to 0.3 of a line height beyond the line's room and on its word up to 6 px (finger) / 2 px (mouse, pen) past its edges, never over a neighbour's box (a one-letter word stays reachable). A handle keeps the place where it was taken (the word's end follows, not the finger below it) and cannot pass the other end (a range keeps one word). A handle lifted by a tap is put down when the choice changes.

### WB-SELECT-3 — join and cut on the chosen piece
The chosen piece shows scissors on both sides of the word touched in it and a join sign towards a neighbour of its own group (same text, next word): 44 px targets above the gap, drawn as 28 px circles. Each is one step of undo; the part with the word touched stays chosen; a tap on another word of the piece moves the signs there. Keys S (cut before the cursor's word) and J (join with the neighbour after, else before). A piece stretched by its handle into a piece of its own group becomes one piece, also in kits without overlap (a new mark behaves as before). Kit data: tool `bench-text#join` (`when a.beside > 0`, `set a.join`), the mark record gives `beside`, marks offer `give, noteOn, split, join, remove`; all of it only where the kit allows `split`.

### WB-SELECT-4 — checked
`scripts/app-text-select-check.mjs`: real touches over the text fixture at 390×844 light and 360×740 dark, the mouse at 1280×800 (51 checks); `app-text-object-check` block 5b: geometry, stickiness, `beside`, join and cut.

### WB-TABLE-1 — several texts are sheets on a table (2026-12-26)
Each text of a text object is a sheet (`text/TextSheet.tsx`, pure rules in `text/textTable.ts`): a head that is always there, fold and unfold, less and more room (the text scrolls inside), a grip to lay it elsewhere (up to three columns, one on a phone). A tap on the grip shows arrows for the same moves; a bar shows where a dragged sheet would lie. "Fold all / Unfold all" above the table. Until something is moved, each further text goes under the shortest column. A single text stays as it was, without a sheet.

### WB-TABLE-2 — smooth zoom of the letters
Pinch, Ctrl + wheel, − and + scale the letters (0.72 to 2.6) around the point under the fingers or the mouse; the text wraps anew. Two fingers side by side still scroll. The old levels remain only for a kit's `show: zoom` step.

### WB-TABLE-3 — a view, never work
What is folded, how big, where it lies and the zoom are kept for the session under the bench's memory key (`TextObject.keepView`, sessionStorage), never in a snapshot, an answer or a grade. Links between neighbouring sheets are lines in the strips between the columns; with a column between them they stay numbers (how links look: WB-LINK-1).

### WB-TABLE-4 — the question panel
What rises over the bench stands in one centred column (at most 46rem), grows with its content up to 88 % of the bench, and its body is the only thing that scrolls. Checked: `app-text-table-check`, `app-screen-check` step r.

### WB-STRAY-1 — right place, group missing or wrong (2026-12-26)
A goal whose place is marked exactly (`found`), but in no group or in the group of something else, says so: "Right place, group missing" / "Right place, wrong group" (`LineResult.stray`, `benchVerdict.stray`). It stands under the goal in the task panel and in `GoalList`, and is the first sentence of a Check. It changes no verdict and no point. Pieces without a group come from `BenchObject.loose()` (the text object; not the author's own pieces that never had a group). It is read from the bench as it is now, not from the last Check: a mark without a group is not kept once it is let go, so waiting for a Check would leave the goal empty again. Only lines that ask for a group of a target speak (`made`, `found`, `nearly`, `missing`, `groupOf`, `ordered`), not `linked` or `places`. "Wrong group" is said only when the piece is not at home in that other group (words may belong to two), and never about a group of another task. Checked: `app-goal-verdict-check`, `app-text-object-check`.

### WB-DONE-1 — a finished task is celebrated, then comes what can be done now (2026-12-26)
Owner: "if a task is finished, there should be an animation that is showing, okay, you had done it … the possibility to see what are the tasks to do now". When a task is done, a panel rises (`worksheet/bench/DoneRise.tsx`): a green ✓ with the small firework of W10 (`ui/Burst.tsx`; none with reduced motion), "Well done", the task's name, and the tasks open now as rows that lead to them; tasks still locked are only counted. It replaces the silent jump to the next task. For questions it comes after "Next", so the verdict and its explanation are read first.

### WB-DONE-2 — everything is done
After the last task the same panel says so and has one button that goes on: back to the world if the laboratory was opened there, else to the result, else it closes. The free workshop stays open behind it. On the map a finished laboratory wears a green disc with ✓ (2D and 3D, `rgDraw.ts` `drawDoneBadge`), and its box says "Finished — a free workshop" with the same mark. Checked: `app-screen-check` step 10.

### WB-LINK-1 — a link stands beside the text and says what rests on what (2026-12-26)
Owner: "arrows between texts must not run across the text and must show clearly what rests on what". This replaces the lines of SCREEN §8, which left their word and ran through the gaps between the lines of text. Now a link has three parts, all with the same small number and in the same colour: the linked words are underlined with the number under them; the number stands again in the margin at the height of the words; the line runs from number to number only in the margin, or in the strip between the columns when it goes from sheet to sheet (on a phone the strip beside the one column). An **arrow** points at the place that carries; the number at the place that rests on it is round. Pure rules in `text/textLines.ts` (`layInside`, `layAcross`, `spread`): each line has a lane of its own, numbers at one height are pushed apart, where the bench's circles cover the beginning of a margin, the other one is taken or the numbers stand below the circle. While the words are folded away or scrolled out, the number stands at the edge of the sheet. More than twelve links, and sheets with a column between them, keep numbers in the text, in the same colours and shapes.

### WB-LINK-2 — which end carries
`TextRun.carrier`: between two texts the place in the text listed later in `"texts"` (what the rule layers already call the target), whichever was touched first, so the arrow cannot contradict a goal that takes both orders; in one text the place touched second, and joining the same two places the other way round turns the link. A kind with `"mutual": true`, or the `pairLink` of a structure, joins equals: two round numbers, no arrow. In words (`TextObject.words`, the panel of a chosen link): "“…” rests on “…”". No grade reads any of this.

### WB-LINK-3 — touching a link
A tap on the line, on a number in the margin or (without a marking tool) on a number under the words chooses the link; the chosen one is thicker and the others go back to 40 %. Nothing moves when links come: both margins (2 rem, on the phone 1.75 rem) and the room under each line of text are there from the start wherever the kit has link kinds. No new movement. Checked: `app-text-object-check` (geometry, carrier), `app-text-view-check`, `app-text-table-check` (390×844, 360×740, 844×390, 1280×800, 1900×950, light and dark).

### WB-TOOLS-1 — only the tools the open tasks need (2026-12-26, night order point 15)
A tool stands in the box while a task that is open here needs it (`bench/toolsNeeded.ts`): what a task needs is read from its goal lines (`worksheet/bench/taskTools.ts`: it marks, links, builds; not known → every tool stays), what a tool is for from its own steps, never from its name. What only looks, notes, asks or checks is always there; the tool in the hand, or one a step under way waits for, is never taken away; without an open task all are there. What was made stays. No movement: the tile is simply not in the box the next time it is opened.

### WB-TOOLS-2 — every tool says what it is for
One sentence on its tile (for groups, link kinds, layers and the stock once above them), and in the message line when a tool is taken without the box. A kit writes it as `"about"` beside `label`; else the app's sentence (`bench/toolAbout.ts`, words `bench.about`).

### WB-LEVEL-1 — three levels per task, the best stays (2026-12-26, night order point 16)
`cogita/workspace/taskLevels.ts`: done / without help / without help and without mistakes. Help is what was asked for (a hint, the place, a search word, the solution, step by step), not a method or a tower looked up, and not a step that had nothing to show. A mistake is a wrong Check (something is there and not right; what is still empty is none) or a wrong answer, never trying things out. A worksheet of questions goes on after a wrong answer: a try in which not one answer was right is "done", no more. The laboratory has the level of its weakest task; the ten stages of its house still count finished tasks.

### WB-LEVEL-2 — where it is kept
As lines `ws:l` (a counted try) and `ws:e` (what happened in a try) in the learner's place `worksheet:<id>`, sealed and united over devices like all others. A program of before passes over them. A task done before reads as what is known of it: never less than done, and never "without mistakes" when only the bench judged it, because a wrong Check left no line then.

### WB-AGAIN-1 — a task again
From the task panel, the sign of a finished task, or the free workshop: an empty bench stored apart (`~bench:~again`), with the right results of the tasks it builds on (`worksheet/bench/priorWork.ts`: the learner's own marks; a scene as it stood when the task opened, else the author's solution). It never begins on a bench where the task already holds; what could not be laid ready is named. The shared bench stays exactly as it was. A repeat counts when it begins 24 hours after the last counted try; before that it is practice, and says so. Checks: `app-lab-levels-check`, step 11 of `app-screen-check`.

### WB-CALC-23 — One field, one strip per question (2026-12-27, the owner)
Replaces, outside the workbench, the answer slot above the strip and "one strip per session" of WORKBENCH-ORDER §10.4 and §10.6: the calculator's keys write
into the question's own field at its caret, and a new question starts with an empty strip; a laboratory keeps one strip for all its tasks.
The bench still asks for its slot (`CalcFieldReg.slot`, `AskRow`). On the world's question screen the calculator stands in the arena's place
(documentation/world-map/ARENA.md §1). Why: tested on a phone, two fields with two "Check" and two keyboards stood on one screen, and the
calculation of the question before looked like a part of the new one.

### WB-CALC-24 — "mode" on a question that asks for a number (2026-12-27, the owner)
`"estimate"`, `"mental"` or `"calculator"`: a quiet word beside the field. Written `"calculator"` decides whether there is one; where it is not written, the
mode does (`calcOfQuestion`). The import check warns when the two say the opposite of each other.
