/** PROPOSALS — WHAT STAYS EXACTLY AS IT IS. Said aloud, with how many there are, so that nobody has to ask. */
import { str } from '../libraryKinds';
import { proposal } from './make';
import type { Kind, Proposal, Shelf, Thing } from './model';

/** Hymns are the songs; everything else of Liturgia belongs to the hours and the Mass. */
const isSong = (e: Thing): boolean => e.kind === 'lit_text' && str(e.data, 'resource_type') === 'hymn';
const WHAT: readonly (readonly [Kind, (e: Thing) => boolean])[] = [
  ['songs', isSong], ['songbooks', (e) => e.kind === 'project' && str(e.data, 'projectType') === 'songbook'], ['sermonDays', (e) => e.kind === 'delivery'],
  ['breviary', (e) => e.kind === 'lit_text' && !isSong(e)], ['ids', () => true]
];
export function whatStays(shelf: Shelf): Proposal[] {
  return [
    ...WHAT.map(([kind, is]) => proposal('stays', kind, '', [], { sure: true, count: shelf.things.filter(is).length, ways: [], wide: true })),
    proposal('stays', 'answers', '', [], { sure: true, count: 0, ways: [], wide: true })
  ];
}
