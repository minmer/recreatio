/** ORBIS — LEARNING WITH A PERSONAL LINK: whose progress grows here, always to be seen, and the question who it is where several have learned. */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import { saidHere, type Candidate } from '../run/whoHere';
import type { Session } from '../run/session';

/** "That is not me" was said here by mistake. Where an earlier world came before this one, the same stands beside what can come along (`map/Carry.tsx`). */
function NotMine({ again }: { readonly again: () => void }) {
  const t = useT(), [count] = useState(() => saidHere());
  if (count === 0) return null;
  return (
    <p className="wk-note orb-trouble" data-orb-not-mine="">
      {t('orbisCarry.notMine', { count })}{' '}
      <button type="button" className="wk-link-btn" onClick={() => { saidHere(true); again(); }}>{t('orbisCarry.mineAfterAll')}</button>
    </p>
  );
}

export function ByLink({ session, again }: { readonly session: Session; readonly again?: (() => void) | undefined }) {
  const t = useT(), { byLink } = session;
  if (again === undefined) return null;
  if (byLink == null) return session.guest != null && session.brought == null ? <NotMine again={again} /> : null;
  return (
    <p className="wk-note orb-trouble" data-orb-by-link="">
      {byLink.name === null ? t('orbisCarry.whose.mineNoName') : t('orbisCarry.whose.mine', { name: byLink.name })}{' '}
      <button type="button" className="wk-link-btn" onClick={() => { session.notMe?.(); again(); }}>{t('orbisCarry.who.notMe')}</button>
    </p>
  );
}

export function WhoIsIt({ whose, choose }: { readonly whose: readonly Candidate[]; readonly choose: (line: string | null) => void }) {
  const t = useT();
  return (
    <section data-orb-who="">
      <h2>{t('orbisCarry.who.title')}</h2>
      <p>{t('orbisCarry.who.text')}</p>
      <div className="wk-actions">
        {whose.map((one) => <button key={one.line} type="button" className="wk-btn" onClick={() => choose(one.line)}>{one.name ?? t('orbisCarry.from.linkNoName')}</button>)}
        <button type="button" className="wk-btn wk-btn-line" onClick={() => choose(null)}>{t('orbisCarry.who.nobody')}</button>
      </div>
    </section>
  );
}
