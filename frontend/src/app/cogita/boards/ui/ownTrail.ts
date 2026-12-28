/** The own way of a reader through boards, with the back button of the browser: every step in is a step there (2026-12-28). */

import { useCallback, useEffect, useState } from 'react';

import type { Step } from '../../../scriptorium/sermons/passages/walk';

type Trail = readonly Step[] | null;
type By = 'open' | 'back' | 'jump' | 'walk';

const stored = (): Trail => { const s = (window.history.state as { bdTrail?: unknown } | null)?.bdTrail; return Array.isArray(s) && s.length > 0 ? s as Step[] : null; };

export function useOwnTrail(): readonly [Trail, (next: Trail, by: By) => void] {
  const [trail, setTrail] = useState<Trail>(null);
  useEffect(() => {
    const on = () => setTrail(stored());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const go = useCallback((next: Trail, by: By) => {
    if (by === 'walk') { setTrail(next); return; }
    const had = stored();
    if (by === 'back' && had !== null && next !== null && next.length === had.length - 1) { window.history.back(); return; }
    try { window.history.pushState({ ...(window.history.state as object | null ?? {}), bdTrail: next }, ''); } catch { /* the step is only here */ }
    setTrail(next);
  }, []);
  return [trail, go];
}
