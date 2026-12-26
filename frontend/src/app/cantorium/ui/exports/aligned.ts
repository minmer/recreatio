/**
 * 2026-12-26 — ALL TAKES OF A VOICE, ALIGNED (documentation/CANTORIUM.md "Mix", exports): every take as sung and the chosen version, as files
 * that all begin at the same moment and are equally long, so that they lie right when they are dropped at the start of any other
 * program. At the takes' own rate the samples are untouched; takes of different rates meet at the mix rate. Pure.
 */

import { assembled, type TakeSamples } from '../../dsp/regie/versions';
import { resample } from '../../dsp/resample';
import type { CompSegment } from '../../store/model';

export interface AlignedSpan {
  readonly from: number;
  readonly to: number;
  readonly sr: number;
}

/** The common stretch: from the first sample of any take (the session's zero at the latest) to the last. */
export function alignedSpan(takes: readonly { readonly at: number; readonly seconds: number; readonly sr: number }[], mixRate: number): AlignedSpan {
  const rates = new Set(takes.map((t) => t.sr));
  return {
    from: Math.min(0, ...takes.map((t) => t.at)), to: Math.max(0, ...takes.map((t) => t.at + t.seconds)),
    sr: rates.size === 1 ? takes[0]!.sr : mixRate
  };
}

const atRate = (t: TakeSamples, sr: number): TakeSamples => (t.sr === sr ? t : { audio: resample(t.audio, t.sr, sr), sr, at: t.at });

/** One take in the common stretch, silent before and after it, on the nearest sample. */
export function alignedTake(take: TakeSamples, span: AlignedSpan): Float32Array {
  const x = atRate(take, span.sr), out = new Float32Array(Math.round((span.to - span.from) * span.sr)), k = Math.round((x.at - span.from) * span.sr);
  out.set(x.audio.subarray(0, Math.max(0, out.length - k)), k);
  return out;
}

/** The chosen version in the same stretch. */
export const alignedComp = (segments: readonly CompSegment[], takes: ReadonlyMap<string, TakeSamples>, span: AlignedSpan): Float32Array => {
  const at = new Map([...takes].map(([id, t]) => [id, atRate(t, span.sr)] as const));
  return assembled(segments, (id) => at.get(id) ?? null, span.from, span.to, span.sr);
};
