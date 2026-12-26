/**
 * 2026-12-26 — A HOME AND ITS ADDITION ON THE SCREEN (documentation/COGITA-WORLDS.md, 4a), the real page of a base with a real learner:
 *   1. somebody who reads both, at the addition: one world — the towers of both, those won in either still won, the line that says so, and
 *      "only this world"; at the home: the home alone and the way to both;
 *   2. somebody who reads only the home: the same towers as without any addition; in the whole page no name, no id, no line;
 *   3. an author: the line in "Knowledge", the box in "Set up", the dialog that makes and undoes it.
 *
 *   node scripts/app-worlds-addition-check.mjs [folder for pictures]      (LANG_=de|pl|en, GFX=simple|full, ONLY=both|home|author)
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { madeUpWorld } from './lib/madeUpWorld.mjs';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const HERE = join(process.cwd(), 'scripts/harness/').replace(/\\/g, '/');
const SHOTS = process.argv[2] ?? null, LANG = process.env.LANG_ ?? 'de', GFX = process.env.GFX ?? 'simple', ONLY = process.env.ONLY ?? '';
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const HOME = '00000000-0000-7000-8000-00000000000a', ADD = '00000000-0000-7000-8000-00000000000b';
const SECRET = 'Olympiade';
const named = (world, names) => {
  let i = 0;
  for (const e of world.doc.entities) if (e.kinds?.[0]?.endsWith('/topic')) { e.data.name = names[i] ?? e.data.name; i += 1; }
  return world.doc;
};
const H = madeUpWorld({ seed: 3, name: 'Elektrizität', handle: 'elektrizitaet', prefix: 'el', towers: 14, questions: 34, regions: 2, stories: 1, labs: 0 });
const A = madeUpWorld({ seed: 4, name: `Elektrizität für die ${SECRET}`, handle: 'olympiade', prefix: 'oly', towers: 6, questions: 14, regions: 1, stories: 0, labs: 0, outer: [{ handle: 'home', towers: H.facts.towers.slice(0, 5), questions: [], needs: 0.8 }], worlds: [{ id: HOME, handle: 'home', name: 'Elektrizität' }] });
const worlds = [
  { libraryId: HOME, areaId: '00000000-0000-7000-8000-0000000000aa', name: 'Elektrizität', open: true, won: 5, doc: named(H, ['Ladung', 'Strom', 'Spannung', 'Widerstand', 'Stromkreis', 'Leitung', 'Leistung', 'Magnetfeld', 'Spule', 'Induktion', 'Generator', 'Transformator', 'Schwingkreis', 'Funkwellen']) },
  { libraryId: ADD, areaId: '00000000-0000-7000-8000-0000000000bb', name: `Elektrizität für die ${SECRET}`, open: false, won: 2, adds: HOME, doc: named(A, ['Maschenregel', 'Knotenregel', 'Brückenschaltung', 'Ersatzquelle', 'Schwarze Kästen', 'Kettenleiter']) }
];
const work = await mkdtemp(join(tmpdir(), 'app-worlds-addition-'));
await writeFile(join(work, 'worlds.js'), `window.__worlds = ${JSON.stringify(worlds)};`);
const page = await buildPage(work, 'addition', join(HERE, 'worldsAddition.tsx'), {
  lang: LANG, body: 'margin:0}.wk-app{display:block!important}.wk-main{margin-inline:auto!important',
  alias: [[/(^|\/)near$/, join(HERE, 'stubNear.ts')], [/(^|\/)beside$/, join(HERE, 'stubBeside.ts')]],
  /* `library/sources` has the same name: only the one of Cogita is answered here. */
  setup: (b) => b.onResolve({ filter: /(^|\/)sources$/ }, (a) => (join(a.importer ? dirname(a.importer) : '', a.path).replace(/\\/g, '/').endsWith('app/cogita/sources') ? { path: join(HERE, 'stubSources.ts') } : undefined)),
  pre: `try{localStorage.clear();sessionStorage.clear();localStorage.setItem("cg-wm-graphics",${JSON.stringify(GFX)});localStorage.setItem("cg-wm-invite","0")}catch(e){}window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};document.write('<script src="worlds.js"></' + 'script>');`
});
const b = await launch({ page, width: 390, height: 844, touch: true });
const learn = (id, tail = '') => `#/workspace/learn/${id}${tail}`, author = (id, tail = '') => `#/workspace/knowledge/${id}${tail}`;
const go = async (query, hash, there) => {
  await b.send('Page.navigate', { url: 'about:blank' });
  await b.open(`${query}&lang=${LANG}${hash}`, 400);
  const came = await b.until(`document.getElementById('err') !== null || (${there})`, 60000);
  if (!came || (await b.eval(`document.getElementById('err')?.textContent ?? null`)) !== null) {
    if (SHOTS !== null) await b.shot(join(SHOTS, 'failed.png'));
    assert.fail(`${query} ${hash} did not come: ${await b.eval(`document.getElementById('err')?.textContent ?? document.getElementById('root').innerText.slice(0, 600)`)} — ${b.problems.join(' | ')}`);
  }
  await b.sleep(900);
};
const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `worlds-addition-${name}.png`)); };
const LINE = (is) => `document.querySelector('[data-home-line${is === undefined ? '' : `="${is}"`}]') !== null`;
const START = `document.querySelector('[data-world-start-go]') !== null`;
const MAP = GFX === 'full' ? `document.querySelector('.cg-wm-m3:not(.is-pending)') !== null` : `document.querySelector('[data-world-canvas]') !== null`;
const HTML = `document.querySelector('#root').outerHTML`;
const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
/** The number of towers the start of the world names (it stands there a moment after the card). */
const TOWERS = `Number(/(\\d+)/.exec([...document.querySelectorAll('#root p')].map((p) => p.innerText).find((x) => /\\d+ (Türm|towers|wież)/.test(x)) ?? '')?.[1] ?? 0)`;
const towers = async () => { await b.until(`${TOWERS} > 0`, 20000); return b.eval(TOWERS); };
const press = async (sel, there) => { await b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); assert.ok(await b.until(there, 60000), `${sel}: nothing came — ${b.problems.join(' | ')}`); await b.sleep(500); };
/** Nothing is wider than the screen (a page that is makes the phone zoom out: then `innerWidth` grows with it). */
let across = 390;
const wide = () => `(() => { const w = ${across}; return Math.max(document.documentElement.scrollWidth, window.innerWidth) <= w + 1 ? '' : [...document.querySelectorAll('#root *, dialog *, [role=dialog], [role=dialog] *')].filter((e) => e.getBoundingClientRect().right > w + 1 && e.getBoundingClientRect().width > 0).slice(0, 12).map((e) => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)).join(' | ') || 'wide'; })()`;
const fits = async () => assert.equal(await b.eval(wide()), '', 'nothing is wider than the screen');
const high = async (sel) => assert.ok((await b.eval(`Math.min(...[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.getBoundingClientRect().height))`)) >= 43.5, `${sel} is too low for a finger`);
const clean = async (where) => { const html = await b.eval(HTML); for (const x of [SECRET, ADD, ADD.slice(-4), 'oly/', 'Maschenregel', 'data-home-line']) assert.ok(!html.includes(x), `${where}: a trace of the addition: ${x}`); };
/** The map open, seen as a whole. */
const map = async (name) => { await press('[data-world-start-go]', MAP); await b.sleep(GFX === 'full' ? 4000 : 1500); await shot(name); };

