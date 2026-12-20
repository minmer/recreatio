/**
 * 2026-12-20 — THE NAMES OF THE LEARNERS (`cogita/learnerNames.ts`, `forms/formSeatNames.ts`): whoever answers in an „area of the
 * person" (a virtual area of a form, 0120) is only a seat there; the name stands at the form. Against a service in the memory:
 *
 *   1. a form whose answers go to TWO areas: the seats stand where the question for the NAME goes, not in the area of the form
 *      (this showed „Person b78c") — the office copy, the own copy, and the answers themselves when the seat carries no name
 *   2. only what is needed is opened, nothing is written, nobody is named wrongly
 *   3. an ordinary area: the area, the ones above it, the area of the base; accounts by their roles; it stops when all are named
 *
 *   node scripts/app-learner-names-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-learner-names-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const API = 'http://names.test';

const entry = join(workspace, 'entry.ts');
await writeFile(entry, `
export { learnerNames } from '${app}cogita/learnerNames';
export { aad, Field, seal, sealText, toBase64Url, newWrapPair, wrapKey } from '${app}core/crypto';
export { holdRing, seatNameAad, seatOwnNameAad, sealName } from '${app}core/names';
export { epochAad } from '${app}areas/area';
export { seatAad } from '${app}seats/seat';
export { valueAad, officeValueAad } from '${app}forms/form';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  /* The service is a rebuilt one under an invented name — never the real one. */
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: API }) },
  loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- Who and where ------------------------------------------------------------------------------------------------ */
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const bytes = () => crypto.getRandomValues(new Uint8Array(32));
const b64 = m.toBase64Url;

const ME = id(1);                        /* the role of the one who leads */
const PARISH = id(10), DATA = id(11), VIRTUAL = id(12), COURSE = id(13), STAFF = id(14), BASE = id(15), FOREIGN = id(16);
const FORM = id(20);
const GIVEN = id(30), SURNAME = id(31), PHONE = id(32), CLOSED = id(33);

const pair = await m.newWrapPair();
const roleKey = bytes();
const ring = { has: (r) => r === ME, keyOf: () => roleKey, maySign: () => false, wrapPrivate: async () => pair.privateKey };
m.holdRing(ring);

const intakes = new Map();
for (const area of [PARISH, DATA]) intakes.set(area, await m.newWrapPair());
const foreign = await m.newWrapPair();   /* an intake nobody here opens */
const epochKeys = new Map([PARISH, DATA, COURSE, STAFF, BASE].map((a) => [a, bytes()]));
const areaKeyRows = new Map();
for (const [area, key] of epochKeys) areaKeyRows.set(area, [{ roleId: ME, epoch: 1, sealedBlob: b64(await m.wrapKey(pair.publicKey, m.epochAad(area, 1), key)) }]);
const intakeRow = async (area) => ({
  areaId: area, sealedForRoleId: ME, publicKey: b64(intakes.get(area).publicKey),
  privateKeySealed: b64(await m.seal(roleKey, m.aad('intake', 'area', area, m.Field.EventIntakeKey, 1), intakes.get(area).privateKey))
});
const intakeRows = new Map([[PARISH, await intakeRow(PARISH)], [DATA, await intakeRow(DATA)]]);

const row = (seatId, more = {}) => ({
  seatId, nameSealed: null, nameEpoch: null, ownNameSealed: null, seatKeyForArea: null, seatKeyForIntake: null, origin: 'self', under: null, epoch: 1, status: 'active',
  viewCount: 0, createdAt: '2026-10-01T10:00:00Z', expiresAt: null, revokedAt: null, holders: 0, linkSealed: null, asks: false, verifiedAt: null, verifyFields: null, locked: false, ...more
});
const officeName = async (area, seatId, name) => ({ nameSealed: await m.sealName(epochKeys.get(area), m.seatNameAad(seatId), name), nameEpoch: 1 });

/** An answer: under the key of the office (0037), or still in the envelope of an intake. */
const answer = async (fieldId, text, to) => {
  const key = bytes();
  const sealed = b64(await m.sealText(key, m.valueAad(fieldId), text));
  return to === 'office'
    ? { fieldId, sealed, wrappedKey: null, officeKeySealed: b64(await m.seal(roleKey, m.officeValueAad(fieldId), key)) }
    : { fieldId, sealed, wrappedKey: b64(await m.wrapKey(to.publicKey, m.valueAad(fieldId), key)), officeKeySealed: null };
};
const registration = async (n, seatId, values, more = {}) => ({
  registrationId: id(500 + n), seatId, submittedAt: '2026-10-01T10:00:00Z', withdrawnAt: null, hidden: false, values, checks: [], confirmedAt: null, baseId: null, extensions: [], marks: [], ...more
});

