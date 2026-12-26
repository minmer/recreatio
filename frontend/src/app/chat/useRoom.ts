/**
 * EINE ROZMOWA GEHT AUF (2026-12-20) — für den Arbeitsplatz (`ChatRoom.tsx`) und für die Seite (`PageChatView.tsx`): wer darin ist, die
 * Schlüssel, die Namen, die letzten Nachrichten, und das Nachladen. Vorher stand dasselbe in beiden, eines nach dem anderen gefragt:
 * die Rozmowa, dann ihre Schlüssel, dann die Namen, dann erst die Nachrichten.
 *
 * <code>
 *   zuerst      die Abschrift dieses Geräts (`core/copies.ts`): die letzte Seite steht gleich da
 *   zugleich    der Dienst — die Rozmowa und ihre Nachrichten in EINEM Zug; was er sagt, ersetzt, was dastand
 *   danach      alle vier Sekunden, was neu ist und was sich geändert hat
 *   load        was gerade geholt wird, für die Tafel (`ui/LoadPanel.tsx`) — nur zu sehen, wenn es keine Abschrift gibt
 * </code>
 *
 * <b>Das Frühere</b> (2026-12-26): wer „alles" im Voraus laden lässt (`core/preload.ts`), hat die Seiten davor bis zum Anfang schon da,
 * versiegelt (`earlier.ts`); „früher" nimmt sie von dort. Sonst fragt es den Dienst, wie immer.
 *
 * <b>`confirmed`</b>: der Dienst hat geantwortet, nicht die Abschrift. Erst dann gilt, bis wohin gelesen war; erst dann wird jemand
 * vorgestellt; und GESCHRIEBEN wird nur mit dem, was er sagte (`settled`): ein Schlüssel von gestern öffnet noch alles, aber versiegelt
 * wird unter dem jüngsten — sonst läse mit, wer inzwischen gegangen ist.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useAhead } from '../core/ahead';
import { wasCopy, type From } from '../core/copies';
import type { Ring } from '../core/keys';
import { t } from '../core/i18n';
import { Unreachable, WorkspaceError } from '../core/session';
import type { Shown } from './ChatKit';
import { earlierFrom, startEarlier, takeEarlier, type Earlier } from './earlier';
import {
  areaKeys, areaKeysFor, chatKeysOf, chatPath, deliverSeatKeys, keptRoom, keyHolderOf, lastMessages, loadChat, loadMessages, openMessage, openNames,
  type ChatDetail, type SealedMessage
} from './chat';

/** Eine volle Seite: es gibt wohl noch Früheres. */
const PAGE = 60;
const POLL_MS = 4000;
/** So viel Früheres im Voraus auf einmal. */
const EARLY = 200;

/** Was beim Öffnen gerade geschieht. */
export interface RoomLoad {
  readonly chat: 'now' | 'done';
  readonly messages: 'wait' | 'now' | { readonly done: number; readonly total: number };
}

/** Eine Rozmowa, wie der Dienst sie eben nannte, mit den Schlüsseln, die zum Versiegeln taugen. */
export interface RoomNow {
  readonly found: ChatDetail;
  /** Die Schlüssel der Nachrichten. */
  readonly talk: ReadonlyMap<number, Uint8Array>;
  /** Die des Bereichs (die Namen liegen unter ihnen). */
  readonly area: ReadonlyMap<number, Uint8Array>;
}

export interface Room {
  /** `undefined`: wird geholt; `null`: nicht (mehr) für mich, oder es ging nicht (`failed`). */
  readonly chat: ChatDetail | null | undefined;
  readonly area: ReadonlyMap<number, Uint8Array>;
  readonly talk: ReadonlyMap<number, Uint8Array>;
  readonly names: ReadonlyMap<string, string>;
  readonly shown: readonly Shown[] | undefined;
  readonly setShown: React.Dispatch<React.SetStateAction<readonly Shown[] | undefined>>;
  readonly more: boolean;
  readonly failed: string | null;
  /** Bis wann gelesen war, als die Rozmowa aufging — sagt erst der Dienst. */
  readonly unreadAfter: string | null | undefined;
  readonly confirmed: boolean;
  readonly load: RoomLoad;
  /** Die Rozmowa neu (nach einer Änderung) — `fresh`: auch ihre Schlüssel. */
  readonly look: (fresh?: boolean) => Promise<RoomNow | null>;
  /** Für alles, was versiegelt: was der Dienst sagt — wirft ohne ihn. */
  readonly settled: () => Promise<RoomNow>;
  readonly earlier: () => Promise<void>;
  readonly pullChanged: () => Promise<void>;
}

