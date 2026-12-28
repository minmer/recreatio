/**
 * 2026-12-28 — THE SHEET MUSIC OF A SCREEN, PAGE BY PAGE, from one of two places: the files of the Library (whoever is signed in) or the sealed pages of a link.
 * A page is fetched when it is needed, the next one a little earlier; only the last few stay in memory.
 */
import { derive, KEY_SIZE, open, seal, aad, Field } from '../../../core/crypto';
import { getLinkPiece, type Credentials } from '../../../cogita/live';
import type { LibraryStore } from '../../libraryStore';
import type { OpenSheet } from '../../../music/sheet/sheetPages';
import type { SheetRef } from './sheets';
import type { ShowPage, ShowSheet } from './steps';

/** `raw`: the browser has to show the file itself. */
export type SheetInfo = { readonly raw: false; readonly pages: readonly { readonly w: number; readonly h: number }[] } | { readonly raw: true };
export interface SheetBook {
  readonly names: readonly { readonly title: string; readonly label?: string }[];
  open(sheet: number): Promise<SheetInfo>;
  /** The address of the picture of a page — or, of a raw file, of the file. */
  page(sheet: number, page: number): Promise<string>;
  close(): void;
}

const KEEP = 14;
/** Addresses of pictures: the same page is made once; the oldest goes when there are too many. */
function shelf(make: (sheet: number, page: number) => Promise<Blob>) {
  const all = new Map<string, Promise<string>>();
  const drop = (key: string) => { const was = all.get(key); all.delete(key); void was?.then((url) => URL.revokeObjectURL(url), () => undefined); };
  return {
    get(sheet: number, page: number): Promise<string> {
      const key = `${sheet}/${page}`, had = all.get(key);
      if (had !== undefined) { all.delete(key); all.set(key, had); return had; }
      const made = make(sheet, page).then((b) => URL.createObjectURL(b));
      all.set(key, made);
      made.catch(() => { if (all.get(key) === made) all.delete(key); });
      if (all.size > KEEP) drop(all.keys().next().value!);
      return made;
    },
    close(): void { for (const key of [...all.keys()]) drop(key); }
  };
}

/* -- From the Library --------------------------------------------------------------------------------- */

export function ownBook(refs: readonly SheetRef[], storeOf: (libraryId: string) => LibraryStore | undefined): SheetBook {
  const files = new Map<number, Promise<Blob>>(), sheets = new Map<number, Promise<OpenSheet>>();
  const file = (i: number): Promise<Blob> => {
    let f = files.get(i);
    if (f === undefined) { f = (storeOf(refs[i].libraryId)?.fileBlob(refs[i].media) ?? Promise.resolve(null)).then((b) => b ?? Promise.reject(new Error('file'))); files.set(i, f); f.catch(() => files.delete(i)); }
    return f;
  };
  const sheet = (i: number): Promise<OpenSheet> => {
    let s = sheets.get(i);
    if (s === undefined) { s = Promise.all([file(i), import('../../../music/sheet/sheetPages')]).then(([b, m]) => m.openSheet(b, refs[i].kind === 'pdf' ? 'pdf' : 'image')); sheets.set(i, s); s.catch(() => sheets.delete(i)); }
    return s;
  };
  const raw = new Set<number>();
  const unsupported = (e: unknown) => e instanceof Error && e.name === 'PdfUnsupported';
  const kept = shelf(async (i, n) => {
    if (raw.has(i)) return new Blob([await file(i)], { type: refs[i].kind === 'pdf' ? 'application/pdf' : refs[i].media.mime ?? '' });
    try { return (await (await sheet(i)).picture(n)).blob; }
    /* A later page that cannot be drawn: from now on the whole file is the browser's ("Try again" opens it so). */
    catch (e) { if (unsupported(e)) raw.add(i); throw e; }
  });
  return {
    names: refs.map((r) => ({ title: r.title, ...(r.label === '' ? {} : { label: r.label }) })),
    /* All or nothing: a file of which one page cannot be drawn is given to the browser as a whole — the first page says it for most. */
    open: async (i) => { if (raw.has(i)) return { raw: true }; try { const s = await sheet(i); await kept.get(i, 0); return { raw: false, pages: s.pages }; } catch (e) { if (!unsupported(e)) throw e; return { raw: true }; } },
    /* -1: the whole file — page 0 may still stand on the shelf as a picture. */
    page: (i, n) => kept.get(i, raw.has(i) ? -1 : n),
    close: () => { kept.close(); sheets.clear(); files.clear(); }
  };
}

/* -- Through a link ------------------------------------------------------------------------------------ */

export const PIECE_BYTES = 1024 * 1024;
export const pieceCount = (size: number): number => Math.max(1, Math.ceil(size / PIECE_BYTES));
/** Every file its own key, from the key of the link; every piece knows its file, its number and whether it is the last. */
export const pageKey = (key: Uint8Array, sessionId: string, fileId: string): Promise<Uint8Array> => derive(key, `recreatio:v1:cogita-session-file:${sessionId}:${fileId}`, KEY_SIZE);
const pieceAad = (sessionId: string, fileId: string, n: number, of: number) => aad('cogita', 'session_file', `${sessionId}.${fileId}.${n}.${n === of - 1 ? 'last' : 'more'}`, Field.CogitaEvent, 1);
export const sealPiece = (pk: Uint8Array, sessionId: string, fileId: string, n: number, of: number, plain: Uint8Array): Promise<Uint8Array> => seal(pk, pieceAad(sessionId, fileId, n, of), plain);
export const openPiece = (pk: Uint8Array, sessionId: string, fileId: string, n: number, of: number, sealed: Uint8Array): Promise<Uint8Array> => open(pk, pieceAad(sessionId, fileId, n, of), sealed);

export function linkBook(sheets: readonly ShowSheet[], sessionId: string, key: Uint8Array, cred: Credentials): SheetBook {
  const over = new AbortController();
  const load = async (p: ShowPage): Promise<Blob> => {
    const of = pieceCount(p.size), pk = await pageKey(key, sessionId, p.id), parts: BlobPart[] = [];
    for (let n = 0; n < of; n += 1) parts.push(await openPiece(pk, sessionId, p.id, n, of, await getLinkPiece(sessionId, p.id, n, cred, over.signal)) as Uint8Array<ArrayBuffer>);
    /* Only what a page may be: the picture kinds this app writes, or a file for the browser's own PDF view — never something that runs. */
    return new Blob(parts, { type: /^(?:image\/(?:webp|png|jpeg)|application\/pdf)$/.test(p.mime) ? p.mime : 'application/octet-stream' });
  };
  const kept = shelf((i, n) => { const p = sheets[i]?.pages[n]; return p === undefined ? Promise.reject(new Error('page')) : load(p); });
  return {
    names: sheets.map((s) => ({ title: s.title, ...(s.label === undefined ? {} : { label: s.label }) })),
    open: (i) => { const s = sheets[i]; return s === undefined ? Promise.reject(new Error('sheet')) : Promise.resolve(s.raw === true ? { raw: true } : { raw: false, pages: s.pages }); },
    page: (i, n) => kept.get(i, n),
    close: () => { over.abort(); kept.close(); }
  };
}
