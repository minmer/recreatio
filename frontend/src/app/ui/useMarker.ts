/**
 * 2026-12-24 (MOTION-ORDER M4, documentation/world-map/MOTION-ORDER.md §3) — THE MARKER GLIDES TO THE CHOSEN OPTION.
 *
 * One layer behind the words, as large as the whole bar (`.mo-marker` in a `.mo-bar`, ui/moves.css); `clip-path` cuts out the chosen
 * place, so nothing is distorted. This hook writes the cut (`--t --r --b --l`, px inside the marker) from the chosen element's box:
 * - a new choice glides (180 ms, `.is-ready`);
 * - the first showing, a new language and every change of size (the bar, an option, the font, an option added or taken away) put
 *   it in place WITHOUT movement: `is-ready` off, the cut written, the style read once (so the browser takes the new cut with no
 *   transition), `is-ready` on again;
 * - scrolling moves nothing: the marker lies inside the scrolled content and is as large as all of it (bars that scroll sideways),
 *   the cut is measured in the content (bars that wrap onto several lines too).
 *
 * `look: 'line'` cuts only the 2 px at the bottom of the chosen option (the underline of `.wk-tab` and `.cg-subtabs`), `'fill'` the
 * whole option (`ui/Segment.tsx`). How the marker looks (`.wk-mark-line`, `.wk-mark-fill`) and which own underline or fill of the
 * chosen option goes away while a marker is there: ui/components.css (Reiter, Abteilungen) and cogita/cogita.css (`.cg-subtabs`).
 *
 * Use: the bar gets `mo-bar`, and as its LAST child `<Marker on={chosen} kind="tabs" />` (last: `:first-child` rules of the options
 * stay as they were). `on` is whatever names the chosen option — a change of it is the reason to glide.
 */

import { createElement, useLayoutEffect, useRef, type RefObject } from 'react';

import { useT } from '../core/i18n';

/** Which bar: the chosen option is found by its class, the look follows. */
export type MarkerKind = 'tabs' | 'subtabs' | 'seg';

const PICK: Readonly<Record<MarkerKind, string>> = {
  /* `.wk-tab-on` anywhere in the bar (also in `.wk-tab-tools`); never `.is-on` — `details.work-more.is-on` holds the chosen tab. */
  tabs: '.wk-tab-on',
  subtabs: ':scope > .is-on',
  seg: '.wk-seg-on'
};
const LOOK: Readonly<Record<MarkerKind, 'line' | 'fill'>> = { tabs: 'line', subtabs: 'line', seg: 'fill' };

/** The underline of a tab: the 2 px at the bottom of the chosen one (MOTION-ORDER §3, M4 "for `.wk-tab` cut out only the 2 px"). */
const LINE = 2;
/** Closer than this (px) is the same place: an observer that reports no real change never stops a glide. */
const SAME = 0.25;

interface Cut { readonly t: number; readonly r: number; readonly b: number; readonly l: number; readonly w: number; readonly h: number }

const same = (a: Cut, b: Cut): boolean =>
  Math.abs(a.t - b.t) < SAME && Math.abs(a.r - b.r) < SAME && Math.abs(a.b - b.b) < SAME && Math.abs(a.l - b.l) < SAME
  && Math.abs(a.w - b.w) < SAME && Math.abs(a.h - b.h) < SAME;

/**
 * The cut in the marker's own box, which starts at the bar's padding edge in the scrolled content (that is where `inset: 0` puts an
 * absolute child of a scrolling bar). Rectangles are divided by the bar's own scale: inside a box that grows (M2, M3) the cut is
 * still the one of the finished layout. The scale and the borders come from the computed style — `offsetWidth`, `clientWidth`
 * and `clientLeft` are whole pixels, and a bar 40.69 px high would put the line 0.3 px too low.
 *
 * The edges of the cut lie on whole device pixels, as the browser draws the border and the fill it replaces: the underline stays
 * the same crisp line it was (1 px of the 2 px shows where the bar's own border overlaps, exactly as before), not a blurred 1.3 px.
 */
