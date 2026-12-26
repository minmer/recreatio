/**
 * MODUS „GEFÜHRT" (Tryb prowadzony, Schüler und Leinwand — `follow/FollowScreen.tsx` setzt `FollowViewContext`): die Kamera kommt von
 * der Lehrerin, ebenso Modus, Gewähltes und Tag-Ausschnitt (nichts davon wird hier gemerkt). Nichts lässt sich bedienen
 * (`WorldPillars.following`), keine Einladung, kein Rundgang, kein „Prowadź na żywo" im Menü.
 */

import { useEffect, useMemo, useRef } from 'react';

import { useFollowView } from '../../follow/followView';
import type { FollowMapState } from '../../follow/followModel';
import type { MapMode } from '../mapMode';

export function useFollowViewMode(apply: (map: FollowMapState) => void, whole: () => void): MapMode {
  const view = useFollowView();
  const explore = view?.explore === true;
  const following = view !== null;
  const map = view?.map ?? null;
  /* Was die Lehrerin zeigt, übernimmt die Karte — einmal je Meldung. */
  useEffect(() => { if (map !== null) apply(map); }, [map?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  /* 2026-12-26 — "Follow the teacher again": back to the teacher's picture, also when it has not moved since; without a camera of theirs
     (a lesson led from the desk) the whole map. */
  const loose = view?.loose === true;
  const cam = useMemo(() => (map === null || map.cam === null ? null : { ...map.cam }), [map?.at, loose]); // eslint-disable-line react-hooks/exhaustive-deps
  const wasLoose = useRef(loose);
  useEffect(() => { if (wasLoose.current && !loose && following && !explore && cam === null) whole(); wasLoose.current = loose; }, [loose]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!following) return { id: 'followView', active: false };
  /* 2026-12-07 — selbst erkunden: nur hingestellt; alles bleibt bedienbar. */
  if (explore) return { id: 'followView', active: true, camera: { follow: map?.cam ?? null, free: true }, menu: { live: null }, suppress: { tour: true, invite: true }, hostData: { 'data-world-following': 'explore' } };
  return {
    id: 'followView',
    active: true,
    /* 2026-12-26 — "Show it here" (`FollowScreen.tsx`): the pupil looks closer; the camera is theirs, everything else stays the teacher's. */
    camera: { follow: cam, ...(loose ? { free: true } : {}) },
    menu: { live: null },
    suppress: { tour: true, invite: true },
    hostClass: 'is-follow',
    hostData: { 'data-world-following': loose ? 'loose' : '1' }
  };
}

/** Ob die Karte unter diesem Kontext geführt wird (für Anfangswerte, bevor die Modi stehen). */
export const useFollowing = (): boolean => { const v = useFollowView(); return v !== null && v.explore !== true; };
