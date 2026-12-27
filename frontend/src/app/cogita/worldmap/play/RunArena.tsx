/**
 * 2026-12-26 (owner: "give the repetition and conquering of a tower the same layout as the arena layout when fighting for a tower") —
 * A RUN THROUGH A TOWER ("Conquer fully", or a conquest without the world model) IN THE ARENA'S LAYOUT: the tower's guardian stands in
 * the arena with one dot per question (red: still open, green: right), the run's own card (`WorldRun`) in front of it. The rules of the
 * run stay `wmRuns.ts`; this file only shows it (the screen is `.rg-duel`, regions.css).
 */

import { lazy, Suspense, useMemo, useRef, useState } from 'react';

import { useMotion } from '../../../ui/motion';
import { softEdges } from '../../../ui/softEdges';
import { CalcDockSlot } from '../../calc/calcHost';
import { hueOf } from '../map3d/m3Guardians';
import { hubShape } from '../regions/hubShape';
import { weakMotion } from '../regions/mapFeel';
import { WorldRun, type RunTold } from '../WorldRun';
import { useDuelFit } from './duelFit';
import type { ArenaBefore, ArenaGuardian, ArenaMoment } from './arena/arenaModel';
import '../regions/regions.css';
import './challenge.css';

const Arena = lazy(() => import('./arena/Arena').then((m) => ({ default: m.Arena })));

export function RunArena(p: Omit<Parameters<typeof WorldRun>[0], 'onTell' | 'placed'> & { readonly dark: boolean; readonly tone: number | null; /** 2026-12-26 — how far the run is (the class on its own, `follow/OwnRun.tsx`). */ readonly onSeen?: (s: RunTold) => void }) {
  const { dark: darkNow, tone, onSeen, ...run } = p;
  /* As the map was when the run began (the hour does not change it in the middle). */
  const [dark] = useState(darkNow);
  const motion = useMotion();
  const [now, setNow] = useState<RunTold | null>(null);
  const [moment, setMoment] = useState<ArenaMoment | null>(null);
  const shape = useMemo(() => { const h = hubShape(0); return { sides: h.sides, star: h.star }; }, []);
  const tell = (s: RunTold): void => {
    if (s.last !== null && s.last.n !== now?.last?.n) {
      const before: ArenaBefore = { lights: now?.left ?? s.left, taken: now?.taken ?? s.taken, grown: 0, gaveWay: false, tone };
      setMoment({ kind: s.last.right ? 'right' : 'wrong', since: performance.now(), tower: p.place, before: { [p.place]: before } });
    } else if (s.last === null) setMoment(null);
    setNow(s);
    onSeen?.(s);
  };
  const guard: ArenaGuardian = { id: p.place, name: p.name, hue: hueOf({ tower: p.place, hue: Number.NaN }), shape, lights: now?.left ?? 0, taken: now?.taken ?? 0, warm: 0, grown: 0, gaveWay: false, tone };
  const duelEl = useRef<HTMLElement>(null);
  useDuelFit(duelEl, true);
  const all = guard.lights + (guard.taken ?? 0);
  return (
    <section ref={duelEl} className={`rg-page rg-duel mo-fade${dark ? ' is-dark' : ''}`} data-world-run-arena={p.place}>
      <div className="rg-duel-arena">
        {now !== null && (
          <Suspense fallback={null}>
            <Arena className="mo-fade" scope="tower" guardians={[guard]} asking={p.place} moment={moment} won={all === 0 ? 0 : (guard.taken ?? 0) / all} dark={dark} motion={motion} weak={weakMotion()} />
          </Suspense>
        )}
        <CalcDockSlot column />
      </div>
      <div ref={softEdges} className="rg-run rg-duel-card wk-edges"><div className="cg-ch-frame"><WorldRun {...run} placed onTell={tell} /></div></div>
    </section>
  );
}
