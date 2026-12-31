/**
 * `#/moje/<group>/czesci` — GIVE THIS GROUP ITS PROTECTED PARTS (0170): for whoever leads a group from before. First what is made and who reads
 * it, then what lies in the group today and how many people read it. The button makes the two parts and nothing else; there is no button
 * that moves anything.
 */

import { useCallback, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Unreachable, WorkspaceError } from '../../core/session';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Part } from '../../ui/trail/Trail';
import { splitPath } from '../../ui/pathName';
import { Away } from '../bits';
import { entrancePath } from '../arrange';
import { groupDocOf, type AccountCaller } from '../caller';
import { loadEntrySettings, type EntrySettings } from './description';
import { listed } from './model';
import { giveParts, lyingIn, planOlder, type Lying, type OlderPlan } from './older';
import './entry.css';

interface Found { readonly settings: EntrySettings; readonly plan: OlderPlan; readonly unit: boolean }

export function OlderGroup({ caller, back }: { readonly caller: AccountCaller; readonly back: string }) {
  const t = useT();
  const [at, setAt] = useState<Found | 'none' | 'away' | null>(null);
  const [lying, setLying] = useState<Lying | null>(null);
  const [helps, setHelps] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const name = splitPath(caller.areaName).last;

  const look = useCallback(async () => {
    try {
      const [settings, plan, doc] = await Promise.all([loadEntrySettings(caller.areaId), planOlder(caller), groupDocOf(caller)]);
      setHelps(new Set(plan.writes.filter((w) => w.helps).map((w) => w.id)));
      setAt({ settings, plan, unit: doc.view !== null });
      setLying(await lyingIn(caller).catch(() => ({ forms: [], others: [], failed: true })));
    } catch (e) { setAt(e instanceof Unreachable ? 'away' : 'none'); }
  }, [caller]);
  useEffect(() => { void look(); }, [look]);

  if (at === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
  if (at === 'away') return <Away onAgain={() => { setAt(null); void look(); }} />;
  const top = <p className="ge-back"><a href={back}><Icon name="back" />{name === '' ? t('groupEntry.back') : name}</a></p>;
  const describe = <p className="wk-actions"><a className="wk-btn" href={`${entrancePath(caller.areaId)}/wejscie`}>{t('groupEntry.edit.title')}</a></p>;
  if (at === 'none') return <div className="gs-page gs-plain" data-group-entry="older-none">{top}<h1 className="wk-h1">{t('groupEntry.older.notYours')}</h1></div>;
  if (done || at.settings.parts.length > 0) {
    return <div className="gs-page gs-plain" data-group-entry="older-done">{top}<h1 className="wk-h1">{t('groupEntry.older.done')}</h1><p className="gs-say">{t('groupEntry.older.doneSay')}</p>{describe}</div>;
  }
  if (at.settings.isClass || at.unit) {
    return <div className="gs-page gs-plain" data-group-entry="older-not">{top}<h1 className="wk-h1">{t('groupEntry.older.title')}</h1><p className="gs-say">{t(at.unit ? 'groupEntry.older.unit' : 'groupEntry.closed.class')}</p></div>;
  }

  const { plan, settings } = at;
  const place = settings.places.find((p) => p.key === 'group');
  const readers = (place?.administrators ?? 0) + (place?.leaders ?? 0) + (place?.members ?? 0) + (place?.others ?? 0);
  const leads = listed([...new Set(plan.leads.map((r) => r.name))], t.locale);
  const both = listed([...new Set([...plan.leads, ...plan.writes.filter((w) => helps.has(w.id))].map((r) => r.name))], t.locale);
  const give = async () => {
    setBusy(true); setFailed(null);
    try { await giveParts(caller, plan, helps, name); setDone(true); }
    catch (e) {
      const code = e instanceof WorkspaceError ? (e.detail as { code?: unknown } | null)?.code : undefined;
      if (code === 'parts') setDone(true);
      else setFailed(e instanceof Unreachable ? t('groupEntry.offline') : e instanceof WorkspaceError && e.message !== '' ? e.message : t('groupEntry.failed'));
    } finally { setBusy(false); }
  };

  return (
    <div className="gs-page gs-plain" data-group-entry="older">
      {top}
      <h1 className="wk-h1">{t('groupEntry.older.title')}</h1>
      <p className="gs-say">{t('groupEntry.older.say')}</p>
      <ul className="ge-list">
        <li className="ge-one"><p className="ge-say">{t('groupEntry.inside.person')}</p><p className="ge-who">{t('groupEntry.older.readBy', { who: leads })}</p></li>
        <li className="ge-one"><p className="ge-say">{t('groupEntry.inside.leaders')}</p><p className="ge-who">{t('groupEntry.older.readBy', { who: both })}</p></li>
      </ul>
      {plan.writes.length > 0 && (
        <fieldset className="wk-field" data-older-helps="">
          <legend>{t('groupEntry.older.helps')}</legend>
          {plan.writes.map((w) => (
            <label key={w.id} className="wk-check">
              <input type="checkbox" checked={helps.has(w.id)} onChange={(e) => { const next = new Set(helps); if (e.target.checked) next.add(w.id); else next.delete(w.id); setHelps(next); }} />
              <span>{w.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {plan.without.length > 0 && <p className="ge-who" data-older-without="">{t('groupEntry.older.without', { who: listed(plan.without, t.locale) })}</p>}
      {plan.nameless > 0 && <p className="ge-who" data-older-nameless={plan.nameless}>{t('groupEntry.older.withoutNames', { count: plan.nameless })}</p>}
      <p className="ge-who">{t('groupEntry.older.stays')}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} data-older-give="" onClick={() => { void give(); }}>{t(busy ? 'groupEntry.edit.working' : 'groupEntry.older.give')}</button></div>

      <Part title={t('groupEntry.lying.title')}>
        {lying === null ? <Loading lines={2} /> : (
          <>
            <p className="ge-say" data-lying-readers={readers}>{t('groupEntry.lying.readers', { count: readers })}</p>
            {lying.failed && <p className="gs-hint">{t('groupEntry.lying.failed')}</p>}
            {lying.forms.length === 0 && !lying.failed && <p className="gs-hint">{t('groupEntry.lying.noAnswers')}</p>}
            {lying.forms.length > 0 && (
              <ul className="ge-list">
                {lying.forms.map((f) => (
                  <li key={f.id} className="ge-one" data-lying={f.id} data-lying-to={f.to}>
                    <p className="ge-say">{f.href === null ? f.name : <a className="wk-link" href={f.href}>{f.name}</a>}</p>
                    <p className="ge-who">{t('groupEntry.lying.answers', { count: f.answers })} {t(`groupEntry.lying.to.${f.to}`)}</p>
                  </li>
                ))}
              </ul>
            )}
            {lying.others.length > 0 && <p className="ge-who">{t('groupEntry.lying.others')}</p>}
            <p className="gs-note">{t('groupEntry.lying.notMoved')}</p>
          </>
        )}
      </Part>
    </div>
  );
}
