/**
 * Bereiche — die Schlüssel, und wer sie hält.
 *
 * <b>Ein Bereich ist ein benannter Schlüssel mit Epochen.</b> Er gehört keiner
 * Organisation und keiner Seite: er steht für sich. Rollen halten ihn, Seiten
 * zeigen, was unter ihm liegt — drei Achsen, von denen keine die andere besitzt.
 *
 * <b>Der Schlüssel entsteht HIER, im Browser.</b> Der Dienst bekommt ihn nur
 * verpackt zu sehen, und was er ablegt, kann er nicht öffnen. Deshalb wird auch
 * die Kennung hier gemacht: die AAD des Epochenschlüssels nennt den Bereich, und
 * ohne die Kennung vorher gäbe es nichts, worauf sie lauten könnte.
 *
 * <b>Ein Zertifikat: `admin`.</b> Es schliesst `certify` ein (Kernel 3.5,
 * seit 2026-09-24): wer einen Bereich führt, lässt auch hinein. Nur `certify`
 * allein bleibt, was es war — hineinlassen, ohne selbst zu lesen.
 *
 * <b>Was der Browser nach einem Neuladen tut.</b> Der Epochenschlüssel lebt im
 * Speicher des Tabs. Ist er fort, wird er aus der eigenen Zuteilung
 * zurückgeholt (`myEpochKeys`) — mit dem RSA-Schlüssel der Rolle, den nur dieser
 * Browser hat. Ohne diesen Weg wäre „Epoche offenlegen" eine Fähigkeit, die nur
 * in der Sitzung besteht, in der der Bereich entstand.
 */

import { certificateValue } from './access';
import {
  aad, Field, fromBase64Url, KEY_SIZE, signCanonical, toBase64Url, wrapKey
} from '../core/crypto';
import { callFrom, type From } from '../core/copies';
import { newId } from '../core/ids';
import { writeHeld } from '../core/heldGrants';
import { heldEpochAad, openEnvelope, type HeldWrite, type Ring, type SealedRole } from '../core/keys';
import { t } from '../core/i18n';
import { call, Unreachable, whoNow, WorkspaceError } from '../core/session';
import type { Send } from '../core/send';
import { rightsRefusal } from '../library/rights/refusal';

/**
 * Die AAD des Epochenschlüssels — an EINER Stelle, wie in `keys.ts`.
 *
 * Offen, weil derselbe Schlüssel an mehreren Orten verpackt liegt: an der Rolle
 * (`key_grant`) und am Platz (`access_grant`). Dieselbe Sache, dasselbe
 * Etikett — die AAD sagt, WAS versiegelt ist, nicht unter welchem Schlüssel.
 */
export const epochAad = (areaId: string, epoch: number) =>
  aad('keys', 'area_epoch', areaId, Field.AreaEpochKey, epoch);

/** Was von aussen geht (0035). `none` heisst: nichts. */
export const PUBLIC_LEVELS = ['none', 'read', 'write'] as const;
export type PublicLevel = (typeof PUBLIC_LEVELS)[number];

/** Was jemand sieht, der über ein FORMULAR hereinkommt (0035). */
export const SEAT_LEVELS = ['own', 'read', 'write'] as const;
type SeatLevel = (typeof SEAT_LEVELS)[number];

export interface AreaRow {
  readonly areaId: string;
  readonly name: string;
  readonly currentEpoch: number;

  /**
   * Wie viele Epochen ich ÖFFNEN kann — und wie viele offenliegen.
   *
   * Zwei verschiedene Dinge, deshalb getrennt. Ein Bereich, den ich lesen darf,
   * dessen Schlüssel ich aber nicht habe, ist kein Fehler: er heisst „vor
   * deiner Zeit".
   */
  readonly heldEpochs: number;
  readonly publishedEpochs: number;

