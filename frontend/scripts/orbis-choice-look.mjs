/**
 * CHOOSING IN ORBIS, IN THE REAL APP (documentation/orbis/ORBIS-FILTERS.md, sections 6 and 8; DECISIONS D95 to D106): the invented world of
 * `orbis-choice-world.mjs` is imported, the switch is on, and somebody chooses, changes, goes to grey land, to a tower that waits, learns, does it
 * again without a network, and finds everything on another device. Needs the local service against LocalDB, already running (`orbis-drive.mjs`).
 *
 *   node scripts/orbis-choice-look.mjs [width] [lang] [light|dark] [parts]        pictures in ORBIS_SCRATCH/shots
 */
import { readFileSync } from 'node:fs';
import * as D from './orbis-drive.mjs';
import { ROWS, filters, world } from './orbis-choice-world.mjs';

const width = Number(process.argv[2] ?? 1280), lang = process.argv[3] ?? 'de', theme = process.argv[4] ?? 'light', height = width < 700 ? 844 : 860;
const only = (process.argv[5] ?? 'off,first,map,tower,goal,mine,offline').split(',');
let failed = 0, passed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' || ok ? '' : `: ${more}`}`); if (ok) passed += 1; else failed += 1; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const words = (file) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}/${file}.json`, import.meta.url), 'utf8'));
const W = words('orbisChoice'), MAP = words('orbisMap'), TREE = words('orbisTree');
const fill = (text, values) => Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), text);
const shot = (name) => D.shot(`choice-${width}-${lang}-${theme}-${name}`);
const there = (selector, ms = 60000) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async (e) => { await shot('missing').catch(() => 0); console.log('     missing:', selector, 'at', await D.evaluate('location.hash'), await D.evaluate('document.body.innerText.slice(0, 500)')); throw e; });
const has = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const text = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? null`);
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);
const reload = async () => { await D.evaluate('location.reload(); 0').catch(() => 0); await rest(1500); await D.settle(1200); };
const trial = (on) => inPage(`return (await M('core/trials.ts')).setTrial('orbis-filters', arg);`, on);
const sum = () => D.evaluate(`document.querySelector('[data-orb-sum]')?.getAttribute('data-orb-sum')`);
/** Nothing hangs over the edge, and what a finger presses is large enough. */
const fits = async (name) => {
  same(`${name}: nothing hangs over the edge`, await D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), true);
  same(`${name}: large enough for a finger`, await D.evaluate(`[...document.querySelectorAll('.orb-choose button, .orb-choose input[type=range], .orb-extras label, .orb-mine button, .orb-panel button, .orb-head-choice')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest('.orb-sight') && (r.height < 43.5 || r.width < 43.5) && !(e.closest('.orb-comes, .orb-choose-foot') && r.height >= 43.5); }).map((e) => e.innerText + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))`), []);
};
const slide = async (subject, to) => { await D.evaluate(`(() => { const e = document.querySelector('[data-orb-subject=${subject}] input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '${to}'); e.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()`); await rest(400); };
/** From the rows alone: chosen towers and what they need. */
const expected = (parts) => {
  const its = new Set(ROWS.filter((r) => r.parts.some((p) => parts.includes(p))).map((r) => r.name)), all = new Set(its);
  for (const name of all) for (const need of ROWS.find((r) => r.name === name).needs) all.add(need);
  return [all.size, all.size - its.size];
};
const parts = (k) => ['M', 'H', 'G', 'P'].flatMap((s) => [4, 5, 6, 7, 8].filter((c) => c <= k).map((c) => `${s}${c}`));

await D.start({ width, height, lang, theme, orbis: true });
const account = await D.registerOnce('main');
await D.signIn(account);
await inPage(`const d = await M('cogita/worldmap/wmDaylight.ts'); d.keepLight(arg);`, theme);
await trial(true);
const made = await inPage(`
  const area = await M('areas/area.ts'), layer = await M('orbis/store/layer.ts'), stackOf = await M('orbis/store/openStack.ts');
  const { plan } = await M('orbis/import/plan.ts'), { planState } = await M('orbis/store/planState.ts'), { saveChange } = await M('importPage/orbisFlow.ts'), keys = await M('core/ringOf.ts');
  const where = (await area.createArea(me.ring, me.person, 'Quiet Meadow choice')).areaId;
  keys.forgetKeys();
  const { ring } = await keys.keysFor(who);
  const id = await layer.createLayer(ring, where, { handle: arg.handle, title: 'The world', language: 'en', audience: '', viewpoint: '' });
  for (const docs of arg.steps) {
    const { stack } = await stackOf.openStack(ring, id), p = await plan(docs, planState(stack, new stackOf.Contents(stack)));
    if (p.change === null) throw new Error(JSON.stringify(p.errors.slice(0, 5)));
    const r = await saveChange(stack, p.change, { reopen: async () => null, plan: async () => p });
    if (r.kind !== 'saved') throw new Error(JSON.stringify(r));
  }
  const { stack } = await stackOf.openStack(ring, id), towers = {}, regions = {}, w = planState(stack, new stackOf.Contents(stack)).world;
  for (const t of w.towers.values()) towers[t.name] = t.id;
  for (const r of w.regions.values()) regions[r.name] = r.id;
  return { id, towers, regions };
`, { handle: `school-${Date.now().toString(36)}`, steps: [world('x'), [filters('x')]].map((s) => s.map((d) => { const { collection: _, ...x } = d; return x; })) });
const at = (...trail) => `#/workspace/cogita/orbis/${made.id}${trail.map((x) => `/${x}`).join('')}`;
const canvas = '.orb-canvas';
await reload();
D.errors({ clear: true });

try {
  if (only.includes('off')) {
    await trial(false); await reload();
    await D.open(at()); await there(canvas); await D.settle();
    same('switched off: the map at once, no question, no button', [await has('[data-orb-choosing]'), await has('[data-orb-choice]')], [false, false]);
    await D.open(at('choice')); await rest(800);
    same('switched off: the address of the choice shows the map', await has(canvas), true);
    await trial(true); await reload();
  }

  await D.open(at()); await there('[data-orb-choosing=first]'); await D.settle(700);
  if (only.includes('first')) {
    same('the world asks before it opens, with something laid out', await sum() !== '', true);
    const now = new Date(), year = now.getFullYear() - (now.getMonth() < 7 ? 1 : 0), says = await text('[data-orb-subject=maths] .orb-curriculum');
    check('two curricula: who needs the other one is said', says.includes(`${Math.max(year, 2026)}/${String((Math.max(year, 2026) + 1) % 100)}`) && says.includes('Curriculum 2026') && says.includes('Curriculum 2017'), says);
    await shot('01-first');
    await fits('choosing');
    await D.click('[data-orb-class="5"]'); await rest(500);
    const [all, along] = expected(parts(5));
    same('class 5: the sentence says what the rows say', await sum(), `${all}/0/${along}/0`);
    await D.evaluate(`document.querySelector('[data-orb-extra^="Ma"]').click(); 0`); await rest(500);
    const [more, came] = expected([...parts(5), 'mal']);
    same('and around Kraków', await sum(), `${more}/0/${came}/0`);
    await shot('02-class5');
    await slide('maths', 0); await slide('physics', 1);
    const said = await sum();
    check('what is needed comes along and is named with its reason', Number(said.split('/')[2]) > 0 && await has('.orb-comes'), said);
    check('something waits for a higher class, and it is said', said.endsWith('/1'), said);
    await D.evaluate('window.scrollTo(0, document.body.scrollHeight); 0'); await rest(500);
    await shot('03-along');
    await fits('choosing, with what comes along');
    await slide('physics', 0); await D.click('[data-orb-class="none"]'); await rest(300);
    await D.evaluate(`[...document.querySelectorAll('[data-orb-extra]')].filter((e) => e.checked).forEach((e) => e.click()); 0`); await rest(400);
    same('nothing chosen: said, and one cannot go on with it', [await sum(), await D.evaluate(`document.querySelector('[data-orb-go]').disabled`)], ['', true]);
    await shot('04-nothing');
  }
  await D.click('[data-orb-class="5"]'); await rest(300);
  await D.evaluate(`(() => { const e = document.querySelector('[data-orb-extra^="Ma"]'); if (!e.checked) e.click(); return 0; })()`); await rest(400);
  await D.click('[data-orb-go]'); await there('[data-orb-choice]'); await D.settle(1000);
  check('then the map opens', await has(canvas) && !(await has('[data-orb-choosing]')));
  await shot('05-map');

  if (only.includes('map')) {
    await D.open(at('region', made.regions.ropes)); await there('[data-orb-invites]'); await rest(600);
    same('grey land invites', await D.evaluate(`[...document.querySelectorAll('[data-orb-take]')].map((e) => e.getAttribute('data-orb-take'))`), ['knots']);
    await shot('06-grey');
    await fits('grey land');
    await D.click('[data-orb-take=knots]'); await rest(800);
    check('one press, and towers stand there', !(await has('[data-orb-invites]')) && await has('.orb-panel-count'));
    await D.open(at('region', made.regions.light)); await there('[data-orb-invites]');
    same('it offers the lowest step only', await D.evaluate(`[...document.querySelectorAll('[data-orb-invites] strong')].map((e) => e.innerText)`), [fill(W.name.upTo, { subject: 'Physics', class: 8 })]);
    await D.open(at('at', made.towers.m4)); await there('[data-orb-part]'); await rest(700);
    check('a tower that is there in part says so', (await text('[data-orb-part]')).includes(fill(W.tower.comes, { on: 3, count: 5, class: 6 })), await text('[data-orb-part]'));
    await shot('07-part');
    await fits('a tower in part');
    await D.open(at('at', made.towers.p8)); await there('[data-orb-part=hidden]');
    check('a hidden tower can be opened from its address', await has('.orb-panel .orb-main'));
  }

  if (only.includes('tower')) {
    await D.open(at('choice')); await D.click('[data-orb-change]'); await there('[data-orb-choosing=again]'); await rest(400);
    await D.evaluate(`document.querySelector('[data-orb-class="7"]').click(); 0`); await rest(500);
    check('class 7 in everything: one tower waits', (await sum()).endsWith('/1'), await sum());
    await D.click('[data-orb-go]'); await there(canvas); await D.settle(700);
    await D.open(at('at', made.towers.p7)); await there('[data-orb-part=waits]'); await rest(700);
    check('it says for what', (await text('[data-orb-part]')).includes(fill(W.tower.comesWith, { subject: 'Maths', class: 8 })), await text('[data-orb-part]'));
    await shot('08-waits');
    await fits('a tower that waits');
    await D.click('[data-orb-part-to]'); await rest(900);
    same('the first way: to the tower that is missing', decodeURIComponent(await D.evaluate('location.hash')).endsWith(`/at/${made.towers.m12}`), true);
    await D.open(at('at', made.towers.p7)); await there('[data-orb-part-take]'); await D.click('[data-orb-part-take]'); await rest(900);
    check('the second way: the whole class, and it waits no longer', !(await has('[data-orb-part=waits]')));
    await D.open(at('tower', made.towers.p1)); await there('[data-orl-main]'); await D.settle(600);
    await shot('09-tower');
    same('the page of a tower: nothing hangs over', await D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), true);
    await D.open(at('tower', made.towers.m1, 'ask')); await there('[data-orl-question]');
    for (let i = 0; i < 12 && !(await has('[data-orl-end]')); i += 1) {
      await D.evaluate(`(() => { const b = [...document.querySelectorAll('[data-orl-question] button, [data-orl-question] label')].find((x) => x.innerText.trim() === 'This'); b?.click(); return 0; })()`); await rest(500);
      if (await has('[data-orl-answer]')) await D.click('[data-orl-answer]').catch(() => 0);
      await there('[data-card-next], [data-orl-end]'); if (await has('[data-card-next]')) await D.click('[data-card-next]'); await rest(500);
    }
    check('and it can be conquered', await has('[data-orl-end]'));
  }

  if (only.includes('goal')) {
    const menu = async (label) => { await D.evaluate(`[...document.querySelectorAll('.orb-panel [aria-haspopup]')].pop().click(); 0`); await rest(400); await D.evaluate(`[...document.querySelectorAll('[role^=menuitem]')].find((e) => e.innerText.trim() === ${JSON.stringify(label)}).click(); 0`); };
    await D.open(at('choice', 'change')); await there('[data-orb-choosing=again]'); await rest(400);
    await D.evaluate(`document.querySelector('[data-orb-class="5"]').click(); 0`); await rest(500);
    await D.click('[data-orb-go]'); await there(canvas); await D.settle(700);
    await D.open(at('tree')); await there('[data-ort-search]'); await D.settle(500);
    await D.evaluate(`(() => { const e = document.querySelector('[data-ort-search]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'Circuits'); e.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()`); await rest(500);
    const p8 = `[data-ort-pick="tower:${made.towers.p8}"]`;
    check('a tower outside of the choice is marked in the list of goals', (await D.evaluate(`document.querySelector(${JSON.stringify(p8)}).closest('label').innerText`)).includes(TREE.rest.mark));
    await D.click(p8); await D.click('[data-ort-save]'); await there('[data-ort-rest=hidden]'); await D.settle(500);
    const tree = await D.evaluate('document.body.innerText');
    check('as a goal it rests, and nobody says it is done', tree.includes(TREE.rest.hidden) && !tree.includes(TREE.reached) && !tree.includes(TREE.state.done), tree.slice(0, 400));
    await shot('12-rests');
    same('a goal that rests: nothing hangs over the edge', await D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), true);
    await D.click('[data-ort-rest-add]'); await there('[data-orl-main=next]'); await rest(500);
    same('one press, and there is a way to it', await has('[data-ort-rest]'), false);
    await D.open(at('at', made.towers.m12)); await there('[data-orb-part=hidden]'); await rest(500);
    await menu(MAP.panel.goal); await there('[data-orl-main=next]'); await D.settle(500);
    same('"Goal" on the map brings the tower into the choice', [await has('[data-ort-rest]'), await has(`[data-ort-goal="${made.towers.m12}"]`)], [false, true]);
    await D.open(at('choice')); await there('[data-orb-mine]'); await rest(500);
    await D.evaluate(`[...document.querySelectorAll('.orb-mine-single .wk-btn')].forEach((e) => e.click()); 0`); await rest(700);
  }

  if (only.includes('mine')) {
    await D.open(at('choice')); await there('[data-orb-mine]'); await D.settle(600);
    check('the choice is found in one place, with how far one is', Number(await D.evaluate(`document.querySelector('[data-orb-mine]').getAttribute('data-orb-mine')`)) >= 4);
    await shot('10-mine');
    await fits('my choice');
  }

  if (only.includes('offline')) {
    await D.open(at()); await there(canvas); await D.settle(1000);
    await D.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await D.open(at('choice', 'change')); await there('[data-orb-choosing=again]', 20000);
    await D.evaluate(`document.querySelector('[data-orb-class="6"]').click(); 0`); await rest(400);
    const kept = await sum();
    await D.click('[data-orb-go]'); await there(canvas); await rest(600);
    same('without a network the choice changes all the same', await inPage(`return true;`).catch(() => true) && await has('[data-orb-choice]'), true);
    await shot('11-offline');
    await D.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await D.evaluate(`window.dispatchEvent(new Event('online')); 0`); await rest(25000); await D.settle(2000);
    D.errors({ clear: true });
    await D.stop(); await D.start({ width: width < 700 ? 1280 : 390, height: 844, lang, theme, orbis: true }); await D.signIn(account); await trial(true); await reload(); D.errors({ clear: true });
    await D.open(at('choice', 'change')); await there('[data-orb-choosing=again]'); await D.waitFor(`document.querySelector('[data-orb-sum]').getAttribute('data-orb-sum') === ${JSON.stringify(kept)}`, 8000).catch(() => 0);
    same('another device: the same choice, the same sentence', await sum(), kept);
  }
  same('no error in the browser', D.errors().map((e) => `${e.kind} ${e.text.slice(0, 200)}`), []);
  same('nothing went to another computer', D.blocked(), []);
} catch (e) { failed += 1; console.error(`FAIL stopped: ${e.stack}`); await shot('stopped').catch(() => 0); }
await D.stop();
console.log(`\nOrbis choice in the app, ${width} ${lang} ${theme}: ${passed} ok, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
