/**
 * 2026-12-13 — GESCHICHTEN, P3 (documentation/cogita-stories/SPEC.md §1, DESIGN.md §2.6/§3.3/§4 P3): ein Odcinek, der seinen Ablauf
 * spielt — das Modell des Spielers ohne Browser:
 *   1. der Ablauf aus der Bindung (`episodeFlowOf`), die Verweise der Schritte (`walkModelOf`), Frage-Schritte ohne Vorhersage;
 *   2. der gegangene Weg wächst (erster Besuch), welcher Schritt verlassen ist (Kante, Sprung, gemerkte Stelle, Ende);
 *   3. Haltepunkte "after": <schritt> — genannte und abgeleitete Gruppen, „Słuchaj dalej" nimmt das Offene mit, am Ende "ohne after";
 *   4. eine Antwort im Ablauf gilt als gefragt, eine Vorhersage nicht; die Schlussprüfung; ein toter Zweig der Wahl kehrt zurück;
 *   5. „Posłuchaj jeszcze raz" → der letzte gegangene Schritt, der die Gruppe (oder einen Turm der Frage) verlinkt;
 *   6. die Stelle `episode:<id>` mit "<schritt>@<sekunde>": Rundweg, Vereinigung mit dem Weg des Ablaufs, Zusammenführen zweier Geräte,
 *      die Sekunde nur am selben Schritt, ein geänderter Graph;
 *   6b. S16 — die Powtórka am Ende: getroffene Gruppen (Weg und Segmente), nur Fragen der Basis, ungezeigte Fassungen zuerst, ohne Basisfrage nichts;
 *   7. Odcinki aus Segmenten bleiben, wie sie waren (dieselbe Zeitleiste, `isFlowEpisode` falsch).
 *
 *   node scripts/app-story-episode-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-episode-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/episode/episodeModel';
export { asksFor, entityRef, episodeFlowOf, episodesOf, revisionAsks, walkModelOf } from '${app}cogita/episode/episodeLib';
export { isFlowEpisode } from '${app}cogita/story/storyCore';
export { readEpisode } from '${app}cogita/layers/layers';
export { mergePosition } from '${app}cogita/learn';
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

/* == Eine kleine Welt mit einer Geschichte ============================================================================================= */
const question = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], feedback: ['Tak.', 'Nie.'], explanation: 'Bo tak.', about: ['@w/t1'], ...more } });
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const world = {
  format: 'recreatio.cogita.course',
  kinds: [
    { ref: '@w/k/temat', name: 'Temat nauki', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] },
    { ref: '@w/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }, { key: 'o_czym', label: 'O czym', type: 'ref', to: ['@w/k/temat'] }] }
  ],
  entities: [
    { ref: '@w/t1', kinds: ['@w/k/temat'], data: { nazwa: 'Wapień' } },
    { ref: '@w/s1', kinds: ['@w/k/slajd'], data: { tytul: 'Wapień', tekst: 'Wapień to skała osadowa.', o_czym: '@w/t1' } },
    { ref: '@w/s-jaskinia', kinds: ['@w/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka.', o_czym: '@w/t1' } },
    { ref: '@w/s-zbocze', kinds: ['@w/k/slajd'], data: { tytul: 'Zbocze', tekst: 'Chłopcy szukają kamienia.' } },
    { ref: '@w/s-slepa', kinds: ['@w/k/slajd'], data: { tytul: 'Ślepa uliczka', tekst: 'Lisek nie sprzeda drugiej sowy.' } },
    question('@w/q-base', 'Z czego jest wapień?', { group: 'wapien', core: true, explain: ['@w/s1'] }),
    question('@w/q-cave', 'Jak powstają nacieki?', { group: 'nacieki', explain: ['@w/s1'] }),
    /* S16 — weitere Fassungen der Basis (für die Powtórka) und eine nur für den Unterricht. */
    question('@w/q-base2', 'Wapień to skała…?', { group: 'wapien', explain: ['@w/s1'] }),
    question('@w/q-cave2', 'Co tworzy stalaktyty?', { group: 'nacieki', explain: ['@w/s1'] }),
    question('@w/q-vote', 'Kto był w jaskini?', { group: 'nacieki', use: 'lesson', explain: ['@w/s1'] }),
    question('@w/q-jan', 'Jan, z czego jest ta skała?', { group: 'wapien', scope: 'narrative', owner: '@w/ep/sowa' }),
    question('@w/q-pred', 'Co się stanie z sową Zenona?', { group: 'wapien', scope: 'narrative', owner: '@w/ep/sowa' })
  ],
  flows: [
    {
      ref: '@w/f/sowa', name: 'Sowa z rysą', use: 'episode',
      graph: { nodes: [
        node('s1', 'show', { of: '@w/s-jaskinia', links: { groups: ['nacieki'] } }),
        node('q1', 'question', { of: '@w/q-jan' }),
        node('r1', 'show', { of: '@w/s1' }),
        node('p1', 'question', { of: '@w/q-pred', predict: true }),
        node('s2', 'show', { of: '@w/s-zbocze', links: { groups: ['kras'] } }),
        node('ch', 'choice', { options: [{ label: 'Kup drugą sowę' }, { label: 'Zdobądź surowiec' }] }),
        node('d1', 'show', { of: '@w/s-slepa' }),
        node('q2', 'question', { of: '@w/q-cave' }),
        node('z', 'end')
      ], edges: [
        edge('s1', 'next', 'q1'), edge('q1', 'right', 'p1'), edge('q1', 'wrong', 'r1'), edge('r1', 'next', 'q1'), edge('p1', 'right', 's2'), edge('p1', 'wrong', 's2'),
        edge('s2', 'next', 'ch'), edge('ch', 'o0', 'd1'), edge('d1', 'next', 'ch'), edge('ch', 'o1', 'q2'), edge('q2', 'right', 'z'), edge('q2', 'wrong', 'z')
      ] },
      start: 's1'
    }
  ],
  media: [{ ref: '@w/m/m1', name: 'A', mime: 'audio/mpeg', duration: 60, package: 'media/a.mp3' }, { ref: '@w/m/m2', name: 'B', mime: 'audio/mpeg', duration: 30, package: 'media/b.mp3' }],
  episodes: [
    { ref: '@w/ep/sowa', name: 'Sowa z rysą', kind: 'story', towers: ['@w/t1'], flow: '@w/f/sowa',
      checkpoints: [{ id: 'c1', after: 's1', name: 'Po jaskini' }, { id: 'c2', after: 's2' }, { id: 'c3', after: 'q2', groups: ['wapien'] }, { id: 'c4', groups: ['kras'] }] },
    { ref: '@w/ep/seg2', name: 'Segmenty z pytaniem', kind: 'story', segments: [{ id: 'a', name: 'A', links: { groups: ['wapien'] } }, { id: 'b', name: 'B', links: { towers: ['@w/t1'] } }], questions: [{ question: '@w/q-cave', after: 'b' }] },
    { ref: '@w/ep/stary', name: 'Segmenty', kind: 'audio', segments: [{ id: 'a', name: 'A', media: '@w/m/m1', links: { groups: ['wapien'] } }, { id: 'b', name: 'B', media: '@w/m/m2' }], checkpoints: [{ id: 'k1', after: 'a' }] }
  ]
};
const made = await M.memoryBase(world);
if ('error' in made) throw new Error(made.error);
const lib = made.lib;
const idOf = (ref) => lib.byImportRef(ref.slice(1))?.id;
const episodes = M.episodesOf(lib);
const ep = episodes.find((e) => e.name === 'Sowa z rysą');
const missing = { id: 'x', flow: '@w/f/nie-ma' };
const old = episodes.find((e) => e.name === 'Segmenty');
const T1 = idOf('@w/t1');

