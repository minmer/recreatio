/**
 * CHOOSING IN A WORLD OF 100,000 TOWERS WITH 50 FILTERS, IN THE REAL APP (documentation/orbis/ORBIS-FILTERS.md, section 8): the world is made up,
 * written into the local test database as an import writes it, and then opened, chosen in and looked at. Prints times; needs what `orbis-choice-look.mjs` needs.
 *
 *   node scripts/orbis-choice-large.mjs [width] [towers]        pictures in ORBIS_SCRATCH/shots
 */
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 1280), towers = Number(process.argv[3] ?? 100000), height = width < 700 ? 844 : 860;
let failed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : `: ${more}`}`); if (!ok) failed += 1; };
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
const HEAD = `const M = (p) => import('/src/app/' + p); const who = await (await M('core/session.ts')).whoIsThere(); const me = await (await M('core/me.ts')).loadMe(who);`;

await D.start({ width, height, lang: 'de', orbis: true });
const account = await D.registerOnce('main');
const enter = async () => { await D.signIn(account); await D.evaluate(`(async () => { ${HEAD} (await M('core/trials.ts')).setTrial('orbis-filters', true); return 0; })()`); };
await enter();
/* Making it takes minutes: started, then asked for. */
await D.evaluate(`(() => { window.__large = null; (async () => {
  ${HEAD}
  const area = await M('areas/area.ts'), layerOf = await M('orbis/store/layer.ts'), save = await M('orbis/store/save.ts'), stackOf = await M('orbis/store/openStack.ts'), keys = await M('core/ringOf.ts');
  const { placeNew } = await M('orbis/place/place.ts'), { makeWorld } = await import('/scripts/orbis-map-world.mjs');
  const where = (await area.createArea(me.ring, me.person, 'Quiet Meadow large')).areaId;
  keys.forgetKeys();
  const { ring } = await keys.keysFor(who);
  const L = await layerOf.createLayer(ring, where, { handle: 'large-' + Date.now().toString(36), title: 'A large world', language: 'en', audience: '', viewpoint: '' });
  const w = makeWorld(placeNew, { towers: ${towers}, continents: 8, subs: 25 }), id = (x) => L + x.slice(1), num = (x) => Number(x.slice(2));
  const layer = (await layerOf.openLayer(ring, L)).layer, files = new Map(), write = [], chunks = new Map(), heights = new Map();
  const chunkIds = new Map(), chunkOf = (n) => { const at = Math.floor(n / 40); if (!chunkIds.has(at)) chunkIds.set(at, crypto.randomUUID()); return chunkIds.get(at); };
  const heightOf = (t) => { let h = heights.get(t); if (h === undefined) { const needs = w.towers.get(t).entrances[0].needs; h = needs.length === 0 ? 0 : 1 + Math.max(...needs.map(heightOf)); heights.set(t, h); } return h; };
  for (const r of w.regions.values()) {
    const n = num(r.id), chunk = chunkOf(n), own = { n, name: 'r' + n, parent: r.parent === null ? null : id(r.parent), order: n, title: r.title, question: r.question, land: r.land, chunk };
    if (r.towers.length === 0) { write.push({ kind: 'orbis-region', data: { v: 1, own, towers: 0, packs: [], uses: [] } }); continue; }
    const its = r.towers.map((t) => w.towers.get(t));
    files.set('p' + n, JSON.stringify({ v: 1, towers: its.map((t) => ({ id: id(t.id), slides: [{ n: 21, name: 's', text: 'About it.' }], entrances: [{ n: 1, name: 'e', needs: t.entrances[0].needs.map(id), slides: [] }], bridges: [],
      groups: [1, 2].map((g) => ({ n: g, name: 'g' + g, title: 'Part ' + g })), questions: [1, 2].map((g) => ({ n: 10 + g, name: 'q' + g, direct: [id(t.id) + '#' + g], covers: [], mistakes: [], ask: { form: 'number', prompt: 'How much is it?', answers: ['3'] } })) })) }));
    files.set('r' + n, JSON.stringify({ v: 1, reach: {}, common: {} }));
    if (!chunks.has(chunk)) chunks.set(chunk, {});
    chunks.get(chunk)[id(r.id)] = its.map((t) => ({ id: id(t.id), name: 't' + num(t.id), title: t.title, ways: [[1, ...t.entrances[0].needs.map(id)]], groups: [1, 2], x: t.x, y: t.y, height: heightOf(t.id), minutes: 5 }));
    write.push({ kind: 'orbis-region', data: { v: 1, own, towers: its.length, uses: [], packs: [{ ...save.newFile('p' + n), towers: its.map((t) => id(t.id)) }], reach: save.newFile('r' + n) } });
  }
  for (const [c, regions] of chunks) { files.set(c, JSON.stringify({ v: 1, regions })); write.push({ kind: 'orbis-chunk', id: c, data: { v: 1, ...save.newFile(c), regions: Object.keys(regions), towers: Object.values(regions).reduce((n, r) => n + r.length, 0) } }); }
  write.push({ kind: 'orbis-world', data: { ...layer.world.data, next: { tower: 100000 + w.towers.size, region: w.regions.size + 1, inner: 100 } } });
  const saved = await save.commit(layer, { what: 'large', write, files });
  if (!saved.ok) throw new Error(JSON.stringify(saved));
  const { plan } = await M('orbis/import/plan.ts'), { planState } = await M('orbis/store/planState.ts'), { saveChange } = await M('importPage/orbisFlow.ts');
  const { stack } = await stackOf.openStack(ring, L), leaves = [...w.regions.values()].filter((r) => r.towers.length > 0).map((r) => 'r' + num(r.id));
  const filters = Array.from({ length: 50 }, (_, f) => ({ name: 'f' + f, title: 'Extra ' + f, for: 'Somebody',
    ...(f < 40 ? { curriculum: { name: 'pl', title: 'Curriculum' }, subject: { name: 's' + (f % 5), title: 'Subject ' + (1 + f % 5) }, class: 1 + Math.floor(f / 5) } : {}),
    regions: [...new Set(Array.from({ length: Math.max(1, Math.floor(leaves.length * (f < 40 ? 0.014 : 0.004))) }, (_, k) => leaves[(f * 37 + k * 11) % leaves.length]))] }));
  const began = performance.now();
  const p = await plan([{ format: 'recreatio/orbis-filter', version: 1, part: 'orbis', filters }], planState(stack, new stackOf.Contents(stack)));
  if (p.change === null) throw new Error(JSON.stringify(p.errors.slice(0, 5)));
  const r = await saveChange(stack, p.change, { reopen: async () => null, plan: async () => p });
  if (r.kind !== 'saved') throw new Error(JSON.stringify(r));
  const packs = [...stack.top.regions.values()].flatMap((x) => [...(x.data.packs ?? []).map((f) => f.file), ...(x.data.reach ? [x.data.reach.file] : [])]);
  window.__large = { id: L, packs, leaves: leaves.length, took: Math.round((performance.now() - began) / 1000) };
})().catch((e) => { window.__large = { error: String(e.stack ?? e) }; }); return 0; })()`);
await D.waitFor('window.__large !== null', 1500000);
const made = await D.evaluate('window.__large');
if (made.error) { console.log(made.error); await D.stop(); process.exit(1); }
console.log(`     made: ${towers.toLocaleString('en')} towers in ${made.leaves} regions, 50 filters; importing the filters took ${made.took} s`);
/* Another device: this one still holds every file it has written. */
await D.stop(); await D.start({ width, height, lang: 'de', orbis: true }); await enter();
await D.evaluate('location.reload(); 0').catch(() => 0); await rest(1500); await D.settle(1500);
D.errors({ clear: true }); D.requests({ clear: true });

try {
  const at = (...x) => `#/workspace/cogita/orbis/${made.id}${x.map((y) => `/${y}`).join('')}`;
  let from = Date.now();
  /* How long the page stands still in one piece; the browser notes every piece above 50 ms. Pictures the browser takes here (D.shot) are left out by asking before them. */
  await D.evaluate(`window.__blocks = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__blocks.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); 0`);
  const blocks = async () => { await rest(300); return D.evaluate('window.__blocks.splice(0).sort((a, b) => b - a).slice(0, 5)'); };
  const smooth = async (what) => { const its = await blocks(); check(`${what}: the page never stands still for 200 ms`, (its[0] ?? 0) < 200, `${its.join(', ') || 'nothing above 50'} ms`); };
  await D.evaluate(`location.hash = ${JSON.stringify(at())}; 0`);
  await D.waitFor(`document.querySelector('[data-orb-sum]')`, 180000);
  console.log(`     opened for the first time on this device, until one can choose    ${Date.now() - from} ms`);
  await D.settle(1500);
  console.log(`     … the longest pieces of it: ${(await blocks()).join(', ')} ms`);
  const files = (list) => D.requests().filter((r) => list.some((id) => r.url.includes(id))).length;
  check('opening reads no content of any region', made.packs.length >= made.leaves && D.requests().some((r) => r.url.includes('/file/')) && files(made.packs) === 0, `${files(made.packs)} of ${made.packs.length} files`);
  /** From the move of the slider until the picture after it. */
  const move = (n, to) => D.evaluate(`new Promise((done) => {
    const e = document.querySelectorAll('.orb-subject input')[${n}], sum = document.querySelector('[data-orb-sum]'), was = sum.getAttribute('data-orb-sum'), from = performance.now();
    let first = 0;
    const look = () => { if (sum.getAttribute('data-orb-sum') !== was) requestAnimationFrame(() => done([Math.round(first), Math.round(performance.now() - from), sum.getAttribute('data-orb-sum')])); else if (performance.now() - from > 8000) done([Math.round(first), -1, was]); else requestAnimationFrame(look); };
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(String(to))}); e.dispatchEvent(new Event('input', { bubbles: true }));
    requestAnimationFrame(() => { first = performance.now() - from; look(); });
  })`);
  const moves = [];
  for (const [n, to] of [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [0, 3], [1, 5], [2, 0], [2, 6]]) moves.push(await move(n, to));
  await smooth('moving sliders');
  const sorted = moves.map((m) => m[1]).sort((a, b) => a - b);
  console.log(`     a move of a slider: it stands at the new place after ${Math.max(...moves.map((m) => m[0]))} ms at most; map and sentence after ${sorted[4]} ms usually, ${sorted[8]} ms at most   (${moves[4][2]})`);
  check('a move of a slider shows within half a second', sorted[4] > 0 && sorted[4] < 500);
  check('nor does choosing', files(made.packs) === 0);
  await D.shot(`large-${width}-choosing`);
  from = Date.now();
  await D.click('[data-orb-go]'); await D.waitFor(`document.querySelector('[data-orb-choice]')`, 60000);
  console.log(`     the choice made, until the map stands    ${Date.now() - from} ms`);
  await D.settle(1500);
  await smooth('making the choice');
  await D.evaluate(`location.hash = ${JSON.stringify(at('choice', 'change'))}; 0`); await D.waitFor(`document.querySelector('[data-orb-sum]')`, 60000); await D.settle(800);
  await smooth('opening the choice again');
  await D.evaluate(`location.hash = ${JSON.stringify(at())}; 0`); await D.waitFor(`document.querySelector('.orb-canvas')`, 60000); await D.settle(1500);
  const draws = [];
  for (let i = 0; i < 9; i += 1) { await D.evaluate(`document.querySelectorAll('.orb-tool')[0].click(); 0`); await rest(120); draws.push(await D.evaluate(`(({ ms, tier, towers }) => [Number(ms), tier, Number(towers)])(document.querySelector('.orb-canvas').dataset)`)); if (i === 1 || i === 5) await D.shot(`large-${width}-map${i}`); }
  console.log(`     one picture of the map, from afar to near: ${draws.map((d) => `${d[1]} ${d[2]} ${d[0]} ms`).join(' · ')}`);
  check('a picture of the map takes less than 50 ms at every zoom', Math.max(...draws.map((d) => d[0])) < 50);
  /* Opening the world once more: with the choice, and with the switch off, when no filter is looked at. What the choice adds must be small. */
  const again = async () => {
    await D.evaluate(`location.hash = '#/workspace'; 0`); await rest(500); await D.evaluate('location.reload(); 0').catch(() => 0); await rest(1500); await D.settle(1500);
    await D.evaluate(`window.__blocks = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__blocks.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); 0`);
    await D.evaluate(`location.hash = ${JSON.stringify(at())}; 0`); await D.waitFor(`document.querySelector('.orb-canvas')`, 60000); await D.settle(1500);
    return blocks();
  };
  const chosen = await again();
  await D.evaluate(`(async () => { ${HEAD} (await M('core/trials.ts')).setTrial('orbis-filters', false); return 0; })()`);
  const plain = await again();
  await D.evaluate(`(async () => { ${HEAD} (await M('core/trials.ts')).setTrial('orbis-filters', true); return 0; })()`);
  console.log(`     opened once more, the longest pieces: with the choice ${chosen.join(', ')} ms; with the switch off ${plain.join(', ')} ms`);
  check('no error in the browser', D.errors().length === 0, JSON.stringify(D.errors().slice(0, 3)));
} catch (e) { failed += 1; console.error(`FAIL stopped: ${e.stack}`); await D.shot('large-stopped').catch(() => 0); }
await D.stop();
process.exit(failed > 0 ? 1 : 0);
