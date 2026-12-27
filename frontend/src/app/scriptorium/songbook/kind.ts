/** 2026-12-27 — which project is a songbook, and how a new one begins: the light part of `songbook.ts`, for lists and menus. */
import { newId } from '../../core/ids';
import { str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';

export const SONGBOOK = 'songbook';
export const isSongbook = (e: LibEntry | undefined): boolean => e !== undefined && e.kind === 'project' && str(e.data, 'projectType') === SONGBOOK;
/** What the page of a songbook answers to; the rest of the addresses belong to the editor. */
export const BOOK_ROUTES: readonly (string | undefined)[] = [undefined, 'ekran', 'piesn'];

export const songMaterial = (entry: string, locator = ''): EntryData => ({ kind: 'source', ref: entry, ...(locator === '' ? {} : { locator }) });
export const nodeInput = (project: string, order: number, data: EntryData): SaveInput => ({ id: newId(), kind: 'node', data: { project, order, ...data } });
/** A new songbook of these texts, numbered in the order they come. */
export function newSongbook(title: string, entries: readonly string[]): { readonly id: string; readonly inputs: SaveInput[] } {
  const id = newId();
  return { id, inputs: [
    { id, kind: 'project', data: { projectType: SONGBOOK, title: title.trim(), status: 'writing' } },
    ...entries.map((entry, i) => nodeInput(id, i + 1, { number: String(i + 1), materials: [songMaterial(entry)] }))
  ] };
}
