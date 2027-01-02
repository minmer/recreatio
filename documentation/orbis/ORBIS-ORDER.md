# Order: rebuild Cogita, build Orbis

You work in the repository `minmer/recreatio`. The order is the whole rebuild of Cogita in one go: the new arrangement in five parts, and the new part Orbis, built the way it should be in the end.

You are responsible for the rebuild as a whole. Read the entire project first, then decide on structure and sequence yourself, and work through to the end. Do not ask about anything that is written here or that can easily be changed later. Decide, write the decision with one sentence of reasoning into `documentation/orbis/DECISIONS.md`, and go on. Stop only at the points in section 2.

Whatever is marked **(P)** is a proposal the owner has not explicitly confirmed yet. Build it that way, keep it easy to change, and name it in the final report. Everything else is decided.

---

## 1. The goal

Cogita is the umbrella for five parts. Their names are the same in all three languages.

| Part | Job | Today | New place |
| --- | --- | --- | --- |
| **Bibliotheca** | What others have written: works, texts, quotes, persons as authors, sheet music, media | view `library`, collections of kind `books` | Cogita → Bibliotheca. Liturgia stays inside it, as today (P) |
| **Lexicon** | Describe and order knowledge: term, person, place, event, thought | view `knowledge` (Wiedza), kind `knowledge` | Cogita → Lexicon |
| **Orbis** | Worlds for learning, small for one school or all of knowledge | does not exist yet | Cogita → Orbis, a collection kind of its own |
| **Scriptorium** | One's own texts | view `scriptorium`, kind `writing` | Cogita → Scriptorium |
| **Cantorium** | Recording and mixing | view `cantorium`, kind `studio` | Cogita → Cantorium |

- Today's learning worlds and everything under Nauka (`learn`) belong to the Lexicon for now and are called "Earlier worlds" there. New learning is created only in Orbis.
- Today "Cogita" stands in the menu only above Wiedza and Nauka (`shell/StudiumItems.tsx`, `WorkspaceFrame.tsx`). From now on it stands above all five parts: in the menu, on the phone, in search and in the texts.

### Transition and final state

The new model is the standard. Keeping the old running is needed only for the time in between. So decide for each part separately:

1. **Extend it** if today's structure can carry the new model. Then it stays and grows.
2. **Rebuild it** if it cannot. Then old and new stand side by side for a while, for example "Lexicon" and "Earlier Lexicon", and a transfer brings the data over later (section 7).

Orbis is built new in any case. For the other parts, give the reasons for your choice in DECISIONS.md: what the model requires, what is missing today, what a rebuild would cost. Do not build twice where extending is enough, and do not bend Orbis to fit an old structure.

---

## 2. Limits

**At these points you stop and leave the step to the owner; everything else goes on:**

- No access to the production database. According to the README, the development service is connected to it. Work only with a local database (LocalDB or SQL Server in a container). If you have none, do not start the service; check through compiling, `Api.Tests` and the check scripts.
- No migration on production. No push, deploy or publish, unless the owner explicitly asks for it in the current session. Nothing edited by hand under `docs/`.
- Never change `deploy.bat` or the publish profiles (`backend/Api/Properties/PublishProfiles/`). The owner needs them to publish from Visual Studio.
- Delete no data and transfer no real data. You build the tools; the owner runs them.

**What works today works the same way afterwards.** This holds for every intermediate state:

- **Addresses:** All of today's addresses (`#/workspace/library|knowledge|learn|scriptorium|cantorium|klasa/…`, `#/zawody`, `#/razem`, `#/piesn`, pages, widgets, links for seats and classes) open the same thing as before. They live in texts, QR codes, notifications and in the service. New addresses are added.
- **Learners:** Two pupils are learning in Science and Chemia right now. Answers, knowness, towers, ranks and the view stay unchanged, also in the learning-only shell (`LearnerShell`).
- **Pages and teaching:** Modules on pages, courses, classes, sessions, competitions, stories and laboratories of the old worlds keep running.
- **Formats:** All of today's JSON formats and templates can still be imported and exported.
- **AI access:** MCP tools, AI links and snapshots keep their names, inputs and outputs. New things are added.
- **Devices:** Offline copies, waiting answers and older Android versions keep working. New website with old service, and the other way round, as in `COGITA-WORLDS.md`, section 7.
- **Encryption:** Whatever is sealed today must stay readable. Never change what existing seals are bound to. The service stays blind: it sees no names, contents, prerequisites or learning states.
- **Migrations:** Applied scripts are never edited. New ones only add, they remove nothing. Extend `ck_library_kind` the way `0160_cantorium.sql` does.

