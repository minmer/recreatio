/**
 * 2026-12-26 — THE FILES OF A SET OF CIRCLES (`recreatio/collection-set`): one ZIP holds `collection-set.json`, the documents of the
 * parts and every file they name. More files (recordings, other ZIPs) may be chosen beside it, in the same step or later.
 *
 * <code>
 *   openSetFiles(chosen)      the document of the set, a way to read a part, every file with its path and size; the bytes stay where
 *                             they are until a file is uploaded (`take`)
 *   allotFiles(parts, files)  A FILE GOES ONLY TO THE CIRCLE WHOSE DOCUMENT NAMES IT, by its whole path (upper and lower case count as
 *                             one). Two circles may name one file: each gets its own copy. What nobody names is listed, never uploaded.
 *                             What is named and not here is missing — said with the circle and the place.
 *   placeLoose(files, paths)  a file chosen by itself has only its name: it takes the path of the ONE named file that is missing and
 *                             has that name; two such paths → it stays unnamed (nothing is guessed between circles)
 * </code>
 */

import { zipData, zipEntries, ZipError, type ZipEntry } from '../cogita/media/zipRead';
import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { WorkspaceError } from '../core/session';
import { cleanPath, fileSlots, mimeOfPath, type PackFile } from '../scriptorium/sermons/package';

const low = (path: string): string => cleanPath(path).toLowerCase();
const nameOf = (path: string): string => low(path).split('/').pop() ?? '';

/** Every path a part's document names (a Scriptorium's file fields and additions, a knowledge base's media and subtitles). */
export function namedPaths(doc: unknown): string[] {
  const out = new Map<string, string>();
  const put = (path: string) => { if (path !== '' && !out.has(low(path))) out.set(low(path), cleanPath(path)); };
  for (const s of fileSlots(doc)) put(s.path);
  if (isObject(doc) && Array.isArray(doc.media)) for (const m of doc.media) if (isObject(m) && typeof m.package === 'string') put(m.package);
  const walk = (v: unknown, depth: number): void => {
    if (depth > 40) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    if (!isObject(v)) return;
    if (typeof v.syncFile === 'string') put(v.syncFile);
    for (const x of Object.values(v)) walk(x, depth + 1);
  };
  if (isObject(doc) && Array.isArray(doc.entities)) walk(doc, 0);
  return [...out.values()];
}

export interface Allotted {
  /** Per part (its key): the files its document names. */
  readonly of: ReadonlyMap<number, readonly PackFile[]>;
  /** Files nobody names: listed, never uploaded. */
  readonly nobody: readonly string[];
}

export function allotFiles(parts: readonly { readonly index: number; readonly doc: unknown }[], files: readonly PackFile[]): Allotted {
  const of = new Map<number, PackFile[]>();
  const used = new Set<string>();
  for (const p of parts) {
    const wanted = new Set(namedPaths(p.doc).map(low));
    const mine = files.filter((f) => wanted.has(low(f.path)));
    for (const f of mine) used.add(low(f.path));
    of.set(p.index, mine);
  }
  return { of, nobody: files.filter((f) => !used.has(low(f.path))).map((f) => cleanPath(f.path)) };
}

/** Loose files take the path of the one missing named file with their name. */
export function placeLoose<F extends { readonly path: string }>(loose: readonly F[], have: readonly { readonly path: string }[], named: readonly string[]): F[] {
  const here = new Set(have.map((f) => low(f.path)));
  const missing = [...new Map(named.map((p) => [low(p), cleanPath(p)] as const)).entries()].filter(([l]) => !here.has(l));
  return loose.map((f) => {
    if (missing.some(([l]) => l === low(f.path))) return f;
    const fits = missing.filter(([l]) => nameOf(l) === nameOf(f.path));
    return fits.length === 1 ? { ...f, path: fits[0]![1] } : f;
  });
}

/** The set opened: its document, and its files. */
export interface OpenSet {
  readonly doc: unknown;
  /** A part's document in the ZIP; `null`: not there. */
  readonly read: (path: string) => Promise<unknown | null>;
  readonly files: readonly PackFile[];
  /** The timed transcripts (path → words), for the deliveries' transcripts and the base's subtitles. */
  readonly texts: ReadonlyMap<string, string>;
  readonly take: (path: string) => Promise<File>;
}

interface Held extends PackFile { readonly get: () => Promise<Blob> }

