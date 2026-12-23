/**
 * 2026-12-23 — PHASE 0, P0.4: DIE WURZEL EINER WSPÓLNOTA MIT INNEREM UMSCHLAG und DERSELBE MENSCH NUR DURCH SEINE
 * KENNUNG (`src/app/communities/communityRoot.ts`, `communityJson.ts`, `communityEdit.ts`, `communityImport.ts`),
 * nachgemessen — ohne Dienst:
 *
 *   1. Innerer Umschlag: wer leitet, öffnet {doc, state}; wer nicht leitet (oder ein anderer Bereich), öffnet nichts
 *      und sieht nur `view`; jedes Speichern ein neuer Schlüssel; ohne Empfänger kein Speichern.
 *   2. Die alte Form (`kind: "community"`) liest sich weiter, die Einheit auch.
 *   3. Der Vergleich alt ↔ neu: gleich bei unveränderter Umwandlung (auch nach JSON-Rundweg und anderer
 *      Schlüsselreihenfolge), ungleich mit der Stelle, wenn ein Feld abweicht.
 *   4. Wer den inneren Schlüssel bekommt: wer speichert, die Leitenden der Wurzel, wer ihren Bereich führt.
 *   5. B7: gleiche Namen verbinden nie — nur ein ausdrücklicher Schlüssel; Zusammenlegen nur ausdrücklich, mit
 *      „Link bleibt" / „Link endet"; Zusammenlegen zweier Wspólnoty legt keine Menschen zusammen.
 *
 *   node scripts/app-community-root-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-community-root-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}communities/community';
export * from '${app}communities/communityJson';
export * from '${app}communities/communityCompile';
export * from '${app}communities/communityRoot';
export { addPeople, mergePersons, sameNames, removePerson } from '${app}communities/communityEdit';
export { mergeCommunities } from '${app}communities/communityImport';
export { EXAMPLES } from '${app}communities/communityExamples';
export { newWrapPair, toBase64Url, fromBase64Url, aad, open, Field, KEY_SIZE } from '${app}core/crypto';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error', jsx: 'automatic'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
await rm(workspace, { recursive: true, force: true });

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const roundTrip = (v) => JSON.parse(JSON.stringify(v));

const fakeState = (doc) => {
  const state = { units: {}, councils: {}, roles: {}, links: {}, joins: [], holds: [] };
  for (const f of m.flatten(doc.unit)) {
    state.units[f.unit.key] = `area-${f.unit.key}`;
    const c = m.councilOf(doc, f.unit);
    if (c) state.councils[c.key] = `area-${c.key}`;
    for (const p of m.positionsOf(doc, f.unit)) state.roles[`${f.unit.key}/${p.key}`] = `role-${f.unit.key}-${p.key}`;
  }
  return state;
};

/* Das Beispiel mit den meisten Personen, dazu Felder nur für die Leitenden — der Fall, um den es geht. */
const example = m.EXAMPLES.map((e) => m.readCommunity(e.doc())).filter((r) => !('error' in r)).map((r) => r.doc)
  .reduce((a, b) => (b.persons.length > (a?.persons.length ?? 0) ? b : a), null);
ok(example !== null && example.persons.length >= 2, 'an example with persons');
const SECRET = { key: 'p0-zdrowie', label: 'Zdrowie', kind: 'text', leadersOnly: true };
const doc = {
  ...example,
  fields: [...example.fields, SECRET],
  persons: example.persons.map((p, i) => ({ ...p, fields: { ...(p.fields ?? {}), [SECRET.key]: `alergia-${i}-orzechy` } }))
};
const state = fakeState(doc);
for (const p of doc.persons) state.links[p.key] = { invitationId: `inv-${p.key}`, linkRoleId: `link-${p.key}`, roles: [], at: '2026-12-01T00:00:00Z' };
const view = m.unitView(doc, state, doc.unit.key, `area-${doc.unit.key}`, null);
const AREA = '0b0e4c3a-6a7d-4c1e-9a55-1f2e3d4c5b6a';
const OTHER_AREA = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

