/**
 * 2026-12-22 — A TEXT ON THE WORKBENCH, DRAWN (order §6.5, §8; ledger G1–G3, G6–G8, S2/S3 for texts). The object is `textBench.ts`;
 * the drawing of the words is the one of the text lab (`TextSection.tsx`). What is this view's own:
 *
 * - the GESTURES (`textGestures.ts` decides): a tap takes the word (a verse number the verse); with a tool that marks words a drag
 *   sideways marks and up or down scrolls; without a tool a finger scrolls (a mouse takes a range); two fingers zoom; a long press
 *   takes a range — an extra way only, every range can be made by taps (the handles: tap one, then the word it should go to);
 * - the HANDLES of a chosen piece (two, pulled or tapped): the change goes through `onDirect` — one entry of undo;
 * - THREE ZOOM LEVELS: overview (verse numbers and the colour bands of the groups), reading (≥ 17 px), close (one verse with the
 *   handles of all its pieces and their notes); never scrolling sideways;
 * - what the bench shows: "only this one" (the rest pale), what was found (with a jump from place to place), the layers, a
 *   solution laid over the work (`ghost`), the colour of the hand while a drag marks.
 */

import { Fragment, useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Address, BenchGroup, ObjectViewProps } from '../bench/benchTypes';
import { TEXT_LINES, verseOf, type TextSource } from './textModel';
import { readTextState, TextRun, type TextSeg } from './textRun';
import { TextSection, type PieceLook, type WordRange } from './TextSection';
import { otherEnd, piecesAt, readTextAt, tapAt, takesWords, verseAt, type TextHost } from './textBench';
import { classify, pinchStep, GESTURE, type Gesture, type PathPoint } from './textGestures';
import { groupTone, ownColours, shortLoc, toneOf } from './textWords';
import './text.css';

/** What a pointer began on. */
type Start =
  | { readonly on: 'w'; readonly t: string; readonly w: number }
  | { readonly on: 'h'; readonly t: string; readonly w: number; readonly seg: string | null; readonly end: 'a' | 'b' }
  | { readonly on: 'num'; readonly link: string; readonly from: string }
  | { readonly on: 'loc'; readonly t: string; readonly vi: number }
  | { readonly on: 'none' };

interface Gest {
  readonly id: number;
  readonly kind: 'touch' | 'mouse' | 'pen';
  readonly start: Start;
  readonly points: PathPoint[];
  decided: Gesture | 'handle' | null;
  timer: number;
  marking: boolean;
}

/** The zoom a pinch or a key asks for (the bench keeps it; `onZoom` where the bench gives it, else this view keeps it). */
type ZoomLevel = 0 | 1 | 2;

type Props = ObjectViewProps;

/** The place under a point: a word of a text (also over a handle, a gap: the nearest word of the line). */
function wordUnder(x: number, y: number, t: string | null): { readonly t: string; readonly w: number } | null {
  const el = document.elementFromPoint(x, y);
  const w = el?.closest<HTMLElement>('[data-w]');
  const sec = w?.closest<HTMLElement>('[data-tx]');
  if (w != null && sec != null && (t === null || sec.dataset.tx === t)) return { t: sec.dataset.tx!, w: Number(w.dataset.w) };
  return null;
}

/** What an element of the view is (the target of a pointer). */
function startOf(target: EventTarget | null): Start {
  const el = target instanceof Element ? target : null;
  const sec = el?.closest<HTMLElement>('[data-tx]');
  const t = sec?.dataset.tx ?? '';
  const h = el?.closest<HTMLElement>('[data-h]');
  const w = el?.closest<HTMLElement>('[data-w]');
  if (h != null && w != null) return { on: 'h', t, w: Number(w.dataset.w), seg: h.dataset.hseg ?? null, end: h.dataset.h === 'a' ? 'a' : 'b' };
  const num = el?.closest<HTMLElement>('[data-link]');
  if (num != null) return { on: 'num', link: num.dataset.link!, from: num.dataset.from ?? '' };
  const loc = el?.closest<HTMLElement>('[data-vn]');
  if (loc != null) return { on: 'loc', t, vi: Number(loc.dataset.vn) };
  if (w != null) return { on: 'w', t, w: Number(w.dataset.w) };
  return { on: 'none' };
}

