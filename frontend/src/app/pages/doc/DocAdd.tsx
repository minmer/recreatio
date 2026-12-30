/**
 * 2026-12-29 — WHAT COMES HERE? Ten things, named by what they are; then only the question nobody but the author can answer (which calendar,
 * which form). Everything else decides itself and stands under "More".
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { isPart, type AreaRow } from '../../areas/area';
import { AreaPick } from '../../areas/AreaPick';
import type { ControllerInfo } from '../../areas/controllers';
import { loadProfile, type ProfileState } from '../../areas/profile';
import { createSignupForm, publishAreaFor } from '../../areas/kindCreate';
import { hueOf, hueOfCalendar } from '../../calendar/calendarModel';
import { loadCalendars, type CalendarRow } from '../../calendar/calendar';
import { PickCalendarItem } from '../../calendar/PickCalendar';
import { newId } from '../../core/ids';
import { useT } from '../../core/i18n';
import { keysFor } from '../../core/ringOf';
import { WorkspaceError, type Who } from '../../core/session';
import { PickLibrary, PickLibraryEntry } from '../../library/LibraryPick';
import { viewPath } from '../../routes';
import { Icon, type IconName } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { Post, Posts } from '../../ui/trail/Trail';
import { areasNow, modulesNow, useLoaded } from '../../workspace/viewData';
import type { LiveExample } from '../motion/liveExamples';
import type { DraftPart } from '../page';
import { contactOf, formsToShow, mapOf, partsOfFiles, placeIn } from './docMake';
import { newPart, THINGS, type Thing } from './docModel';
import { FILES, PickFiles } from './DocWrite';

const ICON: Readonly<Record<Thing, IconName>> = {
  text: 'compose', picture: 'image', date: 'calendar', form: 'form', group: 'users', library: 'book', world: 'cap', contact: 'phone', map: 'map', drawing: 'play'
};

export interface AddContext {
  readonly path: string;
  readonly who: Who;
  readonly title: string;
  /** The group that answers for the page: the first guess wherever a group is asked. */
  readonly areaId: string | null;
  readonly controller: ControllerInfo | null;
}

/** What was chosen, and how the page goes on: `open` — write in it, `more` — it needs its settings. */
export interface Added { readonly parts: readonly DraftPart[]; readonly then?: 'open' | 'more' }

