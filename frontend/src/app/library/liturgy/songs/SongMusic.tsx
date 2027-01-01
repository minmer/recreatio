/** 2026-12-27 — the words, the sheet music and the recordings of a song on one page: under the text in Liturgia and on the page of the piece (`songModel.ts`). */
import { useT } from '../../../core/i18n';
import { viewPath } from '../../../routes';
import { itemsOf, kindOf, str, type LibEntry } from '../../libraryKinds';
import { loadedStores, type Entry, type LibraryStore } from '../../libraryStore';
import { MusicFiles } from '../../MusicFiles';
import { RecordingVoices } from '../../voices/RecordingVoices';
import { LinesView } from '../LiturgyText';
import { roomOfStore, storeById } from '../rooms';
import { indexOf } from '../resources';
import { resourceLines } from '../text';
import { MoveWords } from './MoveWords';
import { musicOfPiece, musicOfWords, type SongMusic } from './songModel';
import '../liturgy.css';

const everything = (): LibEntry[] => loadedStores().flatMap((s) => [...s.all()]);
const homeOf = (e: LibEntry): LibraryStore | undefined => storeById((e as Entry).libraryId);
const hrefOf = (e: LibEntry): string => viewPath('library', (e as Entry).libraryId, ...(e.kind === 'work' ? [e.id] : ['resource', str(e.data, 'id')]));
const nothing = () => Promise.resolve(null);

/** Under the text of a song. `words: false`: the page already lists the other versions of the words. */
export function MusicOfSong({ text, words = true }: { text: LibEntry; words?: boolean }) {
  const m = musicOfWords(everything(), text);
  return <Music of={words ? m : { ...m, words: [] }} besides={text.id} />;
}

/** `away`: a page for everybody (`voices/SongPage.tsx`) — its own stores, no way into the workspace, the choice of voices its link carries. */
interface Away { readonly homeOf: (e: LibEntry) => LibraryStore | undefined; readonly first?: string; readonly start?: URLSearchParams }

function Music({ of: m, besides, away }: { of: SongMusic; besides: string; away?: Away }) {
  const t = useT(), home = away?.homeOf ?? homeOf;
  const title = (e: LibEntry) => { const says = str(e.data, 'title') || t('common.untitled'); return away === undefined ? <a href={hrefOf(e)}>{says}</a> : says; };
  const versions = m.words.filter((w) => w.id !== besides), pieces = m.pieces.filter((p) => p.id !== besides);
  const list = (rows: readonly LibEntry[]) => <ul>{rows.map((e) => <li key={e.id}>{title(e)}</li>)}</ul>;
  const files = (rows: readonly LibEntry[]) => rows.map((e) => {
    const store = home(e);
    return <div key={e.id} className="lit-music"><h4>{title(e)}</h4>{store !== undefined && itemsOf(e.data, 'files').length > 0 && <MusicFiles store={store} data={e.data} set={() => undefined} commit={nothing} readOnly which="files" {...(away === undefined ? { entryId: e.id } : {})} />}</div>;
  });
  const recordings = [...m.recordings.filter((e) => e.id === away?.first), ...m.recordings.filter((e) => e.id !== away?.first)];
  if (versions.length + pieces.length + m.scores.length + m.recordings.length === 0) return null;
  return (
    <section className="lit-song-music" data-song-music={`${m.words.length} ${m.pieces.length} ${m.scores.length} ${m.recordings.length}`}>
      {versions.length > 0 && <><h3>{t('songbook.music.versions')}</h3>{list(versions)}</>}
      {pieces.length > 0 && <><h3>{t('songbook.music.pieces')}</h3>{list(pieces)}</>}
      {m.scores.length > 0 && <><h3>{t('songbook.music.scores')}</h3>{files(m.scores)}</>}
      {recordings.length > 0 && <><h3>{t('songbook.music.recordings')}</h3>{recordings.map((e) => {
        const store = home(e);
        return <div key={e.id} className="lit-music"><h4>{title(e)}</h4>{store !== undefined && <RecordingVoices recording={e} store={store} {...(e.id === away?.first && away.start !== undefined ? { start: away.start } : {})} />}</div>;
      })}</>}
    </section>
  );
}

/** On the page of the piece: the words it points at; words it still holds itself can be moved. */
export function SongOfPiece({ piece, readOnly, store }: { piece: Entry; readOnly: boolean; store: LibraryStore }) {
  const t = useT(), m = musicOfPiece(everything(), piece);
  const own = m.words.find((w) => (Array.isArray(piece.data.words) ? piece.data.words : [piece.data.words]).includes(w.id));
  const home = own === undefined ? undefined : homeOf(own), index = home === undefined ? undefined : indexOf(roomOfStore(home).room.entities), text = index?.get(str(own?.data ?? {}, 'id'));
  return (
    <>
      {text?.entity_type === 'text_resource' && <section className="lit-song-words" data-song-words={text.id}>
        <h3>{kindOf('work')?.fields.find((f) => f.key === 'words')?.label}</h3>
        <LinesView lines={resourceLines(text, { look: (id) => { const e = index?.get(id); return e?.entity_type === 'text_resource' ? e : undefined; } })} />
        <p><a href={hrefOf(own!)}>{t('songbook.itsPage')}</a></p>
      </section>}
      {str(piece.data, 'lyrics') !== '' && !readOnly && <MoveWords piece={piece} store={store} pointed={own !== undefined} />}
      <Music of={{ ...m, words: m.words.filter((w) => w.id !== own?.id) }} besides={piece.id} />
    </>
  );
}

/** The page of a song for everybody who may read it: the words, the sheet music, the recordings — read the way of a page. */
export function SongForEveryone({ store, piece, recording, start }: { store: LibraryStore; piece?: LibEntry; recording?: LibEntry; start: URLSearchParams }) {
  const stores = [store, ...store.peers()], find = (e: LibEntry) => stores.find((s) => s.libraryId === (e as Entry).libraryId);
  const m = piece === undefined ? { words: [], pieces: [], scores: [], recordings: recording === undefined ? [] : [recording] } : musicOfPiece(store.readable(), piece);
  const own = m.words[0], home = own === undefined ? undefined : find(own);
  return (
    <>
      <Music of={{ ...m, words: [], pieces: [] }} besides="" away={{ homeOf: find, start, ...(recording === undefined ? {} : { first: recording.id }) }} />
      {home !== undefined && own !== undefined && <Words of={own} home={home} />}
    </>
  );
}

function Words({ of: own, home }: { of: LibEntry; home: LibraryStore }) {
  const index = indexOf(roomOfStore(home).room.entities), text = index.get(str(own.data, 'id'));
  return text?.entity_type !== 'text_resource' ? null : (
    <section className="lit-song-words" data-song-words={text.id}>
      <h3>{kindOf('work')?.fields.find((f) => f.key === 'words')?.label}</h3>
      <LinesView lines={resourceLines(text, { look: (id) => { const e = index.get(id); return e?.entity_type === 'text_resource' ? e : undefined; } })} />
    </section>
  );
}
