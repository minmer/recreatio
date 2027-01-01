/**
 * 2027-01-01 — AN IMPORT NEVER CHANGES THE NAME OF SOMETHING THAT EXISTS (`core/keepsName.ts`): an Orbis world keeps its title, whatever
 * the documents say; only a new one takes the (edited) suggestion; the owner renames by hand and nothing breaks; a page, a unit of a
 * community and an opened form keep their names while things inside are still renamed. With the real modules against a made-up service in
 * the memory. Everything here is invented.
 *
 *   node scripts/app-import-names-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export * as flow from '${app}importPage/orbisFlow';
export { renameNow } from '${app}orbis/store/rename';
export * as example from '${app}orbis/import/example';
export { wordsOf, renamedWords } from '${app}orbis/ui/wordsOf';
export { findingWords } from '${app}orbis/import/findings';
export { keepsNameLines, keepName } from '${app}core/keepsName';
export { planImport } from '${app}pages/pageJson';
export { planLines, keptUnitNames, renamedByHand } from '${app}communities/communityCompile';
export { readCommunity } from '${app}communities/communityJson';
export { t } from '${app}core/i18n';
`;
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', documentElement: { dataset: {}, style: {}, lang: 'en' } });
const kit = await import('./orbis-session-kit.mjs');
const { check, HOME, score, seeded, service, signedIn, tidy } = kit;

const head = (kind, collection) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', ...(collection === undefined ? {} : { collection }) });

/* The service of the kit does not rename a collection; this one does. */
const plain = globalThis.fetch;
let listsDown = false;
globalThis.fetch = async (input, init = {}) => {
  const id = /^\/workspace\/library\/([^/]+)$/.exec(new URL(String(input)).pathname)?.[1];
  if (id === undefined || init.method !== 'POST') return plain(input, init);
  if (listsDown) return new Response('{"error":"broken"}', { status: 500, headers: { 'Content-Type': 'application/json' } });
  Object.assign(service.libraries.get(id), { nameSealed: JSON.parse(init.body).nameSealed });
  return new Response('{"saved":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};

try {
  const A = await signedIn('pc'), { M } = A, { flow } = M;
  service.as = 'anna';
  const opened = async (id) => { const got = await flow.openWorld(A.ring, id); if ('fault' in got) throw new Error(got.fault); return got.stack; };
  const planFor = async (id, docs, titles) => flow.planInto(docs.map((d) => JSON.stringify(d)), await opened(id), undefined, titles);
  const save = async (id, docs) => {
    const stack = await opened(id);
    const plan = await flow.planInto(docs.map((d) => JSON.stringify(d)), stack);
    if (plan.errors.length > 0) throw new Error(JSON.stringify(plan.errors).slice(0, 1500));
    if (plan.change === null) return plan;
    const got = await flow.saveChange(stack, plan.change, { reopen: () => opened(id), plan: (s) => flow.planInto(docs.map((d) => JSON.stringify(d)), s) });
    if (got.kind !== 'saved') throw new Error(JSON.stringify(got).slice(0, 500));
    return plan;
  };
  const titleOf = async (id) => (await opened(id)).top.world.data.title;
  const quiet = (plan) => (plan.titles === undefined ? [] : M.keepsNameLines(M.t, 'world', M.wordsOf(plan.titles.own, 'en', plan.titles.language), plan.titles.files.map((f) => M.wordsOf(f, 'en', plan.titles.language))));
  const errorWords = (plan) => plan.errors.map((e) => M.findingWords(e, plan.documents.length, M.t).says);
  const line = (file, name) => `The file is called “${file}”. Your world keeps its name “${name}”.`;

  /* == An existing world, also an empty one =============================================================================== */
  const id = await M.layer.createLayer(A.ring, HOME, { handle: 'motion', title: 'My own motion', language: 'en', audience: '', viewpoint: '' });
  const titled = (title, audience = 'x') => ({ ...head('world', 'motion'), world: { title, audience } });
  const empty = await planFor(id, [titled('Another title')]);
  check('an empty world: another title leaves the name', [empty.errors, empty.change !== null && quiet(empty)], [[], [line('Another title', 'My own motion')]]);
  check('… and no change names the title', empty.changes.flatMap((c) => c.fields).includes('title'), false);
  await save(id, [titled('Another title')]);
  check('saved: the name stays', await titleOf(id), 'My own motion');
  const two = await save(id, [titled('First', 'y'), titled('Second', 'z')]);
  check('two files with two titles leave it: one line each', quiet(two), [line('First', 'My own motion'), line('Second', 'My own motion')]);
  check('… and it stays', await titleOf(id), 'My own motion');
  check('the same title: no line', quiet(await planFor(id, [titled('My own motion', 'w')])), []);

  /* == "collection" ======================================================================================================= */
  const many = Array.from({ length: 3000 }, (_, i) => ({ ...head('world'), world: { viewpoint: `view ${i}` } }));
  const noted = await planFor(id, many);
  const notes = noted.warnings.filter((w) => w.code === 'noCollection');
  check('3,000 documents without "collection": exactly one note', [notes.length, noted.errors.length], [1, 0]);
  const words = M.findingWords(notes[0], 3000, M.t);
  check('… it names the open world and no single document', [words.says.includes('“My own motion”'), words.place], [true, 'The whole document']);
  const wrong = await planFor(id, [{ ...head('world', 'optics'), world: { audience: 'q' } }], { optics: 'Light and lenses' });
  check('a wrong "collection" names both worlds', [wrong.change, errorWords(wrong)], [null, ['The document is meant for the world “Light and lenses”, but the open world is “My own motion”.']]);
  check('… by the short name where no title is known', errorWords(await planFor(id, [{ ...head('world', 'optics'), world: { audience: 'q' } }])), ['The document is meant for the world “optics”, but the open world is “My own motion”.']);

  /* == A new world takes the suggestion as edited ========================================================================== */
  const files = [M.example.exampleWorld(), M.example.exampleRegion()];
  const said = flow.saidBy(files.map((d) => JSON.stringify(d)));
  const preview = await flow.planForNew(files.map((d) => JSON.stringify(d)), said);
  check('the preview of a new world has no such line', [preview.errors, quiet(preview), said.world.title], [[], [], 'Motion']);
  const fresh = await M.layer.createLayer(A.ring, HOME, { handle: said.handle, title: 'Things that move', language: 'en', audience: '', viewpoint: '' });
  await save(fresh, files);
  check('the entered name is the stored one', [await titleOf(fresh), (await opened(fresh)).top.world.data.handle], ['Things that move', 'motion']);
  check('only the shown language is changed', M.renamedWords({ en: 'Motion', de: 'Bewegung' }, 'de', 'en', 'Fahrt'), { en: 'Motion', de: 'Fahrt' });

  /* == Renaming by hand ==================================================================================================== */
  const holder = A.holder;
  const learn = async () => { const got = await M.session.openSession(A.ring, fresh, { holder, random: seeded(7) }); if ('trouble' in got) throw new Error(got.trouble.text); await got.session.quiet(); return got.session; };
  const levels = (s) => [...s.world.towers.keys()].map((t) => [t, s.look(t).level, ...s.world.towers.get(t).groups.map((g) => (s.group(g) ?? 0) > 0)]).sort();
  const before = await learn();
  const tower = [...before.world.towers.values()].find((t) => before.world.towers.size > 0 && t.groups.length > 0).id;
  const run = await before.startTower(tower);
  for (let n = 0; n < 10; n += 1) { const turn = await run.next(); if (turn === null) break; await run.answer(turn, { right: 1 }); }
  await before.quiet();
  const had = levels(before);
  await before.close?.();
  check('something is learned', had.some((row) => row.slice(2).includes(true)), true);

  const imports = async () => (await opened(fresh)).top.imports.length;
  const importsBefore = await imports();
  const empty2 = await M.renameNow((await opened(fresh)).top, A.ring, '   ', 'en');
  check('an empty name is refused', [empty2.kind, await titleOf(fresh)], ['failed', 'Things that move']);
  const renamed = await M.renameNow((await opened(fresh)).top, A.ring, ' Falling and rolling ', 'en');
  check('renamed by hand', [renamed.kind, renamed.listsToo, await titleOf(fresh)], ['done', true, 'Falling and rolling']);
  check('the short name stays, nothing is noted as an import', [(await opened(fresh)).top.world.data.handle, await imports()], ['motion', importsBefore]);
  const after = await learn();
  check('what was learned is still found', levels(after), had);
  await after.close?.();

  listsDown = true;
  const half = await M.renameNow((await opened(fresh)).top, A.ring, 'Half renamed', 'en');
  listsDown = false;
  check('only the lists fail: said, the world is renamed', [half.kind, half.listsToo, await titleOf(fresh)], ['done', false, 'Half renamed']);
  check('once more brings the lists up to date', (await M.renameNow((await opened(fresh)).top, A.ring, 'Half renamed', 'en')).listsToo, true);

  const tweak = { ...head('tower', 'motion'), tower: { name: 'friction', title: 'Friction anew' } };
  await save(fresh, [tweak, { ...head('world', 'motion'), world: { title: 'Motion', audience: 'others' } }]);
  const friction = [...(await learn()).world.towers.values()].map((t) => M.wordsOf(t.title, 'en', 'en'));
  check('a further import works: the tower inside is renamed, the world is not', [friction.includes('Friction anew'), await titleOf(fresh)], [true, 'Half renamed']);
  await M.renameNow((await opened(fresh)).top, A.ring, 'Renamed after the import', 'en');
  const back = await flow.undo((await opened(fresh)).top);
  check('taking the import back keeps a later rename', [back.ok, back.ok && back.layer.world.data.title, back.ok && back.layer.world.data.audience === 'others'], [true, 'Renamed after the import', false]);

  /* == A page ============================================================================================================== */
  const page = (title) => ({ path: 'club', title, lead: '', mode: 'page', look: {}, parts: [], logic: null, subject: null, menu: null });
  const pageDoc = { format: 'recreatio/page', version: 1, title: 'From the file', modules: [{ kind: 'text', config: { title: 'Welcome', body: ['Hello.'] } }] };
  const options = { replace: false, copyModules: false, legacyPage: 0, takeTheme: false };
  const kept = M.planImport(pageDoc, page('Our club'), options);
  check('a page keeps its title, quietly said', [kept.title, kept.lines.includes('The file is called “From the file”. Your page keeps its name “Our club”.'), kept.warnings], [undefined, true, []]);
  check('… and what stands inside comes', kept.parts.length, 1);
  check('a page without a title takes it', M.planImport(pageDoc, page(''), options).title, 'From the file');

  /* == A unit of a community =============================================================================================== */
  const doc = M.readCommunity({ format: 'recreatio/community', version: 1, unit: { key: 'top', name: 'File name', units: [{ key: 'sub', name: 'New circle' }, { key: 'old', name: 'Renamed in file' }] }, persons: [] }).doc;
  const areas = new Map([['a-top', 'Our house'], ['a-old', 'Old circle']]);
  const names = M.keptUnitNames(doc, { top: 'a-top', old: 'a-old' }, areas);
  check('units that exist keep their names, new ones take the file’s', [names.doc.unit.name, names.doc.unit.units.map((u) => u.name)], ['Our house', ['New circle', 'Old circle']]);
  const stored = { kind: 'community', doc: names.doc, state: { units: { top: 'a-top', old: 'a-old' }, councils: {}, roles: {}, links: {}, joins: [], holds: [] } };
  const said2 = M.planLines(doc, stored, areas).map((l) => l.text);
  check('the preview says it for each', [said2.filter((x) => x.includes('keeps its name')), said2.some((x) => x.includes('Our house') && x.includes('File name'))], [[
    'The file is called “File name”. Your unit keeps its name “Our house”.', 'The file is called “Renamed in file”. Your unit keeps its name “Old circle”.'], true]);
  const typed = { ...names.doc, unit: { ...names.doc.unit, name: 'Typed in the app' } };
  check('typed over in the app: that unit is renamed', [[...M.renamedByHand(stored.doc, typed)], M.keptUnitNames(typed, stored.state.units, areas, M.renamedByHand(stored.doc, typed)).doc.unit.name], [['top'], 'Typed in the app']);

  /* == An opened form ====================================================================================================== */
  const wish = { name: 'From the file', questions: [{ label: 'Your name' }] };
  check('an opened form keeps its name, the rest is taken', [M.keepName(wish, 'Sign-up').name, M.keepName(wish, 'Sign-up').questions, M.keepName(wish, '').name], [undefined, wish.questions, 'From the file']);
  check('… with the one line', M.keepsNameLines(M.t, 'form', 'Sign-up', ['From the file']), ['The file is called “From the file”. Your form keeps its name “Sign-up”.']);
} catch (e) {
  score.failed += 1;
  console.error(`FAIL threw: ${e?.stack ?? e}`);
}
await tidy();
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
