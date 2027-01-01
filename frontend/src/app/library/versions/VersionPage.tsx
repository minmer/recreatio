/**
 * VERSIONS — THE PAGE OF A TEXT: what it is and what it rests on, where it stands, which versions there are, what has been made of it. One page
 * for a quotation, a psalm, a song, an own text and a passage of a book. What is shown is put together from what this person may read; only what a
 * person decides here is written, always as an entry of its own (`save.ts`).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { t as say, useT } from '../../core/i18n';
import { dependantsOf } from '../../refs/browser';
import { Found } from '../../refs/BuildsOnThis';
import type { Dependants } from '../../refs/dependants';
import { useCrumbs } from '../../shell/crumbTrail';
import { JsonPanel } from '../../ui/JsonPanel';
import { Loading } from '../../ui/Loading';
import { WorkButton } from '../../ui/WorkButton';
import { saveImport } from '../importSave';
import { libraryKindOf, type OpenLibrary } from '../library';
import { DeleteBox } from '../LibraryEntryBoxes';
import { exportLibrary, planLibraryImport } from '../libraryJson';
import type { LibEntry } from '../libraryKinds';
import { loadedStores, type Entry, type LibraryStore, type SaveInput } from '../libraryStore';
import { LinesView } from '../liturgy/LiturgyText';
import { RefPicker } from '../LibraryPick';
import { useMissingGate, usePlanOnce } from '../MissingLinks';
import { placedBase } from '../namePlaces';
import { openStores, pointsAt, storesNotOpen } from '../pointsAt';
import { carrierPath, entryTextPath, readAddress, VERSIONS_STEP } from './address';
import { ChangedBox } from './ChangedBox';
import type { Side } from './compare';
import { CompareView } from './CompareView';
import { DivisionEditor, type VersesFrom } from './DivisionEditor';
import { carryDivision, divisionLines, plainUnits } from './divide';
import { findEqual, passageLike } from './equal';
import { versionsDescription } from './guide';
import { KeepBox, TranslateBox } from './KeepBox';
import { readVersion, type Ground } from './load';
import { firstWords, hrefOf, langName, nameOf, storeOfEntry, textHref, versionName } from './names';
import { booksOf, langOf, openAddress, type Opened } from './open';
import { belongsHere, NO_PLACE, placesMeet, textPage, type TextPage } from './page';
import { Places } from './Places';
import { answered, type Answer, type Now } from './repair';
import { mayTranslate, setMayTranslate } from './rightsSlot';
import { translateHere } from '../rights/forVersions';
import { entryFor, joined, withDivision, withoutDivision, withPlace } from './save';
import { asWording, ownPieces, readDivisions, WORDING_KIND, type Version, type VPlace } from './version';
import { useWorld } from './useWorld';
import { mayName, proposedFor } from './where';
import { WordMarks, type Marks } from './WordMarks';
import { InForms } from '../forms/InForms';
import { projectOfPlace } from '../forms/standing';
import { wordSpans } from '../words';
import { TEXTWORK_KIND } from './version';
import { lineOf } from '../own/editions';
import { viewPath } from '../../routes';
import '../liturgy/liturgy.css';
import './versions.css';

const AddTo = lazy(() => import('../forms/AddTo'));
const Editions = lazy(() => import('../own/EditionsBox'));
const failText = (e: unknown): string => (e instanceof Error && e.message !== '' ? e.message : say('common.failed'));
/** The strophes of a breviary carry numbers that are no verses of the Bible; an own division says its numbers itself. */
const onlyCounted = (v: Version, id: string): boolean => v.origin === 'liturgy' || (id.startsWith('layout') && (v.from?.in === 'liturgy' || v.carrier?.in === 'liturgy'));