export function DocAdd({ ctx, only, onAdd, onClose }: {
  readonly ctx: AddContext;
  /** Straight to the question of one thing: another calendar, another form for a thing that stands there. */
  readonly only?: Thing;
  readonly onAdd: (added: Added) => void;
  readonly onClose: () => void;
}) {
  const t = useT();
  const [thing, setThing] = useState<Thing | null>(only ?? null);
  const add = (kind: string, config: Record<string, string>, moduleId: string | null = null, then?: Added['then']) =>
    onAdd({ parts: [newPart(newId(), kind, config, moduleId)], ...(then === undefined ? {} : { then }) });

  const choose = (one: Thing) => (one === 'text' ? add('text', { title: '', body: '' }, null, 'open') : setThing(one));
  return (
    <Modal title={t(thing === null ? 'pageDocEdit.add.title' : `pageDocEdit.add.${thing}.ask`)} onClose={onClose}>
      {thing === null ? (
        <ul className="pd-things">
          {THINGS.map((one) => (
            <li key={one}>
              {one === 'picture'
                ? <PickFiles path={ctx.path} many accept={FILES} label={t('pageDocEdit.add.picture.name')} className="pd-thing-btn" onDone={(files) => onAdd({ parts: partsOfFiles(files, newId) })} />
                : <button type="button" className="pd-thing-btn" data-thing={one} onClick={() => choose(one)}><Icon name={ICON[one]} /><span>{t(`pageDocEdit.add.${one}.name`)}</span></button>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="pd-question" data-question={thing}>
          {thing === 'picture' && <PickFiles path={ctx.path} many accept={FILES} label={t('pageDocEdit.add.picture.name')} className="wk-btn" onDone={(files) => onAdd({ parts: partsOfFiles(files, newId) })} />}
          {thing === 'date' && <Dates add={add} />}
          {thing === 'form' && <Forms ctx={ctx} add={add} />}
          {thing === 'group' && <Groups ctx={ctx} add={add} />}
          {thing === 'library' && <LibraryText add={add} />}
          {thing === 'world' && <World add={add} />}
          {thing === 'contact' && <Contact ctx={ctx} add={add} />}
          {thing === 'map' && <Place add={add} />}
          {thing === 'drawing' && <Drawing add={add} />}
        </div>
      )}
    </Modal>
  );
}

type Add = (kind: string, config: Record<string, string>, moduleId?: string | null, then?: Added['then']) => void;

/** Something there is nothing of yet: said, with the way to make it. */
const None = ({ children, href, link }: { children: ReactNode; href?: string; link?: string }) => (
  <p className="pd-says">{children}{href !== undefined && <> <a className="wk-link" href={href}>{link}</a></>}</p>
);

/* -- Dates ------------------------------------------------------------------------------------------------ */

const calendarName = (c: CalendarRow): string => [...new Set([c.title, c.areaName])].join(', ');

function Dates({ add }: { add: Add }) {
  const t = useT();
  const rows = useLoaded(async () => (await loadCalendars()).calendars.filter((c) => c.archived !== true), []);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [one, setOne] = useState<string | null>(null);
  if (rows === undefined) return <Loading />;
  if (rows === null) return <None>{t('pageDoc.notReached')}</None>;
  const mass = rows.filter((c) => c.itemKind === 'mass');
  const other = rows.filter((c) => c.itemKind !== 'mass');
  const flip = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);

  if (one !== null) {
    return (
      <>
        <PickCalendarItem calendarId={one} value="" busy={false} withParts={false} onPick={(item) => { if (item !== '') add('program', { title: '', calendar: one, item, hide: '' }); }} />
        <a className="wk-line" href={viewPath('calendar')} data-new-date="">{t('pageDocEdit.add.date.newDate')}</a>
      </>
    );
  }
  return (
    <>
      {rows.length === 0 && <None href={viewPath('calendar')} link={t('pageDocEdit.add.date.make')}>{t('pageDocEdit.add.date.none')}</None>}
      {mass.length > 0 && (
        <Posts>{mass.map((c) => <Post key={c.calendarId} hue={hueOfCalendar(c.calendarId, c.areaId)} title={t('pageDocEdit.add.date.masses')} sub={calendarName(c)} onClick={() => add('masses', { title: '', calendar: c.calendarId, days: '7' })} />)}</Posts>
      )}
      {other.length > 0 && (
        <>
          <fieldset className="pd-choices">
            <legend>{t('pageDocEdit.add.date.list')}</legend>
            {other.map((c) => (
              <label key={c.calendarId} className="wk-check"><input type="checkbox" checked={chosen.includes(c.calendarId)} onChange={() => flip(c.calendarId)} /><span>{calendarName(c)}</span></label>
            ))}
          </fieldset>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={chosen.length === 0} data-dates-go="" onClick={() => add('calendar', { title: '', calendars: chosen.join(',') })}>{t('pageDocEdit.add.date.show')}</button>
          </div>
        </>
      )}
      {rows.length > 0 && (
        <details className="wk-fold">
          <summary>{t('pageDocEdit.add.date.oneDate')}</summary>
          <Posts>{rows.map((c) => <Post key={c.calendarId} hue={hueOfCalendar(c.calendarId, c.areaId)} title={calendarName(c)} onClick={() => setOne(c.calendarId)} />)}</Posts>
        </details>
      )}
      <button type="button" className="wk-link-btn" onClick={() => add('slots', { title: '', resource: '' }, null, 'more')}>{t('pageDocEdit.add.date.slots')}</button>
    </>
  );
}

/* -- A form ------------------------------------------------------------------------------------------------ */

function Forms({ ctx, add }: { ctx: AddContext; add: Add }) {
  const t = useT();
  const data = useLoaded(async () => ({ forms: formsToShow(await modulesNow()), areas: await areasNow() }), []);
  const [area, setArea] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (data === undefined) return <Loading />;
  if (data === null) return <None>{t('pageDoc.notReached')}</None>;
  const mine = data.areas.filter((a) => a.myLevel === 'admin' && a.personal !== true && a.ownChat == null);
  const into = area || (mine.some((a) => a.areaId === ctx.areaId) ? ctx.areaId! : mine.length === 1 ? mine[0].areaId : '');
  const make = async () => {
    setFailed(null);
    setBusy(t('pageDocEdit.add.form.making'));
    try {
      const { ring } = await keysFor(ctx.who);
      if (ring === null) throw new WorkspaceError(t('pageDocEdit.needKeys'));
      const parent = data.areas.find((a) => a.areaId === into)?.parentAreaId ?? null;
      const made = await createSignupForm(ctx.who, ring, { areaId: into, name: ctx.title, publishTo: publishAreaFor(data.areas, parent, into), onStage: setBusy });
      add('form', {}, made.formId);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'));
      setBusy(null);
    }
  };
  return (
    <>
      {data.forms.length > 0 && (
        <Posts>{data.forms.map((m) => (
          <Post key={m.moduleId} plain={m.areaId === null} hue={m.areaId === null ? undefined : hueOf(m.areaId)} title={m.name}
            sub={[m.areaName ?? '', m.closed ? t('pageDocEdit.add.form.closed') : ''].filter((s) => s !== '').join(', ')} onClick={() => add('form', {}, m.moduleId)} />
        ))}</Posts>
      )}
      <section className="pd-new">
        <h3>{t('pageDocEdit.add.form.new')}</h3>
        <p className="pd-says">{t('pageDocEdit.add.form.newSays')}</p>
        {mine.length === 0 ? <None href={viewPath('areas', 'new')} link={t('pageDocEdit.add.group.make')}>{t('pageDocEdit.add.form.noArea')}</None> : (
          <>
            <div className="wk-field"><span>{t('pageDocEdit.add.form.area')}</span><AreaPick label={t('pageDocEdit.add.form.area')} areas={data.areas} only={mine} value={into} onChange={setArea} disabled={busy !== null} /></div>
            <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy !== null || into === ''} onClick={() => void make()}>{busy ?? t('pageDocEdit.add.form.make')}</button></div>
          </>
        )}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </section>
    </>
  );
}

/* -- Groups and events --------------------------------------------------------------------------------------- */

/** The groups of this account with their kind. The kind of a group stands in its profile, asked for each. */
export function useProfiles(areas: readonly AreaRow[] | null | undefined): ReadonlyMap<string, ProfileState> | null {
  const [map, setMap] = useState<ReadonlyMap<string, ProfileState> | null>(null);
  useEffect(() => {
    if (areas == null) return undefined;
    let alive = true;
    void (async () => {
      const out = new Map<string, ProfileState>();
      const list = areas.slice(0, 80);
      for (let i = 0; i < list.length && alive; i += 8) {
        await Promise.all(list.slice(i, i + 8).map((a) => loadProfile(a.areaId).then((s) => { out.set(a.areaId, s); }, () => undefined)));
        if (alive) setMap(new Map(out));
      }
      if (alive) setMap(new Map(out));
    })();
    return () => { alive = false; };
  }, [areas]);
  return map;
}

export const realGroups = (areas: readonly AreaRow[]): readonly AreaRow[] => areas.filter((a) => a.personal !== true && a.ownChat == null && !isPart(a));

function Groups({ ctx, add }: { ctx: AddContext; add: Add }) {
  const t = useT();
  const areas = useLoaded(async () => realGroups(await areasNow()), []);
  const profiles = useProfiles(areas);
  const [from, setFrom] = useState('');
  if (areas === undefined) return <Loading />;
  if (areas === null) return <None>{t('pageDoc.notReached')}</None>;
  const top = from || (areas.some((a) => a.areaId === ctx.areaId) ? ctx.areaId! : areas.find((a) => a.parentAreaId === null)?.areaId ?? '');
  const list = (type: string) => add('events', { title: '', type, areas: top, deep: 'yes', kind: '', when: 'coming', limit: '12' });
  const single = areas.filter((a) => profiles?.get(a.areaId)?.profile != null);
  return (
    <>
      {areas.length === 0 ? <None href={viewPath('areas', 'new')} link={t('pageDocEdit.add.group.make')}>{t('pageDocEdit.add.group.none')}</None> : (
        <section className="pd-new">
          <h3>{t('pageDocEdit.add.group.all')}</h3>
          <div className="wk-field"><span>{t('pageDocEdit.add.group.of')}</span><AreaPick label={t('pageDocEdit.add.group.of')} areas={areas} value={top} onChange={setFrom} /></div>
          <Posts>
            <Post plain title={t('pageDoc.kinds.event')} sub={t('pageDocEdit.add.group.eventsSay')} onClick={() => list('event')} />
            <Post plain title={t('pageDoc.kinds.group')} sub={t('pageDocEdit.add.group.groupsSay')} onClick={() => list('group')} />
          </Posts>
        </section>
      )}
      {areas.length > 0 && profiles === null && <Loading />}
      {single.length > 0 && (
        <section className="pd-new">
          <h3>{t('pageDocEdit.add.group.one')}</h3>
          <Posts>{single.map((a) => (
            <Post key={a.areaId} hue={hueOf(a.areaId)} title={a.name} sub={t(`pageDocEdit.kind.${profiles!.get(a.areaId)!.profile!.kind}`)} onClick={() => add('event', { title: '', area: a.areaId })} />
          ))}</Posts>
        </section>
      )}
    </>
  );
}

/* -- Library, world ------------------------------------------------------------------------------------------- */

function LibraryText({ add }: { add: Add }) {
  const t = useT();
  const [from, setFrom] = useState('');
  const [books, setBooks] = useState('');
  return (
    <>
      <label className="wk-field"><span>{t('pageDocEdit.add.library.own')}</span><PickLibrary kind="writing" value={from} busy={false} onPick={setFrom} /></label>
      {from !== '' && <label className="wk-field"><span>{t('pageDocEdit.add.library.which')}</span><PickLibraryEntry library={from} kinds={['text']} value="" busy={false} none={t('pageDocEdit.choose')} onPick={(entry) => { if (entry !== '') add('writing', { scriptorium: from, entry }); }} /></label>}
      <details className="wk-fold">
        <summary>{t('pageDocEdit.add.library.quote')}</summary>
        <label className="wk-field"><span>{t('pageDocEdit.add.library.from')}</span><PickLibrary value={books} busy={false} onPick={setBooks} /></label>
        <div className="wk-actions"><button type="button" className="wk-btn" disabled={books === ''} onClick={() => add('quotes', { title: '', library: books, work: '' })}>{t('pageDocEdit.add.library.quoteGo')}</button></div>
      </details>
      <p className="pd-says">{t('pageDocEdit.add.library.song')}</p>
    </>
  );
}

function World({ add }: { add: Add }) {
  const t = useT();
  return (
    <>
      <label className="wk-field"><span>{t('pageDocEdit.add.world.which')}</span><PickLibrary kind="knowledge" value="" busy={false} onPick={(library) => { if (library !== '') add('cogita-choose', { title: '', library }); }} /></label>
      <p className="pd-says">{t('pageDocEdit.add.world.says')}</p>
    </>
  );
}

/* -- Contact, a place, a drawing -------------------------------------------------------------------------------- */

function Contact({ ctx, add }: { ctx: AddContext; add: Add }) {
  const t = useT();
  const from = ctx.controller;
  const known = [from?.address, from?.phone, from?.email].filter((s) => s != null && s !== '').join(', ');
  return (
    <Posts>
      <Post plain title={t('pageDocEdit.add.contact.contact')} sub={known || t('pageDocEdit.add.contact.contactSays')} onClick={() => add('contact', contactOf(from), null, known === '' ? 'open' : undefined)} />
      <Post plain title={t('pageDocEdit.add.contact.hours')} sub={t('pageDocEdit.add.contact.hoursSays')} onClick={() => add('hours', { title: '', body: '' }, null, 'open')} />
      <Post plain title={t('pageDocEdit.add.contact.writeUs')} sub={t('pageDocEdit.add.contact.writeUsSays')} onClick={() => add('seat-ask', { title: '' }, null, 'more')} />
    </Posts>
  );
}

function Place({ add }: { add: Add }) {
  const t = useT();
  const [said, setSaid] = useState('');
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const at = placeIn(said);
  const here = () => {
    setFailed(null);
    navigator.geolocation?.getCurrentPosition(
      (p) => setSaid(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`), () => setFailed(t('pageDocEdit.add.map.noHere')), { enableHighAccuracy: true, timeout: 15_000 });
  };
  return (
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); if (at !== null) add('map', { title: '', intro: '', ...mapOf(at, name.trim() || t('pageDocEdit.add.map.here')) }); }}>
      <label className="wk-field"><span>{t('pageDocEdit.add.map.placeName')}</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="wk-field"><span>{t('pageDocEdit.add.map.where')}</span><input value={said} inputMode="url" autoComplete="off" placeholder="50.0614, 19.9372" onChange={(e) => setSaid(e.target.value)} /><small className="pd-says">{t('pageDocEdit.add.map.whereHint')}</small></label>
      {said.trim() !== '' && at === null && <p className="wk-blocker" role="status">{t('pageDocEdit.add.map.unread')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={at === null}>{t('pageDocEdit.add.map.go')}</button>
        {typeof navigator !== 'undefined' && 'geolocation' in navigator && <button type="button" className="wk-link-btn" onClick={here}>{t('pageDocEdit.add.map.useHere')}</button>}
      </div>
    </form>
  );
}

/** A finished drawing to begin with; an own one (as JSON, or written by an assistant) goes in under "More". */
function Drawing({ add }: { add: Add }) {
  const t = useT();
  const list = useLoaded<readonly LiveExample[]>(async () => (await import('../motion/liveExamples')).LIVE_EXAMPLES, []);
  const rows = useMemo(() => list ?? [], [list]);
  const config = (drawing: Readonly<Record<string, unknown>>): Record<string, string> =>
    Object.fromEntries(Object.entries(drawing).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  if (list === undefined) return <Loading />;
  return (
    <>
      <Posts>
        <Post plain main title={t('pageDocEdit.add.drawing.own')} sub={t('pageDocEdit.add.drawing.ownSays')} onClick={() => add('animation', {}, null, 'more')} />
        <Post plain title={t('pageDocEdit.add.drawing.lab')} sub={t('pageDocEdit.add.drawing.labSays')} onClick={() => add('lab2d', {}, null, 'more')} />
      </Posts>
      {rows.length > 0 && <h3 className="pd-small-h">{t('pageDocEdit.add.drawing.examples')}</h3>}
      <Posts>{rows.map((x) => <Post key={x.key} plain title={x.title} sub={x.says} onClick={() => add('animation', config(x.drawing))} />)}</Posts>
    </>
  );
}
