/**
 * 2026-12-19 (owner) — THE ONE LABEL AND THE HOVER OUTLINE of the map, without a browser (pure parts; the DOM side — one `.rg-hint`
 * at most, no names drawn on the canvas or the 3D stage — is checked in the round-3 screenshot run).
 *   tooltip: next to the pointer (+ TIP_OFFSET px), flipped inside the stage, above the finger on touch; never more than one;
 *   switch: no hover → no label; hovering a region → exactly that one; a pointer running along a border does not flip-flop
 *           (a new thing takes over only after TIP_HOLD_MS under the pointer); a tap switches at once;
 *   outline: the hovered region's / tower's border from the arc graph — closed (every vertex met an even number of times), the
 *            same arcs as the borders, none for Start or the sea.
 *
 *   node scripts/app-wm-tip-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-tip-'));
const entry = `
export * as Tip from './regions/rgTip';
export * as Ol from './regions/rgOutline';
import { generatedWorld } from './wmFixtures';
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { rgInputOf, pathTo } from './regions/rgBuild';
import { islandFresh } from './regions/rgIsland';
import { readMapHints } from './regions/rgHints';
export function island() {
  const raw = generatedWorld({ places: 120, stories: 4, seed: 11 });
  const w = readWorld(raw);
  const ids = [...w.places.keys()];
  const third = Math.floor(ids.length / 3);
  const hints = readMapHints({ regions: [{ name: 'A', towers: ids.slice(0, third), regions: [{ name: 'A1', towers: ids.slice(0, 15) }, { name: 'A2', towers: ids.slice(15, third) }] }, { name: 'B', towers: ids.slice(third, 2 * third) }, { name: 'C', towers: ids.slice(2 * third) }] });
  const isl = islandFresh(w, linesOf(w, raw.flows), rgInputOf(w, () => undefined, hints), []);
  return { isl, pathOf: (leaf) => pathTo(isl.map, leaf) };
}
`;
await build({
  stdin: { contents: entry, resolveDir: resolve('src/app/cogita/worldmap'), loader: 'ts', sourcefile: 'tip-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'tip.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'tip.js')).href);
const { Tip, Ol } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);

/* -- Placement ------------------------------------------------------------------------------------------------------------------ */
const O = Tip.TIP_OFFSET;
same('tooltip: right of and below the mouse by TIP_OFFSET', Tip.tipPlace(100, 80, 120, 30, 800, 600, false), [100 + O, 80 + O]);
same('tooltip: flipped left / up near the stage\'s right and bottom edges', Tip.tipPlace(760, 590, 120, 30, 800, 600, false), [760 - O - 120, 590 - O - 30]);
same('tooltip: on touch centred above the finger', Tip.tipPlace(400, 300, 120, 30, 800, 600, true), [340, 300 - Tip.TIP_FINGER - 30]);
same('tooltip: on touch at the top edge, below the finger', Tip.tipPlace(400, 20, 120, 30, 800, 600, true), [340, 20 + Tip.TIP_FINGER]);
{
  /* Following the pointer: the position moves with it 1:1 (no jumps), the size is the element's own (never reflowed by moving). */
  let jumps = 0, prev = null;
  for (let x = 100; x < 500; x += 7) { const p = Tip.tipPlace(x, 200, 120, 30, 800, 600, false); if (prev !== null && Math.abs(p[0] - prev[0] - 7) > 0) jumps += 1; prev = p; }
  check('tooltip: follows the mouse 1:1 while inside the stage (no jumps)', jumps === 0, `${jumps}`);
}

/* -- The switch -------------------------------------------------------------------------------------------------------------- */
{
  const s = new Tip.TipSwitch();
  same('switch: no hover → no label', s.offer('', 0).shown, '');
  same('switch: hovering a region → exactly that one at once', s.offer('region:A', 10).shown, 'region:A');
  /* Along a border: A and B alternate every 16 ms (sub-pixel raster flicker) for a second — the label stays A. */
  let flips = 0, last = 'region:A';
  for (let t = 20; t < 1020; t += 16) { const k = Math.floor(t / 16) % 2 === 0 ? 'region:B' : 'region:A'; const o = s.offer(k, t); if (o.shown !== last) { flips += 1; last = o.shown; } }
  check('switch: a pointer running along a border does not flip-flop (A/B every 16 ms for 1 s: 0 switches)', flips === 0, `${flips}`);
  const o1 = s.offer('region:B', 2000), o2 = s.offer('region:B', 2000 + Tip.TIP_HOLD_MS - 1), o3 = s.offer('region:B', 2000 + Tip.TIP_HOLD_MS + 1);
  same('switch: clearly inside the new one (TIP_HOLD_MS) → it takes over; before that a wait is given', [o1.shown, o1.wait > 0, o2.shown, o3.shown], ['region:A', true, 'region:A', 'region:B']);
  const o4 = s.offer('', 3000), o5 = s.offer('', 3000 + Tip.TIP_HOLD_MS + 1);
  same('switch: leaving everything hides the label after the same hold', [o4.shown, o5.shown], ['region:B', '']);
  same('switch: a tap switches at once', s.force('tower:p1'), 'tower:p1');
  same('switch: target keys', [Tip.tipKey(null), Tip.tipKey({ kind: 'region', key: 'r:a' }), Tip.tipKey({ kind: 'tower', id: 'p1' })], ['', 'region:r:a', 'tower:p1']);
}

/* -- The outline ------------------------------------------------------------------------------------------------------------- */
{
  const { isl, pathOf } = X.island();
  const F = isl.fields;
  const closed = (lines) => {
    const deg = new Map();
    const key = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
    for (const p of lines) for (const k of [key(p[0], p[1]), key(p[p.length - 2], p[p.length - 1])]) deg.set(k, (deg.get(k) ?? 0) + 1);
    return [...deg.values()].every((d) => d % 2 === 0);
  };
  const arcSet = new Set(F.arcs.map((a) => a.points));
  let bad = [];
  for (const n of isl.map.nodes.values()) {
    const ls = Ol.outlineOf(F, `region:${n.key}`, pathOf);
    if (ls.length === 0 || !closed(ls) || !ls.every((p) => arcSet.has(p))) bad.push(n.key);
  }
  check(`outline: every region (${isl.map.nodes.size}) and sub-region has a closed outline made of the arc graph's own arcs`, bad.length === 0, bad.join(' '));
  const hubOl = Ol.outlineOf(F, `hub:${[...isl.map.nodes.keys()][0]}`, pathOf), regOl = Ol.outlineOf(F, `region:${[...isl.map.nodes.keys()][0]}`, pathOf);
  check('outline: a hub outlines its region (the same arcs)', hubOl.length === regOl.length && hubOl.every((p, i) => p === regOl[i]));
  const t0 = F.towers[0];
  const tl = Ol.outlineOf(F, `tower:${t0}`, pathOf);
  check(`outline: a tower's field (${t0}) — closed, ${tl.length} arcs`, tl.length > 0 && closed(tl));
  same('outline: none for Start, the sea, a route or nothing', [Ol.outlineOf(F, 'hub:~start', pathOf).length, Ol.outlineOf(F, 'route:x', pathOf).length, Ol.outlineOf(F, '', pathOf).length], [0, 0, 0]);
  same('outline: fades in over OUTLINE_FADE_MS (120 ms), at once without motion', [Ol.outlineAlpha(0, true), Ol.outlineAlpha(60, true), Ol.outlineAlpha(200, true), Ol.outlineAlpha(0, false)], [0, 0.5, 1, 1]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
