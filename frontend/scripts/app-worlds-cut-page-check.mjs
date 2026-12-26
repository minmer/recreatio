/**
 * 2026-12-26 — THE PAGE "DIVIDE OR PUT TOGETHER" ON THE SCREEN (documentation/COGITA-WORLDS.md, 4d; `cogita/worlds/cut/CutWorld.tsx`), with the real plan,
 * preview and trial over a made-up world; only the service is missing (`harness/stubCutRun.ts`):
 *   1. "Set up": the card beside the groups, for authors only;
 *   2. dividing: choose, look, try, do — the last button only after a trial without a difference; the steps, the links at the end;
 *   3. it stops on the way: what the page says, going on, giving up;
 *   4. putting two together; a reader;
 *   5. a part of a page that names a thing which moved shows the world of today (`pageBase.ts`); a base that was never cut opens once;
 *   The card is shown whatever `CUT_ON` (`CutSetting.tsx`) says: only here, in the bundle of this check;
 *   everywhere: nothing wider than the phone, every control high enough for a finger.
 *
 *   node scripts/app-worlds-cut-page-check.mjs [folder for pictures]      (LANG_=de|pl|en)
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { madeUpWorld } from './lib/madeUpWorld.mjs';
import { idNo, worldToCut } from './lib/worldToCut.mjs';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const HERE = join(process.cwd(), 'scripts/harness/').replace(/\\/g, '/');
const SHOTS = process.argv[2] ?? null, LANG = process.env.LANG_ ?? 'de';
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
const AREA = idNo(0xa000);
const NAMES = ['Quelle', 'Bach', 'Fluss', 'Mündung', 'Ufer', 'Strömung', 'Hochwasser', 'Damm', 'Schleuse', 'Kanal', 'Hafen', 'Küste', 'Ebbe', 'Flut', 'Welle', 'Düne', 'Watt', 'Insel', 'Strand', 'Klippe', 'Riff', 'Bucht', 'Leuchtturm', 'Seekarte'];
const { rich } = worldToCut({}, { NOW: Date.now(), AREA });
const named = (doc, regions) => {
  let i = 0;
  for (const e of doc.entities) if (e.kinds?.[0]?.endsWith('/topic')) { e.data.name = NAMES[i % NAMES.length]; i += 1; }
  (doc.settings.mapHints?.regions ?? []).forEach((r, k) => { r.name = regions[k] ?? r.name; });
  return doc;
};
const worlds = [
  { libraryId: idNo(1), areaId: AREA, name: 'Wasser und Meer', open: true, won: 7, doc: named(rich(madeUpWorld({ seed: 3 }).doc), ['Vom Regen zum Fluss', 'Am Meer', 'Draußen auf See']) },
  { libraryId: idNo(2), areaId: AREA, name: 'Wetter', open: true, won: 2, doc: named(madeUpWorld({ seed: 5, name: 'Wetter', handle: 'wetter', prefix: 'we', towers: 9, questions: 24, regions: 2, stories: 1, labs: 0 }).doc, ['Wind', 'Wolken']) },
  { libraryId: idNo(3), areaId: idNo(0xb000), name: 'Fremder Bereich', open: true, won: 0, doc: madeUpWorld({ seed: 6, name: 'Fremd', handle: 'fremd', prefix: 'fr', towers: 6, questions: 12, regions: 1, stories: 0, labs: 0 }).doc }
];
for (const w of worlds) w.writes = true;
const work = await mkdtemp(join(tmpdir(), 'app-worlds-cut-page-'));
await writeFile(join(work, 'worlds.js'), `window.__worlds = ${JSON.stringify(worlds)};`);
const page = await buildPage(work, 'cut', join(HERE, 'worldsCut.tsx'), {
  lang: LANG, body: 'margin:0}.wk-app{display:block!important}.wk-main{margin-inline:auto!important',
  alias: [[/(^|\/)near$/, join(HERE, 'stubNear.ts')]],
  setup: (b) => {
    b.onResolve({ filter: /^\.\.\/\.\.\/worlds$/ }, () => ({ path: join(HERE, 'stubWorldsOpen.ts') }));
    b.onResolve({ filter: /library\/libraryOpen$/ }, (a) => (/cogita[\\/]pageBase\.ts$/.test(a.importer) ? { path: join(HERE, 'stubPageLibrary.ts') } : undefined));
    b.onResolve({ filter: /^\.\/run$/ }, (a) => (/worlds[\\/]cut[\\/]/.test(a.importer) ? { path: join(HERE, 'stubCutRun.ts') } : undefined));
    /* The switch of the app stays as it is; this page shows the card anyway. */
    b.onLoad({ filter: /worlds[\\/]cut[\\/]CutSetting\.tsx$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace(/CUT_ON: boolean = \w+/, 'CUT_ON: boolean = true'), loader: 'tsx' }));
  },
  pre: `try{localStorage.clear();sessionStorage.clear()}catch(e){}document.write('<script src="worlds.js"></' + 'script>');`
});
const b = await launch({ page, width: 390, height: 844, touch: true });
let across = 390;
const has = (sel) => `document.querySelector(${JSON.stringify(sel)}) !== null`;
const text = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
const come = async (there, what) => { if (!await b.until(there, 60000)) { if (SHOTS !== null) await b.shot(join(SHOTS, 'failed.png')); assert.fail(`${what} did not come: ${await b.eval(`document.getElementById('err')?.textContent ?? document.getElementById('root').innerText.slice(0, 900)`)} — ${b.problems.join(' | ')}`); } };
const go = async (query, there) => { await b.send('Page.navigate', { url: 'about:blank' }); await b.open(`${query}&lang=${LANG}`, 300); await come(`${has('#err')} || ${there}`, query); assert.equal(await b.eval(has('#err')), false, await text('#err')); };
/* While a button shows its tick a tap does nothing (`ui/WorkButton.tsx` quiet): on a fast machine the next tap came too early. */
const press = async (sel, there) => { await b.until(`!['waiting', 'running', 'done'].includes(document.querySelector(${JSON.stringify(sel)})?.dataset.work)`, 10000); assert.equal(await b.eval(`document.querySelector(${JSON.stringify(sel)})?.disabled ?? 'none'`), false, `${sel} can be pressed`); await b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); if (there !== undefined) await come(there, `after ${sel}`); };
const type = (sel, value) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const fits = async (where) => {
  assert.equal(await b.eval(`[...document.querySelectorAll('#root *')].filter((e) => e.getBoundingClientRect().right > ${across} + 1 && e.getBoundingClientRect().width > 0).slice(0, 6).map((e) => e.tagName + '.' + e.className).join(' | ')`), '', `${where}: nothing is wider than the screen`);
  if (across < 500) assert.equal(await b.eval(`[...document.querySelectorAll('.cw button, .cw summary, .cw input:not([type=checkbox]), .cw select, .cw label.cw-tick, .cw a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).slice(0, 6).map((e) => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().height) + ' ' + e.innerText.slice(0, 20)).join(' | ')`), '', `${where}: high enough for a finger`);
  assert.equal(await b.eval(`[...document.querySelectorAll('.cw *')].filter((e) => e.childNodes.length > 0 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '') && parseFloat(getComputedStyle(e).fontSize) < 12).length`), 0, `${where}: no text below 12 px`);
  assert.equal(await b.eval(`/worldCut\\.|undefined|\\{(name|count|world|all)\\}/.test(document.getElementById('root').innerText)`), false, `${where}: every word is there`);
};
const shot = async (name, sel) => {
  if (SHOTS === null) return;
  if (sel !== undefined) { await b.eval(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({ block: 'start' })`); await b.sleep(200); } else await b.eval('window.scrollTo(0, 0)');
  await b.shot(join(SHOTS, `worlds-cut-${name}.png`));
};
const REGION = `[...document.querySelectorAll('[data-cut-tick^="h:"]')]`;

try {
  /* -- 1. Set up -- */
  await go('page=setting', has('[data-settings-cut]'));
  await fits('Set up');
  assert.ok((await b.eval(`document.querySelector('[data-settings-cut-open]').getAttribute('href')`)).endsWith('/ustawienia/podzial'));
  await shot('setup-phone-light', '[data-settings-cut]');
  await go('page=setting&who=reader', has('.cg-setup'));
  assert.equal(await b.eval(has('[data-settings-cut]')), false);
  await go('page=cut&who=reader', has('.cw'));
  assert.equal(await b.eval(has('[data-cut-choose]')), false);
  ok('"Set up": one card beside the groups, for whoever writes; a reader finds neither the card nor a button on the page');

  /* -- 2. Dividing -- */
  for (const [screen, w, h, touch, dark] of [['phone', 390, 844, true, false], ['phone', 390, 844, true, true], ['desktop', 1280, 860, false, false]]) {
    await b.size(w, h, touch); across = w;
    const name = `${screen}-${dark ? 'dark' : 'light'}`;
    await go(`page=cut${dark ? '&dark=1' : ''}`, has('[data-cut-choose]'));
    assert.equal(await b.eval(`document.querySelector('[data-cut-look]').disabled`), true, 'nothing chosen: nothing to look at');
    await b.eval(`${REGION}[1].click()`);
    await type('[data-cut-name]', 'Am Meer');
    await b.sleep(200);
    const chosen = Number(await b.eval(`document.querySelector('[data-cut-count]').dataset.cutCount`));
    assert.ok(chosen > 2 && chosen < 24, `${chosen} towers chosen`);
    assert.equal(await b.eval(`document.querySelector('[data-cut-handle]').value`), 'am-meer');
    await fits(`choosing, ${name}`);
    await shot(`choose-${name}`);
    await press('[data-cut-look]', has('[data-cut-preview] .cw-lines'));
    assert.equal(await b.eval(`document.querySelectorAll('[data-cut-world]').length`), 2);
    for (const line of ['needs', 'torn', 'common']) assert.ok(await b.eval(has(`[data-cut-line="${line}"]`)), `the line ${line}`);
    assert.equal(await b.eval(has('[data-cut-go]')), false, 'no last button before the trial');
    for (const line of ['lessons', 'seats', 'pages', 'agents']) assert.ok(await b.eval(has(`[data-cut-limits] [data-cut-line="limit-${line}"]`)), `what does not follow is said before the button: ${line}`);
    await b.eval(`document.querySelectorAll('[data-cut-line="needs"] summary, [data-cut-line="common"] summary').forEach((e) => e.click())`);
    await fits(`what would happen, ${name}`);
    await shot(`preview-${name}`, '[data-cut-preview]');
    await shot(`lines-${name}`, '[data-cut-line="needs"]');
    await press('[data-cut-trial-do]', has('[data-cut-trial]'));
    assert.equal(await b.eval(`document.querySelector('[data-cut-trial]').dataset.cutTrial`), 'same', await text('[data-cut-try]'));
    await come(has('[data-cut-go]'), 'the last button');
    await fits(`the last button, ${name}`);
    await shot(`do-${name}`, '[data-cut-try]');
    /* Another choice: everything after it is gone. */
    if (screen === 'phone' && !dark) {
      await b.eval(`${REGION}[0].click()`); await b.sleep(200);
      assert.equal(await b.eval(`${has('[data-cut-preview]')} || ${has('[data-cut-go]')}`), false, 'another choice: look and try again');
      await b.eval(`${REGION}[0].click()`); await b.sleep(200);
      await press('[data-cut-look]', has('[data-cut-trial-do]')); await press('[data-cut-trial-do]', has('[data-cut-go]'));
    }
    await b.eval('window.__hold = true');
    await press('[data-cut-go]', `${has('[data-cut-run="running"]')} && document.querySelector('[aria-current=step]')?.dataset.cutStep === 'seal'`);
    assert.equal(await b.eval(`${has('[data-cut-choose]')} || ${has('[data-cut-waiting]')}`), false, 'while it runs there is nothing else to press');
    await fits(`running, ${name}`);
    await shot(`running-${name}`);
    await b.eval('window.__hold = false');
    await come(has('[data-cut-done]'), 'the end');
    assert.equal(await b.eval(`document.querySelectorAll('[data-cut-world-link]').length`), 2);
    await fits(`done, ${name}`);
    await shot(`done-${name}`);
  }
  ok('dividing: choose, look, try, do — the last button only after the trial; the steps with their numbers; both worlds as links (phone light and dark, desktop)');

  /* -- 3. It stops -- */
  await b.size(390, 844, true); across = 390;
  const until = async (query) => {
    await go(query, has('[data-cut-choose]'));
    await b.eval(`${REGION}[1].click()`); await type('[data-cut-name]', 'Am Meer'); await b.sleep(200);
    await press('[data-cut-look]', has('[data-cut-trial-do]')); await press('[data-cut-trial-do]', has('[data-cut-go]')); await press('[data-cut-go]', has('[data-cut-failed]'));
  };
  await until('page=cut&stop=1');
  assert.ok(await b.eval(`${has('[data-cut-waiting="planned"]')} && ${has('[data-cut-go-on]')} && ${has('[data-cut-give-up]')}`));
  await fits('stopped'); await shot('stopped-phone-light');
  await press('[data-cut-go-on]', has('[data-cut-done]'));
  await until('page=cut&stop=1');
  await press('[data-cut-give-up]', has('[data-cut-choose]'));
  ok('it stops on the way: what happened, "go on" to the end, or everything as it was');

  /* -- 4. Putting together -- */
  await go('page=cut', has('[data-cut-choose]'));
  await press('.cw .wk-seg-opt:last-of-type', has('[data-join-choose]'));
  assert.deepEqual(await b.eval(`[...document.querySelectorAll('[data-join-pick] option')].map((o) => o.value)`), [idNo(2)], 'only worlds of the same area');
  await press('[data-cut-look]', has('[data-join-sum]'));
  assert.ok(await b.eval(has('[data-cut-limits]')), 'what does not follow is said here, too');
  await press('[data-cut-trial-do]', has('[data-cut-trial]'));
  assert.equal(await b.eval(`document.querySelector('[data-cut-trial]').dataset.cutTrial`), 'same', await text('[data-cut-try]'));
  await fits('putting together'); await shot('join-phone-light'); await shot('join-do-phone-light', '[data-cut-do]');
  await press('[data-cut-go]', has('[data-cut-done="join"]'));
  ok('putting together: the worlds of the same area, what would happen, the trial, done');

  /* -- 5. A part of a page -- */
  const led = async (query) => {
    await go(`page=led${query}`, `document.querySelector('[data-led]')?.dataset.led`);
    for (const i of [1, 2, 0]) { await press(`[data-led-to="${i}"]`, `document.querySelector('[data-led-want="${i}"]')?.dataset.led`); await b.sleep(250); }
    const all = await b.eval('({ seen: window.__seen, opened: window.__opened, there: window.__there })');
    return { ...all, last: (i) => all.seen.filter((x) => x.startsWith(`${i}:`)).at(-1).slice(2) };
  };
  const never = await led('');
  assert.deepEqual(never.opened, [idNo(1)], 'a base that was never cut is opened once');
  assert.ok(!never.seen.slice(never.seen.findIndex((x) => !x.endsWith('opening'))).some((x) => x.endsWith('opening')), `and never closes again: ${never.seen.join(' ')}`);
  const cut = await led('&cut=1');
  assert.deepEqual([cut.last(0), cut.last(1), cut.last(2)], [idNo(1), cut.there, idNo(1)], 'what moved is shown in the world of today, what stayed in its own');
  const shut = await led('&cut=1&shut=1');
  assert.deepEqual([shut.last(0), shut.last(1)], [idNo(1), idNo(1)], 'who may not read the new world: the old one, without the thing');
  ok('a part of a page: a base that was never cut opens once and stays; what moved is shown where it is now; into a closed world nothing leads');
  assert.deepEqual(b.problems, []);
  console.log(`${passed} passed (${LANG})`);
} finally { await b.close(); await rm(work, { recursive: true, force: true }); }
