/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — A SMALL NOTE ON THIS DEVICE, sealed under the key of the lesson: the run through a tower
 * that the teacher interrupted ("Back to the front"). A story, a laboratory and a path keep their place with the learner; a run through a
 * tower has none, so it lies here until it is over — also when the page is loaded again.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { newId } from '../../core/ids';
import { openEvent, sealForSession } from '../live';

const PREFIX = 'recreatio:cogita:lesson-run:';
const KEEP_DAYS = 3;

function tidy(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX) && Date.now() - ((JSON.parse(localStorage.getItem(key) ?? '{}') as { at?: number }).at ?? 0) > KEEP_DAYS * 864e5) localStorage.removeItem(key);
    }
  } catch { /* nothing to tidy */ }
}

/** `undefined`: still being opened; `null`: there is none. */
export function useSealedNote<T>(name: string, key: Uint8Array): { readonly value: T | null | undefined; readonly put: (v: T | null) => void } {
  const slot = PREFIX + name.toLowerCase();
  const [value, setValue] = useState<T | null | undefined>(undefined);
  const turn = useRef(0);
  useEffect(() => {
    let alive = true;
    setValue(undefined);
    tidy();
    void (async () => {
      let found: T | null = null;
      try {
        const n = JSON.parse(localStorage.getItem(slot) ?? 'null') as { id?: string; sealed?: string } | null;
        if (n?.id !== undefined && n.sealed !== undefined) found = await openEvent({ eventId: n.id, epoch: 0, sealed: n.sealed, plain: null } as Parameters<typeof openEvent>[0], { session: () => key }) as T | null;
      } catch { /* unreadable: none */ }
      if (alive) setValue(found);
    })();
    return () => { alive = false; };
  }, [slot]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = useCallback((v: T | null) => {
    const mine = turn.current += 1;
    if (v === null) { try { localStorage.removeItem(slot); } catch { /* only now */ } return; }
    const id = newId();
    void sealForSession(key, id, v).then((sealed) => { if (turn.current === mine) localStorage.setItem(slot, JSON.stringify({ at: Date.now(), id, sealed })); }).catch(() => undefined);
  }, [slot, key]);
  return { value, put };
}
