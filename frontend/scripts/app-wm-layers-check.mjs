/**
 * 2026-12-18 — THE LAYERS OF THE REGIONS VIEW AND „SPRAWDZENIE WIDOKU" (`src/app/cogita/worldmap/regions/rgHints.ts`, `rgLayers.ts`,
 * `rgChecks.ts`, `rgImport.ts`), without a browser, on a synthetic world and the documented example (`fixtures/regions-example.json`):
 *   1. `settings.mapHints`: every new key read (stories, labs), defaults, colour / open rule, unknown keys and bad values with paths;
 *   2. references at every depth with their path (`hintRefs`), deepest-wins regions;
 *   3. stories: stations, roles per tower, derived required, missing / refreshed for a learner, start, checkpoints, progress;
 *   4. labs: needed vs used, default needs from "review" phases, method, open / closed by each rule with the missing count, anchor;
 *      question paths, lessons, the generic anchor list;
 *   5. checks: each fires (unknown refs with paths, region loose naming the towers, story without towers, lab without place …);
 *   6. import: the example world gives no warning at all; a broken copy gives the view warnings (with paths).
 *
 *   node scripts/app-wm-layers-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-layers-'));
const R = 'src/app/cogita/worldmap/regions/';
const entries = { hints: `${R}rgHints.ts`, layers: `${R}rgLayers.ts`, checks: `${R}rgChecks.ts` };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [H, L, C] = await Promise.all(Object.keys(entries).map(load));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* -- A synthetic world ----------------------------------------------------------------------------------------------------------
   a → b → c (region A), d → e, d → f (region B); g needs c and e (pulls out of B2); h alone. Area "AREA-A" = a, b, c. */
const NEEDS = { a: [], b: ['a'], c: ['b'], d: [], e: ['d'], f: ['d'], g: ['c', 'e'], h: [] };
const towers = new Set(Object.keys(NEEDS));
const world = {
  isTower: (id) => towers.has(id),
  needs: (id) => NEEDS[id] ?? [],
  areaTowers: (id) => (id === 'AREA-A' ? ['a', 'b', 'c'] : undefined)
};
const episode = {
  id: 'EP', name: 'Episode', towers: ['h'],
  parts: [{ id: 's1', name: 'One', towers: ['e'] }, { id: 's2', name: 'Two', towers: ['f', 'g'] }, { id: 's3', name: 'Three', towers: [] }],
  checkpoints: [{ id: 'c1', after: 's1', name: 'After one' }, { id: 'c2', after: 's3' }, { id: 'c3' }]
};
const lab = { id: 'LAB', name: 'Lab', towers: ['a', 'b', 'c'], review: ['a'], methods: ['Titration', 'Weighing'] };

/* -- 1. Reading ---------------------------------------------------------------------------------------------------------------- */
{
  const h = H.readMapHints({
    stories: [{ of: 'EP', question: '  Why?  ', color: '#ABC', start: 'EDGE', refreshed: ['e'], taught: ['f'], story: 'h' }, { of: 'EP', question: 'second' }],
    labs: [{ of: 'LAB', needs: ['a', 'b'], uses: 'c', method: 'Titration', open: 2 }, { of: 'L2', open: 'any' }, { of: 'L3', open: 'always' }, { of: 'L4' }, { of: 'L5', open: 'never' }]
  });
  const s = h.stories.get('EP');
  check('read: story — question trimmed, "color" alias, colour lower-cased, start "edge" (any case), roles, first listing wins',
    [s.question, s.colour, s.start, s.required, s.refreshed, s.taught, s.story, h.stories.size], ['Why?', '#abc', 'edge', undefined, ['e'], ['f'], ['h'], 1]);
  check('read: lab — needs/uses/method, open rules (n, any, always, default all, unreadable → all)',
    [h.labs.get('LAB').needs, h.labs.get('LAB').uses, h.labs.get('LAB').method, h.labs.get('LAB').open, h.labs.get('L2').open, h.labs.get('L3').open, h.labs.get('L4').open, h.labs.get('L5').open, h.labs.get('L4').needs],
    [['a', 'b'], ['c'], 'Titration', { atLeast: 2 }, 'any', 'always', 'all', 'all', undefined]);
  check('read: open rule — "3" and 3 are numbers, 0 and "x" unreadable', [H.readOpenRule('3'), H.readOpenRule(3), H.readOpenRule(0), H.readOpenRule('x')], [{ atLeast: 3 }, { atLeast: 3 }, null, null]);
  check('read: a world without hints — empty stories and labs', [H.readMapHints(undefined).stories.size, H.readMapHints({}).labs.size], [0, 0]);
  check('read: existing keys unchanged (regions, short, at)', (() => { const x = H.readMapHints({ regions: [{ name: 'A', towers: ['a'] }], short: [{ of: 'a', name: 'Aa' }], at: [{ of: 'LAB', tower: 'b' }] }); return [x.regions[0].name, x.short.get('a'), x.at.get('LAB')]; })(), ['A', 'Aa', 'b']);
  check('problems: unknown keys inside stories / labs named with their path; bad colour and open rule',
    H.mapHintsProblems({ stories: [{ of: 'EP', colour: 'blue', shape: 1 }], labs: [{ of: 'LAB', open: 'never', size: 2 }], lessons: [] }).map((p) => `${p.kind}:${p.where}.${p.key}${p.value === undefined ? '' : `=${p.value}`}`),
    ['unknownKey:mapHints.lessons', 'unknownKey:mapHints.stories[0].shape', 'unknownKey:mapHints.labs[0].size', 'badValue:mapHints.stories[0].colour=blue', 'badValue:mapHints.labs[0].open=never']);
}

