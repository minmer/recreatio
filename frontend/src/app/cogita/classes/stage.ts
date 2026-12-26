/**
 * 2026-12-07 (Eigentümer: „manchmal liegt die Karte über der Sitzung, manchmal die Sitzung über der Karte, auf der die Schüler selbst
 * erkunden sollen") — EINE BÜHNE FÜR DEN SCHÜLER: was über der ganzen Seite liegen will (eine laufende Sitzung der Klasse
 * `ClassSessions.tsx`, die geführte Stunde `follow/FollowScreen.tsx`), meldet sich hier mit dem Zeitpunkt, an dem die Lehrerin es
 * zuletzt gezeigt hat. Oben liegt immer nur EINES: das jüngste. Die anderen warten als kleiner Hinweis, bis man sie nach vorn holt
 * (`bump`: jetzt) oder das oberste endet.
 */

import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';

import { liftApp } from '../../ui/fullPage';
import { stageEntries, subscribeStage } from '../../ui/stage/stageStore';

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

/**
 * 2026-12-26 — OVER A WHOLE PAGE TOO: a pupil's map fills the screen as a place of the stage, and what the class is shown is drawn in the
 * page behind it. `over`: it lies on top, the places of the page under it; a place opened from inside it (`InClassOver`) over it again.
 * `call`: only its line at the foot is seen over the map. `null`: nothing. Esc in it never closes the map under it: the stage looks a
 * moment later whether someone used the key (`stageStore.ts` listen).
 */
export function useOverPage(how: 'over' | 'call' | null): void {
  useLayoutEffect(() => (how === null ? undefined : liftApp(how)), [how]);
  useLayoutEffect(() => {
    if (how !== 'over') return undefined;
    const cls = document.documentElement.classList;
    /* The stage under it is out of reach for the keyboard too. */
    const reach = (on: boolean) => document.querySelector('.wk-stage-host')?.toggleAttribute('inert', !on);
    const say = () => { const l = stageEntries(), inner = l[l.length - 1]?.spec.inLesson === true; cls.toggle('wk-app-inner', inner); reach(inner); };
    say();
    const off = subscribeStage(say);
    /* Whoever hears the key last marks it as used: the lesson's own listeners have had it by then. */
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cls.contains('wk-app-inner')) window.addEventListener('keydown', (x) => { if (x === e) x.preventDefault(); }, { once: true });
    };
    window.addEventListener('keydown', esc, true);
    return () => { off(); window.removeEventListener('keydown', esc, true); cls.remove('wk-app-inner'); reach(true); };
  }, [how]);
}
