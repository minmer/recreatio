/**
 * 2026-12-27 (0161, documentation/LITURGY.md, „Together") — ONE TEXT FOR EVERYBODY, AND THE PLACE. A session of the one live system
 * (`cogita/live.ts`), kind `together`. The leader writes three sealed things, the others only read:
 *
 * <code>
 *   text    the finished document (`ShowDoc`) in pieces, once
 *   door    the key of the session, sealed under the long part of the short code — for whoever types it instead of scanning
 *   place   [part, step, line], whether a line is marked, whether it pauses — each replaces the one before (the service keeps only the newest)
 *           2026-12-28: and, when sheet music is shown, [sheet, page]
 * </code>
 *
 * 2026-12-28 („Share by link") — the same session without a leader: `days` instead of minutes, only `text` (`doc.own`), no code, no place. In both kinds the
 * sheet music goes as sealed pages beside the session (`sheetBook.ts`), before the text that names them: whoever has the text has every page.
 *
 * The short code has twelve letters: six find the session at the service, six open the door here; the service never sees those.
 * This tab keeps what the leader needs to go on after reloading (`sessionStorage`) — never the text, which comes sealed from the service again.
 */
import { aad, Field, fromBase64Url, KEY_SIZE, open, seal, toBase64Url } from '../../../core/crypto';
import { newId } from '../../../core/ids';
import { t } from '../../../core/i18n';
import { rightsRefusal } from '../../rights/refusal';
import { createSession, joinByCode, joinLink, keepTicket, loadEvents, openEvent, postEvents, putLinkPiece, sealForSession, setSessionState, type Credentials, type SessionEvent, type Ticket } from '../../../cogita/live';
import { pageKey, pieceCount, PIECE_BYTES, sealPiece } from './sheetBook';
import type { ReadySheet } from './share';
import type { Place, SheetPlace, ShowDoc, ShowSheet } from './steps';

export interface Now { readonly place: Place; /** A line is marked; without: only the page. */ readonly mark: boolean; readonly paused: boolean; /** Sheet music is shown, this page of it. */ readonly sheet?: SheetPlace | null }
interface PlaceBody { readonly p: readonly [number, number, number]; readonly m?: 1; readonly z?: 1; readonly s?: readonly [number, number] }
export const bodyOf = (n: Now): PlaceBody => ({ p: [n.place.part, n.place.step, n.place.line], ...(n.mark ? { m: 1 } : {}), ...(n.paused ? { z: 1 } : {}), ...(n.sheet == null ? {} : { s: [n.sheet.sheet, n.sheet.page] as const }) });
export function nowOf(raw: unknown): Now | null {
  const b = raw as PlaceBody | null, p = b?.p, s = b?.s, count = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
  return Array.isArray(p) && p.length === 3 && p.every(count) ? { place: { part: p[0], step: p[1], line: p[2] }, mark: b?.m === 1, paused: b?.z === 1, ...(Array.isArray(s) && s.length === 2 && s.every(count) ? { sheet: { sheet: s[0], page: s[1] } } : {}) } : null;
}

/* -- The text in pieces ----------------------------------------------------------------------------- */

const PIECE = 12_000;
/** What one message may carry, less the code and the place. */
const MOST_PIECES = 48;
interface TextBody { readonly id: string; readonly n: number; readonly of: number; readonly s: string }
export function piecesOf(doc: ShowDoc): TextBody[] {
  const all = JSON.stringify(doc), of = Math.max(1, Math.ceil(all.length / PIECE)), id = newId();
  return Array.from({ length: of }, (_, n) => ({ id, n, of, s: all.slice(n * PIECE, (n + 1) * PIECE) }));
}
/** The document, as soon as all pieces of one are there. */
export function docOf(bodies: readonly unknown[]): ShowDoc | null {
  const pieces = bodies.filter((b): b is TextBody => typeof (b as TextBody | null)?.s === 'string');
  const last = pieces[pieces.length - 1];
  if (last === undefined) return null;
  const mine = new Map(pieces.filter((p) => p.id === last.id).map((p) => [p.n, p.s]));
  if (mine.size !== last.of) return null;
  try {
    const doc = JSON.parse(Array.from({ length: last.of }, (_, n) => mine.get(n) ?? '').join('')) as ShowDoc;
    return doc.v === 1 && Array.isArray(doc.parts) ? doc : null;
  } catch { return null; }
}

