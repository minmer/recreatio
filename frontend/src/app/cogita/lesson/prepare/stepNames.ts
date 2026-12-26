/** 2026-12-26 — the name of the step a lesson stands on (a question by its own words), for "Go on at: …" outside the desk. */

import { useMemo } from 'react';

import { contentOfLibrary } from '../../FlowPlayer';
import { useAsyncKeep, useCtx } from '../../ui';
import { deskStepName } from '../desk/LessonDesk';
import type { ClassLesson } from '../startClassLesson';

/** `on`: there is a lesson to name (else no questions are counted). '' — nothing shown yet, or not known (yet). */
export function useStepNames(on: boolean): (at: ClassLesson['at']) => string {
  const { lib } = useCtx();
  const [cards] = useAsyncKeep(on ? () => lib.cards('flow').then((r) => r.cards) : null, [lib, lib.revision, on]);
  const content = useMemo(() => (cards == null ? null : contentOfLibrary(lib, cards)), [lib, cards]);
  return (at) => {
    const node = at === null ? undefined : content?.flow(at.flow)?.graph.nodes.find((n) => n.id === at.step);
    return node === undefined || content === null ? '' : deskStepName(node, content);
  };
}
