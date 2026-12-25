/**
 * 2026-12-25 — PAINTING THE ROLL (documentation/CANTORIUM.md "Editor"): canvas drawing, no element per note. Five things:
 *
 *   paintGrid     the roll's ground: semitone rows (black keys sunk), octave lines, bars and beats from the tempo map, the ruler
 *                 with bar numbers and the loop, the gutter with note names;
 *   paintTrack    one track into a frame (the screen, or a tile of the dimmed tracks — `tiles.ts`): the written notes as ghosts with
 *                 their syllables (the selected track only), the sung notes as blobs (the stable part brighter, the uncorrected body
 *                 as an outline where a note was moved), the pitch curve coloured by deviation (one path per 5-cent bin, frames
 *                 thinned to two per pixel), the corrected curve of the preview;
 *   paintLanes    the waveform (min/max per pixel from the peak pyramid), the take lanes with the comp segments and their
 *                 crossfades, the suggestion lane;
 *   paintOverlay  playhead, lasso, the note under the pointer.
 *
 * Text drawn here is data (syllables, bar numbers, note names given by the caller in the page's language). Pure drawing into a
 * CanvasRenderingContext2D.
 */

import type { Score } from '../../../music/score/score';
import { beatGrid, beatOf, quartersAt, secondsAt } from '../../../music/score/tempo';
import type { Suggestion, TargetNote } from '../../dsp/types';
import { levelFor, rangeOf, type Peaks } from '../../analysis/peaks';
import { css, DEV_BINS, type RollColors, type Rgb } from './deviation';
import { mapTime, OUTSIDE, type ClipModel, type NoteBox } from './rollModel';
import { centsAt, GUTTER, labelEvery, LANE, pps, pxs, tAt, xOf, yOf, type Box, type Frame, type Layout, type View } from './view';

type Ctx = CanvasRenderingContext2D;

const FONT = '11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SMALL = '10px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const BLACK = new Set([1, 3, 6, 8, 10]);

const fx = (f: Frame, t: number): number => f.ox + t * f.pps;
const fy = (f: Frame, c: number): number => f.oy - (c / 100) * f.pxs;

