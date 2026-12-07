/**
 * 2026-12-07 (Eigentümer: „manchmal liegt die Karte über der Sitzung, manchmal die Sitzung über der Karte, auf der die Schüler selbst
 * erkunden sollen") — EINE BÜHNE FÜR DEN SCHÜLER: was über der ganzen Seite liegen will (eine laufende Sitzung der Klasse
 * `ClassSessions.tsx`, die geführte Stunde `follow/FollowScreen.tsx`), meldet sich hier mit dem Zeitpunkt, an dem die Lehrerin es
 * zuletzt gezeigt hat. Oben liegt immer nur EINES: das jüngste. Die anderen warten als kleiner Hinweis, bis man sie nach vorn holt
 * (`bump`: jetzt) oder das oberste endet.
 */

import { useEffect, useSyncExternalStore } from 'react';

const claims = new Map<string, number>();
const listeners = new Set<() => void>();
let version = 0;
const changed = (): void => { version += 1; for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Welche Meldung oben liegt (die jüngste; gleich alt: nach der Kennung, damit jedes Gerät gleich entscheidet). */
export function topOf(all: ReadonlyMap<string, number>): string | null {
  let best: string | null = null;
  let bestAt = -Infinity;
  for (const [id, at] of all) if (at > bestAt || (at === bestAt && best !== null && id > best)) { best = id; bestAt = at; }
  return best;
}

/** Will `id` gerade über der Seite liegen (`wants`), seit `at` — liegt es oben? Ohne Wunsch: nie oben. */
export function useStage(id: string, wants: boolean, at: number): boolean {
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (!wants) return undefined;
    claims.set(id, at);
    changed();
    return () => { claims.delete(id); changed(); };
  }, [id, wants, at]);
  if (!wants) return false;
  /* Vor dem ersten Eintrag (gleich nach dem Rendern) gilt der Wunsch schon, sonst blitzte das Untere einen Augenblick auf. */
  const all = claims.has(id) ? claims : new Map([...claims, [id, at]]);
  return topOf(all) === id;
}
