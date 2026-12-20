/**
 * 2026-12-20 — VALUES OVER TIME (`world.scopes`): the last seconds of a few values, like on an oscilloscope. One axis, quiet
 * grid, lines in the fixed series colours (the same as charts in the markup, `visuals.css`); the table above the plot names
 * every line and gives its value now — or at the moment the finger points to —, its smallest and its largest.
 */

import { useId, useState, type PointerEvent } from 'react';

import { useT } from '../../../core/i18n';
import { fmt } from '../expr';
import type { SceneRun, ScopeData } from './run';
import type { ScopeSpec } from './unitModel';
import { numberText } from './visual';
import { useFresh, type Listeners } from './tools';
import { useWidth } from '../../../ui/useWidth';
import '../../../library/visuals/visuals.css';

/** The plot's width in its own units when it is not measured yet; measured, one unit is one pixel (so the numbers on the axes are
 *  TICK pixels on every screen). */
const W0 = 320;
const H = 128;
const LEFT = 40;
/** The size of the numbers on the axes, in pixels (never under 12 on a screen). */
const TICK = 12;
const RIGHT = 8;
const TOP = 8;
const BOTTOM = 20;

/** Round steps for an axis: about `n` of them between lo and hi. */
export function ticksOf(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo) / Math.max(1, n);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw * 0.999) ?? power * 10;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/**
 * A small range reads in thousandths, millionths … of its unit ("4,2 mA", not "0,0042 A"); below a millionth there is
 * nothing to see but the rounding of the computation: the line lies at 0.
 */
const PREFIXED = new Set(['V', 'A', 'W', 'Ω', 'F', 'H', 'J', 'C', 's', 'N', 'm', 'g', 'l', 'mol', 'T', 'Pa']);
const NOTHING = 1e-6;
function readIn(size: number, unit: string): readonly [number, string] {
  if (size >= 0.05 || size < NOTHING || !PREFIXED.has(unit)) return [1, unit];
  return size >= 0.05e-3 ? [1e3, `m${unit}`] : [1e6, `µ${unit}`];
}

const digitsFor = (step: number): number => Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)));

