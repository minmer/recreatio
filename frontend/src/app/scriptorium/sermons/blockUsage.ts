/**
 * WHERE A BUILDING BLOCK WAS USED (2026-12-23) — pure, for the block page, the plan editor, the delivery form and checks.
 *
 * <code>
 *   blockUsage(block)   every use: which text includes it, through which plan point (`z5`, or `z2/z5` through another
 *                       block), what that use leaves out and in which order it takes the block's points; per delivery of
 *                       that text, per block point: said / short / skipped / open / left out by the plan, with its stretch
 *                       in the recording (coverage `z5/t3`, `stretch.ts`)
 *   repeatsFor(text)    the repeat warning: blocks this text takes whose points were already said to the same listeners
 *   makeBlock(text)     „make a block from this": chosen plan points become a new block, an include stands in their place,
 *                       and everything that named the old points is moved to the new ids
 *   insertInclude       „use a block": an include point after a point (and its branch)
 * </code>
 *
 * <b>Repeats — who counts as the same listeners.</b> An earlier delivery of ANOTHER text that said at least one point of the
 * block this text takes, dated on or before this one, counts when
 *   1. it was said at the same place (both places known, the same words) and the audiences overlap or one of them is unknown; or
 *   2. it belongs to the same structure (a retreat, a series) at another step, and the audiences overlap or one is unknown; or
 *   3. a place is unknown on one side and the audiences overlap.
 * "Recently" is 12 months before this text's date (`REPEAT_MONTHS`); inside the same structure any time counts — the same
 * retreat is always the same listeners. NOT repeats: deliveries of the same text (the 11:00 and 12:30 Mass), and the
 * audience variants of one step of a structure (the children's and the adults' sermon of retreat day 2).
 *
 * <b>Making a block — the ids.</b> The chosen points (each with the deeper points below it; together one unbroken run) move
 * into the new block with their own ids (`z5`, `z5a`) and depths shifted so the first is 0. The include point takes the id of
 * the first chosen point (`z5`), at its depth. So every old id `X` of the run becomes `z5/X` — the head too: `z5` → `z5/z5`,
 * `z5a` → `z5/z5a`, a point inside an included block `z3/a1` → `z5/z3/a1`. Moved like this: coverage and `added.after` of
 * every delivery of the text, the text's improvement notes (`point`, `after`). The board keeps the head on the island:
 * groups, links, pins and ways that named `z5` still name `z5` (the island now), the others take `z5/X`; points that are
 * now inside the island leave their groups. Article paragraphs marked `{point=z5}` stay on `z5`, others become `{point=z5/X}`.
 * The block records where it came from: `parallels: [{ ref: <text>, relation: "derived" }]`. Refused on a text other texts
 * include (their coverage `y4/t3` and skips would shift); the editor saves block, text and deliveries in one save
 * (`makeBlockSaves`). Another block for an include gets a new include id (`changeInclude`): old coverage shows as unknown.
 */