The old worlds get no new features, only their new place.

---

## 3. How to work

1. **Read everything.** First `CLAUDE.md`, `README.md`, `documentation/ARCHITECTURE.md`, `COGITA.md`, `COGITA-WORLDS.md`, `LIBRARY.md`, `SCRIPTORIUM.md`, `WORK.md`, `CANTORIUM.md`, `MCP.md`, `JSON.md`, `OFFLINE.md`, `LOCALIZATION.md`, `world-map/ARENA.md`. Then the code of the five parts in `frontend/src/app` and `backend/Api`. Split the reading among subagents (see "Models and parallel work") and have them report files, contracts and traps.
2. **Measure the starting point.** Run `npm --prefix frontend run app:check`, `npm --prefix frontend run build`, `dotnet build recreatio.sln`, `Api.Tests` and `Kernel.Tests`, and record what already fails before you change anything.
3. **Write the inventory.** `documentation/orbis/INVENTORY.md`: every function, address, format and tool of the five parts, with its new place and its check. This is the list you use at the end to show that nothing is missing.
4. **Write the design.** `documentation/orbis/ARCHITECTURE.md` and `DECISIONS.md`: data model, storage, import formats, layers, the decision for each part. Check the design against sections 4 to 8 before you build.
5. **Build,** in this order:
   1. the new arrangement: menu, names, new addresses
   2. the core of Orbis as pure functions without React or a browser, with checks
   3. storage, layers, import and export
   4. one small sample region, from import to repetition, before you go wide
   5. map, tower, arena, tree, repetition
   6. Lexicon and the connections between the parts
   7. review log and AI access
   8. transfer
   9. cleaning up, guides, final check
6. **Keep the state.** Work on `main` (see "Working on main"), with a local commit after every finished package. `documentation/orbis/STATUS.md` says what is done, what is missing and what comes next. When your context runs short or the work is interrupted, you continue from there.
7. **Keep to the budget.** If the prompt names a usage limit, check it before every stage and before you start several subagents. When it is reached, finish the step you are in, commit, update STATUS.md and stop. Never leave the owner's folder in a state that does not build. Work so that every stage is useful on its own.
8. **You are done** when section 10 is met. What you did not manage or could not check, you say openly. No placeholders that look like finished features.

### Working on main

The owner works on `main` only and has no use for a second branch. He deploys from this folder at any time, also half-way through, to see how things look. `deploy.bat` and Visual Studio build the files as they lie in the folder, not the last commit. So:

- **This folder always holds a state that builds and works.** Make changes in temporary worktrees outside it, not here. Bring a package over only when it is finished and checked, in one step, and commit it at once. The worktrees are your own tool; the owner never has to deal with them, and you remove them afterwards.
- **Every commit can be deployed.** Everything that works today keeps working in it.
- **The website may be deployed alone.** Every commit must work with the service and the database that are running at that moment. Whatever needs a new service or a migration stays hidden by itself until these are there.
- **New parts can be seen by the owner, not by others.** Until a new part is finished, it stands behind one single switch, off by default, that the owner can turn on for himself. Remove the switch at the end.
- **STATUS.md begins with "Before you deploy":** what has to go first (which migration, service, website) and how to turn on the switch.
- **The owner commits in between.** Look at `git status` and `git log` before every commit. Never undo or overwrite his changes. Never rewrite history, and never force a push.

### Models and parallel work

The main session runs on Opus. It keeps the overview: design, decisions, contracts, merging and the final check. Give everything else to subagents and name the model for each one explicitly, because without that they inherit the model of the main session.

| Model | For | Not for |
| --- | --- | --- |
| **Haiku** | Finding and listing: where something is used, which addresses, formats and text keys exist, running checks and reporting only the failures | Judging, designing, changing code with side effects |
| **Sonnet** | Building with a clear contract: screens, forms, import views, check scripts, sample data, guides, translations | Encryption, storage format, the core calculation |
| **Opus** | The core of Orbis, storage, seals, layers, transfer, and an independent review of these parts by an agent that did not write them | Searching and routine work |

