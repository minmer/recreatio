/**
 * ROZMOWY (0052) — Chats auf dem Kern der Bereiche.
 *
 * <b>Jeder Chat liegt an einem Bereich, und der Zugang IST der Bereich.</b>
 * Wer den Bereich lesen darf, liest mit; wer darin schreibt, schreibt; wer
 * darin hineinlässt, nimmt Menschen in den Chat. Hier gibt es deshalb keine
 * eigene Mitgliederliste und keine eigenen Schlüssel — nur die Wege, die der
 * Bereich schon hat (`joinArea`, `dropFromArea`), und eine zweite Tür dazu:
 * die Einstellungen des Chats.
 *
 * <code>
 *   area     ein bestehender Bereich bekommt seinen Chat
 *   group    für die Gruppe entsteht hier ein eigener Bereich
 *   direct   zu zweit — zwei Personen oder Rollen, ebenfalls mit Bereich
 *   self     Notatki (0062) — mit sich selbst, im eigenen Bereich der Person
 *   seat     (0069) mit EINEM Menschen vom Formular (einem Platz) — am Bereich
 *            des Platzes, sein Chatschlüssel geht nur an ihn
 * </code>
 *
 * <b>Der Dienst liest keine Nachricht.</b> Sie wird HIER versiegelt und von der
 * Rolle des Verfassers unterschrieben — über genau dieselben Bytes wie
 * `Kernel.MessageVersionRecord` (Version 1). Der Dienst prüft die
 * Unterschrift; fälschen kann er sie nicht.
 *
 * <b>Versiegelt unter dem CHATSCHLÜSSEL (0053)</b>, nicht unter dem des
 * Bereichs: abgeleitet aus dem Epochenschlüssel, je Chat und Epoche. Wer den
 * Bereich hält, rechnet ihn sich aus; der Mensch mit dem Link bekommt NUR ihn
 * (`seatChat.ts`) — unter dem Bereichsschlüssel liegt mehr als der Chat.
 */

import { forgetOnLeaving } from '../core/leaving';
import { createArea, deleteArea, joinArea, myEpochKeys } from '../areas/area';
import { I, O, S, type Canon } from '../core/canonical';
import {
  aad, derive, Field, fromBase64Url, KEY_SIZE, openText, sealText, sha256Bytes, signCanonical, toBase64Url,
  wrapKeyP256
} from '../core/crypto';
import type { AudienceForm, AudienceMode } from '../areas/audience';
import { newId } from '../core/ids';
import type { Ring, SealedRole } from '../core/keys';
import { callFrom, dropKeptExcept, NotKept, wasCopy, type From } from '../core/copies';
import { areaKeysPath } from '../areas/area';
import { forgetNameKeys, openFormNames, openSeatName } from '../core/names';
import { call, withoutAsking, WorkspaceError } from '../core/session';
import type { Send } from '../core/send';
import { isRefusal } from './contactRules';
import { t } from '../core/i18n';
import { isUnnamed, nameFor, noteUnnamed } from './unnamed';
import { hiddenMarks, knownMarks, noteHidden, shownChat, shownMessages, type HiddenMarks, type RemovalMode } from './chatHidden';

export type ChatKind = 'area' | 'channel' | 'group' | 'direct' | 'self' | 'seat';

/**
 * 0080 — DIE DREI ZUGÄNGE (`audience.ts`) als Rozmowy eines Bereichs: der
 * Kanał (`channel`), die Rozmowa aller (`area`), die mit einem Menschen
 * (`seat`). Ein Bereich kann Kanał und Rozmowa nebeneinander haben. Gruppen,
 * zu zweit und Notatki haben keine Menschen mit Link.
 */
export const chatMode = (kind: ChatKind): AudienceMode | null =>
  kind === 'channel' ? 'channel' : kind === 'area' ? 'together' : kind === 'seat' ? 'one' : null;

/** Wo Menschen mit Link dabei sind (0053/0069/0080). */
export const hasSeats = (kind: ChatKind): boolean => chatMode(kind) !== null;

/** In der Rozmowa des Bereichs und im Kanał sagt die Art, wer schreibt — keine umstellbare Zasada (0080). */
export const fixedPolicy = (kind: ChatKind): boolean => kind === 'area' || kind === 'channel' || kind === 'self';

export interface ChatMember {
  readonly roleId: string;
  readonly kind: 'account' | 'person' | 'role' | 'group';
  readonly wrapPublicKey: string;
  readonly signPublicKey?: string;
  readonly capabilities: readonly string[];
}

export interface SealedName {
  readonly roleId: string;
  readonly nameSealed: string;
  readonly epoch: number;
}

export interface ChatRow {
  readonly chatId: string;
  readonly areaId: string;
  readonly areaName: string;
  readonly preferences?: import('./chatFeatures').Preferences;
  readonly kind: ChatKind;
  readonly createdAt: string;
  readonly lastMessageAt: string | null;
  readonly unread: number;
  readonly members: readonly ChatMember[];
  readonly names: readonly SealedName[];

  /** 0053 — die Menschen mit Link in der Rozmowa eines Bereichs, und wie viele auf ihren Schlüssel warten. */
  readonly seats: number;
  readonly pendingSeats: number;

  /** 0069 — die Rozmowa mit einem Platz: welcher, und wie die Kanzlei ihn führt (0097: geöffnet von `loadChats`). */
  readonly seatId?: string | null;
  readonly seatName?: string | null;
  readonly seatNameSealed?: string | null;
  readonly seatNameEpoch?: number | null;
  readonly seatAreaId?: string | null;

  /** 0080 — die Formulare, deren Menschen in dieser Rozmowa (diesem Kanał) dabei sind. */
  readonly formIds?: readonly string[];
}

/** Ein Mensch mit Link in der Rozmowa seines Bereichs (0053). */
export interface ChatSeat {
  readonly seatId: string;
  /** 0097 — geöffnet von `loadChat`: der Name liegt versiegelt unter dem Schlüssel des Bereichs des Platzes. */
  readonly name: string | null;
  readonly nameSealed?: string | null;
  readonly nameEpoch?: number | null;
  readonly areaId?: string | null;

  /** 0095 — eine Person aus einem Link: der Name des Links (in Klammern hinter ihrem). */
  readonly via?: string | null;

  /** `null`: er hat die Rozmowa noch nie geöffnet — dann ist nichts zu verpacken. */
  readonly wrapPublicKey: string | null;

  /** Für welche Epochen sein Chatschlüssel schon bei ihm ist. */
  readonly epochs: readonly number[];
}

