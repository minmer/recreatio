/**
 * 2026-12-25 — package 5 (People & Groups): A GROUP FROM A BLUEPRINT, measured without browser or service.
 *
 *   1. The starting blueprints are data files in three languages, and no code names one of them.
 *   2. A kind of group that no code knows, with three roles of its own, read from a JSON text.
 *   3. It is used: everything that carries rights is computed with real keys and collected into ONE request — the
 *      area, its roles (and the roles of the links), the grants with their certificates at the right level, the names,
 *      the links, chat and calendar, and the group's own sealed document (which role learns: joint 10). Nothing goes
 *      to the service while it is computed.
 *   4. An interrupted creation sends nothing (the service side — one bad piece, nothing remains — is
 *      `backend/Api.Tests/GroupCreateChecks.cs`).
 *   5. It is saved as a blueprint again and read back the same; an older group without a blueprint gets its
 *      rights from its levels.
 *   6. "Who does what": the roles of a group, in the blueprint's order and words, people left out.
 *   7. The one format: the description of `recreatio/community` knows the new keys.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-group-blueprints-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readBlueprint, planGroup, planProblem, blueprintName, positionName, roleNameIn, storedFor, learningRoleIn, missingThings, waitsForController, storedBlueprintName, shapeToBlueprint, roleWord, isStoredGroup, MAX_POSITIONS, optionalOf, withOptional, withEntry, blueprintDocOf } from '${app}groups/groupPlan';
export { buildGroup, batchOf, collect } from '${app}groups/groupCreate';
export { groupRoleRows } from '${app}people/groupData';
export { Ring } from '${app}core/keys';
export { aad, Field, newRolePair, seal, toBase64Url, fromBase64Url } from '${app}core/crypto';
export { openSetupValue } from '${app}communities/communityRoot';
export { communityDescription } from '${app}communities/communityJson';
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
/* A link is made for this address (made up). */
globalThis.window ??= { location: { origin: 'https://example.org', protocol: 'https:', hostname: 'example.org', host: 'example.org', pathname: '/', hash: '', search: '' }, addEventListener: () => undefined, dispatchEvent: () => true };

