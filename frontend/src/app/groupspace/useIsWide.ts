import { useSyncExternalStore } from 'react';

const media = () => window.matchMedia('(min-width: 60rem)');

/** Room for two columns? The order of the parts differs then, for the eye and for the screen reader alike. */
export const useIsWide = (): boolean => useSyncExternalStore(
  (changed) => { const m = media(); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); },
  () => media().matches
);
