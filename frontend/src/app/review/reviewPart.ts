/**
 * REVIEW LOG — THE PART FOR ASSISTANTS THAT MAY REVIEW: the review keys and the fingerprints of one collection, sealed with the key C of the link
 * and kept BESIDE its snapshot (`backend/Api/Library/AiAccess.Review.cs`). Never built for a link nobody may review through.
 */

import { openText, seal, sealText, sha256, toBase64Url } from '../core/crypto';
import type { Ring } from '../core/keys';
import { t } from '../core/i18n';
import { call } from '../core/session';
import { loadReview, reviewKeys, type ReviewKeys } from './reviewKeys';
import { partAad, restsAad } from './reviewRecord';
import type { TargetSet } from './targets';

/** Counts up when the shape changes: an older part is then built again. */
export const REVIEW_FORMAT = 1;
/** `digest`: of what the targets rest on (`restsDigest`), so that a changed Lexicon entry gives another mark. The service reads it (`ReviewMarkOf`). */
export const reviewMark = (mark: string, epoch: number, digest = ''): string => `${mark}:e${epoch}${digest}:f${REVIEW_FORMAT}`;
/** Was a part with this mark made from this state of its own collection, in this epoch and shape? What it rests on is asked separately. */
export const madeFrom = (from: string | null | undefined, mark: string, epoch: number): boolean =>
  from !== null && from !== undefined && from.startsWith(`${mark}:e${epoch}:`) && /^(r[0-9a-f]{16}:)?f\d+$/.test(from.slice(`${mark}:e${epoch}:`.length)) && from.endsWith(`:f${REVIEW_FORMAT}`);

/** The collections the targets rest on (lower case), with their marks when the part was made; `-`: could not be read there. */
export type Rests = Readonly<Record<string, string>>;
export const UNREADABLE = '-';
/** As many as the service takes. */
export const MAX_RESTS = 50;
export async function restsDigest(rests: Rests): Promise<string> {
  const ids = Object.keys(rests).sort();
  if (ids.length === 0) return '';
  const hash = await sha256(ids.map((id) => `${id}=${rests[id]}`).join('\n'));
  return `:r${[...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
/** The marks of these collections now, as far as I may read them. */
export async function marksOf(ids: readonly string[]): Promise<Rests> {
  const out: Record<string, string> = {};
  for (let at = 0; at < ids.length; at += 25) Object.assign(out, (await call<{ readonly marks: Rests }>(`/workspace/library/marks?ids=${ids.slice(at, at + 25).join(',')}`)).marks);
  return out;
}
export const sealRests = (access: Uint8Array, library: string, rests: Rests): Promise<Uint8Array> => sealText(access, restsAad(library), JSON.stringify(rests));
export async function openRests(access: Uint8Array, library: string, sealed: Uint8Array): Promise<Rests | null> {
  try {
    const got: unknown = JSON.parse(await openText(access, restsAad(library), sealed));
    return typeof got === 'object' && got !== null ? got as Rests : null;
  } catch { return null; }
}
/** Another state than then? What I may not read counts as unchanged: whoever may read it finds out. What could not be read then and can now is worth a new part. */
export const restsMoved = (then: Rests, now: Rests): boolean => Object.entries(then).some(([id, mark]) => now[id] !== undefined && now[id] !== mark);

const MAX_PART = 8 * 1024 * 1024;

export const reviewJson = (library: string, keys: ReviewKeys, set: TargetSet, madeAt: string, rests: Rests = {}): string => JSON.stringify({
  v: 1, library: library.toLowerCase(), name: set.name, madeAt, ...(set.state === undefined ? {} : { state: set.state }),
  slotKey: toBase64Url(keys.slotKey), keys: [...keys.byEpoch].map(([epoch, key]) => ({ epoch, key: toBase64Url(key) })),
  targets: set.targets, others: set.others, rests
});

/** `null`: no key of the present epoch can be had here — another author's browser has to bring it. */
export async function sealReviewPart(ring: Ring, areaId: string, library: string, access: Uint8Array, set: TargetSet, rests: Rests = {}): Promise<{ readonly sealed: Uint8Array; readonly epoch: number } | null> {
  const page = await loadReview(library, undefined, 1);
  const keys = await reviewKeys(ring, areaId, library, page);
  if (keys === null || keys.now === null) return null;
  const { gzip } = await import('../orbis/store/files');
  const sealed = await seal(access, partAad(library), await gzip(new TextEncoder().encode(reviewJson(library, keys, set, new Date().toISOString(), rests))));
  if (sealed.length > MAX_PART) throw new Error(t('review.partTooLarge'));
  return { sealed, epoch: keys.epoch };
}

