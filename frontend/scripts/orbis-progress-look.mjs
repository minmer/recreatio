/**
 * WHAT A LEARNER KNOWS COMES ALONG FROM AN EARLIER WORLD, IN THE REAL APP (documentation/orbis, DECISIONS D85 to D87): an invented world and
 * invented learners. The list of earlier worlds, the transfer, the first opening of the new world, the trial, taking along, taking back; then
 * somebody who learned there without an account, and another person of the same account, who signs in later in the same browser; then the person of a
 * personal link, first without an account, then with one. Needs the local service against LocalDB, already running
 * (`orbis-drive.mjs`).
 *
 *   node scripts/orbis-progress-look.mjs [width] [lang]        pictures in ORBIS_SCRATCH/shots
 */
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 1366), lang = process.argv[3] ?? 'de', height = width < 700 ? 844 : 860;
const run = `${width}-${lang}-${Date.now().toString(36)}`;
let failed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : `: ${more}`}`); if (!ok) failed += 1; };
const text = () => D.evaluate('document.body.innerText');
const shot = (name) => D.shot(`${width}-${lang}-${name}`);
const there = (selector, ms) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms);
const has = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const hash = () => D.evaluate('location.hash');
const wide = () => D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1');
const label = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ""`);
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);

const renew = async () => { await D.evaluate('location.reload(); 0').catch(() => 0); await rest(1500); await D.settle(1500); };

