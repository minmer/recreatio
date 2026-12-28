/**
 * THE SAME MEANING ON EVERY SCREEN (order "Calm boards", 1.2) — every form, plain and with children in it, on five screens. The finished
 * picture is read back as a person reads it: in which order, what stands together, which line leads from what to what with which word, how
 * large each thing is, what opens. Position, columns, line breaks and sizes in px are free; the five answers must be the same everywhere.
 *
 *   node scripts/app-boards-structure-check.mjs [-v]
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const loud = process.argv.includes('-v');
const workspace = await mkdtemp(join(tmpdir(), 'app-structure-'));
const root = process.cwd().replace(/\\/g, '/');
const dir = `${root}/src/app/pages/motion/scene/scheme`;
await writeFile(join(workspace, 'entry.ts'), ['layout', 'forms', 'scheme', 'spelled', 'templates', 'ink'].map((f) => `export * from '${dir}/${f}';`).join('\n') + `\nexport * as SAMPLES from '${root}/scripts/harness/schemeSamples';`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': '{"DEV":false}' }, loader: { '.css': 'empty' }, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

const SCREENS = [[390, 844], [844, 390], [768, 1024], [1280, 720], [1920, 1080]];
let passed = 0;
const problems = [];
const check = (name, run) => { try { run(); passed += 1; if (loud) console.log(`  ✓ ${name}`); } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); } };

/* -- reading a picture ------------------------------------------------------------------------------------------------------------- */
const EASE = 2;
const around = (list) => ({ x0: Math.min(...list.map((r) => r.x)), y0: Math.min(...list.map((r) => r.y)), x1: Math.max(...list.map((r) => r.x + r.w)), y1: Math.max(...list.map((r) => r.y + r.h)) });
/** Whether a picture can be read in this order by going only to the right or down: some line parts what comes first from the rest, and so on. */
function reads(list) {
  if (list.length < 2) return true;
  for (let k = 1; k < list.length; k += 1) {
    const [a, b] = [around(list.slice(0, k)), around(list.slice(k))];
    if ((a.x1 <= b.x0 + EASE || a.y1 <= b.y0 + EASE) && reads(list.slice(0, k)) && reads(list.slice(k))) return true;
  }
  return false;
}
const gap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const toLine = (p, pts) => Math.min(...pts.slice(1).map((q, i) => { const a = pts[i]; const d = [q[0] - a[0], q[1] - a[1]]; const n = d[0] ** 2 + d[1] ** 2 || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / n)); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); }));
const nearest = (r, others) => others.reduce((a, b) => (gap(r, b.r) < gap(r, a.r) - 0.5 ? b : a)).id;
const dotOf = (l, id) => l.rules.find((r) => r.id === `dot:${id}`)?.pts[0];

/** In which order the things of the form itself are read; null: this picture is not read in the order it should be. */
function orderRead(s, t, l, own) {
  const box = (id) => l.boxes.get(id);
  const place = (id) => s.items.find((x) => x.id === id).place.split('/')[0];
  const way = t.options.way;
  if (t.layout === 'ring') {
    const st = own.filter((id) => place(id) !== 'out');
    const c = around(st.map(box)); const m = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2];
    const turn = st.map((id) => { const [x, y] = mid(box(id)); return (Math.atan2(y - m[1], x - m[0]) + Math.PI / 2 + 4 * Math.PI + 0.2) % (2 * Math.PI); });
    return turn.every((v, i) => i === 0 || v > turn[i - 1]);
  }
  if (t.layout === 'axis' && way === 'field') { const p = s.items.filter((x) => Array.isArray(x.at)).map((x) => ({ at: x.at, d: dotOf(l, x.id) })); return p.every((a) => p.every((b) => (a.at[0] >= b.at[0] || a.d[0] < b.d[0]) && (a.at[1] >= b.at[1] || a.d[1] > b.d[1]))); }
  if (t.layout === 'axis') { const d = own.map((id) => dotOf(l, id)).filter((x) => x !== undefined); return d.every((p, i) => i === 0 || p[0] > d[i - 1][0] - 0.01 && p[1] > d[i - 1][1] - 0.01) && (way !== 'scale' || reads(['left', 'right'].flatMap((n) => own.filter((id) => place(id) === n)).map(box))); }
  if (t.layout === 'around') { const rest = own.slice(1).map(box); return reads(rest) && around([box(own[0])]).y0 <= around(rest).y1; }
  if (t.layout === 'net' && way !== 'argument') return M.spines({ ...s, items: s.items.filter((x) => own.includes(x.id)) }).parts.every((q) => reads(q.spine.map(box)));
  if (t.options.stairs !== undefined && s.up === true) return own.every((id, i) => i === 0 || (box(id).y + box(id).h <= box(own[i - 1]).y + EASE && box(id).x + box(id).w > box(own[i - 1]).x + box(own[i - 1]).w));
  if (way === 'argument') { const n = (k) => own.filter((id) => place(id) === k).map(box); return n('ground').length === 0 || around(n('claim')).y1 <= around(n('ground')).y0 + EASE && reads(n('ground')) && reads(n('objection')); }
  if (way === 'whole') { const line = own.filter((id) => place(id) !== 'note').map(box); return reads(line); }
  if (way === 'frame') return reads(own.map(box));
  return reads(own.map(box));
}

