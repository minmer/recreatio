/** Out of `masses/MassParts.tsx` on 2026-12-29: the document pages need the clock without the Masses. */

import { useEffect, useState } from 'react';

/**
 * DIE UHR — alle halbe Minute, und sobald die Karte wieder sichtbar wird.
 * Ohne sie stünde um 18:05 noch „za 5 min" da, und nach Mitternacht der
 * gestrige Tag als „dziś".
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    const onShow = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onShow); };
  }, []);

  return now;
}
