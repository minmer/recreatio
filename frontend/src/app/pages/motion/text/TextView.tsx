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
 *
 * 2026-12-26 (owner: "something like a table where we can move the different texts", "a really zoom in, zoom out", "a scroll inside") —
 * - SEVERAL TEXTS LIE AS SHEETS ON A TABLE (`textTable.ts`, `TextSheet.tsx`): folded or not, small to whole (the text scrolls inside its
 *   sheet), moved by the grip, its arrow keys or buttons; on a wide screen in up to three columns, on a phone in one. The bar above
 *   them folds all; it stands beside the bench's circle, so nothing lies under that;
 * - THE LETTERS GROW AND SHRINK SMOOTHLY: two fingers moved apart or together, Ctrl+wheel, − and + of the bench, the keys + and −; the
 *   word under the fingers stays there. The overview and the one verse (levels 0 and 2) are only what a kit's `show: zoom` lays open;
 * - every place inside a text is measured in ITS SCROLLER (`frameOf`: the sheet's body, or the view), so a drag, a handle and the
 *   scrolling at an edge work in a sheet as in the view; what a sheet has no more to scroll goes on to the table;
 * - a link inside one text is drawn in its sheet and scrolls with it; a link between two sheets runs in the strip between the columns
 *   (`layAcross`) and ends at the sheet's edge while its words are folded away or scrolled out; sheets with a column between them
 *   keep the link's number.
 *
 * 2026-12-26 (owner: "arrows between texts must not run across the text and must show clearly what rests on what") — A LINK STANDS
 * BESIDE THE TEXT (`textLines.ts`): its passages underlined, its small number under each of them and beside each in the margin, all in
 * one colour; the line only in the margin or the strip. An arrow points at the passage that carries (`TextRun.carrier`), the end that
 * rests on it is round. The link that is chosen stands out, the others go back; a tap on its line or on any of its numbers chooses it.
 */

import { Fragment, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LINK_KIND, type Address, type BenchGroup, type ObjectViewProps } from '../bench/benchTypes';
import { TEXT_LINES, verseOf, wordAt, type TextSource } from './textModel';
import { readTextState, TextRun, type TextSeg } from './textRun';
import { TextSection, type PieceLook, type TextCut, type WordRange } from './TextSection';
import { besideOf, besidePieces, otherEnd, piecesAt, readTextAt, tapAt, takesWords, verseAt, type TextAt, type TextHost } from './textBench';
import { classify, GESTURE, pinchFactor, pinchStep, slopOf, type Gesture, type PathPoint } from './textGestures';
import { boxOfWord, edgeSpeed, lineBoxesOf, wordAtPoint, type TextLineBox, type WordBox, type WordHit } from './textHit';
import { distanceTo, layAcross, layInside, linesOf, sidesOf, type AcrossEnd, type AcrossLink, type EndLook, type LineBox, type LinkBadge, type LinkMark, type LinkOut, type LinkRoute, type LinkToDraw } from './textLines';
import { TextSheet } from './TextSheet';
import { arranged, clampScale, columnsFor, laid, limitOf, moved, nextSize, sizeOf, ZOOM, type SheetSize, type SheetWay } from './textTable';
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
  | { readonly on: 'line'; readonly link: string; /** On one of its numbers: this link, whatever line lies nearer. */ readonly sure: boolean }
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
  /** 2026-12-26 — what scrolls under it: the sheet it began on, or the view. */
  frame: HTMLElement | null;
}

/** 2026-12-26 — two fingers on the text: how they stand, and (once they zoom) the word that stays under them. */
interface Pinch { d: number; z: ZoomLevel; y: number; t: number; v: number; scale: number; zooming: boolean; hold: Hold | null; readonly frame: HTMLElement | null }
/** A word of the text and how far its top lies from the point it is held at. */
interface Hold { readonly el: HTMLElement; readonly dy: number }
/** 2026-12-26 — a sheet on its way with the grip: where it would be laid (`col` past the used ones: a column of its own). */
interface Carry { readonly id: string; readonly col: number; readonly index: number }
/** A link as drawn: over the table ('') or in the sheet of a text. */
interface Drawn { readonly on: string; readonly route: LinkRoute }
/** A passage of a link as marked, in what scrolls its text. */
interface Marked { readonly on: string; readonly mark: LinkMark }
/** What the links look like now. */
interface Drawing { readonly routes: readonly Drawn[]; readonly marks: readonly Marked[] }
const NO_LINKS: Drawing = { routes: [], marks: [] };

/** The zoom a pinch or a key asks for (the bench keeps it; `onZoom` where the bench gives it, else this view keeps it). */
type ZoomLevel = 0 | 1 | 2;

type Props = ObjectViewProps;

