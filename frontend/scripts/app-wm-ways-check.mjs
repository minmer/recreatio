/**
 * 2026-12-25 (the owner: "if there's space on the left hand, then it should start at the left hand … every time I'm clicking on the parts
 * there should be a path that is proposing to learn it in this way … I must really see the selected path or the selected tower … save it
 * in my home … the home is the place where the arrow shows me: here you have something to do … show me all the paths I selected and how
 * they are built") — THE GUIDED WAY: THE STRIP, A PICKED STEP, SAVED WAYS (documentation/world-map/WAYS.md).
 *
 *   PURE (`worldmap/wmWays.ts`, bundled with esbuild):
 *     - what is kept: `{ v: 1, list }` only, one way per target, at most WAYS_MAX, used ≥ saved;
 *     - saving again keeps one way per target (newest first, the first save time kept), the one used longest ago goes past the max;
 *     - a running way differs from its saved one only by other forks or skipped steps; a way round-trips through the running form;
 *     - THE BEST NEXT THING: a review first (most cards, then the way used last), else the next step of the way used last; reached
 *       ways never; a review without cards is no review;
 *     - the way up to a step (the roads up to the last one the steps until it need) and where a step is on the map.
 *   IN A REAL BROWSER (headless Edge/Chrome; the harness page `scripts/harness/way.tsx`: MapView + the strip + the saved ways, as
 *   WorldLandscape glues them, on the synthetic 86-tower world and a fake learner):
 *     A. the strip starts at the left (1280×800 mouse, 390×844 and 360×640 touch); only a longer way scrolls; a later current step stands
 *        in the middle; a short way does not scroll; the buttons above a step stay inside the strip;
 *     B. a step picked (a real click / tap) is ringed on the map and drawn as a chosen tower (its foundation), framed above the strip,
 *        the pop names it (kind and full name above its buttons, never cut) and its name is held on the map at the thing; the pop offers
 *        go / skip / „Accept this way" and points at the step, the invitation steps aside; Escape lets go and gives the focus back; a
 *        keyboard pick puts the focus on the pop;
 *     C. accepted (saved) ways: the house's „Learn" follows the best one (a review first) and the invitation at the house says the way
 *        goes on; the house shows no list — at most two more accepted ways as rows under „Learn" (app-wm-home-check) —, the travel book
 *        lists them (steps left, the best marked), a row shows how its way is built and the map takes it; remove; „Learn" takes the way
 *        and starts its step; „Accept this way" toggles the running way (2026-12-25: the house is three parts, one under the other).
 *
 * No browser found: the browser part FAILS — unless NO_BROWSER=1 (then it is skipped). SHOTS=<dir> also writes PNGs.
 *   node scripts/app-wm-ways-check.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
let passed = 0;
const fails = [];
const ok = (cond, name, detail) => { if (cond) passed += 1; else fails.push(detail === undefined ? name : `${name} — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

/* -- PURE -------------------------------------------------------------------------------------------------------------------------- */
const work = mkdtempSync(join(tmpdir(), 'wm-ways-'));
await build({
  stdin: { contents: `export * from '${FE}/src/app/cogita/worldmap/wmWays';\nexport { stepKey } from '${FE}/src/app/cogita/worldmap/wmNav';`, resolveDir: FE, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'ways.mjs'), logLevel: 'error',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }
});
const W = await import(pathToFileURL(join(work, 'ways.mjs')).href);

const way = (target, used, extra = {}) => ({ target, choices: [], skipped: [], saved: used, used, ...extra });
/* what is kept */
same(W.readWays(null), [], 'kept: nothing → no ways');
same(W.readWays({ v: 2, list: [way('a', 1)] }), [], 'kept: another version → no ways');
same(W.readWays({ v: 1, list: [way('a', 5), way('a', 9), { target: '' }, 7, { target: 'b', saved: 4, used: 2, choices: [['p', 's'], ['bad']], skipped: ['k', 3] }] }).map((w) => [w.target, w.used, w.choices, w.skipped]),
  [['a', 5, [], []], ['b', 4, [['p', 's']], ['k']]], 'kept: one way per target (the first), junk left out, used never before saved, only good forks and skips');
