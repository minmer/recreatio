/**
 * ORBIS STORE — THE INDEX ENTRIES ON THIS DEVICE: the sealed rows as the service sent them, sealed once more like every copy
 * (`core/copies.ts`). With them a layer opens by asking only for what changed since, and without a network at all. Only with an account.
 */

import { areaKeys } from '../../chat/chat';
import { copiesOf, dropText, keepText, keptText } from '../../core/copies';
import { idbKeys } from '../../core/idb';
import type { Ring } from '../../core/keys';
import type { SealedEntry } from '../../library/library';
import type { Door } from './access';
import { isNo } from './faults';
import type { Floor } from './older';

export interface LayerCopy {
  readonly v: 1;
  readonly door: Door;
  readonly areaId: string;
  readonly nameSealed: string;
  readonly nameEpoch: number;
  /** The time of the service up to which `rows` is complete. */
  readonly since: string;
  readonly rows: readonly SealedEntry[];
  /** After a restored backup, until the next save (`older.ts`): numbers that were given out in a state the service does not have any more. */
  readonly floor?: Floor;
  /** Nobody has decided yet: this copy is newer than what the service has. */
  readonly newer?: true;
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

/** The layers of which something lies here. */
export async function keptLayers(): Promise<string[]> {
  const who = copiesOf();
  const start = `${who?.accountId}:~${nameOf('')}`;
  return who === null ? [] : (await idbKeys('copyIndex', start)).map((key) => key.slice(start.length));
}

/**
 * THE SERVICE SAYS NO: may the copy go? Not one that knows of a state the service has lost. And not where the area is still open to this
 * account: then only the world is missing, deleted or made after the backup the service was restored from, and this may be the last copy.
 */
export async function letGo(ring: Ring | null, library: string, copy: LayerCopy | null): Promise<void> {
  if (copy === null || copy.floor !== undefined || copy.newer === true) return;
  if (ring !== null && copy.door === 'member' && await stillMine(ring, copy.areaId)) return;
  await dropLayer(library).catch(() => undefined);
}
/** Asked from the service. When it cannot say, nothing goes. */
export const stillMine = (ring: Ring, areaId: string): Promise<boolean> => areaKeys(ring, areaId, true).then((keys) => keys.size > 0, (e: unknown) => !isNo(e));
