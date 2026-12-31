/**
 * `#/moje/<group>/czesc/<part>` — A PROTECTED PART OF THE GROUP (0170), for whoever reads it: "For the leaders" and "Personal data". Who is in
 * and what they answered, what is missing, the notes of whoever leads, what else lies in this part. And, on the first page of the group, one
 * line for each of them (`InsideParts`).
 */

import { useCallback, useEffect, useState } from 'react';

import { fmtDate, useT } from '../../core/i18n';
import { Unreachable, WorkspaceError } from '../../core/session';
import { linesOf, thingSources, type ThingLine } from '../../people/things';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Part, Post, Posts } from '../../ui/trail/Trail';
import { Away } from '../bits';
import { accountCaller, groupDocOf, type AccountCaller, type Caller } from '../caller';
import { positionsOf } from '../people';
import { beforeCount, beginNotes, clearAnswers, loadInside, partPath, partTitle, readPart, writeNote, type Inside, type Overdue, type PartPerson, type PartView } from './inside';
import { saidDay, entryFeatures, listed, offersEntry } from './model';
import './entry.css';

/* -- On the first page of the group ---------------------------------------------------------------------------------------------- */

/** One line for each part this account reads. Nothing at all for whoever only takes part. */
export function InsideParts({ caller }: { readonly caller: Caller }) {
  const t = useT();
  const [inside, setInside] = useState<Inside | null>(null);
  useEffect(() => {
    let live = true;
    setInside(null);
    if (caller.kind !== 'account') return;
    void entryFeatures().then((f) => (offersEntry(f) ? loadInside(caller.areaId) : null)).then((found) => { if (live) setInside(found); }, () => undefined);
    return () => { live = false; };
  }, [caller]);
  if (caller.kind !== 'account' || inside === null || inside.version === 0) return null;
  const entered = inside.people.filter((p) => p.letIn);
  const groups = entered.filter((p) => p.group === true).length;
  const persons = entered.length - groups;
  const lacking = entered.filter((p) => p.missing.length > 0).length;
  const order = { leaders: 0, extra: 1, person: 2 } as const;
  return (
    <div data-group-parts="">
      <Part title={t('groupEntry.inside.title')}>
        <Posts>
          {[...inside.parts].sort((a, b) => order[a.part] - order[b.part]).map((p) => (
            <Post key={p.key} plain href={partPath(caller.areaId, p.key)} title={partTitle(p, caller.areas)}
              sub={[...(persons > 0 || groups === 0 ? [t('groupEntry.inside.people', { count: persons })] : []), ...(groups > 0 ? [t('groupEntry.inside.groups', { count: groups })] : []), ...(lacking > 0 ? [t('groupEntry.inside.lacking', { count: lacking })] : [])].join(' ')} />
          ))}
        </Posts>
        {inside.overdue.length > 0 && <p className="gs-note" data-part-overdue="">{t('groupEntry.inside.overdue')} <a className="wk-link" href={partPath(caller.areaId, 'person')}>{t('groupEntry.mine.look')}</a></p>}
      </Part>
    </div>
  );
}

/* -- The page ----------------------------------------------------------------------------------------------------------------------- */

interface Shown { readonly inside: Inside; readonly view: PartView; readonly things: readonly ThingLine[] }

const reason = (e: unknown, t: ReturnType<typeof useT>): string =>
  e instanceof Unreachable ? t('groupEntry.offline') : e instanceof WorkspaceError && e.message !== '' ? e.message : t('groupEntry.failed');

