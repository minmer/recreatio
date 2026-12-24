/**
 * 2026-12-24 (MOTION-ORDER M6) — A BUTTON FOR WORK THAT TAKES A MOMENT: it fills from left to right while the work runs (`.mo-fill`
 * from ui/moves.css, `--p` = 0…1, a REAL number, 240 ms from value to value) and says how far it is in words.
 *
 * <code>
 *   ready     its label
 *   running   only after 300 ms (a faster work shows no running at all); once shown, at least 400 ms. With a number the work
 *             reported: "4 of 12" and the fill at 4/12; without one the calm loop (`.mo-fill.is-open`) — a number is never invented
 *   done      a tick and "Done" for 900 ms, then the next meaning (`next`, or the label again)
 *   failed    it says so in words; a tap tries again
 * </code>
 * The button NEVER changes its size: every word it can show lies in one grid cell, the others invisible, so the widest decides — in every
 * language. A count is shown only when the caller reserved room for it (`counts`: the largest number it may report); otherwise the fill
 * still follows the number and the words say "Working…". While running more taps do nothing (`aria-busy`); a polite live region
 * says each new state. "Animacje": off — the fill jumps (moves.css), reduced — the fill still follows the number, the loop only fades.
 *
 * Two ways to use it:
 * <code>
 *   <WorkButton label={t('x.save')} run={async (report) => { …; report(done, total); … }} next={{ label, run }} />
 *   <WorkButton label={…} state={{ kind: 'running', done, total }} onRun={start} />   the owner keeps the state (a store, a form)
 * </code>
 * In the second way a run that goes from running straight back to ready counts as done; `onSettled` is called when the tick is over
 * (the owner may then show what follows, e.g. remove a block that held the button).
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';

import { useT } from '../core/i18n';
import { Icon, type IconName } from './icons';

/** What the work is doing now. `run`: a number that tells one run from the next (the owner's counter; optional). */
export type WorkState =
  | { readonly kind: 'ready' }
  | { readonly kind: 'running'; readonly done?: number; readonly total?: number; readonly run?: number }
  | { readonly kind: 'done'; readonly run?: number }
  | { readonly kind: 'failed'; readonly run?: number };

export const WORK_READY: WorkState = { kind: 'ready' };

/** The times of the order (M6). */
export const WORK_SHOW_AFTER = 300;
export const WORK_KEEP = 400;
export const WORK_TICK = 900;

/** What the button shows. `waiting`: the work runs, but for less than 300 ms — the button still looks ready (and ignores taps). */
export type WorkPhase = 'ready' | 'waiting' | 'running' | 'done' | 'failed';

/** The order's times laid over what the work is doing (both ways of the button use it). */
export function useWorkPhase(actual: WorkState, onSettled?: () => void): WorkPhase {
  const [phase, setPhase] = useState<WorkPhase>(() => (actual.kind === 'running' ? 'running' : actual.kind === 'failed' ? 'failed' : 'ready'));
  const now = useRef<WorkPhase>(phase);
  const shownAt = useRef(actual.kind === 'running' ? performance.now() : 0);
  const timer = useRef<number | undefined>(undefined);
  const ending = useRef(false);
  const run = actual.kind === 'ready' ? undefined : actual.run;
  const sign = `${actual.kind}:${run ?? ''}`;
  const seen = useRef(sign);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    const go = (p: WorkPhase): void => { now.current = p; setPhase(p); };
    const clear = (): void => { window.clearTimeout(timer.current); timer.current = undefined; ending.current = false; };
    const later = (ms: number, then: () => void): void => { timer.current = window.setTimeout(() => { timer.current = undefined; then(); }, ms); };
    const finish = (to: 'done' | 'failed'): void => {
      clear();
      if (to === 'failed') { go('failed'); return; }
      go('done');
      later(WORK_TICK, () => { go('ready'); settled.current?.(); });
    };
    const end = (to: 'done' | 'failed'): void => {
      const p = now.current;
      if (p === 'running') {
        const left = WORK_KEEP - (performance.now() - shownAt.current);
        if (left > 0) { clear(); ending.current = true; later(left, () => { ending.current = false; finish(to); }); return; }
      }
      finish(to);
    };
    const p = now.current;
    /* Only a change is news: at the first showing a work that is over shows no tick (a running one shows at once — it began before). */
    if (seen.current === sign) return;
    seen.current = sign;
    if (actual.kind === 'running') {
      if (p === 'running' && ending.current) { clear(); return; }
      if (p === 'ready' || p === 'failed' || p === 'done') {
        clear();
        go('waiting');
        later(WORK_SHOW_AFTER, () => { shownAt.current = performance.now(); go('running'); });
      }
      return;
    }
    if (actual.kind === 'done') { if (p === 'waiting' || p === 'running' || p === 'ready' || p === 'failed') { if (!(p === 'running' && ending.current)) end('done'); } return; }
    if (actual.kind === 'failed') { if (p !== 'failed' && !(p === 'running' && ending.current)) end('failed'); return; }
    /* ready: a run that ended without failing is done */
    if (p === 'waiting' || (p === 'running' && !ending.current)) end('done');
    else if (p === 'failed') go('ready');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the kind and the run decide; the numbers are read when drawing
  }, [sign]);
  return phase;
}

