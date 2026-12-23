/**
 * §14.2/§14.3 (Phase 0) — der Bund und die Rolle, mit denen eine Handlung unterschrieben wird, wo der Aufrufer
 * keinen Bund in der Hand hat: eine Adresse übergeben (A5), einen Bereich aus dem Publikum einer Seite nehmen (A6).
 *
 * Eigene Datei, damit `roleAct.ts` ohne `ringOf.ts` auskommt (das lädt die Rollen über `roles.ts`).
 */

import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import { keysFor, ringHere } from '../core/ringOf';
import { call, whoNow, WorkspaceError } from '../core/session';
import { actSigner, signAct, type RoleAct, type RoleActKind } from './roleAct';

/** Der gegebene Bund, sonst der dieses Tabs, sonst der des angemeldeten Kontos. */
export async function ringForActs(given?: Ring | null): Promise<Ring> {
  if (given !== undefined && given !== null) return given;
  const here = ringHere();
  if (here !== null) return here;
  const who = whoNow();
  if (who !== null) {
    const { ring } = await keysFor(who);
    if (ring !== null) return ring;
  }
  throw new WorkspaceError(t('roles.act.noAccount'));
}

/**
 * A9 (Phase 0) — die Handlung an den Angaben einer Rolle. Die EIGENE Person (die das Konto selbst hält) braucht keine:
 * dann `undefined`, und ebenso, wenn dieser Bund die Rolle nicht führt — der Dienst sagt dann selbst, warum nicht.
 */
export async function personAct(roleId: string, act: RoleActKind, subject: string): Promise<RoleAct | undefined> {
  try {
    const who = whoNow();
    if (who === null) return undefined;
    const { ring, graph } = await keysFor(who);
    if (ring === null) return undefined;
    const own = graph.roles.some((r) => r.id === roleId && r.kind === 'person')
      && graph.edges.some((e) => e.fromRoleId === graph.personRoleId && e.toRoleId === roleId && e.edgeKind === 'holds');
    if (own || actSigner(ring, roleId) === null) return undefined;
    return await signAct(ring, act, roleId, subject);
  } catch {
    return undefined;
  }
}

/** Wie der Dienst eine Adresse schreibt (`Slug.Normalise`). */
export const normalPath = (path: string): string => path.trim().replace(/^\/+|\/+$/g, '').toLowerCase();

/** Die Rolle, die eine Adresse führt — `null`: der Dienst nennt sie nicht (einer von vorher, oder kein Recht hier). */
export async function addressLeader(path: string): Promise<{ path: string; roleId: string } | null> {
  try {
    return await call<{ path: string; roleId: string }>(`/workspace/slug/leader?path=${encodeURIComponent(normalPath(path))}`);
  } catch {
    return null;
  }
}

/**
 * Die Handlung an einer Adresse, unterschrieben für die Rolle, die sie FÜHRT. `undefined`: der Dienst nennt sie nicht
 * (einer von vorher, der nichts prüft, oder kein Recht hier — dann sagt es die Antwort auf die Änderung selbst).
 */
export async function addressAct(
  path: string, act: RoleActKind, subject: (leader: { path: string; roleId: string }) => string, ring?: Ring | null
): Promise<RoleAct | undefined> {
  const leader = await addressLeader(path);
  if (leader === null) return undefined;
  return signAct(await ringForActs(ring), act, leader.roleId, subject(leader));
}
