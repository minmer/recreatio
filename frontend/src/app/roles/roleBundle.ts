/**
 * DER WEG VON EINER ROLLE ZU IHREN BEREICHEN — ohne Konto (0091).
 *
 * Ein Konto läuft ihn mit dem ganzen Rollengraphen (`Ring.walk`). Ein Link
 * mit Zugang und ein Platz (ein Mensch, der ein Formular eingesandt hat)
 * haben keinen Graphen, aber einen Ausgangsschlüssel: der Link den seiner
 * Linkrolle (aus seinem Geheimnis), der Platz den der Rolle seines Formulars
 * (unter dem Platzschlüssel). Den Rest gibt der Dienst als Hüllen heraus
 * (`RoleBundle.cs`), und hier gehen sie auf:
 *
 * <code>
 *   Ausgangsschlüssel ─► privater Verpackungsschlüssel der Rolle
 *                     ─► Rollen, die sie hält (ihr Schlüssel, für sie verpackt) ─► …
 *                     ─► Epochen ihrer Bereiche
 * </code>
 *
 * Eine Hülle, die nicht aufgeht, nimmt den anderen nichts — sie wird übergangen.
 *
 * 0154 — liegt neben dem RSA-Umschlag die zweite Hülle unter dem Schlüssel der haltenden Rolle (`sealedHeld`), geht
 * sie zuerst auf (`openEnvelope`). Geschrieben wird von hier nichts: ein Link und ein Platz sind kein Konto.
 */

import { forgetOnLeaving } from '../core/leaving';
import { epochAad } from '../areas/area';
import { aad, Field, fromBase64Url, open } from '../core/crypto';
import { heldEpochAad, openEnvelope } from '../core/keys';

interface BundleRole {
  readonly roleId: string;
  readonly kind: string;
  readonly wrapPrivateSealed: string | null;
  /** Was die Rolle selbst darf — ihre Zertifikate, je Bereich. */
  readonly rights?: readonly { readonly areaId: string; readonly capability: string }[];
}

interface BundleArea {
  readonly areaId: string;
  readonly name: string;
  readonly calendars: readonly { readonly calendarId: string; readonly title: string; readonly timeZone: string }[];
}

export interface RoleBundle {
  readonly roles: readonly BundleRole[];
  readonly roleGrants: readonly { readonly holderRoleId: string; readonly roleId: string; readonly sealedBlob: string | null; readonly sealedHeld?: string | null }[];
  readonly epochGrants: readonly {
    readonly roleId: string; readonly areaId: string; readonly epoch: number; readonly sealedBlob: string | null; readonly sealedHeld?: string | null;
  }[];
  readonly areas: readonly BundleArea[];
}

interface Walked {
  /** Jede Rolle, deren Schlüssel aufging — die Ausgangsrollen eingeschlossen. */
  readonly roleKeys: ReadonlyMap<string, Uint8Array>;
  /** Bereich → Epoche → Schlüssel. */
  readonly areaKeys: ReadonlyMap<string, ReadonlyMap<number, Uint8Array>>;
}

const wrapAad = (roleId: string) => aad('kernel', 'role', roleId, Field.RoleWrapPrivate, 1);
const grantAad = (roleId: string) => aad('kernel', 'role_grant', roleId, Field.RoleWrapPrivate, 1);
const heldAad = (roleId: string) => aad('kernel', 'role_grant', roleId, Field.RoleGrantHeld, 1);

/** Den Weg gehen — von den Ausgangsschlüsseln, so weit die Hüllen reichen. */
export async function walkBundle(start: ReadonlyMap<string, Uint8Array>, bundle: RoleBundle | null | undefined): Promise<Walked> {
  const roleKeys = new Map(start);
  const areaKeys = new Map<string, Map<number, Uint8Array>>();
  if (bundle === null || bundle === undefined) return { roleKeys, areaKeys };

  const byId = new Map(bundle.roles.map((r) => [r.roleId, r]));
  /* Der RSA-Schlüssel einer Rolle — erst, wenn eine Hülle ihn braucht, und einmal. */
  const wraps = new Map<string, Promise<Uint8Array>>();
  const wrapOf = (roleId: string, key: Uint8Array) => (): Promise<Uint8Array> => {
    let had = wraps.get(roleId);
    if (had === undefined) {
      const sealed = byId.get(roleId)?.wrapPrivateSealed ?? null;
      had = sealed === null ? Promise.reject(new Error(roleId)) : open(key, wrapAad(roleId), fromBase64Url(sealed));
      had.catch(() => undefined);
      wraps.set(roleId, had);
    }
    return had;
  };
  const visited = new Set<string>();
  let frontier = [...roleKeys.keys()];

  while (frontier.length > 0) {
    const next: string[] = [];
    for (const roleId of frontier) {
      const key = roleKeys.get(roleId);
      if (key === undefined || visited.has(roleId)) continue;
      visited.add(roleId);

      for (const grant of bundle.roleGrants) {
        if (grant.holderRoleId !== roleId || roleKeys.has(grant.roleId)) continue;
        try {
          const got = await openEnvelope(key, wrapOf(roleId, key), grantAad(grant.roleId), heldAad(grant.roleId), grant.sealedBlob, grant.sealedHeld);
          roleKeys.set(grant.roleId, got.key);
          next.push(grant.roleId);
        } catch { /* übergangen */ }
      }
    }
    frontier = next;
  }

  for (const grant of bundle.epochGrants) {
    const holderKey = roleKeys.get(grant.roleId);
    if (holderKey === undefined || areaKeys.get(grant.areaId)?.has(grant.epoch) === true) continue;
    try {
      const { key } = await openEnvelope(holderKey, wrapOf(grant.roleId, holderKey), epochAad(grant.areaId, grant.epoch),
        heldEpochAad(grant.areaId, grant.epoch), grant.sealedBlob, grant.sealedHeld);
      const epochs = areaKeys.get(grant.areaId) ?? new Map<number, Uint8Array>();
      epochs.set(grant.epoch, key);
      areaKeys.set(grant.areaId, epochs);
    } catch { /* übergangen */ }
  }

  return { roleKeys, areaKeys };
}

/** Zwei Schlüsselsammlungen in eine (Bereich → Epoche → Schlüssel). */
export function mergeAreaKeys(into: Map<string, Map<number, Uint8Array>>, from: ReadonlyMap<string, ReadonlyMap<number, Uint8Array>>): void {
  for (const [areaId, epochs] of from) {
    const had = into.get(areaId) ?? new Map<number, Uint8Array>();
    for (const [epoch, key] of epochs) had.set(epoch, key);
    into.set(areaId, had);
  }
}

/* -- Was Plätze in diesem Tab aufgeschlossen haben (0091) ---------------------------------------- */

/**
 * Die Bereichsschlüssel, die die Rollen der Plätze in diesem Tab geöffnet
 * haben — damit ein Kalender oder eine Seite sie findet wie die eines Links
 * (`areaReader`). Nur im Speicher; ein neuer Tab öffnet sie neu.
 */
const seatAreaKeys = new Map<string, Map<number, Uint8Array>>();

export const rememberSeatAreaKeys = (keys: ReadonlyMap<string, ReadonlyMap<number, Uint8Array>>): void => mergeAreaKeys(seatAreaKeys, keys);

export const seatAreaKey = (areaId: string, epoch: number): Uint8Array | null => seatAreaKeys.get(areaId)?.get(epoch) ?? null;

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  seatAreaKeys.clear();
});
