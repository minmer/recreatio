/**
 * ORBIS 3D — THE PURE HALF (`orbis/ui/map3/`), without a browser: the camera and its inverse, what stands in the picture while one zooms,
 * and where the names are. With an invented large world (`orbis-map-world.mjs`). The picture itself: `orbis-map3-look.mjs`.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeLargeWorld, makeSession, makeWorld } from './orbis-map-world.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-map3-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['ui/map/camera', 'ui/map/model', 'ui/map/frame', 'ui/map3/camera3', 'ui/map3/levels', 'ui/map3/names3', 'ui/map3/ground', 'place/place'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')] });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { const at = performance.now(); try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''} (${Math.round(performance.now() - at)} ms)`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const desk = { w: 1092, h: 756 };
const phone = { w: 366, h: 640 };
const SIZES = [['desk', desk], ['phone', phone]];
/* The same numbers at every run. */
let seed = 7;
const dice = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + (seed / 4294967296) * (b - a); };
const between = (a, b) => a * (b / a) ** dice();

const large = makeLargeWorld(M.placeNew);
const index = M.mapIndex(large);
const middling = M.mapIndex(makeWorld(M.placeNew, { towers: 300, continents: 2, subs: 2, rich: true }));
const FAR = { x0: -1e5, y0: -1e5, x1: 1e5, y1: 1e5 };
const anyCam = () => ({ x: dice(-5e4, 5e4), y: dice(-5e4, 5e4), s: between(0.004, 5), turn: dice(-Math.PI, Math.PI), lean: dice(-0.95, 0.7) });

/* -- The camera ---------------------------------------------------------------------------------------------------- */

check('camera3: project and groundAt are inverse', () => {
  let worst = 0;
  for (let i = 0; i < 600; i += 1) {
    const size = i % 2 ? desk : phone, eye = M.eyeOf(anyCam(), size), h = i % 3 === 0 ? dice(0, 60) : 0;
    for (let k = 0; k < 12; k += 1) {
      const sx = dice(0, size.w), sy = dice(0, size.h);
      /* From very near the eye itself can be lower than the height asked for. */
      if (h >= M.standAt(eye).h * 0.5) continue;
      const [x, y] = M.groundAt(eye, sx, sy, h);
      const p = M.project(eye, x, y, h);
      assert(p !== null, 'a point of the picture is behind the eye');
      worst = Math.max(worst, Math.hypot(p.x - sx, p.y - sy));
      const [x2, y2] = M.groundAt(eye, p.x, p.y, h);
      worst = Math.max(worst, Math.hypot(x2 - x, y2 - y) * p.s);
    }
  }
  assert(worst < 0.01, `${worst} px`);
  return `worst ${worst.toExponential(1)} px`;
});

check('camera3: fit3 puts the whole box into the free part', () => {
  let over = 0, least = 1;
  for (let i = 0; i < 400; i += 1) {
    const size = i % 2 ? desk : phone;
    const inset = i % 4 < 2 ? { right: 0, bottom: 0 } : i % 2 ? { right: 360, bottom: 0 } : { right: 0, bottom: Math.round(size.h * 0.42) };
    const w = between(300, 60000), h = w * between(0.3, 3), x = dice(-3e4, 3e4), y = dice(-3e4, 3e4);
    const box = { x0: x, y0: y, x1: x + w, y1: y + h };
    const turn = i % 5 === 0 ? 0 : dice(-Math.PI, Math.PI);
    const cam = M.fit3(box, size, inset, turn);
    const eye = M.eyeOf(cam, size), free = { w: size.w - inset.right, h: size.h - inset.bottom };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]]) {
      const p = M.project(eye, px, py);
      assert(p !== null, `case ${i}: a corner is behind the eye`);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    const out = Math.max(-x0, -y0, x1 - free.w, y1 - free.h);
    over = Math.max(over, out);
    if (cam.s < 0.999) least = Math.min(least, Math.max((x1 - x0) / free.w, (y1 - y0) / free.h));
  }
  assert(over <= 0.5, `the box leaves the free part by ${over.toFixed(1)} px`);
  assert(least > 0.75, `the box fills only ${(least * 100).toFixed(0)} % of the free part`);
  return `fills at least ${(least * 100).toFixed(0)} %`;
});

