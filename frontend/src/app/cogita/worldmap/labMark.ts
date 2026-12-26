/**
 * 2026-12-22 (workbench order C.8, ledger L2, L8) — A LABORATORY ON THE FLAT MAP (the simple graphics, `WorldPillars`): one quiet
 * symbol with THREE states, the same for every laboratory and subject — nothing of its content, no seals, no defenders:
 * <code>
 *   ruin        two broken wall stubs and a stone or two (stage 0)
 *   building    the walls with a scaffold beside them, the roof only dashed (stages 1–9)
 *   finished    the whole house: walls, a roof, a lit window and a small flag (stage 10); 2026-12-26 (owner): with the done badge (✓)
 * </code>
 * Line art in the map's ink, like its other marks. 2026-12-23 (owner: "a similar size like the towers"): as large as a tower on the
 * screen (its full radius at the view's scale), at its own place among the towers (`rgPlace.ts`). Where the 3D map shows the house
 * up close (level 2, its own region: `low3d`) it stands upright; elsewhere it lies in a ring of a tower's size on the ground — line
 * art only (2026-12-23, owner: no plate under a laboratory; the map shows through the ring).
 * The stage comes from `model/labStage.ts` (the logic gives only a number); this file only draws.
 */

import { mix, rgbCss, type Rgb } from './wmColors';
import { toScr, type View } from './wmCamera';
import type { MapPalette } from './wmDaylight';
import { drawClosedBadge, drawDoneBadge, inkOn, type RegionBuilding, type ScreenBox } from './regions/rgDraw';
import { labLookOf, type LabLook } from './model/labStage';
import { PLACE_R } from './regions/rgPlace';

const ROOF: Rgb = [168, 84, 58];
const WINDOW: Rgb = [255, 208, 122];

