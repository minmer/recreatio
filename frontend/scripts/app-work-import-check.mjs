/**
 * 2026-12-06 (C49) — EIN IMPORT FÜR BEIDE TEILE EINES WERKS und DIE ABSCHRIFT FÜR DIE KI, nachgemessen (documentation/WORK.md →
 * „Scriptorium and Cogita"). Ohne Browser und ohne Dienst: ein Skryptorium und eine Baza wiedzy im Speicher (`MemoryStore`).
 *
 *   1. Ein Dokument `recreatio/scriptorium` mit dem Abschnitt `knowledge`: EIN Plan — die neuen Einträge in der Baza des Werks,
 *      ihre `@name` in Marken und Verweisen der Abschnitte schon als Kennungen; eine Liste in der Vorschau.
 *   2. Die Baza: genannt (Kennung, handle, Name), sonst die erste des Projekts; unbekannt / keine → ein Fehler in Worten.
 *   3. Speichern: zuerst das Wissen, dann das Skryptorium; scheitert das Wissen, ist nichts gespeichert; scheitert danach das
 *      Skryptorium, sagt der Fehler, dass das Wissen gespeichert ist. Ein zweiter Import findet bleibende Namen wieder.
 *   4. Ohne Abschnitt: genau der Import des Skryptorium wie bisher; "wholeWorld" wird nie übernommen.
 *   5. Die Prüfung ohne App (`check_import` "scriptorium"): beide Teile, mit dem Satz, wogegen geprüft wurde.
 *   6. Die Abschrift für die KI (`workBrief.ts`): Arten der Abschnitte, Abschnitte je Knoten, Quellen aufgelöst (ein Zitat → sein
 *      Werk und seine Stelle), Stand und nächster Schritt, Kernwortschatz.
 *
 *   node scripts/app-work-import-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-work-import-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as CI from '${app}scriptorium/work/combinedImport';
export { runScriptoriumImport } from '${app}scriptorium/work/workImport';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export { workBrief } from '${app}scriptorium/work/workBrief';
export { NODE_STATES } from '${app}scriptorium/work/workProgress';
export { GUIDE_ACTIONS } from '${app}scriptorium/work/workGuide';
export { MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { planImport, applyImport } from '${app}cogita/json';
export { checkImport } from '${app}importCheck/registry';
export { t } from '${app}core/i18n';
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
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { CI, runScriptoriumImport, planScriptoriumImport, workBrief, NODE_STATES, GUIDE_ACTIONS, MemoryStore, CogitaLibrary, planImport, applyImport, checkImport, t } = M;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };
const schema = JSON.parse(await readFile('../templates/cogita/dzielo.json', 'utf8'));

/* -- Die Welt im Speicher: eine Baza wiedzy mit den Arten eines Werks, ein Skryptorium mit einem Werk ------------------ */
async function knowledgeBase(id = 'kb-dzielo', handle = 'ksiega-wiedza') {
  const store = new MemoryStore(id, 'obszar');
  const lib = new CogitaLibrary(store, true);
  const plan = planImport(lib, schema);
  assert.ok(!('error' in plan), 'schema plans');
  await applyImport(lib, plan, () => undefined);
  await lib.saveSettings({ handle, purpose: 'work' });
  return { store, lib };
}
async function scriptorium(bases) {
  const store = new MemoryStore('scr-1', 'obszar');
  const project = await store.save({ kind: 'project', key: 'ksiega', data: {
    title: 'Księga', projectType: 'book', lang: 'pl', knowledge: bases.map((b) => ({ base: b })),
    passageKinds: [{ key: 'zrodlo', name: 'Ze źródła', source: 'required', sourcePlace: 'yes' }, { key: 'wlasne', name: 'Własne', source: 'none' }], defaultKind: 'wlasne'
  } });
  return { store, project };
}
const docFor = (projectId, section) => ({
  format: 'recreatio/scriptorium', version: 1,
  ...(section === undefined ? {} : { knowledge: section }),
  entries: [{ kind: 'node', key: 'r1', data: {
    project: projectId, title: 'Rozdział 1', order: 1, purpose: 'Czytelnik rozumie anamnezę.',
    marks: [{ entry: '@ksiega/anamneza', role: 'intro', how: 'story' }, { entry: '@pascha', role: 'use' }],
    passages: [{ id: 'ps1', kind: 'wlasne', at: 'Pamięć, która uobecnia.', refs: [{ to: 'entry', target: '@ksiega/anamneza' }, { to: 'entry', target: '@pascha' }] }]
  } }]
});
const SECTION = { entities: [
  { ref: '@ksiega/anamneza', kind: 'Termin', data: { termin: 'anamneza', definicja: 'Pamięć, która uobecnia.' } },
  { ref: '@pascha', kind: 'Termin', data: { termin: 'Pascha' } }
] };
const ctxFor = (...libs) => ({ bases: () => libs.map(([lib, name]) => CI.candidateOf(lib, name)) });

