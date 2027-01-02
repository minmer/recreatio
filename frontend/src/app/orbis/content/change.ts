/**
 * ORBIS — A CHANGE OF ONE LAYER, READY TO BE SAVED. The import and the editor make it, `store/save.ts` saves it, all or nothing. It stands
 * here because neither of the two may know the other.
 */

import type { FileRef } from './content';

export const NEW_FILE = 'new:';

/** Stands in an entry for a file of the same `Change`: the save puts id, hash and size there. Further fields beside it stay. */
export const newFile = (name: string): FileRef => ({ file: `${NEW_FILE}${name}`, hash: '', bytes: 0 });

export interface Change {
  /** What this save does, in the words of the person: shown when it can be taken back. */
  readonly what: string;
  /** `id` left out: a new entry. The world entry: `state` is counted here, `next` never falls. */
  readonly write: readonly { readonly kind: string; readonly id?: string; readonly data: object }[];
  readonly remove?: readonly string[];
  /** Name → JSON text, named in `write` with `newFile(name)`. A text that is stored already is not written again. */
  readonly files?: ReadonlyMap<string, string>;
  /** Sounds, films and pictures by the id under which the change names them already. They are stored as they are. */
  readonly media?: ReadonlyMap<string, Blob>;
  /** Files that must stay although no entry names them. */
  readonly keep?: readonly string[];
  /** Save although this browser does not see everything of the layer (`Layer.whole`). No file is removed then. */
  readonly despite?: boolean;
}
