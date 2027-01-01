/**
 * ORBIS — THE MAP (`orbis/ui/map/`), without a browser: what is drawn at which zoom, what a tap finds, labels never over one
 * another, the care sums shown, the limits of the camera, and the time 100,000 towers take.
 */
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeSession, makeWorld } from './orbis-map-world.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-map-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['ui/map/camera', 'ui/map/model', 'ui/map/frame', 'ui/map/draw', 'ui/map/choiceSigns', 'ui/map/palette', 'place/place', 'run/ways', '../cogita/worldmap/wmDaylight'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { const at = performance.now(); try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''} (${Math.round(performance.now() - at)} ms)`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const phone = { w: 366, h: 640 };
const desk = { w: 1280, h: 760 };
const deps = (session) => ({ region: session.region, look: session.look, free: session.free, words: (w) => (typeof w === 'string' ? w : ''), measure: (t, f) => t.length * M.FONT[f].size * 0.55 });
const crossing = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const noOverlap = (frame) => {
  const boxes = [...frame.labels.map((l) => l.box), ...frame.names.map((n) => n.box)];
  for (let i = 0; i < boxes.length; i += 1) for (let k = i + 1; k < boxes.length; k += 1) assert(!crossing(boxes[i], boxes[k]), `labels ${i} and ${k} overlap`);
  return boxes.length;
};

const small = makeWorld(M.placeNew, { towers: 30, continents: 2, subs: 2 });
const smallSession = makeSession(small);
const smallIndex = M.mapIndex(small);

check('every tower and region is in the index', () => {
  assert.equal(smallIndex.ids.length, 30);
  assert.equal(smallIndex.regions.size, 6);
  for (const t of small.towers.values()) assert(t.x >= smallIndex.bounds.x0 && t.x <= smallIndex.bounds.x1 && t.y >= smallIndex.bounds.y0 && t.y <= smallIndex.bounds.y1);
});

check('levels of detail are decided by pixels', () => {
  assert.equal(M.tierOf(M.DOTS_FROM - 1), 'land');
  assert.equal(M.tierOf(M.DOTS_FROM), 'dots');
  assert.equal(M.tierOf(M.DISCS_FROM), 'discs');
  assert.equal(M.tierOf(M.NAMES_FROM), 'names');
  const at = (s) => M.frameOf(smallIndex, { x: smallIndex.regions.get(small.top[0]).x, y: smallIndex.regions.get(small.top[0]).y, s }, desk, deps(smallSession));
  assert.equal(at(0.05).towers.length, 0);
  assert(at(0.12).towers.length > 0 && at(0.12).names.length === 0);
  assert(at(1).names.length > 0, 'names near by');
});

check('from afar: continents with question and care; nearer their subregions', () => {
  const big = makeWorld(M.placeNew, { towers: 3000, continents: 6, subs: 5 });
  const session = makeSession(big);
  const index = M.mapIndex(big);
  for (const size of [phone, desk]) {
    const cam = M.fit(index.bounds, size);
    const far = M.frameOf(index, cam, size, deps(session));
    assert.equal(far.tier, 'land');
    const said = far.labels.filter((l) => !l.quiet).map((l) => l.id);
    assert(said.filter((id) => big.top.includes(id)).length >= (size === desk ? 5 : 4), `continents named: ${said.length}`);
    for (const l of far.labels.filter((x) => !x.quiet && x.care !== null)) {
      const look = session.region(l.id);
      assert.deepEqual(l.care, { due: look.due, warn: look.warn, fallen: look.fallen });
    }
    /* Every region drawn that needs care says so: with its label or with a mark. */
    for (const r of far.lands.filter((x) => x.depth === 0)) {
      if (M.careOf(session.region(r.id)) === null) continue;
      assert(far.labels.some((l) => l.id === r.id && l.care !== null) || far.marks.some((m) => m.id === r.id) || far.labels.some((l) => l.id === r.id && l.quiet), `care of ${r.id} is not shown`);
    }
    noOverlap(far);
  }
  const one = index.regions.get(big.top[0]);
  const near = M.frameOf(index, { x: one.x, y: one.y, s: 380 / one.r }, desk, deps(session));
  assert(near.lands.some((r) => r.depth === 1), 'subregions appear nearer');
  return `${near.lands.length} lands`;
});

