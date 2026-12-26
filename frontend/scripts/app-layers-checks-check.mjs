/**
 * 2026-12-11 — COGITA-SCHICHTEN, P5 (documentation/cogita-layers/DESIGN.md §6–§7): Import, Export und die Prüfungen der Schichten,
 * ohne Browser und ohne Dienst:
 *   1. die kleine Welt (`fixtures/layers-sample.json`) und das Beispiel des Formats (`LAYERS_EXAMPLE`): kein `layer.*`-Problem, wenn das
 *      Paket die Medien enthält — ohne Paket nur `layer.mediaMissing`; gespeichert: kein `layer.*`, kein `question.*` für gebundene Fragen;
 *   2. `map.cardsWithoutSlide` nur für Türme ohne Folie, der Rest in einer Zeile (`map.cardsTaughtByUnit`); `map.lineStartsMid` eine Zeile;
 *   3. Export: "owner" als @name, Medien mit "package" statt "file"; wieder eingelesen: Besitzer aufgelöst, Datei und Stempel bleiben;
 *   4. die kaputte Welt (`fixtures/layers-broken.json`): jede neue Regel schlägt an, `must` blockiert den Import;
 *   5. in der gespeicherten Welt: `layer.baseChanged`, `layer.mediaUnreadable`, eine gebundene Frage ohne Besitzer;
 *   6. `check_import` mit den Dateien eines ZIP-Pakets; der Dienst (Jint-Bündel) findet aus der Abschrift dasselbe wie die App.
 *
 *   node scripts/app-layers-checks-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const workspace = await mkdtemp(join(tmpdir(), 'app-layers-checks-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase } from '${app}cogita/memoryBase';
export { MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { worldChecks } from '${app}cogita/worldChecks';
export { exportCourse, exportSetup, planImport, importProblems, nameIn } from '${app}cogita/json';
export { layerProblems, layerFindings, authoredStamp, hasCorrectAnswer } from '${app}cogita/layers/layerChecks';
export { mediaPackagePath, mediaNeeds, mediaReplaceable, withAttached, withUploaded } from '${app}cogita/layers/layersImport';
export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { feedbackForAi } from '${app}cogita/feedback';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const codes = (list) => [...new Set(list.map((i) => i.code))].sort();
const clone = (x) => JSON.parse(JSON.stringify(x));
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);
const sample = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const broken = JSON.parse(await readFile('scripts/fixtures/layers-broken.json', 'utf8'));
const packaged = (doc) => new Map((doc.media ?? []).map((m) => [m.package, 'ok']));
/** Das Paket ist hochgeladen: jedes Medium hat seine (gedachte) Datei. */
const withFiles = (doc) => ({ ...clone(doc), media: (doc.media ?? []).map((m, i) => ({ ...m, file: { file: `plik-${i + 1}`, type: m.mime.startsWith('video') ? 'video' : 'audio', pieced: true, piece: 4194304, pieces: 1, mime: m.mime, name: m.package.split('/').pop() } })) });

