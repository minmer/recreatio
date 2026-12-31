/**
 * Die Annahme — wie etwas von aussen hereinkommt, ohne dass der Dienst es liest.
 *
 * <code>
 *   1. Der Bereich hat ein RSA-Paar. Die öffentliche Hälfte geht MIT dem
 *      Formular hinaus — damit lässt sich verschliessen und nichts öffnen.
 *   2. Der Browser würfelt je Feld einen Schlüssel, versiegelt damit den Wert
 *      und verpackt den Schlüssel unter der öffentlichen Hälfte.
 *   3. Der Dienst legt beides hin und kann nichts davon öffnen.
 *   4. Wer den Schlüssel des AMTES hat, packt die private Hälfte aus, damit den
 *      Feldschlüssel, damit den Wert.
 * </code>
 *
 * <b>Die private Hälfte liegt unter dem AMTSSCHLÜSSEL, nicht unter einer
 * Epoche.</b> Läge sie unter dem Epochenschlüssel, könnte jeder Helfer sämtliche
 * Anmeldungen lesen, ohne dass ihm jemand etwas gegeben hätte — es folgte aus
 * der Mitgliedschaft, und Mitgliedschaft ist keine Befugnis.
 */

import { aad, Field, fromBase64Url, newWrapPair, open, seal, toBase64Url } from '../core/crypto';
import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import { call, WorkspaceError } from '../core/session';

const intakeAad = (areaId: string) => aad('intake', 'area', areaId, Field.EventIntakeKey, 1);

export interface Controller {
  readonly name: string;
  readonly address: string | null;
  readonly email: string | null;
  /* 0129 — der Datensatz mit Geschichte (`areas/controllers.ts`); ein Dienst von vorher schickt das nicht. */
  readonly id?: string;
  readonly version?: number;
  readonly phone?: string | null;
  readonly dpo?: { readonly name: string | null; readonly contact: string | null } | null;
  readonly authority?: 'uodo' | 'kiod' | null;
  readonly homeAreaId?: string;
  readonly fromAreaId?: string;
}

/** The private half of an intake, sealed under the key of one role. */
export const sealIntakeKey = async (ring: Ring, areaId: string, roleId: string, privateKey: Uint8Array): Promise<string> =>
  toBase64Url(await seal(ring.keyOf(roleId), intakeAad(areaId), privateKey));

/* -- Anlegen ---------------------------------------------------------------- */

/**
 * Das Annahmepaar anlegen — einmal je Bereich.
 *
 * <b>Es lässt sich nicht ersetzen.</b> Ein zweites Paar machte jede bisherige
 * Einsendung unlesbar: ihre Feldschlüssel sind unter der ALTEN öffentlichen
 * Hälfte verpackt. Der Dienst weist ein zweites deshalb ab.
 *
 * Dauert ein paar Sekunden — RSA-4096. Wer das aufruft, sagt es vorher an.
 */
export async function createIntake(
  ring: Ring, areaId: string, officeRoleId: string
): Promise<void> {
  const pair = await newWrapPair();

  // Unter dem Schlüssel DES AMTES. Genau das ist der Unterschied.
  const privateKeySealed = await sealIntakeKey(ring, areaId, officeRoleId, pair.privateKey);

  await call(`/workspace/area/${encodeURIComponent(areaId)}/intake`, {
    method: 'POST',
    body: JSON.stringify({
      publicKey: toBase64Url(pair.publicKey),
      privateKeySealed,
      roleId: officeRoleId
    })
  });
}

/* -- Für das Amt ------------------------------------------------------------ */

interface OfficeIntake {
  readonly areaId: string;
  readonly publicKey: string;
  readonly privateKeySealed: string;
  readonly sealedForRoleId: string;
}