check('labels never lie over one another, at every zoom', () => {
  let most = 0;
  for (const s of [0.05, 0.1, 0.2, 0.4, 0.62, 0.8, 1.2, 1.7]) for (const size of [phone, desk]) {
    const c = M.fit(smallIndex.bounds, size);
    most = Math.max(most, noOverlap(M.frameOf(smallIndex, { x: c.x, y: c.y, s }, size, deps(smallSession))));
  }
  return `most ${most} labels`;
});

check('labels keep off what is told to stay free', () => {
  const keep = [{ x: 0, y: 0, w: desk.w / 2, h: desk.h }];
  const frame = M.frameOf(smallIndex, M.fit(smallIndex.bounds, desk), desk, { ...deps(smallSession), keep });
  for (const l of [...frame.labels, ...frame.names]) assert(!crossing(l.box, keep[0]));
});

check('a tap finds the tower under it', () => {
  for (const t of [...small.towers.values()].slice(0, 10)) {
    assert.equal(M.towerNear(smallIndex, t.x + 12, t.y - 9, 30), t.id);
    assert(M.onLand(smallIndex.regions.get(t.region), t.x, t.y), 'on the land of its region');
  }
  assert.equal(M.towerNear(smallIndex, smallIndex.bounds.x1 + 5000, 0, 30), null);
});

check('the chosen entrance is the one with the least missing', () => {
  const two = [...small.towers.values()].find((t) => t.entrances.length === 2);
  if (two === undefined) return 'no such tower here';
  const won = new Set(two.entrances[1].needs);
  const open = (id) => won.has(id), needs = M.needsBy(small, two.id, M.fewest(small, two.id, open), open);
  assert.deepEqual(needs.chosen, two.entrances[1].needs);
  assert.equal(needs.missing.length, 0);
  assert.equal(M.freeOf(small, two.id, open), two.entrances[1].needs.length);
  assert.equal(M.freeOf(small, two.id, () => false), two.entrances.some((e) => e.needs.length === 0) ? 0 : null);
});

check('text keeps 4.5 : 1 on its ground, at every hour, light and dark', () => {
  let least = 99;
  const lights = [['light', 12], ['dark', 0], ...Array.from({ length: 96 }, (_, i) => ['day', i / 4])];
  for (const [light, hour] of lights) {
    const c = M.textColours(M.orbisPalette(light, hour));
    for (const colour of [c.ink, c.soft]) { const k = M.contrast(colour, c.halo); least = Math.min(least, k); assert(k >= M.READABLE, `${light} ${hour}: ${k.toFixed(2)}`); }
  }
  return `least ${least.toFixed(2)}`;
});

check('a name at the edge of its land lies on no coastline', () => {
  let seen = 0;
  for (const s of [0.1, 0.15, 0.2, 0.3, 0.45, 0.6]) for (const size of [phone, desk]) {
    const region = smallIndex.regions.get(small.top[0]);
    const cam = { x: region.x, y: region.y, s };
    const frame = M.frameOf(smallIndex, cam, size, deps(smallSession));
    for (const l of frame.labels.filter((x) => x.quiet)) {
      const [x0, y0] = M.toWorld(cam, size, l.box.x, l.box.y);
      const [x1, y1] = M.toWorld(cam, size, l.box.x + l.box.w, l.box.y + l.box.h);
      assert(M.offCoast(frame.lands, { x0, y0, x1, y1 }, s, 3 / s), `${l.title} at zoom ${s}`);
      seen += 1;
    }
  }
  assert(seen > 0, 'no such name was drawn');
  return `${seen} names`;
});

check('a tower body stands at least 3 : 1 off every land, at every hour and level', () => {
  let least = 99;
  const lights = [['light', 12], ['dark', 0], ...Array.from({ length: 96 }, (_, i) => ['day', i / 4])];
  const regions = [0, 1, 2].flatMap((depth) => Array.from({ length: 40 }, (_, i) => ({ id: `${depth}-${i}`, depth, seed: i / 40 })));
  for (const [light, hour] of lights) {
    const c = M.coloursOf(M.orbisPalette(light, hour));
    for (const region of regions) for (const body of c.bodies) {
      const k = M.contrast(body, c.landRgb(region));
      least = Math.min(least, k);
      assert(k >= 3, `${light} ${hour}: ${k.toFixed(2)}`);
    }
  }
  return `least ${least.toFixed(2)}`;
});

