/**
 * 2026-12-06 — DIE KARTE, LAZY: MapLibre (über 1 MB) lädt erst, wenn eine Karte gezeigt wird; bis dahin hält ein Platz die Höhe.
 * Überall, wo eine Karte steht (Zaun ```map im Zapis, Schlüssel "map" einer Frage), über diese eine Tür.
 */

import { lazy, Suspense } from 'react';

import type { LatLon, MapSpec } from './mapSpec';
import type { MapOverlay } from './VectorMap';

const VectorMap = lazy(() => import('./VectorMap'));

export function MapView(props: { spec: MapSpec; overlays?: readonly MapOverlay[]; pick?: LatLon | null; onPick?: (at: LatLon) => void; size?: 'normal' | 'tall' }) {
  return (
    <Suspense fallback={<div className={`vm-wait is-${props.size ?? 'normal'}`} aria-hidden />}>
      <VectorMap {...props} />
    </Suspense>
  );
}
