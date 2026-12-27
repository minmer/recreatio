/**
 * 2026-12-22 — THE ONE LINK BETWEEN A FIELD AND THE CALCULATOR (WORKBENCH-ORDER.md §10.7). Every place where a number is entered —
 * a question of form `number` (`CardFace.tsx`), a gap whose answer is a number (`GapAnswer.tsx`), the answer slots of a lesson, a number
 * field on the bench — calls `useCalcField`; nothing else connects a field with the strip.
 *
 * <code>
 *   CalcScope     what a host writes: `calculator` of a task, a laboratory, a worksheet, the settings of a base (by LEVEL — the nearest
 *                 wins, `calcRule.ts`), the strip it keeps (`lab:<worksheet>`, `session:<base>`) and where its key sets are found
 *   CalcKeeper    the learner whose progress keeps the strip (without one: this device); the innermost keeper mounted counts
 *   useCalcField  the button "Calculator" beside the field, the field as a drop target, the link to a line, the way kept at checking
 *   CalcButton    the same button without a field of its own (package FRAME: the right end of the task line)
 *   CalcDockSlot  the stage's fixed place for what belongs to the learner (W15): the calculator is drawn there while it exists;
 *                 `column` (2026-12-27): it takes the place of a scene (the arena), beside or above the question
 *   useCalcDrop   anything else that takes a result (the notebook, a value of a part on the bench)
 *   CalcValue     a number from the task's data, a part, an earlier answer — tapped or dragged into the calculator
 *   CalcWay       the lines that led to an answer, beside its solution
 * </code>
 *
 * 2026-12-27 (owner) — ONE INPUT, ONE KEYBOARD: the field on the card is the only answer field and "Check" on the card the only check.
 * While the calculator is open its own keys write into the field that has the cursor (digits, the decimal sign, minus, ⌫, ↵ = check)
 * and the field asks the system for no keyboard (`inputmode="none"`); closed, or with its keys folded away, the system's number keys
 * come as ever. A field that needs letters closes the calculator on a touch screen. Only a value asked on the bench, whose own row
 * folds away, still has its answer slot in the calculator (`slot`).
 */

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DndContext, DragOverlay, useDraggable } from '@dnd-kit/core';

import { useT } from '../../core/i18n';
import { stageDockSlot, stageEntries, subscribeStage } from '../../ui/stage/stageStore';
import type { Learner } from '../learn';
import { CalcIcon, useCalcDragEvents, useCalcHub, useCalcSensors } from './calcBits';
import { calcHub, calcShown, type CalcDropHandler, type CalcFieldReg } from './calcHub';
import { fmtValue, lineMark, type CalcLang } from './calcModel';
import { decideCalc, type CalcDecision, type CalcLayer, type CalcLevel, type KeySetLookup } from './calcRule';
import { deviceCalc, learnerCalc, shownCalc } from './calcStore';
import { CalcDock } from './Calculator';
import './calc.css';

/* -- what hosts write ----------------------------------------------------------------------------------------------------------- */

interface ScopeLayer extends CalcLayer {
  readonly strip?: string;
  readonly keySets?: KeySetLookup;
}

const ScopeContext = createContext<readonly ScopeLayer[]>([]);

/**
 * A HOST SAYS WHAT IT WRITES: the `calculator` of its level as written (true / false / a key set / { keys, also, constants }), the strip
 * it keeps (one per laboratory: `lab:<worksheet id>`; outside a laboratory the session's), where the world's key sets are found.
 */
export function CalcScope({ level, calculator, strip, keySets, children }: { level: CalcLevel; calculator?: unknown; strip?: string; keySets?: KeySetLookup; children: ReactNode }) {
  const outer = useContext(ScopeContext);
  const layers = useMemo<readonly ScopeLayer[]>(() => [{ level, calculator, ...(strip === undefined ? {} : { strip }), ...(keySets === undefined ? {} : { keySets }) }, ...outer], [level, calculator, strip, keySets, outer]);
  return <ScopeContext.Provider value={layers}>{children}</ScopeContext.Provider>;
}

