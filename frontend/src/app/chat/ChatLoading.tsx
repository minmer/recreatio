/**
 * 2026-12-20 — WAS DIE ROZMOWY GERADE LADEN (`ui/LoadPanel.tsx`): die Liste (Schlüssel, Rozmowy) und eine Rozmowa (Schlüssel, wer darin
 * ist, die Nachrichten — gezählt beim Öffnen). Zu sehen nur, wo dieses Gerät noch keine Abschrift hat oder der Dienst auf sich warten lässt.
 */

import { partOf } from '../core/loading';
import { useOffline } from '../core/reach';
import { useT } from '../core/i18n';
import { LoadPanel, type LoadPhase } from '../ui/LoadPanel';
import type { RoomLoad } from './useRoom';

type T = ReturnType<typeof useT>;

const keysPhase = (t: T, ready: boolean): LoadPhase => ({
  id: 'keys', status: ready ? 'done' : 'now', title: t('load.keys.title'), line: t(ready ? 'load.keys.done' : 'load.keys.now'), fraction: null
});

/** Die Liste der Rozmowy. `keys`: der Schlüsselbund ist offen. */
export function ChatsLoading({ keys, failed = null, retry }: { keys: boolean; failed?: string | null; retry?: () => void }) {
  const t = useT();
  const offline = useOffline();
  return (
    <LoadPanel id="chats" title={t('load.chats.title')} offline={offline} phases={[
      keysPhase(t, keys),
      {
        id: 'chats', title: t('load.chats.list'), fraction: null, retry,
        status: failed !== null ? 'failed' : keys ? 'now' : 'wait',
        line: failed ?? t(keys ? 'load.chats.listNow' : 'load.chats.listWait')
      }
    ]} />
  );
}

/** Eine Rozmowa. `load` fehlt, solange der Schlüsselbund noch zu ist. */
export function RoomLoading({ id, load }: { id: string; load: RoomLoad | null }) {
  const t = useT();
  const offline = useOffline();
  const messages = load?.messages ?? 'wait';
  return (
    <LoadPanel id={`room:${id}`} title={t('load.room.title')} offline={offline} phases={[
      keysPhase(t, load !== null),
      { id: 'chat', title: t('load.room.chat'), status: load === null ? 'wait' : load.chat, line: t(load === null ? 'load.room.chatWait' : load.chat === 'now' ? 'load.room.chatNow' : 'load.room.chatDone'), fraction: null },
      typeof messages === 'object'
        ? { id: 'messages', title: t('load.room.messages'), status: 'now', line: t('load.room.opening', { done: messages.done, total: messages.total }), fraction: partOf(messages.done, messages.total) }
        : { id: 'messages', title: t('load.room.messages'), status: messages, line: t(messages === 'now' ? 'load.room.messagesNow' : 'load.room.messagesWait'), fraction: null }
    ]} />
  );
}
