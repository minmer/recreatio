/**
 * 2026-12-24 — THE ARENA AS A FLAT PICTURE (SVG): what the scene draws, through the same camera (`arenaModel.project`), without
 * WebGL — when the context could not be made or was lost. Painted far to near: the floor (its side, its top, the inlay), the basin and
 * its water, the plinths, the guardians (feet, body, head: the four round forms seen from the front, in the colours the frame gives:
 * white or their tone; a thin outline in the feet's colour keeps a white one readable on the light floor), their dots (2026-12-25: light
 * red / light green in a thin ring, `m3Guardians.lifeColour` / `lifeRing`). It only fades (the wrapper hands it frames of reduced
 * motion). No text: the names are the wrapper's, for screen readers.
 * 2026-12-25 (coordinator: "dots must belong to their own figure and never be drawn over another figure … coherently in 3D and in the
 * flat arena") — figures and dots are painted together, far to near (a guardian's dots stand where he stands): a nearer figure covers
 * a farther one's dots, as the 3D scene's depth does. A bar (`ArenaDraw.bar`): its dark frame, then its segments, as rectangles.
 * 2026-12-25 (GUARDIANS-ORDER §4: the amphitheatre) — the tiers' blocks (their inner side, front and top; a stand's sector a shade
 * apart), each plinth just before its guardian, in the same far-to-near order: a tier, then who stands on it, then the tier in front.
 */

import { lifeColour, lifeRing } from '../../map3d/m3Guardians';
import type { Rgb } from '../../map3d/m3Types';
import { BASIN_IN, PLINTH_BAND, outlineOf, projectAt, waterSurface, type ArenaDraw, type ArenaLayout } from './arenaModel';

const css = (c: Rgb): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;
const TONES = {
  day: { top: [224, 216, 199], side: [178, 168, 150], inlay: [200, 190, 170], plinth: [196, 188, 172], plinthTop: [232, 226, 214], rim: [204, 196, 180], bottom: [188, 192, 184], water: [118, 168, 188] },
  dark: { top: [74, 77, 92], side: [44, 46, 58], inlay: [92, 95, 112], plinth: [90, 93, 110], plinthTop: [118, 121, 140], rim: [96, 99, 116], bottom: [50, 56, 70], water: [74, 124, 154] }
} as const satisfies Record<'day' | 'dark', Record<string, Rgb>>;