/** The glyph of a look at (x, y) — `q` its half size; its base line is at y + 0.8 q. */
export function drawLabGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, q: number, look: LabLook, pal: Pick<MapPalette, 'land' | 'surface' | 'trunk' | 'lit'>, dim: boolean): void {
  const fade = (c: Rgb): Rgb => (dim ? mix(c, pal.land, 0.5) : c);
  const ink = rgbCss(fade(inkOn(pal)));
  const base = y + q * 0.8;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]);
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, q * 0.28);
  if (look === 'ruin') {
    /* Two broken stubs of wall on one base line, a stone lying in front. */
    ctx.beginPath();
    ctx.moveTo(x - q, base); ctx.lineTo(x + q, base);
    ctx.moveTo(x - q, base); ctx.lineTo(x - q, y - q * 0.15); ctx.lineTo(x - q * 0.62, y + q * 0.12); ctx.lineTo(x - q * 0.4, y - q * 0.3); ctx.lineTo(x - q * 0.18, y + q * 0.32); ctx.lineTo(x - q * 0.18, base);
    ctx.moveTo(x + q * 0.32, base); ctx.lineTo(x + q * 0.32, y + q * 0.3); ctx.lineTo(x + q * 0.62, y + q * 0.48); ctx.lineTo(x + q, y + q * 0.22); ctx.lineTo(x + q, base);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(x + q * 0.08, base - q * 0.12, q * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (look === 'building') {
    /* The walls (filled), the roof as a dashed line still to come, a scaffold pole and plank beside them. */
    ctx.fillStyle = rgbCss(fade(pal.surface));
    ctx.beginPath(); ctx.rect(x - q * 0.85, y - q * 0.05, q * 1.5, base - (y - q * 0.05)); ctx.fill(); ctx.stroke();
    ctx.setLineDash([q * 0.3, q * 0.28]); ctx.lineWidth = Math.max(0.8, q * 0.18);
    ctx.beginPath(); ctx.moveTo(x - q * 1.0, y - q * 0.05); ctx.lineTo(x - q * 0.1, y - q * 0.85); ctx.lineTo(x + q * 0.8, y - q * 0.05); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgbCss(fade(mix(pal.trunk, inkOn(pal), 0.25))); ctx.lineWidth = Math.max(1, q * 0.22);
    ctx.beginPath();
    ctx.moveTo(x + q * 1.05, base); ctx.lineTo(x + q * 1.05, y - q * 0.55);
    ctx.moveTo(x - q * 1.15, y + q * 0.3); ctx.lineTo(x + q * 1.3, y + q * 0.3);
    ctx.stroke();
  } else {
    /* The house: walls, a roof, a lit window, a small flag on the roof. */
    ctx.fillStyle = rgbCss(fade(pal.surface));
    ctx.beginPath(); ctx.rect(x - q * 0.85, y - q * 0.05, q * 1.7, base - (y - q * 0.05)); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgbCss(fade(ROOF));
    ctx.beginPath(); ctx.moveTo(x - q * 1.1, y); ctx.lineTo(x, y - q * 0.9); ctx.lineTo(x + q * 1.1, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rgbCss(fade(WINDOW)); ctx.lineWidth = Math.max(0.8, q * 0.16);
    ctx.beginPath(); ctx.rect(x - q * 0.5, y + q * 0.22, q * 0.42, q * 0.36); ctx.fill(); ctx.stroke();
    ctx.lineWidth = Math.max(0.8, q * 0.16);
    ctx.beginPath(); ctx.moveTo(x, y - q * 0.9); ctx.lineTo(x, y - q * 1.45); ctx.stroke();
    ctx.fillStyle = rgbCss(fade(pal.lit));
    ctx.beginPath(); ctx.moveTo(x, y - q * 1.45); ctx.lineTo(x + q * 0.5, y - q * 1.3); ctx.lineTo(x, y - q * 1.15); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/**
 * Every laboratory of the layer at its stage (`stages`: id → 0–10; absent: 0), on the screen; returns where each stands (for taps).
 * Only buildings of kind `lab` are drawn here; the rest of the layer's marks stay `rgDraw.drawMarks`'s. 2026-12-25 (owner): one not open
 * yet (`closed`, `RegionLayer.closed`) carries the closed badge (the lock on a disc) at its top right.
 */
export function drawLabMarks(ctx: CanvasRenderingContext2D, v: View, labs: readonly RegionBuilding[], stages: ReadonlyMap<string, number> | undefined, pal: MapPalette, w: number, h: number, closed?: ReadonlySet<string>): { readonly id: string; readonly box: ScreenBox; readonly pick: boolean }[] {
  const out: { id: string; box: ScreenBox; pick: boolean }[] = [];
  for (const b of labs) {
    if (b.kind !== 'lab') continue;
    const [x, y] = toScr(v, b.x, b.y, 0);
    /* A tower's full radius on the screen (readable however far the view is). */
    const tr = PLACE_R * v.s;
    const edge = Math.max(24, 2.4 * tr);
    if (x < -edge || y < -edge || x > w + edge || y > h + edge) continue;
    const look = labLookOf(stages?.get(b.id) ?? 0);
    if (b.low3d) {
      /* Level 2, its own region: upright, as wide as a tower. */
      const q = Math.max(5, Math.min(44, tr * 0.95));
      drawLabGlyph(ctx, x, y - q * 0.8, q, look, pal, b.dim);
      if (closed?.has(b.id) === true) drawClosedBadge(ctx, x + q * 1.25, y - q * 2, pal, b.dim);
      else if (look === 'finished') drawDoneBadge(ctx, x + q * 1.25, y - q * 2, pal.surface, b.dim ? 0.6 : 1);
      out.push({ id: b.id, box: [x - q * 1.3 - 2, y - q * 2.3 - 2, x + q * 1.35 + 2, y + 3], pick: b.pick });
      continue;
    }
    /* Elsewhere a flat mark on the ground: a ring of a tower's size (line art, no fill: the map shows through) with the glyph. */
    const R = Math.max(6.5, Math.min(36, tr));
    ctx.save();
    ctx.setLineDash([]); ctx.lineWidth = 1.4;
    ctx.strokeStyle = rgbCss(b.dim ? mix(pal.land, inkOn(pal), 0.45) : inkOn(pal));
    ctx.beginPath(); ctx.ellipse(x, y, R + 1.5, (R + 1.5) * Math.max(0.55, v.fore), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    drawLabGlyph(ctx, x, y + R * 0.07, R * 0.54, look, pal, b.dim);
    if (closed?.has(b.id) === true) drawClosedBadge(ctx, x + (R + 1.5) * 0.78, y - (R + 1.5) * Math.max(0.55, v.fore) * 0.78 - 3, pal, b.dim);
    else if (look === 'finished') drawDoneBadge(ctx, x + (R + 1.5) * 0.78, y - (R + 1.5) * Math.max(0.55, v.fore) * 0.78 - 3, pal.surface, b.dim ? 0.6 : 1);
    out.push({ id: b.id, box: [x - R - 3, y - R - 3, x + R + 3, y + R + 3], pick: b.pick });
  }
  return out;
}
