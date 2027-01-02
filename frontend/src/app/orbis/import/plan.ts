/**
 * ORBIS IMPORT — THE PLAN (order section 7): one or several documents and the opened world → what changes in plain words, everything that is wrong
 * at once, and, if nothing is wrong, the finished `Change` for `store/save.ts`. Nothing is written here.
 */

import { t } from '../../core/i18n';
import type { Change } from '../content/change';
import type { ReachFile, Words } from '../content/content';
import type { TowerId } from '../core/types';
import { connectingWarnings } from '../questions/connecting';
import { mergeRegion, partsOf } from '../world/stack';
import type { Building } from '../world/uses';
import { Apply } from './apply';
import { Changes, type Act, type PlanChange } from './changes';
import { fromCourse, tellsStories, type FromCourse } from './cogitaStory';
import { Contents } from './contents';
import { reviewFilters, type Reviewed } from './filterCheck';
import { shortList } from './filters';
import { Report, type ImportError, type ImportInfo, type ImportWarning } from './findings';
import type { DocKind } from './formats';
import { Model } from './model';
import { Names } from './names';
import { recogniseAll, type Recognised } from './recognise';
import { readDocument, type Doc } from './shape';
import { changedSince, type Since } from './since';
import { hiddenFrom, Unread, type PlanState } from './state';
import { findUsers } from './used';
import { stackErrors, write, type Written } from './write';

export interface Plan {
  /** In the order of the import: which format; `null`: none of Orbis. */
  readonly documents: readonly (DocKind | null)[];
  readonly changes: readonly PlanChange[];
  readonly errors: readonly ImportError[];
  readonly warnings: readonly ImportWarning[];
  /** Good to know, nothing to put right: what each filter holds, what belongs to none. */
  readonly infos: readonly ImportInfo[];
  /** The documents say only what is there already: nothing would be written, not even `state`. */
  readonly empty: boolean;
  /** For `commit`. `null`: there are errors, or nothing to do. */
  readonly change: Change | null;
  /** By document: what changed since the state it names, if it is not the present one. */
  readonly since: ReadonlyMap<number, Since>;
  /** What layers above build on things that go; `null`: nobody looked. */
  readonly above: readonly Building[] | null;
  /** Regions and towers this import deletes, by id: whoever saves is asked once more. */
  readonly gone?: { readonly regions: readonly string[]; readonly towers: readonly string[] };
  /** Checked without the stored world: what the documents name and nobody could see. */
  readonly unseen: readonly string[];
  /** The world's own title and the titles the documents gave it; it keeps its own. */
  readonly titles?: { readonly own: Words; readonly files: readonly Words[]; readonly language: string };
}
export interface PlanOptions {
  /** There is no stored world to check against: what the documents only name is not an error, but listed in `unseen`. */
  readonly alone?: boolean;
  /** Titles of worlds the caller knows, by short name: to say which world a wrong "collection" means. */
  readonly titles?: Readonly<Record<string, string>>;
  /** The sounds and pictures of a ZIP, by their path in it. */
  readonly media?: ReadonlyMap<string, Blob>;
}

