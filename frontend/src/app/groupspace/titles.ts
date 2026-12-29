/** The title of an appointment for whoever stands at the entrance. */

import { kindWord } from '../calendar/agenda';
import { itemFieldAad, type Occurrence } from '../calendar/calendar';
import { fromBase64Url, openText } from '../core/crypto';
import type { Caller } from './caller';

export async function titleOf(caller: Caller, one: Pick<Occurrence, 'itemId' | 'fields' | 'titlePublic' | 'kind'>): Promise<string> {
  const field = one.fields.find((f) => f.field === 'title');
  try {
    const key = field === undefined ? undefined : await caller.key(field.areaId, field.epoch);
    if (field !== undefined && key !== undefined) return await openText(key, itemFieldAad(one.itemId, 'title'), fromBase64Url(field.sealed));
  } catch { /* the open title */ }
  return one.titlePublic ?? kindWord(one.kind);
}