import { tIn } from '../../core/i18n';
import { AUDIENCES, itemsOf, str, tagsOf, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { coverageOf, deliveriesOf, planOf, pointData, type CoverageItem, type PlanPoint } from '../sermon';
import { flatPlan, includeCycle, isBlock, joinId, PATH_SEP, type FlatPoint } from './blocks';
import { placeAudience, placesOf, sermonDeliveries, stepOf, type SermonLook } from './sermonModel';
import { whereOf, type Station } from './stations';
import { stretchesOf, type Stretch } from './stretch';

export type UsageLook = SermonLook;

/** A reference to a text: its id, or `@key` as an import may still carry it. */
export function resolveText(look: Lookup, ref: string | undefined): LibEntry | undefined {
  if (ref === undefined || ref === '') return undefined;
  const found = look.get(ref) ?? (ref.startsWith('@') ? look.byKey(ref.slice(1)) : look.byKey(ref));
  return found !== undefined && found.kind === 'text' ? found : undefined;
}

/* -- The block's columns ----------------------------------------------------------------------------------------------- */

/** One point of the block as a column of the usage table — its id inside the block (`t3`, or `t5/x1` in a nested block). */
export interface BlockColumn {
  readonly id: string;
  readonly text: string;
  readonly short: string;
  readonly depth: 0 | 1 | 2;
  readonly kind: FlatPoint['kind'];
}

/** The points of a block as it is written (its own nested blocks opened), without the nested include points themselves. */
export function blockColumns(block: LibEntry, look: Lookup): BlockColumn[] {
  return flatPlan(block, look).filter((p) => p.kind !== 'block').map((p) => ({ id: p.id, text: p.text, short: p.short, depth: p.depth, kind: p.kind }));
}

/* -- Uses ---------------------------------------------------------------------------------------------------------------- */

export type CellState = 'said' | 'short' | 'skipped' | 'open' | 'left';

export interface UsageCell {
  /** The column (the point's id inside the block). */
  readonly column: string;
  /** The id in the using text: `z5/t3`. */
  readonly path: string;
  readonly state: CellState;
  /** As written in the coverage ("4:12"). */
  readonly at: string;
  readonly stretch: Stretch | null;
  /** Place among this block's points in the spoken order of this delivery (1 = first said), or `null`. */
  readonly spoken: number | null;
}

export interface PlanCell {
  readonly column: string;
  readonly path: string;
  /** `false`: this use leaves the point out (`skip`). */
  readonly taken: boolean;
  /** Place in this use's order of the block's points (1 = first), only for taken points. */
  readonly place: number | null;
}

export interface DeliveryRow {
  readonly delivery: LibEntry;
  readonly date: string;
  readonly place: string;
  readonly audience: readonly string[];
  readonly cells: readonly UsageCell[];
  /** From the first spoken block point to the end of the last one, or `null` (nothing of the block said with a time). */
  readonly whole: { readonly from: number; readonly to: number | null } | null;
  /** How many of the block's points were said (or said briefly). */
  readonly said: number;
}

export interface BlockUse {
  readonly text: LibEntry;
  /** The include point's id in the text: `z5`, or `z2/z5` when it comes through another block. */
  readonly via: string;
  /** The include point as written in the text that holds it (its own `skip` and `order`). */
  readonly point: PlanPoint | null;
  /** The block it comes through (`z2` includes a block that includes this one), or `null`. */
  readonly through: { readonly id: string; readonly title: string } | null;
  /** The using text is itself a building block (a block inside a block). */
  readonly inBlock: boolean;
  /** The whole include is left out (a skip of an outer use). */
  readonly leftOut: boolean;
  readonly skip: readonly string[];
  readonly order: readonly string[];
  readonly plan: readonly PlanCell[];
  readonly deliveries: readonly DeliveryRow[];
}

export interface BlockUsage {
  readonly block: LibEntry;
  readonly columns: readonly BlockColumn[];
  readonly uses: readonly BlockUse[];
  /** Texts that are not blocks and take the block (at least one use not left out): „used in N". */
  readonly texts: number;
  /** Deliveries that said at least one point of the block. */
  readonly deliveries: number;
  /** Per column, how many deliveries said it. */
  readonly saidTimes: ReadonlyMap<string, number>;
}

const SAID: ReadonlySet<string> = new Set(['said', 'short']);
const hasInclude = (e: LibEntry): boolean => e.kind === 'text' && itemsOf(e.data, 'plan').some((p) => str(p, 'include').trim() !== '');
const wordsOf = (data: EntryData, key: string): string[] => tagsOf(data, key).map((w) => w.trim()).filter((w) => w !== '');

/** Who a text is for: its own audience, and the variant of the structure it stands in ("children" of retreat day 3). */
const textAudience = (text: LibEntry, look: UsageLook): string[] =>
  [...new Set([...wordsOf(text.data, 'audience'), ...placesOf(text.id, look).flatMap((p) => placeAudience(p, look))])];

/** Who a delivery was for: its own audience, else its text's. */
const audienceOf = (delivery: EntryData, text: LibEntry, look: UsageLook): string[] => {
  const own = wordsOf(delivery, 'audience');
  return own.length > 0 ? own : textAudience(text, look);
};

function deliveryRow(delivery: LibEntry, text: LibEntry, via: string, columns: readonly BlockColumn[], plan: readonly PlanCell[], stations: readonly Station[], look: UsageLook): DeliveryRow {
  const coverage = new Map(coverageOf(delivery.data).map((c) => [c.point, c]));
  const stretches = new Map(stretchesOf(delivery.data).map((s) => [s.point, s]));
  const mine = columns.map((c) => stretches.get(joinId(via, c.id))).filter((s): s is Stretch => s !== undefined).sort((a, b) => a.n - b.n);
  const cells = columns.map((c, i): UsageCell => {
    const path = joinId(via, c.id);
    const item: CoverageItem | undefined = coverage.get(path);
    const stretch = stretches.get(path) ?? null;
    const state: CellState = item !== undefined && item.state !== '' ? item.state : plan[i]!.taken ? 'open' : 'left';
    return { column: c.id, path, state, at: item?.at ?? '', stretch, spoken: stretch === null ? null : mine.indexOf(stretch) + 1 };
  });
  const last = mine[mine.length - 1];
  return {
    delivery, date: str(delivery.data, 'date'), place: whereOf(delivery.data, stations, { place: str(text.data, 'place') }).place,
    audience: audienceOf(delivery.data, text, look), cells,
    whole: mine.length === 0 ? null : { from: mine[0]!.from, to: last!.to }, said: cells.filter((c) => SAID.has(c.state)).length
  };
}

const newestFirst = (a: DeliveryRow, b: DeliveryRow): number => (b.date || '0').localeCompare(a.date || '0');

/** The plan point an include path names in the text that holds it (the last step's own id, in the text it is written in). */
function ownPointOf(flat: FlatPoint, look: Lookup): PlanPoint | null {
  const holder = look.get(flat.from);
  return holder === undefined ? null : planOf(holder.data).find((p) => p.id === flat.own) ?? null;
}

/**
 * EVERY USE OF A BLOCK: each text whose plan (its includes opened) takes the block, once per include, with the deliveries
 * of that text (newest first). Deliveries in classes (0134 lessons) are left out, as everywhere for sermons.
 */
export function blockUsage(block: LibEntry, look: UsageLook, stations: readonly Station[] = []): BlockUsage {
  const columns = blockColumns(block, look);
  const uses: BlockUse[] = [];
  for (const text of look.all()) {
    if (text.id === block.id || !hasInclude(text)) continue;
    const flat = flatPlan(text, look, { keepSkipped: true });
    for (const p of flat) {
      if (p.include !== block.id) continue;
      const inner = flat.filter((x) => x.id.startsWith(p.id + PATH_SEP));
      const byPath = new Map(inner.map((x) => [x.id, x]));
      let place = 0;
      const order = new Map(inner.filter((x) => !x.skipped).map((x) => [x.id, (place += 1)]));
      const plan = columns.map((c): PlanCell => {
        const path = joinId(p.id, c.id);
        const at = byPath.get(path);
        const taken = !p.skipped && at !== undefined && !at.skipped;
        return { column: c.id, path, taken, place: taken ? order.get(path) ?? null : null };
      });
      const own = ownPointOf(p, look);
      const rows = isBlock(text) ? [] : sermonDeliveries(text, look).map((d) => deliveryRow(d, text, p.id, columns, plan, stations, look)).sort(newestFirst);
      uses.push({
        text, via: p.id, point: own, through: p.block === null ? null : { id: p.block.id, title: p.block.title }, inBlock: isBlock(text), leftOut: p.skipped,
        skip: own?.skip ?? [], order: own?.order ?? [], plan, deliveries: rows
      });
    }
  }
  uses.sort((a, b) => Number(a.inBlock) - Number(b.inBlock) || (b.deliveries[0]?.date || str(b.text.data, 'date') || '0').localeCompare(a.deliveries[0]?.date || str(a.text.data, 'date') || '0'));
  const saidTimes = new Map(columns.map((c) => [c.id, 0]));
  let deliveries = 0;
  for (const u of uses) for (const d of u.deliveries) {
    if (d.said > 0) deliveries += 1;
    for (const c of d.cells) if (SAID.has(c.state)) saidTimes.set(c.column, (saidTimes.get(c.column) ?? 0) + 1);
  }
  const texts = new Set(uses.filter((u) => !u.inBlock && !u.leftOut).map((u) => u.text.id)).size;
  return { block, columns, uses, texts, deliveries, saidTimes };
}

/** „Used in N" for a list of blocks at once (the Bloki list, the plan editor's picker), without the per-delivery detail. */
export function usedIn(look: UsageLook): ReadonlyMap<string, number> {
  const out = new Map<string, Set<string>>();
  for (const text of look.all()) {
    if (!hasInclude(text) || isBlock(text)) continue;
    for (const p of flatPlan(text, look)) if (p.include !== null) out.set(p.include, (out.get(p.include) ?? new Set()).add(text.id));
  }
  return new Map([...out].map(([id, set]) => [id, set.size]));
}

/* -- Derivation: the book and the blocks ------------------------------------------------------------------------------- */

export interface Derivation {
  readonly text: LibEntry;
  /** `basis`: that text is the basis of this block; `derived`: that text was made from this block. */
  readonly relation: 'basis' | 'derived';
}

/**
 * THE BLOCK AND THE TEXTS IT GREW FROM OR INTO (`parallels` with `basis` / `derived`, written on either side): the block's own
 * `derived → X` and X's `basis → block` say "the block was made from X"; the block's `basis → Y` and Y's `derived → block`
 * say "Y was made from the block".
 */
export function derivationsOf(block: LibEntry, look: Lookup & { all(): readonly LibEntry[] }): Derivation[] {
  const out = new Map<string, Derivation>();
  const add = (text: LibEntry | undefined, relation: Derivation['relation']) => { if (text !== undefined && text.id !== block.id && !out.has(text.id)) out.set(text.id, { text, relation }); };
  for (const p of itemsOf(block.data, 'parallels')) {
    const rel = str(p, 'relation');
    if (rel === 'derived') add(resolveText(look, str(p, 'ref')), 'basis');
    else if (rel === 'basis') add(resolveText(look, str(p, 'ref')), 'derived');
  }
  for (const e of look.backlinks?.(block.id) ?? look.all()) {
    if (e.kind !== 'text') continue;
    for (const p of itemsOf(e.data, 'parallels')) {
      if (resolveText(look, str(p, 'ref'))?.id !== block.id) continue;
      if (str(p, 'relation') === 'basis') add(e, 'basis');
      else if (str(p, 'relation') === 'derived') add(e, 'derived');
    }
  }
  return [...out.values()];
}

/* -- The repeat warning -------------------------------------------------------------------------------------------------- */

export const REPEAT_MONTHS = 12;

export interface Listeners {
  readonly textId: string;
  /** The delivery the warning is for (left out of the comparison), or `null` for a planned sermon. */
  readonly deliveryId: string | null;
  readonly date: string;
  readonly place: string;
  readonly audience: readonly string[];
}

export type RepeatWhy = 'place' | 'structure' | 'audience';

export interface Repeat {
  readonly block: LibEntry;
  /** The include point in this text. */
  readonly via: string;
  /** Columns (ids inside the block) this text takes and the earlier delivery said. */
  readonly points: readonly string[];
  readonly text: LibEntry;
  readonly delivery: LibEntry;
  readonly date: string;
  readonly place: string;
  readonly audience: readonly string[];
  readonly why: RepeatWhy;
}

/** The listeners of one delivery. */
export function listenersOfDelivery(delivery: LibEntry, text: LibEntry, look: UsageLook, stations: readonly Station[] = []): Listeners {
  return {
    textId: text.id, deliveryId: delivery.id, date: str(delivery.data, 'date') || str(text.data, 'date'),
    place: whereOf(delivery.data, stations, { place: str(text.data, 'place'), date: str(text.data, 'date') }).place, audience: audienceOf(delivery.data, text, look)
  };
}

/** The listeners of a planned sermon: its newest delivery if it has one, else its own date and place (else `today`). */
export function listenersOfText(text: LibEntry, look: UsageLook, stations: readonly Station[] = [], today = ''): Listeners {
  const newest = deliveriesOf(text, look).find((d) => str(d.data, 'classArea') === '');
  if (newest !== undefined) return { ...listenersOfDelivery(newest, text, look, stations), deliveryId: null };
  const date = str(text.data, 'date') || today;
  return { textId: text.id, deliveryId: null, date, place: whereOf(text.data, stations, { date }).place, audience: textAudience(text, look) };
}

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');
/** An audience word as one value whatever language it was written in ("dorośli", "adults", "Erwachsene" → adults). */
const audienceKey = (word: string): string => {
  const w = norm(word);
  for (const a of AUDIENCES) if (w === a.value || (['en', 'de', 'pl'] as const).some((l) => norm(tIn(l, a.label)) === w)) return a.value;
  return w;
};
const overlaps = (a: readonly string[], b: readonly string[]): boolean => { const set = new Set(a.map(audienceKey)); return b.some((x) => set.has(audienceKey(x))); };

/** `yyyy-mm-dd` minus months (the day clamps to the end of a shorter month). */
export function monthsBefore(date: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (m === null) return '';
  const total = Number(m[1]) * 12 + Number(m[2]) - 1 - months;
  const y = Math.floor(total / 12);
  const mo = total % 12 + 1;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(Math.min(Number(m[3]), last)).padStart(2, '0')}`;
}

/** The structures a text stands in: per project, the step (day) it belongs to. */
function stepsOf(textId: string, look: UsageLook): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const place of placesOf(textId, look)) {
    const step = stepOf(place, look);
    const set = out.get(place.model.project.id) ?? new Set<string>();
    set.add(step?.id ?? place.node.id);
    out.set(place.model.project.id, set);
  }
  return out;
}

/**
 * THE REPEAT WARNING for a text (a planned sermon, or one delivery of it): per block it takes, the earlier deliveries of other
 * texts that said the same points to the same listeners (see the file's head for the rules). Newest first.
 */
export function repeatsFor(text: LibEntry, listeners: Listeners, look: UsageLook, options: { readonly stations?: readonly Station[]; readonly months?: number } = {}): Repeat[] {
  const stations = options.stations ?? [];
  const since = monthsBefore(listeners.date, options.months ?? REPEAT_MONTHS);
  const mySteps = stepsOf(text.id, look);
  const out: Repeat[] = [];
  const flat = flatPlan(text, look);
  for (const inc of flat) {
    if (inc.include === null) continue;
    const block = look.get(inc.include);
    if (block === undefined) continue;
    const taken = new Set(flat.filter((x) => x.id.startsWith(inc.id + PATH_SEP)).map((x) => x.id.slice(inc.id.length + 1)));
    for (const use of blockUsage(block, look, stations).uses) {
      if (use.text.id === text.id || use.inBlock) continue;
      const theirSteps = stepsOf(use.text.id, look);
      let sameStructure = false;
      let sameStep = false;
      for (const [project, steps] of theirSteps) {
        const mine = mySteps.get(project);
        if (mine === undefined) continue;
        sameStructure = true;
        if ([...steps].some((s) => mine.has(s))) sameStep = true;
      }
      if (sameStep) continue;
      for (const row of use.deliveries) {
        if (row.delivery.id === listeners.deliveryId || row.date === '') continue;
        if (listeners.date !== '' && row.date > listeners.date) continue;
        if (!sameStructure && since !== '' && row.date < since) continue;
        const points = row.cells.filter((c) => SAID.has(c.state) && taken.has(c.column)).map((c) => c.column);
        if (points.length === 0) continue;
        const audOk = row.audience.length === 0 || listeners.audience.length === 0 || overlaps(row.audience, listeners.audience);
        const audBoth = row.audience.length > 0 && listeners.audience.length > 0 && overlaps(row.audience, listeners.audience);
        const placeKnown = row.place !== '' && listeners.place !== '';
        const why: RepeatWhy | null = placeKnown && norm(row.place) === norm(listeners.place) && audOk ? 'place'
          : sameStructure && audOk ? 'structure'
            : !placeKnown && audBoth ? 'audience' : null;
        if (why === null) continue;
        out.push({ block, via: inc.id, points, text: use.text, delivery: row.delivery, date: row.date, place: row.place, audience: row.audience, why });
      }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* -- Make a block from this ---------------------------------------------------------------------------------------------- */

/** `used`: the text is itself included by other texts — moving its points would shift their coverage and skips (refused). */
export type MakeBlockError = 'empty' | 'notContiguous' | 'used';

/** The texts whose plan includes this text directly (an include may still be written as `@key`). */
export function includersOfText(textId: string, look: Lookup & { all(): readonly LibEntry[] }): LibEntry[] {
  return look.all().filter((e) => e.kind === 'text' && e.id !== textId && planOf(e.data).some((p) => p.include !== undefined && (p.include === textId || resolveText(look, p.include)?.id === textId)));
}

export interface MadeBlock {
  /** The new block's data (save it with `blockId`). */
  readonly block: EntryData;
  /** The text's new plan, with the include point in place of the chosen points. */
  readonly plan: PlanPoint[];
  readonly include: PlanPoint;
  /** Old id → new id, for everything that names a point's content (coverage, notes). */
  readonly moved: ReadonlyMap<string, string>;
  /** The patch of the text: plan, and board / improve / body where they named moved points. */
  readonly textPatch: EntryData;
  /** Deliveries of the text whose coverage or `added` named moved points: their new data. */
  readonly deliveries: readonly { readonly id: string; readonly data: EntryData }[];
}

/** The chosen ids, each with the points below it, in plan order — or an error. */
export function pickRun(plan: readonly PlanPoint[], pick: readonly string[]): { from: number; to: number } | MakeBlockError {
  const chosen = new Set<number>();
  plan.forEach((p, i) => {
    if (!pick.includes(p.id)) return;
    chosen.add(i);
    for (let j = i + 1; j < plan.length && plan[j]!.depth > p.depth; j += 1) chosen.add(j);
  });
  if (chosen.size === 0) return 'empty';
  const list = [...chosen].sort((a, b) => a - b);
  const from = list[0]!;
  const to = list[list.length - 1]!;
  return to - from + 1 === list.length ? { from, to } : 'notContiguous';
}

const movedBy = (ids: readonly string[], head: string, keepHead: boolean) => (id: string): string => {
  if (keepHead && id === head) return id;
  return ids.some((s) => id === s || id.startsWith(s + PATH_SEP)) ? joinId(head, id) : id;
};

/** `{point=X …}` markers at the start of body paragraphs, moved. */
function moveBodyMarks(body: string, move: (id: string) => string): string {
  return body.replace(/(^|\n)(\{[^}\n]*?\bpoint=)("([^"]*)"|[^\s{}"]+)/g, (all, lead: string, pre: string, value: string, quoted: string | undefined) => {
    const id = quoted ?? value;
    const next = move(id);
    return next === id ? all : `${lead}${pre}${quoted === undefined ? next : `"${next}"`}`;
  });
}

/**
 * „MAKE A BLOCK FROM THIS" (see the file's head for the ids). `text.data` is the text as it stands in the editor; `blockId` the
 * id the new block will be saved with; `look` finds the text's deliveries.
 */
export function makeBlock(text: LibEntry, pick: readonly string[], blockId: string, look: Lookup & { all(): readonly LibEntry[] }, options: { readonly title?: string } = {}): MadeBlock | MakeBlockError {
  const plan = planOf(text.data, { keepEmpty: true });
  const run = pickRun(plan, pick);
  if (typeof run === 'string') return run;
  /* a block other texts include: their coverage (`y4/t3`) and skips would point at the wrong points — refused */
  if (includersOfText(text.id, look).length > 0) return 'used';
  const taken = plan.slice(run.from, run.to + 1);
  const base = Math.min(...taken.map((p) => p.depth));
  const head = taken[0]!;
  const ids = taken.map((p) => p.id);
  const content = movedBy(ids, head.id, false);
  const spot = movedBy(ids, head.id, true);

  const include: PlanPoint = { id: head.id, text: '', depth: base as 0 | 1 | 2, kind: 'thought', note: '', ...(head.short === undefined ? {} : { short: head.short }), include: blockId, skip: [], order: [] };
  const nextPlan = [...plan.slice(0, run.from), include, ...plan.slice(run.to + 1)];
  const title = (options.title ?? '').trim() || head.text.replace(/\s+/g, ' ').trim().slice(0, 120);
  const block: EntryData = {
    title, use: 'block',
    plan: taken.map((p) => pointData({ ...p, depth: Math.max(0, p.depth - base) as 0 | 1 | 2 })),
    parallels: [{ id: 'r1', ref: text.id, relation: 'derived' }]
  };

  const textPatch: Record<string, unknown> = { plan: nextPlan.map(pointData) };
  /* the board: the head stays on the island; points now inside it leave their groups */
  const raw = text.data.board;
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const b = raw as Record<string, unknown>;
    const inside = (id: string): boolean => id.startsWith(head.id + PATH_SEP);
    const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const rec = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object') : []);
    const board: Record<string, unknown> = { ...b };
    if (Array.isArray(b.groups)) {
      /* a moved point stands for the island where it stood; a point in two groups is an error, so the island stays in the first */
      let placed = false;
      board.groups = rec(b.groups).map((g) => {
        const points: string[] = [];
        for (const id of list(g.points)) {
          const next = ids.includes(id) ? head.id : spot(id);
          if (inside(next) || points.includes(next)) continue;
          if (next === head.id) { if (placed && !points.includes(head.id)) continue; placed = true; }
          points.push(next);
        }
        return { ...g, points };
      });
    }
    if (Array.isArray(b.links)) board.links = rec(b.links).map((l) => ({ ...l, from: spot(str(l, 'from')), to: spot(str(l, 'to')) }));
    if (Array.isArray(b.ways)) board.ways = rec(b.ways).map((w) => ({ ...w, points: list(w.points).map(spot) }));
    if (b.pins !== null && typeof b.pins === 'object' && !Array.isArray(b.pins)) board.pins = Object.fromEntries(Object.entries(b.pins as Record<string, unknown>).map(([k, v]) => [spot(k), v]));
    textPatch.board = board;
  }
  if (Array.isArray(text.data.improve)) {
    textPatch.improve = itemsOf(text.data, 'improve').map((n) => ({ ...n, ...(str(n, 'point') === '' ? {} : { point: content(str(n, 'point')) }), ...(str(n, 'after') === '' ? {} : { after: content(str(n, 'after')) }) }));
  }
  const body = str(text.data, 'body');
  if (body !== '') { const next = moveBodyMarks(body, spot); if (next !== body) textPatch.body = next; }

  const moved = new Map<string, string>();
  const deliveries: { id: string; data: EntryData }[] = [];
  for (const d of deliveriesOf(text, look)) {
    let changed = false;
    const coverage = itemsOf(d.data, 'coverage').map((c) => {
      const was = str(c, 'point').trim();
      const now = content(was);
      if (now === was) return c;
      changed = true;
      moved.set(was, now);
      return { ...c, point: now };
    });
    const added = itemsOf(d.data, 'added').map((a) => {
      const was = str(a, 'after').trim();
      const now = was === '' ? was : content(was);
      if (now === was) return a;
      changed = true;
      return { ...a, after: now };
    });
    if (changed) deliveries.push({ id: d.id, data: { ...d.data, coverage, ...(Array.isArray(d.data.added) ? { added } : {}) } });
  }
  for (const id of ids) moved.set(id, content(id));
  return { block, plan: nextPlan, include, moved, textPatch, deliveries };
}

/**
 * What „make a block" saves, in ONE save: the new block, the text with its new plan (not only the editor's draft — the deliveries
 * already name `z5/X`, so the text must say the same at the same moment), and the moved deliveries.
 */
export function makeBlockSaves(text: LibEntry, made: MadeBlock, blockId: string): { readonly id: string; readonly kind: string; readonly data: EntryData }[] {
  return [
    { id: blockId, kind: 'text', data: made.block },
    { id: text.id, kind: text.kind, data: { ...text.data, ...made.textPatch } },
    ...made.deliveries.map((d) => ({ id: d.id, kind: 'delivery', data: d.data }))
  ];
}

/* -- Use a block --------------------------------------------------------------------------------------------------------- */

/** „Use a block": an include point after the point at `after` and the points below it (or at the end), at that point's depth. */
export function insertInclude(plan: readonly PlanPoint[], after: number, blockId: string, id: string): PlanPoint[] {
  const at = after < 0 || after >= plan.length ? plan.length : (() => { let j = after + 1; while (j < plan.length && plan[j]!.depth > plan[after]!.depth) j += 1; return j; })();
  const depth = after < 0 || after >= plan.length ? 0 : plan[after]!.depth;
  const point: PlanPoint = { id, text: '', depth, kind: 'thought', note: '', include: blockId, skip: [], order: [] };
  return [...plan.slice(0, at), point, ...plan.slice(at)];
}

/**
 * Another block for an include point: the point gets a NEW id, so coverage written for the old block (`z5/t1`) does not count
 * for the new block's `t1` — those rows show as unknown points in the delivery until removed.
 */
export function changeInclude(plan: readonly PlanPoint[], id: string, blockId: string, freshId: string): PlanPoint[] {
  return plan.map((p) => (p.id === id ? { ...p, id: freshId, include: blockId, skip: [], order: [] } : p));
}

/**
 * A delivery's coverage against the opened plan of its texts: the rows to mark (include points are headings, not rows; a point the
 * plan leaves out only when it has coverage) and the coverage items naming no row — an include point's own id included, so it is
 * shown (and kept) as unknown instead of being dropped by the next write.
 */
export function coverageLayout(points: readonly FlatPoint[], coverage: readonly CoverageItem[]): { rows: FlatPoint[]; orphans: CoverageItem[] } {
  const named = new Set(coverage.map((c) => c.point));
  const rows = points.filter((p) => p.kind !== 'block' && (!p.skipped || named.has(p.id)));
  const known = new Set(points.filter((p) => p.kind !== 'block').map((p) => p.id));
  return { rows, orphans: coverage.filter((c) => !known.has(c.point)) };
}

/** Would this text, with this plan, include itself (directly or through blocks)? The chain of texts, or `null`. */
export function cycleWith(textId: string, plan: readonly PlanPoint[], look: Lookup): string[] | null {
  return includeCycle(textId, (id) => {
    if (id === textId) return plan.map((p) => ({ ...p, include: p.include === undefined ? undefined : resolveText(look, p.include)?.id ?? p.include }));
    const x = look.get(id);
    return x === undefined ? undefined : planOf(x.data).map((p) => ({ ...p, include: p.include === undefined ? undefined : resolveText(look, p.include)?.id ?? p.include }));
  });
}

/** The top points of a block (depth 0) in the order a use takes them: `order` first (as named), the others after. */
export function topOrder(block: LibEntry, order: readonly string[]): string[] {
  const tops = planOf(block.data).filter((p) => p.depth === 0).map((p) => p.id);
  const named = order.filter((id) => tops.includes(id));
  return [...new Set([...named, ...tops])];
}

/** Move one top point of a block up or down in a use's order; the natural order is stored as `[]`. */
export function moveInOrder(block: LibEntry, order: readonly string[], id: string, by: -1 | 1): string[] {
  const now = topOrder(block, order);
  const at = now.indexOf(id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= now.length) return [...order];
  [now[at], now[to]] = [now[to]!, now[at]!];
  const natural = planOf(block.data).filter((p) => p.depth === 0).map((p) => p.id);
  return now.every((x, i) => x === natural[i]) ? [] : now;
}
