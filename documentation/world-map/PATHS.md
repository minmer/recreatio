# Paths on the region map — trails, look, reach (2026-12-25)

Owner: "The paths should be more in this manner, in this color, and try to combine them so that there is not a huge mass of them …
these three paths are next to each other, then combine them … easier to understand that these paths aren't everywhere." With it
came a photo of one trodden footpath: light sandy earth, soft frayed edges, no outline.

## 1. Trails: paths that run side by side become one trunk

`regions/rgTrails.ts` (`trailsOf`) is pure and deterministic. It runs **once per island**, in `rgIsland.buildIsland`, and is cached
with the island by its hash, never per frame. Its input is every routed track of the classic geometry (one per pair of places) and
every harbour road, each from place `a` to place `b`. Its output is `island.trails`:

- `strands`: every stretch of ground laid once, with the paths (by index) that run on it;
- `drawn`: each path's line, made of its strands' own points, so two paths on one trunk lie on exactly the same line;
- `breaks`: where one strand meets the next.

The rules, with numbers in world units (`TRAIL`; a tower's full radius is about 28, the router's grid 7):

| rule | numbers | what it means |
|------|---------|---------------|
| order | longest path first | It lays the first trail. Ties go by index, so the same island always gets the same trails. |
| ride | `snap` 22, `leave` 28, `angle` 32° | A later path takes over a trail already laid beside it: within 22 units of it and at most 32° off its direction. Once riding, it stays on the trail up to 28 units away. |
| tidy | `minRide` 34, `minGap` 60 | A ride shorter than 34 units is no ride, so crossings stay crossings. A gap shorter than 60 units between two rides on the same trail is closed. |
| fan | `fanSlope` 0.34, `fanMax` 46, `fanLen` 170 | Paths that leave one place in nearly the same direction go out as one trunk and part one after another. Near that place the reach grows with distance (at most 45 % of the path). |
| ends | `pin` 24 | A path keeps its own line near its ends, unless the trail leaves the same place. A trail's end at a tower is never ridden by a path that does not go there. A path's own two end points are never taken by a trail beside them, so its line always reaches its place (2026-12-25: a story's line stopped 14 units short of a tower its trunk passed). |
| fork | `blend` 48 … `blendMax` 120, `blendK` 2.6 | A path bends off the trunk smoothly, as a Y with no kink. A short piece between two trunks is one straight step. |
| towers | `clear` 6 | Every bent stretch is checked against every tower (full radius + 6). A fork that would touch one is given up, and the path keeps its own line. |
| budget | 6·10⁶ segment tests | A huge world bundles its longest paths, and the rest keep their lines. The cut-off is deterministic. |

**Why not force-directed bundling?** It pulls lines across towers. Here a path only ever takes over a line that already lies beside
it, which the track router laid clear of every tower, and every bend is checked.

**Who uses the trails:**

- the roads (`island.roads`: Start's, the laboratories', the harbours'; `trail` = its index);
- the lanes (`rgView.viewScene`): every lane runs on its track's trail. All lines of one pair of places now share one path, with no
  side-by-side offsets. `scene.trails.laneTrail` gives each lane's trail;
- the trees' clearance and the land along the paths (`island.ground.tracks` = the strands).

Lanes on one trail share one array of points. `wmLod.LINE_BREAKS` makes the far views simplify each strand alone, so lines on a
trunk stay one line at every zoom level.

**Measured** (scratch prototype, the same algorithm). For each world: paths → strands, ink drawn compared with before, time:

| world | paths | strands | ink | time |
|-------|-------|---------|-----|------|
| chemia 86 | 3 | 6 | 96 % | ~10 ms |
| synthetic 600 | 35 | 50 | 98 % | ~22 ms |
| generated 160 / 40 stories | 133 | 559 | 75 % (25 % of what is drawn is shared, up to 9 paths on a trunk) | 150–300 ms |
| generated 300 / 60 stories | 221 | 876 | 77 % | ~200 ms |

## 2. Drawn once in 3D, as a union in 2D

- **3D** (`m3FromRegions`): with `scene.trails`, every strand is **one ribbon** (`trail:<n>`, `paths` = the lane ids and
  `road:<key>` on it). So a shared trunk never darkens from see-through ribbons lying on top of each other. Where several paths share
  a strand it is 1.2× wider (`TRUNK_K`). A strand takes the strongest of what runs on it:
  - shown or chosen if any of its paths is, so the chosen tower's own path keeps its whole trunk in full;
  - paved if any is walked;
  - the least faded.

  Its tap target is the chosen pickable lane, else the shown one, else the first. The station look and hosts without trails still
  draw one ribbon per road and lane.
- **2D** (`WorldPillars` lanes, `rgDraw.drawRoads`): every path is stroked along `drawn`. Paths in one group form one canvas path,
  and the union of its strokes is opaque, so it never darkens. Groups are sorted fainter first and earth before stone, so the
  stronger one shows on a shared trunk, the same as in 3D.

## 3. Paths aren't everywhere

- At the island level (0) no path is drawn at all, as before: only regions.
- At levels 1–2 a calm path fades with its distance from the focused region (`rgView.trailFadeOf`, `TRAIL_FADE`):
  - full inside the circle round the focus's towers;
  - then smoothstep down, in quarter steps, to nothing at 0.9 × that radius further out (at least 240 units).

  Both pictures use these same steps (`layer.pathFade`, per trail). The shown way, the chosen path and the chosen tower's own paths
  stand in full whatever their distance. The steps are computed once per island and focus.
- 2026-12-26 (owner: "they should be normally drawn without transparency"): a path that is drawn is opaque. Fading with the distance
  still decides where paths end; the weights for calm and pale paths are all 1.
- 2026-12-26 (owner: "these paths connected to a story are visible … I hadn't selected a story"): **a story's line is drawn only for
  the chosen, told or today's story.** The calm lines of the stories that merely pass a region are gone, so the net of section 5 now
  serves only the chosen ones and lessons.
- 2026-12-26: **a path keeps its place.** Left in the middle, it opens again at the slide where it was left. Its box says so and also
  offers "From the beginning" (`MapView` `pathPaused`).
- 2026-12-26: **a repetition stands at a conquered tower** (`wmWays.reviewPlace`): at the last conquered tower its questions come
  from. Before, the ring stood round the tower the step led to, conquered or not. With no such tower nothing is marked.

## 4. The look (`m3Own.pathLook`, `pathLook2d`, `rgDraw.strokePaths`, `RIBBON_FS`)

- **Trodden** (not walked yet) is **light sandy earth**, as in the photo:
  - 3D light: OKLCh 0.85 / 0.05 / 82°, lighter than the grass;
  - 3D dark: a muted tan, 0.68 / 0.046 / 78°;
  - 2D: the same sand, its lightness taken from the land (0.26 darker on light land, 0.32 lighter on dark land), because the flat
    2D land is lighter than any grass.

  On a pale or sandy region in 3D (ground within `SAND_GAP` 0.16 of the sand's lightness) the sand keeps its hue and takes that
  gap below the ground (`m3Ground.sandOf`, per vertex, when the ribbons are rebuilt). It has no outline:
  - 3D: frayed edges, where a slow wave and a fine noise along each side let the grass grow in, a lighter worn middle, and the
    grass at its sides a little darker (a soft margin);
  - 2D: a feathered edge, made of a wide faint band (0.2), a half-strong one (0.55) and the core.
- **Paved** (walked) is the same family: paler stone (0.955 light / 0.88 dark) with a **firmer, darker kerb** and cobbles close up.
- Chosen and shown are unchanged:
  - the shown way: full, with a gold edge;
  - the chosen path: wider, with a light edge;
  - while nothing is chosen, PATH_SOFT; once a tower is chosen, PATH_BACK for the rest.

`app-wm-paths-look-check` measures every pair, light and dark, in 3D and in 2D (2D now with `pathLook2d`), also under colour
blindness. Since the owner asked for one sandy family:

- the old "trodden is brown (hue 40–80°)" became "sandy earth (hue 65–95°, chroma 0.035–0.08)";
- "brown and stone far apart ≥ 20" became "≥ 8 (colour blind ≥ 6)": up close the kerb tells them apart (g–P counts the kerb).

## 5. The stories' routes: curved, bundled, faded (2026-12-25)

Before, a story's route ran straight from gate to hub to tower, and routes on the same stretch ran side by side with small offsets.
In a world with many stories that made long parallel straight lines, the new "mass". Now (`rgView.routesOf`, `routeNet`):

- **Gentle curves.** Every stretch between two consecutive points of a story (gate, hub, tower) is a quadratic bow of 0.12 × its
  length, at most 60 units (`ROUTE_BOW`, `ROUTE_BOW_MAX`). The side comes from its two ends, so the same stretch bows alike in every
  story. A bow never passes over a tower that is not one of its own ends: it tries the other side, then half as much, and otherwise
  stays straight.
- **Bundled.** Every stretch is laid once, and all of them go through `rgTrails.trailsOf`, with the towers as obstacles. So stories
  side by side become one trunk with a Y where they part. A story's line is made of its stretches' drawn lines, and its checkpoints
  sit on that line. The net is kept per island and per the stories' shape (at most 6 nets), never per frame. The offsets are gone
  (all 0).
- **Drawn once, faded.** The calm stories, shown but not chosen, are drawn from the net's strands (`RegionLayer.routeStrands`):
  - each strand once, with the stories on it;
  - faded with the same focus rule as the paths (`rgView.fadeAround`, quarter steps; 0 is not drawn);
  - a strand shared by several stories is 1.2× wider, in 2D too (`rgDraw.TRUNK_2D`, 3D `TRUNK_K`).

  In 3D every strand is one ribbon `rstrand:<n>` (`paths` = its stories; its tap is the first pickable one).
- **A story keeps its meaning.** The strong story (the told, chosen or today's one) and the chosen route are still drawn whole on
  their own, in their colour with their casing, over the net and never faded. Its start flag, its stops and its person walking along
  its line stay as they were.
- Lessons (only while chosen) are curved the same way, on their own.
- The 2D lanes' shared trunks still draw at one width: their strands are not known per lane group, and that is not cheap.
- `Map3DInput.laneLines` gives every lane's line, because a lane's own ribbon no longer exists once it lies on a strand. The 3D
  pointer spot of a section (`spot`) uses it; the box over a picked path (`placeOne`, anchor `lane`) still looks for `lane:<id>` and
  so stands at the middle of the path's two towers.
