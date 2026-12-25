/**
 * 2026-12-04 — GROSSE KARTEN (Eigentümer: „eine wirklich riesige Karte — beim Bewegen und Zoomen ruckelt es; nicht alles mit
 * allen Angaben zeigen; auf dem Rechner und auf dem Telefon brauchbar") — was der Zeichner (`WorldPillars.tsx`) EINMAL je Szene
 * vorrechnet und was er je Bild nur noch nachschlägt. Rein (ohne Canvas), geprüft in `scripts/app-wm-lod-check.mjs`.
 * <code>
 *   Spuren    je Spur vier Vereinfachungen (die Gleise kommen aus einem 7-Einheiten-Raster: Hunderte Punkte je Spur) mit dem
 *             geraden Stück bis zum gezeichneten Rand, ihr Rahmen, ihre Länge, die Orte ihrer Zeichen; ein Raster über ihre
 *             Strecken: Treffen mit dem Zeiger, ohne alle Spuren durchzugehen. Gezeichnet werden sie je Bild in BILDPUNKTEN (nie
 *             in das Bild des Bodens gerastert): ihre Breite folgt dem Zoom ohne Verzug, je Strichart ein einziger Pfad, nur was
 *             im Bild liegt, so grob, wie der Zoom erlaubt
 *   Stufen    nach der Grösse einer Säule im Bild: fern ein Stab mit Punkt in der Farbe des Standes (keine Schrift, kein
 *             Verlauf), mittel die Säule mit Ring, nah alles; die Namen der Scheiben nur am gewählten oder überfahrenen Turm
 *             oder ganz nah; ein Finger neben einer fernen Säule trifft sie
 *   Boden     eine Grundlage über die ganze Welt (immer da, auch beim Ziehen) und, in Ruhe, ein schärferer Ausschnitt
 *   Grenzen   nie weiter hinaus, als dass die ganze Welt etwa das halbe Bild füllt; auf dem Telefon höchstens 1,5-fache Auflösung
 * </code>
 * Gemessen (2026-12-04, Edge ohne Fenster, 2 000 Türme): Ziehen fern 40 → 9 ms je Bild (Schreibtisch), 172 → 26 ms (Telefon,
 * vierfach gedrosselt); Zoomen ohne Bilder über 100 ms (früher bis über eine Sekunde, wenn der Boden neu gerastert wurde).
 */

import type { View } from './wmCamera';
import type { SceneLane } from './wmScene';

type RimLane = Pick<SceneLane, 'points' | 'from' | 'to' | 'fromR' | 'toR' | 'fromHome'>;

/** Die zwei Randstücke einer Spur: der Punkt am gezeichneten Rand der Säule an jedem Ende (oder keiner, wo die Spur schon dort ist). */
function rimEnds(lane: RimLane, width: number): { readonly head: readonly [number, number] | null; readonly tail: readonly [number, number] | null } {
  const p = lane.points;
  if (p.length < 4) return { head: null, tail: null };
  const ext = (cx: number, cy: number, r: number, px: number, py: number): [number, number] | null => {
    if (r <= 0) return null;
    const d = Math.hypot(px - cx, py - cy);
    if (d <= r + 0.5) return null;
    return [cx + ((px - cx) / d) * r, cy + ((py - cy) / d) * r];
  };
  return {
    head: lane.fromHome ? null : ext(lane.from[0], lane.from[1], lane.fromR * width, p[0], p[1]),
    tail: ext(lane.to[0], lane.to[1], lane.toR * width, p[p.length - 2], p[p.length - 1])
  };
}

/** Die Spur mit dem geraden Stück vom vollen bis zum gezeichneten Rand an beiden Enden (§4.7). */
export function withRims(lane: RimLane, width: number): number[] {
  const { head, tail } = rimEnds(lane, width);
  return [...(head ?? []), ...lane.points, ...(tail ?? [])];
}