check('camera3: zoomAt3 keeps the ground under the pointer', () => {
  let worst = 0;
  for (let i = 0; i < 1000; i += 1) {
    const size = i % 2 ? desk : phone;
    const cam = { ...anyCam(), s: between(0.05, 2) };
    /* Above a fifth of the height the hold is damped on purpose. */
    const sx = dice(0, size.w), sy = dice(size.h * 0.2, size.h);
    const [wx, wy] = M.groundAt(M.eyeOf(cam, size), sx, sy);
    const next = M.zoomAt3(cam, size, sx, sy, between(0.7, 1.4), FAR);
    const p = M.project(M.eyeOf(next, size), wx, wy);
    worst = Math.max(worst, Math.hypot(p.x - sx, p.y - sy));
  }
  assert(worst < 0.01, `${worst} px`);
  return `worst ${worst.toExponential(1)} px`;
});

check('camera3: dragTo keeps the ground under the finger', () => {
  let worst = 0;
  for (let i = 0; i < 1000; i += 1) {
    const size = i % 2 ? desk : phone, cam = { ...anyCam(), s: between(0.05, 2) };
    const from = [dice(0, size.w), dice(size.h * 0.12, size.h)], to = [from[0] + dice(-60, 60), Math.max(size.h * 0.12, from[1] + dice(-60, 60))];
    const [wx, wy] = M.groundAt(M.eyeOf(cam, size), from[0], from[1]);
    const next = M.dragTo(cam, size, from, to, FAR);
    const p = M.project(M.eyeOf(next, size), wx, wy);
    worst = Math.max(worst, Math.hypot(p.x - to[0], p.y - to[1]));
  }
  assert(worst < 0.01, `${worst} px`);
  return `worst ${worst.toExponential(1)} px`;
});

check('camera3: clamp3 survives NaN and infinity', () => {
  for (const bad of [NaN, Infinity, -Infinity]) for (const key of ['x', 'y', 's', 'turn', 'lean', 'all']) {
    const good = { x: 0, y: 0, s: 1, turn: 0, lean: 0 };
    const cam = key === 'all' ? { x: bad, y: bad, s: bad, turn: bad, lean: bad } : { ...good, [key]: bad };
    const out = M.clamp3(cam, index.bounds, desk);
    for (const [k, v] of Object.entries(out)) assert(Number.isFinite(v), `${key}=${bad}: ${k} is ${v}`);
    assert(out.s > 0);
  }
});

/* -- What stands in the picture ------------------------------------------------------------------------------------ */

const times = [];
const sceneAt = (idx, cam, size) => {
  const eye = M.eyeOf(cam, size), at = performance.now(), scene = M.sceneOf(idx, eye, null);
  if (idx === index) times.push(performance.now() - at);
  return { eye, scene };
};
const targets = (idx, n) => Array.from({ length: n }, (_, i) => Math.floor(((i + 0.5) * idx.ids.length) / n));

check('levels: towers and land stay at their stored places, never more than mostTowers', () => {
  let most = 0;
  for (const [, size] of SIZES) for (let i = 0; i < 200; i += 1) {
    const t = Math.floor(dice(0, index.ids.length));
    const { scene } = sceneAt(index, { x: index.xs[t], y: index.ys[t], s: between(0.004, 5), turn: dice(-3, 3), lean: dice(-0.9, 0.7) }, size);
    assert(scene.towers.length <= M.mostTowers(size), `${scene.towers.length} towers`);
    most = Math.max(most, scene.towers.length);
    for (const o of scene.towers) { const stored = index.world.towers.get(index.ids[o.i]); assert(o.x === stored.x && o.y === stored.y, `${stored.id} moved`); }
    for (const l of scene.lands) assert(l.region.land === index.world.regions.get(l.region.id).land, `${l.region.id}: other land`);
  }
  return `most ${most} towers`;
});

check('levels: no single towers at very far, few lands', () => {
  const told = [];
  for (const [name, size] of SIZES) {
    const { scene } = sceneAt(index, M.fit3(index.bounds, size), size);
    assert.equal(scene.towers.length, 0, `${name}: ${scene.towers.length} towers in the whole world`);
    assert(scene.lands.length < 600, `${name}: ${scene.lands.length} lands`);
    told.push(`${name} ${scene.lands.length} lands`);
  }
  return told.join(', ');
});

