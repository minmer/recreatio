import { forgetOnLeaving } from '../core/leaving';
import { useCallback, useEffect, useRef, useState } from 'react';

import { aad, Field, fromBase64Url, open, seal, toBase64Url } from '../core/crypto';
import { API, beforeWriting, call, WorkspaceError } from '../core/session';
import { dropFile, keepFile, keptFile } from '../core/keptFiles';
import { fetchRanged, RangeOffline, RangeRefused } from '../core/rangeFetch';
import type { Attachment } from './chat';
import { fmtDate, t } from '../core/i18n';

export const chatEndpoint = (id: string, token?: string) => token
  ? `/seat/${encodeURIComponent(token)}/chat/${encodeURIComponent(id)}` : `/workspace/chat/${encodeURIComponent(id)}`;
export interface AvailabilityWindow { day: number; start: number; end: number }
export interface Preferences { timeZone: string; windows: AvailabilityWindow[] | null; useAvailability: boolean; muted: boolean; archived: boolean; readReceipts: boolean; shareAvailability?: boolean; shareOnline?: boolean }
export interface Mark { messageId: string; mine: boolean; kind: string; value: string }
export interface Features { common: Preferences; settings: Preferences | null; effective: Preferences; canWrite: boolean; postingPolicy: string; marks: Mark[]; typing: number; lastMessageAt: string | null; receipts: { roleIds: string[]; seatId: string | null; readAt: string | null; available: boolean | null; online?: boolean | null; onlineAt?: string | null }[] }
export const defaultPreferences = (): Preferences => ({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, windows: [], useAvailability: false, muted: false, archived: false, readReceipts: false });
export function availableNow(p: Preferences, now = new Date()): boolean {
  if (!p.useAvailability) return true;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: p.timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part('weekday'));
  const minute = Number(part('hour')) * 60 + Number(part('minute'));
  return (p.windows ?? []).some(w => w.day === day && minute >= w.start && minute < w.end);
}
const attachmentAad = () => aad('chat', 'attachment', 'file', Field.ChatMessage, 1);

/**
 * 0111 — W APLIKACJI: solange die Seite zu sehen ist, meldet sie sich alle
 * 45 s (und sofort, wenn sie wieder nach vorn kommt). Daraus weiss der Dienst,
 * wann eine Nachricht „gdy będzie online" hinausgehen darf — und wer es teilt
 * (Einstellung „Pokazuj, kiedy jestem w aplikacji"), dem steht „online" im Kopf.
 * `path`: `/workspace/online` für ein Konto, `…/chat/<id>/online` für einen Platz.
 */
export function startOnlineBeat(path: string): () => void {
  const beat = () => {
    if (document.visibilityState !== 'visible') return;
    void call(path, { method: 'POST' }).catch(() => undefined);
  };
  const onVisible = () => { if (document.visibilityState === 'visible') beat(); };
  beat();
  const timer = window.setInterval(beat, 45_000);
  document.addEventListener('visibilitychange', onVisible);
  return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
}

/* Je Adresse EIN Takt, so viele Stellen ihn auch wollen (die Arbeitsfläche, die offene Rozmowa, ein Baustein der Seite). */
const beats = new Map<string, { count: number; stop: () => void }>();

/** 0111 — „ich bin in der App", solange diese Komponente steht (und die Seite zu sehen ist). */
export function useOnline(path: string | null): void {
  useEffect(() => {
    if (path === null) return undefined;
    const held = beats.get(path);
    if (held !== undefined) held.count += 1;
    else beats.set(path, { count: 1, stop: startOnlineBeat(path) });
    return () => {
      const one = beats.get(path);
      if (one === undefined) return;
      one.count -= 1;
      if (one.count === 0) { one.stop(); beats.delete(path); }
    };
  }, [path]);
}

