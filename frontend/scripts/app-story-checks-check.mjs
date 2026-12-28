/**
 * 2026-12-13 — GESCHICHTEN, P4 (documentation/cogita-stories/SPEC.md §5–§6, DESIGN.md §4 P4): Import, check_import und die Prüfungen
 * `story.*` — ohne Browser und ohne Dienst:
 *   1. VTT aus dem Paket in "sync" (Schritte, Folien, Odcinki), Fehler je Zeile, eine Datei nach dem Dateinamen gefunden; ein neuer Import
 *      mit berichtigter VTT ersetzt die Spannen an derselben Stelle (dieselben Kennungen);
 *   2. `fixtures/story-broken.json`: jede Regel findet ihr wirkliches Problem — in der Vorschau des Imports (must blockiert) und in der
 *      Kontrolle der Welt (gespeichert ohne Prüfung) dieselben Codes;
 *   3. eine gewollte Geschichte (Sackgassen einer Wahl, die zurückkehren, ein neuer Versuch mit einer ANDEREN Frage der Gruppe (S19), Reaktionsfolien, Zweige, die wieder
 *      zusammenlaufen, Musik, die aufhört, Vorhersage ohne Weg „źle", ein Bild mit alt, Spannen, die passen): KEIN story.*-Befund, keine
 *      Pfad-Prüfung, kein layer.boundInBaseFlow, kein question.untaught/noTower/flash für ihre gebundenen Fragen;
 *   4. die Vorschau der Abläufe (`flowIssues`): an einem Ablauf eines Odcinek keine Modi, kein offTopic/repeatsMain, Unerreichbares nur
 *      als story.unreachable; ein Medium eines Schrittes, das es nicht gibt, bleibt als "@name" stehen;
 *   5. check_import (`importCheck/knowledge.ts`): mit den Texten der VTT-Dateien keine Warnung story.vtt, ohne sie eine.
 *
 *   node scripts/app-story-checks-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-checks-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { layerFindings, layerProblems } from '${app}cogita/layers/layerChecks';
export { storyIssues } from '${app}cogita/layers/storyChecks';
export { withSyncFiles, syncFilesOf, packageText, syncProblemText, mediaPackagePath } from '${app}cogita/layers/layersImport';
export { planImport, applyImport, importProblems, flowIssues } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
export { memoryBase } from '${app}cogita/memoryBase';
export { MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { flowsOf } from '${app}cogita/worldmap/wmInput';
export { slideSteps, handMediaOf, setStepMedia } from '${app}cogita/story/storyMediaEdit';
export { readStepMedia } from '${app}cogita/story/storyCore';
export { StoryMediaEditor, StepMediaSheet } from '${app}cogita/story/StoryMediaEditor';
export { readEpisode, episodeJson } from '${app}cogita/layers/layers';
export { catalogOf, resolveWays } from '${app}cogita/choose/chooseModel';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const uniq = (xs) => [...new Set(xs)].sort();
const storyCodes = (list) => uniq(list.map((x) => x.code).filter((c) => c.startsWith('story.')));

/* == 1. VTT aus dem Paket ============================================================================================================== */
{
  const course = {
    format: 'recreatio.cogita.course',
    flows: [{ ref: '@v/f', name: 'V', graph: { nodes: [{ id: 's1', type: 'show', config: { of: '@v/s', syncFile: 'media/s1.vtt', sync: [{ t: [0, 1], text: 'stare' }] } }, { id: 's2', type: 'show', config: { syncFile: 'gdzies/s2.vtt' } }, { id: 's3', type: 'show', config: { syncFile: 'media/brak.vtt' } }], edges: [] } }],
    episodes: [{ ref: '@v/ep', name: 'Ep', syncFile: 'media/calosc.vtt' }],
    entities: [{ ref: '@v/s', data: { syncFile: 'media/slajd.vtt' } }]
  };
  check('syncFilesOf: steps, episodes, entries', M.syncFilesOf(course), ['media/s1.vtt', 'gdzies/s2.vtt', 'media/brak.vtt', 'media/calosc.vtt', 'media/slajd.vtt']);
  const texts = new Map([
    ['media/s1.vtt', 'WEBVTT\n\n00:00.000 --> 00:02.400\nKlasa stoi w Jaskini Łokietka.\n\n00:02.400 --> 00:05.000\nPrzewodnik świeci latarką.\n'],
    ['media/s2.vtt', 'bez nagłówka\n\n00:01.000 --> zła\nNic.\n\n00:02.000 --> 00:03.000\nDruga.\n'],
    ['media/calosc.vtt', 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:03.000\n<v Narrator>Raz</v>\n'],
    ['media/slajd.vtt', 'WEBVTT\n\n00:00.000 --> 00:01.000\nSlajd.\n']
  ]);
  const r = M.withSyncFiles(course, (p) => M.packageText(texts, p));
  const flow = r.course.flows[0].graph.nodes;
  check('a step\'s VTT replaces its inline sync (the file is the newer version); syncFile kept as provenance',
    [flow[0].config.sync, flow[0].config.syncFile], [[{ t: [0, 2.4], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [2.4, 5], text: 'Przewodnik świeci latarką.' }], 'media/s1.vtt']);
  check('a VTT found by its file name (another folder); its broken lines reported, the readable cues kept', [flow[1].config.sync, r.problems.map((p) => [p.path, p.line, p.reason])],
    [[{ t: [2, 3], text: 'Druga.' }], [['gdzies/s2.vtt', 1, 'header'], ['gdzies/s2.vtt', 3, 'time']]]);
  check('a missing VTT leaves the step untouched (story.vtt reports it later)', 'sync' in flow[2].config, false);
  check('episode and entry VTT read', [r.course.episodes[0].sync, r.course.entities[0].data.sync, r.read], [[{ t: [0, 3], text: 'Raz' }], [{ t: [0, 1], text: 'Slajd.' }], 4]);
  check('the input course is not changed', course.flows[0].graph.nodes[0].config.sync, [{ t: [0, 1], text: 'stare' }]);
  /* 2026-12-13 — the import review keeps its decisions on the document object: with no VTT to read, the SAME object comes back
     (a copy on every preview made "Accept all" decide for a copy nobody asked again). */
  const plain = { flows: [{ graph: { nodes: [{ id: 'a', type: 'show', config: { syncFile: 'media/none.vtt' } }] } }], entities: [] };
  check('nothing to read → the same document object (import review keeps its decisions)', [M.withSyncFiles(plain, () => undefined).course === plain, M.withSyncFiles({ entities: [] }, () => undefined).course !== null], [true, true]);
  check('a VTT problem as a preview line names the place, file, line and reason', /V.*s2.*gdzies\/s2\.vtt.*3.*cannot be read/.test(M.syncProblemText(r.problems[1])), true);
  check('image media get their extension in the package', [M.mediaPackagePath('m', { _ref: 'w/m/img', mime: 'image/webp' }), M.mediaPackagePath('m', { _ref: 'w/m/svg', mime: 'image/svg+xml' })], ['media/w-m-img.webp', 'media/w-m-svg.svg']);
}

/* == 2. Die kaputte Geschichte ========================================================================================================= */
const broken = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/story-broken.json'), 'utf8'));
const brokenMedia = new Map([['media/a1.mp3', 'ok'], ['media/img.png', 'ok'], ['media/muzyka.mp3', 'unreadable'], ['media/dlugi.mp3', 'ok'], ['media/calosc.mp3', 'ok']]);
const MUST = ['story.checkpointStep', 'story.choiceNoWayOn', 'story.flowMissing', 'story.mediaMissing', 'story.mediaUnreadable', 'story.otherOwner', 'story.pastEnd', 'story.syncOrder', 'story.unreachable'];
const SHOULD = ['story.choiceWayOnTaken', 'story.imageNoAlt', 'story.mediaKind', 'story.needsBoth', 'story.noNeeds', 'story.questionRepeated', 'story.syncUnmatched', 'story.wrongNowhere'];
const INFO = ['story.branchNoRejoin', 'story.musicNeverStops', 'story.needsGap', 'story.noAudio', 'story.vtt'];
{
  const lib = new M.CogitaLibrary(new M.MemoryStore('story-broken', 'area'), true);
  const plan = M.planImport(lib, broken);
  if ('error' in plan) throw new Error(plan.error);
  const flowData = plan.docs.find((d) => d.kind === 'flow' && d.data._ref === 'b/f/zly').data;
  check('a step\'s medium that does not exist stays "@name" (no silent drop)', flowData.graph.nodes.find((n) => n.id === 's2').config.audio, '@b/m/brak');
  const A1 = plan.docs.find((d) => d.kind === 'media' && d.data._ref === 'b/m/a1').id;
  check('a step\'s "audio" resolves to the media doc (PREFER media)', flowData.graph.nodes.find((n) => n.id === 's1').config.audio, A1);
  const found = M.layerProblems(lib, plan, brokenMedia);
  check('import preview: every story.* rule finds its problem', storyCodes(found), uniq([...MUST, ...SHOULD, ...INFO]));
  const weightOf = (code) => uniq(found.filter((x) => x.code === code).map((x) => x.weight));
  check('weights: must / should / info as in SPEC §6', [MUST.map(weightOf), SHOULD.map(weightOf), INFO.map(weightOf)], [MUST.map(() => ['must']), SHOULD.map(() => ['should']), INFO.map(() => ['info'])]);
  const msgs = (code) => found.filter((x) => x.code === code).map((x) => x.message);
  check('unreachable names the loose step', msgs('story.unreachable').some((m) => /“x”/.test(m)), true);
  check('choiceNoWayOn: the choice whose options all return', msgs('story.choiceNoWayOn').some((m) => /“ch”/.test(m)), true);
  check('otherOwner: another episode\'s question in this flow (and not the flow\'s own)', [msgs('story.otherOwner').some((m) => /innego/.test(m)), msgs('story.otherOwner').some((m) => /Jan, z czego/.test(m))], [true, false]);
  check('mediaMissing: a step medium without doc — the portrait of a "speaker" is not asked for (2026-12-26: it is not shown)', [msgs('story.mediaMissing').some((m) => /@b\/m\/brak/.test(m)), msgs('story.mediaMissing').some((m) => /nie-ma-portretu/.test(m))], [true, false]);
  check('pastEnd: a sync span after the clip, a step "at" after the long recording', [msgs('story.pastEnd').some((m) => /Scena 1/.test(m) && /0:12/.test(m)), msgs('story.pastEnd').some((m) => /“b”.*2:00/.test(m))], [true, true]);
  check('syncOrder: a reversed span (step) and spans out of order (episode)', [msgs('story.syncOrder').some((m) => /“s1”/.test(m)), msgs('story.syncOrder').some((m) => /Jedno nagranie/.test(m))], [true, true]);
  check('syncUnmatched: one finding per unmatched span — only the sentence that is not on the slide', msgs('story.syncUnmatched').map((m) => /Tego zdania/.test(m)), [true]);
  check('vtt: a syncFile that was not read (the step; the episode has its spans inline)', [msgs('story.vtt').length, /“s3”.*media\/s3\.vtt/.test(msgs('story.vtt')[0])], [1, true]);
  check('mediaKind: an image under "video"', msgs('story.mediaKind').some((m) => /“video”/.test(m)), true);
  check('imageNoAlt: in the episode flow and on a plain path (media are checked on every flow)', [msgs('story.imageNoAlt').some((m) => /Zła opowieść/.test(m)), msgs('story.imageNoAlt').some((m) => /Zwykła ścieżka/.test(m))], [true, true]);
  /* 2026-12-20 — a story says what it needs and what it introduces; how it asks (or whether) is the author's free choice. */
  check('noNeeds: the episodes that say neither "needs" nor "introduces" (an empty list is an answer)', msgs('story.noNeeds').map((m) => [/Zły odcinek|Bez ścieżki/.test(m), /"needs", "introduces"/.test(m)]), [[true, true], [true, true]]);
  check('needsBoth: a tower in both lists', msgs('story.needsBoth').map((m) => /Jedno nagranie/.test(m) && /Wapień/.test(m)), [true]);
  check('needsGap: what stands directly before an introduced tower is in neither list', msgs('story.needsGap').map((m) => /Jedno nagranie/.test(m) && /Skały/.test(m)), [true]);
  check('400 s of listening without a question: no finding', found.some((x) => /400|6:40|longListening/.test(x.code + x.message)), false);
  check('wrongNowhere: q1 has no "wrong" exit', msgs('story.wrongNowhere').some((m) => /“q1”/.test(m)), true);
  check('branchNoRejoin: q2 right goes on, wrong ends — they never meet', msgs('story.branchNoRejoin').some((m) => /“q2”/.test(m)), true);
  /* 2026-12-13 (S18/S19) — eine Frage nie zweimal gleich; eine Wahl "once", deren Weg weiter zu ihr zurückführt. */
  check('questionRepeated: a loop back to the question step (qa ← h) and two steps naming the same question (qa, qb)',
    [msgs('story.questionRepeated').some((m) => /“qa”/.test(m) && /way leads back/.test(m)), msgs('story.questionRepeated').some((m) => /“qa”, “qb”/.test(m) && /several steps/.test(m))], [true, true]);
  check('choiceWayOnTaken: the only way on (Iść dalej → qb → wrong → back to ch2) is struck out on return', msgs('story.choiceWayOnTaken').some((m) => /“ch2”/.test(m) && /Iść dalej/.test(m)), true);
  check('choiceWayOnTaken: not on a choice without any way on (ch — that is choiceNoWayOn)', msgs('story.choiceWayOnTaken').some((m) => /“ch”/.test(m)), false);
  check('no structure rule on a plain path (only its media)', found.filter((x) => /Zwykła ścieżka/.test(x.message)).map((x) => x.code), ['story.imageNoAlt']);
  check('an episode flow is never layer.boundInBaseFlow (story.otherOwner takes it)', found.filter((x) => x.code === 'layer.boundInBaseFlow').length, 0);
  /* S15 — das JSON allein (keine Datei angehängt): erklärte Medien ohne Datei sind ein Hinweis, Zeiten werden ohne Datei nicht geprüft. */
  const bare = M.layerProblems(lib, plan);
  check('JSON alone: declared media without a file are story.mediaNoFile (info), never a must; no pastEnd without the file',
    [uniq(bare.filter((x) => x.code === 'story.mediaNoFile').map((x) => x.weight)), bare.filter((x) => x.code === 'story.mediaNoFile').length >= 4, bare.some((x) => x.code === 'story.pastEnd'), bare.some((x) => x.code === 'story.mediaMissing' && /@b\/m\/brak/.test(x.message))],
    [['info'], true, false, true]);
  const blocked = M.importProblems(lib, plan, brokenMedia).blocked;
  const kept = M.importProblems(lib, plan, brokenMedia).kept;
  check('the import is blocked by the musts — story.otherOwner only warns there (the player skips the step, P4-2)',
    [MUST.filter((c) => c !== 'story.otherOwner').every((code) => blocked.some((b) => msgs(code).includes(b))), msgs('story.otherOwner').every((m) => kept.includes(m) && !blocked.includes(m))], [true, true]);

  /* Gespeichert ohne Prüfung (wie eine Welt, die so schon in der Baza steht): die Kontrolle der Welt findet dieselben Codes. */
  await lib.saveBatch([...plan.kinds.map((k) => ({ sort: 'kind', def: k.def, ...(k.marks === undefined ? {} : { marks: k.marks }) }))]);
  const plan2 = M.planImport(lib, broken);
  await lib.saveBatch([
    ...plan2.entities.map((e) => ({ sort: 'entity', id: e.id, kinds: e.kinds, data: e.data, ...(e.marks === undefined ? {} : { marks: e.marks }) })),
    ...plan2.docs.map((d) => ({ sort: 'doc', kind: d.kind, id: d.id, data: d.data }))
  ]);
  const stored = new M.CogitaLibrary(lib.store, false);
  const world = M.worldChecks(stored, { cards: (await stored.cards()).cards, media: brokenMedia });
  check('world checks (get_world_checks): the same story.* codes', storyCodes(world.findings), uniq([...MUST, ...SHOULD, ...INFO]));
  check('world checks: no path.*/line.*/fork.* on episode flows', world.findings.filter((x) => /Zła opowieść|Jedno nagranie|Inny odcinek/.test(x.path?.label ?? '') && /^(path|line|fork|mistakeTag)\./.test(x.code)).length, 0);
}

/* == 3. Eine gewollte Geschichte: keine Befunde ======================================================================================== */
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const say = (of, more = {}) => ({ of, audio: '@g/m/a1', ...more });
const good = {
  format: 'recreatio.cogita.course', version: 1, name: 'Dobra opowieść',
  kinds: [
    { ref: '@g/k/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: '@g/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }, { key: 'o_czym', label: 'O czym', type: 'ref', to: ['@g/k/temat'] }] },
    { ref: '@g/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }, { key: 'image', label: 'Portret', type: 'line' }] }
  ],
  entities: [
    { ref: '@g/t1', kinds: ['@g/k/temat'], data: { nazwa: 'Wapień' } },
    { ref: '@g/s-jaskinia', kinds: ['@g/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka. Przewodnik świeci latarką.', o_czym: '@g/t1' } },
    ...['dobrze', 'pomoc', 'rozwiazanie', 'kupic', 'rozbic', 'van', 'tak', 'nie', 'razem'].map((k) => ({ ref: `@g/s-${k}`, kinds: ['@g/k/slajd'], data: { tytul: k, tekst: `Slajd ${k}.`, o_czym: '@g/t1' } })),
    { ref: '@g/p/jan', kinds: ['@g/k/postac'], data: { imie: 'Jan', image: '@g/m/portret' } },
    { ref: '@g/q-base', kind: 'question', data: { form: 'one', prompt: 'Z czego jest wapień?', options: ['z węglanu wapnia', 'z gipsu'], correct: [0], group: 'wapien', about: ['@g/t1'], explain: ['@g/s-jaskinia'], core: true } },
    { ref: '@g/q-base2', kind: 'question', data: { form: 'one', prompt: 'Co musuje z octem?', options: ['wapień', 'gips'], correct: [0], group: 'ocet', about: ['@g/t1'], explain: ['@g/s-jaskinia'] } },
    { ref: '@g/q-jan', kind: 'question', data: { form: 'one', prompt: 'Jan, z czego jest ta skała?', options: ['z węglanu wapnia', 'z granitu'], correct: [0], group: 'wapien', scope: 'narrative', owner: '@g/ep' } },
    { ref: '@g/q-przewid', kind: 'question', data: { form: 'one', prompt: 'Co się stanie z sową Zenona?', options: ['zamusuje', 'nic'], correct: [0], scope: 'narrative', owner: '@g/ep' } }
  ],
  media: [
    { ref: '@g/m/a1', name: 'Głos', mime: 'audio/mpeg', duration: 20, package: 'media/a1.mp3' },
    { ref: '@g/m/muzyka', name: 'Muzyka', mime: 'audio/mpeg', duration: 90, package: 'media/muzyka.mp3' },
    { ref: '@g/m/img', name: 'Jaskinia', mime: 'image/webp', package: 'media/img.webp' },
    { ref: '@g/m/portret', name: 'Jan', mime: 'image/png', package: 'media/jan.png' }
  ],
  flows: [{
    ref: '@g/f', name: 'Dobra opowieść', use: 'episode', start: 's1',
    graph: {
      nodes: [
        node('s1', 'show', say('@g/s-jaskinia', { image: '@g/m/img', alt: 'Klasa w jaskini', music: '@g/m/muzyka', speaker: '@g/p/jan', sync: [{ t: [0, 2.4], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [2.4, 5], text: 'Przewodnik świeci latarką.' }] })),
        /* Dialog (S19): richtig → Reaktion; falsch → Hilfe → eine ANDERE Frage derselben Gruppe; noch einmal falsch: die Geschichte löst es. */
        node('q1', 'question', say('@g/q-jan')),
        node('r1', 'show', say('@g/s-dobrze', { speaker: '@g/p/jan' })),
        node('help', 'show', say('@g/s-pomoc')),
        node('q1b', 'question', say('@g/q-base')),
        node('solve', 'show', say('@g/s-rozwiazanie')),
        /* Vorhersage: zählt nie, braucht keinen Weg „źle" (beide Ausgänge gleich). */
        node('q2', 'question', say('@g/q-przewid', { predict: true })),
        /* Wahl mit Sackgassen, die zur Wahl zurückkehren. */
        node('ch', 'choice', say('@g/s-van', { options: [{ label: 'Kupić drugą' }, { label: 'Rozbić naszą' }, { label: 'Pod furgonetkę' }] })),
        node('d1', 'show', say('@g/s-kupic')),
        node('d2', 'show', say('@g/s-rozbic')),
        node('m1', 'show', say('@g/s-van', { music: null })),
        /* Frage der Basis mit Reaktionen, die wieder zusammenlaufen. */
        node('q3', 'question', say('@g/q-base2')),
        node('rt', 'show', say('@g/s-tak')),
        node('rf', 'show', say('@g/s-nie')),
        node('j', 'show', say('@g/s-razem')),
        node('z', 'end')
      ],
      edges: [
        edge('s1', 'next', 'q1'), edge('q1', 'right', 'r1'), edge('q1', 'wrong', 'help'), edge('help', 'next', 'q1b'), edge('q1b', 'right', 'r1'), edge('q1b', 'wrong', 'solve'), edge('solve', 'next', 'q2'), edge('r1', 'next', 'q2'), edge('q2', 'right', 'ch'), edge('q2', 'wrong', 'ch'),
        edge('ch', 'o0', 'd1'), edge('d1', 'next', 'ch'), edge('ch', 'o1', 'd2'), edge('d2', 'next', 'ch'), edge('ch', 'o2', 'm1'), edge('m1', 'next', 'q3'),
        edge('q3', 'right', 'rt'), edge('q3', 'wrong', 'rf'), edge('rt', 'next', 'j'), edge('rf', 'next', 'j'), edge('j', 'next', 'z')
      ]
    }
  },
  /* Ein Pfad der Basis, der den Turm lehrt (damit die Basisfragen gelehrt sind). */
  {
    ref: '@g/f/baza', name: 'Wapień', start: 'a',
    graph: { nodes: [node('a', 'show', { of: '@g/s-jaskinia' }), node('b', 'question', { of: '@g/q-base' }), node('c', 'question', { of: '@g/q-base2' }), node('z', 'end')],
      edges: [edge('a', 'next', 'b'), edge('b', 'right', 'c'), edge('b', 'wrong', 'a'), edge('c', 'right', 'z'), edge('c', 'wrong', 'a')] }
  }],
  episodes: [{ ref: '@g/ep', name: 'Sowa', kind: 'audio', towers: ['@g/t1'], needs: [], introduces: ['@g/t1'], flow: '@g/f', checkpoints: [{ id: 'c1', after: 'j', name: 'Po furgonetce' }] }]
};
const goodMedia = new Map([['media/a1.mp3', 'ok'], ['media/muzyka.mp3', 'ok'], ['media/img.webp', 'ok'], ['media/jan.png', 'ok']]);
{
  const made = await M.memoryBase(good, { media: goodMedia });
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const plan = M.planImport(made.writer, good);
  check('the intentional story: no story.* finding in the import preview (re-import onto itself)', storyCodes(M.layerProblems(made.writer, plan, goodMedia)), []);
  const layer = M.layerFindings(lib, goodMedia);
  check('the intentional story: no story.* and no layer.* finding in the world', layer.map((x) => x.code), []);
  const world = M.worldChecks(lib, { cards: (await lib.cards()).cards, media: goodMedia });
  const F = lib.docs('flow').find((d) => d.data._ref === 'g/f').id;
  const onStory = world.findings.filter((x) => x.path?.id === F || x.entity?.id === F);
  check('world checks: nothing on the episode flow (no path.*, flow.preview, story.*)', onStory.map((x) => x.code), []);
  const jan = lib.byImportRef('g/q-jan')?.id;
  check('its narrative questions: no question.untaught / noTower / flash, no layer.boundInBaseFlow', world.findings.filter((x) => (x.entity?.id === jan || /Jan, z czego/.test(x.message)) && ['question.untaught', 'question.noTower', 'question.flash', 'layer.boundInBaseFlow'].includes(x.code)).map((x) => x.code), []);
  check('the episode flow is no tower path', M.flowsOf(lib).some((f) => f.id === F), false);
  check('import warnings: nothing about this story (modes, help off topic, unreachable)', made.warnings.filter((w) => /Dobra opowieść/.test(w)), []);

  /* 4. Re-Import mit berichtigter VTT: dieselben Kennungen, neue Spannen. */
  const withVtt = JSON.parse(JSON.stringify(good));
  withVtt.flows[0].graph.nodes[0].config.syncFile = 'media/s1.vtt';
  const vtt = new Map([['media/s1.vtt', 'WEBVTT\n\n00:00.000 --> 00:03.000\nKlasa stoi w Jaskini Łokietka.\n\n00:03.000 --> 00:06.000\nPrzewodnik świeci latarką.\n']]);
  const fixed = M.withSyncFiles(withVtt, (p) => M.packageText(vtt, p)).course;
  const plan2 = M.planImport(made.writer, fixed);
  const before = made.writer.docs('flow').find((d) => d.id === F);
  await M.applyImport(made.writer, plan2, () => undefined, [], goodMedia);
  const after = made.writer.docs('flow').find((d) => d.data._ref === 'g/f');
  check('re-import with a corrected VTT: the same flow doc and step, the spans replaced in place',
    [after.id === before.id, after.data.graph.nodes.find((n) => n.id === 's1').config.sync, after.data.graph.nodes.find((n) => n.id === 's1').config.syncFile],
    [true, [{ t: [0, 3], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [3, 6], text: 'Przewodnik świeci latarką.' }], 'media/s1.vtt']);
}