/* == 1. Ablauf, Verweise, Frage-Schritte =============================================================================================== */
const flow = M.episodeFlowOf(lib, ep);
check('episodeFlowOf: the bound flow; a binding that does not resolve → null', [flow?.name, flow?.graph.nodes.length, M.episodeFlowOf(lib, missing)], ['Sowa z rysą', 9, null]);
const m = M.walkModelOf(lib, ep, flow);
check('walkModelOf: question steps that count (a prediction does not)', [...m.asking].sort(), ['q1', 'q2']);
check('walkModelOf: links of steps — a question its group, a slide its own "links" and what it is about',
  [m.linksOf('q1').groups, m.linksOf('s1').groups, m.linksOf('s1').towers, m.linksOf('r1').towers, m.linksOf('ch').groups], [['wapien'], ['nacieki'], [T1], [T1], []]);
check('graphOrder: breadth first from the start, then the rest', M.graphOrder(flow.start, flow.graph.nodes, flow.graph.edges), ['s1', 'q1', 'p1', 'r1', 's2', 'ch', 'd1', 'q2', 'z']);

/* == 2.–4. Ein Weg durch die Geschichte ================================================================================================ */
const isEdge = (a, b) => flow.graph.edges.some((e) => e.from === a && e.to === b);
let prev = null;
let s = M.freshWalk();
const offers = [];
/* So wie `FlowEpisodeRun.onStep`: der Weg wächst, verlassene Schritte bieten ihre Haltepunkte an (der Lernende hört weiter). */
const step = (to, { ended = false, keepListening = true } = {}) => {
  const left = M.leftSteps(prev, { step: to, ended }, isEdge);
  prev = to;
  s = M.walkTo(m, s, to, []);
  const due = M.checkpointsDue(m, s, left, ended);
  if (due.length > 0) {
    const o = M.walkOffer(m, s, due.map((c) => c.id));
    s = M.walkPass(s, due.map((c) => `cp:${c.id}`));
    offers.push({ at: to, cps: due.map((c) => c.id), ...o });
    if (!keepListening) for (const g of [...o.carried, ...o.fresh]) s = M.walkAsked(m, s, g);
  }
  return left;
};
{
  check('the first step: nothing left', step('s1'), []);
  check('leaving s1 along an edge offers c1 with its derived group', [step('q1'), offers.at(-1)], [['s1'], { at: 'q1', cps: ['c1'], carried: [], fresh: ['nacieki'] }]);
  /* q1 falsch beantwortet (zählt: die Gruppe ist gefragt), die Hilfe, noch einmal. */
  s = M.walkAsked(m, s, 'wapien');
  step('r1');
  check('a retry loop: back to the question along an edge; the walk keeps the first visit only', [step('q1'), s.walked], [['r1'], ['s1', 'q1', 'r1']]);
  step('p1');
  check('pending after "keep listening" at c1: the skipped group stays open; the answered question\'s group does not', M.walkPending(m, s), ['nacieki']);
  check('a prediction step neither counts nor re-links its question\'s group (the asked group stays asked)', [M.walkPending(m, s).includes('wapien'), m.linksOf('p1').groups], [false, []]);
  step('s2');
  check('leaving s2: c2 carries the skipped group first, then the new one (the asked one is not offered again)', [step('ch'), offers.at(-1)], [['s2'], { at: 'ch', cps: ['c2'], carried: ['nacieki'], fresh: ['kras'] }]);
  check('derived groups of c2 on this walk: everything since c1\'s step, in first-link order', M.walkCheckpointGroups(m, s, ep.checkpoints.find((c) => c.id === 'c2')), ['wapien', 'kras']);
  check('explicit groups of c3', M.walkCheckpointGroups(m, s, ep.checkpoints.find((c) => c.id === 'c3')), ['wapien']);
  /* Ein toter Zweig der Wahl: zur Folie und zurück. */
  step('d1');
  check('a dead-end option returns to the choice: no new checkpoint, the choice walked once', [step('ch'), offers.length, s.walked.filter((x) => x === 'ch').length], [['d1'], 2, 1]);

  /* 5. Posłuchaj jeszcze raz */
  check('listen again: the latest walked step linking the group', [M.walkListenAgain(m, s, 'nacieki'), M.walkListenAgain(m, s, 'group:kras')], [{ step: 's1', from: 'linked' }, { step: 's2', from: 'linked' }]);
  check('listen again: through a tower of the question; else the current step', [M.walkListenAgain(m, s, 'zzz', [T1]), M.walkListenAgain(m, s, 'zzz')], [{ step: 'r1', from: 'linked' }, { step: 'ch', from: 'current' }]);
  check('a jump back (listen again) leaves nothing: no checkpoint fires', M.leftSteps('ch', { step: 's1', ended: false }, isEdge), []);
  check('the remembered place restored (start → kept step, no edge) leaves nothing', M.leftSteps('s1', { step: 'q2', ended: false }, isEdge), []);

  step('q2');
  s = M.walkAsked(m, s, 'nacieki');
  check('answered in the flow: the carried group is no longer open', M.walkPending(m, s), ['kras']);
  check('the end: the last two steps are left; c3 (after q2) and c4 (no "after" = at the end) offered together, only the open group',
    [step('z', { ended: true }), offers.at(-1)], [['q2', 'z'], { at: 'z', cps: ['c3', 'c4'], carried: ['kras'], fresh: [] }]);
  const end = { ...s, done: true };
  check('closing check: everything still open from the walk', M.walkClosing(m, end), ['kras']);
  check('after answering it: nothing open, progress 100 %', [M.walkClosing(m, M.walkAsked(m, end, 'kras')), M.walkShare(m, end)], [[], 1]);
  check('a walk without the end is never 100 %', M.walkShare(m, s) < 1, true);
  check('asksFor: only groups with a variant (own narrative or base) are offered — "kras" has none',
    M.asksFor(lib, [], [], ['wapien', 'kras'], ep.id).map((a) => a.group).length <= 1, true);

  /* Eine Gruppe, die nach dem Fragen wieder verlinkt wird, ist wieder offen. */
  let r = M.walkTo(m, M.freshWalk(), 's1', []);
  r = M.walkPass(r, ['cp:c1']);
  r = M.walkAsked(m, r, 'nacieki');
  check('asked before a later link: open again once a later walked step links it (and a walked, unanswered question step is due)', [M.walkPending(m, r), M.walkPending(m, M.walkTo(m, r, 'q2', ['s1', 'q1', 'p1', 's2', 'ch']))], [[], ['nacieki', 'wapien']]);
  check('the question step the learner stands on is not due yet', M.walkPending(m, M.walkTo(m, M.freshWalk(), 'q1', ['s1'])), []);
}