/** Scrolls a sheet, and the table with what the sheet has no more to give. */
function scrollBoth(frame: HTMLElement | null, root: HTMLElement, by: number, on = true) {
  let rest = by;
  if (frame !== null && frame !== root) { const was = frame.scrollTop; frame.scrollTop = was + by; rest = by - (frame.scrollTop - was); if (Math.abs(rest) < 1) return; }
  if (on) root.scrollTop += rest;
}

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
  if (line != null) return { on: 'line', link: line.getAttribute('data-line') ?? '', sure: line.hasAttribute('data-line-sure') };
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
  /* -- 2026-12-26 — the table: the sheets and the size of the letters ----------------------------------------------------------- */
  const table = host.look();
  useEffect(() => host.onLook(bump), [host]);
  const onTable = zoom === 1 && host.texts.length > 1;
  const rem = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const cols = columnsFor(props.size.width, host.texts.length, rem);
  const places = arranged(table.places, host.texts.map((x) => x.id), cols, (id) => host.texts.find((x) => x.id === id)?.words ?? 0);
  const usedCols = places.filter((c) => c.length > 0).length;
  const columnOf = (tx: string) => places.findIndex((c) => c.includes(tx));
  const isFolded = (tx: string) => onTable && table.folded.includes(tx);
  /** How tall each text is, and the room of the table (measured after the layout; the sizes of the sheets follow from it). */
  const [measured, setMeasured] = useState<{ readonly room: number; readonly high: Readonly<Record<string, number>> }>({ room: 0, high: {} });
  /** What the sheets were scrolled to, and what had the focus, across a change of the table (a sheet laid elsewhere is drawn anew). */
  const scrolls = useRef(new Map<string, number>());
  const again = useRef<{ readonly focus: string | null } | null>(null);
  const setTable = (next: Partial<typeof table>, focus: string | null = null) => {
    rootRef.current?.querySelectorAll<HTMLElement>('.txo-sheet').forEach((el) => { const b = el.querySelector<HTMLElement>('.txo-sheet-body'); if (b !== null) scrolls.current.set(el.dataset.sheet!, b.scrollTop); });
    again.current = { focus };
    host.setLook({ ...host.look(), ...next });
  };
  const sheetIn = (tx: string): HTMLElement | null => rootRef.current?.querySelector<HTMLElement>(`.txo-sheet[data-sheet="${CSS.escape(tx)}"]`) ?? null;
  /** What scrolls the text `tx`: its sheet's body, else the view. */
  const frameOf = (tx: string): HTMLElement | null => sheetIn(tx)?.querySelector<HTMLElement>('.txo-sheet-body') ?? rootRef.current;
  /** Where the seen part of a text begins and ends (px of the window). */
  const seen = (tx: string): { top: number; bottom: number } => {
    const root = rootRef.current!;
    const r = root.getBoundingClientRect();
    let top = Math.max(r.top, root.querySelector('.txo-bar')?.getBoundingClientRect().bottom ?? r.top);
    let bottom = r.bottom;
    const sheet = sheetIn(tx);
    if (sheet !== null) { top = Math.max(top, sheet.querySelector('.txo-sheet-head')!.getBoundingClientRect().bottom); bottom = Math.min(bottom, sheet.getBoundingClientRect().bottom); }
    return { top, bottom };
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

  /* -- links: chosen, pale, drawn beside the text (`textLines.ts`) --------------------------------------------------------------- */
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
  /* 2026-12-26 — sheets with another column between them: the number (a line would run over the text in the middle) */
  const near = (a: TextSeg, b: TextSeg): boolean => !onTable || a.t === b.t || Math.abs(columnOf(a.t) - columnOf(b.t)) <= 1;
  const drawable = zoom === 0 ? [] : state.links.filter((l) => inSight(run.seg(l.a)) && inSight(run.seg(l.b)) && near(run.seg(l.a)!, run.seg(l.b)!));
  const asLines = drawable.length <= LINES_MOST ? drawable : [];
  const lineIds = new Set(asLines.map((l) => l.id));
  const [drawing, setDrawing] = useState<Drawing>(NO_LINKS);
  const { routes, marks: linkMarks } = drawing;
  /** What the end of link `l` at piece `id` says. */
  const endLook = (l: (typeof state.links)[number], id: string): EndLook => { const carrier = run.carrier(l); return carrier === null ? 'joined' : carrier === id ? 'carries' : 'rests'; };
  /** The signs of a link's number under its words ("?": it is asked to be explained). */
  const numberOf = (l: (typeof state.links)[number]) => `${l.n}${run.flagged(l.id) ? '?' : ''}`;
  const across = onTable && asLines.some((l) => run.seg(l.a)?.t !== run.seg(l.b)?.t);
  const [tick, retick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const root = rootRef.current;
    if (root === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => retick());
    ro.observe(root);
    root.querySelectorAll('.tx-text, .txo-bar').forEach((el) => ro.observe(el));
    void document.fonts?.ready.then(() => retick());
    return () => ro.disconnect();
  }, [zoom, host.texts.length, table]);
  /* a sheet scrolled inside: the lines from sheet to sheet follow (those inside a sheet scroll with it) */
  useEffect(() => {
    const root = rootRef.current;
    if (root === null || !across) return undefined;
    let frame = 0;
    const go = (e: Event) => { if (e.target !== root && frame === 0) frame = requestAnimationFrame(() => { frame = 0; retick(); }); };
    root.addEventListener('scroll', go, { capture: true, passive: true });
    return () => { root.removeEventListener('scroll', go, { capture: true }); cancelAnimationFrame(frame); };
  }, [across]);
  /* the room of the table and the sizes of its sheets; what a changed table was scrolled to comes back */
  useMeasure(() => {
    const root = rootRef.current;
    if (root === null) return;
    if (live.current === null) root.style.setProperty('--txo-k', String(table.scale));
    if (!onTable) { again.current = null; return; }
    const bar = root.querySelector<HTMLElement>('.txo-bar')?.offsetHeight ?? 0;
    const room = Math.max(0, root.clientHeight - bar - rem);
    for (const z of [0, 1, 2] as const) root.style.setProperty(`--txo-h${z}`, `${limitOf(z, room, rem)}px`);
    root.style.setProperty('--txo-bar-h', `${bar}px`);
    const high: Record<string, number> = {};
    root.querySelectorAll<HTMLElement>('.txo-sheet').forEach((el) => { const b = el.querySelector<HTMLElement>('.txo-sheet-body'); if (b !== null) high[el.dataset.sheet!] = b.scrollHeight; });
    if (room !== measured.room || JSON.stringify(high) !== JSON.stringify(measured.high)) setMeasured({ room, high });
    const back = again.current;
    if (back === null) return;
    again.current = null;
    root.querySelectorAll<HTMLElement>('.txo-sheet').forEach((el) => { const b = el.querySelector<HTMLElement>('.txo-sheet-body'); const to = scrolls.current.get(el.dataset.sheet!); if (b !== null && to !== undefined) b.scrollTop = to; });
    if (back.focus !== null) { const [tx, what] = JSON.parse(back.focus) as [string, string]; const el = sheetIn(tx); (el?.querySelector<HTMLElement>(`${what}:not(:disabled)`) ?? el?.querySelector<HTMLElement>('.txo-grip'))?.focus({ preventScroll: true });
      /* its head in sight, below the bar */
      const h = el?.querySelector('.txo-sheet-head')?.getBoundingClientRect();
      const { top, bottom } = seen('');
      if (h !== undefined && h.top < top) root.scrollTop -= top - h.top; else if (h !== undefined && h.bottom > bottom - 6 * rem) root.scrollTop += h.bottom - bottom + 6 * rem;
    }
  });
  useMeasure(() => {
    const root = rootRef.current;
    const v = root?.querySelector<HTMLElement>('.tx-v') ?? null;
    if (root == null || v === null || asLines.length === 0) { if (drawing !== NO_LINKS) setDrawing(NO_LINKS); return; }
    const boxIn = (frame: HTMLElement) => { const o = frame.getBoundingClientRect(); return (r: DOMRect): LineBox => ({ l: r.left - o.left + frame.scrollLeft, r: r.right - o.left + frame.scrollLeft, t: r.top - o.top + frame.scrollTop, b: r.bottom - o.top + frame.scrollTop }); };
    const linesIn = (g: TextSeg, toBox: (r: DOMRect) => LineBox): LineBox[] => {
      const scope = root.querySelector(`.tx-text[data-tx="${CSS.escape(g.t)}"]`);
      const words: LineBox[] = [];
      if (scope !== null) for (let w = g.a; w <= g.b; w += 1) {
        const el = scope.querySelector(`[data-w="${w}"]`);
        if (el !== null) words.push(toBox(el.getBoundingClientRect()));
      }
      return linesOf(words);
    };
    const next: Drawn[] = [];
    const nextMarks: Marked[] = [];
    /* a link from sheet to sheet: by which side it leaves each of them (in one column by the margin nearer to its words) */
    const over = boxIn(root);
    const between = asLines.flatMap((l) => {
      const [ga, gb] = [run.seg(l.a)!, run.seg(l.b)!];
      const [sa, sb] = ga.t === gb.t ? [null, null] : [sheetIn(ga.t), sheetIn(gb.t)];
      if (sa === null || sb === null) return [];
      const [a, b] = [over(sa.getBoundingClientRect()), over(sb.getBoundingClientRect())];
      const from = [ga, gb].flatMap((g) => linesIn(g, over).slice(0, 1).map((x) => (x.l + x.r) / 2));
      const mean = from.reduce((n, x) => n + x, 0) / Math.max(1, from.length);
      return [{ l, pieces: [ga, gb] as const, boxes: [a, b] as const, sides: sidesOf(a, b, from.length === 0 || mean <= (a.l + a.r) / 2 ? 'l' : 'r') }];
    });
    const docked = new Map<string, { readonly x: number; readonly y: number }>();
    /* inside one text: in its own scroller, with the ends there of the links that go on to another sheet */
    for (const x of host.texts) {
      const own = asLines.filter((l) => run.seg(l.a)!.t === x.id && run.seg(l.b)!.t === x.id);
      const sec = root.querySelector<HTMLElement>(`.tx-text[data-tx="${CSS.escape(x.id)}"]`);
      const frame = frameOf(x.id);
      if (sec === null || frame === null) continue;
      const toBox = boxIn(frame);
      const s = toBox(sec.getBoundingClientRect());
      const piece = (l: (typeof state.links)[number], id: string): LinkToDraw['ends'][number] => ({ key: id, lines: linesIn(run.seg(id)!, toBox), look: endLook(l, id) });
      const out = between.flatMap(({ l, pieces, sides }): LinkOut[] => { const i = pieces.findIndex((g) => g.t === x.id); return i < 0 ? [] : [{ id: l.id, chars: numberOf(l).length, end: piece(l, pieces[i]!.id), side: sides[i]! }]; });
      if (own.length === 0 && out.length === 0) continue;
      /* the circles and buttons of the bench over the beginning of the text: no number under them (SCREEN §3) */
      const cs = frame === root ? props.corners : undefined;
      const free = { l: cs !== undefined && cs.tl.w > 0 ? cs.tl.h : 0, r: cs !== undefined && cs.tr.w > 0 ? cs.tr.h : 0 };
      const laid = layInside(own.map((l) => ({ id: l.id, chars: numberOf(l).length, ends: [piece(l, l.a), piece(l, l.b)] as const })), out,
        { left: s.l, right: s.r, room: Math.max(rem, Math.min(s.l, frame.clientWidth - s.r)), size: rem, free });
      const on = frame === root ? '' : x.id;
      for (const route of laid.routes) next.push({ on, route });
      for (const mark of laid.marks) nextMarks.push({ on, mark });
      /* where the others leave the text, in px of the table */
      const at0 = over(frame.getBoundingClientRect());
      for (const [id, d] of laid.docks) docked.set(`${id}|${x.id}`, { x: d.x - frame.scrollLeft + at0.l, y: d.y - frame.scrollTop + at0.t });
    }
    /* from sheet to sheet: over the table, in the strips between the columns */
    if (between.length > 0) {
      const strip = Math.min(parseFloat(getComputedStyle(root.querySelector('.txo-table')!).columnGap) || rem, parseFloat(getComputedStyle(root).paddingLeft) || rem);
      const links = between.map(({ l, pieces, boxes, sides }): AcrossLink => {
        const end = (i: 0 | 1): AcrossEnd => {
          const g = pieces[i]; const box = boxes[i];
          const body = sheetIn(g.t)?.querySelector<HTMLElement>('.txo-sheet-body') ?? null;
          const mine = { sheet: g.t, l: box.l, r: box.r, side: sides[i], look: endLook(l, g.id) };
          const dock = docked.get(`${l.id}|${g.t}`);
          /* folded: at its head; scrolled out: at the edge behind which its words lie */
          if (body === null || dock === undefined) return { ...mine, tip: null, y: (box.t + box.b) / 2, top: box.t, bottom: box.b };
          const b = over(body.getBoundingClientRect());
          const inside = dock.y >= b.t + rem / 2 && dock.y <= b.b - rem / 2;
          return { ...mine, tip: inside ? dock.x : null, y: inside ? dock.y : dock.y < b.t + rem / 2 ? b.t : b.b, top: b.t, bottom: b.b };
        };
        return { id: l.id, chars: numberOf(l).length, ends: [end(0), end(1)] };
      });
      for (const route of layAcross(links, { size: rem, gap: strip })) next.push({ on: '', route });
    }
    const now: Drawing = { routes: next, marks: nextMarks };
    if (JSON.stringify(now) !== JSON.stringify(drawing)) setDrawing(now);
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
    /* scrolled out of its sheet it is not drawn: nothing may hang over the sheet beside it */
    const inSheet = <R extends { y: number; h: number }>(tx: string, r: R | null): R | null => {
      const body = tx === '' ? null : sheetIn(tx)?.querySelector('.txo-sheet-body') ?? null;
      if (r === null || body === null) return r;
      const b = body.getBoundingClientRect();
      return r.y + r.h < b.top + 4 || r.y > b.bottom - 4 ? null : r;
    };
    if (x.kind === 'range') {
      const scope = root.querySelector(`[data-tx="${CSS.escape(x.t)}"]`);
      const els: Element[] = [];
      for (let w = x.a; scope !== null && w <= x.b; w += 1) { const el = scope.querySelector(`[data-w="${w}"]`); if (el !== null) els.push(el); }
      return inSheet(x.t, union(els));
    }
    if (x.kind === 'mark') return inSheet(run.seg(x.mark)?.t ?? '', union([...root.querySelectorAll(`[data-seg="${CSS.escape(x.mark)}"]`)]));
    if (x.kind === 'link') {
      const drawn = routes.find((y) => y.route.id === x.link);
      const on = drawn === undefined || drawn.on === '' ? root : frameOf(drawn.on);
      if (drawn !== undefined && on !== null) {
        const r = drawn.route;
        const box = on.getBoundingClientRect();
        return inSheet(drawn.on, { x: box.left - on.scrollLeft + r.box.l, y: box.top - on.scrollTop + r.box.t, w: r.box.r - r.box.l, h: r.box.b - r.box.t });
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
    /* the bar above the table is as high as the circle and the small row that stand on it */
    set('--txo-bar-min', Math.max(tl?.h ?? 0, tr?.h ?? 0));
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
    const frame = frameOf(tx);
    if (frame === root || frame === null) { const r = root.getBoundingClientRect(); root.scrollTop += el.getBoundingClientRect().top - r.top - r.height / 3; return; }
    /* on the table: the sheet scrolls to it, then the table — each only when the word is not seen well */
    const own = el.offsetHeight;
    const f = frame.getBoundingClientRect();
    const y = el.getBoundingClientRect().top - f.top;
    if (y < own || y > f.height - 2 * own) frame.scrollTop += y - f.height / 3;
    const r = root.getBoundingClientRect();
    const top = seen(tx).top - r.top;
    const e = el.getBoundingClientRect().top - r.top;
    if (e < top + own / 2 || e > r.height - Math.max(2 * own, props.corners?.br.h ?? 0)) root.scrollTop += e - Math.max(top + own, r.height / 3);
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
    if (isFolded(tx)) setTable({ folded: table.folded.filter((x) => x !== tx) });
    setFlash(new Set(pieces));
    bump();
  };
  useEffect(() => { if (flash.size === 0) return undefined; const id = window.setTimeout(() => setFlash(new Set()), 1700); return () => window.clearTimeout(id); }, [flash]);
  useEffect(() => host.onReveal((x) => {
    if (x.kind === 'range') show(x.t, x.a, []);
    else if (x.kind === 'mark') { const g = run.seg(x.mark); if (g !== undefined) show(g.t, g.a, [g.id]); }
    else if (x.kind === 'link') { const l = run.state().links.find((y) => y.id === x.link); const g = l === undefined ? undefined : run.seg(l.a); if (g !== undefined && l !== undefined) show(g.t, g.a, [l.a, l.b]); }
  }), [host, run, zoom, table]); // eslint-disable-line react-hooks/exhaustive-deps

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
    let best: { id: string; d: number } | null = null;
    for (const { on, route } of routes) {
      const frame = on === '' ? root : frameOf(on);
      if (frame === null) continue;
      const box = frame.getBoundingClientRect();
      const d = distanceTo(route, x - box.left + frame.scrollLeft, y - box.top + frame.scrollTop);
      if (best === null || d < best.d) best = { id: route.id, d };
    }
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
  const pinch = useRef<Pinch | null>(null);
  /* 2026-12-25 — only an open text marks with one finger (a locked one scrolls as always) */
  const marking = hand !== null && !locked && takesWords(hand.takes);
  const distance = () => { const p = [...fingers.current.values()]; return p.length < 2 ? 0 : Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y); };
  const middle = () => { const p = [...fingers.current.values()]; return p.length < 2 ? { x: 0, y: 0 } : { x: (p[0]!.x + p[1]!.x) / 2, y: (p[0]!.y + p[1]!.y) / 2 }; };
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
  /** The same in the px of what scrolls text `tx` (its sheet, or the view): where its words stay while anything scrolls. */
  const inText = (tx: string, x: number, y: number) => {
    const frame = frameOf(tx);
    if (frame === null) return { x, y };
    const r = frame.getBoundingClientRect();
    return { x: x - r.left + frame.scrollLeft, y: y - r.top + frame.scrollTop };
  };
  /** The words of text `tx` as drawn now, line by line. */
  const measure = (tx: string): TextLineBox[] => {
    const root = rootRef.current;
    const scope = root?.querySelector(`.tx-text[data-tx="${CSS.escape(tx)}"]`) ?? null;
    const frame = frameOf(tx);
    if (root == null || scope === null || frame === null) return [];
    const r = frame.getBoundingClientRect();
    const boxes: WordBox[] = [];
    scope.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => {
      const w = Number(el.dataset.w);
      for (const q of el.getClientRects()) boxes.push({ w, l: q.left - r.left + frame.scrollLeft, r: q.right - r.left + frame.scrollLeft, t: q.top - r.top + frame.scrollTop, b: q.bottom - r.top + frame.scrollTop });
    });
    return lineBoxesOf(boxes);
  };
  const sticks = (kind: Gest['kind']) => ({ lineStick: GESTURE.lineStick, wordStick: kind === 'touch' ? GESTURE.wordStick : GESTURE.wordStickFine });
  /** 2026-12-25 — a finger between two words, beside a line or between lines of a text means the nearest word (never a gap). */
  const nearStart = (target: EventTarget | null, x: number, y: number): Start => {
    const el = target instanceof Element ? target : null;
    const sec = el?.closest<HTMLElement>('.tx-text[data-tx]');
    if (sec == null || el?.closest('.tx-head') != null || onHead(target)) return { on: 'none' };
    const p = inText(sec.dataset.tx!, x, y);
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
    const p = inText(s.t, g.at.x + g.offset.x, g.at.y + g.offset.y);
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
    const tx = g.start.on === 'w' || g.start.on === 'h' ? g.start.t : '';
    const frame = frameOf(tx) ?? root;
    const { top, bottom } = seen(tx);
    const v = edgeSpeed(g.at.y, top, bottom, Math.min(GESTURE.edge, (bottom - top) / 6), GESTURE.edgeSpeed);
    if (v !== 0) {
      /* the sheet first; the table only while more of this sheet lies beyond its edge */
      const f = frame.getBoundingClientRect(); const r = root.getBoundingClientRect();
      const more = frame === root || (v > 0 ? f.bottom > r.bottom : f.top < top);
      const was = root.scrollTop + (frame === root ? 0 : frame.scrollTop);
      scrollBoth(frame, root, v, more);
      if (root.scrollTop + (frame === root ? 0 : frame.scrollTop) !== was) followRef.current(g);
    }
    edgeLoop.current = requestAnimationFrame(edgeTick);
  };
  const startEdge = () => { if (edgeLoop.current === 0 && typeof requestAnimationFrame !== 'undefined') edgeLoop.current = requestAnimationFrame(edgeTick); };
  /** A scroll by hand (two fingers, or one beside the text while marking) runs out softly, as the browser's own does. */
  const fling = (v: number, frame: HTMLElement | null) => {
    const root = rootRef.current;
    if (root === null || !(Math.abs(v) >= 0.25) || typeof requestAnimationFrame === 'undefined') return;
    let speed = v * 16;
    const step = () => { scrollBoth(frame, root, -speed); speed *= 0.94; flingLoop.current = Math.abs(speed) > 0.4 ? requestAnimationFrame(step) : 0; };
    cancelAnimationFrame(flingLoop.current);
    flingLoop.current = requestAnimationFrame(step);
  };
  /* -- 2026-12-26 — the letters: smoothly larger and smaller, the word under the point stays there ------------------------------- */
  /** The size while it changes (drawn at once by a CSS variable; kept when the fingers lift or the wheel rests). */
  const live = useRef<number | null>(null);
  const rest = useRef(0);
  const wheelHold = useRef<Hold | null>(null);
  useEffect(() => () => window.clearTimeout(rest.current), []);
  /** The word at a point of the window (else the nearest one of the nearest text). */
  const holdAt = (x: number, y: number): Hold | null => {
    const root = rootRef.current;
    if (root === null) return null;
    let near: { tx: string; d: number } | null = null;
    root.querySelectorAll<HTMLElement>('.tx-text').forEach((el) => {
      const r = (el.closest('.txo-sheet-body') ?? el).getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (near === null || d < near.d) near = { tx: el.dataset.tx!, d };
    });
    const tx = (near as { tx: string } | null)?.tx;
    if (tx === undefined) return null;
    const p = inText(tx, x, y);
    const hit = wordAtPoint(measure(tx), p.x, p.y);
    const el = hit === null ? null : root.querySelector<HTMLElement>(`.tx-text[data-tx="${CSS.escape(tx)}"] [data-w="${hit.w}"]`);
    return el === null ? null : { el, dy: el.getBoundingClientRect().top - y };
  };
  const scaleTo = (k: number, hold: Hold | null, y: number) => {
    const root = rootRef.current;
    if (root === null) return;
    live.current = clampScale(k);
    root.style.setProperty('--txo-k', String(live.current));
    if (hold !== null && hold.el.isConnected) scrollBoth(hold.el.closest<HTMLElement>('.txo-sheet-body'), root, hold.el.getBoundingClientRect().top - (y + hold.dy));
  };
  const keepScale = () => {
    window.clearTimeout(rest.current);
    const k = live.current;
    live.current = null;
    wheelHold.current = null;
    if (k !== null && k !== host.look().scale) host.setLook({ ...host.look(), scale: k });
  };
  /** Nearer or farther by a factor around a point: Ctrl+wheel. */
  const zoomBy = (factor: number, x: number, y: number) => {
    if (zoom !== 1) { zoomTo(1); return; }
    wheelHold.current ??= holdAt(x, y);
    scaleTo((live.current ?? table.scale) * factor, wheelHold.current, y);
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => keepRef.current(), 180);
  };
  const keepRef = useRef(keepScale);
  keepRef.current = keepScale;
  /** One step (−, +, the keys): around the middle of the view, or the word the keys are on. */
  const zoomStep = (by: 1 | -1) => {
    const root = rootRef.current;
    if (zoom !== 1 || root === null) { zoomTo(1); return; }
    const r = root.getBoundingClientRect();
    const y = r.top + r.height / 2;
    keepScale();
    scaleTo(host.look().scale * (by > 0 ? ZOOM.step : 1 / ZOOM.step), holdAt(r.left + r.width / 2, y), y);
    keepScale();
  };

  const endGesture = () => {
    const g = gest.current;
    if (g !== null) window.clearTimeout(g.timer);
    gest.current = null;
    if (edgeLoop.current !== 0) { cancelAnimationFrame(edgeLoop.current); edgeLoop.current = 0; }
    setDrag(null);
    setLens(null);
  };
  /** The sheet a pointer is on (what it scrolls first), and whether it is on a head or the bar (nothing is marked there). */
  const bodyAt = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('.txo-sheet-body') : null);
  const onHead = (target: EventTarget | null): boolean => target instanceof Element && target.closest('.txo-sheet-head, .txo-sheet-ways, .txo-bar') !== null;
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (flingLoop.current !== 0) { cancelAnimationFrame(flingLoop.current); flingLoop.current = 0; }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size >= 2) {
      /* two fingers: scroll and zoom, never a mark — also when one finger had begun to mark (nothing is taken) */
      endGesture();
      pinch.current = { d: distance(), z: zoom, y: middle().y, t: e.timeStamp, v: 0, scale: live.current ?? table.scale, zooming: false, hold: null, frame: bodyAt(e.target) };
      return;
    }
    let start: Start = onHead(e.target) ? { on: 'none' } : startOf(e.target);
    if (start.on === 'none') start = nearStart(e.target, e.clientX, e.clientY);
    const kind = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
    const g: Gest = { id: e.pointerId, kind, start, points: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], decided: null, timer: 0, marking,
      lines: null, hit: null, offset: { x: 0, y: 0 }, at: { x: e.clientX, y: e.clientY }, range: null, v: 0, base: null, frame: bodyAt(e.target) };
    gest.current = g;
    if (start.on === 'h') {
      /* a handle keeps the place where the finger took it: the end of the word, not the finger, follows (the finger is below it) */
      const lines = measure(start.t);
      const b = boxOfWord(lines, start.w, start.end);
      const frame = frameOf(start.t);
      if (b !== null && frame !== null) {
        const r = frame.getBoundingClientRect();
        const ax = (start.end === 'a' ? b.box.l + 1 : b.box.r - 1) + r.left - frame.scrollLeft;
        const ay = (b.box.t + b.box.b) / 2 + r.top - frame.scrollTop;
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
      /* two fingers: the text goes with them; further apart or closer together the letters grow or shrink, the word stays under them */
      const root = rootRef.current;
      const { x, y } = middle();
      const dy = y - p.y;
      p.v = 0.7 * (dy / Math.max(1, e.timeStamp - p.t)) + 0.3 * p.v;
      p.y = y;
      p.t = e.timeStamp;
      if (root === null) return;
      if (p.z !== 1) {
        if (dy !== 0) root.scrollTop -= dy;
        const step = pinchStep(p.d, distance());
        if (step !== 0) { zoomTo(p.z + step); pinch.current = { ...p, d: distance(), z: Math.max(0, Math.min(2, p.z + step)) as ZoomLevel, zooming: false }; }
        return;
      }
      const k = pinchFactor(p.d, distance(), p.zooming);
      if (k === null) { if (dy !== 0) scrollBoth(p.frame, root, -dy); return; }
      /* it zooms from here on, starting from the size it has (no jump by the few px that told it from scrolling) */
      if (!p.zooming) { p.zooming = true; p.d = distance(); p.hold = holdAt(x, y); return; }
      p.v = 0;
      scaleTo(p.scale * k, p.hold, y);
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
      if (root !== null) scrollBoth(g.frame, root, -dy);
      g.v = 0.7 * (dy / Math.max(1, e.timeStamp - last.t)) + 0.3 * g.v;
      return;
    }
    if (g.decided === 'mark' || g.decided === 'range' || g.decided === 'hold' || g.decided === 'handle') followNow(g);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2 && pinch.current !== null) { const { v, frame, zooming } = pinch.current; pinch.current = null; if (zooming) keepScale(); else fling(v, frame); }
    const g = gest.current;
    if (g === null || g.id !== e.pointerId) return;
    g.points.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const s = g.start;
    const decided = g.decided ?? (s.on === 'w' ? classify({ kind: g.kind, fingers: 1, points: g.points, ended: true, marking: g.marking }) : 'tap');
    const dragged = g.range;
    const v = g.v;
    endGesture();
    if (decided === 'pan') { fling(v, g.frame); return; }
    if (decided === 'tap' || decided === 'pending') {
      /* 2026-12-26 — with a tool in the hand a tap means the word, also where a handle's large target lies over it */
      const under = s.on === 'h' && hand !== null ? document.elementsFromPoint(e.clientX, e.clientY).map((el) => (el.matches('.tx-h') ? null : el.closest<HTMLElement>('[data-w]'))).find((el) => el != null) ?? null : null;
      if (s.on === 'h' && under !== null && Number(under.dataset.w) !== s.w) tapWord(s.t, Number(under.dataset.w), false);
      else if (s.on === 'w') tapWord(s.t, s.w, e.shiftKey || e.ctrlKey || e.metaKey);
      else if (s.on === 'h' && !locked) setArmed(armed !== null && armed.seg === s.seg && armed.end === s.end ? null : { t: s.t, seg: s.seg, end: s.end });
      else if (s.on === 'cut') doCut(s);
      else if (s.on === 'num') follow(s.link, s.from);
      else if (s.on === 'line') tapLink(s.sure ? s.link : nearestLine(e.clientX, e.clientY) ?? s.link);
      else if (s.on === 'loc') tapVerse(s.t, s.vi);
      return;
    }
    if (decided === 'handle' && s.on === 'h' && dragged !== null) { moveEnd(s.seg, s.end, s.end === 'a' ? dragged.a : dragged.b); return; }
    if ((decided === 'mark' || decided === 'range' || decided === 'hold') && dragged !== null) takeRange(dragged);
  };
  const cancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2 && pinch.current !== null) { const { zooming } = pinch.current; pinch.current = null; if (zooming) keepScale(); }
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
      zoomRef.current(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY)) * 0.0022), e.clientX, e.clientY);
    };
    root.addEventListener('touchmove', touch, { passive: false });
    root.addEventListener('wheel', wheel, { passive: false });
    return () => { root.removeEventListener('touchmove', touch); root.removeEventListener('wheel', wheel); };
  }, []);
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;
  const stepRef = useRef(zoomStep);
  stepRef.current = zoomStep;
  useEffect(() => host.onZoomStep((by) => stepRef.current(by)), [host]);

  /* -- 2026-12-26 — the sheets: fold, more or less room, move ------------------------------------------------------------------ */
  const [placing, setPlacing] = useState<string | null>(null);
  const [carry, setCarry] = useState<Carry | null>(null);
  const fold = (ids: readonly string[], shut: boolean) => {
    /* what was chosen in a text that is folded away is let go (its box would hang over nothing) */
    if (shut && chosen.some((x) => { const tx = x?.kind === 'range' ? x.t : x?.kind === 'mark' ? run.seg(x.mark)?.t : undefined; return tx !== undefined && ids.includes(tx); })) onSelect(null);
    if (shut && cursor !== null && ids.includes(cursor.t)) setCursor(null);
    if (shut && placing !== null && ids.includes(placing)) setPlacing(null);
    setTable({ folded: shut ? [...new Set([...table.folded, ...ids])] : table.folded.filter((x) => !ids.includes(x)) }, ids.length === 1 ? JSON.stringify([ids[0], '.txo-sheet-name']) : null);
  };
  const sizeNow = (tx: string): SheetSize => sizeOf(table, tx, places[columnOf(tx)] ?? [], cols);
  const sizeNext = (tx: string, by: 1 | -1): SheetSize | null => (measured.room === 0 ? null : nextSize(sizeNow(tx), by, measured.high[tx] ?? 0, measured.room, usedCols > 1 ? (table.size[tx] ?? 0) >= 2 : null, rem));
  const give = (tx: string, by: 1 | -1) => { const to = sizeNext(tx, by); if (to !== null) setTable({ size: { ...table.size, [tx]: to } }); };
  const go = (tx: string, way: SheetWay, from: 'grip' | 'button') => { const next = moved(places, tx, way); if (next !== null) setTable({ places: next }, JSON.stringify([tx, from === 'grip' ? '.txo-grip' : `[data-sheet-way="${way}"]`])); };
  const grab = useRef<{ readonly id: string; readonly pointer: number; readonly x: number; readonly y: number; readonly kind: string; at: { x: number; y: number }; on: boolean; done: boolean } | null>(null);
  const carryLoop = useRef(0);
  useEffect(() => () => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(carryLoop.current); }, []);
  /** Where the sheet would be laid from this point: the column under it (a free one at the right edge), before the first sheet whose middle is below. */
  const landing = (id: string, x: number, y: number): Carry => {
    const root = rootRef.current!;
    const r = root.getBoundingClientRect();
    const own = columnOf(id);
    if (usedCols < cols && (places[own]?.length ?? 0) > 1 && x > r.right - 6 * rem) return { id, col: usedCols, index: 0 };
    const columns = [...root.querySelectorAll<HTMLElement>('.txo-column')];
    let col = 0; let best = Infinity;
    columns.forEach((c, i) => { const q = c.getBoundingClientRect(); const d = Math.max(q.left - x, 0, x - q.right); if (d < best) { best = d; col = i; } });
    const others = [...(columns[col]?.querySelectorAll<HTMLElement>('.txo-sheet') ?? [])].filter((el) => el.dataset.sheet !== id);
    const before = others.findIndex((el) => { const q = el.getBoundingClientRect(); return y < q.top + Math.min(q.height, r.height) / 2; });
    return { id, col, index: before < 0 ? others.length : before };
  };
  const carryOn = (id: string, x: number, y: number) => { const next = landing(id, x, y); setCarry((was) => (was !== null && was.id === next.id && was.col === next.col && was.index === next.index ? was : next)); };
  const carryTick = () => {
    carryLoop.current = 0;
    const d = grab.current; const root = rootRef.current;
    if (d === null || !d.on || root === null) return;
    const r = root.getBoundingClientRect();
    const v = edgeSpeed(d.at.y, seen('').top, r.bottom, Math.min(GESTURE.edge, r.height / 6), GESTURE.edgeSpeed);
    if (v !== 0) { root.scrollTop += v; carryOn(d.id, d.at.x, d.at.y); }
    carryLoop.current = requestAnimationFrame(carryTick);
  };
  const letGo = (lay: boolean) => {
    const d = grab.current;
    if (carryLoop.current !== 0) { cancelAnimationFrame(carryLoop.current); carryLoop.current = 0; }
    if (d !== null && d.on) {
      d.on = false;
      d.done = true;
      window.setTimeout(() => { if (grab.current === d) grab.current = null; }, 60);
      if (lay) { const to = landing(d.id, d.at.x, d.at.y); setTable({ places: laid(places, d.id, to.col, to.index) }, JSON.stringify([d.id, '.txo-grip'])); }
    }
    setCarry(null);
  };
  const gripOf = (id: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      grab.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, kind: e.pointerType, at: { x: e.clientX, y: e.clientY }, on: false, done: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not down anymore */ }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const d = grab.current;
      if (d === null || d.pointer !== e.pointerId || d.done) return;
      e.stopPropagation();
      d.at = { x: e.clientX, y: e.clientY };
      if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > slopOf(d.kind)) { d.on = true; carryLoop.current = requestAnimationFrame(carryTick); }
      if (d.on) carryOn(id, e.clientX, e.clientY);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => { e.stopPropagation(); letGo(true); },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => { e.stopPropagation(); letGo(false); }
  });
  /** A tap on the grip (a drag ends with a click too: not that one). */
  const tapGrip = (id: string) => { if (grab.current?.done === true) { grab.current = null; return; } setPlacing((was) => (was === id ? null : id)); };

  /* -- keys ------------------------------------------------------------------------------------------------------------------- */
  const anchor = useRef<number | null>(null);
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    /* a button in the view (a sheet's head, the bar) answers its own keys */
    if (e.target instanceof Element && e.target !== e.currentTarget && e.target.closest('button') !== null && !['+', '=', '-'].includes(e.key)) return;
    if (e.key === 'Escape' && carry !== null) { letGo(false); e.preventDefault(); return; }
    /* the texts that can be walked through, in the order they lie */
    const open = onTable ? places.flat().filter((id) => !isFolded(id)) : host.texts.map((x) => x.id);
    const first = host.texts.find((x) => x.id === open[0]) ?? host.texts[0];
    if (first === undefined) return;
    const c = cursor ?? { t: first.id, w: 0 };
    const text = run.text(c.t);
    if (text === undefined) return;
    const walk = (w: number) => {
      /* past the first or the last word: into the text before or after it */
      const beyond = e.shiftKey || (w >= 0 && w < text.words) ? undefined : run.text(open[open.indexOf(c.t) + (w < 0 ? -1 : 1)] ?? '');
      if (beyond !== undefined && open.includes(c.t)) {
        const n = w < 0 ? beyond.words - 1 : 0;
        setCursor({ t: beyond.id, w: n });
        pendingBring.current = { t: beyond.id, w: n };
        return n;
      }
      const n = Math.max(0, Math.min(text.words - 1, w));
      setCursor({ t: c.t, w: n });
      setFocus({ t: c.t, vi: verseOf(text, n) });
      pendingBring.current = { t: c.t, w: n };
      return n;
    };
    const verseStep = (by: number) => { const vi = verseOf(text, c.w) + by; return vi < 0 ? (e.shiftKey ? 0 : -1) : text.verses[vi]?.start ?? (e.shiftKey ? c.w : text.words); };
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
      const n = walk(k === 'ArrowLeft' ? c.w - 1 : k === 'ArrowRight' ? c.w + 1 : verseStep(k === 'ArrowUp' ? -1 : 1));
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
    } else if (k === '+' || k === '=') zoomStep(1);
    else if (k === '-') zoomStep(-1);
    else if (k === 'Escape' && (armed !== null || anchor.current !== null)) { setArmed(null); anchor.current = null; }
    else done = false;
    if (done) e.preventDefault();
  };

  /* -- drawing -------------------------------------------------------------------------------------------------------------- */
  const linkTitle = (kind: string) => kit.linkKinds.find((k) => k.id === kind)?.label ?? kind;
  /** The colour of a link (its kind's), as a `tx-*` class. */
  const linkTone = (l: { readonly kind: string }) => { const i = Math.max(0, kit.linkKinds.findIndex((k) => k.id === l.kind)); return `tx-${toneOf(kit.linkKinds[i]?.color ?? '', i)}`; };
  /** A link's number inside the text (its other end is in another object or too far for a line): the same colour and shapes. */
  const numLook = (id: string, seg: string) => { const l = state.links.find((x) => x.id === id); return l === undefined ? '' : `is-${endLook(l, seg)} ${linkTone(l)}`; };
  const picked = new Set([...chosenMarks]);
  const shownRange = drag ?? range;
  const section = (text: TextSource, verses?: readonly [number, number], first = false, sheet = false) => (
    <TextSection key={text.id} run={run} text={text} look={look} range={shownRange?.t === text.id ? shownRange : null}
      rangeTone={drag !== null ? handTone : ''} rangeHandles={!locked && drag === null && range !== null}
      handles={handles} armed={armed === null ? null : { seg: armed.seg, end: armed.end }} layerMarks={layerMarks}
      ghost={ghostRun === null ? undefined : ghost} cursor={cursor} picked={picked} flash={flash} found={found.get(text.id)}
      only={view.only} locked={locked} verses={verses} head={!sheet && verses === undefined && host.texts.length > 1} linkTitle={linkTitle}
      noteLabel={t('textLab.note')} verseButtons numbered={(id) => !lineIds.has(id)} numLook={numLook} pickedLinks={pickedLinks} paleLinks={paleLinks}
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
                  <button key={x.id} type="button" className={`tx-num txo-num ${numLook(x.id, g.id)}`} onClick={() => follow(x.id, g.id)} title={linkTitle(x.kind)} aria-label={t('textLab.view.follow', { n: x.n })}>{x.n}</button>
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

  /* the links beside the text: the line and its numbers in the margin (a wide stroke that cannot be seen takes the tap), the passages
     underlined with the number under them */
  const drawLines = (on: string) => {
    const here = routes.filter((x) => x.on === on).map((x) => x.route);
    const tied = linkMarks.filter((x) => x.on === on).map((x) => x.mark);
    if (here.length === 0 && tied.length === 0) return null;
    const kindAt = (l: (typeof state.links)[number]) => Math.max(0, kit.linkKinds.findIndex((k) => k.id === l.kind));
    const lookOf = (l: (typeof state.links)[number]) => [linkTone(l), ...(pickedLinks.has(l.id) ? ['is-picked'] : []), ...(paleLinks.has(l.id) ? ['is-pale'] : []),
      ...(run.flagged(l.id) ? ['is-asked'] : []), ...(flash.has(l.a) && flash.has(l.b) ? ['is-flash'] : [])].join(' ');
    const badge = (b: LinkBadge, said: string, key: number) => <g key={key} className={`txo-badge is-${b.look}`}><path d={b.d} /><text x={b.x} y={b.y}>{said}</text></g>;
    /* as large as the lines, never larger than what scrolls (that would scroll sideways); an svg of no size would draw nothing */
    const right = Math.max(1, ...here.flatMap((r) => r.pts.map((q) => q[0]))); const bottom = Math.max(1, ...here.flatMap((r) => r.pts.map((q) => q[1])));
    return (
      <svg className="txo-lines" width={Math.floor(right)} height={Math.ceil(bottom)} aria-hidden="true" focusable="false">
        {tied.map((m) => {
          const l = state.links.find((x) => x.id === m.id);
          return l === undefined ? null : (
            <g key={`${m.id}-${m.end}`} className={`txo-tie ${lookOf(l)}`} data-tie-of={l.id}>
              <path className="txo-tie-under" d={m.under} />
              {badge(m.badge, numberOf(l), 0)}
              <circle className="txo-tie-hit" cx={m.badge.x} cy={m.badge.y} r={12} data-line={l.id} data-line-sure="" />
            </g>
          );
        })}
        {here.map((r) => {
          const l = state.links.find((x) => x.id === r.id);
          if (l === undefined) return null;
          const dash = DASHES[kindAt(l) % DASHES.length]!;
          return (
            <g key={l.id} className={`txo-link ${lookOf(l)}`} data-line-of={l.id}>
              <path className="txo-link-line" d={r.d} strokeDasharray={dash === '' ? undefined : dash} />
              {r.docks.map((b, i) => badge(b, String(l.n), i))}
              <path className="txo-link-hit" d={r.d} data-line={l.id}><title>{`${linkTitle(l.kind)} · ${object.words(at({ link: l.id }))}`}</title></path>
            </g>
          );
        })}
      </svg>
    );
  };

  if (onTable) {
    const allShut = host.texts.every((x) => table.folded.includes(x.id));
    const large = (id: string) => !table.folded.includes(id) && (table.size[id] ?? 0) >= 2;
    body = (
      <>
        <div className="txo-bar">
          <button type="button" className="txo-all" onClick={() => fold(host.texts.map((x) => x.id), !allShut)} data-txo-all={allShut ? 'unfold' : 'fold'}>
            <Icon name={allShut ? 'taller' : 'lower'} /><span>{t(allShut ? 'textLab.sheet.unfoldAll' : 'textLab.sheet.foldAll')}</span>
          </button>
        </div>
        <div className={`txo-table${carry !== null ? ' is-carrying' : ''}`} role="group" aria-label={t('textLab.sheet.table')} data-txo-cols={usedCols}>
          {places.slice(0, usedCols).map((column, ci) => {
            const others = carry === null ? [] : column.filter((x) => x !== carry.id);
            const share = column.some(large) ? ' is-wide' : column.every((x) => table.folded.includes(x)) ? ' is-narrow' : '';
            return (
              <div key={ci} className={`txo-column${share}${carry !== null && carry.col === ci && carry.index >= others.length ? ' is-drop' : ''}`}>
                {column.map((id) => {
                  const text = run.text(id)!;
                  const ways = new Set((['up', 'down', 'left', 'right'] as const).filter((w) => moved(places, id, w) !== null));
                  return (
                    <TextSheet key={id} id={id} name={text.label} folded={table.folded.includes(id)} marks={state.segs.filter((g) => g.t === id && g.cat !== null).length}
                      size={sizeNow(id)} can={{ bigger: sizeNext(id, 1) !== null, smaller: sizeNext(id, -1) !== null }} ways={ways} beside={cols > 1} placing={placing === id}
                      held={carry?.id === id} dropBefore={carry !== null && carry.col === ci && others[carry.index] === id}
                      onFold={() => fold([id], !table.folded.includes(id))} onSize={(by) => give(id, by)} onPlacing={() => tapGrip(id)} onMove={(way, from) => go(id, way, from)} grip={gripOf(id)}>
                      {section(text, undefined, false, true)}
                      {drawLines(id)}
                    </TextSheet>
                  );
                })}
              </div>
            );
          })}
          {carry !== null && usedCols < cols && (places[columnOf(carry.id)]?.length ?? 0) > 1 && <span className={`txo-free${carry.col === usedCols ? ' is-drop' : ''}`} aria-hidden="true" />}
        </div>
      </>
    );
  }

  const cls = ['tx', 'txo', `is-zoom-${zoom}`, ...(locked ? ['is-locked'] : []), ...(view.only !== null ? ['is-only'] : []), ...(marking ? ['is-marking'] : []), ...(drag !== null ? ['is-dragging'] : []),
    ...(lining ? ['is-lining'] : []), ...(benched ? ['is-benched'] : []), ...(onTable ? ['is-table'] : []), ...(onTable && cols === 1 ? ['is-one'] : []), ...(pickedLinks.size > 0 ? ['is-link-picked'] : [])].join(' ');
  return (
    <div ref={rootRef} className={cls} tabIndex={0} role="group" aria-label={t('textLab.view.label', { name: object.name })}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key} data-txo={object.id}>
      {armed !== null && !benched && <p className="tx-say">{t('textLab.view.armed')}</p>}
      {body}
      {drawLines('')}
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
