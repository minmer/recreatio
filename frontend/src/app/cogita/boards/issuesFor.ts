/** The questions of the bases some texts point into, for a list that shows them without opening a board (loaded when it is needed). */

import { isUuid } from '../../library/library';
import { CogitaLibrary } from '../store';
import { basesOf } from './bases';
import { boardWorld } from './boardWorld';

export interface NamedIssue { readonly id: string; readonly library: string; readonly name: string; readonly aliases: readonly string[] }

export async function issuesFor(ids: readonly string[]): Promise<NamedIssue[]> {
  const stores = await basesOf(ids.filter(isUuid));
  return stores.flatMap((s) => {
    const lib = new CogitaLibrary(s, false);
    return [...boardWorld(lib).issues.values()].filter((i) => lib.isOwn(i.id) && i.mark !== 'new').map((i) => ({ id: i.id, library: s.libraryId, name: i.name, aliases: i.aliases }));
  });
}
