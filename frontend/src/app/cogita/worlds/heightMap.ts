/**
 * 2026-12-26 — DIE HÖHENKARTE EINER WELT (`HeightMap`, documentation/COGITA-WORLDS.md): was andere Welten von dieser wissen müssen, in
 * EINEM kleinen versiegelten Dokument neben dem Verzeichnis (Art `worldmap`, Fassung 2) — ihre Türme mit Namen, Höhe, Ort und
 * Voraussetzungen, was sie in anderen Welten verlangt und beweist, und ihre Umrisse für die Karte der Gruppe. Für alle dasselbe; was ein
 * Lernender hat, steht in seinem Bild (`TowerPicture`).
 *
 * <code>
 *   buildHeightMap    aus der Baza, ihrer Welt und ihrer Insel, wie die Weltkarte sie zeichnet — nur EIGENE Türme (nie die einer Quelle)
 *   heightMapOf       dasselbe aus der Baza allein (rechnet Karten, Welt und Insel; die Quellen müssen geöffnet sein)
 * </code>
 * Gelesen wird sie mit `heightRead.ts` (leicht, ohne die Insel). Orte sind die der Insel (`Island.pos`, x nach rechts, y wie dort). Rein; geprüft in `scripts/app-worlds-height-check.mjs`.
 */

import type { Card } from '../cardBasics';
import { baseWorldViewOf } from '../classes/subWorld';
import type { Flow } from '../flow';
import type { CogitaLibrary } from '../store';
import { readView } from '../views';
import { stampOf } from '../worldIndex';
import { ringArea, ringsOf, SEA } from '../worldmap/regions/rgFields';
import type { Island } from '../worldmap/regions/rgIsland';
import { mapDataOf } from '../worldmap/regions/useMapData';
import { readWorld } from '../worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import { linesOf } from '../worldmap/wmLines';
import type { World } from '../worldmap/wmTypes';
import { shortId } from './heightRead';
import { crossOf, crossText, hintNeeds, outerCoversIn, outerNeedsIn, outerNeedsOfDoc } from './outerRefs';
import { COAST_POINTS, HEIGHT_LABEL, RING_POINTS, type HeightMap, type HeightRegion } from './types';

/* -- Umrisse ------------------------------------------------------------------------------------------------------------------- */

/** So viele Punkte höchstens gehen in das Ausdünnen (ein langer Umriss vorher in gleichen Schritten). */
const RING_IN = 480;

/**
 * Ein Ring mit höchstens `max` Punkten: immer der Punkt fort, dessen Dreieck mit seinen Nachbarn am kleinsten ist (Visvalingam) — so
 * bleiben die Buchten und Ecken, die man klein noch sieht. Ganze Zahlen; ein Ring ohne Fläche: leer.
 */
export function thinRing(ring: readonly number[], max: number): number[] {
  const n0 = ring.length / 2;
  const step = Math.max(1, Math.ceil(n0 / RING_IN));
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < n0; i += step) { xs.push(ring[i * 2]!); ys.push(ring[i * 2 + 1]!); }
  const n = xs.length;
  if (n < 3) return [];
  const next = Array.from({ length: n }, (_, i) => (i + 1) % n), prev = Array.from({ length: n }, (_, i) => (i + n - 1) % n);
  const area = (i: number): number => {
    const a = prev[i]!, b = next[i]!;
    return Math.abs((xs[a]! - xs[i]!) * (ys[b]! - ys[i]!) - (xs[b]! - xs[i]!) * (ys[a]! - ys[i]!));
  };
  const size = Array.from({ length: n }, (_, i) => area(i));
  const gone = new Uint8Array(n);
  for (let left = n; left > max; left -= 1) {
    let at = -1;
    for (let i = 0; i < n; i += 1) if (gone[i] === 0 && (at < 0 || size[i]! < size[at]!)) at = i;
    gone[at] = 1;
    const a = prev[at]!, b = next[at]!;
    next[a] = b; prev[b] = a;
    size[a] = area(a); size[b] = area(b);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (gone[i] !== 0) continue;
    const x = Math.round(xs[i]!), y = Math.round(ys[i]!);
    if (out.length >= 2 && out[out.length - 2] === x && out[out.length - 1] === y) continue;
    out.push(x === 0 ? 0 : x, y === 0 ? 0 : y);
  }
  return out.length >= 6 ? out : [];
}

