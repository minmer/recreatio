/**
 * 2026-12-24 — THE GUARDIANS OF KNOWLEDGE: A CHALLENGE WITHOUT A SCREEN (`worldmap/model/challenge.ts`, the evidence rules of
 * `evidence.ts` / `towers.ts` / `world.ts`; documentation/world-map/GUARDIANS-ORDER.md §4, §5), on small invented worlds and the
 * synthetic `wmFixtures.ts` worlds only. A "learner" records every answer as the screen does (via = VIA.challenge(run)) and keeps the
 * marks `gaveWayWrites` returns; a "reload" rebuilds the model from those records and values.
 *   1. life from fresh evidence: review and laboratory answers before are not asked again; a wrong one is
 *   2. all right: with `covers` fewer questions than groups (the one that puts out most lights first), without them all of them;
 *      the towers are won after a reload; every question counts (source challenge)
 *   3. always wrong: the guardian grows to GROW_MAX and no further, lights stay bounded, it never ends and never gets stuck;
 *      nothing is won, the clock moved, people know nothing (all wrong)
 *   4. 500 random answers with random taps (with and without covers): never stuck, never more than STAGE_MAX at once, a tapped
 *      guardian asks next, and machine and model agree after a reload (won ⇔ conquered; every other tower has its old life);
 *      6 of 10 right: one guardian after another gives way (one at a time: the deeper tower first); 85 of 100: the stages move on
 *   5. win two towers, half-finish a third, retreat, reload: two won, the third its full life; close lines, what to learn
 *   6. the same with review and laboratory answers in between (they count; the run's half work does not)
 *   7. a single tower, a tower with its foundation; after a wrong answer an easier one (covered, else the foundation), then him again
 *   8. a region of 30 towers and one with three nested levels: stages ≤ STAGE_MAX, sub-region by sub-region in order; a region of 600
 *   9. a tower with 20 questions; a late answer is never wrong (no clock); skip sets a question aside
 *  10. evidence: answers before the learner's cut-over keep sampling and derived evidence (towers won stay won), new ones never;
 *      covered records count, are fresh shorter and never move the clock; trials move the clock and are known, never evidence; the
 *      run's marks count only up to the moment its guardian gave way; `applyGave` = a rebuild
 *  11. 2026-12-25 (owner, ARENA.md) — a repetition round (target `repeat`): only the towers given with something due stand (a conquered
 *      one too), each with exactly its due groups; the tries are those questions; all right: done, every one "came over", nothing to
 *      keep; a wrong answer: a warm light and growth, the easier question only among the lit ones (never a guest, never a new one);
 *      its answers (VIA.repeat) are review answers: after a reload they are fresh evidence
 *
 *   node scripts/app-wm-challenge-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-challenge-'));
const W = 'src/app/cogita/worldmap/';
const entries = { m: `${W}model/index.ts`, fx: `${W}wmFixtures.ts`, graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, rg: `${W}regions/rgBuild.ts`, hints: `${W}regions/rgHints.ts` };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [M, F, G, L, RG, H] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, cond, info = '') => check(info === '' ? name : `${name} (${info})`, cond, true);

const MIN = 60_000, DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 27, 10);

/* -- Worlds ------------------------------------------------------------------------------------------------------------------ */
/** spec: [[id, needs, number of groups]] — groups g/<id>/<i>, one card each (c/<group>). */
function world(spec, { regions, covers, rules } = {}) {
  const towers = [];
  const cardGroup = new Map();
  for (const [id, needs, n] of spec) {
    const groups = Array.from({ length: n }, (_, i) => `g/${id}/${i}`);
    for (const g of groups) cardGroup.set(`c/${g}`, g);
    towers.push({ id, needs, groups });
  }
  return M.buildModelWorld({ towers, cardGroup, ...(regions ? { regions } : {}), ...(covers ? { covers: new Map(Object.entries(covers)) } : {}), ...(rules ? { rules } : {}) });
}
const ans = (g, at, c, via) => ({ key: `c/${g}`, group: g, at, correctness: c, ...(via === undefined ? {} : { via }) });
const rng = (seed) => { let a = seed; return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; };

/** A learner as the screens see him: the recorded answers and the kept values; `model` = a reload. */
function learner(mw, answers = [], values = {}, legacyUntil = 0) {
  return {
    mw, answers: answers.slice(), values: { ...values }, legacyUntil,
    model(now) { return M.buildModel(this.mw, this.answers, now, { gave: M.gaveOf(this.values), legacyUntil: this.legacyUntil }); }
  };
}

/**
 * One run as ChallengeRun plays it: nextAsk → record (via = the run) → answerChallenge → keep gaveWayWrites. `knows(ask, i, cs)` →
 * right; `tap(i, cs)` → a tower to prefer first (or null); stops after `limit` answers or `stop(cs, i)`.
 */
