/**
 * 2026-12-26 — THE STORED MARKS OF WON TOWERS (owner: "nobody may lose anything: no won tower"; "it falls only when all groups are below
 * 10 %"). Pure: what is to be written, never the writing (only `play/useWorldModel.ts` writes, all of it at once).
 *
 * A tower is computed from the answers and the world as they are TODAY. So a question added, removed, moved or suspended, other levels, a
 * late wrong answer of another device or another spacing could take away a tower that was won. Against that a learner value of the kind the
 * arena already uses (older clients keep and merge it, `learn.ts` withChanges): `~gave.<run>.<tower>` = a moment (ms). The runs:
 * <code>
 *   w<level>      the host saw the tower won, with this level — once per win, and once for each tower found won without a mark. Only when
 *                 one of its questions is known: a tower that only has its 24 hours (the day of the change) gets none
 *   f             the host saw it fallen. It takes the place of the marks above: they win the tower nowhere again
 *   k<level>-<t>  the spacing changed: what was won until then holds at least 24 hours, like on the day of the change (`keptMarks`). After
 *                 that day a `w` takes its place, when the tower still stands
 *   …-<t>         the same with the moment in base 36, when the short name is taken (the earliest moment of a name stays everywhere, so a
 *                 name is never used twice)
 * </code>
 * SET ANEW (`refresh`: when the map opens, at most once an hour, and with every other write): when one of its questions sank below 10 % since
 * the mark. Else a tower that a single repeated question holds would still be lost with that question: by the others alone it fell long ago.
 *
 * A PART OF THE WORLD on the screen (the sub-world of a class, a world loaded in parts) sees less than there is: a question known through one
 * outside looks unknown there. It only adds marks for won towers that have none; it never ends or replaces one, nor stores the spacing.
 *
 * One value per tower: a new one deletes the older ones of the host (`null`). The marks of the arena stay as they are. What a mark does to
 * the tower: `towers.ts` (`TowerMark`).
 *
 * WHAT ANOTHER WORLD PROVED HERE (2026-12-26, documentation/COGITA-WORLDS.md 4c) stays between the learner and their picture. The learner
 * values go to the area of a class, too: a mark, a rank or a chapter that the answers of this world do not explain would tell its teacher that
 * something was answered in another one. So only what this world says BY ITSELF is stored (`byItself`, `toStore`); the rest is computed anew
 * from the proofs, which lie in the picture (only the learner opens it). A tower is seen fallen only when it fell with the proofs, too — so
 * nothing is ended before the other worlds were asked (`ends`): the map knows the learner a moment earlier than what they say.
 *
 * THE SPACING a learner's towers were last computed with is one value more, `~spacing.used` (`spacingSign`: both numbers in one). When it
 * differs, the towers are computed once with the old spacing (`keptMarks`).
 */

import type { Spacing } from '../../knowness';
import { DAY, type AnswerIn, type GroupState } from './evidence';
import { markOf, type TowerMark } from './towers';
import { CHAPTER_PREFIX } from './chapters';
import { applyGave, applyProven, buildModel, GAVE_PREFIX, gaveKey, gaveOf, leaningOn, type Gave, type ModelOptions, type ModelState, type ModelWorld } from './world';

/** What to write: a number, or `null` to delete (only marks of the host are ever deleted). */
export type MarkWrites = Readonly<Record<string, number | null>>;

interface Stored extends TowerMark { readonly key: string }

function storedMarks(values: Readonly<Record<string, number>>): Map<string, Stored[]> {
  const out = new Map<string, Stored[]>();
  for (const [run, towers] of gaveOf(values)) for (const [t, at] of towers) { const m = { ...markOf(run, at), key: `${GAVE_PREFIX}${run}.${t}` }, l = out.get(t); if (l === undefined) out.set(t, [m]); else l.push(m); }
  return out;
}

/** Was this group known after `from` and then no more (sunk below 10 %, or answered wrongly) until `to`? */
function sankWithin(g: GroupState | undefined, from: number, to: number): boolean {
  const trail = g?.trail ?? [];
  for (let k = trail.length - 1; k >= 0; k -= 1) {
    const h = trail[k]!, next = trail[k + 1];
    if (h.knownUntil <= h.at) { if (h.at <= from) return false; continue; }
    const end = next === undefined || h.knownUntil < next.at ? h.knownUntil : next.knownUntil > next.at ? Infinity : next.at;
    if (end > from && end <= to) return true;
    if (h.at <= from) return false;
  }
  return false;
}