/* -- The invented world -------------------------------------------------------------------------------------------------- */
const W = {
  de: { world: 'Das Tal der Wasserräder', topic: 'Thema', area: 'Gebiet', ask: 'Wie viel ist', learner: 'Mira Feldspat', other: 'Jonte Kiesel',
    areas: [['Oben am Hang', 'Woher kommt das Wasser?'], ['Unten im Tal', 'Was macht das Wasser?']],
    towers: ['Regen', 'Wolken', 'Quellen', 'Moos', 'Bachlauf', 'Mühlrad', 'Schleuse', 'Fischteich', 'Brücke', 'Alte Furt'], groups: ['Namen', 'Mengen', 'Reihenfolge'] },
  pl: { world: 'Dolina młyńskich kół', topic: 'Temat', area: 'Obszar', ask: 'Ile to jest', learner: 'Lena Krzemień', other: 'Tymek Otoczak',
    areas: [['Wysoko na zboczu', 'Skąd bierze się woda?'], ['Nisko w dolinie', 'Co robi woda?']],
    towers: ['Deszcz', 'Chmury', 'Źródła', 'Mech', 'Strumień', 'Koło młyńskie', 'Śluza', 'Staw rybny', 'Most', 'Stary bród'], groups: ['Nazwy', 'Ilości', 'Kolejność'] },
  en: { world: 'Valley of the water wheels', topic: 'Topic', area: 'Area', ask: 'How much is', learner: 'Mira Feldspar', other: 'Jonte Pebble',
    areas: [['Up the slope', 'Where does the water come from?'], ['Down in the valley', 'What does the water do?']],
    towers: ['Rain', 'Clouds', 'Springs', 'Moss', 'Brook', 'Mill wheel', 'Lock', 'Fish pond', 'Bridge', 'Old ford'], groups: ['Names', 'Amounts', 'Order'] }
}[lang];
const needs = [[], [0], [0], [], [2], [4], [4, 5], [4], [6], [8]];
const doc = {
  format: 'recreatio.cogita.course', version: 3, name: W.world, description: '',
  kinds: [
    { ref: '@mw/k/topic', name: W.topic, label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'requires', label: 'Requires', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'area', label: W.area, type: 'ref', part: 'up' }, { key: 'text', label: 'Text', type: 'markup' }] },
    { ref: '@mw/k/area', name: W.area, label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }
  ],
  entities: [
    ...W.areas.map(([name], i) => ({ ref: `@mw/a/${i}`, kind: '@mw/k/area', data: { name } })),
    ...W.towers.flatMap((name, t) => [
      /* The last one has nothing to teach with: it stays behind when only complete towers are taken. */
      { ref: `@mw/t/${t}`, kind: '@mw/k/topic', data: { name, area: `@mw/a/${t < 5 ? 0 : 1}`, ...(needs[t].length === 0 ? {} : { requires: needs[t].map((n) => `@mw/t/${n}`) }), ...(t === 9 ? {} : { text: `${name}.` }) } },
      ...W.groups.flatMap((g, i) => [0, 1].map((q) => ({ ref: `@mw/q/${t}-${i}-${q}`, kind: 'question', data: { form: 'number', prompt: `${W.ask} ${t + 2} + ${i + q + 1}?`, answers: [String(t + 3 + i + q)], about: [`@mw/t/${t}`], group: `${name}: ${g}` } })))
    ])
  ],
  settings: { handle: `mill-valley-${width}-${lang}`, language: lang, mapHints: { regions: W.areas.map(([name, question], i) => ({ name, question, areas: [`@mw/a/${i}`] })) } },
  views: [{ ref: '@mw/map', name: W.world, mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@mw/k/topic' } }] }]
};
/** Per tower, the days ago of right answers to every question: conquered, conquered long ago and fallen, begun, nothing. */
const LIFE = [[90, 60, 25, 3], [40, 38], [70], [600], [12, 8], [30, 12, 1], [21, 20], [10], [], [50, 20, 4]];
const learnt = (arg) => inPage(`
  const base = arg.base, lib = (me === null ? null : (await (await M('cogita/worlds.ts')).openAside(me, base))?.lib) ?? await (await M('cogita/pageBase.ts')).openPageBase(base);
  const H = await M('cogita/holders.ts'), L = await M('cogita/learn.ts');
  const holder = arg.seat !== undefined ? await H.holderOfKeptSeat(arg.seat) : me === null ? H.localHolder() : H.holderOfMe(me, arg.person);
  const target = holder.kind === 'local' ? null : (await H.targetFor(lib, holder)).target;
  const learner = new L.Learner(base, holder, target);
  await learner.loadWhole();
  await learner.keepModelValues({ '~rules.measure': Date.UTC(2026, 11, 26, 8) });
  const cards = (await lib.cards('learn')).cards, names = arg.names;
  let count = 0;
  const all = [];
  for (const card of cards) {
    const t = names.findIndex((n) => (card.group ?? '').startsWith('group:' + n + ':'));
    if (t < 0) continue;
    for (const [i, days] of arg.life[t].entries()) if (!(days === 10 && !card.group.endsWith(arg.first))) all.push([card, days * 86400000 + i]);
  }
  all.sort((a, b) => b[1] - a[1]);
  for (const [card, ago] of all) { learner.record(card, 1, { via: 'review' }, Date.now() - ago); count += 1; }
  await learner.flush();
  await new Promise((r) => setTimeout(r, 800));
  return count;
`, { ...arg, names: W.towers, first: W.groups[0] });
const rows = () => D.evaluate('[...document.querySelectorAll("tr[data-orb-carry]")].map((r) => [...r.children].map((c) => c.innerText.replace(/\\s+/g, " ").trim()))');
const carry = async () => { await D.click('[data-orb-carry-line] .wk-btn'); await there('[data-orb-carry-take]'); await D.settle(400); await rest(500); };
const menuOf = async (item) => {
  await D.evaluate(`[...document.querySelectorAll('.wk-main button, main button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(W2('orbisMap').head.more)} || b.title === ${JSON.stringify(W2('orbisMap').head.more)})?.click(); 0`);
  await rest(400);
  return D.evaluate(`(() => { const e = [...document.querySelectorAll('[role=menuitem]')].find((x) => x.innerText.trim().startsWith(${JSON.stringify(item)})); e?.click(); return e !== undefined; })()`);
};
const words = (await import('node:fs')).readFileSync, W2 = (file) => JSON.parse(words(new URL(`../src/locales/${lang}/${file}.json`, import.meta.url), 'utf8'));
const carryWords = W2('orbisCarry'), listWords = W2('earlierWorlds');

await D.start({ width, height, lang, orbis: true });
let world = '', base = '';
try {
  const account = await D.registerOnce(`${run}`);
  await D.signIn(account);

  /* The earlier world, open to everybody; one learner with an account. */
  const made = async (name, content) => {
    const id = await inPage(`
      const a = (await (await M('areas/area.ts')).loadAreas()).areas.find((x) => x.personal !== true);
      const L = await M('library/library.ts'), id = await L.createLibrary(me.ring, a.areaId, arg, 'knowledge');
      await L.loadLibraries();
      return id;
    `, name);
    /* Made past the screens: the lists of this tab do not know it. */
    await renew();
    await D.open(`#/workspace/knowledge/${id}/json`);
    await there('[data-import-paste] summary');
    await D.click('[data-import-paste] summary');
    await D.type('[data-import-paste] textarea', JSON.stringify(content));
    await D.click('[data-import-read]');
    await there('[data-import-take]');
    await D.settle();
    await D.waitFor('document.querySelector("[data-import-go]") && !document.querySelector("[data-import-go]").disabled');
    await D.click('[data-import-go]');
    await there('[data-import-taken]', 120000);
    await D.settle(1500);
    return id;
  };
  const unused = await made(`${W.world} 0`, { ...doc, name: `${W.world} 0`, settings: { ...doc.settings, handle: `${doc.settings.handle}-0` } });
  base = await made(W.world, doc);
  await inPage(`
    const row = (await (await M('library/library.ts')).loadLibraries()).libraries.find((l) => l.libraryId.toLowerCase() === arg.toLowerCase());
    const area = await M('areas/area.ts'), ctl = await M('areas/controllers.ts');
    const list = (await area.loadAreas()).areas, a = list.find((x) => x.areaId === row.areaId);
    if (a.publicLevel !== 'none') return true;
    await ctl.createController(me.ring, { homeAreaId: row.areaId, signerRoleId: me.person.id, authorityConfirmed: true, fields: { name: 'Mill valley', address: 'Mill lane 4', email: 'mill@valley.example', phone: '000', dpoName: '', dpoContact: '', authority: 'kiod' } });
    await area.setPublicLevel(row.areaId, 'read', (await (await M('chat/chat.ts')).areaKeysFor(me.ring, row.areaId, [row.epoch])).get(row.epoch));
    return true;
  `, base);
  const count = await learnt({ base, life: LIFE });
  check('the learner answered in the earlier world', count > 60, String(count));

  /* The list, before. */
  await D.open('#/workspace');
  await D.open('#/workspace/learn');
  await there(`[data-earlier="${base}"]`);
  await D.settle(1500);
  await shot('01-list-before');
  check('the list says: not in Orbis yet', (await label(`[data-earlier="${base}"]`)).includes(listWords.notYet) && await wide());

  /* The transfer. */
  await D.open(`#/workspace/cogita/orbis/transfer/${base}`);
  await there('[data-tr="trial"]');
  await D.settle();
  if (!(await has('[data-tr-go]'))) { await D.click('[data-tr-complete]'); await there('[data-tr-go]'); }
  await D.evaluate('document.querySelector("[data-tr-progress]").scrollIntoView({ block: "center" }); 0');
  await shot('02-transfer-says');
  await D.click('[data-tr-go]');
  await there('[data-tr="done"]', 60000);
  await D.open('#/workspace/learn');
  await D.waitFor(`document.querySelector('[data-earlier="${base}"]')?.dataset.earlierState === 'taken'`);
  await D.settle(1000);
  await shot('03-list-after');
  await D.open(`#/workspace/cogita/orbis/transfer/${base}`);
  await there('[data-tr-existing]');
  world = await inPage(`const rows = (await M('library/library.ts')).orbisRows(); return (await (await M('orbis/transfer/memory.ts')).descendantsOf(me.ring, rows, arg))[0].library;`, base);

  /* The new world for the first time. */
  D.errors({ clear: true });
  await D.open(`#/workspace/cogita/orbis/${world}`);
  await there('[data-orb-carry-line]', 60000);
  await D.settle(1500);
  await shot('04-first-opening');
  await carry();
  const trial = await rows();
  console.log(trial.map((r) => `     ${r.join(' | ')}`).join('\n'));
  await shot('05-trial');
  check('the trial: before and after are the same in every row', trial.length >= 7 && trial.every((r) => r.at(-1) === r[1]) && await wide());
  await D.evaluate('document.querySelector("[data-orb-carry-stays]").scrollIntoView({ block: "center" }); 0');
  await rest(300);
  await shot('06-stays');
  check('what stays behind is named', (await label('[data-orb-carry-stays]')).includes(W.towers[9]));
  const tower = await D.evaluate('document.querySelectorAll("[data-orb-carry]")[1].dataset.orbCarry');
  await D.click('[data-orb-carry-take]');
  await D.waitFor('document.querySelector("[data-orb-carry-state=taken]")');
  await D.settle();
  await shot('07-taken');
  await D.press('Escape');
  await rest(3500);
  await shot('08-map-after');
  check('no more line', !(await has('[data-orb-carry-line]')));

  /* A tower that was kept. */
  await D.open(`#/workspace/cogita/orbis/${world}/tower/${tower}`);
  await D.settle(1500);
  await rest(2500);
  await shot('09-tower-kept');

  /* On another device of the same account it is there; and it can be taken back. */
  await D.stop();
  await D.start({ width, height, lang, orbis: true });
  await D.signIn(account);
  await D.open(`#/workspace/cogita/orbis/${world}`);
  await D.settle(2500);
  await rest(2500);
  check('a second device: nothing to decide any more', !(await has('[data-orb-carry-line]')));
  check('the way back is in the menu of the world', await menuOf(carryWords.menu));
  await there('[data-orb-carry-back]');
  await rest(400);
  await shot('10-taken-again');
  await D.click('[data-orb-carry-back]');
  await rest(700);
  await shot('11-take-back');
  await D.click('[data-ask-yes]');
  await D.settle(1500);
  await rest(2500);
  await shot('12-back');
  check('taken back: nothing is conquered here', !(await has('[data-orb-carry-state]')));
  await menuOf(carryWords.menu);
  await there('[data-orb-carry-take]');
  await D.click('[data-orb-carry-take]');
  await D.waitFor('document.querySelector("[data-orb-carry-state=taken]")');
  await D.settle(1500);
  check('… and taken along once more', true);

  /* A link into another group of the same people, not open to everybody: names of persons may lie only there. For the last part. */
  const link = await inPage(`
    const { areaId } = await (await M('areas/area.ts')).createArea(me.ring, me.person, 'Mill class');
    return (await (await M('links/linkAccess.ts')).createLink(me.ring, me.person, { label: 'Mill', areas: [{ areaId, capability: 'read' }], once: false, expiresDays: 30 })).token;
  `);

  /* Put aside for everybody: out of the way where nobody of this account learned, but the learner keeps theirs, and the entry in the menu. */
  await D.open('#/workspace/learn');
  await there(`[data-earlier="${base}"]`);
  await D.settle(1000);
  for (const id of [base, unused]) {
    await D.click(`[data-earlier="${id}"] [aria-haspopup]`);
    await rest(300);
    if (id === base) await shot('13-list-menu');
    await D.click({ text: listWords.putAside, selector: '[role=menuitem]' });
    await D.waitFor(`document.querySelector('[data-earlier="${id}"]')?.dataset.earlierState === 'aside'`);
    await D.settle(1000);
  }
  await there('[data-earlier-away]');
  await D.settle(1500);
  await shot('14-put-aside');
  const folded = (id) => D.evaluate(`document.querySelector('[data-earlier="${id}"]')?.closest('[data-earlier-away]') !== null`);
  check('put aside for everybody: away where nobody of this account learned, still in the list for the learner', await folded(unused) && !(await folded(base)));
  const menuHas = () => /* on a phone it lies in the drawer */ D.evaluate(`[...document.querySelectorAll('nav a, nav button')].some((a) => a.innerText.trim() === ${JSON.stringify(W2('app').view.learnEarlier)})`);
  await rest(5000);
  check('… and the learner keeps the entry in the menu', await menuHas());
  await D.open('#/workspace/knowledge');
  await there('[data-earlier-link]');
  await shot('15-lexicon');
  await D.click('[data-earlier-link] a');
  await there(`[data-earlier="${base}"]`);
  await D.settle(1000);
  await D.click(`[data-earlier="${base}"] [aria-haspopup]`);
  await rest(300);
  await D.click({ text: listWords.putBack, selector: '[role=menuitem]' });
  await D.waitFor(`document.querySelector('[data-earlier="${base}"]')?.dataset.earlierState === 'taken'`);
  check('… and back on the list', true);
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);

  /* Somebody without an account, in a browser of their own. */
  await D.stop();
  await D.start({ width, height, lang, orbis: true });
  await D.open('#/');
  await D.settle(500);
  const guest = await learnt({ base, life: LIFE.map((x, i) => (i % 2 === 0 ? x : [])) });
  check('without an account: answered', guest > 20, String(guest));
  const second = await D.registerOnce(`${run}-2`);
  await D.signIn(second);
  await rest(6000);
  check('an account without anything there: the menu does not name the earlier worlds', !(await menuHas()));
  /* Another person of this account learned there, too. */
  const person = await inPage(`return (await (await M('roles/roles.ts')).createRole(me.ring, me.person, { kind: 'person', name: arg })).id;`, W.other);
  await renew();
  const others = await learnt({ base, life: LIFE.map((x, i) => (i % 3 === 0 ? x : [])), person });
  check('another person of the account: answered', others > 10, String(others));
  await D.open(`#/workspace/cogita/orbis/${world}`);
  await there('[data-orb-carry-line]', 60000);
  await D.settle(1000);
  await shot('16-another-person');
  check('the other person is offered by name', (await label('[data-orb-carry-line]')).includes(W.other));
  await carry();
  await D.evaluate('document.querySelector("[data-orb-carry-whose]").scrollIntoView({ block: "center" }); 0');
  await shot('17-whose');
  check('two learned there: a choice', (await D.evaluate('document.querySelector("[data-orb-carry-whose]")?.options.length')) === 2 && await wide());
  await D.evaluate('document.querySelector("[data-orb-carry-notme]").scrollIntoView({ block: "center" }); 0');
  await shot('17b-not-me');
  await D.click('[data-orb-carry-notme]');
  await rest(800);
  check('that was not me: the one without an account is offered now', (await label('[data-orb-carry-line]')).includes(carryWords.line.unsigned.slice(0, 20)));
  await carry();
  await shot('17c-without-account');
  check('it is asked whether that was them', await has('[data-orb-carry-unsigned=browser]') && await has('[data-orb-carry-notmine]') && !(await has('[data-orb-carry-whose]')));
  const theirs = await rows();
  check('without an account: the trial', theirs.length >= 4 && theirs.every((r) => r.at(-1) === r[1]), String(theirs.length));
  await D.click('[data-orb-carry-take]');
  await D.waitFor('document.querySelector("[data-orb-carry-state=taken]")');
  await D.press('Escape');
  await D.settle(1500);
  await rest(2500);
  await shot('18-signed-in-after');
  await D.stop();
  await D.start({ width, height, lang, orbis: true });
  await D.signIn(second);
  await D.open(`#/workspace/cogita/orbis/${world}`);
  await D.settle(2500);
  await rest(2500);
  await menuOf(carryWords.menu);
  await there('[data-orb-carry-back]');
  check('it is in the account: also on another device', true);

  /* The person of a personal link, first without an account. */
  await D.stop();
  await D.start({ width, height, lang, orbis: true });
  await D.open(`#/workspace/cogita/orbis/${world}?dostep=${link}`);
  await D.settle(1500);
  await shot('19-link-signed-out');
  const noMap = !(await has('.orb-screen, [data-orb-map], canvas'));
  console.log(`     signed out, the address of the new world: ${noMap ? 'no map' : 'a map'}; ${(await text()).replace(/\s+/g, ' ').slice(0, 220)}`);
  const seat = await inPage(`
    const P = await M('links/linkPerson.ts'), keys = await (await M('links/linkAccess.ts')).heldLinkKeys();
    const role = keys.roles[0], info = keys.links.find((l) => l.token === role.token).info;
    return (await P.createLinkPerson({ areaId: role.areas[0].areaId, invitationId: info.invitationId, linkRoleId: info.roleId }, arg.split(' ')[0], arg.split(' ')[1], null)).token;
  `, W.learner);
  const byLink = await learnt({ base, life: LIFE, seat });
  check('with a personal link: answered in the earlier world', byLink > 60, String(byLink));
  const opened = (take) => inPage(`
    const got = await (await M('orbis/run/openSession.ts')).openSession(null, arg.world);
    if (got.trouble) return got.trouble;
    const s = got.session; await s.quiet(); await s.brought.look();
    const said = { door: s.world.layers.length, kind: s.learner.holder.kind, asks: s.brought.asks, about: s.brought.about.kind, name: s.brought.linkName, state: s.brought.state };
    if (arg.take) { const trial = await s.brought.trial(); if (typeof trial === 'string') return { ...said, trial }; s.brought.take(trial); await s.quiet(); await s.learner.flush(); said.state = s.brought.state; said.same = trial.rows.length > 5 && trial.rows.every((r) => r.before.level === r.after.level && Math.abs(r.before.share - r.after.share) < 0.001); }
    await s.end(); return said;
  `, { world, take });
  const first = await opened(false);
  check('signed out, a held link: the engine finds its person, although the world is public', first.kind === 'seat' && first.asks && first.about === 'me' && first.name === W.learner, JSON.stringify(first));
  const open = await inPage("return (await (await M('core/idb.ts')).idbKeys('progress', '')).filter((k) => k.includes(arg) && k.includes(':l:'));", world);
  check('nothing of them lies open in this browser', open.length === 0, JSON.stringify(open));
  /* Then with an account in the same browser. */
  const third = await D.registerOnce(`${run}-3`);
  await D.signIn(third);
  await D.open(`#/workspace/cogita/orbis/${world}`);
  await there('[data-orb-carry-line]', 60000);
  await D.settle(1000);
  await shot('20-link-line');
  check('signed in: the person of the link is offered by name', (await label('[data-orb-carry-line]')).includes(W.learner));
  await carry();
  await shot('21-link-trial');
  check('… with the question whether it was them', await has('[data-orb-carry-unsigned=link]') && (await rows()).every((r) => r.at(-1) === r[1]));
} catch (e) { failed += 1; console.error('FAIL stopped:', e.message, await hash()); await shot('stopped'); console.log((await text()).slice(0, 1200)); } finally {
  for (const e of D.errors()) console.log('PROBLEM', e.at, e.kind, e.text);
  for (const u of new Set(D.blocked())) console.log('BLOCKED', u);
  await D.stop();
}
console.log(failed === 0 ? '\norbis-progress-look: all well' : `\norbis-progress-look: ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
