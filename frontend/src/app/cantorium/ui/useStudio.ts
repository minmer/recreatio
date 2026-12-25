/**
 * 2026-12-25 — A STUDIO OPENED FOR A SCREEN (documentation/CANTORIUM.md "Data model"): the studio's own store (`store/studio.ts`
 * `studioStore`, isolated from the other parts' stores), synced when the screen opens and again when the tab comes back, redrawn on
 * every change. Browser glue.
 */

import { useEffect, useMemo, useState } from 'react';
import type { Ring } from '../../core/keys';
import type { OpenLibrary } from '../../library/library';
import { studioStore, type OpenStudio } from '../store/studio';

export function useStudio(ring: Ring, library: OpenLibrary): { readonly studio: OpenStudio | null; readonly failed: unknown } {
  const store = useMemo(() => studioStore(ring, library), [ring, library.libraryId, library.areaId]);
  const [ready, setReady] = useState(store.loaded);
  const [failed, setFailed] = useState<unknown>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const off = store.subscribe(() => setTick((n) => n + 1));
    setReady(store.loaded);
    store.sync().then(() => { if (alive) { setReady(true); setFailed(null); } }, (e: unknown) => { if (alive) setFailed(e); });
    const again = () => { if (document.visibilityState === 'visible') void store.sync().catch(() => undefined); };
    document.addEventListener('visibilitychange', again);
    return () => { alive = false; off(); document.removeEventListener('visibilitychange', again); };
  }, [store]);

  const studio = useMemo(() => (ready ? { library, store } : null), [ready, library, store]);
  return { studio, failed };
}