/* -- 2. References at every depth ---------------------------------------------------------------------------------------------- */
{
  const raw = {
    regions: [{ name: 'A', towers: ['a'], regions: [{ name: 'A1', regions: [{ name: 'A1x', towers: ['b', 'c'], areas: 'AREA-A' }] }] }],
    short: [{ of: 'a', name: 'x' }], at: [{ of: 'LAB', tower: 'b' }],
    stories: [{ of: 'EP', start: 'edge', required: ['a'], story: ['h'] }], labs: [{ of: 'LAB', needs: ['a'], uses: ['c'] }]
  };
  check('hintRefs: every reference with its exact path and what it must name ("edge" is no reference)', H.hintRefs(raw).map((r) => `${r.path}:${r.want}`), [
    'mapHints.regions[0].towers[0]:tower', 'mapHints.regions[0].regions[0].regions[0].towers[0]:tower', 'mapHints.regions[0].regions[0].regions[0].towers[1]:tower',
    'mapHints.regions[0].regions[0].regions[0].areas:area', 'mapHints.short[0].of:towerOrArea', 'mapHints.at[0].of:placed', 'mapHints.at[0].tower:tower',
    'mapHints.stories[0].of:route', 'mapHints.stories[0].required[0]:tower', 'mapHints.stories[0].story[0]:tower',
    'mapHints.labs[0].of:worksheet', 'mapHints.labs[0].needs[0]:tower', 'mapHints.labs[0].uses[0]:tower'
  ]);
  const bad = { ...raw, regions: [{ name: 'A', towers: ['a', 'zz'], regions: [{ name: 'A1', regions: [{ name: 'A1x', towers: ['b', 'EP'], areas: ['nope'] }] }] }], stories: [{ of: 'LAB', start: 'qq' }], labs: [{ of: 'EP', needs: ['yy'] }] };
  const found = C.viewChecks({ ...world, hints: H.readMapHints(bad), rawHints: bad, episodes: [episode], labs: [lab] }).filter((w) => w.code === 'unknownRef').map((w) => w.path);
  check('checks: unknown references at every depth, also of the wrong kind (a tower where an episode is meant, …), with their paths', found, [
    'mapHints.regions[0].towers[1]', 'mapHints.regions[0].regions[0].regions[0].towers[1]', 'mapHints.regions[0].regions[0].regions[0].areas[0]',
    'mapHints.stories[0].of', 'mapHints.stories[0].start', 'mapHints.labs[0].of', 'mapHints.labs[0].needs[0]'
  ]);
  const msg = C.viewChecks({ ...world, hints: H.readMapHints(bad), rawHints: bad, episodes: [episode], labs: [lab], label: (id) => `@${id}` }).find((w) => w.code === 'unknownRef');
  check('checks: the message names the reference, its path and what was expected', msg.message, 'Map: "@zz" at mapHints.regions[0].towers[1] is not a tower of this world — ignored.');
  /* Deepest wins: "b" listed in A and in A1x — counted in A1x; a duplicate at the same depth is named. */
  const twice = { regions: [{ name: 'A', towers: ['a', 'b'], regions: [{ name: 'A1', towers: ['b', 'c'] }] }, { name: 'B', towers: ['b', 'd'] }] };
  check('checks: the same tower in two regions of the same level — named (deeper listings are fine)', C.viewChecks({ ...world, hints: H.readMapHints(twice), rawHints: twice }).filter((w) => w.code === 'towerTwice').map((w) => w.path), ['mapHints.regions[1].towers[0]']);
  const empty = { regions: [{ name: 'Ghost', towers: ['zz'] }, { name: 'Real', towers: ['a'] }] };
  check('checks: a region with no tower of the map is named (not drawn)', C.viewChecks({ ...world, hints: H.readMapHints(empty), rawHints: empty }).filter((w) => w.code === 'regionEmpty').map((w) => w.path), ['mapHints.regions[0]']);
}

