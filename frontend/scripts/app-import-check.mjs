/**
 * 2026-11-03 — DER IMPORT EINES KURSES IN EINE BAZA, DIE ES SCHON GIBT (`cogita/json.ts`, `cogita/importReview.ts`).
 *
 * Der Fehler, den das nachmisst: die Vorschau und das Speichern planten dasselbe Dokument je für sich, und jedes Neue
 * bekam jedes Mal eine neue Kennung. Was die Durchsicht als angenommen vermerkt hatte, fand das Speichern nicht wieder:
 * ein neuer Rodzaj und seine Einträge fielen STILL weg, während die angenommenen Änderungen an Bestehendem (ein Feld,
 * das auf den neuen Rodzaj zeigt; die Gruppe eines Widok) auf Kennungen zeigten, die nie gespeichert wurden.
 *
 * Hier geht ein Kurs denselben Weg wie in der App (Vorschau → Durchsicht → „Przyjmij wszystkie" → „Zapisz przyjęte"):
 * ein neuer Rodzaj, neue Einträge davon, ein neues Verweisfeld eines bestehenden Rodzaj auf ihn, Werte an bestehenden
 * Einträgen und ein Widok, gruppiert nach dem neuen Rodzaj. Danach muss alles da sein, mit den Kennungen der Vorschau,
 * und derselbe Kurs ein zweites Mal sagt: nichts Neues, nichts zu ändern. Dazu: alle oder keiner (ein Zapis, den der
 * Dienst ablehnt, lässt nichts zurück), kein Verweis ins Leere (blockiert, je Element und Feld), und die Reparatur
 * dessen, was der alte Fehler hinterliess. 2026-11-03 — dazu ÄNDERN UND LÖSCHEN AN DER KENNUNG (6): nur genannte Felder,
 * Löschungen beim Namen und abwählbar, Verweise darauf herausgenommen oder blockiert, Anlegen und Löschen in einem Zapis,
 * die Geschichte der Lernenden bleibt heil, eine Datei von ~4 MB. 2026-12-25 (package 2) — §10: a whole world over the old one
 * keeps what texts point at unless ticked, names the Scriptoria it did not look at, and counts again when one opens.
 * 2026-12-26 (COGITA-ORDER C) — „Przyjmij wszystkie" is gone: a plain change is on, what deletes or turns something waits (`Decisions.open`);
 * `decide(null)` leaves out what waits. The page itself: `app-import-page-check.mjs`.
 *
 *   node scripts/app-import-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-import-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { applyImport, exportCourse, importProblems, ImportBlocked, planImport, WHOLE_WORLD_DOCS } from '${app}cogita/json';
export { saveParts, SAVE_PART_CHARS, SAVE_PART_ITEMS } from '${app}library/library';
export { changesOf, changeSummary, decidedPlan, defaultDecisions, importSession, settled } from '${app}cogita/importReview';
export { importTexts, loadImportTexts } from '${app}cogita/importTexts';
export { storeOf } from '${app}library/libraryStore';
export { openLibraries } from '${app}library/library';
export { CogitaLibrary } from '${app}cogita/store';
export { readView } from '${app}cogita/views';
export { gaugeFromMarks } from '${app}cogita/knowing';
export { knowStats } from '${app}cogita/knowStats';
export { answerIndex } from '${app}cogita/measures';
export { landscapeInput, landscapeState } from '${app}cogita/landscapeData';
export { LandscapeEngine } from '${app}cogita/landscape';
export { feedbackForAi, feedbackOf } from '${app}cogita/feedback';
`);
await build({
  entryPoints: { entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const A = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, ok, detail) => check(name, ok === true ? true : { failed: true, detail }, true);

/* -- Die Baza, wie sie vor dem Import dasteht ------------------------------------------------------------------------ */

const TEMAT = {
  ref: '@kurs/temat', name: 'Temat nauki', label: '{nazwa}',
  fields: [
    { key: 'nazwa', label: 'Nazwa', type: 'line' },
    { key: 'nr', label: 'Kolejność', type: 'number' },
    { key: 'wymaga', label: 'Najpierw', type: 'ref', multi: true, to: ['@kurs/temat'], structure: 'up', prerequisite: 'up' }
  ]
};
const STAGES = [1, 2, 3].map((nr) => ({ ref: `@kurs/temat/etap-${nr}`, kinds: ['@kurs/temat'], data: { nazwa: `Etap ${nr}`, nr, ...(nr > 1 ? { wymaga: [`@kurs/temat/etap-${nr - 1}`] } : {}) } }));
const DETAILS = [1, 2, 3].map((nr) => ({ ref: `@kurs/temat/szczegol-${nr}`, kinds: ['@kurs/temat'], data: { nazwa: `Szczegół ${nr}`, wymaga: [`@kurs/temat/etap-${nr}`] } }));
const VIEW = { ref: '@kurs/widok/krajobraz', name: 'Krajobraz', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@kurs/temat' } }], landscape: { budget: 60 } };
const startDoc = () => ({ format: 'recreatio.cogita.course', version: 1, name: 'Kurs', kinds: [TEMAT], entities: [...STAGES, ...DETAILS], views: [VIEW] });

async function freshBase(libraryId = 'kurs-baza') {
  const made = await A.memoryBase(startDoc(), { libraryId, areaId: 'kurs-obszar' });
  if ('error' in made) throw new Error(made.error);
  return made.writer;
}
const stageIds = (lib) => STAGES.map((s) => lib.byImportRef(s.ref.slice(1), 'entity').id);

/* -- Der Kurs, der importiert wird (wie bosko-krajobraz-obszary.json: die Etapy beim „id", alles andere beim Namen) -- */

const OBSZAR = '@kurs/obszar';
function importDoc(lib) {
  return {
    format: 'recreatio.cogita.course', version: 1, name: 'Kurs — obszary',
    kinds: [
      { ref: OBSZAR, name: 'Obszar krajobrazu', label: '{nazwa}', tells: 'nr', fields: [
        { key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'nr', label: 'Kolejność', type: 'number' },
        { key: 'nalezy', label: 'Należy do', type: 'ref', to: [OBSZAR], structure: 'up' }
      ] },
      { ...TEMAT, fields: [...TEMAT.fields, { key: 'obszar', label: 'Obszar na mapie', type: 'ref', multi: true, to: [OBSZAR] }] }
    ],
    entities: [
      ...[1, 2, 3].map((nr) => ({ ref: `${OBSZAR}/etap-${nr}`, kinds: [OBSZAR], data: { nazwa: `Obszar ${nr}`, nr } })),
      ...stageIds(lib).map((id, i) => ({ id, kinds: ['@kurs/temat'], data: { obszar: [`${OBSZAR}/etap-${i + 1}`] } }))
    ],
    views: [{ ...VIEW, group: { by: 'axis', kind: OBSZAR, via: ['obszar'], through: 'wymaga', sort: { field: 'nr' } } }]
  };
}
const again = (doc) => JSON.parse(JSON.stringify(doc));
const acceptAll = (changes) => ({ accepted: new Set(changes.map((c) => c.id)), edited: new Map() });
const temat = (lib) => lib.kind(lib.byImportRef('kurs/temat', 'kind').id);
const viewOf = (lib) => lib.docs('view').find((d) => d.data._ref === 'kurs/widok/krajobraz');

/* ===================================================================================================================
 * 1. Der Weg der App: Vorschau, Durchsicht („Przyjmij wszystkie"), Speichern — alles da, mit den Kennungen der Vorschau
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const kindsBefore = lib.kinds.length;
  const doc = importDoc(lib);
  const session = A.importSession(lib, doc);
  const preview = session.plan();
  const changes = session.changes();
  const fresh = changes.filter((c) => c.isNew);
  const edits = changes.filter((c) => !c.isNew);
  check('preview: new = the kind and its 3 entries', fresh.map((c) => c.target).sort(), ['entity', 'entity', 'entity', 'kind']);
  check('preview: changes = the new field on Temat nauki, obszar on 3 stages, the view\'s grouping', edits.map((c) => c.field ?? c.target).sort(), ['group', 'kind', 'obszar', 'obszar', 'obszar']);

  const newKind = preview.kinds.find((k) => k.isNew).id;
  const newEntries = preview.entities.filter((e) => e.isNew).map((e) => e.id);
  const fieldTo = preview.kinds.find((k) => !k.isNew).def.fields.find((f) => f.key === 'obszar').to;
  const groupKind = edits.find((c) => c.field === 'group').after.kind;
  check('preview: the changes point at the new kind the preview shows', [fieldTo, groupKind], [[newKind], newKind]);

  /* Das Panel „Import JSON" plant bei jedem Zeichnen neu (die Zeilen „Co się zmieni") — dieselben Kennungen. */
  const panel = A.planImport(lib, doc);
  check('planning the same document again (another render) gives the same new ids', [panel.kinds.find((k) => k.isNew).id, panel.entities.filter((e) => e.isNew).map((e) => e.id)], [newKind, newEntries]);

  /* Der Besitzer: „Przyjmij wszystkie", dann „Zapisz przyjęte". */
  const decided = session.decide(acceptAll(changes));
  check('nothing blocks the save when everything is ticked', decided.blocked, []);
  const result = await A.applyImport(lib, decided.plan, () => undefined);
  truth('the result says it was one save', /jednym zapisie/.test(result.lines[0]), result.lines);

  check('after save: one kind more (the new one), by the id the preview showed', [lib.kinds.length - kindsBefore, lib.kind(newKind)?.name], [1, 'Obszar krajobrazu']);
  check('after save: its lasting name is registered', lib.byImportRef('kurs/obszar', 'kind')?.id, newKind);
  check('after save: 3 entries of the new kind, by the preview\'s ids', lib.ofKind(newKind).map((e) => e.id).sort(), [...newEntries].sort());
  check('after save: the entries\' lasting names are registered', [1, 2, 3].map((nr) => lib.byImportRef(`kurs/obszar/etap-${nr}`, 'entity')?.id), newEntries);
  check('after save: field obszar on Temat nauki points at the stored kind', temat(lib).fields.find((f) => f.key === 'obszar')?.to, [newKind]);
  check('after save: obszar is set on all 3 stages', stageIds(lib).map((id) => lib.entity(id).data.obszar), newEntries.map((id) => [id]));
  check('after save: the view is grouped by the stored kind', A.readView(viewOf(lib).data).group?.kind ?? viewOf(lib).data.group?.kind, newKind);

  /* Derselbe Kurs ein zweites Mal (frisch eingelesen, wie ein neues Einfügen): nichts Neues, nichts zu ändern. */
  const second = A.importSession(lib, again(doc));
  check('second identical import: 0 new and 0 changes', [second.changes().filter((c) => c.isNew).length, second.changes().filter((c) => !c.isNew).length], [0, 0]);
  check('second identical import: the kind is recognised by its lasting name (no new id)', second.plan().kinds.map((k) => [k.id === newKind || k.id === lib.byImportRef('kurs/temat', 'kind').id, k.isNew]), [[true, false], [true, false]]);
  check('second identical import: the summary says so', A.changeSummary(second.changes()), ['Nic nowego i nic do zmiany — dokument zgadza się z tym, co już jest w bazie.']);
}