/** Ein Punkt in `t` (0–1) entlang einer Linie, mit ihrer Richtung. */
export function along(p: ArrayLike<number>, t: number): { x: number; y: number; a: number } {
  let total = 0;
  for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  let want = total * t;
  for (let i = 2; i < p.length; i += 2) {
    const seg = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (want <= seg || i === p.length - 2) {
      const k = seg === 0 ? 0 : Math.min(1, want / seg);
      return { x: p[i - 2] + (p[i] - p[i - 2]) * k, y: p[i - 1] + (p[i + 1] - p[i - 1]) * k, a: Math.atan2(p[i + 1] - p[i - 1], p[i] - p[i - 2]) };
    }
    want -= seg;
  }
  return { x: p[0] ?? 0, y: p[1] ?? 0, a: 0 };
}

/**
 * Eine Linie vereinfacht (Douglas–Peucker): weg fällt jeder Punkt, der weniger als `tol` Einheiten von der Linie zwischen seinen
 * behaltenen Nachbarn abweicht. Die Gleise kommen aus einem feinen Raster (`wmTracks.ts`, 7 Einheiten) — Hunderte Punkte je Spur,
 * die fern alle auf denselben Bildpunkt fallen.
 */
export function simplify(p: ArrayLike<number>, tol: number): Float64Array {
  const n = p.length >> 1;
  if (n <= 2) return Float64Array.from(p as ArrayLike<number>);
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack: number[] = [0, n - 1];
  while (stack.length > 0) {
    const b = stack.pop()!, a = stack.pop()!;
    const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    let far = -1, fd = tol;
    for (let i = a + 1; i < b; i += 1) {
      const px = p[i * 2] - ax, py = p[i * 2 + 1] - ay;
      const d = L === 0 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / L;
      if (d > fd) { fd = d; far = i; }
    }
    if (far >= 0) { keep[far] = 1; stack.push(a, far, far, b); }
  }
  let m = 0;
  for (let i = 0; i < n; i += 1) m += keep[i];
  const out = new Float64Array(m * 2);
  for (let i = 0, j = 0; i < n; i += 1) if (keep[i] === 1) { out[j] = p[i * 2]; out[j + 1] = p[i * 2 + 1]; j += 2; }
  return out;
}

/** Die Stufen der Vereinfachung (Einheiten): je Bild die gröbste, die auf dem Schirm unter einem halben Bildpunkt bleibt. */
export const SIMPLIFY_TOL: readonly number[] = [0.35, 1.5, 6, 24];
/** Welche Stufe bei `s` Bildpunkten je Einheit (die gröbste mit tol·s ≤ 0,5). */
export function simplifyLevel(s: number): number {
  let level = 0;
  for (let i = 0; i < SIMPLIFY_TOL.length; i += 1) if (SIMPLIFY_TOL[i] * s <= 0.5) level = i;
  return level;
}

/** Der Anfang einer Linie bis zum Anteil `t` (0–1) ihrer Länge, in einem Gang. */
export function partLine(p: ArrayLike<number>, t: number): number[] {
  if (p.length < 4) return Array.from(p);
  let total = 0;
  for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  let want = total * Math.max(0, Math.min(1, t));
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const seg = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (want <= seg) {
      const k = seg === 0 ? 0 : want / seg;
      out.push(p[i - 2] + (p[i] - p[i - 2]) * k, p[i - 1] + (p[i + 1] - p[i - 1]) * k);
      return out;
    }
    out.push(p[i], p[i + 1]);
    want -= seg;
  }
  return out;
}

/** Eine Spur, fertig für das Bild: Punkte (mit Rand), Rahmen, Länge — Weltkoordinaten. */
export interface LaneGeo {
  /** Die feinsten Punkte (Stufe 0, mit Rand): Treffen, Punkte der Schritte, Rahmen und Länge. */
  readonly pts: Float64Array;
  /** Dieselbe Linie vereinfacht, je Stufe von `SIMPLIFY_TOL` (zum Zeichnen). */
  readonly lods: readonly Float64Array[];
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly len: number;
  /** Die Winkel der Richtung (bei 84 % und, auf dem Weg, bei 55 %) und das Schloss (20 %): Ort und Richtung, einmal gerechnet. */
  readonly at84: { readonly x: number; readonly y: number; readonly a: number };
  readonly at55: { readonly x: number; readonly y: number; readonly a: number };
  readonly at20: { readonly x: number; readonly y: number; readonly a: number };
}

