/**
 * ORBIS STORE — THE INDEX ENTRIES ON THIS DEVICE: the sealed rows as the service sent them, sealed once more like every copy
 * (`core/copies.ts`). With them a layer opens by asking only for what changed since, and without a network at all. Only with an account.
 */

import { dropText, keepText, keptText } from '../../core/copies';
import type { SealedEntry } from '../../library/library';
import type { Door } from './access';

export interface LayerCopy {
  readonly v: 1;
  readonly door: Door;
  readonly areaId: string;
  readonly nameSealed: string;
  readonly nameEpoch: number;
  /** The time of the service up to which `rows` is complete. */
  readonly since: string;
  readonly rows: readonly SealedEntry[];
}

const nameOf = (library: string): string => `orbis-layer:${library.toLowerCase()}`;

export async function keptLayer(library: string): Promise<LayerCopy | null> {
  const text = await keptText(nameOf(library)).catch(() => null);
  if (text === null) return null;
  try {
    const raw = JSON.parse(text) as Partial<LayerCopy>;
    return raw.v === 1 && typeof raw.since === 'string' && typeof raw.areaId === 'string' && Array.isArray(raw.rows) ? raw as LayerCopy : null;
  } catch {
    return null;
  }
}
export const keepLayer = (library: string, copy: LayerCopy): Promise<void> => keepText(nameOf(library), JSON.stringify(copy));
export const dropLayer = (library: string): Promise<void> => dropText(nameOf(library));
