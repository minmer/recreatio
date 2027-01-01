/**
 * PUTTING PICTURES IN — a whole package or one by hand; every way ends in `putPictures`.
 *
 * Each file goes up sealed and is then named in the entry of the text's pictures. The entry is saved after every few files, so a run that breaks off
 * (network, a closed window) keeps what is finished: the same package chosen again finds those figures `there` and goes on with the rest. A file whose
 * place could not be saved is taken away again, so nothing lies in the library that nobody can find.
 */

import type { MediaRef } from '../../cogita/schema';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { mimeOf } from '../../cogita/media/mime';
import { fileFits, limitMb } from '../../cogita/media/fileLimit';
import type { EntryData, LibEntry } from '../libraryKinds';
import { baseOf, FIGURES_KIND, figuresData, figuresOf, itemsOfText, namesInText, namesOfText, nobodyElse, placeFigures, placesOf, type FigureItem, type FigurePlace, type MorePicture, type NamedPicture, type NameInText, type Placed } from './figures';
import { isBigScan, LONG_EDGE, pictureSize } from './match';
import { readPart, type SourceBlock, type TextManifest } from '../sourceText';

/** What is needed of the library store. */
export interface PictureStore {
  readonly libraryId: string;
  all(): readonly LibEntry[];
  heavyMany(ids: readonly string[], progress?: (done: number, total: number) => void): Promise<(LibEntry | null)[]>;
  upload(file: File, onProgress?: (done: number, total: number) => void, signal?: AbortSignal, reach?: number): Promise<MediaRef>;
  save(input: { readonly id?: string; readonly kind: string; readonly data: EntryData }): Promise<LibEntry>;
  removeFiles(files: readonly MediaRef[]): Promise<void>;
  sync(): Promise<unknown>;
}

export interface TextFigures {
  /** Every figure of the text, part by part. */
  readonly places: readonly FigurePlace[];
  readonly placed: ReadonlyMap<string, Placed>;
  readonly has: (p: FigurePlace) => FigureItem | undefined;
  /** File names inside sentences, each once for the whole text. */
  readonly inText: readonly NameInText[];
}

export function figuresOfText(parts: readonly { readonly id: string; readonly blocks: readonly SourceBlock[] }[], items: readonly FigureItem[]): TextFigures {
  const ids = new Set(parts.map((p) => p.id));
  const placed = new Map<string, Placed>();
  const places = parts.flatMap((p) => { const here = placesOf(p.id, p.blocks); placed.set(p.id, placeFigures(here, items, p.id, ids)); return here; });
  const inText = new Map<string, NameInText>();
  for (const p of parts) for (const x of namesInText(p.blocks)) { const was = inText.get(x.name); inText.set(x.name, was === undefined ? x : { ...was, count: was.count + x.count }); }
  return { places, placed, has: (p) => placed.get(p.part)?.at.get(p.index), inText: [...inText.values()] };
}

/** All parts of a text, opened. */
export async function partsOf(store: Pick<PictureStore, 'heavyMany'>, manifest: TextManifest, progress?: (done: number, total: number) => void): Promise<{ id: string; key: string; label: string; blocks: readonly SourceBlock[] }[]> {
  const got = await store.heavyMany(manifest.parts.map((p) => p.id), progress);
  return manifest.parts.flatMap((p, i) => { const e = got[i]; return e === null || e === undefined ? [] : [{ id: p.id, key: p.key, label: p.label, blocks: readPart(e.data).blocks }]; });
}

/** A picture as it may lie in the library: an SVG cleaned, a big scan smaller when that was asked for. `null`: no picture. */
export async function readyPicture(file: File, smaller: boolean): Promise<{ readonly file: File; readonly size: { readonly w: number; readonly h: number } | null } | null> {
  const type = mimeOf(file.name, file.type);
  if (type === 'image/svg+xml') {
    const { cleanSvgFile } = await import('../../cogita/media/svgClean');
    const clean = await cleanSvgFile(file);
    return clean === null ? null : { file: clean.file, size: pictureSize(new Uint8Array(await clean.file.slice(0, 4096).arrayBuffer())) };
  }
  const size = pictureSize(new Uint8Array(await file.slice(0, 262144).arrayBuffer()));
  if (size === null && type !== 'image/avif') return null;
  if (!smaller || !isBigScan(file.name, file.size, size)) return { file: file.type === type ? file : new File([file], file.name, { type }), size };
  const { downscaleImage } = await import('../../pages/event/imageDownscale');
  const small = await downscaleImage(file, LONG_EDGE);
  return small.blob === file ? { file, size } : { file: new File([small.blob], small.fileName, { type: small.blob.type }), size: { w: small.width, h: small.height } };
}

/** `place`: at a figure; `inText`: for a file name inside sentences. */
export interface PutOne { readonly place?: FigurePlace; readonly inText?: string; readonly path: string; readonly bytes: number; readonly credit?: string; readonly more?: readonly string[] }