/* == 3b. Plain retry loops (P5's report): no branch — but since S19 (2026-12-13) each one asks the same question again: story.questionRepeated */
{
  const loops = JSON.parse(JSON.stringify(good));
  loops.name = 'Pętle';
  loops.episodes = [{ ref: '@g/ep', name: 'Sowa', kind: 'story', towers: ['@g/t1'], needs: [], introduces: ['@g/t1'], flow: '@g/f' }];
  loops.flows[0] = {
    ref: '@g/f', name: 'Pętle', use: 'episode', start: 's0',
    graph: {
      nodes: [
        node('s0', 'show', { of: '@g/s-jaskinia' }),
        /* wrong → help → back to the question */
        node('q1', 'question', { of: '@g/q-jan' }), node('h1', 'show', { of: '@g/s-pomoc' }),
        /* wrong → help → back to an EARLIER step (the slide before the question) */
        node('s2', 'show', { of: '@g/s-van' }), node('q2', 'question', { of: '@g/q-base2' }), node('h2', 'show', { of: '@g/s-nie' }),
        /* the shorthand: "retry" (help slides, then the same question again) */
        node('q3', 'question', { of: '@g/q-base', retry: { after: ['@g/s-rozwiazanie'], max: 1 } }),
        node('z', 'end')
      ],
      edges: [
        edge('s0', 'next', 'q1'), edge('q1', 'right', 's2'), edge('q1', 'wrong', 'h1'), edge('h1', 'next', 'q1'),
        edge('s2', 'next', 'q2'), edge('q2', 'right', 'q3'), edge('q2', 'wrong', 'h2'), edge('h2', 'next', 's2'),
        edge('q3', 'right', 'z'), edge('q3', 'wrong', 'z')
      ]
    }
  };
  /* 2026-12-28 — no step predicts this bound question any more: with a right answer and no group it blocks again; only predicted it does not (the good story above). */
  const unasked = await M.memoryBase(loops, { media: goodMedia });
  check('a bound question with a right answer and no group: blocked unless every step that asks it is a prediction', 'error' in unasked && unasked.error.includes('sową Zenona'), true);
  loops.entities = loops.entities.filter((e) => e.ref !== '@g/q-przewid');
  const made = await M.memoryBase(loops, { media: goodMedia });
  if ('error' in made) throw new Error(made.error);
  const found = M.layerFindings(made.lib, goodMedia).filter((x) => x.code.startsWith('story.'));
  check('retry loops (back to the question, back to an earlier step, the "retry" shorthand): only story.questionRepeated (should), one per question step',
    [uniq(found.map((x) => `${x.code}/${x.weight}`)), ['q1', 'q2', 'q3'].map((q) => found.filter((x) => x.code === 'story.questionRepeated' && x.message.includes(`“${q}”`)).length)], [['story.questionRepeated/should'], [1, 1, 1]]);
}

