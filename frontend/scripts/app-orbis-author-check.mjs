/**
 * 2026-12-29 — THE IMPORT PAGE AND ORBIS' AUTHOR SIDE ON A SCREEN, in a headless browser with a made-up session and a service that is
 * only a map in the memory (harness/orbisMemory.mjs). The made-up world is the three examples, imported by the real code. Every state is
 * rendered; on each: its words are there, nothing is wider than the phone, what one touches is at least 44 px, every field has a name,
 * no key stands where words should, no error in the console.
 *
 *   node scripts/app-orbis-author-check.mjs [folder for pictures]
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';
import { answer, stubs } from './harness/orbisMemory.mjs';

const APP = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
const shots = process.argv[2] === undefined ? null : resolve(process.argv[2]);
if (findBrowser() === null) { console.log(process.env.NO_BROWSER === '1' ? 'SKIP: no browser' : 'FAIL: no browser'); process.exit(process.env.NO_BROWSER === '1' ? 0 : 1); }

const ENTRY = `
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '__APP__styles/base.css';
import '__APP__ui/ui.css';
import ImportPage from '__APP__importPage/ImportPage';
import AuthorView from '__APP__orbis/ui/author/AuthorView';
import { holdDocument } from '__APP__importPage/held';
import { planInto, openWorld, saveChange } from '__APP__importPage/orbisFlow';
import { createLayer } from '__APP__orbis/store/layer';
import { exampleWorld, exampleRegion, exampleTower } from '__APP__orbis/import/example';
import '__APP__app.css';
import '__APP__orbis/ui/orbis.css';
import { MapScreen } from '__APP__orbis/ui/map/MapScreen';
import OnlyHere from '__APP__orbis/ui/OnlyHere';
import { placeNew } from '__APP__orbis/place/place';
import { makeSession, makeWorld } from '__SCRIPTS__orbis-map-world.mjs';

const q = new URLSearchParams(location.search);
const scene = q.get('scene') ?? 'empty';
const lang = q.get('lang') ?? 'en';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
(globalThis as any).__recreatioI18n.app = lang;
document.documentElement.lang = lang;
localStorage.removeItem('recreatio.import.world');

const examples = [exampleWorld(), exampleRegion(), exampleTower()].map((d) => JSON.stringify(d, null, 1));
const piece = (over: any) => JSON.stringify({ format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', ...over });

async function seed(): Promise<string> {
  const id = await createLayer({} as any, 'area', { handle: 'motion', title: 'Motion', language: 'en', audience: '', viewpoint: '' });
  const reopen = async () => { const got = await openWorld({} as any, id); return 'fault' in got ? null : got.stack; };
  const plan = (stack: any) => planInto(examples, stack, async () => []);
  const stack = (await reopen())!;
  const saved = await saveChange(stack, (await plan(stack)).change!, { reopen, plan });
  if (saved.kind !== 'saved') throw new Error('seed: ' + saved.kind);
  return id;
}

/** A layer on the world, then the world changes: the layer's base is no longer the one it was checked against. */
async function seedOnBase(base: string): Promise<string> {
  const id = await createLayer({} as any, 'area', { handle: 'motion-at-sea', title: 'Motion at sea', language: 'en', audience: '', viewpoint: '', base: { library: base, state: 0 } });
  return id;
}

/** The service is set back to the state before a further import; this device still has the newer one. */
async function setBack(id: string): Promise<void> {
  const mem = (globalThis as any).__mem, l = mem.libs.get(id);
  mem.copies = new Map();
  const before = new Map(l.entries);
  const texts = [JSON.stringify({ format: 'recreatio/orbis-region', version: 1, part: 'orbis', collection: 'motion', region: { name: 'newton' }, towers: [{ ...(exampleTower() as any).tower, name: 'late', title: 'Late', bridges: [] }] })];
  const reopen = async () => { const got = await openWorld({} as any, id); return 'fault' in got ? null : got.stack; };
  const plan = (stack: any) => planInto(texts, stack, async () => []);
  const stack = (await reopen())!;
  const planned = await plan(stack);
  if (planned.change === null) throw new Error('set back: ' + JSON.stringify(planned.errors));
  const saved = await saveChange(stack, planned.change, { reopen, plan });
  if (saved.kind !== 'saved') throw new Error('set back: ' + saved.kind);
  await reopen();
  l.entries = before;
}
const stackNow = async (id: string): Promise<any> => ((await openWorld({} as any, id)) as any).stack;