/* -- 3. Stories ---------------------------------------------------------------------------------------------------------------- */
{
  const hints = H.readMapHints({ stories: [{ of: 'EP', question: 'Why g?', colour: '#2e86c1', start: 'edge', required: ['d'], refreshed: ['e'], taught: ['g'], story: ['f', 'h'] }], at: [{ of: 'EP', tower: 'g' }] });
  const conquered = (t) => t === 'e';
  const storyAt = (id) => (id === 'EP' ? { part: 's2' } : undefined);
  const s = L.layersOf({ ...world, hints, episodes: [episode], conquered, storyAt }).stories[0];
  check('story: stations in the order of the parts, then its own towers; parts named on the stations', s.stations.map((x) => `${x.tower}:${x.role}:${x.part ?? '-'}`), ['e:refreshed:s1', 'f:story:s2', 'g:taught:s2', 'h:story:-']);
  check('story: roles per tower (required included), leading question, colour, start at the edge, sign at "at"',
    [[...s.roles.entries()].map(([k, v]) => `${k}=${v}`), s.question, s.colour, s.start, s.at], [['d=required', 'e=refreshed', 'f=story', 'g=taught', 'h=story'], 'Why g?', '#2e86c1', { kind: 'edge' }, 'g']);
  check('story: missing required towers for this learner; refreshed towers he lacks (e is conquered → none)', [s.required, s.missing, s.refresh, s.derived], [['d'], ['d'], [], false]);
  check('story: checkpoints after the last station of their part (a part without stations: the one before), by time only: none',
    s.checkpoints.map((c) => c.station ?? null), [0, 2, null]);
  check('story: progress — in part s2 of 3 (`at`: the part, which the map names)', s.progress, { partsDone: 1, partsTotal: 3, done: false, at: 's2' });
  const plain = L.layersOf({ ...world, episodes: [episode] }).stories[0];
  check('story without hints: every linked tower taught; required derived (direct prerequisites outside the story); start at the first station',
    [plain.stations.map((x) => x.role), plain.required, plain.derived, plain.start, plain.missing, plain.progress], [['taught', 'taught', 'taught', 'taught'], ['d', 'c'], true, { kind: 'tower', tower: 'e' }, ['d', 'c'], undefined]);
  const roleExtra = H.readMapHints({ stories: [{ of: 'EP', taught: ['a'] }] });
  check('story: a tower given a role but not linked joins the stations (after the linked ones)', L.layersOf({ ...world, hints: roleExtra, episodes: [episode] }).stories[0].stations.map((x) => x.tower), ['e', 'f', 'g', 'h', 'a']);
  check('story: finished → all parts done', L.layersOf({ ...world, episodes: [episode], storyAt: () => ({ done: true }) }).stories[0].progress, { partsDone: 3, partsTotal: 3, done: true });
  check('story position from a stored step "<segment>@<sec>"', [L.storyPositionOf(episode, { step: 's2@14.5' }), L.storyPositionOf(episode, { step: 'x', done: true }), L.storyPositionOf(episode, undefined)], [{ part: 's2' }, { done: true }, undefined]);
  check('story position at the end of a part: the learner stands before the next one; at the end of the last one: there', [L.storyPositionOf(episode, { step: 's1@end' }).part, L.storyPositionOf(episode, { step: 's3@end' }).part], ['s2', 's3']);
  /* 2026-12-26 — a story on a flow: its place names a step. Left halfway it is begun, and how far is counted in steps. */
  const walk = { ...episode, parts: [], steps: 8 };
  const kept = L.storyPositionOf(walk, { step: 'n3@12.5', visited: ['n1', 'n2', 'n3'], at: 77 });
  check('a story on a flow: its step, how many lie behind, when it was left', kept, { part: 'n3', walked: 2, when: 77 });
  const on = (pos) => L.layersOf({ ...world, episodes: [walk], storyAt: () => L.storyPositionOf(walk, pos) }).stories[0].progress;
  check('… its progress halfway, only opened, finished, never opened', [on({ step: 'n3@0', visited: ['n1', 'n2', 'n3'] }), on({ step: 'n1@0', visited: ['n1'] }), on({ step: 'n8@0', done: true }), on(undefined)],
    [{ partsDone: 2, partsTotal: 8, done: false, at: 'n3' }, { partsDone: 0, partsTotal: 8, done: false, at: 'n1' }, { partsDone: 8, partsTotal: 8, done: true }, undefined]);
}