export function TextView(props: Props) {
  const t = useT();
  const { object, view, hand, selected, locked, onApply, onSelect, onFollow, onDirect } = props;
  const host = object as unknown as TextHost;
  const run = host.run;
  const kit = run.world.kit;
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => run.subscribe(bump), [run]);
  const state = run.state();

  /* -- the groups and how they look ------------------------------------------------------------------------------------------- */
  const groups: readonly BenchGroup[] = view.groups.length > 0 ? view.groups : host.groups();
  useEffect(() => { if (view.groups.length > 0) host.learn(view.groups); }, [host, view.groups]);
  const own = useMemo(() => ownColours(groups.map((g) => g.color)), [groups]);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rootRef.current;
    if (el === null) return;
    own.forEach((c, i) => el.style.setProperty(`--txc-${i + 1}`, c));
  }, [own]);
  const lookOf = useMemo(() => {
    const out = new Map<string, PieceLook>();
    groups.forEach((g, i) => {
      const cat = kit.categories.find((c) => c.id === g.id);
      out.set(g.id, { tone: `tx-${groupTone(g.color, i, own)}`, letter: g.letter, line: cat?.line ?? TEXT_LINES[i % TEXT_LINES.length]!, label: g.name });
    });
    kit.categories.forEach((c, i) => { if (!out.has(c.id)) out.set(c.id, { tone: `tx-${toneOf(c.color, i)}`, letter: c.letter, line: c.line, label: c.label }); });
    return out;
  }, [groups, kit, own]);
  const look = (g: TextSeg): PieceLook | null => (g.cat === null ? null : lookOf.get(g.cat) ?? { tone: 'tx-muted', letter: '', line: 'solid', label: g.cat });
  const handTone = hand?.group == null ? '' : lookOf.get(hand.group.id)?.tone ?? '';

  /* -- zoom --------------------------------------------------------------------------------------------------------------------- */
  const [ownZoom, setOwnZoom] = useState<ZoomLevel | null>(null);
  useEffect(() => setOwnZoom(null), [view.zoom]);
  const zoom: ZoomLevel = ownZoom ?? view.zoom;
  const zoomTo = (level: number) => {
    const z = Math.max(0, Math.min(2, level)) as ZoomLevel;
    if (z === zoom) return;
    if (props.onZoom !== undefined) props.onZoom(z); else setOwnZoom(z);
  };
  /** The verse the close zoom shows (the one last touched or revealed). */
  const [focus, setFocus] = useState<{ readonly t: string; readonly vi: number } | null>(null);
  const focused = focus !== null && host.texts.some((x) => x.id === focus.t) ? focus : host.texts[0] === undefined ? null : { t: host.texts[0].id, vi: 0 };

  /* -- what is chosen, found, shown --------------------------------------------------------------------------------------------- */
  const chosen = selected.map((a) => readTextAt(a.at));
  const chosenMarks = new Set(chosen.flatMap((x) => (x?.kind === 'mark' ? [x.mark] : [])));
  const chosenRange = chosen.find((x) => x?.kind === 'range') as Extract<ReturnType<typeof readTextAt>, { kind: 'range' }> | undefined;
  const [drag, setDrag] = useState<WordRange | null>(null);
  const [armed, setArmed] = useState<{ readonly t: string; readonly seg: string | null; readonly end: 'a' | 'b' } | null>(null);
  const [flash, setFlash] = useState<ReadonlySet<string>>(new Set());
  const [cursor, setCursor] = useState<{ readonly t: string; readonly w: number } | null>(null);
  const range: WordRange | null = drag ?? (chosenRange === undefined ? null : { t: chosenRange.t, a: chosenRange.a, b: chosenRange.b });
  const canDirect = onDirect !== undefined && !locked;
  const handles = useMemo(() => {
    const ids = new Set(canDirect ? chosenMarks : []);
    if (canDirect && zoom === 2 && focused !== null) {
      const text = run.text(focused.t);
      const v = text?.verses[focused.vi];
      if (v !== undefined) for (const g of state.segs) if (g.t === focused.t && g.cat !== null && g.a <= v.start + v.spans.length - 1 && v.start <= g.b) ids.add(g.id);
    }
    return ids;
  }, [canDirect, chosenMarks.size, [...chosenMarks].join('|'), zoom, focused?.t, focused?.vi, state]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useMemo(() => {
    const out = new Map<string, Set<number>>();
    const list: { t: string; a: number; b: number }[] = [];
    for (const f of view.found) {
      if (f.object !== object.id) continue;
      const x = readTextAt(f.at);
      const r = x?.kind === 'range' ? x : x?.kind === 'mark' ? run.seg(x.mark) : undefined;
      if (r === undefined || r === null) continue;
      list.push({ t: r.t, a: r.a, b: r.b });
      const set = out.get(r.t) ?? new Set<number>();
      for (let w = r.a; w <= r.b; w += 1) set.add(w);
      out.set(r.t, set);
    }
    return { words: out, list };
  }, [view.found, object.id, run, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const [foundAt, setFoundAt] = useState(0);
  useEffect(() => setFoundAt(0), [found]);

  const layerMarks = useMemo(() => {
    const on = new Set([...view.layers, ...state.layers]);
    const out = new Map<string, Set<string>>();
    for (const layer of kit.layers) if (on.has(layer.id)) for (const h of run.layerWords(layer.id)) {
      const k = `${h.t}:${h.w}`;
      out.set(k, (out.get(k) ?? new Set<string>()).add(layer.show));
    }
    return out;
  }, [kit, run, state, view.layers]);

  const ghostRun = useMemo(() => {
    const s = view.ghost == null ? null : readTextState(view.ghost);
    if (s === null) return null;
    const g = new TextRun(run.world);
    g.load(s);
    return g;
  }, [view.ghost, run]);
  const ghost = (tx: string, w: number, mine: readonly TextSeg[]): PieceLook | null => {
    const theirs = ghostRun === null ? undefined : piecesAt(ghostRun, tx, w).find((g) => g.cat !== null && !mine.some((m) => m.cat === g.cat));
    return theirs === undefined ? null : look(theirs);
  };

  /* -- bringing a place into sight ---------------------------------------------------------------------------------------------- */
  const bring = (tx: string, w: number) => {
    const root = rootRef.current;
    const el = root?.querySelector<HTMLElement>(`[data-tx="${CSS.escape(tx)}"] [data-w="${w}"]`) ?? null;
    if (root == null || el === null) return;
    const r = root.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    root.scrollTop += e.top - r.top - r.height / 3;
  };
  const pendingBring = useRef<{ t: string; w: number } | null>(null);
  useEffect(() => {
    const p = pendingBring.current;
    if (p === null) return;
    pendingBring.current = null;
    bring(p.t, p.w);
  });
  const show = (tx: string, w: number, pieces: readonly string[]) => {
    const text = run.text(tx);
    if (text === undefined) return;
    setFocus({ t: tx, vi: verseOf(text, w) });
    pendingBring.current = { t: tx, w };
    if (zoom === 0) zoomTo(1);
    setFlash(new Set(pieces));
    bump();
  };
  useEffect(() => { if (flash.size === 0) return undefined; const id = window.setTimeout(() => setFlash(new Set()), 1700); return () => window.clearTimeout(id); }, [flash]);
  useEffect(() => host.onReveal((x) => {
    if (x.kind === 'range') show(x.t, x.a, []);
    else if (x.kind === 'mark') { const g = run.seg(x.mark); if (g !== undefined) show(g.t, g.a, [g.id]); }
    else if (x.kind === 'link') { const l = run.state().links.find((y) => y.id === x.link); const g = l === undefined ? undefined : run.seg(l.a); if (g !== undefined && l !== undefined) show(g.t, g.a, [l.a, l.b]); }
  }), [host, run, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const jump = (by: number) => {
    const n = found.list.length;
    if (n === 0) return;
    const k = (((foundAt + by) % n) + n) % n;
    setFoundAt(k);
    const f = found.list[k]!;
    show(f.t, f.a, []);
  };

  /* -- acting ---------------------------------------------------------------------------------------------------------------- */
  const at = (x: Readonly<Record<string, unknown>>): Address => ({ object: object.id, at: x });
  const takeRange = (r: WordRange) => {
    if (locked) return;
    const a = Math.min(r.a, r.b); const b = Math.max(r.a, r.b);
    if (hand !== null) onApply(at({ t: r.t, a, b })); else onSelect(at({ t: r.t, a, b }));
  };
  const tapWord = (tx: string, w: number, add: boolean) => {
    const text = run.text(tx);
    if (text === undefined) return;
    setCursor({ t: tx, w });
    setFocus({ t: tx, vi: verseOf(text, w) });
    if (locked) return;
    if (armed !== null && armed.t === tx) { moveEnd(armed.seg, armed.end, w); setArmed(null); return; }
    setArmed(null);
    const d = tapAt(run, object.id, tx, w, { takes: hand === null ? null : hand.takes, group: hand?.group?.id ?? null, selected });
    if (d.act === 'apply') onApply(d.at); else onSelect(d.at, add);
  };
  /** An end of a piece (or of the range taken) moved to word `w`. */
  const moveEnd = (seg: string | null, end: 'a' | 'b', w: number) => {
    if (seg === null) {
      if (range === null) return;
      const r = end === 'a' ? { ...range, a: w } : { ...range, b: w };
      onSelect(at({ t: r.t, a: Math.min(r.a, r.b), b: Math.max(r.a, r.b) }));
      return;
    }
    const g = run.seg(seg);
    if (g === undefined || onDirect === undefined) return;
    const a = end === 'a' ? Math.min(w, g.b) : g.a;
    const b = end === 'b' ? Math.max(w, g.a) : g.b;
    onDirect(() => host.resize(seg, a, b));
  };
  const follow = (link: string, from: string) => {
    if (hand !== null && hand.takes.includes('link')) { onApply(at({ link, from })); return; }
    const other = otherEnd(host, link, from);
    if (other === null) return;
    if (onFollow !== undefined && other.object !== object.id) onFollow(other);
    else object.reveal(other);
  };
  const tapVerse = (tx: string, vi: number) => {
    const text = run.text(tx);
    if (text === undefined || locked) return;
    setFocus({ t: tx, vi });
    const v = verseAt(text, vi, object.id);
    if (hand !== null) onApply(v); else onSelect(v);
  };

  /* -- the pointers ----------------------------------------------------------------------------------------------------------- */
  const gest = useRef<Gest | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: ZoomLevel } | null>(null);
  const marking = hand !== null && takesWords(hand.takes);
  const distance = () => { const p = [...fingers.current.values()]; return p.length < 2 ? 0 : Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y); };
  const endGesture = () => {
    const g = gest.current;
    if (g !== null) window.clearTimeout(g.timer);
    gest.current = null;
    setDrag(null);
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size >= 2) {
      /* two fingers: scroll and zoom, never a mark */
      endGesture();
      pinch.current = { d: distance(), z: zoom };
      return;
    }
    const start = startOf(e.target);
    const kind = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
    const g: Gest = { id: e.pointerId, kind, start, points: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], decided: null, timer: 0, marking };
    gest.current = g;
    if (start.on === 'h') {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    }
    if (start.on === 'w' && kind === 'touch' && !locked) {
      /* a finger resting on a word: a range begins there (an extra way; a tap and the handles do the same) */
      g.timer = window.setTimeout(() => {
        if (gest.current !== g || g.decided !== null) return;
        g.decided = 'hold';
        setDrag({ t: start.t, a: start.w, b: start.w });
        navigator.vibrate?.(12);
      }, GESTURE.hold);
    }
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (p !== null && fingers.current.size >= 2) {
      const step = pinchStep(p.d, distance());
      if (step !== 0) { zoomTo(p.z + step); pinch.current = { d: distance(), z: Math.max(0, Math.min(2, p.z + step)) as ZoomLevel }; }
      return;
    }
    const g = gest.current;
    if (g === null || g.id !== e.pointerId) return;
    g.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (g.decided === null) {
      if (g.start.on === 'h') {
        const first = g.points[0]!;
        if (Math.hypot(e.clientX - first.x, e.clientY - first.y) > GESTURE.slop) g.decided = 'handle';
      } else if (g.start.on === 'w') {
        const d = classify({ kind: g.kind, fingers: fingers.current.size, points: g.points, ended: false, marking: g.marking });
        if (d === 'scroll') { endGesture(); return; }
        if (d === 'mark' || d === 'range' || d === 'hold') {
          if (locked) { endGesture(); return; }
          window.clearTimeout(g.timer);
          g.decided = d;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setDrag({ t: g.start.t, a: g.start.w, b: g.start.w });
        }
      } else if (Math.hypot(e.clientX - g.points[0]!.x, e.clientY - g.points[0]!.y) > GESTURE.slop) { endGesture(); return; }
    }
    if (g.decided === 'mark' || g.decided === 'range' || g.decided === 'hold' || g.decided === 'handle') {
      edgeScroll(e.clientY);
      const s = g.start as Extract<Start, { on: 'w' | 'h' }>;
      const u = wordUnder(e.clientX, e.clientY, s.t);
      if (u === null) return;
      if (g.decided === 'handle' && s.on === 'h') {
        const base = s.seg === null ? range : run.seg(s.seg) ?? null;
        if (base === null) return;
        const a = s.end === 'a' ? Math.min(u.w, base.b) : base.a;
        const b = s.end === 'b' ? Math.max(u.w, base.a) : base.b;
        setDrag({ t: s.t, a, b });
      } else setDrag({ t: s.t, a: s.w, b: u.w });
    }
  };
  const edgeScroll = (y: number) => {
    const root = rootRef.current;
    if (root === null) return;
    const r = root.getBoundingClientRect();
    const edge = Math.min(48, r.height / 6);
    if (y < r.top + edge) root.scrollTop -= 12; else if (y > r.bottom - edge) root.scrollTop += 12;
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
    const g = gest.current;
    if (g === null || g.id !== e.pointerId) return;
    g.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const s = g.start;
    const decided = g.decided ?? (s.on === 'w' ? classify({ kind: g.kind, fingers: 1, points: g.points, ended: true, marking: g.marking }) : 'tap');
    const dragged = drag;
    endGesture();
    if (decided === 'tap' || decided === 'pending') {
      if (s.on === 'w') tapWord(s.t, s.w, e.shiftKey || e.ctrlKey || e.metaKey);
      else if (s.on === 'h' && !locked) setArmed(armed !== null && armed.seg === s.seg && armed.end === s.end ? null : { t: s.t, seg: s.seg, end: s.end });
      else if (s.on === 'num') follow(s.link, s.from);
      else if (s.on === 'loc') tapVerse(s.t, s.vi);
      return;
    }
    if (decided === 'handle' && s.on === 'h' && dragged !== null) { moveEnd(s.seg, s.end, s.end === 'a' ? dragged.a : dragged.b); return; }
    if ((decided === 'mark' || decided === 'range' || decided === 'hold') && dragged !== null) takeRange(dragged);
  };
  const cancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
    if (gest.current?.id === e.pointerId) endGesture();
  };

  /* a drag that marks or a handle pulled must not scroll the page; two fingers zoom here, not the page */
  useEffect(() => {
    const root = rootRef.current;
    if (root === null) return undefined;
    const touch = (e: TouchEvent) => {
      const d = gest.current?.decided;
      if (e.cancelable && (e.touches.length >= 2 || d === 'mark' || d === 'range' || d === 'hold' || d === 'handle' || gest.current?.start.on === 'h')) e.preventDefault();
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomRef.current(e.deltaY < 0 ? 1 : -1);
    };
    root.addEventListener('touchmove', touch, { passive: false });
    root.addEventListener('wheel', wheel, { passive: false });
    return () => { root.removeEventListener('touchmove', touch); root.removeEventListener('wheel', wheel); };
  }, []);
  const zoomRef = useRef((by: number) => zoomTo(zoom + by));
  zoomRef.current = (by: number) => zoomTo(zoom + by);

  /* -- keys ------------------------------------------------------------------------------------------------------------------- */
  const anchor = useRef<number | null>(null);
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const first = host.texts[0];
    if (first === undefined) return;
    const c = cursor ?? { t: first.id, w: 0 };
    const text = run.text(c.t);
    if (text === undefined) return;
    const go = (w: number) => {
      const n = Math.max(0, Math.min(text.words - 1, w));
      setCursor({ t: c.t, w: n });
      setFocus({ t: c.t, vi: verseOf(text, n) });
      pendingBring.current = { t: c.t, w: n };
      return n;
    };
    const verseStep = (by: number) => { const vi = Math.max(0, Math.min(text.verses.length - 1, verseOf(text, c.w) + by)); return text.verses[vi]!.start; };
    const k = e.key;
    let done = true;
    if ((k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') && e.altKey && e.shiftKey) {
      /* the chosen piece's end: Alt+Shift+← → the last word, Alt+Shift+↑ ↓ the first */
      const mark = chosen.find((x) => x?.kind === 'mark') as Extract<ReturnType<typeof readTextAt>, { kind: 'mark' }> | undefined;
      const g = mark === undefined ? undefined : run.seg(mark.mark);
      if (g !== undefined) {
        if (k === 'ArrowLeft' || k === 'ArrowRight') moveEnd(g.id, 'b', g.b + (k === 'ArrowLeft' ? -1 : 1));
        else moveEnd(g.id, 'a', g.a + (k === 'ArrowUp' ? -1 : 1));
      }
    } else if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      const n = go(k === 'ArrowLeft' ? c.w - 1 : k === 'ArrowRight' ? c.w + 1 : verseStep(k === 'ArrowUp' ? -1 : 1));
      if (e.shiftKey && !locked) {
        if (anchor.current === null) anchor.current = c.w;
        onSelect(at({ t: c.t, a: Math.min(anchor.current, n), b: Math.max(anchor.current, n) }));
      } else anchor.current = null;
    } else if (k === 'Enter' || k === ' ') {
      if (range !== null && anchor.current !== null) { takeRange(range); anchor.current = null; } else tapWord(c.t, c.w, false);
    } else if (k === 'v' || k === 'V') tapVerse(c.t, verseOf(text, c.w));
    else if (k === 'n' || k === 'N') {
      const g = piecesAt(run, c.t, c.w).find((x) => state.links.some((l) => l.a === x.id || l.b === x.id));
      const l = g === undefined ? undefined : state.links.find((y) => y.a === g.id || y.b === g.id);
      if (g !== undefined && l !== undefined) follow(l.id, g.id); else done = false;
    } else if (k === '+' || k === '=') zoomTo(zoom + 1);
    else if (k === '-') zoomTo(zoom - 1);
    else if (k === 'Escape' && (armed !== null || anchor.current !== null)) { setArmed(null); anchor.current = null; }
    else done = false;
    if (done) e.preventDefault();
  };

  /* -- drawing -------------------------------------------------------------------------------------------------------------- */
  const linkTitle = (kind: string) => kit.linkKinds.find((k) => k.id === kind)?.label ?? kind;
  const picked = new Set([...chosenMarks]);
  const shownRange = drag ?? range;
  const section = (text: TextSource, verses?: readonly [number, number]) => (
    <TextSection key={text.id} run={run} text={text} look={look} range={shownRange?.t === text.id ? shownRange : null}
      rangeTone={drag !== null ? handTone : ''} rangeHandles={!locked && drag === null && range !== null}
      handles={handles} armed={armed === null ? null : { seg: armed.seg, end: armed.end }} layerMarks={layerMarks}
      ghost={ghostRun === null ? undefined : ghost} cursor={cursor} picked={picked} flash={flash} found={found.words.get(text.id)}
      only={view.only} locked={locked} verses={verses} head={verses === undefined && host.texts.length > 1} linkTitle={linkTitle}
      noteLabel={t('textLab.note')} verseButtons />
  );

  let body: ReactNode;
  if (zoom === 0) body = host.texts.map((text) => <Overview key={text.id} text={text} run={run} look={look} only={view.only} found={found.words.get(text.id)} many={host.texts.length > 1}
    onOpen={(vi) => { setFocus({ t: text.id, vi }); const v = text.verses[vi]; if (v !== undefined) pendingBring.current = { t: text.id, w: v.start }; zoomTo(1); }} />);
  else if (zoom === 2 && focused !== null) {
    const text = run.text(focused.t)!;
    const vi = Math.min(focused.vi, text.verses.length - 1);
    const v = text.verses[vi]!;
    const end = v.start + v.spans.length - 1;
    const pieces = state.segs.filter((g) => g.t === text.id && g.a <= end && v.start <= g.b);
    const step = (by: number) => {
      let tx = text; let n = vi + by;
      const k = host.texts.indexOf(tx);
      if (n < 0 && k > 0) { tx = host.texts[k - 1]!; n = tx.verses.length - 1; }
      if (n >= tx.verses.length && k + 1 < host.texts.length) { tx = host.texts[k + 1]!; n = 0; }
      if (n >= 0 && n < tx.verses.length) setFocus({ t: tx.id, vi: n });
    };
    const firstOne = host.texts[0]?.id === text.id && vi === 0;
    const lastOne = host.texts[host.texts.length - 1]?.id === text.id && vi === text.verses.length - 1;
    body = (
      <div className="txo-close">
        <div className="txo-nav">
          <button type="button" className="txo-btn" onClick={() => step(-1)} disabled={firstOne} aria-label={t('textLab.view.prev')} title={t('textLab.view.prev')}><Icon name="prev" /></button>
          <span className="txo-where">{v.loc}</span>
          <button type="button" className="txo-btn" onClick={() => step(1)} disabled={lastOne} aria-label={t('textLab.view.next')} title={t('textLab.view.next')}><Icon name="next" /></button>
        </div>
        {section(text, [vi, vi])}
        <ul className="txo-notes" aria-label={t('textLab.view.pieces')}>
          {pieces.length === 0 && <li className="txo-none">{t('textLab.view.nothingHere')}</li>}
          {pieces.map((g) => {
            const l = look(g);
            const links = state.links.filter((x) => x.a === g.id || x.b === g.id);
            return (
              <li key={g.id} className={`txo-piece${l === null ? '' : ` ${l.tone}`}${picked.has(g.id) ? ' is-picked' : ''}`}>
                <button type="button" className="txo-piece-main" onClick={() => !locked && onSelect(at({ mark: g.id, g: g.cat, w: g.a }))} disabled={locked}>
                  {l !== null && l.letter !== '' && <span className={`tx-letter ${l.tone}`} aria-hidden="true">{l.letter}</span>}
                  <span className="txo-piece-name">{l?.label ?? t('textLab.view.noGroup')}</span>
                  <span className="txo-piece-words">{object.words(at({ mark: g.id }))}</span>
                </button>
                {links.map((x) => (
                  <button key={x.id} type="button" className="tx-num txo-num" onClick={() => follow(x.id, g.id)} title={linkTitle(x.kind)} aria-label={t('textLab.view.follow', { n: x.n })}>{x.n}</button>
                ))}
                {g.note !== '' && <p className="txo-note"><Icon name="edit" /> {g.note}</p>}
                {Object.entries(g.fields ?? {}).map(([k, val]) => <p key={k} className="txo-field">{k}: {val}</p>)}
              </li>
            );
          })}
        </ul>
      </div>
    );
  } else body = host.texts.map((text) => <Fragment key={text.id}>{section(text)}</Fragment>);

  const n = found.list.length;
  const cls = ['tx', 'txo', `is-zoom-${zoom}`, ...(locked ? ['is-locked'] : []), ...(view.only !== null ? ['is-only'] : []), ...(marking ? ['is-marking'] : []), ...(drag !== null ? ['is-dragging'] : [])].join(' ');
  return (
    <div ref={rootRef} className={cls} tabIndex={0} role="group" aria-label={t('textLab.view.label', { name: object.name })}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} data-txo={object.id}>
      {n > 0 && (
        <div className="txo-found" role="status">
          <button type="button" className="txo-btn" onClick={() => jump(-1)} aria-label={t('textLab.view.foundPrev')} title={t('textLab.view.foundPrev')}><Icon name="up" /></button>
          <span>{t('textLab.view.found', { at: Math.min(foundAt + 1, n), count: n })}</span>
          <button type="button" className="txo-btn" onClick={() => jump(1)} aria-label={t('textLab.view.foundNext')} title={t('textLab.view.foundNext')}><Icon name="down" /></button>
        </div>
      )}
      {armed !== null && <p className="tx-say">{t('textLab.view.armed')}</p>}
      {body}
    </div>
  );
}

