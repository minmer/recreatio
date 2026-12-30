/**
 * 0170 — "NO NEW CONVERSATION WITH THIS PERSON" AND REPORTING A PERSON, in the browser (`src/app/chat/contactRules.ts`,
 * `ContactRuleParts.tsx`, `account/RulesPage.tsx`, `reports/`). The service side: `backend/Api.Tests/ContactRuleChecks.cs`.
 *
 *   1. the label: sealed for me, opens with my key only, always fits the 1024 bytes the service takes; which rule is about whom; what was
 *      made in one step is one line of the list;
 *   2. the refusals: the neutral sentence and the plain one in three languages, and an older answer stays as it was;
 *   3. reporting: "a child may be in danger" first, and only where the service takes it; about a person only closing, in other words;
 *   4. the bell: such a report before everything else, whatever order somebody chose;
 *   5. in a real browser (headless, the service answered here): the menu, the window before the rule is made, the delete window with the
 *      choice NOT ticked and one request for both, the window of a person, the list; nothing of it with a service from before 0170, for my
 *      own person, in front of a class; nothing wider than a phone.
 *
 *   node scripts/app-contact-rules-check.mjs        (RULE_SHOTS=<dir> keeps pictures; NO_BROWSER=1 leaves out 5)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = process.cwd().replace(/\\/g, '/');
const workspace = await mkdtemp(join(tmpdir(), 'app-rules-'));
let failed = 0, passed = 0;
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const words = Object.fromEntries(await Promise.all(['en', 'de', 'pl'].map(async (l) => [l, {
  rules: JSON.parse(await readFile(`src/locales/${l}/contactRules.json`, 'utf8')), session: JSON.parse(await readFile(`src/locales/${l}/core.json`, 'utf8')).session,
  chat: JSON.parse(await readFile(`src/locales/${l}/chat.json`, 'utf8'))
}])));

try {
  globalThis.BroadcastChannel = undefined;
  await writeFile(join(workspace, 'e.ts'), `
export { sealLabel, openLabel, rulesOn, linesOf, labelOf, isMyRule, isRefusal, loadRules, makeRule, liftRules } from '${FE}/src/app/chat/contactRules';
export { call, knowWho } from '${FE}/src/app/core/session';
export { setAppLang } from '${FE}/src/app/core/i18n';
export { reasonsFor, actionsFor, stateWord, actionWord } from '${FE}/src/app/reports/reports';
export { Letter } from '${FE}/src/app/reports/Sprawy';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
export { isReportKind } from '${FE}/src/app/reports/reportPath';
export { alertItems, DEFAULT_ALERTS, moveAlert, toggleAlert } from '${FE}/src/app/workspace/alerts';
`);
  const keys = `${FE}/scripts/harness/stubRuleKeys.ts`;
  const alias = { name: 'keys', setup(b) { b.onResolve({ filter: /\/ringOf$/ }, () => ({ path: keys })); } };
  await build({ entryPoints: { e: join(workspace, 'e.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty', '.svg': 'text' }, jsx: 'automatic',
    nodePaths: [`${FE}/node_modules`], define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, plugins: [alias],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
  const M = await import(pathToFileURL(join(workspace, 'e.js')).href);

  const ME = '0a1b2c3d-0000-4000-8000-0000000000f1', BEN = '0a1b2c3d-0000-4000-8000-00000000000b', SEAT = '0a1b2c3d-0000-4000-8000-00000000000c', CHAT = '0a1b2c3d-0000-4000-8000-0000000000c1';
  const key = new Uint8Array(32).fill(7);
  const bytes = (sealed) => Buffer.from(sealed, 'base64url').length;

  /* == 1 ================================================================================================================================ */
  {
    const label = { name: 'Ben', refs: [`person:${BEN}`] };
    const sealed = await M.sealLabel(key, ME, label);
    check('1: the label opens with my key', await M.openLabel(key, ME, sealed), label);
    check('1: and with no other key, for no other account', [await M.openLabel(new Uint8Array(32).fill(8), ME, sealed), await M.openLabel(key, BEN, sealed)], [null, null]);
    check('1: no name can be read in it', Buffer.from(sealed, 'base64url').includes('Ben'), false);
    const long = await M.sealLabel(key, ME, { name: '𓀀'.repeat(400), refs: Array.from({ length: 30 }, () => `person:${BEN}`) });
    check('1: the longest name still fits the service, and is cut between signs', [bytes(long) <= 1024, [...(await M.openLabel(key, ME, long)).name].length], [true, 80]);
    const rule = (id, name, refs, at) => ({ id, createdAt: at, label: name === null ? null : { name, refs } });
    const rules = [rule('1', 'Ben', [`person:${BEN}`, `seat:${SEAT}`], '2026-12-01'), rule('2', 'Ben', [`seat:${SEAT}`, `person:${BEN}`], '2026-12-01'), rule('3', null, [], '2026-12-03'), rule('4', 'Eva', [`person:${ME}`], '2026-12-02')];
    check('1: which rule is about this person', [M.rulesOn(rules, [`seat:${SEAT}`]).map((r) => r.id), M.rulesOn(rules, [`chat:${CHAT}`]).length], [['1', '2'], 0]);
    check('1: one step is one line, newest first; one without a name can be lifted too', M.linesOf(rules).map((l) => [l.name, l.ids]), [[null, ['3']], ['Eva', ['4']], ['Ben', ['1', '2']]]);
  }

  /* == 2, and what is sent =============================================================================================================== */
  const sent = [];
  const answers = new Map();
  const network = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api(?=\/)/, '');
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    sent.push([init.method ?? 'GET', path, body]);
    const [status, said] = answers.get(`${init.method ?? 'GET'} ${path}`) ?? [404, null];
    const value = typeof said === 'function' ? said(body) : said;
    const [code, out] = Array.isArray(value) ? value : [status, value];
    return new Response(out === null ? '' : JSON.stringify(out), { status: code, headers: { 'Content-Type': 'application/json' } });
  };
  const refusal = async (body) => { answers.set('POST /x', [409, body]); try { await M.call('/x', { method: 'POST', body: '{}' }); return null; } catch (e) { return e; } };
  for (const lang of ['en', 'de', 'pl']) {
    globalThis.__recreatioI18n.dicts[lang] ??= {};
    await useLocale(lang);
    const other = await refusal({ error: 'Wiadomości nie udało się dostarczyć.', code: 'undelivered' });
    const mine = await refusal({ error: 'x', code: 'contact-rule' });
    check(`2: ${lang}: the other one reads only that it did not arrive, I read why`, [other.message, mine.message], [words[lang].session.undelivered, words[lang].session.contactRule]);
    check(`2: ${lang}: a refusal is known by its code, mine also as mine`, [M.isRefusal(other), M.isMyRule(other), M.isRefusal(mine), M.isMyRule(mine)], [true, false, true, true]);
    check(`2: ${lang}: the sentence about my rule names the list as it is called`, words[lang].session.contactRule.includes(words[lang].rules.title), true);
  }
  await useLocale('en');
  const plain = await refusal({ error: 'Coś innego.' });
  check('2: every other answer stays as it was', [plain.message, M.isRefusal(plain)], ['Coś innego.', false]);

  M.knowWho({ accountId: ME, loginId: 'anna' });
  answers.set('GET /workspace/contact-rules', [200, { ready: false, rules: [] }]);
  check('2: before 0170 nothing is ready', (await M.loadRules()).ready, false);
  answers.set('GET /workspace/contact-rules', [200, { ready: true, rules: [] }]);
  answers.set('POST /workspace/contact-rules', [200, { ruled: true, removed: true, hiddenAt: null }]);
  const target = { name: 'Ben', refs: [{ kind: 'person', id: BEN }, { kind: 'seat', id: SEAT }, { kind: 'contact', id: SEAT }] };
  const posts = () => sent.filter(([m]) => m === 'POST').map(([, , b]) => { const { labelSealed, ...rest } = b; return { ...rest, sealed: typeof labelSealed === 'string' && !labelSealed.includes('Ben') }; });
  sent.length = 0; await M.makeRule({ ...target, chatId: CHAT }, 'mine');
  check('2: deleting and the rule are ONE request', posts(), [{ chatId: CHAT, remove: 'mine', sealed: true }]);
  sent.length = 0; await M.makeRule(target);
  check('2: from the window of a person: every entry the service knows, never one of my address book', posts(), [{ roleId: BEN, sealed: true }, { seatId: SEAT, sealed: true }]);
  answers.set('POST /workspace/contact-rules', [200, (b) => (b.roleId !== undefined ? [409, { error: 'Za tą rolą nie stoi teraz nikt.' }] : { ruled: true, removed: false, hiddenAt: null })]);
  check('2: an entry nobody stands behind does not stop the others', await M.makeRule(target).then(() => 'made', (e) => e.message), 'made');
  check('2: when none can be made, it is said', await M.makeRule({ ...target, refs: target.refs.slice(0, 1) }).then(() => 'made', (e) => e.message), 'Za tą rolą nie stoi teraz nikt.');
  check('2: a name met twice under different entries is two lines, each lifted alone', M.linesOf([{ id: 'a', createdAt: '2026-12-02', label: { name: 'Ben', refs: [`seat:${SEAT}`] } }, { id: 'b', createdAt: '2026-12-01', label: { name: 'Ben', refs: [`person:${BEN}`] } }]).map((l) => l.ids), [['a'], ['b']]);
  answers.set('DELETE /workspace/contact-rules/1', [200, { lifted: true }]);
  answers.set('DELETE /workspace/contact-rules/2', [404, { error: 'Tego ustawienia już nie ma.' }]);
  check('2: lifted in another tab meanwhile is no failure', await M.liftRules(['1', '2']).then(() => 'lifted', (e) => e.message), 'lifted');

  /* == 3 ================================================================================================================================ */
  check('3: "a child may be in danger" stands first, for everything', [M.reasonsFor('message', true), M.reasonsFor('person', true)].map((r) => r.map((x) => x.value)), Array(2).fill(['danger', 'data', 'illegal', 'other']));
  check('3: an older service is not offered it', M.reasonsFor('page', false).map((x) => x.value), ['data', 'illegal', 'other']);
  check('3: a person has other examples than a text', M.reasonsFor('person', true)[2].says === M.reasonsFor('page', true)[2].says, false);
  const row = (itemKind, state) => ({ itemKind, state, deleteFrom: null });
  check('3: about a person there is only closing', [M.actionsFor(row('person', 'received')), M.actionsFor(row('seat', 'received')), M.actionsFor(row('person', 'rejected')), M.actionsFor(row('page', 'received'))], [['reject'], ['reject'], [], ['block', 'reject']]);
  check('3: and it is called so', [M.actionWord('person', 'reject'), M.stateWord('person', 'rejected'), M.actionWord('page', 'reject'), M.stateWord('page', 'rejected')], ['Close the report', 'closed', 'Reject report', 'Rejected — the content stays']);
  check('3: both kinds have an address', [M.isReportKind('person'), M.isReportKind('seat'), M.isReportKind('household')], [true, true, false]);

  {
    const letter = { title: 'Ben', reason: 'danger', text: 'x', quote: null, contact: null, sentAt: '2026-12-30T10:00:00Z' };
    const said = (one, human) => /data-report-who[^>]*><strong>([^<]*)/.exec(M.renderToStaticMarkup(M.createElement(M.Letter, { letter: one, objection: null, human })))?.[1] ?? null;
    check('3: the opened letter names the person, or says that no name was given', [said(letter, true), said({ ...letter, title: null }, true), said(letter, false)], ['It is about: Ben', 'A name was not given.', null]);
  }

  /* == 4 ================================================================================================================================ */
  {
    const digest = (reports) => ({ chats: { unread: 2, waiting: 0, items: [], list: [] }, registrations: { count: 0, forms: [] }, links: 3, duties: { count: reports.count, controllers: { asks: [], offers: [], decided: [], nobody: [], missing: [], pages: [] }, reports, takedowns: [], listings: [] } });
    const keysOf = (d, s = M.DEFAULT_ALERTS) => M.alertItems(d, [], s, null).map((a) => [a.key, a.count]);
    const last = { ...M.DEFAULT_ALERTS, order: [...M.DEFAULT_ALERTS.order.filter((k) => k !== 'duties'), 'duties'] };
    const items = keysOf(digest({ count: 3, danger: 1, isOperator: true }), last);
    check('4: the report about a child in danger is first, also when "to decide" stands last', [items[0], items.at(-1)], [['drd', 1], ['dr', 2]]);
    check('4: an older service: as before', keysOf(digest({ count: 3, isOperator: true })).filter(([k]) => k.startsWith('dr')), [['dr', 3]]);
  }

  /* == 5 ================================================================================================================================ */
  if (process.env.NO_BROWSER === '1') console.log('SKIP 5: without a browser');
  else if (findBrowser() === null) check('5: a browser is there (NO_BROWSER=1 leaves this part out)', false, true);
  else {
    const pre = `(function(){
      var q = new URLSearchParams(location.search); window.__persons = Number(q.get('persons') || 1); window.__sent = []; var rules = q.get('label') ? [{ id: 'r1', labelSealed: q.get('label'), createdAt: '2026-12-30T10:00:00+00:00' }] : [];
      window.fetch = function (url, init) {
        init = init || {}; var method = init.method || 'GET', path = String(url).replace(/^https?:\\/\\/[^/]+/, '').replace(/^\\/api(?=\\/)/, ''), body = init.body ? JSON.parse(init.body) : null;
        window.__sent.push([method, path, body]);
        var say = function (status, value) { return Promise.resolve(new Response(value === null ? '' : JSON.stringify(value), { status: status, headers: { 'Content-Type': 'application/json' } })); };
        if (path === '/workspace/contact-rules' && method === 'GET') return q.get('old') === '1' ? say(404, null) : say(200, { ready: q.get('ready') !== '0', rules: rules });
        if (path === '/workspace/contact-rules') { if (q.get('no') === '1') return say(409, { error: 'Tę rolę ma kilka osób.' }); rules = [{ id: 'r1', labelSealed: body.labelSealed, createdAt: '2026-12-30T10:00:00+00:00' }]; return say(200, { ruled: true, removed: !!body.remove, hiddenAt: null }); }
        if (path.indexOf('/workspace/contact-rules/') === 0) { rules = []; return say(200, { lifted: true }); }
        if (/\\/removal$/.test(path)) return say(200, { mode: 'mine' });
        if (method === 'DELETE') return say(200, { removed: true, mode: 'mine', hiddenAt: null, messages: 0, files: 0 });
        if (path === '/report/operator') return say(200, { roleId: 'x', wrapPublicKey: '', signPublicKey: '', persons: true });
        return say(404, null);
      };
    })()`;
    const page = await buildPage(workspace, 'rules', join(FE, 'scripts/harness/contactRules.tsx'), { alias: [[/\/ringOf$/, keys]], pre, lang: 'en', body: 'margin:0' });
    globalThis.fetch = network; /* the driver of the browser needs the real one */
    const b = await launch({ page, width: 390, height: 844, touch: true });
    const shots = process.env.RULE_SHOTS ?? null;
    const shot = async (name) => { if (shots !== null) await b.shot(join(shots, `rules-${name}.png`)); };
    try {
      const W = words.en.rules;
      const there = (s, ms) => b.until(`!!document.querySelector(${JSON.stringify(s)})`, ms);
      const has = (s) => b.eval(`!!document.querySelector(${JSON.stringify(s)})`);
      const tap = (s) => b.eval(`(document.querySelector(${JSON.stringify(s)}).click(), true)`);
      const body = () => b.eval('document.body.innerText');
      const fits = async (what) => check(`5: ${what}: nothing wider than a phone`, await b.eval('document.documentElement.scrollWidth <= innerWidth'), true);
      const posted = () => b.eval(`window.__sent.filter(function (x) { return x[0] !== 'GET'; }).map(function (x) { return [x[0], x[1], x[2] && Object.keys(x[2]).filter(function (k) { return k !== 'labelSealed'; }).map(function (k) { return k + '=' + x[2][k]; }).join('&')]; })`);
      const item = (label) => b.eval(`(function () { var e = [].slice.call(document.querySelectorAll('[role=menuitem]')).find(function (x) { return x.innerText.trim() === ${JSON.stringify(label)}; }); if (!e) return false; e.click(); return true; })()`);

      await b.open('at=menu'); await b.until(`document.querySelector('[aria-haspopup=menu]')`); await b.sleep(300);
      await tap('[aria-haspopup=menu]'); await there('[role=menuitem]');
      await shot('menu');
      check('5: the menu of the conversation offers both', await b.eval(`[].slice.call(document.querySelectorAll('[role=menuitem]')).map(function (x) { return x.innerText.trim(); })`), [W.action, W.report]);
      await item(W.action); await there('[data-rule-dialog]');
      check('5: before it is made it says what happens, that nobody is told, and where to lift it', [(await body()).includes(W.quiet), (await body()).includes(W.where)], [true, true]);
      check('5: several persons are not mentioned to somebody who has one', await has('[data-rule-several]'), false);
      await shot('dialog'); await fits('the window');
      await tap('[data-rule-make]'); await b.until(`document.querySelector('#stands').innerText === 'true'`);
      check('5: made with one request', await posted(), [['POST', '/workspace/contact-rules', `chatId=${CHAT}`]]);
      await tap('[aria-haspopup=menu]'); await there('[role=menuitem]');
      check('5: now the menu offers to lift it', await item(W.actionLift), true);
      await there('[data-ask-yes]'); await tap('[data-ask-yes]');
      check('5: lifted', await b.until(`document.querySelector('#stands').innerText === 'false'`), true);
      check('5: and it says the same always: that another entry may mean the same person', (await body()).includes(W.lifted), true);
      await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(W.report); await there('[data-report-form="person"]');
      check('5: the report about a person: danger first, and what the operator is not told', [await b.until(`(document.querySelector('[data-reason]') || {dataset:{}}).dataset.reason === 'danger'`), await has('[data-report-human]')], [true, true]);
      await shot('report'); await fits('the report');

      for (const lang of ['en', 'de', 'pl']) {
        const R = JSON.parse(await readFile(`src/locales/${lang}/reports.json`, 'utf8')).person;
        await b.open(`at=menu&seat=1&lang=${lang}`); await there('[aria-haspopup=menu]'); await b.sleep(300); await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(words[lang].rules.report); await there('[data-report-human]');
        check(`5: ${lang}: the report says who reads it, and what to do when it is about the operator`, [R.aboutOperator.length > 60, (await b.eval(`document.querySelector('[data-report-human]').innerText`)).includes(R.aboutOperator.replace(/<\/?children>/g, ''))], [true, true]);
        check(`5: ${lang}: and the page it names is a link to that page`, await b.eval(`document.querySelector('[data-report-human] a').getAttribute('href').replace('https://recreatio.pl', '')`), `/ochrona-dzieci/${lang === 'pl' ? '' : '#english'}`);
        await shot(`report-operator-${lang}`);
        await b.open(`at=menu&seat=1&lang=${lang}`); await there('[aria-haspopup=menu]'); await b.sleep(300); await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(words[lang].rules.action); await there('[data-rule-dialog]');
        check(`5: ${lang}: somebody with a personal link: it says that it holds for all who use it`, (await body()).includes(words[lang].rules.shared), true);
        await shot(`dialog-link-${lang}`); await fits(`the window about a link (${lang})`);
      }
      await b.open('at=menu'); await there('[aria-haspopup=menu]'); await b.sleep(300); await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(W.action); await there('[data-rule-dialog]');
      check('5: about an account it is not said', await has('[data-rule-shared]'), false);
      await b.open('at=remove&seat=1'); await there('[data-remove-never]'); await tap('[data-remove-never]');
      check('5: the delete window says it too, once it is ticked', (await body()).includes(W.shared), true);

      await b.open('at=menu&persons=2'); await there('[aria-haspopup=menu]'); await b.sleep(300); await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(W.action); await there('[data-rule-dialog]');
      check('5: with several persons it says that it holds for all', await has('[data-rule-several]'), true);
      await b.open('at=menu&no=1'); await there('[aria-haspopup=menu]'); await b.sleep(300); await tap('[aria-haspopup=menu]'); await there('[role=menuitem]'); await item(W.action); await there('[data-rule-make]'); await tap('[data-rule-make]');
      check('5: a refusal stands in the window, which stays open', [await there('[data-rule-dialog] .wk-error'), await b.eval(`document.querySelector('#stands').innerText`)], [true, 'false']);

      for (const old of ['old=1', 'ready=0']) {
        await b.open(`at=menu&${old}`); await b.sleep(400);
        check(`5: a service from before 0170 (${old}): the menu offers nothing`, await has('[role=menuitem]') || (await b.eval(`document.querySelector('[aria-haspopup=menu]') ? (document.querySelector('[aria-haspopup=menu]').click(), true) : false`) && await there('[role=menuitem]', 600)), false);
        await b.open(`at=remove&${old}`); await there('[data-remove-chat-confirm]'); await b.sleep(300);
        await b.until(`!document.querySelector('[data-remove-chat-confirm]').disabled`);
        const before = await b.eval(`!!document.querySelector('[data-remove-never]')`);
        check(`5: … (${old}): neither the delete window nor the window of a person`, [before, (await b.open(`at=person&${old}`), await b.sleep(500), await has('[data-person-actions]'))], [false, false]);
      }

      await b.open('at=remove'); await there('[data-remove-never]');
      check('5: deleting: the choice is there and NOT ticked', await b.eval(`document.querySelector('[data-remove-never]').checked`), false);
      await shot('delete');
      await tap('[data-remove-chat-confirm]'); await there('#closed');
      check('5: deleting without it stays as it was', await posted(), [['DELETE', `/workspace/chat/${CHAT}?expect=mine`, null]]);
      await b.open('at=remove'); await there('[data-remove-never]'); await tap('[data-remove-never]');
      check('5: ticked, it no longer says that the conversation would come back', [(await body()).includes(words.en.chat.room.removeHintMine), (await body()).includes(W.tickedHint)], [false, true]);
      await shot('delete-ticked'); await fits('the delete window');
      await tap('[data-remove-chat-confirm]'); await there('#closed');
      check('5: with it: one request for both, no other', await posted(), [['POST', '/workspace/contact-rules', `chatId=${CHAT}&remove=mine`]]);
      await b.open('at=removeGroup'); await there('[data-remove-chat-confirm]'); await b.sleep(400);
      check('5: a group has no such choice', await has('[data-remove-never]'), false);

      await b.open('at=person'); await there('[data-rule-ask]');
      check('5: the window of a person offers both', [await has('[data-rule-ask]'), await has('[data-person-report]')], [true, true]);
      await tap('[data-rule-ask]'); await there('[data-rule-make]'); await tap('[data-rule-make]');
      check('5: and then says that it stands, with the way to the list', [await there('[data-rule-stands] a[href$="account/bez-nowych-rozmow"]'), await posted()], [true, [['POST', '/workspace/contact-rules', `roleId=${BEN}`]]]);
      await shot('person');
      for (const at of ['personClass', 'own']) { await b.open(`at=${at}`); await b.sleep(600); check(`5: nothing ${at === 'own' ? 'at my own person' : 'in front of a class'}`, await has('[data-person-actions]'), false); }

      await b.open('at=list'); await b.until(`document.body.innerText.includes(${JSON.stringify(W.empty)})`);
      check('5: the list is empty at first', (await body()).includes(W.empty), true);
      const LONG = 'Ben Longname-Without-End-And-Without-A-Space-In-It-So-That-It-Has-To-Break';
      const label = await M.sealLabel(key, ME, { name: LONG, refs: [`person:${BEN}`] });
      for (const lang of ['en', 'de', 'pl']) {
        await b.open(`at=list&lang=${lang}&label=${label}`); await there('[data-rule]');
        check(`5: ${lang}: the name is opened again`, (await b.eval(`document.querySelector('[data-rule]').innerText`)).includes(LONG), true);
        await shot(`list-${lang}`);
        check(`5: ${lang}: the list says what it does and how it is lifted`, [words[lang].rules.pageLead, words[lang].rules.pageQuiet, words[lang].rules.pageHow].every((s) => s.length > 20) && (await body()).includes(words[lang].rules.pageLead), true);
        await fits(`the list (${lang})`);
      }
      check('5: no error in the browser', b.problems, []);
    } finally { await b.close(); }
  }
} finally {
  await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
}
console.log(failed === 0 ? `ok contact rules: ${passed} checks` : `${failed} failed, ${passed} passed`);
if (failed > 0) process.exitCode = 1;