/* == 1. Ein Plan für beide Teile =========================================================================== */
{
  const kb = await knowledgeBase();
  const other = await knowledgeBase('kb-inna', 'inna');
  const { store, project } = await scriptorium(['kb-dzielo']);
  const plan = CI.planCombinedImport(docFor(project.id, SECTION), store, ctxFor([other.lib, 'Inna'], [kb.lib, 'Wiedza księgi']));
  ok(!('error' in plan), `combined: plans (${plan.error ?? ''})`);
  ok(plan.knowledge.lib === kb.lib && plan.knowledge.plan.entities.filter((e) => e.isNew).length === 2, 'combined: the project\'s knowledge base gets two new entries');
  const anamneza = plan.knowledge.refs.get('ksiega/anamneza');
  const pascha = plan.knowledge.refs.get('pascha');
  ok(anamneza !== undefined && pascha !== undefined && plan.knowledge.plan.entities.some((e) => e.id === anamneza), 'combined: the names of the section are known with their new ids');
  const node = plan.drafts.find((d) => d.kind === 'node');
  eq(node.data.marks.map((m) => m.entry), [anamneza, pascha], 'combined: marks name the new entries by their id');
  eq(node.data.passages[0].refs.map((r) => r.target), [anamneza, pascha], 'combined: passage refs to entries of the section become ids');
  ok(plan.lines[0].includes('Wiedza księgi') && plan.lines.some((l) => l === t('workImport.scriptoriumHead')), 'combined: one preview list, the knowledge base first, then the Scriptorium');
  ok(plan.warnings.some((w) => w.includes('@pascha')) && !plan.warnings.some((w) => w.includes('@ksiega/anamneza')), 'combined: a short name is warned about (a repeated import would duplicate it), a lasting one not');
  ok(!plan.warnings.some((w) => /nie znaleziono|nieznan/i.test(w) && w.includes('anamneza')), 'combined: no unresolved reference');

  /* 2. Die Baza: genannt, unbekannt, keine. */
  const byHandle = CI.planCombinedImport(docFor(project.id, { ...SECTION, base: '@@inna' }), store, ctxFor([kb.lib, 'Wiedza księgi'], [other.lib, 'Inna']));
  const byName = CI.planCombinedImport(docFor(project.id, { ...SECTION, base: 'Inna' }), store, ctxFor([kb.lib, 'Wiedza księgi'], [other.lib, 'Inna']));
  const byId = CI.planCombinedImport(docFor(project.id, { ...SECTION, base: 'kb-inna' }), store, ctxFor([kb.lib, 'Wiedza księgi'], [other.lib, 'Inna']));
  ok(byHandle.knowledge.lib === other.lib && byName.knowledge.lib === other.lib && byId.knowledge.lib === other.lib, 'base: named by handle, name or id');
  const unknown = CI.planCombinedImport(docFor(project.id, { ...SECTION, base: 'nigdzie' }), store, ctxFor([kb.lib, 'Wiedza księgi']));
  ok('error' in unknown && unknown.error.includes('nigdzie') && unknown.error.includes('ksiega-wiedza'), 'base: an unknown one is an error naming the open ones');
  const bare = await scriptorium([]);
  const none = CI.planCombinedImport(docFor(bare.project.id, SECTION), bare.store, ctxFor([kb.lib, 'Wiedza księgi']));
  ok('error' in none && none.error.includes(t('workImport.noProjectBase')), 'base: a work without a knowledge base and no "base" is an error in words');

  /* 4. Ohne Abschnitt: der Import des Skryptorium wie bisher; "wholeWorld" nie. */
  const plain = CI.planCombinedImport(docFor(project.id), store, ctxFor([kb.lib, 'Wiedza księgi']));
  const direct = planScriptoriumImport(docFor(project.id), store, {});
  eq(plain.lines, direct.lines, 'separate: a document without knowledge plans exactly like the Scriptorium import');
  ok(plain.knowledge === undefined, 'separate: no knowledge part');
  const whole = CI.planCombinedImport(docFor(project.id, { ...SECTION, wholeWorld: true }), store, ctxFor([kb.lib, 'Wiedza księgi']));
  ok(whole.warnings.includes(t('workImport.wholeWorldDropped')) && (whole.knowledge.plan.removals ?? []).length === 0, 'separate: wholeWorld is dropped with a warning — nothing of the base is deleted');

  /* 3. Speichern: zuerst das Wissen, dann das Skryptorium. */
  const saved = await runScriptoriumImport(store, plan, () => undefined);
  ok(kb.lib.entity(anamneza) !== undefined && kb.lib.entity(pascha) !== undefined, 'save: the knowledge entries are in the base under the planned ids');
  const savedNode = store.all().find((e) => e.kind === 'node');
  eq(savedNode.data.marks.map((m) => m.entry), [anamneza, pascha], 'save: the node points at them');
  ok(saved.lines[0] === t('workImport.knowledgeSaved', { base: 'Wiedza księgi' }) && saved.lines.includes(t('workImport.scriptoriumSaved')), 'save: the report names both parts');
  const again = CI.planCombinedImport(docFor(project.id, SECTION), store, ctxFor([kb.lib, 'Wiedza księgi']));
  ok(again.knowledge.refs.get('ksiega/anamneza') === anamneza && !again.knowledge.plan.entities.find((e) => e.id === anamneza).isNew, 'save: a repeated import finds the lasting name again');
  ok(again.knowledge.plan.entities.find((e) => e.id === again.knowledge.refs.get('pascha')).isNew, 'save: … and the short name is new again (as the warning said)');

  /* Scheitert das Wissen: nichts gespeichert. */
  const kb2 = await knowledgeBase('kb-2', 'drugi');
  const s2 = await scriptorium(['kb-2']);
  const before = s2.store.all().length;
  const plan2 = CI.planCombinedImport(docFor(s2.project.id, SECTION), s2.store, ctxFor([kb2.lib, 'Druga']));
  kb2.store.failWith = 'serwer odmówił';
  let err = '';
  try { await runScriptoriumImport(s2.store, plan2, () => undefined); } catch (e) { err = e.message; }
  ok(err.startsWith(t('workImport.nothingSaved', { reason: '' }).trim()) && err.includes('serwer odmówił') && s2.store.all().length === before, 'fail: the knowledge base fails → nothing of the Scriptorium is saved, the reason is named');

  /* Scheitert danach das Skryptorium: das Wissen ist gespeichert, und genau das steht da. */
  const kb3 = await knowledgeBase('kb-3', 'trzeci');
  const s3 = await scriptorium(['kb-3']);
  const plan3 = CI.planCombinedImport(docFor(s3.project.id, SECTION), s3.store, ctxFor([kb3.lib, 'Trzecia']));
  const refused = () => Promise.reject(new Error('brak miejsca'));
  s3.store.saveAll = refused;
  s3.store.saveMany = refused;
  err = '';
  try { await runScriptoriumImport(s3.store, plan3, () => undefined); } catch (e) { err = e.message; }
  ok(err.includes('Trzecia') && err.includes('brak miejsca') && err.includes('JEST') && kb3.lib.entity(plan3.knowledge.refs.get('ksiega/anamneza')) !== undefined,
    'fail: the Scriptorium fails after the knowledge → the knowledge base is saved and the message says so');
}