function play(cw, who, target, knows, o = {}) {
  const id = o.id ?? 'run1';
  let now = o.at ?? T0;
  let cs = M.startChallenge(cw, who.model(now), target, now, id);
  const asks = [];
  let stuck = false, maxStage = 0, tapsOk = true;
  for (let i = 0; i < (o.limit ?? 500) && !cs.done; i += 1) {
    if (o.stop?.(cs, i) === true) break;
    const tap = o.tap?.(i, cs) ?? null;
    if (tap !== null) {
      cs = M.preferGuardian(cs, tap);
      const n = M.nextAsk(cw, cs);
      if (cs.prefer === tap && n?.tower !== tap) tapsOk = false;
    }
    const a = M.nextAsk(cw, cs);
    if (a === null) { stuck = true; break; }
    const live = [...cs.guardians.values()].filter((g) => !g.gaveWay && (cs.stages[cs.stage] ?? []).includes(g.tower)).length;
    maxStage = Math.max(maxStage, live);
    now += 5000;
    o.between?.(i, now, who);
    const right = knows(a, i, cs);
    who.answers.push(ans(a.group, now, right ? 1 : 0, M.VIA.challenge(id)));
    const r = M.answerChallenge(cw, cs, a, right, o.ms ?? 4000, now);
    if (r.effect.gaveWay.length > 0) Object.assign(who.values, M.gaveWayWrites(r.state, r.effect.gaveWay, now));
    cs = r.state;
    asks.push({ ...a, right, effect: r.effect });
  }
  return { cs, asks, now, stuck, maxStage, tapsOk };
}

/* == 1. Life ================================================================================================================== */
{
  const mw = world([['A', [], 4]]);
  const cw = M.challengeWorldOf(mw);
  const st = M.buildModel(mw, [ans('g/A/0', T0 - 3 * MIN, 1, 'rev-1'), ans('g/A/1', T0 - 2 * MIN, 1, 'worksheet:lab1'), ans('g/A/2', T0 - MIN, 0, 'rev-1')], T0);
  check('life: review and laboratory answers before are not asked again; a wrong one and a new one are', M.lifeOf(cw, st, 'A'), ['g/A/2', 'g/A/3']);
  const cs = M.startChallenge(cw, st, { kind: 'tower', tower: 'A' }, T0, 'r');
  check('life: the guardian starts with exactly those lights, none warm; he gathers at his tower', [cs.guardians.get('A').lights.map((l) => [l.group, l.warm]), cs.gathering, cs.stages], [[['g/A/2', false], ['g/A/3', false]], { center: 'tower', key: 'A' }, [['A']]]);
  const tries = M.buildModel(mw, [ans('g/A/0', T0 - 3 * MIN, 0, 'run:x'), ans('g/A/0', T0 - 2 * MIN, 0, 'run:x'), ans('g/A/0', T0 - MIN, 1, 'run:x')], T0);
  check('life: fresh but not fitting the strictest attempts rule (3 tries) is still missing', M.lifeOf(cw, tries, 'A').includes('g/A/0'), true);
  const won = M.buildModel(mw, mw.towers.get('A').groups.map((g, i) => ans(g, T0 - 10 * MIN + i, 1, 'rev-1')), T0);
  check('a won tower has no guardian: a challenge on it is done at once', [M.startChallenge(cw, won, { kind: 'tower', tower: 'A' }, T0, 'r').done, M.standingGuardians(cw, won, ['A'])], [true, []]);
  /* 2026-12-25 (owner: dots) — and what the map knows of his tower (`known`: his light green dots): lights + known = his questions. */
  check('standing guardians: one per tower not won, with its lights and what is known (2 of 4: light green on the map)', M.standingGuardians(cw, st, ['A']), [{ tower: 'A', lights: 2, faded: false, known: 2 }]);
}

/* == 2. All right, with and without covers ====================================================================================== */
{
  const spec = [['P', [], 2], ['Q', ['P'], 2], ['R', ['Q'], 2]];
  const regions = [{ key: 'reg', parent: null, towers: ['P', 'Q', 'R'] }];
  const covers = { 'g/R/0': ['g/Q/0'], 'g/Q/0': ['g/P/0'], 'g/Q/1': ['g/P/1'] };
  const plain = world(spec, { regions });
  const rich = world(spec, { regions, covers });
  const cwP = M.challengeWorldOf(plain), cwR = M.challengeWorldOf(rich);
  check('covers: followed through every step (R/0 → Q/0 → P/0), never from tower prerequisites', [rich.covers.get('g/R/0'), plain.covers.size], [['g/Q/0', 'g/P/0'], 0]);
  const a = play(cwR, learner(rich), { kind: 'region', region: 'reg' }, () => true, { id: 'withCovers' });
  const b = play(cwP, learner(plain), { kind: 'region', region: 'reg' }, () => true, { id: 'noCovers' });
  check('all right with covers: fewer questions than groups (3 of 6); without covers all 6', [a.asks.length, b.asks.length], [3, 6]);
  check('all right with covers: first the question that puts out the most lights (R/0: R, Q, P at once)', [a.asks[0].group, a.asks[0].lightsOut, a.asks[0].effect.putOut.map((x) => x.tower).sort()], ['g/R/0', 3, ['P', 'Q', 'R']]);
  check('all right: done, every guardian gave way, in this order', [a.cs.done, a.cs.won.slice().sort(), b.cs.done], [true, ['P', 'Q', 'R'], true]);
  const who = learner(rich);
  const run = play(cwR, who, { kind: 'region', region: 'reg' }, () => true, { id: 'reload' });
  const after = who.model(run.now + MIN);
  check('reload: every tower won by the run is conquered (covered groups included)', ['P', 'Q', 'R'].map((t) => after.towers.get(t).conquered), [true, true, true]);
  check('every question counts: the asked groups carry challenge evidence, the covered ones covered evidence', [after.groups.get('g/R/0').evidence.source, after.groups.get('g/P/0').evidence.covered === true, after.groups.get('g/P/0').evidence.source], ['challenge', true, 'challenge']);
  const keys = Object.keys(who.values).sort();
  check('gaveWayWrites: ~gave.<run>.<tower>, the moment of giving way', [keys, keys.every((k) => who.values[k] >= T0)], [['~gave.reload.P', '~gave.reload.Q', '~gave.reload.R'], true]);
  /* Without the marks (nothing kept) the same answers are trials: nothing conquered. */
  const unkept = M.buildModel(rich, who.answers, run.now + MIN);
  check('without the run\'s marks its answers are trials: no tower conquered, but the clock moved and they are known', [['P', 'Q', 'R'].some((t) => unkept.towers.get(t).conquered), unkept.groups.get('g/R/0').answered, M.knownAt(unkept.groups.get('g/R/0'), run.now + MIN), unkept.groups.get('g/R/0').evidence], [false, true, true, null]);
}

