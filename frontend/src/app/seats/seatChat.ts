/**
 * DIE ROZMOWA FÜR DEN MENSCHEN MIT DEM LINK (0053) — die Browserseite.
 *
 * Hat der Bereich eines Platzes eine Rozmowa, liest und schreibt dieser
 * Mensch darin mit — ohne Konto, mit seinem Link als Ausweis.
 *
 * <b>Er bekommt NUR den Chatschlüssel</b>, nie den des Bereichs: unter dem
 * liegen die Notizen der Kanzlei und die Schlüssel anderer Plätze. Der
 * Chatschlüssel ist aus dem Bereichsschlüssel abgeleitet (`chat.ts`), und
 * ein Mitglied verpackt ihn ihm.
 *
 * <b>Dafür braucht er einen öffentlichen Schlüssel</b> — und einen Platz hat
 * keine Rolle. Also erzeugt sein Browser beim ersten Öffnen eine kleine
 * Identität (P-256, `newSeatPairs`); die privaten Hälften liegen versiegelt
 * unter dem PLATZSCHLÜSSEL beim Dienst. Mit dem Link kommt man also auch von
 * einem anderen Gerät wieder an sie heran, ohne dass der Dienst sie je sieht.
 *
 * <code>
 *   Link ──► Platzschlüssel ──► Identität ──► Chatschlüssel ──► Nachrichten
 * </code>
 */

import { chatSeatAad, sealMessage, sealVersion, versionValue, type SendOptions, type MessageExtras, type SealedMessage, type SealedVersion } from '../chat/chat';
import {
  aad, Field, fromBase64Url, newSeatPairs, openText, sealText, signCanonicalP256, toBase64Url, unwrapKeyP256
} from '../core/crypto';
import { isUnnamed, nameFor, noteUnnamed } from '../chat/unnamed';
import { personName, sealName, seatOwnNameAad } from '../core/names';
import { t } from '../core/i18n';
import { call, WorkspaceError } from '../core/session';
import type { Controller } from '../forms/intake';

interface SeatIdentitySealed {
  readonly wrapPublicKey: string;
  readonly signPublicKey: string;
  readonly privateSealed: string;
}

export interface SeatChatRow {
  readonly chatId: string;
  readonly areaId: string;
  readonly areaName: string;
  readonly currentEpoch: number;
  readonly lastMessageAt: string | null;

  /**
   * 0069 — `seat`: die Rozmowa nur mit der Kanzlei; `area`: die mit allen im Bereich. Und was ungelesen ist.
   * 0080 — `channel`: der Kanał eines Bereichs, in dem er nur liest — über seinen Bereich oder ein Formular.
   */
  readonly kind?: 'area' | 'channel' | 'seat';
  readonly unread?: number;
  /** 0170 — this person did not agree that the others in the group see their name (`chat/unnamed.ts`). */
  readonly unnamed?: boolean;

  /** 0102 — bis wann er gelesen hat (`null`: noch nie) — davor steht im Verlauf „Nieprzeczytane". */
  readonly readAt?: string | null;

  /** Der Chatschlüssel je Epoche, verpackt für diesen Platz — leer, solange ihn kein Mitglied weitergegeben hat. */
  readonly keys: readonly { epoch: number; keyWrapped: string }[];
}

export interface SeatIdentity {
  readonly wrapPrivateKey: Uint8Array;
  readonly signPrivateKey: Uint8Array;
}

const seatPath = (token: string) => `/seat/${encodeURIComponent(token)}`;

const identityAad = (seatId: string) => aad('seat', 'identity', seatId, Field.SeatIdentity, 1);

/**
 * 0095 — DEN NAMEN AM EIGENEN PLATZ setzen (Vor- und Nachname), wenn er noch
 * keinen trägt: in einer Rozmowa spricht eine Person.
 */