try {
  if (ONLY === '' || ONLY === 'both') {
    await go('who=both', learn(ADD, '/swiat'), `${LINE('together')} && ${START}`);
    assert.equal(await towers(), 20, 'the towers of both');
    assert.ok((await text('[data-home-line]')).includes('Elektrizität'));
    await fits(); await high('[data-home-both]');
    await shot(`both-start-${LANG}`);
    await map(`both-map-${LANG}`);
    await go('who=both', learn(ADD, '/swiat'), `${LINE('together')} && ${START}`);
    await press('[data-home-both]', `${LINE('alone')} && ${START}`);
    assert.equal(await towers(), 6, 'only the addition');
    await press('[data-home-both]', `${LINE('together')} && ${START}`);
    assert.equal(await towers(), 20, 'and both again');
    await go('who=both', learn(HOME, '/swiat'), `${LINE('home')} && ${START}`);
    assert.equal(await towers(), 14, 'at its own address the home alone');
    assert.equal(await b.eval(`document.querySelector('[data-home-way]').dataset.homeWay`), ADD);
    await fits();
    await shot(`home-start-of-both-${LANG}`);
    ok('who reads both: at the addition one world of 14 + 6 towers, "only this world" and back; at the home the home alone and the way to both');
  }
  if (ONLY === '' || ONLY === 'home') {
    await go('who=home', learn(HOME, '/swiat'), START);
    assert.equal(await towers(), 14);
    await clean('the start of the world');
    await shot(`home-only-start-${LANG}`);
    await map(`home-only-map-${LANG}`);
    await clean('the map');
    for (const page of ['nauka', 'odcinki', 'postepy', 'swiaty']) { await go('who=home', learn(HOME, `/${page}`), `document.querySelector('.cg') !== null`); await clean(page); }
    await go('who=home', learn(ADD, '/swiat'), `document.getElementById('nowhere') !== null`);
    ok('who reads only the home: 14 towers; on the map and every page of learning no line, no name, no id of the addition');
  }
  if (ONLY === '' || ONLY === 'author') {
    for (const [screen, w, h, phone] of [['phone', 390, 844, true], ['desktop', 1280, 800, false]]) {
      await b.size(w, h, phone); across = w;
      await go('who=author', author(ADD, '/wpisy'), LINE('addition'));
      await fits();
      await shot(`line-${screen}-${LANG}`);
      await go('who=author&undone=1', author(ADD, '/ustawienia'), `document.querySelector('[data-home-make]') !== null`);
      await press('[data-home-make]', `document.querySelector('[data-home-pick]') !== null`);
      await b.eval(`(() => { const e = document.querySelector('[data-home-pick]'); if (e.value === ${JSON.stringify(HOME)}) return; e.value = ${JSON.stringify(HOME)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      assert.ok(await b.until(`document.querySelector('[data-home-says]') !== null`, 8000), 'the dialog says what it means');
      await b.sleep(400);
      await fits();
      if (phone) await high('.cg-home-dialog button, .cg-home-dialog select');
      assert.equal(await b.eval(`document.querySelector('[data-home-says]').dataset.homeSays`), 'all');
      await shot(`dialog-${screen}-${LANG}`);
      await press('[data-home-do]', `document.querySelector('[data-home-undo]') !== null`);
      await b.eval(`document.querySelector('[data-home-box]').scrollIntoView({ block: 'center' })`);
      await b.sleep(300);
      await shot(`box-${screen}-${LANG}`);
      await press('[data-home-undo]', `document.querySelector('[data-home-dialog="undo"]') !== null`);
      await shot(`undo-${screen}-${LANG}`);
      await press('[data-home-do]', `document.querySelector('[data-home-make]') !== null`);
    }
    /* A home not everybody who reads the addition can open: the dialog says what they will miss. */
    await b.size(390, 844, true); across = 390;
    await go('who=author&undone=1&closed=1', author(ADD, '/ustawienia'), `document.querySelector('[data-home-make]') !== null`);
    await press('[data-home-make]', `document.querySelector('[data-home-pick]') !== null`);
    await b.eval(`(() => { const e = document.querySelector('[data-home-pick]'); if (e.value === ${JSON.stringify(HOME)}) return; e.value = ${JSON.stringify(HOME)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    assert.ok(await b.until(`document.querySelector('[data-home-says="some"]') !== null`, 8000), 'the dialog says who will miss something');
    await b.sleep(400);
    await fits();
    await shot(`dialog-not-all-phone-${LANG}`);
    ok('an author: the line, the dialog that says what it means, made and undone');
  }
  assert.deepEqual(b.problems.filter((x) => !/not here|404/.test(x)), []);
} finally {
  await b.close();
  await rm(work, { recursive: true, force: true });
}
console.log(`\napp-worlds-addition-check: ${passed} passed`);
