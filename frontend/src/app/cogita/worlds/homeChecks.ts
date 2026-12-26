/**
 * 2026-12-26 — A HOME HOLDS NO WORD OF ITS ADDITIONS (documentation/COGITA-WORLDS.md, 4a), pure:
 * <code>
 *   homeFindings         `homeNamesAddition` (must): the home names an addition as a source, in its list of worlds, with "@@name:…", or by the
 *                        id of something that stands only there. The findings go beside the world check (`outerFound.ts`), in the app only:
 *                        whoever gets this message can read the addition — never into the snapshot for AI
 *   homeImportProblems   what holds an import (`json.ts` importProblems): the same, before it is saved — and a kind or a template whose name
 *                        stands in a source ("lives in …"): a second one with a new id would give new cards; and a tower that went to another
 *                        world when this one was divided (4d): made again here it would be one that nobody has won
 * </code>
 * Checked in `scripts/app-worlds-home-check.mjs`.
 */

import { t } from '../../core/i18n';
import { isDocKind } from '../kinds';
import { labelOf } from '../schema';
import { readSettings, type CogitaLibrary } from '../store';
import type { WorldFinding } from '../worldChecks';
import { crossRefsIn } from '../worlds';
import { shortId, towerIn } from './heightRead';
import { additionsKnown } from './home';
import { crossText, targetWorld } from './outerRefs';
import { nearNow, type Near } from './near';
import { HEIGHT_KIND } from './types';

/** An addition as the check needs it: `has` — does this entry stand there? (Its height map knows its towers; open in the tab, all of it.) */
export type Addition = Pick<Near, 'libraryId' | 'name' | 'handle' | 'map'> & { readonly has?: (id: string) => boolean };

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** Entries that say nothing an author wrote. */
const QUIET: ReadonlySet<string> = new Set(['settings', 'circle', HEIGHT_KIND, 'worldindex', 'importlog']);

/** A thing the home writes: an entry as it stands, or as an import would write it. */
interface Written { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>>; readonly label: string }

function named(here: Pick<CogitaLibrary, 'libraryId' | 'store'>, settings: ReturnType<typeof readSettings>, things: Iterable<Written>, additions: readonly Addition[], planned: ReadonlySet<string> = new Set()): { readonly thing?: Written; readonly message: string }[] {
  if (additions.length === 0) return [];
  const out: { thing?: Written; message: string }[] = [];
  const by = new Map(additions.map((a) => [a.libraryId.toLowerCase(), a] as const));
  for (const s of settings.sources) { const a = by.get(s.id.toLowerCase()); if (a !== undefined) out.push({ message: t('cogitaAdditions.check.message.source', { name: a.name }) }); }
  for (const w of settings.worlds) { const a = by.get(w.id.toLowerCase()); if (a !== undefined) out.push({ message: t('cogitaAdditions.check.message.world', { name: a.name }) }); }
  const towers = additions.map((a) => ({ a, ids: new Set(a.map?.ids ?? []) }));
  const from = { libraryId: here.libraryId, worlds: settings.worlds, ...(settings.handle === undefined ? {} : { handle: settings.handle }) };
  for (const thing of things) {
    const what = t('worldChecks.quoted', { name: thing.label });
    for (const c of crossRefsIn(thing.data)) {
      const to = targetWorld(from, c.handle);
      const a = to === null ? additions.find((x) => x.handle === c.handle) : by.get(to.toLowerCase());
      if (a !== undefined) out.push({ thing, message: t('cogitaAdditions.check.message.ref', { what, name: a.name, ref: crossText(c) }) });
    }
    const said = new Set<string>();
    for (const raw of JSON.stringify(thing.data).match(UUID) ?? []) {
      const id = raw.toLowerCase();
      if (said.has(id) || planned.has(id) || here.store.own(id) !== undefined) continue;
      said.add(id);
      const a = towers.find((x) => x.ids.has(shortId(id)) || x.a.has?.(id) === true)?.a;
      if (a !== undefined) { out.push({ thing, message: t('cogitaAdditions.check.message.id', { what, name: a.name }) }); break; }
    }
  }
  return out;
}

const wordOf = (lib: Pick<CogitaLibrary, 'look'>, e: { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>>; readonly kinds?: readonly string[] }): string => {
  const name = typeof e.data.name === 'string' && e.data.name.trim() !== '' ? e.data.name.trim() : '';
  if (isDocKind(e.kind) && e.kinds === undefined) return name || e.id;
  return labelOf({ id: e.id, kinds: e.kinds ?? [e.kind], data: e.data }, lib.look) || name || e.id;
};