/* Seats: A the office copy · B only the own copy (an open area) · C–F no name at the seat · G nobody asks · H nothing opens. */
const [A, B, C, D, E, F, G, H] = [101, 102, 103, 104, 105, 106, 107, 108].map(id);
const seatKeyB = bytes();
const seats = new Map([
  [DATA, [
    row(A, await officeName(DATA, A, 'Anna Nowak')),
    row(B, { ownNameSealed: await m.sealName(seatKeyB, m.seatOwnNameAad(B), 'Bartosz Kowal'), seatKeyForIntake: b64(await m.wrapKey(intakes.get(DATA).publicKey, m.seatAad(B), seatKeyB)) }),
    row(C), row(D), row(E), row(F), row(G, await officeName(DATA, G, 'Gabriela Obca')), row(H)
  ]],
  [PARISH, []],
  [STAFF, []],
  [COURSE, [row(id(201), { ...await officeName(COURSE, id(201), 'Celina Kurs'), origin: 'link' })]],
  [BASE, [row(id(202), { ...await officeName(BASE, id(202), 'Dawid Baza'), origin: 'link' })]]
]);
const field = (fieldId, areaId, identityRole, kind = 'line', removedAt = null) => ({
  fieldId, areaId, labelAreaId: PARISH, labelEpoch: 1, kind, position: 0, labelSealed: '', helpSealed: null, optionsSealed: null, epoch: 1, isRequired: true, isHalfWidth: false,
  identityRole, selfEdit: true, personOnly: false, linkCheck: false, removedAt
});
let fields = [field(PHONE, PARISH, 'phone', 'phone'), field(GIVEN, DATA, 'given_name'), field(SURNAME, DATA, 'surname'), field(CLOSED, FOREIGN, 'none', 'text')];
const registrations = [
  await registration(1, A, [await answer(GIVEN, 'Anna', 'office'), await answer(SURNAME, 'Nowak', 'office')]),
  await registration(3, C, [await answer(GIVEN, 'Cezary', 'office'), await answer(SURNAME, 'Lis', 'office'), await answer(PHONE, '600 000 003', 'office')]),
  await registration(4, D, [await answer(GIVEN, 'Dorota', intakes.get(DATA)), await answer(SURNAME, 'Mak', intakes.get(DATA))]),
  /* an early correction through the link: under the intake of another area of this form */
  await registration(5, E, [await answer(GIVEN, 'Ewa', intakes.get(PARISH)), await answer(SURNAME, 'Sowa', intakes.get(DATA))]),
  await registration(6, F, [await answer(GIVEN, 'Filip', 'office'), await answer(SURNAME, 'Wilk', 'office')], { hidden: true }),
  await registration(7, G, [await answer(GIVEN, 'Gabriela', 'office')]),
  await registration(8, H, [await answer(GIVEN, 'Henryk', foreign), await answer(SURNAME, 'Zamek', foreign)]),
  /* an extension of C's entry: never the source of a name */
  await registration(9, C, [await answer(GIVEN, 'Notatka', 'office')], { baseId: id(503) })
];

/* -- The service --------------------------------------------------------------------------------------------------- */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let log = [];
let mayForm = true;
const roleName = async (area, role, name) => ({ roleId: role, epoch: 1, nameSealed: b64(await m.sealText(epochKeys.get(area), m.aad('area', 'member_name', `${area}.${role}`, m.Field.AreaMemberName, 1), name)) });
const TEACHER = id(301), PUPIL = id(302), GHOST = id(303);
const areaNames = new Map([[COURSE, [await roleName(COURSE, PUPIL, 'Paweł Uczeń')]], [STAFF, []]]);

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  if (url.origin !== API) throw new Error(`refused: ${url.href}`);
  const method = init.method ?? 'GET';
  log.push(`${method} ${url.pathname}`);
  if (method !== 'GET') return json({ message: 'no' }, 500);
  const p = url.pathname.split('/').slice(1);
  if (p[0] === 'workspace' && p[1] === 'virtual' && p[3] === 'plan') {
    return p[2] === VIRTUAL ? (mayForm ? json({ areaId: VIRTUAL, name: 'private', moduleId: FORM, submitterLevel: 'write', members: [], issuers: [], missing: [], behind: [] }) : json({ message: 'nie' }, 403)) : json({ message: 'nie ma' }, 404);
  }
  if (p[1] === 'part' && p[3] === 'virtual') return json({ moduleId: FORM, formAreaId: PARISH, ready: true, registrations: 7, virtualAreas: [] });
  if (p[1] === 'part' && p[3] === 'fields') return json({ fields, design: null });
  if (p[1] === 'part' && p[3] === 'registrations') return json({ registrations: url.searchParams.get('hidden') === '1' ? registrations : registrations.filter((r) => !r.hidden) });
  /* The virtual area is not in the own list: the rule gives certificates for the areas of the persons, not for it. */
  if (p[1] === 'areas') return json({ areas: [{ areaId: PARISH, parentAreaId: null }, { areaId: DATA, parentAreaId: PARISH }, { areaId: COURSE, parentAreaId: null }, { areaId: STAFF, parentAreaId: COURSE }, { areaId: BASE, parentAreaId: null }] });
  if (p[1] === 'area') {
    const area = p[2];
    if (p[3] === 'seats') return seats.has(area) ? json({ areaId: area, seats: seats.get(area) }) : json({ message: 'nie ma' }, 404);
    if (p[3] === 'intake') return intakeRows.has(area) ? json(intakeRows.get(area)) : json({ message: 'nie ma' }, 404);
    if (p[3] === 'keys') return json({ keys: areaKeyRows.get(area) ?? [] });
    if (p[3] === 'names') return json({ names: areaNames.get(area) ?? [] });
  }
  return json({ message: 'nie ma' }, 404);
};