try {
  const m = await import(pathToFileURL(out).href);

  /* -- 1. The starting blueprints ------------------------------------------------------------------------------ */
  console.log('1. starting blueprints are data, in three languages');
  const dir = join(process.cwd(), 'src/app/groups/blueprints');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  assert.ok(files.length >= 4, 'at least four starting blueprints');
  const keys = [];
  for (const f of files) {
    const read = m.readBlueprint(JSON.parse(await readFile(join(dir, f), 'utf8')), 'built-in');
    assert.ok('blueprint' in read, `${f}: ${read.error}`);
    const bp = read.blueprint;
    assert.deepEqual(bp.warnings, [], `${f}: no warnings`);
    for (const lang of ['en', 'de', 'pl']) {
      assert.ok(bp.blueprint.words?.[lang], `${f}: blueprint word ${lang}`);
      for (const p of bp.positions) assert.ok(p.words?.[lang], `${f}: ${p.key} word ${lang}`);
    }
    assert.ok(bp.positions.some((p) => p.rights === 'lead'), `${f}: someone leads`);
    /* Whoever only takes part reads and talks (GROUP-RULES.md), and that needs a group that describes how one enters: until then as before. */
    assert.ok(m.withEntry(bp, true).positions.every((p) => p.rights !== 'member' && p.rightsDescribed === undefined), `${f}: described, nobody who only takes part changes things`);
    assert.equal(m.withEntry(bp, false), bp, `${f}: not described, nothing is different`);
    const [now, then] = [false, true].map((on) => m.planGroup(m.withEntry(bp, on), 'X', 'en').roles.map((r) => r.capability).join());
    assert.deepEqual([now, then], { 'weekly-group.json': ['admin,write', 'admin,read'], 'choir.json': ['admin,write,write', 'admin,write,read'] }[f] ?? [now, now], `${f}: the rights without and with a description`);
    keys.push(bp.blueprint.key, ...bp.positions.map((p) => p.key));
  }
  ok(`${files.length} files read without warnings; every blueprint and role has its words in en/de/pl and someone who leads`);
  assert.equal(m.blueprintName(m.readBlueprint(JSON.parse(await readFile(join(dir, 'class.json'), 'utf8')), 'built-in').blueprint, 'pl'), 'Klasa');
  ok('the word follows the language (class.json in Polish: "Klasa")');

  /* An optional position: asked for, left out without a tick; a blueprint without the key is as before. */
  {
    const raw = JSON.parse(await readFile(join(dir, 'class.json'), 'utf8'));
    const klass = m.readBlueprint(raw, 'built-in').blueprint;
    const keysOf = (x) => x.positions.map((p) => p.key);
    assert.deepEqual([m.optionalOf(klass).map((p) => p.key), keysOf(klass)], [['parents'], ['teachers', 'students', 'parents']]);
    const without = m.withOptional(klass), withAll = m.withOptional(klass, ['parents']);
    assert.deepEqual([keysOf(without), without.blueprint.positions, m.planGroup(without, '7a', 'en').roles.map((r) => r.key)], Array(3).fill(['teachers', 'students']));
    assert.deepEqual([keysOf(withAll), withAll.blueprint.positions], Array(2).fill(['teachers', 'students', 'parents']));
    const kept = m.readBlueprint(m.blueprintDocOf(without), 'device').blueprint;
    assert.deepEqual([keysOf(kept), m.optionalOf(kept)], [['teachers', 'students'], []], 'the group remembers only what it has');
    assert.deepEqual(m.optionalOf(m.readBlueprint(m.blueprintDocOf(withAll), 'device').blueprint).map((p) => p.key), ['parents'], 'saved as a blueprint it is still a question');
    const older = m.readBlueprint({ ...raw, positions: raw.positions.map(({ optional, ...p }) => p) }, 'file').blueprint;
    assert.ok(m.optionalOf(older).length === 0 && m.withOptional(older) === older && keysOf(older).length === 3, 'a blueprint without the key keeps all its positions');
    const only = m.readBlueprint({ ...raw, positions: raw.positions.map((p) => ({ ...p, optional: true })) }, 'file').blueprint;
    assert.equal(keysOf(m.withOptional(only)).length, 3, 'nothing but optional ones: a group is never left without a position');
    ok('parents of a class: optional, not chosen by default; older blueprints as before');
  }

  const code = [];
  const walk = async (d) => {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'blueprints') await walk(p); } else if (/\.(ts|tsx)$/.test(e.name)) code.push([p, await readFile(p, 'utf8')]);
    }
  };
  await walk(join(process.cwd(), 'src/app/groups'));
  for (const f of ['people/GroupRoles.tsx', 'people/blueprintSection.tsx']) code.push([f, await readFile(join(process.cwd(), 'src/app', f), 'utf8')]);
  /* "members" is also a word of the chat service (who may post) — not a name of a role. */
  const named = [...new Set(keys)].filter((k) => k.length > 3 && k !== 'members');
  for (const [p, text] of code) {
    for (const k of named) assert.ok(!text.includes(`'${k}'`) && !text.includes(`"${k}"`), `${p} names "${k}"`);
    for (const word of ['Bierzmowanie', 'Firmung', 'bierzmowan', 'Chór', 'Klasa']) assert.ok(!text.includes(word), `${p} names "${word}"`);
  }
  ok(`no code names a starting blueprint or one of its roles (${code.length} files)`);

  /* -- 2. A kind no code knows --------------------------------------------------------------------------------- */
  console.log('2. a kind of group no code knows, from a JSON text');
  const BEES = JSON.stringify({
    format: 'recreatio/community', version: 1, name: 'Beekeepers',
    positions: [
      { key: 'keepers', name: 'Keepers', words: { en: 'Keepers', de: 'Imker', pl: 'Pszczelarze' }, rights: 'lead', link: { days: 90 } },
      { key: 'apprentices', name: 'Apprentices', words: { en: 'Apprentices', de: 'Lehrlinge', pl: 'Uczniowie' }, rights: 'member', learns: true, link: { days: 90 } },
      { key: 'guests', name: 'Guests', rights: 'participant' }
    ],
    blueprints: [{
      key: 'apiary', name: 'Apiary', words: { en: 'Apiary', de: 'Bienenstand', pl: 'Pasieka' }, under: 'garden',
      positions: ['keepers', 'apprentices', 'guests'],
      things: ['chat', 'calendar', { form: 'hive-log', words: { en: 'Hive log' }, feeds: 'apprentices' }, { base: 'bees', words: { en: 'Bees' } }],
      rename: '{year}'
    }],
    unit: { key: 'group', name: 'Apiary', from: 'apiary' }
  });
  const read = m.readBlueprint(JSON.parse(BEES), 'file');
  assert.ok('blueprint' in read, read.error);
  const bp = read.blueprint;
  assert.equal(bp.id, 'file:apiary');
  assert.deepEqual(bp.positions.map((p) => p.key), ['keepers', 'apprentices', 'guests']);
  assert.equal(bp.blueprint.under, 'garden');
  assert.equal(bp.blueprint.rename, '{year}');
  ok('read: three roles of its own, under, rename, two things now and two after');

  const plan = m.planGroup(bp, 'Hive 1', 'de');
  assert.deepEqual(plan.roles.map((r) => [r.key, r.name, r.capability, r.learns, r.linkDays, r.linkLeads]), [
    ['keepers', 'Imker · Hive 1', 'admin', false, 90, true],
    ['apprentices', 'Lehrlinge · Hive 1', 'write', true, 90, false],
    ['guests', 'Guests · Hive 1', 'read', false, null, false]
  ]);
  assert.deepEqual(plan.now, ['chat', 'calendar']);
  assert.deepEqual(plan.waits, []);
  assert.deepEqual(plan.later.map((x) => ('form' in x ? `form:${x.form}:${x.feeds}` : `base:${x.base}`)), ['form:hive-log:apprentices', 'base:bees']);
  assert.equal(m.planProblem(plan), null);
  assert.ok(m.planProblem(m.planGroup(bp, '  ', 'en')) !== null, 'a name is needed');
  ok('the plan: role names in the language (a missing word falls back to the name), levels admin/write/read, links, the role that learns');

  for (const bad of [
    { format: 'recreatio/community', positions: [], blueprints: [], unit: { key: 'g', name: 'G' } },
    { format: 'recreatio/community', positions: [], blueprints: [{ key: 'x', name: 'X', positions: [] }], unit: { key: 'g', name: 'G', from: 'x' } },
    { format: 'recreatio/area' }
  ]) assert.ok('error' in m.readBlueprint(bad, 'file'));
  ok('no blueprint, no roles, or another format: refused with a reason');

  /* -- 3. Used: one request ------------------------------------------------------------------------------------ */
  console.log('3. created: everything that carries rights in one request');
  const PERSON = '0a1b2c3d-0000-4000-8000-0000000000e1';
  const PARENT = '0a1b2c3d-0000-4000-8000-0000000000e2';
  const pair = await m.newRolePair();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const person = {
    id: PERSON, kind: 'person', isPersonal: true, createdAt: '2026-12-25T00:00:00Z', displayNameSealed: null, keyLayout: 0,
    wrapPublicKey: m.toBase64Url(pair.wrapPublicKey), signPublicKey: m.toBase64Url(pair.signPublicKey),
    wrapPrivateSealed: m.toBase64Url(await m.seal(key, m.aad('kernel', 'role', PERSON, m.Field.RoleWrapPrivate, 1), pair.wrapPrivateKey)),
    signPrivateSealed: m.toBase64Url(await m.seal(key, m.aad('kernel', 'role', PERSON, m.Field.RoleSignPrivate, 1), pair.signPrivateKey))
  };
  const ring = m.Ring.ofRoles([{ role: person, key }]);
  const stages = [];
  const built = await m.buildGroup(ring, person, bp, plan, PARENT, (s) => stages.push(s), new Date('2026-12-25T10:00:00Z'));
  assert.equal(fetches, 0, 'nothing was sent while computing');
  const b = built.batch;
  assert.equal(b.area.areaId, built.areaId);
  assert.equal(b.area.parentAreaId, PARENT);
  assert.equal(b.area.roleId, PERSON);
  assert.equal(b.area.certificates.length, 1);
  assert.equal(b.area.certificates[0].capability, 'admin');
  assert.equal(b.kind, null, 'no kind named, none set');
  assert.equal(b.roles.length, 3, 'three roles, and no link by itself');
  const roles = built.stored.roles;
  assert.deepEqual(Object.keys(roles), ['keepers', 'apprentices', 'guests']);
  assert.deepEqual(b.roles.map((r) => r.id), [roles.keepers, roles.apprentices, roles.guests]);
  assert.ok(b.roles.every((r) => r.holderRoleId === PERSON && r.edge && r.grantSealedBlob && r.signGrantSealedBlob));
  assert.deepEqual(b.grants.map((g) => [g.roleId, g.epoch, g.issuerRoleId, g.certificate.capability]), [
    [roles.keepers, 1, PERSON, 'admin'], [roles.apprentices, 1, PERSON, 'write'], [roles.guests, 1, PERSON, 'read']
  ]);
  assert.deepEqual(b.names.map((n) => [n.roleId, n.byRoleId, n.epoch]), [[roles.keepers, PERSON, 1], [roles.apprentices, PERSON, 1], [roles.guests, PERSON, 1]]);
  ok('area under its parent with the admin certificate; three roles held by the person; one grant each at admin/write/read; names sealed');

  assert.equal(b.holders.length, 0);
  assert.deepEqual(b.invites, [], 'no link is made by itself');
  assert.deepEqual(built.stored.links, {});
  assert.deepEqual(built.invites.map((i) => [i.key, i.roleId, i.level, i.leads, i.days]),
    [['apprentices', roles.apprentices, 'write', false, 90], ['keepers', roles.keepers, 'admin', true, 90]], 'those who lead stand last and say so');
  ok('two positions to invite to with the dialog for links; what the blueprint names is the longest time');

  assert.deepEqual(b.chats.map((c) => [c.areaId, c.kind, c.asRoleId, c.postingPolicy]), [[built.areaId, 'area', PERSON, 'members']]);
  assert.deepEqual(b.calendars.map((c) => [c.areaId, c.title]), [[built.areaId, 'Hive 1']]);
  assert.equal(b.setup.epoch, 1);
  assert.equal(b.setup.version, 0);
  const sealedSetup = m.fromBase64Url(b.setup.sealed);
  assert.equal(await m.openSetupValue(key, built.areaId, sealedSetup), undefined, 'not with the person\'s key');
  assert.deepEqual(await m.openSetupValue(built.key, built.areaId, sealedSetup), JSON.parse(JSON.stringify(built.stored)), 'with the group\'s key');
  ok('chat and calendar in the same request; the group\'s document is sealed under the group\'s key, not readable without it');

  const stored = built.stored;
  assert.ok(m.isStoredGroup(stored));
  assert.equal(stored.learns, 'apprentices');
  assert.equal(m.learningRoleIn(stored), roles.apprentices);
  assert.equal(m.learningRoleIn(null), null);
  assert.equal(m.learningRoleIn({ ...stored, learns: null }), null);
  assert.equal(stored.things.chat, b.chats[0].chatId);
  assert.equal(stored.things.calendar, b.calendars[0].calendarId);
  assert.deepEqual(m.missingThings(stored).map((x) => (typeof x === 'string' ? x : 'form' in x ? x.form : x.base)), ['hive-log', 'bees']);
  assert.equal(m.waitsForController(m.missingThings(stored)), false);
  assert.equal(m.storedBlueprintName(stored, 'en'), m.blueprintName(bp, 'en'));
  const again = m.readBlueprint(stored.blueprint, 'device');
  assert.ok('blueprint' in again);
  assert.deepEqual(again.blueprint.positions, bp.positions);
  ok('joint 10: the role that learns is the apprentices\' role; the group remembers its blueprint without people; form and base still to follow');

  const routes = b.area && b.grants.length ? Object.keys(b) : [];
  assert.deepEqual(routes, ['area', 'kind', 'roles', 'holders', 'grants', 'names', 'invites', 'calendars', 'chats', 'setup']);
  assert.throws(() => m.batchOf([{ path: '/workspace/area/x/drop', body: {} }]));
  assert.equal(m.batchOf([{ path: '/workspace/area/x/profile', body: { kind: 'course' } }]).kind, 'course', 'a kind the blueprint names travels as the area\'s kind');
  const c = m.collect();
  await assert.rejects(c.send('/workspace/roles'), 'a read cannot be collected');
  ok('every piece has its place in the request; an unknown one or a read is refused, not dropped');

  /* -- 4. Interrupted ------------------------------------------------------------------------------------------ */
  console.log('4. an interrupted creation sends nothing');
  const before = fetches;
  let steps = 0;
  await assert.rejects(m.buildGroup(ring, person, bp, plan, null, (s) => { if (++steps === 3) throw new Error('interrupted'); }));
  assert.equal(fetches, before, 'nothing went out');
  assert.ok(stages.length >= 3);
  assert.equal(steps, 3);
  ok('a creation broken off before the request leaves nothing behind (nothing was sent)');

  /* 0129 — ohne jemanden, der für die Daten geradesteht, nähme der Dienst keine Rozmowa an: sie wartet, der Rest entsteht. */
  const quiet = m.planGroup(bp, 'Hive 2', 'en', false);
  assert.deepEqual(quiet.now, ['calendar']);
  assert.deepEqual(quiet.waits, ['chat']);
  const alone = await m.buildGroup(ring, person, bp, quiet, null);
  assert.equal(alone.batch.chats.length, 0, 'no chat in the request');
  assert.equal(alone.batch.calendars.length, 1);
  assert.equal(alone.stored.things.chat, null);
  assert.deepEqual(m.missingThings(alone.stored).map((x) => (typeof x === 'string' ? x : 'form' in x ? x.form : x.base)), ['chat', 'hive-log', 'bees']);
  assert.equal(m.waitsForController(m.missingThings(alone.stored)), true);
  assert.equal(fetches, before, 'still nothing went out');
  ok('without a data controller the chat waits (the group says so and completes it later); everything else is created');

  /* -- 5. Saved as a blueprint again --------------------------------------------------------------------------- */
  console.log('5. saved as a blueprint');
  const shape = {
    name: 'Apiary', groupName: 'Hive 1', kind: null,
    roles: [
      { name: 'Imker · Hive 1', capability: 'admin', position: bp.positions[0] },
      { name: 'Lehrlinge · Hive 1', capability: 'write', position: bp.positions[1] },
      { name: 'Guests · Hive 1', capability: 'read', position: bp.positions[2] },
      { name: 'Honey sellers · Hive 1', capability: 'write' }
    ],
    things: ['chat', 'calendar', ...plan.later], under: 'garden', rename: '{year}', words: bp.blueprint.words
  };
  const doc = m.shapeToBlueprint(shape);
  const back = m.readBlueprint(doc, 'device');
  assert.ok('blueprint' in back, back.error);
  assert.deepEqual(back.blueprint.warnings, []);
  assert.deepEqual(back.blueprint.positions.map((p) => [p.key, p.rights, p.learns === true, p.link?.days ?? null]),
    [['keepers', 'lead', false, 90], ['apprentices', 'member', true, 90], ['guests', 'participant', false, null], ['honey-sellers', 'member', false, null]]);
  assert.equal(back.blueprint.positions[3].name, 'Honey sellers');
  assert.deepEqual(back.blueprint.blueprint.things, shape.things);
  assert.equal(back.blueprint.blueprint.under, 'garden');
  assert.ok(!JSON.stringify(doc).includes('Hive 1'), 'the group\'s name stays out');
  ok('the roles keep key, rights, learns and link; a role added later gets its rights from its level; the group name stays out');

  /* A level changed since (people/RightsTable.tsx): the template says what holds now, not what it once said. */
  const changed = m.shapeToBlueprint({ ...shape, roles: shape.roles.map((r, i) => (i === 1 ? { ...r, capability: 'read' } : r)) });
  assert.deepEqual(changed.positions.map((p) => p.rights), ['lead', 'participant', 'participant', 'member']);
  ok('a role that only reads by now is saved like that');

  const old = m.readBlueprint(m.shapeToBlueprint({
    name: 'Old group', groupName: 'Choir of St. X', kind: null, things: ['chat'],
    roles: [{ name: 'Conductors · Choir of St. X', capability: 'admin' }, { name: 'Singers', capability: 'write' }, { name: 'Friends', capability: 'read' }]
  }), 'device');
  assert.ok('blueprint' in old);
  assert.deepEqual(old.blueprint.positions.map((p) => [p.key, p.name, p.rights]), [['conductors', 'Conductors', 'lead'], ['singers', 'Singers', 'member'], ['friends', 'Friends', 'participant']]);
  assert.equal(m.roleWord('Imker · Hive 1', 'Hive 1'), 'Imker');
  assert.equal(m.roleWord('Imker', 'Hive 1'), 'Imker');
  ok('a group without a blueprint: rights from admin/write/read, names without the group\'s name');

  /* -- 6. Who does what ---------------------------------------------------------------------------------------- */
  console.log('6. who does what');
  const members = [
    { roleId: 'p1', kind: 'person', wrapPublicKey: '', capabilities: ['admin'] },
    { roleId: roles.guests, kind: 'group', wrapPublicKey: '', capabilities: ['read'] },
    { roleId: 'x1', kind: 'group', wrapPublicKey: '', capabilities: ['write'] },
    { roleId: roles.keepers, kind: 'group', wrapPublicKey: '', capabilities: ['admin'] },
    { roleId: roles.apprentices, kind: 'group', wrapPublicKey: '', capabilities: ['write'] }
  ];
  const words = bp.positions.map((p) => ({ ...p, word: m.positionName(p, 'en') }));
  const rows = m.groupRoleRows(members, new Map([['x1', 'Bakers']]), stored, words);
  assert.deepEqual(rows.map((r) => [r.name, r.rights, r.learns]), [['Keepers', 'lead', false], ['Apprentices', 'member', true], ['Guests', 'participant', false], ['Bakers', null, false]]);
  const plain = m.groupRoleRows(members, new Map([['x1', 'Bakers']]), null, []);
  assert.equal(plain.length, 4);
  assert.ok(plain.every((r) => r.rights === null));
  ok('roles in the blueprint\'s order and words, an added role after them, no person among them; an older group by its names');

  /* -- 7. One format ------------------------------------------------------------------------------------------- */
  console.log('7. one format');
  const description = m.communityDescription();
  for (const k of ['"words"', '"learns"', '"link"', '"optional"', '"rightsDescribed"', '"things"', '"under"', '"rename"']) assert.ok(description.includes(k), `description names ${k}`);
  ok('the description of recreatio/community (app and MCP) names words, learns, link, optional, rightsDescribed, things, under, rename');

  console.log('app-group-blueprints-check: all passed');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
process.exit(0);
