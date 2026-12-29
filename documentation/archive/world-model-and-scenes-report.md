# Cogita worlds: the one map, the world model and the scene module — report (2026-12-18)

The run covered Parts A, F, B and C of the spec "Cogita worlds: the new map becomes the only map, the world model and the
scene module". The concept texts are in [cogita-world-concept.md](../cogita-world-concept.md) (Part B) and
[scene-module.md](../scene-module.md) (Part C). The exact scene format is in
[scene-module-format.md](../scene-module-format.md).

All work is committed on `main`, from b3125ba6d to the last commit of the run. Nothing was pushed. The API is not deployed.

## 1. What was built

### A — The new map is the only map

- **Shown directly.** `WorldLandscape` renders only `worldmap/regions/MapView.tsx` (formerly `RegionsView`). The switch
  "Widok: klasyczny / regiony (test)" is gone, and so is every route to the classic view.
- **What moved into the map.** Each of these features of the classic host now works on the new map:
  - follow in the live room, and playback;
  - tasks, portals and the menu modes;
  - picking for classes and contests;
  - Explore's `onChoose`;
  - the teacher's buttons (`buttonsFor`);
  - path actions, the way route and the Start panel.

  `MapView` has a `forwardRef` handle `{show, glide, spot, replay, fit}`, so flights, invites and the finish screen can
  steer it.
- **Map tour.** The classic tour was replaced by `MapTour`: four steps on the real map (island, region, tower, legend). It
  uses the same "seen" key, so learners who saw the old tour do not get it again.
- **Worlds without `mapHints`.** Regions come from `_part`, areas or the proposal. If the build fails, the map shows the
  notice `cogitaWorld.map.failed` instead of an empty stage.
- **Classic code deleted.** The modules, panels, layout store, worker, tag slice, click paths, CSS and about 98 locale
  keys are gone (list in §5).
- **Learner data untouched.** Old `worldmap` documents and local keys are simply no longer read.
- **Rename pass.** Every name that called the map a test, view or classic was renamed (§5). The word `rg` stays, because
  it names a model concept (regions, island, layers), not a second view.

### F — The map as a real 3D model (`worldmap/map3d/`)

- **Engine.**
  - three.js, loaded lazily (`gl/m3Gl.ts`, its own chunk). The main chunks are byte-identical to `docs/`.
  - One perspective camera: fov 35°, tilt 30–65° (default 52°). Each map level is a camera distance, with adaptive level
    steps.
  - Rendering is on demand: idle means no frame loop.
- **Terrain and objects.**
  - Heightfield terrain on grid tiles with region tints. Borders and contour lines are drawn in the terrain shader.
  - Sea with a depth tint.
  - Instanced towers: locked-disc plates, a tapering body, a cap with a level ring.
  - Fortress kit; helpers and knights; three tree variants; Start with a forecourt and torches; stations; campfires;
    draped ribbons for roads and routes.
  - Contact blobs under towers, fortresses and figures.
- **Labels and picking.**
  - Labels are a 2D overlay, projected each frame. Placement is greedy by priority (no overlaps), and a label is
    dimmed when its anchor is occluded.
  - Picking is CPU raycasting against proxies in a grid.
- **Detail by level.** On the island only attackable towers stand; details grow with zoom.
- **How the two modes live together.** `map3d/MapStage.tsx` hosts both. The 2D map stays mounted, paused and hidden
  under the 3D one, so a fallback is instant and the 2D map never covers 3D. `WorldPillars` is now only the simple
  (Canvas 2D) map.
- **Part E guards.** All of them are in:
  - full mode takes over only after a verified first frame (25 pixel reads);
  - every draw is guarded;
  - fallbacks for blank, draw, lost (one retry, then a notice), detached and no-WebGL;
  - auto mode falls back for slow frames and stays simple (sticky); the first frames do not count;
  - redraw when the stage is empty at 2 s;
  - `?wmdebug=1` readout.
- **Figures** have an in-memory switch in the map menu. They are off with reduced motion and in simple graphics.

### B — The world model (`worldmap/model/`, `worldmap/play/`)

- **Evidence per question group.**
  - Sources come from `via`.
  - Answers on a tower's own path do not count, but they start the review clock.
  - Class votes and class predictions never count.
  - Derived evidence counts 0.9, one level deep.
  - Freshness follows the review due date.
  - The old `~placed.*` credits and stored run levels count as evidence, so nothing a learner did is lost.
- **Incremental recompute.**
  - `applyAnswers` touches only the group, its tower, the tower's direct prerequisites (derived evidence) and the regions
    above them, and it counts what it touched.
  - `advance` touches only towers whose `validUntil` has passed.
- **Towers.**
  - Level 1 from 75 %, level 2 from 90 %, computed from fresh evidence.
  - Each tower has `validUntil` and a fading rule.
  - Attackable = all prerequisites conquered.
- **Regions.**
  - The share is weighted by effort and split into nieodkryte / odkryte / opanowane.
  - Also per region: the attackable count, computed core towers plus author-marked ones, and a rank with wobble and a
    grace period.
  - Badges appear on the map at every level, with the rank on the sub-line.
- **Trenuj / Atakuj** appear in every region panel and in the world panel.
  - Training picks the towers just above the rank.
  - An attack has 12–20 questions. In big regions it asks one question per subregion first. It is adaptive: right goes
    up, wrong goes one down. The clock is the contest clock × `time`, with a speed bonus.
  - Before an attack comes the prediction "Ile wież utrzymasz?"; after it, the honest result.
  - On the first entry into a region, a self-rating sets the start height.
  - A battle for a tower shows its size before it starts.
- **Situations bar.** At most three, all derived: defence, wobble, ready to attack, next story part.
- **Streak.** A friendly streak that counts only counting answers.
- **Fortress and traps (engine).** Fortress seals and traps are computed by the engine (seals feed the lab info).
- **Settings keys** `ranks`, `helpers` and `figures` are checked on import.
- **New author checks:**
  - `helper.noTowers`, `fortress.noCheck`, `question.noPath`;
  - `regionLoose`, `regionLater`, `regionCycle`.

  Prerequisites into an earlier subregion are no longer warned; this replaces the old 80 % rule.
- **Guides:** `dobry-swiat-AI` §1.8a and `weltkarte-AI` §12.

### C — The scene module (`pages/motion/scene/`, inside the existing drawing engine)

- **Ports and connections.** Connections are things of a `link` kind; allowed pairs are declared per kit; learners can
  draw connections where the scene allows it.
- **Network kernel (`net.ts`).**
  - MNA with signed currents, meters and current sources.
  - States: floating, short, open, singular. They are reported, and the kernel never throws.
  - Packet routes.
- **Rule kernel (`rules.ts`).** Transitions; transforms that create, remove or change elements; date arithmetic in the
  proleptic Gregorian calendar.
- **Spaces and auto-layout (`layout.ts`):** ring, grid, strip (straight or circular, nested), levels, layers, tree,
  radial and layered flow. Author pins are respected, and re-layout is stable.
- **Visual language.**
  - Flow dots: speed = strength, direction = sign; with reduced motion they become arrows.
  - Colour, width and numbers by value.
  - An inspector on tap, callouts with leader lines, history graphs.
  - States shown as line style plus a word.
- **Steps.** Steps can show, hide, highlight, focus and zoom (camera via `viewBox`), say text, and compare two states side
  by side.
- **Tasks** (`sceneTask` on interactive questions): point, error, label, order and connect.
  - Grading is by state through the kernel, so an alternative correct circuit is accepted.
  - After the answer, the explanation scene shows the learner's version beside the correct one, with the differences
    marked.
- **Named scenes in questions.** A question can point to a named scene with `drawing: "@name"`.
- **Checks.** `check_drawing` and the import check now report:
  - ports, links and kit pairs;
  - network states (start state, or the solution state where the learner connects);
  - layout;
  - text overlap, cut text and small text at every step and camera.
- **Five kits** in `frontend/scripts/fixtures/scenes/`, all with 0 problems:
  - circuit: sandbox, bridge, and the ammeter task;
  - Calvin cycle;
  - rock section with a fault and a dyke;
  - bacterial cell;
  - Christmas derivation.

  The guide `grafiki-AI` §10 expands the kits straight from these fixtures at build time.

### Which model did which subagent job

| Job | Model |
| --- | --- |
| Chemia-shaped fixture and its check | Haiku |
| Part A triage (what moves, what is dropped) | Opus |
| Part A execution (only the new map, classic deleted, MapTour) | Sonnet |
| A3 rename pass, code part | Haiku |
| A3 rename pass, guides and docs part | Sonnet |
| C1 network and rule kernels | Opus |
| C2 spaces and auto-layout | Opus |
| C3 scene model in the drawing engine | Opus |
| C4a tasks, explanation, five kits | Sonnet |
| C4b scene checks (`check_drawing`, import) | Sonnet |
| C5 guides (`guide-visuals` §10, page / knowledge-base texts) | Sonnet |
| B1 evidence engine, ranks, attack, credits, fading rule | Opus |
| B2 player UI (panel, self-rating, attack run, situations), then the map reading the model | Sonnet |
| B3 author side (settings checks, world checks, guides) | Sonnet |
| F1 3D core (terrain, camera, picking, labels, LOD) | Opus |
| F1 integration (MapStage, guards, fallbacks, measurements) | Opus |
| F2 3D models (towers, figures, trees, buildings) | Sonnet |
| Orchestration, review, follow-up fixes, verification, this report | Opus (main session) |

