/**
 * 2026-12-25 (Cogita package 2, B2) — THE NAMES OF ENTRIES SURVIVE EVERY IMPORT (`_ref`, `_refs`; COGITA.md §14 „Names survive").
 *
 * A lasting name („@zs/t/krzyz", a `ref` with „/") stays inside the sealed entry as `_ref`; a merged entry carries the names of the
 * ones merged into it as `_refs`. Texts and other bases name towers by them (`@@ze-skarbca:@zs/t/krzyz`, decision 13), so an
 * import that changes an entry must never take its names away — whichever way the file reaches it: by its lasting name, by its id
 * only (without a name), or by one of its carried names (`_refs`). Here every way an import writes Cogita entries runs against the
 * real `CogitaLibrary` on a store in memory (`MemoryStore`, the same one `preview_knowledge` uses), and after each the names of
 * every entry that is still there are compared with those before: `_ref` the same, `_refs` never fewer.
 *
 * <code>
 *    1  course import by lasting name, accepted in the review (entities, kinds, documents)
 *    2  … by id only (no name in the file)
 *    3  … under a carried name (`_refs`) — the row only fills what is empty
 *    4  the review's defaults (changes to what exists unticked: only bookkeeping is saved)
 *    5  whole world: an export re-imported; with "part"; with a removal that unlinks a reference field
 *    6  changes and removals by id (C30: "remove": true, "field": null)
 *    7  merging (`merge`): names carried, kept through a second merge and the next import
 *    8  bookkeeping keys a file brings itself ("_ref", "_refs" in a document or an entry): never replace the stored names
 *    9  schema import, form import
 *   10  a large whole world (more than one save part: 2 100 entries): the save inputs carry every name
 *   11  the work import with a "knowledge" section (Scriptorium + Cogita in one save)
 *   12  the store itself (per-document JSON editors, `saveDoc`/`saveEntity`/`saveKind` with marks): a stored name stays; and
 *       History → restore (`restoreVersion`): an old version without the names
 * </code>
 *
 * Before 2026-12-25 paths 8 (a document given by id with "_ref" in the file: its name was replaced) and 12 (`saveDoc` with
 * "_ref" in the data) lost names; the rest already held. Node only, no browser, no service.
 *
 *   node scripts/app-ref-names-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-ref-names-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { applyImport, exportCourse, exportForms, planFormImport, planImport } from '${app}cogita/json';
export { changesOf, decidedPlan, defaultDecisions, importSession } from '${app}cogita/importReview';
export { CogitaLibrary } from '${app}cogita/store';
export { restoreVersion } from '${app}cogita/restoreVersion';
export * as CI from '${app}scriptorium/work/combinedImport';
export { runScriptoriumImport } from '${app}scriptorium/work/workImport';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: join(workspace, 'entry.mjs'), logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const A = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- The names of a base, and what an import may do to them ----------------------------------------------------------- */

/** id → { ref, refs } of every own entry that has a name (entities, kinds, documents). */
const namesOf = (lib) => new Map(lib.store.all()
  .filter((e) => typeof e.data._ref === 'string' || Array.isArray(e.data._refs))
  .map((e) => [e.id, { ref: e.data._ref ?? null, refs: Array.isArray(e.data._refs) ? [...e.data._refs] : [] }]));
/** What lost a name between two moments: `_ref` changed or gone, a carried name gone (an entry that is gone counts only if `gone` does not name it). */
function lost(before, after, gone = new Set()) {
  const out = [];
  for (const [id, was] of before) {
    if (gone.has(id)) continue;
    const now = after.get(id);
    if (now === undefined) { out.push(`${was.ref ?? id}: all names gone`); continue; }
    if (was.ref !== null && now.ref !== was.ref) out.push(`${was.ref}: _ref became ${JSON.stringify(now.ref)}`);
    const carried = new Set(now.refs.map((x) => x.toLowerCase()));
    for (const r of was.refs) if (!carried.has(r.toLowerCase())) out.push(`${was.ref ?? id}: carried ${r} gone`);
  }
  return out;
}
/** Runs `step` and says which names it lost. */
async function keeps(name, lib, step, gone) {
  const before = namesOf(lib);
  await step();
  check(`names survive: ${name}`, lost(before, namesOf(lib), gone), []);
}
const acceptAll = (changes) => ({ accepted: new Set(changes.map((c) => c.id)), edited: new Map() });
/** The app's way: preview → review (everything taken over, or every change to what exists left out) → save. */
async function importAll(lib, doc, how = 'all') {
  const s = A.importSession(lib, doc);
  const plan = s.plan();
  if ('error' in plan) throw new Error(plan.error);
  const d = s.decide(how === 'all' ? acceptAll(s.changes()) : { accepted: new Set(s.changes().filter((c) => c.isNew).map((c) => c.id)), edited: new Map() });
  if ('error' in d) throw new Error(d.error);
  if (d.blocked.length > 0) throw new Error(d.blocked.join(' | '));
  return A.applyImport(lib, d.plan, () => undefined);
}

