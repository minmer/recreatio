/**
 * 2026-12-11 — DAS FORMAT DER SCHICHTEN FÜR MCP (P6, documentation/cogita-layers/DESIGN.md §8), ohne Browser und ohne Dienst:
 *   1. die Beschreibung des Kursformats trägt den Teil „Warstwy" mit jedem Schlüssel und das vollständige Beispiel wörtlich;
 *   2. das Beispiel (`LAYERS_EXAMPLE`) geht durch den Import der App (`planImport` → `importProblems` → `applyImport`) ohne Fehler,
 *      wenn seine Medien im Paket stehen — und ohne Paket meldet der Import die fehlenden Medien;
 *   3. nach dem Import: gebundene Fragen nicht unter den Karten, aber in `contextCards`; Odcinki, Arkusze, Zajęcia im Export,
 *      der Besitzer als @name; die Kontrolle der Schichten ohne `must`;
 *   4. die Abschrift für MCP: `cards.scopes` (Zahlen je Kontext, Besitzer mit ihren Fragen, keine Waisen), nichts bei einer Baza
 *      ohne Schichten;
 *   5. die Leitfäden: guide-layers liegt da und erklärt das Überführen der drei Erzählarten.
 *
 *   node scripts/app-layers-format-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-layers-format-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { LAYERS_EXAMPLE, layersDescription, STORY_FORMAT_EXAMPLE, storiesDescription } from '${app}cogita/layers/layersFormat';
export { episodeMediaForAi } from '${app}aiAccess/aiSnapshot';
export { planImport, importProblems, applyImport, exportCourse, courseDescription } from '${app}cogita/json';
export { layerFindings } from '${app}cogita/layers/layerChecks';
export { MemoryStore, memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { scopesForAi } from '${app}aiAccess/aiSnapshot';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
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
const EX = M.LAYERS_EXAMPLE;

/* == 1. Die Beschreibung ============================================================================================================ */
{
  const part = M.layersDescription();
  const whole = M.courseDescription();
  check('the course description carries the part „Warstwy" (P5 calls layersDescription once)', whole.includes(part), true);
  check('the part carries the complete example verbatim', part.includes(JSON.stringify(EX)), true);
  const keys = ['"scope"', '"owner"', '"sigFigs"', '"media"', '"package"', '"duration"', '"episodes"', '"segments"', '"markers"', '"checkpoints"', '"questions"', '"links"',
    '"after"', '"at"', '"from"', '"worksheets"', '"phases"', '"purpose"', '"tasks"', '"steps"', '"final"', '"formula"', '"hints"', '"solution"', '"selfCheck"', '"space"',
    '"classSessions"', '"forClass"', '"items"', '"note"', 'cards.scopes', 'guide-layers', 'start_upload', 'layer.boundNoBase', 'layer.baseChanged', 'layer.unlinked'];
  check('the part names every key, the setup field, the guide and the checks', keys.filter((k) => !part.includes(k)), []);
}