## 2. Decision log (chosen — rejected)

**Part A**

- The map is one component, `MapView`, with an imperative handle. Rejected: keeping two views behind a flag (the spec
  forbids dead code).
- **Moved into the map:**
  - live-room follow, playback, tasks, portals, menu modes;
  - class and contest picking, Explore choose, teacher buttons;
  - path actions, way route, Start panel.
- **Dropped:**
  - signs (route signs became a "story" gate building in 3D);
  - nav marks, the floating step button, hover bubbles, junction picks;
  - ghost towers and part outlines, the tag slice, the trail, camera memory;
  - side panels, "Lage neu", `mislabelledRegion`.

  Reason: they belonged to the classic layout and have no place in the island model. Sign picking stays as
  `intercept.sign`.
- Classic tour → 4-step `MapTour` with the same seen key. Rejected: carrying the classic tour over (it pointed at classic
  shapes).
- `wmExport.worldLayouts` now exports the island plus a list of regions, as an additive change. Rejected: dropping the
  export.
- The map reopens where it was after a run. In follow mode only the canvas is blocked for viewers.
- `rg` stays as a model word (regions, island, layers). Only view, test, classic and preview names were renamed.
  Rejected: renaming every `rg*` file (a large diff with no meaning gained).

**Part F**

- Own contract types (`m3Types`). Rejected: importing `rg*` types (they were being renamed).
- Camera matrices in pure TypeScript. Adaptive level steps. Rejected: fixed shares (they put one level too high).
- Grid tiles with frustum culling. Rejected: region chunks (they made seams).
- Borders are distance-field textures in the terrain shader.
- A custom `ShaderMaterial` with sun and hemisphere light. Rejected: patching Lambert/Standard.
- **No shadow maps in either tier.** The desktop shadow map needs its own depth pass and is left for later (§6).
- Sun from the south-west. Rejected: north-west (towers came out dark).
- Disc bands as real plates on the tower. Rejected: shader-only bands and per-disc instances.
- Low caps with a flat roof. Rejected: tall roofs.
- At island level, attackable towers stand at medium height.
- The 2D map stays mounted, paused and hidden under 3D. Rejected: swapping canvases (the fallback is instant this way,
  and 2D never covers 3D).
- On a lost context: one retry after 1 s, then simple. Rejected: falling back on the first loss.
- Follow: the 2D cut is converted to the 3D camera, and input is held.
- Playback in 3D is halo highlights plus a flight if the tower is off-screen. Rejected: 3D height playback.
- Figures only in 3D, only with the switch on and full motion.

**Part B**

- **Fresh** = until the card is due, with a floor of 1 day. Rejected: the literal "not due" (the first interval of 15 min
  would fade a tower within minutes).
- An attack samples the whole tower: 0.45 per group, capped at 0.9. Rejected: group-only evidence (12–20 questions could
  never conquer a big tower).
- Derived evidence: weight 0.9, depth 1, never upwards. Rejected: unbounded depth (unbounded recompute).
- Class votes never count, not even for the clock. Effort = Σ card time.
- **Core towers** are towers with ≥ max(2, 25 % of the others) dependants, at most max(1, min(8, n/10)), plus
  author-marked ones.
- A battle asks all announced questions. Rejected: stopping at 90 % (the size shown must hold).
- **Credits.** Old `~placed.<tower>` gives a credit at its `openAt` level, and stored run levels give credits (the highest
  per tower wins). A wrong answer after a credit voids it. Credits do not derive to prerequisites. Rejected: ignoring old
  progress (A6: nothing is lost).
- **Fading.** `isFading` = faded, OR time left < min(2 days, 0.25 · (validUntil − heldSince)). Rejected: "newest
  evidence older than a window" and a fixed window (just-won towers showed as fading).
- **Self-rating** is its own step on the first Atakuj. Rejected: inline in the panel (it would break the exactly-two-
  buttons rule).
- A late answer in an attack is recorded as 0, so the map equals the attack state.
- The share bar is an SVG with hatching plus words, so it is not colour alone. The clock is a native `<progress>`.
- The fortress of a region is the lowest region that holds all the towers it needs.
- The map reads the model by overriding `learnerInput.level` and `placed`. Rejected: patching places (heights went
  inconsistent).
- The rank sits on the badge's sub-line ("N · name"). Rejected: a new badge row (renderer changes in both modes).
- `regionLoose` = ≥ 5 towers and < 0.2 inside-prerequisites per tower. Rejected: a lower share threshold (too many false
  alarms). An earlier sibling is silent; a later one warns.
- The streak counts only counting answers (own-path and vote answers do not keep a streak).

**Part C**

- **Network kernel.**
  - MNA with ideal wires and sources as extra unknowns (union-find spanning forest).
  - Snap |x| ≤ 1e-10·max to 0. Rejected: 1e-12 (ammeter residues stayed).
  - Floating components get their own reference = 0. Rejected: NaN.
  - Open = bridges found by Tarjan.
  - Singular → all 0, never a throw.
  - Packets use Dijkstra. Rejected: Kirchhoff for packets.
- **Rule kernel.** One transition plus each transform once per step, first binding. Rejected: fire-all.
- **Dates** are proleptic Gregorian integers. Rejected: JS `Date` (years 0–99 map to 1900s).
- **Layout.**
  - DFS cycle break. Rejected: Eades.
  - Longest-path layering that never moves a node up when a previous layout exists.
  - Barycentric sweeps with an exact 1D isotonic solver. Rejected: Brandes–Köpf.
  - Tidy tree. Rejected: Reingold–Tilford.
- **All scene keys sit inside `world`.** Rejected: top-level keys (the animation editor saves an explicit key list).
  Connections are things of a link kind. Rejected: a separate edge list.
- Imperative SVG per thing. Dots are a CSS dash animation; reduced motion gives static arrows.
- Network states are shown by line style plus one pill. Rejected: a pill per branch.
- Ports are two circles (a finger target). The camera works through `viewBox`. A comparison shows two still drawings.
- `sceneTask` is a new key. Rejected: reusing `task` (it already means "solve").
- A ring order is cyclic: rotations count as right, reverse does not.
- Christmas dates use change transforms. Rejected: make (links to made elements were dropped).
- **The explanation** replays the solution. Side by side only when the learner's version is wrong or a different
  circuit. Stacked under 30 rem.
- Scene checks read the raw JSON (the reader drops bad connections). Texts are measured per step camera and on both
  compare sides.
- `net.open` and `net.floating` are not reported in connectable scenes, which are unfinished on purpose. The solution
  state is checked instead.
