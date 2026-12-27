# Paths on the region map — trails, look, reach (2026-12-25; on the grass for good 2026-12-26)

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

**The strands of a path always meet (2026-12-26).** The owner's pictures showed ways that break off and go on a little further. A path may
change from one trail straight to another with no stretch of its own between them; its line (`drawn`) went on, but no strand lay there, and 3D
draws strands. In generated worlds of 160 to 300 towers with 40 to 60 stories that was 8 to 29 places, up to 156 units long; worlds with few stories
have none. Such a stretch is now a strand too (`joinAt`). The lines of the paths and the towers are the same as before.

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

## 2. The ways lie on the grass, all of them, always (2026-12-26)

The owner: "The paths that went and the not went paths should be displayed directly on the grass … all the paths are staying for all time. It
isn't changing. The only thing, if a path is selected to get to a tower, then it's shown." So one list feeds both pictures
(`regions/rgWays.ts` `groundWaysOf`): every strand of the trails, at every level and distance, with two marks per strand:

- **walked** — a lane walked, or a road whose tower is conquered (a laboratory's road: the tower it comes from): paved (section 4). The only thing about a way
  that changes, and only by walking it;
- **lit** — a CHOSEN way to a tower: the way the learner is on (or the picked step of the strip), the way asked for ("Show the way"), the
  path picked from its tower.

Focus, zoom, a chosen tower, a story, a mode, an open box: nothing else is asked.

- **3D** (`map3d/m3Ways.ts`, `TERRAIN_FS`): the ways are no geometry. The terrain shader asks for every ground pixel how far the nearest way is
  and paints it into the ground: a grid over the island (`wayFieldOf`, built once per island) knows per cell the few pieces of ways near it;
  the pieces are exact lines, so the edge is sharp at every zoom. What is walked or lit is one byte per piece and glides like the rest
  (`GLIDE_MS`). Hence no strip standing above the grass, and
  no draw call for the ways. *Until then* a way was a ribbon lying 0.6 units and more above the ground.
- **2D** (`rgDraw.drawWays`): the same strands, flat on the land, one canvas path per look.
- **A tap** still reaches only the chosen tower's own paths (`pathPick`), in 3D along the lane's own line (`Map3DInput.laneLines`).
- **The station look** keeps its own traces with its own rules (`m3FromRegions.stationLines`, 2D `rgWays.stationShown`, `pathFade`).

## 3. Switched off with it in the landscape

The paths' end with the distance from the focus and at the island; the gold edge when a tower is merely tapped; the pale walked part of a
way; the coloured lines of stories, lessons and the self-study flow (flags, stops and checkpoints stay); the foundation's links, the hubs'
spokes, a laboratory's docking lines; paved stone and its kerb (back since 2026-12-27, section 4); locks, arrows, parted lines and the progress along a lane in the simple map,
its glow under the pointer; the picker's hidden paths in grey; the red line along the next step's path (its ring stays, W8).

Kept from 2026-12-26 (morning): **a path keeps its place** — left in the middle, it opens again at the slide where it was left, its box says so
and offers "From the beginning" (`MapView` `pathPaused`); **a repetition stands at a conquered tower** (`wmWays.reviewPlace`): at the last
conquered tower its questions come from, with no such tower nothing is marked.

## 4. The look (`m3Own.pathLook`, `pathLook2d`, `WAY_W`, `WAYS_GLSL`)

- **A way not walked yet is sandy earth trodden into the grass**, as in the photo: light 0.82 / 0.06 / 78°, dark 0.63 / 0.05 / 74° (OKLCh); on the flat 2D land
  the same earth with the lightness taken from the land. Its edge is frayed by the same blades as the grass, the middle barer, the grass
  beside it a little pressed. No outline, one colour on every ground.
- **Walked is paved and twice as wide** (2026-12-27, the owner: "if a path was gone, then it should be a paved path, and this paved path should be
  around 2 times wider than the normal path. So that you see clearly that after longer learning the whole map gets more civilized"):
  10 instead of 5 units, light warm grey stones of every shape with joints between two rows of kerb (`m3Ways.paving`), a firm edge. The stones
  appear when one is a few pixels large (`PAVING`); from afar it is one even light band, at least 3.6 px wide (`WAY_MIN_PAVED_PX`) against
  2 px. In 2D: kerb, stone, joints across and along. Where a trodden way meets a paved one the stones go through.
- **Chosen**: the choice's gold on the same line, the same width.
- Never thinner than `WAY_MIN_PX` (2 px), so the whole island shows its ways; reckoned across the way, so one running away from the eye does
  not grow wider.
- A way goes on over the line of a border.

`app-wm-paths-look-check` measures earth, worn, chosen, borders and frontier against each other and every ground, light and dark, 3D and 2D, also
under colour blindness (walked and not walked at least 4 apart in colour; the paving and the double width tell them apart, too).

## 5. The stories' routes: curved, bundled, faded (2026-12-25)

2026-12-27: no gate stands at a story's beginning any more ("gate" below is only the point); her person is its sign (map-decisions.md).
2026-12-26: their lines are no longer painted in the landscape (section 3). The geometry below still carries the stops, the flags and the people
who walk along a story, and the station look draws it.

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
- `Map3DInput.laneLines` gives every lane's line: for a tap, the 3D pointer spot of a section (`spot`), the box over a picked path (`placeOne`,
  anchor `lane`) and the people walking.
