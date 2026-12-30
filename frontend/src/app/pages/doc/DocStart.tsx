/**
 * 2026-12-29 — A NEW PAGE: what is it about? Then the group (what exists comes along by itself), a name, an address. In an empty page the
 * same questions without the address; from the list of pages as a window (`NewPage`).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { AreaPick } from '../../areas/AreaPick';
import { slugOf } from '../../areas/kindCreate';
import { hueOf } from '../../calendar/calendarModel';
import { useT } from '../../core/i18n';
import { keysFor } from '../../core/ringOf';
import { WorkspaceError, type Who } from '../../core/session';
import { pageSteps, viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { Icon, type IconName } from '../../ui/icons';
import { later } from '../../ui/later';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { Post, Posts } from '../../ui/trail/Trail';
import { areasNow, deskNow, useLoaded } from '../../workspace/viewData';
import { realGroups, useProfiles, type AddContext } from './DocAdd';
import { freePath } from './docDraft';
import { KINDS_OF, STARTS, type Around, type Start } from './docStarts';
import { lookAround, startPage } from './startRun';
import './docEdit.css';

const StarterDialog = later(() => import('../../workspace/Starters').then((m) => m.StarterDialog), null);
const ICON: Readonly<Record<Start, IconName>> = { parish: 'home', event: 'calendar', group: 'users', announcement: 'bell', empty: 'file' };

/** In an empty page. */
export function DocStart({ ctx, onDone, onPlus }: { readonly ctx: AddContext; readonly onDone: () => void; readonly onPlus: () => void }) {
  const t = useT();
  return (
    <section className="pd-start" data-start-here="">
      <h2 className="pd-title">{t('pageDocEdit.start.title')}</h2>
      <Questions who={ctx.who} here={ctx} onDone={onDone} />
      <button type="button" className="wk-link-btn" onClick={onPlus}>{t('pageDocEdit.start.plus')}</button>
    </section>
  );
}

/** From the list of pages. */
export function NewPage({ who, under, onClose }: { readonly who: Who; readonly under?: string; readonly onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={t('pageDocEdit.start.new')} onClose={onClose}>
      <Questions who={who} here={null} under={under} onClose={onClose} onDone={(path) => { onClose(); window.location.hash = viewPath('pages', ...pageSteps(path)).slice(1); }} />
    </Modal>
  );
}

