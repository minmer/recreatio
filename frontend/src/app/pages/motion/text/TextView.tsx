/**
 * 2026-12-22 — A TEXT ON THE WORKBENCH, DRAWN (order §6.5, §8; ledger G1–G3, G6–G8, S2/S3 for texts). The object is `textBench.ts`;
 * the drawing of the words is the one of the text lab (`TextSection.tsx`). What is this view's own:
 *
 * - the GESTURES (`textGestures.ts` decides): a tap takes the word (a verse number the verse); with a tool that marks words a drag
 *   sideways marks and up or down scrolls; without a tool a finger scrolls (a mouse takes a range); two fingers zoom; every range
 *   can be made by taps (the handles: tap one, then the word it should go to). 2026-12-24 (MAP-USE-ORDER §4): a finger may wander 10 px,
 *   a mouse 4 px (`slopOf`, by the pointerType of the event) — scrolling with a finger never chooses a word; a long press means nothing;
 * - the HANDLES of a chosen piece (two, pulled or tapped): the change goes through `onDirect` — one entry of undo;
 * - THREE ZOOM LEVELS: overview (verse numbers and the colour bands of the groups), reading (≥ 17 px), close (one verse with the
 *   handles of all its pieces and their notes); never scrolling sideways;
 * - what the bench shows: "only this one" (the rest pale), what was found (the bench jumps between them: `reveal`), the layers, a
 *   solution laid over the work (`ghost`), the colour of the hand while a drag marks.
 *
 * 2026-12-25 (owner, after trying it on a phone: "very unintuitive") — MARKING AS ON A PHONE ONE EXPECTS IT:
 * - with a tool that marks, ONE FINGER DRAGS FROM THE FIRST WORD TO THE LAST, in every direction and over lines; two fingers scroll
 *   (one finger beside the words too), and the text scrolls by itself while the finger marks at its edge; the message line says so;
 * - the end is ALWAYS A WHOLE WORD (`textHit.ts`): a finger between words, between lines or beside a line means the nearest word, and
 *   the end stays calm on its word and line under a shaking finger; a tap in a gap takes the nearest word;
 * - a small window above the finger shows the word under it (the finger covers it);
 * - a HANDLE keeps where it was taken: the end of the word follows, not the finger below it (before, the word under the finger — on
 *   the next line or in a gap — was taken, so pulling a handle did nothing or jumped a line); pulled into a piece of the same group, the
 *   two become one;
 * - on the chosen piece, SIGNS BETWEEN WORDS: scissors on both sides of the word touched cut it in two there; a join sign where a piece
 *   of the same group stands right beside it makes them one (keys S and J; one entry of undo each).
 */

import { Fragment, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LINK_KIND, type Address, type BenchGroup, type ObjectViewProps } from '../bench/benchTypes';
import { TEXT_LINES, verseOf, wordAt, type TextSource } from './textModel';
import { readTextState, TextRun, type TextSeg } from './textRun';
import { TextSection, type PieceLook, type TextCut, type WordRange } from './TextSection';
import { besideOf, besidePieces, otherEnd, piecesAt, readTextAt, tapAt, takesWords, verseAt, type TextAt, type TextHost } from './textBench';
import { classify, GESTURE, pinchStep, slopOf, type Gesture, type PathPoint } from './textGestures';
import { boxOfWord, edgeSpeed, lineBoxesOf, wordAtPoint, type TextLineBox, type WordBox, type WordHit } from './textHit';
import { distanceTo, linesOf, routeLinks, type LineBox, type LinkRoute, type LinkToDraw } from './textLines';
import { groupTone, ownColours, shortLoc, toneOf } from './textWords';
import './text.css';

/** Measuring after the layout in a browser (on the server: nothing to measure). */
const useMeasure = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * 2026-12-24 (SCREEN §8) — from how many links in sight a text keeps their NUMBERS instead of lines (more lines are no longer read
 * one by one). A matter of reading, not of a subject.
 */
const LINES_MOST = 12;
/** The dash of a kind of link by its place in the kit (colour is never alone). */
const DASHES = ['', '7 4', '2 3', '10 3 2 3'];

/** What a pointer began on. */
type Start =
  | { readonly on: 'w'; readonly t: string; readonly w: number }
  | { readonly on: 'h'; readonly t: string; readonly w: number; readonly seg: string | null; readonly end: 'a' | 'b' }
  | { readonly on: 'cut'; readonly kind: 'split' | 'join'; readonly before: number; readonly seg: string; readonly other?: string }
  | { readonly on: 'num'; readonly link: string; readonly from: string }
  | { readonly on: 'line'; readonly link: string }
  | { readonly on: 'loc'; readonly t: string; readonly vi: number }
  | { readonly on: 'none' };

interface Gest {
  readonly id: number;
  readonly kind: 'touch' | 'mouse' | 'pen';
  readonly start: Start;
  readonly points: PathPoint[];
  /** 'pan': one finger beside the words scrolls by hand while a marking tool is held (2026-12-25). */
  decided: Gesture | 'handle' | 'pan' | null;
  timer: number;
  marking: boolean;
  /** 2026-12-25 — the words as drawn when the drag began, the word the moving end is on, how far the end lies from the finger (a
   *  handle: the finger is below the word), where the finger is now, the range drawn, the speed of a scroll by hand (px/ms), and
   *  the range or piece a handle was taken from (as it was then: the drag must not move its own other end). */
  lines: readonly TextLineBox[] | null;
  hit: WordHit | null;
  offset: { x: number; y: number };
  at: { x: number; y: number };
  range: WordRange | null;
  v: number;
  base: WordRange | null;
}

