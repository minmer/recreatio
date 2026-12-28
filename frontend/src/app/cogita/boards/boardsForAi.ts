/**
 * WHAT AN ASSISTANT READS OF THE CARDS AND ISSUES OF A BASE (2026-12-27; MCP `get_boards`, `AiMcp.Boards.cs`): the short lines from which the
 * whole map can be seen before anything new is hung on it. The boards themselves stand in the course of the snapshot (`setup.course.boards`)
 * in the form of the import; here only their ids and states. Where something was said, the service finds in the sermons (`passagesForAi.ts`).
 */

import { isObject, trimmed as str } from '../../core/jsonKit';
import { nameIn } from '../json';
import { fieldsOf, type Entity } from '../schema';
import type { CogitaLibrary } from '../store';
import { readBoard } from './boardModel';
import { fieldWords } from './boardWorld';
import { proposedState } from './proposal';
import { isTemplateRow } from '../../pages/motion/scene/scheme/templates';

type Row = Readonly<Record<string, unknown>>;
export interface BoardsForAi { readonly issues: readonly Row[]; readonly cards: readonly Row[]; readonly boards: readonly Row[] }

const said = (row: Record<string, unknown>): Row => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)));

export function boardsForAi(lib: CogitaLibrary): BoardsForAi | undefined {
  const docs = lib.docs('board');
  const own = lib.entities().filter((e) => lib.forBoards(e.kinds) !== null);
  if (docs.length === 0 && own.length === 0) return undefined;
  const named = nameIn(lib);
  const name = (id: string): string => { const n = named(id); return n === id ? id : `@${n}`; };
  const words = (e: Entity, key: string | undefined): string[] => { const ref = fieldsOf(e, lib.look).find((x) => x.key === key)?.type === 'ref'; return fieldWords(e, key, lib.look).map((v) => (ref ? name(v) : v)); };
  const state = (id: string): string | undefined => proposedState(lib.entry(id)?.data) === null ? undefined : 'waits';
  const boards = docs.filter((d) => !isTemplateRow(d.data)).map((d) => ({ d, board: readBoard(d.id, d.data) }));
  const used = new Set(boards.flatMap((b) => b.board.items.flatMap((i) => (i.card === undefined ? [] : [i.card]))));
  const rowOf = (e: Entity): Row => {
    const role = lib.kind(e.kinds[0] ?? '')?.boards;
    const raw = role?.role === undefined ? '' : str(e.data[role.role]);
    const up = role?.as === 'issue' ? fieldsOf(e, lib.look).filter((f) => f.structure !== undefined).flatMap((f) => words(e, f.key)) : [];
    return said({
      id: e.id, ref: name(e.id), name: lib.label(e), role: words(e, role?.role)[0], gap: role?.gap !== undefined && raw === role.gap ? true : undefined, kind: role === undefined ? lib.kind(e.kinds[0] ?? '')?.name : undefined,
      says: words(e, role?.explains).join(' ').slice(0, 400), stands: words(e, role?.stands)[0], source: words(e, role?.source)[0], aliases: words(e, role?.aliases), within: up, learn: words(e, role?.learn), state: state(e.id)
    });
  };
  const cards = [...own.filter((e) => lib.forBoards(e.kinds) === 'card'), ...[...used].map((id) => lib.entity(id)).filter((e): e is Entity => e !== undefined && lib.forBoards(e.kinds) === null)];
  return {
    issues: own.filter((e) => lib.forBoards(e.kinds) === 'issue').map(rowOf), cards: cards.map(rowOf),
    boards: boards.map(({ d }) => said({ id: d.id, ref: name(d.id), state: isObject(d.data) ? state(d.id) : undefined }))
  };
}
