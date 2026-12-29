/**
 * 2026-12-29 — A COPY OF A PAGE IN THE NEW FORM, as a draft only its author sees. The original is never touched: only read.
 *
 * Forms stay the same form (one list of answers); everything else gets its own content (`copyParts`). A sealed page is refused: its files
 * open only with its own key, and its content must not lie open anywhere, not even for a moment.
 */

import { openSubpage } from '../../areas/access';
import { ensurePrivateArea } from '../../calendar/agenda';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { keysFor } from '../../core/ringOf';
import { WorkspaceError, type Who } from '../../core/session';
import { selfOf } from '../../roles/roles';
import { loadDesk, setPageAreas } from '../../workspace/desk';
import { areasNow, invalidate, refreshDesk } from '../../workspace/viewData';
import { adoptMenuOf, loadMenu } from '../menu';
import { loadPage, savePage, savePageLogic, savePageLook, savePageSubject, saveParts, toDraft, type DraftPart } from '../page';
import { NO_LOOK, readLook, writeLook } from '../slides/slideLook';
import { copyParts, docOrder, PERSONAL } from './docModel';

/** The first free address below a page. */
export function freePath(base: string, word: string, taken: readonly string[]): string {
  const at = base === '' ? '' : `${base}/`;
  const has = new Set(taken.map((p) => p.toLowerCase()));
  for (let n = 1; ; n += 1) {
    const path = `${at}${word}${n === 1 ? '' : `-${n}`}`;
    if (!has.has(path.toLowerCase())) return path;
  }
}

/** The map of the page (what is shown when) names parts by their id: the same map over the new ids. */
export function logicFor(logic: string | null | undefined, from: readonly DraftPart[], to: readonly DraftPart[]): string | null {
  if (logic == null) return null;
  return from.reduce((text, one, i) => (to[i] === undefined ? text : text.split(one.id).join(to[i].id)), logic);
}

/** Only for the account: a page limited to its private area. */
export async function onlyMe(path: string, who: Who): Promise<void> {
  const { ring, graph } = await keysFor(who);
  const me = selfOf(graph);
  if (ring === null || me === null) throw new WorkspaceError(t('pageDocEdit.needKeys'));
  await setPageAreas(path, [await ensurePrivateArea(ring, me, await areasNow())]);
}

/** What of a page goes into a copy. `reads`: the groups this account reads (small letters). */
export const copied = (parts: readonly DraftPart[], reads: ReadonlySet<string>): DraftPart[] =>
  parts.filter((p) => p.kind !== 'blocked' && !PERSONAL.has(p.kind) && (p.audienceAreaId == null || reads.has(p.audienceAreaId.toLowerCase())));

/** `word`: the last step of the address of the copy; taken already, it gets a number (`freePath`). */
export async function copyAsDocument(path: string, who: Who, word = t('pageDocEdit.copy.slug')): Promise<{ readonly path: string; readonly left: number }> {
  const [page, desk] = await Promise.all([loadPage(path), loadDesk()]);
  if (page.seal != null || page.locked === true) throw new WorkspaceError(t('pageDocEdit.copy.sealed'));
  const card = desk.pages.find((p) => p.path === path);
  if (card === undefined) throw new WorkspaceError(t('pageDocEdit.copy.notYours'));

  /*
   * Parts for the people of a group this account does not read could not be written, and must not lie open instead: they stay behind.
   * Asked before the address is made, so that no empty copy is left.
   */
  const mine = new Set((await areasNow()).filter((a) => a.myLevel !== null).map((a) => a.areaId.toLowerCase()));
  const all = docOrder(page.parts.map(toDraft));
  const from = copied(all, mine);

  const to = freePath(path, word, desk.pages.map((p) => p.path));
  await openSubpage(to, card.roleId);
  /* First closed, then written. */
  await onlyMe(to, who);

  const parts = copyParts(from, newId);
  const look = readLook(page.theme);
  await savePage(to, { title: page.title ?? path, lead: page.lead });
  await saveParts(to, parts);
  const kept = { ...(look.style === undefined ? {} : { style: look.style }), ...(look.lang === undefined ? {} : { lang: look.lang }) };
  if (Object.keys(kept).length > 0) await savePageLook(to, { mode: 'page', theme: writeLook({ ...NO_LOOK, ...kept }) });
  if (page.subject != null) await savePageSubject(to, page.subject);
  const logic = logicFor(page.logic, from, parts);
  if (logic !== null) await savePageLogic(to, logic);
  const menu = await loadMenu(path).catch(() => null);
  const menuFrom = (menu?.items ?? []).length > 0 ? path : menu?.uses?.from;
  if (menuFrom !== undefined) await adoptMenuOf(to, menuFrom).catch(() => undefined);
  invalidate();
  refreshDesk();
  return { path: to, left: all.length - from.length };
}