export interface PutRun {
  readonly store: PictureStore;
  readonly textId: string;
  readonly put: readonly PutOne[];
  readonly take: (path: string) => Promise<File>;
  readonly smaller?: boolean;
  /** Is a picture already there exchanged for the new one? By hand yes; a package never does. */
  readonly over?: boolean;
  /** What is placed now, for the parts of `put`. */
  readonly has: (p: FigurePlace) => FigureItem | undefined;
  /** In a public collection that keeps rights: on what right these pictures stand there (`rights/pictures.ts`). */
  readonly right?: { readonly reach: number; readonly record: (figures: string, files: readonly string[]) => Promise<void> };
  readonly say?: (done: number, total: number, bytes: number, all: number) => void;
  readonly stopped?: () => boolean;
}

export interface PutResult { readonly put: number; readonly unreadable: readonly string[]; readonly stopped: boolean }

/** The run broke off: `put` pictures are in and stay. */
export class PutStopped extends Error {
  constructor(readonly put: number, readonly cause: unknown) { super('figures: stopped'); }
}

/** How many files are named in the entry at once, and after how long at the latest. */
const GROUP = 10;
const GROUP_MS = 15_000;

export async function putPictures(run: PutRun): Promise<PutResult> {
  const { store, textId } = run;
  const all = run.put.reduce((n, x) => n + x.bytes, 0);
  const unreadable: string[] = [];
  let waiting: FigureItem[] = [];
  let spoken: NamedPicture[] = [];
  let put = 0, bytes = 0, since = Date.now();
  /* The entry the pictures will be named in, known before it is there: a record has to say what it speaks about. */
  const fresh = newId();
  const flush = async () => {
    if (waiting.length + spoken.length === 0) return;
    const now = waiting, said = spoken;
    waiting = []; spoken = [];
    const up = [...now.flatMap((x) => [x.file, ...(x.more ?? []).map((y) => y.file)]), ...said.map((x) => x.file)].filter((f): f is MediaRef => f !== undefined);
    try {
      if (run.right !== undefined) await run.right.record(figuresOf(store.all(), textId)[0]?.id ?? fresh, up.map((f) => f.file));
      await change(store, textId, (items) => { const ids = new Set(now.map((x) => x.id)); return [...items.filter((x) => !ids.has(x.id)), ...now]; },
        said.length === 0 ? undefined : (names) => { const by = new Map(said.map((x) => [x.name, x])); return [...names.map((x) => ({ ...x, ...by.get(x.name) })), ...said.filter((x) => !names.some((y) => y.name === x.name))]; }, fresh);
    } catch (e) {
      await dropUnused(store, textId, up);
      throw e;
    }
    put += now.length + said.length;
    since = Date.now();
  };
  const old: MediaRef[] = [];
  /* One file that stands at several places goes up once. Only within a run: the same name in another package may be another book's picture. */
  const up = new Map<string, MorePicture | null>();
  const send = async (path: string): Promise<MorePicture | null> => {
    const was = up.get(path);
    if (was !== undefined) return was;
    const ready = await readyPicture(await run.take(path), run.smaller === true);
    if (ready === null) { unreadable.push(path); up.set(path, null); return null; }
    if (!fileFits(ready.file)) throw new WorkspaceError(t('cogitaData.files.tooBig', { mb: limitMb(ready.file) }));
    const one = { name: path, file: await store.upload(ready.file, undefined, undefined, run.right?.reach), ...(ready.size ?? {}) };
    up.set(path, one);
    return one;
  };
  const known = new Map(namesOfText(store.all(), textId).map((x) => [x.name, x]));
  let stopped = false;
  try {
    for (const [i, one] of run.put.entries()) {
      if (run.stopped?.() === true) { stopped = true; break; }
      run.say?.(i, run.put.length, bytes, all);
      const was = one.place === undefined ? undefined : run.has(one.place);
      const there = one.inText === undefined ? was?.file : known.get(one.inText)?.file;
      if (there !== undefined && run.over !== true) { bytes += one.bytes; continue; }
      const sent = await send(one.path);
      bytes += one.bytes;
      if (sent === null) continue;
      if (there !== undefined) old.push(there);
      const { name, ...picture } = sent;
      if (one.inText !== undefined) spoken.push({ name: one.inText, ...picture });
      if (one.place !== undefined) {
        const more: MorePicture[] = [];
        for (const path of one.more ?? []) { const x = await send(path); if (x !== null) more.push(x); }
        if (one.more === undefined) old.push(...(was?.more ?? []).map((x) => x.file));
        waiting.push(itemFor(one.place, { ...(was === undefined ? {} : { id: was.id }), ...(was?.credit === undefined ? {} : { credit: was.credit }), ...(was?.tex === undefined ? {} : { tex: was.tex }), ...(one.credit === undefined ? {} : { credit: one.credit }), name, ...picture, ...(more.length === 0 ? {} : { more }) }));
      }
      if (waiting.length + spoken.length >= GROUP || Date.now() - since > GROUP_MS) await flush();
    }
    await flush();
  } catch (e) {
    /* What went up before the trouble is still named; when that fails too, `flush` takes it away again. */
    await flush().catch(() => undefined);
    throw new PutStopped(put, e);
  }
  await dropUnused(store, textId, old);
  run.say?.(run.put.length, run.put.length, all, all);
  return { put, unreadable, stopped };
}