function MapHere({ session, id }: { session: any; id: string }) {
  const [, draw] = useState(0);
  useEffect(() => session.subscribe(() => draw((n) => n + 1)), [session]);
  const again = () => { void stackNow(id).then((stack) => { session.older = stack.layers.some((l: any) => l.older) ? stack : null; draw((n) => n + 1); }); };
  return <div className="wk-root wk-app"><main className="wk-main"><MapScreen session={session} linked={null} open={() => undefined} mirror={() => undefined} again={again} /></main></div>;
}

const hold = (text: string, format: string, kind: any) => holdDocument({ id: kind, format, value: JSON.parse(text), text });

function Author({ world, at }: { world: string; at: string }) {
  const [trail, setTrail] = useState<string[]>(at === '' ? [] : at.split('/'));
  const session: any = { world: { id: world }, writes: true, picture: async () => '' };
  return <AuthorView session={session} trail={trail} go={(path: string) => { const parts = path.split('/'); (window as any).__went = path; setTrail(parts[0] === 'author' ? parts.slice(1) : []); }} />;
}

(async () => {
  let world = '';
  if (!['empty', 'orbis-new', 'errors', 'library', 'persons'].includes(scene)) world = await seed();
  if (scene === 'orbis-new') hold('[' + examples.join(',') + ']', 'recreatio/orbis-world', 'orbis-world');
  if (scene === 'orbis-changes') hold(piece({ tower: { name: 'inertia', title: 'Inertia anew' } }), 'recreatio/orbis-tower', 'orbis-tower');
  if (scene === 'orbis-deletes') hold(JSON.stringify({ format: 'recreatio/orbis-region', version: 1, part: 'orbis', collection: 'motion', region: { name: 'newton' }, remove: { towers: ['inertia'] } }), 'recreatio/orbis-region', 'orbis-region');
  if (scene === 'errors') hold(piece({ collection: 'motion', tower: { name: 'x' } }), 'recreatio/orbis-tower', 'orbis-tower');
  if (scene === 'library') hold('{"format":"recreatio/library","version":1,"entries":[]}', 'recreatio/library', 'library');
  if (scene === 'persons') hold('{"format":"recreatio/persons","version":1,"persons":[]}', 'recreatio/persons', 'persons');
  let shown = world;
  if (scene === 'author-base') shown = await seedOnBase(world);
  if (scene === 'author-older' || scene.startsWith('map-older')) await setBack(world);
  if (scene === 'author-older-base') { shown = await seedOnBase(world); await setBack(world); }
  if (scene === 'only-here') {
    const mem = (globalThis as any).__mem;
    mem.copies = new Map();
    await stackNow(world);
    mem.libs.delete(world);
  }
  let session: any = null;
  if (scene.startsWith('map')) {
    const made: any = makeWorld(placeNew, { towers: 30, continents: 2, subs: 2 });
    if (q.get('spacing') !== null) made.layers = [{ world: { spacing: JSON.parse(q.get('spacing')!) } }];
    session = makeSession(made);
    (window as any).__session = session;
    if (scene.startsWith('map-older')) {
      if (scene === 'map-older-reader') { (globalThis as any).__mem.libs.get(world).writes = false; session.writes = false; }
      session.older = await stackNow(world);
    }
  }
  if (scene === 'errors-orbis') { hold(piece({ tower: { name: 'inertia', entrances: [{ name: 'e', needs: ['nowhere'] }] } }), 'recreatio/orbis-tower', 'orbis-tower'); }
  let at = q.get('at') ?? '';
  if (at === 'tower') {
    const stack: any = (await openWorld({} as any, world) as any).stack;
    for (const rows of stack.top.skeleton.values()) for (const row of rows) if (JSON.stringify(row).includes('inertia')) at = 'tower/' + row.id;
  }
  (window as any).__ready = true;
  createRoot(document.getElementById('root')!).render(scene === 'only-here' ? <div className="wk-root wk-app"><main className="wk-main"><div className="wk-narrow ui-page"><OnlyHere ring={{} as any} layer={world} onGone={() => { (window as any).__gone = true; }} /></div></main></div> : session !== null ? <MapHere session={session} id={world} /> : scene.startsWith('author') ? <Author world={shown} at={at} /> : <ImportPage />);
})().catch((e) => { document.body.textContent = 'SEED FAILED ' + (e?.stack ?? e); console.error(e); });
`;

const out = mkdtempSync(join(tmpdir(), 'app-orbis-author-'));
const written = {};
for (const [name, text] of Object.entries(stubs)) { written[name] = join(out, `${name.replace('/', '-')}.js`); writeFileSync(written[name], text); }
const own = {
  me: `export const useWho = () => ({ id: 'me' }); const me = { ring: {}, person: { id: 'p' }, roles: [], names: new Map() }; export const useMe = () => me; export const loadMe = async () => me;`,
  area: `export const loadAreas = async () => ({ areas: [{ areaId: 'area', name: 'My notes', myLevel: 'admin', heldEpochs: [1], personal: true }] });`,
  agenda: `export const ensurePrivateArea = async () => 'area';`,
  pick: `export const AreaPick = ({ label }) => <select aria-label={label}><option>Only me</option></select>;`,
  features: `export const orbisFeatures = async () => ({ orbis: true }); export const missingText = () => '';`,
  registry: `export const checkImport = async () => ({ ok: true, changes: ['New: a book “Principia”'], removals: [], messages: [{ level: 'warning', text: 'A year is missing.' }], groups: [], note: null }); export const CHECK_FORMATS = [];`,
  libraries: `export const loadLibraries = async () => ({ libraries: [{ libraryId: 'lib', areaId: 'area', name: 'My books', kind: 'books', writes: true }, { libraryId: '11111111-1111-4111-8111-111111111111', areaId: 'area', name: 'Words of physics', kind: 'knowledge', writes: true }] });`,
  panels: `export const PersonsJsonPanel = () => <div className="stub-panel">People: import field</div>; export const ViewJsonPanel = () => null; export const AreaJsonPanel = () => null;`
};
for (const [name, text] of Object.entries(own)) { written[name] = join(out, `own-${name}.${name === 'pick' || name === 'panels' ? 'jsx' : 'js'}`); writeFileSync(written[name], text); }
/* The library of the memory service, and for the page of another part its collections. */
written['library/library'] = join(out, 'library.js');
writeFileSync(written['library/library'], stubs['library/library']
  .replace(/export const loadLibraries = async .*/, () => own.libraries)
  .replace('export const openLibraries = async (_ring, rows) => rows.map(', 'export const openLibraries = async (_ring, rows) => (rows ?? []).map('));

const entry = join(out, 'entry.tsx');
writeFileSync(entry, ENTRY.replaceAll('__APP__', APP).replaceAll('__SCRIPTS__', fileURLToPath(new URL('./', import.meta.url)).replace(/\\/g, '/')));
const page = await buildPage(out, 'author', entry, {
  /* No dialog host here: the question before a world goes is the browser's, answered yes. */
  lang: 'en', body: 'margin:0;padding:12px', pre: 'window.confirm = () => true',
  /* Only what Orbis and the import page import themselves is made up; the rest of the bundle stays real. */
  setup: (b) => {
    answer(written, APP)(b);
    for (const [filter, file] of [
      [/core\/me$/, written.me], [/areas\/area$/, written.area], [/calendar\/agenda$/, written.agenda], [/areas\/AreaPick$/, written.pick], [/store\/features$/, written.features],
      [/importCheck\/registry$/, written.registry], [/(PersonsJsonPanel|ViewJsonPanel|AreaJsonPanel)$/, written.panels]
    ]) b.onResolve({ filter }, (a) => (/\/app\/(orbis|importPage)(\/|$)/.test(a.resolveDir.replace(/\\/g, '/')) ? { path: file } : undefined));
  }
});

let failed = 0, passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); return; }
  failed += 1;
  console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)?.slice(0, 900)}\n  want ${JSON.stringify(want)?.slice(0, 900)}`);
};