- **Contract first.** Before you split a stage, write its types, file borders and acceptance checks into the repository and commit them. Each agent gets exactly one package: goal, files it owns, contract, checks to run, and the form of its report.
- **In parallel** only what does not depend on each other and touches different files. As a rule three to five agents at a time. More agents save time, not tokens, because each one reads its own context.
- **One owner per shared file.** Routes, menu, locale files, `json.ts`, migrations and `Program.cs` are changed only by the main session, or by one named agent at a time.
- **Own worktrees** for agents that write at the same time. By default a worktree starts from `main` as it is on GitHub, without your local commits. Make sure it starts from the current local commit (setting `worktree.baseRef` = `"head"`, or `git worktree add`). Merge after every package, then check.
- **Short reports.** At most one page: what was done, which files, which checks passed, what is open. Long lists and logs go into a file, not into the report.
- **Read once.** What an agent has found out goes into `documentation/orbis/`, so that nobody has to read the same files again. `COGITA.md` has more than 370,000 characters; read it in sections, never as a whole in the main session.
- **Checks.** During a package only the checks that belong to it (`node scripts/check.mjs <word>`). The full run only once at the end of a stage, by one agent, never several at the same time.
- **Move up, do not repeat.** If a smaller model fails twice at the same task, give it to the next larger one together with what was tried.
- Do not start an agent for something you can do yourself in a few steps.

Reuse what fits: question types, slides, drawings, scenes, the import page (`cogita/importPage`), the format tree (`core/jsonTree.ts`), copies and seals, the drawing of the map and the picture of the arena. Worlds that build on each other already exist in a first form ("home" and "additions" in `cogita/worlds/`). Check how much of that holds.

---

## 4. Orbis: the rules

### 4.1 Structure

- A world has a language, an audience and a viewpoint. There are only regions and subregions; the world is the topmost region. A tower lies in exactly one region (P).
- Orbis must carry up to about 100,000 towers in roughly six continents. Today one tower comes with about 40 entries, which would make about 4 million. A collection is limited to 50,000 entries (`Library.cs`). So one entry per slide and question does not work here: storing, loading, importing, searching and the AI snapshot work per region or package.
- **Tower, part 1: explanation.** Core slides exist once (P). Beside them there are several entrances with prerequisites of their own. The path branches automatically by what the learner already has; the learner does not choose.
- **Tower, part 2: bridges.** A few voluntary slides that connect the tower with another one. They are offered until they have been seen, and they bring no new questions.
- **Height:** the smallest number of different towers needed beforehand in total. With several entrances the exact minimum cannot be computed quickly in general. Go from the bottom up, take for each tower the entrance with the smallest set, and count shared towers once (P).
- Height and position are computed once for everybody and stored. The author writes only content, prerequisites and covers. After a change, only what is affected is computed again.
- No circle in prerequisites, across all entrances, and no circle in covers.
- Stories, laboratories and lessons do not exist in Orbis yet. Leave room for them, do not build them. (Stories were ordered and built on 2027-01-02: [DECISIONS.md](DECISIONS.md), D112.)

### 4.2 Questions and groups

- Every question belongs directly to at least one group, also in several towers. There is no maximum. Every group has at least one question that depends on no other tower.
- **Direct:** The question tests the content of the tower. Its answers form the group's own knowledge. A wrong answer lowers the group.
- **Cover:** The question needs this knowledge only on the side. It adds a share, for example 60 percent. A wrong answer only drops this contribution to zero; the group's own knowledge stays. Small shares count too.
- Contributions of different questions are added. Covers across several levels are worked out into finished lists at import: shares along a path are multiplied. From a covered group onwards, only what all its independent questions cover in common counts further, with the smallest share. If the same question reaches a group along several paths, the largest share counts (P).

**Correctness.** An answer is stored once with the question, with time, answer and the place where it was given (tower, arena, tree, repetition, learning path). From it follows a separate value for every direct group:

- Known mistake: for each wrong answer the author states how much each group loses. The values need not add up to 100.
- Unknown mistake: every direct group loses `min(100 %, 2 / number of direct groups)`.
- Correctness = 1 − loss. It goes into the same calculation as any other answer.

### 4.3 Knowness

