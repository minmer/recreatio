/**
 * 2026-12-24 (SCREEN-ORDER §6, §8) — TASKS DO NOT DISTURB EACH OTHER. Every open task is judged after each change, all on the one bench.
 * What one task asks for must not count against another: a line like "there are exactly two groups" must still hold while a third group
 * stands there for another task. So each task is judged on the bench WITHOUT what serves the targets of the other tasks only:
 *
 *   groups   a group that serves a target of another task (`TargetResult.group` and its partners) and none of this task's is not seen
 *            (with its marks)
 *   links    a link whose both ends lie in places of other tasks' targets, and not both in places of this task's, is not seen
 *
 * Evidence stays as strict as before: nothing is added to any task, only what belongs to others is left out. And what serves only tasks
 * that are done (and no open task) is drawn pale (`BenchView.pale`), so that the open work stands out.
 */

import type { Address } from './benchTypes';
import type { Span } from './places';
import { wordPlaces, type BenchLink, type Judgement, type VerdictWorld } from './verdict';

/** What a task's targets use on the bench: the groups that serve them, the places they lie in. */
export interface TaskClaim {
  readonly groups: ReadonlySet<string>;
  readonly spans: readonly Span[];
}

export const NO_CLAIM: TaskClaim = { groups: new Set(), spans: [] };

/**
 * The names of the targets a task's lines speak of (`found('fire')`, `made(deeds)`): a worksheet's own targets stand under EVERY task,
 * so only those a line names are the task's (a task that names none claims nothing).
 */
export function targetsRead(lines: readonly { readonly when: string }[], names: Iterable<string>): ReadonlySet<string> {
  const said = lines.map((l) => l.when).join('\n');
  const out = new Set<string>();
  for (const n of names) {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);
    if (new RegExp(`(^|[^\\w])${esc}($|[^\\w])`).test(said)) out.add(n);
  }
  return out;
}

/** The claim of one task from its judgements (one per part); `read`: only the targets its lines name (`targetsRead`). */
export function claimOf(judgements: Iterable<Judgement>, read?: ReadonlySet<string>): TaskClaim {
  const groups = new Set<string>();
  const spans: Span[] = [];
  for (const j of judgements) {
    for (const [name, r] of j.targets) {
      if (read !== undefined && !read.has(name)) continue;
      if (r.group !== null) groups.add(r.group);
      for (const g of r.partners) groups.add(g);
      for (const p of r.places) if (p.span !== null) spans.push(p.span);
    }
  }
  return { groups, spans };
}

/** Several claims as one. */
export function joinClaims(claims: Iterable<TaskClaim>): TaskClaim {
  const groups = new Set<string>();
  const spans: Span[] = [];
  for (const c of claims) { for (const g of c.groups) groups.add(g); spans.push(...c.spans); }
  return { groups, spans };
}

const overlaps = (s: Span, t: Span): boolean => s.key === t.key && s.a <= t.b && t.a <= s.b;

/** The groups of `others` this task does not use itself: left out when this task is judged. */
export function foreignGroups(own: TaskClaim, others: TaskClaim): ReadonlySet<string> {
  return new Set([...others.groups].filter((g) => !own.groups.has(g)));
}

/** Is a link another task's only (both ends in its places, not both in this task's)? */
function linkOf(world: Pick<VerdictWorld, 'functions' | 'piece'>, own: TaskClaim, others: TaskClaim): (l: BenchLink) => boolean {
  const pieceOf = world.piece ?? wordPlaces(world.functions).piece;
  const cache = new Map<string, Span | null>();
  const at = (a: Address): Span | null => {
    const k = JSON.stringify(a);
    if (!cache.has(k)) { let s: Span | null = null; try { s = pieceOf(a); } catch { s = null; } cache.set(k, s); }
    return cache.get(k)!;
  };
  const inside = (spans: readonly Span[], a: Address): boolean => { const s = at(a); return s !== null && spans.some((x) => overlaps(x, s)); };
  return (l) => others.spans.length > 0 && inside(others.spans, l.a) && inside(others.spans, l.b) && !(inside(own.spans, l.a) && inside(own.spans, l.b));
}

/** The links of the world without those of other tasks only. */
export function linksWithout(world: Pick<VerdictWorld, 'functions' | 'piece' | 'links'>, own: TaskClaim, others: TaskClaim): readonly BenchLink[] {
  const links = world.links ?? [];
  if (others.spans.length === 0 || links.length === 0) return links;
  const theirs = linkOf(world, own, others);
  return links.filter((l) => !theirs(l));
}

/**
 * What is drawn pale: the groups and links of tasks done that no open task uses. `links` are given back as the links' own addresses
 * (`{ object, at: { link: <index of the object's links> } }` is the objects' business — here the two ends, as the object said them).
 */
export function paleOf(world: Pick<VerdictWorld, 'functions' | 'piece' | 'links'>, done: TaskClaim, open: TaskClaim): { readonly groups: readonly string[]; readonly links: readonly Address[] } {
  const groups = [...done.groups].filter((g) => !open.groups.has(g));
  const theirs = done.spans.length === 0 ? null : linkOf(world, open, done);
  const links = theirs === null ? [] : (world.links ?? []).filter(theirs).map((l) => (l as BenchLink & { readonly at?: Address }).at ?? l.a);
  return { groups, links };
}
