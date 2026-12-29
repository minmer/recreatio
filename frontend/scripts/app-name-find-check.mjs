/**
 * 2026-12-25 — A NAME FINDS ITS TARGET, OR SAYS SO (Common goal, Library & Scriptorium package 2: library/findName.ts,
 * namePlaces.ts, libraryJson.ts planLibraryImport, the Scriptorium and combined imports, the check on the server, refIndex and
 * pointsAt), without a browser and without the service, on made-up entries:
 *
 *   names       <uuid>, @name, @@handle:@name; one place → its id; two places → an error that names both; never a guess
 *   done when   a text naming @@ze-skarbca:@zs/t/krzyz finds the tower, also when a second base has the same name; the same
 *               file without that base in reach lists the link with its place before anything is saved (saving needs the tick)
 *   in the text [[krzyż|@@ze-skarbca:@zs/t/krzyz]] stays written and must find its target too
 *   library     the Library import lists a link without a target (no more silent drop)
 *   server      check_import: a base not in this access is „not checked", never „missing"
 *   joint 2     refIndex reads person:/area:/event: addresses in fields; pointsAt finds them
 *
 *   node scripts/app-name-find-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-name-find-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as F from '${app}library/findName';
export { knowledgePlace, storePlace, missingCheckLines } from '${app}library/namePlaces';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { planLibraryImport } from '${app}library/libraryJson';
export { checkImport } from '${app}importCheck/registry';
export { refsOf, referenceIndex, warmReferenceIndex } from '${app}library/refIndex';
export { addressTarget } from '${app}library/addressRead';
export { t } from '${app}core/i18n';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { F } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- Made-up places: two knowledge bases that both know „zs/t/krzyz", and an empty Scriptorium -------------------------------- */
const TOWER = '01a0f4c1-0000-7000-8000-00000000a001';
const OTHER = '01a0f4c1-0000-7000-8000-00000000b001';
const base = (libraryId, entries) => ({
  libraryId,
  docs: () => [],
  entity: (id) => entries.find((e) => e.id === id),
  byImportRef: (name, among) => (among === 'entity' ? entries.find((e) => e.ref === name) : undefined)
});
const skarbiec = X.knowledgePlace(base('01a0f4c1-0000-7000-8000-0000000000aa', [{ id: TOWER, ref: 'zs/t/krzyz' }]), 'Ze skarbca', 'ze-skarbca');
const kopia = X.knowledgePlace(base('01a0f4c1-0000-7000-8000-0000000000bb', [{ id: OTHER, ref: 'zs/t/krzyz' }]), 'Kopia robocza', 'kopia');
const empty = () => ({ docs: () => [], get: () => undefined, byKey: () => undefined, own: () => undefined, ownByKey: () => undefined, all: () => [], libraryId: '01a0f4c1-0000-7000-8000-0000000000cc' });

/* == 1. The rule =============================================================================================================== */
{
  eq(F.findName('@@ze-skarbca:@zs/t/krzyz', [skarbiec, kopia]), { id: TOWER, place: 'Ze skarbca' }, 'rule: @@handle:@name finds the tower in that base');
  eq(F.findName('@@kopia:@zs/t/krzyz', [skarbiec, kopia]), { id: OTHER, place: 'Kopia robocza' }, 'rule: the other handle finds the other tower');
  eq(F.findName('@zs/t/krzyz', [skarbiec, kopia]), { twice: ['Ze skarbca', 'Kopia robocza'] }, 'rule: a bare name in two bases names both, never a guess');
  eq(F.findName('@zs/t/krzyz', [skarbiec]), { id: TOWER, place: 'Ze skarbca' }, 'rule: a bare name in one base finds it');
  eq(F.findName(TOWER, [kopia, skarbiec]), { id: TOWER, place: 'Ze skarbca' }, 'rule: an id is found where it lies');
  eq([F.findName('@@ze-skarbca:@zs/t/krzyz', [kopia]), F.findName('@@ze-skarbca:@zs/t/krzyz', [kopia], false)], [{ missing: true }, { unchecked: '@@ze-skarbca' }],
    'rule: a base not in reach — missing in the app, „not checked" on the server');
  eq([F.findName('@nic', [skarbiec]), F.findName('@nic', [skarbiec], false)], [{ missing: true }, { unchecked: '@nic' }], 'rule: a name found nowhere');
  eq(F.crossTokensIn('Na [[krzyżu|@@ze-skarbca:@zs/t/krzyz]] i [[tu|@zwykly]].'), ['@@ze-skarbca:@zs/t/krzyz'], 'rule: links between bases in a text');
}