  /**
   * Worin er liegt — `null` heisst: ganz aussen (0035).
   *
   * <b>Eine Ordnung der Bereiche, nicht der Menschen.</b> Jeder Bereich hat
   * seine eigenen Rollen: aussen zu stehen gibt innen nichts, und wer innen
   * steht, muss aussen nicht stehen.
   */
  readonly parentAreaId: string | null;

  readonly publicLevel: PublicLevel;
  readonly seatLevel: SeatLevel;

  /**
   * Was ICH hier darf — damit die Oberfläche keinen Knopf anbietet, der beim
   * Drücken 403 sagt. `null` heisst: gar nichts (dann stünde er aber auch
   * nicht in der Liste).
   */
  readonly myLevel: 'read' | 'write' | 'admin' | null;

  /** Ob ich hier hineinlassen darf — mit `certify` oder mit `admin`, das es einschliesst. */
  readonly mayCertify: boolean;

  /**
   * 0054 — DER EIGENE: „Tylko ja". Ein Bereich mit genau einem Mitglied, als
   * solcher markiert; er wird nirgends angeboten, wo etwas geteilt wird.
   */
  readonly personal?: boolean;

  /** Der eigene Bereich einer Rozmowa (Gruppe, zu zweit) — `null`: keiner. */
  readonly ownChat?: 'group' | 'direct' | null;

  /** 0170 — the group whose protected part this is, and which part. Lists show such an area with its group (`isPart`). */
  readonly partOf?: string | null;
  readonly part?: 'person' | 'leaders' | 'extra' | null;
}

/** A protected part belongs to its group: it is no group to choose, to open or to be counted on its own. */
export const isPart = (area: Pick<AreaRow, 'partOf'>): boolean => (area.partOf ?? null) !== null;

export interface Member {
  readonly roleId: string;
  readonly kind: 'account' | 'person' | 'role' | 'group';
  readonly wrapPublicKey: string;

  /** Alle Stufen dieser Rolle — `read`/`write`/`admin` und/oder `certify`. */
  readonly capabilities: readonly string[];

  /** 2026-10-22 — je Stufe, bis wann sie gilt (ISO); ein älterer Dienst schickt es nicht. */
  readonly expires?: Readonly<Record<string, string>>;
}

/* -- Die Ordnung, in der sie liegen ---------------------------------------

   Zwei Fragen an denselben Baum, und beide gehoeren hierher und nicht in die
   Zeichnung: sie rechnen, sie zeichnen nichts. Dort waeren sie nur von dort
   aus zu pruefen — und ein Kreis in einer Elternkette haengt den ganzen Tab
   auf, lange bevor jemand ihn sieht.
   ------------------------------------------------------------------------ */

/**
 * Der Vater, SOWEIT ER ZU SEHEN IST — sonst keiner.
 *
 * <b>Die eine Stelle, an der das entschieden wird.</b> Wer den inneren Bereich
 * lesen darf und den äusseren nicht, bekommt den äusseren gar nicht erst in
 * seine Liste. Für ihn liegt der innere ganz aussen, und das ist die Wahrheit,
 * die er sehen soll.
 *
 * <b>Zweimal entschieden wäre es zweimal anders.</b> Die eingerückte Liste und
 * der Weg im Kopf sind zwei Antworten auf dieselbe Frage; rechnete jede für
 * sich, sähe derselbe Bereich an zwei Stellen verschieden tief aus.
 */
export const parentInSight = (
  areas: readonly AreaRow[], area: AreaRow
): string | null =>
  area.parentAreaId !== null && areas.some((a) => a.areaId === area.parentAreaId)
    ? area.parentAreaId
    : null;

/** Die Bereiche, die neben diesem liegen — unter demselben sichtbaren Vater. */
export const besideIt = (
  areas: readonly AreaRow[], area: AreaRow
): readonly AreaRow[] => {
  const mine = parentInSight(areas, area);

  return areas.filter((other) =>
    other.areaId !== area.areaId && parentInSight(areas, other) === mine);
};

