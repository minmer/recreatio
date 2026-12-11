/**
 * 2026-12-11 — COGITA-SCHICHTEN, P0 (documentation/cogita-layers/DESIGN.md §3): der Kontext einer Frage und die Engstelle der Karten,
 * ohne Browser und ohne Dienst:
 *   1. "scope" fehlt oder ist unbekannt → base; Zeiten "14:20" / "1:02:03" ↔ Sekunden; die Leser der neuen Dokumente sind duldsam;
 *   2. gebundene Karten stehen nie in `lib.cards()`, nur in `lib.contextCards(owner)` (und in der Vorschau eines Eintrags);
 *      Basisfassungen tragen sie als `bound`; ohne gebundene Fragen ist alles wie bisher (dieselbe Liste);
 *   3. eine richtige Antwort auf eine gebundene Fassung hebt die Kenntnis der Gruppe (`gaugeFromMarks`) — genau so viel wie dieselbe
 *      Antwort auf die Basisfassung; ein Thema wiegt die Gruppe weiter 1/n über die Karten, die die Messung sieht;
 *   4. kein Planer bekommt eine gebundene Karte: Powtórka (`start`), `dueUnits`, `oneEach`, `oneVariantEach`, die Eingabe der Weltkarte
 *      (`worldInputOf`), und `contentOfLibrary` (die zweite Wache) — ausser im Rahmen ihres Besitzers;
 *   5. `variantFor`: die eigene gebundene Fassung des Besitzers, sonst eine Basisfassung, nie die eines anderen Besitzers;
 *   6. die Hilfe der Basis nach einem Fehler: die Folien des Ablaufs für den Fehler-Tag, sonst die der Basisfassung.
 *
 *   node scripts/app-layers-scope-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-layers-scope-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/layers/layers';
export { variantFor, askableIn } from '${app}cogita/layers/contextAsk';
export { baseHelpFor } from '${app}cogita/layers/baseHelp';
export { dueUnits, oneEach, oneVariantEach, fpOf, groupIndex } from '${app}cogita/variants';
export { gaugeFromMarks, ownKnowness, cardKnowness } from '${app}cogita/knowing';
export { dueAt } from '${app}cogita/knowness';
export { start, readPlan } from '${app}cogita/revision';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { contentOfLibrary } from '${app}cogita/FlowPlayer';
export { memoryBase } from '${app}cogita/memoryBase';
export { exportCourse } from '${app}cogita/json';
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
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 11, 12);

/* == 1. Lesen ========================================================================================================================= */
{
  check('scope: absent, empty, unknown → base; the three bound scopes read', [undefined, '', 'story', 'narrative', ' Worksheet ', 'class', 'base'].map(M.readScope), ['base', 'base', 'base', 'narrative', 'worksheet', 'class', 'base']);
  check('owner kind per scope and back', [M.ownerKindOf('narrative'), M.ownerKindOf('worksheet'), M.ownerKindOf('class'), M.scopeOfOwnerKind('classsession')], ['episode', 'worksheet', 'classsession', 'class']);
  check('times: seconds, "m:ss", "h:mm:ss", garbage', [860, '860', '14:20', '1:02:03', '0:59.5', '14:60', 'x', -3].map(M.readTime), [860, 860, 860, 3723, 59.5, null, null, null]);
  check('time text', [860, 3723, 0, 59.9].map(M.timeText), ['14:20', '1:02:03', '0:00', '0:59']);
  check('via of an answer in context', [M.contextVia('episode', 'e1'), M.contextVia('worksheet', 'w1'), M.contextVia('classsession', 's1'), M.EPISODE_POSITION('e1')], ['episode:e1', 'worksheet:w1', 'class:s1', 'episode:e1']);
  const ep = M.readEpisode('e1', {
    name: 'Misja ISS', kind: 'audio', towers: ['@t1'], media: '@m',
    segments: [{ id: 's1', name: 'Start', links: { groups: ['g'] } }, { name: 'Bez id', slides: ['@sl'] }],
    markers: [{ at: '14:20', links: { towers: ['@t1'] } }, { at: 'zła' }],
    checkpoints: [{ after: 's1' }, { id: 'c2', at: '15:00', groups: ['g'] }],
    questions: [{ question: '@q', at: '6:10' }, { at: 3 }]
  });
  check('episode reader: ids filled, bad marker dropped, times in seconds, question without ref dropped',
    [ep.segments.map((s) => s.id), ep.markers.map((m) => [m.id, m.at]), ep.checkpoints.map((c) => [c.id, c.after ?? null, c.at ?? null, c.groups ?? null]), ep.questions],
    [['s1', 's2'], [['k1', 860]], [['c1', 's1', null, null], ['c2', null, 900, ['g']]], [{ question: '@q', at: 370 }]]);
  check('episode round trip through its stored shape', M.readEpisode('e1', M.episodeJson(ep)), ep);
  const ws = M.readWorksheet('w1', { name: 'Arkusz', data: [{ symbol: 'g', name: 'przyspieszenie', value: 9.81, unit: 'm/s²' }], phases: [{ name: 'Rozgrzewka', purpose: 'review', tasks: [{ title: 'T', towers: ['@t1'], groups: ['g'], steps: [{ label: 'm', question: '@q1' }, { label: 'bez' }], final: '@q2', selfCheck: true }] }, { purpose: 'zły', tasks: [{}] }] });
  check('worksheet reader: purpose default core, task links, steps without question dropped, space default 4',
    [ws.phases.map((p) => [p.id, p.purpose]), ws.phases[0].tasks[0].links, ws.phases[0].tasks[0].steps.length, ws.phases[0].tasks[0].space, ws.phases[1].tasks[0].id],
    [[['p1', 'review'], ['p2', 'core']], { towers: ['@t1'], groups: ['g'], slides: [] }, 1, 4, 'p2t1']);
  check('worksheet round trip through its stored shape', M.readWorksheet('w1', M.worksheetJson(ws)), ws);
  const cs = M.readClassSession('c1', { name: 'Lekcja', items: [{ id: 'i1', slides: ['@s'] }, { flow: '@f', from: 'a', to: 'b' }, { episode: '@e', towers: ['@t'] }, { worksheet: '@w', phase: 'p2' }, { question: '@q', groups: ['g'] }, { note: 'pusty' }] });
  check('class session reader: kinds by key, empty item dropped', cs.items.map((i) => [i.id, i.kind]), [['i1', 'slides'], ['i2', 'flow'], ['i3', 'episode'], ['i4', 'worksheet'], ['i5', 'question']]);
  check('class session round trip through its stored shape', M.readClassSession('c1', M.classSessionJson(cs)), cs);
  const md = M.readMediaDoc('m1', { name: 'Odcinek 1', mime: 'audio/mpeg', duration: '1:24', size: 1342177, package: 'media/iss-1.mp3' });
  check('media reader', [md.duration, md.size, md.package, md.file === undefined], [84, 1342177, 'media/iss-1.mp3', true]);
}