/* -- The base before every path: a kind, towers, a merged entry, an entry with only carried names, documents ---------- */

const WIEZA = {
  ref: '@nm/wieza', name: 'Wieża', label: '{nazwa}',
  fields: [
    { key: 'nazwa', label: 'Nazwa', type: 'line' },
    { key: 'opis', label: 'Opis', type: 'text' },
    { key: 'wymaga', label: 'Najpierw', type: 'ref', multi: true, to: ['@nm/wieza'], prerequisite: 'up' }
  ]
};
const tower = (key, more = {}) => ({ ref: `@nm/t/${key}`, kinds: ['@nm/wieza'], data: { nazwa: `Wieża ${key}`, ...more } });
const START = () => ({
  format: 'recreatio.cogita.course', version: 1, name: 'Nazwy',
  kinds: [WIEZA],
  entities: [tower('a'), tower('b', { wymaga: ['@nm/t/a'] }), tower('c'), tower('d', { opis: 'Opis D' }), tower('e', { wymaga: ['@nm/t/b'] }), { ref: '@krotka', kinds: ['@nm/wieza'], data: { nazwa: 'Bez bleibendego imienia' } }, tower('f', { opis: 'Opis F' })],
  views: [{ ref: '@nm/widok', name: 'Mapa', mode: 'list', steps: [{ type: 'source.kind', config: { kind: '@nm/wieza' } }] }],
  revisions: [{ ref: '@nm/powtorka', name: 'Codzienna', graph: { nodes: [], edges: [] } }],
  collections: [{ ref: '@nm/zbior', name: 'Zbiór', list: ['@nm/t/a', '@nm/t/b'] }],
  templates: [{ ref: '@nm/szablon', name: 'Nazwa wieży', kinds: ['@nm/wieza'], graph: { nodes: [], edges: [] } }]
});
const idOf = (lib, name) => lib.byImportRef(name, 'entity')?.id ?? lib.byImportRef(name)?.id;
let bases = 0;
/** A fresh base: the start document imported, then d merged into c (c carries nm/t/d), f merged into the short one (only a carried name). */
async function freshBase() {
  bases += 1;
  const made = await A.memoryBase(START(), { libraryId: `nazwy-${bases}`, areaId: 'nazwy-obszar' });
  if ('error' in made) throw new Error(made.error);
  const lib = made.writer;
  const short = lib.entities().find((e) => e.data.nazwa === 'Bez bleibendego imienia').id;
  await lib.merge(idOf(lib, 'nm/t/c'), idOf(lib, 'nm/t/d'));
  await lib.merge(short, idOf(lib, 'nm/t/f'));
  return { lib, short };
}
const course = (more) => ({ format: 'recreatio.cogita.course', version: 1, name: 'Nazwy', ...more });

{
  const { lib, short } = await freshBase();
  const c = lib.entry(idOf(lib, 'nm/t/c'));
  check('setup: a merged entry keeps its own name and carries the other', [c.data._ref, c.data._refs, c.data.opis], ['nm/t/c', ['nm/t/d'], 'Opis D']);
  check('setup: an entry without a lasting name of its own carries the merged one', [lib.entry(short).data._ref, lib.entry(short).data._refs], [undefined, ['nm/t/f']]);
  check('setup: kinds and documents have their lasting names', ['nm/wieza', 'nm/widok', 'nm/powtorka', 'nm/zbior', 'nm/szablon'].map((n) => typeof idOf(lib, n)), ['string', 'string', 'string', 'string', 'string']);
}

