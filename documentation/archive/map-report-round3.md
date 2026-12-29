# World map — final report, round 3

Historical: written while the map was a test view next to the classic map; since 2026-12-18 it is the only map (see ../world-model-and-scenes-report.md).

Display-only alternative world map behind ☰ → "Widok: klasyczny / regiony (test)". The choice lives in memory only;
every world opens in the classic view. The classic map is unchanged: a pixel comparison against the previous
renderer is byte-identical, with and without a chosen tower. Learner data and conquest rules are unchanged, and
the view writes nothing. Two buttons start existing functions: "Sprawdź region" runs the normal placement step
and "Odbij blaknące" runs the normal review.

Commits: dcb94ed98 (declarations, layer model, checks), 8a8c155da (one island, one camera), 555a85927 (layers and
panels; committed by the owner together with other work), plus this report.

Note: the task suggested `docs/map-report-round3.md`. `docs/` is the published build, so the report is here instead.

## What was built

**One island.**
- `regions/rgIsland.ts` `islandOf` computes the island once per input hash. The hash covers towers, prerequisites,
  parts and areas, `mapHints`, flow sections and layer anchors; learner state is not part of it. Rebuilds are
  counted in tests.
- The island has one fixed size, and every tower, region, building, harbour and road has one fixed place.

**Regions.**
- Regions are territories assigned from the towers' positions. Borders are smoothed and never pass through a tower.
- Regions nest to any depth, with 3–8 parts per level.
- Sources, in order: nested `mapHints.regions`, `_part`, blocks, the area hierarchy (`"structure": "up"`), then a
  recursive split by prerequisites.

**Placement.** Positions follow prerequisites only. The most-needed region lies next to Start. Inside a region,
towers are placed by role: border crossings face their neighbour, core towers sit in the middle, towers nothing
builds on sit at the edge.

**One renderer, one camera.**
- The classic `WorldPillars` draws the view, with an optional regions layer.
- Zooming only moves the camera, and detail changes continuously:
  - **far:** region areas with name, % conquered and conquest tint, one connector per neighbouring pair, Start,
    roads, layer symbols, no pillars;
  - **middle:** all towers as small pillars, the focused region in full colour, the others dimmed;
  - **near:** full pillars with the classic heights and discs, at most 5 short names per screen.
- Trees stand only where no tower or building stands, seeded by position.

**Connections.**
- Roads are the self-study flows, routed by the classic track router. Start has roads to the entry towers.
- A chosen tower shows arcs to its direct prerequisites and dependents, and its help detours.
- "Prowadź mnie tutaj" draws the classic route as the one bright line.

**Layers.** All are quiet by default and come forward with their lens or when chosen.
- **Episodes:** coloured routes from a harbour or gate. Routes sharing a stretch run side by side like metro lines.
  Role badges sit beside the pillars, and missing required towers are red.
- **Labs:** buildings, open or closed ("brakuje N wież"); needed and used towers are marked.
- **Question paths:** signposts with a numbered dotted trail.
- **Lessons:** buildings with a numbered route.