/* == 6. Die Stelle ===================================================================================================================== */
{
  const sec = M.walkSecond(s, 'q2', 12.53);
  const pos = M.walkPositionOf(m, sec, 1000);
  check('position: flow episode:<id>, step "<step>@<second>", the walk, passed checkpoints and asked marks, lasting name',
    [pos.flow === `episode:${ep.id}`, pos.step, pos.visited, pos.chapters.filter((c) => c.startsWith('p:')).sort(), pos.chapters.filter((c) => c.startsWith('asked:')).sort(), pos.ref],
    [true, 'q2@12.5', ['s1', 'q1', 'r1', 'p1', 's2', 'ch', 'd1', 'q2', 'z'], ['p:cp:c1', 'p:cp:c2', 'p:cp:c3', 'p:cp:c4'], ['asked:nacieki@q2', 'asked:wapien@q1'], 'episode:w/ep/sowa']);
  const back = M.readWalk(m, pos);
  check('round trip: the same walk, checkpoints, asked marks and spot', [back.walked, [...back.passed].sort(), M.walkPending(m, back), back.spot], [sec.walked, [...sec.passed].sort(), M.walkPending(m, sec), { step: 'q2', second: 12.5 }]);
  check('resume second only when the flow resumes at the same step', [M.resumeSecond(back, 'q2'), M.resumeSecond(back, 'ch'), M.resumeSecond(back, undefined)], [12.5, 0, 0]);
  check('the walk of the flow position joins the episode walk (first visits kept, unknown steps dropped)',
    M.readWalk(m, { ...pos, visited: ['s1', 'q1'] }, { flow: flow.id, step: 'ch', visited: ['s1', 'q1', 'p1', 's2', 'ch', 'gone'], at: 1 }).walked, ['s1', 'q1', 'p1', 's2', 'ch']);
  check('no episode position yet: the walk from the flow position, nothing passed', (() => { const w = M.readWalk(m, undefined, { flow: flow.id, step: 'q1', visited: ['s1', 'q1'], at: 1 }); return [w.walked, w.passed.size, w.spot.step]; })(), [['s1', 'q1'], 0, null]);
  const a = M.walkPositionOf(m, M.walkPass(M.walkTo(m, M.freshWalk(), 's1', []), ['cp:c1']), 10);
  const b = M.walkPositionOf(m, M.walkAsked(m, M.walkTo(m, M.freshWalk(), 'q1', ['s1']), 'wapien'), 20);
  const merged = M.readWalk(m, M.mergePosition(a, b));
  check('two devices: passed and asked are joined (mergePosition), the newer place wins', [[...merged.passed], [...merged.asked.keys()], merged.spot.step], [['cp:c1'], ['wapien'], 'q1']);
  check('a changed graph (re-import): steps that no longer exist drop out of the walk and the spot', (() => {
    const w = M.readWalk(m, { ...pos, step: 'old@5', visited: ['s1', 'old', 'q1'] });
    return [w.walked, w.spot];
  })(), [['s1', 'q1'], { step: null, second: 0 }]);
  check('walkTo: the same step keeps its second; another step starts at 0', [M.walkTo(m, sec, 'q2', []).spot, M.walkTo(m, sec, 'z', []).spot], [{ step: 'q2', second: 12.53 }, { step: 'z', second: 0 }]);
}

