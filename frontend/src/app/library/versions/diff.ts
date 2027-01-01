/**
 * VERSIONS — WHICH WORDS ARE THE SAME IN TWO WORDINGS, word by word (the shortest way from one to the other, Myers 1986). For two versions side
 * by side, for a division that goes along when its words are corrected, for "one word is different". Pure.
 */

/** A stretch of words: `a` from–to in the first, `b` in the second (the end not included). */
export interface Stretch { readonly same: boolean; readonly a: readonly [number, number]; readonly b: readonly [number, number] }

/** More steps than this are not looked for: two texts that have little in common are simply different. */
const MOST_STEPS = 3000;

export function diffWords(a: readonly string[], b: readonly string[]): Stretch[] {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const pairs = middle(a.slice(head, a.length - tail), b.slice(head, b.length - tail));
  const out: Stretch[] = [];
  const add = (same: boolean, a0: number, a1: number, b0: number, b1: number) => {
    if (a0 === a1 && b0 === b1) return;
    const last = out[out.length - 1];
    if (last !== undefined && last.same === same) out[out.length - 1] = { same, a: [last.a[0], a1], b: [last.b[0], b1] };
    else out.push({ same, a: [a0, a1], b: [b0, b1] });
  };
  add(true, 0, head, 0, head);
  let i = head, j = head;
  for (const [x, y] of pairs) { add(false, i, x + head, j, y + head); add(true, x + head, x + head + 1, y + head, y + head + 1); i = x + head + 1; j = y + head + 1; }
  add(false, i, a.length - tail, j, b.length - tail);
  add(true, a.length - tail, a.length, b.length - tail, b.length);
  return out;
}

/** The pairs of equal words on the shortest way; none if it is too long. */
function middle(a: readonly string[], b: readonly string[]): [number, number][] {
  const n = a.length, m = b.length;
  if (n === 0 || m === 0) return [];
  const most = Math.min(n + m, MOST_STEPS), at = new Int32Array(2 * most + 3), trail: Int32Array[] = [], mid = most + 1;
  for (let d = 0; d <= most; d += 1) {
    trail.push(at.slice(mid - d - 1, mid + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && at[mid + k - 1]! < at[mid + k + 1]!) ? at[mid + k + 1]! : at[mid + k - 1]! + 1;
      while (x < n && x - k < m && a[x] === b[x - k]) x += 1;
      at[mid + k] = x;
      if (x >= n && x - k >= m) return back(trail, n, m);
    }
  }
  return [];
}
function back(trail: readonly Int32Array[], n: number, m: number): [number, number][] {
  const out: [number, number][] = [];
  let x = n, y = m;
  for (let d = trail.length - 1; d >= 0; d -= 1) {
    const at = trail[d]!, get = (k: number) => at[k + d + 1]!, k = x - y;
    const from = k === -d || (k !== d && get(k - 1) < get(k + 1)) ? k + 1 : k - 1;
    const px = d === 0 ? 0 : get(from), py = d === 0 ? 0 : px - from;
    while (x > px && y > py) { x -= 1; y -= 1; out.push([x, y]); }
    x = px; y = py;
  }
  return out.reverse();
}

/** How much two wordings have in common, 0 to 1. */
export const likeness = (a: readonly string[], b: readonly string[]): number =>
  (a.length + b.length === 0 ? 1 : (2 * diffWords(a, b).reduce((n, s) => n + (s.same ? s.a[1] - s.a[0] : 0), 0)) / (a.length + b.length));
