/**
 * §15 (PEOPLE-AND-GROUPS.md, Phase 1, Teil 1) — EINE ÄNDERUNG AN EINER SEITE, EINEM BAUSTEIN ODER EINEM MENÜ,
 * UNTERSCHRIEBEN.
 *
 * Jeder Aufruf, der etwas davon speichert, geht durch `changeCall`: der Körper wird EINMAL zur Zeichenkette, ihr
 * Abdruck (SHA-256) kommt in den Datensatz, die Wurzel des Kontos unterschreibt, und der Datensatz reist im Kopf
 * `X-Change` mit genau diesem Körper. Der Dienst prüft alles und schreibt es in derselben Transaktion in den Verlauf
 * (`Pages/Changes.cs`).
 *
 * <b>Die kanonische Form ist Feld für Feld `Kernel/ChangeRecord.cs`</b> (Prüfung: `fixtures/change-vectors.json`).
 *
 * <b>Die Rolle fragt der Browser vorher</b> (`GET /workspace/change/role`, für fünf Minuten behalten): sie steht in den
 * Bytes, und nur der Dienst weiß, über welche Rolle dieses Konto hier schreibt. Ist es inzwischen eine andere, sagt er
 * es (409 `change-role`), und es wird einmal neu unterschrieben. Geht das Vorbereiten nicht (kein Konto in diesem Tab,
 * ein Dienst von vorher), geht die Änderung ohne Unterschrift hinaus — der Dienst sagt dann selbst, ob er sie nimmt.
 */

import { forgetOnLeaving } from '../core/leaving';
import { I, NIL, O, S, type Canon } from '../core/canonical';
import { sha256Bytes, signCanonical, toBase64Url } from '../core/crypto';
import { t } from '../core/i18n';
import { call, WorkspaceError } from '../core/session';

export type ChangeAct =
  | 'page-text' | 'page-parts' | 'page-logic' | 'page-look' | 'page-subject' | 'page-seal'
  | 'module-create' | 'module-save' | 'module-remove' | 'menu-save'
  | 'page-bin' | 'page-back'
  /* 0171 — a new personal link: to hand over, or one's own with the account (`seats/ownLink.ts`); an account lets a place go. */
  | 'link-new' | 'link-own' | 'link-letgo'
  /* … and one that somebody else took away comes back (`seats/wayBack.ts`). */
  | 'link-back';

export const CHANGE_HEADER = 'X-Change';

/** Wie sie hinausgeht: Base64URL des JSON im Kopf `X-Change`. */
export interface ChangeProof {
  readonly act: ChangeAct;
  readonly thing: string;
  readonly roleId: string;
  readonly personId: string | null;
  readonly body: string;
  readonly at: number;
  readonly byRoleId: string;
  readonly signature: string;
}

/** Woran — dieselben Zeichenketten wie `Changes.PageThing` usw. (der Pfad, wie der Dienst ihn schreibt). */
export const changeThing = {
  page: (path: string): string => `page:${normal(path)}`,
  menu: (path: string): string => `menu:${normal(path)}`,
  module: (moduleId: string): string => `module:${moduleId.toLowerCase()}`,
  seat: (seatId: string): string => `seat:${seatId.toLowerCase()}`
} as const;