export interface WorkButtonProps {
  /** What the button does, in a word or two. */
  readonly label: ReactNode;
  readonly icon?: IconName;
  /** More words this button may show (the owner switches between them): their width is reserved too. */
  readonly labels?: readonly ReactNode[];
  /** While running without a number (default "Working…"). */
  readonly busyLabel?: ReactNode;
  /** The tick's word (default "Done"). */
  readonly doneLabel?: ReactNode;
  /** What a failure says (default "Failed – try again"). The reason itself belongs beside the button (the owner shows it). */
  readonly failLabel?: ReactNode;
  /** The largest number the work may report: room for "N of N" is reserved, and the count is shown. Without it, no count in words. */
  readonly counts?: number;
  /** The button's classes (default `wk-btn`). */
  readonly className?: string;
  readonly disabled?: boolean;
  readonly type?: 'button' | 'submit';
  readonly title?: string;
  /** data-* attributes for checks. `data-work` carries the phase. */
  readonly attrs?: Readonly<Record<string, string>>;
  /** The first way: the work itself. `report(done, total)` gives the real number. A throw is a failure (`onError` hears it). */
  readonly run?: (report: (done: number, total: number) => void) => Promise<void>;
  /** The first way: after success, the button means this. */
  readonly next?: { readonly label: ReactNode; readonly icon?: IconName; readonly run: (report: (done: number, total: number) => void) => Promise<void> };
  readonly onError?: (error: unknown) => void;
  /** The second way: the owner's state, and what a tap starts (in ready and failed). */
  readonly state?: WorkState;
  readonly onRun?: () => void;
  /** The second way: a tap works in every phase (the button only shows the work; its tap opens something). */
  readonly always?: boolean;
  /** The tick is over. */
  readonly onSettled?: () => void;
}

export function WorkButton(p: WorkButtonProps) {
  const t = useT();
  const own = p.state === undefined;
  const [mine, setMine] = useState<WorkState>(WORK_READY);
  const [nexted, setNexted] = useState(false);
  const runs = useRef(0);
  const going = useRef(false);
  const actual = p.state ?? mine;
  const phase = useWorkPhase(actual, () => { if (own && p.next !== undefined && mine.kind === 'done') setNexted(true); p.onSettled?.(); });
  const counted = actual.kind === 'running' && actual.total !== undefined && actual.total > 0 && actual.done !== undefined ? { done: Math.min(actual.done, actual.total), total: actual.total } : null;
  const fits = counted !== null && p.counts !== undefined && String(counted.total).length <= String(p.counts).length;
  const label = own && nexted && p.next !== undefined ? p.next.label : p.label;
  const icon = own && nexted && p.next !== undefined ? p.next.icon : p.icon;
  const busy = p.busyLabel ?? t('uiWork.work.running');
  const doneWord = p.doneLabel ?? t('uiWork.work.done');
  const failWord = p.failLabel ?? t('uiWork.work.failed');

  const start = async (): Promise<void> => {
    const todo = own && nexted && p.next !== undefined ? p.next.run : p.run;
    if (todo === undefined || going.current) return;
    going.current = true;
    runs.current += 1;
    const n = runs.current;
    setMine({ kind: 'running', run: n });
    try {
      await todo((done, total) => setMine({ kind: 'running', run: n, done, total }));
      setMine({ kind: 'done', run: n });
    } catch (e) {
      setMine({ kind: 'failed', run: n });
      p.onError?.(e);
    } finally {
      going.current = false;
    }
  };
  const quiet = phase === 'waiting' || phase === 'running' || phase === 'done';
  const tap = (e: MouseEvent<HTMLButtonElement>): void => {
    if (quiet && p.always !== true) { e.preventDefault(); return; }
    if (own) void start(); else p.onRun?.();
  };

  /* Which word stands: one of the stack. */
  const shown: 'label' | 'busy' | 'count' | 'done' | 'failed' = phase === 'running' ? (fits ? 'count' : 'busy') : phase === 'done' ? 'done' : phase === 'failed' ? 'failed' : 'label';
  const word = (key: string, on: boolean, body: ReactNode, cls = '') => <span key={key} className={`ui-work-word${cls}${on ? ' is-shown' : ''}`} aria-hidden={on ? undefined : true}>{body}</span>;
  const extra = (p.labels ?? []).concat(own && p.next !== undefined ? [nexted ? p.label : p.next.label] : []);
  const fill = phase === 'running' ? (counted === null ? 'open' : 'real') : phase === 'done' ? 'real' : null;
  const share = phase === 'done' ? 1 : counted === null ? 0 : counted.done / counted.total;
  const fillVars = { '--p': String(share) } as CSSProperties;
  const said = phase === 'running' ? busy : phase === 'done' ? doneWord : phase === 'failed' ? failWord : null;

  return (
    <>
      <button type={p.type ?? 'button'} className={`${p.className ?? 'wk-btn'} ui-work is-${phase}`} data-work={phase}
        aria-busy={phase === 'waiting' || phase === 'running' ? true : undefined}
        disabled={p.disabled === true && !quiet ? true : undefined}
        title={p.title} onClick={tap} {...(p.attrs ?? {})}>
        {fill !== null && <span key={fill} className={`mo-fill${fill === 'open' ? ' is-open' : ''}`} style={fillVars} aria-hidden="true" />}
        <span className="ui-work-words">
          {word('label', shown === 'label', <>{icon !== undefined && <Icon name={icon} />}{label}</>)}
          {extra.map((one, i) => word(`x${i}`, false, <>{icon !== undefined && <Icon name={icon} />}{one}</>))}
          {word('busy', shown === 'busy', busy)}
          {p.counts !== undefined && word('room', false, t('uiWork.work.count', { done: p.counts, total: p.counts }), ' ui-work-count')}
          {p.counts !== undefined && word('count', shown === 'count', counted === null ? '' : t('uiWork.work.count', { done: counted.done, total: counted.total }), ' ui-work-count')}
          {word('done', shown === 'done', <><Icon name="check" />{doneWord}</>)}
          {word('failed', shown === 'failed', failWord)}
        </span>
      </button>
      <span className="ui-sr" role="status" aria-live="polite">{said}</span>
    </>
  );
}

export default WorkButton;
