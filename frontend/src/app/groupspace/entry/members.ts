/**
 * WHO IS IN A DESCRIBED GROUP, as far as the others may see it (0170): whoever agreed, whoever leads and wrote their name down, and oneself.
 * Everybody else is only part of a number. The service decides who is in this list (`Entry.Agree.cs`); here the names are opened.
 *
 * What somebody shows besides their name is written by their own browser, together with the words of the questions, under the key of the
 * group (`mine.ts`): the answers themselves stay in the protected parts.
 */

import { openNames } from '../../chat/chat';
import { aad, Field, fromBase64Url, openText } from '../../core/crypto';
import { openWith, seatNameAad } from '../../core/names';
import { call } from '../../core/session';
import { isNo } from '../../orbis/store/faults';
import type { Caller } from '../caller';

interface MemberRow {
  readonly registrationId: string | null; readonly seatId: string | null; readonly roleId: string | null;
  readonly me: boolean; readonly agreed: boolean; readonly leads: boolean; readonly group?: boolean; readonly people?: number | null;
  readonly nameSealed: string | null; readonly nameEpoch: number | null; readonly shownSealed: string | null; readonly shownEpoch: number | null;
}

export interface ShownAnswer { readonly id: string; readonly label: string; readonly value: string }

export interface SeenMember {
  /** The person or the personal link, in small letters: the same key as in the other lists of names. */
  readonly key: string;
  /** `null`: it is not written down, or this browser does not open it. */
  readonly name: string | null;
  readonly me: boolean;
  readonly leads: boolean;
  /** Not a person but a whole group that belongs here (`GroupsPage`). */
  readonly group: boolean;
  /** Of a group: how many of the people that are counted it stands for. */
  readonly people: number;
  readonly shown: readonly ShownAnswer[];
}

export const shownAad = (registrationId: string) => aad('group_person', 'shown', registrationId, Field.EventAnswer, 1);

/** What a browser wrote down for the others — nothing of it is trusted to have a certain form. */
export function readShown(text: string): ShownAnswer[] {
  try {
    const value: unknown = JSON.parse(text);
    const list = value !== null && typeof value === 'object' ? (value as { shown?: unknown }).shown : null;
    return !Array.isArray(list) ? [] : list.flatMap((one: unknown) => {
      const { id, label, value: said } = (one ?? {}) as Partial<Record<keyof ShownAnswer, unknown>>;
      return typeof id === 'string' && typeof label === 'string' && typeof said === 'string' && said !== '' ? [{ id, label: label.slice(0, 200), value: said.slice(0, 1000) }] : [];
    }).slice(0, 60);
  } catch { return []; }
}

/**
 * `null`: the group has no description, or the service is from before. `total`: everybody who belongs to it, named or not. `leadersNamed`:
 * everybody who leads it wrote their name down; `nameFor`: the person of this account who leads it and has not.
 */
export async function entryMembers(caller: Caller): Promise<{ readonly people: readonly SeenMember[]; readonly total: number; readonly leadersNamed: boolean; readonly nameFor: string | null } | null> {
  const { areaId } = caller;
  const path = caller.kind === 'seat' ? `/seat/${encodeURIComponent(caller.token)}/entry/${encodeURIComponent(areaId)}/members` : `/area/${encodeURIComponent(areaId)}/entry/members`;
  let found: { readonly people: readonly MemberRow[]; readonly total: number; readonly leadersNamed: boolean; readonly nameFor: string | null };
  try { found = await call(path); } catch (e) { if (isNo(e)) return null; throw e; }

  const epochs = new Set(found.people.flatMap((p) => [p.nameEpoch, p.shownEpoch]).filter((e): e is number => e !== null));
  const keys = new Map<number, Uint8Array>();
  for (const epoch of epochs) { const key = await caller.key(areaId, epoch); if (key !== undefined) keys.set(epoch, key); }

  const people = await Promise.all(found.people.map(async (p): Promise<SeenMember> => {
    let name: string | null = null;
    if (p.nameSealed !== null && p.nameEpoch !== null) {
      const key = keys.get(p.nameEpoch);
      if (p.roleId !== null) name = [...(await openNames(keys, areaId, [{ roleId: p.roleId, epoch: p.nameEpoch, nameSealed: p.nameSealed }])).values()][0] ?? null;
      else if (p.seatId !== null && key !== undefined) name = await openWith(key, seatNameAad(p.seatId), p.nameSealed);
    }
    const key = p.shownEpoch === null ? undefined : keys.get(p.shownEpoch);
    const text = p.shownSealed === null || p.registrationId === null || key === undefined ? null
      : await openText(key, shownAad(p.registrationId), fromBase64Url(p.shownSealed)).catch(() => null);
    return { key: (p.roleId ?? p.seatId ?? '').toLowerCase(), name, me: p.me, leads: p.leads, group: p.group === true, people: p.group === true ? p.people ?? 0 : 1, shown: text === null ? [] : readShown(text) };
  }));
  return { people, total: found.total, leadersNamed: found.leadersNamed, nameFor: found.nameFor };
}