/**
 * Die Bereiche in der Ordnung, in der sie liegen — `Parafia > Msza > Ofiary`.
 *
 * <b>Flach gezeichnet, mit Einzug.</b> Verschachtelte Listen wären hier eine
 * zweite Struktur neben `parent_area_id`, und zwei Strukturen laufen
 * auseinander. Die Tiefe steht deshalb an der Zeile, nicht im Markup.
 *
 * <b>Wessen Vater nicht dabei ist, steht ganz aussen.</b> Das ist kein Fehler,
 * sondern der Normalfall für jemanden, der den inneren Bereich lesen darf und
 * den äusseren nicht: der äussere kommt in seiner Liste gar nicht vor. Ihn als
 * „fehlt" zu zeigen verriete, dass es ihn gibt.
 */
export function inOrder(areas: readonly AreaRow[]): readonly { area: AreaRow; depth: number }[] {
  const out: { area: AreaRow; depth: number }[] = [];

  const under = (parent: string | null, depth: number) => {
    for (const area of areas) {
      if (parentInSight(areas, area) !== parent) continue;

      out.push({ area, depth });
      under(area.areaId, depth + 1);
    }
  };

  under(null, 0);
  return out;
}

/**
 * Die Kette vom äussersten Bereich bis zu diesem.
 *
 * <b>Sie bricht ab, wo der Vater fehlt</b> — und das ist kein Fehler, sondern
 * der Normalfall für jemanden, der den inneren Bereich lesen darf und den
 * äusseren nicht: der äussere kommt in seiner Liste gar nicht vor. Ihn als
 * Lücke zu zeigen verriete, dass es ihn gibt.
 *
 * <b>Und sie hält an, wenn sie sich beisst.</b> Der Dienst verhindert Kreise
 * (`ck_area_not_self`, `WouldLoopAsync`), aber eine Ansicht, die sich darauf
 * verlässt, hängt den ganzen Tab auf, sobald es einmal nicht stimmt.
 */
export function chainTo(areas: readonly AreaRow[], areaId: string): readonly AreaRow[] {
  const byId = new Map(areas.map((a) => [a.areaId, a]));
  const out: AreaRow[] = [];
  const seen = new Set<string>();

  let at: string | null = areaId;

  while (at !== null && !seen.has(at)) {
    seen.add(at);

    const here: AreaRow | undefined = byId.get(at);
    if (here === undefined) break;

    out.unshift(here);
    at = here.parentAreaId;
  }

  return out;
}

/**
 * Wo ein Bereich liegt, in EINER Zeile — für Auswahllisten.
 *
 * <b>Der Name allein reicht nicht.</b> „Kandydaci" gibt es in der Firmung
 * und in der Erstkommunion; in einer Liste stehen dann zweimal dieselben
 * Buchstaben, und wer wählt, rät. Mit dem Weg dorthin nicht:
 * „Parafia Grzegórzki › Bierzmowanie › Kandydaci".
 *
 * <b>Lange Wege werden in der MITTE gekürzt.</b> Vorn steht, zu welchem Haus
 * es gehört, hinten, was es ist und worin es direkt liegt — das Dazwischen ist
 * das, was man am ehesten entbehrt: „Parafia › … › Bierzmowanie › Kandydaci".
 * Der ganze Weg steht in \`full\` (für \`title\`, als Tooltip).
 */
export function areaPath(
  areas: readonly AreaRow[], areaId: string
): { readonly short: string; readonly full: string } {
  const names = chainTo(areas, areaId).map((a) => a.name);
  const full = names.join(' › ');

  return {
    short: names.length <= 3 ? full : [names[0], '…', ...names.slice(-2)].join(' › '),
    full
  };
}

export const loadAreas = (from: From = 'service'): Promise<{ areas: readonly AreaRow[] }> =>
  callFrom<{ areas: readonly AreaRow[] }>(from, '/workspace/areas');

