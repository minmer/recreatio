/**
 * Was die Teile der Rozmowy teilen: ich (Schlüsselbund, Rollen, Namen), die Bereiche, die ich sehe, und ihre Namen.
 */

import { useEffect, useState } from 'react';

import { type AreaRow, areaPath, loadAreas } from '../areas/area';
import { splitPath } from '../ui/pathName';
import type { Ring, SealedRole } from '../core/keys';
import { keptFirst, type From } from '../core/copies';
import { keysFor } from '../core/ringOf';
import type { Who } from '../core/session';
import { nameOf } from '../roles/RolePicker';
import { myRoleNames, sameNames } from '../roles/roleNames';
import { areaKeysFor, openNames, type ChatRow } from './chat';
import type { GraphLike } from './chatAuthor';
import { t } from '../core/i18n';

/* -- Gemeinsam ----------------------------------------------------------------- */

export interface Me {
  readonly ring: Ring;
  readonly roles: readonly SealedRole[];
  readonly names: ReadonlyMap<string, string>;

  /** 0095 — wer welche Rolle hält: daraus, welche Person durch welche Rolle spricht. */
  readonly graph: GraphLike;
}

/** Schlüsselbund und eigene Rollen — einmal je Ansicht. */
export function useMe(who: Who): Me | null | undefined {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    /* 2026-12-20 — zuerst aus der Abschrift dieses Geräts, zugleich vom Dienst; sagt er dasselbe, bleibt es dasselbe `Me` (nichts lädt neu). */
    void keptFirst((from) => meOf(who, from), (next) => {
      if (alive) setMe((had) => (had != null && next !== null && had.ring === next.ring && sameNames(had.names, next.names) ? had : next));
    }).catch(() => { if (alive) setMe(null); });
    return () => { alive = false; };
  }, [who]);

  return me;
}

async function meOf(who: Who, from: From): Promise<Me | null> {
  const { ring, graph } = await keysFor(who, from);
  if (ring === null) return null;
  const names = await myRoleNames(who, from).catch(() => new Map<string, string>());
  const roles = graph.roles.filter((r) => r.kind !== 'account' && ring.has(r.id));
  return { ring, roles, names, graph: { roles, edges: graph.edges } };
}

/** Die Bereiche, die ich sehe — für den Weg, in dem ein Bereich liegt. */
export function useAreas(): readonly AreaRow[] {
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  useEffect(() => {
    let alive = true;
    void keptFirst(loadAreas, (found) => { if (alive) setAreas(found.areas); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return areas;
}

/**
 * Wie ein Chat eines Bereichs heisst: der GANZE Weg — „Parafia › Bierzmowanie
 * › Kandydaci", nicht bloss „Kandydaci", das es zweimal gibt.
 */
export const titleOfArea = (areas: readonly AreaRow[], areaId: string, fallback: string) =>
  areas.some((a) => a.areaId === areaId) ? areaPath(areas, areaId).full : fallback;

/**
 * Wie die Chats heissen: zu zweit der Name der anderen Seite, sonst der Bereich; mit sich selbst „Notatki".
 * Für die Liste der Rozmowy und für den Ordner „Rozmowy" unter den Obszary.
 */
/** The title for a narrow place: without the way to the group, which stands in `title`. Two people keep their whole name. */
export function shortTitle(kind: ChatRow['kind'], title: string): string {
  const { last, before } = kind === 'direct' ? { last: title, before: '' } : splitPath(title);
  return before !== '' && kind === 'channel' ? t('chat.title.channel', { name: last }) : last;
}

export async function chatTitles(
  me: { readonly ring: Ring; readonly roles: readonly SealedRole[]; readonly names: ReadonlyMap<string, string> },
  chats: readonly ChatRow[], areas: readonly AreaRow[]
): Promise<Map<string, string>> {
  const titleOf = async (chat: ChatRow): Promise<string> => {
    if (chat.kind === 'self') return t('chat.title.notes');
    /* 0069 — mit einem Menschen vom Formular: sein Name, wie die Kanzlei ihn am Platz führt. */
    if (chat.kind === 'seat') return t('chat.title.seat', { name: chat.seatName ?? t('chat.title.formPerson') });
    /* 0080 — der Kanał steht neben der Rozmowa desselben Bereichs: am Namen unterscheidbar. */
    if (chat.kind === 'channel') return t('chat.title.channel', { name: titleOfArea(areas, chat.areaId, chat.areaName) });
    if (chat.kind !== 'direct') return titleOfArea(areas, chat.areaId, chat.areaName);
    const other = chat.members.find((m) => !me.ring.has(m.roleId)) ?? chat.members.find((m) => !me.roles.some((r) => r.id === m.roleId));
    if (other === undefined) return t('chat.title.direct');
    /* 2026-12-20 — nebeneinander, und zuerst mit den Schlüsseln, die schon da sind: jede Rozmowa zu zweit ist ein eigener Bereich und kostete eine Frage. */
    const names = await areaKeysFor(me.ring, chat.areaId, chat.names.map((n) => n.epoch)).then((keys) => openNames(keys, chat.areaId, chat.names)).catch(() => new Map<string, string>());
    return nameOf(other.roleId, other.kind, names, me.names);
  };
  return new Map(await Promise.all(chats.map(async (chat) => [chat.chatId, await titleOf(chat)] as const)));
}
