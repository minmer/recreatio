/**
 * 2026-12-13 — GESCHICHTEN, P6 (documentation/cogita-stories/DESIGN.md §4, DECISIONS S14/S15): die kleine Testgeschichte
 * `fixtures/story-sample.json` und das Syntax-Beispiel `STORY_EXAMPLE` (`story/storyExample.ts`, MCP `example-story`).
 *   1. Das JSON ALLEIN importiert über die App (`memoryBase` → `planImport`/`applyImport`), ohne Medien-Dateien: keine must-Befunde
 *      (`layerFindings` mit den Geschichten-Prüfungen, `worldChecks`); angemeldete Medien ohne Datei sind höchstens info (S15).
 *   2. Bau: jeder Schritt erreichbar, jede Erzählfrage gefragt und mit einer Basisfrage in ihrer Gruppe, jede bewertete Frage hat
 *      einen Weg für „źle", jede Wahl einen Weg weiter; gespielt (flow.ts): immer richtig, immer falsch (Hilfe, zweiter Fehler →
 *      Auflösung, weiter), die Sackgasse der Wahl führt zurück; die Bindung macht den Ablauf zum Ablauf eines Odcinek.
 *   3. Anhängen (nur die Testgeschichte): der Demo-Ton + VTT aus `fixtures/story-sample/media/` — das Paket meldet nur die nicht
 *      angehängten Dateien, die VTT wird zu "sync" des Schritts, passt zum Text der Folie und zur Dauer der WAV; danach weiter
 *      keine must. Eine nicht lesbare Datei und ein nicht angemeldetes Medium bleiben must (S15).
 *
 *   node scripts/app-story-sample-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-sample-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { STORY_EXAMPLE } from '${app}cogita/story/storyExample';
export * from '${app}cogita/story/sync';
export { episodeBindingsOf, isEpisodeFlow, readStepMedia } from '${app}cogita/story/storyCore';
export { layerFindings } from '${app}cogita/layers/layerChecks';
export { withSyncFiles, packageText } from '${app}cogita/layers/layersImport';
export { packageProblems } from '${app}cogita/media/mediaPackage';
export { readFlow, startFlow, advance, answerStep, sessionOf, takenOptions, openOptions } from '${app}cogita/flow';
export { flowsOf } from '${app}cogita/worldmap/wmInput';
export { worldChecks } from '${app}cogita/worldChecks';
export { memoryBase } from '${app}cogita/memoryBase';
export { contentOfLibrary, episodeScoped } from '${app}cogita/FlowPlayer';
export { askedCardOf } from '${app}cogita/flowAsk';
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

const FIXTURE = join(process.cwd(), 'scripts/fixtures/story-sample.json');
const ATTACH = join(process.cwd(), 'scripts/fixtures/story-sample/media');
const SAMPLE = JSON.parse(await readFile(FIXTURE, 'utf8'));
const NO_FILES = { get: () => 'missing' };
const strip = (r) => r.slice(1);

/** Die Befunde einer importierten Welt: Schichten/Geschichten und die Weltprüfungen; nur die Codes je Gewicht. */
async function findings(lib, media) {
  const layers = M.layerFindings(lib, media);
  const world = M.worldChecks(lib, { cards: (await lib.cards()).cards, media });
  const of = (w) => [...new Set([...layers.filter((f) => f.weight === w).map((f) => f.code), ...world.findings.filter((f) => f.weight === w).map((f) => f.code)])].sort();
  return { must: of('must'), should: of('should'), info: of('info'), layers };
}

/* -- Spielen (flow.ts, ohne Spieler) ---------------------------------------------------------------------------------------------------- */
const ctxOf = (flow) => ({ facts: (s) => ({ values: s.values, knowness: () => 0, answered: () => null, visited: new Set(s.visited), now: new Date(0), session: M.sessionOf(s) }), flows: (id) => (id === flow.id ? flow : undefined), members: () => [] });
/** Ein Durchgang: `answer(step, n)` sagt, ob die n-te Antwort auf den Schritt richtig ist; `pick(step, n)` wählt den Ausgang einer Wahl. */
function play(flow, answer, pick) {
  const ctx = ctxOf(flow);
  let s = M.startFlow(flow);
  const seen = [];
  const count = new Map();
  /* 2026-12-13 (S18) — an jeder Wahl: was gesperrt steht (schon gegangen), je Besuch. */
  const struck = [];
  for (let guard = 0; guard < 400 && !s.ended && s.step !== null; guard++) {
    const node = flow.graph.nodes.find((n) => n.id === s.step);
    seen.push(node.id);
    const n = (count.get(node.id) ?? 0) + 1;
    count.set(node.id, n);
    if (node.type === 'question') { const ok = answer(node.id, n); s = M.answerStep(flow, s, { score: ok ? 1 : 0, correct: ok }, ctx); }
    else if (node.type === 'choice') {
      struck.push([...M.takenOptions(flow, node, s, M.openOptions(flow, node, ctx.facts(s), ctx).map((o) => o.exit))]);
      s = M.advance(flow, s, pick(node.id, n), ctx);
    }
    else s = M.advance(flow, s, undefined, ctx);
  }
  return { ended: s.ended, seen, struck };
}

