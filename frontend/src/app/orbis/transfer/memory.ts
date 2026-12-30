/**
 * TRANSFER INTO ORBIS — WHICH LAYER CAME OUT OF WHICH EARLIER WORLD, remembered on this device: per layer, at the version the list of the account
 * names, the earlier collection or nothing. The service is asked only about a layer whose version is new here, so somebody whose layers have no
 * earlier world pays once per layer and then nothing. One sealed text (`core/copies.ts`: under the device AND the account); where nothing may be
 * kept, it lasts as long as the tab. A cache, never the truth: missing or damaged, it is asked anew.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { copiesOf, keepText, keptText } from '../../core/copies';
import { isObject, str } from '../../core/jsonKit';
import type { Ring } from '../../core/keys';
import type { LibraryRow } from '../../library/library';
import { ORIGIN_KIND, type FileRef, type Words } from '../content/content';
import type { LayerId } from '../core/types';
import { memberAccess } from '../store/access';
import { several } from '../store/faults';
import { AT_ONCE } from '../store/files';
import { openLayer, type Layer } from '../store/layer';

export interface OriginEntry extends FileRef {
  readonly v: 1; readonly from: LayerId; readonly at: string; readonly state: number;
  /** The world was there already and was only connected: taking this back never takes the world. */
  readonly connected?: true;
}

export function originEntryOf(layer: Pick<Layer, 'raw'>): { readonly id: string; readonly epoch: number; readonly data: OriginEntry } | null {
  for (const one of layer.raw.values()) if (one.kind === ORIGIN_KIND && str(one.data.from) !== '' && str(one.data.file) !== '') return { id: one.id, epoch: one.epoch, data: one.data as unknown as OriginEntry };
  return null;
}

/**
 * The same for whoever learns here: who only reads a public world never gets the entry above (the service keeps it for the members), but the way
 * in the entry of the world, with ids only.
 */
export function wayOf(layer: Pick<Layer, 'raw' | 'world'>): { readonly from: LayerId; readonly ref: FileRef; readonly epoch: number } | null {
  const entry = originEntryOf(layer), { came } = layer.world.data;
  return entry !== null ? { from: entry.data.from, ref: entry.data, epoch: entry.epoch } : came === undefined ? null : { from: came.from, ref: came, epoch: layer.world.epoch };
}

/** A layer that came out of an earlier world. */
export interface Descendant {
  readonly library: LayerId;
  /** What the list said about it when it was looked at: other words, look again. */
  readonly version: string;
  readonly from: LayerId;
  /** When it was made. */
  readonly at: string;
  readonly title: Words;
  readonly language: string;
  readonly name: string;
}
type Note = Descendant | { readonly library: LayerId; readonly version: string; readonly from: null };

const NAME = 'orbis-origins';
let held: { readonly account: string | null; readonly notes: Map<LayerId, Note> } | null = null;
/** One look at a time: two parts of a page never ask the same twice. */
let turn: Promise<unknown> = Promise.resolve();

async function notes(): Promise<Map<LayerId, Note>> {
  const account = copiesOf()?.accountId ?? null;
  if (held !== null && held.account === account && account !== null) return held.notes;
  const text = await keptText(NAME).catch(() => null);
  const now = copiesOf()?.accountId ?? null;
  if (text === null && held !== null && held.account === now) return held.notes;
  const found = new Map<LayerId, Note>();
  try {
    const raw: unknown = JSON.parse(text ?? '{}');
    if (isObject(raw) && raw.v === 1 && Array.isArray(raw.notes)) for (const n of raw.notes) if (isObject(n) && str(n.library) !== '' && str(n.version) !== '' && (n.from === null || (str(n.from) !== '' && n.title !== undefined))) found.set(str(n.library), n as unknown as Note);
  } catch { /* Damaged: asked anew. */ }
  held = { account: now, notes: found };
  return found;
}

/** The list raises the time with every entry that is written or taken away. A service that says no time: nothing is remembered. */
const versionOf = (row: LibraryRow): string => (str(row.updatedAt) === '' ? '' : `${row.updatedAt}#${row.entries}`);
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

async function look(ring: Ring, row: LibraryRow): Promise<Note | null> {
  const got = await openLayer(ring, row.libraryId, { index: true, access: memberAccess(ring, row) });
  const library = row.libraryId.toLowerCase(), version = versionOf(row);
  if ('fault' in got) return got.fault.code === 'noWorld' ? { library, version, from: null } : null;
  if (got.layer.offline || got.layer.older) return null;
  const entry = originEntryOf(got.layer), { title, language } = got.layer.world.data;
  return entry === null ? { library, version, from: null } : { library, version, from: entry.data.from, at: entry.data.at, title, language, name: got.layer.name };
}

/** THE LAYERS THAT CAME OUT OF THIS EARLIER WORLD, among these rows of the account's list, the newest first. `calm`: waited for before the service is asked. */
export function descendantsOf(ring: Ring, rows: readonly LibraryRow[], from: LayerId, calm: () => Promise<unknown> = () => Promise.resolve()): Promise<readonly Descendant[]> {
  if (rows.length === 0) return Promise.resolve([]);
  const run = async (): Promise<readonly Descendant[]> => {
    const known = await notes();
    const at = (row: LibraryRow): LayerId => row.libraryId.toLowerCase();
    const open = rows.filter((r) => versionOf(r) === '' || known.get(at(r))?.version !== versionOf(r));
    const fresh = new Map<LayerId, Note>();
    if (open.length > 0) {
      await calm();
      await several(open, AT_ONCE, async (row) => { const note = await look(ring, row).catch(() => null); if (note !== null) fresh.set(note.library, note); });
      const listed = new Set(rows.map(at));
      for (const id of [...known.keys()]) if (!listed.has(id)) known.delete(id);
      for (const [id, note] of fresh) if (note.version !== '') known.set(id, note);
      if (fresh.size > 0) void keepText(NAME, JSON.stringify({ v: 1, notes: [...known.values()] }));
    }
    /* What could not be asked now counts as it was. */
    return rows.map((r) => fresh.get(at(r)) ?? known.get(at(r))).filter((n): n is Descendant => n !== undefined && n.from !== null && same(n.from, from)).sort((a, b) => (a.at < b.at ? 1 : -1));
  };
  const mine = turn.then(run, run);
  turn = mine.catch(() => undefined);
  return mine;
}

/** As long as the page is busy opening something else, a quiet line can wait. */
export const whenCalm = (): Promise<void> => new Promise((done) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => done(), { timeout: 3000 }); else setTimeout(done, 200);
});

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null;
});
