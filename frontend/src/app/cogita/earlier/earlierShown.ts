/**
 * DOES THE MENU NEED "EARLIER WORLDS"? Remembered on this device under the account, so that it does not flicker; looked at again once per tab, when
 * the page has nothing better to do (`earlierWorlds.ts`, loaded only then). As long as nobody knows, the entry is there.
 */

import { useEffect, useState } from 'react';

import { copiesOf } from '../../core/copies';
import { forgetOnLeaving } from '../../core/leaving';
import { useMe, useWho } from '../../core/me';

const HIDDEN = 'recreatio.earlier.none';
const CHANGED = 'recreatio:earlier';
const place = (): string => `${HIDDEN}:${copiesOf()?.accountId ?? ''}`;
const none = (): boolean => { try { return copiesOf() !== null && globalThis.localStorage?.getItem(place()) === '1'; } catch { return false; } };

export function rememberEarlier(empty: boolean): void {
  if (copiesOf() === null || none() === empty) return;
  try { if (empty) globalThis.localStorage?.setItem(place(), '1'); else globalThis.localStorage?.removeItem(place()); } catch { return; }
  window.dispatchEvent(new Event(CHANGED));
}

let asked: string | null = null;
const CALM = 4000;

/** Is there anything left for this account in the earlier worlds? */
export function useEarlierShown(): boolean {
  const ring = useMe(useWho())?.ring;
  const [shown, setShown] = useState(() => !none());
  useEffect(() => {
    const again = (): void => setShown(!none());
    again();
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, [ring]);
  useEffect(() => {
    const account = copiesOf()?.accountId ?? null;
    if (ring === undefined || account === null || asked === account) return undefined;
    const timer = setTimeout(() => {
      asked = account;
      void Promise.all([import('./earlierWorlds'), import('../../library/library')]).then(async ([m, l]) => m.earlierOf(ring, (await l.loadLibraries()).libraries)).catch(() => { asked = null; });
    }, CALM);
    return () => clearTimeout(timer);
  }, [ring]);
  return shown;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => { asked = null; });