export default function VersionPage({ libraries, trail }: { libraries: readonly OpenLibrary[]; trail: readonly string[] }) {
  const t = useT(), { world, ground, stamp, whole } = useWorld(), key = trail.join('/');
  const [opened, setOpened] = useState<{ readonly key: string; readonly it: Opened | null } | null>(null);
  useCrumbs([{ label: t('versions.title'), href: null }]);
  useEffect(() => {
    let alive = true;
    const at = readAddress(trail, (id) => ground.get(id)?.kind === 'work');
    void (at === null ? Promise.resolve(null) : openAddress(at, ground)).catch(() => null).then((it) => { if (alive) setOpened({ key, it }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ground]);
  if (opened === null || opened.key !== key) return <Loading label={t('common.loading')} />;
  if (opened.it === null) {
    const closed = storesNotOpen().length;
    return <div className="ver-page"><h1 className="wk-h1">{t('versions.title')}</h1><p className="wk-empty">{t('versions.gone')}</p>{closed > 0 && <WorkButton className="wk-btn wk-btn-quiet" label={t('versions.openMore', { count: closed })} run={() => openStores(storesNotOpen())} />}<p><a href={viewPath('library')}>{t('library.view.allLibraries')}</a></p></div>;
  }
  return <TheText key={key} opened={opened.it} world={world} ground={ground} stamp={stamp} whole={whole} libraries={libraries} />;
}

function TheText({ opened, world, ground, stamp, whole, libraries }: { whole: boolean; opened: Opened; world: ReturnType<typeof useWorld>['world']; ground: Ground; stamp: string; libraries: readonly OpenLibrary[] }) {
  const t = useT(), { version, words, kept, parent } = opened, text = words.state === 'same' ? words.text : null;
  const page = useMemo(() => textPage(version, world), [version, world]);
  const into = useMemo(() => libraries.filter((l) => l.writes && libraryKindOf(l) === 'books' && loadedStores().some((s) => s.libraryId === l.libraryId)), [libraries, stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  /* beside the book or the entry it comes from, if one may write there */
  const near = storeOfEntry(version.entry?.id ?? parent?.id ?? version.places[0]?.work ?? '')?.libraryId ?? '', home = into.find((l) => l.libraryId === near)?.libraryId ?? into[0]?.libraryId ?? '', keepIn = proposedFor(into, near);
  const own = version.entry === undefined ? undefined : storeOfEntry(version.entry.id), mine = version.entry?.kind === WORDING_KIND && into.some((l) => l.libraryId === own?.libraryId);
  const [mode, setMode] = useState<'read' | 'mark' | 'divide' | 'translate'>('read'), [marks, setMarks] = useState<Marks>(null), [shown, setShown] = useState(''), [failed, setFailed] = useState('');
  const lang = langOf(version, ground), verses = useVerses(page, ground, mode === 'divide');

  /** What is there already goes back to its own collection, what is new to the one that was chosen. */
  const write = async (libraryId: string, inputs: readonly SaveInput[]) => {
    setFailed('');
    for (const one of inputs) {
      const store = (one.id === undefined ? undefined : loadedStores().find((s) => s.own(one.id!) !== undefined)) ?? loadedStores().find((s) => s.libraryId === libraryId);
      if (store === undefined) throw new Error(t('versions.keep.nowhere'));
      await store.save(one);
    }
  };
  const go = (id: string | undefined) => { if (id !== undefined && id !== version.entry?.id) window.location.hash = entryTextPath(id); };
  const tell = (e: unknown) => { setFailed(failText(e)); throw e; };
  const about = async (change: (input: SaveInput) => SaveInput) => { try { const input = change(entryFor(version, mine)); await write(home, [input]); go(input.id); } catch (e) { tell(e); } };

  /** A person says that two wordings are versions of one text. What had no entry of its own gets one that points at it. */
  const join = async (other: Version) => {
    try {
      const a = { version, input: entryFor(version, mine) }, b = { version: other, input: entryFor(other, other.entry?.kind === WORDING_KIND) }, saves = joined(a, b, title);
      await write(home, saves);
      if (saves.some((s) => s.id === a.input.id)) go(a.input.id);
    } catch (e) { tell(e); }
  };

  const divisions = version.divisions.filter((d) => text === null || divisionLines(text, version.rev, d) !== null), division = divisions.find((d) => d.id === shown) ?? divisions[0];
  const lines = text === null || division === undefined ? null : divisionLines(text, version.rev, division, { counted: onlyCounted(version, division.id) });
  const ownIds = mine ? readDivisions(version.entry!.data).map((d) => d.id) : [];
  const group = [page.main, ...page.same], names = (v: Version) => versionName(v, world.look);
  const title = version.title || (kept && page.texts[0] !== undefined ? nameOf(page.texts[0]) : '') || (text === null ? '' : firstWords(text)) || t('versions.title');
  const spans = useMemo(() => (text === null ? [] : wordSpans(text)), [text]);
  const marked = marks === null || text === null ? '' : text.slice(spans[marks[0]]?.[0] ?? 0, spans[marks[1]]?.[1] ?? 0);
  /* the same words, also with stress marks or a note number at a word: one more place of what is kept already */
  const twin = useMemo(() => {
    if (kept || text === null) return undefined;
    const nearly = world.equal === null ? [] : findEqual(world.equal, text).nearly.flatMap((e) => asWording(e, world.look) ?? []);
    const all = [...page.same, ...nearly].filter((v) => v.entry?.kind === WORDING_KIND && into.some((l) => l.libraryId === storeOfEntry(v.id)?.libraryId));
    /* a version in a public library cannot name a book that is not */
    const fits = all.find((v) => mayName(libraries, storeOfEntry(v.id)?.libraryId ?? '', near));
    return fits === undefined ? (all[0] === undefined ? undefined : { v: all[0], add: false }) : { v: fits, add: true };
  }, [kept, text, world, page, into, libraries, near]);

  return (
    <article className="ver-page">
      <header className="ver-head">
        <p className="lib-editor-kind">{t(kept ? `versions.origin.${version.origin}` : 'versions.origin.marked')}{lang === '' ? '' : ` · ${langName(lang)}`}</p>
        <h1 className="wk-h1">{title}</h1>
        <p className="ver-badges">
          {version.own === true && <span className="lib-badge is-implicit">{t('versions.own')}</span>}
          {version.ai === true && <span className="lib-badge is-implicit">{t('versions.ai')}</span>}
          {version.own === true && (version.ai === true || version.readBy !== undefined) && <span className="lib-badge is-implicit">{version.readBy === undefined ? t('versions.unread') : t('versions.readBy', { name: version.readBy })}</span>}
          {version.translator !== undefined && <span>{t('versions.translator', { name: version.translator })}</span>}
        </p>
        <Rests version={version} parent={parent} ground={ground} />
        {page.texts.length > 0 && <p className="ver-fact">{t('versions.of')} {page.texts.map((e, i) => <span key={e.id}>{i > 0 ? ', ' : ''}{e.kind === TEXTWORK_KIND || hrefOf(e) === null ? nameOf(e) : <a className="wk-link" href={hrefOf(e)!}>{nameOf(e)}</a>}</span>)}</p>}
      </header>

      {words.state === 'changed' && version.from !== undefined && <Changed version={version} ground={ground} mine={mine} onAnswer={async (data) => { try { await write(home, [{ ...entryFor(version, true), data }]); } catch (e) { tell(e); } }} />}
      {words.state === 'missing' && <p className="wk-warn" role="status">{t(`versions.missing.${words.why}`)}</p>}
      {words.state === 'closed' && <p className="wk-note" role="status">{t('versions.closed')}</p>}
      {words.state === 'same' && words.moved === true && <p className="ver-fact">{t('versions.moved')}</p>}

      {text !== null && (
        <section className="ver-words" data-ver="words" lang={lang || undefined}>
          {mode === 'divide' ? (
            <DivisionEditor text={text} id={ownIds.includes(division?.id ?? '') ? division!.id : freeDivision(version)} start={division === undefined ? undefined : onlyCounted(version, division.id) ? { ...division, units: division.units.map(({ verse: _, ...u }) => u) } : division}
              verses={verses} onClose={() => setMode('read')} onSave={async (d) => { await about((input) => withDivision(input, d)); setShown(d.id); setMode('read'); }} />
          ) : mode === 'mark' ? (
            <>
              <WordMarks text={text} units={division?.units ?? plainUnits(text)} marks={marks} onMarks={setMarks} label={t('versions.words.mark')} />
              <p className="ver-fact" role="status">{marks === null ? t('versions.words.how') : t('versions.words.marked', { words: firstWords(marked) })}</p>
            </>
          ) : lines === null ? <div className="lit-reading"><p className="ver-plain">{text}</p></div> : <div className="lit-reading"><LinesView lines={lines} /></div>}
          {mode !== 'divide' && <div className="wk-actions">
            {divisions.length > 1 && mode === 'read' && <label className="wk-field"><span>{t('versions.divide.choose')}</span><select value={division?.id ?? ''} onChange={(e) => setShown(e.target.value)}>{divisions.map((d, i) => <option key={d.id} value={d.id}>{d.title ?? t(ownIds.includes(d.id) ? 'versions.divide.mine' : 'versions.divide.given', { n: i + 1 })}</option>)}</select></label>}
            {mode === 'read' && into.length > 0 && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setMode('divide')}>{t('versions.divide.open')}</button>}
            {mode === 'read' && division !== undefined && ownIds.includes(division.id) && <button type="button" className="wk-link-btn" onClick={() => void about((input) => withoutDivision(input, division.id)).catch(() => undefined)}>{t('versions.divide.remove')}</button>}
            <button type="button" className="wk-btn wk-btn-quiet" aria-pressed={mode === 'mark'} onClick={() => { setMarks(null); setMode(mode === 'mark' ? 'read' : 'mark'); }}>{t(mode === 'mark' ? 'versions.words.stop' : 'versions.words.start')}</button>
            {mode === 'mark' && marks !== null && <a className="wk-btn" href={partHref(version, [marks[0] + 1, marks[1] + 1])}>{t('versions.words.take')}</a>}
            {mode === 'read' && version.carrier !== null && <Suspense fallback={null}><AddTo from={version.carrier} {...(division === undefined || division.id === divisions[0]?.id ? {} : { division: division.id })} /></Suspense>}
          </div>}
        </section>
      )}
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}

      {!kept && text !== null && twin !== undefined && version.carrier?.in === 'source' && (
        <section className="lib-box" data-ver="twin">
          <h2 className="lib-box-h">{t('versions.same.title')}</h2>
          <p>{t('versions.same.says')} <a className="wk-link" href={textHref(twin.v)}>{names(twin.v)}</a></p>
          {!twin.add && <p className="ver-fact" data-twin-apart="">{t('versions.same.apart')}</p>}
          {twin.add && <WorkButton label={t('versions.same.add')} run={async () => {
            const c = version.carrier!;
            if (c.in !== 'source') return;
            /* the same words with other signs or line breaks: that is noted at the place */
            try { await write(home, [withPlace(entryFor(twin.v, true), { id: '', work: c.work, locator: c.locator, role: 'printed', rev: c.rev, ...(c.part === undefined ? {} : { part: c.part }), ...(c.words === undefined ? {} : { words: c.words }), ...(twin.v.rev === version.rev ? {} : { breaks: firstWords(text) }) })]); go(twin.v.id); } catch (e) { tell(e); }
          }} />}
        </section>
      )}
      {!kept && text !== null && version.carrier !== null && <KeepBox version={version} text={text} lang={lang} into={into} home={keepIn} onSave={async (libraryId, input) => { try { await write(libraryId, [input]); go(input.id); } catch (e) { tell(e); } }} />}

      <div className="ver-grid">
        <Places rows={page.places} text={text} ground={ground} store={loadedStores().find((s) => s.libraryId === home)} onPlace={into.length === 0 || (!kept && version.carrier === null) ? null : (p: VPlace) => about((input) => withPlace(input, p))} />
        <Others whole={whole} page={page} world={world} ground={ground} text={text} division={division?.units} counted={division !== undefined && onlyCounted(version, division.id)} lang={lang} canJoin={kept && into.length > 0}
          onJoin={join}>
          {kept && into.length > 0 && <JoinWith store={loadedStores().find((s) => s.libraryId === home)!} ground={ground} not={version.entry?.id ?? ''} onJoin={join} />}
          {kept && text !== null && into.length > 0 && <Translate version={version} text={text} lang={lang} ground={ground} into={into} home={keepIn} open={mode === 'translate'} setOpen={(on) => setMode(on ? 'translate' : 'read')} onSave={async (libraryId, input) => { try { await write(libraryId, [input]); go(input.id); } catch (e) { tell(e); } }} />}
        </Others>
        <Suspense fallback={null}><Editions page={page} world={world} ground={ground} stamp={stamp} /></Suspense>
        <InForms same={group} others={[...(page.original === null ? [] : [page.original]), ...page.translations, ...page.others]} ground={ground} stamp={stamp} />
        <MadeOf group={group} page={page} ground={ground} stamp={stamp} />
        {mine && own !== undefined && <About key={own.revision} version={version} onSave={(data) => about((input) => ({ ...input, data: data(input.data) }))} />}
        {mine && own !== undefined && <Json store={own} library={into.find((l) => l.libraryId === own.libraryId)!} entries={[version.entry!, ...page.texts.filter((e) => e.kind === TEXTWORK_KIND)]} name={title} />}
        {mine && own !== undefined && <DeleteBox store={own} entry={version.entry as Entry} back={viewPath('library')} />}
      </div>
    </article>
  );
}

const freeDivision = (v: Version): string => { for (let n = 1; ; n += 1) if (!v.divisions.some((d) => d.id === `d${n}`)) return `d${n}`; };
/** Some words of what is shown, as an address: of the entry they lie in, or of the book. */
function partHref(v: Version, words: readonly [number, number]): string {
  if (v.entry !== undefined) return viewPath('library', VERSIONS_STEP, v.entry.id, v.origin === 'lyrics' ? '=lyrics' : '-', words.join('-'));
  const c = v.carrier!, first = 'words' in c && c.words !== undefined ? c.words[0] - 1 : 0;
  return carrierPath({ ...c, words: [first + words[0], first + words[1]] });
}
/** Versions of this text that carry the verses of the Bible, for a division to be taken over; read when somebody begins to divide. */
function useVerses(page: TextPage, ground: Ground, on: boolean): readonly VersesFrom[] {
  const [found, setFound] = useState<readonly VersesFrom[]>([]);
  useEffect(() => {
    if (!on) return undefined;
    let alive = true;
    void Promise.all([...(page.original === null ? [] : [page.original]), ...page.others, ...page.translations, ...page.same].slice(0, 20).map(async (v): Promise<VersesFrom[]> => {
      const w = await readVersion(v, ground), d = w.state !== 'same' ? undefined : w.divisions.find((x) => !onlyCounted(v, x.id) && x.units.some((u) => u.verse !== undefined));
      return w.state !== 'same' || d === undefined ? [] : [{ name: versionName(v, { get: (id) => ground.get(id), byKey: () => undefined }), text: w.text, units: d.units }];
    })).then((all) => { if (alive) setFound(all.flat()); });
    return () => { alive = false; };
  }, [page, ground, on]);
  return found;
}

/** What it rests on: the thing itself, or what the words are read from. */
function Rests({ version, parent, ground }: { version: Version; parent: LibEntry | undefined; ground: Ground }) {
  const t = useT(), from = version.from, source = parent ?? (from !== undefined && from.in !== 'source' ? ground.get(from.entry) : version.origin === 'wording' || version.origin === 'passage' ? undefined : version.entry);
  const href = source === undefined ? null : source.kind === WORDING_KIND ? entryTextPath(source.id) : hrefOf(source);
  if (source !== undefined) return <p className="ver-fact">{t('versions.rests.on')} {href === null ? nameOf(source) : <a className="wk-link" href={href}>{nameOf(source)}</a>}</p>;
  if (from !== undefined && from.in === 'source') return <p className="ver-fact">{t('versions.rests.book')}</p>;
  return version.origin === 'wording' ? <p className="ver-fact">{t('versions.rests.own')}</p> : null;
}

function Changed({ version, ground, mine, onAnswer }: { version: Version; ground: Ground; mine: boolean; onAnswer: (data: Record<string, unknown>) => Promise<void> }) {
  const from = version.from!;
  const answer = async (how: Answer, old: string | null, now: Now) => {
    const data = answered(version.entry!.data, from, how, old, now);
    if (data === null) return;
    /* the divisions go along with the new wording; edges that are not sure stay where the app thinks they are */
    const own = readDivisions(version.entry!.data).map((d) => (how !== 'take' || old === null || d.on !== from.rev ? d : { ...d, on: now.carrier.rev, units: carryDivision(old, now.text, d.units).units }));
    await onAnswer({ ...data, ...(own.length === 0 ? {} : { divisions: own }) });
  };
  return <ChangedBox from={from} ground={ground} {...(mine ? { onAnswer: answer } : {})} />;
}

/* -- The other versions ------------------------------------------------------------------------------------------------------------------ */

export function Other({ v, ground, how, side, name, lang, onJoin }: { v: Version; ground: Ground; how: string; side: Side | null; name: string; lang: string; onJoin: (() => Promise<void>) | null }) {
  const t = useT(), [open, setOpen] = useState(false), [there, setThere] = useState<Side | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    void readVersion(v, ground).then((w) => { if (alive && w.state === 'same') { const d = w.divisions[0]; setThere({ text: w.text, ...(d === undefined ? {} : { units: d.units, counted: onlyCounted(v, d.id) }) }); } });
    return () => { alive = false; };
  }, [open, v, ground]);
  const its = langOf(v, ground);
  return (
    <li className="ver-other">
      <p><span className="lib-badge is-implicit">{t(`versions.other.${how}`)}</span> <a className="wk-link" href={v.entry === undefined ? carrierPath(v.carrier!) : textHref(v)}>{name}</a>{its === '' ? '' : ` · ${langName(its)}`}
        {v.own === true && ` · ${t('versions.own')}`}{v.own === true && v.ai === true && v.readBy === undefined && ` · ${t('versions.unread')}`}</p>
      <div className="wk-actions">
        {side !== null && <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? 'versions.compare.close' : 'versions.compare.open')}</button>}
        {onJoin !== null && <WorkButton className="wk-link-btn" label={t('versions.other.join')} run={onJoin} />}
      </div>
      {open && side !== null && (there === null ? <Loading lines={2} label={t('common.loading')} /> : <CompareView a={side} b={there} nameA={t('versions.changed.here')} nameB={name} langA={lang} langB={its} />)}
    </li>
  );
}

