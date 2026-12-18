/**
 * 2026-12-18 (r8, Part 1) — THE ONE PANEL OF THE MAP, floating on its stage in every mode (embedded, full page, full screen).
 * <code>
 *   narrow stage   a bottom sheet. At rest ("peek") it shows what the focused thing is (name, badge) and its main actions — for a
 *                  region the two big buttons Trenuj / Atakuj, for a tower its own actions. A drag up on the grip (or a tap on it, or
 *                  Enter) opens the rest — first to half the stage (the focus stays in view), then, if the content is longer, to full; a drag down (or Escape, or a tap on the map, or the phone's back) folds it again.
 *   wide stage     a card at the right edge with the same content and the same two states; the grip is its fold button.
 *   run            the questions of an attack or a battle take the whole stage (`is-run`, like the full screen's own run view); when
 *                  the round ends the sheet is docked again and shows the result.
 * </code>
 * It only lays things out; what is in it comes from `MapView`. The camera keeps the focus out from under it (`mapInset.ts`).
 */

import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

import type { T } from '../../../core/i18n';

/** peek = what it is + main actions; half = about half the stage (the focus stays visible above); open = as tall as the content needs, up to 74%. */
export type SheetState = 'peek' | 'half' | 'open';

export interface MapSheetProps {
  readonly t: T;
  readonly title: string;
  /** The `data-rg-panel` value (station, region, story, …) and more attributes of the same tag. */
  readonly panel: string;
  readonly attrs?: Readonly<Record<string, string | number>>;
  /** A badge beside the name (rank and share). */
  readonly badge?: ReactNode;
  readonly state: SheetState;
  readonly onState: (s: SheetState) => void;
  readonly onClose: () => void;
  readonly narrow: boolean;
  /** The questions have the whole stage. */
  readonly run: boolean;
  /** The attack's own parts (self-rating, result) fill the sheet: the region's details stay folded away meanwhile. */
  readonly bare?: boolean;
  /** What is shown at rest. */
  readonly peek?: ReactNode;
  /** What comes when the sheet is pulled up. */
  readonly children?: ReactNode;
  /** Nothing to pull up: no grip. */
  readonly flat?: boolean;
}

const PULL = '--rg-pull';
/** Static renders (checks) have no layout effects. */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function MapSheet({ t, title, panel, attrs, badge, state, onState, onClose, narrow, run, bare = false, peek, children, flat = false }: MapSheetProps) {
  const root = useRef<HTMLElement | null>(null);
  const drag = useRef<{ readonly y: number; readonly h: number; moved: boolean } | null>(null);
  /** The height of the sheet at rest, measured whenever it is at rest (the lowest snap). */
  const peekH = useRef(0);
  const swallow = useRef(false);
  const open = state !== 'peek';
  const half = state === 'half';
  const stateRef = useRef(state);
  stateRef.current = state;
  useIsoLayoutEffect(() => { if (state === 'peek' && root.current !== null) peekH.current = root.current.getBoundingClientRect().height; });
  const onStateRef = useRef(onState);
  onStateRef.current = onState;

  /* Escape folds the open sheet (captured: before the full page's own Escape, which would leave the page). */
  useEffect(() => {
    if (run) return undefined;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stateRef.current === 'peek' || e.defaultPrevented) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el !== null && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]') !== null) return;
      e.preventDefault();
      onStateRef.current('peek');
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [run]);

  /* Gone while the focus was inside it: the focus goes back to the map instead of the page's top. */
  useIsoLayoutEffect(() => () => {
    const el = root.current;
    if (el !== null && el.contains(document.activeElement)) el.closest('.rg-stage')?.querySelector<HTMLElement>('canvas, [data-world-canvas]')?.focus({ preventScroll: true });
  }, []);

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swallow.current = false;
    drag.current = { y: e.clientY, h: root.current?.getBoundingClientRect().height ?? 0, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer: no capture */ }
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d === null) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 6) d.moved = true;
    if (d.moved && narrow) root.current?.style.setProperty(PULL, `${Math.max(-40, Math.min(40, dy))}px`);
  };
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    drag.current = null;
    root.current?.style.removeProperty(PULL);
    if (d === null || !d.moved) return;
    /* A drag is not a click: the click that follows it is swallowed once. */
    swallow.current = true;
    window.setTimeout(() => { swallow.current = false; }, 60);
    onState(snapTo(d.h - (e.clientY - d.y)));
  };
  /** Does the content reach beyond what the sheet shows (at half)? Then there is a "full" worth going to. */
  const longer = (): boolean => { const el = root.current?.querySelector<HTMLElement>('.rg-sheet-scroll') ?? null; return el !== null && el.scrollHeight > el.clientHeight + 2; };
  /** The nearest of peek / half / full for a dragged height (full only when the content needs it). */
  const snapTo = (h: number): SheetState => {
    const stage = root.current?.closest('.rg-stage')?.getBoundingClientRect().height ?? 0;
    if (!narrow || stage <= 0) return h > peekH.current + 24 ? 'open' : 'peek';
    const lowest = peekH.current > 0 ? peekH.current : 160;
    const mid = stage * 0.48, top = stage * 0.74;
    const cands: [number, SheetState][] = [[lowest, 'peek'], [mid, 'half']];
    if (state !== 'half' || longer()) cands.push([top, 'open']);
    return cands.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1];
  };
  /** A tap: peek -> half -> (full if the content is longer) -> peek. The card of a wide stage has only peek and open. */
  const click = () => {
    if (swallow.current) { swallow.current = false; return; }
    if (!narrow) onState(open ? 'peek' : 'open');
    else onState(state === 'peek' ? 'half' : half && longer() ? 'open' : 'peek');
  };

  const cls = `rg-sheet${narrow ? ' is-narrow' : ' is-card'}${open ? ' is-open' : ' is-peek'}${half && narrow ? ' is-half' : ''}${run ? ' is-run' : ''}${flat ? ' is-flat' : ''}`;
  return (
    <section ref={root} className={cls} aria-label={title} data-rg-panel={panel} {...attrs} data-rg-sheet={run ? 'run' : state} data-rg-edge={run ? undefined : narrow ? 'bottom' : 'right'}>
      {!run && (
        <header className="rg-sheet-head">
          {!flat && (
            <button type="button" className="rg-sheet-grip" aria-expanded={open} aria-label={t(open ? 'cogitaMapOverlay.sheet.fold' : 'cogitaMapOverlay.sheet.unfold')}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; root.current?.style.removeProperty(PULL); }} onClick={click}
              onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); onState(state === 'peek' && narrow ? 'half' : 'open'); } else if (e.key === 'ArrowDown') { e.preventDefault(); onState(state === 'open' && narrow ? 'half' : 'peek'); } }}
              data-rg-grip="" />
          )}
          <div className="rg-sheet-title">
            <h3>{title}</h3>
            {badge}
          </div>
          <button type="button" className="rg-close" aria-label={t('common.close')} onClick={onClose} data-rg-close="">×</button>
        </header>
      )}
      <div className="rg-sheet-scroll">
        {peek !== undefined && peek !== null && <div className="rg-sheet-peek">{peek}</div>}
        <div className="rg-sheet-body" hidden={!open || run || bare}>{children}</div>
      </div>
    </section>
  );
}