function readBack(s, width, height) {
  const l = M.layoutScheme(s, { width, height });
  const t = M.templateOf(M.builtInBook, s.form);
  const top = l.order.filter((id) => !id.includes('/'));
  const own = top.filter((id) => M.ownThing(s.items.find((x) => x.id === id)));
  const box = (id) => l.boxes.get(id);
  const errors = [];
  /* 1. order */
  if (new Set(l.order).size !== l.order.length || l.order.length !== l.boxes.size) errors.push(`order: ${l.order.length} read, ${l.boxes.size} drawn`);
  if (!orderRead(s, t, l, own)) errors.push(`order: the picture is not read as ${own.join(', ')}`);
  for (const x of s.items) {
    if (x.child === undefined || x.child.items.length === 0) continue;
    const kt = M.templateOf(M.builtInBook, x.child.form);
    const inner = l.order.filter((id) => id.startsWith(`${x.id}/`));
    if (!orderRead({ ...x.child, items: x.child.items.map((k) => ({ ...k, id: `${x.id}/${k.id}` })), links: x.child.links.map((k) => ({ ...k, from: `${x.id}/${k.from}`, to: `${x.id}/${k.to}` })) }, kt, l, inner)) errors.push(`order inside ${x.id}`);
  }
  const blocks = [own, ...top.filter((id) => s.items.find((x) => x.id === id).flat).map((id) => [id])].filter((g) => g.length > 0).map((g) => { const a = around(g.map(box)); return { x: a.x0, y: a.y0, w: a.x1 - a.x0, h: a.y1 - a.y0 }; });
  if (!reads(blocks)) errors.push('order of the blocks');
  const quiet = top.filter((id) => s.items.find((x) => x.id === id).place === 'aside').map(box);
  if (quiet.length > 0 && (!reads(quiet) || around(quiet).y0 < Math.max(...blocks.map((b) => b.y + b.h)))) errors.push('what stands beside is not last');
  /* 2. what stands together */
  const groups = [];
  const at = (name) => own.filter((id) => s.items.find((x) => x.id === id).place.split('/')[0] === name).map((id) => ({ id, r: box(id) }));
  for (const p of t.places) if (p.of !== undefined) for (const x of at(p.name)) {
    const owner = s.items.find((k) => k.id === x.id).place.split('/')[1];
    /* over what lies between: what belongs to the same thing counts as a part of it */
    const whole = at(p.of).map((o) => ({ id: o.id, all: [o.r, ...own.filter((id) => id !== x.id && s.items.find((k) => k.id === id).place.endsWith(`/${o.id}`)).map(box)] }));
    const near = whole.map((o) => ({ id: o.id, d: Math.min(...o.all.map((r) => gap(x.r, r))) })).sort((a, b) => a.d - b.d)[0];
    /* a drawn line holds two things together; else the nearest on the same line of writing or in the same column */
    const kin = (o) => [o, ...own.filter((id) => id !== x.id && s.items.find((k) => k.id === id).place.endsWith(`/${o}`))];
    const drawn = at(p.of).map((o) => o.id).filter((o) => l.links.some((k) => (k.from === x.id && kin(o).includes(k.to)) || (k.to === x.id && kin(o).includes(k.from))));
    const straight = at(p.of).filter((o) => (o.r.y + o.r.h > x.r.y + 1 && x.r.y + x.r.h > o.r.y + 1) || (o.r.x + o.r.w > x.r.x + 1 && x.r.x + x.r.w > o.r.x + 1)).map((o) => ({ id: o.id, d: Math.min(...whole.find((k) => k.id === o.id).all.map((r) => gap(x.r, r))) })).sort((a, b) => a.d - b.d);
    const seen = drawn.length > 0 ? drawn : straight.length > 0 ? [straight[0].id] : [near.id];
    groups.push(`${x.id}>${seen.join('+')}`);
    if (seen.join() !== owner && s.items.some((k) => k.id === owner)) errors.push(`near: ${x.id} belongs to ${owner} and stands with ${seen.join('+')}`);
  }
  if (t.axes === true) for (const a of s.items) for (const b of s.items) {
    const [[r1, c1], [r2, c2]] = [a.place.split('/'), b.place.split('/')];
    if (r1 === r2 && Math.abs(box(a.id).y - box(b.id).y) > 1) errors.push(`near: ${a.id} and ${b.id} are not on one line`);
    if (c1 === c2 && Math.abs(box(a.id).x - box(b.id).x) > 1) errors.push(`near: ${a.id} and ${b.id} are not in one column`);
  }
  if (t.layout === 'net' && t.options.way !== 'argument') for (const q of M.spines({ ...s, items: s.items.filter((x) => own.includes(x.id)) }).parts) for (const h of q.sides) {
    const [me, them] = [box(h.id), (q.spine.includes(h.on) ? q.spine : [...q.spine, h.on]).map((id) => ({ id, r: box(id) }))];
    /* what stands straight beside (or above) a thing is read with it; else the nearest */
    const [cx, cy] = [me.x + me.w / 2, me.y + me.h / 2];
    const down = q.spine.length > 1 && Math.abs(box(q.spine[0]).y - box(q.spine[1]).y) > Math.abs(box(q.spine[0]).x - box(q.spine[1]).x);
    const straight = them.filter((o) => (down ? cy > o.r.y && cy < o.r.y + o.r.h : cx > o.r.x && cx < o.r.x + o.r.w));
    const near = nearest(me, straight.length > 0 ? straight : them);
    groups.push(`${h.id}>${near}`);
    if (near !== h.on) errors.push(`near: ${h.id} hangs on ${h.on} and stands nearest to ${near}`);
  }
  for (const x of s.items) for (const k of x.child?.items ?? []) { const [i, o] = [box(`${x.id}/${k.id}`), box(x.id)]; if (i === undefined || o === undefined) { errors.push(`${x.id}/${k.id} is not drawn`); continue; } if (i.x < o.x - 1 || i.y < o.y - 1 || i.x + i.w > o.x + o.w + 1 || i.y + i.h > o.y + o.h + 1) errors.push(`near: ${k.id} lies outside ${x.id}`); }
  for (const x of s.items) if (x.child?.items.length > 0) for (const y of s.items) if (y.id !== x.id && gap(box(x.id), box(y.id)) === 0) errors.push(`near: ${y.id} touches ${x.id}`);
  /* 3. connections */
  const links = l.links.map((k) => {
    const words = k.label === undefined ? '' : k.label.ink.lines.map((r) => r.runs.map((q) => q.t).join('')).join(' ').replace(/\s+/g, ' ').trim();
    const [a, b] = [box(k.from), box(k.to)];
    /* the hook in front of a detail starts nowhere: it only says "to this" */
    if (a !== undefined && b !== undefined && k.sign !== 'angle') {
      const [p, q] = [k.pts[0], k.pts[k.pts.length - 1]].map(([x, y]) => ({ x, y, w: 0, h: 0 }));
      if (gap(p, a) > gap(p, b) + 0.5 || gap(q, b) > gap(q, a) + 0.5) errors.push(`${k.id}: its ends are turned round`);
      if (Math.max(gap(p, a), gap(q, b)) > l.unit * 2.4 && t.layout !== 'ring') errors.push(`${k.id}: does not reach what it connects`);
    }
    if (k.label !== undefined) {
      const m = mid(k.label); const d = toLine(m, k.pts);
      if (d > Math.max(k.label.w, k.label.h) / 2 + l.unit * 0.8) errors.push(`${k.id}: its word stands ${d.toFixed(0)} px off its line`);
      for (const o of l.links) if (o !== k && toLine(m, o.pts) < d - 0.5) errors.push(`${k.id}: its word stands nearer to ${o.id}`);
    }
    return `${k.id} ${k.from}→${k.to} ${k.kind} ${k.sign} ${k.head} “${words}”`;
  }).sort();
  /* 4. levels: how large, in which colour, against an element of this screen */
  const levels = l.texts.map((q) => `${q.id} ${q.role} ${(q.ink.size / l.unit).toFixed(2)} ${q.tone}${q.strike === true ? ' struck' : ''}`).sort();
  /* same rank, same look: whatever stands on one place has one size, but for what weighs most */
  for (const p of t.places) { const sizes = new Set(at(p.name).filter((x) => s.items.find((k) => k.id === x.id).weight === undefined && !(t.options.way === 'clauses' || t.options.way === 'mirror')).map((x) => l.texts.find((q) => q.id === x.id).ink.size.toFixed(2))); if (sizes.size > 1) errors.push(`rank: the things of "${p.name}" have ${sizes.size} sizes`); }
  const main = s.items.find((x) => x.weight === 'main');
  if (main !== undefined) for (const x of at(main.place.split('/')[0])) if (x.id !== main.id && l.texts.find((q) => q.id === x.id).ink.size >= l.texts.find((q) => q.id === main.id).ink.size) errors.push(`rank: ${main.id} does not weigh more than ${x.id}`);
  /* 5. what opens */
  const opens = [...l.opens.keys()].sort();
  assert.deepEqual(opens, s.items.filter((x) => x.opens !== undefined && x.flat !== true).map((x) => x.id).sort(), 'what opens');
  for (const [id, [x, y]] of l.opens) { const q = l.texts.find((k) => k.id === id); const d = gap({ x, y, w: 0, h: 0 }, q); if (d > l.unit) errors.push(`opens: the sign of ${id} stands ${d.toFixed(0)} px off its name`); for (const k of l.texts) if (k.id !== id && gap({ x: x - 2, y: y - 2, w: 4, h: 4 }, k) === 0) errors.push(`opens: the sign of ${id} stands on ${k.id}`); }
  return { order: l.order, groups: groups.sort(), links, levels, opens, errors };
}

