/**
 * MAY THE PICTURES OF A TEXT STAND IN THIS COLLECTION? Whoever reads a collection can fetch every file in it, so the picture of a book in a public
 * collection is a published picture. The answer for a public one is no — for every way in: a package, a picture put by hand, a move (`libraryStore.ts`
 * asks before it writes). There is one exception: a collection that keeps rights, and a picture with a record of its own that says everybody may have it
 * (`rights/pictures.ts`). There the service asks as well, for each file.
 */

import type { MediaRef } from '../../cogita/schema';
import { WorkspaceError } from '../../core/session';
import { t } from '../../core/i18n';

type Data = Readonly<Record<string, unknown>>;

export const picturesMayStand = (areaPublic: boolean): boolean => !areaPublic;

/** The pictures that would come in newly. */
export function picturesComing(kind: string, data: Data, before: Data | undefined): string[] {
  if (kind !== 'figures') return [];
  const had = new Set(picturesIn(before).map((f) => f.file));
  return [...new Set(picturesIn(data).map((f) => f.file))].filter((f) => !had.has(f));
}

/**
 * Refuses a picture coming into a collection that may not hold it. What stood there before is left alone, so it can still be taken away. `allowed`: this
 * one has a record that lets it stand here; without anybody who knows, none has.
 */
export function refusePictures(areaPublic: boolean, kind: string, data: Data, before: Data | undefined, allowed: (file: string) => boolean = () => false): void {
  if (picturesMayStand(areaPublic)) return;
  if (picturesComing(kind, data, before).some((f) => !allowed(f))) throw new WorkspaceError(t('libraryData.store.picturesPublic'));
}

/** Every picture an entry names, wherever it stands: at a figure, as the second picture of one, or under a name inside a sentence. A shape added later is found too. */
export function picturesIn(data: Data | undefined): MediaRef[] {
  const out: MediaRef[] = [];
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== 'object') return;
    if (typeof (value as { file?: unknown }).file === 'string') out.push(value as MediaRef);
    for (const inner of Object.values(value)) walk(inner);
  };
  walk(data);
  return out;
}
/** The same entry with other files: they were sealed anew somewhere else. */
export function withPictures<T>(data: T, moved: ReadonlyMap<string, MediaRef>): T {
  const walk = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(walk);
    const file = (value as { file?: unknown }).file;
    if (typeof file === 'string') return moved.get(file) ?? value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
  };
  return walk(data) as T;
}
