/**
 * 2026-12-21 — THE TEXT AS THE OBJECT OF A WORKBENCH (`text/textRun.ts` holds what is done with it): words one can touch,
 * coloured segments, numbered links across texts, rule layers that measure, a structure built from the text's own segments.
 *
 * - One thing in hand: a colour, a kind of link, or nothing. A tap then colours a segment (or the word), or takes an end of a
 *   link; with nothing in hand it chooses the segment. A long press (a finger) or a drag (a mouse) takes a range of words: with
 *   a colour in hand it is coloured at once, else it keeps two handles and the row of tools works on it. At the edge of its
 *   place the text scrolls under the finger.
 * - Every drag has a tap beside it (▲ ▼ for a level, a second tap for a range's end), every tap a key: one stop with Tab, arrows
 *   go from word to word, Shift+arrows take a range, Enter does what is in hand, Del takes the colour away.
 * - Never by colour alone: each category has its letter and its own line; a link its number.
 *
 * On a bench the tools stand in the box and in the thumb row, what is chosen in the inspector, the structure in the tab
 * „Goal"; without a bench (a slide, the explanation after an answer) everything is quiet and the structure stands below.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { useBench } from '../scene/benchContext';
import { feel } from '../scene/feel';
import { verseOf, wordAt, type TextSource } from './textModel';
import { readTextState, TextRun, type TextSeg } from './textRun';
import { TextStructure } from './TextStructure';
import { between, foundWords, shortLoc, toneOf } from './textWords';
import './text.css';

type Hand = { readonly what: 'cat' | 'link'; readonly id: string } | null;
interface Range { readonly t: string; readonly a: number; readonly b: number }
interface Drag { readonly t: string; readonly from: number; readonly pointer: number; readonly x: number; readonly y: number; readonly touch: boolean; on: boolean; moved: boolean; timer: number; at: readonly [number, number] }

/** A finger resting this long on a word takes a range. */
const HOLD_MS = 380;

export interface TextLabProps {
  readonly run: TextRun;
  readonly locked: boolean;
  /** The solution laid beside the learner's own: its colours as a frame around the words (the explanation after the answer). */
  readonly ghost?: unknown;
  readonly onReset: () => void;
}

