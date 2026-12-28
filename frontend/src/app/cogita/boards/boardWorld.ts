/**
 * THE BOARDS OF A BASE, READY TO BE SHOWN (2026-12-27): boards, cards and issues with their words, and who stands where. Made once per
 * state of the base; the base says by its kinds (`KindDef.boards`) what a card and what an issue is, no name of a kind stands in the code.
 */

import { trimmed as str } from '../../core/jsonKit';
import type { SchemeMark } from '../../pages/motion/scene/scheme/scheme';
import type { TemplateBook } from '../../pages/motion/scene/scheme/templates';
import { fieldsOf, labelOf, valuesOf, type Entity, type Lookup } from '../schema';
import type { CogitaLibrary } from '../store';
import { boardsOf, type Board } from './boardModel';
import type { BoardLookup, CardWords } from './boardScheme';
import { proposedState } from './proposal';

export interface CardInfo extends CardWords {
  readonly id: string;
  readonly explains: string;
  /** For an example or a picture: the statement behind it. */
  readonly stands: string;
  readonly gap: boolean;
}
export interface IssueInfo {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly explains: string;
  /** The larger issues it belongs to; several are normal. */
  readonly within: readonly string[];
  /** Where one can learn it: towers of this base or of another world, as they are written. */
  readonly learn: readonly string[];
  readonly mark?: SchemeMark;
}
export interface Stand { readonly board: string; readonly item: string }
export interface BoardWorld extends BoardLookup {
  readonly boards: ReadonlyMap<string, Board>;
  readonly book: TemplateBook;
  readonly issues: ReadonlyMap<string, IssueInfo>;
  readonly card: (id: string) => CardInfo | undefined;
  /** On which boards a card (or a board) stands. */
  readonly standsOn: (id: string) => readonly Stand[];
  readonly boardsAbout: (issue: string) => readonly Board[];
  readonly smaller: (issue: string) => readonly IssueInfo[];
  /** Every entry of a kind for cards, and what else stands on a board. */
  readonly cards: () => readonly string[];
}

/** The words of a field, one per value: a list gives its lines, a choice its label, a reference the token as it is written. */
export function fieldWords(e: Entity, key: string | undefined, look: Pick<Lookup, 'kind'>): string[] {
  const f = key === undefined ? undefined : fieldsOf(e, look).find((x) => x.key === key);
  if (f === undefined) return [];
  const raw = e.data[f.key];
  if (Array.isArray(raw) && raw.every((x) => typeof x === 'string')) return raw.map((x) => x.trim()).filter((x) => x !== '');
  return valuesOf(e, f).flatMap((v) => (typeof v.value !== 'string' || v.value.trim() === '' ? [] : [f.type === 'choice' ? f.options?.find((o) => o.value === v.value)?.label ?? v.value : v.value.trim()]));
}

const made = new WeakMap<CogitaLibrary, { readonly at: number; readonly world: BoardWorld }>();

export function boardWorld(lib: CogitaLibrary): BoardWorld {
  const had = made.get(lib);
  if (had !== undefined && had.at === lib.revision) return had.world;
  const world = build(lib);
  made.set(lib, { at: lib.revision, world });
  return world;
}

/** Whether a base has anything of this at all (its entrance is shown only then). */
export const hasBoards = (lib: CogitaLibrary): boolean => lib.docs('board').length > 0 || lib.kinds.some((k) => k.boards !== undefined);

function build(lib: CogitaLibrary): BoardWorld {
  const { boards, book } = boardsOf(lib.docs('board'));
  const stateOf = (id: string): SchemeMark | undefined => proposedState(lib.entry(id)?.data) ?? undefined;
  const cards = new Map<string, CardInfo | undefined>();
  const card = (id: string): CardInfo | undefined => {
    if (cards.has(id)) return cards.get(id);
    const e = lib.entity(id);
    let info: CardInfo | undefined;
    if (e !== undefined) {
      const b = lib.kind(e.kinds[0] ?? '')?.boards;
      const gap = b?.role !== undefined && b.gap !== undefined && str(e.data[b.role]) === b.gap;
      const mark = gap ? 'gap' as const : stateOf(id);
      const source = fieldWords(e, b?.source, lib.look)[0];
      const role = gap ? undefined : fieldWords(e, b?.role, lib.look)[0];
      info = { id, text: labelOf(e, lib.look), explains: fieldWords(e, b?.explains, lib.look).join('\n\n'), stands: fieldWords(e, b?.stands, lib.look)[0] ?? '', gap, ...(source === undefined ? {} : { source }), ...(role === undefined ? {} : { role }), ...(mark === undefined ? {} : { mark }) };
    }
    cards.set(id, info);
    return info;
  };
  const issues = new Map<string, IssueInfo>();
  const own: string[] = [];
  for (const e of lib.entities()) {
    const as = lib.forBoards(e.kinds);
    if (as === 'card') own.push(e.id);
    if (as !== 'issue') continue;
    const b = lib.kind(e.kinds[0]!)!.boards!;
    const mark = stateOf(e.id);
    issues.set(e.id, {
      id: e.id, name: labelOf(e, lib.look), aliases: fieldWords(e, b.aliases, lib.look), explains: fieldWords(e, b.explains, lib.look).join('\n\n'), learn: fieldWords(e, b.learn, lib.look),
      within: fieldsOf(e, lib.look).filter((f) => f.structure !== undefined).flatMap((f) => fieldWords(e, f.key, lib.look)), ...(mark === undefined ? {} : { mark })
    });
  }
  const stands = new Map<string, Stand[]>();
  const about = new Map<string, Board[]>();
  const put = <V,>(map: Map<string, V[]>, key: string, v: V) => { const l = map.get(key); if (l === undefined) map.set(key, [v]); else l.push(v); };
  for (const b of boards.values()) {
    for (const x of b.items) { const id = x.card ?? x.board; if (id !== undefined) put(stands, id, { board: b.id, item: x.id }); }
    for (const a of new Set(b.about)) put(about, a, b);
  }
  for (const list of about.values()) list.sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));
  const smaller = new Map<string, IssueInfo[]>();
  for (const i of issues.values()) for (const up of new Set(i.within)) put(smaller, up, i);
  const used = [...new Set([...boards.values()].flatMap((b) => b.items.flatMap((x) => (x.card === undefined ? [] : [x.card]))))];
  return {
    boards, book, issues, card, board: (id) => boards.get(id), markOf: stateOf, standsOn: (id) => stands.get(id) ?? [], boardsAbout: (id) => about.get(id) ?? [], smaller: (id) => smaller.get(id) ?? [],
    cards: () => [...new Set([...own, ...used])]
  };
}
