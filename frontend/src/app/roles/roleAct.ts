/**
 * §14.2 (PEOPLE-AND-GROUPS.md, Phase 0) — EINE HANDLUNG AN EINER ROLLE, UNTERSCHRIEBEN.
 *
 * Umbenennen, umtypen, zurücknehmen, jemanden aufnehmen oder abnehmen, einen Link anlegen oder zurückziehen: jede
 * dieser Handlungen trägt zwei Unterschriften über dieselben Bytes — die der Rolle, unter der sie erlaubt ist (ihr
 * Signierschlüssel liegt nur bei dem, der sie FÜHRT), und die der eigenen Kontowurzel (wer es tat). Der Dienst prüft
 * beide und bewahrt sie auf (`app.change`, `Roles.Acts.cs`).
 *
 * <b>Die kanonische Form ist Feld für Feld `Kernel/RoleActRecord.cs`.</b> Weicht ein Feld ab, passt keine Unterschrift.
 *
 * <b>Wer unterschreibt</b> sagt der Dienst je Rolle (`actSigners` in `/workspace/roles`): die Rolle selbst, bei einer
 * Linkrolle wer den Link anlegte und die Rollen, die er gibt. Hier wird daraus die erste genommen, die dieser Bund
 * führt. Ein Dienst von vorher schickt das Feld nicht — dann ist es die Rolle selbst, und er prüft ohnehin nichts.
 */

import { I, O, S, type Canon } from '../core/canonical';
import { fromBase64Url, sha256Bytes, signCanonical, toBase64Url } from '../core/crypto';
import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';

export type RoleActKind =
  | 'rename' | 'retype' | 'revoke' | 'add-holder' | 'drop-holder' | 'make-link' | 'revoke-link' | 'list'
  /* A5/A6 — eine Adresse übergeben, darunter öffnen, ein Alias, eine Domain, ein Bereich weniger im Publikum. */
  | 'address-open' | 'address-owner' | 'address-alias' | 'address-domain' | 'address-audience'
  /* 0169 — the page of an address into the bin and back. */
  | 'address-bin'
  /* A9 — Angaben einer GETEILTEN Rolle löschen, freigeben, zurückziehen. */
  | 'person-forget' | 'person-release' | 'person-withdraw';

/** Wie sie hinausgeht — im Körper als `act`, bei DELETE und GET im Kopf `X-Role-Act`. */
export interface RoleAct {
  readonly act: RoleActKind;
  readonly roleId: string;
  readonly subject: string;
  readonly at: number;
  readonly signerRoleId: string;
  readonly signature: string;
  readonly byRoleId: string;
  readonly bySignature: string;
}

export const ACT_HEADER = 'X-Role-Act';

/** Die Bytes, die beide unterschreiben — Kennungen klein, wie `Ids.ToText` sie schreibt, woher sie auch kommen. */
export const actValue = (a: {
  act: RoleActKind; roleId: string; subject: string; at: number; signerRoleId: string; byRoleId: string;
}): Canon => O({
  act: S(a.act),
  at: I(a.at),
  byRoleId: S(a.byRoleId.toLowerCase()),
  kind: S('role-act'),
  roleId: S(a.roleId.toLowerCase()),
  signerRoleId: S(a.signerRoleId.toLowerCase()),
  subject: S(a.subject),
  v: I(1)
});

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Die Gegenstände — dieselben Zeichenketten wie `Roles.ActSubject`. */
export const actSubject = {
  name: async (displayNameSealed: string): Promise<string> =>
    `name:${hex(await sha256Bytes(fromBase64Url(displayNameSealed)))}`,
  kind: (kind: string): string => `kind:${kind}`,
  revoke: 'revoke',
  add: (holderRoleId: string, edgeKind: string, edgeId: string): string =>
    `holder:${holderRoleId.toLowerCase()}:${edgeKind}:${edgeId.toLowerCase()}`,
  drop: (holderRoleId: string, edgeKind?: string): string => `holder:${holderRoleId.toLowerCase()}:${edgeKind ?? '*'}`,
  invite: (invitationId: string): string => `invite:${invitationId.toLowerCase()}`,
  revokeInvite: (invitationId: string, dropMembers: boolean): string =>
    `invite:${invitationId.toLowerCase()}:${dropMembers ? 1 : 0}`,
  list: 'holders'
} as const;

/** Wessen Unterschrift eine Handlung an dieser Rolle braucht — eine davon genügt. */
export const signersOf = (ring: Ring, roleId: string): readonly string[] => ring.roleOf(roleId)?.actSigners ?? [roleId];

/**
 * Die Rolle, mit der dieser Bund für eine Handlung an `roleIds` unterschreiben kann — `null`: keine; dann führt er
 * keine davon, und der Knopf gehört nicht auf den Schirm.
 */
export function actSigner(ring: Ring, ...roleIds: readonly string[]): string | null {
  for (const roleId of roleIds) {
    for (const signer of signersOf(ring, roleId)) {
      if (ring.maySign(signer)) return signer;
    }
  }
  return null;
}

/** Ob dieser Bund an diesen Rollen handeln darf — ohne es zu versuchen. */
export const mayAct = (ring: Ring | null, ...roleIds: readonly string[]): boolean =>
  ring !== null && ring.root() !== null && actSigner(ring, ...roleIds) !== null;

/** Sekunden, nicht Millisekunden — wie bei den Kanten. */
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

/**
 * Eine Handlung unterschreiben. `roleIds`: die Rollen, deren Unterzeichner gelten (beim Abnehmen die Rolle UND der
 * Halter — gehen darf man immer selbst).
 */
export async function signAct(
  ring: Ring, act: RoleActKind, roleId: string, subject: string, roleIds: readonly string[] = [roleId]
): Promise<RoleAct> {
  const signerRoleId = actSigner(ring, ...roleIds);
  if (signerRoleId === null) throw new WorkspaceError(t('roles.act.notLeader'));

  const byRoleId = ring.root();
  if (byRoleId === null) throw new WorkspaceError(t('roles.act.noAccount'));

  const at = nowSeconds();
  const value = actValue({ act, roleId, subject, at, signerRoleId, byRoleId });
  const [signature, bySignature] = await Promise.all([
    signCanonical(await ring.signKey(signerRoleId), value),
    signCanonical(await ring.signKey(byRoleId), value)
  ]);

  return {
    act, roleId, subject, at, signerRoleId, byRoleId,
    signature: toBase64Url(signature), bySignature: toBase64Url(bySignature)
  };
}

/** Für DELETE und GET: die Handlung im Kopf. */
export const actHeader = (act: RoleAct): Record<string, string> =>
  ({ [ACT_HEADER]: toBase64Url(new TextEncoder().encode(JSON.stringify(act))) });
