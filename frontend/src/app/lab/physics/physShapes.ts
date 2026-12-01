/**
 * 2026-10-18 — DIE FORMEN DER KÖRPER (Fizyka 2D): Kreis und konvexes
 * Vieleck (ein Kasten ist eines mit vier Ecken). Die Ecken stehen um den
 * Schwerpunkt — so dreht sich ein Körper um den Punkt, um den er sich auch in
 * Wirklichkeit dreht, und Masse, Schwerpunkt und Trägheitsmoment kommen aus
 * der Form (Dichte × Fläche × Tiefe der Szene).
 *
 * Ein Vieleck, das nicht konvex ist, wird zu seiner konvexen Hülle — so
 * bleibt die Kollision einfach und sicher; was hohl sein soll (ein Behälter),
 * setzt sich aus mehreren Körpern zusammen.
 */

interface CircleShape {
  readonly kind: 'circle';
  readonly r: number;
}

export interface PolyShape {
  readonly kind: 'poly';
  /** Ecken um den Schwerpunkt, gegen den Uhrzeigersinn. */
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  /** Aussennormalen der Kanten (Kante i: Ecke i → Ecke i+1). */
  readonly nx: Float64Array;
  readonly ny: Float64Array;
  readonly n: number;
  /** Der grösste Abstand einer Ecke vom Schwerpunkt. */
  readonly radius: number;
}

export type Shape = CircleShape | PolyShape;

export type Pt = readonly [number, number];

/** Die konvexe Hülle (Andrew) — gegen den Uhrzeigersinn, ohne doppelte und gerade Ecken. */
export function hull(points: readonly Pt[]): Pt[] {
  const pts = [...points].filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Ein Vieleck aus Punkten (in seinen eigenen Koordinaten): die Form um den Schwerpunkt, und wo der Schwerpunkt liegt. */
export function polyOf(points: readonly Pt[]): { shape: PolyShape; cx: number; cy: number; area: number; inertia: number } | null {
  const h = hull(points).slice(0, 16);
  if (h.length < 3) return null;
  /* Fläche und Schwerpunkt (Dreiecksfächer). */
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < h.length; i += 1) {
    const [x1, y1] = h[i];
    const [x2, y2] = h[(i + 1) % h.length];
    const c = x1 * y2 - x2 * y1;
    area += c / 2;
    cx += (x1 + x2) * c;
    cy += (y1 + y2) * c;
  }
  if (area < 1e-9) return null;
  cx /= 6 * area;
  cy /= 6 * area;
  const n = h.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i += 1) { xs[i] = h[i][0] - cx; ys[i] = h[i][1] - cy; }
  /* Das Flächenträgheitsmoment um den Schwerpunkt (je Flächeneinheit Dichte). */
  let inertia = 0;
  for (let i = 0; i < n; i += 1) {
    const x1 = xs[i]; const y1 = ys[i];
    const x2 = xs[(i + 1) % n]; const y2 = ys[(i + 1) % n];
    const c = x1 * y2 - x2 * y1;
    inertia += c * (x1 * x1 + x1 * x2 + x2 * x2 + y1 * y1 + y1 * y2 + y2 * y2);
  }
  inertia /= 12;
  const nx = new Float64Array(n);
  const ny = new Float64Array(n);
  let radius = 0;
  for (let i = 0; i < n; i += 1) {
    const ex = xs[(i + 1) % n] - xs[i];
    const ey = ys[(i + 1) % n] - ys[i];
    const len = Math.hypot(ex, ey) || 1;
    nx[i] = ey / len;
    ny[i] = -ex / len;
    radius = Math.max(radius, Math.hypot(xs[i], ys[i]));
  }
  return { shape: { kind: 'poly', xs, ys, nx, ny, n, radius }, cx, cy, area, inertia };
}

/** Ein Kasten w × h um seine Mitte. */
export const boxPoints = (w: number, h: number): Pt[] => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

