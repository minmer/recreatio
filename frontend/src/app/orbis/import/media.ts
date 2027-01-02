/**
 * ORBIS IMPORT — SOUNDS, FILMS AND PICTURES THAT CAME IN A ZIP beside the documents, by their path in it. A file that is stored already is named
 * again instead of sent: so the same ZIP a second time changes nothing.
 */

import { mediaTypeOf, mimeOf } from '../../cogita/media/mime';
import { WHOLE_MAX } from '../../cogita/media/fileLimit';
import { sha256Bytes } from '../../core/crypto';
import { newId } from '../../core/ids';
import type { FileRef } from '../content/content';

/** `./media\voice.mp3` and `media/voice.mp3` are the same place. */
export const pathOf = (said: string): string => said.trim().replace(/\\/g, '/').replace(/^(?:\.?\/)+/, '');
/** A path, and not the name of a medium. */
export const isPath = (said: string): boolean => /[./\\]/.test(said);
export const mimeAt = (path: string): string => { const mime = mimeOf(path, ''); return mime === 'application/octet-stream' ? '' : mime; };
export const kindAt = (mime: string): 'audio' | 'video' | 'image' | 'document' => mediaTypeOf(mime) as 'audio' | 'video' | 'image' | 'document';
/** One sealed envelope holds so much. */
export const MEDIUM_MAX = WHOLE_MAX - 64;

export class MediaIn {
  /** What has to be stored, by the id it gets. */
  readonly sent = new Map<string, Blob>();
  readonly used = new Set<string>();
  private readonly files: ReadonlyMap<string, Blob>;
  private readonly taken: FileRef[] = [];

  /** `known`: files of this layer, so that the same bytes are not stored twice. `onlyNames`: a check that knows the paths and has no bytes. */
  constructor(files: ReadonlyMap<string, Blob> | undefined, private readonly known: Iterable<FileRef>, private readonly onlyNames = false) { this.files = new Map([...files ?? []].map(([path, blob]) => [pathOf(path), blob])); }

  /** The file at a path, and that somebody wanted it. */
  at(path: string): Blob | undefined { const file = this.files.get(pathOf(path)); if (file !== undefined) this.used.add(pathOf(path)); return file; }
  /** Ready to be named. `had`: what stands there now. */
  async take(path: string, had?: { readonly file: string; readonly hash?: string }): Promise<FileRef | null> {
    const file = this.at(path);
    if (file === undefined) return null;
    if (this.onlyNames) return { file: pathOf(path), hash: pathOf(path), bytes: file.size };
    const hash = Array.from(await sha256Bytes(new Uint8Array(await file.arrayBuffer())), (b) => b.toString(16).padStart(2, '0')).join('');
    if (had?.hash === hash) return { file: had.file, hash, bytes: file.size };
    for (const { file: id, bytes } of [...this.known, ...this.taken].filter((ref) => ref.hash === hash)) return { file: id, hash, bytes };
    const ref: FileRef = { file: newId(), hash, bytes: file.size };
    this.sent.set(ref.file, file);
    this.taken.push(ref);
    return ref;
  }
  /** What nobody named. */
  get left(): string[] { return [...this.files.keys()].filter((path) => !this.used.has(path)); }
}
