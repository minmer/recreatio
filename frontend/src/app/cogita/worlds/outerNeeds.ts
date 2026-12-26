/**
 * 2026-12-26 — WAS EIN TURM, EINE GESCHICHTE ODER EIN LABOR IN EINER ANDEREN WELT BRAUCHT, so wie es der Lernende sieht
 * (documentation/COGITA-WORLDS.md, 4c). Entschieden wird hier NICHTS: ob er es dort hat, sagt eine Stelle (`beside.ts` `outer`), und ob
 * es ihn hier aufhält, eine zweite (`worldmap/model/world.ts` hasTower / needsWith / needsMet: nur 'lacks' hält auf).
 *
 * <code>
 *   outerStateIn   der Zustand eines Verweises, wie ihn das Modell kennt (`state.options.outer`) — ohne Nachbarn: 'away'
 *   neededIn       die Voraussetzungen, die gezählt werden dürfen (die Leiste „3/5"): die inneren und von aussen nur, was sicher ist
 *   countsOf       wie viele davon da sind und wie viele fehlen (das noch nicht Nachgesehene in keiner der beiden Zahlen)
 *   outerSeen      je Welt: ihr Name, „du hast 25 von 100 Türmen dort", und jedes Ding mit Zustand, Name und dem Weg dorthin (und zurück)
 * </code>
 * 'away' (nicht lesbar für ihn, oder ein Kreis zwischen den Welten) erscheint in keiner dieser Antworten: keine Lücke, keine Zahl, die nicht
 * passt — die Seite sieht aus wie die einer Welt, die nichts ausserhalb braucht. Rein; geprüft in `scripts/app-worlds-see-check.mjs`.
 */

import { withBack, worldTrail } from '../../ui/stage/stageModel';
import { cogitaPath } from '../parts';
import { hasTower, needsWith, type ModelState, type ModelWorld } from '../worldmap/model';
import type { BesideNow } from './beside';
import { longId, towerIn } from './heightRead';
import { isCross } from './outerRefs';
import type { HeightMap, OuterState, TowerPicture } from './types';

type StateLike = Pick<ModelState, 'towers' | 'options' | 'now'>;

/** Der Zustand eines Verweises („@@mathe:@fractions") für diesen Lernenden; `by`: der Turm hier, der es braucht (sonst ist ein Kreis nicht zu erkennen). */
export const outerStateIn = (state: Pick<ModelState, 'options' | 'now'> | null | undefined, ref: string, by?: string): OuterState =>
  state?.options.outer?.(ref, state.now, by) ?? 'away';

/** Was gezählt werden darf: die inneren Voraussetzungen und von den äusseren, was sicher da ist oder sicher fehlt. */
export const neededIn = (world: ModelWorld, state: StateLike, id: string): readonly string[] =>
  needsWith(world, id).filter((n) => { if (!isCross(n)) return true; const s = outerStateIn(state, n, id); return s === 'has' || s === 'lacks'; });
/** … und ob eine davon da ist (`rgEffort.ts` prereqOf). */
export const hasNeeded = (state: StateLike, id: string) => (need: string): boolean => hasTower(state, need, id);

/** Ein Verweis mit seinem Zustand, wie ihn die Karte an Geschichten und Laboren führt (`rgLayers.ts`); 'away' steht nie darin. */
export interface OuterNeed { readonly ref: string; readonly state: Exclude<OuterState, 'away'> }
export const countsOf = (needs: readonly OuterNeed[] | undefined): { readonly has: number; readonly lacks: number } =>
  ({ has: (needs ?? []).filter((n) => n.state === 'has').length, lacks: (needs ?? []).filter((n) => n.state === 'lacks').length });

/* -- Was man sieht -------------------------------------------------------------------------------------------------------------- */

export interface OuterThing extends OuterNeed {
  /** Wie es dort heisst — `null`: kein Turm, oder diese Karte kennt den Namen (noch) nicht; dann steht ein allgemeines Wort, nie ein roher Name. */
  readonly name: string | null;
  /** Der Weg dorthin: zum Turm, sonst in die Welt. */
  readonly href: string;
}
export interface OuterWorldSeen {
  readonly libraryId: string;
  readonly name: string;
  /** Wie viele Türme er dort hat — `null`: noch nicht bekannt, dann steht keine Zahl. */
  readonly count: { readonly have: number; readonly of: number } | null;
  readonly things: readonly OuterThing[];
}

export interface OuterLookup {
  readonly beside: Pick<BesideNow, 'outer' | 'thereOf'> | null;
  /** Das Bild dieses Lernenden in einer anderen Welt, so weit es im Tab liegt (`beside.ts` pictureNow). */
  readonly pictureOf: (libraryId: string) => TowerPicture | null | undefined;
  readonly now: number;
  /** Der Turm hier, der es braucht. */
  readonly by?: string;
  /** Die bleibende Adresse des Dings hier: dorthin führt ‹ aus der anderen Welt. */
  readonly back: string;
}

/** Wie viele Türme einer Welt er jetzt hat; was in seinem Bild steht und nicht (mehr) auf ihrer Karte, zählt nicht. */
export function haveOf(map: HeightMap | null, picture: TowerPicture | null | undefined, now: number): { readonly have: number; readonly of: number } | null {
  if (map === null || picture === null || picture === undefined || map.ids.length === 0) return null;
  const there = new Set(map.ids);
  return { have: picture.has.filter(([id, falls]) => there.has(id) && (falls === 0 || falls * 1000 > now)).length, of: map.ids.length };
}

/** WAS DORT GEBRAUCHT WIRD, je Welt, in der Reihenfolge der Verweise. Leer: nichts zu zeigen. */
export function outerSeen(refs: readonly string[], o: OuterLookup): readonly OuterWorldSeen[] {
  if (o.beside === null) return [];
  const worlds = new Map<string, { readonly name: string; readonly count: OuterWorldSeen['count']; readonly things: Map<string, OuterThing> }>();
  for (const ref of refs) {
    const state = o.beside.outer(ref, o.now, o.by);
    const there = state === 'away' ? null : o.beside.thereOf(ref);
    if (state === 'away' || there === null) continue;
    const { near } = there;
    const at = near.map === null ? -1 : towerIn(near.map, there.ref);
    const label = at < 0 ? '' : near.map!.labels[at]!.trim();
    const id = at < 0 ? null : longId(near.map!.ids[at]!);
    let w = worlds.get(near.libraryId);
    if (w === undefined) { w = { name: near.name, count: haveOf(near.map, o.pictureOf(near.libraryId), o.now), things: new Map() }; worlds.set(near.libraryId, w); }
    /* Zwei Schreibweisen desselben Turms sind ein Ding. */
    const key = id ?? ref;
    if (!w.things.has(key)) {
      w.things.set(key, { ref, state, name: label === '' ? null : label, href: withBack(cogitaPath(near.libraryId, 'swiat', ...worldTrail(null, id === null ? null : { kind: 'tower', id })), o.back) });
    }
  }
  return [...worlds].map(([libraryId, w]) => ({ libraryId, name: w.name, count: w.count, things: [...w.things.values()] }));
}
