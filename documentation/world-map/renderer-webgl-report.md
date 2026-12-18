# World map renderer: WebGL (full) and Canvas 2D (simple): report

Historical: the WebGL path described here (`worldmap/gl/wmGl.ts`) was replaced by the 3D model in `worldmap/map3d/` (see ../world-model-and-scenes-report.md).

2026-12-18. Decisions, each with the alternative it rejected: [renderer-decisions.md](renderer-decisions.md).

**Real phones were not tested.** All measurements come from headless Edge with SwiftShader (software WebGL) on a laptop, using small synthetic fixtures (`generatedWorld`). No real world was used.

## What changed

### Interface: `frontend/src/app/cogita/worldmap/wmRenderer.ts`

This file does not import three.js.

```ts
interface MapRenderer {
  kind: 'simple' | 'full';
  draw(frame: MapFrame): void;              // full: GPU draw of ground, sea, lanes, relief, pillars, trees, helpers
  keep(drawn: PillarBox[]): PickGrid;       // remember the drawn pillars, build the CPU pick grid
  pick(x: number, y: number): PillarBox | null;
  labelBoxes(): PillarBox[];                // screen boxes of the drawn pillars, for labels and the overlay
  heights: HeightAnimator;                  // shared height targets and easing (growth disc by disc / fade)
  dispose(): void;
}
```

- `simpleRenderer(heights)` is the Canvas 2D path. WorldPillars keeps painting it as before.
- `fullRenderer(gpu, heights)` wraps the lazy GL renderer.
- `MapFrame` describes one frame as data: camera, sea, ground raster, lanes, pillars, relief, trees, helpers and colours.
- Helpers in the same file:
  - `oklchRgb` turns the palette into GPU colours.
  - `reliefLift` is the CPU copy of the hill sample.
  - `glSupport`, `project`, `pillarBox` and `clipDepth`.
- Picking stays on the CPU (`wmPick`, `pickGrid`) in both modes.

### Files

| File | What |
|------|------|
| `worldmap/wmRenderer.ts` (new) | The interface, frame types, `HeightAnimator`, both renderers, colour and relief helpers. |
| `worldmap/gl/wmGl.ts` (new, lazy) | The three.js renderer. Shaders compute `toScr` themselves. It draws instanced pillar impostors (disc stripes, rings, top), instanced lanes in screen pixels, the ground and sea, the relief R8 texture, trees and helper figures walking in the vertex shader. It uses `compileAsync`, handles context loss and disposes everything. |
| `worldmap/wmGraphics.ts` (new) | The mode choice (full / simple / auto), power signals (battery, saveData, reduced motion, slow frames, Capacitor if present), the ask-once rule and the fallback reasons. |
| `worldmap/GraphicsQuestion.tsx` (new) | The power question ("Pełna" / "Uproszczona") and the one-line fallback notice. |
| `worldmap/MapMenu.tsx` | ☰ → Grafika: pełna / uproszczona / automatycznie. |
| `worldmap/WorldPillars.tsx` | Builds a `MapFrame` and draws through `rendererRef`. In full mode the 2D canvas is a transparent overlay (text, symbols) over the GL canvas, and ground marks go to an offscreen "under" canvas. Also: the lazy import, retry after context loss, hills amplitude and the helper clock. |
| `worldmap/regions/rgDraw.ts` | `drawHelpers(..., figures)`: in full mode the GPU draws the figures and 2D draws only the label. |
| `worldmap/worldmap.css` | `.cg-wm-glcanvas` under the 2D canvas, with pointer-events off. |
| `locales/{en,de,pl}/cogitaWorld.json` | `graphics.*` texts. |
| `scripts/app-wm-renderer-check.mjs` (new) | 32 checks. |
| `scripts/app-wm-graphics-check.mjs` (new) | 36 checks. |
| `scripts/import-check-bundle.mjs` | Stubs `three` and `gl/wmGl` for the server bundle. |
| `backend/Api/Library/ImportCheck.js`, `ImportCheck.locales.json`, `ImportFormats.json` | Regenerated. No format change. |
| `templates/cogita/weltkarte-AI.md` | One line in §5d about the two modes. |
| `documentation/ARCHITECTURE.md` | One clause. |

