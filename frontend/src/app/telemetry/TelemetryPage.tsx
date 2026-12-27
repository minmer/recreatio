/**
 * 2026-12-27 (0164) — `#/telemetria`: HOW THE MAP LOADS AND MOVES on people's devices, for everybody. The reports are anonymous
 * (`cogita/worldmap/wmTelemetry.ts` sends them, `Cogita/MapTelemetry.cs` keeps them for 60 days). Above: what goes wrong most often;
 * below: each report, its numbers on request; the whole lot as JSON to copy or save and pass on.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { fmtNumber, useT, type T } from '../core/i18n';
import { API } from '../core/session';
import { Loading } from '../ui/Loading';
import { Segment } from '../ui/Segment';
import { devicesOf, middleOf, problemsOf, type MapReport } from './reports';
import './telemetry.css';

const KNOWN = new Set(['none', 'slow-app', 'slow-world', 'slow-map', 'slow-progress', 'slow-draw', 'slow-frames', 'slow-drawing', 'slow-taps', 'blocked', 'stuck', 'code',
  'crash-load', 'crash-map', 'gl-nowebgl', 'gl-blocked', 'gl-lost', 'gl-compile', 'gl-draw', 'gl-blank', 'gl-blank-plain', 'gl-load', 'gl-detached',
  'left-start', 'left-world', 'left-map', 'left-progress', 'left-draw', 'phase-world', 'phase-map', 'phase-progress', 'phase-draw']);
const problemText = (t: T, p: string) => (KNOWN.has(p) ? t(`mapTelemetry.problem.${p}`) : p);
const secs = (t: T, ms: number | null) => (ms === null ? '–' : t('mapTelemetry.seconds', { n: fmtNumber(ms / 1000, { maximumFractionDigits: 1 }, t.lang) }));
const millis = (t: T, ms: number | null) => (ms === null ? '–' : t('mapTelemetry.millis', { n: fmtNumber(ms, { maximumFractionDigits: 0 }, t.lang) }));
const num = (r: MapReport, key: string): number | null => { const v = r.body[key]; return typeof v === 'number' ? v : null; };
const deviceText = (r: MapReport) => [r.body.os, r.body.browser, r.body.gpu].filter((x) => typeof x === 'string' && x !== '').join(' · ');

export function TelemetryPage() {
  const t = useT();
  const [days, setDays] = useState<'1' | '7' | '30' | '60'>('7');
  const [reports, setReports] = useState<readonly MapReport[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    const stop = new AbortController();
    setFailed(false);
    setReports(null);
    fetch(`${API}/telemetry/map?days=${days}`, { credentials: 'omit', signal: stop.signal })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((r: { readonly reports: readonly MapReport[] }) => { setReports(r.reports); })
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [days]);
  useEffect(load, [load]);

  const json = useMemo(() => (reports === null ? '' : JSON.stringify({ days: Number(days), reports }, null, 1)), [reports, days]);
  const copy = () => { void navigator.clipboard.writeText(json).then(() => setCopied(true), () => setCopied(false)); };
  const save = () => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `map-telemetry-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const problems = useMemo(() => problemsOf(reports ?? []), [reports]);
  const devices = useMemo(() => devicesOf(reports ?? []), [reports]);

  return (
    <div className="tm-page" data-telemetry-page={reports === null ? 'loading' : reports.length}>
      <h1 className="wk-h1">{t('mapTelemetry.title')}</h1>
      <p className="wk-lede">{t('mapTelemetry.lede')}</p>
      <div className="tm-row">
        <Segment now={days} busy={false} onPick={setDays} options={(['1', '7', '30', '60'] as const).map((d) => ({ value: d, label: t('mapTelemetry.days', { count: Number(d) }) }))} />
        <button type="button" className="wk-btn" disabled={json === ''} onClick={copy}>{t(copied ? 'mapTelemetry.copied' : 'mapTelemetry.copy')}</button>
        <button type="button" className="wk-btn" disabled={json === ''} onClick={save}>{t('mapTelemetry.save')}</button>
      </div>
      {failed ? <p role="alert">{t('mapTelemetry.failed')} <button type="button" className="wk-btn" onClick={load}>{t('mapTelemetry.again')}</button></p>
        : reports === null ? <Loading />
        : reports.length === 0 ? <p>{t('mapTelemetry.empty')}</p>
        : (
          <>
            <h2 className="wk-h2">{t('mapTelemetry.problems')}</h2>
            <div className="tm-scroll">
              <table className="tm-table" data-telemetry-problems="">
                <thead><tr><th>{t('mapTelemetry.col.problem')}</th><th>{t('mapTelemetry.col.reports')}</th><th>{t('mapTelemetry.col.visits')}</th></tr></thead>
                <tbody>{problems.map((p) => <tr key={p.problem}><td>{problemText(t, p.problem)}</td><td>{p.reports}</td><td>{p.visits}</td></tr>)}</tbody>
              </table>
            </div>
            <h2 className="wk-h2">{t('mapTelemetry.devices')}</h2>
            <div className="tm-scroll">
              <table className="tm-table">
                <thead><tr><th>{t('mapTelemetry.col.device')}</th><th>{t('mapTelemetry.col.loads')}</th><th>{t('mapTelemetry.col.total')}</th><th>{t('mapTelemetry.col.frame')}</th><th>{t('mapTelemetry.col.troubles')}</th></tr></thead>
                <tbody>{devices.map((d) => <tr key={d.device}><td>{d.device}</td><td>{d.loads}</td><td>{secs(t, d.totalMs)}</td><td>{millis(t, d.frameP95)}</td><td>{d.troubles}</td></tr>)}</tbody>
              </table>
            </div>
            <h2 className="wk-h2">{t('mapTelemetry.phases')}</h2>
            <div className="tm-scroll">
              <table className="tm-table">
                <thead><tr>{PARTS.map((k) => <th key={k}>{t(`mapTelemetry.part.${k}`)}</th>)}</tr></thead>
                <tbody><tr>{PARTS.map((k) => <td key={k}>{secs(t, middleOf(reports, k))}</td>)}</tr></tbody>
              </table>
            </div>
            <h2 className="wk-h2">{t('mapTelemetry.all')}</h2>
            <ul className="tm-list">
              {reports.slice(0, 200).map((r) => (
                <li key={r.id}>
                  <details>
                    <summary>
                      <strong>{problemText(t, r.problem)}</strong>
                      <span>{t(`mapTelemetry.kind.${r.kind}`)}{num(r, 'totalMs') === null ? '' : ` · ${secs(t, num(r, 'totalMs'))}`}</span>
                      <span>{deviceText(r)}</span>
                      <span>{new Date(r.at).toLocaleString(t.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </summary>
                    <pre className="tm-pre">{JSON.stringify(r.body, null, 1)}</pre>
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
    </div>
  );
}

const PARTS = ['beforeMs', 'totalMs', 'worldMs', 'mapMs', 'progressMs', 'drawMs', 'codeMs', 'apiMs', 'buildMs', 'compileMs', 'firstFrameMs'] as const;
