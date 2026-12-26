/**
 * 2026-12-26 — DIE ANDEREN WELTEN AN DER WELTKARTE (documentation/COGITA-WORLDS.md, 4c): der Haken für die Karte, die Arbeit steht daneben.
 * <code>
 *   useBeside        (`useBeside.ts`) was die anderen über den Lernenden hier sagen
 *   useTowerPicture  die Karte zeigt den Stand der Türme: sein Bild wird erneuert (`pictureKeeper.ts`), einmal in Ruhe auch die Höhenkarte dieser
 *                    Welt, wenn niemand sie abgelegt hat — und ist es still, der ruhige Lauf über die Gruppe (`run.ts`)
 * </code>
 */

import { useEffect, useRef } from 'react';

import { ahead } from '../../core/ahead';
import type { Me } from '../../core/me';
import { baseWorldViewOf } from '../classes/subWorld';
import type { Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { readView, type ViewDoc } from '../views';
import { stampOf } from '../worldIndex';
import { MEASURE_SINCE_KEY, type ModelState, type ModelWorld } from '../worldmap/model';
import type { Island } from '../worldmap/regions/rgIsland';
import { placeKindsOf } from '../worldmap/wmInput';
import type { World } from '../worldmap/wmTypes';
import { besideOf } from './beside';
import { buildHeightMap } from './heightMap';
import { heightHere } from './near';
import { PictureKeeper } from './pictureKeeper';
import { hostRun, smallHeightMap, touchedMap } from './run';
import { useBeside } from './useBeside';

export interface TowerPictureIn {
  readonly lib: CogitaLibrary;
  readonly learner: Learner | null;
  readonly me: Me | null;
  readonly model: { readonly ready: boolean; readonly world: ModelWorld | null; readonly state: ModelState | null; readonly learnerValues: Readonly<Record<string, number>> };
  /** Die Karte zeigt nur einen Teil der Welt (eine Teilwelt, geladene Teile). */
  readonly part: boolean;
  /** Eine Stunde, ein fremder Blick, eine Karte zum Wählen: kein Bild. */
  readonly off: boolean;
  /** Was die Karte gezeichnet hat: ihre Insel ist auch die der Höhenkarte, und sie ist das Teure daran. */
  readonly drawn: { readonly view: Pick<ViewDoc, 'steps'>; readonly world: World; readonly island: Island } | null;
  /** Etwas liegt über der Karte (Arena, Geschichte, Labor …): dann läuft nichts in Ruhe. */
  readonly covered: boolean;
}

/** Zeigt dieser Widok dieselben Türme wie die Weltkarte der Baza (`heightMap.ts` baseWorldOf)? */
function isBaseMap(lib: CogitaLibrary, view: Pick<ViewDoc, 'steps'>): boolean {
  const id = baseWorldViewOf(lib);
  const base = id === null ? undefined : lib.docs('view').find((d) => d.id === id);
  return base !== undefined && JSON.stringify(placeKindsOf(readView(base.data))) === JSON.stringify(placeKindsOf(view));
}

export function useTowerPicture(i: TowerPictureIn): void {
  const { lib, learner, model } = i;
  /* Ein Platz und ein Besucher ohne Konto haben nur die Welten, die diese nennt — auch im Browser von jemandem mit Konto. */
  const me = learner?.holder.kind === 'role' ? i.me : null;
  useBeside(lib, i.off ? null : learner, me);
  /* 4a — a home and its addition as one have no picture, no height map and no quiet run: each of them has its own. */
  const off = i.off || lib.parts !== undefined;
  const beside = off ? null : besideOf(learner);
  const settled = (model.learnerValues[MEASURE_SINCE_KEY] ?? 0) > 0;
  const state = off || !model.ready || !settled || beside?.ready !== true ? null : model.state;
  const keeper = useRef<PictureKeeper | null>(null);
  useEffect(() => {
    if (state === null || learner === null || beside === null || model.world === null) return;
    keeper.current ??= new PictureKeeper();
    void keeper.current.look({ lib, learner, beside, world: model.world, state, part: i.part }).catch(() => undefined);
  }, [state, learner, beside, model.world, lib, i.part]);

  /* Die Höhenkarte dieser Welt: hat keine Schreibende sie abgelegt, rechnet sie dieses Gerät — nur für eine, die andere beim Namen kennen. */
  const s = lib.settings();
  const wanted = state !== null && !lib.store.partial && (s.handle !== undefined || (s.groups?.length ?? 0) > 0);
  const drawn = useRef<{ readonly of: TowerPictureIn['drawn']; readonly revision: number }>({ of: null, revision: -1 });
  drawn.current = { of: i.part || i.off ? null : i.drawn, revision: lib.revision };
  useEffect(() => {
    if (!wanted) return undefined;
    const at = stampOf(lib.store.all());
    const make = () => {
      const { of, revision } = drawn.current;
      return of !== null && revision === lib.revision && isBaseMap(lib, of.view) && [...of.world.places.keys()].some((id) => lib.isOwn(id)) ? buildHeightMap(lib, of.world, of.island) : smallHeightMap(lib);
    };
    return ahead([{ key: `height:${lib.libraryId}:${at.at}:${at.count}`, kind: 'work', when: 'idle', run: () => heightHere(lib, make) }]);
  }, [wanted, lib, lib.revision]);

  /* Der ruhige Lauf: nur mit Konto, solange diese Karte da ist und nichts über ihr liegt. */
  const calm = useRef(false);
  calm.current = !off && !i.covered;
  useEffect(() => { if (i.covered) touchedMap(); }, [i.covered]);
  useEffect(() => (off || me === null || learner === null ? undefined : hostRun({ lib, learner, me, calm: () => calm.current })), [off, me, learner, lib]);
}