/* == 1. Course import by lasting name ================================================================================ */
{
  const { lib } = await freshBase();
  await keeps('course import by lasting name (entities, kind, view, revision, collection, template), all accepted', lib, () => importAll(lib, course({
    kinds: [{ ...WIEZA, name: 'Wieża nauki', fields: [...WIEZA.fields, { key: 'nr', label: 'Numer', type: 'number' }] }],
    entities: [tower('a', { opis: 'Nowy opis A' }), tower('c', { opis: 'Nowy opis C' })],
    views: [{ ref: '@nm/widok', name: 'Mapa wież', mode: 'list', steps: [{ type: 'source.kind', config: { kind: '@nm/wieza' } }] }],
    revisions: [{ ref: '@nm/powtorka', name: 'Codzienna, nowa', graph: { nodes: [], edges: [] } }],
    collections: [{ ref: '@nm/zbior', name: 'Zbiór', list: ['@nm/t/a', '@nm/t/c'] }],
    templates: [{ ref: '@nm/szablon', name: 'Nazwa wieży (nowa)', kinds: ['@nm/wieza'], graph: { nodes: [], edges: [] } }]
  })));
  check('… and the changes are there', [lib.entity(idOf(lib, 'nm/t/c')).data.opis, lib.kind(idOf(lib, 'nm/wieza')).name, lib.docs('view').find((d) => d.data._ref === 'nm/widok').data.name], ['Nowy opis C', 'Wieża nauki', 'Mapa wież']);
}

/* == 2. … by id only ================================================================================================= */
{
  const { lib, short } = await freshBase();
  const id = (n) => idOf(lib, n);
  await keeps('course import by id only (no name in the file)', lib, () => importAll(lib, course({
    kinds: [{ ...WIEZA, ref: `@${id('nm/wieza')}` }],
    entities: [
      { ref: id('nm/t/a'), data: { opis: 'Przez kennung A' } },
      { id: id('nm/t/c'), data: { opis: 'Przez kennung C' } },
      { ref: short, data: { opis: 'Przez kennung krótkiej' } }
    ],
    views: [{ ref: id('nm/widok'), name: 'Mapa przez kennung', mode: 'list', steps: [{ type: 'source.kind', config: { kind: id('nm/wieza') } }] }],
    revisions: [{ id: id('nm/powtorka'), name: 'Powtórka przez kennung', graph: { nodes: [], edges: [] } }]
  })));
  check('… the same entries changed (no new ones)', [lib.entity(id('nm/t/c')).data.opis, lib.entity(short).data.opis, lib.entities().length], ['Przez kennung C', 'Przez kennung krótkiej', 5]);
}

/* == 3. … under a carried name ======================================================================================== */
{
  const { lib, short } = await freshBase();
  const c = idOf(lib, 'nm/t/c');
  await keeps('course import under a carried name (`_refs`): only empty fields are filled', lib, () => importAll(lib, course({
    entities: [tower('d', { opis: 'Inny opis', nr: 4 }), tower('f', { nazwa: 'Nie ta nazwa', opis: 'Opis z F' })]
  })));
  check('… the merged entries were changed, none created', [lib.entities().length, lib.entity(c).data.opis, lib.entity(short).data.nazwa], [5, 'Opis D', 'Bez bleibendego imienia']);
  check('… the carried names still lead to them', [idOf(lib, 'nm/t/d'), idOf(lib, 'nm/t/f')], [c, short]);
}

/* == 4. Every change left out =========================================================================================== */
{
  const { lib } = await freshBase();
  await keeps('every change to what exists left out (only bookkeeping saved)', lib, () => importAll(lib, course({
    part: 'czesc-1', entities: [tower('a', { nazwa: 'Nie przyjęte' }), tower('c', { opis: 'Nie przyjęte' }), tower('d', { opis: 'Nie przyjęte' }), { ref: idOf(lib, 'nm/t/b'), data: { nazwa: 'Też nie' } }]
  }), 'left out'));
  check('… nothing of the content changed, the part came', [lib.entity(idOf(lib, 'nm/t/a')).data.nazwa, lib.entity(idOf(lib, 'nm/t/c')).data.opis, lib.entry(idOf(lib, 'nm/t/a')).data._part], ['Wieża a', 'Opis D', 'czesc-1']);
}

