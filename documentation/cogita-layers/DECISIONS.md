# Cogita layers — decisions where the spec is open

Numbered; [DESIGN.md](DESIGN.md) refers to them as D1…. Added to while building.

1. **Notes live in `documentation/cogita-layers/`, not `docs/cogita-layers/`.** `docs/` is the committed build of the
   live site (GitHub Pages) and is never written by hand; the spec's own header already records this.
2. **No database migration.** Episodes, worksheets, class sessions and media metadata are new doc kinds of the base
   (sealed entries in `app.library_entry`), media bytes are `app.library_file` rows with files on disk, learner state is
   the existing `position` batch. Nothing the service must read was added, so no table or column is needed.
3. **Scope lives on the question, owner is a reference to a doc.** `"scope"` and `"owner"` are question keys; the owner
   is stored as the doc id and exported as `@name`. A template card is always `base`.
4. **One choke point: `CogitaLibrary.cards()` leaves context-bound cards out**, and `lib.contextCards(owner)` gives them
   to their own player only. Group knowledge still merges their answers through `Card.bound` in `variants.ts`. A second
   guard covers flows that name a question directly (`contentOfLibrary`, `storyRun.tsx`).
5. **Media key = HKDF of the area epoch key per file** (`recreatio:v1:media-file:<fileId>`), pieces in the RCP2 layout of
   file links (AES-256-GCM, 4 MiB, AAD per piece with a last-piece flag). Same keys and cipher as all library data; the
   narrowing lets the service worker hold a key that opens one file, never the area.
6. **Streaming through a service worker** (`media-sw.js`, built from `src/mediaSw.ts`) that answers range requests by
   fetching and opening only the covering pieces. Without a service worker: whole-file decrypt up to 100 MB, beyond
   that a message. MediaSource was rejected (needs fragmented MP4/WebM, i.e. re-encoding at upload).
7. **Per-file limit 500 MB for pieced media; the library quota (2 GB) is unchanged.** Long films belong in segments;
   raising the quota is an owner decision, not a code one.
8. **Both media ways, one model.** Segmented = a `media` per segment, played back to back; single file = the episode's
   `media` plus markers; segments without media on a single file are chapters with `from`/`to`. An episode never mixes
   per-segment media with a whole-episode file.
9. **Times** are seconds (number) or `"m:ss"` / `"h:mm:ss"` text in JSON, stored as seconds, shown as `m:ss`. Second
   precision, as asked.
10. **Default checkpoint groups** = all groups linked by segments/markers (and questions placed) after the previous
    checkpoint up to this one, in first-link order, without duplicates.
11. **The pending queue is derived, not stored as a list.** The episode position (`flow: "episode:<id>"`) keeps heard
    items and asked groups as only-growing sets (`visited`, `chapters`), so the existing monotone merge of positions
    syncs it across devices; pending = linked-and-passed − asked-since-last-linked, in order. A group linked again after
    it was asked becomes pending again.
12. **Variant at a checkpoint**: the episode's own narrative member of the group when it has one, otherwise the base
    member `pickVariant` chooses (never answered → last wrong → oldest). Never another episode's narrative member.
