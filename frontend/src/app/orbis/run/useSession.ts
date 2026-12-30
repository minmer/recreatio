/** ORBIS — one opened world for a screen: opened, listened to, closed. */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { Ring } from '../../core/keys';
import type { LayerId } from '../core/types';
import type { LiveSession } from './live';
import { openSession } from './openSession';
import type { Trouble } from './session';
import { whoLearns, type Candidate } from './whoHere';

export interface SessionHere {
  /** `null`: being opened, or `trouble`. */
  readonly session: LiveSession | null;
  readonly trouble: Trouble | null;
  readonly again: () => void;
  /** Several learned here with a link: who is it? `choose(null)`: none of them. */
  readonly whose: readonly Candidate[] | null;
  readonly choose: (line: string | null) => void;
}

const nothing = (): void => undefined;

/** `ring`: `undefined` = not known yet, `null` = nobody is signed in. Draws again with every `revision`. */
export function useSession(ring: Ring | null | undefined, layer: LayerId): SessionHere {
  const [opened, setOpened] = useState<{ readonly session: LiveSession | null; readonly trouble: Trouble | null; readonly whose?: readonly Candidate[] }>({ session: null, trouble: null });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (ring === undefined) return undefined;
    let alive = true;
    let mine: LiveSession | null = null;
    setOpened({ session: null, trouble: null });
    openSession(ring, layer).then((got) => {
      if ('trouble' in got) { if (alive) setOpened({ session: null, trouble: got.trouble }); return; }
      if ('whose' in got) { if (alive) setOpened({ session: null, trouble: null, whose: got.whose }); return; }
      if (!alive) { got.session.close(); return; }
      mine = got.session;
      setOpened({ session: mine, trouble: null });
    }, (e: unknown) => { if (alive) setOpened({ session: null, trouble: { text: e instanceof Error ? e.message : String(e), again: true } }); });
    return () => { alive = false; mine?.close(); };
  }, [ring, layer, tries]);

  const { session, trouble, whose = null } = opened;
  useSyncExternalStore(useCallback((heard: () => void) => (session === null ? nothing : session.subscribe(heard)), [session]), () => session?.revision ?? 0);
  const again = useCallback(() => { setTries((n) => n + 1); }, []);
  const choose = useCallback((line: string | null) => { whoLearns(layer, whose ?? [], line); again(); }, [layer, whose, again]);
  return { session, trouble, again, whose, choose };
}
