/**
 * 2026-12-18 — THE RENDERER INTERFACE of the world map (`src/app/cogita/worldmap/wmRenderer.ts`, `gl/wmGl.ts`), without a browser:
 *   1. the GPU's projection (`project`, and the GLSL `toScr` in wmGl.ts, read from its source) is `wmCamera.toScr` — every tilt
 *      25°–88°, rotations, zooms, heights; the pillar box (`pillarBox`) is the 2D painter's (X, foot, top with the conquest lift);
 *   2. depth: nearer (bigger painter's depth) → smaller clip z, always inside (-1, 1); the GLSL uses the same mapping;
 *   3. the shared height animation (`HeightAnimator`): first targets at once, a change grows from the drawn height, staggered,
 *      reduced motion at once + fade, off at once, busy until the last tower stands;
 *   4. colours and hills both renderers must agree on: `oklchRgb` (the score colour as numbers), `reliefLift` (= the GPU's R8 sample);
 *   5. both renderers keep picking on the CPU (`keep` / `pick` / `labelBoxes`), `fullRenderer` disposes the GPU part;
 *   6. three.js stays in the lazy chunk: only `gl/` imports 'three'; WorldPillars imports the GL module only as a type or with import().
 *
 *   node scripts/app-wm-renderer-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-renderer-'));
await build({
  entryPoints: { r: 'src/app/cogita/worldmap/wmRenderer.ts', cam: 'src/app/cogita/worldmap/wmCamera.ts', sc: 'src/app/cogita/scoreColour.ts', eff: 'src/app/cogita/worldmap/regions/rgEffort.ts' },
  bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const R = await load('r');
const C = await load('cam');
const S = await load('sc');
const E = await load('eff');

let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};

/* A small deterministic random. */
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/* -- 1. Projection -------------------------------------------------------------------------------------------------------- */
const cams = [];
for (const tilt of [25, 35, 50, 65, 80, 88]) for (const rot of [-20, 0, 37, 145, 270]) for (const s of [0.05, 0.4, 1.3, 6]) {
  /* WorldCam.fore is the cosine-like squash of the tilt (FORE_LOW…FORE_HIGH); take it from the tilt as the camera does. */
  const fore = Math.sin((tilt * Math.PI) / 180);
  cams.push({ cx: 100 * rnd() - 50, cy: 100 * rnd() - 50, rot, fore: Math.max(C.FORE_LOW, Math.min(C.FORE_HIGH, fore)), s });
}
let worst = 0;
let worstBox = 0;
/* The GLSL toScr, evaluated as written in wmGl.ts (the same arithmetic, in JS). */
const glSrc = await readFile('src/app/cogita/worldmap/gl/wmGl.ts', 'utf8');
const glToScr = /vec2 toScr\(vec2 p, float z\) \{\s*vec2 d = p - uCam\.yz;\s*return vec2\(uScreen\.z \+ \(d\.x \* uRot\.x - d\.y \* uRot\.y\) \* uCam\.x, uScreen\.w - \(d\.x \* uRot\.y \+ d\.y \* uRot\.x\) \* uRot\.z \* uCam\.x - z \* uRot\.w \* uCam\.x\);\s*\}/.test(glSrc);
check('GLSL toScr is the camera formula (ox + (dx·ca − dy·sa)·s, oy − (dx·sa + dy·ca)·fore·s − z·lift·s)', glToScr);
for (const cam of cams) {
  const v = C.viewOf(cam, 800, 600);
  for (let k = 0; k < 20; k += 1) {
    const x = 400 * rnd() - 200, y = 400 * rnd() - 200, z = 80 * rnd();
    const a = C.toScr(v, x, y, z), b = R.project(v, x, y, z);
    /* the GLSL arithmetic with the uniforms as wmGl sets them (uRot = ca, sa, fore, lift; uCam = s, cx, cy; uScreen = w, h, ox, oy) */
    const dx = x - v.cx, dy = y - v.cy;
    const g = [v.ox + (dx * v.ca - dy * v.sa) * v.s, v.oy - (dx * v.sa + dy * v.ca) * v.fore * v.s - z * v.lift * v.s];
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(a[0] - g[0], a[1] - g[1]));
    const p = { x, y, r: 3 + 10 * rnd(), h: z, lifted: rnd() < 0.3 };
    const box = R.pillarBox(v, p);
    const foot = C.toScr(v, x, y, 0), top = C.toScr(v, x, y, z + (p.lifted ? 1.5 : 0));
    worstBox = Math.max(worstBox, Math.abs(box.X - foot[0]), Math.abs(box.Yb - foot[1]), Math.abs(box.Yt - top[1]), Math.abs(box.rx - p.r * v.s), Math.abs(box.ry - p.r * v.s * v.fore));
  }
}
check(`project = wmCamera.toScr on ${cams.length} cameras × 20 points (worst ${worst.toExponential(1)} px)`, worst < 1e-6);
check(`pillarBox = the painter's foot, top and radii (worst ${worstBox.toExponential(1)} px)`, worstBox < 1e-6);

