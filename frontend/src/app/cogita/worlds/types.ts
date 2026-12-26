/**
 * 2026-12-26 — MEHRERE WELTEN NEBENEINANDER: DER VERTRAG (documentation/COGITA-WORLDS.md, „Contract").
 *
 * Nur Formen und Zahlen, kein Code: worauf sich alle Teile verlassen (Bezüge, Höhenkarte, Bild der Türme, Nachbarn, Gruppen).
 * Wer hier etwas ändert, ändert es für alle — zuerst den Entwurf, dann diese Datei.
 *
 *   OuterRef       ein bindender Bezug in eine andere Welt, wie er geschrieben steht
 *   HeightMap      die Höhenkarte einer Welt: Türme, Voraussetzungen, Höhen, Orte, Umrisse — für alle dasselbe
 *   TowerPicture   das Bild der Türme EINES Lernenden: welche er hat, und bis wann — nur er kann es öffnen
 */

/** A binding reference into another world, as written: "@@mathe:@fractions". */
export interface OuterRef { readonly handle: string; readonly ref: string }

/** The kind of the height map's document (it exists since the first map; format 1 is ignored and stays where it is). */
export const HEIGHT_KIND = 'worldmap';
/** A name on the height map holds at most this many characters. */
export const HEIGHT_LABEL = 80;
/** The coast of a world holds at most this many points. */
export const COAST_POINTS = 64;
/** The outline of a region holds at most this many points. */
export const RING_POINTS = 24;

/** A region on the height map: its name, how deep it is nested (0 = a land of its own), its towers and its outline. */
export interface HeightRegion {
  readonly name: string;
  readonly level: number;
  readonly towers: readonly number[];                      // indexes into ids
  readonly ring: readonly number[];                        // [x, y, …], at most RING_POINTS points
}

/** Kind `worldmap`, format 2. The base's OWN towers, read with the base's own `sources` open (kinds and templates may lie there);
 *  never anything of an addition. `worldindex` and `worldmap` count in neither `at` nor `count`. */
export interface HeightMap {
  readonly v: 2;
  readonly at: string;                                     // newest updatedAt it was built from (the service's text, like WorldIndex)
  readonly count: number;                                  // number of entries it was built from
  readonly ids: readonly string[];                         // towers, short uuid (worldIndex.shortUuid), foundation first
  readonly refs: readonly string[];                        // lasting names without "@", '' = none
  readonly labels: readonly string[];                      // at most HEIGHT_LABEL characters
  readonly xy: readonly (readonly [number, number])[];     // whole numbers, Island.pos
  readonly h: readonly number[];                           // depth
  readonly needs: readonly (readonly number[])[];          // indexes into ids
  readonly outer: readonly (readonly [number, string])[];  // [tower, "@@mathe:@fractions"]
  readonly proves: readonly (readonly [string, readonly string[]])[]; // [question short id, refs "@@…"], inner covers followed; never a question with use "lesson"
  readonly provesRefs?: readonly string[];                 // beside `proves`: the lasting name of each of these questions, without "@", '' = none (whoever covers one of them in turn names it so)
  readonly asks: readonly string[];                        // "@@…" refs that are not towers (needs of stories, laboratories)
  readonly regions: readonly HeightRegion[];
  readonly coast: readonly number[];                       // [x, y, …], at most COAST_POINTS points
}

/** Inside FlowPosition of flow PICTURE_FLOW (`step: ''`, `visited: []`), field `picture`: sealed for the holder only.
 *  Complete by itself: with `from` it says how far each other world was read, so it can be written as soon as it is worked out. */
export interface TowerPicture {
  readonly v: 1;
  readonly at: number;                                     // when it was worked out (ms)
  readonly map: readonly [string, number];                 // [HeightMap.at, .count] it was worked out with
  readonly seen: string;                                   // learner's `since` of this base: nothing newer was read
  readonly has: readonly (readonly [string, number])[];    // [tower short id, falls at (s), 0 = cannot fall]
  readonly asked: readonly (readonly [string, number])[];  // [question as `nameKey` (heightRead.ts), known until (s)], only what others ask for
  readonly from: readonly (readonly [string, string, string])[]; // other worlds: [library short id, its learner's `since`, sign of what its `proves` names here]
  readonly in: readonly (readonly [string, number, number])[]; // [question as `nameKey`: the other world knows its name, rarely its id; answered at (s); index into `from`]
}

/** The place in a world that carries the picture (`FlowPosition.flow`). */
export const PICTURE_FLOW = '~picture';
/** The sealed text of a picture is at most this long. */
export const PICTURE_MAX = 120_000;
/** Proofs from other worlds kept in a picture: the youngest … */
export const IN_MAX = 1500;
/** … and at most this many per question and source. */
export const IN_PER_QUESTION = 5;

/**
 * What this learner's state is towards a tower (or question) of another world. Only `lacks` holds anybody up.
 *   has       the tower is in the picture and has not fallen
 *   lacks     height map and picture are there, the tower is not had
 *   unknown   readable, but not looked at yet — or the name is not (yet) in the map
 *   away      not readable by this holder, or part of a loop between worlds: NOTHING is shown
 */
export type OuterState = 'has' | 'lacks' | 'unknown' | 'away';

/** A group of worlds, as each of its worlds states it (`settings.groups`): "I belong to …". The newest `at` names the group. */
export interface WorldGroup { readonly id: string; readonly name: string; readonly at: string }
/** A world belongs to at most this many groups. */
export const GROUPS_MAX = 8;
