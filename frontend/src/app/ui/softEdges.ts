/**
 * 2026-12-26 (the owner: "the top and the bottom of the scroll should have a transparent gradient on the scroll side, to show that there is
 * something more to scroll") — THE SOFT EDGE OF A SCROLLING PANEL. One function, one css rule (`.wk-edges`, kit.css):
 *
 *   <div ref={softEdges} className="… wk-edges">                       the panel itself scrolls (overflow-y: auto)
 *
 * It writes how much of the panel is hidden above and below (`--wk-over-top`, `--wk-over-foot`, px) and says so (`data-edges`: "above",
 * "below", "above below"; absent: everything is seen). The css fades exactly that side, at most `--wk-edge` far and never more than what is
 * hidden: the edge comes and goes with the scrolling itself, nothing is animated. What sticks to the panel's foot stands above the fade
 * (`bottom: var(--wk-edge-foot)`). A stable ref (the same function in every place); it lets go by itself once the panel is gone.
 */
const watched = new WeakSet<HTMLElement>();

export function softEdges(el: HTMLElement | null): void {
  if (el === null || watched.has(el) || typeof ResizeObserver === 'undefined') return;
  watched.add(el);
  let raf = 0;
  const read = () => {
    raf = 0;
    const top = Math.max(0, Math.round(el.scrollTop)), foot = Math.max(0, Math.round(el.scrollHeight - el.clientHeight - el.scrollTop));
    const more = `${top > 1 ? 'above' : ''}${top > 1 && foot > 1 ? ' ' : ''}${foot > 1 ? 'below' : ''}`;
    el.style.setProperty('--wk-over-top', `${top > 1 ? top : 0}px`);
    el.style.setProperty('--wk-over-foot', `${foot > 1 ? foot : 0}px`);
    if (more === '') delete el.dataset.edges; else if (el.dataset.edges !== more) el.dataset.edges = more;
  };
  const ask = () => { if (raf === 0) raf = requestAnimationFrame(read); };
  const sizes = new ResizeObserver(() => { if (el.isConnected) ask(); else stop(); });
  /* What grows inside changes how much is hidden, not the panel's own size. */
  const inside = () => { sizes.disconnect(); sizes.observe(el); for (const c of el.children) sizes.observe(c); };
  const parts = new MutationObserver(() => { inside(); ask(); });
  const stop = () => { cancelAnimationFrame(raf); sizes.disconnect(); parts.disconnect(); el.removeEventListener('scroll', ask); watched.delete(el); };
  el.addEventListener('scroll', ask, { passive: true });
  parts.observe(el, { childList: true });
  inside();
  read();
}
