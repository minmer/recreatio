/**
 * 2026-12-26 — AN OLD ADDRESS LEADS ON (documentation/COGITA-WORLDS.md, 4d): a link, a bookmark, a lasting name, a part of a page or a class that names a
 * thing in a world which was cut or joined since. The old world says where its things went (`settings.movedTo`: ids alone, no name); the new one
 * says what they are called there (`settings.from[].was`, only where the id is another one).
 *
 * <code>
 *   leadOn(lib, ref, open)   the world where it stands now, and its id there — also after several cuts; `null`: nowhere, or in a world this
 *                            person may not read: then everything is as with any closed world, and no name is shown
 *   emptied(lib)             a world that was joined into another one: everything of it leads there
 *   useLeadOn(lib, trail)    the address in the bar: replaced by the one of today (`CogitaHome.tsx`)
 *   useStands(refs)          `@@name:@thing` of other worlds, each where it stands now (`WorldLinks.tsx`)
 *   stands(lib, ref)         is it anywhere? At once, for the marks on the map
 *   neededBy(lib, …)         which worlds still need this base: it must not be deleted
 *   classFor(lib)            the class I learn in with this world — or with the one it came from
 * </code>
 * A world that was never cut answers at once, without a question to anybody. Checked in `scripts/app-worlds-cut-check.mjs`.
 */

import { useEffect, useState } from 'react';

import type { From } from '../../core/copies';
import type { Me } from '../../core/me';
import { isUuid, libraryWhere } from '../../library/library';
import type { CogitaLibrary } from '../store';
import { cogitaPath } from '../parts';
import { openWorld, resolveCross, type CrossTarget } from '../worlds';
import { classOfBase } from '../classes/classes';
import { nameKey, towerIn } from './heightRead';
import { nearNow } from './near';
import { readFrom } from './cut/before';

/** How a world is opened: with this account (`openWorld`), or as this page may read it (`openPageBase`). `null`: not at all. */
export type OpenLed = (libraryId: string) => Promise<CogitaLibrary | null>;
export interface LedOn { readonly lib: CogitaLibrary; readonly id: string }

/** Where things of this world went, the last cut first. */
export function movedFrom(lib: Pick<CogitaLibrary, 'settingsEntry'>): readonly string[] {
  const rows = lib.settingsEntry()?.data.movedTo;
  if (!Array.isArray(rows)) return [];
  return [...new Set(rows.map((r: unknown) => (typeof r === 'object' && r !== null && typeof (r as { id?: unknown }).id === 'string' ? (r as { id: string }).id : '')).filter((x) => x !== ''))].reverse();
}

/**
 * THE WORLDS THAT STILL NEED THIS BASE: the answers given before a cut lie in it, or it holds what two worlds share (`commonOf`, `cut/plan.ts`).
 * As long as one of them is there it must not be deleted: `DELETE library` takes its answers along.
 */
export function neededBy(lib: Pick<CogitaLibrary, 'settingsEntry'>, bases: readonly { readonly libraryId: string; readonly name: string }[]): string[] {
  const shares = lib.settingsEntry()?.data.commonOf;
  const ids = new Set([...movedFrom(lib), ...(Array.isArray(shares) ? shares.filter((x): x is string => typeof x === 'string') : [])].map((x) => x.toLowerCase()));
  return bases.filter((b) => ids.has(b.libraryId.toLowerCase())).map((b) => b.name);
}

/** The thing itself, here or in a source: by its id, or by its lasting name ("@mathe/fractions"). */
export const idHere = (lib: CogitaLibrary, ref: string): string | undefined => (ref.startsWith('@') ? (lib.byImportRef(ref.slice(1), 'entity') ?? lib.byImportRef(ref.slice(1)))?.id : lib.entry(ref)?.id);

/** Is this world only the shell of one that was joined into another? */
export const emptied = (lib: CogitaLibrary): boolean => lib.store.loaded && !lib.store.partial && movedFrom(lib).length > 0 && lib.store.all().every((e) => ['settings', 'importlog', 'circle', 'feedback'].includes(e.kind));

/** What a world calls the thing that `was` this one in `old`. */
function namedHere(lib: CogitaLibrary, old: string, ref: string): string {
  if (ref.startsWith('@')) return ref;
  const want = nameKey(ref);
  for (const f of readFrom(lib.settingsEntry()?.data)) if (f.id === old) for (const [now, was] of Object.entries(f.was)) if (nameKey(was) === want && lib.entry(now) !== undefined) return now;
  return ref;
}

export async function leadOn(from: CogitaLibrary, ref: string, open: OpenLed): Promise<LedOn | null> {
  if (movedFrom(from).length === 0) return null;
  /* An id keeps being one: the service says in which world it lies, if this reader may know. Only to open the right one first. */
  const says = isUuid(ref) ? (await libraryWhere([ref]).catch(() => null))?.found[0]?.libraryId.toLowerCase() : undefined;
  const likely = (id: string): number => (id.toLowerCase() === says ? 0 : 1) + ((): number => { const map = nearNow(id)?.map; return map != null && towerIn(map, ref) >= 0 ? 0 : 1; })();
  const seen = new Set([from.libraryId]);
  let todo: { readonly id: string; readonly by: string; readonly ref: string }[] = movedFrom(from).map((id) => ({ id, by: from.libraryId, ref }));
  while (todo.length > 0) {
    todo.sort((a, b) => likely(a.id) - likely(b.id));
    const next = todo.shift()!;
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    const lib = await open(next.id).catch(() => null);
    if (lib === null) continue;
    const name = namedHere(lib, next.by, next.ref);
    const id = idHere(lib, name);
    if (id !== undefined) return { lib, id };
    todo = [...todo, ...movedFrom(lib).map((x) => ({ id: x, by: lib.libraryId, ref: name }))];
  }
  return null;
}