export interface ChatDetail extends Omit<ChatRow, 'unread' | 'seats' | 'pendingSeats' | 'seatName'> {
  readonly postingPolicy: string;
  readonly currentEpoch: number;
  readonly readAt: string | null;

  /** Welche meiner Rollen hier schreiben dürfen — und welche hineinlassen. */
  readonly writers: readonly string[];
  readonly certifiers: readonly string[];
  /**
   * 2026-12-23 (§14.3 A8) — welche meiner Rollen hier moderieren: nur wer den Bereich führt (admin), zu zweit niemand. Ein Dienst
   * von vorher schickt es nicht — dann gilt `certifiers` wie bisher (`moderatesIn`).
   */
  readonly moderators?: readonly string[];
  /** 0170 — which of my persons did not agree that the others see their name (`unnamed.ts`); a service from before does not say it. */
  readonly unnamed?: readonly string[];

  readonly seats: readonly ChatSeat[];

  /** 0080 — nur in der Rozmowa und im Kanał eines Bereichs. */
  readonly forms?: readonly AudienceForm[];
}

/** Ob ich in dieser Rozmowa moderiere (Nachrichten anderer löschen, Zasady, Anheften) — dieselbe Regel wie der Dienst. */
export const moderatesIn = (chat: Pick<ChatDetail, 'kind' | 'certifiers' | 'moderators'> | null | undefined): boolean =>
  chat != null && chat.kind !== 'direct' && (chat.moderators ?? chat.certifiers).length > 0;

export interface SealedMessage {
  readonly messageId: string;

  /** Eine Rolle ODER ein Platz (0053) — genau eines. */
  readonly authorRoleId: string | null;
  readonly authorSeatId: string | null;
  readonly epoch: number;
  readonly bodySealed: string | null;
  readonly createdAt: string;
  readonly deletedAt: string | null;

  /** 0058 — die wievielte Fassung (1: nie bearbeitet), und seit wann bearbeitet. */
  readonly version?: number;
  readonly editedAt?: string | null;

  /** Wer gelöscht hat — davon hängt ab, wer zurückholen darf. */
  readonly deletedBy?: 'author' | 'moderator' | null;

  /** 0068 — zu welchem Thema. */
  readonly topicId?: string | null;

  /**
   * 0095 — WELCHE PERSON durch die Rolle sprach (vom Dienst geprüft): bei
   * einer Person sie selbst, bei „Rada" eine, die sie hält. Fehlt bei älteren
   * Nachrichten und bei Plätzen.
   */
  readonly authorPersonId?: string | null;

  /** 0130 — nach einer Meldung gesperrt: der Dienst schickt keinen Inhalt (`bodySealed` ist `null`). */
  readonly blocked?: boolean;
}

/** Eine Fassung aus der Geschichte einer Nachricht (0058). */
export interface SealedVersion {
  readonly version: number;
  readonly epoch: number;
  readonly bodySealed: string;
  readonly signedAt: string;
  readonly createdAt: string;
}

/* -- Der Dienst ------------------------------------------------------------ */

/**
 * Die Rozmowy — 0097: der Name des Menschen einer Rozmowa mit einem Platz kommt versiegelt und wird hier geöffnet.
 *
 * 2026-12-23 — ohne die, die ich zu zweit für mich gelöscht habe und in denen seither nichts kam (`chatHidden.ts`);
 * `withHidden`: auch sie — für „Nowa rozmowa", die je Paar nur eine kennt und dann die gelöschte wieder öffnet.
 */
export async function loadChats(from: From = 'service', withHidden = false): Promise<{ chats: readonly ChatRow[] }> {
  /* 2026-12-23 — der Dienst lässt sie selbst weg (auch für Browser von vorher); `hidden=true` bittet um alle. Ein Dienst von vorher überhört es. */
  const [got, marks] = await Promise.all([
    callFrom<{ chats: readonly ChatRow[] }>(from, withHidden ? '/workspace/chats?hidden=true' : '/workspace/chats'), hiddenMarks(from)
  ]);
  const chats = withHidden ? got.chats : got.chats.filter((chat) => shownChat(chat, marks));
  /* 2026-12-20 — eine Rozmowa, die es für mich nicht mehr gibt: auch ihre Abschriften gehen von diesem Gerät. */
  if (from === 'service' && !withHidden && !wasCopy('/workspace/chats')) void dropKeptExcept('/workspace/chat/', chats.map((one) => one.chatId)).catch(() => undefined);
  return { chats: await Promise.all(chats.map(async (chat) => chat.seatId == null ? chat : {
    ...chat,
    seatName: await openSeatName({ seatId: chat.seatId, areaId: chat.seatAreaId, nameSealed: chat.seatNameSealed, nameEpoch: chat.seatNameEpoch })
  })) };
}

/** Die Namen der Menschen und der Formulare einer Rozmowa, geöffnet (0097). */
export async function openChatNames<T extends Pick<ChatDetail, 'seats' | 'forms'>>(chat: T): Promise<T> {
  return {
    ...chat,
    seats: await Promise.all(chat.seats.map(async (seat) => ({ ...seat, name: await openSeatName(seat) }))),
    ...(chat.forms === undefined ? {} : { forms: await openFormNames(chat.forms) })
  };
}

export const chatPath = (chatId: string): string => `/workspace/chat/${encodeURIComponent(chatId)}`;

export const loadChat = async (chatId: string, from: From = 'service'): Promise<ChatDetail> =>
  openChatNames(await callFrom<ChatDetail>(from, chatPath(chatId)).then((chat) => { noteUnnamed(chatId, chat.unnamed); return chat; }));

/** 2026-12-29 — who is in a conversation through a link. Only the names `opens` asks for are opened, the others stay `null`. */
export const loadChatSeats = async (chatId: string, opens: (seat: ChatSeat) => boolean): Promise<readonly ChatSeat[]> =>
  Promise.all((await callFrom<ChatDetail>('service', chatPath(chatId))).seats.map(async (seat) => ({ ...seat, name: opens(seat) ? await openSeatName(seat) : null })));

/**
 * 2026-12-23 — ohne das, was vor meinem Löschen (zu zweit, nur für mich) geschrieben war (`chatHidden.ts`). Die letzte Seite
 * — so geht eine Rozmowa auf — fragt nach den Marken; die Seiten danach nehmen die, die schon da sind.
 */
async function withoutHidden<P extends { readonly messages: readonly SealedMessage[] }>(chatId: string, marksOf: Promise<HiddenMarks>, page: Promise<P>): Promise<P> {
  const [got, marks] = await Promise.all([page, marksOf]);
  return marks.has(chatId) ? { ...got, messages: shownMessages(chatId, got.messages, marks) } : got;
}

