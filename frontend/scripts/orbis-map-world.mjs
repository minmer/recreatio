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
export function makeWorld(placeNew, { towers = 30, continents = 2, subs = 2, language = 'en' } = {}) {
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
  return { id: 'w', title: 'Physics', language, layers: [], regions, top, towers: map, above, problems: [], elsewhere: new Map() };
}

/** A learner who has been a while in the first continents. */
export function makeSession(world, { writes = true, fresh = false } = {}) {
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
    group: () => null,
    countRepeat: async (at) => { const s = at === null ? world.top.map(sum) : [sum(at)]; return s.reduce((a, x) => a + (x.due + x.warn) * 2, 0); },
    get goals() { return goals; },
    setGoals: (g) => { goals = g; },
    place: () => place,
    keepPlace: (p) => { place = p; },
    subscribe(one) { this.heard.add(one); return () => this.heard.delete(one); },
    close: () => undefined
  };
}