/* -- The short code --------------------------------------------------------------------------------- */

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LONG = 6;
const ROUNDS = 600_000;
const doorAad = (sessionId: string) => aad('cogita', 'session_key', `${sessionId}.code`, Field.CogitaSeatKey, 1);
const newLetters = (): string => Array.from(crypto.getRandomValues(new Uint8Array(LONG)), (b) => LETTERS[b % LETTERS.length]).join('');
async function doorKey(letters: string, salt: Uint8Array): Promise<Uint8Array> {
  const from = await crypto.subtle.importKey('raw', new TextEncoder().encode(letters), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ROUNDS }, from, KEY_SIZE * 8));
}
export async function makeDoor(sessionId: string, letters: string, key: Uint8Array, epoch: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const inner = await seal(await doorKey(letters, salt), doorAad(sessionId), new Uint8Array([epoch >>> 24, (epoch >>> 16) & 255, (epoch >>> 8) & 255, epoch & 255, ...key]));
  const out = new Uint8Array(1 + salt.length + inner.length);
  out[0] = 3; out.set(salt, 1); out.set(inner, 17);
  return toBase64Url(out);
}
export async function openDoor(sessionId: string, letters: string, sealed: string): Promise<{ key: Uint8Array; epoch: number } | null> {
  try {
    const blob = fromBase64Url(sealed);
    if (blob[0] !== 3) return null;
    const all = await open(await doorKey(letters, blob.slice(1, 17)), doorAad(sessionId), blob.slice(17));
    return { epoch: ((all[0] << 24) | (all[1] << 16) | (all[2] << 8) | all[3]) >>> 0, key: all.slice(4) };
  } catch { return null; }
}
export const plainCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const CODE_LENGTH = 6 + LONG;
export const spacedCode = (code: string): string => code.match(/.{1,4}/g)?.join(' ') ?? code;

/** The code that was typed, as the ticket a link would have given. */
export async function enterByCode(typed: string, participant: (sessionId: string) => string): Promise<Ticket> {
  const code = plainCode(typed);
  const { session, join } = await joinByCode(code.slice(0, 6));
  if (session.kind !== 'together') throw new Error(t('liturgy.together.wrongCode'));
  const { events } = await loadEvents(session.sessionId, 0, { join, participant: participant(session.sessionId) });
  const door = [...events].reverse().find((e) => e.kind === 'door')?.sealed;
  const opened = door == null ? null : await openDoor(session.sessionId, code.slice(6), door);
  if (opened === null) throw new Error(t('liturgy.together.wrongCode'));
  const ticket: Ticket = { sessionId: session.sessionId, join, key: opened.key, epoch: opened.epoch };
  keepTicket(ticket);
  return ticket;
}

/* -- Leading ---------------------------------------------------------------------------------------- */

