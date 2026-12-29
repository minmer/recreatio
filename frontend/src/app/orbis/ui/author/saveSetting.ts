/**
 * ORBIS — A SETTING OF THE AUTHOR'S PAGE IS SAVED the way of an import: checked by the same plan, saved in one, taken back under "Imports";
 * whoever saved meanwhile is noticed.
 */

import type { T } from '../../../core/i18n';
import type { Ring } from '../../../core/keys';
import { planInto, openWorld, saveChange } from '../../../importPage/orbisFlow';
import { findingWords } from '../../import/findings';
import { ORBIS_PART, ORBIS_VERSION, WORLD_FORMAT } from '../../import/formats';
import type { Stack } from '../../store/openStack';

export interface Told { readonly text: string; readonly wrong: boolean }

/** The document that says it, as an author could write it. */
export const settingDocument = (handle: string, world: object): string =>
  JSON.stringify({ format: WORLD_FORMAT, version: ORBIS_VERSION, part: ORBIS_PART, collection: handle, world });

/** `null`: nothing was to be changed. `reload`: the world is another one now. */
export async function saveSetting(stack: Stack, ring: Ring, world: object, reload: () => void, t: T): Promise<Told | null> {
  const texts = [settingDocument(stack.top.world.data.handle, world)];
  try {
    const plan = await planInto(texts, stack);
    if (plan.errors.length > 0) return { text: plan.errors.map((e) => { const w = findingWords(e, 1, t); return `${w.says} ${w.todo}`; }).join(' '), wrong: true };
    if (plan.change === null) return null;
    const reopen = async () => { const got = await openWorld(ring, stack.top.library); return 'fault' in got ? null : got.stack; };
    const result = await saveChange(stack, plan.change, { reopen, plan: (s) => planInto(texts, s) });
    if (result.kind === 'failed') return { text: `${t(result.untouched ? 'importPage.orbis.nothingChanged' : 'importPage.orbis.unsure')} ${result.message}`, wrong: true };
    reload();
    return { text: t(result.kind === 'saved' ? 'orbisAuthor.shelves.done' : 'orbisAuthor.stale'), wrong: result.kind !== 'saved' };
  } catch (e) { return { text: e instanceof Error ? e.message : String(e), wrong: true }; }
}
