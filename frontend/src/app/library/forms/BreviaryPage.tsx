/**
 * THE BREVIARY AS A FORM — open it, see today, pray. It stands beside the present breviary (`liturgy/LiturgyHome.tsx`) behind the switch for the new sources and changes
 * nothing of it: the same collection, the same calendar and rules (`composeOffice`), the same choices of texts, read from where that one keeps them. A
 * choice made here holds while this page is open and is written nowhere.
 *
 * The first look shows only the day, the hours and the prayer. Everything else is one tap away ("More").
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { useRemembered, useRememberedAll } from '../../core/prefs';
import { viewPath } from '../../routes';
import { useCrumbs } from '../../shell/crumbTrail';
import { Loading } from '../../ui/Loading';
import { libraryKindOf, type OpenLibrary } from '../library';
import { useLibraryStore, type LibraryStore } from '../libraryStore';
import { addDays, contextOf, isDate, resolveLiturgicalDay, todayIn } from '../liturgy/calendar';
import { composeAllHours, composeOffice, type Composition } from '../liturgy/compose';
import { OFFICE_HOURS } from '../liturgy/defaults';
import { openPrint, printDocument } from '../liturgy/export';
import { roomOfStore } from '../liturgy/rooms';
import { DEFAULT_CONTEXT, type LitEntity } from '../liturgy/schema';
import { useOwnBook } from '../liturgy/show/ownSheets';
import { ShowActions } from '../liturgy/show/ShowActions';
import { ShowScreen } from '../liturgy/show/ShowScreen';
import { sourceOfHour } from '../liturgy/show/source';
import { breviaryPath, officeAt, ON_SCREEN, WHOLE_DAY, type Office } from './address';
import { setFetcher } from './fetchSlot';
import { hourForm } from './hour';
import { HourView } from './HourView';
import { groundOfEntries, shelfOf } from './shelf';
import { heldBack } from '../rights/goesOut';
import '../liturgy/liturgy.css';
import './forms.css';

const ComparePanel = lazy(() => import('./ComparePanel'));
setFetcher(lazy(() => import('./OfficeFetch')));
const PICK = 'lit.pick:', LETTERS = ['', 'large', 'larger'] as const;

export default function BreviaryPage({ me, libraries, trail }: { me: Me; libraries: readonly OpenLibrary[]; trail: readonly string[] }) {
  const t = useT(), all = libraries.filter((l) => libraryKindOf(l) === 'liturgy');
  const [last, setLast] = useRemembered('breviary.library', ''), library = all.find((l) => l.libraryId === trail[0]) ?? all.find((l) => l.libraryId === last) ?? all[0];
  useCrumbs([{ label: t('arrangements.breviary.title'), href: null }]);
  if (library === undefined) return <div className="brv"><h1 className="wk-h1">{t('arrangements.breviary.title')}</h1><p className="wk-empty">{t('arrangements.breviary.none')}</p></div>;
  return <Collection key={library.libraryId} me={me} library={library} others={all.filter((l) => l !== library)} trail={trail.slice(1)} onHere={all.length > 1 && last !== library.libraryId ? () => setLast(library.libraryId) : undefined} />;
}

function Collection({ me, library, others, trail, onHere }: { me: Me; library: OpenLibrary; others: readonly OpenLibrary[]; trail: readonly string[]; onHere?: () => void }) {
  const { store, failed } = useLibraryStore(me.ring, library), t = useT();
  /* next time without a name the same collection opens */
  useEffect(() => { onHere?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!store || !store.loaded) return failed ? <p className="wk-error">{failed}</p> : <Loading label={t('common.loading')} />;
  return <Day me={me} library={library} others={others} store={store} trail={trail} />;
}

