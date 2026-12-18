/**
 * 2026-12-18 — SPACES AND LAYOUTS OF THE SCENE MODULE (`pages/motion/scene/layout.ts`, spec C4.4), measured without a browser:
 *   ring (8 stations, 3 inputs + 2 outputs outside), strip straight and circular with 3 nesting levels, grid 4×4,
 *   layered flow (12-node DAG: no overlaps, few crossings, routes clear of boxes; a cycle broken), radial concept map,
 *   tree, levels, layers, pins, stability after a small edit (add a node, remove an edge, widen a label), determinism,
 *   tolerance of bad input.
 */

import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-layout-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}pages/motion/scene/layout';
export { settleLine } from '${app}pages/motion/scene/layoutGraph';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node',
  nodePaths: [join(process.cwd(), 'node_modules')],
  outfile: join(workspace, 'entry.mjs'), logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed++; console.log(`ok   ${label}`); };
const near = (a, b, eps, label) => assert.ok(Math.abs(a - b) <= eps, `${label}: ${a} vs ${b} (±${eps})`);
const issuesOf = (r, code) => r.issues.filter((s) => s.split(' ')[0] === code);
const noIssues = (r, codes, label) => { for (const c of codes) assert.deepEqual(issuesOf(r, c), [], `${label}: ${c}`); };
const rectOf = (p) => ({ x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h });
const boxesOverlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
const segHitsRect = (p, q, r) => {
  // sample the segment; enough for a check
  for (let i = 1; i < 40; i++) {
    const t = i / 40, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
    if (x > r.x + 0.5 && x < r.x + r.w - 0.5 && y > r.y + 0.5 && y < r.y + r.h - 0.5) return true;
  }
  return false;
};
const routeHitsBoxes = (r, edges, keys) => {
  const bad = [];
  edges.forEach((e, i) => {
    const pts = r.edges[keys[i]]?.points ?? [];
    for (const [id, p] of Object.entries(r.at)) {
      if (id === e.a || id === e.b || p.rect || p.arc) continue;
      for (let s = 0; s + 1 < pts.length; s++) if (segHitsRect(pts[s], pts[s + 1], rectOf(p))) { bad.push(`${keys[i]} through ${id}`); break; }
    }
  });
  return bad;
};

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const L = m.layoutScene;

  /* -- settleLine: exact ordered placement ------------------------------------------------------------------------ */
  {
    const p = m.settleLine([0, 5, 30], [1, 1, 1], [10, 10]);
    near(p[0], -2.5, 1e-9, 'pooled left'); near(p[1], 7.5, 1e-9, 'pooled right'); near(p[2], 30, 1e-9, 'untouched');
    const q = m.settleLine([0, 5], [1e9, 1], [10]);
    near(q[0], 0, 1e-6, 'heavy stays'); near(q[1], 10, 1e-6, 'light moves');
    ok('settleLine: only violators move, weights decide who gives way');
  }

  /* -- ring: Calvin-like cycle ------------------------------------------------------------------------------------ */
  const ringNodes = [
    ...['RuBP', '3-PGA', '1,3-BPG', 'G3P', 'F6P', 'Ru5P', 'X5P', 'S7P'].map((id) => ({ id, w: 46, h: 16 })),
    { id: 'CO2', w: 30, h: 16 }, { id: 'ATP', w: 30, h: 16 }, { id: 'NADPH', w: 46, h: 16 },
    { id: 'cukier', w: 46, h: 16 }, { id: 'ADP', w: 30, h: 16 }
  ];
  const st = ringNodes.slice(0, 8).map((n) => n.id);
  const ringEdges = [
    ...st.map((a, i) => ({ a, b: st[(i + 1) % 8] })),
    { a: 'CO2', b: 'RuBP' }, { a: 'ATP', b: '3-PGA' }, { a: 'NADPH', b: '1,3-BPG' }, { a: 'G3P', b: 'cukier' }, { a: 'Ru5P', b: 'ADP' }
  ];
  const ringSpace = { kind: 'ring', box: { x: 0, y: 0, w: 340, h: 340 }, gap: 10 };
  {
    const r = L(ringSpace, ringNodes, ringEdges);
    noIssues(r, ['overlap', 'outside', 'edge.throughNode'], 'ring');
    const { cx, cy, r: R } = r.ring;
    near(cx, 170, 1e-6, 'ring centre x'); near(cy, 170, 1e-6, 'ring centre y');
    st.forEach((id, i) => {
      const p = r.at[id];
      near(Math.hypot(p.x - cx, p.y - cy), R, 0.01, `${id} on the ring`);
      const want = -90 + 45 * i;
      near(((p.angle - want) % 360 + 360) % 360 > 180 ? ((p.angle - want) % 360 + 360) % 360 - 360 : ((p.angle - want) % 360 + 360) % 360, 0, 0.01, `${id} evenly spaced`);
      assert.equal(p.role, 'station');
    });
    for (const [sat, station, role] of [['CO2', 'RuBP', 'input'], ['ATP', '3-PGA', 'input'], ['NADPH', '1,3-BPG', 'input'], ['cukier', 'G3P', 'output'], ['ADP', 'Ru5P', 'output']]) {
      const p = r.at[sat], s = r.at[station];
      assert.equal(p.role, role, `${sat} is an ${role}`);
      const box = rectOf(p);
      const nearestX = Math.max(box.x, Math.min(cx, box.x + box.w)), nearestY = Math.max(box.y, Math.min(cy, box.y + box.h));
      assert.ok(Math.hypot(nearestX - cx, nearestY - cy) > R + 5, `${sat}: its whole box lies outside the ring`);
      const da = Math.abs(((Math.atan2(p.y - cy, p.x - cx) - Math.atan2(s.y - cy, s.x - cx)) * 180) / Math.PI);
      assert.ok(Math.min(da, 360 - da) < 30, `${sat} stands next to ${station} (${da.toFixed(1)}°)`);
    }
    // neighbouring stations are joined along the ring: every point of the route lies on the circle
    for (const p of r.edges['RuBP->3-PGA'].points.slice(1, -1)) near(Math.hypot(p[0] - cx, p[1] - cy), R, 0.01, 'arc point on the ring');
    ok(`ring: 8 stations evenly on a circle (R ${R.toFixed(1)}), 3 inputs + 2 outputs outside next to their stations, arcs between stations`);
  }

  /* -- strip with three nesting levels ---------------------------------------------------------------------------- */
  const stripNodes = [
    { id: 'eonA', from: 0, to: 100, w: 30, h: 12 }, { id: 'eonB', from: 100, to: 300, w: 30, h: 12 },
    { id: 'eraA1', parent: 'eonA', from: 0, to: 100, w: 30, h: 12 },
    { id: 'eraB1', parent: 'eonB', from: 100, to: 180, w: 30, h: 12 }, { id: 'eraB2', parent: 'eonB', from: 180, to: 250, w: 30, h: 12 },
    { id: 'eraB3', parent: 'eonB', from: 250, to: 300, w: 30, h: 12 },
    { id: 'perB31', parent: 'eraB3', from: 250, to: 265, w: 14, h: 12 }, { id: 'perB32', parent: 'eraB3', from: 265, to: 280, w: 14, h: 12 },
    { id: 'perB33', parent: 'eraB3', from: 280, to: 300, w: 14, h: 12 },
    { id: 'event', value: 150, w: 40, h: 12 }, { id: 'event2', value: 160, w: 40, h: 12 }
  ];
  {
    const r = L({ kind: 'strip', box: { x: 10, y: 10, w: 320, h: 120 }, gap: 8 }, stripNodes, []);
    noIssues(r, ['overlap', 'outside', 'section.outsideParent', 'fit'], 'strip');
    for (const n of stripNodes.filter((n) => n.parent)) {
      const c = r.at[n.id].rect, p = r.at[n.parent].rect;
      assert.ok(c.x >= p.x - 1e-6 && c.x + c.w <= p.x + p.w + 1e-6, `${n.id} lies inside ${n.parent} along the axis`);
      near(c.y, p.y + p.h, 1e-6, `${n.id} lies in the band under ${n.parent}`);
      assert.equal(r.at[n.id].layer, r.at[n.parent].layer + 1);
    }
    near(r.at.eonB.rect.x, 10 + 320 / 3, 1e-3, 'axis position of 100 on 0..300');
    const e1 = r.at.event, e2 = r.at.event2;
    assert.ok(e1.y > r.at.perB31.rect.y + r.at.perB31.rect.h, 'points under the bands');
    assert.ok(!boxesOverlap(rectOf(e1), rectOf(e2)), 'close points on separate lanes');
    const bad = L({ kind: 'strip', box: { x: 0, y: 0, w: 300, h: 100 } }, [...stripNodes, { id: 'wrong', parent: 'eraA1', from: 90, to: 120 }], []);
    assert.ok(issuesOf(bad, 'section.outsideParent').includes('section.outsideParent wrong'), 'a section leaving its parent is reported');
    const down = L({ kind: 'strip', direction: 'down', box: { x: 0, y: 0, w: 160, h: 400 }, gap: 8 }, stripNodes, []);
    noIssues(down, ['overlap', 'outside', 'section.outsideParent'], 'strip down');
    assert.ok(down.at.eraB1.rect.x >= down.at.eonB.rect.x + down.at.eonB.rect.w - 1e-6, 'down: levels as columns');
    ok('strip straight: eon/era/period as stacked bands, children inside parents, points on lanes, down as columns, a stray section reported');
  }
  {
    const r = L({ kind: 'strip', circular: true, box: { x: 0, y: 0, w: 340, h: 340 }, gap: 8 }, stripNodes, []);
    noIssues(r, ['overlap', 'outside', 'section.outsideParent'], 'circular strip');
    for (const n of stripNodes.filter((n) => n.parent)) {
      const c = r.at[n.id].arc, p = r.at[n.parent].arc;
      assert.ok(c.a0 >= p.a0 - 1e-6 && c.a1 <= p.a1 + 1e-6, `${n.id} inside the angle of ${n.parent}`);
      near(c.r0, p.r1, 1e-6, `${n.id} on the ring outside ${n.parent}`);
    }
    near(r.at.eonA.arc.a0, -90, 1e-6, 'the axis starts at the top');
    near(r.at.eonB.arc.a1, 270, 1e-6, 'and goes round once');
    const ev = r.at.event;
    assert.ok(Math.hypot(ev.x - 170, ev.y - 170) > r.ring.r, 'points outside the ring');
    ok('strip circular (plasmid ring): nested sections as concentric arcs inside their parents, points outside');
  }

  /* -- grid 4×4 ----------------------------------------------------------------------------------------------------- */
  {
    const alle = ['AB', 'Ab', 'aB', 'ab'];
    const nodes = [];
    alle.forEach((x, r) => alle.forEach((y, c) => nodes.push({ id: `${x}${y}`, row: r, col: c, w: 36, h: 14 })));
    const r = L({ kind: 'grid', rows: 4, cols: 4, box: { x: 0, y: 0, w: 320, h: 200 } }, nodes, []);
    noIssues(r, ['overlap', 'outside', 'fit', 'grid.cellTaken', 'grid.outside'], 'grid');
    near(r.at.ABAB.x, 40, 1e-6, 'cell (0,0) x'); near(r.at.ABAB.y, 25, 1e-6, 'cell (0,0) y');
    near(r.at.abab.x, 280, 1e-6, 'cell (3,3) x'); near(r.at.abab.y, 175, 1e-6, 'cell (3,3) y');
    assert.deepEqual(r.grid, { x: 0, y: 0, cw: 80, ch: 50, rows: 4, cols: 4 });
    const auto = L({ kind: 'grid', cols: 4, box: { x: 0, y: 0, w: 320, h: 200 } }, [{ id: 'h', row: 0, col: 0 }, { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], []);
    near(auto.at.d.y, 150, 1e-6, 'unplaced cells fill row by row'); near(auto.at.d.x, 40, 1e-6, 'd starts the second row'); near(auto.at.a.x, 120, 1e-6, 'a after the given cell');
    const clash = L({ kind: 'grid', rows: 2, cols: 2, box: { x: 0, y: 0, w: 100, h: 100 } }, [{ id: 'p', row: 0, col: 0 }, { id: 'q', row: 0, col: 0 }], []);
    assert.equal(issuesOf(clash, 'grid.cellTaken').length, 1, 'two in one cell reported');
    ok('grid: 4×4 Punnett square in cell centres; free cells filled row by row; a taken cell reported');
  }

  /* -- flow: a 12-node DAG -------------------------------------------------------------------------------------------- */
  const dagNodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, w: 44 + (i % 3) * 8, h: 18 }));
  const dagEdges = [
    ['n0', 'n1'], ['n0', 'n2'], ['n1', 'n3'], ['n1', 'n4'], ['n2', 'n5'], ['n2', 'n6'], ['n3', 'n7'], ['n4', 'n7'],
    ['n5', 'n8'], ['n6', 'n8'], ['n7', 'n9'], ['n8', 'n9'], ['n9', 'n10'], ['n0', 'n11'], ['n11', 'n10'], ['n4', 'n8']
  ].map(([a, b]) => ({ a, b }));
  const flowSpace = { kind: 'flow', box: { x: 0, y: 0, w: 340, h: 420 }, gap: 10 };
  {
    const r = L(flowSpace, dagNodes, dagEdges);
    noIssues(r, ['overlap', 'outside'], 'flow');
    for (const e of dagEdges) assert.ok(r.at[e.b].y > r.at[e.a].y, `${e.a}->${e.b} points down`);
    const keys = m.edgeKeys(dagEdges);
    assert.deepEqual(routeHitsBoxes(r, dagEdges, keys), [], 'no route passes through a box');
    for (const [i, e] of dagEdges.entries()) {
      const pts = r.edges[keys[i]].points, a = rectOf(r.at[e.a]), b = rectOf(r.at[e.b]);
      near(pts[0][1], a.y + a.h, 0.01, `${keys[i]} starts on the border of ${e.a}`);
      near(pts[pts.length - 1][1], b.y, 0.01, `${keys[i]} ends on the border of ${e.b}`);
    }
    const crossings = m.edgeCrossings(r, dagEdges);
    assert.ok(crossings <= 1, `few crossings (${crossings})`);
    assert.ok(r.crossings <= 1, `combinatorial crossings ${r.crossings}`);
    ok(`flow: 12-node DAG layered top-down, no overlaps, routes clear of boxes, ${crossings} geometric crossing(s)`);

    const right = L({ ...flowSpace, direction: 'right', box: { x: 0, y: 0, w: 640, h: 330 } }, dagNodes, dagEdges);
    noIssues(right, ['overlap'], 'flow right');
    for (const e of dagEdges) assert.ok(right.at[e.b].x > right.at[e.a].x, `${e.a}->${e.b} points right`);
    ok('flow right: layers left to right');

    const cyc = [{ a: 'T', b: 'H' }, { a: 'H', b: 'R' }, { a: 'R', b: 'T' }, { a: 'S', b: 'T' }, { a: 'R', b: 'R' }];
    const cr = L(flowSpace, ['S', 'T', 'H', 'R'].map((id) => ({ id, w: 40, h: 18 })), cyc);
    noIssues(cr, ['overlap', 'outside'], 'cycle');
    assert.deepEqual(cr.reversed, ['R->T'], 'one edge reversed to break the cycle');
    assert.ok(cr.edges['R->T'].points.length >= 2 && cr.edges['R->R'].points.length === 4, 'back edge and self-loop routed');
    const backward = cr.edges['R->T'].points;
    assert.ok(backward[0][1] > backward[backward.length - 1][1], 'the back edge still runs from R to T');
    ok('flow with a feedback loop: the cycle broken deterministically, the back edge drawn from its source, a self-loop');
  }

  /* -- radial concept map ----------------------------------------------------------------------------------------- */
  {
    const nodes = [{ id: 'Boże Narodzenie', w: 90, h: 18 }, ...['Zachód', 'Wschód', 'poczęcie', '9 miesięcy', 'Objawienie'].map((id) => ({ id, w: 60, h: 16 })),
      ...['25 III', '6 IV', '25 XII', '6 I', 'Trzech Króli', 'Zwiastowanie'].map((id) => ({ id, w: 44, h: 16 }))];
    const c = 'Boże Narodzenie';
    const edges = [[c, 'Zachód'], [c, 'Wschód'], [c, 'poczęcie'], [c, '9 miesięcy'], [c, 'Objawienie'], ['Zachód', '25 III'], ['Wschód', '6 IV'],
      ['poczęcie', 'Zwiastowanie'], ['9 miesięcy', '25 XII'], ['9 miesięcy', '6 I'], ['Objawienie', 'Trzech Króli'], ['25 III', '25 XII']].map(([a, b]) => ({ a, b }));
    const r = L({ kind: 'radial', box: { x: 0, y: 0, w: 340, h: 340 }, gap: 8 }, nodes, edges);
    noIssues(r, ['overlap', 'outside'], 'radial');
    near(r.at[c].x, 170, 1e-6, 'centre x'); near(r.at[c].y, 170, 1e-6, 'centre y');
    assert.equal(r.at[c].role, 'centre');
    const dist = (id) => Math.hypot(r.at[id].x - 170, r.at[id].y - 170);
    const ring1 = ['Zachód', 'Wschód', 'poczęcie', '9 miesięcy', 'Objawienie'].map(dist);
    const ring2 = ['25 III', '6 IV', '25 XII', '6 I', 'Trzech Króli', 'Zwiastowanie'].map(dist);
    assert.ok(Math.max(...ring1) < Math.min(...ring2), 'the second ring lies outside the first');
    near(Math.min(...ring1), Math.max(...ring1), 0.01, 'the first ring is a circle');
    ok('radial: concept map with the centre in the middle, rings by distance, no overlaps');
  }

  /* -- tree, levels, layers ------------------------------------------------------------------------------------------ */
  {
    const nodes = [{ id: 'r', w: 50, h: 18 }, { id: 'a', parent: 'r', w: 40, h: 18 }, { id: 'b', parent: 'r', w: 40, h: 18 }, { id: 'c', parent: 'r', w: 40, h: 18 },
      { id: 'a1', parent: 'a', w: 30, h: 18 }, { id: 'a2', parent: 'a', w: 30, h: 18 }, { id: 'c1', parent: 'c', w: 30, h: 18 }, { id: 'c2', parent: 'c', w: 30, h: 18 }, { id: 'c3', parent: 'c', w: 30, h: 18 }];
    const edges = nodes.filter((n) => n.parent).map((n) => ({ a: n.parent, b: n.id }));
    const r = L({ kind: 'tree', box: { x: 0, y: 0, w: 340, h: 240 }, gap: 10 }, nodes, edges);
    noIssues(r, ['overlap', 'outside', 'edge.throughNode'], 'tree');
    for (const n of nodes.filter((n) => n.parent)) assert.ok(r.at[n.id].y > r.at[n.parent].y, `${n.id} under ${n.parent}`);
    assert.ok(r.at.a.x < r.at.r.x && r.at.r.x < r.at.c.x, 'parent between its children');
    near(r.at.c.x, r.at.c2.x, 1e-6, 'parent over the middle child');
    assert.equal(r.edges['r->a'].points.length, 4, 'elbow route');
    ok('tree: levels from the root, parents over their children, elbow routes');
  }
  {
    const nodes = [{ id: 'P680', value: 0.9, w: 40, h: 14 }, { id: 'P680*', value: -0.8, w: 40, h: 14 }, { id: 'Pheo', value: -0.6, w: 40, h: 14 },
      { id: 'PQ', value: 0, w: 30, h: 14 }, { id: 'P700', value: 0.45, w: 40, h: 14 }, { id: 'P700*', value: -1.3, w: 40, h: 14 }, { id: 'Fd', value: -0.42, w: 30, h: 14 }];
    const r = L({ kind: 'levels', box: { x: 0, y: 0, w: 320, h: 260 }, gap: 8 }, nodes, []);
    noIssues(r, ['overlap', 'outside'], 'levels');
    assert.ok(r.at['P700*'].y > r.at.P680.y, 'lower values lower down');
    near(r.at['P700*'].y, 260 - 7, 1e-6, 'minimum at the bottom');
    const zr = L({ kind: 'levels', box: { x: 0, y: 0, w: 320, h: 260 } }, nodes.map((n, i) => ({ ...n, col: i < 3 ? 0 : 1 })), []);
    assert.ok(zr.at.P700.x > zr.at.P680.x, 'columns given by col');
    ok('levels: a vertical quantity axis, values to heights, columns packed or given');
  }
  {
    const nodes = [{ id: 'gleba', order: 0, value: 1, w: 40, h: 14 }, { id: 'piaskowiec', order: 1, value: 2, w: 60, h: 14 }, { id: 'łupek', order: 2, value: 1, w: 40, h: 14 },
      { id: 'granit', order: 3, value: 4, w: 40, h: 14 }, { id: 'żyła', parent: 'granit', w: 30, h: 14 }];
    const r = L({ kind: 'layers', box: { x: 0, y: 0, w: 300, h: 240 } }, nodes, []);
    noIssues(r, ['overlap', 'outside', 'fit'], 'layers');
    near(r.at.gleba.rect.h, 30, 1e-6, 'thickness by value'); near(r.at.granit.rect.y, 120, 1e-6, 'stacked from the top');
    assert.ok(r.at['żyła'].y > r.at.granit.rect.y && r.at['żyła'].y < r.at.granit.rect.y + r.at.granit.rect.h, 'a child inside its layer');
    ok('layers: top-down bands with thickness by value, children inside their layer');
  }

  /* -- pins ---------------------------------------------------------------------------------------------------------- */
  {
    const pinned = dagNodes.map((n) => (n.id === 'n7' ? { ...n, pin: { x: 300, y: 200 } } : n));
    const r = L(flowSpace, pinned, dagEdges);
    assert.deepEqual([r.at.n7.x, r.at.n7.y], [300, 200], 'flow: pinned node exactly at its pin');
    noIssues(r, ['overlap'], 'flow with a pin');
    const free = L(flowSpace, dagNodes, dagEdges);
    assert.ok(r.at.n3.x > free.at.n3.x, 'its neighbours lean towards the pin');
    const rr = L(ringSpace, ringNodes.map((n) => (n.id === 'G3P' ? { ...n, pin: { x: 20, y: 20 } } : n)), ringEdges);
    assert.deepEqual([rr.at.G3P.x, rr.at.G3P.y], [20, 20], 'ring: pinned station at its pin');
    noIssues(rr, ['overlap'], 'ring with a pin');
    const rad = L({ kind: 'radial', box: { x: 0, y: 0, w: 300, h: 300 } }, [{ id: 'c' }, { id: 'a', pin: { x: 150, y: 120 } }, { id: 'b' }], [{ a: 'c', b: 'a' }, { a: 'c', b: 'b' }]);
    assert.deepEqual([rad.at.a.x, rad.at.a.y], [150, 120], 'radial: pinned at its pin');
    noIssues(rad, ['overlap'], 'radial with a pin pushed into the centre');
    const free2 = L({ kind: 'free', box: { x: 0, y: 0, w: 300, h: 200 } }, [{ id: 'p', pin: { x: 100, y: 100 }, w: 40, h: 20 }, { id: 'q', pin: { x: 110, y: 105 }, w: 40, h: 20 }, { id: 'r', w: 40, h: 20 }], []);
    assert.deepEqual([free2.at.p.x, free2.at.q.x], [100, 110], 'free: pins never move');
    assert.equal(issuesOf(free2, 'overlap').length, 1, 'free: two pins on each other are reported, not moved');
    ok('pins: flow, ring, radial and free keep pinned elements exactly; the rest gives way; pin conflicts reported');
  }

  /* -- stability ----------------------------------------------------------------------------------------------------- */
  {
    const nodes = Array.from({ length: 15 }, (_, i) => ({ id: `s${i}`, w: 40 + (i % 4) * 6, h: 18 }));
    const edges = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [3, 7], [3, 8], [4, 9], [5, 9], [6, 10], [7, 11], [8, 11], [9, 12], [10, 13], [11, 14], [2, 5]]
      .map(([a, b]) => ({ a: `s${a}`, b: `s${b}` }));
    const space = { kind: 'flow', box: { x: 0, y: 0, w: 360, h: 460 }, gap: 10 };
    const base = L(space, nodes, edges);
    noIssues(base, ['overlap'], 'stability base');
    const moved = (a, b) => Object.keys(a.at).filter((id) => b.at[id] && Math.hypot(a.at[id].x - b.at[id].x, a.at[id].y - b.at[id].y) > 0.5);
    const EPS_MOVE = 0.5;

    // add one node: a new child of s6
    const plus = L(space, [...nodes, { id: 'new', w: 44, h: 18 }], [...edges, { a: 's6', b: 'new' }], base);
    noIssues(plus, ['overlap', 'outside'], 'after adding');
    const np = plus.at.new;
    const neighbourhood = new Set(['s6', 'new', ...Object.keys(plus.at).filter((id) => Math.abs(plus.at[id].y - np.y) < 1 && Math.abs(plus.at[id].x - np.x) < 120)]);
    const movedAdd = moved(base, plus);
    for (const id of movedAdd) assert.ok(neighbourhood.has(id), `adding moved ${id}, outside the neighbourhood`);
    const farMax = Math.max(0, ...Object.keys(base.at).filter((id) => !neighbourhood.has(id)).map((id) => Math.hypot(base.at[id].x - plus.at[id].x, base.at[id].y - plus.at[id].y)));
    assert.ok(farMax < EPS_MOVE, `far nodes moved ${farMax}`);
    const scratch = L(space, [...nodes, { id: 'new', w: 44, h: 18 }], [...edges, { a: 's6', b: 'new' }]);
    ok(`stability, add a node: ${movedAdd.length} nearby node(s) moved, far nodes ≤ ${farMax.toFixed(3)} (without previous: ${moved(base, scratch).length} moved)`);

    // remove one edge
    const minus = L(space, nodes, edges.filter((e) => !(e.a === 's2' && e.b === 's5')), base);
    const movedRemove = moved(base, minus);
    assert.deepEqual(movedRemove, [], 'removing an edge moves nothing');
    noIssues(minus, ['overlap'], 'after removing');
    const minusScratch = L(space, nodes, edges.filter((e) => !(e.a === 's2' && e.b === 's5')));
    ok(`stability, remove an edge: 0 nodes moved (without previous: ${moved(base, minusScratch).length})`);

    // widen one label
    const wide = L(space, nodes.map((n) => (n.id === 's5' ? { ...n, w: 110 } : n)), edges, base);
    noIssues(wide, ['overlap', 'outside'], 'after widening');
    const movedWide = moved(base, wide);
    for (const id of movedWide) near(wide.at[id].y, wide.at.s5.y, 0.01, `widening moved ${id}, not in the same layer`);
    ok(`stability, widen a label: only ${movedWide.length} node(s) in its own layer moved (${movedWide.join(', ')})`);

    // tree and radial also keep their old places
    const tnodes = [{ id: 'r' }, { id: 'a', parent: 'r' }, { id: 'b', parent: 'r' }, { id: 'a1', parent: 'a' }, { id: 'b1', parent: 'b' }, { id: 'b2', parent: 'b' }];
    const tspace = { kind: 'tree', box: { x: 0, y: 0, w: 340, h: 200 } };
    const t0 = L(tspace, tnodes, []);
    const t1 = L(tspace, [...tnodes, { id: 'a2', parent: 'a' }], [], t0);
    noIssues(t1, ['overlap'], 'tree after adding');
    for (const id of movedTree(t0, t1)) assert.ok(['a1', 'a2', 'b1', 'b2'].includes(id), `tree: ${id} moved`);
    function movedTree(a, b) { return moved(a, b); }
    const rnodes = [{ id: 'c' }, ...['a', 'b', 'd', 'e'].map((id) => ({ id }))];
    const redges = ['a', 'b', 'd', 'e'].map((b) => ({ a: 'c', b }));
    const rs = { kind: 'radial', box: { x: 0, y: 0, w: 300, h: 300 } };
    const q0 = L(rs, rnodes, redges);
    const q1 = L(rs, [...rnodes, { id: 'x' }], [...redges, { a: 'a', b: 'x' }], q0);
    assert.deepEqual(moved(q0, q1), [], 'radial: adding a leaf moves nothing old');
    noIssues(q1, ['overlap'], 'radial after adding');
    ok('stability: tree and radial keep old places after adding a node');
  }

  /* -- determinism and bad input ------------------------------------------------------------------------------------- */
  {
    const cases = [
      [ringSpace, ringNodes, ringEdges], [flowSpace, dagNodes, dagEdges], [{ kind: 'strip', circular: true, box: { x: 0, y: 0, w: 300, h: 300 } }, stripNodes, []],
      [{ kind: 'radial', box: { x: 0, y: 0, w: 300, h: 300 } }, dagNodes, dagEdges]
    ];
    for (const [s, n, e] of cases) assert.equal(JSON.stringify(L(s, n, e)), JSON.stringify(L(s, structuredClone(n), structuredClone(e))), `${s.kind}: same input, same output`);
    const weird = L({ kind: 'flow', box: { x: 0, y: 0, w: 0, h: NaN } }, [{ id: 'a' }, { id: 'a' }, { id: '' }, null, { id: 'b', w: -3, pin: { x: NaN, y: 1 } }], [{ a: 'a', b: 'zzz' }, { a: 'a', b: 'b' }, { a: 'a', b: 'b' }]);
    assert.ok(weird.issues.includes('node.duplicate a') && weird.issues.includes('edge.unknown a->zzz'), 'bad input reported');
    assert.ok(weird.edges['a->b'] && weird.edges['a->b#2'], 'parallel edges keep separate keys');
    for (const kind of ['free', 'ring', 'grid', 'strip', 'levels', 'layers', 'tree', 'radial', 'flow', 'nonsense']) {
      L({ kind, box: { x: 0, y: 0, w: 100, h: 100 } }, [], []);
      L({ kind, box: { x: 0, y: 0, w: 100, h: 100 } }, [{ id: 'only' }], [{ a: 'only', b: 'only' }]);
    }
    ok('determinism: identical results for identical input; bad input and empty scenes never throw');
  }

  console.log(`\napp-scene-layout-check: ${passed} passed`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
