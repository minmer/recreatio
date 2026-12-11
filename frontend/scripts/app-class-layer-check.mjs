/**
 * 2026-12-11 — COGITA-SCHICHTEN, P4 Zajęcia (documentation/cogita-layers/DESIGN.md §4.5, SPEC §5), ohne Browser und ohne Dienst:
 *   1. was ein Punkt verlinkt: eigene Türme/Gruppen ∪ abgeleitet (Folien → erklärende Fragen und die Einheit, Ablaufstück → Einheit
 *      und Fragen im Bereich, Odcinek-Stück → Segmente/Marken im Bereich, Arkusz-Phase → Aufgaben, Frage → Gruppe);
 *   2. die Leinwand: Seiten je Punkt, weiter/zurück, an den Enden stehen bleiben, springen;
 *   3. „Start z klasą": Fragen der Zajęcia als Teile „Fragen nacheinander" (aufeinanderfolgende ein Teil, ohne Karte aussen vor);
 *   4. nur ein erkannter Lernender zählt — anonyme Stimmen, die Leinwand und Fragen ohne richtige Antwort nie;
 *   5. die Basis aus einer Bibliothek (`sessionWorldOf`): eine gebundene Frage nur für ihre eigenen Zajęcia, nie für andere;
 *   6. der Editor: neue Punkte, verschieben, vollständig, gespeicherte Gestalt hin und zurück.
 *
 *   node scripts/app-class-layer-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-class-layer-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/classSession/sessionModel';
export { sessionWorldOf } from '${app}cogita/classSession/sessionWorld';
export { readClassSession, classSessionJson, readEpisode, readWorksheet } from '${app}cogita/layers/layers';
export { readLessonConfig } from '${app}cogita/lesson/lessonTally';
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

/* == Eine Basis von Hand ================================================================================================= */
const episode = M.readEpisode('ep', {
  name: 'Misja ISS', kind: 'audio', towers: ['T-orbit'], media: 'm1',
  segments: [
    { id: 's1', name: 'Start', from: 0, to: 60, links: { towers: ['T-newton'], groups: ['newton'] } },
    { id: 's2', name: 'Orbita', from: 60, to: 120, links: { groups: ['orbit'] } },
    { id: 's3', name: 'Powrót', from: 120, to: 200, links: { groups: ['powrot'] } }
  ],
  markers: [{ id: 'k1', at: 90, links: { groups: ['predkosc'] } }, { id: 'k2', at: 150, links: { groups: ['hamowanie'] } }],
  questions: [{ question: 'q-ep', after: 's2' }]
});
const worksheet = M.readWorksheet('ws', {
  name: 'Arkusz', phases: [
    { id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'A', towers: ['T-newton'], groups: ['newton'], steps: [{ label: 'm', question: 'q-ws' }] }] },
    { id: 'p2', name: 'Rdzeń', purpose: 'core', tasks: [{ id: 't2', title: 'B', groups: ['orbit'] }] }
  ]
});
const card = (key, group) => ({ key, group: group === undefined ? undefined : `group:${group}` });
const QUESTIONS = {
  'q-base': { id: 'q-base', card: card('q-base', 'newton'), group: 'newton' },
  'q-class': { id: 'q-class', card: card('q-class', 'newton'), group: 'newton' },
  'q-vote': { id: 'q-vote', card: null },
  'q-ep': { id: 'q-ep', card: card('q-ep', 'orbit'), group: 'orbit' },
  'q-ws': { id: 'q-ws', card: card('q-ws', 'masa'), group: 'masa' },
  'q-flow': { id: 'q-flow', card: card('q-flow', 'sila'), group: 'sila' }
};
const world = {
  entity: (r) => (r.startsWith('@') ? r.slice(1) : r),
  flow: (r) => (r === 'f1' ? { id: 'f1', name: 'Jednostka', unit: 'T-newton', steps: [
    { id: 'a', kind: 'slide', of: 'slide-1' }, { id: 'b', kind: 'question', of: 'q-flow' }, { id: 'c', kind: 'slide', of: 'slide-2' }, { id: 'd', kind: 'slide', of: 'slide-3' }
  ] } : null),
  episode: (r) => (r === 'ep' ? episode : null),
  worksheet: (r) => (r === 'ws' ? worksheet : null),
  question: (r) => QUESTIONS[r] ?? null,
  questionsOfSlide: (s) => (s === 'slide-1' ? ['q-base'] : []),
  towersOf: (e) => (e === 'slide-1' || e === 'q-base' ? ['T-newton'] : e === 'slide-9' ? ['T-orbit'] : [])
};

