/** ORBIS — A PICTURE OF A SLIDE: a sealed file of the layer whose slide names it, opened for this tab. */

import { cleanSvgFile } from '../../cogita/media/svgClean';
import type { Access } from '../store/access';
import type { Fault } from '../store/faults';
import { bytesOf } from '../store/media';
import { troubleOf } from './desk';

/** What a tab shows or plays; everything else is only bytes. A drawing (SVG) is cleaned once more: whoever opens it by itself opens it as a page. */
const SAFE = /^(image\/(png|jpeg|webp|gif|avif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+)$/;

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
      if (got instanceof Uint8Array) {
        const svg = mime !== 'image/svg+xml' ? null : await cleanSvgFile(new File([got as BlobPart], 'picture.svg', { type: mime }));
        return URL.createObjectURL(svg?.file ?? new Blob([got as BlobPart], { type: SAFE.test(mime) ? mime : 'application/octet-stream' }));
      }
      faults.push(got);
    }
    throw troubleOf(faults)!;
  }
  close(): void { for (const url of this.urls.values()) void url.then((u) => { URL.revokeObjectURL(u); }, () => undefined); this.urls.clear(); }
}
