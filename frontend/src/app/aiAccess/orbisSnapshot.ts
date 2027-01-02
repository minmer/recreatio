/**
 * AI ACCESS — A LAYER OF ORBIS (documentation/orbis/REVIEW-LOG.md, "Orbis over MCP"). What an assistant reads is what it writes: the export
 * of the author's side (`orbis/import/export.ts`). The snapshot itself holds only an index (world, regions, towers with their fingerprints);
 * the towers lie in pieces beside it, by region, each under its SHA-256 — so only a piece whose content changed is sealed and sent again.
 * The service reads it in `backend/Api/Library/AiMcp.Orbis.cs`. A layer above a base brings only what it says itself, and the names of
 * what it uses beneath.
 */

import { sha256 } from '../core/crypto';
import type { Ring } from '../core/keys';
import { Unreachable } from '../core/session';
import type { Words } from '../orbis/content/content';
import { exportedRegions, exportRegion, exportStories, exportWorld, type OrbisDocument } from '../orbis/import/export';
import { Model } from '../orbis/import/model';
import { Names } from '../orbis/import/names';
import type { PlanState } from '../orbis/import/state';
import { faultText } from '../orbis/store/faults';
import { Contents, openStack } from '../orbis/store/openStack';
import { planState } from '../orbis/store/planState';
import { readShelfRef, refsInWords } from '../refs/names';
import { canonical } from '../review/reviewRecord';

export interface OrbisPiece { readonly hash: string; readonly json: string }
export interface OrbisTowerIndex { readonly id: string; readonly name: string; readonly title: Words; readonly region: string; readonly print: string; readonly piece: string;
  /** 2027-01-01 — what the lists of the connector need without opening a piece; an index from before does not say them (`AiMcp.OrbisRead.cs`). */
  readonly needs: readonly string[]; readonly questions: number; readonly minutes: number }
export interface OrbisStoryIndex { readonly id: string; readonly name: string; readonly title: Words; readonly says: Words; readonly regions: readonly string[]; readonly towers: readonly string[]; readonly groups: readonly string[];
  /** Towers and groups together, as the story writes them. */
  readonly needs: readonly string[]; readonly introduces: readonly string[];
  readonly steps: number; readonly questions: readonly string[]; readonly minutes: number; readonly sound?: true; readonly print: string; readonly piece: string }
export interface OrbisSnapshot {
  readonly v: 1;
  readonly handle: string;
  readonly state: number;
  readonly head: Readonly<Record<string, unknown>>;
  readonly world: OrbisDocument;
  readonly regions: readonly { readonly id: string; readonly name: string; readonly title: Words; readonly question?: Words; readonly in?: string; readonly json: unknown }[];
  readonly towers: readonly OrbisTowerIndex[];
  /** 2027-01-02 — left out without stories. Each lies in a piece of its own, `{ story }`. */
  readonly stories?: readonly OrbisStoryIndex[];
  readonly base?: { readonly library: string; readonly handle?: string; readonly title?: Words };
  readonly buildsOn: readonly { readonly id: string; readonly name: string; readonly title?: Words; readonly kind: 'tower' | 'region' }[];
}
/** What a tower names in other parts: `on` as the tower writes it, and the collection the shelf stands for. */
export interface OrbisRest { readonly on: string; readonly entry: string; readonly library: string }
export interface OrbisBuilt {
  readonly doc: OrbisSnapshot;
  readonly pieces: readonly OrbisPiece[];
  readonly rests: ReadonlyMap<string, readonly OrbisRest[]>;
  /** The fingerprint of the world itself: title, language, regions and their questions. */
  readonly worldPrint: string;
}

/** Characters of JSON in one piece; one tower alone may be more. */
export const PIECE_JSON = 1_500_000;

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const hashOf = async (text: string): Promise<string> => hex(await sha256(text));
/** The fingerprint of a thing: the first 16 hex digits of the SHA-256 of its JSON, whatever the order of its keys. */
export const printOf = async (value: unknown): Promise<string> => (await hashOf(canonical(value))).slice(0, 16);

type Json = Readonly<Record<string, unknown>>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
function strings(value: unknown, take: (text: string, key: string) => void, key = ''): void {
  if (typeof value === 'string') take(value, key);
  else if (Array.isArray(value)) for (const v of value) strings(v, take, key);
  else if (isObject(value)) for (const [k, v] of Object.entries(value)) strings(v, take, k);
}

/** What all entrances of an exported tower need together. */
const needsIn = (tower: Json): string[] => [...new Set((Array.isArray(tower.entrances) ? tower.entrances : []).flatMap((e) => (isObject(e) && Array.isArray(e.needs) ? e.needs.filter((n): n is string => typeof n === 'string') : [])))];