function Day({ me, library, others, store, trail }: { me: Me; library: OpenLibrary; others: readonly OpenLibrary[]; store: LibraryStore; trail: readonly string[] }) {
  const t = useT(), { room } = roomOfStore(store), entities = room.entities;
  const [profile, setProfile] = useRemembered('breviary.profile', ''), [choir, setChoir] = useRemembered('breviary.choir', 'alone'), [letters, setLetters] = useRemembered('breviary.letters', '');
  const [optional, setOptional] = useState<{ readonly date: string; readonly id: string }>({ date: '', id: '' }), [psalmody, setPsalmody] = useState<'current' | 'complementary'>('current');
  const today = todayIn(DEFAULT_CONTEXT.time_zone), date = isDate(trail[0] ?? '') ? trail[0]! : today;
  const [clock] = useState(() => officeAt(new Date().getHours()));
  const hour: Office | 'all' = trail[1] === WHOLE_DAY ? 'all' : OFFICE_HOURS.find((h) => h === trail[1]) ?? clock;
  const observance = optional.date === date ? optional.id : '', context = useMemo(() => contextOf(entities, profile, observance), [entities, profile, observance]);
  /* the choices are those of the present breviary; what is tapped here stays here */
  const kept = useRememberedAll(PICK), [picks, setPicks] = useState<Readonly<Record<string, string>>>({}), choices = useMemo(() => ({ ...kept, ...picks }), [kept, picks]);
  const onChoice = useMemo(() => (key: string, token: string) => setPicks((had) => ({ ...had, [key]: token })), []);
  const day = useMemo(() => resolveLiturgicalDay(date, context, entities), [date, context, entities]);
  const shelf = useMemo(() => shelfOf(store.ofKind('lit_text'), room.index), [room]); // eslint-disable-line react-hooks/exhaustive-deps
  const ground = useMemo(() => groundOfEntries((id) => store.own(id)), [room]); // eslint-disable-line react-hooks/exhaustive-deps
  const compositions = useMemo((): Composition[] => (hour === 'all' ? composeAllHours(date, context, entities, choices) : [composeOffice(date, hour, context, entities, { psalmody, choices })]), [date, hour, psalmody, context, entities, choices]);
  const forms = useMemo(() => compositions.map((c) => hourForm(c, shelf)), [compositions, shelf]);
  const [more, setMore] = useState(false);
  if (trail[2] === ON_SCREEN && compositions.length === 1) return <OnScreen composition={compositions[0]!} entities={entities} library={library} back={breviaryPath(library.libraryId, date, hour)} />;
  const to = (d: string) => breviaryPath(library.libraryId, d, hour);
  return (
    <section className={`lit-home brv is-${choir === 'two' ? 'two' : 'alone'}${letters === '' ? '' : ` has-${letters}`}`} data-breviary={date}>
      <header className="brv-head">
        <h1 className="wk-h1">{day.selected.title}</h1>
        <nav className="brv-days" aria-label={t('arrangements.breviary.days')}>
          <a className="wk-btn wk-btn-quiet" href={to(addDays(date, -1))} aria-label={t('arrangements.breviary.before')}>‹</a>
          <span className={`brv-date color-${day.selected.color}`}>{date === today ? t('arrangements.breviary.today', { date }) : date}</span>
          <a className="wk-btn wk-btn-quiet" href={to(addDays(date, 1))} aria-label={t('arrangements.breviary.after')}>›</a>
          {date !== today && <a className="wk-btn wk-btn-quiet" href={breviaryPath(library.libraryId, today, clock)}>{t('arrangements.breviary.backToday')}</a>}
          <button type="button" className="wk-btn wk-btn-quiet brv-more" aria-expanded={more} onClick={() => setMore(!more)}>{t('arrangements.breviary.more')}</button>
        </nav>
        <nav className="brv-hours" aria-label={t('liturgy.hour')}>
          {OFFICE_HOURS.map((h) => <a key={h} className="brv-hour" aria-current={h === hour ? 'page' : undefined} href={breviaryPath(library.libraryId, date, h as Office)}>{t(`liturgy.hours.${h}`)}</a>)}
          <a className="brv-hour" aria-current={hour === 'all' ? 'page' : undefined} href={breviaryPath(library.libraryId, date, 'all')}>{t('arrangements.breviary.whole')}</a>
        </nav>
        {(day.optional.length > 0 || day.commemorations.length > 0) && <label className="wk-field"><span>{t('liturgy.optional')}</span><select value={observance} onChange={(e) => setOptional({ date, id: e.target.value })}><option value="">{t('liturgy.ofDay')}</option>{[...day.optional, ...day.commemorations].map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
      </header>
      {more && (
        <div className="wk-panel brv-panel">
          <fieldset className="brv-set"><legend>{t('arrangements.breviary.how')}</legend>
            {(['alone', 'two'] as const).map((c) => <button key={c} type="button" className="lit-choice-one" aria-pressed={(choir === 'two' ? 'two' : 'alone') === c} onClick={() => setChoir(c)}>{t(`arrangements.breviary.${c}`)}</button>)}
          </fieldset>
          <fieldset className="brv-set"><legend>{t('arrangements.breviary.letters')}</legend>
            {LETTERS.map((l) => <button key={l} type="button" className="lit-choice-one" aria-pressed={letters === l} onClick={() => setLetters(l)}>{t(`arrangements.breviary.letter.${l || 'normal'}`)}</button>)}
          </fieldset>
          <div className="lit-controls">
            <label className="wk-field"><span>{t('liturgy.date')}</span><input type="date" value={date} min="1583-01-01" max="4099-12-31" onChange={(e) => { if (isDate(e.target.value)) window.location.hash = to(e.target.value).replace(/^#/, ''); }} /></label>
            <Calendar entities={entities} profile={profile} onChange={(p) => { setProfile(p); setOptional({ date: '', id: '' }); }} />
            {(hour === 'terce' || hour === 'sext' || hour === 'none') && <label className="wk-field"><span>{t('liturgy.psalmody')}</span><select value={psalmody} onChange={(e) => setPsalmody(e.target.value as 'current' | 'complementary')}><option value="current">{t('liturgy.currentPsalms')}</option><option value="complementary">{t('liturgy.complementaryPsalms')}</option></select></label>}
            {others.length > 0 && <label className="wk-field"><span>{t('arrangements.breviary.collection')}</span><select value={library.libraryId} onChange={(e) => { window.location.hash = breviaryPath(e.target.value, date, hour).replace(/^#/, ''); }}>{[library, ...others].map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}</select></label>}
          </div>
          {day.diagnostics.length > 0 && <p className="brv-quiet">{t('liturgy.calendarPartial')}</p>}
          {Object.keys(picks).length > 0 && <p className="brv-quiet">{t('arrangements.breviary.picked')}</p>}
          <Together me={me} library={library} store={store} compositions={compositions} entities={entities} date={date} hour={hour} />
          <Suspense fallback={<Loading />}><ComparePanel date={date} context={context} entities={entities} shelf={shelf} ground={ground} choices={choices} /></Suspense>
          <p><a href={viewPath('library', library.libraryId, 'calendar', date)}>{t('arrangements.breviary.present')}</a></p>
        </div>
      )}
      {forms.map((f) => <HourView key={f.hour} form={f} ground={ground} language={context.language} onChoice={onChoice} />)}
    </section>
  );
}

function Calendar({ entities, profile, onChange }: { entities: readonly LitEntity[]; profile: string; onChange: (id: string) => void }) {
  const t = useT(), all = useMemo(() => entities.filter((e) => e.entity_type === 'calendar_profile'), [entities]);
  return all.length === 0 ? null : <label className="wk-field"><span>{t('liturgy.profile')}</span><select value={all.some((e) => e.id === profile) ? profile : ''} onChange={(e) => onChange(e.target.value)}><option value="">{t('liturgy.poland')}</option>{all.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>;
}

/** Showing it to others, on a screen and on paper: what the present breviary does, called with its own rights. */
function Together({ me, library, store, compositions, entities, date, hour }: { me: Me; library: OpenLibrary; store: LibraryStore; compositions: readonly Composition[]; entities: readonly LitEntity[]; date: string; hour: Office | 'all' }) {
  const t = useT(), [error, setError] = useState(''), one = compositions.length === 1 ? compositions[0]! : undefined;
  const print = () => {
    const editions = new Set(compositions.flatMap((c) => c.slots.flatMap((s) => [...(s.editionId ? [s.editionId] : []), ...(s.antiphon ? [s.antiphon.editionId] : [])])));
    if (entities.some((e) => e.entity_type === 'text_edition' && editions.has(e.id) && !e.permitted_usage.includes('print'))) { setError(t('liturgy.errors.print_usage')); return; }
    /* … and, as on the present page, what a record of rights keeps back stays off paper */
    const held = heldBack([...new Set(compositions.flatMap((c) => c.slots.flatMap((s) => s.parts.map((p) => p.resourceId))))].map((text) => ({ libraryId: library.libraryId, text })));
    if (held.length > 0) { setError(t('rights.out.refused', { count: held.length, list: held.join(', ') })); return; }
    openPrint(printDocument([...compositions], 'A5')); setError('');
  };
  return (
    <div className="brv-together">
      {one !== undefined && one.slots.some((s) => s.parts.length > 0) && <ShowActions me={me} store={store} writes={library.writes} href={breviaryPath(library.libraryId, date, hour, true)} source={() => sourceOfHour(one, entities, library.libraryId)} />}
      <button type="button" className="wk-btn wk-btn-quiet" onClick={print}>{t('liturgy.printPdf')}</button>
      {error !== '' && <p className="wk-error">{error}</p>}
    </div>
  );
}

function OnScreen({ composition, entities, library, back }: { composition: Composition; entities: readonly LitEntity[]; library: OpenLibrary; back: string }) {
  const t = useT(), found = useMemo(() => sourceOfHour(composition, entities, library.libraryId), [composition, entities, library.libraryId]);
  const { doc, book } = useOwnBook(found);
  if (doc === null) return <><p className="wk-note">{t('liturgy.together.nothing')}</p><a href={back}>{t('liturgy.back')}</a></>;
  return <ShowScreen doc={doc} book={book} onClose={() => { window.location.hash = back.replace(/^#/, ''); }} />;
}
