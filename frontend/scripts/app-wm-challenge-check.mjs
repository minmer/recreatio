/**
 * 2026-12-24 — THE GUARDIANS OF KNOWLEDGE: A CHALLENGE WITHOUT A SCREEN (`worldmap/model/challenge.ts`, the evidence rules of
 * `evidence.ts` / `towers.ts` / `world.ts`; documentation/world-map/GUARDIANS-ORDER.md §4, §5), on small invented worlds and the
 * synthetic `wmFixtures.ts` worlds only. A "learner" records every answer as the screen does (via = VIA.challenge(run)) and keeps the
 * marks `gaveWayWrites` returns; a "reload" rebuilds the model from those records and values.
 *   (2026-12-26 — knowness is the one measure: known from 10 %; `scripts/app-wm-measure-check.mjs` checks the measure itself.)
 *   1. life: review and laboratory answers before are not asked again; a wrong one is
 *   2. all right: with `covers` fewer questions than groups (the one that puts out most lights first), without them all of them;
 *      the towers are won after a reload; every question counts (source challenge), also without the run's marks
 *   3. always wrong: the guardian grows to GROW_MAX and no further, lights stay bounded, it never ends and never gets stuck;
 *      nothing is won, the clock moved, people know nothing (all wrong)
 *   4. 500 random answers with random taps (with and without covers; in groups and all at once): never stuck, everybody stands, in
 *      groups never more than GROUP_MAX in the asking group and nobody else asks (but an easier question), a tapped guardian asks
 *      next (one of a waiting group brings his group when the screen goes on), and machine and model agree after a reload (who
 *      gave way: his tower is won with every level; every other: exactly his red dots are what the model does not know); 6 of 10 right: one guardian after another gives way; 85 of 100: the groups
 *      move on
 *   5. win two towers, half-finish a third, retreat, reload: two won, the third keeps what was right; close lines, what to learn
 *   6. the same with review and laboratory answers in between (they count, too)
 *   7. a single tower, a tower with its foundation; after a wrong answer an easier one (covered, else the foundation), then him again
 *   8. 2026-12-25 (owner: "all the guardians for all the towers … let the user make this decision") — everybody stands: a region
 *      of 30 towers (one sector, groups 10 + 10 + 10), three nested levels (one sector per direct sub-region: 14 + 6, the 14 in two
 *      groups of 7), a region's own towers (one sector after its sub-regions), 40 towers in four sub-regions (all at once: the planner asks from everybody; groups: from the
 *      chosen group only; a switch waits in `queued` until the screen goes on; a waiting guardian's tap brings his group; a group
 *      done passes to the queued one, else the next; a right answer puts out the light at every holder, waiting ones too; the tries
 *      never depend on the mode), a region of 600 (every tower in one group, none larger than GROUP_MAX)
 *   9. a tower with 20 questions; a late answer is never wrong (no clock); skip sets a question aside
 *  10. what counts: answers before the learner's day of the change keep what sampling and derived evidence had won, new ones never do;
 *      covered records count, sink faster and never move the clock; answers of a run count with and without its mark; the mark wins the
 *      whole tower at its moment; `applyGave` = a rebuild
 *  11. 2026-12-25 (owner, ARENA.md) — a repetition round (target `repeat`): only the towers given with something due stand (a conquered
 *      one too), each with exactly its due groups; the tries are those questions; all right: done, every one "came over", nothing to
 *      keep; a wrong answer: a warm light and growth, the easier question only among the lit ones (never a guest, never a new one);
 *      its answers (VIA.repeat) are review answers: after a reload they are known; 2026-12-26 (owner) — what a won tower has to repeat
 *      is what its circle counts (`repeatAt`), and his dots have the colour of how well each question is known now (`repeatDots`)
 *  12. 2026-12-27 (owner: "so that there's always a change of the question") — the only open question is never asked twice in a row: in
 *      between the least known other ones of the tower, each right answer puts out one of the extra red dots
 *  13. 2026-12-27 (owner: "there was everything right in this round" — the star stayed empty) — a round without a mistake at a tower wins it
 *      fully (`flawlessRuns`: a stored run, every question right the first time); a mistake, or a question still unknown, does not; a round
 *      from before is read from its mark and its answers (`flawlessBefore`)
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
function learner(mw, answers = [], values = {}) {
  return {
    mw, answers: answers.slice(), values: { ...values },
    model(now) { return M.buildModel(this.mw, this.answers, now, { gave: M.gaveOf(this.values) }); }
  };
}
/** The sources of a group's records in a state (covered ones marked). */
const sources = (st, g) => (st.answers.get(g) ?? []).map((x) => `${x.source}${x.covered === true ? ':covered' : ''}`);

/**
 * One run as ChallengeRun plays it: nextAsk → record (via = the run) → answerChallenge → keep gaveWayWrites. `knows(ask, i, cs)` →
 * right; `tap(i, cs)` → a tower to prefer first (or null); stops after `limit` answers or `stop(cs, i)`.
 */
function play(cw, who, target, knows, o = {}) {
  const id = o.id ?? 'run1';
  let now = o.at ?? T0;
  let cs = M.startChallenge(cw, who.model(now), target, now, id);
  /* The learner's choice at the start (absent: the model's default — groups when there are several). */
  if (o.mode !== undefined) cs = M.chooseMode(cs, o.mode, o.group ?? cs.active);
  const asks = [], trail = [];
  let stuck = false, maxStage = 0, tapsOk = true, strays = 0;
  for (let i = 0; i < (o.limit ?? 500) && !cs.done; i += 1) {
    if (o.stop?.(cs, i) === true) break;
    const tap = o.tap?.(i, cs) ?? null;
    if (tap !== null) {
      /* As the screen: a waiting guardian's group comes with him when the screen goes on (`takeQueued` after "Dalej"). */
      cs = M.takeQueued(M.preferGuardian(cs, tap));
      const n = M.nextAsk(cw, cs);
      if (cs.prefer === tap && n?.tower !== tap) tapsOk = false;
    }
    const a = M.nextAsk(cw, cs);
    if (a === null) { stuck = true; break; }
    const pool = cs.mode === 'groups' ? (cs.groups[cs.active]?.towers ?? []) : cs.towers;
    const live = pool.filter((t) => { const g = cs.guardians.get(t); return g !== undefined && !g.gaveWay; }).length;
    maxStage = Math.max(maxStage, live);
    /* Nobody outside the asking group asks — but an easier question after a wrong answer (a guest) or one to come back to. */
    if (!pool.includes(a.tower) && cs.after === null && cs.returnTo.length === 0) strays += 1;
    if (cs.mode === 'groups' && trail[trail.length - 1] !== cs.active) trail.push(cs.active);
    now += 5000;
    o.between?.(i, now, who);
    const right = knows(a, i, cs);
    who.answers.push(ans(a.group, now, right ? 1 : 0, M.VIA.challenge(id)));
    const r = M.answerChallenge(cw, cs, a, right, o.ms ?? 4000, now);
    if (r.effect.gaveWay.length > 0) Object.assign(who.values, M.gaveWayWrites(r.state, r.effect.gaveWay, now));
    cs = r.state;
    asks.push({ ...a, right, effect: r.effect });
  }
  return { cs, asks, now, stuck, maxStage, tapsOk, strays, trail };
}

