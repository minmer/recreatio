/**
 * 2026-12-22 — THE FRAME OF THE BENCH (order §5, §6, §8; ledger F2–F4, F7–F9, T1–T12, S1–S4). One frame for every object and every size,
 * from top to bottom:
 *
 *   1  the object's header   name ▾ (the shelf), run/pause when it runs, undo, redo, zoom; a second object has its own header with ×
 *   2  the object            everything that is left — with the header at least 85 % of the height while nothing is unfolded
 *   3  the task line         dots, "2 of 3 works", the task, the calculator's slot, Help or Next
 *   4  the toolbox           up to five categories, icon and word
 *
 * NOTHING STANDS AT THE SIDE, on no size. Three things unfold from below, one at a time: the task list (over the bench, at most half),
 * the tray of a category and the properties of the touched thing (both in the same place, directly above the toolbox). The object
 * always keeps at least `objectMin` of the height. A phone on its side puts the task line and the toolbox into one row. When the
 * keyboard opens (`visualViewport`), only the field being typed into stays above it; the toolbox waits. While the calculator is open
 * (its dock over the bottom of the bench, or the stage's slot), the toolbox folds away until it closes, an asked number is the
 * calculator's answer slot (its row folds away too), and the object keeps `objectMinCalc` of the WHOLE height (order §10.4: at least
 * a third). The frame fills its CONTAINER and asks only its size, never the window's.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { calcHub } from '../../../../cogita/calc/calcHub';
import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { Address, BenchObject, HandOnObject, ToolCategory } from '../benchTypes';
import type { BenchController } from '../useBench';
import { AskRow, askFieldKey, asksNumber, TextBody } from './AskRow';
import { useSize } from './bits';
import { GroupEdit } from './GroupEdit';
import { HandChip, PropsChip } from './HandChip';
import { Properties } from './Properties';
import { Shelf } from './Shelf';
import { Split } from './Split';
import { TaskLine } from './TaskLine';
import { TaskList } from './TaskList';
import type { TaskLineModel } from './taskModel';
import { Toolbox } from './Toolbox';
import { reached, type TrayContext } from './trayModel';
import { Tray } from './Tray';

import '../bench.css';

export interface WorkbenchProps {
  readonly bench: BenchController;
  /** The tasks laid on the bench (package WORKSHEET fills the model); null: one task, nothing to list. */
  readonly tasks?: TaskLineModel | null;
  /** The calculator's button in the task line (package CALC). */
  readonly calc?: ReactNode;
  /** Is the calculator open (the object then keeps `objectMinCalc`)? */
  readonly calcOpen?: boolean;
  /** On a phone the stage's header row takes the first object's header (`StageApi.headerSlot`). */
  readonly headerSlot?: HTMLElement | null;
  /** Back of the stage closes an open panel first (`StageApi.holdPanel`). */
  readonly holdPanel?: (close: () => void) => () => void;
  /** The words for a screen reader: what this bench is. */
  readonly label?: string;
  /**
   * 2026-12-23 (WORKSHEET F6, WB-WORKSHEET-2) — what rises from the task line for the present task (a question of it, its help, the
   * notebook, a material): in the place of the task list, while neither the list nor another panel is open; kept mounted while hidden
   * (a half-typed answer stays). Its frame and look belong to the one who fills it.
   */
  readonly rise?: ReactNode;
}

export type BenchLayoutKind = 'phone' | 'land' | 'wide';

/** How the frame stands in a container of this size: a phone on its side (task line and toolbox in one row), a phone, a wide screen. */
export function layoutOf(width: number, height: number): BenchLayoutKind {
  const rem = 16;
  if (width > height && height < 32.5 * rem) return 'land';
  return width >= 45 * rem ? 'wide' : 'phone';
}

const isTyping = (el: Element | null): boolean => el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');