/* == 2.–6. Eine kleine Welt ============================================================================================================ */
const q = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], about: ['@w/t1'], ...more } });
/*
 * 2026-12-11 (P7) — die Besitzer sind echte Dokumente (`@name`, DECISIONS P5-9): der Import blockiert gebundene Fragen ohne Besitzer und
 * Gruppen ohne Basisfrage. Die Gruppe „sierota" hat deshalb eine Basisfrage; „eine Gruppe ohne Basisfassung" wird unten geprüft, indem
 * die Karten ohne diese Basisfrage gerechnet werden (dann trägt keine Karte die gebundene Fassung).
 */
const doc = (bound) => ({
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@w/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
  entities: [
    { ref: '@w/t1', kind: '@w/k/temat', data: { name: 'Dynamika' } },
    { ref: '@w/slajd', kind: '@w/k/temat', data: { name: 'Pomoc przy błędzie' } },
    { ref: '@w/inny', kind: '@w/k/temat', data: { name: 'Pomoc ogólna' } },
    q('@w/baza', 'Winda: jaka siła?', { group: 'newton', explain: ['@w/inny'], tags: ['', 'masa'] }),
    q('@w/luzem', 'Coś innego?'),
    q('@w/sierota-baza', 'Sierota w bazie?', { group: 'sierota' }),
    ...(bound ? [
      q('@w/rakieta', 'Rakieta: jaki ciąg?', { group: 'newton', scope: 'narrative', owner: '@w/ep-1', tags: ['', 'masa'] }),
      q('@w/obcy', 'Innego odcinka?', { group: 'newton', scope: 'narrative', owner: '@w/ep-2' }),
      q('@w/sama', 'Bez bazy?', { group: 'sierota', scope: 'worksheet', owner: '@w/ws-1' })
    ] : [])
  ],
  ...(bound ? {
    episodes: [
      { ref: '@w/ep-1', name: 'Odcinek 1', kind: 'story', towers: ['@w/t1'], segments: [{ id: 's1', name: 'Start', text: 'Rakieta.', links: { towers: ['@w/t1'], groups: ['newton'] } }], questions: [{ question: '@w/rakieta', after: 's1' }] },
      { ref: '@w/ep-2', name: 'Odcinek 2', kind: 'story', towers: ['@w/t1'], segments: [{ id: 's1', name: 'Start', text: 'Inny.', links: { towers: ['@w/t1'], groups: ['newton'] } }], questions: [{ question: '@w/obcy', after: 's1' }] }
    ],
    worksheets: [
      { ref: '@w/ws-1', name: 'Arkusz', phases: [{ id: 'p1', name: 'Start', purpose: 'core', tasks: [{ id: 't1', title: 'Zadanie', text: 'Policz.', towers: ['@w/t1'], groups: ['sierota'], steps: [], final: '@w/sama' }] }] }
    ]
  } : {}),
  flows: [{
    ref: '@w/opowiesc', name: 'Opowieść',
    graph: { nodes: [
      { id: 'a', type: 'question', x: 0, y: 0, config: { of: '@w/baza', onWrong: { byTag: { masa: ['@w/slajd'] } } } },
      { id: 'b', type: 'question', x: 0, y: 100, config: { of: '@w/rakieta' } },
      { id: 'z', type: 'end', x: 0, y: 200, config: {} }
    ], edges: [{ id: 'e1', from: 'a', out: 'right', to: 'b', in: 'in' }, { id: 'e2', from: 'b', out: 'right', to: 'z', in: 'in' }] }
  }]
});

