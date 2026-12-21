/**
 * 2026-12-21 — THE WORKBENCH, the same in every lab: the OBJECT (the scene), the BOX (what can be taken), the GOAL (a live
 * checklist) and the NOTEBOOK (findings, and the steps of the task).
 *
 * - wide (tablet, desktop): the four side by side — box left, object in the middle (the thumb bar above it, scopes and step
 *   cards under it), inspector + goal + notebook right;
 * - phone upright: the object fills the screen above a SHEET with three heights (peek ≈ 72 px: "✓ 2/3" and the step; half: the
 *   chosen tab; full: to read a slide or a method) and the tabs Parts · Goal · Notebook · Steps. The sheet takes its height from
 *   the object (it never lies over it), so nothing the goal speaks of is hidden; it drops to its peek when the learner starts to
 *   act, and rises to half when a part is chosen;
 * - phone on its side: the object left, the tabs as a column on the right (~300 px).
 *
 * The bench owns only the layout. The scene (`LiveDrawing.tsx`) finds it in the context (`benchContext.ts`), reports its program,
 * puts the box, the inspector and (on a phone) its own panel into the bench's places (portals) and draws the thumb bar; the goal
 * comes from the question (`cogita/InteractiveAnswer.tsx`), the notebook and the step cards from the worksheet
 * (`worksheet/run/LabBench.tsx`). A bench inside a bench is the outer one; what stands under the scene is not on the bench.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { useWidth } from '../../../ui/useWidth';
import { SceneBenchContext, useBench, type BenchApi, type BenchGoal, type BenchLayout, type BenchLive } from './benchContext';
import { GoalList } from './GoalList';

/** From this width on: side by side (a tablet upright is wide enough). */
const WIDE = 720;
/** Under this width the box and the goal share one column: three would leave the object a strip. */
const SLIM = 960;
const TABS = ['parts', 'goal', 'note', 'steps'] as const;
type Tab = (typeof TABS)[number];
type Snap = 'peek' | 'half' | 'full';
const PEEK = 72;

export interface SceneBenchProps {
  /** The middle: the question with its scene. */
  readonly children: ReactNode;
  /** The steps of the task (text, slides, methods): under the scene, on a phone in the tab „Steps". */
  readonly under?: ReactNode;
  /** The notebook beside the running scene. */
  readonly notebook?: (live: BenchLive | null) => ReactNode;
  /** The goal, when the one who makes the bench knows it (else the question tells it, `setGoal`). */
  readonly goal?: BenchGoal | null;
  readonly memory: string;
  /** What „Check" of the thumb bar does (else the question tells it, `setCheck`). */
  readonly check?: (() => void) | null;
  /** Is the question answered (else the question tells it, `setDone`)? */
  readonly done?: boolean;
  /** The title of the step in the sheet's peek (the task). */
  readonly title?: string;
  /** Where the learner's bench state is kept (the worksheet) and whether this task starts fresh. */
  readonly scope?: string;
  readonly fresh?: boolean;
}

/** Is the window a phone on its side? */
const sideways = (): boolean => typeof window !== 'undefined' && window.innerWidth > window.innerHeight && window.innerHeight < 520;

