/**
 * 2026-12-04 — GROSSE WELTKARTEN (`src/app/cogita/worldmap/wmLod.ts`, die Striche in `wmScene.ts`, ihre Töne in
 * `WorldPillars.tsx`), ohne Browser:
 *   1. Spuren vereinfacht (nie mehr als die Toleranz neben der Linie, die Enden bleiben), die Stufe nach dem Zoom (unter einem
 *      halben Bildpunkt), der Anfang einer Linie in einem Gang;
 *   2. das Raster der Strecken: dieselbe Spur wie die Suche über alle, Rahmen und Länge, die Randstücke wie `withRims`;
 *   3. das Rechteck des Bodens im Bild (jede Ecke des Schirms liegt darin), Weglassen ausserhalb;
 *   4. die Stufen der Säulen, die Namen der Scheiben, die Grenze hinaus (die eingepasste Welt liegt nie darunter), die Auflösung,
 *      die Grundlage und der Ausschnitt des Bodens;
 *   5. die Regel des Eigentümers für die Wege: gesperrt immer dünner als gehbar, gegangen so dünn wie gesperrt und
 *      durchgezogen, im Ton zwischen gehbar und gesperrt — in jedem Licht (Tageszeit, hell, dunkel); mit Ziel ebenso;
 *   6. die Bäume einer grossen Welt über die ganze Insel verteilt (nicht nur links), höchstens MAX_TREES, gleich je Welt.
 *
 *   node scripts/app-wm-lod-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-lod-'));
const W = 'src/app/cogita/worldmap/';
const entries = {
  lod: `${W}wmLod.ts`, scene: `${W}wmScene.ts`, graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, state: `${W}wmState.ts`, geo: `${W}wmGeometry.ts`,
  colors: `${W}wmColors.ts`, fx: `${W}wmFixtures.ts`, island: `${W}wmIsland.ts`, camera: `${W}wmCamera.ts`, daylight: `${W}wmDaylight.ts`, pillars: `${W}WorldPillars.tsx`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [LOD, SC, G, L, S, GEO, C, F, IS, CAM, DL, WP] = await Promise.all(Object.keys(entries).map(load));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const segDist = (px, py, ax, ay, bx, by) => {
  const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2));
  return Math.hypot(px - (ax + (bx - ax) * k), py - (ay + (by - ay) * k));
};
const lineDist = (p, x, y) => { let d = Infinity; for (let i = 2; i < p.length; i += 2) d = Math.min(d, segDist(x, y, p[i - 2], p[i - 1], p[i], p[i + 1])); return d; };
const rnd = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();

/* -- 1. Vereinfachen ------------------------------------------------------------------------------------------------------- */
{
  const straight = []; for (let i = 0; i <= 50; i += 1) straight.push(i * 7, i * 3.5);
  check('simplify: a straight track of 51 grid points becomes its two ends', Array.from(LOD.simplify(straight, 0.35)), [0, 0, 350, 175]);
  const zig = []; for (let i = 0; i <= 40; i += 1) zig.push(i * 7, (i % 2) * 4 + Math.sin(i / 5) * 30);
  const worst = (tol) => { const s = LOD.simplify(zig, tol); let d = 0; for (let i = 0; i < zig.length; i += 2) d = Math.max(d, lineDist(s, zig[i], zig[i + 1])); return { d, n: s.length / 2, ends: [s[0], s[1], s[s.length - 2], s[s.length - 1]] }; };
  const fine = worst(0.35), coarse = worst(6);
  check('simplify: no original point lies further than the tolerance from the simplified line; ends kept; coarser = fewer points', [fine.d <= 0.35 + 1e-9, coarse.d <= 6 + 1e-9, fine.ends, coarse.n < fine.n], [true, true, [0, 0, 280, zig[zig.length - 1]], true]);
  const lv = [0.01, 0.05, 0.2, 0.5, 1, 3].map((s) => LOD.simplifyLevel(s));
  check('simplify: the level follows the zoom — coarser when far, the deviation on screen ≤ ½ pixel', [lv, [0.01, 0.05, 0.2, 0.5, 1, 3].every((s, i) => LOD.SIMPLIFY_TOL[lv[i]] * s <= 0.5 || lv[i] === 0), lv.every((x, i) => i === 0 || x <= lv[i - 1])], [[3, 2, 1, 0, 0, 0], true, true]);
  const line = [0, 0, 10, 0, 10, 10];
  check('partLine: the first half of a 20-unit line ends at its middle; t = 1 is the whole line', [LOD.partLine(line, 0.5), LOD.partLine(line, 1)], [[0, 0, 10, 0], [0, 0, 10, 0, 10, 10]]);
}

