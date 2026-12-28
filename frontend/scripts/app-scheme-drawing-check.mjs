/**
 * THE DRAWING OF SCHEMES, without a browser (`pages/motion/scene/scheme`): every form at several sizes — no word on another, no line
 * through a word, siblings in line, words large enough, the same picture every time; what travels between two pictures; lines that stay
 * attached; the block ```board; another form of the same things; how long it takes.
 *
 *   node scripts/app-scheme-drawing-check.mjs [-v]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const loud = process.argv.includes('-v');
const workspace = await mkdtemp(join(tmpdir(), 'app-scheme-'));
const entry = join(workspace, 'entry.ts');
const root = process.cwd().replace(/\\/g, '/');
const dir = `${root}/src/app/pages/motion/scene`;
await writeFile(entry, `
export * from '${dir}/scheme/layout';
export * from '${dir}/scheme/moves';
export * from '${dir}/scheme/spelled';
export * from '${dir}/scheme/morph';
export * from '${dir}/scheme/scheme';
export * from '${dir}/scheme/schemeText';
export * from '${dir}/scheme/templates';
export * from '${dir}/scheme/otherForm';
export * from '${dir}/scheme/faults';
export * as V from '${root}/src/app/library/visual';
export * as VC from '${dir}/viewControl';
export * as SAMPLES from '${root}/scripts/harness/schemeSamples';
`);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': '{"DEV":false}' }, loader: { '.css': 'empty' }, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { layoutScheme, SAMPLES } = M;
let passed = 0;
const problems = [];
const check = (name, run) => { try { run(); passed += 1; if (loud) console.log(`  ✓ ${name}`); } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); } };

/* ── 1. geometry ── */
const { onEachOther: over, goesThrough: through } = M;
const crossing = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const [s, t, u, v] = [o(a, b, c), o(a, b, d), o(c, d, a), o(c, d, b)]; return s * t < -1e-6 && u * v < -1e-6; };
const SIZES = [[320, 560], [390, 760], [768, 900], [844, 340], [1280, 640], [1920, 1000], [320, undefined], [720, undefined]];
let crossings = 0;
const where = new Set();
for (const s of SAMPLES.ALL) for (const [width, height] of SIZES) {
  const l = layoutScheme(s, { width, ...(height === undefined ? {} : { height }) });
  const name = `${s.id} ${width}×${height ?? 'content'} (${l.variant})`;
  const pieces = l.texts.map((q) => { const n = q.ink.lines.length; const h = q.ink.size * q.ink.lead; return q.ink.lines.map((line, i) => ({ id: q.id, x: q.align === 'l' ? q.x : q.align === 'c' ? q.x + (q.w - line.w) / 2 : q.x + q.w - line.w, y: q.y + i * h, w: line.w, h: n === 0 ? 0 : h, words: line.runs.map((r) => r.t).join('') })); }).flat();
  check(`${name}: no word stands on another`, () => { for (let i = 0; i < pieces.length; i += 1) for (let j = i + 1; j < pieces.length; j += 1) if (pieces[i].id !== pieces[j].id) assert.ok(!over(pieces[i], pieces[j], 1.5), `“${pieces[i].words}” and “${pieces[j].words}”`); });
  check(`${name}: no line goes through a word`, () => {
    for (const k of l.links) for (let i = 1; i < k.pts.length; i += 1) {
      for (const q of pieces) assert.ok(!through(k.pts[i - 1], k.pts[i], q, 2), `${k.id} through “${q.words}”`);
      for (const m of l.links) if (m !== k && m.label !== undefined) assert.ok(!through(k.pts[i - 1], k.pts[i], m.label, 2), `${k.id} through the word of ${m.id}`);
    }
    for (const r of l.rules) if (['thin', 'dash', 'axis', 'tick', 'stair', 'bracket'].includes(r.kind)) for (let i = 1; i < r.pts.length; i += 1) for (const q of pieces) assert.ok(!through(r.pts[i - 1], r.pts[i], q, 2), `a ${r.kind} through “${q.words}”`);
  });
  check(`${name}: the words of a line have room`, () => { for (const k of l.links) if (k.label !== undefined) for (const q of pieces) assert.ok(!over(k.label, q, 1), `${k.id} on “${q.words}”`); assert.equal(l.tight, 0, `tight ${l.tight}`); });
  check(`${name}: everything lies inside`, () => { for (const q of [...pieces, ...l.boxes.values()]) assert.ok(q.x >= -0.5 && q.y >= -0.5 && q.x + q.w <= l.w + 0.5 && q.y + q.h <= l.h + 0.5); });
  check(`${name}: every item stands on the board`, () => { for (const x of s.items) assert.ok(l.boxes.has(x.id), x.id); for (const k of s.links) assert.ok(l.links.some((q) => q.id === `l:${k.id}`), `line ${k.id}`); });
  check(`${name}: its own words are read`, () => { const k = height === undefined ? Math.min(1.15, width / l.w) : l.scale; const px = l.unit * k; const wide = width / l.w * l.unit; assert.ok(px >= 11 || wide >= 11, `${px.toFixed(1)} px, by width ${wide.toFixed(1)}`); });
  for (let i = 0; i < l.links.length; i += 1) for (let j = i + 1; j < l.links.length; j += 1) { const [a, b] = [l.links[i].pts, l.links[j].pts]; let n = 0; for (let p = 1; p < a.length; p += 1) for (let q = 1; q < b.length; q += 1) if (crossing(a[p - 1], a[p], b[q - 1], b[q])) n += 1; if (n > 0) { crossings += n; where.add(name); } }
  check(`${name}: the same picture again`, () => { const again = layoutScheme(s, { width, ...(height === undefined ? {} : { height }) }); assert.deepEqual(JSON.stringify([again.texts, again.links, [...again.boxes]]), JSON.stringify([l.texts, l.links, [...l.boxes]])); });
}
check('lines do not cross one another', () => assert.equal(crossings, 0, `${crossings}: ${[...where].join(' · ')}`));