- A group's own knowledge: from all answers to its direct questions, with today's calculation (`cogita/knowness.ts`, `step` and `knownessAt`, including the adjustable spacing). After a mistake the earlier state partly returns, as today with 0.4.
- **Everything above 100 percent counts as 100.** Right after a correct answer the calculation gives 316 percent. That number only determines how long the knowledge stays at 100 and how it falls afterwards. What is shown, passed on and added is at most 100.
- Knowness of the group = at most 100 percent of: own knowledge + sum of (share × knowness of the covering question). Every term is already capped at 100 before that. So a cover of 30 percent never brings more than 30, not 95. Example: two questions cover a group by 60 and 40 percent. It stands at 100 until the first of the two questions falls below 100.
- The covering question has a curve of its own, only from its own answers.
- If the last answer was only partly right, cap first and then multiply by the correctness (P). Otherwise a group would still stand at 105 percent instead of 33 after a wrong answer to a question with three direct groups. From correctness 0.9 on, an answer counts as right, as today, that is as 100. Even out small rounding errors, so that three shares of one third each make 100 (P).
- From 100 percent on it is secure, below 100 due for repetition, below 30 a warning, below 10 no longer known.
- So a curve is flat first and then falls. It needs three numbers: height, how long it holds, and how fast it falls afterwards: `min(height, S / √(now − start))` (P).
- For each group three such curves are stored: own knowledge, fast-falling covers and slow-falling covers, nine numbers in total (P). In addition three dates: below 100, below 30, below 10. The dates are computed after every answer from the complete list and are therefore exact. The curves serve only for display and for choosing the next question.
- In a test with 2,000 random groups with 2 to 30 covers each, the display was off by at most about 6 percentage points in 95 of 100 cases. With a single curve for all covers, that is six numbers, it was 15. Each curve was fitted at two points, at 80 and 20 percent of its height. Check your implementation against this.
- Computing happens after an answer, never while loading. The visible region at once, the rest in the background. Always from the answers, never from the old numbers.

### 4.4 Winning a tower

One value per tower and world: **−1** fallen, **0** never conquered, **1** "You can go on", **2** "You know this tower", **3** "You are a specialist", with a star. There are two independent ways; the better one counts:

| Level | Arena | One moment |
| --- | --- | --- |
| 1 | at least 70 % of the groups right, corrections allowed | at least 70 % of the groups at 100 % at the same time |
| 2 | at least 90 %, at most one correction | at least 90 % of the groups |
| 3 | all groups right at the first try | all groups |

- In an arena round it counts how the answers were given, even if a group has sunk meanwhile. Groups that already stand at 100 percent at the start count as right (P). The moment always holds, also in the middle of the arena, after a corrected mistake, and for a tower one has never entered.
- Because every cover counts at most with its share, a single connecting question makes nobody a specialist. A group with a 60 percent cover still needs 40 percent from elsewhere.
- Answers on a tower's own learning path do not count for winning it.
- A won tower falls only when all its groups are below 10 percent. While it stands, its value only rises. After that it can be conquered again at any level (P).
- Wins are stored as entries of their own (time, level, way). If the app computes anew later, for example because the author changes a share, nobody loses a tower through it (P).
- When a tower falls, conquered towers above it stay. Open ones are not locked; the app only recommends refreshing.
- Dates of the tower: repeat from the earliest 100 date of its groups, warn from the latest 30 date, fall at the latest 10 date (P).

### 4.5 Being asked

**One rule for all ways:** Every tower in which a question stands directly lies in the chosen region or is already won. In the tree, the region is the set of its towers (P). Covers never lock.

| Way | Purpose | Order |
| --- | --- | --- |
| Tower | show this tower | all groups, at random, one to one |
| Region (arena) | conquer much at once | from the deepest question not yet shown quickly upwards, with growing influence the learner can see |
| Repetition | keep what was learned | from the top down, largest effect first |
| Tree | reach a goal | ask first, then explain |

- Influence = the knowness that a right answer still brings to all affected groups, up to 100 percent (P). Compute it anew after every answer.
- In structured subjects such as history it goes from the overview to the details.
- A repetition started from the start page, a centre or a tower contains only groups the learner has been asked about before.

### 4.6 The tree: reaching a goal

