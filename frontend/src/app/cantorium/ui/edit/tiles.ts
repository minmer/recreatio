/**
 * 2026-12-25 — THE OFFSCREEN CACHE OF THE DIMMED TRACKS (documentation/CANTORIUM.md "Editor", order: 60 fps with 8 tracks × 5 min):
 * the tracks behind the selected one are painted once into tiles of 512 × 512 px per zoom step and then only copied. A layer has a
 * KEY (which tracks, their edits and analyses, the colours): a new key makes its old tiles useless (they are dropped). A frame paints
 * missing tiles only while its time budget lasts; a tile still missing is drawn scaled from the nearest zoom step the cache has (a
 * zoom gesture never shows a hole), and the next frame goes on. At most `budget` bytes of tiles are kept (least recently used out).
 * The selected track is not cached: it changes with every drag and is cheap to draw over the visible stretch.
 *
 * SOFTWARE GPUs (SwiftShader, llvmpipe, Microsoft's basic renderer): there a canvas "accelerated" on the emulated GPU costs many times
 * what the CPU's own drawing does (measured in headless Edge, 8 tracks × 5 min: frame time p50 117 ms against 17 ms), so the roll and
 * its tiles ask for CPU canvases (`canvasOptions`). A CPU tile is drawn when it is first copied, not when it is painted, so the time
 * budget cannot see it: there at most SOFT_TILES tiles are painted per frame, and stand-ins are scaled without smoothing (a third of
 * the cost). Painting nothing while the zoom still moves was measured too: less work on the page's thread, but more slow frames (56–67
 * against 40–42 of 372). Browser glue (canvas).
 */

import { TILE, tileFrame, tilesOf, pps, ppsOf, pxs, pxsOf, type Box, type Frame, type View } from './view';

/** Tiles painted per frame at most on a software GPU. */
const SOFT_TILES = 1;

let soft: boolean | null = null;