const RANK: Readonly<Record<CalcLevel, number>> = { question: 0, task: 1, lab: 2, worksheet: 3, base: 4 };

/** The strip of the nearest level that names one (a laboratory before the session); else the session of this page. */
const stripOf = (layers: readonly ScopeLayer[]): string =>
  [...layers].map((l, i) => ({ l, i })).filter((x) => x.l.strip !== undefined).sort((a, b) => RANK[a.l.level] - RANK[b.l.level] || a.i - b.i)[0]?.l.strip ?? 'session';

const lookupOf = (layers: readonly ScopeLayer[]): KeySetLookup | undefined => layers.find((l) => l.keySets !== undefined)?.keySets;

/** What a keeper tells the keepers inside it: how many keepers are around them, and whether it shows to others. */
export interface KeeperAround {
  readonly depth: number;
  readonly shown: boolean;
}

const KeeperContext = createContext<KeeperAround>({ depth: 0, shown: false });

/**
 * 2026-12-23 (WB-CALC-18/19) — WHICH STORE A KEEPER PUTS IN: the learner's progress; without a learner this device — apart from the
 * person's own strips when it shows to others (a class, a preview), and so does a learner-less keeper inside one that shows to others
 * (the FlowPlayer's own keeper inside its `BenchKeeper`). One level deeper than the keeper around it: the innermost counts.
 */
export function keeperOf(around: KeeperAround, learner: unknown, shown: boolean): KeeperAround & { readonly kind: 'learner' | 'device' | 'shown' } {
  const show = shown || (learner === null && around.shown);
  return { depth: around.depth + 1, shown: show, kind: show ? 'shown' : learner === null ? 'device' : 'learner' };
}

