/**
 * 2026-12-24 — THE SCREEN OF THE BENCH (SCREEN-ORDER §2–§9). The object gets the height; ONE row stays below it, the message line.
 * Everything else floats in the corners as circles, or rises in the one box:
 *
 *   top left      the task circle (56 px): a ring with one segment per task; × while the task panel is open
 *   top right     the measurements of the object, one narrow line (at most `measuresShown` values; a tap opens them in the box)
 *   bottom left   Undo (48 px) when there is something to undo; Run beside it when an object runs
 *   bottom right  the tool circle (64 px): the box with all tools; holding a tool it is filled with that tool's icon
 *   the box       rises over the lower edge, above the message line, at most `boxMax` of the height: the tools, a choice a tool
 *                 asks, a new group's name, the shelf, the measurements, what the one who built the bench shows
 *   above it      2026-12-24 (MAP-USE-ORDER §3) — the box of a CHOSEN THING (its properties and options, its group) hangs above that
 *                 thing instead (`aboveBox.ts` over the shared `ui/above.ts`): it moves with the text or the board when they are
 *                 scrolled or zoomed and leaves the view with its thing; the circles stay where they are
 *   the line      where one is (icon + word), one sentence, at most one action — the way out of the state stands always in the same
 *                 place, and Esc does the same; in the task panel it is "Back to the bench"
 *
 * Five states (`useBench` `modeOf`), written as `data-bn-mode`: hand / box / tool / pick / tasks. The object's view is told which corners
 * the circles cover (`corners`). The frame fills its CONTAINER and asks only its size, never the window's. While the calculator is open
 * the box gives way and an asked number is the calculator's answer slot.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { calcHub } from '../../../../cogita/calc/calcHub';
import { useT } from '../../../../core/i18n';
import { dropLeaving, leaveAbove } from '../../../../ui/above';
import { Icon, type IconName } from '../../../../ui/icons';
import { holdBare } from '../../../../ui/stage/stageStore';
import type { Address, BenchCorners, BenchObject, HandOnObject, MeasureValue, ObjectZoom } from '../benchTypes';
import type { BenchController, BenchMode, MessageAction } from '../useBench';
import { AskRow, askFieldKey, asksNumber, TextBody } from './AskRow';
import { iconOf, KitIcon, Swatch, useSize } from './bits';
import { GroupEdit } from './GroupEdit';
import { useFollowAbove } from './aboveBox';
import { PropsBox } from './Properties';
import { Shelf } from './Shelf';
import { Split } from './Split';
import { TaskPanel, type TaskView } from './TaskPanel';
import { TaskRing } from './TaskRing';
import type { TaskPanelModel } from './taskModel';
import { ToolTiles } from './ToolTiles';
import { toolTiles } from './trayModel';

import '../bench.css';

/** What the one who built the bench shows in the box (a question, help): `key` changes when something new rises. */
export interface BenchRise {
  readonly key: string;
  readonly node: ReactNode;
  /** The box left it (closed, or something else came): the one who showed it hears it. */
  readonly onClose: () => void;
}

export interface WorkbenchProps {
  readonly bench: BenchController;
  /** The tasks laid on the bench (package WORKSHEET fills the model); null: no task circle. */
  readonly tasks?: TaskPanelModel | null;
  /** The calculator's button (package CALC), in the message line. */
  readonly calc?: ReactNode;
  /** Is the calculator open (the box gives way)? */
  readonly calcOpen?: boolean;
  /** Back of the stage leaves the state first (`StageApi.holdPanel`). */
  readonly holdPanel?: (close: () => void) => () => void;
  /** The words for a screen reader: what this bench is. */
  readonly label?: string;
  readonly rise?: BenchRise | null;
  /** The action of the message line while nothing else is offered: Help (a worksheet), Check (a lab question). */
  readonly calmAction?: MessageAction | null;
  /** A calm sentence for the message line in the state Hand (else the frame's own). */
  readonly calm?: string | null;
  /** Ask the stage for no header row while this bench is shown (a laboratory in a world: its task panel has the way out). */
  readonly bare?: boolean;
  /** Was the task panel's view changed by the one who built the bench (a direct link unfolds a task): handed to the panel. */
  readonly onTasksView?: (view: TaskView) => void;
}