/* ===================================================================================================================
 * 2. Der alte Fehler, als Plan nachgestellt: Annahmen, die auf anderen Kennungen gemacht wurden, speichern nie still weniger
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const preview = A.planImport(lib, importDoc(lib));
  const decisions = acceptAll(A.changesOf(lib, preview));
  /* So plante das Speichern vorher: ein neues Objekt, neue Kennungen für alles Neue. */
  const saving = A.planImport(lib, importDoc(lib));
  const decided = A.decidedPlan(lib, saving, A.changesOf(lib, saving), decisions);
  truth('decisions made on other ids: the save is blocked and says what is missing (it used to drop the new items silently)',
    decided.blocked.length > 0 && decided.blocked.some((l) => l.includes('Obszar krajobrazu')), decided.blocked);
  const before = lib.store.all().length;
  let threw = null;
  try { await A.applyImport(lib, decided.plan, () => undefined); } catch (e) { threw = e; }
  truth('…and applying it saves nothing', threw instanceof A.ImportBlocked && lib.store.all().length === before, threw?.message);
}

/* ===================================================================================================================
 * 3. Alle oder keiner: lehnt der Dienst den Zapis ab, bleibt nichts zurück — und der Grund steht da
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const doc = importDoc(lib);
  const session = A.importSession(lib, doc);
  const decided = session.decide(acceptAll(session.changes()));
  const rows = lib.store.all().map((e) => `${e.id}:${e.version}`).sort();
  lib.store.failWith = 'Nic nie zapisano: 1 wpis nie może być zapisany (x: ktoś zmienił go w międzyczasie).';
  let threw = null;
  try { await A.applyImport(lib, decided.plan, () => undefined); } catch (e) { threw = e; }
  lib.store.failWith = null;
  check('a refused save leaves every entry as it was (no new kind, no new entries, no changed ones)', lib.store.all().map((e) => `${e.id}:${e.version}`).sort(), rows);
  truth('a refused save says that nothing was saved, and why', threw !== null && threw.message.startsWith('Nic nie zapisano') && threw.message.includes('ktoś zmienił'), threw?.message);
  /* Danach geht derselbe Zapis — mit denselben Kennungen. */
  const retry = session.decide(acceptAll(session.changes()));
  await A.applyImport(lib, retry.plan, () => undefined);
  check('the same document saved after the refusal: the ids of the first preview', lib.byImportRef('kurs/obszar', 'kind')?.id, decided.plan.kinds.find((k) => k.isNew).id);
}