There are no changes to the layout, the model, learner data or import formats.

## Checklist and how each item was verified

| Item | Verified by | Result |
|------|-------------|--------|
| Interface, two implementations | tsc, `app-wm-renderer-check` | Both implement `MapRenderer`; tsc is clean. |
| Projection = WorldCam (tilt 25–88°) | The check reads the GLSL text and compares it with `toScr` for 120 random cameras. | Exact. |
| Parity: positions, labels, picking | Harness, regions level 2, n=250. `wmDrawn` boxes compared between modes; pixel probes on bodies and rings. | Boxes identical. Body maximum difference 1 (18 probes); ring maximum 0 (6 probes). |
| Parity: classic map | Bosko-style fixture, both modes. | Boxes identical; 188 probes, maximum difference 0. |
| Parity: island level 0 (hills on) | Each mode probed at its own box. | 235 probes: median 0, p95 1, maximum 192 (2 probes on text edges). |
| Whole picture (GL + overlay vs simple) | Full-frame difference. | Classic: 99.6 % of pixels ≤ 16. Regions level 2: 98.9 % ≤ 16. Regions level 1: 93 % ≤ 16, by design, because hills lift towers. |
| Simple mode unchanged for the classic map | Classic pixel proof against the HEAD files. | Identical (5 runs; one earlier run had a single flaky pixel). |
| Growth disc by disc, staggered | Trace in full mode. | Height went from 125.8 to 2.6 over 508 ms; disc steps 17 → 0. In simple mode it is a fade (2 distinct heights). |
| Relief hills at region level, fading in | Harness at levels 0/1/2. | Hills at levels 0–1, flat at level 2, eased over 500 ms. Labels stand on the hill (`reliefLift`). |
| Helpers walking in the vertex shader | Trace, tower chosen. | Full: 33 frames, then still. Simple: figures stand (3 frames). |
| Frame loop only on movement | Frame counter while idle. | 0 frames in 2 s in both modes. |
| Power question, ask once, ask again on off → on | Emulated reduced motion; reload; off and on again. | Asked; "Pełna" gives full mode; the answer is kept after reload; asked again after off (2.6 s) → on. |
| Menu | Harness menu. | Uproszczona: stored `simple`. Pełna: `full`. Automatycznie: nothing stored, mode full. |
| No WebGL fallback | Harness `nogl=1`. | Simple mode, notice `nowebgl`. |
| Blocklisted / software GPU | Harness `caveat=1`. | Simple mode, notice `blocked`. |
| Context loss | `WEBGL_lose_context` twice. | Simple at once, full again after the retry; a second loss leaves simple with notice `lost`. |
| Reduced motion | Emulated. | Growth is a fade and helpers stand, in both modes. |
| three.js lazy, main bundle unchanged | `vite build` into the scratchpad, compared with the committed build. | Main, vendor and preload chunks are byte-size identical. three.js is only in `wmGl-*.js` (487 KB raw / 124 KB gzip). The WorldLandscape lazy chunk grew by 16 KB. |
| Server bundle | `ImportCheck.js` size, import-registry check. | 6.52 MB vs 6.51 MB; the check passes. |
| MCP guides | weltkarte-AI.md §5d | One line; no format change. |
| i18n | `npm run app:i18n` | Hard-coded texts: 1 (unchanged). |
| Other checks | `check.mjs wm regions world` | 24/27. The 3 failures existed before this change: wm-presentation globalAlpha, wm-guide, good-world I1. |

## Frame times

Headless Edge, SwiftShader (software GL, CPU only), synthetic regions world. **Real phones were not tested.**

- "ms" is painter time per frame on the main thread (median / p95).
- "gap" is the median time between frames.
- Simple-mode growth is a fade, so it has few frames by design.
- The pan gap (50–100 ms) is set by the test's input pacing.

