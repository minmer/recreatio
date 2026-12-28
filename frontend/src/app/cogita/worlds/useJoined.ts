/**
 * 2026-12-26 — THE JOINED WORLD FOR THE PAGES OF AN ADDITION (`joined.ts`; documentation/COGITA-WORLDS.md, 4a): decided once, in the hub of the
 * base. Joined is only what ONE learner sees for themselves at the address of the addition: never in a class (its teacher sees the single
 * base), never while leading, never in part of a world, never without an account — and never at the address of the home.
 * <code>
 *   useJoined(…)    `null` the addition alone · `undefined` still being found out · else the library of both, kept up to date
 *   TOGETHER        the pages that show it; every other one (cards, classes, contests, live, look through …) stays with the single base
 * </code>
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Me } from '../../core/me';
import { useTeachChoice } from '../lesson/teachChoice';
import { accountSources, drawnFrom, useSources, type SourceState } from '../sources';
import { CogitaLibrary } from '../store';
import { homeIdOf } from './home';
import { homeSource, JOINED_ON, JoinedLibrary } from './joined';
import { basesOf } from './near';

export const TOGETHER: ReadonlySet<string> = new Set(['swiat', 'nauka', 'sciezka', 'przebiegi', 'odcinki', 'arkusze', 'postepy', 'nagrody', 'tablice']);

/** Who wants to see an addition by itself, as long as this tab is open. */
const ALONE = new Set<string>();

export interface JoinedHere {
  readonly lib: JoinedLibrary | null | undefined;
  /** This addition could be shown with its home here (then the line offers it). */
  readonly may: boolean;
  readonly alone: boolean;
  readonly setAlone: (alone: boolean) => void;
}

export function useJoined({ lib, sources, me, learning, classArea }: {
  readonly lib: CogitaLibrary; readonly sources: SourceState | undefined; readonly me: Me | null;
  /** The side of the base where one learns. */
  readonly learning: boolean;
  readonly classArea: string | null | undefined;
}): JoinedHere {
  const [alone, setIt] = useState(() => ALONE.has(lib.libraryId));
  const setAlone = useCallback((on: boolean) => { if (on) ALONE.add(lib.libraryId); else ALONE.delete(lib.libraryId); setIt(on); }, [lib]);
  const leading = useTeachChoice(lib.libraryId) === 'lead';
  const wanted = JOINED_ON && learning && me !== null && !leading && typeof classArea !== 'string' && !lib.store.partial && homeIdOf(lib.store) !== null;
  /* Asked anew when the sources of the addition are there: the home is one of them. */
  const source = wanted && sources?.loading !== true && classArea === null ? homeSource(lib) : null;
  const store = source?.store ?? null;
  const home = useMemo(() => {
    if (store === null) return null;
    const made = new CogitaLibrary(store, false);
    made.python = lib.python;
    return made;
  }, [store, lib]);
  const open = useMemo(() => (me === null || store === null ? null : accountSources(me)), [me, store]);
  const drawn = useSources(home, open);
  const reading = home !== null && drawn.loading && drawnFrom(home.store).length > 0;
  /* Whoever writes in the home is in no class of it: their answers go to their own area (`holders.ts`). */
  const [writes, setWrites] = useState<{ readonly id: string; readonly writes: boolean } | null>(null);
  const homeId = home?.libraryId ?? null;
  useEffect(() => {
    if (homeId === null || me === null) return undefined;
    let alive = true;
    const say = (on: boolean) => { if (alive) setWrites({ id: homeId, writes: on }); };
    void basesOf(me).then((rows) => say(rows.find((r) => r.libraryId === homeId)?.writes === true), () => say(false));
    return () => { alive = false; };
  }, [homeId, me]);
  const homeWrites = writes !== null && writes.id === homeId ? writes.writes : undefined;
  const ready = home !== null && !alone && !reading && homeWrites !== undefined;
  const joined = useMemo(() => (ready ? new JoinedLibrary({ home, addition: lib, homeWrites }) : null), [ready, home, lib, homeWrites]);
  /* What changes in one of them comes along — after the picture, never while it is drawn. */
  const [, setTick] = useState(0);
  const at = joined === null || home === null ? '' : `${home.revision}|${lib.revision}`;
  useEffect(() => { if (joined !== null && joined.refresh()) setTick((n) => n + 1); }, [joined, at]);
  const waiting = wanted && !alone && (classArea === undefined || sources?.loading === true || (home !== null && !ready));
  return useMemo(() => ({ lib: waiting ? undefined : joined, may: home !== null, alone, setAlone }), [waiting, joined, home, alone, setAlone]);
}