export function Workbench({ bench, tasks = null, calc, calcOpen = false, headerSlot = null, holdPanel, label, rise = null }: WorkbenchProps) {
  const t = useT();
  const [rootRef, size, root] = useSize<HTMLDivElement>();
  const layout = size.width === 0 ? 'phone' : layoutOf(size.width, size.height);
  const panel = bench.panel;
  const d = bench.kits.defaults;
  const cats = bench.kits.toolbox.categories;
  const order = bench.tasks.order;
  const isReached = useCallback((c: ToolCategory) => reached(c.from, order, bench.furthest), [order, bench.furthest]);
  const shownObjects = useMemo(() => bench.shown.map((id) => bench.objects.get(id)).filter((x): x is BenchObject => x !== undefined), [bench.shown, bench.objects]);
  const trayCtx = useMemo<TrayContext>(() => ({
    kits: bench.kits, groups: bench.groups, objects: shownObjects, layersOn: bench.layers, order, furthest: bench.furthest,
    words: { newGroup: (mark: string) => t('bench.groups.newOf', { kind: mark }) }
  }), [bench.kits, bench.groups, shownObjects, bench.layers, order, bench.furthest, t]);

  /* -- the heights: the object keeps its share — of what is seen above a keyboard, of the whole height while the calculator is open
   *    (its dock covers the bottom: what is left above it is shared); a panel takes at most what is left (and at most `trayMax`) -- */
  const line = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const [keyboard, setKeyboard] = useState(0);
  const [dock, setDock] = useState(0);
  const withCalc = calcOpen || dock > 0;
  useLayoutEffect(() => {
    if (root === null || size.height === 0) return;
    const h = Math.max(0, size.height - Math.max(keyboard, dock));
    const bottom = (layout === 'land' ? Math.max(line.current?.offsetHeight ?? 0, box.current?.offsetHeight ?? 0) : (line.current?.offsetHeight ?? 0) + (box.current?.offsetHeight ?? 0));
    const kept = withCalc ? d.objectMinCalc * size.height : d.objectMin * h;
    const room = Math.max(0, h - kept - bottom);
    root.style.setProperty('--bn-panel-max', `${Math.floor(Math.min(room, h * d.trayMax))}px`);
    root.style.setProperty('--bn-list-max', `${Math.floor(Math.min(room, h * 0.5))}px`);
  });

  /* -- the calculator open for the number being asked: its answer slot is the field, the ask's own row folds away (WB-FRAME-25) -- */
  const asking = bench.asking;
  const askKey = panel?.kind === 'ask' && asking !== null && asksNumber(asking.ask) ? askFieldKey(asking.tool, asking.ask) : null;
  /* only this one yes/no is watched: the bench does not draw again for every key of the calculator */
  const inCalcNow = useCallback(() => {
    const v = calcHub.view();
    return askKey !== null && v.open && v.active !== null && !v.active.bare && v.active.key === askKey;
  }, [askKey]);
  const askInCalc = useSyncExternalStore(calcHub.subscribe, inCalcNow, () => false);

  /* -- the calculator's dock, fixed at the bottom of the page (when the stage has no slot for it): the frame keeps above it, the
   *    object at least `objectMinCalc` of what is seen (order §10: it opens from the bottom, never beside) -- */
  useEffect(() => {
    if (root === null || typeof MutationObserver === 'undefined') return undefined;
    const doc = document.documentElement;
    const look = () => {
      const tall = doc.hasAttribute('data-calc-open') ? parseFloat(doc.style.getPropertyValue('--calc-dock-h')) || 0 : 0;
      const r = root.getBoundingClientRect();
      setDock(tall > 0 ? Math.max(0, Math.round(r.bottom - (window.innerHeight - tall))) : 0);
    };
    look();
    const watch = new MutationObserver(look);
    watch.observe(doc, { attributes: true, attributeFilter: ['data-calc-open', 'style'] });
    window.addEventListener('resize', look);
    return () => { watch.disconnect(); window.removeEventListener('resize', look); };
  }, [root]);
  useLayoutEffect(() => { root?.style.setProperty('--bn-dock', `${dock}px`); }, [root, dock]);

  /* -- the keyboard of a phone: only the field stays above it, the toolbox waits -- */
  useEffect(() => {
    const vv = typeof window === 'undefined' ? null : window.visualViewport;
    if (vv === null || vv === undefined || root === null) return undefined;
    const look = () => {
      const r = root.getBoundingClientRect();
      const covered = Math.max(0, Math.round(r.bottom - (vv.offsetTop + vv.height)));
      const typing = isTyping(document.activeElement) && root.contains(document.activeElement);
      setKeyboard(typing && covered > 48 ? covered : 0);
    };
    look();
    vv.addEventListener('resize', look);
    vv.addEventListener('scroll', look);
    document.addEventListener('focusin', look);
    document.addEventListener('focusout', look);
    return () => { vv.removeEventListener('resize', look); vv.removeEventListener('scroll', look); document.removeEventListener('focusin', look); document.removeEventListener('focusout', look); };
  }, [root]);
  useLayoutEffect(() => { root?.style.setProperty('--bn-kb', `${keyboard}px`); }, [root, keyboard]);

  /* -- Back of the stage closes the panel first -- */
  const panelKind = panel?.kind ?? null;
  useEffect(() => {
    if (panelKind === null || holdPanel === undefined) return undefined;
    return holdPanel(() => bench.back());
  }, [panelKind, holdPanel]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- the place being worked on stays in view when something unfolds -- */
  const sel = bench.selection[0];
  useEffect(() => {
    if (panelKind === null || sel === undefined) return;
    const x = bench.objects.get(sel.object);
    window.requestAnimationFrame(() => { try { x?.reveal(sel); } catch { /* gone */ } });
  }, [panelKind]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- keys: 1–5 the categories, / the first category's search, X swap, Esc outwards, Ctrl+Z / Ctrl+Y -- */
  const search = useRef<HTMLInputElement | null>(null);
  /* `/` asks for the search across every tool: the first category's tray shows the field until the tray closes */
  const [slashCat, setSlashCat] = useState<string | null>(null);
  const trayNow = panel?.kind === 'tray' ? panel.category : null;
  useEffect(() => { if (trayNow !== slashCat) setSlashCat(null); }, [trayNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const wantSearch = useRef(false);
  const searchRef = useCallback((el: HTMLInputElement | null) => {
    search.current = el;
    if (el !== null && wantSearch.current) { wantSearch.current = false; el.focus({ preventScroll: true }); }
  }, []);
  const benchRef = useRef(bench);
  benchRef.current = bench;
  const calcRef = useRef(withCalc);
  calcRef.current = withCalc;
  useEffect(() => {
    if (root === null) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const b = benchRef.current;
      /* only when this bench is where one works (it holds the focus, or nothing does) */
      const active = document.activeElement;
      if (active !== null && active !== document.body && !root.contains(active)) return;
      if (e.key === 'Escape') {
        if (b.escape()) { e.preventDefault(); e.stopPropagation(); }
        return;
      }
      if (isTyping(active)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) b.redo(); else b.undo(); return; }
      if (mod && !e.altKey && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); b.redo(); return; }
      if (mod || e.altKey) return;
      if (e.key === 'x' || e.key === 'X') { e.preventDefault(); b.swap(); return; }
      /* the toolbox waits while the calculator is open: its keys too */
      if (calcRef.current) return;
      const visible = b.kits.toolbox.categories.slice(0, 5);
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= visible.length) {
        const c = visible[n - 1]!;
        if (reached(c.from, b.tasks.order, b.furthest)) { e.preventDefault(); b.tapCategory(c.id); }
        return;
      }
      if (e.key === '/' && visible[0] !== undefined) {
        e.preventDefault();
        setSlashCat(visible[0].id);
        if (!(b.panel?.kind === 'tray' && b.panel.category === visible[0].id)) b.openPanel({ kind: 'tray', category: visible[0].id, path: [] });
        if (search.current !== null) search.current.focus({ preventScroll: true }); else wantSearch.current = true;
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [root]);

  /* -- the message of the moment (one at a time), for a while -- */
  const [shownMessage, setShownMessage] = useState<string | null>(null);
  const msgN = bench.message?.n ?? 0;
  useEffect(() => {
    /* a message taken back (useBench: the second thing no longer awaited) goes at once */
    if (bench.message === null) { setShownMessage(null); return undefined; }
    setShownMessage(bench.message.text);
    const timer = window.setTimeout(() => setShownMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [msgN]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = bench.held?.held.category ?? null;
  const trayOpen = panel?.kind === 'tray' ? panel.category : null;
  const trayCat = panel?.kind === 'tray' ? cats.find((c) => c.id === panel.category) ?? null : null;
  /* the cursor over the object changes while a tool is on it (held, or asking for a place) */
  const holding = bench.handOn !== null;
  const beside = size.width > size.height;

  const pane = (x: BenchObject, slot: 0 | 1) => (
    <ObjectPane key={x.id} bench={bench} object={x} slot={slot} headerSlot={slot === 0 && layout !== 'wide' ? headerSlot : null} />
  );
  const first = shownObjects[0];
  const second = shownObjects[1] ?? null;

  let panelBody: ReactNode = null;
  if (panel !== null) {
    if (panel.kind === 'tray' && trayCat !== null) panelBody = <Tray key={`${trayCat.id}/${panel.path.join('/')}`} bench={bench} category={trayCat} categories={cats.filter(isReached)} path={panel.path} ctx={trayCtx} searchAll={slashCat === trayCat.id} searchRef={searchRef} />;
    else if (panel.kind === 'props') panelBody = <Properties bench={bench} />;
    else if (panel.kind === 'ask') panelBody = <AskRow bench={bench} />;
    else if (panel.kind === 'shelf') panelBody = <Shelf bench={bench} slot={panel.slot} />;
    else if (panel.kind === 'group') panelBody = <GroupEdit key={panel.id} bench={bench} id={panel.id} />;
    else if (panel.kind === 'newGroup') {
      const mark = bench.kits.marks.get(panel.mark);
      const cat = panel.category;
      panelBody = (
        <section className="bn-ask" aria-label={t('bench.groups.new')} data-bn-new-group={panel.mark}>
          <div className="bn-ask-head">
            <span className="bn-ask-title">{t('bench.groups.newOf', { kind: mark?.label ?? '' })}</span>
            <button type="button" className="bn-icon" onClick={() => bench.back()} aria-label={t('bench.ask.cancel')} title={t('bench.ask.cancel')}><Icon name="x" /></button>
          </div>
          <TextBody label={t('bench.groups.name')} onDone={(name) => { bench.newGroup(panel.mark, name, cat); }} />
        </section>
      );
    }
  }
  const listOpen = panel?.kind === 'tasks' && tasks !== null;

  return (
    <div ref={rootRef} className={`bn is-${layout}${keyboard > 0 ? ' is-typing' : ''}${dock > 0 ? ' is-docked' : ''}${withCalc ? ' is-calc' : ''}${panel !== null && panel.kind !== 'tasks' && !askInCalc ? ' has-panel' : ''}`} role="region" aria-label={label ?? t('bench.label')}
      data-bn-layout={layout} data-bn-panel={panelKind ?? ''} data-bn-holding={holding || undefined} data-bn-calc={withCalc || undefined}>
      <div className="bn-work" data-bn-work="" onPointerDownCapture={() => { if (panelKind === 'tasks' || panelKind === 'shelf') bench.openPanel(null); }}>
        {first !== undefined && <Split beside={beside} share={bench.split} onShare={bench.setSplit} first={pane(first, 0)} second={second === null ? null : pane(second, 1)} />}
        <div className="bn-edge" data-bn-edge="">
          <HandChip bench={bench} />
          <ViewChip bench={bench} />
          <span className="bn-edge-fill" />
          <PropsChip bench={bench} />
        </div>
        {shownMessage !== null && <p className="bn-say" role="status" data-bn-say="">{shownMessage}</p>}
      </div>
      {listOpen && tasks !== null && <div className="bn-list" data-bn-list=""><TaskList model={tasks} onClose={() => bench.openPanel(null)} /></div>}
      {rise !== null && <div className="bn-rise" data-bn-rise="" hidden={listOpen || (panel !== null && panel.kind !== 'tasks')}>{rise}</div>}
      {tasks !== null && (
        <div ref={line} className="bn-line-wrap">
          <TaskLine model={tasks} open={listOpen} onToggle={() => bench.openPanel(listOpen ? null : { kind: 'tasks' })} calc={calc} />
        </div>
      )}
      {panelBody !== null && <div className={`bn-panel${askInCalc ? ' is-in-calc' : ''}`} data-bn-panel-body={panelKind ?? ''} data-bn-in-calc={askInCalc || undefined}>{panelBody}</div>}
      <div ref={box} className="bn-box-wrap">
        <Toolbox categories={cats} reached={isReached} open={trayOpen} lit={lit} onTap={bench.tapCategory} />
      </div>
      <div className="bn-live" aria-live="polite" role="log">{bench.message?.text ?? ''}</div>
    </div>
  );
}

/** "Only this one" and what Find found: a chip at the lower edge, switched off just as fast. */
function ViewChip({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  if (bench.only !== null) {
    const g = bench.groups.find((x) => x.id === bench.only);
    return (
      <span className="bn-view-chip" data-bn-only={bench.only}>
        <span className="bn-chip-word">{t('bench.view.only', { name: g?.name ?? '' })}</span>
        <button type="button" className="bn-icon" onClick={() => bench.clearView()} aria-label={t('bench.view.all')} title={t('bench.view.all')} data-bn-only-off=""><Icon name="x" /></button>
      </span>
    );
  }
  if (bench.found.length > 0) {
    return (
      <span className="bn-view-chip" data-bn-found={bench.found.length}>
        <button type="button" className="bn-icon" onClick={() => bench.stepFound(-1)} aria-label={t('bench.view.prev')} title={t('bench.view.prev')}><Icon name="prev" /></button>
        <span className="bn-chip-word">{t('bench.view.found', { n: bench.foundAt + 1, count: bench.found.length })}</span>
        <button type="button" className="bn-icon" onClick={() => bench.stepFound(1)} aria-label={t('bench.view.next')} title={t('bench.view.next')}><Icon name="next" /></button>
        <button type="button" className="bn-icon" onClick={() => bench.clearView()} aria-label={t('bench.view.clear')} title={t('bench.view.clear')}><Icon name="x" /></button>
      </span>
    );
  }
  return null;
}

/** One object with its header; it fills its place, scrolls and zooms by itself. */
function ObjectPane({ bench, object, slot, headerSlot }: { readonly bench: BenchController; readonly object: BenchObject; readonly slot: 0 | 1; readonly headerSlot: HTMLElement | null }) {
  const t = useT();
  const [areaRef, size] = useSize<HTMLDivElement>();
  const view = bench.viewOf(object.id);
  /* the tool on the object: the one held, or the one asking for a place or a second thing — with what it is bound to (WB-FRAME-19) */
  const on = bench.handOn;
  const hand: HandOnObject | null = on === null ? null : { tool: on.tool, takes: on.tool.on, group: on.group, ...(on.choices === null ? {} : { choices: on.choices }) };
  const selected = useMemo(() => bench.selection.filter((a: Address) => a.object === object.id), [bench.selection, object.id]);
  const zoomWord = t(`bench.zoom.level${view.zoom}`);
  /*
   * The name stays readable (at least 9 rem) next to its buttons: a header without room leaves the dots between − and + out; one with
   * still less room has ONE zoom button that steps through the three levels (the level is said in its label).
   */
  const [headRef, headSize] = useSize<HTMLDivElement>();
  const rem = 16;
  const buttons = (object.runs ? 1 : 0) + (slot === 0 ? 2 : 1) + 2;
  const free = headSize.width - rem - buttons * 3 * rem;
  const cycle = headSize.width > 0 && free < 9 * rem;
  const dotless = headSize.width > 0 && free < 11.25 * rem;
  const dots = <span className="bn-zoom-dots" aria-hidden="true">{[0, 1, 2].map((z) => <span key={z} className={`bn-zoom-dot${z <= view.zoom ? ' is-on' : ''}`} />)}</span>;
  const header = (
    <div ref={headRef} className={`bn-head${dotless ? ' is-dotless' : ''}`} data-bn-head={object.id}>
      <button type="button" className="bn-name" onClick={() => bench.openPanel(bench.panel?.kind === 'shelf' ? null : { kind: 'shelf', slot })}
        aria-expanded={bench.panel?.kind === 'shelf'} aria-label={t('bench.shelf.of', { name: object.name })} data-bn-name={object.id}>
        <span className="bn-name-word">{object.name}</span><Icon name="chevron" />
      </button>
      {object.runs && (
        <button type="button" className="bn-icon" onClick={() => bench.toggleRun(object.id)} aria-pressed={bench.running.has(object.id)}
          aria-label={bench.running.has(object.id) ? t('bench.run.pause') : t('bench.run.start')} title={bench.running.has(object.id) ? t('bench.run.pause') : t('bench.run.start')} data-bn-run={object.id}>
          <Icon name={bench.running.has(object.id) ? 'pause' : 'play'} />
        </button>
      )}
      {slot === 0 && (
        <>
          <button type="button" className="bn-icon" disabled={!bench.canUndo} onClick={bench.undo} aria-label={t('bench.undo')} title={t('bench.undo')} aria-keyshortcuts="Control+Z" data-bn-undo=""><Icon name="undo" /></button>
          <button type="button" className="bn-icon" disabled={!bench.canRedo} onClick={bench.redo} aria-label={t('bench.redo')} title={t('bench.redo')} aria-keyshortcuts="Control+Y" data-bn-redo=""><Icon name="redo" /></button>
        </>
      )}
      {cycle ? (
        <button type="button" className="bn-icon bn-zoom-cycle" onClick={() => bench.setZoom(object.id, ((view.zoom + 1) % 3) as 0 | 1 | 2)}
          aria-label={t('bench.zoom.label', { level: zoomWord })} title={t('bench.zoom.label', { level: zoomWord })} data-bn-zoom={view.zoom} data-bn-zoom-cycle="">{dots}</button>
      ) : (
        <span className="bn-zoom" role="group" aria-label={t('bench.zoom.label', { level: zoomWord })} data-bn-zoom={view.zoom}>
          <button type="button" className="bn-icon" disabled={view.zoom === 0} onClick={() => bench.zoom(object.id, -1)} aria-label={t('bench.zoom.out')} title={t('bench.zoom.out')} data-bn-zoom-out=""><Icon name="minus" /></button>
          {dots}
          <button type="button" className="bn-icon" disabled={view.zoom === 2} onClick={() => bench.zoom(object.id, 1)} aria-label={t('bench.zoom.in')} title={t('bench.zoom.in')} data-bn-zoom-in=""><Icon name="plus" /></button>
        </span>
      )}
      {slot === 1 && <button type="button" className="bn-icon" onClick={bench.closeSecond} aria-label={t('bench.shelf.putBack', { name: object.name })} title={t('bench.shelf.putBack', { name: object.name })} data-bn-close-second=""><Icon name="x" /></button>}
    </div>
  );
  const View = object.View;
  const setZoom = bench.setZoom;
  const onZoom = useCallback((level: 0 | 1 | 2) => setZoom(object.id, level), [setZoom, object.id]);
  return (
    <div className="bn-object" data-bn-object={object.id}>
      {headerSlot !== null ? createPortal(header, headerSlot) : header}
      <div ref={areaRef} className="bn-area" data-bn-area={object.id}>
        {size.width > 0 && (
          <View object={object} view={view} hand={hand} selected={selected} locked={false}
            onApply={bench.onApply} onSelect={bench.onSelect} onSecond={bench.onSecond} onFollow={bench.onFollow} onDirect={bench.onDirect} onAsk={bench.onAsk}
            onZoom={onZoom} size={size} />
        )}
      </div>
    </div>
  );
}

export default Workbench;
