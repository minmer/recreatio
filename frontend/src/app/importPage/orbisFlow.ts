/**
 * THE ONE IMPORT PAGE — ORBIS WITHOUT THE SCREEN: what the documents say about their world, the plan against it, the save and the way
 * back. React-free, so `scripts/app-import-one-check.mjs` walks it from the pasted text to taking it back.
 */

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import type { Ring } from '../core/keys';
import type { Change } from '../orbis/content/change';
import type { Words } from '../orbis/content/content';
import type { LayerId } from '../orbis/core/types';
import { NAME } from '../orbis/import/formats';
import { plan, type Plan } from '../orbis/import/plan';
import type { Act, PlanChange, ThingKind } from '../orbis/import/changes';
import { recogniseAll } from '../orbis/import/recognise';
import { emptyState } from '../orbis/import/state';
import { faultText } from '../orbis/store/faults';
import type { Layer } from '../orbis/store/layer';
import { layerFrom, openLayer } from '../orbis/store/layer';
import { Contents, openStack, type Stack } from '../orbis/store/openStack';
import { readByEverybody } from '../orbis/store/openness';
import { planState } from '../orbis/store/planState';
import { commit, takeBack, type Saved, type SayStep } from '../orbis/store/save';

/** What came with the documents in a ZIP (`orbis/import/zip.ts`): the files by their path, and what was done to drawings. */
export interface Along { readonly media: ReadonlyMap<string, Blob>; readonly cleaned: readonly string[]; readonly refused: readonly string[] }
/** Several ZIPs of one import. */
export function together(list: readonly (Along | undefined)[]): Along | undefined {
  const all = [...new Set(list.filter((a) => a !== undefined))];
  return all.length < 2 ? all[0] : { media: new Map(all.flatMap((a) => [...a.media])), cleaned: all.flatMap((a) => a.cleaned), refused: all.flatMap((a) => a.refused) };
}

/** What the documents say about the world they are for. */
export interface Said {
  /** The collection they name; `null`: none does. */
  readonly handle: string | null;
  /** From an `orbis-world` document: enough to make the world. */
  readonly world: { readonly title: string; /** The title as written, every language of it. */ readonly titles: Words; readonly language: string; readonly audience: string; readonly viewpoint: string } | null;
  /** The world they add to (`daylight:light`): these documents belong to a layer on it. */
  readonly base: string | null;
}

const words = (v: unknown): string => (typeof v === 'string' ? v : isObject(v) ? String(Object.values(v)[0] ?? '') : '');

export function saidBy(texts: readonly string[]): Said {
  const docs = texts.flatMap((t) => recogniseAll(t)).map((r) => r.value).filter(isObject);
  const handle = docs.map((d) => d.collection).find((c): c is string => typeof c === 'string' && NAME.test(c)) ?? null;
  /* Only what a region or tower is called says where it belongs; `lex:…` in a text is a shelf. */
  const named = docs.flatMap((d) => [d.region, d.tower, ...(Array.isArray(d.towers) ? d.towers : [])]).map((x) => (isObject(x) && typeof x.name === 'string' ? x.name : ''));
  const base = named.map((n) => (n.includes(':') ? n.slice(0, n.indexOf(':')) : '')).find((h) => NAME.test(h) && h !== handle) ?? null;
  const world = docs.map((d) => (d.format === 'recreatio/orbis-world' && isObject(d.world) ? d.world : null)).find((w) => w !== null) ?? null;
  return {
    handle, base,
    world: world === null ? null : { title: words(world.title), titles: typeof world.title === 'string' || isObject(world.title) ? world.title as Words : '', language: typeof world.language === 'string' ? world.language : 'en', audience: words(world.audience), viewpoint: words(world.viewpoint) }
  };
}

export interface WorldChoice { readonly id: LayerId; readonly handle: string; readonly title: string; readonly writes: boolean }
/** `NEW`: the documents describe a world that does not exist yet. `''`: the person has to say. */
export const NEW = 'new';

export function suggestWorld(said: Said, worlds: readonly WorldChoice[], remembered: string | null, preset: string | null): string {
  const mine = worlds.filter((w) => w.writes);
  if (preset !== null && mine.some((w) => w.id === preset)) return preset;
  if (said.handle !== null) {
    const named = mine.filter((w) => w.handle === said.handle);
    if (named.length === 1) return named[0]!.id;
    if (named.length > 1) return named.find((w) => w.id === remembered)?.id ?? '';
    return said.world !== null ? NEW : '';
  }
  if (remembered !== null && mine.some((w) => w.id === remembered)) return remembered;
  return mine.length === 1 ? mine[0]!.id : '';
}

/** After "try again" with the same documents: what somebody chose stays, as long as it can be chosen. */
export const keepWorld = (was: string | null, worlds: readonly Pick<WorldChoice, 'id'>[]): string | null =>
  was !== null && was !== '' && (was === NEW || worlds.some((w) => w.id === was)) ? was : null;

/* Which world was chosen for a collection name, on this device. Only ids and short names, never content. */
const KEY = 'recreatio.import.world';
const kept = (): Record<string, string> => {
  try { const v: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}'); return isObject(v) ? (v as Record<string, string>) : {}; } catch { return {}; }
};
export const rememberedWorld = (handle: string | null): string | null => kept()[handle ?? ''] ?? null;
export function rememberWorld(handle: string | null, id: string): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...kept(), [handle ?? '']: id })); } catch { /* A locked storage remembers nothing. */ }
}