/* == 3. Always wrong ============================================================================================================ */
{
  const mw = world([['A', [], 3], ['B', ['A'], 3]], { regions: [{ key: 'reg', parent: null, towers: ['A', 'B'] }] });
  const cw = M.challengeWorldOf(mw);
  const who = learner(mw);
  let maxGrown = 0, maxLights = 0;
  const r = play(cw, who, { kind: 'region', region: 'reg' }, (a, i, cs) => {
    for (const g of cs.guardians.values()) { maxGrown = Math.max(maxGrown, g.grown); maxLights = Math.max(maxLights, g.lights.length); }
    return false;
  }, { id: 'wrong', limit: 300 });
  const grownNow = [...r.cs.guardians.values()].map((g) => g.grown);
  check('always wrong: 300 questions, never done, never stuck (always a next question)', [r.asks.length, r.cs.done, r.stuck], [300, false, false]);
  check('always wrong: the guardians grow up to GROW_MAX and not further', [Math.max(...grownNow), maxGrown], [M.GROW_MAX, M.GROW_MAX]);
  truth('always wrong: the lights stay bounded (at most twice the groups: the question stays + one warm light each)', maxLights <= 6, String(maxLights));
  truth('always wrong: the extra lights are warm', [...r.cs.guardians.values()].every((g) => g.lights.some((l) => l.warm)));
  const st = who.model(r.now + MIN);
  check('always wrong: nothing won, nothing lost; the clock moved; nobody knows them', [st.towers.get('A').conquered, st.towers.get('B').conquered, st.groups.get('g/A/0').answered, M.knownAt(st.groups.get('g/A/0'), r.now + MIN)], [false, false, true, false]);
  truth('always wrong: every group of both towers was asked (an easier one, then the same guardian again)', ['g/A/0', 'g/A/1', 'g/A/2', 'g/B/0', 'g/B/1', 'g/B/2'].every((g) => r.asks.some((a) => a.group === g)));
}

/* == 4. Random answers with random taps ========================================================================================= */
function generated(places, seed) {
  const input = F.generatedWorld({ places, stories: Math.max(4, Math.round(places / 25)), seed });
  const w = G.readWorld(input);
  const lines = L.linesOf(w, input.flows);
  const map = RG.regionMapOf(RG.rgInputOf(w, () => undefined, H.NO_HINTS));
  const cards = input.cards.map((c) => ({ key: c.key }));
  return { mw: M.buildModelWorld(M.modelInputOf({ world: w, lines, cards, map })), map };
}
function agree(name, cw, who, before, r) {
  const after = who.model(r.now + MIN);
  const won = new Set(r.cs.won);
  const bad = [];
  for (const t of r.cs.stages.flat()) {
    if (won.has(t)) { if (!after.towers.get(t).conquered) bad.push(`won but not conquered: ${t}`); continue; }
    const was = M.lifeOf(cw, before, t), now = M.lifeOf(cw, after, t);
    if (JSON.stringify(was) !== JSON.stringify(now)) bad.push(`${t}: life ${was.length} → ${now.length}`);
  }
  check(`${name}: machine and model agree after a reload (won ⇔ conquered, every other tower its old life)`, bad.slice(0, 4), []);
}
{
  const g = generated(86, 5);
  const cw = M.challengeWorldOf(g.mw);
  const who = learner(g.mw);
  const before = who.model(T0);
  const rnd = rng(11);
  const r = play(cw, who, { kind: 'region', region: M.ROOT }, () => rnd() < 0.6, {
    id: 'random', limit: 500,
    tap: (i, cs) => { if (rnd() >= 0.12) return null; const live = (cs.stages[cs.stage] ?? []).filter((t) => { const x = cs.guardians.get(t); return x !== undefined && !x.gaveWay; }); return live.length === 0 ? null : live[Math.floor(rnd() * live.length)]; }
  });
  check('random 500: never stuck; a tapped guardian always asks next', [r.stuck, r.tapsOk], [false, true]);
  truth('random 500: never more than STAGE_MAX guardians at once', r.maxStage <= M.STAGE_MAX && r.maxStage > 0, String(r.maxStage));
  truth('random 500 (6 of 10 right): one guardian after another gives way (each wrong answer costs one more right one)', r.cs.won.length >= 3, `${r.cs.won.length} won, stage ${r.cs.stage + 1} of ${r.cs.stages.length}`);
  agree('random 500', cw, who, before, r);
  const who2 = learner(g.mw);
  const before2 = who2.model(T0);
  const r2 = play(cw, who2, { kind: 'region', region: M.ROOT }, () => rnd() < 0.85, { id: 'random2', limit: 500 });
  truth('random 500 (85 of 100 right): guardians gave way and the stages moved on', r2.cs.won.length >= 8 && r2.cs.stage > 0 && !r2.stuck, `${r2.cs.won.length} won, stage ${r2.cs.stage + 1} of ${r2.cs.stages.length}`);
  agree('random 500 (85 of 100 right)', cw, who2, before2, r2);
}
{
  /* With covers along the prerequisites (data, not guessed) and shared moments: 24 towers in two regions. */
  const spec = [];
  for (let i = 0; i < 24; i += 1) spec.push([`t${i}`, i === 0 || i === 12 ? [] : [`t${i - 1}`], 3]);
  const covers = {};
  const r0 = rng(5);
  for (let i = 1; i < 24; i += 1) if (r0() < 0.7) covers[`g/t${i}/${Math.floor(r0() * 3)}`] = [`g/t${i - 1}/${Math.floor(r0() * 3)}`];
  const regions = [{ key: 'a', parent: null, towers: spec.slice(0, 12).map((s) => s[0]) }, { key: 'b', parent: null, towers: spec.slice(12).map((s) => s[0]) }];
  const mw = world(spec, { regions, covers });
  const cw = M.challengeWorldOf(mw);
  for (const seed of [3, 4, 9]) {
    const who = learner(mw, [ans('g/t3/0', T0 - DAY / 2, 1, 'rev'), ans('g/t15/1', T0 - DAY / 2, 1, 'worksheet:w')]);
    const before = who.model(T0);
    const rnd = rng(seed);
    const r = play(cw, who, { kind: 'region', region: M.ROOT }, () => rnd() < 0.55, { id: `cov${seed}`, limit: 500, tap: (i, cs) => (rnd() < 0.1 ? (cs.stages[cs.stage] ?? [])[Math.floor(rnd() * 12)] ?? null : null) });
    check(`random with covers (seed ${seed}): never stuck, taps obeyed`, [r.stuck, r.tapsOk], [false, true]);
    agree(`random with covers (seed ${seed})`, cw, who, before, r);
  }
}

