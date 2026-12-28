/**
 * 2026-11-16 — GRAFIKEN ZEICHNEN (gelesen in `../visual.ts`). Ein eigenes Bündel, geladen, sobald ein Text eine Grafik trägt
 * (`../VisualBlock.tsx`).
 *
 * <b>Wie ein Diagramm hier aussieht</b> (dataviz, geprüft mit `validate_palette.js` gegen beide Flächen #ffffff / #1f1c16):
 * die acht Reihenfarben in fester Reihenfolge (nie im Kreis; Punkte höchstens drei), dünne Marken (Linien 2 px, Punkte 8 px,
 * Säulen mit 4 px runden Enden an der Null), 2 px Fläche zwischen aneinanderliegenden Flächen, eine Achse (nie zwei), leise
 * Gitter. Jede Grafik ist EIN Tabulatorhalt: Zeiger und Pfeiltasten zeigen denselben Hinweis. Ab zwei Reihen steht immer
 * eine Legende, bis vier Linien tragen dazu ihren Namen am Ende. Text trägt nie die Farbe einer Reihe. Unter jedem Diagramm
 * seine Tabelle („Dane") — so ist keine Information nur in der Farbe (drei helle Farben liegen unter 3:1 auf Weiss).
 *
 * Ein Schema und ein Baum: Kästen (Zapis, auch Wzory) in Schichten, die Kanten nach dem Messen gezeichnet. Eine Zeitleiste:
 * eine senkrechte Linie mit den Daten. Breite gemessen (ResizeObserver) — auf dem Telefon bleibt die Schrift lesbar; was nicht
 * passt, rollt in seinem Kasten seitwärts, nie die Seite.
 */

import { lazy, Suspense, useContext, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { texPlain } from '../../core/tex';
import { isExprError, toNum } from '../../pages/motion/expr';
import { niceTicks, plotFrame, plotSamples, pointLabel, snapToTick, stepTicks } from '../plotLayout';
import { placeWords } from '../placeLink';
import { VisualInQuestion } from '../visualPlace';
import { chartBoundOnly, chartNumericX, chartPlain, LINE_MARKERS_UP_TO, MAX_ROWS, readVisual, type BoardVisual, type ChartVisual, type DiagramVisual, type PlotVisual, type TimelineVisual } from '../visual';
import './visuals.css';
import { MapView } from '../../ui/geo/MapView';
import { useWidth } from '../../ui/useWidth';

export type LabelOf = (text: string) => ReactNode;

/* -- Bausteine ---------------------------------------------------------------------------------------------- */

/** Eine Zeile ohne Zapis — für Text im SVG (dort gibt es keine Wzory): `$x^2$` wird „x²"-artig lesbar. */
const plain = (text: string): string => placeWords(text).replace(/\$\$?([^$]+)\$\$?/g, (_m, tex: string) => texPlain(tex)).replace(/\*\*?|\[\[(?:[^|\]]*\|)?|\|@[^\]]*\]\]|\]\]/g, '');

/** Glatte Achsenteilung (1, 2, 5 × 10ⁿ) — seit 2026-12-10 in `../plotLayout.ts`, hier weiter für die Diagramme und die Prüfungen. */
export { niceTicks };

function useNumber() {
  const t = useT();
  return useMemo(() => {
    const f = new Intl.NumberFormat(t.lang, { maximumFractionDigits: 2 });
    return (v: number) => f.format(v);
  }, [t.lang]);
}

/** Pfeiltasten: Punkt für Punkt; Pos1/Ende; Esc schliesst. */
function stepKey(e: KeyboardEvent, at: number | null, n: number): number | null | undefined {
  if (n === 0) return undefined;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') return at === null ? 0 : Math.min(n - 1, at + 1);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') return at === null ? n - 1 : Math.max(0, at - 1);
  if (e.key === 'Home') return 0;
  if (e.key === 'End') return n - 1;
  if (e.key === 'Escape') return null;
  return undefined;
}

