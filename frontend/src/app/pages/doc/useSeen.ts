/** 2026-12-29 — the live parts of a document, each asked once (`docLive.ts`), arriving one by one. */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useMe, useWho } from '../../core/me';
import type { DraftPart } from '../page';
import { usePerson } from '../pagePerson';
import { forgetSeen, isLive, seen, type Reader, type Seen } from './docLive';

export type SeenMap = ReadonlyMap<string, Seen>;

/** Who reads: the account (once its keys are there) and the seat chosen at the top of the page. */
export function useReader(): Reader {
  const me = useMe(useWho());
  const person = usePerson()?.chosen;
  const seat = person?.kind === 'seat' ? person.seat.token : undefined;
  const ring = me?.ring ?? null;
  return useMemo(() => ({ ring, ...(seat === undefined ? {} : { seat }) }), [ring, seat]);
}

/** A part without an entry is still being asked. */
export function useSeen(parts: readonly DraftPart[], reader: Reader): { readonly map: SeenMap; readonly again: () => void } {
  const [map, setMap] = useState<SeenMap>(new Map());
  const [round, setRound] = useState(0);
  const live = parts.filter((p) => isLive(p.kind));
  const key = JSON.stringify(live.map((p) => [p.id, p.kind, p.moduleId, p.config]));

  useEffect(() => {
    let alive = true;
    const ids = new Set(live.map((p) => p.id));
    setMap((had) => ([...had.keys()].every((id) => ids.has(id)) ? had : new Map([...had].filter(([id]) => ids.has(id)))));
    for (const part of live) {
      void seen({ kind: part.kind, config: part.config, moduleId: part.moduleId ?? part.id }, reader)
        ?.then((answer) => { if (alive) setMap((had) => (had.get(part.id) === answer ? had : new Map(had).set(part.id, answer))); });
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the live parts as text
  }, [key, reader, round]);

  const again = useCallback(() => { forgetSeen(); setRound((n) => n + 1); }, []);
  return { map, again };
}