/** This world by itself, without what others prove here (header). */
export interface ByItself { readonly state: ModelState; /** Towers with a question another world proves. */ readonly leaning: ReadonlySet<string> }
/** `null`: nothing is proved here from outside. `gave`: the marks that are stored (without those only held in this tab). */
export function byItself(world: ModelWorld, state: ModelState, gave: Gave | undefined): ByItself | null {
  if (state.options.proven === undefined || state.options.proven.size === 0) return null;
  const leaning = leaningOn(world, state);
  if (leaning.size === 0) return null;
  const bare = applyProven(world, state, undefined);
  return { state: gave === undefined ? bare : applyGave(world, bare, gave), leaning };
}
/** What of `changes` may be stored: no win of a tower and no conquest of a region that this world by itself does not show. */
export function toStore(world: ModelWorld, alone: ByItself | null, changes: MarkWrites): MarkWrites {
  if (alone === null) return changes;
  const kept = (tower: string): boolean => !alone.leaning.has(tower) || alone.state.towers.get(tower)?.phase === 'won';
  return Object.fromEntries(Object.entries(changes).filter(([key, v]) => {
    if (v === null) return true;
    if (key.startsWith(CHAPTER_PREFIX)) return (world.regions.get(key.slice(CHAPTER_PREFIX.length))?.towers ?? []).every(kept);
    if (!key.startsWith(GAVE_PREFIX)) return true;
    const dot = key.indexOf('.', GAVE_PREFIX.length);
    return markOf(key.slice(GAVE_PREFIX.length, dot), v).kind === 'fell' || kept(key.slice(dot + 1));
  }));
}

/** The marks this state asks for: usually none. After they are stored, the same state asks for none. `refresh`: see the header. */
export function marksDue(world: ModelWorld, state: ModelState, values: Readonly<Record<string, number>>, refresh = true, alone: ByItself | null = null, ends = true): MarkWrites {
  const due = marksIn(world, state, values, false, alone, ends);
  return refresh || Object.keys(due).length > 0 ? marksIn(world, state, values, true, alone, ends) : due;
}

function marksIn(world: ModelWorld, state: ModelState, values: Readonly<Record<string, number>>, refresh: boolean, alone: ByItself | null, ends = true): MarkWrites {
  const out: Record<string, number | null> = {};
  const stored = storedMarks(values);
  const since = state.options.since ?? -Infinity;
  const now = Math.floor(state.now);
  for (const id of world.order) {
    const shown = state.towers.get(id)!;
    if (shown.groups === 0 || shown.phase === 'never' || (!ends && shown.phase !== 'won')) continue;
    /* Won with the help of another world: only what this one says by itself (header). */
    const t = shown.phase === 'won' && alone !== null && alone.leaning.has(id) ? alone.state.towers.get(id)! : shown;
    if (t !== shown && t.phase !== 'won') continue;
    const had = stored.get(id) ?? [];
    let run: string, at: number;
    if (t.phase === 'won') {
      /* Held by its 24 hours or by its mark alone: nothing to add. */
      if (t.known === 0) continue;
      const wonAt = t.wonAt ?? 0;
      const mark = had.reduce<Stored | null>((n, m) => (m.kind !== 'fell' && m.at >= wonAt && m.at >= since && (m.kind !== 'kept' || now < m.at + DAY) && (n === null || m.at > n.at) ? m : n), null);
      if (mark !== null && !(refresh && now > mark.at && world.towers.get(id)!.groups.some((g) => sankWithin((t === shown ? state : alone!.state).groups.get(g), mark.at, now)))) continue;
      run = `w${Math.min(9, t.level)}`; at = Math.max(now, Math.ceil(wonAt));
    } else {
      /* Only what could win it again needs an end. */
      const last = had.filter((m) => m.kind !== 'fell' && (m.kind !== 'gave' || m.at >= since)).reduce((n, m) => Math.max(n, m.at), -Infinity);
      if (last === -Infinity || had.some((m) => m.kind === 'fell' && m.at >= last)) continue;
      run = 'f'; at = Math.max(now, last);
    }
    const name = gaveKey(run, id);
    out[values[name] === undefined ? name : gaveKey(`${run}-${at.toString(36)}`, id)] = at;
    for (const m of had) if (m.kind !== 'gave' && m.at <= at && out[m.key] === undefined) out[m.key] = null;
  }
  return out;
}

