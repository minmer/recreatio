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