const leader = await m.newWrapPair();
const stranger = await m.newWrapPair();
const LEADER = 'aaaaaaaa-0000-4000-8000-000000000001';
const STRANGER = 'aaaaaaaa-0000-4000-8000-000000000002';
const pub = (pair) => m.toBase64Url(pair.publicKey);
const holds = (map) => async (roleId) => map[roleId.toLowerCase()] ?? null;

/* 1. Innerer Umschlag */
{
  const body = { doc, state };
  const inner = await m.sealInner(AREA, body, [{ roleId: LEADER, wrapPublicKey: pub(leader) }]);
  ok(inner.v === 1 && inner.wraps.length === 1 && inner.wraps[0].roleId === LEADER, 'one wrap for the one leader');
  const wireText = JSON.stringify({ kind: 'root', view, inner });
  ok(JSON.stringify(body).includes('alergia-0-orzechy') && !wireText.includes('alergia-') && !wireText.includes(SECRET.key), 'leaders-only values are not in the wire form');
  const wire = roundTrip({ kind: 'root', view, inner });
  ok(m.isWireRoot(wire), 'the new form is recognised by its shape');
  const opened = await m.openInner(AREA, wire.inner, holds({ [LEADER]: leader.privateKey }));
  assert.deepEqual(opened, roundTrip(body), 'the leader opens doc and state'); checks += 1;
  ok(await m.openInner(AREA, wire.inner, holds({ [STRANGER]: stranger.privateKey })) === null, 'a role without a wrap opens nothing');
  ok(await m.openInner(AREA, wire.inner, holds({ [LEADER]: stranger.privateKey })) === null, 'a non-leader key under the leader id opens nothing');
  ok(await m.openInner(AREA, wire.inner, holds({})) === null, 'no keys, nothing opens');
  ok(await m.openInner(OTHER_AREA, wire.inner, holds({ [LEADER]: leader.privateKey })) === null, 'the envelope is bound to its area');
  const bent = { ...wire.inner, sealed: m.toBase64Url(m.fromBase64Url(wire.inner.sealed).map((b, i) => (i === 40 ? b ^ 1 : b))) };
  ok(await m.openInner(AREA, bent, holds({ [LEADER]: leader.privateKey })) === null, 'a changed byte opens nothing');
  ok(await m.openInner(AREA, { ...wire.inner, v: 2 }, holds({ [LEADER]: leader.privateKey })) === null, 'an unknown envelope version opens nothing');
  const again = await m.sealInner(AREA, body, [{ roleId: LEADER, wrapPublicKey: pub(leader) }]);
  ok(again.sealed !== inner.sealed && again.wraps[0].key !== inner.wraps[0].key, 'every save a fresh inner key');
  let threw = false;
  try { await m.sealInner(AREA, body, []); } catch { threw = true; }
  ok(threw, 'no readers → no save');
  const two = await m.sealInner(AREA, body, [{ roleId: LEADER, wrapPublicKey: pub(leader) }, { roleId: STRANGER.toUpperCase(), wrapPublicKey: pub(stranger) }, { roleId: LEADER.toUpperCase(), wrapPublicKey: pub(leader) }]);
  ok(two.wraps.length === 2, 'each reader once (case does not matter)');
  ok((await m.openInner(AREA, two, holds({ [STRANGER]: stranger.privateKey }))) !== null, 'a leader added later opens the next save');

  /* Wer nicht leitet, liest nur view — über denselben Weg, den loadSetup geht. */
  const notLeader = await m.readSetupValue(AREA, wire, holds({ [STRANGER]: stranger.privateKey }));
  ok(notLeader.form === 'sealed' && notLeader.stored.kind === 'root' && !('doc' in notLeader.stored) && !('state' in notLeader.stored), 'non-leader: only the view');
  assert.deepEqual(notLeader.stored.view, roundTrip(view), 'non-leader: the view is there'); checks += 1;
  const asLeader = await m.readSetupValue(AREA, wire, holds({ [LEADER]: leader.privateKey }));
  ok(asLeader.form === 'sealed' && asLeader.stored.kind === 'community', 'leader: the community');
  assert.deepEqual(asLeader.stored, roundTrip({ kind: 'community', doc, state, view }), 'leader: doc, state and view as saved'); checks += 1;
  ok(m.uniqueReaders(Array.from({ length: 80 }, (_, i) => ({ roleId: `r-${i}`, wrapPublicKey: 'x' }))).length === m.MAX_READERS, 'at most MAX_READERS wraps');
}