const seat = (s) => ({ holder: `s:${s}`, roleId: null, seatId: s });
const role = (r) => ({ holder: `r:${r}`, roleId: r, seatId: null });
const me = { ring, roles: [{ id: TEACHER }], names: new Map([[TEACHER, 'Tomasz Nauczyciel']]) };
const named = async (area, holders, alsoIn) => { log = []; return Object.fromEntries(await m.learnerNames(area, holders, me, alsoIn)); };
const asked = (path) => log.filter((l) => l === `GET ${path}`).length;

/* == 1. The area of the persons of a form with two areas for its answers =========================================== */
{
  const got = await named(VIRTUAL, [A, B, C, D, E, F].map(seat));
  check('1 every learner has the name from the form: office copy, own copy, answers (office key, intake, another intake, hidden entry)', got, {
    [`s:${A}`]: 'Anna Nowak', [`s:${B}`]: 'Bartosz Kowal', [`s:${C}`]: 'Cezary Lis', [`s:${D}`]: 'Dorota Mak', [`s:${E}`]: 'Ewa Sowa', [`s:${F}`]: 'Filip Wilk'
  });
  check('1 the seats were looked for where the question for the name stores its answers', asked(`/workspace/area/${DATA}/seats`), 1);
  check('1 all named: no walk through the other areas', log.some((l) => l.endsWith('/workspace/areas')), false);
  check('2 reading only: nothing was written', log.filter((l) => !l.startsWith('GET ')), []);

  const first = await named(VIRTUAL, [A, B].map(seat));
  check('2 both names stand at the seats: the entries of the form are not fetched', [Object.values(first), asked(`/workspace/part/${FORM}/registrations`)], [['Anna Nowak', 'Bartosz Kowal'], 0]);

  const upper = await named(VIRTUAL, [A.toUpperCase(), C.toUpperCase()].map(seat));
  check('2 identifiers in another case still meet', Object.values(upper), ['Anna Nowak', 'Cezary Lis']);

  const closed = await named(VIRTUAL, [A, H].map(seat));
  check('2 what no key opens stays without a name — and takes nobody else\'s', closed, { [`s:${A}`]: 'Anna Nowak' });
  check('2 nobody asked: no request at all', [await named(VIRTUAL, []), log.length], [{}, 0]);

  mayForm = false;
  check('2 a form I do not lead: no names, no error', await named(VIRTUAL, [A, C].map(seat)), {});
  mayForm = true;

  /* The question for the name was taken off the form, or never said that it is one: the first line filled in. */
  const before = fields;
  fields = fields.map((f) => (f.fieldId === GIVEN || f.fieldId === SURNAME ? { ...f, removedAt: '2026-11-01T00:00:00Z' } : f));
  check('2 questions taken off the form still name', await named(VIRTUAL, [seat(C)]), { [`s:${C}`]: 'Cezary Lis' });
  fields = before.map((f) => ({ ...f, identityRole: f.fieldId === PHONE ? 'phone' : 'none' }));
  check('2 a form that marks no question as a name: the first line, as in its list', await named(VIRTUAL, [seat(C)]), { [`s:${C}`]: 'Cezary' });
  fields = before;
}

/* == 3. An ordinary area ============================================================================================ */
{
  const got = await named(STAFF, [seat(id(201)), seat(id(202)), role(PUPIL), role(TEACHER), role(GHOST)], [BASE, undefined, null, '']);
  check('3 a course: the area above, the area of the base, accounts by their roles, my own by my names', got, {
    [`s:${id(201)}`]: 'Celina Kurs', [`s:${id(202)}`]: 'Dawid Baza', [`r:${PUPIL}`]: 'Paweł Uczeń', [`r:${TEACHER}`]: 'Tomasz Nauczyciel'
  });
  const near = await named(COURSE, [seat(id(201)), role(PUPIL)], [BASE]);
  check('3 all named in the first area: the next is not asked', [Object.values(near), asked(`/workspace/area/${BASE}/seats`)], [['Celina Kurs', 'Paweł Uczeń'], 0]);
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