/* == 5. Whole world ==================================================================================================== */
{
  const { lib } = await freshBase();
  await keeps('whole world: an export re-imported deletes nothing and keeps every name', lib, () => importAll(lib, { ...A.exportCourse(lib, 'Nazwy'), wholeWorld: true }));
  await keeps('whole world with a part: every item stamped, names kept', lib, () => importAll(lib, { ...A.exportCourse(lib, 'Nazwy'), wholeWorld: true, part: 'calosc' }));
  check('… the part is stamped', lib.entry(idOf(lib, 'nm/t/c')).data._part, 'calosc');
  /* B goes (the file lacks it): E points at B — its reference field loses it in the same save; E keeps its name. */
  const doc = A.exportCourse(lib, 'Nazwy');
  const b = idOf(lib, 'nm/t/b');
  const coll = doc.collections.map((x) => ({ ...x, list: x.list.filter((r) => r !== '@nm/t/b') }));
  await keeps('whole world removing an entry that another one points at (the reference is taken out)', lib, () => importAll(lib, { ...doc, wholeWorld: true, part: 'calosc', entities: doc.entities.filter((e) => e.ref !== '@nm/t/b').map((e) => (e.ref === '@nm/t/e' ? { ...e, data: { ...e.data, wymaga: undefined } } : e)), collections: coll }), new Set([b]));
  check('… B is gone, E stays', [lib.entity(b), lib.entity(idOf(lib, 'nm/t/e')) !== undefined], [undefined, true]);
}

/* == 6. Changes and removals by id (C30) ============================================================================== */
{
  const { lib } = await freshBase();
  const b = idOf(lib, 'nm/t/b');
  await keeps('changes by id with "field": null, and "remove": true by lasting name', lib, () => importAll(lib, course({
    entities: [{ ref: idOf(lib, 'nm/t/c'), data: { opis: null } }, { ref: '@nm/t/b', remove: true }],
    collections: [{ ref: '@nm/zbior', name: 'Zbiór', list: ['@nm/t/a'] }]
  })), new Set([b]));
  check('… the field went, B went', [lib.entity(idOf(lib, 'nm/t/c')).data.opis, lib.entity(b)], [undefined, undefined]);
}

/* == 7. Merging ========================================================================================================= */
{
  const { lib } = await freshBase();
  const a = idOf(lib, 'nm/t/a');
  const c = idOf(lib, 'nm/t/c');
  await keeps('merge: c (carrying d) merged into a', lib, () => lib.merge(a, c), new Set([c]));
  check('… a carries both', lib.entry(a).data._refs, ['nm/t/c', 'nm/t/d']);
  await keeps('merge, then the start document again: the carried names find a, nothing new', lib, () => importAll(lib, START()));
  check('… no entry with a lasting name came back (only the short-named one is new again, as its warning says)', [lib.entities().length, idOf(lib, 'nm/t/c'), idOf(lib, 'nm/t/d')], [5, a, a]);
}

/* == 8. Bookkeeping keys a file brings itself ========================================================================== */
{
  const { lib } = await freshBase();
  const view = idOf(lib, 'nm/widok');
  const a = idOf(lib, 'nm/t/a');
  await keeps('documents given by id with "_ref"/"_refs" in the file (view, revision, collection, template)', lib, () => importAll(lib, course({
    views: [{ ref: view, name: 'Mapa', mode: 'list', _ref: 'obca/nazwa', _refs: ['obca/druga'], steps: [{ type: 'source.kind', config: { kind: idOf(lib, 'nm/wieza') } }] }],
    revisions: [{ ref: idOf(lib, 'nm/powtorka'), _ref: 'obca/powtorka', name: 'Codzienna 2', graph: { nodes: [], edges: [] } }],
    collections: [{ id: idOf(lib, 'nm/zbior'), _ref: 'obcy/zbior', _refs: ['obcy/inny'], name: 'Zbiór 2', list: [a] }],
    templates: [{ ref: idOf(lib, 'nm/szablon'), _ref: 'obcy/szablon', name: 'Nazwa wieży 2', kinds: ['@nm/wieza'], graph: { nodes: [], edges: [] } }]
  })));
  check('… the foreign names find nothing', ['obca/nazwa', 'obca/powtorka', 'obcy/zbior', 'obcy/inny', 'obcy/szablon'].map((n) => lib.byImportRef(n) === undefined), [true, true, true, true, true]);
  await keeps('… and by their lasting name, with another "_ref" in the file', lib, () => importAll(lib, course({
    revisions: [{ ref: '@nm/powtorka', _ref: 'obca/powtorka', name: 'Codzienna 3', graph: { nodes: [], edges: [] } }]
  })));
  await keeps('an entry given by id with "_ref"/"_refs" in its data', lib, () => importAll(lib, course({ entities: [{ ref: a, data: { opis: 'x', _ref: 'obca/wieza', _refs: [] } }] })));
  const fresh = await A.memoryBase(course({ kinds: [WIEZA], views: [{ ref: '@nm/nowy-widok', _ref: 'Obca/Nazwa', name: 'Nowy', mode: 'list', steps: [] }] }), { libraryId: 'nazwy-nowy', areaId: 'nazwy-obszar' });
  check('… a new document gets the name of its "ref" (lower case), not the one the file wrote as "_ref"', fresh.writer.docs('view').map((d) => d.data._ref), ['nm/nowy-widok']);
}