13. **Timed narrative questions pause playback**; skipping one leaves its group pending like „Keep listening”.
14. **„Listen again”** jumps to the latest marker or segment start before the current time that links the failed
    group (or the question's tower); without one, to the start of the current segment.
15. **Worksheet answers are ordinary questions** (`scope: "worksheet"`, owner = the worksheet) referenced by the task's
    steps, final value and formula; print and app read the same questions. The worksheet stores only structure,
    shared data, hints and the model solution, so nothing is authored twice.
16. **Shared data is shown, not injected.** The table of constants appears in print and app; questions keep their own
    numbers (generated `params` stay possible). Injecting values into prompts was left out to keep one grading path.
17. **Significant figures**: optional `sigFigs: [min, max]` on number questions; out of range = wrong with a note,
    absent = no check. Equivalent units use the existing quantity conversion (`core/quantities.ts`); rounding uses the
    existing `tolerance`/`relative`.
18. **Formula from building blocks = the existing `build` question form**; no new answer type.
19. **Self-check** = the learner enters only the final value, then the model solution and intermediate values are
    shown; the grade is the final value's grade.
20. **Print = the browser's print to PDF** from an in-app print view (`@page A4`, `@media print`), like the mass sheet
    and liturgy export; no PDF library. The answer key is a separate print view.
21. **Worksheets and episodes are not new places on the world map.** Towers stay the only places; a tower's panel lists
    the episodes and worksheets linking it, and question paths get steps `{worksheet}` / `{episode}`.
22. **Background audio relies on the web platform** (HTML media + Media Session API); no native Capacitor plugin in this
    version.
23. **Offline media follows `settings.offline`** of the base: sealed pieces cached in Cache Storage, never plain bytes.
24. **„Heard” is progress only** (shown per episode), never a mark or knowledge credit.
25. **Episode questions without a correct answer** (predictions in a story) are shown and never recorded, as in flows.
26. **Class session = new doc kind `classsession`** with its own presenter, kept apart from Homer units (`unit`), which
    already run multi-lesson stages; a later version may compile sessions into units.
27. **Class answers count only for identified learners** (account or class link), through the existing lesson-vote path;
    anonymous votes and projector answers never touch knowledge state.
28. **Left for later in the class layer**: per-student live dashboards for session items other than questions, timing per
    item, editing during the session, homework from a session, groups, printed hand-outs per item, sharing sessions
    between bases, and attaching a session to a class without starting a live lesson.
29. **Media export decrypts** into the ZIP: the export is the owner's own copy, as with today's JSON export; the package
    is store-only ZIP (no ZIP64, under 4 GB).
30. **AI-prepared media is sealed only in the owner's browser.** `start_upload` accepts a ZIP so `check_import` can list
    missing media; the bytes go into Recreatio only when the owner imports the package in the app (or BrowserUrl).
31. **„Base changed after authoring”**: each episode/worksheet/session keeps `_authored` (member count per linked group,
    hash of the card set per linked tower) from its last save; a lost group member, or a tower whose card set differs
    by at least 25 %, gives `layer.baseChanged` (should). Saving the item again (after review) renews the stamp.
32. **„Undecryptable” media** is reported where it can be known: the app probes each media head; the service knows only
    whether the file row exists (`layer.mediaMissing`); `check_import` knows the package contents.
33. **`map.cardsWithoutSlide` per group**: a tower is reported only when, for some question group (a question without
    group is its own), no slide of the tower's story unit comes before any of its cards; all other towers are summed in
    one world-level info line.
34. **`map.lineStartsMid`** is reported only when the mid start is on a main way (help steps reached only from wrong
    answers excluded, as `dobry-swiat-AI.md` already tells authors); the remainder becomes one aggregated info line.
35. **Codes of the new checks** are prefixed `layer.`; texts in `worldChecks.json` (en/de/pl), fix hints included.
36. **Format text lives in its own module** (`layers/layersFormat.ts`, part „Warstwy”) called once from
    `courseDescription`, so the import package and the MCP package never edit the same function.
37. **Context-bound question rules are errors on import** when they make the app misbehave (no owner, owner of the wrong
    kind, no group, group without base member, links to nothing, marker past media end); the rest are warnings — the
    same weights as the world checks (`must` = error).
38. **A base flow step naming a bound question** is skipped at play time and reported (`layer.boundInBaseFlow`, should).
39. **Existing exports import unchanged**: absent `scope` = base, absent lists = nothing. A re-export of an old base
    differs only by the new empty lists (`exportCourse` writes one list per doc kind, as for `paths`/`units`); question
    data gains no keys.
40. **`use: "lesson"` stays as it is.** Lesson votes without a correct answer need no group; `scope: "class"` is for
    graded class questions that must count for their group.

Added while building P0 (DESIGN.md §9 „P0 as built"):

41. **`Card.scope` is absent for base questions** (never `'base'`), so every existing card keeps exactly its shape.
42. **`cards()` returns `{cards, problems, context}`**; `contextCards(owner?)` without an owner lists every bound card —
    for checks and the AI snapshot, never for asking.
43. **A bound question gets no template cards.** Template cards are always base (D3); a template over the kind
    `question` would otherwise ask a bound question outside its context.
44. **Topic weight of a group = 1/n over the base cards** (`groupSizes`), not over all members incl. bound ones: a topic's
    knowness after a bound answer equals that after the same answer on the base member.
45. **A group's bound members are members of the group in every context** — another episode's bound answer credits the
    group too (only the asking is per owner, D12).
46. **`BaseHelp.tsx` became `BaseHelpPanel.tsx`**: on Windows' case-insensitive file system it collides with `baseHelp.ts`.
47. **The question key `owner` is a plain line holding the doc id**, not a reference field (references point at entries,
    not docs); the import resolves `@name` → doc id and the export writes `@name` (P5).
48. **Layer tabs**: `odcinki`, `arkusze`, `zajecia` under „Więcej" of the Nauka for writers; readers see `odcinki` and
    `arkusze` only when the base has episodes / worksheets.
49. **Answers in context never carry `about`**, so they never become page cards (`answeredCards`); they count through the
    group alone.

Added while building P4 (class layer, `cogita/classSession/`):

P4-1. **What an item links is derived, never stored** (`sessionModel.ts` `itemLinks`): only the item's own `towers`/`groups`
    are saved. Slides → the units (towers) of the flows that show them + the groups of the questions that explain them;
    a flow range (`from`/`to` step ids, inclusive, in graph node order) → the flow's unit + its slides and question steps in
    the range; an episode range (`from`/`to` segment ids) → those segments' links and slides, the markers inside the range's
    time span (only when the segments are chapters with `from`/`to`), the questions placed after/inside them; the whole
    episode adds its `towers`; a worksheet phase → its tasks' links + the groups of their step/final questions; a question →
    its group (an ungrouped question links no group). Towers are shown as entry ids, own `@name`s resolved.
P4-2. **The presenter pages**: a `slides` item has one page per slide, a `flow` item one page per slide of its range (question
    steps of a base flow are not asked on the projector — they stay base questions); episodes and worksheets use
    `EpisodePlayer` / `WorksheetRun` with `mode="present"`; keys ←/→, PageUp/PageDown, Space, swipe on slide items, full screen.
P4-3. **Three ways through a session**: (a) the projector (`…/zajecia/<id>`, `present`) — nothing is recorded, said on
    screen; (b) „Przejdź samodzielnie” (`…/zajecia/<id>/sam`, `learn`) — the signed-in learner answers the class questions
    himself, recorded with `via: "class:<id>"`; (c) „Start z klasą” — an ordinary lesson (`lessonApi.createLesson` →
    `sessionCore.createSessionFrom`) in the session's `forClass` (else chosen; same class list as the lesson planner,
    `useLeadAreas`) whose parts are the session's class questions (`lessonPartsOf`: consecutive question items = one
    „questions one after another” part, max 40, tower = first linked tower). Votes then go the way of every lesson: the
    participant's `LessonPlay` records only with a learner, only round 1, never a prediction — anonymous votes never
    (`countsForKnowledge` states the same rule for (a)/(b) and is tested).