function normal(path: string): string {
  return path.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

/** Die Bytes, die unterschrieben werden — Kennungen klein, wie `Ids.ToText` sie schreibt. */
export const changeValue = (c: {
  act: ChangeAct; thing: string; roleId: string; personId: string | null; body: string; at: number; byRoleId: string;
}): Canon => O({
  act: S(c.act),
  at: I(c.at),
  body: S(c.body),
  byRoleId: S(c.byRoleId.toLowerCase()),
  kind: S('change'),
  personId: c.personId === null ? NIL : S(c.personId.toLowerCase()),
  roleId: S(c.roleId.toLowerCase()),
  thing: S(c.thing),
  v: I(1)
});

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Der Abdruck des Körpers, wie der Dienst ihn über die Bytes rechnet, die ankommen. */
export const bodyHash = async (body: string): Promise<string> => hex(await sha256Bytes(new TextEncoder().encode(body)));

/** Was zum Unterschreiben gebraucht wird — im Browser der Bund, in den Prüfungen etwas, das dasselbe kann. */
export interface ChangeSigner {
  root(): string | null;
  signKey(roleId: string): Promise<Uint8Array>;
}

export async function signChange(
  signer: ChangeSigner, act: ChangeAct, thing: string, roleId: string, personId: string | null, body: string,
  at: number = Math.floor(Date.now() / 1000)
): Promise<ChangeProof> {
  const byRoleId = signer.root();
  if (byRoleId === null) throw new WorkspaceError(t('roles.act.noAccount'));
  const digest = await bodyHash(body);
  const signature = await signCanonical(await signer.signKey(byRoleId),
    changeValue({ act, thing, roleId, personId, body: digest, at, byRoleId }));
  return { act, thing, roleId, personId, body: digest, at, byRoleId, signature: toBase64Url(signature) };
}

export const changeHeader = (proof: ChangeProof): Record<string, string> =>
  ({ [CHANGE_HEADER]: toBase64Url(new TextEncoder().encode(JSON.stringify(proof))) });

/* -- Die Rolle, über die es gilt ----------------------------------------------------------------------------- */

interface Allowed { readonly thing: string; readonly roleId: string; readonly persons: readonly string[] }

const KEEP_MS = 5 * 60 * 1000;
const known = new Map<string, { readonly allowed: Allowed; readonly at: number }>();

async function allowedFor(thing: string, area: string | null | undefined, fresh: boolean): Promise<Allowed | null> {
  const had = known.get(thing);
  if (!fresh && had !== undefined && Date.now() - had.at < KEEP_MS) return had.allowed;
  try {
    const allowed = await call<Allowed>(
      `/workspace/change/role?thing=${encodeURIComponent(thing)}${area ? `&area=${encodeURIComponent(area)}` : ''}`);
    known.set(thing, { allowed, at: Date.now() });
    return allowed;
  } catch {
    known.delete(thing);
    return null;
  }
}

/** Nach dem Speichern weiß es der Dienst ohnehin — und ein Baustein, der eben entstand, hat nun seine eigene Rolle. */
export const forgetChangeRole = (thing: string): void => { known.delete(thing); };

/** The role is known already, and the service would not name it: an account that is out of a place may change nothing there but this one step. */
export interface ChangeAs { readonly roleId: string; readonly personId: string | null }

async function proofFor(
  act: ChangeAct, thing: string, body: string, area: string | null | undefined, given: ChangeSigner | undefined, roleId?: string, as?: ChangeAs
): Promise<ChangeProof | null> {
  try {
    const allowed = as !== undefined ? { thing, roleId: as.roleId, persons: as.personId === null ? [] : [as.personId] } : await allowedFor(thing, area, roleId !== undefined);
    if (allowed === null) return null;
    const signer = given ?? await (await import('./actRing')).ringForActs();
    return await signChange(signer, act, allowed.thing, roleId ?? allowed.roleId, allowed.persons[0] ?? null, body);
  } catch {
    return null;
  }
}

/**
 * Speichern, unterschrieben. Wie `call`, und dazu: woran (`changeThing`) und welche Handlung. `area`: nur beim
 * Anlegen eines Bausteins — der Bereich, in dem er entsteht. `signer`: ein Bund, der schon in der Hand ist (sonst der
 * dieses Tabs).
 */
export async function changeCall<T>(
  thing: string, act: ChangeAct, path: string, init: RequestInit,
  options: { readonly area?: string | null; readonly signer?: ChangeSigner; readonly as?: ChangeAs } = {}
): Promise<T> {
  const body = typeof init.body === 'string' ? init.body : '';
  const first = await proofFor(act, thing, body, options.area, options.signer, undefined, options.as);
  try {
    return await call<T>(path, init, first === null ? {} : changeHeader(first));
  } catch (e) {
    const said = e instanceof WorkspaceError ? (e.detail as { code?: unknown; roleId?: unknown } | null) : null;
    if (said?.code !== 'change-role' || typeof said.roleId !== 'string') throw e;
    const again = await proofFor(act, thing, body, options.area, options.signer, said.roleId);
    if (again === null) throw e;
    return call<T>(path, init, changeHeader(again));
  } finally {
    if (act === 'module-create' || act === 'module-remove') forgetChangeRole(thing);
  }
}

/* -- Der Verlauf ---------------------------------------------------------------------------------------------- */

export interface ChangeEntry {
  readonly seq: number;
  readonly act: ChangeAct | string;
  readonly roleId: string;
  readonly byRoleId: string | null;
  readonly personId: string | null;
  readonly at: string;
}

export interface ChangeHistory {
  readonly thing: string;
  readonly changes: readonly ChangeEntry[];
  /** Wann der Verlauf für diese Art von Dingen begann — `null`: noch nie etwas. */
  readonly began: string | null;
  /** Das Ding gab es schon davor: was davor geändert wurde, steht nirgends. */
  readonly before: boolean;
}

/** Nur für den, der es ändern darf — sonst ein Nein des Dienstes (`null`). */
export async function loadChanges(thing: string): Promise<ChangeHistory | null> {
  try {
    return await call<ChangeHistory>(`/workspace/changes?thing=${encodeURIComponent(thing)}`, { method: 'GET' });
  } catch {
    return null;
  }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  known.clear();
});