export interface LaneIndex {
  /** Je Spur der Szene (gleiche Reihenfolge wie `scene.lanes`). */
  readonly geo: readonly LaneGeo[];
  readonly cell: number;
  /** Je Feld die Spuren, deren Strecken es berühren (aufsteigend, jede einmal). */
  readonly cells: ReadonlyMap<number, readonly number[]>;
}

const OFF = 1 << 15;
const cellKey = (cx: number, cy: number): number => (cx + OFF) * (OFF * 2) + (cy + OFF);

/**
 * Die Vereinfachungen einer Spur hängen nur an ihren Punkten (nicht an der Breite der Säulen): einmal je Spur gerechnet und
 * gemerkt — zieht jemand am Regler der Breite, kommen nur die zwei Randstücke neu dazu.
 */
const CORE = new WeakMap<readonly number[], readonly Float64Array[]>();
function coreOf(points: readonly number[]): readonly Float64Array[] {
  let c = CORE.get(points);
  if (c === undefined) {
    const breaks = LINE_BREAKS.get(points);
    c = SIMPLIFY_TOL.map((tol) => (breaks === undefined || breaks.length === 0 ? simplify(points, tol) : simplifyPieces(points, tol, breaks)));
    CORE.set(points, c);
  }
  return c;
}

/**
 * 2026-12-25 (paths bundled, `regions/rgTrails.ts`) — a line made of shared pieces (trunks several paths run on) names the points
 * where one piece meets the next. Each piece is simplified alone: lines that share a trunk keep exactly one line at every level.
 */
export const LINE_BREAKS = new WeakMap<readonly number[], readonly number[]>();
export function simplifyPieces(p: ArrayLike<number>, tol: number, breaks: readonly number[]): Float64Array {
  const n = p.length >> 1, out: number[] = [];
  let from = 0;
  for (const b of [...breaks, n - 1]) {
    if (b <= from || b > n - 1) continue;
    const part = simplify(Array.prototype.slice.call(p, from * 2, b * 2 + 2) as number[], tol);
    for (let i = out.length === 0 ? 0 : 2; i < part.length; i += 1) out.push(part[i]);
    from = b;
  }
  return out.length >= 4 ? Float64Array.from(out) : simplify(p, tol);
}