const session = M.readClassSession('cs-1', {
  name: 'Lekcja', forClass: 'klasa-7a', items: [
    { id: 'i1', slides: ['slide-1', 'slide-9'], towers: ['@T-extra'] },
    { id: 'i2', flow: 'f1', from: 'b', to: 'c' },
    { id: 'i3', episode: 'ep', from: 's2', to: 's2' },
    { id: 'i4', worksheet: 'ws', phase: 'p1' },
    { id: 'i5', question: 'q-class', groups: ['dodatkowa'] },
    { id: 'i6', question: 'q-vote' },
    { id: 'i7', question: 'q-base' },
    { id: 'i8', slides: ['slide-2'] },
    { id: 'i9', question: 'q-ep' }
  ]
});
const L = (i) => { const l = M.itemLinks(session.items[i], world); return [l.towers, l.groups]; };

/* == 1. Verweise ======================================================================================================== */
{
  check('slides: own tower first, then units showing them, groups of the questions explaining them', L(0), [['T-extra', 'T-newton', 'T-orbit'], ['newton']]);
  check('flow range b..c: its unit, the question and slide inside the range only', L(1), [['T-newton'], ['sila']]);
  check('flow range: steps in range', M.flowRange(world.flow('f1'), 'b', 'c').map((s) => s.id), ['b', 'c']);
  check('episode s2 only: segment links, markers inside its span, the question after it — not the episode towers', L(2), [[], ['orbit', 'predkosc']]);
  check('whole episode: towers, every segment and marker', (() => { const l = M.itemLinks({ id: 'x', kind: 'episode', episode: 'ep', links: { towers: [], groups: [], slides: [] } }, world); return [l.towers, l.groups]; })(),
    [['T-orbit', 'T-newton'], ['newton', 'orbit', 'powrot', 'predkosc', 'hamowanie']]);
  check('worksheet phase p1: task links and the groups of its step questions', L(3), [['T-newton'], ['newton', 'masa']]);
  check('question: own group first, then the question\'s group', L(4), [[], ['dodatkowa', 'newton']]);
  check('a vote without a correct answer links nothing by itself', L(5), [[], []]);
  check('missing targets derive nothing', M.derivedLinks({ kind: 'flow', flow: 'nope' }, world), { towers: [], groups: [], slides: [] });
  check('session links = union in item order', (() => { const l = M.sessionLinks(session, world); return [l.towers, l.groups]; })(),
    [['T-extra', 'T-newton', 'T-orbit'], ['newton', 'sila', 'orbit', 'predkosc', 'masa', 'dodatkowa']]);
}

/* == 2. Die Leinwand ==================================================================================================== */
{
  check('pages per item: slides each, flow range per slide, others one', session.items.map((i) => M.stepsOf(i, world)), [2, 1, 1, 1, 1, 1, 1, 1, 1]);
  const walk = [];
  let at = { item: 0, page: 0 };
  for (let k = 0; k < 12; k += 1) { walk.push(`${at.item}.${at.page}`); at = M.advance(session, at, 1, world); }
  check('forward: through the pages, then the next item; stops at the end', walk, ['0.0', '0.1', '1.0', '2.0', '3.0', '4.0', '5.0', '6.0', '7.0', '8.0', '8.0', '8.0']);
  check('back from item 1 lands on the last page of item 0', M.advance(session, { item: 1, page: 0 }, -1, world), { item: 0, page: 1 });
  check('back at the very start stays', M.advance(session, { item: 0, page: 0 }, -1, world), { item: 0, page: 0 });
  check('jump clamps', [M.jumpTo(session, 99), M.jumpTo(session, -3)], [{ item: 8, page: 0 }, { item: 0, page: 0 }]);
  check('empty session', M.advance({ ...session, items: [] }, { item: 3, page: 2 }, 1, world), { item: 0, page: 0 });
}