/* -- The spacing ----------------------------------------------------------------------------------------------------------------- */

export const SPACING_USED_KEY = '~spacing.used';
const MINUTE = 60_000, STEP = 100_000_001;

/** Both numbers in one: minutes of the first interval, growth to the hundredth (`spacing.ts` keeps them within 100 years and × 1 000 000). */
export const spacingSign = (sp: Spacing): number => Math.max(1, Math.round(sp.first / MINUTE)) * STEP + Math.max(0, Math.min(STEP - 1, Math.round(sp.growth * 100)));
export const spacingOfSign = (sign: number): Spacing => ({ first: Math.floor(sign / STEP) * MINUTE, growth: (sign % STEP) / 100 });

/** The spacing these towers were computed with until now, when it was another one (`null`: the same, or none is stored). */
export function spacingBefore(values: Readonly<Record<string, number>> | undefined, sp: Spacing): Spacing | null {
  const v = values?.[SPACING_USED_KEY];
  return typeof v !== 'number' || !Number.isFinite(v) || v < STEP || v === spacingSign(sp) ? null : spacingOfSign(v);
}

/**
 * THE SPACING CHANGED: the towers won now by the old one (`before`) that the new one would take away, lower, or let fall within a day while
 * the old one held them longer. Marks for them, at `now`.
 */
export function keptMarks(world: ModelWorld, answers: Iterable<AnswerIn>, now: number, options: ModelOptions, before: Spacing): Readonly<Record<string, number>> {
  const list = [...answers];
  const was = buildModel(world, list, now, { ...options, spacing: before }), is = buildModel(world, list, now, options);
  const out: Record<string, number> = {};
  const at = Math.floor(now);
  for (const id of world.order) {
    const a = was.towers.get(id)!, b = is.towers.get(id)!;
    if (a.phase !== 'won' || a.groups === 0) continue;
    const soon = b.fallsAt !== null && b.fallsAt < now + DAY && (a.fallsAt === null || a.fallsAt > b.fallsAt);
    if (b.phase !== 'won' || b.level < a.level || soon) out[gaveKey(`k${Math.min(9, a.level)}-${at.toString(36)}`, id)] = at;
  }
  return out;
}

/**
 * EVERYTHING THE OPEN MAP STORES ABOUT ITS TOWERS NOW, for one write (empty: nothing): the sign of the spacing when it is new, the marks it
 * asks for (`held`, already in `state`), and the marks that are due.
 */
export function towerWrites(i: {
  readonly world: ModelWorld; readonly state: ModelState; readonly values: Readonly<Record<string, number>>;
  readonly sign: number | null; readonly held: Readonly<Record<string, number>> | null; readonly refresh: boolean;
  /** Only a part of the world is shown (header). */
  readonly part?: boolean;
  /** This world by itself, when another one proves something here (`byItself`). */
  readonly alone?: ByItself | null;
  /** What was seen fallen may be ended (default); `false`: other worlds may still hold it, they are being asked. */
  readonly ends?: boolean;
}): MarkWrites {
  if (i.part === true) {
    const has = storedMarks(i.values);
    return Object.fromEntries(Object.entries(marksIn(i.world, i.state, i.values, false, i.alone ?? null)).filter(([k]) => !has.has(k.slice(k.indexOf('.', GAVE_PREFIX.length) + 1))));
  }
  const signed = i.sign === null || i.values[SPACING_USED_KEY] === i.sign ? {} : { ...i.held, [SPACING_USED_KEY]: i.sign };
  return { ...signed, ...marksDue(i.world, i.state, { ...i.values, ...signed }, i.refresh || Object.keys(signed).length > 0, i.alone ?? null, i.ends !== false) };
}

/** `gave` with marks that are not stored yet. */
export function withMarks(gave: Gave | undefined, marks: Readonly<Record<string, number>> | null): Gave | undefined {
  if (marks === null || Object.keys(marks).length === 0) return gave;
  return new Map([...(gave ?? []), ...gaveOf(marks)]);
}
