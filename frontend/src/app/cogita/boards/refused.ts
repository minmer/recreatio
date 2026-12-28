/**
 * A CARD, AN ISSUE OR A BOARD THE AUTHOR DID NOT WANT IS NOT ASKED AGAIN (2026-12-27): its row leaves the document before the import is
 * planned, and with it the items that stood on it. By its lasting name: whoever has a better thought gives it a name of its own.
 * `joined`: the same as another entry by now (`join.ts`) — only its row leaves, what names it finds the other one.
 */

import { isObject, trimmed as str } from '../../core/jsonKit';
import { boardWithout } from './boardCheck';

const nameOf = (v: unknown): string => str(v).replace(/^@/, '').toLowerCase();

export function withoutRefused(refused: ReadonlySet<string>, doc: Record<string, unknown>, joined: ReadonlySet<string> = new Set()): { readonly doc: Record<string, unknown>; readonly left: readonly string[] } {
  if (refused.size + joined.size === 0) return { doc, left: [] };
  const left: string[] = [];
  const stays = (row: unknown): boolean => { const name = isObject(row) ? nameOf(row.ref ?? row.key) : ''; const out = name !== '' && (refused.has(name) || joined.has(name)); if (out) left.push(`@${name}`); return !out; };
  const lists = { ...(Array.isArray(doc.entities) ? { entities: doc.entities.filter(stays) } : {}), ...(Array.isArray(doc.boards) ? { boards: doc.boards.filter(stays) } : {}) };
  /* the elements of a child that stand on a refused card: its parents show them no more */
  const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
  const cut = new Map(rows(doc.boards).map((b) => [nameOf(b.ref ?? b.key), new Set(rows(b.items).filter((x) => refused.has(nameOf(x.card)) || refused.has(nameOf(x.board))).map((x) => str(x.id)))]));
  const none: ReadonlySet<string> = new Set();
  const boards = lists.boards?.map((b) => {
    if (!isObject(b)) return b;
    const named = [...(Array.isArray(b.items) ? b.items.filter(isObject).flatMap((x) => [x.card, x.board]) : []), ...(Array.isArray(b.about) ? b.about : [])].filter((x): x is string => typeof x === 'string' && refused.has(nameOf(x)));
    return boardWithout(b, new Set(named), (child) => cut.get(nameOf(child)) ?? none) ?? b;
  });
  return { doc: { ...doc, ...lists, ...(boards === undefined ? {} : { boards }) }, left };
}