/** 2026-12-20 — die letzte Seite der Nachrichten: die eine, von der dieses Gerät eine Abschrift hält. */
export const lastMessages = (chatId: string, from: From = 'service'): Promise<{ messages: readonly SealedMessage[]; asOf?: string }> =>
  withoutHidden(chatId, hiddenMarks(from), callFrom<{ messages: readonly SealedMessage[]; asOf?: string }>(from, `${chatPath(chatId)}/messages`));

/* -- 2026-12-26: im Voraus geladen (`chatAhead.ts`) ---------------------------------------------------- */

/** Die neuesten Nachrichten JEDER Rozmowa in einer Antwort, versiegelt. */
export interface LatestMessages { readonly chats: readonly { readonly chatId: string; readonly messages: readonly SealedMessage[] }[] }
export const loadLatest = (take: number, from: From = 'service', about?: string): Promise<LatestMessages> =>
  callFrom(from, `/workspace/chats/latest?take=${take}`, about);

type RoomPage = readonly [found: ChatDetail, page: { readonly messages: readonly SealedMessage[]; readonly asOf?: string }];

/**
 * Eine Rozmowa, die noch nie offen war, aus dem, was die Liste und ihre neuesten Nachrichten sagen — für das erste Bild, bis der Dienst
 * antwortet (`useRoom`: bis dahin wird nichts versiegelt). Wer schreiben darf, ist hier nur vermutet, aus den Stufen der Mitglieder. Rein.
 */
export function roomOfRow(row: ChatRow, messages: readonly SealedMessage[], holds: (roleId: string) => boolean): ChatDetail {
  const { unread: _unread, seats: _seats, pendingSeats: _pending, seatName, ...rest } = row;
  const may = row.kind === 'channel' ? ['admin'] : ['write', 'admin'];
  return {
    ...rest,
    postingPolicy: row.kind === 'channel' ? 'admins' : 'members',
    currentEpoch: messages.reduce((top, m) => Math.max(top, m.epoch), 0),
    readAt: null,
    writers: row.members.filter((m) => m.kind !== 'account' && holds(m.roleId) && m.capabilities.some((c) => may.includes(c))).map((m) => m.roleId),
    certifiers: [], moderators: [],
    seats: row.seatId == null ? [] : [{ seatId: row.seatId, name: seatName ?? null, areaId: row.seatAreaId, wrapPublicKey: null, epochs: [] }]
  };
}

/** Eine ältere Seite mit den neuesten dahinter — nur, wenn sie aneinander reichen (sonst fehlte dazwischen etwas, ohne dass man es sähe). Rein. */
export function withNewest(page: readonly SealedMessage[], latest: readonly SealedMessage[]): readonly SealedMessage[] {
  const here = new Set(page.map((m) => m.messageId));
  if (!latest.some((m) => here.has(m.messageId))) return page;
  const last = page[page.length - 1]!.createdAt;
  return [...page, ...latest.filter((m) => !here.has(m.messageId) && m.createdAt >= last)];
}

/** Was dieses Gerät von einer Rozmowa hat: ihre letzte Seite, sonst die neuesten Nachrichten — wirft, wenn beides fehlt. */
export async function keptRoom(chatId: string, holds: (roleId: string) => boolean): Promise<RoomPage> {
  const few = async (): Promise<readonly SealedMessage[]> => {
    const of = async (take: number) => {
      const { chats } = await withLatest(take);
      return chats.find((c) => c.chatId === chatId)?.messages ?? [];
    };
    const withLatest = (take: number) => loadLatest(take, 'kept', chatPath(chatId));
    const [five, one] = await Promise.all([of(5).catch(() => []), of(1).catch(() => [])]);
    const all = five.length === 0 ? one : withNewest(five, one);
    return shownMessages(chatId, all, await hiddenMarks('kept').catch(() => new Map<string, string>()));
  };
  const [full, latest] = await Promise.all([
    Promise.all([loadChat(chatId, 'kept'), lastMessages(chatId, 'kept')]).catch(() => null), few()
  ]);
  if (full !== null) return [full[0], { ...full[1], messages: withNewest(full[1].messages, latest) }];
  if (latest.length === 0) throw new NotKept(chatPath(chatId));
  const row = (await loadChats('kept')).chats.find((c) => c.chatId === chatId);
  if (row === undefined) throw new NotKept(chatPath(chatId));
  return [roomOfRow(row, latest, holds), { messages: latest }];
}

export const loadMessages = (
  chatId: string, page: { before?: string; after?: string; changed?: string; beforeId?: string; afterId?: string; limit?: number } = {}
): Promise<{ messages: readonly SealedMessage[]; asOf?: string }> => withoutHidden(chatId, knownMarks(), pageOfMessages(chatId, page));

const pageOfMessages = (
  chatId: string, page: { before?: string; after?: string; changed?: string; beforeId?: string; afterId?: string; limit?: number }
): Promise<{ messages: readonly SealedMessage[]; asOf?: string }> => {
  const q = new URLSearchParams();
  /* 2026-10-29 — der Export einer Rozmowa (`ChatJsonDialog`) holt grössere Seiten (der Dienst nimmt bis 200). */
  if (page.limit !== undefined) q.set('limit', String(page.limit));
  if (page.beforeId !== undefined) q.set('beforeId', page.beforeId);
  if (page.afterId !== undefined) q.set('afterId', page.afterId);
  if (page.before !== undefined) q.set('before', page.before);
  if (page.after !== undefined) q.set('after', page.after);
  /* 0059 — was sich an schon gezeigten Nachrichten geändert hat (bearbeitet, gelöscht, zurückgeholt). */
  if (page.changed !== undefined) q.set('changed', page.changed);
  const tail = q.toString();
  return call(`/workspace/chat/${encodeURIComponent(chatId)}/messages${tail === '' ? '' : `?${tail}`}`);
};

/**
 * 0105 — DIE ROZMOWA LÖSCHEN, für alle und unwiderruflich: Nachrichten,
 * Dateien, Tematy. Der Bereich bleibt, Aufgaben und Termine aus der Rozmowa
 * auch (ohne den Verweis). Darf, wer ihren Bereich führt — zu zweit: jeder der beiden.
 *
 * 2026-12-23 — ZU ZWEIT NUR FÜR MICH (`chatHidden.ts`): `expect` ist, was das Fenster versprochen hat (`removalOf`); sagt
 * der Dienst etwas anderes, lehnt er ab (409, `verdict`: was er täte) — nie still das andere.
 */
