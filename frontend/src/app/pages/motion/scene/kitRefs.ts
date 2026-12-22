/**
 * 2026-12-20 — KITS BY THEIR NAME: a scene names its kits (`"world": { "kits": ["electronics", "@lab/kit"] }`). The shipped ones
 * the engine knows itself (`kits.ts`); a kit of a knowledge base or of an imported page ("kits" of the document) is put in
 * here, as an object in the place of its name — from there on the drawing stands on its own: on a card, on a slide, in a class, in a
 * contest, in an explanation. Pure. A name nobody knows stays as it is (and is reported, `scene.kit`).
 */

import { isObject } from '../../../core/jsonKit';
import { inWords, SHIPPED_KITS } from './kits';

type Raw = Record<string, unknown>;
export type KitLookup = (name: string) => Raw | null;

const bare = (s: string): string => s.trim().replace(/^@/, '').toLowerCase();

/** The name of a kit in the app's language (`"name"` may be written in several). */
export const kitName = (kit: Raw): string => { const n = inWords(kit.name); return typeof n === 'string' ? n.trim() : ''; };

/** A lookup over kit documents: by id, lasting name (`_ref`, `ref`) or name — then `fallback`. */
export function kitLookup(kits: readonly { readonly id?: string; readonly data: Raw }[], fallback?: KitLookup): KitLookup {
  return (name) => {
    const want = bare(name);
    if (want === '') return null;
    const hit = kits.find((k) => k.id === name.trim() || bare(String(k.data._ref ?? '')) === want || bare(String(k.data.ref ?? '')) === want) ?? kits.find((k) => kitName(k.data).toLowerCase() === want);
    if (hit !== undefined) return kitOf(hit.data, name);
    return fallback?.(name) ?? null;
  };
}

/** What of the document goes into the scene: its name, and (2026-12-21) its sources — the card of a part shows them. */
function kitOf(data: Raw, name: string): Raw {
  const { _ref, _owner, _part, ...rest } = data;
  /* 2026-12-22 (KITS) — its own lasting name when it has one (a kit found by its title keeps its own name, not the title) */
  const own = typeof rest.ref === 'string' ? bare(rest.ref) : '';
  return { ...rest, ref: typeof _ref === 'string' && _ref !== '' ? _ref : own !== '' ? own : bare(name) };
}

function world(value: Raw, lookup: KitLookup): Raw {
  const asked = Array.isArray(value.kits) ? value.kits : value.kits === undefined ? [] : [value.kits];
  let changed = false;
  const kits = asked.map((k) => {
    if (typeof k !== 'string') return k;
    const kit = lookup(k);
    if (kit === null) return k;
    /* 2026-12-22 (KITS, K13/K17) — a name of the app's kits stays the app's, unless the world holds a copy under that very name (`take`):
       then the world's copy is used — the originals are only copied, never read past the world. */
    if (Object.prototype.hasOwnProperty.call(SHIPPED_KITS, k.trim()) && bare(String(kit.ref ?? '')) !== bare(k)) return k;
    changed = true;
    return kit;
  });
  return changed ? { ...value, kits } : value;
}

/** 2026-12-21 (B2) — the kits of the app a drawing names directly (`"kits": ["electronics"]`) — a course should name its own copy. */
export function shippedKitsNamed(drawing: unknown): string[] {
  let d = drawing;
  if (typeof d === 'string') {
    if (!d.includes('"kits"')) return [];
    try { d = JSON.parse(d) as unknown; } catch { return []; }
  }
  if (!isObject(d) || !isObject(d.world)) return [];
  const asked = Array.isArray(d.world.kits) ? d.world.kits : d.world.kits === undefined ? [] : [d.world.kits];
  return asked.filter((k): k is string => typeof k === 'string' && Object.prototype.hasOwnProperty.call(SHIPPED_KITS, k.trim())).map((k) => k.trim());
}

/** THE DRAWING WITH ITS KITS IN IT — the same object when there is nothing to put in; a JSON text comes back as a text. */
export function withKits<T>(drawing: T, lookup: KitLookup | undefined): T {
  if (lookup === undefined || drawing === null || drawing === undefined) return drawing;
  if (typeof drawing === 'string') {
    if (!drawing.includes('"kits"')) return drawing;
    try {
      const raw = JSON.parse(drawing) as unknown;
      const made = withKits(raw, lookup);
      return (made === raw ? drawing : JSON.stringify(made)) as T;
    } catch { return drawing; }
  }
  if (!isObject(drawing) || !isObject(drawing.world)) return drawing;
  const made = world(drawing.world, lookup);
  return made === drawing.world ? drawing : { ...(drawing as Raw), world: made } as T;
}

/** Every drawing anywhere in a document (a page with its parts) — the same document when nothing names a kit of `lookup`. */
export function withKitsEverywhere<T>(value: T, lookup: KitLookup, depth = 0): T {
  if (depth > 24 || value === null || typeof value !== 'object') return typeof value === 'string' && value.trimStart().startsWith('{') ? withKits(value, lookup) : value;
  if (Array.isArray(value)) {
    const made = value.map((x) => withKitsEverywhere(x as unknown, lookup, depth + 1));
    return made.some((x, i) => x !== value[i]) ? made as T : value;
  }
  let out: Raw = value as Raw;
  for (const [k, v] of Object.entries(value)) {
    const made = withKitsEverywhere(v as unknown, lookup, depth + 1);
    if (made !== v) out = out === value ? { ...(value as Raw), [k]: made } : { ...out, [k]: made };
  }
  return withKits(out, lookup) as T;
}
