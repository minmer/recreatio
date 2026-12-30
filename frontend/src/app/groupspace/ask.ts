/**
 * 2026-12-29 (documentation/recreatio/DECISIONS.md R2) — ASKING TO BE LET INTO A GROUP, and letting in.
 *
 * Whoever leads the group opens the asking once. That makes an ordinary form of the group (a name, a message) which the group remembers
 * under `ASK_KEY`; the service then says at `/area/<id>/ask` how to ask, never what the group is called. A request is an entry of that
 * form, sealed for the intake of the group and carried by the person of the account. Letting in is the way of joining that exists: a
 * certificate for this person, signed by the leader. Nothing here gives a right by itself.
 */

import { issuerIn } from '../links/linkAccess';
import { joinAreaWithKey, loadMembers, myEpochKeys } from '../areas/area';
import { loadImportKeys, loadProfile, saveImportKeys } from '../areas/profile';
import { areaKeys, areaKeysFor, loadAreaNames, newestKey, openNames, roleCard, setMemberName } from '../chat/chat';
import { fromBase64Url, KEY_SIZE, sealText, toBase64Url, wrapKey } from '../core/crypto';
import { t } from '../core/i18n';
import { newId } from '../core/ids';
import type { Me } from '../core/me';
import { call, WorkspaceError } from '../core/session';
import { addField, loadFields, valueAad } from '../forms/form';
import { createIntake, loadPublicIntake, openIntakePrivate, type Controller } from '../forms/intake';
import { hideSubmission, loadRegistrations, openSubmission } from '../forms/submissions';
import { createModule, loadModules, updateModule } from '../modules/module';
import { isNo } from '../orbis/store/faults';
import { ASK_KEY } from './askKey';
import type { AccountCaller } from './caller';

/* -- The one who asks --------------------------------------------------------------------------------- */

export interface Ask {
  readonly areaId: string;
  readonly publicKey: string;
  readonly fields: readonly { readonly fieldId: string; readonly kind: string; readonly isRequired: boolean }[];
  readonly controller: Controller;
  /** What became of my own request: it waits, or it was put aside. */
  readonly mine: 'waiting' | 'closed' | null;
}

/** `null`: this address takes no requests, or there is nothing at it; the service does not tell the two apart. */
export const loadAsk = (areaId: string): Promise<Ask | null> =>
  call<Ask>(`/area/${encodeURIComponent(areaId)}/ask`).catch((e: unknown) => { if (isNo(e)) return null; throw e; });

export const NAME_MAX = 120;
export const MESSAGE_MAX = 1000;

/** Pure up to the keys — the values of a request: the name in the one line, the message in the first text. */
export async function askValues(ask: Pick<Ask, 'fields' | 'publicKey'>, name: string, message: string): Promise<{ fieldId: string; sealed: string; wrappedKey: string; seatKeySealed: null }[]> {
  const publicKey = fromBase64Url(ask.publicKey);
  const line = ask.fields.find((f) => f.kind === 'line');
  const text = ask.fields.find((f) => f.kind === 'text');
  const said = [[line?.fieldId, name.trim().slice(0, NAME_MAX)], [text?.fieldId, message.trim().slice(0, MESSAGE_MAX)]] as const;
  return Promise.all(said.flatMap(([fieldId, value]) => (fieldId === undefined || value === '' ? [] : [{ fieldId, value }])).map(async ({ fieldId, value }) => {
    const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
    const label = valueAad(fieldId);
    return { fieldId, sealed: toBase64Url(await sealText(key, label, value)), wrappedKey: toBase64Url(await wrapKey(publicKey, label, key)), seatKeySealed: null };
  }));
}

export async function sendAsk(ask: Ask, me: Pick<Me, 'person'>, name: string, message: string): Promise<void> {
  await call(`/area/${encodeURIComponent(ask.areaId)}/ask`, {
    method: 'POST', body: JSON.stringify({ roleId: me.person.id, values: await askValues(ask, name, message) })
  });
}

/* -- The one who leads ------------------------------------------------------------------------------------- */

export interface Asking { readonly formId: string | null; readonly open: boolean; /** The form is there, and this account cannot reach it: no second one is made. */ readonly lost?: boolean; /** Somebody answers for the data of this group. */ readonly controller: boolean }

export async function askingOf(areaId: string): Promise<Asking> {
  const [keys, profile] = await Promise.all([loadImportKeys(areaId), loadProfile(areaId)]);
  const formId = keys.keys.find((k) => k.kind === 'form' && k.key === ASK_KEY)?.refId ?? null;
  const controller = profile.controller !== null;
  if (formId === null) return { formId: null, open: false, controller };
  const row = (await loadModules()).modules.find((m) => m.moduleId.toLowerCase() === formId.toLowerCase());
  if (row !== undefined) return { formId, open: !row.closed, controller };
  /* Not in the list: deleted, or it lies where this account does not look (moved to another group). Only the service knows. */
  const gone = await loadFields(formId).then(() => false, (e: unknown) => { if (isNo(e)) return (e as { status?: number }).status !== 403; throw e; });
  return gone ? { formId: null, open: false, controller } : { formId, open: false, lost: true, controller };
}