check('levels: 200 small steps from the whole world to a tower jump nowhere', () => {
  const worst = { grow: 0, risen: 0, told: 0, moved: 0 };
  const where = {};
  let mostLands = 0;
  const note = (key, v, at) => { if (v > worst[key]) { worst[key] = v; where[key] = at; } };
  for (const [world, idx, n] of [['large', index, 6], ['300', middling, 3]]) for (const [name, size] of SIZES) for (const t of targets(idx, n)) {
    const start = M.fit3(idx.bounds, size).s;
    let lands = new Map(), towers = new Map();
    for (let step = 0; step <= 200; step += 1) {
      const s = start * (2.7 / start) ** (step / 200);
      const { scene } = sceneAt(idx, { x: idx.xs[t], y: idx.ys[t], s, turn: 0, lean: 0 }, size);
      assert(scene.towers.length <= M.mostTowers(size), `${scene.towers.length} towers`);
      if (idx === index) { mostLands = Math.max(mostLands, scene.lands.length); }
      const at = `${world} ${name}, tower ${t}, step ${step} (s=${s.toPrecision(3)})`;
      const nextLands = new Map(scene.lands.map((l) => [l.region.id, l])), nextTowers = new Map(scene.towers.map((o) => [o.i, o]));
      for (const [id, l] of nextLands) { const had = lands.get(id); if (had) { note('risen', Math.abs(l.risen - had.risen), at); note('told', Math.abs(l.told - had.told), at); } }
      for (const [i, o] of nextTowers) {
        const had = towers.get(i);
        if (!had) continue;
        note('grow', Math.abs(o.grow - had.grow), at);
        /* Only what is to be seen. */
        const seen = (p) => p.sx > 0 && p.sx < size.w && p.sy > 0 && p.sy < size.h;
        if (seen(o) && seen(had)) note('moved', Math.hypot(o.sx - had.sx, o.sy - had.sy), at);
      }
      lands = nextLands; towers = nextTowers;
    }
  }
  assert(worst.grow <= 0.2, `grow jumps by ${worst.grow.toFixed(2)}: ${where.grow}`);
  assert(worst.risen <= 0.2, `risen jumps by ${worst.risen.toFixed(2)}: ${where.risen}`);
  assert(worst.told <= 0.2, `told jumps by ${worst.told.toFixed(2)}: ${where.told}`);
  assert(worst.moved <= 60, `a tower jumps by ${worst.moved.toFixed(0)} px: ${where.moved}`);
  assert(mostLands < 600, `${mostLands} lands`);
  return `grow ${worst.grow.toFixed(2)}, risen ${worst.risen.toFixed(2)}, told ${worst.told.toFixed(2)}, ${worst.moved.toFixed(0)} px per step; most ${mostLands} lands`;
});

check('levels: a picture is put together quickly (median)', () => {
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  assert(median < 8, `${median.toFixed(1)} ms`);
  return `median ${median.toFixed(2)} ms, 95 % ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)} ms, slowest ${sorted.at(-1).toFixed(0)} ms, ${sorted.length} pictures`;
});

/* -- Names --------------------------------------------------------------------------------------------------------- */

const session = makeSession(large, { groups: true });
const sums = new Map();
const deps = {
  region: (id) => { let s = sums.get(id); if (!s) sums.set(id, (s = session.region(id))); return s; },
  look: session.look, group: session.group, words: (w) => (typeof w === 'string' ? w : ''), short: String,
  measure: (text, font) => text.length * M.FONT[font].size * 0.55, keep: [], part: null, selected: null, begin: [], beginWords: 'You can begin here',
  groupTitles: (id) => large.towers.get(id).groups.map((_, k) => `Group ${k + 1}`)
};

/* 60 cameras: from the whole world to very near. */
const cameras = [];
for (const [name, size] of SIZES) {
  cameras.push([name, size, M.fit3(index.bounds, size)]);
  for (let i = 0; i < 29; i += 1) {
    const t = Math.floor(dice(0, index.ids.length));
    const s = [0.03, 0.06, 0.12, 0.2, 0.35, 0.6, 0.92, 1.5, 2.7, 4][i % 10] * between(0.8, 1.25);
    cameras.push([name, size, { x: index.xs[t], y: index.ys[t], s, turn: i % 3 === 0 ? dice(-2, 2) : 0, lean: 0 }]);
  }
}
const pictures = cameras.map(([name, size, cam]) => {
  const { eye, scene } = sceneAt(index, cam, size);
  const before = new Map();
  const begin = scene.towers.slice(0, 3).map((o) => index.ids[o.i]);
  const d = { ...deps, begin };
  return { name, size, eye, scene, d, before, blocks: M.namesOf(index, eye, scene, d, before) };
});
const said = (p) => `${p.name} s=${p.eye.cam.s.toPrecision(3)}`;

check('names3: no two boxes overlap', () => {
  let n = 0;
  const bad = [];
  for (const p of pictures) for (let i = 0; i < p.blocks.length; i += 1) {
    const a = p.blocks[i].box; n += 1;
    for (let k = i + 1; k < p.blocks.length; k += 1) {
      const b = p.blocks[k].box;
      if (a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01) bad.push(`${said(p)}: ${p.blocks[i].key} over ${p.blocks[k].key}`);
    }
  }
  assert.equal(bad.length, 0, `${bad.length}, first ${bad[0]}`);
  return `${n} names in ${pictures.length} pictures`;
});