export async function removeChat(chatId: string, expect: RemovalMode): Promise<{ removed: boolean; mode?: RemovalMode; hiddenAt?: string | null; gone?: boolean; messages: number; files: number }> {
  const done = await call<{ removed: boolean; mode?: RemovalMode; hiddenAt?: string | null; gone?: boolean; messages: number; files: number }>(
    `/workspace/chat/${encodeURIComponent(chatId)}?expect=${expect}`, { method: 'DELETE' });
  if (done.mode === 'mine' && typeof done.hiddenAt === 'string' && done.gone !== true) noteHidden(chatId, done.hiddenAt);
  return done;
}

/** 0105 — die Liste der Rozmowy liest neu (eine wurde gelöscht). */
export const CHATS_CHANGED = 'rc:chats-changed';

/** Gelesen — bis jetzt, oder (2026-12-03) nur bis `through`: die letzte Nachricht, die im Chat wirklich zu sehen war. */
export const markRead = (chatId: string, through?: string): Promise<{ read: boolean }> =>
  call(`/workspace/chat/${encodeURIComponent(chatId)}/read`, { method: 'POST', ...(through === undefined ? {} : { body: JSON.stringify({ through }) }) });

export const deleteMessage = (messageId: string): Promise<{ deleted: boolean }> =>
  call(`/workspace/chat/message/${encodeURIComponent(messageId)}/delete`, { method: 'POST' });

/** 0058 — eine gelöschte Nachricht zurückholen (Verfasser, wenn er selbst löschte; wer moderiert). */
export const restoreMessage = (messageId: string): Promise<{ restored: boolean }> =>
  call(`/workspace/chat/message/${encodeURIComponent(messageId)}/restore`, { method: 'POST' });

/** 0058 — alle Fassungen einer Nachricht, versiegelt. */
export const loadVersions = (messageId: string): Promise<{ versions: readonly SealedVersion[] }> =>
  call(`/workspace/chat/message/${encodeURIComponent(messageId)}/versions`);

/**
 * DIE VISITENKARTE zu einem Kod do rozmów — Art und öffentlicher Schlüssel.
 * Damit lässt sich jemand aus einem anderen Konto in den Bereich nehmen.
 */
export const roleCard = (roleId: string): Promise<{ roleId: string; kind: ChatMember['kind']; wrapPublicKey: string }> =>
  call(`/workspace/role/${encodeURIComponent(roleId.trim().toLowerCase())}/card`);