/** Die Spuren einer Szene vorrechnen (einmal je Szene und Breite der Säulen). */
export function laneIndex(lanes: readonly RimLane[], pillarWidth: number, cell = 96): LaneIndex {
  const geo: LaneGeo[] = [];
  const cells = new Map<number, number[]>();
  lanes.forEach((lane, i) => {
    /* Die Randstücke: vom vollen bis zum gezeichneten Rand (wie `withRims`), um jede Stufe gelegt. */
    const ends = rimEnds(lane, pillarWidth);
    const head = ends.head ?? [], tail = ends.tail ?? [];
    const lods = coreOf(lane.points).map((c) => {
      if (head.length === 0 && tail.length === 0) return c;
      const out = new Float64Array(c.length + head.length + tail.length);
      out.set(head, 0); out.set(c, head.length); out.set(tail, head.length + c.length);
      return out;
    });
    const pts = lods[0];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
    for (let k = 0; k < pts.length; k += 2) {
      x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]);
      if (k > 0) {
        len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
        /* Die Strecke in jedes Feld ihres Rahmens (Strecken sind kurz: der Rahmen ist eng genug). */
        const ax = Math.floor(Math.min(pts[k - 2], pts[k]) / cell), bx = Math.floor(Math.max(pts[k - 2], pts[k]) / cell);
        const ay = Math.floor(Math.min(pts[k - 1], pts[k + 1]) / cell), by = Math.floor(Math.max(pts[k - 1], pts[k + 1]) / cell);
        for (let cx = ax; cx <= bx; cx += 1) for (let cy = ay; cy <= by; cy += 1) {
          const key = cellKey(cx, cy);
          const at = cells.get(key);
          if (at === undefined) cells.set(key, [i]); else if (at[at.length - 1] !== i) at.push(i);
        }
      }
    }
    const marks = { at84: along(pts, 0.84), at55: along(pts, 0.55), at20: along(pts, 0.2) };
    geo.push(Number.isFinite(x0) ? { pts, lods, x0, y0, x1, y1, len, ...marks } : { pts, lods, x0: 0, y0: 0, x1: 0, y1: 0, len: 0, ...marks });
  });
  return { geo, cell, cells };
}
/** Abstand eines Punktes zu einer Strecke. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2));
  return Math.hypot(px - (ax + (bx - ax) * k), py - (ay + (by - ay) * k));
}

/**
 * Die Spur unter einem Bodenpunkt (Abstand unter `tol` Einheiten, die nächste gewinnt), sonst −1 — über das Raster der Strecken,
 * nur die Spuren der Felder in Reichweite. `skip`: Spuren, die gerade nicht gezeichnet sind (Vertiefungen fern).
 */
export function nearestLane(ix: LaneIndex, gx: number, gy: number, tol: number, skip?: (i: number) => boolean): number {
  let best = -1;
  let bd = tol;
  const seen = new Set<number>();
  const c0x = Math.floor((gx - tol) / ix.cell), c1x = Math.floor((gx + tol) / ix.cell);
  const c0y = Math.floor((gy - tol) / ix.cell), c1y = Math.floor((gy + tol) / ix.cell);
  for (let cx = c0x; cx <= c1x; cx += 1) for (let cy = c0y; cy <= c1y; cy += 1) {
    for (const i of ix.cells.get(cellKey(cx, cy)) ?? []) {
      if (seen.has(i) || skip?.(i) === true) continue;
      seen.add(i);
      const p = ix.geo[i].lods[0];
      for (let k = 2; k < p.length; k += 2) {
        const d = segDist(gx, gy, p[k - 2], p[k - 1], p[k], p[k + 1]);
        if (d < bd) { bd = d; best = i; }
      }
    }
  }
  return best;
}

/** Das Rechteck des Bodens (Weltkoordinaten), das im Bild liegt — die vier Ecken auf den Boden, mit Rand `pad` Bildpunkte. */
export function groundView(v: View, w: number, h: number, pad = 0): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [sx, sy] of [[-pad, -pad], [w + pad, -pad], [-pad, h + pad], [w + pad, h + pad]] as const) {
    const rx = (sx - v.ox) / v.s, ry = -(sy - v.oy) / (v.fore * v.s);
    const gx = v.cx + rx * v.ca + ry * v.sa, gy = v.cy - rx * v.sa + ry * v.ca;
    x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy);
  }
  return { x0, y0, x1, y1 };
}

/** Überschneidet ein Rahmen (Welt) das Rechteck des Bildes? */
export const meets = (g: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }, r: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }, grow = 0): boolean =>
  g.x1 + grow >= r.x0 && g.x0 - grow <= r.x1 && g.y1 + grow >= r.y0 && g.y0 - grow <= r.y1;

/**
 * DIE STUFEN EINER SÄULE nach ihrem Halbmesser im Bild (Bildpunkte): unter `LOD_DOT` ein Stab mit Punkt (flach, in der Farbe des
 * Standes — kein Verlauf, keine Stufen, keine Schrift), bis `LOD_FULL` die Säule ohne Verlauf, darüber alles.
 */
export const LOD_DOT = 2.6;
export const LOD_FULL = 7;
export type PillarLod = 'dot' | 'plain' | 'full';
export const lodOf = (rx: number): PillarLod => (rx < LOD_DOT ? 'dot' : rx < LOD_FULL ? 'plain' : 'full');

