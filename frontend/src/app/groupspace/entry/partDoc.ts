/**
 * The sealed document of a protected part: opened and saved by whoever holds its key. In the person part it carries what the administrators
 * are writing, until they publish it; the service sees only that something is there.
 */

import { myEpochKeys } from '../../areas/area';
import { openSetupValue, sealSetupValue } from '../../communities/communityRoot';
import { fromBase64Url, toBase64Url } from '../../core/crypto';
import type { Ring } from '../../core/keys';
import { call } from '../../core/session';
import { isPartDoc, type Draft, type PartDoc } from './description';

const path = (areaId: string) => `/workspace/area/${encodeURIComponent(areaId)}/setup`;

export interface KeptPart { readonly doc: PartDoc | null; readonly version: number }

export async function loadPartDoc(ring: Ring, areaId: string): Promise<KeptPart> {
  const { setup } = await call<{ setup: { readonly epoch: number; readonly sealed: string; readonly version: number } | null }>(path(areaId));
  if (setup === null) return { doc: null, version: 0 };
  const key = (await myEpochKeys(ring, areaId)).get(setup.epoch);
  const value = key === undefined ? undefined : await openSetupValue(key, areaId, fromBase64Url(setup.sealed));
  return { doc: isPartDoc(value) ? value : null, version: setup.version };
}

/** `version`: the one that was read; if somebody else saved meanwhile, the service refuses and nothing is lost. */
export async function saveDraft(ring: Ring, areaId: string, groupId: string, draft: Draft, version: number): Promise<number> {
  const keys = await myEpochKeys(ring, areaId);
  const epoch = Math.max(...keys.keys());
  const doc: PartDoc = { kind: 'part', part: 'person', of: groupId, draft };
  const sealed = await sealSetupValue(keys.get(epoch)!, areaId, doc);
  const saved = await call<{ version: number }>(path(areaId), { method: 'POST', body: JSON.stringify({ epoch, sealed: toBase64Url(sealed), version, roleId: null }) });
  return saved.version;
}
