/**
 * Die Angaben eines Menschen — und wie EINE davon herausgeht.
 *
 * <b>Das Einzige auf dieser Plattform, was einem MENSCHEN gehört und keinem
 * Bereich.</b> Sie liegen an seiner Rolle, einzeln versiegelt unter seinem
 * Rollenschlüssel. Keine Pfarrei, keine Schule und kein Verein besitzt sie.
 *
 * <b>Freigeben heisst: neu versiegeln, unter dem Schlüssel des Empfängers.</b>
 * Nicht verweisen — ein Verweis hiesse, dass der Bereich beim Lesen an den
 * Schlüssel des Menschen müsste, und dann wäre die Freigabe ein Versprechen
 * statt einer Massnahme.
 *
 * <b>Jedes Feld ein eigenes Etikett.</b> Trügen zwei dasselbe, ginge der
 * Geheimtext der Telefonnummer am Platz des Geburtstags auf — und eine Freigabe
 * wäre nicht mehr die Freigabe EINER Angabe.
 */

import { myEpochKeys } from '../areas/area';
import { aad, Field, fromBase64Url, openText, sealText, toBase64Url, type FieldName } from '../core/crypto';
import { callFrom, type From } from '../core/copies';
import type { Ring } from '../core/keys';
import { call, WorkspaceError } from '../core/session';
import { personAct } from '../roles/actRing';
import { t, texts } from '../core/i18n';

/** Dieselben sieben wie `ck_person_value_field` und `Person.Fields`. */
export const PERSON_FIELDS =
  ['given_name', 'surname', 'phone', 'born', 'address', 'email', 'nickname'] as const;
export type PersonField = (typeof PERSON_FIELDS)[number];

export const FIELD_LABEL: Record<PersonField, string> = texts({
  given_name: 'account.field.given_name',
  surname: 'account.field.surname',
  phone: 'account.field.phone',
  born: 'account.field.born',
  address: 'account.field.address',
  email: 'account.field.email',
  nickname: 'account.field.nickname'
});

/**
 * Die Zuordnung Spaltenname → Etikett.
 *
 * Zwei Namensordnungen für dieselbe Angabe: `app.person_value.field` heisst
 * `given_name`, das Etikett im Kernel heisst auch so — aber `phone` heisst dort
 * `person_phone`. Diese Tabelle ist die einzige Stelle, an der beide
 * zusammenkommen; sie zu umgehen hiesse, sie an einer zweiten Stelle zu raten.
 */
const LABELS: Record<PersonField, FieldName> = {
  given_name: Field.PersonGivenName,
  surname: Field.PersonSurname,
  phone: Field.PersonPhone,
  born: Field.PersonBorn,
  address: Field.PersonAddress,
  email: Field.PersonEmail,
  nickname: Field.PersonNickname
};

/*
 * Das ORIGINAL und die ABSCHRIFT tragen verschiedene Objektarten.
 *
 * Sonst liesse sich eine freigegebene Abschrift an den Platz des Originals
 * schieben: beide nennen dieselbe Rolle und dasselbe Feld, und die Hülle ginge
 * auf. Ein Wort Unterschied schliesst das aus.
 */
export const valueAad = (roleId: string, field: PersonField) =>
  aad('person', 'value', roleId, LABELS[field], 1);

const releaseAad = (roleId: string, field: PersonField) =>
  aad('person', 'release', roleId, LABELS[field], 1);

/* -- Lesen ------------------------------------------------------------------ */

interface SealedValue {
  readonly field: PersonField;
  readonly sealed: string;
  readonly updatedAt: string;
}

export interface Release {
  readonly field: PersonField;
  readonly areaId: string;
  readonly areaName: string;
  readonly epoch: number;
  readonly releasedAt: string;
  /** S4 (Phase 0) — liegt sie unter einem JAWNEN Schlüssel (jeder kann sie lesen)? Ein Dienst von vorher schickt es nicht. */
  readonly underPublicKey?: boolean;
}

interface Mine {
  readonly roleId: string;
  readonly values: readonly SealedValue[];
  readonly releases: readonly Release[];
}