/* -- Bau einer Geschichte (aus dem JSON) ------------------------------------------------------------------------------------------------ */
function structure(doc) {
  const flowRaw = doc.flows[0];
  const flow = M.readFlow('F', flowRaw);
  const out = new Map();
  for (const e of flow.graph.edges) out.set(e.from, [...(out.get(e.from) ?? []), e]);
  const reach = new Set([flow.start]);
  const queue = [flow.start];
  while (queue.length > 0) for (const e of out.get(queue.shift()) ?? []) if (!reach.has(e.to)) { reach.add(e.to); queue.push(e.to); }
  const ents = new Map(doc.entities.map((e) => [e.ref, e]));
  const narrative = doc.entities.filter((e) => e.data.scope === 'narrative');
  const asked = new Set(flow.graph.nodes.filter((n) => n.type === 'question' && reach.has(n.id)).map((n) => n.config.of));
  const baseGroups = new Set(doc.entities.filter((e) => e.kinds.includes('question') && e.data.scope === undefined && e.data.group !== undefined).map((e) => e.data.group));
  return {
    flow,
    unreachable: flow.graph.nodes.filter((n) => !reach.has(n.id)).map((n) => n.id),
    notAsked: narrative.filter((q) => !asked.has(q.ref)).map((q) => q.ref),
    noBase: narrative.filter((q) => !baseGroups.has(q.data.group)).map((q) => q.ref),
    wrongless: flow.graph.nodes.filter((n) => n.type === 'question' && !(out.get(n.id) ?? []).some((e) => e.out === 'wrong')).map((n) => n.id),
    choiceStuck: flow.graph.nodes.filter((n) => n.type === 'choice' && (out.get(n.id) ?? []).every((e) => (out.get(e.to) ?? []).every((x) => x.to === n.id))).map((n) => n.id),
    speakersGone: flow.graph.nodes.filter((n) => typeof n.config.speaker === 'string' && !ents.has(n.config.speaker)).map((n) => n.id)
  };
}

