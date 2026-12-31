/**
 * A described group asks its questions first, and only its administrators can let somebody in without them (0170, `EntryGate.AdminOnly`). Whoever
 * lets people in without being one is told before they choose anything, not after the press.
 */

import { useEffect, useState } from 'react';

import { entryFeatures, loadDescription, offersEntry } from './model';

/** `areaIds`: the groups somebody would come into and does not administer. Is one of them described? Unknown counts as no: the service refuses anyway. */
export function useAsksFirst(areaIds: readonly string[]): boolean {
  const [asks, setAsks] = useState(false);
  const key = areaIds.join(',');
  useEffect(() => {
    setAsks(false);
    if (key === '') return undefined;
    let live = true;
    void entryFeatures().then(async (f) => {
      if (!offersEntry(f)) return;
      const found = await Promise.all(key.split(',').map((id) => loadDescription(id).then((d) => d.version > 0, () => false)));
      if (live) setAsks(found.includes(true));
    });
    return () => { live = false; };
  }, [key]);
  return asks;
}
