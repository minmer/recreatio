/**
 * 2026-12-20 (owner: „we need a loading panel on the module part and on the chat part, with the information such as we have built
 * for Cogita") — THE LOADING PANEL, one for the whole app: what loads right now, what is done (with its measured time), what still
 * waits, what failed (with „Try again" for that part). The phases come from the view (`core/loading.ts`); the world map's layer is the
 * same panel with its own words (`cogita/worldmap/WorldLoading.tsx`).
 *
 * <code>
 *   nothing      a load under `SHOW_AFTER_MS` (the usual case, once this device keeps copies)
 *   the bar      a real part where something is counted, otherwise an open bar for that phase only
 *   offline      no network: says that the copies kept on this device are used
 * </code>
 *
 * A view that waits for one thing only passes one phase: then the panel is a title, a line and a bar.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { fmtNumber, useT } from '../core/i18n';
import { currentPhase, layerVisible, notePhases, phaseMs, sessionOf, SHOW_AFTER_MS, type PhaseStatus } from '../core/loading';
import { useMotion } from './motion';
import './loadPanel.css';

/** One part of a load, in words. */
export interface LoadPhase {
  readonly id: string;
  readonly status: PhaseStatus;
  /** What it is: „Messages". */
  readonly title: string;
  /** What loads right now — or what was loaded, or what failed. */
  readonly line: string;
  /** Names the line for checks (a text key). */
  readonly lineKey?: string;
  readonly fraction: number | null;
  readonly retry?: () => void;
}

export interface LoadPanelProps {
  /** One session per screen: a hand-over between two components that load the same never flashes. */
  readonly id: string;
  readonly title: string;
  readonly phases: readonly LoadPhase[];
  readonly offline?: boolean;
  /** What can be done while waiting. */
  readonly actions?: ReactNode;
  /** `inline`: instead of the content; `over`: over content that builds up behind. */
  readonly mode?: 'inline' | 'over';
  /** Everything is here: the panel fades out (it lets everything through already). */
  readonly leaving?: boolean;
  readonly className?: string;
  /** 2026-12-26 — in the card instead of the phases (`cogita/early`: a question while one waits); then the panel shows at once. */
  readonly instead?: ReactNode;
  /** What is said when nothing is left to load. */
  readonly readyText?: string;
  /** The data attributes carry this word (`data-world-loading …`), for the checks of a part that has its own. */
  readonly mark?: string;
}

function Bar({ fraction, name }: { fraction: number | null; name: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => { if (ref.current !== null && fraction !== null) ref.current.style.setProperty('--f', String(fraction)); }, [fraction]);
  return <span ref={ref} className={`ui-load-bar${fraction === null ? ' is-open' : ''}`} aria-hidden="true" {...{ [name]: fraction === null ? '' : fraction.toFixed(3) }}><span /></span>;
}

export function LoadPanel({ id, title, phases, offline = false, actions, mode = 'inline', leaving = false, className, instead, readyText, mark }: LoadPanelProps) {
  const t = useT();
  const motion = useMotion();
  const session = useMemo(() => sessionOf(id), [id]);
  useEffect(() => {
    session.mounted += 1;
    return () => { session.mounted -= 1; session.lastSeen = Date.now(); };
  }, [session]);
  const [due, setVisible] = useState(() => layerVisible(session));
  const visible = due || instead !== undefined;
  useEffect(() => {
    if (visible) { session.shown = true; return undefined; }
    const tm = window.setTimeout(() => setVisible(true), Math.max(0, session.startedAt + SHOW_AFTER_MS - Date.now()));
    return () => window.clearTimeout(tm);
  }, [visible, session]);
  notePhases(session, phases);
  const current = currentPhase(phases);
  const fade = motion === 'full' && visible;
  const data = (name: string, value: string | number = '') => ({ [`data-${mark === undefined ? '' : `${mark}-`}${name}`]: value });
  const single = phases.length === 1;

  return (
    <div className={`ui-load is-${mode}${visible ? '' : ' is-hidden'}${leaving ? ' is-leaving' : ''}${fade ? ' can-fade' : ''}${className === undefined ? '' : ` ${className}`}`} aria-busy={!leaving}
      {...data('loading', current?.id ?? 'done')} {...data('loading-visible', visible ? '1' : '0')}>
      {instead !== undefined ? <div className="ui-load-card is-early">{instead}</div> : <section className="ui-load-card" aria-label={title}>
        <h3 className="ui-load-title">{title}</h3>
        <p className="ui-load-now" role="status" aria-live="polite" {...data('loading-now')}>
          {current === null ? readyText ?? t('load.ready') : current.status === 'failed' ? t('load.failedNow', { phase: current.title }) : current.line}
        </p>
        <ol className={`ui-load-phases${single ? ' is-single' : ''}`}>
          {phases.map((p) => {
            const ms = phaseMs(session, p.id);
            return (
              <li key={p.id} className={`ui-load-phase is-${p.status}`} {...data('load-phase', p.id)} {...data('load-status', p.status)} {...data('load-line', p.lineKey ?? '')} {...data('load-ms', ms ?? '')}>
                <span className="ui-load-mark" aria-hidden="true" />
                <span className="ui-load-name">{p.title}<span className="ui-load-state">{t(`load.status.${p.status}`)}</span></span>
                {p.status === 'done' && ms !== null && ms >= 50 && <span className="ui-load-ms">{t('load.took', { s: fmtNumber(ms / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, t.lang) })}</span>}
                <span className="ui-load-line">{p.line}</span>
                {p.status === 'now' && <Bar fraction={p.fraction} name={`data-${mark === undefined ? '' : `${mark}-`}load-fraction`} />}
                {p.status === 'failed' && p.retry !== undefined && (
                  <button type="button" className="wk-btn is-small ui-load-retry" onClick={p.retry} {...data('load-retry', p.id)}>{t('load.retry')}</button>
                )}
              </li>
            );
          })}
        </ol>
        {offline && <p className="wk-note ui-load-offline" {...data('loading-offline')}>{t('load.offline')}</p>}
        {actions != null && <div className="ui-load-actions" {...data('loading-actions')}>{actions}</div>}
      </section>}
    </div>
  );
}