function measure(bar: HTMLElement, marker: HTMLElement, pick: string, line: boolean): Cut | null {
  const chosen = bar.querySelector<HTMLElement>(pick);
  if (chosen === null || bar.offsetWidth === 0 || bar.offsetHeight === 0) return null;
  const cs = getComputedStyle(bar);
  const n = (v: string) => parseFloat(v) || 0;
  const bl = n(cs.borderLeftWidth), brw = n(cs.borderRightWidth), bt = n(cs.borderTopWidth), bb = n(cs.borderBottomWidth);
  /* The bar's border box in layout px (no transform). */
  let W = n(cs.width);
  let H = n(cs.height);
  if (cs.boxSizing !== 'border-box') {
    W += n(cs.paddingLeft) + n(cs.paddingRight) + bl + brw;
    H += n(cs.paddingTop) + n(cs.paddingBottom) + bt + bb;
  }
  if (!(W > 0) || !(H > 0)) { W = bar.offsetWidth; H = bar.offsetHeight; }
  const br = bar.getBoundingClientRect();
  const sx = br.width / W || 1;
  const sy = br.height / H || 1;
  /* Where the marker's box starts on the screen: the bar's padding edge, in the scrolled content. */
  const ox = br.left + (bl - bar.scrollLeft) * sx;
  const oy = br.top + (bt - bar.scrollTop) * sy;
  const dpr = window.devicePixelRatio || 1;
  /* Snapped only when nothing is scaled (inside a box that is still growing, whole pixels of now are not those of the end). */
  const flat = Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3;
  const snap = (v: number) => (flat ? Math.round(v * dpr) / dpr : v);
  const box = (el: Element, snapped = false) => {
    const r = el.getBoundingClientRect();
    const [L, T, R, B] = snapped ? [snap(r.left), snap(r.top), snap(r.right), snap(r.bottom)] : [r.left, r.top, r.right, r.bottom];
    return { l: (L - ox) / sx, t: (T - oy) / sy, w: (R - L) / sx, h: (B - T) / sy };
  };
  const raw = box(chosen);
  if (raw.w === 0 || raw.h === 0) return null;
  const c = box(chosen, true);
  /* As large as the whole bar: its inner box (without a scroll bar, if one shows), or all of its content where that is larger
     (a bar that scrolls sideways). */
  let w = Math.min(W - bl - brw, bar.clientWidth + 0.5);
  let h = Math.min(H - bt - bb, bar.clientHeight + 0.5);
  for (const child of Array.from(bar.children)) {
    if (child === marker) continue;
    const k = box(child);
    if (k.w === 0 && k.h === 0) continue;
    w = Math.max(w, k.l + k.w);
    h = Math.max(h, k.t + k.h);
  }
  /* (the size from the unsnapped boxes: the marker never reaches past the content, so the bar never scrolls further) */
  w = Math.max(w, raw.l + raw.w);
  h = Math.max(h, raw.t + raw.h);
  const top = line ? c.t + c.h - LINE : c.t;
  return { t: top, r: w - c.l - c.w, b: h - c.t - c.h, l: c.l, w, h };
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`;

/**
 * Keeps the marker (`marker`, an element inside the bar — the bar is its parent) on the chosen option. `chosen`: a change glides;
 * `kind`: how the chosen option is found and how the marker is cut.
 */
export function useMarker(marker: RefObject<HTMLElement | null>, chosen: unknown, kind: MarkerKind = 'tabs'): void {
  const lang = useT().lang;
  const last = useRef<Cut | null | undefined>(undefined);
  const pick = PICK[kind];
  const line = LOOK[kind] === 'line';

  /** `glide`: a new choice — move there; otherwise put it there at once (and only when the place really changed). */
  const place = (glide: boolean) => {
    const el = marker.current;
    const bar = el?.parentElement;
    if (el == null || bar == null) return;
    const cut = measure(bar, el, pick, line);
    const was = last.current;
    const s = el.style;
    if (cut === null) {
      last.current = null;
      el.classList.remove('is-ready');
      s.visibility = 'hidden';
      return;
    }
    if (!glide && was != null && same(was, cut)) return;
    /* A glide only from a place already shown; from nothing (first showing, after a bar without a choice) it simply stands there. */
    const move = glide && was != null && el.classList.contains('is-ready');
    if (!move) el.classList.remove('is-ready');
    last.current = cut;
    s.right = 'auto';
    s.bottom = 'auto';
    s.width = px(cut.w);
    s.height = px(cut.h);
    s.setProperty('--t', px(cut.t));
    s.setProperty('--r', px(cut.r));
    s.setProperty('--b', px(cut.b));
    s.setProperty('--l', px(cut.l));
    s.visibility = '';
    if (!move) {
      /* The browser takes the new cut now, without `is-ready` — so putting it back moves nothing (a running glide stops where it ends). */
      void getComputedStyle(el).clipPath;
      el.classList.add('is-ready');
    }
  };
  const placeRef = useRef(place);
  placeRef.current = place;

  /* A new choice glides; the very first placement does not (`last` is still undefined → `move` false). */
  useLayoutEffect(() => { placeRef.current(true); }, [chosen]);
  /* A new language: the words have other widths — in place at once. */
  useLayoutEffect(() => { placeRef.current(false); }, [lang]);

  /* Any change of size, and options added or taken away: in place at once. Scrolling is none of these. */
  useLayoutEffect(() => {
    const el = marker.current;
    const bar = el?.parentElement;
    if (el == null || bar == null || typeof ResizeObserver === 'undefined') return undefined;
    const sizes = new ResizeObserver(() => placeRef.current(false));
    const watch = () => {
      sizes.disconnect();
      sizes.observe(bar);
      for (const child of Array.from(bar.children)) if (child !== el) sizes.observe(child);
      const now = bar.querySelector(pick);
      if (now !== null) sizes.observe(now);
    };
    watch();
    const changes = new MutationObserver(() => { watch(); placeRef.current(false); });
    changes.observe(bar, { childList: true, subtree: true, characterData: true });
    return () => { sizes.disconnect(); changes.disconnect(); };
  }, [marker, pick]);
}

/** The marker itself — the LAST child of a `.mo-bar`. */
export function Marker({ on, kind = 'tabs' }: { on: unknown; kind?: MarkerKind }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useMarker(ref, on, kind);
  return createElement('span', { ref, className: `mo-marker wk-mark-${LOOK[kind]}`, 'aria-hidden': true });
}
