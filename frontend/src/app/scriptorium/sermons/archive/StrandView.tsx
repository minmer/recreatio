/**
 * ONE STRAND READ THROUGH (2026-12-23): the sections of one strand of a booklet across all its days, each under its day with the
 * way back to the day. Used in the workspace and in the Lektorium. Stub until built.
 */

import type { Lookup } from '../../../library/libraryKinds';
import type { WorkModel } from '../../work/workModel';

export function StrandView(_props: { model: WorkModel; strand: string; look: Lookup; hrefOf: (textId: string) => string }) {
  return null;
}
