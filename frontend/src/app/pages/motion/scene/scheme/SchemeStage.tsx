/**
 * THE STAGE OF A SCHEME — hand it a `Scheme`, it draws, moves, zooms and listens. When another scheme comes, what is the same on both
 * sides travels (W11). Zoom only makes larger and smaller; going into a child is a tap (`onOpen`), never a result of zooming.
 *
 * Reading: every element is a button with its words and connections, reached with the arrow keys; Enter goes in, Esc back.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointer } from 'react';

import { useT } from '../../../../core/i18n';
import { motionLevel } from '../../../../ui/motion';
import type { Box } from '../camera';
import type { Rect } from '../wordLayout';
import { SchemeEngine, TAP_PX, type SchemeState } from './engine';
import { estimate, plainWords, type Measure } from './ink';
import { layoutScheme } from './layout';
import { showOf } from './moves';
import type { P } from './route';
import type { Scheme, SchemeItem } from './scheme';
import { relationWord, spelled } from './spelled';
import { endWords } from './SchemeOutline';
import { isEmpty } from './standing';
import { builtInBook, splitPlace, type TemplateBook } from './templates';
import './scheme.css';

export type { SchemeState } from './engine';

export interface SchemeStageProps {
  readonly scheme: Scheme;
  readonly book?: TemplateBook;
  readonly state?: SchemeState;
  /** `show` (default): for whoever looks. `check`: for the author, with the signs of the work (new, changed, a gap, not said here). */
  readonly purpose?: 'show' | 'check';
  /** The board one came from: its name stands small above, and leads there (`onBack`). */
  readonly back?: { readonly key: string; readonly text: string };
  /** What has to be in the picture: items, "item/inner", "l:<link>". The view glides there only when it is outside, never when the reader moved it. */
  readonly focus?: readonly string[] | null;
  readonly onOpen?: (item: SchemeItem) => void;
  readonly onPick?: (id: string) => void;
  /** Small lines at an element that is pointed at, focused or picked (its times). */
  readonly tip?: (id: string) => readonly string[] | null;
  readonly picked?: string | null;
  readonly onBack?: () => void;
  readonly height?: 'fill' | 'content';
  readonly label?: string;
  /** Above 0: the board is played once in the order of reading, each form with its movement; another number begins again, 0 stops. */
  readonly showing?: number;
  readonly onShown?: () => void;
  /** Another number: the view goes back to the whole board. */
  readonly home?: number;
  /** The reader moved the view, or put it back. */
  readonly onRoam?: (roamed: boolean) => void;
  /** The element whose small lines are shown (pointed at, focused, picked), or none. */
  readonly onNear?: (id: string | null) => void;
}

export const SERIF = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
let pen: CanvasRenderingContext2D | null | undefined;
/** As wide as the browser really draws it. */
export const canvasMeasure: Measure = (text, size, weight, face) => {
  if (pen === undefined) pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (pen === null) return estimate(text, size, weight, face);
  /* measured large and scaled: small sizes are rounded by the browser */
  pen.font = `${weight} 100px ${face === 'serif' ? SERIF : SANS}`;
  return (pen.measureText(text).width * size) / 100;
};

interface Spot { readonly id: string; readonly root: string; readonly inner: boolean; readonly item: SchemeItem; readonly box: Rect }