- A goal is a tower or a region to learn. It can be saved. Several goals stand together at the top of one tree, their prerequisites below. Every tower appears only once; lines show what builds on it.
- From level 1 on, a tower counts as a prerequisite already met, even if it was won only through covers. The tree shows what is really missing. In the tree 70 percent is enough everywhere; conquering belongs to the arena.
- **For each tower:** ask questions. When 70 percent of the groups are shown, go on to the next. When that can no longer be reached (with six groups, after two mistakes), the explanation comes, and then the tower once more. "I don't know this yet" leads straight to the explanation. What was already right keeps counting; only what is missing is asked, if possible with a different question (P).
- The app suggests an order and stays within one branch where possible (P), and the learner can go on somewhere else at any time.
- Presentation (P): state of each tower (done, possible now, later, not checked yet), finished branches folded, large goals shown as regions first ("Mechanics, 12 of 40"), and with several entrances the one with the least missing.
- **Repetition in the tree:** when the tree is opened, also after a detour elsewhere, and only for towers where fewer than 70 percent of the groups currently stand at 100 percent. First questions that refresh many groups at once, then only as many single ones as needed. After that, upwards without interruption.
- After about half an hour in the tree the app offers a repetition, if something is due, and only after the current tower (P).
- Before every repetition it says how many questions there are if everything is right. The app plays it through with nothing but right answers to find out.

### 4.7 Loading

| What | When |
| --- | --- |
| Skeleton: towers, regions, entrances, positions | always |
| Value and three dates per tower | always, about 1.2 MB for 100,000 towers |
| Numbers and dates of the groups, lists of covers | per region |
| Slides, questions, bridges | on entering, in packages of about 100 towers |

On opening, the place where one was last appears. The world map shows at once where something needs care, summed up per region from afar.

---

## 5. Layers, in all parts

- Structure: public, on it shared, on it private. Every layer has exactly one base; several may lie on one base, to any depth. Examples: basic knowledge → physics studies → physics studies in Kraków. Theology → Catholic or Protestant.
- An upper layer may **add** everything that is technically possible, also questions, groups, entrances and covers to towers of the base. It changes and deletes nothing below. Restrictions only where they are technically necessary.
- Whoever opens a world sees everything beneath it too. Whoever opens the base sees nothing from above. Siblings know nothing of each other. This matches "Public is the base" in `ARCHITECTURE.md`.
- Answers belong to the question and are stored once. Knowness, dates and tower values are computed separately for each world, and only when it is opened (P). Make sure that an answer to a private question cannot be recognised in the public base.
- Towers of the base keep their place on the map in every world (P).
- **Deleting or changing in the base:** Beforehand the app checks all areas of the author and shows where something builds on it. The author can fix it, or delete or change anyway. Whoever builds on another person's world gets a message on opening it.
- If the tower is missing, it is gone above as well, with everything attached to it, until the problem is solved. What the author of the upper layer added stays stored with that author, and so do the learners' answers. After a mere change everything stays visible and is only reported for checking. The author of the base learns nothing about private worlds on it (P).

---

## 6. Lexicon, connections, review log

**Lexicon.** Entries have a short, exact definition for people at home in the subject, independent of any world. There may be several Lexica, also on the same field from different viewpoints, and one Lexicon may be multilingual. New is the **thought**: one statement with any number of sources, each with its exact place and role (supports, contradicts, explains) (P).

**Orbis and Lexicon.** Orbis explains at length, for learning, and builds on the definition. One world may use several Lexica; every reference names its own (P).

**Orbis and Bibliotheca.** Directly when exactly this passage is meant, for example a quotation on a slide. Through the Lexicon when the source supports a thought that holds without the slide too.

**Direction.** New references go from Orbis into the Lexicon and the Bibliotheca, from the Lexicon into the Bibliotheca, from the Scriptorium into all of them (P). Today's references in other directions stay valid. Back references are computed, not stored. Public things may point only at public things.

**Review log.** It records what was checked when, by whom, with what result and at which state of the content. It serves authors and AI agents.

- Content stays read-only over MCP; changes come as JSON imported by the author. Agents may write directly into the review log, through four tools: read, take over, record, message (P).
- Permission to write into the review log is given explicitly for each access. Existing accesses stay read-only (P).
- Entries are only appended. An area is free, in progress, waiting for import, or imported. The service grants a reservation only once, without knowing the content (P).
- Nothing happens automatically. The app shows what has changed since the last check, also when a Lexicon entry has changed that a tower builds on. The agent decides. Messages from other agents are hints, not orders.
- Every area has its own review log with the same reading rights as its content. Human and AI are counted separately (P).
- Entries are sealed like everything else. Set out in DECISIONS.md how an agent can write without the service being able to read permanently.

