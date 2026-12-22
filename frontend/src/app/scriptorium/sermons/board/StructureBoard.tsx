/**
 * THE BOARD OF A STRUCTURE (2026-12-23): each sermon an island around the theme of the whole, the picture as faded background,
 * companions as cards around the day, strands as a dimension. Stub until built.
 */

import type { MediaRef } from '../../../cogita/schema';
import type { SermonLook } from '../sermonModel';
import type { WorkModel } from '../../work/workModel';

export function StructureBoard(_props: { model: WorkModel; look: SermonLook; author: boolean; hrefOf: (textId: string) => string; openFile?: (ref: MediaRef) => Promise<string | null> }) {
  return null;
}