- Kits in the guide are expanded from the fixtures at build time. Rejected: pasted copies (they would drift).
- **Forms not built as scenes:**
  - 5 particles → the particle lab;
  - 3 map → ```` ```map ````;
  - 4 and 14 → shape drawings and plots;
  - 6 mechanisms and 12 inheritance → later.
- `"drawing": "@name"` is resolved when the card is built. In the import check, the document's own graphics come first,
  then the library's.

## 3. Part D checklist

| Item | Result | How it was verified |
| --- | --- | --- |
| New map is the only map | done | `WorldLandscape` renders only `MapView`; the switch and the classic route are deleted. Gate grep for "(test)" / "classic map" / "widok testowy" / `RegionsView` / `rg-view` over `frontend/src` and `frontend/scripts`. `app-wm-map-check` |
| Old model removed | done | Classic files, CSS and about 98 locale keys deleted (§5). tsc clean, vite build OK, map checks green except two failures that already existed before the run (§6) |
| No preview naming | done | Rename pass (§5) and the gate grep above. Also run over templates, documentation and `backend/Api/Library` for the guides |
| All links point to the new map | done in code | Every entry point (tower cards, episodes, lessons, class and live sessions, teacher view, invites, flights, tour, finish) reaches the world screen through `WorldLandscape` → `MapView` and its handle. The tour and the one-region start have a check. Live room, teacher view and invites were not clicked through in a browser |
| Worlds without mapHints | done | `app-wm-fixture-check` 13/13: the Chemia-shaped fixture (86 towers, 3 regions, 11 subregions, stories, labs, async data) gives sensible regions with and without `mapHints` |
| Real 3D map | done; desktop shadow map not built | `app-wm-3d-check` 88: perspective camera, heightfield, instanced towers with discs, fortress kit, figures, trees, draped ribbons. The meaning is unchanged (height = effort, discs = missing prerequisites, rings = level, faded = fading) |
| Labels and picking in 3D | done | Picking 236/236 (86 towers) and 262/262 (600) at 4 yaws × 3 tilts. Labels: 0 overlaps over 12 cameras; occluded labels dimmed |
| 3D performance | measured (no real phones) | Headless Edge, RTX 3070 (GPU tier): 86 towers phone tier 24–41 calls / 38–60k triangles / 16.7 ms; 600 phone 18–37 / 124–146k; 86 desktop 25–42 / 72–115k; 600 desktop 17–36 / 212–261k, p95 17.3 ms. SwiftShader (software, worst case): phone 86 ≈ 34 ms (p95 41), 600 62–65 ms. Firefox headless 41 calls / 110k / 3 ms. Idle = 0 frames. Budget is 150 calls / 300k triangles. **Real phones were not tested** |
| Reduced motion and simple mode | done | Reduced motion turns flights into cuts, growth and walls into final states, figures stand still (wm-3d check). The simple map draws from the same region input (wm-renderer 26, wm-graphics 48) |
| Never an empty stage | done | Guards exercised in SwiftShader: blank → notice + 2D; a throw in draw → 2D at once; lost once → retry; lost twice → notice; detached canvas; no WebGL; async remount → exactly one GL and one 2D canvas (also Firefox); empty stage at 2 s → redraw |
| Evidence engine | done | `app-world-model-check` (135): own path does not count but starts the clock; class votes never count; derived evidence has lower weight and never flows upwards; freshness and due dates; old credits |
| Incremental recompute | done | Same check, counted: one wrong answer touches its group, its tower and its regions; a right one adds only the direct prerequisites; `advance` touches only towers past `validUntil` (600-tower world) |
| Ranks and wobble | done | 24 / 25 / 59 / 60 / 89 / 90 % → 1 2 2 3 3 4 without a fortress; with a fortress 90 % open → 3, solved → 4; grace period |
| Attack | done | 12–20 questions in regions of 10, 86 and 600 towers; one per subregion first; timer × `time` with speed bonus; honest result. Harness: a 12-question attack raised a subregion from 25 % to 38 % in 3D and in 2D |
| Placement | done | The self-rating sets the start height (world-model and world-play checks); no separate test |
| Trenuj / Atakuj | done | In every region panel at every level and in the world panel (`app-world-play-check` 58) |
| Situations | done | `situationsOf` gives at most 3, all derived from the same model the map draws |
| Network kernel | done | `app-scene-kernel-check` 17: series, parallel, bridge (exact zero, sign flip at 290/310), floating node, short circuit, open; water and heat kits give the same structure of results |
| Rule kernel | done | Same check: a transform creates and removes elements; date + months across a year boundary |
| Layouts | done | `app-scene-layout-check` 18: ring, strip (straight, circular, nested), grid, levels, layers, tree, radial, flow; a small edit moves one neighbour, far nodes 0 |
| Visual language | done | `app-scene-check` 11: dots follow strength and sign; reduced motion gives arrows; inspector values; text ≥ 11 px at 330 px |
| Camera flight | done | The Christmas scene: every focus step lands on its node; no cut text at any step or camera (`app-scene-tasks-check`, layout per step) |
| Scene in the explanation | done | `app-scene-tasks-check` 19: the solution replays; the learner's version is shown side by side with differences marked; an alternative correct circuit is shown beside the author's |
| Tasks | done | Point, label, order (ring rotations), connect (goal and edges) and find the error, all graded by state; the alternative correct circuit is accepted |
| Docs and checks | done | `guide-visuals` §10, `page` and `knowledge-base` texts, `dobry-swiat` §1.8a, `weltkarte` §12. `app-scene-drawing-check` 86 and `app-scene-guide-check` 3; the five kits report 0 problems |
| Nothing broken | done (in checks) | Golden file: old drawings give identical results (30/30 drawings, 104 problems before and after). Checks still pass: drawing 93, drawing-layout 87, app-import 111, import-registry 9, wm-presentation 58, world-checks 15. Learner data is never rewritten (only `~rank.*`, `~self.*`, `~attack.*`, `~streak.*` are added) |

**Final run (after the rename pass):**

- tsc is clean.
- `node scripts/check.mjs wm regions world map`: 31 of 33 pass. The two failures already existed before the run (§6).
- Single checks:

  | Check | Result |
  | --- | --- |
  | app-wm-map-check, app-wm-layers-check | pass (layers 52) |
  | wm-graphics | 48 |
  | wm-3d | 88 |
  | world-model | 135 |
  | world-play | 58 |
  | wm-fixture | 13 |
  | scene | 11 |
  | scene-kernel | 17 |
  | scene-layout | 18 |
  | scene-drawing | 86 |
  | scene-tasks | 19 |
  | scene-guide | 3 |
  | drawing | 93 |
  | drawing-layout | 87 |
  | app-import | 111 / 0 |
  | import-registry | 9 / 0 |

- `npm run app:i18n`: hard-coded text left 1 (unchanged).
- `vite build` into the scratchpad: OK; `WebGLRenderer` appears only in the lazy `m3Gl-*.js`.
- Regenerated `ImportCheck.js`: 6.68 MB, no three.js in it.

## 4. New syntax

### World model settings (knowledge-base `settings`, all optional, checked on import as warnings)

| Key | Default | Meaning |
| --- | --- | --- |
| `ranks.thresholds` | `[25, 60, 90]` | rank thresholds in % of effort |
| `ranks.names` | the four built-in names in each language | `{ "<lang>": [four names] }` |
| `ranks.graceDays` | `7` | days a wobbling rank waits before it drops |
| `ranks.core` | computed | towers the author marks as core (added to the computed ones) |
| `helpers` | none | `[{ "name", "stories": [refs], "freedBy": ref }]`: a helper group, freed once by the story `freedBy` |
| `figures` | `{ "knights": true, "defenders": true }` | whether the 3D map shows knights and defenders |

```json
{ "settings": {
  "ranks": { "thresholds": [25, 60, 90], "names": { "pl": ["Rekrut", "Łącznik", "Żołnierz", "Dowódca"] },
             "graceDays": 7, "core": ["@kwasy"] },
  "helpers": [{ "name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1" }],
  "figures": { "knights": true, "defenders": false } } }
