/**
 * 2026-12-13 — GESCHICHTEN, P0 (documentation/cogita-stories/DESIGN.md §2/§3, „P0 as built"): der Kern der Odcinki auf Abläufen,
 * ohne Browser und ohne Dienst:
 *   1. Text–Ton: `readSync` duldsam, WebVTT lesen (Kopf, NOTE, Kennungen, Tags, kaputte Zeiten), Spannen dem Text zuordnen (ohne
 *      Leerraum, Satzzeichen, Gross-/Kleinschreibung; nicht gefundene gemeldet), Reihenfolge und Ende des Mediums, `spanAt`;
 *   2. Medien am Schritt (Schritt vor Folie, "music": null ≠ fehlt, `at` nur vom Schritt), die lange Aufnahme, die Stelle "<schritt>@<s>";
 *   3. die Bindung Odcinek → Ablauf (Kennung, @name, bleibender Name, unauflösbar), `"use": "episode"`, Rundweg des Odcinek;
 *   4. eine kleine Welt: der Ablauf des Odcinek ist kein Pfad (nicht in `flowsOf`, keine Linie, keine path.*-/line.*-Meldung), seine
 *      eigenen gebundenen Fragen sind kein `layer.boundInBaseFlow` (die eines anderen Odcinek schon), seine Haltepunkte nach Schritten
 *      kein `layer.linkGone`; Verweise der Schritte, Gruppen eines Haltepunkts, „posłuchaj jeszcze raz", `askableInFlow`, die Wache
 *      von `contentOfLibrary`;
 *   5. ohne Odcinek bleibt alles wie zuvor (dieselben Abläufe, dieselben Linien, dieselben Befunde).
 *
 *   node scripts/app-story-core-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-core-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/story/sync';
export * from '${app}cogita/story/storyCore';
export { readEpisode, episodeJson } from '${app}cogita/layers/layers';
export { layerFindings } from '${app}cogita/layers/layerChecks';
export { readFlow } from '${app}cogita/flow';
export { flowFitsMode } from '${app}cogita/modes';
export { flowsOf, worldInputOf } from '${app}cogita/worldmap/wmInput';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { worldChecks } from '${app}cogita/worldChecks';
export { contentOfLibrary } from '${app}cogita/FlowPlayer';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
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

/* == 1. Text und Ton =================================================================================================================== */
{
  check('readSync: times as numbers or text, spans without text or times dropped',
    M.readSync([{ t: [0, 2.4], text: ' Klasa stoi. ' }, { t: ['0:02.4', '0:05'], text: 'Dalej' }, { t: [1], text: 'x' }, { t: [1, 2], text: '' }, 'zły', { from: 5, to: 6, text: 'od-do' }]),
    [{ t: [0, 2.4], text: 'Klasa stoi.' }, { t: [2.4, 5], text: 'Dalej' }, { t: [5, 6], text: 'od-do' }]);
  check('readSync of nothing', [M.readSync(undefined), M.readSync({})], [[], []]);
  const vtt = 'WEBVTT - Sowa\n\nNOTE to jest uwaga\nna dwie linie\n\n1\n00:00:00.000 --> 00:00:02.400 align:start\n<v Narrator>Klasa stoi</v>\nw <b>Jaskini</b> Łokietka.\n\n00:02.400 --> 00:05.000\nPrzewodnik mówi.\n\n00:05.000 --> zła\nNic.\n\n00:06.000 --> 00:07.000\n\n';
  const r = M.parseVtt(vtt);
  check('parseVtt: cues with ids, settings, voice and bold tags, two lines joined; NOTE skipped',
    r.cues, [{ t: [0, 2.4], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [2.4, 5], text: 'Przewodnik mówi.' }]);
  check('parseVtt: a broken time line and a cue without text are errors with their line numbers', r.errors.map((e) => [e.line, e.reason]), [[14, 'time'], [17, 'empty']]);
  check('parseVtt: missing header is an error, the cues are still read', [M.parseVtt('00:01.000 --> 00:02.000\nA\n').errors.map((e) => e.reason), M.parseVtt('00:01.000 --> 00:02.000\nA\n').cues.length], [['header'], 1]);
  check('parseVtt: CRLF and BOM', M.parseVtt('﻿WEBVTT\r\n\r\n00:00:01.500 --> 00:00:03.000\r\nRaz.\r\n').cues, [{ t: [1.5, 3], text: 'Raz.' }]);
  const spans = [{ t: [0, 1.5], text: 'Klasa stoi w Jaskini Łokietka.' }, { t: [1.5, 3], text: 'Przewodnik mówi!' }];
  check('syncToVtt → parseVtt round trip', M.parseVtt(M.syncToVtt(spans)).cues, spans);
  check('vttTime', [M.vttTime(0), M.vttTime(2.4), M.vttTime(3723.5)], ['00:00:00.000', '00:00:02.400', '01:02:03.500']);
  const slide = 'Klasa stoi w Jaskini   Łokietka. — Przewodnik mówi: „Tu woda rzeźbiła skałę”.';
  const m = M.matchSync(slide, [{ text: 'klasa stoi w jaskini łokietka' }, { text: 'TU WODA, rzeźbiła skałę' }, { text: 'Nie ma tego' }, { text: 'przewodnik mówi' }]);
  check('matchSync: case, whitespace and punctuation ignored; an unmatched span reported, the next searched from the same place',
    [m.matched.map((x) => slide.slice(x.from, x.to)), m.unmatched], [['Klasa stoi w Jaskini   Łokietka', 'Tu woda rzeźbiła skałę'], [2, 3]]);
  check('matchSync: in order — an earlier sentence after a later one does not match', M.matchSync('A b. C d.', [{ text: 'c d' }, { text: 'a b' }]).unmatched, [1]);
  check('syncIssues: reversed, order, past the end (0.1 s slack)', M.syncIssues([{ t: [0, 2], text: 'a' }, { t: [3, 2.5], text: 'b' }, { t: [1, 4.05], text: 'c' }, { t: [4, 6], text: 'd' }], 4),
    [{ span: 1, reason: 'reversed' }, { span: 2, reason: 'order' }, { span: 3, reason: 'pastEnd' }]);
  check('syncIssues: unknown duration is not checked', M.syncIssues([{ t: [0, 99], text: 'a' }], null), []);
  check('spanAt', [M.spanAt(spans, 0), M.spanAt(spans, 1.6), M.spanAt(spans, 3), M.spanAt(spans, -1)], [0, 1, -1, -1]);
  check('spansWithin (one long recording → the spans of one step)', M.spansWithin([{ t: [0, 1], text: 'a' }, { t: [10, 11], text: 'b' }, { t: [20, 21], text: 'c' }], 10, 20).map((s) => s.text), ['b']);
}

