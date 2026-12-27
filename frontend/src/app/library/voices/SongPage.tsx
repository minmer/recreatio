/**
 * 2026-12-27 — `#/piesn/<collection>/<recording or piece>`: the page of a song for everybody who may read it — in a public area without an
 * account. The same words, sheet music and recordings as in the app (`liturgy/songs/SongMusic.tsx`), read the way of a page
 * (`libraryOpen.ts`); a link may carry a choice of voices (`lines.ts` `choiceText`).
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { hashQuery, type Address } from '../../routes';
import { Loading } from '../../ui/Loading';
import { usePageLibrary } from '../libraryOpen';
import { ids, str, type LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { SongForEveryone } from '../liturgy/songs/SongMusic';
import './voices.css';

export function SongPage({ address }: { address: Address }) {
  const t = useT();
  const library = address.slug ?? '', id = address.tail[0] ?? '';
  const { store, state, revision } = usePageLibrary(library === '' ? null : library);
  const start = useMemo(hashQuery, [library, id]);
  if (state === 'loading') return <Loading />;
  const entry = store?.get(id);
  if (store === null || entry === undefined || entry.kind !== 'work') return <main className="vp-page"><h1 className="wk-h2">{t('voices.page.closed')}</h1><p>{t('voices.page.closedNote')}</p></main>;
  return <Song key={revision} store={store} entry={entry} start={start} />;
}

function Song({ store, entry, start }: { store: LibraryStore; entry: LibEntry; start: URLSearchParams }) {
  const t = useT();
  const piece = str(entry.data, 'workType') === 'piece' ? entry : store.get(ids(entry.data, 'piece')[0] ?? '');
  return (
    <main className="vp-page" data-song-page={entry.id}>
      <h1 className="wk-h1">{str(piece?.data ?? entry.data, 'title') || t('common.untitled')}</h1>
      <SongForEveryone store={store} piece={piece} recording={str(entry.data, 'workType') === 'recording' ? entry : undefined} start={start} />
    </main>
  );
}