/* == 5. Die Prüfung ohne App ================================================================================ */
{
  const doc = docFor('p-nowy', { kinds: schema.kinds, entities: SECTION.entities });
  const checked = await checkImport('scriptorium', doc);
  ok(checked.ok, `check: no error (${checked.messages.map((m) => m.text).join(" | ")})`);
  ok(checked.changes[0].startsWith(t('workImport.knowledgeHead', { base: '', created: 2, changed: 0, kinds: 0, docs: 0 }).split('„')[0]) && checked.changes.includes(t('workImport.scriptoriumHead')) && checked.note.includes(t('importCheck.combinedEmpty')), 'check: both parts planned, the note says the knowledge was checked against an empty base');
  const plainCheck = await checkImport('scriptorium', docFor('p-nowy'));
  ok(!plainCheck.note.includes(t('importCheck.combinedEmpty')), 'check: a plain Scriptorium document is checked as before');
  /* Die Vorlagen eines Werks (Format `work-template`; die fertigen als `example-work-<key>`, wenn ihre Dateien da sind). */
  let ready = [];
  try { ready = (await readdir('../templates/scriptorium')).filter((n) => n.endsWith('.json')); } catch { ready = []; }
  for (const name of ready) {
    const r = await checkImport(`example-work-${name.replace(/\.json$/, '')}`, JSON.parse(await readFile(`../templates/scriptorium/${name}`, 'utf8')));
    ok(r.ok && r.format === 'work-template' && r.changes.length === 1, `check: the ready template ${name} reads as a work template (${r.messages.map((m) => m.text).join(' | ')})`);
  }
  const broken = await checkImport('work-template', { format: 'recreatio/work-template', version: 1, name: 'X', levels: [{}] });
  ok(!broken.ok && broken.messages.length === 1, 'check: a broken work template is one error');
}

