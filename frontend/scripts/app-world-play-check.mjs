/**
 * 2026-12-18 — THE PLAY SIDE OF THE WORLD MODEL (`worldmap/play/playModel.ts`: ModelKeeper, readRegions, the laboratories' states
 *   (`fortressStates`, the old name kept: WB-RUIN-2), groupCards)
 * on the Chemia-shaped synthetic fixture (86 towers, 3 regions, 11 subregions), with and without mapHints:
 *   1. the keeper: one build, then only new answers applied; equals a full rebuild; a removed answer → a rebuild; advance fades
 *   2. readings: every region at every level, the three parts sum to 1, attackable = unconquered towers whose prerequisites hold,
 *      first entry asks the self-rating (until something is met or a rating is stored)
 *   3. ranks with wobble: the held rank stays, `write` stores the start, the grace period drops it; names: the world's own, else null
 *   4. training and situations: derived from the same state (≤ 3, one per kind), training foundation first
 *   5. laboratories: the region of a lab = the lowest holding all its towers; state open/solved per region; 2026-12-23 (C.8) by
 *      stage (`labRegionStates`): Meister only with the region's laboratories finished
 *   6. groups → cards
 *
 *   node scripts/app-world-play-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-play-'));
const W = 'src/app/cogita/worldmap/';
const entries = { p: `${W}play/playModel.ts`, m: `${W}model/index.ts`, fx: `${W}wmFixtures.ts`, graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, rg: `${W}regions/rgBuild.ts`, hints: `${W}regions/rgHints.ts` };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [P, M, F, G, L, RG, H] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, cond, info = '') => check(info === '' ? name : `${name} (${info})`, !!cond, true);

const DAY = 86_400_000;
const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 1, 10);
const RANKS = { thresholds: [25, 60, 90], names: {}, graceDays: 7, core: [] };

function chemia(hints) {
  const c = F.chemiaShaped({ hints });
  const world = G.readWorld(c.world);
  const lines = L.linesOf(world, c.world.flows);
  const map = RG.regionMapOf(RG.rgInputOf(world, () => undefined, hints ? H.readMapHints(c.mapHints) : H.NO_HINTS));
  const cards = c.world.cards.map((x) => ({ key: x.key }));
  const mw = M.buildModelWorld(M.modelInputOf({ world, lines, cards, map }));
  return { c, world, map, mw, cards };
}
/* Every right answer of a tower (one per group) at `at`, by review. */
const allRight = (mw, tower, at, via = 'rev') => mw.towers.get(tower).groups.map((g, i) => ({ key: `c/${g}`, group: g, at: at + i * 1000, correctness: 1, via }));
const cardKeys = (mw) => new Map([...mw.cardGroup]);
const answerMap = (list) => new Map(list.map((a, i) => [`a${i}`, { key: a.key, at: a.at, correctness: a.correctness, via: a.via }]));
/* The fixture's cards are `q/<tower>/<n>`: answers by card key. */
const byCard = (mw, tower, at, via = 'rev') => [...mw.cardGroup].filter(([, g]) => mw.towers.get(tower).groups.includes(g)).map(([key], i) => ({ key, at: at + i * 1000, correctness: 1, via }));