/** The learner whose progress keeps the strips inside (without one: this device; `shown` to others: this device, apart from the own strips). */
export function CalcKeeper({ learner, who, shown = false, children }: { learner: Learner | null; who: string; shown?: boolean; children: ReactNode }) {
  const around = useContext(KeeperContext);
  const k = keeperOf(around, learner, shown);
  const inside = useMemo<KeeperAround>(() => ({ depth: k.depth, shown: k.shown }), [k.depth, k.shown]);
  useEffect(() => calcHub.useStore(k.kind === 'shown' ? shownCalc(who) : k.kind === 'device' || learner === null ? deviceCalc(who) : learnerCalc(learner, who), k.depth),
    [learner, who, k.kind, k.depth]);
  useEffect(() => {
    const out = () => calcHub.flush();
    const hidden = () => { if (document.visibilityState === 'hidden') out(); };
    window.addEventListener('pagehide', out);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', out); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  return <KeeperContext.Provider value={inside}>{children}</KeeperContext.Provider>;
}

/* -- the dock: drawn once ------------------------------------------------------------------------------------------------------- */

/**
 * The registrant that draws the dock does so here: at the end of the page — or, 2026-12-23 (W15), while a stage is open and no host
 * gave it a slot (a worksheet, an episode, a contest or a class opened full screen from a page module), in the stage's own dock below
 * every place, so the stage never covers it.
 */
function DockHere({ id }: { id: string }) {
  const v = useCalcHub();
  const staged = useSyncExternalStore(subscribeStage, stageEntries, stageEntries).length > 0;
  if (v.owner !== id) return null;
  const slot = staged ? stageDockSlot() : null;
  return slot === null ? createPortal(<CalcDock />, document.body) : createPortal(<div className="calc-slot" data-calc-slot=""><CalcDock inSlot /></div>, slot);
}

/** W15 — the stage's fixed place for what belongs to the learner: while it is there, the calculator is drawn in it. `column`: in the
 *  place of a scene — everything one under another, as high as that place. */
export function CalcDockSlot({ column = false }: { column?: boolean }) {
  const id = `slot-${useId()}`;
  const v = useCalcHub();
  useEffect(() => calcHub.slot(id), [id]);
  return v.owner === id ? <div className="calc-slot" data-calc-slot=""><CalcDock inSlot column={column} /></div> : null;
}

/* -- a field -------------------------------------------------------------------------------------------------------------------- */

export interface CalcFieldOptions {
  /** The question's key (its lines and its way). */
  readonly key: string;
  /** Its name for the thin line between the calculations. */
  readonly name: string;
  /** The question's own `calculator` as written. */
  readonly own?: unknown;
  /** A number is asked for here. */
  readonly asks: boolean;
  readonly lang: CalcLang;
  /** The text in the field, and how the calculator writes it. */
  readonly text: string;
  readonly setText: (text: string) => void;
  /** Checked (or sent): what it shows is fixed. */
  readonly locked: boolean;
  readonly unit?: string;
  /** Checks the answer (Enter in the answer slot). */
  readonly submit?: () => void;
  /** 2026-12-23 — what the answer slot's action says, when it is not "Check" (a value on the bench: "Set", as its own row says). */
  readonly submitLabel?: string;
  /** Draw the button "Calculator" (default: yes); a field of several (gaps) leaves it to one of them. */
  readonly button?: boolean;
  /** A field with no answer slot (a task's button on the bench). */
  readonly bare?: boolean;
  /** 2026-12-27 — its own row folds away while the calculator is open (the bench): the calculator draws its answer slot. */
  readonly slot?: boolean;
}

export interface CalcField {
  /** The calculator is there for this field. */
  readonly on: boolean;
  readonly decision: CalcDecision;
  /** The button (null: none here). */
  readonly button: ReactNode;
  /** Spread on the input: a drop target, and the field is served when it is focused. */
  readonly input: { readonly 'data-calc-drop'?: 'field'; readonly 'data-field'?: string; readonly onFocus?: () => void; readonly inputMode?: 'none'; readonly 'data-calc-cursor'?: '' };
  /** The learner typed: the link to a line is cut. */
  readonly cut: () => void;
  /** Linked to a line now (its number) — or null. */
  readonly linked: number | null;
}

/** The nearest ancestor that scrolls (a place's body on the stage), else null (the page itself). */
function scrollerOf(el: Element): HTMLElement | null {
  for (let e = el.parentElement; e !== null && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) return e;
  }
  return null;
}

/**
 * 2026-12-23 (Z6, seen in the running app) — a field just checked while the calculator is open: its card's "Next" (`data-card-next`)
 * and verdict (`data-verdict`) are brought into what can be seen — above the strip lying over the page's bottom (a run in a page), or
 * into the place's body that shrank above the strip (a place of the stage). The "Next" first: it never goes under the bar held at the
 * top; the verdict comes as far as there is room.
 */
function revealChecked(el: Element | null): void {
  if (el === null) return;
  const card = el.closest('[data-card]') ?? el.parentElement ?? el;
  const shown = [card.querySelector('[data-card-next]'), card.querySelector('[data-verdict]')].flatMap((e) => (e === null ? [] : [e.getBoundingClientRect()]));
  if (shown.length === 0) return;
  const gap = 8;
  const doc = document.documentElement;
  const box = scrollerOf(card);
  let floor: number, ceil: number;
  if (box === null) {
    const dock = doc.hasAttribute('data-calc-open') ? Number.parseFloat(getComputedStyle(doc).getPropertyValue('--calc-dock-h')) || 0 : 0;
    const bar = document.querySelector('.wk-bar')?.getBoundingClientRect();
    floor = window.innerHeight - dock - gap;
    ceil = (bar !== undefined && bar.top <= 1 ? bar.bottom : 0) + gap;
  } else {
    const r = box.getBoundingClientRect();
    floor = Math.min(r.bottom, window.innerHeight) - gap;
    ceil = Math.max(r.top, 0) + gap;
  }
  const low = Math.max(...shown.map((r) => r.bottom));
  const high = Math.min(...shown.map((r) => r.top));
  const by = Math.min(low - floor, Math.max(0, high - ceil));
  if (by > 0) (box ?? window).scrollBy({ top: by });
}

/** The button with the dock beside it (drawn by whichever registrant owns it now). */
function withDock(button: ReactNode, id: string): ReactNode {
  return (
    <>
      {button}
      <DockHere id={id} />
    </>
  );
}

export function useCalcField(o: CalcFieldOptions): CalcField {
  const layers = useContext(ScopeContext);
  const id = `f-${useId()}`;
  const lookup = lookupOf(layers);
  const decision = useMemo(() => decideCalc([{ level: 'question', calculator: o.own }, ...layers], o.asks, lookup), [o.own, layers, o.asks, lookup]);
  const scope = stripOf(layers);
  const setText = useRef(o.setText);
  setText.current = o.setText;
  const submit = useRef(o.submit);
  submit.current = o.submit;
  const reg: CalcFieldReg = {
    id, key: o.key, name: o.name, keys: decision.keys, scope, lang: o.lang, text: o.text, locked: o.locked, unit: o.unit ?? '',
    setText: (s) => setText.current(s), submit: o.submit === undefined ? null : () => submit.current?.(), submitLabel: o.submitLabel, bare: o.bare === true,
    ...(o.slot === true ? { slot: true } : {})
  };
  const latest = useRef(reg);
  latest.current = reg;
  const on = decision.on;
  useLayoutEffect(() => (on ? calcHub.register(latest.current) : undefined), [on, id]);
  useLayoutEffect(() => { if (on) calcHub.update(reg); });
  const v = useCalcHub();
  const t = useT();
  const linkedTo = v.links.get(id);
  const linked = linkedTo === undefined ? null : v.strip.lines.findIndex((l) => l.id === linkedTo) + 1;
  const cut = useCallback(() => calcHub.cut(id), [id]);
  const shown = on && o.button !== false;
  const openNow = v.open && v.active?.id === id;
  /* 2026-12-23 (Z6) — checked with the calculator open: the verdict and "Next" are brought into view above it (never under it) */
  const wasLocked = useRef(o.locked);
  const dockOpen = v.open;
  useEffect(() => {
    const was = wasLocked.current;
    wasLocked.current = o.locked;
    if (!on || was || !o.locked || !dockOpen) return undefined;
    const timer = window.setTimeout(() => revealChecked(document.querySelector(`[data-field="${CSS.escape(id)}"]`)), 120);
    return () => window.clearTimeout(timer);
  }, [o.locked]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it turns checked
  const button = shown ? (
    <button type="button" className={`calc-open${openNow ? ' is-on' : ''}`} data-calc-open="" aria-pressed={openNow}
      title={t('calculator.open')} aria-label={t('calculator.open')}
      onClick={() => (openNow ? calcHub.close() : calcHub.open(id))}>
      <CalcIcon /><span className="calc-open-word">{t('calculator.button')}</span>
    </button>
  ) : null;
  /* 2026-12-27 — the calculator's keys are the keyboard of this field while they show; the ring stays on it although a key was tapped */
  const own = o.slot !== true && calcShown(v);
  const keys = own && v.keysShown && o.asks && !o.locked;
  const focused = () => {
    calcHub.activate(id);
    if (!own) return;
    if (o.asks || !v.keysShown || !window.matchMedia('(pointer: coarse)').matches) calcHub.cursorTo('answer');
    else calcHub.close(); /* words: the system's keyboard alone */
  };
  return {
    on, decision, linked, cut,
    button: on ? withDock(button, id) : null,
    input: on ? { 'data-calc-drop': 'field', 'data-field': id, onFocus: focused, ...(keys ? { inputMode: 'none' as const } : {}), ...(own && openNow && v.cursorIn === 'answer' && !o.locked ? { 'data-calc-cursor': '' as const } : {}) } : {}
  };
}

/**
 * THE BUTTON WITHOUT A FIELD — package FRAME puts it at the right end of the bench's task line: the task's `calculator` as written
 * (with the scope of its laboratory around it), whether the task asks for a number, its name and key.
 */
export function CalcButton({ own, asks, name, qkey }: { own?: unknown; asks: boolean; name: string; qkey: string }) {
  const t = useT();
  const f = useCalcField({ key: qkey, name, own, asks, lang: t.lang, text: '', setText: () => undefined, locked: false, bare: true });
  return <>{f.button}</>;
}

/* -- targets and sources outside ----------------------------------------------------------------------------------------------- */

/**
 * ANYTHING ELSE THAT TAKES A RESULT (the notebook, a value of a part on the bench): the element is lit while a result is dragged, and
 * `onDrop` gets the number, how it is shown, and the line it came from. Returns the props to spread on the element.
 */
export function useCalcDrop(ref: RefObject<Element | null>, onDrop: CalcDropHandler): { readonly 'data-calc-drop': 'ext' } {
  const handler = useRef(onDrop);
  handler.current = onDrop;
  useEffect(() => {
    const el = ref.current;
    if (el === null) return undefined;
    return calcHub.external(el, (v, text, line) => handler.current(v, text, line));
  }, [ref]);
  return { 'data-calc-drop': 'ext' };
}

function ValueChip({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id });
  return <span ref={setNodeRef} className={`calc-source${isDragging ? ' is-lifted' : ''}`} {...listeners} {...attributes} role="button">{children}</span>;
}

/**
 * A NUMBER FROM ELSEWHERE (the given data of a task, the notebook, a part, an earlier answer): a tap puts it where the calculator's
 * cursor is (and opens it), a drag puts it where it is dropped.
 */
export function CalcValue({ value, unit, children }: { value: number; unit?: string; children?: ReactNode }) {
  const t = useT();
  const v = useCalcHub();
  const id = `v-${useId()}`;
  const sensors = useCalcSensors();
  const events = useCalcDragEvents(() => ({ value }));
  const shown = children ?? `${fmtValue(value, t.lang)}${unit === undefined || unit === '' ? '' : ` ${unit}`}`;
  if (v.active === null) return <span className="calc-value">{shown}</span>;
  return (
    <DndContext sensors={sensors} {...events}>
      <span className="calc-value is-live" onClick={() => { calcHub.open(); calcHub.tap({ value }); }} title={t('calculator.takeValue')}>
        <ValueChip id={id}>{shown}</ValueChip>
      </span>
      <DragOverlay dropAnimation={null} className="calc-overlay"><span className="calc-chip is-lifted">{shown}</span></DragOverlay>
    </DndContext>
  );
}

/** THE WAY BESIDE THE SOLUTION: the lines that led to the answer of this question (each of its gaps: `<key>#<n>`), as they were when it was checked. */
export function CalcWay({ qkey }: { qkey: string }) {
  const t = useT();
  const v = useCalcHub();
  const ways = Object.entries(v.strip.ways).filter(([k, w]) => (k === qkey || k.startsWith(`${qkey}#`)) && w.lines.length > 0).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  if (ways.length === 0) return null;
  return (
    <>
      {ways.map(([k, way]) => (
        <div key={k} className="calc-way" data-calc-way={k}>
          <span className="calc-way-head">{t('calculator.way', { n: lineMark(way.n) })}</span>
          <ol className="calc-way-lines">
            {way.lines.map((l) => (
              <li key={l.n} data-calc-way-line={l.n}><span className="calc-n">{lineMark(l.n)}</span> {l.shown} = <strong>{l.value === null ? (l.error ?? '–') : fmtValue(l.value, t.lang)}</strong></li>
            ))}
          </ol>
        </div>
      ))}
    </>
  );
}
