/**
 * 2026-12-26 — WAS DIE SEITE EINER GRUPPE UND IHR FELD IN DEN USTAWIENIA WISSEN MÜSSEN (documentation/COGITA-WORLDS.md, 4b).
 * <code>
 *   useNears      die lesbaren Welten, wie sie sich selbst beschreiben: zuerst, was der Tab und das Gerät schon wissen, dann der Dienst — der
 *                 wird jedes Mal neu gefragt: sonst fehlte eine Welt, die in diesem Tab erst entstand oder in die Gruppe kam. Diese
 *                 Welt immer, wie sie jetzt ist. Ohne Konto: nur die Welten, die diese nennt. Eine nicht lesbare gibt es hier nicht
 *   usePictures   welche Türme der Lernende in jeder davon hat (`beside.ts`); für die offene Welt ohne Bild gerechnet, ohne die Karte
 * </code>
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { ahead } from '../../core/ahead';
import type { Me } from '../../core/me';
import type { Holder, Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { isPublicBase } from '../visibility';
import { stampOf } from '../worldIndex';
import { shortId } from './heightRead';
import { basesOf, heightHere, nearKept, nearNow, nearOf, onNear, readNear, type Near } from './near';
import type { TowerPicture } from './types';

export interface NearsNow {
  readonly nears: readonly Near[];
  /** Der Dienst hat für alle geantwortet (sonst steht da, was dieses Gerät weiss). */
  readonly looked: boolean;
}

export function useNears(lib: CogitaLibrary, name: string, me: Pick<Me, 'ring'> | null): NearsNow {
  const [found, setFound] = useState<{ readonly nears: readonly Near[]; readonly open: boolean; readonly looked: boolean }>({ nears: [], open: me === null, looked: false });
  const here = lib.libraryId;
  const worlds = JSON.stringify(lib.settings().worlds);
  useEffect(() => {
    let alive = true, open = me === null, looked = false, timer = 0;
    const got = new Map<string, Near>();
    const say = (): void => { if (alive) setFound({ nears: [...got.values()], open, looked }); };
    /* Viele Antworten kurz nacheinander: einmal gezeichnet. */
    const soon = (): void => { if (timer === 0) timer = window.setTimeout(() => { timer = 0; say(); }, 60); };
    const put = (n: Near | null | undefined): void => { if (n != null) got.set(n.libraryId, n); };
    const off = onNear(() => { for (const id of got.keys()) put(nearNow(id)); soon(); });
    void (async () => {
      if (me === null) {
        const named = lib.settings().worlds;
        await Promise.all(named.map((w) => nearOf({ me: null, worlds: named }, w.id).then((n) => { put(n); soon(); }, () => undefined)));
      } else {
        const rows = await basesOf(me);
        open = isPublicBase(rows.find((r) => r.libraryId === here));
        await Promise.all(rows.map(async (r) => put(nearNow(r.libraryId) ?? await nearKept(me, r.libraryId).catch(() => null))));
        say();
        const list = await basesOf(me, true), all = new Array<Near | null>(list.length).fill(null);
        let next = 0;
        await Promise.all([0, 1, 2, 3].map(async () => { while (next < list.length) { const i = next++; all[i] = await nearOf({ me }, list[i]!.libraryId, true).catch(() => null); } }));
        got.clear();
        all.forEach(put);
      }
      looked = true;
      say();
    })().catch(() => { looked = true; say(); });
    return () => { alive = false; off(); window.clearTimeout(timer); };
  }, [here, me, worlds]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Diese Welt, wie sie jetzt ist: was man eben änderte, gilt sofort. */
  const nears = useMemo(() => {
    const own = readNear({ libraryId: here, areaId: lib.areaId, name, open: found.open }, lib.store.all(), nearNow(here)?.map ?? null);
    return [own, ...found.nears.filter((n) => n.libraryId !== here)];
  }, [found, here, name, lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Hat noch niemand die Höhenkarte dieser Welt gemacht, rechnet sie dieses Gerät, wenn niemand wartet (wie die Karte selbst, `useWorlds.ts`). */
  const wanted = found.looked && !lib.store.partial && nears[0]!.map === null && nears[0]!.groups.length > 0;
  useEffect(() => {
    if (!wanted) return undefined;
    const at = stampOf(lib.store.all());
    return ahead([{ key: `height:${here}:${at.at}:${at.count}`, kind: 'work', when: 'idle', run: () => import('./run').then((m) => heightHere(lib, () => m.smallHeightMap(lib))) }]);
  }, [wanted, lib, here]);
  return { nears, looked: found.looked };
}

/** Der Stand der Türme der offenen Welt, ohne Karte und ohne Bild: gerechnet wie „Ucz się" es tut. */
async function ownTowers(lib: CogitaLibrary, learner: Learner): Promise<TowerPicture | null> {
  const [{ towerStatesOf }, { NOTHING_THERE }, { cards }] = await Promise.all([import('../learnHere/towerStates'), import('./picture'), lib.cards('learn')]);
  const now = Date.now();
  const at = towerStatesOf(lib, cards, learner, now);
  if (at === null) return null;
  return { ...NOTHING_THERE, at: now, has: [...at.world.places.keys()].filter((id) => at.state(id)?.conquered === true).map((id) => [shortId(id), 0] as const) };
}

/** Das Bild je Welt — `undefined`: noch nicht gefragt (oder hier lernt niemand); `null`: er lernte dort, aber es ist noch nichts gerechnet. */
export function usePictures(lib: CogitaLibrary, learner: Learner | null, me: Pick<Me, 'ring'> | null, ids: readonly string[]): (libraryId: string) => TowerPicture | null | undefined {
  const holder: Holder | null = learner?.holder ?? null;
  const key = [...ids].sort().join(' ');
  const [now, setNow] = useState<ReadonlyMap<string, TowerPicture | null>>(new Map());
  useEffect(() => {
    if (holder === null || learner === null || key === '') { setNow(new Map()); return undefined; }
    let alive = true;
    const off: (() => void)[] = [];
    void import('./beside').then((b) => {
      if (!alive) return;
      const all = key.split(' ');
      let own: TowerPicture | null = null;
      const say = (): void => {
        if (!alive) return;
        const next = new Map<string, TowerPicture | null>();
        for (const id of all) { const p = b.pictureNow(holder, id); if (p !== undefined) next.set(id, p ?? (id === lib.libraryId ? own : null)); }
        setNow(next);
      };
      off.push(b.onPicture(say));
      say();
      for (const id of all) {
        void b.pictureThere(holder, id).then(async (p) => {
          if (p === null && id === lib.libraryId && alive) own = await ownTowers(lib, learner);
          say();
        }, say);
      }
    });
    return () => { alive = false; for (const f of off) f(); };
  }, [holder, learner, key, lib]);

  /* Der ruhige Lauf über die Gruppe (`run.ts`): wer ihre Karte ansieht, bekommt die Bilder der anderen Welten, wenn es still ist. */
  useEffect(() => {
    if (learner === null || me === null || learner.holder.kind !== 'role') return undefined;
    let stop: (() => void) | null = null, gone = false;
    void import('./run').then((r) => { if (!gone) stop = r.hostRun({ lib, learner, me: me as Me, calm: () => true }); }).catch(() => undefined);
    return () => { gone = true; stop?.(); };
  }, [lib, learner, me]);
  return useCallback((id: string) => now.get(id), [now]);
}