/* -- 4. Labs, lessons, anchors ------------------------------------------------------------------------------------------------- */
{
  const lay = (open, conqueredSet, extra = {}) => L.layersOf({
    ...world, hints: H.readMapHints({ labs: [{ of: 'LAB', needs: ['a', 'b', 'c'], uses: ['g'], open, ...extra }] }), labs: [lab], conquered: (t) => conqueredSet.includes(t)
  }).labs[0];
  const all = lay('all', ['a']);
  check('lab: needed vs used, method (from its methods), rule "all" — closed, 2 missing', [all.needs, all.uses, all.method, all.open, all.missing, all.missingTowers], [['a', 'b', 'c'], ['g'], 'Titration, Weighing', false, 2, ['b', 'c']]);
  check('lab: open rules — any (1 conquered: open), 2 of 3 (1 conquered: 1 missing), always (open), all (all conquered: open)',
    [[lay('any', ['a']).open, lay('any', []).missing], [lay(2, ['a']).open, lay(2, ['a']).missing], lay('always', []).open, lay('all', ['a', 'b', 'c']).open], [[true, 1], [false, 1], true, true]);
  const plain = L.layersOf({ ...world, labs: [lab] }).labs[0];
  check('lab without hints: needs = towers of its review phases, uses = the rest, method = its methods, anchor = centre of its towers',
    [plain.needs, plain.uses, plain.method, plain.rule, plain.anchor], [['a'], ['b', 'c'], 'Titration, Weighing', 'all', { kind: 'centre', towers: ['a', 'b', 'c'] }]);
  const at = L.layersOf({ ...world, hints: H.readMapHints({ at: [{ of: 'LAB', tower: 'b' }] }), labs: [lab] }).labs[0];
  check('lab: "at" places it at that tower', at.anchor, { kind: 'at', tower: 'b' });
  check('lab: no tower and no "at" — not on the map', L.layersOf({ ...world, labs: [{ ...lab, towers: [], review: [] }] }).labs.length, 0);
  const lessons = [{ id: 'S', name: 'Lesson', items: [{ id: 'i1', label: 'Start', towers: ['a'] }, { id: 'i2', label: 'Then', towers: ['zz', 'd'] }] }];
  const m = L.layersOf({ ...world, hints: H.readMapHints({ at: [{ of: 'S', tower: 'd' }] }), episodes: [episode], labs: [lab], lessons });
  check('lesson: items in order with their towers, "at" kept', [m.lessons[0].items.map((i) => i.towers), m.lessons[0].towers, m.lessons[0].at], [[['a'], ['d']], ['a', 'd'], 'd']);
  check('anchors: one list { id, kind, towers, at? } for the layout', m.anchors.map((a) => `${a.kind}:${a.id}:${a.towers.join('')}:${a.at ?? '-'}`), ['lab:LAB:abc:-', 'story:EP:efgh:e', 'lesson:S:ad:d']);
  check('neededCount', [L.neededCount('all', 3), L.neededCount('any', 3), L.neededCount('any', 0), L.neededCount('always', 3), L.neededCount({ atLeast: 5 }, 3)], [3, 1, 0, 0, 3]);
}

