/** ORBIS — A PICTURE OF A SLIDE: a sealed file of the layer whose slide names it, opened for this tab. */

import { openFileBytes } from '../../cogita/files';
import { keepFile, keptFile } from '../../core/keptFiles';
import { Unreachable } from '../../core/session';
import type { Access } from '../store/access';
import type { Fault } from '../store/faults';
import { troubleOf } from './desk';

async function bytesOf(access: Access, file: string): Promise<Uint8Array | Fault> {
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

const SAFE = /^image\/(png|jpeg|webp|gif|avif|bmp)$/;

export class Pictures {
  private readonly urls = new Map<string, Promise<string>>();
  constructor(private readonly layers: readonly { readonly access: Access }[]) {}

  /** The opened layer first: its author sees what was added last. */
  url(file: string, mime: string): Promise<string> {
    let url = this.urls.get(file);
    if (url === undefined) {
      this.urls.set(file, url = this.load(file, mime));
      url.catch(() => { this.urls.delete(file); });
    }
    return url;
  }
  private async load(file: string, mime: string): Promise<string> {
    const faults: Fault[] = [];
    for (const { access } of [...this.layers].reverse()) {
      const got = await bytesOf(access, file);
      if (got instanceof Uint8Array) return URL.createObjectURL(new Blob([got as BlobPart], { type: SAFE.test(mime) ? mime : 'application/octet-stream' }));
      faults.push(got);
    }
    throw troubleOf(faults)!;
  }
  close(): void { for (const url of this.urls.values()) void url.then((u) => { URL.revokeObjectURL(u); }, () => undefined); this.urls.clear(); }
}
