/**
 * ORBIS — A WORLD WITHOUT AN ACCOUNT (DECISIONS D92): one plain sentence, once in a visit, that nothing is kept after it, and the way to keep it; the
 * same way stays in the menu of the map. A world that is not open to everybody says so, in the same words whether it exists or not.
 */

import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { noteVisit, visitNote, visitThere } from '../../core/visit';
import type { Session } from '../run/session';

const Introduce = lazy(() => import('./Introduce'));
const OwnLink = lazy(() => import('./Introduce').then((m) => ({ default: m.OwnLink })));
const VisitQuestion = lazy(() => import('./VisitQuestion'));

/** Opens the form to sign in (`App.tsx`); `null`: somebody is signed in. */
export const SignInDoor = createContext<(() => void) | null>(null);

const SAID = 'said';
/** What can be done to keep it: sign in, or, with a link that several may hold, say who one is. `null`: this is no visit. */
export function useKeeping(session: Session): { readonly link: string | null; readonly keep: () => void; readonly open: boolean; readonly close: () => void } | null {
  const signIn = useContext(SignInDoor), [open, setOpen] = useState(false), { guest } = session;
  if (guest == null) return null;
  return { link: guest.link, open, close: () => setOpen(false), keep: () => { if (guest.link === null) signIn?.(); else setOpen(true); } };
}

/** The sentence. Said once in a visit: also after reloading it does not come back. */
function Said({ link, keep }: { readonly link: boolean; readonly keep: () => void }) {
  const t = useT();
  const [first] = useState(() => visitNote(SAID) === null);
  useEffect(() => { noteVisit(SAID, '1'); }, []);
  if (!first) return null;
  return (
    <p className="wk-note orb-trouble" role="status" data-orb-visit="">
      {t(link ? 'orbisVisit.link' : 'orbisVisit.text')}{' '}
      <button type="button" className="wk-link-btn" onClick={keep}>{t(link ? 'orbisVisit.introduce' : 'orbisVisit.signIn')}</button>
    </p>
  );
}

/** Above the map and the pages of learning. `again`: opens the world anew, for the learner it has now. */
export function VisitLines({ session, again, keeping }: { readonly session: Session; readonly again: () => void; readonly keeping: ReturnType<typeof useKeeping> }) {
  const [asking] = useState(visitThere);
  const { byLink } = session;
  if (keeping !== null) {
    return (
      <>
        <Said link={keeping.link !== null} keep={keeping.keep} />
        {keeping.open && keeping.link !== null && <Suspense fallback={null}><Introduce areaId={keeping.link} world={session.world.id} onClose={keeping.close} onDone={again} /></Suspense>}
      </>
    );
  }
  if (byLink == null) return null;
  return (
    <Suspense fallback={null}>
      <OwnLink />
      {/* Somebody learned in this tab before the person of the link came: the same question as after signing in. */}
      {asking && session.takeVisit !== undefined && <VisitQuestion name={byLink.name} take={() => session.takeVisit!()} onDone={(taken) => { if (taken) again(); }} />}
    </Suspense>
  );
}

/** The same words for a world that is not there and one that is not for everybody. */
export function ClosedWorld() {
  const t = useT(), signIn = useContext(SignInDoor);
  return (
    <section data-orb-closed="">
      <h1 className="wk-h1">{t('orbisVisit.closed.title')}</h1>
      <p>{t('orbisVisit.closed.text')}</p>
      <div className="wk-actions">
        {signIn !== null && <button type="button" className="wk-btn orb-main-action" onClick={signIn}>{t('common.signIn')}</button>}
      </div>
    </section>
  );
}