/* 2. Die alte Form liest sich weiter */
{
  const old = roundTrip({ kind: 'community', doc, state, view });
  const read = await m.readSetupValue(AREA, old, holds({}));
  ok(read.form === 'old' && read.stored.kind === 'community', 'old form: read without any wrap key');
  assert.deepEqual(read.stored, old, 'old form: unchanged'); checks += 1;
  ok(!m.isWireRoot(old), 'old form is not the new form');
  const unit = roundTrip({ kind: 'unit', rootAreaId: AREA, unitKey: 'x', view });
  ok((await m.readSetupValue(AREA, unit, holds({}))).form === 'unit', 'a unit document stays a unit');
  ok((await m.readSetupValue(AREA, null, holds({}))).stored === null, 'nothing → nothing');

  /* Die äussere Hülle: die alte Form wie bisher (Fassung 1), die neue Wurzel so, dass ein Browser von gestern sie nicht öffnet. */
  const epochKey = crypto.getRandomValues(new Uint8Array(m.KEY_SIZE));
  const yesterday = async (blob) => {
    try { return JSON.parse(new TextDecoder().decode(await m.open(epochKey, m.aad('area', 'setup', AREA, m.Field.AreaSetup, 1), blob))); } catch { return undefined; }
  };
  const oldBlob = await m.sealSetupValue(epochKey, AREA, old);
  assert.deepEqual(await yesterday(oldBlob), old, 'old form: a browser of yesterday still opens it'); checks += 1;
  assert.deepEqual(await m.openSetupValue(epochKey, AREA, oldBlob), old, 'old form: this browser opens it'); checks += 1;
  const unitBlob = await m.sealSetupValue(epochKey, AREA, unit);
  ok((await yesterday(unitBlob))?.kind === 'unit', 'a unit document: unchanged for a browser of yesterday');
  const wire = { kind: 'root', view, inner: await m.sealInner(AREA, { doc, state }, [{ roleId: LEADER, wrapPublicKey: pub(leader) }]) };
  const newBlob = await m.sealSetupValue(epochKey, AREA, wire);
  ok(await yesterday(newBlob) === undefined, 'new form: a browser of yesterday cannot open it (it stops as "unreadable" instead of taking the root for empty)');
  ok(m.isWireRoot(await m.openSetupValue(epochKey, AREA, newBlob)), 'new form: this browser opens it');
  ok(await m.openSetupValue(epochKey, OTHER_AREA, newBlob) === undefined, 'the outer seal is bound to its area');
  ok(await m.openSetupValue(crypto.getRandomValues(new Uint8Array(m.KEY_SIZE)), AREA, newBlob) === undefined, 'a wrong epoch key opens nothing');
}

/* 3. Der Vergleich alt ↔ neu (wie compareRoot ihn macht: alte Fassung gegen die geöffnete neue) */
{
  const old = roundTrip({ kind: 'community', doc, state, view });
  const wire = roundTrip({ kind: 'root', view: old.view, inner: await m.sealInner(AREA, { doc: old.doc, state: old.state }, [{ roleId: LEADER, wrapPublicKey: pub(leader) }]) });
  const now = (await m.readSetupValue(AREA, wire, holds({ [LEADER]: leader.privateKey }))).stored;
  const same = m.compareBodies(old, now);
  ok(same.equal && same.note === null, 'unchanged conversion → equal');
  const reorder = (v) => (Array.isArray(v) ? v.map(reorder) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)])) : v);
  ok(m.compareBodies(old, { doc: reorder(now.doc), state: reorder(now.state) }).equal, 'key order does not matter');
  const who = now.doc.persons.findIndex((p) => p.fields !== undefined);
  const field = Object.keys(now.doc.persons[who].fields)[0];
  const changed = roundTrip(now);
  changed.doc.persons[who].fields[field] = `${changed.doc.persons[who].fields[field]}!`;
  const diff = m.compareBodies(old, changed);
  ok(!diff.equal && diff.note === `doc.persons[${who}].fields.${field}`, `a changed field → unequal at ${diff.note}`);
  const lost = roundTrip(now);
  lost.state.links = {};
  ok(m.compareBodies(old, lost).note?.startsWith('state.links') === true, 'lost links → unequal in state');
  const shorter = roundTrip(now);
  shorter.doc.persons.pop();
  ok(!m.compareBodies(old, shorter).equal, 'a missing person → unequal');
  ok(m.compareBodies(old, { ...now, view: null }).equal, 'only doc and state are compared');
}

