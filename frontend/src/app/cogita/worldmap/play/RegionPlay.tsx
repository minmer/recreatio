/**
 * 2026-12-18 — ONE REGION, PLAYED: the panel (Trenuj / Atakuj) → on the first Atakuj the self-rating → the attack → the result and
 * its next step (training, or a battle). The host mounts this per focused region and gives the model (`useWorldModel`) and the
 * callbacks that need the host: `onTrain(towerIds)` opens the first tower's explanation path.
 */

import { useState } from 'react';

import type { Lang } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import type { CogitaLibrary } from '../../store';
import { selfRatingWrite, type AttackClock, type AttackResult, type SelfRating as Rating } from '../model';
import { AttackRun, type RunLearner } from './AttackRun';
import { RegionPanel } from './RegionPanel';
import { SelfRating } from './SelfRating';
import type { WorldModel } from './useWorldModel';

export interface RegionPlayProps {
  readonly model: WorldModel;
  readonly region: string;
  readonly nameOf: (id: string) => string;
  readonly learner: RunLearner;
  readonly cardsByGroup: ReadonlyMap<string, readonly Card[]>;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  readonly clock?: AttackClock;
  /** Open the explanation paths of these towers (the first one, in the order given: foundation first). */
  readonly onTrain: (towers: readonly string[]) => void;
  /** Start straight in the attack (a situation "gotowe do ataku"). */
  readonly start?: 'attack';
  /** The host's panel already has the region's name as its heading. */
  readonly hideName?: boolean;
  readonly onClose?: (result: AttackResult | null) => void;
}

type View = { readonly kind: 'panel' } | { readonly kind: 'self' } | { readonly kind: 'attack'; readonly self: Rating | null } | { readonly kind: 'battle'; readonly tower: string };

export function RegionPlay({ model, region, nameOf, learner, cardsByGroup, lib, lang, clock, onTrain, start, hideName, onClose }: RegionPlayProps) {
  const reading = model.reading(region);
  const [view, setView] = useState<View>(() => (start === 'attack' && reading !== null ? (reading.asksSelf ? { kind: 'self' } : { kind: 'attack', self: reading.self }) : { kind: 'panel' }));
  if (reading === null || model.world === null || model.state === null) return null;
  const run = { world: model.world, state: model.state, keep: model.keep };
  const attack = () => setView(reading.asksSelf ? { kind: 'self' } : { kind: 'attack', self: reading.self });
  if (view.kind === 'self') {
    return <SelfRating name={nameOf(region)} onBack={() => setView({ kind: 'panel' })} onPick={(r) => { void model.keep(selfRatingWrite(region, r)); setView({ kind: 'attack', self: r }); }} />;
  }
  if (view.kind === 'attack' || view.kind === 'battle') {
    const target = view.kind === 'attack' ? { kind: 'attack' as const, region, rank: reading.rank, self: view.self } : { kind: 'battle' as const, tower: view.tower };
    return (
      <AttackRun key={view.kind === 'attack' ? `a:${region}` : `b:${view.tower}`} target={target} model={run} learner={learner} cardsByGroup={cardsByGroup} nameOf={nameOf}
        {...(lib === undefined ? {} : { lib })} {...(lang === undefined ? {} : { lang })} {...(clock === undefined ? {} : { clock })}
        onTrain={onTrain} onBattle={(tower) => setView({ kind: 'battle', tower })}
        onClose={(res) => { setView({ kind: 'panel' }); onClose?.(res); }} />
    );
  }
  const training = model.training(region);
  return (
    <RegionPanel reading={reading} {...(hideName === true ? { hideName: true } : {})} name={nameOf(region)} canTrain={training !== null && training.towers.length > 0} canAttack={reading.conqueredTowers < reading.towers}
      onTrain={() => { if (training !== null && training.towers.length > 0) onTrain(training.towers); }} onAttack={attack} />
  );
}
