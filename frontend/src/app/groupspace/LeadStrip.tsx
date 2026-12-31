/**
 * "YOU LEAD THIS GROUP": what only a leader has at the entrance, in one strip: who waits to be let in, sharing the entrance, and the way to
 * the place where everything else is set. The rights come from the service; the strip only leaves out what could not work.
 */

import { useCallback, useEffect, useState } from 'react';

import { rich, useT } from '../core/i18n';
import { ShareButton } from '../links/Share';
import { viewPath } from '../routes';
import { Icon } from '../ui/icons';
import { QrCode } from '../ui/QrCode';
import { askingOf, closeAsking, letIn, openAsking, putAside, requestsOf, type Asking, type Request } from './ask';
import { entrancePath } from './arrange';
import { whenWords } from './bits';
import type { AccountCaller } from './caller';
import { loadEntrySettings } from './entry/description';
import { entryFeatures, offersEntry } from './entry/model';
import { linksAside, putLinksAside } from './entry/older';
import { LeaderName } from './entry/LeaderName';
import { EntryRequests } from './entry/RequestList';
import { entryRequestsOf, loadEntryPeople, type EntryPeople, type EntryRequest } from './entry/requests';

export function LeadStrip({ caller, name, nameFor = null, onChanged }: {
  readonly caller: AccountCaller; readonly name: string;
  /** Whoever leads and has not written down the name the others see (`GroupPeople.nameFor`). */
  readonly nameFor?: string | null; readonly onChanged: () => void;
}) {
  const t = useT();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [requests, setRequests] = useState<readonly Request[]>([]);
  /* 0170 — a group that says what it asks for: `null` for every other one. */
  const [people, setPeople] = useState<EntryPeople | null>(null);
  const [asked, setAsked] = useState<readonly EntryRequest[]>([]);
  /* Links from before the questions, once: until they ask as well, or until this is put aside. */
  const [oldLinks, setOldLinks] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  const look = useCallback(async () => {
    const [found, described] = await Promise.all([askingOf(caller.areaId), entryFeatures().then((f) => (offersEntry(f) ? loadEntryPeople(caller.areaId) : null))]);
    setPeople(described);
    setAsked(described === null ? [] : await entryRequestsOf(caller, described));
    setAsking(found);
    setOldLinks(described !== null && described.version > 0 && caller.level === 'admin' && !linksAside(caller.areaId)
      && await loadEntrySettings(caller.areaId).then((s) => s.past.links.length > 0, () => false));
    setRequests(found.formId === null || found.lost === true ? [] : await requestsOf(caller, found.formId));
  }, [caller]);
  useEffect(() => { void look().catch(() => setFailed(t('groupHome.lead.notRead'))); }, [look, t]);

  const act = async (work: () => Promise<unknown>, done: string | null | ((what: unknown) => string), changed = false) => {
    setBusy(true); setFailed(null); setSaid(null);
    try { const what = await work(); setSaid(typeof done === 'function' ? done(what) : done); await look(); if (changed) onChanged(); }
    catch (e) { setFailed(e instanceof Error && e.message !== '' ? e.message : t('groupHome.lead.failed')); }
    finally { setBusy(false); }
  };
  const url = `${window.location.origin}${window.location.pathname}${entrancePath(caller.areaId)}`;

  const entryPage = (page: string): string => `${entrancePath(caller.areaId)}/${page}`;

  return (
    <aside className="gs-lead" aria-label={t('groupHome.lead.title')} data-group-lead="">
      <div className="gs-lead-head">
        <h2>{t('groupHome.lead.title')}</h2>
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-line" aria-expanded={sharing} data-lead-share="" onClick={() => setSharing((s) => !s)}><Icon name="share" />{t('groupHome.lead.share')}</button>
          {people !== null && people.version > 0 && caller.area.mayCertify && <a className="wk-btn wk-btn-line" href={entryPage('dodaj')} data-lead-hand=""><Icon name="plus" />{t('groupEntry.enter.handTitle')}</a>}
          <a className="wk-btn wk-btn-line" href={viewPath('areas', caller.areaId)} data-lead-manage=""><Icon name="settings" />{t('groupHome.lead.manage')}</a>
        </div>
      </div>
      {people !== null && people.version === 0 && caller.level === 'admin' && (
        <p className="gs-hint" data-lead-describe="">{t('groupEntry.lead.notYet')} <a className="wk-link" href={entryPage('wejscie')}>{t('groupEntry.edit.title')}</a></p>
      )}
      {people !== null && people.version > 0 && caller.level === 'admin' && (
        <p className="gs-hint" data-lead-pages=""><a className="wk-link" href={entryPage('wejscie')}>{t('groupEntry.edit.title')}</a>{' · '}<a className="wk-link" href={entryPage('kto-widzi')}>{t('groupEntry.title')}</a></p>
      )}
      {nameFor !== null && <LeaderName caller={caller} roleId={nameFor} onDone={onChanged} />}
      {oldLinks && (
        <p className="gs-note" data-lead-old-links="">
          {t('groupEntry.lead.oldLinks')} <a className="wk-link" href={entryPage('wejscie')}>{t('groupEntry.lead.oldLinksLook')}</a>{' '}
          <button type="button" className="wk-link-btn" data-lead-old-aside="" onClick={() => { putLinksAside(caller.areaId); setOldLinks(false); }}>{t('groupEntry.lead.aside')}</button>
        </p>
      )}
      {people !== null && asked.length > 0 && <EntryRequests caller={caller} people={people} requests={asked} busy={busy} act={act} />}
      {requests.length > 0 && (
        <section aria-label={t('groupHome.lead.requests', { count: requests.length })} data-lead-requests="">
          <h3>{t('groupHome.lead.requests', { count: requests.length })}</h3>
          <ul className="gs-requests">
            {requests.map((r) => (
              <RequestLine key={r.registrationId} request={r} busy={busy}
                onIn={(level) => act(() => letIn(caller, r, level), (what) => t(what === 'already' ? 'groupHome.lead.wasIn' : 'groupHome.lead.isIn', { name: r.name ?? t('groupHome.lead.someone') }), true)}
                onAside={() => act(() => putAside(r), null)} />
            ))}
          </ul>
        </section>
      )}
      {said !== null && <p className="gs-note" role="status">{said}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {sharing && (
        <div className="gs-share" data-lead-sharing="">
          <div className="gs-share-code"><QrCode value={url} size={148} marginSize={2} title={name} /></div>
          <div className="gs-share-words">
            <p>{t('groupHome.lead.address')}</p>
            <CopyLine url={url} title={name} />
            {people !== null && (
              <p className="gs-hint" data-lead-entry={people.asking}>
                {people.version > 0 && t(people.asking === 'no' ? 'groupHome.lead.askClosed' : 'groupHome.lead.askOpen')}{' '}
                {caller.level === 'admin' && <a className="wk-link" href={entryPage('wejscie')}>{t('groupEntry.edit.title')}</a>}
              </p>
            )}
            {asking !== null && (people === null || asking.open) && (
              <p className="gs-hint">
                {t(asking.lost === true ? 'groupHome.lead.askLost' : asking.open ? 'groupHome.lead.askOpen' : asking.controller ? 'groupHome.lead.askClosed' : 'groupHome.lead.askNoController')}{' '}
                {asking.open && <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-ask-close="" onClick={() => act(() => closeAsking(asking), null)}>{t('groupHome.lead.closeAsking')}</button>}
                {!asking.open && asking.lost !== true && asking.controller && <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-ask-open="" onClick={() => act(() => openAsking(caller, asking), null)}>{t('groupHome.lead.openAsking')}</button>}
                {!asking.open && asking.lost !== true && !asking.controller && <a className="wk-btn wk-btn-line" href={viewPath('areas', caller.areaId, 'ustawienia')} data-ask-controller="">{t('groupHome.lead.setController')}</a>}
              </p>
            )}
            {caller.area.mayCertify && (
              <p className="gs-hint">
                {t(people !== null && people.version > 0 ? 'groupEntry.lead.linkWords' : 'groupHome.lead.linkWords')}{' '}
                <ShareButton label={t('groupHome.lead.makeLink')} className="wk-btn wk-btn-line" target={{ title: name, aim: entrancePath(caller.areaId).slice(2), areaIds: [caller.areaId] }} />
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

function CopyLine({ url, title }: { readonly url: string; readonly title: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="gs-copy">
      <input className="wk-link-url" readOnly value={url} aria-label={t('groupHome.lead.addressLabel')} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="wk-btn" onClick={() => { void navigator.clipboard?.writeText(url).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }); }}>{t(copied ? 'common.copied' : 'common.copy')}</button>
      {typeof navigator.share === 'function' && <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.share({ url, title }).catch(() => undefined); }}>{t('common.share')}</button>}
    </div>
  );
}

/** Two presses: "Let in", then as whom. The second one gives the right. */
function RequestLine({ request, busy, onIn, onAside }: {
  readonly request: Request; readonly busy: boolean; readonly onIn: (level: 'read' | 'write') => Promise<void>; readonly onAside: () => Promise<void>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <li data-lead-request={request.registrationId}>
      <div className="gs-request-who">
        <b>{request.name ?? t('groupHome.lead.someone')}</b> <time dateTime={request.at}>{whenWords(request.at, new Date(), t.locale)}</time>
        {request.message !== null && <p>{request.message}</p>}
        {request.name !== null && (
          <p className="gs-hint" data-request-typed="">
            {t('groupHome.lead.typed')}{request.known !== null && <> {rich(t('groupHome.lead.known', { name: request.known }), { b: (s, k) => <strong key={k}>{s}</strong> })}</>}
          </p>
        )}
        {request.name === null && <p className="gs-hint">{t('groupHome.lead.sealed')}</p>}
      </div>
      {open ? (
        <div className="gs-request-how">
          <p>{rich(t('groupHome.lead.asWhom'), { b: (s, k) => <strong key={k}>{s}</strong> })}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} data-let-in="read" onClick={() => { void onIn('read'); }}>{t('groupHome.lead.asRead')}</button>
            <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-let-in="write" onClick={() => { void onIn('write'); }}>{t('groupHome.lead.asWrite')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="wk-actions">
          {/* Nobody is let in unread: one would not know whom. */}
          {request.name !== null && <button type="button" className="wk-btn" disabled={busy} data-request-open="" onClick={() => setOpen(true)}>{t('groupHome.lead.letIn')}</button>}
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-request-aside="" onClick={() => { void onAside(); }}>{t('groupHome.lead.aside')}</button>
        </div>
      )}
    </li>
  );
}