/* == 2. Medien am Schritt, lange Aufnahme, Stelle ====================================================================================== */
{
  const sm = M.readStepMedia({ audio: '@m/a1', music: null, at: '1:02', speaker: '@w/jan', links: { groups: ['g'] }, sync: [{ t: [0, 1], text: 'x' }] }, { audio: '@m/slajd', image: '@m/img', alt: 'Sowa', at: 99 });
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  check('step media: the step wins key by key, the slide adds image/alt, "at" only from the step, music null kept',
    sorted(sm), sorted({ image: '@m/img', alt: 'Sowa', audio: '@m/a1', music: null, sync: [{ t: [0, 1], text: 'x' }], at: 62, speaker: '@w/jan', links: { towers: [], groups: ['g'], slides: [] } }));
  const none = M.readStepMedia({ of: '@w/s' });
  check('a plain step has no media (no "music" key at all)', [M.hasStepMedia(none), 'music' in none], [false, false]);
  check('musicAfter: absent keeps, null stops, a medium starts', [M.musicAfter('@m/x', {}), M.musicAfter('@m/x', { music: null }), M.musicAfter(null, { music: '@m/y' })], ['@m/x', null, '@m/y']);
  check('mediaRefsOf (no doubles, no null music)', M.mediaRefsOf(M.readStepMedia({ audio: '@m/a', video: '@m/a', image: '@m/i', music: null })), ['@m/a', '@m/i']);
  check('long file: each step from its "at" to the next larger one of any step; the last to the duration',
    [...M.longFileSpans([{ id: 'a', at: 0 }, { id: 'b', at: 30 }, { id: 'c' }, { id: 'd', at: 30 }, { id: 'e', at: 50 }], 80).entries()],
    [['a', { from: 0, to: 30 }], ['b', { from: 30, to: 50 }], ['d', { from: 30, to: 50 }], ['e', { from: 50, to: 80 }]]);
  check('spot: "<step>@<second>" both ways; a step with "@"; nothing',
    [M.storySpotOf('q3@12.34'), M.storySpotOf('a@b@4'), M.storySpotOf('s1'), M.storySpotOf(undefined), M.storySpotText({ step: 'q3', second: 12.37 })],
    [{ step: 'q3', second: 12.3 }, { step: 'a@b', second: 4 }, { step: 's1', second: 0 }, { step: null, second: 0 }, 'q3@12.3']);
  check('interaction steps stop listening (a prediction is a question)', ['question', 'choice', 'show', 'line', 'chapters'].map((type) => M.isInteractionStep({ type, config: {} })), [true, true, false, false, true]);
  check('image media kinds', [M.mediaKindOf('image/png'), M.mediaKindOf('IMAGE/SVG+XML'), M.mediaKindOf('image/gif'), M.mediaKindOf('audio/mpeg'), M.mediaKindOf('text/vtt')], ['image', 'image', 'other', 'audio', 'other']);
}

