/**
 * 2026-12-26 — MADE-UP WORLDS OF ANY SIZE, FROM A SEED (documentation/COGITA-WORLDS.md): for the checks of several worlds side by side
 * (height maps, neighbours, pictures, the run over a group, the group's map, cutting and joining). Plain data, nothing imported from
 * the app: the document is what an author's file is (`recreatio.cogita.course`), so every check reads it as an import does.
 *
 * <code>
 *   madeUpWorld(options) → { doc, facts }
 *       doc      the file: `await m.memoryBase(world.doc, { libraryId, areaId })` (cogita/memoryBase) makes a base of it
 *       facts    what is in it, by lasting names: { handle, prefix, towers, needs, regions, questions, about, covers, lessonOnly,
 *                stories, labs, outerNeeds, outerCovers, outerAsks }  (see `facts` at the end of the function)
 *     options (all have defaults)
 *       seed        1          the same seed and options → the same file, to the letter
 *       name        'Made up'  the world's name;  handle 'made-up'  its lasting name;  prefix 'mu'  its names are "@<prefix>/…"
 *       towers      24         how many;  questions  72  in all (every tower has at least one)
 *       slides      1          slides per tower (each tower has a path: slides, then up to four of its questions)
 *       regions     3          lands (`mapHints.regions`); from 40 towers a land on, it has parts of about 12
 *       parts       false      true: `facts.partOf(i)` names the part of tower i, one per land (an import stamps ONE part per file, so a check
 *                              that wants several saves `_part` on the towers itself, `store.save`)
 *       stories     2          episodes with "needs" (towers of the land before) and "introduces"
 *       labs        1          worksheets with a review phase (what they need) and a core phase with a question of their own
 *       covers      0.15       share of the questions that "cover" an easier one of a tower below (never a circle)
 *       across      0.06       share of the towers that also need a tower of another land (always an earlier one)
 *       lesson      0.01       share of the questions with "use": "lesson"
 *       worlds      []         neighbours it knows: [{ id, handle, name }] → settings.worlds
 *       groups      []         → settings.groups [{ id, name, at }]
 *       outer       []         what of them it needs: [{ handle, towers: ['@x/t0'], questions: ['@x/q0'], needs: 0.05, covers: 0.03 }]
 *                              `needs`: share of the towers that need one of `towers`; `covers`: share of the questions that cover one
 *                              of `questions`; the first story and the first laboratory each need one tower of the first neighbour
 *   SMALL, LARGE                 options: 24 towers and 72 questions;  600 towers, 6 000 questions, 8 lands, 20 stories, 10 laboratories
 *   madeUpGroup(n, options)      n worlds that need each other (each later one the ones before it, never a circle), all in one group:
 *                                [{ doc, facts, id }] — `id` is the library id to give to `memoryBase`
 *   madeUpAnswers(cards, { learner, seed, now, nameOf }) → AnswerRecord[]
 *                                five learners over the world's cards (`(await lib.cards('learn')).cards`), in the order of learning:
 *                                0 nothing · 1 a beginner (the first 15 %) · 2 halfway, some of it wrong or due · 3 much, long ago
 *                                (most of it forgotten) · 4 everything, freshly known.  `nameOf(card)`: a lasting name for the card
 *                                (default: its key) — with it the same learner answers the same in every run
 *   random(seed)                 the generator itself: () => 0 … 1
 *   withSeededIds(seed, run)     while `run` works, new ids and times of the app come from the seed (the island depends on ids): two
 *                                runs give the same base; everything is put back afterwards
 * </code>
 */

