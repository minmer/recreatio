/**
 * Eine Rozmowa: Nachrichten, Schreiben, Themen, Aufgaben und Termine aus einer Nachricht; „Usuń rozmowę".
 */

import { useHeld } from '../importPage/held';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type CalendarRow, loadCalendars } from '../calendar/calendar';
import { EventDialog } from '../calendar/EventDialog';
import { TaskDialog } from '../calendar/TaskDialog';
import { keptFirst } from '../core/copies';
import type { Me as Person } from '../core/me';
import { rich, useT } from '../core/i18n';
import { useRemembered } from '../core/prefs';
import { WorkspaceError } from '../core/session';
import { nameOf } from '../roles/RolePicker';
import { personRef, type PersonRef } from '../people/refs';
import { viewPath } from '../routes';
import { later } from '../ui/later';
import { toast } from '../ui/dialogs';
import { Modal } from '../ui/Modal';
import { CHATS_CHANGED, type ChatDetail, type Opened, type SealedMessage, type SealedVersion, type SendOptions, authorOf, deleteMessage, editMessage, fixedPolicy, loadVersions, markRead, moderatesIn, openVersion, removeChat, restoreMessage, sendMessage, setMemberName } from './chat';
import { authorText, chooseSpeaker, isMine, messageAuthor, speakerKey, speakerText, speakersOf, throughRole } from './chatAuthor';
import { useChatChrome } from './ChatChrome';
import { ForwardDialog, useChatExtras } from './ChatExtras';
import { chatEndpoint, useSeenGate } from './chatFeatures';
import { Avatar, ChatHeader, type MenuItem } from './ChatKit';
import { RoomLoading } from './ChatLoading';
import { Loading } from '../ui/Loading';
import { ChatLog, type MessageHandlers, type MessageRules, lastEditable, withDelete, withEdit } from './ChatLog';
import { ChatSettings } from './ChatSettings';
import { type Me, shortTitle, titleOfArea, useAreas } from './chatShared';
import { type RemovalMode, removalOf } from './chatHidden';
import { useAboutPerson } from './ContactRuleParts';
import { makeRule, maybeShared, type RuleTarget } from './contactRules';
import { type Topic, collectToTopic, createTopic, loadTopics, openTopics, titleFrom } from './chatTopics';
import { Composer, type ComposerHandle, type ReplyTarget } from './Composer';
import { HistoryDialog } from './MessageBits';
import { SpeakerPick } from './SpeakerPick';
import { CollectToTopic, LinkedDialog, TopicBar } from './TopicBar';
import { rulesPath } from './RuleWay';
import { isUnnamed } from './unnamed';
import { useRoom } from './useRoom';

/* 2026-10-29 — „Rozmowa jako JSON" erst, wenn jemand es öffnet: das Fach zieht den Leser der Seiten nach sich. */
const ChatJsonDialog = later(() => import('./ChatJsonDialog').then((m) => m.ChatJsonDialog), null);

/* -- Eine Rozmowa -------------------------------------------------------------------- */

