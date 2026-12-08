/**
 * 2026-12-06 (C49) — EIN IMPORT FÜR BEIDE TEILE EINES WERKS und DIE ABSCHRIFT FÜR DIE KI, nachgemessen (documentation/WORK.md →
 * „Scriptorium and Cogita"). Ohne Browser und ohne Dienst: ein Skryptorium und eine Baza wiedzy im Speicher (`MemoryStore`).
 *
 *   1. Ein Dokument `recreatio/scriptorium` mit dem Abschnitt `knowledge`: EIN Plan — die neuen Einträge in der Baza des Werks,
 *      ihre `@name` in Marken und Verweisen der Abschnitte schon als Kennungen; eine Liste in der Vorschau.
 *   2. Die Baza: genannt (Kennung, handle, Name), sonst die erste des Projekts; unbekannt / keine → ein Fehler in Worten.
 *   3. Speichern (2026-12-08): beide Teile in EINER Transaktion — scheitert einer, ist von keinem etwas gespeichert. Ein zweiter
 *      Import findet bleibende Namen wieder.
 *   4. Ohne Abschnitt: genau der Import des Skryptorium wie bisher; "wholeWorld" wird nie übernommen.
 *   5. Die Prüfung ohne App (`check_import` "scriptorium"): beide Teile, mit dem Satz, wogegen geprüft wurde.
 *   6. Die Abschrift für die KI (`workBrief.ts`): Arten der Abschnitte, Abschnitte je Knoten, Quellen aufgelöst (ein Zitat → sein
 *      Werk und seine Stelle), Stand und nächster Schritt, Kernwortschatz.
 *   7. (2026-12-08) Die Teile bleiben verbunden: eine Marke ins Leere blockiert; ein gelöschter Eintrag der Baza nimmt Marken,
 *      Verweise und Links des Werks im selben Zapis mit; eine Regel nur für ihn blockiert; ein gelöschter Knoten nimmt die
 *      Verweise der Bazy mit (der des Abschnitts und einer, die aus dem Skryptorium schöpft); von der Baza her (Wiedza) ändert
 *      ein Löschen die Werke mit — oder blockiert, wo das Werk nur lesbar ist.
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
export * as LW from '${app}scriptorium/work/linkedWorks';
export * as LI from '${app}scriptorium/work/linkedImport';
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
const { CI, LW, LI, runScriptoriumImport, planScriptoriumImport, workBrief, NODE_STATES, GUIDE_ACTIONS, MemoryStore, CogitaLibrary, planImport, applyImport, checkImport, t } = M;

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

  /* 3. Speichern: beide Teile in einer Transaktion. */
  const saved = await runScriptoriumImport(store, plan, () => undefined);
  ok(kb.lib.entity(anamneza) !== undefined && kb.lib.entity(pascha) !== undefined, 'save: the knowledge entries are in the base under the planned ids');
  const savedNode = store.all().find((e) => e.kind === 'node');
  eq(savedNode.data.marks.map((m) => m.entry), [anamneza, pascha], 'save: the node points at them');
  ok(saved.lines[0] === t('workImport.savedTogether', { base: 'Wiedza księgi' }) && saved.lines.includes(t('workImport.knowledgeSaved', { base: 'Wiedza księgi' })) && saved.lines.includes(t('workImport.scriptoriumSaved')), 'save: one transaction, the report names both parts');
  ok(store.all().some((e) => e.kind === 'importlog'), 'save: the import log goes with the same save');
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

  /* 2026-12-08 — scheitert das Skryptorium: auch vom Wissen ist nichts gespeichert (eine Transaktion). */
  const kb3 = await knowledgeBase('kb-3', 'trzeci');
  const s3 = await scriptorium(['kb-3']);
  const plan3 = CI.planCombinedImport(docFor(s3.project.id, SECTION), s3.store, ctxFor([kb3.lib, 'Trzecia']));
  const kbBefore = kb3.store.all().length;
  s3.store.failWith = 'brak miejsca';
  err = '';
  try { await runScriptoriumImport(s3.store, plan3, () => undefined); } catch (e) { err = e.message; }
  ok(err.includes('brak miejsca') && kb3.store.all().length === kbBefore && kb3.lib.entity(plan3.knowledge.refs.get('ksiega/anamneza')) === undefined
    && !s3.store.all().some((e) => e.kind === 'node'),
    'fail: the Scriptorium refuses → the knowledge base is NOT saved either (one transaction), the reason is named');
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

