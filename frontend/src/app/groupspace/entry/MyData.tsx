/**
 * MY DATA IN THIS GROUP (0170), under "who sees what": what I answered, correcting it, and one question about whatever has come since I was
 * asked last. Saying no to that changes nothing at all, and nobody is asked twice.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

import { useT, type T } from '../../core/i18n';
import { Unreachable, WorkspaceError } from '../../core/session';
import { FormFlow } from '../../forms/FormFlow';
import { shownAnswer, type FieldKind } from '../../forms/form';
import type { Outcome } from '../../forms/formDesign';
import { Loading } from '../../ui/Loading';
import type { Caller } from '../caller';
import { fieldsOf, isMinor, missingOf, type Self } from './enter';
import { loadMine, openMine, placeKey, sendAnswers, showMine, somethingNew, type MyEntry } from './mine';
import { saidDay, listed, type Asked, type Entrance, type OwnEntry } from './model';
import { Sentences } from './Overview';

interface Open { readonly entry: MyEntry; readonly key: Uint8Array | null; readonly values: ReadonlyMap<string, string>; readonly notes: boolean }

const PLAIN: Outcome = { hidden: new Set(), messages: new Map(), labels: new Map(), required: new Set(), values: new Map() };

const why = (e: unknown, t: T): string => {
  if (e instanceof Unreachable) return t('groupEntry.offline');
  const { status, detail } = e as { status?: number; detail?: { code?: unknown } | null };
  if (detail?.code === 'changed') return t('groupEntry.enter.no.changed');
  if (status === 403) return t('groupEntry.data.notYours');
  return e instanceof WorkspaceError && status === undefined && e.message !== '' ? e.message : t('groupEntry.failed');
};

/** `own.agreed` and `own.named` come from the overview; `onChanged` reads it again after something was sent. */
export function MyData({ caller, self, d, own, onChanged }: {
  readonly caller: Caller; readonly self: Self; readonly d: Entrance; readonly own: OwnEntry; readonly onChanged: () => Promise<void>;
}) {
  const t = useT();
  const [at, setAt] = useState<Open | 'failed' | null>(null);
  const [mode, setMode] = useState<'read' | 'correct'>('read');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const look = useCallback(async (): Promise<Open | null> => {
    const mine = await loadMine(self, d.areaId);
    const entry = mine.entries.find((e) => e.registrationId === own.registrationId);
    if (entry === undefined) return null;
    const key = await placeKey(caller, entry).catch(() => null);
    return { entry, key, values: key === null ? new Map() : await openMine(entry, key), notes: mine.notes };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `self` is made anew with each drawing; it is the same person as long as `caller` is
  }, [caller, d.areaId, d.version, own.registrationId, own.agreed]);
  useEffect(() => {
    let live = true;
    look().then((found) => { if (live) setAt(found ?? 'failed'); }, () => { if (live) setAt('failed'); });
    return () => { live = false; };
  }, [look]);

  const outcome = useMemo((): Outcome => {
    const all = { ...Object.fromEntries(at !== null && at !== 'failed' ? at.values : []), ...typed };
    return isMinor(d.entries, all, new Date()) === true ? { ...PLAIN, required: new Set(d.entries.filter((e) => e.required && e.when === 'minor').map((e) => e.id)) } : PLAIN;
  }, [at, typed, d]);
  const fields = useMemo(() => fieldsOf(d, t('groupEntry.need.minor')), [d, t]);

  if (at === null) return <Loading label={t('groupHome.opening')} lines={3} />;
  if (at === 'failed') return <p className="gs-hint">{t('groupEntry.data.notRead')}</p>;
  const { entry, key, values } = at;

  /** Sends, writes down for the others what they may see now, and reads everything again. `true`: done. */
  const send = async (answers: Record<string, string>, agreed: boolean | null): Promise<boolean> => {
    if (key === null) return false;
    setBusy(true); setFailed(null); setSaid(null);
    try {
      await sendAnswers(self, d, entry, key, answers, agreed);
      const next = await look();
      if (next !== null) await showMine(self, caller, d, next.entry, next.values, own.named && agreed === null, Object.keys(answers).length > 0).catch(() => undefined);
      if (next !== null) setAt(next);
      setTyped({}); setMode('read');
      await onChanged();
      return true;
    } catch (e) {
      setFailed(why(e, t));
      if ((e as { detail?: { code?: unknown } | null }).detail?.code === 'changed') await onChanged();
      return false;
    } finally { setBusy(false); }
  };

  const answered = d.entries.flatMap((e) => { const value = shownAnswer(e.kind, values.get(e.id) ?? ''); return value === '' ? [] : [{ id: e.id, label: e.label, value }]; });
  const older = entry.older.flatMap((o) => { const value = shownAnswer(o.kind, values.get(o.id) ?? ''); return value === '' ? [] : [{ id: o.id, label: o.label, value }]; });
  const cleared = d.entries.filter((e) => entry.cleared.includes(e.id));
  const all = { ...Object.fromEntries(values), ...typed };
  const lacks = missingOf(d.entries, all).filter((e) => typed[e.id] !== undefined);

  const correct = (e: FormEvent) => {
    e.preventDefault();
    const changed = Object.fromEntries(Object.entries(typed).filter(([id, value]) => value.trim() !== '' && value.trim() !== (values.get(id) ?? '')));
    if (lacks.length > 0) { setFailed(t('groupEntry.enter.lacks', { what: listed(lacks.map((x) => x.label), t.locale) })); return; }
    if (Object.keys(changed).length === 0) { setMode('read'); setTyped({}); return; }
    void send(changed, null).then((ok) => { if (ok) setSaid(t('groupEntry.data.saved')); });
  };

  return (
    <div className="ge-data" data-my-data={entry.registrationId}>
      {key !== null && entry.askedVersion > 0 && somethingNew(entry) && mode === 'read' && <News key={d.version} d={d} entry={entry} values={values} busy={busy} onSend={send} />}
      <h3 className="ge-label">{t('groupEntry.data.title')}</h3>
      {mode === 'read' ? (
        <>
          {key === null && <p className="gs-hint">{t('groupEntry.data.closed')}</p>}
          {key !== null && answered.length === 0 && <p className="gs-hint">{t('groupEntry.data.none')}</p>}
          {answered.length > 0 && <dl className="ge-answers">{answered.map((a) => <div key={a.id} data-my-answer={a.id}><dt>{a.label}</dt><dd>{saidDay(a.value, t.locale)}</dd></div>)}</dl>}
          {older.length > 0 && <><p className="ge-who">{t('groupEntry.data.older')}</p><dl className="ge-answers" data-my-older="">{older.map((a) => <div key={a.id}><dt>{a.label}</dt><dd>{saidDay(a.value, t.locale)}</dd></div>)}</dl></>}
          {cleared.length > 0 && <p className="ge-who" data-my-cleared="">{t('groupEntry.data.cleared', { what: listed(cleared.map((e) => e.label), t.locale) })}</p>}
          {at.notes && <p className="ge-who" data-my-notes="">{t('groupEntry.data.notes')}</p>}
          {said !== null && <p className="gs-note" role="status">{said}</p>}
          {key !== null && <p><button type="button" className="wk-link-btn" data-my-correct="" onClick={() => { setSaid(null); setFailed(null); setMode('correct'); }}>{t('groupEntry.data.correct')}</button></p>}
        </>
      ) : (
        <form className="wk-form ge-form" noValidate onSubmit={correct}>
          <FormFlow items={d.entries.map((e) => ({ type: 'field' as const, id: e.id }))} fields={fields} answers={all} outcome={outcome} onAnswer={(id, value) => setTyped((had) => ({ ...had, [id]: value }))} />
          <div className="wk-actions">
            <button type="submit" className="wk-btn" disabled={busy} data-my-save="">{t(busy ? 'groupEntry.enter.sending' : 'common.save')}</button>
            <button type="button" className="wk-link-btn" onClick={() => { setMode('read'); setTyped({}); setFailed(null); }}>{t('common.cancel')}</button>
          </div>
        </form>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}

/**
 * What has come since. New questions with who reads the answers, what the others would see from now on, and everything else that is different.
 * Two buttons where there is something to decide: the second one says that everything stays as it was, and that is what happens. Where there
 * is only something to read, nothing "stays as it was", and nobody says so.
 */
function News({ d, entry, values, busy, onSend }: {
  readonly d: Entrance; readonly entry: MyEntry; readonly values: ReadonlyMap<string, string>; readonly busy: boolean;
  readonly onSend: (answers: Record<string, string>, agreed: boolean | null) => Promise<boolean>;
}) {
  const t = useT();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [taken, setTaken] = useState<ReadonlySet<string>>(new Set());
  const [agreed, setAgreed] = useState(false);
  const [asked, setAsked] = useState(false);
  const of = (ids: readonly string[]): readonly Asked[] => d.entries.filter((e) => ids.includes(e.id));
  const { news } = entry;
  /* Needed now and never answered: asked like a new one. */
  const added = d.entries.filter((e) => news.added.includes(e.id) || (news.required.includes(e.id) && (values.get(e.id) ?? '').trim() === ''));
  const shown = of(news.shown), purpose = of(news.purpose), details = of(news.details), until = of(news.until);
  const needed = of(news.required).filter((e) => !added.includes(e));
  const oldWords = new Map(news.wording.map((x) => [x.id, x.before]));
  const wording = d.entries.filter((e) => oldWords.has(e.id));
  /* The others saw it already, under other words: that is another question than whether they may see it at all. */
  const renamed = entry.agreed && shown.length > 0 && shown.every((e) => oldWords.has(e.id) && entry.allowed.some((a) => a.id === e.id));
  const decides = added.length + shown.length > 0;
  const before = new Map<string, { readonly label: string; readonly kind: FieldKind }>([...d.entries.map((e) => [e.id, e] as const), ...entry.older.map((o) => [o.id, { label: o.label, kind: o.kind as FieldKind }] as const)]);
  /* The old answer is offered, never taken along by itself: the new question has other readers. */
  const offers = added.flatMap((e) => {
    const was = e.replaces === null ? undefined : before.get(e.replaces);
    const value = e.replaces === null ? undefined : values.get(e.replaces);
    return was === undefined || value === undefined || was.kind !== e.kind ? [] : [{ to: e, label: was.label, value }];
  });
  const all = { ...Object.fromEntries(values), ...typed };
  const lacks = missingOf(d.entries, all).filter((e) => added.some((a) => a.id === e.id));
  const fields = fieldsOf(d, t('groupEntry.need.minor'));
  const open = added.filter((e) => !taken.has(e.id));

  return (
    <form className="wk-form ge-form ge-news" noValidate data-entry-news={d.version} onSubmit={(e) => {
      e.preventDefault(); setAsked(true);
      if (lacks.length === 0) void onSend(Object.fromEntries(Object.entries(typed).filter(([, v]) => v.trim() !== '')), shown.length > 0 && agreed ? true : null);
    }}>
      <h3 className="ge-label" data-news-title={decides ? 'asks' : 'told'}>{t(decides ? 'groupEntry.news.title' : 'groupEntry.news.changed')}</h3>
      {added.length > 0 && <ul className="ge-list"><Sentences of={{ ...d, entries: added }} /></ul>}
      {offers.map((o) => (
        <label key={o.to.id} className="wk-check" data-news-take={o.to.id}>
          <input type="checkbox" checked={taken.has(o.to.id)} onChange={(e) => {
            const on = e.target.checked;
            setTaken((had) => { const next = new Set(had); if (on) next.add(o.to.id); else next.delete(o.to.id); return next; });
            setTyped((had) => { const next = { ...had }; if (on) next[o.to.id] = o.value; else delete next[o.to.id]; return next; });
          }} />
          <span>{t('groupEntry.news.take', { what: o.label, value: saidDay(shownAnswer(o.to.kind, o.value), t.locale) })}</span>
        </label>
      ))}
      {open.length > 0 && <FormFlow items={open.map((e) => ({ type: 'field' as const, id: e.id }))} fields={fields} answers={typed} outcome={PLAIN} onAnswer={(id, value) => setTyped((had) => ({ ...had, [id]: value }))} />}
      {wording.map((e) => <p key={e.id} className="ge-who" data-news-wording={e.id}>{t('groupEntry.news.wording', { before: oldWords.get(e.id)!, what: e.label })}</p>)}
      {purpose.map((e) => <p key={e.id} className="ge-who">{t('groupEntry.news.purpose', { what: e.label, purpose: e.purpose })}</p>)}
      {details.map((e) => <p key={e.id} className="ge-who" data-news-details={e.id}>{t('groupEntry.news.details', { what: e.label })}{e.help !== null && e.help !== '' && <> {e.help}</>}{e.options !== null && e.options.length > 0 && <> {t('groupEntry.news.options', { list: listed(e.options, t.locale) })}</>}</p>)}
      {needed.map((e) => <p key={e.id} className="ge-who">{t('groupEntry.news.required', { what: e.label })}</p>)}
      {until.map((e) => <p key={e.id} className="ge-who" data-news-until={e.id}>{e.until === null ? t('groupEntry.news.untilNone', { what: e.label }) : typeof e.until === 'string' ? t('groupEntry.news.untilDay', { what: e.label, day: saidDay(e.until, t.locale) }) : t('groupEntry.news.untilAfter', { what: e.label })}</p>)}
      {news.controller && d.controller !== null && <p className="ge-who" data-news-controller="">{t('groupEntry.news.controller', { name: d.controller.name })}</p>}
      {shown.length > 0 && (
        <label className="wk-check" data-news-agree="">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{t(renamed ? 'groupEntry.news.agreeWords' : entry.agreed ? 'groupEntry.news.agree' : 'groupEntry.enter.agree', { what: listed((entry.agreed ? shown : d.entries.filter((e) => e.shown)).map((e) => e.label), t.locale) })}</span>
        </label>
      )}
      {decides && <p className="ge-who" data-news-stays="">{t('groupEntry.news.stays')}</p>}
      {asked && lacks.length > 0 && <p className="wk-error" role="alert">{t('groupEntry.enter.lacks', { what: listed(lacks.map((e) => e.label), t.locale) })}</p>}
      <div className="wk-actions">
        {decides && <button type="submit" className="wk-btn" disabled={busy} data-news-send="">{t(busy ? 'groupEntry.enter.sending' : 'groupEntry.news.send')}</button>}
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-news-no="" onClick={() => { void onSend({}, null); }}>{t(decides ? 'groupEntry.news.no' : 'groupEntry.news.read')}</button>
      </div>
    </form>
  );
}
