/**
 * ORBIS READ SLOWLY: the rules of the order (4.2 to 4.4) written down a second time, as simply as possible and without any of the shortcuts
 * of `core/`: every value from all answers, every list by recursion. `play` lives through random worlds with both and says where they differ.
 */
const MIN = 60_000, DAY = 86_400_000, T0 = Date.UTC(2026, 0, 1);
const towerOf = (g) => g.split('#')[0];
export const independent = (q) => new Set(q.direct.map(towerOf)).size === 1;

/** The finished lists of covers, by recursion. `questions`: `{ id, direct, covers: [{ group, share }] }`. */
export function covering(questions) {
  const lists = new Map(), commons = new Map(), on = new Map();
  for (const q of questions) if (independent(q)) for (const g of q.direct) on.set(g, [...(on.get(g) ?? []), q]);
  const reach = (q) => {
    if (lists.has(q.id)) return lists.get(q.id);
    const m = {};
    for (const { group, share } of q.covers) {
      m[group] = Math.max(m[group] ?? 0, share);
      for (const [far, x] of Object.entries(common(group))) if (x * share >= 0.001 - 1e-12) m[far] = Math.max(m[far] ?? 0, share * x);
    }
    for (const d of q.direct) delete m[d];
    lists.set(q.id, m);
    return m;
  };
  const common = (g) => {
    if (commons.has(g)) return commons.get(g);
    const all = (on.get(g) ?? []).map(reach), m = {};
    if (all.length > 0) for (const k of Object.keys(all[0])) if (all.every((x) => x[k] !== undefined)) m[k] = Math.min(...all.map((x) => x[k]));
    commons.set(g, m);
    return m;
  };
  return { reach, common };
}

/** What each tower needs beforehand: of several entrances the smallest set. */
export function beneath(towers) {
  const sets = new Map();
  const of = (id) => {
    if (sets.has(id)) return sets.get(id);
    let best = null;
    for (const e of towers.get(id).entrances) {
      const set = new Set();
      for (const n of e.needs) { set.add(n); for (const y of of(n)) set.add(y); }
      if (best === null || set.size < best.size) best = set;
    }
    sets.set(id, best ?? new Set());
    return sets.get(id);
  };
  return of;
}

