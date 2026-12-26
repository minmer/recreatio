/**
 * 2026-12-26 (owner: "sometimes the zoom gives a zoom into the page, so that the buttons at the margins are disappearing") — NO PAGE
 * ZOOM WHERE A PICTURE HAS ITS OWN ZOOM (the world map, a laboratory on the stage).
 *
 * <code>
 *   why it happened   the map's canvas stopped the page's zoom, but what lies over it did not: two fingers (or Ctrl + wheel, a trackpad's
 *                     pinch) on a box, a name, a round button or the header zoomed the PAGE — everything fixed at the margins slid out
 *   two fingers       CSS: `touch-action: pan-x pan-y` on the whole surface (`regions.css`, `ui/stage/stage.css`) — lists still scroll
 *   wheel, trackpad   `keepPageStill`: Ctrl + wheel over anything in the surface is the map's or nobody's; Safari's own gesture events too
 *   already zoomed    a page zoomed before (on a phone, before the map was opened) is put back when the map opens (`pageBack`); where the
 *                     browser does not allow that, `html[data-page-zoomed]` gives the fingers back to the page until it is whole again
 * </code>
 * Ctrl + "+" / "−" (the reader's own size of the page) is never touched.
 */

/** Is the page itself zoomed now (its margins may lie outside the window)? */
export const pageZoomed = (): boolean => typeof window !== 'undefined' && (window.visualViewport?.scale ?? 1) > 1.01;

let watching = false;
/** Says on `<html>` that the page is zoomed (for the CSS above); one listener for the whole tab. */
function watch(): void {
  const vv = typeof window === 'undefined' ? null : window.visualViewport;
  if (watching || vv == null) return;
  watching = true;
  const say = () => { document.documentElement.toggleAttribute('data-page-zoomed', pageZoomed()); };
  vv.addEventListener('resize', say);
  say();
}

let returning = 0;
/** Puts a zoomed page back to its own size (phones: for a moment the page may not be larger than its window). */
export function pageBack(): void {
  watch();
  if (!pageZoomed() || returning !== 0) return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta === null) return;
  const was = meta.content;
  meta.content = `${was}, maximum-scale=1.0`;
  returning = window.setTimeout(() => { returning = 0; meta.content = was; }, 400);
}

/** The page is not zoomed by a wheel or a trackpad over `el` while `on()` says so. Gives back what takes it off again. */
export function keepPageStill(el: HTMLElement, on: () => boolean = () => true): () => void {
  watch();
  const wheel = (e: WheelEvent) => {
    if (!e.ctrlKey || !on()) return;
    /* A zoomed page comes back first: outwards belongs to the page, not to the map. */
    if (e.deltaY > 0 && pageZoomed()) { e.stopPropagation(); return; }
    e.preventDefault();
  };
  const gesture = (e: Event) => { if (on() && !pageZoomed()) e.preventDefault(); };
  el.addEventListener('wheel', wheel, { passive: false, capture: true });
  el.addEventListener('gesturestart', gesture, { passive: false });
  el.addEventListener('gesturechange', gesture, { passive: false });
  return () => {
    el.removeEventListener('wheel', wheel, { capture: true });
    el.removeEventListener('gesturestart', gesture);
    el.removeEventListener('gesturechange', gesture);
  };
}