/* == 2. Done when: a text that names the tower ================================================================================= */
const doc = (data) => ({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'text', key: 'kazania/krzyz', data: { title: 'O krzyżu', ...data } }] });
{
  const plan = X.planScriptoriumImport(doc({ about: ['@@ze-skarbca:@zs/t/krzyz'] }), empty(), { places: () => [skarbiec, kopia] });
  ok(!('error' in plan), `done when: the document plans (${'error' in plan ? plan.error : ''})`);
  const text = plan.drafts.find((d) => d.kind === 'text');
  eq([text?.data.about, plan.missing ?? []], [[TOWER], []], 'done when: the text finds the tower and stores its id, although a second base has the same name');

  const twice = X.planScriptoriumImport(doc({ about: ['@zs/t/krzyz'] }), empty(), { places: () => [skarbiec, kopia] });
  ok('error' in twice && twice.error.includes('Ze skarbca') && twice.error.includes('Kopia robocza') && twice.error.includes('@zs/t/krzyz'), 'two places: the import stops and names both bases');

  const without = X.planScriptoriumImport(doc({ about: ['@@ze-skarbca:@zs/t/krzyz'] }), empty(), { places: () => [kopia] });
  ok(!('error' in without), 'without the base: the document still plans (nothing guessed, nothing saved yet)');
  eq((without.missing ?? []).map((m) => [m.ref, m.unchecked === true, /about/.test(m.where)]), [['@@ze-skarbca:@zs/t/krzyz', false, true]],
    'without the base: the preview lists the link with its place (the field) before anything is saved');
  eq(without.drafts.find((d) => d.kind === 'text')?.data.about, undefined, 'without the base: the link is not stored as a guess');
  ok(without.warnings.some((w) => w === X.t('libraryData.import.missingLinks', { count: 1 })), 'without the base: the preview says one link finds no target');
}

/* == 3. In the text itself ===================================================================================================== */
{
  const body = 'Patrz [[krzyż|@@ze-skarbca:@zs/t/krzyz]].';
  const found = X.planScriptoriumImport(doc({ body }), empty(), { places: () => [skarbiec, kopia] });
  eq([found.drafts.find((d) => d.kind === 'text')?.data.body, found.missing ?? []], [body, []], 'in the text: the link stays written and finds its target');
  const lost = X.planScriptoriumImport(doc({ body }), empty(), { places: () => [kopia] });
  eq((lost.missing ?? []).map((m) => m.ref), ['@@ze-skarbca:@zs/t/krzyz'], 'in the text: without the base it is listed too');
  eq(lost.drafts.find((d) => d.kind === 'text')?.data.body, body, 'in the text: it still stays written as it is');
}

/* == 4. The Library import lists, never drops silently ========================================================================= */
{
  const lib = { format: 'recreatio/library', version: 1, entries: [{ kind: 'quote', key: 'q1', data: { text: 'Słowo', work: '@nieznane-dzielo' } }] };
  const plan = X.planLibraryImport(lib, { ...empty(), places: () => [X.storePlace({ libraryId: 'lib', own: () => undefined, ownByKey: () => undefined }, 'this Library')], complete: true });
  ok(!('error' in plan), `library: plans (${'error' in plan ? plan.error : ''})`);
  eq((plan.missing ?? []).map((m) => m.ref), ['@nieznane-dzielo'], 'library: the link without a target is listed with its place');
}

/* == 5. The check on the server ================================================================================================= */
{
  const checked = await X.checkImport('scriptorium', doc({ about: ['@@ze-skarbca:@zs/t/krzyz'], body: 'O [[tym|@inny/tekst]].' }));
  const words = JSON.stringify(checked);
  ok(checked.ok === true, 'server: a link it cannot check does not make the document wrong');
  ok(words.includes('@@ze-skarbca:@zs/t/krzyz') && words.includes(X.t('libraryData.missing.checkUnchecked', { list: '' }).slice(0, 12)), 'server: the base not in this access is „not checked"');
  ok(!words.includes(X.t('libraryData.missing.check', { list: '' }).slice(0, 20)), 'server: nothing is called missing that it could not see');
  eq(X.missingCheckLines([{ where: 'a', ref: '@x' }, { where: 'b', ref: '@@h:@y', unchecked: true }]).length, 2, 'server: one line for the missing, one for the not checked');
}

