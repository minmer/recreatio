/**
 * 2026-12-24 (MOTION-ORDER M7, M9) — WHERE CONTENT IS AWAITED, A PLACEHOLDER OF ITS SHAPE STANDS, and the content fades in over it.
 *
 * <code>
 *   < 200 ms    nothing to see: the placeholder lies there invisible (it already holds the room), the content comes without a movement
 *   ≥ 200 ms    the placeholder shows (`<Loading shape=…>`); once shown it stays at least 300 ms
 *   then        the content fades in over it (180 ms, `.mo-swap > .is-real`), the placeholder fades out (`.is-gone`) in the same grid
 *               cell — nothing below moves when both have the same height (`keep`: the cell keeps at least the placeholder's height)
 * </code>
 * Two ways in:
 * <code>
 *   <Swap ready={rows !== null} placeholder={<Loading shape="list" rows={n} />}>{rows !== null && <List rows={rows} />}</Swap>
 *   <Swap placeholder={<Loading shape="lab" />}><LazyPart /></Swap>   with `later(load, <SwapPending />)`: the lazy part's
 *                                                                   fallback tells the Swap that it waits
 *   lazyShaped(load, name, <Loading shape="lab" />)                 a lazy part that must stand bare (no box around it)
 * </code>
 * `name`: when what is awaited moves to another place in the tree (first the screen's own data, then its lazy part), the placeholder
 * of the same name goes on there — it does not vanish for another 200 ms.
 * "Animacje" off: --mo-change is 0 — the content stands at once. Reduced: the fade stays (it only fades).
 *
 * M9 — THE NEXT QUESTION: `<NextQuestion is={…}>` around a question (keyed by the question, so the old one is gone at once) fades the new
 * one in and lifts it 6 px (`.mo-next`); never the first question of a screen (nothing moves when a page is first shown). A part that
 * draws the question elsewhere (the laboratory's stage, a portal) reads `useNextQuestion()` and puts `.mo-next` on its own root.
 */

import { createContext, createElement, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';

/** The order's times (M7). */
export const SWAP_SHOW_AFTER = 200;
export const SWAP_KEEP = 300;

/**
 * `direct`: ready before the placeholder showed (no fade) · `hidden`: waiting, the placeholder invisible · `shown`: the placeholder ·
 * `holding`: ready, the placeholder still keeps its 300 ms · `leaving`: the content fades in, the placeholder out · `real`: the content.
 */
export type SwapPhase = 'direct' | 'hidden' | 'shown' | 'holding' | 'leaving' | 'real';

/** How long `.is-gone` fades (`--mo-change`; 0 with "Animacje" off). */
function changeMs(): number {
  if (typeof document === 'undefined') return 0;
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--mo-change').trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  return raw.endsWith('ms') ? n : raw.endsWith('s') ? n * 1000 : n;
}

/*
  A placeholder HANDED ON: when what is awaited moves to another place in the tree (a screen's own loading step, then its lazy part), the
  next Swap of the same `name` goes on where the last one stood — no second 200 ms of nothing, no second 300 ms.
*/
const handed = new Map<string, { readonly at: number; readonly since: number; readonly shownAt: number | null }>();
const HAND_ON = 400;
const handedTo = (name: string | undefined) => {
  const h = name === undefined ? undefined : handed.get(name);
  return h !== undefined && performance.now() - h.at < HAND_ON ? h : null;
};

/** The M7 times laid over "is it here yet". `name`: a placeholder of the same name that stood a moment ago goes on (see above). */
export function useSlowShow(ready: boolean, name?: string): SwapPhase {
  const [first] = useState(() => {
    const h = handedTo(name);
    /* since: -1 = from the moment the empty place is on the screen (the first layout), not from the first render */
    return { phase: (h?.shownAt != null ? 'shown' : ready ? 'direct' : 'hidden') as SwapPhase, since: h?.since ?? -1, shownAt: h?.shownAt ?? 0 };
  });
  const [phase, setPhase] = useState<SwapPhase>(first.phase);
  const now = useRef<SwapPhase>(phase);
  const since = useRef(first.since);
  const shownAt = useRef(first.shownAt);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (name !== undefined) handed.delete(name);
    return () => {
      window.clearTimeout(timer.current);
      const p = now.current;
      if (name !== undefined && p !== 'direct' && p !== 'real') handed.set(name, { at: performance.now(), since: since.current, shownAt: p === 'hidden' ? null : shownAt.current });
    };
  }, [name]);
  useLayoutEffect(() => {
    const go = (p: SwapPhase): void => { now.current = p; setPhase(p); };
    const clear = (): void => { window.clearTimeout(timer.current); timer.current = undefined; };
    const later = (ms: number, then: () => void): void => { clear(); timer.current = window.setTimeout(() => { timer.current = undefined; then(); }, ms); };
    const leave = (): void => {
      const ms = changeMs();
      if (ms <= 0) { clear(); go('real'); return; }
      go('leaving');
      later(ms, () => go('real'));
    };
    const show = (): void => { shownAt.current = performance.now(); go('shown'); };
    const wait = (fresh: boolean): void => {
      if (fresh || since.current < 0) since.current = performance.now();
      go('hidden');
      later(Math.max(0, SWAP_SHOW_AFTER - (performance.now() - since.current)), show);
    };
    const p = now.current;
    if (!ready) {
      /* the placeholder is still seen (keeping its time, or fading out): it stays */
      if (p === 'holding' || p === 'leaving') { clear(); go('shown'); return; }
      if (p === 'direct' || p === 'real') wait(true);
      else if (p === 'hidden' && timer.current === undefined) wait(false);
      return;
    }
    if (p === 'hidden') { clear(); go('direct'); return; }
    if (p === 'shown') {
      const left = SWAP_KEEP - (performance.now() - shownAt.current);
      if (left > 0) { go('holding'); later(left, leave); } else leave();
    }
  }, [ready]);
  return phase;
}