const seen = new Set(); const withKids = new Set();
for (const raw of [...M.SAMPLES.ALL, ...M.SAMPLES.WITH_CHILDREN]) {
  const s = M.spelled(raw, M.builtInBook);
  seen.add(s.form); if (s.items.some((x) => x.child !== undefined)) withKids.add(s.form);
  const all = SCREENS.map(([w, h]) => readBack(s, w, h));
  SCREENS.forEach(([w, h], i) => check(`${s.id} at ${w}×${h} is read as it is written`, () => assert.equal(all[i].errors.length, 0, all[i].errors.slice(0, 3).join(' | '))));
  for (const what of ['order', 'groups', 'links', 'levels', 'opens']) check(`${s.id}: the same ${what} on five screens`, () => { for (let i = 1; i < all.length; i += 1) assert.deepEqual(all[i][what], all[0][what], `${SCREENS[i].join('×')}: ${all[i][what].filter((x) => !all[0][what].includes(x)).slice(0, 2).join(' | ')} — not ${all[0][what].filter((x) => !all[i][what].includes(x)).slice(0, 2).join(' | ')}`); });
}
check('every form was read, plain and with children', () => { const all = M.BUILT_IN_TEMPLATES.map((t) => t.template); assert.deepEqual(all.filter((t) => !seen.has(t)), []); assert.deepEqual(all.filter((t) => !withKids.has(t)), []); });

