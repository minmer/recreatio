/**
 * 2026-12-26 — EINE GRUPPE SCHREIBEN (documentation/COGITA-WORLDS.md, 4b). Es gibt keine Liste der Gruppe: jede Welt sagt es selbst, in
 * ihren Ustawienia, versiegelt unter ihrem eigenen Schlüssel.
 * <code>
 *   joinPatch      diese Welt tritt bei: `groups`, und die Mitglieder in ihre Liste "worlds" (nur, was jeder liest, der diese hier liest)
 *   renameGroup    der neue Name in ALLEN Welten der Gruppe, in denen dieser Mensch schreibt — zusammen (`saveTogether`), alle oder keine
 * </code>
 * Die Listen der ANDEREN Welten schreibt niemand nebenbei: dort sagt es ihr eigenes Feld. Geprüft in `scripts/app-worlds-map-check.mjs`.
 */

import { saveTogether, type PreparedSave } from '../../library/libraryStore';
import type { CogitaLibrary, WorldRef } from '../store';
import { withMembers } from '../worlds';
import { membersOf, withGroup } from './groups';
import type { Near } from './near';
import type { WorldGroup } from './types';

/** Welche Mitglieder in der Liste dieser Welt noch fehlen dürfen: die neue Liste, wie viele dazukamen und wie viele keinen Platz fanden. */
export function listPatch(list: readonly WorldRef[], here: Pick<Near, 'libraryId' | 'areaId' | 'open'>, groupIds: readonly string[], nears: readonly Near[]): { readonly worlds: readonly WorldRef[]; readonly added: number; readonly left: number } {
  const members = [...new Map(groupIds.flatMap((g) => membersOf(g, nears)).map((w) => [w.libraryId, w] as const)).values()];
  const { worlds, left } = withMembers(list, here, members);
  return { worlds, added: worlds.length - list.length, left };
}

/** `null`: sie ist schon dabei und heisst so, oder sie gehört schon zu so vielen Gruppen, wie eine Welt darf. */
export function joinPatch(settings: { readonly groups?: readonly WorldGroup[]; readonly worlds: readonly WorldRef[] }, here: Pick<Near, 'libraryId' | 'areaId' | 'open'>, group: WorldGroup, nears: readonly Near[]): { readonly groups: readonly WorldGroup[]; readonly worlds: readonly WorldRef[] } | null {
  const groups = withGroup(settings.groups ?? [], group);
  return groups === null ? null : { groups, worlds: listPatch(settings.worlds, here, [group.id], nears).worlds };
}

/** So viele Welten in einem Zapis (der Dienst schreibt sie in einer Transaktion). */
const TOGETHER = 8;

/** `open`: eine Welt ganz, zum Schreiben (`null`: geht nicht). Wie viele Welten den Namen jetzt neu sagen. */
export async function renameGroup(members: readonly string[], group: WorldGroup, open: (libraryId: string) => Promise<CogitaLibrary | null>): Promise<number> {
  let done = 0;
  for (let i = 0; i < members.length; i += TOGETHER) {
    const parts: PreparedSave[] = [];
    for (const id of members.slice(i, i + TOGETHER)) {
      const lib = await open(id);
      const had = lib?.settingsEntry();
      if (lib === null || had === undefined || !(lib.settings().groups ?? []).some((g) => g.id === group.id)) continue;
      const groups = withGroup(lib.settings().groups ?? [], group);
      if (groups !== null) parts.push(await lib.prepareBatch([{ sort: 'doc', kind: 'settings', data: { ...had.data, groups }, id: had.id }]));
    }
    if (parts.length > 0) await saveTogether(parts);
    done += parts.length;
  }
  return done;
}
