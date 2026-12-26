/**
 * 2026-12-26 — THE DAY OF THE CHANGE: WHAT THE OLD RULES HAD WON (owner: "every tower that is won today stays won"). Pure.
 *
 * Until 2026-12-26 a tower was won by "fresh evidence" (2026-12-18), before that also by samples, derived towers, placement credits and
 * stored runs. From the learner's own moment on (`MEASURE_SINCE_KEY`, `world.ts`) only knowness counts (`evidence.ts`, `towers.ts`). This
 * file reads the answers and credits given BEFORE that moment by the old rules once more and says two things — nothing else reads them:
 * <code>
 *   level   per tower the highest level it had reached and not lost by a wrong answer — also one that had already faded (the old
 *           `peak`). The state machine of a tower starts with it (`towers.ts` TowerStart)
 *   seeds   per question group that was won WITHOUT an own right answer (a credit, a sample, a derived tower): like a right answer at
 *           the time of the old evidence with the interval the old rule had granted (until the review was due, at least a day). A
 *           placement credit held on the old map without end: it counts as given on the day of the change (a day: green then, below
 *           30 % after 12 days, gone after 111). So such a tower is not lost after 24 hours only because its questions were never
 *           asked. A tower gets as many known groups as the old rule had given it (its old share, at least enough for its level): the
 *           ones with an own answer first, then in the tower's order
 * </code>
 * The old rules, as they were (with every piece of evidence not taken back by a wrong answer; how fresh it was no longer matters):
 * <code>
 *   direct    1 when the latest counting answer is right and fits the attempts rule. An answer of a challenge run counted only for a
 *             tower whose guardian gave way in that run, up to that moment (`~gave.<run>.<tower>`); otherwise it was a trial
 *   sample    answers before the guardians' rules (`~rules.since`): 0.45 per right attack / placement answer for the whole tower, ≤ 0.9
 *   derived   answers before the guardians' rules: 0.9 × the share of the best tower that directly builds on it
 *   credit    a placement (`~placed.<tower>`) or stored runs: just enough for their level, also for a group answered wrongly before. A
 *             placement credit held its tower on the map whatever was answered there afterwards: the level stays, only the questions
 *             answered wrongly since get no seed. It does not hold above a tower with questions whose own credit was taken back (value
 *             0) and that was not won otherwise
 *   share     the mean over the groups; the level rules in order
 *   by cards  a base without levels showed a tower as conquered as long as enough of its cards were firm (100 %) by ALL answers, the
 *             own path and class votes included (`byCards`): what stood so at that moment stays won, too
 * </code>
 */

import { DEFAULT_SPACING, gradeOf, KNOWN, knownessAt, stateOf, type Spacing } from '../../knowness';
import { mergeMarks } from '../../variants';
import { challengeRunOf, CLOCK, COUNTING, DAY, type Classified, type Seed, type Source } from './evidence';
import { fitsAttempts, type Attempts, type LevelRuleIn } from './rules';

/**
 * A level reached without the answers of a tower — a placement credit (`~placed.<tower>`) or the level of stored runs
 * (`wmRuns.ts` levelOf). `fromWorld.ts` `creditsOf` reads them.
 */
export interface Credit {
  /** When it was given (ms); 0: a placement credit that was taken back. */
  readonly at: number;
  /** The level it stands for (1 … the world's levels; 0: taken back). */
  readonly level: number;
  readonly from: 'placed' | 'run';
}

/** The share a credit of `level` gives: the highest pct of the rules up to that level (all of them pass). */
export function creditShare(rules: readonly LevelRuleIn[], level: number): number {
  const l = Math.max(1, Math.min(rules.length, Math.round(level)));
  let pct = 0;
  for (let i = 0; i < l; i += 1) pct = Math.max(pct, rules[i]!.pct);
  return rules.length === 0 ? 1 : Math.min(1, pct / 100);
}

const SAMPLE_STEP = 0.45;
const SAMPLE_CAP = 0.9;
const DERIVED = 0.9;
const COVERED = 0.5;
const SAMPLED: ReadonlySet<Source> = new Set<Source>(['attack', 'placement']);

/** What is needed of the world (`ModelWorld` fits). */
interface LegacyWorld {
  /** Foundation first. */
  readonly towers: ReadonlyMap<string, { readonly groups: readonly string[]; readonly needs: readonly string[]; readonly builds: readonly string[] }>;
  readonly groups: ReadonlyMap<string, { readonly towers: readonly string[] }>;
  readonly rules: readonly LevelRuleIn[];
  readonly win: number;
}

export interface LegacyIn {
  /** The moment of the change (ms): only what was given before it is read here. */
  readonly since: number;
  /** The learner's cut-over to the guardians' rules (`~rules.since`): answers before it sample and derive. */
  readonly guardians: number;
  /** Run → tower → when its guardian gave way (`gaveOf`). */
  readonly gave?: ReadonlyMap<string, ReadonlyMap<string, number>>;
  readonly credits?: ReadonlyMap<string, readonly Credit[]>;
  /** A base without levels, and the learner's spacing its cards were read with (see the header). */
  readonly byCards?: boolean;
  readonly spacing?: Spacing;
}

