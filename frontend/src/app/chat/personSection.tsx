/**
 * PEOPLE-AND-GROUPS.md §9, Abschnitt 6 — DIE ROZMOWY eines Menschen im Personenfenster: die Chats, in denen er
 * dabei ist (über seinen Platz, seine Rolle oder eine Nachricht, `Where.cs`), soweit der Betrachter sie selbst liest
 * (R3, dieselbe Prüfung wie `/workspace/chats`). Ein Chat, den der Betrachter für sich weggelegt hat, fehlt — wie in
 * seiner Liste. Für Orte gibt es kein „hier ist etwas" (R5): ein Chat, den er nicht liest, kommt gar nicht vor.
 */

import { fmtDate, t as tr, useT } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { closeSheet } from '../people/personStore';
import { PERSON_ORDER, registerPersonSection, resultOf, type SectionResult } from '../people/sections';
import { areasNow, dateOf } from '../people/sheetData';
import { registerTraces } from '../people/traces';
import { whereOfAll, whereOfThing } from '../people/where';
import { myRoleNames } from '../roles/roleNames';
import { viewPath } from '../routes';
import { loadChats, type ChatKind, type ChatRow } from './chat';
import { chatTitles } from './chatShared';

export interface ChatLine {
  chatId: string;
  title: string;
  kind: ChatKind;
  at: Date | null;
}

/** Rein — `app-people-check`: je Chat eine Zeile (über mehrere Einträge derselben Person), das jüngste zuerst. */
export function chatIdsOf(items: readonly { thing: string; id: string | null; locked: boolean; at: string | null }[]): { chatId: string; at: string | null }[] {
  const by = new Map<string, string | null>();
  for (const item of items) {
    if (item.thing !== 'chat' || item.locked || item.id === null) continue;
    const had = by.get(item.id);
    if (had === undefined || (item.at ?? '') > (had ?? '')) by.set(item.id, item.at);
  }
  return [...by].map(([chatId, at]) => ({ chatId, at })).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
}

/**
 * Die Chats dieser Liste, die der Betrachter selbst hat (`loadChats`: was er weggelegt hat, fehlt), betitelt wie in
 * seiner Liste. Auch für das Gruppenfenster (`groupThings.ts`).
 */
export async function titledChats(pick: (row: ChatRow) => boolean, atOf: ReadonlyMap<string, string | null> = new Map()): Promise<ChatLine[]> {
  const who = whoNow();
  if (who === null) return [];
  const [{ chats }, keys, areas] = await Promise.all([loadChats(), keysFor(who), areasNow()]);
  const rows = chats.filter(pick);
  if (keys.ring === null || rows.length === 0) return [];
  const ring = keys.ring;
  const names = await myRoleNames(who).catch(() => new Map<string, string>());
  const roles = keys.graph.roles.filter((r) => r.kind !== 'account' && ring.has(r.id));
  const titles = await chatTitles({ ring, roles, names }, rows, areas);
  return rows.map((row) => ({
    chatId: row.chatId,
    title: titles.get(row.chatId) ?? row.areaName,
    kind: row.kind,
    at: dateOf(row.lastMessageAt ?? atOf.get(row.chatId.toLowerCase()) ?? null)
  })).sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
}

async function linesOf(ids: readonly { chatId: string; at: string | null }[]): Promise<ChatLine[]> {
  if (ids.length === 0) return [];
  const wanted = new Set(ids.map((i) => i.chatId));
  return titledChats((c) => wanted.has(c.chatId.toLowerCase()), new Map(ids.map((i) => [i.chatId, i.at])));
}

function ChatsView({ data }: { data: ChatLine[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-person-chats="">
      {data.map((c) => (
        <li key={c.chatId} data-chat={c.chatId}>
          <span className="wk-side-main"><a className="wk-link" href={viewPath('chat', c.chatId)} onClick={closeSheet}>{c.title}</a></span>
          <span className="wk-side-quiet">{t(`people.chats.kind.${c.kind}`)}</span>
          {c.at !== null && <span className="wk-side-quiet">{t('people.chats.last', { when: fmtDate(c.at, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) })}</span>}
        </li>
      ))}
    </ul>
  );
}

registerPersonSection<ChatLine[]>({
  id: 'chats',
  order: PERSON_ORDER.chats,
  title: 'people.section.chats',
  load: async (input): Promise<SectionResult<ChatLine[]>> => {
    const { locked } = whereOfThing(input.where, 'chat');
    return resultOf(await linesOf(chatIdsOf(input.where)), locked);
  },
  View: ChatsView
});

/* Joint 6 — last contact: the last message in every conversation shared with this person (one line per chat). */
registerTraces({
  id: 'chat',
  load: async (refs) => {
    const lines = await linesOf(chatIdsOf(await whereOfAll(refs)));
    return {
      lines: lines.flatMap((c) => (c.at === null ? [] : [{ at: c.at, what: tr('people.trace.chat', { title: c.title }), open: viewPath('chat', c.chatId) }]))
    };
  }
});