/* -- 5. Checks ----------------------------------------------------------------------------------------------------------------- */
{
  const codes = (input) => C.viewChecks({ ...world, ...input }).map((w) => w.code);
  const region = (regions, over = {}) => { const raw = { regions }; return C.viewChecks({ ...world, ...over, hints: H.readMapHints(raw), rawHints: raw, label: (id) => '@' + id }); };
  const byCode = (list, code) => list.filter((x) => x.code === code);
  /* 2026-12-18 — the old rule (under 80 % of the prerequisites stay inside) is gone: g (in B) needs c (in A, the EARLIER region) — normal, silent. */
  const build = [{ name: 'A', towers: ['a', 'b', 'c'] }, { name: 'B', towers: ['d', 'e', 'f', 'g'] }];
  check('regions: a prerequisite into an EARLIER sibling region (B builds on A) is no error — nothing is reported', region(build).map((x) => x.code), []);
  /* 2026-12-19 — no order or acyclicity between sibling regions: thematic groups, prerequisites cross them both ways. */
  check('regions: the list in the other order (A needs-wise later) — nothing is reported', region([build[1], build[0]]).map((x) => x.code), []);
  check('regions: A needs B and B needs A — nothing is reported', region(build, { needs: (id) => (id === 'a' ? ['g'] : NEEDS[id] ?? []) }).map((x) => x.code), []);
  const flat = byCode(region([{ name: 'Flat', towers: ['a', 'c', 'h', 'e', 'f'] }]), 'regionLoose');
  check('regionLoose: 5 towers and no prerequisite inside — named with the counts', [flat.length, flat[0]?.path, flat[0]?.message],
    [1, 'mapHints.regions[0]', 'Map: the towers of the region "Flat" (mapHints.regions[0]) hardly need each other — 0 prerequisites inside for 5 towers. A region is a group that is built up together: link the towers that build on each other, or split the region.']);
  check('regionLoose: silent for a connected region and for fewer than 5 towers', [byCode(region([{ name: 'All', towers: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }]), 'regionLoose').length, byCode(region([{ name: 'S', towers: ['a', 'd', 'h'] }]), 'regionLoose').length], [0, 0]);
  const nested = [{ name: 'All', towers: ['h'], regions: [build[1], build[0]] }];
  check('regions: sub-regions in any order — nothing is reported', region(nested).map((x) => x.code), []);
  check('storyNoTowers: an episode that links no tower', codes({ episodes: [{ id: 'E2', name: 'Empty', parts: [{ id: 's1', name: 'x', towers: ['zz'] }], checkpoints: [], towers: [] }] }), ['storyNoTowers']);
  const roles = H.readMapHints({ stories: [{ of: 'EP', required: ['e'], taught: ['e', 'g'], story: ['c'] }] });
  check('storyRoleTwice and storySideNeeded: a tower in two roles; side knowledge needed by a taught tower',
    C.viewChecks({ ...world, hints: roles, episodes: [episode], label: (id) => `@${id}` }).map((x) => x.message), [
      'Map: in the story "Episode" the tower @e is both required and taught — required wins.',
      'Map: in the story "Episode" the side tower @c is needed by @g — side knowledge is never a prerequisite; make it required or refreshed.'
    ]);
  check('labNoPlace: a lab with no tower and no "at"', codes({ labs: [{ ...lab, towers: [], review: [] }] }), ['labNoPlace']);
  check('labNoPlace: silent with "at"', codes({ hints: H.readMapHints({ at: [{ of: 'LAB', tower: 'a' }] }), labs: [{ ...lab, towers: [], review: [] }] }), []);
  check('lessonNoTowers', codes({ lessons: [{ id: 'S', name: 'S', items: [{ id: 'i', label: '', towers: [] }] }] }), ['lessonNoTowers']);
  {
    const texts = await Promise.all(['en', 'de', 'pl'].map(async (l) => JSON.parse(await readFile(`src/locales/${l}/cogitaMapView.json`, 'utf8'))));
    check('every check code (14, with the three of the build forms since 2026-12-26) has a text in en, de and pl', [C.VIEW_CHECKS.length, C.VIEW_CHECKS.filter((c) => texts.every((j) => typeof j.check?.[c] === 'string' && j.check[c].length > 0)).length], [14, 14]);
  }
  /* 2026-12-19 (map round 3) — a thing in the hubs of two regions: reported once, at the second listing, the first wins. */
  {
    const two = region([{ name: 'A', towers: ['a', 'b'], hub: { things: ['EP'] } }, { name: 'B', towers: ['c'], hub: { things: ['EP'], intro: 'zz' } }], { episodes: [episode] });
    const hw = byCode(two, 'hubTwice');
    check('hubTwice: an episode in two hubs → one warning at the second hub, naming the first', [hw.length, hw[0]?.path, /mapHints\.regions\[0\]\.hub\.things\[0\]/.test(hw[0]?.message ?? '')], [1, 'mapHints.regions[1].hub.things[0]', true]);
    /* 2026-12-23 (WB-RUIN-15) — a laboratory never stands at a hub: each listing says where it stands instead, never hubTwice. */
    const labTwo = region([{ name: 'A', towers: ['a', 'b'], hub: { things: ['LAB'] } }, { name: 'B', towers: ['c'], hub: { things: ['LAB'] } }], { labs: [lab] });
    check('hubLab: a lab in two hubs → a warning at each listing, where it stands (the region of what it needs), no hubTwice', [byCode(labTwo, 'hubLab').map((w) => w.path), byCode(labTwo, 'hubTwice').length, byCode(labTwo, 'hubLab')[0]?.message], [
      ['mapHints.regions[0].hub.things[0]', 'mapHints.regions[1].hub.things[0]'], 0,
      'Map: @LAB is listed in a hub at mapHints.regions[0].hub.things[0] — a laboratory no longer stands at a hub; it stands in the region "A", among the towers it needs (@a).'
    ]);
    /* Every way it can stand: its "at"; what it uses (nothing needed); a tie between regions; a tower in no region; nothing at all;
       more than three towers; nested regions (the top region holding most, there the deepest holding most). */
    const L = (id, review, towers = review) => ({ id, name: id, towers, review, methods: [] });
    const wayRaw = { regions: [{ name: 'Top', regions: [{ name: 'S1', towers: ['a'] }, { name: 'S2', towers: ['b', 'c'] }], hub: { things: ['LAB', 'USES', 'TIE', 'LOOSE', 'NONE', 'MANY', 'NEST'] } }, { name: 'Other', towers: ['d', 'e'] }], at: [{ of: 'LAB', tower: 'd' }] };
    const ways = byCode(C.viewChecks({ ...world, labs: [lab, L('USES', [], ['b', 'c', 'd']), L('TIE', ['a', 'd']), L('LOOSE', ['h']), L('NONE', []), L('MANY', ['a', 'b', 'c', 'h']), L('NEST', ['a', 'b', 'c', 'e'])], hints: H.readMapHints(wayRaw), rawHints: wayRaw, label: (id) => '@' + id }), 'hubLab');
    check('hubLab: where it stands — its "at"; what it uses; a tie names no region; a tower in no region names none; nothing; "…" after three; nested: the deepest region holding most',
      ways.map((w) => w.message.slice(w.message.indexOf('; ') + 2)), [
        'it stands in the region "Other", beside the tower @d (its "at").',
        'it stands in the region "S2", among the towers it uses (@b, @c, @d).',
        'it stands among the towers it needs (@a, @d).',
        'it stands among the towers it needs (@h).',
        'it has no place: it links no tower of the map and has no "at".',
        'it stands among the towers it needs (@a, @b, @c, …).',
        'it stands in the region "S2", among the towers it needs (@a, @b, @c, …).'
      ]);
    check('hub refs: hub.things must name a placed thing (unknownRef with its path), the intro is not checked without isIntro', byCode(region([{ name: 'A', towers: ['a'], hub: { things: ['nothing'], intro: 'x' } }]), 'unknownRef').map((w) => w.path), ['mapHints.regions[0].hub.things[0]']);
    check('mapHints: hub and look read; unknown hub key and a bad look reported', [
      H.readMapHints({ look: 'Station', regions: [{ name: 'A', towers: ['a'], hub: { things: ['@x', '@x'], intro: '@f' } }] }).look,
      JSON.stringify(H.readMapHints({ regions: [{ name: 'A', towers: ['a'], hub: { things: ['@x', '@x'], intro: '@f' } }] }).regions[0].hub),
      H.mapHintsProblems({ look: 'castle', regions: [{ name: 'A', hub: { things: [], extra: 1 } }] }).map((p) => `${p.kind}:${p.key}`)
    ], ['station', '{"intro":"@f","things":["@x"]}', ['unknownKey:extra', 'badValue:look']]);
  }
}

