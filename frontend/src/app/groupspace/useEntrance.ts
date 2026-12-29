/** What the entrance of a group shows, loaded part by part: every part stands as soon as it is there, and none waits for another. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { appLang, fmtDate } from '../core/i18n';
import { Unreachable } from '../core/session';
import { linesOf, thingSources, type ThingLine } from '../people/things';
import type { RoadStep } from '../ui/trail/Trail';
import { arrange, type Arranged } from './arrange';
import { callerId, findCaller, groupDocOf, type Caller, type GroupDoc, type Stranger } from './caller';
import { peopleFor, type GroupPeople } from './people';
import { loadRoad } from './road';
import './sources';

export type At = { readonly state: 'asking' } | { readonly state: 'away' } | { readonly state: 'failed'; readonly why: string } | { readonly state: 'stranger'; readonly stranger: Stranger }
  | { readonly state: 'here'; readonly caller: Caller };

export interface Entrance {
  readonly at: At;
  readonly things: Arranged;
  /** Sources that have not answered yet, by their id. */
  readonly waiting: ReadonlySet<string>;
  /** At least one could not be asked. */
  readonly failed: boolean;
  readonly doc: GroupDoc | null;
  readonly people: GroupPeople | null;
  readonly road: readonly RoadStep[] | null;
  /** Everything again — quietly: what stands there stays until the new is here. */
  readonly again: () => void;
}

export function useEntrance(areaId: string): Entrance {
  const [round, setRound] = useState(0);
  const [at, setAt] = useState<At>({ state: 'asking' });
  const [lines, setLines] = useState<ReadonlyMap<string, readonly ThingLine[] | null>>(new Map());
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(new Set(thingSources().map((s) => s.id)));
  const [doc, setDoc] = useState<GroupDoc | null>(null);
  const [people, setPeople] = useState<GroupPeople | null>(null);
  const [road, setRoad] = useState<readonly RoadStep[] | null>(null);
  const [partFailed, setPartFailed] = useState(false);
  const shown = useRef('');
  const shownTo = useRef('');

  useEffect(() => {
    let alive = true;
    const stop = new AbortController();
    if (shown.current !== areaId) {
      shown.current = areaId;
      setAt({ state: 'asking' }); setLines(new Map()); setDoc(null); setPeople(null); setRoad(null);
      setWaiting(new Set(thingSources().map((s) => s.id)));
    }
    setPartFailed(false);
    /* Somebody else stands here now (another account signed in, a link instead of an account): nothing opened for the one before stays. */
    const standing = (who: string) => {
      if (shownTo.current === who) return;
      if (shownTo.current !== '') { setLines(new Map()); setDoc(null); setPeople(null); setRoad(null); setWaiting(new Set(thingSources().map((s) => s.id))); }
      shownTo.current = who;
    };
    const now = (work: () => void) => { if (alive) work(); };

    void (async () => {
      let caller: Caller;
      try {
        const found = await findCaller(areaId);
        if (!alive) return;
        standing(callerId(found));
        if (found.kind === 'stranger') { setAt({ state: 'stranger', stranger: found }); return; }
        caller = found;
      } catch (e) {
        /* What stands here already stays; only an empty page says that nothing can be asked. */
        now(() => setAt((was) => (was.state === 'here' ? was : e instanceof Unreachable ? { state: 'away' } : { state: 'failed', why: e instanceof Error ? e.message : '' })));
        now(() => setPartFailed(true));
        return;
      }
      setAt({ state: 'here', caller });

      void groupDocOf(caller).then(async (found) => {
        now(() => setDoc(found));
        const who = await peopleFor(caller, found, appLang());
        now(() => setPeople(who));
      }).catch(() => now(() => { setDoc((d) => d ?? { view: null, group: null }); setPeople((p) => p ?? { people: [], unnamed: 0, counts: [] }); setPartFailed(true); }));

      for (const source of thingSources()) {
        void linesOf(source, areaId, { signal: stop.signal, caller, whole: true }).then((found) => {
          now(() => {
            setLines((was) => new Map(was).set(source.id, found ?? was.get(source.id) ?? null));
            setWaiting((was) => { const next = new Set(was); next.delete(source.id); return next; });
          });
          if (source.id === 'meetings' && found !== null) {
            void loadRoad(caller, found, new Date(), (d) => fmtDate(d, { day: 'numeric', month: 'short' }))
              .then((steps) => now(() => setRoad(steps)), () => undefined);
          }
        });
      }
    })();
    return () => { alive = false; stop.abort(); };
  }, [areaId, round]);

  const things = useMemo(() => arrange([...lines.values()].flatMap((l) => l ?? [])), [lines]);
  const again = useCallback(() => setRound((n) => n + 1), []);
  return { at, things, waiting, failed: partFailed || [...lines.values()].some((l) => l === null), doc, people, road, again };
}
