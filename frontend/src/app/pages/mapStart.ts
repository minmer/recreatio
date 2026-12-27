/**
 * 2026-12-25 (owner: "If there is a map as a part of a module, as a part of the page, there should be start the map. It shouldn't be
 * automatically opening. The only situation where it's automatically opening is in the one module part. But this is for every module
 * in this one module page.") — HOW A WORLD MAP IN A PAGE MODULE STARTS. One rule for every kind of module, set where every module of a
 * page is drawn (`definePart`, `part.ts`) and decided from `ctx.fill` alone:
 *
 * <code>
 *   'ask'   a module of a page — the grid, slides, a presentation, a widget, the module's own whole window: a calm start card with
 *           ONE button; only that tap starts the map, as the game on the whole page; leaving it (×, Esc, Back) shows the card again
 *   'open'  the page "one module, the whole page" (`PageWhole.tsx`, `ctx.fill`): the map opens at once as the game on the whole page
 *   null    not a page module (the world screen, a class page in the Nauka, the follow screen): the map stands where it is placed,
 *           or opens at once under `MapStartsFull` (`cogita/worldmap/mapCore.ts`)
 * </code>
 *
 * Read by the one place that shows the world map of a view (`cogita/worldmap/WorldStart.tsx`, from `LandscapeView`). A module that
 * opens a map after its own choice (Wybór nauki) says 'open' around it. No dependencies: `part.ts` stays light.
 */

import { createContext } from 'react';

export type MapStartRule = 'ask' | 'open' | null;

export const MapStart = createContext<MapStartRule>(null);

/**
 * 2026-12-27 (owner: "if there is a page with only one module … this button isn't available") — the module IS the page and shows nothing but
 * its map: there is no page to go back to, so the map has no way out of its own (`WorldStart.tsx`). Said by `PageWhole.tsx`; a module with
 * more than its map under it takes it back (the class page).
 */
export const MapIsPage = createContext(false);

/** The rule of a page module: the whole page (`fill`) opens its map at once, every other module asks first. */
export const mapStartOf = (ctx: { readonly fill?: boolean }): Exclude<MapStartRule, null> => (ctx.fill === true ? 'open' : 'ask');