/** Open the asking: the same form again if there is one, else a new one with its two questions. */
export async function openAsking(caller: Pick<AccountCaller, 'areaId'> & { readonly me: Pick<Me, 'ring'> }, shown: Asking): Promise<void> {
  const { areaId, me: { ring } } = caller;
  /* Somebody else who leads may have opened it since this was shown. */
  const asking = shown.formId === null ? await askingOf(areaId) : shown;
  if (asking.lost === true) throw new WorkspaceError(t('groupHome.lead.askLost'));
  if (asking.formId !== null) { await updateModule(asking.formId, { closed: false }); return; }

  const issuer = await issuerIn(ring, areaId);
  const newest = newestKey(await myEpochKeys(ring, areaId));
  if (issuer === null || newest === null) throw new WorkspaceError(t('groupHome.lead.cannot'));
  if (await loadPublicIntake(areaId).then(() => false, (e: unknown) => { if (isNo(e)) return true; throw e; })) await createIntake(ring, areaId, issuer);

  const formId = newId();
  await createModule(formId, 'form', t('groupHome.lead.formName'), areaId, 'person');
  const under = { areaId, areaKey: newest.key, epoch: newest.epoch };
  await addField(formId, { ...under, kind: 'line', position: 0, label: t('groupHome.ask.name'), isRequired: true });
  await addField(formId, { ...under, kind: 'text', position: 1, label: t('groupHome.ask.message') });
  /* Last: before this the form is not an entrance. */
  await saveImportKeys(areaId, [{ kind: 'form', key: ASK_KEY, refId: formId, refText: null }]);
}

export const closeAsking = async (asking: Asking): Promise<void> => { if (asking.formId !== null) await updateModule(asking.formId, { closed: true }); };

export interface Request {
  readonly registrationId: string;
  readonly roleId: string;
  /** `null`: this browser does not hold the key to the answers of this group. */
  readonly name: string | null;
  readonly message: string | null;
  /** What this person is called in the group already (somebody here through a link, say): that name is theirs, the typed one is a claim. */
  readonly known: string | null;
  readonly at: string;
}

export async function requestsOf(caller: AccountCaller, formId: string): Promise<Request[]> {
  const waiting = (await loadRegistrations(formId)).registrations.filter((r) => !r.hidden && r.withdrawnAt === null && r.roleId != null);
  if (waiting.length === 0) return [];
  const [key, { fields }, names] = await Promise.all([openIntakePrivate(caller.areaId, caller.me.ring), loadFields(formId), knownNames(caller).catch(() => new Map<string, string>())]);
  const kind = new Map(fields.map((f) => [f.fieldId, f.kind as string]));
  return Promise.all(waiting.map(async (r): Promise<Request> => {
    const values = key === null ? new Map<string, string>() : await openSubmission(r, key).catch(() => new Map<string, string>());
    const of = (k: string) => [...values].find(([id]) => kind.get(id) === k)?.[1] ?? null;
    return { registrationId: r.registrationId, roleId: r.roleId!, name: of('line'), message: of('text'), known: names.get(r.roleId!.toLowerCase()) ?? null, at: r.submittedAt };
  }));
}

async function knownNames(caller: AccountCaller): Promise<Map<string, string>> {
  const { names } = await loadAreaNames(caller.areaId);
  const opened = await openNames(await areaKeysFor(caller.me.ring, caller.areaId, names.map((n) => n.epoch)), caller.areaId, names);
  return new Map([...opened].map(([id, name]) => [id.toLowerCase(), name]));
}

const taken = (e: unknown): boolean => (e as { status?: number } | null)?.status === 409;

/**
 * Let one person in, by name. The request goes out of the way last: if anything before fails, it still waits. `already`: somebody else let
 * them in meanwhile; then nothing is changed but the request.
 */
export async function letIn(caller: AccountCaller, request: Request, level: 'read' | 'write'): Promise<'in' | 'already'> {
  const { areaId, me: { ring } } = caller;
  const [card, issuer] = await Promise.all([roleCard(request.roleId), issuerIn(ring, areaId)]);
  if (issuer === null || card.kind !== 'person') throw new WorkspaceError(t('groupHome.lead.cannot'));
  const keys = await myEpochKeys(ring, areaId);
  if (keys.size === 0) throw new WorkspaceError(t('groupHome.lead.cannot'));
  const person = { id: card.roleId, kind: card.kind, wrapPublicKey: card.wrapPublicKey };
  let given = 0;
  for (const [epoch, key] of [...keys].sort(([a], [b]) => a - b)) {
    /* 409: they hold the key of this epoch (let in by somebody else meanwhile). Another one may still be missing. */
    await joinAreaWithKey(ring, areaId, epoch, key, person, issuer, level).then(() => { given += 1; }, (e: unknown) => { if (!taken(e)) throw e; });
  }
  if (given === 0 && !(await loadMembers(areaId)).members.some((m) => m.roleId.toLowerCase() === card.roleId.toLowerCase() && m.capabilities.length > 0)) {
    throw new WorkspaceError(t('groupHome.lead.keyWithoutRight'));
  }
  /* The name they gave, so that the group does not see a stranger. Only where there is none: nobody is renamed by a request. */
  const named = (await loadAreaNames(areaId).catch(() => null))?.names.some((n) => n.roleId.toLowerCase() === card.roleId.toLowerCase()) ?? true;
  if (request.name !== null && !named) await setMemberName(areaId, await areaKeys(ring, areaId, true), card.roleId, request.name, issuer).catch(() => undefined);
  await hideSubmission(request.registrationId, true);
  return given === 0 ? 'already' : 'in';
}

export const putAside = (request: Pick<Request, 'registrationId'>): Promise<unknown> => hideSubmission(request.registrationId, true);