/* ===================================================================================================================
 * 4. Kein Verweis ins Leere: blockiert, je Element und Feld
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const doc = importDoc(lib);
  const session = A.importSession(lib, doc);
  const changes = session.changes();
  const kindChange = changes.find((c) => c.isNew && c.target === 'kind');
  /* Der neue Rodzaj abgewählt, seine Einträge und alle Änderungen angenommen. */
  const noKind = session.decide({ accepted: new Set(changes.filter((c) => c !== kindChange).map((c) => c.id)), edited: new Map() });
  truth('a new kind left unticked while its entries and the field pointing at it are ticked: blocked, by item and field',
    noKind.blocked.some((l) => l.startsWith('Rodzaj „Temat nauki”, pole „Obszar na mapie” (to)') && l.includes('rodzaj „Obszar krajobrazu”'))
      && noKind.blocked.some((l) => l.startsWith('Wpis „Obszar 1”, rodzaj'))
      && noKind.blocked.some((l) => l.startsWith('Sposób wyświetlania „Krajobraz”') || l.includes('grupowanie')), noKind.blocked);
  /* Ein neuer Eintrag abgewählt, die Änderung des Etap, die auf ihn zeigt, angenommen. */
  const area1 = changes.find((c) => c.isNew && c.target === 'entity' && c.title === 'Obszar 1');
  const noArea = session.decide({ accepted: new Set(changes.filter((c) => c !== area1).map((c) => c.id)), edited: new Map() });
  check('a new entry left unticked while a stage\'s value points at it: blocked, naming the stage, the field and the entry',
    noArea.blocked, ['Wpis „Etap 1”, pole „Obszar na mapie”: wskazuje na nowy element — wpis „Obszar 1” — który nie jest zaznaczony do zapisu; zaznacz go albo odznacz to, co na niego wskazuje.']);
  /* Nur das Neue (die Änderungen nicht angenommen): geht — es zeigt auf nichts, was fehlt. */
  check('only the new items ticked (the default): nothing blocks', session.decide(null).blocked, []);

  /* Ein Rodzaj, den es nicht gibt, beim Namen oder als Kennung: blockiert, auch ohne Durchsicht. */
  const ghost = '01a00000-0000-7000-8000-00000000dead';
  const bad = { format: 'recreatio.cogita.course', version: 1, kinds: [{ ...TEMAT, fields: [...TEMAT.fields, { key: 'obszar', label: 'Obszar na mapie', type: 'ref', to: [ghost] }] }] };
  const plan = A.planImport(lib, bad);
  let threw = null;
  try { await A.applyImport(lib, plan, () => undefined); } catch (e) { threw = e; }
  truth('a field pointing at a kind that exists nowhere: the save is blocked and names the kind, the field and the id',
    threw instanceof A.ImportBlocked && threw.problems.length === 1 && threw.problems[0].startsWith('Rodzaj „Temat nauki”, pole „Obszar na mapie” (to)') && threw.problems[0].includes(ghost), threw?.message);
  check('…and nothing changed', temat(lib).fields.map((f) => f.key), ['nazwa', 'nr', 'wymaga']);
  /* Ein Wert, der auf einen Eintrag zeigt, den es nicht gibt (eine Kennung, kein Name). */
  const badValue = { format: 'recreatio.cogita.entities', version: 1, entities: [{ id: stageIds(lib)[0], kinds: ['@kurs/temat'], data: { wymaga: [ghost] } }] };
  threw = null;
  try { await A.applyImport(lib, A.planImport(lib, badValue), () => undefined); } catch (e) { threw = e; }
  truth('a value pointing at an entry that exists nowhere: blocked, naming the entry and the field', threw instanceof A.ImportBlocked && threw.problems[0]?.startsWith('Wpis „Etap 1”, pole „Najpierw”'), threw?.message);
  /* Ein Verweis ins Leere, den es schon vorher gab, in einem Feld, das der Import nicht anfasst: kein Halt, kein Rauschen. */
  const third = lib.entity(stageIds(lib)[2]);
  await lib.saveEntity({ id: third.id, kinds: third.kinds, data: { ...third.data, wymaga: [ghost] } });
  const touchOther = A.planImport(lib, { format: 'recreatio.cogita.entities', version: 1, entities: [{ id: third.id, kinds: ['@kurs/temat'], data: { nr: 30 } }] });
  const quiet = A.importProblems(lib, touchOther);
  check('an old dangling value in a field the import does not touch: neither blocked nor reported again', [quiet.blocked, quiet.kept], [[], []]);
  /* Ein Name, der nirgends aufgeht, fällt weg — und die Warnung nennt Eintrag UND Feld. */
  const lost = A.planImport(lib, { format: 'recreatio.cogita.entities', version: 1, entities: [{ id: stageIds(lib)[1], kinds: ['@kurs/temat'], data: { wymaga: ['@kurs/nie-ma'] } }] });
  truth('an @name that resolves nowhere is skipped with a warning naming the entry and the field', lost.warnings.some((w) => w.includes('pole „Najpierw (wymaga)”') && w.includes('@kurs/nie-ma')), lost.warnings);
}

/* ===================================================================================================================
 * 5. Was der alte Fehler hinterliess, repariert derselbe Import
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const ghostKind = '01a19f32-bf8c-74c7-bc35-1a186e5cc242';
  /* Der Stand nach drei gescheiterten Importen: Feld obszar zeigt auf einen Rodzaj, den es nie gab; die Gruppe ohne ihn; die Etapy ohne Wert. */
  const t = temat(lib);
  await lib.saveKind({ ...t, fields: [...t.fields, { key: 'obszar', label: 'Obszar na mapie', type: 'ref', multi: true, to: [ghostKind] }] });
  const view = viewOf(lib);
  await lib.saveDoc('view', { ...view.data, group: { by: 'axis', via: ['obszar'], through: 'wymaga', sort: { field: 'nr' } } }, view.id);
  check('broken state: the field points at a kind that does not exist', temat(lib).fields.find((f) => f.key === 'obszar').to, [ghostKind]);

  const session = A.importSession(lib, importDoc(lib));
  const changes = session.changes();
  truth('the re-import lists the repair of the field and of the grouping among its changes',
    changes.some((c) => c.target === 'kind' && !c.isNew && c.afterText.includes('Obszar na mapie')) && changes.some((c) => c.field === 'group'), changes.map((c) => c.id));
  const decided = session.decide(acceptAll(changes));
  check('nothing blocks the repair', decided.blocked, []);
  await A.applyImport(lib, decided.plan, () => undefined);
  const real = lib.byImportRef('kurs/obszar', 'kind').id;
  check('after the re-import: the field points at the real kind', temat(lib).fields.find((f) => f.key === 'obszar').to, [real]);
  check('after the re-import: the view is grouped by the real kind', viewOf(lib).data.group?.kind, real);
  check('after the re-import: every stage has its area', stageIds(lib).map((id) => lib.entity(lib.entity(id).data.obszar[0])?.data.nr), [1, 2, 3]);
  check('after the re-import: no reference into nothing is left', A.importProblems(lib, A.planImport(lib, importDoc(lib))).blocked, []);
}

/* ===================================================================================================================
 * 6. 2026-11-03 — ÄNDERN UND LÖSCHEN AN DER KENNUNG, in einem Import, alle oder keiner
 * =================================================================================================================== */