const isZip = async (file: Blob): Promise<boolean> => {
  const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return h[0] === 0x50 && h[1] === 0x4b && h[2] === 0x03 && h[3] === 0x04;
};
const sayZip = (e: unknown): Error => (e instanceof ZipError ? new WorkspaceError(t(`sermonPictures.package.errors.${e.code}`)) : e instanceof Error ? e : new WorkspaceError(String(e)));
const parse = (text: string, name: string): unknown => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown; } catch { throw new WorkspaceError(t('collectionSet.files.notJson', { name })); }
};
const HEAD = /(^|\/)collection-set\.json$/i;

/**
 * `chosen`: the ZIP (or the JSON) of the set, and any files beside it. `named`: every path the parts name — given on a second call,
 * once the parts are read, so that loose files find their place (`withLoose`).
 */
export async function openSetFiles(chosen: readonly File[]): Promise<OpenSet> {
  const zipped: Held[] = [];
  const loose: Held[] = [];
  for (const file of chosen) {
    if (await isZip(file)) {
      let entries: ZipEntry[];
      try { entries = await zipEntries(file); } catch (e) { throw sayZip(e); }
      /* A ZIP packed with its folder around it: the paths count from where the set's document lies. */
      const head = entries.find((e) => HEAD.test(cleanPath(e.name)));
      const root = head === undefined ? '' : cleanPath(head.name).replace(HEAD, '$1').replace(/\/$/, '');
      const inside = (name: string): string => { const p = cleanPath(name); return root !== '' && p.startsWith(`${root}/`) ? p.slice(root.length + 1) : p; };
      for (const e of entries) zipped.push({ path: inside(e.name), size: e.size, get: async () => { try { return await zipData(file, e, mimeOfPath(e.name)); } catch (x) { throw sayZip(x); } } });
    } else loose.push({ path: cleanPath((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name), size: file.size, get: () => Promise.resolve(file) });
  }
  const all = [...zipped, ...loose];
  const jsons = all.filter((f) => /\.json$/i.test(f.path));
  const head = jsons.find((f) => HEAD.test(f.path)) ?? (jsons.filter((f) => !f.path.includes('/')).length === 1 ? jsons.find((f) => !f.path.includes('/')) : undefined);
  if (head === undefined) throw new WorkspaceError(t('collectionSet.ui.noHead'));
  const doc = parse(await (await head.get()).text(), head.path);

  const readJson = async (path: string): Promise<unknown | null> => {
    const f = all.find((x) => low(x.path) === low(path));
    return f === undefined ? null : parse(await (await f.get()).text(), f.path);
  };
  /* The documents of the parts are no files of the archive; what they name places the loose files. */
  const partPaths = isObject(doc) && Array.isArray(doc.parts) ? doc.parts.flatMap((p) => (isObject(p) && typeof p.document === 'string' ? [low(p.document)] : [])) : [];
  const docs = isObject(doc) && Array.isArray(doc.parts) ? await Promise.all(doc.parts.map(async (p) => (!isObject(p) ? null : typeof p.document === 'string' ? await readJson(p.document) : p.document))) : [];
  const named = docs.flatMap((d) => namedPaths(d));
  const isDoc = (f: PackFile): boolean => f === head || partPaths.includes(low(f.path));
  const inZip = zipped.filter((f) => !isDoc(f));
  const byPath = new Map<string, Held>();
  for (const f of [...inZip, ...placeLoose(loose.filter((f) => !isDoc(f)), inZip, named)]) if (!byPath.has(low(f.path))) byPath.set(low(f.path), f);
  const files = [...byPath.values()];
  const wanted = new Set(named.map(low));
  const texts = new Map<string, string>();
  for (const f of files) if (/\.vtt$/i.test(f.path) && f.size < 4 * 1024 * 1024 && wanted.has(low(f.path))) texts.set(cleanPath(f.path), (await (await f.get()).text()).replace(/^\uFEFF/, ''));
  return {
    doc, read: readJson, texts,
    files: files.map((f) => ({ path: f.path, size: f.size })),
    take: async (path) => {
      const f = byPath.get(low(path));
      if (f === undefined) throw new WorkspaceError(t('collectionSet.ui.zipMissing', { path }));
      const blob = await f.get();
      return new File([blob], cleanPath(f.path).split('/').pop() ?? f.path, { type: blob.type === '' ? mimeOfPath(f.path) : blob.type });
    }
  };
}
