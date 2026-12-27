/**
 * 2026-12-18 — THE WORLD MAP'S RENDERERS without a browser. Since r7 (Part F phase 2) full graphics are the 3D map (`map3d/`, three.js
 * in `map3d/gl/` only, loaded lazily) and simple graphics the 2D canvas (`WorldPillars`); the old GPU path (`gl/wmGl.ts`) is gone.
 *   1. the shared height animation (`HeightAnimator`): first targets at once, a change grows from the drawn height, staggered,
 *      reduced motion at once + fade, off at once, busy until the last tower stands;
 *   2. the 2D map picks on the CPU (`PickedPillars`: keep / pick / labelBoxes);
 *   3. three.js stays in the lazy chunk: only `worldmap/map3d/gl/` imports 'three'; Map3D loads `./gl/m3Gl` only with import() (or as
 *      a type); wmRenderer.ts and WorldPillars.tsx are three-free and the old `gl/wmGl.ts` no longer exists;
 *   4. the hand-over (Part E): WorldPillars hides itself under the 3D map (`paused`, `is-hidden`), the stage mounts the 3D layer
 *      invisible until `onReady`, the never-empty guard and the lost-context retry are in place, and no CSS rule lets the 2D canvas
 *      cover the 3D map (the 2026-12-18 "vanishes after one frame" bug: an opaque `.cg-wm-canvas` over the GPU picture).
 *
 *   node scripts/app-wm-renderer-check.mjs
 */
import { build } from 'esbuild';
import { access, mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-renderer-'));
await build({
  entryPoints: { r: 'src/app/cogita/worldmap/wmRenderer.ts' },
  bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const R = await import(pathToFileURL(join(workspace, 'r.js')).href);

let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};

/* -- 1. Height animation --------------------------------------------------------------------------------------------------- */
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

/* -- 2. The 2D map picks on the CPU ----------------------------------------------------------------------------------------- */
{
  const drawn = [{ id: 'a', x: 100, top: 50, bottom: 120, rx: 20, ry: 8 }, { id: 'b', x: 300, top: 80, bottom: 200, rx: 30, ry: 12 }];
  const pk = new R.PickedPillars();
  check('nothing kept: nothing picked', pk.pick(100, 90) === null);
  pk.keep(drawn);
  check('picks the drawn towers, nothing beside them', pk.pick(100, 90) === 'a' && pk.pick(300, 150) === 'b' && pk.pick(10, 10) === null);
  check('label boxes are the drawn pillars', pk.labelBoxes() === drawn);
}

/* -- 3. three.js only in the lazy chunk ------------------------------------------------------------------------------------ */
const dir = 'src/app/cogita/worldmap';
{
  const offenders = [];
  const walk = async (d) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { await walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(e.name)) continue;
      const src = await readFile(p, 'utf8');
      const inGl = /[\\/]worldmap[\\/]map3d[\\/]gl[\\/]/.test(p);
      if (!inGl && (/from\s+'three'/.test(src) || /import\('three'\)/.test(src))) offenders.push(p);
    }
  };
  await walk('src');
  check('only worldmap/map3d/gl/ imports three', offenders.length === 0, offenders.join(', '));
  const m3 = await readFile(join(dir, 'map3d/Map3D.tsx'), 'utf8');
  const staticGl = /^import\s+(?!type\b)[^;]*from\s+'\.\/gl\/m3Gl'/m.test(m3);
  check('Map3D loads gl/m3Gl lazily (import() or import type only)', !staticGl && m3.includes("import('./gl/m3Gl')"));
  const rend = await readFile(join(dir, 'wmRenderer.ts'), 'utf8');
  const wp = await readFile(join(dir, 'WorldPillars.tsx'), 'utf8');
  check('wmRenderer.ts and WorldPillars.tsx are three-free and know no GPU path', ![rend, wp].some((s) => /from\s+'three|import\('three|wmGl|createGlRenderer/.test(s)));
  let gone = false;
  try { await access(join(dir, 'gl/wmGl.ts')); } catch { gone = true; }
  check('the old GPU path gl/wmGl.ts is deleted', gone);
  const bundle = await readFile('scripts/import-check-bundle.mjs', 'utf8');
  check('the service bundle stubs three and map3d/gl/m3Gl (createMap3DRenderer → "nowebgl")', bundle.includes('[\\\\/]gl[\\\\/]m3Gl(\\.ts)?$') && bundle.includes('createMap3DRenderer() { return "nowebgl"; }'));
}