/* == 3. Bindung ======================================================================================================================== */
{
  check('isEpisodeUse', ['episode', ' Odcinek ', 'Folge', 'self', 'lesson', '', 3].map(M.isEpisodeUse), [true, true, true, false, false, false, false]);
  const flows = [{ id: 'f1', data: { _ref: 'w/f/sowa' } }, { id: 'f2', data: { use: 'episode' } }, { id: 'f3', data: {} }];
  const b = M.episodeBindings([
    { id: 'e1', data: { flow: '@w/f/sowa' } }, { id: 'e2', data: { flow: 'f3' } }, { id: 'e3', data: { flow: '@nie/ma' } }, { id: 'e4', data: {} }, { id: 'e5', data: { flow: 'inny' } }
  ], flows, (name) => (name === 'inny' ? 'f1' : undefined));
  check('bindings: by @name (lasting name), by id, by the base\'s own names; unresolved kept', [[...b.byFlow.entries()], [...b.byEpisode.entries()], [...b.marked], [...b.unresolved.entries()]],
    [[['f1', ['e1', 'e5']], ['f3', ['e2']]], [['e1', 'f1'], ['e2', 'f3'], ['e5', 'f1']], ['f2'], [['e3', '@nie/ma']]]);
  check('isEpisodeFlow: bound or marked', ['f1', 'f2', 'f3', 'x'].map((f) => M.isEpisodeFlow(b, f)), [true, true, true, false]);
  check('askableInFlow: base always; narrative only in a flow its owner plays; worksheet never',
    [M.askableInFlow({}, 'x', b), M.askableInFlow({ scope: 'narrative', owner: 'e1' }, 'f1', b), M.askableInFlow({ scope: 'narrative', owner: 'e2' }, 'f1', b), M.askableInFlow({ scope: 'narrative' }, 'f1', b), M.askableInFlow({ scope: 'worksheet', owner: 'e1' }, 'f1', b)],
    [true, true, false, false, false]);
  const ep = M.readEpisode('e1', { name: 'Sowa', kind: 'story', flow: '@w/f/sowa', checkpoints: [{ after: 'q3' }], sync: [{ t: [0, 1], text: 'a' }], syncFile: 'media/sowa.vtt' });
  check('episode: flow, sync, syncFile read; round trip through the stored shape', [ep.flow, ep.sync, ep.syncFile, ep.checkpoints[0].after, M.readEpisode('e1', M.episodeJson(ep))], ['@w/f/sowa', [{ t: [0, 1], text: 'a' }], 'media/sowa.vtt', 'q3', ep]);
  check('a segment episode has no flow (unchanged)', [M.isFlowEpisode(M.readEpisode('e9', { segments: [{ id: 's1' }] })), 'flow' in M.episodeJson(M.readEpisode('e9', { segments: [{ id: 's1' }] }))], [false, false]);
  const f = M.readFlow('f', { use: 'episode', unit: '@w/t1', graph: { nodes: [{ id: 'a', type: 'show', x: 0, y: 0, config: {} }], edges: [] } });
  check('readFlow: "use": "episode" read, its "unit" ignored; no mode plays it as a path', [f.use, f.unit, M.flowFitsMode(f, 'self'), M.flowFitsMode(f, 'lesson')], ['episode', undefined, false, false]);
  check('readFlow: other uses unchanged', [M.readFlow('g', { use: 'lesson' }).use, M.readFlow('g', { use: 'zły' }).use, M.readFlow('g', {}).use], ['lesson', undefined, undefined]);
}