/* == 5./6. Win two, half-finish a third, retreat, reload ========================================================================== */
{
  const mw = world([['A', [], 2], ['B', [], 2], ['C', [], 3], ['D', [], 2]], { regions: [{ key: 'reg', parent: null, towers: ['A', 'B', 'C'] }, { key: 'other', parent: null, towers: ['D'] }] });
  const cw = M.challengeWorldOf(mw);
  for (const between of [false, true]) {
    const tag = between ? 'with review and laboratory answers in between' : 'alone';
    const who = learner(mw);
    const order = ['A', 'B', 'C'];
    const r = play(cw, who, { kind: 'region', region: 'reg' }, () => true, {
      id: between ? 'mixed' : 'plain',
      tap: (i, cs) => order.find((t) => !(cs.guardians.get(t)?.gaveWay ?? true)) ?? null,
      stop: (cs) => cs.won.includes('A') && cs.won.includes('B') && (cs.outs.get('C') ?? 0) >= 1,
      between: between ? (i, now, w) => { if (i === 1) w.answers.push(ans('g/D/0', now - 1000, 1, 'rev-9')); if (i === 3) w.answers.push(ans('g/C/2', now - 1000, 1, 'worksheet:lab2')); } : undefined
    });
    const ret = M.retreat(cw, r.cs);
    check(`retreat (${tag}): won A and B; C was close (2 missing), learn C`, [ret.won, ret.close, ret.learn, ret.groups], [['A', 'B'], [{ tower: 'C', missing: 2 }], ['C'], ['g/C/1', 'g/C/2']]);
    const st = who.model(r.now + MIN);
    check(`reload (${tag}): A and B won, C not`, ['A', 'B', 'C'].map((t) => st.towers.get(t).conquered), [true, true, false]);
    check(`reload (${tag}): C has its full life (the run's half work does not count) — minus what the laboratory proved meanwhile`, M.lifeOf(cw, st, 'C'), between ? ['g/C/0', 'g/C/1'] : ['g/C/0', 'g/C/1', 'g/C/2']);
    check(`reload (${tag}): the run's answer on C is known to people and moved the clock`, [M.knownAt(st.groups.get('g/C/0'), r.now + MIN), st.groups.get('g/C/0').answered], [true, true]);
    if (between) check('the review answer in between counts as usual (another region)', st.groups.get('g/D/0').evidence?.source, 'review');
    const again = M.startChallenge(cw, st, { kind: 'region', region: 'reg' }, r.now + MIN, 'again');
    check(`challenge again (${tag}): only C stands, with its full life`, [again.stages, again.guardians.get('C').lights.length], [[['C']], between ? 2 : 3]);
  }
}

