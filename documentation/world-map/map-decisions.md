# World map — decisions

Historical: written while the map was a test view next to the classic map; since 2026-12-18 it is the only map (see ../world-model-and-scenes-report.md).

Append only; each agent adds its own section.

## Part C — declarations, layer model, view checks (2026-12-18, agent "layers")

Files: `frontend/src/app/cogita/worldmap/regions/rgHints.ts` (new keys), `rgLayers.ts` (model), `rgChecks.ts` (checks), `rgImport.ts`
(import wiring), `json.ts` (two hooks), `locales/*/cogitaMapView.json`, guide `templates/cogita/weltkarte-AI.md` §5d + §11,
`cogitaDataFormat.json` s19MapHints, fixture `frontend/scripts/fixtures/regions-example.json`, test `scripts/app-wm-regions-layers-check.mjs`.

1. **Everything in `settings.mapHints`, nothing on the episode / worksheet documents.** New keys `stories` and `labs`, each entry
   names its document with `of` (like `short`/`at`). Rejected: optional keys on `episode`/`worksheet` docs — `episodeJson`/
   `workspaceJson` rewrite only known keys (a re-save in the editors would drop them), the layer checks and the Jint bundle would
   need the same keys, and the view-only meaning would leak into the learning documents.
2. **Reused what exists**: stations = episode segment links in order (then `towers`, markers), parts = segments, checkpoints = episode
   `checkpoints`; lab "needs" default = towers of phases with `"purpose": "review"`, "uses" default = its other task/method towers,
   method default = `methods[].name`; question path = `qpath` (name/promise/steps/anchors/check) and lesson = `classsession` items —
   **no new keys for paths and lessons** (rejected: `paths`/`lessons` lists in mapHints for colour/name — nothing the view needs).
3. **`at` stays the one "place" key** for labs, episodes, question paths and lessons (rejected: an `at` inside each `stories`/`labs`
   entry — two ways to say the same thing). A story additionally has `start` ("edge" | tower) = where the route begins; its sign
   stands at `at`, else at the start tower.
4. **Role default = taught** for every tower the episode links; **"required" derived when the key is absent** (direct prerequisites of
   taught/refreshed towers outside the episode); `"required": []` = none. Rejected: no derivation (Chemia would have to list them all).
   A tower in two role lists: first of required › refreshed › taught › story wins (+ warning). Towers given a role but not linked
   join the stations after the linked ones; required towers are not stations unless linked.
5. **Open rule** `"open"`: "all" (default) | "any" | "always" | n ≥ 1; unreadable → "all" + warning. Without learner state nothing
   counts as conquered (author view: every lab with needs is closed, every required tower missing).
6. **Colour**: only `"#rgb"`/`"#rrggbb"` (also key `color`); rejected: palette names (no shared palette of the view yet). The guide
   notes it is the one colour allowed in an import (§7 otherwise forbids colours).
7. **Story progress**: the model takes an optional `storyAt(episodeId) → {part?, done?}`; phase 2 fills it from
   `positionFor(learner.progress.positions, { id: EPISODE_POSITION(id), ref })` with `storyPositionOf` (step `<segment>@<sec>`).
   The map data (`useRegionsData`) does not carry learner positions today — left to phase 2, not faked.