/* == 4. Eine kleine Welt =============================================================================================================== */
const question = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], feedback: ['Tak.', 'Nie.'], explanation: 'Bo tak.', about: ['@w/t1'], ...more } });
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const world = (story) => ({
  format: 'recreatio.cogita.course',
  kinds: [
    { ref: '@w/k/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: '@w/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }, { key: 'o_czym', label: 'O czym', type: 'ref', to: ['@w/k/temat'] }] },
    { ref: '@w/k/jednostka', name: 'Jednostka opowieści', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }
  ],
  entities: [
    { ref: '@w/t1', kinds: ['@w/k/temat'], data: { nazwa: 'Wapień' } },
    { ref: '@w/u1', kinds: ['@w/k/jednostka'], data: { nazwa: 'Jednostka: wapień' } },
    { ref: '@w/s1', kinds: ['@w/k/slajd'], data: { tytul: 'Wapień', tekst: 'Wapień to skała osadowa.', o_czym: '@w/t1' } },
    question('@w/q-base', 'Z czego jest wapień?', { group: 'wapien', core: true, explain: ['@w/s1'] }),
    question('@w/q-other', 'Jak powstają nacieki?', { group: 'nacieki', explain: ['@w/s1'] }),
    ...(story ? [
      { ref: '@w/s-jaskinia', kinds: ['@w/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka.', o_czym: '@w/t1' } },
      question('@w/q-jan', 'Jan, z czego jest ta skała?', { group: 'wapien', scope: 'narrative', owner: '@w/ep/sowa' }),
      question('@w/q-obcy', 'Pytanie innego odcinka', { group: 'nacieki', scope: 'narrative', owner: '@w/ep/inny' })
    ] : [])
  ],
  flows: [
    {
      ref: '@w/f/wapien', name: 'Wapień', unit: '@w/u1',
      graph: { nodes: [node('o', 'choice', { of: '@w/s1', hold: true, options: [{ label: 'Czytaj' }] }), node('a', 'show', { of: '@w/s1' }), node('b', 'question', { of: '@w/q-base' }), node('z', 'end')],
        edges: [edge('o', 'o0', 'a'), edge('a', 'next', 'b'), edge('b', 'right', 'z'), edge('b', 'wrong', 'a')] }
    },
    ...(story ? [
      {
        ref: '@w/f/sowa', name: 'Sowa z rysą', use: 'episode',
        graph: { nodes: [
          node('s1', 'show', { of: '@w/s-jaskinia', audio: '@w/m/a1', links: { groups: ['nacieki'] } }),
          node('q1', 'question', { of: '@w/q-jan' }),
          node('r1', 'show', { of: '@w/s1' }),
          node('q2', 'question', { of: '@w/q-other' }),
          node('q3', 'question', { of: '@w/q-obcy' }),
          node('z', 'end')
        ], edges: [edge('s1', 'next', 'q1'), edge('q1', 'right', 'q2'), edge('q1', 'wrong', 'r1'), edge('r1', 'next', 'q1'), edge('q2', 'right', 'q3'), edge('q2', 'wrong', 'q3'), edge('q3', 'right', 'z'), edge('q3', 'wrong', 'z')] }
      },
      /* Gebunden, aber nicht markiert: die Bindung allein genügt. */
      { ref: '@w/f/inny', name: 'Inny odcinek', graph: { nodes: [node('a', 'show', { of: '@w/s-jaskinia' }), node('z', 'end')], edges: [edge('a', 'next', 'z')] } },
      /* Ein Ablauf der Basis, der eine gebundene Frage nennt: bleibt `layer.boundInBaseFlow`. */
      { ref: '@w/f/baza2', name: 'Baza 2', graph: { nodes: [node('a', 'question', { of: '@w/q-jan' }), node('z', 'end'), node('y', 'end')], edges: [edge('a', 'right', 'z'), edge('a', 'wrong', 'y')] } }
    ] : [])
  ],
  ...(story ? {
    media: [{ ref: '@w/m/a1', name: 'Scena 1', mime: 'audio/mpeg', duration: 12, package: 'media/a1.mp3' }],
    episodes: [
      { ref: '@w/ep/sowa', name: 'Sowa z rysą', kind: 'audio', towers: ['@w/t1'], flow: '@w/f/sowa', checkpoints: [{ id: 'c1', after: 'q2', name: 'Po jaskini' }] },
      { ref: '@w/ep/inny', name: 'Inny', kind: 'story', flow: '@w/f/inny' }
    ]
  } : {})
});