/* == 7. One tower, a tower with its foundation, easier questions ================================================================ */
{
  const mw = world([['X0', [], 2], ['X1', ['X0'], 2], ['X2', ['X1'], 2], ['Y', [], 1]], { covers: { 'g/X2/0': ['g/X2/1'] } });
  const cw = M.challengeWorldOf(mw);
  const st = M.buildModel(mw, [ans('g/X0/0', T0 - MIN, 1, 'rev'), ans('g/X0/1', T0 - MIN, 1, 'rev')], T0);
  const one = M.startChallenge(cw, st, { kind: 'tower', tower: 'X2' }, T0, 'one');
  const fnd = M.startChallenge(cw, st, { kind: 'foundation', tower: 'X2' }, T0, 'fnd');
  check('a single tower: only this guardian, at his tower', [one.stages, one.gathering], [[['X2']], { center: 'tower', key: 'X2' }]);
  check('with its foundation: he and the unconquered towers he stands on (X0 is won), round his tower', [fnd.stages, fnd.gathering], [[['X2', 'X1']], { center: 'tower', key: 'X2' }]);
  /* Wrong on X2/0 (it covers X2/1): the easier one is the covered X2/1, then X2 again. */
  let s = fnd;
  const first = M.nextAsk(cw, s);
  check('first the question that puts out most (X2/0 covers X2/1)', [first.tower, first.group, first.lightsOut], ['X2', 'g/X2/0', 2]);
  let r = M.answerChallenge(cw, s, first, false, 3000, T0 + 1000);
  s = r.state;
  check('wrong: the question stays, one more warm light, he grows a little', [s.guardians.get('X2').lights.map((l) => [l.group, l.warm]), s.guardians.get('X2').grown, r.effect.grew], [[['g/X2/0', false], ['g/X2/1', false], ['g/X2/0', true]], 1, 'X2']);
  const easy = M.nextAsk(cw, s);
  check('then an easier one: one this question covers', [easy.tower, easy.group], ['X2', 'g/X2/1']);
  r = M.answerChallenge(cw, s, easy, false, 3000, T0 + 2000);
  s = r.state;
  const down = M.nextAsk(cw, s);
  check('wrong again: no covered one left → one from the foundation (X1, a guardian of the run)', down.tower, 'X1');
  r = M.answerChallenge(cw, s, down, true, 3000, T0 + 3000);
  s = r.state;
  check('then the same guardian asks again', M.nextAsk(cw, s).tower, 'X2');
  /* A single tower: the foundation question comes from a tower outside the run (a guest), then him again. */
  let o = M.answerChallenge(cw, one, M.nextAsk(cw, one), false, 3000, T0 + 1000).state;
  o = M.answerChallenge(cw, o, M.nextAsk(cw, o), false, 3000, T0 + 2000).state;
  const guest = M.nextAsk(cw, o);
  check('a single tower: the easier question may come from a foundation tower outside the run (X1, a guest)', [guest.tower, o.guardians.has('X1')], ['X1', false]);
  const g2 = M.answerChallenge(cw, o, guest, false, 3000, T0 + 3000);
  check('a guest\'s wrong answer makes nobody grow and costs nothing', [g2.effect.grew, g2.state.guardians.get('X2').grown], [null, 2]);
  const back = M.nextAsk(cw, g2.state);
  truth('… and the run goes back to its guardian', back.tower === 'X2' || back.tower === 'X1', back.tower);
  /* Prefer */
  const reg = world([['a', [], 2], ['b', [], 2], ['c', [], 2]], { regions: [{ key: 'r', parent: null, towers: ['a', 'b', 'c'] }] });
  const rcw = M.challengeWorldOf(reg);
  let p = M.startChallenge(rcw, M.buildModel(reg, [], T0), { kind: 'region', region: 'r' }, T0, 'pref');
  const natural = M.nextAsk(rcw, p).tower;
  const tapped = ['a', 'b', 'c'].find((t) => t !== natural);
  p = M.preferGuardian(p, tapped);
  const pa = M.nextAsk(rcw, p);
  check('a tapped guardian asks next', pa.tower, tapped);
  p = M.answerChallenge(rcw, p, pa, true, 2000, T0 + 1000).state;
  check('… once: then the usual order again', [p.prefer, M.preferGuardian(p, 'nobody') === p], [null, true]);
}