/** Every other layer this person can read, opened only as far as its index: to say what builds on a thing that goes. */
export const othersOf = (ring: Ring | null, ids: readonly LayerId[], skip: LayerId) => async (): Promise<Layer[]> => {
  const out: Layer[] = [];
  for (const id of ids) {
    if (id.toLowerCase() === skip.toLowerCase()) continue;
    const got = await openLayer(ring, id, { index: true });
    if (!('fault' in got)) out.push(got.layer);
  }
  return out;
};

export interface Opened { readonly stack: Stack }
export async function openWorld(ring: Ring | null, id: LayerId): Promise<Opened | { readonly fault: string }> {
  const got = await openStack(ring, id);
  return 'fault' in got ? { fault: faultText(got.fault) } : { stack: got.stack };
}

export const planInto = (texts: readonly string[], stack: Stack, others?: () => Promise<readonly Layer[]>, titles?: Readonly<Record<string, string>>, media?: ReadonlyMap<string, Blob>): Promise<Plan> =>
  plan(texts, planState(stack, new Contents(stack), others), { ...(titles === undefined ? {} : { titles }), ...(media === undefined ? {} : { media }) });

/** A layer that does not exist yet on a stack that does: only for looking. */
function draftOn(under: Stack, said: Said): Stack {
  const id = '00000000-0000-4000-8000-00000000000d';
  const data = {
    v: 1, handle: said.handle ?? 'world', title: '', language: said.world?.language ?? 'en', audience: '', viewpoint: '', shelves: [], state: 0,
    next: { tower: 1, region: 1, inner: 1 }, base: { library: under.top.library, state: under.top.world.data.state }
  };
  const access = { ...under.top.access, library: id, writes: true };
  const top = layerFrom({ access, name: data.handle, offline: false, now: under.top.now, raw: new Map([[id, { id, kind: 'orbis-world', version: 1, epoch: 1, data }]]), files: new Map(), rowFaults: [] })!;
  return { layers: [...under.layers, top], top, cut: under.cut, faults: under.faults };
}

/** A preview for a world that does not exist yet. `open`: it will lie where everybody reads; `under`: what it will lie on. */
export const planForNew = (texts: readonly string[], said: Said, open = false, under: Stack | null = null, media?: ReadonlyMap<string, Blob>): Promise<Plan> =>
  under !== null ? planInto(texts, draftOn(under, said), undefined, undefined, media)
    : plan(texts, emptyState(said.handle ?? 'world', said.world?.language ?? 'en', NEW, (library) => (library === NEW ? open : readByEverybody(library))), media === undefined ? {} : { media });

export type SaveResult =
  | { readonly kind: 'saved'; readonly layer: Layer }
  /** Somebody else saved meanwhile: nothing was written, here is the plan anew. */
  | { readonly kind: 'again'; readonly stack: Stack; readonly plan: Plan }
  /** `untouched`: certainly nothing has changed. Otherwise the last answer got lost and nobody knows. */
  | { readonly kind: 'failed'; readonly message: string; readonly untouched: boolean };

const failedWith = (saved: Extract<Saved, { ok: false }>): SaveResult => ({ kind: 'failed', message: saved.message, untouched: saved.why !== 'unsure' });

export async function saveChange(
  stack: Stack, change: Change, again: { readonly reopen: () => Promise<Stack | null>; readonly plan: (stack: Stack) => Promise<Plan> }, say?: SayStep
): Promise<SaveResult> {
  /* A base of which the service shows an older state: what would be saved here may lean on something it does not have (DECISIONS D84). */
  if (stack.layers.some((l) => l.older)) return { kind: 'failed', message: t('orbisStore.save.olderState'), untouched: true };
  const saved = await commit(stack.top, change, say);
  if (saved.ok) {
    /* Where the houses of the town view have kept places, the new ones get theirs now. */
    if (saved.layer.world.data.town !== undefined) {
      const all = { ...stack, layers: [...stack.layers.slice(0, -1), saved.layer], top: saved.layer };
      return { kind: 'saved', layer: await import('../orbis/ui/town/settle').then((m) => m.settleNew(all)).catch(() => saved.layer) };
    }
    return { kind: 'saved', layer: saved.layer };
  }
  if (saved.why !== 'stale') return failedWith(saved);
  const fresh = await again.reopen();
  if (fresh === null) return failedWith(saved);
  return { kind: 'again', stack: fresh, plan: await again.plan(fresh) };
}

export async function undo(layer: Layer): Promise<{ readonly ok: true; readonly layer: Layer } | { readonly ok: false; readonly message: string; readonly untouched: boolean }> {
  const got = await takeBack(layer);
  return got.ok ? { ok: true, layer: got.layer } : { ok: false, message: got.message, untouched: got.why !== 'unsure' };
}

/* -- The preview in plain words ---------------------------------------------------------------------------------- */

export const ACTS: readonly Act[] = ['new', 'changed', 'renamed', 'moved', 'deleted'];
export interface Summary { readonly act: Act; readonly count: number; readonly kinds: readonly { readonly kind: ThingKind; readonly count: number }[]; readonly changes: readonly PlanChange[] }

export function summaryOf(changes: readonly PlanChange[]): Summary[] {
  /* A region that goes takes everything in it along: that is said before all else. */
  const first = changes.some((c) => c.act === 'deleted' && c.kind === 'region');
  return (first ? [...ACTS].sort((a, b) => Number(b === 'deleted') - Number(a === 'deleted')) : ACTS).flatMap((act) => {
    const list = changes.filter((c) => c.act === act);
    if (list.length === 0) return [];
    const kinds = [...new Set(list.map((c) => c.kind))].map((kind) => ({ kind, count: list.filter((c) => c.kind === kind).length }));
    return [{ act, count: list.length, kinds, changes: list }];
  });
}