/* == 6. Joint 2: addresses of people, areas and appointments in fields ========================================================== */
{
  eq(X.addressTarget('event:01A0F4C1-0000-7000-8000-000000000E01#2026-12-24'), { target: 'event:01a0f4c1-0000-7000-8000-000000000e01', kind: 'event', place: '2026-12-24' }, 'address: an appointment with its occurrence');
  eq(X.addressTarget('kazania/krzyz'), null, 'address: a lasting name is no address');
  const refs = X.refsOf({ data: { about: ['person:01a0f4c1-0000-7000-8000-0000000000a7', 'area:01a0f4c1-0000-7000-8000-0000000000dd'], note: 'event:01a0f4c1-0000-7000-8000-0000000000e1#2026-12-24' } }, () => undefined);
  eq(refs.map((r) => [r.target, r.locator, r.field]), [['person:01a0f4c1-0000-7000-8000-0000000000a7', '', 'about'], ['area:01a0f4c1-0000-7000-8000-0000000000dd', '', 'about'], ['event:01a0f4c1-0000-7000-8000-0000000000e1', '2026-12-24', 'note']],
    'refIndex: person:, area:, event: in fields are targets, with their place');
}

/* == 7. Joint 2: a name in another base stays written in a text; the index is read once per change, and ahead ================ */
{
  const K1 = '01a0f4c1-0000-7000-8000-0000000000c1';
  const T1 = '01a0f4c1-0000-7000-8000-0000000000f1';
  const T2 = '01a0f4c1-0000-7000-8000-0000000000f2';
  const T3 = '01a0f4c1-0000-7000-8000-0000000000f3';
  const store = (libraryId, entries) => { const s = { libraryId, revision: 1, all: () => entries, ownByKey: (k) => entries.find((e) => e.key === k.toLowerCase()) }; return s; };
  const base = store('base', [{ id: '01a0f4c1-0000-7000-8000-0000000000c0', kind: 'settings', data: { handle: 'ze-skarbca' } }, { id: K1, kind: 'entity', data: { _ref: 'zs/t/krzyz', _refs: ['zs/t/stary'] } }]);
  const texts = store('writing', [
    { id: T1, kind: 'text', key: 't1', data: { body: 'O [[krzyżu|@@ze-skarbca:@zs/t/krzyz]] i dalej.' } },
    { id: T2, kind: 'text', key: 't2', data: { about: ['@@ze-skarbca:@zs/t/stary'], body: 'Inny [[świat|@@obca:@zs/t/krzyz]].' } },
    { id: T3, kind: 'text', key: 't3', data: { body: 'Bez niczego.' } }
  ]);
  const index = X.referenceIndex([texts, base], (s) => s.libraryId !== 'base');
  eq(index.to(K1).map((h) => [h.from.id, h.ref.field]), [[T1, 'body'], [T2, 'about']], 'refIndex: [[słowo|@@handle:@name]] in a text and a whole @@ value find the entry in the open base (also by a name it carries)');
  eq(X.refsOf(texts.all()[1], () => undefined).length, 0, 'refsOf without a cross resolver: names in another base do not count (a base\'s own order never counts them)');
  const data = texts.all()[0].data;
  ok(X.refsOf({ data }, () => undefined, () => K1).length === 1 && X.refsOf({ data }, () => undefined, () => undefined).length === 0, 'refsOf: the text is read once, its names looked up every time');
  texts.revision = 2;
  const again = X.referenceIndex([texts, base], (s) => s.libraryId !== 'base');
  ok(again !== index && again.to(K1).length === 2, 'refIndex: a store changed — a new index, the same hits');
  texts.revision = 3;
  await X.warmReferenceIndex([texts, base], (s) => s.libraryId !== 'base');
  ok(X.referenceIndex([texts, base], (s) => s.libraryId !== 'base').to(K1).length === 2, 'warmReferenceIndex: built ahead, the next call takes it as it is');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-name-find-check: ${checks} passed`);
