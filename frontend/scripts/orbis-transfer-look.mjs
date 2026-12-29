/**
 * TAKING AN EARLIER WORLD INTO ORBIS, THE WHOLE WAY IN THE REAL APP (documentation/orbis): the invented earlier world of
 * `app-orbis-transfer-check.mjs` is imported into a new knowledge base, Orbis is on, trial run, real step, the new world, one answer, the quiet
 * line in the earlier world, compare, take back. By clicks only. Needs the local service against LocalDB, already running (`orbis-drive.mjs`).
 *
 *   node scripts/orbis-transfer-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import { readFileSync } from 'node:fs';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 1366), lang = process.argv[3] ?? 'en';
/* With a map of its own, so that a tower also has its place there. */
const doc = JSON.stringify({ ...JSON.parse(readFileSync(new URL('./fixtures/orbis-earlier-world.json', import.meta.url), 'utf8')), views: [{ ref: '@vw/map', name: 'The valley', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@vw/k/topic' } }], landscape: { style: 'world' } }] });
let failed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : `: ${more}`}`); if (!ok) failed += 1; };
const text = () => D.evaluate('document.body.innerText');
const shot = (name) => D.shot(`${width}-${lang}-${name}`);
const there = (selector, ms) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms);
const has = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const hash = () => D.evaluate('location.hash');
const wide = () => D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1');

await D.start({ width, height: width < 700 ? 844 : 860, lang, orbis: true });
try {
  await D.signIn(await D.registerOnce('transfer'));

  /* A new knowledge base with the earlier world in it. */
  await D.open('#/workspace/knowledge');
  await D.click('.cg-overview .wk-btn');
  await D.type('.wk-form input', `Water in the valley ${width}`);
  await D.click('.wk-form button[type="submit"]');
  await D.waitFor('/knowledge\\/[0-9a-f-]{36}/.test(location.hash)');
  const base = /knowledge\/([0-9a-f-]{36})/.exec(await hash())[1];
  await D.settle();
  await D.open(`#/workspace/knowledge/${base}/json`);
  await there('[data-import-paste] summary');
  await D.click('[data-import-paste] summary');
  await D.type('[data-import-paste] textarea', doc);
  await D.click('[data-import-read]');
  await there('[data-import-take]');
  await D.settle();
  await D.waitFor('document.querySelector("[data-import-go]") && !document.querySelector("[data-import-go]").disabled');
  await D.click('[data-import-go]');
  await there('[data-import-taken]', 120000);
  await D.settle(1500);
  const beforeList = await D.evaluate('document.querySelector("[data-also-in-orbis], [data-in-orbis]") === null');
  check('the earlier world is there, and says nothing of Orbis', beforeList);
  D.errors({ clear: true });

  /* The trial run. */
  await D.open(`#/workspace/cogita/orbis/transfer/${base}`);
  await there('[data-tr="trial"]');
  await D.settle();
  await shot('1-trial');
  check('trial: refused as it is, no button', !(await has('[data-tr-go]')) && await wide());
  await D.click('[data-tr-complete]');
  await there('[data-tr-go]');
  await shot('2-complete');
  await D.click('[data-tr-go]');
  await there('[data-tr="done"]', 60000);
  await shot('3-done');
  check('the real step', true, (await text()).split('\n').find((l) => l.includes('Orbis now')) ?? '');

  /* The new world, and one answer. */
  await D.click('[data-tr-open]');
  await D.settle(1500);
  const world = /orbis\/([0-9a-f-]{36})/.exec(await hash())?.[1] ?? '';
  check('the new world opens', world !== '' && !/orbis[A-Z]\w+\.\w+/.test(await text()) && await has('[data-orbis] canvas, canvas, svg[role]') && !D.errors().some((e) => e.kind === 'exception'), await hash());
  await shot('4-world');

  /* The earlier world: the general line, then the tower's own. */
  await D.open(`#/workspace/knowledge/${base}/wpisy`);
  await there('[data-also-in-orbis]');
  await shot('5-also');
  check('the earlier world names the new one', await wide());
  await D.click({ text: 'Rain', selector: 'a, button, td, li, strong, span' });
  await D.settle();
  await shot('6-entry');
  check('… and its tower the new tower', await has('[data-in-orbis="tower"]'), await hash());
  const id = /wpisy\/([0-9a-f-]{36})/.exec(await hash())?.[1] ?? '';
  await D.open(`#/workspace/learn/${base}/swiat/wieza/${id}`);
  /* The box over a tower is its name and its ways (the owner, 2026-12-25); everything else stands on its page, behind the three dots. */
  await there('[data-rg-action="more"]', 60000);
  /* The map flies to the tower first; its box stands still only then. */
  await new Promise((r) => { setTimeout(r, 4000); });
  await shot('7-box');
  await D.click('[data-rg-action="more"]');
  await D.waitFor('document.querySelector("[data-rg-lead]")');
  await D.settle(1500);
  await shot('7-map');
  check('the panel of the tower on the map has the line', await D.evaluate('(() => { const all = [...document.querySelectorAll("[data-in-orbis=tower]")]; const e = all.find((x) => x.closest(".cg-world-screen, .rg-map") !== null); e?.scrollIntoView({ block: "center" }); return e !== undefined; })()'));
  await D.settle();
  await shot('8-map-line');
  await D.evaluate('[...document.querySelectorAll("[data-in-orbis-go]")].find((x) => x.closest(".cg-world-screen, .rg-map") !== null)?.click(); 0');
  await D.settle(1500);
  await shot('9-new-tower');
  check('the line leads straight to the tower', (await hash()).includes(`/orbis/${world}/tower/`), await hash());

  await D.waitFor('document.querySelector("[data-orl-main], [data-orl-practice]")');
  await D.click('[data-orl-main]');
  await D.settle();
  for (let i = 0; i < 12 && !(await has('[data-orl-question]')); i += 1) {
    const next = await D.evaluate('["[data-orl-next]", "[data-orl-start]", "[data-orl-arena]", "[data-orl-main]"].find((s) => { const e = document.querySelector(s); return e !== null && !e.disabled; }) ?? ""');
    if (next === '') break;
    await D.click(next);
    await D.settle(500);
  }
  await shot('10-question');
  check('a question is asked', await has('[data-orl-question]'));
  const answered = await D.evaluate(`(() => { const q = document.querySelector('[data-orl-question]'); const o = q?.querySelector('.cg-option'); if (o) { o.click(); return 'option'; } const i = q?.querySelector('input, textarea'); if (i) { i.focus(); return 'field'; } return ''; })()`);
  if (answered === 'field') { await D.send('Input.insertText', { text: '1' }); await D.press('Enter'); }
  await D.settle(800);
  await D.evaluate('document.querySelector("[data-orl-question] button[type=submit]")?.click(); 0');
  await D.settle(1500);
  await shot('11-answered');
  check('it was answered', answered !== '', answered);

  /* Again, and back. */
  await D.open(`#/workspace/cogita/orbis/transfer/${base}`);
  await there('[data-tr-existing]');
  await D.click('[data-tr-compare]');
  await there('[data-tr-compared]');
  await shot('12-existing');
  await D.click('[data-tr-undo]');
  await D.waitFor('document.querySelector("dialog button, [role=dialog] button, [role=alertdialog] button")');
  await D.settle();
  await shot('13-undo');
  const asks = (await D.evaluate('(document.querySelector("dialog[open], [role=dialog], [role=alertdialog]")?.innerText ?? "")')).replace(/\n+/g, ' | ');
  check('before it goes it says what is lost: the one answer', /\b1 (\w+ )?(answer|Antwort|odpowied)/.test(asks) || /(eine|jedna) /i.test(asks), asks);
  await D.click({ text: lang === 'de' ? 'Wegnehmen' : lang === 'pl' ? 'Usuń' : 'Take it away' });
  await there('[data-tr="trial"]');
  await shot('14-undone');
  await D.open(`#/workspace/knowledge/${base}/wpisy/${id}`);
  await D.settle(2500);
  await shot('15-earlier');
  check('the earlier world is still there, and the line is gone', (await text()).includes('Rain') && !(await has('[data-in-orbis], [data-also-in-orbis]')));
} catch (e) { failed += 1; console.error('FAIL stopped:', e.message, await hash()); await shot('stopped'); console.log((await text()).slice(0, 1200)); } finally {
  for (const e of D.errors()) console.log('PROBLEM', e.at, e.kind, e.text);
  for (const u of new Set(D.blocked())) console.log('BLOCKED', u);
  await D.stop();
}
console.log(failed === 0 ? '\norbis-transfer-look: all well' : `\norbis-transfer-look: ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
