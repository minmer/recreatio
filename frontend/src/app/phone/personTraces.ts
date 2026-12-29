/**
 * LAST CONTACT BY TEXT MESSAGE (joint 6, `people/traces.ts`): the sealed overview of every archived conversation already
 * carries the time and the first 160 characters of its last message (`ArchivedConversation.last`, `lastBody`), so no
 * message is opened. A conversation counts when one of its numbers is one of the person's (`phonesOf`: contacts,
 * register, form entries). Calls are not known to the app.
 */

import { forgetOnLeaving } from '../core/leaving';
import { loadAreas } from '../areas/area';
import { t } from '../core/i18n';
import { whoNow } from '../core/session';
import { phonesOf } from '../people/knownPeople';
import { phoneKey } from './numbers';
import { registerTraces, type TraceLine } from '../people/traces';
import { viewPath } from '../routes';
import type { ArchivedConversation } from './smsArchive';

/** The lines of the conversations with one of `phones` — one per conversation, its last message. Pure. */
export function smsLines(conversations: readonly ArchivedConversation[], phones: readonly string[]): TraceLine[] {
  const wanted = new Set(phones.filter((p) => p !== ''));
  if (wanted.size === 0) return [];
  return conversations
    .filter((c) => c.peers.some((p) => wanted.has(phoneKey(p))) && Number.isFinite(c.last) && c.last > 0)
    .map((c) => {
      const body = c.lastBody.trim() !== '' ? c.lastBody.trim() : c.lastMedia ? t('people.trace.smsMedia') : '…';
      return {
        at: new Date(c.last),
        what: t(c.lastBox === 'in' ? 'people.trace.smsIn' : 'people.trace.smsOut', { text: body }),
        open: viewPath('sms', c.key)
      };
    });
}

const KEEP_MS = 2 * 60_000;
let held: { at: number; list: Promise<{ conversations: ArchivedConversation[]; missing: string[] }> } | null = null;

/** Every archived conversation this account reads (overviews only), kept two minutes. */
function conversationsNow(): Promise<{ conversations: ArchivedConversation[]; missing: string[] }> {
  if (held !== null && Date.now() - held.at < KEEP_MS) return held.list;
  const list = (async () => {
    const who = whoNow();
    if (who === null) return { conversations: [], missing: [] };
    /* Loaded only when asked: the archive stays out of the window until then. */
    const [{ openArea }, { archiveIndex, readableArchives }] = await Promise.all([import('./phoneContext'), import('./smsArchive')]);
    const { areas } = await loadAreas();
    const archives = await readableArchives(areas.map((a) => a.areaId));
    const conversations: ArchivedConversation[] = [];
    const missing: string[] = [];
    for (const archive of archives) {
      try {
        conversations.push(...(await archiveIndex(await openArea(who, archive.areaId))).conversations);
      } catch {
        missing.push(areas.find((a) => a.areaId === archive.areaId)?.name ?? t('people.trace.smsArchive'));
      }
    }
    return { conversations, missing };
  })();
  held = { at: Date.now(), list };
  list.catch(() => { held = null; });
  return list;
}

registerTraces({
  id: 'sms',
  load: async (refs) => {
    const phones = await phonesOf(refs);
    if (phones.length === 0) return { lines: [] };
    const { conversations, missing } = await conversationsNow();
    return { lines: smsLines(conversations, phones), missing };
  }
});

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null;
});