export function PartPage({ caller, part: key, back }: { readonly caller: AccountCaller; readonly part: string; readonly back: string }) {
  const t = useT();
  const [at, setAt] = useState<Shown | 'none' | 'away' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const look = useCallback(async () => {
    try {
      const inside = await loadInside(caller.areaId);
      const here = inside?.parts.find((p) => p.key === key);
      if (inside === null || here === undefined) { setAt('none'); return; }
      const own = await accountCaller(here.areaId, { who: caller.who, areas: caller.areas });
      const [view, things] = await Promise.all([
        groupDocOf(caller).then((doc) => positionsOf(doc, t.lang), () => []).then((held) => readPart(caller, inside, key, held)),
        own === null ? [] : Promise.all(thingSources().map((s) => linesOf(s, here.areaId, { signal: new AbortController().signal, caller: own, whole: false }))).then((all) => all.flatMap((l) => l ?? []))
      ]);
      /* The forms of the entry itself are what this page shows already. */
      const entryForms = [inside.formId, inside.notesId].map((id) => `form:${id}`.toLowerCase());
      setAt({ inside, view, things: things.filter((l) => !entryForms.includes(l.key.toLowerCase())) });
    } catch (e) { setAt((was) => (was !== null && typeof was !== 'string' ? was : e instanceof Unreachable ? 'away' : 'none')); setFailed(reason(e, t)); }
  }, [caller, key, t]);
  useEffect(() => { setAt(null); setFailed(null); void look(); }, [look]);

  if (at === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={5} /></div>;
  if (at === 'away') return <Away onAgain={() => { setAt(null); void look(); }} />;
  const top = <p className="ge-back"><a href={back}><Icon name="back" />{t('groupEntry.back')}</a></p>;
  if (at === 'none') return <div className="gs-page gs-plain" data-group-entry="part-none">{top}<h1 className="wk-h1">{t('groupEntry.inside.notYours')}</h1></div>;

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true); setFailed(null);
    try { await work(); await look(); return true; } catch (e) { setFailed(reason(e, t)); return false; } finally { setBusy(false); }
  };
  const { inside, view, things } = at;
  const part = inside.parts.find((p) => p.key === key)!;
  const before = beforeCount(inside);
  const mayBegin = inside.parts.some((p) => p.part === 'person' && p.leads);

  return (
    <div className="gs-page gs-plain" data-group-entry="part" data-part={key}>
      {top}
      <h1 className="wk-h1">{partTitle(part, caller.areas)}</h1>
      <p className="gs-say">{t(`groupEntry.inside.say.${part.part}`)}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}

      {part.part === 'person' && inside.overdue.length > 0 && (
        <Part title={t('groupEntry.over.title')}>
          <p className="gs-hint">{t('groupEntry.over.say')}</p>
          <ul className="ge-list">{inside.overdue.map((o) => <OverdueLine key={o.fieldId} one={o} busy={busy} onClear={() => act(() => clearAnswers(caller.areaId, o.fieldId))} />)}</ul>
        </Part>
      )}

      {inside.version === 0 ? <p className="gs-note">{t('groupEntry.inside.notDescribed')}</p> : (
        <Part title={t('groupHome.people.title')}>
          {view.people.length === 0 && <p className="gs-hint">{t('groupEntry.inside.nobody')}</p>}
          {part.part === 'leaders' && view.people.length > 0 && (inside.notesId === null
            ? mayBegin && <p className="gs-hint" data-notes-begin="">{t('groupEntry.notes.beginSay')} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { void act(() => beginNotes(caller, inside)); }}>{t('groupEntry.notes.begin')}</button></p>
            : <p className="gs-hint">{t('groupEntry.notes.say')}</p>)}
          <ul className="ge-list">
            {view.people.map((p) => (
              <PersonLine key={p.row.registrationId} p={p} busy={busy} note={part.part === 'leaders' && inside.notesId !== null && view.noteField !== null}
                onNote={(text) => act(() => writeNote(inside, view, p, text))} />
            ))}
          </ul>
          {before > 0 && <p className="gs-hint" data-part-before={before}>{t('groupEntry.inside.before', { count: before })}</p>}
        </Part>
      )}

      {things.length > 0 && (
        <Part title={t('groupEntry.inside.things')}>
          <Posts>{things.map((l) => <Post key={l.key} plain href={l.href ?? undefined} title={l.label} sub={l.note ?? undefined} />)}</Posts>
        </Part>
      )}
    </div>
  );
}

function PersonLine({ p, note, busy, onNote }: { readonly p: PartPerson; readonly note: boolean; readonly busy: boolean; readonly onNote: (text: string) => Promise<boolean> }) {
  const t = useT();
  const [writing, setWriting] = useState<string | null>(null);
  return (
    <li className="ge-one" data-part-person={p.row.registrationId}>
      <h3 className="ge-label">{p.name ?? t('groupEntry.inside.someone')}</h3>
      <p className="ge-who">
        {p.row.group === true && `${t('groupEntry.inside.whole')} · `}{p.words.length > 0 ? `${p.words.join(', ')} · ` : p.row.positions.length === 0 ? `${t('groupEntry.inside.noPosition')} · ` : ''}{t('groupEntry.inside.since', { day: fmtDate(new Date(p.row.at), { day: 'numeric', month: 'long', year: 'numeric' }) })}
      </p>
      {p.answers.length > 0 && <dl className="ge-answers">{p.answers.map((a) => <div key={a.id}><dt>{a.label}</dt><dd>{saidDay(a.value, t.locale)}</dd></div>)}</dl>}
      {p.missing.length > 0 && <p className="ge-lacks" data-part-missing={p.missing.length}>{t('groupEntry.inside.missing', { what: listed(p.missing, t.locale) })}</p>}
      {note && (writing === null ? (
        <>
          {p.note !== null && p.note.text !== '' && <p className="ge-note" data-part-note=""><b>{t('groupEntry.notes.title')}:</b> {p.note.text}</p>}
          <button type="button" className="wk-link-btn" data-note-write="" onClick={() => setWriting(p.note?.text ?? '')}>{t(p.note === null || p.note.text === '' ? 'groupEntry.notes.write' : 'groupEntry.notes.change')}</button>
        </>
      ) : (
        <form className="wk-form ge-form" onSubmit={(e) => { e.preventDefault(); void onNote(writing).then((ok) => { if (ok) setWriting(null); }); }}>
          <label className="wk-field"><span>{t('groupEntry.notes.title')}</span><textarea rows={3} maxLength={2000} value={writing} onChange={(e) => setWriting(e.target.value)} /></label>
          <div className="wk-actions">
            <button type="submit" className="wk-btn" disabled={busy || (p.note === null && writing.trim() === '')}>{t('common.save')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setWriting(null)}>{t('common.cancel')}</button>
          </div>
        </form>
      ))}
    </li>
  );
}

function OverdueLine({ one, busy, onClear }: { readonly one: Overdue; readonly busy: boolean; readonly onClear: () => Promise<boolean> }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  return (
    <li className="ge-one" data-overdue={one.fieldId}>
      <p className="ge-say">{t('groupEntry.over.line', { what: one.label, count: one.count })}</p>
      {typeof one.until === 'string' && <p className="ge-who">{t('groupEntry.until.day', { day: fmtDate(new Date(`${one.until}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>}
      {asking ? (
        <div className="ge-removing">
          <p>{t('groupEntry.over.sure', { what: one.label })}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} data-overdue-yes="" onClick={() => { void onClear(); }}>{t('groupEntry.over.yes')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setAsking(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : <button type="button" className="wk-link-btn" data-overdue-ask="" onClick={() => setAsking(true)}>{t('groupEntry.over.ask')}</button>}
    </li>
  );
}
