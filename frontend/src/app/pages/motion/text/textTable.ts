/**
 * 2026-12-26 — THE TEXTS OF ONE OBJECT AS SHEETS ON A TABLE (owner: "something like a table where we can move the different texts";
 * "the possibility to expand, to collapse these texts … to give more place so that we have a scroll inside"). Pure: what the learner
 * did with the table and what follows from it; `TextView.tsx` draws it, `TextSheet.tsx` one sheet.
 *
 *   folded    only the head of the sheet
 *   size      how much of the table's height it may take: small, middle, large (the text scrolls inside), whole (as long as its text).
 *             Not chosen: whole in one column (a phone); beside others the sheet alone (unfolded) in its column is large, else middle —
 *             so folding one text gives its room to the other
 *   places    the columns from the left, each from the top; until something is moved the first ones lie side by side and
 *             each further one under the shortest column. Another number of columns (a
 *             phone turned, a window made smaller) deals the same order out again
 *   scale     the size of the letters (1: the reading size), smooth between `ZOOM.min` and `ZOOM.max`
 *
 * It is a VIEW: kept for the session under the bench's memory key (`TextObject.keepView`), never in a snapshot, an answer or a grade.
 */

export type SheetSize = 0 | 1 | 2 | 3;
export type SheetWay = 'up' | 'down' | 'left' | 'right';
export type Places = readonly (readonly string[])[];

export interface TableLook {
  readonly scale: number;
  readonly folded: readonly string[];
  readonly size: Readonly<Record<string, SheetSize>>;
  readonly places: Places | null;
}

export const START_LOOK: TableLook = { scale: 1, folded: [], size: {}, places: null };

/** The letters: at the smallest still 12 px, at the largest a few words a line; one tap on + or −. */
export const ZOOM = { min: 0.72, max: 2.6, step: 1.15 } as const;
export const clampScale = (k: number): number => (Number.isFinite(k) ? Math.max(ZOOM.min, Math.min(ZOOM.max, Math.round(k * 1000) / 1000)) : 1);

/** The narrowest column worth reading, and how many there are at most. */
const COLUMN_REM = 27;
const COLUMNS_MOST = 3;
export const columnsFor = (width: number, texts: number, rem = 16): number => Math.max(1, Math.min(COLUMNS_MOST, texts, Math.floor(width / (COLUMN_REM * rem))));

/** The share of the table's height a sheet of each size may take (whole: no limit). */
const SHARE = [0.26, 0.46, 0.94] as const;
/** The least a sheet shows, and its head (rem). */
const LEAST_REM = 7;
const HEAD_REM = 3;
export const limitOf = (size: SheetSize, room: number, rem = 16): number => (size === 3 ? Infinity : Math.round(Math.max(LEAST_REM * rem, room * SHARE[size] - HEAD_REM * rem)));

const deal = (order: readonly string[], cols: number): string[][] => {
  const out: string[][] = Array.from({ length: cols }, () => []);
  order.forEach((id, i) => out[i % cols]!.push(id));
  return out;
};
/** The order across the table, row by row. */
export const rowsOf = (places: Places): string[] => {
  const out: string[] = [];
  for (let r = 0; r < Math.max(0, ...places.map((c) => c.length)); r += 1) for (const c of places) if (c[r] !== undefined) out.push(c[r]!);
  return out;
};
/** Empty columns stand at the end (they take no room; a sheet may be laid into one). */
const tidy = (places: Places): string[][] => [...places.filter((c) => c.length > 0), ...places.filter((c) => c.length === 0)].map((c) => [...c]);

/** Nothing moved yet: the first ones side by side, each further one under the shortest column (a long text keeps its column to itself). */
const spread = (ids: readonly string[], cols: number, long: (id: string) => number): string[][] => {
  const out: string[][] = Array.from({ length: cols }, () => []);
  const sum = out.map(() => 0);
  ids.forEach((id, i) => { const c = i < cols ? i : sum.indexOf(Math.min(...sum)); out[c]!.push(id); sum[c]! += long(id); });
  return out;
};

/** Where each sheet lies now: `cols` columns with every text of `ids` exactly once (`long`: how long a text is, in words). */
export function arranged(places: Places | null, ids: readonly string[], cols: number, long: (id: string) => number = () => 1): string[][] {
  if (places === null) return spread(ids, cols, long);
  const known = new Set(ids);
  const mine = places.map((c) => c.filter((id) => known.delete(id)));
  if (mine.length !== cols) return deal([...rowsOf(mine), ...ids.filter((id) => known.has(id))], cols);
  for (const id of ids) if (known.has(id)) mine.reduce((x, y) => (y.length < x.length ? y : x)).push(id);
  return tidy(mine);
}

/** The sheet laid into column `col` as the `index`-th of those already there (itself not counted). */
export function laid(places: Places, id: string, col: number, index: number): string[][] {
  const out = places.map((c) => c.filter((x) => x !== id));
  out[Math.max(0, Math.min(out.length - 1, col))]!.splice(Math.max(0, index), 0, id);
  return tidy(out);
}

/** One step with a button or an arrow key; null: it cannot go there. */
export function moved(places: Places, id: string, way: SheetWay): string[][] | null {
  const col = places.findIndex((c) => c.includes(id));
  if (col < 0) return null;
  const at = places[col]!.indexOf(id);
  if (way === 'up') return at === 0 ? null : laid(places, id, col, at - 1);
  if (way === 'down') return at === places[col]!.length - 1 ? null : laid(places, id, col, at + 1);
  const to = col + (way === 'left' ? -1 : 1);
  /* alone in the last used column there is nothing to its right to go to */
  if (to < 0 || to >= places.length || (places[to]!.length === 0 && places[col]!.length === 1)) return null;
  return laid(places, id, to, Math.min(at, places[to]!.length));
}

export function sizeOf(look: TableLook, id: string, column: readonly string[], cols: number): SheetSize {
  const own = look.size[id];
  if (own !== undefined) return own;
  if (cols === 1) return 3;
  return column.filter((x) => !look.folded.includes(x)).length <= 1 ? 2 : 1;
}

/**
 * The next size that shows more (or less) of a text `high` px tall. Beside others a sheet MADE large also gets a wider column: `wide`
 * says whether it has it now (null: there is one column only). null: there is nothing more to show (or less to take).
 */
export function nextSize(now: SheetSize, by: 1 | -1, high: number, room: number, wide: boolean | null, rem = 16): SheetSize | null {
  if (by > 0 && wide === false && now >= 2) return now;
  const shown = (s: SheetSize): number => Math.min(high, limitOf(s, room, rem));
  for (let s = now + by; s >= 0 && s <= 3; s += by) {
    const size = s as SheetSize;
    if ((shown(size) - shown(now)) * by > 4 || (wide === (by < 0) && size >= 2 === by > 0)) return size;
  }
  return null;
}

/** A look read back from the session (what does not fit is left out). */
export function readLook(v: unknown): TableLook {
  if (typeof v !== 'object' || v === null) return START_LOOK;
  const o = v as Record<string, unknown>;
  const words = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);
  const size: Record<string, SheetSize> = {};
  if (typeof o.size === 'object' && o.size !== null) for (const [k, s] of Object.entries(o.size)) if (s === 0 || s === 1 || s === 2 || s === 3) size[k] = s;
  return { scale: typeof o.scale === 'number' ? clampScale(o.scale) : 1, folded: words(o.folded), size, places: Array.isArray(o.places) && o.places.length > 0 ? o.places.map(words) : null };
}
