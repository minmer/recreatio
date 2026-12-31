/**
 * THE PROTECTED PARTS OF A NEW GROUP (0170): each is a group of its own inside the group, with its own key, so that whoever only takes part
 * cannot open it, not even by asking the service directly. Everything is computed here, and nothing is sent: `groups/groupCreate.ts` puts
 * the pieces into the one request that makes the group.
 *
 *   person    what only the person and the administrators see     read by the roles that lead
 *   leaders   what whoever leads the group sees too               read by those, and by the roles that help to lead
 *
 * Who helps to lead is what the blueprint calls them (`cooperate`), not what they may write: in many groups every member may write.
 */

import { createArea, joinAreaWithKey } from '../../areas/area';
import { sealSetupValue } from '../../communities/communityRoot';
import type { Rights } from '../../communities/community';
import { newWrapPair, toBase64Url } from '../../core/crypto';
import { t } from '../../core/i18n';
import type { Ring, SealedRole } from '../../core/keys';
import type { Send } from '../../core/send';
import { sealIntakeKey } from '../../forms/intake';
import type { PartDoc } from './description';

/** A role made for the group in the same request. */
export interface PartRole { readonly id: string; readonly wrapPublicKey: string; readonly rights: Rights }

type Json = Readonly<Record<string, unknown>>;

export interface PartPiece { readonly part: 'person' | 'leaders'; readonly area: Json; readonly grants: readonly Json[]; readonly intake: Json; readonly setup: Json }

/** "Oaza · personal data". A name is at most 120 characters; the end says which part it is, so the beginning gives way. */
export const partName = (group: string, part: 'person' | 'leaders'): string => {
  const tail = ` · ${t(`groupEntry.part.${part}`)}`;
  return `${group.trim().slice(0, 120 - tail.length)}${tail}`;
};

/**
 * `ring`: holds the keys of the new roles already. Without a role that leads there is nobody for whom an answer could be sealed: then no parts.
 * `own`: an older group, which may be led by single persons without any role; whoever makes the parts then keeps an envelope for themselves.
 */
export async function buildParts(ring: Ring, person: SealedRole, groupId: string, groupName: string, roles: readonly PartRole[],
  stage: (what: string) => void = () => undefined, own = false): Promise<PartPiece[]> {
  const leads = roles.filter((r) => r.rights === 'lead');
  if (leads.length === 0 && !own) return [];
  const helps = roles.filter((r) => r.rights === 'cooperate');
  const out: PartPiece[] = [];
  for (const part of ['person', 'leaders'] as const) {
    stage(t('groupEntry.make.stage'));
    const pieces: { path: string; body: Json }[] = [];
    const send: Send = async <T,>(path: string, init?: RequestInit): Promise<T> => {
      pieces.push({ path, body: JSON.parse(String(init?.body)) as Json });
      return { ok: true } as T;
    };
    const area = await createArea(ring, person, partName(groupName, part), groupId, {}, send);
    const readers = part === 'person' ? leads : [...leads, ...helps];
    for (const r of readers) {
      await joinAreaWithKey(ring, area.areaId, area.epoch, area.key, { id: r.id, kind: 'group', wrapPublicKey: r.wrapPublicKey }, person.id, r.rights === 'lead' ? 'admin' : 'write', send);
    }

    /* Whoever enters seals the answers for this pair. Its private half: one envelope for each role that reads the part. */
    const pair = await newWrapPair();
    const envelopes = await Promise.all([...readers, ...(own ? [person] : [])]
      .map(async (r) => ({ roleId: r.id, privateSealed: await sealIntakeKey(ring, area.areaId, r.id, pair.privateKey) })));
    const doc: PartDoc = { kind: 'part', part, of: groupId };
    out.push({
      part,
      area: pieces.find((p) => p.path === '/workspace/area')!.body,
      grants: pieces.filter((p) => p.path.endsWith('/grant')).map((p) => p.body),
      intake: { publicKey: toBase64Url(pair.publicKey), privateSealed: envelopes[0]!.privateSealed, sealedForRoleId: envelopes[0]!.roleId, holders: envelopes.slice(1) },
      setup: { epoch: area.epoch, sealed: toBase64Url(await sealSetupValue(area.key, area.areaId, doc)), version: 0, roleId: null }
    });
  }
  return out;
}
