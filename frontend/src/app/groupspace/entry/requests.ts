/**
 * WHO ASKS TO BE LET INTO A DESCRIBED GROUP (0170), for whoever lets people in: the answers, for those who may read them, and letting in.
 *
 * What a person gets is the role the description names, never more: nothing here asks "to read or to write". For an account that is the
 * ordinary way of joining, for a personal link the key of the role sealed for that place. The service checks both.
 */

import { joinArea } from '../../areas/area';
import { areaKeys, roleCard, setMemberName } from '../../chat/chat';
import { seal, toBase64Url } from '../../core/crypto';
import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { call, WorkspaceError } from '../../core/session';
import { shownAnswer, loadFields } from '../../forms/form';
import { openIntakePrivate } from '../../forms/intake';
import { intakeKeyOf } from '../../forms/rewrap';
import { hideSubmission, loadRegistrations, removeSubmission, readAcross, type IntakeKey } from '../../forms/submissions';
import { issuerIn } from '../../links/linkAccess';
import { isNo } from '../../orbis/store/faults';
import { seatOpener, seatRoleAad } from '../../roles/memberRole';
import type { AccountCaller } from '../caller';
import { shownName } from './enter';
import { loadDescription, type Asked } from './model';

interface EntryRow {
  readonly registrationId: string; readonly seatId: string; readonly roleId: string | null; readonly letIn: boolean;
  readonly version: number; readonly askedVersion: number; readonly agreed: boolean; readonly at: string; readonly byOffice: boolean;
  /** Only while a personal link waits, and only for whoever reads the answers. */
  readonly seatKeyForIntake?: string | null;
  /** A whole group: whoever leads it comes in with this entry (`GroupEnters.tsx`). */
  readonly group?: boolean;
  /** How many people lead that group now: they are all in. */
  readonly leading?: number | null;
  /** Its role may do more here than the others; that ends when it is taken out. */
  readonly more?: boolean;
  /** Its leaders have another role that opens this group: they go on reading here after it is taken out. */
  readonly stays?: boolean;
}

export interface EntryPeople {
  readonly areaId: string;
  /** 0: the group has protected parts and nothing is published yet, so nobody enters. */
  readonly version: number;
  readonly asking: 'no' | 'ask' | 'open';
  readonly formId: string | null;
  readonly personAreaId: string | null;
  readonly roles: readonly string[] | null;
  readonly people: readonly EntryRow[];
  /** What members of groups have sent, each with the entry of their group; and the groups that went out lately. */
  readonly through?: {
    readonly entries: readonly { readonly registrationId: string; readonly entryId: string; readonly at: string }[];
    /** `stays`: the group has gone, and its leaders still read here through another role. */
    readonly left: readonly { readonly registrationId: string; readonly at: string; readonly stays?: boolean }[];
    /** Taken back, put aside or over with their group, and the answers are still here. */
    readonly back?: readonly { readonly registrationId: string; readonly at: string }[];
  };
}

/** `null`: a group without a description, or a service from before. */
export const loadEntryPeople = (areaId: string): Promise<EntryPeople | null> =>
  call<EntryPeople>(`/workspace/area/${encodeURIComponent(areaId)}/entry/people`).catch((e: unknown) => { if (isNo(e)) return null; throw e; });

export interface EntryRequest {
  readonly row: EntryRow;
  /** `null`: this account may not read the answers, or one of them does not open. */
  readonly name: string | null;
  /** The name the others would see. */
  readonly shown: string | null;
  readonly answers: readonly { readonly label: string; readonly value: string }[];
}

/**
 * The keys of the parts this account reads. Two envelopes: the one everybody who reads the part opens, and the one of the leading role, which the
 * office of a form lays beside an answer once it was read there. Pass the keys to `readAcross` twice, as `spare` as well: an answer with an
 * envelope of the leading role is still open to whoever only helps to lead.
 */
export async function partKeys(ring: Ring, areaIds: Iterable<string>): Promise<IntakeKey[]> {
  return (await Promise.all([...new Set(areaIds)].map(async (areaId): Promise<IntakeKey[]> => {
    const own = await intakeKeyOf(areaId, ring);
    if (own !== null) return [own];
    const privateKey = await openIntakePrivate(areaId, ring).catch(() => null);
    return privateKey === null ? [] : [{ areaId, privateKey }];
  }))).flat();
}

/** Everybody who waits, longest first, with what they answered. */
export async function entryRequestsOf(caller: AccountCaller, people: EntryPeople): Promise<EntryRequest[]> {
  const waiting = people.people.filter((p) => !p.letIn).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const said = await answersOf(caller, people, waiting.map((row) => row.registrationId));
  return waiting.map((row): EntryRequest => ({ row, ...said(row.registrationId) }));
}

