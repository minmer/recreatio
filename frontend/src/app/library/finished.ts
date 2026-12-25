/**
 * 2026-12-25 — FINISHED OR BEING BUILT, one function for every view, MCP and the import preview (common goal, package 3).
 *
 * <code>
 *   text      status "final" — or it has a delivery and its status is not idea / draft / revision
 *   project   status "done" — or projectType "index" (an entrance is never "being written")
 *   node      its project is finished — or status "done"
 *   delivery  always
 *   work, quote, person, music, Liturgia   always — unless a work's own `status` says otherwise
 *   anything with `revises`   never: a draft of a new version stands in the workshop until „Gotowe" writes it over the original
 * </code>
 *
 * A draft with `revises` is also never offered as the target of a link (`isRevisionDraft`): the original keeps its id, its
 * name and its links, and the draft goes away when it is written over it.
 *
 * Pure — `scripts/app-archive-data-check.mjs`.
 */

import { ids, str, type EntryData, type LibEntry, type Lookup } from './libraryKinds';

/** The field of a draft that will take the place of an older entry of the same kind (text, node, project, work). */
export const REVISES = 'revises';
export const REVISING_KINDS: ReadonlySet<string> = new Set(['text', 'node', 'project', 'work']);

/** Is this a draft of a new version („Nowa wersja")? */
export const isRevisionDraft = (entry: { readonly kind: string; readonly data: EntryData }): boolean =>
  REVISING_KINDS.has(entry.kind) && str(entry.data, REVISES).trim() !== '';

const UNFINISHED_TEXT: ReadonlySet<string> = new Set(['idea', 'draft', 'revision']);

/** The two words assistants read (MCP `state`). */
export type FinishedState = 'finished' | 'building';

/**
 * Is it finished? `look.backlinks` gives the deliveries of a text; without it (`delivered` given instead) the caller says which
 * texts have one — `finishedIn` does that once for a whole store.
 */
export function isFinished(entry: LibEntry, look: Pick<Lookup, 'get'> & Partial<Pick<Lookup, 'backlinks'>>, delivered?: ReadonlySet<string>): boolean {
  if (isRevisionDraft(entry)) return false;
  const status = str(entry.data, 'status');
  switch (entry.kind) {
    case 'text': {
      if (status === 'final') return true;
      if (UNFINISHED_TEXT.has(status)) return false;
      return delivered !== undefined ? delivered.has(entry.id)
        : (look.backlinks?.(entry.id) ?? []).some((d) => d.kind === 'delivery' && ids(d.data, 'texts').includes(entry.id));
    }
    case 'project':
      return status === 'done' || str(entry.data, 'projectType') === 'index';
    case 'node': {
      if (status === 'done') return true;
      const project = look.get(ids(entry.data, 'project')[0] ?? '');
      return project !== undefined && project.kind === 'project' && isFinished(project, look, delivered);
    }
    case 'work':
      return status === '' || status === 'final';
    case 'delivery':
      return true;
    default:
      return true;
  }
}

/** For many entries at once: the deliveries are counted once. */
export function finishedIn(look: Pick<Lookup, 'get'> & { all(): readonly LibEntry[] }): (entry: LibEntry) => boolean {
  const delivered = new Set<string>();
  for (const e of look.all()) if (e.kind === 'delivery') for (const id of ids(e.data, 'texts')) delivered.add(id);
  return (entry) => isFinished(entry, look, delivered);
}

export const finishedState = (finished: boolean): FinishedState => (finished ? 'finished' : 'building');
