/**
 * 2026-12-22 — THE TRAY, as a model (order §6.1–§6.2, ledger T1–T4, T12): what a category's tray shows, pure. The toolbox kit says
 * WHAT is in it (categories → groups → tools, headings, `each`, `new`, `from`); the frame decides HOW it stands (low or high, search,
 * "recently used" in front). No kit says anything about rows.
 *
 *   tool       a tool by its lasting name (from the kit set)
 *   group      a group of nodes: a third level inside the same tray, with "‹ <group>" to go back (never deeper than three levels)
 *   heading    a small heading between tools
 *   each       one entry per group / link kind / layer / stock item; the entry is a tool of the frame made of ONE basic step
 *              (`mark` into the group, `connect` of the link kind, `show` the layer, `insert` the stock item) — written as data here,
 *              run by the same runner as every kit tool
 *   new        "+ New group" of a kind of mark
 */

import type { Address, BenchGroup, BenchKitSet, BenchObject, MarkKind, ToolCategory, ToolNode, ToolSpec } from '../benchTypes';
import type { Held } from '../hand';
import type { ToolsNow } from '../toolsNeeded';

export type EachKind = 'groups' | 'linkKinds' | 'layers' | 'stock';

export type TrayEntry =
  | { readonly kind: 'tool'; readonly key: string; readonly held: Held; readonly tool: ToolSpec; readonly label: string; readonly icon: string }
  | { readonly kind: 'each'; readonly each: EachKind; readonly key: string; readonly held: Held; readonly tool: ToolSpec; readonly label: string; readonly icon: string;
      readonly group: BenchGroup | null; readonly left: number | null; readonly on: boolean }
  | { readonly kind: 'group'; readonly key: string; readonly id: string; readonly label: string; readonly icon: string; readonly count: number }
  | { readonly kind: 'heading'; readonly key: string; readonly label: string }
  | { readonly kind: 'new'; readonly key: string; readonly name: string; readonly mark: MarkKind; readonly label: string }
  | { readonly kind: 'missing'; readonly key: string; readonly name: string };

/** The names a synthetic entry binds (its choices). */
export const EACH_NAME: Readonly<Record<EachKind, string>> = { groups: 'group', linkKinds: 'kind', layers: 'layer', stock: 'item' };

/** The tool of an `each` entry: one basic step over the bound name (the touched thing is `a`, the second `b`). */
export function eachTool(each: EachKind, label: string, icon: string, takes: readonly string[]): ToolSpec {
  const base = { label, icon, when: null, why: '', ask: [], say: '', kit: '' } as const;
  switch (each) {
    case 'groups': return { ...base, id: `each:groups`, on: takes, with: null, do: [{ mark: 'a', in: EACH_NAME.groups }], keep: true };
    case 'linkKinds': return { ...base, id: `each:linkKinds`, on: [], with: [], do: [{ connect: ['a', 'b'], as: EACH_NAME.linkKinds }], keep: true };
    case 'stock': return { ...base, id: `each:stock`, on: [], with: null, do: [{ insert: EACH_NAME.stock, at: 'a' }], keep: false };
    case 'layers': return { ...base, id: `each:layers`, on: [], with: null, do: [{ show: 'layer', what: EACH_NAME.layers }], keep: false };
    default: return { ...base, id: 'each:none', on: [], with: null, do: [], keep: false };
  }
}

/** Does the tool go into the hand (it is applied to things on the object), or does it run at once (on the bench itself)? */
export const goesToHand = (entry: TrayEntry): boolean =>
  entry.kind === 'each' ? entry.each !== 'layers' : entry.kind === 'tool' ? entry.tool.on.length > 0 || entry.tool.with !== null : false;

/** Has the toolbox reached this node (`from`: a task id; what has appeared stays)? */
export function reached(from: string | undefined, order: readonly string[], furthest: number): boolean {
  if (from === undefined || from === '') return true;
  const i = order.indexOf(from);
  return i < 0 || i <= furthest;
}

/** 2026-12-24 (SCREEN §6) — the furthest task reached: the furthest of the tasks that are open or done (what has appeared stays). */
export function furthestOf(order: readonly string[], reachedIds: readonly string[]): number {
  let n = -1;
  for (const d of reachedIds) n = Math.max(n, order.indexOf(d));
  return n;
}