/* == 6. Die Abschrift für die KI ============================================================================ */
{
  const kb = await knowledgeBase('kb-b', 'b');
  const { store, project } = await scriptorium(['kb-b']);
  const work = await store.save({ kind: 'work', key: 'ratzinger', data: { title: 'Duch liturgii' } });
  const quote = await store.save({ kind: 'quote', key: 'cyt', data: { text: 'Liturgia jest…', work: work.id, locator: 's. 54' } });
  await store.save({ kind: 'project', id: project.id, key: 'ksiega', data: { ...project.data, sources: [{ source: '@ratzinger', locator: '', note: '' }], marks: [{ entry: '@ksiega/anamneza', role: 'intro' }] } });
  const node = await store.save({ kind: 'node', key: 'r1', data: {
    project: project.id, title: 'Rozdział 1', order: 1, purpose: 'Cel.',
    passages: [{ id: 'ps1', kind: 'zrodlo', at: 'Liturgia jest…', refs: [{ to: 'source', target: '@cyt' }], proposal: 'confirmed', proposalNote: 'Zgadza się.' },
      { id: 'ps2', kind: 'zrodlo', plan: 'yes', says: 'Ratzinger o kosmosie.', refs: [{ to: 'source', target: '@ratzinger', place: 's. 20' }] }]
  } });
  const look = { all: () => store.all(), get: (id) => store.get(id), byKey: (key) => store.byKey(key) };
  const brief = workBrief(store.get(project.id), look);
  ok(brief.passageKinds.map((k) => k.key).join() === 'zrodlo,wlasne' && brief.defaultKind === 'wlasne', 'brief: the passage kinds of the work and the default kind');
  const bn = brief.nodes.find((n) => n.id === node.id);
  ok(bn.passages.length === 2 && bn.passages[0].proposal === 'confirmed' && bn.passages[1].plan === true && bn.passages[0].at === 'Liturgia jest…', 'brief: the passages of a node with anchor, plan and proposal');
  ok(brief.sourceIndex['@cyt'].work === work.id && brief.sourceIndex['@cyt'].locator === 's. 54' && brief.sourceIndex['@ratzinger'].id === work.id,
    'brief: sources resolved — a quote to its work and place, a work to itself');
  ok(brief.sources[0].source === '@ratzinger' && brief.wholeMarks[0].role === 'intro', 'brief: the sources and the core vocabulary of the whole');
  ok(brief.progress !== undefined && NODE_STATES.every((s) => typeof brief.progress.counts[s] === 'number'), 'brief: the counts per node state');
  ok(brief.guide !== undefined && GUIDE_ACTIONS.includes(brief.guide.next.action), 'brief: the guide\'s next step');
  ok(bn.state === undefined || NODE_STATES.includes(bn.state), 'brief: the state at the node (when the progress knows it)');
  void kb;
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-work-import-check: ${checks} checks passed.`);
