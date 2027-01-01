/**
 * ORBIS — a made-up world and a made-up learner for looking at the map and checking it (`app-orbis-map-check.mjs`,
 * `orbis-map-look.mjs`). Places come from the real placing (`orbis/place/place.ts`, passed in). Nothing of a real world.
 */

const NAMES = {
  top: ['Mechanics', 'Waves and light', 'Electricity', 'Heat', 'Matter', 'The sky'],
  question: ['Why do things move the way they do?', 'What travels when nothing moves?', 'What makes a current flow?', 'Where does warmth go?', 'What is everything made of?', 'What holds the planets on their paths?'],
  sub: ['Motion', 'Forces', 'Energy', 'Fields', 'Balance', 'Oscillations', 'Flow', 'Measure', 'Light', 'Sound', 'Charge', 'Atoms'],
  tower: ['Inertia', 'Speed', 'Acceleration', 'Momentum', 'Work', 'Power', 'Friction', 'The lever', 'Density', 'Pressure', 'Orbit', 'Resonance']
};

/** `towers` spread over `continents` continents, each split into `subs` subregions (and those again, in large worlds). */
export function makeWorld(placeNew, { towers = 30, continents = 2, subs = 2, language = 'en', rich = false } = {}) {
  const regions = new Map();
  const top = [];
  const add = (id, parent, name, question, order) => {
    regions.set(id, { id, layer: 'w', name, parent, order, title: name, question, land: [], regions: [], towers: [] });
    if (parent === null) top.push(id); else regions.get(parent).regions.push(id);
  };
  let n = 0;
  const leaves = [];
  const perLeaf = towers / (continents * subs);
  const thirds = perLeaf > 400 ? Math.ceil(perLeaf / 250) : 1;
  for (let c = 0; c < continents; c += 1) {
    const cid = `w:${(n += 1)}`;
    add(cid, null, NAMES.top[c % 6], NAMES.question[c % 6], c);
    for (let s = 0; s < subs; s += 1) {
      const sid = `w:${(n += 1)}`;
      add(sid, cid, `${NAMES.sub[(c * 5 + s) % 12]}${subs > 12 ? ` ${s + 1}` : ''}`, `How does ${NAMES.sub[(c * 5 + s) % 12].toLowerCase()} work?`, s);
      if (thirds === 1) leaves.push(sid);
      else for (let k = 0; k < thirds; k += 1) {
        const id = `w:${(n += 1)}`;
        add(id, sid, `${NAMES.sub[(c + s + k) % 12]} ${k + 1}`, 'What follows from what?', k);
        leaves.push(id);
      }
    }
  }
  const things = [];
  const inLeaf = leaves.map(() => []);
  for (let i = 0; i < towers; i += 1) {
    const l = Math.floor((i * leaves.length) / towers);
    const id = `w:${100000 + i}`;
    const mine = inLeaf[l];
    const needs = mine.length === 0 ? [] : [...new Set([mine[Math.floor(mine.length / 2)], ...(mine.length > 2 && i % 3 === 0 ? [mine[mine.length - 1]] : [])])];
    mine.push(id);
    things.push({ id, region: leaves[l], needs });
  }
  const places = placeNew({ regions: new Map(), top: [], towers: new Map() }, { regions: [...regions.values()].map((r) => ({ id: r.id, parent: r.parent })), towers: things });
  for (const [id, land] of places.land) regions.get(id).land = land;
  const map = new Map();
  const above = new Map();
  things.forEach((t, i) => {
    const p = places.towers.get(t.id);
    const entrances = [{ id: '1', needs: t.needs }, ...(i % 7 === 3 && t.needs.length > 0 ? [{ id: '2', needs: [inLeaf[leaves.indexOf(t.region)][0]].filter((x) => x !== t.id) }] : [])];
    map.set(t.id, { id: t.id, region: t.region, entrances, groups: [], layer: 'w', name: t.id, title: `${NAMES.tower[i % 12]}${i >= 12 ? ` ${Math.floor(i / 12) + 1}` : ''}`, x: p.x, y: p.y, height: 0, minutes: 5 });
    regions.get(t.region).towers.push(t.id);
    for (const need of t.needs) { const list = above.get(need); if (list === undefined) above.set(need, [t.id]); else list.push(t.id); }
  });
  if (rich) enrich(map);
  return { id: 'w', title: 'Physics', language, layers: [], regions, top, towers: map, above, problems: [], elsewhere: new Map() };
}

