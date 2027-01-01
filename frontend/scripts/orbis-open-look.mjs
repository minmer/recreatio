/**
 * WHO CAN OPEN A WORLD OF ORBIS, IN THE REAL APP (documentation/orbis, DECISIONS D91 and D92): a teacher attaches a world to a class through the real
 * dialog; a pupil takes a place with the code of the class; a visitor learns in a public world, reloads, closes the tab; a stranger stands before a
 * world that is not public; somebody signs in during a visit; somebody has the link of a group. Needs the local service against LocalDB, already
 * running (`orbis-drive.mjs`). Everybody and everything in it is invented.
 *
 *   node scripts/orbis-open-look.mjs [width] [lang] [parts]        pictures in ORBIS_SCRATCH/shots
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as D from './orbis-drive.mjs';

const width = Number(process.argv[2] ?? 1366), lang = process.argv[3] ?? 'en', height = width < 700 ? 844 : 860;
let failed = 0, passed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : `: ${more}`}`); if (ok) passed += 1; else failed += 1; };
const text = () => D.evaluate('document.body.innerText');
const shot = (name) => D.shot(`open-${width}-${lang}-${name}`);
const there = (selector, ms) => D.waitFor(`document.querySelector(${JSON.stringify(selector)})`, ms).catch(async (e) => { await D.shot(`${width}-${lang}-missing`).catch(() => 0); console.log('     missing:', selector, 'at', await D.evaluate('location.hash').catch(() => ''), await D.evaluate('document.body.innerText.slice(0, 600)').catch(() => '')); throw e; });
const has = (selector) => D.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const hash = () => D.evaluate('location.hash');
const wide = () => D.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); });
const words = (file) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}/${file}.json`, import.meta.url), 'utf8'));
const visit = words('orbisVisit'), carry = words('orbisCarry'), bind = words('seats').bind;
/** The network (or, with a status, the service) fails for these requests until `mend`; the page itself is not loaded anew. */
const cut = (what, status = 0) => D.evaluate(`(() => { window.__fetch ??= window.fetch; window.fetch = (at, more) => (${what}.test(String(at?.url ?? at)) ? (${status} === 0 ? Promise.reject(new TypeError('cut')) : Promise.resolve(new Response('{}', { status: ${status}, headers: { 'Content-Type': 'application/json' } }))) : window.__fetch(at, more)); return 0; })()`);
const mend = () => D.evaluate('window.fetch = window.__fetch; 0');
const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  ${body}
})()`);
const reload = async () => { await D.evaluate('location.reload(); 0').catch(() => 0); await rest(1500); await D.settle(1500); };
const fresh = async () => { await D.stop(); await D.start({ width, height, lang, orbis: true }); };
const worldAt = (id) => `#/workspace/cogita/orbis/${id}`;
/** What was sent to the service, without the questions that only read. */
const sent = () => D.requests({ clear: true }).filter((r) => r.method !== 'GET');

/* -- The teacher and the worlds; kept, so that a second width need not make them again --------------------------------- */