const entitiesDoc = (entities, more = {}) => ({ format: 'recreatio.cogita.entities', version: 1, name: 'Poprawki', entities, ...more });
const decideAll = (lib, doc) => { const s = A.importSession(lib, doc); return { s, d: s.decide(acceptAll(s.changes())) }; };
const detailIds = (lib) => DETAILS.map((s) => lib.byImportRef(s.ref.slice(1), 'entity').id);
const countSaves = (lib) => { let n = 0; const was = lib.store.saveAll.bind(lib.store); lib.store.saveAll = (...a) => { n += 1; return was(...a); }; return () => n; };
{
  /* Ändern: nur die genannten Felder, Rodzaje dürfen fehlen, eine Liste wird als Ganzes ersetzt, null nimmt ein Feld weg. */
  const lib = await freshBase();
  const [e1, e2] = stageIds(lib);
  const [, , d3] = detailIds(lib);
  const doc = entitiesDoc([
    { ref: e2, data: { nazwa: 'Etap drugi' } },
    { id: d3, data: { wymaga: [e1] } },
    { ref: e1, data: { nr: null } }
  ]);
  const { s, d } = decideAll(lib, doc);
  check('change by id without kinds: the plan keeps the entry\'s kinds', s.plan().entities.map((e) => e.kinds.length), [1, 1, 1]);
  check('change by id: the preview lists exactly the named fields as changes', s.changes().map((c) => `${c.title}:${c.field}`).sort(), ['Etap 1:nr', 'Etap drugi:nazwa', 'Szczegół 3:wymaga']);
  check('change by id: the corrected name is on; what comes before and the deleted value wait for a choice', (({ accepted, open }) => [accepted.size, open.size])(A.defaultDecisions(s.changes())), [1, 2]);
  await A.applyImport(lib, d.plan, () => undefined);
  const two = lib.entity(e2);
  check('change by id: the named field changes, the others stay (nr, wymaga)', [two.data.nazwa, two.data.nr, two.data.wymaga], ['Etap drugi', 2, [e1]]);
  check('change by id: a list field is replaced as a whole (Szczegół 3 now needs only Etap 1)', lib.entity(d3).data.wymaga, [e1]);
  check('change by id: null removes the field', 'nr' in lib.entity(e1).data, false);
}
{
  /* Löschen ohne Verweise: in der Vorschau beim Namen, vorgeschlagen angenommen, abwählbar — und dann wirklich weg. */
  const lib = await freshBase();
  const [, d2] = detailIds(lib);
  const doc = entitiesDoc([{ ref: d2, remove: true }]);
  const s = A.importSession(lib, doc);
  const gone = s.changes().filter((c) => c.remove === true);
  check('delete: the preview lists the deletion by name, with what points at it', gone.map((c) => [c.title, c.afterText]), [['Szczegół 2', 'Nic na niego nie wskazuje.']]);
  check('delete: the summary names it', A.changeSummary(s.changes()).some((l) => l.startsWith('Do usunięcia: 1')), true);
  check('delete: neither on nor off — it waits for a choice (2026-12-26)', (({ accepted, open }) => [accepted.has(`x:${d2}`), open.has(`x:${d2}`)])(A.defaultDecisions(s.changes())), [false, true]);
  const off = s.decide({ accepted: new Set(), edited: new Map() });
  const before = lib.store.all().length;
  await A.applyImport(lib, off.plan, () => undefined);
  check('delete unticked: nothing is deleted', [lib.entity(d2) !== undefined, lib.store.all().length], [true, before]);
  const on = s.decide(acceptAll(s.changes()));
  const res = await A.applyImport(lib, on.plan, () => undefined);
  check('delete ticked: the entry is gone and the save says so', [lib.entity(d2), /usunięte: 1/.test(res.lines[0])], [undefined, true]);
  check('… by the store\'s delete of the same save', lib.store.lastRemoved, [d2]);
}
{
  /* Löschen mit Verweisen: aus Verweisfeldern (wymaga, about einer Frage) werden sie herausgenommen — im selben Zapis. */
  const lib = await freshBase();
  const [e1, e2] = stageIds(lib);
  const [d1] = detailIds(lib);
  const q = await lib.saveEntity({ kinds: ['question'], data: { form: 'text', prompt: 'Co jest w etapie 1?', answers: ['podstawy'], about: [e1, d1] } });
  const doc = entitiesDoc([{ ref: e1, remove: true }]);
  const { s, d } = decideAll(lib, doc);
  const row = s.changes().find((c) => c.remove === true);
  truth('delete with references: the preview names every entry that loses the reference, with its field',
    row.afterText.includes('Etap 2 (Najpierw)') && row.afterText.includes('Szczegół 1 (Najpierw)') && /Co jest w etapie 1\?/.test(row.afterText), row.afterText);
  check('delete with references: nothing blocks', d.blocked, []);
  const saves = countSaves(lib);
  await A.applyImport(lib, d.plan, () => undefined);
  check('delete with references: one save', saves(), 1);
  check('… the entry is gone, the references to it are taken out, the rest stays', [lib.entity(e1), lib.entity(e2).data.wymaga, lib.entity(d1).data.wymaga, lib.entity(q.id).data.about], [undefined, undefined, undefined, [d1]]);

  /* Ein Ablauf (eine Opowieść), der darauf zeigt: das blockiert — und dann ist nichts gelöscht. */
  const lib2 = await freshBase();
  const [f1] = stageIds(lib2);
  await lib2.saveDoc('flow', { name: 'Opowieść o etapie', unit: f1, graph: { nodes: [], edges: [] } });
  const blocked = decideAll(lib2, entitiesDoc([{ ref: f1, remove: true }])).d;
  truth('delete referenced by a flow: blocked, naming the flow, the key and the entry', blocked.blocked.some((l) => l.includes('Opowieść o etapie') && l.includes('„unit”') && l.includes('Etap 1')), blocked.blocked);
  const rows = lib2.store.all().length;
  let threw = null;
  try { await A.applyImport(lib2, blocked.plan, () => undefined); } catch (e) { threw = e; }
  check('… applying it deletes nothing and saves nothing', [threw instanceof A.ImportBlocked, lib2.entity(f1) !== undefined, lib2.store.all().length], [true, true, rows]);
  /* Derselbe Import löscht den Ablauf mit: dann geht es. */
  const flowId = lib2.docs('flow')[0].id;
  const both = decideAll(lib2, entitiesDoc([{ ref: f1, remove: true }], { flows: [{ ref: flowId, remove: true }] })).d;
  check('… deleting the flow in the same document: nothing blocks', both.blocked, []);
  await A.applyImport(lib2, both.plan, () => undefined);
  check('… both are gone', [lib2.entity(f1), lib2.docs('flow').length], [undefined, 0]);
}
{
  /* Anlegen und löschen in einem Zapis — alle oder keiner. */
  const lib = await freshBase();
  const [, , d3] = detailIds(lib);
  const doc = entitiesDoc([{ ref: '@kurs/temat/nowy', kinds: ['@kurs/temat'], data: { nazwa: 'Nowy temat' } }, { ref: d3, remove: true }]);
  const { d } = decideAll(lib, doc);
  const rows = lib.store.all().map((e) => `${e.id}:${e.version}`).sort();
  lib.store.failWith = 'Nic nie zapisano: 1 wpis nie może być zapisany (x: ktoś zmienił go w międzyczasie).';
  let threw = null;
  try { await A.applyImport(lib, d.plan, () => undefined); } catch (e) { threw = e; }
  lib.store.failWith = null;
  check('create + delete, refused: nothing created, nothing deleted', [threw !== null, lib.store.all().map((e) => `${e.id}:${e.version}`).sort()], [true, rows]);
  const saves = countSaves(lib);
  await A.applyImport(lib, d.plan, () => undefined);
  check('create + delete: one save, the new one is there, the old one is gone', [saves(), lib.byImportRef('kurs/temat/nowy', 'entity') !== undefined, lib.entity(d3)], [1, true, undefined]);
}
{
  /* Was nicht geht, wird gesagt: Unbekanntes, ein Rodzaj, ändern und löschen zugleich; ein bleibender Name findet. */
  const lib = await freshBase();
  const [e1, , e3] = stageIds(lib);
  const plan = A.planImport(lib, { format: 'recreatio.cogita.course', version: 1, kinds: [{ ref: '@kurs/temat', name: 'Temat nauki', remove: true }],
    entities: [{ ref: '01a00000-0000-7000-8000-00000000dead', remove: true }, { ref: e1, data: { nazwa: 'X' } }, { ref: e1, remove: true }, { ref: '@kurs/temat/etap-3', remove: true }] });
  truth('a kind is never deleted by an import (warned, skipped)', plan.warnings.some((w) => w.includes('rodzajów nie usuwa się importem')) && lib.kind(temat(lib).id) !== undefined, plan.warnings);
  truth('deleting what does not exist: warned, nothing to delete', plan.warnings.some((w) => w.includes('nie ma takiego wpisu')), plan.warnings);
  truth('changed and deleted in one document: only deleted, with a warning', plan.warnings.some((w) => w.includes('zmienia i usuwa')) && !plan.entities.some((e) => e.id === e1), plan.warnings);
  check('a lasting name (@kurs/temat/etap-3) finds the entry to delete', plan.removals.map((r) => r.id).sort(), [e1, e3].sort());
}
{
  /* Die Geschichte der Lernenden: Antworten auf Karten gelöschter Einträge brechen weder Statystyki noch den Krajobraz. */
  const lib = await freshBase();
  const [e1, e2] = stageIds(lib);
  const [d1, d2] = detailIds(lib);
  await lib.saveEntity({ kinds: ['question'], data: { form: 'text', prompt: 'Pytanie o etap 1', answers: ['a'], about: [e1] } });
  const q2 = await lib.saveEntity({ kinds: ['question'], data: { form: 'text', prompt: 'Pytanie o szczegół 2', answers: ['b'], about: [d2] } });
  await lib.saveEntity({ kinds: ['question'], data: { form: 'text', prompt: 'Pytanie o etap 2', answers: ['c'], about: [e2] } });
  const before = (await lib.cards('')).cards;
  const t0 = Date.UTC(2026, 10, 1, 8);
  const answers = new Map(before.map((c, i) => [`a${i}`, { id: `a${i}`, key: c.key, at: t0 + i * 60_000, correctness: 1, question: c.question ?? '', given: 'x', fingerprint: '' }]));
  const progress = { answers, snapshots: new Map(), suspended: new Set(), positions: new Map(), values: {} };
  const { d } = decideAll(lib, entitiesDoc([{ ref: d2, remove: true }, { ref: q2.id, remove: true }, { ref: d1, remove: true }]));
  await A.applyImport(lib, d.plan, () => undefined);
  const after = (await lib.cards('')).cards;
  const byCard = A.answerIndex(progress);
  let problem = null;
  try {
    const marks = (key) => [...answers.values()].filter((a) => a.key === key).map((a) => ({ at: a.at, correctness: a.correctness }));
    const g = A.gaugeFromMarks(after, marks, lib.dependencies(), t0 + 3_600_000);
    const stats = A.knowStats(after, byCard, t0 + 3_600_000);
    const topics = lib.ofKind(temat(lib).id);
    const input = A.landscapeInput({ select: lib.selectContext(), deps: lib.dependencies(), label: (e) => lib.label(e) }, topics, null, { askable: new Set(topics.map((e) => e.id)) });
    const st = A.landscapeState(input, g);
    const e = new A.LandscapeEngine(); e.setInput(input); e.setState(st);
    /* 2026-11-09 (Entscheidung 2) — die alte Gestalt (`layout`) ist entfernt: der Stand je Knoten ist, was die Landschaft zeichnet. */
    const stand = e.stand();
    check('history: the deleted question\'s card is no longer a card; its answers stay in the progress', [before.length - after.length, answers.size], [1, before.length]);
    check('history: statistics count only today\'s cards (the old answers neither break nor count)', [stats.cards, stats.answers], [after.length, after.length]);
    check('history: the landscape draws the remaining topics, the deleted ones are not on it', [input.ids.includes(d1) || input.ids.includes(d2), input.ids.includes(e1) && stand.band.length === input.ids.length], [false, true]);
  } catch (err) { problem = err; }
  check('history: no error anywhere', problem === null ? null : String(problem), null);
}
{
  /* Eine Datei von ~4 MB: eine Vorschau, ein Zapis. */
  const lib = await freshBase();
  const big = 'Ein langer Absatz über das Thema, der die Datei groß macht. '.repeat(36);
  const entities = Array.from({ length: 1900 }, (_, i) => ({ ref: `@kurs/duzy/t-${i}`, kinds: ['@kurs/temat'], data: { nazwa: `Temat ${i}`, nr: i, opis: big, ...(i > 0 ? { wymaga: [`@kurs/duzy/t-${i - 1}`] } : {}) } }));
  const doc = entitiesDoc(entities, { kinds: [{ ...TEMAT, fields: [...TEMAT.fields, { key: 'opis', label: 'Opis', type: 'text' }] }] });
  const size = JSON.stringify(doc).length;
  const t0 = performance.now();
  const s = A.importSession(lib, doc);
  const changes = s.changes();
  const t1 = performance.now();
  const d = s.decide(acceptAll(changes));
  const saves = countSaves(lib);
  await A.applyImport(lib, d.plan, () => undefined);
  const t2 = performance.now();
  console.log(`info 4 MB file: ${(size / 1024 / 1024).toFixed(2)} MB, ${entities.length} entries — preview ${(t1 - t0).toFixed(0)} ms, save ${(t2 - t1).toFixed(0)} ms`);
  check('4 MB file: the document is at least 4 MB', size >= 4 * 1024 * 1024, true);
  check('4 MB file: one preview lists every new entry, one save stores them all', [changes.filter((c) => c.isNew && c.target === 'entity').length, saves(), lib.ofKind(temat(lib).id).length], [1900, 1, 1906]);
  check('4 MB file: preview and save under 20 s in node', t2 - t0 < 20000, true);
}