/** Wann jemand zuletzt in der App war — „przed chwilą", „dziś 12:30", „wczoraj 18:05", „3 paź". */
export function lastOnline(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const minutes = Math.round((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 2) return t('chat.online.justNow');
  if (minutes < 60) return t('chat.online.minutesAgo', { count: minutes });
  const time = fmtDate(at, { hour: '2-digit', minute: '2-digit' });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) return t('chat.online.today', { time });
  if (days === 1) return t('chat.online.yesterday', { time });
  return fmtDate(at, { day: 'numeric', month: 'short' });
}

/**
 * Den versiegelten Anhang hinaus — mit XMLHttpRequest, weil nur er sagt, wie
 * weit das Hochladen ist. Auf dem Telefon dauern zehn Megabyte über Mobilfunk
 * eine Minute; ein Satz ohne Fortschritt sieht dann aus wie ein Hänger.
 */
async function send(path: string, body: Blob, onProgress?: (part: number) => void): Promise<{ attachmentId: string }> {
  await beforeWriting('POST', path);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress?.(e.loaded / e.total); };
    xhr.onerror = () => reject(new WorkspaceError(t('chat.file.uploadNetwork')));
    xhr.ontimeout = xhr.onerror;
    xhr.onload = () => {
      let said: unknown = null;
      try { said = JSON.parse(xhr.responseText); } catch { said = null; }
      if (xhr.status >= 200 && xhr.status < 300 && said !== null && typeof said === 'object' && 'attachmentId' in said) {
        resolve(said as { attachmentId: string });
        return;
      }
      if (said !== null && typeof said === 'object' && 'error' in said) { reject(new WorkspaceError(String((said as { error: unknown }).error))); return; }
      reject(new WorkspaceError(xhr.status === 413 ? t('chat.file.tooBigServer') : t('chat.file.uploadFailed')));
    };
    xhr.send(body);
  });
}

export async function uploadAttachment(endpoint: string, file: File, onProgress?: (part: number) => void): Promise<Attachment> {
  if (file.size > 50 * 1024 * 1024 - 1024) throw new WorkspaceError(t('chat.file.over50'));
  const key = crypto.getRandomValues(new Uint8Array(32));
  const encrypted = await seal(key, attachmentAad(), new Uint8Array(await file.arrayBuffer()));
  const { attachmentId } = await send(`${endpoint}/attachments`, new Blob([encrypted as BlobPart]), onProgress);
  void keepFile(attachmentId, encrypted).catch(() => undefined);
  return { id: attachmentId, name: file.name, type: file.type, size: file.size, key: toBase64Url(key) };
}

/** Ab dieser Grösse wird ein Foto vor dem Senden verkleinert; darunter bleibt es, wie es ist (etwa ein Bildschirmfoto mit Text). */
const SHRINK_FROM = 1.5 * 1024 * 1024;

/**
 * EIN FOTO, WIE ES IN EINE ROZMOWA GEHÖRT — wie bei jedem Messenger.
 *
 * Ein Telefon schreibt vier bis zwölf Megabyte je Aufnahme. So hochgeladen
 * dauert es über Mobilfunk eine Minute, und beim Empfänger erscheint statt
 * des Bildes „Zdjęcie · 9 MB" zum Antippen (`AUTO_BYTES`). Verkleinert auf
 * 2048 px an der langen Kante sind es ein paar hundert Kilobyte — und die
 * EXIF-Angaben, auch der Ort der Aufnahme, gehen dabei verloren.
 *
 * HEIC (iPhone, manche Android-Geräte) wird dort, wo der Browser es lesen
 * kann, ebenso zu einem Bild, das jeder sieht. Ein GIF bleibt (es bewegt sich),
 * und was sich nicht lesen lässt, geht unverändert hinaus. Wer das Original
 * will, schickt es über „Plik".
 */
