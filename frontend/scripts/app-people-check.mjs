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
export { personRef, refKey, sameRef, refOfHolder, uniqueRefs } from '${app}people/refs';
export { registerPersonSection, personSections, groupSections, loadSection, resultOf, PERSON_ORDER, GROUP_ORDER } from '${app}people/sections';
export { whereItemsOf, wherePath, whereOfThing } from '${app}people/where';
export { openPerson, openGroup, sheetBack, closeSheet, sheetNow } from '${app}people/personStore';
import '${app}people/sectionsAll';
export { cameInOf } from '${app}people/cameInSection';
export { groupsOf, notGroups } from '${app}people/groupsSection';
export { meetingsOf } from '${app}steps/personSection';
export { chatIdsOf } from '${app}chat/personSection';
export { learnOf, learnerPath, holderOfRef } from '${app}cogita/personSection';
export { officeEntryPath } from '${app}forms/personSection';
export { memberLines, linkLines, historyItemsOf } from '${app}people/groupData';
export { actKey, HISTORY_ACTS } from '${app}people/historySection';
export { subgroupsOf } from '${app}people/subgroupsSection';
export { thingSources, thingsOf, registerGroupThings } from '${app}people/things';
export { openGroupSettings } from '${app}people/personStore';
export { emptyNotes, notesOf, setVerdict, undoPair, setNote, noteWithin, setNoteWithin, connectedRefs, pairsWithin, normalName, suggestionsOf, pairOf, refOfKey, NOTE_MAX } from '${app}people/notesDoc';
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
  assert.deepEqual(ids, ['came-in', 'groups', 'forms', 'steps', 'meeting', 'chats', 'cogita', 'notes'], `the order of §9, every module brings its own: ${ids.join(', ')}`);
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
  assert.ok(Object.values(m.GROUP_ORDER).length === 4, 'the group window has its four parts');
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
  assert.deepEqual(m.groupSections().map((x) => x.id), ['people', 'subgroups', 'things', 'history'], 'the group window: people, sub-groups, things, history');
  assert.deepEqual(m.thingSources().map((x) => x.id), ['chats', 'meetings', 'forms', 'calendar', 'cogita'], 'things come from the modules, in order');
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
  const dirs = ['people', 'chat', 'cogita', 'forms', 'steps', 'calendar'];
  for (const dir of dirs) {
    const files = (await readdir(join(app, dir))).filter((f) => dir === 'people' || f === 'personSection.tsx' || f === 'groupThings.ts');
    for (const f of files) {
      const text = await readFile(join(app, dir, f), 'utf8');
      assert.ok(!words.test(text), `${dir}/${f} names a concrete group`);
    }
  }
  ok('no section names a concrete group, form or community');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log('app-people-check: all passed');
process.exit(0);