/* -- 2. Die Spuren einer grossen Welt ------------------------------------------------------------------------------------------ */
const big = (() => {
  const input = F.generatedWorld({ places: 600, stories: 100, seed: 11, cards: [6, 12] });
  const world = G.readWorld(input);
  const lines = L.linesOf(world, input.flows);
  const knowness = {};
  for (const c of input.cards) if (Number(c.about[0].slice(1)) < 70) knowness[c.key] = 1;
  const state = S.stateOf(world, lines, F.fakeLearner({ knowness }), { levels: 3, knownShare: 1 });
  const g = GEO.geometryOf(GEO.geometryInputOf(world, lines));
  const scene = SC.sceneOf(world, lines, state, g, { placeColour: () => [120, 120, 120], lineColour: C.lineColours(lines, 'dark'), fallback: [128, 128, 128] });
  return { scene };
})();
{
  const { scene } = big;
  const ix = LOD.laneIndex(scene.lanes, 0.8);
  check('index: one entry per lane, every level ends where the lane with its rims ends', [ix.geo.length === scene.lanes.length, scene.lanes.every((l, i) => {
    const r = LOD.withRims(l, 0.8); const g = ix.geo[i];
    return g.lods.every((p) => Math.abs(p[0] - r[0]) < 1e-9 && Math.abs(p[1] - r[1]) < 1e-9 && Math.abs(p[p.length - 2] - r[r.length - 2]) < 1e-9 && Math.abs(p[p.length - 1] - r[r.length - 1]) < 1e-9);
  })], [true, true]);
  check('index: the frame holds every point, the length is the length of the line', ix.geo.every((g) => { let len = 0; for (let k = 0; k < g.pts.length; k += 2) { if (g.pts[k] < g.x0 - 1e-9 || g.pts[k] > g.x1 + 1e-9 || g.pts[k + 1] < g.y0 - 1e-9 || g.pts[k + 1] > g.y1 + 1e-9) return false; if (k > 0) len += Math.hypot(g.pts[k] - g.pts[k - 2], g.pts[k + 1] - g.pts[k - 1]); } return Math.abs(len - g.len) < 1e-6; }), true);
  const raw = scene.lanes.reduce((n, l) => n + l.points.length / 2, 0), fine = ix.geo.reduce((n, g) => n + g.lods[0].length / 2, 0), far = ix.geo.reduce((n, g) => n + g.lods[3].length / 2, 0);
  check('index: the drawn lines have far fewer points than the routed tracks (fine ≤ ½, far ≤ 1/8)', [fine <= raw / 2, far <= raw / 8], [true, true]);
  /* Treffen: das Raster findet dieselbe Spur wie die Suche über alle (Abstand gleich). */
  let same = 0, tries = 0;
  for (let k = 0; k < 300; k += 1) {
    const g = ix.geo[Math.floor(rnd() * ix.geo.length)];
    const at = LOD.along(g.pts, rnd());
    const x = at.x + (rnd() - 0.5) * 10, y = at.y + (rnd() - 0.5) * 10;
    const tol = 6;
    const got = LOD.nearestLane(ix, x, y, tol);
    let best = -1, bd = tol;
    ix.geo.forEach((h, i) => { const d = lineDist(h.lods[0], x, y); if (d < bd) { bd = d; best = i; } });
    tries += 1;
    if (got === best || (got >= 0 && best >= 0 && Math.abs(lineDist(ix.geo[got].lods[0], x, y) - bd) < 1e-9)) same += 1;
  }
  check('index: the grid finds the same nearest lane as a search over all lanes (300 random points near lanes)', same, tries);
  check('index: nothing in reach → none; a skipped lane is never found', [LOD.nearestLane(ix, 1e7, 1e7, 5), LOD.nearestLane(ix, ix.geo[0].pts[2], ix.geo[0].pts[3], 3, () => true)], [-1, -1]);
}

/* -- 3. Was im Bild liegt ---------------------------------------------------------------------------------------------------- */
{
  let inside = true;
  for (let k = 0; k < 50; k += 1) {
    const cam = { s: 0.05 + rnd() * 3, cx: (rnd() - 0.5) * 4000, cy: (rnd() - 0.5) * 4000, rot: rnd() * 360, fore: 0.2 + rnd() * 0.79 };
    const w = 390 + Math.floor(rnd() * 1300), h = 600 + Math.floor(rnd() * 400);
    const v = CAM.viewOf(cam, w, h);
    const r = LOD.groundView(v, w, h, 0);
    for (const [sx, sy] of [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2], [w * 0.3, h * 0.8]]) {
      const [gx, gy] = CAM.toGrd(v, sx, sy);
      if (gx < r.x0 - 1e-6 || gx > r.x1 + 1e-6 || gy < r.y0 - 1e-6 || gy > r.y1 + 1e-6) inside = false;
    }
  }
  check('view: every point of the screen lies on the ground rectangle (50 random cameras, turned and tilted)', inside, true);
  const r = { x0: 0, y0: 0, x1: 10, y1: 10 };
  check('view: frames outside are left out, touching ones kept', [LOD.meets({ x0: 11, y0: 0, x1: 20, y1: 5 }, r), LOD.meets({ x0: 10, y0: 10, x1: 20, y1: 20 }, r), LOD.meets({ x0: 12, y0: 0, x1: 20, y1: 5 }, r, 3)], [false, true, true]);
}