const made = await M.memoryBase(doc(true));
if ('error' in made) throw new Error(made.error);
const plain = await M.memoryBase(doc(false));
if ('error' in plain) throw new Error(plain.error);
const lib = made.lib;
const id = (ref) => lib.byImportRef(ref.slice(1))?.id;
const docId = (kind, ref) => lib.docs(kind).find((d) => d.data._ref === ref.slice(1))?.id;
const EP1 = docId('episode', '@w/ep-1');
const EP2 = docId('episode', '@w/ep-2');
const WS1 = docId('worksheet', '@w/ws-1');
check('the owners are docs of the base (resolved from @name)', [typeof EP1, typeof EP2, typeof WS1, new Set([EP1, EP2, WS1]).size], ['string', 'string', 'string', 3]);
const set = await lib.cards();
const cards = set.cards;
const keyOf = (ref) => [...cards, ...set.context].find((c) => c.entity === id(ref))?.key;
const BASE = keyOf('@w/baza');
const ROCKET = keyOf('@w/rakieta');
const OTHER = keyOf('@w/obcy');
const LONE = keyOf('@w/sama');
const LONE_BASE = keyOf('@w/sierota-baza');

/* == 2. Die Engstelle ================================================================================================================== */
{
  check('a question without "scope" is a base card (no scope on the card)', cards.find((c) => c.key === BASE)?.scope, undefined);
  check('bound cards are absent from cards()', [cards.some((c) => c.key === ROCKET), cards.some((c) => c.key === OTHER), cards.some((c) => c.key === LONE), cards.length], [false, false, false, 3]);
  check('…and present in context, with scope and owner', set.context.map((c) => [c.entity === id('@w/rakieta') ? 'rakieta' : c.entity === id('@w/obcy') ? 'obcy' : 'sama', c.scope, c.owner]).sort(), [['obcy', 'narrative', EP2], ['rakieta', 'narrative', EP1], ['sama', 'worksheet', WS1]].sort());
  check('contextCards(owner) gives only that owner\'s cards', [(await lib.contextCards(EP1)).map((c) => c.key), (await lib.contextCards('nikt')).length, (await lib.contextCards()).length], [[ROCKET], 0, 3]);
  check('the entry preview still shows a bound question\'s card', (await lib.cardsFor(id('@w/rakieta'))).map((c) => c.key), [ROCKET]);
  const base = cards.find((c) => c.key === BASE);
  check('the base member carries its group\'s bound members (key + fingerprint)', base?.bound?.map((b) => b.key).sort(), [ROCKET, OTHER].sort());
  check('groupIndex lists them as members; fpOf knows their fingerprints', [[...(M.groupIndex(cards).get('group:newton') ?? [])].sort(), M.fpOf(cards, ROCKET) === set.context.find((c) => c.key === ROCKET)?.fingerprint], [[BASE, ROCKET, OTHER].sort(), true]);
  const plainSet = await plain.lib.cards();
  check('without bound questions: no context, no "bound" on any card', [plainSet.context.length, plainSet.cards.some((c) => c.bound !== undefined), plainSet.cards.length], [0, false, 3]);
  const exported = M.exportCourse(plain.lib, 'w');
  check('an old base exports no "scope"/"owner" keys', JSON.stringify(exported.entities).includes('"scope"') || JSON.stringify(exported.entities).includes('"owner"'), false);
}

