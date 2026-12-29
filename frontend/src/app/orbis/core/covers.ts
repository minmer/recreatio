/**
 * ORBIS — FINISHED LISTS OF COVERS (order 4.2).
 *
 *   reach(q)   what q covers on all levels: its own covers, and from each covered group G onwards share × common(G);
 *              along several paths the largest share; never a direct group of q itself
 *   common(G)  what the finished lists of ALL independent questions of G contain, each with the smallest share
 *
 * A share that has shrunk below a tenth of a percent on its way ends there (`FAINTEST`).
 *
 * Independent is a question whose direct groups all lie in one tower. A question across towers says nothing about what a
 * single group needs, so it does not take part in `common`.
 *
 * Works region by region: `common` of groups outside comes from what is stored (`commonOf`), and `changed` says whose
 * dependants (questions with a cover on such a group) have to follow. Because there is no circle, repeating this until
 * nothing changes ends, with the same result as computing everything at once.
 */

import { walk } from './circle';
import { towerOf } from './ids';
import type { Cover, GroupId, Question, QuestionId, Reach } from './types';

type Asked = Pick<Question, 'id' | 'direct' | 'covers'>;

/**
 * Small shares count too, but a chain of covers would make every list as long as the world is deep: 80 percent of 80
 * percent … a hundred levels further is a billionth. What an author writes is kept, however small.
 */
export const FAINTEST = 0.001;

export const isIndependent = (question: Pick<Question, 'direct'>): boolean =>
  question.direct.length > 0 && question.direct.every((g) => towerOf(g) === towerOf(question.direct[0]));

/**
 * A share as an author writes it. 33.3 percent means a third: three of them are to make 100 (order 4.3), which no
 * tolerance of the sum could do without moving every date. Only shares with a fraction of a percent are evened out, to
 * the nearest n-th (n up to 12) that rounds to the same tenth.
 */
export function evenShare(share: number): number {
  const percent = share * 100;
  if (Math.abs(percent - Math.round(percent)) < 1e-7) return share;
  for (const n of [3, 6, 7, 9, 11, 12]) {
    const even = Math.round(share * n) / n;
    if (even > 0 && Math.abs(even - share) <= 0.0005 + 1e-12) return even;
  }
  return share;
}

/** Twelve digits: products of shares stay short in the file and equal, whichever way they were computed. */
const tidy = (share: number): number => Math.round(share * 1e12) / 1e12;

const listOf = (shares: ReadonlyMap<GroupId, number>): Reach =>
  [...shares].map(([group, share]): Cover => ({ group, share })).sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));

export const sameReach = (a: Reach, b: Reach): boolean =>
  a.length === b.length && a.every((c, i) => c.group === b[i].group && c.share === b[i].share);

/**
 * One circle in the covers, looked for from `starts` on (after a change: the direct groups of the changed questions).
 * Each group of the answer covers the next, the last one the first; a question that covers its own direct group is a
 * circle of one. `coversOf`: every group that any question directly on this group covers, as written by the authors.
 */
export const coverCircle = (starts: Iterable<GroupId>, coversOf: (group: GroupId) => readonly GroupId[]): readonly GroupId[] | null =>
  walk(starts, coversOf).circle;

export interface CoversIn {
  readonly questions: Iterable<Asked>;
  /**
   * The groups whose `common` is computed anew: ALL their independent questions stand in `questions` (none: nothing in
   * common). Left out: every direct group of `questions`. For all other groups `commonOf` is asked.
   */
  readonly groups?: Iterable<GroupId>;
  /** What is stored until now, also for the groups computed anew: from it follows what changed. */
  readonly commonOf?: (group: GroupId) => Reach | undefined;
}

export interface CoversOut {
  /** A circle among the groups computed anew; then the lists stay empty. */
  readonly circle: readonly GroupId[] | null;
  readonly reach: ReadonlyMap<QuestionId, Reach>;
  readonly common: ReadonlyMap<GroupId, Reach>;
  /** The groups whose `common` is another one than before. */
  readonly changed: readonly GroupId[];
}

export function finishCovers(input: CoversIn): CoversOut {
  const questions = [...input.questions];
  const groups = new Set<GroupId>(input.groups ?? questions.flatMap((q) => q.direct));
  const on = new Map<GroupId, Asked[]>();
  for (const q of questions) for (const g of new Set(q.direct)) {
    const list = on.get(g);
    if (list === undefined) on.set(g, [q]); else list.push(q);
  }
  const { circle, order } = walk(groups, (g) => (groups.has(g) ? [...new Set((on.get(g) ?? []).flatMap((q) => q.covers.map((c) => c.group)))] : []));
  const reach = new Map<QuestionId, Reach>();
  const common = new Map<GroupId, Reach>();
  if (circle !== null) return { circle, reach, common, changed: [] };

  const stored = input.commonOf ?? ((): undefined => undefined);
  const finish = (q: Asked): Reach => {
    const done = reach.get(q.id);
    if (done !== undefined) return done;
    const shares = new Map<GroupId, number>();
    const put = (group: GroupId, share: number): void => {
      if (share > 0 && !q.direct.includes(group) && share > (shares.get(group) ?? 0)) shares.set(group, share);
    };
    for (const c of q.covers) {
      const share = tidy(Math.min(1, c.share));
      put(c.group, share);
      for (const far of (groups.has(c.group) ? common.get(c.group) : stored(c.group)) ?? []) if (share * far.share >= FAINTEST) put(far.group, tidy(share * far.share));
    }
    const list = listOf(shares);
    reach.set(q.id, list);
    return list;
  };

  const changed: GroupId[] = [];
  for (const g of order) {
    if (!groups.has(g)) continue;
    let shares: Map<GroupId, number> | null = null;
    for (const q of on.get(g) ?? []) {
      if (!isIndependent(q)) continue;
      const list = new Map(finish(q).map((c) => [c.group, c.share]));
      if (shares === null) { shares = list; continue; }
      for (const [group, share] of shares) {
        const other = list.get(group);
        if (other === undefined) shares.delete(group); else if (other < share) shares.set(group, other);
      }
    }
    const list = listOf(shares ?? new Map());
    common.set(g, list);
    if (!sameReach(list, stored(g) ?? [])) changed.push(g);
  }
  for (const q of questions) finish(q);
  return { circle: null, reach, common, changed };
}