/* == 6b. S16 — die Powtórka am Ende: jede getroffene Gruppe, Fragen der Basis, unabhängig von der Geschichte =========================== */
{
  const set = await lib.cards();
  const keyOf = (ref) => set.cards.find((c) => c.entity === idOf(ref))?.key;
  const end = { ...s, done: true };
  const met = M.walkMet(m, end);
  check('walkMet: every group met on the walk, in first-met order — the asked one ("wapien") too, though nothing is open for it',
    [met, M.walkPending(m, end).includes('wapien')], [['nacieki', 'wapien', 'kras'], false]);
  const asked = M.walkQuestions(flow.graph.nodes, end.walked).map((q) => M.entityRef(lib, q));
  check('walkQuestions: the questions the walked question steps asked (the prediction too)', asked.sort(), [idOf('@w/q-jan'), idOf('@w/q-pred'), idOf('@w/q-cave')].sort());
  const shown = new Set(asked);
  const rev = M.revisionAsks(lib, set.cards, met, null, shown);
  check('revisionAsks: one base question per met group; "kras" (no base question) skipped; the story\'s own base question ("q-cave") and the lesson-only one come after an unseen variant',
    rev.map((a) => [a.group, a.card.entity]), [['nacieki', idOf('@w/q-cave2')], ['wapien', idOf('@w/q-base')]]);
  check('revisionAsks: never a narrative (bound) question, never a lesson-only one — even when bound cards are handed in',
    M.revisionAsks(lib, [...set.context, ...set.cards], ['wapien', 'nacieki', 'wapien'], null, new Set([idOf('@w/q-base'), idOf('@w/q-cave'), idOf('@w/q-cave2')]))
      .map((a) => [a.group, a.card.scope ?? 'base', a.card.entity === idOf('@w/q-vote')]), [['wapien', 'base', false], ['nacieki', 'base', false]]);
  check('revisionAsks: a group with only narrative questions has nothing to ask',
    M.revisionAsks(lib, set.context.map((c) => ({ ...c, group: 'group:nur-opowiesc' })), ['nur-opowiesc']), []);
  check('revisionAsks: all base variants shown already → still one (the first)', M.revisionAsks(lib, set.cards, ['nacieki'], null, new Set([idOf('@w/q-cave'), idOf('@w/q-cave2')])).map((a) => a.card.entity), [idOf('@w/q-cave')]);
  /* Mit Lernendem: q-cave nie beantwortet, aber in der Geschichte gezeigt; q-cave2 richtig beantwortet — die ungezeigte kommt zuerst. */
  const learner = { marks: (k) => (k === keyOf('@w/q-cave2') ? [{ at: 1000, correctness: 1 }] : []) };
  check('revisionAsks with a learner: a variant the story did not show wins over one it showed (even a never-answered one)',
    M.revisionAsks(lib, set.cards, ['nacieki'], learner, new Set([idOf('@w/q-cave')])).map((a) => a.card.entity), [idOf('@w/q-cave2')]);
  check('revisionAsks with a learner, nothing shown: the usual choice (never answered first)',
    M.revisionAsks(lib, set.cards, ['nacieki'], learner, new Set()).map((a) => a.card.entity), [idOf('@w/q-cave')]);

  /* Dieselbe Regel für ein Odcinek aus Segmenten. */
  const seg2 = episodes.find((e) => e.name === 'Segmenty z pytaniem');
  const tl2 = M.timelineOf(seg2);
  const groupOf = M.groupLookup([...set.context, ...set.cards]);
  const done2 = { ...M.pass(M.freshState(tl2), tl2.events.map((e) => e.id), { seg: 1, local: Infinity }), done: true };
  const met2 = M.timelineMet(tl2, done2, groupOf);
  const shown2 = new Set(M.timelineQuestions(tl2, done2));
  check('segment episode: met groups from passed segments and timed questions; the timed question counts as shown',
    [met2, [...shown2]], [['wapien', 'nacieki'], [idOf('@w/q-cave')]]);
  check('segment episode: the same revision rule (base only, unseen variant first)',
    M.revisionAsks(lib, set.cards, met2, null, shown2).map((a) => [a.group, a.card.entity]), [['wapien', idOf('@w/q-base')], ['nacieki', idOf('@w/q-cave2')]]);
  check('segment episode: a group not yet passed is not met', M.timelineMet(tl2, M.pass(M.freshState(tl2), ['seg:a'], { seg: 0, local: 1 }), groupOf), ['wapien']);
}

/* == 7. Segmente wie zuvor ============================================================================================================= */
{
  check('a segment episode is no flow episode', [M.isFlowEpisode(old), M.isFlowEpisode(ep), M.episodeFlowOf(lib, old)], [false, true, null]);
  const tl = M.timelineOf(old, (x) => lib.docs('media').find((d) => d.id === x)?.data.duration ?? null);
  const st = M.pass(M.freshState(tl), ['seg:a', 'cp:k1'], { seg: 1, local: 0 });
  check('segment timeline, checkpoint and pending unchanged', [tl.mode, tl.total, tl.events.map((e) => e.id), M.pending(tl, st, () => null)], ['segments', 90, ['seg:a', 'cp:k1', 'seg:b'], ['wapien']]);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
