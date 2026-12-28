/**
 * 2026-12-27 — THE PAGE OF A SONGBOOK (documentation/LITURGY.md, „Songbooks"): the songs in their order with their own numbers, found by number, first
 * line or any line; the whole selection on the screen or together; the booklet. Whoever writes here drags, numbers, chooses version and stanzas, adds.
 *
 * <code>
 *   #/workspace/scriptorium/<id>/<songbook>                    the list
 *   #/workspace/scriptorium/<id>/<songbook>/piesn/<node>       one song, with the buttons of its own
 *   #/workspace/scriptorium/<id>/<songbook>/ekran[/<node>]     on the screen, from the beginning or from this song on
 * </code>
 */
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { useRememberedAll } from '../../core/prefs';
import { RefPicker } from '../../library/LibraryPick';
import type { OpenLibrary } from '../../library/library';
import { str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import { todayIn } from '../../library/liturgy/calendar';
import { openPrint, printBooklet } from '../../library/liturgy/export';
import { liturgyStores, roomById, roomOfStore, storeById } from '../../library/liturgy/rooms';
import { DEFAULT_CONTEXT, HOURS, type Hour } from '../../library/liturgy/schema';
import { DocView } from '../../library/liturgy/show/DocView';
import { editionIn } from '../../library/liturgy/show/share';
import { ShowActions } from '../../library/liturgy/show/ShowActions';
import { useOwnBook } from '../../library/liturgy/show/ownSheets';
import { ShowScreen } from '../../library/liturgy/show/ShowScreen';
import type { ShowSource } from '../../library/liturgy/show/source';
import { START, stanzaNames } from '../../library/liturgy/show/steps';
import { viewPath } from '../../routes';
import { ask, askText } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { FinishBar } from '../workshop/FinishBar';
import {
  findableItem, findableSong, findSongs, firstLineOf, hourMaterial, itemsOfBook, lastOrder, moved, nextNumber, nodeInput, numbered, patched, readStanzas, showOf, songMaterial, songsIn, titleOf,
  versionsOf, withTarget, writeStanzas, type Item, type Song
} from './songbook';
import './songbook.css';

const PICK = 'lit.pick:';
interface BookProps { readonly me: Me; readonly store: LibraryStore; readonly library: OpenLibrary; readonly book: LibEntry; readonly trail: readonly string[] }

/** The songs of every collection of Liturgia open here; `every`: also readings, prayers, psalms. */
const useSongs = (revision: number, every: boolean): Song[] => useMemo(() => liturgyStores().flatMap((s) => { const r = roomOfStore(s); return songsIn(r.room, r.own, every); }), [revision, every]);

export function SongbookView({ me, store, library, book, trail }: BookProps) {
  const t = useT(), choices = useRememberedAll(PICK), revision = store.revision;
  const items = useMemo(() => itemsOfBook(book, store, roomById), [book, store, revision]);
  const title = str(book.data, 'title') || t('common.untitled');
  const here = (...rest: string[]) => viewPath('scriptorium', library.libraryId, book.id, ...rest);
  const whole = useMemo(() => showOf(title, items, roomById, choices), [items, title, choices]);
  const [page, nodeId] = trail;
  const go = (href: string) => { window.location.hash = href.replace(/^#/, ''); };

  if (page === 'ekran') {
    const back = here(...(nodeId === undefined ? [] : ['piesn', nodeId]));
    if (whole.source === null) return <><p className="wk-note">{t('songbook.nothing')}</p><a href={here()}>{t('songbook.back')}</a></>;
    return <BookScreen source={whole.source} part={whole.partAt.get(nodeId ?? '') ?? 0} onClose={() => go(back)} />;
  }
  if (page === 'piesn') {
    const at = items.findIndex((i) => i.node.id === nodeId);
    if (at >= 0) return <SongPage me={me} store={store} library={library} items={items} at={at} title={title} choices={choices} here={here} />;
  }
  return <List me={me} store={store} library={library} book={book} items={items} title={title} whole={whole} here={here} />;
}

/* -- One song ----------------------------------------------------------------------------------------- */

function SongPage({ me, store, library, items, at, title, choices, here }: { me: Me; store: LibraryStore; library: OpenLibrary; items: readonly Item[]; at: number; title: string; choices: Readonly<Record<string, string>>; here: (...rest: string[]) => string }) {
  const t = useT(), item = items[at];
  const shown = useMemo(() => showOf(titleOf(item), [item], roomById, choices), [item, choices]);
  const beside = (by: 1 | -1) => { for (let i = at + by; items[i] !== undefined; i += by) if (items[i].kind !== 'heading') return items[i]; return undefined; };
  const link = (to: Item | undefined, name: 'prev' | 'next') => (to === undefined ? <span /> : <a className="wk-btn wk-btn-quiet" href={here('piesn', to.node.id)} data-song-go={name}>{name === 'prev' && <Icon name="prev" />} {[to.number, titleOf(to)].filter((x) => x !== '').join(' ')} {name === 'next' && <Icon name="next" />}</a>);
  return (
    <section className="sb" data-songbook-song={item.node.id}>
      <p className="lit-eyebrow"><a href={here()}>{title}</a></p>
      <h1 className="wk-h1">{item.number !== '' && <span className="sb-big">{item.number}</span>}{titleOf(item) || t('common.untitled')}</h1>
      {shown.source === null ? <p className="wk-note">{t(item.kind === 'missing' ? 'songbook.missing' : 'songbook.nothing')}</p> : <>
        <ShowActions me={me} store={store} writes={library.writes} href={here('ekran', item.node.id)} source={() => shown.source} storeFor={storeById} />
        <DocView doc={shown.source.doc} place={null} mark={false} />
      </>}
      {(item.kind === 'song' || item.kind === 'passage') && <p><a href={viewPath('library', item.libraryId, 'resource', item.kind === 'song' ? item.resource.id : item.entity)}>{t('songbook.itsPage')}</a></p>}
      {item.kind === 'own' && <p><a href={viewPath('scriptorium', (item.entry as { libraryId?: string }).libraryId ?? library.libraryId, item.entry.id)}>{t('songbook.itsText')}</a></p>}
      {item.kind === 'hour' && <p><a href={viewPath('library', item.at.libraryId, 'calendar', item.at.date)}>{t('songbook.itsDay')}</a></p>}
      <nav className="sb-beside" aria-label={t('songbook.beside')}>{link(beside(-1), 'prev')}{link(beside(1), 'next')}</nav>
    </section>
  );
}

/* -- The list ------------------------------------------------------------------------------------------ */

function BookScreen({ source, part, onClose }: { source: ShowSource; part: number; onClose: () => void }) {
  const { doc, book } = useOwnBook(source);
  return doc === null ? null : <ShowScreen doc={doc} book={book} begin={{ ...START, part }} onClose={onClose} />;
}
function List({ me, store, library, book, items, title, whole, here }: { me: Me; store: LibraryStore; library: OpenLibrary; book: LibEntry; items: readonly Item[]; title: string; whole: ReturnType<typeof showOf>; here: (...rest: string[]) => string }) {
  const t = useT(), writes = library.writes && store.own(book.id) !== undefined;
  const [query, setQuery] = useState(''), [open, setOpen] = useState<string | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null), [adding, setAdding] = useState(false), [said, setSaid] = useState('');
  const [paper, setPaper] = useState<'A5' | 'A4'>('A5');
  const hits = useMemo(() => findSongs(query, items, findableItem), [items, query]);
  const save = async (inputs: readonly SaveInput[], remove: readonly string[] = []) => {
    if (inputs.length + remove.length === 0) return;
    setBusy(true); setFailed(null);
    try { await store.saveAll(inputs, undefined, remove); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  const change = (item: Item, make: (entry: LibEntry) => SaveInput) => { const e = store.own(item.node.id); if (e !== undefined) void save([make(e)]); };
  const move = (from: number, to: number) => { void save(moved(items, from, to, store)); setSaid(t('songbook.movedTo', { title: titleOf(items[from]), at: to + 1, n: items.length })); };
  const drag = useDrag(move);
  const add = async (data: EntryData) => { await save([nodeInput(book.id, lastOrder(items) + 1, data)]); };
  const find = (e: FormEvent) => { e.preventDefault(); if (query.trim() !== '' && hits[0] !== undefined) window.location.hash = here('piesn', hits[0].of.node.id).replace(/^#/, ''); };
  const print = () => {
    if (whole.source === null) return;
    const closed = whole.source.from.filter((f) => f.edition !== undefined && editionIn(storeById(f.libraryId), f.edition)?.edition.permitted_usage.includes('print') !== true);
    if (closed.length > 0) { setFailed(t('songbook.noPrint', { list: closed.map((f) => editionIn(storeById(f.libraryId), f.edition!)?.edition.title ?? f.edition).join(', ') })); return; }
    openPrint(printBooklet(whole.source.doc, paper));
  };
  const songs = items.filter((i) => i.kind !== 'heading').length;
  return (
    <section className="sb" data-songbook={items.length}>
      <header className="sb-head">
        {writes ? <TitleField key={title} value={title} onSave={(next) => { const e = store.own(book.id); if (e !== undefined) void save([patched(e, { title: next })]); }} /> : <h1 className="wk-h1">{title}</h1>}
        <p className="lit-meta">{t('songbook.items', { count: songs })}{writes && <> · <a href={here('dane')}>{t('songbook.allFields')}</a></>}</p>
        {writes && <FinishBar ring={me.ring} store={store} library={library} entry={book} />}
      </header>
      {whole.source !== null && <>
        <ShowActions me={me} store={store} writes={library.writes} href={here('ekran')} source={() => whole.source} storeFor={storeById} />
        <div className="sb-print"><button type="button" className="wk-btn wk-btn-quiet" data-songbook-print="" onClick={print}>{t('songbook.print')}</button>
          <select aria-label={t('liturgy.paper')} value={paper} onChange={(e) => setPaper(e.target.value as 'A4' | 'A5')}><option>A5</option><option>A4</option></select></div>
      </>}
      {whole.missing.length > 0 && <p className="wk-note" data-songbook-missing={whole.missing.length}>{t('songbook.missingSome', { count: whole.missing.length })}</p>}
      {items.length > 0 && <form role="search" onSubmit={find}><input type="search" className="sb-find" value={query} placeholder={t('songbook.find')} aria-label={t('songbook.find')} onChange={(e) => setQuery(e.target.value)} data-songbook-find="" /></form>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {items.length === 0 && <p className="wk-empty">{t('songbook.empty')}</p>}
      {items.length > 0 && hits.length === 0 && <p className="wk-empty">{t('songbook.notFound')}</p>}
      <ol className="sb-list" ref={drag.list} data-dragging={drag.from === null ? undefined : ''}>
        {hits.map(({ of: item, line }) => {
          const at = items.indexOf(item), movable = writes && query.trim() === '';
          return (
            <li key={item.node.id} className={`sb-row${item.kind === 'heading' ? ' is-heading' : ''}${drag.from === at ? ' is-held' : ''}${drag.to === at && drag.from !== null && drag.from !== at ? (drag.to > drag.from ? ' is-after' : ' is-before') : ''}`} data-song={item.node.id}>
              {movable && <button type="button" className="sb-grip" aria-label={t('songbook.drag', { title: titleOf(item) })} title={t('songbook.dragHint')} disabled={busy} {...drag.grip(at)}
                onKeyDown={(e) => { const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (by !== 0 && items[at + by] !== undefined) { e.preventDefault(); move(at, at + by); } }}><Icon name="grip" /></button>}
              {writes ? <NumberField key={`${item.node.id} ${item.number}`} value={item.number} label={t('songbook.numberOf', { title: titleOf(item) })} onSave={(number) => change(item, (e) => patched(e, { number }))} /> : <span className="sb-number">{item.number}</span>}
              <span className="sb-words">
                {item.kind === 'heading' || item.kind === 'missing' ? <strong>{titleOf(item) || (item.kind === 'missing' ? t('songbook.missing') : t('common.untitled'))}</strong> : <a href={here('piesn', item.node.id)}>{titleOf(item) || t('common.untitled')}</a>}
                <small>{line ?? about(item, t)}</small>
              </span>
              {writes && <button type="button" className="wk-btn wk-btn-quiet sb-more" aria-expanded={open === item.node.id} aria-label={t('songbook.change', { title: titleOf(item) })} onClick={() => setOpen(open === item.node.id ? null : item.node.id)}><Icon name="settings" /></button>}
              {writes && open === item.node.id && <Edit item={item} revision={store.revision} busy={busy} change={(make) => change(item, make)} onRemove={async () => { if (await askText(t('songbook.removeAsk', { title: titleOf(item) }))) void save([], [item.node.id]); }} />}
            </li>
          );
        })}
      </ol>
      <p className="lib-sr" role="status">{said}</p>
      {writes && <div className="wk-actions">
        <button type="button" className="wk-btn" aria-expanded={adding} data-songbook-add="" onClick={() => setAdding(!adding)}>{t('songbook.add')}</button>
        {songs > 1 && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-songbook-number="" onClick={async () => { const next = numbered(items, store); if (next.length > 0 && await ask({ title: t('songbook.numberAll'), body: t('songbook.numberAsk'), confirm: t('songbook.numberAll') })) void save(next); }}>{t('songbook.numberAll')}</button>}
      </div>}
      {writes && adding && <Add store={store} busy={busy} items={items} onAdd={add} />}
    </section>
  );
}

function about(item: Item, t: ReturnType<typeof useT>): string {
  if (item.kind === 'song') {
    const first = firstLineOf(item.resource), room = roomById(item.libraryId), edition = room?.index.get(item.resource.edition_id)?.title ?? '';
    return [first === titleOf(item) ? '' : first, item.locator === '' ? '' : t('songbook.stanzasAre', { list: item.locator }), edition].filter((x) => x !== '').join(' · ');
  }
  if (item.kind === 'hour') return [t(`liturgy.hours.${item.at.hour}`), item.at.date, roomById(item.at.libraryId)?.name ?? ''].filter((x) => x !== '').join(' · ');
  if (item.kind === 'own') return t('songbook.ownText');
  return item.kind === 'missing' ? t('songbook.missingNote') : '';
}

/* -- Moving: the row stays where it is until it is let go; a line shows where it will stand (no movement of the others) ------------------- */

function useDrag(move: (from: number, to: number) => void) {
  const list = useRef<HTMLOListElement | null>(null);
  const [state, setState] = useState<{ from: number; to: number } | null>(null);
  const now = useRef(state);
  now.current = state;
  const target = (y: number, from: number): number => {
    const rows = [...(list.current?.children ?? [])].map((el) => el.getBoundingClientRect());
    const over = rows.findIndex((r) => y < r.top + r.height / 2), slot = over < 0 ? rows.length : over;
    return slot > from ? slot - 1 : slot;
  };
  const grip = (at: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setState({ from: at, to: at }); },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const s = now.current;
      if (s === null) return;
      if (e.clientY < 80) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - 80) window.scrollBy(0, 14);
      const to = target(e.clientY, s.from);
      if (to !== s.to) setState({ from: s.from, to });
    },
    onPointerUp: () => { const s = now.current; setState(null); if (s !== null && s.from !== s.to) move(s.from, s.to); },
    onPointerCancel: () => setState(null)
  });
  return { list, from: state?.from ?? null, to: state?.to ?? null, grip };
}

/* -- Small fields that save when one leaves them ------------------------------------------------------- */

function NumberField({ value, label, onSave }: { value: string; label: string; onSave: (next: string) => void }) {
  const [text, setText] = useState(value);
  const done = () => { if (text.trim() !== value) onSave(text.trim()); };
  return <input className="sb-number" value={text} maxLength={8} aria-label={label} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}
function TitleField({ value, onSave }: { value: string; onSave: (next: string) => void }) {
  const t = useT(), [text, setText] = useState(value);
  return <h1 className="wk-h1"><input className="sb-title" value={text} aria-label={t('songbook.title')} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text.trim() !== '' && text.trim() !== value) onSave(text.trim()); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></h1>;
}

/* -- What one song is here: its version, its stanzas, another heading ------------------------------------ */

function Edit({ item, revision, busy, change, onRemove }: { item: Item; revision: number; busy: boolean; change: (make: (entry: LibEntry) => SaveInput) => void; onRemove: () => void }) {
  const t = useT(), songs = useSongs(revision, true);
  const [heading, setHeading] = useState(item.heading);
  let more: ReactNode = null;
  if (item.kind === 'song') {
    const names = stanzaNames(item.resource), chosen = item.locator === '' ? names : readStanzas(item.locator, names), versions = versionsOf(item.resource, songs);
    const entryOf = (s: Song) => storeById(s.room.libraryId)?.all().find((e) => e.kind === 'lit_text' && e.data.id === s.resource.id)?.id;
    more = <>
      {versions.length > 1 && <label className="wk-field"><span>{t('songbook.version')}</span>
        <select value={`${item.libraryId}/${item.resource.id}`} disabled={busy} data-song-version="" onChange={(e) => { const s = versions.find((v) => `${v.room.libraryId}/${v.resource.id}` === e.target.value), ref = s === undefined ? undefined : entryOf(s); if (ref !== undefined) change((x) => withTarget(x, { ref, locator: '' })); }}>
          {versions.map((v) => <option key={`${v.room.libraryId}/${v.resource.id}`} value={`${v.room.libraryId}/${v.resource.id}`}>{[v.edition, v.resource.title, v.room.name].filter((x) => x !== '').join(' · ')}</option>)}
        </select></label>}
      {names.length > 1 && <fieldset className="sb-stanzas"><legend>{t('songbook.stanzas')}</legend>
        {names.map((n) => <label key={n} className="lit-check"><input type="checkbox" checked={chosen.includes(n)} disabled={busy || (chosen.length === 1 && chosen[0] === n)} data-song-stanza={n}
          onChange={(e) => change((x) => withTarget(x, { locator: writeStanzas(e.target.checked ? [...chosen, n] : chosen.filter((c) => c !== n), names) }))} />{n}</label>)}
      </fieldset>}
    </>;
  }
  return (
    <div className="sb-edit" data-song-edit="">
      {more}
      <label className="wk-field"><span>{t('songbook.heading')}</span><input value={heading} disabled={busy} onChange={(e) => setHeading(e.target.value)} onBlur={() => { if (heading.trim() !== item.heading) change((x) => patched(x, { title: heading.trim() })); }} /></label>
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-song-remove="" onClick={onRemove}>{t('songbook.remove')}</button>
    </div>
  );
}

/* -- Adding ----------------------------------------------------------------------------------------------- */

function Add({ store, busy, items, onAdd }: { store: LibraryStore; busy: boolean; items: readonly Item[]; onAdd: (data: EntryData) => Promise<void> }) {
  const t = useT();
  const [query, setQuery] = useState(''), [every, setEvery] = useState(false), [what, setWhat] = useState<'song' | 'hour' | 'own' | 'heading'>('song');
  const songs = useSongs(store.revision, every);
  const hits = useMemo(() => (query.trim() === '' ? [] : findSongs(query, songs, findableSong).slice(0, 30)), [songs, query]);
  const rooms = liturgyStores().map((s) => roomOfStore(s).room);
  const [room, setRoom] = useState(''), [date, setDate] = useState(() => todayIn(DEFAULT_CONTEXT.time_zone)), [hour, setHour] = useState<Hour>('vespers'), [heading, setHeading] = useState('');
  const number = nextNumber(items), libraryId = room === '' ? rooms[0]?.libraryId ?? '' : room;
  const has = new Set(items.flatMap((i) => (i.kind === 'song' ? [`${i.libraryId}/${i.resource.id}`] : [])));
  return (
    <section className="sb-add" data-songbook-adding="">
      <div className="wk-seg" role="group" aria-label={t('songbook.add')}>{(['song', 'hour', 'own', 'heading'] as const).map((k) => <button key={k} type="button" className={k === what ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-pressed={k === what} data-add={k} onClick={() => setWhat(k)}>{t(`songbook.kinds.${k}`)}</button>)}</div>
      {what === 'song' && <>
        <input type="search" className="sb-find" value={query} placeholder={t('songbook.findAll')} aria-label={t('songbook.findAll')} onChange={(e) => setQuery(e.target.value)} data-add-find="" />
        <label className="lit-check"><input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} />{t('songbook.every')}</label>
        {query.trim() !== '' && hits.length === 0 && <p className="wk-empty">{t('songbook.notFound')}</p>}
        <ul className="sb-list">{hits.map(({ of: s, line }) => {
          const ref = storeById(s.room.libraryId)?.all().find((e) => e.kind === 'lit_text' && e.data.id === s.resource.id)?.id;
          return <li key={`${s.room.libraryId}/${s.resource.id}`} className="sb-row">
            <span className="sb-number">{s.number}</span>
            <span className="sb-words"><strong>{s.resource.title}</strong><small>{[line ?? firstLineOf(s.resource), s.edition, s.room.name].filter((x) => x !== '').join(' · ')}</small></span>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy || ref === undefined} data-add-song={s.resource.id} onClick={() => void onAdd({ number, materials: [songMaterial(ref!)] })}>{t(has.has(`${s.room.libraryId}/${s.resource.id}`) ? 'songbook.addAgain' : 'songbook.addOne')}</button>
          </li>;
        })}</ul>
      </>}
      {what === 'hour' && (rooms.length === 0 ? <p className="wk-empty">{t('songbook.noLiturgy')}</p> : <div className="lit-controls">
        {rooms.length > 1 && <label className="wk-field"><span>{t('songbook.collection')}</span><select value={libraryId} onChange={(e) => setRoom(e.target.value)}>{rooms.map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}</select></label>}
        <label className="wk-field"><span>{t('songbook.day')}</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="wk-field"><span>{t('songbook.hour')}</span><select value={hour} onChange={(e) => setHour(e.target.value as Hour)}>{HOURS.map((h) => <option key={h} value={h}>{t(`liturgy.hours.${h}`)}</option>)}</select></label>
        <button type="button" className="wk-btn" disabled={busy || date === ''} data-add-hour="" onClick={() => void onAdd({ number, materials: [hourMaterial({ libraryId, date, hour, profile: '-', optional: '-', complementary: false })] })}>{t('songbook.addOne')}</button>
      </div>)}
      {what === 'own' && <RefPicker store={store} kinds={['text']} value={[]} multiple={false} busy={busy} canMake={false} onChange={(next) => { if (next[0] !== undefined) void onAdd({ number, materials: [{ kind: 'text', ref: next[0] }] }); }} />}
      {what === 'heading' && <form className="lit-controls" onSubmit={(e) => { e.preventDefault(); if (heading.trim() !== '') void onAdd({ title: heading.trim() }).then(() => setHeading('')); }}>
        <label className="wk-field"><span>{t('songbook.heading')}</span><input value={heading} onChange={(e) => setHeading(e.target.value)} /></label>
        <button type="submit" className="wk-btn" disabled={busy || heading.trim() === ''}>{t('songbook.addOne')}</button>
      </form>}
    </section>
  );
}
