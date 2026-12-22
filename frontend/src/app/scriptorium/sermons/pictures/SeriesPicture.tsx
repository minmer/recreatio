/**
 * THE PICTURE OF A SERIES, DRAWN (2026-12-23): header (wide on desktop, narrow on a phone, cut around the focal point), card,
 * thumb or faded background; the author sets the focal point with one click and drops a new picture on it. `AccentScope` gives
 * everything inside the series' accent colour for light and dark mode. Stub until built.
 */

import type { ReactNode } from 'react';

import type { MediaRef } from '../../../cogita/schema';
import type { PictureAt } from '../picture';

export interface SeriesPictureProps {
  readonly at: PictureAt | null;
  readonly size: 'header' | 'card' | 'thumb' | 'background';
  readonly openFile: (ref: MediaRef) => Promise<string | null>;
  /** The author may set the focal point, drop another picture, or remove it: the new value of the `picture` field of `at.owner`. */
  readonly onSet?: (owner: string, picture: Record<string, unknown> | null) => void;
  readonly title?: string;
}

export function SeriesPicture(_props: SeriesPictureProps) {
  return null;
}

export function AccentScope({ children }: { at: PictureAt | null; children: ReactNode; className?: string }) {
  return <>{children}</>;
}
