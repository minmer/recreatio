/**
 * ORBIS — THE ARENA'S PICTURE AS DATA (no React, no three): how a round stands (`Run.standing`) as the guardians of the app's
 * arena (`cogita/worldmap/play/arena`), and what one answer did to them.
 */

import type { ArenaBefore, ArenaGuardian, ArenaMoment } from '../../../cogita/worldmap/play/arena/arenaModel';
import type { TowerId } from '../../core/types';
import type { Run } from '../../run/session';

export type Standing = ReturnType<Run['standing']>;

/** A stable small difference of colour per tower, 0 to 1. */
const hueOf = (id: string): number => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 997;

export function guardiansOf(standing: Standing, name: (id: TowerId) => string): ArenaGuardian[] {
  return standing.map((s) => ({
    id: s.tower, name: name(s.tower), hue: hueOf(s.tower), shape: { sides: 0, star: false },
    lights: Math.max(0, s.of - s.right), taken: s.right, warm: 0, grown: 0, gaveWay: s.level >= 1,
    tone: s.level >= 1 ? 1 - (s.level - 1) * 0.1 : null
  }));
}

/** What the answer to a question of `asker` changed; `null` when the arena has nothing to show. */
export function momentOf(before: readonly ArenaGuardian[], after: readonly ArenaGuardian[], asker: TowerId, right: boolean, since: number): ArenaMoment | null {
  const had = new Map(before.map((g) => [g.id, g]));
  const putOut: string[] = [];
  const gaveWay: string[] = [];
  const was: Record<string, ArenaBefore> = {};
  for (const g of after) {
    const old = had.get(g.id);
    if (old === undefined) continue;
    was[g.id] = { lights: old.lights, taken: old.taken ?? 0, grown: old.grown, gaveWay: old.gaveWay, tone: old.tone ?? null };
    for (let i = old.lights; i > g.lights; i -= 1) putOut.push(g.id);
    if (g.gaveWay && !old.gaveWay) gaveWay.push(g.id);
  }
  if (right && putOut.length === 0 && gaveWay.length === 0) return null;
  return { kind: right ? 'right' : 'wrong', since, tower: asker, before: was, ...(right ? { putOut } : {}), ...(gaveWay.length > 0 ? { gaveWay } : {}) };
}

/** "This answer strengthens 12 groups in 5 towers". */
export function reachOf(groups: readonly { readonly tower: TowerId }[]): { readonly groups: number; readonly towers: number } {
  return { groups: groups.length, towers: new Set(groups.map((g) => g.tower)).size };
}