export async function nameSeat(
  token: string, seatId: string, seatKey: Uint8Array, givenName: string, surname: string
): Promise<{ name: string; changed: boolean }> {
  /* 0097 — der Name geht versiegelt, unter dem eigenen Platzschlüssel; der Dienst sieht ihn nicht. */
  const name = personName(givenName, surname);
  if (name === null) throw new WorkspaceError(t('seats.chat.giveName'));
  const done = await call<{ changed: boolean }>(`${seatPath(token)}/name`, {
    method: 'POST',
    body: JSON.stringify({ ownNameSealed: await sealName(seatKey, seatOwnNameAad(seatId), name) })
  });
  return { name, changed: done.changed };
}

export const loadSeatChats = (token: string): Promise<{
  seatId: string; identity: SeatIdentitySealed | null; chats: readonly SeatChatRow[];
}> => call<{ seatId: string; identity: SeatIdentitySealed | null; chats: readonly SeatChatRow[] }>(`${seatPath(token)}/chats`).then((found) => {
  for (const row of found.chats) noteUnnamed(row.chatId, row.unnamed === true ? [found.seatId] : []);
  return found;
});

/**
 * DIE EIGENE IDENTITÄT — die vorhandene aufmachen, sonst eine anlegen.
 *
 * Zwei Fenster desselben Links könnten gleichzeitig anlegen; der Dienst
 * behält die erste und schickt sie beiden zurück. Aufgemacht wird deshalb
 * immer, was ER zurückgibt, nicht was hier eben entstand.
 */
export async function seatIdentity(
  token: string, seatId: string, seatKey: Uint8Array, found: SeatIdentitySealed | null,
  /** 2026-11-25 — Schlüssel, unter denen eine alte Identität fälschlich liegen kann (der des Links). */
  olderKeys: readonly Uint8Array[] = []
): Promise<SeatIdentity> {
  let identity = found;

  if (identity === null) {
    const pairs = await newSeatPairs();
    const sealed = await sealText(seatKey, identityAad(seatId), JSON.stringify({
      wrap: toBase64Url(pairs.wrapPrivateKey),
      sign: toBase64Url(pairs.signPrivateKey)
    }));

    const done = await call<{ identity: SeatIdentitySealed }>(`${seatPath(token)}/identity`, {
      method: 'POST',
      body: JSON.stringify({
        wrapPublicKey: toBase64Url(pairs.wrapPublicKey),
        signPublicKey: toBase64Url(pairs.signPublicKey),
        privateSealed: toBase64Url(sealed)
      })
    });
    identity = done.identity;
  }

  const { misplaced, ...own } = await openIdentity(seatId, seatKey, identity, olderKeys);
  if (misplaced !== null) {
    const resealed = await sealText(seatKey, identityAad(seatId), misplaced);
    await call(`${seatPath(token)}/identity/reseal`, {
      method: 'POST',
      body: JSON.stringify({ wrapPublicKey: identity.wrapPublicKey, signPublicKey: identity.signPublicKey, privateSealed: toBase64Url(resealed) })
    }).catch(() => undefined);
  }
  return own;
}

/** 2026-12-30 — opened only, nothing is written. `misplaced`: it lay under the key of a link; its text, to be sealed anew by who may write. */
export async function openIdentity(seatId: string, seatKey: Uint8Array, identity: SeatIdentitySealed, olderKeys: readonly Uint8Array[] = []): Promise<SeatIdentity & { readonly misplaced: string | null }> {
  type Plain = { wrap: string; sign: string };
  let misplaced: string | null = null;
  const sealedPrivate = fromBase64Url(identity.privateSealed);
  let plain: Plain;
  try {
    plain = JSON.parse(await openText(seatKey, identityAad(seatId), sealedPrivate)) as Plain;
  } catch (wrong) {
    /*
      2026-11-25 — EINE IDENTITÄT UNTER DEM FALSCHEN SCHLÜSSEL: bis heute hat die Klassenseite ohne Konto den Schlüssel des LINKS
      als Platzschlüssel genommen. Geht sie mit einem der Schlüssel auf, die dieser Browser für den Platz hält, wird derselbe
      private Teil unter dem Platzschlüssel neu verpackt (die öffentlichen Schlüssel bleiben — nichts geht verloren).
    */
    let found: Plain | null = null;
    for (const k of olderKeys) {
      try { found = JSON.parse(await openText(k, identityAad(seatId), sealedPrivate)) as Plain; break; } catch { /* der nächste */ }
    }
    if (found === null) throw wrong;
    plain = found;
    misplaced = JSON.stringify({ wrap: plain.wrap, sign: plain.sign });
  }
  return { misplaced, wrapPrivateKey: fromBase64Url(plain.wrap), signPrivateKey: fromBase64Url(plain.sign) };
}