/** Die versiegelten Namen der Mitglieder eines Bereichs — auch ohne Chat. */
export const loadAreaNames = (areaId: string): Promise<{ names: readonly SealedName[] }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/names`);

/* -- Versiegeln ------------------------------------------------------------ */

/**
 * Das Etikett einer Nachricht — MIT ihrem Verfasser. Schöbe der Dienst eine
 * Nachricht einem anderen unter, ginge sie nicht mehr auf.
 */
const messageAad = (messageId: string, authorId: string) =>
  aad('chat', 'message', `${messageId}.${authorId}`, Field.ChatMessage, 1);

/** Der Chatschlüssel einer Epoche, verpackt für einen Platz. */
export const chatSeatAad = (chatId: string, seatId: string, epoch: number) =>
  aad('chat', 'seat_key', `${chatId}.${seatId}.${epoch}`, Field.ChatSeatKey, 1);

export const authorOf = (message: SealedMessage): string => message.authorRoleId ?? message.authorSeatId ?? '';
const nameAad = (areaId: string, roleId: string) =>
  aad('area', 'member_name', `${areaId}.${roleId}`, Field.AreaMemberName, 1);

/** Die Schlüssel eines Bereichs, einmal je Tab ausgepackt — der RSA-Schritt ist der teure. */
const keyCache = new Map<string, Promise<Map<number, Uint8Array>>>();
/** 2026-12-20 — was schon ausgepackt ist (vom Dienst), und was die Abschrift ergab (`areaKeysFor`). */
const keysHere = new Map<string, Map<number, Uint8Array>>();
const keptKeys = new Map<string, Promise<Map<number, Uint8Array> | null>>();

/** Bei der Abmeldung: die Schlüssel des einen gehören nicht in die Karte des nächsten. */
export function forgetAreaKeys(): void {
  keyCache.clear(); keysHere.clear(); keptKeys.clear();
  /* 0097 — und die, mit denen Namen aufgehen. */
  forgetNameKeys();
}

export function areaKeys(ring: Ring, areaId: string, fresh = false): Promise<Map<number, Uint8Array>> {
  let found = fresh ? undefined : keyCache.get(areaId);
  if (found === undefined) {
    found = myEpochKeys(ring, areaId);
    keyCache.set(areaId, found);
    const mine = found;
    /* Ohne Netz kam die Antwort aus der Abschrift: zum Lesen gut, gemerkt wird sie hier nicht — sonst versiegelte später jemand unter einer alten Epoche. */
    mine.then((keys) => {
      if (keyCache.get(areaId) !== mine) return;
      if (wasCopy(areaKeysPath(areaId))) keyCache.delete(areaId); else keysHere.set(areaId, keys);
    }, () => { if (keyCache.get(areaId) === mine) keyCache.delete(areaId); });
  }
  return found;
}

/**
 * 2026-12-20 — DIE SCHLÜSSEL ZUM LESEN dieser Epochen, so schnell es geht: was dieser Tab schon hat, sonst die Abschrift dieses Geräts
 * (der Schlüssel einer Epoche ändert sich nie), sonst der Dienst. Nie zum Versiegeln: die jüngste Epoche kennt nur `areaKeys`.
 */
export async function areaKeysFor(ring: Ring, areaId: string, epochs: readonly number[]): Promise<Map<number, Uint8Array>> {
  const here = keysHere.get(areaId);
  if (here !== undefined) return here;
  let kept = keptKeys.get(areaId);
  if (kept === undefined) {
    kept = myEpochKeys(ring, areaId, 'kept').catch(() => null);
    keptKeys.set(areaId, kept);
    const mine = kept;
    void mine.then((keys) => { if (keys === null && keptKeys.get(areaId) === mine) keptKeys.delete(areaId); });
  }
  const found = await kept;
  return found !== null && epochs.every((one) => found.has(one)) ? found : areaKeys(ring, areaId);
}

/** Der Schlüssel EINER Epoche, zum Lesen (`areaKeysFor`). `undefined`: dieses Konto hat ihn nicht. */
export const areaKeyAt = async (ring: Ring, areaId: string, epoch: number): Promise<Uint8Array | undefined> =>
  (await areaKeysFor(ring, areaId, [epoch])).get(epoch);

/**
 * DIE CHATSCHLÜSSEL, aus denen des Bereichs abgeleitet — je Epoche einer.
 * Einbahnstrasse: wer nur sie hält, kommt nicht zum Bereich zurück.
 */
export async function chatKeysOf(
  chatId: string, areaKeys: ReadonlyMap<number, Uint8Array>
): Promise<Map<number, Uint8Array>> {
  const out = new Map<number, Uint8Array>();
  for (const [epoch, key] of areaKeys) {
    out.set(epoch, await derive(key, `recreatio:v1:chat:${chatId}:${epoch}`, KEY_SIZE));
  }
  return out;
}

/**
 * WAS IN DER HÜLLE STEHT: der Text, und wie sich der Verfasser nennt. Der
 * Name reist mit, weil nicht jeder die Namen des Bereichs lesen kann — der
 * Mensch mit dem Link hält nur den Chatschlüssel.
 */
export interface Attachment { id: string; name: string; type: string; size: number; key: string; }
export interface MessageExtras {
  forwarded?: boolean; attachments?: readonly Attachment[]; replyTo?: string; replyText?: string;
  /**
   * 0095 — DURCH WELCHE ROLLE die Person spricht, wenn es keine Person ist
   * („Rada", der Name eines Links) — für die, die die Namen des Bereichs nicht
   * lesen: sie sehen „Anna Nowak (Rada)".
   */
  via?: string | null;
  /**
   * 2026-10-29 — AUS EINEM JSON-IMPORT (`chatJson.ts`): in der Hülle, damit
   * JEDER Leser sieht, dass die Worte nicht von Hand in diesem Augenblick
   * getippt wurden — der Verlauf zeigt „Z importu".
   */
  imported?: boolean;
}
export interface SendOptions extends MessageExtras {
  sendAt?: string;
  /** 0111 — wartet, bis jemand aus der Rozmowa in der App ist (und das zeigt). */
  whenOnline?: boolean;
  /** 0111 — „bez dźwięku": niemand wird geweckt. */
  silent?: boolean;
  /** 0068 — in welches Thema. */
  topicId?: string | null;
  /** 0076 — eine Kennung von aussen (die Antwort aus der Meldung): ein zweiter Versuch schickt nicht doppelt. */
  messageId?: string;
  /** 0095 — welche Person durch die Rolle spricht (der Dienst prüft, dass sie zum Konto gehört und die Rolle hält). */
  personId?: string | null;
}

export interface Opened extends MessageExtras {
  readonly text: string;
  readonly name: string | null;
}

const encodeBody = (text: string, name: string | null, extras: MessageExtras = {}) => JSON.stringify({
  text, name, via: extras.via ?? undefined,
  forwarded: extras.forwarded, attachments: extras.attachments, replyTo: extras.replyTo, replyText: extras.replyText,
  /* 2026-10-29 — nur wenn wahr: jede andere Hülle bleibt Byte für Byte, wie sie war. */
  imported: extras.imported === true ? true : undefined
});

function decodeBody(plain: string): Opened {
  try {
    const found = JSON.parse(plain) as { text?: unknown; name?: unknown } & MessageExtras;
    if (typeof found.text === 'string') {
      const attachments = Array.isArray(found.attachments) ? found.attachments.filter((a): a is Attachment =>
        a !== null && typeof a === 'object' && typeof a.id === 'string' && /^[0-9a-f-]{36}$/i.test(a.id)
        && typeof a.name === 'string' && a.name.length <= 512 && typeof a.type === 'string'
        && typeof a.key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(a.key) && typeof a.size === 'number' && a.size >= 0
      ).slice(0, 8) : [];
      return { attachments, forwarded: found.forwarded === true, replyTo: typeof found.replyTo === 'string' ? found.replyTo : undefined,
        replyText: typeof found.replyText === 'string' ? found.replyText.slice(0, 500) : undefined, text: found.text, name: typeof found.name === 'string' && found.name.trim() !== '' ? found.name : null,
        via: typeof found.via === 'string' && found.via.trim() !== '' ? found.via.trim().slice(0, 200) : null,
        ...(found.imported === true ? { imported: true } : {}) };
    }
  } catch {
    // Kein Umschlag — dann ist es der Text selbst.
  }
  return { text: plain, name: null };
}

/** Eine Nachricht öffnen — `null`, wenn der Schlüssel dieser Epoche fehlt oder sie beschädigt ist. */
export async function openMessage(keys: ReadonlyMap<number, Uint8Array>, message: SealedMessage): Promise<Opened | null> {
  if (message.bodySealed === null) return null;
  const key = keys.get(message.epoch);
  if (key === undefined) return null;
  try {
    return decodeBody(await openText(key, messageAad(message.messageId, authorOf(message)), fromBase64Url(message.bodySealed)));
  } catch {
    return null;
  }
}

/** Die Namen der Mitglieder, geöffnet. */
export async function openNames(
  keys: ReadonlyMap<number, Uint8Array>, areaId: string, names: readonly SealedName[]
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const one of names) {
    const key = keys.get(one.epoch);
    if (key === undefined) continue;
    try {
      out.set(one.roleId, await openText(key, nameAad(areaId, one.roleId), fromBase64Url(one.nameSealed)));
    } catch {
      // Nicht lesbar — dann steht dort die Art und die halbe Kennung.
    }
  }
  return out;
}

/** Die jüngste Epoche, die ich halte — unter ihr wird geschrieben. */
export function newestKey(keys: ReadonlyMap<number, Uint8Array>): { epoch: number; key: Uint8Array } | null {
  const epochs = [...keys.keys()].sort((a, b) => b - a);
  const epoch = epochs[0];
  return epoch === undefined ? null : { epoch, key: keys.get(epoch)! };
}

/* -- Schreiben ------------------------------------------------------------- */

/**
 * Was unterschrieben wird — Feld für Feld `Kernel.MessageVersionRecord`:
 * nicht der Text, sondern der Abdruck der versiegelten Hülle. So lässt sich
 * die Unterschrift prüfen, ohne den Inhalt zu öffnen.
 */
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export const versionValue = (v: {
  messageId: string; authorRoleId: string; bodyHash: Uint8Array; createdAt: number; version?: number;
  /** §15.2 (Phase 1) — mit der Person: Fassung 2 des Datensatzes, die Person ist mit unterschrieben. Ohne: Fassung 1, wie vorher. */
  personId?: string | null;
}): Canon => v.personId == null
  ? O({
    authorRoleId: S(v.authorRoleId),
    bodyHash: S(hex(v.bodyHash)),
    createdAt: I(v.createdAt),
    id: S(v.messageId),
    messageId: S(v.messageId),
    version: I(v.version ?? 1)
  })
  : O({
    authorPersonId: S(v.personId.toLowerCase()),
    authorRoleId: S(v.authorRoleId),
    bodyHash: S(hex(v.bodyHash)),
    createdAt: I(v.createdAt),
    id: S(v.messageId),
    messageId: S(v.messageId),
    v: I(2),
    version: I(v.version ?? 1)
  });

/**
 * §15.2 — als welche Person geschrieben wird: die genannte, sonst die Rolle selbst, wenn sie eine Person ist. `null`:
 * der Dienst wählt (die einzige, die die Rolle hält) — dann bleibt es bei Fassung 1.
 */
const speakingPerson = (ring: Ring, authorRoleId: string, personId: string | null | undefined): string | null =>
  personId ?? (ring.roleOf(authorRoleId)?.kind === 'person' ? authorRoleId : null);

/**
 * EINE NEUE FASSUNG versiegeln — dieselbe Nachricht, dieselbe Kennung in der
 * AAD; die Nummer steht in dem, was unterschrieben wird (0058).
 */
export async function sealVersion(
  keys: ReadonlyMap<number, Uint8Array>, messageId: string, authorId: string, text: string, name: string | null, extras: MessageExtras = {}
): Promise<{ epoch: number; sealedBody: Uint8Array; signedAt: number; bodyHash: Uint8Array }> {
  const newest = newestKey(keys);
  if (newest === null) throw new WorkspaceError(t('chat.err.noKeyEdit'));
  const sealedBody = await sealText(newest.key, messageAad(messageId, authorId), encodeBody(text, name, extras));
  return { epoch: newest.epoch, sealedBody, signedAt: Math.floor(Date.now() / 1000), bodyHash: await sha256Bytes(sealedBody) };
}

/** Eine Fassung aus der Geschichte öffnen. */
export async function openVersion(
  keys: ReadonlyMap<number, Uint8Array>, messageId: string, authorId: string, version: SealedVersion
): Promise<Opened | null> {
  const key = keys.get(version.epoch);
  if (key === undefined) return null;
  try {
    return decodeBody(await openText(key, messageAad(messageId, authorId), fromBase64Url(version.bodySealed)));
  } catch {
    return null;
  }
}

/**
 * Die eigene Nachricht bearbeiten — als Fassung `version` (die bisherige + 1). `personId`: die Person der Nachricht
 * (`authorPersonId`) — mit ihr Fassung 2 des Datensatzes (§15.2).
 */
export async function editMessage(
  ring: Ring, chatId: string, messageId: string, keys: ReadonlyMap<number, Uint8Array>, authorRoleId: string, text: string,
  name: string | null, version: number, extras: MessageExtras = {}, personId: string | null = null
): Promise<{ version: number; editedAt: string; epoch: number; bodySealed: string }> {
  if (!ring.maySign(authorRoleId)) throw new WorkspaceError(t('chat.err.roleCannotSign'));
  const { epoch, sealedBody, signedAt, bodyHash } = await sealVersion(keys, messageId, authorRoleId, text, nameFor(chatId, personId ?? authorRoleId, name), extras);
  const signature = await signCanonical(await ring.signKey(authorRoleId), versionValue({
    messageId, authorRoleId, bodyHash, createdAt: signedAt, version, personId
  }));
  const done = await call<{ version: number; editedAt: string }>(`/workspace/chat/message/${encodeURIComponent(messageId)}/edit`, {
    method: 'POST',
    body: JSON.stringify({
      version, epoch, bodySealed: toBase64Url(sealedBody), signature: toBase64Url(signature), signedAt,
      ...(personId === null ? {} : { recordV: 2 }),
      unnamed: isUnnamed(chatId, personId ?? authorRoleId)
    })
  });
  return { ...done, epoch, bodySealed: toBase64Url(sealedBody) };
}

/** Eine Nachricht versiegeln — unter dem jüngsten Chatschlüssel, mit Verfasser im Etikett. */
export async function sealMessage(
  keys: ReadonlyMap<number, Uint8Array>, authorId: string, text: string, name: string | null, extras: MessageExtras & { messageId?: string } = {}
): Promise<{ messageId: string; epoch: number; sealedBody: Uint8Array; signedAt: number; bodyHash: Uint8Array }> {
  const newest = newestKey(keys);
  if (newest === null) throw new WorkspaceError(t('chat.err.noKeyWrite'));

  const messageId = extras.messageId ?? newId();
  const sealedBody = await sealText(newest.key, messageAad(messageId, authorId), encodeBody(text, name, extras));
  return {
    messageId, epoch: newest.epoch, sealedBody,
    signedAt: Math.floor(Date.now() / 1000),
    bodyHash: await sha256Bytes(sealedBody)
  };
}

export async function sendMessage(
  ring: Ring, chatId: string, keys: ReadonlyMap<number, Uint8Array>, authorRoleId: string, text: string,
  name: string | null, options: SendOptions = {}
): Promise<{ messageId: string; createdAt: string; epoch: number }> {
  if (!ring.maySign(authorRoleId)) throw new WorkspaceError(t('chat.err.roleCannotSign'));

  /* §15.2 — mit der Person, die spricht: Fassung 2 (sie ist mit unterschrieben). */
  const personId = speakingPerson(ring, authorRoleId, options.personId);
  const { messageId, epoch, sealedBody, signedAt, bodyHash } = await sealMessage(keys, authorRoleId, text, nameFor(chatId, personId ?? authorRoleId, name), options);
  const signature = await signCanonical(await ring.signKey(authorRoleId), versionValue({
    messageId, authorRoleId, bodyHash, createdAt: signedAt, personId
  }));

  const done = await call<{ messageId: string; createdAt: string }>(`/workspace/chat/${encodeURIComponent(chatId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      messageId, authorRoleId, epoch,
      bodySealed: toBase64Url(sealedBody), signature: toBase64Url(signature), signedAt, sendAt: options.sendAt,
      topicId: options.topicId ?? null,
      personId: options.personId ?? personId,
      ...(personId === null ? {} : { recordV: 2 }),
      whenOnline: options.whenOnline === true, silent: options.silent === true,
      unnamed: isUnnamed(chatId, personId ?? authorRoleId)
    })
  });
  return { ...done, epoch };
}

