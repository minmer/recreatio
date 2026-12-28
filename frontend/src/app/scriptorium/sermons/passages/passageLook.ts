/**
 * The boards and issues a sermon may name, out of knowledge bases that are open (or planned): for the check of an import without the app's
 * lens (`importCheck/`, `work/combinedImport.ts`).
 */

import type { LibEntry } from '../../../library/libraryKinds';
import { boardNames, goneFrom, readBoard } from '../../../cogita/boards/boardModel';
import type { CogitaLibrary } from '../../../cogita/store';
import type { PassageLook } from './passageCheck';

const nameOf = (token: string): string => token.trim().replace(/^@/, '').toLowerCase();

function find(libs: readonly CogitaLibrary[], token: string): { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>> } | undefined {
  const name = nameOf(token);
  for (const lib of libs) {
    const e = lib.entry(token.trim()) ?? (() => { const got = lib.byImportRef(name, 'entity') ?? lib.byImportRef(name, 'board'); return got === undefined ? undefined : lib.entry(got.id); })();
    if (e !== undefined) return e;
    const now = lib.moves().id(token.trim());
    if (now !== token.trim()) { const moved = lib.entry(now); if (moved !== undefined) return moved; }
  }
  return undefined;
}

/** What a reference of the Scriptorium to an entry of a base finds. */
export const entryRefOf = (libs: readonly CogitaLibrary[]) => (token: string): LibEntry | undefined => find(libs, token) as LibEntry | undefined;

/** `planned`: what the same document brings (its names to ids, its boards), before the stored ones. */
export const passageLookOf = (libs: readonly CogitaLibrary[], planned?: { readonly refs: ReadonlyMap<string, string>; readonly board: (id: string) => Readonly<Record<string, unknown>> | undefined }): PassageLook => ({
  idOf: (token) => planned?.refs.get(nameOf(token)) ?? find(libs, token)?.id ?? nameOf(token),
  view: (id) => {
    const data = planned?.board(id) ?? find(libs, id)?.data;
    return data === undefined ? undefined : readBoard(id, data);
  },
  board: (token) => {
    const id = planned?.refs.get(nameOf(token)) ?? token;
    const data = planned?.board(id);
    if (data !== undefined) return boardNames(readBoard(id, data), { ...data, _out: [...goneFrom(data), ...goneFrom(find(libs, id)?.data)] });
    const e = find(libs, token);
    return e === undefined || e.kind !== 'board' ? null : boardNames(readBoard(e.id, e.data), e.data);
  }
});
