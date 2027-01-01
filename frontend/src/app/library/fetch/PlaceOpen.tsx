/**
 * "SHOW PASSAGE" beside a place of Scripture (behind the switch "sources"). Only the button is here; what it opens (`Ladder.tsx`) is fetched when somebody
 * opens it, and nothing waits for it.
 */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { useTrial } from '../../core/trials';
import { later } from '../../ui/later';
import { formatBible, parseBible, type BibleSpan } from '../bible';
import { str, workTitle, type LibEntry } from '../libraryKinds';

const Ladder = later(() => import('./Ladder').then((m) => m.Ladder));

interface PlaceProps {
  /** Whatever may name places ("Iz 40,1-5; Ps 23; Łk 10,30-37"). Nothing in it, nothing to see. */
  readonly text: string;
  /** How the cited edition counts its psalms, and what it is called. */
  readonly psalms?: string;
  readonly quoted?: string;
}
/** One place for each run of verses of the same book: several readings in one line are several passages. */
const placesIn = (text: string): string[] => {
  const runs: BibleSpan[][] = [];
  for (const s of parseBible(text)) { const last = runs[runs.length - 1]; if (last !== undefined && last[0]!.book === s.book) last.push(s); else runs.push([s]); }
  return runs.map((r) => formatBible(r)).slice(0, 12);
};

export function PlaceOpen({ text, psalms, quoted }: PlaceProps) {
  const t = useT(), on = useTrial('sources'), [open, setOpen] = useState<string | null>(null);
  const places = useMemo(() => (on && /\d/.test(text) ? placesIn(text) : []), [on, text]);
  return (
    <>
      {places.map((p) => (
        <span key={p}>{' '}<button type="button" className="wk-link-btn" aria-expanded={open === p} onClick={() => setOpen(open === p ? null : p)} data-place-open={p}>
          {t(open === p ? 'fetch.open.hide' : 'fetch.open.show')}{places.length > 1 ? `: ${p}` : ''}
        </button></span>
      ))}
      {open !== null && places.includes(open) && <Ladder key={open} place={open} psalms={psalms} quoted={quoted} />}
    </>
  );
}

/** The same for a place in a work of a library: only where that work is an edition of Scripture. */
export function WorkPlace({ work, locator }: { readonly work: LibEntry | undefined; readonly locator: string }) {
  return work?.kind !== 'work' || str(work.data, 'workType') !== 'bible' ? null : <PlaceOpen text={locator} psalms={str(work.data, 'psalms')} quoted={workTitle(work.data)} />;
}