/* == 3. Kenntnis der Gruppe ============================================================================================================ */
{
  const marksFrom = (m) => (k) => M.fpOf(cards, k) === undefined ? [] : (m[k] ?? []);
  const deps = [];
  const right = { [ROCKET]: [{ at: NOW - 10 * MIN, correctness: 1 }] };
  const g0 = M.gaugeFromMarks(cards, marksFrom({}), deps, NOW);
  const g1 = M.gaugeFromMarks(cards, marksFrom(right), deps, NOW);
  check('without answers the base member is unknown', g0.states.get(BASE) ?? null, null);
  check('a right bound answer gives the base member the group\'s state (knowness > 0)', [g1.states.has(BASE), M.cardKnowness(g1, BASE) > 0], [true, true]);
  const t1 = id('@w/t1');
  /* Dieselbe Antwort auf die Basisfassung selbst, in der Welt ohne gebundene Fragen: dasselbe Ergebnis für das Thema. */
  const pcards = (await plain.lib.cards()).cards;
  const pBase = pcards.find((c) => c.entity === plain.lib.byImportRef('w/baza')?.id).key;
  const gp = M.gaugeFromMarks(pcards, (k) => (k === pBase ? right[ROCKET] : []), deps, NOW);
  const pt1 = plain.lib.byImportRef('w/t1')?.id;
  check('the topic weighs the group 1/n over the cards it sees: same knowness as the same answer on the base member', r4(M.ownKnowness(g1, t1)), r4(M.ownKnowness(gp, pt1)));
  const lone = M.gaugeFromMarks(cards.filter((c) => c.key !== LONE_BASE), marksFrom({ [LONE]: [{ at: NOW - MIN, correctness: 1 }] }), deps, NOW);
  check('a group without a base member (its base question left out) keeps its bound answers out of every state', [...lone.states.keys()], []);
  check('another owner\'s bound answer still credits the group (it is a member)', M.gaugeFromMarks(cards, marksFrom({ [OTHER]: [{ at: NOW - MIN, correctness: 1 }] }), deps, NOW).states.has(BASE), true);
}