/**
 * 2026-12-31 — reads here without belonging: the role of a class to which a world of this group was attached (it holds the key alone). `classes`: their
 * names, `null` where the caller may not know it; empty: nothing is attached any more, and the key opens nothing. An older service sends no list.
 */
export interface MemberGuest { readonly roleIds: readonly string[]; readonly classes: readonly (string | null)[] }

export const loadMembers = (areaId: string): Promise<{ areaId: string; members: readonly Member[]; guests?: readonly MemberGuest[] }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/members`);

/**
 * Ein OFFENGELEGTER Epochenschlüssel — ohne Konto.
 *
 * Damit öffnet ein Besucher, was offen sein soll: die Beschriftungen eines
 * Formulars, die Titel im Schaukasten. Wer nichts offengelegt hat, bekommt 404
 * — und das ist dann kein öffentliches Formular.
 */
export const loadPublicKey = (
  areaId: string
): Promise<{ areaId: string; epoch: number; key: string }> =>
  call(`/area/${encodeURIComponent(areaId)}/key`);

/* -- Ein Zertifikat, hier unterschrieben ----------------------------------- */

/**
 * 2026-10-22 — zwei Jahre. Nach einem Jahr erneuert der Browser eines
 * Aufnehmenden das Zertifikat von selbst (`renew.ts`); Rechte bleiben so
 * stehen, und was niemand mehr erneuert, läuft trotzdem einmal aus.
 */
const LIFETIME_SECONDS = 2 * 365 * 24 * 60 * 60;

export type Capability = 'read' | 'write' | 'admin' | 'certify';

/** Nobody gives more than they have here: whoever only lets people in gives reading (0170; the service says the same). Only this is offered. */
export const levelsToGive = (mine: AreaRow['myLevel']): readonly ('read' | 'write' | 'admin')[] =>
  (mine === 'admin' ? ['read', 'write', 'admin'] : mine === 'write' ? ['read', 'write'] : ['read']);

/**
 * Ein Zertifikat auf einen BEREICH.
 *
 * `scopeKind: 'area'` ist nicht beiläufig: der Dienst prüft die Unterschrift
 * über genau diese Bytes. Stünde hier `slug`, wäre die Unterschrift über etwas
 * anderes gerechnet als über das, was geprüft wird — und der Dienst lehnte ab,
 * ohne sagen zu können, warum.
 */
export async function signedCertificate(ring: Ring, what: {
  issuerRoleId: string;
  subjectRoleId: string;
  areaId: string;
  capability: Capability;
}) {
  const id = newId();
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + LIFETIME_SECONDS;

  const value = certificateValue({
    capability: what.capability,
    expiresAt,
    id,
    issuedAt,
    issuedByRoleId: what.issuerRoleId,
    scopeId: what.areaId,
    scopeKind: 'area',
    subjectRoleId: what.subjectRoleId
  });

  const signature = await signCanonical(await ring.signKey(what.issuerRoleId), value);

  return { id, capability: what.capability, issuedAt, expiresAt, signature: toBase64Url(signature) };
}

/* -- Anlegen ---------------------------------------------------------------- */

/**
 * Einen Bereich anlegen.
 *
 * Gibt den Epochenschlüssel zurück — der Aufrufer braucht ihn, wenn er gleich
 * darauf etwas versiegeln oder ihn offenlegen will. Er ist NICHT vom Dienst zu
 * bekommen; der hat nur die Hülle.
 */
export async function createArea(
  ring: Ring, person: SealedRole, name: string, parentAreaId?: string, options: { personal?: boolean } = {},
  /** P5 — der Weg hinaus: gleich an den Dienst, oder eingesammelt für eine Anfrage (`core/send.ts`). */
  send: Send = call
): Promise<{ areaId: string; epoch: number; key: Uint8Array }> {
  const areaId = newId();
  const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));

  const wrapped = await wrapKey(fromBase64Url(person.wrapPublicKey), epochAad(areaId, 1), key);

  await send('/workspace/area', {
    method: 'POST',
    body: JSON.stringify({
      areaId,
      name: name.trim(),
      roleId: person.id,

      /* Worin er liegt — `undefined` heisst: ganz aussen (0035). */
      parentAreaId: parentAreaId ?? null,

      /* 0054 — der eigene Bereich einer Person: „Tylko ja". */
      personal: options.personal === true ? true : null,
      wrappedKey: toBase64Url(wrapped),
      certificates: [
        await signedCertificate(ring, {
          issuerRoleId: person.id, subjectRoleId: person.id, areaId, capability: 'admin'
        })
      ]
    })
  });

  return { areaId, epoch: 1, key };
}

/* -- Den eigenen Schlüssel zurückholen ------------------------------------- */

interface SealedEpoch {
  readonly roleId: string;
  readonly epoch: number;
  /** Der RSA-Umschlag — `null`, wenn der Betreiber ihn geleert hat (0154). */
  readonly sealedBlob: string | null;
  /** 0154 — derselbe Schlüssel unter dem Schlüssel der Rolle. Ein Dienst von vorher schickt es nicht. */
  readonly sealedHeld?: string | null;
  /** 2026-12-30 — the role holds only the key (`giveKeyAlone`): there is no second envelope to write back for it. */
  readonly alone?: boolean;
}

/**
 * Die Epochenschlüssel, die meine Rollen halten — ausgepackt.
 *
 * <b>Eine Hülle, die nicht aufgeht, beendet nicht den Lauf.</b> Sie wird
 * übergangen, wie im Bund: ein einzelner kaputter Eintrag darf nicht dazu
 * führen, dass ein Bereich aussieht, als hielte man ihn gar nicht.
 */
/**
 * 2026-12-20 — DIE SCHLÜSSEL ZUM ÖFFNEN dieser Epochen: der Schlüssel einer Epoche ändert sich nie, also genügt die Abschrift dieses
 * Geräts, wenn sie alle hat — sonst der Dienst. Zum VERSIEGELN gilt immer der Dienst (`myEpochKeys`): nur er kennt die jüngste.
 */
export async function epochKeysFor(ring: Ring, areaId: string, epochs: readonly number[]): Promise<Map<number, Uint8Array>> {
  const kept = await myEpochKeys(ring, areaId, 'kept').catch(() => null);
  return kept !== null && epochs.every((one) => kept.has(one)) ? kept : myEpochKeys(ring, areaId);
}

export const areaKeysPath = (areaId: string): string => `/workspace/area/${encodeURIComponent(areaId)}/keys`;

export async function myEpochKeys(ring: Ring, areaId: string, from: From = 'service'): Promise<Map<number, Uint8Array>> {
  const { keys } = await callFrom<{ keys: readonly SealedEpoch[] }>(from, areaKeysPath(areaId));

  const out = new Map<number, Uint8Array>();

  // Je Rolle EINMAL auspacken: der RSA-Schlüssel wird sonst je Epoche neu
  // geöffnet, und das ist der teure Teil. 0154: und nur, wenn die zweite Hülle fehlt oder nicht aufgeht.
  const privates = new Map<string, Promise<Uint8Array>>();
  const toHold: HeldWrite[] = [];

  for (const held of keys) {
    if (out.has(held.epoch) || !ring.has(held.roleId)) continue;

    try {
      const wrapPrivate = (): Promise<Uint8Array> => {
        let key = privates.get(held.roleId);
        if (key === undefined) { key = ring.wrapPrivate(held.roleId); privates.set(held.roleId, key); }
        return key;
      };
      const got = await openEnvelope(ring.keyOf(held.roleId), wrapPrivate, epochAad(areaId, held.epoch),
        heldEpochAad(areaId, held.epoch), held.sealedBlob, held.sealedHeld);
      out.set(held.epoch, got.key);
      if (got.held !== null && held.alone !== true) toHold.push({ holderRoleId: held.roleId, keyKind: 'epoch', keyRef: areaId, epoch: held.epoch, sealedHeld: got.held });
    } catch {
      // Nicht für uns, oder beschädigt. Beides ist ein Befund und kein Absturz.
    }
  }

  if (from === 'service') void writeHeld(whoNow(), toHold);
  return out;
}

/* -- Weitergeben ------------------------------------------------------------ */

/**
 * Einem anderen den Schlüssel geben — und das Recht dazu.
 *
 * Beides zusammen, in einem Aufruf. Getrennt entstünde entweder ein Recht ohne
 * Schlüssel („darf, kann nicht") oder ein Schlüssel ohne Recht („kann, darf
 * nicht"), und beides sieht von aussen wie ein Fehler der Plattform aus.
 */
async function grantTo(
  ring: Ring,
  areaId: string,
  epoch: number,
  key: Uint8Array,
  member: Member,
  issuerRoleId: string,
  capability: Capability = 'write',
  send: Send = call
): Promise<void> {
  const wrapped = await wrapKey(fromBase64Url(member.wrapPublicKey), epochAad(areaId, epoch), key);

  await send(`/workspace/area/${encodeURIComponent(areaId)}/grant`, {
    method: 'POST',
    body: JSON.stringify({
      roleId: member.roleId,
      epoch,
      wrappedKey: toBase64Url(wrapped),
      issuerRoleId,
      certificate: await signedCertificate(ring, {
        issuerRoleId, subjectRoleId: member.roleId, areaId, capability
      })
    })
  });
}

/**
 * Eine Rolle in den Bereich aufnehmen — mit JEDEM Schlüssel, den ich halte.
 *
 * <b>Alle Epochen, nicht nur die jetzige.</b> Was unter einer früheren
 * versiegelt wurde, bliebe der neuen Rolle sonst verschlossen, obwohl sie
 * im Bereich steht. Der Dienst nimmt je Epoche eine Zuteilung und ein
 * Zertifikat; bei den meisten Bereichen ist es genau eine.
 *
 * <b>Kein Umweg über den äusseren Bereich.</b> Jeder Bereich hat seine
 * eigenen Rollen; wer innen steht, muss aussen nicht stehen.
 */
export async function joinArea(
  ring: Ring,
  areaId: string,
  role: { readonly id: string; readonly kind: Member['kind']; readonly wrapPublicKey: string },
  issuerRoleId: string,
  capability: 'read' | 'write' | 'admin'
): Promise<void> {
  const keys = await myEpochKeys(ring, areaId);

  if (keys.size === 0) {
    throw new WorkspaceError(t('areas.noKeyToAdd'));
  }

  const member: Member = { roleId: role.id, kind: role.kind, wrapPublicKey: role.wrapPublicKey, capabilities: [] };

  for (const [epoch, key] of [...keys].sort(([a], [b]) => a - b)) {
    await grantTo(ring, areaId, epoch, key, member, issuerRoleId, capability);
  }
}

/**
 * P5 — dasselbe mit einem Schlüssel, der schon in der Hand ist: ein Bereich, der eben (in derselben Anfrage) entsteht,
 * hat beim Dienst noch keine Epoche, die man holen könnte. Eine Epoche, ein Zertifikat.
 */
export const joinAreaWithKey = (
  ring: Ring, areaId: string, epoch: number, key: Uint8Array,
  role: { readonly id: string; readonly kind: Member['kind']; readonly wrapPublicKey: string },
  issuerRoleId: string, capability: 'read' | 'write' | 'admin', send: Send = call
): Promise<void> =>
  grantTo(ring, areaId, epoch, key, { roleId: role.id, kind: role.kind, wrapPublicKey: role.wrapPublicKey, capabilities: [] }, issuerRoleId, capability, send);

/**
 * 2026-12-30 — THE KEY ALONE, for a role of a group that learns with a world of this area: it can open what the service gives out, and the service gives
 * it only the worlds its group has attached (`Library.OrbisGate.cs`). The role becomes no member: no right, no name in the list, no other collection.
 */
export async function giveKeyAlone(ring: Ring, areaId: string, role: { readonly id: string; readonly wrapPublicKey: string }, issuerRoleId: string): Promise<void> {
  const newest = [...await myEpochKeys(ring, areaId)].sort(([a], [b]) => b - a)[0];
  if (newest === undefined) throw new WorkspaceError(t('areas.noKeyToAdd'));
  const [epoch, key] = newest;
  const wrapped = await wrapKey(fromBase64Url(role.wrapPublicKey), epochAad(areaId, epoch), key);
  await call(`/workspace/area/${encodeURIComponent(areaId)}/guest`, {
    method: 'POST', body: JSON.stringify({ roleId: role.id, epoch, wrappedKey: toBase64Url(wrapped), issuerRoleId })
  });
}

/* -- Die Gestalt eines Bereichs (0035) ------------------------------------- */

/**
 * Wie weit der Bereich nach aussen offen steht.
 *
 * <b>Absicht und Schlüssel gehen zusammen hinaus.</b> Lesen von aussen ist
 * keine Erlaubnis, sondern ein SCHLÜSSEL: wer ihn hat, liest. Wer öffnet,
 * schickt ihn deshalb mit; wer schliesst, nimmt ihn zurück.
 *
 * <b>Zurücknehmen macht nichts ungeschehen.</b> Wer den Schlüssel gelesen hat,
 * hat ihn — es endet der Zugriff auf das, was DANACH kommt. Solange es keine
 * Epochenrotation gibt, gilt das ohne Einschränkung, und die Oberfläche sagt es.
 */
export const setPublicLevel = (
  areaId: string, level: PublicLevel, key?: Uint8Array
): Promise<{ areaId: string; publicLevel: PublicLevel }> =>
  call<{ areaId: string; publicLevel: PublicLevel }>(`/workspace/area/${encodeURIComponent(areaId)}/public`, {
    method: 'POST',
    body: JSON.stringify({
      level,
      key: key === undefined ? null : toBase64Url(key)
    })
  }).catch((e: unknown): never => { throw rightsRefusal(e); });

/**
 * Was jemand sieht, der über ein Formular hereinkommt — ausser seinem Eigenen.
 *
 * Das Eigene ist nie die Frage: seine Einsendung gehört ihm. Hier geht es um
 * das Gemeinsame, und es entscheidet der Bereich, nicht das Formular.
 */
export const setSeatLevel = (
  areaId: string, level: SeatLevel
): Promise<{ areaId: string; seatLevel: SeatLevel }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/seat-level`, {
    method: 'POST',
    body: JSON.stringify({ level })
  });

