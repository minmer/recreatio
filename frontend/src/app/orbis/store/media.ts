/** ORBIS STORE — A SOUND, A FILM OR A PICTURE: stored as it is, sealed like every file, opened from this device's copy or from the service. */

import { openFileBytes } from '../../cogita/files';
import { keepFile, keptFile } from '../../core/keptFiles';
import { Unreachable } from '../../core/session';
import type { Access } from './access';
import type { Fault } from './faults';

export async function bytesOf(access: Access, file: string): Promise<Uint8Array | Fault> {
  const about = { library: access.library, file };
  const open = async (sealed: { readonly bytes: Uint8Array; readonly epoch: number | null }): Promise<Uint8Array | null> => {
    const key = await access.key(sealed.epoch ?? access.nameEpoch);
    return key === undefined ? null : openFileBytes(key, file, sealed.bytes);
  };
  const kept = await keptFile(file).catch(() => null);
  const here = kept === null ? null : await open(kept);
  if (here !== null) return here;
  try {
    const came = await access.file(file);
    if (typeof came === 'number') return { code: came === 404 || came === 410 ? 'fileMissing' : came >= 500 ? 'offline' : came === 401 ? 'signedOut' : 'noAccess', ...about };
    const plain = await open(came);
    if (plain === null) return { code: 'fileLocked', ...about };
    void keepFile(file, came.bytes, came.epoch).catch(() => undefined);
    return plain;
  } catch (e) {
    return { code: e instanceof Unreachable ? 'offline' : 'refused', ...about, detail: e instanceof Error ? e.message : '' };
  }
}