export function play(M, random, rounds) {
  const dice = (n) => Math.floor(random() * n), pick = (a) => a[dice(a.length)];
  const compared = { reach: 0, value: 0, dates: 0, level: 0, influence: 0 };
  const bad = [];
  const fail = (...x) => { bad.push(x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')); };
  const levelOf = (n, k) => (k >= n ? 3 : k >= Math.ceil(0.9 * n - 1e-9) ? 2 : k >= Math.ceil(0.7 * n - 1e-9) ? 1 : 0);

  for (let round = 0; round < rounds; round += 1) {
    const towers = Array.from({ length: 4 + dice(9) }, (_, i) => ({ id: `L:${i}`, region: 'L:99', groups: Array.from({ length: 1 + dice(5) }, (__, k) => `L:${i}#${k}`), entrances: [{ id: '1', needs: [] }] }));
    /* One question with very many direct groups: there an unknown mistake costs each less than ten percent. */
    if (round % 5 === 0) towers.push({ id: 'L:50', region: 'L:99', groups: Array.from({ length: 21 }, (_, k) => `L:50#${k}`), entrances: [{ id: '1', needs: [] }] });
    const questions = [];
    towers.forEach((t, i) => {
      if (t.id === 'L:50') { questions.push({ id: 'L:50?1', direct: t.groups, covers: [], mistakes: [{ answer: 'x', loss: { [t.groups[0]]: 0.05, [t.groups[1]]: 1 } }] }); return; }
      t.groups.forEach((g, k) => {
        for (let j = 0, n = 1 + dice(3); j < n; j += 1) {
          const direct = new Set([g]);
          let low = i;
          if (random() < 0.3) direct.add(pick(t.groups));
          if (j > 0 && i > 0 && random() < 0.25) { low = dice(i); direct.add(pick(towers[low].groups)); if (random() < 0.3) direct.add(pick(towers[low].groups)); }
          const covers = new Map();
          for (let c = 0, m = dice(4); c < m && low > 0; c += 1) covers.set(pick(towers[Math.max(0, low - 1 - dice(4))].groups), (1 + dice(10)) / 10);
          const mistakes = random() < 0.4 ? [{ answer: 'x', loss: Object.fromEntries([...direct].filter(() => random() < 0.7).map((d) => [d, dice(11) / 10])) }] : [];
          questions.push({ id: `L:${i}?${k * 10 + j}`, direct: [...direct], covers: [...covers].map(([group, share]) => ({ group, share })), mistakes });
        }
      });
    });
    const slow = covering(questions), fast = M.finishCovers({ questions });
    for (const q of questions) {
      const a = Object.fromEntries(fast.reach.get(q.id).map((c) => [c.group, c.share])), b = slow.reach(q);
      compared.reach += 1;
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > 1e-9) fail('reach', q.id, k, a[k] ?? 0, b[k] ?? 0);
    }

    const byId = new Map(questions.map((q) => [q.id, q]));
    const facts = (id) => { const q = byId.get(id); return q && { direct: q.direct, mistakes: q.mistakes, reach: fast.reach.get(id) }; };
    const book = new M.Towers(facts, (id) => towers.find((t) => t.id === id)?.groups);
    const said = [];
    const levels = new Map(towers.map((t) => [t.id, 0]));
    const table = (q, a) => (a.key === undefined ? undefined : q.mistakes.find((m) => m.answer === a.key));
    const correct = (q, a, g) => { if (a.right >= 0.9) return 1; const m = table(q, a); return m ? 1 - (m.loss[g] ?? 0) : 1 - Math.min(1, 2 / q.direct.length) * (1 - a.right); };
    /* For winning an unknown mistake is never right. */
    const wins = (q, a, g) => a.right >= 0.9 || (table(q, a) !== undefined && correct(q, a, g) >= 0.9 - 1e-9);
    const known = (marks, t) => {
      let st = null;
      for (const m of marks) st = M.step(st, m);
      return st === null ? 0 : (st.q >= 0.9 - 1e-9 ? 1 : st.q) * Math.min(1, Math.sqrt(10 / (1 + (9 * (t - st.at)) / st.interval)));
    };
    const free = (t, without) => said.filter((a) => a.at <= t && !(without && a.place.way === 'path' && a.place.at === without));
    const parts = (g, t, without) => {
      const use = free(t, without);
      const own = known(use.filter((a) => byId.get(a.question).direct.includes(g)).map((a) => ({ at: a.at, correctness: correct(byId.get(a.question), a, g) })), t);
      let covers = 0;
      for (const q of questions) { const share = slow.reach(q)[g]; if (share) covers += share * known(use.filter((a) => a.question === q.id).map((a) => ({ at: a.at, correctness: a.right >= 0.9 ? 1 : a.right })), t); }
      return { own, covers };
    };
    const cut = (v) => (v >= 1 - 1e-9 ? 1 : v);
    const value = (g, t, without) => { const p = parts(g, t, without); return cut(p.own + p.covers); };
    const stands = (g, t, without) => {
      const last = free(t, without).filter((a) => byId.get(a.question).direct.includes(g)).pop();
      const p = parts(g, t, without);
      return cut(p.covers + (last === undefined || wins(byId.get(last.question), last, g) ? p.own : 0)) >= 1;
    };
    const gone = (t, at) => t.groups.every((g) => value(g, at) < 0.1 - 1e-9);
    const falls = (at) => { for (const t of towers) if (levels.get(t.id) >= 1 && gone(t, at)) levels.set(t.id, -1); };

    let fastRound = null, slowRound = null, at = T0;
    for (let i = 0; i < 60; i += 1) {
      at += random() < 0.75 ? 1 + dice(6 * MIN) : 1 + dice(pick([DAY, 30 * DAY]));
      falls(at);
      for (const t of towers) { compared.level += 1; if (book.level(t.id, at) !== levels.get(t.id)) fail('fall', round, i, t.id, book.level(t.id, at), levels.get(t.id)); }
      if (fastRound === null || random() < 0.05) {
        fastRound = new M.Round(towers, book.knowing, at);
        slowRound = { groups: new Map(towers.flatMap((t) => t.groups.map((g) => [g, { ok: stands(g, at, t.id), miss: 0 }]))), mistakes: [] };
      }
      const q = pick(questions);
      if (i % 7 === 0) {
        const before = towers.flatMap((t) => t.groups).map((g) => [g, value(g, at)]);
        said.push({ id: 'h', question: q.id, at, right: 1, place: { way: 'arena' } });
        const gain = before.reduce((n, [g, v]) => n + value(g, at) - v, 0);
        said.pop();
        compared.influence += 1;
        const got = new M.Outlook(book.knowing, at).influence({ id: q.id, direct: q.direct, reach: fast.reach.get(q.id) });
        if (Math.abs(got - gain) > 1e-6) fail('influence', round, i, got, gain, q.id);
      }
      const r = random(), right = r < 0.7 ? 1 : r < 0.9 ? 0 : random();
      const place = random() < 0.15 ? { way: 'path', at: towerOf(q.direct[0]) } : { way: 'arena', at: 'L:99' };
      const a = { id: `a${round}-${String(i).padStart(2, '0')}`, question: q.id, at, right, place, ...(right < 0.9 && random() < 0.6 ? { key: 'x' } : {}) };
      said.push(a);
      book.add(a);
      const arena = place.way === 'arena';
      if (arena) {
        fastRound.answer(facts(q.id), a);
        const missed = [];
        for (const g of q.direct) { const e = slowRound.groups.get(g); e.ok = wins(q, a, g); if (!e.ok) { e.miss += 1; missed.push(g); } }
        if (missed.length > 0) slowRound.mistakes.push(missed);
      }
      falls(at);
      const touched = new Set([...q.direct, ...Object.keys(slow.reach(q))].map(towerOf));
      for (const t of towers) {
        const n = t.groups.length;
        const moment = touched.has(t.id) && !(place.way === 'path' && place.at === t.id) && !gone(t, at) ? levelOf(n, t.groups.filter((g) => stands(g, at, t.id)).length) : 0;
        let won = 0;
        if (arena && q.direct.some((g) => towerOf(g) === t.id)) {
          const e = t.groups.map((g) => slowRound.groups.get(g));
          const ok = e.filter((x) => x.ok).length, first = e.filter((x) => x.ok && x.miss === 0).length;
          const corrections = slowRound.mistakes.filter((m) => m.some((g) => towerOf(g) === t.id && slowRound.groups.get(g).ok)).length;
          won = first === n ? 3 : ok >= Math.ceil(0.9 * n - 1e-9) && corrections <= 1 ? 2 : ok >= Math.ceil(0.7 * n - 1e-9) ? 1 : 0;
          if (fastRound.level(t) !== won) fail('round level', round, i, fastRound.level(t), won);
          book.arena(fastRound, t, at);
        }
        const best = Math.max(moment, won);
        if (best > levels.get(t.id) && best > 0) levels.set(t.id, best);
        if (book.level(t.id, at) !== levels.get(t.id)) fail('level', round, i, t.id, n, book.level(t.id, at), levels.get(t.id), moment, won);
      }
      if (i % 5 === 0) for (const t of towers) for (const g of t.groups) {
        for (const later of [0, 20 * MIN, DAY, 40 * DAY]) { compared.value += 1; const x = book.knowing.value(g, at + later), y = value(g, at + later); if (Math.abs(x - y) > 1e-7) fail('value', round, i, g, x, y); }
        const dates = book.knowing.dates(g), since = book.knowing.since(g);
        for (const [k, l] of [['due', 1], ['warn', 0.3], ['gone', 0.1]]) {
          if (dates[k] === null) { if (since !== null && value(g, since) >= l) fail('no date', k, g); continue; }
          if (dates[k] < at) continue;
          compared.dates += 1;
          if (value(g, dates[k]) < l - 1e-6 || value(g, dates[k] + 2) >= l + 1e-9) fail('date', k, g);
        }
      }
    }
  }
  return { compared, bad };
}
