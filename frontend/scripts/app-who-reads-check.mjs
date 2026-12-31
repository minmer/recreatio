/**
 * 2026-12-25 — package 6 (People & Groups): WHO READS THIS, „OSOBY", CTRL K AND THE MENU, measured without browser or
 * service. Every name and id below is made up.
 *
 *   1. The one line (joint 7): „Only you", „Everyone, because … is public", „The N people of …", roles whose people
 *      only their leader sees; who may only let others in does not read; seats read along or see only their own.
 *   2. The chain: public first, people by level, then roles (with who holds them), then the personal links.
 *   3. „Can she read this?" — yes because member / role / public / personal link; only her own entry; perhaps;
 *      no because the invitation is missing; no account; the own space; soon public; cannot tell.
 *   4. The facts from the service's answers (members, holders, history with since and by whom).
 *   5. „Osoby": each entry once, people joined as the same person in one row, a group's name before the address
 *      book's, the search finds names, groups and the words of the notes (only when someone keeps them).
 *   6. Ctrl K (joint 8): sources in their order, a slow or failing source is left out, people open their window,
 *      each appointment once (its next time, else its last), the notes are never a source.
 *   7. The menu: only what someone has, the parish block named from what is in it.
 *   8. A conversation: its settings say who reads it; one conversation with a person from a form names that person
 *      and adds nobody (that happens in the group, which it says); the group's own conversation still adds people,
 *      with the chat code folded away. Every person there, and the name in the head of a conversation with one person,
 *      opens the person's window.
 *   9. The words: the new texts and the menu say neither area, key nor certificate — in en, de and pl.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-who-reads-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { besideWords, readersWords, readerCount, readersChain, canRead, verdictWords, wordsText, factsOf } from '${app}people/whoReads';
export { mergePeople, filterPeople, fromWords, lineOf, registerPersonLines, personLines } from '${app}people/peopleList';
export { personEntry } from '${app}people/peopleSearch';
export { appointmentHits } from '${app}calendar/calendarSearch';
export { registerSearch, searchSources, askSources } from '${app}shell/searchSources';
export { hasOf, parishName } from '${app}shell/navHas';
export { tIn } from '${app}core/i18n';
export { ChatSettings } from '${app}chat/ChatSettings';
export { ChatHeader } from '${app}chat/ChatKit';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);

const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});

const ok = (what) => console.log(`  ok  ${what}`);
let fetches = 0;
globalThis.fetch = async () => { fetches += 1; throw new Error('no service in this check'); };
globalThis.window ??= { location: { origin: 'https://example.org', protocol: 'https:', hostname: 'example.org', host: 'example.org', pathname: '/', hash: '', search: '' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true };

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LANGS = ['en', 'de', 'pl'];

try {
  const m = await import(pathToFileURL(out).href);
  const said = (words, lang = 'en') => m.wordsText(words, (k, v) => m.tIn(lang, k, v));
  const sayable = (words) => { for (const lang of LANGS) { const text = said(words, lang); assert.ok(!text.startsWith('whoReads.'), `${words.key} has no ${lang} text`); assert.ok(!/\{[a-z]+\}/i.test(text), `${words.key} (${lang}) left a placeholder: ${text}`); } };

  const person = (n, how = 'read', extra = {}) => ({ id: id(n), kind: 'person', name: `Person ${n}`, how, you: false, since: null, byName: null, holders: null, ...extra });
  const role = (n, holders, how = 'read', extra = {}) => ({ id: id(n), kind: 'role', name: `Role ${n}`, how, you: false, since: null, byName: null, holders, ...extra });
  const holder = (n, kind = 'person', extra = {}) => ({ id: id(n), kind, name: `Holder ${n}`, you: false, since: null, ...extra });
  const facts = (over = {}) => ({ areaId: id(900), name: 'Chór', personal: false, open: 'none', openWaiting: false, seatLevel: 'own', seats: [], members: [], dates: false, ...over });

  /* -- 1. The one line ------------------------------------------------------------------------------------------ */
  console.log('1. the one line');
  assert.equal(m.readersWords(facts({ personal: true })).key, 'whoReads.line.onlyYou');
  assert.equal(m.readersWords(facts({ members: [person(1, 'admin', { you: true })] })).key, 'whoReads.line.onlyYou');
  ok('the own space, and a group with only me in it: „Only you"');
  const besides = (more) => m.besideWords(facts({ members: [person(1, 'admin', { you: true })], guests: [{ classes: ['7b'] }, { classes: ['7b', null] }, { classes: [] }], ...more }));
  assert.deepEqual(besides({}), ['The class 7b opens a world of this group.', 'A class opens a world of this group.']);
  assert.deepEqual([besides({ personal: true }), besides({ open: 'read' }), besides({ guests: undefined })], [[], [], []]);
  ok('a class that opens a world here without belonging is named beside the line, each once; not where everyone reads anyway');
  assert.equal(m.readersWords(facts({ open: 'read' })).key, 'whoReads.line.public');
  assert.equal(m.readersWords(facts({ open: 'read', openWaiting: true })).key, 'whoReads.line.publicSoon');
  ok('public, and public by choice but not yet open');
  const fourteen = facts({ members: [person(1, 'admin', { you: true }), ...Array.from({ length: 13 }, (_, i) => person(10 + i))] });
  const line = m.readersWords(fourteen);
  assert.equal(line.key, 'whoReads.line.group');
  assert.equal(line.values.count, 14);
  assert.equal(said(line), 'The 14 people of Chór, because it lies in this group');
  assert.match(said(line, 'pl'), /^14 osób z grupy „Chór”/);
  ok('„The 14 people of Chór, because it lies in this group" (and „14 osób z grupy „Chór”")');
  const hidden = facts({ members: [person(1, 'admin', { you: true }), person(2), role(3, null), role(4, null)] });
  assert.deepEqual([m.readersWords(hidden).key, m.readersWords(hidden).values.count, m.readersWords(hidden).values.roles], ['whoReads.line.groupRoles', 2, 2]);
  assert.equal(m.readersWords(facts({ members: [role(3, null)] })).key, 'whoReads.line.rolesOnly');
  ok('roles whose people only their leader sees are counted as roles, not as people');
  const led = facts({ members: [person(1, 'admin', { you: true }), role(3, [holder(5), holder(6), holder(1, 'person', { you: true })])] });
  assert.deepEqual([m.readersWords(led).key, m.readersWords(led).values.count], ['whoReads.line.group', 3]);
  ok('the people behind a role I lead are counted as people — me once');
  assert.equal(m.readerCount(facts({ members: [person(1, 'admin', { you: true }), person(2, 'certify')] })).onlyYou, true);
  ok('who may only let others in does not read');
  assert.equal(m.readerCount(facts({ members: [person(2)], seats: [id(70), id(71)], seatLevel: 'read' })).people, 3);
  assert.equal(m.readerCount(facts({ members: [person(2)], seats: [id(70), id(71)], seatLevel: 'own' })).people, 1);
  ok('personal links read along when the group lets them, else they see only their own entry');
  assert.equal(m.readersWords(facts({ members: null })).key, 'whoReads.line.groupUnknown');
  assert.equal(m.readersWords(facts({ members: [] })).key, 'whoReads.line.nobody');
  for (const f of [facts({ personal: true }), facts({ open: 'read' }), facts({ open: 'write', openWaiting: true }), fourteen, hidden, facts({ members: [role(3, null)] }), facts({ members: null }), facts({ members: [] }), facts({ name: null, members: [person(2)] })]) sayable(m.readersWords(f));
  ok('every line has its words in en, de and pl, nothing left unfilled (also for a group without a name)');

  /* -- 2. The chain ---------------------------------------------------------------------------------------------- */
  console.log('2. the chain');
  const chain = m.readersChain(facts({ open: 'read', seats: [id(70)], seatLevel: 'read', members: [role(3, null, 'write'), person(2, 'read'), person(1, 'admin')] }));
  assert.deepEqual(chain.map((r) => r.kind === 'member' ? `${r.member.kind}:${r.member.how}` : r.kind), ['public', 'person:admin', 'person:read', 'role:write', 'seats']);
  assert.equal(chain.at(-1).reads, true);
  assert.deepEqual(m.readersChain(facts({ personal: true })), []);
  ok('public first, people by level, then roles, then the personal links; the own space has no chain');

  /* -- 3. Can she read this? -------------------------------------------------------------------------------------- */
  console.log('3. can she read this?');
  const ref = (kind, n) => ({ kind, id: id(n) });
  const group = facts({ seats: [id(70)], seatLevel: 'own', members: [person(1, 'admin', { you: true }), person(2, 'write', { since: '2026-03-01T10:00:00Z', byName: 'Person 1' }), role(3, [holder(5)]), role(4, null)] });
  const verdict = (f, refs) => m.canRead(f, refs);
  assert.deepEqual([verdict(group, [ref('person', 2)]).answer, verdict(group, [ref('person', 2)]).why], ['yes', 'member']);
  assert.deepEqual([verdict(group, [ref('person', 5)]).answer, verdict(group, [ref('person', 5)]).why, verdict(group, [ref('person', 5)]).member.name], ['yes', 'role', 'Role 3']);
  assert.equal(verdict(group, [ref('seat', 70)]).answer, 'own');
  assert.deepEqual([verdict({ ...group, seatLevel: 'read' }, [ref('seat', 70)]).answer, verdict({ ...group, seatLevel: 'read' }, [ref('seat', 70)]).why], ['yes', 'seat']);
  assert.deepEqual(verdict(group, [ref('person', 9)]), { answer: 'maybe', roles: ['Role 4'] });
  const noHidden = { ...group, members: group.members.filter((x) => x.holders !== null || x.kind === 'person') };
  assert.deepEqual(verdict(noHidden, [ref('person', 9)]), { answer: 'no', why: 'missing', roles: ['Role 3'] });
  assert.deepEqual(verdict(group, [ref('contact', 9)]), { answer: 'no', why: 'noAccount' });
  assert.deepEqual(verdict(group, [ref('contact', 9), ref('person', 2)]).why, 'member');
  ok('member, role by its people, own entry only, a personal link that reads, perhaps, missing, no account; joined entries count together');
  assert.deepEqual(verdict(facts({ personal: true, members: [person(1, 'admin', { you: true })] }), [ref('person', 2)]), { answer: 'no', why: 'personal' });
  assert.deepEqual(verdict(facts({ open: 'read' }), [ref('contact', 9)]), { answer: 'yes', why: 'public' });
  assert.equal(verdict(facts({ open: 'read', openWaiting: true }), [ref('person', 9)]).answer, 'soon');
  assert.equal(verdict(facts({ members: null }), [ref('person', 9)]).answer, 'unknown');
  assert.equal(verdict(facts({ members: [person(2, 'certify')] }), [ref('person', 2)]).answer, 'no');
  ok('the own space, public, soon public, cannot tell; who may only let others in does not read');
  const all = [verdict(group, [ref('person', 2)]), verdict(group, [ref('person', 5)]), verdict(group, [ref('seat', 70)]), verdict({ ...group, seatLevel: 'read' }, [ref('seat', 70)]),
    verdict(group, [ref('person', 9)]), verdict(noHidden, [ref('person', 9)]), verdict(facts({ members: [person(2)] }), [ref('person', 9)]), verdict(group, [ref('contact', 9)]),
    verdict(facts({ personal: true }), [ref('person', 2)]), verdict(facts({ open: 'read' }), [ref('person', 9)]), verdict(facts({ open: 'read', openWaiting: true }), [ref('person', 9)]),
    verdict(facts({ members: null }), [ref('person', 9)])];
  for (const v of all) sayable(m.verdictWords(v, group, 'Anna'));
  for (const how of ['read', 'write', 'admin', 'certify']) sayable(m.verdictWords({ answer: 'yes', why: 'member', member: person(2, how) }, group, 'Anna'));
  assert.equal(said(m.verdictWords(verdict(noHidden, [ref('person', 9)]), noHidden, 'Anna')), 'No, because Anna is not a member of Chór and holds none of its roles (Role 3). Missing: an invitation into Chór, or one of these roles.');
  ok('every answer says why, in en, de and pl — „No, because … Missing: …"');

  /* -- 4. The facts from the service's answers --------------------------------------------------------------------- */
  console.log('4. the facts');
  const area = { areaId: id(900), name: 'Chór', personal: false, publicLevel: 'read', seatLevel: 'read', publishedEpochs: 0 };
  const members = [
    { roleId: id(1).toUpperCase(), kind: 'person', wrapPublicKey: 'x', capabilities: ['admin', 'certify'] },
    { roleId: id(2), kind: 'account', wrapPublicKey: 'x', capabilities: ['write'] },
    { roleId: id(3), kind: 'role', wrapPublicKey: 'x', capabilities: ['read'] },
    { roleId: id(4), kind: 'group', wrapPublicKey: 'x', capabilities: ['read'] }
  ];
  const got = m.factsOf({ area, areaId: id(900), members, names: new Map([[id(1), 'Me'], [id(2), 'Anna'], [id(8), 'Jan']]), mine: new Set([id(1)]),
    holders: new Map([[id(3), [holder(5)]]]), seats: [id(70)], joined: new Map([[id(2), { at: '2026-03-01T10:00:00Z', by: id(8) }]]) });
  assert.deepEqual(got.members.map((x) => `${x.kind}:${x.how}:${x.you}:${x.holders === null ? 'hidden' : x.holders.length}`), ['person:admin:true:hidden', 'person:write:false:hidden', 'role:read:false:1', 'role:read:false:hidden']);
  assert.deepEqual([got.members[1].name, got.members[1].since, got.members[1].byName, got.dates], ['Anna', '2026-03-01T10:00:00Z', 'Jan', true]);
  assert.deepEqual([got.open, got.openWaiting, got.seatLevel, got.members[0].id], ['read', true, 'read', id(1)]);
  assert.equal(m.factsOf({ area, areaId: id(900), members: null, names: new Map(), mine: new Set(), holders: new Map(), seats: [], joined: null }).members, null);
  ok('levels, persons and roles, whose people only a leader sees, since when and by whom, public but not yet open');

  /* -- 5. Osoby --------------------------------------------------------------------------------------------------- */
  console.log('5. „Osoby"');
  const found = [
    { ref: { kind: 'contact', id: id(31) }, name: 'Ania (phone)', from: { kind: 'contact' }, areaId: null },
    { ref: { kind: 'person', id: id(32) }, name: 'Anna Nowak', from: { kind: 'member', group: 'Chór' }, areaId: id(900) },
    { ref: { kind: 'person', id: id(32) }, name: 'Anna Nowak', from: { kind: 'role', name: 'Animators' }, areaId: null },
    { ref: { kind: 'seat', id: id(33) }, name: 'Bartek', from: { kind: 'seat', group: 'Class 3b' }, areaId: id(901) },
    { ref: { kind: 'contact', id: id(34) }, name: 'Celina', from: { kind: 'contact' }, areaId: null }
  ];
  const pairs = [{ a: `contact:${id(31)}`, b: `person:${id(32)}`, verdict: 'same' }, { a: `contact:${id(34)}`, b: `seat:${id(33)}`, verdict: 'different' }];
  const rows = m.mergePeople(found, pairs, 'en');
  assert.deepEqual(rows.map((r) => r.name), ['Anna Nowak', 'Bartek', 'Celina']);
  assert.equal(rows[0].refs.length, 2);
  assert.deepEqual(rows[0].from.map((f) => f.kind).sort(), ['contact', 'member', 'role']);
  ok('each entry once; joined as the same person: one row with both entries; „different" stays apart; a group\'s name first');
  assert.equal(m.fromWords(rows[0].from), 'Address book · In Chór · Role “Animators”');
  assert.deepEqual(m.filterPeople(rows, 'chor').map((r) => r.name), ['Anna Nowak']);
  assert.deepEqual(m.filterPeople(rows, 'class 3B').map((r) => r.name), ['Bartek']);
  assert.deepEqual(m.filterPeople(rows, 'célina').map((r) => r.name), ['Celina']);
  assert.deepEqual(m.filterPeople(rows, 'guitar').length, 0);
  const words = new Map([[`seat:${id(33)}`, 'plays the guitar, comes on Fridays']]);
  assert.deepEqual(m.filterPeople(rows, 'guitar fridays', words).map((r) => r.name), ['Bartek']);
  assert.equal(m.lineOf(rows[1], new Map([[`seat:${id(33)}`, ' plays the guitar ']])), 'plays the guitar');
  ok('the search finds names, groups, roles, without accents — and the words of the notes only when they are given');
  assert.deepEqual([...(await m.personLines()).lines], []);
  const off = m.registerPersonLines(async () => ({ lines: new Map([['x', 'y']]), words: new Map() }));
  assert.equal((await m.personLines()).lines.get('x'), 'y');
  off();
  assert.equal((await m.personLines()).lines.size, 0);
  ok('without someone who keeps notes about people the rows have no line; whoever keeps them gives the lines');

  /* -- 6. Ctrl K ----------------------------------------------------------------------------------------------------- */
  console.log('6. Ctrl K');
  const e = (n) => ({ id: `t:${n}`, label: `Thing ${n}`, kind: 'Test', href: '#/' });
  const gone = [m.registerSearch({ id: 'zz-late', order: 99, load: async () => [e('late')] }),
    m.registerSearch({ id: 'zz-slow', order: 5, load: () => new Promise((r) => setTimeout(() => r([e('slow')]), 400)) }),
    m.registerSearch({ id: 'zz-fails', order: 6, load: async () => { throw new Error('down'); } }),
    m.registerSearch({ id: 'zz-early', order: 1, load: async () => [e('early')] })];
  assert.deepEqual(m.searchSources().filter((s) => s.id.startsWith('zz-')).map((s) => s.id), ['zz-early', 'zz-slow', 'zz-fails', 'zz-late']);
  assert.deepEqual((await m.askSources('thing', 100)).map((x) => x.id).filter((x) => x.startsWith('t:')), ['t:early', 't:late']);
  assert.deepEqual(await m.askSources('  '), []);
  for (const g of gone) g();
  assert.equal(m.searchSources().some((s) => s.id.startsWith('zz-')), false);
  ok('sources in their order; a slow or failing one is left out; nothing is asked for an empty field');
  const hit = m.personEntry(rows[0]);
  assert.equal(hit.href, `#/workspace/people/${encodeURIComponent(rows[0].key)}`);
  assert.equal(hit.kind, 'Person');
  ok('a person opens through „Osoby", which opens the window');
  const now = new Date('2026-12-25T12:00:00Z');
  const occ = (item, at, status = 'planned') => ({ occurrence: { itemId: item, startsAt: at, allDay: false, status }, title: `Meeting ${item}` });
  const hits = m.appointmentHits([occ('a', '2026-12-20T10:00:00Z'), occ('a', '2027-01-03T10:00:00Z'), occ('a', '2026-12-27T10:00:00Z'), occ('b', '2026-12-01T10:00:00Z'), occ('b', '2026-12-10T10:00:00Z'), occ('c', '2026-12-30T10:00:00Z', 'cancelled')], now);
  assert.deepEqual(hits.map((h) => `${h.id}@${h.href.split('/').at(-1)}`), ['event:a@2026-12-27', 'event:b@2026-12-10']);
  ok('each appointment once: its next time, else its last; a cancelled one is not found');
  const all6 = await readFile(join(process.cwd(), 'src/app/shell/searchSourcesAll.ts'), 'utf8');
  const sourceFiles = [...all6.matchAll(/import '([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(sourceFiles, ['../people/peopleSearch', '../calendar/calendarSearch']);
  const peopleSearch = await readFile(join(process.cwd(), 'src/app/people/peopleSearch.ts'), 'utf8');
  assert.ok(!/personLines|openNotes|words/.test(peopleSearch.replace(/\/\*[\s\S]*?\*\//g, '')), 'the people source must not search the notes');
  ok('the notes are never a source: only people (names, where from) and appointments are registered');

  /* -- 7. The menu --------------------------------------------------------------------------------------------------- */
  console.log('7. the menu');
  const none = { calendars: [], resources: 0, bookingsWaiting: 0, registers: 0, modules: [], formsNew: 0, desk: { pages: [], open: [] } };
  assert.deepEqual(m.hasOf(none), { masses: false, bookings: false, registry: false, forms: false, pages: false });
  const parish = m.hasOf({ ...none, calendars: [{ itemKind: 'mass' }], registers: 1, resources: 2, modules: [{ kind: 'form' }], desk: { pages: [{ aliasOf: null }], open: [] } });
  assert.deepEqual(parish, { masses: true, bookings: true, registry: true, forms: true, pages: true });
  assert.equal(m.hasOf({ ...none, calendars: [{ itemKind: 'mass', archived: true }, { itemKind: 'appointment' }] }).masses, false);
  assert.equal(m.hasOf({ ...none, desk: { pages: [{ aliasOf: 'x' }], open: [] } }).pages, false);
  assert.equal(m.hasOf({ ...none, desk: { pages: [], open: [{}] } }).pages, true);
  assert.equal(m.hasOf({ ...none, registers: -1 }).registry, true, 'a service that does not know the registers yet: the register stays in the menu');
  ok('only what someone has: services, something to book, a register, forms, pages led or worked on');
  const n = (place, label) => ({ place, label });
  assert.deepEqual(m.parishName([n('masses', 'Masses'), n('forms', 'Forms')]), { key: 'shell.nav.block.parish' });
  assert.deepEqual(m.parishName([n('registry', 'Registry')]), { key: 'shell.nav.block.parish' });
  assert.deepEqual(m.parishName([n('bookings', 'Bookings'), n('forms', 'Forms'), n('pages', 'Pages')]), { key: 'shell.nav.block.office' });
  assert.deepEqual(m.parishName([n('forms', 'Forms'), n('pages', 'Pages')]), { key: 'shell.nav.block.pair', a: 'Forms', b: 'Pages' });
  assert.equal(m.parishName([n('forms', 'Forms')]), null);
  assert.equal(m.tIn('en', 'shell.nav.block.pair', { a: 'Forms', b: 'Pages' }), 'Forms and pages'.replace('pages', 'Pages'));
  ok('the block takes its name from what is in it: a parish, an office, „Forms and Pages", or no heading for one thing');
  const frame = await readFile(join(process.cwd(), 'src/app/shell/WorkspaceFrame.tsx'), 'utf8');
  for (const place of ['people', 'areas', 'home', 'calendar', 'chat', 'sms', 'sprawy']) assert.ok(frame.includes(`entry('${place}'`), `the menu lost ${place}`);
  for (const place of ['wspolnoty', 'roles']) assert.ok(!frame.includes(`entry('${place}'`), `${place} is replaced by Groups in the menu`);
  assert.match(frame, /spot\.view === 'wspolnoty' \|\| spot\.view === 'roles'\) return 'areas'/);
  /* Rare entries stand under "More tools" in the account (THINGS 7.13). */
  const more = await readFile(join(process.cwd(), 'src/app/account/MoreTools.tsx'), 'utf8');
  for (const place of ['lamps', 'modules', 'addresses']) assert.ok(more.includes(`viewPath('${place}')`), `"More tools" lost ${place}`);
  /* SMS, contacts, bookings, the register, communities and roles are choices inside their places (shell/places.ts). */
  const places = await readFile(join(process.cwd(), 'src/app/shell/places.ts'), 'utf8');
  assert.ok(["['chat', 'sms']", "['people', 'contacts', 'registry']", "['areas', 'wspolnoty', 'roles']", "['calendar', 'tasks', 'bookings', 'masses']"].every((one) => places.includes(one)), 'the Groups page leads to Communities and Roles');
  ok('„Groups" replaces Areas, Communities and Roles; their old addresses still open and light up Groups; the Groups page leads on');

  /* -- 8. The words -------------------------------------------------------------------------------------------------- */
  console.log('8. a conversation');
  {
    /* Rendered once, without effects: nothing is asked, only what stands there is measured. */
    const R = id(10);
    const me = { ring: { has: (x) => x === R, maySign: () => true, name: () => null }, names: new Map([[R, 'Leaders']]) };
    const base = { chatId: id(1), areaId: id(900), areaName: 'Chór', createdAt: '2026-10-01T10:00:00Z', currentEpoch: 1, postingPolicy: 'all',
      members: [{ roleId: R, kind: 'role', capabilities: ['admin'], wrapPublicKey: 'x' }], writers: [R], certifiers: [R], moderators: [R], names: [], forms: [] };
    const html = (chat) => m.renderToStaticMarkup(m.createElement(m.ChatSettings, { me, chat, names: new Map([[R, 'Leaders']]), keys: new Map(), onChanged: () => undefined }));
    const seat = html({ ...base, kind: 'seat', seats: [{ seatId: id(70), name: 'Anna Nowak', wrapPublicKey: 'x', epochs: [1] }] });
    assert.ok(seat.includes('data-who-reads'), 'a conversation says who reads it');
    assert.ok(seat.includes('Anna Nowak'), 'the person with the link stands among those who read');
    assert.match(seat, /<button[^>]*data-person-name=""[^>]*>\s*Anna Nowak/, 'her name opens her window (her entries, her conversations)');
    assert.ok(seat.includes('data-chat-add-in-group') && !seat.includes('wk-chat-bycode'), 'one conversation from a form adds nobody: whoever is added there joins the group and reads every such conversation');
    const area = html({ ...base, kind: 'area', seats: [] });
    assert.ok(area.includes('data-who-reads') && area.includes('wk-chat-bycode-fold') && !area.includes('data-chat-add-in-group'), "the group's own conversation still adds people, the chat code folded away");
    const direct = html({ ...base, kind: 'direct', seats: [] });
    assert.ok(!direct.includes('data-who-reads'), 'a conversation of two needs no line');
    const head = (person) => m.renderToStaticMarkup(m.createElement(m.ChatHeader, { title: 'Conversation with: Anna Nowak', person, menu: [], search: '', onSearch: () => undefined }));
    assert.match(head({ refs: [{ kind: 'seat', id: id(70) }], hint: { name: 'Anna Nowak' } }), /<button[^>]*data-person-name=""[^>]*>Conversation with: Anna Nowak/, 'the head of a conversation with one person opens her window');
    assert.ok(!head(undefined).includes('data-person-name') && !head({ refs: [null] }).includes('data-person-name'), 'a group conversation, or one without an id, has a plain head');
    ok('a conversation says who reads it; one with a person from a form names her and adds nobody, the group does; the code is folded away; her name opens her window, there and in the head');
  }

  console.log('9. the words');
  const WORDS = { en: /\barea|\bkeys?\b|certificate/i, de: /bereich|schlüssel|zertifikat/i, pl: /obszar|klucz|certyfikat/i };
  const texts = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v]] : texts(v, `${at}${k}.`)));
  const daily = { whoReads: null, peopleList: null, app: ['view.'], shell: ['nav.', 'search.kind.', 'search.placeholder'] };
  let count = 0;
  for (const lang of LANGS) {
    for (const [file, only] of Object.entries(daily)) {
      const doc = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/${file}.json`), 'utf8'));
      for (const [key, text] of texts(doc)) {
        if (only !== null && !only.some((p) => key.startsWith(p))) continue;
        if (file === 'app' && ['view.roles', 'view.addresses'].includes(key)) continue;
        assert.ok(!WORDS[lang].test(text), `${lang}/${file}.${key} says „${text}"`);
        count += 1;
      }
    }
  }
  ok(`${count} texts of the menu, the search, „Osoby" and „who reads" say neither area, key nor certificate`);
  assert.equal(fetches, 0);
  ok('nothing went to a service');
  console.log('app-who-reads-check: all passed');
} finally {
  await rm(workspace, { recursive: true, force: true });
}

process.exit(0);