const KEPT = join(process.env.ORBIS_SCRATCH ?? '.', 'open.json');
async function setUp() {
  if (existsSync(KEPT)) return JSON.parse(readFileSync(KEPT, 'utf8'));
  await D.start({ width: 1366, height: 860, lang: 'en', orbis: true });
  const teacher = await D.registerOnce('teacher');
  await D.signIn(teacher);
  const made = await inPage(`
    const area = await M('areas/area.ts'), ctl = await M('areas/controllers.ts'), layer = await M('orbis/store/layer.ts'), stackOf = await M('orbis/store/openStack.ts');
    const { plan } = await M('orbis/import/plan.ts'), { planState } = await M('orbis/store/planState.ts'), { saveChange } = await M('importPage/orbisFlow.ts'), ex = await M('orbis/import/example.ts');
    const groups = {};
    for (const [key, name] of [['worlds', 'Quiet Meadow worlds'], ['ground', 'Quiet Meadow ground'], ['open', 'Quiet Meadow open worlds']]) groups[key] = (await area.createArea(me.ring, me.person, name)).areaId;
    const keys = await M('core/ringOf.ts');
    keys.forgetKeys();
    const { ring } = await keys.keysFor(who);
    const world = async (where, title, handle, base, content) => {
      const id = await layer.createLayer(ring, groups[where], { handle, title, language: 'en', audience: '', viewpoint: '', ...(base === undefined ? {} : { base: { library: base, state: 0 } }) });
      if (content) {
        const said = (d) => JSON.parse(JSON.stringify(d).replaceAll('"collection":"motion"', '"collection":' + JSON.stringify(handle)).replaceAll('"title":"Motion"', '"title":' + JSON.stringify(title)));
        const { stack } = await stackOf.openStack(ring, id);
        const p = await plan([ex.exampleWorld(), ex.exampleRegion(), ex.exampleTower()].map(said), planState(stack, new stackOf.Contents(stack)));
        if (p.change === null) throw new Error(JSON.stringify(p.errors));
        const r = await saveChange(stack, p.change, { reopen: async () => null, plan: async () => p });
        if (r.kind !== 'saved') throw new Error(JSON.stringify(r));
      }
      return id;
    };
    const ground = await world('ground', 'The ground', 'ground', undefined, true);
    const other = await world('ground', 'Another ground', 'ground-b', undefined, true);
    const klass = await world('worlds', 'Motion of the class', 'motion-class', ground, false);
    const beside = await world('worlds', 'A world beside', 'beside', undefined, true);
    const open = await world('open', 'Open motion', 'motion-open', undefined, true);
    const { createGroup } = await M('groups/groupCreate.ts'), { builtInBlueprints } = await M('groups/blueprints.ts');
    const bp = (await builtInBlueprints()).find((b) => b.id === 'built-in:class');
    const group = await createGroup({ who, blueprint: bp, name: 'Class 7b', parentAreaId: null, lang: 'en', talk: false });
    const now = (await keys.keysFor(who)).ring;
    const rows = (await area.loadAreas()).areas;
    for (const id of [groups.open, group.areaId]) await ctl.createController(now, { homeAreaId: id, signerRoleId: me.person.id, authorityConfirmed: true, fields: { name: 'Quiet Meadow School', address: 'Meadow lane 4', email: 'office@meadow.example', phone: '000', dpoName: '', dpoContact: '', authority: 'kiod' } });
    await area.setPublicLevel(groups.open, 'read', (await (await M('chat/chat.ts')).areaKeysFor(now, groups.open, [1])).get(1));
    const links = await M('links/linkAccess.ts');
    const link = (areaId) => links.createLink(now, me.person, { label: 'Worlds', areas: [{ areaId, capability: 'read' }], once: false, expiresDays: 30 }).then((l) => l.token);
    return { groups, ground, other, klass, beside, open, classArea: group.areaId, link: await link(groups.worlds) };
  `);
  await reload();
  writeFileSync(KEPT, JSON.stringify({ ...made, teacher }));
  await D.stop();
  return { ...made, teacher };
}

const S = await setUp();
console.log(JSON.stringify({ ...S, teacher: undefined, link: undefined }));

/* -- Learning, by clicks ------------------------------------------------------------------------------------------------ */

const RIGHT = /^(It keeps its speed|Their bodies keep moving|less than 18 m)$/;
/** The tower of the example, in whatever layer it lies here. */
const towerOf = (world) => inPage(`
  const got = await (await M('orbis/run/openSession.ts')).openSession(me?.ring ?? null, arg);
  if (got.trouble) return null;
  const all = [...got.session.world.towers.values()];
  const words = (x) => (typeof x === 'string' ? x : Object.values(x ?? {})[0]);
  return (all.find((x) => words(x.title) === 'Inertia') ?? all[0]).id;
`, world);
/** Answers questions of a tower in the arena, all of them right. */
async function answer(world, tower, count = 3) {
  await D.open(`${worldAt(world)}/tower/${tower}/ask`);
  let done = 0;
  for (let i = 0; i < count; i += 1) {
    await there('[data-orl-question] button, [data-orl-question] input, [data-orl-end], [data-orl-nothing]', 60000);
    if (!(await has('[data-orl-question]'))) break;
    const which = await D.evaluate(`(() => { const all = [...document.querySelectorAll('[data-orl-question] button, [data-orl-question] label')], b = all.find((x) => ${RIGHT}.test(x.innerText.trim())); if (b === undefined) return all.map((x) => x.innerText).join('|'); b.click(); return ''; })()`);
    if (which !== '') { console.log(`     no such answer: ${which}`); break; }
    await rest(500);
    done += 1;
    if (await has('[data-orl-answer]')) await D.click('[data-orl-answer]').catch(() => 0);
    await there('[data-card-next], [data-orl-end]');
    if (i < count - 1 && await has('[data-card-next]')) await D.click('[data-card-next]');
    await rest(400);
  }
  await rest(1500);
  await D.settle();
  return done;
}
/** What the tower says of itself: how much is known. */
const known = async (world, tower, want = '') => { await D.open(`${worldAt(world)}/tower/${tower}`); await there('[data-orl-summary]', 60000); await D.settle(800); if (want !== '') await D.waitFor(`document.querySelector('[data-orl-summary]')?.innerText === ${JSON.stringify(want)}`, 15000).catch(() => 0); return D.evaluate('document.querySelector("[data-orl-summary]").innerText'); };

