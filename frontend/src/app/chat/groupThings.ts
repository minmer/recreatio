/**
 * §9 Gruppenfenster, Dinge — DIE ROZMOWY DIESER GRUPPE: die Chats des Bereichs, die der Betrachter selbst hat,
 * betitelt wie in seiner Liste.
 */

import { t } from '../core/i18n';
import { registerGroupThings, THING_ORDER } from '../people/things';
import { viewPath } from '../routes';
import { titledChats } from './personSection';

registerGroupThings({
  id: 'chats',
  order: THING_ORDER.chats,
  load: async (areaId) => (await titledChats((c) => c.areaId.toLowerCase() === areaId.toLowerCase())).map((c) => ({
    key: `chat:${c.chatId}`,
    icon: 'chat' as const,
    label: c.title,
    href: viewPath('chat', c.chatId),
    note: t(`people.chats.kind.${c.kind}`)
  }))
});