/** The zoom a pinch or a key asks for (the bench keeps it; `onZoom` where the bench gives it, else this view keeps it). */
type ZoomLevel = 0 | 1 | 2;

type Props = ObjectViewProps;

/** Keep the pointer on the view while it marks or pulls a handle (a pointer that is no longer down cannot be kept). */
function capture(e: ReactPointerEvent<HTMLDivElement>) {
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not down anymore */ }
}

/** What an element of the view is (the target of a pointer). */
function startOf(target: EventTarget | null): Start {
  const el = target instanceof Element ? target : null;
  const sec = el?.closest<HTMLElement>('[data-tx]');
  const t = sec?.dataset.tx ?? '';
  /* 2026-12-25 — a sign between two words of the chosen piece: cut it here, or join it with the one beside */
  const cut = el?.closest<HTMLElement>('[data-cut]');
  if (cut != null) return { on: 'cut', kind: cut.dataset.cut === 'join' ? 'join' : 'split', before: Number(cut.dataset.cutBefore), seg: cut.dataset.cutSeg ?? '', ...(cut.dataset.cutOther === undefined ? {} : { other: cut.dataset.cutOther }) };
  const h = el?.closest<HTMLElement>('[data-h]');
  const w = el?.closest<HTMLElement>('[data-w]');
  if (h != null && w != null) return { on: 'h', t, w: Number(w.dataset.w), seg: h.dataset.hseg ?? null, end: h.dataset.h === 'a' ? 'a' : 'b' };
  const line = el?.closest<Element>('[data-line]');
  if (line != null) return { on: 'line', link: line.getAttribute('data-line') ?? '' };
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
  /* a handle lifted by a tap belongs to what was chosen then: something else chosen, it is put down again */
  const chosenKey = selected.map((a) => JSON.stringify(a.at)).join('|');
  useEffect(() => setArmed(null), [chosenKey]);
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
    for (const f of view.found) {
      if (f.object !== object.id) continue;
      const x = readTextAt(f.at);
      const r = x?.kind === 'range' ? x : x?.kind === 'mark' ? run.seg(x.mark) : undefined;
      if (r === undefined || r === null) continue;
      const set = out.get(r.t) ?? new Set<number>();
      for (let w = r.a; w <= r.b; w += 1) set.add(w);
      out.set(r.t, set);
    }
    return out;
  }, [view.found, object.id, run, state]); // eslint-disable-line react-hooks/exhaustive-deps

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

  /* -- links: chosen, pale, drawn as lines from word to word (SCREEN §8) -------------------------------------------------------- */
  const linkIdOf = (a: Address): string | null => { if (!host.ownsAddress(a)) return null; const x = readTextAt(a.at); return x?.kind === 'link' ? x.link : null; };
  const pickedLinks = new Set(selected.flatMap((a) => { const id = linkIdOf(a); return id === null ? [] : [id]; }));
  const paleLinks = new Set((view.pale?.links ?? []).flatMap((a) => { const id = linkIdOf(a); return id === null ? [] : [id]; }));
  const paleGroups = new Set(view.pale?.groups ?? []);
  /* a text that may get links has the room for their lines from the start, so nothing moves when the first one is drawn */
  const lining = object.linkKinds().length > 0 || state.links.length > 0;
  const shownVerse = (() => {
    if (zoom !== 2 || focused === null) return null;
    const text = run.text(focused.t);
    const v = text?.verses[Math.min(focused.vi, text.verses.length - 1)];
    return v === undefined ? null : { t: focused.t, a: v.start, b: v.start + v.spans.length - 1 };
  })();
  const inSight = (g: TextSeg | undefined): boolean => g !== undefined && host.texts.some((x) => x.id === g.t)
    && (zoom === 1 || (shownVerse !== null && g.t === shownVerse.t && g.a <= shownVerse.b && shownVerse.a <= g.b));
  /* both ends drawn here: a line (when there are not too many to read); an end elsewhere: its number */
  const drawable = zoom === 0 ? [] : state.links.filter((l) => inSight(run.seg(l.a)) && inSight(run.seg(l.b)));
  const asLines = drawable.length <= LINES_MOST ? drawable : [];
  const lineIds = new Set(asLines.map((l) => l.id));
  const [routes, setRoutes] = useState<readonly LinkRoute[]>([]);
  const [tick, retick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const root = rootRef.current;
    if (root === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => retick());
    ro.observe(root);
    root.querySelectorAll('.tx-text').forEach((el) => ro.observe(el));
    void document.fonts?.ready.then(() => retick());
    return () => ro.disconnect();
  }, [zoom, host.texts.length]);
  useMeasure(() => {
    const root = rootRef.current;
    const v = root?.querySelector<HTMLElement>('.tx-v') ?? null;
    const sec = root?.querySelector<HTMLElement>('.tx-text') ?? null;
    if (root == null || v === null || sec === null || asLines.length === 0) { if (routes.length > 0) setRoutes([]); return; }
    const box = root.getBoundingClientRect();
    const toBox = (r: DOMRect): LineBox => ({ l: r.left - box.left + root.scrollLeft, r: r.right - box.left + root.scrollLeft, t: r.top - box.top + root.scrollTop, b: r.bottom - box.top + root.scrollTop });
    const lh = parseFloat(getComputedStyle(v).lineHeight) || v.getBoundingClientRect().height;
    const s = toBox(sec.getBoundingClientRect());
    const piece = (id: string): LinkToDraw['ends'][number] => {
      const g = run.seg(id);
      const scope = g === undefined ? null : root.querySelector(`[data-tx="${CSS.escape(g.t)}"]`);
      const words: LineBox[] = [];
      if (g !== undefined && scope !== null) for (let w = g.a; w <= g.b; w += 1) {
        const el = scope.querySelector(`[data-w="${w}"]`);
        if (el !== null) words.push(toBox(el.getBoundingClientRect()));
      }
      return { key: id, lines: linesOf(words) };
    };
    /* the corners of the bench's circles: no lane under them (SCREEN §3) */
    const cs = props.corners;
    const W = root.clientWidth, H = root.clientHeight, sl = root.scrollLeft, st = root.scrollTop;
    const blocked: LineBox[] = cs === undefined ? [] : [
      { l: sl, r: sl + cs.tl.w, t: st, b: st + cs.tl.h }, { l: sl + W - cs.tr.w, r: sl + W, t: st, b: st + cs.tr.h },
      { l: sl, r: sl + cs.bl.w, t: st + H - cs.bl.h, b: st + H }, { l: sl + W - cs.br.w, r: sl + W, t: st + H - cs.br.h, b: st + H }
    ].filter((b) => b.r > b.l && b.b > b.t);
    const next = routeLinks(asLines.map((l) => ({ id: l.id, ends: [piece(l.a), piece(l.b)] as const })), { lh, left: s.l, right: s.r, blocked });
    if (JSON.stringify(next) !== JSON.stringify(routes)) setRoutes(next);
  });
  void tick;

  /* -- where a thing stands (`rectOf`, SCREEN §7): viewport px ----------------------------------------------------------------- */
  const rectNow = useRef<(x: TextAt) => { x: number; y: number; w: number; h: number } | null>(() => null);
  rectNow.current = (x) => {
    const root = rootRef.current;
    if (root === null) return null;
    const union = (els: readonly Element[]) => {
      const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0);
      if (rs.length === 0) return null;
      const l = Math.min(...rs.map((r) => r.left)); const tp = Math.min(...rs.map((r) => r.top));
      return { x: l, y: tp, w: Math.max(...rs.map((r) => r.right)) - l, h: Math.max(...rs.map((r) => r.bottom)) - tp };
    };
    if (x.kind === 'range') {
      const scope = root.querySelector(`[data-tx="${CSS.escape(x.t)}"]`);
      const els: Element[] = [];
      for (let w = x.a; scope !== null && w <= x.b; w += 1) { const el = scope.querySelector(`[data-w="${w}"]`); if (el !== null) els.push(el); }
      return union(els);
    }
    if (x.kind === 'mark') return union([...root.querySelectorAll(`[data-seg="${CSS.escape(x.mark)}"]`)]);
    if (x.kind === 'link') {
      const r = routes.find((y) => y.id === x.link);
      if (r !== undefined) {
        const box = root.getBoundingClientRect();
        return { x: box.left - root.scrollLeft + r.box.l, y: box.top - root.scrollTop + r.box.t, w: r.box.r - r.box.l, h: r.box.b - r.box.t };
      }
      return union([...root.querySelectorAll(`[data-link="${CSS.escape(x.link)}"]`)]);
    }
    return null;
  };
  useEffect(() => host.onRect((x) => rectNow.current(x)), [host]);

  /* -- the corners the bench's circles cover (SCREEN §3): the text starts beside / below them, its end scrolls clear of them --- */
  const corners = props.corners;
  const benched = corners !== undefined;
  const cornerKey = corners === undefined ? '' : [corners.tl, corners.tr, corners.bl, corners.br].map((c) => `${c.w}x${c.h}`).join(' ');
  useMeasure(() => {
    const root = rootRef.current;
    if (root === null) return;
    const cs = getComputedStyle(root);
    const padT = parseFloat(cs.paddingTop) || 0;
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const head = root.querySelector<HTMLElement>('.tx-head');
    const headH = head === null ? 0 : head.offsetHeight + (parseFloat(getComputedStyle(head).marginBottom) || 0);
    const px = (n: number) => `${Math.max(0, Math.round(n))}px`;
    const set = (name: string, n: number) => root.style.setProperty(name, px(n));
    const tl = corners?.tl; const tr = corners?.tr;
    const room = (c: typeof tl, pad: number) => (c === undefined || c.w <= 0 || c.h <= 0 ? 0 : c.w - pad + 4);
    set('--txo-lead-w', room(tl, padL));
    set('--txo-lead-h', tl === undefined || room(tl, padL) === 0 ? 0 : tl.h - padT - headH + 2);
    set('--txo-trail-w', room(tr, padR));
    set('--txo-trail-h', tr === undefined || room(tr, padR) === 0 ? 0 : tr.h - padT - headH + 2);
    set('--txo-end', corners === undefined ? 0 : Math.max(corners.bl.h, corners.br.h));
  }, [cornerKey, zoom, host.texts.length]);
  /* a handle lifted by a tap: on the bench its message line says what to do (never drawn over the text) */
  const armedWords = armed === null ? null : t('textLab.view.armed');
  useEffect(() => { if (benched) host.tell(armedWords); }, [benched, armedWords, host]);
  useEffect(() => () => host.tell(null), [host]);
  const lead = corners === undefined ? null : (
    <>
      {corners.tl.w > 0 && corners.tl.h > 0 && <span className="txo-corner is-tl" aria-hidden="true" />}
      {corners.tr.w > 0 && corners.tr.h > 0 && <span className="txo-corner is-tr" aria-hidden="true" />}
    </>
  );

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
  /** A link's number tapped: chosen (whatever is in the hand, unless the tool works on links), and the other end brought into sight. */
  const follow = (link: string, from: string) => {
    if (hand !== null && hand.takes.includes(LINK_KIND)) { onApply(at({ link, from })); return; }
    if (!locked) onSelect(at({ link }));
    const other = otherEnd(host, link, from);
    if (other === null) return;
    if (onFollow !== undefined && other.object !== object.id) onFollow(other);
    else object.reveal(other);
  };
  /** A link's line tapped (SCREEN §8): it is chosen whatever is in the hand — unless the tool itself works on links. */
  const tapLink = (link: string) => {
    if (locked || link === '') return;
    if (hand !== null && hand.takes.includes(LINK_KIND)) { onApply(at({ link })); return; }
    onSelect(at({ link }));
  };
  /** Where the hit areas of lines lie over each other: the line nearest to the finger (not the one drawn last). */
  const nearestLine = (x: number, y: number): string | null => {
    const root = rootRef.current;
    if (root === null || routes.length === 0) return null;
    const box = root.getBoundingClientRect();
    const cx = x - box.left + root.scrollLeft; const cy = y - box.top + root.scrollTop;
    let best: { id: string; d: number } | null = null;
    for (const r of routes) { const d = distanceTo(r, cx, cy); if (best === null || d < best.d) best = { id: r.id, d }; }
    return best !== null && best.d <= 14 ? best.id : null;
  };
  const tapVerse = (tx: string, vi: number) => {
    const text = run.text(tx);
    if (text === undefined || locked) return;
    setFocus({ t: tx, vi });
    const v = verseAt(text, vi, object.id);
    if (hand !== null) onApply(v); else onSelect(v);
  };

  /* -- the chosen piece: the signs to cut it or to join it with the one beside (2026-12-25) ----------------------------------- */
  const chosenPiece = (() => {
    if (!canDirect || selected.length !== 1) return null;
    const x = readTextAt(selected[0]!.at);
    if (x?.kind !== 'mark') return null;
    const g = run.seg(x.mark);
    return g === undefined || g.cat === null || !host.texts.some((y) => y.id === g.t) ? null : { g, w: x.w };
  })();
  const cuts: TextCut[] = [];
  if (chosenPiece !== null && zoom !== 0 && drag === null && run.world.kit.split) {
    const { g, w } = chosenPiece;
    /* scissors beside the word touched in it (a tap on another of its words moves them there) */
    if (w !== null && w >= g.a && w <= g.b) for (const k of [w, w + 1]) if (k > g.a && k <= g.b) cuts.push({ kind: 'split', t: g.t, before: k, seg: g.id });
    const { before, after } = besidePieces(run, g);
    if (before !== null) cuts.push({ kind: 'join', t: g.t, before: g.a, seg: g.id, other: before.id });
    if (after !== null) cuts.push({ kind: 'join', t: g.t, before: after.a, seg: g.id, other: after.id });
  }
  /** A sign tapped: the piece cut in two, or two pieces made one — one entry of undo; the piece with the word touched stays chosen. */
  const doCut = (c: { readonly kind: 'split' | 'join'; readonly before: number; readonly seg: string; readonly other?: string }) => {
    if (onDirect === undefined || locked) return;
    const g = run.seg(c.seg);
    if (g === undefined) return;
    const touched = chosenPiece !== null && chosenPiece.g.id === g.id && chosenPiece.w !== null ? chosenPiece.w : g.a;
    if (c.kind === 'split') onDirect(() => host.split(c.seg, c.before));
    else if (c.other !== undefined) onDirect(() => host.join(c.seg, c.other!));
    else return;
    const now = run.segsAt(g.t, touched).find((x) => x.cat === g.cat);
    if (now !== undefined) onSelect(at({ mark: now.id, g: now.cat, w: touched }));
  };

  /* -- the pointers ----------------------------------------------------------------------------------------------------------- */
  const gest = useRef<Gest | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: ZoomLevel; y: number; t: number; v: number } | null>(null);
  /* 2026-12-25 — only an open text marks with one finger (a locked one scrolls as always) */
  const marking = hand !== null && !locked && takesWords(hand.takes);
  const distance = () => { const p = [...fingers.current.values()]; return p.length < 2 ? 0 : Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y); };
  const middle = () => { const p = [...fingers.current.values()]; return p.length < 2 ? 0 : (p[0]!.y + p[1]!.y) / 2; };
  /** The small window above the finger while it marks or pulls a handle: the word under the finger, with its neighbours. */
  const [lens, setLens] = useState<{ readonly t: string; readonly w: number } | null>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const edgeLoop = useRef(0);
  const flingLoop = useRef(0);
  useEffect(() => () => { if (typeof cancelAnimationFrame !== 'undefined') { cancelAnimationFrame(edgeLoop.current); cancelAnimationFrame(flingLoop.current); } }, []);

  /** A point of the window in the view's content px (what `textHit.ts` works in: scrolling does not change a word's place). */
  const inView = (x: number, y: number) => {
    const root = rootRef.current;
    if (root === null) return { x, y };
    const r = root.getBoundingClientRect();
    return { x: x - r.left + root.scrollLeft, y: y - r.top + root.scrollTop };
  };
  /** The words of text `tx` as drawn now, line by line. */
  const measure = (tx: string): TextLineBox[] => {
    const root = rootRef.current;
    const scope = root?.querySelector(`.tx-text[data-tx="${CSS.escape(tx)}"]`) ?? null;
    if (root == null || scope === null) return [];
    const r = root.getBoundingClientRect();
    const boxes: WordBox[] = [];
    scope.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => {
      const w = Number(el.dataset.w);
      for (const q of el.getClientRects()) boxes.push({ w, l: q.left - r.left + root.scrollLeft, r: q.right - r.left + root.scrollLeft, t: q.top - r.top + root.scrollTop, b: q.bottom - r.top + root.scrollTop });
    });
    return lineBoxesOf(boxes);
  };
  const sticks = (kind: Gest['kind']) => ({ lineStick: GESTURE.lineStick, wordStick: kind === 'touch' ? GESTURE.wordStick : GESTURE.wordStickFine });
  /** 2026-12-25 — a finger between two words, beside a line or between lines of a text means the nearest word (never a gap). */
  const nearStart = (target: EventTarget | null, x: number, y: number): Start => {
    const el = target instanceof Element ? target : null;
    const sec = el?.closest<HTMLElement>('.tx-text[data-tx]');
    if (sec == null || el?.closest('.tx-head') != null) return { on: 'none' };
    const p = inView(x, y);
    const hit = wordAtPoint(measure(sec.dataset.tx!), p.x, p.y);
    return hit === null ? { on: 'none' } : { on: 'w', t: sec.dataset.tx!, w: hit.w };
  };
  /** The window above the finger, kept inside the view. */
  const placeLens = () => {
    const g = gest.current; const el = lensRef.current; const root = rootRef.current;
    if (g === null || el === null || root === null) return;
    const p = inView(g.at.x, g.at.y);
    const w = el.offsetWidth; const h = el.offsetHeight;
    el.style.left = `${Math.round(Math.max(root.scrollLeft + 4, Math.min(root.scrollLeft + root.clientWidth - w - 4, p.x - w / 2)))}px`;
    el.style.top = `${Math.round(Math.max(root.scrollTop + 4, p.y - GESTURE.lens - h))}px`;
  };
  useMeasure(() => { if (lens !== null) placeLens(); });
  /** The moving end follows the finger: always a whole word (`textHit.ts`), calm under a shaking finger. */
  const followNow = (g: Gest) => {
    const s = g.start;
    if ((s.on !== 'w' && s.on !== 'h') || g.lines === null) return;
    placeLens();
    const p = inView(g.at.x + g.offset.x, g.at.y + g.offset.y);
    const hit = wordAtPoint(g.lines, p.x, p.y, { prev: g.hit, ...sticks(g.kind) });
    if (hit === null) return;
    const moved = g.hit === null || hit.w !== g.hit.w;
    g.hit = hit;
    if (!moved) return;
    let next: WordRange | null = null;
    if (g.decided === 'handle' && s.on === 'h') {
      const base = g.base;
      if (base !== null) next = { t: s.t, a: s.end === 'a' ? Math.min(hit.w, base.b) : base.a, b: s.end === 'b' ? Math.max(hit.w, base.a) : base.b };
    } else if (s.on === 'w') next = { t: s.t, a: Math.min(s.w, hit.w), b: Math.max(s.w, hit.w) };
    if (next === null) return;
    g.range = next;
    setDrag(next);
    if (g.kind !== 'mouse') setLens({ t: s.t, w: hit.w });
  };
  const followRef = useRef(followNow);
  followRef.current = followNow;
  /** While a finger marks at the upper or lower edge, the text scrolls by itself (faster nearer the edge) and the end follows. */
  const edgeTick = () => {
    edgeLoop.current = 0;
    const g = gest.current; const root = rootRef.current;
    if (g === null || root === null || !(g.decided === 'mark' || g.decided === 'range' || g.decided === 'hold' || g.decided === 'handle')) return;
    const r = root.getBoundingClientRect();
    const v = edgeSpeed(g.at.y, r.top, r.bottom, Math.min(GESTURE.edge, r.height / 6), GESTURE.edgeSpeed);
    if (v !== 0) { const was = root.scrollTop; root.scrollTop += v; if (root.scrollTop !== was) followRef.current(g); }
    edgeLoop.current = requestAnimationFrame(edgeTick);
  };
  const startEdge = () => { if (edgeLoop.current === 0 && typeof requestAnimationFrame !== 'undefined') edgeLoop.current = requestAnimationFrame(edgeTick); };
  /** A scroll by hand (two fingers, or one beside the text while marking) runs out softly, as the browser's own does. */
  const fling = (v: number) => {
    const root = rootRef.current;
    if (root === null || !(Math.abs(v) >= 0.25) || typeof requestAnimationFrame === 'undefined') return;
    let speed = v * 16;
    const step = () => { root.scrollTop -= speed; speed *= 0.94; flingLoop.current = Math.abs(speed) > 0.4 ? requestAnimationFrame(step) : 0; };
    cancelAnimationFrame(flingLoop.current);
    flingLoop.current = requestAnimationFrame(step);
  };
  const endGesture = () => {
    const g = gest.current;
    if (g !== null) window.clearTimeout(g.timer);
    gest.current = null;
    if (edgeLoop.current !== 0) { cancelAnimationFrame(edgeLoop.current); edgeLoop.current = 0; }
    setDrag(null);
    setLens(null);
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (flingLoop.current !== 0) { cancelAnimationFrame(flingLoop.current); flingLoop.current = 0; }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size >= 2) {
      /* two fingers: scroll and zoom, never a mark — also when one finger had begun to mark (nothing is taken) */
      endGesture();
      pinch.current = { d: distance(), z: zoom, y: middle(), t: e.timeStamp, v: 0 };
      return;
    }
    let start = startOf(e.target);
    if (start.on === 'none') start = nearStart(e.target, e.clientX, e.clientY);
    const kind = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
    const g: Gest = { id: e.pointerId, kind, start, points: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], decided: null, timer: 0, marking,
      lines: null, hit: null, offset: { x: 0, y: 0 }, at: { x: e.clientX, y: e.clientY }, range: null, v: 0, base: null };
    gest.current = g;
    if (start.on === 'h') {
      /* a handle keeps the place where the finger took it: the end of the word, not the finger, follows (the finger is below it) */
      const lines = measure(start.t);
      const b = boxOfWord(lines, start.w, start.end);
      const root = rootRef.current;
      if (b !== null && root !== null) {
        const r = root.getBoundingClientRect();
        const ax = (start.end === 'a' ? b.box.l + 1 : b.box.r - 1) + r.left - root.scrollLeft;
        const ay = (b.box.t + b.box.b) / 2 + r.top - root.scrollTop;
        g.offset = { x: ax - e.clientX, y: ay - e.clientY };
        g.hit = { w: start.w, line: b.line };
      }
      const piece = start.seg === null ? null : run.seg(start.seg);
      g.base = start.seg === null ? range : piece === undefined || piece === null ? null : { t: piece.t, a: piece.a, b: piece.b };
      g.lines = lines;
      capture(e);
      e.preventDefault();
    }
    /* 2026-12-24 (MAP-USE-ORDER §4) — a finger resting on a word no longer begins a range: a slow tap is a tap */
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (p !== null && fingers.current.size >= 2) {
      /* two fingers: the text goes with them, and further apart / closer together one level of zoom */
      const root = rootRef.current;
      const y = middle();
      const dy = y - p.y;
      if (root !== null && dy !== 0) root.scrollTop -= dy;
      p.v = 0.7 * (dy / Math.max(1, e.timeStamp - p.t)) + 0.3 * p.v;
      p.y = y;
      p.t = e.timeStamp;
      const step = pinchStep(p.d, distance());
      if (step !== 0) { zoomTo(p.z + step); pinch.current = { ...p, d: distance(), z: Math.max(0, Math.min(2, p.z + step)) as ZoomLevel }; }
      return;
    }
    const g = gest.current;
    if (g === null || g.id !== e.pointerId) return;
    const last = g.points[g.points.length - 1]!;
    g.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    g.at = { x: e.clientX, y: e.clientY };
    const away = Math.hypot(e.clientX - g.points[0]!.x, e.clientY - g.points[0]!.y) > slopOf(g.kind);
    if (g.decided === null) {
      if (g.start.on === 'h') {
        if (away) { g.decided = 'handle'; startEdge(); if (g.kind !== 'mouse') setLens({ t: g.start.t, w: g.start.w }); }
      } else if (g.start.on === 'w') {
        const d = classify({ kind: g.kind, fingers: fingers.current.size, points: g.points, ended: false, marking: g.marking });
        if (d === 'scroll') { endGesture(); return; }
        if (d === 'mark' || d === 'range' || d === 'hold') {
          if (locked) { endGesture(); return; }
          window.clearTimeout(g.timer);
          g.decided = d;
          capture(e);
          const s = g.start;
          g.lines = measure(s.t);
          const first = inView(g.points[0]!.x, g.points[0]!.y);
          const h0 = wordAtPoint(g.lines, first.x, first.y);
          const own = boxOfWord(g.lines, s.w);
          g.hit = h0 !== null && h0.w === s.w ? h0 : own === null ? null : { w: s.w, line: own.line };
          g.range = { t: s.t, a: s.w, b: s.w };
          setDrag(g.range);
          if (g.kind !== 'mouse') setLens({ t: s.t, w: s.w });
          startEdge();
        }
      } else if (away) {
        /* 2026-12-25 — with a tool that marks, one finger beside the words (or on a number) scrolls the text by hand */
        if (!g.marking || g.kind === 'mouse') { endGesture(); return; }
        g.decided = 'pan';
        capture(e);
      }
    }
    if (g.decided === 'pan') {
      const root = rootRef.current;
      const dy = e.clientY - last.y;
      if (root !== null) root.scrollTop -= dy;
      g.v = 0.7 * (dy / Math.max(1, e.timeStamp - last.t)) + 0.3 * g.v;
      return;
    }
    if (g.decided === 'mark' || g.decided === 'range' || g.decided === 'hold' || g.decided === 'handle') followNow(g);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2 && pinch.current !== null) { const v = pinch.current.v; pinch.current = null; fling(v); }
    const g = gest.current;
    if (g === null || g.id !== e.pointerId) return;
    g.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const s = g.start;
    const decided = g.decided ?? (s.on === 'w' ? classify({ kind: g.kind, fingers: 1, points: g.points, ended: true, marking: g.marking }) : 'tap');
    const dragged = g.range;
    const v = g.v;
    endGesture();
    if (decided === 'pan') { fling(v); return; }
    if (decided === 'tap' || decided === 'pending') {
      if (s.on === 'w') tapWord(s.t, s.w, e.shiftKey || e.ctrlKey || e.metaKey);
      else if (s.on === 'h' && !locked) setArmed(armed !== null && armed.seg === s.seg && armed.end === s.end ? null : { t: s.t, seg: s.seg, end: s.end });
      else if (s.on === 'cut') doCut(s);
      else if (s.on === 'num') follow(s.link, s.from);
      else if (s.on === 'line') tapLink(nearestLine(e.clientX, e.clientY) ?? s.link);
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

  /* 2026-12-25 — while a tool that marks is in the hand, the bench's message line says how: drag from the first word to the last */
  const hint = marking ? t('textLab.view.markLine', { name: hand?.group?.name || hand?.tool.label || '' }) : null;
  useEffect(() => { host.toolHint(hint); }, [host, hint]);
  useEffect(() => () => host.toolHint(null), [host]);

  /* a drag that marks or a handle pulled must not scroll the page; two fingers zoom here, not the page */
  useEffect(() => {
    const root = rootRef.current;
    if (root === null) return undefined;
    const touch = (e: TouchEvent) => {
      const d = gest.current?.decided;
      if (e.cancelable && (e.touches.length >= 2 || d === 'mark' || d === 'range' || d === 'hold' || d === 'handle' || d === 'pan' || gest.current?.start.on === 'h')) e.preventDefault();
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
    } else if ((k === 's' || k === 'S') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      /* 2026-12-25 — the chosen piece cut in two before the word of the cursor */
      const g = chosenPiece?.g;
      if (g !== undefined && run.world.kit.split && c.t === g.t && c.w > g.a && c.w <= g.b) doCut({ kind: 'split', before: c.w, seg: g.id }); else done = false;
    } else if ((k === 'j' || k === 'J') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      /* 2026-12-25 — the chosen piece joined with the piece of its group right after it (else right before it) */
      const g = chosenPiece?.g;
      const other = g === undefined ? null : besideOf(run, g);
      if (g !== undefined && other !== null) doCut({ kind: 'join', before: Math.max(g.a, other.a), seg: g.id, other: other.id }); else done = false;
    } else if (k === 'v' || k === 'V') tapVerse(c.t, verseOf(text, c.w));
    else if (k === 'n' || k === 'N') {
      const g = piecesAt(run, c.t, c.w).find((x) => state.links.some((l) => l.a === x.id || l.b === x.id));
      const l = g === undefined ? undefined : state.links.find((y) => y.a === g.id || y.b === g.id);
      if (g !== undefined && l !== undefined) follow(l.id, g.id); else done = false;
    } else if (k === 'l' || k === 'L') {
      /* the links at this word one after the other: chosen (Delete on the bench takes the chosen one away) */
      const ids = [...new Set(piecesAt(run, c.t, c.w).flatMap((g) => state.links.filter((l) => l.a === g.id || l.b === g.id).map((l) => l.id)))];
      if (ids.length === 0) done = false;
      else { const now = ids.findIndex((id) => pickedLinks.has(id)); tapLink(ids[(now + 1) % ids.length]!); }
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
  const section = (text: TextSource, verses?: readonly [number, number], first = false) => (
    <TextSection key={text.id} run={run} text={text} look={look} range={shownRange?.t === text.id ? shownRange : null}
      rangeTone={drag !== null ? handTone : ''} rangeHandles={!locked && drag === null && range !== null}
      handles={handles} armed={armed === null ? null : { seg: armed.seg, end: armed.end }} layerMarks={layerMarks}
      ghost={ghostRun === null ? undefined : ghost} cursor={cursor} picked={picked} flash={flash} found={found.get(text.id)}
      only={view.only} locked={locked} verses={verses} head={verses === undefined && host.texts.length > 1} linkTitle={linkTitle}
      noteLabel={t('textLab.note')} verseButtons numbered={(id) => !lineIds.has(id)} pickedLinks={pickedLinks} paleLinks={paleLinks}
      paleGroups={paleGroups} lead={first ? lead : null} cuts={cuts} cutLabel={cutLabel} />
  );
  const cutLabel = { split: t('textLab.view.split'), join: t('textLab.view.join') };
  /* the window above the finger: the word under it, between its neighbours (the finger covers the word itself) */
  const lensText = lens === null ? null : run.text(lens.t);
  const lensWord = (w: number) => (lensText == null || w < 0 || w >= lensText.words ? '' : wordAt(lensText, w));

  let body: ReactNode;
  if (zoom === 0) body = host.texts.map((text) => <Overview key={text.id} text={text} run={run} look={look} only={view.only} pale={paleGroups} lead={text === host.texts[0] ? lead : null} found={found.get(text.id)} many={host.texts.length > 1}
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
        {lead}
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
  } else body = host.texts.map((text, i) => <Fragment key={text.id}>{section(text, undefined, i === 0)}</Fragment>);

  /* the lines of the links, over the words (they run only in the gaps and the margin); a wide stroke that cannot be seen takes the tap */
  const lines = routes.length === 0 ? null : (
    <svg className="txo-lines" width={Math.ceil(Math.max(...routes.map((r) => r.box.r)) + 12)} height={Math.ceil(Math.max(...routes.map((r) => r.box.b)) + 12)} aria-hidden="true" focusable="false">
      {routes.map((r) => {
        const l = state.links.find((x) => x.id === r.id);
        if (l === undefined) return null;
        const ki = Math.max(0, kit.linkKinds.findIndex((k) => k.id === l.kind));
        const asked = run.flagged(l.id);
        const g = ['txo-link', `tx-${toneOf(kit.linkKinds[ki]?.color ?? '', ki)}`, ...(pickedLinks.has(l.id) ? ['is-picked'] : []), ...(paleLinks.has(l.id) ? ['is-pale'] : []),
          ...(asked ? ['is-asked'] : []), ...(flash.has(l.a) && flash.has(l.b) ? ['is-flash'] : [])].join(' ');
        const dash = DASHES[ki % DASHES.length]!;
        return (
          <g key={l.id} className={g} data-line-of={l.id}>
            <path className="txo-link-line" d={r.d} strokeDasharray={dash === '' ? undefined : dash} />
            {r.ends.map(([x, y], i) => <circle key={i} className="txo-link-end" cx={x} cy={y} r={3} />)}
            {asked && <text className="txo-link-ask" x={r.mid[0]} y={r.mid[1] + 10}>?</text>}
            <path className="txo-link-hit" d={r.d} data-line={l.id}><title>{`${linkTitle(l.kind)} ${l.n}`}</title></path>
          </g>
        );
      })}
    </svg>
  );

  const cls = ['tx', 'txo', `is-zoom-${zoom}`, ...(locked ? ['is-locked'] : []), ...(view.only !== null ? ['is-only'] : []), ...(marking ? ['is-marking'] : []), ...(drag !== null ? ['is-dragging'] : []),
    ...(lining ? ['is-lining'] : []), ...(benched ? ['is-benched'] : [])].join(' ');
  return (
    <div ref={rootRef} className={cls} tabIndex={0} role="group" aria-label={t('textLab.view.label', { name: object.name })}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} data-txo={object.id}>
      {armed !== null && !benched && <p className="tx-say">{t('textLab.view.armed')}</p>}
      {body}
      {lines}
      {lens !== null && lensText != null && (
        <span ref={lensRef} className="txo-lens" aria-hidden="true">
          <span className="txo-lens-side">{lensWord(lens.w - 1)}</span> <b>{lensWord(lens.w)}</b> <span className="txo-lens-side">{lensWord(lens.w + 1)}</span>
        </span>
      )}
    </div>
  );
}

/** The overview: per verse its number and a band of the words, coloured by their groups (the letters beside: never by colour alone). */
function Overview(p: { readonly text: TextSource; readonly run: TextRun; readonly look: (g: TextSeg) => PieceLook | null; readonly only: string | null; readonly pale?: ReadonlySet<string>; readonly lead?: ReactNode; readonly found?: ReadonlySet<number>; readonly many: boolean; readonly onOpen: (vi: number) => void }) {
  const t = useT();
  const segs = p.run.state().segs.filter((g) => g.t === p.text.id);
  return (
    <section className="txo-over" data-tx={p.text.id} aria-label={p.text.label}>
      {p.many && <h4 className="tx-head">{p.text.label}</h4>}
      {p.lead}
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
                const pale = (p.only !== null && !on.some((g) => g.cat === p.only)) || (on.length > 0 && on.every((g) => g.cat !== null && p.pale?.has(g.cat) === true));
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
