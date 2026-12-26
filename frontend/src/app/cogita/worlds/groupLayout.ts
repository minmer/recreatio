/**
 * 2026-12-26 — WO DIE WELTEN EINER GRUPPE LIEGEN (documentation/COGITA-WORLDS.md, 4b): eine flache Karte von Scheiben, je Welt eine.
 * <code>
 *   Grösse        Radius max(56, 9·√Türme); zwischen zwei Scheiben bleibt 0,35 · (R₁ + R₂) Wasser
 *   Reihenfolge   erst die Welten, die jeder liest, dann die übrigen; darin die mit mehr Türmen zuerst, dann nach Kennung
 *   Platz         die erste bei (0, 0); jede weitere probiert 24 Richtungen um jede, die schon liegt, und nimmt den Platz mit dem kleinsten
 *                 Σ Bezüge · Abstand + 0,2 · Abstand zur Mitte; bei Gleichstand der kleinere Winkel, dann die Kennung der Nachbarin
 * </code>
 * Was später kommt, verschiebt nie, was schon liegt: eine nicht für jeden lesbare Welt ändert nichts an der Karte, die ein Besucher sieht, und
 * lässt darin auch keine Lücke. Dieselben Welten geben immer dieselbe Karte. Rein; geprüft in `scripts/app-worlds-group-check.mjs`.
 */

/** Eine Welt der Gruppe, soweit sie hier zählt. */
export interface GroupWorld { readonly libraryId: string; readonly open: boolean; readonly towers: number }
/** Wo ihre Scheibe liegt: Mitte und Radius, x nach rechts, y nach unten. */
export interface PlacedWorld { readonly libraryId: string; readonly x: number; readonly y: number; readonly r: number }

const R_MIN = 56, R_TOWER = 9, GAP = 0.35, DIRECTIONS = 24, CENTRE = 0.2;
/** Die Mitten sind ganze Zahlen: so viel darf dadurch vom Wasser fehlen. */
const ROUNDING = 1.5;
const SAME = 1e-6;

/** So gross ist die Scheibe einer Welt mit so vielen Türmen. */
export const groupRadius = (towers: number): number => Math.round(Math.max(R_MIN, R_TOWER * Math.sqrt(Math.max(0, towers))));
/** So weit liegen zwei Mitten mindestens auseinander. */
const apart = (a: number, b: number): number => (1 + GAP) * (a + b);
const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * DIE KARTE. `needs`: wer wen wie oft braucht (`groups.ts` needsBetween); die Richtung zählt nicht. Die Antwort steht in der Reihenfolge,
 * in der gelegt wurde — sie ist auch eine gute Reihenfolge für die Liste und für die Tastatur.
 */
export function layoutGroup(worlds: readonly GroupWorld[], needs: ReadonlyMap<string, ReadonlyMap<string, number>>): PlacedWorld[] {
  const order = [...new Map(worlds.map((w) => [w.libraryId, w])).values()]
    .sort((a, b) => Number(b.open) - Number(a.open) || b.towers - a.towers || byCode(a.libraryId, b.libraryId));
  const ties = (a: string, b: string): number => (needs.get(a)?.get(b) ?? 0) + (needs.get(b)?.get(a) ?? 0);
  const placed: PlacedWorld[] = [];
  for (const w of order) {
    const r = groupRadius(w.towers);
    if (placed.length === 0) { placed.push({ libraryId: w.libraryId, x: 0, y: 0, r }); continue; }
    const pulls = placed.map((p) => ties(w.libraryId, p.libraryId));
    let best: { x: number; y: number; cost: number; turn: number; beside: string } | null = null;
    for (const p of placed) {
      const d = apart(p.r, r);
      for (let turn = 0; turn < DIRECTIONS; turn += 1) {
        const a = (turn * 2 * Math.PI) / DIRECTIONS;
        /* Verglichen wird der genaue Platz (sonst entschiede bei Gleichstand das Runden), gelegt der gerundete. */
        const ex = p.x + d * Math.cos(a), ey = p.y + d * Math.sin(a), x = Math.round(ex), y = Math.round(ey);
        let cost = CENTRE * Math.hypot(ex, ey);
        placed.forEach((q, i) => { if (pulls[i]! > 0) cost += pulls[i]! * Math.hypot(q.x - ex, q.y - ey); });
        const better = best === null || cost < best.cost - SAME
          || (cost <= best.cost + SAME && (turn < best.turn || (turn === best.turn && byCode(p.libraryId, best.beside) < 0)));
        /* Zuletzt, weil am teuersten: liegt dort schon etwas zu nah? */
        if (better && !placed.some((q) => Math.hypot(q.x - x, q.y - y) < apart(q.r, r) - ROUNDING)) best = { x, y, cost, turn, beside: p.libraryId };
      }
    }
    /* Rechts von allem ist immer Platz (für den Fall, dass 24 Richtungen keinen finden). */
    const at = best ?? { x: Math.ceil(Math.max(...placed.map((p) => p.x + (1 + GAP) * p.r)) + (1 + GAP) * r), y: 0 };
    placed.push({ libraryId: w.libraryId, x: at.x, y: at.y, r });
  }
  return placed;
}

/** Der Rahmen um alle Scheiben, mit Rand — für `viewBox`. */
export function groupBox(placed: readonly PlacedWorld[], margin = 0): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  if (placed.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.min(...placed.map((p) => p.x - p.r)) - margin, y = Math.min(...placed.map((p) => p.y - p.r)) - margin;
  return { x, y, w: Math.max(...placed.map((p) => p.x + p.r)) + margin - x, h: Math.max(...placed.map((p) => p.y + p.r)) + margin - y };
}