export interface TrayContext {
  readonly kits: BenchKitSet;
  readonly groups: readonly BenchGroup[];
  /** The objects on the bench now (link kinds, layers and stock come from them). */
  readonly objects: readonly BenchObject[];
  readonly layersOn: readonly string[];
  readonly order: readonly string[];
  readonly furthest: number;
  /** 2026-12-26 — what the open tasks need now (`toolsNeeded.ts`); without it every tool that has appeared stands there. */
  readonly now?: ToolsNow;
  /** The words of the frame for the entries it makes itself. */
  readonly words: { readonly newGroup: (mark: string) => string };
}

/** The node at a path inside a category (the third level): null when the path no longer exists. */
export function nodesAt(cat: ToolCategory, path: readonly string[]): readonly ToolNode[] | null {
  let nodes: readonly ToolNode[] = cat.nodes;
  for (const id of path) {
    const g = nodes.find((n): n is Extract<ToolNode, { nodes: unknown }> => 'nodes' in n && n.id === id);
    if (g === undefined) return null;
    nodes = g.nodes;
  }
  return nodes;
}

const uniq = <T,>(list: readonly T[], key: (x: T) => string): T[] => {
  const seen = new Set<string>();
  return list.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
};

/** The entries of one level of a category, in the kit's order (never reordered by use). */
export function entriesOf(cat: ToolCategory, path: readonly string[], c: TrayContext): TrayEntry[] {
  const nodes = nodesAt(cat, path) ?? [];
  const out: TrayEntry[] = [];
  nodes.forEach((node, i) => {
    const key = `${cat.id}/${path.join('/')}/${i}`;
    if ('heading' in node) { out.push({ kind: 'heading', key, label: node.heading }); return; }
    if ('nodes' in node) {
      if (!reached(node.from, c.order, c.furthest)) return;
      out.push({ kind: 'group', key, id: node.id, label: node.label, icon: node.icon, count: node.nodes.length });
      return;
    }
    if ('tool' in node) {
      const tool = c.kits.tools.get(node.tool);
      if (tool === undefined) { out.push({ kind: 'missing', key, name: node.tool }); return; }
      out.push({ kind: 'tool', key, held: { tool: tool.id, category: cat.id, bound: null }, tool, label: tool.label, icon: tool.icon });
      return;
    }
    if ('new' in node) {
      const mark = c.kits.marks.get(node.new);
      if (mark === undefined) { out.push({ kind: 'missing', key, name: node.new }); return; }
      out.push({ kind: 'new', key, name: node.new, mark, label: c.words.newGroup(mark.label) });
      return;
    }
    if ('each' in node) out.push(...eachEntries(node.each, cat.id, key, c));
  });
  return out;
}

function eachEntries(each: EachKind, category: string, key: string, c: TrayContext): TrayEntry[] {
  const name = EACH_NAME[each];
  const entry = (id: string, label: string, icon: string, takes: readonly string[], extra: { group?: BenchGroup | null; left?: number | null; on?: boolean }): TrayEntry => ({
    kind: 'each', each, key: `${key}:${id}`, held: { tool: `each:${each}`, category, bound: { [name]: id } }, tool: eachTool(each, label, icon, takes),
    label, icon, group: extra.group ?? null, left: extra.left ?? null, on: extra.on ?? false
  });
  switch (each) {
    case 'groups':
      return c.groups.map((g) => entry(g.id, g.name, 'group', takesOf(c.kits, g.kind), { group: g }));
    case 'linkKinds':
      return uniq(c.objects.flatMap((o) => o.linkKinds()), (k) => k.id).map((k) => entry(k.id, k.label, 'link', [], {}));
    case 'layers':
      return uniq(c.objects.flatMap((o) => o.layers()), (k) => k.id).map((k) => entry(k.id, k.label, 'layers', [], { on: c.layersOn.includes(k.id) }));
    case 'stock':
      return uniq(c.objects.flatMap((o) => o.stock()), (k) => k.id).map((k) => entry(k.id, k.label, k.icon ?? 'blocks', [], { left: k.left }));
    default:
      return [];
  }
}

/** Every tool of the toolbox, however deep (for the search across categories and its size). */
export function allTools(cats: readonly ToolCategory[], c: TrayContext): TrayEntry[] {
  const out: TrayEntry[] = [];
  const walk = (cat: ToolCategory, path: readonly string[]) => {
    for (const e of entriesOf(cat, path, c)) {
      if (e.kind === 'group') walk(cat, [...path, e.id]);
      else if (e.kind === 'tool' || e.kind === 'each' || e.kind === 'new') out.push(e);
    }
  };
  for (const cat of cats) if (reached(cat.from, c.order, c.furthest)) walk(cat, []);
  return out;
}

