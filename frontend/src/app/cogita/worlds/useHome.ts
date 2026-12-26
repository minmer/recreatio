/**
 * 2026-12-26 — THE HOME AND THE ADDITIONS OF A BASE FOR ITS PAGES (`home.ts`; documentation/COGITA-WORLDS.md, 4a):
 * <code>
 *   useAdditions(lib, me)    the additions to this base this account reads: at once what the tab and the device know, the rest when nobody waits
 *   useHome(lib, me)         this base's own home and what is known of it
 * </code>
 */

import { useEffect, useState } from 'react';

import { ahead } from '../../core/ahead';
import type { Me } from '../../core/me';
import type { CogitaLibrary } from '../store';
import { additionsOf, homeIdOf, noteAdditions } from './home';
import { basesOf, nearKept, nearNow, nearOf, onNear, type Near } from './near';

const same = (a: readonly Near[], b: readonly Near[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** The additions to this base that this account reads, by name. Without an account: none (nothing here would name them). */
export function useAdditions(lib: Pick<CogitaLibrary, 'libraryId'>, me: Pick<Me, 'ring'> | null): readonly Near[] {
  const [found, setFound] = useState<readonly Near[]>([]);
  const here = lib.libraryId;
  useEffect(() => {
    if (me === null) { setFound([]); return undefined; }
    let alive = true;
    const kept = new Map<string, Near>();
    const say = (): void => {
      if (!alive) return;
      const next = additionsOf(here, [...kept.keys()].map((id) => nearNow(id) ?? kept.get(id)!)).sort((a, b) => a.name.localeCompare(b.name));
      noteAdditions(here, next);
      setFound((was) => (same(was, next) ? was : next));
    };
    const off = onNear(say);
    void basesOf(me).then(async (rows) => {
      const others = rows.filter((r) => r.libraryId !== here);
      const unknown: string[] = [];
      await Promise.all(others.map(async (r) => {
        const near = nearNow(r.libraryId) ?? await nearKept(me, r.libraryId).catch(() => null);
        if (near === null) unknown.push(r.libraryId); else kept.set(r.libraryId, near);
      }));
      say();
      const ask = async (id: string): Promise<void> => { const n = await nearOf({ me }, id).catch(() => null); if (n === null) kept.delete(id); else kept.set(id, n); say(); };
      /* What was an addition when this device last looked is asked at once; what it never saw, when nobody waits. */
      for (const n of additionsOf(here, kept.values())) void ask(n.libraryId);
      if (alive && unknown.length > 0) ahead(unknown.map((id) => ({ key: `home:${here}:${id}`, kind: 'data' as const, when: 'soon' as const, run: () => ask(id) })));
    }).catch(() => undefined);
    return () => { alive = false; off(); };
  }, [here, me]);
  return found;
}

/** This base's home: its id, and what is known of it — `null`: this reader cannot open it (`undefined`: being asked). */
export function useHome(lib: CogitaLibrary, me: Pick<Me, 'ring'> | null): { readonly id: string; readonly near: Near | null | undefined } | null {
  const id = homeIdOf(lib.store);
  const [near, setNear] = useState<{ readonly id: string; readonly near: Near | null } | null>(null);
  useEffect(() => {
    if (id === null) { setNear(null); return undefined; }
    let alive = true;
    void nearOf({ me, worlds: lib.settings().worlds }, id).catch(() => null).then((n) => { if (alive) setNear({ id, near: n }); });
    return () => { alive = false; };
  }, [id, me, lib]);
  return id === null ? null : { id, near: near?.id === id ? near.near : nearNow(id) };
}