/** The fallback of a lazy part inside a `<Swap>`: while it stands, the Swap waits. Outside a Swap it shows `alone`. */
const Waiting = createContext<((delta: number) => void) | null>(null);
export function SwapPending({ alone = null }: { readonly alone?: ReactNode }) {
  const tell = useContext(Waiting);
  useLayoutEffect(() => {
    if (tell === null) return undefined;
    tell(1);
    return () => tell(-1);
  }, [tell]);
  return tell === null ? <>{alone}</> : null;
}

export function Swap({ ready = true, placeholder, children, keep = false, className, attrs, name }: {
  /** Is the content here? (A lazy part inside says it itself through `SwapPending`.) */
  readonly ready?: boolean;
  /** The shape that stands for the content (`<Loading shape=…>`). */
  readonly placeholder: ReactNode;
  readonly children?: ReactNode;
  /** The cell keeps at least the placeholder's height after the swap (a screen of one thing: a question, a laboratory). */
  readonly keep?: boolean;
  readonly className?: string;
  readonly attrs?: Readonly<Record<string, string>>;
  /** The same name on the next Swap of what is awaited (another place in the tree): its placeholder goes on there. */
  readonly name?: string;
}) {
  const [waits, setWaits] = useState(0);
  const tell = useCallback((delta: number) => setWaits((n) => n + delta), []);
  const here = ready && waits === 0;
  const phase = useSlowShow(here, name);
  const box = useRef<HTMLDivElement | null>(null);
  const held = useRef<HTMLDivElement | null>(null);
  /* `keep`: the height the placeholder had stays the least height of the cell until the content is awaited again. */
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null || !keep) return;
    if (phase === 'leaving' || phase === 'holding') { const h = held.current?.offsetHeight ?? 0; if (h > 0) el.style.minHeight = `${h}px`; }
    if (phase === 'hidden') el.style.minHeight = '';
  }, [phase, keep]);
  const withPlaceholder = phase === 'hidden' || phase === 'shown' || phase === 'holding' || phase === 'leaving';
  /*
    The content is drawn while it is awaited only when it is a lazy part (it must be drawn to arrive, and it stays drawn — hidden — until
    the placeholder had its time); otherwise from the moment it shows (so a field in it can take the focus).
  */
  const lazyPart = useRef(false);
  if (waits > 0) lazyPart.current = true;
  const drawContent = children !== undefined && children !== null && children !== false && (phase === 'direct' || phase === 'leaving' || phase === 'real' || lazyPart.current);
  const hidden = phase === 'hidden' || phase === 'shown' || phase === 'holding';
  return (
    <div ref={box} className={`mo-swap ui-swap${className === undefined ? '' : ` ${className}`}`} data-swap={phase} {...(attrs ?? {})}>
      {withPlaceholder && (
        <div ref={held} className={`ui-swap-ph${phase === 'hidden' ? ' is-wait' : ''}${phase === 'leaving' ? ' is-gone' : ''}`} aria-hidden={phase === 'hidden' || phase === 'leaving' ? true : undefined}>
          {placeholder}
        </div>
      )}
      {drawContent && (
        <Waiting.Provider value={tell}>
          <div className={`ui-swap-real${phase === 'leaving' || phase === 'real' ? ' is-real' : ''}${hidden ? ' is-held' : ''}`} aria-hidden={hidden ? true : undefined}>{children}</div>
        </Waiting.Provider>
      )}
    </div>
  );
}

/* -- A lazy part that must stand bare (CSS wants it as a direct child: `:has(> .wsb)`) ------------------------------------------------- */

/** When the placeholder of a bare lazy part became visible (per `name`), until its content came. */
const seenSince = new Map<string, number>();