/** `documents`: each a text or read JSON; a list inside one counts as several. All of them together are ONE import. */
export async function plan(documents: readonly unknown[], state: PlanState, options: PlanOptions = {}): Promise<Plan> {
  const given = documents.flatMap((d) => recogniseAll(d)), known: Recognised[] = [], courses: { readonly doc: number; readonly from: FromCourse }[] = [];
  /* Stories of a knowledge base are taken over on the way. */
  for (const k of given) {
    if (!('fault' in k) || options.alone === true || !tellsStories(k.value)) { known.push(k); continue; }
    const from = await fromCourse(k.value, state.own.world.data.handle, new Names(new Model(state)));
    courses.push({ doc: known.length, from });
    known.push(...from.documents.flatMap((d) => recogniseAll(d)));
  }
  const report = new Report(known.map((k) => k.value));
  for (const { doc, from } of courses) {
    if (from.towers.length > 0) report.error(doc, '', 'storyNoTower', { list: shortList(from.towers) });
    if (from.left.length > 0) report.warn(doc, '', 'storyLeft', { name: from.left[0]!.story, count: from.left.length, list: shortList(from.left.map((l) => l.what)) });
  }
  const docs: { readonly doc: number; readonly d: Doc }[] = [];
  const { handle, title: ownTitle, language } = state.own.world.data;
  /* Which world is open and which is meant, by title where one is known. */
  const titled = (words: Words | undefined, short: string): string => (typeof words === 'string' ? words : words?.[language] ?? Object.values(words ?? {})[0] ?? '').trim() || short;
  const open = titled(ownTitle, handle);
  let unnamed: number | null = null;
  known.forEach((k, doc) => {
    if ('fault' in k) { report.error(doc, '', k.fault.code, k.fault.values); return; }
    if (k.repaired > 0) report.warn(doc, '', 'repaired', { count: k.repaired });
    const d = readDocument(k.kind, k.value, { error: (path, code, values) => report.error(doc, path, code, values), warn: (path, code, values) => report.warn(doc, path, code, values) });
    if (d.collection === undefined || d.collection === '') unnamed ??= doc;
    else if (d.collection !== handle) {
      const below = state.world.layers.find((l) => l.world.handle === d.collection);
      const meant = below === undefined ? options.titles?.[d.collection] ?? d.collection : titled(below.world.title, d.collection);
      report.error(doc, 'collection', below === undefined ? 'otherWorld' : 'belongsToBase', { said: d.collection, meant, open, handle });
    }
    docs.push({ doc, d });
  });
  /* One note for the whole import, not one for each document. */
  if (unnamed !== null) report.warn(unnamed, 'collection', 'noCollection', { handle, open });
  const unseen = options.alone === true ? new Set<string>() : null;
  const kinds = known.map((k) => ('fault' in k ? null : k.kind));
  const done = (over: Partial<Plan>): Plan => ({
    documents: kinds, changes: [], errors: report.errors, warnings: report.warnings, infos: report.infos, empty: false, change: null, since: new Map(), above: [], unseen: [...unseen ?? []].sort(), ...over
  });
  const L = state.world.id;
  if (state.world.problems.some((p) => p.code === 'base-missing' && p.layer === L)) { report.error(0, '', 'baseMissing'); return done({}); }
  for (const below of state.world.layers) if (below.id !== L && hiddenFrom(state, below.id)) report.error(0, '', 'hiddenBase', { name: below.world.handle });
  if (docs.length === 0 || report.errors.some((e) => e.path === 'collection')) return done({});

  try {
    const a = new Apply(state, docs, report, unseen, options.media);
    await a.run();
    await new Contents(a).run();
    await a.filters.run(docs);
    await a.stories.run(docs);
    minutesOf(a);
    const above = await findUsers(a);
    const changes = new Changes(a);
    await changes.run();
    const titles = { own: ownTitle, files: a.fileTitles, language };
    const empty = !changes.other && changes.touched.size === 0;
    if (empty) {
      await aboutQuestions(a, null);
      if (a.filters.said.size > 0) await reviewFilters(a, present(state), state.world, changes.touched);
      return done({ empty: report.errors.length === 0, above, titles });
    }

    const old = state.world.problems.filter((p) => p.layer === L && p.follows !== true);
    const written = await write(a, changes.touched, changes.reordered);
    await stackErrors(a, written);
    await aboutQuestions(a, written);
    if (written.derived.errors.length === 0) await reviewFilters(a, written, state.world, changes.touched);
    const since = await earlier(state, docs, a, report);
    if (old.some((p) => p.code === 'base-changed')) report.warn(0, '', 'baseChanged');
    const gone = old.filter((p) => p.code !== 'base-changed').length;
    if (gone > 0) report.warn(0, '', 'oldProblems', { count: gone });
    const { write: entries, remove, files } = written;
    return done({
      changes: changes.list, above, since, titles, gone: { regions: a.targets.filter((x) => x.what === 'region').map((x) => x.id), towers: a.targets.filter((x) => x.what === 'tower').map((x) => x.id) }, change: report.errors.length > 0 || unseen !== null ? null : { what: whatOf(changes.list), write: entries, ...(remove.length === 0 ? {} : { remove }), files, ...(a.media.sent.size === 0 ? {} : { media: a.media.sent }) }
    });
  } catch (e) {
    if (!(e instanceof Unread)) throw e;
    report.error(0, '', 'notReadable', { detail: e.message });
    return done({});
  }
}

/**
 * A LOWER LAYER HAS CHANGED, and this one is only looked through against it, without a document: everything computed anew, and which state of the
 * base it was checked against. Where nothing of that is due, the plan is empty. What the base took away below is in `World.problems`.
 */
export async function confirmBase(state: PlanState): Promise<Plan> {
  const report = new Report([]);
  const done = (over: Partial<Plan>): Plan => ({ documents: [], changes: [], errors: report.errors, warnings: report.warnings, infos: report.infos, empty: false, change: null, since: new Map(), above: [], unseen: [], ...over });
  const mine = state.world.problems.filter((p) => p.layer === state.world.id && p.follows !== true);
  if (mine.some((p) => p.code === 'base-missing')) { report.error(0, '', 'baseMissing'); return done({}); }
  if (!mine.some((p) => p.code === 'base-changed')) return done({ empty: true });
  try {
    const a = new Apply(state, [], report, null);
    const written = await write(a, new Set(), new Set());
    await stackErrors(a, written);
    if (mine.length > 1) report.warn(0, '', 'oldProblems', { count: mine.length - 1 });
    const { write: entries, remove, files } = written;
    return done({ change: report.errors.length > 0 ? null : { what: t('orbisImport.confirmed'), write: entries, ...(remove.length === 0 ? {} : { remove }), files } });
  } catch (e) {
    if (!(e instanceof Unread)) throw e;
    report.error(0, '', 'notReadable', { detail: e.message });
    return done({});
  }
}

