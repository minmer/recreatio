/* i18n-ignore-file: a script with invented names. */
/**
 * SOURCES — LOADS THE INVENTED WORLD OF `sources-world.mjs` into the real app, through the app's own imports: the set (both shelves, the prayer book, own
 * texts, the laboratory, with their files), the texts of the works (one of them as a ZIP with its pictures), the world of Orbis with its shelf, a class.
 * Needs the local service against LocalDB (`orbis-drive.mjs`). Run again, it goes on where it stopped and loads the documents again, which changes nothing.
 *
 *   node scripts/sources-load.mjs            keeps the ids in ORBIS_SCRATCH/sources.json
 *   node scripts/sources-load.mjs --open     then also what a person does by hand afterwards, by their clicks: says whose rights stand how, lets both
 *                                            shelves keep rights, saves two passages, publishes the sermon, and puts laboratory and sermon on a page
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as D from './orbis-drive.mjs';
import { FIRST, PICTURES, RECORDING, RIGHTS, second, sitePages, SITES, SONGS, SOUNDS, TEXTS, worldOf, zip } from './sources-world.mjs';

export const KEPT = join(process.env.ORBIS_SCRATCH ?? '.', 'sources.json');
export const kept = () => (existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : {});
const keep = (more) => writeFileSync(KEPT, JSON.stringify({ ...kept(), ...more }, null, 1));

/** Runs in the page, with the modules of the app itself: `M('library/library.ts')`, the signed-in person `me`, the argument `arg`. */
export const inPage = (body, arg = null) => D.evaluate(`(async () => {
  const M = (p) => import('/src/app/' + p), arg = ${JSON.stringify(arg)};
  const who = await (await M('core/session.ts')).whoIsThere().catch(() => null);
  const me = who === null ? null : await (await M('core/me.ts')).loadMe(who);
  const fileOf = ({ path, type, base64 }) => new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], path.split('/').pop(), { type });
  const openStore = async (id) => {
    const L = await M('library/library.ts'), S = await M('library/libraryStore.ts');
    const rows = await L.openLibraries(me.ring, (await L.loadLibraries()).libraries), row = rows.find((r) => r.libraryId.toLowerCase() === id.toLowerCase());
    const store = S.storeOf(me.ring, row); await store.sync(); return { store, row, rows };
  };
  ${body}
})()`);
/** The switch of the sources, for the account that is signed in here. */
export const sourcesOn = (on = true) => inPage(`(await M('core/trials.ts')).setTrial('sources', arg); return (await M('core/trials.ts')).trialOn('sources');`, on);