/* ===================================================================================================================
 * 8. 2026-11-22 (A4) — EIN GROSSER ZAPIS IN STÜCKEN: je Stück höchstens 2000 Elemente und 16 MB Hüllen; die Reihenfolge bleibt
 * =================================================================================================================== */
{
  const row = (i, size = 100) => ({ entryId: `e${i}`, kind: 'entity', epoch: 1, sealed: 'x'.repeat(size), version: 0 });
  const rows = Array.from({ length: 4600 }, (_, i) => row(i));
  const gone = Array.from({ length: 300 }, (_, i) => ({ entryId: `g${i}`, version: 1 }));
  const parts = A.saveParts(rows, gone);
  check('parts: 4600 entries + 300 deletions → 2000, 2000, 900 (the deletions fill the last part)', parts.map((p) => p.entries.length + p.remove.length), [2000, 2000, 900]);
  check('parts: the order stays (entries first, then the deletions)', [parts[0].entries[0].entryId, parts[2].entries.at(-1).entryId, parts[2].remove[0].entryId], ['e0', 'e4599', 'g0']);
  check('parts: a small save is one part (the old single request)', A.saveParts(rows.slice(0, 50), gone.slice(0, 5)).length, 1);
  const big = Array.from({ length: 10 }, (_, i) => row(i, 7 * 1024 * 1024));
  check('parts: by size too — 7 MB envelopes go two per 16 MB part', A.saveParts(big, []).map((p) => p.entries.length), [2, 2, 2, 2, 2]);
  check('parts: one envelope above the limit still goes (alone) — the service decides', A.saveParts([row(0, A.SAVE_PART_CHARS + 1), row(1)], []).map((p) => p.entries.length), [1, 1]);
  check('parts: the limits are 2000 items and 16 MB', [A.SAVE_PART_ITEMS, A.SAVE_PART_CHARS], [2000, 16 * 1024 * 1024]);
}

/* ===================================================================================================================
 * 7. 2026-11-22 (A2) — DIE GANZE WELT: "wholeWorld": true löscht, was die Datei nicht enthält; "part" grenzt es ein
 * =================================================================================================================== */
