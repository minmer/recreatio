/**
 * ONE HOME, AND FEW BOARDS (2026-12-28) — what an import advises about the boards of a sermon; all of it warnings, the import works.
 *
 * <code>
 *   mains         more than one main board: the first counts
 *   noMain        passages point at boards, but the text names none
 *   unreachable   a board that cannot be reached from the main board through its children, each by name
 *   boardsMany    more than six boards in one sermon
 *   changesMany   the passages ask for a change of board more often than every 40 seconds
 *   shortStay     a board beneath the main one on which the sermon stays less than 8 seconds
 * </code>
 */

import { t } from '../../../core/i18n';
import type { EntryData } from '../../../library/libraryKinds';
import type { Board } from '../../../cogita/boards/boardModel';
import type { PassageLook } from './passageCheck';
import { boardsOfText, passagesOf } from './passages';
import { flatHomes, holds } from './walk';

export const BOARDS_MAX = 6;
export const CHANGE_EVERY = 40;
export const STAY_MIN = 8;
const NAMED = 12;

const say = (key: string, title: string, v: Record<string, string | number> = {}): string => t(`sermonPassages.check.${key}`, { title, ...v });
const quoted = (names: readonly string[]): string => names.map((n) => `“${n}”`).join(', ');

/** The boards the text names itself, the main one first; `undefined` where nobody can look into them. */
function named(text: EntryData | undefined, look: PassageLook) {
  const at = look.view;
  if (at === undefined) return undefined;
  const list = boardsOfText(text ?? {}).map((b) => ({ ...b, board: look.idOf(b.board) })).filter((b) => at(b.board) !== undefined);
  return { at, list, home: (list.find((b) => b.role === 'main') ?? list[0])?.board };
}

/** Of the text alone. */
export function mainProblems(title: string, text: EntryData, look: PassageLook): string[] {
  const n = named(text, look);
  const mains = n === undefined ? [] : [...new Set(n.list.filter((b) => b.role === 'main').map((b) => b.board))];
  return mains.length < 2 ? [] : [say('mains', title, { list: quoted(mains.map((id) => n!.at(id)!.name || id)), first: n!.at(mains[0]!)!.name || mains[0]! })];
}

/** Of a delivery with its passages. */
export function homeProblems(title: string, delivery: EntryData, text: EntryData | undefined, look: PassageLook, length: number | null): string[] {
  const n = named(text, look);
  if (n === undefined) return [];
  const passages = passagesOf(delivery).map((p) => ({ ...p, on: p.on.map((o) => look.idOf(o.board)).filter((b) => n.at(b) !== undefined) })).filter((p) => p.on.length > 0);
  if (passages.length === 0) return [];
  const out: string[] = [];
  const see = (id: string): Board | undefined => n.at(id);
  const nameOf = (id: string): string => see(id)?.name || id;
  /* a block stands on its parent: no board of its own */
  const flat = flatHomes([...n.list.map((b) => b.board), ...passages.flatMap((p) => p.on)], see);
  const on = (id: string): string => flat.get(id) ?? id;

  const used = [...new Set([...n.list.map((b) => b.board), ...passages.flatMap((p) => p.on)].map(on))];
  if (n.home === undefined) out.push(say('noMain', title));
  else for (const id of used.filter((b) => b !== n.home && !holds(n.home!, b, see)).slice(0, NAMED)) out.push(say('unreachable', title, { board: nameOf(id), main: nameOf(n.home) }));
  if (used.length > BOARDS_MAX) out.push(say('boardsMany', title, { count: used.length, max: BOARDS_MAX }));

  /* where the passages want to be, one stretch after another */
  const stretches: { readonly board: string; readonly from: number; to: number }[] = [];
  for (const p of passages) {
    const last = stretches[stretches.length - 1];
    const boards = p.on.map(on);
    if (last !== undefined && boards.includes(last.board)) last.to = Math.max(last.to, p.to); else { if (last !== undefined) last.to = Math.max(last.to, p.from); stretches.push({ board: boards[0]!, from: p.from, to: p.to }); }
  }
  const whole = length ?? passages[passages.length - 1]!.to - passages[0]!.from;
  const changes = stretches.length - 1;
  if (changes > 1 && changes > whole / CHANGE_EVERY) out.push(say('changesMany', title, { count: changes, every: Math.max(1, Math.round(whole / changes)), least: CHANGE_EVERY }));
  const stay = new Map<string, number>();
  for (const s of stretches) stay.set(s.board, (stay.get(s.board) ?? 0) + s.to - s.from);
  /* the home is where everything begins: nothing before it could be marked instead */
  const short = [...stay].filter(([id, s]) => id !== n.home && s < STAY_MIN);
  if (short.length > 0) out.push(say('shortStay', title, { list: short.slice(0, NAMED).map(([id, s]) => `“${nameOf(id)}” (${Math.round(s)} s)`).join(', '), least: STAY_MIN }));
  return out;
}
