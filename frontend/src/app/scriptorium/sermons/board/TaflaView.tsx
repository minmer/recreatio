/**
 * TAFLA — THE BOARD OF ONE SERMON (2026-12-23): the scene generated from the plan (`boardScene.ts`, kit `sermon`) drawn by the
 * scene module; ways (plan, each delivery, the article, own ways), compare, play, following the player, the layer „Do poprawki",
 * the side panel of a point. Used by the workspace sermon page and (without the author's layers) by the Lektorium. Stub until built.
 */

import type { MediaRef } from '../../../cogita/schema';
import type { LibEntry } from '../../../library/libraryKinds';
import type { SaveInput } from '../../../library/libraryStore';
import type { SermonLook } from '../sermonModel';

export interface TaflaProps {
  readonly text: LibEntry;
  readonly look: SermonLook;
  /** Its deliveries, newest first. */
  readonly deliveries: readonly LibEntry[];
  /** The chosen point (`z5/t3`) — kept across the four views. */
  readonly point: string | null;
  readonly onPoint: (id: string | null) => void;
  /** The author's layers and editing (pins, links, groups, notes); `false` for readers. */
  readonly author: boolean;
  readonly save?: (inputs: readonly SaveInput[]) => Promise<boolean>;
  readonly openFile?: (ref: MediaRef) => Promise<string | null>;
  /** Where a point's other places lead (Cogita entry, block, chapter …): an address, or null. */
  readonly hrefOf?: (what: { readonly kind: 'text' | 'block' | 'entry'; readonly id: string; readonly point?: string }) => string | null;
}

export function TaflaView(_props: TaflaProps) {
  return null;
}
