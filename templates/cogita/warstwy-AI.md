# The guide: layers — base, stories, laboratories, lessons

*Guide `guide-layers` for every AI agent that adds stories (`episodes`: audio plays, films, slides) or laboratories (`worksheets`) to a knowledge world in Recreatio/Cogita, or migrates an existing world to layers. State: 26 December 2026: a lesson is a story played with a teacher (6); class sessions (`classSessions`) and teaching paths are still read, not built any more. Read `guide-good-world` first (what a good world is); the exact syntax of every key is in the `knowledge-base` format, section "Warstwy" — this guide says what to build and why. A complete importable example: `example-layers`. Since 13 December 2026 an episode can also be played through a flow (4a; writing such a story: `guide-stories` part 12, example `example-story`), and a worksheet can be a problem-solving workspace (5; designing one: `guide-workspaces`, example `example-workspace`).*

> **In progress (26 December 2026).** The full explanation of how good stories and good laboratories are built is still being written. This guide gives the valid syntax and a general description; it is not the finished method yet. What to do until then: `guide-good-world` 1.7a.

## 1. One core, several ways through it

A world has four structures: **towers**, **paths**, **laboratories** and **stories** (`guide-good-world` 1.2b). A lesson is no fifth one: it is a story played with a teacher.

The **shared core** are the **towers** (topics, kind "Temat nauki" or the world's own) and the **question groups** inside them (`"group"` on questions, `knowledge-base` section "Grupy wariantów"). Layers are different ways through the same core. All layers point at the same towers and the same groups, and **all of them feed one knowledge state**.

| Layer | What it is | In the course JSON | Who leads |
|---|---|---|---|
| **Base** | the towers, where knowledge is tested and repeated, and the paths between them — the reference work: explanations in small portions, questions on the way, help after every mistake | `entities`, `flows`, … (unchanged) | the learner |
| **Narrative** | stories in any form — told, heard, watched, played — that run through **several towers**; each states what it needs and what it introduces | `episodes` (+ `media`) | the story; afterwards the learner chooses how to check |
| **Worksheets / workspaces** | printable task sheets ("Misja ISS"); the print is the primary form, the app version is a second view of the same source. Since 13 December 2026 a worksheet can be a **workspace**: a problem with a brief, resources, methods, tasks with prerequisites, verified findings and a deliverable (5) | `worksheets` | the sheet; the learner solves step by step — in a workspace, independent tasks in any order |

**A lesson** belongs to the narrative layer: a story whose flow a teacher leads (6). The class layer `classSessions` (a fixed list of items without branching) is still read, not built any more.

**Layers never copy base content.** An episode segment points at the base slides it talks about; a worksheet task points at its towers and groups — always by lasting names (`@…`). The only new questions a layer brings are its **context-bound variants** (2).

**The base layer is the fallback for everything.** Whenever a learner fails in another layer, the help comes from the base: the question's `"explanation"`, the slides in `"explain"`, the help steps behind `wrong:<tag>` / `onWrong.byTag` of the base flow that asks the same group. So a layer is only as good as the base under it: build the base first (towers, groups with variants, help after every mistake — `guide-good-world` 1.3–1.6).

## 2. The knowledge model

1. **Knowledge is kept per question group.** Every question belongs to a group; an ungrouped question is a group of one (as before).
2. **Every question has a context scope**: `"scope": "base"` (default — every existing question, no key needed), `"narrative"` or `"worksheet"`. (`"class"`, bound to a class session, is still read, not written any more.)
   - `base` questions behave exactly as before: towers, the arena, reviews, implied knowledge.
   - **Context-bound** questions (`narrative`, `worksheet`) are full members of their group: a right or wrong answer counts for the group exactly like an answer to any other member — for the tower, its levels, reviews and implied knowledge.
   - Context-bound questions are **never asked outside their context**: no revision, review, arena, spot check, game, contest or random pick schedules them, and no template makes cards of them. They appear only inside the episode or worksheet that owns them.
   - A context-bound question **must name its owner** (`"owner": "@episode"` or `"@worksheet"`, of the kind matching the scope). A narrative question **must belong to a group that has at least one `base` member** — so the knowledge it builds can later be reviewed in the base with other data. A question of a worksheet (a laboratory) may also stand without a group, or in a group without a base member: then a right answer counts for that worksheet only, and the checks say so as a note (5a).
3. **Typical use:** the story asks the concrete case (the rocket, the ISS crew, the named character); the base asks the same principle with other data (a lift instead of a rocket). Credit flows between them through the group.
4. **Surprises are allowed.** A story question may ask for a prediction first and show the outcome afterwards; it is graded when it has a correct answer. A `predict` step never affects knowledge, but its question needs a right answer (`correct`) too: `one`/`many` without `correct` makes no card, the learner reads that the question is not here, and the story goes on as if the answer were right (the import names every such step). **An opinion with no right answer is a `choice` step**: `of` (what it is about), `"hold": true`, options with `label` and `hint`; it is never counted.
5. **Listening, reading or watching alone gives no credit.** Only answers do; "heard" is progress information.

Consequences for writing:
- A bound variant has the **same `about`** as the base members of its group (the tower), the same kind of step and the same difficulty — it differs only in the case it tells.
- Give each bound variant a feedback per option / an `"explanation"` like any question; the help after a wrong answer comes from the base, but the question's own explanation is shown first.
- Never put a bound question into a base flow step or into a base question's `"explain"`: a base step naming it is skipped (`layer.boundInBaseFlow`).

## 3. When to use which layer

| The owner wants … | Build |
|---|---|
| precise, step-by-step learning with help after every mistake | **base** (towers, self-study paths, variant groups) — always first |
| a story, audio play, podcast or film that passes several towers, to be listened to on the way | **narrative**: an episode with segments (or one file with markers); questions and checkpoints only if the story wants them |
| a story of slides (no audio) through several towers, read like a chapter | **narrative**, `"kind": "story"`: segments with `slides` / `text` |
| an interactive story or audiobook: slides with narration, music, images, karaoke text, questions the learner answers as a character, paths that split and rejoin | **narrative**, an episode **played through a flow** (`"flow"`, 4a) |
| a printable sheet for a lesson or homework, solvable also on a phone | **worksheet**: shared data, phases (`review` → `core` → `application`), tasks with intermediate steps |
| one problem to solve with material — a lab, an engineering mission, a historical investigation, a literary analysis — where results of one task feed the next | **workspace** (a worksheet with `brief`, `resources`, `methods`, `findings`, task `needs`, `deliverable`; `guide-workspaces`) |
| a lesson a teacher leads: slides, sound, votes, talk, a phase of a laboratory | **a story with a teacher**: an episode whose flow has `"use": "lesson"`, or the same story led unchanged (6) |
| votes and predictions of a class | separate questions with `"use": "lesson"` and without `about` and group; they never count (6) |

Rules of thumb:
- **One path to one tower stays the base.** What explains one tower is its path (`guide-good-world` 1.6). A story is the level above: it crosses several towers, and several stories may share towers.
- **A story has prerequisites and introduces new knowledge, like a tower.** Write `needs` and `introduces` on every episode (4). `"needs": []` = open to everyone, even in a world full of towers.
- **Questions inside a story are optional.** A played story asks and reacts, a podcast only tells; both are complete. Choose the form with the owner — no check prefers one.
- **A story is no test.** Checking at a checkpoint is never forced, and what comes after the story is always the learner's choice (4).
- **Segment length.** 1–1.5 minutes per segment for audio. Each segment or marker links what it talks about (towers, groups, base slides) — that is what makes the check after the story, checkpoints and "listen again" work. If the story has checkpoints at all, one after every 2–4 segments or every 5–15 minutes is enough.
- **Few narrative variants.** Write a narrative variant only where the story has a concrete case worth asking (a number from the story, a decision of the character). Elsewhere the checkpoint asks a base member of the group — that is intended.
- **Worksheet tasks are graded by the computer** like every question: number + unit with tolerance and significant figures, formulas from building blocks (`build`), self-check only where the work on paper matters more than the typing.

## 4. Episodes in detail

- **`needs` and `introduces`** (2026-12-20) — lists of towers on every episode. `needs`: what the listener must already know; `[]` is an answer and means **open to everyone**. `introduces`: the towers whose knowledge the story brings in (they need not be taught completely: the path explains, the tower tests). What stands directly before an introduced tower belongs into `needs`, or the story introduces it too (`story.needsGap`, info). A tower never stands in both lists (`story.needsBoth`). `towers` stays for what the story only touches. **What the app does with it:** the mark "for everyone"; the story as a station in the panels of its introduced and needed towers. Listening gives no credit for an introduced tower; answers do.
- **The person asks first (2026-12-24; replaces "a hint, never a lock" and "the beginning of every story is open").** On the map the story is a person. While its `needs` is not met, the person has a small lock and asks **only the missing questions** before the story — whatever the learner recently answered correctly anywhere is skipped; with nothing missing the person has a speech bubble at once. A wrong answer has no consequence; one can leave at any time and keep what was answered. `"needs": []` stays open to everyone.
  - `needs` may name **towers and single questions** (`"@question"`). A named question is asked exactly; a needed tower without named questions gives its widest questions (those that cover the most others through `"covers"`, `guide-parts` §3a), at most three. Anything else (a slide, a unit, a topic without questions) is reported (`story.needsKind`, should).
  - **`before`** (what the person says with the lock) and **`welcome`** (what the person says afterwards): optional, one or two friendly sentences, at most about 240 characters (`story.sayLong`, should); without them the app says a general sentence. Example: `"needs": ["@rocks/q-limestone-what", "@rocks/sediments"], "before": "Before we start: do you know what this rock is made of?", "welcome": "Yes, limestone. Come, I will show you the cave."`
- `kind`: `audio`, `video` or `story`. Media either **per segment** (many short files played back to back) or **one file** for the episode with **markers** at seconds (`"at": "14:20"`); never both. Chapters of one file are segments without `media`, with `from`/`to`.
- **Links** (`towers`, `groups`, `slides`) on every segment and marker. A segment or marker without any link is reported (`layer.unlinked`, info).
- **Checkpoints** (optional) after a segment (`"after": "s3"`) or at a time (`"at": "15:00"`). Without `groups` a checkpoint asks every group linked since the previous checkpoint — usually the right choice. List `groups` only to narrow or reorder. A checkpoint whose groups nothing earlier links is a warning (`layer.checkpointUnlinked`).
- **Narrative questions** (optional; `"scope": "narrative"`, `"owner"` = the episode) are asked at checkpoints in place of a base member of their group, or at a moment of their own: `"questions": [{"question": "@…", "at": "6:10"}]` or `{"after": "s2"}` — playback pauses, the question is asked, playback continues.
- **After a wrong answer** the app shows the base help and offers "Listen again from 14:20" — from the latest marker or segment that links the failed group. Link generously, or "listen again" has nowhere to go.
- **After the story: always the same three ways (2026-12-20).** The app computes them from the story's links; you write nothing.
  1. **All questions** — one question for every group linked to the story (heard segments, markers, walked steps), plus the groups of the `introduces` towers of which the story names no group at all (so a podcast that only says `introduces` has its questions too).
  2. **Only wrong or not asked** — without the groups answered correctly inside the story. A group answered wrongly once stays in, even if an easier question went right afterwards; a correct answer in a check after the story takes it out.
  3. **Nothing.**

  Each group is asked once, never the question the story showed while there is another: first a new question of the episode itself, then a new one of the base, then a shown one. Answers count like in any review. "Powtórka" of a finished episode opens the same choice again. Without questions inside the story ways 1 and 2 ask the same. A group without any question is skipped, so give every linked group a base question that needs nothing from the story.
- **Media** live in `media` (one item per file: `name`, `mime`, `duration`, `package`). The files are attached in the JSON import or travel in a ZIP package with `course.json` (7). Markers beyond the duration of an attached file are errors (`layer.markerPastEnd`).

## 4a. An episode can be a flow (2026-12-13)

Instead of segments, an episode can be **played through a flow** — an ordinary flow of steps with exits, choices, conditions and help steps: `{"ref": "@sowa/ep", "kind": "story" | "audio" | "video", "towers": [...], "flow": "@sowa/f/opowiesc", "pause": 1.2, "checkpoints": [{"id": "c1", "after": "jaskinia-koniec"}]}`. Use it for interactive stories and audiobooks: questions the learner answers on behalf of the characters, reaction slides after right and wrong answers, a second try with a different question, dead-end choices that return, short branches that rejoin. `needs`, `introduces` and the three ways after the story work exactly as in 4.

- **The binding is the source of truth**; the flow also says `"use": "episode"` — or `"self"` / `"lesson"` when it is only for one learner or only for a teacher (6). With `"flow"` the episode's `segments`, `markers` and timed `questions` are not played — the flow's own question steps ask.
- **An episode flow is not a tower path**: no world-map line, no unit, no tower completion or conquest, no self-study path checks (`path.*`, `line.ticket`, `fork.*`, `mistakeTag.*`); it has its own checks (`story.*`). Base help slides are never taken from it.
- **Its narrative questions may stand in it**: a question step naming a question of THIS episode (`"scope": "narrative"`, `"owner"` = the episode) is not `layer.boundInBaseFlow`; a narrative question of another episode is `story.otherOwner`. Base questions may be asked too. Questions the learner already knows are not skipped in an episode flow.
- **Links come from the steps**: a question step links its question's group, a slide step its slide and the towers the slide is about; `"links"` in a step's `config` adds more. **Checkpoints** say `"after": "<step id>"` (a step of the bound flow, not `"at"`); without `groups` they offer what the learner's walk linked since the previous checkpoint; "Listen again" jumps back to the latest walked step that linked the failed group.
- **Media on steps**: `"audio"` (narration; on a question or choice the question read aloud), `"music"` (until another `"music"` or `"music": null`), `"video"`, `"image"` + `"alt"` (images are media items too: png, jpeg, webp, sanitized svg), `"sync"` / `"syncFile"` (karaoke: spans of the slide text with times; a VTT in the package), or one long recording on the episode (`"media"`) with `"at": "m:ss"` on the steps. All media are optional and only declared in the JSON; the owner attaches the files later (7). Who speaks stands in the text of the slide ("Anna: …"); `"speaker"` (a character entry named above the slide) is still read, not written any more.
- **Two ways to play the same flow**: read mode (text, images, karaoke tap-to-play) and listen mode (each step's audio, auto-advance after `"pause"`, stop at every question, choice and prediction). The place is the step plus the second within it.
- **A way taken is gone (2026-12-13).** In an episode flow every `"choice"` is `"once"` by default: when the learner comes back to it (a dead end returned), the options already taken stand struck out and disabled ("already explored") — in read and listen mode alike; only the others can be chosen. Kept with the learner's place and merged across devices; starting the episode again opens them all. If every option has been taken, all are open again (a choice never becomes a dead end). `"once": false` on the step keeps every option choosable; `"once": true` turns this on in an ordinary flow. So the option that leads on should not loop back to the choice (`story.choiceWayOnTaken`).
- **A question is never asked twice in the same form (2026-12-13).** A retry in a story asks a DIFFERENT question of the same group — another variant, the same thing said by another character, or an easier step-by-step question — and after the second failure the story resolves it (a character explains) and goes on. No `"retry"` shorthand, no `"onWrong"` with `"then": "retry"`, no edge back to the same question step, no two steps naming the same question: `story.questionRepeated`. If a flow still returns to the same question step, the player asks another, not yet shown variant of the group (the episode's own first, then a base one) — without one, the same question.

The exact keys: the `knowledge-base` format, section "Odcinki na przebiegach i media na slajdach". How to WRITE such a story (stages, opening, stakes, what goes wrong, interactions as the characters, radio-play rhythm, writing for the ear): `guide-stories`, part 12. A short syntax example: `example-story`.

## 5. Worksheets in detail

- **One source, two forms.** The sheet is printed (A4, the browser's print to PDF, the answer key printed separately) and played in the app; nothing is authored twice. The answers are ordinary questions with `"scope": "worksheet"` and `"owner"` = the sheet, named by the tasks' `steps`, `final` and `formula`.
- **Shared data** (`data`: symbol, name, value, unit, note) is shown in a table in print and in the app. Questions keep their own numbers in their prompts — values are not injected.
- **Phases** (`purpose`: `review`, `core`, `application`) are shown as colours. A typical sheet: one review phase (what the sheet needs), 3–5 core phases, one or two application phases — "Misja ISS" has 7 phases.
- **Tasks:** `steps` ask the intermediate values one by one (each checked on its own, help targets the failing step), then `final`; `formula` lets the learner build the formula from blocks (`build`) instead of typing it; `hints`; `solution` (prints only in the answer key and is shown after a self-check); `selfCheck: true` (the learner solves on paper, enters only the result, then compares); `space` (answer lines in print).
- **Grading:** `number` with `unit` (equivalent units and prefixes count), `tolerance` (+ `relative`), `sigFigs` `[min, max]`.
- Every task links its towers and groups (`towers`, `groups`). Every step question that should count for a tower is in a group with a base member (5a).
- **A laboratory torments nobody:** help is always there, there is no last task without help, and no minutes are written. About 12 tasks at most. Every task can be done again on an empty bench for a higher level (`guide-workspaces` 18.5).
- **Workspaces (2026-12-13).** Worlds organize knowledge, episodes organize events, **workspaces organize problems, actions, evidence and results**. A worksheet becomes a workspace by optional keys: `brief` (role, objective, context, constraints, success), `resources` (text, Library passages, tables, values, media — some unlocked later by `needs`), `methods` (linked to towers and Library sources), task `needs` / `uses` / `methods` / `content` / `complete` / `weight`, `findings` (verified outputs of tasks — later tasks use the verified value, never the learner's raw input) and a `deliverable`; the assessment (independent / assisted) is computed. An old worksheet is a workspace without these keys and behaves, prints and exports as before. Design: `guide-workspaces`; syntax: `knowledge-base`, section "Workspaces"; example: `example-workspace`. From any task the learner can open **"Teach me how to solve this task"** — a minimal path through the towers the task needs (derived from its towers, groups, methods and questions, prerequisites first), taught by the world's own flows, slides and base questions, never the task's answer; refine per task with `"teach"` (`guide-workspaces` 16).

## 5a. Questions of a laboratory: linked with what, asked where (2026-12-23)

A laboratory — a worksheet on a workbench (`guide-workspaces` 18) — uses the questions of its world and brings its own. Two statements about each question are independent and combine freely: it is **linked** with nothing, a group, a tower or both, and it is **asked** only in this laboratory (`"scope": "worksheet"`, `"owner"` = the worksheet) or also outside (a base question). All four combinations import:

| Example | Linked | Asked | What the checks say |
|---|---|---|---|
| "Which part did you exchange?" | nothing | only here | the note `layer.boundNoGroup`: a right answer counts for this laboratory only |
| "Read the voltage off your circuit" | a group | only here | nothing when its group has a base question; else the note `layer.boundNoBase` (counts here only) |
| "Build a circuit that blinks" | a group | here and in reviews | nothing — a base question; in a review it opens as the bench with this one task |
| "What does a capacitor do?" | a tower | everywhere | nothing |

- **A right answer in the laboratory counts for its group and its tower**, also when the question is never asked outside. Without a link it counts for the laboratory only.
- The two notes have the weight info (`get_world_checks`); `check_import` lists them among its warnings and never blocks. For episodes both codes stay must.
- For every question without a group decide in this order: **bind it** to a tower that already teaches it; **build the tower** when the knowledge belongs to the world; else **laboratory only**. A question is checkable when it has a correct answer or a goal on the bench — with or without a group (`laboratory.noCheck`, old name `fortress.noCheck`).
- Any question may be answered on a bench, also one that never belonged to a laboratory: wherever a question answered with the hands is asked, the bench comes with this one task.
- A task may reuse existing questions of towers and groups as a gate — `"pass"`: how many must be right (`guide-workspaces` 18.6); nothing is written twice.

## 6. A lesson is a story with a teacher

A lesson introduces a topic, like every story: an episode played through a flow (4a), with `needs` and `introduces`. What makes it a lesson is that a teacher leads it. Say for every story which of the four kinds it is — `"use"` at the top of its flow:

| Kind | `"use"` of the flow |
|---|---|
| alone only | `"self"` |
| the same story alone or together | none (`"episode"` says the same); single steps that belong to one form carry `"use"` themselves |
| one story in two versions | two episodes with two flows, one `"self"`, one `"lesson"`, through the same towers; name the story in both titles — no key binds them |
| with a teacher only | `"lesson"` |

- **The teacher decides:** no minutes, no number of steps. The teacher may leave out, jump, go back, stop halfway. Build every step so that the next one works when it was skipped.
- **Two sides of every step.** The class sees the slide, the sound, the vote, the question, the task. What the teacher can say, which answers to expect, the misconceptions and the background never stand on a slide: they go into `"teacher"` in the `config` of the step (or at the top of the flow, for the whole lesson) — `{"say", "expect": […], "misconceptions": [{"when", "meet"}], "background", "sources": […]}`, or just a text. Only who leads sees them; they are hidden, not sealed apart, so nothing personal goes there.
- **Class questions** (votes, predictions): `"use": "lesson"`, **no `about`**, `"predict": true` on the step — they belong to no tower and never count. Understanding questions and the exit ticket are tower questions; they count for each student.
- A rhythm that has proved itself, and how to write it: `guide-stories` §8h; example `example-lesson`.

**Still read, not built any more:** class sessions (`classSessions`: an ordered list of `slides`, `flow`, `episode`, `worksheet` and `question` items, with `forClass` and `note`), their questions (`"scope": "class"`, `owner` = the session), a teaching path per tower (`"use": "lesson"` on a path), units over several lessons (`units`). Old ones open and keep what they hold; when a world is rebuilt they become stories with a teacher.

## 7. Media and packages

- **JSON first, files optional (2026-12-13).** You write the JSON: text, questions, flows, episodes and the media items as declarations (`name`, `mime`, `package` — the file name the owner will attach, `duration` if known). The owner imports that JSON as it is and attaches the files later — in the same JSON import (each media item offers its file, matched by the `package` path or the file name) or by importing the same JSON again with the files. A ZIP is accepted but never required. A declared medium without its file is only an info (`layer.mediaNoFile` for segment episodes, `story.mediaNoFile` for story media — "file not attached yet"): the story plays in read mode, listen mode plays what has audio. Still errors: a step or segment naming a medium that is not declared at all, and an attached file that cannot be read; time checks (markers, `at`, `sync` past the end) run only once the file and its duration are known. Never invent recordings — declare what the owner will record and tell him which files are expected.
- Media are stored by Recreatio itself, encrypted like all user data, streamed in pieces; never external links.
- **Package:** one ZIP with `course.json` at the top and the files at the paths named by `media[].package` (e.g. `media/iss-1.mp3`). The owner imports the ZIP in the app (the base → "Import"); the browser encrypts and uploads every file, then saves the plan in one step.
- **Checking:** `start_upload` accepts the ZIP (POST the `.zip` as the body) — `check_import(format: "knowledge-base", upload)` then checks `course.json` and reports every `package` path the ZIP lacks (and files the document does not use). A JSON without the ZIP can be checked as usual; media items without their file are an info (`layer.mediaNoFile` / `story.mediaNoFile`) until the owner attaches them; with a ZIP, a declared `package` path the ZIP lacks is a warning.
- **Duration** in a media item lets checks validate markers before the upload; the browser replaces it with the measured value.

## 8. Migrating an existing world

Existing worlds are migrated by you, through prompts and imports — there is no automatic migration. Migrate **additively**: add layers next to the base, change the base only where a group is needed.

### 8.1 Take stock

1. `get_knowledge_setup` (sections `flows`, `episodes`, `views`, `settings`; `cards.variants` lists the groups, `cards.scopes` the scopes — all `base` before migration).
2. `get_schema` and `search_entries` with `kind` = the world's story kinds: **"Jednostka opowieści"** (Science, Literatura, Pismo Święte, Homer, Bierzmowanie …), **"Część opowieści"** (Bosko), **"Linia (opowieść)"** (Konkurs Teologii), and their slide kind ("Slajd opowieści", "Slajd", "Folie").
3. `get_world_checks` — note the findings before you start, to compare after.

### 8.2 How the current story kinds map

All three are the same thing in the app: the **unit** of a flow (`"unit"` of the flow — the start and ticket of a line on the map, its "Wymaga" are what must be known before the path). They differ only in name and in what their flows do.

| What you find | What it is | Layer | What to do |
|---|---|---|---|
| A **"Jednostka opowieści"** whose flow teaches **one tower** (Science: one unit per tower, named like the tower) | the tower's self-study path | **base** | leave it unchanged |
| A **"Część opowieści"** of a biography or chronicle (Bosko: 63 parts, slides of a life) whose flow passes **several towers** in story order | a story through several towers | **base stays; add an episode** | keep the unit and its flow (it is the base path that also feeds the map lines); add an episode `"kind": "story"` whose segments point at the same slides (`segments[].slides`) and link the towers and groups — or an `audio` episode when a recording exists; what its first towers require becomes `needs`, the towers it teaches `introduces` |
| A **"Linia (opowieść)"** (Konkurs Teologii: "18 listopada 1914", "Beatyfikacja w Markowej") — a named line whose "Wymaga" lists several towers | a story told across towers | **base stays; add an episode** | as above; the line's `wymaga` towers become the episode's `needs`, its slides the segments |
| A **"Slajd opowieści"** | a base slide | **base** | never copy it; episodes and worksheets point at it by `@name` |
| A story question that asks the **concrete case** of the story ("How heavy was the rocket?", "What did Bosko answer the boy?") | a narrative variant | **narrative** | make it a bound variant (8.3) |
| A question that asks the **principle or fact** of the tower | a base question | **base** | leave it; it is what checkpoints ask when the episode has no own variant |
| A lesson vote or prediction (`"use": "lesson"`, `predict`) | a class question | **lesson** (6) | leave it; take `about` away, so that it is in no tower |
| A teaching path (`"use": "lesson"` flow of a tower) | a leftover | **lesson** (6) | still played; when the world is rebuilt it becomes a story with a teacher, usually through several towers |
| A class session (`classSessions`) | a leftover | **lesson** (6) | still opens; build its content as a story with a teacher when the lesson is needed again |

**A story flow is not deleted when an episode is added.** The episode is another way through the same towers; the base path keeps working for the learner who walks the map. Remove a base flow only when the owner decides that the episode replaces it — and then only with `{"ref": …, "remove": true}` after `get_entry` shows nothing else points at it.

### 8.3 Turning a concrete story question into a context-bound variant

Before: the question sits in the base, belongs to no group or to its own group, and is asked in reviews — where, without the story, "the rocket" means nothing.

1. **Find or make the base principle.** Look for a base question of the same tower that asks the same step with other data. If there is none, **write one** (the lift instead of the rocket) — with `about`, `explain`, feedback, error tags — because a group needs a base member.
2. **Put both into one group**: the same `"group": "<tower>/<step>"` on the base question and on the story question (`guide-good-world` 1.3: same step, same `about`, same difficulty).
3. **Bind the story question**: add `"scope": "narrative"` and `"owner": "@<episode>"` to it. Keep its `ref` (learners' history hangs on it), its `about`, feedback and explanation.
4. **Place it in the episode**: `"questions": [{"question": "@…", "after": "s3"}]` or `"at": "m:ss"` — or rely on the checkpoint, which asks the episode's own variant of each linked group first.
5. **Remove it from base flows**: a base flow step that asked it must now ask the base member (or be removed); otherwise it is skipped (`layer.boundInBaseFlow`). Remove it from base questions' `"explain"` too.

The same for a worksheet task (`"scope": "worksheet"`, owner = the sheet).

**Do not bind** a question that is the only member of its tower's group, a question a base path needs, a key question (`"core": true`) or a question about the principle itself — those stay base.

### 8.4 What to change on 20 December 2026 and what to leave

- **Question paths** (`paths`) are gone: leave them out of every file. The world check names what is left: `paths.retired`; flows that still hold an `explore` step: `explore.retired` (both info). A file with `"wholeWorld": true` deletes the old documents by itself; otherwise remove each with `{"ref": …, "remove": true}`. Where one carried a real story through several towers, write it as an episode.
- **Episodes:** add `needs` and `introduces` (`story.noNeeds` lists those that lack them).
- **Self-study paths:** `path.roads` and `path.repeatsAtEnd` list forks and closing blocks; take them out when you rebuild the path (`guide-good-world` 1.6). Keep the `ref` of every question that stays.

Leave unchanged:

- Towers, their prerequisites, blocks, tags and areas.
- Base slides and self-study paths, their units ("Jednostka/Część opowieści", "Linia (opowieść)") and tickets, help steps.
- Base questions, their `ref`s, groups, feedback, explanations — except adding a group where a bound variant needs one.
- Settings (`levelsSetup`, `implied`, `audience`), views, the world map view.
- Learners' history: keep every `ref` of a question that stays the same question.

What changed on 26 December 2026 (lessons, `explore`, `"speaker"`, `"alone"` …) stands as a list in `guide-good-world` 1.0b and 1.15.

### 8.5 Verify

1. `check_import` the file (ZIP via `start_upload` when there are media) — zero errors; every `layer.*` warning explained.
2. After the owner's import: `get_knowledge_setup` → `cards.scopes` (counts per scope, owners with their questions, no `orphans`), sections `episodes`, `worksheets`, `classSessions`.
3. `get_world_checks` — no new `layer.*` must findings; `question.noTower`, `question.untaught` and `question.flash` must not appear for bound questions; `map.cardsWithoutSlide` and `map.lineStartsMid` findings are now per tower and aggregated, so their counts drop — that is intended.

## 9. Checks

| Code | Weight | Means | Fix |
|---|---|---|---|
| `layer.boundNoOwner` | must | a bound question without `owner` | name its episode or worksheet |
| `layer.ownerMismatch` | must | the owner does not exist or is of another kind than the scope | narrative → episode, worksheet → worksheet (old: class → session) |
| `layer.otherOwner` | must | an episode, worksheet (or old session) names a question bound to another owner | remove it from that list, or change the question's `owner` |
| `layer.boundNoGroup` | must (info for a question of a worksheet, 5a) | a bound question with a correct answer and without `group` | put it into the group of its base principle — or, in a laboratory, leave it: it counts there only |
| `layer.boundNoBase` | must (info for a question of a worksheet, 5a) | its group has no `base` member | write a base variant with other data (8.3) — or, in a laboratory, leave it: it counts there only |
| `layer.markerPastEnd` | must | a marker after the end of the medium (checked only when its file is attached) | correct `at` or the medium |
| `layer.mediaMissing` / `layer.mediaUnreadable` | must | a referenced medium is not declared at all, or its attached file cannot be read (a declared medium whose file is not attached yet is `layer.mediaNoFile`, info) | declare it in `media` / attach the file again |
| `layer.linkGone` | must | a link to a tower, group, slide, question or medium that no longer exists | relink or remove the link |
| `layer.checkpointEmpty` | should | a checkpoint with no groups (nothing linked before it) | link segments/markers before it, or remove it |
| `layer.checkpointUnlinked` | should | a checkpoint names groups nothing earlier links | link them earlier or drop them from the checkpoint |
| `layer.baseChanged` | should | since the item was last saved, a linked group lost members or a linked tower's cards changed by ≥ 25 % | re-read the story against the base; save it again |
| `layer.boundInBaseFlow` | should | a base flow step names a bound question (it is skipped) | ask a base member there |
| `layer.mediaNoFile` | info | a declared medium whose file is not attached yet | nothing — attach it later by importing the same JSON with the file |
| `layer.unlinked` | info | a segment or marker links nothing | link what it talks about |
| `story.*` | must / should / info | episodes — `story.noNeeds`, `story.needsBoth`, `story.needsGap`, `story.needsKind` and `story.sayLong` for every episode, the rest for one played through a flow (4a) — must: `story.flowMissing`, `story.unreachable`, `story.choiceNoWayOn`, `story.otherOwner` (does not block the import), `story.checkpointStep`, `story.mediaMissing`, `story.mediaUnreadable`, `story.pastEnd`, `story.syncOrder`; should: `story.noNeeds`, `story.needsBoth`, `story.needsKind`, `story.sayLong`, `story.imageNoAlt`, `story.wrongNowhere`, `story.syncUnmatched`, `story.mediaKind`, `story.questionRepeated`, `story.choiceWayOnTaken`; info: `story.needsGap`, `story.mediaNoFile`, `story.vtt`, `story.noAudio`, `story.musicNeverStops`, `story.branchNoRejoin` | `guide-stories` 12.10 and the `knowledge-base` section "Odcinki na przebiegach i media na slajdach" |

## 10. Checklist

- [ ] The base is good first: towers, variant groups, help after every mistake (`guide-good-world`).
- [ ] Every bound question has `scope`, `owner` of the right kind, a `group` with a base member, the same `about` as that member — a laboratory's own question may stand without a group or without a base member, then it counts there only (5a).
- [ ] No bound question in a base flow or a base `"explain"`.
- [ ] Every episode says `needs` (`[]` = open to everyone) and `introduces`; every linked group has a base question.
- [ ] `needs` names only towers and single questions; `before` / `welcome` (if any) are one or two friendly sentences.
- [ ] Every segment and marker links its towers, groups and base slides; no marker past the medium's end.
- [ ] Questions and checkpoints inside the story are there because the story wants them, not to fill a quota.
- [ ] Every story says which of the four kinds it is (6); class questions have `"use": "lesson"` and no `about`; no new `classSessions`, no teaching path per tower.
- [ ] No step has a `"speaker"`; who speaks stands in the text.
- [ ] Episodes and worksheets point at base content by `@name` — nothing copied.
- [ ] Worksheet tasks: intermediate steps, final value with unit and tolerance, formula as `build` where useful, solution for the key.
- [ ] A workspace (a problem with material and intermediate results): brief, task `needs` with independent starts, findings with a producing task, a deliverable — checked against `guide-workspaces`.
- [ ] Every medium a step, segment or slide names is declared in `media` with its `package` file name; the owner knows which files to attach (in the JSON import or a ZIP — optional).
- [ ] Migration was additive: unit flows, slides, base questions and their `ref`s unchanged.
- [ ] `get_world_checks` after the import: no `layer.*` must findings.
