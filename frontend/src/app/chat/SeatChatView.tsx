/**
 * DIE ROZMOWA AUF DER SEITE DES MENSCHEN MIT DEM LINK (0053).
 *
 * Hat der Bereich seines Platzes eine Rozmowa, steht sie hier — lesen und
 * schreiben, ohne Konto. Zwei Orte zeigen sie: die eingebauten Abschnitte
 * (`PersonalSections`, nur wenn es eine gibt) und der Baustein
 * „Rozmowa grupy", den die Kanzlei auf eine Seite legt.
 *
 * <b>Beim ersten Mal fehlt der Schlüssel noch.</b> Sein Browser legt dann die
 * Identität an, und den Chatschlüssel verpackt ihm ein Mitglied, sobald es
 * die Rozmowa öffnet. Bis dahin sagt die Seite das — und sieht selbst nach.
 */

import { useChatExtras } from './ChatExtras';
import { Avatar, ChatHeader, type Shown } from './ChatKit';
import { ChatLog, lastEditable, withDelete, withEdit, type MessageHandlers, type MessageRules } from './ChatLog';
import { Composer, type ComposerHandle, type ReplyTarget } from './Composer';
import { useChatChrome } from './ChatChrome';
import { chatEndpoint, useSeenGate } from './chatFeatures';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { authorOf, chatKeysOf, openMessage, openVersion, type Opened, type SealedMessage, type SealedVersion, type SendOptions } from './chat';
import { authorText, messageAuthor } from './chatAuthor';
import { heldLinkKeys } from '../links/linkAccess';
import { heldLinks } from '../links/linkKeep';
import { HistoryDialog } from './MessageBits';
import type { SeatView } from '../seats/seatContext';
import {
  chatNameFor, deleteSeatMessage, editSeatMessage, keepQueued, loadAsk, loadSeatChats, loadSeatMessages, loadSeatVersions,
  nameSeat, queuedFor, restoreSeatMessage, seatChatKeys, seatIdentity, sendSeatMessage, startAsk,
  type AskTarget, type Queued, type SeatChatRow, type SeatIdentity
} from '../seats/seatChat';
import { WorkspaceError } from '../core/session';
import { createTopic, loadTopics, openTopics, type Topic } from './chatTopics';
import { TopicBar } from './TopicBar';
import { RoomLoading } from './ChatLoading';
import { Loading } from '../ui/Loading';
import { ControllerClause } from '../areas/ControllerClause';
import { useT, type T } from '../core/i18n';

/*
 * 0069 — wie eine Rozmowa für den Menschen mit dem Link heisst, und wer darin liest.
 * 0080 — drei Arten: mit den Prowadzący EINES Bereichs (es kann mehrere geben,
 * daher mit Namen), der Kanał (er liest) und die Rozmowa der Gruppe (alle schreiben).
 */
const seatTitle = (row: SeatChatRow, t: T) =>
  row.kind === 'seat' ? t('chat.office.withLeaders', { area: row.areaName })
  : row.kind === 'channel' ? t('chat.title.channel', { name: row.areaName })
  : t('chat.seat.titleGroup', { area: row.areaName });
const seatWho = (row: SeatChatRow, t: T) =>
  row.kind === 'seat' ? t('chat.seat.whoSeat', { area: row.areaName })
  : row.kind === 'channel' ? t('chat.seat.whoChannel', { area: row.areaName })
  : t('chat.seat.whoGroup', { area: row.areaName });
const seatName = (row: SeatChatRow, t: T) =>
  row.kind === 'seat' ? t('chat.seat.nameSeat') : row.kind === 'channel' ? t('chat.target.channelNamed', { name: row.areaName }) : t('chat.target.areaNamed', { name: row.areaName });

interface Ready {
  readonly row: SeatChatRow;
  readonly keys: ReadonlyMap<number, Uint8Array>;
}

interface SeatChats {
  /** `undefined` — wird geholt; leer — der Bereich hat keine Rozmowa. */
  readonly chats: readonly Ready[] | undefined;
  readonly identity: SeatIdentity | null;
  readonly failed: string | null;

