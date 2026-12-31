/**
 * 2026-12-30 (0170) — HOW ONE ENTERS A GROUP, AND WHO SEES WHAT (documentation/recreatio/GROUP-RULES.md).
 *
 *   1. The sentences: "only" is said only where it is true, nobody who can read is left out, and the words exist in three languages.
 *   2. The description: what is missing is named, answers go only to protected parts, and the document is what the service reads.
 *   3. The parts of a new group: in the one request, with keys only for whom each part is meant; without them the request is as before.
 *   4. Entering: what is still missing, whose name is offered, what the others would see, and that a message carries no unwanted name.
 *   5. On the screen (`NO_BROWSER=1`: without): the sentences and the editor in three languages at 320, 390 and 1280.
 *
 * Who is counted where is checked against rows in a database: `backend/Api.Tests/GroupEntryChecks.cs`.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-group-entry-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { fieldsOf, isMinor, missingOf, prefilled, keptAnswers, shownName, showsWholeName, sentOf, whyNot, REFUSALS } from '${app}groupspace/entry/enter';
export { wordsOf } from '${app}groupspace/entry/requests';
export { toShow, openMine, somethingNew, asksSomething, controllerMark } from '${app}groupspace/entry/mine';
export { readShown } from '${app}groupspace/entry/members';
export { owed, positionWords } from '${app}groupspace/entry/inside';
export { goesTo, givesStill, cannotEnd } from '${app}groupspace/entry/older';
export { nameFor, noteUnnamed } from '${app}chat/unnamed';
export { sendMessage, editMessage, openVersion } from '${app}chat/chat';
export { sendSeatMessage, editSeatMessage } from '${app}seats/seatChat';
export { sentencesOf, listed, offersEntry, sideOf, saidDay } from '${app}groupspace/entry/model';
export { draftOf, linesOf, missingIn, docOf, previewOf, membersOf, freshExtra, isPartDoc, REFUSED, replaceable, rewordedIn, isCorrection } from '${app}groupspace/entry/description';
export { bestRole, ledGroups, open as openFor, asEntrance } from '${app}groupspace/entry/groups';
export { partName } from '${app}groupspace/entry/parts';
export { readBlueprint, planGroup, isStoredGroup } from '${app}groups/groupPlan';
export { buildGroup } from '${app}groups/groupCreate';
export { subgroupsOf } from '${app}people/subgroupsSection';
export { notGroups } from '${app}people/groupsSection';
export { epochAad, isPart } from '${app}areas/area';
export { openSetupValue } from '${app}communities/communityRoot';
export { Ring } from '${app}core/keys';
export { isKept } from '${app}core/copies';
export { aad, Field, newRolePair, seal, open, unwrapKey, toBase64Url, fromBase64Url } from '${app}core/crypto';
`);
const out = join(workspace, 'bundle.mjs');
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.woff2': 'empty' }
});

const ok = (what) => console.log(`  ok  ${what}`);
let fetches = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async () => { fetches += 1; throw new Error('no service in this check'); };
globalThis.window ??= { location: { origin: 'https://example.org', protocol: 'https:', hostname: 'example.org', host: 'example.org', pathname: '/', hash: '', search: '' }, addEventListener: () => undefined, dispatchEvent: () => true };
const id = (n) => `0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;

let b = null;
try {
  const m = await import(pathToFileURL(out).href);
  const words = Object.fromEntries(await Promise.all(['en', 'de', 'pl'].map(async (l) => [l, JSON.parse(await readFile(join(process.cwd(), `src/locales/${l}/groupEntry.json`), 'utf8'))])));

  /* -- 1. The sentences ------------------------------------------------------------------------------------------ */
  console.log('1. who sees what, in sentences');
  const e = (n, label, kept, shown = false) => ({ id: id(n), kind: 'line', identity: 'none', label, help: null, options: null, purpose: 'x', required: true, when: null, kept, shown, until: null, replaces: null });
  const at = (key, administrators, leaders, members, others, added = {}) => {
    const p = { key, administrators, leaders, members, others, links: 0, outside: others > 0, wide: key === 'person' ? leaders + members > 0 : key === 'leaders' && members > 0, everybody: false, ai: false, ...added };
    return { ...p, more: p.outside || p.wide || p.links > 0 || p.everybody || p.ai };
  };
  const parts = [{ key: 'leaders', part: 'leaders' }, { key: 'person', part: 'person' }];
  const entries = [e(1, 'First name', 'leaders', true), e(2, 'Food', 'leaders'), e(3, 'Birthday', 'person')];
  const say = (places, list = entries, of = parts) => m.sentencesOf({ entries: list, parts: of, places });
  const short = (list) => list.map((s) => [s.text, s.entries.map((x) => x.label).join('+'), s.count, s.notes.map((n) => n.text + (n.count === undefined ? '' : `:${n.count}`)).join(' ')]);
  const plain = [at('group', 2, 3, 14, 0), at('person', 2, 0, 0, 0), at('leaders', 2, 3, 0, 0)];
  assert.deepEqual(short(say(plain)), [
    ['sees.group', 'First name', 19, 'sees.ifYouAgree'], ['sees.person', 'Birthday', 2, ''], ['sees.leaders', 'Food', 5, 'sees.leadersToo']
  ], 'what the others may see is not listed a second time for the leaders');
  assert.deepEqual(short(say(plain, [entries[0]])).at(-1), ['sees.leadersAnyway', 'First name', 5, ''], 'nothing on top of it: said without a list');
  assert.deepEqual(short(say(plain, [entries[0], entries[1], e(9, 'Voice', 'person', true)])).at(-1), ['sees.leaders', 'First name+Food', 5, ''], 'the others see something the leaders do not: then the list is whole');
  ok('first what the others see, then only the administrators, then the leaders; the numbers are all who can read');

  const only = (places, list) => say(places, list).some((s) => s.text === 'sees.person');
  const withPerson = (one) => [plain[0], one, plain[2]];
  for (const [why, one, note] of [
    ['a leader reads it', at('person', 2, 1, 0, 0), 'sees.moreInside:1'], ['a member reads it', at('person', 2, 0, 4, 0), 'sees.moreInside:4'],
    ['both', at('person', 2, 1, 4, 0), 'sees.moreInside:5'], ['somebody from outside', at('person', 2, 0, 0, 1), 'sees.moreOutside:1'],
    ['a link', at('person', 2, 0, 0, 0, { links: 1 }), 'sees.links:1'], ['open to everybody', at('person', 2, 0, 0, 0, { everybody: true }), 'sees.everybody'], ['an assistant', at('person', 2, 0, 0, 0, { ai: true }), 'sees.ai']
  ]) {
    assert.ok(!only(withPerson(one)), `not "only": ${why}`);
    const s = say(withPerson(one)).find((x) => x.text === 'sees.personMore');
    assert.ok(s.notes.some((n) => `${n.text}${n.count === undefined ? '' : `:${n.count}`}` === note), `${why}: ${note}`);
    assert.equal(s.count, one.administrators + one.leaders + one.members + one.others, `${why}: everybody is counted`);
  }
  const outside = (...more) => ['group', 'person', 'leaders'].map((key, i) => ({ key, more: more[i] }));
  assert.deepEqual(short(say(outside(false, true, true))), [
    ['sees.group', 'First name', null, 'sees.ifYouAgree'], ['sees.personMore', 'Birthday', null, ''], ['sees.leaders', 'Food', null, 'sees.leadersToo sees.more']
  ], 'whoever has no way in gets no number, and is told all the same that there is somebody more');
  assert.deepEqual(short(say(outside(false, false, false))).map((x) => [x[0], x[3]]), [['sees.group', 'sees.ifYouAgree'], ['sees.person', ''], ['sees.leaders', 'sees.leadersToo']], 'and "only" where it is true');
  assert.deepEqual(short(say(outside(false, true, false), [e(1, 'A', 'person', true)])).at(-1), ['sees.personAnyway', 'A', null, 'sees.more']);
  assert.ok(say(plain).find((s) => s.text === 'sees.leaders').notes.length === 1 && say([plain[0], plain[1], at('leaders', 2, 3, 2, 4, { ai: true })]).find((s) => s.text === 'sees.leaders').notes.map((n) => n.text).join() === 'sees.leadersToo,sees.moreInside,sees.moreOutside,sees.ai');
  ok('"only the administrators" is said only if it is true: 7 ways to break it, each named under the sentence; without numbers the warning stays');

  assert.deepEqual(short(say([at('group', 2, 3, 14, 0, { classes: 7 }), plain[1], plain[2]]))[0], ['sees.group', 'First name', 19, 'sees.ifYouAgree sees.classes:7'], 'whoever only learns with a world of the group is named beside the number, not in it');
  assert.ok(!JSON.stringify(say([at('group', 2, 3, 14, 0, { classes: null }), plain[1], plain[2]])).includes('sees.classes'));

  assert.deepEqual(short(say(plain, [e(1, 'A', 'person', true), e(2, 'B', 'group'), e(3, 'C', 'elsewhere')])).map((x) => x.slice(0, 2)),
    [['sees.group', 'A'], ['sees.group', 'B'], ['sees.personAnyway', 'A'], ['sees.elsewhere', 'C']]);
  assert.deepEqual(short(say([...plain, at('extra-1', 1, 0, 2, 0)], [e(1, 'A', 'extra-1')], [...parts, { key: 'extra-1', part: 'extra' }])).map((x) => x.slice(0, 3)), [['sees.extra', 'A', 3]]);
  let told = 0;
  for (const kept of ['group', 'person', 'leaders', 'elsewhere']) for (const shown of [true, false]) { assert.ok(say(plain, [e(1, 'A', kept, shown)]).length >= 1, `${kept} ${shown}`); told += 1; }
  ok(`no question is left out, wherever its answer lies (${told} ways)`);

  const texts = ['group', 'person', 'personMore', 'personAnyway', 'leaders', 'leadersAnyway', 'leadersToo', 'extra', 'elsewhere', 'ifYouAgree', 'count', 'moreInside', 'moreOutside', 'more', 'links', 'everybody', 'ai', 'classes'];
  for (const l of ['en', 'de', 'pl']) {
    for (const k of texts) assert.ok(words[l].sees[k], `${l} sees.${k}`);
    for (const k of m.REFUSED) assert.ok(words[l].refused[k], `${l} refused.${k}`);
    assert.ok(!/\barea|\bBereich|\bobszar/i.test(JSON.stringify(words[l])), `${l}: says "group"`);
  }
  assert.equal(m.listed(['A', 'B', 'C'], 'de'), 'A, B und C');
  assert.equal(m.listed(['A', 'Who leads it?'], 'en'), 'A and Who leads it');
  ok('the words are there in three languages, and none says "area"');

  /* -- 2. The description ------------------------------------------------------------------------------------------ */
  console.log('2. the description');
  const P = id(10), L = id(11);
  const field = (n, areaId, identityRole = 'none', more = {}) => ({ fieldId: id(n), areaId, kind: 'line', position: n, isRequired: true, identityRole, label: `Q${n}`, help: null, options: [], ...more });
  const settings = (more = {}) => ({
    areaId: id(1), described: false, isClass: false, version: 0, asking: 'no', formId: id(2), controller: { name: 'X' }, doc: null, versions: [], places: plain,
    parts: [{ part: 'person', key: 'person', areaId: P, readers: [id(20)] }, { part: 'leaders', key: 'leaders', areaId: L, readers: [id(20), id(21)] }],
    fields: [{ id: id(3), areaId: L, kind: 'line', identity: 'given_name', required: true }, { id: id(4), areaId: P, kind: 'date', identity: 'born', required: true }, { id: id(5), areaId: P, kind: 'line', identity: 'surname', required: true }], ...more });
  const fields = [field(3, L, 'given_name'), field(4, P, 'born'), field(5, P, 'surname')];
  const first = m.draftOf(settings(), null, [id(30)]);
  assert.deepEqual(Object.values(first.extras).map((x) => x.shown), [true, false, false], 'only a name kept with the leaders is offered to the others');
  assert.deepEqual(m.missingIn(settings(), m.linesOf(settings(), fields, first), first).map((x) => `${x.key}:${x.label ?? ''}`), ['purpose:Q3', 'purpose:Q4', 'purpose:Q5']);
  const full = { ...first, extras: Object.fromEntries(Object.entries(first.extras).map(([k, x]) => [k, { ...x, purpose: ' why ' }])) };
  assert.deepEqual(m.missingIn(settings(), m.linesOf(settings(), fields, full), full), []);
  assert.deepEqual(m.missingIn(settings(), m.linesOf(settings(), fields, full), { ...full, roles: [] }).map((x) => x.key), ['roles']);
  const why = (s, f = fields) => m.missingIn(s, m.linesOf(s, f, full), full).map((x) => x.key);
  assert.deepEqual([why(settings({ controller: null })), why(settings(), []), why(settings(), [field(3, id(99))]), why(settings(), [field(3, L, 'none', { label: null })]), why(settings(), [field(3, L, 'none', { label: 'x'.repeat(201) })])],
    [['controller'], ['questions'], ['place'], ['closed'], ['long']]);
  ok('what is missing is named: who answers for the data, a question, its purpose, where the answer goes, words too long');

  const doc = m.docOf(settings(), full, m.linesOf(settings(), fields, full));
  assert.deepEqual([doc.v, doc.who, doc.roles, doc.parts], [1, 'persons', [id(30)], [{ areaId: P, part: 'person', key: 'person', readers: [id(20)] }, { areaId: L, part: 'leaders', key: 'leaders', readers: [id(20), id(21)] }]]);
  assert.deepEqual(doc.entries.map((x) => [x.id, x.kept, x.shown, x.purpose]), [[id(3), L, true, 'why'], [id(4), P, false, 'why'], [id(5), P, false, 'why']]);
  assert.equal('members' in doc, false);
  const later = settings({ version: 1, described: true, doc: { who: 'both', roles: [id(31)], entries: [{ id: id(4).toUpperCase(), label: 'Q4', purpose: 'told', shown: true, kept: P, when: 'minor', until: '2027-01-01', replaces: id(8) }], members: [id(4)] } });
  const again = m.draftOf(later, null, [id(30)]);
  assert.deepEqual([again.roles, again.extras[id(4)]], [[id(31)], { purpose: 'told', shown: true, when: 'minor', until: '2027-01-01', replaces: id(8), about: null }], 'what is published is where one goes on');
  assert.deepEqual([m.docOf(later, again, m.linesOf(later, fields, again)).who, m.docOf(later, again, m.linesOf(later, fields, again)).members], ['both', [id(4)]], 'who enters and what the members are asked stay as published');
  assert.equal(m.draftOf(later, { roles: [], extras: { [id(4)]: { ...again.extras[id(4)], purpose: 'kept' } } }, []).extras[id(4)].purpose, 'kept', 'what was being written goes before it');
  assert.deepEqual(m.sentencesOf(m.previewOf(settings(), 'X', full, m.linesOf(settings(), fields, full))).map((s) => s.text), ['sees.group', 'sees.person', 'sees.leadersAnyway']);
  ok('the document names parts, readers and questions as the service reads them; the preview uses the same sentences');

  /* A whole group enters, or belongs here: what is asked about it, and what each of its members is asked. */
  {
    const all = [...fields, field(6, L), field(7, L, 'none', { isRequired: false })];
    const with3 = (who, about, members, more = {}) => ({ ...full, who, members, extras: { ...full.extras, [id(6)]: { purpose: 'which', shown: true, when: 'minor', until: null, replaces: null, about: about[0] }, [id(7)]: { purpose: 'who', shown: false, when: null, until: null, replaces: null, about: about[1] }, ...more } });
    const lines = (d, f = all) => m.linesOf(settings(), f, d);
    const lacks = (d, f = all) => m.missingIn(settings(), lines(d, f), d).map((x) => x.key);
    const both = with3('both', ['name', 'lead'], [id(4)]);
    assert.deepEqual([lacks(both), lacks(with3('both', [null, 'lead'], [])), lacks(with3('groups', ['name', 'name'], [])), lacks(with3('persons', ['name', null], [])), lacks(both, all.map((f) => (f.fieldId === id(6) ? { ...f, isRequired: false } : f)))],
      [[], ['groupName'], ['groupNameOnce'], ['aboutPersons'], ['groupNameForm']]);
    const doc2 = m.docOf(settings(), both, lines(both));
    assert.deepEqual([doc2.who, doc2.members, doc2.entries.map((x) => x.about ?? null), doc2.entries[3].when], ['both', [id(4)], [null, null, null, 'name', 'lead'], null]);
    const groups = with3('groups', ['name', 'lead'], []);
    const doc3 = m.docOf(settings(), groups, lines(groups));
    assert.deepEqual([doc3.members, doc3.entries.map((x) => x.shown)], [[id(3), id(4), id(5)], [false, false, false, true, false]], 'only groups: every question about a person is one for the members, and the others see none of it');
    assert.ok(!('members' in m.docOf(settings(), with3('both', ['name', 'lead'], []), lines(both))) && m.membersOf(full, lines(full)) === null, 'nothing asked about the members: no list, and the page says so');
    const kept = m.docOf(settings(), first, m.linesOf(settings(), fields, first));
    assert.ok(kept.who === 'persons' && kept.entries.every((x) => !('about' in x)), 'a group for single people is published as before');
    const seen = m.previewOf(settings(), 'X', both, lines(both));
    const ids = (side) => m.sideOf(seen, side).entries.map((x) => x.id);
    assert.deepEqual([ids('person'), ids('group'), ids('member')], [[id(3), id(4), id(5)], [id(6), id(7)], [id(4)]]);
    assert.ok(m.sideOf({ ...seen, members: [id(3).toUpperCase()] }, 'member').entries.every((x) => x.id === id(3) && !x.shown), 'what a member sends is never said to be seen by the others');
    ok('a whole group: its name is asked once and has to be there; each side reads only what it is asked; what members send is shown to nobody else');

    const role = (n, people, elsewhere = false, open = false) => ({ roleId: id(n), people, elsewhere, open });
    const best = (roles, not = []) => m.bestRole(roles, (x) => !not.includes(x))?.roleId ?? null;
    assert.deepEqual([best([]), best([role(1, 1), role(2, 3)]), best([role(1, 9, true), role(2, 1)]), best([role(1, 9), role(2, 1)], [id(1)]), best([role(1, 9)], [id(1)]), best([role(1, 9, false, true), role(2, 1)]), best([role(1, 9, false, true)])], [null, id(2), id(2), id(2), null, id(2), null],
      'the role that leads only this group, with the most people; none one does not hold, and none that a link or another role leads to');
    const row = (n, more = {}) => ({ areaId: id(n), name: 'G', myLevel: 'admin', personal: false, ownChat: null, partOf: null, ...more });
    assert.deepEqual(m.ledGroups([row(1), row(2), row(3, { myLevel: 'write' }), row(4, { personal: true }), row(5, { partOf: id(2) })], id(1).toUpperCase()).map((a) => a.areaId), [id(2)], 'groups one leads: not this one, no part, not the own one');
    const going = (mine, more = {}) => ({ open: true, entries: [e(1, 'A', 'leaders')], mine, ...more });
    const said = (state, again = false) => ({ memberId: id(9).toUpperCase(), at: '', state, again });
    assert.deepEqual([going([]), going([said('sent')]), going([said('nothing')]), going([said('nothing', true)]), going([], { open: false }), going([], { entries: [] })].map((g) => m.openFor(g, id(9))), [true, false, false, true, false, false], 'asked until one has answered, and again only if something new is asked');
    ok('with which role a group enters, which groups one can bring, and who is still asked');
    for (const l of ['en', 'de', 'pl']) {
      const its = JSON.parse(await readFile(join(process.cwd(), `src/locales/${l}/groupGoing.json`), 'utf8'));
      assert.ok(!/\barea|\bBereich|\bobszar/i.test(JSON.stringify(its)), `${l}: says "group"`);
      for (const k of ['group', 'person', 'personMore', 'personAnyway', 'leaders', 'extra', 'elsewhere']) assert.ok(its.sees[k].includes('{group}') && its.sees[k].includes('{what}'), `${l}: whoever is asked by another group reads its name in ${k}`);
    }
    ok('a member of another group reads in each sentence whose people see it');
  }

  /* -- 3. The parts of a new group ------------------------------------------------------------------------------------ */
  console.log('3. the protected parts of a new group');
  const PERSON = id(500);
  const pair = await m.newRolePair();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const person = {
    id: PERSON, kind: 'person', isPersonal: true, createdAt: '2026-12-25T00:00:00Z', displayNameSealed: null, keyLayout: 0, wrapPublicKey: m.toBase64Url(pair.wrapPublicKey), signPublicKey: m.toBase64Url(pair.signPublicKey),
    wrapPrivateSealed: m.toBase64Url(await m.seal(key, m.aad('kernel', 'role', PERSON, m.Field.RoleWrapPrivate, 1), pair.wrapPrivateKey)),
    signPrivateSealed: m.toBase64Url(await m.seal(key, m.aad('kernel', 'role', PERSON, m.Field.RoleSignPrivate, 1), pair.signPrivateKey))
  };
  const ring = m.Ring.ofRoles([{ role: person, key }]);
  const bp = m.readBlueprint(JSON.parse(await readFile(join(process.cwd(), 'src/app/groups/blueprints/confirmation-year.json'), 'utf8')), 'built-in').blueprint;
  const plan = m.planGroup(bp, 'Quiet Meadow', 'en');
  const make = (withParts) => m.buildGroup(ring, person, bp, plan, null, undefined, new Date('2026-12-30T10:00:00Z'), withParts);
  const without = await make(false);
  assert.ok(!('parts' in without.batch), 'without: the request as it always was');
  const made = await make(true);
  assert.equal(fetches, 0, 'nothing was sent while computing');
  const batch = made.batch;
  const roles = made.stored.roles;
  const [leads, helps, takes] = [roles.catechists, roles.animators, roles.candidates];
  assert.ok(leads && helps && takes);
  assert.deepEqual(batch.parts.map((p) => [p.part, p.area.parentAreaId, p.area.name, p.grants.map((g) => [g.roleId, g.certificate.capability])]), [
    ['person', made.areaId, 'Quiet Meadow · personal data', [[leads, 'admin']]], ['leaders', made.areaId, 'Quiet Meadow · leaders', [[leads, 'admin'], [helps, 'write']]]]);
  assert.ok(!JSON.stringify(batch.parts).includes(takes), 'whoever only takes part is in no part');
  assert.deepEqual([batch.grants.length, batch.roles.length], [without.batch.grants.length, without.batch.roles.length], 'the group itself gets nothing more');
  const priv = pair.wrapPrivateKey;
  const keyOf = async (p) => m.unwrapKey(priv, m.epochAad(p.area.areaId, 1), m.fromBase64Url(p.area.wrappedKey));
  const keys = [];
  for (const p of batch.parts) {
    const k = await keyOf(p);
    keys.push(m.toBase64Url(k));
    const inside = await m.openSetupValue(k, p.area.areaId, m.fromBase64Url(p.setup.sealed));
    assert.deepEqual(inside, { kind: 'part', part: p.part, of: made.areaId });
    assert.ok(m.isPartDoc(inside) && !m.isStoredGroup(inside), 'an older app takes it for no group');
    assert.equal(await m.openSetupValue(made.key, p.area.areaId, m.fromBase64Url(p.setup.sealed)), undefined, 'the key of the group does not open it');
    const holders = [{ roleId: p.intake.sealedForRoleId, privateSealed: p.intake.privateSealed }, ...p.intake.holders];
    assert.deepEqual(holders.map((h) => h.roleId), p.grants.map((g) => g.roleId), 'who reads the part opens its answers, nobody else');
    assert.equal(new Set(holders.map((h) => h.privateSealed)).size, holders.length);
  }
  assert.equal(new Set([...keys, m.toBase64Url(made.key)]).size, 3, 'three keys, none the same');
  assert.deepEqual(await m.buildGroup(ring, person, bp, { ...plan, roles: plan.roles.filter((r) => r.capability !== 'admin') }, null, undefined, new Date(), true).then((x) => 'parts' in x.batch), false);
  assert.ok(m.partName('x'.repeat(120), 'person').length === 120 && m.partName('x'.repeat(120), 'person').endsWith('personal data'));
  ok('two parts in the one request: own keys, readers and envelopes only for whoever leads (and helps); without leading roles no parts');

  /* In a weekly group every member may write: they are no leaders for that. */
  for (const file of (await readdir(join(process.cwd(), 'src/app/groups/blueprints'))).filter((f) => f.endsWith('.json'))) {
    const one = m.readBlueprint(JSON.parse(await readFile(join(process.cwd(), 'src/app/groups/blueprints', file), 'utf8')), 'built-in').blueprint;
    const its = await m.buildGroup(ring, person, one, m.planGroup(one, 'X', 'en'), null, undefined, new Date(), true);
    const of = (...rights) => one.positions.filter((p) => rights.includes(p.rights)).map((p) => its.stored.roles[p.key]).sort();
    assert.deepEqual(its.batch.parts.map((p) => p.grants.map((g) => g.roleId).sort()), [of('lead'), of('lead', 'cooperate')], `${file}: who reads the parts`);
  }
  ok('of every blueprint: only who leads reads the person part, only who leads or helps the leaders\' part, however much the members may write');

  const rows = [{ areaId: id(1), name: 'G', parentAreaId: null }, { areaId: P, name: 'G · p', parentAreaId: id(1), partOf: id(1), part: 'person' }, { areaId: id(12), name: 'Sub', parentAreaId: id(1) }];
  assert.deepEqual([m.subgroupsOf(rows, id(1)).map((a) => a.name), [...m.notGroups(rows)], rows.map((a) => m.isPart(a))], [['Sub'], [P], [false, true, false]]);
  assert.deepEqual([[true, true], [true, false], [false, true], [false, false]].map(([describe, enter]) => m.offersEntry({ describe, enter })), [true, false, false, false]);
  assert.ok(m.isKept(`/area/${id(1)}/entry`) && !m.isKept(`/workspace/area/${id(1)}/entry`));
  ok('a part is no group in the lists; nothing is offered until people can also enter; the overview is kept for a time without network');

  /* -- 4. Entering ------------------------------------------------------------------------------------------------------- */
  console.log('4. entering');
  const E = [
    { ...e(1, 'First name', 'leaders', true), identity: 'given_name' }, { ...e(2, 'Surname', 'leaders', true), identity: 'surname' }, { ...e(3, 'Birthday', 'person'), kind: 'date', identity: 'born' },
    { ...e(4, 'Parents agree', 'person'), kind: 'consent', when: 'minor' }, { ...e(5, 'Food', 'leaders'), required: false }];
  const day = new Date(2026, 11, 31);
  const lacks = (a) => m.missingOf(E, a, day).map((x) => x.label);
  const base = { [id(1)]: 'Ada', [id(2)]: 'Meadow' };
  assert.deepEqual([lacks({}), lacks({ ...base, [id(3)]: '1990-01-01' }), lacks({ ...base, [id(3)]: '2009-01-01' }), lacks({ ...base, [id(3)]: '2008-12-31' }), lacks({ ...base, [id(3)]: '2009-01-01', [id(4)]: 'tak: yes' })],
    [['First name', 'Surname', 'Birthday'], [], ['Parents agree'], [], []]);
  assert.deepEqual([m.isMinor(E, {}, day), m.isMinor(E.slice(0, 2), base, day)], [null, null]);
  assert.deepEqual([...m.fieldsOf({ entries: E }, 'MINOR').values()].map((f) => [f.isRequired, f.help]), [[true, null], [true, null], [true, null], [false, null], [false, null]]);
  ok('what is missing is named; what only a minor has to say is asked on the last day before the 18th birthday and not on it');
  assert.deepEqual([m.prefilled(E, 'Ada Maria Meadow'), m.prefilled(E, 'Ada'), m.prefilled(E.slice(4), 'Ada Meadow'), m.prefilled(E, null)], [{ [id(1)]: 'Ada Maria', [id(2)]: 'Meadow' }, { [id(1)]: 'Ada' }, {}, {}]);
  assert.deepEqual(m.keptAnswers(E.slice(1), { ...base, x: 'y' }), { [id(2)]: 'Meadow' });
  const half = E.map((x) => (x.identity === 'surname' ? { ...x, shown: false } : x));
  assert.deepEqual([m.shownName(E, base), m.shownName(half, base), m.shownName(E.map((x) => ({ ...x, shown: false })), base)], ['Ada Meadow', 'Ada', null], 'the others see no part of the name the group does not show');
  assert.deepEqual([m.showsWholeName(E), m.showsWholeName(half), m.showsWholeName(E.slice(2))], [true, false, false], 'the name of the account is written only where all of it may be seen');
  const asks = m.wordsOf(half, new Map([[id(1).toUpperCase(), 'Ada'], [id(2), 'Meadow'], [id(5), 'no nuts'], [id(4), 'tak: x']]));
  assert.deepEqual([asks.name, asks.shown, asks.answers.map((a) => a.label)], ['Ada Meadow', 'Ada', ['Parents agree', 'Food']], 'who leads reads all of it and writes down only what the others may see');
  for (const l of ['en', 'de', 'pl']) for (const k of m.REFUSALS) assert.ok(words[l].enter.no[k], `${l} enter.no.${k}`);
  ok('the name for the others is made only of what the group shows them; every refusal has its words');
  /* Inside: what the others may see now, what somebody still owes, where an older answer would go. */
  const S = [...E.slice(0, 2), { ...e(6, 'Voice', 'leaders', true) }, { ...e(7, 'Town', 'leaders', true) }];
  const said = { [id(1)]: 'First name', [id(2)]: 'Surname', [id(6)]: 'Voice' };
  const mineOf = (ids, cleared = []) => m.toShow(S, { allowed: ids.map((one) => ({ id: one, label: said[one] })), cleared }, new Map([[id(1), 'Ada'], [id(2), 'Meadow'], [id(6), ' Alto '], [id(7), 'Riverton']]));
  assert.deepEqual([mineOf([id(1), id(2), id(6)]).name, mineOf([id(1), id(2), id(6)]).shown], ['Ada Meadow', [{ id: id(6), label: 'Voice', value: 'Alto' }]], 'only what the version one said yes to had shown: a town shown since then stays closed');
  assert.deepEqual([mineOf([]).name, mineOf([]).shown, mineOf([id(6)], [id(6)]).shown], [null, [], []], 'nothing without a yes, nothing that was deleted');
  assert.deepEqual([m.saidDay('1990-05-01', 'de'), m.saidDay('1990-05-01x', 'de'), m.saidDay('2026-99-99', 'de')], ['1. Mai 1990', '1990-05-01x', '2026-99-99'], 'a day is said as one says it');
  assert.deepEqual(m.toShow([{ ...S[2], kind: 'consent' }], { allowed: [{ id: id(6), label: 'Voice' }], cleared: [] }, new Map([[id(6), 'something else']])).shown, [], 'a permission nobody gave is not shown as one');
  assert.deepEqual(m.toShow(S.map((x) => (x.id === id(6) ? { ...x, shown: false } : x)), { allowed: [{ id: id(6), label: 'Voice' }], cleared: [] }, new Map([[id(6), 'Alto']])).shown, [], 'nothing the group does not show any more');
  assert.deepEqual(m.toShow([{ ...S[2], label: 'Allergy' }], { allowed: [{ id: id(6), label: 'Voice' }], cleared: [] }, new Map([[id(6), 'Alto']])).shown, [{ id: id(6), label: 'Voice', value: 'Alto' }], 'an answer stands under the words one said yes to, never under newer ones');
  const none = { added: [], shown: [], purpose: [], wording: [], details: [], required: [], until: [], controller: false };
  assert.deepEqual([{}, { purpose: ['x'] }, { wording: [{ id: 'x', before: 'y' }] }, { details: ['x'] }, { until: ['x'] }, { controller: true }, { required: ['x'] }, { shown: ['x'] }].map((x) => [m.somethingNew({ news: { ...none, ...x } }), m.asksSomething({ news: { ...none, ...x } })]),
    [[false, false], [true, false], [true, false], [true, false], [true, false], [true, false], [true, true], [true, true]], 'what is told, and what is asked');
  assert.deepEqual([m.controllerMark({ controller: null }), m.controllerMark({ controller: { name: 'x', id: 'AB', version: 3 } })], [null, 'ab:3']);

  /* A published question keeps its meaning: the same examples as in the check of the service. */
  for (const [before, now, small] of [
    ['Hat dein Kind eine Alergie?', 'Hat dein Kind eine Allergie?', true], ['Czy masz jakieś alergje', 'Czy masz jakieś alergie?', true], ['Adress of the parents', 'Address of the parents', true], ['Vorname, Nachname', 'Vorname und Nachname', false],
    ['Mein Kind darf alleine nach Hause gehen', 'Mein Kind darf nicht alleine nach Hause gehen', false], ['Hat dein Kind keine Allergie?', 'Hat dein Kind eine Allergie?', false], ['Hat dein Kind eine Allergie?', 'Hat dein Kind keine Allergie?', false],
    ['Mein Kind darf nicht schwimmen', 'Mein Kind darf schwimmen', false], ['Mein Kind darf nicht schwimmen', 'Mein Kind darf nichts schwimmen', false], ['Moje dziecko nie może pływać', 'Moje dziecko może pływać', false],
    ['Bez orzechów', 'Brak orzechów', false], ['Tylko dla dorosłych', 'Tyle dla dorosłych', false], ['My child may never swim', 'My child may ever swim', false], ['I agree without photos', 'I agree with photos', false],
    ['Only with my parents', 'Holy with my parents', false], ['Older than 16', 'Older than 18', false], ['Klasse 3a', 'Klasse 3b', false], ['My child is healthy', 'My child is unhealthy', false], ['Ich bin gesund', 'Ich bin ungesund', false],
    ['Ich darf das', 'Ich darf was', false], ['Name des Vaters', 'Name der Mutter', false], ['Telefon', 'Telefonnummer', false],
    ['Wohnort', 'Wohnung', false], ['Reise2026', 'Reise2027', false], ['Telefon', 'Telefon der Eltern', false],
    ['Telephone of the mohter', 'Telephone of the mother', true], ['Telephone of the mother', 'Telephone of the father', false], ['Treffen am Montag', 'Treffen am Sonntag', false], ['Fahrt im Juni', 'Fahrt im Juli', false], ['Trip in June', 'Trip in July', false], ['Seit zwei Jahren', 'Seit drei Jahren', false], ['Is it legal', 'Is it illegal', false], ['Maximum height', 'Minimum height', false], ['Das darf es immer', 'Das darf es nimmer', false], ['Adresse der\u202fEltren', 'Adresse der Eltern', true]
  ]) assert.equal(m.isCorrection(before, now), small, `"${before}" → "${now}"`);
  /* The two lists of words that turn a sentence round are one. */
  const listed = async (path, from, to) => { const s = await readFile(join(process.cwd(), path), 'utf8'); return s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from))); };
  const here = [...(await listed('src/app/groupspace/entry/description.ts', 'const TURNING', ').split')).matchAll(/'([^']+)'/g)].flatMap((x) => x[1].trim().split(' '));
  const there = [...(await listed('../backend/Api/Areas/Entry.Version.cs', '> Turning = new', '};')).matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  assert.ok(here.length > 75 && new Set(here).size === here.length);
  assert.deepEqual([...here].sort(), [...new Set(there)].sort(), 'the page and the service know the same words');
  assert.deepEqual([['Telefon', 'Telefn'], ['What dont you eat', "What don't you eat?"], ['Phone', "Parents' phone"], ['Food', 'Birthday']].map((x) => m.isCorrection(...x)), [true, true, false, false]);
  const line = (n, label, kind = 'line', help = null) => ({ field: { fieldId: id(n), label, kind, help }, extra: { purpose: 'x' }, part: {} });
  const was = { controller: {}, parts: [], doc: { entries: [{ id: id(1), label: 'Food' }, { id: id(2).toUpperCase(), label: 'I agree', help: 'to photographs' }] } };
  assert.deepEqual(m.rewordedIn(was, [line(1, 'Foods '), line(2, 'I agree', 'consent', 'to photographs on the internet'), line(3, 'New')]).map((r) => [r.id, r.before, r.now, r.small]),
    [[id(1), 'Food', 'Foods', true], [id(2), 'to photographs', 'to photographs on the internet', false]], 'the words of a permission count as well');
  assert.deepEqual(m.missingIn(was, [line(1, 'Illnesses')], { roles: ['x'], who: 'persons', members: null, extras: {} }).map((x) => [x.key, x.label]), [['meaning', 'Food']], 'another question under the same number is not published');
  assert.deepEqual(m.missingIn(was, [line(1, 'Foods')], { roles: ['x'], who: 'persons', members: null, extras: {} }), []);
  ok('a published question keeps its meaning; what is new is told or asked; an answer stands under the words one allowed');
  assert.deepEqual([m.readShown('{'), m.readShown('null'), m.readShown('{"shown":[1,{"id":"a","label":"b"},{"id":"a","label":"b","value":"c"}]}')], [[], [], [{ id: 'a', label: 'b', value: 'c' }]], 'what another browser wrote is looked at before it is shown');
  const owes = (born, missing = [], maybe = [id(4)]) => m.owed(E, { missing, maybe }, new Map(born === null ? [] : [[id(3), born]]), day);
  assert.deepEqual([owes('1990-01-01'), owes('2015-01-01'), owes(null), owes('1990-01-01', [id(2).toUpperCase()])], [[], ['Parents agree'], [], ['Surname']], 'what only a minor owes is missing only from a minor');
  assert.deepEqual([[{ identityRole: 'surname', kind: 'line' }], [{ identityRole: 'none', kind: 'text' }, { identityRole: 'phone', kind: 'line' }], [{ identityRole: 'none', kind: 'consent' }]].map(m.goesTo), ['leaders', 'person', 'person']);
  const asked1 = { doc: { entries: [{ id: id(1), label: 'Old one' }] } };
  assert.deepEqual([m.replaceable(asked1, { published: false, field: { fieldId: id(9) } }).map((x) => x.label), m.replaceable(asked1, { published: true, field: { fieldId: id(9) } }), m.replaceable({ doc: null }, { published: false, field: { fieldId: id(9) } })], [['Old one'], [], []], 'only a new question takes the place of one that was asked');
  const past = (forms, small) => ({ forms, small, links: [] });
  assert.deepEqual([m.givesStill(past([], [])), m.cannotEnd(past([{ mayChange: true }], [{ used: false }])), m.cannotEnd(past([], [{ used: true }]))], [false, false, true]);
  assert.deepEqual(m.positionWords([id(1), id(2).toUpperCase(), id(3)], [{ roleId: id(2), word: 'Members' }, { roleId: null, word: 'x' }], new Map([[id(1), 'Parents'], [id(2), 'zz']])), ['Parents', 'Members'], 'a role is called what the group calls it, also for somebody who does not hold it');
  ok('inside: the others see only what was shown when one agreed; what is missing; where answers of before would go');

  m.noteUnnamed(id(1), [id(2)]);
  assert.deepEqual([m.nameFor(id(1).toUpperCase(), id(2).toUpperCase(), 'Ada'), m.nameFor(id(1), id(3), 'Ben'), m.nameFor(id(4), id(2), 'Ada')], [null, 'Ben', 'Ada']);
  /* Sent and corrected, by an account and by a place: the text goes out without the name, and says so. A name may go out only where it is allowed. */
  {
    const pair = await m.newRolePair(), roleKey = crypto.getRandomValues(new Uint8Array(32)), text = new Map([[1, crypto.getRandomValues(new Uint8Array(32))]]);
    const closed = async (what, field) => m.toBase64Url(await m.seal(roleKey, m.aad('kernel', 'role', id(2), field, 1), what));
    const ring = m.Ring.ofRoles([{ key: roleKey, role: {
      id: id(2), kind: 'person', isPersonal: true, displayNameSealed: null, keyLayout: 0, wrapPublicKey: m.toBase64Url(pair.wrapPublicKey), signPublicKey: m.toBase64Url(pair.signPublicKey),
      wrapPrivateSealed: await closed(pair.wrapPrivateKey, m.Field.RoleWrapPrivate), signPrivateSealed: await closed(pair.signPrivateKey, m.Field.RoleSignPrivate)
    } }]);
    const of = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const identity = { signPrivateKey: new Uint8Array(await crypto.subtle.exportKey('pkcs8', of.privateKey)) };
    const before = globalThis.fetch;
    let body = null;
    globalThis.fetch = async (_url, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ messageId: body.messageId, createdAt: '', version: 2, editedAt: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
    const went = async (messageId) => [(await m.openVersion(text, messageId ?? body.messageId, id(2), body)).name ?? null, body.unnamed];
    for (const [chat, want] of [[id(1), [null, true]], [id(4), ['Ada', false]]]) {
      await m.sendMessage(ring, chat, text, id(2), 'Hello', 'Ada');
      assert.deepEqual(await went(), want, 'sent');
      await m.editMessage(ring, chat, id(77), text, id(2), 'Hello again', 'Ada', 2);
      assert.deepEqual(await went(id(77)), want, 'corrected');
      await m.sendSeatMessage('T', id(2), chat, text, identity, 'Hello', 'Ada');
      assert.deepEqual(await went(), want, 'sent by a place');
      await m.editSeatMessage('T', id(2), chat, id(77), text, identity, 'Hello again', 'Ada', 2);
      assert.deepEqual(await went(id(77)), want, 'corrected by a place');
    }
    globalThis.fetch = before;
  }
  m.noteUnnamed(id(1), undefined);
  assert.equal(m.nameFor(id(1), id(2), 'Ada'), 'Ada');
  ok('a message of somebody who does not show their name carries none, in this conversation only');

  /* -- 5. On the screen ------------------------------------------------------------------------------------------------- */
  if (process.env.NO_BROWSER === '1') console.log('  browser part skipped');
  else {
    console.log('5. on the screen');
    assert.ok(findBrowser() !== null, 'a browser is there (or NO_BROWSER=1)');
    globalThis.fetch = realFetch;
    const page = await buildPage(workspace, 'groupEntry', join(process.cwd(), 'scripts/harness/groupEntry.tsx'), {
      lang: 'en', body: 'margin:0', alias: [[/\/ringOf$/, join(process.cwd(), 'scripts/harness/stubGroupKeys.ts')]],
      /* What the app's own build does with `import.meta.glob`: each blueprint file by its path. */
      setup: (one) => one.onLoad({ filter: /[\\/]groups[\\/]blueprints\.ts$/ }, async (file) => {
        const files = (await readdir(join(process.cwd(), 'src/app/groups/blueprints'))).filter((f) => f.endsWith('.json'));
        const source = await readFile(file.path, 'utf8');
        const found = /import\.meta\.glob<unknown>\([^)]*\)/;
        assert.ok(found.test(source), 'the blueprints are still read with import.meta.glob');
        return { contents: source.replace(found, `{ ${files.map((f) => `'./blueprints/${f}': () => import('./blueprints/${f}').then((m) => m.default)`).join(', ')} }`), loader: 'ts', resolveDir: join(file.path, '..') };
      })
    });
    b = await launch({ page, width: 390, height: 844, touch: true });
    const shots = process.env.SHOTS;
    /* `SHOTS=<folder>`: every screen as a picture, the whole length of it. */
    const shot = async (name) => {
      if (!shots) return;
      const { width, height } = (await b.send('Page.getLayoutMetrics')).result.cssContentSize;
      const { result } = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
      await writeFile(join(shots, `${name}.png`), Buffer.from(result.data, 'base64'));
    };
    const look = `(() => {
      const show = (e) => e.getClientRects().length > 0;
      const pressed = [...document.querySelectorAll('[data-group-entry] :is(a, button, input, textarea, summary), .ge summary')].filter(show);
      return { wide: document.documentElement.scrollWidth, h1: document.querySelectorAll('h1').length, text: document.body.innerText,
        small: pressed.filter((e) => !e.matches('a.wk-link, [type=checkbox], [type=radio]') && e.getBoundingClientRect().height < 43.5).map((e) => (e.className || e.tagName) + ' ' + e.textContent.slice(0, 20)) };
    })()`;
    const has = (sel, ms = 8000) => b.until(`!!document.querySelector(${JSON.stringify(sel)})`, ms);
    const press = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const wrong = [];
    let seen = 0;
    const measure = async (name, width) => {
      const v = await b.eval(look);
      if (v.wide > width) wrong.push(`${name}: ${v.wide} px wide`);
      if (v.h1 !== 1) wrong.push(`${name}: ${v.h1} main headings`);
      if (v.small.length > 0) wrong.push(`${name}: too small to press: ${v.small.join(' | ')}`);
      if (/group(Entry|Going)\.|\{\w+\}|undefined/.test(v.text)) wrong.push(`${name}: a text is missing: ${v.text.match(/.*(group(?:Entry|Going)\.|\{\w+\}|undefined).*/)?.[0]}`);
      seen += 1;
      await shot(name);
      return v.text;
    };
    const type = (sel, text) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); e.blur(); })()`);

    const going = Object.fromEntries(await Promise.all(['en', 'de', 'pl'].map(async (l) => [l, JSON.parse(await readFile(join(process.cwd(), `src/locales/${l}/groupGoing.json`), 'utf8'))])));
    for (const [width, height, lang, mode] of [[320, 640, 'de', 'light'], [320, 640, 'pl', 'dark'], [390, 844, 'en', 'light'], [390, 844, 'pl', 'light'], [1280, 860, 'en', 'dark'], [1280, 860, 'de', 'light']]) {
      await b.size(width, height, width < 700);
      const tag = `${width}-${lang}`;
      for (const one of ['plain', 'odd', 'stranger', 'nobody', 'nothing']) {
        await b.open(`view=overview&case=${one}&lang=${lang}&mode=${mode}`, 60);
        assert.ok(await has('[data-entry-overview]'), `${one} stands there`);
        if (one === 'plain') await b.eval("document.querySelectorAll('.ge details').forEach((d) => { d.open = true; })");
        const text = await measure(`overview-${one}-${tag}`, width);
        assert.equal(await b.eval("document.querySelectorAll('[data-live]').length"), one === 'odd' ? 1 : 0, `${one}: that anybody joins the open lesson, only while there is one`);
        if (one === 'stranger') assert.ok(!/\d+ (people|Personen|os)/.test(text), 'no number for somebody without a way in');
      }

      /* Whole groups enter too: three sides, and who comes in is always said. */
      for (const one of ['both', 'groups', 'silent']) {
        await b.open(`view=sides&case=${one}&lang=${lang}&mode=${mode}`, 60);
        assert.ok(await has('[data-entry-sides]'), `groups: ${one} stands there`);
        const text = await measure(`sides-${one}-${tag}`, width);
        assert.ok(text.includes(going[lang].sides.along), `groups: ${one}: who comes in with a group (${lang})`);
        assert.equal(text.includes(going[lang].sides.nothing), one === 'silent', `groups: ${one}: whether anything is asked about the members (${lang})`);
        assert.equal(text.includes(going[lang].sides.themselves), one !== 'silent', `groups: ${one}: that each member decides alone (${lang})`);
        assert.equal(await b.eval("document.querySelectorAll('[data-entry-overview]').length"), one === 'groups' ? 2 : 3, `groups: ${one}: the sides`);
        assert.equal(await b.eval("document.querySelectorAll('[data-live]').length"), one === 'both' ? 1 : 0, `groups: ${one}: the open lesson, once`);
      }

      /* From nothing to a published description. */
      await b.open(`view=edit&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-begin]', 30000), 'the editor stands there');
      await measure(`edit-begin-${tag}`, width);
      await press('[data-entry-begin]');
      assert.ok(await b.until("document.querySelectorAll('[data-question]').length === 2", 20000), 'two questions to begin with');
      assert.ok(await b.eval("document.querySelector('[data-entry-look]').disabled"), 'without a purpose nothing can be published');
      await measure(`edit-questions-${tag}`, width);
      for (const n of [0, 1]) await b.eval(`(() => { const e = document.querySelectorAll('[data-purpose]')[${n}]; e.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Reason ${n}'); e.dispatchEvent(new Event('input', { bubbles: true })); e.blur(); })()`);
      assert.ok(await b.until("!document.querySelector('[data-entry-look]').disabled"), 'now it can be looked at');
      await press('[data-entry-look]');
      assert.ok(await has('[data-group-entry=preview] [data-entry-overview]'), 'first what others will read');
      assert.equal(await b.eval("window.__sent.some((s) => s.path.endsWith('/entry/version'))"), false, 'looking publishes nothing');
      await measure(`edit-preview-${tag}`, width);
      await type('[data-entry-leader-name] input', 'Alma Leitfaden');
      await press('[data-entry-publish]');
      assert.ok(await has('[data-entry-note]', 20000), 'published, and said so');
      const doc1 = await b.eval("window.__sent.filter((s) => s.path.endsWith('/entry/version')).map((s) => s.body)");
      assert.equal(doc1.length, 1);
      const own = await b.eval("window.__sent.filter((s) => s.path.endsWith('/names')).map((s) => s.body)");
      assert.deepEqual([own.length, own[0]?.roleId === own[0]?.byRoleId, JSON.stringify(own).includes('Alma')], [1, true, false], 'whoever leads writes down the name they show, sealed, themselves');
      assert.deepEqual([doc1[0].base, doc1[0].doc.entries.map((x) => [x.purpose, x.shown]), doc1[0].doc.parts.map((p) => p.part).sort()], [0, [['Reason 0', true], ['Reason 1', true]], ['leaders', 'person']]);
    }

    /* The words of a draft are kept sealed, a refusal and a lost network are said. */
    await b.size(390, 844, true);
    assert.equal(await b.eval("JSON.stringify(window.__sent.filter((s) => s.path.endsWith('/setup'))).includes('Reason')"), false, 'the draft goes out sealed');
    assert.ok(await b.eval("window.__sent.some((s) => s.path.endsWith('/setup'))"));
    await b.open('view=edit&lang=en', 60);
    assert.ok(await has('[data-entry-begin]', 30000));
    await press('[data-entry-begin]');
    assert.ok(await b.until("document.querySelectorAll('[data-question]').length === 2", 20000));
    for (const n of [0, 1]) await b.eval(`(() => { const e = document.querySelectorAll('[data-purpose]')[${n}]; e.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'Reason ${n}'); e.dispatchEvent(new Event('input', { bubbles: true })); e.blur(); })()`);
    await b.until("!document.querySelector('[data-entry-look]').disabled");
    await press('[data-entry-look]');
    await has('[data-entry-publish]');
    for (const [code, want] of [['readers', words.en.refused.readers], ['changed', words.en.refused.changed], ['seats', words.en.refused.seats]]) {
      await b.eval(`window.__refuse = '${code}'`);
      await press('[data-entry-publish]');
      assert.ok(await b.until(`document.querySelector('[data-entry-error]')?.textContent === ${JSON.stringify(want)}`), `refused: ${code}`);
    }
    await b.eval('window.__refuse = undefined; window.__offline = true');
    await press('[data-entry-publish]');
    assert.ok(await b.until(`document.querySelector('[data-entry-error]')?.textContent === ${JSON.stringify(words.en.offline)}`, 20000), 'no network: nothing was sent');
    ok('from nothing to a published description; the draft goes out sealed; refusals and a lost network are said in own words');

    /* The words of a published question: a corrected letter is confirmed, anything else is another question. */
    await b.eval('window.__offline = false');
    await press('[data-entry-publish]');
    assert.ok(await has('[data-entry-note]', 20000));
    const again = async (label) => {
      await b.eval(`window.__state.doc.entries[0].label = ${JSON.stringify(label)}`);
      await press('[data-entry-asking]');
      await b.sleep(600);
    };
    await again('Frst name');
    await press('[data-entry-look]');
    assert.ok(await has('[data-entry-reworded="1"]'), 'other words than were published: said');
    assert.equal(await b.eval("document.querySelector('[data-entry-publish]').disabled && !document.querySelector('[data-entry-spelling]').checked"), true, 'not published before somebody says it is only the spelling');
    await measure('edit-reworded', 390);
    await press('[data-entry-spelling]');
    await b.until("!document.querySelector('[data-entry-publish]').disabled");
    await press('[data-entry-publish]');
    assert.ok(await has('[data-entry-note]', 20000));
    assert.equal(await b.eval("window.__sent.filter((s) => s.path.endsWith('/entry/version')).pop().body.reworded.length"), 1, 'and the service is told so');
    await again('Something else entirely');
    assert.ok(await b.until("document.querySelector('[data-entry-look]').disabled && document.querySelector('[data-entry-missing]')?.textContent.includes('Something else entirely')", 20000), 'another question is a new one');
    ok('a published question keeps its words: a correction is confirmed and told, anything else is not published');

    for (const [one, want] of [['class', 'class'], ['older', 'older'], ['notMine', 'notMine']]) {
      await b.open(`view=edit&case=${one}&lang=en`, 60);
      assert.ok(await has(`[data-entry-closed=${want}]`, 30000), `closed: ${one}`);
      assert.equal(await b.eval("document.querySelectorAll('[data-entry-begin], [data-entry-look]').length"), 0);
    }
    await b.open('view=edit&case=nobody&lang=en', 60);
    assert.ok(await has('[data-entry-controller]', 30000), 'nobody answers for the data: said, with the way to it');
    for (const [one, sel] of [['plain', '[data-entry-overview]'], ['none', '[data-group-entry=who]']]) {
      await b.open(`view=who&case=${one}&lang=en`, 60);
      assert.ok(await has(sel, 30000), `who sees: ${one}`);
      await measure(`who-${one}`, 390);
    }
    ok('a class, an older group and a part one does not lead: said, and nothing to press');

    /* `today`: people cannot enter through a description yet — a group is made exactly as before, and its members may change things. */
    for (const [one, lang, width] of [['plain', 'de', 320], ['nobody', 'pl', 390], ['old', 'en', 1280], ['today', 'de', 390]]) {
      await b.size(width, 860, width < 700);
      await b.open(`view=new&case=${one}&lang=${lang}`, 60);
      assert.ok(await has('[data-group-kind]', 30000));
      const kinds = await b.eval("[...document.querySelectorAll('[data-group-kind]')].map((e) => e.dataset.groupKind)");
      for (const k of kinds) {
        await press(`[data-group-kind="${k}"]`);
        await b.sleep(60);
        assert.equal(await b.eval("!!document.querySelector('[data-group-parts]')"), one !== 'today' && k !== 'class' && !k.endsWith(':class'), `${k}: parts are announced, for a class never`);
      }
      await press(`[data-group-kind="${kinds.find((k) => k.includes('weekly'))}"]`);
      if (one !== 'today') assert.ok(await b.until(`document.querySelector('[data-group-above]')?.dataset.groupAbove === '${one === 'nobody' ? 'nobody' : 'named'}'`), 'who answers for the data is shown');
      await type('[data-group-name]', 'Evening walk');
      await shot(`new-${one}-${lang}`);
      await press('[data-group-create]');
      assert.ok(await has('[data-group-made]', 60000), 'made');
      const sentGroup = await b.eval("window.__sent.find((s) => s.path.endsWith('/workspace/groups')).body");
      assert.deepEqual(sentGroup.parts?.map((p) => p.part), one === 'today' ? undefined : ['person', 'leaders']);
      assert.deepEqual(sentGroup.grants.map((g) => g.certificate.capability), ['admin', one === 'today' ? 'write' : 'read'], `${one}: whoever takes part changes things only as long as nobody enters through a description`);
      assert.equal(await b.eval("!!document.querySelector('[data-group-parts-missing]')"), one === 'old', 'a service without parts: said');
      assert.equal(await b.eval("!!document.querySelector('[data-group-describe]')"), one !== 'old' && one !== 'today');
      assert.ok(await b.eval('document.documentElement.scrollWidth') <= width);
      await shot(`made-${one}-${lang}`);
    }
    ok('a new group says what it makes and who answers for the data; an older service without parts is noticed; until people can enter through a description a group is made as before');
    /* Entering. */
    const send = '[data-entry-send]';
    const answer = async (label, text) => b.eval(`(() => { const f = [...document.querySelectorAll('.ge-form label')].find((x) => x.textContent.includes(${JSON.stringify(label)})); const e = f.querySelector('input, textarea') ?? document.getElementById(f.htmlFor); e.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    for (const [width, height, lang, mode] of [[320, 640, 'de', 'light'], [390, 844, 'pl', 'dark'], [390, 844, 'en', 'light'], [1280, 860, 'en', 'light']]) {
      await b.size(width, height, width < 700);
      for (const one of ['ask', 'short', 'closed']) {
        await b.open(`view=enter&case=${one}&lang=${lang}&mode=${mode}`, 60);
        assert.ok(await has('[data-entry-form]', 30000), `entering: ${one}`);
        await measure(`enter-${one}-${width}-${lang}`, width);
        assert.equal(await b.eval(`document.querySelectorAll('${send}').length`), one === 'closed' ? 0 : 1);
      }
      await b.open(`view=who&case=mine&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-mine]', 30000));
      await measure(`who-mine-${width}-${lang}`, width);
    }
    await b.size(390, 844, true);
    await b.open('view=enter&case=ask&lang=en', 60);
    await has(send, 30000);
    assert.equal(await b.eval("document.querySelector('[data-entry-agree] input').checked"), false, 'nobody agrees by doing nothing');
    await press(send);
    assert.ok(await b.until("document.querySelector('[data-entry-lacks]')?.textContent === 'Still missing: First name, Surname and Birthday.'"), 'what is missing is said');
    assert.equal(await b.eval("window.__sent.some((s) => s.path.endsWith('/entry'))"), false, 'and nothing was sent');
    await answer('First name', 'Ada'); await answer('Surname', 'Meadow'); await answer('Birthday', '1990-05-01');
    await b.eval('window.__offline = true');
    await press(send);
    assert.ok(await b.until(`document.querySelector('[data-entry-no=offline]')?.textContent === ${JSON.stringify(words.en.offline)}`, 20000));
    await b.eval("window.__offline = false; window.__refuse = 'changed'");
    await press('[data-entry-agree] input');
    await press(send);
    assert.ok(await has('[data-entry-changed]', 20000), 'changed: read it again');
    assert.deepEqual(await b.eval("[[...document.querySelectorAll('.ge-form input:not([type=checkbox])')].map((e) => e.value).slice(0, 2), document.querySelector('[data-entry-agree] input').checked]"), [['Ada', 'Meadow'], false], 'the answers are still there, the yes is asked anew');
    await press('[data-entry-agree] input');
    await press(send);
    assert.ok(await has('[data-entry-waiting]', 20000), 'asked, and said so');
    const posts = await b.eval("window.__sent.filter((s) => s.path.endsWith('/entry') && s.body.seat).map((s) => s.body)");
    assert.equal(new Set(posts.map((p) => p.seat.seatId)).size, 1, 'sent again it is the same place, not a second one');
    const last = posts.at(-1);
    assert.deepEqual([last.version, last.stamp, last.agreed, last.values.length, last.holder, last.link, last.office], [3, 'stamp-1', true, 3, null, null, null]);
    const bare = JSON.stringify(posts).match(/.{0,80}("Ada"|Ada Mea|Meadow|1990-05).{0,40}/);
    assert.equal(bare?.[0] ?? null, null, 'nothing of it can be read on the way');
    assert.ok(await has('[data-entry-waiting] [data-link-share]'), 'without an account the way back is shown, once');
    for (const [width, lang] of [[320, 'de'], [390, 'pl'], [1280, 'en']]) {
      await b.size(width, 860, width < 700);
      await b.open(`view=enter&case=in&lang=${lang}`, 60);
      await has(send, 30000);
      await b.eval("document.querySelectorAll('.ge-form input:not([type=checkbox]):not([type=date])').forEach((e, i) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ['Ada', 'Meadow', 'x'][i]); e.dispatchEvent(new Event('input', { bubbles: true })); })");
      await b.eval("(() => { const e = document.querySelector('.ge-form input[type=date]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '1990-05-01'); e.dispatchEvent(new Event('input', { bubbles: true })); })()");
      await press(send);
      assert.ok(await has('[data-entry-in]', 20000), 'in, and said so');
      const text = await measure(`enter-in-${width}-${lang}`, width);
      assert.ok(text.includes(words[lang].enter.inTitle), lang);
      const posted = await b.eval("window.__sent.find((s) => s.path.endsWith('/entry') && s.body.seat)?.path !== undefined");
      const url = await b.eval("document.querySelector('[data-link-share] input').value");
      assert.ok(posted && /#\/moje\/[^/]+.+/.test(url), `one's own link leads into the group: ${url.replace(/[A-Za-z0-9_-]{30,}/g, '…')}`);
      assert.ok(await b.eval("document.querySelector('[data-link-copy]') !== null && window.__in !== true"), 'nobody is led on before they have seen it');
      await press('[data-entry-inside]');
      assert.ok(await b.until('window.__in === true'), 'and on into the group');
    }
    await b.size(390, 844, true);
    ok('without an account one sees one\'s own link once: after entering, and after asking');
    await b.open('view=enter&case=none&lang=en', 60);
    assert.ok(await has('[data-none]', 30000), 'no description: the way of before');
    ok('entering: missing answers, no network and a changed description lose nothing; no answer goes out readable');

    await b.open('view=who&case=mine&lang=en', 60);
    await has('[data-entry-say=yes]', 30000);
    await press('[data-entry-say=yes]');
    assert.ok(await has('[data-entry-say=no]', 20000), 'agreed, and it can be taken back');
    await press('[data-entry-say=no]');
    assert.ok(await has('[data-entry-say=yes]', 20000), 'taken back');
    await press('[data-entry-leave]');
    assert.ok(await has('[data-entry-leaving]'), 'asked once before leaving');
    await press('[data-entry-leave-yes]');
    assert.ok(await has('[data-group-entry=left]', 20000), 'left');
    await b.open('view=who&case=elsewhere&lang=en', 60);
    await has('[data-entry-leave]', 30000);
    await press('[data-entry-leave]');
    await press('[data-entry-leave-yes]');
    assert.ok(await b.until(`document.querySelector('[data-entry-mine] .wk-error')?.textContent === ${JSON.stringify(words.en.mine.elsewhere)}`, 20000), 'why it is not possible is said');
    ok('inside: yes, taking it back and leaving, each by the person themselves');

    /* What is new is asked once; "no" sends nothing but that one was asked. */
    for (const [width, lang, mode] of [[320, 'de', 'light'], [390, 'pl', 'dark'], [1280, 'en', 'light']]) {
      await b.size(width, 860, width < 700);
      await b.open(`view=who&case=news&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-news]', 30000), 'something new is asked');
      await measure(`who-news-${width}-${lang}`, width);
      await press('[data-my-correct]');
      await b.sleep(100);
      await measure(`who-correct-${width}-${lang}`, width);
      await b.open(`view=edit&case=past&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-begin]', 30000));
      await press('[data-entry-begin]');
      assert.ok(await has('[data-entry-gives]', 30000), 'what still gives a role is said');
      assert.ok(await has('[data-entry-ties="1"]'), 'a form that opens the conversation is said');
      await measure(`edit-past-${width}-${lang}`, width);
      await press('[data-entry-end-ties]');
      assert.ok(await b.until("!document.querySelector('[data-entry-ties]')", 20000), 'ended with one press');
      assert.deepEqual(await b.eval("window.__sent.filter((s) => s.path.includes('/workspace/audience/chat/')).map((s) => s.body)"), [{ moduleId: id(65), linked: false }]);

      /* Before one answers: what one allowed, not what a newer text would like to show, and under the words of then. */
      await b.open(`view=who&case=shows&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-news]', 30000));
      const shows = await b.eval("[document.querySelector('[data-entry-what]').textContent, document.querySelector('[data-news-title]').dataset.newsTitle, !!document.querySelector('[data-news-stays]')]");
      const food = { de: 'Was du nicht isst', en: 'What you do not eat', pl: 'Czego nie jesz' }[lang];
      assert.ok(!shows[0].includes(food), `"${shows[0]}" does not name what was never allowed`);
      assert.deepEqual(shows.slice(1), ['asks', true]);
      await measure(`who-shows-${width}-${lang}`, width);
      await press('[data-news-no]');
      assert.ok(await b.until("!document.querySelector('[data-entry-news]')", 20000));
      assert.ok(!(await b.eval("document.querySelector('[data-entry-what]').textContent")).includes(food), 'nor after a no');

      /* Only something to read: no "stays as it was", one button. */
      await b.open(`view=who&case=told&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-news-title=told]', 30000), 'something has changed, nothing is asked');
      assert.deepEqual(await b.eval("['[data-news-stays]', '[data-news-send]', '[data-news-wording]', '[data-news-details]', '[data-news-until]', '[data-news-controller]'].map((s) => document.querySelectorAll(s).length)"), [0, 0, 1, 1, 1, 1]);
      await measure(`who-told-${width}-${lang}`, width);
      await press('[data-news-no]');
      assert.ok(await b.until("!document.querySelector('[data-entry-news]')", 20000));
      assert.ok((await b.eval("window.__sent.find((s) => s.path.endsWith('/answers')).body.controller")).endsWith(':2'), 'who was named on the page goes back with it');

      /* The same for a member whose group is in another one: a line each, with the name of that group, and what was on the page goes back. */
      await b.open(`view=member&case=all&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-member-news]', 30000), 'something new for a member');
      assert.deepEqual(await b.eval("['added', 'purpose', 'wording', 'details', 'until', 'controller'].map((s) => document.querySelectorAll('[data-member-news] [data-news-' + s + ']').length)"), [1, 1, 1, 1, 1, 1]);
      await measure(`member-all-${width}-${lang}`, width);
      await b.open(`view=member&case=silent&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-member-news] [data-news-controller]', 30000), 'somebody else answers for the data: also for whoever sent nothing');
      assert.ok((await b.eval("document.querySelector('[data-news-controller]').textContent")).includes('Quiet Meadow Association') && await b.eval("document.querySelectorAll('[data-member-news] p').length === 1 && !document.querySelector('[data-member-keep]')"));
      await measure(`member-silent-${width}-${lang}`, width);
      await press('[data-member-nothing-go]');
      assert.ok(await b.until("window.__sent.some((s) => s.path.endsWith('/nothing') && (s.body.controller ?? '').endsWith(':2'))", 20000), 'who was named on the page goes back with a no');

      assert.ok(!/heisst|Seit dem/.test(JSON.stringify(going.de)), 'German: the day stands without an article, and ß where it belongs');
      /* What somebody sent stands there in their own words, also when nothing is asked any more; and it can always be taken back. */
      const at = async (query) => { await b.open(`${query}&lang=${lang}&mode=${mode}`, 60); };
      await at('view=member&case=sent');
      assert.ok(await has('[data-member-sent="3"]', 30000), 'what was sent, opened by the one who sent it');
      const words = await measure(`member-sent-${width}-${lang}`, width);
      assert.ok(words.includes('Ada') && words.includes({ en: 'Nuts', de: 'Nüsse', pl: 'Orzechy' }[lang]) && words.includes(going[lang].member.backSay.split('{')[0].trim()) && await b.eval("!!document.querySelector('[data-member-nothing-go]')"), 'the answers, the way back, and that they stay there');
      await press('[data-member-write]');
      assert.ok(await b.until("[...document.querySelectorAll('.ge-form input')].map((i) => i.value).includes('Ada')", 20000), 'corrections start from what was sent');
      await at('view=member&case=over');
      assert.ok(await has('[data-member-sent="3"]', 30000), 'it asks nothing any more: what was sent is still shown');
      assert.ok(!(await measure(`member-over-${width}-${lang}`, width)).includes(going[lang].nothing) && await b.eval("!document.querySelector('[data-member-write], [data-member-keep], .ge-form')"), 'and nobody says that nothing is passed on');
      await press('[data-member-nothing-go]');
      assert.ok(await b.until("window.__sent.some((s) => s.path.endsWith('/nothing'))", 20000), 'it can be taken back');
      await at('view=member&case=closed');
      assert.ok(await has('[data-member-sent="0"]', 30000) && await b.eval("!!document.querySelector('[data-member-nothing-go]')"), 'without the key it cannot be read here, and still taken back');
      await at('view=member&case=none');
      assert.ok(await has('[data-member-nothing]', 30000) && await b.eval("!document.querySelector('[data-member-last]')"), 'nothing is asked, nothing was sent');
      await at('view=member&case=back');
      assert.ok(await has('[data-member-last=nothing]', 30000) && await b.eval("!!document.querySelector('[data-member-nothing]')"), 'taken back when nothing is asked any more: it says that it is done');
      /* Only the link of the group: "nothing" needs no name, and nobody is told. */
      await at('view=member&case=link');
      assert.ok(await has('[data-member-introduce] [data-member-nothing-go]', 30000), 'without a name one can say no');
      await b.eval("localStorage.clear()");
      await measure(`member-link-${width}-${lang}`, width);
      await press('[data-member-nothing-go]');
      assert.ok(await has('[data-member-quiet]') && await b.eval("window.__sent.length === 0 && !document.querySelector('[data-member-introduce]')"), 'said, and nothing sent anywhere');
      await at('view=slot&case=link');
      assert.ok(await has('[data-going-calm]', 30000) && await b.eval("!document.querySelector('[data-going-asks]')"), 'and this browser is not asked again');
      await b.eval("localStorage.clear()");
      await at('view=slot&case=link');
      assert.ok(await has('[data-going-there=nothingYet]', 30000), 'another one is');
      /* At the entrance: whoever sent something never reads that nothing about them went there. */
      for (const [one, sel] of [['boss', '[data-going-there=stillThere]'], ['aside', '[data-going-there=changed]'], ['silent', '[data-going-there=nothingYet]'], ['over', '[data-going-stays]']]) {
        await at(`view=slot&case=${one}`);
        assert.ok(await has(sel, 30000), `at the entrance: ${one}`);
        const text = await measure(`slot-${one}-${width}-${lang}`, width);
        assert.ok(one === 'silent' || (!text.includes(going[lang].member.nothingYet) && !text.includes(going[lang].nothing)), `at the entrance: ${one}: not that nothing went there`);
      }
      /* Whoever leads the group: a request has no name, and what ends besides is said before. */
      await at('view=groups&case=waiting');
      assert.ok(await has('[data-going]', 30000));
      assert.ok((await measure(`groups-waiting-${width}-${lang}`, width)).includes(going[lang].page.asked), 'a request that waits: no name of the other group');
      for (const [one, more] of [['plain', false], ['more', true]]) {
        await at(`view=groups&case=${one}`);
        assert.ok(await has('[data-our-going] [data-group-leave]', 30000));
        await press('[data-our-going] [data-group-leave]');
        assert.ok(await has('[data-group-leaving]'));
        assert.equal(await b.eval("!!document.querySelector('[data-our-going] [data-group-more]')"), more, `leaving: ${one}: whether something else ends as well`);
        await measure(`groups-${one}-${width}-${lang}`, width);
      }
      await press('[data-group-leave-yes]');
      assert.ok(await b.until(`document.querySelector('[data-group-leaving] [role=alert]')?.textContent === ${JSON.stringify(going[lang].leave.last)}`, 20000), 'the only ones who lead the other group read what to do');
      /* Another role still opens it: nobody promises that the access ends, before and after, on both sides. */
      await at('view=groups&case=stays');
      assert.ok(await has('[data-our-going] [data-group-leave]', 30000) && await has('[data-group-here] [data-group-leave]'));
      for (const [side, words] of [['[data-our-going]', going[lang].leave], ['[data-group-here]', going[lang].here]]) {
        await press(`${side} [data-group-leave]`);
        const says = await b.eval(`document.querySelector('${side} [data-group-leaving]').textContent`);
        assert.ok(says.includes(words.stays.split('{group}').pop()) && !says.includes(words.access), `${side}: before: who still reads, and who ends that (${says})`);
        if (side === '[data-our-going]') await measure(`groups-stays-${width}-${lang}`, width);
      }
      await measure(`groups-stays-here-${width}-${lang}`, width);
      await at('view=groups&case=left');
      assert.ok(await has('[data-going-ended] [data-group-stays]', 30000) && await has('[data-group-left] [data-group-stays] a[href]'), 'after: both sides read it, and the administrators get there with one press');
      assert.ok((await measure(`groups-left-${width}-${lang}`, width)).includes(going[lang].here.still));
      /* The administrators there: what was taken back is still listed, and can be deleted. */
      await at('view=groups&case=taken');
      assert.ok(await has('[data-taken-back="1"] [data-back]', 30000), 'answers that were taken back are listed');
      assert.ok((await b.eval("document.querySelector('[data-back]').textContent")).includes('Ada'), 'with whose they are');
      await press('[data-group-here] [data-group-leave]');
      assert.ok(await has('[data-group-here] [data-group-more]'), 'taking the group out: what ends besides is said too');
      await press('[data-back] [data-group-leave]');
      await measure(`groups-taken-${width}-${lang}`, width);
      await press('[data-back] [data-group-leave-yes]');
      assert.ok(await b.until("window.__sent.some((s) => s.path.endsWith('/remove')) && !document.querySelector('[data-taken-back]')", 20000), 'deleted, and off the list');
      await at('view=groups&case=certify');
      assert.ok(await has('[data-group-here]', 30000), 'whoever only lets people in finds the groups on this page as well');
      assert.equal(await b.eval("document.querySelectorAll('[data-group-leave]').length"), 0, 'and takes none out');
      await measure(`groups-certify-${width}-${lang}`, width);
      /* Whoever brings a group reads about its members, not about themselves. */
      await at('view=enters');
      assert.ok(await has('[data-coming=group]', 30000));
      await press('[data-coming=group]');
      assert.ok(await has('[data-entry-along]', 30000));
      const brings = await measure(`enters-${width}-${lang}`, width);
      assert.ok(brings.includes(going[lang].memberSees.leaders.split('{')[0].trim()) && brings.includes(going[lang].enter.notMembers), 'who sees what a member sends, and that they can become known by sending');

      await b.open(`view=who&case=renamed&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-news-agree]', 30000), 'shown under other words: asked');
      await measure(`who-renamed-${width}-${lang}`, width);
      await b.open(`view=edit&case=links&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-entry-old-links="3"]', 30000), 'links without the questions are listed');
      assert.ok(await b.eval("document.querySelectorAll('[data-old-link-asks]').length === 2 && document.querySelector('[data-old-link-several]') !== null"), 'one into several groups can only be ended');
      await press('[data-old-links-all]');
      await measure(`edit-links-${width}-${lang}`, width);
      await b.open(`view=older&case=older&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-lying-readers]', 60000), 'an older group: what is made, and what lies there today');
      assert.equal(await b.eval("document.querySelectorAll('[data-older-nameless=\"2\"]').length"), 1, 'who leads without a role in common gets no part, and is counted where nobody knows the name');
      await measure(`older-${width}-${lang}`, width);
      await b.open(`view=part&case=leaders&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-part-person]', 60000), 'the part of the leaders');
      const text = await measure(`part-leaders-${width}-${lang}`, width);
      assert.ok(text.includes('Ada Meadow') && !text.includes('1990'), 'the name is there, an answer of the other part is not');
      assert.ok(text.includes({ en: 'a whole group', de: 'eine ganze Gruppe', pl: 'cała grupa' }[lang]), 'a whole group in the list is called one');
      await b.open(`view=part&case=person&lang=${lang}&mode=${mode}`, 60);
      assert.ok(await has('[data-overdue-ask]', 60000), 'what is not needed any more');
      await press('[data-overdue-ask]');
      await measure(`part-person-${width}-${lang}`, width);
    }
    await b.size(390, 844, true);
    const answers = "window.__sent.filter((s) => s.path.endsWith('/answers')).map((s) => s.body)";
    await b.open('view=who&case=news&lang=en', 60);
    await has('[data-news-no]', 30000);
    assert.equal(await b.eval("document.querySelector('[data-news-take] input').checked"), false, 'an old answer is offered, not taken along');
    await press('[data-news-no]');
    assert.ok(await b.until("!document.querySelector('[data-entry-news]')", 20000), 'asked once');
    assert.deepEqual((await b.eval(answers)).map((a) => [a.agreed, a.values]), [[null, []]], 'no: nothing changes');
    await b.open('view=who&case=news&lang=en', 60);
    await has('[data-news-take]', 30000);
    await press('[data-news-take] input');
    await press('[data-news-send]');
    assert.ok(await b.until("!document.querySelector('[data-entry-news]')", 20000));
    const took = (await b.eval(answers))[0];
    assert.deepEqual([took.agreed, took.values.map((v) => v.fieldId)], [null, [id(6)]], 'the old answer is sealed anew by the person');
    assert.ok(!JSON.stringify(took).includes('Riverton'), 'and does not go out readable');
    ok('inside: what is new is asked once, "no" changes nothing, an old answer goes along only if one says so; the parts, older groups and links on the screen');

    assert.deepEqual(wrong, []);
    ok(`${seen} screens: width, one heading, places to press, no text missing`);
  }
  console.log('app-group-entry: all passed');
} catch (e) {
  if (b !== null) console.log('the page at that moment:', await b.eval('document.body.innerText + "\\n" + JSON.stringify((window.__sent ?? []).map((s) => s.path))'));
  throw e;
} finally {
  if (b?.problems.length > 0) console.log(b.problems.slice(0, 8).join('\n'));
  await b?.close?.();
  await rm(workspace, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
}
process.exit(0);