export interface Legacy {
  /** Tower → the level it had reached (only towers with one). */
  readonly levels: ReadonlyMap<string, number>;
  readonly seeds: ReadonlyMap<string, readonly Seed[]>;
}

/** A piece of old evidence and until when the old rule held it. */
interface Piece { readonly tries: number; readonly at: number; readonly until: number }
interface OldGroup { readonly wrongAt: number; readonly direct: Piece | null; readonly sample: Piece | null; readonly derives: Piece | null; readonly due: number; readonly firm: Seed | null }
const NOTHING: OldGroup = { wrongAt: 0, direct: null, sample: null, derives: null, due: 0, firm: null };

const older = (a: Classified, b: Classified): number => a.at - b.at || (a.covered === true ? 0 : 1) - (b.covered === true ? 0 : 1) || a.correctness - b.correctness;

function oldGroup(list: readonly Classified[], towers: readonly string[], i: LegacyIn): OldGroup {
  const before = list.filter((a) => Number.isFinite(a.at) && a.at < i.since).sort(older);
  if (before.length === 0) return NOTHING;
  const clock = before.filter((a) => CLOCK.has(a.source) && a.covered !== true);
  const marks = clock.length === 0 ? [] : mergeMarks([clock.map((a) => ({ at: a.at, correctness: a.correctness }))]);
  const st = stateOf(marks, DEFAULT_SPACING);
  const due = st === null ? 0 : st.at + st.interval;
  const all = i.byCards === true ? before.filter((a) => a.covered !== true).map((a) => ({ at: a.at, correctness: a.correctness })) : [];
  const card = all.length === 0 ? null : stateOf(mergeMarks([all]), i.spacing ?? DEFAULT_SPACING);
  const firm = card !== null && knownessAt(card, i.since) >= KNOWN ? { at: card.at, interval: Math.max(DAY, card.interval) } : null;
  const wonIn = (a: Classified): boolean => { const m = i.gave?.get(challengeRunOf(a.via) ?? ''); return m !== undefined && towers.some((t) => (m.get(t) ?? -Infinity) >= a.at); };
  const piece = (a: Classified, tries: number): Piece => ({ tries, at: a.at, until: Math.max(due, a.at + (a.covered === true ? COVERED * DAY : DAY)) });
  let wrongAt = 0, wrongVia: string | null = null, wrongRun = 0;
  let direct: Piece | null = null, sample: Piece | null = null, derives: Piece | null = null;
  for (const a of before) {
    if (!COUNTING.has(a.source) || (a.source === 'challenge' && !wonIn(a))) continue;
    const ok = gradeOf(a.correctness) === 'correct';
    if (a.covered === true) { if (ok) { direct = piece(a, 1); wrongAt = 0; } continue; }
    if (!ok) { wrongAt = a.at; direct = null; sample = null; derives = null; wrongRun = wrongVia === a.via ? wrongRun + 1 : 1; wrongVia = a.via; continue; }
    direct = piece(a, a.source === 'challenge' ? 1 : 1 + (wrongVia === a.via ? wrongRun : 0));
    wrongAt = 0; wrongRun = 0; wrongVia = null;
    if (a.at < i.guardians) { derives = direct; if (SAMPLED.has(a.source)) sample = direct; }
  }
  return { wrongAt, direct, sample, derives, due, firm };
}

const sampleOf = (gs: readonly OldGroup[], a: Attempts): number => Math.min(SAMPLE_CAP, SAMPLE_STEP * gs.filter((g) => g.sample !== null && fitsAttempts(g.sample.tries, a)).length);
const latest = (ps: readonly (Piece | null)[]): Piece | null => ps.reduce<Piece | null>((b, p) => (p !== null && (b === null || p.until > b.until) ? p : b), null);

/** What a tower's dependant gives it (its answers before the guardians' rules only). */
function derivedOf(gs: readonly OldGroup[], a: Attempts): number {
  if (gs.length === 0) return 0;
  const s = sampleOf(gs, a);
  return gs.reduce((n, g) => n + (g.wrongAt > 0 ? 0 : Math.max(g.derives !== null && fitsAttempts(g.derives.tries, a) ? 1 : 0, s)), 0) / gs.length;
}

/** The old credit of a group (0: none, or answered wrongly after it), and which. */
function creditOf(credits: readonly Credit[], rules: readonly LevelRuleIn[], g: OldGroup): { readonly share: number; readonly credit: Credit | null } {
  let share = 0, credit: Credit | null = null;
  for (const c of credits) { const s = creditShare(rules, c.level); if (s > share && !(g.wrongAt > c.at)) { share = s; credit = c; } }
  return { share, credit };
}

const usable = (credits: readonly Credit[] | undefined): Credit[] => (credits ?? []).filter((c) => Number.isFinite(c.at) && c.at > 0 && Number.isFinite(c.level) && c.level >= 1);