/* -- the net --------------------------------------------------------------------------------------------------------------------- */
const item = (id, more = {}) => ({ id, place: 'thing', text: id, ...more }); const link = (id, from, to, kind = 'leads-to', label) => ({ id, from, to, kind, ...(label === undefined ? {} : { label }) });
const net = (items, links) => ({ id: 'n', name: 'A net', form: 'net', columns: [], rows: [], items, links });
check('the spine is the longest way, whatever order the file has', () => {
  const s = net(['d', 'x', 'b', 'a', 'c'].map((id) => item(id)), [link('1', 'c', 'd'), link('2', 'a', 'b'), link('3', 'x', 'b'), link('4', 'b', 'c')]);
  assert.deepEqual(M.spines(s).parts, [{ spine: ['x', 'b', 'c', 'd'], sides: [{ id: 'a', on: 'b', before: true }] }]);
});
check('of two equal ways the one with what weighs most is the spine; a circle is cut', () => {
  assert.deepEqual(M.spines(net([item('a'), item('b'), item('c', { weight: 'main' })], [link('1', 'a', 'b'), link('2', 'a', 'c')])).parts[0].spine, ['a', 'c']);
  assert.deepEqual(M.spines(net([item('a'), item('b'), item('c')], [link('1', 'a', 'b'), link('2', 'b', 'c'), link('3', 'c', 'a')])).parts[0].spine, ['a', 'b', 'c']);
  assert.deepEqual(M.spines(net([item('a'), item('b')], [link('1', 'a', 'b', 'because')])).parts[0].spine, ['b', 'a'], 'along the arrow, not along the words');
});
check('the spine runs along the long side of the screen, straight; what hangs is joined by one straight short line', () => {
  const s = M.spelled(M.SAMPLES.CALM.find((x) => x.id === 'village'), M.builtInBook);
  for (const [w, h] of SCREENS) {
    const l = M.layoutScheme(s, { width: w, height: h }); const wide = w > h;
    const at = (id) => mid(l.boxes.get(id)); const [a, b, c, d] = ['rain', 'well', 'people', 'garden'].map(at);
    for (const [p, q] of [[a, b], [b, c], [c, d]]) assert.ok(wide ? q[0] > p[0] && Math.abs(q[1] - p[1]) < 1 : q[1] > p[1], `${w}×${h}: ${p} ${q}`);
    for (const k of l.links) assert.equal(k.pts.length, 2, `${w}×${h}: ${k.id} bends`);
    const side = l.links.find((k) => k.id === 'l:l4'); assert.ok(wide ? Math.abs(side.pts[0][0] - side.pts[1][0]) < 1 : Math.abs(side.pts[0][1] - side.pts[1][1]) < 1, `${w}×${h}: the side line does not cross the spine`);
  }
});
check('a sentence can be read along every arrow', () => {
  const l = M.layoutScheme(M.spelled(M.SAMPLES.CALM.find((x) => x.id === 'repair'), M.builtInBook), { width: 1280, height: 720 });
  for (const k of l.links) assert.ok(k.label !== undefined, k.id);
  const s = M.spelled(net([item('a'), item('b')], [link('1', 'a', 'b', 'because')]), M.builtInBook);
  assert.equal(s.links[0].label, 'is the reason for');
});