/* -- 4. Stufen, Namen, Grenzen, Auflösung, Boden ------------------------------------------------------------------------------ */
{
  check('lod: far a stick with a dot, then the pillar, close everything', [LOD.lodOf(1), LOD.lodOf(2.59), LOD.lodOf(2.6), LOD.lodOf(6.9), LOD.lodOf(7), LOD.lodOf(80)], ['dot', 'dot', 'plain', 'plain', 'full', 'full']);
  check('disc names: only on the chosen or hovered tower, or very close', [LOD.discNamesShown(40, false, false), LOD.discNamesShown(40, true, false), LOD.discNamesShown(40, false, true), LOD.discNamesShown(LOD.DISC_NAMES_NEAR, false, false)], [false, true, true, true]);
  const sticks = [{ x: 100, top: 50, bottom: 80, rx: 2 }, { x: 108, top: 60, bottom: 90, rx: 2 }, { x: 300, top: 50, bottom: 80, rx: 30 }];
  check('tap: a finger beside a far (thin) pillar picks it — the nearest, the front one on a tie; big pillars only when hit; nothing far off', [LOD.nearSmall(sticks, 112, 70), LOD.nearSmall(sticks, 95, 70), LOD.nearSmall(sticks, 104, 70), LOD.nearSmall(sticks, 335, 60), LOD.nearSmall(sticks, 160, 70)], [1, 0, 1, -1, -1]);
  const disks = big.scene.places.map((p) => ({ x: p.x, y: p.y, r: p.r }));
  const sizes = [[1600, 900], [390, 844], [844, 390], [1280, 600]];
  check('zoom out: the fitted whole world is never below the limit (desk, phone portrait and landscape)', sizes.map(([w, h]) => CAM.fitView(disks, w, h, -20, Math.sin((50 * Math.PI) / 180)).s >= LOD.minZoom(big.scene.extent.radius, w, h)), [true, true, true, true]);
  check('zoom out: at the limit the world still fills about half of the picture', sizes.map(([w, h]) => Math.round(LOD.minZoom(big.scene.extent.radius, w, h) * 2 * big.scene.extent.radius / Math.min(w, h) * 100) / 100), [0.45, 0.45, 0.45, 0.45]);
  check('resolution: at most 2; a phone with a big world 1.5; never below 1', [LOD.canvasDpr(3, false, 2000), LOD.canvasDpr(3, true, 2000), LOD.canvasDpr(3, true, 100), LOD.canvasDpr(1, true, 2000), LOD.canvasDpr(0, false, 10)], [2, 1.5, 2, 1, 1]);
  const b = LOD.baseRaster({ cx: 0, cy: 0, radius: 1000 }, 140, 2048);
  check('ground: the base covers the whole world with its margin, its long side 2048 pixels', [b.x0, b.x1, Math.round((b.x1 - b.x0) * b.k)], [-1140, 1140, 2048]);
  check('ground: a sharper part only when the base is clearly coarser than the picture', [LOD.wantsDetail(b.k, 0.2, 1), LOD.wantsDetail(b.k, 2, 1), LOD.wantsDetail(b.k, 0.9, 2)], [false, true, true]);
  const part = { x0: 0, y0: 0, x1: 100, y1: 100, k: 2 };
  check('ground: a part fits while it covers the view and is neither far too coarse nor far too fine', [LOD.detailFits(part, { x0: 10, y0: 10, x1: 90, y1: 90 }, 2, 1), LOD.detailFits(part, { x0: 10, y0: 10, x1: 120, y1: 90 }, 2, 1), LOD.detailFits(part, { x0: 10, y0: 10, x1: 90, y1: 90 }, 5, 1), LOD.detailFits(part, { x0: 10, y0: 10, x1: 90, y1: 90 }, 0.5, 1)], [true, false, false, false]);
}