export interface Lead { readonly sessionId: string; readonly key: string; readonly epoch: number; readonly secret: string; readonly code: string | null; readonly title: string; /** Where it was started: the way back. */ readonly from: string }
const LEAD = 'recreatio.together';
export function leadNow(): Lead | null {
  try { const l = JSON.parse(sessionStorage.getItem(LEAD) ?? 'null') as Lead | null; return l !== null && typeof l.sessionId === 'string' && typeof l.key === 'string' ? l : null; } catch { return null; }
}
let kept: Lead | null = null;
let fresh: string | null = null;
/** Started a moment ago in this tab: the page of the leader begins with the link for the others, until it was closed once. */
export const justStarted = (sessionId: string): boolean => fresh === sessionId;
export const invited = (): void => { fresh = null; };
export const leading = (): Lead | null => leadNow() ?? kept;
export function keepLead(lead: Lead | null): void {
  kept = lead;
  try { if (lead === null) sessionStorage.removeItem(LEAD); else sessionStorage.setItem(LEAD, JSON.stringify(lead)); } catch { /* as long as this page stands */ }
}
export const TOGETHER = 'razem';
export const linkOf = (lead: Lead, screen = false): string => `${joinLink(TOGETHER, lead.sessionId, lead.secret, fromBase64Url(lead.key), lead.epoch)}${screen ? '&screen=1' : ''}`;

/** Sends the pages, sealed, piece by piece; a piece that does not arrive is sent again. */
async function sendPages(sessionId: string, key: Uint8Array, sheets: readonly ReadySheet[], told: (sent: number, all: number) => void, signal?: AbortSignal): Promise<ShowSheet[]> {
  const all = sheets.reduce((n, s) => n + s.pages.reduce((m, p) => m + p.blob.size, 0), 0), out: ShowSheet[] = [];
  let sent = 0;
  told(0, all);
  for (const s of sheets) {
    const pages = [];
    for (const p of s.pages) {
      const id = newId(), pk = await pageKey(key, sessionId, id), of = pieceCount(p.blob.size);
      for (let n = 0; n < of; n += 1) {
        const plain = new Uint8Array(await p.blob.slice(n * PIECE_BYTES, (n + 1) * PIECE_BYTES).arrayBuffer()), sealed = await sealPiece(pk, sessionId, id, n, of, plain);
        for (let tries = 1; ; tries += 1) {
          signal?.throwIfAborted();
          try { await putLinkPiece(sessionId, id, n, sealed, signal); break; }
          /* A no of the service stays a no; a bad line is tried again. */
          catch (e) { const status = (e as { status?: number } | null)?.status; if (tries >= 5 || (status !== undefined && status < 500 && status !== 429)) throw e; await new Promise((r) => setTimeout(r, 600 * 2 ** tries)); }
        }
        sent += plain.length;
        told(sent, all);
      }
      pages.push({ id, w: Math.round(p.w), h: Math.round(p.h), mime: p.blob.type, size: p.blob.size });
    }
    out.push({ title: s.title, ...(s.label === '' ? {} : { label: s.label }), ...(s.raw ? { raw: true as const } : {}), pages });
  }
  return out;
}

