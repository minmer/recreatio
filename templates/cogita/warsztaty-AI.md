# The guide: workspaces — problems, actions, evidence and results

*Guide `guide-workspaces` for every AI agent that builds a problem-solving workspace in Recreatio/Cogita — a laboratory, an engineering mission, a historical investigation, a literary analysis, a proof, a design task. State: 26 December 2026 (a worksheet on one workbench: 18; help always, every task again for a higher level, only the tools the open tasks need: 18.5). Read `guide-good-world` first (what a good world is) and `guide-layers` (the layers and the knowledge model); the exact syntax of every key is in the `knowledge-base` format, section "Warsztaty" — this guide says what to build and why. A short importable example: `example-workspace`.*

> **In progress (26 December 2026).** The full explanation of how a good laboratory is built is still being written. This guide gives the valid syntax and a general description; it is not the finished method yet. What to do until then: `guide-good-world` 1.7a.

## 1. Three layers, three jobs

| Layer | Organizes | Its unit | The learner … |
|---|---|---|---|
| **World** (towers, groups, flows) | **knowledge** and its conceptual prerequisites | a tower — one thing to understand | learns and is reviewed |
| **Episode** (audio play, film, story) | **events** and narrative progression | a segment or a step of a story | listens, reads, decides as a character |
| **Workspace** (a worksheet with brief, resources, findings) | **problems, actions, evidence and results** | a task that turns inputs into a finding | investigates, measures, argues, produces a result |

Keep them apart. A workspace does **not** teach a tower from scratch — its **methods** point at the towers and library sources that teach what is needed, and the help after a mistake comes from the base as everywhere (`guide-layers` 1). An episode does not ask the learner to produce evidence; a world does not hand him a dataset to analyse. When a design mixes them, split it: the concepts go into towers, the story into an episode, the problem into a workspace — all three over the same towers and question groups.

A workspace is the doc kind `worksheet` (list `worksheets`; `workspaces` is accepted on import). **Every old worksheet already is a workspace** — without edges, findings or a deliverable. Nothing must be converted; add the new keys only where the problem needs them.

## 2. When a workspace — and when not

Build a workspace when the owner wants the learner to **solve one problem with material**: determine a quantity from measurements, identify a substance, date and interpret a document, argue an interpretation with quotations, design something that meets requirements. Typical signs: there is a role ("you are the lab analyst"), material to work with, intermediate results that later steps use, and a final product.

Do not build a workspace for:
- **learning a concept** — that is a tower with its self-study path (`guide-good-world`);
- **a sequence of unrelated exercises** — that is a plain worksheet (phases with tasks, no findings), or, when it is practice, a tower of its own (`guide-good-world` 1.15);
- **a story** — that is an episode (`guide-layers` 4, `guide-stories` part 12).

**Ask the owner first** (one short message, in his language): who the learner is (age, level, alone or in a class), what the problem is and what counts as solved, which material exists (documents, measurements, a library work, images — the files can come later), which towers the learner should already know, how far the problem reaches (12 tasks at most), and whether it will be printed. Promise no minutes: the learner may do three tasks today and the others next week.

## 3. The brief

The brief is what the learner rereads whenever he is lost. Write it as a commission, not as a lesson.

- `role` — who the learner is in this problem: *test engineer*, *lab analyst*, *archivist*, *critic*. One noun phrase.
- `objective` — one sentence, the result that must come out: *"Determine g from the drop test."*
- `context` — the situation in 2–5 sentences (markup). Concrete place, concrete reason.
- `constraints` — what the learner may and may not use or assume (*"Neglect air resistance."*, *"Only the charter and the later letter."*).
- `success` — how success is recognized, checkable: *"g within 2 % of 9.81 m/s²"*, *"a thesis supported by two marked lines"*.

Never put answers, values to be found or the method into the brief.

## 4. Resources