/* == 9. Schema import, form import ====================================================================================== */
{
  const { lib } = await freshBase();
  await keeps('schema import (the kind by its lasting name, renamed; a view by name)', lib, () => importAll(lib, { format: 'recreatio.cogita.schema', version: 1, name: 'Schemat', kinds: [{ ...WIEZA, name: 'Wieża (schemat)' }] }));
  await keeps('… and the kind by its name only (no ref)', lib, () => importAll(lib, { format: 'recreatio.cogita.schema', version: 1, name: 'Schemat', kinds: [{ name: 'Wieża (schemat)', label: '{nazwa}', fields: WIEZA.fields.map((f) => (f.to === undefined ? f : { ...f, to: ['Wieża (schemat)'] })) }] }));
  const form = { ref: '@nm/formularz', name: 'Dodaj wieżę', graph: { nodes: [], edges: [] } };
  const first = A.planFormImport(lib, { format: 'recreatio.cogita.schema', version: 1, name: 'Formularz', kinds: [WIEZA], forms: [form] });
  await A.applyImport(lib, first, () => undefined);
  const formId = idOf(lib, 'nm/formularz');
  await keeps('form import: the form again by its lasting name, then by id', lib, async () => {
    await A.applyImport(lib, A.planFormImport(lib, { format: 'recreatio.cogita.schema', version: 1, name: 'Formularz', forms: [{ ...form, name: 'Dodaj wieżę (2)' }] }), () => undefined);
    await A.applyImport(lib, A.planFormImport(lib, { format: 'recreatio.cogita.schema', version: 1, name: 'Formularz', forms: [{ ...form, ref: formId, name: 'Dodaj wieżę (3)', _ref: 'obcy/formularz' }] }), () => undefined);
  });
  check('… one form, changed', [lib.docs('addform').length, lib.docs('addform')[0].data.name], [1, 'Dodaj wieżę (3)']);
}

/* == 10. A large whole world (more than one save part) =================================================================== */
{
  const BIG = 2100;
  const doc = course({ kinds: [WIEZA], entities: Array.from({ length: BIG }, (_, i) => tower(`w${i}`, i % 3 === 0 ? { opis: `Opis ${i}` } : {})) });
  const made = await A.memoryBase(doc, { libraryId: 'nazwy-duza', areaId: 'nazwy-obszar' });
  const lib = made.writer;
  /* Twenty merges: the kept ones carry names. */
  for (let i = 0; i < 20; i += 1) await lib.merge(idOf(lib, `nm/t/w${i}`), idOf(lib, `nm/t/w${BIG - 1 - i}`));
  const inputs = [];
  const saveAll = lib.store.saveAll.bind(lib.store);
  lib.store.saveAll = async (list, ...rest) => { inputs.push(...list); return saveAll(list, ...rest); };
  const again = A.exportCourse(lib, 'Nazwy');
  const changed = { ...again, wholeWorld: true, entities: again.entities.map((e, i) => ({ ...e, data: { ...e.data, opis: `Zmieniony ${i}` } })) };
  await keeps(`a whole world of ${BIG - 20} entries, each one changed (more than 2 000 items: several save parts in the app)`, lib, () => importAll(lib, changed));
  const sent = inputs.filter((x) => x.kind === 'entity');
  const named = sent.filter((x) => typeof x.data._ref === 'string');
  const carrying = sent.filter((x) => Array.isArray(x.data._refs));
  check('… every entity the save sends carries its lasting name; the merged ones carry theirs', [sent.length > 2000, named.length === sent.length, carrying.length], [true, true, 20]);
}