same(W.readWays(W.waysValue(Array.from({ length: 20 }, (_, i) => way(`t${i}`, i)))).length, W.WAYS_MAX, `kept: at most ${W.WAYS_MAX} ways`);
same(W.waysFlow('v1'), 'ways:v1', 'kept: the place of a view is ways:<view>');
/* saving */
let list = W.withWay([], way('a', 10));
list = W.withWay(list, way('b', 20));
list = W.withWay(list, { ...way('a', 30), skipped: ['x'] });
same(list.map((w) => [w.target, w.saved, w.used, w.skipped]), [['a', 10, 30, ['x']], ['b', 20, 20, []]], 'saving again: one way per target, the newest first, the first save time kept');
let full = [];
for (let i = 0; i < W.WAYS_MAX; i += 1) full = W.withWay(full, way(`t${i}`, 100 + i));
full = W.touchWay(full, 't0', 999);
full = W.withWay(full, way('new', 500));
ok(full.length === W.WAYS_MAX && full[0].target === 'new' && !full.some((w) => w.target === 't1') && full.some((w) => w.target === 't0'), 'saving past the max: the one used longest ago goes (a touched old one stays)', full.map((w) => w.target));
same(W.withoutWay(list, 'a').map((w) => w.target), ['b'], 'removing a way');
same(W.touchWay(list, 'b', 50).find((w) => w.target === 'b').used, 50, 'opening a way makes it the one used last');
/* running and saved */
const nav = { target: 'a', choices: new Map([['p2', 's2'], ['p1', 's1']]), skipped: ['k1'] };
const saved = W.wayOfNav(nav, 7);
ok(!W.wayDiffers(saved, { ...nav, choices: new Map([['p1', 's1'], ['p2', 's2']]) }), 'running = saved: the same forks in another order');
ok(W.wayDiffers(saved, { ...nav, skipped: [] }) && W.wayDiffers(saved, { ...nav, choices: new Map([['p1', 's9']]) }) && W.wayDiffers(undefined, nav), 'running ≠ saved: other skipped steps, another fork, nothing saved');
const back = W.navOfWay(saved);
same([back.target, [...back.choices].sort(), back.skipped], ['a', [['p1', 's1'], ['p2', 's2']], ['k1']], 'a saved way as a running one: target, forks, skipped');
/* the best next thing */
const rev = (place, n) => ({ kind: 'review', place, section: `tower:${place}`, cards: Array.from({ length: n }, (_, i) => `q${i}`) });
const run = (place) => ({ kind: 'run', place, level: 1, cards: [], prepare: [] });
const A = way('A', 100), B = way('B', 300), C = way('C', 200);
let best = W.bestWayNext([{ way: A, next: rev('a', 3) }, { way: B, next: run('b') }, { way: C, next: rev('c', 5) }]);
same([best.way.target, best.why, best.step.place], ['C', 'review', 'c'], 'best next: a review before going on, the one with most cards');
best = W.bestWayNext([{ way: A, next: rev('a', 4) }, { way: C, next: rev('c', 4) }]);
same(best.way.target, 'C', 'best next: equal reviews — the way used last');
best = W.bestWayNext([{ way: A, next: run('a') }, { way: B, next: run('b') }, { way: C, next: null }]);
same([best.way.target, best.why], ['B', 'next'], 'best next: no review — the next step of the way used last');
best = W.bestWayNext([{ way: A, next: rev('a', 0) }, { way: B, next: null }]);
same([best.way.target, best.why], ['A', 'next'], 'best next: a review without cards is no review; a reached way never');
same(W.bestWayNext([{ way: A, next: null }]), null, 'best next: every way reached → none');
/* the way up to a step, where a step is */
const lines = {
  sections: new Map([['s1', { id: 's1', from: '~home', to: 'A' }], ['s2', { id: 's2', from: 'A', to: 'B' }], ['s3', { id: 's3', from: 'B', to: 'j1' }], ['s4', { id: 's4', from: 'C', to: 'D' }]]),
  junctions: new Map([['j1', { id: 'j1', from: 'C' }]])
};
const tv = (section, place) => ({ kind: 'travel', section, place, cards: [], locked: false, alternatives: [] });
const up = [tv('s1', 'A'), run('A'), tv('s3', 'C'), run('C'), tv('s4', 'D'), run('D')];
const route = ['s1', 's2', 's3', 's4'];
same(W.wayUpTo(route, up, up[1], lines), ['s1'], 'way up to a tower: the road into it');
same(W.wayUpTo(route, up, up[3], lines), ['s1', 's2', 's3'], 'way up to a later tower: every road before it (an empty road between included; a junction counts as its tower)');
same(W.wayUpTo(route, up, up[4], lines), route, 'way up to a road: up to that road');
same(W.wayUpTo(route, up, tv('s9', 'Z'), lines), ['s9'], 'a road not ahead: only itself');
same(W.wayUpTo(route, up, run('Z'), lines), [], 'a tower not ahead: no road');
const won = (id) => id === 'a' || id === 'b';
same(W.stepThing(tv('s3', 'C'), lines, won), { place: 'C', section: 's3' }, 'where a road step is: its section and the tower it leads to (through a junction)');
same(W.stepThing(run('D'), lines, won), { place: 'D', section: null }, 'where a tower step is: its tower');
/* 2026-12-26 (owner: "the repetition has no place on the path, or only the last tower from where a question comes") */
same(W.stepThing({ ...rev('D', 2), towers: ['a', 'b', 'D'] }, lines, won), { place: 'b', section: null }, 'a review is at the last conquered tower it asks about, never at the tower ahead');
same(W.stepThing(rev('D', 2), lines, won), { place: null, section: null }, 'a review of nothing conquered: nowhere on the map');
same(W.wayUpTo(route, [{ ...rev('A', 2), section: 'tower:A' }, ...up], { ...rev('A', 2), section: 'tower:A' }, lines), [], 'way up to a review: no road');
rmSync(work, { recursive: true, force: true });
console.log(`pure: ${passed} passed, ${fails.length} failed`);