**CPU throttled 4× (closer to a mid-range phone):**

| Towers | Mode | Zoom-out growth | Region-in growth | Tower helpers | Pan |
|-------:|------|-----------------|------------------|---------------|-----|
| 250 | simple | 20.8 / 99 ms, gap 84 | 36.6 / 41.5, gap 127 | (still) | 8.8 / 10.8 |
| 250 | full | 15.3 / 39.6, gap 27 | 47.5 / 54, gap 57 | 21.7 / 37.2, gap 40 | 6.5 / 7.5 |
| 600 | simple | 26.3 / 94.8, gap 75 | 33 / 96, gap 119 | 243 (2 frames) | 11.7 / 14.4 |
| 600 | full | 23 / 37, gap 39 | 49.9 / 91.3, gap 54 | 34 / 1542\*, gap 56 | 9.9 / 12.1 |

\* The p95 includes the first GPU frame after the shaders were compiled.

**No throttling:**

| Towers | Mode | Zoom-out growth | Region-in growth | Tower helpers | Pan |
|-------:|------|-----------------|------------------|---------------|-----|
| 250 | simple | 2.9 / 11.9 | 4 / 6.6 | (still) | 1.7 / 2.2 |
| 250 | full | 3 / 8.9, gap 26 | 7.1 / 10.6, gap 46 | 3.3 / 4.8, gap 42 | 1.4 / 1.6 |
| 600 | simple | 4 / 10.5 | 5.9 / 8.5 | (still) | 2.7 / 3.2 |
| 600 | full | 4.5 / 11.5, gap 37 | 6.7 / 18 | 5 / 9 | 2.2 / 2.6 |

Shader compilation in SwiftShader took about 1.5 s and runs off the critical path: the simple picture stays until `compileAsync` finishes. The first GPU frame took about 200 ms. Region-in growth in full mode is the slowest case. It re-uploads the "under" texture and redraws the overlay every frame.

## Not finished

- **"Under" marks are not lifted onto hills.** Borders, routes and the chain stay flat while towers and lanes are lifted. The offset is 2–5 px at levels 0–1 and 0 at level 2.
- **Dash length under tilt** is exact seen from above but only approximate with tilt.
- **Borders draw above lanes in GL;** 2D draws them under. They are in the "under" texture, which draws after the lanes.
- **No WebGL1 path.** Without WebGL2 the map uses simple mode (decision 7).
- **The helper figure shape** on the GPU is an approximation of the 2D figure.
- **The browser harness** (live fixtures, CDP driver, pixel probes, perf runs) lives in the session scratchpad, not in the repository. The repo checks (`app-wm-renderer-check`, `app-wm-graphics-check`) cover the logic, not the GPU pixels.
- **No Capacitor power-saver plugin.** The signal is read only if a plugin exposes it; none is installed.
- **Shader compile can block the main thread** where `KHR_parallel_shader_compile` is missing. `compileAsync` then compiles synchronously.
- **Three pre-existing failing checks** (listed above) were not touched.

## What to try first on a phone

1. **Shader compile and first frame.** Open a map in full mode and time how long the simple picture stays before the switch, and whether the map hitches.
2. **Frame times at 250 and 600 towers.** Zoom out (growth), go into a region (hills plus growth), choose a tower (helpers) and pan. Compare with the throttled table. Region-in growth is the expected worst case.
3. **Context loss after backgrounding.** Put the app in the background, open another heavy app and come back. Expect simple mode at once, then full mode within about a second.
4. **Battery saver and the question.** Turn on the Android battery saver (or go below the battery threshold). The question should appear once, and the answer should hold across reloads.
5. **WebGL2 in the Android WebView.** Check on the oldest supported device: no WebGL2 should mean simple mode with the notice.
6. **DPR cap.** Check sharpness and cost of the GL canvas at the capped device pixel ratio, compared with the 2D overlay.