/** What stands in this base about its additions. */
export function homeFindings(lib: CogitaLibrary, additions: readonly Addition[]): WorldFinding[] {
  if (additions.length === 0) return [];
  const things = function* (): Iterable<Written> {
    for (const e of lib.store.all()) if (!QUIET.has(e.kind)) yield { id: e.id, kind: e.kind, data: e.data, get label() { const x = lib.entity(e.id); return x === undefined ? wordOf(lib, e) : lib.label(x) || e.id; } };
  };
  return named(lib, lib.settings(), things(), additions).map(({ thing, message }): WorldFinding => {
    const ref = thing === undefined ? undefined : lib.entry(thing.id)?.data._ref;
    return {
      code: 'homeNamesAddition', weight: 'must', message, fix: t('cogitaAdditions.check.fix'),
      ...(thing === undefined ? {} : { entity: { id: thing.id, name: typeof ref === 'string' && ref !== '' ? `@${ref}` : thing.id, label: thing.label } })
    };
  });
}

/** What an import writes (the shape of `ImportPlan`). */
interface Plan {
  readonly kinds: readonly { readonly id: string; readonly isNew: boolean; readonly def: { readonly name: string }; readonly marks?: Readonly<Record<string, unknown>> }[];
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Readonly<Record<string, unknown>>; readonly isNew?: boolean; readonly marks?: Readonly<Record<string, unknown>> }[];
  readonly docs: readonly { readonly id: string; readonly kind: string; readonly isNew: boolean; readonly data: Readonly<Record<string, unknown>> }[];
}

/** WHAT HOLDS AN IMPORT: a kind or template of a source made a second time, and a home that would name its addition. */
export function homeImportProblems(lib: CogitaLibrary, plan: Plan, additions: readonly Addition[] = additionsKnown(lib.libraryId), known: (id: string) => Near | undefined = nearNow): string[] {
  const out: string[] = [];
  const lives = (name: unknown, among: 'kind' | 'template', what: string, title: string): void => {
    if (typeof name !== 'string' || name === '') return;
    const there = lib.namedInSource(name, among);
    if (there !== undefined) out.push(t('cogitaAdditions.import.livesIn', { what, name: title || `@${name}`, home: there.source.name }));
  };
  /* What stands in a source is changed there: said here, before the save would refuse it (`store.ts` ownOnly). */
  const theirs = (id: string, what: string, title: string): void => {
    const from = lib.isOwn(id) ? undefined : lib.origin(id);
    if (from !== undefined && !from.own) out.push(t('cogitaAdditions.import.livesIn', { what, name: title, home: from.name }));
  };
  for (const k of plan.kinds) (k.isNew ? lives(k.marks?._ref, 'kind', t('cogitaData.visibility.kind.kind'), k.def.name) : theirs(k.id, t('cogitaData.visibility.kind.kind'), k.def.name));
  for (const d of plan.docs) {
    if (d.kind !== 'template') continue;
    const title = typeof d.data.name === 'string' && d.data.name !== '' ? d.data.name : d.id;
    if (d.isNew) lives(d.data._ref, 'template', t('cogitaData.visibility.kind.template'), title); else theirs(d.id, t('cogitaData.visibility.kind.template'), title);
  }
  /* A world this person reads, as far as this tab knows it (`ImportReviewPanel.tsx` asks when the file is chosen). */
  const went = lib.settingsEntry()?.data.movedTo;
  for (const x of Array.isArray(went) ? went : []) {
    const near = typeof x?.id === 'string' ? known(x.id) : undefined, map = near?.map;
    if (near === undefined || map === null || map === undefined) continue;
    const again = plan.entities.filter((e) => { const ref = e.marks?._ref ?? e.data._ref; return e.isNew === true && typeof ref === 'string' && ref !== '' && towerIn(map, `@${ref.replace(/^@/, '')}`) >= 0; });
    if (again.length > 0) out.push(t('cogitaWorlds.import.livesThere', { count: again.length, home: near.name, name: wordOf(lib, { ...again[0]!, kind: 'entity' }) }));
  }
  if (additions.length === 0) return out;
  const planned = plan.docs.find((d) => d.kind === 'settings');
  const settings = readSettings(planned?.data ?? lib.settingsEntry()?.data);
  const things: Written[] = [
    ...plan.entities.map((e) => ({ id: e.id, kind: 'entity', data: e.data, label: wordOf(lib, { ...e, kind: 'entity' }) })),
    ...plan.docs.filter((d) => !QUIET.has(d.kind)).map((d) => ({ id: d.id, kind: d.kind, data: d.data, label: wordOf(lib, d) }))
  ];
  const ids = new Set([...plan.kinds, ...plan.entities, ...plan.docs].map((x) => x.id.toLowerCase()));
  /* What the settings say already is the world check's business; here only what this file writes. */
  out.push(...named(lib, planned === undefined ? { ...settings, sources: [] } : settings, things, additions, ids).filter((x) => planned !== undefined || x.thing !== undefined).map((x) => x.message));
  return out;
}