/* == 3. Mit der Klasse ================================================================================================== */
{
  const parts = M.lessonPartsOf(session, world);
  check('class questions → question parts: consecutive ones together, the vote without a card left out, a slide splits', parts,
    [{ questions: ['q-class', 'q-base'], tower: 'T-newton' }, { questions: ['q-ep'] }]);
  const config = M.readLessonConfig({ title: 'Lekcja', parts });
  check('the parts are a valid lesson configuration', config?.parts.length, 2);
  check('no questions, no parts', M.lessonPartsOf({ ...session, items: session.items.slice(0, 4) }, world), []);
}

/* == 4. Wer zählt ====================================================================================================== */
{
  const graded = { graded: true };
  check('identified learner going through it: counts', M.countsForKnowledge({ identified: true }, graded, 'learn'), true);
  check('anonymous: never', M.countsForKnowledge({ identified: false }, graded, 'learn'), false);
  check('projector: never, even when someone is signed in', M.countsForKnowledge({ identified: true }, graded, 'present'), false);
  check('no correct answer: never', M.countsForKnowledge({ identified: true }, { graded: false }, 'learn'), false);
  check('prediction: never', M.countsForKnowledge({ identified: true }, { graded: true, predict: true }, 'learn'), false);
}

/* == 5. Aus einer Bibliothek ============================================================================================ */
{
  const q = (ref, prompt, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], ...more } });
  const made = await M.memoryBase({
    format: 'recreatio.cogita.course',
    kinds: [
      { ref: '@w/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] },
      { ref: '@w/k/slajd', name: 'Slajd', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }, { key: 'text', label: 'Tekst', type: 'blocks' }] }
    ],
    entities: [
      { ref: '@w/t1', kind: '@w/k/temat', data: { name: 'Dynamika' } },
      { ref: '@w/s1', kind: '@w/k/slajd', data: { name: 'Druga zasada', text: 'F = m a' } },
      q('@w/baza', 'Winda?', { group: 'newton', explain: ['@w/s1'] }),
      q('@w/klasa', 'Rakieta w klasie?', { group: 'newton', scope: 'class', owner: '@w/zaj1' }),
      q('@w/obca', 'Inne zajęcia?', { group: 'newton', scope: 'class', owner: '@w/zaj2' }),
      { ref: '@w/glos', kind: 'question', data: { form: 'one', prompt: 'Jak myślicie?', options: ['a', 'b'] } }
    ],
    classSessions: [{ ref: '@w/zaj1', name: 'Lekcja 1', items: [] }, { ref: '@w/zaj2', name: 'Lekcja 2', items: [] }],
    flows: [{
      ref: '@w/jednostka', name: 'Jednostka', unit: '@w/t1',
      graph: { nodes: [
        { id: 'a', type: 'show', x: 0, y: 0, config: { of: '@w/s1' } },
        { id: 'b', type: 'question', x: 0, y: 100, config: { of: '@w/baza' } },
        { id: 'z', type: 'end', x: 0, y: 200, config: {} }
      ], edges: [{ id: 'e1', from: 'a', out: 'next', to: 'b', in: 'in' }, { id: 'e2', from: 'b', out: 'right', to: 'z', in: 'in' }] }
    }]
  });
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const id = (ref) => lib.byImportRef(ref.slice(1))?.id;
  const set = await lib.cards();
  const CS1 = lib.byImportRef('w/zaj1', 'classsession')?.id ?? 'cs-1';
  const CS2 = lib.byImportRef('w/zaj2', 'classsession')?.id ?? 'cs-2';
  check('the owners resolve to the imported class sessions', [CS1 !== 'cs-1', CS2 !== 'cs-2'], [true, true]);
  const w1 = M.sessionWorldOf(lib, set.cards, await lib.contextCards(CS1), CS1);
  const w2 = M.sessionWorldOf(lib, set.cards, await lib.contextCards(CS2), 'cs-9');
  check('own class question: a card for its own session', w1.question('@w/klasa')?.card?.key !== undefined, true);
  check('another session\'s class question: no card (never asked outside its owner)', [w1.question('@w/obca')?.card ?? null, w2.question('@w/klasa')?.card ?? null], [null, null]);
  check('a base question: a card everywhere; its group by name', [w1.question('@w/baza')?.card !== null, w1.question('@w/baza')?.group, w2.question('@w/baza')?.card !== null], [true, 'newton', true]);
  check('a vote without a correct answer: known, no card', [w1.question('@w/glos')?.id === id('@w/glos'), w1.question('@w/glos')?.card], [true, null]);
  const flow = w1.flow('@w/jednostka');
  check('flow by @name: unit resolved, steps in graph order', [flow?.unit === id('@w/t1'), flow?.steps.map((s) => [s.id, s.kind])], [true, [['a', 'slide'], ['b', 'question']]]);
  const s = M.readClassSession(CS1, { name: 'L', items: [{ slides: ['@w/s1'] }, { question: '@w/klasa' }, { question: '@w/obca' }] });
  const linksOf = (i) => { const l = M.itemLinks(s.items[i], w1); return [l.towers.map((x) => (x === id('@w/t1') ? 't1' : x)), l.groups]; };
  check('a slide of the base links its unit\'s tower and the group of the question explaining it', linksOf(0), [['t1'], ['newton']]);
  check('lesson parts from a real base: only the own class question', M.lessonPartsOf(s, w1).map((p) => p.questions.length), [1]);
  /* 2026-12-11 (P7, P4-5) — die laufende Stunde findet die Schlüssel ihrer Fragen-Teile auch unter den Klassenfragen (LessonHost). */
  const keys = M.lessonPartsOf(s, w1)[0].questions;
  const lookup = M.lessonLookupCards(set);
  check('live lesson: the class question of a part is found among the lookup cards (not among the base cards)', [keys.every((k) => lookup.some((c) => c.key === k)), keys.some((k) => set.cards.some((c) => c.key === k))], [true, false]);
  check('live lesson: the lookup adds only class-scoped cards to the base cards', [lookup.length - set.cards.length, lookup.slice(set.cards.length).every((c) => c.scope === 'class')], [set.context.filter((c) => c.scope === 'class').length, true]);
  check('live lesson: without class questions the lookup is the base list itself', M.lessonLookupCards({ cards: set.cards, context: [] }) === set.cards, true);
}

/* == 6. Der Editor ===================================================================================================== */
{
  const items = [];
  for (const k of M.ITEM_KINDS) items.push(M.blankItem(k, M.newItemId(items)));
  check('new items: ids i1…i5, one per kind, none complete', [items.map((i) => i.id), items.map((i) => i.kind), items.filter(M.itemComplete).length],
    [['i1', 'i2', 'i3', 'i4', 'i5'], ['slides', 'flow', 'episode', 'worksheet', 'question'], 0]);
  check('new id skips taken ones', M.newItemId([{ id: 'i2' }, { id: 'i3' }]), 'i4');
  check('move up/down, ends unchanged', [M.moveItem(['a', 'b', 'c'], 1, -1), M.moveItem(['a', 'b', 'c'], 2, 1), M.moveItem(['a', 'b', 'c'], 0, 1)], [['b', 'a', 'c'], ['a', 'b', 'c'], ['b', 'a', 'c']]);
  const back = M.readClassSession('cs-1', M.classSessionJson(session));
  check('stored shape round trip keeps items, ranges, phase, own links', back, session);
  check('forClass kept', back.forClass, 'klasa-7a');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
