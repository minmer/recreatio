/**
 * DIE GLOCKE ÖFFNET IHRE NAMEN SELBST (0097) — wie eine Rozmowa ihre
 * Nachrichten: der Dienst schickt den Namen eines Formulars und den eines
 * Menschen versiegelt (unter dem Schlüssel ihres Bereichs), und das Gerät
 * öffnet sie mit seinem Schlüsselbund. Firebase und der Sperrbildschirm sehen
 * davon nichts; ohne Schlüssel steht „Formularz" oder „osoba z formularza".
 */

import { forgetOnLeaving } from '../core/leaving';
import { ASK_KEY } from '../groupspace/askKey';
import { openFormName, openSeatName } from '../core/names';
import type { Digest, DigestWaiting } from './notify';

const openWaiting = async (waiting: DigestWaiting | undefined): Promise<DigestWaiting | undefined> => waiting === undefined ? waiting : {
  ...waiting,
  list: await Promise.all(waiting.list.map(async (one) => one.moduleId === undefined ? one : { ...one, name: await openFormName({ ...one, moduleId: one.moduleId }) }))
};

/* Asked once for each form; what could not be read is asked again next time. */
const askForms = new Map<string, boolean>();
async function askingForm(form: { readonly moduleId: string; readonly areaId: string | null }): Promise<boolean> {
  if (form.areaId === null) return false;
  const known = askForms.get(form.moduleId);
  if (known !== undefined) return known;
  try {
    const { loadImportKeys } = await import('../areas/profile');
    const is = (await loadImportKeys(form.areaId)).keys.some((k) => k.kind === 'form' && k.key === ASK_KEY && k.refId?.toLowerCase() === form.moduleId.toLowerCase());
    askForms.set(form.moduleId, is);
    return is;
  } catch {
    return false;
  }
}

export async function openDigest(digest: Digest): Promise<Digest> {
  const [forms, chats, steps] = await Promise.all([
    Promise.all(digest.registrations.list.map(async (form) => ({ ...form, name: await openFormName(form), ...(await askingForm(form) ? { ask: true } : {}) }))),
    Promise.all(digest.chats.list.map(async (chat) => chat.seatId == null ? { ...chat, seatName: null } : {
      ...chat,
      seatName: await openSeatName({
        seatId: chat.seatId, areaId: chat.seatAreaId, nameSealed: chat.seatNameSealed, nameEpoch: chat.seatNameEpoch
      })
    })),
    openWaiting(digest.steps)
  ]);

  return {
    ...digest,
    registrations: { ...digest.registrations, list: forms },
    chats: { ...digest.chats, list: chats },
    ...(steps === undefined ? {} : { steps })
  };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  askForms.clear();
});