/** A learner who has been a while in the first continents. */
export function makeSession(world, { writes = true, fresh = false, groups = false, won = null } = {}) {
  const hash = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const looks = new Map();
  let i = 0;
  for (const t of world.towers.values()) {
    const r = hash(`${t.id}/a`);
    const known = !fresh && t.region !== undefined && hash(t.region) < 0.75;
    const level = !known ? 0 : r < 0.3 ? 0 : r < 0.45 ? 1 : r < 0.62 ? 2 : r < 0.74 ? 3 : r < 0.78 ? -1 : 0;
    const q = hash(`${t.id}/b`);
    looks.set(t.id, { level, care: level > 0 ? (q < 0.18 ? 1 : q < 0.25 ? 2 : 0) : 0 });
    i += 1;
  }
  /* `won`: only these towers are won (id → { level, care }), everything else is untouched. */
  if (won !== null) for (const id of looks.keys()) looks.set(id, won.get(id) ?? { level: 0, care: 0 });
  const sums = new Map();
  const sum = (id) => {
    const had = sums.get(id);
    if (had !== undefined) return had;
    const region = world.regions.get(id);
    const out = { towers: 0, won: 0, due: 0, warn: 0, fallen: 0 };
    for (const t of region.towers) { const l = looks.get(t); out.towers += 1; if (l.level >= 1) out.won += 1; if (l.care === 1) out.due += 1; if (l.care === 2) out.warn += 1; if (l.level === -1) out.fallen += 1; }
    for (const kid of region.regions) { const k = sum(kid); for (const key of Object.keys(out)) out[key] += k[key]; }
    sums.set(id, out);
    return out;
  };
  let goals = [];
  let place = null;
  let spacing = { own: null };
  return {
    /* 'area': what the author suggests, in the highest layer that says something. */
    get spacing() {
      const area = [...(world.layers ?? [])].reverse().find((l) => l.world.spacing !== undefined)?.world.spacing;
      const own = area?.locked === true ? null : spacing.own;
      return { spacing: own ?? area ?? { first: 900000, growth: 3 }, from: own !== null ? 'own' : area !== undefined ? 'area' : 'default', changeable: area?.locked !== true };
    },
    setSpacing(own) { spacing = { own }; this.revision += 1; for (const one of this.heard) one(); },
    heard: new Set(),
    world, writes, trouble: null, waiting: 0, revision: 1,
    /* Places of the houses, kept as long as the page is open. */
    town: { head: null, mine: true, back: false, had: null, parts: [], read(head) { return Promise.resolve(head.parts.map((p) => JSON.parse(p))); }, keep(next) { const now = this.head; if (next === 'back') { this.head = this.had; this.had = now; } else { if (!next.grown) this.had = now; this.head = { ...next.head, at: '', parts: next.parts }; } this.back = this.had !== null; return Promise.resolve(null); } },
    /* As `run/ways.ts` has it where nothing is chosen. */
    needs: (id) => {
      const its = world.towers.get(id)?.entrances ?? [], missing = (e) => e.needs.filter((n) => world.towers.has(n) && looks.get(n).level < 1);
      const way = [...its].sort((a, b) => missing(a).length - missing(b).length || a.needs.length - b.needs.length)[0];
      return { chosen: way?.needs ?? [], others: [...new Set(its.flatMap((e) => e.needs))].filter((n) => !way.needs.includes(n)), missing: way === undefined ? [] : missing(way) };
    },
    free: (id) => { const its = (world.towers.get(id)?.entrances ?? []).filter((e) => e.needs.every((n) => !world.towers.has(n) || looks.get(n).level >= 1)); return its.length === 0 ? null : Math.min(...its.map((e) => e.needs.length)); },
    tower: (id) => ({ level: looks.get(id).level, repeat: null, warn: null, fall: null }),
    look: (id) => looks.get(id),
    region: sum,
    /* `groups`: some question groups are known to a degree, and a tower's page names them. */
    group: groups ? (id) => (hash(`${id}/g`) < 0.55 ? Math.round(hash(`${id}/v`) * 100) / 100 : null) : () => null,
    ...(groups ? { page: async (id) => ({ groups: (world.towers.get(id)?.groups ?? []).map((g) => ({ id: g, title: GROUPS[Math.floor(hash(g) * GROUPS.length)] })) }) } : {}),
    countRepeat: async (at) => { const s = at === null ? world.top.map(sum) : [sum(at)]; return s.reduce((a, x) => a + (x.due + x.warn) * 2, 0); },
    get goals() { return goals; },
    setGoals: (g) => { goals = g; },
    place: () => place,
    keepPlace: (p) => { place = p; },
    subscribe(one) { this.heard.add(one); return () => this.heard.delete(one); },
    close: () => undefined
  };
}

