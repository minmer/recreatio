/**
 * 2026-12-31 (0171, DECISIONS.md R36) — "I DID NOT DO THIS": SOMEBODY ELSE TOOK THIS ACCOUNT AWAY FROM A PLACE, and it comes back.
 *
 * The service keeps the key the account had for 30 days and gives it to nobody else. It is opened here first; only if it opens does anything change. Then
 * one signed step: the account holds the place again and has a new link, and the one that was in force ends. Nobody else is taken away; an account that is
 * connected as well gets the new link right after, so that the place goes on opening for it.
 */

import { fromBase64Url, seal, sha256, toBase64Url, unwrapKey } from '../core/crypto';
import { keysFor } from '../core/ringOf';
import { call, whoIsThere, WorkspaceError } from '../core/session';
import { placesAnew, stateOfMine } from './accountSeats';
import { stayOrGo } from './ownLink';
import { newLink, sealForHolder, sealNamed, seatAad, seatPath } from './seat';

interface WayBack { readonly already?: boolean; readonly seatId: string; readonly roleId: string; readonly areaName: string; readonly under: string | null; readonly until: string; readonly seatKeySealed: string }

/** `url`: the new link; `null`: another device was quicker, the place is in the account already. `others`: so many other accounts are connected. */
export interface CameBack { readonly url: string | null; readonly others: number }

/** What the service said: `back-over` (too late, or the place has ended), `back-leads` (this account leads the group). */
export const whyNotBack = (e: unknown): 'over' | 'leads' | null => {
  const code = e instanceof WorkspaceError ? (e.detail as { readonly code?: unknown } | null)?.code : undefined;
  return code === 'back-over' ? 'over' : code === 'back-leads' ? 'leads' : null;
};

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export async function comeBack(seatId: string): Promise<CameBack> {
  const who = await whoIsThere();
  if (who === null) throw new Error('nobody is signed in');
  const path = `/workspace/seat/${encodeURIComponent(seatId)}/back`;
  const way = await call<WayBack>(path, { method: 'GET' });
  if (way.already === true) {
    await placesAnew(who).catch(() => undefined);
    return { url: null, others: 0 };
  }
  const { graph, ring } = await keysFor(who), role = graph.roles.find((r) => same(r.id, way.roleId));
  if (ring === null || role === undefined) throw new Error('the keys of this account are not here');
  const seatKey = await unwrapKey(await ring.wrapPrivate(role.id), seatAad(way.seatId), fromBase64Url(way.seatKeySealed));

  const [{ changeCall, changeThing }, { myRoleNames }] = await Promise.all([import('../roles/change'), import('../roles/roleNames')]);
  const name = await myRoleNames(who).then((names) => names.get(role.id), () => undefined);
  const { link, key } = newLink();
  const said = await changeCall<{ already?: boolean }>(changeThing.seat(way.seatId), 'link-back', path, {
    method: 'POST',
    body: JSON.stringify({
      tokenSha256: toBase64Url(await sha256(link.token)), seatKeySealed: toBase64Url(await seal(key, seatAad(way.seatId), seatKey)), roleId: way.roleId,
      linkSealed: await sealForHolder(way.seatId, role.wrapPublicKey, link, way.under), nameSealed: await sealNamed(seatKey, way.seatId, { roleId: way.roleId, name })
    })
  }, { signer: ring, as: { roleId: way.roleId, personId: role.kind === 'person' ? way.roleId : null } });
  await placesAnew(who).catch(() => undefined);

  /* Done from here on: what follows helps the others, and a fault in it takes nothing back. */
  const others = await stateOfMine(way.seatId).then((s) => s.holders.filter((one) => !same(one.roleId, way.roleId)), () => []);
  if (said.already !== true && others.length > 0) {
    const { copies } = await stayOrGo(way.seatId, { away: [], stay: others }, link, way.under);
    await call(`/seat/${encodeURIComponent(link.token)}/holder-link`, {
      method: 'POST', body: JSON.stringify({ roleId: way.roleId, linkSealed: await sealForHolder(way.seatId, role.wrapPublicKey, link, way.under), copies })
    }).catch(() => undefined);
  }
  return { url: said.already === true ? null : seatPath(link, way.under), others: others.length };
}
