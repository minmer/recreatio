/**
 * FOOTNOTES — WHICH KIND OF COPY SOMEBODY HAD: printed pages, an electronic book without pages, a website, a recording. It is said at the source text
 * (`edition.copy`) and, for readers who may not open the text, at the description of the work (`copy`); not said, the footnote is what it was.
 */
import { str, type LibEntry, type Lookup } from '../libraryKinds';
import { readCopyKind, withoutDevice, type CopyKind } from './copyKinds';
import { isObject } from '../../core/jsonKit';

export function copyKind(work: LibEntry, look: Lookup): CopyKind | undefined {
  const said = readCopyKind(work.data.copy);
  if (said !== undefined) return said;
  for (const e of look.texts?.(work.id) ?? []) { const k = e.kind === 'sourcetext' && isObject(e.data.edition) ? readCopyKind(e.data.edition.copy) : undefined; if (k !== undefined) return k; }
  return undefined;
}
/** The place as it may stand in a footnote for this copy. */
export const placeFor = (work: LibEntry, place: string, look: Lookup): string => (copyKind(work, look) === undefined || str(work.data, 'workType') === 'bible' ? place : withoutDevice(place));
