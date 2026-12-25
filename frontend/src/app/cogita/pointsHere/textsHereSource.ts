/**
 * 2026-12-25 — WHO READS „WHERE I SPOKE ABOUT THIS" (Cogita package 2). `TextsHere` stands in the world map, and the world map is
 * reached by the import check of the service (`scripts/import-check-bundle.mjs`), which must not carry more of the Library's
 * browser-only part (`library/pointsAt.ts`) — not even behind a dynamic import, which a bundle without chunks inlines. So the
 * screens of the app hand the loader in (`textsHereProvide.ts`, imported by `CogitaHome.tsx`, `WorldScreen.tsx` and
 * `EntityEditor.tsx`); without it the list says nothing.
 */

import type * as Load from './textsHereLoad';

export type TextsHereLoader = () => Promise<typeof Load>;

let source: TextsHereLoader | null = null;

/** The app's screens: how the list loads what it reads (the first one given stays). */
export function provideTextsHere(load: TextsHereLoader): void {
  if (source === null) source = load;
}

/** The loader, or `null` where no screen gave one (a check, the service). */
export const textsHereSource = (): TextsHereLoader | null => source;
