/**
 * 2026-12-26 — SOLANGE EINE WELT GELADEN IST, was die anderen über den Lernenden hier sagen (`beside.ts`; documentation/COGITA-WORLDS.md, 4c).
 * Klein und für sich: die Seiten einer Baza ohne Karte (Powtórki, Ścieżka) sollen dieselben Türme sehen, ohne das Programm der Karte zu laden.
 */

import { useEffect } from 'react';

import type { Me } from '../../core/me';
import type { Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { learnersOf } from './home';

export function useBeside(lib: CogitaLibrary | null, learner: Learner | null, me: Pick<Me, 'ring'> | null): void {
  const s = lib?.settings();
  const names = JSON.stringify([s?.handle, s?.worlds.map((w) => [w.id, w.handle])]);
  useEffect(() => {
    if (lib === null || learner === null) return undefined;
    let stop: (() => void) | null = null, gone = false;
    /* 4a — a home and its addition as one: each half by itself (`joinedLearner.ts` puts them together). */
    const both = learnersOf(learner);
    if (both !== null && lib.parts === undefined) return undefined;
    void import('./beside').then((b) => {
      if (gone) return;
      const stops = both === null || lib.parts === undefined ? [b.gatherBeside(lib, learner, me).stop] : [b.gatherBeside(lib.parts.home, both.home, me).stop, b.gatherBeside(lib.parts.addition, both.own, me).stop];
      stop = () => { for (const one of stops) one(); };
    }).catch(() => undefined);
    return () => { gone = true; stop?.(); };
  }, [lib, learner, me, names]);
}
