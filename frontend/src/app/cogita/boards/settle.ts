/**
 * THE AUTHOR'S ANSWER TO WHAT WAITS IN A BASE (2026-12-27) — pure: which entries are written and which go, in one save.
 *
 * <code>
 *   yes                a card, an issue, a board becomes an ordinary entry; the proposal goes. With other words: those are accepted
 *   no                 the proposal stays as a refused one (`no`): it is shown nowhere, and the same file does not bring it back
 *   a board, yes       written with what rests on accepted cards only; the rest waits in the proposal (`ok`) and comes in by itself with
 *                      the last card. Nothing sensible left: the board waits as a whole
 * </code>
 * So no word of an unaccepted card stands in an accepted board, also not as the label of an element within a child (`inside`).
 */

import type { Entry, SaveInput } from '../../library/libraryStore';
import type { EntryData } from '../../library/libraryKinds';
import { isObject, trimmed as str } from '../../core/jsonKit';
import { boardWithout } from './boardCheck';
import { goneFrom } from './boardModel';
import { overlay, PROPOSAL, readProposal } from './proposal';

export interface BoardAnswer { readonly yes: boolean; /** Fields the author wrote over the proposed ones. */ readonly words?: EntryData }
export interface Settled { readonly save: SaveInput[]; readonly remove: string[] }

const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isObject) : []);
const plain = (d: unknown): string => JSON.stringify(d);

export function settle(all: readonly Entry[], answers: ReadonlyMap<string, BoardAnswer>): Settled {
  const own = new Map(all.filter((e) => e.kind !== PROPOSAL).map((e) => [e.id, e]));
  const waiting = overlay(all).pending;
  const said = new Map([...waiting].map(([id, row]) => { const p = readProposal(row.data)!; const words = answers.get(id)?.words; return [id, words === undefined ? p : { ...p, data: { ...p.data, ...words } }] as const; }));
  const no = new Set([...said.keys()].filter((id) => answers.get(id)?.yes === false));
  /* a no to new words over accepted ones leaves the accepted ones, so nothing goes from the boards */
  const goes = new Set([...no].filter((id) => !own.has(id)));
  const save: SaveInput[] = [];
  const remove: string[] = [];
  const there = new Set(own.keys());
  const into = (id: string, kind: string, data: EntryData): void => { const had = own.get(id); save.push({ id, kind: had?.kind ?? kind, ...(had?.key === undefined ? {} : { key: had.key }), data }); };

  for (const id of no) { const row = waiting.get(id)!; save.push({ id: row.id, kind: PROPOSAL, data: { ...row.data, no: true } }); }
  for (const [id, p] of said) if (p.as !== 'board' && answers.get(id)?.yes === true) { there.add(id); into(id, p.as, p.data); remove.push(waiting.get(id)!.id); }

  /* what still waits, and what the author does not want: neither may stand on an accepted board */
  const closed = (id: string): boolean => !there.has(id) && said.has(id);
  const dataOf = (id: string): EntryData | undefined => said.get(id)?.data ?? own.get(id)?.data;
  const left = (data: EntryData, out: (id: string) => boolean): EntryData => {
    const refs = [...rows(data.items).flatMap((x) => [str(x.card), str(x.board)]), ...(Array.isArray(data.about) ? data.about.filter((x): x is string => typeof x === 'string') : [])];
    const inner = (board: string): ReadonlySet<string> => new Set(rows(dataOf(board)?.items).filter((x) => out(str(x.card)) || out(str(x.board))).map((x) => str(x.id)));
    return boardWithout(data, new Set(refs.filter((r) => r !== '' && out(r))), inner) ?? data;
  };
  const ends = (data: EntryData): string[] => [...rows(data.items).flatMap((x) => [str(x.id), ...rows((x.inside as Record<string, unknown> | undefined)?.items).map((i) => `${str(x.id)}/${str(i.id) || str(i.of)}`)]), ...rows(data.links).map((l) => str(l.id))];
  /* what left with a card the author does not want: its names stay known (`goneFrom`) */
  const without = (data: EntryData): EntryData => { const next = left(data, (x) => goes.has(x)); if (next === data) return data; const has = new Set(ends(next)); return { ...next, _out: [...new Set([...goneFrom(data), ...ends(data).filter((x) => !has.has(x))])] }; };
  if (goes.size > 0) for (const [id, p] of said) if (p.as === 'board' && !no.has(id)) said.set(id, { ...p, data: without(p.data) });
  const wanted = [...said].filter(([id, p]) => p.as === 'board' && !no.has(id) && (answers.get(id)?.yes === true || p.ok === true));
  const asked = new Set(wanted.map(([id]) => id));
  for (const [id, p] of said) if (p.as === 'board' && !no.has(id) && !asked.has(id) && plain(p.data) !== plain(readProposal(waiting.get(id)!.data)!.data)) save.push({ id: waiting.get(id)!.id, kind: PROPOSAL, data: { ...waiting.get(id)!.data, data: p.data } });
  for (let more = true; more;) {
    more = false;
    for (const [id, p] of wanted) if (!there.has(id) && (rows(p.data.items).length === 0 || rows(left(p.data, (x) => x !== id && closed(x)).items).length > 0)) { there.add(id); more = true; }
  }
  for (const [id, p] of wanted) {
    const row = waiting.get(id)!;
    const now = left(p.data, closed);
    const rest = p.data;
    const open = plain(now) !== plain(rest);
    if (there.has(id) && plain(own.get(id)?.data) !== plain(now)) into(id, 'board', now);
    if (!open && there.has(id)) remove.push(row.id);
    else if (p.ok !== true || plain(rest) !== plain(readProposal(row.data)!.data)) save.push({ id: row.id, kind: PROPOSAL, data: { ...row.data, data: rest, ok: true } });
  }
  return { save, remove };
}

/** Everything that waits, answered with yes, but for what must be asked one by one (`ask`). */
export const yesTo = (ids: readonly string[]): Map<string, BoardAnswer> => new Map(ids.map((id) => [id, { yes: true }]));