function Others({ whole: done, page, world, ground, text, division, counted, lang, canJoin, onJoin, children }: {
  whole: boolean; page: TextPage; world: ReturnType<typeof useWorld>['world']; ground: Ground; text: string | null; division: Side['units']; counted: boolean; lang: string; canJoin: boolean; onJoin: (v: Version) => Promise<void>; children: React.ReactNode;
}) {
  const t = useT(), known = useMemo(() => new Set([page.main, ...page.same, ...page.translations, ...page.others, ...(page.original === null ? [] : [page.original])].flatMap((v) => [v.id, v.entry?.id ?? '', v.from !== undefined && v.from.in !== 'source' ? v.from.entry : '', v.id.split('/')[0]!]).concat(lineOf(page.main.entry, world.pointing))), [page, world]);
  const near = useMemo(() => (world.equal === null || text === null ? null : findEqual(world.equal, text, known)), [world.equal, text, known]);
  const side = useMemo((): Side | null => (text === null ? null : { text, ...(division === undefined ? {} : { units: division }), counted }), [text, division, counted]);
  /* a passage of a long text that says nearly the same: the passage, not the whole text */
  const alike = useMemo(() => (near === null || text === null ? [] : near.like.flatMap(({ entry }) => {
    const whole = asWording(entry, world.look);
    if (whole?.text == null || whole.carrier === null) return [];
    const range = passageLike(whole.carrier.in === 'text' ? ownPieces(entry.data, whole.carrier.field) : [{ raw: whole.text, spans: wordSpans(whole.text), marked: false, before: '\n\n' }], text);
    return range === null ? [] : [{ whole, range }];
  })), [near, text, world.look]);
  const name = (v: Version) => versionName(v, world.look) || firstWords(v.text ?? '');
  const row = (v: Version, how: string, join: boolean) => <Other key={v.id} v={v} ground={ground} how={how} side={side} name={name(v)} lang={lang} onJoin={join && canJoin ? () => onJoin(v) : null} />;
  const found = [...(near?.nearly ?? []), ...(near?.close ?? []).map((c) => c.entry)].flatMap((e) => asWording(e, world.look) ?? []);
  const none = page.original === null && page.translations.length + page.others.length + page.same.length === 0;
  return (
    <section className="lib-box" data-ver="others">
      <h2 className="lib-box-h">{t('versions.other.title')}</h2>
      {none && <p className="ver-fact">{t('versions.other.none')}</p>}
      <ul className="ver-list">
        {page.original !== null && row(page.original, 'original', false)}
        {page.translations.map((v) => row(v, 'translation', false))}
        {page.others.map((v) => row(v, 'version', false))}
        {page.same.map((v) => row(v, 'same', false))}
      </ul>
      {children}
      {!done && <p className="ver-fact" role="status">{t('versions.other.looking')}</p>}
      {found.length + alike.length > 0 && <>
        <h3 className="lib-box-sub">{t('versions.other.maybe')}</h3>
        <ul className="ver-list">
          {found.map((v) => row(v, 'close', true))}
          {alike.map(({ whole, range }) => <Alike key={whole.id} whole={whole} range={range} ground={ground} side={side} name={name(whole)} lang={lang} onJoin={canJoin ? onJoin : null} />)}
        </ul>
      </>}
    </section>
  );
}
/** A version the app did not find by its words (another language, a passage that only points) is named by hand. */
function JoinWith({ store, ground, not, onJoin }: { store: LibraryStore; ground: Ground; not: string; onJoin: (v: Version) => Promise<void> }) {
  const t = useT(), [open, setOpen] = useState(false), [id, setId] = useState('');
  const entry = id === '' ? undefined : ground.get(id), other = entry === undefined ? null : asWording(entry, { get: (x) => ground.get(x), byKey: () => undefined });
  if (!open) return <button type="button" className="wk-link-btn ver-left" onClick={() => setOpen(true)}>{t('versions.other.name')}</button>;
  return (
    <div className="ver-form">
      <div className="wk-field"><span>{t('versions.other.name')}</span><RefPicker store={store} kinds={[WORDING_KIND, 'quote', 'lit_text']} only={(e) => e.id !== not} value={id === '' ? [] : [id]} multiple={false} canMake={false} onChange={(next) => setId(next[0] ?? '')} /></div>
      <div className="wk-actions"><WorkButton label={t('versions.other.join')} disabled={other === null} run={async () => { await onJoin(other!); setOpen(false); }} /><button type="button" className="wk-link-btn" onClick={() => setOpen(false)}>{t('common.cancel')}</button></div>
    </div>
  );
}
function Alike({ whole, range, ground, side, name, lang, onJoin }: { whole: Version; range: readonly [number, number]; ground: Ground; side: Side | null; name: string; lang: string; onJoin: ((v: Version) => Promise<void>) | null }) {
  const [part, setPart] = useState<Version | null>(null), a = range[0], b = range[1];
  useEffect(() => { let alive = true; void openAddress({ entry: whole.entry!.id, words: [a, b] }, ground).then((o) => { if (alive && o !== null && o.words.state === 'same') setPart(o.version); }); return () => { alive = false; }; }, [whole, a, b, ground]);
  return part === null ? null : <Other v={part} ground={ground} how="like" side={side} name={name} lang={lang} onJoin={onJoin === null ? null : () => onJoin(part)} />;
}

