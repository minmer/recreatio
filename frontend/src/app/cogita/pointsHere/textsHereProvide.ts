/**
 * 2026-12-25 — imported for its effect by the screens that show „Where I spoke about this" (`CogitaHome.tsx`, `WorldScreen.tsx`,
 * `EntityEditor.tsx`): the list's loader, a dynamic import, so the Library's part comes as a chunk of its own when the list is first
 * asked for (`textsHereSource.ts` says why it is not imported by the list itself).
 */

import { provideTextsHere } from './textsHereSource';

provideTextsHere(() => import('./textsHereLoad'));