/* -- 2. Depth -------------------------------------------------------------------------------------------------------------- */
{
  let mono = true, inside = true;
  for (let i = 0; i < 200; i += 1) {
    const dmid = 200 * rnd() - 100, span = 50 + 500 * rnd();
    const d1 = dmid + (rnd() - 0.5) * span * 1.8, d2 = d1 + 0.5 + rnd() * 30;
    const z1 = R.clipDepth(d1, dmid, span), z2 = R.clipDepth(d2, dmid, span);
    if (!(z2 <= z1)) mono = false;
    if (!(Math.abs(z1) < 1 && Math.abs(z2) < 1)) inside = false;
  }
  check('clip depth: nearer → smaller (never in front of something nearer)', mono);
  check('clip depth: always inside (-1, 1), the sea and the ground behind', inside);
  check('GLSL pillars map the painter\'s depth like clipDepth', glSrc.includes('float dz = clamp(-(aP1.w - uDepth.x) / max(1.0, uDepth.y), -0.98, 0.98);'));
  check('GLSL trees use the painter\'s depth of their foot', glSrc.includes('float depthOf(vec2 p) { float d = -(p.x * uRot.y + p.y * uRot.x); return clamp(-(d - uDepth.x) / max(1.0, uDepth.y), -0.98, 0.98); }'));
  const v = C.viewOf({ cx: 0, cy: 0, rot: 37, fore: 0.6, s: 1 }, 800, 600);
  check('painter\'s depth as in GLSL depthOf: −(x·sa + y·ca)', Math.abs(C.depth(v, 12, -7) - -(12 * v.sa + -7 * v.ca)) < 1e-9);
}

/* -- 3. Height animation --------------------------------------------------------------------------------------------------- */
{
  const lin = (u, from, to) => from + (to - from) * u;
  const an = new R.HeightAnimator(lin, (k) => k, () => 400, (n) => (n > 1 ? 50 : 0), 320);
  an.set([['a', { to: 10, disc: 2, discs: 1 }], ['b', { to: 20, disc: 2, discs: 0 }]], 0, 'full');
  check('first targets: at once', an.at('a', 0) === 10 && an.at('b', 0) === 20 && !an.busy(0));
  const n = an.set([['a', { to: 30, disc: 2, discs: 1 }], ['b', { to: 0, disc: 2, discs: 0 }]], 1000, 'full');
  check('a change starts to move (2 towers)', n === 2);
  check('it grows from the drawn height', an.at('a', 1000) === 10 && Math.abs(an.at('a', 1200) - 20) < 1e-9);
  check('staggered: the second starts 50 ms later', an.at('b', 1050) === 20 && an.at('b', 1250) < 20);
  check('busy until the last stands, then still', an.busy(1449) && !an.busy(1451) && an.at('b', 1451) === 0);
  const m = an.set([['a', { to: 5, disc: 2, discs: 1 }]], 2000, 'reduced');
  check('reduced motion: at once, faded in', m === 0 && an.at('a', 2000) === 5 && an.fade.has('a') && an.busy(2100));
  an.set([['b', { to: 7, disc: 2, discs: 0 }]], 3000, 'off');
  check('off: at once, no fade', an.at('b', 3000) === 7 && !an.fade.has('b'));
  check('unknown tower: 0', an.at('zz', 0) === 0);
}

