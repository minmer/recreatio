/**
 * ORBIS IMPORT — FILTERS A LEARNER MADE FOR THEMSELVES, in the same format as the author's (`recreatio/orbis-filter`). They go into the learner's
 * choice (`store/choice.ts`) and never into the world, so nobody needs the right to write here. A name nobody can see here is answered with the
 * same words whether the thing exists somewhere or not; and what is not to be seen any more is left out of the export without a word.
 */

import { Filters } from '../core/filters';
import type { FilterEntry } from '../content/content';
import { wordsOf } from '../ui/wordsOf';
import { OWN_IDS_MAX, OWN_MAX, sizeOf, type OwnFilter } from '../store/choice';
import { filtersOf } from '../world/stack';
import { Apply } from './apply';
import { FilterDocs, filterJson } from './filters';
import { Report, type ImportError, type ImportWarning } from './findings';
import { FILTER_FORMAT, ORBIS_PART, ORBIS_VERSION } from './formats';
import { Names } from './names';
import { Model } from './model';
import { present } from './plan';
import { recogniseAll } from './recognise';
import { readDocument, type Doc } from './shape';
import { Unread, type PlanState } from './state';

export interface OwnRead {
  /** `null`: there are errors, and nothing of it may be taken. */
  readonly filters: readonly OwnFilter[] | null;
  readonly errors: readonly ImportError[];
  readonly warnings: readonly ImportWarning[];
}

/** What both have: a filter of one's own knows no curriculum. */
type Bare = Omit<OwnFilter, 'id' | 'for' | 'curriculum' | 'subject' | 'class'>;
const bare = ({ name, title, regions, towers, groups, questions, except, more, less }: Bare): Bare =>
  ({ name, title, regions, towers, groups, questions, except, ...(more === undefined ? {} : { more }), ...(less === undefined ? {} : { less }) });

/** `had`: one's own filters until now; as everywhere what is not named stays. */
export async function readOwnFilters(documents: readonly unknown[], state: PlanState, had: readonly OwnFilter[]): Promise<OwnRead> {
  const known = documents.flatMap((d) => recogniseAll(d)), report = new Report(known.map((k) => k.value));
  const done = (filters: readonly OwnFilter[] | null): OwnRead => ({ filters: report.errors.length > 0 ? null : filters, errors: report.errors, warnings: report.warnings });
  const docs: { readonly doc: number; readonly d: Doc }[] = [];
  known.forEach((k, doc) => {
    if ('fault' in k) { report.error(doc, '', k.fault.code, k.fault.values); return; }
    if (k.kind !== 'filter') { report.error(doc, '', 'unknownFormat', { format: String(k.value.format), formats: FILTER_FORMAT }); return; }
    if (k.repaired > 0) report.warn(doc, '', 'repaired', { count: k.repaired });
    const d = readDocument('filter', k.value, { error: (path, code, values) => report.error(doc, path, code, values), warn: (path, code, values) => report.warn(doc, path, code, values) });
    if (d.kind !== 'filter') return;
    const { handle } = state.own.world.data;
    if (d.collection !== undefined && d.collection !== '' && d.collection !== handle) report.error(doc, 'collection', 'otherWorld', { said: d.collection, meant: d.collection, open: wordsOf(state.own.world.data.title, '', state.own.world.data.language) || handle, handle });
    const filters = (d.filters ?? []).map((f) => {
      const { curriculum, subject, class: at, since, ...rest } = f;
      if (curriculum != null || subject !== undefined || at !== undefined || since != null) report.warn(doc, f.at, 'ownWithoutClass', { name: f.name });
      return rest;
    });
    docs.push({ doc, d: { ...d, filters } });
  });
  if (docs.length === 0) return done(null);
  try {
    const a = new Apply(state, [], report, null);
    const own = new FilterDocs(a, new Map(had.map((f): [string, { data: FilterEntry }] => [f.id, { data: { v: 1, ...bare(f), for: f.for ?? '' } }])));
    await own.run(docs);
    if (own.now.size > OWN_MAX || [...own.now.values()].reduce((n, f) => n + sizeOf(f), 0) > OWN_IDS_MAX) report.error(0, '', 'ownTooMany', { filters: OWN_MAX, things: OWN_IDS_MAX });
    if (report.errors.length > 0) return done(null);
    const { open } = present(state);
    await own.derive(state.world, open, new Set(), false);
    for (const l of new Filters(state.world, filtersOf({ id: state.world.id, filters: own.entries })).each()) {
      const said = own.said.get(l.filter.id);
      if (said !== undefined && l.towers().length === 0) report.error(said.doc, said.d.at, 'filterNothing', { name: said.d.name });
    }
    return done(own.entries.map(({ id, entry }) => ({ id, ...bare(entry), for: entry.for })));
  } catch (e) {
    if (!(e instanceof Unread)) throw e;
    report.error(0, '', 'notReadable', { detail: e.message });
    return done(null);
  }
}

export async function exportOwnFilters(state: PlanState, own: readonly OwnFilter[]): Promise<Readonly<Record<string, unknown>>> {
  const names = new Names(new Model(state)), filters: Record<string, unknown>[] = [];
  for (const f of own) filters.push(await filterJson(names, { ...bare(f), ...(f.for === undefined ? {} : { for: f.for }) }, true));
  return { format: FILTER_FORMAT, version: ORBIS_VERSION, part: ORBIS_PART, collection: state.own.world.data.handle, filters };
}