/** A rounded rectangle into the current path or a Path2D (many shapes of one style go into one path and one fill: cheaper on GPU canvases). */
function roundRect(ctx: CanvasPath, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* -- the grid ------------------------------------------------------------------------------------------------------------------ */

interface GridInput {
  readonly score: Score;
  /** Names of the 12 pitch classes (0 = C) in the page's language. */
  readonly names: readonly string[];
  readonly loop: { readonly from: number; readonly to: number } | null;
  readonly loopOn: boolean;
  /** Where the takes of the session end (the grid is quieter past it). */
  readonly end: number;
}

export function paintGrid(ctx: Ctx, v: View, L: Layout, g: GridInput, c: RollColors): void {
  const roll = L.roll;
  ctx.fillStyle = css(c.surface);
  ctx.fillRect(0, 0, v.width, v.height);
  /* Semitone rows. */
  const s = pxs(v);
  const cTop = v.top, cBot = centsAt(v, roll.y + roll.h);
  const first = Math.floor(cBot / 100), last = Math.ceil(cTop / 100);
  ctx.save();
  ctx.beginPath();
  ctx.rect(roll.x, roll.y, roll.w, roll.h);
  ctx.clip();
  ctx.fillStyle = css(c.sunk);
  for (let m = first; m <= last; m += 1) {
    if (!BLACK.has(((m % 12) + 12) % 12)) continue;
    const y = yOf(v, m * 100 + 50);
    ctx.fillRect(roll.x, y, roll.w, s);
  }
  ctx.strokeStyle = css(c.line);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let m = first; m <= last; m += 1) {
    const octave = ((m % 12) + 12) % 12 === 0;
    if (!octave && s < 7) continue;
    const y = Math.round(yOf(v, m * 100 - 50)) + 0.5;
    ctx.moveTo(roll.x, y); ctx.lineTo(roll.x + roll.w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = css(c.lineStrong);
  ctx.beginPath();
  for (let m = first; m <= last; m += 1) {
    if (((m % 12) + 12) % 12 !== 0) continue;
    const y = Math.round(yOf(v, m * 100 - 50)) + 0.5;
    ctx.moveTo(roll.x, y); ctx.lineTo(roll.x + roll.w, y);
  }
  ctx.stroke();
  /* Bars and beats. */
  const t0 = v.t0, t1 = tAt(v, roll.x + roll.w);
  const qa = quartersAt(g.score, Math.max(0, t0)), qb = quartersAt(g.score, Math.max(0, t1)) + 1;
  const beats = beatGrid(g.score, qa, qb);
  const p = pps(v);
  let minGap = Infinity;
  for (let i = 1; i < Math.min(beats.length, 8); i += 1) minGap = Math.min(minGap, (secondsAt(g.score, beats[i]!.q) - secondsAt(g.score, beats[i - 1]!.q)) * p);
  const showBeats = minGap >= 7;
  ctx.lineWidth = 1;
  for (const pass of [false, true]) {
    ctx.strokeStyle = css(pass ? c.lineStrong : c.line);
    ctx.beginPath();
    for (const b of beats) {
      if (b.accent !== pass || (!pass && !showBeats)) continue;
      const x = Math.round(xOf(v, secondsAt(g.score, b.q))) + 0.5;
      if (x < roll.x || x > roll.x + roll.w) continue;
      ctx.moveTo(x, roll.y); ctx.lineTo(x, roll.y + roll.h);
    }
    ctx.stroke();
  }
  /* The loop region, quietly over the roll. */
  if (g.loop !== null) {
    const a = Math.max(roll.x, xOf(v, g.loop.from)), b = Math.min(roll.x + roll.w, xOf(v, g.loop.to));
    if (b > a) {
      ctx.fillStyle = css(c.accent, g.loopOn ? 0.07 : 0.035);
      ctx.fillRect(a, roll.y, b - a, roll.h);
    }
  }
  /* Past the end of every take. */
  const xe = xOf(v, g.end);
  if (xe < roll.x + roll.w) {
    ctx.fillStyle = css(c.sunk, 0.55);
    ctx.fillRect(Math.max(roll.x, xe), roll.y, roll.x + roll.w - Math.max(roll.x, xe), roll.h);
  }
  ctx.restore();
  /* The ruler. */
  const r = L.ruler;
  ctx.fillStyle = css(c.sunk);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  if (g.loop !== null) {
    const a = Math.max(r.x, xOf(v, g.loop.from)), b = Math.min(r.x + r.w, xOf(v, g.loop.to));
    if (b > a) {
      ctx.fillStyle = css(c.accent, g.loopOn ? 0.35 : 0.15);
      ctx.fillRect(a, r.y + r.h - 7, b - a, 7);
    }
  }
  const bars = beats.filter((b) => b.accent);
  const barPx = bars.length > 1 ? (secondsAt(g.score, bars[1]!.q) - secondsAt(g.score, bars[0]!.q)) * p : 200;
  const every = labelEvery(barPx);
  ctx.font = FONT;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = css(c.muted);
  ctx.strokeStyle = css(c.lineStrong);
  ctx.beginPath();
  for (const b of bars) {
    const m = beatOf(g.score, b.q);
    const x = Math.round(xOf(v, secondsAt(g.score, b.q))) + 0.5;
    if (x < r.x - 40 || x > r.x + r.w) continue;
    const labelled = (m.measure - 1) % every === 0;
    ctx.moveTo(x, r.y + (labelled ? 4 : r.h - 8)); ctx.lineTo(x, r.y + r.h);
    if (labelled && x >= r.x) ctx.fillText(m.label, x + 3, r.y + 10);
  }
  ctx.stroke();
  /* The gutter with note names. */
  ctx.fillStyle = css(c.surface);
  ctx.fillRect(0, 0, GUTTER, v.height);
  ctx.strokeStyle = css(c.line);
  ctx.beginPath();
  ctx.moveTo(GUTTER - 0.5, 0); ctx.lineTo(GUTTER - 0.5, v.height);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, roll.y, GUTTER, roll.h);
  ctx.clip();
  ctx.font = SMALL;
  ctx.textAlign = 'right';
  for (let m = first; m <= last; m += 1) {
    const pc = ((m % 12) + 12) % 12;
    if (pc !== 0 && s < 11) continue;
    const y = yOf(v, m * 100);
    /* A name cut in half at the edge reads as noise: only whole ones. */
    if (y < roll.y + 6 || y > roll.y + roll.h - 6) continue;
    ctx.fillStyle = css(pc === 0 ? c.ink : c.muted);
    ctx.fillText(`${g.names[pc] ?? ''}${Math.floor(m / 12) - 1}`, GUTTER - 6, y);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

/* -- one track ----------------------------------------------------------------------------------------------------------------- */

export interface TrackPaint {
  readonly takes: readonly ClipModel[];
  readonly color: Rgb;
  /** Behind the selected track: quieter, no ghosts, no corrected curve. */
  readonly dim: boolean;
  /** Muted or not soloed: quieter still. */
  readonly silent: boolean;
  /** The written notes (session time) drawn as ghosts, or null. */
  readonly ghosts: readonly TargetNote[] | null;
  readonly selected: ReadonlySet<string> | null;
  /** The note keys whose last render fell back or failed a gate (outlined in the warning colour). */
  readonly flagged: ReadonlySet<string> | null;
  /** The tier each note was rendered with (shown on edited notes when there is room). */
  readonly tiers: ReadonlyMap<string, string> | null;
}

const visible = (f: Frame, from: number, to: number): boolean => to >= f.t0 && from <= f.t1;

function paintGhosts(ctx: Ctx, f: Frame, ghosts: readonly TargetNote[], c: RollColors): void {
  const h = Math.max(3, f.pxs * 0.9);
  const shapes = new Path2D();
  for (const g of ghosts) {
    if (!visible(f, g.start, g.end) || g.unpitched === true || !Number.isFinite(g.midi)) continue;
    const c0 = g.midi * 100;
    if (c0 < f.lo - 100 || c0 > f.hi + 100) continue;
    const x = fx(f, g.start), w = Math.max(2, fx(f, g.end) - x), y = fy(f, c0) - h / 2;
    roundRect(shapes, x, y, w, h, 3);
  }
  ctx.fillStyle = css(c.ink, 0.06);
  ctx.fill(shapes);
  ctx.lineWidth = 1;
  ctx.strokeStyle = css(c.lineStrong);
  ctx.setLineDash([3, 3]);
  ctx.stroke(shapes);
  ctx.setLineDash([]);
  if (f.pxs < 9) return;
  ctx.font = SMALL;
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = css(c.muted);
  for (const g of ghosts) {
    if (g.lyric === undefined || !visible(f, g.start, g.end) || !Number.isFinite(g.midi)) continue;
    const x = fx(f, g.start), w = fx(f, g.end) - x;
    if (w < 12) continue;
    const y = fy(f, g.midi * 100) - h / 2 - 1;
    ctx.fillText(g.syllabic === 'begin' || g.syllabic === 'middle' ? `${g.lyric}-` : g.lyric, x + 1, y, Math.max(12, w + 24));
  }
  ctx.textBaseline = 'alphabetic';
}

function paintNotes(ctx: Ctx, f: Frame, { model: m, clip }: ClipModel, p: TrackPaint, c: RollColors): void {
  const h = Math.max(4, f.pxs * 0.72);
  const a = p.silent ? 0.35 : 1;
  /* One path per style, filled or stroked once: a few hundred notes are a handful of drawing calls. */
  const body = new Path2D(), core = new Path2D(), moved = new Path2D(), sel = new Path2D(), flag = new Path2D(), review = new Path2D();
  const tiers: { readonly text: string; readonly x: number; readonly y: number }[] = [];
  let any = false, anyMoved = false, anySel = false, anyFlag = false, anyReview = false;
  for (const n of m.notes) {
    if (!visible(f, n.from, n.to) || !Number.isFinite(n.cents)) continue;
    if (clip !== null && (n.to <= clip[0] || n.from >= clip[1])) continue;
    if (n.cents < f.lo - 200 || n.cents > f.hi + 200) continue;
    const x = fx(f, n.from), w = Math.max(2, fx(f, n.to) - x), y = fy(f, n.cents) - h / 2;
    roundRect(body, x, y, w, h, Math.min(6, h / 2));
    any = true;
    const sx = fx(f, n.stable[0]), sw = fx(f, n.stable[1]) - sx;
    if (sw > 1) roundRect(core, sx, y + h * 0.2, sw, h * 0.6, Math.min(4, h * 0.3));
    if (p.dim) continue;
    /* Where the note was, when its pitch moved. */
    if (n.edited && Number.isFinite(n.center) && Math.abs(n.cents - n.center) >= 1) {
      roundRect(moved, x, fy(f, n.center) - h / 2, w, h, Math.min(6, h / 2));
      anyMoved = true;
    }
    const isSel = p.selected?.has(n.key) === true, isFlag = p.flagged?.has(n.key) === true;
    if (isSel || isFlag || n.review) {
      roundRect(isSel ? sel : isFlag ? flag : review, x - 1, y - 1, w + 2, h + 2, Math.min(7, h / 2 + 1));
      if (isSel) anySel = true; else if (isFlag) anyFlag = true; else anyReview = true;
    }
    const tier = p.tiers?.get(n.key) ?? (n.tier !== null && n.edited ? n.tier : undefined);
    if (tier !== undefined && w >= 22 && h >= 9) tiers.push({ text: tier, x: x + w - 9, y: y + h / 2 });
  }
  if (!any) return;
  ctx.fillStyle = css(p.color, (p.dim ? 0.14 : 0.24) * a);
  ctx.fill(body);
  ctx.fillStyle = css(p.color, (p.dim ? 0.26 : 0.55) * a);
  ctx.fill(core);
  if (p.dim) return;
  ctx.lineWidth = 1;
  if (anyMoved) {
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = css(p.color, 0.6);
    ctx.stroke(moved);
  }
  ctx.lineWidth = 1.5;
  if (anyReview) {
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = css(c.muted);
    ctx.stroke(review);
  }
  ctx.setLineDash([]);
  if (anyFlag) {
    ctx.strokeStyle = css(c.warn);
    ctx.stroke(flag);
  }
  if (anySel) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = css(c.ink);
    ctx.stroke(sel);
  }
  if (tiers.length > 0) {
    ctx.font = SMALL;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = css(c.ink, 0.8);
    for (const t of tiers) ctx.fillText(t.text, t.x, t.y);
    ctx.textBaseline = 'alphabetic';
  }
}

/**
 * The curve of a take: one path per deviation bin (and one for frames outside notes), thinned to about two frames per pixel (one for
 * the dimmed tracks: a hairline in the background, where half the points look the same and cost half).
 */
function paintCurve(ctx: Ctx, f: Frame, { model: m, clip }: ClipModel, p: TrackPaint, c: RollColors): void {
  const { hop, cents, bins } = m.curve;
  const stride = Math.max(1, Math.floor(1 / (f.pps * hop * (p.dim ? 1 : 2))));
  const lo = clip === null ? f.t0 : Math.max(f.t0, clip[0]);
  const hi = clip === null ? f.t1 : Math.min(f.t1, clip[1]);
  let i0 = Math.max(0, Math.floor((lo - m.at - (m.map === null ? 0 : 2)) / hop) - stride);
  let i1 = Math.min(cents.length - 1, Math.ceil((hi - m.at + (m.map === null ? 0 : 2)) / hop) + stride);
  i0 -= i0 % stride;
  if (i1 <= i0) return;
  const paths: (Path2D | null)[] = new Array<Path2D | null>(DEV_BINS + 1).fill(null);
  /* Without a time map the original curve stays where it was sung; with one, the notes moved — the original stays too (it is what was sung).
     A run of frames in one bin is one polyline (a new subpath only where the bin changes or the curve breaks): far fewer pieces to draw. */
  let px = NaN, py = NaN, pb = -2, run = -2;
  for (let i = i0; i <= i1; i += stride) {
    const v = cents[i]!, b = bins[i]!;
    if (b < 0 || !Number.isFinite(v)) { px = NaN; pb = -2; run = -2; continue; }
    const x = fx(f, m.at + i * hop), y = fy(f, v);
    if (Number.isFinite(px)) {
      const k = pb;
      let path = paths[k];
      if (path === null || path === undefined) { path = new Path2D(); paths[k] = path; }
      if (run !== k) { path.moveTo(px, py); run = k; }
      path.lineTo(x, y);
    }
    px = x; py = y; pb = b;
  }
  const alpha = p.silent ? 0.35 : p.dim ? 0.45 : 1;
  ctx.lineWidth = p.dim ? 1 : 2;
  ctx.lineCap = p.dim ? 'butt' : 'round';
  ctx.lineJoin = p.dim ? 'bevel' : 'round';
  for (let b = 0; b <= DEV_BINS; b += 1) {
    const path = paths[b];
    if (path === null || path === undefined) continue;
    ctx.globalAlpha = b === OUTSIDE ? alpha * 0.45 : alpha;
    ctx.strokeStyle = b === OUTSIDE ? css(c.muted) : (c.bins[b] ?? css(c.muted));
    ctx.stroke(path);
  }
  ctx.globalAlpha = 1;
  const corr = m.curve.corrected;
  if (corr === null || p.dim) return;
  ctx.beginPath();
  let open = false;
  for (let i = i0; i <= i1; i += stride) {
    const v = corr[i]!;
    if (!Number.isFinite(v) || bins[i]! < 0) { open = false; continue; }
    const x = fx(f, m.at + mapTime(m.map, i * hop)), y = fy(f, v);
    if (open) ctx.lineTo(x, y); else { ctx.moveTo(x, y); open = true; }
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = css(c.ink, p.silent ? 0.35 : 0.85);
  ctx.setLineDash([5, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** One track into a frame (see the header). */
export function paintTrack(ctx: Ctx, f: Frame, p: TrackPaint, c: RollColors): void {
  if (p.ghosts !== null && !p.dim) paintGhosts(ctx, f, p.ghosts, c);
  for (const m of p.takes) paintNotes(ctx, f, m, p, c);
  for (const m of p.takes) paintCurve(ctx, f, m, p, c);
}

/* -- the lanes ----------------------------------------------------------------------------------------------------------------- */

interface LaneTake {
  readonly id: string;
  readonly at: number;
  readonly duration: number;
  /** Shown in its row (1, 2, …). */
  readonly label: string;
  readonly edited: boolean;
}

export interface LanesInput {
  readonly wave: { readonly peaks: Peaks; readonly at: number } | null;
  /** Stretches of the edited take that the last render changed (session s). */
  readonly rendered: readonly { readonly from: number; readonly to: number }[];
  readonly takes: readonly LaneTake[];
  readonly comp: readonly { readonly take: string; readonly from: number; readonly to: number; readonly fadeMs: number }[];
  readonly suggestions: readonly Suggestion[];
  /** Session offset of the suggestions' take. */
  readonly suggAt: number;
  readonly accepted: ReadonlySet<string>;
  readonly rejected: ReadonlySet<string>;
  readonly labels: { readonly wave: string; readonly takes: string; readonly sugg: string };
}

function laneGround(ctx: Ctx, b: Box, c: RollColors, label: string): void {
  ctx.fillStyle = css(c.sunk);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = css(c.muted);
  ctx.font = SMALL;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillText(label, GUTTER - 6, b.y + Math.min(b.h / 2, 10), GUTTER - 8);
  ctx.textAlign = 'left';
}

export function paintLanes(ctx: Ctx, v: View, L: Layout, s: LanesInput, c: RollColors): void {
  const p = pps(v);
  /* Waveform. */
  const w = L.wave;
  laneGround(ctx, w, c, s.labels.wave);
  ctx.save();
  ctx.beginPath();
  ctx.rect(w.x, w.y, w.w, w.h);
  ctx.clip();
  for (const r of s.rendered) {
    const a = Math.max(w.x, xOf(v, r.from)), b = Math.min(w.x + w.w, xOf(v, r.to));
    if (b > a) { ctx.fillStyle = css(c.accent, 0.12); ctx.fillRect(a, w.y, b - a, w.h); }
  }
  if (s.wave !== null) {
    const pk = s.wave.peaks;
    const spp = pk.sr / p;
    const level = levelFor(pk, spp);
    const mid = w.y + w.h / 2, half = w.h / 2 - 2;
    const bars = new Path2D();
    for (let x = 0; x < w.w; x += 1) {
      const t = tAt(v, w.x + x) - s.wave.at;
      const a = Math.floor(t * pk.sr), b = Math.floor((t + 1 / p) * pk.sr);
      if (b <= 0 || a >= pk.samples) continue;
      const [mn, mx] = rangeOf(level, Math.max(0, a), Math.min(pk.samples, Math.max(a + 1, b)));
      const y0 = mid - Math.min(1, mx) * half, y1 = mid - Math.max(-1, mn) * half;
      bars.rect(w.x + x, y0, 1, Math.max(1, y1 - y0));
    }
    ctx.fillStyle = css(c.ink, 0.55);
    ctx.fill(bars);
  }
  ctx.restore();
  /* Take lanes. */
  const ln = L.lanes;
  laneGround(ctx, ln, c, s.labels.takes);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ln.x, ln.y, ln.w, ln.h);
  ctx.clip();
  ctx.font = SMALL;
  ctx.textBaseline = 'middle';
  s.takes.forEach((tk, row) => {
    const y = ln.y + row * LANE + 2, h = LANE - 4;
    const a = xOf(v, tk.at), b = xOf(v, tk.at + tk.duration);
    ctx.beginPath();
    roundRect(ctx, a, y, Math.max(2, b - a), h, 4);
    ctx.fillStyle = css(c.surface);
    ctx.fill();
    ctx.lineWidth = tk.edited ? 2 : 1;
    ctx.strokeStyle = css(tk.edited ? c.ink : c.lineStrong);
    ctx.stroke();
    for (const seg of s.comp) {
      if (seg.take !== tk.id) continue;
      const sa = Math.max(a, xOf(v, seg.from)), sb = Math.min(b, xOf(v, seg.to));
      if (sb <= sa) continue;
      ctx.fillStyle = css(c.accent, 0.4);
      ctx.fillRect(sa, y + 2, sb - sa, h - 4);
      const fade = (seg.fadeMs / 1000) * p;
      if (fade >= 2) {
        const fx0 = xOf(v, seg.from);
        ctx.beginPath();
        ctx.moveTo(fx0 - fade / 2, y + h - 2); ctx.lineTo(fx0 + fade / 2, y + 2); ctx.lineTo(fx0 + fade / 2, y + h - 2);
        ctx.closePath();
        ctx.fillStyle = css(c.accent, 0.7);
        ctx.fill();
      }
    }
    ctx.fillStyle = css(c.ink);
    ctx.fillText(tk.label, Math.max(ln.x + 4, a + 4), y + h / 2);
  });
  ctx.restore();
  /* Suggestions. */
  const sg = L.sugg;
  laneGround(ctx, sg, c, s.labels.sugg);
  ctx.save();
  ctx.beginPath();
  ctx.rect(sg.x, sg.y, sg.w, sg.h);
  ctx.clip();
  const my = sg.y + sg.h / 2;
  /* One path per look: rejected (outlined), accepted, clear, mild. */
  const marks = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  for (const x of s.suggestions) {
    const sx = xOf(v, s.suggAt + x.at);
    if (sx < sg.x - 6 || sx > sg.x + sg.w + 6) continue;
    const r = x.strength === 'clear' ? 5 : 4;
    const m = marks[s.rejected.has(x.id) ? 0 : s.accepted.has(x.id) ? 1 : x.strength === 'clear' ? 2 : 3]!;
    m.moveTo(sx, my - r); m.lineTo(sx + r, my); m.lineTo(sx, my + r); m.lineTo(sx - r, my);
    m.closePath();
  }
  ctx.strokeStyle = css(c.muted);
  ctx.lineWidth = 1;
  ctx.stroke(marks[0]!);
  [c.accent, c.warn, c.info].forEach((col, k) => { ctx.fillStyle = css(col); ctx.fill(marks[k + 1]!); });
  ctx.restore();
}

/* -- overlay ------------------------------------------------------------------------------------------------------------------- */

interface OverlayInput {
  readonly playhead: number;
  readonly lasso: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } | null;
  readonly hover: NoteBox | null;
  /** A hint at the pointer (a value while dragging): drawn beside it. */
  readonly tip: { readonly x: number; readonly y: number; readonly text: string } | null;
}

export function paintOverlay(ctx: Ctx, v: View, L: Layout, o: OverlayInput, c: RollColors): void {
  const x = Math.round(xOf(v, o.playhead)) + 0.5;
  if (x >= GUTTER && x <= v.width) {
    ctx.strokeStyle = css(c.accent);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x, L.sugg.y + L.sugg.h);
    ctx.stroke();
    ctx.fillStyle = css(c.accent);
    ctx.beginPath();
    ctx.moveTo(x - 5, 0); ctx.lineTo(x + 5, 0); ctx.lineTo(x, 7);
    ctx.closePath();
    ctx.fill();
  }
  if (o.hover !== null && Number.isFinite(o.hover.cents)) {
    const h = Math.max(4, pxs(v) * 0.72);
    const hx = xOf(v, o.hover.from), hw = Math.max(2, xOf(v, o.hover.to) - hx), hy = yOf(v, o.hover.cents) - h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(L.roll.x, L.roll.y, L.roll.w, L.roll.h);
    ctx.clip();
    ctx.beginPath();
    roundRect(ctx, hx - 2, hy - 2, hw + 4, h + 4, Math.min(8, h / 2 + 2));
    ctx.strokeStyle = css(c.accent);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  if (o.lasso !== null) {
    const { x0, y0, x1, y1 } = o.lasso;
    ctx.fillStyle = css(c.accent, 0.08);
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeStyle = css(c.accent);
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.min(x0, x1) + 0.5, Math.min(y0, y1) + 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.setLineDash([]);
  }
  if (o.tip !== null) {
    ctx.font = FONT;
    const w = ctx.measureText(o.tip.text).width + 10;
    const tx = Math.min(v.width - w - 4, o.tip.x + 12), ty = Math.max(4, o.tip.y - 26);
    ctx.fillStyle = css(c.ink, 0.88);
    ctx.beginPath();
    roundRect(ctx, tx, ty, w, 18, 4);
    ctx.fill();
    ctx.fillStyle = css(c.surface);
    ctx.textBaseline = 'middle';
    ctx.fillText(o.tip.text, tx + 5, ty + 9);
    ctx.textBaseline = 'alphabetic';
  }
}

