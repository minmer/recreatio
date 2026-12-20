/**
 * Owner 2026-12-20 ("the selection of centres … the diamond and the colours and everything in a fluent transition") — GLIDE: numbers
 * that move to their new values instead of jumping. The renderer asks every frame for the values a thing should have (`to`, by key);
 * a change starts from what is shown now. A key's first values, and every value without motion, stand at once. Pure.
 * <code>
 *   Glide.to(key, values, now, moving)   the values now (over GLIDE_MS, eased)
 *   splitRibbons(was, is)                lines kept as they are · new or changed (fade in) · gone or changed (fade out)
 * </code>
 */

import type { M3Ribbon } from './m3Types';

/** As long as the regions' tints move (`TINT_MS`): everything arrives together. */
export const GLIDE_MS = 700;
export const glideK = (t: number): number => { const k = Math.max(0, Math.min(1, t / GLIDE_MS)); return k * k * (3 - 2 * k); };

interface Run { from: readonly number[]; to: readonly number[]; t0: number }

export class Glide {
  private readonly runs = new Map<string, Run>();

  to(key: string, values: readonly number[], now: number, moving: boolean): readonly number[] {
    const r = this.runs.get(key);
    if (r === undefined || !moving) { this.runs.set(key, { from: values, to: values, t0: -1e9 }); return values; }
    if (r.to.length !== values.length || r.to.some((v, i) => v !== values[i])) { r.from = Glide.at(r, now); r.to = values; r.t0 = now; }
    return Glide.at(r, now);
  }

  private static at(r: Run, now: number): readonly number[] {
    const k = glideK(now - r.t0);
    return k >= 1 ? r.to : r.to.map((v, i) => (r.from[i] ?? v) + (v - (r.from[i] ?? v)) * k);
  }
}

const same = (a: M3Ribbon, b: M3Ribbon): boolean => a === b || (a.kind === b.kind && a.width === b.width && a.style === b.style && a.strength === b.strength && a.casing === b.casing && a.rank === b.rank
  && a.colour[0] === b.colour[0] && a.colour[1] === b.colour[1] && a.colour[2] === b.colour[2] && a.points.length === b.points.length && a.points.every((v, i) => v === b.points[i]));

export function splitRibbons(was: readonly M3Ribbon[], is: readonly M3Ribbon[]): { readonly kept: M3Ribbon[]; readonly come: M3Ribbon[]; readonly gone: M3Ribbon[] } {
  const old = new Map(was.map((r) => [r.key, r]));
  const kept: M3Ribbon[] = [], come: M3Ribbon[] = [], stay = new Set<M3Ribbon>();
  for (const r of is) { const o = old.get(r.key); if (o !== undefined && same(o, r)) { kept.push(r); stay.add(o); } else come.push(r); }
  return { kept, come, gone: was.filter((r) => !stay.has(r)) };
}