**Lenses.** Mapa, Etap (with each region's share), Odcinki, Pytania and Lekcje. Lekcje is greyed with a note when
the world has no lessons. A lens never moves anything, and the bar fits 390 px.

**Panels.**
- **Station** "Tu się zatrzymują": each row switches the lens and focuses the item. Below that, state, level and
  the classic actions, including the Odkryj / Zdobądź od razu popup.
- **Region:** conquered/all, fading towers, the layers through it, its sub-regions, "Sprawdź region",
  "Odbij blaknące".
- **Story, lab, question path and lesson panels.**
- **"Sprawdzenie widoku":** authors only, from ☰ → the region check.

**Transitions.** Camera glides (`flyTo`) that honour reduced motion. Focus and lens changes dim per frame, so
there is no rebuild or pop. Breadcrumb and back gesture lead out the way you came in.

**Author checks.** `regions/rgChecks.ts` reports 10 kinds of warning: unknown reference (with its exact path), empty
region, tower listed twice, loose region (<80 %, naming the towers that pull outward), story without towers, tower
in two role lists, side knowledge that is needed, lab without a place, path without towers, lesson without towers.
They appear as import warnings and in the panel.

## Declaration syntax (Part C)

Everything is optional and lives in `settings.mapHints`; the classic view ignores it. Full text: guide-world-map §5d
and §11 (`templates/cogita/weltkarte-AI.md`) and the knowledge-base format (`s19MapHints`). A complete example world
is in `frontend/scripts/fixtures/regions-example.json`; it imports with 0 errors and 0 warnings.

```json
"mapHints": {
  "regions": [{"name": "Chemia nieorganiczna", "areas": ["@dziedzina-nieorganiczna"], "towers": ["@t"],
               "regions": [{"name": "Sole", "towers": ["@sole", "@hydroliza"]}]}],
  "short":   [{"of": "@wlasciwosci-substancji", "name": "Właściwości"}],
  "at":      [{"of": "@chem/ark/ph", "tower": "@kwasy"}],
  "stories": [{"of": "@chem/ep/sowa", "question": "Dlaczego…?", "colour": "#2e86c1", "start": "edge",
               "required": ["@mol"], "refreshed": ["@stezenie"], "taught": ["@ph"], "story": ["@historia-ph"]}],
  "labs":    [{"of": "@chem/ark/ph", "needs": ["@ph"], "uses": ["@wskazniki"], "method": "Miareczkowanie",
               "open": "all"}]
}
```

**`regions`**
- Up to 4 levels deep. The deepest region listing a tower wins, and list order is the order hint.
- An area brings all its parts.

**`at`**
- The one place key, for a lab, episode, question path or lesson.
- Without it, a lab or lesson stands at the centre of its towers, an episode at its start, and a question path at
  its first tower.

**`stories`**
- Stations, parts and checkpoints come from the episode itself.
- Every linked tower defaults to `taught`. Without `required`, the required towers are derived from the
  prerequisites the episode does not link; `[]` means none.
- `colour` is hex only (`#rgb` or `#rrggbb`).

**`labs`**
- Without hints: needs = towers of review phases, uses = the other task towers, method = the worksheet's `methods`.
- `open`: `all` (default), `any`, `always` or a number.

**Question paths and lessons** need no new keys.

## Decision log

36 entries, each with the rejected alternative, in `documentation/world-map/map-decisions.md`. The main ones:
- Everything goes in `mapHints`, nothing on the episode or worksheet documents. Their editors keep only the keys
  they know, so new keys would be lost on the next save.
- The view reuses the classic renderer rather than SVG levels. That is what makes the heights and discs exactly the
  classic ones and gives one camera.
- Roads use the classic track router with the towers held fixed.
- The ground raster holds only the conquest tints; focus and lens changes dim per frame, so nothing pops.
- Story routes are straight strokes between stations, offset where several routes share a stretch.
- A stable order for the top regions was tried and not kept: the sum over 6 seeds was 669 against 584 now. The big
  moves come from the prerequisite proposal regrouping towers, not from the order.
- The report sits in `documentation/` instead of `docs/`, which is the published build.

## Part D checklist

Everything was tested on synthetic worlds; no real world was read or rendered.

| Item | How it was verified |
|---|---|
| Island ↔ one tower is one continuous camera move | One renderer and one island throughout; selections only call `flyTo`. A cache test shows equal inputs give the same island with 0 builds. |
| Every tower stays in place at every zoom and after any selection | Tested over 17 selections (world, each region, a leaf, towers, every lens, story, lab, path, lesson): positions, regions, buildings, roads and connectors identical every time. |
| Another region changes only focus and dimming | Same areas and buildings each time; only the dimmed set changes. |
| Layout recomputed only when its inputs change | Another learner gives 0 builds. Changed layer hints give a new hash and 1 build, with every tower where it was. |
| Start has roads; roads and routes start and end at real things | Start test; 7 routes over 5 selections end at their anchor and at real towers. |
| Near-zoom heights and discs match the classic map | 0 differences against the classic scene for the same learner. |
| Default lens: ≤ 5 labels per screen, no tangle | At most 5 tower names per screen; 0 crossings in a typical 390×520 screen. |
| Labels never overlap names, buildings or signposts | 24 camera positions, also with a story or lab chosen: 0 overlaps. |
| Each layer kind is visible, selectable and has its panel | Panels rendered from the real view to static markup and their content asserted. |
| Missing prerequisites are marked for stories and labs | Red required badges, the warning "Uwaga: do zrozumienia potrzebujesz …", "brakuje N wież". |
| A world without `mapHints` still looks good | Worlds of 12, 40 and 250 towers, and the example with its settings removed: every tower and anchor placed. |
| Fast for ~250 and ~600 towers | Island build once per input: 250 ≈ 49 ms, 600 ≈ 154 ms. Region overlay ≈ 0.12 ms per frame. The full browser frame was not measured on a phone. |
| Part C docs, checks and example | The example world gives 0 view warnings and every layer is placed. |

Other checks:
- Type check clean; translations pass with 1 hard-coded text, as before.
- Tests: `app-wm-regions-view-check` 129/0, `app-wm-regions-layers-check` 47/0, import registry and JSON 17/17.
- `dotnet build` of the API: 0 errors.
- Failures that predate this work: good-world I1, wm-guide MCP text, wm-presentation globalAlpha, style font-size
  13 > 12.

## Not finished

- **Stability:** adding 3 towers to 250 moves 5–224 towers by more than 4 cells, depending on the world. The cause
  is the prerequisite proposal regrouping which towers form a top region. Worlds with `mapHints.regions` are not
  affected by this regrouping.
- **Story routes** are straight strokes, not drawn along the roads.
- **Role badges** stay full size at far zoom, which is busy when a long story is chosen.
- **Pinch and wheel zoom** do not change the focus or the breadcrumb (deliberate). Tapping does.
- **Not tried on a real phone or on a real world.**
- **API deploy:** needed for the MCP guides and the server's import check to know the new `mapHints` keys.

## Where to look first in the app

1. Chemia → ☰ → Widok: regiony (test). Pinch from the whole island down to one tower and back.
2. Lens "Odcinki" → the episode → "Szczegóły": route, role badges, missing warning.
3. Tap a lab building: open or closed, needed vs used towers.
4. Tap a tower: the rows of "Tu się zatrzymują" switch lens and focus.
5. As author: ☰ → region check → "Sprawdzenie widoku". It shows what Chemia's `mapHints` still lack.

Code: `frontend/src/app/cogita/worldmap/regions/` — `rgIsland.ts` (layout), `rgView.ts` (routes, stops, layers),
`rgDraw.ts` (drawing), `rgLayers.ts` (layer model), `rgChecks.ts` (checks), `RegionsView.tsx` (view and panels).
