# Architecture

How REcreatio is built today (2026-10-23). Every visible text is localized (English default, German, Polish —
[LOCALIZATION.md](LOCALIZATION.md), 2026-11-05). The domain documents — [LIBRARY.md](LIBRARY.md), [LITURGY.md](LITURGY.md), [SCRIPTORIUM.md](SCRIPTORIUM.md), [WORK.md](WORK.md),
[COGITA.md](COGITA.md), [CHAT.md](CHAT.md), [INTERACTIVE.md](INTERACTIVE.md), [MCP.md](MCP.md), [PREVIEW-MCP.md](PREVIEW-MCP.md) — go deeper into their parts; [JSON.md](JSON.md) lists the JSON export/import of every part (2026-10-29), the formats an assistant reads over MCP; [TRANSFER.md](TRANSFER.md) records how the old data forms were removed and what is left.

## The idea in one paragraph

The browser holds the keys; the service holds ciphertext and checks signatures. Access is a key: whoever holds an
area's epoch key reads what is sealed under it, and a signed certificate says what a role may change. A role is a
key pair plus a symmetric role key; roles hold other roles (a key grant + a signed edge), so walking the graph from
the account's root is walking the keys. Pages, forms, calendars, chats, the Library, the Scriptorium and Cogita all
live in **areas** and use this one mechanism.