/* -- 6. Import: the example world, and a broken copy ---------------------------------------------------------------------------- */
{
  const dir = await mkdtemp(join(tmpdir(), 'app-wm-layers-import-'));
  const entry = join(dir, 'entry.ts');
  const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
  await writeFile(entry, `export { checkKnowledge } from '${app}importCheck/knowledge';\nexport { memoryBase } from '${app}cogita/memoryBase';\n`);
  await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
  const M = await import(pathToFileURL(join(dir, 'e.js')).href);
  await rm(dir, { recursive: true, force: true });
  const example = JSON.parse(await readFile('scripts/fixtures/regions-example.json', 'utf8'));
  const ok = await M.checkKnowledge(example);
  check('import check: the documented example world — no error, no warning at all', [ok.errors ?? [], ok.warnings ?? []], [[], []]);

  /* Stored: the hints keep the ids, and the layers of the stored base are what the guide promises. */
  const made = await M.memoryBase(example);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const id = (r, k = 'entity') => lib.byImportRef(r, k)?.id;
  const stored = H.readMapHints(lib.settingsEntry()?.data.mapHints);
  const ep = id('rx/ep/czajnik', 'episode');
  const ws = id('rx/ark/nasycony', 'worksheet');
  check('import: "@name" in stories / labs stored as ids (episode, worksheet, towers)', [stored.stories.has(ep), stored.labs.has(ws), stored.stories.get(ep)?.required?.[0] === id('rx/czastka'), stored.labs.get(ws)?.uses?.[0] === id('rx/roztwor-nasycony')], [true, true, true, true]);

  const hintsOf = (h) => ({ ...example, settings: [{ mapHints: h }] });
  const base = example.settings[0].mapHints;
  /* 2026-12-19 (map round 3) — "hub" (things, intro) and "look": no warning, "@name" in hub.things stored as ids (round trip). */
  {
    const withHub = hintsOf({ ...base, look: 'station', regions: [{ ...base.regions[0], hub: { things: ['@rx/ark/nasycony', '@rx/ep/czajnik'] } }, ...base.regions.slice(1)] });
    const hc = await M.checkKnowledge(withHub);
    /* 2026-12-23 (WB-RUIN-15): the worksheet listed in the hub stands among its towers — the one warning says where. */
    check('import check: a hub with things and look "station" — no error; the one warning: the laboratory listed there stands beside its "at" tower in its region', [hc.errors ?? [], (hc.warnings ?? []).length, (hc.warnings ?? []).filter((w) => /mapHints\.regions\[0\]\.hub\.things\[0\] — a laboratory no longer stands at a hub; it stands in the region "Rozpuszczanie", beside the tower .*roztwor-nasycony.* \(its "at"\)\./.test(w)).length], [[], 1, 1]);
    const mh = await M.memoryBase(withHub);
    if ('error' in mh) throw new Error(mh.error);
    const sh = H.readMapHints(mh.lib.settingsEntry()?.data.mapHints);
    const idh = (r, k) => mh.lib.byImportRef(r, k)?.id;
    check('import: hub things stored as ids, look kept', [sh.look, JSON.stringify(sh.regions[0].hub?.things), sh.regions[0].hub?.things.length], ['station', JSON.stringify([idh('rx/ark/nasycony', 'worksheet'), idh('rx/ep/czajnik', 'episode')]), 2]);
    const badHub = await M.checkKnowledge(hintsOf({ ...base, regions: [{ ...base.regions[0], hub: { things: ['@rx/nie-ma'] } }, ...base.regions.slice(1)] }));
    check('import check: an unknown "@name" in a hub — named with its path', (badHub.warnings ?? []).some((w) => w.includes('mapHints.regions[0].hub.things[0]')), true);
  }
  const broken = hintsOf({
    ...base,
    regions: [base.regions[0], { ...base.regions[1], regions: [base.regions[1].regions[0], { ...base.regions[1].regions[1], towers: [...base.regions[1].regions[1].towers, '@rx/nie-ma'] }] }],
    stories: [{ ...base.stories[0], of: '@rx/ark/nasycony' }],
    labs: [{ ...base.labs[0], open: 'sometimes' }]
  });
  const bad = await M.checkKnowledge(broken);
  const view = (bad.warnings ?? []).filter((w) => /^Map(:| hints)/.test(w));
  check('import check: an unknown "@name" deep in the regions — named with its exact path', view.some((w) => w.includes('"@rx/nie-ma" at mapHints.regions[1].regions[1].towers[4] is not a tower')), true);
  /* Round 4: stories[].of names a route — an episode or a class session (one route kind). */
  check('import check: a story whose "of" names a worksheet — wrong kind, with its path', view.some((w) => w.includes('at mapHints.stories[0].of is not a route (a story or a class session)')), true);
  check('import check: an unreadable open rule — named', view.some((w) => w.includes('the value sometimes of "open" in "mapHints.labs[0]"')), true);
  check('import check: no generic "field missing" warning for mapHints (the map warning says it)', (bad.warnings ?? []).some((w) => /mapHints/.test(w) && !/^Map(:| hints)/.test(w)), false);

  /* A loose region, an episode without towers and a lab without a place — as import warnings. */
  const loose = hintsOf({ regions: [{ name: 'Roztwory osobno', towers: ['@rx/rozpuszczalnosc', '@rx/stezenie'] }, { name: 'Reszta', areas: ['@rx/dzial-materia'] }] });
  const lw = (await M.checkKnowledge({
    ...loose,
    episodes: [...example.episodes, { ref: '@rx/ep/pusty', name: 'Pusty odcinek', kind: 'story', segments: [{ id: 's1', name: 'Nic', text: 'Bez wież.' }] }],
    worksheets: [...example.worksheets, { ref: '@rx/ark/pusty', name: 'Puste laboratorium', phases: [{ id: 'p1', name: 'Nic', tasks: [{ id: 't1', title: 'Nic', text: 'Bez wież.' }] }] }]
  })).warnings ?? [];
  check('import check: a region listed BEFORE the one it builds on is not reported (2026-12-19: no region order)', lw.some((w) => /later region|in a circle/.test(w)), false);
  check('import check: an episode without towers and a lab without a place are named', [lw.some((w) => w.includes('story "Pusty odcinek" links no tower')), lw.some((w) => w.includes('lab "Puste laboratorium" links no tower'))], [true, true]);
  /* 2026-12-18 — the world model's settings (ranks, helpers, figures): read by `readModelSettings`, said with their path; unresolved "@name" by the generic warning. */
  const model = {
    ranks: { thresholds: [25, 60, 90], names: { pl: ['Rekrut', 'Łącznik', 'Żołnierz', 'Dowódca'] }, graceDays: 7, core: ['@rx/ph'] },
    helpers: [{ name: 'Sowa', stories: ['@rx/ep/czajnik'], freedBy: '@rx/ep/czajnik' }], figures: { knights: true, defenders: false }
  };
  const withModel = async (m) => M.checkKnowledge({ ...example, settings: [{ mapHints: base, ...m }] });
  const good = await withModel(model);
  check('import check: the documented world-model settings — no error and no warning', [good.errors ?? [], good.warnings ?? []], [[], []]);
  const wm = (await withModel({ ranks: { thresholds: [60, 25, 90], names: { pl: ['a'], xx: ['a', 'b', 'c', 'd'] }, graceDays: -1, extra: 1, core: ['@rx/nie-ma'] }, helpers: [{ name: 'X', stories: ['@rx/ep/czajnik'], freedBy: '@rx/ep/pusty' }, { stories: [] }], figures: { knights: 'yes' } })).warnings ?? [];
  const has = (...parts) => wm.some((w) => parts.every((x) => w.includes(x)));
  check('import check: every world-model problem is named with its path', [
    has('settings.ranks.thresholds'), has('settings.ranks.names.pl'), has('settings.ranks.names.xx'), has('settings.ranks.graceDays'), has('settings.ranks.extra'),
    has('settings.helpers.0.freedBy'), has('settings.helpers.1.stories'), has('settings.figures.knights'), has('rx/nie-ma')
  ], [true, true, true, true, true, true, true, true, true]);
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
