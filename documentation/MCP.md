# Recreatio as an MCP server

Recreatio can be connected to ChatGPT (or any assistant that speaks the Model Context Protocol) as a **read-only**
source: the assistant searches, reads and follows references in the Library, Scriptorium and knowledge bases the
user authorized, and reads the **full texts** of works stored there (books, articles, the Bible, documents) — live
data, no copied files.

It is a thin layer over the AI link of an area (LIBRARY.md → "An AI reads the three parts"; ARCHITECTURE.md → Keys →
AI access). Nothing is copied or stored for MCP: every call opens the authorized links' sealed snapshots for the
length of the call, exactly as `GET /ai/{link}` does.

Seeing how a page JSON will look after its import is a different, local server: `recreatio-preview`
([PREVIEW-MCP.md](PREVIEW-MCP.md)).

## Endpoint

| what | address |
|---|---|
| MCP (Streamable HTTP, stateless) | `https://api.recreatio.pl/mcp` |
| MCP with a link in the path (clients without OAuth) | `https://api.recreatio.pl/mcp/<link secret>` |
| Protected-resource metadata (RFC 9728) | `https://api.recreatio.pl/.well-known/oauth-protected-resource/mcp` (also without `/mcp`) |
| Authorization-server metadata (RFC 8414) | `https://api.recreatio.pl/.well-known/oauth-authorization-server` |
| OAuth | `/oauth/authorize`, `/oauth/token`, `/oauth/register` |
| Consent page (in the app) | `https://recreatio.pl/#/polacz-ai/<request>` |

Server: the official C# SDK `ModelContextProtocol.AspNetCore` 2.3.0, stateless (no sessions, any instance can answer),
name `recreatio`, with instructions telling the assistant where to start. Code: `backend/Api/Library/AiMcp.cs`
(tools, the gate), `AiOAuth.cs` (OAuth), `AiAccess.Read.cs` (opening, search, references, rendering — shared with
`/ai/…`); the consent page `frontend/src/app/aiAccess/AiConnect.tsx`. Migration `0127_ai_oauth.sql`.

## Tools