/** 0081 — einen Bereich umbenennen (wer ihn führt). Der Name steht offen da — bei „Napisz do nas" liest ihn die Person mit dem Link. */
export const renameArea = (areaId: string, name: string): Promise<{ areaId: string; name: string }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/name`, { method: 'POST', body: JSON.stringify({ name }) });

/**
 * Eine Rolle wieder hinausnehmen.
 *
 * Nur aus DIESEM Bereich: in einem inneren bleibt sie stehen, denn jeder
 * Bereich hat seine eigenen Rollen. Was die Rolle schon gelesen hat, bleibt
 * bei ihr; `note` sagt das.
 */
export const dropFromArea = (
  areaId: string, roleId: string
): Promise<{ areaId: string; roleId: string; dropped: boolean; note: string }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/drop`, {
    method: 'POST',
    body: JSON.stringify({ roleId })
  });

/* -- 2026-12-06: einen Bereich löschen ------------------------------------------------------------------------------ */

/** Was im Weg steht (`overridable`: geht nur mit ausdrücklicher Zustimmung mit) — `code` wie im Dienst (AreaDeletion.cs). */
export interface AreaDeletionBlocker {
  readonly code: 'personal' | 'conversation' | 'virtualArea' | 'instance' | 'part' | 'children' | 'othersInside' | 'linksInside' | 'childKept' | 'controller' | 'pages' | 'foreignForms' | 'seatEntries' | 'uses' | string;
  readonly detail: unknown;
  readonly overridable: boolean;
}

