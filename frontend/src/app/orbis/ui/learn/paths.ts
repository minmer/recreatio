/** ORBIS — the addresses below a world that the learning screens open. */

import type { RegionId, TowerId } from '../../core/types';

export const MAP = '';
export const TREE = 'tree';
export const towerPath = (id: TowerId): string => `tower/${id}`;
export const askPath = (id: TowerId): string => `tower/${id}/ask`;
/** Region and tower ids look alike (`<layer>:<n>`), so the address says which one it means. */
export const repeatPath = (of?: 'tower' | 'region', at?: TowerId | RegionId): string => (at === undefined ? 'repeat' : `repeat/${of}/${at}`);
export const CHOICE = 'choice';
