# Cogita: layered learning (base, narrative, class, worksheets) — owner's specification (2026-12-11)

Kept verbatim as the owner gave it. One deviation is fixed in advance: the notes it asks for in `docs/cogita-layers/` live in
`documentation/cogita-layers/` — `docs/` is the committed build of the live site and is never written by hand.

Implement the complete feature described below in one pass: data model, import/export format, storage, runtime (scheduling and knowledge state), UI, quality checks, MCP server documentation and tests. Do not stop to ask questions. Where something is underspecified, choose the simplest solution that fits the existing architecture, and record every such choice in `documentation/cogita-layers/DECISIONS.md`.

## 0. Before you write code

1. Explore the codebase and find how these existing concepts are implemented: knowledge bases (Cogita worlds), kinds and entries, towers (topics, e.g. kind "Temat nauki"), story units and slides ("Jednostka opowieści", "Slajd opowieści", "Część opowieści", "Linia (opowieść)"), questions and their forms, variant groups, flows, question paths, revisions (strategies, `filter.when`, knowness bands), the `implied` knowledge settings, the world map / landscape views (`style: "world"`), class-related fields (a view already carries `forClass`), class questions (`use: "lesson"`, asked as `predict`), encrypted storage of user data, the AI snapshot, the import/export format `recreatio.cogita.course`, the import preview and `check_import`, the world checks (`get_world_checks`, guide `guide-good-world`), and the MCP server tools and guides (`get_import_format`, `get_knowledge_setup`, etc.).
2. Write `documentation/cogita-layers/DESIGN.md`: a short design note that maps every concept in this prompt onto existing code, names the files you will change, and lists the new entities and fields. Reuse existing mechanisms wherever they fit; add new ones only where nothing fits.
3. Then implement in the order of section 9.

## 1. The core idea

A world has one shared core: **towers** (topics) and **question groups** (variant groups) inside them. Several **layers** are different ways through the same core. All layers point at the same towers and the same question groups, and all of them feed one knowledge state.

- **Base layer**: the existing world. Precise and close to hierarchical: every piece of information has a slide, an explanation, and defined help after specific mistakes (error tags, help slides). It is the fallback for everything: whenever a learner fails in another layer, help comes from the base layer.
- **Narrative layer**: stories, podcasts and films that carry the learner through many towers in one go, with optional checks along the way.
- **Class layer**: a person leads a session, presents topics and links them to questions. Build a first, minimal version (section 5); it will be refined later, so keep it extensible.
- **Worksheets**: printable task sheets (e.g. physics "Misja ISS"). The printed sheet is the primary form; its place in the world is an addition (section 6).

Layers never copy base content. They reference it by lasting names (`@…`).

## 2. Knowledge model (applies to every layer)

1. Knowledge state is kept **per question group**. Every question belongs to a group; an ungrouped question is a group of one (keep current behaviour for those).
2. Every question gets a **context scope**: `base` (default, all existing questions), `narrative`, `worksheet` or `class`.
   - `base` questions behave exactly as today (towers, conquest, revisions, reviews, implied knowledge).
   - Context-bound questions (`narrative`, `worksheet`, `class`) are full members of their group. A correct or wrong answer to them counts for the group exactly like an answer to any other member.
   - Context-bound questions are **never asked outside their context**: no revision, review, conquest run, spot check, placement test or random pick may schedule them. They appear only inside the episode, worksheet or class session that owns them.
   - A context-bound question must name its owner (episode, worksheet or session) and must belong to a group that has at least one `base` member, so the knowledge it builds can later be reviewed in the base layer with other data.
3. Typical use: the story asks a concrete case (the rocket, the ISS crew, the named character); the base layer asks the same principle with other data (a lift instead of a rocket). Credit flows between them through the group.
4. Story questions may have surprising outcomes (predict first, then the story shows what happens). They are still graded if they have a correct answer; a question with no correct answer is a class/lesson-style question and does not affect knowledge state.

## 3. Narrative layer

### 3.1 Entities

- **Episode**: one story, podcast or film. Fields: name, kind (`audio`, `video`, `story` = text/slides only), description, the towers it touches, an ordered list of segments, and checkpoints.
- **Media** may be built in two ways, both must be supported:
  - **Segmented**: many short files (e.g. 1–1.5 minutes each) played back to back as one continuous stream. Each segment can carry its own links and can be followed by a checkpoint.
  - **Single file with markers**: one long file plus **markers** at timestamps (second precision). A marker says what the content at that moment refers to: towers, question groups, slides of the base layer.
