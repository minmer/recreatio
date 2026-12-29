/** ORBIS — one opened world for a screen: opened, listened to, closed. */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { Ring } from '../../core/keys';
import type { LayerId } from '../core/types';
import type { LiveSession } from './live';
import { openSession } from './openSession';
import type { Trouble } from './session';

export interface SessionHere {
  /** `null`: being opened, or `trouble`. */
  readonly session: LiveSession | null;
  readonly trouble: Trouble | null;
  readonly again: () => void;
}

const nothing = (): void => undefined;

/** `ring`: `undefined` = not known yet, `null` = nobody is signed in. Draws again with every `revision`. */
export function useSession(ring: Ring | null | undefined, layer: LayerId): SessionHere {
  const [opened, setOpened] = useState<{ readonly session: LiveSession | null; readonly trouble: Trouble | null }>({ session: null, trouble: null });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (ring === undefined) return undefined;
    let alive = true;
    let mine: LiveSession | null = null;
    setOpened({ session: null, trouble: null });
    openSession(ring, layer).then((got) => {
      if ('trouble' in got) { if (alive) setOpened({ session: null, trouble: got.trouble }); return; }
      if (!alive) { got.session.close(); return; }
      mine = got.session;
      setOpened({ session: mine, trouble: null });
    }, (e: unknown) => { if (alive) setOpened({ session: null, trouble: { text: e instanceof Error ? e.message : String(e), again: true } }); });
    return () => { alive = false; mine?.close(); };
  }, [ring, layer, tries]);

  const { session, trouble } = opened;
  useSyncExternalStore(useCallback((heard: () => void) => (session === null ? nothing : session.subscribe(heard)), [session]), () => session?.revision ?? 0);
  return { session, trouble, again: useCallback(() => { setTries((n) => n + 1); }, []) };
}