export type BenchLayoutKind = 'phone' | 'land' | 'wide';

/** How the frame stands in a container of this size: a phone on its side, a phone, a wide screen. */
export function layoutOf(width: number, height: number): BenchLayoutKind {
  const rem = 16;
  if (width > height && height < 32.5 * rem) return 'land';
  return width >= 45 * rem ? 'wide' : 'phone';
}

/* the corners the circles cover (px): the task circle with its margin, the reserved place of Undo/Run (always, so nothing jumps when
 *  Undo appears), the tool circle with its margin */
const CORNER_TL = { w: 72, h: 72 };
const CORNER_BL = { w: 64, h: 64 };
const CORNER_BR = { w: 80, h: 80 };
const NONE = { w: 0, h: 0 };
/** The most of the bench's height that what rises may take. */
const RISE_MAX = 0.88;
/** How long a message stands in the line (then the calm sentence of the state comes back). */
const MESSAGE_MS = 4500;

const isTyping = (el: Element | null): boolean => el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');

/** The kinds of the box that belong to the chosen thing: they hang above it. */
const ABOVE_KINDS: ReadonlySet<string> = new Set(['props', 'group']);

const MODE_ICON: Readonly<Record<BenchMode, IconName>> = { hand: 'hand', box: 'tools', tool: 'tools', pick: 'check', tasks: 'list' };

