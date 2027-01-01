/**
 * ORBIS STORE — WHAT A LEARNER HAS SWITCHED ON (`core/filters.ts`), as it is stored: read tolerantly, cut to size. It is as personal as the goals
 * and lies where they do, sealed for the learner alone, and in TWO places:
 *
 *   the learner's document   (`learnerDoc.ts`) small, read first when a world opens
 *   the learner's batches    (`learner.ts`, list `scope`) beside answers and wins, where nothing is ever replaced. Of the document the service keeps
 *                            only the newest, and a program from before the filters writes it without the choice; from here the next one that
 *                            knows them puts it back, on whatever device
 *
 * Everywhere the newest one counts. Beside the choices the same list holds the wins over a part of a tower (`Win.of`): programs that do not know
 * the list pass it over, so none can take such a win for one over the whole tower.
 */

import { isObject } from '../../core/jsonKit';
import type { Words } from '../content/content';
import { CLASS_MAX, NO_CHOICE, NO_THINGS, type Choice, type Filter, type Stand, type Things } from '../core/filters';
import { readInnerId, readTowerId, towerOf } from '../core/ids';
import type { Win } from '../core/types';
import { finite, strings, text, words } from './read';

/** A filter a learner made for themselves. */
export interface OwnFilter extends Filter { readonly name: string; readonly title: Words; readonly for?: Words }
export interface DocChoice extends Choice { readonly at: number; readonly own: readonly OwnFilter[] }

/** So many of each; and all lists of one's own filters together hold so many ids, so that a choice always fits a batch. */
export const OWN_MAX = 50;
export const OWN_IDS_MAX = 3000;
const TRACKS_MAX = 100, EXTRAS_MAX = 300, SINGLE_MAX = 500;

const unique = (list: readonly string[]): string[] => [...new Set(list)];
export function readThings(raw: unknown): Things {
  if (!isObject(raw)) return NO_THINGS;
  return {
    regions: unique(strings(raw.regions)).filter((id) => readTowerId(id) !== null), towers: unique(strings(raw.towers)).filter((id) => readTowerId(id) !== null),
    groups: unique(strings(raw.groups)).filter((id) => readInnerId(id)?.kind === 'group'), questions: unique(strings(raw.questions)).filter((id) => readInnerId(id)?.kind === 'question')
  };
}
export const sizeOf = (f: Things & { readonly except: Things }): number => [f, f.except].reduce((n, x) => n + x.regions.length + x.towers.length + x.groups.length + x.questions.length, 0);

function readOwn(raw: unknown): OwnFilter | null {
  if (!isObject(raw) || text(raw.id) === '' || text(raw.name) === '') return null;
  const more = readThings({ groups: raw.more }).groups, less = readThings({ groups: raw.less }).groups;
  return {
    id: text(raw.id), name: text(raw.name), title: words(raw.title), ...(raw.for === undefined ? {} : { for: words(raw.for) }), ...readThings(raw), except: readThings(raw.except),
    ...(more.length === 0 ? {} : { more }), ...(less.length === 0 ? {} : { less })
  };
}
export const classOf = (v: unknown): number | null => (finite(v) && Number.isInteger(v) && v >= 0 && v <= CLASS_MAX ? v : null);

/** Cut to what may be kept: nothing of it can make a batch too large. */
export function choiceOf(at: number, c: Omit<DocChoice, 'at'>): DocChoice {
  const tracks = new Map<string, Stand>();
  for (const { curriculum, subject, class: k } of c.tracks) tracks.set(JSON.stringify([curriculum, subject]), { curriculum, subject, class: k });
  const own: OwnFilter[] = [];
  let ids = 0;
  for (const f of c.own.slice(0, OWN_MAX)) { ids += sizeOf(f); if (ids <= OWN_IDS_MAX) own.push(f); }
  return { at, tracks: [...tracks.values()].slice(0, TRACKS_MAX), extras: unique(c.extras).slice(0, EXTRAS_MAX), single: unique(c.single).slice(-SINGLE_MAX), own };
}

/** `null`: none was ever made. An empty one is one: somebody chose the whole world. */
export function readChoice(raw: unknown): DocChoice | null {
  if (!isObject(raw) || !finite(raw.at)) return null;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return choiceOf(raw.at, {
    tracks: list(raw.tracks).flatMap((t): Stand[] => { const k = isObject(t) ? classOf(t.class) : null; return !isObject(t) || k === null || text(t.curriculum) === '' || text(t.subject) === '' ? [] : [{ curriculum: text(t.curriculum), subject: text(t.subject), class: k }]; }),
    extras: strings(raw.extras), single: strings(raw.single).filter((id) => readTowerId(id) !== null), own: list(raw.own).flatMap((f) => readOwn(f) ?? [])
  });
}
/** The newest; of two made at the same moment always the same one. */
export function laterChoice(a: DocChoice | null, b: DocChoice | null): DocChoice | null {
  if (a === null || b === null) return a ?? b;
  return a.at > b.at || (a.at === b.at && JSON.stringify(a) >= JSON.stringify(b)) ? a : b;
}
export const nothingOn = (c: Choice | null): boolean => c === null || c.tracks.length + c.extras.length + c.single.length === 0;
/** What is on, in one word: the same for the same choice, whenever and in whatever order it was made. '': nothing. */
export function signOfChoice(c: Choice | null): string {
  if (c === null || nothingOn(c)) return '';
  const { tracks, extras, single, own } = { ...NO_CHOICE, ...c };
  return JSON.stringify([
    tracks.map((t) => [t.curriculum, t.subject, t.class]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)), [...extras].sort(), [...single].sort(),
    own.filter((f) => extras.includes(f.id)).sort((a, b) => (a.id < b.id ? -1 : 1)).map((f) => [f.id, f.regions, f.towers, f.groups, f.questions, f.except, f.more ?? [], f.less ?? []])
  ]);
}

/* -- The list `scope` of a batch ------------------------------------------------------------------------------------- */

/** One of the two. */
export interface StoredScope { readonly id: string; readonly win?: Win & { readonly of: readonly string[] }; readonly choice?: DocChoice }

/** More groups than any tower has. */
const OF_MAX = 1000;
export function readScope(raw: unknown): StoredScope | null {
  if (!isObject(raw) || text(raw.id) === '') return null;
  const id = text(raw.id);
  if (isObject(raw.win)) {
    const w = raw.win, tower = text(w.tower);
    if (readTowerId(tower) === null || !finite(w.at) || !finite(w.holds) || (w.level !== 1 && w.level !== 2 && w.level !== 3) || (w.by !== 'arena' && w.by !== 'moment')) return null;
    const of = unique(strings(w.of)).filter((g) => readInnerId(g)?.kind === 'group' && towerOf(g) === tower).slice(0, OF_MAX);
    return of.length === 0 ? null : { id, win: { tower, at: w.at, level: w.level, by: w.by, holds: w.holds, ...(w.carried === true ? { carried: true } : {}), of } };
  }
  const choice = readChoice(raw.choice);
  return choice === null ? null : { id, choice };
}