export function ChatRoom({ me, chatId }: { me: Me; chatId: string }) {
  const t = useT();
  const endpoint = chatEndpoint(chatId);
  /* 2026-12-03 — gelesen (auch das Lesezeichen des Kontos) nur nach einer Geste im Chat, bis zur sichtbaren Nachricht (`useSeenGate`). */
  const seen = useSeenGate<HTMLDivElement>(endpoint, (through) => { void markRead(chatId, through).catch(() => undefined); });
  /* 0076 — gemeldet wird über `notify.ts` (die Glocke), nicht noch einmal hier. */
  const extras = useChatExtras(endpoint, { notify: false });
  const areas = useAreas();
  /* 2026-12-20 — die Rozmowa, ihre Schlüssel (`talk`: die der Nachrichten, aus denen des Bereichs abgeleitet, 0053) und ihr Verlauf. */
  const room = useRoom({ ring: me.ring, chatId });
  const { chat, area: keys, talk, names, shown, setShown, more, failed, unreadAfter, look: lookChat, pullChanged, earlier } = room;
  const [settings, setSettings] = useState(false);

  /* 0062 — worauf geantwortet, was bearbeitet, was weitergegeben wird; bis wann gelesen war. */
  const [reply, setReply] = useState<ReplyTarget | null>(null);
  const [editing, setEditing] = useState<{ message: SealedMessage; opened: Opened } | null>(null);
  const [forward, setForward] = useState<Opened | null>(null);
  const composer = useRef<ComposerHandle | null>(null);

  /* 0058 — welche Geschichte offen ist. */
  const [history, setHistory] = useState<{
    load: () => Promise<{ versions: readonly SealedVersion[] }>;
    open: (version: SealedVersion) => Promise<Opened | null>;
  } | null>(null);

  /* Als wen zuletzt — dieselbe Wahl wie auf der Seite (`chat.as.<id>`); sonst die eigene Person. */
  const [picked, setAs] = useRemembered(`chat.as.${chatId}`, '');

  /*
   * 0068 — TEMATY: welche es gibt, welches gewählt ist (Filter und Ziel),
   * und was aus einer Nachricht entsteht (Aufgabe, Termin) oder wohin sie wandert.
   */
  const [topics, setTopics] = useState<readonly Topic[]>([]);
  const [topic, setTopic] = useRemembered(`chat.topic.${chatId}`, '');
  const [linked, setLinked] = useState(false);
  /* 0105 — „Usuń rozmowę": erst fragen. */
  const [removing, setRemoving] = useState(false);
  /* 2026-10-29 — „Rozmowa jako JSON". */
  const [json, setJson] = useState(false);
  const held = useHeld();
  useEffect(() => { if (held?.id === 'chat') setJson(true); }, [held]);
  const [taskFrom, setTaskFrom] = useState<{ message: SealedMessage; opened: Opened } | null>(null);
  const [eventFrom, setEventFrom] = useState<{ message: SealedMessage; opened: Opened; calendars: readonly CalendarRow[] } | null>(null);
  /* 0101 — was gerade in ein Thema zusammengetragen wird (eine Nachricht oder die markierten), und was danach gesagt wird. */
  const [collecting, setCollecting] = useState<{ readonly messages: readonly SealedMessage[]; readonly done: () => void } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (note === null) return undefined;
    const timer = window.setTimeout(() => setNote(null), 5000);
    return () => window.clearTimeout(timer);
  }, [note]);

  /*
   * SICH VORSTELLEN — einmal, sobald der Dienst gesagt hat, wie es steht. Wer hier schreibt und in diesem Bereich noch
   * keinen Namen trägt, bekommt den eigenen: sonst sähen die anderen an
   * seinen Nachrichten nur eine Kennung.
   *
   * 0095 — und WER DURCH EINE ROLLE spricht, stellt sich als Person vor:
   * „Anna Nowak (Rada)" — ihr Name unter dem Schlüssel des Bereichs (die
   * Namen liegen unter ihm, nicht unter dem der Rozmowa).
   */
  const introduced = useRef(new Set<string>());
  useEffect(() => {
    if (!room.confirmed || chat == null) return;
    const introduce = new Set([...chat.writers, ...speakersOf(chat.writers, me.graph, (id) => me.ring.maySign(id)).map((one) => one.personId)]);
    for (const roleId of introduce) {
      if (introduced.current.has(roleId) || isUnnamed(chat.chatId, roleId) || chat.names.some((n) => n.roleId === roleId)) continue;
      const mine = me.names.get(roleId);
      if (mine === undefined) continue;
      introduced.current.add(roleId);
      void setMemberName(chat.areaId, keys, roleId, mine, roleId).catch(() => undefined);
    }
  }, [room.confirmed, chat, keys, me.names, me.graph, me.ring]);

  /* 0068 — die Themen: beim Öffnen, nach jeder Änderung, und alle 30 s (sie ändern sich selten). */
  const lookTopics = useCallback(async () => {
    if (talk.size === 0) return;
    try {
      await keptFirst(async (from) => openTopics(talk, (await loadTopics(endpoint, from)).topics), setTopics);
    } catch {
      // Ohne Themen bleibt die Rozmowa, wie sie war.
    }
  }, [endpoint, talk]);
  useEffect(() => {
    void lookTopics();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void lookTopics(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [lookTopics]);

  const moderates = moderatesIn(chat);
  /* 0080 — in der Rozmowa des Bereichs und im Kanał sagt die Art, wer schreibt: dort gibt es keine Zasada zum Umstellen. */
  const chrome = useChatChrome({ endpoint, extras, keys: talk, canModerate: moderates && chat != null && !fixedPolicy(chat.kind), onPolicy: () => void lookChat() });

  /*
   * 0095 — WER SPRICHT: eine Rolle, die hier schreibt, und eine eigene Person,
   * die sie hält. Die Wahl merkt sich die Rozmowa (`rola|osoba`).
   */
  const speakers = useMemo(() => (chat == null ? [] : speakersOf(chat.writers, me.graph, (id) => me.ring.maySign(id))),
    [chat, me.graph, me.ring]);
  const speaker = chooseSpeaker(speakers, picked);
  const as = speaker?.roleId ?? '';
  /* Schreiben dürfte eine Rolle, aber keine eigene Person hält sie — dann fehlt die Person. */
  const noPerson = chat != null && speakers.length === 0 && chat.writers.some((id) => me.ring.maySign(id));
  /* 2026-10-29 — eine eigene Person schreibt hier (ein Kanał kann es trotzdem verbieten) — für den Import als JSON. */
  const writes = speaker !== null && extras.features?.canWrite !== false;

  const other = chat?.kind === 'direct' ? chat.members.find((m) => !me.ring.has(m.roleId)) : undefined;
  const seatChat = chat?.kind === 'seat';
  /* 2026-12-25 — mit einem Menschen: sein Name im Kopf öffnet sein Fenster (der Platz aus dem Formular, die Person). */
  const titlePerson = chat == null ? undefined : seatChat
    ? { refs: [personRef('seat', chat.seatId ?? chat.seats[0]?.seatId)], hint: { name: chat.seats[0]?.name, areaId: chat.seatAreaId ?? chat.areaId } }
    : other !== undefined && (other.kind === 'person' || other.kind === 'account')
      ? { refs: [personRef('person', other.roleId)], hint: { name: nameOf(other.roleId, other.kind, names, me.names), areaId: chat.areaId } }
      : undefined;
  /* 0170 — the one human at the other end: "No new conversation" and "Report this person". An office with several people is nobody. */
  const them: RuleTarget | null = titlePerson === undefined ? null
    : { name: titlePerson.hint.name ?? '', refs: titlePerson.refs.filter((r): r is PersonRef => r !== null), chatId };
  const aboutThem = useAboutPerson(them, { leaders: seatChat, onMade: seatChat ? () => { window.location.hash = viewPath('chat'); } : undefined });

  if (chat === undefined) return <RoomLoading id={chatId} load={room.load} />;
  if (chat === null) {
    return (
      <div className="ch-page">
        <p><a className="wk-link" href={viewPath('chat')}>{t('chat.new.back')}</a></p>
        <p className="wk-error">{failed ?? t('chat.room.notFound')}</p>
      </div>
    );
  }

  const self = chat.kind === 'self';
  const title = self ? t('chat.title.notes')
    : seatChat ? t('chat.title.seat', { name: chat.seats[0]?.name ?? t('chat.title.formPerson') })
    : other !== undefined ? nameOf(other.roleId, other.kind, names, me.names)
    : chat.kind === 'channel' ? t('chat.title.channel', { name: titleOfArea(areas, chat.areaId, chat.areaName) })
    : titleOfArea(areas, chat.areaId, chat.areaName);
  /* 0068 — das gewählte Thema, wenn es das noch gibt. */
  const currentTopic = topic !== '' && topics.some((tp) => tp.topicId === topic) ? topic : null;
  const person = me.roles.find((r) => r.kind === 'person') ?? null;
  const asPerson: Person | null = person === null ? null : { ring: me.ring, roles: me.roles, person, names: me.names };
  const kindOf = (roleId: string) => chat.members.find((m) => m.roleId === roleId)?.kind;
  const known = (id: string) => names.get(id) ?? me.names.get(id) ?? null;
  /* 0095 — meine: die Rolle UND die Person, die durch sie sprach. */
  const mine = (message: SealedMessage) => isMine(message, (id) => me.ring.has(id));
  const persons = new Set(speakers.map((one) => one.personId));

  /*
   * WER SCHREIBT. Eine Rolle heisst, wie der Bereich sie nennt — sonst wie sie
   * sich in der Nachricht selbst nennt. Ein Platz heisst, wie er sich nennt,
   * sonst wie die Kanzlei ihn am Platz führt. Die eigenen: „Ty" — mit Namen,
   * wenn ich hier als mehr als eine Rolle schreibe.
   */
  const authorOfMessage = (message: SealedMessage, opened: Opened | null) => messageAuthor(message, opened, {
    name: (id) => names.get(id) ?? me.names.get(id) ?? (message.authorPersonId == null && id === message.authorRoleId && opened?.name == null ? nameOf(id, kindOf(id), names, me.names) : null),
    seat: (seatId) => chat.seats.find((one) => one.seatId === seatId)
  });
  const authorName = (message: SealedMessage, opened: Opened | null) => {
    const author = authorOfMessage(message, opened);
    /*
     * Die eigenen: „Ty" — mit der Rolle, wenn durch sie geschrieben; mit dem
     * Namen, wenn hier mehr als eine eigene Person spricht (die eines Kindes).
     */
    if (mine(message)) return persons.size > 1 ? `${authorText(author)} · ${t('chat.you')}` : author.via === null ? t('chat.you') : `${t('chat.you')} (${author.via})`;
    return authorText(author);
  };

  const rules: MessageRules = {
    mine,
    author: authorName,
    person: (message, opened) => ({ name: authorOfMessage(message, opened).name, areaId: chat.areaId }),
    note: (message) => (message.authorSeatId !== null ? t('chat.link.fromLink') : null),
    /* 0058 — bearbeiten nur die eigene; zurückholen der Verfasser (wenn er selbst löschte) oder wer moderiert. */
    canEdit: (message, opened) => mine(message) && message.deletedAt === null && opened !== null && chat.writers.includes(message.authorRoleId ?? ''),
    canDelete: (message) => message.deletedAt === null && (mine(message) || moderates),
    canRestore: (message) => message.deletedAt !== null && ((mine(message) && message.deletedBy === 'author') || moderates),
    canPin: moderates,
    group: chat.kind === 'group' || chat.kind === 'area' || chat.kind === 'channel',
    receipts: !self
  };

  /* In Themen ordnen kann, wer eins anlegen darf — oder wo es schon welche gibt. */
  const fileable = (speakers.length > 0 && !self) || topics.length > 0;

  const on: MessageHandlers = {
    reply: (message, opened, author) => { setEditing(null); setReply({ id: message.messageId, text: opened.text, author }); },
    edit: (message, opened) => { setReply(null); setEditing({ message, opened }); },
    remove: async (message) => {
      await deleteMessage(message.messageId);
      setShown((was) => withDelete(was ?? [], message.messageId, mine(message) ? 'author' : 'moderator'));
    },
    restore: async (message) => { await restoreMessage(message.messageId); await pullChanged(); },
    history: (message) => setHistory({
      load: () => loadVersions(message.messageId),
      open: (version) => openVersion(talk, message.messageId, authorOf(message), version)
    }),
    forward: (opened) => setForward(opened),

    /* 0066/0070 — aus einer Nachricht: eine Aufgabe, ein Termin. 0068 — in ein Thema. */
    task: asPerson === null ? undefined : (message, opened) => setTaskFrom({ message, opened }),
    appointment: asPerson === null ? undefined : (message, opened) => {
      void loadCalendars().then(({ calendars }) => setEventFrom({ message, opened, calendars })).catch(() => undefined);
    },
    moveTopic: !fileable ? undefined : (message) => setCollecting({ messages: [message], done: () => undefined }),

    /* 0101 — die markierten zusammen in ein Thema. */
    collect: !fileable ? undefined : (messages, done) => setCollecting({ messages, done })
  };

  const send = async (body: string, options: SendOptions) => {
    if (speaker === null) throw new WorkspaceError(noPerson ? t('chat.forward.needPerson') : t('chat.forward.readOnly'));
    /*
     * Die Person und, wenn durch eine Rolle, die Rolle reisen in der Nachricht
     * mit — für die, die die Namen des Bereichs nicht lesen (0053, 0095).
     */
    const name = known(speaker.personId);
    const via = throughRole(speaker) ? known(speaker.roleId) : null;
    /* 2026-12-20 — versiegelt wird mit dem, was der Dienst sagte, nie mit dem Schlüssel einer Abschrift (`useRoom`). */
    const { talk: newest } = await room.settled();
    const done = await sendMessage(me.ring, chat.chatId, newest, speaker.roleId, body, name,
      { ...options, topicId: currentTopic, personId: speaker.personId, via });
    if (options.sendAt === undefined && options.whenOnline !== true) {
      setShown((was) => [...(was ?? []), {
        message: { messageId: done.messageId, authorRoleId: speaker.roleId, authorPersonId: speaker.personId, authorSeatId: null, epoch: done.epoch, bodySealed: '', createdAt: done.createdAt, deletedAt: null, topicId: currentTopic },
        opened: { text: body, name, ...options, via }
      }]);
    }
  };

  const saveEdit = async (text: string) => {
    if (editing === null) return;
    const { message, opened } = editing;
    const { talk: newest } = await room.settled();
    const done = await editMessage(me.ring, chat.chatId, message.messageId, newest, message.authorRoleId!, text, opened.name, (message.version ?? 1) + 1, opened, message.authorPersonId ?? null);
    setShown((was) => withEdit(was ?? [], message.messageId, done, text));
    setEditing(null);
  };

  /* Unter dem Namen: wer gerade schreibt, sonst wer dabei ist. */
  const n = chat.members.length;
  const theirs = other === undefined ? undefined : extras.features?.receipts.find((r) => r.roleIds.includes(other.roleId))?.available;
  const subtitle = chrome.status.typing ? <span className="ch-typing">{chat.kind === 'direct' ? t('chat.room.typing') : t('chat.room.someoneTyping')}</span>
    : self ? t('chat.room.selfSub')
    /* 0111 — „online" / „ostatnio w aplikacji" geht vor den Godziny dostępności (wenn der andere es teilt). */
    : chat.kind === 'direct' ? (chrome.presence ?? (theirs === true ? t('chat.room.available') : theirs === false ? t('chat.room.away') : t('chat.list.kindDirect')))
    : [
      t('chat.room.members', { count: n }),
      chat.seats.length > 0 ? t('chat.list.withLink', { count: chat.seats.length }) : null,
      chrome.status.channel ? t('chat.room.channel') : null,
      chrome.status.available + chrome.status.away > 0 ? t('chat.room.availableN', { count: chrome.status.available }) : null,
      chrome.presence
    ].filter(Boolean).join(' · ');

  const menu: MenuItem[] = [
    ...chrome.items,
    { label: t('chat.room.linked'), icon: 'check' as const, onSelect: () => setLinked(true) },
    /* 2026-10-29 — die Rozmowa als JSON: Export für jeden Leser; Import (`chatJson.ts`) für wer schreibt oder moderiert. */
    { label: t('chat.room.json'), icon: 'braces' as const, onSelect: () => setJson(true) },
    ...(self ? [] : [{ label: t('chat.room.settings'), icon: 'users' as const, onSelect: () => setSettings(true) }]),
    { label: self ? t('chat.room.privateArea') : t('chat.settings.area'), icon: 'area', onSelect: () => { window.location.hash = viewPath('areas', chat.areaId); } },
    ...aboutThem.items,
    /* 0105 — wer den Bereich führt (zu zweit: jeder der beiden) löscht die Rozmowa für alle; 2026-12-23: zu zweit nur für sich. */
    ...(moderates || (chat.kind === 'direct' && chat.writers.length > 0)
      ? [{ label: t('chat.room.remove'), icon: 'trash' as const, danger: true, onSelect: () => setRemoving(true) }]
      : [])
  ];

  /* 0170 — a rule of mine stands: writing would only be refused. */
  const readOnly = aboutThem.stands ? t('contactRules.stands') : noPerson ? t('chat.room.needPerson')
    : speakers.length === 0 ? (chat.kind === 'channel' ? t('chat.room.channelRead') : t('chat.forward.readOnly'))
    : extras.features?.canWrite === false ? t('chat.room.channelOnlyRead')
    : null;

  return (
    <div ref={seen.ref} className="ch-room">
      <ChatHeader
        back={viewPath('chat')}
        title={shortTitle(chat.kind, title)}
        person={titlePerson}
        avatar={<Avatar seed={self ? 'self' : other?.roleId ?? chat.chatId} name={title} icon={self ? 'bookmark' : undefined} />}
        subtitle={subtitle}
        menu={menu}
        search={extras.search}
        onSearch={extras.setSearch}
        quiet={chrome.status.quiet}
      />
      {chrome.banner}
      {failed !== null && <p className="ch-bar is-error">{failed}</p>}
      {aboutThem.stands && (
        <p className="ch-bar" role="status" data-rule-stands="">
          <span>{t('contactRules.stands')} <a className="wk-link" href={rulesPath()}>{t('contactRules.toList')}</a></span>
        </p>
      )}
      {note !== null && <p className="ch-bar" role="status" data-chat-note="">{note}</p>}

      {/* 0068 — Tematy: Filter und Ziel des Schreibens. */}
      <TopicBar
        topics={topics}
        current={currentTopic}
        canCreate={speakers.length > 0 && !self}
        canManage={moderates || speakers.length > 0}
        onPick={(id) => setTopic(id ?? '')}
        onCreate={async (name) => { const id = await createTopic(endpoint, (await room.settled()).talk, name, as === '' ? null : as); await lookTopics(); setTopic(id); }}
        onChanged={() => void lookTopics()}
      />

      <ChatLog
        endpoint={endpoint}
        items={currentTopic === null || shown === undefined ? shown : shown.filter((one) => one.message.topicId === currentTopic)}
        features={extras.features}
        matches={extras.matches}
        rules={rules}
        on={on}
        more={more}
        onEarlier={earlier}
        empty={self ? t('chat.room.selfEmpty') : t('chat.room.empty')}
        onFiles={(files) => composer.current?.addFiles(files)}
        unreadAfter={unreadAfter ?? null}
        settled={room.confirmed}
        loading={<RoomLoading id={chatId} load={room.load} />}
        search={extras.search}
        filter={extras.filter}
        shelf={chrome.shelf}
      />

      <Composer
        ref={composer}
        endpoint={endpoint}
        onlineSend={chrome.onlineSend}
        readOnly={readOnly}
        placeholder={speaker !== null && isUnnamed(chat.chatId, speaker.personId) ? t('chat.room.withoutName') : speaker !== null && speakers.length > 1 ? t('chat.room.messageAs', { name: speakerText(speaker, known) }) : self ? t('chat.room.note') : t('chat.chrome.message')}
        reply={reply}
        onClearReply={() => setReply(null)}
        editing={editing === null ? null : { id: editing.message.messageId, text: editing.opened.text }}
        onCancelEdit={() => setEditing(null)}
        onSaveEdit={saveEdit}
        onSend={send}
        onEditLast={() => {
          const one = lastEditable(shown ?? [], rules.canEdit);
          if (one !== null && one.opened !== null) on.edit(one.message, one.opened);
        }}
        onScheduled={chrome.scheduled.refresh}
        before={chrome.chip}
        sendAs={speaker !== null && speakers.length > 1 ? <SpeakerPick speakers={speakers} speaker={speaker} name={known} onPick={(one) => setAs(speakerKey(one))} /> : null}
      />

      {chrome.dialogs}
      {settings && (
        <Modal title={chat.seats.length > 0 ? t('chat.room.settingsTitleSeats', { count: chat.members.length, seats: chat.seats.length }) : t('chat.room.settingsTitle', { count: chat.members.length })} wide onClose={() => setSettings(false)}>
          <ChatSettings me={me} chat={chat} names={names} keys={keys} onChanged={() => void lookChat(true)} />
        </Modal>
      )}
      {forward !== null && <ForwardDialog endpoint={endpoint} opened={forward} ring={me.ring} onClose={() => setForward(null)} />}

      {linked && <LinkedDialog ring={me.ring} chatId={chat.chatId} topics={topics} onClose={() => setLinked(false)} />}
      {json && (
        <ChatJsonDialog
          chat={chat}
          title={title}
          ring={me.ring}
          talk={talk}
          topics={topics}
          features={extras.features}
          scheduled={chrome.scheduled.list}
          speaker={speaker}
          speakerName={speaker === null ? null : speakerText(speaker, known)}
          personName={speaker === null ? null : known(speaker.personId)}
          via={speaker !== null && throughRole(speaker) ? known(speaker.roleId) : null}
          writes={writes}
          moderates={moderates}
          author={(message, opened) => authorText(authorOfMessage(message, opened))}
          mine={mine}
          mayFile={(message) => moderates || mine(message) || ((chat.kind === 'direct' || self) && writes)}
          topicBy={(tp) => (tp.createdByRoleId !== null ? known(tp.createdByRoleId)
            : tp.createdBySeatId !== null ? chat.seats.find((one) => one.seatId === tp.createdBySeatId)?.name ?? t('chat.author.linkPerson') : null)}
          topicMayChange={(tp) => moderates || (tp.createdByRoleId !== null ? me.ring.has(tp.createdByRoleId) : writes)}
          onImported={(moved) => {
            if (moved.size > 0) {
              setShown((was) => (was ?? []).map((w) => (moved.has(w.message.messageId) ? { ...w, message: { ...w.message, topicId: moved.get(w.message.messageId) ?? null } } : w)));
            }
            void lookTopics();
            void extras.refresh().catch(() => undefined);
            chrome.scheduled.refresh();
          }}
          onClose={() => setJson(false)}
        />
      )}
      {removing && <RemoveChat chatId={chat.chatId} title={title} kind={chat.kind} seats={chat.seats.length} them={aboutThem.atRemove} onClose={() => setRemoving(false)} />}
      {aboutThem.view}
      {collecting !== null && (
        <CollectToTopic count={collecting.messages.length} topics={topics} canCreate={speakers.length > 0 && !self}
          onClose={() => setCollecting(null)}
          onCollect={async (target) => {
            const topicId = 'title' in target ? await createTopic(endpoint, (await room.settled()).talk, target.title, as === '' ? null : as) : target.topicId;
            const done = await collectToTopic(chat.chatId, collecting.messages.map((m) => m.messageId), topicId);
            const moved = new Set(done.moved);
            setShown((was) => (was ?? []).map((w) => (moved.has(w.message.messageId) ? { ...w, message: { ...w.message, topicId } } : w)));
            await lookTopics();
            const name = topicId === null ? null : 'title' in target ? target.title : topics.find((tp) => tp.topicId === topicId)?.title ?? t('chat.room.topic');
            collecting.done();
            setCollecting(null);
            setNote((name === null ? t('chat.room.movedOut', { count: moved.size }) : t('chat.room.movedInto', { count: moved.size, name }))
              + (done.notYours > 0 ? ` ${t('chat.room.notYours', { count: done.notYours })}` : ''));
          }} />
      )}
      {taskFrom !== null && asPerson !== null && (
        <TaskDialog me={asPerson} areas={areas} task={null}
          initialTitle={titleFrom(taskFrom.opened.text)}
          initialArea={areas.some((a) => a.areaId === chat.areaId && (a.myLevel === 'write' || a.myLevel === 'admin')) ? chat.areaId : undefined}
          origin={{ chatId: chat.chatId, topicId: taskFrom.message.topicId ?? currentTopic, messageId: taskFrom.message.messageId }}
          onClose={() => setTaskFrom(null)} onSaved={() => void lookTopics()} />
      )}
      {eventFrom !== null && asPerson !== null && (
        <EventDialog me={asPerson} areas={areas} calendars={eventFrom.calendars}
          target={{
            at: 'new', allDay: false,
            start: new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 86_400_000),
            end: new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 86_400_000 + 3_600_000),
            calendarId: eventFrom.calendars.find((c) => c.areaId === chat.areaId && c.mayWrite === true)?.calendarId,
            title: titleFrom(eventFrom.opened.text),
            origin: { chatId: chat.chatId, topicId: eventFrom.message.topicId ?? currentTopic }
          }}
          onClose={() => setEventFrom(null)} onSaved={() => void lookTopics()} />
      )}
      {history !== null && <HistoryDialog load={history.load} open={history.open} onClose={() => setHistory(null)} />}
    </div>
  );
}