---

## 7. Import and transfer

**Import.** It should be equally easy to understand for people and for an AI.

- All new formats share the same head: format, version, part, collection, the state the document is based on. After that each part has its own small format instead of one big format for everything.
- Orbis is imported per region or per tower. In the JSON a tower can be read as a whole: prerequisites, entrances, slides, groups, questions with their mistake table, covers, bridges. Computed values never stand in it.
- Lasting names instead of numbers. The same import twice changes nothing the second time. Fields that are not named stay; deleting is always explicit.
- One import page for all parts. It recognises the format itself, shows in plain words what is new, changed and deleted, and saves all or nothing. Every error names the place, the reason and what to do.
- If a document belongs to the other structure, the import refuses it and says where it belongs. If the content has changed since the stated state, it warns.
- The whole stack of layers is checked: circles, missing targets, groups without an independent question, incomplete entrances.
- Guide, example, `list_import_formats`, `get_import_format` and `check_import` come from the same source as the import itself. The new and the old structure have separate guides.
- The Orbis guide explains how good connecting questions are built: ask for why, consequence, order or comparison; solvable only with everything that is covered; every wrong answer stands for one particular misconception; answers of equal length and equal plausibility; the greater the influence, the harder to guess. Forms: choice, ordering, matching, calculating with intermediate steps. It also explains what happens when a question stands directly in very many towers.

**Transfer.** For every part you rebuild, and for earlier worlds into Orbis:

- A trial run shows what goes where, what cannot be transferred and what a person has to decide. It changes nothing.
- The real step happens only on an explicit click, all or nothing, and can be undone. Afterwards the old remains readable.
- Names, references and addresses then lead to the new place.
- An earlier world becomes an Orbis JSON as a draft, because covers and mistake tables have to be checked by somebody. A mapping from old question to new question is stored with it. Learning states are not transferred.

---

## 8. Cleaning up and usability

- Every part gets clear borders: core calculation, storage, import and interface are separate. Shared things exist once, not in every part.
- In the five parts, clean up what you touch: duplicate helpers, dead files, misleading names. Remove only what provably nobody uses any more, stored data included. Moving and changing belong in separate commits. Many check scripts read source files by their path.
- `documentation/COGITA.md` has grown very long over time. Write short documents of their own for Orbis and bring `ARCHITECTURE.md` up to date.
- The same thing has the same name everywhere: in the interface, the import and the guide. Every page has one main task and shows the next sensible step. Rare things stand under "More".
- All texts in English, German and Polish through `t()`, movements only by the rules M1 to M9 and W1 to W12, code and repository documentation in English.
- Everything must be usable on a phone.

---

## 9. What is still open

The owner decides these later. Build so that both answers stay possible:

- whether answers from stories count for winning, once stories exist in Orbis
- which earlier knowledge bases belong to the Lexicon as a whole and which are split
- which towers from Science and Chemia are taken over
- what a person checks in addition to the agent, and how wrongly entered covers are noticed

You solve syncing between devices yourself: answers and wins are merged, everything else is computed from them.

---

## 10. Done means

1. Every line in INVENTORY.md has been checked and works as before. No check fails that passed at the beginning.
2. The five parts stand under Cogita, with new addresses, and every old address leads to the same place.
3. A sample world with at least two regions, several entrances, a bridge, direct connecting questions, covers across two levels, a Lexicon and a second layer can be imported, learned, conquered, repeated and exported again.
4. Check scripts cover at least: the loss `2/n` and the mistake table, knowness and dates, both ways of winning at all three levels, the cap at 100 percent, falling and conquering again, the choice of questions in all four ways, stopping at 70 percent, a tree with several goals, layers, deleting in the base, importing twice, refusing the wrong format.
5. A test with 100,000 artificial towers runs. Time and memory for loading, the map, one answer and the import of one region are measured. Say on which device. What was measured only on a computer is no proof for the phone.
6. The transfer is shown with invented data, as a trial run and in full, including undoing it.
7. The final report `documentation/orbis/REPORT.md`, in German and at most two pages: what changes for the user, what was extended or rebuilt in each part and why, all proposals (P) the owner should confirm, what is unfinished or unchecked, and the exact order of the steps the owner has to carry out himself (migration, service, website, app).