/** Der grösste Ring um diese Felder. */
function outline(island: Island, inSet: (label: number) => boolean, max: number): number[] {
  const { arcs } = island.fields;
  let best: readonly number[] = [], size = 0;
  for (const ring of ringsOf(arcs, arcs.map((_, i) => i), inSet)) { const a = Math.abs(ringArea(ring)); if (a > size) { size = a; best = ring; } }
  return thinRing(best, max);
}

/* -- Bauen --------------------------------------------------------------------------------------------------------------------- */

/** Ein Name auf der Karte: eine Zeile, höchstens HEIGHT_LABEL Zeichen. */
function short(label: string): string {
  const one = label.replace(/\s+/g, ' ').trim();
  const all = [...one];
  return all.length <= HEIGHT_LABEL ? one : `${all.slice(0, HEIGHT_LABEL - 1).join('').trimEnd()}…`;
}

const refOf = (data: Readonly<Record<string, unknown>> | undefined): string => (typeof data?._ref === 'string' ? data._ref.replace(/^@/, '') : '');

/**
 * DIE HÖHENKARTE BAUEN aus dem, was die Weltkarte ohnehin gerechnet hat. `lib`: die einzelne Baza mit geöffneten Quellen, nie eine
 * zusammengelegte Ansicht; `island`: die Insel dieser Welt, wie Lernende sie sehen (`mapDataOf(…, false)`); `stamp`: der Stand der Baza, aus
 * dem `world` gerechnet ist (was seither dazukam, macht die Karte alt).
 */
