/** ORBIS — lasting ids (the shapes: `types.ts`). The only place that builds or reads them. */

import type { GroupId, LayerId, QuestionId, TowerId } from './types';

const TOWER = /^([^:#?]+):(\d+)$/;
const INNER = /^([^:#?]+:\d+)([#?])(?:([^:#?]+):)?(\d+)$/;

export const towerId = (layer: LayerId, n: number): TowerId => `${layer}:${n}`;

const inner = (tower: TowerId, sign: '#' | '?', n: number, layer?: LayerId): string =>
  layer === undefined || layer === layerOf(tower) ? `${tower}${sign}${n}` : `${tower}${sign}${layer}:${n}`;

/** `layer`: the layer the group comes from; left out it is the tower's own. */
export const groupId = (tower: TowerId, n: number, layer?: LayerId): GroupId => inner(tower, '#', n, layer);
export const questionId = (tower: TowerId, n: number, layer?: LayerId): QuestionId => inner(tower, '?', n, layer);

export interface TowerParts { readonly layer: LayerId; readonly n: number }
export interface InnerParts { readonly tower: TowerId; readonly kind: 'group' | 'question'; readonly layer: LayerId; readonly n: number }

export function readTowerId(id: string): TowerParts | null {
  const m = TOWER.exec(id);
  return m === null ? null : { layer: m[1], n: Number(m[2]) };
}

export function readInnerId(id: string): InnerParts | null {
  const m = INNER.exec(id);
  if (m === null) return null;
  const tower = m[1];
  return { tower, kind: m[2] === '#' ? 'group' : 'question', layer: m[3] ?? tower.slice(0, tower.lastIndexOf(':')), n: Number(m[4]) };
}

export const layerOf = (tower: TowerId): LayerId => tower.slice(0, tower.lastIndexOf(':'));

/** The tower a group or a question stands in — also of the long form. */
export function towerOf(id: GroupId | QuestionId): TowerId {
  const at = id.search(/[#?]/);
  return at < 0 ? id : id.slice(0, at);
}
