/**
 * 2026-12-22 — IS THERE ALREADY A WHOLE SCREEN AROUND? (was `InFullFrame` in `FullFrame.tsx`, re-exported there): inside a place of the
 * one stage, a session's canvas, or a page module's own stage, a player or a worksheet draws only its content — no second full screen.
 */

import { createContext } from 'react';

export const InFullFrame = createContext(false);

/** 2026-12-26 — inside what a class is shown over every page (`cogita/classes/stage.ts` useOverPage): a place opened here lies over it, not under it. */
export const InClassOver = createContext(false);