/**
 * What the old rules had won before `i.since`, and the seeds. A placement credit given later still counts (the test asks a few
 * questions for a whole tower): it seeds its tower the same way, and the tower is won by that knowness.
 */
export function legacyOf(world: LegacyWorld, lists: ReadonlyMap<string, readonly Classified[]>, i: LegacyIn): Legacy {
  const { rules } = world;
  const old = new Map<string, OldGroup>();
  for (const [g, list] of lists) { const o = oldGroup(list, world.groups.get(g)?.towers ?? [], i); if (o !== NOTHING) old.set(g, o); }
  const levels = new Map<string, number>();
  const seeds = new Map<string, Seed[]>();
  const sow = (g: string, s: Seed) => { const l = seeds.get(g); if (l === undefined) seeds.set(g, [s]); else l.push(s); };
  /* As many known groups as the share says, at least those the level needs: the ones with an own right answer count first, the others
     get a seed in the tower's order. */
  const sowTower = (groups: readonly string[], level: number, share: number, own: (g: string) => boolean, seedOf: (g: string) => Seed | null) => {
    const enough = Math.max(Math.ceil(creditShare(rules, level) * groups.length - 1e-9), Math.floor(share * groups.length + 1e-9));
    let left = enough - groups.filter(own).length;
    for (const g of groups) { if (left <= 0) break; if (own(g)) continue; const s = seedOf(g); if (s !== null) { sow(g, s); left -= 1; } }
  };
  /* Towers whose credit was taken back, and those above them that stood on credits only. */
  const off = new Set<string>();
  for (const [id, t] of world.towers) {
    /* A tower without questions was always open: it passes nothing on. */
    if (t.groups.length === 0) continue;
    const all = i.credits?.get(id) ?? [];
    const back = all.some((c) => c.from === 'placed' && c.at <= 0) || t.needs.some((n) => off.has(n) && (levels.get(n) ?? 0) < world.win);
    if (back) off.add(id);
    const credits = usable(all).filter((c) => !back || c.from !== 'placed');
    const later = credits.filter((c) => c.from === 'placed' && c.at >= i.since);
    for (const c of later) sowTower(t.groups, c.level, 0, () => false, () => ({ at: c.at, interval: DAY }));
    const given = credits.filter((c) => c.at < i.since);
    const deps = t.builds.map((b) => (world.towers.get(b)?.groups ?? []).map((g) => old.get(g) ?? NOTHING)).filter((d) => d.some((g) => g.derives !== null));
    const gs = t.groups.map((g) => old.get(g) ?? NOTHING);
    if (given.length === 0 && deps.length === 0 && gs.every((g) => g === NOTHING)) continue;
    const shareAt = (a: Attempts): number => {
      const floor = Math.max(sampleOf(gs, a), DERIVED * Math.max(0, ...deps.map((d) => derivedOf(d, a))));
      return gs.reduce((n, g) => n + Math.max(creditOf(given, rules, g).share, g.wrongAt > 0 ? 0 : Math.max(g.direct !== null && fitsAttempts(g.direct.tries, a) ? 1 : 0, floor)), 0) / gs.length;
    };
    let level = 0, share = 0;
    for (const r of rules) { const s = shareAt(r.attempts); if (s * 100 < r.pct - 1e-9) break; level += 1; share = s; }
    const firm = gs.filter((g) => g.firm !== null).length / gs.length;
    if (level === 0 && firm * 100 >= rules[0]!.pct - 1e-9 && firm > 0) { level = 1; share = firm; }
    /* 2026-12-26 (review) — the map held a placed tower whatever was answered after the placement. */
    const placed = given.reduce((n, c) => (c.from === 'placed' ? Math.max(n, Math.min(rules.length, c.level)) : n), 0);
    if (level < placed) { level = placed; share = creditShare(rules, placed); }
    if (level === 0) continue;
    levels.set(id, level);
    if (level < world.win) continue;
    /* The seeds: a credit, else its firm card, else the tower's sample, else the best tower built on it. */
    const attempts = rules[level - 1]!.attempts;
    const sample = latest(gs.map((g) => g.sample));
    const dep = deps.slice().sort((a, b) => derivedOf(b, attempts) - derivedOf(a, attempts))[0];
    const derived = dep === undefined ? null : latest(dep.map((g) => g.derives ?? g.sample));
    const at = new Map(t.groups.map((g, k) => [g, gs[k]!] as const));
    sowTower(t.groups, level, share, (g) => at.get(g)!.direct !== null, (g) => {
      const o = at.get(g)!;
      const c = creditOf(given, rules, o).credit;
      if (c !== null) return c.from === 'placed' ? { at: i.since, interval: DAY } : { at: c.at, interval: Math.max(DAY, o.due - c.at) };
      if (o.firm !== null) return o.firm;
      const p = o.wrongAt > 0 ? null : sample ?? derived;
      return p === null ? null : { at: p.at, interval: Math.max(DAY, p.until - p.at) };
    });
  }
  return { levels, seeds };
}
