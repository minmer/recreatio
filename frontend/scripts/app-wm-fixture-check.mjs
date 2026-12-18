/**
 * 2026-12-18 — the chemistry-shaped SYNTHETIC fixture (`wmFixtures.ts`: chemiaShaped, chemiaShapedAsync). Invented names only.
 *   86 places · 3 top regions and 11 subregions (with and without mapHints) · no prerequisite cycle ·
 *   mapHints read without problems (≥ 3 stories, 2 labs, every tower / area reference resolves) · the async variant resolves
 *   after its delay with the same data.
 *
 *   node frontend/scripts/app-wm-fixture-check.mjs      (from the repo root)
 */
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const W = join(root, 'src', 'app', 'cogita', 'worldmap');
const workspace = await mkdtemp(join(tmpdir(), 'app-wm-fixture-'));
const entries = {
  fx: join(W, 'wmFixtures.ts'),
  rg: join(W, 'regions', 'rgBuild.ts'),
  hints: join(W, 'regions', 'rgHints.ts'),
  graph: join(W, 'wmGraph.ts')
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [FX, RG, HN, GR] = await Promise.all(Object.keys(entries).map(load));

let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${info === '' ? '' : `\n  ${info}`}`); }
};

/** Top-level and sub-level region counts of the regions builder for one world. */
function regionCounts(world, hints) {
  const rgIn = RG.rgInputOf(world, () => undefined, hints);
  const map = RG.regionMapOf(rgIn);
  const subs = [...map.nodes.values()].filter((n) => n.level === 1).length;
  return { tops: map.regions.length, subs };
}

/* -- without hints: the areas fallback ----------------------------------------------------------------------------------------- */
const plain = FX.chemiaShaped({ hints: false });
const plainWorld = GR.readWorld(plain.world);
check('86 places', plainWorld.places.size === 86, `got ${plainWorld.places.size}`);
const noHints = regionCounts(plainWorld, HN.NO_HINTS);
check('no hints: 3 top regions', noHints.tops === 3, `got ${noHints.tops}`);
check('no hints: 11 subregions', noHints.subs === 11, `got ${noHints.subs}`);
check('no hints: mapHints is null', plain.mapHints === null);

/* -- with hints: the same areas, named by mapHints --------------------------------------------------------------------------- */
const hinted = FX.chemiaShaped({ hints: true });
const hintedWorld = GR.readWorld(hinted.world);
const hints = HN.readMapHints(hinted.mapHints);
const withHints = regionCounts(hintedWorld, hints);
check('hints: 3 top regions', withHints.tops === 3, `got ${withHints.tops}`);
check('hints: 11 subregions', withHints.subs === 11, `got ${withHints.subs}`);

const problems = HN.mapHintsProblems(hinted.mapHints);
check('hints: no import problems', problems.length === 0, JSON.stringify(problems));
check('hints: at least 3 stories', hints.stories.size >= 3, `got ${hints.stories.size}`);
check('hints: 2 labs', hints.labs.size === 2, `got ${hints.labs.size}`);
const broken = HN.hintRefs(hinted.mapHints).filter((h) => {
  if (h.want === 'tower') return !hintedWorld.places.has(h.ref);
  if (h.want === 'area') return hintedWorld.places.has(h.ref) || !hintedWorld.entries.has(h.ref);
  return false;
});
check('hints: every tower and area reference resolves', broken.length === 0, JSON.stringify(broken.slice(0, 5)));

/* -- no prerequisite cycle ----------------------------------------------------------------------------------------------------- */
{
  const state = new Map();
  let cycle = null;
  const visit = (id, path) => {
    if (cycle !== null) return;
    if (state.get(id) === 1) { cycle = [...path, id]; return; }
    if (state.get(id) === 2) return;
    state.set(id, 1);
    for (const n of plainWorld.places.get(id)?.needs ?? []) visit(n, [...path, id]);
    state.set(id, 2);
  };
  for (const id of plainWorld.places.keys()) visit(id, []);
  check('no prerequisite cycle', cycle === null, cycle === null ? '' : cycle.join(' -> '));
}

/* -- async variant: resolves after the delay with the same data ----------------------------------------------------------------- */
{
  const t0 = Date.now();
  const late = await FX.chemiaShapedAsync({ hints: true }, 120);
  const waited = Date.now() - t0;
  check('async: resolves after its delay', waited >= 115, `waited ${waited} ms`);
  check('async: same data as the synchronous fixture', JSON.stringify(late) === JSON.stringify(hinted));
}

console.log(`${passed}/${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