/* -- small words, signs, blocks ----------------------------------------------------------------------------------------------------- */
check('an argument says its relations in words, the word of the author wins', () => {
  const s = M.SAMPLES.ALL.find((x) => x.form === 'argument');
  const role = (q, place) => q.items.find((x) => x.place.split('/')[0] === place).role;
  const made = M.spelled(s, M.builtInBook);
  assert.deepEqual(['claim', 'ground', 'objection', 'reply', 'granted'].map((p) => role(made, p)), [undefined, 'reason', 'objection', 'answer', 'granted']);
  assert.equal(role(M.spelled({ ...s, items: s.items.map((x) => (x.place === 'ground' ? { ...x, role: 'first' } : x)) }, M.builtInBook), 'ground'), 'first');
});
check('a form without its signs, a table with a sum', () => {
  const l = M.layoutScheme(M.SAMPLES.CALM.find((x) => x.id === 'quiet'), { width: 1280, height: 720 }); assert.deepEqual(l.links, []);
  const sum = M.layoutScheme(M.SAMPLES.CALM.find((x) => x.id === 'sum'), { width: 390, height: 844 });
  assert.deepEqual(sum.texts.filter((q) => q.id.startsWith('@s:')).map((q) => q.ink.lines[0].runs[0].t), ['+', '=', '+', '=']);
});
check('blocks stand beside each other on a wide screen and beneath each other on a narrow one', () => {
  const s = M.SAMPLES.CALM.find((x) => x.id === 'three');
  const [wide, narrow] = [[1280, 720], [390, 844]].map(([width, height]) => M.layoutScheme(s, { width, height }).boxes);
  assert.ok(wide.get('q').x > wide.get('p').x + wide.get('p').w - 1); assert.ok(narrow.get('q').y > narrow.get('p').y + narrow.get('p').h - 1);
  assert.equal(M.layoutScheme(s, { width: 1280, height: 720 }).opens.size, 0);
});
check('the way back stands small above the title', () => { const l = M.layoutScheme(M.SAMPLES.OPENED, { width: 390, height: 844, back: { key: 'b:free', text: 'A free yes' } }); const [b, t] = ['#back', '#title'].map((id) => l.texts.find((q) => q.id === id)); assert.ok(b.y + b.h <= t.y && b.ink.size < t.ink.size); });

await rm(workspace, { recursive: true, force: true });
console.log(`${passed} checks passed, ${problems.length} failed (${seen.size} forms, ${M.SAMPLES.ALL.length + M.SAMPLES.WITH_CHILDREN.length} boards, five screens).`);
for (const p of problems.slice(0, loud ? 500 : 60)) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