/** The placeholder of a bare lazy part: it holds the room at once, is seen only after 200 ms (at once when a Swap of the same name stood). */
function SlowPlaceholder({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  const [start] = useState(() => {
    const h = handedTo(name);
    if (h?.shownAt != null) seenSince.set(name, h.shownAt);
    return { seen: h?.shownAt != null, since: h?.since ?? -1 };
  });
  const [seen, setSeen] = useState(start.seen);
  /* the 200 ms count from the moment the empty place is on the screen (its first layout), or go on from the Swap that stood before */
  const since = useRef(start.since);
  useLayoutEffect(() => { if (since.current < 0) since.current = performance.now(); }, []);
  useEffect(() => {
    if (seen) return undefined;
    const id = window.setTimeout(() => { seenSince.set(name, performance.now()); setSeen(true); }, Math.max(0, SWAP_SHOW_AFTER - (performance.now() - since.current)));
    return () => window.clearTimeout(id);
  }, [seen, name]);
  return <div className={`ui-slow${seen ? '' : ' is-wait'}`} aria-hidden={seen ? undefined : true} data-slow={seen ? 'shown' : 'hidden'}>{children}</div>;
}

/** Waits until the placeholder of `name`, if it was seen, has stood 300 ms. */
function keptFor(name: string): Promise<void> {
  const at = seenSince.get(name);
  const left = at === undefined ? 0 : SWAP_KEEP - (performance.now() - at);
  return left > 0 ? new Promise((r) => { window.setTimeout(r, left); }) : Promise.resolve();
}

/** After the placeholder was seen: the part that came fades in (its own root, opacity only, `--mo-change` / `--mo-out`). */
function FadeIn({ name }: { readonly name: string }) {
  const [wanted, setWanted] = useState(() => seenSince.has(name));
  const mark = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    if (!wanted) return;
    seenSince.delete(name);
    const el = mark.current?.previousElementSibling;
    const ms = changeMs();
    if (el instanceof HTMLElement && ms > 0 && typeof el.animate === 'function') {
      const easing = getComputedStyle(document.documentElement).getPropertyValue('--mo-out').trim() || 'linear';
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing });
    }
    setWanted(false);
  }, [wanted, name]);
  return wanted ? <span ref={mark} hidden /> : null;
}

/**
 * A LAZY PART WITH THE TIMES OF M7 THAT STANDS BARE — no box around it (the laboratory's bench: hosts style it by `:has(> .wsb)`). Its
 * fallback is the placeholder (seen after 200 ms; handed on from a `<Swap name>` of the same name), the part comes only when a seen
 * placeholder has stood 300 ms, then fades in on its own root. Seen never (it came within 200 ms): it just stands there.
 */
export function lazyShaped<P extends object>(load: () => Promise<ComponentType<P>>, name: string, placeholder: ReactNode): ComponentType<P> {
  const Lazy = lazy(async () => { const C = await load(); await keptFor(name); return { default: C }; });
  function Shaped(props: P) {
    return (
      <Suspense fallback={<SlowPlaceholder name={name}>{placeholder}</SlowPlaceholder>}>
        {createElement(Lazy as unknown as ComponentType<P>, props)}
        <FadeIn name={name} />
      </Suspense>
    );
  }
  return Shaped;
}

/* -- M9: the next question ------------------------------------------------------------------------------------------------------- */

const IsNext = createContext(false);

/** True inside a question that came after another one on the same screen (`NextQuestion is`). */
export const useNextQuestion = (): boolean => useContext(IsNext);

/** The question's frame: keyed by the question (the caller), it fades the new one in and lifts it 6 px — not the first one. */
export function NextQuestion({ is, children, className }: { readonly is: boolean; readonly children: ReactNode; readonly className?: string }) {
  return (
    <IsNext.Provider value={is}>
      <div className={[is ? 'mo-next' : '', 'ui-next', className ?? ''].filter((c) => c !== '').join(' ')} data-next-question={is ? '1' : '0'}>{children}</div>
    </IsNext.Provider>
  );
}

/**
 * Is this the first question this screen shows? `key`: the question now (a new key after the first one is a next question); `scope`:
 * when it changes (a new round, another review), the next question is a first one again.
 */
export function useFirstQuestion(key: string | null, scope = ''): boolean {
  const first = useRef<{ key: string | null; scope: string; moved: boolean }>({ key: null, scope, moved: false });
  if (first.current.scope !== scope) first.current = { key: null, scope, moved: false };
  if (first.current.key === null && key !== null) first.current.key = key;
  else if (key !== null && key !== first.current.key) first.current.moved = true;
  /* the same card asked again later is a next question too */
  return key === null || !first.current.moved;
}

/* -- How many rows a list had last time (its placeholder then has as many) ----------------------------------------------------------- */

const ROWS = 'recreatio.swapRows';
function rowsKept(): Record<string, number> {
  try { const v = JSON.parse(localStorage.getItem(ROWS) ?? '{}') as unknown; return typeof v === 'object' && v !== null ? v as Record<string, number> : {}; } catch { return {}; }
}

/** The rows `key` had the last time it was shown (`fallback` the first time); `count` (when known) is kept for the next time. */
export function useRememberedRows(key: string, count: number | null, fallback = 3): number {
  const [had] = useState(() => { const n = rowsKept()[key]; return typeof n === 'number' && n >= 0 ? n : fallback; });
  useEffect(() => {
    if (count === null) return;
    try { const all = rowsKept(); if (all[key] !== count) { all[key] = count; localStorage.setItem(ROWS, JSON.stringify(all)); } } catch { /* full or private: the default next time */ }
  }, [key, count]);
  return had;
}
