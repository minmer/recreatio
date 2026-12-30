/** ORBIS — LEARNING WITH A PERSONAL LINK: whose progress grows here, always to be seen, and the question who it is where several have learned. */

import { useT } from '../../core/i18n';
import type { Candidate } from '../run/whoHere';
import type { Session } from '../run/session';

export function ByLink({ session, again }: { readonly session: Session; readonly again?: (() => void) | undefined }) {
  const t = useT(), { byLink } = session;
  if (byLink == null || again === undefined) return null;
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