check('the faults of a picture are named', () => {
  const good = layoutScheme(SAMPLES.PARENT, { width: 1280, height: 720 });
  assert.deepEqual(M.faultsOf(good, { width: 1280, height: 720 }), { overlaps: [], small: [], crossed: [] });
  assert.ok(M.faultsOf(good, { width: 200, height: 200 }).small.some((f) => f.ids.includes('p') && f.px < 11));
  const moved = { ...good, texts: good.texts.map((q) => (q.id === 'q' ? { ...q, ...good.boxes.get('p') } : q)), links: good.links.map((l) => ({ ...l, pts: [[0, good.boxes.get('p').y + 8], [good.w, good.boxes.get('p').y + 8]] })) };
  const f = M.faultsOf(moved, { width: 1280, height: 720 });
  assert.deepEqual(f.overlaps, [['p', 'q']]); assert.ok(f.crossed.some((x) => x.link === 'l:l1' && x.over === 'p'));
});
check('the thought of a child stands under its heading', () => {
  const s = { ...SAMPLES.PARENT, items: SAMPLES.PARENT.items.map((x) => (x.child === undefined ? x : { ...x, child: { ...x.child, short: 'Nobody notices the first time, and nobody is asked.' } })) };
  for (const [width, height] of SIZES) { const l = layoutScheme(s, { width, height }); const [h, t, a] = ['x', 'x#short', 'x/a'].map((id) => l.texts.find((q) => q.id === id)); assert.ok(h.y < t.y && t.y + t.h <= a.y); assert.deepEqual(M.faultsOf(l, { width: 9999 }), { overlaps: [], small: [], crossed: [] }); }
});

