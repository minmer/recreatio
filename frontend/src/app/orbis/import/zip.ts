/**
 * ORBIS — A WORLD AS ONE ZIP: the documents as they are imported, the sounds and pictures beside them.
 *
 *   world.json · regions/<name>.json · filters.json · stories.json · media/…
 *
 * Any part of it may be missing, and any `*.json` counts wherever it lies: everything together is one import. `readZip` of the knowledge bases
 * opens it, so a ZIP packed by any program will do.
 */

import { readZip, ZipError, zipEntries } from '../../cogita/media/zipRead';
import { cleanSvgFile } from '../../cogita/media/svgClean';
import { pretty } from '../../core/jsonTree';
import { zipStore } from '../../phone/zipStore';
import { exportedRegions, exportFilters, exportRegion, exportStories, exportWorld, type Along } from './export';
import { mimeAt, pathOf } from './media';
import { Names } from './names';
import { Model } from './model';
import type { PlanState } from './state';

export interface Unzipped {
  readonly texts: readonly { readonly name: string; readonly text: string }[];
  readonly media: ReadonlyMap<string, Blob>;
  /** Drawings something unsafe was taken out of, and those that could not be read at all. */
  readonly cleaned: readonly string[];
  readonly refused: readonly string[];
}
/** What programs put into a ZIP by themselves. */
const JUNK = /(^|\/)(__MACOSX\/|\.[^/]*$|Thumbs\.db$|desktop\.ini$)/i;
/** Unpacked, all files together: no small archive fills the memory. */
export const ZIP_MAX = 1024 * 1024 * 1024;

export { ZipError };

export async function unzip(zip: Blob): Promise<Unzipped> {
  if ((await zipEntries(zip)).reduce((sum, e) => sum + e.size, 0) > ZIP_MAX) throw new ZipError('broken');
  const files = [...await readZip(zip, mimeAt)].map(([path, file]) => [pathOf(path), file] as const).filter(([path]) => !path.endsWith('/') && !JUNK.test(path));
  /* Packed as a folder: that folder is not part of the paths. */
  const root = files[0]?.[0].split('/')[0] ?? '', inside = files.length > 0 && files.every(([path]) => path.startsWith(`${root}/`)) && !['media', 'regions', 'stories'].includes(root);
  const texts: { name: string; text: string }[] = [], media = new Map<string, Blob>(), cleaned: string[] = [], refused: string[] = [];
  for (const [at, file] of files) {
    const path = inside ? at.slice(root.length + 1) : at;
    if (/\.json$/i.test(path)) { texts.push({ name: path, text: await file.text() }); continue; }
    if (mimeAt(path) !== 'image/svg+xml') { media.set(path, file); continue; }
    const clean = await cleanSvgFile(file);
    if (clean === null) { refused.push(path); continue; }
    if (clean.removed.length > 0) cleaned.push(path);
    media.set(path, clean.file);
  }
  return { texts, media, cleaned, refused };
}

/** The opened layer whole. `bytes`: a stored file; `null`: it cannot be read now. Back: the files, and what could not be put in. */
export async function zipFiles(state: PlanState, bytes: (file: string, mime: string) => Promise<Blob | null>): Promise<{ readonly files: { readonly name: string; readonly blob: Blob }[]; readonly missing: string[] }> {
  const along: Along = new Map(), files: { name: string; blob: Blob }[] = [], missing: string[] = [];
  const json = (name: string, doc: unknown): void => { files.push({ name, blob: new Blob([pretty(doc)], { type: 'application/json' }) }); };
  const names = new Names(new Model(state)), taken = new Set<string>();
  json('world.json', exportWorld(state));
  for (const id of exportedRegions(state)) {
    const plain = names.regionName(id).replace(/[^a-z0-9-]+/g, '-');
    let name = plain;
    for (let n = 2; taken.has(name); n += 1) name = `${plain}-${n}`;
    taken.add(name);
    json(`regions/${name}.json`, await exportRegion(state, id, along));
  }
  const filters = await exportFilters(state), stories = await exportStories(state, undefined, along);
  if (filters !== null) json('filters.json', filters);
  if (stories !== null) json('stories.json', stories);
  for (const [file, { path, mime }] of along) { const blob = await bytes(file, mime); if (blob === null) missing.push(path); else files.push({ name: path, blob }); }
  return { files, missing };
}
export const zipOf = async (state: PlanState, bytes: (file: string, mime: string) => Promise<Blob | null>): Promise<{ readonly zip: Blob; readonly missing: readonly string[] }> => {
  const { files, missing } = await zipFiles(state, bytes);
  return { zip: await zipStore(files), missing };
};