check('a small world: no name over a tower, towers one can press, three places to begin', () => {
  const few = makeWorld(M.placeNew, { towers: 17, continents: 5, subs: 1 });
  const index = M.mapIndex(few);
  const d = { ...deps(makeSession(few, { fresh: true })), beginWords: 'You can begin here' };
  const told = [];
  for (const size of [phone, desk]) {
    const whole = M.fit(index.bounds, size);
    for (const s of [whole.s, whole.s * 1.5, 0.5, 0.8, 1.2]) {
      const cam = { x: whole.x, y: whole.y, s };
      const frame = M.frameOf(index, cam, size, d);
      noOverlap(frame);
      assert(frame.tier !== 'land' && frame.radius >= 12, `towers 24 px at every zoom: ${frame.tier} ${frame.radius} at ${s.toFixed(3)}`);
      const spots = frame.towers.map((i) => frame.on(i));
      for (let a = 0; a < spots.length; a += 1) for (let b = a + 1; b < spots.length; b += 1) assert(Math.hypot(spots[a][0] - spots[b][0], spots[a][1] - spots[b][1]) >= 23.5, `towers overlap at ${s.toFixed(3)}`);
      for (const i of frame.towers) {
        const [x, y] = frame.on(i);
        const body = { x: x - frame.radius, y: y - frame.radius, w: frame.radius * 2, h: frame.radius * 2 };
        for (const l of [...frame.labels, ...frame.names, ...(frame.caption ? [frame.caption] : [])]) assert(!crossing(l.box, body), `${l.title ?? l.text} covers a tower at ${s.toFixed(2)}`);
      }
      assert(frame.begin.length <= 3);
      if (s === whole.s) {
        assert(frame.towers.length === 17, 'the first view shows the towers');
        assert(frame.begin.length > 0 && frame.caption !== null, 'where to begin');
        assert(frame.labels.length === 5, `every region keeps its name: ${frame.labels.length}`);
        told.push(`${size === desk ? 'desk' : 'phone'} ${frame.names.length} names, ${frame.labels.length} regions`);
      }
    }
  }
  return told.join('; ');
});

/* The sample world (`templates/orbis/sample`), through the real import plan. */
const samples = [];
try {
  const kit = await import('./orbis-import-kit.mjs');
  const folder = new URL('../../templates/orbis/sample/', import.meta.url);
  const docs = [];
  for (const name of (await readdir(folder)).filter((n) => n.endsWith('.json')).sort()) docs.push(...[JSON.parse(await readFile(new URL(name, folder), 'utf8'))].flat());
  let daylight = kit.start('base', 'daylight');
  for (const d of docs.filter((x) => x.collection === 'daylight')) daylight = (await kit.importInto([daylight], [d])).layer;
  let studio = kit.start('upper', 'studio', { library: 'base', state: daylight.world.data.state });
  for (const d of docs.filter((x) => x.collection === 'studio')) studio = (await kit.importInto([daylight, studio], [d])).layer;
  samples.push(['sample base', kit.stateOf([daylight]).world], ['sample layer', kit.stateOf([daylight, studio]).world]);
} catch (e) { failed += 1; console.log(`FAIL the sample world could not be read: ${e.message}`); }

check('from afar every tower lies on its land, apart from the others, and no name leaves the picture (390 and 320 px)', () => {
  const told = [];
  const worlds = [['17 towers', makeWorld(M.placeNew, { towers: 17, continents: 5, subs: 1 })], ...samples];
  for (const [name, world] of worlds) {
    const index = M.mapIndex(world);
    for (const size of [{ w: 356, h: 668 }, { w: 286, h: 548 }, desk]) {
      const cam = M.fit(index.bounds, size);
      const frame = M.frameOf(index, cam, size, { ...deps(makeSession(world, { fresh: true })), words: (w) => (typeof w === 'string' ? w : w?.en ?? 'Some tower'), beginWords: 'You can begin here' });
      const spots = [];
      for (const i of frame.towers) {
        const [x, y] = frame.on(i);
        const [wx, wy] = M.toWorld(cam, size, x, y);
        let region = index.regions.get(world.towers.get(index.ids[i]).region);
        /* The land one sees: that of the region, or of the one around it while that has not opened. */
        while (region.parent !== null && !frame.lands.some((l) => l.id === region.id)) region = index.regions.get(region.parent);
        /* The painted land reaches at least to here. */
        assert(region.land.some((c) => { const { pad, wave } = M.coastOf(region, c.r, cam.s); return Math.hypot(wx - c.x, wy - c.y) <= c.r + pad - wave - 11 / cam.s; }), `${name}, ${size.w}: ${index.ids[i]} stands in the sea`);
        spots.push([x, y]);
      }
      if (index.ids.length <= M.SMALL_WORLD) for (let a = 0; a < spots.length; a += 1) for (let b = a + 1; b < spots.length; b += 1) assert(Math.hypot(spots[a][0] - spots[b][0], spots[a][1] - spots[b][1]) >= 23, `${name}, ${size.w}: towers overlap`);
      for (const l of [...frame.names, ...(frame.caption ? [frame.caption] : []), ...frame.labels]) assert(l.box.x >= 0 && l.box.x + l.box.w <= size.w, `${name}, ${size.w}: "${l.text ?? l.title}" leaves the picture`);
    }
    told.push(`${name}: ${index.ids.length}`);
  }
  return told.join(', ');
});

