/** A new page as a draft: a free address, and nobody else sees it until its author publishes it (documentation/recreatio/DECISIONS.md R13). */

import { ensurePrivateArea } from '../../calendar/agenda';
import { t } from '../../core/i18n';
import { keysFor } from '../../core/ringOf';
import { WorkspaceError, type Who } from '../../core/session';
import { selfOf } from '../../roles/roles';
import { setPageAreas } from '../../workspace/desk';
import { areasNow } from '../../workspace/viewData';

/** The first free address below a page. */
export function freePath(base: string, word: string, taken: readonly string[]): string {
  const at = base === '' ? '' : `${base}/`;
  const has = new Set(taken.map((p) => p.toLowerCase()));
  for (let n = 1; ; n += 1) {
    const path = `${at}${word}${n === 1 ? '' : `-${n}`}`;
    if (!has.has(path.toLowerCase())) return path;
  }
}

/** Only for the account: a page limited to its private area. */
export async function onlyMe(path: string, who: Who): Promise<void> {
  const { ring, graph } = await keysFor(who);
  const me = selfOf(graph);
  if (ring === null || me === null) throw new WorkspaceError(t('pageDocEdit.needKeys'));
  await setPageAreas(path, [await ensurePrivateArea(ring, me, await areasNow())]);
}