/* -- Die Menschen mit dem Link (0053) --------------------------------------- */

/**
 * DEN CHATSCHLÜSSEL WEITERGEBEN — an jeden Platz des Bereichs, der die
 * Rozmowa schon einmal geöffnet hat (und damit einen öffentlichen Schlüssel
 * trägt), aber den Schlüssel einer Epoche noch nicht hat.
 *
 * <b>Das tut jedes Mitglied, das den Bereich hält</b>, sobald es die Rozmowa
 * sieht — der Mensch mit dem Link kann niemanden fragen, und der Schlüssel
 * soll nicht davon abhängen, dass die Kanzlei an etwas denkt.
 *
 * Gibt zurück, wie vielen er gegeben wurde.
 */
export async function deliverSeatKeys(
  chat: ChatDetail, areaKeys: ReadonlyMap<number, Uint8Array>, byRoleId: string
): Promise<number> {
  /* 0069 — auch in der Rozmowa mit EINEM Platz: der Dienst nimmt dort nur seinen Schlüssel an. 0080 — und im Kanał. */
  if (!hasSeats(chat.kind)) return 0;

  const mine = await chatKeysOf(chat.chatId, areaKeys);
  const keys: { seatId: string; epoch: number; keyWrapped: string }[] = [];

  for (const seat of chat.seats) {
    if (seat.wrapPublicKey === null) continue;
    for (const [epoch, key] of mine) {
      if (seat.epochs.includes(epoch)) continue;
      try {
        keys.push({
          seatId: seat.seatId, epoch,
          keyWrapped: toBase64Url(await wrapKeyP256(fromBase64Url(seat.wrapPublicKey), chatSeatAad(chat.chatId, seat.seatId, epoch), key))
        });
      } catch {
        // Ein kaputter Schlüssel an einem Platz hält die übrigen nicht auf.
      }
    }
  }

  /* 0080 — ein Kanał mit einem ganzen Formular: der Dienst nimmt höchstens 500 auf einmal. */
  let granted = 0;
  for (let at = 0; at < keys.length; at += 400) {
    const done = await call<{ granted: number }>(`/workspace/chat/${encodeURIComponent(chat.chatId)}/seats`, {
      method: 'POST',
      body: JSON.stringify({ byRoleId, keys: keys.slice(at, at + 400) })
    });
    granted += done.granted;
  }
  return granted;
}