/** Der Hinweis über einem Punkt (Ort über zwei CSS-Variablen, vor dem Zeichnen gesetzt — kein Sprung). */
function Tip({ x, y, width, title, lines }: { x: number; y: number; width: number; title: ReactNode; lines: readonly { key: string; slot: number | null; value: string; name: ReactNode }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const side = x < width * 0.3 ? ' is-left' : x > width * 0.7 ? ' is-right' : '';
  useLayoutEffect(() => {
    ref.current?.style.setProperty('--tip-x', `${Math.round(x)}px`);
    ref.current?.style.setProperty('--tip-y', `${Math.round(y)}px`);
  }, [x, y]);
  return (
    <div ref={ref} className={`vz-tip${side}`} role="status" data-visual-tip="">
      <span className="vz-tip-title">{title}</span>
      {lines.map((l) => (
        <span key={l.key} className="vz-tip-line">
          {l.slot !== null && <Swatch slot={l.slot} />}
          <strong>{l.value}</strong> <span>{l.name}</span>
        </span>
      ))}
    </div>
  );
}

const Swatch = ({ slot, line = false }: { slot: number; line?: boolean }) => (
  <svg className="vz-swatch" width={12} height={12} aria-hidden>
    {line ? <line className={`vz-stroke-${slot}`} x1={1} x2={11} y1={6} y2={6} /> : <rect className={`vz-fill-${slot}`} x={0} y={0} width={12} height={12} rx={3} />}
  </svg>
);

function Legend({ names, label, line = false }: { names: readonly string[]; label: LabelOf; line?: boolean }) {
  if (names.length < 2) return null;
  return (
    <ul className="vz-legend" data-visual-legend={names.length}>
      {names.map((n, i) => <li key={i}><Swatch slot={(i % 8) + 1} line={line} /><span>{label(n)}</span></li>)}
    </ul>
  );
}

/** Die Figur: Titel, Grafik, Quelle — und, wo es Zahlen gibt, ihre Tabelle (dieselben Werte, ohne Zeiger). */
function Figure({ kind, title, source, table, label, children }: { kind: string; title: string; source: string; table?: ReactNode; label: LabelOf; children: ReactNode }) {
  const t = useT();
  return (
    <figure className={`vz vz-is-${kind}`} data-visual={kind}>
      {title !== '' && <figcaption className="vz-title">{label(title)}</figcaption>}
      {children}
      {source !== '' && <p className="vz-source">{t('visuals.sourceWord')} {label(source)}</p>}
      {table !== undefined && (
        <details className="vz-data" data-visual-data="">
          <summary>{t('visuals.data')}</summary>
          <div className="lib-table-wrap">{table}</div>
        </details>
      )}
    </figure>
  );
}

/* -- Diagramme aus Tabellen ---------------------------------------------------------------------------------- */

const PLOT_H = 200;
const AXIS_H = 26;
const PAD_T = 12;
const PAD_R = 12;
const GAP = 2;

/** Ein Rechteck mit runden Enden nur an der Spitze (weg von der Null) — für Säulen und gestapelte Teile. */
function barPath(x: number, w: number, y0: number, y1: number, round: boolean): string {
  const up = y1 < y0;
  const h = Math.abs(y1 - y0);
  const r = round ? Math.min(4, w / 2, h) : 0;
  if (h <= 0) return '';
  if (up) return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`;
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 - r} V${y0} Z`;
}

function DataTable({ v, label, fmt, share }: { v: ChartVisual; label: LabelOf; fmt: (n: number) => string; share?: boolean }) {
  return (
    <table className="lib-table vz-table">
      <thead><tr><th>{label(v.x)}</th>{v.series.map((s, i) => <th key={i}>{label(s)}</th>)}</tr></thead>
      <tbody>
        {v.rows.map((r, i) => {
          const sum = r.values.reduce<number>((a, b) => a + Math.max(0, b ?? 0), 0);
          return (
            <tr key={i}>
              <th scope="row">{label(r.label)}</th>
              {/* 2026-12-14 — mit Unsicherheit „3,1 ± 0,2". */}
              {r.values.map((x, j) => <td key={j} className="vz-num">{x === null ? '–' : `${fmt(x)}${r.errors[j] == null ? '' : ` ± ${fmt(r.errors[j]!)}`}${v.unit === '' ? '' : ` ${v.unit}`}${share === true && sum > 0 ? ` (${fmt((100 * Math.max(0, x)) / sum)} %)` : ''}`}</td>)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Chart({ v, label }: { v: ChartVisual; label: LabelOf }) {
  const t = useT();
  const fmt = useNumber();
  const [ref, width] = useWidth();
  const [hover, setAt] = useState<number | null>(null);
  /* 2026-12-14 — `pointer: crosshair`: wo der Zeiger steht, in Achseneinheiten (x: bei Säulen die Nummer der Zeile). */
  const [cross, setCross] = useState<{ x: number; y: number } | null>(null);
  const clip = `vz-clip-${useMemo(() => Math.random().toString(36).slice(2, 8), [])}`;
  const fixed = (value: number, digits: number) => new Intl.NumberFormat(t.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  const valueText = (x: number | null) => (x === null ? '–' : `${fmt(x)}${v.unit === '' ? '' : ` ${v.unit}`}`);
  const n = v.rows.length;
  const at = hover !== null && hover < n ? hover : null;
  const S = v.series.length;
  const name = v.title === '' ? t(`visuals.chartName.${v.type}`) : plain(v.title);

  /* 2026-12-14 — `data: off` ohne Tabelle (und ohne Werte an waagrechten Balken), `pointer: off|crosshair` ohne Hinweis mit Wert. */
  const table = v.data ? <DataTable v={v} label={label} fmt={fmt} share={v.type === 'share'} /> : undefined;
  if (v.type === 'hbar' || v.type === 'share') return <Figure kind={`chart-${v.type}`} title={v.title} source={v.source} label={label} table={table}>
    <Legend names={v.series} label={label} />
    {v.type === 'hbar' ? <HBars v={v} label={label} valueText={valueText} /> : <ShareBars v={v} label={label} fmt={fmt} />}
  </Figure>;

  /* 2026-12-14 — die Grenzen eines Bandes sind keine eigene Linie: ohne Farbe, ohne Legende (die Farben zählen nur die sichtbaren). */
  const hidden = chartBoundOnly(v);
  const slots = new Map<number, number>();
  v.series.forEach((_s, j) => { if (!hidden.has(j)) slots.set(j, (slots.size % 8) + 1); });
  const slot = (j: number) => slots.get(j) ?? (j % 8) + 1;
  const shownSeries = v.series.filter((_s, j) => !hidden.has(j));
  /* Unsicherheiten zeichnen Säulen, Linien und Punkte. */
  const drawErrors = v.type === 'bar' || v.type === 'line' || v.type === 'scatter';
  const errOf = (r: ChartVisual['rows'][number], j: number): number | null => (drawErrors ? r.errors[j] ?? null : null);

  /* Senkrecht: Säulen, gestapelt, Linie, Punkte. Die Werte als Achse (eine), von 0 aus — Linien und Punkte dürfen frei. */
  const all = v.rows.flatMap((r) => r.values.flatMap((x, j) => { if (x === null) return []; const e = errOf(r, j); return e === null ? [x] : [x - e, x + e]; }))
    .concat(v.refs.filter((r) => r.axis === 'y').map((r) => r.at));
  const stackedTop = v.type === 'stacked' ? Math.max(0, ...v.rows.map((r) => r.values.reduce<number>((a, b) => a + Math.max(0, b ?? 0), 0))) : 0;
  const free = v.type === 'line' || v.type === 'scatter';
  const lo0 = Math.min(...all, free ? Infinity : 0);
  const hi0 = v.type === 'stacked' ? Math.max(stackedTop, ...v.refs.filter((r) => r.axis === 'y').map((r) => r.at)) : Math.max(...all, free ? -Infinity : 0);
  const autoLo = Number.isFinite(lo0) ? lo0 : 0;
  const autoHi = Number.isFinite(hi0) ? hi0 : 1;
  /* 2026-12-14 — `y: 0..14 pH step 2`: fester Bereich und eigener Strichabstand wie bei ```plot (`plotLayout.ts`). */
  let ticks: number[];
  let lo: number;
  let hi: number;
  if (v.yRange !== null) {
    [lo, hi] = v.yRange;
    ticks = (v.yStep === null ? null : stepTicks(lo, hi, v.yStep)) ?? niceTicks(lo, hi, 4).filter((x) => x >= lo - 1e-9 && x <= hi + 1e-9);
  } else {
    const own = v.yStep === null ? null : stepTicks(Math.floor(autoLo / v.yStep + 1e-9) * v.yStep, Math.max(Math.ceil(autoHi / v.yStep - 1e-9) * v.yStep, Math.floor(autoLo / v.yStep + 1e-9) * v.yStep + v.yStep), v.yStep);
    ticks = own ?? niceTicks(autoLo, autoHi, 4);
    lo = ticks[0]!;
    hi = ticks[ticks.length - 1]!;
  }
  const padL = Math.min(64, 14 + 7 * Math.max(...ticks.map((x) => fmt(x).length)));
  /* Bis vier Linien tragen ihren Namen am Ende — dafür rechts Platz. */
  const ends = v.type === 'line' && shownSeries.length <= 4;
  const padR = ends ? Math.min(120, 16 + 7 * Math.max(...shownSeries.map((s) => plain(s).length))) : PAD_R;
  const plotW = Math.max(0, width - padL - padR);
  const y = (x: number) => PAD_T + (PLOT_H - PAD_T) * (1 - (x - lo) / (hi - lo || 1));
  const numericX = chartNumericX(v);
  const xs = numericX ? v.rows.map((r) => r.at!).concat(v.refs.filter((r) => r.axis === 'x').map((r) => r.at)) : [];
  const xLo = numericX ? v.xRange?.[0] ?? Math.min(...xs) : 0;
  const xHi = numericX ? v.xRange?.[1] ?? Math.max(...xs) : 1;
  const band = n === 0 ? 0 : plotW / n;
  const X = (at: number) => padL + (plotW * (at - xLo)) / (xHi - xLo || 1);
  const cx = (i: number) => (numericX ? X(v.rows[i]!.at!) : padL + band * (i + 0.5));
  const nth = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 56))));
  /*
   * 2026-12-14 — Striche der x-Achse als Zahlen (glatt 1-2-5 oder `step`), wo die Zeilen keine Striche sein können: mit eigenem
   * Bereich oder Schritt, und über 200 Zeilen. Sonst wie bisher die Bezeichnungen jeder n-ten Zeile.
   */
  const xTicks = numericX && (v.xRange !== null || v.xStep !== null || n > MAX_ROWS)
    ? (v.xStep === null ? null : stepTicks(xLo, xHi, v.xStep)) ?? niceTicks(xLo, xHi, Math.max(3, Math.min(10, Math.floor(plotW / 70)))).filter((x) => x >= xLo - 1e-9 && x <= xHi + 1e-9)
    : null;
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const px = svgX(e);
    if (numericX) { let best = 0; for (let i = 1; i < n; i += 1) if (Math.abs(cx(i) - px) < Math.abs(cx(best) - px)) best = i; setAt(best); }
    else setAt(Math.max(0, Math.min(n - 1, Math.floor((px - padL) / Math.max(1, band)))));
  };
  const zero = y(Math.max(lo, Math.min(hi, 0)));
  const group = Math.min(band * 0.78, 18 * S + GAP * (S - 1));
  const barW = Math.max(2, (group - GAP * (S - 1)) / S);
  const tipY = at === null ? 0 : v.type === 'stacked'
    ? y(v.rows[at]!.values.reduce<number>((a, b) => a + Math.max(0, b ?? 0), 0))
    : y(Math.max(...v.rows[at]!.values.map((x) => x ?? lo)));
  const markers = v.type === 'scatter' || (v.type === 'line' && (v.markers ?? n <= LINE_MARKERS_UP_TO));
  /* Mit festem Bereich wird, was hinausragt, an der Zeichenfläche abgeschnitten. */
  const clipped = v.xRange !== null || v.yRange !== null;
  const clipAt = clipped ? `url(#${clip})` : undefined;

  /* 2026-12-14 — das Fadenkreuz: die Stelle des Zeigers in Achseneinheiten, gerundet auf ein Fünftel des Strichabstands. */
  const yTick = v.yStep ?? (ticks.length > 1 ? ticks[1]! - ticks[0]! : (hi - lo) / 4);
  const xTick = !numericX ? 0 : v.xStep ?? (() => { const nt = xTicks ?? niceTicks(xLo, xHi, Math.max(3, Math.min(10, Math.floor(plotW / 70)))); return nt.length > 1 ? nt[1]! - nt[0]! : (xHi - xLo) / 4; })();
  const crossOn = v.pointer === 'crosshair' && cross !== null;
  const cyVal = crossOn ? snapToTick(cross.y, yTick) : null;
  const cxVal = crossOn && numericX ? snapToTick(cross.x, xTick) : null;
  const crossPx = crossOn ? (numericX ? X(cxVal!.value) : padL + band * (Math.max(0, Math.min(n - 1, Math.round(cross.x))) + 0.5)) : 0;
  const crossPy = cyVal === null ? 0 : y(cyVal.value);
  const crossRow = crossOn && !numericX ? v.rows[Math.max(0, Math.min(n - 1, Math.round(cross.x)))] : undefined;
  const moveCross = (e: PointerEvent<SVGSVGElement>) => {
    const px = Math.max(padL, Math.min(padL + plotW, svgX(e)));
    const py = Math.max(PAD_T, Math.min(PLOT_H, svgY(e)));
    const yv = lo + ((PLOT_H - py) / (PLOT_H - PAD_T)) * (hi - lo);
    const xv = numericX ? xLo + ((px - padL) / Math.max(1, plotW)) * (xHi - xLo) : Math.max(0, Math.min(n - 1, Math.floor((px - padL) / Math.max(1, band))));
    setCross({ x: xv, y: yv });
  };
  const crossKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setCross(null); return; }
    const start = cross ?? { x: numericX ? (xLo + xHi) / 2 : Math.floor(n / 2), y: (lo + hi) / 2 };
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (dx === 0 && dy === 0) return;
    e.preventDefault();
    setCross({
      x: numericX ? Math.max(xLo, Math.min(xHi, start.x + (dx * xTick) / 5)) : Math.max(0, Math.min(n - 1, start.x + dx)),
      y: Math.max(lo, Math.min(hi, start.y + (dy * yTick) / 5))
    });
  };
  const handlers = v.pointer === 'on' ? {
    onPointerMove: pick, onPointerLeave: () => setAt(null), onBlur: () => setAt(null),
    onKeyDown: (e: KeyboardEvent<SVGSVGElement>) => { const next = stepKey(e, at, n); if (next !== undefined) { e.preventDefault(); setAt(next); } }
  } : v.pointer === 'crosshair' ? {
    onPointerMove: moveCross, onPointerDown: moveCross, onPointerLeave: () => setCross(null), onBlur: () => setCross(null), onKeyDown: crossKey
  } : {};
  const pointerAt = v.pointer === 'on' ? at : null;
  /* Vorgelesen: der Name und die Bezugslinien (die Werte stehen in der Tabelle); ohne Tabelle dazu Achsen und Reihen (`chartPlain`). */
  const spoken = !v.data ? chartPlain(v, name, fmt).join('. ') : v.refs.length === 0 ? name : [name, ...chartPlain({ ...v, data: false }, name, fmt).slice(-v.refs.length)].join('. ');

  return (
    <Figure kind={`chart-${v.type}`} title={v.title} source={v.source} label={label} table={table}>
      <Legend names={shownSeries} label={label} line={v.type === 'line'} />
      {v.y !== '' && <p className="vz-yname">{label(v.y)}</p>}
      <div className="vz-plot" ref={ref}>
        {width > 0 && (
          <svg width={width} height={PLOT_H + AXIS_H + (v.x !== '' && numericX ? 14 : 0)} role="img" aria-label={spoken} tabIndex={v.pointer === 'off' ? undefined : 0}
            className={`vz-svg${v.pointer === 'crosshair' ? ' is-crosshair' : ''}`} data-visual-pointer={v.pointer} {...handlers}>
            {clipped && <defs><clipPath id={clip}><rect x={padL} y={PAD_T - 1} width={plotW} height={PLOT_H - PAD_T + 2} /></clipPath></defs>}
            {ticks.map((tv) => (
              <g key={tv} aria-hidden>
                <line className={tv === 0 ? 'vz-axis' : 'vz-grid'} x1={padL} x2={width - padR} y1={y(tv)} y2={y(tv)} />
                <text className="vz-tick" x={padL - 6} y={y(tv) + 4} textAnchor="end">{fmt(tv)}</text>
              </g>
            ))}
            {xTicks !== null && xTicks.map((tv) => <line key={`gx${tv}`} className="vz-grid" x1={X(tv)} x2={X(tv)} y1={PAD_T} y2={PLOT_H} aria-hidden />)}
            {pointerAt !== null && !numericX && <rect className="vz-hover" x={padL + band * pointerAt} y={PAD_T} width={band} height={PLOT_H - PAD_T} />}
            {pointerAt !== null && numericX && <line className="vz-cross" x1={cx(pointerAt)} x2={cx(pointerAt)} y1={PAD_T} y2={PLOT_H} />}
            <g clipPath={clipAt}>
            {v.bands.map((b, k) => {
              /* Das Band: oben die obere Reihe hin, unten die untere zurück; eine Lücke in einer der beiden trennt die Fläche. */
              const parts: string[] = [];
              let run: number[] = [];
              const flush = () => {
                if (run.length > 1) parts.push(`M${run.map((i) => `${cx(i)},${y(v.rows[i]!.values[b.upper]!)}`).join(' L')} L${[...run].reverse().map((i) => `${cx(i)},${y(v.rows[i]!.values[b.lower]!)}`).join(' L')} Z`);
                run = [];
              };
              v.rows.forEach((r, i) => { if (r.values[b.upper] == null || r.values[b.lower] == null) flush(); else run.push(i); });
              flush();
              return <path key={`band${k}`} className={`vz-band vz-fill-${slot(b.series)}`} d={parts.join(' ')} />;
            })}
            {v.type === 'bar' && v.rows.map((r, i) => r.values.map((x, j) => (x === null ? null : (
              <path key={`${i}:${j}`} className={`vz-fill-${(j % 8) + 1}${i === pointerAt ? ' is-at' : ''}`}
                d={barPath(cx(i) - group / 2 + j * (barW + GAP), barW, zero, y(x), true)} />
            ))))}
            {v.type === 'stacked' && v.rows.map((r, i) => {
              let base = 0;
              const top = r.values.reduce<number>((k, x, j) => (x !== null && x > 0 ? j : k), -1);
              return r.values.map((x, j) => {
                if (x === null || x <= 0) return null;
                const y0 = y(base) - (base > 0 ? GAP / 2 : 0);
                base += x;
                const y1 = y(base) + (j === top ? 0 : GAP / 2);
                return <path key={`${i}:${j}`} className={`vz-fill-${(j % 8) + 1}${i === pointerAt ? ' is-at' : ''}`} d={barPath(cx(i) - Math.min(band * 0.6, 36) / 2, Math.min(band * 0.6, 36), y0, y1, j === top)} />;
              });
            })}
            {v.type === 'line' && v.series.map((s, j) => {
              if (hidden.has(j)) return null;
              /* Eine Lücke (leer) unterbricht die Linie. */
              let d = '';
              let pen = false;
              v.rows.forEach((r, i) => { const x = r.values[j]; if (x === null || x === undefined) { pen = false; return; } d += `${pen ? 'L' : 'M'}${cx(i)},${y(x)} `; pen = true; });
              return <path key={s + j} className={`vz-line vz-stroke-${slot(j)}`} d={d} />;
            })}
            {/* 2026-12-14 — Unsicherheit: ein senkrechter Strich mit Kappen; auf Säulen neutral, an Linien und Punkten in der Farbe der Reihe. */}
            {drawErrors && v.rows.map((r, i) => r.values.map((x, j) => {
              const e = errOf(r, j);
              if (x === null || e === null || e <= 0 || hidden.has(j)) return null;
              const px = v.type === 'bar' ? cx(i) - group / 2 + j * (barW + GAP) + barW / 2 : cx(i);
              const w = v.type === 'bar' ? Math.max(3, Math.min(8, barW * 0.6)) : 6;
              const top = y(x + e);
              const bottom = y(x - e);
              return <path key={`err${i}:${j}`} className={v.type === 'bar' ? 'vz-err is-neutral' : `vz-err vz-stroke-${slot(j)}`} data-visual-error=""
                d={`M${px - w / 2},${top} H${px + w / 2} M${px},${top} V${bottom} M${px - w / 2},${bottom} H${px + w / 2}`} />;
            }))}
            {markers && v.series.map((s, j) => (hidden.has(j) ? null : v.rows.map((r, i) => {
              const x = r.values[j];
              if (x === null || x === undefined) return null;
              return <circle key={`${s}:${i}`} className={`vz-dot vz-fill-${slot(j)}${i === pointerAt ? ' is-at' : ''}${v.type === 'line' ? ' is-small' : ''}`} cx={cx(i)} cy={y(x)} r={v.type === 'line' && i !== pointerAt ? 2.5 : 4} />;
            })))}
            </g>
            {/* 2026-12-14 — Bezugslinien: dünn, gestrichelt, neutral, mit ihrer Beschriftung (vorgelesen in `spoken`). */}
            {v.refs.map((r, k) => {
              if (r.axis === 'y') {
                if (r.at < lo - 1e-9 || r.at > hi + 1e-9) return null;
                return (
                  <g key={`ref${k}`} aria-hidden data-visual-ref="y">
                    <line className="vz-ref" x1={padL} x2={padL + plotW} y1={y(r.at)} y2={y(r.at)} />
                    {r.label !== '' && <text className="vz-ref-label" x={padL + plotW - 2} y={y(r.at) - 4} textAnchor="end">{plain(r.label)}</text>}
                  </g>
                );
              }
              if (r.at < xLo - 1e-9 || r.at > xHi + 1e-9) return null;
              const right = X(r.at) > padL + plotW * 0.7;
              return (
                <g key={`ref${k}`} aria-hidden data-visual-ref="x">
                  <line className="vz-ref" x1={X(r.at)} x2={X(r.at)} y1={PAD_T} y2={PLOT_H} />
                  {r.label !== '' && <text className="vz-ref-label" x={X(r.at) + (right ? -4 : 4)} y={PAD_T + 10} textAnchor={right ? 'end' : 'start'}>{plain(r.label)}</text>}
                </g>
              );
            })}
            {ends && v.series.map((s, j) => {
              if (hidden.has(j)) return null;
              const last = [...v.rows.keys()].reverse().find((i) => v.rows[i]!.values[j] !== null);
              return last === undefined ? null : <text key={s + j} className="vz-end" x={cx(last) + 8} y={y(v.rows[last]!.values[j]!) + 4}>{plain(s)}</text>;
            })}
            {xTicks !== null
              ? xTicks.map((tv, k) => <text key={`x${tv}`} className="vz-tick" x={X(tv)} y={PLOT_H + 16} textAnchor={k === 0 && X(tv) - padL < 12 ? 'start' : k === xTicks.length - 1 && padL + plotW - X(tv) < 12 ? 'end' : 'middle'}>{fmt(tv)}</text>)
              : v.rows.map((r, i) => ((i % nth === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= nth)
                ? <text key={i} className="vz-tick" x={cx(i)} y={PLOT_H + 16} textAnchor={numericX && i === 0 ? 'start' : numericX && i === n - 1 ? 'end' : 'middle'}>{plain(r.label)}</text> : null))}
            {numericX && v.x !== '' && <text className="vz-axis-name" x={width - padR} y={PLOT_H + AXIS_H + 10} textAnchor="end">{plain(v.x)}</text>}
            {crossOn && (
              <g aria-hidden data-visual-crosshair="">
                <line className="vz-cross" x1={crossPx} x2={crossPx} y1={PAD_T} y2={PLOT_H} />
                <line className="vz-cross" x1={padL} x2={padL + plotW} y1={crossPy} y2={crossPy} />
              </g>
            )}
          </svg>
        )}
        {pointerAt !== null && v.rows[pointerAt] !== undefined && (
          <Tip x={cx(pointerAt)} y={tipY} width={width} title={label(v.rows[pointerAt]!.label)}
            lines={v.series.map((s, j) => ({ j, s })).filter(({ j }) => !hidden.has(j)).map(({ s, j }) => {
              const r = v.rows[pointerAt]!;
              const e = r.errors[j];
              /* Ein Band nennt beim Wert seine Grenzen: „5 (4–6)". */
              const b = v.bands.find((x) => x.series === j);
              const range = b === undefined || r.values[b.lower] == null || r.values[b.upper] == null ? '' : ` (${fmt(r.values[b.lower]!)}–${fmt(r.values[b.upper]!)})`;
              return { key: String(j), slot: shownSeries.length > 1 ? slot(j) : null, value: `${r.values[j] === null || e == null ? valueText(r.values[j] ?? null) : `${fmt(r.values[j]!)} ± ${valueText(e)}`}${range}`, name: label(s) };
            })} />
        )}
        {crossOn && (
          <Tip x={crossPx} y={crossPy} width={width} title={crossRow !== undefined ? label(crossRow.label) : <>{plain(v.x)} = {fixed(cxVal!.value, cxVal!.digits)}</>}
            lines={[{ key: 'y', slot: null, value: `${fixed(cyVal!.value, cyVal!.digits)}${v.unit === '' ? '' : ` ${v.unit}`}`, name: v.y === '' ? '' : label(v.y) }]} />
        )}
      </div>
    </Figure>
  );
}

/** Waagrecht: lange Namen links (mit ihren Wzory), die Balken daneben, der Wert an der Spitze. */
function HBars({ v, label, valueText }: { v: ChartVisual; label: LabelOf; valueText: (x: number | null) => string }) {
  const max = Math.max(0, ...v.rows.flatMap((r) => r.values.map((x) => x ?? 0)));
  const min = Math.min(0, ...v.rows.flatMap((r) => r.values.map((x) => x ?? 0)));
  const span = max - min || 1;
  const z = (-min / span) * 100;
  return (
    <ul className="vz-hbars" aria-label={plain(v.title)}>
      {v.rows.map((r, i) => (
        <li key={i} className="vz-hbar" data-visual-row={i}>
          <span className="vz-hbar-label">{label(r.label)}</span>
          <span className="vz-hbar-tracks">
            {r.values.map((x, j) => (
              <span key={j} className="vz-hbar-one" title={v.pointer === 'on' ? `${plain(v.series[j] ?? '')}: ${valueText(x)}` : undefined}>
                <svg className="vz-hbar-track" width="100%" height={10} aria-hidden>
                  {x !== null && x !== 0 && <rect className={`vz-fill-${(j % 8) + 1}`} x={`${x >= 0 ? z : z + (x / span) * 100}%`} y={1} width={`${Math.max(0.6, (Math.abs(x) / span) * 100)}%`} height={8} rx={4} />}
                </svg>
                {v.data && <span className="vz-hbar-value">{valueText(x)}</span>}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Anteile: je Zeile ein Balken, der 100 % ist; die Teile mit 2 px Luft. Statt eines Kreises — Längen liest man genauer. */
function ShareBars({ v, label, fmt }: { v: ChartVisual; label: LabelOf; fmt: (n: number) => string }) {
  const [ref, width] = useWidth();
  return (
    <div ref={ref} className="vz-shares-host">
    <ul className="vz-shares">
      {v.rows.map((r, i) => {
        const parts = r.values.map((x) => Math.max(0, x ?? 0));
        const sum = parts.reduce((a, b) => a + b, 0);
        const shown = parts.filter((p) => p > 0).length;
        const usable = Math.max(0, width - GAP * Math.max(0, shown - 1));
        let x = 0;
        return (
          <li key={i} className="vz-share" data-visual-row={i}>
            {(v.rows.length > 1 || r.label !== '') && <span className="vz-share-label">{label(r.label)}</span>}
            {width > 0 && sum > 0 && (
              <svg width={width} height={18} role="img" aria-label={v.data ? `${plain(r.label)}: ${v.series.map((s, j) => `${plain(s)} ${fmt((100 * parts[j]!) / sum)} %`).join(', ')}` : `${plain(r.label)}: ${v.series.map(plain).join(', ')}`}>
                {parts.map((p, j) => {
                  if (p <= 0) return null;
                  const w = (usable * p) / sum;
                  const rect = <rect key={j} className={`vz-fill-${(j % 8) + 1}`} x={x} y={0} width={Math.max(1, w)} height={18} rx={j === 0 || x + w >= usable - 0.5 ? 4 : 0}>{v.pointer === 'on' && <title>{`${plain(v.series[j] ?? '')}: ${fmt((100 * p) / sum)} %`}</title>}</rect>;
                  x += w + GAP;
                  return rect;
                })}
              </svg>
            )}
          </li>
        );
      })}
    </ul>
    </div>
  );
}

/**
 * 2026-12-10 (Eigentümer: „der Abstand der Maus zur Linie stimmt nicht“) — DIE STELLE DES ZEIGERS IN DEN EINHEITEN DER GRAFIK.
 * Eine Grafik in einem eingepassten Teil (`zoom: var(--run-zoom)` im Lauf auf der Weltkarte, `transform: scale` einer Folie)
 * steht auf dem Bildschirm grösser oder kleiner, als sie rechnet: der Abstand in Bildschirmpunkten wird durch dieses Verhältnis
 * (gezeigte Breite / eigene Breite) geteilt — sonst lief die Linie dem Zeiger davon, umso weiter, je weiter rechts.
 */
function svgX(e: PointerEvent<SVGSVGElement>): number {
  const svg = e.currentTarget;
  const box = svg.getBoundingClientRect();
  const own = svg.width.baseVal.value;
  const scale = own > 0 && box.width > 0 ? box.width / own : 1;
  return (e.clientX - box.left) / scale;
}
/** Dasselbe senkrecht (das Fadenkreuz eines Diagramms). */
function svgY(e: PointerEvent<SVGSVGElement>): number {
  const svg = e.currentTarget;
  const box = svg.getBoundingClientRect();
  const own = svg.height.baseVal.value;
  const scale = own > 0 && box.height > 0 ? box.height / own : 1;
  return (e.clientY - box.top) / scale;
}

/* -- Funktionen ---------------------------------------------------------------------------------------------- */

function Plot({ v, label }: { v: PlotVisual; label: LabelOf }) {
  const t = useT();
  const fmt = useNumber();
  const [ref, width] = useWidth();
  const [hoverX, setHoverX] = useState<number | null>(null);
  /*
   * 2026-12-10 — in einer Frage (`visualPlace.ts`): ohne Tabelle „Dane", ohne Zeiger, die Funktionen nur mit ihrem Namen („y",
   * „f(x)"), nie mit der Formel — sie verrieten die Antwort. `data: on` / `pointer: on` schalten sie dort ein, `… off` auf Folien aus.
   */
  const inQuestion = useContext(VisualInQuestion);
  const showData = v.data ?? !inQuestion;
  const showPointer = v.pointer ?? !inQuestion;
  const fnName = (i: number): string => {
    const f = v.functions[i]!;
    if (!inQuestion) return f.label;
    return v.functions.filter((g) => g.name === f.name).length > 1 ? `${f.name} (${i + 1})` : f.name;
  };
  const [x0, x1] = v.xRange;
  /* Die Werte je Funktion (NaN: nicht definiert — dort bricht die Linie); Rahmen, Striche, Bereich: `plotLayout.ts` (dieselbe Rechnung prüft der Import). */
  const { compiled, samples } = useMemo(() => plotSamples(v), [v]);
  const errors = compiled.map((c, i) => (isExprError(c) ? t('visuals.warn.badExpr', { f: fnName(i), error: c.error }) : null)).filter((e): e is string => e !== null);
  const frame = plotFrame(v, width, samples, fmt);
  const { H, padL, plotW, lo, hi, X, Y, yTicks } = frame;
  const tableXs = frame.xTicks;
  const paths = samples.map((s) => {
    if (s === null) return '';
    let d = '';
    let pen = false;
    let prev: number | null = null;
    for (const [x, yv] of s) {
      /* Ein Sprung über den halben Bildbereich zwischen zwei Nachbarn ist eine Polstelle: dort nicht verbinden. */
      if (!Number.isFinite(yv) || (prev !== null && Math.abs(yv - prev) > (hi - lo) * 0.5)) { pen = false; prev = Number.isFinite(yv) ? yv : null; if (!Number.isFinite(yv)) continue; }
      const py = Math.max(-H, Math.min(2 * H, Y(yv)));
      d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${py.toFixed(1)} `;
      pen = true;
      prev = yv;
    }
    return d;
  });
  const clip = `vz-clip-${useMemo(() => Math.random().toString(36).slice(2, 8), [])}`;
  const valueAt = (i: number, x: number): number | null => {
    const c = compiled[i];
    if (c === undefined || isExprError(c)) return null;
    const yv = toNum(c.run({ x }));
    return Number.isFinite(yv) ? yv : null;
  };
  const stepX = (x1 - x0) / 40;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { setHoverX(null); return; }
    const d = e.key === 'ArrowRight' ? stepX : e.key === 'ArrowLeft' ? -stepX : 0;
    if (d === 0) return;
    e.preventDefault();
    setHoverX((h) => Math.max(x0, Math.min(x1, (h ?? (x0 + x1) / 2) + d)));
  };
  const name = v.title === '' ? (inQuestion ? t('visuals.plain.plot') : v.functions.map((f) => f.label).join(', ')) : plain(v.title);
  return (
    <Figure kind="plot" title={v.title} source={v.source} label={label} table={v.functions.length === 0 || !showData ? undefined : (
      <table className="lib-table vz-table">
        <thead><tr><th>{label(v.x)}</th>{v.functions.map((f, i) => <th key={i}><span className="vz-fn">{f.label}</span></th>)}</tr></thead>
        <tbody>{tableXs.map((x) => <tr key={x}><th scope="row">{fmt(x)}</th>{v.functions.map((_f, i) => { const yv = valueAt(i, x); return <td key={i} className="vz-num">{yv === null ? '–' : fmt(yv)}</td>; })}</tr>)}</tbody>
      </table>
    )}>
      {v.functions.length > 1 && (
        <ul className="vz-legend" data-visual-legend={v.functions.length}>
          {v.functions.map((_f, i) => <li key={i}><Swatch slot={(i % 8) + 1} line /><span><span className="vz-fn">{fnName(i)}</span></span></li>)}
        </ul>
      )}
      {v.y !== '' && <p className="vz-yname">{label(v.y)}</p>}
      <div className="vz-plot" ref={ref}>
        {width > 0 && (
          <svg width={width} height={H + AXIS_H} role="img" aria-label={name} tabIndex={showPointer ? 0 : undefined} className="vz-svg" data-visual-pointer={showPointer ? 'on' : 'off'}
            {...(showPointer ? {
              onPointerMove: (e: PointerEvent<SVGSVGElement>) => { const px = svgX(e); setHoverX(Math.max(x0, Math.min(x1, x0 + ((px - padL) / Math.max(1, plotW)) * (x1 - x0)))); },
              onPointerLeave: () => setHoverX(null), onBlur: () => setHoverX(null), onKeyDown: onKey
            } : {})}>
            <defs><clipPath id={clip}><rect x={padL} y={PAD_T} width={plotW} height={H - PAD_T} /></clipPath></defs>
            {/* 2026-12-10 — `grid: off`: keine Gitterlinien; die Achsen am linken und unteren Rand mit kurzen Strichen (die Null bleibt Achse). */}
            {!v.grid && <line className="vz-axis" x1={padL} x2={width - PAD_R} y1={H} y2={H} aria-hidden />}
            {!v.grid && <line className="vz-axis" x1={padL} x2={padL} y1={PAD_T} y2={H} aria-hidden />}
            {yTicks.map((tv) => (
              <g key={`y${tv}`} aria-hidden>
                <line className={tv === 0 || !v.grid ? 'vz-axis' : 'vz-grid'} x1={v.grid || (tv === 0 && lo < 0) ? padL : padL - 4} x2={v.grid || (tv === 0 && lo < 0) ? width - PAD_R : padL} y1={Y(tv)} y2={Y(tv)} />
                <text className="vz-tick" x={padL - 6} y={Y(tv) + 4} textAnchor="end">{fmt(tv)}</text>
              </g>
            ))}
            {tableXs.map((tv) => (
              <g key={`x${tv}`} aria-hidden>
                <line className={tv === 0 || !v.grid ? 'vz-axis' : 'vz-grid'} x1={X(tv)} x2={X(tv)} y1={v.grid || (tv === 0 && x0 < 0) ? PAD_T : H} y2={v.grid || (tv === 0 && x0 < 0) ? H : H + 4} />
                <text className="vz-tick" x={X(tv)} y={H + 16} textAnchor="middle">{fmt(tv)}</text>
              </g>
            ))}
            <text className="vz-axis-name" x={width - PAD_R} y={H + AXIS_H - 1} textAnchor="end">{plain(v.x)}</text>
            <g clipPath={`url(#${clip})`}>
              {paths.map((d, i) => (d === '' ? null : <path key={i} className={`vz-line vz-stroke-${(i % 8) + 1}`} d={d} />))}
              {hoverX !== null && <line className="vz-cross" x1={X(hoverX)} x2={X(hoverX)} y1={PAD_T} y2={H} />}
              {hoverX !== null && v.functions.map((_f, i) => { const yv = valueAt(i, hoverX); return yv === null ? null : <circle key={i} className={`vz-dot vz-fill-${(i % 8) + 1}`} cx={X(hoverX)} cy={Y(yv)} r={4} />; })}
              {v.points.map((p, i) => <circle key={`p${i}`} className="vz-dot vz-point" cx={X(p.x)} cy={Y(p.y)} r={4.5} />)}
            </g>
            {v.points.map((p, i) => { if (p.label === '') return null; const at = pointLabel(frame, p, plain(p.label)); return <text key={`pl${i}`} className="vz-point-label" x={at.x} y={at.y} textAnchor={at.anchor}>{plain(p.label)}</text>; })}
          </svg>
        )}
        {showPointer && hoverX !== null && v.functions.length > 0 && (
          <Tip x={X(hoverX)} y={PAD_T + 8} width={width} title={<>{plain(v.x)} = {fmt(hoverX)}</>}
            lines={v.functions.map((_f, i) => ({ key: String(i), slot: v.functions.length > 1 ? (i % 8) + 1 : null, value: (() => { const yv = valueAt(i, hoverX); return yv === null ? '–' : fmt(yv); })(), name: <span className="vz-fn">{fnName(i)}</span> }))} />
        )}
      </div>
      {errors.length > 0 && <Warnings list={errors} />}
    </Figure>
  );
}

/* -- Schema und Baum ----------------------------------------------------------------------------------------- */

/**
 * SCHICHTEN: jeder Knoten eine Schicht tiefer als seine tiefste Quelle (Kreise werden an der Rückkante gebrochen), in der
 * Schicht nach dem Mittel seiner Nachbarn sortiert (vier Durchgänge hin und her) — so kreuzen sich wenige Kanten.
 */
export function layers(v: Pick<DiagramVisual, 'nodes' | 'edges'>): string[][] {
  const ids = v.nodes.map((n) => n.id);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  const inn = new Map<string, string[]>(ids.map((id) => [id, []]));
  /* Rückkanten (Kreise) finden: Tiefensuche in der Reihenfolge der Knoten. */
  const state = new Map<string, 0 | 1 | 2>();
  const back = new Set<number>();
  const adj = new Map<string, { to: string; k: number }[]>(ids.map((id) => [id, []]));
  v.edges.forEach((e, k) => { if (e.from !== e.to) adj.get(e.from)?.push({ to: e.to, k }); });
  const visit = (id: string) => {
    state.set(id, 1);
    for (const { to, k } of adj.get(id) ?? []) {
      const s = state.get(to) ?? 0;
      if (s === 1) back.add(k); else if (s === 0) visit(to);
    }
    state.set(id, 2);
  };
  for (const id of ids) if ((state.get(id) ?? 0) === 0) visit(id);
  v.edges.forEach((e, k) => {
    if (e.from === e.to || back.has(k)) return;
    out.get(e.from)?.push(e.to);
    inn.get(e.to)?.push(e.from);
  });
  const rank = new Map<string, number>();
  const rankOf = (id: string, guard = 0): number => {
    const had = rank.get(id);
    if (had !== undefined) return had;
    const r = guard > ids.length ? 0 : Math.max(-1, ...(inn.get(id) ?? []).map((p) => rankOf(p, guard + 1))) + 1;
    rank.set(id, r);
    return r;
  };
  for (const id of ids) rankOf(id);
  const rows: string[][] = [];
  for (const id of ids) { const r = rank.get(id) ?? 0; (rows[r] ??= []).push(id); }
  const pos = new Map<string, number>();
  const place = () => rows.forEach((row) => row.forEach((id, i) => pos.set(id, i)));
  place();
  const mean = (list: readonly string[], own: number) => (list.length === 0 ? own : list.reduce((a, id) => a + (pos.get(id) ?? 0), 0) / list.length);
  for (let pass = 0; pass < 4; pass += 1) {
    const down = pass % 2 === 0;
    const order = down ? rows.keys() : [...rows.keys()].reverse();
    for (const r of order) {
      const row = rows[r];
      if (row === undefined) continue;
      row.sort((a, b) => mean(down ? inn.get(a) ?? [] : out.get(a) ?? [], pos.get(a) ?? 0) - mean(down ? inn.get(b) ?? [] : out.get(b) ?? [], pos.get(b) ?? 0));
      row.forEach((id, i) => pos.set(id, i));
    }
  }
  return rows.filter((row) => row !== undefined);
}

interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function Diagram({ v, label }: { v: DiagramVisual; label: LabelOf }) {
  const rows = useMemo(() => layers(v), [v]);
  const byId = useMemo(() => new Map(v.nodes.map((n) => [n.id, n] as const)), [v]);
  const host = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Map<string, Box> | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  /* Erst die Kästen (mit Zapis, auch Wzory) im Fluss, dann gemessen — die Kanten folgen den gemessenen Kästen. */
  useLayoutEffect(() => {
    const el = host.current;
    if (el === null) return undefined;
    const measure = () => {
      const base = el.getBoundingClientRect();
      const next = new Map<string, Box>();
      el.querySelectorAll<HTMLElement>('[data-visual-node]').forEach((n) => {
        const r = n.getBoundingClientRect();
        next.set(n.dataset.visualNode ?? '', { x: r.left - base.left + el.scrollLeft, y: r.top - base.top, w: r.width, h: r.height });
      });
      setBoxes(next);
      setSize({ w: el.scrollWidth, h: el.scrollHeight });
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    /* Wzory werden später gesetzt (KaTeX lädt nach): dann ändert sich die Grösse eines Kastens. */
    el.querySelectorAll('[data-visual-node]').forEach((n) => watch?.observe(n));
    return () => watch?.disconnect();
  }, [rows]);
  const right = v.direction === 'right';
  const edgePath = (a: Box, b: Box): string => {
    if (right) {
      const sx = a.x + a.w, sy = a.y + a.h / 2, tx = b.x, ty = b.y + b.h / 2;
      if (tx <= sx) return `M${a.x + a.w / 2},${a.y + a.h} C${a.x + a.w / 2},${a.y + a.h + 30} ${b.x + b.w / 2},${b.y + b.h + 30} ${b.x + b.w / 2},${b.y + b.h}`;
      const m = (sx + tx) / 2;
      return `M${sx},${sy} C${m},${sy} ${m},${ty} ${tx},${ty}`;
    }
    const sx = a.x + a.w / 2, sy = a.y + a.h, tx = b.x + b.w / 2, ty = b.y;
    if (ty <= sy) return `M${a.x + a.w},${a.y + a.h / 2} C${a.x + a.w + 40},${a.y + a.h / 2} ${b.x + b.w + 40},${b.y + b.h / 2} ${b.x + b.w},${b.y + b.h / 2}`;
    const m = (sy + ty) / 2;
    return `M${sx},${sy} C${sx},${m} ${tx},${m} ${tx},${ty}`;
  };
  const mid = (a: Box, b: Box) => (right ? { x: (a.x + a.w + b.x) / 2, y: (a.y + a.h / 2 + b.y + b.h / 2) / 2 } : { x: (a.x + a.w / 2 + b.x + b.w / 2) / 2, y: (a.y + a.h + b.y) / 2 });
  const marker = `vz-arrow-${useMemo(() => Math.random().toString(36).slice(2, 8), [])}`;
  return (
    <Figure kind={v.tree ? 'tree' : 'diagram'} title={v.title} source={v.source} label={label}>
      <div className={`vz-diagram${right ? ' is-right' : ''}`} ref={host} role="img" aria-label={[plain(v.title), ...v.edges.map((e) => `${plain(byId.get(e.from)?.label ?? '')} → ${plain(byId.get(e.to)?.label ?? '')}`)].filter((x) => x !== '').join('; ')}>
        {boxes !== null && (
          <svg className="vz-edges" width={size.w} height={size.h} aria-hidden>
            <defs>
              <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path className="vz-arrow" d="M0,0 L10,5 L0,10 z" />
              </marker>
            </defs>
            {v.edges.map((e, k) => {
              const a = boxes.get(e.from), b = boxes.get(e.to);
              if (a === undefined || b === undefined || e.from === e.to) return null;
              const arrow = e.style === 'arrow' || e.style === 'dashed' || e.style === 'both';
              return <path key={k} className={`vz-edge${e.style === 'dashed' ? ' is-dashed' : ''}`} d={edgePath(a, b)}
                markerEnd={arrow ? `url(#${marker})` : undefined} markerStart={e.style === 'both' ? `url(#${marker})` : undefined} />;
            })}
            {v.edges.map((e, k) => {
              const a = boxes.get(e.from), b = boxes.get(e.to);
              if (a === undefined || b === undefined || e.label === '') return null;
              const p = mid(a, b);
              return <text key={`l${k}`} className="vz-edge-label" x={p.x} y={p.y + 4} textAnchor="middle">{plain(e.label)}</text>;
            })}
          </svg>
        )}
        {rows.map((row, r) => (
          <div key={r} className="vz-layer" data-visual-layer={r}>
            {row.map((id) => <div key={id} className="vz-node" data-visual-node={id}>{label(byId.get(id)?.label ?? id)}</div>)}
          </div>
        ))}
      </div>
    </Figure>
  );
}

/* -- Zeitleiste --------------------------------------------------------------------------------------------- */

function Timeline({ v, label }: { v: TimelineVisual; label: LabelOf }) {
  return (
    <Figure kind="timeline" title={v.title} source={v.source} label={label}>
      <ol className="vz-timeline">
        {v.items.map((item, i) => (
          <li key={i} className="vz-moment" data-visual-moment={i}>
            <span className="vz-when">{label(item.when)}</span>
            <span className="vz-what">{label(item.what)}</span>
          </li>
        ))}
      </ol>
    </Figure>
  );
}

/* -- Tafel -------------------------------------------------------------------------------------------------- */

/** Ein eigenes Bündel: nur ein Text mit einer Tafel lädt ihre Zeichnung. */
const SchemeStage = lazy(() => import('../../pages/motion/scene/scheme/SchemeStage'));
const SchemeOutline = lazy(() => import('../../pages/motion/scene/scheme/SchemeOutline').then((m) => ({ default: m.SchemeOutline })));

function Board({ v }: { v: BoardVisual }) {
  const t = useT();
  return (
    <figure className="vz vz-is-board" data-visual="board">
      <Suspense fallback={<div className="vz-board-wait" aria-busy="true" />}>
        <SchemeStage scheme={v.scheme} height="content" />
        <details className="vz-data">
          <summary>{t('scheme.ui.asText')}</summary>
          <SchemeOutline scheme={v.scheme} />
        </details>
      </Suspense>
    </figure>
  );
}

/* -- Ganz ---------------------------------------------------------------------------------------------------- */

function Warnings({ list }: { list: readonly string[] }) {
  const t = useT();
  return (
    <details className="vz-warn" data-visual-warn={list.length}>
      <summary>{t('visuals.warnings', { count: list.length })}</summary>
      <ul>{list.map((w, i) => <li key={i}>{w}</li>)}</ul>
    </details>
  );
}

/** Eine Grafik aus einem Zaun — gezeichnet, was stimmt; was nicht, darunter als Warnung; nichts zu zeichnen: der Text des Zauns. */
export default function Visual({ lang, info, body, label }: { lang: string; info: string; body: string; label: LabelOf }) {
  const t = useT();
  const read = useMemo(() => readVisual(lang, info, body), [lang, info, body, t.lang]);
  const v = read.visual;
  return (
    <div className="vz-host" data-visual-kind={v?.kind ?? 'none'}>
      {v === null ? (
        <div className="vz-broken">
          <p className="vz-broken-head">{t('visuals.cannotDraw')}</p>
          <pre className="lib-code"><code>{body}</code></pre>
        </div>
      ) : v.kind === 'map' ? <MapView spec={v.spec} />
        : v.kind === 'board' ? <Board v={v} />
        : v.kind === 'chart' ? <Chart v={v} label={label} />
        : v.kind === 'plot' ? <Plot v={v} label={label} />
        : v.kind === 'timeline' ? <Timeline v={v} label={label} />
        : <Diagram v={v} label={label} />}
      {read.warnings.length > 0 && <Warnings list={read.warnings} />}
    </div>
  );
}