/* 4. Wer den inneren Schlüssel bekommt */
{
  const lead = m.positionsOf(doc, doc.unit).filter((p) => p.rights === 'lead');
  const other = m.positionsOf(doc, doc.unit).filter((p) => p.rights !== 'lead');
  const keyOf = (roleId) => `pub-${roleId}`;
  const readers = m.rootReaders({
    doc, state,
    saver: { roleId: 'saver-role', wrapPublicKey: 'pub-saver' },
    members: [
      { roleId: 'admin-member', wrapPublicKey: 'pub-admin', capabilities: ['read', 'admin'] },
      { roleId: 'reading-member', wrapPublicKey: 'pub-reader', capabilities: ['read'] }
    ],
    publicKeyOf: keyOf
  });
  const ids = readers.map((r) => r.roleId);
  ok(ids[0] === 'saver-role', 'the saver first');
  ok(ids.includes('admin-member') && !ids.includes('reading-member'), 'admins of the root area yes, readers no');
  for (const p of lead) ok(ids.includes(state.roles[`${doc.unit.key}/${p.key}`]), `leading position ${p.key} gets the key`);
  for (const p of other) ok(!ids.includes(state.roles[`${doc.unit.key}/${p.key}`]), `position ${p.key} (${p.rights}) does not`);
  const below = m.flatten(doc.unit).filter((f) => f.parent !== null);
  for (const f of below) for (const p of m.positionsOf(doc, f.unit)) ok(!ids.includes(state.roles[`${f.unit.key}/${p.key}`]), `position ${p.key} in ${f.unit.key} below does not`);
  const unknown = m.rootReaders({ doc, state, saver: { roleId: 'saver-role', wrapPublicKey: 'pub-saver' }, members: [] });
  ok(unknown.length === 1, 'a leading role without a known public key gets no wrap (next save)');
}