/* == 7. Die Teile bleiben verbunden (2026-12-08) ============================================================ */
{
  const kb = await knowledgeBase('kb-l', 'laczone');
  const { store, project } = await scriptorium(['kb-l']);
  const ctx = ctxFor([kb.lib, 'Wiedza']);
  await runScriptoriumImport(store, CI.planCombinedImport(docFor(project.id, SECTION), store, ctx), () => undefined);
  const node = store.all().find((e) => e.kind === 'node');
  const pascha = node.data.marks[1].entry;
  const anamneza = node.data.marks[0].entry;

  /* a) Eine Marke ins Leere: blockiert, nichts gespeichert. */
  const dangling = CI.planCombinedImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'node', key: 'r2', data: {
    project: project.id, title: 'Rozdział 2', order: 2, marks: [{ entry: '@nigdzie/nic', role: 'use' }],
    passages: [{ id: 'ps9', kind: 'wlasne', at: 'x', refs: [{ to: 'entry', target: '@tez/nic' }] }] } }] }, store, ctx);
  ok(dangling.blocked.length === 2 && dangling.warnings[0].includes('@nigdzie/nic') && dangling.warnings.some((w) => w.includes('@tez/nic')), 'linked: a mark and a passage ref into nothing are BLOCKED, named in the preview');
  const nodesBefore = store.all().filter((e) => e.kind === 'node').length;
  let err = '';
  try { await runScriptoriumImport(store, dangling, () => undefined); } catch (e) { err = e.message; }
  ok(err.includes('@nigdzie/nic') && store.all().filter((e) => e.kind === 'node').length === nodesBefore, 'linked: … and nothing is saved');
  const fine = CI.planCombinedImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'node', key: 'r3', data: { project: project.id, title: 'R3', order: 3, marks: [{ entry: '@ksiega/anamneza', role: 'use' }] } }] }, store, ctx);
  ok(fine.blocked.length === 0, 'linked: a mark to an existing entry by its lasting name is fine without a knowledge section');

  /* b) Ein Text mit Links, eine Regel; dann löscht der Abschnitt „pascha": Marken, Verweise, Links gehen im selben Zapis mit. */
  const text = await store.save({ kind: 'text', key: 'r1-text', data: { title: 'Tekst', body: `Wieczerza [[Paschy|@${pascha}|use]] i [[anamneza|@${anamneza}]].` } });
  const rule = await store.save({ kind: 'rule', data: { project: project.id, rule: 'Zawsze z definicją', entity: pascha, weight: 'should' } });
  const removeDoc = { format: 'recreatio/scriptorium', version: 1, knowledge: { base: 'laczone', entities: [{ ref: pascha, remove: true }] }, entries: [] };
  const withRule = CI.planCombinedImport(removeDoc, store, ctx);
  ok(withRule.blocked.length === 1 && withRule.blocked[0].includes('Zawsze z definicją'), 'linked: a rule limited to the deleted entry BLOCKS (it would silently cover the whole work)');
  const removeBoth = { ...removeDoc, entries: [{ kind: 'rule', id: rule.id, remove: true }] };
  const plan = CI.planCombinedImport(removeBoth, store, ctx);
  ok(plan.blocked.length === 0 && plan.lines.some((l) => l === t('workLinked.worksFollow', { count: 2, removed: 1 })), `linked: deleting the rule in the same document unblocks; the preview says what changes with it (${plan.lines.join(' | ')})`);
  await runScriptoriumImport(store, plan, () => undefined);
  ok(kb.lib.entity(pascha) === undefined, 'linked: the entry is deleted');
  const after = store.get(node.id);
  eq(after.data.marks.map((m) => m.entry), [anamneza], 'linked: … its mark is gone from the node in the same save');
  eq(after.data.passages[0].refs.map((r) => r.target), [anamneza], 'linked: … and its passage reference');
  eq(store.get(text.id).data.body, `Wieczerza Paschy i [[anamneza|@${anamneza}]].`, 'linked: … and its link in the text became the bare word, other links stay');
  ok(store.get(rule.id) === undefined, 'linked: the rule is deleted with it');
  const log = store.all().filter((e) => e.kind === 'importlog').pop();
  ok(log.data.changes.some((c) => c.id === node.id && c.change === 'changed' && /marks/.test(c.fields ?? '')), 'linked: the import log names the node changed with it');

  /* c) Ein gelöschter Knoten: die Baza des Abschnitts und eine, die aus dem Skryptorium schöpft, verlieren ihre Verweise. */
  const faza = kb.lib.kinds.find((k) => k.name === 'Faza');
  const r3 = await store.save({ kind: 'node', key: 'r9', data: { project: project.id, title: 'Do usunięcia', order: 9 } });
  await kb.lib.saveBatch([{ sort: 'entity', id: 'faza-1', kinds: [faza.id], data: { nazwa: 'Faza 1', od: r3.id, do: node.id } }]);
  const drawing = await knowledgeBase('kb-z', 'zrodlowa');
  await drawing.lib.saveSettings({ ...drawing.lib.settings(), sources: [{ id: 'scr-1', kind: 'writing', name: 'Skryptorium' }] });
  const fazaZ = drawing.lib.kinds.find((k) => k.name === 'Faza');
  await drawing.lib.saveBatch([{ sort: 'entity', id: 'faza-z', kinds: [fazaZ.id], data: { nazwa: 'Faza Z', od: r3.id } }]);
  const unrelated = await knowledgeBase('kb-u', 'obca');
  await unrelated.lib.saveBatch([{ sort: 'entity', id: 'faza-u', kinds: [unrelated.lib.kinds.find((k) => k.name === 'Faza').id], data: { nazwa: 'Faza U', od: r3.id } }]);
  const ctx3 = ctxFor([kb.lib, 'Wiedza'], [drawing.lib, 'Źródłowa'], [unrelated.lib, 'Obca']);
  const dropNode = CI.planCombinedImport({ format: 'recreatio/scriptorium', version: 1, knowledge: { entities: [{ ref: '@ksiega/nowe', kind: 'Termin', data: { termin: 'nowe' } }] },
    entries: [{ kind: 'node', id: r3.id, remove: true }] }, store, ctx3);
  ok(dropNode.blocked.length === 0 && dropNode.follows.length === 1 && dropNode.follows[0].lib === drawing.lib, 'linked: a base drawing on this Scriptorium changes with it; an unrelated base does not');
  ok(dropNode.knowledge.plan.entities.some((e) => e.id === 'faza-1' && e.data.od === undefined && e.data.do === node.id), 'linked: the section\'s own base changes in its own plan (one entry once in the save)');
  ok(dropNode.warnings.some((w) => w.includes('@ksiega/nowe')), 'linked: a new entry no mark names is warned about');
  await runScriptoriumImport(store, dropNode, () => undefined);
  ok(store.get(r3.id) === undefined && kb.lib.entity('faza-1').data.od === undefined && kb.lib.entity('faza-1').data.do === node.id, 'linked: node deleted, the phase lost only that reference');
  ok(drawing.lib.entity('faza-z').data.od === undefined && unrelated.lib.entity('faza-u').data.od === r3.id, 'linked: the drawing base changed in the same save, the unrelated one not');

  /* d) Alle oder keiner über drei Bibliotheken: verweigert die zweite Baza, bleibt alles. */
  const r4 = await store.save({ kind: 'node', key: 'r10', data: { project: project.id, title: 'Też do usunięcia', order: 10 } });
  await drawing.lib.saveBatch([{ sort: 'entity', id: 'faza-z2', kinds: [fazaZ.id], data: { nazwa: 'Faza Z2', od: r4.id } }]);
  const drop4 = CI.planCombinedImport({ format: 'recreatio/scriptorium', version: 1, entries: [{ kind: 'node', id: r4.id, remove: true }] }, store, ctx3);
  drawing.store.failWith = 'odmowa';
  err = '';
  try { await runScriptoriumImport(store, drop4, () => undefined); } catch (e) { err = e.message; }
  drawing.store.failWith = null;
  ok(err.includes('odmowa') && store.get(r4.id) !== undefined && drawing.lib.entity('faza-z2').data.od === r4.id, 'linked: one library refuses → the node stays and the base stays (one transaction)');

  /* e) Von der Baza her (Wiedza): ein Import, der „anamneza" löscht, ändert das Werk mit. */
  const course = { format: 'recreatio.cogita.course', version: 1, entities: [{ ref: anamneza, remove: true }] };
  const cplan = planImport(kb.lib, course);
  const gone = (cplan.removals ?? []).map((r) => r.id);
  const readOnly = LW.worksFollowing([{ store, name: 'Skryptorium', writes: false }], gone);
  ok(readOnly.parts.length === 0 && readOnly.blocked.length === 1 && readOnly.blocked[0].includes('Skryptorium'), 'from Knowledge: a work you can only read BLOCKS deleting what it uses');
  const follow = LW.worksFollowing([{ store, name: 'Skryptorium', writes: true }], gone);
  ok(follow.parts.length === 1 && follow.blocked.length === 0, 'from Knowledge: a writable work changes with it');
  const done = await applyImport(kb.lib, cplan, () => undefined, follow.parts);
  ok(kb.lib.entity(anamneza) === undefined && (store.get(node.id).data.marks ?? []).length === 0 && done.lines.some((l) => l.includes('Skryptorium')), 'from Knowledge: entry deleted and the work\'s mark gone in the same save');
  eq(store.get(text.id).data.body, 'Wieczerza Paschy i anamneza.', 'from Knowledge: the link became the bare word');

  /* f) Rein: Links. */
  eq(LI.unlinkMarkup('a [[b|@X]] c [[d|@@inna:@x]] \\[[e|@x]] [[f|@y|intro]]', LI.idSet(['x', 'y'])), 'a b c [[d|@@inna:@x]] \\[[e|@x]] f', 'unlink: only links to deleted entries, never other bases or escaped text');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-work-import-check: ${checks} checks passed.`);