export function buildHeightMap(lib: CogitaLibrary, world: World, island: Island, stamp = stampOf(lib.store.all())): HeightMap {
  const own = world.order.filter((id) => world.places.has(id) && lib.isOwn(id));
  const at = new Map(own.map((id, i) => [id, i] as const));
  const labelOf = (id: string): string => short(world.entries.get(id)?.label ?? id);

  /* Was eine richtige Antwort anderswo beweist: die eigenen "covers" nach aussen und die der Fragen, die sie hier mit beweist. */
  const outward = new Map<string, readonly string[]>();
  const inward = new Map<string, readonly string[]>();
  const questions: string[] = [];
  const asks = new Set<string>();
  const kinds = new Set(['question', ...lib.refKinds.filter((k) => k.system === 'question').map((k) => k.id)]);
  for (const e of world.entries.values()) {
    if (!e.kinds.some((k) => kinds.has(k))) continue;
    const out = outerCoversIn(e.refs).map(crossText);
    if (out.length > 0) outward.set(e.id, out);
    const inner = e.refs.filter((r) => r.field === 'covers' && r.to !== e.id && crossOf(r.to) === null).map((r) => r.to);
    if (inner.length > 0) inward.set(e.id, inner);
    if (e.use === 'lesson' || !lib.isOwn(e.id)) continue;
    questions.push(e.id);
    if (!at.has(e.id)) for (const r of outerNeedsIn(e.refs)) asks.add(crossText(r));
  }
  const proves: [string, string[], string][] = [];
  for (const q of outward.size === 0 ? [] : questions) {
    const found = new Set<string>(), seen = new Set<string>([q]), stack = [q];
    while (stack.length > 0) {
      const id = stack.pop()!;
      for (const r of outward.get(id) ?? []) found.add(r);
      for (const t of inward.get(id) ?? []) if (!seen.has(t)) { seen.add(t); stack.push(t); }
    }
    if (found.size > 0) proves.push([shortId(q), [...found].sort(), refOf(lib.entry(q)?.data)]);
  }
  proves.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  /* Was Geschichten und Labore anderswo brauchen. */
  const hints = hintNeeds(lib.settingsEntry()?.data.mapHints);
  for (const kind of ['episode', 'worksheet'] as const) {
    for (const d of lib.docs(kind)) {
      if (!lib.isOwn(d.id)) continue;
      const named = kind === 'episode' ? hints.stories : hints.labs;
      const hint = named.get(d.id) ?? named.get(`@${refOf(d.data)}`);
      for (const r of outerNeedsOfDoc(kind, d.data, hint)) asks.add(crossText(r));
    }
  }

  /* Die Gebiete mit eigenen Türmen, die weiten vor den engen; ihr Umriss aus den Feldern (auch den der Labore darin). */
  const nodes = island.map.nodes;
  const leaf = island.fields.leaf;
  const pathMemo = new Map<string, ReadonlySet<string>>();
  const pathOf = (key: string): ReadonlySet<string> => {
    let p = pathMemo.get(key);
    if (p === undefined) { const s = new Set<string>(); for (let k: string | null = key; k !== null && !s.has(k); k = nodes.get(k)?.parent ?? null) s.add(k); p = s; pathMemo.set(key, p); }
    return p;
  };
  /* Wer diese Baza liest, liest vielleicht nicht die, aus der sie Türme nimmt: ein Gebiet heisst hier nur nach etwas Eigenem. */
  const nameOf = (r: { readonly key: string; readonly name: string | null; readonly central: string }, towers: readonly number[]): string => {
    const area = /(?:^|\/)a:([^/]+)(?:\/~)*$/.exec(r.key)?.[1];
    return r.name !== null && (area === undefined || lib.isOwn(area)) ? short(r.name) : labelOf(at.has(r.central) ? r.central : own[towers[0]!]!);
  };
  const regions = [...nodes.values()]
    .map((r) => ({ r, towers: r.towers.map((t) => at.get(t)).filter((i): i is number => i !== undefined).sort((a, b) => a - b) }))
    .filter((x) => x.towers.length > 0)
    .sort((a, b) => a.r.level - b.r.level || a.towers[0]! - b.towers[0]! || (a.r.key < b.r.key ? -1 : 1))
    .map(({ r, towers }): HeightRegion => ({
      name: nameOf(r, towers), level: r.level, towers,
      ring: outline(island, (l) => l >= 0 && leaf[l] !== undefined && pathOf(leaf[l]!).has(r.key), RING_POINTS)
    }));

  return {
    v: 2, at: stamp.at, count: stamp.count,
    ids: own.map(shortId),
    refs: own.map((id) => refOf(lib.entry(id)?.data)),
    labels: own.map(labelOf),
    xy: own.map((id) => { const p = island.pos.get(id) ?? [0, 0]; return [Math.round(p[0]) || 0, Math.round(p[1]) || 0] as const; }),
    h: own.map((id) => world.places.get(id)!.depth),
    needs: own.map((id) => world.places.get(id)!.needs.map((n) => at.get(n)).filter((i): i is number => i !== undefined)),
    outer: own.flatMap((id, i) => (world.places.get(id)!.outer ?? []).map((r) => [i, crossText(r)] as const)),
    proves: proves.map(([q, refs]) => [q, refs] as const), ...(proves.length === 0 ? {} : { provesRefs: proves.map(([, , ref]) => ref) }), asks: [...asks].sort(), regions,
    coast: outline(island, (l) => l !== SEA, COAST_POINTS)
  };
}

export interface BaseWorld { readonly world: World; readonly cards: readonly Card[]; readonly flows: readonly Flow[]; readonly stamp: ReturnType<typeof stampOf> }

/** Die Welt einer Baza, wie ihre Weltkarte sie liest: die Orte nach dem Widok der Weltkarte. */
export async function baseWorldOf(lib: CogitaLibrary): Promise<BaseWorld> {
  const stamp = stampOf(lib.store.all());
  const viewId = baseWorldViewOf(lib);
  const view = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  const { cards } = await lib.cards('learn');
  const input = worldInputOf(lib, cards, { placeKinds: view === undefined ? [] : placeKindsOf(readView(view.data)) });
  return { world: readWorld(input), cards, flows: input.flows, stamp };
}

/** Die Höhenkarte aus der Baza allein — `null`: sie hat keinen eigenen Turm. `had`: ihre Welt, wenn sie schon gerechnet ist. */
export async function heightMapOf(lib: CogitaLibrary, had?: BaseWorld): Promise<HeightMap | null> {
  const { world, cards, flows, stamp } = had ?? await baseWorldOf(lib);
  if (![...world.places.keys()].some((id) => lib.isOwn(id))) return null;
  return buildHeightMap(lib, world, mapDataOf(lib, world, linesOf(world, flows), cards, false).island, stamp);
}
