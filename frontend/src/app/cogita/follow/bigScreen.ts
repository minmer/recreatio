/** 2026-12-26 (documentation/COGITA-ORDER.md F4) — THE BIG SCREEN OF A LESSON SAYS THAT IT IS OPEN (`followModel.ts` `BIG_SCREEN`), so the pupils' devices can say "Look to the front". */

import { useEffect } from 'react';

import { newId } from '../../core/ids';
import { postEvents } from '../live';
import { BIG_SCREEN, SCREEN_EVERY } from './followModel';

/** While `on`: at once, every minute, and once more when the window is closed. It carries nothing but a number of this window. */
export function useBigScreen(on: boolean, sessionId: string, epoch: number): void {
  useEffect(() => {
    if (!on) return undefined;
    const screen = newId();
    const say = (here: boolean) => postEvents(sessionId, [{ eventId: newId(), kind: BIG_SCREEN, epoch, plain: JSON.stringify({ screen, on: here, at: Date.now() }) }]).catch((e: unknown) => { console.warn('follow: the big screen could not say that it is open', e); });
    void say(true);
    const timer = window.setInterval(() => void say(true), SCREEN_EVERY);
    const leave = () => { void say(false); };
    /* Back from the browser's memory (bfcache): open again. */
    const come = (e: PageTransitionEvent) => { if (e.persisted) void say(true); };
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', come);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', leave); window.removeEventListener('pageshow', come); leave(); };
  }, [on, sessionId, epoch]);
}