/* ── 2. siblings ── */
const at = (l, ids, f) => { const v = ids.map((id) => f(l.boxes.get(id))); return Math.max(...v) - Math.min(...v); };
check('siblings of one form line up their steps', () => {
  const l = layoutScheme(SAMPLES.ALL.find((s) => s.id === 'day'), { width: 1280, height: 640 });
  for (const k of ['a', 'b', 'c']) assert.ok(at(l, [`a/${k}`, `b/${k}`, `c/${k}`], (r) => r.y) < 0.5, `step ${k}`);
});
check('two lanes stand step by step on one level', () => {
  const s = SAMPLES.ALL.find((x) => x.form === 'lanes'); const heads = s.items.filter((x) => x.place === 'head');
  for (const [width, height] of [[390, 760], [1280, 640]]) { const l = layoutScheme(s, { width, height }); for (let i = 0; i < 2; i += 1) assert.ok(at(l, heads.map((h) => s.items.filter((x) => x.place === `step/${h.id}`)[i].id), (r) => r.y) < 0.5); }
});
check('the cells of a table row begin on one line', () => { const s = SAMPLES.ALL.find((x) => x.form === 'table'); const l = layoutScheme(s, { width: 1280, height: 640 }); for (const r of s.rows) assert.ok(at(l, s.items.filter((x) => x.place.startsWith(`${r.id}/`)).map((x) => x.id), (q) => q.y) < 0.5); });