  /** Noch einmal nachsehen — etwa nachdem er selbst eine Rozmowa angefangen hat (0081). */
  readonly look: () => Promise<void>;
}

/** Die Rozmowy eines Platzes, mit den Schlüsseln, die schon bei ihm sind. */
export function useSeatChats(seat: SeatView): SeatChats {
  const t = useT();
  const [chats, setChats] = useState<readonly Ready[] | undefined>(undefined);
  const [identity, setIdentity] = useState<SeatIdentity | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { token, seatId, seatKey } = seat;

  const look = useCallback(async () => {
    if (seatKey === null) { setChats([]); return; }
    try {
      const found = await loadSeatChats(token);

      /* Keine Rozmowa — dann auch keine Identität: niemand braucht sie. */
      if (found.chats.length === 0) { setChats([]); return; }

      const mine = await seatIdentity(token, seatId, seatKey, found.identity);
      /*
       * 0095 — DIE PERSON EINES LINKS hält die Bereichsschlüssel schon in diesem
       * Browser (über den Link): dann muss sie nicht warten, bis ein Mitglied
       * ihr den Chatschlüssel verpackt — sie leitet ihn hier ab.
       */
      const viaLink = heldLinks().length > 0 ? await heldLinkKeys().catch(() => null) : null;
      const ready = await Promise.all(found.chats.map(async (row) => {
        const keys = await seatChatKeys(mine, seatId, row);
        const area = viaLink?.areaKeys.get(row.areaId);
        if (area !== undefined) for (const [epoch, key] of await chatKeysOf(row.chatId, area)) if (!keys.has(epoch)) keys.set(epoch, key);
        return { row, keys };
      }));
      setIdentity(mine);
      setChats(ready);
      setFailed(null);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.room.openFailed'));
      setChats((was) => was ?? []);
    }
  }, [token, seatId, seatKey]);

  useEffect(() => { void look(); }, [look]);

  /* Solange ein Schlüssel fehlt: nachsehen, ob ihn inzwischen jemand weitergegeben hat. */
  const waiting = chats?.some((one) => one.keys.size === 0) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void look(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [waiting, look]);

  return { chats, identity, failed, look };
}

/** Für die eingebauten Abschnitte: je Rozmowa ein Abschnitt — oder nichts. */
export function SeatChatSections({ seat, frame }: {
  seat: SeatView;
  frame: (title: string, who: string, body: ReactNode, key: string) => ReactNode;
}) {
  const t = useT();
  const { chats, identity, failed } = useSeatChats(seat);
  if (chats === undefined || chats.length === 0) return failed === null ? null : <p className="wk-error">{failed}</p>;

  return (
    <>
      {chats.map((one) => frame(
        seatTitle(one.row, t),
        seatWho(one.row, t),
        <SeatChatRoom seat={seat} chat={one} identity={identity} />,
        one.row.chatId
      ))}
    </>
  );
}

/**
 * Für den Baustein: die Rozmowa, oder dass es keine gibt.
 *
 * <b>`only`</b> — der Baustein „Rozmowa" nennt EINE beim Namen; dann steht
 * hier auch nur sie, und nicht jede Rozmowa, die dieser Platz sonst noch hat.
 * Ohne `only` (der Baustein „Rozmowa grupy") stehen alle da wie bisher.
 */
export function SeatChatBody({ seat, only }: { seat: SeatView; only?: string }) {
  const t = useT();
  const { chats: found, identity, failed } = useSeatChats(seat);
  const chats = found === undefined || only === undefined ? found : found.filter((one) => one.row.chatId === only);

  if (chats === undefined) return <RoomLoading id="seat" load={{ chat: 'now', messages: 'wait' }} />;
  if (chats.length === 0 && only !== undefined && (found?.length ?? 0) > 0) {
    return <p className="wk-card-muted">{t('chat.seat.notYourGroup')}</p>;
  }
  if (chats.length === 0) {
    return failed !== null
      ? <p className="wk-error">{failed}</p>
      : <p className="wk-card-muted">{t('chat.seat.groupNoChat')}</p>;
  }

  return (
    <>
      {chats.map((one) => (
        <section key={one.row.chatId} className="wk-seat-chat">
          {chats.length > 1 && <h3 className="wk-seat-who">{seatTitle(one.row, t)}</h3>}
          <SeatChatRoom seat={seat} chat={one} identity={identity} />
          {chats.length > 1 && <p className="wk-hint">{seatWho(one.row, t)}</p>}
        </section>
      ))}
      {chats.length === 1 && <p className="wk-hint">{seatWho(chats[0].row, t)}</p>}
    </>
  );
}