/**
 * Für jede Rozmowa aus der Liste, in der jemand mit Link wartet: nachsehen
 * und weitergeben. Leise — was nicht klappt, klappt beim nächsten Mal.
 */
export async function deliverPending(ring: Ring, chats: readonly ChatRow[]): Promise<void> {
  await handOver(ring, chats.filter((row) => hasSeats(row.kind) && row.pendingSeats > 0).map((row) => row.chatId));
}

/**
 * Welche meiner Rollen den Schlüssel weitergibt — wer schreibt, sonst wer
 * den Bereich liest (im Kanał schreibt nicht jeder, der den Schlüssel hat).
 */
export const keyHolderOf = (chat: ChatDetail, ring: Ring): string | undefined =>
  chat.writers[0] ?? chat.members.find((m) => ring.has(m.roleId) && m.kind !== 'account'
    && (m.capabilities.includes('read') || m.capabilities.includes('write') || m.capabilities.includes('admin')))?.roleId;

/**
 * 0081 — DEN SCHLÜSSEL WEITERGEBEN, ohne die Rozmowa zu öffnen: für die, die
 * die Glocke als wartend meldet (`waiting`), oder die die Liste zeigt. Leise
 * — was nicht klappt, klappt beim nächsten Mal.
 */
export async function handOver(ring: Ring, chatIds: readonly string[]): Promise<number> {
  let granted = 0;
  for (const chatId of chatIds) {
    try {
      const chat = await loadChat(chatId);
      const by = keyHolderOf(chat, ring);
      if (by === undefined) continue;
      granted += await deliverSeatKeys(chat, await areaKeys(ring, chat.areaId), by);
    } catch {
      // Beim nächsten Mal.
    }
  }
  return granted;
}

/** Wie jemand in diesem Bereich heisst — versiegelt, nur für seine Mitglieder lesbar. */
export async function setMemberName(
  areaId: string, keys: ReadonlyMap<number, Uint8Array>, roleId: string, name: string, byRoleId: string,
  /** P5 — gleich an den Dienst, oder eingesammelt (`core/send.ts`). */
  send: Send = call
): Promise<void> {
  const newest = newestKey(keys);
  if (newest === null) throw new WorkspaceError(t('chat.err.noAreaKey'));

  await send(`/workspace/area/${encodeURIComponent(areaId)}/names`, {
    method: 'POST',
    body: JSON.stringify({
      roleId, byRoleId, epoch: newest.epoch,
      nameSealed: toBase64Url(await sealText(newest.key, nameAad(areaId, roleId), name.trim()))
    })
  });
}

/* -- Anlegen --------------------------------------------------------------- */

/** Wer mit in den Chat soll — eine Rolle mit ihrem öffentlichen Schlüssel, und wie sie heissen soll. */
export interface Invitee {
  readonly roleId: string;
  readonly kind: ChatMember['kind'];
  readonly wrapPublicKey: string;
  readonly name: string;
}

const createChat = (body: {
  chatId: string; areaId: string; kind: ChatKind; asRoleId: string; withRoleId?: string; postingPolicy: 'members' | 'writers'; seatId?: string;
}) => call<{ chatId: string }>('/workspace/chats', { method: 'POST', body: JSON.stringify(body) });

/**
 * 0069 — DIE ROZMOWA MIT EINEM MENSCHEN VOM FORMULAR. Alle, die ihren Bereich
 * lesen, lesen mit, aber nur ER bekommt ihren Schlüssel — nicht die anderen,
 * die dasselbe Formular ausgefüllt haben. Gibt es sie schon, ist SIE es.
 *
 * 0080 — <b>an welchem Bereich</b>, wählt, wer sie anlegt: an dem seines
 * Platzes, dem des Formulars, einem seiner Fragen — oder einem darüber
 * (etwa „Ksiądz" statt allen, die „Kandydaci" lesen). Je Bereich eine.
 */
export async function startSeatChat(areaId: string, asRoleId: string, seatId: string): Promise<string> {
  // 2026-12-30 — opening an empty conversation, here and in the two below, is not writing yet: the terms are asked for with the first message.
  const chatId = newId();
  try {
    await withoutAsking(() => createChat({ chatId, areaId, kind: 'seat', asRoleId, seatId, postingPolicy: 'members' }));
    return chatId;
  } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === 'exists') {
      const had = (await loadChats()).chats.find((c) => c.seatId === seatId && c.areaId === areaId);
      if (had !== undefined) return had.chatId;
    }
    throw e;
  }
}

