/**
 * 2026-12-25 — THE INPUT METER (documentation/CANTORIUM.md "Recording engine", order §1.4): peak, RMS and true peak of the input,
 * a hold line, and a clip mark that stays until it is clicked away. Between takes it reads the worklet's light meter
 * (`Capture.idle`, peak and RMS), during a take the writer's full meter (`Capture.levels`, with the true peak and the clip). Under
 * it the gain advice from the loudest peak of the last five seconds (`engine/meters.ts` `gainAdvice`, its words
 * `cantoriumEngine.gain.*`). Drawn on a canvas in animation frames; the colours come from the page's tokens. Browser view.
 */

import { useEffect, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { FLOOR_DB, gainAdvice, type GainAdvice } from '../../engine/meters';
import type { Recorder } from '../../engine/recorder';
import { valueWords } from '../errors';

/** The scale of the bar, dBFS. */
const LOW_DB = -60;
/** Hold of the peak line, s; the window of the advice, s. */
const HOLD_S = 1.5;
const ADVICE_S = 5;
/** A sample peak this high counts as a clip on the light meter. */
const CLIP_DB = -0.1;

interface Reading { peakDb: number; rmsDb: number; truePeakDb: number; clip: boolean; at: number }

const share = (db: number): number => Math.max(0, Math.min(1, (db - LOW_DB) / -LOW_DB));
const shown = (db: number): string => (db <= FLOOR_DB + 1 || !Number.isFinite(db) ? '−∞' : (Math.round(db * 10) / 10).toFixed(1).replace('-', '−'));

export function InputMeter({ rec, onAdvice }: { rec: Recorder | null; onAdvice?: (advice: GainAdvice) => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const numbers = useRef<HTMLSpanElement | null>(null);
  const last = useRef<Reading>({ peakDb: FLOOR_DB, rmsDb: FLOOR_DB, truePeakDb: FLOOR_DB, clip: false, at: 0 });
  const peaks = useRef<{ at: number; db: number; tp: number; clip: boolean }[]>([]);
  const [clip, setClip] = useState(false);
  const [advice, setAdvice] = useState<GainAdvice | null>(null);
  const clipRef = useRef(false);
  const adviceFn = useRef(onAdvice);
  adviceFn.current = onAdvice;

  useEffect(() => {
    if (rec === null) return undefined;
    const cap = rec.capture;
    cap.meter(true);
    const take = (peakDb: number, rmsDb: number, truePeakDb: number, clipped: boolean) => {
      const at = performance.now() / 1000;
      last.current = { peakDb, rmsDb, truePeakDb, clip: clipped, at };
      peaks.current.push({ at, db: peakDb, tp: truePeakDb, clip: clipped });
      if (clipped && !clipRef.current) { clipRef.current = true; setClip(true); }
    };
    const offIdle = cap.idle.on((l) => { if (!cap.recording) take(l.peakDb, l.rmsDb, FLOOR_DB, l.peakDb >= CLIP_DB); });
    const offTake = cap.levels.on((e) => take(e.reading.peakDb, e.reading.rmsDb, e.reading.truePeakDb, e.reading.clip || e.reading.peakDb >= CLIP_DB));
    const tick = setInterval(() => {
      const now = performance.now() / 1000;
      peaks.current = peaks.current.filter((p) => now - p.at <= ADVICE_S);
      if (peaks.current.length === 0) return;
      const top = peaks.current.reduce((m, p) => Math.max(m, p.db), FLOOR_DB);
      const tp = peaks.current.reduce((m, p) => Math.max(m, p.tp), FLOOR_DB);
      const a = gainAdvice(top, peaks.current.some((p) => p.clip), Math.max(top, tp));
      setAdvice((old) => (old?.key === a.key && old.changeDb === a.changeDb ? old : a));
      adviceFn.current?.(a);
    }, 500);
    return () => { offIdle(); offTake(); clearInterval(tick); try { cap.meter(false); } catch { /* closed */ } };
  }, [rec]);

  useEffect(() => {
    const el = canvas.current;
    if (el === null) return undefined;
    let frame = 0;
    let colours = { ground: '#ddd', rms: '#3a7', peak: '#256', hot: '#c90', clip: '#c33', line: '#888' };
    const read = () => {
      const cs = getComputedStyle(el);
      const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
      colours = { ground: v('--wk-sunk', colours.ground), rms: v('--ct-voice', v('--wk-ok', colours.rms)), peak: v('--wk-ink-2', colours.peak), hot: v('--wk-warn', colours.hot), clip: v('--wk-danger', colours.clip), line: v('--wk-line-strong', colours.line) };
      const r = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.max(1, Math.round(r.width * dpr));
      el.height = Math.max(1, Math.round(r.height * dpr));
    };
    read();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    watch?.observe(el);
    let hold = FLOOR_DB, holdAt = 0, lastText = 0;
    const draw = () => {
      const g = el.getContext('2d');
      if (g !== null) {
        const w = el.width, h = el.height;
        const now = performance.now() / 1000;
        const r = last.current;
        /* A reading older than half a second has fallen silent. */
        const stale = now - r.at > 0.5;
        const peak = stale ? FLOOR_DB : r.peakDb, rms = stale ? FLOOR_DB : r.rmsDb;
        if (peak >= hold || now - holdAt > HOLD_S) { hold = peak; holdAt = now; }
        g.clearRect(0, 0, w, h);
        g.fillStyle = colours.ground;
        g.fillRect(0, 0, w, h);
        g.fillStyle = colours.rms;
        g.fillRect(0, 0, share(rms) * w, h);
        g.fillStyle = peak > -6 ? colours.hot : colours.peak;
        g.globalAlpha = 0.45;
        g.fillRect(0, h * 0.25, share(peak) * w, h * 0.5);
        g.globalAlpha = 1;
        g.fillStyle = hold > -1 ? colours.clip : colours.peak;
        g.fillRect(Math.min(w - 2, share(hold) * w), 0, 2, h);
        /* Ticks at −48, −36, −24, −12, −6 dB and the clip zone above −1 dB. */
        g.fillStyle = colours.line;
        for (const d of [-48, -36, -24, -12, -6]) g.fillRect(Math.round(share(d) * w), h * 0.75, 1, h * 0.25);
        g.fillStyle = colours.clip;
        g.globalAlpha = 0.3;
        g.fillRect(share(-1) * w, 0, w - share(-1) * w, h);
        g.globalAlpha = 1;
        if (numbers.current !== null && now - lastText > 0.15) {
          lastText = now;
          /* The true peak is measured during takes only; outside them the numbers leave it out. */
          numbers.current.textContent = stale || r.truePeakDb <= FLOOR_DB
            ? t('cantoriumRecord.meter.numbersIdle', { peak: shown(peak), rms: shown(rms) })
            : t('cantoriumRecord.meter.numbers', { peak: shown(peak), rms: shown(rms), tp: shown(r.truePeakDb) });
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); watch?.disconnect(); };
  }, [t]);

  return (
    <div className="ct-levelmeter" data-ct="meter">
      <div className="ct-meter-row">
        <canvas ref={canvas} className="ct-meter-canvas" role="img" aria-label={t('cantoriumRecord.meter.label')} />
        <button
          type="button" className={`ct-clip${clip ? ' is-on' : ''}`} aria-pressed={clip} title={t('cantoriumRecord.meter.clipReset')}
          onClick={() => { clipRef.current = false; setClip(false); peaks.current = []; }}
        >
          {t('cantoriumRecord.meter.clip')}
        </button>
      </div>
      <span ref={numbers} className="ct-quiet ct-meter-numbers">{t('cantoriumRecord.meter.numbers', { peak: '−∞', rms: '−∞', tp: '−∞' })}</span>
      {rec !== null && advice !== null && advice.state !== 'good' && (
        <span className={`ct-advice is-${advice.state}`} data-ct="gain-advice">{valueWords(t, advice.key, advice.values)}</span>
      )}
    </div>
  );
}
