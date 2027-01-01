/** The way to the one picker for a passage, for a field that keeps a thing and its place. Only while the new sources are tried out; the picker is fetched when it is opened. */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { useTrial } from '../../core/trials';
import { later } from '../../ui/later';

export const PassagePick = later(() => import('./PassagePick').then((m) => m.PassagePick));

export function PickButton({ kinds, onSource }: { kinds: readonly string[]; onSource: (id: string, locator: string) => void }) {
  const t = useT(), on = useTrial('sources'), [open, setOpen] = useState(false);
  if (!on) return null;
  if (!open) return <button type="button" className="wk-link-btn" data-pick-open="" onClick={() => setOpen(true)}>{t('passagePick.button')}</button>;
  return <PassagePick kinds={kinds} onClose={() => setOpen(false)} onSource={(id, locator) => { onSource(id, locator); setOpen(false); }} />;
}