/**
 * 2026-12-04 — TIPPEN AUF DEM TELEFON: eine ferne Säule ist nur ein paar Bildpunkte breit. Trifft ein Finger keine Säule, gilt
 * die nächste KLEINE Säule (Halbmesser unter `small`) bis `tol` Bildpunkte neben ihrem Mantel — die vorderste gewinnt bei
 * gleichem Abstand. −1: keine.
 */
export function nearSmall(list: readonly { readonly x: number; readonly top: number; readonly bottom: number; readonly rx: number }[], x: number, y: number, tol = 14, small = 8): number {
  let best = -1, bd = tol;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const d = list[i];
    if (d.rx >= small) continue;
    const dy = y < d.top ? d.top - y : y > d.bottom ? y - d.bottom : 0;
    const dist = Math.hypot(Math.max(0, Math.abs(x - d.x) - d.rx), dy);
    if (dist < bd) { bd = dist; best = i; }
  }
  return best;
}

/**
 * 2026-12-04 (Eigentümer: „auf jeder Säule übereinander die Namen ihrer Karten") — DIE NAMEN DER SCHEIBEN nur am gewählten oder
 * überfahrenen Turm, oder ganz nah (eine Säule so breit, dass nur wenige ins Bild passen).
 */
export const DISC_NAMES_NEAR = 64;
export const discNamesShown = (rx: number, chosen: boolean, hovered: boolean): boolean => chosen || hovered || rx >= DISC_NAMES_NEAR;

/**
 * 2026-12-04 — DIE GRENZE HINAUS: nie weiter, als dass die ganze Welt (Halbmesser `radius`) gut das halbe Bild füllt — darüber
 * hinaus wird eine grosse Welt nur ein Fleck, und das Zeichnen kostet dasselbe.
 */
export const minZoom = (radius: number, w: number, h: number): number => Math.max(0.002, (0.45 * Math.min(w, h)) / Math.max(1, 2 * radius));

/**
 * DIE AUFLÖSUNG DES BILDES: höchstens 2 (wie bisher); auf einem Telefon mit einer grossen Welt höchstens 1,5 — die Schrift bleibt
 * scharf genug, die Fläche (und die Zeit je Bild) ist fast halb so gross.
 */
export const canvasDpr = (dpr: number, phone: boolean, places: number): number => Math.max(1, Math.min(dpr || 1, phone && places > 300 ? 1.5 : 2));

/** Die Grundlage des Bodens: die ganze Welt, die längere Seite höchstens `max` Bildpunkte (Telefon kleiner). */
export function baseRaster(e: { readonly cx: number; readonly cy: number; readonly radius: number }, margin: number, max: number): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly k: number } {
  const x0 = e.cx - e.radius - margin, x1 = e.cx + e.radius + margin, y0 = e.cy - e.radius - margin, y1 = e.cy + e.radius + margin;
  return { x0, y0, x1, y1, k: max / Math.max(x1 - x0, y1 - y0) };
}

/**
 * Braucht das Bild einen schärferen Ausschnitt des Bodens? Nur, wenn die Grundlage deutlich gröber ist als das Bild (mehr als
 * `ratio`-fach) — sonst genügt sie.
 */
export const wantsDetail = (baseK: number, s: number, dpr: number, ratio = 1.6): boolean => s * dpr > baseK * ratio;

/** Ein Ausschnitt deckt das Bild noch und ist fein genug (nicht über `coarse`-fach gröber als jetzt nötig). */
export function detailFits(layer: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly k: number }, want: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }, s: number, dpr: number, coarse = 0.6): boolean {
  return want.x0 >= layer.x0 - 1 && want.y0 >= layer.y0 - 1 && want.x1 <= layer.x1 + 1 && want.y1 <= layer.y1 + 1 && layer.k >= s * dpr * coarse && layer.k <= s * dpr * 2.5;
}