/* -- For looking at the 3D map (`orbis-map3-look.mjs`, `app-orbis-map3-check.mjs`): question groups, heights, and a large world ---- */

const GROUPS = ['What it is', 'Where it shows', 'How to measure it', 'A first sum', 'Why it holds', 'The usual mistake', 'Reading the drawing', 'Two of them together', 'Names and signs', 'When it fails'];

/** A number from 0 to 1 that depends on the text alone. */
const dice = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Three to five question groups per tower, and the height as the world has it: one more than the highest it needs. */
function enrich(towers) {
  const heights = new Map();
  /* Without recursion: chains of needs may be long. */
  for (const first of towers.keys()) {
    const stack = [first];
    while (stack.length > 0) {
      const id = stack[stack.length - 1];
      if (heights.has(id)) { stack.pop(); continue; }
      heights.set(id, 0);
      const needs = towers.get(id).entrances.flatMap((e) => e.needs).filter((n) => towers.has(n));
      const open = needs.filter((n) => !heights.has(n));
      if (open.length > 0) { heights.delete(id); stack.push(...open); continue; }
      heights.set(id, 1 + needs.reduce((a, n) => Math.max(a, heights.get(n)), 0));
      stack.pop();
    }
  }
  for (const t of towers.values()) {
    t.height = heights.get(t.id);
    t.groups = Array.from({ length: 3 + Math.floor(dice(`${t.id}/n`) * 3) }, (_, k) => `${t.id}/q${k + 1}`);
  }
}

const SYLLABLES = ['ar', 'bel', 'cor', 'dun', 'el', 'fen', 'gal', 'hol', 'im', 'jor', 'kel', 'lun', 'mar', 'nor', 'os', 'pen', 'quil', 'ros', 'sel', 'tor', 'ul', 'ven', 'wil', 'yar', 'zem'];
function word(seed, least = 2) {
  let out = '';
  const n = least + Math.floor(dice(`${seed}/l`) * 2);
  for (let i = 0; i < n; i += 1) out += SYLLABLES[Math.floor(dice(`${seed}/${i}`) * SYLLABLES.length)];
  return out[0].toUpperCase() + out.slice(1);
}
const ASK = [(n) => `What holds ${n} together?`, (n) => `Why does ${n} move?`, (n) => `How is ${n} measured?`, (n) => `What follows from ${n}?`, (n) => `Where does ${n} end?`];
const THING = ['law', 'rule', 'figure', 'chain', 'balance', 'sum', 'wheel', 'measure', 'path', 'sign'];

/** `n` things shared out over `weights`, each getting at least one, exactly `n` altogether. */
function share(n, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => 1 + Math.floor(((n - weights.length) * w) / sum));
  let left = n - out.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % out.length, left -= 1) out[i] += 1;
  return out;
}

/**
 * An invented large world: 8 continents, 3,420 regions (continent → country → region → in some places smaller ones), 16,003 towers
 * unevenly spread. Needs lie mostly within the region, some in a neighbouring one. Placing takes a while: keep the result.
 */
