/**
 * 2026-12-06 — DIE ABSCHRIFTEN FÜR AI UND EIN IMPORT NACH DEM LÖSCHEN, nachgemessen (ohne Dienst, ohne Browser):
 *
 *   1. Ein neuer Behälter bekommt seine Abschrift: ein Teil ohne Abschrift (madeFrom null) muss gebaut werden; nach einem
 *      Import im Skryptorium wird sofort aufgefrischt (`refreshAiNow`) — nicht erst nach der Ruhe.
 *   2. Die Fassung des Inhalts: eine Abschrift ohne oder mit älterer Fassung ist alt (entsteht von selbst neu); die
 *      Gestalt einer Abschrift (Bücher, Skryptorium mit Werk, Baza) ist vermessen — ändert sie sich, muss
 *      SNAPSHOT_FORMAT steigen (`node scripts/app-ai-snapshot-check.mjs --update-shape` hält die neue Gestalt fest).
 *   3. Was die Ansicht des Werks sagt: „KI sieht den Stand von …", „seither geändert", „ältere Form", „noch nicht gebaut".
 *   4. Gelöschte Einträge und Behälter: ein Import ändert nur Einträge DIESES Behälters — Schlüssel und Kennungen eines
 *      Nachbarn (auch eines eben gelöschten Skryptorium) sind nie „bestehend"; ein gelöschter Behälter verlässt den Tab;
 *      der Schlüssel eines gelöschten Eintrags ist frei.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-ai-snapshot-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { snapshotDoc, SNAPSHOT_VERSION } from '${app}aiAccess/aiSnapshot';
export * as F from '${app}aiAccess/snapshotFormat';
export { partsNeedingBuild } from '${app}aiAccess/aiAccess';
export { aiShownOf, aiTime } from '${app}aiAccess/AiSnapshotState';
export { planLibraryImport } from '${app}library/libraryJson';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { librariesListed } from '${app}library/library';
export { runScriptoriumImport } from '${app}scriptorium/work/workImport';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const U = (n) => `01a00000-0000-7000-8000-${String(n).padStart(12, '0')}`;

try {
  /* == 2. Fassung ==================================================================================== */
  const { F } = m;
  const now = '12.345.2026-12-06T17:31:00Z.2026-12-06T17:00:00Z';
  eq(F.markWithFormat(now), `${now}:f${F.SNAPSHOT_FORMAT}`, 'the stored stand carries the format');
  eq([F.baseMark(`${now}:f7`), F.baseMark(now), F.formatOf(`${now}:f7`), F.formatOf(now), F.formatOf(null)], [now, now, 7, 0, 0], 'stand and format read back (an old stand has format 0)');
  eq(F.snapshotState({ mark: now, madeFrom: null }), 'missing', 'no snapshot: missing');
  eq(F.snapshotState({ mark: now, madeFrom: now }), 'oldFormat', 'a snapshot from before formats (16.11, without stages): old — rebuilt without any edit');
  eq(F.snapshotState({ mark: now, madeFrom: `${now}:f${F.SNAPSHOT_FORMAT - 1}` }), F.SNAPSHOT_FORMAT > 1 ? 'oldFormat' : 'oldFormat', 'an older format: old');
  eq(F.snapshotState({ mark: now, madeFrom: F.markWithFormat(now) }), 'fresh', 'same stand, current format: fresh');
  eq(F.snapshotState({ mark: '13.1.x.y', madeFrom: F.markWithFormat(now) }), 'changed', 'the collection changed since: changed');

  /* == 1. Ein neuer Behälter =========================================================================== */
  const link = (parts, extra = {}) => ({ id: 'a1', ready: true, expired: false, works: true, keySealed: 'k', parts, ...extra });
  const part = (libraryId, madeFrom, madeAt = null) => ({ libraryId, kind: 'writing', mark: now, madeFrom, madeAt, entries: madeFrom === null ? null : 3, bytes: null, fresh: false });
  const list = (accesses, writes = true) => ({ accesses, writes, leads: true, limit: 5, days: [] });
  eq(m.partsNeedingBuild(list([link([part('NEW', null)])]), 'NEW').length, 1, 'a new Scriptorium in an area link (no snapshot yet) is built right away');
  eq(m.partsNeedingBuild(list([link([part('OLD', now)])]), 'OLD').length, 1, 'an old-format snapshot is rebuilt when the collection is opened');
  eq(m.partsNeedingBuild(list([link([part('OK', F.markWithFormat(now))])]), 'OK').length, 0, 'a fresh one is left alone');
  eq(m.partsNeedingBuild(list([link([part('NEW', null)])], false), 'NEW').length, 0, 'someone who only reads builds nothing');
  eq(m.partsNeedingBuild(list([link([part('NEW', null)], { expired: true }), link([part('X', null)])]), 'NEW').length, 0, 'an expired link is not built');

  /* Nach einem Import im Skryptorium: sofort auffrischen. */
  const calls = [];
  const fakeStore = {
    saveAll: async (inputs, say, remove) => { calls.push(['saveAll', inputs.length, remove.length]); },
    saveMany: async () => ({ saved: [], failed: [] }),
    remove: async () => undefined,
    refreshAiNow: async (all) => { calls.push(['refreshAiNow', all ?? false]); return { refreshed: 1, failed: 0 }; }
  };
  const done = await m.runScriptoriumImport(fakeStore, { drafts: [{ id: U(1), kind: 'project', data: { title: 'W' }, existing: false }], lines: [], warnings: [], changes: [], remove: [], updated: 0, unchanged: 0 }, () => undefined);
  eq(calls.map((c) => c[0]), ['saveAll', 'refreshAiNow'], 'an import into the Scriptorium refreshes the AI copy at once (not after 45 s of quiet)');
  ok(done.lines.some((l) => /AI/.test(l)), 'the import report says the AI copy is refreshed');
  fakeStore.refreshAiNow = async () => ({ refreshed: 0, failed: 1, reason: 'offline' });
  const failed = await m.runScriptoriumImport(fakeStore, { drafts: [], lines: [], warnings: [], changes: [], remove: [], updated: 0, unchanged: 0 }, () => undefined);
  ok(failed.warnings.some((w) => w.includes('offline')), 'a failed refresh is reported, not swallowed');

  /* == 3. Was die Ansicht sagt ========================================================================== */
  const at = '2026-12-06T17:31:00Z';
  eq(m.aiShownOf(list([link([part('S', F.markWithFormat(now), at)])]), 'S', undefined), { kind: 'fresh', madeAt: at }, 'fresh: „AI sees the state of 17:31"');
  eq(m.aiShownOf(list([link([part('S', null)])]), 'S', undefined), { kind: 'missing', madeAt: null }, 'not yet built');
  eq(m.aiShownOf(list([link([part('S', F.markWithFormat(now), at)]), { ...link([part('S', null)]), id: 'a2' }]), 'S', undefined).kind, 'missing', 'the worst of all links counts');
  eq(m.aiShownOf(list([link([part('S', null)])]), 'S', { state: 'building', at: 1 }).kind, 'building', 'a build in this tab shows');
  eq(m.aiShownOf(list([link([part('S', null)])]), 'S', { state: 'failed', at: 1, reason: 'x' }), { kind: 'failed', reason: 'x' }, 'a failed build shows its reason');
  eq(m.aiShownOf(list([]), 'S', undefined).kind, 'noLink', 'no link: nothing to say');
  { const today = m.aiTime(at, 'en', new Date('2026-12-06T20:00:00Z')); const other = m.aiTime(at, 'en', new Date('2026-12-09T20:00:00Z')); ok(today.includes(':31') && !/Dec/.test(today) && /Dec/.test(other), 'today: only the time; another day: with the date'); }

  /* == 4. Gelöscht ist fort ============================================================================== */
  /* Ein Speicher mit Nachbarn: das gelöschte Skryptorium „OLD" (noch im Tab) hält @wewnatrz-liturgii und @wl-czesc-2. */
  const oldEntries = [
    { id: U(10), kind: 'project', key: 'wewnatrz-liturgii', data: { title: 'Wewnątrz liturgii' }, libraryId: 'OLD' },
    { id: U(11), kind: 'node', key: 'wl-czesc-2', data: { project: U(10), title: 'Część 2' }, libraryId: 'OLD' }
  ];
  const mine = [];
  const wideStore = {
    get: (id) => mine.find((e) => e.id === id) ?? oldEntries.find((e) => e.id === id),
    byKey: (k) => mine.find((e) => e.key === k) ?? oldEntries.find((e) => e.key === k),
    own: (id) => mine.find((e) => e.id === id),
    ownByKey: (k) => mine.find((e) => e.key === k)
  };
  const doc = { format: 'recreatio/scriptorium', version: 1, entries: [
    { kind: 'project', key: 'wewnatrz-liturgii', data: { title: 'Wewnątrz liturgii' } },
    { kind: 'node', key: 'wl-czesc-2', data: { project: '@wewnatrz-liturgii', title: 'Część 2' } },
    { kind: 'node', id: U(11), data: { project: '@wewnatrz-liturgii', title: 'Część 2 (by id)' } }
  ] };
  const plan = m.planScriptoriumImport(doc, wideStore);
  ok(!('error' in plan), 'the document plans');
  ok(plan.drafts.every((d) => !d.existing), 'keys and ids of another (deleted) Scriptorium are never „existing" — every entry is new here');
  ok(plan.drafts.every((d) => !oldEntries.some((o) => o.id === d.id)), 'no draft takes an id of the other Scriptorium (the save would fail: „belongs to another library")');
  const project = plan.drafts.find((d) => d.kind === 'project');
  eq(plan.drafts.find((d) => d.key === 'wl-czesc-2').data.project, project.id, 'references by key go to the entry of the same document');
  /* Ein Bibliotheks-Import genauso. */
  const libPlan = m.planLibraryImport({ entries: [{ kind: 'work', key: 'dv', data: { title: 'Dei Verbum' } }] }, {
    get: () => undefined, byKey: (k) => (k === 'dv' ? { id: U(20), kind: 'work', key: 'dv', data: {} } : undefined), own: () => undefined, ownByKey: () => undefined
  });
  ok(!libPlan.drafts[0].existing && libPlan.drafts[0].id !== U(20), 'a library import changes only its own entries');
  /* Ohne own (Prüfungen ohne Speicher) wie bisher. */
  const plain = m.planLibraryImport({ entries: [{ kind: 'work', key: 'dv', data: { title: 'Dei Verbum' } }] }, { get: () => undefined, byKey: (k) => (k === 'dv' ? { id: U(20), kind: 'work', key: 'dv', data: {} } : undefined) });
  ok(plain.drafts[0].existing && plain.drafts[0].id === U(20), 'without a store (no own lookups) the match is as before');
  /* Ein gelöschter Behälter verlässt den Tab: was die Liste in einem genannten Bereich nicht mehr nennt, ist fort. */
  eq(m.librariesListed([{ libraryId: 'NEW', areaId: 'A' }], [{ libraryId: 'OLD', areaId: 'A' }, { libraryId: 'NEW', areaId: 'A' }, { libraryId: 'PAGE', areaId: 'B' }]), ['OLD'],
    'a deleted Scriptorium is forgotten in the tab; a collection of an area the list does not name (a page) stays');

  /* == 2b. Die Gestalt — steigt SNAPSHOT_FORMAT, wenn sie sich ändert? ===================================== */
  const store = (libraryId, entries) => ({ libraryId, areaId: 'area', revision: 1, all: () => entries, get: (id) => entries.find((e) => e.id === id), own: (id) => entries.find((e) => e.id === id), byKey: (k) => entries.find((e) => e.key === k), ownByKey: (k) => entries.find((e) => e.key === k) });
  const work = { id: U(30), kind: 'work', key: 'j', data: { title: 'Ewangelia według św. Jana' } };
  const projectE = { id: U(40), kind: 'project', key: 'w', data: { title: 'Dzieło', lang: 'pl', purpose: 'Cel.', levels: [{ name: 'Część' }, { name: 'Rozdział' }],
    passageKinds: [{ key: 'zrodlo', name: 'Ze źródła', source: 'required', sourcePlace: 'yes' }], defaultKind: 'zrodlo', review: 'accepted', thread: [{ id: 'a', by: 'author', text: 'Uwaga', at: '2026-12-06T10:00:00Z' }] } };
  const text = { id: U(41), kind: 'text', data: { project: U(40), title: 'Tekst', body: 'Słowo stało się ciałem.' } };
  const node = { id: U(42), kind: 'node', key: 'n1', updatedAt: '2026-12-06T10:00:00Z', data: { project: U(40), order: 1, title: 'Część 1', purpose: 'Cel', role: 'new', text: U(41), review: 'again',
    passages: [{ id: 'p1', kind: 'zrodlo', at: 'Słowo stało się ciałem.', refs: [{ to: 'source', target: U(30), place: 'J 1,14' }], verdict: 'confirmed', proposal: 'check' }] } };
  /* 2026-12-20 — ein Kazanie in einer Struktur mit Gemeinsamem, sein Wygłoszenie, eine Veröffentlichung. */
  const sermons = [
    { id: U(50), kind: 'project', key: 'r', updatedAt: '2026-12-20T10:00:00Z', data: { title: 'Rekolekcje', projectType: 'retreat', intro: 'Raz.', terms: [{ term: 'dom', kind: 'symbol', says: 'x' }], levels: [{ name: 'Dzień' }], dimensions: [{ key: 'audience', name: 'Słuchacze', values: [{ key: 'adults', name: 'Dorośli' }] }] } },
    { id: U(51), kind: 'node', data: { project: U(50), order: 1, title: 'Dzień 1', split: 'audience', konspekt: 'k', readings: 'Ps 139', materials: [{ id: 'm1', kind: 'link', label: 'Kartka', url: 'https://example.org' }] } },
    { id: U(52), kind: 'node', data: { project: U(50), order: 2, title: 'Dzień 2' } },
    { id: U(53), kind: 'node', data: { project: U(50), parent: U(51), order: 1, variant: 'adults', text: U(54) } },
    { id: U(54), kind: 'text', key: 'k1', updatedAt: '2026-12-20T10:00:00Z', data: { title: 'Kazanie', date: '2026-03-08', kinds: ['retreat'], topics: ['dom'], about: [U(30)], konspekt: 'k', occasion: 'o', place: 'p', materials: [{ id: 'm1', label: 'x' }], parallels: [{ id: 'p1', ref: U(41) }], aiUnchecked: 'yes', aiFields: 'konspekt' } },
    { id: U(55), kind: 'delivery', updatedAt: '2026-12-20T10:00:00Z', data: { texts: [U(54)], date: '2026-03-08', occasion: 'o', audio: 'https://example.org/a.mp3', transcript: 'a b', corrections: [{ id: 'c1', was: 'x', right: 'y', proposed: 'yes' }] } },
    { id: U(56), kind: 'publication', data: { of: 'text', source: U(54), title: 'Kazanie', publishedAt: '2026-12-20T10:00:00Z' } }
  ];
  const parts = [
    { store: store('L', [work]), kind: 'books', name: 'Źródła' },
    { store: store('S', [projectE, text, node, ...sermons]), kind: 'writing', name: 'Skryptorium' }
  ];
  const shapeOf = (value, path = '', out = new Set()) => {
    if (Array.isArray(value)) { for (const v of value) shapeOf(v, `${path}[]`, out); return out; }
    if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        /* Daten der Einträge sind die Felder der Arten (beschrieben in kinds) — nicht die Gestalt der Abschrift. */
        if (k === 'data' && path.endsWith('entries[]')) { out.add(`${path}.data`); continue; }
        out.add(`${path}.${k}`);
        shapeOf(v, `${path}.${k}`, out);
      }
    }
    return out;
  };
  const hash = (doc) => createHash('sha256').update([...shapeOf(doc)].sort().join('\n')).digest('hex').slice(0, 16);
  const shape = { books: hash(m.snapshotDoc(parts, 'L', 'now')), writing: hash(m.snapshotDoc(parts, 'S', 'now')) };
  const writing = m.snapshotDoc(parts, 'S', 'now');
  ok(Array.isArray(writing.works) && writing.works.length === 2, 'the Scriptorium snapshot carries the work (nodes, stages, notes)');
  eq([writing.sermons.sermons.length, writing.sermons.structures.length, writing.sermons.published.length, writing.entries.some((e) => e.kind === 'publication')], [1, 1, 1, false], 'the Scriptorium snapshot carries the sermons (get_sermons); a public edition is not an entry to propose on');
  const file = join(process.cwd(), 'scripts', 'ai-snapshot-shape.json');
  const stored = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
  if (process.argv.includes('--update-shape')) {
    await writeFile(file, `${JSON.stringify({ format: F.SNAPSHOT_FORMAT, shape }, null, 2)}\n`);
    console.log(`shape recorded for format ${F.SNAPSHOT_FORMAT}`);
  } else {
    ok(stored.format === F.SNAPSHOT_FORMAT, `the recorded shape belongs to SNAPSHOT_FORMAT ${F.SNAPSHOT_FORMAT} (after raising it: node scripts/app-ai-snapshot-check.mjs --update-shape)`);
    eq(shape, stored.shape, 'the shape of the snapshots is unchanged for this format — if it changed on purpose, raise SNAPSHOT_FORMAT in aiAccess/snapshotFormat.ts (so every old copy is rebuilt) and record the shape with --update-shape');
  }

  console.log(`AI snapshots: ${checks} checks passed.`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