/* == 2./3. Das Beispiel durch den Import ============================================================================================ */
const packaged = new Map(EX.media.map((m) => [m.package, 'ok']));
/* 2026-12-26 (guide-good-world 1.7, 1.15) — das Beispiel zeigt die Stunde als Geschichte mit Lehrkraft und keine Zajęcia mehr. */
{
  check('the example builds no leftover: no class session, no question of scope "class", no "speaker"', [EX.classSessions, EX.entities.filter((e) => e.data.scope === 'class').length, JSON.stringify(EX).includes('"speaker"')], [undefined, 0, false]);
  const lesson = EX.flows.find((f) => f.use === 'lesson');
  check('the lesson is an episode over a flow "use": "lesson" with needs and introduces; its vote is a class question without "about", its last question a tower question', [
    EX.episodes.filter((e) => e.flow === lesson?.ref).map((e) => [e.needs.length, e.introduces.length]),
    lesson?.graph.nodes.filter((n) => n.type === 'question').map((n) => { const q = EX.entities.find((e) => e.ref === n.config.of).data; return [n.config.predict === true, q.use ?? 'both', (q.about ?? []).length]; })
  ], [[[1, 1]], [[true, 'lesson', 0], [false, 'both', 1]]]);
}
/* Ein ALTES Dokument mit Zajęcia und einer Klassenfrage: weiter gelesen, geschrieben und beschrieben (Import, Karten, Export, MCP). */
const OLD = {
  ...EX, flows: undefined, episodes: EX.episodes.filter((e) => e.flow === undefined),
  entities: [...EX.entities, { ref: '@warstwy/q/lekcja-stara', kind: 'question', data: {
    form: 'one', prompt: 'Czy na orbicie działa grawitacja?', options: ['Tak', 'Nie'], correct: [0], about: ['@warstwy/t/orbita'], group: 'warstwy/orbita', scope: 'class', owner: '@warstwy/zaj/iss'
  } }],
  classSessions: [{ ref: '@warstwy/zaj/iss', name: 'Lekcja: Misja ISS', items: [
    { id: 'i1', question: '@warstwy/q/lekcja-grawitacja', towers: ['@warstwy/t/newton2'], note: 'Najpierw głosowanie — nic się nie liczy.' },
    { id: 'i2', slides: ['@warstwy/s/newton2'] }, { id: 'i3', episode: '@warstwy/ep/iss', from: 's1', to: 's1' }, { id: 'i4', worksheet: '@warstwy/ark/iss', phase: 'p1' },
    { id: 'i5', question: '@warstwy/q/lekcja-stara', towers: ['@warstwy/t/orbita'], groups: ['warstwy/orbita'] }
  ] }]
};
for (const [which, DOC] of [['the example', EX], ['an old document with a class session', OLD]]) {
  const old = DOC === OLD;
  const say = (name) => `${which}: ${name}`;
  const store = new M.MemoryStore('warstwy-test', 'warstwy-obszar');
  const writer = new M.CogitaLibrary(store, true);
  const plan = M.planImport(writer, DOC);
  check(say('plans without an error'), 'error' in plan ? plan.error : null, null);
  if (!('error' in plan)) {
    const without = M.importProblems(writer, plan);
    /* 2026-12-13 (S15, documentation/cogita-stories) — zuerst JSON, Dateien freiwillig: ein angegebenes Medium ohne Datei blockiert nie. */
    check(say('without the package the import is not blocked by the media (declared, files attached later — S15)'), without.blocked.filter((m) => /media|nagra|plik|Medi/i.test(m)), []);
    const withPackage = M.importProblems(writer, plan, packaged);
    check(say('with the package (every "package" path present) no blocking problem'), withPackage.blocked, []);
    if (withPackage.kept.length > 0) console.log(`     warnings kept: ${withPackage.kept.join(' | ')}`);
    await M.applyImport(writer, plan, () => undefined, [], packaged);
    const lib = new M.CogitaLibrary(store, false);
    const made = await lib.cards();
    const keyOf = (c) => c.key;
    const bound = made.context.map(keyOf);
    check(say('bound questions are not among the cards (never scheduled outside their owner)'), made.cards.some((c) => c.scope !== undefined), false);
    check(say('bound questions are the context cards (narrative, worksheet, class)'), ['narrative', 'worksheet', 'class'].map((s) => made.context.filter((c) => c.scope === s).length), [2, 4, old ? 1 : 0]);
    check(say('every group with bound members has a base card carrying them'), ['warstwy/sila', 'warstwy/przyspieszenie', 'warstwy/orbita'].map((g) => made.cards.some((c) => c.group === `group:${g}` && (c.bound ?? []).length > 0)), [true, true, true]);
    check(say('bound keys are all known'), bound.length, old ? 7 : 6);
    const out = M.exportCourse(lib, 'warstwy');
    check(say('export: media, episodes, worksheets, class sessions, flows'), [out.media?.length, out.episodes?.length, out.worksheets?.length, out.classSessions?.length ?? 0, out.flows?.length ?? 0], old ? [3, 2, 1, 1, 0] : [3, 3, 1, 0, 1]);
    check(say('export: "use": "lesson" stays on the flow'), (out.flows ?? []).map((f) => f.use), old ? [] : ['lesson']);
    const rakieta = out.entities.find((e) => e.ref === '@warstwy/q/iss-rakieta');
    check(say('export: a bound question keeps "scope" and names its owner by @name'), [rakieta?.data.scope, rakieta?.data.owner], ['narrative', '@warstwy/ep/iss']);
    check(say('export: a media item names its package path, never the file'), out.media.map((m) => [m.package, 'file' in m]), EX.media.map((m) => [m.package, false]));
    const findings = M.layerFindings(lib, packaged);
    check(say('the layer checks find nothing that must be fixed'), findings.filter((f) => f.weight === 'must').map((f) => f.code), []);
    if (findings.length > 0) console.log(`     layer findings: ${findings.map((f) => `${f.code}(${f.weight})`).join(', ')}`);

    /* == 4. Die Abschrift für MCP ================================================================================================= */
    const scopes = M.scopesForAi(lib);
    check(say('cards.scopes: counts per scope (4 base incl. the vote, 2 narrative, 4 worksheet)'), scopes?.counts, { base: 4, narrative: 2, worksheet: 4, class: old ? 1 : 0 });
    const owners = Object.fromEntries((scopes?.owners ?? []).map((o) => [o.owner, [o.kind, o.scope, o.questions.length]]));
    check(say('cards.scopes: each owner by @name with its kind, scope and questions'), owners, {
      '@warstwy/ep/iss': ['episode', 'narrative', 2], '@warstwy/ep/iss-film': ['episode', 'narrative', 0],
      ...(old ? {} : { '@warstwy/ep/lekcja': ['episode', 'narrative', 0] }),
      '@warstwy/ark/iss': ['worksheet', 'worksheet', 4], ...(old ? { '@warstwy/zaj/iss': ['classsession', 'class', 1] } : {})
    });
    check(say('cards.scopes: no orphans'), scopes?.orphans ?? [], []);
  }
  const plain = await M.memoryBase({ format: 'recreatio.cogita.course', kinds: EX.kinds, entities: EX.entities.filter((e) => e.data.scope === undefined) });
  check('cards.scopes: nothing for a base without layers (the snapshot stays as it was)', 'error' in plain ? plain.error : M.scopesForAi(plain.lib), null);
}

