/**
 * 2026-12-27 — WHERE THE SONG OF A SESSION STANDS (documentation/CANTORIUM.md "Publishing"): the Libraries this account reads, as places
 * (`store/publish.ts` `Place`), and the recordings of the song in them — this session's own, and those sung from the same sheet music in a
 * wider circle. A Library is opened only when the session has something to do with one.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Me } from '../../../core/me';
import { setsOfStores } from '../../../library/circles';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../../../library/library';
import { ids, str } from '../../../library/libraryKinds';
import { loadedStores, storeOf, type LibraryStore } from '../../../library/libraryStore';
import { standings, type Place, type Wider } from '../../store/publish';
import type { SessionDoc } from '../../store/model';
import type { OpenStudio } from '../../store/studio';

export interface SongPlaces {
  /** Every Library this account reads (`null`: not known yet). */
  readonly libraries: readonly OpenLibrary[] | null;
  /** Those that are open here. */
  readonly places: readonly Place[];
  readonly failed: unknown;
}

const low = (s: string): string => s.toLowerCase();

/** A circle is wider when it says so (`circles.ts`), or when everybody reads it and not the other. */
export function widerOf(places: readonly Place[]): Wider {
  const sets = setsOfStores(loadedStores()), open = new Map(places.map((p) => [p.store, p.everyone] as const));
  return (a, b) => sets.wider(a.libraryId, b.libraryId) || (open.get(a) === true && open.get(b) !== true);
}

/** `also`: a Library that is needed whatever the session says (the one chosen to publish to). */
export function useSongPlaces(me: Me, studio: OpenStudio, session: SessionDoc | null, also = ''): SongPlaces {
  const [libraries, setLibraries] = useState<readonly OpenLibrary[] | null>(null);
  const [stores, setStores] = useState<ReadonlyMap<string, LibraryStore>>(new Map());
  const [failed, setFailed] = useState<unknown>(null);
  const [, setTick] = useState(0);
  const linked = session !== null && (session.score?.library !== undefined || (session.published?.length ?? 0) > 0), wanted = linked || also !== '';

  useEffect(() => {
    if (!wanted) return undefined;
    let on = true;
    void (async () => {
      try {
        const listed = await loadLibraries(), opened = await openLibraries(me.ring, listed.libraries.filter((r) => libraryKindOf(r) === 'books'));
        if (on) setLibraries([...opened].sort((a, b) => Number(low(b.areaId) === low(studio.library.areaId)) - Number(low(a.areaId) === low(studio.library.areaId)) || a.name.localeCompare(b.name)));
      } catch (e) { if (on) { setLibraries([]); setFailed(e); } }
    })();
    return () => { on = false; };
  }, [wanted, me.ring, studio.library.areaId]);

  const need = (libraries ?? []).filter((l) => linked || low(l.libraryId) === low(also)).map((l) => l.libraryId).join(' ');
  useEffect(() => {
    let on = true;
    const off: (() => void)[] = [];
    for (const id of need.split(' ').filter((x) => x !== '')) {
      const row = libraries!.find((l) => l.libraryId === id)!, store = storeOf(me.ring, row);
      off.push(store.subscribe(() => setTick((n) => n + 1)));
      store.sync().then(() => { if (on) setStores((m) => new Map(m).set(low(id), store)); }, (e: unknown) => { if (on) setFailed(e); });
    }
    return () => { on = false; for (const f of off) f(); };
  }, [need, libraries, me.ring]);

  const places = useMemo(() => (libraries ?? []).flatMap((l): Place[] => {
    const store = stores.get(low(l.libraryId));
    return store === undefined ? [] : [{ store, everyone: l.areaPublic === true, writes: l.writes, home: low(l.areaId) === low(studio.library.areaId) }];
  }), [libraries, stores, studio.library.areaId]);
  return { libraries, places, failed };
}

/** A recording of the session's song, and whether this session made or feeds it. */
export interface SongRecording { readonly place: Place; readonly id: string; readonly title: string; readonly own: boolean }

/** The recordings of the song: this session's own first, then those that name the same sheet music. */
export function recordingsOfSong(session: SessionDoc, places: readonly Place[]): SongRecording[] {
  const out = new Map<string, SongRecording>(), link = session.score?.library?.entryId;
  const add = (id: string, own: boolean) => {
    for (const place of places) { const e = place.store.own(id); if (e?.kind === 'work' && !out.has(low(id))) out.set(low(id), { place, id: e.id, title: str(e.data, 'title'), own }); }
  };
  for (const s of standings(session, places)) if (s.row.lines !== undefined) add(s.row.of ?? s.row.entryId, true);
  if (link !== undefined) for (const place of places) for (const e of place.store.ofKind('work')) if (e.data.workType === 'recording' && ids(e.data, 'score').some((x) => low(x) === low(link))) add(e.id, false);
  return [...out.values()];
}
