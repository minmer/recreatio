/**
 * 2026-12-22 — THE CONTRACT OF THE ONE STAGE AND ITS PLACES (documentation/cogita-workspaces/WORKBENCH-ORDER.md part C.3–C.5).
 * Types only. There is ONE stage (one full screen, one header, one Back); in it are PLACES, and every place lies in another place:
 * map → region → tower / path / story / lesson / laboratory / review; contest and class on the same stage. A place is one component
 * with one contract, whoever shows it: the world, its own address (full screen at once), or a page module (live when it has room,
 * else a calm picture of its real state with one action, Enter). A place asks for the size of its CONTAINER, never for `window`.
 */

import type { ReactNode } from 'react';

/** 2026-12-22 (STAGE) — `part`: a part of a page shown whole (`Fullscreen`, a slide's full picture): it lies nowhere in the world. */
export type PlaceKind = 'map' | 'tower' | 'path' | 'story' | 'lesson' | 'lab' | 'question' | 'review' | 'contest' | 'class' | 'worksheet' | 'part';

/** A point of the world the stage grows a place out of (the touched tower, building, person), in viewport px. */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** What a place hands back when it is left: the surrounding place shows what changed (the playback that exists). */
export interface PlaceResult {
  /** Something changed that the surrounding place should play back (answers given, stages built, a story moved on). */
  readonly changed: boolean;
  /** Towers whose state may have changed (for the playback and the camera). */
  readonly towers?: readonly string[];
  /** A laboratory: the stage of its building before and after (0–10). */
  readonly built?: { readonly lab: string; readonly from: number; readonly to: number };
  /** What the place offers next, said by the thing itself (the person waves, the next stones lie ready). */
  readonly next?: string;
}

export interface PlaceHost {
  /** Of the container, never of the window. */
  readonly size: { readonly width: number; readonly height: number };
  /** Go in, from the thing that was touched (it grows into the place). */
  enter(address: string, from?: Element | WorldPoint): void;
  /** Go out; the surrounding place shows what changed. */
  leave(result?: PlaceResult): void;
  /** Go somewhere and come back exactly here (the bench as it was, the tool still in the hand). */
  detour(address: string): void;
  /** Where this place lies, for the header: "Laboratory · Current and voltage". */
  readonly trail: readonly { readonly kind: PlaceKind; readonly name: string; readonly address: string }[];
  /** How the place is shown now. */
  readonly mode: 'stage' | 'module';
  /** The motion setting (`useMotion`): full, reduced (soft change), off (none). */
  readonly motion: 'full' | 'reduced' | 'off';
}

export interface WorldPlace {
  readonly kind: PlaceKind;
  /** Lasting, can be shared: the place's own address (opens it full screen at once). */
  readonly address: string;
  readonly name: string;
  /** The place it lies in (its address); null: the world itself. */
  readonly inside: string | null;
  /** Fills its container, whatever its size. */
  render(host: PlaceHost): ReactNode;
  /** For a page module without room: a calm picture of its real state (else the stage draws the name and Enter). */
  still?(host: Pick<PlaceHost, 'size'>): ReactNode;
  /** Something this place keeps across a detour (the bench state, the hand), handed back when it is entered again. */
  keep?(): unknown;
  restore?(kept: unknown): void;
}

/** What the stage offers to everything inside it (`useStage()`). */
export interface StageApi {
  /** Is there a stage (full screen) now? There is never more than one. */
  readonly open: boolean;
  /** The places from the outermost to the one shown. */
  readonly trail: readonly { readonly kind: PlaceKind; readonly name: string; readonly address: string }[];
  enter(place: WorldPlace, from?: Element | WorldPoint): void;
  leave(result?: PlaceResult): void;
  detour(place: WorldPlace): void;
  /** One step outwards in the world: panel → place → the place around it → map; only from the map out of the world. */
  back(): void;
  /** Register a panel of the current place that Back closes first. */
  holdPanel(close: () => void): () => void;
  /** The header's own slot for the current place (the bench puts its object header there on a phone). */
  readonly headerSlot: HTMLElement | null;
}