for (const hints of [false, true]) {
  const tag = hints ? 'hints' : 'no hints';
  const { mw } = chemia(hints);
  const tops = mw.regions.get(M.ROOT).children;
  check(`${tag}: 86 towers, 3 top regions, 11 subregions`, [mw.towers.size, tops.length, tops.reduce((n, k) => n + mw.regions.get(k).children.length, 0)], [86, 3, 11]);

  /* -- 1. the keeper -------------------------------------------------------------------------------------------------------- */
  const keeper = new P.ModelKeeper(mw, {});
  const first = mw.regions.get(mw.regions.get(M.ROOT).children[0]).children[0];
  const towersOfFirst = mw.regions.get(first).towers;
  const t0 = towersOfFirst[0];
  const s0 = keeper.sync(new Map(), T0);
  check(`${tag}: keeper builds once for no answers`, [keeper.builds, keeper.applied, s0.regions.get(M.ROOT).conquered], [1, 0, 0]);
  let list = byCard(mw, t0, T0);
  const s1 = keeper.sync(answerMap(list), T0 + MIN);
  check(`${tag}: keeper applies only the new answers (no rebuild)`, [keeper.builds, keeper.applied, s1.towers.get(t0).conquered], [1, list.length, true]);
  const rebuilt = M.buildModel(mw, list.map((a, i) => ({ key: a.key, at: a.at, correctness: 1, via: a.via })), T0 + MIN);
  check(`${tag}: incremental = full rebuild (towers, regions)`, [[...s1.towers].map(([k, v]) => [k, v.level, v.conquered]), [...s1.regions].map(([k, v]) => [k, v.conquered, v.met])],
    [[...rebuilt.towers].map(([k, v]) => [k, v.level, v.conquered]), [...rebuilt.regions].map(([k, v]) => [k, v.conquered, v.met])]);
  const same = keeper.sync(answerMap(list), T0 + MIN);
  check(`${tag}: nothing new → the same state object`, same === s1, true);
  const s2 = keeper.sync(answerMap(list.slice(0, 1)), T0 + 2 * MIN);
  check(`${tag}: a removed answer rebuilds`, [keeper.builds, s2.towers.get(t0).conquered], [2, false]);
  const faded = keeper.sync(answerMap(list), T0 + 2 * MIN);
  const later = keeper.sync(answerMap(list), T0 + 40 * DAY);
  check(`${tag}: advance past validUntil fades the tower (conquered → odkryte)`, [faded.towers.get(t0).conquered, later.towers.get(t0).conquered, later.towers.get(t0).faded], [true, false, true]);

  /* -- 2. readings ---------------------------------------------------------------------------------------------------------- */
  const keep2 = new P.ModelKeeper(mw, {});
  const empty = keep2.sync(new Map(), T0);
  const read0 = (st, values = {}, now = T0, extra = {}) => P.readRegions({ world: mw, state: st, ranks: RANKS, values, now, lang: 'pl', ...extra });
  const r0 = read0(empty);
  check(`${tag}: a reading per region at every level (root + 3 + 11)`, r0.size, 15);
  truth(`${tag}: the three parts sum to 1 everywhere`, [...r0.values()].every((r) => Math.abs(r.parts.never + r.parts.met + r.parts.conquered - 1) < 1e-9));
  check(`${tag}: nothing known → all nieodkryte, rank 1, none wobbling`, [r0.get(M.ROOT).parts.never, r0.get(M.ROOT).rank, [...r0.values()].some((r) => r.wobbling)], [1, 1, false]);
  const ready = M.attackableIn(mw, empty, M.ROOT);
  const roots = [...mw.towers.values()].filter((t) => t.needs.length === 0).length;
  check(`${tag}: attackable = unconquered towers whose prerequisites are conquered`, [r0.get(M.ROOT).attackable, ready.length], [roots, roots]);
  truth(`${tag}: every region asks the self-rating at the first entry`, [...r0.values()].every((r) => r.asksSelf && r.self === null));
  const withSelf = read0(empty, { [`~self.${first}`]: 2 });
  check(`${tag}: a stored self-rating is read and stops the asking`, [withSelf.get(first).self, withSelf.get(first).asksSelf, withSelf.get(tops[1]).asksSelf], ['some', false, true]);
  /* Conquer one whole subregion. */
  let all = [];
  for (const id of towersOfFirst) all = all.concat(byCard(mw, id, T0 + all.length * 10));
  const sub = new P.ModelKeeper(mw, {}).sync(answerMap(all), T0 + MIN);
  const r1 = read0(sub, {}, T0 + MIN);
  check(`${tag}: a conquered subregion: share 1, all opanowane, nothing left to attack in it`, [r1.get(first).share, r1.get(first).parts.conquered, r1.get(first).attackable, r1.get(first).conqueredTowers === r1.get(first).towers], [1, 1, 0, true]);
  truth(`${tag}: its parent and the world have a share between 0 and 1, and rank >= 1`, r1.get(M.ROOT).share > 0 && r1.get(M.ROOT).share < 1);
  truth(`${tag}: the first entry is over where something is met (self-rating no longer asked); others still ask`, !r1.get(first).asksSelf && r1.get(tops[1]) !== undefined);

  /* -- 3. rank, wobble, names ---------------------------------------------------------------------------------------------- */
  const wob = read0(empty, { [`~rank.${first}`]: 3 });
  check(`${tag}: a held rank 3 over computed 1 wobbles: shown 3, write stores the start`, [wob.get(first).rank, wob.get(first).computed, wob.get(first).wobbling, Object.keys(wob.get(first).view.write ?? {})], [3, 1, true, [`~rank.${first}.since`]]);
  check(`${tag}: writesOf merges the writes of all regions`, Object.keys(P.writesOf(wob) ?? {}), [`~rank.${first}.since`]);
  const during = read0(empty, { [`~rank.${first}`]: 3, [`~rank.${first}.since`]: T0 - 3 * DAY });
  check(`${tag}: during the grace period: still wobbling, dropsAt = since + 7 days, nothing to write`, [during.get(first).wobbling, during.get(first).dropsAt, during.get(first).view.write], [true, T0 - 3 * DAY + 7 * DAY, null]);
  const after = read0(empty, { [`~rank.${first}`]: 3, [`~rank.${first}.since`]: T0 - 8 * DAY });
  check(`${tag}: after a week it drops to the computed rank and writes it`, [after.get(first).rank, after.get(first).wobbling, after.get(first).view.write], [1, false, { [`~rank.${first}`]: 1, [`~rank.${first}.since`]: 0 }]);
  check(`${tag}: no write without a held rank at rank 1`, P.writesOf(r0), null);
  const named = P.readRegions({ world: mw, state: empty, ranks: { ...RANKS, names: { pl: ['Rekrut', 'Łącznik', 'Żołnierz', 'Dowódca'] } }, values: {}, now: T0, lang: 'pl' });
  const namedEn = P.readRegions({ world: mw, state: empty, ranks: { ...RANKS, names: { pl: ['Rekrut', 'Łącznik', 'Żołnierz', 'Dowódca'] } }, values: {}, now: T0, lang: 'en' });
  check(`${tag}: the world's own rank name in its language; others: null (the default key is used)`, [named.get(first).rankName, namedEn.get(first).rankName, r0.get(first).rankName], ['Rekrut', null, null]);

  /* -- 4. training, situations ----------------------------------------------------------------------------------------------- */
  const tr = M.trainingOf(mw, empty, r0.get(first).detail);
  truth(`${tag}: training of a fresh subregion names towers, foundation first`, tr.towers.length > 0 && tr.towers.every((id, i) => i === 0 || mw.towers.get(tr.towers[i - 1]).depth <= mw.towers.get(id).depth), tr.towers.join(','));
  const sit = M.situationsOf({ world: mw, state: sub, at: null, now: T0 + MIN, rank: (k) => r1.get(k)?.view ?? null });
  truth(`${tag}: situations: at most 3, one per kind, ready names a region with attackable towers`, sit.length <= 3 && new Set(sit.map((s) => s.kind)).size === sit.length && sit.every((s) => s.kind !== 'ready' || r1.get(s.region).attackable === s.towers.length), sit.map((s) => s.kind).join(','));
  const stale = new P.ModelKeeper(mw, {});
  stale.sync(answerMap(all), T0 + MIN);
  const fading = stale.sync(answerMap(all), T0 + DAY + 20 * MIN);
  const rf = read0(fading, {}, T0 + DAY + 20 * MIN);
  truth(`${tag}: a fading tower shows in the reading and in the defence situation`, rf.get(first).fading > 0 || M.fadingIn(mw, fading, first, T0 + 25 * DAY).length > 0);

  /* -- 5. laboratories ----------------------------------------------------------------------------------------------------- */
  const a = mw.regions.get(first).towers, b = mw.regions.get(tops[1]).towers;
  const labIn = { id: 'ws/in', needs: [a[0], a[1]], tasks: [{ id: 't1', groups: [mw.towers.get(a[0]).groups[0]] }] };
  const labAcross = { id: 'ws/across', needs: [a[0], b[0]], tasks: [{ id: 't1', groups: [mw.towers.get(b[0]).groups[0]] }] };
  check(`${tag}: a lab's region = the lowest region holding all its towers`, [P.fortressRegion(mw, labIn), P.fortressRegion(mw, labAcross), P.fortressRegion(mw, { id: 'x', needs: [], tasks: [] })], [mw.towers.get(a[0]).path.filter((k) => mw.towers.get(a[1]).path.includes(k)).pop(), M.ROOT, M.ROOT]);
  const fs = P.fortressStates(mw, empty, [labIn, labAcross]);
  check(`${tag}: laboratory states per region: open while unsolved`, [...fs.byRegion].map(([k, v]) => v).sort(), ['open', 'open']);
  const withFort = P.readRegions({ world: mw, state: empty, ranks: RANKS, values: {}, now: T0, lang: 'pl', fortress: fs.byRegion });
  check(`${tag}: the reading carries the region's laboratory state, others 'none'`, [withFort.get(M.ROOT).fortress, withFort.get(tops[2]).fortress], ['open', 'none']);
  /* 2026-12-23 (order C.8) — the laboratories' stages decide it: Meister asks that the region's laboratories stand finished (stage 10) */
  const inRegion = P.fortressRegion(mw, labIn);
  const byStage = (sIn, sAcross) => P.labRegionStates(mw, [{ id: 'ws/in', needs: labIn.needs, stage: sIn }, { id: 'ws/across', needs: labAcross.needs, stage: sAcross }]);
  check(`${tag}: laboratories by stage: 10 → solved, below → open, each in its own region`, [byStage(10, 9).get(inRegion), byStage(10, 9).get(M.ROOT), byStage(9, 10).get(inRegion), byStage(10, 10).get(M.ROOT)], ['solved', 'open', 'open', 'solved']);
  const meister = (stage) => read0(sub, {}, T0 + MIN, { fortress: P.labRegionStates(mw, [{ id: 'ws/here', needs: [towersOfFirst[0]], stage }]) }).get(first).rank;
  check(`${tag}: Meister of a conquered subregion: its laboratory at 9 keeps it at Kenner, at 10 it is Meister; without one it needs none`, [meister(9), meister(10), r1.get(first).rank], [3, 4, 4]);

  /* -- 6. groups → cards ---------------------------------------------------------------------------------------------------- */
  const gc = P.groupCards([{ key: 'a' }, { key: 'b', group: 'g1' }, { key: 'c', group: 'g1' }]);
  check(`${tag}: groupCards: variants share a group, a card without a group is its own`, [...gc].map(([k, v]) => [k, v.map((c) => c.key)]), [['a', ['a']], ['g1', ['b', 'c']]]);
}

console.log(`${passed}/${passed + failed} passed`);
process.exit(failed === 0 ? 0 : 1);