/** The range of what is shown, a little wider, with zero in it when it is near. */
function rangeY(data: ScopeData, from: number): readonly [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  data.v.forEach((v) => v.forEach((y, k) => { if (data.t[k]! >= from && Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }));
  if (lo > hi) return [0, 1];
  if (lo > 0 && lo < hi * 0.5) lo = 0;
  if (hi < 0 && hi > lo * 0.5) hi = 0;
  const pad = hi === lo ? Math.max(0.5, Math.abs(hi) * 0.1) : (hi - lo) * 0.06;
  return [lo === 0 ? 0 : lo - pad, hi === 0 ? 0 : hi + pad];
}

function OneScope({ spec, data, mine = false }: { spec: ScopeSpec; data: ScopeData; mine?: boolean }) {
  const t = useT();
  const clip = `sc${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [box, width] = useWidth();
  const W = width > 0 ? Math.max(200, width) : W0;
  const [at, setAt] = useState<number | null>(null);
  const last = data.t[data.t.length - 1] ?? 0;
  const from = Math.max(0, last - spec.window);
  const to = from + spec.window;
  let size = 0;
  data.v.forEach((v) => v.forEach((y, k) => { if (data.t[k]! >= from && Number.isFinite(y)) size = Math.max(size, Math.abs(y)); }));
  const [times, unit] = readIn(Math.max(size, Math.abs(spec.min ?? 0), Math.abs(spec.max ?? 0)), spec.unit);
  const [autoLo, autoHi] = size < NOTHING ? [-1, 1] : rangeY(data, from);
  const lo = spec.min ?? autoLo;
  const hi = Math.max(spec.max ?? autoHi, lo + 1e-9);
  const x = (s: number) => LEFT + ((s - from) / spec.window) * (W - LEFT - RIGHT);
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM);
  const yTicks = ticksOf(lo * times, hi * times, 3);
  const xTicks = ticksOf(from, to, 4);
  const yd = digitsFor(Math.abs((yTicks[1] ?? hi) - (yTicks[0] ?? lo)) || 1);
  const xd = digitsFor(Math.abs((xTicks[1] ?? to) - (xTicks[0] ?? from)) || 1);
  /* The moment the finger points to: the nearest one written down. */
  const index = (s: number): number => { let best = 0; for (let i = 1; i < data.t.length; i += 1) if (Math.abs(data.t[i]! - s) < Math.abs(data.t[best]! - s)) best = i; return best; };
  const shown = at === null ? data.t.length - 1 : index(at);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = from + (((e.clientX - r.left) / r.width) * W - LEFT) / (W - LEFT - RIGHT) * spec.window;
    setAt(s < from || s > last ? null : s);
  };
  const digits = Math.min(6, yd + 1);
  const rows = spec.traces.map((trace, i) => {
    const seen = data.v[i]!.filter((v, k) => data.t[k]! >= from && Number.isFinite(v));
    return { label: trace.label || trace.value, now: data.v[i]![shown], min: seen.length === 0 ? null : Math.min(...seen), max: seen.length === 0 ? null : Math.max(...seen) };
  });
  const say = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '–' : numberText(Math.abs(v) < NOTHING ? 0 : v * times, digits, unit));
  return (
    <figure className={`sc-scope vz${mine ? ' is-mine' : ''}`} data-sc-scope={mine ? 'mine' : 'author'}>
      {spec.label !== '' && <figcaption className="vz-title">{spec.label}</figcaption>}
      <table className="sc-scope-table">
        <thead><tr><th scope="col" /><th scope="col">{at === null ? t('scene.scope.now') : numberText(data.t[shown] ?? 0, 2, 's')}</th><th scope="col">{t('scene.scope.min')}</th><th scope="col">{t('scene.scope.max')}</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}><th scope="row"><span className={`sc-scope-key is-${i + 1}`} aria-hidden="true" />{r.label}</th><td>{say(r.now)}</td><td>{say(r.min)}</td><td>{say(r.max)}</td></tr>
        ))}</tbody>
      </table>
      <div ref={box} className="sc-scope-box">
      <svg viewBox={`0 0 ${W} ${H}`} className="sc-scope-plot" role="img" aria-label={spec.label || t('scene.scope.label')}
        onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <clipPath id={clip}><rect x={LEFT} y={TOP} width={W - LEFT - RIGHT} height={H - TOP - BOTTOM} /></clipPath>
        {yTicks.map((v) => (
          <g key={v}>
            <line className={v === 0 ? 'sc-scope-zero' : 'sc-scope-grid'} x1={LEFT} x2={W - RIGHT} y1={y(v / times)} y2={y(v / times)} />
            <text className="sc-scope-tick is-y" fontSize={TICK} x={LEFT - 5} y={y(v / times)}>{fmt(v, yd)}</text>
          </g>
        ))}
        {xTicks.map((v) => <text key={v} className="sc-scope-tick" fontSize={TICK} x={Math.min(W - RIGHT - 6, x(v))} y={H - 6}>{numberText(v, xd, 's')}</text>)}
        <g clipPath={`url(#${clip})`}>
          {spec.traces.map((_tr, i) => <polyline key={i} className={`sc-scope-line is-${i + 1}`} points={pointsOf(data, i, from, x, y)} />)}
        </g>
        {at !== null && data.t.length > 0 && (
          <g>
            <line className="sc-scope-cross" x1={x(data.t[shown]!)} x2={x(data.t[shown]!)} y1={TOP} y2={H - BOTTOM} />
            {rows.map((r, i) => (r.now == null || !Number.isFinite(r.now) ? null : <circle key={i} className={`sc-scope-dot is-${i + 1}`} cx={x(data.t[shown]!)} cy={y(r.now)} r={4} />))}
          </g>
        )}
      </svg>
      </div>
    </figure>
  );
}

/** The line as points — no more than the plot can show. */
function pointsOf(data: ScopeData, i: number, from: number, x: (s: number) => number, y: (v: number) => number): string {
  const out: string[] = [];
  let px = -Infinity;
  for (let k = 0; k < data.t.length; k += 1) {
    const s = data.t[k]!;
    const v = data.v[i]![k]!;
    if (s < from - 0.05 || !Number.isFinite(v)) continue;
    const X = x(s);
    if (X - px < 0.4 && k < data.t.length - 1) continue;
    px = X;
    out.push(`${Math.round(X * 10) / 10},${Math.round(y(v) * 10) / 10}`);
  }
  return out.join(' ');
}

/**
 * The author's scopes, then (2026-12-21, A3) the learner's own — one per unit, marked as his ("Your graph"), the same look; they
 * are view state, never part of the content.
 */
export function SceneScopes({ scene, listeners }: { scene: SceneRun; listeners: Listeners }) {
  const t = useT();
  useFresh(listeners, 60);
  if (scene.spec.scopes.length === 0 && scene.mine.length === 0) return null;
  return (
    <div className="sc-scopes" data-sc-scopes={scene.spec.scopes.length + scene.mine.length}>
      {scene.spec.scopes.map((s, i) => <OneScope key={i} spec={s} data={scene.scopes[i]!} />)}
      {scene.mine.map((m) => (
        <OneScope key={`mine:${m.unit}`} mine data={m.data}
          spec={{ label: t('scene.scope.mine', { unit: m.unit || '–' }), window: m.window, unit: m.unit, min: null, max: null, traces: m.traces.map((x) => ({ value: '', label: x.label })) }} />
      ))}
    </div>
  );
}