function Translate({ version, text, lang, ground, into, home, open, setOpen, onSave }: { version: Version; text: string; lang: string; ground: Ground; into: readonly OpenLibrary[]; home: string; open: boolean; setOpen: (on: boolean) => void; onSave: (libraryId: string, input: SaveInput) => Promise<void> }) {
  const t = useT(), may = useMemo(() => mayTranslate(version, booksOf(version, ground)), [version, ground]);
  if (!may.yes) return <p className="ver-fact" data-ver="no-translation">{may.why || t('versions.translate.no')}</p>;
  if (!open) return <button type="button" className="wk-btn wk-btn-quiet ver-left" onClick={() => setOpen(true)}>{t('versions.translate.open')}</button>;
  return <TranslateBox version={version} text={text} lang={lang} to={lang.startsWith(t.lang) ? 'en' : t.lang} into={into} home={home} onSave={onSave} onClose={() => setOpen(false)} />;
}

/* -- What has been made of it --------------------------------------------------------------------------------------------------------------- */

setMayTranslate(translateHere);
const OWN_KIND = new Set([WORDING_KIND, TEXTWORK_KIND, 'quote', 'lit_text']);
function MadeOf({ group, page, ground, stamp }: { group: readonly Version[]; page: TextPage; ground: Ground; stamp: string }) {
  const t = useT(), [all, setAll] = useState<Dependants | null>(null);
  const mine = useMemo(() => [...new Set(group.flatMap((v) => [v.entry?.id ?? '', v.from !== undefined && v.from.in !== 'source' ? v.from.entry : '']).filter((x) => x !== ''))], [group]);
  /* a tower of Orbis rests on a place of the book, not on this text: the books are asked too, and only the same place counts */
  const asked = useMemo(() => [...new Set([...mine, ...page.places.filter((p) => p.locator.trim() !== '').map((p) => p.work)])], [mine, page]);
  const show = (now: Dependants) => setAll({ ...now, found: now.found.filter((f) => belongsHere(f, mine, page.places, ground)) });
  const rows = useMemo(() => {
    const got = new Map<string, { readonly entry: Entry; readonly place: string }>();
    for (const h of pointsAt(mine).hits) if (!NO_PLACE.has(h.thing.kind) && !(OWN_KIND.has(h.thing.kind) && h.thing.kind !== 'quote')) got.set(h.thing.id, { entry: h.thing, place: h.place });
    /* who names the same place of the book, without naming this text */
    for (const p of page.places) if (p.locator !== '') for (const h of pointsAt([p.work]).hits) if (!NO_PLACE.has(h.thing.kind) && !OWN_KIND.has(h.thing.kind) && h.thing.kind !== 'work' && !got.has(h.thing.id) && placesMeet(h.place, p.locator, ground.get(p.work))) got.set(h.thing.id, { entry: h.thing, place: h.place });
    /* places of arrangements and songbooks have a box of their own */
    return [...got.values()].filter(({ entry }) => projectOfPlace(entry, ground) === undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, page, ground, stamp]);
  return (
    <section className="lib-box" data-ver="made">
      <h2 className="lib-box-h">{t('versions.made.title')}</h2>
      {rows.length === 0 ? <p className="ver-fact">{t('versions.made.none')}</p> : <ul className="ver-list">{rows.slice(0, 60).map(({ entry, place }) => <li key={entry.id}><a className="wk-link" href={hrefOf(entry) ?? '#'}>{nameOf(entry)}</a>{place === '' ? '' : <small className="ver-fact"> · {place}</small>}</li>)}</ul>}
      {rows.length > 60 && <p className="ver-fact">{t('versions.made.more', { count: rows.length - 60 })}</p>}
      {all === null ? asked.length > 0 && <button type="button" className="wk-link-btn ver-left" onClick={() => { setAll({ found: [], looking: [], unchecked: [], blind: false, done: false }); void dependantsOf(asked, { onUpdate: show }); }}>{t('versions.made.everywhere')}</button> : <Found now={all} />}
    </section>
  );
}

function About({ version, onSave }: { version: Version; onSave: (change: (data: Record<string, unknown>) => Record<string, unknown>) => Promise<void> }) {
  const t = useT(), [title, setTitle] = useState(version.title), [lang, setLang] = useState(version.lang), [translator, setTranslator] = useState(version.translator ?? ''), [readBy, setReadBy] = useState(version.readBy ?? '');
  const put = (data: Record<string, unknown>, key: string, value: string) => { const { [key]: _, ...rest } = data; return value.trim() === '' ? rest : { ...rest, [key]: value.trim() }; };
  return (
    <details className="lib-box" data-ver="about"><summary>{t('versions.about.title')}</summary>
      <label className="wk-field"><span>{t('versions.keep.name')}</span><input type="text" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="wk-field"><span>{t('versions.about.lang')}</span><input type="text" maxLength={12} value={lang} onChange={(e) => setLang(e.target.value)} /></label>
      {version.own === true ? <label className="wk-field"><span>{t('versions.translate.readBy')}</span><input type="text" maxLength={120} value={readBy} placeholder={t('versions.translate.nobody')} onChange={(e) => setReadBy(e.target.value)} /></label>
        : <label className="wk-field"><span>{t('versions.about.translator')}</span><input type="text" maxLength={120} value={translator} onChange={(e) => setTranslator(e.target.value)} /></label>}
      <div className="wk-actions"><WorkButton label={t('common.save')} run={() => onSave((data) => put(put(put(put(data, 'title', title), 'lang', lang), 'translator', translator), 'readBy', readBy))} /></div>
    </details>
  );
}

function Json({ store, library, entries, name }: { store: LibraryStore; library: OpenLibrary; entries: readonly LibEntry[]; name: string }) {
  const t = useT(), gate = useMissingGate(library.areaPublic === true), plan = usePlanOnce((doc: unknown) => planLibraryImport(doc, placedBase(store)));
  return (
    <JsonPanel summary={t('versions.json.title')} lead={t('versions.json.lead')} fileName={`${t('versions.json.file')}.json`}
      exportDoc={() => exportLibrary(name, entries, store)} description={versionsDescription}
      preview={(doc) => { const p = plan(doc); return 'error' in p ? p : { lines: p.lines, warnings: p.warnings }; }} options={(doc) => gate.options(plan(doc))} importLabel={t('library.json.import')}
      onImport={async (doc, stage) => {
        const p = planLibraryImport(doc, placedBase(store));
        if ('error' in p) throw new Error(p.error);
        gate.guard(p);
        const done = await saveImport(store, p.drafts.map((d) => ({ id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data })), stage, (n, total) => t('library.json.saving', { n, total }));
        return { lines: [t('library.json.saved', { n: done.done, total: p.drafts.length })], warnings: [...p.warnings, ...done.warnings, ...done.failed.map((f) => f.error)] };
      }} />
  );
}