export async function buildOrbis(state: PlanState, say: (done: number, total: number) => void = () => undefined): Promise<OrbisBuilt> {
  const { world, own } = state;
  const model = new Model(state);
  const names = new Names(model);
  const { data } = own.world;
  const doc = exportWorld(state);
  const { format: _format, world: w, regions: _regions, ...head } = doc as Json & { readonly world: unknown };

  /* The shelves of this layer, then those beneath it: the nearest one of a name holds. */
  const shelves = new Map<string, string>();
  for (const s of [...data.shelves, ...[...world.layers].reverse().filter((l) => l.id !== model.L).flatMap((l) => l.world.shelves)]) if (!shelves.has(s.name)) shelves.set(s.name, s.library);

  const regions: OrbisSnapshot['regions'][number][] = [];
  const towers: OrbisTowerIndex[] = [];
  const pieces: OrbisPiece[] = [];
  const rests = new Map<string, OrbisRest[]>();
  const used = new Map<string, OrbisSnapshot['buildsOn'][number]>();
  /* `needs` and `to` name a tower, a group reference is `tower/group`; a tower of a base may stand there without its handle. */
  const builds = (ref: string, key: string): void => {
    if (ref.length > 200 || /\s/.test(ref) || (key !== 'needs' && key !== 'to' && !ref.includes('/'))) return;
    const id = names.tower(ref.split('/')[0]!);
    const t = id === null ? undefined : world.towers.get(id);
    if (t !== undefined && t.layer !== model.L) used.set(t.id, { id: t.id, name: `${names.layers.find((l) => l.id === t.layer)?.handle ?? '?'}:${t.name}`, title: t.title, kind: 'tower' });
  };

  const filled = new Set(exportedRegions(state));
  const all = [...world.regions.values()].filter((r) => r.layer === model.L || filled.has(r.id));
  for (const [at, region] of all.entries()) {
    say(at, all.length);
    const one = await exportRegion(state, region.id) as Json & { readonly region: Json; readonly towers?: readonly Json[] };
    const here = one.towers ?? [];
    const name = String(one.region.name);
    if (region.layer !== model.L) { if (here.length === 0) continue; used.set(region.id, { id: region.id, name, title: region.title, kind: 'region' }); }
    regions.push({
      id: region.id, name, title: region.title, ...(region.question === '' ? {} : { question: region.question }),
      ...(typeof one.region.in === 'string' ? { in: one.region.in } : {}), json: one.region
    });
    let open: { readonly id: string; readonly tower: Json }[] = [];
    let index: Omit<OrbisTowerIndex, 'piece'>[] = [];
    let size = 0;
    const close = async (): Promise<void> => {
      if (open.length === 0) return;
      const json = JSON.stringify({ towers: open });
      const hash = await hashOf(json);
      pieces.push({ hash, json });
      towers.push(...index.map((t) => ({ ...t, piece: hash })));
      open = []; index = []; size = 0;
    };
    for (const tower of here) {
      const called = String(tower.name);
      const id = names.tower(called);
      if (id === null) continue;
      const length = JSON.stringify(tower).length;
      if (size > 0 && size + length > PIECE_JSON) await close();
      size += length;
      open.push({ id, tower });
      index.push({
        id, name: called, title: world.towers.get(id)?.title ?? called, region: name, print: await printOf(tower),
        needs: needsIn(tower), questions: Array.isArray(tower.questions) ? tower.questions.length : 0, minutes: typeof tower.minutes === 'number' ? tower.minutes : 0
      });
      const found = new Map<string, OrbisRest>();
      const rest = (on: string): void => {
        const ref = readShelfRef(on);
        const library = ref === null ? undefined : shelves.get(ref.shelf);
        if (ref !== null && library !== undefined && !found.has(on)) found.set(on, { on, entry: ref.entry, library });
      };
      strings(tower, (text, key) => { builds(text, key); for (const r of refsInWords(text)) rest(r.ref); });
      for (const r of Array.isArray(tower.rests) ? tower.rests : []) if (isObject(r) && typeof r.on === 'string') rest(r.on);
      if (found.size > 0) rests.set(id, [...found.values()]);
    }
    await close();
  }
  const stories: OrbisStoryIndex[] = [], list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []), both = (v: unknown): string[] => (isObject(v) ? [...list(v.towers), ...list(v.groups)] : []);
  for (const [id, { data: s }] of own.stories) {
    const story = ((await exportStories(state, [id])) as Json & { readonly stories: readonly Json[] }).stories[0]!, json = JSON.stringify({ story }), hash = await hashOf(json);
    pieces.push({ hash, json });
    stories.push({
      id, name: s.name, title: s.title, says: s.says, regions: list(story.regions), towers: list(story.towers), groups: list(story.groups), needs: both(story.needs), introduces: both(story.introduces), steps: s.steps,
      questions: [...new Set((story.steps as readonly Json[]).flatMap((x) => (typeof x.question === 'string' ? [x.question] : [])))], minutes: s.minutes, ...(s.sound === true ? { sound: true } : {}), print: await printOf(story), piece: hash
    });
  }
  const base = data.base === undefined ? undefined : world.layers.find((l) => l.id === data.base!.library);
  return {
    doc: {
      v: 1, handle: data.handle, state: data.state, head, world: doc, regions, towers, ...(stories.length === 0 ? {} : { stories }),
      ...(data.base === undefined ? {} : { base: { library: data.base.library, ...(base === undefined ? {} : { handle: base.world.handle, title: base.world.title }) } }),
      buildsOn: [...used.values()]
    },
    pieces, rests, worldPrint: await printOf({ world: w, regions: doc.regions ?? [] })
  };
}

/** The layer as it is now, read whole; what cannot be read stops the build with a reason, so that no half world looks like a whole one. */
export async function openOrbis(ring: Ring, library: string, say?: (done: number, total: number) => void): Promise<OrbisBuilt> {
  const got = await openStack(ring, library);
  if ('fault' in got) throw new Error(faultText(got.fault));
  /* What is not settled, or only this device's copy, is nothing to hand on (DECISIONS D84). */
  const older = got.stack.layers.find((l) => l.older);
  if (older !== undefined) throw new Error(faultText({ code: 'olderState', library: older.library }));
  if (got.stack.layers.some((l) => l.offline)) throw new Unreachable();
  return buildOrbis(planState(got.stack, new Contents(got.stack)), say);
}