/* == 8. Stages: 30 towers, three nested levels, 600 towers ====================================================================== */
{
  const spec = Array.from({ length: 30 }, (_, i) => [`s${i}`, i === 0 ? [] : [`s${Math.floor(i / 2)}`], 2]);
  const mw = world(spec, { regions: [{ key: 'big', parent: null, towers: spec.map((x) => x[0]) }] });
  const cw = M.challengeWorldOf(mw);
  const cs = M.startChallenge(cw, M.buildModel(mw, [], T0), { kind: 'region', region: 'big' }, T0, 'big');
  check('a region of 30 towers: three stages of 10 (never a crowd), all gathering at its centre', [cs.stages.map((x) => x.length), cs.centers.every((c) => c.key === 'big')], [[10, 10, 10], true]);
  /* Three nested levels: n → n/a, n/b; n/a → n/a/1, n/a/2; n/a/1 → n/a/1/x, n/a/1/y. */
  const ids = Array.from({ length: 20 }, (_, i) => `n${i}`);
  const nested = world(ids.map((id) => [id, [], 1]), {
    regions: [
      { key: 'n', parent: null, towers: ids }, { key: 'n/a', parent: 'n', towers: ids.slice(0, 14) }, { key: 'n/b', parent: 'n', towers: ids.slice(14) },
      { key: 'n/a/1', parent: 'n/a', towers: ids.slice(0, 10) }, { key: 'n/a/2', parent: 'n/a', towers: ids.slice(10, 14) },
      { key: 'n/a/1/x', parent: 'n/a/1', towers: ids.slice(0, 5) }, { key: 'n/a/1/y', parent: 'n/a/1', towers: ids.slice(5, 10) }
    ]
  });
  const ncw = M.challengeWorldOf(nested);
  const ns = M.startChallenge(ncw, M.buildModel(nested, [], T0), { kind: 'region', region: 'n' }, T0, 'nest');
  check('three nested levels: sub-region by sub-region in their order, each round its own centre', [ns.centers.map((c) => c.key), ns.stages.map((x) => x.length)], [['n/a/1/x', 'n/a/1/y', 'n/a/2', 'n/b'], [5, 5, 4, 6]]);
  const all = play(ncw, learner(nested), { kind: 'region', region: 'n' }, () => true, { id: 'nestall' });
  check('three nested levels, all right: done after every stage; stageDone moves on', [all.cs.done, all.cs.won.length, all.asks.filter((a) => a.effect.stageDone).length], [true, 20, 4]);
  const g = generated(600, 7);
  const gcw = M.challengeWorldOf(g.mw);
  const gs = M.startChallenge(gcw, M.buildModel(g.mw, [], T0), { kind: 'region', region: M.ROOT }, T0, 'g600');
  const flat = gs.stages.flat();
  check('600 towers: every tower in exactly one stage, none larger than STAGE_MAX', [flat.length, new Set(flat).size, Math.max(...gs.stages.map((x) => x.length)) <= M.STAGE_MAX], [600, 600, true]);
  const sub = g.mw.regions.get(M.ROOT).children[0];
  const ss = M.startChallenge(gcw, M.buildModel(g.mw, [], T0), { kind: 'region', region: sub }, T0, 'sub');
  truth('a sub-region of 600: its own towers only, each stage at one of its leaf regions', ss.stages.flat().every((t) => g.mw.regions.get(sub).towers.includes(t)) && ss.centers.every((c) => g.mw.regions.get(c.key) !== undefined), `${ss.stages.length} stages`);
}

/* == 9. Twenty questions; no clock; skip ========================================================================================== */
{
  const mw = world([['T', [], 20]]);
  const cw = M.challengeWorldOf(mw);
  const who = learner(mw);
  const life0 = M.lifeOf(cw, who.model(T0 - MIN), 'T').length;
  const r = play(cw, who, { kind: 'tower', tower: 'T' }, () => true, { id: 'twenty' });
  check('a tower with 20 questions: 20 lights, 20 right answers, he gives way, the tower is won', [life0, r.asks.length, r.cs.done, who.model(r.now + MIN).towers.get('T').conquered], [20, 20, true, true]);
  const s0 = M.startChallenge(cw, M.buildModel(mw, [], T0), { kind: 'tower', tower: 'T' }, T0, 'late');
  const ask = M.nextAsk(cw, s0);
  const fast = M.answerChallenge(cw, s0, ask, true, 2000, T0 + 2000);
  const late = M.answerChallenge(cw, s0, ask, true, 30 * MIN, T0 + 30 * MIN);
  check('a late answer is never wrong (no clock): the same effect as a quick one; only the own time adds up', [late.effect.putOut, late.state.guardians.get('T').lights.length, late.state.ms, fast.state.ms], [fast.effect.putOut, 19, 30 * MIN, 2000]);
  const sk = M.skipAsk(cw, s0, ask);
  const nxt = M.nextAsk(cw, sk);
  check('skip: the question is set aside (another one next), nothing else changes', [nxt.group !== ask.group, sk.asked, sk.guardians.get('T').lights.length], [true, 0, 20]);
  let all = sk;
  for (const g of mw.towers.get('T').groups) if (g !== ask.group) all = M.skipAsk(cw, all, { tower: 'T', group: g });
  check('skip everything: the set-aside questions come again (never stuck)', M.nextAsk(cw, all) !== null, true);
}