for (const [label, doc] of [['story-sample', SAMPLE], ['STORY_EXAMPLE', M.STORY_EXAMPLE]]) {
  /* == 2. Bau ========================================================================================================================== */
  const st = structure(doc);
  check(`${label}: every step reachable, every narrative question asked, each with a base question in its group`, [st.unreachable, st.notAsked, st.noBase], [[], [], []]);
  check(`${label}: every question step has a "wrong" way, every choice a way on, every speaker is an entry of the import`, [st.wrongless, st.choiceStuck, st.speakersGone], [[], [], []]);
  const choice = st.flow.graph.nodes.find((n) => n.type === 'choice');
  const on = st.flow.graph.edges.filter((e) => e.from === choice.id).map((e) => e.out);
  const right = play(st.flow, () => true, (_id, n) => on[Math.min(n, on.length) - 1]);
  check(`${label}: played always right (the dead end first): ends, the dead end returns to the choice`, [right.ended, right.seen.filter((x) => x === choice.id).length], [true, 2]);
  check(`${label}: S18 — back at the choice, the dead end just taken is struck out ("once" by default in an episode flow)`, right.struck, [[], [on[0]]]);
  const wrong = play(st.flow, () => false, () => on[on.length - 1]);
  /* S19 — die zweite Probe: falsch → Hilfe → eine ANDERE Frage derselben Gruppe → falsch → die Auflösung. */
  const edgeTo = (from, out) => st.flow.graph.edges.find((e) => e.from === from && e.out === out)?.to;
  const kindOf = (id) => st.flow.graph.nodes.find((n) => n.id === id)?.type;
  const groupOf = (step) => { const of = st.flow.graph.nodes.find((n) => n.id === step).config.of; return doc.entities.find((e) => e.ref === of)?.data.group; };
  const retry = st.flow.graph.nodes.filter((n) => n.type === 'question').map((q) => {
    const help = edgeTo(q.id, 'wrong');
    const second = help === undefined ? undefined : edgeTo(help, 'next');
    return second !== undefined && second !== q.id && kindOf(second) === 'question' ? { q: q.id, help, second, resolve: edgeTo(second, 'wrong') } : null;
  }).find((x) => x !== null && groupOf(x.q) !== undefined && groupOf(x.q) === groupOf(x.second));
  check(`${label}: the second try asks a DIFFERENT question of the same group (S19)`, retry === undefined ? null : [retry.q !== retry.second, groupOf(retry.q) === groupOf(retry.second)], [true, true]);
  check(`${label}: played always wrong: help once, the other question once, after the second failure the resolve slide, and the story still ends`,
    retry === undefined ? null : [wrong.ended, wrong.seen.filter((x) => x === retry.help).length, wrong.seen.filter((x) => x === retry.second).length, wrong.seen.includes(retry.resolve)], [true, 1, 1, true]);
  const askedTwice = (run) => [...new Set(run.seen.filter((x, i) => kindOf(x) === 'question' && run.seen.indexOf(x) !== i))];
  check(`${label}: no question step is asked twice, played right or wrong (S19)`, [askedTwice(right), askedTwice(wrong)], [[], []]);
  const predicts = st.flow.graph.nodes.filter((n) => n.config.predict === true).map((n) => n.id);
  /* 2026-12-26 (guide-good-world 1.15): "speaker" wird weiter gelesen (story-sample), das Beispiel schreibt ihn nicht mehr — dort steht im Text, wer spricht. */
  const spoken = label === 'STORY_EXAMPLE' ? (n) => n.config.speaker !== undefined : (n) => n.type === 'show' && typeof n.config.speaker !== 'string';
  check(`${label}: has a prediction, ${label === 'STORY_EXAMPLE' ? 'no "speaker" anywhere' : 'a speaker on every shown step'}, audio + sync/syncFile + image with alt on the first steps`, [
    predicts.length > 0,
    st.flow.graph.nodes.filter(spoken).map((n) => n.id),
    st.flow.graph.nodes.some((n) => typeof n.config.audio === 'string' && typeof n.config.syncFile === 'string'),
    st.flow.graph.nodes.some((n) => typeof n.config.audio === 'string' && Array.isArray(n.config.sync)),
    st.flow.graph.nodes.filter((n) => typeof n.config.image === 'string').every((n) => typeof n.config.alt === 'string' && n.config.alt !== '')
  ], [true, [], true, true, true]);

  /* == 1. Das JSON allein ============================================================================================================== */
  const made = await M.memoryBase(doc, { media: NO_FILES });
  check(`${label}: the JSON alone imports`, 'error' in made ? made.error : 'ok', 'ok');
  if ('error' in made) continue;
  const lib = made.lib;
  /* S15: angemeldete Medien und VTT ohne Datei warnen (lesen geht) — sonst keine Warnung. */
  check(`${label}: no import warning except files not attached yet`, (made.warnings ?? []).filter((w) => !/(medium|VTT).*(nie jest|not attached|nicht)/i.test(w)), []);
  const flowDoc = lib.docs('flow')[0];
  check(`${label}: the flow is an episode flow (not a tower path)`, [M.isEpisodeFlow(M.episodeBindingsOf(lib), flowDoc.id), M.flowsOf(lib).some((f) => f.id === flowDoc.id)], [true, false]);
  const f = await findings(lib, NO_FILES);
  check(`${label}: no must finding without the media files`, f.must, []);
  const mediaCodes = f.layers.filter((x) => /media/i.test(x.code)).map((x) => `${x.code}:${x.weight}`);
  check(`${label}: declared media without a file are at most info (S15)`, [...new Set(mediaCodes)].filter((c) => !c.endsWith(':info')), []);
  console.log(`     should: ${f.should.join(', ') || '—'}; info: ${f.info.join(', ') || '—'}`);
  check(`${label}: no story.questionRepeated / story.choiceWayOnTaken (S18/S19)`, f.should.filter((c) => c === 'story.questionRepeated' || c === 'story.choiceWayOnTaken'), []);
  const withFiles = await findings(lib, { get: () => 'ok' });
  /* 2026-12-13 (owner: „Tego pytania tu nie ma") — the story flow opened WITHOUT its episode (Przebiegi → Graj, a page module, a path) still finds its questions. */
  {
    const cards = (await lib.cards()).cards;
    const plain = M.contentOfLibrary(lib, cards);
    const scoped = M.episodeScoped(plain, lib, flowDoc.id);
    const qsteps = M.readFlow(flowDoc.id, flowDoc.data).graph.nodes.filter((n) => n.type === 'question');
    check(`${label}: opened without its episode, every question step finds its question`, qsteps.filter((n) => M.askedCardOf(n, scoped.card) === null).map((n) => n.id), []);
    check(`${label}: a plain player without the scope would not (the bug)`, qsteps.some((n) => M.askedCardOf(n, plain.card) === null), true);
  }
  check(`${label}: no must finding with every file present`, withFiles.must, []);
}

