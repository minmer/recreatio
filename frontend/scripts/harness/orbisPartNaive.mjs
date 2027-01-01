/**
 * ORBIS — A TOWER IN PART, SLOWLY (documentation/orbis/FILTERS-DESIGN.md, section 6): every value from all answers, every win looked at alone.
 * Shares only the curve of one mark (`step`) with the app, as `orbisNaive.mjs` does. `questions`: `{ id, direct, reach: {group: share} }`.
 */
const towerOf = (g) => g.split('#')[0];
const levelOf = (n, k) => (n === 0 ? 0 : k >= n ? 3 : k >= Math.ceil(0.9 * n - 1e-9) ? 2 : k >= Math.ceil(0.7 * n - 1e-9) ? 1 : 0);

export function slowPart(step, questions, { tower, all, there, answers, wins, now }) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const said = answers.filter((a) => byId.has(a.question)).sort((a, b) => a.at - b.at);
  const known = (marks, t) => { let st = null; for (const m of marks) st = step(st, m); return st === null ? 0 : (st.q >= 0.9 - 1e-9 ? 1 : st.q) * Math.min(1, Math.sqrt(10 / (1 + (9 * (t - st.at)) / st.interval))); };
  const right = (q, a) => (a.right >= 0.9 ? 1 : 1 - Math.min(1, 2 / q.direct.length) * (1 - a.right));
  const parts = (g, use, t) => {
    const own = known(use.filter((a) => byId.get(a.question).direct.includes(g)).map((a) => ({ at: a.at, correctness: right(byId.get(a.question), a) })), t);
    let covers = 0;
    for (const q of questions) { const share = q.reach[g]; if (share) covers += share * known(use.filter((a) => a.question === q.id).map((a) => ({ at: a.at, correctness: a.right >= 0.9 ? 1 : a.right })), t); }
    return { own, covers };
  };
  const value = (g, use, t) => { const p = parts(g, use, t); return p.own + p.covers; };
  const gone = (use, t) => all.every((g) => value(g, use, t) < 0.1 - 1e-9);
  const touches = (a) => { const q = byId.get(a.question); return q.direct.some((g) => towerOf(g) === tower) || Object.keys(q.reach).some((g) => towerOf(g) === tower); };
  const lowers = (a) => a.right < 0.9 && touches(a);
  const own = said.filter(touches);
  const at100 = (g, a) => {
    const use = own.filter((x) => x.at <= a.at && !(x.place.way === 'path' && x.place.at === tower)), p = parts(g, use, a.at);
    const last = use.filter((x) => byId.get(x.question).direct.includes(g)).pop();
    return p.covers + (last === undefined || last.right >= 0.9 ? p.own : 0) >= 1 - 1e-9;
  };
  /** Which of these wins stand at `t`, everything told up to then: lived through from the beginning, one thing after the other. */
  const standing = (list, t) => {
    let up = [], held = -Infinity;
    const sink = (use, when) => { if (when > held && gone(use, when)) up = []; };
    const things = [...own.filter((x) => x.at <= t).map((a) => ({ at: a.at, last: 0, a })), ...list.filter((w) => w.at <= t).map((w) => ({ at: w.at, last: 1, w }))].sort((x, y) => x.at - y.at || x.last - y.last || (x.w?.level ?? 0) - (y.w?.level ?? 0));
    for (const { at, a, w } of things) {
      sink(own.filter((x) => x.at < at || (w !== undefined && x.at === at)), at);
      if (w !== undefined) { held = up.length === 0 ? w.holds : Math.max(held, w.holds); up = [...up, w]; continue; }
      if (lowers(a)) { held = -Infinity; sink(own.filter((x) => x.at <= at), at); }
    }
    sink(own.filter((x) => x.at <= t), t);
    return up;
  };
  const covers = (w) => there.length > 0 && there.every((g) => w.of.includes(g));
  const list = [...wins], moments = [];
  for (const a of own) {
    if ((a.place.way === 'path' && a.place.at === tower) || gone(own.filter((x) => x.at <= a.at), a.at)) continue;
    const level = levelOf(there.length, there.filter((g) => at100(g, a)).length);
    if (level === 0 || standing(list.filter((w) => w.at < a.at), a.at).some((w) => covers(w) && w.level >= level)) continue;
    /* Until when it stands without another answer: looked for by halves. */
    const use = own.filter((x) => x.at <= a.at);
    let low = a.at, high = a.at + 400 * 365 * 86_400_000;
    for (let i = 0; i < 80 && high - low > 0.5; i += 1) { const mid = (low + high) / 2; if (gone(use, mid)) high = mid; else low = mid; }
    const win = { tower, at: a.at, level, by: 'moment', holds: high, of: there };
    list.push(win);
    moments.push(win);
  }
  const up = standing(list, now);
  const best = (its, of) => (its.length > 0 ? Math.max(...its.map((w) => w.level)) : of.length > 0 ? -1 : 0);
  return { covers: best(up.filter(covers), list.filter(covers)), any: best(up, list), won: Math.max(0, ...up.map((w) => w.of.filter((g) => there.includes(g)).length)), moments: moments.map((m) => [m.at, m.level]) };
}