/** Die Chatschlüssel, die schon da sind — ausgepackt. Eine kaputte Hülle fehlt einfach. */
export async function seatChatKeys(
  identity: SeatIdentity, seatId: string, chat: SeatChatRow
): Promise<Map<number, Uint8Array>> {
  const out = new Map<number, Uint8Array>();
  for (const one of chat.keys) {
    try {
      out.set(one.epoch, await unwrapKeyP256(identity.wrapPrivateKey, chatSeatAad(chat.chatId, seatId, one.epoch),
        fromBase64Url(one.keyWrapped)));
    } catch {
      // Die übrigen Epochen bleiben lesbar.
    }
  }
  return out;
}

export const loadSeatMessages = (
  token: string, chatId: string, page: { before?: string; after?: string; changed?: string; beforeId?: string; afterId?: string } = {}
): Promise<{ messages: readonly SealedMessage[]; asOf?: string }> => {
  const q = new URLSearchParams();
  if (page.beforeId !== undefined) q.set('beforeId', page.beforeId);
  if (page.afterId !== undefined) q.set('afterId', page.afterId);
  if (page.before !== undefined) q.set('before', page.before);
  if (page.after !== undefined) q.set('after', page.after);
  if (page.changed !== undefined) q.set('changed', page.changed);
  const tail = q.toString();
  return call(`${seatPath(token)}/chat/${encodeURIComponent(chatId)}/messages${tail === '' ? '' : `?${tail}`}`);
};

/**
 * Schreiben — versiegelt wie jede Nachricht, unterschrieben mit dem
 * ECDSA-Schlüssel des Platzes. Im Feld des Verfassers steht der Platz.
 */
