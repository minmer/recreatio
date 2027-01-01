import { useMemo, useState, type ReactNode } from 'react';
import { loadVersions, type VersionRow } from '../../cogita/versions';
import type { Me } from '../../core/me';
import { useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { Loading } from '../../ui/Loading';
import { setValue, useRememberedAll } from '../../core/prefs';
import { CircleLine } from '../CircleUi';
import { toast } from '../../ui/dialogs';
import { collectionOut, heldBack } from '../rights/goesOut';
import { type OpenLibrary } from '../library';
import { useLibraryStore, type Entry, type LibraryStore } from '../libraryStore';
import { DEFAULT_CONTEXT, HOURS, KIND, type CalendarContext, type Hour, type LitEntity, type OfType, type TextResource, type Unit } from './schema';
import { dependencies, entitiesOf, indexOf, passageSource, resolveText, allUsageOf } from './resources';
import { inStanzas, layoutOf, modeOf, paragraphs, resourceLines, sliceOf, unitLines, type Line } from './text';
import { LinesView, PlainView, ViewSwitch, type View } from './LiturgyText';
import { effectiveEntities } from './defaults';
import { calendarRange, contextOf, isDate, PRECEDENCE, resolveLiturgicalDay, todayIn } from './calendar';
import { composeAllHours, composeOffice, type Composition } from './compose';
import { LiturgyJsonPanel } from './LiturgyJsonPanel';
import { download, offlineDocument, openPrint, printDocument } from './export';
import { slotTitle } from './slotTitle';
import { EditionLive, SlotWords } from './OwnHand';
import { ShowActions } from './show/ShowActions';
import { MusicOfSong } from './songs/SongMusic';
import { VersionsLink } from '../versions/VersionsLink';
import { SongsTab } from './songs/SongsTab';
import { ShowScreen } from './show/ShowScreen';
import { useOwnBook } from './show/ownSheets';
import { sourceOfHour, sourceOfText, type ShowSource } from './show/source';
import { docEntity, LITURGY_FORMAT, LITURGY_VERSION } from './liturgyJson';
import { commitImport } from './persistence';
import { Marker } from '../../ui/useMarker';
import './liturgy.css';

const TABS = ['resources', 'songs', 'calendar', 'import', 'history', 'settings'] as const;
/** `settings`: the Library's own settings (name, who sees it, deleting the collection), given by LibraryView. */
export function LiturgyHome({ me, library, trail, settings }: { me: Me; library: OpenLibrary; trail: readonly string[]; settings: (store: LibraryStore) => ReactNode }) {
  const { store, revision, failed } = useLibraryStore(me.ring, library);
  const t = useT();
  const own = useMemo(() => entitiesOf(store?.all() ?? []), [store, revision]);
  const entities = useMemo(() => effectiveEntities(own), [own]);
  if (!store || !store.loaded) return failed ? <p className="wk-error">{failed}</p> : <Loading label={t('common.loading')} />;
  const first = trail[0] ?? 'resources';
  const resourceId = first === 'resource' ? trail[1] : TABS.includes(first as typeof TABS[number]) ? undefined : first;
  if (first === 'screen') return <ScreenRoute entities={entities} library={library} trail={trail.slice(1)} />;
  const row = resourceId ? store.own(resourceId) : undefined;
  const selected = resourceId ? entities.find(e => e.id === row?.data.id || e.id === resourceId) : undefined;
  const tab = TABS.includes(first as typeof TABS[number]) ? first : 'resources';
  return <section className="lit-home">
    <p className="lit-eyebrow"><a href={viewPath('library')}>{t('library.list.title')}</a> / {t('liturgy.name')}</p>
    <h1 className="wk-h1">{library.name}</h1><p className="wk-lede">{t('liturgy.lede')}</p>
    <CircleLine library={library} store={store} rest={trail} />
    {failed && <p className="wk-note">{t('liturgy.cached')}</p>}
    <nav className="wk-tabs mo-bar" aria-label={t('liturgy.sections')}>{TABS.filter(name => name !== 'songs' || tab === 'songs' || own.some(e => e.entity_type === 'text_resource' && e.resource_type === 'hymn')).map(name => <a key={name} className={`wk-tab${!selected && tab === name ? ' wk-tab-on' : ''}`} href={viewPath('library', library.libraryId, name)}>{t(`liturgy.tabs.${name}`)}</a>)}<Marker on={selected ? '' : tab} /></nav>
    <div className="wk-panel">
      {selected ? <ResourceDetail key={selected.id} me={me} entity={selected} entities={entities} store={store} library={library} revision={revision} />
        : tab === 'calendar' ? <CalendarReader entities={entities} libraryId={library.libraryId} act={{ me, store, writes: library.writes }} initial={isDate(trail[1] ?? '') ? trail[1] : undefined} />
        : tab === 'songs' ? <SongsTab me={me} store={store} library={library} />
        : tab === 'import' ? <LiturgyJsonPanel store={store} library={library} revision={revision} open />
        : tab === 'history' ? <ImportHistory store={store} library={library} />
        : tab === 'settings' ? settings(store)
        : <ResourceList own={own} entities={entities} library={library} />}
    </div>
  </section>;
}
function ResourceList({ own, entities, library }: { own: LitEntity[]; entities: LitEntity[]; library: OpenLibrary }) {
  const t = useT(), [query, setQuery] = useState(''), [type, setType] = useState(''), [builtins, setBuiltins] = useState(false), [limit, setLimit] = useState(50);
  const found = (builtins ? entities : own).filter(e => (!type || e.entity_type === type) && `${e.title} ${e.id} ${'language' in e ? e.language : ''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <>
    <div className="lit-controls">
      <label className="wk-field"><span>{t('liturgy.search')}</span><input type="search" value={query} onChange={e => { setQuery(e.target.value); setLimit(50); }} /></label>
      <label className="wk-field"><span>{t('liturgy.type')}</span><select value={type} onChange={e => { setType(e.target.value); setLimit(50); }}><option value="">{t('liturgy.allTypes')}</option>{Object.keys(KIND).map(k => <option key={k} value={k}>{t(`liturgy.types.${k}`)}</option>)}</select></label>
    </div>
    <label className="lit-check"><input type="checkbox" checked={builtins} onChange={e => setBuiltins(e.target.checked)} />{t('liturgy.showDefaults')}</label>
    <p className="lit-meta">{t('liturgy.count', { count: found.length })}</p>
    {found.length === 0 && <div className="lit-empty"><h2>{t('liturgy.empty')}</h2><p>{t('liturgy.emptyHint')}</p>{library.writes && <a className="wk-btn" href={viewPath('library', library.libraryId, 'import')}>{t('liturgy.tabs.import')}</a>}</div>}
    <ul className="lit-resources">{found.slice(0, limit).map(e => <li key={e.id}><a href={viewPath('library', library.libraryId, 'resource', e.id)}><strong>{e.title}</strong><span>{t(`liturgy.types.${e.entity_type}`)} · {e.id}</span></a><span className={`lit-badge is-${e.status}`}>{t(`liturgy.status.${e.status}`)}</span></li>)}</ul>
    {found.length > limit && <button className="wk-btn wk-btn-quiet" onClick={() => setLimit(n => n + 50)}>{t('liturgy.more')}</button>}
    <aside className="lit-connect"><h2 className="wk-h2">{t('liturgy.cogita')}</h2><p>{t('liturgy.cogitaHint')}</p><a href={viewPath('knowledge')}>{t('liturgy.openCogita')} →</a></aside>
    {own.length > 0 && <div className="wk-actions"><button className="wk-btn wk-btn-quiet" onClick={() => { const { goes, stays } = collectionOut(own, library.libraryId); if (stays.length > 0) toast(t('rights.out.left', { count: stays.length, list: stays.slice(0, 8).join(', ') })); download('liturgy-offline.html', offlineDocument(library.name, goes), 'text/html'); }}>{t('liturgy.offline')}</button><a className="wk-btn wk-btn-quiet" href={viewPath('library', library.libraryId, 'import')}>{t('liturgy.tabs.import')}</a></div>}
  </>;
}
/** 2026-11-09 — ein Text in beiden Ansichten: fortlaufend (das Brzmienie) oder liturgisch (seine Teilung, gewählte bezeugte Teilung, ein Podział). */
export function ResourceText({ resource, entities, units, initialView = 'liturgical' }: { resource: TextResource; entities: readonly LitEntity[]; units?: readonly Unit[]; initialView?: View }) {
  const t = useT();
  const [view, setView] = useState<View>(initialView);
  const [layout, setLayout] = useState('');
  const [division, setDivision] = useState('');
  const index = useMemo(() => indexOf(entities), [entities]);
  const look = (id: string) => { const e = index.get(id); return e?.entity_type === 'text_resource' ? e : undefined; };
  /* Die Podziały dieses Texts: Fragmente desselben Werks und derselben Ausgabe, nach ihrem Namen gruppiert, in ihrer Reihenfolge. */
  const divisions = useMemo(() => {
    const groups = new Map<string, OfType<'passage_definition'>[]>();
    for (const e of entities) if (e.entity_type === 'passage_definition' && passageSource(e, index)?.id === resource.id) groups.set(e.division ?? e.id, [...(groups.get(e.division ?? e.id) ?? []), e]);
    return [...groups.entries()].map(([key, parts]) => [key, parts.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id))] as const);
  }, [entities, index, resource.id]);
  const mode = modeOf(resource.resource_type), choir = inStanzas(layoutOf(resource)) ? 'none' as const : 1 as const;
  const chosen = divisions.find(([key]) => key === division)?.[1];
  const sections: { label?: string; lines: Line[]; plain: string[] }[] = units !== undefined
    ? [{ lines: unitLines(resource.text, units, mode, { notes: resource.notes, choir }), plain: [units.map((u) => sliceOf(resource.text, u)).join(' ')] }]
    : chosen !== undefined
      ? chosen.map((p) => { const r = resolveText(p.id, index); const us = r?.units ?? []; return { label: p.part ?? p.title, lines: unitLines(resource.text, us, mode, { notes: [{ type: 'part' as const, text: p.part ?? p.title, at: 'start' }], choir }), plain: [us.map((u) => sliceOf(resource.text, u)).join(' ')] }; })
      : [{ lines: resourceLines(resource, { ...(layout === '' ? {} : { layout }), look }), plain: paragraphs(resource.text) }];
  const incipit = resource.incipit === undefined ? undefined : 'text' in resource.incipit ? resource.incipit.text : (() => { const u = layoutOf(resource).find((x) => x.id === (resource.incipit as { unit: string }).unit); return u === undefined ? undefined : sliceOf(resource.text, u); })();
  return <section className="lit-text" data-lit-resource={resource.id}>
    <div className="lit-controls">
      <ViewSwitch view={view} onChange={setView} />
      {units === undefined && (resource.layouts?.length ?? 0) > 0 && view === 'liturgical' && <label className="wk-field"><span>{t('liturgy.view.layout')}</span><select value={layout} onChange={(e) => setLayout(e.target.value)}><option value="">{t('liturgy.view.mainLayout')}</option>{resource.layouts!.map((l) => <option key={l.id} value={l.id}>{l.title ?? l.id}{l.source ? ` · ${l.source}` : ''}</option>)}</select></label>}
      {units === undefined && divisions.length > 0 && <label className="wk-field"><span>{t('liturgy.view.division')}</span><select value={division} onChange={(e) => setDivision(e.target.value)}><option value="">{t('liturgy.view.whole')}</option>{divisions.map(([key, parts]) => <option key={key} value={key}>{t('liturgy.view.divisionParts', { name: key, count: parts.length })}</option>)}</select></label>}
    </div>
    {(resource.origin || resource.reference || resource.biblical_reference || incipit || resource.intro_formula) && <dl className="lit-facts">
      {resource.origin && <div><dt>{t('liturgy.view.origin')}</dt><dd>{resource.origin}</dd></div>}
      {(resource.reference || resource.biblical_reference) && <div><dt>{t('liturgy.view.reference')}</dt><dd>{resource.reference ?? resource.biblical_reference}</dd></div>}
      {incipit && <div><dt>{t('liturgy.view.incipit')}</dt><dd>{incipit}</dd></div>}
      {resource.intro_formula && <div><dt>{t('liturgy.view.introFormula')}</dt><dd>{resource.intro_formula}</dd></div>}
    </dl>}
    <article className="lit-reading">
      {sections.map((s, i) => <div key={i}>{view === 'plain' ? <PlainView paragraphs={s.plain} /> : <LinesView lines={s.lines} />}</div>)}
    </article>
    {(resource.variants?.length ?? 0) > 0 && <details><summary>{t('liturgy.view.variants', { count: resource.variants!.length })}</summary><ul>{resource.variants!.map((v) => <li key={v.id}><strong>{v.id}</strong>{v.replaces ? ` (${v.replaces})` : ''}: {v.text}{v.when?.hours ? ` · ${v.when.hours.map((h) => t(`liturgy.hours.${h}`)).join(', ')}` : ''}{v.source ? ` · ${v.source}` : ''}</li>)}</ul></details>}
    {(resource.missing?.length ?? 0) > 0 && <div className="wk-note" data-lit-missing={resource.missing!.join(' ')}><strong>{t('liturgy.view.missing')}</strong><ul>{resource.missing!.map((m) => <li key={m}>{t(`liturgy.missing.${m}`)}</li>)}</ul></div>}
    {(resource.aliases?.length ?? 0) > 0 && <p className="lit-meta">{t('liturgy.view.aliases', { list: resource.aliases!.join(', ') })}</p>}
  </section>;
}
function ResourceDetail({ me, entity, entities, store, library, revision }: { me: Me; entity: LitEntity; entities: LitEntity[]; store: LibraryStore; library: OpenLibrary; revision: number }) {
  const t = useT(), [versions, setVersions] = useState<readonly VersionRow[] | null>(null), [failed, setFailed] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const index = indexOf(entities), resolved = resolveText(entity.id, index), uses = allUsageOf(entity.id, entities);
  /* Eine frühere Fassung zurück: als Import dieser Encja — geprüft wie jeder Import, gespeichert als neue Revision. */
  const restore = async (v: VersionRow, storedId: string) => {
    setBusy(true); setFailed(''); setNote('');
    try {
      const doc = await store.version(storedId, v);
      const old = doc && entitiesOf([doc])[0];
      if (!old) throw new Error(t('common.failed'));
      const cleared = Object.fromEntries(Object.keys(entity).filter((key) => !(key in old)).map((key) => [key, null]));
      const done = await commitImport(store, { format: LITURGY_FORMAT, version: LITURGY_VERSION, provenance: t('liturgy.restoredFrom', { version: v.version }), entities: [{ ...cleared, ...docEntity(old) }] }, library.areaPublic === true);
      setNote(done.saved === 0 ? t('liturgy.json.line.nothing') : t('liturgy.restored', { version: v.version }));
      setVersions(null);
    } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  const stored = store.all().find(e => e.data.id === entity.id && Object.values(KIND).includes(e.kind));
  const link = (id: string) => <a href={viewPath('library', library.libraryId, 'resource', id)}>{index.get(id)?.title ?? id}</a>;
  const edition = resolved ? index.get(resolved.resource.edition_id) : undefined;
  return <>
    <a href={viewPath('library', library.libraryId)}>{t('liturgy.back')}</a><h2>{entity.title}</h2>
    <p className="lit-meta">{t(`liturgy.types.${entity.entity_type}`)} · <code>{entity.id}</code> · {t('liturgy.revision', { revision: entity.revision })} · {t(`liturgy.status.${entity.status}`)}</p>
    {edition?.entity_type === 'text_edition' && <p className="wk-note">{link(edition.id)} · {edition.language} · {edition.license} · {edition.copyright_holder}</p>}
    {entity.entity_type === 'canonical_work' && entity.numbering_systems && <dl className="lit-facts">{Object.entries(entity.numbering_systems).map(([system, number]) => <div key={system}><dt>{system}</dt><dd>{Array.isArray(number) ? number.join(', ') : number}</dd></div>)}</dl>}
    {resolved && (entity.entity_type === 'text_resource' || entity.entity_type === 'passage_definition') && <ShowActions me={me} store={store} writes={library.writes} href={viewPath('library', library.libraryId, 'screen', 'text', entity.id)} source={() => sourceOfText(entity.id, entities, library.libraryId)} />}
    {entity.entity_type === 'text_edition' && <EditionLive key={`${entity.id}/${entity.revision}`} edition={entity} store={store} library={library} />}
    {entity.entity_type === 'liturgical_template' && library.writes && <SlotWords key={`${entity.id}/${entity.revision}`} template={entity} store={store} library={library} />}
    {entity.entity_type === 'text_resource' && <ResourceText key={entity.id} resource={entity} entities={entities} />}
    {entity.entity_type === 'text_resource' && stored && <VersionsLink entryId={stored.id} />}
    {entity.entity_type === 'text_resource' && stored && <MusicOfSong text={stored} />}
    {entity.entity_type === 'passage_definition' && resolved && <ResourceText key={entity.id} resource={resolved.resource} entities={entities} units={resolved.units} />}
    {entity.entity_type === 'passage_definition' && <p>{t('liturgy.passageHint')} {link(resolved?.resource.id ?? entity.resource_id ?? entity.work_id)}</p>}
    {entity.source_reference && <p className="lit-meta">{entity.source_reference}</p>}
    {'library_entry_id' in entity && entity.library_entry_id && <p><a href={store.get(entity.library_entry_id) ? viewPath('library', (store.get(entity.library_entry_id) as Entry).libraryId, entity.library_entry_id) : viewPath('library')}>{t('liturgy.librarySource')}</a></p>}
    <h3>{t('liturgy.references')}</h3><ul>{dependencies(entity).map(id => <li key={id}>{link(id)}</li>)}</ul>
    <h3>{t('liturgy.usedBy', { count: uses.length })}</h3><ul>{uses.map(e => <li key={e.id}>{link(e.id)} · {t(`liturgy.types.${e.entity_type}`)}</li>)}</ul>
    <details><summary>{t('liturgy.metadata')}</summary><pre className="lit-json">{JSON.stringify(entity, null, 2)}</pre></details>
    {stored && library.writes && <div className="wk-actions"><button className="wk-btn wk-btn-quiet" disabled={busy} onClick={async () => { try { setVersions((await loadVersions(store.libraryId, stored.id)).versions); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } }}>{t('liturgy.revisions')}</button></div>}
    {versions && <ul>
      {versions.map(v => <li key={v.version}>
        {new Date(v.writtenAt).toLocaleString(t.locale, { dateStyle: 'medium', timeStyle: 'short' })} · {t('liturgy.revision', { revision: v.version })}
        {stored && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void restore(v, stored.id)}>{t('liturgy.restore')}</button>}
      </li>)}
      {versions.length === 0 && <li>{t('liturgy.noHistory')}</li>}
    </ul>}
    {failed && (failed.includes('\n')
      ? <div className="wk-error" role="alert"><p>{failed.split('\n')[0]}</p><ul>{failed.split('\n').slice(1).map((line, i) => <li key={i}>{line}</li>)}</ul></div>
      : <p className="wk-error" role="alert">{failed}</p>)}
    {note && <p className="wk-note" role="status">{note}</p>}
    <LiturgyJsonPanel store={store} library={library} revision={revision} entity={entity} />
  </>;
}
const PICK = 'lit.pick:';
/** 2026-12-27 — which of several texts this person takes: a setting of the account, sealed, by the set of texts offered (`SlotChoice.key`). */
const useChoices = () => useRememberedAll(PICK);
const choose = (key: string, token: string) => setValue(PICK + key, token);

/**
 * 2026-12-27 — THE SCREEN AS AN ADDRESS, also for a second device of mine: `screen/text/<id>` and
 * `screen/hour/<date>/<hour>/<profile|->/<observance|->[/complementary]`. Leaving it leads back to the page it belongs to.
 */
function ScreenRoute({ entities, library, trail }: { entities: readonly LitEntity[]; library: OpenLibrary; trail: readonly string[] }) {
  const t = useT(), choices = useChoices(), key = trail.join('/');
  const found = useMemo<ShowSource | null>(() => {
    if (trail[0] === 'text' && trail[1]) return sourceOfText(trail[1], entities, library.libraryId);
    const [kind, date = '', hour = '', profile = '-', optional = '-', psalmody] = trail;
    if (kind !== 'hour' || !isDate(date) || !(HOURS as readonly string[]).includes(hour)) return null;
    return sourceOfHour(composeOffice(date, hour as Hour, contextOf(entities, profile, optional), entities, { psalmody: psalmody === 'complementary' ? 'complementary' : 'current', choices }), entities, library.libraryId);
  }, [key, entities, choices, library.libraryId]);
  const { doc, book } = useOwnBook(found);
  const back = trail[0] === 'text' ? viewPath('library', library.libraryId, 'resource', trail[1] ?? '') : viewPath('library', library.libraryId, 'calendar', trail[1] ?? '');
  if (doc === null) return <><p className="wk-note">{t('liturgy.together.nothing')}</p><a href={back}>{t('liturgy.back')}</a></>;
  return <ShowScreen doc={doc} book={book} onClose={() => { window.location.hash = back.replace(/^#/, ''); }} />;
}
/** `initial` (2026-12-25): the day to open with (`calendar/<YYYY-MM-DD>`, from the shelf's „Dzień"); else today. */
const wordsOf = (docs: readonly Composition[]): string[] => [...new Set(docs.flatMap(c => c.slots.flatMap(s => s.parts.map(p => p.resourceId))))];
export function CalendarReader({ entities, libraryId, initial, act }: { entities: readonly LitEntity[]; libraryId: string; initial?: string; act?: { me: Me; store: LibraryStore; writes: boolean } }) {
  const t = useT(), choices = useChoices();
  const [date, setDate] = useState(() => initial ?? todayIn(DEFAULT_CONTEXT.time_zone)), [until, setUntil] = useState(date), [hour, setHour] = useState<Hour | 'all'>('lauds');
  const [profile, setProfile] = useState(''), [optional, setOptional] = useState(''), [psalmody, setPsalmody] = useState<'current' | 'complementary'>('current');
  const [paper, setPaper] = useState<'A4' | 'A5'>('A4'), [details, setDetails] = useState(false), [error, setError] = useState(''), [view, setView] = useState<View>('liturgical');
  const heldWords = (docs: readonly Composition[]) => heldBack(wordsOf(docs).map(text => ({ libraryId, text })));
  const profiles = entities.filter(e => e.entity_type === 'calendar_profile');
  const context = useMemo<CalendarContext>(() => contextOf(entities, profile, optional), [entities, profile, optional]);
  const valid = isDate(date) && Number(date.slice(0, 4)) >= 1583 && Number(date.slice(0, 4)) <= 4099;
  /* Die Rechnung nur, wenn sich Tag, Hore, Wahl oder Bestand ändern — nicht bei jedem Haken in der Ansicht. */
  const day = useMemo(() => (valid ? resolveLiturgicalDay(date, context, entities) : null), [valid, date, context, entities]);
  const compositions = useMemo(() => (valid ? hour === 'all' ? composeAllHours(date, context, entities, choices) : [composeOffice(date, hour, context, entities, { psalmody, choices })] : []), [valid, date, hour, psalmody, context, entities, choices]);
  return <>
    <div className="lit-controls">
      <label className="wk-field"><span>{t('liturgy.date')}</span><input type="date" value={date} min="1583-01-01" max="4099-12-31" onChange={e => { setDate(e.target.value); setUntil(e.target.value); setOptional(''); }} /></label>
      <label className="wk-field"><span>{t('liturgy.profile')}</span><select value={profile} onChange={e => { setProfile(e.target.value); setOptional(''); }}><option value="">{t('liturgy.poland')}</option>{profiles.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
      <label className="wk-field"><span>{t('liturgy.hour')}</span><select value={hour} onChange={e => setHour(e.target.value as Hour | 'all')}><option value="all">{t('liturgy.allHours')}</option>{HOURS.map(h => <option key={h} value={h}>{t(`liturgy.hours.${h}`)}</option>)}</select></label>
    </div>
    {!valid && <p className="wk-error">{t('liturgy.errors.invalid_date')}</p>}
    {day && <>
      <div className={`lit-day color-${day.selected.color}`}><h2>{day.selected.title}</h2><dl className="lit-facts">
        <div><dt>{t('liturgy.season')}</dt><dd>{t(`liturgy.seasons.${day.season}`)} · {day.week}</dd></div>
        <div><dt>{t('liturgy.psalter')}</dt><dd>{day.psalterWeek ?? t('liturgy.properPsalter')}</dd></div>
        <div><dt>{t('liturgy.cycles')}</dt><dd>{day.sundayCycle} / {day.weekdayCycle}</dd></div>
        <div><dt>{t('liturgy.year')}</dt><dd>{day.liturgicalYear}</dd></div>
        <div><dt>{t('liturgy.rank')}</dt><dd>{day.selected.precedence} · {t(`liturgy.precedence.${day.selected.precedence}`)}</dd></div>
      </dl></div>
      {(day.optional.length > 0 || day.commemorations.length > 0) && <label className="wk-field"><span>{t('liturgy.optional')}</span><select value={optional} onChange={e => setOptional(e.target.value)}><option value="">{t('liturgy.ofDay')}</option>{[...day.optional, ...day.commemorations].map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
      {(['terce', 'sext', 'none'] as string[]).includes(hour) && <label className="wk-field"><span>{t('liturgy.psalmody')}</span><select value={psalmody} onChange={e => setPsalmody(e.target.value as 'current' | 'complementary')}><option value="current">{t('liturgy.currentPsalms')}</option><option value="complementary">{t('liturgy.complementaryPsalms')}</option></select></label>}
      <ViewSwitch view={view} onChange={setView} />
      <label className="lit-check"><input type="checkbox" checked={details} onChange={e => setDetails(e.target.checked)} />{t('liturgy.diagnostics')}</label>
      {day.diagnostics.length > 0 && <p className="wk-note">{t('liturgy.calendarPartial')}</p>}
      {details && <div className="lit-preview"><h3>{t('liturgy.decisions')}</h3><ul>{day.candidates.map(c => <li key={c.id}>{c.title} · {c.precedence} · {c.scope}{c.from ? ` ← ${c.from}` : ''}{c.rule ? ` · ${c.rule}` : ''}</li>)}</ul>{day.transferred.length > 0 && <p>{t('liturgy.transferred')}: {day.transferred.map(c => c.title).join('; ')}</p>}{day.omitted.length > 0 && <p>{t('liturgy.omitted')}: {day.omitted.map(c => c.title).join('; ')}</p>}<details><summary>{t('liturgy.precedenceTable')}</summary><ol>{PRECEDENCE.map(p => <li key={p.level}>{t(p.label)}</li>)}</ol></details></div>}
      <div className="lit-controls lit-export">
        <label className="wk-field"><span>{t('liturgy.until')}</span><input type="date" value={until} min={date} onChange={e => setUntil(e.target.value)} /></label>
        <label className="wk-field"><span>{t('liturgy.paper')}</span><select value={paper} onChange={e => setPaper(e.target.value as 'A4' | 'A5')}><option>A4</option><option>A5</option></select></label>
        <button className="wk-btn wk-btn-quiet" onClick={() => { try {
          const days = calendarRange(date, until, context, entities);
          const docs = days.flatMap(d => hour === 'all' ? composeAllHours(d.date, context, entities, choices) : [composeOffice(d.date, hour, context, entities, { psalmody, choices })]);
          const editions = new Set(docs.flatMap(c => c.slots.flatMap(s => [...(s.editionId ? [s.editionId] : []), ...(s.antiphon ? [s.antiphon.editionId] : [])])));
          if (entities.some(e => e.entity_type === 'text_edition' && editions.has(e.id) && !e.permitted_usage.includes('print'))) { setError(t('liturgy.errors.print_usage')); return; }
          const held = heldWords(docs);
          if (held.length > 0) { setError(t('rights.out.refused', { count: held.length, list: held.join(', ') })); return; }
          openPrint(printDocument(docs, paper)); setError('');
        } catch { setError(t('liturgy.errors.range')); } }}>{t('liturgy.printPdf')}</button>
        <button className="wk-btn wk-btn-quiet" onClick={() => { const held = heldWords(compositions); if (held.length > 0) { setError(t('rights.out.refused', { count: held.length, list: held.join(', ') })); return; } download(`${date}-${hour}.json`, JSON.stringify(compositions, null, 2)); }}>{t('liturgy.exportResolved')}</button>
      </div>
      {error && <p className="wk-error">{error}</p>}
      {compositions.map(c => <CompositionView key={c.hour} composition={c} libraryId={libraryId} details={details} view={view} onChoice={choose} actions={act && c.slots.some(s => s.parts.length > 0)
        ? <ShowActions me={act.me} store={act.store} writes={act.writes} href={viewPath('library', libraryId, 'screen', 'hour', date, c.hour, profile || '-', optional || '-', ...(c.hour === hour && psalmody === 'complementary' ? ['complementary'] : []))} source={() => sourceOfHour(c, entities, libraryId)} /> : undefined} />)}
    </>}
  </>;
}
/** Eine zusammengesetzte Hore: jeder Platz mit seinen Teilen (Antiphon, Text, Doxologie, Antiphon) in der gewählten Ansicht. */
export function CompositionView({ composition: c, libraryId, details, view, onChoice, actions }: { composition: Composition; libraryId: string; details: boolean; view: View; onChoice?: (key: string, token: string) => void; actions?: ReactNode }) {
  const t = useT();
  return <article className="lit-office"><h2>{t(`liturgy.hours.${c.hour}`)}{c.vespers ? ` · ${t(`liturgy.${c.vespers}Vespers`)}` : ''}</h2>
    {actions}
    {c.day.date !== c.requestedDate && <p>{c.day.date} · {c.day.selected.title}</p>}
    {!c.complete && <p className="wk-note">{t('liturgy.incomplete')}</p>}
    {c.slots.map(s => s.status === 'omitted' && !details || !s.required && s.status === 'missing' && !details ? null : <section key={s.name} className={`lit-slot is-${s.status}`}>
      <h3>{slotTitle(s.label, t)}</h3>
      {s.choice && onChoice && <div className="lit-choice" role="group" aria-label={t('liturgy.choice.label', { slot: slotTitle(s.label, t) })} data-lit-choice={s.name}>
        {s.choice.offered.map(o => <button key={o.token} type="button" className="lit-choice-one" aria-pressed={o.token === s.choice!.chosen} onClick={() => onChoice(s.choice!.key, o.token)}>{o.words}{o.label !== undefined && <small> · {o.label}</small>}</button>)}
      </div>}
      {s.status !== 'ready' && <p className="lit-status">{t(`liturgy.status.${s.status}`)}</p>}
      {s.parts.map((p, i) => <div key={i} className={`lit-part is-${p.kind}`} data-lit-part={p.kind}>
        {view === 'liturgical' && (p.kind === 'antiphon' || p.kind === 'antiphon_repeat') && <span className="lit-ant-label">{t('liturgy.view.ant')} </span>}
        {view === 'plain' ? <PlainView paragraphs={p.plain} /> : <LinesView lines={p.lines} />}
      </div>)}
      {s.resourceId && <a className="lit-meta" href={viewPath('library', libraryId, 'resource', s.resourceId)}>{s.resourceId}</a>}
      {details && <details><summary>{t('liturgy.why')}</summary><dl className="lit-facts"><div><dt>{t('liturgy.reason')}</dt><dd>{t(`liturgy.reasons.${s.reason}`)}</dd></div>{s.sourceLayer && <div><dt>{t('liturgy.layer')}</dt><dd>{t(`liturgy.layers.${s.sourceLayer}`)}</dd></div>}</dl><p className="lit-meta">{[s.assignmentId, s.ruleId, s.celebrationId, s.editionId, s.authority].filter(Boolean).join(' · ')}</p>{s.doxology && <p>{t(`liturgy.view.doxology.${s.doxology}`)}</p>}{s.variantId && <p>{t('liturgy.view.variantUsed', { id: s.variantId })}</p>}{s.fallback && <p>{t('liturgy.fallback')}: {s.fallback}</p>}{s.rejected.length > 0 && <p>{s.rejected.join(', ')}</p>}</details>}
    </section>)}
    {details && c.diagnostics.length > 0 && <ul>{c.diagnostics.map((d, i) => <li key={i}>{t(`liturgy.diagnostic.${d.split(':')[0]}`)}{d.includes(':') ? ` · ${d.slice(d.indexOf(':') + 1)}` : ''}</li>)}</ul>}
  </article>;
}
function ImportHistory({ store, library }: { store: LibraryStore; library: OpenLibrary }) {
  const t = useT(), rows = store.ofKind('lit_import').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <><h2>{t('liturgy.tabs.history')}</h2>{rows.length === 0 && <p>{t('liturgy.noHistory')}</p>}<ul className="lit-history">{rows.map(e => <li key={e.id}><strong>{String(e.data.at)}</strong><p>{String(e.data.provenance ?? '')}</p><ul>{(Array.isArray(e.data.records) ? e.data.records as { entryId: string; canonicalId: string; action?: string; beforeVersion: number; afterVersion: number; checksum: string }[] : []).map(r => <li key={r.entryId}>{r.action === 'remove' ? <code>{r.canonicalId}</code> : <a href={viewPath('library', library.libraryId, 'resource', r.action === 'reset_default' ? r.canonicalId : r.entryId)}>{r.canonicalId}</a>}{r.action && <> · {t(`liturgy.actions.${r.action}`)}</>} · {r.beforeVersion} → {r.afterVersion}<details><summary>{t('liturgy.checksum')}</summary><code>{r.checksum}</code></details></li>)}</ul></li>)}</ul></>;
}
