/**
 * ORBIS MAP — NAMES ON THEIR OWN LAND (`orbis/ui/map/frame.ts`), without a browser: from afar no name lies over another one or
 * runs over the coast of its land, every continent keeps its name, and choosing the places stays cheap.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeSession, makeWorld } from './orbis-map-world.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-names-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['ui/map/camera', 'ui/map/model', 'ui/map/frame', 'place/place'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

const measure = (t, f) => t.length * M.FONT[f].size * 0.55;
const crossing = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const sizes = [{ w: 1280, h: 800 }, { w: 390, h: 760 }];
const LONG = ['The long history of how things come to move', 'Everything that travels in waves and what it carries', 'Electrotechnicalities and their consequences'];

/** Invented titles that are long, for every region. */
const longNames = (world) => {
  let k = 0;
  for (const r of world.regions.values()) { r.title = `${LONG[k % LONG.length]} ${k}`; k += 1; }
  return world;
};

/* Points of a box, finer than the map samples them. */
const points = (box) => Array.from({ length: 9 * 5 }, (_, i) => [box.x + (box.w * (i % 9)) / 8, box.y + (box.h * Math.floor(i / 9)) / 4]);
const reaches = (region, x, y, s, side) => region.land.some((c) => { const { pad, wave } = M.coastOf(region, c.r, s); return Math.hypot(x - c.x, y - c.y) <= c.r + pad + side * wave; });

let failed = 0;
const worlds = [
  [30, { towers: 30, continents: 2, subs: 2 }],
  [300, { towers: 300, continents: 5, subs: 4 }],
  [5000, { towers: 5000, continents: 6, subs: 8 }],
  [16000, { towers: 16000, continents: 8, subs: 10 }]
];
for (const [towers, shape] of worlds) for (const long of [false, true]) {
  const name = `${towers} towers${long ? ', long titles' : ''}`;
  const world = makeWorld(M.placeNew, shape);
  if (long) longNames(world);
  const session = makeSession(world);
  const index = M.mapIndex(world);
  for (const id of world.top) session.region(id);
  const deps = { region: session.region, look: session.look, free: session.free, words: (w) => (typeof w === 'string' ? w : ''), measure };
  const times = [];
  const faults = [];
  let far = 0; let water = 0; let wrapped = 0;
  for (const size of sizes) {
    const whole = M.fit(index.bounds, size);
    const one = index.regions.get(world.top[0]);
    for (let z = 0; z < 12; z += 1) {
      const s = whole.s * 1.45 ** z;
      const k = z / 11;
      const cam = { x: whole.x + (one.x - whole.x) * k, y: whole.y + (one.y - whole.y) * k, s };
      let frame;
      for (let i = 0; i < 5; i += 1) { const at = performance.now(); frame = M.frameOf(index, cam, size, deps); times.push(performance.now() - at); }
      const where = `${size.w}, zoom ${z}`;
      const boxes = [...frame.labels.map((l) => l.box), ...frame.names.map((n) => n.box)];
      for (let a = 0; a < boxes.length; a += 1) for (let b = a + 1; b < boxes.length; b += 1) if (crossing(boxes[a], boxes[b])) faults.push(`${where}: labels overlap`);
      /* Where the fitted world already shows towers (small worlds), names follow the rules of the nearer view. */
      if (z === 0 && frame.tier === 'land') for (const id of world.top) if (!frame.labels.some((l) => l.id === id)) faults.push(`${where}: continent ${id} has no name`);
      for (const l of frame.labels) {
        const title = world.regions.get(l.id).title;
        if (l.title.replace(/…/g, '').trim().length < Math.min(8, title.length)) faults.push(`${where}: "${l.title}" is cut too short`);
        if (frame.tier !== 'land' || l.quiet) continue;
        far += 1;
        if (l.lines !== undefined) wrapped += 1;
        const region = index.regions.get(l.id);
        const at = points(l.box).map(([x, y]) => M.toWorld(cam, size, x, y));
        const land = at.every(([x, y]) => reaches(region, x, y, s, 0));
        const sea = region.depth === 0 && at.every(([x, y]) => frame.lands.every((r) => !reaches(r, x, y, s, 0)));
        if (sea) water += 1;
        if (!land && !sea) faults.push(`${where}: "${l.title}" (depth ${region.depth}) runs over a coast`);
      }
    }
  }
  times.sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  if (median >= 12) faults.push(`frameOf median ${median.toFixed(1)} ms`);
  if (towers > 30 && far === 0) faults.push('no name of the far view was looked at');
  if (faults.length > 0) failed += 1;
  console.log(`${faults.length === 0 ? 'ok  ' : 'FAIL'} ${name}: ${far} far names (${water} on water, ${wrapped} wrapped), median ${median.toFixed(1)} ms`);
  for (const f of faults.slice(0, 8)) console.log(`     ${f}`);
  if (faults.length > 8) console.log(`     … ${faults.length} in all`);
}

await rm(workspace, { recursive: true, force: true });
console.log(failed === 0 ? '\nall passed' : `\n${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
