/**
 * 2026-12-24 (order "information above the thing") — ONE PLACEMENT FOR EVERY BOX THAT HANGS ABOVE ITS THING: the world map (a region,
 * a tower, a laboratory, a person, a path, Start) and the laboratory's bench (a word, a part, a line). Pure DOM, no React state: the
 * owner of the picture calls `placeAbove` in every frame (the 3D map), after every draw (the simple map) or on scroll and zoom (the bench).
 * <code>
 *   anchor     a point in the box's offset parent (CSS px): the top of the thing (a tower's top, a person's head, a hub's centre)
 *   box        its bottom middle stands `gap` above the anchor; a thin pointer joins it to the anchor (CSS `.wk-above::after`)
 *   never      clamped, flipped or moved inwards: pushed out of the picture with its thing, it leaves the picture with it
 *   hidden     only when the thing is behind the camera (`on` false)
 * </code>
 */

/** How far the box's bottom stands above its thing (CSS px; the pointer fills it). */
export const ABOVE_GAP = 16;

export interface AboveAt {
  /** The anchor in the box's offset parent (CSS px). */
  readonly x: number;
  readonly y: number;
  /** False: the thing is behind the camera or gone — the box hides. */
  readonly on: boolean;
}

/** Where the box's top left goes for an anchor (never clamped). */
export function aboveBox(x: number, y: number, w: number, h: number, gap = ABOVE_GAP): readonly [number, number] {
  return [x - w / 2, y - gap - h];
}

/** A press on a box's surface that moves further than this (CSS px) moves the world instead. */
const DRAG_PX = 6;

/**
 * "Dragging that starts on the box also moves the world": a press on the box (not on a button, a link or a field) that moves is handed
 * to the picture under it (`target()`: the canvas that takes the gestures) — as a pointerdown at the press's start, so the picture's own
 * gesture runs from there and captures the pointer. A press that does not move stays the box's own (never a tap on the map below).
 * Returns the listener for the box's `onPointerDown`.
 */
export function dragThrough(target: () => HTMLElement | null): (e: { readonly target: EventTarget | null; readonly pointerId: number; readonly pointerType: string; readonly clientX: number; readonly clientY: number; readonly button: number; readonly buttons: number; readonly currentTarget: EventTarget | null }) => void {
  return (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (el !== null && el.closest('button, a, input, select, textarea, label, [data-above-own]') !== null) return;
    const box = e.currentTarget instanceof HTMLElement ? e.currentTarget : null;
    if (box === null) return;
    const start = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType, button: e.button, buttons: e.buttons };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== start.id || Math.hypot(m.clientX - start.x, m.clientY - start.y) < DRAG_PX) return;
      stop();
      const to = target();
      if (to === null) return;
      to.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: start.id, pointerType: start.type, clientX: start.x, clientY: start.y, button: start.button, buttons: start.buttons, isPrimary: true }));
      try { to.setPointerCapture(start.id); } catch { /* the picture captures it itself */ }
      to.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: start.id, pointerType: start.type, clientX: m.clientX, clientY: m.clientY, buttons: m.buttons, isPrimary: true }));
    };
    const stop = () => { box.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop, true); window.removeEventListener('pointercancel', stop, true); };
    box.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop, true);
    window.addEventListener('pointercancel', stop, true);
  };
}

/**
 * 2026-12-24 (the bench, optional) — a picture that cannot be moved sideways (a text: it wraps, it never scrolls sideways): while the
 * anchor lies inside it, the box is shifted sideways so far that it stays inside `width` (with `edge`), and the pointer moves along
 * (`--wk-above-tip`, px from the box's left) so it still points at the thing. Up and down nothing changes: the box leaves the picture
 * with its thing. An anchor outside `[0, width]` takes the box along as without it. Without `sideways`: the behaviour above, unchanged.
 */
export interface AboveSideways {
  readonly width: number;
  readonly edge?: number;
}