const courseDoc = (more) => ({ format: 'recreatio.cogita.course', version: 1, name: 'Kurs', ...more });
const removalIds = (plan) => (plan.removals ?? []).map((r) => r.id).sort();
{
  /* Ohne Teil: alles Eigene, was nicht in der Datei steht — Einträge und Strukturen; nie Rodzaje, Ustawienia, Uwagi. */
  const lib = await freshBase();
  const [e1, e2, e3] = stageIds(lib);
  const details = detailIds(lib);
  const flow = await lib.saveDoc('flow', { name: 'Stara opowieść', graph: { nodes: [], edges: [] } });
  const feedback = await lib.saveDoc('feedback', { target: e1, category: 'good', comment: 'dobrze', state: 'open' });
  await lib.saveSettings({ dailyGoal: 7 });
  const kindsBefore = lib.kinds.map((k) => k.id).sort();
  const doc = courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: STAGES.slice(0, 2), views: [VIEW] });
  const plan = A.planImport(lib, doc);
  check('whole world: every entry and structure not in the file is a removal (stage 3, 3 details, the old flow)', removalIds(plan), [e3, ...details, flow.id].sort());
  truth('whole world: the first line says it, with the counts', plan.lines[0].startsWith('CAŁY ŚWIAT') && plan.lines[0].includes('wpisy: 4') && plan.lines[0].includes(': 1.'), plan.lines);
  check('whole world: kinds, settings and feedback are never removals', [plan.removals.some((r) => r.id === feedback.id || r.id === lib.settingsEntry().id), plan.kinds.length], [false, 1]);
  check('whole world: the doc kinds it deletes are the course\'s (no settings, no feedback, no kinds)', ['settings', 'feedback', 'kind', 'worldmap'].some((k) => A.WHOLE_WORLD_DOCS.includes(k)), false);
  const { s, d } = decideAll(lib, doc);
  check('whole world: removals wait for a choice, and nothing blocks', [A.defaultDecisions(s.changes()).open.has(`x:${e3}`), d.blocked], [true, []]);
  /* 2026-12-10 — eine Uwaga zu einem Eintrag, den "wholeWorld" löscht, im selben Dokument erledigt: die Vorschau blockiert nicht (wie check_import). */
  const fbOnGone = await lib.saveDoc('feedback', { target: { kind: 'question', entity: e3, label: 'Etap 3' }, category: 'wrong', text: 'Źle.', at: '2026-12-09T10:00:00Z', state: 'open' });
  const withDone = decideAll(lib, courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: STAGES.slice(0, 2), views: [VIEW], feedback: [{ id: fbOnGone.id, state: 'done', note: 'Usunięte.' }] }));
  { const sd = A.importSession(lib, courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: STAGES.slice(0, 2), views: [VIEW], feedback: [{ id: fbOnGone.id, state: 'done', note: 'Usunięte.' }] })); const dd = sd.decide(A.defaultDecisions(sd.changes())); check('… … also with the default decisions of the review', dd.blocked, []); const dn = sd.decide(null); check('… and with decide(null)', dn.blocked, []); }
  check('whole world + feedback "done" on a removed entry: nothing blocks, the note is planned', [withDone.d.blocked, withDone.d.plan.docs.filter((x) => x.kind === 'feedback').map((x) => x.data.state)], [[], ['done']]);
  /* 2026-12-10 — "state": "remove" löscht die Uwaga im selben Zapis; eine offene, die die Datei übergeht, ist eine Warnung. */
  const base = { wholeWorld: true, kinds: [TEMAT], entities: STAGES.slice(0, 2), views: [VIEW] };
  const silent = A.planImport(lib, courseDoc(base));
  truth('whole world: open feedback on a removed entry the file does not name is a warning naming its id', silent.warnings.some((w) => w.includes(fbOnGone.id) && w.includes('remove')), silent.warnings);
  const rmPlan = A.planImport(lib, courseDoc({ ...base, feedback: [{ id: fbOnGone.id, state: 'remove' }] }));
  check('feedback state: remove: a removal of that feedback doc, no warning about it', [(rmPlan.removals ?? []).some((r) => r.id === fbOnGone.id && r.kind === 'feedback'), rmPlan.warnings.some((w) => w.includes(fbOnGone.id))], [true, false]);
  const rmd = decideAll(lib, courseDoc({ ...base, feedback: [{ id: fbOnGone.id, state: 'remove' }] })).d;
  check('… nothing blocks in the review', rmd.blocked, []);
  const keepLib = await freshBase();
  const k3 = stageIds(keepLib)[2];
  const fbK = await keepLib.saveDoc('feedback', { target: { kind: 'entry', entity: k3, label: 'Etap 3' }, category: 'other', text: 'x', at: '2026-12-09T10:00:00Z', state: 'open' });
  const keepOther = await keepLib.saveDoc('feedback', { target: { kind: 'entry', entity: stageIds(keepLib)[0], label: 'Etap 1' }, category: 'good', text: 'y', at: '2026-12-09T10:00:00Z', state: 'open' });
  await A.applyImport(keepLib, decideAll(keepLib, courseDoc({ ...base, feedback: [{ id: fbK.id, state: 'remove' }] })).d.plan, () => undefined);
  check('… applied: that feedback is gone, the other stays', [keepLib.docs('feedback').some((d) => d.id === fbK.id), keepLib.docs('feedback').some((d) => d.id === keepOther.id)], [false, true]);
  await lib.remove(fbOnGone.id);
  const saves = countSaves(lib);
  await A.applyImport(lib, d.plan, () => undefined);
  check('whole world: one save; only the file\'s entries remain, with their ids', [saves(), lib.ofKind(temat(lib).id).map((e) => e.id).sort()], [1, [e1, e2].sort()]);
  check('whole world: the old flow is gone, feedback and settings stay, the kinds are the same', [lib.docs('flow').length, lib.docs('feedback').length, lib.settingsEntry()?.data.dailyGoal, lib.kinds.map((k) => k.id).sort()], [0, 1, 7, kindsBefore]);
  /* Ein Export, als ganze Welt wieder eingelesen, löscht nichts. */
  const round = A.planImport(lib, { ...A.exportCourse(lib, 'Kurs'), wholeWorld: true });
  check('whole world: re-importing an export deletes nothing', 'error' in round ? round.error : removalIds(round), []);
  /* Ein Untick hält es zurück. */
  const lib2 = await freshBase();
  const s2 = A.importSession(lib2, courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: STAGES, views: [VIEW] }));
  const keep = detailIds(lib2)[0];
  const decisions = acceptAll(s2.changes());
  decisions.accepted.delete(`x:${keep}`);
  await A.applyImport(lib2, s2.decide(decisions).plan, () => undefined);
  check('whole world: an unticked removal stays, the others go', [lib2.entity(keep) !== undefined, DETAILS.filter((x) => lib2.byImportRef(x.ref.slice(1), 'entity') !== undefined).length], [true, 1]);
}
{
  /* Was die Datei nennt, ohne es zu enthalten, bleibt — mit Hinweis. */
  const lib = await freshBase();
  const [d1, d2] = detailIds(lib);
  const doc = courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: [...STAGES, { ref: '@kurs/temat/nowy', kinds: ['@kurs/temat'], data: { nazwa: 'Nowy', wymaga: ['@kurs/temat/szczegol-1'] } }], views: [VIEW] });
  const plan = A.planImport(lib, doc);
  check('whole world: an entry the file points at (by its lasting name) stays', [removalIds(plan).includes(d1), removalIds(plan).includes(d2)], [false, true]);
  truth('… and the preview says so, by name', plan.warnings.some((w) => w.includes('Szczegół 1') && w.includes('wskazuje')), plan.warnings);
  /* Nicht in einem Kurs: übergangen, mit Hinweis. */
  const other = A.planImport(lib, entitiesDoc([STAGES[0]], { wholeWorld: true }));
  check('whole world outside a course document: ignored with a warning', [removalIds(other), other.warnings.some((w) => w.includes('wholeWorld'))], [[], true]);
}
{
  /* Teile: was mit einem Teil kam, trägt ihn; "wholeWorld" mit Teil löscht nur dessen Eigenes. */
  const lib = await freshBase();
  const mech = (n, more = {}) => ({ ref: `@kurs/mech/m-${n}`, kinds: ['@kurs/temat'], data: { nazwa: `Mechanika ${n}`, ...more } });
  const optik = { ref: '@kurs/optik/o-1', kinds: ['@kurs/temat'], data: { nazwa: 'Optyka 1' } };
  await A.applyImport(lib, decideAll(lib, courseDoc({ part: 'mechanika', kinds: [TEMAT], entities: [mech(1), mech(2)] })).d.plan, () => undefined);
  await A.applyImport(lib, decideAll(lib, courseDoc({ part: 'optyka', kinds: [TEMAT], entities: [optik] })).d.plan, () => undefined);
  const id = (r) => lib.byImportRef(r, 'entity').id;
  check('part: every item the file creates carries its part', [lib.entry(id('kurs/mech/m-1')).data._part, lib.entry(id('kurs/optik/o-1')).data._part], ['mechanika', 'optyka']);
  /* Ein unveränderter, schon vorhandener Eintrag bekommt den Teil trotzdem (nur die Buchhaltung, ohne Frage). */
  await A.applyImport(lib, decideAll(lib, courseDoc({ part: 'mechanika', kinds: [TEMAT], entities: [STAGES[0]] })).d.plan, () => undefined);
  const [e1] = stageIds(lib);
  check('part: an unchanged existing entry named by the file joins the part', lib.entry(e1).data._part, 'mechanika');
  const plan = A.planImport(lib, courseDoc({ part: 'mechanika', wholeWorld: true, kinds: [TEMAT], entities: [mech(1)] }));
  check('part + whole world: only this part\'s items not in the file are removals (m-2, Etap 1)', removalIds(plan), [id('kurs/mech/m-2'), e1].sort());
  truth('part + whole world: the first line names the part', plan.lines[0].includes('część „mechanika”'), plan.lines[0]);
  truth('part + whole world: items of no part are counted and stay (2 stages, 3 details, the view)', plan.warnings.some((w) => w.startsWith('6 elementów tej bazy nie należy do żadnej części')), plan.warnings);
  await A.applyImport(lib, decideAll(lib, courseDoc({ part: 'mechanika', wholeWorld: true, kinds: [TEMAT], entities: [mech(1)] })).d.plan, () => undefined);
  check('part + whole world: m-2 and Etap 1 are gone; optyka, the other stages and the details stay', [lib.byImportRef('kurs/mech/m-2', 'entity'), lib.entity(e1), lib.byImportRef('kurs/optik/o-1', 'entity') !== undefined, lib.ofKind(temat(lib).id).length], [undefined, undefined, true, 7]);
  /* Ein Ablauf eines anderen Teils zeigt auf einen Eintrag dieses Teils: das blockiert, und es bleibt alles. */
  const m1 = id('kurs/mech/m-1');
  await lib.saveDoc('flow', { name: 'Opowieść optyki', unit: m1, graph: { nodes: [], edges: [] }, _part: 'optyka' });
  const blocked = decideAll(lib, courseDoc({ part: 'mechanika', wholeWorld: true, kinds: [TEMAT], entities: [mech(3)] })).d;
  truth('part + whole world: a removal another part\'s flow points at blocks, naming the flow', blocked.blocked.some((l) => l.includes('Opowieść optyki')), blocked.blocked);
  const rows = lib.store.all().length;
  let threw = null;
  try { await A.applyImport(lib, blocked.plan, () => undefined); } catch (e) { threw = e; }
  check('… and applying it saves and deletes nothing', [threw instanceof A.ImportBlocked, lib.entity(m1) !== undefined, lib.store.all().length], [true, true, rows]);
}