export function Workbench({ bench, tasks = null, calc, calcOpen = false, holdPanel, label, rise = null, calmAction = null, calm = null, bare = false }: WorkbenchProps) {
  const t = useT();
  const [rootRef, size, root] = useSize<HTMLDivElement>();
  const layout = size.width === 0 ? 'phone' : layoutOf(size.width, size.height);
  const panel = bench.panel;
  const mode = bench.mode;
  const d = bench.kits.defaults;
  const shownObjects = useMemo(() => bench.shown.map((id) => bench.objects.get(id)).filter((x): x is BenchObject => x !== undefined), [bench.shown, bench.objects]);

  /* -- 2026-12-24 (MAP-USE-ORDER §4 "Finger and mouse"): after a touch, the mouse events a browser imitates light nothing up — the hover
   *  rules of bench.css hold only without `data-bn-touch`, which a finger sets and a real mouse moving clears (no React state) -- */
  useEffect(() => {
    if (root === null) return undefined;
    const down = (e: PointerEvent) => { if (e.pointerType === 'touch') root.setAttribute('data-bn-touch', ''); else root.removeAttribute('data-bn-touch'); };
    const move = (e: PointerEvent) => { if (e.pointerType !== 'touch' && root.hasAttribute('data-bn-touch')) root.removeAttribute('data-bn-touch'); };
    root.addEventListener('pointerdown', down, true);
    root.addEventListener('pointermove', move, true);
    return () => { root.removeEventListener('pointerdown', down, true); root.removeEventListener('pointermove', move, true); };
  }, [root]);

  /* -- no header row of the stage while the bench is shown in one (SCREEN §2) -- */
  useEffect(() => (bare && root !== null ? holdBare(root) : undefined), [bare, root]);

  /* -- the keyboard of a phone and the calculator's dock: the frame keeps above them -- */
  const [keyboard, setKeyboard] = useState(0);
  const [dock, setDock] = useState(0);
  const withCalc = calcOpen || dock > 0;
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
  useLayoutEffect(() => {
    if (root === null) return;
    root.style.setProperty('--bn-kb', `${keyboard}px`);
    root.style.setProperty('--bn-dock', `${dock}px`);
    const h = Math.max(0, size.height - Math.max(keyboard, dock));
    /* the box: at most `boxMax` of the height; with the calculator open the object keeps `objectMinCalc` of the whole height */
    const max = withCalc ? Math.max(0, h - d.objectMinCalc * size.height - 56) : h * (d.boxMax ?? 0.45);
    root.style.setProperty('--bn-box-max', `${Math.floor(Math.max(120, max))}px`);
    /* 2026-12-26 — what rises (a question, the help, a result) is as tall as what it holds, up to most of the bench: it is read whole */
    root.style.setProperty('--bn-rise-max', `${Math.floor(Math.max(120, withCalc ? max : h * RISE_MAX))}px`);
  });

  /* -- the calculator open for the number being asked: its answer slot is the field, the ask's own row folds away (WB-FRAME-25) -- */
  const asking = bench.asking;
  const askKey = panel?.kind === 'ask' && asking !== null && asksNumber(asking.ask) ? askFieldKey(asking.tool, asking.ask) : null;
  const inCalcNow = useCallback(() => {
    const v = calcHub.view();
    return askKey !== null && v.open && v.active !== null && !v.active.bare && v.active.key === askKey;
  }, [askKey]);
  const askInCalc = useSyncExternalStore(calcHub.subscribe, inCalcNow, () => false);

  /* -- Back of the stage leaves the state first -- */
  useEffect(() => {
    if (mode === 'hand' || holdPanel === undefined) return undefined;
    return holdPanel(() => bench.back());
  }, [mode, holdPanel]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- what rises from the one who built the bench: the box shows it; leaving it is told -- */
  const riseKey = rise?.key ?? null;
  useEffect(() => { if (riseKey !== null) bench.openPanel({ kind: 'rise' }); }, [riseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const riseShown = panel?.kind === 'rise';
  const wasRise = useRef(false);
  const riseRef = useRef(rise);
  riseRef.current = rise;
  useEffect(() => {
    if (wasRise.current && !riseShown) riseRef.current?.onClose();
    wasRise.current = riseShown;
  }, [riseShown]);

  /* -- keys: 1–9 the first nine tools, / the box with its search, Esc the way out, Delete, Ctrl+Z / Ctrl+Y, X the last two tools -- */
  const search = useRef<HTMLInputElement | null>(null);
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
      if (e.key === 'Delete' || e.key === 'Backspace') { if (b.removeSelected()) e.preventDefault(); return; }
      if (e.key === 'x' || e.key === 'X') { e.preventDefault(); b.swap(); return; }
      if (calcRef.current || b.mode === 'tasks') return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= 9) {
        const tile = toolTiles(b.toolEntries())[n - 1];
        if (tile !== undefined) { e.preventDefault(); b.takeEntry(tile, true); }
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        b.openPanel({ kind: 'box', search: true });
        if (search.current !== null) search.current.focus({ preventScroll: true }); else wantSearch.current = true;
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [root]);

  /* -- the message of the moment: it stands for a while, then the calm sentence of the state comes back -- */
  const [freshN, setFreshN] = useState<number | null>(null);
  const msgN = bench.message?.n ?? null;
  useEffect(() => {
    if (msgN === null) { setFreshN(null); return undefined; }
    setFreshN(msgN);
    const timer = window.setTimeout(() => setFreshN(null), MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [msgN]);
  const fresh = bench.message !== null && freshN === bench.message.n ? bench.message : null;

  /* -- the box: what it holds now -- */
  const props = mode === 'pick' ? bench.props() : null;
  let boxBody: ReactNode = null;
  let boxKind = '';
  if (mode !== 'tasks') {
    if (panel?.kind === 'box') { boxKind = 'tools'; boxBody = <ToolTiles bench={bench} search={panel.search === true} searchRef={searchRef} />; }
    else if (panel?.kind === 'ask') { boxKind = 'ask'; boxBody = <AskRow bench={bench} />; }
    else if (panel?.kind === 'shelf') { boxKind = 'shelf'; boxBody = <Shelf bench={bench} slot={panel.slot} />; }
    else if (panel?.kind === 'group') { boxKind = 'group'; boxBody = <GroupEdit key={panel.id} bench={bench} id={panel.id} />; }
    else if (panel?.kind === 'measure') { boxKind = 'measure'; boxBody = <MeasureBox bench={bench} id={panel.object} />; }
    else if (panel?.kind === 'newGroup') {
      const mark = bench.kits.marks.get(panel.mark);
      const cat = panel.category;
      boxKind = 'newGroup';
      boxBody = (
        <section className="bn-ask" aria-label={t('bench.groups.new')} data-bn-new-group={panel.mark}>
          <div className="bn-box-head"><span className="bn-box-title">{t('bench.groups.newOf', { kind: mark?.label ?? '' })}</span></div>
          <TextBody label={t('bench.groups.name')} onDone={(name) => { bench.newGroup(panel.mark, name, cat); }} />
        </section>
      );
    } else if (mode === 'pick' && props !== null) { boxKind = 'props'; boxBody = <PropsBox bench={bench} />; }
  }
  /* the calculator open for the asked number: the box gives way, but its row stays mounted (hidden) — unmounted, its field would leave
   *  the calculator, the row would come back and take it again, without end */
  const boxHeld = askInCalc && boxBody !== null;
  const boxOpen = (boxBody !== null && !askInCalc) || (riseShown && rise !== null);

  /* -- the box of a chosen thing (its properties, its group) hangs ABOVE that thing and moves with it (MAP-USE-ORDER §3, aboveBox.ts);
   *  an object that cannot say where its thing stands (no `rectOf`) keeps the box over the lower edge -- */
  const box = useRef<HTMLDivElement | null>(null);
  const aboveBody = useRef<HTMLDivElement | null>(null);
  const [work, setWork] = useState<HTMLDivElement | null>(null);
  const sel = bench.selection[0];
  const selObject = sel === undefined ? undefined : bench.objects.get(sel.object);
  const above = boxOpen && !riseShown && ABOVE_KINDS.has(boxKind) && sel !== undefined && typeof selObject?.rectOf === 'function';
  const openKey = `${boxKind}|${sel === undefined ? '' : JSON.stringify(sel)}`;
  /* MOTION-ORDER M2 — the box above a thing grows out of its pointer's tip (inner `.mo-above`, keyed by what it shows: from one thing to
     the next the old box is gone at once, the new one grows); closing to nothing leaves a copy fading in 140 ms (ui/above.ts). */
  useLayoutEffect(() => { if (above) dropLeaving(); }, [above, openKey]);
  const boxRef = useMemo(() => (el: HTMLDivElement | null) => {
    if (el === null && box.current !== null && box.current.classList.contains('wk-above')) leaveAbove(box.current, box.current.parentElement);
    box.current = el;
  }, []);
  const aboveHands = useFollowAbove({
    box, body: aboveBody, work, on: above, openKey,
    rect: () => (sel === undefined ? null : selObject?.rectOf?.(sel) ?? null),
    reveal: () => { if (sel !== undefined) selObject?.reveal(sel); },
    /* the picture glides down when the box of a thing near the top would not fit (the lift, the other way) */
    glide: (px) => {
      if (root === null || (px === 0 && !(parseFloat(root.style.getPropertyValue('--bn-lift')) < 0))) return;
      root.style.setProperty('--bn-lift', `${-Math.round(px)}px`);
    }
  });
  /* -- the box over the lower edge (the tools, an ask, the shelf, a new group, the measurements): the chosen thing must not be covered —
   *  the object moves up as far as needed -- */
  useLayoutEffect(() => {
    if (root === null) return;
    /* a box above its thing lies on the object: the circles stay where they are, the glide is aboveBox's */
    if (above) { root.style.setProperty('--bn-box-h', '0px'); return; }
    let lift = 0;
    const b = box.current;
    const was = root.style.getPropertyValue('--bn-lift');
    if (boxOpen && !above && b !== null && sel !== undefined) {
      const x = bench.objects.get(sel.object);
      let r: ReturnType<NonNullable<BenchObject['rectOf']>> = null;
      try { r = x?.rectOf?.(sel) ?? null; } catch { r = null; }
      const work = root.getBoundingClientRect();
      /* where the box stands when it has risen (its rise animation moves it a little; the measure must not follow that) */
      const top = (b.offsetParent?.getBoundingClientRect().top ?? 0) + b.offsetTop;
      if (r !== null) {
        /* the rectangle is measured on the screen, with the lift already in it: take it out, or the next render undoes the lift */
        const y = r.y + (parseFloat(was) || 0);
        const over = y + r.h + 8 - top;
        /* never so far that the thing goes out at the top */
        if (over > 0) lift = Math.max(0, Math.min(over, y - work.top - 8));
      } else if (x !== undefined) {
        window.requestAnimationFrame(() => { try { x.reveal(sel); } catch { /* gone */ } });
      }
    }
    const now = `${Math.round(lift)}px`;
    if (was !== now) root.style.setProperty('--bn-lift', now);
    /* a box above its thing lies on the object: the circles stay where they are */
    const bh = boxOpen && !above && b !== null ? b.offsetHeight : 0;
    root.style.setProperty('--bn-box-h', `${bh}px`);
  });

  /* -- the message line: danger from an object > what the tool needs now > what was just done > the calm sentence of the state -- */
  let danger: string | null = null;
  let notice: string | null = null;
  for (const x of shownObjects) {
    try {
      const n = x.notice?.() ?? null;
      if (n !== null && n.danger && danger === null) danger = n.text;
      else if (n !== null && !n.danger && notice === null && n.text !== '') notice = n.text;
    } catch { /* none */ }
  }
  /* what the tool (or the object, for the tool) needs now */
  const needs = notice ?? (bench.waitingSecond ? t('bench.say.second') : asking?.ask.place === true ? t('bench.say.place') : null);
  const heldName = bench.held?.label ?? '';
  /* 2026-12-25 — an object may say how the tool in the hand is used on it (a text: drag from the first word to the last) */
  let toolLine: string | null = null;
  if (mode === 'tool') for (const x of shownObjects) { try { toolLine = x.toolLine?.() ?? null; } catch { toolLine = null; } if (toolLine !== null) break; }
  const calmLine = mode === 'hand' ? (calm ?? t('bench.line.hand'))
    : mode === 'box' ? (riseShown ? '' : t('bench.line.box'))
      : mode === 'tool' ? toolLine ?? t('bench.line.tool', { name: heldName || (asking?.tool.label ?? '') })
        : mode === 'pick' ? (props?.chip ?? '') : '';
  const text = danger !== null ? t('bench.line.danger', { text: danger }) : needs ?? fresh?.text ?? calmLine;
  const tone = danger !== null ? 'danger' : fresh?.tone ?? '';
  const wayWord = mode === 'tool' ? t('bench.way.putAway') : t('bench.way.close');
  /* the way out stands in the same place in every state but Hand: a message's action (Tasks, Redo) is offered only in Hand */
  const action: { label: string; run: () => void; way: boolean } | null = mode === 'box' || mode === 'pick' || mode === 'tool'
    ? { label: wayWord, run: bench.wayOut, way: true }
    : fresh?.action !== undefined && danger === null && mode === 'hand' ? { label: fresh.action.label, run: fresh.action.run, way: false }
      : mode === 'hand' && calmAction !== null ? { label: calmAction.label, run: calmAction.run, way: false } : null;

  /* -- the corners each object is told: one object all four; two share them by where they lie -- */
  const beside = size.width > size.height;
  const tl = tasks !== null ? CORNER_TL : NONE;
  /* the top right of each pane is its own row (measurements, zoom, shelf, ×): the pane adds it */
  const cornersOf = (slot: 0 | 1, two: boolean): BenchCorners => {
    if (!two) return { tl, tr: NONE, bl: CORNER_BL, br: CORNER_BR };
    if (beside) return slot === 0 ? { tl, tr: NONE, bl: CORNER_BL, br: NONE } : { tl: NONE, tr: NONE, bl: NONE, br: CORNER_BR };
    return slot === 0 ? { tl, tr: NONE, bl: NONE, br: NONE } : { tl: NONE, tr: NONE, bl: CORNER_BL, br: CORNER_BR };
  };
  const first = shownObjects[0];
  const second = shownObjects[1] ?? null;
  const pane = (x: BenchObject, slot: 0 | 1) => <ObjectPane key={x.id} bench={bench} object={x} slot={slot} corners={cornersOf(slot, second !== null)} />;

  /* -- the tool circle: the box; holding a tool it shows that tool; one usable tool is taken (and put away) at once -- */
  const held = bench.held;
  const toolLabel = held === null ? t('bench.tools.open') : t('bench.tools.change', { name: held.label });
  const runs = shownObjects.filter((x) => x.runs);
  const tasksOpen = mode === 'tasks' && tasks !== null;
  const taskPanel = panel?.kind === 'tasks' ? panel : null;

  return (
    <div ref={rootRef} className={`bn is-${layout}${keyboard > 0 ? ' is-typing' : ''}${dock > 0 ? ' is-docked' : ''}${withCalc ? ' is-calc' : ''}${boxOpen ? ' has-box' : ''}`}
      role="region" aria-label={label ?? t('bench.label')} data-bn-layout={layout} data-bn-mode={mode} data-bn-panel={panel?.kind ?? ''}
      data-bn-holding={bench.handOn !== null || undefined} data-bn-calc={withCalc || undefined}>
      <div ref={setWork} className="bn-work" data-bn-work="">
        <div className="bn-lift">
          {first !== undefined && <Split beside={beside} share={bench.split} onShare={bench.setSplit} first={pane(first, 0)} second={second === null ? null : pane(second, 1)} />}
        </div>
        {tasks !== null && <TaskRing model={tasks} open={tasksOpen} onToggle={() => bench.openPanel(tasksOpen ? null : { kind: 'tasks' })} />}
        {!tasksOpen && (
          <div className="bn-low-left" data-bn-low-left="">
            {bench.canUndo && (
              <button type="button" className="bn-circle is-undo" onClick={bench.undo} aria-label={t('bench.undo')} title={t('bench.undo')} aria-keyshortcuts="Control+Z" data-bn-undo="">
                <Icon name="undo" />
              </button>
            )}
            {runs.map((x) => {
              const on = bench.running.has(x.id);
              const word = on ? t('bench.run.pause') : t('bench.run.start');
              return (
                <button key={x.id} type="button" className={`bn-circle is-run${on ? ' is-on' : ''}`} onClick={() => bench.toggleRun(x.id)} aria-pressed={on}
                  aria-label={runs.length > 1 ? `${word}: ${x.name}` : word} title={word} data-bn-run={x.id}>
                  <Icon name={on ? 'pause' : 'play'} />
                </button>
              );
            })}
          </div>
        )}
        {!tasksOpen && (
          <button type="button" className={`bn-toolc${held !== null ? ' is-held' : ''}${panel?.kind === 'box' ? ' is-open' : ''}`} onClick={bench.tapTools}
            aria-label={toolLabel} title={toolLabel} aria-expanded={panel?.kind === 'box'} aria-keyshortcuts="/" data-bn-toolc={held?.held.tool ?? ''}>
            {held === null ? <Icon name="tools" /> : held.group !== null ? <Swatch color={held.color} letter={held.letter} /> : <Icon name={iconOf(held.tool.icon)} />}
          </button>
        )}
        <PulseRing bench={bench} />
        {(boxOpen || boxHeld) && (above ? (
          <div ref={boxRef} className="bn-box wk-above" role="dialog" aria-modal="false" aria-label={props?.chip || t('bench.props.chosen')} hidden={!boxOpen}
            data-bn-box={boxKind} data-bn-above="" onPointerDown={aboveHands.onPointerDown}>
            <div key={openKey} className="wk-above-box mo-above"><div ref={aboveBody} className="bn-above-body">{boxBody}</div></div>
          </div>
        ) : (
          <div ref={boxRef} className="bn-box mo-menu" hidden={!boxOpen} data-bn-box={riseShown ? 'rise' : boxKind}>
            {boxBody}
          </div>
        ))}
        {rise !== null && <div className="bn-rise mo-menu" data-bn-rise="" hidden={!riseShown || mode === 'tasks'}>{rise.node}</div>}
        {tasksOpen && tasks !== null && taskPanel !== null && (
          <div className="bn-cover" data-bn-cover="">
            <TaskPanel model={tasks} view={taskPanel.view ?? 'list'} unfold={taskPanel.unfold ?? null} material={taskPanel.material ?? null}
              onView={(v) => bench.openPanel({ ...taskPanel, view: v })} onUnfold={(id) => bench.openPanel({ ...taskPanel, view: 'list', unfold: id })}
              onMaterial={(id) => bench.openPanel({ ...taskPanel, view: 'materials', material: id })} />
          </div>
        )}
      </div>
      <div className={`bn-line${tone === '' ? '' : ` is-${tone}`}`} data-bn-line={mode}>
        {tasksOpen ? (
          <button type="button" className="bn-line-back" onClick={bench.wayOut} data-bn-way="">
            <Icon name="prev" /><span>{t('bench.way.back')}</span>
          </button>
        ) : (
          <>
            <span className="bn-line-mode" data-bn-line-mode={mode}><Icon name={MODE_ICON[mode]} /><span className="bn-line-mode-word">{t(`bench.mode.${mode}`)}</span></span>
            <p className="bn-line-text" role="status" data-bn-say={fresh !== null ? '' : undefined}>{text}</p>
            {calc !== undefined && calc !== null && <span className="bn-line-calc">{calc}</span>}
            {action !== null && (
              <button type="button" className={`bn-line-act${action.way ? ' is-way' : ''}`} onClick={action.run} data-bn-way={action.way ? '' : undefined} data-bn-line-act="">
                {action.label}
              </button>
            )}
          </>
        )}
      </div>
      <div className="bn-live" aria-live="polite" role="log">{bench.message?.text ?? ''}</div>
    </div>
  );
}

/** The measurements in the box: the object's own view (table and diagram), else the values as a table. */
function MeasureBox({ bench, id }: { readonly bench: BenchController; readonly id: string }) {
  const t = useT();
  const [ref, size] = useSize<HTMLDivElement>();
  const x = bench.objects.get(id);
  if (x === undefined) return null;
  let m: readonly MeasureValue[] = [];
  try { m = x.measures?.() ?? []; } catch { m = []; }
  const View = x.MeasureView;
  return (
    <section className="bn-measure-box" aria-label={t('bench.measure.title', { name: x.name })} data-bn-measure-box={id}>
      <div className="bn-box-head"><span className="bn-box-title">{t('bench.measure.title', { name: x.name })}</span></div>
      <div ref={ref} className="bn-measure-body">
        {View !== undefined ? (size.width > 0 && <View object={x} size={size} />) : (
          <dl className="bn-values" aria-label={t('bench.measure.table')}>
            {m.map((v) => <div key={v.id} className="bn-value"><dt>{v.label}</dt><dd>{v.value}</dd></div>)}
          </dl>
        )}
      </div>
    </section>
  );
}

/** "Show on the bench": the place pulses once (where the object says it stands). */
function PulseRing({ bench }: { readonly bench: BenchController }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const p = bench.pulse;
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (p === null) return undefined;
    setShown(p.n);
    const timer = window.setTimeout(() => setShown(null), 1600);
    return () => window.clearTimeout(timer);
  }, [p?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null || p === null) return;
    const x = bench.objects.get(p.at.object);
    let r: ReturnType<NonNullable<BenchObject['rectOf']>> = null;
    /* after the object laid itself out and scrolled to it */
    try { r = x?.rectOf?.(p.at) ?? null; } catch { r = null; }
    const host = el.parentElement?.getBoundingClientRect();
    if (r === null || host === undefined) { el.hidden = true; return; }
    el.hidden = false;
    el.style.setProperty('--bn-px', `${Math.round(r.x - host.left - 6)}px`);
    el.style.setProperty('--bn-py', `${Math.round(r.y - host.top - 6)}px`);
    el.style.setProperty('--bn-pw', `${Math.round(r.w + 12)}px`);
    el.style.setProperty('--bn-ph', `${Math.round(r.h + 12)}px`);
  });
  if (p === null || shown !== p.n) return null;
  return <span ref={ref} key={p.n} className="bn-pulse" aria-hidden="true" data-bn-pulse="" />;
}

/** 2026-12-26 — − and + of an object that zooms smoothly (a text). */
function ZoomPair({ zooms }: { readonly zooms: ObjectZoom }) {
  const t = useT();
  const now = () => (zooms.can(-1) ? 1 : 0) + (zooms.can(1) ? 2 : 0);
  const can = useSyncExternalStore(zooms.subscribe, now, now);
  return (
    <span className="bn-zoom-pair">
      <button type="button" onClick={() => zooms.by(-1)} disabled={(can & 1) === 0} aria-label={t('bench.zoom.out')} title={t('bench.zoom.out')} data-bn-zoom-by="-1"><Icon name="minus" /></button>
      <button type="button" onClick={() => zooms.by(1)} disabled={(can & 2) === 0} aria-label={t('bench.zoom.in')} title={t('bench.zoom.in')} data-bn-zoom-by="1"><Icon name="plus" /></button>
    </span>
  );
}

/** One object; it fills its place, scrolls and zooms by itself. A second object has its × in its own corner, and the zoom stands small. */
function ObjectPane({ bench, object, slot, corners }: { readonly bench: BenchController; readonly object: BenchObject; readonly slot: 0 | 1; readonly corners: BenchCorners }) {
  const t = useT();
  const [areaRef, size] = useSize<HTMLDivElement>();
  const view = bench.viewOf(object.id);
  /* the tool on the object: the one held, or the one asking for a place or a second thing — with what it is bound to (WB-FRAME-19) */
  const on = bench.handOn;
  const hand: HandOnObject | null = on === null ? null : { tool: on.tool, takes: on.tool.on, group: on.group, ...(on.choices === null ? {} : { choices: on.choices }) };
  const selected = useMemo(() => bench.selection.filter((a: Address) => a.object === object.id), [bench.selection, object.id]);
  const View = object.View;
  const setZoom = bench.setZoom;
  const onZoom = useCallback((level: 0 | 1 | 2) => setZoom(object.id, level), [setZoom, object.id]);
  const zoomWord = t(`bench.zoom.level${view.zoom}`);
  let measures: readonly MeasureValue[] = [];
  try { measures = object.measures?.() ?? []; } catch { measures = []; }
  const shownMeasures = measures.slice(0, Math.max(1, bench.kits.defaults.measuresShown ?? 3));
  const [rowRef, row] = useSize<HTMLSpanElement>();
  const told = useMemo<BenchCorners>(() => ({ ...corners, tr: row.width > 0 ? { w: row.width + 12, h: row.height + 12 } : corners.tr }),
    [corners.tl.w, corners.tl.h, corners.bl.w, corners.bl.h, corners.br.w, corners.br.h, corners.tr.w, corners.tr.h, row.width, row.height]); // eslint-disable-line react-hooks/exhaustive-deps
  const measureOpen = bench.panel?.kind === 'measure' && bench.panel.object === object.id;
  return (
    <div className="bn-object" data-bn-object={object.id}>
      <div ref={areaRef} className="bn-area" data-bn-area={object.id}>
        {size.width > 0 && (
          <View object={object} view={view} hand={hand} selected={selected} locked={false}
            onApply={bench.onApply} onSelect={bench.onSelect} onSecond={bench.onSecond} onFollow={bench.onFollow} onDirect={bench.onDirect} onAsk={bench.onAsk}
            onZoom={onZoom} size={size} corners={told} />
        )}
      </div>
      <span ref={rowRef} className="bn-pane-chips">
        {shownMeasures.length > 0 && (
          <button type="button" className="bn-measures" onClick={() => bench.openPanel(measureOpen ? null : { kind: 'measure', object: object.id })}
            aria-label={t('bench.measure.more', { name: object.name })} aria-expanded={measureOpen} data-bn-measures={object.id}>
            {shownMeasures.map((v) => (
              <span key={v.id} className="bn-measure" data-bn-measure={v.id}><span className="bn-measure-label">{v.label}</span> <span className="bn-measure-value">{v.value}</span></span>
            ))}
          </button>
        )}
        {object.zooms !== undefined ? <ZoomPair zooms={object.zooms} /> : (
          <button type="button" className="bn-chip-s" onClick={() => bench.setZoom(object.id, ((view.zoom + 1) % 3) as 0 | 1 | 2)}
            aria-label={t('bench.zoom.label', { level: zoomWord })} title={t('bench.zoom.label', { level: zoomWord })} data-bn-zoom={view.zoom}>
            <span className="bn-zoom-dots" aria-hidden="true">{[0, 1, 2].map((z) => <span key={z} className={`bn-zoom-dot${z <= view.zoom ? ' is-on' : ''}`} />)}</span>
          </button>
        )}
        {(slot === 1 || bench.objects.size > 1) && (
          <button type="button" className="bn-chip-s" onClick={() => bench.openPanel(bench.panel?.kind === 'shelf' ? null : { kind: 'shelf', slot })}
            aria-expanded={bench.panel?.kind === 'shelf'} aria-label={t('bench.shelf.of', { name: object.name })} title={t('bench.shelf.of', { name: object.name })} data-bn-name={object.id}>
            <KitIcon name="book" />
          </button>
        )}
        {slot === 1 && (
          <button type="button" className="bn-chip-s" onClick={bench.closeSecond} aria-label={t('bench.shelf.putBack', { name: object.name })} title={t('bench.shelf.putBack', { name: object.name })} data-bn-close-second="">
            <Icon name="x" />
          </button>
        )}
      </span>
    </div>
  );
}

export default Workbench;