/** Whether the browser's GPU is a software one (asked once, through a WebGL context that is let go right away). */
function softGpu(): boolean {
  if (soft !== null) return soft;
  soft = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (gl !== null) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(gl.getParameter(info !== null ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    soft = false;
  }
  return soft;
}

/** The settings of every 2D context of the roll (the roll's canvas and its tiles alike: copying between the two kinds is slow). */
export function canvasOptions(): CanvasRenderingContext2DSettings {
  return softGpu() ? { willReadFrequently: true } : {};
}

interface Tile {
  readonly canvas: HTMLCanvasElement;
  readonly zx: number;
  readonly zy: number;
  readonly i: number;
  readonly j: number;
  used: number;
}

interface TileStats {
  /** Tiles painted in the last frame and how long that took (ms). */
  painted: number;
  paintMs: number;
  /** Tiles drawn scaled from another zoom step in the last frame. */
  scaled: number;
}

export class TileLayer {
  private key = '';
  private top = 0;
  private readonly tiles = new Map<string, Tile>();
  private clock = 0;
  private bytes = 0;
  readonly stats: TileStats = { painted: 0, paintMs: 0, scaled: 0 };

  constructor(private readonly budget = 96 * 1024 * 1024) {}

  /** Forget everything (a new layer key, the theme changed, the canvas went away). */
  clear(): void {
    this.tiles.clear();
    this.bytes = 0;
  }

  private static id(zx: number, zy: number, i: number, j: number): string { return `${zx}|${zy}|${i}|${j}`; }

  private evict(): void {
    if (this.bytes <= this.budget) return;
    const all = [...this.tiles.entries()].sort((a, b) => a[1].used - b[1].used);
    for (const [id, t] of all) {
      if (this.bytes <= this.budget * 0.8) break;
      this.tiles.delete(id);
      this.bytes -= t.canvas.width * t.canvas.height * 4;
    }
  }

  /**
   * Draw the layer into the roll's box of the screen. `key` names what the layer shows; `top` is the cents at world y 0 (the top of
   * the session's pitch range, fixed while the key stays); `paint` draws the layer into a frame. Returns false when tiles are still
   * missing (ask for another frame).
   */
  draw(ctx: CanvasRenderingContext2D, v: View, roll: Box, key: string, top: number, dpr: number, budgetMs: number, paint: (c: CanvasRenderingContext2D, f: Frame) => void): boolean {
    if (key !== this.key || top !== this.top) { this.clear(); this.key = key; this.top = top; }
    this.clock += 1;
    const g = tilesOf(v, roll, top);
    const start = performance.now();
    const missing: [number, number][] = [];
    const most = softGpu() ? SOFT_TILES : Infinity;
    this.stats.painted = 0;
    this.stats.scaled = 0;
    for (let i = g.i0; i <= g.i1; i += 1) {
      for (let j = g.j0; j <= g.j1; j += 1) {
        const id = TileLayer.id(v.zx, v.zy, i, j);
        let t = this.tiles.get(id);
        if (t === undefined && this.stats.painted < most && performance.now() - start < budgetMs) {
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(TILE * dpr);
          canvas.height = Math.ceil(TILE * dpr);
          const c = canvas.getContext('2d', canvasOptions());
          if (c !== null) {
            c.scale(dpr, dpr);
            paint(c, tileFrame(v.zx, v.zy, top, i, j));
            t = { canvas, zx: v.zx, zy: v.zy, i, j, used: this.clock };
            this.tiles.set(id, t);
            this.bytes += canvas.width * canvas.height * 4;
            this.stats.painted += 1;
          }
        }
        if (t === undefined) { missing.push([i, j]); continue; }
        t.used = this.clock;
      }
    }
    this.stats.paintMs = performance.now() - start;
    ctx.save();
    ctx.beginPath();
    ctx.rect(roll.x, roll.y, roll.w, roll.h);
    ctx.clip();
    /* On whole device pixels: a copy at a fractional place is filtered pixel by pixel (costly on CPU canvases), a whole one is not. */
    const x0 = Math.round(g.x0 * dpr) / dpr, y0 = Math.round(g.y0 * dpr) / dpr;
    if (missing.length > 0) this.drawScaled(ctx, v, roll, top, missing, x0, y0);
    for (let i = g.i0; i <= g.i1; i += 1) {
      for (let j = g.j0; j <= g.j1; j += 1) {
        const t = this.tiles.get(TileLayer.id(v.zx, v.zy, i, j));
        if (t !== undefined) ctx.drawImage(t.canvas, x0 + i * TILE, y0 + j * TILE, TILE, TILE);
      }
    }
    ctx.restore();
    this.evict();
    return missing.length === 0;
  }

  /** The missing tiles' places drawn from the nearest zoom step the cache holds, scaled. */
  private drawScaled(ctx: CanvasRenderingContext2D, v: View, roll: Box, top: number, missing: readonly [number, number][], x0: number, y0: number): void {
    let best: { zx: number; zy: number } | null = null, bestD = Infinity;
    for (const t of this.tiles.values()) {
      if (t.zx === v.zx && t.zy === v.zy) continue;
      const d = Math.abs(t.zx - v.zx) + Math.abs(t.zy - v.zy);
      if (d < bestD) { bestD = d; best = { zx: t.zx, zy: t.zy }; }
    }
    if (best === null) return;
    ctx.save();
    ctx.beginPath();
    for (const [i, j] of missing) ctx.rect(x0 + i * TILE, y0 + j * TILE, TILE, TILE);
    ctx.clip();
    ctx.imageSmoothingEnabled = !softGpu();
    const p = pps(v), s = pxs(v);
    const tileP = ppsOf(best.zx), tileS = pxsOf(best.zy);
    const w = (TILE / tileP) * p, h = (TILE / tileS) * s;
    for (const t of this.tiles.values()) {
      if (t.zx !== best.zx || t.zy !== best.zy) continue;
      /* The tile's time and pitch at its corner, on this screen. */
      const tt = (t.i * TILE) / tileP, cc = top - ((t.j * TILE) / tileS) * 100;
      const x = roll.x + (tt - v.t0) * p, y = roll.y + ((v.top - cc) / 100) * s;
      if (x > roll.x + roll.w || x + w < roll.x || y > roll.y + roll.h || y + h < roll.y) continue;
      ctx.drawImage(t.canvas, x, y, w, h);
      this.stats.scaled += 1;
    }
    ctx.restore();
  }
}