/* -- 9. 2026-11-22 (I6) — Uwagi erledigen mit dem Import: "feedback": [{id, state, note}] ---------------------------------- */
{
  const lib = await freshBase('kurs-uwagi');
  const [e1, e2] = stageIds(lib);
  const fb1 = (await lib.saveDoc('feedback', { target: { kind: 'entry', entity: e1, label: 'Etap 1' }, category: 'wrong', text: 'Zły opis.', at: '2026-11-20T10:00:00Z', state: 'open' })).id;
  const fb2 = (await lib.saveDoc('feedback', { target: { kind: 'entry', entity: e2, label: 'Etap 2' }, category: 'language', text: 'Literówka.', at: '2026-11-20T11:00:00Z', state: 'open' })).id;
  const doc = courseDoc({ kinds: [TEMAT], entities: [{ ...STAGES[0], data: { ...STAGES[0].data, nazwa: 'Etap pierwszy' } }], feedback: [{ id: fb1, state: 'done', note: 'Opis poprawiony.' }, { id: 'nie-ma-takiej', state: 'done' }] });
  const plan = A.planImport(lib, doc);
  truth('feedback: the preview says how many are marked done', plan.lines.some((l) => /uwag|feedback|rückmeld/i.test(l) && l.includes('1')), plan.lines);
  truth('feedback: an unknown id is a warning (not an error)', plan.warnings.some((w) => w.includes('nie-ma-takiej')), plan.warnings);
  const s = A.importSession(lib, doc);
  const mine = s.changes().filter((c) => c.targetId === fb1);
  check('feedback: the resolution is listed (state, note, when) and accepted by default, titled by its category and target', [mine.map((c) => c.field).sort(), mine.every((c) => c.resolves === true), mine.every((c) => A.defaultDecisions(s.changes()).accepted.has(c.id)), mine[0]?.title.includes('Etap 1')], [['doneAt', 'note', 'state'], true, true, true]);
  /* Alles angenommen, um denselben Zapis zu zeigen. */
  const d = s.decide(acceptAll(s.changes()));
  check('feedback: nothing blocks', d.blocked, []);
  const saves = countSaves(lib);
  await A.applyImport(lib, d.plan, () => undefined);
  const after = A.feedbackOf(lib);
  const one = after.find((f) => f.id === fb1);
  check('feedback: marked done with the note in the SAME save as the entry change; the other one stays open', [saves(), one.state, one.note, typeof one.doneAt === 'string', after.find((f) => f.id === fb2).state, lib.entity(e1).data.nazwa], [1, 'done', 'Opis poprawiony.', true, 'open', 'Etap pierwszy']);
  const ai = A.feedbackForAi(lib, (id) => id).find((f) => f.id === fb1);
  check('feedback: get_feedback (the snapshot) shows the note', [ai.state, ai.note], ['done', 'Opis poprawiony.']);
  const twice = A.importSession(lib, courseDoc({ feedback: [{ id: fb1, state: 'done', note: 'Opis poprawiony.' }] }));
  check('feedback: the same resolution again changes nothing', twice.changes().filter((c) => c.targetId === fb1).length, 0);
  const entitiesOnly = A.planImport(lib, entitiesDoc([{ ...STAGES[1] }], { feedback: [{ id: fb2, state: 'done' }] }));
  truth('feedback: only a course document resolves feedback (others warn and ignore it)', !('error' in entitiesOnly) && entitiesOnly.docs.every((x) => x.kind !== 'feedback') && entitiesOnly.warnings.some((w) => w.includes('recreatio.cogita.course')), entitiesOnly);
  const reopen = A.importSession(lib, courseDoc({ feedback: [{ id: fb1, state: 'open' }] })).decide(null);
  await A.applyImport(lib, reopen.plan, () => undefined);
  check('feedback: "state": "open" reopens it (the note stays as it was)', [A.feedbackOf(lib).find((f) => f.id === fb1).state, A.feedbackOf(lib).find((f) => f.id === fb1).doneAt], ['open', undefined]);
}

