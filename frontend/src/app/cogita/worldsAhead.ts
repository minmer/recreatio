/**
 * 2026-12-20 — THE KEPT WORLDS FOLLOW BY THEMSELVES (`worldOffline.ts`): a moment after the start and whenever somebody comes back, the
 * worlds this device keeps are checked for news — nothing else in the app waits for it, and without a kept world nothing is loaded
 * for it at all. In a browser the parts of the program a world is shown with are fetched too, so that an open tab can go on alone.
 */

import { useEffect } from 'react';

import { ahead, thrifty, type AheadTask } from '../core/ahead';
import { worldPrefix } from '../core/away';
import { idbKeys } from '../core/idb';
import { loadMe } from '../core/me';
import { native } from '../core/platform';
import { keepsKey, type Who } from '../core/session';
import { loadTex } from '../ui/tex/Tex';

const CODE: readonly AheadTask[] = [
  { key: 'code:world', kind: 'code', when: 'idle', run: () => import('./worldmap/WorldScreen') },
  { key: 'code:world3d', kind: 'code', when: 'idle', run: () => import('./worldmap/map3d/gl/m3Gl') },
  { key: 'code:charts', kind: 'code', when: 'idle', run: () => import('./KnowCharts') },
  { key: 'code:tex', kind: 'code', when: 'idle', run: () => loadTex() },
  { key: 'code:visuals', kind: 'code', when: 'idle', run: () => import('../library/visuals/Visuals') },
  { key: 'code:drawing', kind: 'code', when: 'idle', run: () => import('../pages/motion/LiveDrawing') }
];
const BREATH_MS = 6000;
/** One look per this long, however often the page comes to the front. */
const LOOK_MS = 10 * 60_000;

export function useWorldsAhead(who: Who): void {
  useEffect(() => {
    if (!keepsKey(who)) return undefined;
    let back: () => void = () => undefined;
    let coded = native;
    const offer = () => {
      if (document.visibilityState === 'hidden') return;
      back();
      back = ahead([{
        key: `worlds:${who.accountId}:${Math.floor(Date.now() / LOOK_MS)}`, kind: 'data', when: 'idle',
        run: async () => {
          if ((await idbKeys('offline', worldPrefix(who.accountId))).length === 0) return;
          if (!coded) { coded = true; ahead(CODE); }
          if (thrifty()) return;
          const me = await loadMe(who);
          if (me !== null) await (await import('./worldOffline')).refreshWorlds(who, me);
        }
      }]);
    };
    const timer = setTimeout(offer, BREATH_MS);
    document.addEventListener('visibilitychange', offer);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', offer); back(); };
  }, [who]);
}