/* == 3. Anhängen (Testgeschichte) ======================================================================================================= */
{
  const names = await readdir(ATTACH);
  const files = new Map();
  for (const n of names) files.set(`media/${n}`, new File([await readFile(join(ATTACH, n))], n, { type: n.endsWith('.wav') ? 'audio/wav' : n.endsWith('.vtt') ? 'text/vtt' : '' }));
  check('attached: the package reports only the media whose files are not attached', M.packageProblems(SAMPLE, files).map((p) => `${p.ref}:${p.reason}`).sort(),
    SAMPLE.media.filter((m) => !files.has(m.package)).map((m) => `${m.ref}:missing`).sort());
  const texts = new Map();
  for (const [k, file] of files) if (k.endsWith('.vtt')) texts.set(k, await file.text());
  const read = M.withSyncFiles(SAMPLE, (p) => M.packageText(texts, p));
  check('attached: the VTT is read into the step\'s sync, no VTT problem', [read.read, read.problems], [1, []]);
  const step = read.course.flows[0].graph.nodes.find((n) => n.id === 'okno');
  const vtt = M.parseVtt(texts.get('media/glos-1.vtt'));
  check('attached: VTT parses; the step\'s sync = its cues', [vtt.errors, step.config.sync], [[], M.syncJson(vtt.cues)]);
  const slideText = SAMPLE.entities.find((e) => e.ref === step.config.of).data.tekst;
  check('attached: every span matches the slide text', M.matchSync(slideText, step.config.sync).unmatched, []);
  const wav = Buffer.from(await files.get('media/glos-1.wav').arrayBuffer());
  const seconds = wav.readUInt32LE(40) / wav.readUInt32LE(28);
  const declared = SAMPLE.media.find((m) => m.package === 'media/glos-1.wav').duration;
  check('attached: the WAV is valid, its length = the declared duration; the spans lie inside it', [wav.toString('ascii', 0, 4), wav.toString('ascii', 8, 12), seconds, M.syncIssues(step.config.sync, seconds)], ['RIFF', 'WAVE', declared, []]);
  const inline = SAMPLE.flows[0].graph.nodes.find((n) => n.id === 'ola');
  check('inline sync of the second step matches its slide', M.matchSync(SAMPLE.entities.find((e) => e.ref === inline.config.of).data.tekst, M.readSync(inline.config.sync)).unmatched, []);

  const attachedOnly = { get: (k) => (k === 'media/glos-1.wav' || k === 'media/glos-1.vtt' ? 'ok' : undefined) };
  const states = (lib) => ({ get: (k) => attachedOnly.get(k) ?? (lib.docs('media').some((d) => d.id === k && d.data.package === 'media/glos-1.wav') ? 'ok' : 'missing') });
  const made = await M.memoryBase(read.course, { media: { get: (k) => attachedOnly.get(k) ?? 'missing' } });
  check('attached: the JSON with the read VTT imports', 'error' in made ? made.error : 'ok', 'ok');
  if (!('error' in made)) {
    const lib = made.lib;
    const stored = M.readFlow('F', lib.docs('flow')[0].data).graph.nodes.find((n) => n.id === 'okno');
    check('attached: the stored step keeps its sync (re-import replaces it in place)', M.readSync(stored.config.sync).length, 3);
    check('attached: no must finding', (await findings(lib, states(lib))).must, []);
    const broken = await findings(lib, { get: (k) => (k === 'media/glos-1.wav' ? 'unreadable' : undefined) });
    check('an attached file that cannot be read is a must', broken.must.some((c) => /unreadable/i.test(c)), true);
  }
  const undeclared = JSON.parse(JSON.stringify(SAMPLE));
  undeclared.flows[0].graph.nodes.find((n) => n.id === 'ola').config.audio = '@ss/m/nie-ma';
  const bad = await M.memoryBase(undeclared, { media: NO_FILES });
  const badMust = 'error' in bad ? ['import refused'] : (await findings(bad.lib, NO_FILES)).must;
  check('a step naming a medium that is not declared is a must (or refused by the import)', badMust.length > 0, true);
  if (!('error' in bad)) console.log(`     undeclared medium → ${badMust.join(', ')}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
