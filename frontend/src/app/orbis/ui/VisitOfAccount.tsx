/** After signing in (`App.tsx`), above whatever part is open: the question about the visit in this tab, for the person of the account. */

import { holderOfMe } from '../../cogita/holders';
import { useMe } from '../../core/me';
import type { Who } from '../../core/session';
import { takeVisit } from '../store/visitAlong';
import VisitQuestion from './VisitQuestion';
import { VISIT_TAKEN } from './visitTaken';

export default function VisitOfAccount({ who }: { readonly who: Who }) {
  const me = useMe(who);
  /* As long as the keys are closed nothing can be sealed for them: the question waits. */
  if (me == null) return null;
  const holder = holderOfMe(me);
  return (
    <VisitQuestion name={me.names.get(me.person.id) ?? null} take={() => (holder.kind === 'local' ? Promise.resolve(false) : takeVisit(holder))}
      onDone={(taken) => { if (taken) window.dispatchEvent(new Event(VISIT_TAKEN)); }} />
  );
}