export function TextLab({ run, locked, ghost, onReset }: TextLabProps) {
  const t = useT();
  const bench = useBench();
  const [, fresh] = useState(0);
  useEffect(() => run.subscribe(() => fresh((n) => n + 1)), [run]);
  const [hand, setHand] = useState<Hand>(null);
  const [range, setRange] = useState<Range | null>(null);
  /** The chosen segment and the word in it that was touched (where it may be split). */
  const [picked, setPicked] = useState<{ readonly id: string; readonly w: number } | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [flash, setFlash] = useState<readonly string[]>([]);
  const [say, setSay] = useState('');
  const pane = useRef<HTMLDivElement>(null);
  const kit = run.world.kit;
  const state = run.state();
  const seg = picked === null ? undefined : run.seg(picked.id);
  const origin = from === null ? undefined : run.seg(from);

  const kindIndex = (id: string) => kit.categories.findIndex((c) => c.id === id);
  const catOf = (id: string | null) => (id === null ? undefined : kit.categories.find((c) => c.id === id));
  const linkOf = (id: string) => kit.linkKinds.find((k) => k.id === id);
  /** Do shared words mean something for this kind of link (a citation), or not (two mirrored sentences)? */
  const counts = (kind: string): boolean => (linkOf(kind)?.noShared ?? '') !== '' || kit.layers.some((l) => l.of === kind);
  const catClass = (id: string | null): string => { const c = catOf(id); return c === undefined ? '' : ` tx-${toneOf(c.color, kindIndex(c.id))} is-line-${c.line}`; };
  const excerpt = (g: TextSeg): string => {
    const text = run.text(g.t)!;
    const first = wordAt(text, g.a);
    return g.a === g.b ? first : g.b === g.a + 1 ? `${first} ${wordAt(text, g.b)}` : `${first} … ${wordAt(text, g.b)}`;
  };
  const placeOf = (g: TextSeg): string => { const text = run.text(g.t)!; return text.verses[verseOf(text, g.a)]!.loc; };

  /* -- the marks of every word, computed once per state ---------------------------------------------------------------------- */
  const layerMarks = useMemo(() => {
    const out = new Map<string, Set<string>>();
    for (const layer of kit.layers) if (state.layers.includes(layer.id)) for (const h of run.layerWords(layer.id)) {
      const k = `${h.t}:${h.w}`;
      const set = out.get(k) ?? new Set<string>();
      out.set(k, set.add(layer.show));
    }
    return out;
  }, [kit, run, state]);
  const ghostRun = useMemo(() => {
    const s = ghost == null ? null : readTextState(ghost);
    if (s === null) return null;
    const g = new TextRun(run.world);
    g.load(s);
    return g;
  }, [ghost, run]);

  /* -- acting ----------------------------------------------------------------------------------------------------------------- */
  const clear = () => { setRange(null); setPicked(null); };
  const dropFrom = () => { if (from !== null) { setFrom(null); run.sweep(); } };
  const letGo = () => { setHand(null); dropFrom(); };
  useEffect(() => { if (say === '') return undefined; const id = window.setTimeout(() => setSay(''), 4500); return () => window.clearTimeout(id); }, [say]);
  const flashTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  const wordEl = (tx: string, w: number) => pane.current?.querySelector(`[data-tx="${tx}"] [data-w="${w}"]`) ?? null;
  /** What scrolls around an element of the text: its column, the pane, or (null) the page. */
  const scrollerOf = (el: Element): HTMLElement | null => [el.closest<HTMLElement>('.tx-col'), pane.current].find((s) => s != null && s.scrollHeight > s.clientHeight + 1 && getComputedStyle(s).overflowY !== 'visible') ?? null;
  /** Bring an element of the text into view inside its own place (the page around it stays where it is). */
  const bring = (el: Element | null, where: 'start' | 'center' | 'nearest', smooth = true) => {
    if (el === null) return;
    const s = scrollerOf(el);
    if (s === null) { el.scrollIntoView({ block: where === 'start' ? 'nearest' : where, behavior: smooth ? 'smooth' : 'auto' }); return; }
    const r = el.getBoundingClientRect();
    const box = s.getBoundingClientRect();
    const head = where === 'start' ? 0 : 40;
    const by = where === 'start' ? r.top - box.top : where === 'center' ? r.top + r.height / 2 - box.top - box.height / 2 : r.top < box.top + head ? r.top - box.top - head : r.bottom > box.bottom - 8 ? r.bottom - box.bottom + 8 : 0;
    if (by !== 0) s.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'auto' });
  };
  /** Show where these segments stand in the text. */
  const flashOf = (ids: readonly string[]) => {
    setFlash(ids);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash([]), 1600);
    const g = ids.length === 0 ? undefined : run.seg(ids[0]!);
    if (g !== undefined) bring(wordEl(g.t, g.a), 'center');
  };
  /* a demonstration (the steps of a slide): what a step adds is brought into view and flashes */
  const known = useRef<readonly TextSeg[] | null>(null);
  useEffect(() => {
    const was = known.current;
    known.current = state.segs;
    if (!locked || bench !== null || was === null) return;
    const added = state.segs.filter((g) => !was.some((x) => x.id === g.id && x.cat === g.cat));
    if (added.length > 0) flashOf(added.map((g) => g.id));
  }, [state.segs]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The segment to act on: the range as a segment (coloured `cat`), the chosen one, or none. */
  const target = (cat: string | null = null, over: Range | null = range): string | null => {
    if (over === null) return seg?.id ?? null;
    const id = run.mark(over.t, over.a, over.b, cat);
    if (id === null) setSay(t('textLab.noSplit'));
    setRange(null);
    return id;
  };
  const linkEnd = (id: string, kind: string) => {
    if (from === null || run.seg(from) === undefined) {
      setFrom(id);
      setHand({ what: 'link', id: kind });
      clear();
      /* the partner is usually in another text: it comes into view */
      const other = run.world.texts.find((x) => x.id !== run.seg(id)?.t);
      if (other !== undefined) window.setTimeout(() => bring(pane.current?.querySelector(`[data-tx="${other.id}"]`) ?? null, 'start'), 60);
      return;
    }
    if (from === id) { dropFrom(); return; }
    setFrom(null);
    const made = run.link(from, id, kind);
    clear();
    if (made === null) return;
    feel('connect');
    setSay(run.flagged(made) ? linkOf(kind)?.noShared ?? '' : counts(kind) ? t('textLab.shared', { count: run.sharedOf(made) }) : '');
  };
  const useTool = (what: 'cat' | 'link', id: string) => {
    if (range === null && seg === undefined) {
      dropFrom();
      setHand(hand?.what === what && hand.id === id ? null : { what, id });
      return;
    }
    if (what === 'link') { const end = target(); if (end !== null) linkEnd(end, id); return; }
    if (range !== null) { if (target(id) !== null) feel('place'); } else if (seg !== undefined) { run.colour(seg.id, seg.cat === id ? null : id); feel('place'); }
  };
  const touch = (tx: string, w: number) => {
    const at = run.segAt(tx, w);
    if (locked) { if (at !== undefined) flashOf([at.id]); return; }
    if (hand?.what === 'cat') {
      if (at !== undefined) run.colour(at.id, at.cat === hand.id ? null : hand.id);
      else { const [a, b] = run.unitAt(tx, w); run.mark(tx, a, b, hand.id); }
      feel('place');
      return;
    }
    if (hand?.what === 'link') {
      const [a, b] = run.unitAt(tx, w);
      const id = at?.id ?? run.mark(tx, a, b, null);
      if (id !== null) linkEnd(id, hand.id);
      return;
    }
    if (at !== undefined && range === null) { setPicked((was) => (was?.id === at.id && was.w === w ? null : { id: at.id, w })); bench?.chose(); return; }
    setPicked(null);
    /* a range by two taps: the first word, then the last */
    if (range !== null && range.t === tx && range.a === range.b && range.a !== w) { setRange({ t: tx, a: Math.min(range.a, w), b: Math.max(range.a, w) }); return; }
    const [a, b] = run.unitAt(tx, w);
    setRange(range !== null ? null : { t: tx, a, b });
  };

  /* -- a range with the finger or the mouse ------------------------------------------------------------------------------------ */
  const drag = useRef<Drag | null>(null);
  const wordUnder = (x: number, y: number): { t: string; w: number } | null => {
    /* through a handle that lies over the next line */
    const el = document.elementsFromPoint(x, y).map((e) => (e.hasAttribute('data-h') ? null : e.closest('[data-w]'))).find((e) => e !== null && pane.current?.contains(e) === true) ?? null;
    const tx = el?.closest('[data-tx]')?.getAttribute('data-tx') ?? null;
    return el === null || tx === null ? null : { t: tx, w: Number(el.getAttribute('data-w')) };
  };
  const begin = (g: Drag) => {
    g.on = true;
    /* let go outside the text (or the window): heard here too */
    try { pane.current?.setPointerCapture(g.pointer); } catch { /* the pointer is gone already */ }
    setPicked(null);
    setRange({ t: g.t, a: g.from, b: g.from });
    if (g.touch) feel('place');
    window.requestAnimationFrame(edge);
  };
  /** The range from where it began to the word under the pointer. */
  const rangeTo = (g: Drag): Range | null => {
    const hit = wordUnder(g.at[0], g.at[1]);
    return hit === null || hit.t !== g.t ? null : { t: g.t, a: Math.min(g.from, hit.w), b: Math.max(g.from, hit.w) };
  };
  const pageOf = (el: Element): Element | null => {
    for (let e = el.parentElement; e !== null; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
    return document.scrollingElement;
  };
  /**
   * While a range is taken: near the upper or lower edge of its place the text scrolls on — but only for who goes there. A range that begins
   * near an edge (in a low place on a phone nearly every line does) and goes along the line or away from it stays where it is. At the
   * very edge it always goes on.
   */
  const edge = () => {
    const g = drag.current;
    if (g === null || !g.on) return;
    const el = wordEl(g.t, g.from);
    /* the text's own place, else (beside each other on a wide screen) what the page scrolls in */
    const s = el === null ? null : scrollerOf(el) ?? pageOf(el);
    if (s !== null) {
      const box = s.getBoundingClientRect();
      const top = Math.max(0, box.top);
      const bottom = Math.min(window.innerHeight, box.bottom);
      const upper = Math.min(top + 56, Math.max(g.y - 8, top + 6));
      const lower = Math.max(bottom - 32, Math.min(g.y + 8, bottom - 6));
      const over = g.at[1] < upper ? g.at[1] - upper : g.at[1] > lower ? g.at[1] - lower : 0;
      if (over !== 0 && g.moved) { s.scrollTop += Math.sign(over) * Math.min(10, 2 + Math.abs(over) / 4); const to = rangeTo(g); if (to !== null) setRange(to); }
    }
    window.requestAnimationFrame(edge);
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = { pointer: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', timer: 0, at: [e.clientX, e.clientY] as const };
    const grip = (e.target as Element).closest('[data-h]')?.getAttribute('data-h') ?? null;
    if (grip !== null && range !== null) {
      /* a handle: the other end stands */
      drag.current = { ...at, t: range.t, from: grip === 'a' ? range.b : range.a, on: true, moved: true };
      e.preventDefault();
      window.requestAnimationFrame(edge);
      return;
    }
    const hit = wordUnder(e.clientX, e.clientY);
    if (hit === null) return;
    const g: Drag = { ...at, t: hit.t, from: hit.w, on: false, moved: false };
    if (g.touch && !locked) g.timer = window.setTimeout(() => { if (drag.current === g && !g.moved) begin(g); }, HOLD_MS);
    drag.current = g;
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (g === null || g.pointer !== e.pointerId || locked) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) {
      g.moved = true;
      /* a finger that moves at once scrolls; a mouse takes a range */
      if (!g.on && g.touch) { window.clearTimeout(g.timer); drag.current = null; return; }
      if (!g.on) begin(g);
    }
    g.at = [e.clientX, e.clientY];
    if (!g.on) return;
    const to = rangeTo(g);
    if (to !== null) setRange(to);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (g === null || g.pointer !== e.pointerId) return;
    window.clearTimeout(g.timer);
    drag.current = null;
    if (g.on) {
      g.at = [e.clientX, e.clientY];
      const to = (e.type === 'pointercancel' ? null : rangeTo(g)) ?? range;
      setRange(to);
      /* the sheet makes room only now: while a finger takes a range, nothing moves under it */
      if (g.touch) bench?.acting();
      /* a pen in hand: what was drawn over takes its colour, or is an end of the link */
      if (to === null || hand === null || e.type === 'pointercancel') return;
      const id = target(hand.what === 'cat' ? hand.id : null, to);
      if (id !== null) { if (hand.what === 'cat') feel('place'); else linkEnd(id, hand.id); }
      return;
    }
    if (g.moved || e.type === 'pointercancel') return;
    setCursor({ t: g.t, w: g.from });
    touch(g.t, g.from);
  };
  /* while a range is being taken the page does not scroll under the finger */
  useEffect(() => {
    const el = pane.current;
    if (el === null) return undefined;
    const hold = (e: TouchEvent) => { if (drag.current?.on === true) e.preventDefault(); };
    const menu = (e: Event) => { if (drag.current?.touch === true) e.preventDefault(); };
    el.addEventListener('touchmove', hold, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => { el.removeEventListener('touchmove', hold); el.removeEventListener('contextmenu', menu); };
  }, []);

  /* -- the keyboard ------------------------------------------------------------------------------------------------------------ */
  const [cursor, setCursor] = useState<{ readonly t: string; readonly w: number } | null>(null);
  const [keyed, setKeyed] = useState(false);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const now = cursor ?? { t: run.world.texts[0]!.id, w: 0 };
    const text = run.text(now.t)!;
    if (text.words === 0) return;
    const order = run.world.texts.indexOf(text);
    const verse = verseOf(text, now.w);
    const go = (w: number, tx: TextSource = text) => {
      const to = Math.max(0, Math.min(tx.words - 1, w));
      if (e.shiftKey && !locked && tx.id === now.t) {
        const anchor = range !== null && range.t === tx.id ? (range.a === now.w ? range.b : range.a) : now.w;
        setPicked(null);
        setRange({ t: tx.id, a: Math.min(anchor, to), b: Math.max(anchor, to) });
      }
      setCursor({ t: tx.id, w: to });
      bring(wordEl(tx.id, to), 'nearest', false);
    };
    const verseAt = (i: number) => go(text.verses[Math.max(0, Math.min(text.verses.length - 1, i))]!.start);
    switch (e.key) {
      case 'ArrowRight': go(now.w + 1); break;
      case 'ArrowLeft': go(now.w - 1); break;
      case 'ArrowDown': verseAt(verse + 1); break;
      case 'ArrowUp': verseAt(verse - 1); break;
      case 'PageDown': go(0, run.world.texts[Math.min(run.world.texts.length - 1, order + 1)]); break;
      case 'PageUp': go(0, run.world.texts[Math.max(0, order - 1)]); break;
      case 'Enter': case ' ': setCursor(now); touch(now.t, now.w); break;
      case 'Escape': clear(); letGo(); break;
      case 'Delete': case 'Backspace': {
        const g = locked ? undefined : seg ?? run.segAt(now.t, now.w);
        if (g !== undefined) run.colour(g.id, null);
        setPicked(null);
        break;
      }
      default: return;
    }
    setKeyed(true);
    e.preventDefault();
  };

  /* -- the text ----------------------------------------------------------------------------------------------------------------- */
  const word = (text: TextSource, vi: number, i: number, cat: string | null): ReactNode => {
    const v = text.verses[vi]!;
    const w = v.start + i;
    const [a, b] = v.spans[i]!;
    const inRange = range !== null && range.t === text.id && range.a <= w && w <= range.b;
    const theirs = ghostRun?.segAt(text.id, w)?.cat ?? null;
    const cls = ['tx-w', ...[...(layerMarks.get(`${text.id}:${w}`) ?? [])].map((m) => `is-${m}`), ...(inRange ? ['is-range'] : []),
      ...(keyed && cursor?.t === text.id && cursor.w === w ? ['is-cursor'] : []),
      ...(theirs === null || theirs === cat || catOf(theirs) === undefined ? [] : [`is-ghost${catClass(theirs)}`])].join(' ');
    return (
      <span key={w} className={cls} data-w={w}>
        {inRange && !locked && range.a === w && <span className="tx-h is-a" data-h="a" aria-hidden="true" />}
        {v.text.slice(a, b)}
        {inRange && !locked && range.b === w && <span className="tx-h is-b" data-h="b" aria-hidden="true" />}
      </span>
    );
  };
  const segView = (g: TextSeg, key: string, first: boolean, last: boolean, inside: ReactNode[]): ReactNode => {
    const cat = catOf(g.cat);
    const links = !last ? [] : state.links.filter((l) => l.a === g.id || l.b === g.id);
    const words = [...inside];
    /* the letter keeps to the first word, the numbers to the last: a line never breaks between them */
    if (first && cat !== undefined) words[0] = <span key="first" className="tx-hold"><span className="tx-letter" title={cat.label} aria-label={cat.label}>{cat.letter}</span>{words[0]}</span>;
    const end = words.length - 2;
    if (links.length > 0 || (last && g.note !== '')) words[end] = (
      <span key="last" className="tx-hold">{words[end]}
        {links.map((l) => <span key={l.id} className={`tx-num${run.flagged(l.id) ? ' is-asked' : ''}`} title={linkOf(l.kind)?.label} data-link={l.id}>{l.n}{run.flagged(l.id) ? '?' : ''}</span>)}
        {g.note !== '' && <span className="tx-noted" title={g.note} aria-label={t('textLab.note')}><Icon name="edit" /></span>}
      </span>
    );
    return (
      <span key={key} data-seg={g.id}
        className={`tx-seg${catClass(g.cat)}${first ? ' is-first' : ''}${last ? ' is-last' : ''}${picked?.id === g.id || from === g.id ? ' is-picked' : ''}${flash.includes(g.id) ? ' is-flash' : ''}`}>
        {words}
      </span>
    );
  };
  const verseView = (text: TextSource, vi: number): ReactNode => {
    const v = text.verses[vi]!;
    const count = v.spans.length;
    const gap = (k: number) => between(v.text.slice(k < 0 ? 0 : v.spans[k]![1], k + 1 < count ? v.spans[k + 1]![0] : v.text.length));
    const out: ReactNode[] = [gap(-1)];
    for (let i = 0; i < count; i += 1) {
      const g = run.segAt(text.id, v.start + i);
      if (g === undefined) { out.push(word(text, vi, i, null), gap(i)); continue; }
      const start = i;
      const end = Math.min(count - 1, g.b - v.start);
      const inside: ReactNode[] = [];
      for (; i <= end; i += 1) inside.push(word(text, vi, i, g.cat), i < end ? gap(i) : '');
      i = end;
      out.push(segView(g, `${g.id}-${vi}`, v.start + start === g.a, v.start + end === g.b, inside), gap(end));
    }
    return <p key={`${v.loc}-${vi}`} className="tx-v"><span className="tx-loc">{shortLoc(v.loc)}</span>{out}</p>;
  };

  /* -- the tools ------------------------------------------------------------------------------------------------------------------- */
  const cats = kit.categories.filter((c) => run.offered('categories', c.id));
  const kinds = kit.linkKinds.filter((k) => run.offered('linkKinds', k.id));
  const layers = kit.layers.filter((l) => (locked ? state.layers.includes(l.id) : run.offered('layers', l.id)));
  const builds = kit.structures.filter((s) => run.offered('structures', s.id));
  const stackIt = (structure: string) => { const id = target(); if (id !== null && run.stack(structure, id)) { feel('connect'); setPicked(null); } };
  const catChip = (c: (typeof cats)[number], full: boolean) => {
    const on = hand === null ? seg?.cat === c.id : hand.what === 'cat' && hand.id === c.id;
    return (
      <button key={c.id} type="button" className={`tx-tool${catClass(c.id)}${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => useTool('cat', c.id)} data-tx-cat={full ? undefined : c.id} title={c.label} aria-label={c.label}>
        <span className="tx-letter" aria-hidden="true">{c.letter}</span>{full && <span>{c.label}</span>}
      </button>
    );
  };
  const kindChip = (k: (typeof kinds)[number], full: boolean) => {
    const on = hand?.what === 'link' && hand.id === k.id;
    return <button key={k.id} type="button" className={`tx-tool${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => useTool('link', k.id)} data-tx-link={full ? undefined : k.id}><Icon name="link" /><span>{k.label}</span></button>;
  };
  const again = (words: boolean) => (
    <button type="button" className={words ? 'sc-thumb-chip' : 'sc-thumb-btn'} onClick={() => { onReset(); clear(); letGo(); }} aria-label={t('scene.thumb.reset')} title={t('scene.thumb.reset')} data-thumb="reset">
      <Icon name="refresh" />{words && t('scene.thumb.reset')}
    </button>
  );
  const back = (what: 'undo' | 'redo') => (
    <button type="button" className="sc-thumb-btn" onClick={() => { run[what](); clear(); }} disabled={what === 'undo' ? !run.canUndo() : !run.canRedo()}
      aria-label={t(`scene.thumb.${what}`)} title={t(`scene.thumb.${what}`)} data-thumb={what}><Icon name={what} /></button>
  );
  const phone = bench?.phone === true;
  const thumb = locked ? null : (
    <div className="sc-thumb tx-thumb" role="toolbar" aria-label={t('scene.thumb.label')}>
      <span className="sc-thumb-group">{back('undo')}{back('redo')}{!phone && again(false)}</span>
      {origin !== undefined ? (
        <button type="button" className="tx-tool is-on" onClick={dropFrom} data-tx-from="" title={t('textLab.fromHint')}><Icon name="link" /><span>{t('textLab.from', { words: excerpt(origin) })}</span><span aria-hidden="true">×</span></button>
      ) : (
        <>
          {cats.map((c) => catChip(c, false))}
          {(!phone || range !== null || seg !== undefined) && builds.map((s) => <button key={s.id} type="button" className="tx-tool" disabled={range === null && seg === undefined} onClick={() => stackIt(s.id)} data-tx-stack={s.id}><Icon name="layers" /><span>{s.label}</span></button>)}
          {kinds.map((k) => kindChip(k, false))}
        </>
      )}
      {!phone && bench != null && bench.check !== null && <button type="button" className="wk-btn sc-thumb-check" onClick={bench.check} data-thumb="check"><Icon name="check" />{t('scene.thumb.check')}</button>}
    </div>
  );
  const linkRow = (l: (typeof state.links)[number]) => {
    const a = run.seg(l.a);
    const b = run.seg(l.b);
    if (a === undefined || b === undefined) return null;
    return (
      <li key={l.id} className="tx-link" data-tx-linkrow={l.id}>
        <button type="button" className="tx-link-words" onClick={() => flashOf([l.a, l.b])}>
          <span className="tx-num">{l.n}</span><span>{excerpt(a)} ↔ {excerpt(b)}</span>
          <small>{linkOf(l.kind)?.label}{counts(l.kind) ? ` · ${t('textLab.shared', { count: run.sharedOf(l.id) })}` : ''}{run.flagged(l.id) ? ` · ${linkOf(l.kind)?.noShared}` : ''}</small>
        </button>
        {!locked && <button type="button" className="sc-insp-close" aria-label={t('textLab.unlink', { n: l.n })} onClick={() => run.unlink(l.id)}>×</button>}
      </li>
    );
  };
  const group = (label: string, inside: ReactNode) => <div className="tx-tools" role="group" aria-label={label}><h4 className="lv-group-label">{label}</h4>{inside}</div>;
  const box = (
    <div className="tx-box" data-box="">
      {cats.length > 0 && !locked && group(t('textLab.colours'), cats.map((c) => catChip(c, true)))}
      {kinds.length > 0 && !locked && group(t('textLab.kinds'), kinds.map((k) => kindChip(k, true)))}
      {layers.length > 0 && group(t('textLab.layers'), layers.map((l) => {
        const on = state.layers.includes(l.id);
        return (
          <div key={l.id} className="tx-layer">
            <button type="button" role="switch" aria-checked={on} className={`tx-tool${on ? ' is-on' : ''}`} onClick={() => run.layer(l.id, !on)} disabled={locked} data-tx-layer={l.id}>
              <span className={`tx-sample is-${l.show}`} aria-hidden="true">{l.label.slice(0, 3)}</span><span>{l.label}</span>
            </button>
            {on && l.by === 'word' && kit.forms.size > 0 && <p className="tx-by">{t('textLab.byWord')}</p>}
            {on && <p className="tx-found" data-tx-found={l.id}>{foundWords(run, l.id) || t('textLab.nothing')}</p>}
          </div>
        );
      }))}
      {state.links.length > 0 && group(t('textLab.links'), <ul className="tx-links">{state.links.map(linkRow)}</ul>)}
    </div>
  );

  /* -- what is chosen --------------------------------------------------------------------------------------------------------------- */
  const [note, setNote] = useState('');
  useEffect(() => { setNote(seg?.note ?? ''); }, [seg?.id, seg?.note]);
  const next = seg === undefined ? undefined : state.segs.filter((g) => g.t === seg.t && g.a > seg.b).sort((x, y) => x.a - y.a)[0];
  const chosen = seg === undefined || picked === null || locked ? null : (
    <section className="sc-inspector" aria-label={t('textLab.chosen')} data-tx-chosen={seg.id}>
      <header className="sc-insp-head">
        <strong className="sc-insp-name">{excerpt(seg)}</strong>
        <button type="button" className="sc-insp-close" aria-label={t('common.close')} onClick={() => setPicked(null)}>×</button>
      </header>
      <p className="tx-small">{placeOf(seg)} · {t('textLab.words', { count: seg.b - seg.a + 1 })}{seg.cat === null ? '' : ` · ${catOf(seg.cat)?.label ?? ''}`}</p>
      <label className="tx-note"><span>{t('textLab.note')}</span>
        <textarea rows={2} value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} onBlur={() => run.note(seg.id, note)} data-tx-note="" />
      </label>
      <div className="tx-tools">
        {builds.map((s) => <button key={s.id} type="button" className="tx-tool" onClick={() => stackIt(s.id)}><Icon name="layers" /><span>{t('textLab.stack', { name: s.label })}</span></button>)}
        {kit.split && picked.w > seg.a && <button type="button" className="tx-tool" onClick={() => run.split(seg.id, picked.w)} data-tx-split="">{t('textLab.split', { word: wordAt(run.text(seg.t)!, picked.w) })}</button>}
        {kit.split && next !== undefined && <button type="button" className="tx-tool" onClick={() => run.join(seg.id, next.id)} data-tx-join="">{t('textLab.join', { words: excerpt(next) })}</button>}
        {seg.cat !== null && <button type="button" className="tx-tool" onClick={() => { run.colour(seg.id, null); setPicked(null); }}>{t('textLab.uncolour')}</button>}
      </div>
    </section>
  );

  /* -- the structures ---------------------------------------------------------------------------------------------------------------- */
  const shown = kit.structures.filter((s) => (!locked && run.offered('structures', s.id)) || (state.builds[s.id]?.length ?? 0) > 0);
  const towers = shown.map((s) => (
    <TextStructure key={s.id} run={run} kind={s} locked={locked || !run.offered('structures', s.id)} excerpt={excerpt} onFlash={(id) => flashOf([id])}
      tone={(g) => catClass(g.cat)} letter={(g) => catOf(g.cat)?.letter ?? ''} />
  ));

  return (
    <>
      {bench !== null && !phone && thumb}
      <div className="tx-frame">
        <div ref={pane} className={`tx is-${run.world.layout}${hand !== null ? ' is-acting' : ''}${locked ? ' is-locked' : ''}`} tabIndex={0} role="group" aria-label={t('textLab.label')}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onBlur={() => setKeyed(false)}>
          {/* side by side: the first text, and beside it all the others (each column scrolls on its own); a narrow place: one under another */}
          {[run.world.texts.slice(0, 1), run.world.texts.slice(1)].filter((col) => col.length > 0).map((col, i) => (
            <div key={i} className="tx-col">
              {col.map((text) => (
                <section key={text.id} className="tx-text" data-tx={text.id} aria-label={text.label}>
                  <h4 className="tx-head">{text.label}</h4>
                  {text.verses.map((_, vi) => verseView(text, vi))}
                </section>
              ))}
            </div>
          ))}
        </div>
        <p className="tx-say" role="status" aria-live="polite">{say}</p>
      </div>
      {bench !== null && bench.thumb !== null && createPortal(thumb, bench.thumb)}
      {bench !== null && bench.left !== null && createPortal(box, bench.left)}
      {bench !== null && bench.inspect !== null && createPortal(chosen, bench.inspect)}
      {bench !== null && bench.build !== null && createPortal(towers, bench.build)}
      {phone && !locked && bench.steps !== null && createPortal(<div className="sc-thumb is-extras">{again(true)}</div>, bench.steps)}
      {bench === null && locked && (state.layers.length > 0 || state.links.length > 0) && box}
      {bench === null && towers}
    </>
  );
}
