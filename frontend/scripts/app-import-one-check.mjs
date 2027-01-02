/**
 * 2026-12-29 — THE ONE IMPORT PAGE (`importPage/`, ORBIS-ORDER.md section 7), without the screen: every format the app knows is
 * recognised and sent to the right place, a wrong one is refused with place, reason and what to do, and an Orbis import goes from the
 * pasted text to the taking back, with stale and offline, on a service that is only a map in the memory. The screens are rendered by
 * app-orbis-author-check.mjs.
 *
 *   node scripts/app-import-one-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { answer, stubs } from './harness/orbisMemory.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-import-one-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
globalThis.BroadcastChannel = undefined;
globalThis.fetch = async () => new Response('{"deleted":0}', { status: 200, headers: { 'Content-Type': 'application/json' } });

const written = {};
for (const [name, text] of Object.entries(stubs)) {
  written[name] = join(workspace, `${name.replace('/', '-')}.js`);
  await writeFile(written[name], text);
}
const entry = join(workspace, 'entry.ts');
await writeFile(entry, [
  ...['importPage/formats', 'importPage/places', 'importPage/documents', 'importPage/orbisFlow', 'importPage/held', 'importPage/saveProgress', 'orbis/store/layer', 'orbis/import/example', 'orbis/ui/author/authorModel', 'orbis/world/stack', 'orbis/store/town', 'orbis/store/openStack', 'orbis/ui/town/kept', 'orbis/ui/town/settle', 'orbis/ui/town/cities', 'orbis/ui/town/planner', 'orbis/ui/map/model'].map((m) => `export * from '${app}${m}';`),
  `export { CHECK_FORMATS } from '${app}importCheck/registry';`
].join('\n'));
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), loader: { '.css': 'empty' }, jsx: 'automatic', logLevel: 'error',
  nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: 'http://orbis.test' }) },
  plugins: [{ name: 'memory', setup: answer(written, app) }]
});
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 1500)}\n  want ${JSON.stringify(want)?.slice(0, 1500)}`);
};

try {
/* == 1. Every format the app knows ======================================================================================= */
const registry = M.CHECK_FORMATS.map((f) => (typeof f === 'string' ? f : f.id ?? f.format));
check('the registry is read', registry.length > 20);
check('every checker of the app has a place', registry.filter((id) => M.PLACES[id] === undefined), []);
check('every place has its words', await (async () => {
  const missing = [];
  for (const lang of ['en', 'de', 'pl']) {
    const words = JSON.parse(await readFile(new URL(`../src/locales/${lang}/importPage.json`, import.meta.url), 'utf8'));
    for (const [id, place] of Object.entries(M.PLACES)) {
      if (words.kind[id] === undefined) missing.push(`${lang} kind ${id}`);
      if ((place.way === 'go' || place.way === 'pick') && words.where[id] === undefined) missing.push(`${lang} where ${id}`);
    }
  }
  return missing;
})(), []);

const samples = {
  'orbis-world': { format: 'recreatio/orbis-world' }, 'orbis-region': { format: 'recreatio/orbis-region' }, 'orbis-tower': { format: 'recreatio/orbis-tower' }, 'orbis-filter': { format: 'recreatio/orbis-filter' }, 'orbis-story': { format: 'recreatio/orbis-story' },
  'knowledge-base': { format: 'recreatio.cogita.course' }, 'learn-progress': { format: 'recreatio/learn-progress' }, page: { format: 'recreatio/page' }, area: { format: 'recreatio/area' },
  community: { format: 'recreatio/community' }, addresses: { format: 'recreatio/addresses' }, library: { format: 'recreatio/library' }, 'source-text': { format: 'recreatio/source-text' },
  quotes: { format: 'recreatio/quotes' }, rights: { format: 'recreatio/rights' }, liturgy: { format: 'recreatio/liturgy' }, scriptorium: { format: 'recreatio/scriptorium' }, 'work-template': { format: 'recreatio/work-template' },
  calendar: { format: 'recreatio/calendar' }, 'calendar-scheme': { format: 'recreatio/scheme' }, 'calendar-plan': { format: 'recreatio/plan' }, tasks: { format: 'recreatio/tasks' },
  masses: { format: 'recreatio/masses' }, bookings: { format: 'recreatio/bookings' }, registry: { format: 'recreatio/registry' }, 'form-entries': { format: 'recreatio/entries' },
  contacts: { format: 'recreatio/contacts' }, roles: { format: 'recreatio/roles' }, chat: { format: 'recreatio/chat' }, lamps: { format: 'recreatio/lamps' }, persons: { format: 'recreatio/persons' },
  'workspace-view': { format: 'recreatio/workspace-view' }, 'collection-set': { format: 'recreatio/collection-set' }, cantorium: { format: 'recreatio.cantorium.session' }
};
check('each is recognised', Object.entries(samples).filter(([id, doc]) => M.detect(doc).id !== id).map(([id, doc]) => `${id} → ${M.detect(doc).id}`), []);
check('a work with its text', M.detect({ format: 'recreatio/source-text', work: { title: 'x' } }).id, 'work-with-text');
check('Orbis is taken in here', ['orbis-world', 'orbis-region', 'orbis-tower', 'orbis-filter', 'orbis-story'].map((id) => M.PLACES[id].way), ['orbis', 'orbis', 'orbis', 'orbis', 'orbis']);
check('persons, the home view and areas are imported on the page', ['persons', 'workspace-view', 'area'].map((id) => M.PLACES[id].way), ['here', 'here', 'here']);
check('where the others go', ['knowledge-base', 'library', 'liturgy', 'scriptorium'].map((id) => M.PLACES[id].inside('X')), [
  '#/workspace/cogita/lexicon/X/json', '#/workspace/cogita/bibliotheca/X/json', '#/workspace/cogita/bibliotheca/X/import', '#/workspace/cogita/scriptorium/X/json']);