**Content in three parts** (2026-10-23). The **Library** normalises every reference (works, quotes, persons, media
files); the **Scriptorium** holds the writing (texts, deliveries, projects, the owner's text types); **Cogita** holds
the knowledge (the owner's own kinds and entries, questions, templates, revisions, flows, views). The Scriptorium
cites the Library and links to or embeds Cogita, Cogita cites the Library, the Library points only at itself; since
2026-11-15 a Cogita entry may also point back at a Scriptorium text or structure node (the knowledge of a work,
[WORK.md](WORK.md)) — a reader who cannot open the target sees nothing of it — and backlinks show every direction.
All three share one sealed store, told apart by `app.library.kind`.

**One explicit exception: the AI link** (0126, 2026-10-24). Whoever leads an area can make a read-only link for an
AI assistant to the area's Library, Scriptorium and knowledge bases (the ones chosen, nothing else). Its browser
builds a readable snapshot per collection, sealed under a key that only the link opens; the service opens those
snapshots only while a request carries the link. See **Keys → AI access** below.

## Repository layout

| Path | What |
|---|---|
| `backend/Api` | the service: ASP.NET Core minimal APIs, `static partial class` per domain, raw SQL (`Microsoft.Data.SqlClient`) |
| `backend/Api/Sql` | migrations, embedded into the assembly and run by `migrate`; `diagnostics/` holds read-only checks |
| `backend/Kernel` | bytes only: AES-256-GCM sealing, RSA (OAEP wrap, PSS sign), AAD, canonical records, ids. No domain knowledge |
| `backend/Api.Tests`, `backend/Kernel.Tests` | console check programs; `Kernel.Tests/wrap-vector.json` is a cross-language vector |
| `frontend/src/app` | the application (React 18, TypeScript, Vite) |
| `frontend/src/legacy` | six content files read only by the fixture generators `scripts/cogita-home.mjs` and `scripts/presentation-home.mjs` |
| `frontend/scripts` | `app-*-check.mjs` (logic checks, bundled with esbuild from source paths), fixtures, Android tooling |
| `templates/cogita` | ready schemas for a knowledge base as JSON files (`komentarz.json`, `komentarz-biblijny.json`, `slownik.json`, `psalterz.json`, `wywod.json`), imported by the owner under Schemat → JSON; nothing of them is in the frontend. `wywod-AI.md`: how an AI prepares a work's leading question and argumentation as an importable document (WYWOD.md) |
| `frontend/thunderbird` | the Thunderbird add-on „recreatio.pl — Pliki przez link” (0125): a FileLink provider that sends large attachments as the same encrypted links as an SMS; it bundles `phone/shareSeal.ts`, holds only a connection (no account), built by `npm run thunderbird:xpi` (README.md there) |
| `frontend/mcp` | the local MCP server `recreatio-preview` (2026-10-27, [PREVIEW-MCP.md](PREVIEW-MCP.md)): an assistant sees a page JSON rendered by the real app (`preview.html`) in headless Edge/Chrome — every screen size, slide, scene and transition — with measured findings; `.mcp.json` at the root registers it for Claude Code |
| `frontend/android` | Capacitor shell in two editions (`productFlavors`): `play` for everyone, `sms` with SMS, MMS, the phone's contacts and the BLE lamp transmitter (`src/sms/`, installed by hand); `docs/` is the built website for GitHub Pages |

## Frontend

Entry: `src/main.tsx` keeps an access link out of the address, starts the Android shell when present, then mounts
`app/mount.tsx` (theme, CSS) → `app/App.tsx` (routing by hash: public pages, links, seat portals, the workspace).
`routes.ts` is the one place where addresses are built and read.

| Folder | Responsibility |
|---|---|
| `core/` | crypto (`crypto.ts`, `canonical.ts`), the key ring (`keys.ts`, `ringOf.ts`, `keyring.ts`), session and kept keys (`session.ts` tells „no network” from „nobody”: `sessionNow`), signing in without the network (`away.ts`, 2026-10-28: in the app, while it keeps copies for the time without network, the salt and the master key's envelope sealed under the device key; Argon2id of the password opens it; back online the same key signs in), names sealing, prefs, small utilities (`plural.ts`, `dayMath.ts`, `masonry.ts`), readers of unknown JSON shared by every `*Json.ts` (`jsonKit.ts`); quantities and units (`quantities.ts`, a QUDT subset with factors to SI — step 13); the JSON formats as a tree (`jsonTree.ts`: every importable format is a node that says only its own keys and names the formats inside it; the description beside an import, its outline and its insertable samples are assembled from the tree, each node once; since 2026-10-29 every part has one — calendar, masses, tasks, bookings, chat, contacts, roles, persons, addresses, lamps … — each as a pure `<part>Json.ts` beside its panel, listed in [JSON.md](JSON.md)); **appearance** (`theme.ts`, 2026-11-06): light/dark/device, colour family, contrast, text size, corners per device (`recreatio.look`, applied early in `index.html`); dark is `:root[data-mode="dark"]` — never `prefers-color-scheme` in CSS, `isDark()`/`useDark()` in code; an open page may impose its own (`holdPage`) |
| `ui/` | the design system: tokens and components (`ui.css` → `tokens.css`, `components.css`, `frames.css`, `kit.css`), `Icon`, `Menu`, `Modal`, `PageHeader`, `Loading`, `ask`/`toast` (`dialogs.tsx`), `later` (lazy parts), `useWidth.ts` (width of an element); colour families `schemes.css` (`[data-scheme]`, oklch from one hue, also on single elements) |
| `styles/` | the screen styles, imported in order by `app.css` (the order is part of the cascade) |
| `shell/` | frames (workspace, plain, public), sign-in, unlock, crumbs, search palette, phone bar; the shell without network or account (`AloneShell.tsx`, chosen in `App.tsx`: SMS in the SMS edition, Nauka bez internetu everywhere) |
| `workspace/` | the workspace views (Teraz, alerts, starters, recent), cached view data (`viewData.ts`) |
| `account/` | Konto: own data, keys and devices, deletion, the transfer page; Wygląd (`AppearancePage.tsx`, `#/workspace/account/wyglad`) |
| `roles/` | role graph, creating roles and holders, signing edges, member roles of forms |
| `areas/` | areas: people, access, settings, data controller, audiences; 0133 areas with a kind ([EVENTS.md](EVENTS.md)): the profile and its card (`profile.ts`, `profileItem.ts`), the kind tab with its tools (`AreaKindPanel.tsx`, in parts: `kindBase.tsx`, `KindTerm.tsx`, `KindCard.tsx`, `KindBases.tsx`, `KindAfter.tsx`; creating an area of a kind: `kindCreate.ts`), the whole area as one JSON document for an AI (`areaJson.ts`, `areaImport.ts`, `areaExport.ts`, `areaJsonText.ts`, `AreaJsonPanel.tsx`); 0134 schools and classes: programs and their realization per class (`school.ts`), the tabs (`SchoolTools.tsx`, `SchoolMatrix.tsx`, `ClassTools.tsx`, `ClassJournal.tsx`) |
| `communities/` | 0137 Wspólnoty ([COMMUNITIES.md](COMMUNITIES.md)): a tree of areas with positions (roles), persons (one link holding all their roles) and the five setup steps per unit, inheritance and blueprints (`community.ts`), the format `recreatio/community` (`communityJson.ts`, examples `communityExamples.ts`), compiled into area documents and tree access (`communityCompile.ts`), run by `communityImport.ts`, sealed per area (`communityStore.ts`, `app.area_setup`); the views: list and merge (`Communities.tsx`), wizard, settings, React Flow map and phone list, persons, staffing, history; `#/moje` for link holders (`MyUnits.tsx`); `ManagedBy.tsx` on area pages |
| `links/` | access links (a link is a role), joining, sharing |
| `aiAccess/` | the AI link of an area (0126): the panel "Dostęp dla AI" in the area's Dostęp tab (on a private area under its name) — make, show again, extend, change collections, delete (`AiAccessPanel.tsx`, lazy); keys, service calls and refreshing (`aiAccess.ts`; after every write to a collection that a link copies, the snapshot is rebuilt when things are quiet — hooked in `libraryStore.ts`); the snapshot itself, computed from the open stores with titles and references resolved only inside the link (`aiSnapshot.ts`) |
| `preview/` | the preview of a page document (`preview.html`, 2026-10-27, [PREVIEW-MCP.md](PREVIEW-MCP.md)): the page the import would produce (`previewDoc.ts`, through `planImport`), what the import ignores or reads differently (`previewLint.ts`), a read-only layer between app and service (`previewFetch.ts`), placeholders for requested files (`previewFiles.ts`), waiting and measuring (`previewProbe.ts`), one module in every size (`ModuleMatrix.tsx`), the page itself and `window.recreatioPreview` (`PreviewApp.tsx`); the app gives it `pages/previewControl.ts` (slide track and presentation drive held at an exact place) |
| `seats/` | a person's place behind a personal link: portal, verification, seat chat |
| `forms/` | forms: fields, layout and logic (the filled form kept short: controller, sealing and "you run it" behind buttons, consent wording behind „Treść”, „Akceptuję wszystko” over several consents, long texts folded — `FormInfo.tsx`, 2026-12-04), submissions (`submissions.ts`, `revisions.ts`, `valueCheck.ts`), the office (`FormOffice.tsx` + `useFormOffice.tsx`), SMS, tables, JSON; needs (`needs.ts` — what a need is: wordings, settings such as how minors are recognised and how they take part, the shape for a choice; `needPlan.ts` — what a need holds and the plan to turn it on, reshape it or take it over from a document; `formTemplates.ts` — doing it; `needsJson.ts` and `formFormat.ts` — "needs" in JSON and the form's node of the JSON tree) |
| `steps/` | steps of a person after a form: marks, tasks, bookings, chats, learning |
| `calendar/` | calendars, events and tasks, programmes, agenda; 0132 appointment schemes ([APPOINTMENT-SCHEMES.md](APPOINTMENT-SCHEMES.md)): sealed schemes and plans per calendar (`scheme.ts`, `calendarDocs.ts`, `SchemeEditor.tsx`, `PlanEditor.tsx`, `PlanApply.tsx`, `CalendarDocsSection.tsx`, `schemeJson.ts`), values (`schemeValues.ts`, `SchemeInput.tsx`), records on an occurrence with rules (`records.ts`, `RecordsPanel.tsx`), flows (`flow/`: model, liturgy computation, runtime, React Flow editor), templates (`templates/`) |
| `masses/` | masses, confessions, devotions; the office (intentions, plan, terms, printing) |
| `bookings/` | resources that can be taken; offers, claims, the slot card |
| `chat/` | chats: the kit (`ChatKit.tsx`, `ChatLog.tsx`, `Composer.tsx`, `ChatChrome.tsx`, `DayJump.tsx` — the date label as a calendar, also in the SMS), the three rooms (`ChatPage`, `PageChatView`, `SeatChatView`), topics, features |
| `pages/` | the page registry and editor, parts (`parts/` — one file per kind), slides, presentation (with its storyboard: gates, values, the `question` part, run in the browser or in Cogita — `presentation/story.ts`, `storyRun.tsx`; the storyboard read as a Cogita flow — `storyFlow.ts`, loaded for a flow by `storyOfPage.ts` and played in Nauka by `PresentationInNauka.tsx`, step 12; COGITA.md §8), sealed pages (`pageSeal.ts`, `pageSealing.ts`), motion, interactive drawings (`motion/live*`, `expr.ts`: values, simulation, controls, rules; worlds of things — `liveWorld.ts`, `liveEdit.ts`, `liveWorlds.ts` (balance, gears); random tasks of comparable difficulty — `liveTask.ts`; the world panel — `LiveWorldPanel.tsx`, `liveSync.ts` — INTERACTIVE.md), event parts, JSON import/export; a module’s state in the address under its own scope (`partQuery.ts`, step 9); the **design of a page** in grid mode (`pageStyle.ts` in `look.style`, JSON key `"style"` described in `pageStyleText.ts`; drawn by `PageStyleView.tsx`, edited in `PageStyleEditor.tsx`, CSS `styles/appearance.css`; check `app-page-style-check`) |
| `lab/` | the physics laboratory, page part `physics` (LAB.md): the engine in code, experiments as JSON scenes. The frame with fullscreen (`LabFrame.tsx`), camera, loop and gestures (`labView.ts`, `labViewBox.ts`), shared bits of the shell (`labShellBits.tsx`), recorder (`labGraph.ts`), drawn values (`labRandom.ts`), liquids (`fluid.ts`), the editor (`LabEditor.tsx`). `physics/`: rigid bodies (SAT contacts, block solver, joints), basins with pressure, buoyancy, jets and pipes, scenes, presets (`fixtures/lab-fizyka.json` from `scripts/lab-examples.mjs`). `particles/`: the 2D particle laboratory, page part `particles` (documentation/particles/ — its own ARCHITECTURE.md and SIMPLIFICATIONS.md): the engine runs in a Web Worker (`engine.worker.ts`, `engine/` — particle store, neighbour grid, multiphase PBF in Jacobi kernels `solver.ts`, the band of air `band.ts`, species database `species.json` with sources, scenes, the step), drawn with WebGL2 (`render/`), the page side in `host.ts` and `ParticleLab.tsx`; with all cores (helper workers on shared memory, `runner.ts`, `helper.worker.ts`) only in its own tab `lab.html` (`src/lab.tsx`), made cross-origin isolated on GitHub Pages by the service worker `public/lab-sw.js`, which serves that page only; headless Vitest tests in `tests/` (`npm run test:particles`, the long one `npm run test:particles:slow`). `lab2d/`: the 2D lab engine v2, page part `lab2d` (documentation/lab2d/ — ARCHITECTURE.md, SIMPLIFICATIONS.md, MILESTONES.md, the sandbox plan SANDBOX.md): fields on an Eulerian MAC grid, water as APIC particles, bubbles as objects; `engine/` (grid, particle and bubble stores, multigrid solvers `solver.ts`, liquids of several materials (water, rapeseed oil — viscosity and drifting droplets, M2a), salt dissolved in the water (Pitzer water activity, boiling and freezing point, brine properties, crust — `solution.ts`, `salt.ts`, M2b), gas, regions, heat (particles of a cell share heat and salt at the diffusion rate, salt diffuses between cells — `exchange.ts`), baked clips (computed once, kept in IndexedDB, played back without computing, continued live from any frame — `clip/`; the lab never starts by itself, a module can bake on opening, one lab can offer several scenarios), bubble model, phase change, materials database `materials.json` with sources, IAPWS-IF97, scenes and tools `edits.ts`, budgets), drawn with WebGL2 (`render/`) from the worker `engine.worker.ts`, the page side in `host.ts`, `Lab2D.tsx`, `panels.tsx`; the accelerated view (button "Widok przyspieszony", M1e): the whole step on WebGPU in `gpu/` (kernels as WGSL strings `k*.ts`, `GpuEngine`, `GpuState` with upload/download for the tools, MGPCG `solver.ts`, the WebGPU renderer) run by `gpu.worker.ts`; presets in `presets.ts`, the page fixture `fixtures/lab2d-wrzenie.json`; headless Vitest tests in `tests/` (`npm run test:lab2d`, the long ones `npm run test:lab2d:slow`) and the benchmark `npm run bench:lab2d` |
| `modules/` | modules as own things (forms are modules), their settings and JSON; one reader and one importer of a module document (`moduleWish.ts`, `moduleImport.ts`), used by the module manager and for every form of an imported page |
| `library/` | the Library — sources only: works, quotes, persons, files (LIBRARY.md); citations, catalogue lookup, books and quotes from photos, visibility by area, deleting many or a whole library, "Stare wpisy" for kinds that left; **the one markup reader** of the app (`libraryMarkup.ts` parses, `markupView.tsx` draws: sources as footnotes, own entries as links, statements with their blocks) — used by the Scriptorium, Cogita and the page `text` part (`LibraryLines.tsx`, `ui/richText.tsx`); since 2026-11-16 it also reads **tables** (`| a | b |`) and **fenced blocks**: code, or a **graphic** — ```chart (bar, hbar, line, stacked, share, scatter from a table), ```plot (functions via `pages/motion/expr.ts`), ```diagram, ```tree, ```timeline — read in `visual.ts` (pure; plain text for search/MCP), drawn in `visuals/Visuals.tsx` (own lazy bundle via `VisualBlock.tsx`; validated palette, data table, hover, keyboard), inserted from examples by `VisualInsert.tsx`; AI guide `templates/cogita/grafiki-AI.md` (`guide-visuals`), check `app-visual-check`; the statement rules for every kind with a `blocks` field (`blocks.ts`, `statement.ts`, `BlocksEditor.tsx`); the reference index over libraries, Scriptoria and knowledge bases (`refIndex.ts`, names and paths in `refLabels.ts`, pages one leads in `pageUses.ts`) and places in the Scripture (`bible.ts`); **one model of places** for every reference — schemes for pages, Scripture, documents, Aquinas, Tractatus, Investigations, outlines (`locations.ts`) — and **source texts** of works: format, checks, places → blocks, editions side by side (`sourceText.ts`), the work's box and JSON import (`SourceBox.tsx`, also "Dzieło z tekstem": a work and its text in one import — `sourceImport.ts`), the reader (`SourceReader.tsx`, lazy), "pokaż w tekście" under footnotes, quotes and Cogita places (`SourceJump.tsx`, `sourceFind.ts`); text parts are heavy entries, synced as rows and fetched by id (`LibraryStore.heavy`); **„W Wiedzy”** at a work and in the reader: the Wejścia z Biblioteki of readable knowledge bases, computed from the open stores, nothing stored (`anchorHits.ts`, `LibraryKnowledge.tsx`; WYWOD.md); **music** (2026-10-26): work kinds piece, score, recording and album with fields by kind, the tab Muzyka, files of scores and voice tracks of recordings sealed per library, saved at once and carried on a move (`music.ts`, `MusicFiles.tsx`, `LibraryStore.upload`), places in time (`locations.ts`, scheme `time`); **Liturgia** (0139, 2026-11-09, [LITURGY.md](LITURGY.md)): a second collection kind `liturgy` beside the books, in `liturgy/` — the nine kinds (`schema.ts`, zod), one wording per text with its structure beside it and the two views (`text.ts`, `LiturgyText.tsx`), earlier formats → version 2 (`migrate.ts`), references and the check of the whole graph (`resources.ts`), structural defaults, calendar and composition of hours and Mass (`defaults.ts`, `calendar.ts`, `compose.ts`), the JSON format like every part (`liturgyJson.ts`, `LiturgyJsonPanel.tsx`), saving in one go with a receipt (`persistence.ts`), its screens (`LiturgyHome.tsx`, lazy); only `names.ts` and `kinds.ts` are in the first bundle |
| `scriptorium/` | the Scriptorium — writing (SCRIPTORIUM.md): texts with plan, body and further information, deliveries (what was said and skipped), projects, the owner's text types (fields with the Cogita schema editor, read through a lens of Nauka), the editors, AI prompts, LaTeX and the pulpit plan, the public archive with axes from the text types' reference fields, the format `recreatio/scriptorium`; **works** in `work/` (2026-11-15, [WORK.md](WORK.md)): the structure tree with roles and purposes, dimensions and paths (`workModel.ts`), the knowledge of a work read from Cogita by field roles (`workKnowledge.ts`), occurrences and the register (`workMarks.ts`), the rulebook (`workRules.ts`), the checks (`workChecks.ts`), the context of a unit (`workContext.ts`), unit templates and cycles (`workTemplates.ts`), LaTeX per path (`workLatex.ts`), the AI briefing (`workBrief.ts`) and the views (`WorkView.tsx` and its tabs) |
| `cogita/` | knowledge bases in two parts of the menu (2026-10-24, `parts.ts`): **Wiedza** (`#/workspace/knowledge`: Wpisy, Dodaj, Schematy — Rodzaje wpisów, Sposoby dodawania, Sposoby wyświetlania; `KnowledgeParts.tsx`) and **Nauka** (`#/workspace/learn`: learning only), old addresses redirected; **the world map is its own Nauka page** (2026-11-26, `swiat[/<view>]`, `worldmap/WorldScreen.tsx`) — huge maps (2026-12-04, `worldmap/wmLod.ts`): lanes simplified in 4 levels and drawn every frame in screen pixels, a segment grid for hit-testing, level of detail by zoom (far: stick + dot, names only when big), ground as one base raster + a detail raster at rest, a minimum zoom, phone DPR capped — only there does the map lead a class (`WorldLandscape hosting`: live bar, class tools), with **„Na żywo”** above it (`follow/LivePanel.tsx`: every running lesson of the base, who leads it, take over, end, start); in the Wiedza a world display shows its settings and a link; the newest `follow-lead` event decides which tab leads (`followHost.ts`), the others stop sending; **towers shared, paths split** (2026-11-26): a flow says `use` self | lesson (`flowFitsMode` in `modes.ts`), the map draws the lines of one mode (`useShownWorld` in `worldmap/mapCore.ts`; teaching = „Prowadzę”, leading live, or following); **graphics for several slides** (doc kind `graphic`, JSON `graphics`, tab Grafiki — `GraphicsTab.tsx`): a step names one (`"drawing": "@g"` or with add/change/hide/set), the same graphic on the next slide stays and glides (`slideGraphics.ts`, check `app-slide-graphics-check`), slide transitions fade/slide/zoom/none (`slideTransition.ts`, `story.css`); with the owner's kinds only (no built-in content schemas; `question` and the other parts' kinds are built in; text types of Scriptoria are kinds — `kinds.ts`), statements on any kind with a `blocks` field (`statements.ts`), cards (`cards.ts`, `cardPalette.ts`, `cardBasics.ts`), revisions, flows, sessions, **competitions** (2026-12-02, `contest/`: started from the world map menu, panel (host only: live answers, people, statistics `ContestPortal.tsx` with charts `ContestCharts.tsx` — also on the main screen and every device after the end) and deciding main screen in the Nauka tab `zawody`, participants at `#/zawody`, server-time clock, pause / QR / readmit / merge — COGITA.md §10), games, forms for adding many entries at once and editing them in that shape (`addForm*.ts`, `AddFormEditor.tsx`, `AddFormRun.tsx`, `AddFormRows.tsx`); who reads a base is its area’s (`visibility.ts`, `BaseWho.tsx` — no per-item publishing since step 8), and pages read the base itself (`pageBase.ts`); one selection in steps for views and revisions, with kind axes (`selection.ts`, `views.ts`, `MatrixGrid.tsx`); **implied knowledge** (2026-12-04, `implied.ts`, setting `settings.implied`): right answers on cards above count for the basics below (computed in `gauge`, never stored) — reviews, the player, placement top-down and the map (dotted ring) use it; **maps** (2026-12-06, `ui/geo/`: `mapSpec.ts` reads the ```map block and the question key "map" — start view, area, zoom range, layers (no names by default), pins/dots/circles/regions/lines; `VectorMap.tsx` draws it with MapLibre from OpenFreeMap vector tiles, lazy via `MapView.tsx`; a "point" question answers on it; checked in `scripts/app-map-check.mjs`); **variant groups** (2026-12-06, `variants.ts`, question key `"group"`): questions testing the same thing share one computed state and count as one unit in reviews, due counts, towers, runs and placement; old kinds under "Stare wpisy" (`oldInBase.ts`); a flow can point at a presentation's storyboard and has narrators chosen by values (`flow.ts`, `presentationFlow.ts`, step 12); **adaptive flows** (2026-11-20, `adaptive.ts`): question exits partial / rightOnRetry / wrong:<tag> / pick:<i> with fallback, mistake "tags" on questions, "retry", the "onWrong"/"onRight" shorthand expanded by `readFlow` (the editor reads it `authored`, `AdaptiveEditor.tsx`), run conditions session / lastAnswer / streak (`logic.ts`, `FlowState.log`), help steps out of path, map and counters (a loop instead), warnings and preview lines on import, branch insight for authors in the class statistics (`KnowCharts.tsx`), checked in `scripts/app-adaptive-check.mjs`; **structures** (Wywód, 2026-10-25): structure fields declared on the owner's kinds, trees ordered by the place in the work, text order (`structure.ts`), the Struktura drawn whole and the entry page's structure (`StructureView.tsx`; short or whole theses, all levels or level by level — `outlineLevels.ts`), views opened at a node (`viewFrom`), and Wejścia z Biblioteki (`anchors.ts`, `AnchorList.tsx`); **questions and the learning order** (2026-10-27): the one question kind with its thirteen types (`questionTypes.ts`, editor `QuestionFields.tsx`, pair cards in `cards.ts`), the learning order from fields declared „Kolejność nauki” — levels, gates, basics pulled in, the path (`prerequisites.ts`, `LearningPath.tsx`), statistics counted three ways (`measures.ts`, `Progress.tsx`) and who learns on a page (`pageLearner.tsx`); learning without the network (`offline.ts` copies per account, `AwayLearn.tsx` — the login on the device, the copies, a run); the template `templates/cogita/pytania.json` is generated by `scripts/pytania-template.mjs`, the appendices of `ksiazka-AI.md` by `scripts/ksiazka-guide.mjs` |
| `notify/` | the bell and its digest; push for the app |
| `phone/` | the SMS edition of the app (Gradle flavour `sms`): SMS and MMS from the phone's own store, shown like Rozmowy (`SmsApp`, `smsChat.tsx` built from `chat/ChatKit`, `Composer`, `SmsSheet` for "Napisz SMS"), the own number per conversation and per contact group on a phone with two SIMs (`lines.ts`, `LinesView`), muting, blocking spam and deleting conversations (natively `Spam.java`), the sealed SMS archive (`smsArchive.ts`: batches per conversation with outlines and the own number per message; owned by a chosen role, `archiveSettings.ts`), replies written in the browser and sent by the phone that has the conversation's number (`outbox.ts`), sending later (natively, `ScheduledSms`), choosing messages and reading them large (`reading.tsx`), the list items (`smsItems.tsx`), forwarding them as one message or each as its own SMS, unsent text kept per conversation when the view changes (`smsDrafts.ts`), files sent as encrypted links (the bytes in `shareSeal.ts`, shared with the Thunderbird add-on; the service calls in `share.ts`; the page `SharedFile.tsx` behind the route `#/plik/<secret>`, no account needed; `Shares.tsx` lists the own links, also those sent from Thunderbird, and makes new ones without an SMS — picked, dragged onto the page or pasted, uploaded one after another by `shareQueue.ts`, which keeps going when the page is left; `fileDrop.tsx` lets the whole page take dragged files, also the browser reply; `ShareConnections.tsx` connects Thunderbird — a code shown once, the list, „Odłącz”), the own address book (`ContactsApp`, `contactStore.ts`, vCard) and its copy in the phone's contacts; SMS without a network or an account (`shell/AloneShell.tsx`, chosen in `App.tsx`, next to Nauka bez internetu); the shell loads only `here.ts` |
| `lamps/` | lamps controlled over Bluetooth LE by the SMS edition (native `LampPlugin`): devices with their signals, sealed in the own area (`lampStore.ts`); payloads parsed into AD structures and rebuilt as Android's `addManufacturerData` (`adv.ts`, `FrameView`); sending one after another with a console and history (`transmit.ts`, `LampConsole`); learning from a remote by scanning — strongest sender, runs, repeating pattern, nRF Connect logs (`learn.ts`, `LampLearn`); a pace (pause between transmissions, limit per frame) applied at sending time (`pace.ts`: one pair of sliders for the buttons, one per timer); timers at times of day with several actions, run by the phone's own alarm even with the app closed (`timers.ts`, `TimerList`, `TimerEdit`; native `LampTimers`) |
| `registry/` | addresses (postal parts), Kartoteka |

Conventions:

- **One concern per module, about 800 lines at most.** A long component keeps its state in a hook beside it
  (`useFormOffice.tsx`, `useFormCard.ts`). One exception on purpose: `pages/slides/useSlideScroll.ts` is a
  line-for-line port of tuned gesture code (plus two marked additions: `keyboard`, and "Staying put", which keeps
  the reader on their slide when slide sizes change). A few modules are still a little above the mark (`useFormOffice.tsx`,
  `cogita/schema.ts`, `pages/presentation/PresentationView.tsx` and `presentation.ts`, which the fixture
  generators read by name).
- **Import what is declared, where it is declared.** No pass-through re-exports.
- **Pure logic in `.ts`, views in `.tsx`.** The check scripts bundle the `.ts` modules directly.
- **Lazy where it is heavy.** Workspace views and page parts load through `React.lazy`/`later`; vendor chunks
  (reactflow, zxing, dnd-kit, hash-wasm) are split in `vite.config.ts`.
- **Comments in German, documents in English; the interface speaks three languages** — every visible text is a key in
  `frontend/src/locales/{en,de,pl}` ([LOCALIZATION.md](LOCALIZATION.md)).
- **The style ratchet** (`scripts/app-style-check.mjs`) counts hand-made values (px font sizes, raw z-index,
  `window.confirm`, inline styles, grey hints); the counts may only fall. Corners in the chrome of the app use the
  radius tokens (`--wk-radius-*`), so the device setting „corners" reaches them; content (presentations, slides,
  maps, printed sheets) keeps its own numbers.
- **What is exported is used.** A declaration is exported only when another module (or a check script) imports it;
  shared helpers have one home (`core/`, or the module of their domain) instead of a copy per file.

## Backend

`Program.cs` wires middleware and calls `X.Map(app)` per domain; `migrate` and `slug` are command-line modes.

| Folder | Responsibility |
|---|---|
| `Infrastructure/` | `Db`, `Migrate`, error middleware, file logging, `Caller` (account or link), time zones |
| `Identity/` | register/login (`Auth`), kept keys, state, persons, sealed-name checks, account deletion |
| `Roles/` | the role graph, creating roles and holders, invitations (links), reach |
| `Areas/` | areas, epochs and grants, certificates, intake and data controller, audiences, the workspace summary |
| `Pages/` | slugs (the address registry), pages and parts, modules, menus, images, access to pages |
| `Forms/` | forms (fields, design, submissions, office, links, steps, tasks, rounds) and seats |
| `Calendar/`, `Bookings/`, `Masses/` | calendars, agenda and tasks; resources and claims; masses and intentions |
| `Chat/` | chats, messages, features (scheduling, presence, marks), topics, seat chats, delivery worker |
| `Library/`, `Cogita/` | the shared store for libraries (`books`), Scriptoria (`writing`) and knowledge bases (`knowledge`): one Library and one Scriptorium per area, moves only within a part, opening a public one, catalogue; Cogita batches, sessions, games and the SignalR hub; the AI link (0126): `AiAccess.cs` (make in two steps, list, extend, change collections, delete, upload snapshots — under the area's rights) and `AiAccess.Read.cs` (the assistant's read-only `GET /ai/{secret}`, `/search`, `/entry/{id or key}`, `/kinds`, `/openapi.json`); the MCP server (0127, [MCP.md](MCP.md)): `AiMcp.cs` (`/mcp`, twelve read-only tools over the same opening, three of them for full texts — `AiAccess.Texts.cs` — and two for the JSON import formats, generated from the app into the embedded `ImportFormats.json` by `frontend/scripts/import-formats.mjs` — `ImportFormats.cs`, also `/ai/{secret}/formats`); a link may follow its whole area (0128, `FollowAreaAsync`) and `AiOAuth.cs` (OAuth 2.1 with PKCE, DCR and CIMD); since 0138 consent makes a managed connection (`AiMcpConnections.cs`: token `rcm~…`, areas added or removed in Account → AI access without reconnecting, each area checked on its own; old tokens = a list of links still work) and `AiMcpOverview.cs` (`get_access_overview`: the authorized areas as a tree); `AiMcp.Pages.cs` (2026-11-15, `list_pages`/`get_page`: the pages of the authorized areas — bound to them or answered for by them — read live, sealed ones by address only) |
| `Notifications/`, `Registry/` | digest and push; postal registry |
| `Phone/` | the SMS edition's storage: sealed contacts (with tombstones) in the own area; SMS archive batches (one conversation each, with message prints and a sealed outline, 0115) in the area of the role that owns the archive; sealed MMS files on disk; which archives a caller can read; the outbox of replies written in the browser (0116: sealed, waiting → taken → sent or failed, cancelled; `Push.Phone` wakes the phones); files behind a link (0117: sealed in the browser under a key that only the link holds, on disk next to the MMS files, with an expiry; anyone with the id may fetch the sealed file, `GET /share/{id}`); connections that put files behind links without an account (0125, `Phone.ShareDevice.cs`: Thunderbird; a bearer secret hashed like a session, the key of its labels sealed under the area key; they may only add files and withdraw their own, with the rights of the account that connected them); lamps (0118: one sealed document per device with its BLE signals, versioned, `Phone.Lamps.cs`) |
| `Transfer/` | what is left of the transfer: answers in RSA envelopes, server clean-up counts (goes when all are 0) |

Conventions: authorization in every handler (`Auth.WhoAsync`, `Area.MayAsync`, role reach); a writing request that
carries the session cookie is accepted only from the app's own origins (`Infrastructure/OriginGuard.cs`, the list
`Api:Origins` — the same as for CORS; 2026-11-30); the service never
decrypts — it verifies signatures (`Kernel` records) and stores blobs — with one explicit exception, the AI link
(0126, Keys → AI access); SQL is parameterized; errors go out as `{ error }` with a Polish message.

## Data

One SQL Server database, schema `app` (0113 drops the empty schemas the old system left, see TRANSFER.md).

| Group | Main tables |
|---|---|
| identity | `account`, `account_key`, `session`, `account_state`, `notify_device`, `notify_seen` |
| keys and roles | `role` (key pairs, sealed private halves, `key_layout`), `role_edge` (signed), `key_grant` (`role`, `role_sign`, `epoch`), `certificate`, `invitation` |
| areas | `area`, `area_epoch`, `area_controller`, `area_member_name`, `intake`; 0133: `area_profile` (kind, card, pages, main appointment, archive), `area_import_key` (what an area JSON import made, by key), `event_listing` |
| pages | `slug` (with `page_seal`, 0121), `slug_page`, `slug_part`, `slug_area`, `slug_menu`, `module`, `form_group` |
| forms and seats | `slug_field`, `form_design`, `registration`, `registration_value`, `access` (seats), `access_holder`, `access_role`, `access_grant`, `form_step`, `task_*`; 0120: `module_role` (the roles a form gives), `virtual_area` (a form's rule for each person's own area), `area_instance` (one mini area per submission and rule) — see [MINI-AREAS.md](MINI-AREAS.md) |
| calendar | `calendar`, `calendar_item` (0132: `scheme_id`, `plan_origin`), `calendar_field`, `calendar_exception`, `claim`, `item_slot`; 0132: `calendar_doc` (sealed schemes and plans), `calendar_value` (values, sealed or public), `occurrence_record` + `occurrence_record_value` (intentions, sign-ups …); `mass_intention` is an archive since 0132 |
| chat | `chat`, `chat_message`, `chat_message_version`, `chat_seat_key`, `chat_read`, `chat_presence`, `chat_mark`, `chat_preference`, `chat_attachment`, `online` |
| Library, Scriptorium and Cogita | `library` (`kind`: `books`, `knowledge` — 0110, `writing` — 0124), `library_entry`, `library_entry_version`, `library_file`, `library_moved`, `learn_batch`, `learn_due`, `cogita_*`; the AI link (0126): `ai_access` (hash of the secret, the snapshot key sealed three ways, expiry, use count) and `ai_access_part` (one sealed snapshot per collection and the state it was made from), `ai_access_text` (0145: the sealed, content-addressed pieces of the full texts of a snapshot, format 2) — both deleted with their area or collection (`ON DELETE CASCADE`) |
| phone (SMS edition) | `phone_contact`, `phone_sms_batch`, `phone_file`, `phone_outbox`, `phone_share`, `phone_lamp` (0118), `phone_share_device` (0125) |

Migrations: `NNNN_name.sql`, idempotent (guarded), recorded in `app.schema_version` with a checksum. Applied
scripts are never edited.

## Keys

```
password ──Argon2id──► PasswordKey ──opens──► master_key_sealed ──► MasterKey
MasterKey ──HKDF(role-read:<root>)──► key of the account root (kind `account`)
role key ──opens──► wrap private key ──unwraps──► key_grant: role keys of held roles (persons, roles, groups),
                                                   their sign keys (`role_sign`, only for leaders), area epoch keys
epoch key ──opens──► everything sealed in the area (names, fields, pages, calendars, chats, Library, Scriptorium, Cogita)
```

- **Levels.** Edges are `holds`, `write`, `read`; the role key goes with every edge, the sign key only with
  `holds` (0034). Certificates (`read`, `write`, `admin`, `certify`) on an area are signed in the browser by the
  issuing role and verified by the service. A page is led by the role that claimed its address; a page with access
  is bound to areas.
- **Lifetimes.** A certificate lasts two years (Kernel E-07: a certificate without an end is a promise forever).
  When one has less than a year left, the browser of anyone who may admit people in that area re-signs it with
  the same role and level — the bell names the areas (`renewals.waiting`), `areas/renew.ts` signs,
  `Areas/Area.Renew.cs` accepts only memberships that still exist (a dropped role stays out). The area's people
  list shows until when each level holds and warns when renewal failed. A role edge with `expires_at` in the
  past gives no reach (`Roles/RoleEdges.cs`, checked by every query that walks edges).
- **Answers.** Each value has its own key. A public submission wraps it for the intake public key (RSA); the first
  time the office opens it, the browser re-seals it under the office role key and the RSA envelope goes (0037).
- **Seats.** A person's place has a seat key; the link carries a secret that opens it. The office reaches seats
  through the intake.
- **Names** of forms and people are sealed (0097); public areas publish their epoch key, so public pages are
  readable by anyone and sealed all the same.
- **Links** are roles: the link role's keys are sealed under a key derived from the secret in the link; the service
  sees only the hash of a proof (`links/linkAccess.ts`). Since 0091 a link gives roles, not areas directly.
- **Sealed pages** (0121). A page with access may be sealed (Strony → Drzewo adresów → Ustawienia →
  „Zaszyfrowana"). Its title, lead, look (with a presentation's scenes), logic, subject, the layout and content of
  every part and its own menu are then envelopes `rcs1.<version>.<base64url>` in the same columns, sealed in the
  browser under a page key; `slug.page_seal` holds that key wrapped under the newest epoch key of each bound area and
  under the key of the role that leads the page. Readers open it the way they open names (`nameKey`: account, link,
  seat with a role); the leading role opens it without an area. A form keeps its settings readable (the service
  enforces portal rules with them). Switching on, off and renewing the key send the whole page in one transaction
  (`PUT /workspace/page-seal/{path}`); a change of the bound areas renews the key, and the service drops the wraps
  of areas that left. A sealed page cannot become public, and its parts and menu are not shared with other pages.
  Files (images, media) are not sealed yet. Code: `pages/pageSeal.ts` (envelopes, wraps, opening),
  `pages/pageSealing.ts` (the whole-page step), `pages/page.ts` (load opens, save seals); service
  `Pages/Page.Seal.cs`.
- **AI access** (0126) — the one place where the service reads content, and only with the link in hand. An AI
  assistant cannot open envelopes; it fetches addresses and reads JSON. So:
  - the service draws the secret `T` (`Kernel.Token`, 18 bytes), returns it once and keeps only its SHA-256;
  - the browser of whoever leads the area draws a snapshot key `C` and seals it three ways: under
    `HKDF(UTF-8(T), "recreatio:v1:ai-access:<id>")` (`Crypto.InfoAiAccess`, AAD field `ai_access_wrap`) for the
    service, under the area's newest epoch key (`ai_access_key`) so that anyone who writes there can refresh, and
    `T` itself under the epoch key (`ai_access_link`) so that leaders can copy the link again. Making it takes two
    calls because `T` must exist before `C` can be wrapped; the service test-opens the wrap once and keeps only
    `C`'s key id, which every uploaded snapshot must carry;
  - per chosen collection the browser builds a readable snapshot (`aiAccess/aiSnapshot.ts`: titles, kinds with the
    meaning of every field, notes on markup — all from the same code the app shows entries with; references resolved
    only inside the link, everything else stays a bare id), gzips it and seals it under `C` (`ai_snapshot`). The
    service compares each collection's state (`count.checksum.newest.renamed`, computed without keys) with the state
    a snapshot was built from; after a write, the writer's browser rebuilds a stale snapshot when things are quiet;
  - `GET /ai/{T}/…` (no session): hash → row; valid only if made completely, not expired, and its creator still
    leads the area; then `C` is unwrapped, the snapshots are opened, searched and answered from, and everything is
    dropped with the request. Nothing is logged but route templates. Wrong, expired and revoked links get the same 404;
    misses per address are limited after the lookup (a shared AI address never blocks a valid link), and each link
    to 120 requests a minute.
  - Every member of the area sees that a link exists, what it shows and how often it was used; writers get `C`
    (to refresh), leaders also `T` (to copy). Deleting a link removes its snapshots at once.
  - **MCP** (0127, [MCP.md](MCP.md)): `https://api.recreatio.pl/mcp` serves the same snapshots as tools. Its OAuth
    access token IS the list of AI link secrets the user picked on the consent page (their browser opens them);
    between consent and redemption they lie sealed under a key from the one-time code (`ai_oauth_code`).
  - Limits that come with a bearer link: whoever has it reads until it is deleted or expires — after removing a
    leader who could copy it, delete it and make a new one; the secret travels in the path (like seat links), so the
    host's access log may record it. `C` lies under the epoch current when the link was made; epochs do not rotate
    today — when they do, a leader will have to re-seal `C` under the new epoch (not built) or make a new link.

## Checks

`npm --prefix frontend run app:check` runs `scripts/check.mjs`: the type check, then every `scripts/app-*-check.mjs`
side by side (a new check needs no registration; the ones that measure time run alone at the end), then the particle
lab's tests — `node scripts/check.mjs wm json` runs only the checks whose name contains one of the words. `vite build`,
`dotnet build recreatio.sln`, `Api.Tests`, `Kernel.Tests`. Browser drives (headless Edge) live outside the
repository and run against a local service with `zz-probe-…` accounts.
