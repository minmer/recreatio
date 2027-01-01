/**
 * WHAT SOMEBODY CHOSE — an e-book (EPUB: a ZIP), a ZIP, a folder or single pictures — as one package: the files in it, and what the book itself says
 * about its pictures. Nothing is unpacked until it is needed.
 *
 * A PROTECTED E-BOOK IS REFUSED. `META-INF/encryption.xml` says that files in it are enciphered; the app does not look further and never tries to
 * get around it. (Some books encipher only their fonts. They are refused as well: telling the two apart would mean reading the protection.)
 */

import { zipData, zipEntries, ZipError, type ZipEntry } from '../../cogita/media/zipRead';
import { mimeOf } from '../../cogita/media/mime';
import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { fold } from '../../shell/search';
import { hintsOfPage, isPicture, type Hint, type PackFile } from './match';

export interface OpenPack {
  readonly name: string;
  readonly files: readonly PackFile[];
  readonly hints: ReadonlyMap<string, Hint>;
  /** Which book it says it is (an e-book). */
  readonly book?: BookNamed;
  /** One file out of it, as it is. */
  readonly take: (path: string) => Promise<File>;
}

export interface BookNamed { readonly title: string; readonly isbn: string }
const isbnIn = (text: string): string => /(?:97[89][\s-]?)?(?:\d[\s-]?){9}[\dX]/i.exec(text)?.[0].replace(/[^\dX]/gi, '').toUpperCase() ?? '';
/** The title and the ISBN out of the page of an e-book that describes it (`*.opf`). */
export function bookNamed(opf: string): BookNamed {
  const all = (tag: string) => [...opf.matchAll(new RegExp(`<dc:${tag}\\b[^>]*>([^<]*)<`, 'gi'))].map((m) => m[1]!.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
  return { title: all('title')[0] ?? '', isbn: [...all('identifier'), ...all('source')].map(isbnIn).find((x) => x !== '') ?? '' };
}

/**
 * Is this another book? File names begin anew in every e-book ("p_03.jpg" is in all of them), so the wrong one would fit everywhere — with wrong
 * pictures. `true` only when both say who they are and neither the ISBN nor a word of the title is the same.
 */
export function anotherBook(it: BookNamed | undefined, title: string, isbn: string): boolean {
  if (it === undefined) return false;
  const mine = isbnIn(isbn);
  if (mine !== '' && it.isbn !== '' && mine.slice(-10, -1) === it.isbn.slice(-10, -1)) return false;
  const words = (s: string) => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4));
  const a = words(it.title), b = words(title);
  return a.size > 0 && b.size > 0 && ![...a].some((w) => b.has(w));
}

const isZip = (f: File): boolean => /\.(?:zip|epub)$/i.test(f.name) || /^application\/(?:zip|x-zip-compressed|epub\+zip)$/.test(f.type);
/** A page of a book is small; anything bigger is not read for captions. */
const PAGE_MAX = 8 * 1024 * 1024;

export async function openPack(chosen: readonly File[]): Promise<OpenPack> {
  const zip = chosen.find(isZip);
  if (zip === undefined) {
    const by = new Map(chosen.map((f) => [f.webkitRelativePath || f.name, f]));
    return packOf(chosen.length === 1 ? chosen[0]!.name : t('sourceFigures.bring.filesName', { count: chosen.length }), [...by].map(([path, f]) => ({ path, size: f.size })), new Map(), async (path) => by.get(path)!);
  }
  if (chosen.length > 1) throw new WorkspaceError(t('sourceFigures.bring.onePackage'));
  let entries: ZipEntry[];
  try { entries = await zipEntries(zip); } catch (e) { throw new WorkspaceError(zipWords(e)); }
  if (entries.some((e) => e.name.toLowerCase() === 'meta-inf/encryption.xml')) throw new WorkspaceError(t('sourceFigures.bring.protected'));
  const by = new Map(entries.map((e) => [e.name, e]));
  const read = async (e: ZipEntry, type: string): Promise<Blob> => { try { return await zipData(zip, e, type); } catch (x) { throw new WorkspaceError(zipWords(x)); } };
  const hints = new Map<string, Hint>();
  for (const e of entries) {
    if (!/\.x?html?$/i.test(e.name) || e.size > PAGE_MAX) continue;
    for (const [path, hint] of hintsOfPage(e.name, await (await read(e, 'text/html')).text())) if (!hints.has(path)) hints.set(path, hint);
  }
  const opf = entries.find((e) => /\.opf$/i.test(e.name) && e.size <= PAGE_MAX);
  const book = opf === undefined ? undefined : bookNamed(await (await read(opf, 'text/xml')).text());
  const pack = packOf(zip.name, entries.map((e) => ({ path: e.name, size: e.size })), hints, async (path) => {
    const e = by.get(path);
    if (e === undefined) throw new WorkspaceError(t('sourceFigures.bring.gone', { path }));
    const type = mimeOf(path, '');
    return new File([await read(e, type)], path.split('/').pop() ?? path, { type });
  });
  return book === undefined ? pack : { ...pack, book };
}

const packOf = (name: string, files: readonly PackFile[], hints: ReadonlyMap<string, Hint>, take: OpenPack['take']): OpenPack =>
  /* What a computer adds by itself (macOS) is no part of the book. */
  ({ name, files: files.filter((f) => !/(?:^|\/)(?:__MACOSX\/|\._|\.DS_Store$|Thumbs\.db$)/i.test(f.path)), hints, take });

export function zipWords(e: unknown): string {
  return t(`sourceFigures.zip.${e instanceof ZipError ? e.code : 'broken'}`);
}

/** Has the package pictures at all? */
export const hasPictures = (pack: OpenPack): boolean => pack.files.some((f) => isPicture(f.path));
