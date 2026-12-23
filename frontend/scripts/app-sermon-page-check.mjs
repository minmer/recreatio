/**
 * 2026-12-23 — THE ONE SERMON PAGE (scriptorium/sermons/page/), without browser and without service, on the owner's sermon of
 * 7 June 2026 („Pozłacani czy ze złota", `templates/sermons/tafla-2026-06-07.json`: one plan of 17 points, two deliveries):
 *
 *   point at a time     11.00 at 6:30 → z2a (said late), 12.30 at 6:30 → z4a; z6 has no stretch in 11.00 (skipped)
 *   per point           which deliveries said it, when, in which spoken place; ▶ per delivery for exactly its stretch; moved points
 *   views keep a point  sermonPath ↔ readSermonTrail for all four views with point and delivery; a moment rides as `?t=`
 *   article             `{point=z3}` paragraphs, following paragraphs keep the point, fenced blocks stay whole
 *   drawn               the workspace page (Plan view) and the public page (views under the player; transcript with corrections)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-page-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as SM from '${S}sermonModel';
export * as PR from '${S}proposals';
export * as PU from '${S}publish';
export * as RO from '${S}room';
export * as MO from '${S}modes';
export * as BL from '${S}blocks';
export * as PM from '${S}page/pageModel';
export { SermonView } from '${S}page/SermonView';
export { SermonPage } from '${S}SermonPage';
export { parsePath } from '${app}routes';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { entryTitle } from '${app}library/libraryKinds';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { SM, PR, PU, RO, MO, BL, PM } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

function storeOf(libraryId) {
  const list = [];
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k),
    get: (id) => list.find((e) => e.id === id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs) => {
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const html = (element) => X.renderToStaticMarkup(element);
const secs = (m, s) => m * 60 + s;

try {
  const doc = JSON.parse(await readFile(join(process.cwd(), '../templates/sermons/tafla-2026-06-07.json'), 'utf8'));
  const mine = storeOf('MINE');
  const plan = X.planScriptoriumImport(doc, mine);
  ok(!('error' in plan), `the 7 June document plans (${plan.error ?? ''})`);
  mine.put(plan.drafts);
  mine.put(mine.list.filter((e) => PR.uncheckedCount(e.kind, e.data) > 0).map((e) => ({ id: e.id, kind: e.kind, data: { ...e.data, ...PR.checkedPatch(e.kind, e.data) } })));
  const text = mine.byKey('kazanie-2026-06-07');
  const sermon = SM.sermonOf(text, mine);
  eq(sermon.deliveries.length, 2, '7 June: two deliveries of one sermon');
  const flat = BL.flatPlan(text, mine, { keepSkipped: true });
  eq(flat.length, 17, '7 June: one plan with 17 points');
  const order = flat.map((p) => p.id);
  const dels = sermon.deliveries.map((d) => PM.deliveryAt(d, order));
  const d11 = dels.find((d) => d.delivery.data.occasion === 'Msza 11.00');
  const d1230 = dels.find((d) => d.delivery.data.occasion === 'Msza 12.30');
  ok(d11 !== undefined && d1230 !== undefined, '7 June: 11.00 and 12.30 are there');

  /* == the point at a time ======================================================================================= */
  eq(PM.pointNow(d11, secs(6, 30)), 'z2a', '11.00 at 6:30: z2a („Łaska przenika do głębi", said only at 6:23)');
  eq(PM.pointNow(d1230, secs(6, 30)), 'z4a', '12.30 at 6:30: z4a (Słowo after Ćwiczenie)');
  eq(PM.pointNow(d11, secs(0, 5)), null, '11.00 before the first point: no point');
  eq(PM.pointNow(d11, secs(8, 0)), 'z11', '11.00 at 8:00: the last point');
  eq(d11.byPoint.get('z6'), undefined, 'z6 has no stretch in 11.00');
  eq([d1230.byPoint.get('z6').from, d1230.byPoint.get('z6').to], [secs(4, 20), secs(4, 50)], 'z6 in 12.30: exactly 4:20–4:50');
  eq(d11.byPoint.get('z11').to, secs(8, 10), 'the last stretch ends with the recording (8:10)');
  eq(d11.byPoint.get('z2a').n, 12, '11.00: z2a is the 12th point said');

  /* == per point: which deliveries, when, in which order ============================================================ */
  const rows = PM.pointRows(flat, dels);
  const row = (id) => rows.find((r) => r.point.id === id);
  const cellOf = (r, d) => r.cells.find((c) => c.delivery === d.delivery.id);
  eq(PM.saidIn(row('z6')).map((c) => c.delivery), [d1230.delivery.id], 'card z6: ▶ for 12.30 only');
  eq([cellOf(row('z6'), d11).state, cellOf(row('z6'), d11).stretch], ['skipped', null], 'card z6: „pominięte" for 11.00, no ▶');
  eq(PM.saidIn(row('z2a')).map((c) => [c.delivery, c.stretch.from]), [[d11.delivery.id, secs(6, 23)], [d1230.delivery.id, secs(1, 50)]].sort((a, b) => sermon.deliveries.findIndex((x) => x.id === a[0]) - sermon.deliveries.findIndex((x) => x.id === b[0])), 'z2a: both deliveries, each with its minute');
  eq(cellOf(row('z3a'), d11).state, 'short', 'z3a: only touched in 11.00');
  ok(d11.moved.has('z2a') && !d11.moved.has('z3'), '11.00: z2a was moved, the rest kept the plan order');
  ok(d1230.moved.has('z4') && d1230.moved.has('z4a') && !d1230.moved.has('z5'), '12.30: Słowo (z4, z4a) moved after Ćwiczenie');
  ok(d1230.moved.has('z9') !== d1230.moved.has('z10'), '12.30: Matthew and the confession swapped — one of them counts as moved');
  eq(rows.map((r) => r.number).slice(0, 4), ['1', '1.1', '2', '2.1'], 'points are numbered as on the pulpit');
  ok(PM.excerptOf(d11.segments, d11.byPoint.get('z2a')).startsWith('Łaska przenika'), 'the panel shows the transcript excerpt of the stretch');
  eq(PM.segmentPoints(d11.segments, d11.stretches).slice(0, 3), ['z1', 'z1a', 'z2'], 'transcript: the point of each paragraph');
  eq(PM.segmentAt(d11.segments, secs(6, 30)), 7, 'transcript: at 6:30 the paragraph of 6:23 sounds');

  /* == the four views keep the point (and the delivery) ============================================================= */
  const trailOf = (href) => { const a = X.parsePath(href); return a.tail.slice(a.tail.indexOf('kazania') + 1); };
  for (const view of MO.SERMON_VIEWS) {
    const href = MO.sermonPath('MINE', text.id, view, 'z5/t3', d1230.delivery.id);
    eq(MO.readSermonTrail(trailOf(href)), { kind: 'sermon', id: text.id, view, point: 'z5/t3', delivery: d1230.delivery.id }, `view ${view}: point and delivery stay in the address`);
  }
  eq(MO.readSermonTrail(trailOf(MO.sermonPath('MINE', text.id, null, 'z2a'))), { kind: 'sermon', id: text.id, view: null, point: 'z2a', delivery: null }, 'a point without a view');
  const moment = PM.withMoment(MO.sermonPath('MINE', text.id, 'transkrypt', null, d11.delivery.id), 383);
  eq([PM.momentInHash(moment), MO.readSermonTrail(trailOf(moment)).view, MO.readSermonTrail(trailOf(moment)).delivery], [383, 'transkrypt', d11.delivery.id], 'a search hit: `?t=383` rides after the path');
  eq([PM.momentOf('6:23'), PM.momentOf('383'), PM.momentOf('')], [383, 383, null], 'a moment in seconds or m:ss');
  eq(PM.defaultView(text, sermon.deliveries), 'tafla', 'a sermon with a plan opens on the board');
  eq(PM.defaultView({ ...text, data: { title: 'x' } }, sermon.deliveries), 'transkrypt', 'a recorded sermon without plan never opens on an empty plan');

  /* == the article ================================================================================================ */
  const chunks = PM.articleChunks('## Obraz {strand=obraz}\n\n{point=z1} Kielich na ołtarzu.\n\nDalej o kielichu.\n\n::: pominięte {źródło="@x"}\nTekst\n\npiosenki\n:::\n\n{point=z2} Pozłota.');
  eq(chunks.map((c) => [c.heading, c.point]), [[true, null], [false, 'z1'], [false, 'z1'], [false, 'z1'], [false, 'z2']], 'article: markers give points, following paragraphs keep them');
  eq([chunks[0].markup, chunks[1].markup, chunks[3].markup.split('\n').length], ['## Obraz', 'Kielich na ołtarzu.', 5], 'article: markers are taken off, a fenced block stays whole');

  /* == drawn: the workspace page ==================================================================================== */
  const sermons = SM.sermonsIn(mine);
  const desk = {
    me: { ring: null }, store: mine, library: { libraryId: 'MINE', areaId: 'area', name: 'Moje', writes: true }, sermons, byId: new Map(sermons.map((x) => [x.id, x])),
    structures: [], dayOf: () => null, topics: [], places: [], lens: null, nameOf: () => null, targets: [], target: null, targetStore: null, setTarget: () => undefined,
    publications: new Map(), states: null, save: async () => true, stations: [], blocks: [], texts: mine.all().filter((e) => e.kind === 'text')
  };
  const drawn = html(X.createElement(X.SermonView, { desk, me: desk.me, who: null, textId: text.id, view: 'plan', point: 'z6', delivery: null }));
  const parts = [...drawn.matchAll(/data-sermon-part="([^"]+)"/g)].map((m) => m[1]);
  eq(parts.slice(0, 4), ['konspekt', 'deliveries', 'views', 'plan-view'], 'workspace page: Konspekt (here: in short), deliveries, then the views');
  ok(drawn.includes('data-sermon-view="plan"') && (drawn.match(/data-sermon-stretch=/g) ?? []).length === 16 + 17, 'Plan view: one ▶ per said point and delivery (11.00: 16 of 17, 12.30: 17)');
  ok(drawn.includes(`data-sermon-stretch="${d1230.delivery.id}:260"`) && !drawn.includes(`data-sermon-stretch="${d11.delivery.id}:260"`), 'Plan view: z6 plays 4:20 only in 12.30');
  ok(drawn.includes('data-sermon-panel="z6"') && drawn.includes('pominięte'), 'the chosen point z6 has its panel, „pominięte" for 11.00');
  ok(drawn.includes('↺'), 'Plan view: moved points are visible at a glance');
  const tr = html(X.createElement(X.SermonView, { desk, me: desk.me, who: null, textId: text.id, view: 'transkrypt', point: 'z2a', delivery: d11.delivery.id }));
  ok(tr.includes('data-mark="z2a"') && tr.includes('Łaska przenika'), 'Transkrypt view: plan points stand in the margin where they begin');

  /* == drawn: the public page (the same views, no author layers) ===================================================== */
  const open = storeOf('OPEN');
  const pub = PU.planPublish({ publish: [text.id] }, mine, PU.publicationsIn([open]), () => null, () => null);
  open.put(pub.drafts.map((d) => ({ kind: 'publication', data: PU.publicationData(d, d.files.map((f) => ({ from: f.file, file: f })), '2026-12-02T10:00:00Z') })));
  const room = RO.roomOf([...PU.publicationsIn([open]).values()], null);
  const shown = room.sermons.find((s) => s.id === text.id);
  ok(shown !== undefined, 'public: the sermon is published');
  const ways = { open: () => undefined, filter: () => undefined, delivery: () => undefined };
  const pubHtml = html(X.createElement(X.SermonPage, { sermon: shown, room, openFile: async () => null, ways, prefix: 'x-', view: 'plan', point: 'z6' }));
  ok(pubHtml.includes('data-sermon-view="plan"') && pubHtml.includes('data-sermon-part="plan-view"'), 'public: the same four views (Plan chosen)');
  ok(!pubHtml.includes('Pozłota z natury nie przenika metalu'), 'public: no notes to improve');
  /* the visitor's eyes over the author's data (the preview): with coverage the plan follows the recording */
  const preview = { look: mine, sermons, structures: [], has: (id) => mine.get(id)?.kind === 'text', fileOf: (ref) => ref };
  const preHtml = html(X.createElement(X.SermonPage, { sermon: SM.sermonOf(text, mine), room: preview, openFile: async () => null, ways, prefix: 'x-', view: 'plan', point: 'z6' }));
  ok(preHtml.includes(`data-sermon-stretch="${d1230.delivery.id}:260"`) && !preHtml.includes(`data-sermon-stretch="${d11.delivery.id}:260"`), 'public view: z6 plays only in 12.30');
  ok(!preHtml.includes('Pozłota z natury nie przenika metalu') && !preHtml.includes('data-sermon-proposal'), 'public view: no notes, no proposals');
  const pubParts = [...html(X.createElement(X.SermonPage, { sermon: SM.sermonOf(text, mine), room: preview, openFile: async () => null, ways, prefix: 'x-', deliveryId: d11.delivery.id, view: 'transkrypt' })).matchAll(/data-sermon-part="([^"]+)"/g)].map((m) => m[1]);
  eq(pubParts.slice(0, 2), ['transcript', 'konspekt'], 'public: the views stand right under the player (C56 order: transcript, then Konspekt)');
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`app-sermon-page-check: ${checks} checks passed`);