/* == 5. check_import ==================================================================================================================== */
{
  const doc = JSON.parse(JSON.stringify(good));
  doc.flows[0].graph.nodes[0].config.syncFile = 'media/s1.vtt';
  delete doc.flows[0].graph.nodes[0].config.sync;
  const files = ['media/a1.mp3', 'media/muzyka.mp3', 'media/img.webp', 'media/jan.png', 'media/s1.vtt'];
  const texts = new Map([['media/s1.vtt', 'WEBVTT\n\n00:00.000 --> 00:02.400\nKlasa stoi w Jaskini Łokietka.\n\n00:03.000 --> zle\nX\n']]);
  const withTexts = await M.checkKnowledge(doc, undefined, files, texts);
  const blind = await M.checkKnowledge(doc, undefined, files);
  check('check_import with the VTT texts: no error, no "not read", the broken VTT line warned',
    [withTexts.errors.length, withTexts.warnings.some((w) => /is not attached/.test(w)), withTexts.warnings.some((w) => /s1\.vtt, line 6/.test(w))], [0, false, true]);
  check('check_import without them: the VTT "not attached" note', blind.warnings.some((w) => /s1\.vtt is not attached/.test(w)), true);
  const noFiles = await M.checkKnowledge(good);
  check('check_import (MCP) of the JSON alone, without any file: no error — the media are only notes', [noFiles.errors, noFiles.warnings.some((w) => /not attached yet/.test(w))], [[], true]);
  const bad = await M.checkKnowledge(broken, undefined, ['media/a1.mp3', 'media/img.png', 'media/muzyka.mp3', 'media/dlugi.mp3', 'media/calosc.mp3']);
  check('check_import of the broken story: blocked with the story musts', [bad.errors.some((e) => /no way from the start/.test(e)), bad.errors.some((e) => /does not exist — the episode cannot start/.test(e)), bad.errors.some((e) => /leads back to it/.test(e))], [true, true, true]);
}