/* ── 3. every form, also from data, and hard cases ── */
check('all 34 forms are drawn', () => { const seen = new Set(SAMPLES.ALL.map((s) => s.form)); assert.deepEqual(M.BUILT_IN_TEMPLATES.map((t) => t.template).filter((t) => !seen.has(t)), []); assert.equal(M.BUILT_IN_TEMPLATES.length, 34); });
for (const t of M.BUILT_IN_TEMPLATES) check(`${t.template}: empty, one thing, a place it does not know, a very long word`, () => {
  const base = { id: 'x', name: 'A title', form: t.template, columns: [{ id: 'a', name: 'A' }], rows: [{ id: 'r', name: 'R' }], links: [] };
  for (const items of [[], [{ id: 'i', place: 'nowhere', text: 'a thing' }], [{ id: 'i', place: '', text: 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen' }, { id: 'j', place: 'x/y', text: '' }]]) {
    const l = layoutScheme({ ...base, items }, { width: 320, height: 500 });
    assert.ok(Number.isFinite(l.w) && Number.isFinite(l.h) && l.w > 0 && l.h > 0);
    for (const q of l.texts) assert.ok([q.x, q.y, q.w, q.h].every(Number.isFinite), q.id);
  }
});
check('a connection to something that is not there breaks nothing', () => { layoutScheme({ id: 'x', name: '', form: 'net', columns: [], rows: [], items: [{ id: 'a', place: 'thing', text: 'a' }], links: [{ id: '1', from: 'a', to: 'z', kind: 'leads-to' }, { id: '2', from: 'a', to: 'a', kind: 'what' }] }, { width: 400, height: 300 }); });
check('a template of a base is drawn by its layout', () => { const own = M.readTemplate({ template: 'two-doors', layout: 'facing', places: [{ name: 'left', max: 1 }, { name: 'right', max: 1 }] }); const l = layoutScheme({ id: 'x', name: 'Doors', form: 'two-doors', columns: [], rows: [], items: [{ id: 'a', place: 'left', text: 'in' }, { id: 'b', place: 'right', text: 'out' }], links: [] }, { width: 800, height: 400, book: M.templateBook([own]) }); assert.ok(l.boxes.get('a').x < l.boxes.get('b').x); });

/* ── 4. what travels ── */
const side = (s, width = 1280, height = 640) => ({ scheme: s, laid: layoutScheme(s, { width, height }) });
const [P, O] = [side(SAMPLES.PARENT), side(SAMPLES.OPENED)];
check('opening a child: its title becomes the subject, its elements grow', () => {
  const { texts, blocks } = M.pairUp(P, O);
  assert.equal(texts.get('#title'), 'x'); assert.equal(blocks.get('a'), 'x/a'); assert.equal(blocks.get('d'), 'x/b');
  const size = (l, id) => l.texts.find((q) => q.id === id).ink.size;
  assert.ok(size(O.laid, 'a') > size(P.laid, 'x/a'));
});
check('and back the same way', () => { const { texts, blocks } = M.pairUp(O, P); assert.equal(texts.get('x'), '#title'); assert.equal(blocks.get('x/a'), 'a'); assert.equal(blocks.get('x/b'), 'd'); });
check('the same things in another form keep their pairs and lines', () => {
  const s = SAMPLES.ALL.find((x) => x.form === 'chain'); const n = M.inForm(s, 'cycle'); const [a, b] = [side(s), side(n)];
  const p = M.pairUp(a, b); for (const x of s.items) assert.equal(p.blocks.get(x.id), x.id);
});
check('a line stays attached to what moves', () => {
  const [a0, a1, b0, b1] = [{ x: 0, y: 0, w: 40, h: 20 }, { x: 100, y: 50, w: 80, h: 40 }, { x: 200, y: 0, w: 40, h: 20 }, { x: 300, y: 200, w: 40, h: 20 }];
  const l = M.attached([[40, 10], [120, 10], [200, 10]], [a0, a1], [b0, b1]);
  assert.deepEqual(l[0], [180, 70]); assert.deepEqual(l[2], [300, 210]);
  assert.equal(M.grown([[0, 0], [10, 0], [10, 10]], 0.5).at(-1).join(), '10,0');
});

/* ── 5. another form ── */
check('every scheme can stand as an outline, nothing is lost', () => { for (const s of SAMPLES.ALL) { const o = M.inForm(s, 'outline'); assert.ok(o !== null); for (const x of s.items) assert.ok(o.items.some((y) => y.id === x.id), `${s.id} ${x.id}`); const l = layoutScheme(o, { width: 390, height: 700 }); for (const x of s.items) assert.ok(l.boxes.has(x.id), `${s.id} ${x.id}`); for (const f of M.formsFor(s)) layoutScheme(M.inForm(s, f), { width: 1280, height: 640 }); } });
check('a sequence offers sequences, a way out of the circle forbids them', () => { assert.ok(M.formsFor(SAMPLES.ALL.find((s) => s.form === 'chain')).includes('stairs')); assert.deepEqual(M.formsFor(SAMPLES.ALL.find((s) => s.form === 'cycle')), ['outline']); });

/* ── 6. the block ── */
check('the blocks in the guides are read without a mistake and fit a phone', () => {
  let seen = 0;
  for (const file of ['grafiki-AI.md', 'tablice-AI.md']) {
    const text = readFileSync(new URL(`../../templates/cogita/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    for (const [, head, body] of text.matchAll(/^```board ?(.*)\n([\s\S]*?)\n```$/gm)) {
      const r = M.V.readVisual('board', head, body);
      assert.deepEqual(r.warnings, [], `${file}: ${head}`);
      const l = M.layoutScheme(M.readSchemeText(head, body).scheme, { width: 360, height: 640 });
      assert.deepEqual(M.faultsOf(l, { width: 360, height: 640 }), { overlaps: [], small: [], crossed: [] }, `${file}: ${head}`);
      seen += 1;
    }
  }
  assert.ok(seen >= 4, String(seen));
});

check('the block ```board', () => {
  const r = M.readSchemeText('poles True God and true man', 'left #a @0.2: true God\nmiddle #one: one person\nright: true man\n  underRight: sleeps\n#one stands-for #a: a word\nshort: Both at once.\n?!');
  assert.equal(r.scheme.name, 'True God and true man'); assert.equal(r.scheme.items.length, 4); assert.deepEqual(r.scheme.links[0], { id: 'l1', from: 'one', to: 'a', kind: 'stands-for', label: 'a word' });
  assert.deepEqual(r.bad, [{ line: 7, text: '?!' }]); assert.equal(r.scheme.short, 'Both at once.');
  const t = M.readSchemeText('', '| | habit | decision |\n|---|---|---|\n| who acts | it | I |'); assert.equal(t.scheme.form, 'table'); assert.equal(t.scheme.items[1].place, 'r1/c2');
  assert.ok(M.schemePlain(t.scheme, (k) => k).includes('- who acts, decision: I'));
});

check('the block in a text of the app: aliases, warnings, words, the example', () => {
  assert.equal(M.V.visualKindOf('tablica'), 'board'); assert.equal(M.V.visualKindOf('Tafel'), 'board');
  const r = M.V.readVisual('board', 'chain A habit', '- once\n- twice\nnowhere: again\n#i1 leads-to #x');
  assert.equal(r.visual.scheme.form, 'chain'); assert.equal(r.warnings.length, 2); assert.ok(r.warnings.every((w) => w.startsWith('Drawing “A habit”')), r.warnings.join(' | '));
  const plain = M.V.visualPlain('board', 'knot The storm', 'cause #a: a warm sea\nevent #b: the storm\n#a leads-to #b');
  assert.equal(plain.split('\n')[0], 'Board: The storm'); assert.ok(plain.includes('a warm sea — leads to — the storm'), plain);
  const [head, ...rest] = M.V.visualTemplate('board').split('\n'); const t = M.V.readVisual('board', head.replace('```board ', ''), rest.slice(0, -1).join('\n'));
  assert.deepEqual(t.warnings, []); assert.equal(t.visual.scheme.items.length, 3);
  assert.equal(M.V.readVisual('board', 'chain', '').visual, null);
});

/* ── 7. the view ── */
check('zoom and pan stay inside the picture', () => {
  const all = { x: 0, y: 0, w: 1000, h: 500 }; const { zoomBox, panBox, clampBox } = M.VC;
  const z = zoomBox(all, all, 2, [250, 125], 8); assert.equal(z.w, 500); assert.ok(z.x >= 0 && z.y >= 0);
  assert.deepEqual(zoomBox(all, all, 0.5, [0, 0], 8), all); assert.equal(panBox(all, z, 99999, 0, 1, 8).x, 0); assert.ok(clampBox(all, { x: 0, y: 0, w: 1, h: 0.5 }, 8).w >= 125 - 1e-6);
});

/* ── 8. every form moves as its data says (W12): once, at one element, to where everything stood ── */
const moved = new Map();
for (const s0 of SAMPLES.ALL) for (const [width, height] of [[390, 760], [1280, 640]]) {
  const s = M.spelled(s0, M.builtInBook); const laid = layoutScheme(s, { width, height }); const t = M.builtInBook(s.form);
  check(`${s.id} ${width}: its movement`, () => {
    for (const id of laid.order) {
      const m = M.movementOf(s, laid, M.builtInBook, id); if (m === null) continue;
      const inner = id.includes('/') ? s.items.find((x) => x.id === id.split('/')[0]).child : s;
      assert.equal(m.name, M.builtInBook(inner.form).movement, id);
      moved.set(m.name, (moved.get(m.name) ?? new Set()).add(inner.form));
      for (const q of m.steps) {
        const [a, b] = q.kind === 'light' ? [q.at, q.at] : [q.from, q.to];
        assert.ok(a >= 0 && b <= 1 && a <= b, `${id}: ${JSON.stringify(q)}`);
        if (q.kind === 'draw') assert.ok(laid.links.some((l) => l.id === q.link), `${id}: the line ${q.link}`);
        else if (q.kind === 'slide') assert.ok(laid.rules.some((r) => r.id === q.rule), `${id}: the point ${q.rule}`);
        else if (q.kind === 'trace') assert.ok(q.pts.length === 3);
        else assert.ok(laid.boxes.has(q.id), `${id}: the thing ${q.id}`);
      }
      assert.ok(m.steps.some((q) => q.id === id), `${id}: nothing happens to it`);
      for (const room of [100, 700, 5000]) { const ms = M.movementMs(m, room); assert.ok(ms >= 400 && ms <= 1500 && ms <= Math.max(400, room)); }
    }
    const own = [...laid.order].filter((id) => !id.includes('/')); const mine = own.filter((id) => M.movementOf(s, laid, M.builtInBook, id) !== null);
    if (['mark', 'none'].includes(t.movement)) assert.equal(mine.length, 0); else assert.ok(mine.length > 0, `"${t.movement}" never happens`);
    const shown = M.showOf(s, laid, M.builtInBook); assert.ok(shown.length > 0 && shown.length <= own.length + 20); assert.equal(new Set(shown.map((x) => x.id)).size, shown.length);
    for (const x of shown) assert.ok(x.ms >= 700 && x.ms <= 1850);
  });
}
check('every movement of the data has been seen, an unknown word only marks', () => {
  for (const t of M.BUILT_IN_TEMPLATES) { assert.ok(M.MOVEMENTS.includes(t.movement), t.template); assert.ok(M.FORM_FAMILIES.includes(t.family), t.template); if (!['mark', 'none'].includes(t.movement)) assert.ok(moved.get(t.movement)?.has(t.template), `${t.template}: ${t.movement}`); }
  assert.equal(M.movementName('somersault'), 'mark');
  const own = M.readTemplate({ template: 'two-under-one', layout: 'facing', relation: { 'left>middle': 'therefore' } }); assert.equal(own.family, 'cause'); assert.equal(own.movement, M.BUILT_IN_TEMPLATES.find((t) => t.layout === 'facing').movement);
});

check('a form an import brought: what it leaves out comes from the nearest one, and nothing is lost', () => {
  const like = M.readTemplate({ template: 'two-under-one', layout: 'facing', places: [{ name: 'left', max: 1 }, { name: 'middle' }, { name: 'right', max: 1 }, { name: 'underLeft' }] });
  assert.equal(like.options.way, 'poles');
  for (const layout of M.LAYOUTS) {
    const own = M.readTemplate({ template: `own-${layout}`, layout, places: [{ name: 'here' }, { name: 'there' }] }); const book = M.templateBook([own]);
    const items = ['here', 'here', 'there', 'there', 'nowhere'].map((place, i) => ({ id: `i${i}`, place, text: `thing ${i}` }));
    for (const width of [390, 1280]) { const l = layoutScheme({ id: layout, name: 'An own form', form: own.template, columns: [], rows: [], items, links: [] }, { width, height: 700, book }); for (const x of items) assert.ok(l.boxes.has(x.id) && l.texts.some((q) => q.id === x.id), `${layout} ${width}: ${x.id} is lost`); }
  }
});

/* ── 9. how long it takes ── */
const child = (id) => ({ id: `k${id}`, name: '', form: 'chain', columns: [], rows: [], items: ['one thing', 'then another', 'and the end'].map((text, i) => ({ id: `s${i}`, place: 'step', text })), links: [] });
const heavy = (form, place) => ({ id: form, name: 'Seven things with children', form, columns: [], rows: [], items: Array.from({ length: 7 }, (_, i) => ({ id: `i${i}`, place: place(i), text: `Thing number ${i + 1}`, child: child(i) })), links: [{ id: 'l1', from: 'i0/s2', to: 'i4/s0', kind: 'opposite' }, { id: 'l2', from: 'i1', to: 'i5', kind: 'leads-to', label: 'leads there' }] });
const times = [];
for (const [form, place] of [['row', () => 'thing'], ['centre', (i) => (i === 0 ? 'centre' : 'around')], ['net', () => 'thing'], ['chain', () => 'step']]) for (const o of [{ width: 390, height: 760 }, { width: 1280, height: 640 }]) {
  const s = heavy(form, place); for (let i = 0; i < 3; i += 1) layoutScheme(s, o);
  const n = 12; const all = []; for (let i = 0; i < n; i += 1) { const t = performance.now(); layoutScheme(s, o); all.push(performance.now() - t); }
  times.push([`${form} ${o.width}`, Math.min(...all)]);
}
console.log(`  layout of 7 things with children: ${times.map(([n, t]) => `${n} ${t.toFixed(1)} ms`).join(' · ')}`);
/* the aim is 15 ms; a busy machine gets some room */
check('a board of seven with children is laid out quickly', () => { for (const [n, t] of times) assert.ok(t < 40, `${n}: ${t.toFixed(1)} ms`); });

await rm(workspace, { recursive: true, force: true });
console.log(`${passed} checks passed, ${problems.length} failed.`);
for (const p of problems.slice(0, loud ? 500 : 60)) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
