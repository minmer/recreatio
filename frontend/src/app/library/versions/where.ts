/**
 * VERSIONS — WHICH LIBRARY A NEW SMALL TEXT IS PROPOSED FOR. What lies in a public library may point only at public things (`refs/publicOnly.ts`), so a
 * sentence kept there can never name a place in a private book afterwards. A private library has no such limit: it is proposed first. Pure.
 */
import { readByAll } from '../../refs/publicOnly';

interface Row { readonly libraryId: string; readonly areaPublic?: boolean; readonly areaRuleAt?: string | null }
/** Beside the book if that is not public, else the first library that is not, else beside the book. */
export const proposedFor = (into: readonly Row[], near: string): string =>
  (into.find((l) => l.libraryId === near && l.areaPublic !== true) ?? into.find((l) => l.areaPublic !== true) ?? into.find((l) => l.libraryId === near) ?? into[0])?.libraryId ?? '';
/** May something in library `from` name something in library `to`? What nobody here knows is not judged. */
export const mayName = (rows: readonly Row[], from: string, to: string): boolean => {
  const of = (id: string) => readByAll(rows.find((l) => l.libraryId === id));
  return from === to || of(from) !== true || of(to) !== false;
};