export function makeLargeWorld(placeNew) {
  const regions = new Map();
  const top = [];
  let n = 0;
  const add = (parent, order) => {
    const id = `w:${(n += 1)}`;
    const name = word(id);
    regions.set(id, { id, layer: 'w', name, parent, order, title: name, question: ASK[Math.floor(dice(`${id}/ask`) * ASK.length)](name), land: [], regions: [], towers: [] });
    if (parent === null) top.push(id); else regions.get(parent).regions.push(id);
    return id;
  };
  const skew = (id, by = 2.2) => Math.exp(by * dice(`${id}/w`));
  for (let c = 0; c < 8; c += 1) add(null, c);
  const countries = [];
  share(152, top.map((id) => skew(id, 1.4))).forEach((k, c) => { for (let i = 0; i < k; i += 1) countries.push(add(top[c], i)); });
  const middle = [];
  share(2300, countries.map((id) => skew(id, 1.6))).forEach((k, c) => { for (let i = 0; i < k; i += 1) middle.push(add(countries[c], i)); });
  const split = [...middle].sort((a, b) => dice(`${a}/s`) - dice(`${b}/s`)).slice(0, 192);
  for (const id of split) for (let i = 0; i < 5; i += 1) add(id, i);
  /* Leaves in the order of the tree, so that neighbours in the list are neighbours on the land. */
  const leaves = [];
  const walk = (id) => { const r = regions.get(id); if (r.regions.length === 0) leaves.push(id); else r.regions.forEach(walk); };
  top.forEach(walk);
  const counts = share(16003, leaves.map((id) => skew(id, 2.6)));
  const things = [];
  let before = [];
  let i = 0;
  leaves.forEach((leaf, l) => {
    const mine = [];
    for (let k = 0; k < counts[l]; k += 1) {
      const id = `w:${100000 + (i += 1)}`;
      const needs = [];
      if (mine.length > 0 && dice(`${id}/a`) < 0.85) needs.push(mine[Math.max(0, mine.length - 1 - Math.floor(dice(`${id}/b`) * 3))]);
      if (mine.length > 2 && dice(`${id}/c`) < 0.25) needs.push(mine[Math.floor(dice(`${id}/d`) * (mine.length - 1))]);
      if (before.length > 0 && dice(`${id}/e`) < 0.07) needs.push(before[Math.floor(dice(`${id}/f`) * before.length)]);
      mine.push(id);
      things.push({ id, region: leaf, needs: [...new Set(needs)] });
    }
    before = mine;
  });
  const places = placeNew({ regions: new Map(), top: [], towers: new Map() }, { regions: [...regions.values()].map((r) => ({ id: r.id, parent: r.parent })), towers: things });
  for (const [id, land] of places.land) regions.get(id).land = land;
  const towers = new Map();
  const above = new Map();
  for (const t of things) {
    const p = places.towers.get(t.id);
    towers.set(t.id, { id: t.id, region: t.region, entrances: [{ id: '1', needs: t.needs }], groups: [], layer: 'w', name: t.id, title: `The ${THING[Math.floor(dice(`${t.id}/t`) * THING.length)]} of ${word(`${t.id}/x`)}`, x: p.x, y: p.y, height: 0, minutes: 5 });
    regions.get(t.region).towers.push(t.id);
    for (const need of t.needs) { const list = above.get(need); if (list === undefined) above.set(need, [t.id]); else list.push(t.id); }
  }
  enrich(towers);
  return { id: 'w', title: 'Invented lands', language: 'en', layers: [], regions, top, towers, above, problems: [], elsewhere: new Map() };
}

/** A world as JSON and back (its maps as lists of pairs). */
export const packWorld = (world) => JSON.stringify({ ...world, regions: [...world.regions], towers: [...world.towers], above: [...world.above], elsewhere: [...world.elsewhere] });
export const unpackWorld = (said) => ({ ...said, regions: new Map(said.regions), towers: new Map(said.towers), above: new Map(said.above), elsewhere: new Map(said.elsewhere) });