const only = (process.argv[4] ?? 'teacher,pupil,visitor,stranger,signin,link,base,account').split(',');

/* -- 1. The teacher attaches the world, in the dialog of the bases ----------------------------------------------------- */

let code = '';
await D.start({ width, height, lang, orbis: true });
await D.signIn(S.teacher);
await D.open(`#/workspace/areas/${S.classArea}/profil`);
await there('[data-tool="base"]', 60000);
await D.settle(1500);
if (!(await has(`[data-course-world="${S.klass}"]`))) {
  await D.click('[data-course-pick]');
  await there('[data-course-pick-select]');
  await D.evaluate(`(() => { const s = document.querySelector('[data-course-pick-select]'); s.value = ${JSON.stringify(S.klass)}; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  await there('[data-course-pick-world]');
  await shot('01-attach');
  check('the dialog names the worlds, and says what is opened', await wide());
  await D.click('[data-course-pick-go]');
}
await there(`[data-course-world="${S.klass}"]`, 90000);
await D.settle(1500);
await D.evaluate(`document.querySelector('[data-course-world]').scrollIntoView({ block: 'center' }); 0`);
await shot('02-attached');
check('the world stands at the class', await wide());
await D.click('[data-course-class-page]');
await there('[data-class-code-here] svg, [data-class-code-here] canvas', 60000);
await there('[data-class-world]');
await D.settle(1000);
await shot('03-teacher-class-page');
code = await inPage(`
  const C = await M('cogita/classes/classes.ts'), klass = (await C.myClasses(true, arg.klass, true)).find((c) => c.areaId === arg.classArea);
  return (await C.classJoinLink(me, klass)).url;
`, { klass: S.klass, classArea: S.classArea });
/* Who reads in the group of the world, said there; and the class remembers who learns, code or no code. */
const guestsIn = async () => { await D.open(`#/workspace/areas/${S.groups.worlds}/osoby`); await reload(); await there('.wk-people', 60000); await D.settle(1500); return D.evaluate('document.querySelector("[data-area-guests]")?.innerText ?? ""'); };
const listed = await guestsIn();
await D.evaluate('document.querySelector("[data-area-guests]")?.scrollIntoView({ block: "center" }); 0');
await shot('04-who-reads');
check('the list of who reads there names the class', listed.split(words('areas').page.guestClass.replace('{name}', 'Class 7b')).length === 2 && await wide(), JSON.stringify(listed));
const line = await D.evaluate('document.querySelector(".wk-who-reads-line")?.innerText ?? ""');
check('… and so does the line that says who reads what lies there', line.includes('Class 7b'), line);
check('the class remembers who learns', await inPage(`return (await (await M('areas/profile.ts')).loadImportKeys(arg)).keys.some((k) => k.kind === 'role' && k.key.startsWith('learning-role-') && k.refId === null);`, S.classArea));
check('the teacher has the code of the class, although it has no base', /dostep=/.test(code) && code.includes(S.classArea), code.replace(/dostep=.*/, 'dostep=…'));
for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);

/* -- 2. A pupil with the code of the class: a place, learning, another device ------------------------------------------- */

const unread = { path: '', tower: '' };
if (only.includes('pupil')) {
  await fresh();
  await D.open(code.slice(code.indexOf('#')));
  await there('[data-class-way="guest"]', 60000);
  await D.click('[data-class-way="guest"]');
  await D.type('[data-class-given]', 'Mira');
  await D.type('[data-class-surname]', 'Pebble');
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there('[data-class-own-link]', 60000);
  const own = await D.evaluate('document.querySelector("[data-class-own-link]").value');
  await D.click('[data-class-kept]');
  await D.click('[data-class-start]');
  await there('[data-class-world]', 60000);
  await D.settle(1500);
  await shot('10-pupil-class-page');
  check('the pupil sees the world of the class, and only it', (await D.evaluate('document.querySelectorAll("[data-class-world]").length')) === 1 && await has(`[data-class-world="${S.klass}"]`) && await wide());
  await D.click('[data-class-world]');
  await D.settle(2500);
  await rest(1500);
  await shot('11-pupil-map');
  check('the world opens, and nothing says that it is not kept', !(await has('[data-orb-visit]')) && !(await has('[data-orb-closed]')) && await has('canvas'), await hash());
  const tower = await towerOf(S.klass);
  D.requests({ clear: true });
  const n = await answer(S.klass, tower, 3);
  await shot('12-pupil-answered');
  /* What is new goes out some twenty seconds after the first answer. */
  await rest(24000);
  await D.settle();
  const went = sent().filter((r) => /\/learn\//.test(r.url)).map((r) => r.url.replace(/^.*\/api/, '').replace(/\/seat\/[^/]+/, '/seat/…'));
  check('answers, kept at the service for the place', n >= 2 && went.length > 0 && went.every((u) => u.startsWith('/seat/…')), `${n} answers; ${[...new Set(went)].join(' ')}`);
  const here = await known(S.klass, tower);
  await shot('13-pupil-tower');
  /* What this place must not open, asked past the pages. */
  const others = await inPage(`
    const out = {};
    for (const [name, id] of Object.entries(arg)) { const got = await (await M('orbis/run/openSession.ts')).openSession(null, id); out[name] = got.trouble ? 'closed' : got.session.learner?.holder?.kind ?? 'open'; }
    return out;
  `, { beside: S.beside, other: S.other, open: S.open, klass: S.klass });
  check('the place opens the world of the class, not the one beside it, nor the one beside its ground', others.klass === 'seat' && others.beside === 'closed' && others.other === 'closed', JSON.stringify(others));
  await fresh();
  await D.open(own.slice(own.indexOf('#')));
  await there('[data-class-world]', 60000);
  const later = await known(S.klass, tower, here);
  check('with the own link on another device: what was learned is there', later === here && !/not yet known/.test(later), `${here} / ${later}`);
  await D.open(own.slice(own.indexOf('#')));
  await there('[data-class-as-seat]', 60000);
  const whose = await D.evaluate('document.querySelector("[data-class-as-seat]").innerText');
  check('the name on the page of the class, and the full stop close to it', /Mira Pebble\./.test(whose.replace(/\n/g, ' ')), JSON.stringify(whose));

  /* A public world, a held place and a bad network: never a visit. */
  await reload();
  await cut('/\\/seat\\//', 503);
  await D.open(worldAt(S.open));
  await there('[role=alert]', 60000);
  await D.settle(500);
  await shot('14-no-connection');
  check('a held place and no connection: said plainly, no visit', (await text()).includes(carry.fault.who) && !(await has('[data-orb-visit]')) && (await D.evaluate('Object.keys(sessionStorage).filter((k) => k.startsWith("recreatio.orbis.visit")).length')) === 0 && await wide());
  await mend();
  await D.click('.orb-main-action');
  await there('[data-orb-visit]', 60000);
  check('trying again: this world has nothing to do with the class, so it is a visit', true);
  await reload();
  await cut('/\\/seat\\//', 503);
  await D.open(worldAt(S.klass));
  await there('[role=alert]', 60000);
  check('the world of the class without a connection: not "closed", and it can be tried again', !(await has('[data-orb-closed]')) && await has('.orb-main-action'));
  await mend();
  await D.click('.orb-main-action');
  await there('[data-orb-by-link]', 60000);
  /* No network at all: the same words, in the same place. (The visit before is let go of, so that a new one would be seen.) */
  await D.evaluate('Object.keys(sessionStorage).filter((k) => k.startsWith("recreatio.orbis.visit")).forEach((k) => sessionStorage.removeItem(k)); 0');
  await reload();
  await cut('/\\/seat\\//');
  await D.open(worldAt(S.open));
  await there('[role=alert]', 60000);
  await shot('14b-offline');
  check('no network at all: the same words, no visit', (await text()).includes(carry.fault.who) && !(await has('[data-orb-visit]')) && (await D.evaluate('Object.keys(sessionStorage).filter((k) => k.startsWith("recreatio.orbis.visit")).length')) === 0);
  await mend();
  await reload();
  await D.open(worldAt(S.klass));
  await there('[data-orb-by-link]', 60000);

  /* "That is not me", without an earlier world. */
  await D.settle(1500);
  await D.click('[data-orb-by-link] button');
  await there('[data-orb-not-mine]', 60000);
  await D.settle(1000);
  await shot('15-not-me');
  check('that is not me: a visit, and the way back stands there', await has('[data-orb-not-mine] button') && await wide());
  await D.click('[data-orb-not-mine] button');
  await there('[data-orb-by-link]', 60000);
  check('taken back: the person of the link again', (await D.evaluate('document.querySelector("[data-orb-by-link]").innerText')).includes('Mira Pebble'));
  await D.settle(1000);
  await D.click('[data-orb-by-link] button');
  await there('[data-orb-not-mine]', 60000);
  await D.open(own.slice(own.indexOf('#')));
  await there('[data-class-world]', 60000);
  await D.open(worldAt(S.klass));
  await there('[data-orb-by-link]', 60000);
  check('… and also by opening the own link again', !(await has('[data-orb-not-mine]')));

  /* The place is linked with an account: what was learned comes along, also when the first attempt is cut off. */
  const [, token, key] = /miejsce=([^.&]+)\.([^&#]+)/.exec(own);
  await fresh();
  await D.open('#/workspace');
  const linking = await D.registerOnce(`linking-${Date.now().toString(36)}`);
  await fresh();
  await D.signIn(linking);
  await D.open(`#/seat/${token}/${key}`);
  await there('[data-seat-bind] select option', 60000);
  await D.settle(1500);
  await D.evaluate('document.querySelector("[data-seat-bind]").scrollIntoView({ block: "center" }); 0');
  await shot('16a-whose-place');
  check('the place is in another name than the person of the account: nobody is chosen before', (await D.evaluate('document.querySelector("[data-seat-bind] select").value')) === '' && await D.evaluate('document.querySelector("[data-seat-bind] button[type=submit]").disabled'));
  await D.evaluate(`(() => { const s = document.querySelector('[data-seat-bind] select'); s.value = [...s.options].at(-1).value; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  D.requests({ clear: true });
  await D.click('[data-seat-bind] button[type=submit]');
  await there('[data-bind-first="ask"]', 60000);
  await D.settle(500);
  await D.evaluate('document.querySelector("[data-bind-first]").scrollIntoView({ block: "center" }); 0');
  await shot('16b-was-that-you');
  const asks = await D.evaluate('document.querySelector("[data-bind-first]").innerText');
  check('asked whether that was them, with the name of the place and how many answers', asks.includes('Mira Pebble') && asks.includes(String(n)) && await wide(), JSON.stringify(asks));
  check('… and nothing is connected before the answer', sent().every((r) => !/\/bind$/.test(r.url)));
  await D.click('[data-bind-no]');
  await there('[data-bind-first="no"]', 60000);
  check('no: nothing is connected, and nothing was taken along', sent().every((r) => !/learn\/batches|\/bind$/.test(r.url)));
  await D.click('[data-bind-back]');
  await D.evaluate(`(() => { const s = document.querySelector('[data-seat-bind] select'); s.value = [...s.options].at(-1).value; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  await D.click('[data-seat-bind] button[type=submit]');
  await there('[data-bind-care]', 60000);
  await D.click('[data-bind-care]');
  await there('[data-seat-bound="stays"]', 60000);
  check('only connected, for somebody else: nothing was taken along', sent().every((r) => !/learn\/batches/.test(r.url)) && (await text()).includes(bind.orbis.stays));
  await reload();
  await there('[data-seat-bound="offer"] [data-place-take]', 60000);
  await D.evaluate('document.querySelector("[data-seat-bound]").scrollIntoView({ block: "center" }); 0');
  await shot('16c-later-from-the-place');
  await D.click('[data-place-take]');
  await there('[data-place-ask]', 60000);
  await cut('/workspace\\/learn\\/batches/', 503);
  await D.click('[data-place-yes]');
  await there('[data-seat-bound="later"]', 60000);
  await D.evaluate('document.querySelector("[data-seat-bound]").scrollIntoView({ block: "center" }); 0');
  await shot('16-linked-later');
  check('linked while the service takes nothing: it says that not everything came', (await text()).includes(bind.orbis.later) && await wide());
  await mend();
  D.requests({ clear: true });
  await D.open('#/workspace');
  await reload();
  await D.waitFor('!Object.keys(localStorage).some((k) => k.startsWith("recreatio.orbis.place-along:"))', 90000);
  await D.settle(1000);
  const brought = sent().filter((r) => /learn\/batches/.test(r.url));
  check('signed in here the next time: it goes on by itself, into the account', brought.length > 0 && brought.every((r) => /\/workspace\//.test(r.url)), `${brought.length} sent`);
  const mine = await known(S.klass, tower, here);
  check('the account stands where the place stood', mine === here && !(await has('[data-orb-by-link]')), `${here} / ${mine}`);
  await shot('17-linked-tower');
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/* -- 3. A visitor of a public world --------------------------------------------------------------------------------------- */

if (only.includes('visitor')) {
  await fresh();
  D.requests({ clear: true });
  await D.open(worldAt(S.open));
  await there('[data-orb-visit]', 60000);
  await D.settle(1500);
  await shot('20-visitor-map');
  check('the sentence is said, with the way to keep it', (await D.evaluate('document.querySelector("[data-orb-visit]").innerText')).includes(visit.text) && await wide());
  const tower = await towerOf(S.open);
  const before = await known(S.open, tower);
  const n = await answer(S.open, tower, 3);
  await shot('21-visitor-arena');
  const after = await known(S.open, tower);
  await shot('22-visitor-tower');
  check('the visitor answers, and the tower counts it', n >= 2 && after !== before, `${before} → ${after}`);
  for (const at of ['', 'tree', 'repeat']) { await D.open(`${worldAt(S.open)}${at === '' ? '' : `/${at}`}`); await D.settle(1200); await rest(800); }
  await shot('23-visitor-repeat');
  await reload();
  await rest(1500);
  const still = await known(S.open, tower);
  check('after a reload: still known', still === after, `${after} → ${still}`);
  check('… and it is not said again', !(await has('[data-orb-visit]')));
  await D.evaluate('window.dispatchEvent(new Event("pagehide")); document.dispatchEvent(new Event("visibilitychange")); 0');
  await rest(24000);
  await D.settle();
  const all = D.requests({ clear: true }), posts = all.filter((r) => r.method !== 'GET' && r.method !== 'HEAD');
  console.log('     everything asked in the whole visit:');
  const lines = new Map();
  for (const r of all) { const at = `${r.method} ${new URL(r.url).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '…')}`; lines.set(at, (lines.get(at) ?? 0) + 1); }
  for (const [at, count] of lines) console.log(`       ${count} × ${at}`);
  for (const r of posts) console.log(`     sent: ${r.method} ${r.url} ${r.body.slice(0, 300)}`);
  check('nothing of the visit goes to the service: no answer, no telemetry, no job', posts.every((r) => !/learn|telemetry|orbis|notice|push/.test(r.url)), `${posts.length} sent`);
  const left = await D.evaluate(`(async () => ({ tab: Object.keys(sessionStorage).filter((k) => k.startsWith('recreatio.orbis.visit')).length, local: Object.entries(localStorage).filter(([k, v]) => k.includes('visit-') || v.includes('visit-')).map(([k]) => k) }))()`);
  check('it lies in the tab, not in the browser', left.tab > 0 && left.local.length === 0, JSON.stringify(left));
  /* The tab is closed and another one opened, in the same browser. */
  await D.otherTab();
  await D.open(worldAt(S.open));
  await there('[data-orb-visit]', 60000);
  check('a new tab: nothing is there any more, and the sentence is said again', (await known(S.open, tower)) === before);
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/* -- 4. A stranger before a world that is not public, and one that is not there ------------------------------------------ */

if (only.includes('stranger')) {
  await fresh();
  const said = [];
  for (const id of [S.klass, '01a2c87c-0000-7000-8000-00000000dead']) {
    await D.open(worldAt(id));
    await there('[data-orb-closed]', 60000);
    await D.settle(800);
    said.push(await D.evaluate('document.querySelector("main, #root").innerText'));
    if (said.length === 1) await shot('30-closed');
  }
  check('closed, in the same words for a world that is not there', said[0] === said[1] && said[0].includes(visit.closed.title) && await wide());
}

/* -- 5. Somebody signs in during the visit; and somebody else ------------------------------------------------------------- */

if (only.includes('signin')) {
  await fresh();
  await D.open('#/workspace');
  const pupil = await D.registerOnce(`visitor-${Date.now().toString(36)}`);
  await fresh();
  const learnHere = async () => {
    await D.open(worldAt(S.open));
    await there('[data-orb-visit]', 60000);
    const tower = await towerOf(S.open);
    await answer(S.open, tower, 2);
    return tower;
  };
  const tower = await learnHere(), seen = await known(S.open, tower);
  await D.signIn(pupil);
  await there('[data-orb-visit-ask]', 60000);
  await D.settle(800);
  await shot('40-asked');
  check('asked once whether that was them', await has('[data-orb-visit-yes]') && await has('[data-orb-visit-no]') && await wide());
  D.requests({ clear: true });
  await D.click('[data-orb-visit-no]');
  await rest(1500);
  await D.settle();
  check('no: nothing is taken, nothing is left', !(await has('[data-orb-visit-ask]')) && sent().every((r) => !/learn/.test(r.url)) && (await D.evaluate('Object.keys(sessionStorage).filter((k) => k.startsWith("recreatio.orbis.visit")).length')) === 0);
  const none = await known(S.open, tower);
  check('the account knows nothing of the visit', none !== seen, none);
  await reload();
  check('and is not asked again', !(await has('[data-orb-visit-ask]')));

  await fresh();
  await learnHere();
  await D.signIn(pupil);
  await there('[data-orb-visit-ask]', 60000);
  await D.click('[data-orb-visit-yes]');
  await D.waitFor('!document.querySelector("[data-orb-visit-ask]")', 60000);
  await rest(24000);
  await D.settle();
  check('yes: it is in the account', (await known(S.open, tower)) === seen, seen);
  await shot('41-taken');
  await fresh();
  await D.signIn(pupil);
  check('… also on another device', (await known(S.open, tower, seen)) === seen);
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/* -- 6. The link of a group: a visit first, then a person with a link of their own ----------------------------------------- */

if (only.includes('link')) {
  await fresh();
  await D.open(`${worldAt(S.beside)}?dostep=${S.link}`);
  await there('[data-orb-visit]', 60000);
  await D.settle(1500);
  await shot('50-link');
  const tower = await towerOf(S.beside);
  await answer(S.beside, tower, 2);
  await rest(22000);
  const seen = await known(S.beside, tower);
  await D.open(worldAt(S.beside));
  await D.settle(1500);
  check('the link of a group opens the world; learning stays in the tab', sent().every((r) => !/learn/.test(r.url)));
  const which = await D.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === ${JSON.stringify(visit.introduce)}); b?.click(); return b !== undefined; })()`);
  if (!which) await D.click(`[aria-label="${words('orbisMap').head.more}"]`).then(() => rest(300)).then(() => D.click({ text: visit.keep, selector: '[role=menuitem]' }));
  await there('[role=dialog] input', 30000);
  await D.settle(600);
  await shot('51-introduce');
  await D.type('[data-learn-given]', 'Jonte');
  await D.type('[data-learn-surname]', 'Feldspar');
  await D.click('[data-learn-consent] input');
  await D.click('[data-learn-go]');
  await there('[data-orb-visit-ask]', 60000);
  await D.settle(800);
  await shot('52-link-asked');
  check('the person of the link is asked about what was learned before', (await text()).includes('Jonte Feldspar') && await wide());
  await D.click('[data-orb-visit-yes]');
  await D.waitFor('!document.querySelector("[data-orb-visit-ask]")', 60000);
  await rest(24000);
  await D.settle();
  await shot('53-link-person');
  const went = sent().filter((r) => /\/learn\//.test(r.url));
  check('… and learns for good from now on', went.length > 0 && went.every((r) => /\/seat\//.test(r.url)) && (await known(S.beside, tower, seen)) === seen, seen);
  const inside = await inPage(`
    const out = {};
    for (const [name, id] of Object.entries(arg)) { const got = await (await M('orbis/run/openSession.ts')).openSession(null, id); out[name] = got.trouble ? 'closed' : 'open'; }
    return out;
  `, { beside: S.beside, other: S.other, ground: S.ground });
  check('the link opens the worlds of its group and none of another', inside.beside === 'open' && inside.other === 'closed' && inside.ground === 'closed', JSON.stringify(inside));
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/* -- 7. A knowledge base of the same group beside the world, and taken off again --------------------------------------------- */

if (only.includes('base')) {
  const opens = (ids) => inPage(`
    const out = {};
    for (const [name, id] of Object.entries(arg)) { const got = await (await M('orbis/run/openSession.ts')).openSession(null, id); out[name] = got.trouble ? 'closed' : 'open'; }
    return JSON.stringify(out);
  `, ids);
  const both = { klass: S.klass, beside: S.beside };
  await fresh();
  await D.signIn(S.teacher);
  const base = await inPage(`return (await M('library/library.ts')).createLibrary(me.ring, arg, 'Moving things ' + Date.now().toString(36), 'knowledge');`, S.groups.worlds);
  await D.open(`#/workspace/areas/${S.classArea}/profil`);
  await reload();
  await there('[data-course-pick]', 60000);
  await D.settle(1500);
  await D.click('[data-course-pick]');
  await there('[data-course-pick-select]');
  await D.evaluate(`(() => { const s = document.querySelector('[data-course-pick-select]'); s.value = ${JSON.stringify(base)}; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()`);
  await D.click('[data-course-pick-go]');
  await there(`[data-course-base="${base}"]`, 90000);
  await D.settle(2500);
  const code2 = code.slice(code.indexOf('#'));
  const look = async () => { await fresh(); await D.open(code2); await there('[data-class-way="guest"]', 60000); const words = async () => { await D.click('[data-class-way="guest"]'); await there('[data-class-consent]'); await D.settle(500); return text(); }; return { opens: await opens(both), says: await words() }; };
  const withBase = await look();
  await shot('70-consent-both');
  const C = words('cogitaClass').join, said = (key) => C[key].split('{name}')[1];
  check('with a base beside the world: the consent says who sees what in each', withBase.says.includes(said('consentBoth')) && withBase.opens === '{"klass":"open","beside":"closed"}', withBase.opens);
  await fresh();
  await D.signIn(S.teacher);
  await D.open(`#/workspace/areas/${S.classArea}/profil`);
  await there(`[data-course-base="${base}"] [data-course-unlink]`, 60000);
  await D.settle(1500);
  await D.click(`[data-course-base="${base}"] [data-course-unlink]`);
  await there('[data-ask-yes]');
  await shot('71-detach-base');
  check('taking the base off: the question says that the worlds stay', (await text()).includes(words('areasKind').course.unlinkWorldsStay));
  await D.click('[data-ask-yes]');
  await D.waitFor(`!document.querySelector('[data-course-base="${base}"]')`, 90000);
  await D.settle(2500);
  /* Left in the group: the author, the link of the set-up, and the teachers of the class, whom a base lets in and who stay, as ever. */
  const member = await inPage(`return (await (await M('areas/area.ts')).loadMembers(arg)).members.length;`, S.groups.worlds);
  const after = await look();
  await shot('72-consent-worlds');
  check('… and they do: the world is open, the one beside it is not, and no pupil is left in the group', after.opens === '{"klass":"open","beside":"closed"}' && member === 3, `${after.opens}, ${member} members`);
  await D.type('[data-class-given]', 'Ivo');
  await D.type('[data-class-surname]', 'Quill');
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there('[data-class-own-link]', 60000);
  await D.click('[data-class-kept]');
  await D.click('[data-class-start]');
  await there(`[data-class-world="${S.klass}"]`, 60000);
  await D.settle(1500);
  await shot('73-old-code');
  check('a code from before, that names the base taken off: the world, and no fault', !(await has('.cl-learn .wk-error')) && await wide());
  check('with worlds only: the consent says that nobody else sees the answers', after.says.includes(said('consentWorlds')) && await wide());
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/* -- 8. A pupil with an account, and the world taken off the class again ---------------------------------------------------- */

if (only.includes('account')) {
  await fresh();
  await D.open('#/workspace');
  const pupil = await D.registerOnce(`pupil-${Date.now().toString(36)}`);
  await fresh();
  await D.signIn(pupil);
  await D.open(code.slice(code.indexOf('#')));
  await there('[data-class-join="me"]', 60000);
  await D.click('[data-class-consent]');
  await D.click('[data-class-submit]');
  await there(`[data-class-world="${S.klass}"]`, 90000);
  await D.settle(1000);
  await shot('60-account-class-page');
  check('a pupil with an account sees the world of the class', (await D.evaluate('document.querySelectorAll("[data-class-world]").length')) === 1);
  await D.click('[data-class-world]');
  await D.settle(2500);
  check('… and opens it as themselves', await has('canvas') && !(await has('[data-orb-visit]')) && !(await has('[data-orb-by-link]')));

  /* The last world is taken off the class: nobody of it reads in that group any more. */
  await fresh();
  await D.signIn(S.teacher);
  await D.open(`#/workspace/areas/${S.classArea}/profil`);
  await there(`[data-course-world="${S.klass}"] [data-course-world-unlink]`, 60000);
  await D.settle(1500);
  await D.click(`[data-course-world="${S.klass}"] [data-course-world-unlink]`);
  await there('[data-ask-yes]');
  await D.click('[data-ask-yes]');
  await D.waitFor(`!document.querySelector('[data-course-world="${S.klass}"]')`, 90000);
  await D.settle(1500);
  check('the last world taken off: no role of the class holds the key of that group any more', (await guestsIn()) === '');
  await fresh();
  await D.signIn(pupil);
  await D.open(worldAt(S.klass));
  await there('[data-orb-closed], [role=alert]', 60000);
  check('… and the world is closed for the pupil', !(await has('canvas')));
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}
await D.stop();
console.log(`${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