/**
 * Der Chat eines BESTEHENDEN Bereichs — wer dort schreibt, legt ihn an.
 *
 * 0080 — <b>`channel`</b>: der Kanał (es schreiben die Schreibenden, die
 * anderen lesen), sonst die Rozmowa, in der jeder schreibt. Ein Bereich hat
 * höchstens einen von jedem; gibt es ihn schon, ist ER es.
 */
export async function startAreaChat(areaId: string, asRoleId: string, channel = false): Promise<string> {
  const chatId = newId();
  try {
    await withoutAsking(() => createChat({ chatId, areaId, kind: channel ? 'channel' : 'area', asRoleId, postingPolicy: channel ? 'writers' : 'members' }));
    return chatId;
  } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === 'exists') {
      const had = (await loadChats()).chats.find((c) => c.areaId === areaId && c.kind === (channel ? 'channel' : 'area'));
      if (had !== undefined) return had.chatId;
    }
    throw e;
  }
}


/**
 * 0062 — NOTATKI: die Rozmowa mit sich selbst. Sie liegt im EIGENEN Bereich
 * der Person (`ensurePrivateArea`) — dort ist niemand sonst, und je Person
 * gibt es ihn nur einmal. Hat er schon eine Rozmowa (zwei Fenster, ein
 * Doppelklick), dann ist SIE es.
 */
export async function startSelfChat(areaId: string, personRoleId: string): Promise<string> {
  const chatId = newId();
  try {
    await withoutAsking(() => createChat({ chatId, areaId, kind: 'self', asRoleId: personRoleId, postingPolicy: 'members' }));
    return chatId;
  } catch (e) {
    const had = (await loadChats('service', true).catch(() => ({ chats: [] as readonly ChatRow[] }))).chats.find((c) => c.areaId === areaId);
    if (had !== undefined) return had.chatId;
    throw e;
  }
}

/**
 * Ein Chat MIT EIGENEM BEREICH — für eine Gruppe oder zu zweit.
 *
 * <b>Drei Schritte, und die Reihenfolge ist eine Entscheidung.</b> Erst der
 * Bereich (ich führe ihn), dann die anderen hinein (mit Schlüssel und
 * Zertifikat), dann der Chat — erst dann steht er in ihren Listen, und dann
 * haben sie auch schon den Schlüssel dazu. Zuletzt die Namen, versiegelt.
 */
export async function startOwnChat(ring: Ring, me: { role: SealedRole; name: string }, what: {
  kind: 'group' | 'direct';
  title: string;
  invitees: readonly Invitee[];
  channel?: boolean;
}): Promise<string> {
  if (what.kind === 'direct' && what.invitees.length !== 1) {
    throw new WorkspaceError(t('chat.err.directOne'));
  }

  const areaName = what.kind === 'direct' ? 'Rozmowa' : what.title.trim(); // i18n-ignore
  if (areaName === '') throw new WorkspaceError(t('chat.err.nameChat'));

  const area = await createArea(ring, me.role, areaName);
  const keys = new Map([[area.epoch, area.key]]);
  keyCache.set(area.areaId, Promise.resolve(keys));

  const chatId = newId();
  try {
    for (const one of what.invitees) {
      try {
        await joinArea(ring, area.areaId, { id: one.roleId, kind: one.kind, wrapPublicKey: one.wrapPublicKey },
          me.role.id, what.channel ? 'read' : 'write');
      } catch (e) {
        /* 0170 — with several people it has to be said who could not come along; the group can then be started without them. */
        if (what.kind === 'group' && isRefusal(e)) throw new WorkspaceError(t('chat.new.notJoined', { name: one.name, why: (e as WorkspaceError).message }), null, (e as WorkspaceError).detail);
        throw e;
      }
    }

    await createChat({
      chatId, areaId: area.areaId, kind: what.kind, asRoleId: me.role.id,
      withRoleId: what.kind === 'direct' ? what.invitees[0].roleId : undefined,
      /* Wer dazukommt, schreibt — im Kanał einer Gruppe nur, wem das Schreibrecht gegeben wird. */
      postingPolicy: what.channel ? 'writers' : 'members'
    });
  } catch (e) {
    /* 0170 — refused: the area made a moment ago is of no use to anybody. After any other failure it stays, as before: the chat may be there. */
    if (isRefusal(e)) await deleteArea(area.areaId, areaName).catch(() => undefined);
    throw e;
  }

  await setMemberName(area.areaId, keys, me.role.id, me.name, me.role.id).catch(() => undefined);
  for (const one of what.invitees) {
    if (one.name.trim() !== '') {
      await setMemberName(area.areaId, keys, one.roleId, one.name, me.role.id).catch(() => undefined);
    }
  }

  return chatId;
}

/**
 * With which level somebody comes into this conversation: writing where only those talk who may write is given in the group. Whoever only lets
 * people in, and may not write in the group, gives reading: talking along comes with it.
 */
export const levelToAdd = (chat: Pick<ChatDetail, 'kind' | 'postingPolicy' | 'members'>, mine: (roleId: string) => boolean): 'read' | 'write' =>
  (chat.kind === 'channel' || chat.postingPolicy === 'writers' || !chat.members.some((m) => mine(m.roleId) && (m.capabilities.includes('write') || m.capabilities.includes('admin'))) ? 'read' : 'write');

/** Jemanden in den Chat nehmen — das heisst: in seinen Bereich, mit allen Schlüsseln, die ich halte. */
export async function addToChat(
  ring: Ring, chat: ChatDetail, invitee: Invitee, issuerRoleId: string, level: 'read' | 'write' | 'admin' = 'write'
): Promise<void> {
  await joinArea(ring, chat.areaId, { id: invitee.roleId, kind: invitee.kind, wrapPublicKey: invitee.wrapPublicKey },
    issuerRoleId, level);
  if (invitee.name.trim() !== '') {
    const keys = await areaKeys(ring, chat.areaId, true);
    await setMemberName(chat.areaId, keys, invitee.roleId, invitee.name, issuerRoleId).catch(() => undefined);
  }
}

/**
 * Ist die Kennung eine? Ein Kod do rozmów ist die Kennung einer Person oder
 * Rolle — lang, damit ihn niemand errät; kopiert, nicht abgetippt.
 */
export const looksLikeCode = (text: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text.trim());

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetAreaKeys(); /* keyCache, keysHere, keptKeys */
});
