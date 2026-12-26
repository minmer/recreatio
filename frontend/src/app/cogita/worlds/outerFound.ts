/**
 * 2026-12-26 — WAS AN DEN BEZÜGEN NACH AUSSEN NICHT STIMMT, dort, wo die Kontrolle der Welt steht (documentation/COGITA-WORLDS.md, 4c):
 * holt, was `outerChecks.ts` braucht — die Bezüge dieser Welt, die Nachbarn, die sie nennt, und deren Nachbarn (ein Kreis kann über eine
 * dritte Welt gehen) —, und hängt die Befunde an den Bericht.
 *
 * <b>Nur in der App.</b> `worldChecks()` selbst sagt davon nichts: seine Liste geht auch an Leser der Baza über AI, die die andere Welt
 * vielleicht nicht kennen dürfen. Ohne Bezug nach aussen wird niemand gefragt. Geprüft in `scripts/app-worlds-see-check.mjs`.
 */

import type { Card } from '../cardBasics';
import type { Me } from '../../core/me';
import { wholeStore } from '../../library/libraryStore';
import { baseWorldViewOf } from '../classes/subWorld';
import type { CogitaLibrary } from '../store';
import { readView } from '../views';
import { reportOf, type WorldCheckReport, type WorldFinding } from '../worldChecks';
import { worldOnce } from '../worldmap/mapCore';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import type { World } from '../worldmap/wmTypes';
import { nameKey, shortId } from './heightRead';
import { additionsOf } from './home';
import { homeFindings } from './homeChecks';
import { allNears, nearOf, type Near } from './near';
import { outerFindings, outerUses, type OuterWorld } from './outerChecks';
import { crossOf, crossText, targetWorld } from './outerRefs';
import type { HeightMap } from './types';

/** So viele andere Welten höchstens werden dafür gefragt. */
const ASK_MAX = 24;

/** Von der Welt, die geprüft wird, was `outerLoops` liest — aus ihr selbst: eine abgelegte Höhenkarte kann von gestern sein. */
export function needsOnly(lib: Pick<CogitaLibrary, 'isOwn' | 'entry'>, world: World): HeightMap {
  const own = world.order.filter((id) => world.places.has(id) && lib.isOwn(id));
  const at = new Map(own.map((id, i) => [id, i] as const));
  const place = (id: string) => world.places.get(id)!;
  return {
    v: 2, at: '', count: 0, ids: own.map(shortId), refs: own.map((id) => { const r = lib.entry(id)?.data._ref; return typeof r === 'string' ? r.replace(/^@/, '') : ''; }),
    labels: own.map((id) => place(id).label), xy: own.map(() => [0, 0] as const), h: own.map((id) => place(id).depth),
    needs: own.map((id) => place(id).needs.map((n) => at.get(n)).filter((i): i is number => i !== undefined)),
    outer: own.flatMap((id, i) => (place(id).outer ?? []).map((r) => [i, crossText(r)] as const)),
    proves: [], asks: [], regions: [], coast: []
  };
}

/** Gibt es dort etwas dieses Namens? Nur wenn jene Welt ohnehin ganz im Tab liegt; sonst ist es nicht bekannt. */
function thereIs(libraryId: string, ref: string): boolean | undefined {
  const store = wholeStore(libraryId);
  if (store === undefined) return undefined;
  const key = nameKey(ref);
  return store.all().some((e) => shortId(e.id) === key || (typeof e.data._ref === 'string' && nameKey(`@${e.data._ref.replace(/^@/, '')}`) === key));
}

/** Die Befunde über die Grenze dieser Welt. `ask`: wie ein Nachbar gefragt wird (die Prüfung reicht ihren eigenen). */
export async function outerFound(
  lib: CogitaLibrary, cards: readonly Card[], me: Pick<Me, 'ring'> | null, o: { readonly ask?: (libraryId: string) => Promise<OuterWorld | null> } = {}
): Promise<WorldFinding[]> {
  const viewId = baseWorldViewOf(lib);
  const view = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  const world = worldOnce(worldInputOf(lib, cards, { placeKinds: view === undefined ? [] : placeKindsOf(readView(view.data)) }));
  const uses = outerUses(lib, world);
  /* 2026-12-26 — a home that names one of its additions (`homeChecks.ts`): whoever is asked here reads that addition. */
  const named = me === null || !lib.writes ? [] : homeFindings(lib, additionsOf(lib.libraryId, await allNears(me).catch(() => [])).map((n) => ({ ...n, has: (id: string) => wholeStore(n.libraryId)?.own(id) !== undefined })));
  if (uses.length === 0) return named;
  const s = lib.settings();
  const ask = o.ask ?? ((id: string): Promise<Near | null> => nearOf({ me, worlds: s.worlds }, id).catch(() => null));
  const mine = await ask(lib.libraryId);
  const here: OuterWorld = { libraryId: lib.libraryId, name: mine?.name ?? '', open: mine?.open === true, worlds: s.worlds, map: needsOnly(lib, world), ...(s.handle === undefined ? {} : { handle: s.handle }) };
  const nears = new Map<string, OuterWorld | null>();
  let wave = [...new Set(uses.map((u) => targetWorld(here, u.ref.handle)).filter((id): id is string => id !== null && id !== lib.libraryId))];
  while (wave.length > 0 && nears.size < ASK_MAX) {
    const got = await Promise.all(wave.slice(0, ASK_MAX - nears.size).map(async (id) => [id, await ask(id)] as const));
    for (const [id, n] of got) nears.set(id, n);
    const next = new Set<string>();
    for (const [, n] of got) for (const [, text] of n?.map?.outer ?? []) {
      const ref = crossOf(text);
      const to = ref === null || n === null ? null : targetWorld(n, ref.handle);
      if (to !== null && to !== lib.libraryId && !nears.has(to)) next.add(to);
    }
    wave = [...next];
  }
  return [...named, ...outerFindings(here, uses, nears, thereIs)];
}

/** Der Bericht der Welt mit dem, was nur die App dazu sagt. */
export const withOuter = (report: WorldCheckReport, more: readonly WorldFinding[]): WorldCheckReport =>
  (more.length === 0 ? report : reportOf([...report.findings, ...more], report.size, report.view));