/* -- 4. The hand-over and the layering (Part E) ---------------------------------------------------------------------------------- */
{
  const wp = await readFile(join(dir, 'WorldPillars.tsx'), 'utf8');
  const stage = await readFile(join(dir, 'map3d/MapStage.tsx'), 'utf8');
  const m3 = await readFile(join(dir, 'map3d/Map3D.tsx'), 'utf8');
  const css = await readFile(join(dir, 'worldmap.css'), 'utf8');
  check('paused: the 2D canvas is hidden and draws nothing', wp.includes("className={`cg-wm-canvas${paused ? ' is-hidden' : ''}`}") && /pausedRef\.current \|\| !canvas\.isConnected\) return;/.test(wp));
  check('the 3D layer is invisible until its first verified frame, and the 2D map pauses only then', stage.includes("className={`cg-wm-m3${live ? '' : ' is-pending'}`}") && stage.includes('paused={live}') && /\.cg-wm-m3\.is-pending[^{]*\{[^}]*visibility: hidden/.test(css));
  check('the hidden 2D canvas keeps its size (visibility, never display: none)', /\.cg-wm-canvas\.is-hidden \{ visibility: hidden; pointer-events: none; \}/.test(css) && !/\.cg-wm-canvas\.is-hidden[^{]*\{[^}]*display:\s*none/.test(css));
  check('the 3D layer lies over the 2D canvas (absolute, after it in the stage)', /\.cg-wm-stage > \.m3-stage\.cg-wm-m3 \{ position: absolute; inset: 0; \}/.test(css) && wp.indexOf('data-world-canvas=""') < wp.indexOf('{over}'));
  check('no rule of the old GPU layering is left (.cg-wm-glcanvas, .cg-wm-canvas.is-over)', !/cg-wm-glcanvas|\.cg-wm-canvas\.is-over/.test(css));
  check('the first frame is read back before onReady; blank → fail', /const px = r\.verify\(\)|px = r\.verify\(\)/.test(m3) && m3.includes("fail('blank'") && m3.indexOf('px = r.verify()') < m3.indexOf('P.current.onReady?.('));
  check('every frame guarded: detached canvas, lost context, throw in the GPU frame and in the overlay', m3.includes('!glCanvas.current.isConnected) return;') && !m3.includes("fail('detached')") && m3.includes("if (r.lost()) { lostRef.current = true; fail('lost'); return; }") && (m3.match(/fail\('draw'/g) ?? []).length >= 2);
  check('never an empty stage: 2 s after a mount or a mode change the 2D map paints when the GPU has not', stage.includes('const EMPTY_MS = 2000;') && stage.includes('pillars.current.redraw()') && stage.includes('!pillars.current.painted()'));
  check('lost once: simple at once and a fresh 3D map a second later; any other failure: simple with a notice', stage.includes("why === 'lost' && !lostOnce.current") && /if \(glSupport\(\) === null\) \{ setGen\(\(g\) => g \+ 1\); return; \}[\s\S]{0,120}\}, 1000\);/.test(stage) && /setFailure\([^;]*\bwhy\);/.test(stage));
  check('2026-12-27 — what failed before the first picture is remembered for the next page, the third time the simple map at once', stage.includes("if (!stood && (why === 'blank' || why === 'compile' || why === 'lost')) keepTried(") && stage.includes('triedOf() >= TRY_NONE'));
  check('frame times reach the slow-frames signal, the first frames never', stage.includes('reportFrame(ms, now)') && m3.includes('sinceReady.current > 3'));
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
