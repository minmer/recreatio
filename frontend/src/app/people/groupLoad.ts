/** What the pages of a group ask for: the groups (opened last first), the people of one, their unread messages. */

import { useEffect, useMemo, useState } from 'react';

import type { ChatRow } from '../chat/chat';
import type { AheadTask } from '../core/ahead';
import type { Ring } from '../core/keys';
import { appLang } from '../core/i18n';
import { useRemembered } from '../core/prefs';
import { DESK_KEEP_MS, loadEntryDesk, onDeskChange, type EntryDesk } from '../forms/entryDesk';
import { loadModules, type FormGroup, type ModuleRow } from '../modules/module';
import { chatsNow, useKept } from '../workspace/viewData';
import { notesNow, subscribeNotes } from './notes';
import type { NotePair } from './notesDoc';
import { byOpened, groupsFrom, OPENED_SCOPE, openedOf, withOpened, type GroupPerson, type PeopleGroup } from './peopleGroups';
import { keptPeople, onPeople, peopleHere, peopleNow, type PeopleList } from './peopleList';

/** The list of „Osoby": what this device kept, then the fresh one. `null`: nothing yet. */
export function usePeopleList(): PeopleList | null {
  const [list, setList] = useState<PeopleList | null>(() => peopleHere());
  useEffect(() => {
    let live = true;
    const take = () => { const here = peopleHere(); if (live && here !== null) setList(here); };
    if (peopleHere() === null) void keptPeople().then((k) => { if (live && k !== null) setList((had) => had ?? k); });
    const off = onPeople(take);
    void peopleNow().then(take, () => undefined);
    return () => { live = false; off(); };
  }, []);
  return list;
}

export interface Groups {
  /** Opened last first — `undefined` while the forms are asked for. */
  readonly groups: readonly PeopleGroup[] | undefined;
  readonly modules: readonly ModuleRow[];
  readonly opened: ReadonlyMap<string, string>;
  /** People of the list — groups without forms may still come while this is `null`. */
  readonly list: PeopleList | null;
  readonly note: (key: string) => void;
  readonly ready: boolean;
}

export function useGroups(): Groups {
  const found = useKept<{ modules: readonly ModuleRow[]; groups?: readonly FormGroup[] }>((from) => loadModules(from), []);
  const list = usePeopleList();
  const [text, setText, ready] = useRemembered(OPENED_SCOPE, '{}');
  const opened = useMemo(() => openedOf(text), [text]);
  const groups = useMemo(() => (found === undefined ? undefined
    : byOpened(groupsFrom(found?.modules ?? [], found?.groups ?? [], list?.rows ?? [], appLang()), opened)), [found, list, opened]);
  return { groups, modules: found?.modules ?? [], opened, list, ready, note: (key) => setText(withOpened(text, key)) };
}

/** The own notes „the same person", and anew after every change. */
export function usePairs(): readonly NotePair[] {
  const [pairs, setPairs] = useState<readonly NotePair[]>([]);
  useEffect(() => {
    let live = true;
    const read = () => { void notesNow().then((n) => { if (live) setPairs(n?.doc.pairs ?? []); }, () => undefined); };
    read();
    const off = subscribeNotes(read);
    return () => { live = false; off(); };
  }, []);
  return pairs;
}

/** A form's entries, fetched before somebody opens them (`core/ahead.ts`); `loadEntryDesk` keeps them for a few minutes. */
export const deskTask = (formId: string, ring: Ring, least: 'light' | 'full'): AheadTask => ({
  key: `desk:${formId}:${Math.floor(Date.now() / DESK_KEEP_MS)}`, kind: 'data', when: 'idle', least, run: () => loadEntryDesk(formId, ring)
});

/** The offices of several forms, each read on its own; read again when something in one changes. `null`: not yet. */
export function useDesks(formIds: readonly string[], ring: Ring | null | undefined): { desks: readonly EntryDesk[] | null; failed: readonly string[] } {
  const ids = formIds.join(',');
  const [state, setState] = useState<{ ids: string; desks: readonly EntryDesk[]; failed: readonly string[] } | null>(null);
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const offs = (ids === '' ? [] : ids.split(',')).map((id) => onDeskChange(id, () => setStamp((n) => n + 1)));
    return () => { for (const off of offs) off(); };
  }, [ids]);
  useEffect(() => {
    if (ring == null) return undefined;
    let live = true;
    const list = ids === '' ? [] : ids.split(',');
    void Promise.allSettled(list.map((id) => loadEntryDesk(id, ring))).then((all) => {
      if (!live) return;
      setState({ ids, desks: all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])), failed: list.filter((_, i) => all[i]!.status === 'rejected') });
    });
    return () => { live = false; };
  }, [ids, ring, stamp]);
  return state?.ids === ids ? state : { desks: null, failed: [] };
}

export interface SeatChat { readonly chatId: string; readonly unread: number }

/** The conversation with this one person (over the personal link). Pure. */
export function chatOf(chats: ReadonlyMap<string, SeatChat>, p: Pick<GroupPerson, 'refs'>): SeatChat | null {
  let best: SeatChat | null = null;
  for (const ref of p.refs) {
    const one = ref.kind === 'seat' ? chats.get(ref.id) : undefined;
    if (one !== undefined && (best === null || one.unread > best.unread)) best = one;
  }
  return best;
}

export function useSeatChats(): ReadonlyMap<string, SeatChat> {
  const rows = useKept<readonly ChatRow[]>((from) => chatsNow(from), []);
  return useMemo(() => new Map((rows ?? []).flatMap((c) => (c.kind === 'seat' && c.seatId != null ? [[c.seatId.toLowerCase(), { chatId: c.chatId, unread: c.unread }] as const] : []))), [rows]);
}
