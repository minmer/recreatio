/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F5) — A PATH AND AN ARENA for a class on its own (`OwnRun.tsx`): the players as everywhere, only
 * that they say where the pupil is.
 */

import { useEffect, useMemo, useState } from 'react';

import { useDark } from '../../core/theme';
import { Loading } from '../../ui/Loading';
import { contentOfLibrary, FlowPlayer } from '../FlowPlayer';
import type { Flow } from '../flow';
import { positionFor, type Learner } from '../learn';
import { useAsync, useCtx } from '../ui';
import { towerCards } from '../worksheet/run/TeachPath';
import { RunArena } from '../worldmap/play/RunArena';
import type { RunSession } from '../worldmap/wmRuns';
import type { OnWhere } from './pupilWhere';

export function PathRun({ flow, learner, from, onWhere, onClose }: { flow: Flow; learner: Learner; from?: string; onWhere: OnWhere; onClose: () => void }) {
  const { lib } = useCtx();
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const content = useMemo(() => (set == null ? null : contentOfLibrary(lib, set.cards)), [lib, set]);
  const [jump] = useState(() => (from === undefined ? null : { step: from, at: Date.now() }));
  /* The player keeps the place at every step: from there it is told (a detour is still the step it began at). */
  useEffect(() => {
    const total = flow.graph.nodes.length;
    const read = () => {
      const p = positionFor(learner.progress.positions, flow);
      onWhere({ step: p?.step ?? from ?? flow.start ?? '', done: p?.done === true ? total : Math.max(0, Math.min(total - 1, (p?.visited.length ?? 0) - 1)), total, state: p?.done === true ? 'done' : 'here', left: p?.done === true ? [] : flow.graph.nodes.map((n) => n.id).filter((id) => id !== p?.step && !(p?.visited ?? []).includes(id)) });
    };
    read();
    return learner.subscribe(read);
  }, [flow, learner, from, onWhere]);
  if (content === null) return <Loading />;
  return <FlowPlayer flow={flow} content={content} learner={learner} gate={false} jumpTo={jump} endToClose onClose={onClose} />;
}

/** The questions of one tower, once each until right — as "Conquer" on the map, in the arena's layout. */
export function ArenaRun({ tower, learner, kept, keep, onWhere, onClose }: {
  tower: string; learner: Learner;
  /** The run the teacher interrupted (`sealedNote.ts`). */
  kept: unknown; keep: (s: RunSession | null) => void;
  onWhere: OnWhere; onClose: () => void;
}) {
  const { lib } = useCtx();
  const dark = useDark();
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const [session] = useState(() => (typeof kept === 'object' && kept !== null && Array.isArray((kept as RunSession).order) ? kept as RunSession : null));
  /* The questions as they were when the run began: an answer does not change them under it. */
  const [cards, setCards] = useState<ReturnType<typeof towerCards> | null>(null);
  if (cards === null && set != null) setCards(towerCards(set.cards, tower));
  const e = lib.entity(tower);
  if (cards === null) return <Loading />;
  return (
    <RunArena dark={dark} tone={null} lib={lib} learner={learner} place={tower} name={e === undefined ? tower : lib.label(e)} cards={cards} kept={{ session, keep }}
      onSeen={(s) => onWhere({ step: '', done: s.taken, total: s.taken + s.left, state: s.left === 0 ? 'done' : 'here' })} onClose={onClose} />
  );
}