/**
 * 0081 — „NAPISZ DO NAS": der Mensch mit dem Link fängt die Rozmowa „jeden na
 * jeden" mit einem der Bereiche an, die der Baustein nennt. Der Dienst bietet
 * davon nur an, was mit ihm zu tun hat; gibt es die Rozmowa schon (er oder der
 * Bereich hat angefangen), steht sie gleich da.
 */
export function SeatAskBody({ seat, moduleId }: { seat: SeatView; moduleId: string }) {
  const t = useT();
  const { chats, identity, look } = useSeatChats(seat);
  const [to, setTo] = useState<readonly AskTarget[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { token } = seat;

  const lookTo = useCallback(async () => {
    try {
      setTo((await loadAsk(token, moduleId)).to);
    } catch (e) {
      setTo([]);
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.seat.askFailed'));
    }
  }, [token, moduleId, t]);
  useEffect(() => { void lookTo(); }, [lookTo]);

  if (to === null || chats === undefined) return <Loading label={t('common.loading')} />;
  if (to.length === 0) return <p className="wk-card-muted">{failed ?? t('chat.seat.nobody')}</p>;

  const start = async (target: AskTarget) => {
    setBusy(target.areaId);
    setFailed(null);
    try {
      await startAsk(token, moduleId, target.areaId);
      await lookTo();
      await look();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.office.startFailed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {to.map((target) => {
        const ready = target.chatId === null ? undefined : chats.find((one) => one.row.chatId === target.chatId);
        return (
          <section key={target.areaId} className="wk-seat-chat">
            {to.length > 1 && <h3 className="wk-seat-who">{t('chat.seat.to', { name: target.name })}</h3>}
            {ready !== undefined
              ? <SeatChatRoom seat={seat} chat={ready} identity={identity} />
              : (
                <div className="wk-actions">
                  <button type="button" className="wk-btn" disabled={busy !== null} onClick={() => void start(target)}>
                    {busy === target.areaId ? t('chat.office.opening') : t('chat.seat.writeTo', { name: target.name })}
                  </button>
                </div>
              )}
            <p className="wk-hint">{t('chat.seat.askWho', { name: target.name })}</p>
            {/* 0129 — wer für die Daten geradesteht, wenn es jemanden gibt; seit 2026-11-08 fängt das Gespräch auch ohne an. */}
            {target.controller != null && <ControllerClause controller={target.controller} context="collect" />}
          </section>
        );
      })}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </>
  );
}

/**
 * 0081 — DIE ROZMOWA IST DA, DER SCHLÜSSEL NOCH NICHT. Er kann schon
 * schreiben: der Browser hält es (`queuedFor`) und schickt es, sobald der
 * Schlüssel ankommt. Im Kanał gibt es nichts zu schreiben — dort nur der Satz.
 */
function Waiting({ seat, row }: { seat: SeatView; row: SeatChatRow }) {
  const t = useT();
  const [list, setList] = useState<readonly Queued[]>(() => queuedFor(seat.seatId, row.chatId));
  const [text, setText] = useState('');
  const writes = row.kind !== 'channel';
  const named = (seat.recipientName ?? '').trim() !== '';

  const keep = (next: readonly Queued[]) => { keepQueued(seat.seatId, row.chatId, next); setList(next); };
  const add = () => {
    const said = text.trim();
    if (said === '' || !named) return;
    keep([...list, { text: said, at: new Date().toISOString() }]);
    setText('');
  };

  return (
    <div className="wk-seat-wait">
      <p className="wk-note">
        {t('chat.seat.waiting', { name: seatName(row, t) })}
      </p>
      {writes && !named && <IntroduceSeat seat={seat} />}
      {writes && named && (
        <>
          {list.length > 0 && (
            <ul className="wk-seat-queue">
              {list.map((one, at) => (
                <li key={`${one.at}-${at}`}>
                  <span>{one.text}</span>
                  <button type="button" className="wk-link-btn" onClick={() => keep(list.filter((_, i) => i !== at))}>{t('common.remove')}</button>
                </li>
              ))}
            </ul>
          )}
          {list.length > 0 && <p className="wk-hint">{t('chat.seat.queued')}</p>}
          <form className="wk-form" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <label className="wk-field">
              <span>{list.length === 0 ? t('chat.seat.canWrite') : t('chat.seat.addMore')}</span>
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="wk-actions">
              <button type="submit" className="wk-btn" disabled={text.trim() === ''}>{t('chat.seat.leave')}</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

function SeatChatRoom({ seat, chat, identity }: { seat: SeatView; chat: Ready; identity: SeatIdentity | null }) {
  const t = useT();
  const { token, seatId } = seat;
  const { chatId } = chat.row;
  const keys = chat.keys;
  const endpoint = chatEndpoint(chatId, token);
  /* 2026-12-03 — gelesen nur nach einer Geste im Chat, bis zur sichtbaren Nachricht (`useSeenGate`). */
  const seen = useSeenGate<HTMLDivElement>(endpoint);
  const extras = useChatExtras(endpoint);
  const chrome = useChatChrome({ endpoint, extras, keys });

  const [shown, setShown] = useState<readonly Shown[] | undefined>(undefined);
  const [more, setMore] = useState(false);
  /* 0102 — bis wann er gelesen hatte, als die Rozmowa aufging: danach steht „Nieprzeczytane" (einmal gemerkt, es rückt beim Lesen nicht mit). */
  const [unreadAfter] = useState<string | null>(chat.row.readAt ?? null);
  /* 0095 — wer hier spricht, ist die Person dieses Platzes: ihr Name (aus dem Formular oder dem Link), nicht ein frei getippter. */
  const signed = (seat.recipientName ?? '').trim();
  const via = seat.via;
  const [failed, setFailed] = useState<string | null>(null);

  /* 0068 — Tematy auch hier: lesen, filtern, hineinschreiben, eines aufmachen. */
  const [topics, setTopics] = useState<readonly Topic[]>([]);
  const [topic, setTopic] = useState<string | null>(null);
  const lookTopics = useCallback(async () => {
    if (keys.size === 0) return;
    try { setTopics(await openTopics(keys, (await loadTopics(endpoint)).topics)); } catch { /* ohne Themen */ }
  }, [endpoint, keys]);
  useEffect(() => {
    void lookTopics();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void lookTopics(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [lookTopics]);

  /* 0062 — worauf geantwortet und was bearbeitet wird. */
  const [reply, setReply] = useState<ReplyTarget | null>(null);
  const [editing, setEditing] = useState<{ message: SealedMessage; opened: Opened } | null>(null);
  const composer = useRef<ComposerHandle | null>(null);

  /* 0058 — die Geschichte, und bis wann Änderungen geholt sind. */
  const [history, setHistory] = useState<{
    load: () => Promise<{ versions: readonly SealedVersion[] }>;
    open: (version: SealedVersion) => Promise<Opened | null>;
  } | null>(null);
  const asOf = useRef<string | null>(null);

  const open = useCallback(async (messages: readonly SealedMessage[]) =>
    Promise.all(messages.map(async (message) => ({ message, opened: await openMessage(keys, message) }))), [keys]);

  /* 0059 — was sich an schon gezeigten Nachrichten geändert hat: an ihrer Stelle ersetzen. */
  const pullChanged = useCallback(async () => {
    if (asOf.current === null) return;
    const { messages, asOf: at } = await loadSeatMessages(token, chatId, { changed: asOf.current });
    if (at !== undefined) asOf.current = at;
    if (messages.length === 0) return;
    const opened = await open(messages);
    setShown((was) => (was ?? []).map((w) => opened.find((o) => o.message.messageId === w.message.messageId) ?? w));
  }, [token, chatId, open]);

  /* Das erste Bild — sobald der Schlüssel da ist. */
  useEffect(() => {
    if (keys.size === 0) return;
    let alive = true;
    void (async () => {
      try {
        const { messages, asOf: at } = await loadSeatMessages(token, chatId);
        const opened = await open(messages);
        if (!alive) return;
        asOf.current = at ?? null;
        setShown(opened);
        setMore(messages.length >= 60);
      } catch (e) {
        if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('chat.seat.loadFailed'));
      }
    })();
    return () => { alive = false; };
  }, [token, chatId, keys, open]);

  /* Nachladen, alle paar Sekunden, solange die Seite sichtbar ist. */
  const list = shown ?? [];
  const last = list.length === 0 ? null : list[list.length - 1].message.createdAt;
  const lastId = list.length > 0 ? list[list.length - 1].message.messageId : undefined;
  const loaded = shown !== undefined;
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void (async () => {
        try {
          const { messages } = await loadSeatMessages(token, chatId, last === null ? {} : { after: last, afterId: lastId });
          if (messages.length > 0) {
            const opened = await open(messages);
            setShown((was) => [...(was ?? []), ...opened.filter((o) => !(was ?? []).some((w) => w.message.messageId === o.message.messageId))]);
          }
          await pullChanged();
        } catch {
          // Beim nächsten Mal wieder.
        }
      })();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loaded, token, chatId, last, lastId, open, pullChanged]);

  /*
   * 0081 — WAS WARTETE, GEHT JETZT HINAUS: sobald der Schlüssel da ist, die
   * Identität steht und das erste Bild geladen ist — einmal, der Reihe nach.
   */
  const flushing = useRef(false);
  useEffect(() => {
    if (keys.size === 0 || identity === null || !loaded || flushing.current) return;
    const waiting = queuedFor(seatId, chatId);
    const signedAs = (seat.recipientName ?? '').trim();
    if (waiting.length === 0 || signedAs === '') return;
    flushing.current = true;
    void (async () => {
      let left = [...waiting];
      try {
        for (const one of waiting) {
          const done = await sendSeatMessage(token, seatId, chatId, keys, identity, one.text, signedAs, { via: seat.via });
          left = left.slice(1);
          keepQueued(seatId, chatId, left);
          setShown((was) => [...(was ?? []), {
            message: { messageId: done.messageId, authorRoleId: null, authorSeatId: seatId, epoch: done.epoch, bodySealed: '', createdAt: done.createdAt, deletedAt: null, topicId: null },
            opened: { text: one.text, name: signedAs, via: seat.via }
          }]);
        }
      } catch (e) {
        setFailed(e instanceof WorkspaceError ? e.message : t('chat.seat.queuedFailed'));
      } finally {
        flushing.current = false;
      }
    })();
  }, [keys, identity, loaded, token, seatId, chatId, seat.recipientName, seat.via]);

  const earlier = useCallback(async () => {
    const first = shown?.[0];
    if (first === undefined) return;
    const { messages } = await loadSeatMessages(token, chatId, { before: first.message.createdAt, beforeId: first.message.messageId });
    const opened = await open(messages);
    setShown((was) => [...opened, ...(was ?? [])]);
    setMore(messages.length >= 60);
  }, [token, chatId, shown, open]);

  if (keys.size === 0) return <Waiting seat={seat} row={chat.row} />;

  const mine = (message: SealedMessage) => message.authorSeatId === seatId;
  /* 0170 — somebody who does not show their name in this group writes without it, and is told so where they write. */
  const unnamed = chat.row.unnamed === true;
  const signedLabel = via === null ? signed : `${signed} (${via})`;

  /* Wer schreibt: ich, ein anderer mit Link, oder jemand aus der Gruppe mit Konto. */
  const rules: MessageRules = {
    mine,
    /* 0095 — „Anna Nowak (Rada)": die Person, und die Rolle oder der Link, durch die sie spricht — wie sie es in der Nachricht sagt. */
    author: (message, opened) => (mine(message) ? t('chat.you')
      : opened === null && message.authorSeatId === null ? t('chat.seat.leader')
      : authorText(messageAuthor(message, opened, { name: () => null }))),
    note: (message) => (message.authorSeatId !== null && !mine(message) ? t('chat.link.fromLink') : null),
    canEdit: (message, opened) => mine(message) && message.deletedAt === null && opened !== null && identity !== null,
    canDelete: (message) => mine(message) && message.deletedAt === null,
    canRestore: (message) => message.deletedAt !== null && mine(message) && message.deletedBy === 'author',
    canPin: false,
    group: true,
    receipts: true
  };

  const on: MessageHandlers = {
    reply: (message, opened, author) => { setEditing(null); setReply({ id: message.messageId, text: opened.text, author }); },
    edit: (message, opened) => { setReply(null); setEditing({ message, opened }); },
    remove: async (message) => {
      await deleteSeatMessage(token, message.messageId);
      setShown((was) => withDelete(was ?? [], message.messageId, 'author'));
    },
    restore: async (message) => { await restoreSeatMessage(token, message.messageId); await pullChanged(); },
    history: (message) => setHistory({
      load: () => loadSeatVersions(token, message.messageId),
      open: (version) => openVersion(keys, message.messageId, authorOf(message), version)
    })
  };

  const send = async (body: string, options: SendOptions) => {
    if (identity === null) throw new WorkspaceError(t('chat.seat.stillOpening'));
    if (signed === '') throw new WorkspaceError(t('chat.seat.introduceFirst'));
    const done = await sendSeatMessage(token, seatId, chatId, keys, identity, body, signed, { ...options, topicId: topic, via });
    if (options.sendAt === undefined && options.whenOnline !== true) {
      setShown((was) => [...(was ?? []), {
        message: { messageId: done.messageId, authorRoleId: null, authorSeatId: seatId, epoch: done.epoch, bodySealed: '', createdAt: done.createdAt, deletedAt: null, topicId: topic },
        opened: { text: body, name: signed, ...options, via }
      }]);
    }
  };

  const saveEdit = async (text: string) => {
    if (editing === null || identity === null) return;
    const { message, opened } = editing;
    const done = await editSeatMessage(token, seatId, chat.row.chatId, message.messageId, keys, identity, text, opened.name, (message.version ?? 1) + 1, opened);
    setShown((was) => withEdit(was ?? [], message.messageId, done, text));
    setEditing(null);
  };

  const subtitle = chrome.status.typing ? <span className="ch-typing">{t('chat.room.someoneTyping')}</span>
    : chat.row.kind === 'seat' ? t('chat.seat.subSeat', { area: chat.row.areaName })
    : chat.row.kind === 'channel' || chrome.status.channel ? t('chat.seat.subChannel', { area: chat.row.areaName }) : t('chat.seat.subGroup', { area: chat.row.areaName });
  /* 0111 — und wer von den anderen gerade in der App ist (wer es teilt). */
  const subtitleLine = typeof subtitle === 'string' && chrome.presence !== null ? `${subtitle} · ${chrome.presence}` : subtitle;
  const listens = chat.row.kind === 'channel' || extras.features?.canWrite === false;

  /* 0095 — KEIN NAME AM PLATZ: dann zuerst vorstellen (Imię, Nazwisko) — er bleibt am Platz, für jede Rozmowa. */
  const nameBar = signed === '' && !listens ? <IntroduceSeat seat={seat} compact /> : null;

  return (
    <div ref={seen.ref} className="ch-room is-embedded wk-seat-chat-room">
      <ChatHeader compact subtitle={subtitleLine} menu={chrome.items} search={extras.search} onSearch={extras.setSearch} quiet={chrome.status.quiet} />
      {chrome.banner}
      {failed !== null && <p className="ch-bar is-error">{failed}</p>}

      <TopicBar topics={topics} current={topic} canCreate={identity !== null && !listens} canManage={false}
        onPick={setTopic}
        onCreate={async (title) => { const id = await createTopic(endpoint, keys, title, null); await lookTopics(); setTopic(id); }} />

      <ChatLog
        endpoint={endpoint}
        items={topic === null || shown === undefined ? shown : shown.filter((one) => one.message.topicId === topic)}
        features={extras.features}
        matches={extras.matches}
        rules={rules}
        on={on}
        more={more}
        onEarlier={earlier}
        empty={t('chat.room.empty')}
        onFiles={(files) => composer.current?.addFiles(files)}
        unreadAfter={unreadAfter}
        search={extras.search}
        filter={extras.filter}
        shelf={chrome.shelf}
      />

      <Composer
        ref={composer}
        endpoint={endpoint}
        onlineSend={chrome.onlineSend}
        readOnly={listens ? t('chat.room.channelOnlyRead') : null}
        placeholder={unnamed ? t('chat.room.withoutName') : signed !== '' ? t('chat.room.messageAs', { name: signedLabel }) : t('chat.chrome.message')}
        reply={reply}
        onClearReply={() => setReply(null)}
        editing={editing === null ? null : { id: editing.message.messageId, text: editing.opened.text }}
        onCancelEdit={() => setEditing(null)}
        onSaveEdit={saveEdit}
        onSend={send}
        onEditLast={() => {
          const one = lastEditable(list, rules.canEdit);
          if (one !== null && one.opened !== null) on.edit(one.message, one.opened);
        }}
        onScheduled={chrome.scheduled.refresh}
        before={<>{nameBar}{chrome.chip}</>}
        blocked={signed === '' ? t('chat.seat.introduceFirst') : identity === null ? t('chat.seat.stillOpening') : null}
        sendAs={signed !== '' ? (
          <span className="ch-sendas" title={t('chat.speaker.writingAs', { name: signedLabel })} aria-label={t('chat.speaker.writingAs', { name: signedLabel })}>
            <Avatar seed={seatId} name={signed} size="sm" />
          </span>
        ) : null}
      />

      {chrome.dialogs}
      {history !== null && <HistoryDialog load={history.load} open={history.open} onClose={() => setHistory(null)} />}
    </div>
  );
}

/**
 * 0095 — PRZEDSTAW SIĘ: ein Platz ohne Namen (von der Kanzlei ohne Namen
 * ausgestellt, ein altes Formular) nennt hier Vor- und Nachnamen. In einer
 * Rozmowa spricht eine Person; der Name bleibt am Platz, für jede Rozmowa —
 * ändern kann ihn danach nur die Kanzlei.
 */
function IntroduceSeat({ seat, compact = false }: { seat: SeatView; compact?: boolean }) {
  const t = useT();
  const was = chatNameFor(seat.seatId)?.trim() ?? '';
  const cut = was.lastIndexOf(' ');
  const [given, setGiven] = useState(cut > 0 ? was.slice(0, cut) : was);
  const [surname, setSurname] = useState(cut > 0 ? was.slice(cut + 1) : '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      if (seat.seatKey === null) throw new WorkspaceError(t('chat.seat.noSeatKey'));
      await nameSeat(seat.token, seat.seatId, seat.seatKey, given.trim(), surname.trim());
      seat.reload();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('chat.prefs.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={compact ? 'ch-namebar wk-introduce' : 'wk-form wk-introduce'} data-introduce=""
      onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="wk-hint">{t('chat.seat.introduceHint')}</p>
      <label className="wk-field">
        <span>{t('chat.link.given')}</span>
        <input value={given} maxLength={80} autoComplete="given-name" data-introduce-given="" onChange={(e) => setGiven(e.target.value)} />
      </label>
      <label className="wk-field">
        <span>{t('chat.link.surname')}</span>
        <input value={surname} maxLength={100} autoComplete="family-name" data-introduce-surname="" onChange={(e) => setSurname(e.target.value)} />
      </label>
      {failed !== null && <p className="wk-error">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy || given.trim() === '' || surname.trim() === ''}>{busy ? t('common.saving') : t('common.done')}</button>
      </div>
    </form>
  );
}
