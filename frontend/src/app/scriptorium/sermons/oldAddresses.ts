/**
 * OLD ADDRESSES OF THE SERMON HOME (2026-12-25, package 6) — its entrances moved to the Library's shelf; an address someone kept
 * opens the nearest entrance there. A page of its own (a topic, a series, a block, a sermon, a strand), the review queue, the five
 * ways of working and the lists behind the counts stay where they are. Since package 7 the bare `kazania` leads to the shelf too
 * (the workshop is where a Scriptorium opens).
 *
 * <code>
 *   kazania, kazania/droga       → polka/droga
 *   kazania/kalendarz/…          → polka/dzien/kalendarz
 *   kazania/cykle                → polka/droga/series
 *   kazania/tematy, kazania/bloki → polka/temat
 *   kazania/szukaj/&lt;words&gt;       → polka/szukaj/&lt;words&gt;   (with a list of a count: stays)
 * </code>
 */

import { viewPath } from '../../routes';

const shelf = (...trail: readonly string[]): string => viewPath('library', 'polka', ...trail);

/** The shelf address for the trail after `kazania`, or `null` when it stays where it is. */
export function shelfAddress(trail: readonly string[]): string | null {
  const [entry, arg, more] = trail;
  const bare = arg === undefined || arg === '';
  switch (entry) {
    case undefined:
    case '':
    case 'droga': return shelf('droga');
    case 'kalendarz': return shelf('dzien', 'kalendarz');
    case 'cykle': return bare ? shelf('droga', 'series') : null;
    case 'tematy':
    case 'bloki': return bare ? shelf('temat') : null;
    case 'szukaj': return more !== undefined && more !== '' ? null : bare || arg === '-' ? shelf('szukaj') : shelf('szukaj', arg);
    default: return null;
  }
}
