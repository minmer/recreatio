/**
 * 2026-12-29 — THE ENTRANCE OF A GROUP (`groupspace/`, `#/moje/<area>`): who sees what. All persons and things are made up.
 *
 * Without a browser:
 *   1. The address: only a full id is a group; every page inside reads back; an unknown word is the start.
 *   2. The first screen: one next date (never a cancelled one, never one that lasts for weeks), the points of a day stay under their
 *      whole, a course does not hide its meetings; a road only from 3 to 9 steps on different days.
 *   3. A task: late before open before coming; ticked today it stays.
 *   4. The things of a group for an account, a link and a seat, against a service that answers each only its own: nobody's lines hold
 *      anything the service did not give; "no" is absent, no network is an error and never "nothing".
 *   5. A request to be let in is sealed for the intake: only its key opens name and message.
 * In a headless browser, for the five persons and a stranger, phone 320 and 390 and desktop, three languages, light and dark:
 *   6. The parts in their order; the leader's strip only for who leads; the stranger reads no name of the group.
 *   7. No page wider than the screen, places to press of 44 px, enough contrast, one main heading, the keyboard reaches everything.
 *   8. The first page of a link: the group's name and not the label, one way in, the controller within reach, steps aside once one went in,
 *      never puts itself into an account; a dead link says what to do.
 *   9. No connection is said; a missing part is said; a page inside that is not there is the start.
 *
 *   node scripts/app-group-home-check.mjs        (NO_BROWSER=1: the browser part is skipped)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-group-home-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}groupspace/arrange';
export { roadOf } from '${app}groupspace/road';
export { askValues, askingOf, letIn, openAsking } from '${app}groupspace/ask';
export { aimOfLink, labelWords, welcomeOf } from '${app}links/welcome';
export { heldLinks, keepLinkFromAddress, linkEntered, markLinkEntered } from '${app}links/linkKeep';
export { heldEpochAad } from '${app}core/keys';
export { seal } from '${app}core/crypto';
export { callerId, findCaller, freshest } from '${app}groupspace/caller';
export { howMany, myWords, NAMES_FOR, peopleOf, seesNames } from '${app}groupspace/people';
export { aad, Field } from '${app}core/crypto';
export { sealName, seatNameAad } from '${app}core/names';
export { shownAad } from '${app}groupspace/entry/members';
export { remember, forget as forgetSeat } from '${app}seats/seatKeep';
export { datesAhead, taskNow } from '${app}calendar/groupThings';
export { itemFieldAad } from '${app}calendar/calendar';
export { valueAad } from '${app}forms/form';
export { thingSources, linesOf } from '${app}people/things';
export { sealText, toBase64Url, unwrapKey, fromBase64Url, openText } from '${app}core/crypto';
export { Unreachable } from '${app}core/session';
import '${app}groupspace/sources';
`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});
globalThis.window ??= { location: { origin: 'https://example.org', protocol: 'https:', hostname: 'example.org', host: 'example.org', pathname: '/', hash: '', search: '' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true };
const shelf = new Map();
const store = { getItem: (k) => shelf.get(k) ?? null, setItem: (k, v) => { shelf.set(k, String(v)); }, removeItem: (k) => { shelf.delete(k); }, key: (i) => [...shelf.keys()][i] ?? null, get length() { return shelf.size; } };
for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, { value: store, configurable: true });
  window[name] = store;
}

const ok = (what) => console.log(`  ok  ${what}`);
const id = (n) => `0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AREA = id(100), OTHER = id(200);
const NOW = new Date(2027, 0, 5, 12, 0);
const at = (days, hour = 19) => new Date(2027, 0, 5 + days, hour).toISOString();
let b = null;

try {
  const m = await import(pathToFileURL(out).href);

  /* 1 — the address */
  assert.ok(m.isAreaId(AREA) && !m.isAreaId('dolacz') && !m.isAreaId(AREA.slice(1)) && !m.isAreaId(undefined));
  for (const s of m.SPOTS) assert.equal(m.spotOf(m.entrancePath(AREA, s.spot).split('/')[3]), s.spot);
  assert.equal(m.spotOf('nonsense'), 'start');
  assert.equal(m.entrancePath(AREA), `#/moje/${AREA}`);
  ok('the address: a full id is a group, the pages inside read back, an unknown word is the start');

  /* 2 — the first screen */
  const line = (key, start, end, extra = {}) => ({ key, kind: 'date', icon: 'clock', label: key, href: null, date: { itemId: key, start, end, allDay: false, place: null, cancelled: false, partOf: null, ...extra } });
  const a = m.arrange([line('mass', at(3), at(3, 20)), line('holidays', at(-3), at(20)), line('gone', at(1), at(1, 21), { cancelled: true }), line('later', at(9), at(9, 21))]);
  assert.equal(a.next.key, 'mass', 'not the holidays, not the cancelled one');
  assert.deepEqual(a.dates.map((d) => d.key), ['holidays', 'gone', 'mass', 'later']);
  const occ = (itemId, s, e, parentItemId = null) => ({ itemId, startsAt: s, endsAt: e, parentItemId });
  const ahead = m.datesAhead([occ('camp', at(2), at(4)), occ('talk', at(2, 20), at(2, 21), 'camp'), occ('course', at(-60), at(90)), occ('lesson', at(5), at(5, 20), 'course'), occ('alone', at(6), at(6, 20), 'elsewhere'), occ('past', at(-2), at(-2, 20))], NOW);
  assert.deepEqual(ahead.map((o) => o.itemId), ['course', 'camp', 'lesson', 'alone'], 'a point of the camp stays under it, a lesson of the course is a date');
  assert.deepEqual(m.spotsFor(a, 0), ['start', 'terminy']);
  assert.deepEqual(m.spotsFor(m.arrange([]), 0), ['start']);
  const step = (n, days, extra = {}) => ({ key: String(n), title: `Step ${n}`, start: new Date(at(days)), end: new Date(at(days, 20)), cancelled: false, ...extra });
  const road = m.roadOf([step(3, 30), step(1, -30), step(2, 4), step(4, 90)], NOW, () => 'day');
  assert.deepEqual(road.map((s) => [s.label, s.state, s.note ?? '']), [['Step 1', 'done', ''], ['Step 2', 'now', 'day'], ['Step 3', 'ahead', ''], ['Step 4', 'ahead', 'day']]);
  assert.equal(m.roadOf([step(1, 1), step(2, 2)], NOW, () => ''), null, 'two are no road');
  assert.equal(m.roadOf([step(1, 1), step(2, 1), step(3, 1)], NOW, () => ''), null, 'one day is no road');
  assert.equal(m.roadOf(Array.from({ length: 12 }, (_, i) => step(i, i)), NOW, () => ''), null, 'twelve are a calendar');
  assert.equal(m.roadOf([step(1, 1), step(2, 2), step(3, 3, { cancelled: true })], NOW, () => ''), null, 'a cancelled step does not count');
  ok('one next date, the road only from real large steps, points of a day under their whole');

  /* 3 — tasks */
  const w = (d, doneAt = null) => ({ at: at(d - 2, 8), endsAt: at(d, 8), doneAt, skippedAt: null });
  assert.deepEqual([m.taskNow({ occurrences: [w(1)], overdue: [w(-9)] }, NOW).late, m.taskNow({ occurrences: [w(1)] }, NOW).late], [true, false]);
  assert.equal(m.taskNow({ occurrences: [w(20)] }, NOW).one.at, at(18, 8), 'nothing open: the next one');
  assert.equal(m.taskNow({ occurrences: [w(1, NOW.toISOString()), w(8)] }, NOW).done, true, 'ticked today: it stays, ticked');
  assert.equal(m.taskNow({ occurrences: [] }, NOW), null);
  ok('a task: late, open, coming; ticked today it stays');

  /* 4 — the things, for each caller, against a service that gives each only its own */
  const key = crypto.getRandomValues(new Uint8Array(32));
  const seal = async (itemId, title) => ({ field: 'title', areaId: AREA, epoch: 1, sealed: m.toBase64Url(await m.sealText(key, m.itemFieldAad(itemId, 'title'), title)) });
  const soon = (d, hour = 19) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(hour, 0, 0, 0); return x.toISOString(); };
  const one = async (n, areaId, title) => ({ itemId: id(n), areaId, visibilityAreaId: areaId, ownerRoleId: id(1), kind: 'event', occurrenceAt: soon(3), startsAt: soon(3), endsAt: soon(3, 21), allDay: false, status: 'confirmed', titlePublic: null, fields: [await seal(id(n), title)], parentItemId: null });
  const library = (n, kind, areaId = AREA) => ({ libraryId: id(n), areaId, kind, epoch: 1, nameSealed: null, entries: 0, writes: false });
  const formRow = (n, extra = {}) => ({ moduleId: id(n), kind: 'form', areaId: AREA, name: `Form ${n}`, nameSealed: null, nameEpoch: null, closed: false, audience: 'public', pages: ['made-up/page'], entries: 0, ...extra });

  const realFetch = globalThis.fetch;
  let asked = [];
  let answers = {};
  let net = true;
  globalThis.fetch = async (url) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '');
    asked.push(path);
    if (!net) throw new TypeError('no network');
    const body = answers[path.split('?')[0]];
    return new Response(JSON.stringify(body ?? { error: 'no' }), { status: body === undefined ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
  };
  const person = { id: id(50), kind: 'person' };
  const me = { ring: { maySign: () => true, has: () => false }, person, roles: [person], names: new Map() };
  const common = { areaId: AREA, areaName: 'Made-up group', level: 'read', key: async (areaId, epoch) => (areaId === AREA && epoch === 1 ? key : undefined) };
  const account = (level) => ({ ...common, kind: 'account', level, who: { accountId: id(60) }, me, graph: { roles: [], edges: [] }, area: {}, areas: [] });
  const link = { ...common, kind: 'link', me, token: 'T', label: null, held: { links: [], roles: [], areaKeys: new Map() } };
  const seat = { ...common, kind: 'seat', token: 'SEAT', seatId: id(70), seatKey: key, name: 'Made-up', portal: { forms: [], roles: null }, calendars: [{ calendarId: id(80), title: 'Our dates' }], who: null };
  const all = async (caller) => {
    asked = [];
    const got = {};
    for (const s of m.thingSources()) got[s.id] = await m.linesOf(s, AREA, { signal: new AbortController().signal, caller, whole: true });
    return got;
  };
  const askedBy = async (caller) => { answers = {}; await all(caller); return asked.map((p) => p.split('?')[0]); };

  /* This browser holds a link (a made-up secret). */
  store.setItem('recreatio:link:v1', JSON.stringify([{ token: m.toBase64Url(new Uint8Array(32).fill(7)), aim: null, label: null, at: 1 }]));
  /* Which questions each asks: an account and a link their own, a seat only those of its place. */
  const seatAsks = await askedBy(seat);
  assert.ok(seatAsks.length > 0 && !seatAsks.some((p) => p.startsWith('/workspace') || p.startsWith('/links')), `a seat asks nothing in the name of an account: ${seatAsks.join(' ')}`);
  const readerAsks = await askedBy(account('read')), linkAsks = await askedBy(link);
  const find = (list, what) => { const p = list.find((x) => what.test(x)); assert.ok(p !== undefined, `asked: ${what} in ${list.join(' ')}`); return p; };
  const agenda = find(linkAsks, /agenda/), libraries = find(linkAsks, /librar/), modules = find(readerAsks, /module/);
  assert.ok(!linkAsks.includes(modules) && !linkAsks.some((p) => p.startsWith('/seat/')), 'a link asks for no list of forms and for no seat');

  const world = {
    [agenda]: { occurrences: [await one(1, AREA, 'Our meeting'), await one(2, OTHER, 'Meeting of the others')], claims: [] },
    [libraries]: { libraries: [library(20, 'knowledge'), library(22, 'knowledge', OTHER)] },
    [modules]: { modules: [formRow(30), formRow(31, { closed: true }), formRow(32, { pages: [] }), formRow(33, { areaId: OTHER }), formRow(34, { audience: 'office' })] }
  };
  answers = world;
  const reader = await all(account('read')), writer = await all(account('write'));
  assert.deepEqual(reader.meetings.map((l) => l.label), ['Our meeting'], 'only the dates of this group');
  assert.deepEqual(reader.forms.map((l) => [l.label, l.href]), [['Form 30', '#/made-up/page']], 'a reader sees the form one can fill in, and goes to its page');
  assert.ok(writer.forms.every((l) => l.href.endsWith('/osoby')) && (await all(account('admin'))).forms.every((l) => !l.href.endsWith('/osoby')), 'whoever helps lands on the entries');
  assert.equal(writer.forms.length, 4, 'whoever works here sees the forms of the group, not those of another');
  assert.ok(writer.forms.every((l) => l.href.includes('workspace')), 'and goes to the office');
  assert.deepEqual(reader.cogita.map((l) => l.key), [`library:${id(20)}`], 'none of another group');
  const linked = await all(link);
  assert.deepEqual(linked.meetings.map((l) => l.label), ['Our meeting']);
  assert.deepEqual([linked.forms, linked.cogita.map((l) => l.href)], [[], [null]], 'without an account no way into the parts that need one');
  answers = { ...world, '/seat/SEAT/libraries': { libraries: [library(20, 'knowledge'), library(23, 'studio'), library(24, 'a-kind-of-tomorrow'), library(25, 'orbis')] } };
  const seated = await all(seat);
  assert.deepEqual(seated.cogita.map((l) => l.key), [`library:${id(20)}`, `library:${id(25)}`], 'a studio of voices, or a kind this browser does not know, is no library for a seat either');
  assert.deepEqual([seated.tasks, seated.forms, seated.meetings], [[], [], []], 'a seat gets what its own questions gave, nothing of an account beside it');
  answers = {};
  for (const caller of [account('read'), account('admin'), link, seat]) {
    for (const [source, lines] of Object.entries(await all(caller))) assert.equal(lines.length, caller.kind === 'seat' && source === 'calendar' ? caller.calendars.length : 0, `${caller.kind}, all refused: ${source} is absent, not an error`);
  }
  net = false;
  for (const caller of [account('read'), link, seat]) {
    const got = await all(caller);
    assert.deepEqual([got.meetings, got.chats, got.cogita], [null, null, null], `${caller.kind}: no network is no empty group`);
    const silent = Object.entries(got).filter(([, l]) => l !== null).map(([k]) => k);
    assert.ok(silent.every((k) => ['forms', 'tasks', 'steps', 'calendar'].includes(k)), `only what this caller never asks may be empty: ${silent}`);
  }
  await assert.rejects(m.findCaller(AREA), m.Unreachable, 'without the service nobody is called a stranger');
  net = true;
  store.removeItem('recreatio:link:v1');
  const stranger = await m.findCaller(AREA);
  assert.deepEqual([stranger.kind, stranger.who, stranger.linkToAdd], ['stranger', null, null]);
  assert.equal(new Set([account('read'), { ...account('read'), who: { accountId: id(61) } }, link, seat, stranger, { ...stranger, who: { accountId: id(60) } }].map(m.callerId)).size, 6, 'everybody who can stand here is told apart');
  assert.equal(m.callerId(account('read')), m.callerId(account('admin')), 'and stays the same person with another right');
  {
    const [older, newer] = [{ ring: {} }, { ring: {} }], now = async () => newer;
    assert.deepEqual([await m.freshest(older, newer.ring, now) === newer, await m.freshest(older, older.ring, now) === older, await m.freshest(older, null, now) === older, await m.freshest(null, null, now) === newer], [true, true, true, true],
      'whoever has just come in is read with the keys of now, not with those the device kept; without the service the kept ones stay');
  }
  ok('each caller asks its own questions and shows no more than the answers; no is absent, no network is an error');

  /* WHO SEES WHOM, AND WHOSE WORK: a candidate and a parent (link), a candidate with an account, an animator, a leader. */
  {
    const HOME = id(500), LEAD = id(501), HELP = id(502), CHAT = id(510), MINE = id(520);
    const blueprint = JSON.parse(await readFile(join(process.cwd(), 'src/app/groups/blueprints/confirmation-year.json'), 'utf8'));
    const doc = { view: null, group: { kind: 'group', blueprint, roles: { catechists: id(531), animators: id(532), candidates: id(533) }, links: {}, learns: 'candidates', things: {}, createdAt: '' } };
    const named = async (roleId, name) => ({ roleId, epoch: 1, nameSealed: await m.sealName(key, m.aad('area', 'member_name', `${HOME}.${roleId}`, m.Field.AreaMemberName, 1), name) });
    const sat = async (seatId, name, via) => ({ seatId, areaId: HOME, nameEpoch: 1, nameSealed: await m.sealName(key, m.seatNameAad(seatId), name), via, wrapPublicKey: null, epochs: [] });
    const member = (roleId, kind, ...capabilities) => ({ roleId, kind, wrapPublicKey: '', capabilities });
    const seats = [await sat(id(541), 'Cleo Verborgen', 'Kandydaci · Grupa'), await sat(MINE, 'Kaja Eigene', 'Kandydaci · Grupa'), await sat(id(543), 'Dario Verborgen', 'Kandydaci · Grupa'), await sat(id(544), 'Edda Leitfaden', 'Katecheci · Grupa'), await sat(id(545), 'Fritz Verborgen', 'Rodzice · Grupa')];
    const task = (n, ownerRoleId) => ({ taskId: id(n), areaId: HOME, ownerRoleId, kind: 'window', timeZone: 'UTC', startsAt: soon(1), windowMinutes: 60, everyMinutes: null, repeatKind: 'none', repeatEvery: 1, epoch: 1, titleSealed: '', notesSealed: null, occurrences: [{ at: soon(1), endsAt: soon(2), doneAt: null, skippedAt: null }], overdue: [], lastDoneAt: null, lastSettledAt: null });
    net = true;
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '').split('?')[0];
      const body = {
        [`/workspace/area/${HOME}/members`]: { areaId: HOME, members: [member(LEAD, 'person', 'admin', 'certify'), member(HELP, 'person', 'write'), member(person.id, 'person', 'read'), member(id(531), 'group', 'admin'), member(id(533), 'group', 'read')] },
        [`/workspace/area/${HOME}/names`]: { names: [await named(LEAD, 'Alma Leitfaden'), await named(HELP, 'Bodo Verborgen'), await named(person.id, 'Wanda Eigene'), await named(id(533), 'Kandydaci · Grupa')] },
        [`/area/${HOME}/key`]: { areaId: HOME, epoch: 1, key: m.toBase64Url(key) },
        [`/workspace/area/${HOME}/keys`]: { keys: [{ epoch: 1, roleId: person.id, sealedBlob: null, sealedHeld: m.toBase64Url(await m.seal(key, m.heldEpochAad(HOME, 1), key)) }] },
        '/workspace/chats': { chats: [{ chatId: CHAT, kind: 'area', areaId: HOME, seats: seats.length }] }, [`/workspace/chat/${CHAT}`]: { chatId: CHAT, seats, names: [] },
        '/links/chats': { chats: [{ chatId: CHAT, kind: 'area', areaId: HOME, joinable: true }] },
        [`/links/chat/${CHAT}`]: { chatId: CHAT, kind: 'area', areaId: HOME, seats, names: [await named(LEAD, 'Alma Leitfaden'), await named(HELP, 'Bodo Verborgen')] },
        '/seat/MADEUPSEAT/chats': { seatId: MINE, identity: null, chats: [{ chatId: CHAT }] },
        '/workspace/tasks': { now: soon(0), tasks: [task(551, LEAD), task(552, person.id), task(553, id(533))] }
      }[path];
      return new Response(JSON.stringify(body ?? { error: 'no' }), { status: body === undefined ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ring = { has: (r) => r === person.id, maySign: () => true, keyOf: () => key, wrapPrivate: async () => { throw new Error('no'); } };
    const own = { areaId: HOME, me: { ...me, ring } };
    const byAccount = (level, ...roles) => ({ ...account(level), ...own, me: { ...own.me, roles: [person, ...roles.map((x) => ({ id: x }))] } });
    const byLink = (role) => ({ ...link, ...own, held: { links: [], roles: [{ roleId: role, token: 'T', label: null, areas: [] }], areaKeys: new Map([[HOME, new Map([[1, key]])]]) } });
    /* Every text that is opened meanwhile. */
    const open = crypto.subtle.decrypt.bind(crypto.subtle);
    let read = [];
    crypto.subtle.decrypt = async (...x) => { const out = await open(...x); read.push(new TextDecoder().decode(out)); return out; };
    const see = async (caller) => { read = []; const who = await m.peopleOf(caller, doc, 'en'); return { names: who.people.map((p) => p.name), me: who.people.filter((p) => p.me).map((p) => p.name), counts: who.counts.map((c) => `${c.word}: ${c.count}`), many: m.howMany(who), opened: read.join('|') }; };
    const tasksOf = async (caller) => (await m.linesOf(m.thingSources().find((x) => x.id === 'tasks'), HOME, { signal: new AbortController().signal, caller, whole: true })).map((l) => l.key.slice(-3)).sort();

    assert.equal(m.NAMES_FOR, 'writers');
    store.setItem('recreatio:link:v1', JSON.stringify([{ token: m.toBase64Url(new Uint8Array(32).fill(7)), aim: null, label: null, at: 1 }]));
    const parent = await see(byLink(id(539)));
    m.remember('MADEUPSEAT', key);
    const candidate = await see(byLink(id(533)));
    store.removeItem('recreatio:link:v1');
    m.forgetSeat('MADEUPSEAT');
    const reads = await see(byAccount('read', id(533)));
    const animator = await see(byAccount('write', id(532))), leader = await see(byAccount('admin'));
    crypto.subtle.decrypt = open;
    assert.deepEqual([parent.names, parent.me, parent.counts], [['Alma Leitfaden', 'Edda Leitfaden'], [], ['Candidates: 3', 'null: 3']], 'a parent: who leads, and numbers');
    assert.deepEqual([candidate.names, candidate.me, candidate.counts], [['Alma Leitfaden', 'Edda Leitfaden', 'Kaja Eigene'], ['Kaja Eigene'], ['Candidates: 2', 'null: 3']], 'a candidate: themselves as well');
    assert.deepEqual([reads.names, reads.me, reads.counts], [['Alma Leitfaden', 'Edda Leitfaden', 'Wanda Eigene'], ['Wanda Eigene'], ['Candidates: 3', 'null: 2']]);
    for (const x of [parent, candidate, reads]) assert.ok(!x.opened.includes('Verborgen') && x.opened.includes('Alma'), 'no other name is even opened');
    assert.equal(parent.many, 8);
    for (const x of [animator, leader]) assert.ok(['Cleo', 'Dario', 'Bodo', 'Fritz', 'Alma'].every((n) => x.names.some((y) => y.startsWith(n))) && x.counts.length === 0, 'whoever helps or leads sees everybody');
    assert.deepEqual([await tasksOf(byLink(id(533))), await tasksOf(byLink(id(539))), await tasksOf(byAccount('read'))], [['553'], [], ['552']], 'theirs or of their position; not the work of others');
    assert.deepEqual([await tasksOf(byAccount('write')), await tasksOf(byAccount('admin'))], [['551', '552', '553'], ['551', '552', '553']]);
  }
  ok('names and tasks: a candidate and a parent see who leads, themselves and numbers; an animator and a leader see all');

  /* A GROUP THAT SAYS WHO SEES WHAT (0170): whoever agreed is there by name, the others are a number — as its description promises. */
  {
    const HOME = id(600), [YES, NAMELESS, LEADS, KID, SHY] = [601, 602, 603, 604, 605].map(id);
    const name = async (roleId, word) => ({ nameSealed: await m.sealName(key, m.aad('area', 'member_name', `${HOME}.${roleId}`, m.Field.AreaMemberName, 1), word), nameEpoch: 1 });
    const row = async (n, more) => ({ registrationId: id(n), seatId: null, roleId: null, me: false, agreed: true, leads: false, nameSealed: null, nameEpoch: null, shownSealed: null, shownEpoch: null, ...more });
    const food = JSON.stringify({ v: 1, shown: [{ id: id(1), label: 'What I like to sing', value: 'Alto' }, { id: 7, label: 'x', value: 'y' }] });
    const rows = [
      await row(621, { roleId: YES, ...await name(YES, 'Yara Offen'), shownSealed: m.toBase64Url(await m.sealText(key, m.shownAad(id(621)), food)), shownEpoch: 1 }),
      await row(622, { seatId: KID, nameSealed: await m.sealName(key, m.seatNameAad(KID), 'Kaja Platz'), nameEpoch: 1 }),
      await row(623, { roleId: NAMELESS }), await row(624, { roleId: LEADS, agreed: false, leads: true, ...await name(LEADS, 'Alma Leitfaden') })
    ];
    let described = true, features = { describe: true, enter: true }, mine = null, allNamed = true;
    const asks = [];
    net = true;
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '').split('?')[0];
      asks.push(path);
      const members = { areaId: HOME, total: 9, people: mine === null ? rows : [...rows, mine], leadersNamed: allNamed, nameFor: allNamed ? null : person.id };
      const body = {
        '/workspace/entry/features': features, ...(described ? { [`/area/${HOME}/entry/members`]: members, [`/seat/SEAT/entry/${HOME}/members`]: members } : {}),
        [`/workspace/area/${HOME}/members`]: { areaId: HOME, unnamed: 1, members: [{ roleId: LEADS, kind: 'person', wrapPublicKey: '', capabilities: ['admin'] }, { roleId: SHY, kind: 'person', wrapPublicKey: '', capabilities: ['read'] }] },
        [`/workspace/area/${HOME}/names`]: { names: [{ roleId: LEADS, epoch: 1, ...await name(LEADS, 'Alma Leitfaden') }, { roleId: SHY, epoch: 1, ...await name(SHY, 'Sina Verborgen') }] },
        [`/workspace/area/${HOME}/keys`]: { keys: [{ epoch: 1, roleId: person.id, sealedBlob: null, sealedHeld: m.toBase64Url(await m.seal(key, m.heldEpochAad(HOME, 1), key)) }] }
      }[path];
      return new Response(JSON.stringify(body ?? { error: 'no' }), { status: body === undefined ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ring = { has: (r) => r === person.id, maySign: () => true, keyOf: () => key, wrapPrivate: async () => { throw new Error('no'); } };
    const own = { areaId: HOME, key: async () => key, me: { ...me, ring, names: new Map([[person.id, 'Wanda Eigene']]) } };
    const none = { view: null, group: null };
    const see = async (caller) => { const who = await m.peopleOf(caller, none, 'en'); return { names: who.people.map((p) => p.name), agreed: who.agreed === true, me: who.people.filter((p) => p.me).map((p) => p.name), shown: who.people.flatMap((p) => p.shown ?? []).map((s) => `${s.label}: ${s.value}`), others: who.counts.reduce((n, c) => n + c.count, 0) + who.unnamed }; };

    const reads = await see({ ...account('read'), ...own });
    assert.deepEqual(reads, { names: ['Alma Leitfaden', 'Kaja Platz', 'Yara Offen'], agreed: true, me: [], shown: ['What I like to sing: Alto'], others: 6 }, 'whoever agreed by name, whoever leads, the others a number');
    assert.ok(!asks.includes(`/workspace/area/${HOME}/names`), 'the list of all names is not even asked for');
    mine = await row(625, { roleId: person.id, me: true, agreed: false });
    const withMe = await see({ ...account('read'), ...own });
    assert.deepEqual([withMe.me, withMe.others], [['Wanda Eigene'], 5], 'oneself is there without a yes, and is not counted among the others');
    mine = await row(625, { seatId: id(70), me: true, agreed: false });
    const place = await see({ ...seat, ...own });
    assert.deepEqual([place.names, place.me, place.others], [['Alma Leitfaden', 'Kaja Platz', 'Made-up', 'Yara Offen'], ['Made-up'], 5], 'a personal link sees the same');
    mine = null;
    const leads = await see({ ...account('admin'), ...own });
    assert.ok(leads.names.includes('Sina Verborgen') && leads.names.includes('Yara Offen') && leads.shown.length === 1, 'whoever leads keeps the longer list');
    const promise = async () => { const who = await m.peopleOf({ ...account('read'), ...own }, none, 'en'); return [who.leadersNamed, who.nameFor]; };
    const all = await promise();
    allNamed = false;
    assert.deepEqual([all, await promise()], [[true, null], [false, person.id]], 'whether the names of those who lead may be promised, and who is asked for theirs');
    described = false;
    assert.equal((await see({ ...account('read'), ...own })).agreed, false, 'a group without a description: as before');
  }
  ok('a group that says who sees what: names of those who agreed and what they show, for an account and a personal link alike; the others are a number');

  /* Letting in: who has a key already is no failure, nobody is renamed, and without a right it is no "is in". */
  {
    const signer = await crypto.subtle.generateKey({ name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const wrap = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
    const signKey = new Uint8Array(await crypto.subtle.exportKey('pkcs8', signer.privateKey));
    const LEADER = id(300), NEW = id(301), mineKey = crypto.getRandomValues(new Uint8Array(32));
    const ring = { has: (r) => r === LEADER, maySign: (r) => r === LEADER, signKey: async () => signKey, keyOf: () => mineKey, wrapPrivate: async () => { throw new Error('no'); } };
    const epochs = await Promise.all([1, 2].map(async (epoch) => ({ epoch, roleId: LEADER, sealedBlob: null, sealedHeld: m.toBase64Url(await m.seal(mineKey, m.heldEpochAad(AREA, epoch), key)) })));
    const run = async ({ has = [], right = false, named = false, name = 'Dorota Wzorcowa' }) => {
      const wrote = [];
      const list = [{ roleId: LEADER, kind: 'person', wrapPublicKey: '', capabilities: ['admin', 'certify'] }, ...(right ? [{ roleId: NEW, kind: 'person', wrapPublicKey: '', capabilities: ['read'] }] : [])];
      globalThis.fetch = async (url, init) => {
        const path = String(url), say = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
        const body = init?.body ? JSON.parse(init.body) : null;
        if (path.endsWith('/card')) return say({ roleId: NEW, kind: 'person', wrapPublicKey: m.toBase64Url(new Uint8Array(await crypto.subtle.exportKey('spki', wrap.publicKey))) });
        if (path.endsWith('/grant')) { if (has.includes(body.epoch)) return say({ error: 'has it' }, 409); wrote.push(`grant ${body.epoch} ${body.certificate.capability}`); return say({}); }
        if (path.endsWith('/hide')) { wrote.push('hide'); return say({ registrationId: id(41), hidden: true }); }
        if (path.endsWith('/names')) { if (body) { wrote.push('name'); return say({}); } return say({ names: named ? [{ roleId: NEW, nameSealed: 'x', epoch: 1 }] : [] }); }
        if (path.endsWith('/members')) return say({ areaId: AREA, members: list });
        if (/keys/.test(path) && !init?.body) return say({ keys: epochs });
        return say({}, 404);
      };
      const out = await m.letIn({ ...account('admin'), me: { ...me, ring } }, { registrationId: id(41), roleId: NEW, name, message: null, known: null, at: '' }, 'write').catch((e) => (e instanceof Error ? 'error' : 'odd'));
      return [out, ...wrote];
    };
    assert.deepEqual(await run({}), ['in', 'grant 1 write', 'grant 2 write', 'name', 'hide']);
    assert.deepEqual(await run({ has: [1, 2], right: true, named: true }), ['already', 'hide'], 'let in by somebody else meanwhile: only the request goes');
    assert.deepEqual(await run({ has: [1] }), ['in', 'grant 2 write', 'name', 'hide'], 'back after a while: the newer key is given');
    assert.deepEqual(await run({ named: true }), ['in', 'grant 1 write', 'grant 2 write', 'hide'], 'a name that is there stays');
    assert.deepEqual(await run({ has: [1, 2] }), ['error'], 'a key without a right is not "is in"; the request keeps waiting');
  }
  ok('letting in: twice is no failure, a name that is there stays, a key without a right is said');

  /* The form for asking is remembered but not in my list: deleted is one thing, out of my reach another. */
  {
    const world = (list, fields) => {
      const made = [];
      globalThis.fetch = async (url, init) => {
        const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '').split('?')[0];
        const said = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
        if (init?.method !== undefined && init.method !== 'GET') { made.push(path); return said({}); }
        if (path.endsWith('/import-keys')) return said({ keys: [{ kind: 'form', key: 'entrance-ask', refId: id(700) }] });
        if (path.endsWith('/profile')) return said({ profile: null, controller: {} });
        if (path === '/workspace/modules') return said({ modules: list });
        if (path.endsWith('/fields')) return fields === 200 ? said({ fields: [], design: null }) : said({ error: 'no' }, fields);
        return said({ error: 'no' }, 404);
      };
      return made;
    };
    world([formRow(700)], 200); assert.deepEqual([(await m.askingOf(AREA)).formId, (await m.askingOf(AREA)).open], [id(700), true]);
    for (const status of [403, 200]) {
      const made = world([], status); const found = await m.askingOf(AREA); assert.deepEqual([found.formId, found.open, found.lost], [id(700), false, true]);
      await assert.rejects(m.openAsking({ areaId: AREA, me }, found)); await assert.rejects(m.openAsking({ areaId: AREA, me }, { formId: null, open: false, controller: true })); assert.deepEqual(made, [], 'no second form');
    }
    world([], 404); assert.deepEqual([(await m.askingOf(AREA)).formId, (await m.askingOf(AREA)).lost], [null, undefined]);
    world([], 500); await assert.rejects(m.askingOf(AREA));
  }
  ok('asking: a remembered form that is not in the list is never followed by a second one, unless it is gone');

  globalThis.fetch = realFetch;

  /* The first page of a link. */
  const inv = (names, aim = null) => ({ aim, areas: names.map((name, i) => ({ areaId: id(400 + i), name, capability: 'read' })) });
  assert.equal(m.welcomeOf(inv(['Parish › Choir'])).straight, `#/moje/${id(400)}`);
  assert.equal(m.welcomeOf(inv(['Parish › Choir'], `moje/${id(400)}`)).straight, `#/moje/${id(400)}`);
  assert.equal(m.welcomeOf(inv(['A', 'B'])).straight, null, 'two groups: there is something to choose');
  assert.equal(m.welcomeOf(inv(['A'], 'parish/retreat')).straight, null, 'it leads to a page as well');
  assert.deepEqual([m.aimOfLink('parish/retreat'), m.aimOfLink('workspace/klasa/a/b'), m.aimOfLink('workspace/chat/x'), m.aimOfLink('mojemisto')].map((x) => [x.kind, x.account]), [['page', false], ['class', false], ['chat', true], ['page', false]]);
  assert.deepEqual([m.labelWords('Parents · Choir', [{ name: 'Choir' }]), m.labelWords('Choir', [{ name: 'Choir' }]), m.labelWords('For the coach', [{ name: 'Choir' }]), m.labelWords(null, [])], ['Parents', '', 'For the coach', '']);
  const T1 = m.toBase64Url(new Uint8Array(32).fill(5));
  m.markLinkEntered(T1);
  assert.equal(m.linkEntered(T1), false, 'only a link that is kept here');
  for (let i = 0; i < 2; i += 1) { m.keepLinkFromAddress(`#/dolacz/${T1}`); m.markLinkEntered(T1); }
  m.keepLinkFromAddress(`#/dolacz/${T1}/o-linku`);
  assert.ok(m.linkEntered(T1) && m.heldLinks().length === 1, 'opened again it is still known');
  store.removeItem('recreatio:link:v1');
  ok('the first page of a link: when it steps aside, where it leads, what it calls the people');

  /* 5 — the request */
  const pair = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
  const publicKey = m.toBase64Url(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey)));
  const priv = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const LINE = { fieldId: id(1), kind: 'line', isRequired: true };
  const values = await m.askValues({ publicKey, fields: [LINE, { fieldId: id(2), kind: 'text', isRequired: false }] }, '  Wanda Przykład ', 'Please let me in');
  assert.equal(values.length, 2);
  assert.ok(!JSON.stringify(values).includes('Wanda'), 'nothing is readable on the way');
  const opened = await Promise.all(values.map(async (v) => m.openText(await m.unwrapKey(priv, m.valueAad(v.fieldId), m.fromBase64Url(v.wrappedKey)), m.valueAad(v.fieldId), m.fromBase64Url(v.sealed))));
  assert.deepEqual(opened, ['Wanda Przykład', 'Please let me in']);
  assert.equal((await m.askValues({ publicKey, fields: [LINE] }, 'Wanda', 'lost')).length, 1, 'a message without a question for it is not sent');
  const doc = { view: { positions: [{ key: 'lead', roleId: id(5), name: 'Catechists', rights: 'lead' }, { key: 'kids', roleId: id(6), name: 'Candidates', rights: 'participant' }], people: [] }, group: null };
  const holds = (level, ...ids) => ({ ...account(level), me: { ...me, roles: ids.map((x) => ({ id: x })) } });
  assert.deepEqual([m.myWords(holds('admin', id(5), id(6)), doc, 'en'), m.myWords(holds('read', id(6)), doc, 'en')], [['Catechists'], ['Candidates']]);
  ok('a request opens only with the key of the intake; the words of the group say who one is');

  /* A public page must not carry this one. */
  const appSource = await readFile(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
  assert.ok(/const GroupSpace = lazy\(/.test(appSource) && !/^import .*groupspace/m.test(appSource), 'loaded when somebody comes');
  ok('the page is loaded only when somebody comes');

  /* -- In a browser ------------------------------------------------------------------------------------------ */
  if (process.env.NO_BROWSER === '1') console.log('  browser part skipped');
  else {
    assert.ok(findBrowser() !== null, 'a browser is there (or NO_BROWSER=1)');
    const page = await buildPage(workspace, 'groupHome', join(process.cwd(), 'scripts/harness/groupHome.tsx'), {
      lang: 'en', body: 'margin:0', alias: [[/\/intake$/, join(process.cwd(), 'scripts/harness/stubGroupIntake.ts')], [/\/core\/me$/, join(process.cwd(), 'scripts/harness/stubGroupMe.ts')], [/\/core\/ringOf$/, join(process.cwd(), 'scripts/harness/stubGroupKeys.ts')]]
    });
    b = await launch({ page, width: 390, height: 844, touch: true });
    const PARTS = {
      'participant-link': ['next', 'chat', 'learn', 'dates', 'people'], participant: ['next', 'chat', 'learn', 'dates', 'people', 'rest'], parent: ['next', 'chat', 'dates', 'people'],
      animator: ['next', 'todo', 'chat', 'learn', 'dates', 'people'], admin: ['next', 'todo', 'chat', 'learn', 'dates', 'people', 'rest'], empty: [], 'empty-lead': [], stranger: null, 'stranger-in': null
    };
    const look = `(() => {
      const show = (e) => e.getClientRects().length > 0;
      const dot = document.createElement('canvas'); dot.width = dot.height = 1;
      const pen = dot.getContext('2d', { willReadFrequently: true });
      const rgb = (v) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = v; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data]; };
      const part = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * part(c[0]) + 0.7152 * part(c[1]) + 0.0722 * part(c[2]);
      const back = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 250) return c; } return [255, 255, 255, 255]; };
      const weak = [];
      for (const e of document.querySelectorAll('.gs-page *')) {
        /* The kit has its own colours for type on a signpost and on the field; a disabled button may be faint. */
        if (!show(e) || e.closest('.tr-post, .tr-field, svg, :disabled') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '')) continue;
        const f = lum(rgb(getComputedStyle(e).color)), g = lum(back(e)), r = (Math.max(f, g) + 0.05) / (Math.min(f, g) + 0.05);
        if (r < 4.5) weak.push(e.className + ' ' + e.textContent.slice(0, 24) + ' ' + r.toFixed(2));
      }
      const pressed = [...document.querySelectorAll('.gs-page a, .gs-page button, .gs-page input, .gs-page textarea')].filter(show);
      return {
        wide: document.documentElement.scrollWidth, h1: document.querySelectorAll('h1').length,
        parts: [...document.querySelectorAll('[data-group-part]')].map((e) => e.dataset.groupPart),
        small: pressed.filter((e) => !e.matches('p a.wk-link') && e.getBoundingClientRect().height < 43.5).map((e) => (e.className || e.tagName) + ' ' + e.textContent.slice(0, 20)),
        nameless: pressed.filter((e) => (e.textContent + (e.getAttribute('aria-label') ?? '') + (e.labels?.[0]?.textContent ?? '')).trim() === '').length,
        lost: pressed.filter((e) => e.tabIndex < 0).length, lead: !!document.querySelector('[data-group-lead]'), weak, text: document.body.innerText, title: document.title
      };
    })()`;
    let seen = 0;
    const wrong = [];
    for (const [width, height, lang, mode] of [[320, 640, 'de', 'light'], [320, 640, 'pl', 'dark'], [390, 844, 'en', 'dark'], [390, 844, 'pl', 'light'], [1280, 860, 'en', 'light'], [1280, 860, 'de', 'dark']]) {
      await b.size(width, height, width < 700);
      for (const [who, parts] of Object.entries(PARTS)) {
        const leads = who === 'admin' || who === 'empty-lead';
        await b.open(`who=${who}&lang=${lang}&mode=${mode}`, 60);
        assert.ok(await b.until("!!document.querySelector('.gs-page')"), `${who} stands there`);
        if (leads) assert.ok(await b.until("!!document.querySelector('[data-lead-request]')"), `${who}: the request is there`);
        if (who === 'stranger-in') assert.ok(await b.until("!!document.querySelector('[data-group-ask=open]')"), 'a stranger with an account can ask');
        await b.sleep(120);
        const v = await b.eval(look);
        const say = (what) => wrong.push(`${who} ${width} ${lang} ${mode}: ${what}`);
        if (v.wide > width) say(`${v.wide} px wide`);
        if (v.h1 !== 1) say(`${v.h1} main headings`);
        if (v.small.length > 0) say(`too small to press: ${v.small.join(' | ')}`);
        if (v.weak.length > 0) say(`contrast: ${v.weak.join(' | ')}`);
        if (v.nameless > 0 || v.lost > 0) say(`${v.nameless} without a name, ${v.lost} out of reach of the keyboard`);
        if (parts !== null) {
          /* One column: in this very order. Two: the same parts. */
          const same = width < 960 ? v.parts.join() === parts.join() : [...v.parts].sort().join() === [...parts].sort().join();
          if (!same) say(`parts ${v.parts}`);
          if (v.lead !== leads) say('the strip of who leads');
          if (!v.text.includes('Confirmation group')) say('the name of the group');
        } else if (/Confirmation|Quiet Meadow|Alma|Beispiel|seven gifts/.test(v.text + v.title)) say(`a stranger reads: ${v.text}`);
        seen += 1;
      }
    }
    assert.deepEqual(wrong, []);
    ok(`${seen} first screens: parts, order, width, places to press, contrast, headings, names, keyboard`);

    await b.size(390, 844, true);
    const has = (sel, ms = 4000) => b.until(`!!document.querySelector(${JSON.stringify(sel)})`, ms);
    const open = async (query, sel) => { await b.open(query, 60); assert.ok(await has(sel), `${query}: ${sel}`); };
    await open('who=participant', '[data-group-talk]');
    assert.equal(await b.eval("document.querySelector('[data-group-talk]').textContent"), 'Answer, 3 new');
    assert.equal(await b.eval("document.querySelector('.tr-post-far').textContent"), 'in 5 days');
    await open('who=animator', '[data-group-reads]');
    assert.equal(await b.eval("document.querySelector('[data-group-talk]').textContent"), 'Read', 'no "answer" where writing would fail');
    await b.eval("document.querySelector('[role=checkbox]').click()");
    assert.ok(await b.until("document.querySelector('[role=checkbox]').getAttribute('aria-checked') === 'true'"));
    assert.deepEqual(await b.eval('window.__ticks'), [[1, true]]);
    ok('the conversation says what is possible; a tick is set');

    for (const [spot, want] of [['terminy', 'terminy'], ['osoby', 'osoby'], ['nauka', 'nauka'], ['nonsense', 'start']]) {
      await open(`who=participant&spot=${spot}`, '[data-spot]');
      assert.deepEqual(await b.eval("[document.querySelector('[data-spot]').dataset.spot, document.querySelectorAll('h1').length, document.documentElement.scrollWidth <= innerWidth]"), [want, 1, true]);
    }
    await open('who=empty&spot=osoby', '[data-spot]');
    assert.equal(await b.eval("document.querySelector('[data-spot]').dataset.spot"), 'start', 'a page that is not there is the start');
    for (const who of ['parent', 'participant-link']) {
      for (const spot of ['start', 'osoby']) {
        await open(`who=${who}&spot=${spot}`, '[data-group-counts]');
        const text = await b.eval("document.body.innerText");
        assert.ok(/Candidates\s+14/.test(text) && !/Bruno|Cleo/.test(text), `${who}, ${spot}: a number and no names: ${text}`);
      }
      assert.ok(await has('[data-group-numbers-only]'));
    }
    for (const [named, want] of [['1', 'numbersAgreed'], ['0', 'numbersAllowed']]) {
      await open(`who=participant&spot=osoby&named=${named}`, '[data-group-numbers-only=agreed]');
      assert.equal(await b.eval("document.querySelector('[data-group-numbers-only]').textContent"), (JSON.parse(await readFile('src/locales/en/groupHome.json', 'utf8'))).people[want], 'the names of those who lead are promised only when they are there');
    }
    await open('who=admin&named=0', '[data-leader-name]');
    await open('who=admin&named=1', '[data-group-lead]');
    assert.equal(await b.eval("!!document.querySelector('[data-leader-name]')"), false, 'whoever leads is asked for their name only while it is missing');
    await open('who=animator&spot=osoby', '.gs-people');
    assert.ok(await b.eval("document.body.innerText.includes('Bruno') && !document.querySelector('[data-group-counts]')"));
    ok('the pages inside, and a page that is not there');

    await open('who=away', '[data-group-away] button');
    assert.ok(await b.eval("document.body.innerText.includes('No connection')"));
    await open('who=empty&part=off', '[data-group-missing]');
    assert.equal(await b.eval("document.body.innerText.includes('Nothing has been put here')"), false, 'a part that failed is not an empty group');
    ok('no connection and a missing part are said, never shown as nothing');

    await open('who=admin', '[data-lead-share]');
    await b.eval("document.querySelector('[data-lead-share]').click()");
    assert.ok(await has('[data-lead-sharing] [data-qr-open]'));
    assert.ok(await b.eval("document.querySelector('[data-lead-sharing] input').value.endsWith('#/moje/0a1b2c3d-0000-4000-8000-0000000000a1')"), 'the address of this group');
    assert.ok(await has('[data-ask-close]'), 'asking is open and can be closed');
    assert.ok(await has('[data-request-open]'));
    await b.eval("document.querySelector('[data-request-open]').click()");
    assert.ok(await has('[data-let-in]'));
    assert.equal(await b.eval("window.__asked.filter((a) => !a.startsWith('GET')).length"), 0, 'the first press changes nothing');
    assert.ok(await b.eval("document.querySelector('[data-lead-request]').innerText.includes('Dorota Wzorcowa') && document.querySelector('[data-lead-request]').innerText.includes('I sing with you')"));
    assert.ok(await has('[data-request-typed]'), 'the name is a claim, and that is said');
    await open('who=admin&keyless=1', '[data-request-aside]');
    assert.equal(await b.eval("!!document.querySelector('[data-request-open]')"), false, 'nobody is let in whose name cannot be read');
    ok('the leader: share, the request with its name, nothing before the second press, nobody let in unread');

    await open('who=switch', '[data-switch=first] p');
    assert.ok(await b.eval("document.body.innerText.includes('Only for the first one')"));
    await b.eval('window.__second = true; window.__again()');
    assert.ok(await has('[data-switch=second]'));
    assert.equal(await b.eval("document.body.innerText.includes('Only for the first one')"), false, 'what was opened for one account is gone when another stands there');
    ok('another account in the same tab sees nothing of the one before, also while its own answers are missing');

    /* The first page of a link. */
    const LINKS = [
      ['who=link-guest', '[data-link-enter]'], ['who=link-guest&groups=2&once=1', '[data-link-enter]'], ['who=link-guest&aim=made-up/retreat', '[data-link-aim=page]'], ['who=link-guest&aim=workspace/chat/x', '[data-link-aim=chat]'],
      ['who=link-guest&state=expired', '[data-link-dead=expired]'], ['who=link-guest&state=used', '[data-link-dead=used]'], ['who=link-guest&state=revoked', '[data-link-dead=revoked]'], ['who=link-guest&state=none', '[data-link-page=none]'],
      ['who=link-guest&controller=none', '[data-link-enter]'], ['who=link-in', '[data-link-join]'], ['who=link-in&along=1&may=admin', '[data-link-along]'], ['who=link-in&aim=made-up/retreat', '[data-link-aim=page]'], ['who=link-joined&groups=2', '[data-link-page=joined]'], ['who=link-joined&about=1', '[data-link-page=joined]']
    ];
    for (const [width, height, lang, mode] of [[320, 640, 'de', 'light'], [390, 844, 'pl', 'dark'], [1280, 860, 'en', 'light'], [1280, 860, 'de', 'dark']]) {
      await b.size(width, height, width < 700);
      for (const [query, sel] of LINKS) {
        await open(`${query}&lang=${lang}&mode=${mode}`, sel);
        await b.eval("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
        await b.sleep(80);
        const v = await b.eval(look);
        const say = (what) => wrong.push(`${query} ${width} ${lang} ${mode}: ${what}`);
        if (v.wide > width) say(`${v.wide} px wide`);
        if (v.h1 !== 1) say(`${v.h1} main headings`);
        if (v.small.length > 0) say(`too small to press: ${v.small.join(' | ')}`);
        if (v.weak.length > 0) say(`contrast: ${v.weak.join(' | ')}`);
        if (v.nameless > 0 || v.lost > 0) say('a place without a name or out of reach');
        if (/undefined|null|welcome\./.test(v.text)) say(v.text);
        if (!query.includes('state=none') && !v.text.includes('Quiet Office') && !query.includes('controller=none')) say('who answers for the data');
        if (/heldlink/.test(await b.eval('document.body.innerHTML'))) say('the bar says it once more');
        /* `/links/keys` only reads: its proofs travel in the body. */
        const wrote = await b.eval("window.__asked.filter((a) => !a.startsWith('GET') && !a.endsWith('/links/keys'))");
        if (wrote.length > 0) say(`sent by itself: ${wrote}`);
      }
    }
    assert.deepEqual(wrong, []);
    await b.size(390, 844, true);
    await open('who=link-guest', '[data-link-enter] a');
    assert.deepEqual(await b.eval("[document.querySelector('h1').textContent, document.querySelector('[data-link-for]').textContent, document.querySelectorAll('.tr-post').length, document.querySelector('[data-link-enter] a').getAttribute('href')]"),
      ['Confirmation group', 'Invitation for: Parents.', 1, '#/moje/0a1b2c3d-0000-4000-8000-0000000000a1'], 'the name of the group, for whom, one way in, no secret in it');
    assert.equal(await b.eval("location.hash.startsWith('#/dolacz/')"), true, 'the first time the page stays');
    await b.eval("document.querySelector('[data-link-enter] a').click()");
    await open('who=link-guest&again=1', '.gs-page');
    assert.ok(await b.until("location.hash === '#/moje/0a1b2c3d-0000-4000-8000-0000000000a1'"), 'opened again: straight in');
    await open('who=link-guest&about=1', '[data-link-page=welcome] [data-link-controller]');
    await open('who=link-guest&groups=2', '[data-link-enter]');
    await open('who=link-guest&state=expired', '[data-link-dead=expired]');
    await b.eval('localStorage.clear()');
    await open('who=link-joined', '.gs-page');
    assert.ok(await b.until("location.hash.startsWith('#/moje/')"), 'in the account already: straight in');
    await open('who=link-in', '[data-link-join]');
    assert.equal(await b.eval("location.hash.startsWith('#/dolacz/') && document.querySelectorAll('[data-link-join] option').length === 2 && !!document.querySelector('[data-join-leaders-see]') && document.querySelectorAll('[data-link-enter]').length === 0"), true, 'signed in: it asks, and as whom');
    await open('who=link-in&along=1', '[data-link-join]');
    assert.equal(await b.eval("(() => { const say = document.querySelector('[data-link-join] [data-link-along]'), go = document.querySelector('[data-link-join] button[type=submit]'); return !!say && !!(say.compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING); })()"), true, 'a group that is in another one: read before the link is taken');
    await open('who=link-in', '[data-link-join]');
    assert.equal(await b.eval("document.querySelectorAll('[data-link-along]').length"), 0, 'and nothing of it for any other link');
    ok('the first page of a link: one way in, asks before an account gets it, steps aside once it is known, says what a dead link needs');

    await open('who=stranger-in', '[data-ask-send]');
    assert.equal(await b.eval("document.querySelector('[data-ask-name]').value"), 'Wanda Przykład');
    await b.eval("document.querySelector('[data-ask-send]').click()");
    assert.ok(await has('[data-group-ask=waiting]'));
    const sent = await b.eval('window.__sent');
    assert.ok(sent.length === 1 && !sent[0].includes('Wanda') && JSON.parse(sent[0]).values.length === 1, 'sent once, sealed');
    /* Let in while the tab is open: coming back to it is enough, and flicking to and fro asks only once. */
    const flick = "document.dispatchEvent(new Event('visibilitychange'))";
    const askedNow = "window.__asked.filter((a) => a.startsWith('GET') && a.endsWith('/ask')).length";
    const before = await b.eval(askedNow);
    await b.eval(flick);
    assert.equal(await b.eval(askedNow), before, 'not twice in ten seconds');
    await b.eval("{ const now = Date.now; const at = now() + 60000; Date.now = () => at; }");
    await b.eval(flick); await b.sleep(80); await b.eval(flick); await b.sleep(80);
    assert.deepEqual([await b.eval(askedNow), await b.eval("window.__asked.includes('entrance again')")], [before + 1, false], 'it still waits');
    await b.eval("{ window.__answered = true; const at = Date.now() + 60000; Date.now = () => at; }");
    await b.eval(flick);
    assert.ok(await b.until("window.__asked.includes('entrance again')"), 'the page opens by itself');
    await open('who=stranger-in&ask=none', '[data-group-ask=none]');
    ok('a stranger asks once, sealed; where no asking is open, the page says so');
  }
  console.log('app-group-home-check: all passed');
} finally {
  await b?.close?.();
  await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
}
process.exit(0);
