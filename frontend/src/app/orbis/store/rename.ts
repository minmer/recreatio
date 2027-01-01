/**
 * ORBIS — RENAMING A WORLD BY HAND, without the screen: the world's title (the language that is shown; the others stay) and the sealed name
 * of its collection, which the lists show. The second step may fail alone; then it is said and can be done once more.
 */

import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { renameLibrary } from '../../library/library';
import { renamedWords, wordsOf } from '../ui/wordsOf';
import type { Layer } from './layer';
import { renameWorld } from './save';

export type Renamed =
  | { readonly kind: 'done'; readonly layer: Layer; readonly listsToo: boolean }
  | { readonly kind: 'failed'; readonly message: string };

export async function renameNow(layer: Layer, ring: Ring, typed: string, shown: string): Promise<Renamed> {
  const name = typed.trim();
  if (name === '') return { kind: 'failed', message: t('orbisAuthor.name.empty') };
  const { title, language } = layer.world.data;
  let done = layer;
  /* The same name once more only brings the lists up to date. */
  if (wordsOf(title, shown, language) !== name) {
    const saved = await renameWorld(layer, renamedWords(title, shown, language, name));
    if (!saved.ok) return { kind: 'failed', message: saved.message };
    done = saved.layer;
  }
  try { await renameLibrary(ring, { libraryId: done.library, areaId: done.access.areaId }, name); } catch { return { kind: 'done', layer: done, listsToo: false }; }
  return { kind: 'done', layer: done, listsToo: true };
}