const api = await launch({ page, width: 390, height: 844 });
if (shots !== null) mkdirSync(shots, { recursive: true });
const PROBE = `(() => {
  const root = document.getElementById('root');
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && e.closest('details:not([open]) > :not(summary)') === null; };
  const touch = [...root.querySelectorAll('button, a[href], select, input:not([type=file]):not([type=checkbox]):not([type=radio]), .orb-intervals label:has([type=radio], [type=checkbox]), textarea, summary')].filter((e) => seen(e) && e.closest('.orb-sight') === null);
  return {
    wide: document.documentElement.scrollWidth > window.innerWidth + 1,
    small: touch.filter((e) => e.getBoundingClientRect().height < 43).map((e) => e.tagName + ' ' + (e.textContent || e.getAttribute('aria-label') || '').slice(0, 30)),
    unnamed: [...root.querySelectorAll('select, input:not([type=file]), textarea')].filter((e) => seen(e) && !e.closest('label') && !e.getAttribute('aria-label')).length,
    keys: (root.innerText.match(/(importPage|orbisAuthor|orbisImport|orbisStore|app)\\.[a-zA-Z0-9_.-]+/g) || []),
    text: root.innerText
  };
})()`;

/** `open`: the address; `wait`: what must be there; `words`: what must be read. */
async function state(name, open, wait, words, then = null) {
  const before = api.problems.length;
  await api.open(open, 300);
  const there = await api.until(wait, 12000);
  if (then !== null) await then();
  const found = await api.eval(PROBE);
  check(`${name}: rendered`, [there, words.filter((w) => !found.text.includes(w))], [true, []]);
  if (!there) console.error(found.text.slice(0, 600));
  check(`${name}: nothing wider than the screen, targets 44 px, fields named, no bare keys`, [found.wide, found.small, found.unnamed, found.keys], [false, [], 0, []]);
  check(`${name}: no errors in the console`, api.problems.slice(before), []);
  if (shots !== null) await api.shot(join(shots, `${name}.png`));
}
const has = (selector) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const click = (selector) => api.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);