const made = await M.memoryBase(world(true));
if ('error' in made) throw new Error(made.error);
const plain = await M.memoryBase(world(false));
if ('error' in plain) throw new Error(plain.error);
const lib = made.lib;
const idOf = (ref) => lib.byImportRef(ref.slice(1))?.id;
const docId = (kind, ref) => lib.docs(kind).find((d) => d.data._ref === ref.slice(1))?.id;
const F_SOWA = docId('flow', '@w/f/sowa');
const F_INNY = docId('flow', '@w/f/inny');
const F_BASE = docId('flow', '@w/f/wapien');
const F_BASE2 = docId('flow', '@w/f/baza2');
const EP = docId('episode', '@w/ep/sowa');
const EP2 = docId('episode', '@w/ep/inny');
{
  check('the import resolves episode.flow to the flow doc', [lib.docs('episode').find((d) => d.id === EP)?.data.flow === F_SOWA, lib.docs('episode').find((d) => d.id === EP2)?.data.flow === F_INNY], [true, true]);
  const b = M.episodeBindingsOf(lib);
  check('bindings of the base: both episode flows, the marked one too', [M.isEpisodeFlow(b, F_SOWA), M.isEpisodeFlow(b, F_INNY), M.isEpisodeFlow(b, F_BASE), M.episodesOfFlow(b, F_SOWA)], [true, true, false, [EP]]);
  check('bindings are memoised per revision', M.episodeBindingsOf(lib) === b, true);
  const set = await lib.cards();
  const ids = M.flowsOf(lib).map((f) => f.id).sort();
  check('flowsOf: no episode flow (bound or marked) — the base flows stay', ids, [F_BASE, F_BASE2].sort());
  const input = M.worldInputOf(lib, set.cards);
  const lines = M.linesOf(M.readWorld(input), input.flows);
  check('no world-map line for an episode flow', [lines.lines.has(F_SOWA), lines.lines.has(F_INNY), lines.lines.has(F_BASE)], [false, false, true]);

  const report = M.worldChecks(lib, { cards: set.cards, media: new Map([['media/a1.mp3', 'ok']]) });
  const story = new Set([F_SOWA, F_INNY]);
  const onStory = report.findings.filter((x) => story.has(x.path?.id) && (x.code.startsWith('path.') || x.code.startsWith('line.') || x.code.startsWith('fork.') || x.code.startsWith('mistakeTag.')));
  check('world checks: no path.*/line.*/fork.* finding on an episode flow', onStory.map((x) => x.code), []);
  const bib = report.findings.filter((x) => x.code === 'layer.boundInBaseFlow').map((x) => x.message);
  /* 2026-12-13 (P4) — im Ablauf eines Odcinek meldet die Frage eines anderen Besitzers jetzt story.otherOwner (must in der Kontrolle, warnt beim Import). */
  const other = report.findings.filter((x) => x.code === 'story.otherOwner').map((x) => x.message);
  check('own narrative question in its episode flow: no layer.boundInBaseFlow; another episode\'s narrative in it: story.otherOwner; a base flow naming it: still layer.boundInBaseFlow',
    [bib.some((m) => m.includes('Sowa z rysą') && m.includes('Jan')), bib.some((m) => m.includes('Sowa z rysą')), other.some((m) => m.includes('Sowa z rysą') && m.includes('innego')), bib.some((m) => m.includes('Baza 2'))], [false, false, true, true]);
  const layers = M.layerFindings(lib, new Map([['media/a1.mp3', 'ok']]));
  check('a flow episode: no linkGone for "after": <step>, no mediaMissing / checkpointEmpty / unlinked from the segment rules',
    layers.filter((x) => x.ids.includes(EP) && ['layer.linkGone', 'layer.mediaMissing', 'layer.checkpointEmpty', 'layer.unlinked', 'layer.markerPastEnd'].includes(x.code)).map((x) => x.code), []);
  check('narrative questions asked in their episode flow are no question.untaught / noTower / flash', report.findings.filter((x) => ['question.untaught', 'question.noTower', 'question.flash'].includes(x.code) && x.entity?.id === idOf('@w/q-jan')).length, 0);

  const look = M.lookupOfLib(lib);
  const flow = M.readFlow(F_SOWA, lib.docs('flow').find((d) => d.id === F_SOWA).data);
  const links = M.flowStepLinks(flow.graph, look);
  const T1 = idOf('@w/t1');
  check('step links: a slide itself and what it is about (+ "links" of the step); a question the group of its question',
    [links.get('s1'), links.get('q1').groups, links.get('q2').groups, links.get('z')],
    [{ towers: [T1], groups: ['nacieki'], slides: [idOf('@w/s-jaskinia')] }, ['wapien'], ['nacieki'], { towers: [], groups: [], slides: [] }]);
  const ep = M.readEpisode(EP, lib.docs('episode').find((d) => d.id === EP).data);
  const linksOf = (s) => links.get(s);
  check('checkpoint after a step: offered there; its groups = what the walked steps linked since the previous checkpoint',
    [M.checkpointsAfter(ep, 'q2').map((c) => c.id), M.walkGroups(ep, ep.checkpoints[0], ['s1', 'q1', 'r1', 'q2'], linksOf), M.walkGroups(ep, ep.checkpoints[0], ['s1', 'q1'], linksOf)],
    [['c1'], ['nacieki', 'wapien'], []]);
  check('walkGroups: from the previous checkpoint on; named groups win', [
    M.walkGroups({ checkpoints: [{ id: 'a', after: 'q1' }, { id: 'b', after: 'q2' }] }, { id: 'b', after: 'q2' }, ['s1', 'q1', 'r1', 'q2'], linksOf),
    M.walkGroups(ep, { id: 'x', after: 'q2', groups: ['group:x'] }, [], linksOf)
  ], [['nacieki'], ['x']]);
  check('listen again: the latest walked step that linked the group (or a tower of the question)',
    [M.latestLinkingStep(['s1', 'q1', 'r1', 'q2'], 'wapien', linksOf), M.latestLinkingStep(['s1', 'q1'], 'group:nacieki', linksOf), M.latestLinkingStep(['s1', 'q1'], 'brak', linksOf, [T1]), M.latestLinkingStep(['q1'], 'brak', linksOf)],
    ['q1', 's1', 's1', null]);
  check('the media of a step resolve to the media doc', M.mediaDocOf(lib, '@w/m/a1')?.duration, 12);
  /* Die Import löst "@name" in den Schlüsseln eines Schrittes zur Kennung des Medium-Dokuments auf. */
  const A1 = docId('media', '@w/m/a1');
  check('the import resolves a step\'s "audio" to the media doc id', flow.graph.nodes.find((n) => n.id === 's1').config.audio, A1);
  check('all media of a flow episode (steps, slides, speakers)', [M.episodeMediaRefs(ep, flow.graph, look), M.episodeMediaRefs({ segments: [{ id: 's', media: '@m/x' }], media: '@m/y' }, null, look)], [[A1], ['@m/y', '@m/x']]);
  check('episode pause: read and clamped', [M.readEpisode('e', { pause: 1.5 }).pause, M.readEpisode('e', { pause: 99 }).pause, M.readEpisode('e', {}).pause], [1.5, 10, undefined]);

  const inEpisode = M.contentOfLibrary(lib, set.cards, { owner: EP });
  const outside = M.contentOfLibrary(lib, set.cards);
  check('contentOfLibrary: the episode\'s own narrative question only with the episode as owner; another owner\'s never',
    [inEpisode.card(idOf('@w/q-jan'))?.owner === EP, outside.card(idOf('@w/q-jan')), inEpisode.card(idOf('@w/q-obcy'))], [true, null, null]);
}