check('names3: none outside the picture', () => {
  for (const p of pictures) for (const { key, box } of p.blocks) assert(box.x >= 0 && box.y >= 0 && box.x + box.w <= p.size.w && box.y + box.h <= p.size.h, `${said(p)}: ${key}`);
});

/* The coast as `land3.ts` paints it (its `waveAt`), so that this does not merely ask `liesOn` again. */
const seedOf = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const waveAt = (s, a) => 0.55 * Math.sin((3 + Math.floor(s * 3)) * a + s * 6.28) + 0.3 * Math.sin((7 + Math.floor((s * 13) % 4)) * a + s * 37.7) + 0.15 * Math.sin(17 * a + s * 91.1);
/** How far (world units) a point lies off the painted land of a region; 0: on it. */
function offLand(region, x, y, wider) {
  const { holes, half } = M.groundOf(region);
  if (holes.some((o) => Math.abs(o[0] - x) <= half && Math.abs(o[1] - y) <= half)) return 0;
  let off = Infinity;
  for (const c of region.land) {
    const wave = Math.min(c.r * 0.07, region.depth === 0 ? 260 : 22), pad = region.depth === 0 ? Math.max(34 + wave, wider) : 10;
    const coast = c.r + pad + wave * waveAt(seedOf(`${Math.round(c.x)}:${Math.round(c.y)}:${Math.round(c.r)}`), Math.atan2(y - c.y, x - c.x));
    off = Math.min(off, Math.hypot(x - c.x, y - c.y) - coast);
    if (off <= 0) return 0;
  }
  return off;
}
check('names3: every region name lies on its own land', () => {
  let n = 0, worst = 0, where = '', off = 0;
  for (const p of pictures) for (const b of p.blocks.filter((x) => x.kind === 'region')) {
    const land = p.scene.lands.find((l) => l.region.id === b.thing.id);
    assert(land, `${said(p)}: ${b.key} has no land in the picture`);
    n += 1;
    let most = 0;
    for (let i = 0; i <= 10; i += 1) for (let k = 0; k <= 4; k += 1) {
      const sx = b.box.x + (b.box.w * i) / 10, sy = b.box.y + (b.box.h * k) / 4;
      const [x, y] = M.groundAt(p.eye, sx, sy, land.top);
      most = Math.max(most, offLand(land.region, x, y, 6 / land.s) * (M.project(p.eye, x, y, land.top)?.s ?? 0));
    }
    /* A continent too narrow for its name carries it on the water: then no land may lie under it at all. */
    if (most > 2 && land.region.depth === 0) {
      let wet = true;
      for (let i = 0; i <= 10; i += 1) for (let k = 0; k <= 4; k += 1) {
        const [x, y] = M.groundAt(p.eye, b.box.x + (b.box.w * i) / 10, b.box.y + (b.box.h * k) / 4, 0);
        if (p.scene.lands.some((l) => l.region.depth === 0 && offLand(l.region, x, y, 6 / l.s) === 0)) wet = false;
      }
      if (wet) continue;
    }
    if (most > 2) off += 1;
    if (most > worst) { worst = most; where = `${said(p)}: ${b.key}`; }
  }
  assert(n > 0, 'no region names');
  assert(worst <= 2, `${off} of ${n} reach into the water or another land, worst ${worst.toFixed(1)} px: ${where}`);
  return `${n} names, worst ${worst.toFixed(1)} px off`;
});

check('names3: every continent in the whole world is named', () => {
  const told = [];
  for (const p of [pictures[0], pictures[30]]) {
    const names = p.blocks.filter((b) => b.kind === 'region').length;
    told.push(`${p.name} ${names} of ${large.top.length}`);
    /* A phone has no room for all of them. */
    assert(names >= (p.name === 'desk' ? large.top.length : 1), `${p.name}: ${names} of ${large.top.length}`);
  }
  return told.join(', ');
});

check('names3: the same camera gives the same names', () => {
  const plain = (blocks) => JSON.stringify(blocks.map((b) => [b.key, b.box, b.lines]).sort((a, b) => a[0].localeCompare(b[0])));
  let changed = 0, where = '';
  for (const p of pictures) {
    assert.equal(plain(M.namesOf(index, p.eye, p.scene, p.d, new Map())), plain(p.blocks), `${said(p)}: fresh`);
    /* And with what was said before in mind, as on the screen. */
    const again = M.namesOf(index, p.eye, p.scene, p.d, p.before);
    if (plain(again) !== plain(p.blocks)) { changed += 1; where = said(p); }
  }
  assert.equal(changed, 0, `${changed} of ${pictures.length} pictures change their names when drawn a second time, e.g. ${where}`);
});

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
