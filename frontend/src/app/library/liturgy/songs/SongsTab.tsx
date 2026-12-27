/** 2026-12-27 — the songs of a collection: found by number, first line or any line; and „Make a songbook of these" — the ticked ones, or all that are shown. */
import { useMemo, useState } from 'react';
import type { Me } from '../../../core/me';
import { useT } from '../../../core/i18n';
import { viewPath } from '../../../routes';
import { libraryKindOf, openedLibraryNames, openedLibraryRows, type OpenLibrary } from '../../library';
import { storeOf, type LibraryStore } from '../../libraryStore';
import { findableSong, findSongs, firstLineOf, newSongbook, songsIn } from '../../../scriptorium/songbook/songbook';
import { roomOfStore } from '../rooms';
import '../../../scriptorium/songbook/songbook.css';

export function SongsTab({ me, store, library }: { me: Me; store: LibraryStore; library: OpenLibrary }) {
  const t = useT(), revision = store.revision;
  const [query, setQuery] = useState(''), [ticked, setTicked] = useState<ReadonlySet<string>>(new Set()), [limit, setLimit] = useState(100);
  const [title, setTitle] = useState<string | null>(null), [into, setInto] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const songs = useMemo(() => { const { own, room } = roomOfStore(store); return songsIn(room, own); }, [store, revision]);
  const hits = useMemo(() => findSongs(query, songs, findableSong), [songs, query]);
  const shelves = openedLibraryRows().filter((r) => libraryKindOf(r) === 'writing' && r.writes);
  const taken = ticked.size > 0 ? songs.filter((s) => ticked.has(s.resource.id)) : hits.map((h) => h.of);
  const make = async () => {
    const row = shelves.find((r) => r.libraryId === into) ?? shelves[0];
    if (row === undefined) return;
    setBusy(true); setFailed(null);
    try {
      const target = storeOf(me.ring, row);
      await target.sync();
      const entry = new Map(store.all().map((e) => [String(e.data.id), e.id]));
      const book = newSongbook(title ?? '', taken.flatMap((s) => entry.get(s.resource.id) ?? []));
      await target.saveAll(book.inputs);
      window.location.hash = viewPath('scriptorium', row.libraryId, book.id).replace(/^#/, '');
    } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); setBusy(false); }
  };
  if (songs.length === 0) return <div className="lit-empty"><p>{t('songbook.noSongs')}</p></div>;
  return (
    <section data-songs={songs.length}>
      <input type="search" className="sb-find" value={query} placeholder={t('songbook.find')} aria-label={t('songbook.find')} onChange={(e) => { setQuery(e.target.value); setLimit(100); }} data-songs-find="" />
      <p className="lit-meta">{t('songbook.count', { count: hits.length })}{ticked.size > 0 && <> · {t('songbook.ticked', { count: ticked.size })} <button type="button" className="wk-link-btn" onClick={() => setTicked(new Set())}>{t('songbook.untick')}</button></>}</p>
      {shelves.length === 0 ? <p className="wk-note">{t('songbook.noScriptorium')}</p>
        : title === null ? <button type="button" className="wk-btn" disabled={taken.length === 0} data-make-songbook="" onClick={() => setTitle('')}>{t('songbook.make', { count: taken.length })}</button>
        : <form className="lit-controls" data-make-form="" onSubmit={(e) => { e.preventDefault(); if (title.trim() !== '' && !busy) void make(); }}>
          <label className="wk-field"><span>{t('songbook.title')}</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          {shelves.length > 1 && <label className="wk-field"><span>{t('songbook.scriptorium')}</span><select value={into} onChange={(e) => setInto(e.target.value)}>{shelves.map((r) => <option key={r.libraryId} value={r.libraryId}>{openedLibraryNames().get(r.libraryId) ?? ''}</option>)}</select></label>}
          <button type="submit" className="wk-btn" disabled={busy || title.trim() === ''}>{t('songbook.make', { count: taken.length })}</button>
          <button type="button" className="wk-link-btn" onClick={() => setTitle(null)}>{t('common.cancel')}</button>
        </form>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {hits.length === 0 && <p className="wk-empty">{t('songbook.notFound')}</p>}
      <ul className="lit-resources">{hits.slice(0, limit).map(({ of: s, line }) => <li key={s.resource.id}>
        <input type="checkbox" checked={ticked.has(s.resource.id)} aria-label={t('songbook.take', { title: s.resource.title })} data-tick={s.resource.id} onChange={(e) => { const next = new Set(ticked); if (e.target.checked) next.add(s.resource.id); else next.delete(s.resource.id); setTicked(next); }} />
        <a className="lit-song" href={viewPath('library', library.libraryId, 'resource', s.resource.id)}><strong>{[s.number, s.resource.title].filter((x) => x !== '').join(' ')}</strong><span>{[line ?? firstLineOf(s.resource), s.edition].filter((x) => x !== '').join(' · ')}</span></a>
      </li>)}</ul>
      {hits.length > limit && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setLimit(limit + 100)}>{t('liturgy.more')}</button>}
    </section>
  );
}
