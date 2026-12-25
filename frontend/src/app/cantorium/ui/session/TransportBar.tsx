/**
 * 2026-12-25 — THE TRANSPORT BAR (documentation/CANTORIUM.md "Where it lives"): one bar above every mode of the session screen —
 * play / stop, the position (clock, bar and beat), a slider over the time line, the loop region (start and end set at the playhead,
 * on/off, cleared), the tempo at the playhead and the metronome. It drives `transport.ts` only; the sound comes from the driver the
 * mode registered. The position is written in animation frames straight into the element (no React render per frame). Space plays
 * and stops when no field has the focus.
 */

import { useEffect, useRef } from 'react';
import { useT } from '../../../core/i18n';
import type { Score } from '../../../music/score/score';
import { Icon } from '../../../ui/icons';
import { barBeatAt, bpmAt, clockLabel } from './sessionScore';
import { usePlayhead, useTransport, type SessionTransport } from './transport';

/** How far the slider reaches in free mode beyond the playhead, seconds. */
const FREE_REACH = 120;

const typing = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(el.tagName));

export function TransportBar({ tr, timeline, onMetronome, busy }: {
  tr: SessionTransport;
  /** The session's time line (its score, or the free meter's empty bars). */
  timeline: Score;
  onMetronome: (on: boolean) => void;
  /** A take is being recorded: playing and moving are the record mode's. */
  busy: boolean;
}) {
  const t = useT();
  const s = useTransport(tr);
  const clock = useRef<HTMLSpanElement | null>(null);
  const bar = useRef<HTMLSpanElement | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);
  const tempo = useRef<HTMLSpanElement | null>(null);
  const reach = Number.isFinite(s.end) ? s.end : Math.max(FREE_REACH, s.position + FREE_REACH);

  usePlayhead(tr, (now) => {
    if (clock.current !== null) clock.current.textContent = clockLabel(now);
    const bb = barBeatAt(timeline, now);
    if (bar.current !== null) bar.current.textContent = t('cantorium.transport.barBeat', { bar: bb.bar, beat: bb.beat });
    if (tempo.current !== null) tempo.current.textContent = t('cantorium.transport.bpm', { bpm: Math.round(bpmAt(timeline, now)) });
    if (slider.current !== null && document.activeElement !== slider.current) slider.current.value = String(Math.min(reach, now));
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || typing(e.target) || busy) return;
      e.preventDefault();
      tr.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tr, busy]);

  const loopFrom = () => {
    const at = tr.now();
    const to = s.loop !== null && s.loop.to > at + 0.05 ? s.loop.to : at + Math.max(2, 60 / bpmAt(timeline, at) * 4);
    tr.setLoop({ from: at, to });
  };
  const loopTo = () => {
    const at = tr.now();
    const from = s.loop !== null && s.loop.from < at - 0.05 ? s.loop.from : Math.max(0, at - 4);
    tr.setLoop({ from, to: at });
  };
  const loopWords = s.loop === null ? t('cantorium.transport.noLoop')
    : t('cantorium.transport.loop', { from: barBeatAt(timeline, s.loop.from).bar, to: barBeatAt(timeline, s.loop.to).bar, a: clockLabel(s.loop.from), b: clockLabel(s.loop.to) });

  return (
    <div className="ct-transport" role="toolbar" aria-label={t('cantorium.transport.title')} data-ct="transport">
      <button
        type="button" className={`wk-btn ct-play${s.playing ? ' is-on' : ''}`} disabled={busy}
        aria-pressed={s.playing} onClick={() => tr.toggle()} data-ct="play"
      >
        <Icon name={s.playing ? 'pause' : 'play'} /> {s.playing ? t('cantorium.transport.stop') : t('cantorium.transport.play')}
      </button>
      <button type="button" className="wk-icon-btn" disabled={busy} aria-label={t('cantorium.transport.toStart')} title={t('cantorium.transport.toStart')} onClick={() => tr.seek(s.loopOn && s.loop !== null ? s.loop.from : 0)}>
        <Icon name="prev" />
      </button>
      <span className="ct-clock" aria-live="off">
        <span ref={clock} className="ct-clock-time">{clockLabel(s.position)}</span>
        <span ref={bar} className="ct-quiet">{t('cantorium.transport.barBeat', barBeatAt(timeline, s.position))}</span>
      </span>
      <input
        ref={slider} className="ct-scrub" type="range" min={0} max={reach} step={0.01} defaultValue={s.position} disabled={busy}
        aria-label={t('cantorium.transport.position')} onChange={(e) => tr.seek(Number(e.target.value))}
      />
      <span className="ct-loop">
        <button type="button" className={`wk-btn wk-btn-quiet${s.loopOn ? ' is-on' : ''}`} aria-pressed={s.loopOn} disabled={s.loop === null || busy} onClick={() => tr.setLoopOn(!s.loopOn)} data-ct="loop">
          <Icon name="refresh" /> {loopWords}
        </button>
        <MenuLoop busy={busy} onFrom={loopFrom} onTo={loopTo} onClear={s.loop === null ? null : () => { tr.setLoop(null); tr.setLoopOn(false); }} />
      </span>
      <span ref={tempo} className="ct-quiet ct-tempo">{t('cantorium.transport.bpm', { bpm: Math.round(bpmAt(timeline, s.position)) })}</span>
      <button
        type="button" className={`wk-btn wk-btn-quiet${s.metronome ? ' is-on' : ''}`} aria-pressed={s.metronome}
        onClick={() => onMetronome(!s.metronome)} data-ct="metronome"
      >
        <Icon name="clock" /> {t('cantorium.transport.metronome')}
      </button>
    </div>
  );
}

function MenuLoop({ busy, onFrom, onTo, onClear }: { busy: boolean; onFrom: () => void; onTo: () => void; onClear: (() => void) | null }) {
  const t = useT();
  return (
    <span className="ct-headrow ct-loop-set">
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={onFrom} title={t('cantorium.transport.loopFromHint')}>{t('cantorium.transport.loopFrom')}</button>
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={onTo} title={t('cantorium.transport.loopToHint')}>{t('cantorium.transport.loopTo')}</button>
      {onClear !== null && (
        <button type="button" className="wk-icon-btn" disabled={busy} aria-label={t('cantorium.transport.loopClear')} title={t('cantorium.transport.loopClear')} onClick={onClear}>
          <Icon name="x" />
        </button>
      )}
    </span>
  );
}
