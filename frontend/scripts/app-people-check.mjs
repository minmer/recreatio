/**
 * 2026-12-24 — Phase 1, part 2 (PEOPLE-AND-GROUPS.md §9, §10.1 BB1–BB3): THE PERSON WINDOW, measured without
 * browser or service.
 *
 *   1. Refs (BB1): only full ids, written small; Cogita holders `r:`/`s:`; no doubles.
 *   2. The registry (BB2): every module brings its section; the fixed order of §9; one id twice is an error;
 *      `resultOf` — something shown, "something is here" (locked) or nothing; a section that throws is `failed`.
 *   3. The where answer (BB3): unknown things fall away; one call per id, the right path.
 *   4. The sections' pure parts: how they came in, groups (highest right, earliest since), conversations (one line
 *      per chat), Cogita (one line per base/area/holder, the learner page), the next meeting (tasks and bookings).
 *   5. The group window (part 3/5): its sections and thing sources in order, members (who leads first), people by
 *      session link (never members, only while the link lives), the history answer, act words, sub-groups, the gear.
 *   6. Same-person notes (part 4): verdicts ordered and replaced, undo, notes, connected entries across a third one,
 *      suggestions only from equal names not yet decided; a document of another kind is no notes.
 *   7. Nothing names a concrete group: the people/ files contain no group, form or community name.
 *   8. The joints of the common goal (package 2): the address (joint 1) reads and writes every target, a person only
 *      by id; "own keys" answers no in the browser (joint 5); the window's two places `who`/`mine` and their folding
 *      before others, "last contact" from registered traces (joint 6); the old notes read and cleared one by one (joint 4).
 *   9. The man from the text message (package 3): entries of the address book and of a household are people; the notes
 *      document's new kind is read beside the old one; an appointment names people by address (0153); a household's
 *      people keep their ids; bookings (0169): by account, link or by hand, each once, never by a name; "the same person?" by number first; the text-message line from the sealed overview; the
 *      next and last appointments; and one made-up story from the message to the form he filled in.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-people-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { personRef, refKey, sameRef, refOfHolder, uniqueRefs, onService } from '${app}people/refs';
export { registerPersonSection, registerPersonPlace, foldedAtFirst, personSections, groupSections, loadSection, resultOf, clearSections, PERSON_ORDER, GROUP_ORDER } from '${app}people/sections';
export { registerTraces, traceSources, clearTraces, mergeTraces, lastContactOf, TRACE_LINES } from '${app}people/traces';
export { readAddress, writeAddress, withPlace, sameTarget, addressOfPerson, personOfAddress, placeOf, PLACE_MAX, ID_KINDS } from '${app}core/address';
export { hasOwnKeys } from '${app}core/ownKeys';
export { whereItemsOf, wherePath, whereOfThing } from '${app}people/where';
export { openPerson, openGroup, sheetBack, closeSheet, sheetNow } from '${app}people/personStore';
import '${app}people/sectionsAll';
export { cameInOf } from '${app}people/cameInSection';
export { groupsOf, notGroups } from '${app}people/groupsSection';
export { meetingsOf } from '${app}steps/personSection';
export { chatIdsOf } from '${app}chat/personSection';
export { learnOf, learnerPath, holderOfRef } from '${app}cogita/personSection';
export { officeEntryPath } from '${app}forms/entryDesk';
export { memberLines, linkLines, historyItemsOf } from '${app}people/groupData';
export { actKey, HISTORY_ACTS } from '${app}people/historySection';
export { subgroupsOf } from '${app}people/subgroupsSection';
export { thingSources, thingsOf, registerGroupThings } from '${app}people/things';
export { openGroupSettings } from '${app}people/personStore';
export { emptyNotes, notesOf, setVerdict, undoPair, setNote, noteWithin, setNoteWithin, connectedRefs, pairsWithin, normalName, suggestionsOf, pairOf, refOfKey, NOTE_MAX, oldTextsOf, withoutOldText, NOTES_KIND, NOTES_KIND_OLD } from '${app}people/notesDoc';
export { namedOf, namedText, namesAny, refOfNamed, NAMED_MAX } from '${app}calendar/namedPeople';
export { namedMatches } from '${app}calendar/NamedPicker';
export { appointmentsOf, mayName, ledArea } from '${app}calendar/personSection';
export { smsLines } from '${app}phone/personTraces';
export { personBookings } from '${app}bookings/personSection';
export { refsOfClaim, nameOnly, isNoted } from '${app}bookings/tied';
export { notable } from '${app}bookings/WhoseBooking';
export { phoneKey } from '${app}phone/numbers';
export { withPersonIds, readHousehold } from '${app}registry/postal';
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
const A = '0a1b2c3d-0000-4000-8000-00000000000a';
const B = '0a1b2c3d-0000-4000-8000-00000000000b';
const S = '0a1b2c3d-0000-4000-8000-00000000000c';
const AREA1 = '0a1b2c3d-0000-4000-8000-0000000000a1';
const AREA2 = '0a1b2c3d-0000-4000-8000-0000000000a2';
const LIB = '0a1b2c3d-0000-4000-8000-0000000000b1';

try {
  const m = await import(pathToFileURL(out).href);

  /* 1 — refs */
  assert.deepEqual(m.personRef('person', A.toUpperCase()), { kind: 'person', id: A }, 'ids are written small');
  assert.equal(m.personRef('person', 'abc'), null, 'no guessing: a part of an id is no ref');
  assert.equal(m.personRef('seat', null), null, 'no id, no ref');
  assert.deepEqual(m.refOfHolder(`r:${A}`), { kind: 'person', id: A }, 'Cogita r: is a person');
  assert.deepEqual(m.refOfHolder(`s:${S}`), { kind: 'seat', id: S }, 'Cogita s: is a seat');
  assert.equal(m.refOfHolder(`l:${A}`), null, 'a device-only learner is nobody to open');
  assert.deepEqual(m.uniqueRefs([m.personRef('person', A), null, m.personRef('person', A.toUpperCase()), m.personRef('seat', S)]),
    [{ kind: 'person', id: A }, { kind: 'seat', id: S }], 'no doubles, the order kept');
  assert.ok(m.sameRef({ kind: 'seat', id: S }, { kind: 'seat', id: S }) && !m.sameRef({ kind: 'seat', id: S }, { kind: 'person', id: S }), 'same kind and id');
  ok('refs: full ids only, small; holders r:/s:; no doubles');

  /* 2 — the registry */
  const ids = m.personSections().map((s) => s.id);
  assert.deepEqual(ids, ['who', 'last-contact', 'mine', 'contact', 'groups', 'appointments', 'meeting', 'bookings', 'forms', 'steps', 'chats', 'cogita', 'came-in', 'notes'], `the order of joint 6, every module brings its own: ${ids.join(', ')}`);
  const orders = m.personSections().map((s) => s.order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b), 'ordered by number');
  assert.ok(m.personSections().every((s) => s.title.startsWith('people.section.')), 'every title is a key');
  assert.throws(() => m.registerPersonSection({ id: 'groups', order: 1, title: 'x', load: async () => ({ state: 'none' }), View: () => null }),
    /registered twice/, 'one id twice is an error in the code');
  const keep = m.personSections().find((s) => s.id === 'groups');
  m.registerPersonSection(keep);
  assert.equal(m.personSections().length, ids.length, 'the same section again changes nothing');
  assert.deepEqual(m.resultOf([1], true), { state: 'shown', data: [1], locked: true }, 'shown, and something more is here');
  assert.deepEqual(m.resultOf([], true), { state: 'locked' }, 'nothing shown but something is here: locked, never an error');
  assert.deepEqual(m.resultOf([], false), { state: 'none' }, 'nothing at all: the section stays away');
  const failed = await m.loadSection({ id: 'x', order: 1, title: 'x', load: async () => { throw new Error('net'); }, View: () => null }, {}, new AbortController().signal);
  assert.deepEqual(failed, { state: 'failed' }, 'a section that throws is "could not be loaded", not the window');
  const hung = await m.loadSection({ id: 'y', order: 1, title: 'y', load: () => new Promise(() => undefined), View: () => null }, {}, new AbortController().signal, 30);
  assert.deepEqual(hung, { state: 'failed' }, 'a section that never answers ends as "could not be loaded" — the window never waits without end');
  const quick = await m.loadSection({ id: 'z', order: 1, title: 'z', load: async () => ({ state: 'none' }), View: () => null }, {}, new AbortController().signal, 30);
  assert.deepEqual(quick, { state: 'none' }, 'an answer within the limit is kept');
  assert.ok(Object.values(m.GROUP_ORDER).length === 5, 'the group window has its five parts (P5: from the template)');
  ok(`registry: ${ids.length} sections in the order of §9; doubles refused; none / locked / shown / failed`);

  /* 3 — the where answer */
  const ref = { kind: 'person', id: A };
  const items = m.whereItemsOf(ref, { items: [
    { thing: 'member', id: AREA1, areaId: AREA1, capability: 'write', at: '2026-03-01T10:00:00Z' },
    { thing: 'member', id: AREA1, areaId: AREA1, capability: 'admin', at: '2025-09-01T10:00:00Z' },
    { thing: 'member', id: AREA2, areaId: AREA2, capability: 'read', at: '2026-01-01T10:00:00Z' },
    { thing: 'chat', id: 'c1', areaId: AREA1, kind: 'area', at: '2026-04-01T10:00:00Z' },
    { thing: 'learn', id: LIB, areaId: AREA1, at: '2026-05-01T10:00:00Z' },
    { thing: 'learn', id: LIB, areaId: AREA1, at: '2026-06-01T10:00:00Z' },
    { thing: 'entry', locked: true },
    { thing: 'secret', id: 'x' },
    null
  ] });
  assert.equal(items.length, 7, 'unknown things fall away');
  assert.ok(items.every((i) => i.ref === ref), 'each item knows which entry found it');
  assert.deepEqual(m.whereItemsOf(ref, null), [], 'no answer: nothing');
  assert.deepEqual(m.whereItemsOf(ref, { items: 'no' }), [], 'a wrong answer: nothing');
  assert.equal(m.wherePath({ kind: 'seat', id: S }), `/workspace/where/seat/${S}`, 'a seat asks the seat path');
  assert.equal(m.wherePath({ kind: 'link', id: B }), `/workspace/where/role/${B}`, 'a link role asks the role path');
  assert.deepEqual(m.whereOfThing(items, 'entry'), { open: [], locked: true }, 'a locked marker has no id and no place');
  ok('where: unknown things fall away; one path per kind');

  /* 3a — bookings: only what is tied, each once, next before last */
  {
    const seat = { kind: 'seat', id: S };
    const at = (id, day, more = {}) => ({ thing: 'booking', id, areaId: AREA1, moduleId: LIB, kind: 'confirmed', origin: 'account', name: 'Hall', at: `2026-05-${day}T10:00:00Z`, until: `2026-05-${day}T11:00:00Z`, ...more });
    const found = [
      ...m.whereItemsOf(ref, { items: [at('b1', '20'), at('b2', '12', { kind: 'pending-office' }), at('b3', '02'), at('b4', '03', { kind: 'pending-office' }), at('b5', '14', { origin: 'hand' }), at('b6', '01')] }),
      ...m.whereItemsOf(seat, { items: [at('b5', '14', { origin: 'link' }), at('b7', '15', { origin: 'hand' }), { thing: 'booking', id: 'b8', at: null }] })];
    const got = m.personBookings(found, new Date('2026-05-10T00:00:00Z'));
    assert.deepEqual(got.next.map((b) => [b.id, b.state, b.byHand]), [['b2', 'pending', false], ['b5', 'confirmed', false], ['b7', 'confirmed', true], ['b1', 'confirmed', false]], 'the next first; the same booking over two entries once');
    assert.deepEqual(got.last.map((b) => b.id), ['b3', 'b6'], 'the latest first; what was only asked for and is past does not appear');
    assert.ok(got.next[0].open.includes('/bookings/'), 'the way leads to the bookings of that thing');
    const none = { roleId: null, seatId: null };
    assert.deepEqual(m.refsOfClaim({ ...none, name: 'Anna' }), [], 'only a name: nobody');
    assert.deepEqual(m.refsOfClaim({ ...none, notedRoleId: A }), [{ kind: 'person', id: A }], 'noted by the office');
    assert.deepEqual(m.refsOfClaim({ roleId: A, seatId: S, notedRoleId: B }), [{ kind: 'seat', id: S }, { kind: 'person', id: A }], 'who took it counts, never the note');
    assert.ok(m.nameOnly(none) && !m.isNoted(none) && m.isNoted({ ...none, notedSeatId: S }) && !m.isNoted({ roleId: A, notedSeatId: S }));
    assert.equal(m.notable({ refs: [{ kind: 'contact', id: A }] }), null, 'a contact of the own address book never goes to the service');
    assert.deepEqual(m.notable({ refs: [{ kind: 'contact', id: A }, { kind: 'seat', id: S }] }), { kind: 'seat', id: S });
    ok('bookings: tied by account, link or by hand; each once; never by a name');
  }

  /* 4 — the sections */
  const seatRef = { kind: 'seat', id: S };
  const seatItems = m.whereItemsOf(seatRef, { items: [
    { thing: 'seat', id: S, areaId: AREA2, origin: 'office', at: '2026-02-01T10:00:00Z', revoked: true },
    { thing: 'entry', id: 'e1', areaId: AREA2, moduleId: 'f1', at: '2026-02-02T10:00:00Z' }
  ] });
  const input = { refs: [ref, seatRef, { kind: 'link', id: B }], where: [...items, ...seatItems], hint: {} };
  const came = m.cameInOf(input);
  assert.deepEqual(came.map((c) => c.what), ['account', 'seat.office', 'link', 'entry'], 'account, seat (by the office), link, entry');
  assert.equal(came[0].at.toISOString(), '2025-09-01T10:00:00.000Z', 'an account came in with its earliest membership');
  assert.ok(came[1].ended && !came[0].ended, 'a revoked seat says so');
  const odd = m.cameInOf({ refs: [seatRef], where: m.whereItemsOf(seatRef, { items: [{ thing: 'seat', id: S, areaId: AREA2, origin: 'guessed' }] }), hint: {} });
  assert.equal(odd[0].what, 'seat.unknown', 'an origin this version does not know: just "personal link"');

  const groups = m.groupsOf(input);
  assert.deepEqual(groups.map((g) => [g.areaId, g.how]), [[AREA1, 'admin'], [AREA2, 'read']], 'one line per area, the highest right; a seat in a read area keeps the member line');
  assert.equal(groups[0].since.toISOString(), '2025-09-01T10:00:00.000Z', 'since: the earliest');
  const onlySeat = m.groupsOf({ refs: [seatRef], where: seatItems, hint: {} });
  assert.deepEqual(onlySeat.map((g) => g.how), ['seat'], 'a seat alone: "personal link here"');
  const skip = m.notGroups([{ areaId: AREA1, ownChat: 'direct' }, { areaId: AREA2, personal: true }, { areaId: 'x', ownChat: 'group' }]);
  assert.deepEqual([...skip].sort(), [AREA1, AREA2].sort(), 'a conversation for two and "only me" are no groups; a group chat area stays');
  assert.deepEqual(m.groupsOf(input, skip), [], 'groups: the conversation for two and "only me" are left out');

  const chats = m.chatIdsOf([
    { thing: 'chat', id: 'c1', locked: false, at: '2026-04-01T10:00:00Z' },
    { thing: 'chat', id: 'c1', locked: false, at: '2026-04-03T10:00:00Z' },
    { thing: 'chat', id: 'c2', locked: false, at: '2026-04-02T10:00:00Z' },
    { thing: 'chat', id: null, locked: true, at: null }
  ]);
  assert.deepEqual(chats, [{ chatId: 'c1', at: '2026-04-03T10:00:00Z' }, { chatId: 'c2', at: '2026-04-02T10:00:00Z' }], 'one line per chat, the newest first');

  const learn = m.learnOf([...items, ...m.whereItemsOf(seatRef, { items: [{ thing: 'learn', id: LIB, areaId: AREA2, at: '2026-07-01T10:00:00Z' }] })]);
  assert.equal(learn.length, 2, 'one line per base, area and holder');
  assert.deepEqual([learn[0].holder, learn[1].holder], [`s:${S}`, `r:${A}`], 'the newest first; the holder as Progress names it');
  assert.equal(learn[1].at.toISOString(), '2026-06-01T10:00:00.000Z', 'the last answer counts');
  assert.equal(m.learnerPath(learn[1]), `#/workspace/learn/${LIB}/postepy/${AREA1}/osoba/${encodeURIComponent(`r:${A}`)}`, 'the learner page under Postępy');
  assert.equal(m.holderOfRef({ kind: 'link', id: B }), `r:${B}`, 'a link role learns as a role');

  const plan = (startsOn) => ({ startsOn, endsOn: '2027-02-28', schedule: 'daily', weekdays: null, atMinute: null, minutes: null, needed: null, showFrom: null, reportUntil: null });
  const now = new Date('2027-01-05T12:00:00Z');
  const desk = { module: { name: 'F' } };
  const entries = [{
    desk,
    row: { s: { registrationId: 'e1' }, states: [
      { key: 't1', label: 'Later', task: { plan: plan('2027-01-20'), phase: 'upcoming' } },
      { key: 't2', label: 'Done', task: { plan: plan('2027-01-06'), phase: 'done' } },
      { key: 'b1', label: 'Booked', booking: { chosen: { startsAt: '2027-01-08T17:00:00Z' } } },
      { key: 'b2', label: 'Past', booking: { chosen: { startsAt: '2027-01-01T17:00:00Z' } } },
      { key: 't3', label: 'Soon', task: { plan: plan('2027-01-07'), phase: 'active' } }
    ] }
  }];
  const meetings = m.meetingsOf(entries, '2027-01-05', now);
  assert.deepEqual(meetings.map((x) => x.label), ['Soon', 'Booked', 'Later'], 'upcoming and active tasks, future bookings; the earliest first; done and past ones away');
  assert.equal(meetings[1].startsAt, '2027-01-08T17:00:00Z', 'a booking keeps its time');
  assert.equal(meetings[0].form, 'F', 'with the name of the form');
  ok('sections: came in, groups, conversations, Cogita, next meeting');

  assert.ok(m.officeEntryPath('f1', 'e1').includes('wpis=e1'), 'the office path names the entry');

  /* the sheet store: back goes to the person before */
  m.openPerson([ref], { name: 'X' });
  m.openGroup(AREA1, 'G');
  assert.equal(m.sheetNow().open.kind, 'group');
  assert.equal(m.sheetNow().back.length, 1, 'the person is one step back');
  m.sheetBack();
  assert.equal(m.sheetNow().open.kind, 'person', 'back: the person again');
  m.closeSheet();
  assert.equal(m.sheetNow().open, null, 'closed');
  ok('the sheet: person → group → back → closed');

  /* 5 — the group window */
  assert.deepEqual(m.groupSections().map((x) => x.id), ['people', 'subgroups', 'things', 'blueprint', 'history'], 'the group window: people, sub-groups, things, from the template, history');
  assert.deepEqual(m.thingSources().map((x) => x.id), ['chats', 'meetings', 'steps', 'tasks', 'forms', 'calendar', 'cogita', 'pages'], 'things come from the modules, in order');
  assert.throws(() => m.registerGroupThings({ id: 'chats', order: 1, load: async () => [] }), /registered twice/, 'one thing source twice is an error');
  const lines = m.memberLines([
    { roleId: A.toUpperCase(), kind: 'person', wrapPublicKey: '', capabilities: ['read'] },
    { roleId: B, kind: 'group', wrapPublicKey: '', capabilities: ['certify', 'write'] },
    { roleId: S, kind: 'person', wrapPublicKey: '', capabilities: ['admin', 'certify'] }
  ]);
  assert.deepEqual(lines.map((l) => [l.roleId, l.how, l.person]), [[S, 'admin', true], [B, 'write', false], [A, 'read', true]], 'who leads first; ids small; a group role is not a person');
  assert.ok(lines[1].certify && lines[0].certify && !lines[2].certify, 'letting in is kept beside the level');
  const at = new Date('2027-01-05T12:00:00Z');
  const sessions = [
    { sessionId: 's1', kind: 'lesson', state: 'running', joinable: true, joinUntil: '2027-01-05T18:40:00Z', linkPeople: 3 },
    { sessionId: 's2', kind: 'lesson', state: 'running', joinable: true, joinUntil: '2027-01-05T11:00:00Z', linkPeople: 9 },
    { sessionId: 's3', kind: 'lesson', state: 'closed', joinable: true, joinUntil: '2027-01-05T18:00:00Z', linkPeople: 1 },
    { sessionId: 's4', kind: 'live', state: 'lobby', joinable: false, joinUntil: '2027-01-05T18:00:00Z' },
    { sessionId: 's5', kind: 'game', state: 'lobby', joinable: true, joinUntil: '2027-01-05T13:00:00Z' }
  ];
  const by = m.linkLines(sessions, at);
  assert.deepEqual(by.map((l) => [l.sessionId, l.people]), [['s5', null], ['s1', 3]], 'only links that live; the earliest end first; an older service has no count');
  const h = m.historyItemsOf({ items: [
    { kind: 'joined', at: '2027-01-01T10:00:00Z', roleId: A },
    { kind: 'change', at: '2027-01-02T10:00:00Z', roleId: B, act: 'add-holder', thing: 'role', thingId: B },
    { kind: 'secret', at: '2027-01-02T10:00:00Z', roleId: B },
    { kind: 'left', roleId: A }
  ], before: true });
  assert.deepEqual(h.items.map((i) => i.kind), ['joined', 'change'], 'the history: unknown kinds and broken rows fall away');
  assert.equal(h.before, true, 'older than the record: said');
  assert.deepEqual(m.historyItemsOf(null), { items: [], before: false }, 'no answer: an empty history');
  assert.equal(m.actKey('add-holder'), 'addHolder', 'act words: add-holder → addHolder');
  assert.equal(m.actKey('area-rename'), 'areaRename', 'act words: the rename of Phase 3 has its word already');
  assert.equal(m.actKey('something-new'), 'other', 'an act this version does not know: "Change"');
  const tree = [
    { areaId: 'p', name: 'Parent', parentAreaId: null },
    { areaId: 'c2', name: 'Zeta', parentAreaId: 'p' },
    { areaId: 'c1', name: 'Alpha', parentAreaId: 'p' },
    { areaId: 'me', name: 'Only me', parentAreaId: 'p', personal: true },
    { areaId: 'g', name: 'Grandchild', parentAreaId: 'c1' }
  ];
  assert.deepEqual(m.subgroupsOf(tree, 'p').map((a) => a.areaId), ['c1', 'c2'], 'sub-groups: direct children by name, never a personal area');
  m.openGroup(AREA1, 'G');
  m.openGroupSettings(AREA1, 'G');
  assert.equal(m.sheetNow().open.kind, 'settings', 'the gear opens Settings → Access and keys');
  m.sheetBack();
  assert.equal(m.sheetNow().open.kind, 'group', 'back from the settings: the group again');
  m.closeSheet();
  ok('group window: sections, things, members, people by link, history, sub-groups, the gear');

  /* 6 — same-person notes */
  const P = { kind: 'person', id: A };
  const Q = { kind: 'seat', id: S };
  const R = { kind: 'person', id: B };
  const T = { kind: 'link', id: '0a1b2c3d-0000-4000-8000-00000000000d' };
  let doc = m.emptyNotes();
  doc = m.setVerdict(doc, Q, P, 'same', '2027-01-01T10:00:00Z');
  assert.equal(doc.pairs.length, 1, 'one pair');
  assert.ok(doc.pairs[0].a < doc.pairs[0].b, 'a pair is stored in a fixed order, whichever way it was clicked');
  assert.equal(m.pairOf(doc, P, Q)?.verdict, 'same', 'the pair is found both ways');
  doc = m.setVerdict(doc, P, Q, 'different', '2027-01-02T10:00:00Z');
  assert.equal(doc.pairs.length, 1, 'a new word replaces the old one');
  assert.equal(m.pairOf(doc, Q, P)?.verdict, 'different', 'now: not the same');
  doc = m.undoPair(doc, Q, P);
  assert.equal(doc.pairs.length, 0, 'undo: the pair is gone');
  assert.equal(m.setVerdict(doc, P, P, 'same', 'x'), doc, 'an entry is not paired with itself');
  doc = m.setVerdict(m.setVerdict(doc, P, Q, 'same', '2027-01-03T10:00:00Z'), Q, R, 'same', '2027-01-03T11:00:00Z');
  doc = m.setVerdict(doc, R, T, 'different', '2027-01-03T12:00:00Z');
  assert.deepEqual(m.connectedRefs(doc, [P]).map((r) => r.kind + ':' + r.id), ['person:' + A, 'seat:' + S, 'person:' + B], 'connected over a third entry; not the one marked different');
  assert.equal(m.pairsWithin(doc, [P, Q, R], 'same').length, 2, 'the two connections inside the person');
  assert.equal(m.pairsWithin(doc, [P, Q, R], 'different').length, 1, 'and the one marked not the same');
  doc = m.setNote(doc, P, '  remember  ', '2027-01-04T10:00:00Z');
  assert.equal(doc.notes[0].text, 'remember', 'a note is trimmed');
  assert.equal(m.setNote(doc, P, 'x'.repeat(m.NOTE_MAX + 50), 'y').notes[0].text.length, m.NOTE_MAX, 'a note is cut at its length');
  assert.equal(m.setNote(doc, P, '   ', 'z').notes.length, 0, 'an empty note goes');
  const two = m.setNote(m.setNote(m.emptyNotes(), Q, 'second', '2027-01-02T00:00:00Z'), P, 'first', '2027-01-01T00:00:00Z');
  assert.equal(m.noteWithin(two, [P, Q]), 'first\n\nsecond', 'two notes from before the joining show together, oldest first');
  const one = m.setNoteWithin(two, [Q, P], 'both', '2027-01-03T00:00:00Z');
  assert.deepEqual(one.notes.map((n) => [n.ref, n.text]), [['seat:' + S, 'both']], 'saved once, on the first entry; the others go into it');
  const back = m.notesOf(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(back, doc, 'the document survives sealing as JSON');
  assert.equal(m.notesOf({ kind: 'community', doc: {} }), null, 'a community document is no notes (and notes are no community: kind people-notes)');
  assert.equal(m.notesOf({ kind: 'people-notes', v: 1, pairs: [{ a: 'person:x', b: 'seat:y', verdict: 'same', at: 'now' }, null], notes: [{ ref: 'person:' + A, text: '', at: 'now' }] }).pairs.length, 0, 'broken pairs and empty notes fall away');
  assert.deepEqual(m.refOfKey('seat:' + S), Q, 'a stored key is a ref again');
  assert.equal(m.normalName('  Anna   KOWALSKA '), m.normalName('anna kowalska'), 'names compare without case and spaces');
  assert.notEqual(m.normalName('Michał'), m.normalName('Michal'), 'but a different letter is a different name');
  const cands = [
    { ref: { kind: 'seat', id: '0a1b2c3d-0000-4000-8000-0000000000e1' }, name: 'Anna Kowalska', areaId: AREA1 },
    { ref: { kind: 'seat', id: '0a1b2c3d-0000-4000-8000-0000000000e1' }, name: 'anna kowalska', areaId: AREA2 },
    { ref: { kind: 'person', id: '0a1b2c3d-0000-4000-8000-0000000000e2' }, name: 'Anna Nowak', areaId: AREA1 },
    { ref: Q, name: 'Anna Kowalska', areaId: AREA1 },
    { ref: T, name: 'Anna Kowalska', areaId: AREA1 }
  ];
  const sugg = m.suggestionsOf(doc, [P, Q, R], 'Anna Kowalska', cands);
  assert.deepEqual(sugg.map((c) => c.ref.id), ['0a1b2c3d-0000-4000-8000-0000000000e1'], 'only an equal name, once, not one already in, not one marked different');
  assert.deepEqual(m.suggestionsOf(doc, [P], null, cands), [], 'without a name nothing is suggested');
  ok('same-person notes: verdicts, undo, notes, connected entries, suggestions from equal names');

  /* 7 — nothing names a concrete group */
  const words = /bierzmowanie|firmung|confirmation|oaza|domowy|kandydac/i;
  const dirs = ['people', 'chat', 'cogita', 'forms', 'steps', 'calendar', 'phone', 'bookings'];
  const alsoThese = new Set(['personSection.tsx', 'groupThings.ts', 'personTraces.ts', 'namedPeople.ts', 'NamedPicker.tsx']);
  for (const dir of dirs) {
    const files = (await readdir(join(app, dir))).filter((f) => dir === 'people' || alsoThese.has(f));
    for (const f of files) {
      const text = await readFile(join(app, dir, f), 'utf8');
      assert.ok(!words.test(text), `${dir}/${f} names a concrete group`);
    }
  }
  ok('no section names a concrete group, form or community');

  /* 8 — the joints of the common goal */
  const E = '0a1b2c3d-0000-4000-8000-0000000000f1';
  const round = (text, kind) => {
    const read = m.readAddress(text);
    assert.ok(read !== null, `${text} is an address`);
    assert.equal(read.kind, kind, `${text} is a ${kind}`);
    assert.equal(m.writeAddress(read), text, `${text} is written back as it was`);
    return read;
  };
  round(E, 'entry');
  round(`${E}#s. 12`, 'entry');
  round('@historia/rewolucja', 'name');
  round('@historia/rewolucja#J 6,35', 'name');
  round('@@historia:@historia/rewolucja', 'cross');
  round(`@@historia:${E}#t. 12–16`, 'cross');
  for (const kind of m.ID_KINDS) round(`${kind}:${E}`, kind);
  round(`event:${E}#2027-03-01T10:00`, 'event');
  round(`household:${E}#person:${A}`, 'household');
  assert.deepEqual(m.readAddress(`  ${E.toUpperCase()}  #  s.   12 `), { kind: 'entry', id: E, place: 's. 12' }, 'ids written small, the place trimmed and its spaces joined');
  assert.equal(m.writeAddress(m.readAddress(`SEAT:${E}`) ?? { kind: 'entry', id: 'x', place: null }), 'x', 'the word of a kind is written small, or it is none');
  for (const bad of ['', '#s. 12', 'person:Anna Kowalska', 'person:@anna', 'person:abc', 'room:' + E, `${E}#`, `${E}#a#b`,
    `${E}#${'x'.repeat(m.PLACE_MAX + 1)}`, `${E}#line\u0007`, '@', '@with space', '@@:@x', '@@historia:', '@@historia:words', '@@his toria:@x', 42, null]) {
    assert.equal(m.readAddress(bad), null, `not an address: ${JSON.stringify(bad)}`);
  }
  assert.equal(m.placeOf(`${'x'.repeat(m.PLACE_MAX)}`)?.length, m.PLACE_MAX, 'a place may be as long as the limit');
  assert.equal(m.writeAddress({ kind: 'person', id: A, place: 'a#b' }), `person:${A}`, 'a place that is none is not written');
  assert.ok(m.sameTarget(m.readAddress(`${E}#s. 1`), m.readAddress(E.toUpperCase())), 'the same entry at another place is the same target');
  assert.ok(!m.sameTarget(m.readAddress(`person:${A}`), m.readAddress(`seat:${A}`)), 'a person and a seat are two targets');
  assert.equal(m.writeAddress(m.withPlace(m.readAddress(E), 'k. 3')), `${E}#k. 3`, 'a place added');
  assert.equal(m.addressOfPerson({ kind: 'seat', id: S }), `seat:${S}`, 'a ref is an address');
  assert.deepEqual(m.personOfAddress(`seat:${S}#x`), { kind: 'seat', id: S }, 'and back, the place aside');
  assert.equal(m.personOfAddress(`household:${S}`), null, 'a household is no person');
  assert.equal(m.personOfAddress('@anna'), null, 'a name is never a person');
  ok('joint 1: the address reads and writes every target; people only by id; places checked');

  assert.equal(m.hasOwnKeys({ accountId: A }), false, 'joint 5: "own keys" is no for every account');
  assert.equal(m.hasOwnKeys(null), false, 'nobody signed in: no');
  ok('joint 5: "own keys" answers no');

  /* The real fillers of the two places (Cogita's notes about people, loaded by `sectionsAll.ts`) step aside: the places are tested on their own. */
  const real = m.personSections();
  m.clearSections();
  for (const s of real) if (s.id !== 'who' && s.id !== 'mine') m.registerPersonSection(s);
  const before = m.personSections();
  const NoView = () => null;
  m.registerPersonPlace('who', { load: async () => ({ state: 'shown', data: 1, locked: false }), View: NoView });
  m.registerPersonPlace('mine', { load: async () => ({ state: 'none' }), View: NoView });
  const placed = m.personSections();
  assert.deepEqual(placed.map((s) => s.id), ['who', 'last-contact', 'mine', ...before.map((s) => s.id).filter((id) => id !== 'last-contact')], 'who first, mine after the last contact');
  const who = placed.find((s) => s.id === 'who');
  assert.equal(who.title, 'people.section.who', 'the place keeps its own title');
  assert.equal(who.private, true, 'a place is private');
  assert.throws(() => m.registerPersonPlace('who', { load: async () => ({ state: 'none' }), View: NoView }), /registered twice/, 'one place, one filler');
  assert.ok(m.foldedAtFirst(who, { from: 'class' }) && m.foldedAtFirst(who, { from: 'live' }) && m.foldedAtFirst(who, { from: 'presentation' }), 'folded before others');
  assert.ok(!m.foldedAtFirst(who, {}) && !m.foldedAtFirst(who, { from: null }), 'open when only I look');
  assert.ok(!m.foldedAtFirst(placed.find((s) => s.id === 'groups'), { from: 'class' }), 'other sections are never folded');
  ok('joint 6: the places who and mine, private, folded from a class, a live session or a presentation');

  m.clearTraces();
  const day8 = (d) => new Date(`2027-01-${String(d).padStart(2, '0')}T10:00:00Z`);
  const answers = [
    { source: 'sms', answer: { lines: [{ at: day8(3), what: 'Text message', open: '#/sms/1' }, { at: day8(1), what: 'Older', open: '#/sms/2' }], missing: ['Phone'] } },
    { source: 'chat', answer: { lines: [{ at: day8(5), what: 'Conversation', open: '#/chat/1' }, { at: day8(5), what: 'Conversation', open: '#/chat/1' }], missing: ['Phone', ' '] } },
    { source: 'calendar', answer: { lines: [{ at: new Date('no'), what: 'no date', open: '#/c' }, { at: day8(4), what: ' ', open: '#/c' }, { at: day8(4), what: 'outside', open: 'https://x' }, { at: day8(2), what: 'Appointment', open: '#/c/1' }] } },
    { source: 'forms', answer: null }
  ];
  const merged = m.mergeTraces(answers, 3);
  assert.deepEqual(merged.lines.map((l) => [l.source, l.what]), [['chat', 'Conversation'], ['sms', 'Text message'], ['calendar', 'Appointment']], 'newest first, the same line once, broken lines dropped, at most the limit');
  assert.deepEqual(merged.missing, ['Phone'], 'every missing store once');
  assert.equal(merged.failed, true, 'a source that could not answer is said quietly');
  assert.equal(m.mergeTraces([]).lines.length, 0, 'no source: nothing');
  let asked = null;
  m.registerTraces({ id: 'one', load: async (refs) => { asked = refs; return answers[0].answer; } });
  m.registerTraces({ id: 'broken', load: async () => { throw new Error('net'); } });
  m.registerTraces({ id: 'slow', load: () => new Promise(() => undefined) });
  assert.throws(() => m.registerTraces({ id: 'one', load: async () => ({ lines: [] }) }), /registered twice/, 'one source, one id');
  const refsAsked = [{ kind: 'person', id: A }, { kind: 'seat', id: S }];
  const last = await m.lastContactOf(refsAsked, new AbortController().signal, 5, 30);
  assert.deepEqual(asked, refsAsked, 'a source is asked with every entry the person is made of');
  assert.deepEqual(last.lines.map((l) => l.what), ['Text message', 'Older'], 'the lines of the source that answered');
  assert.ok(last.failed, 'the broken and the slow one take nothing from the others');
  m.clearTraces();
  assert.equal(m.traceSources().length, 0, 'cleared');
  ok('joint 6: last contact merges the traces of every source, newest first, never waiting without end');

  const P8 = { kind: 'person', id: A };
  const Q8 = { kind: 'seat', id: S };
  let notes8 = m.setNote(m.setNote(m.emptyNotes(), Q8, 'second', '2027-01-02T00:00:00Z'), P8, 'first', '2027-01-01T00:00:00Z');
  notes8 = m.setVerdict(notes8, P8, Q8, 'same', '2027-01-03T00:00:00Z');
  notes8 = { ...notes8, notes: [...notes8.notes, { ref: 'person:broken', text: 'x', at: '2027-01-04T00:00:00Z' }] };
  assert.deepEqual(m.oldTextsOf(notes8).map((n) => [n.ref.kind, n.text]), [['person', 'first'], ['seat', 'second']], 'the old notes, oldest first, broken keys left out');
  assert.equal(m.withoutOldText(notes8, P8, 'changed meanwhile'), notes8, 'a note that says something else now stays');
  assert.equal(m.withoutOldText(notes8, { kind: 'link', id: A }), notes8, 'no such note: the same document, nothing to save');
  const cleared = m.withoutOldText(notes8, P8, ' first ');
  assert.deepEqual(m.oldTextsOf(cleared).map((n) => n.text), ['second'], 'the moved note goes, the other stays');
  assert.deepEqual(cleared.pairs, notes8.pairs, '"the same person" stays as it is');
  ok('joint 4: old notes read and cleared one by one, nothing else touched');

  /* 9 — the man from the text message (package 3); every name and number is made up */
  const C = '0a1b2c3d-0000-4000-8000-0000000000c1';
  const H = '0a1b2c3d-0000-4000-8000-0000000000c2';
  const HP = '0a1b2c3d-0000-4000-8000-0000000000c3';
  const Z = '0a1b2c3d-0000-4000-8000-0000000000c4';
  const contact = m.personRef('contact', C.toUpperCase());
  assert.deepEqual(contact, { kind: 'contact', id: C }, 'an entry of the address book is a person');
  assert.deepEqual(m.personRef('household', H, HP.toUpperCase()), { kind: 'household', id: H, place: HP }, 'a person of a household: the household and his id inside');
  assert.equal(m.personRef('household', H, 'Jan'), null, 'a household person only by his id, never by name');
  assert.equal(m.personRef('household', H), null, 'a household alone is no person');
  const inHouse = m.personRef('household', H, HP);
  assert.equal(m.refKey(inHouse), `household:${H}#${HP}`, 'its key is its address');
  assert.equal(m.addressOfPerson(inHouse), `household:${H}#${HP}`, 'written as an address');
  assert.deepEqual(m.personOfAddress(`household:${H.toUpperCase()}#${HP.toUpperCase()}`), { kind: 'household', id: H, place: HP }, 'and read back');
  assert.deepEqual(m.refOfKey(`household:${H}#${HP}`), inHouse, 'a stored key of a household person is a ref again');
  assert.deepEqual(m.refOfKey(`contact:${C}`), contact, 'and of a contact');
  assert.equal(m.refOfKey(`room:${C}`), null, 'a kind this browser does not know is no ref');
  assert.ok(!m.sameRef(inHouse, m.personRef('household', H, Z)), 'two people of one household are two');
  assert.deepEqual([contact, inHouse, Q8, P8, { kind: 'link', id: A }].map(m.onService), [false, false, true, true, true], 'only person, seat and link are asked of the service');
  ok('refs: contacts and household people are people; by id only; the service is asked only about its own');

  assert.equal(m.emptyNotes().kind, m.NOTES_KIND, 'a new notes document has the new kind');
  assert.notEqual(m.NOTES_KIND, m.NOTES_KIND_OLD, 'old tabs do not read it as theirs');
  const oldDoc = { kind: m.NOTES_KIND_OLD, v: 1, pairs: [{ a: `contact:${C}`, b: `seat:${Z}`, verdict: 'same', at: '2027-01-01T00:00:00Z' }], notes: [{ ref: `household:${H}#${HP}`, text: 'from before', at: '2027-01-01T00:00:00Z' }] };
  const fromOld = m.notesOf(oldDoc);
  assert.equal(fromOld?.kind, m.NOTES_KIND, 'the old kind is read, and saved again as the new one');
  assert.equal(fromOld.pairs.length, 1, 'pairs of contacts and seats are kept');
  assert.equal(fromOld.notes[0].text, 'from before', 'a note on a household person is kept');
  assert.equal(m.notesOf({ ...oldDoc, notes: [{ ref: `household:${H}`, text: 'x', at: 'now' }] }).notes.length, 1, 'what this browser cannot read stays in the document');
  assert.equal(m.refOfKey(`household:${H}`), null, 'but a household without the person inside is no entry');
  ok('notes: the new kind is written, both kinds are read; contacts and household people inside');

  const named = m.namedOf(JSON.stringify([
    { ref: `contact:${C.toUpperCase()}`, name: '  Jan Wiśniewski  ' },
    { ref: `contact:${C}`, name: 'twice' },
    { ref: `household:${H}#${HP}`, name: 'Ewa Wiśniewska' },
    { ref: '@jan', name: 'a name is no person' },
    { ref: `person:${A}` },
    null, 'x',
    { ref: `seat:${S}`, name: 'x'.repeat(500) }
  ]));
  assert.deepEqual(named.map((n) => n.ref), [`contact:${C}`, `household:${H}#${HP}`, `seat:${S}`], 'each person once, by address; what is no person falls away');
  assert.equal(named[0].name, 'Jan Wiśniewski', 'the name trimmed');
  assert.equal(named[2].name.length, 200, 'and cut at its length');
  assert.deepEqual(m.namedOf('not json'), [], 'a broken field names nobody');
  assert.deepEqual(m.namedOf(null), [], 'no field names nobody');
  assert.equal(m.namedText([]), null, 'nobody named: no field at all');
  assert.equal(m.namedText([{ ref: '@jan', name: 'x' }]), null, 'only broken ones: no field');
  assert.deepEqual(m.namedOf(m.namedText(named)), named, 'sealed and opened, the same list');
  assert.equal(m.namedOf(JSON.stringify(Array.from({ length: m.NAMED_MAX + 5 }, (_, i) => ({ ref: `seat:0a1b2c3d-0000-4000-8000-${String(i).padStart(12, '0')}`, name: 'n' })))).length, m.NAMED_MAX, 'at most so many');
  assert.ok(m.namesAny(named, [P8, contact]), 'it names the contact');
  assert.ok(m.namesAny(named, [inHouse]), 'and the household person');
  assert.ok(!m.namesAny(named, [P8, m.personRef('household', H, Z)]), 'not another person of the same household');
  assert.deepEqual(m.refOfNamed(named[1]), inHouse, 'a named entry is a ref');
  ok('appointment people (0153): by address, each once, sealed as one field, nothing for nobody');

  const known = [
    { ref: contact, name: 'Jan Wiśniewski', areaId: null },
    { ref: inHouse, name: 'Ewa Wiśniewska', areaId: AREA1 },
    { ref: { kind: 'seat', id: Z }, name: 'Jan Wiśniewski', areaId: AREA1 },
    { ref: contact, name: 'Jan Wiśniewski', areaId: null },
    { ref: { kind: 'person', id: B }, name: 'Janina Nowak', areaId: AREA2 }
  ];
  assert.deepEqual(m.namedMatches(known, 'jan  wiś', []).map((c) => m.refKey(c.ref)), [`contact:${C}`, `seat:${Z}`], 'every word in the name, each entry once');
  assert.deepEqual(m.namedMatches(known, 'jan wiś', [{ ref: `contact:${C}`, name: 'Jan' }]).map((c) => m.refKey(c.ref)), [`seat:${Z}`], 'not one already named');
  assert.deepEqual(m.namedMatches(known, '   ', []), [], 'an empty search offers nobody');
  assert.equal(m.namedMatches(known, 'a', [], 2).length, 2, 'at most so many offered');
  ok('naming someone in the editor: matches by every word, not twice, not one already named');

  const fixed = m.withPersonIds(m.readHousehold({ family: 'Wiśniewscy', people: [{ name: 'Ewa', id: HP.toUpperCase() }, { name: 'Jan' }, { name: 'Twin', id: HP }, { name: 'Odd', id: 'not-an-id' }, { name: '' }] }), (() => { let i = 0; return () => `0a1b2c3d-0000-4000-8000-0000000000d${i++}`; })());
  assert.deepEqual(fixed.people.map((p) => [p.name, p.id]), [['Ewa', HP], ['Jan', '0a1b2c3d-0000-4000-8000-0000000000d0'], ['Twin', '0a1b2c3d-0000-4000-8000-0000000000d1'], ['Odd', '0a1b2c3d-0000-4000-8000-0000000000d2']], 'who has an id keeps it, the others get one, never one twice; nameless people fall away');
  assert.deepEqual(m.withPersonIds(fixed, () => { throw new Error('no new id'); }), fixed, 'saved again: the same ids');
  ok('register: household people get ids on the next save, and keep them');

  const ME = m.phoneKey('600 100 200');
  const OTHER = m.phoneKey('+48 600 999 888');
  assert.equal(ME, m.phoneKey('+48600100200'), 'one number, however written');
  const cands9 = [
    { ref: { kind: 'seat', id: Z }, name: 'J. Wiśniewski', areaId: AREA1, phones: [ME], place: 'Form' },
    { ref: { kind: 'person', id: B }, name: 'Jan Wiśniewski', areaId: AREA2, phones: [OTHER] },
    { ref: inHouse, name: 'Ewa Wiśniewska', areaId: AREA1, phones: [ME], place: 'Register' },
    { ref: { kind: 'seat', id: Z }, name: 'Jan Wiśniewski', areaId: AREA2, phones: [] }
  ];
  const fresh = m.emptyNotes();
  const same = m.suggestionsOf(fresh, [contact], 'Jan Wiśniewski', cands9, [ME]);
  assert.deepEqual(same.map((s) => [m.refKey(s.ref), s.why]), [[`seat:${Z}`, 'number'], [`household:${H}#${HP}`, 'number'], [`person:${B}`, 'name']], 'the same number first, then the same name, each entry once');
  assert.deepEqual(m.suggestionsOf(fresh, [contact], null, cands9, [ME]).map((s) => s.why), ['number', 'number'], 'without a name, the number alone');
  assert.deepEqual(m.suggestionsOf(fresh, [contact], null, cands9, ['']), [], 'no name, no number: nothing');
  const decidedNo = m.setVerdict(fresh, contact, inHouse, 'different', '2027-01-01T00:00:00Z');
  assert.deepEqual(m.suggestionsOf(decidedNo, [contact], null, cands9, [ME]).map((s) => m.refKey(s.ref)), [`seat:${Z}`], 'one marked "not the same" is not offered again');
  ok('"the same person?": the same number first, then the same name, only what this browser opened');

  const conv = (key, peers, last, lastBody, lastBox = 'in', lastMedia = false) => ({ key, peers, batches: [], count: 3, first: last - 1000, last, lastBody, lastBox, lastMedia, lastLine: null });
  const nameDay = Date.parse('2027-06-24T18:30:00Z');
  const archive = [
    conv(ME, ['+48 600 100 200'], nameDay, '  Thank you for the wishes!  '),
    conv(`${ME},${OTHER}`, ['600100200', '+48600999888'], nameDay - 86_400_000, '', 'out', true),
    conv(OTHER, ['+48 600 999 888'], nameDay + 1000, 'someone else'),
    conv('x', ['600 100 200'], 0, 'never')
  ];
  const sms = m.smsLines(archive, [ME]);
  assert.equal(sms.length, 2, 'his conversations, also the one with two numbers; not another one; not one without a time');
  assert.equal(sms[0].at.getTime(), nameDay, 'the time of the last message');
  assert.equal(sms[0].what, 'Text received: Thank you for the wishes!', 'the words of the last message, trimmed');
  assert.equal(sms[1].what, 'Text sent: a picture or a file', 'a picture without words is said as a picture');
  assert.ok(sms.every((l) => l.open.startsWith('#/')), 'each line opens the conversation in the app');
  assert.deepEqual(m.smsLines(archive, []), [], 'no number known: no line');
  ok('last contact by text message: from the sealed overview, no message opened');

  const occ = (id, startsAt, extra = {}) => ({ itemId: id, calendarId: AREA1, areaId: AREA1, ownerRoleId: A, kind: 'event', occurrenceAt: startsAt, startsAt, endsAt: startsAt, allDay: false, status: 'active', titlePublic: null, visibilityAreaId: AREA1, moved: false, series: null, fields: [], ...extra });
  const opened = (id, startsAt, title, namedPeople, extra) => ({ occurrence: occ(id, startsAt, extra), title, location: null, notes: null, link: null, linkLabel: null, namedPeople, editable: true, named: true, values: new Map(), itemValues: new Map(), dayValues: new Map(), valuesComplete: true });
  const him = [{ ref: `contact:${C}`, name: 'Jan Wiśniewski' }];
  const items9 = [
    opened('i1', '2027-10-12T16:00:00Z', 'Talk about the parish trip', him),
    opened('i2', '2027-09-01T16:00:00Z', 'Older talk', him),
    opened('i3', '2027-10-20T16:00:00Z', 'Somebody else', [{ ref: `seat:${S}`, name: 'x' }]),
    opened('i4', '2027-12-01T16:00:00Z', 'Next one', him),
    opened('i5', '2027-08-01T16:00:00Z', 'Duty', [], { people: [{ roleId: A.toUpperCase(), duty: 'present' }] }),
    opened('i6', '2027-07-01T16:00:00Z', 'Oldest', him),
    opened('i7', '2027-06-01T16:00:00Z', 'Too old to show', him)
  ];
  const now9 = new Date('2027-11-01T12:00:00Z');
  const seen = m.appointmentsOf(items9, [contact, P8], now9);
  assert.deepEqual(seen.next.map((x) => x.title), ['Next one'], 'the next ones, soonest first');
  assert.deepEqual(seen.last.map((x) => x.title), ['Talk about the parish trip', 'Older talk', 'Duty'], 'the last ones, newest first, the duty that pins him too, at most three');
  assert.ok(seen.last[0].open.startsWith('#/') && seen.last[0].key === 'i1:2027-10-12T16:00:00Z', 'each opens its day');
  assert.deepEqual(m.appointmentsOf(items9, [m.personRef('household', H, Z)], now9), { next: [], last: [] }, 'nobody else\'s appointments');
  assert.ok(m.mayName(occ('a', '2027-01-01T00:00:00Z', { fields: [{ field: 'people', sealed: 'x', epoch: 1 }] }), []), 'an appointment with the people field may name him: it is opened');
  assert.ok(!m.mayName(occ('a', '2027-01-01T00:00:00Z', { fields: [{ field: 'people', sealed: 'x', epoch: 1 }], status: 'cancelled' }), []), 'a cancelled one is not');
  assert.ok(!m.mayName(occ('a', '2027-01-01T00:00:00Z', { fields: [{ field: 'notes', sealed: 'x', epoch: 1 }] }), [P8]), 'one without the field and without him is never opened');
  assert.ok(m.ledArea({ personal: true, myLevel: 'read' }) && m.ledArea({ personal: false, myLevel: 'write' }) && m.ledArea({ personal: false, myLevel: 'admin' }), 'my own calendar and the ones of groups I lead');
  assert.ok(!m.ledArea({ personal: false, myLevel: 'read' }) && !m.ledArea(undefined), 'not the ones I only read');
  ok('appointments at the person: next and last, from what names or pins him');

  /* The story, all made up: a message arrives from a number in my address book, I tap the name. */
  m.clearTraces();
  m.registerTraces({ id: 'sms', load: async () => ({ lines: m.smsLines(archive, [ME]) }) });
  m.registerTraces({ id: 'calendar', load: async (refs) => ({ lines: m.appointmentsOf(items9, refs, now9, 5).last.map((x) => ({ at: new Date(x.startsAt), what: x.title, open: x.open })), missing: ['A calendar I only read'], openMissing: async () => undefined }) });
  m.registerTraces({ id: 'forms', load: async (refs) => ({ lines: refs.some((r) => r.kind === 'seat' && r.id === Z) ? [{ at: new Date('2027-03-02T10:00:00Z'), what: 'Form entry', open: '#/workspace/forms/entry' }] : [] }) });
  const first = await m.lastContactOf([contact], new AbortController().signal, 5, 2000);
  assert.ok(first.lines.some((l) => l.source === 'sms' && l.what.includes('Thank you for the wishes!') && l.at.getTime() === nameDay), 'I see the last message, from his name day');
  assert.equal(first.lines[0].what, 'Talk about the parish trip', 'newest first: the October appointment came after it');
  assert.ok(first.lines.some((l) => l.what === 'Talk about the parish trip'), 'and the appointment in October that names him');
  assert.ok(!first.lines.some((l) => l.what === 'Form entry'), 'the form is not his yet');
  assert.deepEqual(first.missing, ['A calendar I only read'], 'it says what it did not look at');
  assert.equal(first.openers.length, 1, 'and offers to look there too');
  const offered = m.suggestionsOf(m.emptyNotes(), [contact], 'Jan Wiśniewski', cands9, [ME])[0];
  assert.deepEqual(offered.ref, { kind: 'seat', id: Z }, 'the form entry with his number is offered as the same person');
  const joined = m.setVerdict(m.emptyNotes(), contact, offered.ref, 'same', '2027-11-01T12:00:00Z');
  const he = m.connectedRefs(joined, [contact]);
  assert.deepEqual(he.map(m.refKey), [`contact:${C}`, `seat:${Z}`], 'one tap on "the same person": the entry is his');
  const after = await m.lastContactOf(he, new AbortController().signal, 10, 2000);
  assert.ok(after.lines.some((l) => l.what === 'Form entry'), 'now the form he filled in is there too, in the same window');
  m.clearTraces();
  ok('the story: message, name day, the October appointment, one tap, the form; and what was not looked at');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log('app-people-check: all passed');
process.exit(0);