/* == 1. Life ================================================================================================================== */
{
  const mw = world([['A', [], 4]]);
  const cw = M.challengeWorldOf(mw);
  const st = M.buildModel(mw, [ans('g/A/0', T0 - 3 * MIN, 1, 'rev-1'), ans('g/A/1', T0 - 2 * MIN, 1, 'worksheet:lab1'), ans('g/A/2', T0 - MIN, 0, 'rev-1')], T0);
  check('life: review and laboratory answers before are not asked again; a wrong one and a new one are', M.lifeOf(cw, st, 'A'), ['g/A/2', 'g/A/3']);
  const cs = M.startChallenge(cw, st, { kind: 'tower', tower: 'A' }, T0, 'r');
  check('life: the guardian starts with exactly those lights, none warm; he gathers at his tower (alone: one group, all at once)', [cs.guardians.get('A').lights.map((l) => [l.group, l.warm]), cs.gathering, cs.towers, cs.groups.length, cs.mode], [[['g/A/2', false], ['g/A/3', false]], { center: 'tower', key: 'A' }, ['A'], 1, 'all']);
  const tries = M.buildModel(mw, [ans('g/A/0', T0 - 3 * MIN, 0, 'run:x'), ans('g/A/0', T0 - 2 * MIN, 0, 'run:x'), ans('g/A/0', T0 - MIN, 1, 'run:x')], T0);
  check('life: known is known — right in the end after two mistakes is not asked again', M.lifeOf(cw, tries, 'A').includes('g/A/0'), false);
  const due = M.buildModel(mw, [ans('g/A/0', T0 - 60 * MIN, 1, 'rev'), ans('g/A/1', T0 - 3 * DAY, 1, 'rev')], T0);
  check('life: due but still known (one hour after a first right answer) is not asked; right three days ago and forgotten is', [due.groups.get('g/A/0').due < T0, M.lifeOf(cw, due, 'A')], [true, ['g/A/1', 'g/A/2', 'g/A/3']]);
  const won = M.buildModel(mw, mw.towers.get('A').groups.map((g, i) => ans(g, T0 - 10 * MIN + i, 1, 'rev-1')), T0);
  check('a won tower has no guardian: a challenge on it is done at once', [M.startChallenge(cw, won, { kind: 'tower', tower: 'A' }, T0, 'r').done, M.standingGuardians(cw, won, ['A'])], [true, []]);
  /* 2026-12-25 (owner: dots) — and what the map knows of his tower (`known`: his light green dots): lights + known = his questions. */
  check('standing guardians: one per tower not won, with its lights and what is known (2 of 4: light green on the map)', M.standingGuardians(cw, st, ['A']), [{ tower: 'A', phase: 'never', lights: 2, known: 2, tone: null, warns: false, faded: false }]);
  check('a guardian at every tower: at a won one, too, green', M.guardiansOf(cw, won, ['A']), [{ tower: 'A', phase: 'won', lights: 0, known: 4, tone: 1, warns: false, faded: false }]);
  const late = M.buildModel(mw, mw.towers.get('A').groups.map((g, i) => ans(g, T0 - 3 * DAY + i, 1, 'rev-1')), T0);
  check('… at a fallen one red, with all his lights again', M.standingGuardians(cw, late, ['A']), [{ tower: 'A', phase: 'fallen', lights: 4, known: 0, tone: 0, warns: false, faded: true }]);
  const most = M.buildModel(mw, mw.towers.get('A').groups.slice(0, 3).map((g, i) => ans(g, T0 - 10 * MIN + i, 1, 'rev-1')), T0);
  check('a tower won with one question still unknown: going to it asks just that one; a region leaves it out', [M.startChallenge(cw, most, { kind: 'tower', tower: 'A' }, T0, 'r').guardians.get('A').lights.map((l) => l.group), M.startChallenge(cw, most, { kind: 'region', region: M.ROOT }, T0, 'r').towers], [['g/A/3'], []]);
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
  check('every question counts: the asked ones as answers, the covered ones as covered records', [sources(after, 'g/R/0'), sources(after, 'g/P/0'), after.groups.get('g/P/0').held.real, after.groups.get('g/P/0').held.extra !== null], [['challenge'], ['challenge:covered'], null, true]);
  const keys = Object.keys(who.values).sort();
  check('gaveWayWrites: ~gave.<run>.<tower>, the moment of giving way', [keys, keys.every((k) => who.values[k] >= T0)], [['~gave.reload.P', '~gave.reload.Q', '~gave.reload.R'], true]);
  /* Without the marks (nothing kept) the same answers count like any others: enough known at once. */
  const unkept = M.buildModel(rich, who.answers, run.now + MIN);
  check('without the run\'s marks its answers count like any others: the towers are won, the clock moved', [['P', 'Q', 'R'].map((t) => unkept.towers.get(t).conquered), unkept.groups.get('g/R/0').answered], [[true, true, true], true]);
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
  let kept = 0;
  for (const t of r.cs.towers) {
    const ts = after.towers.get(t);
    if (won.has(t)) { if (!ts.conquered || ts.level !== ts.levels) bad.push(`gave way but not won: ${t}`); continue; }
    /* His red dots (without the extra ones of his mistakes) are exactly the questions the model does not know. */
    const red = r.cs.guardians.get(t).lights.filter((l) => !l.warm).map((l) => l.group).sort(), now = M.lifeOf(cw, after, t).slice().sort();
    if (JSON.stringify(red) !== JSON.stringify(now)) bad.push(`${t}: red ${red.length}, unknown ${now.length}`);
    if (now.length < M.lifeOf(cw, before, t).length) kept += 1;
    if (!ts.conquered && ts.known * 100 >= 75 * ts.groups) bad.push(`enough known but not won: ${t}`);
  }
  check(`${name}: machine and model agree after a reload (gave way ⇒ won with every level; every other: his red dots = what is not known; 75 % known ⇒ won by itself)`, [bad.slice(0, 4), kept > 0 || won.size === r.cs.towers.length], [[], true]);
}
{
  const g = generated(86, 5);
  const cw = M.challengeWorldOf(g.mw);
  const who = learner(g.mw);
  const before = who.model(T0);
  const rnd = rng(11);
  const open = [...g.mw.towers.keys()].filter((t) => M.lifeOf(cw, before, t).length > 0).length;
  /* Taps anywhere among those still standing (a waiting group's too: his group comes with him). */
  const anyLive = (cs) => cs.towers.filter((t) => { const x = cs.guardians.get(t); return x !== undefined && !x.gaveWay; });
  /* Taps in the asking group (as most taps are); a run with taps anywhere follows below. */
  const inGroup = (cs) => anyLive(cs).filter((t) => cs.mode === 'all' || cs.groupOf.get(t) === cs.active);
  const r = play(cw, who, { kind: 'region', region: M.ROOT }, () => rnd() < 0.6, {
    id: 'random', limit: 500,
    tap: (i, cs) => { if (rnd() >= 0.12) return null; const live = inGroup(cs); return live.length === 0 ? null : live[Math.floor(rnd() * live.length)]; }
  });
  check('random 500: never stuck; a tapped guardian always asks next', [r.stuck, r.tapsOk], [false, true]);
  check('random 500 (groups): everybody stands from the start; the asking group never more than GROUP_MAX; nobody else asks (but an easier question)',
    [r.cs.towers.length, r.cs.groups.length > 1, r.maxStage > 0 && r.maxStage <= M.GROUP_MAX, r.strays], [open, true, true, 0]);
  truth('random 500 (6 of 10 right): one guardian after another gives way (each wrong answer costs one more right one)', r.cs.won.length >= 2, `${r.cs.won.length} won, group ${r.cs.active + 1} of ${r.cs.groups.length}`);
  agree('random 500', cw, who, before, r);
  const who2 = learner(g.mw);
  const before2 = who2.model(T0);
  const r2 = play(cw, who2, { kind: 'region', region: M.ROOT }, () => rnd() < 0.85, { id: 'random2', limit: 500 });
  truth('random 500 (85 of 100 right): guardians gave way and the groups moved on', r2.cs.won.length >= 8 && r2.trail.length > 1 && !r2.stuck && r2.strays === 0, `${r2.cs.won.length} won, groups ${r2.trail.map((x) => x + 1).join('→')} of ${r2.cs.groups.length}`);
  agree('random 500 (85 of 100 right)', cw, who2, before2, r2);
  /* Taps anywhere: a waiting guardian's group comes with him when the screen goes on. */
  const who4 = learner(g.mw);
  const before4 = who4.model(T0);
  const r4 = play(cw, who4, { kind: 'region', region: M.ROOT }, () => rnd() < 0.6, { id: 'random4', limit: 500, tap: (i, cs) => { if (rnd() >= 0.12) return null; const live = anyLive(cs); return live.length === 0 ? null : live[Math.floor(rnd() * live.length)]; } });
  check('random 500 (groups, taps anywhere): never stuck; a tapped waiting guardian asks first once his group came along; nobody else asks', [r4.stuck, r4.tapsOk, r4.strays, r4.trail.length > 3], [false, true, 0, true]);
  agree('random 500 (groups, taps anywhere)', cw, who4, before4, r4);
  /* All at once: everybody may ask (the planner's best question of the whole run). */
  const who3 = learner(g.mw);
  const before3 = who3.model(T0);
  const r3 = play(cw, who3, { kind: 'region', region: M.ROOT }, () => rnd() < 0.7, { id: 'random3', limit: 500, mode: 'all', tap: (i, cs) => { if (rnd() >= 0.1) return null; const live = anyLive(cs); return live.length === 0 ? null : live[Math.floor(rnd() * live.length)]; } });
  check('random 500 (all at once): never stuck, taps obeyed, everybody stands and may ask', [r3.stuck, r3.tapsOk, r3.cs.mode, r3.maxStage === open, r3.strays], [false, true, 'all', true, 0]);
  agree('random 500 (all at once)', cw, who3, before3, r3);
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
    const r = play(cw, who, { kind: 'region', region: M.ROOT }, () => rnd() < 0.55, { id: `cov${seed}`, limit: 500, tap: (i, cs) => (rnd() < 0.1 ? cs.towers[Math.floor(rnd() * cs.towers.length)] ?? null : null) });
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
    check(`reload (${tag}): what was right at C stays known (a broken-off round counts), and what the laboratory proved meanwhile`, M.lifeOf(cw, st, 'C'), between ? ['g/C/1'] : ['g/C/1', 'g/C/2']);
    check(`reload (${tag}): the run's answer on C is known to people and moved the clock`, [M.knownAt(st.groups.get('g/C/0'), r.now + MIN), st.groups.get('g/C/0').answered], [true, true]);
    if (between) check('the review answer in between counts as usual (another region)', [sources(st, 'g/D/0'), M.knownAt(st.groups.get('g/D/0'), r.now + MIN)], [['review'], true]);
    const again = M.startChallenge(cw, st, { kind: 'region', region: 'reg' }, r.now + MIN, 'again');
    check(`challenge again (${tag}): only C stands, with what is still missing; the rest are green dots`, [again.towers, again.guardians.get('C').lights.length, M.takenOf(cw, again, 'C')], [['C'], between ? 1 : 2, between ? 2 : 1]);
  }
}

