/**
 * LINEAR ALGEBRA FOR A SCENE'S EQUATIONS (`solve.ts`) — small systems (a few dozen unknowns), solved several hundred
 * times a second on a phone.
 *
 * `Factor` keeps what it learned: the first time it looks for a good order of elimination (few new entries, safe
 * pivots) and remembers which entries can be different from zero; after that it only repeats the arithmetic on them.
 * A pivot that has become too small makes it look again; when none can be found the system is singular — then
 * `analyse` says why: which unknowns are not determined (null vectors) and which equations repeat or contradict each
 * other (left null vectors).
 *
 * Matrices are dense row by row (`a[i*n + j]`) in a Float64Array. Pure, no imports.
 */

const SMALL = 1e-11;

export class Factor {
  private readonly lu: Float64Array;
  private readonly rowScale: Float64Array;
  private readonly rows: Int32Array;
  private readonly cols: Int32Array;
  /** Per pivot: the rows below it and the columns right of it that can be different from zero. */
  private below: Int32Array[] = [];
  private right: Int32Array[] = [];
  private planned = false;
  private readonly y: Float64Array;

  /** `pattern[i]`: the unknowns equation i can depend on; `colScale`: a typical size of each unknown. */
  constructor(readonly n: number, private readonly pattern: readonly (readonly number[])[], private readonly colScale: Float64Array) {
    this.lu = new Float64Array(n * n);
    this.rowScale = new Float64Array(n);
    this.rows = new Int32Array(n);
    this.cols = new Int32Array(n);
    this.y = new Float64Array(n);
  }

  /** Factor `a` (not changed). `false`: singular. */
  factor(a: Float64Array): boolean {
    this.load(a);
    if (this.planned && this.repeat()) return true;
    this.load(a);
    this.planned = this.plan();
    return this.planned;
  }

  private load(a: Float64Array): void {
    const { n, lu, rowScale, colScale } = this;
    for (let i = 0; i < n; i += 1) {
      let most = 0;
      for (let j = 0; j < n; j += 1) { const v = a[i * n + j]! * colScale[j]!; lu[i * n + j] = v; const m = Math.abs(v); if (m > most) most = m; }
      const s = most > 0 && Number.isFinite(most) ? 1 / most : 1;
      rowScale[i] = s;
      for (let j = 0; j < n; j += 1) lu[i * n + j] = lu[i * n + j]! * s;
    }
  }

  private repeat(): boolean {
    const { n, lu, rows, cols } = this;
    for (let k = 0; k < n; k += 1) {
      const p = rows[k]! * n;
      const q = cols[k]!;
      const pivot = lu[p + q]!;
      const below = this.below[k]!;
      let most = Math.abs(pivot);
      for (let b = 0; b < below.length; b += 1) { const m = Math.abs(lu[below[b]! * n + q]!); if (m > most) most = m; }
      if (!(Math.abs(pivot) > 1e-9) || Math.abs(pivot) < 1e-4 * most) return false;
      const right = this.right[k]!;
      for (let b = 0; b < below.length; b += 1) {
        const r = below[b]! * n;
        const v = lu[r + q]!;
        if (v === 0) continue;
        const f = v / pivot;
        lu[r + q] = f;
        for (let c = 0; c < right.length; c += 1) { const j = right[c]!; lu[r + j] = lu[r + j]! - f * lu[p + j]!; }
      }
    }
    return true;
  }

  /** Look for the order: among safe pivots the one that makes the fewest new entries. */
  private plan(): boolean {
    const { n, lu, rows, cols } = this;
    const nz: Set<number>[] = this.pattern.map((p) => new Set(p));
    const liveRows = new Set<number>(Array.from({ length: n }, (_v, i) => i));
    const liveCols = new Set<number>(liveRows);
    this.below = [];
    this.right = [];
    for (let k = 0; k < n; k += 1) {
      const inCol = new Map<number, number>();
      const colMax = new Map<number, number>();
      for (const i of liveRows) for (const j of nz[i]!) if (liveCols.has(j)) {
        inCol.set(j, (inCol.get(j) ?? 0) + 1);
        const m = Math.abs(lu[i * n + j]!);
        if (m > (colMax.get(j) ?? 0)) colMax.set(j, m);
      }
      let best: { i: number; j: number; cost: number; size: number } | null = null;
      for (const i of liveRows) {
        const mine = [...nz[i]!].filter((j) => liveCols.has(j));
        for (const j of mine) {
          const size = Math.abs(lu[i * n + j]!);
          const most = colMax.get(j)!;
          if (!(size > SMALL) || size < 0.05 * most) continue;
          const cost = (mine.length - 1) * (inCol.get(j)! - 1);
          if (best === null || cost < best.cost || (cost === best.cost && size > best.size)) best = { i, j, cost, size };
        }
      }
      if (best === null) return false;
      const { i: pi, j: pj } = best;
      rows[k] = pi;
      cols[k] = pj;
      liveRows.delete(pi);
      liveCols.delete(pj);
      const right = [...nz[pi]!].filter((j) => liveCols.has(j));
      const below = [...liveRows].filter((i) => nz[i]!.has(pj));
      const pivot = lu[pi * n + pj]!;
      for (const i of below) {
        const f = lu[i * n + pj]! / pivot;
        lu[i * n + pj] = f;
        for (const j of right) { nz[i]!.add(j); lu[i * n + j] = lu[i * n + j]! - f * lu[pi * n + j]!; }
      }
      this.below.push(Int32Array.from(below));
      this.right.push(Int32Array.from(right));
    }
    return true;
  }