/* == 5. Die Leitfäden ================================================================================================================ */
{
  const guide = await readFile('../templates/cogita/warstwy-AI.md', 'utf8');
  check('guide-layers explains the model, the layers and the migration of the three story kinds',
    ['## 2. The knowledge model', '## 3. When to use which layer', '## 8. Migrating an existing world', 'Jednostka opowieści', 'Część opowieści', 'Linia (opowieść)', '### 8.3 Turning a concrete story question', '### 8.4 What to change on 20 December 2026 and what to leave', 'layer.boundNoBase'].filter((k) => !guide.includes(k)), []);
  const good = await readFile('../templates/cogita/dobry-swiat-AI.md', 'utf8');
  const map = await readFile('../templates/cogita/weltkarte-AI.md', 'utf8');
  check('guide-good-world and guide-world-map name the layers', [good.includes('## 1.7a Stories and laboratories') && good.includes('guide-layers'), map.includes('## 5c. Warstwy')], [true, true]);
  const formats = await readFile('scripts/import-formats.mjs', 'utf8');
  check('import-formats registers guide-layers and example-layers', [formats.includes("id: 'guide-layers'"), formats.includes("id: 'example-layers'")], [true, true]);
}

/* == 6. Odcinki auf Abläufen (2026-12-13, documentation/cogita-stories P5) ======================================================== */
{
  const part = M.storiesDescription();
  const SX = M.STORY_FORMAT_EXAMPLE;
  check('stories: the course description carries the section "Episode flows and media on slides" (inside the part „Warstwy")', [M.layersDescription().includes(part), M.courseDescription().includes(part)], [true, true]);
  check('stories: the section carries its small example verbatim', part.includes(JSON.stringify(SX)), true);
  const keys = ['"flow"', '"use": "episode"', '"audio"', '"music"', '"music": null', '"video"', '"image"', '"alt"', '"sync"', '"syncFile"', '"at"', '"speaker"', '"links"', '"pause"', '"after"', '"predict": true',
    'image/webp', 'image/svg+xml', 'WEBVTT', 'start_upload', 'check_import', 'cards.episodeMedia', '"syncCoverage"', '"notAttached"', 'guide-stories', 'example-story',
    'story.flowMissing', 'story.unreachable', 'story.choiceNoWayOn', 'story.otherOwner', 'story.checkpointStep', 'story.mediaMissing', 'story.mediaUnreadable', 'story.pastEnd', 'story.syncOrder',
    'story.imageNoAlt', 'story.noNeeds', 'story.needsBoth', 'story.needsGap', '"needs"', '"introduces"', 'story.wrongNowhere', 'story.syncUnmatched', 'story.vtt', 'story.mediaKind', 'story.noAudio', 'story.musicNeverStops', 'story.branchNoRejoin',
    'story.questionRepeated', 'story.choiceWayOnTaken', '"once": false'];
  check('stories: the section names every step key, the media kinds, the checks, the setup field, the guide and the example', keys.filter((k) => !part.includes(k)), []);
  const langs = {};
  for (const l of ['en', 'de', 'pl']) langs[l] = Object.keys(JSON.parse(await readFile(`src/locales/${l}/cogitaDataFormat.json`, 'utf8')).stories ?? {});
  check('stories: the same keys in en, de and pl', [langs.de, langs.pl], [langs.en, langs.en]);

  const packagedStory = new Map(SX.media.map((m) => [m.package, 'ok']));
  const store = new M.MemoryStore('opowiesc-test', 'opowiesc-obszar');
  const writer = new M.CogitaLibrary(store, true);
  const plan = M.planImport(writer, SX);
  check('stories: the small example plans without an error', 'error' in plan ? plan.error : null, null);
  if (!('error' in plan)) {
    check('stories: the JSON alone (no files) has no blocking problem (S15)', M.importProblems(writer, plan).blocked, []);
    const problems = M.importProblems(writer, plan, packagedStory);
    check('stories: with the package the small example has no blocking problem', problems.blocked, []);
    if (problems.kept.length > 0) console.log(`     warnings kept: ${problems.kept.join(' | ')}`);
    await M.applyImport(writer, plan, () => undefined, [], packagedStory);
    const lib = new M.CogitaLibrary(store, false);
    const out = M.exportCourse(lib, 'opowiesc');
    const flow = out.flows?.find((f) => f.ref === '@jaskinia/f/jaskinia');
    const ep = out.episodes?.find((e) => e.ref === '@jaskinia/ep/jaskinia');
    check('stories: export keeps "use": "episode" on the flow and "flow" (@name), "pause" and the checkpoint "after" on the episode',
      [flow?.use, ep?.flow, ep?.pause, ep?.checkpoints?.[0]?.after], ['episode', '@jaskinia/f/jaskinia', 1, 'dobrze']);
    const naciek = flow?.graph?.nodes?.find((n) => n.id === 'naciek')?.config ?? {};
    check('stories: export keeps the step keys (media as @name, alt, sync)',
      [naciek.audio, naciek.music, naciek.image, naciek.alt, (naciek.sync ?? []).length],
      ['@jaskinia/m/s01', '@jaskinia/m/tlo', '@jaskinia/m/naciek', 'Latarka oświetla biały naciek na ścianie jaskini', 2]);
    check('stories: the example writes no "speaker" and has no kind for characters (guide-good-world 1.5)', [JSON.stringify(SX).includes('"speaker"'), SX.kinds.some((k) => k.name === 'Postać')], [false, false]);
    {
      /* Ein altes Dokument mit einer Gestalt und "speaker": der Import nimmt es, der Export verliert nichts. */
      const old = structuredClone(SX);
      old.kinds.push({ ref: '@jaskinia/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }] });
      old.entities.push({ ref: '@jaskinia/p/przewodnik', kind: '@jaskinia/k/postac', data: { imie: 'Przewodnik' } });
      old.flows[0].graph.nodes[0].config.speaker = '@jaskinia/p/przewodnik';
      const read = await M.memoryBase(old);
      const kept = 'error' in read ? null : M.exportCourse(read.lib, 'stare').flows?.[0]?.graph?.nodes?.find((n) => n.id === 'naciek')?.config?.speaker;
      check('stories: an old document with "speaker" imports and exports it unchanged', 'error' in read ? read.error : kept, '@jaskinia/p/przewodnik');
    }
    check('stories: "music": null survives the round trip', flow?.graph?.nodes?.find((n) => n.id === 'dobrze')?.config?.music, null);
    const findings = M.layerFindings(lib, packagedStory);
    check('stories: the layer checks find nothing that must be fixed, and the episode\'s own question in its flow is not layer.boundInBaseFlow',
      [findings.filter((f) => f.weight === 'must').map((f) => f.code), findings.some((f) => f.code === 'layer.boundInBaseFlow')], [[], false]);
    if (findings.length > 0) console.log(`     findings: ${findings.map((f) => `${f.code}(${f.weight})`).join(', ')}`);

    /* cards.episodeMedia: Schritte mit/ohne Ton, Karaoke, Dauer, Bilder, Musik. */
    check('cards.episodeMedia: the small example — 6 steps, 2 with audio (narration, the question read aloud), 1 with sync, 10 s, 1 image, 1 music start', M.episodeMediaForAi(lib), [{
      episode: '@jaskinia/ep/jaskinia', name: 'W jaskini', kind: 'story', flow: '@jaskinia/f/jaskinia', longFile: null,
      steps: 6, withAudio: 2, withoutAudio: 4, withSync: 1, syncCoverage: 0.5,
      declared: 4, withFile: 0, notAttached: ['@jaskinia/m/s01', '@jaskinia/m/tlo', '@jaskinia/m/naciek', '@jaskinia/m/q01'], duration: 10, images: 1, music: 1
    }]);
  }
  {
    const storeL = new M.MemoryStore('warstwy-test-2', 'warstwy-obszar');
    const writerL = new M.CogitaLibrary(storeL, true);
    const planL = M.planImport(writerL, EX);
    if (!('error' in planL)) await M.applyImport(writerL, planL, () => undefined, [], packaged);
    const libL = new M.CogitaLibrary(storeL, false);
    check('cards.episodeMedia: segment episodes — segments with their clips added up; one file with markers counts its long file', M.episodeMediaForAi(libL), [
      { episode: '@warstwy/ep/iss', name: 'Misja ISS', kind: 'audio', flow: null, longFile: null, steps: 2, withAudio: 2, withoutAudio: 0, withSync: 0, syncCoverage: 0, declared: 2, withFile: 0, notAttached: ['@warstwy/m/iss-1', '@warstwy/m/iss-2'], duration: 179 },
      { episode: '@warstwy/ep/iss-film', name: 'Misja ISS — film', kind: 'video', flow: null, longFile: '@warstwy/m/iss-film', steps: 2, withAudio: 2, withoutAudio: 0, withSync: 0, syncCoverage: 0, declared: 1, withFile: 0, notAttached: ['@warstwy/m/iss-film'], duration: 240 },
      { episode: '@warstwy/ep/lekcja', name: 'Lekcja: Misja ISS', kind: 'story', flow: '@warstwy/f/lekcja', longFile: null, steps: 5, withAudio: 0, withoutAudio: 5, withSync: 0, syncCoverage: null, declared: 0, withFile: 0, duration: null }
    ]);
    const none = await M.memoryBase({ format: 'recreatio.cogita.course', kinds: EX.kinds, entities: EX.entities.filter((e) => e.data.scope === undefined) });
    check('cards.episodeMedia: nothing for a base without episodes', 'error' in none ? none.error : M.episodeMediaForAi(none.lib), null);
  }

  /* Die Leitfäden und die Anmeldung der Formate. */
  const stories = await readFile('../templates/cogita/opowiesci-AI.md', 'utf8');
  check('guide-stories: part 12 teaches writing a story (stages, opening, stakes, what goes wrong, reasons, interactions, rhythm, ear) and keeps the old parts',
    ['## 12. ', '### 12.1', '### 12.2', '### 12.3', '### 12.4', '### 12.5', '### 12.6', '### 12.7', '### 12.8', '### 12.9', 'guide-good-world', 'guide-world-map', '## 8g.', 'example-story-unit', '"use": "episode"', 'story.choiceNoWayOn', 'nieobowiązkowe']
      .filter((k) => !stories.includes(k)), []);
  check('guide-stories keeps CRLF line ends', stories.includes('\r\n') && !/[^\r]\n/.test(stories), true);
  const layersGuide = await readFile('../templates/cogita/warstwy-AI.md', 'utf8');
  check('guide-layers: an episode can be a flow', ['"flow"', '"after": "<step id>"', 'guide-stories', 'example-story', 'JSON first, files optional'].filter((k) => !layersGuide.includes(k)), []);
  const formats = await readFile('scripts/import-formats.mjs', 'utf8');
  check('import-formats registers example-story from STORY_EXAMPLE, keeps the old story course as example-story-unit, and guide-stories',
    [formats.includes("export { STORY_EXAMPLE } from"), formats.includes("id: 'example-story', group"), formats.includes("['example-story-unit', 'przyklad-opowiesc.json']"), formats.includes("id: 'guide-stories'")], [true, true, true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
