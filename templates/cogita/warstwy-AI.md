# The guide: layers — base, narrative, class and worksheets

*Guide `guide-layers` for every AI agent that adds episodes (audio plays, films, stories), worksheets or class sessions to a knowledge world in Recreatio/Cogita, or migrates an existing world to layers. State: 11 December 2026. Read `guide-good-world` first (what a good world is); the exact syntax of every key is in the `knowledge-base` format, section "Warstwy" — this guide says what to build and why. A complete importable example: `example-layers`.*

## 1. One core, several ways through it

A world has **one shared core**: the **towers** (topics, kind "Temat nauki" or the world's own) and the **question groups** inside them (`"group"` on questions, `knowledge-base` section "Grupy wariantów"). Layers are different ways through the same core. All layers point at the same towers and the same groups, and **all of them feed one knowledge state**.

| Layer | What it is | In the course JSON | Who leads |
|---|---|---|---|
| **Base** | the world as it is today: towers, slides, self-study paths (flows with a story unit), questions, help after every mistake | `entities`, `flows`, `paths`, … (unchanged) | the learner |
| **Narrative** | stories, podcasts and films that carry the learner through **many towers in one go**, with optional checks | `episodes` (+ `media`) | the story; the learner may check at checkpoints |
| **Worksheets** | printable task sheets ("Misja ISS"); the print is the primary form, the app version is a second view of the same source | `worksheets` | the sheet; the learner solves step by step |
| **Class** | a person presents items one after the other and links them to questions | `classSessions` | the presenter |

**Layers never copy base content.** An episode segment points at the base slides it talks about; a worksheet task points at its towers and groups; a class session item points at slides, flows, episodes, worksheets and questions — always by lasting names (`@…`). The only new questions a layer brings are its **context-bound variants** (2).

**The base layer is the fallback for everything.** Whenever a learner fails in another layer, the help comes from the base: the question's `"explanation"`, the slides in `"explain"`, the help steps behind `wrong:<tag>` / `onWrong.byTag` of the base flow that asks the same group. So a layer is only as good as the base under it: build the base first (towers, groups with variants, help after every mistake — `guide-good-world` 1.3–1.6).

## 2. The knowledge model

1. **Knowledge is kept per question group.** Every question belongs to a group; an ungrouped question is a group of one (as before).
2. **Every question has a context scope**: `"scope": "base"` (default — every existing question, no key needed), `"narrative"`, `"worksheet"` or `"class"`.
   - `base` questions behave exactly as before: towers, conquest, revisions, reviews, placement, implied knowledge.
   - **Context-bound** questions (`narrative`, `worksheet`, `class`) are full members of their group: a right or wrong answer counts for the group exactly like an answer to any other member — for the tower, its levels, reviews and implied knowledge.
   - Context-bound questions are **never asked outside their context**: no revision, review, conquest run, spot check, placement test, game, contest or random pick schedules them, and no template makes cards of them. They appear only inside the episode, worksheet or class session that owns them.
   - A context-bound question **must name its owner** (`"owner": "@episode"`, `"@worksheet"` or `"@session"`, of the kind matching the scope) and **must belong to a group that has at least one `base` member** — so the knowledge it builds can later be reviewed in the base with other data.
3. **Typical use:** the story asks the concrete case (the rocket, the ISS crew, the named character); the base asks the same principle with other data (a lift instead of a rocket). Credit flows between them through the group.
4. **Surprises are allowed.** A story question may ask for a prediction first and show the outcome afterwards; it is graded when it has a correct answer. A question with **no correct answer** (a vote, an opinion, `one`/`many` without `correct`, a `predict` step) is a class/lesson-style question and never affects knowledge.
5. **Listening, reading or watching alone gives no credit.** Only answers do; "heard" is progress information.

Consequences for writing:
- A bound variant has the **same `about`** as the base members of its group (the tower), the same kind of step and the same difficulty — it differs only in the case it tells.
- Give each bound variant a feedback per option / an `"explanation"` like any question; the help after a wrong answer comes from the base, but the question's own explanation is shown first.
- Never put a bound question into a base flow step or into a base question's `"explain"`: a base step naming it is skipped (`layer.boundInBaseFlow`).

## 3. When to use which layer

| The owner wants … | Build |
|---|---|
| precise, step-by-step learning with help after every mistake | **base** (towers, self-study paths, variant groups) — always first |
| a story, audio play, podcast or film that passes several towers, to be listened to on the way | **narrative**: an episode with segments (or one file with markers), checkpoints and a few narrative variants |
| a story of slides (no audio) through several towers, read like a chapter | **narrative**, `"kind": "story"`: segments with `slides` / `text` |
| a printable sheet for a lesson or homework, solvable also on a phone | **worksheet**: shared data, phases (`review` → `core` → `application`), tasks with intermediate steps |
| a lesson a teacher leads with a projector: slides, a piece of a story, a phase of a sheet, a vote | **class session**: items in order, class questions |
| votes and predictions of a class | `"use": "lesson"` questions without a correct answer (no group), or `"scope": "class"` graded questions in a group with a base member |

Rules of thumb:
- **One path to one tower stays the base.** A self-study path that teaches one tower (`guide-good-world` 1.1) is base, even if it tells a story. An episode is for what crosses towers.
- **Episodes are offers.** Checking at a checkpoint is never forced; unasked groups are carried forward and offered again. Do not design an episode as a test.
- **Segment length.** 1–1.5 minutes per segment for audio; a checkpoint after every 2–4 segments or every 5–15 minutes. Each segment or marker links what it talks about (towers, groups, base slides) — that is what makes checkpoints and "listen again" work.
- **Few narrative variants.** Write a narrative variant only where the story has a concrete case worth asking (a number from the story, a decision of the character). Elsewhere the checkpoint asks a base member of the group — that is intended.
- **Worksheet tasks are graded by the computer** like every question: number + unit with tolerance and significant figures, formulas from building blocks (`build`), self-check only where the work on paper matters more than the typing.

## 4. Episodes in detail

- `kind`: `audio`, `video` or `story`. Media either **per segment** (many short files played back to back) or **one file** for the episode with **markers** at seconds (`"at": "14:20"`); never both. Chapters of one file are segments without `media`, with `from`/`to`.
- **Links** (`towers`, `groups`, `slides`) on every segment and marker. A segment or marker without any link is reported (`layer.unlinked`, info).
- **Checkpoints** after a segment (`"after": "s3"`) or at a time (`"at": "15:00"`). Without `groups` a checkpoint asks every group linked since the previous checkpoint — usually the right choice. List `groups` only to narrow or reorder. A checkpoint whose groups nothing earlier links is a warning (`layer.checkpointUnlinked`).
- **Narrative questions** (`"scope": "narrative"`, `"owner"` = the episode) are asked at checkpoints in place of a base member of their group, or at a moment of their own: `"questions": [{"question": "@…", "at": "6:10"}]` or `{"after": "s2"}` — playback pauses, the question is asked, playback continues.
- **After a wrong answer** the app shows the base help and offers "Listen again from 14:20" — from the latest marker or segment that links the failed group. Link generously, or "listen again" has nowhere to go.
- **Media** live in `media` (one item per file: `name`, `mime`, `duration`, `package`). The files travel in a ZIP package with `course.json` (7). Markers beyond `duration` are errors (`layer.markerPastEnd`).

## 5. Worksheets in detail

- **One source, two forms.** The sheet is printed (A4, the browser's print to PDF, the answer key printed separately) and played in the app; nothing is authored twice. The answers are ordinary questions with `"scope": "worksheet"` and `"owner"` = the sheet, named by the tasks' `steps`, `final` and `formula`.
- **Shared data** (`data`: symbol, name, value, unit, note) is shown in a table in print and in the app. Questions keep their own numbers in their prompts — values are not injected.
- **Phases** (`purpose`: `review`, `core`, `application`) are shown as colours. A typical sheet: one review phase (what the sheet needs), 3–5 core phases, one or two application phases — "Misja ISS" has 7 phases.
- **Tasks:** `steps` ask the intermediate values one by one (each checked on its own, help targets the failing step), then `final`; `formula` lets the learner build the formula from blocks (`build`) instead of typing it; `hints`; `solution` (prints only in the answer key and is shown after a self-check); `selfCheck: true` (the learner solves on paper, enters only the result, then compares); `space` (answer lines in print).
- **Grading:** `number` with `unit` (equivalent units and prefixes count), `tolerance` (+ `relative`), `sigFigs` `[min, max]`.
- Every task links its towers and groups (`towers`, `groups`). Every step question is in a group with a base member.

## 6. Class sessions in detail (first, small version)

- A session is an ordered list of items: `slides`, a `flow` (or `from`/`to` steps of it), an `episode` (or `from`/`to` segments), a `worksheet` (or one `phase`), a `question`. Each item may add `towers`, `groups` and a `note` for the presenter; links are also derived from what the item shows.
- **Class questions**: `"scope": "class"` (graded, owner = the session, in a group with a base member) counts for each identified student; `"use": "lesson"` votes and predictions without a correct answer never count and need no group. Anonymous votes never touch knowledge.
- `forClass` (the class area id) attaches the session to a class; without it the presenter chooses a class at the start. The teaching paths of `guide-good-world` 1.7 (`"use": "lesson"` flows) remain — a session can present them as `flow` items.
- Keep sessions short (5–12 items); every slide understandable on a projector without clicking; end with individual tower questions (exit ticket) — base questions of the towers, not class questions.

## 7. Media and packages

- Media are stored by Recreatio itself, encrypted like all user data, streamed in pieces; never external links.
- **Package:** one ZIP with `course.json` at the top and the files at the paths named by `media[].package` (e.g. `media/iss-1.mp3`). The owner imports the ZIP in the app (Knowledge → base → "More" → "Import and export (JSON)"); the browser encrypts and uploads every file, then saves the plan in one step.
- **Checking:** `start_upload` accepts the ZIP (POST the `.zip` as the body) — `check_import(format: "knowledge-base", upload)` then checks `course.json` and reports every `package` path the ZIP lacks (and files the document does not use). A JSON without the ZIP can be checked as usual; media items without their file are reported as missing until the owner supplies them.
- **Duration** in a media item lets checks validate markers before the upload; the browser replaces it with the measured value.

## 8. Migrating an existing world

Existing worlds are migrated by you, through prompts and imports — there is no automatic migration. Migrate **additively**: add layers next to the base, change the base only where a group is needed.

### 8.1 Take stock

1. `get_knowledge_setup` (sections `flows`, `paths`, `views`, `settings`; `cards.variants` lists the groups, `cards.scopes` the scopes — all `base` before migration).
2. `get_schema` and `search_entries` with `kind` = the world's story kinds: **"Jednostka opowieści"** (Science, Literatura, Pismo Święte, Homer, Bierzmowanie …), **"Część opowieści"** (Bosko), **"Linia (opowieść)"** (Konkurs Teologii), and their slide kind ("Slajd opowieści", "Slajd", "Folie").
3. `get_world_checks` — note the findings before you start, to compare after.

### 8.2 How the current story kinds map

All three are the same thing in the app: the **unit** of a flow (`"unit"` of the flow — the start and ticket of a line on the map, its "Wymaga" are what must be known before the path). They differ only in name and in what their flows do.

| What you find | What it is | Layer | What to do |
|---|---|---|---|
| A **"Jednostka opowieści"** whose flow teaches **one tower** (Science: one unit per tower, named like the tower) | the tower's self-study path | **base** | leave it unchanged |
| A **"Część opowieści"** of a biography or chronicle (Bosko: 63 parts, slides of a life) whose flow passes **several towers** in story order | a story through several towers | **base stays; add an episode** | keep the unit and its flow (it is the base path that also feeds the map lines); add an episode `"kind": "story"` whose segments point at the same slides (`segments[].slides`) and link the towers and groups — or an `audio` episode when a recording exists |
| A **"Linia (opowieść)"** (Konkurs Teologii: "18 listopada 1914", "Beatyfikacja w Markowej") — a named line whose "Wymaga" lists several towers | a story told across towers | **base stays; add an episode** | as above; the line's `wymaga` towers become the episode's `towers`, its slides the segments |
| A **"Slajd opowieści"** | a base slide | **base** | never copy it; episodes, worksheets and sessions point at it by `@name` |
| A story question that asks the **concrete case** of the story ("How heavy was the rocket?", "What did Bosko answer the boy?") | a narrative variant | **narrative** | make it a bound variant (8.3) |
| A question that asks the **principle or fact** of the tower | a base question | **base** | leave it; it is what checkpoints ask when the episode has no own variant |
| A lesson vote or prediction (`"use": "lesson"`, `predict`) | a class question | **class** | leave it; a session may present it |
| A teaching path (`"use": "lesson"` flow) | a base teaching path | **base** | leave it; a session may present it as a `flow` item |

**A story flow is not deleted when an episode is added.** The episode is another way through the same towers; the base path keeps working for the learner who walks the map. Remove a base flow only when the owner decides that the episode replaces it — and then only with `{"ref": …, "remove": true}` after `get_entry` shows nothing else points at it.

### 8.3 Turning a concrete story question into a context-bound variant

Before: the question sits in the base, belongs to no group or to its own group, and is asked in reviews — where, without the story, "the rocket" means nothing.

1. **Find or make the base principle.** Look for a base question of the same tower that asks the same step with other data. If there is none, **write one** (the lift instead of the rocket) — with `about`, `explain`, feedback, error tags — because a group needs a base member.
2. **Put both into one group**: the same `"group": "<tower>/<step>"` on the base question and on the story question (`guide-good-world` 1.3: same step, same `about`, same difficulty).
3. **Bind the story question**: add `"scope": "narrative"` and `"owner": "@<episode>"` to it. Keep its `ref` (learners' history hangs on it), its `about`, feedback and explanation.
4. **Place it in the episode**: `"questions": [{"question": "@…", "after": "s3"}]` or `"at": "m:ss"` — or rely on the checkpoint, which asks the episode's own variant of each linked group first.
5. **Remove it from base flows**: a base flow step that asked it must now ask the base member (or be removed); otherwise it is skipped (`layer.boundInBaseFlow`). Remove it from base questions' `"explain"` too.

The same for a worksheet task (`"scope": "worksheet"`, owner = the sheet) and a graded class question (`"scope": "class"`, owner = the session).

**Do not bind** a question that is the only member of its tower's group, a question a base path needs, a key question (`"core": true`) or a question about the principle itself — those stay base.

### 8.4 What to leave unchanged

- Towers, their prerequisites, blocks, tags and areas.
- Base slides and self-study paths, their units ("Jednostka/Część opowieści", "Linia (opowieść)") and tickets, help steps, question paths, placement.
- Base questions, their `ref`s, groups, feedback, explanations — except adding a group where a bound variant needs one.
- Settings (`levelsSetup`, `implied`, `audience`), views, the world map view.
- Learners' history: keep every `ref` of a question that stays the same question.

### 8.5 Verify

1. `check_import` the file (ZIP via `start_upload` when there are media) — zero errors; every `layer.*` warning explained.
2. After the owner's import: `get_knowledge_setup` → `cards.scopes` (counts per scope, owners with their questions, no `orphans`), sections `episodes`, `worksheets`, `classSessions`.
3. `get_world_checks` — no new `layer.*` must findings; `question.noTower`, `question.untaught` and `question.flash` must not appear for bound questions; `map.cardsWithoutSlide` and `map.lineStartsMid` findings are now per tower and aggregated, so their counts drop — that is intended.

## 9. Checks

| Code | Weight | Means | Fix |
|---|---|---|---|
| `layer.boundNoOwner` | must | a bound question without `owner` | name its episode, worksheet or session |
| `layer.ownerMismatch` | must | the owner does not exist or is of another kind than the scope | narrative → episode, worksheet → worksheet, class → session |
| `layer.otherOwner` | must | an episode, worksheet or session names a question bound to another owner | remove it from that list, or change the question's `owner` |
| `layer.boundNoGroup` | must | a bound question without `group` | put it into the group of its base principle |
| `layer.boundNoBase` | must | its group has no `base` member | write a base variant with other data (8.3) |
| `layer.markerPastEnd` | must | a marker after the end of the medium | correct `at` or the medium |
| `layer.mediaMissing` / `layer.mediaUnreadable` | must | a referenced medium is missing (not in the base, not in the package) or cannot be read | add the file to the package / upload it again |
| `layer.linkGone` | must | a link to a tower, group, slide, question or medium that no longer exists | relink or remove the link |
| `layer.checkpointEmpty` | should | a checkpoint with no groups (nothing linked before it) | link segments/markers before it, or remove it |
| `layer.checkpointUnlinked` | should | a checkpoint names groups nothing earlier links | link them earlier or drop them from the checkpoint |
| `layer.baseChanged` | should | since the item was last saved, a linked group lost members or a linked tower's cards changed by ≥ 25 % | re-read the story against the base; save it again |
| `layer.boundInBaseFlow` | should | a base flow step names a bound question (it is skipped) | ask a base member there |
| `layer.unlinked` | info | a segment or marker links nothing | link what it talks about |

## 10. Checklist

- [ ] The base is good first: towers, variant groups, help after every mistake (`guide-good-world`).
- [ ] Every bound question has `scope`, `owner` of the right kind, a `group` with a base member, the same `about` as that member.
- [ ] No bound question in a base flow or a base `"explain"`.
- [ ] Every segment and marker links its towers, groups and base slides; checkpoints every 5–15 minutes; no marker past the medium's end.
- [ ] Episodes, worksheets and sessions point at base content by `@name` — nothing copied.
- [ ] Worksheet tasks: intermediate steps, final value with unit and tolerance, formula as `build` where useful, solution for the key.
- [ ] Media in a ZIP with `course.json`; every `package` path present; `check_import` via `start_upload` shows no missing media.
- [ ] Migration was additive: unit flows, slides, base questions and their `ref`s unchanged.
- [ ] `get_world_checks` after the import: no `layer.*` must findings.
