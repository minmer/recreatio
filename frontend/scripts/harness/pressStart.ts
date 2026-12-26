/* i18n-ignore-file — a test harness. */
/**
 * 2026-12-26 — THE PRESS ON THE WORLD'S START CARD (`WorldScreen`: the tab "World map" shows a calm card first): the harness pages that
 * test the open map press its one button as the learner would — once per page (leaving the map then shows the card and stays there);
 * `rearm()` for a page that lets the screen come again. `?calm=1`: never (a check presses it itself).
 */
let armed = !new URLSearchParams(location.search).has('calm');
export const rearm = (): void => { armed = !new URLSearchParams(location.search).has('calm'); };
const press = () => {
  if (!armed) return;
  const b = document.querySelector<HTMLButtonElement>('[data-world-screen] [data-world-start-go]');
  if (b === null) return;
  armed = false;
  b.click();
};
new MutationObserver(press).observe(document.documentElement, { subtree: true, childList: true });