/** Hangs the box over its anchor (transform only: no reflow, no jump). The pointer's length is `--wk-above-gap`. */
export function placeAbove(el: HTMLElement | null, at: AboveAt | null, gap = ABOVE_GAP, sideways?: AboveSideways): void {
  if (el === null) return;
  if (at === null || !at.on || !Number.isFinite(at.x) || !Number.isFinite(at.y)) {
    if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
    el.dataset.aboveOn = '';
    return;
  }
  const [free, top] = aboveBox(at.x, at.y, el.offsetWidth, el.offsetHeight, gap);
  let left = free;
  if (sideways !== undefined && at.x >= 0 && at.x <= sideways.width) {
    const edge = sideways.edge ?? 8;
    left = Math.max(edge, Math.min(free, sideways.width - edge - el.offsetWidth));
    if (sideways.width - 2 * edge < el.offsetWidth) left = free;
  }
  const tip = `${(at.x - left).toFixed(1)}px`;
  if (sideways !== undefined) { if (el.style.getPropertyValue('--wk-above-tip') !== tip) el.style.setProperty('--wk-above-tip', tip); }
  const tr = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  if (el.style.transform !== tr) el.style.transform = tr;
  if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
  el.style.setProperty('--wk-above-gap', `${gap}px`);
  el.dataset.aboveOn = '1';
  el.dataset.aboveX = String(Math.round(at.x));
  el.dataset.aboveY = String(Math.round(at.y));
}

/*
 * 2026-12-24 (MOTION-ORDER M2) — the box closes to nothing: a still copy of it (the same place, the same words) fades out and shrinks to
 * 0.97 in 140 ms (`.mo-above.is-leaving`, ui/moves.css) while the real one is already gone. The copy has no ids, no data attributes and
 * takes no pointer: nothing can find or press it. From one thing to the next there is no copy (the old box is gone at once), and a new
 * box drops every copy still fading (`dropLeaving`): never two boxes. With "Animacje: wyłączone" there is no copy at all.
 */
const leaving = new Set<HTMLElement>();

/** Removes every fading copy at once (a new box opens). */
export function dropLeaving(): void {
  for (const c of leaving) c.remove();
  leaving.clear();
}

/** Leaves a fading copy of `el` (the outer, placed element) where it stood; `el` itself is removed by its owner. */
export function leaveAbove(el: HTMLElement | null, parent: HTMLElement | null): void {
  if (el === null || parent === null || el.style.visibility !== 'visible') return;
  if (typeof document === 'undefined' || document.documentElement.dataset.motion === 'off') return;
  dropLeaving();
  const c = el.cloneNode(true) as HTMLElement;
  for (const n of [c, ...c.querySelectorAll<HTMLElement>('*')]) {
    for (const a of [...n.attributes]) if (a.name.startsWith('data-') || a.name === 'id' || a.name === 'role' || a.name.startsWith('aria-')) n.removeAttribute(a.name);
  }
  c.setAttribute('aria-hidden', 'true');
  c.setAttribute('inert', '');
  c.style.pointerEvents = 'none';
  const inner = c.querySelector<HTMLElement>('.mo-above');
  if (inner === null) return;
  inner.classList.add('is-leaving');
  const gone = () => { c.remove(); leaving.delete(c); };
  inner.addEventListener('animationend', gone, { once: true });
  window.setTimeout(gone, 400);
  leaving.add(c);
  parent.appendChild(c);
}

/**
 * 2026-12-25 (the world map: names in the middle) — several small things above their things, in order of priority: one that would
 * cover an earlier one, or a blocker (the open box, the invitation), is hidden for this frame (placed again by the next `placeAbove`).
 * Call it right after placing them; reads each one's rectangle once.
 */
export function declutterAbove(els: readonly (HTMLElement | null)[], blockers: readonly (HTMLElement | null)[] = [], margin = 4): void {
  const taken: DOMRect[] = [];
  for (const b of blockers) if (b !== null && b.style.visibility !== 'hidden' && b.isConnected) { const r = b.getBoundingClientRect(); if (r.width > 0) taken.push(r); }
  for (const el of els) {
    if (el === null || el.style.visibility !== 'visible') continue;
    const r = (el.firstElementChild ?? el).getBoundingClientRect();
    if (r.width <= 0) continue;
    if (taken.some((q) => r.left < q.right + margin && r.right > q.left - margin && r.top < q.bottom + margin && r.bottom > q.top - margin)) { el.style.visibility = 'hidden'; continue; }
    taken.push(r);
  }
}