/* == 4. Kein Planer sieht gebundene Karten ============================================================================================ */
{
  const bound = new Set([ROCKET, OTHER, LONE]);
  const marks = (k) => (k === ROCKET ? [{ at: NOW - 3 * 86_400_000, correctness: 1 }] : []);
  const session = M.start({ plan: M.readPlan(cards, { mode: 'once', stackSize: 10, order: 'given', pick: 'next' }), all: cards, marks, deps: [], now: NOW, seed: 's' });
  /* Ohne das mitgetragene `bound` der Basisfassung: das nennt die gebundenen Schlüssel, ist aber keine Karte. */
  const noBound = (k, v) => (k === 'bound' ? undefined : v);
  const shown = JSON.stringify(session, noBound);
  check('a review plan never holds a bound card', [...bound].some((k) => shown.includes(`"${k}"`)), false);
  check('dueUnits counts the group once (bound answers as group history)', M.dueUnits(cards, (k) => marks(k), (m) => M.dueAt(m), NOW + 365 * 86_400_000).count, 1);
  check('oneEach / oneVariantEach never return a bound card', [M.oneEach(cards).map((c) => c.key).some((k) => bound.has(k)), M.oneVariantEach(cards.map((c) => c.key), new Map(cards.map((c) => [c.key, c])), () => []).some((k) => bound.has(k))], [false, false]);
  /* Die Einträge der Karte nennen jede Entität (auch die gebundene Frage, als Eintrag); Türme, Stufen, Läufe und Einstufung zählen `cards`. */
  const input = M.worldInputOf(lib, cards);
  check('the world map input cards (towers, levels, runs, placement) hold no bound card', [input.cards.map((c) => c.key).some((k) => bound.has(k)), input.cards.length], [false, 3]);
  const content = M.contentOfLibrary(lib, cards);
  check('guard 2: a base flow naming a bound question gets no card; the base question still does', [content.card(id('@w/rakieta')), content.card(id('@w/baza'))?.key], [null, BASE]);
  check('guard 2: inside its owner the bound question is asked; another owner\'s is not', [M.contentOfLibrary(lib, cards, { owner: EP1 }).card(id('@w/rakieta'))?.key, M.contentOfLibrary(lib, cards, { owner: EP2 }).card(id('@w/rakieta'))], [ROCKET, null]);
}

/* == 5. Welche Fassung im Kontext ===================================================================================================== */
{
  const ctx = await lib.contextCards(EP1);
  check('variantFor: the owner\'s own bound member', M.variantFor(lib, cards, ctx, 'newton', EP1)?.key, ROCKET);
  check('variantFor: without an own member a base member, never another owner\'s', [M.variantFor(lib, cards, await lib.contextCards(), 'group:newton', 'ep-9')?.key, M.variantFor(lib, cards.filter((c) => c.key !== LONE_BASE), [], 'sierota', WS1)], [BASE, null]);
  const askable = M.askableIn(EP1);
  check('askableIn: base cards and own bound cards only', [askable({}), askable({ scope: 'narrative', owner: EP1 }), askable({ scope: 'narrative', owner: EP2 })], [true, true, false]);
}

/* == 6. Hilfe der Basis =============================================================================================================== */
{
  const rocket = set.context.find((c) => c.key === ROCKET);
  const wrongIdx = rocket.answer.correct === 0 ? 1 : 0;
  const wrong = M.baseHelpFor(lib, rocket, { correct: false, correctness: 0 }, wrongIdx);
  check('after a wrong answer with tag "masa": the flow\'s help for that tag on the base member', [wrong.tags, wrong.from, wrong.slides, wrong.member], [['masa'], 'tag', [id('@w/slajd')], id('@w/baza')]);
  const untagged = M.baseHelpFor(lib, { ...rocket }, { correct: false, correctness: 0 }, null);
  check('without a tag: the base member\'s explain slides', [untagged.from, untagged.slides], ['member', [id('@w/inny')]]);
  check('after a right answer: no slides', M.baseHelpFor(lib, rocket, { correct: true, correctness: 1 }, rocket.answer.correct).slides, []);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