/** From now on every page of this browser gets the answers of the invented website; nothing goes out. */
export const websites = () => D.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const pages = ${JSON.stringify(sitePages())}, real = window.fetch;
  window.fetch = async (at, more) => {
    const url = new URL(String(at?.url ?? at), location.href);
    if (!url.hostname.endsWith('.example.org')) return real(at, more);
    const body = pages[(url.searchParams.get('page') ?? '').replace(/_/g, ' ')];
    return new Response(body ?? '{}', { status: body === undefined ? 404 : 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  };
})()` });

async function load() {
  await D.start({ width: 1280, height: 860, lang: 'pl', orbis: true });
  const owner = await D.pageOnce('main');
  await D.signIn(owner);
  await sourcesOn();
  if (kept().open === undefined) {
    keep(await inPage(`
      const area = await M('areas/area.ts'), keys = await M('core/ringOf.ts'), ctl = await M('areas/controllers.ts');
      const home = (await area.createArea(me.ring, me.person, 'Dom nad rzeką')).areaId, open = (await area.createArea(me.ring, me.person, 'Otwarta półka')).areaId;
      keys.forgetKeys();
      const ring = (await keys.keysFor(who)).ring;
      await ctl.createController(ring, { homeAreaId: open, signerRoleId: me.person.id, authorityConfirmed: true, fields: { name: 'Szkoła nad Rzeką', address: 'ul. Łąkowa 4', email: 'biuro@szkola.example', phone: '000', dpoName: '', dpoContact: '', authority: 'uodo' } });
      await area.setPublicLevel(open, 'read', (await (await M('chat/chat.ts')).areaKeysFor(ring, open, [1])).get(1));
      return { home, open };
    `));
    await D.evaluate('location.reload(); 0').catch(() => 0);
    await D.settle(2500);
  }
  const S = kept();

  /* == A set, as its own import does it (`CollectionSetImport.tsx`): opened, tried, saved ==================================================== */
  const sounds = SOUNDS.map((s) => ({ path: s.path, type: s.type, base64: s.data().toString('base64') }));
  const importSet = async (doc, more = []) => {
    const said = await inPage(`
    const [L, S, F, C, R] = [await M('library/library.ts'), await M('library/libraryStore.ts'), await M('library/collectionSetFiles.ts'), await M('library/collectionSet.ts'), await M('library/collectionSetRun.ts')];
    const open = await F.openSetFiles(arg.files.map(fileOf)), read = C.readSet(open.doc);
    if ('errors' in read) return { errors: read.errors };
    const set = read.set, areaOf = { open: arg.open, home: arg.home }, docOf = (p) => p.document, low = (x) => x.toLowerCase();
    const inward = C.inwardNames(set, docOf); if (inward.length > 0) return { errors: inward.map(C.inwardLine) };
    let rows = []; const sources = [];
    const look = async () => { rows = await L.openLibraries(me.ring, (await L.loadLibraries()).libraries); for (const row of rows) { if (sources.some((s) => low(s.store.libraryId) === low(row.libraryId))) continue; const store = S.storeOf(me.ring, row); await store.sync(); sources.push({ store, kind: L.libraryKindOf(row), name: row.name }); } };
    await look();
    /* In a public group these are made by hand first: the import of a set does not open a new knowledge base to everybody by itself. */
    for (const kind of ['knowledge', 'writing']) if (!rows.some((r) => r.areaId === areaOf.open && r.kind === kind)) await L.createLibrary(me.ring, areaOf.open, 'Otwarta półka', kind);
    await look();
    const of = (circle, part) => { const row = rows.find((r) => r.areaId === areaOf[circle] && r.kind === C.PART_KIND[part] && r.writes); return row === undefined ? null : sources.find((s) => low(s.store.libraryId) === low(row.libraryId)).store; };
    const host = {
      find: of, around: () => sources, isPublic: (c) => c === 'open',
      create: async (circle, part) => { await L.createLibrary(me.ring, areaOf[circle], set.circles.find((c) => c.id === circle).name, C.PART_KIND[part]); await look(); return of(circle, part); },
      uploadMedium: async (lib, file, say) => (await M('cogita/media/mediaStore.ts')).uploadMedia(lib, file, say)
    };
    const said = await R.previewSet({ set, docOf, open }, host);
    const words = said.parts.map((x) => ({ part: x.part.circle + ':' + x.part.part, error: x.error, lines: x.lines.slice(0, 4), warnings: x.warnings, missing: x.files.missing }));
    if (said.failed) return { failed: true, words, links: said.missing };
    const r = said.nothing ? { changed: false, warnings: [] } : await R.runSet({ set, docOf, open }, said, host, () => {});
    await look();
    const id = (c, p) => of(c, p)?.libraryId;
    return { words, changed: r.changed, warnings: r.warnings, missing: said.missing, ids: { openBooks: id('open', 'library'), openWriting: id('open', 'scriptorium'), lab: id('open', 'knowledge'), books: id('home', 'library'), liturgy: id('home', 'liturgy'), writing: id('home', 'scriptorium') } };
  `, { files: [{ path: 'set.json', type: 'application/json', base64: Buffer.from(JSON.stringify(doc)).toString('base64') }, ...more], home: S.home, open: S.open });
    console.log(JSON.stringify(said, null, 1));
    if (said.ids === undefined) throw new Error('the set was not loaded');
    keep(Object.fromEntries(Object.entries(said.ids).filter(([, id]) => id !== undefined)));
    return said;
  };
  await importSet(FIRST);
  /* The laboratory quotes the open shelf, so it has to use it (Settings, Sources, of a knowledge base). */
  await inPage(`
    const { store } = await openStore(arg.lab), { CogitaLibrary } = await M('cogita/store.ts'), lib = new CogitaLibrary(store, true);
    if (!lib.settings().sources.some((s) => s.id === arg.books)) await lib.saveSettings({ sources: [...lib.settings().sources, { id: arg.books, kind: 'books', name: 'Otwarta półka' }] });
  `, { lab: kept().lab, books: kept().openBooks });
  const songs = await inPage(`const { store } = await openStore(arg.lib); return Object.fromEntries(arg.songs.map((id) => [id, store.all().find((e) => e.data.id === id).id]));`, { lib: kept().liturgy, songs: SONGS });
  const set = await importSet(second(songs), sounds.slice(1));
  console.log('recording', await inPage(`
    const { store } = await openStore(arg.lib), work = store.ownByKey(arg.of);
    if (Array.isArray(work.data.tracks) && work.data.tracks.length > 0) return 'there';
    const file = await store.upload(fileOf(arg));
    await store.save({ id: work.id, kind: 'work', key: work.key, data: { ...work.data, tracks: [{ label: 'Chór', file }] } });
    return 'saved';
  `, { lib: set.ids.books, of: RECORDING.of, ...sounds[0] }));

  /* == The texts of the works, as the box of a source does it (`SourceBox.tsx`) =============================================================== */
  for (const { at, doc, pictures } of TEXTS) {
    const pack = pictures === true ? zip([['tekst.json', Buffer.from(JSON.stringify(doc))], ...PICTURES.map(([name, make]) => [name, make()])]).toString('base64') : null;
    const said = await inPage(`
      const { store } = await openStore(arg.lib), work = store.ownByKey(arg.key), W = await M('library/sourceImport.ts'), P = await M('library/figures/importPictures.ts');
      if (work === undefined) return { missing: arg.key };
      const doc = arg.pack === null ? arg.doc : JSON.parse(await P.openTextPack(fileOf({ path: 'ksiazka.zip', type: 'application/zip', base64: arg.pack })));
      const r = await W.writePortions({ target: store, work, doc: P.withPictureNames(doc).doc, stage: () => {}, workStore: store });
      const more = await P.picturesAfter(store, work.id, doc, arg.open, () => {});
      return { work: work.id, lines: [...r.lines, ...more.lines].slice(0, 6), warnings: [...r.warnings, ...more.warnings] };
    `, { lib: at === 'open' ? set.ids.openBooks : set.ids.books, open: at === 'open', key: doc.work.slice(1), doc: pack === null ? doc : null, pack });
    console.log(doc.work, JSON.stringify(said));
  }

  /* == The world of Orbis, and a class that learns it ========================================================================================== */
  {
    const world = await inPage(`
      const layer = await M('orbis/store/layer.ts'), O = await M('orbis/store/openStack.ts'), { plan } = await M('orbis/import/plan.ts'), { planState } = await M('orbis/store/planState.ts'), { saveChange } = await M('importPage/orbisFlow.ts');
      const id = arg.had ?? await layer.createLayer(me.ring, arg.area, { handle: 'nad-rzeka', title: 'Nad rzeką', language: 'pl', audience: '', viewpoint: '' });
      const { stack } = await O.openStack(me.ring, id), p = await plan(arg.docs, planState(stack, new O.Contents(stack)));
      if (p.change === null) return { id, kind: p.errors.length === 0 ? 'saved' : 'refused', errors: p.errors };
      const r = await saveChange(stack, p.change, { reopen: async () => null, plan: async () => p });
      return { id, kind: r.kind, warnings: p.warnings };
    `, { area: S.open, had: kept().world, docs: worldOf(set.ids.openBooks) });
    console.log('orbis', JSON.stringify(world));
    if (world.kind !== 'saved') throw new Error('the world was not saved');
    keep({ world: world.id });
  }
  if (kept().classArea === undefined) {
    keep(await inPage(`
      const { createGroup } = await M('groups/groupCreate.ts'), { builtInBlueprints } = await M('groups/blueprints.ts'), ctl = await M('areas/controllers.ts'), keys = await M('core/ringOf.ts');
      const blueprint = (await builtInBlueprints()).find((b) => b.id === 'built-in:class');
      const group = await createGroup({ who, blueprint, name: 'Klasa 7b', parentAreaId: null, lang: 'pl', talk: false });
      const ring = (await keys.keysFor(who)).ring;
      await ctl.createController(ring, { homeAreaId: group.areaId, signerRoleId: me.person.id, authorityConfirmed: true, fields: { name: 'Szkoła nad Rzeką', address: 'ul. Łąkowa 4', email: 'biuro@szkola.example', phone: '000', dpoName: '', dpoContact: '', authority: 'uodo' } });
      return { classArea: group.areaId };
    `));
  }

  /* == Websites with passages: whoever leads the start page is the operator (in the LOCAL database), brings the file and checks the free one ===== */
  if (kept().sites !== true) {
    execFileSync('sqlcmd', ['-S', `(localdb)\\${process.env.ORBIS_SQL ?? 'rcorbis'}`, '-d', process.env.ORBIS_DB ?? 'rc_orbis', '-b', '-I', '-Q',
      `UPDATE app.slug SET claimed_by_role_id = (SELECT claimed_by_role_id FROM app.slug WHERE path = N'${owner.page}'), claimed_at = SYSDATETIMEOFFSET() WHERE path = N'start';`], { stdio: 'pipe' });
    await websites();
    await D.evaluate('location.reload(); 0').catch(() => 0);
    await D.settle(2000);
    await D.open('#/workspace/sprawy');
    await D.waitFor("document.querySelector('[data-fetch-bring]')");
    await D.click('[data-fetch-bring] summary');
    await D.evaluate(`(() => { const e = document.querySelector('[data-fetch-bring] textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(JSON.stringify(SITES))}); e.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()`);
    await D.click('[data-fetch-bring] .wk-btn');
    await D.waitFor("document.querySelectorAll('[data-fetch-row]').length === 3");
    await D.evaluate("document.querySelectorAll('[data-fetch-row=old-bible] details').forEach((d) => { d.open = true; }); 0");
    await D.click('[data-fetch-row=old-bible] [data-fetch-check] .wk-btn');
    await D.waitFor("document.querySelector('[data-fetch-row=old-bible] [data-fetch-expect]')", 60000);
    await D.click('[data-fetch-row=old-bible] [data-fetch-expect]');
    await D.waitFor("document.querySelector('[data-fetch-row=old-bible] [data-fetch-checked=true]')");
    keep({ sites: true });
  }
  for (const e of D.errors({ clear: true })) console.log('PROBLEM', e.at, e.kind, e.text);
}

/** What a person does by hand once everything is there. Each step once; `kept().opened` says which are done. */
async function openUp() {
  const owner = await D.pageOnce('main'), S = kept(), done = new Set(S.opened ?? []), step = async (name, run) => { if (done.has(name)) return; await run(); done.add(name); keep({ opened: [...done] }); console.log('done:', name); };
  const press = async (key) => { const words = await inPage("return (await M('core/i18n.tsx')).t(arg);", key); await D.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((b) => b.getClientRects().length > 0 && b.innerText.trim() === ${JSON.stringify(words)}); if (b === undefined) throw new Error('no button'); b.click(); return 0; })()`); await D.settle(2500); };
  const put = (sel, value) => D.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()`);
  const unfold = (sel) => D.evaluate(`document.querySelectorAll(${JSON.stringify(sel)}).forEach((d) => { d.open = true; }); 0`);
  const idOf = (lib, key) => inPage("const { store } = await openStore(arg.lib); return store.ownByKey(arg.key).id;", { lib, key });
  for (const [name, lib, said] of [['rights-open', S.openBooks, RIGHTS.open], ['rights-home', S.books, RIGHTS.home]]) await step(name, async () => {
    await D.open('#/workspace/areas'); await D.open(`#/workspace/library/${lib}/prawa`); await D.waitFor("document.querySelector('[data-rights-look]')");
    await unfold('.rt-table');
    await put('[data-rights-csv]', ['key;rights;reason', ...said.rights.map((r) => [r.of.slice(1), r.state, r.why ?? ''].join(';'))].join('\n'));
    for (const b of ['take', 'look', 'save', 'ask', 'switch']) { await D.click(`[data-rights-${b}]`); await D.settle(b === 'save' || b === 'switch' ? 5000 : 800); }
    await D.waitFor("document.querySelector('[data-rights-guard=on]')");
  });
  const passage = async (key, place, from, to, hint) => {
    await D.open(`#/workspace/library/${S.openBooks}/${await idOf(S.openBooks, key)}/tekst/${encodeURIComponent(place)}`); await D.settle(1500);
    await D.evaluate(`(() => { const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT), at = (t, end) => { w.currentNode = w.root; let n; while ((n = w.nextNode())) { const i = n.data.indexOf(t); if (i >= 0) return [n, end ? i + t.length : i]; } throw new Error('not there: ' + t); }; const a = at(${JSON.stringify(from)}, false), b = at(${JSON.stringify(to)}, true), r = document.createRange(), s = getSelection(); r.setStart(...a); r.setEnd(...b); s.removeAllRanges(); s.addRange(r); a[0].parentElement.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); return 0; })()`);
    await D.click('.src-pick [data-passage-open]'); await D.waitFor("document.querySelector('[data-passage-keep] textarea')");
    await put('[data-passage-keep] textarea', hint); await D.settle(400); await press('common.save'); await D.waitFor("document.querySelector('[data-passage-saved]')");
  };
  await step('passage-bridge', () => passage('most-i-latarnia', 's. 41', 'Staliśmy na moście', 'zasłonił czapką.', 'Noc na moście: nikt nie mówi o strachu.'));
  await step('passage-scene', () => passage('kupiec-i-rzeka', 'rozdz. 7', 'Prom stał przy lewym', 'i tam je zostawiła.', 'Scena na promie: Olchowicz pierwszy raz przestaje liczyć.'));
  await step('sermon', async () => {
    await D.open(`#/workspace/scriptorium/${S.writing}/kazania/publikacja/${await idOf(S.writing, 'kazanie-pasterz')}`); await D.click('[data-publish-read]'); await D.settle(6000);
    await D.waitFor("!document.querySelector('[data-publish-read]')");
  });
  await step('page', async () => {
    await D.open(`#/workspace/pages/${owner.page}`); await D.settle(1500); await unfold('main details'); await D.settle(800);
    await press('pages.responsible.pickPlaceholder'); await D.click(`[data-key="t:${S.open}"]`); await D.settle(600); await press('pages.responsible.pick');
    await unfold('main details'); await D.settle(1200);
    const field = await inPage("return (await M('core/i18n.tsx')).t(arg);", 'ui.json.placeholder');
    await put(`textarea[placeholder=${JSON.stringify(field)}]`, JSON.stringify({ format: 'recreatio/page', version: 1, title: 'Dwa wspomnienia jednego mostu', lead: 'Pracownia i kazania.', mode: 'page', modules: [
      { kind: 'cogita-choose', config: { title: 'Pracownia', library: S.lab, items: ['worksheet:@pracownia/wspomnienia'] } },
      { kind: 'cogita-play', config: { title: 'Zadanie', library: S.lab, questions: '@pracownia/q/strach', modes: 'alone', count: '1' } },
      { kind: 'sermons', config: { title: 'Kazania', scriptorium: S.openWriting, view: 'nowe' } }] }));
    await D.settle(2000); await press('pages.json.import'); await D.settle(3000);
  });
  console.log('page for visitors:', `#/${owner.page}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await load(); if (process.argv.includes('--open')) await openUp(); console.log(JSON.stringify(kept())); } finally { await D.stop(); }
}