  /** x with A x = b (after `factor` gave true). */
  solve(b: Float64Array, x: Float64Array): void {
    const { n, lu, rows, cols, rowScale, colScale, y } = this;
    for (let i = 0; i < n; i += 1) y[i] = b[i]! * rowScale[i]!;
    for (let k = 0; k < n; k += 1) {
      const v = y[rows[k]!]!;
      if (v === 0) continue;
      const q = cols[k]!;
      const below = this.below[k]!;
      for (let c = 0; c < below.length; c += 1) { const i = below[c]!; y[i] = y[i]! - lu[i * n + q]! * v; }
    }
    for (let k = n - 1; k >= 0; k -= 1) {
      const p = rows[k]!;
      const q = cols[k]!;
      let v = y[p]!;
      const right = this.right[k]!;
      for (let c = 0; c < right.length; c += 1) { const j = right[c]!; v -= lu[p * n + j]! * x[j]!; }
      x[q] = v / lu[p * n + q]!;
    }
    for (let j = 0; j < n; j += 1) x[j] = x[j]! * colScale[j]!;
  }
}

export interface Analysis {
  readonly rank: number;
  /** Directions in the unknowns that change nothing (each of length n, in units of the unknowns). */
  readonly free: Float64Array[];
  /** Combinations `y` of equations that give 0 on the left (each of length n, in units of the given rows) — without equation `row` the rest says the same. */
  readonly repeated: { readonly row: number; readonly y: Float64Array }[];
}

/** WHY A SYSTEM IS SINGULAR — Gauss–Jordan with complete pivoting, the row operations kept. */
export function analyse(a: Float64Array, n: number, colScale: Float64Array): Analysis {
  const m = new Float64Array(n * n);
  const e = new Float64Array(n * n);
  const scale = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let most = 0;
    for (let j = 0; j < n; j += 1) { const v = a[i * n + j]! * colScale[j]!; m[i * n + j] = v; most = Math.max(most, Math.abs(v)); }
    const s = most > 0 && Number.isFinite(most) ? 1 / most : 1;
    scale[i] = s;
    for (let j = 0; j < n; j += 1) m[i * n + j] = m[i * n + j]! * s;
    e[i * n + i] = 1;
  }
  const rowOf: number[] = [];
  const colOf: number[] = [];
  const usedRow = new Array<boolean>(n).fill(false);
  const usedCol = new Array<boolean>(n).fill(false);
  for (let k = 0; k < n; k += 1) {
    let most = 1e-10;
    let pi = -1;
    let pj = -1;
    for (let i = 0; i < n; i += 1) if (!usedRow[i]) for (let j = 0; j < n; j += 1) if (!usedCol[j] && Math.abs(m[i * n + j]!) > most) { most = Math.abs(m[i * n + j]!); pi = i; pj = j; }
    if (pi < 0) break;
    usedRow[pi] = true;
    usedCol[pj] = true;
    rowOf.push(pi);
    colOf.push(pj);
    const d = 1 / m[pi * n + pj]!;
    for (let j = 0; j < n; j += 1) { m[pi * n + j] = m[pi * n + j]! * d; e[pi * n + j] = e[pi * n + j]! * d; }
    for (let i = 0; i < n; i += 1) {
      if (i === pi) continue;
      const f = m[i * n + pj]!;
      if (f === 0) continue;
      for (let j = 0; j < n; j += 1) { m[i * n + j] = m[i * n + j]! - f * m[pi * n + j]!; e[i * n + j] = e[i * n + j]! - f * e[pi * n + j]!; }
    }
  }
  const free: Float64Array[] = [];
  for (let j = 0; j < n; j += 1) {
    if (usedCol[j]) continue;
    const z = new Float64Array(n);
    z[j] = colScale[j]!;
    rowOf.forEach((r, k) => { z[colOf[k]!] = -m[r * n + j]! * colScale[colOf[k]!]!; });
    for (let q = 0; q < n; q += 1) if (Math.abs(z[q]!) < 1e-9 * colScale[q]!) z[q] = 0;
    free.push(z);
  }
  const repeated: { row: number; y: Float64Array }[] = [];
  for (let i = 0; i < n; i += 1) {
    if (usedRow[i]) continue;
    const y = new Float64Array(n);
    for (let j = 0; j < n; j += 1) { const v = e[i * n + j]! * scale[j]!; y[j] = Math.abs(e[i * n + j]!) < 1e-9 ? 0 : v; }
    repeated.push({ row: i, y });
  }
  return { rank: rowOf.length, free, repeated };
}