export async function sendSeatMessage(
  token: string, seatId: string, chatId: string, keys: ReadonlyMap<number, Uint8Array>,
  identity: SeatIdentity, text: string, name: string | null, options: SendOptions = {}
): Promise<{ messageId: string; createdAt: string; epoch: number }> {
  const { messageId, epoch, sealedBody, signedAt, bodyHash } = await sealMessage(keys, seatId, text, nameFor(chatId, seatId, name), options);
  const signature = await signCanonicalP256(identity.signPrivateKey, versionValue({
    messageId, authorRoleId: seatId, bodyHash, createdAt: signedAt
  }));

  const done = await call<{ messageId: string; createdAt: string }>(
    `${seatPath(token)}/chat/${encodeURIComponent(chatId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        messageId, epoch, bodySealed: toBase64Url(sealedBody), signature: toBase64Url(signature), signedAt, sendAt: options.sendAt,
        topicId: options.topicId ?? null,
        whenOnline: options.whenOnline === true, silent: options.silent === true,
        unnamed: isUnnamed(chatId, seatId)
      })
    });
  return { ...done, epoch };
}

export const deleteSeatMessage = (token: string, messageId: string): Promise<{ deleted: boolean }> =>
  call(`${seatPath(token)}/chat/message/${encodeURIComponent(messageId)}/delete`, { method: 'POST' });

/* -- 0058: bearbeiten, zurückholen, die Geschichte ------------------------------------------------ */

export const restoreSeatMessage = (token: string, messageId: string): Promise<{ restored: boolean }> =>
  call(`${seatPath(token)}/chat/message/${encodeURIComponent(messageId)}/restore`, { method: 'POST' });

export const loadSeatVersions = (token: string, messageId: string): Promise<{ versions: readonly SealedVersion[] }> =>
  call(`${seatPath(token)}/chat/message/${encodeURIComponent(messageId)}/versions`);

export async function editSeatMessage(
  token: string, seatId: string, chatId: string, messageId: string, keys: ReadonlyMap<number, Uint8Array>,
  identity: SeatIdentity, text: string, name: string | null, version: number, extras: MessageExtras = {}
): Promise<{ version: number; editedAt: string; epoch: number; bodySealed: string }> {
  const { epoch, sealedBody, signedAt, bodyHash } = await sealVersion(keys, messageId, seatId, text, nameFor(chatId, seatId, name), extras);
  const signature = await signCanonicalP256(identity.signPrivateKey, versionValue({
    messageId, authorRoleId: seatId, bodyHash, createdAt: signedAt, version
  }));
  const done = await call<{ version: number; editedAt: string }>(
    `${seatPath(token)}/chat/message/${encodeURIComponent(messageId)}/edit`, {
      method: 'POST',
      body: JSON.stringify({ version, epoch, bodySealed: toBase64Url(sealedBody), signature: toBase64Url(signature), signedAt, unnamed: isUnnamed(chatId, seatId) })
    });
  return { ...done, epoch, bodySealed: toBase64Url(sealedBody) };
}

/*
 * WIE ER SICH NENNT — in diesem Browser gemerkt, je Platz. Ein Komfort und
 * nichts, worauf etwas beruht: fehlt er, gilt der Name, den die Kanzlei am
 * Platz führt.
 */
const nameKey = (seatId: string) => `rc-chat-name:${seatId}`;

export function chatNameFor(seatId: string): string | null {
  try {
    const found = window.localStorage.getItem(nameKey(seatId));
    return found === null || found.trim() === '' ? null : found;
  } catch {
    return null;
  }
}

/* -- „Napisz do nas" (0081): der Mensch fängt an ---------------------------------- */

/** An wen ein Baustein „Napisz do nas" schreiben lässt — und wo die Rozmowa schon da ist. */
export interface AskTarget {
  readonly areaId: string;
  readonly name: string;
  readonly chatId: string | null;
  /** 0129 — wer für die Daten geradesteht (auch geerbt); `null`: niemand — das private Gespräch fängt trotzdem an. */
  readonly controller?: Controller | null;
}

export const loadAsk = (token: string, moduleId: string): Promise<{ to: readonly AskTarget[] }> =>
  call(`${seatPath(token)}/ask/${encodeURIComponent(moduleId)}`);

/** Die Rozmowa mit diesem Bereich anfangen — gibt es sie schon, ist SIE es. */
export const startAsk = (token: string, moduleId: string, areaId: string): Promise<{ chatId: string; started: boolean }> =>
  call(`${seatPath(token)}/ask/${encodeURIComponent(moduleId)}`, { method: 'POST', body: JSON.stringify({ areaId }) });

/*
 * WAS WARTET — solange der Chatschlüssel noch nicht bei ihm ist, hält der
 * Browser, was er schreibt (nur hier, unverschlüsselt im eigenen Gerät, wie
 * ein Entwurf), und schickt es, sobald die Rozmowa aufgeht.
 */
export interface Queued {
  readonly text: string;
  readonly at: string;
}

const queueKey = (seatId: string, chatId: string) => `rc-chat-queue:${seatId}:${chatId}`;

export function queuedFor(seatId: string, chatId: string): readonly Queued[] {
  try {
    const found = JSON.parse(window.localStorage.getItem(queueKey(seatId, chatId)) ?? '[]') as unknown;
    return Array.isArray(found) ? found.filter((one): one is Queued => typeof one?.text === 'string' && typeof one?.at === 'string') : [];
  } catch {
    return [];
  }
}

export function keepQueued(seatId: string, chatId: string, list: readonly Queued[]): void {
  try {
    if (list.length === 0) window.localStorage.removeItem(queueKey(seatId, chatId));
    else window.localStorage.setItem(queueKey(seatId, chatId), JSON.stringify(list));
  } catch {
    // Ohne Speicher bleibt es nur in diesem Fenster.
  }
}
