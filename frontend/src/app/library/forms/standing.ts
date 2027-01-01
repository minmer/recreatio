/** FORMS — in which arrangements and songbooks a text stands. Computed from what is open here (`pointsAt`), kept nowhere. */
import { isSongbook } from '../../scriptorium/songbook/kind';
import { viewPath } from '../../routes';
import { ids, str } from '../libraryKinds';
import type { Entry } from '../libraryStore';
import { pointsAt } from '../pointsAt';
import type { Ground } from '../versions/load';
import type { Version } from '../versions/version';
import { overlapping, readFrom } from './arrangement';
import { formPath, isForm, PLACE } from './kind';

export interface Standing { readonly project: Entry; readonly place: Entry; readonly title: string; readonly number: string; readonly version: Version; readonly href: string }
/** Is it a place of an arrangement (or of a songbook)? Then its project. */
export function projectOfPlace(e: Entry, ground: Ground): Entry | undefined {
  const project = e.kind === 'node' ? ground.get(ids(e.data, 'project')[0] ?? '') : undefined;
  return project !== undefined && (isForm(project) || isSongbook(project)) ? project as Entry : undefined;
}
export function standings(versions: readonly Version[], ground: Ground): Standing[] {
  const out = new Map<string, Standing>();
  for (const version of versions) {
    const c = version.carrier, target = version.entry?.id ?? (c === null ? '' : c.in === 'source' ? c.work : c.entry);
    if (target === '') continue;
    for (const { thing } of pointsAt([target], ['writing']).hits) {
      const project = projectOfPlace(thing, ground), from = readFrom(thing.data.from)?.from;
      if (project === undefined || out.has(thing.id)) continue;
      /* some words of a thing: only the places that mean some of the same words */
      if (version.entry === undefined && (c === null || from === undefined || !overlapping(c, from))) continue;
      out.set(thing.id, {
        project, place: thing, title: str(project.data, 'title').trim(), number: str(thing.data, 'number').trim(), version,
        href: isForm(project) ? formPath(project.libraryId, project.id, PLACE, thing.id) : viewPath('scriptorium', project.libraryId, project.id, 'piesn', thing.id)
      });
    }
  }
  return [...out.values()].sort((a, b) => a.title.localeCompare(b.title) || a.number.localeCompare(b.number, undefined, { numeric: true }));
}
