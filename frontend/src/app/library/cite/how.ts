/**
 * FOOTNOTES — how the texts of the Scriptorium are cited while the new way is being tried: with the switch, in the style of their project (author and
 * year on the screen too), and with my own finished texts. Without the switch `undefined`: everything as it always was.
 */
import { useMemo } from 'react';

import { trialOn, useTrial } from '../../core/trials';
import { ids, str, type LibEntry, type Lookup } from '../libraryKinds';
import { citeStyle, type CiteOptions, type CiteStyle } from './cite';

export interface How extends CiteOptions { readonly style: CiteStyle }
const styleOf = (entry: LibEntry, look: Lookup): CiteStyle => citeStyle(str((entry.kind === 'project' ? entry : look.get(ids(entry.data, 'project')[0] ?? ''))?.data ?? {}, 'citationStyle'));

export function useCiteHow(entry: LibEntry, look: Lookup): How | undefined {
  const on = useTrial('sources'), style = styleOf(entry, look);
  return useMemo(() => (on ? { style, own: true } : undefined), [on, style]);
}
export const howNow = (entry: LibEntry, look: Lookup): How | undefined => (trialOn('sources') ? { style: styleOf(entry, look), own: true } : undefined);
