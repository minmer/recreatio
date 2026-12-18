# Regions view ("regiony (test)") — decisions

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