/**
 * 0105 — „USUŃ ROZMOWĘ": was geht und was bleibt, in Worten — und erst auf
 * einen zweiten, ausdrücklichen Klick. Danach steht die Liste da.
 *
 * 2026-12-23 — zu zweit fragt das Fenster erst den Dienst, was Löschen tut (`removalOf`): nur für mich — der andere
 * behält seine Kopie — oder (ohne Schalter, ein älterer Dienst) für beide, wie bisher. Was es sagt, schickt es mit;
 * passt es inzwischen nicht mehr (409), steht der neue Text da, und es braucht einen neuen Klick.
 */
export function RemoveChat({ chatId, title, kind, seats, them, onClose }: {
  chatId: string;
  title: string;
  kind: ChatDetail['kind'];
  seats: number;
  /** 0170 — with exactly one person: "and no new conversation" can be chosen with it (one request, both or neither). */
  them: RuleTarget | null;
  onClose: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [mode, setMode] = useState<RemovalMode | null>(kind === 'direct' ? null : 'all');
  const [never, setNever] = useState(false);

  useEffect(() => {
    if (kind !== 'direct') return undefined;
    let alive = true;
    void removalOf(chatId).then((found) => { if (alive) setMode(found); });
    return () => { alive = false; };
  }, [chatId, kind]);

  const remove = async () => {
    if (mode === null) return;
    setBusy(true);
    setFailed(null);
    try {
      if (never && them !== null) {
        await makeRule(them, mode);
        toast(t('contactRules.made'), { kind: 'ok' });
      } else {
        await removeChat(chatId, mode);
      }
      window.dispatchEvent(new Event(CHATS_CHANGED));
      onClose();
      window.location.hash = viewPath('chat');
    } catch (e) {
      if (e instanceof WorkspaceError && (e.verdict === 'mine' || e.verdict === 'all') && e.verdict !== mode) {
        setMode(e.verdict);
        setFailed(t('chat.room.removeChanged'));
      } else {
        setFailed(e instanceof WorkspaceError ? e.message : t('chat.room.removeFailed'));
      }
      setBusy(false);
    }
  };

  return (
    <Modal title={mode === 'mine' ? t('chat.room.removeAskMine') : t('chat.room.removeAsk')} onClose={onClose}>
      <div className="wk-form" data-remove-chat="" data-remove-mode={mode ?? ''}>
        {mode === null ? <Loading lines={1} label={t('common.loading')} /> : mode === 'mine' ? (
          <>
            <p>{rich(t('chat.room.removeTextMine', { title }), { b: (s, k) => <strong key={k}>{s}</strong> })}</p>
            {!never && <p>{t('chat.room.removeHintMine')}</p>}
          </>
        ) : (
          <>
            <p>
              {rich(t('chat.room.removeText', { title, also: `${kind === 'direct' ? t('chat.room.removeAlsoOther') : ''}${seats > 0 ? t('chat.room.removeAlsoSeats', { count: seats }) : ''}` }), { b: (s, k) => <strong key={k}>{s}</strong> })}
            </p>
            <p className="wk-hint">
              {kind === 'self'
                ? t('chat.room.removeSelfHint')
                : t('chat.room.removeHint')}
            </p>
          </>
        )}
        {them !== null && mode !== null && (
          <>
            <label className="wk-check">
              <input type="checkbox" checked={never} disabled={busy} data-remove-never="" onChange={(e) => setNever(e.target.checked)} />
              <span>{t('contactRules.tick')}</span>
            </label>
            {never && <p>{t('contactRules.tickedHint')}{maybeShared(them) && <> {t('contactRules.shared')}</>}</p>}
          </>
        )}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          {/* Der Fokus steht zuerst auf „Anuluj" — Enter löscht nichts aus Versehen. */}
          <button type="button" className="wk-link-btn" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="wk-btn wk-btn-danger" disabled={busy || mode === null} data-remove-chat-confirm="" onClick={() => void remove()}>
            {busy ? t('chat.askSetup.removing') : mode === 'mine' ? t('chat.room.removeMine') : t('chat.room.remove')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
