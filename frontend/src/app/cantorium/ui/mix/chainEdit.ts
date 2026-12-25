/**
 * 2026-12-25 — THE MIX AS THE MIXER EDITS IT: a stored chain made whole (a mix written by an older version, by an import or by hand
 * may lack parts — every missing part takes the role's default, `dsp/mix/chain.ts`), a value set at a path without touching the
 * rest, and the extra the mixer keeps beside the chain's own fields: the choice of the denoise model (`denoise.model`, read by
 * `mixEngine.ts`; the chain's code ignores it). Pure.
 */

import { defaultBus, defaultChain } from '../../dsp/mix/chain';
import type { BusChain, TrackChain } from '../../dsp/mix/types';
import type { TrackRole } from '../../dsp/types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `base` with what `stored` has of the same shape, two levels deep (arrays and plain values taken as stored when of the same kind). */
function merged<T extends object>(base: T, stored: unknown): T {
  if (!isObj(stored)) return base;
  const out: Obj = { ...(base as Obj) };
  for (const [k, b] of Object.entries(base as Obj)) {
    const s = stored[k];
    if (s === undefined) continue;
    if (isObj(b) && isObj(s)) out[k] = merged(b, s);
    else if (Array.isArray(b) && Array.isArray(s)) out[k] = s;
    else if (typeof b === typeof s) out[k] = s;
  }
  /* Extras the mixer keeps (the denoise model choice) survive. */
  if (isObj(stored.denoise) && typeof stored.denoise.model === 'boolean' && isObj(out.denoise)) out.denoise = { ...out.denoise, model: stored.denoise.model };
  return out as T;
}

/** A track's chain as stored, made whole for its role. */
export function fullChain(role: TrackRole, stored?: unknown): TrackChain {
  const base = defaultChain(role);
  const chain = merged(base, stored);
  return { ...chain, role };
}

/** The bus as stored, made whole. */
export const fullBus = (stored?: unknown): BusChain => merged(defaultBus(), stored);

/** A copy of `value` with the value at `path` replaced. */
export function setPath<T>(value: T, path: readonly (string | number)[], next: unknown): T {
  if (path.length === 0) return next as T;
  const [head, ...rest] = path;
  if (Array.isArray(value)) {
    const copy = [...value];
    copy[head as number] = setPath(copy[head as number], rest, next);
    return copy as T;
  }
  const obj = (isObj(value) ? value : {}) as Obj;
  return { ...obj, [head as string]: setPath(obj[head as string], rest, next) } as T;
}

/** Whether the denoise model stands in for the chain's own gating on this track. */
export const usesDenoiseModel = (chain: TrackChain): boolean => chain.denoise.model === true;

/** The chain with the denoise model on or off. */
export const withDenoiseModel = (chain: TrackChain, on: boolean): TrackChain => ({ ...chain, denoise: { ...chain.denoise, model: on } });

/** A send level is off at −120 dB or below (`chain.ts`). */
export const SEND_OFF = -120;