export const loadPerson = (roleId: string, from: From = 'service'): Promise<Mine> =>
  callFrom(from, `/workspace/person/${encodeURIComponent(roleId)}/values`);

/**
 * Die eigenen Angaben aufmachen.
 *
 * Eine Hülle, die nicht aufgeht, wird übergangen: ein beschädigtes Feld darf
 * nicht die übrigen verstecken.
 */
export async function openMine(
  roleId: string, ring: Ring, values: readonly SealedValue[]
): Promise<Map<PersonField, string>> {
  const key = ring.keyOf(roleId);
  const out = new Map<PersonField, string>();

  for (const one of values) {
    try {
      out.set(one.field, await openText(key, valueAad(roleId, one.field), fromBase64Url(one.sealed)));
    } catch {
      // Nicht lesbar — aber die anderen schon.
    }
  }

  return out;
}

/* -- Schreiben -------------------------------------------------------------- */

/** Wohin die Berichtigung ging — und wohin nicht. */
interface Refreshed {
  /** Bereiche, deren Abschrift jetzt wieder stimmt. */
  readonly refreshed: readonly string[];

  /** Bereiche, an die man nicht herankam. Namen, damit man es dem Menschen sagen kann. */
  readonly couldNot: readonly string[];
}

/** Was der Dienst zur Änderung sagt: wo diese Angabe schon liegt. */
interface Stale {
  readonly areaId: string;
  readonly areaName: string;
  readonly epoch: number;
}

/**
 * Eine Angabe setzen — und die Abschriften nachziehen.
 *
 * <b>Wer seine Nummer ändert, meint seine Nummer.</b> Nicht „meine Nummer hier
 * und die alte überall sonst". Die Angabe liegt an der Rolle des Menschen, und
 * jeder Bereich, dem er sie einmal gegeben hat, hält eine eigene Hülle davon.
 * Ohne diesen Schritt bliebe in jedem einzelnen davon der alte Stand stehen —
 * und niemand sähe es ihm an.
 *
 * <b>Der Dienst kann das nicht.</b> Eine Abschrift liegt unter dem
 * Epochenschlüssel eines Bereichs; er hat keinen. Er sagt nur, WELCHE Bereiche
 * betroffen sind — neu versiegelt wird hier, im Browser dessen, dem die Angabe
 * gehört.
 *
 * <b>Das gibt nichts Neues heraus.</b> Berichtigt wird nur, wo die Angabe schon
 * liegt. Ein Bereich, der sie nie bekommen hat, bekommt sie auch jetzt nicht;
 * dafür bleibt es bei `releaseValue`.
 *
 * <b>Zwei Wege an den Schlüssel, und der eigene zuerst.</b> Wer im Bereich
 * steht, hält den Epochenschlüssel selbst. Wer nur einmal etwas in ein
 * öffentliches Formular geschrieben hat, hält ihn nicht — dann der
 * offengelegte. Gibt es beides nicht, bleibt diese eine Abschrift alt, und das
 * wird BERICHTET statt verschwiegen: eine stumme Lücke wäre schlimmer als eine
 * genannte.
 */
export async function setValue(
  roleId: string, ring: Ring, field: PersonField, value: string
): Promise<Refreshed> {
  const text = value.trim();
  const sealed = await sealText(ring.keyOf(roleId), valueAad(roleId, field), text);

  const said = await call<{ stale?: readonly Stale[] }>(
    `/workspace/person/${encodeURIComponent(roleId)}/value`,
    { method: 'POST', body: JSON.stringify({ field, sealed: toBase64Url(sealed) }) });

  const refreshed: string[] = [];
  const couldNot: string[] = [];

  for (const where of said.stale ?? []) {
    try {
      await releaseValue(roleId, field, text, {
        areaId: where.areaId, areaKey: await epochKeyOf(ring, where), epoch: where.epoch
      });

      refreshed.push(where.areaName);
    } catch {
      /* Kein Schlüssel, oder der Bereich nimmt gerade nichts an. Die übrigen
         sind trotzdem berichtigt — und der Name steht in der Meldung. */
      couldNot.push(where.areaName);
    }
  }

  return { refreshed, couldNot };
}

