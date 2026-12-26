/** 2026-12-26 (COGITA-ORDER F7) — FOR WHOM a lesson can be prepared: the classes I lead with this base, and the base itself (a lesson with a link and a code). */

import { useMemo } from 'react';

import { useCtx } from '../../ui';
import { keptLeadArea, useLeadAreas } from '../MapClassTools';
import type { WhomArea } from './work';

/** `null`: being looked up. Whoever writes here may lead a lesson in the base's own area, also without managing it. */
export function useWhom(): readonly WhomArea[] | null {
  const { lib, me, writes, name } = useCtx();
  const areas = useLeadAreas(lib, me);
  return useMemo(() => {
    if (areas === null) return null;
    return writes && me !== null && !areas.some((a) => a.own) ? [...areas, { areaId: lib.areaId, name, own: true }] : areas;
  }, [areas, writes, me, lib.areaId, name]);
}

/** The class chosen for a new lesson: the one of the last time (here or on the map), else the only one. */
export function firstWhom(whom: readonly WhomArea[], libraryId: string): string {
  const last = keptLeadArea(libraryId);
  return whom.find((w) => w.areaId === last)?.areaId ?? (whom.length === 1 ? whom[0]!.areaId : '');
}