export async function photoForChat(file: File): Promise<File> {
  const heic = /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!(file.type.startsWith('image/') || heic) || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  if (file.size < SHRINK_FROM && !heic) return file;
  const { downscaleImage } = await import('../pages/event/imageDownscale');
  const done = await downscaleImage(file);
  if (done.blob === file) return file;
  return new File([done.blob], done.fileName, { type: done.blob.type, lastModified: file.lastModified });
}
/**
 * 2026-11-21 — IN STÜCKEN GEHOLT (`rangeFetch.ts`): ein Film von 50 MB riss über ein
 * schwankendes Netz vorher als Ganzes ab. `onProgress`: wie weit, 0 … 1.
 */
export async function downloadAttachment(endpoint: string, attachment: Attachment, onProgress?: (part: number) => void): Promise<Blob> {
  const total = attachment.size + 48;
  /* 2026-12-20 — einmal geholt, gleich da: die versiegelten Bytes liegen auf diesem Gerät (`core/keptFiles.ts`). */
  const had = await keptFile(attachment.id).catch(() => null);
  if (had !== null) {
    try {
      const plain = await open(fromBase64Url(attachment.key), attachmentAad(), had.bytes);
      return new Blob([plain as BlobPart], { type: attachment.type || 'application/octet-stream' });
    } catch {
      await dropFile(attachment.id).catch(() => undefined);
    }
  }
  let sealed: Uint8Array;
  try {
    sealed = await fetchRanged(`${API}${endpoint}/attachments/${encodeURIComponent(attachment.id)}`, {
      credentials: 'include',
      onProgress: (done) => onProgress?.(Math.min(1, done / total))
    });
  } catch (e) {
    if (e instanceof RangeRefused && e.response.status === 401) throw new WorkspaceError(t('chat.file.introduceFirst'));
    throw new WorkspaceError(e instanceof RangeOffline ? t('chat.file.fetchOffline') : t('chat.file.fetchFailed'));
  }
  const plaintext = await open(fromBase64Url(attachment.key), attachmentAad(), sealed);
  void keepFile(attachment.id, sealed).catch(() => undefined);
  return new Blob([plaintext as BlobPart], { type: attachment.type || 'application/octet-stream' });
}

/**
 * 0102 — GELESEN, und die Seite soll es wissen: was „N nowych" zeigt und der
 * Schritt „Przeczytaj wiadomości" sehen nach, sobald ein Gelesen-bis WEITER
 * gerückt ist (nicht bei jedem Nachladen, das nichts Neues brachte).
 */
export const CHAT_SEEN = 'rc:chat-seen';
const seenThrough = new Map<string, number>();

/** Wie lange nach einer Geste ein Rollen der Liste noch als ihres zählt (ms) — ein Rollen durch das Programm ist kein Lesen. */
const GESTURE_MS = 1200;

/** Die Zeit (ms) einer Nachricht nach ihrem `data-at`; `NaN`: keine. */
const atOf = (row: HTMLElement): number => Date.parse(row.dataset.at ?? '');

/**
 * Die jüngste Nachricht, die im Fenster der Liste wirklich zu sehen ist (und im Fenster des Browsers): ihr `createdAt`. `null`:
 * keine — die Liste ist ausserhalb des Bildschirms, zugeklappt oder leer.
 */
export function lastVisibleMessage(root: Element): string | null {
  const list = root.querySelector<HTMLElement>('[data-chat-scroll]') ?? root;
  const box = list.getBoundingClientRect();
  const top = Math.max(box.top, 0);
  const bottom = Math.min(box.bottom, window.innerHeight);
  if (bottom - top < 40) return null;
  let best: HTMLElement | null = null;
  for (const row of list.querySelectorAll<HTMLElement>('[data-at]')) {
    const r = row.getBoundingClientRect();
    if (r.height === 0 || r.top >= bottom - 12 || r.bottom <= top + 12) continue;
    if (best === null || atOf(row) > atOf(best)) best = row;
  }
  return best?.dataset.at ?? null;
}

