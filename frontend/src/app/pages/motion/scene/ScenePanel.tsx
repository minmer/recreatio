/**
 * 2026-12-18 — WHAT STANDS UNDER A SCENE (`LiveDrawing.tsx` puts it into its panel): the step (◀ ▶ and its words), a
 * comparison side by side, the legend of the colours, the state of the whole (short circuit …), the inspector of the
 * tapped part (the kernel's results with units), small graphs of values over time, the cards to put on blank callouts,
 * and which kind of connection the learner draws. Values change without a new build: the drawing calls `refresh`
 * (at most a few times a second).
 */

import { useEffect, useReducer, type MutableRefObject, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { fmt, toNum } from '../expr';
import type { Drawing } from '../drawing';
import type { Program } from '../liveRun';
import { stateOf } from './draw';
import { compareDrawing } from './steps';
import { numberText } from './visual';

export interface ScenePanelProps {
  readonly program: Program;
  readonly drawing: Drawing;
  readonly version: number;
  readonly selected: string | null;
  readonly locked: boolean;
  /** The step shown now (index into `world.steps`). */
  readonly step: number;
  /** Own navigation (not in a presentation, which moves the steps itself). */
  readonly ownNav: boolean;
  readonly onStep: (i: number) => void;
  /** The card the learner holds (tapped in the tray, to put on a slot). */
  readonly card: string | null;
  readonly onCard: (id: string | null) => void;
  readonly onKind: (kind: string) => void;
  /** The drawing calls this when values changed. */
  readonly refresh: MutableRefObject<(() => void) | null>;
  /** One side of a comparison (a still drawing). */
  readonly side: (drawing: Drawing, key: string) => ReactNode;
}

const HISTORY_W = 120;
const HISTORY_H = 32;

function Spark({ points }: { readonly points: readonly { at: number; v: number }[] }) {
  if (points.length < 2) return <svg className="sc-spark" viewBox={`0 0 ${HISTORY_W} ${HISTORY_H}`} aria-hidden="true" />;
  const a0 = points[0].at;
  const a1 = points[points.length - 1].at;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const x = (a: number) => (a1 === a0 ? HISTORY_W : ((a - a0) / (a1 - a0)) * (HISTORY_W - 4) + 2);
  const y = (v: number) => (hi === lo ? HISTORY_H / 2 : HISTORY_H - 3 - ((v - lo) / (hi - lo)) * (HISTORY_H - 6));
  const pts = points.map((p) => `${Math.round(x(p.at) * 10) / 10},${Math.round(y(p.v) * 10) / 10}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg className="sc-spark" viewBox={`0 0 ${HISTORY_W} ${HISTORY_H}`} aria-hidden="true">
      <polyline className="sc-spark-line" points={pts} />
      <circle className="sc-spark-dot" cx={x(last.at)} cy={y(last.v)} r={2.4} />
    </svg>
  );
}

export function ScenePanel({ program, drawing, version, selected, locked, step, ownNav, onStep, card, onCard, onKind, refresh, side }: ScenePanelProps) {
  const t = useT();
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let last = 0;
    let timer = 0;
    refresh.current = () => {
      const now = Date.now();
      if (now - last > 180) { last = now; force(); return; }
      if (timer === 0) timer = window.setTimeout(() => { timer = 0; last = Date.now(); force(); }, 200);
    };
    return () => { refresh.current = null; if (timer !== 0) window.clearTimeout(timer); };
  }, [refresh]);
  void version;

  const world = program.world;
  const scene = world?.scene ?? null;
  if (world === null || scene === null) return null;
  const spec = scene.spec;
  const steps = spec.steps;
  const now = steps[step] ?? null;
  const word = (key: string) => t(`scene.${key}`);
  const kernel = spec.kernel;

  /* the inspector: the tapped part's results */
  const part = selected === null ? undefined : world.get(selected);
  const rows: { key: string; label: string; value: string }[] = [];
  if (part !== undefined && kernel !== null) {
    const env = part.env;
    const unit = (k: string) => kernel.units[k] ?? '';
    const label = (k: string) => kernel.labels[k] ?? word(`value.${k}`);
    if (kernel.type === 'network') {
      const role = part.kind.spec.scene?.net?.type ?? (part.ends !== null ? 'wire' : null);
      if (role !== null) {
        rows.push({ key: 'through', label: label('through'), value: numberText(toNum(env.through), 3, unit('through')) });
        rows.push({ key: 'across', label: label('across'), value: numberText(toNum(env.across), 3, unit('across')) });
        if (role === 'ammeter' || role === 'voltmeter') rows.push({ key: 'reading', label: label('reading'), value: numberText(toNum(env.reading), 3, unit(role === 'ammeter' ? 'through' : 'across')) });
        if (part.ends === null) rows.push({ key: 'power', label: label('power'), value: numberText(toNum(env.power), 3, unit('power')) });
      }
    } else {
      for (const [k, v] of Object.entries(part.data)) if (k !== 'text') rows.push({ key: k, label: kernel.labels[k] ?? k, value: v });
    }
    const st = stateOf(scene, env.state, word);
    if (st !== null) rows.push({ key: 'state', label: label('state'), value: st.label });
  }

  const overall = stateOf(scene, program.env.state, word);
  const colour = spec.look.color;
  const drawable = scene.drawKinds();
  const placed = new Set(scene.cards.values());

  return (
    <div className="sc-panel">
      {steps.length > 0 && (
        <div className="sc-steps">
          {ownNav && steps.length > 1 && (
            <div className="sc-step-nav">
              <button type="button" className="wk-btn wk-btn-line sc-step-btn" disabled={step <= 0} aria-label={word('step.prev')} onClick={() => onStep(step - 1)}>{'‹'}</button>
              <span className="sc-step-count">{t('scene.step.of', { n: step + 1, all: steps.length })}</span>
              <button type="button" className="wk-btn wk-btn-line sc-step-btn" disabled={step >= steps.length - 1} aria-label={word('step.next')} onClick={() => onStep(step + 1)}>{'›'}</button>
            </div>
          )}
          {now !== null && now.say !== '' && <p className="sc-caption" aria-live="polite">{now.say}</p>}
        </div>
      )}
      {now?.compare != null && (
        <div className="sc-compare" role="group" aria-label={word('compare.label')}>
          {(['a', 'b'] as const).map((k) => (
            <figure key={k} className="sc-compare-side">
              {side(compareDrawing(drawing, now.compare![k]), `${step}-${k}`)}
              <figcaption className="sc-compare-label">{now.compare![k].label || word(`compare.${k}`)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {overall !== null && <p className={`sc-overall is-${overall.tone}`} role="status">{overall.label}</p>}
      {colour !== null && (
        <div className="sc-legend">
          <span className="sc-legend-label">{colour.legend || word('legend.value')}</span>
          <span className="sc-legend-row">
            {colour.min !== null && <span className="sc-legend-end">{fmt(colour.min, 2)}</span>}
            <span className={`sc-legend-bar is-${colour.scheme}`} aria-hidden="true" />
            {colour.max !== null && <span className="sc-legend-end">{fmt(colour.max, 2)}</span>}
          </span>
        </div>
      )}
      {rows.length > 0 && part !== undefined && (
        <dl className="sc-inspect" aria-label={word('inspect.label')}>
          <div className="sc-inspect-head">{scene.textOf(part)}</div>
          {rows.map((r) => (
            <div key={r.key} className="sc-inspect-row">
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {spec.history.length > 0 && (
        <div className="sc-history">
          {spec.history.map((h, i) => {
            const pts = scene.history[i] ?? [];
            const last = pts[pts.length - 1];
            return (
              <div key={i} className="sc-history-one">
                <span className="sc-history-label">{h.label || h.value}</span>
                <Spark points={pts} />
                <span className="sc-history-value">{last === undefined ? '' : numberText(last.v, 2, h.unit)}</span>
              </div>
            );
          })}
        </div>
      )}
      {spec.cards.length > 0 && !locked && (
        <div className="sc-cards">
          <p className="sc-hint">{word(card === null ? 'cards.hint' : 'cards.place')}</p>
          <div className="sc-card-row">
            {spec.cards.map((c) => (
              <button key={c.id} type="button" data-card={c.id}
                className={`sc-card-btn${card === c.id ? ' is-held' : ''}${placed.has(c.id) ? ' is-placed' : ''}`}
                aria-pressed={card === c.id} onClick={() => onCard(card === c.id ? null : c.id)}>
                {c.text}
              </button>
            ))}
          </div>
        </div>
      )}
      {drawable.length > 0 && !locked && (
        <div className="sc-connect">
          <p className="sc-hint">{word('connect.hint')}</p>
          {drawable.length > 1 && (
            <div className="sc-kind-row" role="group" aria-label={word('connect.kind')}>
              {drawable.map((k) => (
                <button key={k} type="button" className={`wk-btn sc-kind-btn${scene.drawKind === k ? '' : ' wk-btn-line'}`}
                  aria-pressed={scene.drawKind === k} onClick={() => onKind(k)}>
                  {world.spec.kinds.find((x) => x.name === k)?.label || k}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