/* -- 4. Colours and hills -------------------------------------------------------------------------------------------------- */
{
  const near = (a, b, tol = 1) => a.every((x, i) => Math.abs(x - b[i]) <= tol);
  check('oklch red → 255,0,0', near(R.oklchRgb('oklch(0.627955 0.257683 29.2339)'), [255, 0, 0], 1));
  check('oklch white / black', near(R.oklchRgb('oklch(1 0 0)'), [255, 255, 255]) && near(R.oklchRgb('oklch(0 0 0)'), [0, 0, 0]));
  check('oklch with % lightness', near(R.oklchRgb('oklch(62.7955% 0.257683 29.2339)'), [255, 0, 0], 1));
  const shares = [0, 0.25, 0.5, 0.87, 1].map((s) => R.oklchRgb(S.scoreColour(s)));
  check('score colours parse (5 shares, all in gamut)', shares.every((c) => c.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)));
  check('score colour 87 % is green-ish, 25 % red-ish', shares[3][1] > shares[3][0] && shares[1][0] > shares[1][1]);

  const g = E.reliefOf([{ x: 0, y: 0, h: 100 }, { x: 60, y: 20, h: 50 }], [-100, -100, 160, 120], 100);
  const fr = { ...g, amp: 18 };
  const q = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255) / 255;
  let exact = true;
  for (let j = 0; j < g.ny; j += 5) for (let i = 0; i < g.nx; i += 5) if (Math.abs(R.reliefLift(fr, g.x0 + i * g.cell, g.y0 + j * g.cell) - q(g.h[j * g.nx + i]) * 18) > 1e-9) exact = false;
  check('reliefLift at grid points = the R8 sample × amplitude', exact);
  const mid = R.reliefLift(fr, g.x0 + 10.5 * g.cell, g.y0 + 7 * g.cell);
  const a = q(g.h[7 * g.nx + 10]) * 18, b = q(g.h[7 * g.nx + 11]) * 18;
  check('reliefLift between: linear (as the GPU\'s filter)', Math.abs(mid - (a + b) / 2) < 1e-9);
  check('reliefLift outside the grid: 0; amplitude 0: 0', R.reliefLift(fr, g.x0 - 5 * g.cell, 0) === 0 && R.reliefLift({ ...g, amp: 0 }, 0, 0) === 0);
  check('the GPU box starts half a cell before x0 (texel centres on the samples)', glSrc.includes('view.uReliefBox.value = [r.x0 - r.cell / 2, r.y0 - r.cell / 2, 1 / (r.nx * r.cell), 1 / (r.ny * r.cell)];'));
}

/* -- 5. Both renderers pick on the CPU ------------------------------------------------------------------------------------- */
{
  const an = new R.HeightAnimator((u, f, t) => f + (t - f) * u, (k) => k, () => 300, () => 0, 300);
  const drawn = [{ id: 'a', x: 100, top: 50, bottom: 120, rx: 20, ry: 8 }, { id: 'b', x: 300, top: 80, bottom: 200, rx: 30, ry: 12 }];
  const simple = R.simpleRenderer(an);
  simple.keep(drawn);
  let disposed = 0;
  const full = R.fullRenderer({ draw: () => undefined, dispose: () => { disposed += 1; } }, an);
  full.keep(drawn);
  const pts = [[100, 90], [300, 150], [10, 10], [300, 75]];
  check('simple and full pick the same towers', pts.every(([x, y]) => simple.pick(x, y) === full.pick(x, y)) && simple.pick(100, 90) === 'a' && full.pick(300, 150) === 'b' && full.pick(10, 10) === null);
  check('label boxes are the drawn pillars (both)', simple.labelBoxes() === drawn && full.labelBoxes() === drawn);
  check('kinds', simple.kind === 'simple' && full.kind === 'full' && simple.heights === an && full.heights === an);
  full.dispose();
  check('full renderer disposes its GPU part', disposed === 1);
}

/* -- 6. three.js only in the lazy chunk ------------------------------------------------------------------------------------ */
{
  const dir = 'src/app/cogita/worldmap';
  const offenders = [];
  const walk = async (d) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'gl') await walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(e.name)) continue;
      const src = await readFile(p, 'utf8');
      if (/from\s+'three'/.test(src) || /import\('three'\)/.test(src)) offenders.push(p);
    }
  };
  await walk('src');
  check('only worldmap/gl/ imports three', offenders.length === 0, offenders.join(', '));
  const wp = await readFile(join(dir, 'WorldPillars.tsx'), 'utf8');
  const staticGl = /^import\s+(?!type\b)[^;]*from\s+'\.\/gl\/wmGl'/m.test(wp);
  check('WorldPillars loads gl/wmGl lazily (import() or import type only)', !staticGl && wp.includes("import('./gl/wmGl')"));
  const rend = await readFile(join(dir, 'wmRenderer.ts'), 'utf8');
  check('wmRenderer.ts is three-free', !/from\s+'three|import\('three/.test(rend));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
