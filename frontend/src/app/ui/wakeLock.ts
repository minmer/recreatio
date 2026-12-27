/** 2026-12-27 — THE DEVICE STAYS AWAKE while this view stands (where the browser can): a big screen, a contest, a lesson. Taken again after the window was hidden. */
import { useEffect } from 'react';

interface Lock { release: () => Promise<void> }
export function useWakeLock(on = true): void {
  useEffect(() => {
    if (!on) return undefined;
    let lock: Lock | null = null;
    let gone = false;
    /* A lock that comes only after the view has gone is let go at once. */
    const take = () => {
      if (document.visibilityState === 'hidden') return;
      void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock?.request('screen').then((l) => { if (gone) void l.release().catch(() => undefined); else lock = l; }).catch(() => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => undefined); };
  }, [on]);
}