check('a number of 1,000 and more is shortened in the language', () => {
  assert.equal(M.shortCount(999, 'en-GB', (n) => `${n}k`), '999');
  assert.equal(M.shortCount(1001, 'en-GB', (n) => `${n}k`), '1.0k');
  assert.equal(M.shortCount(16667, 'de-DE', (n) => `${n} Tsd.`), '16,6 Tsd.');
});

check('the camera stays within its limits', () => {
  const world = smallIndex.bounds;
  for (const size of [phone, desk]) {
    assert(M.clamp({ x: 0, y: 0, s: 99 }, world, size).s <= M.MAX_S);
    assert(M.clamp({ x: 0, y: 0, s: 1e-9 }, world, size).s >= M.minS(world, size) - 1e-12);
    const far = M.clamp({ x: 1e9, y: -1e9, s: 0.5 }, world, size);
    assert(far.x <= world.x1 + size.w / 2 / far.s && far.y === world.y0);
    assert(Number.isFinite(M.clamp({ x: NaN, y: NaN, s: NaN }, world, size).x));
    /* The point under the finger stays under the finger. */
    const cam = M.fit(world, size);
    const before = M.toWorld(cam, size, 100, 200);
    const next = M.zoomAt(cam, size, 100, 200, 1.4, world);
    const after = M.toWorld(next, size, 100, 200);
    assert(Math.hypot(before[0] - after[0], before[1] - after[1]) < 1e-6);
    const fitted = M.fit(world, size, { right: 0, bottom: size.h * 0.4 });
    assert(M.toScreen(fitted, size, 0, world.y1)[1] <= size.h * 0.6 + 0.5, 'the fit keeps off the sheet');
  }
});

check('the glide of W1 ends where it goes, within 900 ms', () => {
  const a = { x: 0, y: 0, s: 0.02 }; const b = { x: 20000, y: -9000, s: 1 };
  assert(M.glideMs(a, b, desk) <= 900 && M.glideMs(a, a, desk) === 700);
  assert.deepEqual(M.glideAt(a, b, 1), b);
  assert.deepEqual(M.glideAt(a, b, 0).s, a.s);
  let last = a.s;
  for (let k = 0.1; k <= 1; k += 0.1) { const at = M.glideAt(a, b, k); assert(at.s >= last - 1e-12); last = at.s; }
});

check('100,000 towers: index and first picture, and panning', () => {
  const started = performance.now();
  const huge = makeWorld(M.placeNew, { towers: 100000, continents: 6, subs: 12 });
  const made = performance.now() - started;
  const session = makeSession(huge);
  for (const id of huge.top) session.region(id);
  const d = deps(session);
  const ms = (fn) => { const at = performance.now(); const out = fn(); return [performance.now() - at, out]; };
  const [first, ] = ms(() => { const index = M.mapIndex(huge); M.frameOf(index, M.fit(index.bounds, desk), desk, d); });
  const index = M.mapIndex(huge);
  const lines = [];
  let worst = 0;
  const some = index.regions.get(huge.top[0]);
  for (const [name, size] of [['desk', desk], ['4k', { w: 2560, h: 1300 }], ['phone', phone]]) {
    for (const s of [M.fit(index.bounds, size).s, 0.04, 0.075, 0.1, 0.2, 0.4, 0.7, 1.5]) {
      const t = towerAt(index, some);
      const times = [];
      let frame;
      for (let i = 0; i < 40; i += 1) { const [took, out] = ms(() => M.frameOf(index, { x: t.x + i * 7 / s, y: t.y, s }, size, d)); times.push(took); frame = out; }
      assert(frame.towers.length <= M.MOST, `${frame.towers.length} towers in one picture`);
      assert(frame.labels.length + frame.names.length + frame.lands.length < 1500);
      noOverlap(frame);
      times.sort((a, b) => a - b);
      worst = Math.max(worst, times[20]);
      if (name === 'desk') lines.push(`s=${s.toFixed(3)} ${frame.tier} ${frame.towers.length} towers ${times[20].toFixed(1)} ms`);
    }
  }
  console.log(`     ${lines.join('\n     ')}`);
  assert(first < 200, `first picture ${first.toFixed(0)} ms`);
  assert(worst < 16, `a picture while panning ${worst.toFixed(1)} ms`);
  return `made in ${Math.round(made)} ms; index + first picture ${first.toFixed(0)} ms; slowest median picture ${worst.toFixed(1)} ms (without drawing), ${cpus()[0].model.trim()}`;
});

