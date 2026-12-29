/** ORBIS — the arena of the app over an Orbis round: 3D where the device can, else its flat picture; it is loaded only here. */

import { lazy, Suspense, useState } from 'react';

import { useMotion } from '../../../ui/motion';
import type { ArenaGuardian, ArenaMoment } from '../../../cogita/worldmap/play/arena/arenaModel';
import type { TowerId } from '../../core/types';

const Arena = lazy(() => import('../../../cogita/worldmap/play/arena/Arena').then((m) => ({ default: m.Arena })));

const isDark = () => typeof document !== 'undefined' && document.documentElement.dataset.mode === 'dark';

export function ArenaPicture({ guardians, asking, moment }: { readonly guardians: readonly ArenaGuardian[]; readonly asking: TowerId | null; readonly moment: ArenaMoment | null }) {
  const motion = useMotion();
  const [dark] = useState(isDark);
  const won = guardians.length === 0 ? 0 : guardians.filter((g) => g.gaveWay).length / guardians.length;
  return (
    <div className="orl-arena" data-orl-arena={guardians.length}>
      {guardians.length > 0 && (
        <Suspense fallback={null}>
          <Arena className="mo-fade" scope={guardians.length === 1 ? 'tower' : { sides: 6, star: false }} guardians={guardians} asking={asking}
            moment={moment} won={won} dark={dark} motion={motion} />
        </Suspense>
      )}
    </div>
  );
}