/* == 11. The work import with a "knowledge" section ===================================================================== */
{
  const schema = JSON.parse(await readFile('../templates/cogita/dzielo.json', 'utf8'));
  const kstore = new A.MemoryStore('kb-nazwy', 'obszar');
  const klib = new A.CogitaLibrary(kstore, true);
  await A.applyImport(klib, A.planImport(klib, schema), () => undefined);
  await klib.saveSettings({ handle: 'nazwy-wiedza', purpose: 'work' });
  const term = (key, data) => ({ ref: `@ks/${key}`, kind: 'Termin', data: { termin: key, ...data } });
  await importAll(klib, course({ entities: [term('anamneza', { definicja: 'Pamięć.' }), term('pascha'), term('pamiec', { definicja: 'Stara.' })] }));
  await klib.merge(idOf(klib, 'ks/anamneza'), idOf(klib, 'ks/pamiec'));
  const sstore = new A.MemoryStore('scr-nazwy', 'obszar');
  const project = await sstore.save({ kind: 'project', key: 'ksiega', data: { title: 'Księga', projectType: 'book', lang: 'pl', knowledge: [{ base: 'kb-nazwy' }], passageKinds: [{ key: 'wlasne', name: 'Własne', source: 'none' }], defaultKind: 'wlasne' } });
  const work = (section) => ({
    format: 'recreatio/scriptorium', version: 1, knowledge: section,
    entries: [{ kind: 'node', key: 'r1', data: { project: project.id, title: 'Rozdział 1', order: 1, purpose: 'Czytelnik rozumie anamnezę.', marks: [{ entry: '@ks/anamneza', role: 'intro' }] } }]
  });
  const ctx = { bases: () => [A.CI.candidateOf(klib, 'Wiedza nazw')] };
  await keeps('work import with a knowledge section: by lasting name, by id, under a carried name', klib, async () => {
    const plan = A.CI.planCombinedImport(work({ entities: [term('anamneza', { uzycie: 'W liturgii.' }), { ref: idOf(klib, 'ks/pascha'), data: { definicja: 'Przejście.' } }, term('pamiec', { definicja: 'Nie ta.' })] }), sstore, ctx);
    if ('error' in plan) throw new Error(plan.error);
    await A.runScriptoriumImport(sstore, plan, () => undefined);
  });
  check('… the section changed the entries in place', [klib.entity(idOf(klib, 'ks/anamneza')).data.uzycie, klib.entity(idOf(klib, 'ks/pascha')).data.definicja, klib.entities().length], ['W liturgii.', 'Przejście.', 2]);
}

/* == 12. The store itself =================================================================================================== */
{
  const { lib } = await freshBase();
  const view = lib.docs('view')[0];
  const c = idOf(lib, 'nm/t/c');
  const kind = idOf(lib, 'nm/wieza');
  await keeps('saveDoc with "_ref" in the data (a per-document JSON editor)', lib, () => lib.saveDoc('view', { ...view.data, name: 'Z edytora', _ref: 'z/edytora' }, view.id));
  await keeps('saveEntity with marks that name it otherwise, and with "_refs": []', lib, () => lib.saveEntity({ id: c, kinds: lib.entity(c).kinds, data: { ...lib.entity(c).data, opis: 'z edytora' }, marks: { _ref: 'z/edytora', _refs: [] } }));
  await keeps('saveKind with a mark that names it otherwise', lib, () => lib.saveKind(lib.kind(kind), { _ref: 'z/edytora' }));
  await keeps('saveEntity without marks (the entry editor)', lib, () => lib.saveEntity({ id: c, kinds: lib.entity(c).kinds, data: { nazwa: 'Wieża c', opis: 'z edytora 2' } }));
  check('… but a name it did not have yet can come (an entry without a lasting name of its own)', await (async () => {
    const e = lib.entities().find((x) => x.data.nazwa === 'Bez bleibendego imienia');
    await lib.saveEntity({ id: e.id, kinds: e.kinds, data: e.data, marks: { _ref: 'nm/t/krotka' } });
    return [lib.entry(e.id).data._ref, lib.entry(e.id).data._refs];
  })(), ['nm/t/krotka', ['nm/t/f']]);
  /* History → restore (`EntityEditor.tsx`): an old version from before the merge and the name, saved as the new one */
  const now = lib.entry(c);
  const older = Object.fromEntries(Object.entries(now.data).filter(([key]) => key !== '_ref' && key !== '_refs'));
  await keeps('History → restore of a version from before its names (`restoreVersion`)', lib, () => A.restoreVersion(lib, c, { kind: now.kind, data: { ...older, opis: 'stara wersja' } }));
  check('… the old version is back', lib.entry(c).data.opis, 'stara wersja');
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} checks pass${failed === 0 ? '.' : `, ${failed} FAIL.`}`);
process.exit(failed === 0 ? 0 : 1);