function Questions({ who, here, under, onDone, onClose }: { who: Who; here: AddContext | null; under?: string; onDone: (path: string) => void; onClose?: () => void }) {
  const t = useT();
  const [start, setStart] = useState<Start | null>(null);
  const [other, setOther] = useState<'signup' | 'group' | null>(null);
  const [areaId, setAreaId] = useState('');
  const [around, setAround] = useState<Around | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [parent, setParent] = useState(under ?? '');
  /* A new page is nobody else's business before somebody publishes it (`DraftLine`). */
  const [seenBy, setSeenBy] = useState<'me' | 'group'>('me');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const areas = useLoaded(async () => realGroups(await areasNow()), []);
  const desk = useLoaded(deskNow, []);
  const profiles = useProfiles(start !== null && KINDS_OF[start].length > 0 ? areas : null);
  const named = useRef(false);
  const mine = useMemo(() => (desk?.pages ?? []).filter((p) => p.aliasOf === null && p.path !== '').sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path)), [desk]);
  const base = parent !== '' ? parent : mine[0]?.path ?? '';

  useEffect(() => {
    if (areaId === '' || areas == null || profiles === null) return undefined;
    let alive = true;
    void keysFor(who).then(({ ring }) => lookAround(areaId, areas, profiles, ring)).then((found) => {
      if (!alive) return;
      setAround(found);
      if (!named.current) setTitle(found.title);
      /* Below the page of the group above, when it has one. */
      const above = areas.find((a) => a.areaId === areaId)?.parentAreaId;
      const main = above == null ? null : profiles.get(above)?.profile?.main?.path;
      if (under === undefined && main != null && mine.some((p) => p.path === main)) setParent(main);
    }).catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed')); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each chosen group
  }, [areaId, profiles === null]);

  if (start === null) {
    return (
      <ul className="pd-things">
        {STARTS.map((one) => (
          <li key={one}><button type="button" className="pd-thing-btn" data-start={one} onClick={() => { setStart(one); named.current = false; setTitle(here?.title !== undefined && here.title !== here.path ? here.title : ''); }}>
            <Icon name={ICON[one]} /><span>{t(`pageDocEdit.start.${one}.name`)}<small className="pd-says">{t(`pageDocEdit.start.${one}.says`)}</small></span>
          </button></li>
        ))}
      </ul>
    );
  }

  const kinds = KINDS_OF[start];
  const back = <button type="button" className="wk-link-btn" disabled={busy !== null} onClick={() => { if (areaId !== '') { setAreaId(''); setAround(null); } else setStart(null); setFailed(null); }}>{t('common.back')}</button>;
  if (kinds.length > 0 && areaId === '') {
    const fitting = (areas ?? []).filter((a) => { const p = profiles?.get(a.areaId)?.profile; return p != null && kinds.includes(p.kind); });
    return (
      <div className="pd-question">
        <h3 className="pd-small-h">{t(`pageDocEdit.start.${start}.which`)}</h3>
        {(areas === undefined || (areas !== null && areas.length > 0 && profiles === null)) && <Loading />}
        {fitting.length > 0 && <Posts>{fitting.map((a) => <Post key={a.areaId} hue={hueOf(a.areaId)} title={a.name} onClick={() => setAreaId(a.areaId)} />)}</Posts>}
        {start !== 'parish' && <Post plain title={t(`pageDocEdit.start.${start}.make`)} sub={t(`pageDocEdit.start.${start}.makeSays`)} onClick={() => setOther(start === 'event' ? 'signup' : 'group')} />}
        {areas != null && areas.length > 0 && profiles !== null && (
          <div className="wk-field"><span>{t('pageDocEdit.start.another')}</span><AreaPick label={t('pageDocEdit.start.another')} areas={areas} value="" onChange={setAreaId} /></div>
        )}
        {areas?.length === 0 && start === 'parish' && <p className="pd-says">{t('pageDocEdit.add.group.none')} <a className="wk-link" href={viewPath('areas', 'new')}>{t('pageDocEdit.add.group.make')}</a></p>}
        <div>{back}</div>
        {other !== null && <StarterDialog who={who} starter={other} onClose={() => { setOther(null); onClose?.(); }} />}
      </div>
    );
  }
  if (kinds.length > 0 && around === null && failed === null) return <Loading label={t('pageDocEdit.start.looking')} />;

  const path = here !== null ? here.path : freePath(base, slugOf(title || t(`pageDocEdit.start.${start}.slug`)), (desk?.pages ?? []).map((p) => p.path));
  const run = async () => {
    setFailed(null);
    setBusy(t('pageDocEdit.start.making'));
    try {
      const made = await startPage(who, { start, around, title, body, path, make: here === null, seenBy: here !== null ? 'all' : around === null ? 'me' : seenBy }, setBusy);
      if (made.note !== null) toast(made.note, { kind: 'error', ms: 12000 });
      onDone(path);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'));
      setBusy(null);
    }
  };
  const comes = around === null ? [] : [
    ...(start === 'parish' && around.massCalendars.length > 0 ? ['masses'] : []),
    ...(start === 'parish' ? [...(around.events > 0 ? ['events'] : around.calendars.length > 0 ? ['dates'] : []), ...(around.groups > 0 ? ['groups'] : [])] : []),
    ...(start === 'event' ? ['card', ...(around.program === null ? [] : ['program'])] : []),
    ...(start === 'group' ? ['card', ...(around.calendars.length > 0 ? ['dates'] : [])] : []),
    ...(start !== 'parish' && around.forms.length > 0 ? ['form'] : []),
    'contact'
  ];
  return (
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); if (busy === null && title.trim() !== '') void run(); }}>
      {comes.length > 0 && <p className="pd-comes">{t('pageDocEdit.start.comes')} {comes.map((c) => t(`pageDocEdit.start.has.${c}`)).join(', ')}.</p>}
      <label className="wk-field"><span>{t('pageDocEdit.name')}</span><input autoFocus data-start-title="" value={title} maxLength={200} onChange={(e) => { named.current = true; setTitle(e.target.value); }} /></label>
      {start !== 'empty' && (
        <label className="wk-field"><span>{t(`pageDocEdit.start.${start}.text`)}</span><textarea rows={start === 'announcement' ? 8 : 4} data-start-text="" value={body} onChange={(e) => setBody(e.target.value)} /></label>
      )}
      {here === null && (mine.length === 0
        ? <p className="wk-blocker">{desk === undefined ? t('common.loading') : t('pageDocEdit.start.noAddress')}</p>
        : (
          <>
            {mine.length > 1 && <label className="wk-field"><span>{t('pageDocEdit.start.under')}</span><select value={base} onChange={(e) => setParent(e.target.value)}>{mine.map((p) => <option key={p.path} value={p.path}>{p.title === null ? p.path : `${p.title} (${p.path})`}</option>)}</select></label>}
            <p className="pd-says">{t('pageDocEdit.start.address')} <strong>{`recreatio.pl/${path}`}</strong></p>
          </>
        ))}
      {here === null && (around === null
        ? <p className="pd-says">{t('pageDocEdit.start.meOnly')}</p>
        : (
          <fieldset className="pd-choices pd-seen">
            <legend>{t('pageDocEdit.start.who')}</legend>
            {(['me', 'group'] as const).map((one) => (
              <label key={one} className="wk-check"><input type="radio" name="pd-seen" value={one} checked={seenBy === one} onChange={() => setSeenBy(one)} />
                <span>{one === 'me' ? t('pageDocEdit.start.me') : t('pageDocEdit.start.seenGroup', { name: areas?.find((a) => a.areaId === areaId)?.name ?? around.title })}</span></label>
            ))}
            {seenBy === 'me' && <p className="pd-says">{t('pageDocEdit.start.meOnly')}</p>}
          </fieldset>
        ))}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn" data-start-go="" disabled={busy !== null || title.trim() === '' || (here === null && mine.length === 0)}>{busy ?? t('pageDocEdit.start.go')}</button>
        {back}
      </div>
    </form>
  );
}