export const loadIntake = (areaId: string): Promise<OfficeIntake> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/intake`);

/**
 * Die private Hälfte aufmachen.
 *
 * Wirft, wenn dieser Bund den Schlüssel der genannten Rolle nicht hält — das
 * ist der Unterschied zwischen „darf" und „kann", und er ist beabsichtigt: der
 * Dienst gibt die Hülle heraus, das Öffnen entscheidet sich hier.
 */
export const openIntakeKey = (intake: OfficeIntake, ring: Ring): Promise<Uint8Array> =>
  open(ring.keyOf(intake.sealedForRoleId), intakeAad(intake.areaId),
    fromBase64Url(intake.privateKeySealed));

/* -- 2026-12-23 — Phase 0, P0.3 Schritt 1 (B5): ein zweiter Umschlag für eine führende Rolle --------- */

/**
 * Ein zweiter Umschlag der privaten Hälfte (`app.intake_holder`, 0148) — unter dem Schlüssel einer Rolle, die den
 * Bereich führt und die alle Leitenden halten. Der erste (`app.intake`) bleibt, wie er ist.
 */
export interface IntakeHolder {
  readonly roleId: string;
  readonly privateKeySealed: string;
  readonly madeAt: string;
  readonly madeByRoleId: string | null;
}

/** Die zweiten Umschläge eines Bereichs. Ein Dienst von vorher kennt sie nicht: dann keine. */
export const loadIntakeHolders = (areaId: string): Promise<readonly IntakeHolder[]> =>
  call<{ holders: readonly IntakeHolder[] }>(`/workspace/area/${encodeURIComponent(areaId)}/intake/holders`)
    .then((r) => r.holders ?? [], () => []);

/** Einen zweiten Umschlag öffnen — wirft, wenn dieser Bund die Rolle nicht hält. */
export const openIntakeHolder = (areaId: string, holder: Pick<IntakeHolder, 'roleId' | 'privateKeySealed'>, ring: Ring): Promise<Uint8Array> =>
  open(ring.keyOf(holder.roleId), intakeAad(areaId), fromBase64Url(holder.privateKeySealed));

/**
 * DIE PRIVATE HÄLFTE, WIE DIESER BUND AN SIE KOMMT — erst der eigene Umschlag (die Rolle, die die Annahme anlegte),
 * dann ein zweiter für eine Rolle, die der Bund hält. `null`: keiner geht auf (oder es gibt keine Annahme).
 */
export async function openIntakePrivate(areaId: string, ring: Ring): Promise<Uint8Array | null> {
  const own = await loadIntake(areaId).catch(() => null);
  if (own === null) return null;
  if (ring.has(own.sealedForRoleId)) {
    try { return await openIntakeKey(own, ring); } catch { /* dann ein zweiter */ }
  }
  for (const holder of await loadIntakeHolders(areaId)) {
    if (!ring.has(holder.roleId)) continue;
    try { return await openIntakeHolder(areaId, holder, ring); } catch { /* der nächste */ }
  }
  return null;
}

/** Gleiche Bytes? (Ohne frühen Ausstieg — es ist ein Schlüssel.) */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * DIE ANNAHME FÜR EINE FÜHRENDE ROLLE ÖFFNEN — neben, nie über: den privaten Schlüssel aus einem Umschlag holen, den
 * dieser Bund öffnet, unter dem Schlüssel von `roleId` versiegeln, ablegen, dann den abgelegten Umschlag vom Dienst
 * zurückholen, öffnen und Byte für Byte vergleichen. Das Ergebnis geht in `app.move_check` (Art `intake`, je Bereich).
 */
export async function shareIntake(ring: Ring, areaId: string, roleId: string): Promise<{ equal: boolean }> {
  const before = await openIntakePrivate(areaId, ring);
  if (before === null) throw new WorkspaceError(t('seats.secure.intakeClosed'));

  const privateKeySealed = await sealIntakeKey(ring, areaId, roleId, before);
  await call(`/workspace/area/${encodeURIComponent(areaId)}/intake/holders`, {
    method: 'POST',
    body: JSON.stringify({ roleId, privateKeySealed })
  });

  const stored = (await loadIntakeHolders(areaId)).find((h) => h.roleId.toLowerCase() === roleId.toLowerCase());
  let equal = false;
  if (stored !== undefined) {
    try { equal = sameBytes(await openIntakeHolder(areaId, stored, ring), before); } catch { equal = false; }
  }

  await recordMoveCheck(areaId, 'intake', [{ refId: areaId, equal, note: `role:${roleId}`.slice(0, 200) }]);
  return { equal };
}

/* -- Der Vergleich alt ↔ neu (`Area.MoveCheck.cs`) ------------------------------------------------------ */

export type MoveKind = 'seat' | 'intake' | 'community-root';

export interface MoveState {
  readonly equal: readonly string[];
  readonly unequal: readonly { readonly refId: string; readonly note: string | null; readonly at: string }[];
}

/** Der letzte Vergleich je Zeile — nur wer den Bereich führt; ein Dienst von vorher: nichts verglichen. */
export const loadMoveState = (areaId: string, kind: MoveKind): Promise<MoveState> =>
  call<MoveState>(`/workspace/area/${encodeURIComponent(areaId)}/move-check?kind=${encodeURIComponent(kind)}`)
    .catch(() => ({ equal: [], unequal: [] }));

/** Vergleiche festhalten (höchstens 500 je Aufruf, `Area.MaxMoveResults`). */
export const recordMoveCheck = (
  areaId: string, kind: MoveKind, results: readonly { refId: string; equal: boolean; note?: string | null }[]
): Promise<MoveState> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/move-check`, {
    method: 'POST', body: JSON.stringify({ kind, results })
  });

/* -- Die Klausel ------------------------------------------------------------ */

/**
 * Wer für die Daten geradesteht.
 *
 * Klartext, notwendigerweise: die Klausel steht unter dem Formular, BEVOR
 * jemand etwas eingegeben hat. Sie zu verschlüsseln hiesse, sie dem
 * vorzuenthalten, für den sie da ist.
 */
export const setController = (
  areaId: string, what: { name: string; address?: string; email?: string }
): Promise<{ name: string }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/controller`, {
    method: 'POST',
    body: JSON.stringify({
      name: what.name.trim(),
      address: what.address?.trim() ?? null,
      email: what.email?.trim() ?? null
    })
  });

/* -- Für das Formular ------------------------------------------------------- */

interface PublicIntake {
  readonly areaId: string;
  readonly publicKey: string;

  /** `null` heisst: niemand ist benannt — dann darf das Formular nichts sammeln. */
  readonly controller: Controller | null;
}

export const loadPublicIntake = (areaId: string): Promise<PublicIntake> =>
  call(`/intake/${encodeURIComponent(areaId)}`);