```

**Learner values written by the app** (new keys, nothing old rewritten):

- `~rank.<region>` and `.since`;
- `~self.<region>` (1/2/3);
- `~attack.<region>` with `.held`, `.of` and `.guess`;
- `~streak.day` and `~streak.n`.

### Scene format (inside a drawing's `world`; full table in [scene-module-format.md](../scene-module-format.md))

- **Kinds:** `ports`, `box`, `net`, `link { sort, pairs }`, `can.connect`.
- **Things:** `a`, `b`, `text`, `data`, and `x`, `y` as a pin.
- **World:**
  - `space`;
  - `kernel { type: "network" | "rules" }`;
  - `look { flow, color, width, number }`;
  - `callouts`, `cards`, `history`;
  - `steps [{ show, hide, highlight, focus, zoom, say, compare }]`;
  - `allow.connect`.
- **Drawing:** `at`.
- **Question:** `sceneTask { kind: point | error | label | order | connect, … , solved, explain: "@name" }`, and
  `drawing: "@name"`.

```json
{
  "size": [360, 260], "elements": [{ "type": "world" }],
  "vars": [{ "name": "U", "value": 6, "min": 0, "max": 12, "step": 0.5, "unit": "V" }],
  "controls": [{ "type": "slider", "var": "U" }],
  "world": {
    "kinds": [
      { "name": "bateria", "box": [80, 30], "can": { "connect": true },
        "ports": [{ "name": "minus", "x": -40, "y": 0, "sort": "pole" }, { "name": "plus", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "source", "value": "U", "a": "minus", "b": "plus" } },
      { "name": "lampa", "box": [80, 30], "can": { "connect": true }, "props": [{ "name": "R", "value": 4 }],
        "ports": [{ "name": "a", "x": -40, "y": 0, "sort": "pole" }, { "name": "b", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "lamp", "value": "R" } },
      { "name": "przewod", "link": { "sort": "wire", "pairs": [["pole", "pole"]] }, "can": { "connect": true, "remove": true } }
    ],
    "things": [
      { "id": "bat", "kind": "bateria", "x": 90, "y": 60 },
      { "id": "lamp", "kind": "lampa", "x": 270, "y": 200 },
      { "id": "w1", "kind": "przewod", "a": "bat.plus", "b": "lamp.a" }
    ],
    "kernel": { "type": "network", "units": { "through": "A", "across": "V" } },
    "look": { "flow": { "value": "through" }, "number": { "value": "abs(through)", "unit": "A", "on": ["lampa"] } },
    "steps": [{ "say": "Zamknij obwód." }, { "focus": "lamp", "zoom": 2, "highlight": ["lamp"], "say": "Płynie prąd." }]
  },
  "rules": [{ "when": "lamp.through > 0.1", "goal": true, "say": "Świeci." }]
}
```

A question task on such a scene:

```json
{ "form": "interactive", "group": "amperomierz-r2", "prompt": "Wstaw amperomierz tak, aby mierzył prąd płynący przez R2.",
  "drawing": "@obwod-r2",
  "sceneTask": { "kind": "connect",
    "goal": "abs(abs(a1.reading) - abs(r2.through)) < 0.0001 && abs(r2.through) > 0.05",
    "solved": { "remove": ["w4"], "connect": [{ "kind": "przewod", "a": "r2.b", "b": "a1.a" }, { "kind": "przewod", "a": "a1.b", "b": "bat.minus" }] } } }
```

## 5. What was removed with the old model

- **Files:** `WorldTour.tsx`, `modes/tourMode.tsx`, `WorldTags.tsx`, `wmParts.ts`, `wmStore.ts`, `wmGeometry.worker.ts`,
  `wmGeometryClient.ts`, `scripts/wm-click-paths.mjs`, and the old WebGL path `gl/wmGl.ts`. `wmRenderer` keeps only
  `HeightAnimator` and `PickedPillars`.
- **Classic code inside kept files:**
  - classic branches in modes, `mapMode`, `mapCore`, `ClassSelect`, `MapMenu`, `WorldPaths`, `WorldPanels`;
  - the classic-only props and branches of `WorldPillars` (signs, `onLead`, squeeze, hover-only props, GL path);
  - classic CSS, and about 98 orphaned `cogitaWorld` locale keys.
- **The view switch** "Widok: klasyczny / regiony (test)" and its locale keys; the unused `GraphicsNotice` and its
  `cogitaWorld.graphics.notice.*` texts (the 3D fallbacks use `cogitaMap3d.notice.*`).
- **Renames** (old → new):

  | Old | New |
  | --- | --- |
  | `RegionsView` / `RegionsViewProps` | `MapView` / `MapViewProps` |
  | `useRegionsData` / `RegionsData` / `regionsDataOf` | `useMapData` / `MapData` / `mapDataOf` |
  | `.rg-view`, `data-rg-view*` | `.rg-map`, `data-rg-map*` |
  | the debug toggle | `mapCheck` ("Sprawdzenie mapy (dla autorów)") |
  | import warnings "Widok mapy: …" / "Kartenansicht: …" / "Map view: …" | "Mapa: …" / "Karte: …" / "Map: …" |
  | `app-wm-regions-view-check` | `app-wm-map-check` |
  | `app-wm-regions-layers-check` | `app-wm-layers-check` |
  | `documentation/world-map/regions-*` docs | `map-*` |
  | `s19MapHints` and `weltkarte-AI` texts about the "test view" / "classic map" | rewritten as the one map |

- **The 80 % rule** "prerequisites must stay inside the region" is replaced by `regionLoose` (2026-12-19: `regionLater` and `regionCycle`
  were removed again — see Round 2, Follow-up 2).

## 6. Not finished

- **Fortress defenders** are not driven by the engine. The engine computes seals and traps, but the fortress UI does not
  yet send defenders from towers, and traps are not wired into the map. The chronicle and signposts-as-quests are not
  built (all "should" items).
- **No Bitwa button on a tower.** A battle starts from the attack result.
- **Un-conquering with `levels: 0`.** In a world without conquest levels, the model cannot un-conquer a tower.
- **Not proven:** the old rule "a credit holds only while its prerequisites are passable".
- **3D:**
  - no desktop shadow map;
  - no keyboard camera;
  - the 3D share bar has no numbers;
  - a focused region at level 2 has no badge;
  - building names are not shown;
  - fortress animations were not re-viewed after the model pass;
  - the Start building has no way ribbon;
  - two-finger gestures were tested only through CDP, not by hand.
- **Real phones were not tested.** All numbers are from headless Edge/Firefox on an RTX 3070 and from SwiftShader.
- **Scenes:**
  - real pointer drag for order and connect was not driven in a browser (grading and state are checked);
  - no keyboard connect;
  - ring arcs and section shapes of strips are not drawn (the positions are computed);
  - questions built outside the library (FlowPlayer) and the picture check of non-interactive forms do not resolve
    `"@name"`;
  - meter and bridge wires are drawn diagonally.
- **Later, as the spec says:** progress transfer between worlds, leaderboards, particle scenes in questions, mechanisms,
  inheritance.
- **Checks that failed before this run and still fail:**
  - `app-good-world` I1 (guide-world-map in 3 parts);
  - `app-wm-guide` (MCP text);
  - `app:style` font-size count 13 vs limit 12 (same count at the base commit 91172b109).
- **Not deployed.** The API is not deployed. The regenerated `ImportFormats.json`, `ImportCheck.js`, the guides and the
  MCP drawing check reach AI authors only after an API deploy. There is no migration.

## 7. Where to look first, and what to check

1. **Open any world** (`#/…/learn/<base>/swiat`). The 3D island shows at once, with no view switch. With `?wmdebug=1` a
   readout shows the mode, the renderer and the fallback reason.
2. **Menu ☰ → graphics.** Switch full / simple / auto. Simple must show the same regions, badges and heights from above.
   Turn reduced motion on: flights become cuts.
3. **Tap a region.** The panel shows the share bar (nieodkryte / odkryte / opanowane), the rank on the badge, and exactly
   two buttons, **Trenuj** and **Atakuj**. The first Atakuj asks for the self-rating, then the prediction, then 12–20
   timed questions, then the honest result. The towers on the map change at once.
4. **Situations bar** above the map: at most three entries (defence, wobble, ready, story).
5. **Phone width (360 px), light and dark:** labels never overlap, and taps hit the right tower after turning the map
   (right mouse or two fingers).
6. **Scenes:** import one of `frontend/scripts/fixtures/scenes/*.json` into a test base. Try the circuit task (any correct
   ammeter placement counts) and the Calvin ring order, and read the explanation after a wrong answer (two versions side
   by side).
7. **Authors:** the map menu's "Sprawdzenie mapy (dla autorów)" toggle shows region checks. Import a settings block with
   `ranks` / `helpers` / `figures` and see the warnings for typos.

Code entry points:

- `frontend/src/app/cogita/worldmap/regions/MapView.tsx`
- `worldmap/map3d/MapStage.tsx` (3D and fallbacks), `worldmap/map3d/Map3D.tsx`
- `worldmap/model/world.ts` (the engine), `worldmap/play/` (the UI)
- `frontend/src/app/pages/motion/scene/` (kernels, layout, model)
- `frontend/src/app/cogita/sceneTask.ts`

## Round 2 (2026-12-18/19): play controls in full screen, organic placement, relief, sharpness

Spec "Cogita world map, 3D round 2", plus two requests during the run: more freedom in zoom and tilt (with a checked
rotation centre and direction), and the follow-up "paths, region colours, region switch, no arrows". Committed on `main`
from 91210423d to 9fc63d876. Nothing pushed, API not deployed.

### What was built

| Part | Commit | What |
|---|---|---|
| Before set | 91210423d | 24 screenshots and budget numbers at fixed cameras ([round2.md](../world-map/round2/round2.md), [cameras.md](../world-map/round2/cameras.md)) |
| 1 Play controls | 914c756ec, a7c5532dc | Every control is an overlay inside the stage in every mode: a bottom sheet (peek / half / open, drag and keys) when the stage is narrower than 820 px, a right-edge card on desktop, a top bar with crumbs and a situations chip. The fit is padding-aware (`m3Inset.fitCamIn`, `wmCamera.fitViewIn`). Attack and Trenuj run inside the full screen. Switching modes keeps state (same element, no remount). "screen" falls back to "page" without the Fullscreen API. The 2D map holds the point under the cursor or fingers for wheel, Ctrl-drag and pinch. |
| 2 Placement | e949ec91e | `rgPlace.placeTowers`: blue-noise sites, sequential assignment, settle, then a de-row pass. Prerequisites sit 4.4–5 R apart. Island hash `rg-island-4`, scale 2.5 → 4. |
| 3 Relief + camera | 9eb9af3b1, 9b3155048 | `m3Relief`: a normalised hill kernel (0.7 × spacing) with seeded shape noise, the massif, pads blended into terraces, a smooth coast. Ribbons drape on the GPU height field. Camera: tilt 12°–88°, distance from 22 to 2.4 × the island fit, the target may go past the coast. Orbit and wheel pivot on the ground point under the cursor or the finger midpoint (`m3Gesture`). One direction rule: drag down looks more from above, a mouse drag right moves the near side right, and the twist follows the fingers. |
| 4 Sharpness | 9b3155048 | MSAA on both tiers. A lower DPR while moving (phone ≤ 1.25, desktop ≤ 1.5); one sharp frame at device DPR 180 ms after rest. Contours and borders use fwidth (constant width on screen). A finer region raster and terrain patch near a resting camera. Mipmaps and anisotropy 8, tower LOD by projected size, rim darkening. Tier and reason in `?wmdebug=1`. |
| 5 Caps and stubs | 45c166680 | The crown is a smooth low cap in the body's deeper tone, with the ring on its shoulder and no merlons. Flat stubs are small stumps. Contrast: lit ≥ 1.6:1, shaded ≥ 1.25:1, ring ≥ 2:1 in dark, light and daylight. |
| Follow-up | 9fc63d876 | See "Follow-up" below. |

Agents and models: shots Sonnet; Part 1 and its follow-up Sonnet; Part 2 Opus; Parts 3 and 4 and the camera request
Opus (one agent); Part 5 Sonnet; the lead and the follow-up Opus.

### Follow-up (9fc63d876)

- **Paths were never drawn.** The ribbon strips (Start's roads, lanes, routes, a chosen tower's whole foundation and its
  way) were back-face culled. A strip's winding follows the direction it was drawn in, so they never reached the screen.
  This was already true before round 2 (the before shots show no way to the chosen tower). The strips are now
  double-sided and drape on the ground.
- **Path visibility.** While nothing is chosen, every path is see-through (strength 0.25, about half alpha). Once a tower,
  route or flow is chosen, the others step back (0.04). The chosen tower's whole foundation, across the whole world, is
  drawn strong. The way to it lies on top. Its towers stand at least medium height wherever they are.
- **Region colours.** Each sub-region (at every depth) takes its own colour: siblings spread around the parent's hue in
  OKLCh and alternate a little in lightness. Inside the focused region the tints are stronger, and still grow with
  conquest. Tints blend over the four nearest raster texels, so there are no stairs along the edges. Inside the focus,
  sub-borders always show and are a little wider.
- **Region switch.** A newly focused region is "projected": a light scan sweeps out from its centre over its reach
  (1100 ms). Behind the scan its parts show in their own colours with their borders; ahead of it the ground stays quiet.
  With reduced motion, the first input or the same focus, nothing animates.
- **Removed.** The connector arrows between regions are gone; the island still computes them, the map no longer shows
  them, and the legend row is gone. The outline strip around the focus is also gone: the terrain's own border lines mark
  it, and the strip broke into pieces on the terraces.

### Follow-up 2 (2026-12-19)

- **Reveal from the click.** The scan starts at the ground point that was clicked (when it lies in the region's box and
  the click is under 3 s old; otherwise the box middle) and reaches the farthest corner. The colours ahead of the scan
  quieten gradually over the first third of the reveal, never at once.
- **No region order.** The map checks `regionLater` and `regionCycle` are removed, with their texts. Regions in
  `mapHints` are thematic groups (for example areas of chemistry); prerequisites cross them in both directions, so
  neither a region order nor acyclicity is something an author has to satisfy. The order of the `regions` list stays
  only a tie-break hint for the layout (`orderGroups` in `rgBuild.ts` orders siblings by their prerequisite weights).
  `app-wm-map-check` lays out a world whose two hint regions need each other both ways, in both list orders: every tower
  once, land contiguous, the same members, no check reported. `regionLoose`, `regionEmpty`, `towerTwice` and the rest
  are unchanged; `VIEW_CHECKS` holds 10 codes.
- **Unnamed regions (pl).** An automatic region name is its central tower alone, without "Wokół:".

### Decision log (chosen — rejected)

- **Placement:** sites plus assignment — pure force layout (630 ms, chaotic). No pull towards higher ground: it is
  self-referential, because the relief comes from the towers. `previous` placement is not used: there is no stored
  layout, and the rule is "same hash, same picture".
- **Relief:** a normalised kernel plus noise — per-tower domes (an egg-crate look). A blurred land field for the coast —
  disc unions (a scalloped coast).
- **Sharpness:** MSAA on both tiers — FXAA (soft text and lines). DPR split moving/resting — a fixed lower DPR.
- **Caps:** the crown is deeper than the body — a lighter crown (a pale lid on dark). Ring target 2:1 — 3:1 (not reachable
  on dark). Stub as a stump — a ring in the ground.
- **Paths:** double-sided strips — fixing the winding per strip (the side vector flips with direction, so there would
  always be a case left). Kept as draped geometry — paths baked into the terrain texture (blurry close up, and a second
  raster to maintain).
- **Region colours:** hue spread per sibling in OKLCh — distinct categorical colours per leaf (they would lose the family
  of the top region). Computed in the 3D input only (`m3FromRegions`) — in `rgView` (the 2D map keeps its colours).
- **Region switch:** a scan reveal in the terrain shader — a camera-only effect (the user felt it as "not zoomed enough").

### Measurements

Budget ~150 draw calls and 300k triangles. Real GPU, frames vsync-bound at 16.7 ms, 0 idle frames everywhere. The full
tables are in [perf-before.md](../world-map/round2/perf-before.md) and [perf-after.md](../world-map/round2/perf-after.md).

| tier / towers / camera | calls before → after | triangles before → after | ms moving / sharp |
|---|---|---|---|
| phone 86 region | 40 → 38 | 60,938 → 87,868 | 0.5 / 3.0 |
| phone 600 region | 38 → 38 | 157,656 → 147,512 | 1.7 / 3.9 |
| desktop 86 region | 30 → 31 | 92,120 → 157,180 | 0.5 / 3.6 |
| desktop 600 region | 35 → 38 | 295,687 → 275,575 | 1.5 / 2.1 |
| desktop 600 tower | 23 → 26 | 213,469 → 203,357 | 1.2 / 1.2 |

Placement:

- The minimum gap between prerequisite pairs is 128.9 (target 130); other pairs are ≥ 140.
- The row-histogram share fell from 0.93 to 0.20 (86 towers) and from 0.97 to 0.18 (600).
- Collinear runs fell to 0.
- Placement takes 5.4 ms (86) and 64.7 ms (600).

Relief:

- Spearman correlation of effort and height: 0.91 (86), 0.69 (600).

Silhouette edge (10–90 % rise):

- Before: 0.8 px (aliased). After: 1.47–1.6 px.

The follow-up adds no draw call: the strips were always in one buffer, they were only culled.

### Checklist (§6)

| Item | Status | How it was checked |
|---|---|---|
| Play controls in full screen | done | `app-wm-overlay-check` (767): every control in the viewport and hit-testable at 5 sizes × 3 modes, attack and Trenuj finish inside, the focused tower is never covered by the card or the half sheet |
| Organic placement | done | `app-wm-spacing-check` (33): row metric, towers inside territories, hash `rg-island-4`; stable on growth only as far as `rgBuild` territories allow |
| Spacing | done | minimum gap as above, clearings visible in the after shots, picking and label checks pass |
| Relief | done | `app-wm-3d-check` relief section, region-level and low-tilt shots; roads drape on the ground |
| Sharpness | done | MSAA per tier, sharp frame at device DPR, fwidth contours and SDF borders, measured edge rise |
| Caps and stubs | done | `app-wm-3d-check` §11 contrast in six palettes |
| Budget | done | perf tables before and after, both tiers, 86 and 600 towers |
| Screenshots | done | [round2.md](../world-map/round2/round2.md); the "after" set was retaken after the follow-up |

### Not finished

- In the sheet's "open" state the focused tower can be covered (peek and half are checked). Popovers are not fully
  overlap-checked.
- Close up, the 600-tower world shows faint pad rings. The coastal bank is a single layer. The pale light palette is weak.
  A faint seam is visible at the edge of the fine window.
- Spearman 0.69 on 600 towers. `previous` placement is unused.
- The crown pops in at the stub threshold. Ring contrast is computed, not measured on screen.
- Tested on real phones: no. Firefox: headless only, and only partly. The screenshot and perf harness lives in the
  session scratchpad, not in the repository.
- The legend's `connector` locale keys are now unused (kept).
- Pre-existing failures, unchanged: `app-wm-guide` (MCP text), `app-good-world` I1, `app:style` font-size count.

### Where to look

1. Open a world and tap a tower. The gold way and every prerequisite link, across the whole island, lie on the ground,
   and the rest of the paths fade.
2. Tap a top region. The scan runs from its centre and its parts appear in their own colours.
3. Switch to full screen on a phone width. The sheet, the crumbs and Atakuj/Trenuj all stay inside.
4. Low tilt (drag down/up), wheel over a hill: the zoom holds the point under the cursor.
5. Code: `map3d/m3FromRegions.ts` (colours, paths), `map3d/gl/m3Ground.ts` + `m3Shaders.ts` (strips, tints, reveal),
   `map3d/m3Anim.ts` (reveal), `regions/rgPlace.ts`, `map3d/m3Relief.ts`, `map3d/m3Gesture.ts`, `regions/MapSheet.tsx`.

## Round 4 (2026-12-19): the map as territory

### Built

- **Fields** (`regions/rgFields.ts`, cached in the island under hash `rg-island-5`). Every tower owns a field: a power diagram
  of the seats, weighted by the tower's number of questions, evaluated at a lightly warped point, with a pad disc round each
  seat. Fields are clipped to the land the 3D coast draws (the same warp and seed as `m3Model.softOf`), and lakes are filled.
  A region's territory is the union of its fields.
- **One planar arc graph.** Marching squares with bisected crossings give the arcs. Each arc exists once and knows its left
  and right field and its kind: coast, start, region (by depth) or field. Fills (`ringsOf`) are walked from the same arcs.
  The island's `areas.rings` and `edges` come from them; `placeRings` keeps the hex rings that the placement uses.
- **Height from prerequisites**: elevation = ½ · longest chain + ½ · transitive prerequisites, with cycles cut. A region's
  height is the mean of its fields. The relief is static (`reliefFromFields`). Effort survives as the lens
  `map3DInputOf({ reliefBy: 'effort' })`, which has no UI toggle yet.
- **Ownership on the ground** (`m3FromRegions.ownOf`, `m3Terrain.ownRaster`, the terrain shader):
  - held: the full region tint;
  - contested: amber with a slow pulse;
  - lost: dimmed, with an amber outline;
  - not won yet: the region's hue, desaturated, under a light veil;
  - a plot round the seat grows with √(share of mastered questions);
  - the frontier is drawn in the knowledge colour at every zoom.
  The states come from the world model in `MapView`. They fade through the same palette path as the tints (700 ms,
  `M3Anim.setOwn`). The ownership texture is rebuilt only when the set of mine fields changes.
- **Taps**: a field stands for its tower. Towers and lines (lanes, routes, path signs) can be picked only inside a focused
  deepest region. Above that level, a tap drills into the child region (owner, 2026-12-19). The legend has eight new rows
  in en/de/pl.
- **Owner fixes during the round**:
  - not-won fields keep their region's colour (they were white);
  - at grazing tilt, lines fade out instead of flooding the ground in cyan (the ownership texture has no mipmaps, and line
    alpha falls once a pixel spans the stamped reach);
  - tower picking is now leaf-only (`M3Tower.pick` follows `pickTowers`).

### Decisions

- **Power diagram on a warped grid, not Voronoi polygons smoothed afterwards.** The rejected alternative (exact Voronoi plus
  Chaikin smoothing per region) gives straight edges and 120° corners, and smoothing each ring separately makes neighbours'
  lines drift apart. One labelled grid traced once gives shared arcs by construction.
- **The coast stays the terrain's.** The fields overreach it and are clipped visually, because lines are drawn on land only.
- **The coast seed ignores question counts** (`Island.shape`, which equals the round-3 hash). A new question reshapes fields
  but never the coastline, and the coast metrics stay exactly as in round 3 (longest straight run 1.63 / 1.67 spacings).
- **"Conquer" is the existing RegionPlay „Atakuj”.** No new backend.

### Measurements

Field build time, measured alone (under the parallel suite, about 2× slower):

| World | Towers | Fields build |
| --- | --- | --- |
| Chemia-like | 86 | 52–85 ms |
| Gospels-like | 117 | 48–83 ms |
| Generated | 600 | 218–296 ms |

- Field raster, built once per layout: 141 ms for 86 towers, 242 ms for 600.
- Ownership texture, built per ownership change: 18–27 ms for 86 towers, 64 ms for 600.
- Fields cover 99.2 % (86) and 99.7 % (600) of the land the terrain draws.
- Relief against elevation: Spearman 0.96 (86) and 0.93 (600).

### Checks

`app-wm-3d-check` (213) replaces round 8's "relief = effort" Spearman ≥ 0.9 with these:

- relief = prerequisites (ρ ≥ 0.8), and the ground rarely falls along a prerequisite;
- per world (86, 600, Chemia-like, Gospels-like):
  - one ring per field, with the seat inside;
  - more questions give a larger field;
  - every arc once, and arcs = touching pairs + coast;
  - fills and lines share their vertices;
  - no field lower than its prerequisites;
  - a region's height is the mean of its fields;
- the same arcs on a rebuild;
- build times;
- land coverage;
- buildings inside their region;
- ownership fixtures (all new, half, contested, lost, all lost), each with closed frontiers;
- ownership states coming from the view;
- the texture is built only on a change of what is mine;
- no tower or line can be picked above a deepest region;
- the legend in three languages.

The other suites:

- `app-wm-map-check` (198): the "additive" fingerprint drops the border-edge count. Places, anchors, names and roads were
  re-taken on the round-3 HEAD and are identical.
- `app-wm-spacing-check` (33): uses `placeRings`; the hash check reads `rg-island-5`.
- `app-wm-layers-check` (59).

### Screenshots

[world-map/round4/](../world-map/round4) holds the synthetic Chemia-like and Gospels-like worlds, before (the round-3 HEAD)
and after, at four zooms: `-1-far`, `-2-group`, `-3-region` and `-4-field`. The after set also has `-5-tilt18` (low tilt,
no flooding).

### Not finished

- The 2D map (simplified graphics) draws neither field arcs nor ownership. Its region fills use the new rings.
- There is no UI toggle for the effort lens.
- Keyboard tower stepping does not exist, so there was nothing to restrict.
- Out-of-focus regions stay quiet, as in round 2. Not-won fields are pale but keep their hue.
- Far away at grazing angles, lines fade out by design.

## Round 3 part B (2026-12-19): hubs, the station look, labels, outline, constant heights

### What was built
- **Hubs in every world with regions.** Every region and sub-region gets a hub, plus the world hub (Start). The assignment is deterministic; `rgHints.hubsWanted` was removed and `rgIsland` makes the hub plan whenever the map has nodes. A hub is drawn as a plaza with rings, a progress ring, and a core that brightens as the region is won.
  - Satellites stand in fixed slots: lab, story, path, lesson, intro.
  - Spokes to the region's towers appear only while the hub is focused.
  - A hub is pickable at its own level; tapping it opens the RegionPanel.
  - A story that crosses regions routes hub to hub.
  - A pinned building that does not fit gets a relaxed second try inside its own leaf.
- **Hub shape per rank** (`regions/hubShape.ts`, `HubLegend.tsx`): the rank is counted from the bottom, with leaf = 0.
  - Ranks 0–5 are triangle … octagon; ranks 6–9 are a circle with 5–8 rings; the world hub is an 8-point star.
  - The same shapes are used in 2D (`drawHubs`) and 3D (hub tiers).
  - A legend shows the shapes with t() texts.
- **Station look** (`mapHints.look === "station"`):
  - Dark ground with a hex lattice, contours and low relief.
  - No trees, figures, fortresses or campfires.
  - Hex glass towers whose light shows their state; thin octilinear traces; a gold diamond for the learner.
  - Orbs for helpers and red hex sentinels for defenders.
  - A light variant (inverted lightness).
  - Region tints of at most 14 %.
  - An attack shield of N segments, wired from `AttackRun`/`RegionPlay` `onAnswer` through `MapView.shieldLog` to `MapStage shields`: a right answer breaks a segment with cyan shards, a wrong one flickers red, and the ring turns solid when the tower is won.
- **One label, next to the pointer** (`regions/rgTip.ts`):
  - All canvas and 3D placed names were removed; the only label is `.rg-hint`.
  - It sits at the pointer + 14 px, flipped inside the viewport; on touch it sits 18 px above the finger.
  - It moves by transform (no reflow) and fades in over 150 ms.
  - A target switches only after 80 ms (`TipSwitch`); a tap forces the switch.
  - First tap = label, second tap = select.
- **Hover outline** (`regions/rgOutline.ts`): the border is built from the round-4 arcs with exactly one side inside the hovered unit.
  - The unit is the region, the hub's region, or the tower's field.
  - It is drawn once (2D `drawOutline`; 3D one ribbon set, rank 30, 1.2 width + casing) and fades in and out over 120 ms.
  - It uses the same switch as the tooltip.
- **Constant heights:** one relief amplitude per world; every tower is at FULL height at every focus level; pads come from the island (`padsAt`), not from the focus.
- **Budget:** off-screen tower instances are culled with viewProj, and the tower LOD thresholds moved from 5/22 px to 9/26 px. Kits sit in named groups (blobs, towers, …, station).

### Decisions (rejected alternative)
- **Pointer tooltip** instead of placed labels with fade (built first, then dropped by the owner's rule "exactly one label"). Its fade helpers were removed from rgDraw.
- **Hubs in every world, deterministic** instead of hubs only on request (part A). The fingerprints changed for that reason: the pinned values in `app-wm-map-check`, and `app-wm-station-base.json` was re-taken. Changed expectations:
  - Anchors stand on hub slots.
  - Route points may be hubs.
  - ep1 is a gate on `~start`.
  - Level 0 shows only hub satellites.
  - Free labs at level 2 are low buildings.
- **Constant heights and static pads** instead of per-level amplitude, massif and tower heights. Full towers everywhere pushed the 600-tower budget to 422k triangles; this was fixed with frustum culling plus the LOD change, instead of lowering the far towers again.
- **Hub shape keyed to the rank from the bottom** instead of fixed shapes per named level from the top: a leaf hub looks the same in every world. Rejected as well: wider polygons, and more than 9 ranks of rings. The plaza scales only inside today's plaza (sizeK ≤ 1), so clearings are unchanged.
- **Outline from the arc graph** instead of a stencil or a blurred region mask: there is no double line where two cells of one unit meet.

### Measurements (Node fake renderer; frame times from the harness `wmdebug`, Edge swiftshader, 1280×800)

| World | Triangles | Frame |
|---|---|---|
| s600, desktop | island 219k, top 259k, leaf 210k, tower 211k (< 300k) | |
| s600, phone | 122–163k | |
| Station s600 | ~117–130k desktop, ~62–71k phone | |
| Chemia, far | before 135k / after 133k | 1.2 / 2.0 ms moving |
| Chemia, group | before 134k / after 136k | |
| Chemia, region | before 149k / after 146k | |
| Station, far | 116k | 1.5 ms moving |
| Station, region | 127k | |

- Draw calls in Chemia went from 43 to 50 (hubs and outline).

### Checks
- tsc: clean.
- Passing:

| Check | Result |
|---|---|
| `app-wm-station-check` | 79/79 |
| `app-wm-tip-check` (new) | 17/17 |
| `app-wm-hubshape-check` (new) | 25/25 |
| `app-wm-map-check` | 200/200 |
| `app-wm-layers-check` | passes |

- `app-wm-station-check` covers no station meshes in normal worlds, pinned fingerprints, hubs per level, slot order, pickable hubs, no tree/figure meshes in station, light states, octilinear traces, the light variant, the budget with hubs, shields, and hub→hub routes.
- `app-wm-3d-check`: 215/215. It includes the new check that heights are the same for focus island/group/leaf: worst Δ 0.
- `app-wm-spacing-check`: 33/33 (600-tower placement median ~75 ms, was 110–126 ms).
- `npm run app:i18n`: hard-coded text left 1.
- `check.mjs --no-types wm regions world map`: 36/38; only `app-wm-guide` and `app-good-world` fail (pre-existing).

### Screenshots (`documentation/world-map/round3/station/`, synthetic harness only)
- `before-/after-chemia-{far,group,region-hub}.png`
- `station-far.png`, `station-region-hub.png`, `station-light.png`, `station-attack.png`
- `hover-label.png`: one tooltip, key `region:h:2`, at 552,375 for the pointer at 538,361, with the region outline lit.
- `gospels-hubs-{far,group}-{2d,3d}.png`: a world without hub hints. Far shows 5 hubs; inside h:0 it shows 6 (its 4 parts, itself, and Start).

### Fixes after the first hand-back (same day)
- **Determinism.** `app-wm-spacing-check` rebuilt the placement without the hub clearings that the island passes, so it compared two different inputs; nothing in the placement depended on order. The check now passes the island's clearings, in both orders.
- **Stability.** A site rejected inside a clearing while the blue noise was drawn freed room for its neighbours, so a hub that moved changed the sites all around it. Clearings now remove sites only after the blue noise is drawn.
  - With and without clearings the far moves are now 30/86 and 25/86 (before: 35/86). The limit is 21 hex slots + 9 = 30, kept as it was.
  - The row fixer misses neighbours up to 2.2 site spacings away (was 1.7), and one more row pass runs after the final rounds. If both side moves of the third tower are blocked, the fourth tower moves instead.
- **Time.** Clearings sit in a point grid, so a point checks only the clearings near it (600 towers: ~75 ms, limit 100 ms kept).
- **Pads (`m3Terrain.terrainOf`).** Two pads whose flat discs overlapped while their footprints were apart kept a few percent of each other's height, a step of up to 4.6 units on slopes. Two changes fix it:
  - Footprints closer than 3 grid steps (was 2.1) share one terrace.
  - Within its footprint plus 1–1.5 steps a pad alone decides the height.
  - Worst step is now < 0.05, and the fine patch is flat too. The threshold is unchanged.
- **Keyboard.** Keyboard focus on the map (2D canvas; the 3D canvas is now `tabIndex=0`) shows the one tooltip for the chosen tower, else the focused region's hub, else Start. Leaving the map or using the pointer hides it.
  - Checked in the harness: one `.rg-hint` with key `start:` in both 2D and 3D, and none after blur.
- **Hints.** `AttackRun` reports `onAnswer(tower, right, hinted)` from the answer's `hints`, and `MapView` logs a `hint` event before the result, so the shield flickers amber.
- **Fingerprints re-taken** for these placement and terrain changes: `app-wm-map-check` (pinned values) and `app-wm-station-base.json`.

### Not finished
- Keyboard focus shows the tooltip but does not step from tower to tower; arrows still pan the map.

## Feedback 2026-12-19 (evening)

Owner feedback (points 1–10b) plus four later corrections (family colours, exact water, subdued rest, revised colour scheme, relief
from prerequisites). Decisions with numbers and rejected alternatives: `documentation/world-map/map-decisions.md`, last section.

### What changed
- **1 Regions** carry their family colour (top region's hue, sub-regions nudged ≤ 6° / 0.016 L, halved per level; `colourOf` in
  m3FromRegions). Overview at rest chroma × 0.68; hover lifts back to full (+5 % light, 120 ms) with the outline. A chosen region keeps
  its colour (between rest and hover), its sub-regions are not spread — hover reveals the one under the pointer. Everything outside the
  choice is plain terrain (land colour, world-space value noise 150/45/11 units, ± 5 % luminance, no tiling); the station keeps its
  hex lattice. Changes fade 700 ms.
- **2/7 Relief = staircase of prerequisites** (m3Relief): STEP_K 0.12 × spacing per prerequisite depth + 0.35 step × share of all
  prerequisites below, √-compressed beyond depth 8; depth 0 and Start lie just above the water. Static — progress never changes it.
  Measured (synthetic 86): step 19.5, mean by depth 27 → 239, monotone; 600 towers: step 18.4, max 392. Triangle budget, clamp, tilt
  and cliff checks unchanged and passing.
- **3 Towers** low and equal (LOW_H 4) at island and region levels; work heights only in the focused leaf.
- **4 Hubs** always shown, emphasis 0/1/2 (rgView, hub.ts).
- **5** At a leaf every tower is pickable; a click on another region's tower switches region and tower in one step.
- **6** Hub clearings are discs per region (grid step added, deeper first) — always inside their own region.
- **8 Tour once per world per device.** Cause: a full localStorage threw on `setItem`, the error was swallowed and nothing was kept, so
  the tour came every time. Now `regions/tourSeen.ts` keeps the mark in memory, localStorage and a 5-year cookie.
- **9 Water** = one level up, never picks. 3D: the ray is cut with the rendered terrain; below the sea plane → water (no tooltip, no
  outline; click goes up). No tolerance across the coast. 2D: `groundMeaning` returns `up` for the sea.
- **10 Ownership (look F)**: roles `mine` #FF6A2B (frontier line with a dark casing, band, light wash) and `losing` #D42A4A (red
  blinking; reduced motion: red hatch); lost = dim with a red outline; Start always mine. Legend rows in en/de/pl.
- **10b** The losing tooltip names time left and what to do ("upada dziś · Powtórz 1 pytanie, aby ją utrzymać"; regions: count,
  nearest, questions to repeat) — `loseItems`/`loseText` in rgTip.ts, keys `cogitaRegions.hint.lose.*`.

### Ownership study (documentation/world-map/round5/ownership-study/)
Looks A–E (cyan knowledge colour as wash / darker rest / hatch / glow / sheen) against F (one player colour). `metrics.md`: neighbour
ΔE, mine vs not-mine, band vs ground, band ΔL in greyscale, protan/deutan, a sweep of F (hue 35–50°, wash 0.12–0.2, glow 0.55–0.85);
`contact-sheet.png`. F chosen (owner). Its weakness — band ΔL ≈ 0 and deutan player vs amber 0.069 — is why the band has a dark casing
and amber is kept for hints only. The metrics were taken before the family colours; the ownership numbers are unaffected.

### Checks
- New `scripts/app-wm-feedback-check.mjs` (46): tower heights, picking across regions, terrain identical new vs all, hub clearings,
  sea points and coast rays (4 px offshore = water, inland = land, near/far, tilted), staircase, frontier round Start, family ΔE,
  chosen-region rules, hover lift, band salience, losing tooltip, tour store with a throwing storage.
- tsc clean; 3d 215/215; map 200; layers 58; spacing 33; station 79; tip 17; hubshape 25; overlay 767 (one earlier run had a timing
  flake on "station has a screen position"); `check.mjs wm regions world map tour`: only app-wm-guide and app-good-world fail
  (pre-existing). i18n: 1 hard-coded text (pre-existing).
- Re-taken: `app-wm-station-base.json` (tower instance counts move between the low and tall meshes after the per-level heights) and
  the map-check pins (heights per level, hubs with emphasis).

### Screenshots (`documentation/world-map/round5/evening/`, synthetic harness only)
`{chemia,gospels}-1-overview-rest`, `-2-overview-hover`, `-3-staircase-tilted`, `-4-region-rest`, `-5-region-subhover`,
`-6-leaf`, `-7-terrain-closeup`; `chemia-8-losing` (the losing tooltip at its leaf).

### Not finished
- Deep fields that touch the sea end in cliffs; towers right at such a coast stand on column-like pads. A wider shoulder (tried:
  × 1 + 0.5…1.5 × height) lowers those fields below their prerequisites and breaks the staircase, so it was not kept.
- The 2D map has family colours and dims outside the focus but no plain-terrain texture.

## World loading (2026-12-19)

The world screen (`learn/<base>/swiat`) shows what loads instead of a blank wait. Code: `worldmap/worldLoad.ts` (pure: phases,
gate, sessions), `worldmap/WorldLoading.tsx` + `worldLoading.css` (the layer, the store and code stand-ins), the gate in
`WorldLandscape.tsx`. Texts: `locales/*/cogitaWorldLoad.json`.

### Phases (in this order)
1. **World** — the entries (copy on this device → fetch → opening, counted per 200 rows: `LibraryStore.opening`), then the questions.
2. **Building the map** — the map's program (lazy chunk), then the world model, regions and island in one synchronous build.
3. **Your progress** — the answers (counted), then read into the map's model. Says whose: own, a class, or a seat's person.
4. **Drawing** — the first 2D picture, then the first verified 3D frame (`onDrawn` from MapStage; the only edit in map3d/regions).
Each phase: waiting / now / done ✓ (with its time) / failed + retry. A bar only with a real fraction; otherwise an indeterminate bar.

### The gate
The map is mounted behind the layer (inert, dimmed) and is usable at once when all four are done. Before that: no clicks, tooltips,
tour, invitation or way strip. The layer appears only after 300 ms (one session across the levels that hand over — store, code
chunk, questions, map — so it never flashes twice); it fades in 250 ms (none with reduced motion). If the 2D map is painted and the
3D one is still not ready after 12 s, the gate opens with the 2D map (`GPU_WAIT_MS`). A second visit keeps entries, questions and
answers in memory; only the map is rebuilt and drawn again.

### While waiting
- **Main: „Powtórz N pytań, zanim świat się załaduje"** — as soon as the map is built and the progress read in (it needs the world
  model). N = `worldDue(state)`, the union of every tower's `dueOf`, the same number as „Do powtórki (N)" in the menu and
  `data-world-due`; the run gets exactly these keys with the map's state as scope. The map stays mounted and keeps loading behind the
  run; a strip says „Świat gotowy" with „Przejdź do świata". Leaving shows the same map at once with the new answers (no reload).
- Nothing due: „na zapas" review (the map's home repeat, `homeRepeatBelow`), or a note.
- Continue the way (next step), switch to the simple map, and — if the map failed — continue without it.
- Not offered: anything on a tower, the tour, goals, leading a class — they need the drawn map.

### Measured
Node (`readWorld · linesOf · island · modelWorld · progress · stateOf`, ms): Gospels-shaped 117 towers / 545 questions: 2 · 0 · 122 ·
2 · 4 · 1; 600 towers / 6527 questions: 18 · 6 · 670 · 13 · 18 · 7; 1500 towers / 16475 questions: 41 · 11 · 1679 · 32 · 31 · 25.
The island dominates. Browser harness (headless Edge, software GL — slow), Gospels with simulated delays (store 900, questions 600,
code 400, answers 900 ms): world done ~1.8 s, map ~2.8 s, first 3D frame ~8–11 s, gate ~9–12 s. Without delays: world 0.09 s, map
0.5–0.6 s; the rest is software GL.

### Checks
`scripts/app-wm-loading-check.mjs` (pure + browser on `scripts/harness/loading.tsx`, synthetic worlds only): phase order, gate closed
(inert, no invitation) until all done, actions only with their data, review count = map count = questions asked, loading goes on
during the review, back at once on the same canvas with fewer due, the menu count, no layer before 300 ms, second visit without
reloading the world or the answers, failures + retry for store / questions / progress / map program.

### Screenshots (`documentation/world-map/loading/`, synthetic harness only)
`1-world`, `2-map`, `3-progress`, `5-review-offered` (the drawing phase with the waiting action), `5-open`, `6-review-while-loading`,
`6-review-world-ready`, `6-back-on-map`, `8-error-progress`, `dark-1-world`, `phone-1-world`, `phone-2-review-offered`,
`phone-3-review-while-loading`. The offer is pictured with the drawing held (`hold=1` in the harness).

### Not finished
- A failed code chunk is retried by importing it again; some browsers keep the failed import, then only a page reload helps.
- The map build (island) is one synchronous block: its line cannot count, and the page does not paint during it (0.1–1.7 s).

## Feedback 2026-12-19 (phone)

Check: `scripts/app-wm-feedback2-check.mjs`. Pictures: `documentation/world-map/round6/` (synthetic worlds only).

1. **Two-finger tilt**: both fingers up = towards the horizon, down = towards top-down (Google Maps); pinch and twist stay free.
2. **Shading** comes from the drawn surface; heights are static.
3. **Sub-regions** of the chosen region are variants of its family colour (`m3FromRegions.VARIANTS`), neighbours always differ.
4. **Land texture** outside the chosen region: calmer.
5. **Touch tooltip** is pinned to the tapped thing; a pan does not drag or switch it.
6. **Prerequisites bar** (x / y direct prerequisites conquered) instead of the battle-size word.
7. **Gem** turning on every hub (still with reduced motion).
8. **Tower walkers**: four spheres, slower, only from towers not conquered; no lantern (its glow was the "halo").
9. **Story walkers** (`m3Walkers.ts`): up to 6 (phone 4), a tap opens the story's card.
10. **Coastal margin** without towers, partly soft, partly cliff; a tap there is the water's. It adds 58 % land (86 towers), 23 % (600).
11. **Room for height** (`m3Relief.slopeStrips`, `rgPlace.slopeGap`): no ground steeper than SLOPE_MAX between fields. Where the room
    ends, the two neighbours share the missing height. First build: only the higher field came down; in the 600-tower world this put
    129 of 1032 prerequisites above what needs them. Also rejected: lowering the prerequisites along with it (the island went flat).
    Now 0 of 155 (86 towers) and 53 of 1032 (600) stand clearly too high. So not every step of depth is a full step up any more.
12. The "fire" (camp mark) is gone.

Rules of older checks changed with this: the staircase (deeper half ≥ one step higher, instead of a full step per depth), coast
(straight runs ≤ 3 spacings, was 2), cover (the margin is not counted), sibling colours (outside the chosen region only), chroma of
variants; placement and scene fingerprints re-taken.

### Second round (2026-12-20)

- **Story walkers** are drawn at every zoom (at least 38 px, phone 44), with an arrow when the mouse is near (always on touch).
  A click shows the story's way and numbers its towers; required towers it does not visit stay unnumbered.
- **Colour reaches the edges**: no pale rings round hubs, towers and borders; the coastal margin takes its region's colour.
- **Gems** of the selected area and of the areas above it: larger, higher, in the region's full colour.

### Files attached later (import)

The same JSON imported again with files now saves them (`layersImport.withAttached`): an unchanged medium used to drop out of the plan
together with its attached file. Check: `app-layers-checks-check.mjs`.

### Grass, matt ground, orange paths (2026-12-20)

- **Grass** (`map3d/m3Grass.ts`): blades drawn in code into a repeating texture, no image files. Plain ground is green grass; regions
  keep their colour with the blades showing through quietly. The station look is unchanged.
- **Matt**: the land never had a mirror light; bright ridges and strong sun on smooth slopes looked like gloss. Both are held back.
- **Brown patches** on slopes were the dark edge of the frontier line growing without limit at grazing angles; its width is capped.
- **Story man** grey, blinks orange with the mouse near; **paths** orange (`PATH_ORANGE`), more golden than the frontier.
- **Fade to grass**: the ground table itself holds the grass colour, so a region fades straight into grass (before: cream first, then a jump).
  The grass is 23 % less saturated (`GRASS_SAT`).
- **Story card**: `Map3D.placeWalkerCard` keeps it over the walking man in every frame; it has one large start button;
  a click anywhere else (or Escape) closes it, turning and moving the map does not.
- **Story man, second round**: as high as the trees, zoomed out at most twice that (`WALKER_H`, `WALKER_H_MAX`); wide reach (36 px, touch 44;
  a tower right under the pointer still wins); two short orange blinks when the mouse comes near, orange all the time with the mouse over him.
- **Two kinds of story men** (`rgLayers.storyWaits`, `M3Walker.waits`): a man **walks** when every tower his story requires is conquered
  (or the story is finished) — only he has the arrow and turns orange. While something is missing he **sits** beside his way: no arrow, never
  orange, only lighter under the mouse. His card then names the missing towers with the bar (1/3); its large button leads to the next
  missing tower that can be attacked, a small one still opens the story. Towers only refreshed on the way do not hold a story up. When the
  last one falls he stands up where he sits (`keepWalkers`). Rejected: only leaving out the arrow (it appears near the mouse, so from afar
  and on paper both men looked the same), and a lock or a number over his head (the tooltip already has the bar).
- **Helpers of a chosen tower** walk link by link along the dependencies, round each tower, at one pace (`WALK_SPEED`: about 1.5 s between
  neighbours); the longest way takes at most a minute. They walk on the calm frames at rest (`M3Anim.walking`), so the map stays sharp. They are the same men all the time (`m3Helpers.ts`): another tower
  chosen, who is needed there goes on from where he is (back to where the ways part, then up); who is not walks home.
- Those helpers are as high as the trees too (`WALKER_H`), and stand further apart round the tower.
- **A selection glides** (`m3Glide.ts`, 700 ms like the region tints): gems (size, height, colour), hub lines and cores, satellites, tower
  colours and rings, the halo; lines on the ground that changed fade out and in, those that stay are untouched. Without motion: at once.
- **Green regions** (`m3FromRegions.groundTint`, `greenness`): colours of the grass's own hue lie far more opaque on the ground and by day
  deeper than the grass; other families are unchanged. The shader also took a green region for plain grass: its threshold is narrower now.
- **The helpers' wall** (`m3Wall.ts`): each man has a fixed post round the chosen tower, towards his home, and builds his section there.
  Every ring is a closed circle in equal parts with a post between two men; up to 6, 8, 10 men per ring (24 in all); 1–2 men build one
  course, 3–4 two, 5 or more three; pale stone = begun. Conquered towers send nobody and leave no gap. A selected region or group does the
  same round its centre (`rgView.musterOf`). Another choice: the wall comes down first, then they go on or home.
- **Flowing ground** (`m3Relief.flowingGround`): the staircase of prerequisites only says how high each tower, hub and house stands; between
  them the land is smoothed, gets gentle swells and is pulled to those exact heights by soft bells. Level is only the footprint. The station
  look keeps its terraces.
- **Level ground round a tower** (`m3Model.padsOf`): about the tower's own radius (was up to three times); beyond it the land blends on as
  far as the next thing's level ground. The fine patch near the camera is finer (about 5–8 units), the whole island's mesh is unchanged.
