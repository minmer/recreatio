/**
 * 2026-12-26 — EINE HÖHENKARTE LESEN (`HeightMap`, documentation/COGITA-WORLDS.md): ohne die Insel und alles, was sie rechnet — so liest sie
 * jeder, der nur wissen will, was eine andere Welt hat (`near.ts`, die Prüfungen, der Import). Gebaut wird sie in `heightMap.ts`.
 *
 * <code>
 *   readHeightMap     ein gespeichertes Dokument — null: keines, eine alte Fassung, etwas Kaputtes
 *   towerIn           ein Verweis („@name", eine Kennung, lang oder kurz) → die Stelle des Turms
 *   nameKey           wie ein Verweis verglichen wird; so stehen auch Fragen in `TowerPicture.asked`
 * </code>
 * Rein; geprüft in `scripts/app-worlds-height-check.mjs`.
 */

import { longUuid, shortUuid } from '../worldIndex';
import { crossOf } from './outerRefs';
import type { HeightMap } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT = /^[A-Za-z0-9_-]{22}$/;

/** Eine Kennung kurz (22 Zeichen); eine, die keine UUID ist (Prüfungen), bleibt, wie sie ist. */
export const shortId = (id: string): string => (UUID.test(id) ? shortUuid(id.toLowerCase()) : id);
/** … und zurück. */
export const longId = (short: string): string => (SHORT.test(short) ? longUuid(short) : short);

/**
 * WIE EIN VERWEIS VERGLICHEN WIRD: ein bleibender Name klein geschrieben ohne „@", eine Kennung kurz. So steht in `TowerPicture.asked` eine
 * Frage, nach der andere fragen: die Höhenkarte kennt nur Türme beim Namen, also nennt das Bild die Frage so, wie sie gefragt wurde.
 */
export const nameKey = (ref: string): string => { const r = ref.trim(); return r.startsWith('@') ? r.slice(1).toLowerCase() : shortId(r); };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const numbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x));

/**
 * EIN GESPEICHERTES DOKUMENT LESEN. Streng, wo eine Lücke etwas Falsches sagte (Türme, Voraussetzungen); was sonst fehlt, ist leer — das Speichern
 * lässt leere Listen fort (`cleanData`).
 */
export function readHeightMap(data: unknown): HeightMap | null {
  if (!isObject(data) || data.v !== 2 || typeof data.at !== 'string' || typeof data.count !== 'number') return null;
  const { ids, refs, labels, xy, h, needs } = data;
  if (!strings(ids) || !strings(refs) || !strings(labels) || !numbers(h) || !Array.isArray(xy) || !Array.isArray(needs)) return null;
  const n = ids.length;
  if ([refs, labels, h, xy, needs].some((l) => l.length !== n)) return null;
  const tower = (i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < n;
  if (!xy.every((p) => numbers(p) && p.length === 2) || !needs.every((l) => Array.isArray(l) && l.every(tower))) return null;
  const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const ring = (v: unknown): number[] => (numbers(v) && v.length % 2 === 0 ? v : []);
  /* Der Name gehört zu seiner Zeile: beide werden zusammen gelesen, und passt die Länge nicht, gilt keiner. */
  const named = strings(data.provesRefs) && data.provesRefs.length === rows(data.proves).length ? data.provesRefs : null;
  const proves = rows(data.proves).map((p, i) => [p, named?.[i] ?? ''] as const).filter((x): x is readonly [[string, string[]], string] => Array.isArray(x[0]) && typeof x[0][0] === 'string' && strings(x[0][1]));
  return {
    v: 2, at: data.at, count: data.count, ids, refs, labels, xy: xy as [number, number][], h, needs: needs as number[][],
    outer: rows(data.outer).filter((o): o is [number, string] => Array.isArray(o) && tower(o[0]) && crossOf(o[1]) !== null),
    proves: proves.map(([p]) => p), ...(named === null ? {} : { provesRefs: proves.map(([, name]) => name) }),
    asks: rows(data.asks).filter((a): a is string => crossOf(a) !== null),
    regions: rows(data.regions).filter(isObject).map((r) => ({
      name: typeof r.name === 'string' ? r.name : '', level: typeof r.level === 'number' ? r.level : 0, towers: rows(r.towers).filter(tower), ring: ring(r.ring)
    })),
    coast: ring(data.coast)
  };
}

const LOOKUP = new WeakMap<HeightMap, ReadonlyMap<string, number>>();
/** Wo ein Turm steht: „@name", eine Kennung lang oder kurz — `-1`: diese Karte kennt ihn nicht (oder nicht mehr). */
export function towerIn(map: HeightMap, ref: string): number {
  let at = LOOKUP.get(map);
  if (at === undefined) {
    const made = new Map<string, number>();
    map.ids.forEach((id, i) => made.set(`#${id}`, i));
    map.refs.forEach((r, i) => { if (r !== '' && !made.has(`@${r.toLowerCase()}`)) made.set(`@${r.toLowerCase()}`, i); });
    at = made;
    LOOKUP.set(map, at);
  }
  const r = ref.trim();
  return at.get(r.startsWith('@') ? `@${nameKey(r)}` : `#${nameKey(r)}`) ?? -1;
}
