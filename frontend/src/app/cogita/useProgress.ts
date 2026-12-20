/**
 * 2026-12-20 — THE PROGRESS A VIEW SHOWS. A view follows its learner (`subscribe`) and redraws with every change. While something else
 * covers it (questions over the map, a story in full screen) it need not: `hold` keeps the progress it last showed, so an answer does not
 * recompute a view nobody sees. When `hold` ends, the same render already reads the new progress.
 * <code>
 *   const progress = useProgress(learner, covered);
 * </code>
 */

import { useEffect, useReducer, useRef } from 'react';

interface Followed<P> {
  readonly progress: P;
  subscribe(listener: () => void): () => void;
}

export function useProgress<P>(learner: Followed<P> | null, hold = false): P | undefined {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const shown = useRef<{ readonly of: Followed<P> | null; readonly progress: P | undefined }>({ of: null, progress: undefined });
  if (!hold || shown.current.of !== learner) shown.current = { of: learner, progress: learner?.progress };
  useEffect(() => {
    if (learner === null) return undefined;
    /* Always subscribed (a learner nobody follows does not hear the other parts of the page); held: nothing is drawn. */
    const off = learner.subscribe(() => { if (!hold) redraw(); });
    if (!hold && shown.current.progress !== learner.progress) redraw();
    return off;
  }, [learner, hold]);
  return shown.current.progress;
}
