/**
 * REFERENCES — THE TWO QUESTIONS, ASKED IN THE APP:
 *   dependantsOf(targets)   who builds on this, over everything this account can read (`dependants.ts`)
 *   openReference(ref, …)   what `shelf:entry` is (`openReference.ts`)
 *
 * What is open in this tab is read from there; everything else beside it, first from the copy of this device, and let go afterwards. Without
 * a network the kept list and the kept copies answer, and what has none is named.
 */

import { ringHere } from '../core/ringOf';
import { Unreachable } from '../core/session';
import { containerPath, loadLibraries, openLibraries, orbisRows, studioRows, type OpenLibrary } from '../library/library';
import { asideStore, wholeStore, type Entry, type LibraryStore } from '../library/libraryStore';
import { hitHref, hitTitle } from '../library/refLabels';
import type { FileRef } from '../orbis/content/content';
import type { Fault } from '../orbis/store/faults';
import type { Layer } from '../orbis/store/layer';
import { CannotRead, lookFor, type Collection, type Dependants, type LookOptions, type Readers, type Targets, type Why } from './dependants';
import { partOfCollection } from './parts';

const pause = (): Promise<void> => new Promise((done) => { setTimeout(done, 0); });
/** So long is one collection waited for. */
const PATIENCE_MS = 45_000;
const inTime = <X>(work: Promise<X>): Promise<X> => new Promise((done, fail) => {
  const timer = setTimeout(() => { fail(new CannotRead('failed')); }, PATIENCE_MS);
  work.then((x) => { clearTimeout(timer); done(x); }, (e: unknown) => { clearTimeout(timer); fail(e instanceof Error ? e : new Error(String(e))); });
});
const whyOf = (e: unknown): Why => (e instanceof CannotRead ? e.why : e instanceof Unreachable || (e as { verdict?: unknown } | null)?.verdict === 'unreachable' || globalThis.navigator?.onLine === false ? 'offline' : 'failed');
const faultWhy = (f: Fault): Why => (f.code === 'offline' ? 'offline' : f.code === 'locked' || f.code === 'fileLocked' || f.code === 'noAccess' ? 'locked' : 'failed');

/** Everything this account can read, for one question. */
export function browserReaders(): Readers {
  const rows = new Map<string, OpenLibrary>();
  const layers = new Map<string, Layer>();
  const list = async (): Promise<readonly OpenLibrary[]> => {
    const ring = ringHere();
    if (ring === null) throw new CannotRead('locked');
    const books = await loadLibraries().catch(() => loadLibraries('kept'));
    return openLibraries(ring, [...books.libraries, ...studioRows(), ...orbisRows()]);
  };
  const storeFor = async (library: string): Promise<LibraryStore> => {
    const had = wholeStore(library);
    if (had !== undefined) return had;
    const ring = ringHere(), row = rows.get(library);
    if (ring === null || row === undefined) throw new CannotRead('locked');
    const store = asideStore(ring, row);
    try { await inTime(store.sync()); } catch (e) { if (!store.loaded) throw new CannotRead(whyOf(e)); }
    return store;
  };
  return {
    pause,
    collections: async () => {
      for (const row of await list()) rows.set(row.libraryId, row);
      return [...rows.values()].map((r): Collection => ({ library: r.libraryId, name: r.name, part: partOfCollection(r.kind), open: wholeStore(r.libraryId) !== undefined }));
    },
    shelf: async (one) => {
      const store = await storeFor(one.library);
      return {
        library: one.library,
        entries: () => store.all(),
        ownByKey: (key) => store.ownByKey(key),
        title: (e) => (one.part === 'cantorium' ? store.title(e as Entry) || one.name : hitTitle(e as Entry, store)),
        href: (e) => (one.part === 'cantorium' ? containerPath(one.library, e.id) : hitHref(e as Entry, store))
      };
    },
    layer: async (one, whole) => {
      const [{ openLayer }, { layersOf, Contents }, { readPack }] = await Promise.all([import('../orbis/store/layer'), import('../orbis/store/openStack'), import('../orbis/store/readContent')]);
      const opened = await inTime(openLayer(ringHere(), one.library, { index: !whole }));
      if ('fault' in opened) throw new CannotRead(faultWhy(opened.fault));
      const { layer } = opened;
      layers.set(one.library, layer);
      const stack = { layers: [layer], top: layer, cut: null, faults: [] };
      const contents = new Contents(stack);
      return {
        layer: layersOf(stack)[0]!,
        pack: async (_region, file: FileRef) => {
          const got = await inTime(contents.file(layer.library, file, readPack));
          if ('fault' in got) throw new CannotRead(faultWhy(got.fault));
          return got.value;
        },
        href: (kind, id) => (kind === 'world' ? containerPath(one.library) : containerPath(one.library, kind === 'tower' ? 'at' : 'region', id))
      };
    }
  };
}

/**
 * WHO BUILDS ON THESE, over everything the author can read. A list of ids: entries of any part, towers (`<layer>:<n>`) and groups
 * (`<tower>#<n>`) of Orbis; regions and whole collections by name (`Targets`). `onUpdate` hears every step; the promise never fails.
 */
export const dependantsOf = (targets: readonly string[] | Targets, options: LookOptions = {}): Promise<Dependants> => lookFor(targets, browserReaders(), options);

