/**
 * WHAT EACH ROLE MAY DO IN A GROUP (GROUP-RULES.md), for whoever leads it: the group and its protected parts, every role in them with its
 * level, and changing one level in one move. The service decides who may (`Area.Level.cs`); here is what the table (`RightsTable.tsx`)
 * asks and works out.
 *
 *   read    reads and talks             write   also adds and changes             admin   leads             nothing   sees nothing
 *
 * "Reads and talks" is true only in a group that describes how one enters it: there a person writes as themselves (`Chat.Speakers.cs`). In
 * any other group, and in a protected part, whoever came by a link reads and does not write, so the words promise reading only (`talksIn`).
 *
 * "Lets people in" (`certify`) stands beside the level. Nothing changes by looking at the table.
 */

import { signedCertificate } from '../areas/area';
import type { Rights } from '../communities/community';
import type { Ring } from '../core/keys';
import { call } from '../core/session';

export type RightsLevel = 'read' | 'write' | 'admin';
export const RIGHTS_LEVELS: readonly RightsLevel[] = ['read', 'write', 'admin'];

export interface RightsColumn { readonly areaId: string; readonly part: 'group' | 'person' | 'leaders' | 'extra'; readonly mayChange: boolean }

export interface RightsRow {
  readonly roleId: string;
  readonly kind: 'account' | 'person' | 'group' | 'role' | string;
  /** Who holds it: people directly, open links that lead to it, personal links without an account. */
  readonly persons: number;
  readonly links: number;
  readonly places: number;
  /** Per group or part all its capabilities. */
  readonly levels: Readonly<Record<string, readonly string[]>>;
}

/** `described`: the group describes how one enters it; missing from a service that does not say so yet. */
export interface GroupRights { readonly areaId: string; readonly described?: boolean; readonly columns: readonly RightsColumn[]; readonly rows: readonly RightsRow[] }

/** May the words say that whoever reads here also talks? */
export const talksIn = (rights: Pick<GroupRights, 'described'>, column: Pick<RightsColumn, 'part'> | undefined): boolean =>
  rights.described === true && column?.part === 'group';

export const loadRights = (areaId: string): Promise<GroupRights> => call(`/workspace/area/${encodeURIComponent(areaId)}/rights`);

/** The groups I lead in which somebody who does not lead may add and change things. */
export const loadWide = (): Promise<{ groups: readonly { readonly areaId: string; readonly roles: number }[] }> => call('/workspace/areas/wide');

export interface Held { readonly level: RightsLevel | null; readonly certify: boolean }

/** What this role may do here: the strongest level (they contain each other), and whether it lets people in without leading. */
export function heldIn(row: RightsRow, areaId: string): Held {
  const all = row.levels[areaId] ?? [];
  const level = [...RIGHTS_LEVELS].reverse().find((l) => all.includes(l)) ?? null;
  return { level, certify: all.includes('certify') && level !== 'admin' };
}

/**
 * More than a new group gives: it lets only those add and change who lead or help to lead, and only those let people in who lead.
 * `rights`: what the blueprint of the group calls the role, `null` if it comes from none.
 */
export const isWide = (held: Held, rights: Rights | null): boolean =>
  held.level !== 'admin' && (held.certify || (held.level === 'write' && rights !== 'cooperate'));

/** Which role signs a change in this column: one that leads there and whose key is in this browser. Not the changed one, if there is another. */
export function signerFor(rows: readonly RightsRow[], areaId: string, changed: string, maySign: (roleId: string) => boolean): string | null {
  const able = rows.filter((r) => heldIn(r, areaId).level === 'admin' && maySign(r.roleId)).map((r) => r.roleId);
  return able.find((id) => id !== changed) ?? able[0] ?? null;
}

/** Do I still lead this group afterwards? `mine`: the roles this browser holds. */
export const leadsWithout = (rows: readonly RightsRow[], areaId: string, changed: string, mine: (roleId: string) => boolean): boolean =>
  rows.some((r) => r.roleId !== changed && heldIn(r, areaId).level === 'admin' && mine(r.roleId));

/** Another level for a role that is in: the new certificate in, the older ones out, the keys stay. */
export async function setLevel(ring: Ring, areaId: string, roleId: string, issuerRoleId: string, level: RightsLevel): Promise<{ changed: boolean }> {
  const certificate = await signedCertificate(ring, { issuerRoleId, subjectRoleId: roleId, areaId, capability: level });
  return call(`/workspace/area/${encodeURIComponent(areaId)}/level`, { method: 'POST', body: JSON.stringify({ roleId, issuerRoleId, certificate }) });
}
