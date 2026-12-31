/**
 * 2026-12-30 — THE WORLDS OF ORBIS A CLASS LEARNS WITH, with their names, for whoever looks: an account reads them from the class (`worldsIn`), a pupil
 * without an account is told by the service which worlds their place opens (`GET /seat/{token}/libraries`; a layer that is there only because a world
 * lies on it is marked and left out).
 */

import { call } from '../../core/session';
import { libraryKindOf, libraryNameWith, loadLibraries, openLibraries, ORBIS_KIND, orbisRows, type LibraryRow } from '../../library/library';
import { appLang, t } from '../../core/i18n';
import { seatAreaKeys, type SeatPass } from '../holders';
import { ringHere } from './classes';

export interface ClassWorld { readonly libraryId: string; readonly name: string }

export type SeatRow = LibraryRow & { readonly beneath?: boolean };
/** The collections a place opens; an older service does not know the question. */
export const seatLibraries = (token: string): Promise<readonly SeatRow[]> =>
  call<{ libraries: readonly SeatRow[] }>(`/seat/${encodeURIComponent(token)}/libraries`).then((r) => r.libraries);

const nameless = (): string => t('people.things.world');

/** For an account: the names of the worlds with these numbers. A public world of another group stands in no list: its own title then. */
export async function worldsOfAccount(ids: readonly string[]): Promise<ClassWorld[]> {
  if (ids.length === 0) return [];
  const ring = await ringHere().catch(() => null);
  await loadLibraries().catch(() => undefined);
  const wanted = new Set(ids.map((id) => id.toLowerCase()));
  const mine = orbisRows().filter((row) => wanted.has(row.libraryId.toLowerCase()));
  const names = new Map(ring === null ? [] : (await openLibraries(ring, mine).catch(() => [])).map((l) => [l.libraryId.toLowerCase(), l.name] as const));
  return Promise.all([...wanted].map(async (libraryId) => ({ libraryId, name: names.get(libraryId) ?? await titleOf(libraryId) ?? nameless() })));
}

async function titleOf(libraryId: string): Promise<string | null> {
  const [{ openLayer }, { wordsOf }] = await Promise.all([import('../../orbis/store/layer'), import('../../orbis/ui/wordsOf')]);
  const opened = await openLayer(null, libraryId, { index: true }).catch(() => null);
  if (opened === null || 'fault' in opened) return null;
  const { title, language } = opened.layer.world.data;
  return wordsOf(title, appLang(), language) || null;
}

/** For a place of the class. `bases`: the knowledge bases it reads beside them. */
export async function worldsOfSeat(pass: SeatPass): Promise<{ readonly worlds: readonly ClassWorld[]; readonly bases: readonly string[] }> {
  const rows = await seatLibraries(pass.token).catch(() => [] as readonly SeatRow[]);
  const keys = new Map<string, Promise<Map<number, Uint8Array>>>();
  const keysOf = (areaId: string) => {
    let found = keys.get(areaId);
    if (found === undefined) { found = seatAreaKeys(pass, areaId).catch(() => new Map<number, Uint8Array>()); keys.set(areaId, found); }
    return found;
  };
  return {
    worlds: await Promise.all(rows.filter((row) => row.kind === ORBIS_KIND && row.beneath !== true).map(async (row) => {
      const key = (await keysOf(row.areaId)).get(row.epoch);
      return { libraryId: row.libraryId.toLowerCase(), name: key === undefined ? await titleOf(row.libraryId) ?? nameless() : await libraryNameWith(key, row) };
    })),
    bases: rows.filter((row) => row.kind !== ORBIS_KIND && libraryKindOf(row) === 'knowledge').map((row) => row.libraryId)
  };
}