/** The words under which the import can be taken back. */
function whatOf(changes: readonly PlanChange[]): string {
  const count = (act: Act): number => changes.filter((c) => c.act === act).length;
  const acts = (['new', 'changed', 'renamed', 'moved', 'deleted'] as const).filter((x) => count(x) > 0).map((x) => `${t(`orbisImport.act.${x}`)}: ${count(x)}`).join(', ');
  const names = [...new Set(changes.filter((c) => c.kind === 'region' || c.kind === 'tower' || c.kind === 'filter' || c.kind === 'story' || c.kind === 'world').map((c) => c.name).concat(changes.map((c) => c.within).filter((w) => w !== '')))];
  return t('orbisImport.what', { names: names.slice(0, 3).join(', ') + (names.length > 3 ? ' …' : ''), acts });
}

/** How long a tower should take (order for filters, rule 14), judged for the whole tower, whatever a filter shows of it. */
export const TOWER_MINUTES = { least: 5, most: 10 };
function minutesOf({ docs, report }: Apply): void {
  for (const { doc, d } of docs) {
    const towers = d.kind === 'region' ? d.towers ?? [] : d.kind === 'tower' && d.tower !== undefined ? [d.tower] : [];
    const out = towers.filter((t) => t.minutes !== undefined && t.minutes > 0 && (t.minutes < TOWER_MINUTES.least || t.minutes > TOWER_MINUTES.most));
    if (out.length > 0) report.warn(doc, out.length === 1 ? `${out[0]!.at}.minutes` : d.kind === 'region' ? 'towers' : 'tower', 'minutes', { ...TOWER_MINUTES, count: out.length, list: shortList(out.map((t) => `${t.name} (${t.minutes})`)) });
  }
}

/** The world as it stands, for looking its filters through. */
export const present = (state: PlanState): Reviewed => ({
  world: state.world,
  open: async (region) => mergeRegion(state.world, region, await Promise.all(partsOf(state.world, region).map(async ({ layer, entry }) => ({ layer, packs: await Promise.all(entry.packs.map((ref) => state.file(layer, ref, 'pack'))) })))),
  uses: function* (region) { for (const { entry } of partsOf(state.world, region)) yield* entry.uses; }
});

async function aboutQuestions(a: Apply, written: Written | null): Promise<void> {
  const { model, places, report, world } = a;
  const lists = new Map<string, ReachFile['reach'] | undefined>();
  const listsOf = (region: string): ReachFile['reach'] | undefined => {
    if (!lists.has(region)) { const file = written?.derived.reach.get(region); lists.set(region, file == null ? undefined : (JSON.parse(file) as ReachFile).reach); }
    return lists.get(region);
  };
  for (const id of a.towers.keys()) {
    const region = model.world.towers.get(id)?.region ?? model.home.get(id);
    for (const q of (await model.content(id)).questions) {
      const key = model.isOwn(id) ? `${id}?${q.n}` : `${id}?${model.L}:${q.n}`;
      const at = places.get(key);
      if (at === undefined || report.has(at.doc, at.path)) continue;
      const reach = region === undefined ? undefined : listsOf(region)?.[key];
      for (const w of connectingWarnings(q, world.language, reach?.map(([group, share]) => ({ group, share })))) report.warn(at.doc, at.path, w.code, w.values);
    }
  }
}

/** Documents written for an earlier state, and which of the things they change were changed by somebody since. */
async function earlier(state: PlanState, docs: readonly { readonly doc: number; readonly d: Doc }[], a: Apply, report: Report): Promise<ReadonlyMap<number, Since>> {
  const out = new Map<number, Since>();
  const now = state.own.world.data.state;
  const by = new Map<number, Promise<Since>>();
  for (const { doc, d } of docs) {
    if (d.state === undefined || d.state === now || a.unseen !== null) continue;
    if (d.state > now) { report.warn(doc, 'state', 'stateAhead', { state: d.state, now }); continue; }
    if (!by.has(d.state)) by.set(d.state, changedSince(state, d.state));
    const since = await by.get(d.state)!;
    out.set(doc, since);
    const list = [...since.regions.values(), ...since.towers.values(), ...since.filters.values(), ...since.stories.values()];
    if (since.complete && list.length === 0 && !since.world) continue;
    report.warn(doc, 'state', since.complete ? 'changedSince' : 'changedSincePartly', { state: d.state, now, count: list.length, list: list.slice(0, 20).join(', ') + (list.length > 20 ? ' …' : '') || '—' });
    for (const [id, said] of a.towers) if (said.doc === doc && since.towers.has(id as TowerId)) report.warn(doc, said.d.at, 'changedHere', { name: said.d.name });
    for (const [id, said] of a.filters.said) if (said.doc === doc && since.filters.has(id)) report.warn(doc, said.d.at, 'changedHere', { name: said.d.name });
    for (const [id, said] of a.stories.said) if (said.doc === doc && since.stories.has(id)) report.warn(doc, said.d.at, 'changedHere', { name: said.d.name });
  }
  return out;
}