/* 5. Bilder und Ton von Hand (2026-12-14, story/StoryMediaEditor.tsx): dieselben Schlüssel wie der Import, der Spieler liest sie. */
{
  const g = { nodes: [node('z', 'end'), node('q', 'question', { of: 'Q' }), node('c', 'condition'), node('a', 'show', { of: 'S', sync: [{ from: 0, to: 1, text: 'x' }], audio: 'old' }), node('x', 'show')],
    edges: [edge('a', 'next', 'c'), edge('c', 'yes', 'q'), edge('q', 'right', 'z')] };
  check('hand media: the slides in the order of the story (from the start), logic steps left out, unreachable ones last', M.slideSteps(g, 'a').map((n) => n.id), ['a', 'q', 'z', 'x']);
  check('hand media: what the slide entry carries shows as "from the slide"; the step wins', [M.handMediaOf({}, { image: 'pic' }).image, M.handMediaOf({ image: 'own' }, { image: 'pic' }).image], [{ value: 'pic', fromSlide: true }, { value: 'own', fromSlide: false }]);
  let h = M.setStepMedia(g, 'x', 'image', 'm-img');
  h = M.setStepMedia(h, 'x', 'alt', 'An owl on a branch');
  const x = h.nodes.find((n) => n.id === 'x').config;
  check('hand media: picture and its description written into the step (keys image, alt) — the player reads them', [x, M.readStepMedia(x).image, M.readStepMedia(x).alt], [{ image: 'm-img', alt: 'An owl on a branch' }, 'm-img', 'An owl on a branch']);
  check('hand media: removing the picture takes its description along', M.setStepMedia(h, 'x', 'image', '').nodes.find((n) => n.id === 'x').config, {});
  const a2 = M.setStepMedia(g, 'a', 'audio', 'new').nodes.find((n) => n.id === 'a').config;
  check('hand media: a new recording drops the old text–sound spans (they timed the old file); the same one keeps them', [a2.audio, 'sync' in a2, 'sync' in M.setStepMedia(g, 'a', 'audio', 'old').nodes.find((n) => n.id === 'a').config], ['new', false, true]);
  check('hand media: other steps and the edges untouched', [M.setStepMedia(g, 'x', 'image', 'm').nodes.filter((n) => n.id !== 'x'), M.setStepMedia(g, 'x', 'image', 'm').edges], [g.nodes.filter((n) => n.id !== 'x'), g.edges]);

  const made = await M.memoryBase(good, { media: goodMedia });
  if ('error' in made) throw new Error(made.error);
  const lib = made.writer;
  const F = lib.docs('flow').find((d) => d.data._ref === 'g/f');
  const img = lib.docs('media').find((d) => /image\//.test(String(d.data.mime ?? '')));
  const flowGraph = { nodes: F.data.graph.nodes, edges: F.data.graph.edges };
  const html = M.renderToStaticMarkup(M.createElement(M.StoryMediaEditor, { graph: flowGraph, start: F.data.start, lib, writes: true, open: true, onChange: () => undefined }));
  const shown = M.slideSteps(flowGraph, F.data.start).length;
  check('hand media editor: one row per slide of the episode flow, a picture and a sound slot each, buttons to add or change', [
    (html.match(/data-story-media-step=/g) ?? []).length, (html.match(/data-story-media-slot="image"/g) ?? []).length, (html.match(/data-story-media-slot="audio"/g) ?? []).length, /data-story-media-choose="image"/.test(html)
  ], [shown, shown, shown, true]);
  check('hand media editor: read-only for readers (no add/change/remove)', /data-story-media-choose|data-story-media-remove/.test(M.renderToStaticMarkup(M.createElement(M.StoryMediaEditor, { graph: flowGraph, start: F.data.start, lib, writes: false, onChange: () => undefined }))), false);
  /* Ein Bild von Hand an die erste Folie, gespeichert wie der Editor speichert — die Prüfungen der Geschichte bleiben still. */
  const first = M.slideSteps(flowGraph, F.data.start)[0].id;
  const g2 = M.setStepMedia(M.setStepMedia(flowGraph, first, 'image', img.id), first, 'alt', 'A cave with a lantern');
  await lib.saveDoc('flow', { ...F.data, graph: g2 }, F.id);
  const saved = lib.docs('flow').find((d) => d.id === F.id).data.graph.nodes.find((n) => n.id === first).config;
  check('hand media: saved with the flow, the player reads the picture', [saved.image, M.readStepMedia(saved).alt], [img.id, 'A cave with a lantern']);
  check('hand media: no story.* / layer.* finding after the change', M.layerFindings(made.lib, goodMedia).map((f) => f.code), []);
  const sheet = M.renderToStaticMarkup(M.createElement(M.StepMediaSheet, { lib, flowId: F.id, step: { id: first, config: saved }, slide: null, onSaved: () => undefined }));
  check('the sheet in the player (⋯): this slide only, its picture shown, the description, save', [/data-step-media=/.test(sheet), /data-story-media-slot="image"/.test(sheet), /data-step-media-alt=/.test(sheet), /data-step-media-save=/.test(sheet)], [true, true, true, true]);

  /* Das Bild der Geschichte selbst und eines Arbeitsraums: gelesen, geschrieben, auf der Karte im „Wybór nauki“. */
  const ep = M.readEpisode('e1', { name: 'Sowa', kind: 'story', towers: [], flow: 'f', image: '@g/m-cover', alt: 'An owl with a crack' });
  check('episode picture: read and written back (image, alt); none — no keys', [[ep.image, ep.alt], M.episodeJson(ep).image, M.episodeJson(ep).alt, 'image' in M.episodeJson(M.readEpisode('e2', { name: 'x', kind: 'story' }))], [['@g/m-cover', 'An owl with a crack'], '@g/m-cover', 'An owl with a crack', false]);
  const cat = M.catalogOf({ docs: (k) => (k === 'episode' ? [{ id: 'e1', data: { name: 'Sowa', image: 'm1', alt: 'Owl' } }, { id: 'e2', data: { name: 'Plain' } }] : k === 'worksheet' ? [{ id: 'w1', data: { name: 'Lab', brief: { image: 'g1' } } }] : []) });
  const ways = M.resolveWays([{ kind: 'episode', ref: '*', title: '', text: '', role: '' }, { kind: 'worksheet', ref: '*', title: '', text: '', role: '' }], cat).ways;
  check('Wybór nauki: the story and the laboratory bring their own picture to their card', ways.map((w) => w.cover ?? null), [{ ref: 'm1', alt: 'Owl' }, null, { ref: 'g1' }]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