/** mulberry32: small, fast, the same everywhere. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SMALL = { towers: 24, questions: 72, regions: 3, stories: 2, labs: 1, slides: 1 };
export const LARGE = { towers: 600, questions: 6000, regions: 8, stories: 20, labs: 10, slides: 2 };

const WORDS = ['light', 'river', 'number', 'force', 'garden', 'letter', 'motion', 'stone', 'voice', 'circle', 'winter', 'market', 'bridge', 'salt', 'planet', 'thread'];
const LANDS = ['Foundations', 'Rivers and Roads', 'The Long Valley', 'Numbers at Work', 'Old Cities', 'Quiet Forces', 'Letters and Voices', 'The High Plain', 'Islands of Light', 'Late Harvest', 'Winter Maps', 'Open Questions'];

export function madeUpWorld(options = {}) {
  const o = {
    seed: 1, name: 'Made up', handle: 'made-up', prefix: 'mu', ...SMALL, parts: false, covers: 0.15, across: 0.06, lesson: 0.01, worlds: [], groups: [], outer: [], ...options
  };
  const r = random(o.seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const p = o.prefix;
  const T = (i) => `@${p}/t${i}`;
  const Q = (i) => `@${p}/q${i}`;
  const lands = Math.max(1, Math.min(o.regions, o.towers));
  const landOf = (i) => Math.min(lands - 1, Math.floor((i * lands) / o.towers));
  const entities = [];
  const needs = new Map();
  const towers = [];
  const outerNeeds = [], outerCovers = [], outerAsks = [];
  const stamp = (i) => (o.parts ? { _part: `part-${String(landOf(i) + 1).padStart(2, '0')}` } : {});

  /* -- Towers: a net inside each land (one or two of the last eight), some across lands, never forwards ------------------------- */
  const firstOf = new Map();
  for (let i = 0; i < o.towers; i += 1) {
    const land = landOf(i);
    if (!firstOf.has(land)) firstOf.set(land, i);
    const first = firstOf.get(land);
    const list = new Set();
    if (i > first) {
      list.add(T(Math.max(first, i - 1 - Math.floor(r() * Math.min(8, i - first)))));
      if (i > first + 2 && r() < 0.35) list.add(T(Math.max(first, i - 1 - Math.floor(r() * Math.min(8, i - first)))));
    } else if (land > 0 && r() < 0.7) list.add(T(Math.floor(r() * i)));
    if (first > 0 && r() < o.across) list.add(T(Math.floor(r() * first)));
    needs.set(T(i), [...list]);
    const outside = [];
    for (const w of o.outer) if ((w.towers ?? []).length > 0 && r() < (w.needs ?? 0.05)) outside.push(`@@${w.handle}:${pick(w.towers)}`);
    for (const x of outside) outerNeeds.push([T(i), x]);
    towers.push(T(i));
    entities.push({
      ref: T(i), kinds: [`@${p}/topic`],
      data: { name: `${WORDS[i % WORDS.length]} ${i + 1}`, summary: `What the ${WORDS[i % WORDS.length]} of step ${i + 1} shows.`, needs: [...list, ...outside] }
    });
    for (let s = 0; s < o.slides; s += 1) {
      entities.push({ ref: `@${p}/t${i}/s${s}`, kinds: [`@${p}/slide`], data: { title: `${WORDS[(i + s) % WORDS.length]} ${i + 1}.${s + 1}`, text: `A short text of slide ${s + 1} about topic ${i + 1}: ${Array.from({ length: 24 }, () => pick(WORDS)).join(' ')}.`, about: T(i) } });
    }
  }

  /* -- Questions: every tower at least one, the rest spread; some cover an easier one of a tower below ------------------------------ */
  const questions = [], about = new Map(), covers = new Map(), lessonOnly = [];
  const ofTower = Array.from({ length: o.towers }, () => []);
  const count = Math.max(o.questions, o.towers);
  for (let q = 0; q < count; q += 1) {
    const i = q < o.towers ? q : Math.floor(r() * o.towers);
    ofTower[i].push(q);
    questions.push(Q(q));
    about.set(Q(q), T(i));
  }
  const towerNo = (ref) => Number(ref.slice(ref.lastIndexOf('t') + 1));
  for (let i = 0; i < o.towers; i += 1) {
    for (const q of ofTower[i]) {
      const list = [];
      const below = needs.get(T(i));
      if (below.length > 0 && r() < o.covers) list.push(Q(pick(ofTower[towerNo(pick(below))])));
      if (list.length > 0) covers.set(Q(q), [...list]);
      for (const w of o.outer) if ((w.questions ?? []).length > 0 && r() < (w.covers ?? 0.03)) { const x = `@@${w.handle}:${pick(w.questions)}`; list.push(x); outerCovers.push([Q(q), x]); }
      const lesson = q >= o.towers && r() < o.lesson;
      if (lesson) lessonOnly.push(Q(q));
      entities.push({
        ref: Q(q), kinds: ['question'],
        data: {
          form: 'one', prompt: `What does ${WORDS[q % WORDS.length]} number ${q + 1} say about topic ${i + 1}?`, about: [T(i)],
          options: ['The first', 'The second', 'The third', 'The fourth'], correct: [Math.floor(r() * 4)],
          ...(list.length > 0 ? { covers: list } : {}), ...(lesson ? { use: 'lesson' } : {})
        }
      });
    }
  }

  /* -- A path for every tower, each with its unit ----------------------------------------------------------------------------------------------------- */
  const flows = towers.map((unit, i) => {
    const steps = [...Array.from({ length: o.slides }, (_, s) => ['show', `@${p}/t${i}/s${s}`]), ...ofTower[i].slice(0, 4).map((q) => ['question', Q(q)])];
    const nodes = [...steps.map(([type, of], k) => ({ id: `n${k}`, type, config: { of } })), { id: 'end', type: 'end', config: {} }];
    const edges = [];
    steps.forEach(([type], k) => { const to = k + 1 < steps.length ? `n${k + 1}` : 'end'; for (const out of type === 'question' ? ['right', 'wrong'] : ['next']) edges.push({ id: `e${edges.length}`, from: `n${k}`, out, to, in: 'in' }); });
    entities.push({ ref: `@${p}/u${i}`, kinds: [`@${p}/unit`], data: { name: `The way to ${WORDS[i % WORDS.length]} ${i + 1}`, needs: needs.get(unit) } });
    return { ref: `@${p}/f${i}`, name: `The way to ${WORDS[i % WORDS.length]} ${i + 1}`, look: 'reading', unit: `@${p}/u${i}`, start: 'n0', graph: { nodes, edges } };
  });

  /* -- Lands ------------------------------------------------------------------------------------------------------------------------- */
  const landTowers = Array.from({ length: lands }, () => []);
  towers.forEach((ref, i) => landTowers[landOf(i)].push(ref));
  const regions = landTowers.map((list, k) => {
    const name = `${LANDS[k % LANDS.length]}${k >= LANDS.length ? ` ${k + 1}` : ''}`;
    if (list.length < 40) return { name, question: `What holds ${name} together?`, towers: list };
    const size = Math.ceil(list.length / Math.round(list.length / 12));
    const inner = [];
    for (let a = 0; a < list.length; a += size) inner.push({ name: `${name}, part ${inner.length + 1}`, towers: list.slice(a, a + size) });
    return { name, question: `What holds ${name} together?`, regions: inner };
  });

  /* -- Stories and laboratories ------------------------------------------------------------------------------------------------------ */
  const foreign = o.outer.find((w) => (w.towers ?? []).length > 0);
  const stories = [], labs = [];
  const episodes = Array.from({ length: o.stories }, (_, k) => {
    const at = Math.floor(((k + 0.5) * o.towers) / Math.max(1, o.stories));
    const seen = [at, Math.min(o.towers - 1, at + 1), Math.min(o.towers - 1, at + 2)].map(T);
    const introduces = [...new Set(seen)];
    const needed = [...new Set(introduces.flatMap((x) => needs.get(x)))].filter((x) => !introduces.includes(x)).slice(0, 3);
    if (k === 0 && foreign !== undefined) { const x = `@@${foreign.handle}:${foreign.towers[0]}`; needed.push(x); outerAsks.push(x); }
    stories.push({ ref: `@${p}/ep${k}`, needs: needed, introduces });
    return {
      ref: `@${p}/ep${k}`, name: `Story ${k + 1}: ${pick(WORDS)} and ${pick(WORDS)}`, kind: 'story', needs: needed, introduces,
      segments: introduces.map((x, j) => ({ id: `s${j + 1}`, name: `Scene ${j + 1}`, text: `Somebody tells of ${pick(WORDS)}.`, links: { towers: [x] } }))
    };
  });
  const worksheets = Array.from({ length: o.labs }, (_, k) => {
    const at = Math.floor(((k + 0.7) * o.towers) / Math.max(1, o.labs)) % o.towers;
    const review = [...(needs.get(T(at)).length > 0 ? needs.get(T(at)) : [T(at)])];
    if (k === 0 && foreign !== undefined) { const x = `@@${foreign.handle}:${foreign.towers[foreign.towers.length - 1]}`; review.push(x); outerAsks.push(x); }
    entities.push({ ref: `@${p}/lq${k}`, kinds: ['question'], data: { form: 'one', scope: 'worksheet', owner: `@${p}/lab${k}`, group: `${p}/lab${k}`, prompt: `Which bowl holds more ${pick(WORDS)}?`, about: [T(at)], options: ['The left', 'The right'], correct: [k % 2] } });
    labs.push({ ref: `@${p}/lab${k}`, needs: review, uses: [T(at)] });
    return {
      ref: `@${p}/lab${k}`, name: `Laboratory ${k + 1}: ${pick(WORDS)}`, subject: 'lab', story: 'There is a table with two bowls.',
      phases: [
        { id: 'p1', name: 'Before', purpose: 'review', tasks: [{ id: 't1', title: 'What you know', text: 'Look again.', towers: review }] },
        { id: 'p2', name: 'At the table', purpose: 'core', tasks: [{ id: 't2', title: 'The bowls', text: 'Compare them.', towers: [T(at)], final: `@${p}/lq${k}` }] }
      ]
    };
  });

  const kinds = [
    { ref: `@${p}/topic`, name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'summary', label: 'Summary', type: 'text' }, { key: 'needs', label: 'Needs', type: 'ref', to: [`@${p}/topic`], multi: true, prerequisite: 'up' }] },
    { ref: `@${p}/slide`, name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'markup' }, { key: 'about', label: 'About', type: 'ref', to: [`@${p}/topic`] }] },
    { ref: `@${p}/unit`, name: 'Unit', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', to: [`@${p}/topic`], multi: true, prerequisite: 'up' }] }
  ];
  const doc = {
    format: 'recreatio.cogita.course', version: 1, name: o.name,
    settings: { handle: o.handle, mapHints: { regions }, ...(o.worlds.length === 0 ? {} : { worlds: o.worlds }), ...(o.groups.length === 0 ? {} : { groups: o.groups }) },
    kinds, entities, flows,
    views: [{ ref: `@${p}/map`, name: 'Map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: `@${p}/topic` } }], landscape: { style: 'world' } }],
    ...(episodes.length === 0 ? {} : { episodes }), ...(worksheets.length === 0 ? {} : { worksheets })
  };
  /** Everything by lasting name: `needs` tower → towers; `about` question → tower; `covers` question → questions; `outer…` [who, "@@…"]. */
  const facts = {
    handle: o.handle, prefix: p, towers, needs, regions: landTowers, questions, about, covers, lessonOnly, stories, labs,
    outerNeeds, outerCovers, outerAsks, partOf: (i) => stamp(i)._part ?? ''
  };
  return { doc, facts };
}

/** `n` worlds in one group; every later one needs one or two of the earlier ones. Ids are fixed (`…0001`, `…0002` …). */
export function madeUpGroup(n, options = {}) {
  const seed = options.seed ?? 1;
  const r = random(seed * 7919 + 13);
  const idOf = (k) => `00000000-0000-7000-8000-${String(k + 1).padStart(12, '0')}`;
  const group = { id: '00000000-0000-7000-9000-000000000001', name: 'A made-up group', at: '2026-12-26T00:00:00.000Z' };
  const out = [];
  for (let k = 0; k < n; k += 1) {
    const near = k === 0 ? [] : [...new Set([k - 1, Math.floor(r() * k)])];
    const { doc, facts } = madeUpWorld({
      ...options, seed: seed * 1000 + k, name: `World ${k + 1}`, handle: `w${k + 1}`, prefix: `w${k + 1}`, groups: [group],
      worlds: out.map((w, j) => ({ id: w.id, handle: `w${j + 1}`, name: `World ${j + 1}` })),
      outer: near.map((j) => ({ handle: `w${j + 1}`, towers: out[j].facts.towers, questions: out[j].facts.questions.filter((q) => !out[j].facts.lessonOnly.includes(q)), needs: 0.12, covers: 0.05 }))
    });
    out.push({ id: idOf(k), doc, facts });
  }
  return out;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The answers of one of five made-up learners (0 … 4, see above). */
export function madeUpAnswers(cards, { learner = 2, seed = 1, now = Date.now(), nameOf = (c) => c.key } = {}) {
  const out = [];
  const seen = new Set();
  const list = cards.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));
  const share = [0, 0.15, 0.5, 0.8, 1][learner] ?? 0.5;
  const upTo = Math.round(list.length * share);
  const hash = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0; return h; };
  for (let i = 0; i < upTo; i += 1) {
    const c = list[i];
    const name = nameOf(c);
    const r = random(hash(`${seed}|${learner}|${name}`));
    let n = 0;
    const say = (at, correctness) => out.push({ id: `mu-${learner}-${name}-${(n += 1)}`, key: c.key, question: c.question, direction: c.direction, fingerprint: c.fingerprint, at: Math.round(at), correctness });
    if (learner === 1) { say(now - 3 * DAY - r() * DAY, 1); say(now - r() * DAY, 1); }
    else if (learner === 2) {
      say(now - 9 * DAY - r() * DAY, 1); say(now - 5 * DAY - r() * DAY, 1);
      const x = r();
      if (x < 0.7) say(now - DAY - r() * DAY, 1); else if (x < 0.85) say(now - r() * DAY, 0);
    } else if (learner === 3) { say(now - 400 * DAY - r() * 20 * DAY, 1); if (r() < 0.2) say(now - 200 * DAY, 1); }
    else if (learner === 4) { say(now - 20 * DAY - r() * DAY, 1); say(now - 12 * DAY - r() * DAY, 1); say(now - 2 * HOUR - r() * HOUR, 1); }
  }
  return out;
}

/** New ids and times from the seed while `run` works. */
export async function withSeededIds(seed, run) {
  const r = random(seed);
  const RealDate = globalThis.Date;
  let clock = RealDate.UTC(2026, 11, 26);
  const had = Object.getOwnPropertyDescriptor(globalThis.crypto, 'getRandomValues');
  Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true, value: (a) => { for (let i = 0; i < a.length; i += 1) a[i] = Math.floor(r() * 256); return a; } });
  globalThis.Date = class extends RealDate {
    constructor(...a) { if (a.length === 0) super((clock += 1)); else super(...a); }
    static now() { return (clock += 1); }
  };
  try { return await run(); } finally {
    globalThis.Date = RealDate;
    if (had === undefined) delete globalThis.crypto.getRandomValues; else Object.defineProperty(globalThis.crypto, 'getRandomValues', had);
  }
}
