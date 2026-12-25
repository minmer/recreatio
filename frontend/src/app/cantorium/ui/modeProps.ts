/**
 * 2026-12-25 — WHAT A MODE OF THE SESSION SCREEN GETS (documentation/CANTORIUM.md "Where it lives"): Nagrywanie (`record/`), Edycja
 * (`edit/EditMode.tsx`) and Miks (`mix/MixMode.tsx`) are drawn inside the same frame (`SessionScreen.tsx`) and read the session
 * themselves through `useStudioIndex`.
 */
import { useEffect, useState } from 'react';
import type { Me } from '../../core/me';
import type { LibraryStore } from '../../library/libraryStore';
import { studioIndex, type StudioIndex } from '../store/docs';
import type { OpenStudio } from '../store/studio';

export interface ModeProps {
  readonly me: Me;
  readonly studio: OpenStudio;
  readonly sessionId: string;
  /** What follows the mode in the address (`cantorium/<studio>/<session>/<mode>/…`). */
  readonly trail: readonly string[];
  /** The studio may be changed (write access to its area). */
  readonly canWrite: boolean;
}

/** The studio's documents, redrawn whenever its store changes. */
export function useStudioIndex(store: LibraryStore): StudioIndex {
  const [, setTick] = useState(0);
  useEffect(() => store.subscribe(() => setTick((n) => n + 1)), [store]);
  return studioIndex(store);
}