/* 5. B7 — derselbe Mensch nur durch seine Kennung */
const base = (persons, people) => ({
  format: 'recreatio/community', version: 1, name: 'Probe',
  positions: [{ key: 'lider', name: 'Lider', rights: 'lead' }, { key: 'czlonek', name: 'Członek', rights: 'member' }],
  unit: { key: 'probe', name: 'Probe', positions: ['lider', 'czlonek'], ...(people === undefined ? {} : { people }) },
  persons
});
{
  const two = m.readCommunity(base([{ name: 'Anna Nowak', places: [{ unit: 'probe', position: 'lider' }] }, { name: 'Anna Nowak', places: [{ unit: 'probe', position: 'czlonek' }] }]));
  ok(!('error' in two) && two.doc.persons.length === 2, 'two persons with the same name and no key stay two');
  ok(two.doc.persons[0].key === 'anna-nowak' && two.doc.persons[1].key === 'anna-nowak-2', 'the second gets a free key');
  ok(two.warnings.length === 1 && two.warnings[0].includes('anna-nowak-2'), 'one warning naming the new key');
  const accents = m.readCommunity(base([{ name: 'Anna Wójcik', places: [] }, { name: 'Anna Wojcik', places: [] }]));
  ok(accents.doc.persons.length === 2 && accents.warnings.length === 1 && accents.warnings[0].includes('Anna Wójcik'), 'similar names: two persons and a warning naming the other');
  const keyed = m.readCommunity(base([{ key: 'an', name: 'Anna Nowak', places: [{ unit: 'probe', position: 'lider' }] }, { key: 'an', name: 'Anna Nowak', places: [{ unit: 'probe', position: 'czlonek' }] }]));
  ok(keyed.doc.persons.length === 1 && keyed.doc.persons[0].places.length === 2 && keyed.warnings.length === 0, 'the same explicit key is the same person');
  const twoNames = m.readCommunity(base([{ key: 'an', name: 'Anna Nowak', places: [] }, { key: 'an', name: 'Anna Kowal', places: [] }]));
  ok(twoNames.doc.persons.length === 1 && twoNames.warnings.length === 1, 'one key, two names: one person and a warning');
  const reservedFirst = m.readCommunity(base([{ name: 'Anna Nowak', places: [] }, { key: 'anna-nowak', name: 'Anna Nowakowa', places: [] }]));
  ok(reservedFirst.doc.persons.length === 2 && reservedFirst.doc.persons.find((p) => p.key === 'anna-nowak').name === 'Anna Nowakowa', 'an explicit key wins over a key made from a name');
  const shorthand = m.readCommunity(base([{ key: 'an', name: 'Anna Nowak', places: [] }], { czlonek: ['@an', 'Anna Nowak', 'Jan Lis', 'Jan Lis'] }));
  const an = shorthand.doc.persons.find((p) => p.key === 'an');
  ok(an.places.length === 1 && an.places[0].position === 'czlonek', '"@key" in people means that person');
  ok(shorthand.doc.persons.length === 4 && shorthand.doc.persons.filter((p) => p.name === 'Jan Lis').length === 2, 'names in people are new persons, also twice');
  const round = m.readCommunity(roundTrip(m.exportCommunity(two.doc)));
  ok(round.doc.persons.length === 2 && round.warnings.length === 0, 'two same-named persons survive export → read without a warning');
}
{
  const read = m.readCommunity(base([{ key: 'an', name: 'Anna Nowak', places: [{ unit: 'probe', position: 'lider' }], fields: {} }]));
  const doc1 = read.doc;
  const added = m.addPeople(doc1, 'probe', 'czlonek', 'Anna Nowak\n@an\n@nikt\nJan Lis');
  ok(added.doc.persons.length === 3, 'addPeople: a same-named line is a new person');
  ok(added.alike.length === 1 && added.alike[0].existing[0] === 'an' && added.alike[0].added === 'anna-nowak', 'addPeople: the same name is only a hint');
  ok(added.doc.persons.find((p) => p.key === 'an').places.length === 2, 'addPeople: "@an" places the existing person');
  ok(added.unknown.length === 1 && added.unknown[0] === '@nikt', 'addPeople: an unknown key is said, not guessed');
  const twins = m.sameNames(added.doc);
  ok(twins.length === 1 && twins[0].keys.includes('an') && twins[0].keys.includes('anna-nowak'), 'sameNames finds the pair');

  /* Zusammenlegen, ausdrücklich: Plätze gehen mit, der zweite Eintrag bleibt als Spur mit der Wahl zum Link. */
  const st = fakeState(added.doc);
  st.links['an'] = { invitationId: 'inv-an', linkRoleId: 'link-an', roles: [], at: '' };
  st.links['anna-nowak'] = { invitationId: 'inv-an2', linkRoleId: 'link-an2', roles: [], at: '' };
  const before = { kind: 'community', doc: added.doc, state: st, view: m.unitView(added.doc, st, 'probe', 'area-probe', null) };
  for (const link of ['keep', 'revoke']) {
    const merged = m.mergePersons(added.doc, 'an', 'anna-nowak', link);
    const into = merged.persons.find((p) => p.key === 'an');
    const gone = merged.persons.find((p) => p.key === 'anna-nowak');
    ok(into.places.length === 2 && gone.remove === true && gone.merged.into === 'an' && gone.merged.link === link, `merge (${link}): places joined, trace kept`);
    ok(m.sameNames(merged).length === 0, `merge (${link}): no twins left`);
    const lines = m.planLines(merged, before, new Map()).filter((l) => l.kind === 'person').map((l) => l.text);
    ok(lines.some((t) => t.startsWith('Anna Nowak: połączono z „Anna Nowak”') && (link === 'keep' ? t.includes('link zostaje') : t.includes('przestaje działać'))), `merge (${link}): the plan says what happens to the link`);
  }
  const never = m.mergePersons(added.doc, 'an', 'anna-nowak', null);
  ok(never.persons.length === 2 && !never.persons.some((p) => p.key === 'anna-nowak'), 'merge of a never-saved entry: the entry goes');
  ok(m.removePerson(m.mergePersons(added.doc, 'an', 'anna-nowak', 'keep'), 'anna-nowak', false).persons.find((p) => p.key === 'anna-nowak').merged === undefined, 'restoring a merged entry forgets the merge');

  /* Der Plan warnt bei gleichen Namen unter verschiedenen Schlüsseln und bei einem Schlüssel mit neuem Namen. */
  const renamed = { ...added.doc, persons: added.doc.persons.map((p) => (p.key === 'an' ? { ...p, name: 'Anna Nowakowa' } : p)) };
  const old = { kind: 'community', doc: doc1, state: fakeState(doc1), view: null };
  const warns = m.planLines(renamed, old, new Map()).filter((l) => l.kind === 'warn').map((l) => l.text);
  ok(warns.some((t) => t.startsWith('Anna Nowakowa: ten sam klucz co „Anna Nowak” (an)')), 'plan: same key, other name → same person, said');
  ok(warns.some((t) => t.startsWith('Anna Nowak: ktoś o tym imieniu już jest we wspólnocie (an)')), 'plan: same name, other key → two persons, said');
}
{
  /* Zwei Wspólnoty unter eine: gleiche Schlüssel und Namen bleiben zwei Menschen, außer ausdrücklich gewählt. */
  const a = m.readCommunity({ ...base([{ key: 'an', name: 'Anna Nowak', places: [{ unit: 'probe', position: 'czlonek' }] }]), unit: { key: 'a', name: 'A', positions: ['lider', 'czlonek'] } });
  const b = m.readCommunity({ ...base([{ key: 'an', name: 'Anna Nowak', places: [{ unit: 'probe', position: 'czlonek' }] }]), unit: { key: 'b', name: 'B', positions: ['lider', 'czlonek'] } });
  const fix = (r, unit) => ({ ...r.doc, persons: r.doc.persons.map((p) => ({ ...p, places: [{ unit, position: 'czlonek' }] })) });
  const da = fix(a, 'a');
  const db = fix(b, 'b');
  const sa = fakeState(da); sa.links.an = { invitationId: 'inv-a', linkRoleId: 'link-a', roles: [], at: '' };
  const sb = fakeState(db); sb.links.an = { invitationId: 'inv-b', linkRoleId: 'link-b', roles: [], at: '' };
  const top = { key: 'top', name: 'Top', kind: 'organisation' };
  const plain = m.mergeCommunities([{ doc: da, state: sa }, { doc: db, state: sb }], top);
  ok(plain.doc.persons.length === 2 && new Set(plain.doc.persons.map((p) => p.key)).size === 2, 'merging communities never merges persons');
  const second = plain.doc.persons.find((p) => p.key !== 'an');
  ok(plain.state.links.an.linkRoleId === 'link-a' && plain.state.links[second.key].linkRoleId === 'link-b', 'each keeps its own link');
  ok(m.sameNames(plain.doc).length === 1, 'the same names are offered as a hint');
  const chosen = m.mergeCommunities([{ doc: da, state: sa }, { doc: db, state: sb }], top, [{ into: 'an', from: second.key, link: 'keep' }]);
  const trace = chosen.doc.persons.find((p) => p.key === second.key);
  ok(trace.remove === true && trace.merged.into === 'an' && trace.merged.link === 'keep', 'an explicit choice merges, with the link choice');
  ok(chosen.doc.persons.find((p) => p.key === 'an').places.length === 2, 'the merged person holds both places');
}

console.log(`app-community-root-check: ${checks} checks passed`);