export const itemFor = (p: FigurePlace, more: Partial<FigureItem>): FigureItem =>
  ({ ...more, id: more.id ?? newId(), part: p.part, n: p.n, mark: p.mark, ...(p.label === undefined ? {} : { label: p.label }) });

/** Files that no picture of this text shows any more. */
async function dropUnused(store: PictureStore, textId: string, files: readonly MediaRef[]): Promise<void> {
  const items = itemsNow(store, textId), names = namesOfText(store.all(), textId);
  const gone = [...new Map(files.map((f) => [f.file, f])).values()].filter((f) => nobodyElse(items, names, f.file));
  if (gone.length > 0) await store.removeFiles(gone).catch(() => undefined);
}

export const itemsNow = (store: Pick<PictureStore, 'all'>, textId: string): FigureItem[] => itemsOfText(store.all(), textId);

/** Change the pictures of a text as they stand NOW. When somebody else saved them in the meantime: their state first, then the same change again. */
export async function change(store: PictureStore, textId: string, make: (items: readonly FigureItem[]) => readonly FigureItem[], names?: (names: readonly NamedPicture[]) => readonly NamedPicture[], fresh?: string): Promise<void> {
  const once = async () => {
    const [entry, ...others] = figuresOf(store.all(), textId);
    await store.save({ ...(entry === undefined ? (fresh === undefined ? {} : { id: fresh }) : { id: entry.id }), kind: FIGURES_KIND, data: figuresData(textId, make(itemsNow(store, textId)), entry?.data, (names ?? ((x) => x))(namesOfText(store.all(), textId))) });
    /* A second entry gave its pictures to the first one: empty it, or a picture taken away would come back out of it. */
    for (const o of others) if ([o.data.items, o.data.names].some((x) => Array.isArray(x) && x.length > 0)) await store.save({ id: o.id, kind: FIGURES_KIND, data: { text: textId } });
  };
  try { await once(); } catch (e) {
    if (!(e instanceof WorkspaceError) || e.verdict !== 'stale') throw e;
    await store.sync();
    await once();
  }
}

export async function takeAway(store: PictureStore, textId: string, item: FigureItem): Promise<void> {
  await change(store, textId, (items) => items.filter((x) => x.id !== item.id));
  await dropUnused(store, textId, [...(item.file === undefined ? [] : [item.file]), ...(item.more ?? []).map((x) => x.file)]);
}

/**
 * A formula that is read instead of a picture; empty takes it away again. It stands beside the text like the picture: the words of the book are not
 * changed (some books fill their entry to the last byte), and it holds for every place that shows this file.
 */
export async function putFormula(store: PictureStore, textId: string, name: string, tex: string): Promise<void> {
  const key = baseOf(name);
  await change(store, textId, (items) => items, (names) => {
    const was = names.find((x) => x.name === key);
    const { tex: _tex, ...rest } = was ?? { name: key };
    const next: NamedPicture = tex === '' ? rest : { ...rest, tex };
    return [...names.filter((x) => x.name !== key), ...(next.file === undefined && next.tex === undefined ? [] : [next])];
  });
}

/**
 * An import named files for its figures but came without them: remember the names, so that the pictures find their places later. Kept beside the text
 * like everything about its pictures. Only for figures that know nothing yet.
 */
export async function rememberNames(store: PictureStore, textId: string, named: readonly { readonly place: FigurePlace; readonly name: string }[], has: (p: FigurePlace) => FigureItem | undefined): Promise<number> {
  const fresh = named.filter((x) => has(x.place) === undefined && !x.place.names.includes(x.name));
  if (fresh.length > 0) await change(store, textId, (items) => [...items, ...fresh.map((x) => itemFor(x.place, { name: x.name }))]);
  return fresh.length;
}

/** The picture inside sentences goes; a formula written for it stays. */
export async function takeAwayName(store: PictureStore, textId: string, name: string): Promise<void> {
  const was = namesOfText(store.all(), textId).find((x) => x.name === name);
  await change(store, textId, (items) => items, (names) => names.flatMap((x) => (x.name !== name ? [x] : x.tex === undefined ? [] : [{ name, tex: x.tex }])));
  if (was?.file !== undefined) await dropUnused(store, textId, [was.file]);
}
