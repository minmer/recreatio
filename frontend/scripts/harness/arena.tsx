/**
 * 2026-12-24 — THE HARNESS PAGE of `app-wm-arena-check.mjs`: the guardians' arena (`worldmap/play/arena/Arena.tsx`) alone, in a band
 * as wide as the page. Query: scope=tower|s3|s4|s5|s6|star · n=<guardians> · mix=1 (their plinths in mixed outlines) · dark=1 ·
 * motion=full|reduced|off · h=<band height px> · ask=<index> (who asks first; -1: nobody) · won=<0…1> · gave=<i,i> (already came over)
 * · pick=1 (a double click / tap or the chip's button picks a guardian: `picks`) · long=<lives> (g2's life, default 12 of 5 or more)
 * · sectors=<k> (2026-12-25: the guardians in k sectors, in order) · dim=<s,s> (the guardians of these sectors wait: groups mode).
 * Colours (2026-12-25): white, a red one (g3, faded) and a yellow-green one (every sixth) side by side; those who came over green.
 * Lives (2026-12-25, dots): every third one has one taken (light green), g2 a long life (it wraps into rows).
 * `window.__a`: stats (the arena's own counters), raf (requestAnimationFrame callbacks of the whole page), props (now), set(partial),
 * right(asker, putOut[], gaveWay[], spark?) / wrong(asker, spark?) / gaveWay(ids) — a moment now, the guardians after it; `spark`: where
 * the answer stood (client px) and its score —, ask(id), skips, picks, grid() (the dots' grid drawn last), spark() (the spark element's
 * box, client px, or null while it is not shown), plan(),
 * layout() (the pure layout of the shown band: rows, h, spots), boxes() (screen boxes of what stands now; overlaps without the asker, who
 * stands in front at the centre), spot(id) (where a guardian stands on the screen, page px), lose() (loses the context),
 * drawn() (a digest of what the arena drew last), rest() (the same digest of the props at rest: what a moment must end in), unmount(),
 * cells() (2026-12-25: every standing guardian's target on the screen, band px, from the last draw).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useEffect, useState, type ReactNode } from 'react';
import '../../src/app/ui/ui.css';
import { Arena, arenaStats, type ArenaProps } from '../../src/app/cogita/worldmap/play/arena/Arena';
import {
  arenaFrame, arenaLayout, arenaPlan, figureBoxes, hitCells, overlaps, projectAt,
  type ArenaDraw, type ArenaGuardian, type ArenaMoment, type ArenaShape
} from '../../src/app/cogita/worldmap/play/arena/arenaModel';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
const SHAPES: Record<string, ArenaShape> = { s3: { sides: 3, star: false }, s4: { sides: 4, star: false }, s5: { sides: 5, star: false }, s6: { sides: 6, star: false }, star: { sides: 8, star: true }, round: { sides: 0, star: false } };
const scopeQ = q.get('scope') ?? 'tower';
const scope: ArenaProps['scope'] = scopeQ === 'tower' ? 'tower' : SHAPES[scopeQ] ?? SHAPES.s3!;
const n = Math.max(1, Number(q.get('n') ?? (scopeQ === 'tower' ? 1 : 5)));
const mix = q.get('mix') === '1';
const gaveQ = new Set((q.get('gave') ?? '').split(',').filter((s) => s !== '').map(Number));
const own: ArenaShape = scope === 'tower' ? SHAPES.s3! : (scope.sides >= 4 ? { sides: scope.sides - 1, star: false } : scope);
const shapeOf = (i: number): ArenaShape => {
  if (!mix) return scope === 'tower' ? SHAPES.s3! : (scope.sides === 3 ? SHAPES.s3! : own);
  /* A centre made of centres: triangles (the smallest regions), squares, now and then a pentagon. */
  const k = i % 5;
  return k === 0 || k === 3 ? SHAPES.s3! : k === 1 || k === 4 ? SHAPES.s4! : SHAPES.s5!;
};
const NAMES = ['Abraham', 'Isaak', 'Jakob', 'Josef', 'Rebekka', 'Lea', 'Rahel', 'Juda', 'Benjamin', 'Ruben', 'Levi', 'Dina'];
const start: ArenaGuardian[] = Array.from({ length: n }, (_, i) => ({
  id: `g${i}`, name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ''}`,
  hue: (i * 0.37) % 1, shape: shapeOf(i),
  lights: gaveQ.has(i) ? 0 : i === 2 && n >= 5 ? Number(q.get('long') ?? 12) : 1 + ((i * 3) % 7), warm: i % 4 === 1 ? 1 : 0, grown: i % 4 === 1 ? 1 : 0,
  taken: gaveQ.has(i) ? 2 : i % 3 === 2 ? 1 : 0,
  gaveWay: gaveQ.has(i), ...(i === 3 && n >= 5 ? { faded: true } : {}),
  /* 2026-12-25: white (never conquered) and coloured (conquered: green … red; the faded one red) side by side */
  tone: gaveQ.has(i) ? 1 : i === 3 && n >= 5 ? 0.15 : i % 6 === 5 ? 0.7 : null
}));
/* 2026-12-25 — sectors and waiting ones (groups mode). */
const sectorsQ = Math.max(0, Number(q.get('sectors') ?? 0));
const dimQ = new Set((q.get('dim') ?? '').split(',').filter((s) => s !== '').map(Number));
if (sectorsQ > 0) start.forEach((g, i) => { const sector = Math.floor((i * sectorsQ) / n); start[i] = { ...g, sector, ...(dimQ.has(sector) && !g.gaveWay ? { dim: true } : {}) }; });
const askQ = Number(q.get('ask') ?? 0);

type Spark = { x: number; y: number; score: number };
interface H {
  stats: typeof arenaStats;
  raf: number;
  props: ArenaProps;
  skips: number;
  set: (p: Partial<ArenaProps>) => void;
  right: (asker: string, putOut?: string[], gaveWay?: string[], spark?: Spark) => ArenaMoment;
  wrong: (asker: string, spark?: Spark) => ArenaMoment;
  picks: string[];
  grid: () => ArenaDraw['grid'] | null;
  spark: () => { x: number; y: number; w: number; h: number; o: number; g: string } | null;
  gaveWay: (ids: string[]) => ArenaMoment;
  ask: (id: string | null) => void;
  plan: () => ReturnType<typeof arenaPlan>;
  layout: () => { rows: number; h: number; col: number; kind: string; sectors: number; tiers: number; px: number; spots: { id: string; x: number; y: number; fx: number; fy: number; row: number; shape: string; sector: number }[]; floor: string };
  boxes: () => { boxes: ReturnType<typeof figureBoxes>; overlaps: [string, string][] };
  spot: (id: string) => { x: number; y: number } | null;
  lose: () => boolean;
  drawn: () => string | null;
  rest: () => string;
  unmount: () => void;
  cells: () => ReturnType<typeof hitCells> | null;
  ready: boolean;
}
const H = (window as unknown as { __a: H }).__a = {
  stats: arenaStats, raf: 0, skips: 0, picks: [], ready: false,
  props: {
    scope, guardians: start, asking: askQ >= 0 && askQ < n ? `g${askQ}` : null, moment: null, won: Number(q.get('won') ?? 0),
    dark: q.get('dark') === '1', motion: (q.get('motion') ?? 'full') as ArenaProps['motion'], ...(q.get('h') !== null ? { height: Number(q.get('h')) } : {})
  }
} as H;
/* Every animation frame of the page (the arena's own counter is `stats.frames`). */
const raf0 = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (cb: FrameRequestCallback): number => raf0((t) => { H.raf += 1; cb(t); });

let push: (p: ArenaProps) => void = () => undefined;
H.set = (p) => { H.props = { ...H.props, ...p }; push(H.props); };
const after = (fn: (g: ArenaGuardian) => ArenaGuardian): ArenaGuardian[] => H.props.guardians.map(fn);
const wonOf = (gs: readonly ArenaGuardian[]): number => gs.filter((g) => g.gaveWay).length / Math.max(1, gs.length);
H.right = (asker, putOut = [asker], gaveWay = [], spark) => {
  const out = new Map<string, number>();
  for (const t of putOut) out.set(t, (out.get(t) ?? 0) + 1);
  const gs = after((g) => {
    const k = out.get(g.id) ?? 0, falls = gaveWay.includes(g.id);
    return k === 0 && !falls ? g : { ...g, lights: falls ? 0 : Math.max(0, g.lights - k), taken: (g.taken ?? 0) + Math.min(g.lights, falls ? Math.max(k, g.lights) : k), warm: falls ? 0 : Math.min(g.warm, Math.max(0, g.lights - k)), gaveWay: falls || g.gaveWay, ...(falls ? { tone: 1 } : {}) };
  });
  const m: ArenaMoment = { kind: 'right', since: performance.now(), tower: asker, putOut, ...(gaveWay.length > 0 ? { gaveWay } : {}), ...(spark === undefined ? {} : { spark }) };
  H.set({ guardians: gs, moment: m, won: wonOf(gs) });
  return m;
};
H.wrong = (asker, spark) => {
  const gs = after((g) => (g.id === asker ? { ...g, lights: g.lights + 1, warm: g.warm + 1, grown: g.grown + 1 } : g));
  const m: ArenaMoment = { kind: 'wrong', since: performance.now(), tower: asker, ...(spark === undefined ? {} : { spark }) };
  H.set({ guardians: gs, moment: m });
  return m;
};
H.gaveWay = (ids) => {
  const gs = after((g) => (ids.includes(g.id) ? { ...g, lights: 0, taken: (g.taken ?? 0) + g.lights, warm: 0, gaveWay: true, tone: 1 } : g));
  const m: ArenaMoment = { kind: 'gaveWay', since: performance.now(), tower: ids[0]!, gaveWay: ids };
  H.set({ guardians: gs, moment: m, won: wonOf(gs) });
  return m;
};
H.ask = (id) => H.set({ asking: id });
H.grid = () => arenaStats.last?.grid ?? null;
H.spark = () => {
  const el = document.querySelector('[data-arena-spark]') as HTMLElement | null;
  if (el === null || el.dataset.on !== '1') return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, o: Number(getComputedStyle(el).opacity), g: el.dataset.g ?? '' };
};
/* As the arena plans it: its flat picture only fades (full → reduced). */
H.plan = () => arenaPlan(H.props.moment, {}, document.querySelector('.cg-arena')?.getAttribute('data-arena') === 'flat' && H.props.motion === 'full' ? 'reduced' : H.props.motion);
const band = (): DOMRect => (document.querySelector('.cg-arena') as HTMLElement).getBoundingClientRect();
H.layout = () => {
  const r = band(), L = arenaLayout(H.props.scope, H.props.guardians, r.width, r.height);
  return { rows: L.rows, h: L.h, col: L.col, kind: L.kind, sectors: L.sectors, tiers: L.tiers.length, px: L.px, floor: H.props.scope === 'tower' ? 'round' : `${(H.props.scope as ArenaShape).sides}`, spots: L.spots.map((s) => ({ id: s.id, x: s.x, y: s.y, fx: s.fx, fy: s.fy, row: s.row, shape: s.shapeKey, sector: s.sector })) };
};
H.boxes = () => {
  const r = band(), L = arenaLayout(H.props.scope, H.props.guardians, r.width, r.height);
  const d = arenaFrame({ layout: L, guardians: H.props.guardians, moment: null, plan: null, ask: { from: null, to: H.props.asking, since: -Infinity }, won: { from: H.props.won, to: H.props.won }, skipped: -Infinity, motion: 'off', dark: H.props.dark }, performance.now());
  const boxes = figureBoxes(L, d);
  return { boxes, overlaps: overlaps(boxes).filter(([x, y]) => x !== H.props.asking && y !== H.props.asking) };
};
H.spot = (id) => {
  const d = arenaStats.last, el = document.querySelector('.cg-arena') as HTMLElement | null;
  const f = d?.figures.find((x) => x.id === id);
  if (f === undefined || el === null) return null;
  const r = el.getBoundingClientRect(), L = arenaLayout(H.props.scope, H.props.guardians, r.width, r.height);
  const p = projectAt(L.view, f.x, f.y, f.foot + 0.5 * L.h * f.scale);
  return { x: r.left + p.x, y: r.top + p.y };
};
H.lose = () => {
  const c = document.querySelector('.cg-arena-canvas') as HTMLCanvasElement | null;
  const gl = (c?.getContext('webgl2') ?? c?.getContext('webgl')) as WebGL2RenderingContext | null;
  const ext = gl?.getExtension('WEBGL_lose_context');
  if (ext == null) return false;
  ext.loseContext();
  return true;
};

/** What stands, rounded: visible figures, plinths, lights (their number and sums, light green counted apart), the grid, the spark,
 *  flowers, water. */
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const digest = (d: ArenaDraw): string => JSON.stringify({
  figures: d.figures.filter((f) => f.alpha > 0.01).map((f) => [f.id, r3(f.x), r3(f.y), r3(f.foot), r3(f.scale), r3(f.alpha), r3(f.here), r3(f.bow), r3(f.side), r3(f.colours.body[0] + f.colours.body[1] * 3 + f.colours.body[2] * 7)]),
  plinths: d.plinths.filter((p) => p.alpha > 0.01 && p.sink < 1).map((p) => [p.id, r3(p.sink), r3(p.alpha), r3(p.band[0] + p.band[1] * 3 + p.band[2] * 7)]),
  lights: [d.lights.filter((l) => l.a > 0.01).length, r3(d.lights.filter((l) => l.a > 0.01).reduce((a, l) => a + l.x + l.z * 3 + l.d * 7 + l.a * 11 + l.g * 13 + l.ring * 17, 0))],
  grid: [r3(d.grid.pitch), d.grid.perRow, d.grid.rows],
  spark: d.spark === null ? null : [r3(d.spark.x), r3(d.spark.y), r3(d.spark.d), r3(d.spark.g), r3(d.spark.a)],
  flowers: [d.flowers.filter((x) => x.a * x.k > 0.01).length, r3(d.flowers.reduce((a, x) => a + x.k * x.a, 0))],
  water: d.water.filter((w) => w.a > 0.01).map((w) => [r3(w.level), r3(w.a)])
});
H.drawn = () => (arenaStats.last === null ? null : digest(arenaStats.last));
H.cells = () => {
  const d = arenaStats.last;
  if (d === null) return null;
  const r = band();
  return hitCells(arenaLayout(H.props.scope, H.props.guardians, r.width, r.height), d);
};
H.rest = () => {
  const r = band(), L = arenaLayout(H.props.scope, H.props.guardians, r.width, r.height);
  return digest(arenaFrame({ layout: L, guardians: H.props.guardians, moment: null, plan: null, ask: { from: null, to: H.props.asking, since: -Infinity }, won: { from: H.props.won, to: H.props.won }, skipped: -Infinity, motion: H.props.motion, dark: H.props.dark }, performance.now()));
};

document.documentElement.dataset.motion = H.props.motion;
if (H.props.dark) document.documentElement.dataset.mode = 'dark';

function Page() {
  const [p, setP] = useState<ArenaProps>(H.props);
  useEffect(() => { push = (x) => setP(x); H.ready = true; }, []);
  return (
    <div className="harness-arena">
      <Arena {...p} onSkip={() => { H.skips += 1; }} {...(q.get('pick') === '1' ? { onPick: (id: string) => { H.picks.push(id); } } : {})} />
    </div>
  );
}

const reactRoot = createRoot(document.getElementById('root')!);
H.unmount = () => reactRoot.unmount();
reactRoot.render(createElement(Catch, null, createElement(Page)));