/* == 10. The evidence rules ===================================================================================================== */
{
  /* Derived evidence: before the cut-over as before (a tower won stays won), after it never. */
  const mw = world([['P', [], 10], ['T', ['P'], 10]]);
  const allT = (at) => mw.towers.get('T').groups.map((g, i) => ans(g, at + i, 1, 'rev'));
  const old = M.buildModel(mw, allT(T0), T0 + MIN, { legacyUntil: T0 + DAY });
  const now = M.buildModel(mw, allT(T0), T0 + MIN, { legacyUntil: T0 - DAY });
  check('derived: answers before the cut-over still conquer the tower below (it stays won); new answers never', [old.towers.get('P').conquered, Math.round(old.towers.get('P').derived * 100) / 100, now.towers.get('P').share, now.towers.get('P').derived], [true, 0.9, 0, 0]);
  const faded = M.advance(mw, old, T0 + 2 * DAY);
  const review = M.applyAnswers(mw, faded, allT(T0 + 2 * DAY));
  const fresh = M.applyAnswers(mw, M.advance(mw, now, T0 + 2 * DAY), allT(T0 + 2 * DAY));
  check('derived: after it faded, a new review of the old answers wins the tower below back (its legacy pieces are fresh again); without them never', [faded.towers.get('P').conquered, faded.towers.get('P').faded, review.towers.get('P').conquered, fresh.towers.get('P').conquered], [false, true, true, false]);
  const wrong = M.applyAnswers(mw, old, [ans('g/T/0', T0 + 2 * MIN, 0, 'rev')]);
  check('derived: a new wrong answer above ends that legacy piece (9/10 → 0,81: level 1)', [wrong.towers.get('P').level, wrong.towers.get('P').conquered], [1, false]);
  const pk = (s) => JSON.stringify([...s.towers.values()].map((t) => [t.id, t.level, t.validUntil, t.faded]));
  check('derived: incremental = rebuild', pk(wrong), pk(M.buildModel(mw, [...allT(T0), ans('g/T/0', T0 + 2 * MIN, 0, 'rev')], wrong.now, { legacyUntil: T0 + DAY })));
  /* Sampling: two right attack answers held a tower — only before the cut-over; placement answers after it never sample. */
  const a4 = world([['A', [], 4]]);
  const att = [ans('g/A/0', T0, 1, 'attack:r:1'), ans('g/A/1', T0 + 1000, 1, 'attack:r:1')];
  const before = M.buildModel(a4, att, T0 + MIN, { legacyUntil: T0 + DAY });
  const afterCut = M.buildModel(a4, att, T0 + MIN, { legacyUntil: T0 - 1 });
  const placed = M.buildModel(a4, [ans('g/A/0', T0, 1, 'placement'), ans('g/A/1', T0 + 1000, 1, 'placement')], T0 + MIN);
  check('sampling: an old attack (two right answers) still holds its tower; the same answers after the cut-over are only 2 of 4', [before.towers.get('A').conquered, Math.round(before.towers.get('A').share * 100) / 100, afterCut.towers.get('A').share, afterCut.towers.get('A').level], [true, 0.95, 0.5, 0]);
  check('sampling: new placement answers never sample (they count for their own groups)', [placed.towers.get('A').share, placed.groups.get('g/A/0').sample], [0.5, null]);
  /* Covered records. */
  const cv = world([['A', [], 2]], { covers: { 'g/A/0': ['g/A/1'] } });
  const c1 = M.buildModel(cv, [ans('g/A/0', T0, 1, 'rev')], T0 + MIN);
  const ga1 = c1.groups.get('g/A/1'), ga0 = c1.groups.get('g/A/0');
  check('covers: a right answer proves the covered group too (the tower is won), but it never moves its clock', [c1.towers.get('A').conquered, ga1.evidence.covered, ga1.due, ga1.answered], [true, true, null, false]);
  check('covers: the covered group comes up for review earlier (half the floor) than the one answered', [ga0.freshUntil - T0, ga1.freshUntil - T0], [DAY, DAY / 2]);
  const both = M.buildModel(cv, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/1', T0, 1, 'rev')], T0 + MIN);
  check('covers: a real answer at the same moment wins over the covered record', [both.groups.get('g/A/1').evidence.covered ?? false, both.groups.get('g/A/1').freshUntil - T0], [false, DAY]);
  const wr = M.buildModel(cv, [ans('g/A/0', T0, 0, 'rev')], T0 + MIN);
  check('covers: a wrong answer to the covering question says nothing about the covered one', wr.groups.get('g/A/1')?.answered ?? false, false);
  const loop = world([['L', [], 2]], { covers: { 'g/L/0': ['g/L/1'], 'g/L/1': ['g/L/0'] } });
  check('covers: a loop never runs away; two questions covering each other (the same fact) are one light', [loop.covers.get('g/L/0'), M.lifeOf(M.challengeWorldOf(loop), M.buildModel(loop, [], T0), 'L')], [['g/L/1'], ['g/L/0']]);
  check('coversOf: direct + the model\'s own, transitive, only known groups', M.coversOf(cv, new Map([['g/A/1', ['g/A/0', 'nope']]])).get('g/A/1'), ['g/A/0']);
  /* The run's marks: only up to the moment its guardian gave way. */
  const one = world([['A', [], 1], ['B', [], 1]]);
  const recs = [ans('g/A/0', T0, 1, M.VIA.challenge('m.1')), ans('g/A/0', T0 + 5 * MIN, 0, M.VIA.challenge('m.1'))];
  const mk = (at) => M.gaveOf(M.gaveWayWrites({ id: 'm.1', lastAt: 0 }, ['A'], at));
  const s1 = M.buildModel(one, recs, T0 + 10 * MIN, { gave: mk(T0 + 1000) });
  check('marks: the run counts for its won tower up to the moment of giving way — a later wrong answer of the run is a trial', [s1.towers.get('A').conquered, s1.groups.get('g/A/0').evidence?.source], [true, 'challenge']);
  check('marks: run ids with "." or ":" are kept apart from the tower id', [Object.keys(M.gaveWayWrites({ id: 'm.1', lastAt: 0 }, ['A'], T0)), [...mk(T0).keys()], M.VIA.challenge('m.1')], [['~gave.m-1.A'], ['m-1'], 'challenge:m-1']);
  const early = M.buildModel(one, recs, T0 + 10 * MIN, { gave: mk(T0 - 1) });
  check('marks: a mark before the answer does not count it', early.towers.get('A').conquered, false);
  /* applyGave = a rebuild, touching only the run's groups. */
  const st0 = M.buildModel(one, [...recs, ans('g/B/0', T0, 1, M.VIA.challenge('other'))], T0 + 10 * MIN);
  const st1 = M.applyGave(one, st0, mk(T0 + 1000));
  const full = M.buildModel(one, [...recs, ans('g/B/0', T0, 1, M.VIA.challenge('other'))], T0 + 10 * MIN, { gave: mk(T0 + 1000) });
  check('applyGave: equals a rebuild with the marks, and touches only that run\'s towers', [pk(st1), st1.touched.towers], [pk(full), ['A']]);
  check('gaveOf: ignores other values and bad keys', [...M.gaveOf({ '~gave.r.t.x': 5, '~gave.bad': 3, '~gave.r2.': 1, '~rank.x': 2, '~gave.r3.t': 0 }).entries()].map(([r, m]) => [r, [...m]]), [['r', [['t.x', 5]]]]);
}

/* == 11. A repetition round ===================================================================================================== */
{
  const mw = world([['A', [], 3], ['B', ['A'], 2], ['C', [], 2], ['D', ['B'], 2]], { regions: [{ key: 'reg', parent: null, towers: ['A', 'B', 'C', 'D'] }] });
  const cw = M.challengeWorldOf(mw);
  /* A conquered (all three right two hours ago, still fresh), B half, C and D untouched */
  const old = [...mw.towers.get('A').groups.map((g, i) => ans(g, T0 - 120 * MIN + i, 1, 'rev')), ans('g/B/0', T0 - 120 * MIN, 1, 'rev')];
  const who = learner(mw, old);
  const st = who.model(T0);
  const due = new Map([['B', ['g/B/0']], ['A', ['g/A/0', 'g/A/2']], ['C', []], ['X', ['g/X/0']], ['D', ['g/A/1']]]);
  const target = { kind: 'repeat', at: 'region', key: 'reg', due };
  const cs = M.startChallenge(cw, st, target, T0, 'rep1');
  check('repeat: only towers with something due of their own stand, in the world\'s order (A conquered too; C nothing, X unknown, D only a foreign group)',
    [cs.stages, st.towers.get('A').conquered, cs.gathering], [[['A', 'B']], true, { center: 'region', key: 'reg' }]);
  check('repeat: each guardian\'s lights are exactly his due groups (not his missing ones), none warm',
    [cs.guardians.get('A').lights.map((l) => [l.group, l.warm]), cs.guardians.get('B').lights.map((l) => l.group), M.lifeOf(cw, st, 'B')], [[['g/A/0', false], ['g/A/2', false]], ['g/B/0'], ['g/B/1']]);
  check('repeat: the tries are the questions to repeat (repeatCount)', [cs.tries, M.repeatCount(cw, due)], [3, 3]);
  /* all right */
  const rWho = learner(mw, old);
  let rc = cs, now = T0, n = 0;
  const asked = [];
  for (; n < 20 && !rc.done; n += 1) {
    const a = M.nextAsk(cw, rc);
    if (a === null) break;
    now += 5000;
    asked.push(a.group);
    rWho.answers.push(ans(a.group, now, 1, M.VIA.repeat('rep1')));
    rc = M.answerChallenge(cw, rc, a, true, 3000, now).state;
  }
  check('repeat: all right — every due question asked once, done, both came over (nothing to keep)', [asked.slice().sort(), rc.done, rc.won.slice().sort()], [['g/A/0', 'g/A/2', 'g/B/0'], true, ['A', 'B']]);
  const ctx = { pathTargets: new Map() };
  check('repeat: VIA.repeat is a review answer (source review), not a challenge trial', [M.VIA.repeat('rep.1'), M.sourceOf({ key: 'c/g/A/0', via: M.VIA.repeat('rep.1') }, ['A'], ctx)], ['repeat:rep-1', 'review']);
  const after = rWho.model(now + MIN);
  check('repeat: after a reload the repeated questions are fresh evidence (review), the clock moved', [M.lifeOf(cw, after, 'B'), after.groups.get('g/B/0').evidence?.source, after.groups.get('g/A/0').due > st.groups.get('g/A/0').due], [['g/B/1'], 'review', true]);
  /* a wrong answer at B: warm light, growth; the easier one only among the lit (A's due ones), never a guest of the foundation */
  const a0 = M.preferGuardian(cs, 'B');
  const ask0 = M.nextAsk(cw, a0);
  const w = M.answerChallenge(cw, a0, ask0, false, 3000, T0 + 5000);
  const gB = w.state.guardians.get('B');
  const next = M.nextAsk(cw, w.state);
  check('repeat: a wrong answer — a warm light, he grows; the tries go down', [ask0.tower, gB.lights.filter((l) => l.warm).length, gB.grown, M.triesLeft(w.state)], ['B', 1, 1, 2]);
  check('repeat: the easier question comes from what is lit in the round (A\'s due), never a new question of the foundation', [next.tower, ['g/A/0', 'g/A/2'].includes(next.group)], ['A', true]);
  const lone = M.startChallenge(cw, st, { kind: 'repeat', at: 'tower', key: 'B', due: new Map([['B', ['g/B/0']]]) }, T0, 'rep2');
  const lw = M.answerChallenge(cw, lone, M.nextAsk(cw, lone), false, 3000, T0 + 5000);
  check('repeat: one tower alone — after a wrong answer he asks again (no guest from A, whose groups are not due)', [lone.gathering, M.nextAsk(cw, lw.state)?.tower, M.triesSpent(lw.state)], [{ center: 'tower', key: 'B' }, 'B', true]);
  check('repeat: nothing due — done at once', M.startChallenge(cw, st, { kind: 'repeat', at: 'home', key: 'reg', due: new Map() }, T0, 'rep3').done, true);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