/**
 * 2026-12-03 (Eigentümer: „öffne ich die Seite, ist sofort alles gelesen — wie in den anderen Rozmowy: die Linie ‚bis hier gelesen',
 * darunter das Ungelesene; die Liste springt zur Linie, nicht ans Ende; und nur wer im Chat etwas tut — rollt, tippt — rückt das
 * Gelesene weiter") — GELESEN IST, WAS JEMAND IM CHAT WIRKLICH VOR SICH HATTE: das Lesezeichen rückt NUR nach einer Geste im Chat
 * (die Liste rollen, Rad, Wischen, Klicken, Tippen) — und nur bis zur jüngsten Nachricht, die dabei im Fenster der Liste zu sehen
 * ist (`lastVisibleMessage`). Laden, Nachladen, auf dem Bildschirm Stehen zählt nicht. Vorher hiess „geladen" schon „gelesen",
 * und der Schritt „Przeczytaj wiadomości" hakte sich beim Öffnen der Seite ab.
 *
 * `ref` an das Element des Chats (darin die Liste mit `data-chat-scroll` und die Nachrichten mit `data-at`). `onRead(through)`: wenn
 * das Lesezeichen wirklich weiter rückt — bis zu derselben Nachricht (das Lesezeichen des Kontos, `markRead(chatId, through)`).
 */
export function useSeenGate<T extends HTMLElement>(endpoint: string, onRead?: (through: string) => void): { readonly ref: (el: T | null) => void } {
  const [el, setEl] = useState<T | null>(null);
  const sent = useRef<number>(Number.NEGATIVE_INFINITY);
  const latest = useRef({ endpoint, onRead });
  latest.current = { endpoint, onRead };
  const read = useCallback((root: Element) => {
    if (document.visibilityState !== 'visible') return;
    const through = lastVisibleMessage(root);
    if (through === null) return;
    const at = Date.parse(through);
    if (!(at > sent.current)) return;
    sent.current = at;
    reportChatSeen(latest.current.endpoint, through);
    latest.current.onRead?.(through);
  }, []);
  useEffect(() => {
    if (el === null) return undefined;
    let gesture = Number.NEGATIVE_INFINITY;
    let timer = 0;
    /* Kurz warten: erst steht die Liste (nach dem Rollen, nach dem Tippen), dann wird gezählt. */
    const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(() => read(el), 250); };
    const act = () => { gesture = performance.now(); soon(); };
    const scrolled = () => { if (performance.now() - gesture < GESTURE_MS) soon(); };
    const kinds = ['wheel', 'touchmove', 'pointerdown', 'keydown', 'input'] as const;
    for (const k of kinds) el.addEventListener(k, act, { capture: true, passive: true });
    el.addEventListener('scroll', scrolled, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const k of kinds) el.removeEventListener(k, act, { capture: true });
      el.removeEventListener('scroll', scrolled, { capture: true });
    };
  }, [el, read]);
  return { ref: setEl };
}

export function reportChatSeen(endpoint: string, through: string | null): void {
  if (document.visibilityState !== 'visible' || through === null) return;
  const at = new Date(through).getTime();
  const before = seenThrough.get(endpoint);
  const moved = at > (before ?? -Infinity);
  if (moved) seenThrough.set(endpoint, at);
  void call(`${endpoint}/seen`, { method: 'POST', body: JSON.stringify({ through }) })
    .then(() => { if (moved) window.dispatchEvent(new CustomEvent(CHAT_SEEN, { detail: { endpoint } })); })
    .catch(() => {
      /* Fehlgeschlagen: der Stand geht zurück — sonst meldet der nächste Versuch mit demselben Wert nichts mehr. */
      if (moved && seenThrough.get(endpoint) === at) {
        if (before === undefined) seenThrough.delete(endpoint); else seenThrough.set(endpoint, before);
      }
    });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  for (const beat of beats.values()) beat.stop(); beats.clear(); seenThrough.clear();
});