/** Die Vorschau: darf ich, was ginge mit, was steht im Weg. */
export interface AreaDeletionPlan {
  readonly areaId: string;
  readonly name: string;
  /** 2026-12-23 — die Vorschau nimmt alle Unterbereiche mit (nur, wenn niemand sonst in sie hineinkommt: `othersInside`). */
  readonly withChildren?: boolean;
  readonly mayDelete: boolean;
  /** Eine Baza oder Bibliothek wird anderswo benutzt: löschen nur mit `letGoUses`. */
  readonly needsLetGo: boolean;
  /** 2026-12-24 — in Bereiche darunter führen nur noch Links (`linksInside`): löschen nur mit `letGoLinks`. */
  readonly needsLetGoLinks?: boolean;
  readonly blockers: readonly AreaDeletionBlocker[];
  /** instances, subAreas, members, seats, roles, links, emptiedPages, unboundPages, placedElsewhere, forms, modules, submissions, chats, messages, attachments, calendars, items, tasks, libraries, knowledgeBases, scriptoria, studios, entries, files, answers, sessions */
  readonly counts: Readonly<Record<string, number>>;
  /** Rollen, die es nur für diesen Bereich gab — sie werden Grabsteine. */
  readonly roles: readonly string[];
  readonly emptiedPages: readonly string[];
  readonly unboundPages: readonly string[];
  /** Administratorzy danych mit Heimat hier, die geschlossen werden. */
  readonly controllers: readonly string[];
}