export function ArenaFlat({ layout: L, draw: d, dark }: { readonly layout: ArenaLayout; readonly draw: ArenaDraw; readonly dark: boolean }) {
  const v = L.view, t = dark ? TONES.dark : TONES.day, ring = css(lifeRing(dark));
  const path = (pts: readonly number[], at: (x: number, y: number) => readonly [number, number, number]): string => {
    let s = '';
    for (let i = 0; i < pts.length; i += 2) { const p = at(pts[i]!, pts[i + 1]!), q = projectAt(v, p[0], p[1], p[2]); s += `${i === 0 ? 'M' : 'L'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }
    return `${s}Z`;
  };
  const circle = (cx: number, cy: number, r: number, h: number): string => {
    const pts: number[] = [];
    for (let k = 0; k < 40; k += 1) { const a = (k / 40) * Math.PI * 2; pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    return path(pts, (x, y) => [x, y, h]);
  };
  const out = L.floor.outline;
  const pxPer = (x: number, y: number, h: number): number => Math.abs(projectAt(v, x + 0.5, y, h).x - projectAt(v, x - 0.5, y, h).x);
  const b = L.basin, rIn = b.r * BASIN_IN;
  /* Far to near: a tier (behind its back edge), each plinth (at its back edge), each figure, then the dots standing where it stands
     (the travelling lights by where they are now). */
  type Item = { readonly y: number; readonly k: 0; readonly f: ArenaDraw['figures'][number] } | { readonly y: number; readonly k: 1; readonly l: ArenaDraw['lights'][number]; readonly i: number }
    | { readonly y: number; readonly k: -1; readonly p: ArenaDraw['plinths'][number] } | { readonly y: number; readonly k: -2; readonly q: ArenaLayout['tiers'][number]; readonly i: number };
  const items: Item[] = [
    ...L.tiers.map((q, i) => ({ y: q.y1 + 0.01, k: -2 as const, q, i })), ...d.plinths.map((p) => ({ y: p.y + p.r, k: -1 as const, p })),
    ...d.figures.map((f) => ({ y: f.y, k: 0 as const, f })), ...d.lights.map((l, i) => ({ y: l.y, k: 1 as const, l, i }))
  ].sort((p, q) => q.y - p.y || p.k - q.k);
  const shade = (c: Rgb, k: number): string => css([c[0] * k, c[1] * k, c[2] * k]);
  const ex = v.eye[0];
  return (
    <svg className="cg-arena-flat" viewBox={`0 0 ${v.w} ${v.h}`} width={v.w} height={v.h} aria-hidden="true" focusable="false" data-arena-flat="">
      <path d={path(out, (x, y) => [x, y, -L.floor.thick])} fill={css(t.side)} />
      <path d={path(out, (x, y) => [x, y, 0])} fill={css(t.top)} />
      <path d={path(out.map((c) => c * 0.925), (x, y) => [x, y, 0])} fill="none" stroke={css(t.inlay)} strokeWidth={1.2} />
      <path d={circle(b.x, b.y, b.r, b.rim)} fill={css(t.rim)} />
      <path d={circle(b.x, b.y, rIn, 0.01)} fill={css(t.bottom)} />
      {d.water.map((w, i) => { const ws = waterSurface(b, w.level); return <path key={i} d={circle(b.x, b.y, ws.r, ws.h)} fill={css(t.water)} opacity={0.88 * w.a} data-arena-water={w.level.toFixed(3)} />; })}
      {items.map((it) => {
        if (it.k === -2) {
          const q = it.q, z0 = -L.floor.thick, k = q.sector % 2 === 0 ? 1 : 0.94;
          const side = q.x1 < ex ? q.x1 : q.x0 > ex ? q.x0 : null;
          return (
            <g key={`t${it.i}`} data-arena-tier={q.row}>
              {side !== null && <path d={path([side, q.y0, side, q.y1], (x, y) => [x, y, z0]).replace('Z', '') + path([side, q.y1, side, q.y0], (x, y) => [x, y, q.z]).replace('M', 'L')} fill={shade(t.side, 0.9 * k)} />}
              <path d={path([q.x0, q.y0, q.x1, q.y0], (x, y) => [x, y, z0]).replace('Z', '') + path([q.x1, q.y0, q.x0, q.y0], (x, y) => [x, y, q.z]).replace('M', 'L')} fill={shade(t.side, k)} />
              <path d={path([q.x0, q.y0, q.x1, q.y0, q.x1, q.y1, q.x0, q.y1], (x, y) => [x, y, q.z])} fill={shade(t.top, k)} />
            </g>
          );
        }
        if (it.k === -1) {
          const p = it.p, o = outlineOf(p.shape), top = p.z + p.h - p.sink * (p.h + 0.02), own = p.band;
          return (
            <g key={`p${p.id}`} opacity={p.alpha} data-arena-plinth={p.shapeKey}>
              <path d={path(o, (x, y) => [p.x + x * p.r, p.y + y * p.r, p.z])} fill={css(t.plinth)} />
              {top > p.z + 0.001 && <path d={path(o, (x, y) => [p.x + x * p.r, p.y + y * p.r, top])} fill={css(t.plinthTop)} />}
              {top > p.z + 0.001 && <path d={path(o, (x, y) => [p.x + x * p.r * PLINTH_BAND[1], p.y + y * p.r * PLINTH_BAND[1], top]) + path(o, (x, y) => [p.x + x * p.r * PLINTH_BAND[0], p.y + y * p.r * PLINTH_BAND[0], top])} fill={css(own)} fillRule="evenodd" />}
            </g>
          );
        }
        if (it.k === 1) {
          const l = it.l, q = projectAt(v, l.x, l.y, l.z), k = pxPer(l.x, l.y, l.z), c = css(lifeColour(l.g));
          if (l.h !== undefined) {
            const w = l.d * k, h = l.h * k;
            return <rect key={`l${it.i}`} x={q.x - w / 2} y={q.y - h / 2} width={w} height={h} fill={l.edge === true ? ring : c} opacity={l.a} data-arena-light={l.edge === true ? 'frame' : l.taken ?? l.g >= 0.5 ? 'taken' : 'left'} />;
          }
          const r = (l.d / 2) * k;
          return (
            <g key={`l${it.i}`} opacity={l.a} data-arena-light={l.taken ?? l.g >= 0.5 ? 'taken' : 'left'}>
              <circle cx={q.x} cy={q.y} r={r} fill={c} opacity={l.ring > 0 ? (dark ? 0.3 : 0.08) : 0.42} />
              {l.ring > 0 && <circle cx={q.x} cy={q.y} r={r * 0.5} fill={ring} opacity={0.92 * l.ring} />}
              <circle cx={q.x} cy={q.y} r={r * 0.4} fill={c} />
            </g>
          );
        }
        const f = it.f;
        const c = f.colours, s = L.h * f.scale * (0.55 + 0.45 * f.here), k = pxPer(f.x, f.y, f.foot + 0.45 * s);
        const at = (h: number): { readonly x: number; readonly y: number } => projectAt(v, f.x, f.y, f.foot + h * s);
        const feet = at(0.1), body = at(0.45 - 0.03 * f.bow), head = at(0.84 - 0.1 * f.bow);
        return (
          <g key={f.id} opacity={f.alpha} data-arena-figure={f.id} data-arena-side={f.side < 1 ? f.side.toFixed(2) : undefined} data-arena-asking={f.asking ? '1' : undefined} data-arena-dim={f.dim === true ? '1' : undefined}>
            <ellipse cx={feet.x - 0.11 * s * k} cy={feet.y} rx={0.13 * s * k} ry={0.1 * s * k} fill={css(c.feet)} />
            <ellipse cx={feet.x + 0.11 * s * k} cy={feet.y} rx={0.13 * s * k} ry={0.1 * s * k} fill={css(c.feet)} />
            <ellipse cx={body.x} cy={body.y} rx={0.22 * s * k} ry={0.24 * s * k} fill={css(c.body)} stroke={css(c.feet)} strokeOpacity={0.55} strokeWidth={0.8} />
            <circle cx={head.x} cy={head.y + 0.17 * f.bow * s * k * 0.3} r={0.15 * s * k} fill={css(c.head)} stroke={css(c.feet)} strokeOpacity={0.55} strokeWidth={0.8} />
          </g>
        );
      })}
    </svg>
  );
}

