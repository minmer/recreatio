/**
 * "ADDRESS AND FOOTNOTE" beside marked words and beside a quotation (behind the switch "sources"). The window behind it (`PassageWindow.tsx`) is
 * fetched when somebody opens it.
 */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { useTrial } from '../../core/trials';
import { later } from '../../ui/later';
import type { LibEntry, Lookup } from '../libraryKinds';

const PassageWindow = later(() => import('./PassageWindow').then((m) => m.PassageWindow));

export function PassageButton({ look, work, locator, text, quiet = false }: { look: Lookup; work: LibEntry | undefined; locator: string; text: string; /** Among other words, not among buttons. */ quiet?: boolean }) {
  const t = useT();
  const on = useTrial('sources'), [open, setOpen] = useState(false);
  if (!on || work === undefined || work.kind !== 'work') return null;
  return (
    <>
      {quiet && ' '}
      <button type="button" className={quiet ? 'wk-link-btn' : 'wk-btn wk-btn-quiet'} onClick={() => setOpen(true)} data-passage-open="">{t('passage.share.open')}</button>
      {open && <PassageWindow look={look} work={work} locator={locator} text={text} onClose={() => setOpen(false)} />}
    </>
  );
}
