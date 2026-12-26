/** 2026-12-26 — for harness/worldsNeeds.tsx: what the other worlds say comes from the page itself (`__needs.beside`) instead of a service (`worlds/useBeside.ts`). */
import { useEffect } from 'react';
import type { Learner } from '../../src/app/cogita/learn';
import type { CogitaLibrary } from '../../src/app/cogita/store';

export function useBeside(lib: CogitaLibrary | null, learner: Learner | null): void {
  useEffect(() => {
    if (lib === null || learner === null) return;
    learner.sayBeside((globalThis as never as { __needs: { beside(lib: CogitaLibrary, learner: Learner): never } }).__needs.beside(lib, learner));
  }, [lib, learner]);
}