export function SceneBench({ children, under, notebook, goal = null, memory, check = null, done = false, title = '', scope = '', fresh = false }: SceneBenchProps) {
  const t = useT();
  const outer = useBench();
  const [ref, width] = useWidth();
  const [left, setLeft] = useState<HTMLElement | null>(null);
  const [inspect, setInspect] = useState<HTMLElement | null>(null);
  const [steps, setSteps] = useState<HTMLElement | null>(null);
  const [thumb, setThumb] = useState<HTMLElement | null>(null);
  const [build, setBuild] = useState<HTMLElement | null>(null);
  const [live, setLive] = useState<BenchLive | null>(null);
  const [told, setTold] = useState<BenchGoal | null>(null);
  const [toldCheck, setToldCheck] = useState<{ readonly run: () => void } | null>(null);
  const [tab, setTab] = useState<Tab>(under !== undefined && under !== null ? 'steps' : 'goal');
  const [snap, setSnap] = useState<Snap>('half');
  const [toldDone, setDone] = useState(false);
  const answered = done || toldDone;
  useEffect(() => { if (answered) setSnap('peek'); }, [answered]);
  const [count, setCount] = useState<{ readonly ok: number; readonly all: number } | null>(null);
  const [land, setLand] = useState(sideways);
  const onCount = useCallback((ok: number, all: number) => setCount((was) => (was !== null && was.ok === ok && was.all === all ? was : { ok, all })), []);
  useEffect(() => {
    const look = () => setLand(sideways());
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, []);
  const layout: BenchLayout = width === 0 || width >= WIDE ? (land && width > 0 && width < 1000 ? 'land' : 'wide') : land ? 'land' : 'phone';
  const phone = layout !== 'wide';
  const report = useCallback((l: BenchLive | null) => setLive(l), []);
  const body = useRef<HTMLDivElement | null>(null);
  /* what was chosen is shown at the top of the sheet */
  const chose = useCallback(() => { setSnap((s) => (s === 'peek' ? 'half' : s)); if (body.current !== null) body.current.scrollTop = 0; }, []);
  const acting = useCallback(() => setSnap((s) => (s === 'peek' ? s : 'peek')), []);
  const setCheck = useCallback((run: (() => void) | null) => setToldCheck(run === null ? null : { run }), []);
  const api = useMemo<BenchApi>(() => ({
    left, inspect, steps: phone ? steps : null, thumb: phone ? thumb : null, build, phone, layout, memory, report, setGoal: setTold, chose, acting, setCheck, setDone,
    scope, fresh, check: check ?? toldCheck?.run ?? null
  }), [left, inspect, steps, thumb, build, phone, layout, memory, report, chose, acting, setCheck, scope, fresh, check, toldCheck]);
  const shownGoal = goal ?? told;
  const ask = phone ? told?.ask ?? shownGoal?.ask : undefined;
  const hasGoal = (shownGoal !== null && shownGoal.parts.length > 0) || ask !== undefined || live?.build === true;
  const hasUnder = under !== undefined && under !== null;
  /* the tabs that have something to show (on a phone the scene's own panel is always under „Steps") */
  const tabs = TABS.filter((x) => (x === 'parts' ? live?.box === true : x === 'note' ? notebook !== undefined : x === 'goal' ? hasGoal : hasUnder || phone));
  const tabsKey = tabs.join(' ');
  useEffect(() => { if (tabs.length > 0 && !tabs.includes(tab)) setTab(tabs[0]!); }, [tabsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- the sheet's height: dragged by its grip, let go at the nearest of the three -- */
  const sheet = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ readonly y0: number; readonly h0: number; readonly pointer: number; moved: boolean } | null>(null);
  const heightOf = useCallback((s: Snap): number => {
    const all = ref.current?.clientHeight ?? 800;
    return s === 'peek' ? PEEK : s === 'half' ? Math.round(all * 0.5) : Math.round(all * 0.92);
  }, [ref]);
  const onGripDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (layout !== 'phone' || (e.target as Element).closest('button') !== null) return;
    drag.current = { y0: e.clientY, h0: sheet.current?.getBoundingClientRect().height ?? heightOf(snap), pointer: e.pointerId, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onGripMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d === null || d.pointer !== e.pointerId || sheet.current === null) return;
    if (!d.moved && Math.abs(e.clientY - d.y0) < 6) return;
    d.moved = true;
    const h = Math.max(PEEK, Math.min(heightOf('full'), d.h0 - (e.clientY - d.y0)));
    sheet.current.style.height = `${h}px`;
  };
  const onGripUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d === null || d.pointer !== e.pointerId) return;
    if (sheet.current !== null) sheet.current.style.height = '';
    if (!d.moved) { setSnap((s) => (s === 'peek' ? 'half' : 'peek')); return; }
    const h = d.h0 - (e.clientY - d.y0);
    const near = (['peek', 'half', 'full'] as const).reduce((a, b) => (Math.abs(heightOf(a) - h) <= Math.abs(heightOf(b) - h) ? a : b));
    setSnap(near);
  };
  /* a sideways swipe over the sheet: the next tab */
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onStart = (e: TouchEvent) => { const p = e.touches[0]; swipe.current = p === undefined ? null : { x: p.clientX, y: p.clientY }; };
  const onEnd = (e: TouchEvent) => {
    const from = swipe.current;
    const p = e.changedTouches[0];
    swipe.current = null;
    if (from === null || p === undefined) return;
    const dx = p.clientX - from.x;
    const dy = p.clientY - from.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    const i = tabs.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < tabs.length) setTab(tabs[i]!);
  };
  /* the object takes what the sheet leaves: its height is told to the stage (the thumb bar under it) */
  const mid = useRef<HTMLDivElement | null>(null);
  const shown = useRef('');
  useLayoutEffect(() => {
    const el = mid.current;
    if (el === null || !phone) return undefined;
    const measure = () => {
      el.style.setProperty('--sc-obj-h', `${el.clientHeight}px`);
      /* the object stays at the top of its place when the sheet rises or drops */
      const stage = el.querySelector('.lv.is-benched');
      if (stage !== null && shown.current !== '') el.scrollTop += stage.getBoundingClientRect().top - el.getBoundingClientRect().top;
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [phone, snap, layout]);
  /* the sheet's height on a phone (a custom property, not an inline style) */
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    if (layout === 'phone') el.style.setProperty('--sc-sheet-h', `${heightOf(snap)}px`); else el.style.removeProperty('--sc-sheet-h');
  }, [layout, snap, heightOf, ref, width]);
  /* on a phone the bench fills the screen: brought into view once */
  useEffect(() => {
    const stage = mid.current?.querySelector('.lv.is-benched');
    if (!phone || ref.current === null || mid.current === null || stage === null || stage === undefined || shown.current === layout) return;
    shown.current = layout;
    ref.current.scrollIntoView?.({ block: 'start' });
    mid.current.scrollTop += stage.getBoundingClientRect().top - mid.current.getBoundingClientRect().top;
  }, [phone, layout, ref, live, thumb]);

  /* A bench inside a bench: the outer one holds everything. */
  if (outer !== null) return <>{children}{under}</>;
  const pick = (x: Tab) => { setTab(x); setSnap((s) => (s === 'peek' ? 'half' : s)); };
  const visible = (x: Tab) => layout === 'wide' || tab === x;
  const sheetOpen = layout !== 'phone' || snap !== 'peek';
  const checks = api.check;
  const peek = phone && (
    <div className="sc-bench-peek" aria-live="polite">
      {count !== null && count.all > 0 && <span className={`sc-bench-count${count.ok === count.all ? ' is-done' : ''}`}>{t('scene.bench.count', { ok: count.ok, all: count.all })}</span>}
      {title !== '' && <span className="sc-bench-title">{title}</span>}
      {checks !== null && live !== null && <button type="button" className="wk-btn sc-thumb-check" onClick={checks} data-thumb="check"><Icon name="check" />{t('scene.thumb.check')}</button>}
    </div>
  );
  return (
    <SceneBenchContext.Provider value={api}>
      <div ref={ref} className={`sc-bench is-${layout}${phone ? ' is-phone' : width > 0 && width < SLIM ? ' is-slim' : ''}${layout === 'phone' ? ` is-snap-${snap}` : ''}${answered ? ' is-done' : ''}${live?.box === true ? '' : ' no-parts'}`}
        data-sc-bench={width === 0 ? '' : layout} data-sc-snap={layout === 'phone' ? snap : undefined}>
        <div ref={mid} className="sc-bench-mid">
          {children}
          {hasUnder && layout === 'wide' && (
            <SceneBenchContext.Provider value={null}>
              <div className="sc-bench-under">{under}</div>
            </SceneBenchContext.Provider>
          )}
        </div>
        {phone && <div ref={setThumb} className="sc-bench-thumb" />}
        <div ref={sheet} className="sc-bench-side" onTouchStart={phone ? onStart : undefined} onTouchEnd={phone ? onEnd : undefined}>
          {phone && (
            <div className="sc-bench-top" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
              {layout === 'phone' && <span className="sc-bench-grip" aria-hidden="true" />}
              {peek}
              {tabs.length > 0 && (
                <div className="sc-bench-handles" role="tablist" aria-label={t('scene.bench.label')}>
                  {tabs.map((x) => (
                    <button key={x} type="button" role="tab" className="sc-bench-handle" aria-selected={tab === x && sheetOpen}
                      onClick={() => pick(x)} data-sc-handle={x}>
                      {t(`scene.bench.${x}`)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div ref={body} className="sc-bench-body" hidden={!sheetOpen}>
            {phone && <div ref={setInspect} className="sc-bench-inspect" />}
            <section ref={setLeft} className="sc-bench-parts" hidden={!visible('parts') || live?.box !== true} aria-label={t('scene.bench.parts')} />
            <div className="sc-bench-right">
              {!phone && <div ref={setInspect} className="sc-bench-inspect" />}
              {hasGoal && (
                <section className="sc-bench-goal" hidden={!visible('goal')} aria-label={t('scene.bench.goal')}>
                  {ask !== undefined && <div className="sc-bench-ask">{ask}</div>}
                  {live !== null && shownGoal !== null && shownGoal.parts.length > 0 && <GoalList program={live.program} listeners={live.listeners} parts={shownGoal.parts} run={shownGoal.run} after={shownGoal.after} onCount={onCount} />}
                  <div ref={setBuild} className="sc-bench-build" />
                </section>
              )}
              {notebook !== undefined && <section className="sc-bench-note" hidden={!visible('note')} aria-label={t('scene.bench.note')}>{notebook(live)}</section>}
              {phone && (
                <section className="sc-bench-steps" hidden={!visible('steps')} aria-label={t('scene.bench.steps')}>
                  {hasUnder && (
                    <SceneBenchContext.Provider value={null}>
                      <div className="sc-bench-under">{under}</div>
                    </SceneBenchContext.Provider>
                  )}
                  <div ref={setSteps} className="sc-bench-panel" />
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </SceneBenchContext.Provider>
  );
}

export default SceneBench;