All tools are read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`,
`openWorldHint: false`) and return `structuredContent` with an output schema plus the same JSON as text.

| tool | input | returns |
|---|---|---|
| `list_collections` | — | every authorized collection: id, part (`books`/`writing`/`knowledge`), name, area, entry count, kinds with counts, number of full texts, when its snapshot was made, `ready`. `ready: false` / `entries: 0` = no snapshot yet (the count comes from the snapshot) — see "Snapshot state" |
| `get_access_overview` | — | (0138) the authorized areas as a tree: each area (checked on its own) with its nearest **authorized** parent, children, link expiry, whole-area flag, permissions (always `read`), collections with snapshot state, and links between knowledge bases (handle, `linksToBase`; 2026-12-26: a base that is not shared here is only the handle its content uses, never a name or id); `access` = `connection` (managed, with `manageUrl`), `token` (old fixed list) or `link` (path form). Areas outside the authorization never appear, not even their names; no learner data (`AiMcpOverview.cs`) |
| `get_schema` | `collection?` (id or name) | the kinds of each collection with their fields: key, label, type, `says`, `to` (reference targets), `multi`, options, locator |
| `search_entries` | `query?`, `collection?`, `group?` (2026-12-26: id or name of a group of knowledge bases), `kind?`, `limit` 1–50, `offset` | `total`, `nextOffset`, results with id, title, kind, text type, key, collection, area, snippet, url |
| `get_entry` | `id` (UUID or citation key), `schema?` (`filled` default / `full` / `none`) | the stored data, its kinds' fields (2026-12-06: by default only the fields filled in this entry — a question's whole kind was ~15 000 tokens; `full` as before, `none` without), `links` (each reference with field, title and locator), `linkedFrom` (who refers to it, by field), a readable `text`, and for a work its `fullTexts`. A reference into another base has `crossBase: true`, and `binds: true` where it is a prerequisite or a proof there ("Several worlds" below) |
| `get_related` | `id`, `depth` 1–3, `direction` out/in/both, `fields?`, `includeData` | a sub-network: nodes (with readable text) and edges (from, to, field, locator); references outside the authorization are only counted; an edge into another shared base has `crossBase`, and `binds` where it binds. A reconstructed argument of a work (2026-10-25, WYWOD.md): from its leading question, `direction: "in"` along the field whose schema says `"structure": "up"`, `depth: 3`, then again from every node at depth 3. One call returns at most 60 nodes (`truncated`); its edges still name the steps that did not fit. Over REST the same tree comes from `/entry/<id>` → `linkedFrom` (entries directly below, with their field) |
| `list_texts` | `collection?`, `work?` | full texts: the work (id, title, key), collection, scheme of places (`pages`, `bible`, `numbered`, `aquinas`, `decimal`, `sections`, `outline`), words, and the parts with their first and last place and pages; a link to the app's reader |
| `read_text` | `text` (text id, or the work's id / key), `locator?`, `part?`, `start`, `limit` 1–200 | the passage at a place — `J 21,15`, a unit `J 21`, a range `J 21,15-17` or `a – b`, `nr 24`, `I, q. 2, a. 3`, `2.0121`, `§ 43`, pages `s. 45-47` — or a part block by block (`nextStart`); each block with its place, own number and pages, plus a readable rendering. 2026-11-01: in textbooks also a label as printed (`Twierdzenie 2.3`, `(2.4)`, `Rys. 1.2`) — the whole statement; formulas stay LaTeX (`$…$`, `$$…$$`), blocks of a statement carry `within`, numbered ones `labels`, and the rendering quotes a statement (`> `) under its bold head. 2026-12-21: `words: true` lists the words of every block, numbered from 1 and stable per edition — the addresses of a text lab (`guide-kits` §11) |
| `search_text` | `query`, `text?`, `collection?`, `limit`, `offset` | blocks of full texts with all words (Polish letters do not matter, phrases first; formulas by LaTeX command or symbol — `\frac`, `∑` — through each block's `search` line): text, work, part, place, pages, snippet, reader url |
| `export_text` | `text`, `part?`, `start`, `indexed`, `maxChars` 20 000–1 500 000 | (2026-12-10) a stored text in the import format `recreatio/source-text`, block for block as stored, with `base` (whole text) and per part `rev`; nested or `indexed` (flat with `n` for `edits`/`take`); long texts page at top-level units (`NextPart`/`NextStart`, a cut part carries `partial`). Corrections go back through `check_import` `source-text`, which checks against the stored text. Snapshots before 2026-12-10 → `old_snapshot` (the owner opens the Library once) |
| `search` | `query` | standard ChatGPT search: `{results: [{id, title, url}]}` — entries first, then passages of full texts (`text:<text>:<part>:<block>`) |
| `fetch` | `id` | standard ChatGPT fetch: `{id, title, text, url, metadata}`; for a passage, the whole unit of its place with work and place |
| `get_knowledge_setup` | `collection?` (knowledge base id or name), `section?`, `offset` | (2026-10-30) what steers learning in a knowledge base, as its export `recreatio.cogita.course` **without entities** and with the same lasting names (`@…`): templates (kinds, direction, graph, `tests`), revisions (whole graph), views, flows, collections, anchors, forms, kinds, looks, rules, values, settings (sources, dependencies). Plus `cards` (per template: cards, entries, first problems; question cards apart — counted with the sources inside the link) and `readers` (as „Kto czyta”). Over 60 000 characters: an overview, then per `section` with `nextOffset`. No progress, no answers. Built by the browser into the knowledge base's snapshot (`setup`, `aiSnapshot.ts` → `json.ts` `exportSetup`); a snapshot from before says `not_ready`. Entries carry `ref` (their lasting name) and `get_entry` accepts `@name`. Never learner data: settings keep only their structure, and progress-like keys are dropped in the browser and again in the service (`AiMcpTools.Scrub`). (2026-12-26) `Handle`, `Worlds`, `Groups`, `Home`, `CameFrom`, `MovedTo`: its place among the other bases of this access ("Several worlds" below). (2026-11-22) (2026-12-20) Sections `graphics` (`grafiki`) and `kits` (`zestawy`): the base's drawings and the kits of their scenes. Section `tags` (`tagi`): every tag of the world — `{ref, name, parents, level, towers, towersBelow}` from `wmExport.ts` `tagsForAi` (towers of the first `style: "world"` view; 2026-12-06 only the base's own tags, plus a tag of a source its settings name when a tower of this world lies below it, marked `from`); in the whole answer, as its own section, and in the overview of a large base when it is small; the tool description and the instructions say to read it before tagging. Needs an API deploy |
| `list_import_formats` | — | (2026-10-28) the JSON formats the user can import: id, group, title, what it is for, where in the app it is imported, size and number of parts; plus the formats that exist only in place (a form's list, one work's text, a text's plan) |
| `get_import_format` | `format` (id), `part` (from 1) | one format exactly as the app describes it next to its import, or a ready scheme / AI guide; long ones in parts of ≤ 24 000 characters — part 1 carries the contents (each heading, e.g. every module kind of a page, with its part), then `nextPart`. 2026-11-22: the first guide is `guide-good-world` (`templates/cogita/dobry-swiat-AI.md`, the owner's "what a good world is", English) — the instructions say to read it before building or improving a world; guide-stories, guide-world-map and guide-schemes link it; guide-visuals §9 carries 12 checked drawing suggestions (`scripts/app-good-world-check.mjs`) |
| `check_import` | `format` (id), `document` (object or JSON text; omit it with `upload` from `start_upload`), `upload?`, `part?`/`of?`, `collection?`, `run?`, `language?` (pl/en/de) | (2026-12-23: `scriptorium` fills `removals` for every removable kind — entries, list items, merges, with what they still hold; against the empty server state `note` says removals can only be judged in the app; MCP stays read-only) (2026-12-20: `run` — knowledge bases: every scene of the document computed for so many seconds, `Runs` per scene like `Trial` of `check_drawing`, `skipped` names what there was no time for) (2026-11-22) the app's own import preview run on the server, nothing written: `ok`, `summary`, `changes` (the preview's lines, every changed field of an existing item), `removals` (each deletion by name), ALL errors (they block) and warnings at once, identical ones grouped (`count`, `examples`); a knowledge-base document is checked against that base's snapshot (`snapshotCurrent`), everything else against an empty state (`note` says which). (2026-12-26) `@@handle:@name` in a binding field is looked up among the shared bases: missing there is a warning, anything else one line of `advice`. Several at once: at most 2 run, 4 wait, the rest get `busy: …` (also when memory is nearly full; an out-of-memory run becomes `busy`, the service keeps running); the same world check (base, snapshot, language) runs once and every concurrent caller gets that result |
| `start_upload` | — | (2026-11-22) for a LARGE document (MBs): a one-time address `POST {api}/ai/upload/{token}` (30 min, this connection only, the address is the permission, gzip allowed, ≤ 32 M characters, memory only); the agent sends the file from a shell (`curl --data-binary @world.json`), then `check_import(format, upload)` without `document`; used once (`AiMcp.Upload.cs`). 2026-12-23: a ZIP may carry `scriptorium.json` (a Scriptorium package; `course.json` still wins); `check_import` `scriptorium` then lists missing and unused package files. 2026-12-10: also `BrowserUrl` = `{app}/#/ai-plik/{token}` — when the POST is blocked (cloud sessions) the owner opens it and picks the file; the browser posts it to the same address (`aiAccess/AiUpload.tsx`, no account) |
| `get_world_checks` | `collection?`, `weight?` (must,should,info), `code?` (exact or prefix `tower.`), `entity?` (id, `@name` or label part), `offset?`, `limit?` (≤ 300), `language?` | (2026-11-22, I2) the app's own **world check** against `guide-good-world` (`cogita/worldChecks.ts`, the same code as Import → „Do zrobienia" → „Kontrola świata"), computed in the writer's browser together with the snapshot (2026-12-06, `setup.worldChecks`, all three languages) and only filtered and paged by the service — for an older snapshot without them Jint on the snapshot, only up to 3 000 entries (else `snapshot_without_checks` with how to rebuild): per finding code, weight, message, fix, the entity / tower / path with lasting names and the step; counts per code; never blocks anything; (2026-12-26) `outerMissing`, `outerLoop`, `outerHidden`, `outerNeed` between shared bases, worked out by the service; cached per snapshot and language for 15 minutes (paging does not recompute); 2026-11-22 first the world's DIMENSIONS (`worldDimensions.ts`, guide 1.2a — a world is many-dimensional, not a text): `world.linear`, `world.oneLevel`, `world.noThreads` (should), `world.dimensions` (info: levels, blocks, deepenings, stories, tags across parts, joining towers), from 6 towers |
| `check_drawing` | `drawing` (object or JSON text) OR `collection?` + `flow` (`@name`) + `step` (step id), `device?` (phone, phone-landscape, desktop; default all), `vars?` ({name: number}), `maxBoxes?` (default 300), `language?` | (2026-12-20: `run`, `kits`, see the end) (2026-12-06, `AiMcp.Drawing.cs`) the LAYOUT of a drawing without a browser (`pages/motion/drawingLayout.ts` in `ImportCheck.js`, Jint): per device the drawing size in px, px per unit, the fit above the bar „Dalej”, the controls in px; per value set (start, min/max of every slider, middle/end of a simulation, time 1/3 s) the boxes of every text, tick number, axis title, shape and frame; problems `text.overlap`, `text.axisTitle`, `element.outsideDrawing`, `element.outsideFrame`, `controls.phone`, `text.small`, `slide.longText` (the same, without `text.small`, are import warnings of every slide with a drawing). No picture on the server — `preview_drawing` of the preview MCP draws one. **`run`** (2026-12-20; a number of seconds ≤ 120 or `{seconds, after, measure, goal}`): the scene is COMPUTED (`motion/scene/trial.ts`) as the learner finds it and with the author's `solved` — `Trial`: `begin`, `solution`, `steps`, each with values over time (now, min, max, avg, period), events (every state a part went into and when), `marks` per element, `goal`, solver problems; `reachable`. A question's `sceneTask` gives run, after, goal and solved by itself. **`kits`**: kit documents the drawing names; the shipped ones and those of `collection` are known. Jint is some 50 times slower than the browser: a limit cuts a run that takes too long and says so |
| `get_work_briefing` | `project?` (id, key or title), `path?` | (2026-11-15) a **work** — a Scriptorium project built from the whole down to its units (documentation/WORK.md): the rulebook with reasons and scopes, the structure tree (purpose, role, key thought, target, status, words, split / variant, marks of the concepts per node), dimensions and paths, unit templates, the knowledge of the work (only from knowledge bases shared with this access: persons, places, terms with definition / usage / preferred and forbidden forms / requirements, phases valid from–until a node), finding counts per path and the first 60 findings of the chosen path |
| `get_work_context` | `project?`, `node` (id, key, number on the path such as `2.3`, or title), `path?` | (2026-11-15) what a writer needs at one node on one path — the same as the app shows beside the editor: the node, its chain, the key thoughts before and after, the neighbouring variant cells, everything introduced before it on the path (with where, and whether defined), what it must introduce or define (also below it), the rules in scope with their reasons, the phases valid here, its findings, and its text rendered |
| `get_work_checks` | `project?`, `path?` (empty: all), `node?` | (2026-11-15) the app's own check report per path, exactly as stored: code, weight (`must` / `should` / `info`), node, entity, rule, message, why, fix |
| `get_work_review` | `project?`, `status?`, `path?` | (2026-11-16) the author's review of the structure in reading order — per node the verdict (accepted / revise / remove / none) and the conversation (notes by author or ai, reply, para, done); `status` filters (accepted, revise, remove, none, notes = with open notes). The AI answers notes through the `scriptorium` import (thread items `"by": "ai"`; the import adds them). Core `AiMcp.Review.cs` `ReviewOf`. |
| `get_work_level` | `project?`, `node?`, `depth?` (1/2), `path?`, `offset?`, `limit?`, `includeText?` | (2026-12-06) ONE level of a work, paged: the whole (or a node) with its children — stage, verdict, conversation, purpose, key thought, why, role, budget, concept plan with how, undelivered, sources, decisions, questions, prose words — the chain above, stages per level, rules in scope, what is introduced before, and `roundTrip`: the stored entries of this level as a `recreatio/scriptorium` document. `get_work_briefing` shows only the top level for works over 200 nodes. 2026-12-06 (C49): each unit also carries its state (notStarted … read), active, lastAt, balance and its passages. Core `AiMcp.Level.cs` `LevelOf`. |
| `get_work_progress` | `project?`, `path?`, `state?` (a state, done / working / open, active / resting), `offset?`, `limit?` (≤ 300) | (2026-12-06, C49) **call first** when starting or resuming a work: the whole (state, stage, balance, active, last change), counts per node state (notStarted, proposed, discussion, again = done but not satisfied, accepted, changed, written, read, remove), balance per level, recent activity with number and title, what is open (units in discussion / again / changed, open notes, must-findings, passage counts) and the guide's next step (+ up to three more); then the nodes in reading order, paged and filtered. Core `AiMcp.Progress.cs` `ProgressOf`; states from `workProgress.ts`, the step from `workGuide.ts` (in the snapshot) |
| `get_work_sources` | `project?`, `node?` (empty: the whole), `path?` | (2026-12-06, C49) a node's passages for source checking: kind with its requirements (`kindRules`), `at` (exact words), plan, says, the author's verdict / check state, an AI proposal, and every source ref resolved in this access — Library entry, collection, `workId` / `workTitle`, `locator`, `hasFullText`, `textId`, a ready `read` hint (`read_text(text, locator)` or `search_text`) — or `unresolved` with why (not found / collection not shared); plus the sources listed on the node, the nodes above and the whole. The agent reads the places itself and answers with `proposal` / `proposalNote` in the scriptorium import, never a verdict. Core `SourcesOf` |
| `get_sermons` | `collection?`, `structure?`, `query?`, `missing?` (recording, konspekt, kinds, audience, day, readings, unchecked), `offset?`, `limit?` (≤ 100) | (2026-12-20, `AiMcp.Sermons.cs`) the sermons as the app sees them, to be read before proposing a description, tags or a place: structures with what is shared once and their places (free or taken), each sermon with tags, liturgical day, position, deliveries, what is missing, what still waits for the author (`unchecked`), and whether it is public; the kinds, audiences and topics in use. (2026-12-23) each row also carries station / `placeDerived`, origin, fiction, lang, strands, picture, companions, includes |
| `get_boards` | `collection?`, `show?` (all, issues, cards, boards), `query?`, `issue?`, `offset?` | (2026-12-28, `AiMcp.Boards.cs`) the map of thoughts of a base, compact: questions with their other names, cards with role (`gap` = the author's thought is missing), boards with places and connections, each with where it was said (sermon, seconds). Read whole before boards or passages are prepared: a thought that exists is used again. Then `guide-sermon`, `guide-boards`, `check_import` (it also draws every board for a phone and names what does not fit). Part of the base's and the Scriptorium's snapshot (`boardsForAi.ts`, `passagesForAi.ts`) |
| `get_orbis` | `collection?`, `region?`, `tower?`, `towers?` (≤ 50), `story?`, `find?`, `offset?`, `limit?` | (2026-12-29, 2027-01-01, `AiMcp.Orbis.cs`) an Orbis world as the author's JSON, the same documents an import takes. Nothing named: the world with the tree of its regions, each with towers, questions and minutes (several worlds: all of them). `region`: in pages of towers; `towers`: several by name, one document per region in `document.documents`; `find`: words in names, titles, slides and questions, with the place (`found`). (2027-01-02) The world also lists its stories; `story` gives one as its `orbis-story` document. Listed, like the next two, only when the connection shows an Orbis world |
| `get_orbis_names` | `collection?`, `offset?`, `limit?` (≤ 4000) | (2027-01-01, `AiMcp.OrbisRead.cs`) all towers, compact: name, title, region, what they need. 16,000 towers are 4 pages |
| `get_orbis_checks` | `collection?`, `region?`, `offset?`, `language?` | (2027-01-01) what the import check says about the stored world, per region, in pages of regions, and per story on the last page. Orbis stores no comments of learners on questions |
| `get_cues` | `delivery`, `from?`, `to?` | (2026-12-28) the exact times of a recording: every line of its subtitle file, per word where the file has them; in pieces (`NextFrom`) |
| `get_writings` | `collection?`, `kind?` (kind word, text type name or `sermon`), `project?` (id, key or title), `strand?`, `lang?`, `origin?` (own, adapted, quoted), `query?`, `offset?`, `limit?` (≤ 200) | (2026-12-23, `AiMcp.Writings.cs`) every text of a Scriptorium except building blocks, from the snapshot (`sermonBrief.ts` writings / projects / stations): place or derived station (`placeDerived`), project and node, origin (+ source), fiction + note, lang, strands, picture (level, package path), companions, parallels, included blocks, counts, public; plus projects with strands, stations with overlaps, kinds in use. An old snapshot falls back to its sermons |
| `get_block_usage` | `collection?`, `block?` (id, `@key` or title), `query?`, `offset?`, `limit?` (≤ 200) | (2026-12-23) without `block`: all building blocks with used-in / deliveries / last used; with one: its points and the uses table (`blockUsage.ts`) — per use the include point, skip, order, through; per delivery one cell per point said / short / skipped / left / open with `at` and from / to seconds; repeats and derivations |
| `get_cantorium_sessions` | `collection?` (studio id or name), `session?` (id or words of title, work, number, score), `track?` (id or words of name, role, score voice), `open?` (only notes and tracks with open suggestions), `notes?` (true / false / empty = notes when one session is chosen), `offset?`, `limit?` (sessions, ≤ 10), `perTrack?` (notes, ≤ 200) | (2026-12-25, `AiMcp.Studio.cs`, see **Cantorium** below) the recording sessions of a shared Cantorium for coaching: session (title, work, number, mode, A4, score with its Library work when shared, url), per track the takes that count, thresholds, stats, corrections, decisions and `todo`; per note bar, beat, syllable, words, written pitch, `ct`, `ms`, `endMs`, `fix` / `after`, `open`, `accepted` / `rejected` and a `say` line; `hint` explains the units |
| `get_feedback` | `collection?`, `state` open/done/all, `category?` | (2026-11-20) feedback people left in the app on cards, questions and slides (`cogita/feedback.ts`, the small speech-bubble sign — for whoever writes in the base): category (good, wrong, answer, language, unclear, hard, easy, display, other) with its meaning, the comment, when, open or done, and the target with lasting names (entity, template, card key, how it looked). Carried in the base snapshot (`setup.feedback`); never part of the course JSON |
| `list_pages` | `query?`, `area?`, `limit` 1–200, `offset` | (2026-11-15) the pages of the authorized areas (see **Pages** below): path, title, lead, mode, access (`public` / `area`), `sealed`, number and kinds of modules, area, public url and editor url |
| `get_page` | `path` (path, `/` for the root, or the page's url) | one page in full: title, lead, mode, `look` (stored page look: theme, cover, show, deck, style, lang), `logic`, `subject`, menu, and every module in its order — kind, name, `layout` per screen size, `config` as stored, `text` (a readable digest of its words) — plus its subpages, the responsible area and the areas it is bound to. `search` also finds pages, and `fetch` reads `page:<path>` as text |

- **Works** (2026-11-15, `AiMcp.Works.cs`): a Scriptorium's snapshot carries `works` — one brief per project with
  structure nodes, built in the browser by `scriptorium/work/workBrief.ts` from the same code the app shows
  (`workModel`, `workMarks`, `workChecks`, `workContext`): the brief, and per path the reading order with numbers, where
  each concept is first introduced, the findings, the rules that hold everywhere and per node the extra rules, valid
  phases and what it introduces. The service only selects and expands (rules, phases, labels) — it runs no check of its
  own, so the findings are the app's. The knowledge of a work comes only from knowledge bases inside the same link; a
  base outside contributes nothing, not even a name. A snapshot from before `works` answers `not_found` until the
  browser of someone who writes there rebuilds it. Writing back stays an import: the guide `guide-work`
  (`templates/cogita/dzielo-AI.md`) and the ready scheme `scheme-dzielo` (`templates/cogita/dzielo.json`). Markup links
  may carry a role, `[[Anna|@id|intro]]`; `Render` shows it as `[→ Anna · intro]`. Checks: `Api.Tests/WorkMcpChecks.cs`.
  2026-12-06 (C49): the brief also carries progress (state per node), the guide, passage kinds, passages per node and a
  `sourceIndex`; the briefing shows only `passageCount` per node. `check_import` with `scriptorium` and a `knowledge`
  section (one document for both parts, WORK.md) plans that section against the knowledge base it names (or
  `collection`), else an empty base. New format `work-template` and the ready templates `example-work-<key>`
  (`templates/scriptorium/`).
- **Sermons** (2026-12-20): the snapshot of a Scriptorium carries `sermons` (`sermonBrief.ts`, snapshot format 3). What is
  public is known from the public Scriptorium's snapshot (`published`), joined by the id of the original — so only when
  that Scriptorium is shared with the access too; otherwise `publicationsKnown` is false. Writing back is the
  `scriptorium` import; examples `example-sermon-*` (`templates/sermons/`). Checks: `Api.Tests/SermonMcpChecks.cs`.
- **Pages** (2026-11-15, `AiMcp.Pages.cs`): no choice of their own — an area's pages are those the app already ties
  to it: an access-only page bound to the area (`app.slug_area`; the link is like a person of the area who may open
  it) and a public page the area is responsible for (`controller_area_id` on it or the nearest page above,
  `Controllers.OfPageAsync`). An access-only page bound to another area never appears, even if this area answers for
  it; blocked pages (0130) and "po wydarzeniu" pages before the end neither. Modules for the people of an area (0133)
  appear only when that area is authorized. Content is read live from the register (what `GET /page/…` shows), not
  from a snapshot; a sealed page (0121) is listed by its address only — the service cannot open it. Never part of
  it: form answers, people, calendar entries. The account page "Dostęp dla AI" says so. Test: LocalDB drive
  `mcp-pages.mjs` (19 checks, session scratchpad).

- **Import formats** (2026-10-28): an assistant that reads Recreatio often writes what is imported next — Library
  entries, a work with its full text, a knowledge base with questions, Scriptorium texts, a page, an area, calendar
  schemes, a registry. `frontend/scripts/import-formats.mjs` writes `backend/Api/Library/ImportFormats.json` from the
  app's own descriptions (the same text that stands next to each JSON import), the AI guides
  (`templates/cogita/ksiazka-AI.md`, `wywod-AI.md`) and the ready schemes (`templates/cogita/*.json`, kept whole);
  `app-json-check` fails when the file lags behind the app. The file is embedded in the program (`ImportFormats.cs`).
  Nothing is imported from here: the user pastes the JSON in the app and confirms after the list of changes. Over
  the link: `GET /ai/<link>/formats` and `/ai/<link>/formats/<id>?part=n` (also in the guide and in `openapi.json`).
  Since 2026-10-29 every part of the app has its format ([JSON.md](JSON.md) lists them with where they are imported):
  besides the above also a calendar's appointments, masses and intentions, tasks, bookings, a conversation, contacts,
  roles, one's own data, „Czeka na Ciebie”, addresses and domains, one's own progress, lamps — and, with a worked
  example, the formats that depend on their place (a form, its list of entries, a book's quotes, a text's plan).

- **Import check** (2026-11-22, `AiMcp.ImportCheck.cs`, `ImportCheck.cs`): `check_import` runs the SAME TypeScript as
  the preview next to every import — `frontend/src/app/importCheck/` (one adapter per format id calling that part's
  planner; `registry.ts` says how to add one) is bundled by `frontend/scripts/import-check-bundle.mjs` into
  `backend/Api/Library/ImportCheck.js` (~5 MB) plus `ImportCheck.locales.json` (the locale files it names), both
  embedded; Jint 4.18 runs it in a sandbox per call (no CLR, 90 s, recursion limit, at most 2 at once). A knowledge
  base is rebuilt in memory from its AI snapshot with its own ids (`restoreBase`), then `importSession` →
  `decidedPlan` with every change accepted, so blockers, removals and warnings are exactly the app's. Cost: ~1 s per
  call for a small document, ~12 s for ~4 600 entities against ~4 500 (V8 needs 1.3 s; half of it is `fieldsOf` in
  `cogita/schema.ts`). The API build regenerates the bundle when `frontend/node_modules` exists (target
  `ImportCheckBundle`, off with `-p:SkipImportCheckBundle=true`); `app-import-registry-check` fails when it lags. Not
  checked on the server: references into other knowledge bases (`@@…`, they need the account) and into Library
  sources the base declares. The local preview MCP has the same tool (`frontend/mcp/importCheck.mjs`, empty state).
  Checks: `app-import-registry-check` (7), `Api.Tests/ImportCheckChecks.cs` (15).
  2026-11-22 (I12): `check_import` also returns `importIn` (where in the app the user imports it — what they choose
  there, from `ImportFormats.json`) and takes a long document in parts (`document` = a string with a piece of the JSON
  text, `part` 1…`of`, the same `upload` id; in memory per connection, 30 minutes, at most 4 open uploads; checked
  once the last part arrives, `partsMissing` until then). The snapshot passed to the script carries `setup.feedback`,
  so a document that resolves feedback (I6) is checked against the real ids. `app-import-registry-check` §6 proves
  that the server bundle returns exactly the app preview for a document of every one of the 29 formats.
- **World check** (2026-11-22, I2, `AiMcp.WorldChecks.cs`): `get_world_checks` runs `recreatioWorldChecks` of the same
  bundle — `restoreBase` (now with the snapshot's feedback) → `lib.cards()` → `worldChecks` — with all three languages
  loaded (slide messages come in the base's language). One implementation: the app shows the same list to writers
  (Import → „Do zrobienia" → „Kontrola świata", `cogita/WorldChecksPanel.tsx`). Checks reuse the map's model
  (`worldInputOf`/`readWorld`/`linesOf`, towers from the `"style": "world"` view), the story path (`storyPath`, help
  steps never count), the import preview's own flow and lint messages (`flowIssues`, `pathWarnings`, slide, generator,
  drawing, landscape and cross-world lints) and the map's notes for authors; new are the checks of
  `guide-good-world` (codes in `worldChecks.ts`). A world of ~4 400 elements: ~0.7 s in V8. Checks:
  `app-world-checks-check` (10: a world built to fire every code, the server bundle in a bare context finds the same),
  `Api.Tests/WorldChecksChecks.cs` (Jint, filters, paging, feedback note, parts).
  2026-12-06 — **computed with the snapshot**: Jint needed ~26 s and ~640 MB for a world of ~10 000 entries (timeouts,
  Bad Gateway, OutOfMemory on the server). Now `aiSnapshot.ts` `worldChecksForAi` runs `worldChecks` in the browser that
  builds the snapshot, once per language (`withLang`; ~0.9 s each in Node for 233 towers / 10 000 entries) and stores
  `setup.worldChecks` = `{v, langs, ms, size, view, texts: {pl, en, de: [sentences]}, refs: [[id, name, label]], findings:
  [{code, weight, message, fix, entity, tower, path, step}], dropped?}` (message/fix index `texts`, entity/tower/path
  index `refs`; a failure stores only `error`). The service reads it (`WorldChecksOfSnapshot`, ~30–50 ms); snapshots from
  before 2026-12-06 count as stale in the browser and are rebuilt (since 2026-12-06 evening by the general snapshot format:
  `snapshotFormat.ts` — see "Snapshot state" below). The snapshot's knowledge bases take as sources only
  what their settings name (as `sources.ts`), not every other collection of the link — before, a link over a whole area
  gave each base the entries, kinds and tags of all others. Checks: `app-world-checks-scale-check` (the large world, the
  snapshot's findings = `worldChecks`, foreign tags), `Api.Tests/WorldChecksChecks.cs` (served from the snapshot, the
  message for an old large snapshot, get_entry schema modes).
- **Search**: all words must occur (title, key, kind, content); case and Polish letters do not matter; words of one
  or two characters count only as whole words, and entries where the words stand together come first — `J 21`
  finds "J 21,15-17" before anything else and never "2021". Without a query it lists everything in a stable order;
  page with `offset` until `nextOffset` is `null`.
- **References** keep their meaning: a `Komentarz` lists its `grounds` and `objections`; a `Komentarz biblijny`
  points at the Bible in the Library with its locator (`J 21,15-17`) and at its comment. Ids outside the
  authorization appear only as "outside" — no title, no content.
- **Full texts** (LIBRARY.md → "Places in a work and source texts"): a text stored in an authorized collection comes
  with its snapshot — whoever may read the collection reads its texts; a text stored in a collection the link does not
  hold never appears, not even its title. Blocks are rendered readably: `[s. 46]` a page break, `[^3]` a footnote
  reference, `word[?]` an uncertain reading, `[…]` a gap. Places are matched as written in the text (case, spaces,
  ":" for "," and the kind of dash do not matter); a place that is not in the text is not guessed — the answer names
  the parts with their first and last places. **2026-11-22 (0145) — each text stands on its own:** the collection snapshot
  (format 2) holds only the INDEX of its texts (work, scheme, parts with first/last place and pages, blocks, words, bytes,
  state); the blocks of every part are separate content-addressed pieces (`app.ai_access_text`, SHA-256 of the piece JSON,
  gzip, sealed under the access key C with AAD `ai:text:<collection>:ai_text:1`, at most 8 MB each — `AiAccess.MaxTextObject`;
  the browser cuts parts at block boundaries into pieces of at most 1.5 M JSON characters, `CHUNK_JSON`). The server loads
  a piece only when a tool needs its blocks (`AiAccess.EnsureAsync`, budget 96 MB per call), checks its hash, and a piece
  that fails affects only its text. `list_texts` lists every text with `readable`, `reason` (`too_large`, `excluded` = the
  owner switched it off in the Library, `not_uploaded`), `bytes`, `limit`; `list_collections` counts readable texts and
  `textsNotReadable`; `read_text` on such a text answers `unreadable: …` with words, bytes and the limit, never `not_found`;
  `search_text` goes text by text (`notReadable`, and `fromText` / `ContinueFromText` when one call's budget is reached).
  Rebuilding uploads only pieces whose hash is new, then the index, then deletes pieces no index names (older than 30
  min). Format-1 snapshots (texts inside; `textsOmitted` when they were too large) stay readable and are converted by
  their next rebuild (any change in the collection, or „Odśwież" in Dostęp dla AI).
- **URLs** point into the app (`https://recreatio.pl/#/workspace/…`), which opens the entry only for someone who reads
  its area. No secret ever appears in a result.
- **Errors** say what happened: `not_found` (no such entry or collection in this authorization — the same answer
  for an entry that exists elsewhere), `unauthorized` (no authorized link works any more), `rate_limited`
  (120 calls per minute per link). A collection without a snapshot yet is listed with `ready: false`.

## Authentication and scope

- **OAuth 2.1** (what ChatGPT uses): authorization code with PKCE (S256 only), public clients
  (`token_endpoint_auth_method: none`), Dynamic Client Registration (RFC 7591) and Client ID Metadata Documents
  (`https://chatgpt.com/oauth/…/client.json`; only from `Api:OAuthClientHosts`, by default chatgpt.com, openai.com,
  claude.ai, anthropic.com), `iss` in every answer to the client (RFC 9207), the `resource` parameter checked
  against `https://api.recreatio.pl/mcp`. Scope `recreatio.read`.
- **What the user authorizes is AI links.** The consent page (sign-in required) shows who asks and where it returns,
  and lists the AI links of the areas the user leads — or makes one. The user's browser opens the chosen links'
  secrets (only it can: they lie under the area key) and hands them to the service. The **access token is that
  list of link secrets**; until the client redeems the code, the secrets lie sealed under a key derived from the code
  (`Crypto.InfoAiOAuthCode`, AAD field `ai_oauth_code`), and the code itself is kept only as a hash; after
  redemption nothing is kept. Codes last five minutes and work once; a wrong PKCE verifier burns the code.
- **Everything of the link stays in force.** Only its collections; only while it exists, has not expired and its
  creator still leads the area; read-only. Every call checks each link again.
- **One connection, many areas (0138, 2026-11-05).** Before 0138 the access token WAS the list of links ticked at
  consent — fixed forever, so an assistant connected once with "CogitaTemp" never saw any other area, even when
  those areas had working AI links. Now consent creates a **connection** (`app.ai_mcp_connection`,
  `backend/Api/Library/AiMcpConnections.cs`) and the token is `rcm~<secret>` (valid a year). The connection has an
  RSA-4096 pair: the public key lies open, the private key is sealed under HKDF(token) (`Crypto.InfoAiMcpConnection`,
  AAD `ai_mcp_connection`). Each area is a row in `app.ai_mcp_link` holding that area's link secret RSA-wrapped to the
  connection (AAD `ai_mcp_link`, bound to connection AND link) — so the service can **add** an area without knowing
  the token, and opens it only while a call carries the token. The database alone opens nothing.
  - The owner (who consented) manages it in the app: **Account → AI access** (`#/workspace/account/dostep-ai`,
    `frontend/src/app/aiAccess/AiConnections.tsx`): add an area — optionally with every area below it that they
    lead — after a review of the collections and the link used (an existing working link, or a new whole-area one),
    renew an area's link, remove an area, disconnect the assistant. **No OAuth re-authorization** for any of these:
    the change shows at the assistant's next call.
  - Every call checks every area on its own: the link works (ready, not expired, creator leads the area) AND the
    owner still leads the area. A connection with no working area stays connected: `list_collections` answers an
    empty list with the address where areas are added (no 401, so no re-sign-in is forced).
  - Service endpoints (owner's session): `GET /workspace/ai-connections`, `POST …/{id}/links {secret}`,
    `DELETE …/{id}/links/{accessId}`, `DELETE …/{id}`. A connection holds at most 20 areas, one link per area.
    A deleted link leaves every connection (ON DELETE CASCADE).
  - Old tokens (a dot-joined list of link secrets) and `/mcp/<link>` keep working unchanged; they cannot be extended
    — reconnect once. Without migration 0138 the service issues old-style tokens as before.
- **Without OAuth**, a client can use `https://api.recreatio.pl/mcp/<link secret>` (the same secret as the AI link):
  for MCP Inspector or a ChatGPT server set up with "No authentication". The path then holds the secret, so host
  access logs may record it — prefer OAuth.
- Without credentials `/mcp` answers 401 with
  `WWW-Authenticate: Bearer resource_metadata="https://api.recreatio.pl/.well-known/oauth-protected-resource/mcp"`;
  with only dead links, 401 with `error="invalid_token"` (the client re-connects).
- CORS: `/mcp`, the metadata, `/oauth/register` and `/oauth/token` answer any origin without cookies (browser-based
  clients); consent calls (`/oauth/request`, `/oauth/approve`, `/oauth/deny`) need the user's session.

## Connecting ChatGPT

1. In Recreatio: an area → Dostęp → "Dostęp dla AI" → make a link — by default for the **whole area** ("Cały obszar —
   także zbiory, które dojdą później": a library or base created later is included by itself, migration 0128), or
   for chosen collections (or make it later on the consent page).
2. In ChatGPT: Plugins (chatgpt.com/plugins) → **+** → "Add custom MCP server" → Server URL
   `https://api.recreatio.pl/mcp`, Authentication **OAuth** → confirm the warning → "Create as a plugin" → install it.
3. ChatGPT opens Recreatio's consent page: sign in, tick the links, **Zezwól**. ChatGPT returns with the connection.
4. In a chat (Work mode), type `@` and choose the plugin, then ask, e.g. "Find all comments on John 21 and summarize
   their arguments and objections."
5. More areas later: Account → **AI access** → the connection → **Add area** → choose the area (and, if wanted, the
   areas below it) → review the collections and read-only permissions → confirm. ChatGPT sees them at its next
   `list_collections`, next to the areas it already reads.

Revoking: Account → AI access → **Remove from connection** (one area) or **Disconnect assistant** (all), or delete
the link (area → Dostęp → Dostęp dla AI → Usuń) — each takes effect at the next call. Removing the plugin in ChatGPT
forgets the token on ChatGPT's side.

## Testing and troubleshooting

- **Inspector**: `npx @modelcontextprotocol/inspector --cli https://api.recreatio.pl/mcp/<link secret> --transport http --method tools/list`
  (or the Inspector UI with OAuth against `https://api.recreatio.pl/mcp`).
- `401` without `invalid_token`: the client sent no token — the OAuth connection is missing.
- `401 invalid_token`: the connection was disconnected or has expired (a year), or — for an old token — every
  authorized link was deleted, expired, or its creator no longer leads the area — re-connect.
- Only one area shows (e.g. only „CogitaTemp”): the assistant holds an old token, or its connection has only that
  area. `get_access_overview` says which (`access: "token"` = old, fixed list). Reconnect once if old, then add
  areas in Account → AI access.
- Drive for 0138: `scratchpad/mc/connections-e2e.mjs` of session 719fcce1 (33 checks on LocalDB `rc_mc`: OAuth →
  connection, add/remove areas on the same client, hierarchy over an unauthorized middle area, another account
  refused, deleted links leave, empty connection stays connected, old tokens and the path form, revoke → 401).
- `ready: false` in `list_collections`: the collection's snapshot is not built yet; someone who writes in the area
  opens Recreatio (the Dostęp tab refreshes stale snapshots). A collection created after the link appears this way
  at once when the link follows the whole area; the browser that created it builds its first snapshot.
- A new collection does not appear at all: the link was made for chosen collections — Dostęp dla AI → Zbiory → tick
  "Cały obszar" (or the collection).
- The consent page says the request expired: it lasts 15 minutes — start again from ChatGPT.
- Local drives (LocalDB): `scratchpad/mcp/mcp-e2e.mjs` (official MCP TypeScript SDK as the client: OAuth discovery,
  DCR, PKCE, consent, token, all tools, `J 21`, grounds/objections, paging, Polish, errors, revocation, the path
  form, and the three text tools) and `mcp-consent-browser.mjs` (the consent page in a headless browser);
  `scratchpad/ai/follow-texts-api.mjs` (a link following its area, full texts over MCP, privacy of another area's text).

## Cogita layers (2026-12-11)

How an AI builds or migrates a world with layers ([cogita-layers/](cogita-layers/SUMMARY.md)):

- **Guides and formats.** `get_import_format guide-layers` (`templates/cogita/warstwy-AI.md`: base / narrative /
  worksheet / class layer, the knowledge model — `scope` + `owner`, every bound question in a group with a base member —,
  when to use which layer, how to migrate story units, parts and lines); `example-layers` (one whole course, Misja ISS:
  media, two episodes, a worksheet, a class session — the same object as `LAYERS_EXAMPLE` in `layers/layersFormat.ts`);
  `knowledge-base` has a part „Warstwy” with every key. `guide-good-world` and `guide-world-map` point to them.
- **`get_knowledge_setup`** has sections `media`, `episodes`, `worksheets`, `classSessions` (Polish `nagrania`, `odcinki`,
  `arkusze`, `zajecia`), paged like the others, and `cards.scopes` (counts per scope, owners with their questions,
  orphans). Old bases without layers show none of this (snapshots stay byte-equal).
- **`check_import`** runs the layer rules (`layer.*`, the same `layerChecks.ts` as the app: `must` blocks). Media come
  by `"package": "media/<file>"`; `start_upload` also takes a **ZIP** (`course.json` + `media/…`, ≤ 2 GB, read from a
  self-deleting temp file — only `course.json` and the file list, never the media). The ZIP's paths go to the
  bundle as `packageFiles`: a medium an episode names and the ZIP lacks is `layer.mediaMissing` (once); a missing path
  of a medium no episode names, a medium without `package`/`file`, and files no medium names are listed by
  `AiMcp.Upload.cs`. The media are sealed only when the owner imports the ZIP in the app.
- **`get_world_checks`** lists the `layer.*` codes with fix hints and the narrowed `map.cardsWithoutSlide` /
  `map.cardsTaughtByUnit` / `map.lineStartsMid`. When the service computes them itself (older snapshot, small base) it
  passes the state of each medium's `app.library_file` row (`MediaStatesAsync` → input `media`), so a deleted file is
  `layer.mediaMissing`; "unreadable" is known only to the browser.
- Needs the API deploy (new bundle `ImportCheck.js`, `Library.Media.cs`, ZIP upload). No migration.

## Cogita problem-solving workspaces (2026-12-13)

Workspaces = worksheets with brief, resources, methods, a task graph, findings and a deliverable ([cogita-workspaces/](cogita-workspaces/SUMMARY.md)):

- **Formats and guides.** `knowledge-base` part „Warstwy” has the workspace section (`workspacesDescription`); `guide-workspaces`
  (`templates/cogita/warsztaty-AI.md`: when a workspace, the parts, the DAG and verified values, four disciplines, checks, checklist);
  `example-workspace` = `WORKSPACE_EXAMPLE`; `guide-layers` points to them.
- **`get_knowledge_setup`** section `worksheets` (`arkusze`) passes the new keys as stored.
- **`check_import` / `get_world_checks`** run the `workspace.*` rules (same `layerChecks.ts` as the app; `must` blocks the import).
- Needs the API deploy (regenerated `ImportFormats.json`, `ImportCheck.js`, `ImportCheck.locales.json`). No migration.
- **Learning path per task** (2026-12-13, „Teach me how to solve this task”): format section `s24Teach`, `guide-workspaces` §16,
  codes `workspace.teachTowerUnknown` / `teachGroupUnknown` / `teachGivesAnswer` (should), `teachNothing` / `teachCycle` (info) in
  `check_import` and `get_world_checks` (only tasks with `teach`); `get_knowledge_setup` passes `teach` as stored.
- **Labs** (2026-12-14, cogita-workspaces L1–L11): format section `s25Labs` (intro/cover, `orient`, statements, `@sheet#id` shared
  materials, images, method kinds), `guide-workspaces` §17 with a migration note, `example-workspace` with statements; codes
  `workspace.findingNoStatement` / `imageNoAlt` (should), `statementPlaceholder` / `materialUnknown` (must) in `check_import` and
  `get_world_checks` (text in `AiMcp.WorldChecks.cs`). Needs the API deploy.

## Cogita story episodes (2026-12-13)

Interactive stories and audiobooks as episodes played through a flow ([cogita-stories/](cogita-stories/SUMMARY.md)):

- **Formats and guides.** `knowledge-base` part „Warstwy” has the section on episode flows and media on slides (every key, a small
  example); `guide-layers` §4a (an episode can be a flow); `guide-stories` part 12 teaches writing such a story (stages, opening,
  stakes, interactions as the characters, radio-play rhythm, writing for the ear, checks, checklist); `example-story` =
  `STORY_EXAMPLE` („Herbata w schronisku”, a short syntax example). The former story-unit course is `example-story-unit`.
- **`get_knowledge_setup`**: episodes show their `flow`, flows their `use`; `cards.episodeMedia` per episode (steps with/without
  audio, sync coverage, declared/attached media, duration). SNAPSHOT_FORMAT was not raised: old snapshots gain it at their next
  rebuild (any change or import).
- **`check_import`** runs the `story.*` rules with the layer rules (one implementation, `layers/storyChecks.ts`); the JSON alone is
  enough — a declared medium without a file is `story.mediaNoFile` (info). A ZIP upload keeps the text of its `.vtt` files (≤ 2 MiB)
  and hands them to the bundle as `packageFiles` items `{path, text}`, so a `syncFile` is read into `sync` as in the app; a declared
  file the ZIP lacks is a warning.
- **`get_world_checks`** lists the `story.*` codes with fix hints; episode flows never get `path.*`, `line.*`, `fork.*`,
  `mistakeTag.*` or map line findings.
- Needs the API deploy (regenerated `ImportCheck.js`, `ImportCheck.locales.json`, `ImportFormats.json`, `AiMcp*.cs`). No migration.

## Texts of a text lab in the checks (2026-12-21)

- `check_import`, `check_drawing` and `get_world_checks` read the places a scene names (`"world": {"texts": [{"work", "loc"}]}`) out of the
  collections of this access (`AiMcp.LabTexts.cs`, located as `read_text` does, at most 40 per call) and try segments, goal and solution on
  them. Not shared, unreadable or not there: named with the reason, the solution is not judged.
- Needs the API deploy. No migration.

## Snapshot state (2026-12-06)

- **Built without the owner doing anything:** right after a collection is created (`ensureAiSnapshot`, up to four tries),
  right after every import (Scriptorium, Library, Cogita — `store.refreshAiNow`), 45 s after other writes, and when a
  writer first opens the collection in a tab (`aiCatchUp`) if it is missing, stale or of an older format.
- **Versioned format:** the stored stand is `<mark>:f<SNAPSHOT_FORMAT>` (`aiAccess/snapshotFormat.ts`). The service
  compares only the stand (`AiAccess.MarkBase`) for `fresh` / `SnapshotCurrent`; the browser treats a missing or
  older format as stale and rebuilds. `app-ai-snapshot-check.mjs` measures the shape of the snapshots and fails until
  `SNAPSHOT_FORMAT` is raised when it changes. (A stand without format — every snapshot before this — is rebuilt once.)
- **Visible:** the work view shows "AI sees the state of 17:31" / "changed since" / "older form — being rebuilt" /
  "not yet built" / a failure, with "Refresh for the AI now" (`AiSnapshotState.tsx`). A Scriptorium whose works could
  not be computed carries `worksFailed`; `get_work_briefing` and the other work tools name the reason.
- Needs the API deploy for `MarkBase` (until then the service reports `fresh` / `SnapshotCurrent` = false for new
  snapshots; the browser decides on its own and does not rebuild in a loop).

## Circles in the snapshots (2026-12-25)

Every collection keeps its own snapshot (`aiAccess/aiSnapshot.ts`). A narrower circle's additions (kind `addition`) stand only
in that circle's snapshot, each with the id of the thing it adds to (`data.of`, also in `refs`); they are never merged into the
wider collection's snapshot, so an AI link to the public collection alone shows nothing of them. `get_import_format` lists
`collection-set` (one import for a set of circles) and its example; `check_import` checks such a set per circle.

## Several worlds (2026-12-26)

Design: COGITA-WORLDS.md, step 4e. Every knowledge base keeps its own snapshot; what it says of others stands in `setup.world`
(`frontend/src/app/cogita/worlds/aiWorld.ts`): handle, groups, home, from, movedTo, what it needs (`outer`) and proves (`proves`) elsewhere,
and its `towers` with their needs for the checks. `SNAPSHOT_FORMAT` 6; it is absent when the base has nothing to do with others. The
service gives nobody this part as it is.

- **Nothing about a base the access does not include**: no name, id, count or hint. A reference to it reads exactly like one to a name
  nobody has (`state: outside`, only the reference as written). This also covers the names the referring base itself carries: until
  2026-12-26 `Worlds` gave name and id of bases that were not shared. The browser leaves such names out of the snapshot of a link too
  (`onlyKnownNames`); the service checks again, because one connection may hold several links.
- **A home says nothing of its additions**, shared or not: only an addition names its `Home`, and only when that is shared.
- **Groups**: `get_knowledge_setup` lists each group of the base with its members among the shared bases (newest name wins, an addition is no
  member); `search_entries` takes `group`.
- **A base that was cut leads on**: a name that is no longer there is looked for in the shared bases it moved parts to (`movedTo`), by its
  lasting name or id; otherwise it is `broken`, without a word about where it went.
- **What binds** (`AiAccess.BindsOutside`): a field with `"prerequisite": "up"`, `needs` and `covers` of a question.
- **Checks between worlds** (`AiMcp.Worlds.cs` `OuterFindingsFor` → `recreatioOuterChecks` in `ImportCheck.js` → `importCheck/outer.ts` → the
  app's own `worlds/outerChecks.ts`): only references that lead to a shared base are handed in. They are not in the snapshot, because its
  reader may not know the other world. When they cannot run, `note` says so and the other findings stand.
- **`check_import`**: the service hands the bundle what the references of the document lead to (`worldRefs`). Missing in a shared base: a
  warning. Not shared or unknown: one and the same line of `advice` per handle, never an error. A document for a home that names an
  addition is held, as in the app, only when the addition is shared with the access.
- **Files** (`worlds/settingsFile.ts`): an export carries `groups`, and `home`, `from`, `movedTo` for reading only; an import skips these three,
  adds `worlds` and takes none away. So settings read here and imported again lose nothing that the service left out.
- Tests: `AiAccessChecks.WorldsTogetherAsync`, `frontend/scripts/app-worlds-ai-check.mjs`. Needs the API deploy.

## Cantorium (2026-12-25)

- **What the AI sees:** a studio (part `studio`) can be part of an AI link like any collection (the panels list it beside the
  others). Its snapshot is built in the browser by `cantorium/links/aiStudio.ts` (loaded only when a link holds a studio) from
  the pure `cantorium/links/aiBrief.ts`: one light entry per session (`kind` `session`, found by `search_entries`) and the field
  `studio` — per session the score and tracks, per note with something to say (open suggestion, correction, decision, deviation
  at or above the track's thresholds, uncertain alignment, a written note not sung) bar, beat, syllable, written pitch, cents
  (center minus target, negative = flat) and ms (positive = late), rounded to integers. At most 30 sessions (newest first) and
  120 notes per track (the clearest problems stay; `cut` says how many were left out). A track worked on in the control room also has
  `regie` (2026-12-26, `links/aiRegie.ts`): the state per phrase, the open questions, the singer's marks with chips, the places to
  sing again with reasons, and what was decided — read from the track's sealed review, as the control room last wrote it. Never audio, file ids or a singer's name.
- **Takes that count:** the comp's segments (notes inside each segment), else the active take, else the newest lane. A take
  whose analysis is missing, of another version or unreadable is named in `counts[].analysis`; no analysis runs for the snapshot.
- **Server:** `AiAccess.ReadSnapshot` keeps `studio` for part `studio`; `get_cantorium_sessions` filters and pages it and adds
  the `say` lines. Needs the API deploy (no migration); an older API ignores the field and the panel and refresh work as before.
  Checked by `node scripts/app-cantorium-check.mjs aibrief` (a bass note sung 25 ct flat and 40 ms late comes out with its bar
  and syllable) and `StudioMcpChecks.cs`.
