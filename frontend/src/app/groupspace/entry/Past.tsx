/**
 * WHAT STILL LEADS INTO THE GROUP PAST ITS QUESTIONS (0170), for whoever describes it: forms that give a role of the group or open its
 * conversation, and links that were sent out before. It only says so and offers one press; nothing is ended by itself.
 */

import { useState } from 'react';

import { useT } from '../../core/i18n';
import type { Past } from './description';
import { cannotEnd, endGiving, endTies, givesStill, letLinksAsk } from './older';

interface Acts { readonly busy: boolean; readonly act: (work: () => Promise<void>) => Promise<void> }

/** Before describing: the form that is to ask, and the others that give a role of this group. */
export function StillGives({ past, busy, act }: Acts & { readonly past: Past }) {
  const t = useT();
  if (!givesStill(past)) return null;
  const asks = past.forms.some((f) => f.asks) || past.small.length > 0;
  const mine = past.forms.some((f) => f.mayChange) || past.small.some((s) => !s.used);
  return (
    <div className="ge-missing" data-entry-gives={past.forms.length}>
      <p>{t(asks ? 'groupEntry.past.gives' : 'groupEntry.past.otherGives', { count: past.forms.length })}</p>
      <p className="ge-who">{t('groupEntry.past.givesSay')}</p>
      {mine && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy} data-entry-end-giving="" onClick={() => { void act(() => endGiving(past)); }}>{t('groupEntry.past.end')}</button></div>}
      {cannotEnd(past) && <p className="ge-who">{t('groupEntry.past.cannot')}</p>}
    </div>
  );
}

/** Forms that open the conversation of the group to whoever fills them in: they would read it without having entered. */
export function TiedForms({ past, busy, act }: Acts & { readonly past: Past }) {
  const t = useT();
  if (past.ties.length === 0) return null;
  return (
    <div className="ge-missing" data-entry-ties={past.ties.length}>
      <p>{t('groupEntry.past.ties', { count: past.ties.length })}</p>
      <p className="ge-who">{t('groupEntry.past.tiesSay')}</p>
      {past.ties.some((x) => x.mayEnd) && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy} data-entry-end-ties="" onClick={() => { void act(() => endTies(past)); }}>{t('groupEntry.past.endTies')}</button></div>}
      {past.ties.some((x) => !x.mayEnd) && <p className="ge-who">{t('groupEntry.past.cannotTies')}</p>}
    </div>
  );
}

/** Links from before: each of them, or all at once, from now on leads to the questions. */
export function OldLinks({ past, busy, act }: Acts & { readonly past: Past }) {
  const t = useT();
  const [sure, setSure] = useState<readonly string[] | null>(null);
  if (past.links.length === 0) return null;
  const all = past.links.filter((l) => l.mayAsk !== false).map((l) => l.invitationId);
  return (
    <section className="ge-missing" data-entry-old-links={past.links.length}>
      <h2 className="ge-label">{t('groupEntry.past.linksTitle')}</h2>
      <p>{t('groupEntry.past.linksSay', { count: past.links.length })}</p>
      <ul className="ge-list">
        {past.links.map((l) => (
          <li key={l.invitationId} className="ge-one" data-old-link={l.invitationId}>
            <p className="ge-say">{l.label === null || l.label === '' ? t('groupEntry.past.nameless') : l.label}</p>
            {l.mayAsk === false ? <p className="ge-who" data-old-link-several="">{t('groupEntry.past.several')}</p>
              : <button type="button" className="wk-link-btn" disabled={busy} data-old-link-asks="" onClick={() => setSure([l.invitationId])}>{t('groupEntry.past.linkAsks')}</button>}
          </li>
        ))}
      </ul>
      {sure === null ? all.length > 1 && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy} data-old-links-all="" onClick={() => setSure(all)}>{t('groupEntry.past.allAsk')}</button></div> : (
        <div className="ge-removing">
          <p>{t('groupEntry.past.sure', { count: sure.length })}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} data-old-links-yes="" onClick={() => { const ids = sure; setSure(null); void act(() => letLinksAsk(ids)); }}>{t('groupEntry.past.yes')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setSure(null)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
