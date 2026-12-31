/**
 * ONE'S OWN ANSWERS IN A GROUP (0170), for the person themselves: reading them, correcting them, answering what is new, and writing down for
 * the others what one allowed them to see. Nobody else's browser can do any of this: the answers open with the key of one's own place.
 */

import { areaKeys, newestKey } from '../../chat/chat';
import { fromBase64Url, open, openText, sealText, toBase64Url, unwrapKey } from '../../core/crypto';
import { call } from '../../core/session';
import { shownAnswer, valueAad } from '../../forms/form';
import { seatAad } from '../../seats/seat';
import type { Caller } from '../caller';
import { at, isName, post, sealedValues, shownName, writeName, type Answers, type Self } from './enter';
import { readShown, shownAad, type ShownAnswer } from './members';
import type { Allowed, Asked, Entrance } from './model';

/** What has come since somebody was asked, or told, last (`Entry.NewsOf`). */
export interface News {
  readonly added: readonly string[]; readonly shown: readonly string[]; readonly purpose: readonly string[];
  /** Its spelling was corrected; `before`: the words from before. */
  readonly wording: readonly { readonly id: string; readonly before: string }[];
  /** Its help, the words of a permission, or the answers to choose from. */
  readonly details: readonly string[];
  readonly required: readonly string[];
  /** Kept longer than was said. */
  readonly until: readonly string[];
  /** Somebody else is responsible for the data, or they changed their details. */
  readonly controller: boolean;
}

export interface MyEntry {
  readonly registrationId: string; readonly seatId: string; readonly roleId: string | null; readonly letIn: boolean;
  readonly version: number; readonly askedVersion: number; readonly agreed: boolean;
  readonly seatKeySealed: string | null;
  readonly values: readonly { readonly fieldId: string; readonly sealed: string; readonly seatKeySealed: string | null }[];
  /** Deleted by an administrator because it is not needed any more. */
  readonly cleared: readonly string[];
  /** What the version this person said yes to had shown, in its words: nothing more, and under no other words, is ever written down for the others. */
  readonly allowed: readonly Allowed[];
  readonly shownSealed: string | null; readonly shownEpoch: number | null;
  /** What has come since this person was asked last. */
  readonly news: News;
  /** Answers to questions that are not asked any more. */
  readonly older: readonly { readonly id: string; readonly label: string; readonly kind: string; readonly identity: string; readonly kept: string }[];
}

export interface Mine { readonly version: number; readonly notes: boolean; readonly entries: readonly MyEntry[] }

export const loadMine = (self: Self, areaId: string): Promise<Mine> => call(`${at(self, areaId)}/mine`);

/** The key of one's own place: a link holds it, an account opens it with the key of its person. */
export async function placeKey(caller: Caller, entry: Pick<MyEntry, 'seatId' | 'roleId' | 'seatKeySealed'>): Promise<Uint8Array | null> {
  if (caller.kind === 'seat') return caller.seatKey;
  if (caller.kind !== 'account' || entry.roleId === null || entry.seatKeySealed === null) return null;
  return unwrapKey(await caller.me.ring.wrapPrivate(entry.roleId), seatAad(entry.seatId), fromBase64Url(entry.seatKeySealed));
}

/** One's own answers. What does not open is simply not there. */
export async function openMine(entry: Pick<MyEntry, 'values'>, key: Uint8Array): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const v of entry.values) {
    if (v.seatKeySealed === null) continue;
    try {
      const label = valueAad(v.fieldId);
      out.set(v.fieldId, await openText(await open(key, label, fromBase64Url(v.seatKeySealed)), label, fromBase64Url(v.sealed)));
    } catch { /* sealed for somebody else */ }
  }
  return out;
}

/** Is there anything this person has to decide or to answer? */
export const asksSomething = ({ news }: Pick<MyEntry, 'news'>): boolean => news.added.length + news.shown.length + news.required.length > 0;