/* ===================================================================================================================
 * 10. 2026-12-25 (package 2) — A WORLD OVER THE OLD ONE: what texts point at stays unless ticked („2 texts point here");
 *     the Scriptoria not looked at are named; opened, they are counted again. Joint 2 as it is (`pointsAt`, `textsAbout`) over
 *     stores registered here by hand; the service's check (no texts) plans as before.
 * =================================================================================================================== */
{
  const lib = await freshBase('kurs-teksty');
  const [, , e3] = stageIds(lib);
  const [d1, d2, d3] = detailIds(lib);
  const doc = courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: STAGES.slice(0, 2), views: [VIEW] });
  const before = A.importSession(lib, doc);
  check('without texts (the service): no counts, nothing kept; every removal waits for a choice', [before.changes().filter((c) => c.remove).every((c) => c.texts === undefined && c.kept === undefined), A.defaultDecisions(before.changes()).open.has(`x:${e3}`)], [true, true]);

  /* Two Scriptoria this account reads: one open in this tab (a text about Etap 3, a delivery about Etap 3 and Szczegół 1), one not. */
  await A.openLibraries({}, [{ libraryId: 'skr-otwarte', areaId: 'skr-a', kind: 'writing', epoch: 1, nameSealed: '', writes: true }, { libraryId: 'skr-zamkniete', areaId: 'skr-b', kind: 'writing', epoch: 1, nameSealed: '', writes: false }]);
  const at = '2026-12-01T00:00:00.000Z';
  const put = (store, id, kind, data) => store.put({ libraryId: store.libraryId, id, kind, data, version: 1, epoch: 1, createdAt: at, updatedAt: at, publishedAt: null, publishedAs: null });
  const open = A.storeOf({}, { libraryId: 'skr-otwarte', areaId: 'skr-a' });
  open.loaded = true;
  put(open, 'tx-1', 'text', { title: 'Kazanie o etapie 3', about: [e3] });
  put(open, 'tx-2', 'text', { title: 'Drugie kazanie' });
  put(open, 'dl-1', 'delivery', { texts: ['tx-2'], date: '2026-12-02', about: [e3, d1] });
  open.changed();
  check('joint 2 not loaded yet: no count (the review loads it when a plan deletes anything)', A.importTexts(), null);
  await A.loadImportTexts();
  check('the Scriptorium not open here is named (the line of joint 3)', A.importTexts().missing.map((x) => x.libraryId), ['skr-zamkniete']);

  const s = A.importSession(lib, doc, undefined, A.importTexts);
  const row = (id) => s.changes().find((c) => c.id === `x:${id}`);
  check('Etap 3: 2 texts (one itself, one through its delivery), kept; Szczegół 1: 1, kept; Szczegół 2: none', [row(e3).texts, row(e3).kept, row(d1).texts, row(d1).kept, row(d2).texts, row(d2).kept], [2, true, 1, true, undefined, undefined]);
  truth('… the row says it in words', row(e3).afterText === '2 teksty wskazują tutaj' && row(d1).afterText === '1 tekst wskazuje tutaj', [row(e3).afterText, row(d1).afterText]);
  const def = A.defaultDecisions(s.changes());
  check('defaults: what texts point at is off, the rest waits for a choice; nothing is deleted by itself', [[e3, d1, d2, d3].map((id) => def.open.has(`x:${id}`)), [e3, d1, d2, d3].some((id) => def.accepted.has(`x:${id}`))], [[false, false, true, true], false]);
  truth('the summary says how many stay', A.changeSummary(s.changes()).some((l) => l.startsWith('2 z nich zostają')), A.changeSummary(s.changes()));
  /* The owner chooses "Delete" for the group that waits: what texts point at is no part of it. */
  const all = { accepted: new Set([...def.accepted, ...def.open]), edited: new Map(), chosen: new Set(def.open) };
  const proposed = s.decide(all);
  check('the waiting ones deleted: what texts point at is not removed, nothing blocks', [removalIds(proposed.plan), proposed.blocked], [[d2, d3].sort(), []]);
  const mine = { ...def, accepted: new Set([...def.accepted, `x:${e3}`, `x:${d3}`]), chosen: new Set([`x:${e3}`, `x:${d3}`]) };
  check('chosen by hand: it is removed after all; what nobody decided stays', removalIds(s.decide(mine).plan), [e3, d3].sort());

  /* The closed Scriptorium opens (its store comes): counted again — Szczegół 2 now has a text and no longer waits; Etap 3 stays as chosen. */
  const closed = A.storeOf({}, { libraryId: 'skr-zamkniete', areaId: 'skr-b' });
  closed.loaded = true;
  put(closed, 'tx-3', 'text', { title: 'Tekst z drugiego skryptorium', about: [d2] });
  closed.changed();
  check('… opened: nothing is missing any more', A.importTexts().missing, []);
  const again = A.settled(s.changes(), mine);
  check('… counted again: Szczegół 2 is kept and waits no longer, Etap 3 still as chosen by hand', [row(d2).texts, again.accepted.has(`x:${d2}`), again.open.has(`x:${d2}`), again.accepted.has(`x:${e3}`), removalIds(s.decide(mine).plan)], [1, false, false, true, [e3, d3].sort()]);
  check('… decisions without `chosen` (the service, „accept all") are taken as they are', A.settled(s.changes(), acceptAll(s.changes())).accepted.has(`x:${d2}`), true);

  /* An explicit "remove": true asks by name: it waits for a choice, with its count. */
  const explicit = A.importSession(lib, courseDoc({ kinds: [TEMAT], entities: [{ ref: DETAILS[0].ref, remove: true }] }), undefined, A.importTexts);
  const ex = explicit.changes().find((c) => c.id === `x:${d1}`);
  check('an explicit removal: its count, and it waits for a choice (the file asks for it by name)', [ex.texts, ex.kept, A.defaultDecisions(explicit.changes()).open.has(ex.id)], [1, undefined, true]);
  /* What the FILE points at is the other reason: no removal row at all (wholeWorldKept), texts or not. */
  const pointed = A.importSession(lib, courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: [...STAGES.slice(0, 2), { ref: '@kurs/temat/nowy-2', kinds: ['@kurs/temat'], data: { nazwa: 'Nowy', wymaga: ['@kurs/temat/etap-3'] } }], views: [VIEW] }), undefined, A.importTexts);
  check('what the file points at has no row (its own warning); what only texts point at has an unticked row', [pointed.changes().some((c) => c.id === `x:${e3}`), pointed.plan().warnings.some((w) => w.includes('Etap 3')), pointed.changes().find((c) => c.id === `x:${d1}`).kept], [false, true, true]);

  /* Saved as proposed: the towers texts point at are still there. */
  await A.applyImport(lib, A.importSession(lib, doc, undefined, A.importTexts).decide(null).plan, () => undefined);
  check('saved with nothing decided: nothing is deleted', [e3, d1, d2, d3].every((id) => lib.entity(id) !== undefined), true);
  const last = A.importSession(lib, doc, undefined, A.importTexts);
  const waits = A.defaultDecisions(last.changes());
  await A.applyImport(lib, last.decide({ accepted: new Set([...waits.accepted, ...waits.open]), edited: new Map(), chosen: new Set(waits.open) }).plan, () => undefined);
  check('saved with "delete" for what waits: Etap 3, Szczegół 1 and 2 stay (texts point at them), Szczegół 3 is gone', [lib.entity(e3) !== undefined, lib.entity(d1) !== undefined, lib.entity(d2) !== undefined, lib.entity(d3)], [true, true, true, undefined]);

  /* A measure: 700 long texts (about 6 000 characters each), a world of 300 towers replaced by an empty one. */
  const big = await A.memoryBase(courseDoc({ kinds: [TEMAT], entities: Array.from({ length: 300 }, (_, i) => ({ ref: `@kurs/duzy/w-${i}`, kinds: ['@kurs/temat'], data: { nazwa: `Wieża ${i}` } })) }), { libraryId: 'kurs-duzy', areaId: 'kurs-obszar' });
  const towers = big.writer.entities().map((e) => e.id);
  const many = A.storeOf({}, { libraryId: 'skr-otwarte', areaId: 'skr-a' });
  const body = 'Słowo o wieży. '.repeat(400);
  for (let i = 0; i < 700; i += 1) put(many, `long-${i}`, 'text', { title: `Długi tekst ${i}`, body, about: [towers[(i * 7) % towers.length], towers[(i * 13) % towers.length]] });
  many.changed();
  const empty = courseDoc({ wholeWorld: true, kinds: [TEMAT], entities: [] });
  let t0 = performance.now();
  const plainChanges = A.importSession(big.writer, empty).changes();
  const plainMs = performance.now() - t0;
  t0 = performance.now();
  const counted = A.importSession(big.writer, empty, undefined, A.importTexts).changes();
  const countedMs = performance.now() - t0;
  check('700 texts over 300 removals: every tower some text points at is counted and kept', [plainChanges.length, counted.filter((c) => c.kept === true).length], [300, 300]);
  console.log(`info 700 long texts, 300 removals: review without texts ${plainMs.toFixed(0)} ms, with the count ${countedMs.toFixed(0)} ms (the first count builds the index)`);
}

/* ===================================================================================================================
 * „Nichts davon" (2026-12-26): `"correct": []` bei „many" übersteht Import, Ausfuhr und den zweiten Import; ohne `correct`
 * bleibt die Frage unfertig, und eine Korrektur von der einen zur anderen Form ist eine Änderung, die man sieht
 * =================================================================================================================== */
{
  const lib = await freshBase();
  const options = ['Pierwsze', 'Drugie', 'Trzecie'];
  const question = (name, extra) => ({ ref: `@kurs/pytanie/${name}`, kinds: ['question'], data: { about: ['@kurs/temat/etap-1'], form: 'many', prompt: `Pytanie ${name}`, options, ...extra } });
  const doc = { format: 'recreatio.cogita.course', version: 1, name: 'Kurs', entities: [question('zadna', { correct: [] }), question('bez', {}), question('dwie', { correct: [0, 2] })] };
  const run = async (what) => {
    const session = A.importSession(lib, again(what));
    const changes = session.changes();
    const decided = session.decide(acceptAll(changes));
    await A.applyImport(lib, decided.plan, () => undefined);
    return changes;
  };
  const stored = (name) => lib.entity(lib.byImportRef(`kurs/pytanie/${name}`, 'entity').id).data.correct;
  await run(doc);
  check('none of these: "correct": [] is stored as it is, a missing one stays missing', [stored('zadna'), stored('bez') ?? 'missing', stored('dwie')], [[], 'missing', [0, 2]]);

  const out = again(A.exportCourse(lib, 'Kurs'));
  const outQuestions = out.entities.map((q) => q.data);
  const exported = (name) => outQuestions.find((q) => q.prompt === `Pytanie ${name}`)?.correct ?? 'missing';
  check('none of these: the export says the same', [exported('zadna'), exported('bez'), exported('dwie')], [[], 'missing', [0, 2]]);

  check('none of these: the same document again changes nothing', A.importSession(lib, again(doc)).changes().length, 0);
  check('none of these: the exported course again changes nothing', A.importSession(lib, again(out)).changes().length, 0);

  const fixed = await run({ ...doc, entities: [question('bez', { correct: [] })] });
  check('none of these: a correction from „missing" to [] is one change, and it is kept', [fixed.map((c) => c.field), stored('bez')], [['correct'], []]);
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} checks pass${failed === 0 ? '.' : `, ${failed} FAIL.`}`);
process.exit(failed === 0 ? 0 : 1);