/** Nach dem Löschen eines Bereichs — wer Listen von Bereichen zwischenspeichert, vergisst sie (`detail`: die Kennung). */
export const AREA_DELETED_EVENT = 'recreatio:area-deleted';

/** `withChildren`: die Vorschau für den Bereich MIT allen Unterbereichen (2026-12-23). */
export const loadAreaDeletion = (areaId: string, withChildren = false): Promise<AreaDeletionPlan> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/delete${withChildren ? '?withChildren=1' : ''}`);

/**
 * Den Bereich LÖSCHEN — mit allem, was in ihm liegt, in einer Transaktion des Dienstes. `confirm`: sein Name, getippt.
 * `letGoUses`: auch wenn seine Bazy anderswo benutzt werden. `withChildren`: mit allen Unterbereichen, wenn niemand
 * sonst in sie hineinkommt. `letGoLinks`: auch wenn nur noch Links in sie hineinführen (2026-12-24). Danach vergessen die
 * Listen ihn (`AREA_DELETED_EVENT`).
 */
export async function deleteArea(
  areaId: string, confirm: string, letGoUses = false, withChildren = false, letGoLinks = false
): Promise<{ ok: boolean; removed: Readonly<Record<string, number>> }> {
  const done = await call<{ ok: boolean; removed: Readonly<Record<string, number>> }>(`/workspace/area/${encodeURIComponent(areaId)}/delete`, {
    method: 'POST',
    body: JSON.stringify({ confirm, letGoUses, withChildren, letGoLinks })
  });
  window.dispatchEvent(new CustomEvent(AREA_DELETED_EVENT, { detail: areaId }));
  return done;
}

/**
 * Kennt der Dienst das Löschen noch nicht (ein älterer Stand: die Adresse gibt es nicht — 404 ohne Antwort)? Ein Nein
 * des neuen Dienstes kommt immer mit einer Antwort (`error`, `code`), und „kein Netz" ist etwas anderes.
 */
export const deletionUnknown = (e: unknown): boolean =>
  e instanceof WorkspaceError && !(e instanceof Unreachable) && e.detail === null;