/* == 2. Refusal ============================================================================================================ */
const faults = (text, name = '') => M.readDocuments([{ name, text }]).map((d) => d.fault);
check('nothing, no JSON, no object, no format, an unknown format, a ZIP',
  [faults('  '), faults('hello {'), faults('[1]'), faults('{"a":1}'), faults('{"format":"recreatio/nothing"}'), faults('', 'a.zip')], [['empty'], ['notJson'], ['notObject'], ['noFormat'], ['unknownFormat'], ['zip']]);
const doc = (id) => JSON.stringify(samples[id]);
const steps = (put) => M.stepsOf(M.readDocuments(put));
check('several documents of one world are one import', steps([{ name: '', text: `[${doc('orbis-world')},${doc('orbis-tower')}]` }]).map((s) => [s.kind, s.texts.length]), [['orbis', 2]]);
/* The nine sample files at once: the Lexicon first, then the world, then the layer on it. */
const sample = new URL('../../templates/orbis/sample/', import.meta.url);
const nine = await Promise.all((await readdir(sample)).sort().reverse().map(async (name) => ({ name, text: await readFile(new URL(name, sample), 'utf8') })));
const order = steps(nine);
check('the nine sample files: in which order', order.map((s) => (s.kind === 'doc' ? s.doc.id : [s.said.handle, s.said.base, s.texts.length])), ['knowledge-base', ['daylight', null, 5], ['studio', 'daylight', 5]]);
check('a panel takes a held document only when it names the format', [M.describes('format "recreatio/tasks"', 'recreatio/tasks'), M.describes('recreatio/tasks-extra', 'recreatio/tasks')], [true, false]);

/* == 3. An Orbis import, from the pasted text to taking it back ============================================================ */
const texts = [M.exampleWorld(), M.exampleRegion(), M.exampleTower()].map((d) => JSON.stringify(d));
const said = M.saidBy(texts);
check('what the documents say', [said.handle, said.world !== null], ['motion', true]);
check('no world yet: a new one is suggested', M.suggestWorld(said, [], null, null), M.NEW);
const draft = await M.planForNew(texts, said);
check('the preview before the world exists: new things, no error', [draft.errors.length, M.summaryOf(draft.changes).map((s) => s.act).includes('new'), draft.change !== null], [0, true, true]);
check('nothing written by looking', globalThis.__mem.libs.size, 0);

const id = await M.createLayer({}, 'area', { handle: 'motion', title: 'Motion', language: 'en', audience: '', viewpoint: '' });
const reopen = async () => { const got = await M.openWorld({}, id); return 'fault' in got ? null : got.stack; };
const planAgain = (stack) => M.planInto(texts, stack, async () => []);
const first = await reopen();
const plan = await planAgain(first);
const saved = await M.saveChange(first, plan.change, { reopen, plan: planAgain });
{ /* What one reads while it saves. */
  let now = 0;
  const shown = [];
  const say = M.untilSaved((at) => shown.push(at), () => now);
  for (let i = 0; i <= 1000; i += 1) { say({ step: 'files', done: i, total: 1000 }); now += 50; }
  say({ step: 'index' });
  check('progress: first and last are always shown, between them at most four a second', [shown[0].done, shown.at(-2).done, shown.at(-1).step, shown.length < 210], [0, 1000, 'index', true]);
  check('progress: no time before there is enough to go by; then the right one', [shown.find((x) => x.left !== undefined).done >= 100, Math.round(shown.find((x) => x.done >= 500).left)], [true, 25]);
  check('progress: how one says it', [M.howLong(12), M.howLong(61), M.howLong(400)], [{ unit: 'soon', count: 1 }, { unit: 'minutes', count: 1 }, { unit: 'minutes', count: 7 }]);
}
check('saved', [saved.kind, saved.kind === 'saved' && saved.layer.faults.length], ['saved', 0]);
check('the same again: nothing', (await planAgain(await reopen())).empty);
check('"try again": the chosen world and "a new one" stay; one that is gone does not', [M.keepWorld(M.NEW, []), M.keepWorld(id, [{ id }]), M.keepWorld(id, []), M.keepWorld('', [{ id }]), M.keepWorld(null, [])], [M.NEW, id, null, null, null]);
check('the world is suggested by its collection', M.suggestWorld(said, [{ id, handle: 'motion', title: 'Motion', writes: true }], null, null), id);

