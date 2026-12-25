/**
 * 2026-12-25 — RENDERS, A CACHE (documentation/CANTORIUM.md "Data model", order §0.1): a finished (final-quality) render of a take
 * is kept as a sealed FLAC of the studio, named in `TakeDoc.renders` under the key of what made it — the edit list, the tier and the
 * analysis version (`renderKey`). Newest first, at most `RENDERS_KEPT` per take; an older one goes when a new one comes. A render is
 * never a source: any of them may be dropped at any time (`dropRenders`) and is made again from the take and its edits. Previews
 * (tier A while editing) live only in memory and never come here.
 *
 * The key: FNV-1a (32-bit, two seeds → 64 bits as hex) over the canonical JSON of the edit list (keys sorted, absent fields left
 * out), so the same corrections give the same key on every device.
 */

import type { LibraryStore } from '../../library/libraryStore';
import type { MediaRef } from '../../cogita/schema';
import type { EditList, Tier } from '../dsp/types';
import { TAKE, type TakeDoc } from './model';
import { audioFile, FLAC_CODEC, readAudio, type AudioCodec, type DecodedAudio } from './audio';
import { mustGet, refOf, saveOf, studioIndex } from './docs';

/** How many finished renders a take keeps. */
export const RENDERS_KEPT = 3;

/** JSON with sorted keys and no `undefined` — the same value always gives the same text. Pure. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

function fnv1a(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The key of a render: what was corrected (`edits`), by which tier, from which analysis version. Pure. */
export function renderKey(edits: EditList, tier: Tier, analysisV?: number): string {
  const text = `${canonicalJson(edits)}|${tier}|${analysisV ?? ''}`;
  return `${fnv1a(text, 0x811c9dc5).toString(16).padStart(8, '0')}${fnv1a(text, 0x050c5d1f).toString(16).padStart(8, '0')}`;
}

type RenderRow = NonNullable<TakeDoc['renders']>[number];

/** The kept renders after one more came in: the new one first, the same key never twice, at most `max`; `dropped` are to delete. Pure. */
export function pruneRenders(list: readonly RenderRow[], added: RenderRow, max: number = RENDERS_KEPT): { readonly kept: RenderRow[]; readonly dropped: RenderRow[] } {
  const others = list.filter((r) => r.key !== added.key);
  const same = list.filter((r) => r.key === added.key && r.file.file !== added.file.file);
  const kept = [added, ...others].slice(0, Math.max(1, max));
  return { kept, dropped: [...same, ...others.slice(Math.max(1, max) - 1)] };
}

/** A take's kept render of this key, if there is one. Pure. */
export const findRender = (take: TakeDoc, key: string): MediaRef | null => refOf(take.renders?.find((r) => r.key === key)?.file);

/** KEEP A FINISHED RENDER of a take (FLAC 24-bit); the oldest beyond `RENDERS_KEPT` goes. */
export async function keepRender(
  store: LibraryStore, takeId: string, key: string, audio: { readonly channels: readonly Float32Array[]; readonly sr: number },
  options: { readonly codec?: AudioCodec; readonly max?: number } = {}
): Promise<TakeDoc> {
  mustGet(studioIndex(store).takes, takeId);
  const file = await audioFile(audio.channels, audio.sr, 24, 'render', options.codec ?? FLAC_CODEC);
  const ref = await store.upload(file);
  const now = mustGet(studioIndex(store).takes, takeId);
  const { kept, dropped } = pruneRenders(now.doc.renders ?? [], { key, file: ref, at: new Date().toISOString() }, options.max);
  const doc: TakeDoc = { ...now.doc, renders: kept };
  try {
    await store.save(saveOf(takeId, TAKE, doc));
  } catch (e) {
    await store.removeFiles([ref]).catch(() => undefined);
    throw e;
  }
  if (dropped.length > 0) await store.removeFiles(dropped.map((r) => r.file)).catch(() => undefined);
  return doc;
}

/** A kept render's audio — `null` when there is none of this key (render again). */
export async function loadRender(store: LibraryStore, take: TakeDoc, key: string, options: { readonly codec?: AudioCodec } = {}): Promise<DecodedAudio | null> {
  const ref = findRender(take, key);
  if (ref === null) return null;
  try {
    return await readAudio(await store.fileBlob(ref), options.codec ?? FLAC_CODEC, take.samples);
  } catch {
    return null;
  }
}

/** DROP THE CACHE: the renders of these takes (all takes of the studio when none are named). Returns how many files went. */
export async function dropRenders(store: LibraryStore, takeIds?: readonly string[]): Promise<number> {
  const index = studioIndex(store);
  const takes = (takeIds ?? [...index.takes.keys()]).map((id) => index.takes.get(id)).filter((t) => t !== undefined && (t.doc.renders ?? []).length > 0);
  let files = 0;
  for (const take of takes) {
    const { renders, ...rest } = take!.doc;
    await store.save(saveOf(take!.id, TAKE, rest));
    await store.removeFiles((renders ?? []).map((r) => r.file)).catch(() => undefined);
    files += renders?.length ?? 0;
  }
  return files;
}