8. **Region cohesion (regionLoose)**: at every level; a sub-region counts only prerequisites whose tower is inside its parent (the
   parent's outward pull is the parent's finding); judged only from 3 counted prerequisites; < 80 % → warning naming the towers with
   outward prerequisites (most first, 6 named + "and N more"). Prerequisites to towers in no region count as outward. Rejected:
   top level only (misses loose sub-regions — Chemia's 14 areas), or counting every edge at every level (floods sub-regions).
9. **Import wiring**: unknown "@name" references in mapHints are reported in `planImport` with their exact path (the generic
   `docFieldMissing` is silenced for `mapHints.*` paths so it is said once); wrong kinds and the structural checks run after the
   plan (`rgImport.ts`, next to `landscapeImportWarnings`) on the base as it will be. In the import a "tower" is any non-question
   entry and areas come from `"part"` fields (no map is built there). Runs only when the base has `mapHints`; everything is reported
   when this import brings `mapHints`, otherwise only warnings about what the import touches. All are warnings, never blocking.
10. **Texts** in a new locale file `cogitaMapView.json` (`check.*`, `want.*`, `role.*`, `lab.*`, `panel.*`) — rejected:
    `cogitaRegions.json`, which the rendering agent is editing. `panel.title` = „Sprawdzenie widoku" / "View check" / "Ansicht prüfen".
11. **Guide layout**: §5d keeps the short syntax and points to a new §11 at the end with the details and the complete example;
    rejected: all inside §5d — it pushed §8 ("levels": 2) out of the first MCP part (`app-good-world-check` "no contradiction").
12. **`check.mjs`**: the new test is found automatically (`scripts/app-*-check.mjs`); it measures no time, so it is not added to the
    `ALONE` list (rejected: listing it there like `app-wm-regions-view-check`, which is there only because it measures time).

## Round 3, phase 1 — one island, one camera (2026-12-18, agent "render")

Files: `regions/rgIsland.ts` (new), `regions/rgDraw.ts` (new), `regions/rgView.ts` (new), `RegionsView.tsx` and `useRegionsData.ts`
(rewritten), `rgScene.ts` (trimmed to the focus helpers), `rgBuild.ts` (exports; pendant towers last; `labSpots` removed),
`WorldPillars.tsx` (optional `regions` prop, `flyTo`, ground kept for an equal ground), `wmIsland.ts` (optional `land`),
`WorldLandscape.tsx` (passes line colours, pillar width, height scale; sliders now shown in the regions view too).

1. **One renderer: the classic `WorldPillars` with an optional `RegionLayer`**, not SVG levels or a canvas of our own. Same pillars,
   discs, lanes, LOD and camera as the classic map for free; classic unchanged when the prop is absent (pixel compare: identical).
   Rejected: SVG levels swapped by zoom (the "three maps glued together" finding), a second canvas (would duplicate the pillar code).
2. **Island scale 2.5 × the round-2 hex grid** (towers ≈ 121 apart; the classic map keeps ≥ ~115). Rejected: re-running the classic
   force layout — it ignores the territories, so borders would cut through towers.
3. **Roads = the classic track router with every tower fixed** (`geometryOf`, `mode: 'stable'`, blocks dropped). Rejected: straight
   lines between towers (crossings, no junctions) and own routing (a second router to keep in step).
4. **Start's roads are synthetic sections to the ≤ 3 nearest entry towers** that no flow already reaches from Start. Rejected: no
   roads (the "Start leads nowhere" finding) and roads to every entry tower (a star of long lines).
5. **Tints live in the ground raster** (opaque mixes, re-rastered only when a tint changes: focus / lens / conquest); borders, names
   and marks per frame. Rejected: per-frame translucent fills (the map's opaque-colours rule, cost per frame).
6. **Borders: one smoothed piece per cell edge, shared by fills and lines; the level an edge separates comes from the paths of its two
   cells.** Deeper borders fade in with their parent's size on screen; the focused region's outline is drawn strongest. Rejected:
   dashed hex outlines (cut through towers) and soft hulls (overlap between neighbours).
7. **Level of detail by continuous visibility** (`nameShown`, `borderShown`): a region's name from 60 px radius until its parts reach
   60 px; never a switch at a zoom step. Rejected: discrete world/region/tower levels.
8. **Tower names: at most 5 per screen** (`towerNameSet`: chosen › next ready › fading › nearest the middle), never under a region
   name or a building. Rejected: names on every pillar (unreadable at 250 towers), no names (owner kept short names).
9. **Focus never removes a tower**: outside the focus towers are grey (`dimmed`) and lanes thin and grey (`dimLanes`); below zoom 0.2
   lanes inside one top region are hidden (only main roads between regions far out). Rejected: drawing only the focused region.
10. **Anchors**: labs and lessons are buildings on a free inner cell of the deepest region of `at` (else the tower nearest the centre
    of their towers), never on a tower cell, a name anchor or another building; stories and question paths are a harbour on the
    coast when the first tower is within a cell of the sea, else a gate on a free neighbour cell nearest Start. Rejected: buildings
    on the tower itself (hidden by the pillar), all anchors at Start (no place meaning).
11. **Camera moves are glides (`flyTo` → the classic `glideTo`, which honours reduced motion)**; a flight asked for before the canvas
    has a size starts there. Breadcrumb and the back gesture glide back out. Pinch and wheel stay the classic continuous zoom; they do
    not change the focus (rejected: snapping the focus to the zoom — the jumps the owner disliked).
12. **"Prowadź mnie tutaj"** = the classic `plan()` route (`routeFocus`); a conquered tower: `nodeFocus` (the way it was reached).
    The tower panel's round-2 checkbox "the way here inside the region" is gone (the route crosses regions).
13. **Help detours (loops, remedial marks) only for the chosen tower**, filtered in `viewScene`; the ground raster is kept when only
    such a scene detail changes (`sameGround` in `WorldPillars`, regions view only). Rejected: a scene without detours at all.
14. **Stability**: in the prerequisite proposal, towers nothing builds on vote after all others (a new tower at the frontier never
    reshuffles the groups). Check world: 44 → 5 of 250 towers move > 4 cells after +3 towers; five other generated worlds 28–224
    (top regions that change places in the order move whole). Rejected for now: keeping a previous layout (would differ per device;
    the island must be the same everywhere for the same inputs) and angular sectors (a bigger rewrite of `rgBuild`).
15. **Night colours**: region names, borders and marks use ink and halo by the land's lightness (light ink on dark land), because the
    map's daylight palette darkens the land at night even in the light theme.
16. **Texts**: only `cogitaRegions.json` (en/de/pl); keys of round 2 that no longer appear were removed.


## Round 3, phase 2 — layers on the map, panels, view check (2026-12-18, agent "render")

1. **The layer model is the only source of anchors.** `useRegionsData` builds `LayersInput` through the adapters (`episodeIn`, `labIn`,
   `pathIn` with the steps of `qpathLine`, `lessonIn` with `itemLinks` towers) WITHOUT learner state; `islandAnchors(layersOf(input))`
   goes to the island. The view calls `layersOf` again with `conquered` and `storyAt` (cheap, never moves anything; checked: another
   learner gives the same anchors and the cached island). Rejected: anchors from `layersOf` with learner state (a lab opening would
   be an input of the layout).
2. **Story position:** `WorldLandscape` passes `storyAt = positionFor(progress.positions, {id: EPISODE_POSITION(id)})` as a prop;
   `storyPositionOf` turns it into the part. Rejected: importing `learn.ts` into the view (crypto/session code in the lazy bundle and
   in the DB-free checks).
3. **Stories from the edge** get a harbour on the coast nearest their first tower, searched over all land cells (`LayerAnchor.edge`,
   part of the island hash). No harbour on Start's cell or facing Start's free ring (Start's roads stay clear).
4. **Routes are straight strokes between the route's spot and its towers in order** (`routesOf`), offset side by side where several
   share a stretch (metro slots in a fixed order by id, so a route never jumps when another is chosen). Episodes always (quiet: land
   mixed 55 % toward the colour, 2 px), strong when chosen (casing + colour, checkpoint flags); a question path only when chosen, as a
   dotted trail from its signpost; a lesson only when chosen, from its building through its items. Rejected: routing them along the
   flow tracks (episodes are not flows; many towers have no track between them) and drawing every path/lesson always (tangle).
5. **Roles on the map are badges beside the pillar** (`drawStops`): required = ring with dot, taught = full, refreshed = half,
   side knowledge = small ring; labs: square = needed, diamond = used; missing (not conquered) in the warning colour; paths and
   lessons numbered. Their boxes are blocked for tower names (`stopBoxes`). Rejected: recolouring the pillars (the pillar colour is
   the region's, heights/discs must stay classic).
6. **Item selection is React state only** (`panel`; the lens choice also makes a story/path/lesson strong). Buildings, station rows,
   region rows and „Szczegóły" open the item: lens switched (labs keep the map lens), panel open, camera glides around its towers.
7. **Far zoom shows regions, not towers:** pillars scale continuously with `towerScale` (none below zoom 0.17, full from 0.55; discs
   only at full size); top-region names from any size on screen (`NAME_TOP`), so the whole island on a phone names every top region.
   Rejected: switching pillars on at a zoom step (the pop the owner disliked).
8. **No raster pop on focus or lens changes:** the ground raster now holds only conquest tints (no dimming, no focus greying in the
   regions view); focus and lens fade towers, lanes and buildings per frame. So a focus/lens change never re-rasters. Rejected:
   cross-fading two rasters (twice the memory, still a visible blend on slow phones).
9. **Stable top-level placement — tried, not kept.** 250 towers +3, towers moved > 4 cells per seed (3, 7, 11, 21, 31, 41):
   current 119, 5, 46, 224, 28, 162 (sum 584); top regions in a stable order (rank, earliest tower) 209, 2, 42, 186, 32, 198 (669);
   stable order + centres on a hash angle 161, 4, 41, 164, 33, 131 (534); hash angle with the current order 161, 5, 41, 222, 33, 151
   (618). The big moves come from the proposal changing which towers form a top region (seed 21: one region disappears, another
   appears), not from the order; a hash angle also throws away "next to what it builds on". Left as it was.
10. **„Sprawdzenie widoku" lives in the authors' debug panel** (☰ → region check, writers only): `viewChecks` over the same input, each
    warning a button that focuses the first named tower / item / region. Computed only while shown.
11. **Panels:** station first lists what stops here (roads, episodes with part and role, labs with needs/uses, question paths with
    step, tags, lessons with item), then state, level and the classic actions. Region panel: conquered/all, fading, the items
    through it, its sub-regions (tap → focus), „Sprawdź region" (explore scoped to its towers) and „Odbij blaknące".
12. **Bug fixed in my own code only;** Part C files unchanged (no bug found in them).

## Round 4 — three focus levels, badges, one route kind (2026-12-18, agent "render")

Foundation kept: one island built once per input hash, fixed positions, camera-only moves. Classic map byte-identical (pixel proof
repeated: classic and classic-with-chosen-tower PNGs identical to HEAD).

1. **Detail follows the focus level, not the zoom.** `rgView.focusLevel`: island (0) · a region whose parts are regions (1) · a region
   whose parts are towers (2). Pinch and wheel only move the camera; what is drawn and what can be tapped changes only with the focus
   (tap, breadcrumb, sea, back). Rejected: keeping the round-3 zoom-driven level of detail (`towerScale`, `innerBelow`) — it made
   roads, tunnels and routes tappable at the overview, the owner's biggest complaint, and "what is tappable" would change mid-pinch.
2. **Deeper nesting:** any region with sub-regions behaves as level 1 (its children get names and badges), any region of towers as
   level 2 — also a top region without sub-regions (island → towers in one step). Rejected: a fixed depth (level 1 = depth 1) — worlds
   have 2–6 levels and a top region of towers would have had an empty middle step.
3. **Heights are one animated scalar per tower:** flat 0.06 · medium 0.42 · full 1 (classic height and discs, discs only ≥ 0.98);
   the width never changes. 420 ms ease-in-out, staggered 3 ms per tower outward from the focus centre, at most 160 ms in all
   (whole grow 580 ms); reduced or no motion: instant. At level 2 the sibling regions' towers are medium and dimmed. Measured: 0.023 ms
   per frame for 250 towers, 0.048 ms for 600; target heights of a focus 0.11 ms per change. Rejected: scaling pillars with the camera
   (round 3) — the owner found the overview towers too tall and it couples detail to zoom again.
4. **What each level draws and lets you tap** (`RegionLayer.level/heights/pickTowers/pickRoads/lanesShown/junctionsShown/nameable`):
   0 — region tints, names and badges, Start, one connector per neighbouring top pair; no lanes, junctions, symbols, routes, Start
   roads, tower names; only the ground (regions) is tappable. 1 — the focused region's sub-regions named with badges, its layer
   symbols flat and tappable, routes through it one thin line each, ≤ 5 tower names (next ready, fading, goal, chosen); towers and
   roads not tappable. 2 — the region's lanes and those leaving it, their junctions, Start roads ending there, labs as low
   buildings, everything tappable; help loops only for the chosen tower (as before). Lead-me routes and a chosen self-study flow keep
   their lanes at any level (`extraLanes`).
5. **Badges without a card behind them.** Three-part bar plus symbols with numbers (conquered ● · begun ◐ · not discovered ○, shares
   by largest remainder, always 100), then fading, labs (red when one is closed), routes, question paths, stage share. Drawn over the
   map with halos only. Rejected: an opaque card under the badge (first try) — it hid the towers behind it ("nothing hides a tower").
   A forced name is placed nearest its anchor among 35 offsets; if none is free it drops its badge, then (rare) its name.
6. **Badge card in words with ONE action**, opened by tapping (or hovering) a badge: conquered of all, begun / not discovered,
   fading, each lab open or "missing N", the routes and question paths through it, stage share; action by priority "Odbij blaknące"
   (classic review of the region's due cards) › "Sprawdź region" (the existing explore step, when towers are undiscovered) › "Wejdź"
   (focus). The card is an HTML overlay across the stage (not beside the badge: on a phone it would leave the screen).
7. **Conquest animates:** badge shares count up over 600 ms to new values; a region whose conquered share rose pulses its outline
   once (700 ms, its colour fading into the land, opaque). Rejected: re-tinting the ground raster in steps (a raster per frame).
8. **One flat icon set** at levels 1–2, lying on the ground in a disc: house = lab, signpost = question path, flag = episode start,
   board = lesson start; at level 2 the region's labs are small low buildings (≤ 1.1 × their width high, always lower than a tower);
   symbols of sibling regions faded and not tappable. Nothing stands up but towers.
9. **Lessons and episodes are one route kind in the view** (`rgLayers.routesInput`, `lessonAsEpisode`): a class session is read as
   an episode whose parts are its items, so it gets a start symbol (board), a thin line at level 1, stations by role at level 2, the
   same panel, colour, question and roles. `mapHints.stories[].of` may now name a class session (hint want `route`; guide §11.1/11.3,
   s19MapHints, import check, regenerated guides and the API bundle). Stored documents unchanged; „Sprawdzenie widoku" still checks
   the documents as stored (`sourceInput`). Consequence: a lesson's anchor is now a gate at its first tower (was a building at the
   centre) — the island hash changes once for bases with lessons. Rejected: merging the document kinds (stored data, other screens).
10. **Route panel:** leading question, start, progress, parts, missing required towers, towers by role, then "Zagraj sam" (episode:
    `#/…/odcinki/<id>`; lesson: `#/…/zajecia/<id>/sam`) and "Prowadź lekcję" (the class session itself, or the first session that
    plays this episode — `leadBy`; otherwise disabled with a note). Links, not callbacks: the existing screens handle the rest.
11. **Region panel "Lekcje i odcinki"** lists every route through the region; writers (`writes`) can mark one "dzisiejsza lekcja"
    — React state only, its route drawn strong while nothing else is chosen. Rejected: storing it (owner: in-memory highlight only).
12. **Opening an item from the island** moves the focus to the top region holding most of its towers (one camera flight, not two);
    at the island a lens draws nothing. Picking a tower from a panel moves the focus to its region of towers.
13. **Tower names at level 2** use the short map name; a tower too narrow for a name on its top gets a small label just above it
    (budget 12 per screen, never overlapping names, symbols or badges). Level 1: at most 5, only the important ones.
15. **Badges sized to content and placed by collision (fix after review of r4-l1).** The bar is a fixed 72 px (its three parts are the
    three shares); the row under it holds the conquered share and the situation symbols, measured text — never the territory width.
    Name + badge are one box placed nearest the anchor among 35 offsets, clear of other names/badges, the layer symbols, the
    connectors and Start (`nameObstacles`); else the compact badge (bar + conquered %); else the name alone (the card stays reachable:
    region panel → „Region w słowach"). Begun / not discovered numbers are in the bar and the card, not the row. Rejected: one row of
    all three shares with symbols (192 px wide; it ran over neighbouring names, symbols and connector arrows).
14. Camera glide stays 700 ms (shared with the classic map, unchanged there); heights/badges/pulses are within 200–700 ms.

## Round 5 — terrain of effort, helpers, real growth, self-explaining map (2026-12-18)

Display-only as before: no stored choice, classic map byte-identical (pixel proof repeated, plain and with a chosen tower), learner
data unchanged, no new `mapHints` key. Each decision with the alternative it replaced.

1. **Hover = one line, click = panel.** One `onPoint(target, box, how)` callback replaces the badge callbacks; the line (≤ 60
   characters, `fitLine` shortens the name first) has no ✕ and no button. It is placed beside the thing (right › left › below/above),
   never over it. A mouse acts on click. A finger: first tap shows the line, a second tap on the same thing acts. Connectors and Start
   only explain. Rejected: a hover card with buttons (the round-4 badge card, which stayed and covered the map).
2. **The badge card is gone;** its words, shares and one action moved into the region panel (`.rg-words`). A region click focuses
   and opens the panel. Rejected: keeping the card for click (two panels for one region).
3. **Battle size = the classic height in cards:** questions still missing for the tower and its discs; minutes = Σ missing × the
   questions' `time` × 30 s, rounded as spoken (hours from 120 min). Size: small < 15 ≤ medium < 40 ≤ large. "The smaller way" = the
   not-conquered direct prerequisites. Rejected: counting the whole foundation's cards again (the discs already are that set).
4. **Growth disc by disc** (`stackHeight`): each whole disc passed eases in on its own; above the discs the shaft rises smoothly;
   a change within one disc stays linear (no jump at the end). 300–600 ms by size of change (`growMs`). The target is recomputed
   every frame, so any change (focus, zoom level, conquest, learner state) animates from the height drawn now. Rejected: one eased
   factor per tower (the towers "popped": discs never showed).
5. **Stagger: one wave of at most 480 ms, 24 ms each for few towers, at least 2 ms** (`staggerMs`). Rejected: the spec's 15–30 ms
   each — with 120 towers changing that is 2–4 s of waiting. With 600 towers the wave is ~1.2 s.
6. **Reduced motion: a 320 ms fade** of the changed towers (globalAlpha 0.3 → 1, regions view only), heights jump. Animations off:
   instant. Rejected: no feedback at all.
7. **Flat stubs 2.6 high; medium = 0.42 × full**, drawn discs first, so a medium tower shows its (scaled) discs.
8. **Relief from the same heights:** a Gaussian hill per tower (σ = 0.45 × median nearest-neighbour spacing), summed, divided by a
   FIXED reference (150 × heightScale) so a world where little is missing stays flat; hillshade from the north-west, brown
   hypsometric tint, marching-squares contours; painted into the ground raster (part of its key), computed once per learner state
   (3.6 ms for 250 towers). Mountains are seen at the island; zooming in, towers stand on them. Rejected: per-frame drawing; a
   reference relative to the world's tallest tower (one hard tower would flatten all the others).
9. **Ready to attack** (`readyNow`): a bright dot with a glow at the tower's foot (levels 1–2), counted in the badge ("N gotowe do
   ataku") and the region's hover line.
10. **Selecting a tower: the whole chain.** The tower, its whole foundation and its direct dependants stay; everything else fades.
    Prerequisite links drawn thin (dashed upward to dependants). Air arcs and gate arcs of the classic focus are not drawn in the
    regions view (they were the unexplained grey arrows).
11. **Helpers:** one pawn figure per tower below (full = conquered, half = begun, hollow = untouched), walking the prerequisite links
    to the tower's foot (1.1 s, 28 ms apart, waiting at most 700 ms), at most 36 (the rest "×N"). Lab defenders are the same figure.
12. **The whole way = ONE line** (`wayOf`): from the tower down through the unconquered prerequisite with the deepest unconquered
    foundation, to Start — or to the known tower it rests on. Drawn as the classic yellow line (casing + light core) when no road
    leads there; with roads, the planned route lanes are the way. Always on while a tower is chosen; "Pokaż całą drogę" in the tower
    panel moves the camera to fit it (selecting only flies to the tower and its neighbours). Rejected: highlighting every link of
    the foundation (a deep tower had 170 strong lines — spaghetti, seen in a render).
13. **Roads faint at levels 1 and 2** (1 px, 16–20 % toward the ink, no chevrons), still tappable; only the way is strong.
14. **Connectors = soft bands** whose width shows the number of requirements (4 + 2.2 √n px, max 16) with a chevron; hover line
    "12 wymagań prowadzi: A → B". "A → B" instead of declined region names (Polish cases of arbitrary names cannot be generated).
15. **Every route has a start sign:** a pennant in the route's colour (from `mapHints.stories[].colour` as before) where no harbour,
    gate or building already marks its start; its hover line names it (episode/lesson name, question path with its steps).
16. **Legend "?"** lists only the symbols in use; it opens by itself once per page load (a module variable — nothing written) for
    7 s and closes itself; a tap keeps it open. Rejected: once per session in sessionStorage (would write).
17. **Labs = fortresses:** closed door in the warning colour with the number of seals (missing towers) in its line, open, or
    mastered; at level 2 their towers stand in front as defenders (same figure as helpers, max 8 + "+N"). Stories stay routes; their
    stations are the "helpers to be freed" (unchanged model, ready for the planned one).
18. **Touch:** a lifted finger fires `pointerleave`; the line is cleared on leave only for a mouse (found with the touch harness —
    on a phone the line vanished at once and the second tap never acted).

## Feedback 2026-12-19 (evening) — colour roles, families, plain terrain, water, staircase

1. **Two new colour roles** (`wmColors.ts` ROLE_HEX): `mine` #FF6A2B (orange-red: frontier line, band, light wash of own land) and
   `losing` #D42A4A (contested towers: red blinking edge; with reduced motion a red hatch; lost = dim with a red outline). Amber stays
   for hints only, gold for the way. #D42A4A instead of #E5484D: ΔE 0.156 to `mine` (0.10 needed), deutan ≥ 0.148. Start is always
   mine. Candidate F of the ownership study (round5/ownership-study); A–E (cyan wash/hatch/sheen) rejected — the cyan read as
   "knowledge", not "territory", and the hatch looked like an error state.
2. **Frontier casing:** a dark line (0.28 × the band colour, 1.4 px) under the orange band — the band alone had ΔL ≈ 0 to the ground
   (invisible in greyscale / deutan).
3. **Family colours** (`colourOf(parent, i, n, level)` in m3FromRegions): a sub-region is its top region's colour nudged in OKLCh by at
   most FAM_HUE 6° and FAM_L 0.016, halved per level — siblings stay one family. At rest chroma × REST_C 0.68 and mixed TINT_REST 0.62
   into the land; hover multiplies the chroma by 1 + HOVER_LIFT (≈ 0.47, back to full) and lightens 5 %, fading in 120 ms (the
   outline's fade); selection changes fade 700 ms. The chosen region keeps its family colour (between rest and hover); its
   sub-regions are NOT spread — the hovered one shows its own shade and outline. Rejected: a hue per sub-region (rainbow patchwork,
   owner screenshot); spreading the children at once on selection (the parent stopped reading as one place).
4. **Plain terrain outside the selection:** every region outside the chosen one is drawn as the land colour with a calm, world-space
   texture: three rotated value-noise octaves (150 / 45 / 11 units), luminance swing at most ± TERRAIN_VAR 5 %, + 2 % with the relief,
   and a slow green–brown drift over 260 units. No tiling (noise on world coordinates). The station keeps its hex lattice.
   Rejected: flat land grey (looked unfinished, the relief lost its read); a tiled photo texture (repeats visibly, fights the tints).
5. **Water picking is exact:** the ray is intersected with the rendered terrain; if the first hit lies below the sea plane
   (SEA_Y = 0) or the sea plane is hit first, the pointer is over water — no tooltip, no outline, a click goes one level up. No
   tolerance across the coast: a cliff wall or beach is land. (`waterUnder` in m3Pick.ts.)
6. **Staircase relief** (m3Relief.ts): height = STEP_K 0.12 × spacing × (depthUnits(chain) + BELOW_K 0.35 × share of transitive
   prerequisites); depthUnits is linear to DEPTH_SOFT 8, then 8 + 2(√(c − 7) − 1). Depth-0 fields and Start sit just above the
   water; a field is never lower than its prerequisites; static (no progress term). Measured: synthetic 86 towers step 19.5 units,
   depth-0 mean 27, depth 13 mean 239; 600 towers step 18.4, depth-0 mean 62, max 392. Rejected: the old region massif (lifted whole
   regions regardless of order).
7. **Tour once per world per device:** the mark is kept in memory, localStorage and a cookie (tourSeen.ts); before, a throwing
   localStorage write was swallowed and the tour showed every time.

## Use of the map — information above the thing, clear paths, one next step (2026-12-24)

The owner's order is [MAP-USE-ORDER.md](MAP-USE-ORDER.md); it wins over everything above where they differ.

**Replaced decisions** (the old texts above stay as history):

| Old decision | Now |
|---|---|
| Round 8: MapSheet — information comes in a sheet from the side or from the bottom | one **box above the thing** (`ui/above.ts` placeAbove, `regions/boxAnchor.ts`); MapSheet.tsx and SituationsBar.tsx deleted |
| First tap shows, second tap acts | **one tap**: a tap opens the thing's box, the same tap again closes it; nothing is swallowed |
| Rounds 3/4: pinch and wheel never change the level | **zoom leads into the levels** — by fill, with hysteresis, only at rest (`regions/mapFeel.ts`) |
| 2026-12-20: paths lean orange (PATH_ORANGE, QUIET) | paths are **trodden brown** (not walked) or **paved stone** (walked); borders a slate line, never brown/stone/orange |
| Situations behind a chip | exactly **one next step** (`model/nextStep.ts`), its box opens on arrival |
| "A story is never locked" | still true, with one exception (§8.1): the **last part of a chapter's story** waits for its towers and laboratory |

**The box** (`MapView.tsx` boxNow → one `.wk-above.rg-box`): placed every frame by the renderer (`MapStage` props `box` / `arrow`,
`Map3D` placeBox, `WorldPillars`), anchored to the world's Start, a region's hub, a tower's top, a laboratory's roof, a walker's
head (also while walking) or a path's middle. Not clamped: when the anchor is near the edge the camera glides once (`nearTo`:
far → fly closer, inside the central 22 % → stay, otherwise slide with the zoom kept) — it never zooms out. Content: a name, at most
one line, at most three buttons; "More" opens a full page with one way back; an attack takes the whole stage. Only one box; the same
tap, Escape, back or the sea closes it. A drag that starts on the box moves the world (`dragThrough`). Hover only names.
For the first 380 ms (BOX_FRESH_MS) a new box takes no presses, so the finger that opened it never presses its button.

**Finger and mouse** (`regions/mapFeel.ts`, the only place for these numbers): slop 10 px touch / 4 px mouse, the same for drag start
and tap; no time limit on a tap; towers at least 22 px on screen are chosen by one tap at any level; a tap never zooms out;
`.rg-stage{touch-action:manipulation}` — no double-tap zoom.

**Levels by zoom:** fill = the larger share of the region box on screen (width or height); go in at 60 %, out at 40 %
(`levelRegion`, top-down, first miss breaks). Checked only when the view is at rest after a drag, pinch or wheel (220 ms); the
camera never moves for it; panning sideways changes the region. A level change opens no box; a tower box stays while its tower is on
the chosen path, a region box closes. Taps and flights never trigger it (else a tap's flight would throw the learner out again).

**Paths:** tappable only from a chosen tower and only its own paths (`layer.pathPick`, also through a fork); connectors are never
targets; a path box never changes the lens.

**A region is a chapter** (`model/chapters.ts`): question → towers (core, else the tops) → laboratory at stage 10 → answer; missing
steps are left out. Conquest is stored additively (`~chapter.<region>` = first moment) and never taken back; at the moment of conquest
a box over the region shows once the answer, the workshop and the ways it opened. Regions whose foundations are missing are paler —
paler never means locked.

**The next step** (`model/nextStep.ts`): teacher (class task towers only — no other assignment data exists) → begun (story, path,
laboratory 0 < stage < 10) → fading at most once a day per device (localStorage `cg-wm-fading-offer:<scope>`) → the current chapter's
step → choose 2–3 regions. Its box opens on arrival (not with an address, not while held, only for who can learn), the thing glows on
the ground and carries an arrow; a new person sees only the house arrow. After an attack the new next step opens.

**One circle, one book:** `rg-top` removed. The ring at the top left shows the current region's steps (done / now / later); a tap
opens the travel book: next step · this region and its steps · the region tree · won (answers, workshops) · layers, legend, map
menu (graphics, colours, full screen), guide, leave. Ranks are shown only there.

**Kept on purpose:** `m3Walkers.cardOverWalker` stays as a pure placement function (its check still measures it); the walker card
itself is gone — a walker opens the person box.

## The Guardians of Knowledge, people who ask first, two buttons (2026-12-24)

*(Owner's order [GUARDIANS-ORDER.md](GUARDIANS-ORDER.md); it continues MAP-USE-ORDER and wins where they differ.)*

**Replaced decisions**

| Older decision | Now |
|---|---|
| Atakuj: a sample of 12–20 questions over a region (`attackBudget`), the prediction („Ile wież utrzymasz?"), the self-rating, the page with the size of the battle | A **challenge of the guardians** (`model/challenge.ts`, `play/ChallengeRun.tsx`): one tap starts it; it has no end of its own (all guardians give way, or the learner retreats); every question counts |
| Two right answers hold a tower (`SAMPLE_STEP`), derived evidence from towers above wins the towers below | *(2026-12-26: replaced again, see "Knowness is the one measure" at the end.)* Only for answers **before** the cut-over `~rules.since` (old learners keep what they had). New answers win a tower only when nothing is missing; an answer of a challenge counts for a tower only up to the moment its guardian gave way (`~gave.<run>.<tower>`) |
| A late answer is wrong; the round timer and the speed bonus are shown | No clock in a challenge; a quick answer gives a slightly brighter light; the learner sees his own time at the end |
| The beginning of every story is open to everybody | A person **asks first** what her story needs and the learner does not know freshly (a lock, `model/person.ts`); nothing missing, or `"needs": []`, or the story already begun: a speech bubble. Only the ending of a chapter's story still waits (MAP-USE §8.1) |
| The legend opens by itself once (`legendShownOnce`, `'auto'`, `LEGEND_AUTO_MS`) | "?" at the top right is always closed at first; it opens on a tap and closes on a tap elsewhere or Escape |
| One circle at the top, nothing else (MAP-USE §9) | **Two buttons**: the circle at the top left (the travel book) and "?" at the top right (the tour and the signs); none while a question has the screen |
| Shields over attacked towers (station look), the letters over the story people | Guardians on the towers with their lights; a speech bubble or a lock over a person |
| Trenuj / Atakuj | Kennenlernen / Herausfordern (and the peaceful words of the order everywhere on the map) |

**On the map.** Inside a region of towers (level 2) one guardian stands on every tower that is not won (`standingGuardians`): one light
for each question group still missing (up to seven dots, then a line that shortens); warmer lights were won back by wrong answers; a
faded tower's guardian is half transparent. Higher levels show none. No guardians for a class picker, while following a teacher or
during a playback.

**The three challenges** (region · tower · tower with foundation). The region box says honestly how much is still new and always has
"Kennenlernen" beside "Herausfordern". The tower box says how many questions are missing; with unconquered towers beneath it that a
challenge "with foundation" would add, that one stands in the box (only him: on the tower's page), else "Herausfordern"; beside it
"Kennenlernen" (the tower's explanation path). "Zdobądź od razu" is gone where the model is there. "Das kenne ich schon" in the house
leads to the challenge of the next step's region.

**The moments** (MapView `showMoment`, `mapFeel.ts` MOMENT_MS): the run page stays mounted and is hidden; the map shows the gathering
(the same start and members for the whole stage; MapView moves to the gathering's region so the towers stand at their height), the
light along the paths with the lights going out in the same update, his growth, his giving way (he bows; the tower sinks; flowers;
kept until the run closes). A tap anywhere ends the moment at its end; a tapped guardian asks next. The camera moves only when a tower
concerned or the gathering is out of the middle or far too small (the gathering stays in the picture while the light runs).

**People.** `episode.needs` may name single questions (`EpisodeIn.needRefs`, resolved in `useMapData`); `before` / `welcome` are what
she says. Her box: with a lock her sentence, "N Fragen beantworten" (`PersonTalk`) and "Kennenlernen"; with a bubble the story's
question and "Zuhören". The lock shows inside the story's region (`RouteMark.region` = its chapter home) or when close; the bubble on
every level. The simple 2D map now draws the story people too (still, with their sign) — before, it drew no figures (B10).

**The tour** has three more steps (the guardian, the challenge, the people) before the signs; its last step opens "?".

**The mood (§6).** A low warm sun (elevation 0.6 rad by day, 0.5 in the dark look, azimuth −135°; `SUN_WARM` / `SKY_COOL`) with long
soft shadows made of the instanced ground blobs (length height × 0.62 / tan(elevation), capped; no shadow maps, nothing more on the
weakest tier; off in the station look); in 2D the trees' shadows are long soft ellipses the same way. Region tints at `REST_C` 0.6
(was 0.68) with the grass showing through, trees less saturated; the grass itself stays (the feedback2 green check holds it). A shallow
lighter shelf along the coast fading into deep water (3D `SEA_FS` from the shore raster, 2D rings from `coastDiscs`, opaque). Trees in
small groups of 1–5 with small differences (deterministic from the hash; the tree limit keeps or drops whole groups). Paths with soft
edges lit with the ground; the frontier of one's own land a soft warm orange `#D26C36`, 2.2 px, glow 9 px × 0.55. Light small and
warm: contested fields breathe at ~0.3 Hz (three sharp frames a second at rest), the outline 1.4 px × 0.6, the 2D conquest ring opaque
and smaller, the "+N" stay in place; the story man near the mouse swells once softly into the frontier's orange (was two quick blinks
in signal orange). The attack's shields, their shards and the white flash on the station's top ring are removed. Frame times on the
weakest tier: no measurable change (2D faster: the sea is drawn on a quarter-size canvas).
Replaces 2026-12-19: frontier 3.2 px + 16 px glow `#FF6A2B`, contested fields blinking at ~1 Hz, the sun at 47° / 36°, `REST_C` 0.68,
the shield segments of an attack (round 3 part B §3), and the walker's two orange blinks (2026-12-20).

**Details found in the browser check.** The honest line before a challenge counts every question of the target (the won towers
of a region too): "Hier ist noch alles neu" only where nothing at all is known, else "Noch N von M Fragen sind offen". The box and the
next-step arrow above a tower stand above its guardian's lights (they covered his head). Worlds where no question names `covers` get
the info `question.noCovers` in the world check (from 12 own questions on), so the owner finds them. While the guardians gather or stand
gathered, a guardian under the pointer goes before the region name over him (`guardiansFirst`, 2D and 3D; else the name wins as
before). A finger's tap on the map ends a moment on its lift; the click the browser sends after it is swallowed once (`GHOST_MS`
450 ms) — it landed on the question that had the screen again and could choose an answer. A story person's box on the simple map
hangs above her (her sign, else her head) and goes along with her off the picture; opening it, the camera takes in the story's sign
and the tower she stands beside (`personTower`) — it hung over the sign and hid her, or she stood outside the picture. The 3D map's
first frame waits for a quiet moment (`FIRST_QUIET_MS` 1 s at most) and the terrain's program is compiled with the others (a hidden
empty mesh): without parallel shader compiling the first frame waits for every program — seconds on software rendering — and a
review opened while the map still loads froze until then.

## A story or laboratory not open yet: its own symbol with a lock (2026-12-25)

Owner: "If a story or a laboratory isn't able for me, it should be shown but with … a sign that it's closed … You can click on it and
then … get all the information needed to conquer it." Before, a closed story often showed only as its person's small lock.

- **Which are closed.** `rgView.closedOf` gives `RegionLayer.closed`:
  - a story by the map's rule (`storyWaits`: a required tower not conquered and the story not finished);
  - a laboratory while it misses needed towers (`LabLayer.open`).

  MapView refines it (`closedNow`):
  - on the learner's own map a story is closed exactly while her person has the lock (GUARDIANS-ORDER §7: begun or nothing missing
    is open);
  - a laboratory he already builds on (stage > 0) is his, not closed.

  Nobody learning (`noLearner`): nothing is closed.
- **The sign.** Each keeps its own symbol (the story's flag, disc or gate, the laboratory's ruin or house) and gets the closed
  badge at its top right: the people's lock (`rgGuardians.drawTalk('lock')`) on a disc of the surface with an ink ring, 8.5 px
  radius at every zoom (`rgDraw.drawLockBadge`, `BADGE_R`; `drawClosedBadge` for 2D), faded with a faded symbol:
  - 2D: buildings, hub satellites, route start flags (`drawMarks`, `drawRoutes`; a closed flag's tap box takes in its badge) and
    laboratories (`labMark.drawLabMarks`, `closed`);
  - 3D: `M3Building.closed` / `M3Lab.closed`, drawn in the overlay over the building's top (`Map3D.drawOverlay`), only while the
    building is at least 6 px wide on the screen (half width `BADGE_MIN` = 3): no lock floats over nothing.

  A closed story of the focus whose sign stands nowhere else at this level gets its flag with the lock where it begins
  (`RegionLayer.startSigns`, in 3D a gate `~begin:<id>`). So a closed story is never only a lock on the ground.
- **A tap opens its box** (the story's or the laboratory's, never the tower box), with `closedPart`:
  - "Closed for now", and what opens it: for a story, her needed towers not conquered (by the map's rule, its required ones); for a
    laboratory, the missing needed towers and how many of them its rule still asks;
  - each tower as a row that shows and selects that tower (`pickTower`), at most 4 (`CLOSED_SHOWN`; all of them on its page, "⋯");
  - "Show me the way to …": the first tower is chosen and the camera takes in its whole way ("Pokaż całą drogę", `leadTo`).

  The person's own words and buttons stay ("N Fragen beantworten", "Kennenlernen"). A laboratory can still be entered (STAGE L9),
  but its "Go in" becomes the quieter outlined button while it is closed. Words: `cogitaRegions.closed.*`.

## The whole island rests (2026-12-25)

Owner: "if I'm really in the full view of the whole island … a single person hasn't to be animated … they should be calculated where
they are, so that if I'm zooming in and zooming out, that nothing changes … everything has to be fluent on a PC and on a phone."

- **The island** means: the map shows regions of regions (`input.level` < 2), or the camera is at the island's distance
  (`levelOf(dist, steps) === 0`, above the first step).
- **What still moves there:** only what means something.
  - The next step's light and the newcomer's house arrow (`.mo-glow`, W8).
  - A change the learner caused: basins W9, a tower growing, the guardians' moments (`gf.until`), talks, an outline fading.
  - The M/W answers to a tap.
  - Nothing loops: the shader clock `uTime` is 0, so there is no water ripple, sway or field pulse. The gems, breathing fields and
    station pulses have been off since MOTION-ORDER §4.
- **People stand.** A person's spot is a pure function of a clock: `m3Walkers.walkerAt(w, now, motion, clock)`.
  - `WalkClock` (Map3D `walk`) stops when the island comes into view. When a region of towers is shown it runs on from the same
    moment. So zooming in or out never moves anyone, and she walks on from the spot where she stood.
  - While she stands, her legs are still (no step).
  - No pulse frames come while the clock is held (`schedulePulse`).
  - A story that leads her (`lead`) still holds her where the story left her.
  - In 2D, people were already drawn standing (`walkerAt(…, 'off')`).
- **No frame at rest.**
  - 3D: 0 frames in 2 s at the island, also with people. Before, there was a frame every 40 ms (desktop) or 66 ms (phone) for as
    long as one person walked anywhere on the map.
  - The 2D map lies paused under the 3D one. It no longer asks for a frame on every camera cut (`WorldPillars.request`) and draws at
    once when it is shown again. This was the motion check's occasional "390×844 3D at rest: 1 frame".
- **A flight stopped after one step** when it started while a rest frame was waiting (`Map3D.kick`, `rafRest`). kick() saw a
  pending frame and returned, but a rest frame does not chain the loop. Now kick() replaces a waiting rest frame.
  - With people walking, a rest frame was waiting most of the time. So `show('region')`, a search result or "show the whole way"
    often left the camera where it was, with `busy()` true, until the next touch.
- **Measured** in headless Chrome with software GL, so only before/after counts (`n=600` with people, 390×844):
  - At the island at rest: 5 frames in 2 s before, 0 now.
  - A pan or zoom at the island costs the same as before: about 280 ms between frames and 8 ms of script per frame.
  - A region of towers costs the same as before. The faster "before" pans there came from the stalled flight: the camera never
    reached the region.
- **Checks:** `app-wm-motion-check` 9, the island with people (`w=hubs`, `n=600&eps=8`; 2D and 3D; 390×844 and 1280×800).
  - 0 frames in 2 s at the island, and nobody moves.
  - In a region of towers they walk on, with no step beyond their pace.

## A conquered tower: the plaza and its banner (2026-12-25)

Owner: "Think carefully how to show that this tower is conquered. At this moment, it's looking like everything else." Before, a
conquered tower was a low dark drum with the same dome as every tower. Its 12-unit flag was 2 to 4 px at a region and less than
1 px at the island, and its colours (due few/some/many) were not the guardians' scale. In 2D it had only the share arc, and a red
flag when cards were due.

- **One sign only a conquered tower carries: the banner** (`map3d/m3Banner.ts`, both pictures).
  - A pole BANNER_POLE = 1.45 tower radii high, a pale knob, and a swallow-tailed cloth over a pale rim (`bannerRim`), so it reads on
    grass, sand and water, by day and by night.
  - It is never shorter than BANNER_MIN_PX on the screen (phone 18, desktop 16). Since 2026-12-27 it shows only on a tower at its full height (owner; ARENA.md "Where they stand on the map").
  - 3D: it faces the eye, turned BANNER_TURN = 0.35 rad, so pole and cloth both show. It has no idle movement.
- **Its colour is how well the tower is held, on the guardians' scale.**
  - `RegionLayer.held` comes from MapView: `guardianTone` for each conquered tower (1 just won … 0.3 near the end of its holding
    time).
  - `bannerColour` = OKLCh(0.64 by day, 0.72 dark; C 0.16; hue `toneHue`): green, then yellow, then orange.
  - Without the learner's model, `heldOfPlace` takes the tone from the scene (fresh 1, soon due 0.65, a few / some / many cards due
    0.55 / 0.42 / 0.3). The 2D "due" flag is gone on conquered towers.
  - Masterly: a gold ★ stands on the pole's top. In 2D it no longer floats over the top.
  - Dimmed (outside the focus, lens or chain): the banner keeps its shape and 40 % of its colour (`quietOf`). In 2D it is drawn as line
    art (outline only), also where a tower is only a dot.
- **The tower turns light: the plaza.**
  - The body is PLAZA_R = 1.12 radii wide (a stub is 0.62, plates are 1.12). Its top is pale stone (`stoneOf`, the shader's `aTop`).
    Its side is the region's own colour as a band, not pushed towards the ink.
  - It has no crown. Its level ring is fully lit and unbroken (the star colour when masterly). In 2D the ring is narrower
    (HELD_RING_IN 0.76), so the stone stays the top.
  - The share arc is gone: how well the tower is held is now the banner's colour.
  - Station look: the glass towers keep their look and get the banner.
- **W6 is unchanged.** The tower sinks to the plinth (200 + 900 ms), then the banner rises with the existing `flagAt` (600 ms). The
  end state is the plaza with its banner. No new movement.
- **Cost.**
  - The banner reuses the flag's instanced mesh. The ★ is one more instanced mesh, so +1 draw call only while a ★ is in view.
  - The plaza is the body mesh with one more instance attribute.
  - Triangles: a banner is about 70, a ★ about 40; the crown (170–860 by LOD) is no longer drawn on a conquered tower.
  - 2D: the banner is drawn from a sprite cache (`rgBanner.drawBannerSprite`: one small canvas per look, then one drawImage). The vector
    banner cost about 0.04 ms each, so 200 conquered towers would have added about 8 ms a frame.
  - Measured in headless Edge with software GL, with the harness world of 86 towers and 39 conquered (`?held=1`), 1280×800, as medians:
    - 3D, before → after: island sharp 4.7 → 5.6 ms, moving 8.1 → 5.8 ms; region 21.2 → 6.5 / 7.8 → 3.1 ms; near 3.2 → 3.2 /
      10.0 → 4.8 ms. Draw calls +1 (the ★), triangles −1 to −3 %. The spread is noise of a shared machine: no rise.
    - 2D, without → with the banner (6 rounds): island 5.1 → 5.2 ms, region 6.3 → 5.9 ms, near 4.3 → 4.4 ms.
- **Checks.**
  - `app-wm-3d-check` 13: the hue follows `toneHue` within 6°. At the island and the farthest zoom (86 and 600 towers, phone and
    desktop) every conquered tower carries its banner, measured by projecting the kit's instance matrices: at least 18 / 16 px.
    The builder hands the tone over. The plaza's top stands apart from every other tower's body and crown (at least 1.4:1), and the
    plaza parts from the land by its top or its ring (at least 1.6:1). Only the conquered tower carries a banner.
  - `app-wm-map-check` 15: `heldOfPlace`, `bannerPx`, the 2D drawing (filled and quiet), the sprite cache, the pillars' use.
  - `app-wm-motion-check` W6: after a won challenge (2D and 3D, 390×844 and 1280×800) every won tower carries its banner
    (`__m3.stats().bannerIds`, `data-wm-banner-ids`) and is a plaza held fresh.
- **Not changed** (for the owner):
  - An open box anchors at the tower's top and may cover the banner.
  - The flowers of a fallen guardian stay only while the challenge's `gaveWay` is in the layer.
  - Seen straight from above (tilt near 88°) the cloth is edge-on.

## The helpers come to what one zooms onto (2026-12-25, the owner) — taken back on 2026-12-26

*(Replaced the next morning by "Who comes, and when": a zoom sends nobody. `lookMusterOf`, `lookTower` and `LOOK_SHARE` are gone. What stood here:)*

The owner: "when I'm only focused on a part because I'm going through it, then the persons aren't traveling to this tower or to the
center. Only if I selected it directly by clicking it, then they are coming." Asked which case, the owner chose zooming.

- A region the zoom makes the current one already drew its men to its centre (`rgView.musterOf`).
- New: zoomed in close (the names in the middle are towers) with nothing chosen, the tower nearest the middle of the picture, within
  an ellipse of `mapFeel.LOOK_SHARE` (0.2) of the visible ground, draws the same men as when it is tapped (`rgView.lookMusterOf`,
  `MusterMark.tower`; MapView `lookTower`, set where the centre names are chosen). They build round that tower, but its box does
  not open and its foundation is not drawn. When nobody would come to it (all its foundation held), the region's centre keeps them.
  Anything chosen (a box, a road, a picked way step) wins over the look, as before.
- Check: `app-wm-feedback2-check` "look": the same men as when chosen (41 towers of 86, 35 of 600), no foundation drawn, and the
  centre keeps its men when nobody comes (19 and 25 towers).

## Knowness is the one measure for winning and keeping towers (2026-12-26, the owner)

*(As built: COGITA.md "Winning and keeping towers"; the arena: ARENA.md §2 and §3.)*

| Older decision | Now |
|---|---|
| A tower's level comes from "fresh" evidence (not due, at least a day) and fades when that runs out | From **knowness**: won when 75 % / 90 % of its questions are known (≥ 10 %) at once, falls only when all are below 10 % |
| "Conquered" = the last level; the next towers open from `openAt` | One thing: won **is** the level that opens the next towers (`winLevelOf`; no `openAt`: the last level) |
| Answers of an unfinished challenge count for a tower only up to the moment its guardian gave way | They count like any others; the mark `~gave` wins the tower with every level |
| In the arena a question that is due or was only answered long ago is asked again | Known questions (≥ 10 %) are green dots and not asked; all others are red, also when the last answer was right |
| The cut-over `~rules.since` | Only read for what was won before `~rules.measure`, the learner's day of the change (`model/legacy.ts`) |
| The scope of the reviews outside the map counted stored runs | The same towers as on the map (`learnerTowers.ts`) |

**Decided while building** (each can be changed in one place):

- The key is `~rules.measure`, not a new prefix: clients from before that day already keep every `~rules.` value, the earliest wins.
- All groups known at once give every level, whatever the `attempts` rule of a level says; without this the best-known tower could stand on
  level 1 for ever because of a correction made weeks ago (`towers.ts` `levelAt`).
- Partly right answers count by their knowness for a tower; in the arena only a right answer turns a dot green.
- Towers won without own answers get as many known questions as the older rule had given them, held for 111 days: from the time of the old
  evidence, for a placement credit from the day of the change (the old map had held it without end) (`legacy.ts` `legacyOf`).
- A placement credit taken back takes the credits above it with it, unless that tower was won otherwise.
- The next step and the situations offer repetition only for towers that **warn**; a fallen tower is won again like any other.

## A guardian at every tower, his banner in his hand, the knowledge circle, the arena at every size (2026-12-26, the owner)

The owner: "I never see the guardians on the map." Five reasons together: they stood only inside an entered region of towers, only on that
region's towers, never on a won one, and pale and about 30 px high; and after a playback (every first visit has one) the map counted as
"playing" until it was left, so there were none at all (nor the locks of the people and the trace of the next step).

| Older decision | Now |
|---|---|
| Guardians only inside a region of towers (level 2), on its towers that are not won | **One on every tower with questions** (`mdl.guardians`), whatever is entered or chosen, as soon as single towers can be seen; none while the whole world is in the picture (`m3Guardians.wholeWorld`) — 2026-12-27, the owner: only on towers at their **full height** (the deepest region one is in), flags too |
| A won tower has no guardian, its banner stands on the plaza | He holds **the banner in his hand** (`IN_HAND`, `GuardianFrame.bannerAt`), in his tone, without dots. There is never a second banner: the tower draws its own only while he is no figure (`carries`), so on the overview the banners stand as before |
| A fallen tower's guardian is half transparent | Full red (tone 0) and solid, with all his dots red |
| The colours run in 32 steps | In 1000 (`TONE_PARTS`): no visible step |
| Who helps a chosen tower are the small grey men; the guardians gather only in a challenge | **The guardians of the towers beneath come down and gather round it** (never won or fallen, `challengeNeed` "foundation"); his own stays on the top. A centre whose box is open: all of its region who are not won (`mdl.standing`). W2; with reduced motion they stand there at once. The men stay away (since 08:55: always, see "Who comes, and when") |
| The level ring on a won tower's top | **The knowledge circle** (`map3d/m3Circle.ts`): the whole circle is all question groups; from the top clockwise green (100 % and more), orange (10–100 %), red (below 10 %). The numbers and the levels stand in words in the tower's box (`regions/KnowCircle.tsx`). A tower not won keeps its levels on the crown |
| "Check what you already know": the placement test (`explore`) of a region or a path | **Gone.** The arena of that size takes its place: whole world (the house, everything unfolded, under "to learn": "Conquer the whole world"), region, sub-region, tower, tower with its foundation. An old `explore` step is passed over at once (`flow.ts` `RETIRED_STEPS`), also when a place was saved on it; what the test gave stays stored and counts (`~placed`) |

**How much of a guardian shows** (`guardLod`, by his tower's radius on the screen): from 9 px the figure, from 4 px a dot of his colour (won:
the tower's banner is that sign), below nothing. Who has come down to what is chosen is a figure from 4 px on, also on the whole world.
In 3D "the whole world" is the distance from which all towers just fit (`CamLimits.wholeDist`; before, a phone's opening view counted as
zoomed in), in the simple map the scale of the first view; × `WHOLE_K` 1.16.

**The gathering** (`gatherSlots`): one circle while they fit; more than that stand in several circles, the nearest towers' inside. The box of a
chosen centre hangs above them (`standRound`), but never out of the picture or, on a narrow one, between the round buttons at its top
(`boxAnchor.boxOver`).

**Two numbers that may differ.** The dots count the same `fact` once (one question of the arena), the circle counts every question group. Where
they differ the box of a tower not won says so (`cogitaRegions.know.sameFact`). A green guardian over an orange circle is no mistake either:
his colour measures against the questions the win needs (75 %), not against all of them.

**Decided while building**

- The station look keeps having no guardians (as before; its glass towers show the banner and the circle).
- In a class picker, while following a teacher and during a playback: as before.
- `changesOf` is not called by the map: a tower won outside the arena is celebrated already, once, by the playback of `diffPlaces`
  (`WorldLandscape`), which reads the same model. Both together would celebrate twice.
- "Check what you know" on a tower's page (`selfCheck`, the gaps) is another thing and stays.

**Cost** (600 towers, phone 390×844, headless Edge, software GL, before and after in turn on a busy machine, the best of the runs): 3D, moving, zoomed in
by 3 / 4 / 6 steps of the wheel (191 / 260 / 92 guardians in the picture): 6.8 → 8.0, 8.5 → 8.1, 6.7 → 7.3 ms; draw calls +0 … 1. Simple map,
by 4 / 6 / 8 steps, medians: 8.9 → 9.9, 8.2 → 10.4, 7.0 → 7.9 ms. The overview is unchanged (nobody stands there). Who is off the picture costs
nothing (`GuardianFrame.frame` `look`).
At rest no frame is drawn. The check waits until the picture is settled first: the one sharp frame after a movement could come seconds
late on a blocked main thread and was counted as "one frame in two seconds".

**Checks.** `app-wm-guardians-check` 10 (by closeness, never won / won / fallen, who comes, the frame, at rest) and 11 (the circle's angles,
order and colours), `app-wm-placement-check` (the old step is passed over, nothing offers it, old results stay, a challenge of every size),
`app-wm-motion-check` (W2 and rest).

## Who comes, and when; the banner in the middle; the empty star (2026-12-26, 08:55, the owner)

The owner, with a picture of a wall and walkers round a centre that had not been touched: "only after touching or clicking, not by zooming into a
region … if I'm clicking on a tower, the guardian of the tower stays on the tower, but the others come, so they are disappearing from their
tower … and they're coming with their dots."

*Why they walked:* not the guardians, but the older small grey men (`rgView.musterOf`). They were drawn for the region the map stands in — and
that changes with every zoom and push of the map — and, close up, for the tower nearest the middle (`lookMusterOf`). They also came to a won
tower one had tapped, while the guardians of the same towers stood on them: the same person twice.

| Older decision | Now |
|---|---|
| The region a zoom makes the current one, or the tower in the middle, draws its men | **Only what is chosen** (a tap, a click, Enter, the way to it in a box) draws anybody, and only while it is chosen |
| The men build a wall round the centre or the tower | On the learner's own map the **guardians themselves** come, with their dots, without a wall; no other men there, whatever is chosen (`MapView` `layer`). Men and wall stay where a map draws no guardians: a class picker, a guest, the station look — there too only for what is chosen (`LayerInput.centreChosen`) |
| When the choice ends they stand on their towers again at once | They **walk home** (W2 backwards: the walk, then 400 ms up). Another thing chosen: who is needed there walks on from where he is, the others go home; one on his way turns at once (`GuardianFrame.gathered`, `slotFrom`, `homeWay`). While he is away nobody stands on his tower. Reduced motion: there and back at once |
| With the banner he stands behind the middle of the knowledge circle | **In its middle**, as on every other tower, in both pictures |
| A won tower shows a star only when it is fully won (`perfect`: a round with every question right the first time) | Won, but not that yet: **the same star, pale and empty** (`m3Banner.starOf` 'open'; from a pole of `STAR_OPEN_PX` 22 px on). None where nothing can be reached (a world without levels, a tower without questions) and none on a map without a learner. The tower's box says the same in words |
| A guardian under the pointer goes before the towers | Not while he walks: then the tower right under the pointer has the tap (five quick taps from tower to tower had closed a box) |

Checks: `app-wm-guardians-check` 12 (there, on, back; 40 random changes of mind without a jump; the star's rule), `app-wm-feedback2-check` "look"
(no region that is only looked at draws anybody), `app-wm-motion-check` "who comes" (`ONLY=who`: zoomed, chosen, let go; no frame at rest).

## 26 December 2026 — two fingers on the map never zoom the page

The owner: "sometimes the zoom gives a zoom into the page, so that the buttons at the margins are disappearing". The canvas stopped the
page's zoom, but what lies over it (a box, a name, a round button, the header) did not. Now nothing on the map and in a laboratory on the
stage does: `touch-action: pan-x pan-y` on `.rg-stage` and on the stage while it shows a map, a tower or a laboratory; `ui/pageZoom.ts`
for Ctrl + wheel, a trackpad and Safari's gesture. A page zoomed before (in a text, a story) is whole again when the map opens; if a browser
does not allow that, the fingers belong to the page until it is whole (`html[data-page-zoomed]`). Texts and stories may still be zoomed.
Checks: `app-wm-page-zoom-check`, `app-map-start-check` S6 (`ONLY=S6`).

## The ways on the grass (2026-12-26, 08:55, the owner)

"The paths … should be displayed directly on the grass … all the paths are staying for all time. It isn't changing. The only thing, if a path is
selected to get to a tower, then it's shown."

| Older decision | Now |
|---|---|
| Paths end with the distance from the focus, none on the whole island | **Every way, at every level, always the same** (`regions/rgWays.ts`) |
| Trodden earth / paved stone with a kerb | One earth; **walked is only a little more worn** — 2026-12-27, the owner: walked is **paved again, and twice as wide** (PATHS.md §4) |
| A tapped tower draws its way, its foundation and its links | A tap changes no way. Gold only on a **chosen way**: the one the learner is on, the one asked for ("Show the way"), a path picked from its tower |
| A chosen, told or today's story and the self-study flow have a coloured line | No line; flags, stops and checkpoints stay |
| The next step's path blinks | Only the ring at its tower (W8) |

*The gaps:* not the borders and not the bends — where a path changed from one bundled trail straight to another, no strand was laid between them
(PATHS.md §1). That stretch is laid now. Checked and ruled out: the old strips sinking into the ground (0 of 38 679 units along them).

*Into the ground:* the ground shader itself paints the ways (`map3d/m3Ways.ts`): no strip above the grass, no draw call. The station look keeps its
own traces. Everything that was switched off, the look and the numbers: PATHS.md §§2–4.

Checks: `app-wm-3d-check` 9 (the same strands at every level and with a tower chosen, worn exactly where walked, a chosen way colours only its own
strands, no gap along any lane or road, the lookup finds the nearest way), `app-wm-map-check` 9, `app-wm-paths-look-check`.

## 27 December 2026 — the question screen, one chosen tower, the repetition from Start (the owner, tested on a phone)

| Older decision | Now |
|---|---|
| The calculator has its own answer slot with its own "Check", beside the question's field | **One field**: the calculator's keys write into the question's field; no keyboard of the phone while its keys show. Only the workbench keeps the slot |
| The calculator lies over the foot of the question screen | It takes **the arena's place** (portrait on top, landscape in the left column); closed, the scene is back (ARENA.md §1) |
| One strip per session, a thin line between the questions | **One strip per question**, empty at its start; a laboratory keeps one for all its tasks |
| After a mistake at one chosen tower a guardian of the foundation steps in | **Nobody joins**: the easier question comes from the same tower. The step down stays in the cascade, a region, the world |
| The tower's box: the next step's own way filled, else "Conquer" | Always "Teach me" (filled), "Conquer in a cascade", "Conquer · only this tower" |
| Start: Learn and Listen; the repetition only in the unfolded list | **"Repetition" stands beside them** as soon as something is due |
| A story begins at a gate (an arch) at the centre or at Start; a person walks only for a few of them | **No gate.** Every story has its person, who walks along its towers (one tower: stands beside it; none: at its first point); touching her opens it. At most 20 on the map, on a phone 12, the most fitting first (`map3d/m3Walkers.ts`); every story also stands in the menu and in "Listen". Lessons keep their house, the station look its gates |
| The guardians come to a chosen tower or centre and stand there, without a wall (26 December) | **They build a wall round it again**: the wall of the former men, each guardian his part, in the 1.6 s after he has arrived; let go, his part falls in 0.6 s, then he walks home. Open where a road, a tower or a laboratory stands. In both pictures (`m3Guardians.builderSlots`, `m3GuardianFrame.walls`, `rgGuardians.drawGuardWall`) |
| The star only by "Conquer fully" | **By every round without a mistake** (ARENA.md §4a) |
| A question shows "Difficulty 1.5" | **Never for a learner**: not on the card, a player's device or the big screen (there only the points). Only the leader's own panel shows it (`DifficultyTag.tsx` `leads`) |
| "×  Back to the page" on every map of a page | **Not where the map is the whole page** (one module): behind it was only the same map, small and in 2D. No ×, no "Leave the world", Esc stays; the browser's Back leaves the page (`pages/mapStart.ts` MapIsPage, `StageSpec.stays`). The class page and "Wybór nauki" keep their way back, for something lies under the map |
| Graphics "full · simple · automatic", far down in the menu | **"3D · 2D · automatic", the first row of the menu** (`MapMenu.GraphicsPick`) |
| A repetition of several guardians may be split into groups; one after the other by the order of the challenge | One round, everybody visible, **mixed at random**, nobody twice in a row while another has a question; at most 24 questions of 12 guardians, the least known first |

What counts, the measure and the spacing are unchanged. Checks: `app-wm-calculator-check`, `app-calculator-check` 11b, `app-wm-challenge-check`,
`app-wm-challenge-screen-check`, `app-wm-home-check`, `app-wm-guardians-check`, `app-map-start-check` S3, `app-contest-rules-check`.