/** The overview: per verse its number and a band of the words, coloured by their groups (the letters beside: never by colour alone). */
function Overview(p: { readonly text: TextSource; readonly run: TextRun; readonly look: (g: TextSeg) => PieceLook | null; readonly only: string | null; readonly found?: ReadonlySet<number>; readonly many: boolean; readonly onOpen: (vi: number) => void }) {
  const t = useT();
  const segs = p.run.state().segs.filter((g) => g.t === p.text.id);
  return (
    <section className="txo-over" data-tx={p.text.id} aria-label={p.text.label}>
      {p.many && <h4 className="tx-head">{p.text.label}</h4>}
      {p.text.verses.map((v, vi) => {
        const end = v.start + v.spans.length - 1;
        const here = segs.filter((g) => g.a <= end && v.start <= g.b);
        const letters = [...new Map(here.flatMap((g) => { const l = p.look(g); return l === null || l.letter === '' ? [] : [[l.letter + l.tone, l] as const]; })).values()];
        return (
          <button key={`${v.loc}-${vi}`} type="button" className="txo-row" onClick={() => p.onOpen(vi)} aria-label={t('textLab.view.toVerse', { loc: v.loc })}>
            <span className="txo-loc">{shortLoc(v.loc)}</span>
            <span className="txo-cells" aria-hidden="true">
              {v.spans.map((_, i) => {
                const w = v.start + i;
                const on = here.filter((g) => g.a <= w && w <= g.b && g.cat !== null);
                const l = on[0] === undefined ? null : p.look(on[0]);
                const pale = p.only !== null && !on.some((g) => g.cat === p.only);
                return <span key={w} className={`txo-cell${l === null ? '' : ` is-on ${l.tone} is-line-${l.line}`}${on.length > 1 ? ' is-more' : ''}${pale && on.length > 0 ? ' is-pale' : ''}${p.found?.has(w) === true ? ' is-found' : ''}`} />;
              })}
            </span>
            {letters.length > 0 && <span className="txo-letters" aria-hidden="true">{letters.map((l) => <span key={l.letter + l.tone} className={`tx-letter ${l.tone}`}>{l.letter}</span>)}</span>}
          </button>
        );
      })}
    </section>
  );
}

export default TextView;
