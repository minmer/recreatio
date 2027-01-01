/**
 * ORBIS FILTERS, SLOW AND SIMPLE: written from the rules (documentation/orbis/ORBIS-FILTERS.md), with sets and recursion, without anything of
 * `core/filters.ts`. World: `{ regions: {id: parent}, towers: {id: { region, groups, ways: [[needs]] }}, questions: [{ id, tower, direct, covers }] }`.
 * Filter: `{ id, curriculum?, subject?, class?, regions, towers, groups, questions, except: {…} }`.
 */
const towerOf = (g) => g.split(/[#?]/)[0];

/** What a filter says of one thing, the narrowest word first. */
function said(world, f, group) {
  if (f.groups.includes(group)) return true;
  if (f.except.groups.includes(group)) return false;
  const t = towerOf(group);
  if (f.towers.includes(t)) return true;
  if (f.except.towers.includes(t)) return false;
  for (let r = world.towers[t].region; r !== null; r = world.regions[r]) { if (f.regions.includes(r)) return true; if (f.except.regions.includes(r)) return false; }
  return false;
}
export function questionOn(world, f, q) {
  if (f.questions.includes(q.id)) return true;
  if (f.except.questions.includes(q.id)) return false;
  const own = q.direct.filter((g) => towerOf(g) === q.tower);
  return own.length > 0 && own.every((g) => said(world, f, g));
}
const independent = (q) => q.direct.every((g) => towerOf(g) === q.tower);
export const thereBy = (world, f) => new Set(world.questions.filter((q) => independent(q) && questionOn(world, f, q)).flatMap((q) => q.direct));

const under = (f, s) => f.curriculum === s.curriculum && f.subject === s.subject && f.class <= s.class;

export function resolve(world, filters, choice) {
  const chosen = [...filters.filter((f) => (f.curriculum === undefined ? choice.extras.includes(f.id) : choice.tracks.some((s) => under(f, s)))), ...choice.own.filter((f) => choice.extras.includes(f.id))];
  const groups = new Map(filters.concat(choice.own).map((f) => [f, thereBy(world, f)]));
  const inTower = (f, t) => [...groups.get(f)].some((g) => towerOf(g) === t);
  const classIn = (c, t) => { const all = filters.filter((f) => f.curriculum === c && inTower(f, t)).map((f) => f.class); return all.length === 0 ? null : Math.min(...all); };
  const ids = Object.keys(world.towers);
  /** How far a chosen tower may reach: `null` as curriculum: without a bound. */
  const reaches = new Map();
  for (const t of ids) {
    const out = [];
    if (choice.single.includes(t)) out.push({ c: null });
    for (const f of chosen) if (inTower(f, t)) { if (f.curriculum === undefined) out.push({ c: null }); else out.push({ c: f.curriculum, k: classIn(f.curriculum, t) }); }
    if (out.length > 0) reaches.set(t, out);
  }
  /** Everything beneath can be there, if nothing beyond this reach is taken. `there`: towers there for good. */
  const can = (t, r, there) => world.towers[t].ways.some((needs) => needs.every((n) => usable(n, r, there)));
  const usable = (n, r, there) => {
    if (there.has(n)) return true;
    if (r.c !== null && !reaches.has(n)) { const its = classIn(r.c, n); if (its !== null && its > r.k) return false; }
    if (can(n, r, there)) return true;
    return (reaches.get(n) ?? []).some((own) => can(n, own, there));
  };
  return {
    chosen, reaches, can, classIn, groups,
    any: reaches.size > 0,
    /** The questions that are on in a tower somebody chose. */
    questionOn: (q) => choice.single.includes(q.tower) || chosen.some((f) => questionOn(world, f, q)),
    /** Its groups by choice alone. */
    byChoice: (t) => (choice.single.includes(t) ? world.towers[t].groups : world.towers[t].groups.filter((g) => chosen.some((f) => groups.get(f).has(g))))
  };
}