/** Is there anything this person has not been told yet? */
export const somethingNew = (m: Pick<MyEntry, 'news'>): boolean =>
  asksSomething(m) || m.news.purpose.length + m.news.wording.length + m.news.details.length + m.news.until.length > 0 || m.news.controller;

/** Who answers for the data on the page that was read, as the service compares it (`Entry.ControllerMark`). */
export const controllerMark = (d: Pick<Entrance, 'controller'>): string | null =>
  d.controller?.id === undefined || d.controller.version === undefined ? null : `${d.controller.id.toLowerCase()}:${d.controller.version}`;

/** `agreed: null` leaves it as it was. Whatever is not in `answers` stays. */
export async function sendAnswers(self: Self, d: Entrance, entry: Pick<MyEntry, 'registrationId'>, key: Uint8Array, answers: Answers, agreed: boolean | null): Promise<void> {
  await post(`${at(self, d.areaId)}/answers`, {
    registrationId: entry.registrationId, version: d.version, stamp: d.stamp, agreed, controller: controllerMark(d), values: await sealedValues(d, key, answers)
  });
}

/** Pure: what the others may see of these answers — shown today, and shown by the version that was agreed to, under the words it had. */
export function toShow(entries: readonly Asked[], entry: Pick<MyEntry, 'allowed' | 'cleared'>, values: ReadonlyMap<string, string>): { readonly name: string | null; readonly shown: readonly ShownAnswer[] } {
  const may = entries.flatMap((e) => {
    const yes = entry.allowed.find((a) => a.id === e.id);
    return yes === undefined || !e.shown || entry.cleared.includes(e.id) || (values.get(e.id) ?? '').trim() === '' ? [] : [{ ...e, label: yes.label }];
  });
  return {
    name: shownName(may, Object.fromEntries(values)),
    shown: may.filter((e) => !isName(e)).flatMap((e) => { const value = shownAnswer(e.kind, values.get(e.id)!.trim()); return value === '' ? [] : [{ id: e.id, label: e.label, value }]; })
  };
}

const same = (a: readonly ShownAnswer[], b: readonly ShownAnswer[]): boolean => JSON.stringify(a.map((x) => [x.id, x.label, x.value])) === JSON.stringify(b.map((x) => [x.id, x.label, x.value]));

/**
 * Write down for the others what one allowed them to see, if that is not what stands there. `named`: a name stands there already;
 * `anew`: the answers have just changed, so the name is written again too. Returns whether anything was written.
 */
export async function showMine(self: Self, caller: Caller, d: Entrance, entry: MyEntry, values: ReadonlyMap<string, string>, named: boolean, anew = false): Promise<boolean> {
  if (!entry.letIn || !entry.agreed) return false;
  const { name, shown } = toShow(d.entries, entry, values);
  const oldKey = entry.shownSealed === null || entry.shownEpoch === null ? undefined : await caller.key(d.areaId, entry.shownEpoch);
  const stands = oldKey === undefined ? [] : readShown(await openText(oldKey, shownAad(entry.registrationId), fromBase64Url(entry.shownSealed!)).catch(() => ''));
  const nameToo = name !== null && (!named || anew);
  if (!nameToo && same(stands, shown)) return false;

  const text = JSON.stringify({ v: 1, shown });
  if (self.kind === 'seat') {
    /* A link writes both in one, under one key: so the name goes along although it has not changed. */
    if (name === null && shown.length === 0 && stands.length === 0) return false;
    await writeName(self, d.areaId, entry, name ?? '', shown.length === 0 ? null : text);
    return true;
  }
  if (nameToo) await writeName(self, d.areaId, entry, name);
  if (!same(stands, shown)) {
    const newest = newestKey(await areaKeys(self.ring, d.areaId, true));
    if (newest === null) return nameToo;
    await post(`${at(self, d.areaId)}/shown`, {
      registrationId: entry.registrationId, epoch: newest.epoch,
      shownSealed: shown.length === 0 ? null : toBase64Url(await sealText(newest.key, shownAad(entry.registrationId), text))
    });
  }
  return true;
}