try {
  /* == 1. Was absichtlich so ist, meldet nichts ====================================================================================== */
  {
    const lib = empty('ls-plan');
    const plan = M.planImport(lib, sample);
    check('sample: plans', 'error' in plan ? plan.error : 'ok', 'ok');
    check('sample: no layer problem when the package holds the media', M.layerProblems(lib, plan, packaged(sample)).map((i) => i.message), []);
    check('sample: without the package only the media files are missing (one per media)', [codes(M.layerProblems(lib, plan)), M.layerProblems(lib, plan).length], [['layer.mediaNoFile'], 2]); /* 2026-12-13 (S15): a note, not a must */
    const ex = M.planImport(empty('ls-ex'), M.LAYERS_EXAMPLE);
    check('format example: no layer problem when the package holds the media', 'error' in ex ? ex.error : M.layerProblems(empty('ls-ex'), ex, packaged(M.LAYERS_EXAMPLE)).map((i) => i.message), []);
    const owner = (p, ref) => p.entities.find((e) => e.data.prompt !== undefined && e.marks?._ref === ref.replace(/^@/, '').toLowerCase())?.data.owner;
    const epId = plan.docs.find((d) => d.kind === 'episode').id;
    check('import: "owner" @name → the id of the episode in the same document', owner(plan, '@ls/q/iss-rakieta'), epId);
    check('import: an episode gets its authoring stamp (member count per linked group)', plan.docs.find((d) => d.kind === 'episode').data._authored.groups, { 'ls/sila': 3, 'ls/przyspieszenie': 2, 'ls/orbita': 3 });
    check('helpers: a vote without a correct answer is not graded; numbers with answers are', [M.hasCorrectAnswer({ form: 'one', options: ['a', 'b'] }), M.hasCorrectAnswer({ form: 'one', options: ['a', 'b'], correct: [0] }), M.hasCorrectAnswer({ form: 'number', answers: ['3'] }), M.hasCorrectAnswer({ form: 'flash' })], [false, true, true, false]);
    check('helpers: "many" with an empty "correct" has a right answer (none of these, 2026-12-26); without "correct" it is a vote', [M.hasCorrectAnswer({ form: 'many', options: ['a', 'b'], correct: [] }), M.hasCorrectAnswer({ form: 'many', options: ['a', 'b'] }), M.hasCorrectAnswer({ form: 'one', options: ['a', 'b'], correct: [] })], [true, false, false]);
    check('helpers: package path from the lasting name and the type', M.mediaPackagePath('x1', { _ref: 'kurs/m/start', mime: 'audio/mpeg' }), 'media/kurs-m-start.mp3');
  }

  /* == 2. Gespeichert: die Kontrolle der Welt ======================================================================================== */
  const made = await M.memoryBase(withFiles(sample), { libraryId: 'ls-swiat', areaId: 'ls-obszar' });
  check('sample (uploaded): imports', 'error' in made ? made.error : 'ok', 'ok');
  /* 2026-12-11 (P7) — die Hinweise zu Gruppen (variantsImport): gebundene Fassungen ohne "about"/"core" sind so gewollt, kein Hinweis. */
  check('sample: no group warning because bound members lack "about"/"core"', made.warnings ?? [], []);
  {
    const asBase = JSON.parse(JSON.stringify(sample));
    for (const e of asBase.entities) if (e.data?.scope !== undefined && e.data.scope !== 'base') { delete e.data.scope; delete e.data.owner; }
    const plan = M.planImport(new M.CogitaLibrary(new M.MemoryStore('ls-asbase', 'ls-asbase-obszar'), true), asBase);
    check('…the same groups with every member in the base still warn (different "about")', 'error' in plan ? plan.error : plan.warnings.some((w) => /ls\/sila/.test(w)), true);
  }
  const lib = made.writer;
  const { cards } = await lib.cards();
  const report = M.worldChecks(lib, { cards });
  const of = (r, code) => r.findings.filter((f) => f.code === code);
  const id = (ref) => lib.byImportRef(ref, 'entity').id;
  const boundRefs = ['ls/q/iss-rakieta', 'ls/q/iss-silniki', 'ls/q/iss-przewidywanie', 'ls/q/ark-sila', 'ls/q/ark-a', 'ls/q/lekcja'];
  const bound = new Set(boundRefs.map(id));
  check('world: no layer finding on the sample', report.findings.filter((f) => f.code.startsWith('layer.')).map((f) => f.message), []);
  check('world: no question.* finding for a context-bound question (no tower, untaught, flash, explaining slide, class in tower, explanation)',
    report.findings.filter((f) => f.code.startsWith('question.') && bound.has(f.entity?.id)).map((f) => `${f.code} ${f.entity.name}`), []);
  check('world: the base questions are still checked (q/wozek has no explaining slide)', of(report, 'question.noExplainSlide').map((f) => f.entity.name), ['@ls/q/wozek']);
  check('map: cards of towers whose story has slides are one world line, not one per tower', [of(report, 'map.cardsWithoutSlide').length, of(report, 'map.cardsTaughtByUnit').length, of(report, 'map.cardsTaughtByUnit')[0]?.weight], [0, 1, 'info']);
  check('map: a path starting mid-world (its part requires an earlier tower) is one info line', [of(report, 'map.lineStartsMid').length, of(report, 'map.lineStartsMid')[0]?.weight], [1, 'info']);

  /* Ein Turm ohne Folie in seiner Erzählung: dort bleibt `map.cardsWithoutSlide` (die Gruppe kommt vor jeder Folie). */
  {
    const quiz = clone(withFiles(sample));
    quiz.entities.push({ ref: '@ls/t/quiz', kinds: ['@ls/k/temat'], data: { nazwa: 'Quiz' } });
    quiz.entities.push({ ref: '@ls/q/quiz1', kinds: ['question'], data: { form: 'truefalse', prompt: 'Quiz 1?', value: true, about: ['@ls/t/quiz'] } });
    quiz.entities.push({ ref: '@ls/q/quiz2', kinds: ['question'], data: { form: 'truefalse', prompt: 'Quiz 2?', value: false, about: ['@ls/t/quiz'] } });
    quiz.entities.push({ ref: '@ls/u/quiz', kinds: ['@ls/k/jednostka'], data: { nazwa: 'Jednostka: quiz' } });
    quiz.flows.push({ ref: '@ls/f/quiz', name: 'Quiz', look: 'reading', unit: '@ls/u/quiz', start: 'q1', graph: { nodes: [{ id: 'q1', type: 'question', config: { of: '@ls/q/quiz1' } }, { id: 'koniec', type: 'end', config: {} }], edges: [{ id: 'e1', from: 'q1', out: 'right', to: 'koniec', in: 'in' }, { id: 'e2', from: 'q1', out: 'wrong', to: 'koniec', in: 'in' }] } });
    const qm = await M.memoryBase(quiz, { libraryId: 'ls-quiz', areaId: 'ls-quiz-obszar' });
    const qr = M.worldChecks(qm.writer, { cards: (await qm.writer.cards()).cards });
    check('map: a tower no slide leads to keeps its own cardsWithoutSlide (the rest stays one line)', [of(qr, 'map.cardsWithoutSlide').map((f) => f.entity?.label), of(qr, 'map.cardsTaughtByUnit').length], [['Quiz'], 1]);
  }

  /* == 3. Export und wieder herein ================================================================================================== */
  {
    const out = M.exportCourse(lib, 'Warstwy');
    const q = (ref) => out.entities.find((e) => e.ref === `@${ref}`);
    check('export: the owner of a bound question as @name', [q('ls/q/iss-rakieta').data.owner, q('ls/q/ark-sila').data.owner, q('ls/q/lekcja').data.owner], ['@ls/ep/iss', '@ls/ark/iss', '@ls/zaj/iss']);
    check('export: media carry "package", never the file of this base', out.media.map((m) => [m.ref, m.package, m.file === undefined]), [['@ls/m/iss-1', 'media/iss-1.mp3', true], ['@ls/m/iss-2', 'media/iss-2.mp3', true]]);
    check('export: an episode names its media and towers by @name; no stamp', [out.episodes[0].segments[0].media, out.episodes[0].towers, out.episodes[0]._authored], ['@ls/m/iss-1', ['@ls/t/newton', '@ls/t/orbita'], undefined]);
    check('export: an episode says what it needs and introduces by @name; no "paths" any more', [out.episodes[0].needs, out.episodes[0].introduces, 'paths' in out], [[], ['@ls/t/newton', '@ls/t/orbita'], false]);
    check('export: a base question gains no keys', Object.keys(q('ls/q/winda').data).includes('scope') || Object.keys(q('ls/q/winda').data).includes('owner'), false);
    const setup = await M.exportSetup(lib, 'Warstwy');
    check('AI snapshot: media keep their file, owner documents carry their id', [setup.course.media.every((m) => m.file !== undefined), setup.course.episodes[0].id === lib.docs('episode')[0].id], [true, true]);

    const again = M.planImport(lib, out);
    const media = again.docs.filter((d) => d.kind === 'media');
    check('re-import into the same base: media keep their uploaded file, nothing to report', [media.every((d) => d.data.file !== undefined), M.layerProblems(lib, again).map((i) => i.message)], [true, []]);
    const ep = lib.docs('episode')[0];
    const epAgain = again.docs.find((d) => d.kind === 'episode');
    check('re-import of an unchanged episode keeps its authoring stamp', epAgain.data._authored, ep.data._authored);

    const other = empty('ls-inna');
    const fresh = M.planImport(other, out);
    const epNew = fresh.docs.find((d) => d.kind === 'episode').id;
    const rak = fresh.entities.find((e) => e.marks?._ref === 'ls/q/iss-rakieta');
    check('import into another base: the owner resolves to the new episode', [rak.data.owner === epNew, epNew !== ep.id], [true, true]);
    check('import into another base: only the media files are missing', codes(M.layerProblems(other, fresh)), ['layer.mediaNoFile']);
    /* Die Auswahl beim Import (CogitaJson): Dateien nach dem Pfad — gewählte gelten als da; nach dem Hochladen stehen sie im Plan. */
    const chosen = new Map([['media/iss-1.mp3', 'plik-a']]);
    const needs = M.mediaNeeds(fresh.docs, (path) => chosen.get(path));
    check('import picker: what the plan needs, with the chosen file', needs.map((n) => [n.path, n.file]), [['media/iss-1.mp3', 'plik-a'], ['media/iss-2.mp3', null]]);
    const asked = { get: (key) => (chosen.has(key) ? 'ok' : undefined) };
    check('import picker: a chosen file is not missing; the other is a note and does not block (S15)', [M.layerProblems(other, fresh, asked).length, M.importProblems(other, fresh, asked).blocked.length], [1, 0]);
    const up = M.withUploaded(fresh, new Map([[needs[0].id, { file: { file: 'f-9', type: 'audio', pieced: true, piece: 4194304, pieces: 1 }, mime: 'audio/mpeg', size: 1000, duration: 84 }]]));
    check('import picker: after the upload the plan carries the file', [M.mediaNeeds(up.docs, () => undefined).length, M.layerProblems(other, up).length], [1, 1]);
    /* 2026-12-19 — the JSON was saved without files; the same JSON comes again, now with files: only they are new. */
    const bare = fresh.docs.filter((d) => d.kind === 'media').map((d) => ({ ...d, isNew: false }));
    const kept = new Map(bare.map((d) => [d.id, { ...d.data, name: 'stored name' }]));
    const late = M.withAttached({ docs: [] }, bare, (id) => kept.get(id), (path) => chosen.get(path));
    check('files attached later: the unchanged media comes back into the plan, as stored, only where a file is chosen', [late.plan.docs.map((d) => [d.id, d.data.name]), late.needs.map((n) => n.file)], [[[needs[0].id, 'stored name']], ['plik-a']]);
    const declined = M.withAttached({ docs: [] }, fresh.docs, () => undefined, (path) => chosen.get(path));
    check('files attached to a declined new media: nothing is uploaded', [declined.plan.docs.length, declined.needs.length], [0, 0]);
    check('import in the same base needs no file (kept from the stored media)', M.mediaNeeds(again.docs, () => undefined).length, 0);
    /* 2026-12-23 (Eigentümer) — gespeicherte Dateien ERSETZEN: nur mit "replace", nur wo eine Datei gewählt ist. */
    const stored = up.docs.filter((d) => d.kind === 'media').map((d) => ({ ...d, isNew: false }));
    const newer = new Map([['media/iss-1.mp3', 'plik-nowy']]);
    check('replace: a stored media with a chosen file is offered, but kept without "replace"',
      [M.mediaReplaceable(stored, (path) => newer.get(path)), M.mediaNeeds(stored, (path) => newer.get(path)).filter((n) => n.file !== null).length], [1, 0]);
    check('replace: with "replace" the chosen file is a need marked replaces; a stored media without a chosen file stays out',
      M.mediaNeeds(stored, (path) => newer.get(path), true).filter((n) => n.replaces).map((n) => [n.path, n.file]), [['media/iss-1.mp3', 'plik-nowy']]);
    const swap = M.withAttached({ docs: [] }, stored, (id) => stored.find((d) => d.id === id)?.data, (path) => newer.get(path), true);
    const swapped = M.withUploaded(swap.plan, new Map([[swap.needs[0].id, { file: { file: 'f-10', type: 'audio', pieced: true, piece: 4194304, pieces: 1 }, mime: 'audio/mpeg', size: 2000, duration: 90 }]]));
    check('replace: the stored media comes back into the plan and after the upload carries the NEW file and duration',
      [swap.needs.map((n) => n.file), swapped.docs.map((d) => [d.data.file.file, d.data.duration])], [['plik-nowy'], [['f-10', 90]]]);
    check('replace off: nothing is uploaded for stored media', M.withAttached({ docs: [] }, stored, (id) => stored.find((d) => d.id === id)?.data, (path) => newer.get(path)).needs.length, 0);
  }

  /* == 4. Die kaputte Welt: jede neue Regel ========================================================================================= */
  {
    const blib = empty('lb-plan');
    const plan = M.planImport(blib, broken);
    check('broken: plans (problems are not plan errors)', 'error' in plan ? plan.error : 'ok', 'ok');
    const filmId = plan.docs.find((d) => d.kind === 'media').id;
    const found = M.layerProblems(blib, plan, new Map([[filmId, 'unreadable']]));
    const want = ['layer.boundInBaseFlow', 'layer.boundNoBase', 'layer.boundNoGroup', 'layer.boundNoOwner', 'layer.checkpointEmpty', 'layer.checkpointUnlinked',
      'layer.linkGone', 'layer.mediaMissing', 'layer.mediaUnreadable', 'layer.otherOwner', 'layer.ownerMismatch', 'layer.unlinked', 'story.noNeeds'];
    check('broken: every new rule fires', codes(found), want);
    const weight = (c) => [...new Set(found.filter((i) => i.code === c).map((i) => i.weight))];
    check('broken: weights (must / should / info)', want.map((c) => [c, weight(c)]), want.map((c) => [c, [['layer.checkpointEmpty', 'layer.checkpointUnlinked', 'layer.boundInBaseFlow', 'story.noNeeds'].includes(c) ? 'should' : c === 'layer.unlinked' ? 'info' : 'must']]));
    const msg = (c) => found.filter((i) => i.code === c).map((i) => i.message).join(' | ');
    check('broken: no owner, and an owner that does not exist', [found.filter((i) => i.code === 'layer.boundNoOwner').length, /Bez właściciela/.test(msg('layer.boundNoOwner')), /@lb\/ep\/nie-ma/.test(msg('layer.boundNoOwner'))], [2, true, true]);
    check('broken: what links to nothing is named (tower, segment, question, step, phase, episode, slide, group, a tower in "needs")',
      ['@lb/t/nie-ma', 's9', '@lb/q/nie-ma', 'zly-krok', 'p7', '@lb/ep/nie-ma', '@lb/s/nie-ma', 'lb/nie-ma-grupy', '@lb/t/brak-wymagan'].map((x) => msg('layer.linkGone').includes(x)), new Array(9).fill(true));
    check('broken: media — none at all, a segment media that does not exist, a media without file', [/has no media/.test(msg('layer.mediaMissing')), /@lb\/m\/nie-ma/.test(msg('layer.mediaMissing')), M.layerProblems(blib, plan).some((i) => i.code === 'layer.mediaNoFile' && i.weight === 'info' && i.message.includes('media/film.mp4'))], [true, true, true]);
    /* 2026-12-13 (S15) — times are checked only against a medium whose file is there. */
    const withFile = M.layerProblems(blib, plan, new Map([[filmId, 'ok']])).filter((i) => i.code === 'layer.markerPastEnd').map((i) => i.message).join(' | ');
    check('broken: the marker past the end is named with its time (file there); without the file no time check', [/k4 at 3:20/.test(withFile), /2:00/.test(withFile), found.some((i) => i.code === 'layer.markerPastEnd')], [true, true, false]);
    check('broken: checkpoint c2 asks a group linked only later (k2 at 1:40)', /c2/.test(msg('layer.checkpointUnlinked')) && /lb\/orbita/.test(msg('layer.checkpointUnlinked')), true);
    check('broken: the marker without links is a note', /k3/.test(msg('layer.unlinked')), true);
    const blocked = M.importProblems(blib, plan).blocked;
    check('broken: "must" blocks the import (one line per problem)', found.filter((i) => i.weight === 'must' && i.code !== 'layer.mediaUnreadable').every((i) => blocked.includes(i.message)), true);
    const viaMemory = await M.memoryBase(broken);
    check('broken: the memory import refuses it like the app', 'error' in viaMemory, true);
  }

  /* == 5. In der gespeicherten Welt =================================================================================================== */
  {
    const ep = lib.docs('episode')[0];
    const stamp = ep.data._authored;
    await lib.saveDoc('episode', { ...ep.data, _authored: { ...stamp, groups: { ...stamp.groups, 'ls/sila': 9 }, towers: { ...stamp.towers, [id('ls/t/orbita')]: 'zzzzzzz' } } }, ep.id);
    const m1 = lib.docs('media').find((d) => d.data._ref === 'ls/m/iss-1');
    const badPart = await lib.saveDoc('worksheet', { name: 'Zły arkusz', phases: [{ id: 'p1', name: 'Faza', tasks: [{ id: 't1', title: 'Zadanie', towers: ['brak-wiezy'] }] }] });
    await lib.saveBatch([{ sort: 'entity', id: 'luzna-0000-7000-8000-000000000001', kinds: ['question'], data: { form: 'number', prompt: 'Luźna?', answers: ['1'], group: 'ls/sila', scope: 'narrative' } }]);
    const r = M.worldChecks(lib, { cards: (await lib.cards()).cards, media: new Map([[m1.id, 'unreadable']]) });
    const lay = r.findings.filter((f) => f.code.startsWith('layer.'));
    check('world: base changed after authoring, an unreadable media, a bound question without owner, a worksheet that links a missing tower', codes(lay), ['layer.baseChanged', 'layer.boundNoOwner', 'layer.linkGone', 'layer.mediaUnreadable']);
    const bc = of(r, 'layer.baseChanged')[0];
    check('world: base changed names the group that lost members and the tower that changed', [/ls\/sila/.test(bc.message) && /9/.test(bc.message), /Ruch po orbicie/.test(bc.message), bc.entity.name], [true, true, '@ls/ep/iss']);
    check('world: the loose bound question is not "no tower"', r.findings.some((f) => f.code === 'question.noTower' && f.entity?.id === 'luzna-0000-7000-8000-000000000001'), false);
    await lib.saveDoc('episode', ep.data, ep.id);
    await lib.saveBatch([], undefined, [badPart.id]);
    await lib.saveBatch([{ sort: 'entity', id: 'luzna-0000-7000-8000-000000000001', kinds: ['question'], data: { form: 'number', prompt: 'Luźna?', answers: ['1'], group: 'ls/sila', scope: 'narrative', owner: ep.id } }]);
  }

  /* == 6. check_import und der Dienst =================================================================================================== */
  {
    const plain = await M.checkKnowledge(sample);
    const missing = (r) => (r.warnings ?? []).filter((e) => /not attached yet/.test(e));
    check('check_import: a plain JSON names the media it lacks — as notes, no error (S15)', [missing(plain).length, (plain.errors ?? []).length], [2, 0]);
    const zip = await M.checkKnowledge(sample, undefined, ['media/iss-1.mp3', 'media/iss-2.mp3']);
    check('check_import: a ZIP package with both files — no errors', zip.errors ?? [], []);
    const half = await M.checkKnowledge(sample, undefined, ['media/iss-1.mp3']);
    check('check_import: the package lacks one file — that one is named', [missing(half).length, missing(half).every((e) => e.includes('media/iss-2.mp3'))], [1, true]);

    const named = M.nameIn(lib);
    const snapshot = {
      library: lib.libraryId, name: 'Warstwy', madeAt: '2026-12-11T10:00:00Z',
      kinds: lib.kinds.filter((k) => !k.id.startsWith('~') && !['question', 'work', 'person'].includes(k.id)).map((k) => ({ id: k.id, name: k.name })),
      entries: lib.entities().filter((e) => lib.isOwn(e.id)).map((e) => ({ id: e.id, kind: e.kinds[0], kinds: e.kinds, ...(typeof lib.entry(e.id)?.data._ref === 'string' ? { ref: lib.entry(e.id).data._ref } : {}), data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('_'))) })),
      setup: { course: (await M.exportSetup(lib, 'Warstwy')).course, feedback: M.feedbackForAi(lib, named) }
    };
    const here = M.worldChecks(lib, { cards: (await lib.cards()).cards });
    const { bundle } = await import(pathToFileURL(join(process.cwd(), 'scripts/import-check-bundle.mjs')).href);
    const fresh = await bundle();
    const ctx = vm.createContext({});
    vm.runInContext('delete globalThis.Intl;', ctx);
    vm.runInContext(fresh.js, ctx);
    const locales = JSON.parse(fresh.locales);
    const there = JSON.parse(await ctx.recreatioWorldChecks(JSON.stringify({ base: snapshot, lang: 'en' }), JSON.stringify(locales)));
    const key = (f) => `${f.code}|${f.weight}|${f.entity?.name ?? ''}`;
    check('server: the owner documents keep their ids (no id lost)', there.restored.missing, 0);
    check('server: same layer and question findings as the app (no owner lost on the way)', there.findings.filter((f) => f.code.startsWith('layer.') || f.code.startsWith('question.')).map(key).sort(), here.findings.filter((f) => f.code.startsWith('layer.') || f.code.startsWith('question.')).map(key).sort());
    const m1 = lib.docs('media').find((d) => d.data._ref === 'ls/m/iss-1');
    const told = JSON.parse(await ctx.recreatioWorldChecks(JSON.stringify({ base: snapshot, lang: 'en', media: { [m1.id]: 'missing' } }), JSON.stringify(locales)));
    check('server: the file rows it knows (media states) reach the check', codes(told.findings.filter((f) => f.code.startsWith('layer.'))), ['layer.mediaNoFile']);
    const chk = JSON.parse(await ctx.recreatioImportCheck(JSON.stringify({ format: 'knowledge-base', document: sample, lang: 'en', packageFiles: ['media/iss-1.mp3', 'media/iss-2.mp3'] }), JSON.stringify(locales)));
    check('server: check_import with the package listing', chk.errors ?? [], []);
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