/** Is there still such a thing in that world, or where its things went? At once, from what this tab knows: the map asks for every tower (`resolveCross` first). */
export function stands(world: CogitaLibrary, ref: string): boolean {
  if (resolveCross(world, ref) !== null) return true;
  const seen = new Set([world.libraryId]), todo = [...movedFrom(world)];
  while (todo.length > 0) {
    const id = todo.pop()!, near = seen.has(id) ? undefined : nearNow(id);
    seen.add(id);
    if (near === undefined) continue;
    if (near.map !== null && towerIn(near.map, ref) >= 0) return true;
    todo.push(...near.movedTo);
  }
  return false;
}

/* -- The address in the bar -------------------------------------------------------------------------------------------------------- */

const isName = (step: string): boolean => isUuid(step) || (step.startsWith('@') && step.length > 1);

/** The address of today for a page of this world, or `null`: this one is right (or nobody knows a better one). */
export async function ledTrail(lib: CogitaLibrary, trail: readonly string[], open: OpenLed): Promise<{ readonly libraryId: string; readonly trail: readonly string[] } | null> {
  const lost = trail.find((step) => isName(step) && idHere(lib, step) === undefined);
  if (lost !== undefined) {
    const led = await leadOn(lib, lost, open);
    if (led !== null) return { libraryId: led.lib.libraryId, trail: trail.map((step) => (step === lost ? (lost.startsWith('@') ? lost : led.id) : step)) };
  }
  if (!emptied(lib)) return null;
  for (const id of movedFrom(lib)) if (await open(id).catch(() => null) !== null) return { libraryId: id, trail: trail.filter((step) => step !== lost) };
  return null;
}

/** A page of a world whose things went elsewhere: the bar gets the address of today, without a step back to the old one. */
export function useLeadOn(lib: CogitaLibrary, trail: readonly string[], me: Me | null): void {
  const at = trail.join('/');
  const ready = lib.store.loaded && !lib.store.partial && lib.sourcesLoaded();
  useEffect(() => {
    if (!ready || movedFrom(lib).length === 0 || trail[0] === 'ustawienia') return undefined;
    let alive = true;
    void ledTrail(lib, trail, (id) => openWorld(me, id)).then((to) => { if (alive && to !== null) window.location.replace(cogitaPath(to.libraryId, ...to.trail)); }, () => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, at, ready, me]);
}

/* -- A thing of another world ------------------------------------------------------------------------------------------------------- */

export interface Stands { readonly lib: CogitaLibrary; readonly target: CrossTarget; readonly name: string }
/** Where `ref` of the world `lib` stands, if it is not there any more. */
export async function standsNow(lib: CogitaLibrary, ref: string, me: Me | null): Promise<Stands | null> {
  const led = await leadOn(lib, ref, (id) => openWorld(me, id));
  const target = led === null ? null : resolveCross(led.lib, led.id);
  return led === null || target === null ? null : { lib: led.lib, target, name: nearNow(led.lib.libraryId)?.name ?? '' };
}
/** For several of them (`key`: the reference as written); nothing for those that stand where they are named. */
export function useStands(wanted: readonly { readonly key: string; readonly lib: CogitaLibrary | null; readonly ref: string }[], me: Me | null): { readonly of: ReadonlyMap<string, Stands>; readonly asking: boolean } {
  const lost = wanted.filter((w) => w.lib !== null && movedFrom(w.lib).length > 0 && resolveCross(w.lib, w.ref) === null);
  const sign = lost.map((w) => `${w.lib!.libraryId}|${w.key}`).join(' ');
  const [found, setFound] = useState<{ readonly sign: string; readonly of: ReadonlyMap<string, Stands> }>({ sign: '', of: new Map() });
  useEffect(() => {
    if (sign === '') return undefined;
    let alive = true;
    void Promise.all(lost.map(async (w) => [w.key, await standsNow(w.lib!, w.ref, me).catch(() => null)] as const)).then((all) => {
      if (alive) setFound({ sign, of: new Map(all.flatMap(([k, s]) => (s === null ? [] : [[k, s] as const]))) });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign, me]);
  return sign === '' ? { of: new Map(), asking: false } : found.sign === sign ? { of: found.of, asking: false } : { of: new Map(), asking: true };
}

/* -- The class ------------------------------------------------------------------------------------------------------------------------ */

/** THE CLASS IN WHICH I LEARN WITH THIS WORLD. A class that somebody else leads names only the world of before: its pupils go on sending there. */
export async function classFor(lib: CogitaLibrary, from: From = 'service'): Promise<string | null> {
  const own = await classOfBase(lib.libraryId, from);
  if (own !== null) return own;
  for (const { id } of readFrom(lib.settingsEntry()?.data)) if (id !== lib.libraryId) { const was = await classOfBase(id, from); if (was !== null) return was; }
  return null;
}
