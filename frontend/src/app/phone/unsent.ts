/**
 * EINE NICHT GESENDETE NACHRICHT (2026-12-26) — noch einmal senden, bearbeiten oder verwerfen: dieselben drei
 * Handgriffe unter der Blase im Gespräch (`smsItems.tsx`) und in „Wysyłanie" (`Outgoing.tsx`).
 */

import { t } from '../core/i18n';
import { viewPath } from '../routes';
import { ask, toast } from '../ui/dialogs';
import { Phone, type NativeMessage } from './native';
import { keepDraft, startText } from './smsDrafts';

/** Nicht gesendet — älter als das: was jünger ist, ist vielleicht noch unterwegs (2026-10-26). */
export const UNSENT_AGE = 10 * 60_000;

/** Ging sie nicht hinaus — vom Telefon so gemeldet, oder seit zehn Minuten hängengeblieben? */
export const notSent = (m: NativeMessage): boolean => m.box === 'failed' || m.status === 'failed'
  || ((m.box === 'outbox' || m.box === 'queued') && Date.now() - m.date > UNSENT_AGE);

const underWay = new Set<string>();

/** Noch einmal (über dieselbe Karte) — die neue ersetzt die nicht gesendete. Ein zweiter Tipp währenddessen tut nichts. */
export async function sendAgain(m: NativeMessage): Promise<boolean> {
  if (underWay.has(m.id)) return false;
  underWay.add(m.id);
  try {
    await Phone.send({ to: m.peers, body: m.body, subId: m.subId });
  } catch (e) {
    underWay.delete(m.id);
    toast(e instanceof Error && e.message !== '' ? e.message : t('phoneSms.compose.sendFailed'), { kind: 'error' });
    return false;
  }
  /* Von hier an ist sie hinaus: lässt sich die alte nicht löschen, bleibt sie stehen — gesendet wird nicht noch einmal. */
  await Phone.remove({ id: m.id }).catch(() => undefined);
  underWay.delete(m.id);
  return true;
}

/** Nicht mehr senden: sie verschwindet vom Telefon — nach einer Frage, denn der Text ist dann fort. */
export async function giveUp(m: NativeMessage): Promise<boolean> {
  const sure = await ask({ title: t('phoneSend.unsent.dropAsk'), body: t('phoneSend.unsent.dropBody'), confirm: t('phoneSend.unsent.drop'), danger: true });
  if (!sure) return false;
  try {
    await Phone.remove({ id: m.id });
    return true;
  } catch {
    toast(t('phoneSms.unsent.failed'), { kind: 'error' });
    return false;
  }
}

/** Der Text zurück ins Schreibfeld seines Gesprächs — erst dort (als Entwurf), dann fort von hier. */
export async function editAgain(m: NativeMessage): Promise<void> {
  const name = `thread:${m.threadId}`;
  keepDraft(name, startText(name, m.body));
  await Phone.remove({ id: m.id }).catch(() => undefined);
  window.location.hash = viewPath('sms', m.threadId);
}