function towerAt(index, region) {
  let at = region;
  while (at.regions.length > 0) at = index.regions.get(at.regions[0]);
  return { x: at.x, y: at.y };
}

/* -- Only a part of the world is chosen (`run/chosen.ts`, `choiceSigns.ts`) ---------------------------------------------------- */

const NO_MARK = { part: false, waits: false, along: false, grown: false, lit: false };
/** The first continent is there but for one tower, one of it waits; the second is grey. */
const partOf = (world) => {
  const inTop = (id, top) => { for (let at = world.towers.get(id).region; at !== null; at = world.regions.get(at).parent) if (at === top) return true; return false; };
  const mine = [...world.towers.keys()].filter((id) => inTop(id, world.top[0])), hidden = mine[0], waits = mine.find((id) => id !== hidden);
  const shown = new Set(mine.filter((id) => id !== hidden));
  const full = new Set(); for (const id of shown) for (let at = world.towers.get(id).region; at !== null; at = world.regions.get(at).parent) full.add(at);
  return { hidden, waits, shown, part: { there: (id) => shown.has(id), empty: (id) => !full.has(id), mark: (id) => (id === waits ? { ...NO_MARK, waits: true } : null) } };
};
check('a choice: only its towers are in the picture, at every zoom; grey land carries its name and no number', () => {
  const { shown, hidden, waits, part } = partOf(small), own = { ...deps(smallSession), beginWords: 'Begin' };
  let seen = 0;
  for (const s of [0.05, 0.12, 0.3, 1]) for (const top of small.top) {
    const cam = { x: smallIndex.regions.get(top).x, y: smallIndex.regions.get(top).y, s }, frame = M.frameOf(smallIndex, cam, desk, { ...own, part });
    for (const i of frame.towers) { assert(shown.has(smallIndex.ids[i]), 'a hidden tower is drawn'); seen += 1; }
    assert(frame.names.every((n) => shown.has(n.id)));
    assert(!frame.begin.includes(waits), 'one cannot begin with a tower that waits');
    for (const l of frame.labels.filter((x) => part.empty(x.id))) assert.deepEqual([l.count, l.care, l.question.length], [null, null, 0]);
    assert(frame.marks.every((m) => !part.empty(m.id)));
    noOverlap(frame);
    assert.deepEqual(JSON.stringify(M.frameOf(smallIndex, cam, desk, { ...own, part: null })), JSON.stringify(M.frameOf(smallIndex, cam, desk, own)));
  }
  assert(seen > 0);
  const at = small.towers.get(hidden);
  assert.equal(M.towerNear(smallIndex, at.x, at.y, 40), hidden);
  assert.notEqual(M.towerNear(smallIndex, at.x, at.y, 40, part.there), hidden, 'a hidden tower can be pressed');
});
check('its signs differ by their shape, near and far, never by colour alone', () => {
  const drawn = (kind, r) => {
    const calls = [], ctx = new Proxy({}, { get: (_, name) => (...a) => { calls.push([name, ...a.map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : ''))].join(' ')); }, set: () => true });
    const list = [{ x: 0, y: 0, mark: { ...NO_MARK, [kind]: true } }], c = {};
    M.behind(ctx, list, r, c); if (kind === 'waits') M.waiting(ctx, list, r, c); M.before(ctx, list, r, c);
    return calls.join('|');
  };
  for (const [r, kinds] of [[12, ['part', 'waits', 'along', 'grown']], [3, ['part', 'waits', 'along']]]) {
    const all = kinds.map((k) => drawn(k, r));
    assert(all.every((d) => d !== '') && new Set(all).size === kinds.length);
  }
});

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