export function SchemeStage(props: SchemeStageProps) {
  const { scheme: given, book, state: told, purpose = 'show', back, focus: meant = null, onOpen, onPick, tip, picked = null, onBack, height = 'fill', label, onRoam, onNear, showing = 0, onShown, home = 0 } = props;
  const t = useT();
  const host = useRef<HTMLDivElement>(null); const svg = useRef<SVGSVGElement>(null); const hits = useRef<SVGGElement>(null);
  const tipBox = useRef<HTMLDivElement>(null);
  const engine = useRef<SchemeEngine | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [roamed, setRoamed] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [keys, setKeys] = useState(false);

  useLayoutEffect(() => {
    const e = host.current; if (e === null) return undefined;
    const read = () => { const w = e.clientWidth; const h = e.clientHeight; setSize((s) => (s !== null && s.w === w && (height === 'content' || s.h === h) ? s : { w, h })); };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const o = new ResizeObserver(read); o.observe(e);
    return () => o.disconnect();
  }, [height]);

  /* the relations in words, in the language of the page */
  const scheme = useMemo(() => spelled(given, book ?? builtInBook), [given, book, t.lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const [backKey, backText] = [back?.key, back?.text];
  const laid = useMemo(() => (size === null || size.w < 40 ? null : layoutScheme(scheme, { width: size.w, ...(backKey === undefined || backText === undefined ? {} : { back: { key: backKey, text: backText } }), ...(height === 'fill' && size.h > 80 ? { height: size.h } : {}), measure: canvasMeasure, ...(book === undefined ? {} : { book }) })), [scheme, book, size, height, backKey, backText]);
  const rest = useMemo(() => {
    if (laid === null || size === null) return 1;
    if (height === 'content') return Math.min(1.15, size.w / laid.w);
    const most = size.w >= 1600 ? 2.8 : size.w >= 1000 ? 1.8 : 1.45;
    return Math.max(Math.min(laid.scale, most), Math.min(size.w / laid.w, 11 / laid.unit));
  }, [laid, size, height]);
  const tall = laid === null ? undefined : Math.ceil(laid.h * rest);

  /* -- the box beside an element: its times */
  const beside = useCallback((box: HTMLElement | null, id: string | null) => {
    const e = engine.current; const h = host.current;
    if (box === null || e === null || h === null || id === null) return;
    const r = e.boxOf(id); if (r === null) { box.style.visibility = 'hidden'; return; }
    const on = e.onStage(r); const [w, k] = [box.offsetWidth, box.offsetHeight]; const [W, H] = [h.clientWidth, h.clientHeight];
    const g = 8;
    const words = e.words();
    const spots = [[on.x + on.w / 2 - w / 2, on.y + on.h + g], [on.x + on.w / 2 - w / 2, on.y - k - g], [on.x + on.w + g, on.y + on.h / 2 - k / 2], [on.x - w - g, on.y + on.h / 2 - k / 2]].map(([x, y]) => [Math.max(4, Math.min(W - w - 4, x!)), Math.max(4, Math.min(H - k - 4, y!))] as const);
    const cover = ([x, y]: readonly [number, number]) => words.reduce((n, q) => n + Math.max(0, Math.min(x + w, q.x + q.w) - Math.max(x, q.x)) * Math.max(0, Math.min(y + k, q.y + q.h) - Math.max(y, q.y)), 0) + Math.max(0, Math.min(x + w, on.x + on.w) - Math.max(x, on.x)) * Math.max(0, Math.min(y + k, on.y + on.h) - Math.max(y, on.y)) * 3;
    const best = spots.reduce((a, b) => (cover(b) < cover(a) - 1 ? b : a));
    box.style.visibility = ''; box.style.left = `${Math.round(best[0])}px`; box.style.top = `${Math.round(best[1])}px`;
  }, []);
  const shown = near ?? (keys ? active : null) ?? picked;
  const lines = shown === null || tip === undefined ? null : tip(shown);
  const tellNear = useRef(onNear); tellNear.current = onNear;
  useEffect(() => { tellNear.current?.(shown); }, [shown]);
  const placeBoxes = useRef<() => void>(() => undefined);
  placeBoxes.current = () => { beside(tipBox.current, shown); };
  useLayoutEffect(() => { placeBoxes.current(); });

  /* -- the engine */
  const roamTold = useRef(false);
  const roam = useRef(onRoam); roam.current = onRoam;
  useLayoutEffect(() => {
    if (svg.current === null) return undefined;
    const e = new SchemeEngine(svg.current, { onView: (r) => { placeBoxes.current(); if (r !== roamTold.current) { roamTold.current = r; setRoamed(r); roam.current?.(r); } }, onSettled: () => placeBoxes.current() }, canvasMeasure);
    e.follower = hits.current;
    engine.current = e;
    return () => { e.destroy(); engine.current = null; };
  }, []);
  useLayoutEffect(() => {
    if (engine.current === null || laid === null || size === null) return;
    engine.current.check = purpose === 'check';
    engine.current.book = book ?? builtInBook;
    engine.current.show(scheme, laid, { w: size.w, h: height === 'content' ? Math.ceil(laid.h * rest) : size.h, rest }, motionLevel());
  }, [laid, purpose]); // eslint-disable-line react-hooks/exhaustive-deps
  /* -- shown once without a sermon */
  const [shot, setShot] = useState<{ readonly id: string; readonly n: number; readonly ms: number } | null>(null);
  const tellShown = useRef(onShown); tellShown.current = onShown;
  const shows = useRef(laid); shows.current = laid;
  const ready = laid !== null;
  useEffect(() => {
    if (showing === 0 || shows.current === null) { setShot(null); return undefined; }
    const list = showOf(scheme, shows.current, book ?? builtInBook);
    let timer = 0;
    const go = (n: number) => { const x = list[n]; if (x === undefined) { setShot(null); tellShown.current?.(); return; } setShot({ ...x, n }); timer = window.setTimeout(() => go(n + 1), x.ms); };
    timer = window.setTimeout(() => go(0), 60);
    return () => window.clearTimeout(timer);
  }, [showing, ready, scheme]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = useMemo((): SchemeState | undefined => (shot === null ? told : { now: new Set([shot.id]), first: { key: `show ${showing} ${shot.n}`, ids: [shot.id], ms: shot.ms } }), [shot, told, showing]);
  const focus = useMemo(() => (shot === null ? meant : [shot.id]), [shot, meant]);
  useLayoutEffect(() => { engine.current?.setState(state ?? {}, motionLevel()); }, [state, laid]);
  /* on paper everything stands there */
  useEffect(() => {
    if (state?.stands === undefined) return undefined;
    const { stands: _s, comes: _c, ...whole } = state;
    const before = () => engine.current?.setState(whole, 'off'); const after = () => engine.current?.setState(state, 'off');
    window.addEventListener('beforeprint', before); window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, [state]);
  const focusKey = focus === null ? '' : focus.join('|');
  const homed = useRef(home);
  useLayoutEffect(() => { if (homed.current !== home) { homed.current = home; engine.current?.goHome(motionLevel()); } }, [home]);
  useLayoutEffect(() => { if (laid !== null) engine.current?.look(focus, motionLevel()); }, [focusKey, laid, home]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- what can be tapped: what is there */
  const stands = state?.stands;
  const spots = useMemo((): Spot[] => {
    if (laid === null) return [];
    /* in the order in which the board is read */
    return laid.order.flatMap((id): Spot[] => {
      const { name: root, of } = splitPlace(id);
      const box = laid.boxes.get(id); const x = scheme.items.find((k) => k.id === root); const item = of === '' ? x : x?.child?.items.find((k) => k.id === of);
      return box === undefined || item === undefined || isEmpty(stands?.get(id)) ? [] : [{ id, root, inner: of !== '', item, box }];
    });
  }, [scheme, laid, stands]);
  const backBox = laid === null ? undefined : laid.texts.find((q) => q.id === '#back');
  const pickable = onPick !== undefined || onOpen !== undefined || tip !== undefined;
  const dragged = useRef(false);
  const act = (s: Spot) => {
    if (dragged.current) return;
    setActive(s.id);
    const parent = scheme.items.find((x) => x.id === s.root)!;
    /* the elements of a block are elements of this board */
    const tiny = s.inner && parent.flat !== true && engine.current !== null && laid !== null && laid.unit * 0.8 * engine.current.scale < TAP_PX;
    if (s.inner && !tiny && onPick !== undefined) { onPick(s.id); return; }
    if (parent.opens !== undefined && onOpen !== undefined) { setNear(null); onOpen(parent); return; }
    onPick?.(s.inner && tiny ? s.root : s.id);
  };
  const speech = (s: Spot): string => {
    const of = s.inner ? scheme.items.find((x) => x.id === s.root)!.child! : scheme;
    const own = s.item.id;
    const said = of.links.filter((l) => (l.from === own || l.to === own) && !isEmpty(stands?.get(`l:${s.inner ? `${s.root}/` : ''}${l.id}`))).map((l) => { const w = l.label ?? relationWord(l.kind); return l.from === own ? `${w} ${endWords(of, l.to)}` : `${endWords(of, l.from)} ${w}`; });
    const mark = purpose === 'show' || s.item.mark === undefined ? [] : [t(`scheme.mark.${s.item.mark}`)];
    const { name: row, of: column } = splitPlace(s.item.place);
    const cell = [of.rows.find((r) => r.id === row)?.name, of.columns.find((c) => c.id === column)?.name].filter((x) => x !== undefined && x !== '').map((x) => plainWords(x!)).join(', ');
    const sign = of.columns.find((c) => c.id === column)?.sign;
    return [cell, ...(sign === undefined ? [] : [t(sign === '+' ? 'scheme.sign.plus' : 'scheme.sign.equal')]), s.item.role, plainWords(s.item.text), s.item.source, s.item.spoken, ...mark, ...(purpose === 'check' && state?.never?.has(s.id) === true ? [t('scheme.ui.never')] : []), ...said, ...(tip?.(s.id) ?? []), ...(!s.inner && s.item.opens !== undefined && onOpen !== undefined ? [t('scheme.ui.opens')] : [])].filter((x) => x !== undefined && x !== '').join('. ');
  };
  const first = active !== null && spots.some((s) => s.id === active) ? active : spots[0]?.id ?? null;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { if (roamed) { event.preventDefault(); engine.current?.goHome(motionLevel()); } else if (onBack !== undefined) { event.preventDefault(); onBack(); } return; }
    const now = spots.find((s) => s.id === first);
    if (now === undefined) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); dragged.current = false; act(now); return; }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (way === undefined) return;
    event.preventDefault();
    const next = nearest(now, spots, way as [number, number]);
    if (next === null) return;
    setActive(next.id); setKeys(true);
    hits.current?.querySelector<SVGElement>(`[data-hit="${CSS.escape(next.id)}"]`)?.focus();
    engine.current?.reveal(next.id);
  };

  /* -- fingers, mouse, wheel */
  const down = useRef(new Map<number, P>());
  const pinch = useRef<{ dist: number; view: Box; p: P } | null>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const local = (e: { clientX: number; clientY: number }): P => { const r = host.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e: ReactPointer) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    down.current.set(e.pointerId, local(e));
    if (down.current.size === 1) { dragged.current = false; press.current = { x: e.clientX, y: e.clientY, moved: false }; }
    if (down.current.size === 2 && engine.current !== null) {
      const [a, b] = [...down.current.values()] as [P, P];
      dragged.current = true;
      pinch.current = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, view: engine.current.view, p: engine.current.toDrawing((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
    }
  };
  const onMove = (e: ReactPointer) => {
    if (!down.current.has(e.pointerId)) return;
    down.current.set(e.pointerId, local(e));
    const en = engine.current; if (en === null) return;
    if (pinch.current !== null && down.current.size === 2) { const [a, b] = [...down.current.values()] as [P, P]; en.pinch(pinch.current.view, Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.current.dist, pinch.current.p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); return; }
    const p = press.current; if (p === null) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    if (!p.moved) { p.moved = true; if (en.larger) { dragged.current = true; try { host.current?.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } } }
    if (en.larger) en.pan(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX; p.y = e.clientY;
  };
  const onUp = (e: ReactPointer) => { down.current.delete(e.pointerId); if (down.current.size < 2) pinch.current = null; if (down.current.size === 0) { press.current = null; if (dragged.current) window.setTimeout(() => { dragged.current = false; }, 0); } };
  useEffect(() => {
    const e = host.current; if (e === null) return undefined;
    const wheel = (ev: WheelEvent) => {
      const en = engine.current; if (en === null) return;
      const r = e.getBoundingClientRect();
      if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); en.zoom(Math.exp(-ev.deltaY * 0.0025), ev.clientX - r.left, ev.clientY - r.top); return; }
      if (en.larger && en.pan(-ev.deltaX, -ev.deltaY)) ev.preventDefault();
    };
    e.addEventListener('wheel', wheel, { passive: false });
    return () => e.removeEventListener('wheel', wheel);
  }, []);
  const over = (target: EventTarget | null): string | null => { const g = (target as Element | null)?.closest?.('[data-hit], .sch-link-hit'); return g == null ? null : g.getAttribute('data-hit') ?? g.getAttribute('data-id'); };

  return (
    <div ref={host} className={`sch-stage is-${height}${roamed ? ' is-roamed' : ''}${pickable ? ' is-live' : ''}`} style={height === 'content' ? { height: tall ?? 120 } : undefined}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onPointerOver={(e) => { if (e.pointerType === 'mouse') setNear(over(e.target)); }} onPointerLeave={() => setNear(null)}>
      <svg ref={svg} className="sch-svg" role="group" aria-label={label ?? ([plainWords(scheme.name), scheme.short === undefined ? '' : plainWords(scheme.short)].filter((x) => x !== '').join('. ') || t(`scheme.form.${scheme.form}`))} aria-roledescription={t('scheme.ui.board')}
        onKeyDown={onKey} onClick={(e) => { const id = over(e.target); if (id?.startsWith('l:') === true && !dragged.current) onPick?.(id); }}>
        <g ref={hits} className="sch-hits">
          {backBox !== undefined && onBack !== undefined && (
            <g role="button" aria-label={`${t('boards.back')}: ${backText ?? ''}`} tabIndex={-1} className="sch-hit" onClick={(e) => { e.stopPropagation(); if (!dragged.current) onBack(); }} data-scheme-back="">
              <rect x={backBox.x - 10} y={backBox.y - 6} width={backBox.w + 20} height={backBox.h + 12} rx={6} />
            </g>
          )}
          {spots.map((s) => (
            <g key={s.id} data-hit={s.id} role={pickable ? 'button' : 'img'} aria-label={speech(s)} aria-current={state?.now?.has(s.id) === true ? 'step' : undefined} aria-pressed={picked === s.id ? true : undefined} tabIndex={pickable && s.id === first ? 0 : -1}
              className={`sch-hit${picked === s.id ? ' is-picked' : ''}`} onClick={(e) => { e.stopPropagation(); act(s); }} onFocus={(e) => { setActive(s.id); setKeys(e.target.matches(':focus-visible')); }} onBlur={() => setKeys(false)}>
              <rect x={s.box.x - 3} y={s.box.y - 3} width={s.box.w + 6} height={s.box.h + 6} rx={6} />
            </g>
          ))}
        </g>
      </svg>
      {lines !== null && lines.length > 0 && <div ref={tipBox} className="sch-tip" role="status">{lines.map((l, i) => <span key={i}>{l}</span>)}</div>}
      {roamed && <button type="button" className="sch-home" onClick={() => { engine.current?.goHome(motionLevel()); if (focus !== null) window.setTimeout(() => engine.current?.look(focus, motionLevel()), 0); }}>{t('scheme.ui.whole')}</button>}
    </div>
  );
}
export default SchemeStage;

/** The next element in a direction: near, and not far off to the side. */
function nearest(now: Spot, all: readonly Spot[], way: readonly [number, number]): Spot | null {
  const c = (r: Rect): P => [r.x + r.w / 2, r.y + r.h / 2];
  const [x, y] = c(now.box);
  let best: Spot | null = null; let cost = Infinity;
  for (const s of all) {
    if (s.id === now.id) continue;
    const holds = s.id === now.root || now.id === s.root;
    const [a, b] = holds && !s.inner ? [x, s.box.y] : holds ? c(s.box) : c(s.box);
    const [dx, dy] = [a - x, b - y];
    const ahead = dx * way[0] + dy * way[1]; const off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
    if (ahead <= 2 || off > ahead * 1.6 + 8) continue;
    const k = ahead + off * 2.2 + (s.inner === now.inner ? 0 : 12);
    if (k < cost) { cost = k; best = s; }
  }
  return best;
}