/* == 7. One tower, a tower with its foundation, easier questions ================================================================ */
{
  const mw = world([['X0', [], 2], ['X1', ['X0'], 2], ['X2', ['X1'], 2], ['Y', [], 1]], { covers: { 'g/X2/0': ['g/X2/1'] } });
  const cw = M.challengeWorldOf(mw);
  const st = M.buildModel(mw, [ans('g/X0/0', T0 - MIN, 1, 'rev'), ans('g/X0/1', T0 - MIN, 1, 'rev')], T0);
  const one = M.startChallenge(cw, st, { kind: 'tower', tower: 'X2' }, T0, 'one');
  const fnd = M.startChallenge(cw, st, { kind: 'foundation', tower: 'X2' }, T0, 'fnd');
  check('a single tower: only this guardian, at his tower', [one.towers, one.gathering], [['X2'], { center: 'tower', key: 'X2' }]);
  check('with its foundation: he and the unconquered towers he stands on (X0 is won), round his tower, one sector', [fnd.towers, fnd.gathering, fnd.sectors.length, fnd.mode], [['X2', 'X1'], { center: 'tower', key: 'X2' }, 1, 'all']);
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
  /* 2026-12-27 (owner: "no other guardian joins") — a single tower: never a question of another tower, however often it goes wrong. */
  let o = M.answerChallenge(cw, one, M.nextAsk(cw, one), false, 3000, T0 + 1000).state;
  o = M.answerChallenge(cw, o, M.nextAsk(cw, o), false, 3000, T0 + 2000).state;
 const asks1 = [];
  for (let i = 0; i < 12; i += 1) { const a = M.nextAsk(cw, o); asks1.push(a.tower); o = M.answerChallenge(cw, o, a, i % 4 === 3, 3000, T0 + 3000 + i).state; }
  check('a single tower: twelve more questions, most of them wrong — only this tower\'s guardian asks (X1 beneath it never joins)', [[...new Set(asks1)], [...o.guardians.keys()]], [['X2'], ['X2']]);
  /* The way down stays "in a cascade": there X1 asks as before (above); a guest of a tower outside a region's run still helps. */
  const rg = world([['X0', [], 2], ['X1', ['X0'], 2], ['X2', ['X1'], 2]], { covers: {}, regions: [{ key: 'top', parent: null, towers: ['X2'] }] }), rgw = M.challengeWorldOf(rg);
  let q = M.startChallenge(rgw, M.buildModel(rg, [], T0), { kind: 'region', region: 'top' }, T0, 'gst');
  q = M.answerChallenge(rgw, q, M.nextAsk(rgw, q), false, 3000, T0 + 1000).state;
  const guest = M.nextAsk(rgw, q);
  check('a region: after a wrong answer the easier question may come from a tower beneath, outside the run (X1, a guest)', [guest.tower, q.guardians.has('X1'), guest.easier], ['X1', false, 'X2']);
  const g2 = M.answerChallenge(rgw, q, guest, false, 3000, T0 + 3000);
  check('a guest\'s wrong answer makes nobody grow and costs nothing', [g2.effect.grew, g2.state.guardians.get('X2').grown], [null, 1]);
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

/* == 8. Everybody stands: sectors and groups — 30 towers, nested levels, own towers, 40 in four sub-regions, 600 ================ */
{
  const spec = Array.from({ length: 30 }, (_, i) => [`s${i}`, i === 0 ? [] : [`s${Math.floor(i / 2)}`], 2]);
  const mw = world(spec, { regions: [{ key: 'big', parent: null, towers: spec.map((x) => x[0]) }] });
  const cw = M.challengeWorldOf(mw);
  const cs = M.startChallenge(cw, M.buildModel(mw, [], T0), { kind: 'region', region: 'big' }, T0, 'big');
  check('a region of 30 towers: all 30 stand in one sector; three equal groups of 10, numbered (no hidden cut), gathering at its centre',
    [cs.towers.length, cs.sectors.map((s) => [s.key, s.towers.length]), cs.groups.map((x) => [x.key, x.towers.length, x.part, x.parts]), cs.mode, cs.gathering],
    [30, [['big', 30]], [['big', 10, 1, 3], ['big', 10, 2, 3], ['big', 10, 3, 3]], 'groups', { center: 'region', key: 'big' }]);
  check('… all at once: the same 30 stand, everybody may ask; the tries are the same in both', [M.chooseMode(cs, 'all').mode, M.chooseMode(cs, 'all').towers.length, M.chooseMode(cs, 'all').tries, cs.tries], ['all', 30, 60, 60]);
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
  check('three nested levels: one sector per direct sub-region (n/a: 14, its leaf regions in order inside; n/b: 6); n/a in two equal groups; all 20 standing',
    [ns.sectors.map((s) => s.key), ns.sectors.map((s) => s.towers.length), ns.sectors[0].towers.slice(0, 6), ns.groups.map((x) => [x.key, x.towers.length, x.part, x.sector]), ns.towers.length],
    [['n/a', 'n/b'], [14, 6], ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'], [['n/a', 7, 1, 0], ['n/a', 7, 2, 0], ['n/b', 6, 0, 1]], 20]);
  const all = play(ncw, learner(nested), { kind: 'region', region: 'n' }, () => true, { id: 'nestall' });
  check('three nested levels, all right (groups): done; each group over passes to the next in order (groupDone × 3)', [all.cs.done, all.cs.won.length, all.asks.filter((a) => a.effect.groupDone).length, all.trail, all.strays], [true, 20, 3, [0, 1, 2], 0]);
  const allAt = play(ncw, learner(nested), { kind: 'region', region: 'n' }, () => true, { id: 'nestall2', mode: 'all' });
  check('three nested levels, all right (all at once): done, no group passes', [allAt.cs.done, allAt.cs.won.length, allAt.asks.filter((a) => a.effect.groupDone).length], [true, 20, 0]);
  /* A region's own towers: one more sector after its sub-regions. */
  const oid = Array.from({ length: 7 }, (_, i) => `o${i}`);
  const ow = world(oid.map((id) => [id, [], 1]), { regions: [{ key: 'o', parent: null, towers: oid }, { key: 'o/1', parent: 'o', towers: oid.slice(0, 5) }] });
  const os = M.startChallenge(M.challengeWorldOf(ow), M.buildModel(ow, [], T0), { kind: 'region', region: 'o' }, T0, 'own');
  check('a region\'s own towers: one sector after its sub-regions (o/1: 5, then o: 2)', os.sectors.map((s) => [s.key, s.towers.length]), [['o/1', 5], ['o', 2]]);

  /* 40 towers in four sub-regions (9, 11, 8, 12): t0's first question covers t39's (another sector); t35's puts out three lights. */
  const tid = Array.from({ length: 40 }, (_, i) => `t${i}`);
  const cut = [0, 9, 20, 28, 40];
  const fw = world(tid.map((id) => [id, [], 2]), {
    regions: [{ key: 'z', parent: null, towers: tid }, ...[1, 2, 3, 4].map((k) => ({ key: `z/${k}`, parent: 'z', towers: tid.slice(cut[k - 1], cut[k]) }))],
    covers: { 'g/t0/0': ['g/t39/0'], 'g/t35/0': ['g/t34/0', 'g/t33/0'] }
  });
  const fcw = M.challengeWorldOf(fw);
  const f0 = M.startChallenge(fcw, M.buildModel(fw, [], T0), { kind: 'region', region: 'z' }, T0, 'forty');
  check('40 in four sub-regions: all 40 stand in four sectors (9, 11, 8, 12) and four groups; groups by default, the first group active',
    [f0.towers.length, f0.sectors.map((s) => s.towers.length), f0.groups.map((x) => x.towers.length), f0.mode, f0.active, f0.queued], [40, [9, 11, 8, 12], [9, 11, 8, 12], 'groups', 0, null]);
  const fAll = M.chooseMode(f0, 'all');
  check('… all at once: the planner asks from everybody (t35 puts out three lights, in the fourth sector)', [fAll.mode, M.nextAsk(fcw, fAll).tower, M.nextAsk(fcw, fAll).lightsOut], ['all', 't35', 3]);
  check('… in groups: only the active group asks (t0 of the first: it puts out two)', [M.nextAsk(fcw, f0).tower, M.nextAsk(fcw, f0).lightsOut], ['t0', 2]);
  const f2 = M.chooseMode(f0, 'groups', 2);
  truth('… starting with the third group: its guardians ask, the others wait', f2.groups[2].towers.includes(M.nextAsk(fcw, f2).tower) && f2.active === 2, M.nextAsk(fcw, f2).tower);
  check('the tries never depend on the mode or the group (80 distinct questions)', [f0.tries, fAll.tries, f2.tries, M.switchGroup(f0, 3).tries], [80, 80, 80, 80]);
  /* A switch while a question is open waits (queued) until the screen goes on (takeQueued); during a moment it is at once (switchGroup). */
  const q = M.queueGroup(f0, 2);
  check('a switch while a question is open: queued, the open group still asks; after "Dalej" the queued group asks', [q.active, q.queued, M.nextAsk(fcw, q).tower, M.takeQueued(q).active, M.takeQueued(q).queued, f2.groups[2].towers.includes(M.nextAsk(fcw, M.takeQueued(q)).tower)], [0, 2, 't0', 2, null, true]);
  check('a switch during a moment is at once; the same group again is no switch', [M.switchGroup(f0, 1).active, M.queueGroup(f0, 0) === f0, M.queueGroup(q, 0).queued], [1, true, null]);
  const tap = M.preferGuardian(f0, 't30');
  check('a waiting guardian tapped: his group is queued (the open question stays); after "Dalej" he asks first', [tap.prefer, tap.queued, M.nextAsk(fcw, tap).tower, M.takeQueued(tap).active, M.nextAsk(fcw, M.takeQueued(tap)).tower], ['t30', 3, 't0', 3, 't30']);
  /* A right answer puts out the light at every holder — a waiting guardian's too. */
  const a0 = M.nextAsk(fcw, f0);
  const r0 = M.answerChallenge(fcw, f0, a0, true, 2000, T0 + 1000);
  check('a right answer puts out the light at every holder, waiting ones too (t39 of the fourth group); the tries stay',
    [a0.group, r0.effect.putOut.map((x) => `${x.tower}:${x.group}`).sort(), r0.state.guardians.get('t39').lights.length, r0.state.outs.get('t39'), r0.state.tries, M.triesLeft(r0.state)],
    ['g/t0/0', ['t0:g/t0/0', 't39:g/t39/0'], 1, 1, 80, 80]);
  /* A group done passes to the queued one, else to the next in order. */
  const finish = (s0) => {
    let s = s0;
    for (let i = 0; i < 40 && !s.done; i += 1) {
      const a = M.nextAsk(fcw, s);
      const r = M.answerChallenge(fcw, s, a, true, 1000, T0 + i * 1000);
      s = r.state;
      if (r.effect.groupDone) return s;
    }
    return s;
  };
  check('a group done: the next one asks (first → second); with another queued: that one (first → fourth)', [finish(f0).active, finish(M.queueGroup(f0, 3)).active], [1, 3]);
  /* The other waiting guardian's last light (t39 has two: g/t39/0 covered by t0's, then g/t39/1) — he comes over while waiting. */
  const w39 = M.answerChallenge(fcw, r0.state, { tower: 't39', group: 'g/t39/1' }, true, 1000, T0 + 2000);
  check('a waiting guardian whose last light goes out comes over like any other', [w39.effect.gaveWay, w39.state.guardians.get('t39').gaveWay, w39.state.active], [['t39'], true, 0]);

  const g = generated(600, 7);
  const gcw = M.challengeWorldOf(g.mw);
  const gs = M.startChallenge(gcw, M.buildModel(g.mw, [], T0), { kind: 'region', region: M.ROOT }, T0, 'g600');
  const flat = gs.groups.flatMap((x) => x.towers);
  check('600 towers: all stand; every tower in exactly one group, none larger than GROUP_MAX; groups follow the sectors',
    [gs.towers.length, flat.length, new Set(flat).size, Math.max(...gs.groups.map((x) => x.towers.length)) <= M.GROUP_MAX, gs.groups.every((x, i) => i === 0 || x.sector >= gs.groups[i - 1].sector)],
    [600, 600, 600, true, true]);
  const sub = g.mw.regions.get(M.ROOT).children[0];
  const ss = M.startChallenge(gcw, M.buildModel(g.mw, [], T0), { kind: 'region', region: sub }, T0, 'sub');
  truth('a sub-region of 600: its own towers only, each sector one of its regions', ss.towers.every((t) => g.mw.regions.get(sub).towers.includes(t)) && ss.sectors.every((s) => g.mw.regions.get(s.key) !== undefined), `${ss.sectors.length} sectors, ${ss.groups.length} groups, ${ss.towers.length} towers`);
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

/* == 10. What counts ============================================================================================================ */
{
  /* Before the learner's day of the change the old rules (a tower won stays won), after it only what is known. */
  const mw = world([['P', [], 10], ['T', ['P'], 10]]);
  const allT = (at) => mw.towers.get('T').groups.map((g, i) => ans(g, at + i, 1, 'rev'));
  const old = M.buildModel(mw, allT(T0), T0 + DAY, { since: T0 + MIN });
  const now = M.buildModel(mw, allT(T0), T0 + MIN, { since: T0 - DAY });
  check('derived: answers before the day still hold the tower below (it stays won); new answers never win it', [old.towers.get('P').conquered, now.towers.get('P').conquered, now.towers.get('P').known], [true, false, 0]);
  const later = M.applyAnswers(mw, now, allT(T0 + 2 * DAY));
  check('derived: a new review of the answers above never wins the tower below', later.towers.get('P').phase, 'never');
  const wrong = M.applyAnswers(mw, old, [ans('g/T/0', T0 + DAY + MIN, 0, 'rev')]);
  check('derived: a new wrong answer above takes nothing from the tower below; its own wrong answers do, one by one', [wrong.towers.get('P').phase, wrong.towers.get('P').known, M.applyAnswers(mw, wrong, [ans('g/P/0', T0 + DAY + 2 * MIN, 0, 'rev')]).towers.get('P').known], ['won', 9, 8]);
  const pk = (s) => JSON.stringify([...s.towers.values()].map((t) => [t.id, t.phase, t.level, t.fallsAt, t.circle]));
  check('derived: incremental = rebuild', pk(wrong), pk(M.buildModel(mw, [...allT(T0), ans('g/T/0', T0 + DAY + MIN, 0, 'rev')], wrong.now, { since: T0 + MIN })));
  /* Sampling: two right attack answers held a tower — only before the day; placement answers after it never sample. */
  const a4 = world([['A', [], 4]]);
  const att = [ans('g/A/0', T0, 1, 'attack:r:1'), ans('g/A/1', T0 + 1000, 1, 'attack:r:1')];
  const before = M.buildModel(a4, att, T0 + 2 * MIN, { since: T0 + MIN });
  const afterCut = M.buildModel(a4, att, T0 + MIN, { since: T0 - 1 });
  const placed = M.buildModel(a4, [ans('g/A/0', T0, 1, 'placement'), ans('g/A/1', T0 + 1000, 1, 'placement')], T0 + MIN);
  check('sampling: an old attack (two right answers) still holds its tower; the same answers after the day are only 2 of 4', [before.towers.get('A').conquered, before.towers.get('A').level, afterCut.towers.get('A').share, afterCut.towers.get('A').level], [true, 2, 0.5, 0]);
  check('sampling: new placement answers never sample (they count for their own groups)', [placed.towers.get('A').share, placed.towers.get('A').phase], [0.5, 'never']);
  /* Covered records. */
  const cv = world([['A', [], 2]], { covers: { 'g/A/0': ['g/A/1'] } });
  const c1 = M.buildModel(cv, [ans('g/A/0', T0, 1, 'rev')], T0 + MIN);
  const ga1 = c1.groups.get('g/A/1'), ga0 = c1.groups.get('g/A/0');
  check('covers: a right answer proves the covered group too (the tower is won), but it never moves its clock', [c1.towers.get('A').conquered, sources(c1, 'g/A/1'), ga1.due, ga1.answered], [true, ['review:covered'], null, false]);
  check('covers: the covered group sinks twice as fast as the one answered', (ga0.held.knownUntil - T0) / (ga1.held.knownUntil - T0), 2);
  const both = M.buildModel(cv, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/1', T0, 1, 'rev')], T0 + MIN);
  check('covers: a real answer at the same moment wins over the covered record', [both.groups.get('g/A/1').held.real !== null, both.groups.get('g/A/1').held.knownUntil], [true, both.groups.get('g/A/0').held.knownUntil]);
  const wr = M.buildModel(cv, [ans('g/A/0', T0, 0, 'rev')], T0 + MIN);
  check('covers: a wrong answer to the covering question says nothing about the covered one', wr.groups.get('g/A/1')?.answered ?? false, false);
  const loop = world([['L', [], 2]], { covers: { 'g/L/0': ['g/L/1'], 'g/L/1': ['g/L/0'] } });
  check('covers: a loop never runs away; two questions covering each other (the same fact) are one light', [loop.covers.get('g/L/0'), M.lifeOf(M.challengeWorldOf(loop), M.buildModel(loop, [], T0), 'L')], [['g/L/1'], ['g/L/0']]);
  check('coversOf: direct + the model\'s own, transitive, only known groups', M.coversOf(cv, new Map([['g/A/1', ['g/A/0', 'nope']]])).get('g/A/1'), ['g/A/0']);
  /* The run's marks: the tower is won at that moment. */
  const one = world([['A', [], 1], ['B', [], 1]]);
  const recs = [ans('g/A/0', T0, 1, M.VIA.challenge('m.1')), ans('g/A/0', T0 + 5 * MIN, 0, M.VIA.challenge('m.1'))];
  const mk = (at) => M.gaveOf(M.gaveWayWrites({ id: 'm.1', lastAt: 0 }, ['A'], at));
  const s1 = M.buildModel(one, recs, T0 + 10 * MIN, { gave: mk(T0 + 1000) });
  const at1 = M.buildModel(one, recs.slice(0, 1), T0 + MIN, { gave: mk(T0 + 1000) });
  check('marks: won at that moment; a later wrong answer to its only question makes it fall like any other', [at1.towers.get('A').phase, at1.towers.get('A').wonAt - T0, s1.towers.get('A').phase], ['won', 0, 'fallen']);
  const four = M.buildModel(a4, [ans('g/A/0', T0, 1, M.VIA.challenge('m.1'))], T0 + MIN, { gave: mk(T0 + 1000) }).towers.get('A');
  check('marks: the whole tower is won at that moment (every level), also when only one of its questions is known by then', [four.phase, four.level, four.known, four.wonAt - T0], ['won', 2, 1, 1000]);
  check('marks: run ids with "." or ":" are kept apart from the tower id', [Object.keys(M.gaveWayWrites({ id: 'm.1', lastAt: 0 }, ['A'], T0)), [...mk(T0).keys()], M.VIA.challenge('m.1')], [['~gave.m-1.A'], ['m-1'], 'challenge:m-1']);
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
    [cs.towers, st.towers.get('A').conquered, cs.gathering], [['A', 'B'], true, { center: 'region', key: 'reg' }]);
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
  check('repeat: after a reload the repeated questions are known (review answers), the clock moved', [M.lifeOf(cw, after, 'B'), sources(after, 'g/B/0').at(-1), after.groups.get('g/A/0').due > st.groups.get('g/A/0').due], [['g/B/1'], 'review', true]);
  /* a wrong answer at B: warm light, growth; 2026-12-27 (owner): another guardian of the round is next (mixed), never one outside it */
  const a0 = M.preferGuardian(cs, 'B');
  const ask0 = M.nextAsk(cw, a0);
  const w = M.answerChallenge(cw, a0, ask0, false, 3000, T0 + 5000);
  const gB = w.state.guardians.get('B');
  const next = M.nextAsk(cw, w.state);
  check('repeat: a wrong answer — a warm light, he grows; the tries go down', [ask0.tower, gB.lights.filter((l) => l.warm).length, gB.grown, M.triesLeft(w.state)], ['B', 1, 1, 2]);
  check('repeat: after a wrong answer the other guardian of the round is next, with his own due question; nobody comes from outside', [next.tower, due.get('A').includes(next.group), next.easier], ['A', true, undefined]);
  /* 2026-12-27 (owner) — MIXED: a round of several guardians, never in groups, never the same one twice while another has a question. */
  {
    const names = ['K1', 'K2', 'K3', 'K4', 'K5'], m5 = world(names.map((x) => [x, [], 4]), { regions: [{ key: 'w', parent: null, towers: names }] }), c5 = M.challengeWorldOf(m5);
    const s5 = M.buildModel(m5, [], T0), d5 = new Map(names.map((x, i) => [x, [0, 1, 2, 3].slice(0, i === 0 ? 4 : 2).map((k) => `g/${x}/${k}`)]));
    const play = (id, knows) => {
      let s = M.startChallenge(c5, s5, { kind: 'repeat', at: 'home', key: 'w', due: d5 }, T0, id);
      const seen = []; let twice = 0;
      for (let i = 0; i < 200 && !s.done; i += 1) {
        const a = M.nextAsk(c5, s), others = [...s.guardians.values()].some((g) => !g.gaveWay && g.tower !== seen.at(-1)?.tower && g.lights.length > 0);
        if (others && a.tower === seen.at(-1)?.tower) twice += 1;
        seen.push(a);
        s = M.answerChallenge(c5, s, a, knows(i), 3000, T0 + i).state;
      }
      return { seen, twice, s };
    };
    const right = play('mix1', () => true), other = play('mix2', () => true), rnd = rng(11), some = play('mix3', () => rnd() < 0.6);
    const start = M.startChallenge(c5, s5, { kind: 'repeat', at: 'home', key: 'w', due: d5 }, T0, 'mix1');
    check('mixed: everybody stands and may ask from the start, one group, nothing to choose', [start.guardians.size, start.mode, start.groups.length], [5, 'all', 1]);
    check('mixed: every due question once, never one guardian twice in a row while another has a question', [right.seen.length, new Set(right.seen.map((a) => a.group)).size, right.twice, right.s.done], [12, 12, 0, true]);
    truth('mixed: the first five questions come from at least three guardians, not one after the other', new Set(right.seen.slice(0, 5).map((a) => a.tower)).size >= 3, JSON.stringify(right.seen.slice(0, 5).map((a) => a.tower)));
    truth('mixed: another round, another order', JSON.stringify(right.seen.map((a) => a.tower)) !== JSON.stringify(other.seen.map((a) => a.tower)));
    check('mixed: with wrong answers too — never twice in a row while another waits, it ends', [some.twice, some.s.done], [0, true]);
    const pick = M.preferGuardian(M.answerChallenge(c5, start, M.nextAsk(c5, start), true, 3000, T0).state, 'K4');
    check('mixed: a guardian the learner picks asks next', M.nextAsk(c5, pick).tower, 'K4');
    const sk = M.nextAsk(c5, start), set1 = M.skipAsk(c5, start, sk);
    truth('mixed: a question set aside does not come at once', M.nextAsk(c5, set1).group !== sk.group);
    /* What one round takes: the most urgent first. */
    const many = Array.from({ length: 20 }, (_, i) => `M${i}`), m20 = world(many.map((x) => [x, [], 3])), c20 = M.challengeWorldOf(m20);
    const recs20 = many.flatMap((x, i) => [0, 1, 2].map((k) => ans(`g/${x}/${k}`, T0 - (i < 6 ? 6000 : 60) * MIN - i - k, 1, 'rev'))), s20 = M.buildModel(m20, recs20, T0);
    const d20 = new Map(many.map((x) => [x, [0, 1, 2].map((k) => `g/${x}/${k}`)])), round = M.repeatRound(c20, s20, d20);
    check('repeatRound: 20 towers with 60 questions — at most REPEAT_GUARDIANS guardians and REPEAT_QUESTIONS questions', [round.size <= M.REPEAT_GUARDIANS, M.repeatCount(c20, round) <= M.REPEAT_QUESTIONS, M.repeatCount(c20, round) >= 20], [true, true, true]);
    check('repeatRound: the longest forgotten towers are in it', many.slice(0, 6).every((x) => (round.get(x) ?? []).length === 3), true);
    check('repeatRound: what fits stays as it is', M.repeatRound(c5, s5, d5) === d5, true);
  }
  /* 2026-12-27 — a run at one tower: nobody of another tower comes, conquered before it or not */
  const runAt = (won) => {
    const s0 = M.startChallenge(cw, learner(mw, []).model(T0), { kind: 'tower', tower: 'B' }, T0, 'rep4');
    const at = won ? { ...s0, base: { ...s0.base, towers: new Map([...s0.base.towers, ['B', { ...s0.base.towers.get('B'), conquered: true }]]) } } : s0;
    return M.nextAsk(cw, M.answerChallenge(cw, at, M.nextAsk(cw, at), false, 3000, T0 + 5000).state);
  };
  check('one tower, conquered before the run or not: after a wrong answer no guardian of another tower', [runAt(true)?.tower, runAt(false)?.tower], ['B', 'B']);
  const lone = M.startChallenge(cw, st, { kind: 'repeat', at: 'tower', key: 'B', due: new Map([['B', ['g/B/0']]]) }, T0, 'rep2');
  const lw = M.answerChallenge(cw, lone, M.nextAsk(cw, lone), false, 3000, T0 + 5000);
  check('repeat: one tower alone — after a wrong answer he asks again (no guest from A, whose groups are not due)', [lone.gathering, M.nextAsk(cw, lw.state)?.tower, M.triesSpent(lw.state)], [{ center: 'tower', key: 'B' }, 'B', true]);
  /* 2026-12-26 (owner: "if there is a tower with questions to repeat there should be the possibility to repeat them") */
  {
    const w4 = world([['W', [], 5], ['N', [], 2]], { regions: [{ key: 'reg', parent: null, towers: ['W', 'N'] }] }), c4 = M.challengeWorldOf(w4);
    const g = w4.towers.get('W').groups;
    /* 0 just now (firm), 1 an hour ago, 2 three hours ago (due), 3 long ago (forgotten), 4 won with the tower, never answered; N one right answer */
    const recs = [ans(g[3], T0 - 60 * 24 * 60 * MIN, 1, 'rev'), ans(g[2], T0 - 180 * MIN, 1, 'rev'), ans(g[1], T0 - 60 * MIN, 1, 'rev'), ans(g[0], T0 - MIN, 1, 'rev'), ans(g[2], T0 - 179 * MIN, 1, M.VIA.challenge('r9')), ans('g/N/0', T0 - 60 * MIN, 1, 'rev')];
    const s4 = M.buildModel(w4, recs, T0, { gave: M.gaveOf(M.gaveWayWrites({ id: 'r9', lastAt: 0 }, ['W'], T0 - 100 * MIN)) });
    const tw = s4.towers.get('W'), at = M.repeatAt(s4, c4, 'W');
    check('repeatAt: a won tower offers what its circle counts as due, and what was answered and is forgotten; never what is firm; a tower not won nothing here',
      [tw.conquered, at.includes(g[0]), at.includes(g[1]), at.includes(g[2]), at.includes(g[3]), at.length >= tw.circle.due, M.repeatAt(s4, c4, 'N')], [true, false, true, true, true, true, []]);
    const r4 = M.startChallenge(c4, s4, { kind: 'repeat', at: 'tower', key: 'W', due: new Map([['W', at]]) }, T0, 'rep5');
    const d0 = M.repeatDots(c4, r4, 'W');
    truth('repeatDots: one dot per question of the round, the best known first, without steps (an hour ago between red and green, long ago red)',
      d0.length === at.length && d0.every((x, i) => i === 0 || x <= d0[i - 1]) && d0[0] > 0.2 && d0[0] < 1 && d0.at(-1) === 0, JSON.stringify(d0.map((x) => Math.round(x * 100) / 100)));
    const q1 = M.nextAsk(c4, r4), right = M.answerChallenge(c4, r4, q1, true, 3000, T0 + 5000).state, d1 = M.repeatDots(c4, right, 'W');
    check('repeatDots: a right answer turns its dot green, every other keeps place and colour', [d1.length, d1.filter((x, i) => x !== d0[i]).length, d1.some((x, i) => x === 1 && d0[i] !== 1), M.takenOf(c4, right, 'W')], [d0.length, 1, true, 1]);
    const q2 = M.nextAsk(c4, right), wrongAt = M.answerChallenge(c4, right, q2, false, 3000, T0 + 9000).state, d2 = M.repeatDots(c4, wrongAt, 'W');
    check('repeatDots: a wrong one makes its dot red and adds a red one; the answered one stays green', [d2.length, d2.at(-1), d2.filter((x) => x === 1).length], [d0.length + 1, 0, 1]);
    check('repeatDots: a conquest has none (its dots stay red and green)', M.repeatDots(c4, M.startChallenge(c4, s4, { kind: 'tower', tower: 'N' }, T0, 'r10'), 'N'), null);
  }
  check('repeat: nothing due — done at once', M.startChallenge(cw, st, { kind: 'repeat', at: 'home', key: 'reg', due: new Map() }, T0, 'rep3').done, true);
}

/* == 12. 2026-12-27 — always a change of the question ============================================================================ */
{
  const mw = world([['T', [], 6], ['Z', [], 1]], { regions: [{ key: 'reg', parent: null, towers: ['T', 'Z'] }] }), cw = M.challengeWorldOf(mw);
  /* T/1 … T/5 known; how well: 3 the least (hours ago), then 1, the others fresh; T/0 is the only open question. */
  const recs = [ans('g/T/3', T0 - 120 * MIN, 1, 'rev'), ans('g/T/1', T0 - 60 * MIN, 1, 'rev'), ...[2, 4, 5].map((i) => ans(`g/T/${i}`, T0 - MIN - i, 1, 'rev'))];
  const st = M.buildModel(mw, recs, T0), base = M.startChallenge(cw, st, { kind: 'tower', tower: 'T' }, T0, 'chg');
  const Q = 'g/T/0', twice = (l) => l.some((x, i) => i > 0 && x === l[i - 1]);
  check('change: at the start only the one open question', [base.guardians.get('T').lights.map((l) => l.group), M.nextAsk(cw, base).group], [[Q], Q]);
  const run = (s0, knows, max = 60) => { let s = s0; const list = [], dots = []; for (let i = 0; i < max && !s.done; i += 1) { const a = M.nextAsk(cw, s); if (a === null) break; list.push(a.group); s = M.answerChallenge(cw, s, a, knows(a.group, i, list), 3000, T0 + (i + 1) * 1000).state; dots.push(s.guardians.get('T').lights.length); } return { s, list, dots }; };
  /* Four times wrong in a row at the guardian (as if nothing came in between): five red dots. */
  let five = base;
  for (let i = 0; i < 4; i += 1) five = M.answerChallenge(cw, five, { tower: 'T', group: Q }, false, 3000, T0 + i).state;
  check('change: four mistakes on it — five red dots', five.guardians.get('T').lights.length, 5);
  const r = run({ ...five, trail: [] }, () => true);
  check('change: five red dots, everything right: the question, another, the question, another, the question — all won', [r.list, r.dots, r.s.done], [[Q, 'g/T/3', Q, 'g/T/1', Q], [4, 3, 2, 1, 0], true]);
  const after = M.nextAsk(cw, five);
  check('change: right after a mistake another question comes, the least known one of his tower', [after.tower, after.group], ['T', 'g/T/3']);
  let n = 0;
  const slow = run(base, (g) => g !== Q || (n += 1) > 5);
  check('change: five times wrong, played as it comes: never the same twice in a row, all won', [twice(slow.list), slow.s.done, slow.list.filter((x) => x === Q).length > 5], [false, true, true]);
  const rnd = rng(7);
  const wild = run(base, () => rnd() < 0.6, 400);
  check('change: 60 of 100 right at random: never the same twice in a row, it ends', [twice(wild.list), wild.s.done], [false, true]);
  check('change: a question in between that was asked and not answered is still his (he left and came back)', M.stillAsks(cw, five, after), true);
  /* A repetition: only what was learnt before comes in between; a tower with one question: the same again (nothing else is there). */
  const rep = (tower, group, recs2) => { const s0 = M.buildModel(mw, recs2, T0), c0 = M.startChallenge(cw, s0, { kind: 'repeat', at: 'tower', key: tower, due: new Map([[tower, [group]]]) }, T0, 'rp'); return M.nextAsk(cw, M.answerChallenge(cw, c0, M.nextAsk(cw, c0), false, 3000, T0 + 1).state).group; };
  check('change: in a repetition only a question learnt before comes in between, never a new one; with none the same again', [rep('T', 'g/T/3', recs), rep('T', 'g/T/3', recs.slice(0, 1)), rep('Z', 'g/Z/0', [ans('g/Z/0', T0 - 60 * MIN, 1, 'rev')])], ['g/T/1', 'g/T/3', 'g/Z/0']);
  /* Another guardian with an open question goes first when his own tower has nothing else. */
  const two = M.startChallenge(cw, M.buildModel(mw, recs.slice(0, 1), T0), { kind: 'region', region: 'reg' }, T0, 'two');
  const z = M.answerChallenge(cw, M.preferGuardian(two, 'Z'), { tower: 'Z', group: 'g/Z/0' }, false, 3000, T0 + 1).state;
  check('change: a tower with a single question — somebody else of the round first', M.nextAsk(cw, z).tower, 'T');
}

/* == 13. The star of a round without a mistake ==================================================================================== */
{
  const mw = world([['A', [], 3], ['B', ['A'], 2]], { regions: [{ key: 'reg', parent: null, towers: ['A', 'B'] }] });
  const cw = M.challengeWorldOf(mw);
  let n = 0;
  const runs = (cs, towers, now) => M.flawlessRuns(cw, cs, towers, now, () => `r${n += 1}`, ['me']).map((r) => [r.place, r.cards, r.firstTry, r.afterCorrection, r.participants]);
  const all = play(cw, learner(mw), { kind: 'region', region: 'reg' }, () => true, { id: 'all' });
  check('star: everything right in the round — both towers fully won', runs(all.cs, all.cs.won, all.now), [['A', 3, 3, 0, ['me']], ['B', 2, 2, 0, ['me']]].sort((x, y) => all.cs.won.indexOf(x[0]) - all.cs.won.indexOf(y[0])));
  let missedOnce = false;
  const one = play(cw, learner(mw), { kind: 'region', region: 'reg' }, (a) => { if (a.group === 'g/B/1' && !missedOnce) { missedOnce = true; return false; } return true; }, { id: 'one' });
  check('star: one mistake at B, all won — only A has it', [one.cs.won.slice().sort(), runs(one.cs, one.cs.won, one.now).map((r) => r[0])], [['A', 'B'], ['A']]);
  /* Two of three known before (a path, a repetition): the round asks the third. */
  const before = [ans('g/A/0', T0 - 3 * MIN, 1, 'rev-1'), ans('g/A/1', T0 - 2 * MIN, 1, 'rev-1')];
  const rest = play(cw, learner(mw, before), { kind: 'tower', tower: 'A' }, () => true, { id: 'rest' });
  check('star: what was known before counts as right', [rest.asks.length, runs(rest.cs, rest.cs.won, rest.now).map((r) => r[0])], [1, ['A']]);
  /* A repetition: all right, but a question of the tower was never known — not yet; known, too — the star. */
  const rep = (known) => { const s0 = M.buildModel(mw, known.map((i) => ans(`g/A/${i}`, T0 - 10 * MIN + i, 1, 'rev-1')), T0); let cs = M.startChallenge(cw, s0, { kind: 'repeat', at: 'tower', key: 'A', due: new Map([['A', ['g/A/0']]]) }, T0, 'rp'); cs = M.answerChallenge(cw, cs, { tower: 'A', group: 'g/A/0' }, true, 3000, T0 + 1).state; return runs(cs, ['A'], T0 + 1).length; };
  check('star: a repetition without a mistake — only when every question of the tower is known', [rep([0, 1]), rep([0, 1, 2])], [0, 1]);
  /* A round from before: only its mark and its answers. */
  const cardsOf = (t) => mw.towers.get(t)?.groups.map((g) => `c/${g}`);
  const seen = (p, id) => { const who = learner(mw); play(cw, who, { kind: 'region', region: 'reg' }, p, { id }); return who; };
  const w1 = seen(() => true, 'x.1');
  missedOnce = false;
  const w2 = seen((a) => { if (a.group === 'g/B/1' && !missedOnce) { missedOnce = true; return false; } return true; }, 'x2');
  check('star: rounds from before — all right: both; one mistake at B: A; a mark without its answers: nothing', [
    [...M.flawlessBefore(M.gaveOf(w1.values), w1.answers, cardsOf)].sort(), [...M.flawlessBefore(M.gaveOf(w2.values), w2.answers, cardsOf)], [...M.flawlessBefore(M.gaveOf(w1.values), [], cardsOf)]], [['A', 'B'], ['A'], []]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