/**
 * 2026-12-24 (SCREEN §7) — THE ONE BOX: every tool of the bench at once, in the kit's order. A category is only a small heading before
 * its tiles; a group of tools (a sub-group of the kit) stands directly under its category's heading, with its own name as a small
 * heading; the kit's headings stay; "New group" is the last tile under its heading. Categories that have not appeared yet (`from`) are
 * left out. 2026-12-26 — and so is every tool no open task needs (`c.now`), except the one in the hand.
 */
export function boxEntries(cats: readonly ToolCategory[], c: TrayContext): TrayEntry[] {
  const out: TrayEntry[] = [];
  const now = c.now;
  const has = (from: string | undefined): boolean => (now === undefined ? reached(from, c.order, c.furthest) : now.has(from));
  const all: TrayContext = now === undefined ? c : { ...c, order: [], furthest: 0 };
  for (const cat of cats) {
    if (now === undefined && !has(cat.from)) continue;
    const mine: TrayEntry[] = [];
    const later: TrayEntry[] = [];
    const walk = (path: readonly string[], here: boolean) => {
      const nodes = nodesAt(cat, path) ?? [];
      for (const e of entriesOf(cat, path, all)) {
        if (e.kind === 'group') {
          const from = nodes.find((n): n is Extract<ToolNode, { nodes: unknown }> => 'nodes' in n && n.id === e.id)?.from;
          mine.push({ kind: 'heading', key: `${e.key}:h`, label: e.label });
          walk([...path, e.id], here && has(from));
        } else if (now !== undefined && e.kind !== 'heading' && e.kind !== 'missing') {
          const wanted = here && now.needs(e.kind === 'new' ? eachTool('groups', '', '', []) : e.tool);
          if (!wanted && !('held' in e && now.holds(e.held))) continue;
          if (e.kind === 'new') later.push(e); else mine.push(e);
        } else if (e.kind === 'new') later.push(e);
        else if (e.kind !== 'missing' || here) mine.push(e);
      }
    };
    walk([], has(cat.from));
    const items = [...mine, ...later];
    /* a heading with nothing under it is left out */
    const kept = items.filter((e, i) => e.kind !== 'heading' || (items[i + 1] !== undefined && items[i + 1]!.kind !== 'heading'));
    if (kept.some((e) => e.kind !== 'heading')) out.push({ kind: 'heading', key: `${cat.id}:cat`, label: cat.label }, ...kept);
  }
  return out;
}

/** The tiles of the box that take or run a tool (keys 1–9 take the first nine). */
export const toolTiles = (entries: readonly TrayEntry[]): TrayEntry[] => entries.filter((e) => e.kind === 'tool' || e.kind === 'each' || e.kind === 'new');

/**
 * What a group's tool takes: its kind of mark's `takes`; a group whose kind no kit knows (a group the author prepared in an object's
 * own kit) takes what the first kind of mark of the bench takes.
 */
export const takesOf = (kits: Pick<BenchKitSet, 'marks'>, kind: string): readonly string[] => (kits.marks.get(kind) ?? kits.marks.values().next().value)?.takes ?? [];

/** Folded for the search: case and diacritics do not matter. */
export const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\u0142/g, 'l');

export function searchEntries(list: readonly TrayEntry[], query: string): TrayEntry[] {
  const q = fold(query.trim());
  if (q === '') return [...list];
  return list.filter((e) => (e.kind === 'tool' || e.kind === 'each' || e.kind === 'new') && fold(e.label).includes(q));
}

/**
 * LOW or HIGH — decided by the frame from the number and kind of the entries (order §6.2), never by a kit and never by the width of the
 * screen (turning the phone must not change how a tray behaves, F9). Tools, groups, link kinds and layers up to `searchFrom` entries are
 * ONE row (it scrolls sideways when it is wider than the screen) and stay open while one works; a stock (parts, blocks), a group of
 * tools (a third level) or more entries than `searchFrom` are high (several rows, with a search) and close when something is taken.
 */
export function trayHeight(entries: readonly TrayEntry[], searchFrom = 12): 'low' | 'high' {
  if (entries.some((e) => (e.kind === 'each' && e.each === 'stock') || e.kind === 'group')) return 'high';
  return entries.filter((e) => e.kind !== 'heading').length > searchFrom ? 'high' : 'low';
}

/** The touched things of one object, grouped (a tool runs on the things of the object they came from). */
export const objectOf = (a: readonly Address[]): string | null => a[0]?.object ?? null;