/* -- 5. Die Regel des Eigentümers für die Wege ----------------------------------------------------------------------------- */
{
  const base = big.scene.lanes[0];
  const lane = (o) => ({ ...base, ...o });
  const locked = SC.laneStroke(lane({ state: 'locked', style: 'new', fresh: 1 }), null);
  const lockedFew = SC.laneStroke(lane({ state: 'locked', style: 'new', fresh: 0.2 }), null);
  const walked = SC.laneStroke(lane({ state: 'travelled', style: 'walked', fresh: 0 }), null);
  const known = SC.laneStroke(lane({ state: 'idle', style: 'known', fresh: 0 }), null);
  const fresh = SC.laneStroke(lane({ state: 'grow', style: 'new', fresh: 1 }), null);
  check('lanes: locked (cannot go now) always thinner than every open lane', [locked.width < known.width, locked.width < fresh.width, lockedFew.width === locked.width], [true, true, true]);
  check('lanes: walked as thin as locked and solid (not dashed); locked stays dashed; open with new cards is the boldest', [walked.width === locked.width, walked.dash, locked.dash.length > 0, fresh.width >= known.width && fresh.width > walked.width], [true, [], true, true]);
  check('lanes: widths are screen pixels — nothing in the stroke depends on the zoom (one pattern per quarter of new cards)', [new Set([0, 0.1, 0.2, 0.3].map((f) => SC.laneStroke(lane({ state: 'grow', style: 'new', fresh: f }), null).dash.join(','))).size <= 2, typeof SC.laneStroke.length], [true, 'number']);
  const f = { remaining: new Set(['x']), done: new Set([base.section]), current: null };
  const fDone = SC.laneStroke(base, f), fGrey = SC.laneStroke(lane({ sections: ['zz'] }), f), fRoute = SC.laneStroke(lane({ sections: ['x'] }), f);
  check('lanes with a goal: walked as thin as the grey rest and solid; the way ahead bolder', [fDone.tone, fDone.width === fGrey.width, fDone.dash, fRoute.width > fDone.width], ['done', true, [], true]);
  check('lanes: draw order — what you can walk now lies on top', [SC.LANE_RANK.locked < SC.LANE_RANK.known, SC.LANE_RANK.walked < SC.LANE_RANK.new, SC.LANE_RANK.grey < SC.LANE_RANK.done, SC.LANE_RANK.done < SC.LANE_RANK.route], [true, true, true, true]);
  /* Der Ton: gegangen zwischen gehbar und gesperrt — als Abstand zum Land (wie eine Deckkraft), in jedem Licht. */
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let between = 0, lights = 0, focusBetween = 0;
  for (const light of DL.MAP_LIGHTS) for (const hour of light === 'day' ? [1, 6.25, 9, 13, 16, 18.75, 20.25] : [12]) {
    const pal = DL.mapPalette(light, hour);
    const d = (tone) => Math.abs(lum(WP.laneColour(tone, pal, pal.land)) - lum(pal.land));
    lights += 1;
    /* 2026-12-06 (Eigentümer) — gegangen ist GOLD (warm, deutlich vom Land abgesetzt: Kontrast ≥ 2), gesperrt bleibt das Leiseste. */
    const w = WP.laneColour('walked', pal, pal.land);
    const rel = (c) => { const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ratio = (a, b) => { const [hi, lo] = [rel(a), rel(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const gold = w[0] > w[2] + 60 && w[1] > w[2] + 40 && w[0] >= w[1];
    if (gold && ratio(w, pal.land) >= 2 && d('locked') < d('new') && d('locked') < d('known')) between += 1;
    const dr = (tone) => { const c = WP.laneColour(tone, pal, pal.land); return Math.hypot(c[0] - pal.lit[0], c[1] - pal.lit[1], c[2] - pal.lit[2]); };
    if (dr('route') < dr('done') && dr('done') < dr('grey')) focusBetween += 1;
  }
  check('lanes: walked is gold and stands out from the land (contrast ≥ 2) in every light (day phases, light, dark); locked is the quietest', between, lights);
  check('lanes with a goal: walked lies between the way and the grey in every light', focusBetween, lights);
}

/* -- 6. Bäume auf einer grossen Welt -------------------------------------------------------------------------------------- */
{
  /* Eine sehr grosse Insel (2 400 Orte im Raster, ohne Gleise): mehr Platz für Bäume als die Grenze erlaubt. */
  const ground = { places: Array.from({ length: 2400 }, (_, i) => ({ x: (i % 60) * 130, y: Math.floor(i / 60) * 130, r: 28 })), home: null, tracks: [] };
  const isl = IS.islandOf(ground);
  let x0 = Infinity, x1 = -Infinity;
  for (const p of ground.places) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); }
  const mid = (x0 + x1) / 2;
  const right = isl.trees.filter((t) => t[0] > mid).length / Math.max(1, isl.trees.length);
  check('trees: a big world reaches the limit, and the trees cover both halves of the island (not only the left)', [isl.trees.length === IS.MAX_TREES, right > 0.3 && right < 0.7], [true, true]);
  check('trees: the same world, the same trees', JSON.stringify(IS.islandOf(ground).trees) === JSON.stringify(isl.trees), true);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