- **Marker / segment links**: each segment or marker may reference towers, question groups and base slides. These links are used for (a) choosing checkpoint questions, (b) sending the learner back to "listen again from 14:20" after a wrong answer, (c) consistency checks when the base layer changes.
- **Checkpoint**: a point suggested by the author (after a segment or at a timestamp; e.g. after 5 or 15 minutes; the interval depends on the episode). It lists the question groups whose knowledge the learner should have by now (by default: everything linked since the previous checkpoint).
- **Narrative questions**: context-bound questions (scope `narrative`) owned by the episode. They can also be placed at a timestamp inside the story, not only at checkpoints.

### 3.2 Runtime behaviour

1. At a checkpoint the learner chooses: **"Check what stuck"** or **"Keep listening"**. Checking is an offer, never forced.
2. If the learner checks: ask the checkpoint's groups in order. For each group use the episode's narrative variant if one exists, otherwise a `base` member of the group.
3. If the learner keeps listening: the unasked groups are **carried forward** in order. At the next checkpoint the pending groups come first, then the new ones. At the end of the episode everything still pending is offered as one closing check. The pending list is the knowledge the learner should have after the episode so far; persist it per learner and episode, so it survives closing the app and resumes in the next session.
4. After a wrong answer: show the base layer's help for that question (explanation, help slide, error-tag help) and offer "listen again" from the linked marker or segment.
5. Playback must work well on a phone: resume position, background audio where the platform allows, playback speed, offline when the world is available offline (follow the existing offline setting).
6. Listening alone gives no knowledge credit. Only answers do. You may expose "heard" as progress information.

## 4. Media storage

1. Media files are stored internally on our own storage, **encrypted like all other user data**. Reuse the existing encryption and key handling; do not introduce a second scheme. No external links as the storage mechanism.
2. Support chunked upload and streaming/range playback of encrypted files (decrypt on the fly; do not require the whole file in memory). Segmented episodes may simply be many small encrypted files.
3. Media participates in export/import: the course export references media by lasting name; the media itself travels in the same package mechanism the project already uses for files/assets, or add one consistent with it. Imports must validate that every referenced media item exists and is readable.
4. Store duration and basic metadata at upload so markers and checks can be validated without decoding.

## 5. Class layer (minimal first version)

1. A **class session** (lesson) is an ordered list of items a person presents: base slides or whole story units of a tower, narrative episodes or parts of them, worksheets or their phases, and class questions (votes, predictions; `use: "lesson"`).
2. Every presented item links to towers and question groups, so the session is "presented topics linked to questions".
3. Build a presenter view (one item at a time, the presenter advances) and, if the project already has a class/participant concept (see `forClass`), attach the session to it; otherwise model the session so a class can be attached later.
4. Class-scoped questions (scope `class`) follow the rules of section 2. Answers given in class count for the group of each participating learner only where the app can identify the learner; anonymous votes never affect knowledge state.
5. Keep this layer small and clearly separated; document in DECISIONS.md what was left for later.

## 6. Worksheets