/**
 * Der eigene Epochenschlüssel — und KEIN anderer.
 *
 * S4 (Phase 0): vorher ging es hier auf den offengelegten Schlüssel des Bereichs zurück. Was darunter liegt, liest
 * jeder; eine Telefonnummer wäre damit veröffentlicht, nicht berichtigt. Der Dienst lehnt das jetzt auch ab.
 */
async function epochKeyOf(ring: Ring, where: Stale): Promise<Uint8Array> {
  const held = (await myEpochKeys(ring, where.areaId)).get(where.epoch);
  if (held !== undefined) return held;
  throw new WorkspaceError(t('account.card.noAreaKey'));
}

/** Löschen — mitsamt allen Freigaben, denn sie hängen daran. */
export async function forgetValue(
  roleId: string, field: PersonField
): Promise<{ forgotten: boolean; withdrawn: number }> {
  /* A9 — eine geteilte Rolle: unterschrieben von dem, der sie führt (die eigene Person braucht es nicht). */
  const act = await personAct(roleId, 'person-forget', `forget:${field}`);
  return call(`/workspace/person/${encodeURIComponent(roleId)}/forget`, {
    method: 'POST',
    body: JSON.stringify({ field, act })
  });
}

/* -- Freigeben -------------------------------------------------------------- */

/**
 * EINE Angabe an EINEN Bereich.
 *
 * Der Wert wird hier neu versiegelt — unter dem Epochenschlüssel des
 * Empfängers. Wer eine Telefonnummer bekommen soll, bekommt genau die und nicht
 * den Geburtstag dazu.
 */
export async function releaseValue(
  roleId: string, field: PersonField, value: string,
  to: { areaId: string; areaKey: Uint8Array; epoch: number }
): Promise<void> {
  const sealed = await sealText(to.areaKey, releaseAad(roleId, field), value.trim());
  const act = await personAct(roleId, 'person-release', `release:${field}:${to.areaId.toLowerCase()}:${to.epoch}`);

  await call(`/workspace/person/${encodeURIComponent(roleId)}/release`, {
    method: 'POST',
    body: JSON.stringify({
      field, areaId: to.areaId, epoch: to.epoch, sealed: toBase64Url(sealed), act
    })
  });
}

/**
 * Zurücknehmen.
 *
 * Die Zeile fällt. Was jemand gelesen hat, hat er gelesen — der Dienst sagt das
 * selbst mit, und die Oberfläche gibt es weiter, statt mehr zu versprechen, als
 * die Sache hergibt.
 */
export async function withdrawValue(
  roleId: string, field: PersonField, areaId: string
): Promise<{ withdrawn: boolean; note: string }> {
  const act = await personAct(roleId, 'person-withdraw', `withdraw:${field}:${areaId.toLowerCase()}`);
  return call(`/workspace/person/${encodeURIComponent(roleId)}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({ field, areaId, act })
  });
}

/* -- Was ein Bereich bekommen hat ------------------------------------------- */

export interface Given {
  readonly roleId: string;
  readonly field: PersonField;
  readonly epoch: number;
  readonly sealed: string;
  readonly releasedAt: string;
}

export const loadGiven = (areaId: string): Promise<{ given: readonly Given[] }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/people`);

/** Und aufmachen — mit dem Epochenschlüssel des Bereichs. */
export async function openGiven(
  given: readonly Given[], areaKey: Uint8Array
): Promise<Map<string, Map<PersonField, string>>> {
  const out = new Map<string, Map<PersonField, string>>();

  for (const one of given) {
    try {
      const text = await openText(
        areaKey, releaseAad(one.roleId, one.field), fromBase64Url(one.sealed));

      const row = out.get(one.roleId) ?? new Map<PersonField, string>();
      row.set(one.field, text);
      out.set(one.roleId, row);
    } catch {
      // Aus einer anderen Epoche, oder beschädigt. Die übrigen bleiben lesbar.
    }
  }

  return out;
}