P4-4. **A question without a correct answer has no card**, so it is shown as a vote on the projector (prompt + options) and
    never sent to a live lesson part (a part takes card keys) and never recorded.
P4-5. **Need for P7 — `lesson/LessonHost.tsx` (not owned by any layer package, so not edited by P4)**: the host looks up the
    keys of a question part in `lib.cards('flow').cards`, which holds base cards only, so a `scope: "class"` question of the
    session is silently skipped in the live lesson (base `use: "lesson"` questions work). Fix: look up question-part keys
    (`QuestionsRound` `list`, and `toOpen`'s card) also in `(await lib.cards('flow')).context` filtered to
    `scope === 'class'` — NOT by adding them to the `cards` passed to `contentOfLibrary` (that list feeds `cardsOf` of
    flows). The participant side needs nothing: it records the `reveal.card` it receives.
P4-6. **Class questions are authored in the ordinary question editor** (context `class`, owner = the session id, which the
    session editor shows); the session editor picks questions, it does not create them.
P4-7. **Readers**: the `zajecia` tab is for writers (D48); the routes `…/zajecia/<id>[/sam]` work for anyone who reaches
    them. A list of sessions for class members (from the class page) is left for later.
P4-8. **Also left for later (extends D28)**: streaming non-question items (slides, episode ranges) to students' devices
    during a live lesson; a per-item „predict” flag for class questions; creating class questions inside the session
    editor; compiling sessions into Homer units; a second device as a remote for the projector; resuming the projector
    at the last item; drag-and-drop ordering (now ↑/↓).

Added while building P2 (Narrative layer, `cogita/episode/`):

P2-1. **Heard and asked live in `chapters`, not in `visited`.** `mergePosition` keeps the newer `visited` but unites
    `chapters`, so the only-growing sets of D11 are chapters: `p:<event>` (passed: `seg:<id>`, `mk:<id>`, `q:<n>`,
    `cp:<id>`) and `asked:<group>@<event>`; `visited` mirrors the heard segments/markers for readers. `step` is
    `<segment>@<seconds>` (`@end` after the segment, `@-1` before its start).
P2-2. **„Asked since last linked" by event**: an asked mark names the latest passed event that linked the group when it was
    asked; a later link (a higher event in listening order) makes the group pending again (D11). A mark naming an event
    that no longer exists counts as „before every link".
P2-3. **Due = passed checkpoints' groups + groups of passed timed questions** (a skipped question keeps its group due, D13);
    at the end everything the heard items linked. Only *heard* items count: a jump (seek beyond ~3 s × speed) passes
    nothing in between, so skipping ahead neither marks heard nor raises checkpoints. Groups that have no askable
    variant (no own narrative member and no base member) are left out of offers.
P2-4. **Placement**: a checkpoint/question with `after` sits behind everything of that segment; `at` is a time on the
    whole timeline (cumulative over segment media, or the single file's time); neither, or `at` in a `story` episode,
    puts it at the end. Markers and `at` are ignored for `story`. Ties at the same moment: segment start → marker →
    question → checkpoint.
P2-5. **Prompting only once**: a checkpoint or timed question raises its sheet only the first time it is passed; after a
    rewind it is passed silently. „Sprawdź teraz (N)" offers the pending groups at any time.
P2-6. **The position is kept** at every passed event and at most every 15 s while playing (`keepPosition`, monotone),
    forced on leaving; `present` and a learner-less `learn` keep nothing and record nothing (said on screen).
P2-7. **Speed** is left to P1's `MediaPlayer` (per device, 0.75–2); the episode passes no `rate`. A time step of more than 6 s
    between two time updates counts as a jump (enough for speed 2).
P2-8. **Prefetch** of the next segment calls P1's `mediaSource` for it and releases the handle when the segment changes.
P2-9. **Route** `…/learn/<base>/odcinki/<id>/edytuj` = the episode editor (writers); new episodes start as kind `story`
    with one part so they play at once. The editor uploads media through P1's `uploadMedia` and saves a `media` doc.
P2-10. **Stamp on save (D31)**: the editor saves `_authored: authoredStamp(lib, 'episode', data, id)` (P5's function), so
    „Save” after a review renews the stamp of `layer.baseChanged`.

Added while building P3 (Worksheets, `cogita/worksheet/`):

P3-1. **Significant figures** (D17): counted on the typed mantissa (`7,60·10⁶ N` → 3); with a decimal separator exact,
    without one trailing zeros are open (`7600` → 2–4) and the answer passes when the ranges overlap. A value within
    tolerance but outside `sigFigs` is wrong with a note and correctness 0.5 (`near`) — the physics was right. `sigFigs`
    is not part of the card fingerprint (changing it keeps the learner's marks). Equivalent units need nothing new: a
    number question with a `unit` already compares in SI within its quantity (`guessKind`, `core/quantities.ts`).
P3-2. **Worksheet progress = the position `worksheet:<id>`** (as episodes use `episode:<id>`): `visited` = finished task
    ids, `step` = the next open task, `done` once every answerable task of the whole sheet is finished (a phase played
    alone in a class session never finishes the sheet). Monotone through `mergePosition`; nothing else is stored.
P3-3. **Question-path steps `{"worksheet": …}` / `{"episode": …}`** are read into `QPath.layerSteps` (with `at` = map steps
    before them), apart from `steps`, so the map code (plans, signs, lengths, lesson plans) is unchanged. They are never
    planned on the map (not places); a step is done when its position (`worksheet:<id>` / `episode:<id>`) is `done`, and
    the path is done only when they are. The value is the doc id — the import should resolve `@name` there (P5); a
    missing doc is not yet reported by `pathProblems` (left to `layer.linkGone`).
P3-4. **D21 placement**: the tower panel of the world map lists the worksheets/episodes whose links name the tower
    (`worksheet/LayerLinks.tsx` `TowerLayers`), the path panel lists the path's layer steps with their state
    (`PathLayerSteps`); both are links into `arkusze/<id>` / `odcinki/<id>`. Two one-line inserts in `WorldLandscape.tsx`.
P3-5. **Running a task**: formula (if any) → intermediate values → final value, each a `ContextQuestion` (base help after
    a wrong answer); after a wrong step the run goes on with the correct value the card shows — a stage is answered once
    (no retry that would record twice). The summary shows every stage's correct value, the first failing step and the
    model solution (open when not all right).
P3-6. **Self-check** is offered per task (`selfCheck: true`) as a choice before solving („Na kartce — wpisz tylko wynik"):
    only the final value (else the last step) is asked and graded; then all intermediate values and the model solution
    are shown, and „zgadza się / widzę różnicę" is only feedback, never recorded.
P3-7. **A task may name a base question** too (it is askable everywhere); the worksheet's own bound questions are looked
    up first. Unresolvable references are listed as missing; such a task is shown but cannot be started.
P3-8. **Print** uses a named page (`@page worksheet { size: A4 }`) so other print views keep their own size; in print only
    `.ws-paper` is visible. The sheet never contains a solution or a value (checked); the answer key is its own route
    (`arkusze/<id>/druk/klucz`) with formulas, intermediate and final values (with tolerance) and model solutions.
P3-9. **Editor**: form fields or the same JSON as the course list; „Nowe pytanie liczbowe" creates a number question with
    `scope: "worksheet"`, `owner` = the sheet and the task's first group (the sheet must be saved first); saving writes
    `_authored` through P5's `authoredStamp`. Routes: `arkusze/nowy`, `arkusze/<id>/edytuj`; a sheet also opens by
    `arkusze/@<ref>`.

Added while building P1 (media storage):

P1-1. **The sealed media format = the RCP2 layout of file links, with library AADs**: `aad('library', 'media-head' |
    'media-piece' | 'media-piece-last', '<fileId>[.<i>]', library_file, 2)`, file key `HKDF(epochKey,
    "recreatio:v1:media-file:<fileId>")`, the kernel's `seal`/`open` per piece, 4 MiB pieces, head
    `{v:2,name,type,size,piece,pieces,duration}`. `media/mediaSeal.ts` repeats the three tiny layout helpers of
    `phone/shareSeal.ts` instead of importing it: shareSeal pulls routes and the app's i18n, and the service worker must
    stay one file without imports (it bundles only `core/crypto.ts`, with `./i18n` stubbed at build time).
P1-2. **The service worker controls the whole app (scope `./`)** but answers only `…/media-stream/<stream>`; every other
    request passes through untouched. It holds one file key per stream in memory only; when the browser wakes a stopped
    worker, it asks the playing page again (`media-need`) — no key is ever written to disk. Built by a small Vite plugin
    (`vite.config.ts`, `media-sw`) with esbuild as `media-sw.js` (fixed name; dev server serves it on the fly).
P1-3. **Keys come from `CogitaContext`**: `MediaPlayer` has no `lib` prop (P0 props kept); it reads the base from the
    context and registers `keyOf`/`keyIn`/seat (`useMediaAccess`). Code outside a view (an import) falls back to the
    library store's own key methods (`keysFor`, `writeKey`), reached by a cast because they are private. Note for P7:
    a public `LibraryStore.keysOf(epochs)` / `writeKeyNow()` would remove that cast.
P1-4. **Range on every download route** (account, seat, public sealed) through one `Library.SendSealedFileAsync`
    (`PhysicalFile` with range processing; `X-Epoch` on every part). CORS exposes `Content-Range`, `Accept-Ranges`,
    `Content-Length`. Parts: at most 200 per file (head + 125 pieces of 4 MiB), each ≤ 8 MiB + 64 KiB, stale parts dropped
    after 24 h; `finish` checks the `RCP2` marker, the 500 MB limit and the library quota; a repeated `finish` answers
    with the existing row (`already: true`).
P1-5. **Offline media follow `settings.offline`**: a media doc or an episode whose id is in that list is wanted
    (`offlineWanted`); `keepOffline(lib, media)` fetches the sealed head and pieces into `rc-media-<library>`; the
    worker and the blob fallback read the cache first. Nothing is cached for a browser in strict mode (`tab`). The
    episode player (P2) decides when to call it.
P1-6. **Resume and speed without a caller**: without `startAt` the player remembers the position per file on the device
    (`recreatio.media.pos.<fileId>`, cleared at the end); without `rate` the last chosen speed per device. Media Session:
    title/artist, play, pause, seek ±15/30 s, seek to; position state while playing.
P1-7. **`uploadMedia` returns an unsaved doc (`id: ''`)**; `MediaUpload` saves it as doc `media` by default (or replaces
    the file of a given media doc, keeping its name and `_ref`). Package import helpers for P5: `readPackage`,
    `packageProblems(course, files, existingFileIds?)`, `uploadPackageMedia(lib, course, files)` (fills `file`,
    `duration`, `mime`, `size` from the upload), `packageErrorText(error)`. `zipRead.ts` also opens deflated entries
    (`DecompressionStream`), since most tools pack ZIPs; ZIP64 is refused.

Added while building P6 (MCP and format documentation):

P6-1. **The format part „Warstwy”** (`layers/layersFormat.ts`) = 24 texts `cogitaDataFormat.layers.s00Title…s23Example`
    (en/de/pl) plus `JSON.stringify(LAYERS_EXAMPLE)` — one whole course (prefix `@warstwy`: base towers, narrative,
    worksheet and class questions, three media with `package`, two episodes, a worksheet, a class session). The same
    example is the MCP format `example-layers` (whole), next to the guide `guide-layers` (`templates/cogita/warstwy-AI.md`,
    migration of „Jednostka opowieści” / „Część opowieści” / „Linia (opowieść)” in §8). Checked by
    `scripts/app-layers-format-check.mjs`: plan → importProblems → applyImport with the package paths marked `ok`, export,
    layer findings without `must`, `cards.scopes`.
P6-2. **`get_knowledge_setup`**: sections `media`, `episodes`, `worksheets`, `classSessions` (Polish `nagrania`, `odcinki`,
    `arkusze`, `zajecia`), paged like the others; each carries `cards.scopes` = `{counts per scope, owners[{owner @name,
    kind, scope, name, questions}], orphans?}` built by `aiSnapshot.ts scopesForAi`. A base without bound questions and
    without owner docs has no `scopes` (snapshots of old bases stay byte-equal).
P6-3. **`start_upload` takes a ZIP** at the same address (first 4 bytes `PK\x03\x04`): written to a self-deleting temp
    file (`FileOptions.DeleteOnClose`, body limit 2 GB), only `course.json` (top level, else the single top-level
    .json) and the list of paths/sizes are read — never the media. `check_import(upload)` then adds, in C#
    (`AiMcpTools.PackageProblems/WithPackage`): an error for every `media[].package` path the ZIP lacks, warnings for a
    medium without `package`/`file` and for files no medium names. `AiUpload.tsx` sends a .zip as `application/zip`.
P6-4. **Package media in the server import check**: P5's `checkKnowledge(doc, base, packageFiles)` treats a medium whose
    `package` is among the ZIP's paths as present; P6 passes the paths from C# (`ImportCheck.RunAsync(…, packageFilesJson)`
    → input key `packageFiles`). Until P7 regenerates `ImportCheck.js` the running bundle ignores the key, so a JSON or
    ZIP whose media come by `package` stays BLOCKED by `layer.mediaMissing` there. A path really missing from the ZIP is
    then reported twice (P5's per-medium message and P6-3's path list) — P7 may drop one.
P6-5. **Not done — media file-row state on the service** (DECISIONS 32): `get_world_checks` does not yet look up whether a
    media doc's file row exists; the snapshot's media shape is P5's. Note for P7.
P6-6. **Not verified**: the qpath step syntax `{"episode": …}` / `{"worksheet": …}` described in the guides follows
    DESIGN, not P3's `wmPaths.ts`. `ImportFormats.json` was regenerated by P6 (its tests need it); `ImportCheck.js` was not.

Added while building P5 (import/export and checks, `layers/layerChecks.ts`, `layers/layersImport.ts`):

P5-1. **One rule set for import, `check_import` and the world checks** (D37): `layerChecks.ts` builds the state after a
    plan (`layerProblems(lib, plan, media?)`: only issues touching the plan's entries, docs, removals and the groups of
    its questions before and after; `[]` without any trace of layers, so old bases cost nothing) or of the stored base
    (`layerFindings(lib, media?)`). `importProblems` puts `must` into `blocked`, the rest into `kept`; `applyImport`,
    `decidedPlan`/`importSession` (`importReview.ts`, one pass-through parameter) and `checkKnowledge` use it.
P5-2. **World-check codes changed** (all documented here, as AGENT-RULES ask):
    - `question.*` skip context-bound questions (`boundQuestionIds`): no `noTower`, `untaught`, `flash`,
      `noExplainSlide`, `classInTower`, `noExplanation` (help after a mistake comes from the base); they keep only
      `question.noFeedback`, and only for choices with a correct answer.
    - `map.cardsWithoutSlide` (refines D33): reported per tower only when NO section with slides ends at the tower (its
      cards come before any slide). Towers whose story unit has slides are summed in the NEW info code
      `map.cardsTaughtByUnit` (one line for the world: `{count, towers}`, ids = first 40 towers). Tower level, not per
      group: `wmLines` knows sections and their slide counts, not which slide precedes which group; per group would
      need the step order of every flow — left out (the single-tower line is what authors acted on).
    - `map.lineStartsMid` (refines D34): ONE info line for the whole world (`{count}`, ids = first 40 lines) — a unit
      that requires towers starts at the deepest of them by design (R3), so no main-way filter is needed.
    - new `layer.*` codes with weights: must — `boundNoOwner`, `ownerMismatch`, `boundNoGroup`, `boundNoBase`,
      `linkGone`, `otherOwner` (new, not in SPEC §7: a doc asks a question bound to ANOTHER owner — it would never be
      asked there), `mediaMissing`, `mediaUnreadable`, `markerPastEnd`; should — `boundInBaseFlow`, `checkpointEmpty`,
      `checkpointUnlinked`, `baseChanged`; info — `unlinked`.
    - `ISSUE_CODES` in `wmTypes.ts` got `cardsTaughtByUnit` (one line in a P3-area file; texts `cogitaWorld.issue.*`).
P5-3. **Votes and predictions need no group**: `boundNoGroup`/`boundNoBase` apply only to questions with a correct answer
    (`hasCorrectAnswer`; a choice without `correct` and a flash card are not graded, SPEC §2.4).
P5-4. **Media states**: `LayerMedia` is anything with `get(key)` (a `Map` will do), keyed by media doc id OR package path.
    Missing from it: a medium with `file` counts as there, without as missing. The app (`WorldChecksPanel`) probes the
    head of each uploaded file (`mediaReadable`, once per file and session, not offline: offline „unreadable” would only
    mean „no network”); the import picker marks chosen files by path; `check_import` marks the ZIP's paths;
    `recreatioWorldChecks` reads `media: {id: state}` from its input (P6/P7: fill it from the file rows, P6-5).
P5-5. **Export**: a medium carries `package` (stored one, else `media/<lasting name>.<ext>`), never `file` (a file id only
    holds in its base). `exportCourse(…, {keepFiles, docIds})`: `keepFiles` keeps `file` (AI snapshot, `packCourse`),
    `docIds` gives media and owner docs their `id` (AI snapshot only — `restoreBase` keeps those ids, so question owners
    and file rows match on the service). A question's `owner` is exported as `@name`, unknown owners as they are.
P5-6. **Import**: `owner` resolves `@name` in the document, then an existing doc id, then a lasting name in the base; an
    unresolved one stays as written and blocks (`layer.boundNoOwner`); `"owner": null` removes it. References inside
    media/episode/worksheet/classsession that do not resolve stay as `@name` and block as `layer.linkGone` (other docs
    keep the old „skipped with a warning” — so a question-path step `{"episode": "@missing"}` is dropped with a warning
    on import; a stored path step to a missing episode/worksheet is `layer.linkGone`, P3-3). A medium already in the
    base keeps its file, duration, mime and size when the import brings none (`mediaIn`).
P5-7. **Authoring stamp on import** (D31): new or changed episodes/worksheets/sessions get `_authored` (`stampsFor`, the
    same `authoredStamp` the editors P2–P4 call); an unchanged one keeps its stored stamp, so a re-import never hides a
    `layer.baseChanged`.
P5-8. **Import UI** (`CogitaJson.tsx`): „Load file” also takes a ZIP (`JsonPanel` got an optional `load` prop; P1's
    `readPackage`); the review lists every medium that would stay without a file, with a multi-file picker matched by
    file name (`packageFile`). Files are uploaded only on save, after the review decided (a blocked import uploads
    nothing), and written into the plan (`withUploaded`). A ZIP export button (`packCourse`) shows when the base has
    media. If the save fails after the upload, the uploaded files stay unreferenced (no cleanup yet).
P5-9. **Needs for others**:
    - P7 / `memoryBase.ts` (not P5's): `applyImport` now blocks on referenced media without a file. Previews
      (`preview_knowledge`, `memoryBase`) should pass `media` = every medium `'ok'` (`applyImport(…, also, media)`),
      otherwise a course whose media come by `package` cannot be previewed. The new check injects `file` instead.
    - P0's `frontend/scripts/app-layers-scope-check.mjs` now stops at its first `memoryBase`: its fixture has owners
      `ep-1`/`ep-2`/`ws-1` without docs and a group without a base question — exactly what P5 blocks. Fix (owner P0/P7):
      add the episodes/worksheet to the fixture and compare owners by their ids, or save the bound questions directly.
    - P7: regenerate `ImportCheck.js` (the server bundle carries `layerChecks`, `packageFiles`, `media`) and
      `ksiazka-AI.md` (`courseDescription` now ends with `layersDescription()`; `app-cogita-check` „the book guide …”
      fails until then). Backend tests use the committed bundle, so they were not run against the new rules.

Added while integrating (P7):

P7-1. **Previews count every medium as there** (`memoryBase(doc, {media})`, default all `ok`): nothing is uploaded in a
    preview; checks that test media pass their own states.
P7-2. **The live lesson looks up class questions too** (`sessionModel.ts` `lessonLookupCards`: base cards + bound cards with
    `scope: "class"`), used by `LessonHost` for question parts and opened votes only; flows still get base cards (P4-5).
P7-3. **Group warnings of the import ignore bound members for `about`/`core`** (`variantsImport.ts`): a bound variant without
    `about`/`core` is intended (SPEC §7.1); one that names `about` is still compared. Found with the sample fixture, which
    warned three times before.
P7-4. **A missing ZIP path is reported once**: for a knowledge-base format the bundle reports media an episode names
    (`packageFiles` → `layer.mediaMissing`); the C# package check (`PackageProblems(…, skipUsed)`) then lists only the
    missing paths of media no episode names (other formats: all, as before).
P7-5. **The service passes file-row states to its own world check** (`AiMcpTools.MediaStatesAsync`: media docs of
    `setup.course.media` with a file of this library → `ok`/`missing`, input `media` of `recreatioWorldChecks`); only when the
    service computes the findings itself — browser-made findings stay as they are.
P7-6. **Offline media start from the episode player**: when the episode or one of its media is in `settings.offline`, the
    player calls `keepOffline` for the episode's media (P1-5).
P7-7. **`LibraryStore.keysOf(epochs)` / `writeKeyNow()`** are public; `media/mediaStore.ts` uses them instead of the cast (P1-3).