Resources are the material: documents, source passages, datasets, measurements, images, diagrams, reference values. What the app shows depends only on the keys present — `text` (markup with tables, ```` ```chart ````, `$…$`), `passage` (a place in a Library work: `{"work": "@lib/…", "locator": "…"}`), `table` (columns + rows), `values` (symbol, name, value, unit), `media`, `graphic`, `slides`. `kind` is only a display hint.

**Initially available or unlocked.** A resource with `needs` opens only when those tasks are done or those findings verified. Unlock material **by findings** when the material would spoil an earlier task or when getting it is part of the investigation:

- the full measurement table after the learner has read one value himself;
- the later letter after the charter has been dated;
- the second stanza after the thesis about the first has been stated.

Do not lock material only to force an order — that is what task `needs` are for. Everything a task `uses` must be open when the task should be open: a used resource that is still locked locks the task too.

Rules: one resource = one thing the learner can point at; give every resource a short `name` (it appears in "needs" lines and in print); never put the solution into a resource; JSON first — declare media and name library works by `@name`, the files and texts can follow.

## 5. Methods

A method explains **how** to investigate — titration, uniform acceleration, external and internal source criticism, close reading — in a few sentences, and links to where it is taught: `towers` and `groups` (the base towers and question groups), base `slides`, `flows`, and Library `sources` (`{work, locator}`). Tasks name the methods they use in `methods`; methods are always open.

- Keep the text short: what the method does, what it needs, its typical mistake. The full teaching lives in the tower.
- Link the towers the learner must know before the workspace. A workspace whose methods link no tower is a sign that the knowledge it needs is not in the world yet — build those towers first.

## 6. Tasks and the graph

The central mechanism is a **directed acyclic graph**: tasks consume resources and previous findings and produce new findings.

- `needs` — the tasks that must be done and the findings that must be verified first. Name **findings** rather than tasks when a task only needs a value: it states what really flows.
- `uses` — the resources the task works with.
- Tasks with no path between them are **independent** and may be done in any order — design for that. A good workspace has at least two independent starts (measure and look up; date and classify) and joins them later. A pure chain is a worksheet in disguise.
- A locked task stays visible with what is still missing and the open tasks to do first — so every `needs` must be something the learner can understand from task names and finding names.
- Size: one task = one action with one main question and the finding it produces; split a task that asks more than three questions. About 12 tasks at most; more only where it really makes sense, for example when the whole laboratory works through one single text.
- A task says exactly what is to be done, and exactly that is checked ("Build a blinker that blinks once a second"). After doing comes understanding: a question about what the learner saw or measured.
- `content` is the task in order: an explanation, the resource shown inline, the question (with `finding` when its answer submits one), `feedback` for right and wrong, a `conclusion` after the questions, a `flow` for a longer guided part, `slides`. The old `steps`/`final`/`formula` still work and are asked after the content.
- `complete: "correct"` only where a later task cannot work without the learner having understood this one (a classification the rest builds on); retries then count as assisted.
- `weight` — what the task counts in the assessment and in the stage of the laboratory's building on the map (default 1; 2–3 for the task that carries the problem; `guide-world-map` §12).

## 7. Findings: submitted versus verified

A finding is a persistent output of a task: a number with a unit, a fact, an observation, a classification, evidence, a conclusion. Each has exactly one producing `task` and usually the `question` whose answer submits it.

**Submitted ≠ verified.** What the learner typed stays in his notebook with its grade. What later tasks, `{{finding:id}}` in markup and the deliverable use is the **verified** value — once the producing task is done, the key: the finding's `value`, else the question's correct answer. A wrong burette reading never spoils the concentration task; a wrong date never misdates the interpretation. This is what makes independent work fair: an early mistake costs that task, not the whole problem.

- Write `{{finding:f-v}}` in the text of the task that uses it ("With V = {{finding:f-v}} …"); before verification it shows "…". A task that shows a finding must also list it in its `needs` — otherwise the task may open before the value exists.
- `verify: "own"` where several answers are right (a thesis, a free classification) or where the learner's own measurement should travel on — the own answer is used when it was graded right, else the key.
- A finding with a `value` and **no question** is given when its task is done: a measurement handed over by the lab assistant, the date printed on a document. Use it sparingly.
- **From a scene** (2026-12-20): when the question is a scene the learner builds in (`interactive` with `sceneTask`, `guide-kits`), `"take"` says what the finding carries on — `"take": "period(led1.i)"` a measured value, `"led1.i"` the value of a part, `"n1.content.text"` the words in a place. It is read after the same run the answer is judged by. With `verify: "own"` it is what the learner measured in his own build.
- Types: `number` (with `unit`), `text`, `choice`, `evidence` (a passage with lines, or a resource), `conclusion`. The question's form must fit: number → `number`; classification → `one`/`many`; evidence → `lines`/`label`/`span` on a passage; reconstruction → `order`/`text`/`date`.

## 8. The deliverable

The deliverable is the final solution: a report, a reconstruction, an interpretation, a design. It assembles the verified `findings` in the order you give, may ask graded questions (`content` — a final check the computer can grade), lets the learner write his own text (`write: true` — kept, not graded) and shows the `model` answer after he submits. `needs` defaults to the tasks of its findings.

Write the `model` as the deliverable a good learner would write — with the findings in it — not as a list of answers.

Where the learner should **build** the result himself — choose the evidence, order the argument — give `sections` (or `pick: true`) instead of a fixed `findings` list, and where several results are valid, `criteria` instead of one answer (15).

## 9. Assessment

The assessment is computed, never authored: per question the first and the best attempt — **independent** (right at the first try, without hints, help or the solution), **assisted** (right otherwise), **wrong**; per task independent / assisted / partly / wrong / open; the whole by task weight. So:

- grade only what the computer can grade (number + unit with `tolerance` and `sigFigs`; one/many; lines on a passage; order; date) — open writing belongs in `write`;
- give task `hints` and per-option `feedback`: a hint makes the answer assisted, not wrong — the learner keeps going;
- every question of the workspace is an ordinary question (`"scope": "worksheet"`, `"owner"` = the workspace); in a **group with a base member** the knowledge it shows counts for the group and its tower. A question that makes sense only here may stand without one — it then counts for this workspace only (18.8).

## 10. Four disciplines, one architecture

The app knows no subject. Physics calculations, chemical measurements, historical evidence and literary arguments differ only in the question forms, the resource keys, the finding types and the words. Short illustrative snippets — patterns, not courses:

**Physics — an engineering mission.** A measured value flows into a calculation; the table opens after the learner has read one value himself.

```json
{ "brief": { "role": "Test engineer", "objective": "Determine g from a drop test.", "success": ["g within 2 % of 9.81 m/s²"] },
  "resources": [ { "id": "r-data", "name": "Timing table", "kind": "dataset",
                   "table": { "columns": ["h [m]", "t [s]"], "rows": [[1, 0.45], [2, 0.64]] }, "needs": ["t-read"] } ],
  "findings": [ { "id": "f-t", "name": "Fall time (2 m)", "type": "measurement", "unit": "s", "task": "t-read", "question": "@fall/q/t" },
                { "id": "f-g", "name": "g", "type": "number", "task": "t-g", "question": "@fall/q/g" } ],
  "phases": [ { "id": "p1", "name": "Experiment", "tasks": [
    { "id": "t-read", "title": "Read the timing", "methods": ["m-kin"] },
    { "id": "t-g", "title": "Compute g", "needs": ["f-t"], "uses": ["r-data"],
      "content": [ { "text": "With t = {{finding:f-t}}:" }, { "question": "@fall/q/g", "finding": "f-g" },
                   { "text": "g is the same for every height.", "role": "conclusion" } ] } ] } ] }
```

**Chemistry — a laboratory.** Two independent starts (the burette and the litmus test) join in the report; the concentration counts double.

```json
{ "findings": [ { "id": "f-v", "name": "Volume used", "type": "quantity", "unit": "mL", "task": "t-vol", "question": "@lab/q/v" },
                { "id": "f-c", "name": "Concentration", "type": "quantity", "task": "t-conc", "question": "@lab/q/c" },
                { "id": "f-kind", "name": "Sample is", "type": "classification", "task": "t-litmus", "question": "@lab/q/kind" } ],
  "phases": [ { "id": "p1", "name": "Lab", "tasks": [
    { "id": "t-vol", "title": "Read the burette" },
    { "id": "t-litmus", "title": "Litmus test", "complete": "correct" },
    { "id": "t-conc", "title": "Concentration", "needs": ["finding:f-v"], "weight": 2, "hints": ["c = n / V"] } ] } ],
  "deliverable": { "title": "Lab report", "findings": ["f-c", "f-kind"], "write": true, "model": "c = 0.125 mol/L; the sample is acidic." } }
```

**History — an investigation of a source.** The charter is a Library passage; a later letter opens once the charter is dated; the conclusion needs both the date and the kind of source.

```json
{ "brief": { "role": "Archivist", "objective": "Date and classify the charter, then say what it shows." },
  "resources": [ { "id": "r-charter", "name": "Charter", "kind": "passage", "passage": { "work": "@lib/charter", "locator": "s. 3" } },
                 { "id": "r-letter", "name": "A later letter", "kind": "document", "text": "A letter of 1290 mentions the town.", "needs": ["f-date"] } ],
  "methods": [ { "id": "m-crit", "name": "Source criticism", "towers": ["@hist/t/sources"], "sources": [ { "work": "@lib/handbook", "locator": "ch. 2" } ] } ],
  "phases": [ { "id": "p1", "name": "Source work", "tasks": [
    { "id": "t-date", "title": "Date it", "uses": ["r-charter"], "methods": ["m-crit"] },
    { "id": "t-src", "title": "Classify it", "uses": ["r-charter"], "methods": ["m-crit"] },
    { "id": "t-claim", "title": "Conclude", "needs": ["f-date", "f-src"], "content": [ { "resource": "r-letter" }, { "question": "@hist/q/claim" } ] } ] } ] }
```

**Literature — an argued interpretation.** Evidence is marked lines of the poem; the thesis may be the learner's own when it was graded right; the deliverable is his own text next to a model.

```json
{ "resources": [ { "id": "r-poem", "name": "The poem", "kind": "passage", "passage": { "work": "@lib/poem", "locator": "1-8" } } ],
  "findings": [ { "id": "f-ev", "name": "Evidence", "type": "evidence", "task": "t-ev", "question": "@lit/q/lines" },
                { "id": "f-thesis", "name": "Thesis", "type": "thesis", "task": "t-thesis", "question": "@lit/q/thesis", "verify": "own" } ],
  "phases": [ { "id": "p1", "name": "Argument", "tasks": [
    { "id": "t-ev", "title": "Find the evidence", "uses": ["r-poem"] },
    { "id": "t-thesis", "title": "State the thesis", "needs": ["f-ev"] } ] } ],
  "deliverable": { "title": "Interpretation", "findings": ["f-ev", "f-thesis"], "write": true, "model": "The speaker doubts (lines 3–4) …" } }
```

Mathematics works the same way: a given configuration as a resource, lemmas as findings (`conclusion`, or `number` for computed values), the proof as the deliverable with `write: true` and a model proof.

## 11. Print and answer key

A workspace prints (A4, the browser's print to PDF): the brief, the resources (text, values, tables; a passage as work + locator, media and graphics by name; a locked resource is marked "open after …"), the methods, every task with its explanations, prompts, answer lines and a "needs" line, an empty notebook table of the findings and lines for the deliverable. The student sheet never shows a key value, feedback, conclusion, solution or model; the separate answer key has them all. So:

- every task should be solvable on paper with the printed material (a `flow` item is marked "in the app");
- give `space` where the learner calculates or writes;
- old worksheets print exactly as before.

## 12. Process

1. Ask the owner (2). Make sure the towers the methods need exist (`get_knowledge_setup`, `search_entries`); build missing ones first (`guide-good-world`).
2. Draft the graph on one line per task — *task: needs → produces* — and show it to the owner before writing JSON. Look for independent starts and for a finding nobody uses.
3. Write the base questions of each group first, then the workspace's bound variants (`"scope": "worksheet"`, `"owner"`, same `group`, same `about`).
4. Write the workspace JSON (`example-workspace` shows every key). JSON first: media declared, Library works by `@name`.
5. `check_import` (format `knowledge-base`) — zero errors; explain every warning. After the owner's import: `get_knowledge_setup` section `worksheets`, `get_world_checks` with code `workspace.` and `layer.`.

## 13. Checks

| Code | Weight | Means | Fix |
|---|---|---|---|
| `workspace.cycle` | must | tasks need each other in a circle | break the circle: one of them needs a finding the other does not produce |
| `workspace.unknownNeed` | must | `needs` names no task and no finding | fix the id (`task:` / `finding:` to disambiguate) |
| `workspace.unknownResource` | must | `uses` or a `resource` item names no resource | fix the id or add the resource |
| `workspace.unknownMethod` | must | `methods` names no method | fix the id or add the method |
| `workspace.unknownFinding` | must | a content item or the deliverable names no finding | fix the id or add the finding |
| `workspace.duplicateId` | must | the same id twice among tasks, findings, resources, methods | rename one |
| `workspace.reservedId` | must | an id starts with `~` or contains `\|` | rename it |
| `workspace.findingNoTask` | must | a finding without a producing `task` (or an unknown one) | name its task |
| `workspace.findingNoValue` | must | no question, no value and no item names it | add the question or a `value` |
| `workspace.findingElsewhere` | must | an item of one task claims a finding of another task | move the item or change the finding's `task` |
| `workspace.questionMissing` | must | a content question does not exist | fix the `@name` or write the question |
| `workspace.passageInvalid` | must | a Library passage (resource, method source, evidence value) has no `work`, or its `work` is an entry of this base that is not a work | name the Library work by `@name` |
| `workspace.deliverableEmpty` | should | a deliverable with no findings, no content items and no own text (`write`) | give it something to produce |
| `workspace.findingTake` | must | `take` names something the scene of the question does not have (or the question has no scene) | name a part that is in the scene or in its `solved`, and a value it has |
| `workspace.findingForm` | should | the question's form does not fit the finding's type | change the type or the question |
| `workspace.taskEmpty` | should | a task of a workspace with no content and no question | give it content or remove it |
| `workspace.resourceEmpty` | should | a resource that shows nothing (no text, table, values, passage, media, graphic or slides) | give it content or remove it |
| `workspace.unreachable` | must | a task or the deliverable can never open: it waits on a cycle, an empty task or a finding whose task does not exist | fix what it waits on |
| `workspace.fromUnknown` | must | `from` or `conflicts` names nothing in the workspace (and is no `@name` or passage) | fix the id |
| `workspace.fromCycle` | must | findings rest on each other in a circle through `from` | one of them must rest on something else |
| `workspace.criterionUnknown` | must | a criterion names a finding, item, question, card or section that does not exist | fix the id |
| `workspace.criterionInvalid` | must | a criterion the computer cannot assess: no condition, `range`/`grade` without `finding`, a `range` with from > to, `keywords` without a finding outside a deliverable with `write`, `assembled`/`before` without deliverable sections | fix the condition |
| `workspace.criteriaImpossible` | must | the pass rule can never be met (`minimum` above the number of criteria, or `score` with all weights 0) | lower it, or add criteria |
| `workspace.fromLater` | should | a finding rests on what the learner has only later (a finding, task or locked resource not before its producing task) | let the task `need` it, or move the finding |
| `workspace.fromMissing` | should | an interpretation or conclusion without `from` | name what it rests on |
| `workspace.statusUnknown` | should | `status` is not one of the five (or an alias) | use hypothesis, observation, fact, interpretation or conclusion |
| `workspace.restsOnHypotheses` | should | a conclusion rests only on hypotheses | add an observation, fact, resource or passage — or call it a hypothesis |
| `workspace.sectionInvalid` | should | a section no card fits into, `min` > `max`, an unknown `accepts` | widen `accepts` or the `pool` |
| `workspace.conflictOpen` | info | contradicting findings (`conflicts`) that no interpretation or conclusion names both of | fine on purpose; else let one weigh both in `from` |
| `workspace.findingUnused` | info | a finding no task or resource `needs` and the deliverable does not assemble | use it, or drop it |

The `layer.*` checks of worksheets apply too (`guide-layers` 9): bound questions need an `owner` (a worksheet's own question without a group, or in a group without a base member, is only a note — 18.8); a link of a resource, method or content item that points nowhere is `layer.linkGone`, a question bound to another owner `layer.otherOwner`, a resource medium without its file `layer.mediaNoFile` (info) and an unreadable one `layer.mediaUnreadable` (must).

## 14. Checklist

- [ ] The owner was asked; the problem, the learner and "solved" are clear.
- [ ] It is a problem (actions, evidence, result), not a concept (tower) or a story (episode).
- [ ] The brief has role, objective, context, constraints and checkable success criteria — no answers in it.
- [ ] Every task names what it `needs` and what it `uses`; at least two independent starts; no cycle.
- [ ] Locked resources open by findings only where the material would spoil or is part of the investigation.
- [ ] Methods link the towers and Library sources that teach them; those towers exist.
- [ ] Every finding has one producing task and a question (or a given `value`); later tasks use `{{finding:…}}` and never the raw input.
- [ ] Every question is graded by the computer and bound to the workspace — in a group with a base member wherever it should count for a tower (18.8).
- [ ] The deliverable assembles the findings, has a final check and a model.
- [ ] It is solvable on paper with the printed material; `space` where the learner writes.
- [ ] Where the discipline cares: findings carry `status`, `from` and (numbers) `uncertainty`; contradictions are `conflicts` and an interpretation or conclusion weighs them.
- [ ] Where several solutions are valid: `criteria` that the computer can check, with a pass rule; never a hidden single answer.
- [ ] Labs (17): the brief tells the situation once (rules not repeated per task); every task has an `orient`; every yes/no or choice finding has a `statement` (both framings); shared tables and tools come from one material library by `@sheet#id`; every picture has an `alt`.
- [ ] On the bench (17, 18): the object answers, not a key; every object of `bench` has a `name` and says what it shows (`label`, the labels of its texts or an `alt`); questions that build on one thing name one `bench`; every line of the goal has a `label` and says exactly what is checked; one action per task; `solved` is worth being compared with.
- [ ] Tools (18.1): the toolbox holds only what the tasks need, tools of a later task wait with `"from"`; each tool says in one sentence what it does and what it is for.
- [ ] No task `"alone"`, no minutes, about 12 tasks at most (18.5); every task has a question with a right answer or a goal (`laboratory.noCheck`).
- [ ] `check_import`: no error; `get_world_checks` after the import: no `workspace.*` or `layer.*` must finding.

## 15. Evidence, uncertainty and several valid solutions

All of this is optional and the same in every discipline — a workspace without these keys behaves exactly as before.

**Provenance.** A finding says what it rests on: `"from": ["f-period", "r-protocol", "@charter-1253", {"passage": {"work": "@chronicle", "locator": "f. 12r"}}]` — other findings, resources, tasks, methods, a source by `@name` or a Library passage. The learner sees the chain in the notebook ("rests on …"), two levels deep. Use it where the *why* matters: a calculated value rests on its measurements, an interpretation on its quotations, a date on its document.

**Epistemic status.** `"status": "hypothesis" | "observation" | "fact" | "interpretation" | "conclusion"` is the author's statement of what kind of knowledge the finding is — independent of submitted versus verified (7). Add `"confidence"` (`low`/`medium`/`high` or 0–1) and, for numbers, `"uncertainty"` (± in the unit). Mark contradictions explicitly with `"conflicts": ["f-other"]` — two chronicles disagreeing on a date, two readings of a line — and let an interpretation or conclusion weigh them (both in its `from`). The checks warn when an interpretation or conclusion has no `from`, when a conclusion rests only on hypotheses and (info) when no interpretation or conclusion weighs a contradiction.

**Several valid solutions.** Where more than one answer is right, do not hide one answer in the key: write `criteria` on the task or the deliverable. Each criterion holds one condition the computer can check, under `"when"` — `{"id": "k-1", "name": "Magnetite identified", "required": true, "when": {"assembled": {"ids": ["f-sample"], "min": 1, "section": "s-1"}}}`. Conditions (the value of `"when"`):

- `{"finding": "f-g", "range": [9.6, 10.0]}` — the learner's own value lies in a range (physics: any good measurement; with `"unit"`, 980 cm/s² counts);
- `{"finding": "f-why", "keywords": {"words": ["trade|market", "river"], "min": 1}}` — the own entry names enough of the key ideas (history, literature: several interpretations, each with its evidence);
- `{"item": "<item id>", "independent": true}` — a question of this part right at the first try;
- `{"assembled": {"ids": ["f-a", "f-b"], "min": 1, "section": "s-evidence"}}`, `{"before": ["f-claim", "f-evidence"]}` — what the assembled result contains and in which order;
- `{"any": [{…}, {…}]}` — either of two routes.

Give each criterion a `name`, optionally `weight`, `required` and feedback `met` / `unmet`; the part passes when all required ones hold and `minimum` criteria (or the share `score` of the weights) are met — without either, all. The learner sees the results after the part is done; the criteria print only in the answer key. They describe the solution space, they never replace the graded questions — the assessment (9) still counts the questions. Criteria written before 2026-12-14 with the condition keys directly on the criterion (no `"when"`) are still read the same; an export writes `"when"`.

**Assembling the deliverable.** `"sections": [{"id": "s-claim", "title": "Claim", "accepts": ["conclusion"], "min": 1, "max": 1}, {"id": "s-ev", "title": "Evidence", "accepts": ["observation", "evidence", "resource"], "min": 2}]` lets the learner place verified findings (never an unverified entry) and open resources into sections and order them; `"pick": true` is one list; `"pool"` limits the cards. The assembly is saved with his progress on every device; he hands in when every section has its `min`. Combine it with `assembled` / `before` criteria to grade the structure of the argument.

**Scale.** A three-task worksheet needs none of this. A large investigation might use statuses on the key findings, provenance on the calculated and interpreted ones, one `conflicts` pair, two sections and four criteria on the deliverable — test it in the editor's **Preview** tab before saving.

## 16. "Teach me how to solve this task" — a learning path per task

A learner stuck on a task (or before a locked one, or after a wrong answer) opens **"Teach me how to solve this task"**: a personal, minimal path through the knowledge world, and afterwards returns to the task exactly where he was — answers, resources, notebook and findings are untouched (the path is stored apart, never in the workspace's position). Nothing new to author for the common case; the path is derived:

- **What the task needs** — the task's `towers` and `groups`, the towers and groups of its `methods`, and its questions: their `group` (the *base* questions of that group say which towers via `about`) and their `about`. A *tower* here is an entry with base questions about it.
- **In which order** — before every needed tower its prerequisites (fields with `"prerequisite": "up"`), prerequisites first. A tower the learner has conquered stops the descent; needed towers always show (mastered ones marked, still open to revisit).
- **Refine** with `"teach"` on the task: `{"remove": ["@tower", "group:<name>"]}` leaves out, `"basics": false` drops prerequisites, `"depth": 1` keeps one level of them, `"off": true` (or `"teach": false`) hides the path. Setting `"teach"` (even `{}`) also turns on the checks below for this task.

Per tower the learner chooses **Check if I know this** (the arena with this one tower — mastered only from answers), **Teach me** (the shortest route: from the tower's flow — `"unit"` — only the steps of the needed groups, each with its `explain` slides and the help after `wrong`; without a flow its explanation slides; then one base question per needed group as a check — never a whole conquest) or **Skip**. Three states stay apart: **mastered** (from answers, the map's rule), **learned** (route gone through — not mastery) and **skipped**.

**Teach the method, never the answer.** The route never shows the task's own (bound) questions, feedback, conclusions, model, solution or values. Base questions in the task's group *with the same answer* and slides containing `{{finding:…}}` are kept out automatically and reported as `workspace.teachGivesAnswer`. So:

- give the base questions of a group the task uses **other numbers / other cases** than the task (physics: another mass; chemistry: another indicator; history: another charter; literature: another poem);
- give each tower a short flow with `"unit": "@tower"` and explanation slides (`explain` on its questions), so that "Teach me" has something to go through;
- keep the task's facts out of the world's slides.

| code | weight | what | fix |
|---|---|---|---|
| `workspace.teachTowerUnknown` | should | `teach.remove` names no tower of this world | name a tower or `group:<name>` |
| `workspace.teachGroupUnknown` | should | a group the task relies on has no base question | add one, or remove the group |
| `workspace.teachGivesAnswer` | should | steps kept out because they would give the answer away | other values in the base question / no `{{finding:…}}` in the slide |
| `workspace.teachNothing` | info | a tower of the path has nothing to go through, or nothing is derived | a flow, explanation slides or base questions about it |
| `workspace.teachCycle` | info | the prerequisites of the path go in a circle | remove one prerequisite |

Look at the path in the editor (task → "Learning path": derived towers and groups, what to leave out, a preview with the steps per tower) and in the **Preview** tab.

## 17. Labs: introduction, task map, statements, shared materials, images

All optional and domain-independent; a workspace without these keys looks and behaves as before. Exact syntax: `get_import_format workspaces` (section LABS).

**Introduction.** A workspace with a `brief` opens once with the whole brief on one page — role, context, objective, success criteria, constraints — and then shows the task map. Write the context as a short narrative: the situation, who needs the result and why, what counts as done. An optional cover: `"brief": {"image": "@media or @graphic", "alt": "what it shows", "caption": "…"}`. Put the working rules (mode, timing, what is graded) once in the brief, not in every task.

**Task map and orientation.** The map is drawn from `needs` as soon as tasks build on each other (the learner can switch to a list). Give every task a short orientation instead of a repeated generic text:

```json
{ "orient": { "known": "The sample is heavy and partly magnetic.", "discover": "Whether the magnet changes the substance.", "why": "A quick test must not be over-read." } }
```

`known` is completed automatically with the verified findings the task needs (shown as their statements); `discover` defaults to the names of the task's findings. Leave out what you have nothing to say about — no empty boxes are drawn.

**Findings as statements.** The notebook records *conclusions*, not raw answers. Give every finding a self-contained sentence: `"statement": "The 50 g sample contains about {{value}} of iron."` — `{{value}}` is the checked value with its unit, `{{finding:f-id}}` another finding, `{{material:id}}` a link to a material. For yes/no and choice questions write both framings:

```json
{
"statementIfRight": "Magnetic separation only separates grains that already exist; it does not change the substance.",
"statementIfWrong": "Correction: magnetic separation only separates existing grains — it does not change the substance."
}
```

After a wrong answer the notebook always holds the *correct*, appropriately qualified conclusion (say what the mistake was and how sure the conclusion is); the learner's own answer is kept apart for assessment and shown small only where it differs. After answering, the task shows the card "Added to your notebook" with exactly that sentence.

**Shared materials.** Data, tables, safety cards and reference tools used by many workspaces of one world live in one worksheet with `resources` and no tasks (a material library). Another worksheet uses one by `"@<sheet lasting name>#<resource id>"` — in a task's `uses`, as a content item `{"resource": "@…#r-…"}`, or in text as `{{material:@…#r-…}}`. Shared materials are read-only, open from the start and resolved when the workspace opens (one hop: a library never pulls from a third sheet). Inside one workspace, `{{material:r-id}}` links its own resources from any text. Every text the learner sees — the brief with its constraints and success lists, orientation, methods, hints, content, feedback, statements, the result — shows such a link as a small chip with the material's title that opens it in place; a reference that cannot be resolved shows nothing (never braces) and is reported by `check_import`.

**Materials at a question.** A question card shows the task's `uses` as a row of material chips, so the learner opens a table or a safety card without scrolling back. To narrow it for one question, give the content item its own `uses` (ids already in the task's `uses`): `{"question": "@q/ph", "finding": "f-ph", "uses": ["r-data"]}`.

**A laboratory where things are built (2026-12-20).** A task may be a scene in which the learner builds and tries — a circuit, a titration, a map of concepts with empty places. The scene is a question (`"form": "interactive"`, `"sceneTask": {"kind": "build"}`), its parts and their behaviour come from kits (`guide-kits`, with a complete example course `example-scenes`: a blinker with two transistors in six tasks). How to cut such a lab into tasks:

- One task, one new idea: the LED needs a resistor · a transistor switches · a capacitor makes time · put it together · choose the pace · make it uneven.
- From filled to free: first half the circuit stands and is locked, later the learner starts from an empty table. The box holds what the task needs and a few tempting wrong values.
- Let it go wrong: a part may burn, the state says why, "replace" makes it new. The goal forbids damage (`!happened(any(things, damaged))`), trying does not.
- The goal is a condition over the computed state and time, never one solution; `solved` proves it can be reached.
- The finding takes the measured value (`take`), the report compares the values of the tasks.
- Show the same scene first in a story (steps with `do`), then let it be built here.

**One workbench for the whole worksheet.** A lab is recognised by who answers: the object, not a key (`guide-kits` §1). A task whose only wording is "the right answer is X" belongs in a tower. In every subject the lab looks the same — the object, its tools in one box, the task circle with every task and its goal as a checklist, materials, methods and the notebook in the task panel (18 says how it works and which keys it reads):

- **Name the bench** where questions build on one thing: their scenes carry the same `"world": {"bench": "blinker"}` and the same ids for what is fixed — then they are ONE object on the bench, and what the learner built or coloured goes on from task to task; a task is a new goal on it, not a new screen. `{"id": "t-4", "title": "…", "fresh": true, …}` is worked on a bench of its own that begins as the author wrote it — for the task that hands over a new, half-built table; the shared bench stays as it was.
- **The goal is a list with labels** (`guide-kits` §6): "the diode lights", "nothing burns". The learner sees each line tick off while working; a task the bench judges fully is done by itself, "Check" judges a fresh run.
- **One action per task, few parts, large places** — it is done with a thumb (`guide-kits` §12).
- **A text is an object too**: colour, link, build a tower, read off what was left out — `guide-kits` §11. One text state, five phases: observe, link, build, take the finding, write.
- **After the deliverable** the app shows the learner's own bench beside the author's `solved`, as **one possible solution**, and asks: what came about, why this way, what does the comparison show? Then the workshop („Pracownia”) opens as a place of its own: the last lab task's scene with the kit's whole box, nothing locked, no goal, nothing graded, kept apart from the worksheet's bench; ‹ leads back. So write `solved` with care even where many ways are right, and put the question for the comparison into the `text` of the deliverable ("What does it say about v. 21?").
- What the learner built goes with their progress, sealed like it: begun on the phone, taken up on the computer. The younger state counts.
- **`"compare": true`** on the worksheet: in the debrief learners may let their bench be shown to the others — without a name, and only if they press the button. The author sees these states in *To do* of the base and ticks at most twelve; those stand as small pictures in everybody's debrief, each can be laid beside one's own. Use it where several ways are right (a tower, a circuit with a free choice), not where one answer is expected. Learners who write into their notes on the bench show those too — say so in the task.

**Methods versus towers.** The methods tab explains additional disciplinary knowledge — a technique, an instrument, a model, a rule — with `"kind"` (its icon) and illustrations `"images": [{"image": "@graphic", "alt": "…", "caption": "…"}]`. The towers a method links stay the separate, contextual learning path ("Teach me how to solve this task", section 16); do not copy tower content into a method.

**Images.** `image` + `alt` (+ `caption`) on the brief, on a task, on a text content item (its `text` may then be empty: a slide that is only a picture) and `images` on a method. Use media or graphics of the base by `@name`; declare media in `media` (the file comes later — `layer.mediaNoFile` is only info). Every picture gets an `alt` that says what it shows.

| code | weight | what | fix |
|---|---|---|---|
| `workspace.findingNoStatement` | should | a yes/no or choice finding without `statement` / `statementIfRight` | write the sentence (both framings for yes/no) |
| `workspace.statementPlaceholder` | must | a statement or any other text uses an unknown `{{…}}` | in statements `{{value}}`, `{{finding:<id>}}` or `{{material:<id>}}`; elsewhere `{{finding:<id>}}` or `{{material:<id>}}` |
| `workspace.materialUnknown` | must | `{{material:…}}`, `"@sheet#id"` or a question's `uses` names a material that does not exist | fix the id, or add the resource to the library sheet |
| `workspace.imageNoAlt` | should | a picture without `alt` | describe what it shows |

**What a pass over real labs showed** (eight imported laboratories of one world): every task carried the same generic text and hint; every brief ended with the same paragraph about the working mode; the deliverables were identical; yes/no findings landed in the notebook as raw answers ("No, it separates …"); every lab repeated its own sources list and mentioned the same reference tools; there were no pictures and the methods were text only. The remedy is the list above: one brief with the rules, `orient` per task, `statement`s, one material library with `@sheet#id`, method kinds and illustrations.

**Migrating an existing workspace.** Nothing breaks: old sheets show no introduction (without `brief`), no map (without dependencies) and the old "name: value" lines. To upgrade: (1) move the repeated rules into the brief and add a cover; (2) replace the shared task text with `orient` per task; (3) add `statement`s — `check_import` lists every yes/no or choice finding still without one; (4) move repeated tables and tools into a material library sheet and refer to them by `@sheet#id`; (5) add `kind` and illustrations to methods. Re-import the whole world as usual (one save, stable ids): learner progress stays.

## 18. The worksheet on one bench (2026-12-23)

A worksheet stands on **one workbench for the whole worksheet** when it writes `bench`, when a task has `goal`, `check` or `lay`, or when one of its questions is answered with the hands (a scene that is built, connected or has a goal to watch; a code question). Its tasks are laid on that bench and the sections become places on it: the task circle in the top left corner opens the **task panel** — List (the brief on top, every task with its state), Tree (the tasks by `needs`) and Materials (resources, methods, the notebook and the deliverable). The panel is open at the first opening (with what is recommended before); a direct link `arkusze/<id>/zadania/<task>` opens it with that task unfolded. A worksheet with none of this keeps the tabs. The frame on a phone and the kits: `guide-kits` 12–15. In a world the learner enters the laboratory from its building on the map, and the bench fills the whole place (`guide-world-map` §9.1).

### 18.1 The objects

- **`bench.objects`** — what the worksheet lays out itself: `{"name": "text", "sort": "text", "label": "…", "drawing": {…}}`. `name` is what tasks write in `lay`; `sort` is `scene`, `text`, `program` or `python` (left out: a drawing with `world.texts` is a text, any other a scene); `label` is the header; the object is made of its `drawing` (an object or its JSON text) or its `program`.
- After them come **the benches of its lab questions**: questions whose scenes name the same `"world": {"bench": "<name>"}` (and the same texts), or have the very same parts, share ONE object — what is built for one goes on in the next; on a shared object every tool of the kits is there (one question's `offer` and `steps` are dropped). Then one object per **code question** (Python on the bench).
- **The header names an object**: its `label`, else the labels of its texts joined by " · ", else the drawing's `alt`, else the title of the first task that lays it out. So give every text a `label` or the drawing an `alt`.
- `bench.kits` (names; left out: the kits of the world that have a toolbox), `bench.toolbox` (a toolbox by name, or one written here as in `guide-kits` 13.3) and `bench.defaults` (`guide-kits` 13.1, e.g. `{"offerHelpAfter": 2}`) are the worksheet's layer: nearest wins — world, laboratory, worksheet, task; a task never changes the toolbox.
- **Only the tools the open tasks need.** Never take over a whole standard toolbox: write the bench a toolbox that extends one and takes away what no task uses (`{"extend": "bench-text", "categories": [{"id": "connect", "remove": true}]}`), and let a category or group that only a later task needs wait for it (`"from": "<task id>"`). Each tool says in one sentence what it does and what it is for.
- **A method used twice**: `"use": "@demo/deeds"` with `"params"` fills a `lab` kit (`guide-kits` 13.7 and 15). The worksheet is stored as written and written out on opening — the lab's tasks, bench, kits and targets with this material.

### 18.2 Tasks on the bench

Every key only where it is needed; an old task writes none of them.

| Key | Value | What it does |
|---|---|---|
| `lay` | `["text"]` | the objects of `bench.objects` this task lays out, the first shown first; left out: the objects of its questions answered with the hands |
| `goal` | `[{"when": "…", "label": "…"}]` or a text joined by `&&` | the goal lines over the bench (`guide-kits` 6, 13.5) |
| `check` | `{"use": "every-place", "params": {"of": "deeds"}}` or a list | constraints by name (`guide-kits` 13.5, 14) |
| `targets` | `{"deeds": {…}}` | the places goal lines and checks speak of; the worksheet's own `targets` stand under the task's |
| `write` | `true` | the learner writes an observation, a reason or a result into the notebook |
| `kind` | `"work"`, `"questions"`, `"write"`, `"mixed"` | what the task panel says the learner does; left out, it follows from the task: goal lines, `check`, `lay` or a question answered with the hands are work, other questions a questionnaire, `write` writing, several of them mixed |
| `fresh` | `true` | the task is done on a bench of its own ("Start on an empty bench"): its objects start as written, the shared bench stays untouched ("Back to the shared bench") |
| `alone` | `true` | still read, not built any more (18.5) |
| `pass` | `2` | a gate (18.6) |
| `help` | `{"find": "a word"}` | the word the help step *find* opens with (18.4) |
| `calculator` | as on a question | the calculator of this task (`guide-kits` 13.8) |

- **All open tasks at once** (2026-12-24): there is no present task. After every change every open task is judged; what serves another task's targets (its groups, links between its places) is left out when a task is judged, so a line "exactly two groups" still holds while a third group stands there for another task. Work of tasks already done is drawn pale. Only `fresh` tasks (and old `alone` ones) are worked on a bench of their own and judged only there; the shared bench is never emptied.
- **A task with only a goal is never empty**: goal lines, `check`, `lay` or `write` are work on the bench. It needs no `content`, `workspace.taskEmpty` does not count it, and it is never a dead end for the tasks that need it.
- `needs` stays the tree of the tasks: a locked task is visible and says what is missing; several open tasks can be worked in any order, even in turns.

### 18.3 Check

Unfolded in the panel, a task says what it is about, what must be fulfilled, what already is, what comes before and after, and offers **Show on the bench**, **Check**, **Answer the question** or **Start on an empty bench** where they apply; Help is the action of the message line. **Check** judges the whole bench — every object, the calculator's lines, what a scene measures, what a program judged of its own run — and grades every question of the task answered with the hands, with the world's constraints. A right one counts for its group and its tower like any answer (once per changed bench). When every part is fulfilled the task is done, and done stays done — also when the learner builds on and something from before no longer holds. A task the bench can judge fully (goal lines and constraints — measured or a text judged; no question to answer, nothing to write, no code) is done the moment all of it holds, without Check; one action can finish several tasks, and a task it opens that already holds is done too — in a world the building then rises when the learner steps out. When a task's work holds and it still has a question, the question is offered. Mistakes are never commented on unasked; Check says one sentence: the next thing that is not yet.

- A task without goal lines and without questions answered with the hands: "Answer the question" opens what it has — its other questions (they rise in the box one at a time, the object visible above), the writing, or its text.
- **A Python question** (`"form": "code"`) opens on the bench as an object; its cases are the goal lines. When Python cannot start, the bench says so ("Could not start Python.") and nothing is counted — the learner checks again later.

### 18.4 Help in four steps

The steps and their order are a default of `bench-base` (`"help": ["place", "find", "hint", "show"]`). The learner decides about each; the first is offered quietly after `offerHelpAfter` (3) Checks without progress, never pushed. A step with nothing to offer is left out.

1. **place** — the object moves to where the first line that is not right points;
2. **find** — Find opens with the task's word, `"help": {"find": "baker"}` (only when a kit has a Find tool and the task writes the word);
3. **hint** — the task's `hints`, its methods, "Teach me how to solve this task" (16); **inside a world** (the laboratory opened from the map) also the way to the tower of its questions' `about` — the tower opens, and ‹ brings the learner back to the bench as it was;
4. **show** — the solution laid on the bench (the scene's `solved`, the task's `solution`), recorded as not independent.

### 18.5 Help always, and every task again for a higher level (2026-12-26)

Help is there in every task; a laboratory torments nobody. Whoever wants to show more does a task **again on an empty bench** — if it builds on earlier tasks, their right results lie there ready. Three levels per task: **done — without help — without help and without mistakes**. A mistake is a wrong Check, not trying things out. A repeat counts for a higher level after 24 hours, practising is always possible, and the best result stays. The laboratory has the level of its weakest task. **You write nothing for this**: there is no key.

`"alone": true` is still read, not built any more: such a task has the same help as every task and only its own empty bench (as with `fresh`). Take the key away when you touch an old laboratory; keep the task and its `id`, progress hangs on it. The old demand for such a task (`workspace.benchNoAlone`) is gone.

### 18.6 A gate of existing questions

"Before we go on, show that you know this": the task names questions **that already exist** — base questions of towers and groups — in its `content` and says how many must be right, `"pass": 1` (left out: all). The best answer of each counts, also with help; more than it asks means all of them (`workspace.passTooMany`). Nothing is written twice, a wrong answer brings the help it has everywhere, and the answers count for their groups and towers.

### 18.7 Recommended before

`"requires": ["@demo/ark/verbs"]` on the worksheet names worksheets to do first. It is **only a recommendation**: at the first opening they rise with the brief, each with a link — inside a world it enters that laboratory, elsewhere it opens that worksheet — and the learner may go on anyway; nothing is locked.

### 18.8 Questions: linked with what, asked where

What a laboratory asks is usually knowledge the world needs anyway. For every question without a group decide in this order: **bind it** — a tower already teaches it, so it goes into a group with that tower's base question; **build the tower** first, when the knowledge is missing but belongs to the world; **laboratory only**, when it opens a topic the world does not teach.

Two independent choices combine freely — **linked** with nothing, a group or a tower, and **asked** only in this laboratory or also outside — and every combination imports:

| Example | Linked | Asked | Write it as | The import says |
|---|---|---|---|---|
| "How many places of the baker did you mark?" | nothing | only here | `"scope": "worksheet"`, `"owner"`, no `group` | the note `layer.boundNoGroup`: a right answer counts for this laboratory only |
| "What does the baker do first?" | a group | only here | `"scope": "worksheet"`, `"owner"`, `"group"` and the `about` of its base question | nothing — it counts for the group and its tower; a group without a base question gives the note `layer.boundNoBase` (counts here only) |
| "Mark every place where the baker acts." (answered with the hands) | a group | here and in reviews | a base question (no `scope`) with `"group"` and `"about"`, named in a task's `content` | nothing; in a review it opens as the bench with this one task (18.9) |
| "Which word says what the dog does?" | a tower | everywhere | a base question with `"about"`, named in a task's `content` (a gate, 18.6) | nothing |

- The two notes have the weight info in `get_world_checks`; `check_import` lists them among its warnings, and they never block. For stories and classes the same codes stay must (`guide-layers` 5a).
- A right answer in the laboratory counts for its group and its tower, also when the question is never asked outside; without a link, for the laboratory only.
- A group of one question changes nothing (a warning): a group that holds only the laboratory's questions needs two of them.

### 18.9 A lab question anywhere is the bench

A question answered with the hands **is the bench** wherever it is asked: in a review, a story, a contest or a class it opens at once, full screen on the same stage, with this one task — no card with a button in between (`cogita/LabQuestionBench.tsx`). Check (the action of the message line) gives its one answer, graded with the world's constraints, in one sentence of the message line; the question itself stands in the task panel; help is the place of the first line not right and the question's hints. Only **inside a module of a page** (a presentation, slides, a widget) and where an answer is shown again it stands in its place — live when there is room, else a calm picture with Enter. A scene to set without such a task stays a card.

### 18.10 After the result

After the deliverable the learner's bench lies beside `solved` with three questions, and the others' benches where `"compare": true` (17). The **workshop** („Pracownia”) is a place of its own: the last lab task's scene with the kit's whole box, nothing locked, no goal, nothing graded, kept apart from the worksheet's bench; ‹ leads back.

### 18.11 Example and checks

The worksheet behind the examples above — one text on the bench with only the tools it needs (Find and Group; Note waits for the task `why`), a gate, a task with goal lines and questions, a task to write. The questions it names are ordinary entries (18.8); the import of the whole course gives exactly the two notes of 18.8 and nothing else.

```json
{"ref": "@demo/ark/bakery", "name": "The bakery", "requires": ["@demo/ark/verbs"],
 "bench": {"toolbox": {"extend": "bench-text", "categories": [{"id": "connect", "remove": true}, {"id": "beside", "remove": true}, {"id": "note", "from": "why"}]},
  "objects": [{"name": "text", "sort": "text", "drawing": {"size": [360, 360], "alt": "Two lines about a bakery", "elements": [{"type": "world"}],
   "world": {"texts": [{"id": "p", "loc": "1-2", "label": "The bakery", "verses": [
    {"loc": "1", "text": "At five the baker lights the oven."},
    {"loc": "2", "text": "Then she carries the bread to the shop while the cat watches."}]}]}}}]},
 "targets": {"deeds": {"label": "What the baker does", "places": [
   {"id": "oven", "text": "p", "loc": "1", "words": [4, 7]},
   {"id": "bread", "text": "p", "loc": "2", "words": [2, 8]}],
   "not": [{"id": "cat", "text": "p", "loc": "2", "words": [9, 12], "why": "The cat only watches."}]}},
 "phases": [{"id": "p1", "name": "The bakery", "purpose": "core", "tasks": [
  {"id": "gate", "title": "Before we start", "pass": 1, "content": [{"question": "@demo/q/verb"}, {"question": "@demo/q/verb-2"}]},
  {"id": "mark", "title": "Mark what the baker does", "needs": ["gate"], "lay": ["text"],
   "goal": [{"when": "len(segments(p, '1-2')) >= 2", "label": "Two places are marked"}],
   "check": {"use": "every-place", "params": {"of": "deeds"}}, "help": {"find": "baker"},
   "content": [{"question": "@demo/q/first"}, {"question": "@demo/q/marked"}, {"question": "@demo/q/shop"}, {"question": "@demo/q/watch"}]},
  {"id": "why", "title": "Say why", "needs": ["mark"], "write": true, "text": "Write one sentence: why is the cat not marked?"}]}]}
```

| code | weight | what | fix |
|---|---|---|---|
| `workspace.layUnknown` | must | a task lays out a name that `bench.objects` does not have (checked when the worksheet writes `bench`) | use the `name` of an object |
| `laboratory.noCheck` (old name `fortress.noCheck`) | should | a task has neither a question with a right answer nor a goal, so the computer cannot check it; or the laboratory has no tasks | add a question or a goal |
| `workspace.passTooMany` | should | `pass` asks for more right answers than the task has questions | lower it, or add questions |
| `workspace.requiresUnknown` | should | `requires` names a worksheet the base does not have | its lasting name or id |
| `layer.boundNoGroup` / `layer.boundNoBase` | info (for a question of a worksheet) | a laboratory question without a group, or in a group without a base question: it counts here only | fine on purpose (18.8); else a `group` with a base question |
