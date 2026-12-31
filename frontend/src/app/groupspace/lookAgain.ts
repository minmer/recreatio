import { useEffect, useRef } from 'react';

/** Quiet: every three minutes while the tab is seen, and when somebody comes back to it, though not twice in ten seconds. */
const LOOK_EVERY = 180_000;
const LOOK_AGAIN = 10_000;

/** While somebody waits for an answer: ask again whether it is there. `look` asks one small question, never for the whole page. */
export function useLookAgain(waits: boolean, look: () => void): void {
  const ask = useRef(look);
  useEffect(() => { ask.current = look; });
  useEffect(() => {
    if (!waits) return undefined;
    let last = Date.now();
    const go = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < LOOK_AGAIN) return;
      last = Date.now();
      ask.current();
    };
    const timer = window.setInterval(go, LOOK_EVERY);
    document.addEventListener('visibilitychange', go);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', go); };
  }, [waits]);
}