/* -- IN A REAL BROWSER ------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('SKIP the browser part of app-wm-ways-check: no browser found (NO_BROWSER=1)');
  else fails.push('no Edge/Chrome found: install one, set BROWSER_EXE, or run with NO_BROWSER=1 to skip the browser part');
} else {
  const out = mkdtempSync(join(tmpdir(), 'wm-ways-page-'));
  const SHOTS = process.env.SHOTS ?? null;
  if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
  const pre = `(function(){try{localStorage.removeItem("cg-wm-power");}catch(e){}window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const html = await buildPage(out, 'way', `${FE}/scripts/harness/way.tsx`, { alias: [[/worksheet\/LayerLinks$/, `${FE}/scripts/harness/stubLayers.ts`]], pre, body: 'margin:0;padding:0' });
  const R = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; })()`;
  let b = null;
  const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  const open = async (query, w, h, touch) => {
    await b.size(w, h, touch);
    await b.open(query, 1500);
    const up = await b.until(`!!document.querySelector('[data-rg-map]') && !!window.__h && typeof window.__h.deep === 'string' && window.__h.deep !== ''`, 20000);
    /* the camera's first flight ends first (a pick during it would be taken over by it) */
    await b.sleep(3500);
    const err = await b.eval(`document.getElementById('err')?.textContent ?? null`);
    if (err) fails.push(`${query}: the page broke: ${err.slice(0, 400)}`);
    return up && !err;
  };
  const press = async (sel, touch) => {
    const r = await b.eval(R(sel));
    if (r === null) return false;
    const x = r.l + r.w / 2, y = r.t + Math.min(r.h / 2, 14);
    if (touch) { await b.touch('touchStart', [[x, y]]); await b.sleep(50); await b.touch('touchEnd', []); } else await b.click(x, y);
    return true;
  };
  const tapAt = async (p, touch) => { if (touch) { await b.touch('touchStart', [[p.x, p.y]]); await b.sleep(50); await b.touch('touchEnd', []); } else await b.click(p.x, p.y); };
  try {
    b = await launch({ page: html, width: 1280, height: 800 });
    /* A — the strip starts at the left */
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true], [360, 640, true]]) {
      const tag = `A ${w}x${h}`;
      if (!(await open('way=deep', w, h, touch))) { fails.push(`${tag}: page not ready`); continue; }
      await b.until(`!!document.querySelector('[data-world-way-show]')`, 8000);
      const m = await b.eval(`(() => { const ol = document.querySelector('.cg-wm-nextview.is-strip .cg-wm-parts'), card = document.querySelector('.cg-wm-waycard'), pop = document.querySelector('.cg-wm-steppop'); const r = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width }; }; return { ol: r(ol), first: r(ol.children[0]), card: r(card), pop: pop && pop.style.visibility !== 'hidden' ? r(pop) : null, sl: ol.scrollLeft, sw: ol.scrollWidth, cw: ol.clientWidth }; })()`);
      ok(m.first.l - m.ol.l <= 12, `${tag}: the first step stands at the left of the strip`, m);
      ok(m.sw > m.cw + 1 && m.sl <= 1, `${tag}: a long way scrolls, starting at its beginning (the current step is the first)`, { sw: m.sw, cw: m.cw, sl: m.sl });
      ok(m.pop !== null && m.pop.l >= m.card.l - 1 && m.pop.r <= m.card.r + 1, `${tag}: the buttons above the step stay inside the strip`, { pop: m.pop, card: m.card });
      await shot(`A-${w}x${h}`);
      await b.eval(`window.__h.skipFirst(9)`);
      await b.until(`(() => { const c = document.querySelector('.cg-wm-nextview.is-strip [data-world-way-state=current]'); return !!c && c.parentElement.scrollLeft > 0; })()`, 6000);
      await b.sleep(900);
      const c = await b.eval(`(() => { const ol = document.querySelector('.cg-wm-nextview.is-strip .cg-wm-parts'), cur = ol.querySelector('[data-world-way-state=current]'); const o = ol.getBoundingClientRect(), q = cur.getBoundingClientRect(); return { mid: (q.left + q.right) / 2, w: q.width, ol: [o.left, o.right] }; })()`);
      ok(c.mid > c.ol[0] && c.mid < c.ol[1] && Math.abs(c.mid - (c.ol[0] + c.ol[1]) / 2) <= c.w, `${tag}: a later current step stands in the middle of the strip`, c);
      const short = await b.eval(`(() => { const ids = Object.keys(window.__h.names).sort(); const id = ids.find((x) => { const n = window.__h.planOf(x).length; return n >= 2 && n <= 3; }); if (id) window.__h.lead(id); return id ?? null; })()`);
      if (short === null) { fails.push(`${tag}: the world has no tower with a short way`); continue; }
      await b.until(`window.__h.nav()?.target === ${JSON.stringify(short)} && !!document.querySelector('[data-world-way-show]')`, 6000);
      await b.sleep(600);
      const s = await b.eval(`(() => { const ol = document.querySelector('.cg-wm-nextview.is-strip .cg-wm-parts'); return { first: ol.children[0].getBoundingClientRect().left - ol.getBoundingClientRect().left, sw: ol.scrollWidth, cw: ol.clientWidth }; })()`);
      ok(s.first <= 12 && s.sw <= s.cw + 1, `${tag}: a short way stands at the left and does not scroll`, s);
      await shot(`A-${w}x${h}-short`);
    }
    /* B — a picked step on the map */
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      const tag = `B ${w}x${h}`;
      if (!(await open('way=deep', w, h, touch))) { fails.push(`${tag}: page not ready`); continue; }
      await b.until(`!!document.querySelector('[data-world-way-show]')`, 8000);
      const key = await b.eval(`[...document.querySelectorAll('.cg-wm-nextview.is-strip [data-world-way-show]')].map((e) => e.dataset.worldWayShow).find((k) => k.startsWith('run:') && k !== window.__h.tt.upcoming[0]) ?? null`);
      if (key === null) { fails.push(`${tag}: no tower step in the way`); continue; }
      const place = key.split(':')[1];
      await b.eval(`document.querySelector('[data-world-way-show=${JSON.stringify(key)}]').scrollIntoView({ block: 'nearest', inline: 'center' })`);
      await b.sleep(700);
      ok(await press(`[data-world-way-show="${key}"]`, touch), `${tag}: the step can be pressed`);
      ok(await b.until(`window.__h.picked === ${JSON.stringify(key)}`, 4000), `${tag}: a press picks the step`, await b.eval(`window.__h.picked`));
      await b.sleep(2600);
      const p = await b.eval(`(() => { const L = window.__h.layer, card = document.querySelector('.cg-wm-waycard').getBoundingClientRect(), st = document.querySelector('.rg-stage').getBoundingClientRect(), pop = document.querySelector('[data-world-picked]'); return { mark: L.mark, chain: L.chain ? L.chain.tower : null, next: L.next, invite: !!document.querySelector('[data-rg-next-invite]'), spot: window.__h.spotOfStep(${JSON.stringify(key)}), card: card.top, stage: [st.left, st.top, st.right], pop: pop ? pop.dataset.worldPicked : null, go: !!document.querySelector('[data-world-picked-go]'), skip: !!document.querySelector('[data-world-picked-skip]'), home: !!document.querySelector('[data-world-way-home]'), open: document.querySelector('[data-rg-open]')?.dataset.rgOpen ?? '' }; })()`);
      ok(p.mark !== null && p.chain === place && p.next === null, `${tag}: the picked tower is ringed and drawn as a chosen tower (its foundation), the next step's light waits`, { mark: p.mark, chain: p.chain, next: p.next });
      ok(p.pop === key && p.go && p.skip && p.home, `${tag}: the pop offers go / skip / „Accept this way" for the picked step`, p);
      const nm = await b.eval(`(() => { const n = document.querySelector('[data-world-picked] [data-world-picked-name]'), chip = document.querySelector('[data-rg-name-chip="pick"]'), pop = document.querySelector('.cg-wm-steppop').getBoundingClientRect(), card = document.querySelector('.cg-wm-waycard').getBoundingClientRect(); return { key: n?.dataset.worldPickedName ?? null, text: n?.textContent ?? '', cut: n === null || n.scrollWidth > n.clientWidth + 1, place: window.__h.names[${JSON.stringify(place)}], chip: chip?.textContent ?? '', chipKey: chip?.dataset.rgPickName ?? null, inside: pop.left >= card.left - 1 && pop.right <= card.right + 1, home: document.querySelector('[data-world-way-home]')?.textContent ?? '' }; })()`);
      ok(nm.key === key && nm.text.includes(nm.place) && !nm.cut && nm.inside, `${tag}: the pop names the picked step in full above its buttons (${nm.text})`, nm);
      ok(nm.chip === nm.place && nm.chipKey === `step:${key}`, `${tag}: the picked tower's name is held on the map at it`, nm);
      ok(/Przyjmij tę drogę|Accept this way|Diesen Weg übernehmen/.test(nm.home), `${tag}: the save button reads „Accept this way" (${nm.home})`, nm);
      ok(!p.invite && p.open === '', `${tag}: no box and no invitation cover the map while a step is picked`, { invite: p.invite, open: p.open });
      ok(p.spot !== null && p.spot.y < p.card && p.spot.y > p.stage[1] && p.spot.x > p.stage[0] && p.spot.x < p.stage[2], `${tag}: the camera frames the picked tower in the free part above the strip`, p);
      const tip = await b.eval(`(() => { const pop = document.querySelector('.cg-wm-steppop'), li = document.querySelector('[data-world-way-part=${JSON.stringify(key)}]'); const a = pop.getBoundingClientRect(), q = li.getBoundingClientRect(); return { aim: a.left + a.width / 2 + parseFloat(pop.style.getPropertyValue('--tip') || '0'), step: q.left + q.width / 2 }; })()`);
      ok(Math.abs(tip.aim - tip.step) <= 3, `${tag}: the pop points at the picked step`, tip);
      await shot(`B-${w}x${h}`);
      await b.key('Escape');
      await b.sleep(500);
      const e = await b.eval(`({ picked: window.__h.picked, mark: window.__h.layer.mark, focus: document.activeElement?.dataset?.worldWayShow ?? null })`);
      ok(e.picked === null && e.mark === null && e.focus === key, `${tag}: Escape lets go of the step (the marks go) and gives the focus back to it`, e);
      await b.eval(`document.querySelector('[data-world-way-show=${JSON.stringify(key)}]').click()`);
      await b.sleep(500);
      ok(await b.eval(`document.activeElement?.dataset?.worldPickedGo === ${JSON.stringify(key)}`), `${tag}: a keyboard pick puts the focus on the pop's first button`);
    }
    /* C — saved ways */
    if (await open('saved=deep', 1280, 800, false)) {
      const reached = await b.eval(`Object.keys(window.__h.names).sort().find((x) => window.__h.planOf(x).length === 0) ?? null`);
      if (reached === null) fails.push('C: the world has no reached tower');
      else if (await open(`saved=deep,${reached}`, 1280, 800, false)) {
        const deep = await b.eval(`window.__h.deep`);
        const plan = await b.eval(`window.__h.planOf(${JSON.stringify(deep)})`);
        const first = plan[0] ?? '';
        const want = first.startsWith('review:tower:') ? `place:${first.slice('review:tower:'.length)}` : null;
        ok(want !== null, 'C: the deep way begins with a review (a fact of the fixture the rule is checked with)', first);
        /* 2026-12-25 (the house is three choices) — the invitation stands at the house; its „Learn" follows the best saved way */
        const inv = await b.eval(`({ kind: document.querySelector('[data-rg-next-invite]')?.dataset.rgNextInvite ?? null, next: document.querySelector('[data-rg-next]')?.dataset.rgNext ?? null })`);
        ok(inv.kind === 'way' && inv.next === 'start', 'C: the invitation stands at the house and says the way goes on', { inv, want });
        await shot('C-invite');
        await tapAt(await b.eval(`window.__h.map.current.spot('home', '')`), false);
        await b.until(`!!document.querySelector('[data-rg-house] [data-rg-home-choice]')`, 4000);
        await b.sleep(900);
        const hw = await b.eval(`({ go: document.querySelector('[data-rg-house-go]')?.dataset.rgHouseGo ?? null, says: document.querySelector('[data-rg-home-choice=learn]')?.dataset.rgHomeSays ?? null, sub: document.querySelector('[data-rg-home-choice=learn] .rg-tile-sub')?.textContent ?? '', list: !!document.querySelector('[data-rg-house] [data-world-home-ways]'), line: !!document.querySelector('[data-rg-house] [data-rg-box-line]') })`);
        /* 2026-12-26 — a review is where its questions come from: a conquered tower, never the one still ahead. */
        const reviewAt = (hw.go ?? '').startsWith('place:') ? await b.eval(`window.__h.planOf(${JSON.stringify(hw.go.slice(6))}).length === 0`) : hw.go === 'start';
        ok(hw.go !== want && reviewAt && hw.says === 'way' && hw.sub !== '', 'C: the house\'s „Learn" is the best saved way\'s next thing (its review first, at a conquered tower it asks about)', hw);
        ok(!hw.list && !hw.line, 'C: the house lists no ways and says no line (the travel book lists them)', hw);
        await shot('C-house');
        await b.key('Escape');
        await b.sleep(500);
        await b.eval(`document.querySelector('.rg-ring')?.click()`);
        await b.until(`!!document.querySelector('[data-rg-book] [data-world-home-ways]')`, 4000);
        await b.sleep(600);
        const bw = await b.eval(`({ n: document.querySelector('[data-rg-book] [data-world-home-ways]')?.dataset.worldHomeWays, rows: [...document.querySelectorAll('[data-rg-book] [data-world-home-way]')].map((e) => [e.dataset.worldHomeWay, Number(e.dataset.worldHomeWaySteps), e.classList.contains('is-best')]) })`);
        const rows = Object.fromEntries(bw.rows.map((r) => [r[0], r]));
        ok(bw.n === '2' && rows[deep]?.[1] === plan.length && rows[deep]?.[2] === true && rows[reached]?.[1] === 0 && rows[reached]?.[2] === false, 'C: the travel book lists the saved ways — steps left, the best marked, a reached one with none', bw.rows);
        await shot('C-book');
        await b.eval(`document.querySelector('[data-rg-book] [data-world-home-way-open=${JSON.stringify(deep)}]').click()`);
        await b.sleep(1200);
        const built = await b.eval(`({ parts: document.querySelectorAll('[data-world-home-built=${JSON.stringify(deep)}] [data-world-way-part]').length, house: window.__h.wayPick?.house === true, chain: window.__h.layer.chain?.tower ?? null })`);
        ok(built.parts === plan.length && built.house && built.chain === deep, 'C: a row shows how its way is built (its chain) and the map takes that way', built);
        await shot('C-built');
        await b.eval(`document.querySelector('[data-world-home-way-open=${JSON.stringify(deep)}]').click()`);
        await b.sleep(500);
        await b.eval(`document.querySelector('[data-world-home-way-open=${JSON.stringify(reached)}]').click()`);
        await b.sleep(500);
        await b.eval(`document.querySelector('[data-world-home-way-remove=${JSON.stringify(reached)}]').click()`);
        await b.sleep(700);
        same(await b.eval(`window.__h.ways().map((w) => w.target)`), [deep], 'C: „Remove" takes the way out of what is kept');
        await b.key('Escape');
        await b.sleep(600);
        ok(await press('[data-rg-next-invite]', false), 'C: the invitation can be pressed');
        await b.until(`!!document.querySelector('[data-rg-house-go]')`, 4000);
        await b.sleep(700);
        ok(await press('[data-rg-house-go]', false), 'C: the house\'s „Learn" can be pressed');
        await b.sleep(2200);
        const taken = await b.eval(`({ target: window.__h.nav()?.target ?? null, sheet: window.__h.sheet, home: document.querySelector('[data-world-way-home]')?.getAttribute('aria-pressed') ?? null, house: !!document.querySelector('[data-rg-house]') })`);
        ok(taken.target === deep && taken.sheet === first && taken.home === 'true' && !taken.house, 'C: „Learn" takes the saved way and starts its step (and it shows as saved)', taken);
        await shot('C-taken');
        await b.eval(`document.querySelector('[data-world-way-home]').click()`);
        await b.sleep(500);
        const off = await b.eval(`({ ways: window.__h.ways().length, pressed: document.querySelector('[data-world-way-home]')?.getAttribute('aria-pressed') ?? null })`);
        await b.eval(`document.querySelector('[data-world-way-home]').click()`);
        await b.sleep(500);
        const on = await b.eval(`({ ways: window.__h.ways().map((w) => w.target), pressed: document.querySelector('[data-world-way-home]')?.getAttribute('aria-pressed') ?? null })`);
        ok(off.ways === 0 && off.pressed === 'false' && on.pressed === 'true' && on.ways.length === 1 && on.ways[0] === deep, 'C: „Save" in the strip toggles the running way in what is kept', { off, on });
      }
    }
    /* C on a phone: the house's choices fit */
    if (await open('saved=deep', 390, 844, true)) {
      await tapAt(await b.eval(`window.__h.map.current.spot('home', '')`), true);
      await b.until(`!!document.querySelector('[data-rg-house] [data-rg-home-choice]')`, 4000);
      await b.sleep(1200);
      const f = await b.eval(`(() => { const box = document.querySelector('[data-rg-house]').getBoundingClientRect(), st = document.querySelector('.rg-stage').getBoundingClientRect(); return { top: box.top - st.top, left: box.left - st.left, right: st.right - box.right, go: document.querySelector('[data-rg-house-go]')?.dataset.rgHouseGo ?? null }; })()`);
      ok(f.top >= -1 && f.left >= -1 && f.right >= -1 && f.go !== null, 'C 390x844: the house box with its choices stays inside the map', f);
      await shot('C-390x844-house');
    }
    /* Without saved ways nothing changes */
    if (await open('way=deep', 1280, 800, false)) {
      const k = await b.eval(`document.querySelector('[data-rg-next-invite]')?.dataset.rgNextInvite ?? null`);
      ok(k !== 'way', 'no saved way: the invitation is the one it was', k);
      await tapAt(await b.eval(`window.__h.map.current.spot('home', '')`), false);
      await b.sleep(900);
      ok(await b.eval(`!!document.querySelector('[data-rg-house]') && !document.querySelector('[data-world-home-ways]')`), 'no saved way: the house has no list of ways');
    }
    const bad = b.problems.filter((x) => !/favicon|Failed to load resource/.test(x));
    ok(bad.length === 0, 'no page errors', bad.slice(0, 3));
  } catch (e) {
    fails.push('crashed: ' + (e?.stack ?? e));
  } finally {
    if (b !== null) await b.close();
    try { rmSync(out, { recursive: true, force: true }); } catch { /* temp */ }
  }
}

console.log(`${passed} passed, ${fails.length} failed`);
if (fails.length > 0) { for (const f of fails) console.log('FAIL', f); process.exit(1); }
console.log('ok app-wm-ways-check');
