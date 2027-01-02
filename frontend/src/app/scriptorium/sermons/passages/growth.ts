/**
 * A BOARD GROWS WITH THE SERMON (pure, 2027-01-02; documentation/SCRIPTORIUM.md "A sermon walks through its boards") — the passages as the
 * steps of a list, for one board; what is there at a step then says `scene/scheme/standing.ts`, which knows nothing of sermons.
 *
 * <code>
 *   shown    a passage shows what it speaks of, wherever that stands: itself, in a small picture of its board, or the thing that leads to it
 *   hidden   only exactly the thing the passage names, on its own board and in a small picture of this board: the same card elsewhere stays
 *   advice   of an import (`hideProblems`): hidden and soon spoken of again, hidden though it carries the board, more hidden than stays
 * </code>
 */

import { t } from '../../../core/i18n';
import type { Board } from '../../../cogita/boards/boardModel';
import { shownOf } from '../../../cogita/boards/boardScheme';
import type { ShowStep } from '../../../pages/motion/scene/scheme/showStep';
import type { PassageOn, SaidPassage } from './passages';
import { whereOn } from './walk';

type Look = (id: string) => Board | undefined;

/** The ids under which exactly this thing stands on a board. */
export function exactlyOn(shown: string, target: PassageOn, look: Look): string[] {
  const here = look(shown);
  if (here === undefined || target.item === '') return [];
  if (shown === target.board) return whereOn(shown, target, look);
  const child = look(target.board);
  return child === undefined ? [] : here.items.flatMap((x) => (x.board !== target.board ? [] : shownOf(here, x, child).filter((s) => s.of === target.item).map((s) => `${x.id}/${s.id}`)));
}

/** What each passage does to this board: the number of a step is the number of its passage. */
export function growthOf(board: string, passages: readonly SaidPassage[], look: Look): ShowStep[] {
  const here = look(board);
  if (here === undefined) return passages.map(() => ({}));
  const linksOf = (l: { readonly board: string; readonly link: string }): string[] => (l.board === board ? [`l:${l.link}`] : here.items.filter((x) => x.board === l.board && x.inside?.links.some((k) => k.id === l.link) === true).map((x) => `l:${x.id}/${l.link}`));
  return passages.map((p) => {
    const show = [...p.on.flatMap((o) => whereOn(board, o, look)), ...p.links.flatMap(linksOf)];
    const back = (p.back ?? []).flatMap((o) => exactlyOn(board, o, look)); const hide = (p.hide ?? []).flatMap((o) => exactlyOn(board, o, look));
    return { ...(show.length === 0 ? {} : { show }), ...(back.length === 0 ? {} : { back }), ...(hide.length === 0 ? {} : { hide }) };
  });
}

/** So soon after it was hidden a thing should not be needed again (seconds). */
export const SOON = 45;
const NAMED = 6;

/** What an import says about hiding; all of it advice. `passages` with the ids of the boards. */
export function hideProblems(title: string, passages: readonly SaidPassage[], look: Look): string[] {
  const out: string[] = [];
  const say = (key: string, v: Record<string, string | number>): void => { out.push(t(`sermonPassages.check.${key}`, { title, ...v })); };
  const boards = [...new Set(passages.flatMap((p) => (p.hide ?? []).map((o) => o.board)))];
  for (const id of boards) {
    const board = look(id);
    if (board === undefined) continue;
    const steps = growthOf(id, passages, look);
    const names = (ids: readonly string[]): string => ids.slice(0, NAMED).map((x) => `"${x}"`).join(', ');
    const soon = new Set<string>(); const gone = new Set<string>();
    steps.forEach((s, i) => {
      for (const x of s.show ?? []) gone.delete(x);
      for (const x of s.hide ?? []) { gone.add(x); const again = steps.findIndex((q, k) => k > i && q.show?.includes(x) === true); if (again > 0 && passages[again]!.from - passages[i]!.from < SOON) soon.add(x); }
    });
    if (soon.size > 0) say('hiddenSoon', { board: board.name, list: names([...soon]), least: SOON });
    const carries = board.items.filter((x) => (x.weight === 'main' || (x.board !== undefined && x.inside?.flat !== true)) && steps.some((s) => s.hide?.includes(x.id) === true)).map((x) => x.id);
    if (carries.length > 0) say('hiddenMain', { board: board.name, list: names(carries) });
    const left = [...gone].filter((x) => board.items.some((i) => i.id === x)).length;
    if (left > board.items.length - left) say('hiddenMost', { board: board.name, count: left, all: board.items.length });
  }
  return out;
}