1. The **worksheet is the primary form**: it must render as a clean printable document (A4, print CSS and PDF export using the project's existing document/PDF path). Its place in the world is a secondary view of the same source.
2. One source, two forms: the same worksheet definition produces (a) the print version and (b) an interactive version inside the world (phone-first). Nothing is authored twice.
3. Structure (based on the example "Misja ISS", physics, 7 phases): title and framing story, shared data for the whole sheet (constants and given values all phases use), an ordered list of **phases**, each with a purpose (`review`, `core`, `application`; shown as colour in print and in the app), tasks, and optional hints.
4. Each task links to towers and question groups. A task in the interactive version is a context-bound question (scope `worksheet`) in a group with base members, per section 2.
5. Answer entry in the interactive version must not be tedious:
   - Multi-step tasks ask for **intermediate values** step by step, then the final value; each step is checked separately so help can target the failing step.
   - Optional **formula choice from building blocks** instead of typing formulas.
   - Final answers are a number plus a unit. Grading tolerates rounding within a stated tolerance, equivalent units (km vs m, prefixes) and reasonable significant figures.
   - Optional **self-check**: the learner solves on paper, enters only the result, then compares the work with the model solution.
6. The print version contains answer spaces; an optional answer key (model solutions, intermediate values) prints separately.
7. Worksheets can be placed on the world map and in question paths like other places, and can be used as items in class sessions and referenced by episodes (a story wrapped around a worksheet).

## 7. Quality checks (world checks)

Principle: a check must fire only when the learner's experience actually breaks or a rule of the guide is broken. Intentional structures of this design must never be reported as errors.

1. **Stop false positives**:
   - Context-bound questions are not "questions belonging to no tower" and not "untaught" when their group has a base member inside a tower; they are not "flash questions" because of their scope.
   - `map.cardsWithoutSlide` (currently one info finding per tower, e.g. 233 in Science): questions in a group are taught by the slides of their tower's story unit as a whole; a group does not need a slide that answers each question directly. Report only towers where no slide in the tower's unit precedes the group at all, and aggregate the rest into one world-level info line at most.
   - Review the other existing codes (e.g. `map.lineStartsMid`) against this principle; where a code produces findings in the hundreds for a structure the guide allows, narrow it or aggregate it, and document the change.
2. **New checks** (choose weight: `must` if the app cannot work as intended, otherwise `should` or `info`):
   - context-bound question without owner, or not in a group, or in a group without any base member (`must`);
   - marker beyond the media duration, segment or media missing or undecryptable (`must`);
   - checkpoint with no groups, or groups not linked anywhere earlier in the episode (`should`);
   - segment or marker without any link (`info`);
   - episode, worksheet task or session item linking a tower or group that no longer exists (`must`);
   - base change after an episode/worksheet was authored: a linked group lost members or a linked tower changed substantially (`should`, so authors re-check the story).
3. Add tests with fixtures that assert both: the new problems are found, and the intentional structures produce no findings.
4. Messages in pl, en and de, like the existing ones.

## 8. MCP server and import format

Existing worlds will be migrated by AI through prompts using the MCP server, not by an automatic migration. Therefore the server must explain the new structure completely.

1. Extend `recreatio.cogita.course` (import and export) with episodes, segments, markers, checkpoints, media references, worksheets (phases, shared data, tasks, answer schema with tolerances), class sessions, and the question field `scope` (+ owner). Existing exports must import unchanged and behave as before (default scope `base`).
2. `get_import_format`: document every new element with field meanings and a complete small example; add a guide (e.g. `guide-layers`) explaining the layers, the knowledge model of section 2, when to use which layer, and **how to migrate an existing world**: how current story units, story parts and lines ("Jednostka opowieści", "Część opowieści", "Linia (opowieść)") map onto the base layer vs. the narrative layer, how to turn a concrete story question into a context-bound variant of a base group, and what to leave unchanged. Update `guide-good-world` and the world-map guide where they are affected.
3. `get_knowledge_setup`: add sections for episodes, worksheets and sessions (with paging like the others) and show `scope` and owner for questions.
4. `check_import`: validate the new elements with the same rules as section 7 so problems are found before import; report media that the package references but does not contain.
5. `get_world_checks`: expose the new and changed codes, with fix hints.
6. Media upload for AI-prepared imports: reuse `start_upload`/the browser upload path for media files, encrypted at rest.

## 9. Implementation order and finish

1. Data model and migrations (scope + owner on questions, episodes, segments, markers, checkpoints, worksheets, sessions, media metadata).
2. Encrypted media storage, upload, streaming.
3. Knowledge model and scheduler: context-bound questions credit the group and are excluded from every scheduler outside their context; carried-forward checkpoint queue persisted per learner.
4. Import/export and `check_import`.
5. UI: narrative player with checkpoints and "listen again"; worksheet print view and interactive view with staged answers and tolerant grading; minimal class presenter view; authoring screens consistent with existing editors.
6. Quality checks (section 7) with tests.
7. MCP server documentation and tools (section 8).
8. Run the full existing test suite and fix regressions. Existing worlds (e.g. Science, Pismo Święte, Literatura) must load, schedule and check as before, apart from the intended reduction of false-positive findings.
9. Finish with `documentation/cogita-layers/SUMMARY.md`: what was built, where, how to try it (a tiny sample world with one episode, one worksheet and one session, included as a fixture), and the open points for the class layer.

Follow the project's conventions for code style, i18n (pl, en, de), naming and lasting names. Keep everything backward compatible.