/* == 5. Ohne Odcinek wie zuvor ========================================================================================================= */
{
  const p = plain.lib;
  const set = await p.cards();
  check('without episodes: flowsOf = every flow', M.flowsOf(p).map((f) => f.id).sort(), p.docs('flow').map((d) => d.id).sort());
  check('without episodes: no bindings at all', M.episodeBindingsOf(p).byFlow.size + M.episodeBindingsOf(p).marked.size, 0);
  const codes = (r) => r.codes.map((c) => `${c.code}:${c.count}`).sort();
  const before = M.worldChecks(p, { cards: set.cards });
  /* Die Welt mit der Geschichte: was die Basis betrifft, bleibt gleich (Linien, Pfade, Türme). */
  const withStory = M.worldChecks(lib, { cards: (await lib.cards()).cards, media: new Map([['media/a1.mp3', 'ok']]) });
  const baseCodes = (r) => codes(r).filter((c) => c.startsWith('path.') || c.startsWith('line.') || c.startsWith('tower.') || c.startsWith('map.'));
  check('the base\'s path/line/tower/map findings are the same with the story added', baseCodes(withStory), baseCodes(before));
  check('the size of the world: same towers and paths', [withStory.size.towers, withStory.size.paths], [before.size.towers, before.size.paths]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
