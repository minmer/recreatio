/**
 * 2026-12-25 — THE DEVIATION REPORT ON PAPER (order §7.3): per track a line of figures (notes, the mean deviation before and after
 * the corrections, how many notes are still more than 20 ct off), a small pitch chart — every note's deviation in cents over the
 * session's time, as sung (hollow rings) and after the corrections (filled dots), the ±20 ct band dashed — and the table of the
 * notes. The browser's print makes the PDF (`window.print()`; only the paper prints). A static figure: no hover; the legend and the
 * table carry what the marks show (shape as well as colour tells the two series apart).
 */

import { useMemo } from 'react';
import { fmtNumber, useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { reasonText } from '../../dsp/suggest/words';
import { targetWords } from '../rowNames';
import { noteName, reportSummary, REPORT_COLUMNS, type ReportRow } from './report';
import './exports.css';

const W = 640, H = 132, PAD_L = 60, PAD_R = 8, PAD_T = 8, PAD_B = 20;
/** Room between the axis and the first and last note (the rings never touch the tick words). */
const INSET = 10;
const RANGE = 100;

function PitchChart({ rows, label }: { rows: readonly ReportRow[]; label: string }) {
  const t = useT();
  const pts = rows.filter((r) => r.played && r.errorCents !== null);
  if (pts.length === 0) return null;
  const t0 = Math.min(...pts.map((r) => r.at)), t1 = Math.max(...pts.map((r) => r.at), t0 + 1);
  const x = (s: number) => PAD_L + INSET + ((s - t0) / (t1 - t0)) * (W - PAD_L - PAD_R - 2 * INSET);
  const y = (c: number) => PAD_T + ((RANGE - Math.max(-RANGE, Math.min(RANGE, c))) / (2 * RANGE)) * (H - PAD_T - PAD_B);
  const ticks = [-RANGE, -50, 0, 50, RANGE];
  return (
    <figure className="ct-rp-figure">
      <svg className="ct-rp-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ticks.map((c) => (
          <g key={c}>
            <line className={c === 0 ? 'ct-rp-zero' : 'ct-rp-grid'} x1={PAD_L} x2={W - PAD_R} y1={y(c)} y2={y(c)} />
            <text className="ct-rp-tick" x={PAD_L - 4} y={y(c) + 3} textAnchor="end">{t('cantoriumMix.report.cents', { value: c > 0 ? `+${c}` : String(c) })}</text>
          </g>
        ))}
        <line className="ct-rp-band" x1={PAD_L} x2={W - PAD_R} y1={y(20)} y2={y(20)} />
        <line className="ct-rp-band" x1={PAD_L} x2={W - PAD_R} y1={y(-20)} y2={y(-20)} />
        <text className="ct-rp-tick" x={PAD_L + INSET} y={H - 4} textAnchor="middle">{t('cantoriumMix.report.seconds', { value: fmtNumber(t0, { maximumFractionDigits: 0 }, t.lang) })}</text>
        <text className="ct-rp-tick" x={W - PAD_R - INSET} y={H - 4} textAnchor="middle">{t('cantoriumMix.report.seconds', { value: fmtNumber(t1, { maximumFractionDigits: 0 }, t.lang) })}</text>
        {pts.map((r) => <circle key={`b${r.takeId}${r.note}`} className="ct-rp-before" cx={x(r.at)} cy={y(r.errorCents!)} r={4} />)}
        {pts.map((r) => (r.correctedCents === null ? null : <circle key={`a${r.takeId}${r.note}`} className="ct-rp-after" cx={x(r.at)} cy={y(r.correctedCents)} r={3} />))}
      </svg>
      <figcaption className="ct-rp-legend">
        <span><span className="ct-rp-key is-before" aria-hidden="true" />{t('cantoriumMix.report.legendSung')}</span>
        <span><span className="ct-rp-key is-after" aria-hidden="true" />{t('cantoriumMix.report.legendCorrected')}</span>
        <span><span className="ct-rp-key is-band" aria-hidden="true" />{t('cantoriumMix.report.legendBand')}</span>
      </figcaption>
    </figure>
  );
}

export default function ReportPrint({ title, rows, onClose }: { title: string; rows: readonly ReportRow[]; onClose: () => void }) {
  const t = useT();
  const names = t('cantoriumMix.notes.names');
  /* Rounded to zero shows as 0, never as −0. */
  const num = (v: number | null, digits = 0): string => (v === null ? '' : fmtNumber(Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v, { maximumFractionDigits: digits, minimumFractionDigits: digits }, t.lang));
  const byTrack = useMemo(() => {
    const m = new Map<string, ReportRow[]>();
    for (const r of rows) { const l = m.get(r.trackId) ?? []; l.push(r); m.set(r.trackId, l); }
    return [...m.values()];
  }, [rows]);
  const summary = useMemo(() => new Map(reportSummary(rows).map((s) => [s.track, s])), [rows]);
  return (
    <Modal title={t('cantoriumMix.report.title')} onClose={onClose} wide>
      <p className="wk-actions ct-rp-tools">
        <button type="button" className="wk-btn" onClick={() => window.print()} data-ct-rp-print="">{t('cantoriumMix.report.print')}</button>
      </p>
      <article className="ct-rp-paper" data-ct-rp="">
        <h1 className="ct-rp-title">{t('cantoriumMix.report.paperTitle', { title })}</h1>
        {rows.length === 0 && <p>{t('cantoriumMix.report.empty')}</p>}
        {byTrack.map((list) => {
          const first = list[0]!;
          const s = summary.get(first.track);
          return (
            <section key={first.trackId} className="ct-rp-track">
              <h2 className="ct-rp-track-title">{first.track}</h2>
              {s !== undefined && (
                <p className="ct-rp-facts">{t('cantoriumMix.report.facts', { count: s.notes, before: num(s.meanBefore, 1), after: num(s.meanAfter, 1), open: s.open })}</p>
              )}
              <PitchChart rows={list} label={t('cantoriumMix.report.chart', { name: first.track })} />
              <div className="ct-rp-scroll">
                <table className="ct-rp-table">
                  <thead><tr>{REPORT_COLUMNS.filter((c) => c !== 'track').map((c) => <th key={c} scope="col">{t(`cantoriumMix.report.col.${c}`)}</th>)}</tr></thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={`${r.takeId}-${r.note}`} className={r.played ? '' : 'is-unplayed'}>
                        <td>{r.take}</td>
                        <td>{r.played ? t('cantoriumMix.report.yes') : t('cantoriumMix.report.no')}</td>
                        <td>{r.note}</td>
                        <td>{num(r.at, 1)}</td>
                        <td>{num(r.measure)}</td>
                        <td>{num(r.beat, 1)}</td>
                        <td className="is-text">{r.syllable ?? ''}</td>
                        <td>{r.targetCents === null ? '' : targetWords(t, noteName(r.targetCents, names), r.transpose === 0 ? null : noteName(r.targetCents - 100 * r.transpose, names), r.transpose)}</td>
                        <td>{r.sungCents === null ? '' : noteName(r.sungCents, names)}</td>
                        <td>{num(r.errorCents)}</td>
                        <td>{num(r.correctedCents)}</td>
                        <td>{num(r.onsetMs)}</td>
                        <td>{num(r.correctedOnsetMs)}</td>
                        <td className="is-text">{r.suggestions.map((x) => reasonText(x.reason, t.lang)).join('; ')}</td>
                        <td>{t(`cantoriumMix.report.decision.${r.decision}`)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </article>
    </Modal>
  );
}