export interface Started { readonly sessionId: string; readonly link: string; readonly until: Date | null }
/** `days`: everybody at their own pace; without: I lead (and this tab knows it, `leading()`). */
export async function startTogether(input: { readonly doc: ShowDoc; readonly sheets?: readonly ReadySheet[]; readonly texts: readonly string[]; readonly areaId: string; readonly areaKey: Uint8Array; readonly epoch: number; readonly hostRoleId: string; readonly minutes?: number; readonly days?: number; readonly devices: number; readonly from: string; readonly told?: (sent: number, all: number) => void; readonly signal?: AbortSignal }): Promise<Started> {
  const { epoch } = input, own = input.days !== undefined;
  /* Said before a hundred megabytes are on their way; the names of the pages come on top, so it is asked again below. */
  if (piecesOf(input.doc).length > MOST_PIECES) throw new Error(t('liturgy.together.tooLong'));
  const made = await createSession({ areaId: input.areaId, libraryId: null, kind: 'together', epoch, title: input.doc.title, hostRoleId: input.hostRoleId, joinLink: true, joinCode: !own, ...(own ? { joinDays: input.days } : { joinMinutes: input.minutes }), texts: input.texts, maxDevices: input.devices }, input.areaKey).catch((e: unknown): never => { throw rightsRefusal(e); });
  const id = made.session.sessionId, until = made.session.joinUntil == null ? null : new Date(made.session.joinUntil);
  try {
    const sheets = input.sheets === undefined || input.sheets.length === 0 ? undefined : await sendPages(id, made.key, input.sheets, input.told ?? (() => undefined), input.signal);
    const doc: ShowDoc = { ...input.doc, ...(sheets === undefined ? {} : { sheets }), ...(own ? { own: true as const } : {}) };
    const letters = newLetters(), events = [];
    const pieces = piecesOf(doc);
    if (pieces.length > MOST_PIECES) throw new Error(t('liturgy.together.tooLong'));
    for (const body of pieces) { const eventId = newId(); events.push({ eventId, kind: 'text', epoch, sealed: await sealForSession(made.key, eventId, body) }); }
    if (own) {
      await postEvents(id, events);
      return { sessionId: id, link: joinLink(TOGETHER, id, made.secret ?? '', made.key, epoch), until };
    }
    const place = newId(), first = doc.parts[0];
    events.push({ eventId: newId(), kind: 'door', epoch, sealed: await makeDoor(id, letters, made.key, epoch) }, { eventId: place, kind: 'place', epoch, sealed: await sealForSession(made.key, place, bodyOf({ place: { part: 0, step: 0, line: 0 }, mark: true, paused: false, ...(first?.sheets?.[0] !== undefined && (first.steps.length === 0 || doc.first === 'sheet') ? { sheet: { sheet: first.sheets[0], page: 0 } } : {}) })) });
    /* All pieces in one message: whoever comes between two would find half a text. */
    await postEvents(id, events);
    const code = made.session.joinCode;
    const lead: Lead = { sessionId: id, key: toBase64Url(made.key), epoch, secret: made.secret ?? '', code: code === null ? null : code + letters, title: doc.title, from: input.from };
    keepLead(lead);
    fresh = id;
    return { sessionId: id, link: linkOf(lead), until };
  } catch (e) {
    await setSessionState(id, 'closed').catch(() => undefined);
    throw e;
  }
}
export const endTogether = async (sessionId: string): Promise<void> => {
  /* Already gone is what was wanted. */
  await setSessionState(sessionId, 'closed').catch((e: unknown) => { if ((e as { status?: number } | null)?.status !== 404) throw e; });
  if (leading()?.sessionId === sessionId) keepLead(null);
};

/** What to send next: only the newest place waits while one is on its way — a quick finger does not fill the line. */
export function placeSender(lead: Pick<Lead, 'sessionId' | 'key' | 'epoch'>, failed: (yes: boolean) => void): (now: Now) => void {
  const key = fromBase64Url(lead.key);
  let next: Now | null = null, busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    let tries = 0;
    while (next !== null) {
      const now: Now = next;
      next = null;
      try {
        const eventId = newId();
        await postEvents(lead.sessionId, [{ eventId, kind: 'place', epoch: lead.epoch, sealed: await sealForSession(key, eventId, bodyOf(now)) }], {}, 8000);
        tries = 0;
        failed(false);
      } catch (e) {
        failed(true);
        if ((e as { status?: number } | null)?.status === 404) break;
        next ??= now;
        tries += 1;
        await new Promise((done) => window.setTimeout(done, Math.min(10_000, 500 * 2 ** tries)));
      }
    }
    busy = false;
  };
  return (now) => { next = now; void run(); };
}

/** Opens what the stream brings: the newest text and the newest place. */
export async function readStream(events: readonly SessionEvent[], key: Uint8Array): Promise<{ doc: ShowDoc | null; now: Now | null }> {
  const read = async (kind: string) => { const out: unknown[] = []; for (const e of events) if (e.kind === kind) out.push(await openEvent(e, { session: () => key })); return out; };
  const places = events.filter((e) => e.kind === 'place'), last = places[places.length - 1];
  return { doc: docOf(await read('text')), now: last === undefined ? null : nowOf(await openEvent(last, { session: () => key })) };
}
export type { Credentials, Ticket };