const world = M.mergeWorld([{ id, world: saved.layer.world.data, regions: [...saved.layer.regions.values()].map((r) => r.data), chunks: [...saved.layer.chunks.values()].map((c) => c.data), skeleton: Object.fromEntries(saved.layer.skeleton) }]);
check('search finds a tower without its accents and by two words', [M.search(world, 'inert', 'en').found.map((f) => f.kind), M.search(world, 'steady motion', 'en').all], [['tower'], 1]);

/* Somebody else saves between the preview and the button. */
const older = await reopen();
const tower = JSON.stringify({ format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', tower: { name: 'inertia', title: 'Inertia anew' } });
const planned = await M.planInto([tower], older);
const other = await M.saveChange(older, (await M.planInto([JSON.stringify({ format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', tower: { name: 'friction', title: 'Friction anew' } })], older)).change, { reopen, plan: planAgain });
check('somebody else saved', other.kind, 'saved');
const stale = await M.saveChange(older, planned.change, { reopen, plan: (s) => M.planInto([tower], s) });
check('stale: nothing written, planned anew', [stale.kind, stale.kind === 'again' && stale.plan.changes.length > 0, (await M.planInto([tower], await reopen())).empty], ['again', true, false]);

globalThis.__mem.down = true;
const offline = await M.saveChange(stale.stack, stale.plan.change, { reopen, plan: (s) => M.planInto([tower], s) });
globalThis.__mem.down = false;
check('offline: refused and said as untouched', [offline.kind, offline.kind === 'failed' && offline.untouched, offline.kind === 'failed' && offline.message !== ''], ['failed', true, true]);
globalThis.__mem.lost = 'call';
const unsure = await M.saveChange(stale.stack, stale.plan.change, { reopen, plan: (s) => M.planInto([tower], s) });
check('the last call is lost: nobody claims that nothing was written', [unsure.kind, unsure.kind === 'failed' && unsure.untouched], ['failed', false]);
check('offline: the world is as before', (await M.planInto([tower], await reopen())).empty, false);

{ /* Where the places of the houses are kept, an import gives the new ones theirs, and nobody moves; taking it back neither. */
  const keep = async (stack) => { const index = M.mapIndex(M.mergeWorld(M.layersOf(stack))), town = M.townWorldOf(index, M.levelOf(index.world)); return new M.TownStore(stack).keep({ ...M.pack(M.keptFrom(town, await M.planAll(town, null, 0), 0, M.kindIn(index))), grown: false }); };
  const places = async (stack) => { const s = new M.TownStore(stack), k = M.unpack(s.head, await s.read(s.head)); return Object.fromEntries([...k.cities.values()].flatMap((c) => [...c.plan.at].map(([t, i]) => [t, [c.plan.plots[i].x, c.plan.plots[i].y, c.plan.plots[i].kind].join()]))); };
  const one = await reopen(); check('places: kept', await keep(one), null); const before = await places(await reopen());
  const sampleTower = M.exampleTower(); const three = ['a', 'b', 'c'].map((k) => JSON.stringify({ format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', region: sampleTower.region, tower: { ...M.exampleTower().tower, name: `new-${k}`, title: `New ${k}` } }));
  const now = await reopen(), plan3 = await M.planInto(three, now); if (plan3.change === null) throw new Error(JSON.stringify(plan3.errors)); const got = await M.saveChange(now, plan3.change, { reopen, plan: (s) => M.planInto(three, s) }), after = await places(await reopen());
  check('places: an import gives three new houses a place, no other moves', [plan3.errors, got.kind, Object.keys(after).length - Object.keys(before).length, Object.keys(before).every((k) => after[k] === before[k])], [[], 'saved', 3, true]);
  check('places: what the import gives back can be worked with at once', (await M.undo(got.layer)).ok, true);
  const last = await places(await reopen()); check('places: taken back, the houses stand where they stood', Object.keys(before).every((k) => last[k] === before[k]), true);
}
const back = await M.undo((await reopen()).top);
check('taken back', back.ok);
check('taken back: the other change is gone again', [(await M.planInto([JSON.stringify({ format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', tower: { name: 'friction', title: 'Friction anew' } })], await reopen())).empty], [false]);
} catch (e) {
  failed += 1;
  console.error(`FAIL threw: ${e?.stack ?? e}`);
}
await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