type Said = Omit<EntryRequest, 'row'>;
const SEALED: Said = { name: null, shown: null, answers: [] };

/** What stands in these entries, as far as this account may read it. `all`: also what was put aside or taken back. */
export async function answersOf(caller: AccountCaller, people: EntryPeople, ids: readonly string[], all = false): Promise<(registrationId: string) => Said> {
  if (ids.length === 0 || people.formId === null) return () => SEALED;
  const [{ registrations }, { fields }, { entries }] = await Promise.all([loadRegistrations(people.formId, all), loadFields(people.formId), loadDescription(people.areaId)]);
  const areaOf = new Map(fields.map((f) => [f.fieldId, f.areaId]));
  const keys = await partKeys(caller.me.ring, areaOf.values());
  const found = new Map(await Promise.all([...new Set(ids.map((id) => id.toLowerCase()))].map(async (id): Promise<[string, Said]> => {
    const sent = registrations.find((r) => r.registrationId.toLowerCase() === id);
    const values = sent === undefined ? new Map<string, string>() : (await readAcross(sent, keys, areaOf, keys)).values;
    return [id, wordsOf(entries, values)];
  })));
  return (id) => found.get(id.toLowerCase()) ?? SEALED;
}

/** Pure: the name, of the person or of the group, and the other answers in the order of the description. */
export function wordsOf(entries: readonly Asked[], values: ReadonlyMap<string, string>): Said {
  const answers = Object.fromEntries([...values].map(([id, value]) => [id.toLowerCase(), value]));
  const lower = entries.map((e) => ({ ...e, id: e.id.toLowerCase() }));
  const group = lower.some((e) => e.about === 'name' && answers[e.id] !== undefined);
  const all = lower.filter((e) => ((e.about ?? null) !== null) === group);
  const names = ['given_name', 'surname', 'nickname'];
  return {
    name: shownName(all.map((e) => ({ ...e, shown: true })), answers), shown: shownName(all, answers),
    answers: all.flatMap((e) => {
      const value = names.includes(e.identity) || e.about === 'name' ? '' : shownAnswer(e.kind, answers[e.id] ?? '');
      return value === '' ? [] : [{ label: e.label, value }];
    })
  };
}

/** The roles of the description this account can hand on. */
export const givable = (caller: AccountCaller, people: EntryPeople): readonly string[] => (people.roles ?? []).filter((id) => caller.me.ring.has(id));

export async function letInByEntry(caller: AccountCaller, people: EntryPeople, request: EntryRequest, roleId: string | null): Promise<void> {
  const { areaId, me: { ring } } = caller;
  const { row } = request;
  const issuer = await issuerIn(ring, areaId);
  if (issuer === null) throw new WorkspaceError(t('groupHome.lead.cannot'));

  if (row.roleId === null) {
    const seatKey = people.personAreaId === null || row.seatKeyForIntake == null ? null
      : await seatOpener(ring)({ seatId: row.seatId, areaId: people.personAreaId, epoch: 0, origin: 'self', seatKeyForIntake: row.seatKeyForIntake, seatKeyForArea: null });
    if (seatKey === null || roleId === null) throw new WorkspaceError(t('groupHome.lead.cannot'));
    await call(`/workspace/area/${encodeURIComponent(areaId)}/entry/let-in`, {
      method: 'POST', body: JSON.stringify({ registrationId: row.registrationId, byRoleId: issuer, roleId, roleKeySealed: toBase64Url(await seal(seatKey, seatRoleAad(row.seatId, roleId), ring.keyOf(roleId))) })
    });
    return;
  }

  const card = await roleCard(row.roleId);
  const person = { id: card.roleId, kind: card.kind, wrapPublicKey: card.wrapPublicKey };
  /* An account takes a role itself, with its own signature (that is what a link is for). Let in here, it gets the group, to read and talk. */
  await joinArea(ring, areaId, person, issuer, 'read');
  /* Only after their own yes; the service refuses it otherwise. */
  if (row.agreed && request.shown !== null) await setMemberName(areaId, await areaKeys(ring, areaId, true), card.roleId, request.shown, issuer).catch(() => undefined);
}

/** Not let in. The request is gone, and with it the way in that it held open. */
export const putEntryAside = (request: Pick<EntryRequest, 'row'>): Promise<unknown> => hideSubmission(request.row.registrationId, true);

/** Answers nobody stands behind any more: gone for good. */
export const deleteAnswers = (registrationId: string): Promise<unknown> => removeSubmission(registrationId);