try {
  await api.size(390, 844, true);
  await state('import-empty', 'scene=empty', has('[data-imp-text]'), ['Import', 'Paste your JSON here', 'Choose files']);
  await state('import-new-world', 'scene=orbis-new', has('[data-imp-save]'), ['Make a new world', 'What changes', 'Save everything']);
  await state('import-saved', 'scene=orbis-new', has('[data-imp-save]'), ['Saved.', 'See the map', 'Take this import back'], async () => { await click('[data-imp-save]'); await api.until(has('[data-imp-orbis="saved"]')); });
  await state('import-taken-back', 'scene=orbis-new', has('[data-imp-save]'), ['Taken back', 'gone again'], async () => {
    await click('[data-imp-save]'); await api.until(has('[data-imp-undo]')); await click('[data-imp-undo]'); await api.until(has('[data-imp-orbis="undone"]'));
  });
  await state('import-changes', 'scene=orbis-changes', has('[data-imp-summary]'), ['Changed', 'Save everything']);
  await state('import-deletes', 'scene=orbis-deletes', has('[data-imp-save]'), ['Saved.'], async () => {
    await api.eval('window.confirm = (x) => { (window.__asked ??= []).push(x); return window.__asked.length > 1; }');
    await click('[data-imp-save]'); await api.sleep(300);
    check('import-deletes: asked first, and no means nothing is saved', [await api.eval('window.__asked'), await api.eval(has('[data-imp-orbis="saved"]'))], [['Save this import?'], false]);
    await click('[data-imp-save]'); await api.until(has('[data-imp-orbis="saved"]'));
  });
  await state('import-stale', 'scene=orbis-changes', has('[data-imp-save]'), ['Somebody else saved in the meantime'], async () => {
    await api.eval(`for (const l of globalThis.__mem.libs.values()) for (const e of l.entries.values()) e.version += 1`);
    await click('[data-imp-save]'); await api.until(has('[data-imp-stale], [data-imp-trouble]'));
  });
  await state('import-offline', 'scene=orbis-changes', has('[data-imp-save]'), ['Nothing has changed.'], async () => {
    await api.eval('globalThis.__mem.down = true'); await click('[data-imp-save]'); await api.until(has('[data-imp-trouble]'));
  });
  await state('import-errors', 'scene=errors-orbis', has('.imp-errors'), ['Where', 'Why', 'What to do', 'Nothing is saved']);
  await state('import-not-json', 'scene=empty', has('[data-imp-text]'), ['The text is not JSON', 'What to do'], async () => {
    await api.eval(`(() => { const e = document.querySelector('[data-imp-text]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, 'hello {'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await api.sleep(100); await click('[data-imp-read]'); await api.until(has('[data-imp-faults]'));
  });
  await state('import-other-part', 'scene=library', has('[data-imp-go]'), ['Library entries', 'Which library?', 'Open it there']);
  await state('import-here', 'scene=persons', has('.stub-panel'), ['People of your account']);

  await state('author-overview', 'scene=author', has('[data-aut-main]'), ['Motion', 'Import changes', 'Regions and towers', 'Nothing needs you']);
  await state('author-shelves-open', 'scene=author', has('[data-aut-shelves="waiting"][open]'), ['A shelf has no collection yet', 'Shelves']);
  await state('author-shelves', 'scene=author', has('[data-aut-shelf="lex"] option:nth-child(2)'), ['Lexicon', 'Bibliotheca', 'Words of physics', 'Saved. You can take it back'], async () => {
      await api.eval(`(() => { const e = document.querySelector('[data-aut-shelf="lex"]'); e.value = '11111111-1111-4111-8111-111111111111'; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await api.until(has('[data-aut-shelf-said]')); await api.until(`document.querySelector('[data-aut-shelf="lex"]').value.startsWith('1111')`);
      await api.eval("document.querySelector('[data-aut-shelves]').open = true"); await api.sleep(200);
    });
  await state('author-spacing', 'scene=author', has('[data-aut-spacing]'), ['You suggest nothing yet', 'Standard', 'computes all repetitions'], async () => { await click('[data-aut-spacing] summary'); await api.sleep(150); });
  await state('author-spacing-saved', 'scene=author', has('[data-aut-spacing]'), ['Saved. You can take it back', 'Learners may choose others'], async () => {
    await click('[data-aut-spacing] [data-spacing-preset="lighter"]'); await api.until(has('[data-aut-spacing="mine"]')); await api.eval("document.querySelector('[data-aut-spacing]').open = true"); await api.sleep(200);
    await click('[data-aut-spacing-may]'); await api.until("document.querySelector('[data-aut-spacing-may]')?.checked === false"); await api.eval("document.querySelector('[data-aut-spacing]').open = true"); await api.sleep(200);
  });
  const stands = () => api.eval("(async () => { const l = [...globalThis.__mem.libs.values()][0]; return [...l.entries.values()].map((e) => JSON.parse(e.sealed)).filter((d) => d.kind === 'orbis-world').map((d) => [d.data.state, d.data.next.tower, d.data.restored ?? null, d.data.spacing ?? null])[0]; })()");
  check('author-spacing-saved: stored, and locked', (await stands())[3], { first: 86400000, growth: 5, locked: true });

  const level = async () => (await api.eval("(async () => [...[...globalThis.__mem.libs.values()][0].entries.values()].map((e) => JSON.parse(e.sealed)).filter((d) => d.kind === 'orbis-world').map((d) => d.data.cityLevel ?? null)[0])()"));
  await state('author-city', 'scene=author', has('[data-aut-city]'), ['Cities in the town view', 'Chosen by the app (now: level', 'Level 1', 'for example', 'Only the picture changes'], async () => { await click('[data-aut-city] summary'); await api.sleep(150); });
  await click('[data-aut-city-choice="1"]'); await api.until(has('[data-aut-city="mine"]'));
  check('author-city: stored', await level(), 1);
  await api.eval("document.querySelector('[data-aut-city]').open = true"); await click('[data-aut-city-choice=""]'); await api.until(has('[data-aut-city=""]'));
  check('author-city: left to the app again', await level(), null);

  /* D84: the service has an older state. The question is the browser's here; first no, then yes. */
  await state('author-older', 'scene=author-older', has('[data-orb-older-lost]'), ['The service has an older state of this world', '1 tower', '3 questions', 'Take the newer state out first', 'Nothing can be saved'], async () => { await api.until("!document.querySelector('[data-orb-older-take]').disabled"); });
  check('author-older: nothing else is offered to change it', await api.eval("[...document.querySelectorAll('[data-aut-shelf]')].every((e) => e.disabled)"));
  await api.eval("navigator.clipboard.writeText = async (x) => { window.__copied = x; }");
  await click('[data-orb-older] [data-aut-copy]'); await api.until('window.__copied !== undefined');
  check('author-older: the newer copy as one list of documents, with the late tower', await api.eval("(() => { const d = JSON.parse(window.__copied); return [d.map((x) => x.format), d.some((x) => (x.towers ?? []).some((t) => t.name === 'late')), document.querySelector('[data-orb-older-missing]') === null]; })()"), [['recreatio/orbis-world', 'recreatio/orbis-region'], true, true]);
  await api.eval('window.confirm = (x) => { (window.__asked ??= []).push(x); return window.__asked.length > 1; }');
  const was = await stands();
  await click('[data-orb-older-take]'); await api.sleep(300);
  check('author-older: asked, and no leaves everything', [await api.eval('window.__asked.length === 1 && window.__asked[0].includes("1 tower") && window.__asked[0].includes("no number is given twice")'), await api.eval(has('[data-orb-older]'))], [true, true]);
  await click('[data-orb-older-take]'); await api.until("document.querySelector('[data-orb-older]') === null && document.querySelector('[data-aut-main]') !== null");
  check('author-older: yes: the state of the service, nothing written there', [await api.eval(has('[data-orb-older]')), await stands()], [false, was]);
  await api.eval("document.querySelector('[data-aut-spacing]').open = true"); await click('[data-aut-spacing] [data-spacing-preset="often"]'); await api.until(has('[data-aut-spacing="mine"]'));
  check('author-older: the next save goes on above the numbers of the lost state', await (async () => { const [state, next, restored] = await stands(); return [state - was[0], next - was[1], restored - was[0]]; })(), [2, 1, 1]);
  await state('author-older-base', 'scene=author-older-base', has('[data-orb-older-lost]'), ['“Motion”, on which this world stands', 'Take the state of the service'], async () => { await api.until("!document.querySelector('[data-orb-older-take]').disabled"); });
  await click('[data-orb-older-take]'); await api.until("document.querySelector('[data-orb-older]') === null");
  check('author-older-base: decided for the layer beneath', await api.eval(has('[data-orb-older]')), false);
  await state('only-here', 'scene=only-here', has('[data-orb-only-here]'), ['only on this device', 'restored from a backup', 'Remove'], async () => { await api.sleep(200); });
  await api.eval("navigator.clipboard.writeText = async (x) => { window.__copied = x; }; window.confirm = () => true;");
  await click('[data-orb-only-here] [data-aut-copy]'); await api.until('window.__copied !== undefined');
  check('only-here: the copy as documents of the import', await api.eval('JSON.parse(window.__copied).map((d) => d.format)'), ['recreatio/orbis-world', 'recreatio/orbis-region']);
  await click('[data-orb-only-here-remove]'); await api.until('window.__gone === true');
  check('only-here: asked, then it is gone from this device', await api.eval('globalThis.__mem.copies.size'), 0);
  await state('map-older', 'scene=map-older', has('[data-orb-older]'), ['The service has an older state of this world'], async () => { await api.sleep(400); });
  check('map-older: the map still has its place', await api.eval("document.querySelector('.orb-stage').getBoundingClientRect().height > 200"));
  await click('[data-orb-older] summary'); await api.until("document.querySelector('[data-orb-older-lost]')?.innerText.includes('1 tower')");
  check('map-older: opened it says what would be missing', await api.eval("document.querySelector('[data-orb-older]').innerText.includes('Take the newer state out first')"));
  await state('map-older-reader', 'scene=map-older-reader', has('[data-orb-older="reads"]'), ['Go on with the service’s state', 'Your answers stay'], async () => { await click('[data-orb-older] summary'); await api.sleep(200); });
  check('map-older-reader: no document to take out', await api.eval(has('[data-orb-older] [data-aut-copy]')), false);
  await click('[data-orb-older-take]'); await api.until("document.querySelector('[data-orb-older]') === null");
  check('map-older-reader: one step, and it goes on', await api.eval(has('[data-orb-older]')), false);

  /* The intervals on the map: a window outside the page's root. */
  const dialog = () => api.eval(`(() => { const m = document.querySelector('.wk-modal'); if (m === null) return null; const small = [...m.querySelectorAll('.orb-choice')].filter((e) => e.getBoundingClientRect().height < 43).length; return [m.querySelector('[data-orb-intervals]')?.dataset.orbIntervals, m.innerText.includes('anew from your answers'), small, m.scrollWidth <= m.clientWidth + 1, (m.innerText.match(/orbisSpacing\\./g) || []).length]; })()`);
  const openIntervals = async (query) => {
    await api.open(query, 300); await api.until(has('.ui-more')); await click('.ui-more'); await api.sleep(200);
    await api.eval("[...document.querySelectorAll('[role^=menuitem]')].find((e) => e.textContent.includes('Repetition intervals')).click()"); await api.until(has('.wk-modal [data-orb-intervals]'));
  };
  await openIntervals('scene=map');
  check('map-spacing: under "More", as the author suggests, with the sentence that all is computed anew', [await dialog(), await api.eval("document.querySelector('[data-orb-interval=author]').checked")], [['default', true, 0, true, 0], true]);
  await click('[data-orb-interval=own]'); await api.until(has('.wk-modal [data-spacing-picker]')); await click('.wk-modal [data-spacing-preset=once]'); await api.sleep(150);
  check('map-spacing: an own choice', [await api.eval('window.__session.spacing.from'), await api.eval('window.__session.spacing.spacing.growth'), await dialog()], ['own', 1000, ['own', true, 0, true, 0]]);
  if (shots !== null) await api.shot(join(shots, 'map-spacing.png'));
  await click('[data-orb-interval=author]'); await api.sleep(150);
  check('map-spacing: back to the suggestion', [await api.eval('window.__session.spacing.from'), await api.eval(has('.wk-modal [data-spacing-picker]'))], ['default', false]);
  await openIntervals('scene=map&spacing=' + encodeURIComponent('{"first":86400000,"growth":5,"locked":true}'));
  check('map-spacing: fixed by the author: said, nothing to choose', await api.eval("[document.querySelector('[data-orb-intervals]').dataset.orbIntervals, document.querySelector('.wk-modal').innerText.includes('Lighter'), document.querySelectorAll('.wk-modal input').length]"), ['locked', true, 0]);

  await state('author-towers', 'scene=author&at=towers', has('[data-aut-found]'), ['Inertia', 'Friction', 'Map']);
  await state('author-tower', 'scene=author&at=tower', has('[data-aut-question]'), ['Computed by the app', 'Entrances', 'Tests:', 'Download']);
  await state('author-layers', 'scene=author&at=layers', has('[data-aut-new-layer]'), ['this world is a base', 'New layer on this world']);
  await state('author-export', 'scene=author&at=export', has('[data-aut-copy]'), ['The world', 'A region', 'A tower'], async () => { await click('[data-aut-copy]'); await api.sleep(300); });
  await state('author-imports', 'scene=author&at=imports', has('[data-aut-undo]'), ['Take back']);
  await state('author-ai', 'scene=author&at=ai', has('[data-aut-prompt]'), ['never calls an AI', 'Copy the text for an AI'], async () => { await click('[data-aut-prompt]'); await api.sleep(300); });
  await state('author-base', 'scene=author-base', has('[data-aut-main]'), ['has changed', 'Check what changed']);
  await state('author-base-check', 'scene=author-base&at=base', has('[data-aut-checked]'), ['Marked as checked.'], async () => { await click('[data-aut-checked]'); await api.sleep(1200); });
  await state('author-import', 'scene=author&at=import', has('[data-aut-text]'), ['Paste your JSON here', 'Read it']);

  await api.size(320, 640, true);
  await state('narrow-pl-import', 'scene=orbis-changes&lang=pl&mode=dark', has('[data-imp-save]'), ['Zapisz wszystko']);
  await state('narrow-de-overview', 'scene=author&lang=de&mode=dark', has('[data-aut-main]'), ['Änderungen importieren']);
  await state('narrow-pl-tower', 'scene=author&at=tower&lang=pl', has('[data-aut-question]'), ['Wejścia']);
  await api.size(1100, 800, false);
  await state('wide-import', 'scene=orbis-new', has('[data-imp-save]'), ['Save everything']);
  await state('wide-tower', 'scene=author&at=tower', has('[data-aut-question]'), ['Question groups']);
} finally {
  api.close();
}
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