/** Dieselbe Hülle, dieselbe Nachricht: sie geht nicht zweimal auf, und ihre Zeile bleibt stehen. */
const sameMessage = (a: SealedMessage, b: SealedMessage): boolean =>
  a.bodySealed === b.bodySealed && a.deletedAt === b.deletedAt && (a.version ?? 1) === (b.version ?? 1) && (a.topicId ?? null) === (b.topicId ?? null) && a.blocked === b.blocked;

export function useRoom({ ring, chatId }: { readonly ring: Ring; readonly chatId: string }): Room {
  const [chat, setChat] = useState<ChatDetail | null | undefined>(undefined);
  const [area, setArea] = useState<ReadonlyMap<number, Uint8Array>>(new Map());
  const [talk, setTalk] = useState<ReadonlyMap<number, Uint8Array>>(new Map());
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [shown, setShown] = useState<readonly Shown[] | undefined>(undefined);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [unreadAfter, setUnreadAfter] = useState<string | null | undefined>(undefined);
  const [confirmed, setConfirmed] = useState(false);
  const [load, setLoad] = useState<RoomLoad>({ chat: 'now', messages: 'wait' });

  const asOf = useRef<string | null>(null);
  /** Geöffnete Nachrichten je Kennung — die Seite des Dienstes ist fast immer die der Abschrift. */
  const openedHere = useRef(new Map<string, Shown>());
  /** Was nur die Abschrift zeigte: es weicht der Seite des Dienstes. */
  const onlyKept = useRef(new Set<string>());
  const now = useRef<RoomNow | null>(null);
  /** Die Seiten davor, schon geholt. */
  const early = useRef<Earlier>(startEarlier(null));
  const [earlyPages, setEarlyPages] = useState(0);
  const [visit] = useState(() => `${Date.now()}`);

  const open = useCallback(async (keys: ReadonlyMap<number, Uint8Array>, messages: readonly SealedMessage[], onOne?: () => void): Promise<Shown[]> =>
    Promise.all(messages.map(async (message) => {
      const had = openedHere.current.get(message.messageId);
      if (had !== undefined && had.opened !== null && sameMessage(had.message, message)) { onOne?.(); return had; }
      const one: Shown = { message, opened: await openMessage(keys, message) };
      openedHere.current.set(message.messageId, one);
      onOne?.();
      return one;
    })), []);

  /** Die Rozmowa selbst, wie `from` sie nennt: zeigen, und — vom Dienst — weitergeben, was jemandem fehlt. */
  const take = useCallback(async (found: ChatDetail, from: From, fresh: boolean, epochs: readonly number[] = [], alive: () => boolean = () => true): Promise<RoomNow> => {
    let held = from === 'kept' ? await areaKeysFor(ring, found.areaId, [...epochs, ...found.names.map((one) => one.epoch)]) : await areaKeys(ring, found.areaId, fresh);
    /* Der Bereich wurde inzwischen neu geschnitten: versiegelt wird unter der Epoche, die der Dienst jetzt nennt. */
    if (from === 'service' && !fresh && !held.has(found.currentEpoch)) held = await areaKeys(ring, found.areaId, true);
    const derived = await chatKeysOf(found.chatId, held);
    const called = await openNames(held, found.areaId, found.names);
    const out: RoomNow = { found, talk: derived, area: held };
    if (!alive()) return out;
    setChat(found); setArea(held); setTalk(derived); setNames(called);
    if (from === 'kept' || wasCopy(chatPath(chatId))) return out;

    now.current = out;
    setConfirmed(true);
    setFailed(null);
    setUnreadAfter((was) => (was === undefined ? found.readAt : was));
    /* Wer mit Link wartet, bekommt seinen Schlüssel, sobald jemand von hier hereinschaut. */
    const by = keyHolderOf(found, ring);
    if (by !== undefined && found.seats.some((one) => one.wrapPublicKey !== null && !one.epochs.includes(found.currentEpoch))) {
      void deliverSeatKeys(found, held, by).catch(() => undefined);
    }
    return out;
  }, [chatId, ring]);

  const look = useCallback(async (fresh = false): Promise<RoomNow | null> => {
    try {
      return await take(await loadChat(chatId), 'service', fresh);
    } catch (e) {
      /* Kein Netz nimmt nicht weg, was schon dasteht. */
      if (!(e instanceof Unreachable)) setChat(null);
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.room.openFailed'));
      return null;
    }
  }, [chatId, take]);

  const settled = useCallback(async (): Promise<RoomNow> => {
    if (now.current !== null) return now.current;
    const said = await take(await loadChat(chatId), 'service', true);
    if (now.current === null) throw new Unreachable();
    return said;
  }, [chatId, take]);

  /** Eine ganze Seite vom Dienst: an die Stelle der Abschrift; was darüber schon geholt war, bleibt. */
  const place = useCallback((page: readonly Shown[]) => {
    const kept = onlyKept.current;
    onlyKept.current = new Set();
    const here = new Set(page.map((one) => one.message.messageId));
    const first = page[0]?.message.createdAt;
    const last = page[page.length - 1]?.message.createdAt ?? '';
    setShown((was) => {
      const others = (was ?? []).filter((one) => !kept.has(one.message.messageId) && !here.has(one.message.messageId));
      return [
        ...(first === undefined ? [] : others.filter((one) => one.message.createdAt < first)),
        ...page,
        /* Was man inzwischen selbst schrieb und die Seite noch nicht kannte. */
        ...others.filter((one) => one.message.createdAt > last)
      ];
    });
  }, []);

  const pass = useCallback(async (from: From, alive: () => boolean): Promise<void> => {
    /* Von diesem Gerät: die letzte Seite, oder was im Voraus geladen wurde (`chatAhead.ts`). */
    const kept = from === 'kept' ? keptRoom(chatId, (id) => ring.maySign(id)) : null;
    const asked = kept !== null ? [kept.then((had) => had[0]), kept.then((had) => had[1])] as const : [loadChat(chatId, from), lastMessages(chatId, from)] as const;
    void asked[1].catch(() => undefined);
    const found = await asked[0];
    if (!alive()) return;
    if (from === 'service') setLoad({ chat: 'done', messages: 'now' });
    const page = await asked[1];
    let at = await take(found, from, false, page.messages.map((one) => one.epoch), alive);
    if (from === 'service' && page.messages.some((one) => !at.talk.has(one.epoch))) at = await take(found, from, true, [], alive);
    if (!alive()) return;

    let done = 0;
    const total = page.messages.length;
    const step = Math.max(1, Math.round(total / 12));
    const opened = await open(at.talk, page.messages, from === 'kept' ? undefined : () => {
      done += 1;
      if (done % step === 0 && alive()) setLoad({ chat: 'done', messages: { done, total } });
    });
    if (!alive()) return;
    if (from === 'kept' || wasCopy(`${chatPath(chatId)}/messages`)) {
      onlyKept.current = new Set(page.messages.map((one) => one.messageId));
      setShown((was) => was ?? opened);
      if (from === 'kept') return;
    } else {
      asOf.current = page.asOf ?? null;
      place(opened);
    }
    setMore(total >= PAGE);
  }, [chatId, open, place, ring, take]);

  /* Das erste Bild: die Abschrift, und zugleich der Dienst. */
  useEffect(() => {
    let alive = true;
    let answered = false;
    now.current = null;
    asOf.current = null;
    void pass('kept', () => alive && !answered && now.current === null).catch(() => undefined);
    void pass('service', () => alive).then(() => { answered = true; }, (e: unknown) => {
      answered = true;
      if (!alive) return;
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.room.openFailed'));
      /* Ein Nein des Dienstes gilt auch für die Abschrift; ohne Netz bleibt sie stehen. */
      setChat((was) => (e instanceof Unreachable && was != null ? was : null));
    });
    return () => { alive = false; };
  }, [pass]);

  /*
   * 0059 — WAS SICH AN SCHON GEZEIGTEN NACHRICHTEN GEÄNDERT HAT: bearbeitet,
   * gelöscht, zurückgeholt. Sie werden an ihrer Stelle ersetzt.
   */
  const changedNow = useCallback(async (held: ReadonlyMap<number, Uint8Array>) => {
    if (asOf.current === null) return;
    const { messages, asOf: at } = await loadMessages(chatId, { changed: asOf.current });
    if (at !== undefined) asOf.current = at;
    if (messages.length === 0) return;
    early.current = { ...early.current, messages: early.current.messages.map((m) => messages.find((one) => one.messageId === m.messageId) ?? m) };
    const opened = await open(held, messages);
    setShown((was) => (was ?? []).map((w) => opened.find((o) => o.message.messageId === w.message.messageId) ?? w));
  }, [chatId, open]);
  const pullChanged = useCallback(() => changedNow(talk), [changedNow, talk]);

  /* NACHLADEN — alle paar Sekunden, solange die Karte sichtbar ist. Stand nur die Abschrift da, zuerst die ganze Seite. */
  const list = shown ?? [];
  const last = list.length === 0 ? null : list[list.length - 1].message.createdAt;
  const lastId = list.length > 0 ? list[list.length - 1].message.messageId : undefined;
  const ready = chat != null;
  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void (async () => {
        try {
          if (asOf.current === null) { await pass('service', () => alive); return; }
          const { messages } = await loadMessages(chatId, last === null ? {} : { after: last, afterId: lastId });
          let held = talk;
          if (messages.some((m) => !held.has(m.epoch))) held = (await look(true))?.talk ?? held;
          if (messages.length > 0) {
            const opened = await open(held, messages);
            setShown((was) => [...(was ?? []), ...opened.filter((o) => !(was ?? []).some((w) => w.message.messageId === o.message.messageId))]);
          }
          await changedNow(held);
        } catch {
          // Beim nächsten Mal wieder.
        }
      })();
    }, POLL_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, [ready, chatId, last, lastId, talk, look, open, changedNow, pass]);

  const earlier = useCallback(async () => {
    const first = shown?.[0];
    if (first === undefined) return;
    const ready = takeEarlier(early.current, first.message.messageId, PAGE);
    if (ready !== null) {
      early.current = ready.rest;
      const lying = await open(talk, ready.page);
      setShown((was) => [...lying, ...(was ?? [])]);
      setMore(ready.rest.messages.length > 0 || !ready.rest.end);
      return;
    }
    const { messages } = await loadMessages(chatId, { before: first.message.createdAt, beforeId: first.message.messageId });
    const opened = await open(talk, messages);
    setShown((was) => [...opened, ...(was ?? [])]);
    setMore(messages.length >= PAGE);
  }, [chatId, shown, talk, open]);

  /* „Alles" im Voraus: eine Seite nach der anderen, bis zum Anfang — nur, wenn niemand wartet. */
  const firstId = shown?.[0]?.message.messageId;
  useAhead(() => {
    const first = shown?.[0]?.message;
    if (!confirmed || !more || first === undefined) return [];
    if (early.current.at !== first.messageId) early.current = startEarlier(first.messageId);
    const at = early.current;
    const before = earlierFrom(at, first);
    if (before === null) return [];
    return [{
      key: `chat-earlier:${chatId}:${visit}:${before.messageId}`, kind: 'data', when: 'idle', least: 'full',
      run: async () => {
        const { messages } = await loadMessages(chatId, { before: before.createdAt, beforeId: before.messageId, limit: EARLY });
        /* Inzwischen wurde anders weitergelesen: diese Seite passt nicht mehr davor. */
        const was = early.current;
        if ((was.messages[0]?.messageId ?? was.at) !== before.messageId) return;
        early.current = { ...was, messages: [...messages, ...was.messages], end: messages.length < EARLY };
        setEarlyPages((n) => n + 1);
      }
    }];
  }, [chatId, confirmed, more, firstId, earlyPages]);

  return { chat, area, talk, names, shown, setShown, more, failed, unreadAfter, confirmed, load, look, settled, earlier, pullChanged };
}
