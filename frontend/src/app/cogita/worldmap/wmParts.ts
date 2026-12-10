/**
 * 2026-12-10 — EINE WELT IN TEILEN AUF DER KARTE (COGITA.md §19, `cogita/worldScope.ts`): was nicht geladen ist, aber gebraucht wird
 * (Türme anderer Teile, die geladene Türme voraussetzen), steht GRAU an seiner gespeicherten Stelle — ausserhalb der Umrisse der
 * geladenen Teile; jeder geladene Teil hat einen Umriss mit seinem Namen. Beides liegt nicht im Modell der Welt: kein Weg, keine
 * Zahl und kein Ziel führt zu einem grauen Turm. Rein — `app-world-index-check` prüft es.
 */

/** Ein grauer Turm: ausserhalb der geladenen Teile, nur zum Sehen (ein Klick sagt, in welchem Teil er liegt). */
export interface Ghost {
  readonly id: string;
  readonly label: string;
  /** Der Teil, in dem er liegt ("" — ohne Teil). */
  readonly part: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Der Umriss eines geladenen Teils: ein Vieleck in Weltkoordinaten (x, y, x, y …) und sein Name, oben angeschrieben. */
export interface Outline {
  readonly key: string;
  readonly name: string;
  readonly points: readonly number[];
  /** Wo der Name steht (der höchste Punkt). */
  readonly label: { readonly x: number; readonly y: number };
}

/** Wie weit der Umriss um die Türme liegt (Welteinheiten, zum Radius dazu). */
export const OUTLINE_PAD = 26;
/** Der Radius eines grauen Turms (ohne gespeicherten). */
export const GHOST_R = 22;

/** Die konvexe Hülle (monotone Kette); Punkte als [x, y]. */
export function hull(points: readonly (readonly [number, number])[]): [number, number][] {
  const p = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  if (p.length <= 2) return p.map((q) => [q[0], q[1]]);
  const cross = (o: readonly [number, number], a: readonly [number, number], b: readonly [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: (readonly [number, number])[] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop(); lower.push(q); }
  const upper: (readonly [number, number])[] = [];
  for (let i = p.length - 1; i >= 0; i -= 1) { const q = p[i]!; while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)].map((q) => [q[0], q[1]]);
}

/**
 * DIE UMRISSE: je Teil die Hülle seiner Türme (jeder als Kreis aus 12 Punkten, Radius + `pad`). Türme ohne Teil (`partOf` →
 * undefined) bekommen keinen. Reihenfolge: wie `order` (sonst nach Namen).
 */
export function outlinesOf(
  places: readonly { readonly id: string; readonly x: number; readonly y: number; readonly r: number }[],
  partOf: (id: string) => string | undefined,
  nameOf: (key: string) => string,
  pad = OUTLINE_PAD
): Outline[] {
  const by = new Map<string, [number, number][]>();
  for (const p of places) {
    const key = partOf(p.id);
    if (key === undefined) continue;
    const list = by.get(key) ?? [];
    const R = p.r + pad;
    for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; list.push([p.x + Math.cos(a) * R, p.y + Math.sin(a) * R]); }
    by.set(key, list);
  }
  return [...by].sort(([a], [b]) => nameOf(a).localeCompare(nameOf(b))).map(([key, pts]) => {
    const h = hull(pts);
    let top = h[0] ?? [0, 0];
    for (const q of h) if (q[1] < top[1]) top = q;
    return { key, name: nameOf(key), points: h.flat(), label: { x: top[0], y: top[1] } };
  });
}

/**
 * DIE GRAUEN TÜRME: die ausserhalb mit gespeicherter Stelle (`positions` — die Lage der ganzen Welt, `worldmap`); ohne Stelle nicht
 * gezeichnet (wohin, wüsste nur die ganze Welt). Kennungen klein verglichen.
 */
export function ghostsOf(
  outside: ReadonlySet<string>,
  positions: Readonly<Record<string, readonly [number, number]>>,
  labelOf: (id: string) => string,
  partOf: (id: string) => string,
  r = GHOST_R
): Ghost[] {
  const out: Ghost[] = [];
  for (const [id, pos] of Object.entries(positions)) {
    const l = id.toLowerCase();
    if (!outside.has(l)) continue;
    out.push({ id, label: labelOf(id), part: partOf(l), x: pos[0], y: pos[1], r });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Liegt ein Punkt in einem Umriss (Strahl-Test)? */
export function insideOutline(o: Pick<Outline, 'points'>, x: number, y: number): boolean {
  const p = o.points;
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i]!, yi = p[i + 1]!, xj = p[j]!, yj = p[j + 1]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
