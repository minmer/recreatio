/** 2026-12-27 — the search of the shelf in the finished songbooks: a book by its name, a song in one by number, first line or any line. */
import { useMemo } from 'react';
import { useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { findableItem, findSongs, itemsOfBook, titleOf } from '../../scriptorium/songbook/songbook';
import { str } from '../libraryKinds';
import { roomById } from '../liturgy/rooms';
import type { ShelfPart } from './shelfModel';

export function SongbookHits({ parts, words, none }: { parts: readonly ShelfPart[]; words: string; /** Nothing else was found. */ none: boolean }) {
  const t = useT();
  const hits = useMemo(() => parts.flatMap((p) => p.songbooks.flatMap((b) => {
    const name = str(b.data, 'title') || t('common.untitled'), at = (...rest: string[]) => viewPath('scriptorium', p.libraryId, b.id, ...rest);
    return [
      ...(findSongs(words, [name], (title) => ({ number: '', title, lines: [] })).length > 0 ? [{ href: at(), title: name, more: p.name }] : []),
      ...findSongs(words, itemsOfBook(b, p.look, roomById).filter((i) => i.kind !== 'heading'), findableItem).slice(0, 20)
        .map((h) => ({ href: at('piesn', h.of.node.id), title: [h.of.number, titleOf(h.of)].filter((x) => x !== '').join(' '), more: [name, h.line ?? ''].filter((x) => x !== '').join(' · ') }))
    ];
  })), [parts, words, t]);
  if (hits.length === 0) return none ? <p className="wk-empty">{t('shelf.search.none')}</p> : null;
  return (
    <section className="sh-section" data-shelf-hits="songbooks">
      <h2 className="wk-h2">{t('songbook.books')} <span className="lib-count">{hits.length}</span></h2>
      <ul className="sh-rows">{hits.map((h) => <li key={h.href}><a className="sh-row" href={h.href}><span className="sh-row-title">{h.title}</span><span className="sh-row-meta">{h.more}</span></a></li>)}</ul>
    </section>
  );
}
